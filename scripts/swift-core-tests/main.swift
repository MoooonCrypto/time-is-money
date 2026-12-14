// Plain-Swift tests for targets/_shared/TIMCore.swift (no XCTest needed).
// Run on a Mac: npm run test:swift-core
import Foundation

var failures = 0
func check(_ cond: @autoclosure () -> Bool, _ msg: String, line: Int = #line) {
  if !cond() { failures += 1; print("FAIL (line \(line)): \(msg)") }
}

let tokyo = TimeZone(identifier: "Asia/Tokyo")!
let cal = TIMCore.calendar(timeZone: tokyo)
func date(_ y: Int, _ m: Int, _ d: Int, _ h: Int = 0, _ mi: Int = 0) -> Date {
  cal.date(from: DateComponents(timeZone: tokyo, year: y, month: m, day: d, hour: h, minute: mi))!
}

// Money / text parity with src/domain/money.ts
check(TIMCore.yen(rate: 1500, minutes: 240) == 6000, "yen 4h")
check(TIMCore.formatYen(1234567) == "1,234,567", "formatYen")
check(TIMCore.usageNotificationBody(rate: 1500, hours: 4) == "今日は6,000円分／4時間をスマホに浪費しました。", "notification body")
check(TIMCore.usageNotificationBody(rate: 1500, hours: 6) == "今日は9,000円分／6時間をスマホに浪費しました。", "cumulative")
check(TIMCore.shieldSubtitle(limitMinutes: 20) == "今日の利用枠20分を使い切りました。明日また使えます。", "shield subtitle")
check(TIMCore.shieldSubtitle(limitMinutes: nil) == "今日の利用枠を使い切りました。明日また使えます。", "shield subtitle nil")
check(TIMCore.formatDuration(minutes: 90) == "1時間30分", "duration")

// Dates / week (Sunday start). 2026-11-22 is a Sunday.
check(TIMCore.dayKey(date(2026, 11, 25, 23, 59), calendar: cal) == "2026-11-25", "dayKey")
check(TIMCore.weekdayIndex(date(2026, 11, 22, 12), calendar: cal) == 0, "sunday = 0")
let w = TIMCore.weekInterval(containing: date(2026, 11, 28, 23), calendar: cal)
check(TIMCore.dayKey(w.start, calendar: cal) == "2026-11-22", "week start sunday")
check(TIMCore.dayKey(w.end, calendar: cal) == "2026-11-29", "week end next sunday")

// Rules
let v1 = TIMRuleVersion(versionId: "v1", effectiveFrom: "2026-11-23", deleted: false, selectionId: "s",
                        mode: "weekly", dailyLimitMinutes: nil, weeklyLimitMinutes: [nil, 15, 30, 30, 30, 30, nil])
let v2 = TIMRuleVersion(versionId: "v2", effectiveFrom: "2026-11-24", deleted: true, selectionId: "s",
                        mode: "daily", dailyLimitMinutes: nil, weeklyLimitMinutes: [nil, nil, nil, nil, nil, nil, nil])
let rule = TIMRule(id: "r1", name: "X", versions: [v1, v2])
check(TIMCore.effectiveVersion(rule, dayKey: "2026-11-22") == nil, "not yet effective")
check(TIMCore.effectiveVersion(rule, dayKey: "2026-11-23")?.versionId == "v1", "effective today")
check(TIMCore.effectiveVersion(rule, dayKey: "2026-11-24") == nil, "deleted tomorrow")
check(TIMCore.todaysLimit(rule, now: date(2026, 11, 23, 10), calendar: cal)?.minutes == 15, "monday 15")
let sundayRule = TIMRule(id: "r2", name: "Y", versions: [TIMRuleVersion(versionId: "a", effectiveFrom: "2026-01-01", deleted: false, selectionId: "s", mode: "weekly", dailyLimitMinutes: nil, weeklyLimitMinutes: [nil, 15, 30, 30, 30, 30, nil])])
check(TIMCore.todaysLimit(sundayRule, now: date(2026, 11, 22, 10), calendar: cal) == nil, "sunday no limit")

