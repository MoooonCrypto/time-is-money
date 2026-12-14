// TIMCore.swift
// Foundation-only logic shared by the app module and every extension.
// Keep this file free of Apple-only frameworks so it can be unit-tested
// with `swift` on Linux/macOS (see scripts/swift-core-tests).
//
// The JSON schema decoded here is written by TypeScript
// (src/domain/config.ts). Keep both sides in sync.

import Foundation

public enum TIMConstants {
  /// UserDefaults keys inside the App Group suite.
  public static let configKey = "tim.config.v1"            // written by JS only
  public static let shieldStateKey = "tim.shieldState.v1"  // written by native only
  public static let notifiedKey = "tim.usageNotified.v1"   // written by monitor extension
  public static let monitorStateKey = "tim.monitorState.v1" // written by native only
  public static let eventLogKey = "tim.eventLog.v1"        // diagnostics ring buffer
  public static let selectionKeyPrefix = "tim.selection."

  public static let totalActivityName = "tim.total"
  public static let ruleActivityPrefix = "tim.rule."
  public static let ruleLimitEventName = "limit"
  /// Digital detox: one-shot DeviceActivity "tim.detox.<endsAt in epoch ms>" and its own ManagedSettingsStore.
  public static let detoxActivityPrefix = "tim.detox."
  public static let detoxStoreName = "tim.detox"
  /// DeviceActivity rejects schedules shorter than 15 minutes.
  public static let minDetoxMinutes = 15
  public static let usageEventPrefix = "h"

  /// Cumulative whole-iPhone usage thresholds (hours) that trigger a notification (even hours).
  public static let usageThresholdHours: [Int] = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24]
  /// Every hour is registered as an event (1...24) so the evening summary knows the usage to the
  /// hour; only the even ones notify.
  public static let usageRecordHours: [Int] = Array(1...24)
  /// Evening summary: a monitor schedule that starts at this hour (local time).
  public static let eveningActivityName = "tim.evening"
  public static let eveningStartHour = 21
  /// Marker stored in the per-day "notified" list for the evening summary (not a usage hour).
  public static let eveningMarker = 99

  /// Upper bound on rules; DeviceActivityCenter rejects "too many" activities
  /// (MonitoringError.excessiveActivities, no documented number).
  public static let maxRules = 15
  /// Most windows one template can have (each weekday of each window is one DeviceActivity schedule).
  public static let maxWindowsPerTemplate = 4

  public static let usageNotificationPrefix = "tim.usage."

  /// DeviceActivityReport contexts (host view <-> report extension).
  public static let reportContextToday = "tim.today"
  public static let reportContextWeek = "tim.week"
  public static let reportContextTotal = "tim.total"
  /// Today's usage vs. the limit of each rule (remaining time).
  public static let reportContextLimits = "tim.limits"
  /// The 統計 tab: today by the hour / this week by the day, with the goals and the top 10 apps.
  public static let reportContextStatsDay = "tim.stats.day"
  public static let reportContextStatsWeek = "tim.stats.week"
  /// How far back the "累計" report asks iOS for history. iOS returns only what
  /// it still retains; the extension shows the actual covered period.
  public static let totalLookbackDays = 365
  public static let statsDeepLink = "timeismoney://stats?range=today"
}

// MARK: - Config (decoded from JSON written by TypeScript)

public struct TIMConfig: Codable, Equatable {
  public var schemaVersion: Int
  public var hourlyRateYen: Int?
  public var onboardingCompleted: Bool?
  public var rules: [TIMRule]
  public var bulkUnlock: TIMBulkUnlock
  /// nil in configs written before the detox existed.
  public var detox: TIMDetox?
  /// Screen-time goals per weekday (the stats report compares usage with them). nil in old configs.
  public var goals: TIMGoals?
  /// Written by TypeScript (the ready-made templates were added); unused natively.
  public var defaultsSeeded: Bool?
  /// Development only. Ignored unless the native code is compiled with DEBUG.
  public var debugShortThresholds: Bool?

