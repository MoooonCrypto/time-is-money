// ShieldConfigurationExtension.swift
// Appearance of the Shield shown when a limited app is opened after its limit.
// Single button "閉じる" (handled by the Shield Action extension). No extend/unlock.

import ManagedSettings
import ManagedSettingsUI
import UIKit

class ShieldConfigurationExtension: ShieldConfigurationDataSource {
  static let background = UIColor.white
  static let ink = UIColor.black
  static let inkSecondary = UIColor(white: 0.2, alpha: 1)
  static let accent = UIColor(red: 0.98, green: 0.76, blue: 0.18, alpha: 1)

  override func configuration(shielding application: Application) -> ShieldConfiguration {
    if let end = TIMShieldController.detoxEnd(containing: application.token, category: nil, webDomain: nil) {
      return detox(until: end)
    }
    if let win = TIMShieldController.windowEnd(containing: application.token, category: nil, webDomain: nil) {
      return window(name: win.name, endMinute: win.endMinute)
    }
    let record = TIMShieldController.record(containing: application.token, category: nil, webDomain: nil)
    return make(limitMinutes: record?.limitMinutes, name: application.localizedDisplayName)
  }

  override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration {
    if let end = TIMShieldController.detoxEnd(containing: application.token, category: category.token, webDomain: nil) {
      return detox(until: end)
    }
    if let win = TIMShieldController.windowEnd(containing: application.token, category: category.token, webDomain: nil) {
      return window(name: win.name, endMinute: win.endMinute)
    }
    let record = TIMShieldController.record(containing: application.token, category: category.token, webDomain: nil)
    return make(limitMinutes: record?.limitMinutes, name: application.localizedDisplayName)
  }

  override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration {
    if let end = TIMShieldController.detoxEnd(containing: nil, category: nil, webDomain: webDomain.token) {
      return detox(until: end)
    }
    if let win = TIMShieldController.windowEnd(containing: nil, category: nil, webDomain: webDomain.token) {
      return window(name: win.name, endMinute: win.endMinute)
    }
    let record = TIMShieldController.record(containing: nil, category: nil, webDomain: webDomain.token)
    return make(limitMinutes: record?.limitMinutes, name: webDomain.domain)
  }

  override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration {
    if let end = TIMShieldController.detoxEnd(containing: nil, category: category.token, webDomain: webDomain.token) {
      return detox(until: end)
    }
    if let win = TIMShieldController.windowEnd(containing: nil, category: category.token, webDomain: webDomain.token) {
      return window(name: win.name, endMinute: win.endMinute)
    }
    let record = TIMShieldController.record(containing: nil, category: category.token, webDomain: webDomain.token)
    return make(limitMinutes: record?.limitMinutes, name: webDomain.domain)
  }

  /// Digital detox: the app icon (which feature is locking) and the end time (a shield cannot show a live countdown).
  private func detox(until end: Date) -> ShieldConfiguration {
    return ShieldConfiguration(
      backgroundBlurStyle: nil,
      backgroundColor: Self.background,
      icon: Self.appIcon(),
      title: ShieldConfiguration.Label(text: "デジタルデトックス中です", color: Self.ink),
      subtitle: ShieldConfiguration.Label(text: TIMCore.detoxShieldSubtitle(end: end), color: Self.inkSecondary),
      primaryButtonLabel: ShieldConfiguration.Label(text: "閉じる", color: .white),
      primaryButtonBackgroundColor: UIColor(red: 0xA8 / 255, green: 0x54 / 255, blue: 0x1A / 255, alpha: 1),
      secondaryButtonLabel: nil)
  }

  /// A time-of-day window template: its name and when it ends.
  private func window(name: String, endMinute: Int) -> ShieldConfiguration {
    return ShieldConfiguration(
      backgroundBlurStyle: nil,
      backgroundColor: Self.background,
      icon: Self.appIcon(),
      title: ShieldConfiguration.Label(text: name.isEmpty ? "ロック中" : name, color: Self.ink),
      subtitle: ShieldConfiguration.Label(text: TIMCore.windowShieldSubtitle(endMinute: endMinute), color: Self.inkSecondary),
      primaryButtonLabel: ShieldConfiguration.Label(text: "閉じる", color: .white),
      primaryButtonBackgroundColor: UIColor(red: 0xA8 / 255, green: 0x54 / 255, blue: 0x1A / 255, alpha: 1),
      secondaryButtonLabel: nil)
  }

  private func make(limitMinutes: Int?, name: String?) -> ShieldConfiguration {
    // A detox that already ended may still be shielding (its monitor was missed): release it.
    TIMShieldController.reconcileDetox(config: TIMStore.shared.loadConfig())
    // The name is optional in the public API; the text reads naturally without it.
    var subtitle = TIMCore.shieldSubtitle(limitMinutes: limitMinutes)
    if let name = name, !name.isEmpty {
      subtitle = "\(name)：" + subtitle
    }
    return ShieldConfiguration(
      backgroundBlurStyle: nil,
      backgroundColor: Self.background,
      icon: Self.appIcon(),
      title: ShieldConfiguration.Label(text: "今日の利用上限に達しました", color: Self.ink),
      subtitle: ShieldConfiguration.Label(text: subtitle, color: Self.inkSecondary),
      primaryButtonLabel: ShieldConfiguration.Label(text: "閉じる", color: .white),
      primaryButtonBackgroundColor: UIColor(red: 0xA8 / 255, green: 0x54 / 255, blue: 0x1A / 255, alpha: 1),
      secondaryButtonLabel: nil)
  }

  /// The app icon shipped inside this extension (AppIcon.png, rounded like an iOS icon); falls back to the drawn logo.
  static func appIcon() -> UIImage {
    let bundle = Bundle(for: ShieldConfigurationExtension.self)
    guard let path = bundle.path(forResource: "AppIcon", ofType: "png"), let image = UIImage(contentsOfFile: path) else { return logo() }
    let size = CGSize(width: 96, height: 96)
    return UIGraphicsImageRenderer(size: size).image { _ in
      UIBezierPath(roundedRect: CGRect(origin: .zero, size: size), cornerRadius: 22).addClip()
      image.draw(in: CGRect(origin: .zero, size: size))
    }
  }

  /// Time Is Money logo drawn in code (gold coin with ¥ and a clock hand),
  /// so the extension needs no asset catalog.
  static func logo() -> UIImage {
    let size = CGSize(width: 120, height: 120)
    return UIGraphicsImageRenderer(size: size).image { ctx in
      let rect = CGRect(origin: .zero, size: size).insetBy(dx: 6, dy: 6)
      accent.setFill()
      UIBezierPath(ovalIn: rect).fill()
      UIColor(red: 0.85, green: 0.6, blue: 0.08, alpha: 1).setStroke()
      let ring = UIBezierPath(ovalIn: rect.insetBy(dx: 6, dy: 6))
      ring.lineWidth = 4
      ring.stroke()
      let text = "¥" as NSString
      let attrs: [NSAttributedString.Key: Any] = [
        .font: UIFont.systemFont(ofSize: 56, weight: .heavy),
        .foregroundColor: background,
      ]
      let textSize = text.size(withAttributes: attrs)
      text.draw(at: CGPoint(x: (size.width - textSize.width) / 2, y: (size.height - textSize.height) / 2),
                withAttributes: attrs)
      _ = ctx
    }
  }
}
