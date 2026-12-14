// TIMHostedViews.swift
// Native views embedded in React Native:
//  - TIMUsageReport: hosts DeviceActivityReport (rendered by the report extension)
//  - TIMSelectionLabel: shows app icons/names of a stored selection via Label(token)
//  - TIMWheelPicker: hours + minutes wheels (lockdown length, template start / end times)
//  - TIMDateTimePicker: date + time wheels (lockdown until a date and time)

import DeviceActivity
import ExpoModulesCore
import FamilyControls
import ManagedSettings
import SwiftUI
import UIKit

// MARK: - Base hosting view

// Non-generic on purpose: ExpoView is an Objective-C class and generic
// subclasses are not reliably visible to the Objective-C runtime.
class TIMSwiftUIHostView: ExpoView {
  private var host: UIHostingController<AnyView>?

  func setRoot(_ view: AnyView) {
    if let host = host {
      host.rootView = view
      return
    }
    let h = UIHostingController(rootView: view)
    // The report extension's view must never draw outside this view (it would cover the
    // sections below it once the report finishes loading).
    clipsToBounds = true
    h.view.clipsToBounds = true
    h.view.backgroundColor = .clear
    h.view.translatesAutoresizingMaskIntoConstraints = true
    h.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    h.view.frame = bounds
    addSubview(h.view)
    host = h
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    host?.view.frame = bounds
  }
}

// MARK: - Usage report

final class UsageReportModel: ObservableObject {
  @Published var range: String = "today"
  @Published var refreshToken: Int = 0
  /// false while the report extension is still rendering (the loading screen covers the view).
  @Published var loaded: Bool = false
}

struct UsageReportHost: View {
  @ObservedObject var model: UsageReportModel

  var body: some View {
    let noTargets = model.range == "limits" && TIMReportFilters.targets() == nil
    ZStack(alignment: .top) {
      if noTargets {
        Text("制限を設定すると、各アプリの残り時間がここに表示されます。")
          .font(.subheadline)
          .foregroundStyle(.secondary)
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(.horizontal, 20)
      } else {
        let report = TIMReportFilters.filter(range: model.range)
        DeviceActivityReport(report.0, filter: report.1)
          .id("\(model.range)-\(model.refreshToken)")
        // Loading screen. The report is rendered in another process and takes seconds; it is
        // covered until the extension signals that its view appeared (TIMReportSignal), with a
        // time limit so it can never stay forever.
        ReportLoading(isLimits: model.range == "limits", isStats: model.range.hasPrefix("stats"))
          .opacity(model.loaded ? 0 : 1)
          .allowsHitTesting(!model.loaded)
          .animation(.easeOut(duration: 0.25), value: model.loaded)
      }
    }
    .background(Color(.systemBackground))
  }
}

/// Visible "loading" state: a spinner with a message over the shape of the finished screen.
struct ReportLoading: View {
  let isLimits: Bool
  var isStats: Bool = false

  var body: some View {
    VStack(alignment: .leading, spacing: 22) {
      HStack(spacing: 10) {
        ProgressView()
        Text(isLimits ? "残り時間を確認しています…" : "スクリーンタイムを集計しています…")
          .font(.subheadline.weight(.medium))
          .foregroundStyle(.secondary)
      }
      if isStats {
        VStack(alignment: .leading, spacing: 18) {
          Text("2時間30分").font(.system(size: 44, weight: .bold, design: .rounded))
          RoundedRectangle(cornerRadius: 16).frame(height: 70)
          RoundedRectangle(cornerRadius: 8).frame(height: 160)
          ForEach(0..<3, id: \.self) { _ in HStack { Text("アプリの名前"); Spacer(); Text("1時間20分") } }
        }
        .redacted(reason: .placeholder)
      } else if isLimits {
        VStack(alignment: .leading, spacing: 18) {
          ForEach(0..<2, id: \.self) { _ in
            VStack(alignment: .leading, spacing: 8) {
              HStack { Text("アプリの名前"); Spacer(); Text("0分／30分　残り30分") }
              Capsule().frame(height: 6)
            }
          }
        }
        .redacted(reason: .placeholder)
      } else {
        VStack(alignment: .leading, spacing: 14) {
          Text("−¥12,345").font(.system(size: 56, weight: .bold, design: .rounded))
          Text("今日 2時間30分").font(.subheadline)
          Capsule().frame(height: 10)
          VStack(alignment: .leading, spacing: 18) {
            ForEach(0..<4, id: \.self) { _ in HStack { Text("アプリの名前"); Spacer(); Text("−¥1,234") } }
          }
          .padding(.top, 20)
        }
        .redacted(reason: .placeholder)
      }
      Spacer(minLength: 0)
    }
    .padding(.horizontal, 20)
    .padding(.vertical, 4)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(Color(.systemBackground))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("利用データを取得中")
  }
}

