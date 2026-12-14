// StatsSummary.swift
// Data for the 統計 tab: totals per hour (today) or per day (this week), the goals, the top 10 apps.
import Foundation
import ManagedSettings

struct StatsBucket: Identifiable {
  let id: Int
  let start: Date
  let seconds: TimeInterval
  /// Week only: the goal of that weekday in minutes (nil = no goal).
  let goalMinutes: Int?
  let isFuture: Bool
}

struct StatsSummary {
  enum Period { case day, week }
  let period: Period
  let totalSeconds: TimeInterval
  let hasData: Bool
  let buckets: [StatsBucket]
  let apps: [AppUsage]            // top 10
  /// Day: today's goal. Week: the goals of the days up to today, added up.
  let goalMinutes: Int?
  /// Week: usage of the days up to today (the amount the goal above is compared with).
  let comparedSeconds: TimeInterval
  /// Week: days (up to today) that stayed within their goal / days (up to today) that have a goal.
  let achievedDays: Int
  let goalDays: Int
  let goalsSet: Bool
  let rateYen: Int?
  var signalName: String { period == .day ? "stats-day" : "stats-week" }

  func yen(_ seconds: TimeInterval) -> Int? {
    guard let rate = rateYen, rate > 0 else { return nil }
    return TIMCore.yen(rate: rate, minutes: Int((seconds / 60).rounded()))
  }
}

struct StatsBuilder {
  let period: StatsSummary.Period
  let now: Date
  let cal = TIMCore.calendar()
  var total: TimeInterval = 0
  var perBucket: [Int: TimeInterval] = [:]
  var perApp: [String: AppUsage] = [:]

  init(period: StatsSummary.Period, now: Date) {
    self.period = period
    self.now = now
  }

  /// Day: the hour of the day (0...23). Week: days since the start of the week (0...6).
  private func index(for start: Date) -> Int {
    switch period {
    case .day:
      return cal.component(.hour, from: start)
    case .week:
      let week = TIMCore.weekInterval(containing: now, calendar: cal)
      return cal.dateComponents([.day], from: cal.startOfDay(for: week.start), to: cal.startOfDay(for: start)).day ?? 0
    }
  }

  mutating func addSegment(start: Date, duration: TimeInterval) {
    total += duration
    perBucket[index(for: start), default: 0] += duration
  }

  mutating func addApp(token: ApplicationToken?, key: String, name: String?, duration: TimeInterval) {
    if var existing = perApp[key] {
      existing.seconds += duration
      perApp[key] = existing
    } else {
      perApp[key] = AppUsage(id: key, token: token, name: name, seconds: duration)
    }
  }

  func build(goals: TIMGoals?, rateYen: Int?) -> StatsSummary {
    let apps = perApp.values.filter { $0.seconds >= 60 }.sorted { $0.seconds > $1.seconds }
    let today = cal.startOfDay(for: now)
    var buckets: [StatsBucket] = []
    var goalMinutes: Int?
    var compared: TimeInterval = 0
    var achieved = 0
    var goalDays = 0
    switch period {
    case .day:
      let dayStart = today
      for h in 0..<24 {
        let start = cal.date(byAdding: .hour, value: h, to: dayStart)!
        buckets.append(StatsBucket(id: h, start: start, seconds: perBucket[h] ?? 0, goalMinutes: nil, isFuture: start > now))
      }
      goalMinutes = goals?.minutes(weekday: TIMCore.weekdayIndex(now))
      compared = total
    case .week:
      let week = TIMCore.weekInterval(containing: now, calendar: cal)
      var sum = 0
      for i in 0..<7 {
        let d = cal.date(byAdding: .day, value: i, to: week.start)!
        let g = goals?.minutes(weekday: TIMCore.weekdayIndex(d))
        let secs = perBucket[i] ?? 0
        let future = d > today
        buckets.append(StatsBucket(id: i, start: d, seconds: secs, goalMinutes: g, isFuture: future))
        if !future {
          compared += secs
          if let g = g {
            sum += g
            goalDays += 1
            if secs <= TimeInterval(g * 60) { achieved += 1 }
          }
        }
      }
      goalMinutes = goalDays > 0 ? sum : nil
    }
    return StatsSummary(
      period: period, totalSeconds: total, hasData: total > 0, buckets: buckets,
      apps: Array(apps.prefix(10)), goalMinutes: goalMinutes, comparedSeconds: compared,
      achievedDays: achieved, goalDays: goalDays, goalsSet: goals?.set == true, rateYen: rateYen)
  }
}