// Late events from yesterday are rejected
check(!TIMCore.isPlausibleForToday(thresholdMinutes: 120, now: date(2026, 11, 23, 0, 3), calendar: cal), "2h at 00:03")
check(TIMCore.isPlausibleForToday(thresholdMinutes: 120, now: date(2026, 11, 23, 2, 0), calendar: cal), "2h at 02:00")
check(TIMCore.isPlausibleForToday(thresholdMinutes: 20, now: date(2026, 11, 23, 0, 19), calendar: cal), "1min tolerance")

// Names
let parsed = TIMCore.parseRuleActivity(TIMCore.ruleActivityName(ruleId: "abc.def", generation: 12))
check(parsed?.ruleId == "abc.def" && parsed?.generation == 12, "activity roundtrip")
check(TIMCore.parseRuleActivity("tim.total") == nil, "total is not a rule")
check(TIMCore.totalMonitorSignature(short: false) != TIMCore.totalMonitorSignature(short: true), "total signature changes with short mode")
check(TIMCore.eveningNotificationBody(rate: 1500, hours: 3) == "今日は夜9時の時点で、3時間以上／4,500円分をスマホに浪費しました。", "evening body")
check(TIMCore.eveningNotificationBody(rate: 1500, hours: 0) == "今日は夜9時の時点で、スマホの利用は1時間未満です。", "evening body under an hour")
check(TIMCore.highestReachedHour(["2026-11-23": [1, 2, 3, 99]], dayKey: "2026-11-23") == 3, "highest hour ignores the evening marker")
check(TIMCore.parseUsageEvent("h4") == 4 && TIMCore.parseUsageEvent("h5") == 5 && TIMCore.parseUsageEvent("h25") == nil, "usage events")

// Usage monitor signature: order/duplicates do not matter, content does

// Dedupe
var map: [String: [Int]] = [:]
var r = TIMCore.markNotified(map, dayKey: "2026-11-23", hours: 4); map = r.map
check(r.isNew, "first notify")
r = TIMCore.markNotified(map, dayKey: "2026-11-23", hours: 4); map = r.map
check(!r.isNew, "duplicate suppressed")
r = TIMCore.markNotified(map, dayKey: "2026-11-24", hours: 4)
check(r.isNew, "new day notifies again")

// Config JSON written by TypeScript decodes
let json = """
{"schemaVersion":1,"hourlyRateYen":1500,"onboardingCompleted":true,"rules":[{"id":"r1","name":"X","versions":[{"versionId":"v","effectiveFrom":"2026-11-23","deleted":false,"selectionId":"s","mode":"weekly","dailyLimitMinutes":null,"weeklyLimitMinutes":[null,20,20,20,20,20,null]}]}],"bulkUnlock":{"active":false,"generation":3,"changedAt":null}}
"""
let cfg = TIMCore.decodeConfig(json.data(using: .utf8))
check(cfg?.hourlyRateYen == 1500 && cfg?.bulkUnlock.generation == 3, "decode config")
check(cfg?.rules.first?.versions.first?.weeklyLimitMinutes[1] == 20, "decode weekly")


// Detox
let detoxCfg = TIMConfig(
  schemaVersion: 1, hourlyRateYen: nil, onboardingCompleted: true, rules: [],
  bulkUnlock: TIMBulkUnlock(active: false, generation: 0, changedAt: nil),
  detox: TIMDetox(selectionId: "sel", startedAt: date(2026, 12, 8, 20, 30).timeIntervalSince1970 * 1000,
                  endsAt: date(2026, 12, 9, 6, 0).timeIntervalSince1970 * 1000),
  goals: TIMGoals(set: true, dailyMinutes: [nil, 120, 120, 120, 120, 120, 240]), defaultsSeeded: true,
  debugShortThresholds: nil)
