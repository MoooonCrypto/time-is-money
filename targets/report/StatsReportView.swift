// StatsReportView.swift
// The 統計 tab: the total, the goal comparison, a chart (by the hour today / by the day this week)
// and the top 10 apps. Quiet like the rest of the app: system background, hairlines, one copper accent;
// red only where a goal is exceeded.
import Charts
import FamilyControls
import ManagedSettings
import SwiftUI

struct StatsReportView: View {
  let summary: StatsSummary

  private let over = Color(.systemRed)

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 28) {
        header
        goalCard
        chart
        ranking
      }
      .padding(.horizontal, 20)
      .padding(.vertical, 4)
    }
    .scrollIndicators(.hidden)
    .background(Color(.systemBackground))
    .onAppear { TIMReportSignal.post(summary.signalName) }
  }

  // MARK: Total

  private var header: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(summary.period == .day ? "今日" : "今週（日〜土）")
        .font(.subheadline)
        .foregroundStyle(.secondary)
      Text(format(summary.totalSeconds))
        .font(.system(size: 44, weight: .bold, design: .rounded))
        .monospacedDigit()
        .minimumScaleFactor(0.6)
        .lineLimit(1)
      if let yen = summary.yen(summary.totalSeconds), summary.hasData {
        Text(lossText(yen))
          .font(.subheadline.weight(.semibold))
          .foregroundStyle(timAccent)
          .monospacedDigit()
      }
    }
    .accessibilityElement(children: .combine)
  }

  // MARK: Goal

  @ViewBuilder
  private var goalCard: some View {
    if let goal = summary.goalMinutes {
      let goalSeconds = TimeInterval(goal * 60)
      let used = summary.comparedSeconds
      let exceeded = used > goalSeconds
      VStack(alignment: .leading, spacing: 10) {
        HStack(alignment: .firstTextBaseline) {
          Label("目標 \(TIMCore.formatDuration(minutes: goal))", systemImage: "target")
            .font(.subheadline.weight(.semibold))
          Spacer()
          Text(exceeded ? "\(format(used - goalSeconds))超過" : "あと \(format(goalSeconds - used))")
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(exceeded ? over : timAccent)
            .monospacedDigit()
        }
        GeometryReader { geo in
          ZStack(alignment: .leading) {
            Capsule().fill((exceeded ? over : timAccent).opacity(0.16))
            Capsule().fill(exceeded ? over : timAccent)
              .frame(width: max(6, geo.size.width * min(1, used / max(goalSeconds, 1))))
          }
        }
        .frame(height: 10)
        if summary.period == .week && summary.goalDays > 0 {
          Text("達成 \(summary.achievedDays)／\(summary.goalDays)日")
            .font(.footnote)
            .foregroundStyle(.secondary)
            .monospacedDigit()
        }
      }
      .padding(16)
      .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color(.secondarySystemBackground)))
      .accessibilityElement(children: .combine)
    } else if !summary.goalsSet {
      Label("目標が未設定です", systemImage: "target")
        .font(.subheadline)
        .foregroundStyle(.secondary)
    }
  }

  // MARK: Chart

  @ViewBuilder
  private var chart: some View {
    if !summary.hasData {
      Text("この期間の利用データはまだありません")
        .font(.subheadline)
        .foregroundStyle(.secondary)
    } else if summary.period == .day {
      Chart(summary.buckets) { b in
        BarMark(x: .value("時", b.id), y: .value("分", min(60, b.seconds / 60)), width: .fixed(8))
          .cornerRadius(3)
          .foregroundStyle(timAccent)
      }
      .chartXScale(domain: -0.5...23.5)
      .chartYScale(domain: 0...60)
      .chartXAxis {
        AxisMarks(values: [0, 6, 12, 18]) { value in
          AxisGridLine().foregroundStyle(Color(.separator))
          AxisValueLabel { if let h = value.as(Int.self) { Text("\(h)時").font(.caption2) } }
        }
      }
      .chartYAxis {
        AxisMarks(position: .trailing, values: [0, 30, 60]) { value in
          AxisGridLine().foregroundStyle(Color(.separator))
          AxisValueLabel { if let m = value.as(Int.self) { Text("\(m)分").font(.caption2) } }
        }
      }
      .frame(height: 180)
      .accessibilityLabel("1時間ごとの利用時間")
    } else {
      let top = max(
        summary.buckets.map { $0.seconds / 3600 }.max() ?? 0,
        summary.buckets.compactMap { $0.goalMinutes }.map { Double($0) / 60 }.max() ?? 0, 1) * 1.15
      Chart {
        ForEach(summary.buckets) { b in
          BarMark(x: .value("曜日", dayLabel(b.start)), y: .value("時間", b.seconds / 3600))
            .cornerRadius(4)
            .foregroundStyle(barColor(b))
          if let g = b.goalMinutes {
            RectangleMark(x: .value("曜日", dayLabel(b.start)), y: .value("目標", Double(g) / 60), width: .ratio(0.8), height: 2)
              .foregroundStyle(Color.primary.opacity(0.55))
          }
        }
      }
      .chartYScale(domain: 0...top)
      .chartYAxis {
        AxisMarks(position: .trailing) { value in
          AxisGridLine().foregroundStyle(Color(.separator))
          AxisValueLabel { if let h = value.as(Double.self) { Text("\(Int(h))h").font(.caption2) } }
        }
      }
      .frame(height: 190)
      .accessibilityLabel("1日ごとの利用時間と目標")
    }
  }

  private func barColor(_ b: StatsBucket) -> Color {
    if let g = b.goalMinutes, b.seconds > TimeInterval(g * 60) { return over }
    return Calendar.current.isDateInToday(b.start) ? timAccent : timAccent.opacity(0.45)
  }

  // MARK: Top 10

  @ViewBuilder
  private var ranking: some View {
    if summary.hasData && !summary.apps.isEmpty {
      let top = max(summary.apps.first?.seconds ?? 1, 1)
      VStack(alignment: .leading, spacing: 0) {
        Text("アプリ TOP10").font(.headline).padding(.bottom, 8)
        ForEach(Array(summary.apps.enumerated()), id: \.element.id) { index, app in
          if index > 0 { Divider() }
          HStack(spacing: 12) {
            Text("\(index + 1)")
              .font(.subheadline.weight(.semibold))
              .foregroundStyle(.secondary)
              .monospacedDigit()
              .frame(width: 20)
            Group {
              if let token = app.token { Label(token).labelStyle(.iconOnly) } else { Color.clear }
            }
            .frame(width: 28, height: 28)
            VStack(alignment: .leading, spacing: 6) {
              Group {
                if let name = app.name { Text(name) } else if let token = app.token { Label(token).labelStyle(.titleOnly) } else { Text("不明なアプリ") }
              }
              .font(.body)
              .lineLimit(1)
              GeometryReader { geo in
                ZStack(alignment: .leading) {
                  Capsule().fill(timAccent.opacity(0.14))
                  Capsule().fill(timAccent.opacity(0.8)).frame(width: max(3, geo.size.width * min(1, app.seconds / top)))
                }
              }
              .frame(height: 3)
            }
            Text(format(app.seconds))
              .font(.subheadline.weight(.semibold))
              .monospacedDigit()
          }
          .padding(.vertical, 10)
          .accessibilityElement(children: .combine)
        }
      }
    }
  }

  // MARK: Helpers

  private func format(_ s: TimeInterval) -> String { TIMCore.formatDuration(minutes: Int((s / 60).rounded())) }
  private func dayLabel(_ d: Date) -> String { ["日", "月", "火", "水", "木", "金", "土"][TIMCore.weekdayIndex(d)] }
}