  public static let empty = TIMConfig(
    schemaVersion: 1, hourlyRateYen: nil, onboardingCompleted: false, rules: [],
    bulkUnlock: TIMBulkUnlock(active: false, generation: 0, changedAt: nil),
    detox: nil, goals: nil, defaultsSeeded: nil,
    debugShortThresholds: nil)
}

public struct TIMGoals: Codable, Equatable {
  public var set: Bool
  /// Minutes per weekday, index 0 = Sunday; nil = no goal that day.
  public var dailyMinutes: [Int?]

  /// The goal for a weekday (0 = Sunday), or nil.
  public func minutes(weekday: Int) -> Int? {
    guard set, weekday >= 0, weekday < dailyMinutes.count, let m = dailyMinutes[weekday], m > 0 else { return nil }
    return m
  }
}

public struct TIMRule: Codable, Equatable {
  public var id: String
  public var name: String
  /// nil in configs written before templates existed (= on). Several templates can be on at once.
  public var enabled: Bool?
  /// 厳格: the app cannot switch it off or delete it; releasing starts a 24 hour timer (releaseAt).
  public var strict: Bool?
  /// Epoch milliseconds at which a strict template's release timer ends; from then on it counts as off.
  public var releaseAt: Double?
  public var versions: [TIMRuleVersion]

  /// On at `now`: switched on and not past the end of a release timer. Native code never writes the
  /// config, so a released template is simply treated as off here until the app tidies the flags.
  public func isOn(at now: Date = Date()) -> Bool {
    guard enabled != false else { return false }
    if let end = releaseAt, end <= now.timeIntervalSince1970 * 1000 { return false }
    return true
  }
}

/// One time-of-day window of a template: minutes from midnight (the end may be earlier than the start,
/// then it crosses midnight) on the weekdays (0 = Sunday) on which it starts.
public struct TIMWindow: Codable, Equatable {
  public var start: Int
  public var end: Int
  public var days: [Int]
}

public struct TIMRuleVersion: Codable, Equatable {
  public var versionId: String
  /// Local calendar day "yyyy-MM-dd" from which this version applies.
  public var effectiveFrom: String
  public var deleted: Bool
  /// "limit" (default when nil) or "window" (apps locked during a time of day).
  public var kind: String?
  /// Window only: minutes from midnight; the end may be earlier than the start (crosses midnight).
  public var windowStartMinute: Int?
  public var windowEndMinute: Int?
  /// Window only: weekdays (0 = Sunday) on which the window starts.
  public var windowDays: [Int]?
  /// Further windows of the same template (the first one is the three fields above). nil = none.
  public var extraWindows: [TIMWindow]?
  public var selectionId: String?
  /// "daily" or "weekly"
  public var mode: String
  public var dailyLimitMinutes: Int?
  /// Index 0 = Sunday ... 6 = Saturday. nil = no limit that day.
  public var weeklyLimitMinutes: [Int?]
}

/// Digital detox (src/domain/config.ts `Detox`). Times are epoch milliseconds; endsAt == nil means
/// no detox is running. selectionId is kept between detoxes.
public struct TIMDetox: Codable, Equatable {
  public var selectionId: String?
  public var startedAt: Double?
  public var endsAt: Double?
  /// UI memory only (the period used last time); native code does not use it.
  public var lastPreset: String?
  public var lastCustomMinutes: Double?
  /// UI memory only: "timer" or "until", and the last 日時 end (days from that day, minute of the day).
  public var lastMode: String?
  public var lastUntilDayOffset: Double?
  public var lastUntilMinuteOfDay: Double?
}

public struct TIMBulkUnlock: Codable, Equatable {
  public var active: Bool
  public var generation: Int
  public var changedAt: String?
}

// MARK: - Native-owned state

