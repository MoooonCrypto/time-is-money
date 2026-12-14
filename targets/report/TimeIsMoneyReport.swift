// TimeIsMoneyReport.swift
// DeviceActivityReport extension: aggregates and renders usage + yen.
// The data stays inside this extension (Apple's privacy model); the app only
// embeds the rendered view.

import DeviceActivity
import FamilyControls
import SwiftUI

@main
struct TimeIsMoneyReport: DeviceActivityReportExtension {
  var body: some DeviceActivityReportScene {
    UsageReportScene(context: .timToday) { UsageReportView(summary: $0) }
    UsageReportScene(context: .timWeek) { UsageReportView(summary: $0) }
    UsageReportScene(context: .timTotal) { UsageReportView(summary: $0) }
    LimitsReportScene(context: .timLimits) { LimitsReportView(summary: $0) }
    StatsReportScene(context: .timStatsDay, period: .day) { StatsReportView(summary: $0) }
    StatsReportScene(context: .timStatsWeek, period: .week) { StatsReportView(summary: $0) }
  }
}

/// Today's usage of each limit vs. its limit (remaining time). Usage stays in this extension.
struct LimitsReportScene: DeviceActivityReportScene {
  let context: DeviceActivityReport.Context
  let content: (LimitsSummary) -> LimitsReportView

  func makeConfiguration(representing data: DeviceActivityResults<DeviceActivityData>) async -> LimitsSummary {
    let now = Date()
    let config = TIMStore.shared.loadConfig()
    let dayKey = TIMCore.dayKey(now)
    var rules: [(row: LimitRow, selection: FamilyActivitySelection)] = []
    for rule in config.rules.prefix(TIMConstants.maxRules) {
      guard let version = TIMCore.effectiveVersion(rule, dayKey: dayKey),
        let id = version.selectionId,
        let selection = TIMSelections.load(id),
        !TIMSelections.isEmpty(selection)
      else { continue }
      let limit = TIMCore.limitMinutes(version, weekday: TIMCore.weekdayIndex(now))
      // No group name (empty or an old "制限1"): the single item is shown under its own name.
      let itemCount = selection.applicationTokens.count + selection.categoryTokens.count + selection.webDomainTokens.count
      let name = isAutoRuleName(rule.name) ? (itemCount > 1 ? "複数のアプリ" : "") : rule.name
      let token: LabelToken? =
        selection.applicationTokens.first.map { .app($0) }
        ?? selection.categoryTokens.first.map { .category($0) }
        ?? selection.webDomainTokens.first.map { .web($0) }
      rules.append((LimitRow(id: rule.id, name: name, labelToken: token, usedSeconds: 0, limitMinutes: limit), selection))
    }
    // Attribute each app / web domain to the rules whose selection contains it (an item shared by
    // two rules counts for both; a category selection counts every app of that category).
    for await deviceData in data {
      for await segment in deviceData.activitySegments {
        for await category in segment.categories {
          let categoryToken = category.category.token
          for await app in category.applications {
            for i in rules.indices {
              let sel = rules[i].selection
              if let t = app.application.token, sel.applicationTokens.contains(t) {
                rules[i].row.usedSeconds += app.totalActivityDuration
              } else if let c = categoryToken, sel.categoryTokens.contains(c) {
                rules[i].row.usedSeconds += app.totalActivityDuration
              }
            }
          }
          for await web in category.webDomains {
            for i in rules.indices {
              let sel = rules[i].selection
              if let t = web.webDomain.token, sel.webDomainTokens.contains(t) {
                rules[i].row.usedSeconds += web.totalActivityDuration
              }
            }
          }
        }
      }
    }
    return LimitsSummary(rows: rules.map { $0.row }, rateYen: config.hourlyRateYen)
  }
}

/// Same rule as the app (src/domain/rules.ts isAutoName): empty or the old numbered default.
func isAutoRuleName(_ name: String) -> Bool {
  let n = name.trimmingCharacters(in: .whitespaces)
  if n.isEmpty { return true }
  guard n.hasPrefix("制限") else { return false }
  let rest = n.dropFirst(2)
  return !rest.isEmpty && rest.allSatisfy { $0.isASCII && $0.isNumber }
}

struct UsageReportScene: DeviceActivityReportScene {
  let context: DeviceActivityReport.Context
  let content: (UsageSummary) -> UsageReportView

  func makeConfiguration(representing data: DeviceActivityResults<DeviceActivityData>) async -> UsageSummary {
    let kind: UsageSummary.Kind =
      context == .timWeek ? .week : (context == .timTotal ? .total : .today)
    var builder = UsageSummaryBuilder(kind: kind, now: Date())
    for await deviceData in data {
      for await segment in deviceData.activitySegments {
        builder.addSegment(start: segment.dateInterval.start, duration: segment.totalActivityDuration)
        for await category in segment.categories {
          for await app in category.applications {
            builder.addApp(token: app.application.token,
                           key: app.application.bundleIdentifier ?? app.application.localizedDisplayName ?? "?",
                           name: app.application.localizedDisplayName,
                           duration: app.totalActivityDuration)
          }
        }
      }
    }
    return builder.build(rateYen: TIMStore.shared.loadConfig().hourlyRateYen)
  }
}

/// The 統計 tab: totals per hour (today) or per day (this week), the goals, and the top 10 apps.
/// Usage stays in this extension; only the rendered view reaches the app.
struct StatsReportScene: DeviceActivityReportScene {
  let context: DeviceActivityReport.Context
  let period: StatsSummary.Period
  let content: (StatsSummary) -> StatsReportView

  func makeConfiguration(representing data: DeviceActivityResults<DeviceActivityData>) async -> StatsSummary {
    var builder = StatsBuilder(period: period, now: Date())
    for await deviceData in data {
      for await segment in deviceData.activitySegments {
        builder.addSegment(start: segment.dateInterval.start, duration: segment.totalActivityDuration)
        for await category in segment.categories {
          for await app in category.applications {
            builder.addApp(token: app.application.token,
                           key: app.application.bundleIdentifier ?? app.application.localizedDisplayName ?? "?",
                           name: app.application.localizedDisplayName,
                           duration: app.totalActivityDuration)
          }
        }
      }
    }
    let config = TIMStore.shared.loadConfig()
    return builder.build(goals: config.goals, rateYen: config.hourlyRateYen)
  }
}