check(detoxCfg.goals?.minutes(weekday: 1) == 120, "goal weekday")
check(detoxCfg.goals?.minutes(weekday: 0) == nil, "no goal on a day without one")
let goalJson = "{\"schemaVersion\":1,\"rules\":[],\"bulkUnlock\":{\"active\":false,\"generation\":0},\"goals\":{\"set\":true,\"dailyMinutes\":[null,60,60,60,60,60,null]}}"
let goalCfg = try? JSONDecoder().decode(TIMConfig.self, from: Data(goalJson.utf8))
check(goalCfg?.goals?.minutes(weekday: 3) == 60 && goalCfg?.goals?.minutes(weekday: 6) == nil, "goals decode (null entries)")
check(TIMCore.detoxEnd(detoxCfg, now: date(2026, 12, 8, 21)) == date(2026, 12, 9, 6, 0), "detox running")
check(TIMCore.detoxEnd(detoxCfg, now: date(2026, 12, 9, 6, 0)) == nil, "detox over at the end")
check(TIMCore.detoxEnd(.empty, now: date(2026, 12, 8, 21)) == nil, "no detox")
var noApps = detoxCfg
noApps.detox?.selectionId = nil
check(TIMCore.detoxEnd(noApps, now: date(2026, 12, 8, 21)) == nil, "no apps, no detox")
let detoxName = TIMCore.detoxActivityName(endsAtMs: 1_765_227_600_000)
check(detoxName == "tim.detox.1765227600000", "detox activity name")
check(TIMCore.parseDetoxActivity(detoxName) == 1_765_227_600_000, "parse detox activity")
check(TIMCore.parseDetoxActivity("tim.rule.r1.g0") == nil, "rule activity is not a detox")
check(TIMCore.parseRuleActivity(detoxName) == nil, "detox activity is not a rule")
check(TIMCore.detoxShieldSubtitle(end: date(2026, 12, 9, 6, 0), calendar: cal) == "12/9 6:00 まで", "detox shield subtitle")
let detoxJSON = #"{"schemaVersion":1,"rules":[],"bulkUnlock":{"active":false,"generation":0},"detox":{"selectionId":"s","startedAt":1000,"endsAt":5000}}"#
check(TIMCore.decodeConfig(detoxJSON.data(using: .utf8))?.detox?.endsAt == 5000, "decode detox")
let detoxMemoryJSON = #"{"schemaVersion":1,"rules":[],"bulkUnlock":{"active":false,"generation":0},"detox":{"selectionId":"s","lastMode":"until","lastUntilDayOffset":1,"lastUntilMinuteOfDay":360}}"#
check(TIMCore.decodeConfig(detoxMemoryJSON.data(using: .utf8))?.detox?.lastUntilMinuteOfDay == 360, "decode detox memory")
let oldJSON = #"{"schemaVersion":1,"rules":[],"bulkUnlock":{"active":false,"generation":0}}"#
check(TIMCore.decodeConfig(oldJSON.data(using: .utf8))?.detox == nil, "config without detox decodes")

// Window templates (2026-12-07 is a Monday)
let night = TIMRuleVersion(versionId: "w", effectiveFrom: "2026-01-01", deleted: false, kind: "window",
                           windowStartMinute: 22 * 60, windowEndMinute: 7 * 60, windowDays: [1, 2, 3, 4, 5], selectionId: "s",
                           mode: "daily", dailyLimitMinutes: nil, weeklyLimitMinutes: [nil, nil, nil, nil, nil, nil, nil])