public struct TIMShieldRecord: Codable, Equatable {
  public var ruleId: String
  public var dayKey: String
  public var limitMinutes: Int
  public var generation: Int
  public var selectionId: String
  public var appliedAt: Date
}

public struct TIMMonitorRecord: Codable, Equatable {
  public var activity: String
  public var dayKey: String
  public var signature: String
  public var limitMinutes: Int?
}

public struct TIMMonitorState: Codable, Equatable {
  public var records: [String: TIMMonitorRecord] = [:]
  public var lastSyncAt: Date?
  public var lastError: String?
  public var warnings: [String] = []
  public init() {}
}

// MARK: - Pure logic

/// "The report finished rendering" signal. The report extension posts it when its view appears;
/// the app's host view listens to replace its loading screen. Carries no data (Darwin
/// notifications cannot), so no usage ever leaves the extension.
public enum TIMReportSignal {
  public static func name(_ range: String) -> String { "tim.report.rendered.\(range)" }

  public static func post(_ range: String) {
    CFNotificationCenterPostNotification(
      CFNotificationCenterGetDarwinNotifyCenter(), CFNotificationName(name(range) as CFString), nil, nil, true)
  }
}

public enum TIMCore {
  /// Gregorian calendar in the device time zone with Sunday as first weekday.
  public static func calendar(timeZone: TimeZone = .current) -> Calendar {
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = timeZone
    cal.firstWeekday = 1
    cal.locale = Locale(identifier: "ja_JP")
    return cal
  }

  public static func dayKey(_ date: Date, calendar: Calendar = TIMCore.calendar()) -> String {
    let c = calendar.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
  }

  /// 0 = Sunday ... 6 = Saturday
  public static func weekdayIndex(_ date: Date, calendar: Calendar = TIMCore.calendar()) -> Int {
    return calendar.component(.weekday, from: date) - 1
  }

  /// Latest version whose effectiveFrom <= dayKey (array order breaks ties).
  /// Returns nil when the rule does not exist yet or is deleted on that day.
  public static func effectiveVersion(_ rule: TIMRule, dayKey: String) -> TIMRuleVersion? {
    var found: TIMRuleVersion?
    for v in rule.versions where v.effectiveFrom <= dayKey {
      found = v
    }
    if let f = found, f.deleted { return nil }
    return found
  }

  public static func limitMinutes(_ version: TIMRuleVersion, weekday: Int) -> Int? {
    if version.kind == "window" { return nil }
    let raw: Int?
    if version.mode == "weekly" {
      raw = weekday >= 0 && weekday < version.weeklyLimitMinutes.count
        ? version.weeklyLimitMinutes[weekday] : nil
    } else {
      raw = version.dailyLimitMinutes
    }
    guard let m = raw, m > 0 else { return nil }
    return m
  }

  /// Today's limit for a rule, or nil (no limit today / rule not active).
  public static func todaysLimit(_ rule: TIMRule, now: Date, calendar: Calendar = TIMCore.calendar())
    -> (version: TIMRuleVersion, minutes: Int)?
  {
    guard rule.isOn(at: now) else { return nil }
    let key = dayKey(now, calendar: calendar)
    guard let v = effectiveVersion(rule, dayKey: key),
      let m = limitMinutes(v, weekday: weekdayIndex(now, calendar: calendar))
    else { return nil }
    return (v, m)
  }

  /// A threshold event can only belong to *today* if at least `thresholdMinutes`
  /// have elapsed since local midnight. Anything else is a late delivery from
  /// the previous interval and must be ignored (no shield, no notification).
  public static func isPlausibleForToday(thresholdMinutes: Int, now: Date,
                                         calendar: Calendar = TIMCore.calendar()) -> Bool {
    let start = calendar.startOfDay(for: now)
    let elapsed = now.timeIntervalSince(start)
    return elapsed + 60 >= Double(thresholdMinutes) * 60  // 1 min tolerance
  }

  // MARK: Activity / event names