/// Darwin notification callback: the report extension's view appeared.
private let reportRenderedCallback: CFNotificationCallback = { _, observer, _, _, _ in
  guard let observer = observer else { return }
  let view = Unmanaged<TIMUsageReportView>.fromOpaque(observer).takeUnretainedValue()
  DispatchQueue.main.async { view.markLoaded() }
}

final class TIMUsageReportView: TIMSwiftUIHostView {
  let model = UsageReportModel()
  private var observedRange: String?
  private var generation = 0

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    setRoot(AnyView(UsageReportHost(model: model)))
  }

  deinit {
    CFNotificationCenterRemoveEveryObserver(
      CFNotificationCenterGetDarwinNotifyCenter(), Unmanaged.passUnretained(self).toOpaque())
  }

  func setRange(_ range: String) {
    guard range != observedRange else { return }
    let center = CFNotificationCenterGetDarwinNotifyCenter()
    let me = Unmanaged.passUnretained(self).toOpaque()
    CFNotificationCenterRemoveEveryObserver(center, me)
    CFNotificationCenterAddObserver(
      center, me, reportRenderedCallback, TIMReportSignal.name(range) as CFString, nil, .deliverImmediately)
    observedRange = range
    model.range = range
    beginLoading()
  }

  func setRefreshToken(_ token: Int) {
    guard token != model.refreshToken else { return }
    model.refreshToken = token
    beginLoading()
  }

  private func beginLoading() {
    model.loaded = false
    generation += 1
    let g = generation
    // Safety net: never leave the loading screen up forever (e.g. if the signal is not delivered).
    DispatchQueue.main.asyncAfter(deadline: .now() + 30) { [weak self] in
      guard let self = self, self.generation == g else { return }
      self.model.loaded = true
    }
  }

  func markLoaded() {
    model.loaded = true
  }
}

public final class TIMUsageReportModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TIMUsageReport")
    View(TIMUsageReportView.self) {
      Prop("range") { (view: TIMUsageReportView, range: String) in
        view.setRange(range)
      }
      Prop("refreshToken") { (view: TIMUsageReportView, token: Int) in
        view.setRefreshToken(token)
      }
    }
  }
}

// MARK: - Selection label

final class SelectionLabelModel: ObservableObject {
  @Published var selectionId: String?
  @Published var maxIcons: Int = 6
  @Published var showTitles: Bool = false
}

struct SelectionLabelContent: View {
  @ObservedObject var model: SelectionLabelModel

  var body: some View {
    let sel = model.selectionId.flatMap { TIMSelections.load($0) }
    let apps = Array(sel?.applicationTokens ?? [])
    let cats = Array(sel?.categoryTokens ?? [])
    let webs = Array(sel?.webDomainTokens ?? [])
    let total = apps.count + cats.count + webs.count
    Group {
      if sel == nil {
        Text("未選択").font(.footnote).foregroundStyle(.secondary)
      } else if model.showTitles {
        VStack(alignment: .leading, spacing: 4) {
          ForEach(Array(apps.prefix(model.maxIcons)), id: \.self) { Label($0) }
          ForEach(Array(cats.prefix(model.maxIcons)), id: \.self) { Label($0) }
          ForEach(Array(webs.prefix(model.maxIcons)), id: \.self) { Label($0) }
        }
        .font(.subheadline)
      } else {
        HStack(spacing: 4) {
          ForEach(Array(apps.prefix(model.maxIcons)), id: \.self) {
            Label($0).labelStyle(.iconOnly).frame(width: 26, height: 26)
          }
          ForEach(Array(cats.prefix(max(0, model.maxIcons - apps.count))), id: \.self) {
            Label($0).labelStyle(.iconOnly).frame(width: 26, height: 26)
          }
          ForEach(Array(webs.prefix(max(0, model.maxIcons - apps.count - cats.count))), id: \.self) {
            Label($0).labelStyle(.iconOnly).frame(width: 26, height: 26)
          }
          if total > model.maxIcons {
            Text("+\(total - model.maxIcons)").font(.caption).foregroundStyle(.secondary)
          }
          Spacer(minLength: 0)
        }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }
}

final class TIMSelectionLabelView: TIMSwiftUIHostView {
  let model = SelectionLabelModel()

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    setRoot(AnyView(SelectionLabelContent(model: model)))
  }
}

public final class TIMSelectionLabelModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TIMSelectionLabel")
    View(TIMSelectionLabelView.self) {
      Prop("selectionId") { (view: TIMSelectionLabelView, id: String?) in
        view.model.selectionId = id
      }
      Prop("maxIcons") { (view: TIMSelectionLabelView, n: Int) in
        view.model.maxIcons = n
      }
      Prop("showTitles") { (view: TIMSelectionLabelView, v: Bool) in
        view.model.showTitles = v
      }
    }
  }
}

