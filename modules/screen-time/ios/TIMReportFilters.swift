// TIMReportFilters.swift (app module only)
// Builds the DeviceActivityFilter for each range shown in the app. Kept out of
// targets/_shared so the memory-limited monitor/shield extensions do not link
// SwiftUI. Usage numbers are aggregated and rendered inside the report
// extension only; they are never exported to the app, TypeScript or the App Group.

import DeviceActivity
import FamilyControls
import Foundation
import SwiftUI

@available(iOS 16.0, *)
extension DeviceActivityReport.Context {
  static let timToday = Self(TIMConstants.reportContextToday)
  static let timWeek = Self(TIMConstants.reportContextWeek)
  static let timTotal = Self(TIMConstants.reportContextTotal)
  static let timLimits = Self(TIMConstants.reportContextLimits)
  static let timStatsDay = Self(TIMConstants.reportContextStatsDay)
  static let timStatsWeek = Self(TIMConstants.reportContextStatsWeek)
}

@available(iOS 16.0, *)
public enum TIMReportFilters {
  /// The apps/categories/domains of all rules effective today (the limits section only).
  /// nil = no rules: the app shows nothing there (an empty filter would mean "everything").
  static func targets(now: Date = Date()) -> FamilyActivitySelection? {
    let cal = TIMCore.calendar()
    let config = TIMStore.shared.loadConfig()
    return TIMSelections.union(config: config, dayKey: TIMCore.dayKey(now, calendar: cal))?.selection
  }

  /// today / week / total: the whole iPhone (no app filter). limits: only the limited apps, today.
  static func filter(range: String, now: Date = Date()) -> (DeviceActivityReport.Context, DeviceActivityFilter) {
    let cal = TIMCore.calendar()
    let devices = DeviceActivityFilter.Devices([.iPhone])
    switch range {
    case "limits":
      let t = targets(now: now)
      return (.timLimits, DeviceActivityFilter(
        segment: .daily(during: TIMCore.dayInterval(containing: now, calendar: cal)),
        users: .all, devices: devices,
        applications: t?.applicationTokens ?? [], categories: t?.categoryTokens ?? [],
        webDomains: t?.webDomainTokens ?? []))
    case "stats-day":
      return (.timStatsDay, DeviceActivityFilter(
        segment: .hourly(during: TIMCore.dayInterval(containing: now, calendar: cal)),
        users: .all, devices: devices))
    case "stats-week":
      return (.timStatsWeek, DeviceActivityFilter(
        segment: .daily(during: TIMCore.weekInterval(containing: now, calendar: cal)),
        users: .all, devices: devices))
    case "week":
      return (.timWeek, DeviceActivityFilter(
        segment: .daily(during: TIMCore.weekInterval(containing: now, calendar: cal)),
        users: .all, devices: devices))
    case "total":
      let today = TIMCore.dayInterval(containing: now, calendar: cal)
      let start = cal.date(byAdding: .day, value: -TIMConstants.totalLookbackDays, to: today.start)!
      return (.timTotal, DeviceActivityFilter(
        segment: .daily(during: DateInterval(start: start, end: today.end)),
        users: .all, devices: devices))
    default:
      return (.timToday, DeviceActivityFilter(
        segment: .daily(during: TIMCore.dayInterval(containing: now, calendar: cal)),
        users: .all, devices: devices))
    }
  }
}