  public static func ruleActivityName(ruleId: String, generation: Int) -> String {
    return "\(TIMConstants.ruleActivityPrefix)\(ruleId).g\(generation)"
  }

  /// Parses "tim.rule.<ruleId>.g<generation>".
  public static func parseRuleActivity(_ name: String) -> (ruleId: String, generation: Int)? {
    guard name.hasPrefix(TIMConstants.ruleActivityPrefix) else { return nil }
    let rest = String(name.dropFirst(TIMConstants.ruleActivityPrefix.count))
    guard let dot = rest.range(of: ".g", options: .backwards) else { return nil }
    let ruleId = String(rest[rest.startIndex..<dot.lowerBound])
    guard !ruleId.isEmpty, let gen = Int(rest[dot.upperBound...]) else { return nil }
    return (ruleId, gen)
  }

  // MARK: Time-of-day windows (templates of kind "window")

  public static let windowActivityPrefix = "tim.win."
  /// One-shot monitor that ends when a strict template's 24 hour release timer ends: "tim.rel.<epoch ms>.<ruleId>".
  public static let releaseActivityPrefix = "tim.rel."

  public static func releaseActivityName(ruleId: String, atMs: Int64) -> String {
    return "\(releaseActivityPrefix)\(atMs).\(ruleId)"
  }

  /// All windows of a version: the primary one, then `extraWindows`.
  public static func windows(_ v: TIMRuleVersion) -> [TIMWindow] {
    var list: [TIMWindow] = []
    if let a = v.windowStartMinute, let b = v.windowEndMinute { list.append(TIMWindow(start: a, end: b, days: v.windowDays ?? [])) }
    list.append(contentsOf: v.extraWindows ?? [])
    return list
  }

  /// Mirror of src/domain/window.ts isInWindow. A window that ends before it starts crosses midnight
  /// and belongs to the day it started on.
  static func inWindow(_ w: TIMWindow, now: Date, calendar: Calendar) -> Bool {
    let a = w.start, b = w.end
    guard a != b else { return false }
    let c = calendar.dateComponents([.hour, .minute], from: now)
    let minute = (c.hour ?? 0) * 60 + (c.minute ?? 0)
    let today = weekdayIndex(now, calendar: calendar)
    let yesterday = (today + 6) % 7
    if a < b { return w.days.contains(today) && minute >= a && minute < b }
    return (w.days.contains(today) && minute >= a) || (w.days.contains(yesterday) && minute < b)
  }

  /// The window of a version that is open now, if any.
  public static func activeWindow(_ v: TIMRuleVersion, now: Date, calendar: Calendar = TIMCore.calendar()) -> TIMWindow? {
    guard v.kind == "window" else { return nil }
    return windows(v).first { inWindow($0, now: now, calendar: calendar) }
  }

  public static func windowActive(_ v: TIMRuleVersion, now: Date, calendar: Calendar = TIMCore.calendar()) -> Bool {
    return activeWindow(v, now: now, calendar: calendar) != nil
  }

  /// "tim.win.<ruleId>.<weekday 0-6, or a for every day>": one schedule per weekday (or a single one).
  public static func windowActivityName(ruleId: String, day: Int?) -> String {
    return "\(windowActivityPrefix)\(ruleId).\(day.map(String.init) ?? "a")"
  }

  /// Parses "tim.win.<ruleId>.<day>" and returns the rule id.
  public static func parseWindowActivity(_ name: String) -> String? {
    guard name.hasPrefix(windowActivityPrefix) else { return nil }
    let rest = String(name.dropFirst(windowActivityPrefix.count))
    guard let dot = rest.range(of: ".", options: .backwards), dot.lowerBound > rest.startIndex else { return nil }
    return String(rest[rest.startIndex..<dot.lowerBound])
  }

  /// "7:00 まで"
  public static func windowShieldSubtitle(endMinute: Int) -> String {
    return String(format: "%d:%02d まで", endMinute / 60, endMinute % 60)
  }