// MARK: - Wheel picker (hours + minutes, like the Timer app)

final class WheelPickerModel: ObservableObject {
  @Published var hours = 0
  @Published var minutes = 0
  @Published var maxHours = 23
  @Published var hourUnit = "時間"
  @Published var minuteUnit = "分"
  /// The total JS asked for. Props can arrive in any order, so it is re-applied when the limit changes.
  var requested = 0

  func apply() {
    let clamped = max(0, min(requested, maxHours * 60 + 59))
    hours = clamped / 60
    minutes = clamped % 60
  }
}

struct WheelPickerContent: View {
  @ObservedObject var model: WheelPickerModel
  let onChange: (Int) -> Void

  var body: some View {
    // Fixed-width wheels centered as a group: with flexible widths the trailing unit was cut off.
    HStack(spacing: 4) {
      Spacer(minLength: 0)
      Picker(
        "",
        selection: Binding(
          get: { model.hours },
          set: { (value: Int) in
            model.hours = value
            onChange(value * 60 + model.minutes)
          })
      ) {
        ForEach(0...max(0, model.maxHours), id: \.self) { Text("\($0)").tag($0) }
      }
      .pickerStyle(.wheel)
      .labelsHidden()
      .frame(width: 84)
      .clipped()
      Text(model.hourUnit).font(.body).fixedSize().padding(.trailing, 12)
      Picker(
        "",
        selection: Binding(
          get: { model.minutes },
          set: { (value: Int) in
            model.minutes = value
            onChange(model.hours * 60 + value)
          })
      ) {
        ForEach(0..<60, id: \.self) { Text("\($0)").tag($0) }
      }
      .pickerStyle(.wheel)
      .labelsHidden()
      .frame(width: 84)
      .clipped()
      Text(model.minuteUnit).font(.body).fixedSize()
      Spacer(minLength: 0)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}

final class TIMWheelPickerView: TIMSwiftUIHostView {
  let model = WheelPickerModel()
  let onWheelChange = EventDispatcher()

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    setRoot(
      AnyView(
        WheelPickerContent(model: model) { [weak self] total in
          self?.onWheelChange(["value": total])
        }))
  }
}

public final class TIMWheelPickerModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TIMWheelPicker")
    View(TIMWheelPickerView.self) {
      Events("onWheelChange")
      // Total minutes. Props may arrive in any order: the model keeps the requested value and re-clamps when the limit changes.
      Prop("maxHours") { (view: TIMWheelPickerView, hours: Int) in
        view.model.maxHours = max(0, hours)
        view.model.apply()
      }
      Prop("hourUnit") { (view: TIMWheelPickerView, unit: String) in
        view.model.hourUnit = unit
      }
      Prop("minuteUnit") { (view: TIMWheelPickerView, unit: String) in
        view.model.minuteUnit = unit
      }
      Prop("value") { (view: TIMWheelPickerView, total: Int) in
        view.model.requested = total
        view.model.apply()
      }
    }
  }
}

// MARK: - Date and time wheels

/// UIKit date + time wheels (like the Timer / Alarm apps). The event is named `onDatePicked`, never
/// `onChange` (that collides with React Native's `topChange`).
final class TIMDateTimePickerView: ExpoView {
  let onDatePicked = EventDispatcher()
  private let picker = UIDatePicker()

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    picker.datePickerMode = .dateAndTime
    picker.preferredDatePickerStyle = .wheels
    picker.minuteInterval = 1
    picker.locale = Locale(identifier: "ja_JP")
    picker.addTarget(self, action: #selector(changed), for: .valueChanged)
    addSubview(picker)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    picker.frame = bounds
  }

  @objc private func changed() {
    onDatePicked(["value": picker.date.timeIntervalSince1970 * 1000])
  }

  func setMinimum(_ ms: Double?) {
    picker.minimumDate = ms.map { Date(timeIntervalSince1970: $0 / 1000) }
  }

  func setMaximum(_ ms: Double?) {
    picker.maximumDate = ms.map { Date(timeIntervalSince1970: $0 / 1000) }
  }

  func setValue(_ ms: Double) {
    picker.setDate(Date(timeIntervalSince1970: ms / 1000), animated: false)
  }
}

public final class TIMDateTimePickerModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TIMDateTimePicker")
    View(TIMDateTimePickerView.self) {
      Events("onDatePicked")
      // Epoch milliseconds. The range is set before the value (props apply in the order JS lists them).
      Prop("minimumDate") { (view: TIMDateTimePickerView, ms: Double) in
        view.setMinimum(ms)
      }
      Prop("maximumDate") { (view: TIMDateTimePickerView, ms: Double) in
        view.setMaximum(ms)
      }
      Prop("value") { (view: TIMDateTimePickerView, ms: Double) in
        view.setValue(ms)
      }
    }
  }
}