check(TIMCore.windowActive(night, now: date(2026, 12, 7, 23, 0), calendar: cal), "window: Monday 23:00")
check(!TIMCore.windowActive(night, now: date(2026, 12, 7, 21, 59), calendar: cal), "window: before start")
check(TIMCore.windowActive(night, now: date(2026, 12, 8, 6, 59), calendar: cal), "window: Tuesday 6:59 (started Monday)")
check(!TIMCore.windowActive(night, now: date(2026, 12, 8, 7, 0), calendar: cal), "window: end is exclusive")
check(!TIMCore.windowActive(night, now: date(2026, 12, 12, 23, 0), calendar: cal), "window: Saturday night is not a start day")
check(!TIMCore.windowActive(night, now: date(2026, 12, 13, 3, 0), calendar: cal), "window: Sunday 3:00 (Saturday did not start one)")
check(TIMCore.windowActive(night, now: date(2026, 12, 12, 3, 0), calendar: cal), "window: Saturday 3:00 (Friday started one)")
let office = TIMRuleVersion(versionId: "o", effectiveFrom: "2026-01-01", deleted: false, kind: "window",
                            windowStartMinute: 9 * 60, windowEndMinute: 18 * 60, windowDays: [1], selectionId: "s",
                            mode: "daily", dailyLimitMinutes: nil, weeklyLimitMinutes: [nil, nil, nil, nil, nil, nil, nil])
check(TIMCore.windowActive(office, now: date(2026, 12, 7, 12, 0), calendar: cal), "window: same-day inside")
check(!TIMCore.windowActive(office, now: date(2026, 12, 7, 18, 0), calendar: cal), "window: same-day end")
check(TIMCore.limitMinutes(office, weekday: 1) == nil, "window has no usage limit")
let offRule = TIMRule(id: "r3", name: "Z", enabled: false, versions: [v1])
check(TIMCore.todaysLimit(offRule, now: date(2026, 11, 23, 10), calendar: cal) == nil, "switched off rule has no limit")
check(TIMCore.parseWindowActivity(TIMCore.windowActivityName(ruleId: "rabc12", day: 3)) == "rabc12", "window activity name")
check(TIMCore.parseWindowActivity(TIMCore.windowActivityName(ruleId: "rabc12", day: nil)) == "rabc12", "window activity name (every day)")
check(TIMCore.parseWindowActivity("tim.rule.r1.g0") == nil, "rule activity is not a window")
check(TIMCore.windowShieldSubtitle(endMinute: 7 * 60) == "7:00 まで", "window shield subtitle")

if failures == 0 { print("TIMCore: all checks passed") } else { print("TIMCore: \(failures) failure(s)"); exit(1) }

// Strict templates and multiple windows
let evening = TIMRuleVersion(
  versionId: "e", effectiveFrom: "2026-12-01", deleted: false, kind: "window",
  windowStartMinute: 9 * 60, windowEndMinute: 10 * 60, windowDays: [2],
  extraWindows: [TIMWindow(start: 20 * 60, end: 21 * 60, days: [2, 3])],
  selectionId: "s", mode: "daily", dailyLimitMinutes: nil, weeklyLimitMinutes: Array(repeating: nil, count: 7))
check(TIMCore.windowActive(evening, now: date(2026, 12, 15, 9, 30), calendar: cal), "windows: first window (Tuesday 9:30)")
check(!TIMCore.windowActive(evening, now: date(2026, 12, 15, 15, 0), calendar: cal), "windows: between windows")
check(TIMCore.windowActive(evening, now: date(2026, 12, 16, 20, 30), calendar: cal), "windows: extra window on Wednesday")
check(TIMCore.activeWindow(evening, now: date(2026, 12, 15, 20, 30), calendar: cal)?.end == 21 * 60, "windows: the open window's end")
check(TIMCore.windows(evening).count == 2, "windows: primary + extra")
let strictRule = TIMRule(id: "r", name: "n", enabled: true, strict: true, releaseAt: date(2026, 12, 15, 12, 0).timeIntervalSince1970 * 1000, versions: [evening])
check(strictRule.isOn(at: date(2026, 12, 15, 11, 59)), "strict: on before the release timer ends")
check(!strictRule.isOn(at: date(2026, 12, 15, 12, 0)), "strict: off once the release timer ended")
check(TIMRule(id: "r", name: "n", enabled: nil, strict: nil, releaseAt: nil, versions: [evening]).isOn(at: Date()), "old rules without a flag are on")
check(TIMCore.releaseActivityName(ruleId: "r1", atMs: 5) == "tim.rel.5.r1", "release activity name")