  public static func windowMonitorSignature(start: Int, end: Int, days: [Int], selectionId: String, generation: Int, index: Int = 0) -> String {
    return "window\(index);\(start)-\(end);days=\(days.sorted().map(String.init).joined());sel=\(selectionId);g\(generation)"
  }

  // MARK: Detox

  /// When the running detox ends, or nil (none running / already over / no apps chosen).
  public static func detoxEnd(_ config: TIMConfig, now: Date) -> Date? {
    guard let d = config.detox, d.selectionId != nil, let ends = d.endsAt else { return nil }
    let end = Date(timeIntervalSince1970: ends / 1000)
    return end > now ? end : nil
  }

  public static func detoxEndsAtMs(_ end: Date) -> Int64 {
    return Int64((end.timeIntervalSince1970 * 1000).rounded())
  }

  public static func detoxActivityName(endsAtMs: Int64) -> String {
    return "\(TIMConstants.detoxActivityPrefix)\(endsAtMs)"
  }

  /// Parses "tim.detox.<endsAtMs>".
  public static func parseDetoxActivity(_ name: String) -> Int64? {
    guard name.hasPrefix(TIMConstants.detoxActivityPrefix) else { return nil }
    return Int64(name.dropFirst(TIMConstants.detoxActivityPrefix.count))
  }

  /// Signature of the detox monitor: re-register only when the end or the apps change.
  public static func detoxMonitorSignature(endsAtMs: Int64, startedAtMs: Int64, selectionId: String) -> String {
    return "detox;start=\(startedAtMs);end=\(endsAtMs);sel=\(selectionId)"
  }

  /// Shield title for the detox, e.g. "12/9 6:00まで" (today / tomorrow are written as dates too: a
  /// shield cannot show a live countdown).
  public static func detoxShieldSubtitle(end: Date, calendar: Calendar = TIMCore.calendar()) -> String {
    let c = calendar.dateComponents([.month, .day, .hour, .minute], from: end)
    return String(format: "%d/%d %d:%02d まで", c.month ?? 0, c.day ?? 0, c.hour ?? 0, c.minute ?? 0)
  }

  public static func usageEventName(hours: Int) -> String {
    return "\(TIMConstants.usageEventPrefix)\(hours)"
  }

  public static func parseUsageEvent(_ name: String) -> Int? {
    guard name.hasPrefix(TIMConstants.usageEventPrefix) else { return nil }
    guard let h = Int(name.dropFirst(TIMConstants.usageEventPrefix.count)),
      TIMConstants.usageRecordHours.contains(h)
    else { return nil }
    return h
  }

  // MARK: Money / text

  public static func yen(rate: Int, minutes: Int) -> Int {
    return Int((Double(rate) * Double(minutes) / 60.0).rounded())
  }

  public static func formatYen(_ value: Int) -> String {
    let f = NumberFormatter()
    f.numberStyle = .decimal
    f.groupingSeparator = ","
    f.groupingSize = 3
    f.usesGroupingSeparator = true
    f.locale = Locale(identifier: "en_US_POSIX")
    return f.string(from: NSNumber(value: value)) ?? String(value)
  }

  /// "今日は6,000円分／4時間をスマホに浪費しました。"
  public static func usageNotificationBody(rate: Int?, hours: Int) -> String {
    if let rate = rate, rate > 0 {
      let amount = formatYen(yen(rate: rate, minutes: hours * 60))
      return "今日は\(amount)円分／\(hours)時間をスマホに浪費しました。"
    }
    return "今日は\(hours)時間をスマホに使いました。時間の単価を設定すると円換算で表示されます。"
  }

  /// Evening (21:00) summary. The monitor extension cannot read durations; it only knows the highest
  /// whole hour reached today, so the text says "以上" (at least).
  /// "今日は夜9時の時点で、3時間以上／4,500円分をスマホに浪費しました。"
  public static func eveningNotificationBody(rate: Int?, hours: Int) -> String {
    if hours <= 0 { return "今日は夜9時の時点で、スマホの利用は1時間未満です。" }
    if let rate = rate, rate > 0 {
      let amount = formatYen(yen(rate: rate, minutes: hours * 60))
      return "今日は夜9時の時点で、\(hours)時間以上／\(amount)円分をスマホに浪費しました。"
    }
    return "今日は夜9時の時点で、\(hours)時間以上スマホを使いました。"
  }

  /// Highest whole usage hour recorded today (ignores the evening marker).
  public static func highestReachedHour(_ map: [String: [Int]], dayKey: String) -> Int {
    return (map[dayKey] ?? []).filter { TIMConstants.usageRecordHours.contains($0) }.max() ?? 0
  }

  public static func usageNotificationIdentifier(dayKey: String, hours: Int) -> String {
    return "\(TIMConstants.usageNotificationPrefix)\(dayKey).h\(hours)"
  }

  /// Shield subtitle. App names are not always available from public API,
  /// so the text works with or without one.
  public static func shieldSubtitle(limitMinutes: Int?) -> String {
    if let m = limitMinutes {
      return "今日の利用枠\(formatDuration(minutes: m))を使い切りました。明日また使えます。"
    }
    return "今日の利用枠を使い切りました。明日また使えます。"
  }

  public static func formatDuration(minutes: Int) -> String {
    if minutes < 60 { return "\(minutes)分" }
    let h = minutes / 60
    let m = minutes % 60
    return m == 0 ? "\(h)時間" : "\(h)時間\(m)分"
  }

  /// Deduplicates usage notifications: returns the updated map and whether
  /// the (dayKey, hours) pair is new. Keeps only the most recent `keepDays` days.
  public static func markNotified(_ map: [String: [Int]], dayKey: String, hours: Int,
                                  keepDays: Int = 7) -> (map: [String: [Int]], isNew: Bool) {
    var m = map
    var list = m[dayKey] ?? []
    if list.contains(hours) { return (m, false) }
    list.append(hours)
    list.sort()
    m[dayKey] = list
    let keys = m.keys.sorted()
    if keys.count > keepDays {
      for k in keys.prefix(keys.count - keepDays) { m.removeValue(forKey: k) }
    }
    return (m, true)
  }

  /// Signature used to decide whether a rule's monitor must be (re)registered.
  public static func ruleMonitorSignature(dayKey: String, limitMinutes: Int?, generation: Int,
                                          selectionId: String?) -> String {
    return "day=\(dayKey);limit=\(limitMinutes.map(String.init) ?? "none");gen=\(generation);sel=\(selectionId ?? "-")"
  }

  /// Signature of the usage monitor (tim.total): the whole iPhone, so it only depends on the mode.
  public static func totalMonitorSignature(short: Bool) -> String {
    return "total;short=\(short);v4;all-apps"
  }

  /// Sunday 00:00 ... next Sunday 00:00 containing `date`.
  public static func weekInterval(containing date: Date, calendar: Calendar = TIMCore.calendar()) -> DateInterval {
    let startOfDay = calendar.startOfDay(for: date)
    let weekday = calendar.component(.weekday, from: startOfDay)  // 1 = Sunday
    let start = calendar.date(byAdding: .day, value: -(weekday - 1), to: startOfDay)!
    let end = calendar.date(byAdding: .day, value: 7, to: start)!
    return DateInterval(start: start, end: end)
  }

  public static func dayInterval(containing date: Date, calendar: Calendar = TIMCore.calendar()) -> DateInterval {
    let start = calendar.startOfDay(for: date)
    let end = calendar.date(byAdding: .day, value: 1, to: start)!
    return DateInterval(start: start, end: end)
  }

  public static func decodeConfig(_ data: Data?) -> TIMConfig? {
    guard let data = data else { return nil }
    return try? JSONDecoder().decode(TIMConfig.self, from: data)
  }
}
