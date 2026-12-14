// TIMScheduler.swift
// Registers DeviceActivity monitors from the shared config.
// Called by the app (launch / foreground / config change) and by the
// DeviceActivityMonitor extension (interval start = new day, events), so the
// day rollover works while the app is closed.
//
// Monitors:
//   tim.total               00:00-23:59:59 daily, events h1..h24 over the whole iPhone (notify on even hours)
//                           (only the apps the user chose to limit; none = no monitor, no notifications)
//   tim.rule.<id>.g<gen>    00:00-23:59:59 daily, event "limit" = today's limit for that rule
//   tim.win.<id>.<day|a>    repeating time-of-day window of the template that is on (start/end re-apply the shield)
//   tim.detox.<endsAtMs>    one-shot, from the detox start to its end (releases the detox shield)
//
// Idempotent: a monitor is only re-registered when its signature changes, so
// calling sync() from intervalDidStart cannot loop.

import DeviceActivity
import FamilyControls
import Foundation

public struct TIMSyncResult {
  public var registered: [String] = []
  public var stopped: [String] = []
  public var errors: [String] = []
  public var warnings: [String] = []
}

public enum TIMScheduler {
  static let lock = NSLock()

  static var dailySchedule: DeviceActivitySchedule {
    DeviceActivitySchedule(
      intervalStart: DateComponents(hour: 0, minute: 0, second: 0),
      intervalEnd: DateComponents(hour: 23, minute: 59, second: 59),
      repeats: true)
  }

  static func makeEvent(selection: FamilyActivitySelection?, threshold: DateComponents) -> DeviceActivityEvent {
    let apps = selection?.applicationTokens ?? []
    let cats = selection?.categoryTokens ?? []
    let webs = selection?.webDomainTokens ?? []
    if #available(iOS 17.4, *) {
      // Count today's usage that happened before (re)registration, e.g. after
      // "resume" or a mid-day change. Documented: "Whether the system takes into
      // account the person's device activity before your app starts monitoring".
      return DeviceActivityEvent(applications: apps, categories: cats, webDomains: webs,
                                 threshold: threshold, includesPastActivity: true)
    }
    return DeviceActivityEvent(applications: apps, categories: cats, webDomains: webs, threshold: threshold)
  }

  static var useShortThresholds: Bool {
    #if DEBUG
      return TIMStore.shared.loadConfig().debugShortThresholds == true
    #else
      return false
    #endif
  }

  public static var isAuthorized: Bool {
    let status = AuthorizationCenter.shared.authorizationStatus
    if status == .approved { return true }
    // Newer SDKs add `.approvedWithDataAccess`; match by name to stay source compatible.
    return String(describing: status).hasPrefix("approved")
  }

  @discardableResult
  public static func sync(now: Date = Date(), source: String, store: TIMStore = .shared) -> TIMSyncResult {
    lock.lock()
    defer { lock.unlock() }
    var result = TIMSyncResult()
    let config = store.loadConfig()
    let cal = TIMCore.calendar()
    let dayKey = TIMCore.dayKey(now, calendar: cal)

    // 1. Shields first: clear yesterday's / unlocked / deleted.
    TIMShieldController.reconcile(config: config, now: now, store: store)

    guard isAuthorized else {
      result.errors.append("notAuthorized")
      var state = store.loadMonitorState()
      state.lastSyncAt = now
      state.lastError = "notAuthorized"
      store.saveMonitorState(state)
      return result
    }

    let center = DeviceActivityCenter()
    var state = store.loadMonitorState()
    var desired: [String: (signature: String, limit: Int?, register: () throws -> Void)] = [:]

    // 2. Usage monitor over the whole iPhone (no selection = all activity). It drives the yen
    //    notifications (even hours) and records the hour reached for the evening summary.
    let short = useShortThresholds
    desired[TIMConstants.totalActivityName] = (TIMCore.totalMonitorSignature(short: short), nil, {
      func events(includeTwentyFour: Bool) -> [DeviceActivityEvent.Name: DeviceActivityEvent] {
        var map: [DeviceActivityEvent.Name: DeviceActivityEvent] = [:]
        for h in TIMConstants.usageRecordHours {
          if h == 24 && !includeTwentyFour { continue }
          let threshold = short ? DateComponents(minute: h) : DateComponents(hour: h)
          map[DeviceActivityEvent.Name(TIMCore.usageEventName(hours: h))] = makeEvent(selection: nil, threshold: threshold)
        }
        return map
      }
      do {
        try center.startMonitoring(DeviceActivityName(TIMConstants.totalActivityName),
                                   during: dailySchedule, events: events(includeTwentyFour: true))
      } catch {
        // A 24h threshold equals the whole interval and may be rejected.
        result.warnings.append("total24hRejected: \(error)")
        try center.startMonitoring(DeviceActivityName(TIMConstants.totalActivityName),
                                   during: dailySchedule, events: events(includeTwentyFour: false))
      }
    })

    // 2b. Evening summary: a daily schedule starting at 21:00 (intervalDidStart posts the notification).
    desired[TIMConstants.eveningActivityName] = ("evening;v1", nil, {
      let schedule = DeviceActivitySchedule(
        intervalStart: DateComponents(hour: TIMConstants.eveningStartHour, minute: 0, second: 0),
        intervalEnd: DateComponents(hour: TIMConstants.eveningStartHour + 1, minute: 0, second: 0),
        repeats: true)
      try center.startMonitoring(DeviceActivityName(TIMConstants.eveningActivityName), during: schedule, events: [:])
    })

    // 3. Per-rule monitors (skipped entirely during bulk unlock).
    if !config.bulkUnlock.active {
      for rule in config.rules.prefix(TIMConstants.maxRules) where rule.isOn(at: now) {
        guard let version = TIMCore.effectiveVersion(rule, dayKey: dayKey), version.kind != "window",
          let selectionId = version.selectionId,
          let selection = TIMSelections.load(selectionId, store: store),
          !TIMSelections.isEmpty(selection)
        else { continue }
        let limit = TIMCore.limitMinutes(version, weekday: TIMCore.weekdayIndex(now, calendar: cal))
        let name = TIMCore.ruleActivityName(ruleId: rule.id, generation: config.bulkUnlock.generation)
        let signature = TIMCore.ruleMonitorSignature(dayKey: dayKey, limitMinutes: limit,
                                                     generation: config.bulkUnlock.generation,
                                                     selectionId: selectionId)
        desired[name] = (signature, limit, {
          var events: [DeviceActivityEvent.Name: DeviceActivityEvent] = [:]
          if let limit = limit {
            events[DeviceActivityEvent.Name(TIMConstants.ruleLimitEventName)] =
              makeEvent(selection: selection, threshold: DateComponents(minute: limit))
          }
          // "No limit today" still keeps a monitor so intervalDidStart fires tomorrow.
          try center.startMonitoring(DeviceActivityName(name), during: dailySchedule, events: events)
        })
      }
    }

    // 3a. Window templates: one repeating schedule per weekday (a single one when every day). The shield is
    //     applied / released by reconcileWindows (clock based); the schedule only wakes the extension.
    if !config.bulkUnlock.active {
      for rule in config.rules.prefix(TIMConstants.maxRules) where rule.isOn(at: now) {
        guard let version = TIMCore.effectiveVersion(rule, dayKey: dayKey), version.kind == "window",
          let selectionId = version.selectionId,
          TIMSelections.isAll(selectionId) || TIMSelections.load(selectionId, store: store).map({ !TIMSelections.isEmpty($0) }) == true
        else { continue }
        for (index, window) in TIMCore.windows(version).prefix(TIMConstants.maxWindowsPerTemplate).enumerated() {
          let start = window.start, end = window.end
          guard start != end else { continue }
          let days = Array(Set(window.days.filter { $0 >= 0 && $0 <= 6 })).sorted()
          guard !days.isEmpty else { continue }
          let crosses = end < start
          let signature = TIMCore.windowMonitorSignature(start: start, end: end, days: days, selectionId: selectionId,
                                                         generation: config.bulkUnlock.generation, index: index)
          let targets: [Int?] = days.count == 7 ? [nil] : days.map { Optional($0) }
          // The first window keeps the plain rule id (older registrations), further ones add "~n".
          let owner = index == 0 ? rule.id : "\(rule.id)~\(index)"
          for day in targets {
            let name = TIMCore.windowActivityName(ruleId: owner, day: day)
            desired[name] = (signature, nil, {
              func components(minute: Int, weekday: Int?) -> DateComponents {
                // Calendar weekday: 1 = Sunday ... 7 = Saturday.
                return DateComponents(hour: minute / 60, minute: minute % 60, second: 0, weekday: weekday.map { $0 + 1 })
              }
              let endDay = day.map { crosses ? ($0 + 1) % 7 : $0 }
              let schedule = DeviceActivitySchedule(
                intervalStart: components(minute: start, weekday: day),
                intervalEnd: components(minute: end, weekday: endDay), repeats: true)
              try center.startMonitoring(DeviceActivityName(name), during: schedule, events: [:])
            })
          }
        }
      }
    }

    // 3a'. Strict templates in their 24 hour release timer: a one-shot monitor that ends with the timer,
    //      so the shield is released even when the app is closed (the clock decides: see TIMRule.isOn).
    for rule in config.rules.prefix(TIMConstants.maxRules) {
      guard rule.strict == true, rule.enabled != false, let at = rule.releaseAt, at - now.timeIntervalSince1970 * 1000 > 3000 else { continue }
      let atMs = Int64(at)
      let name = TIMCore.releaseActivityName(ruleId: rule.id, atMs: atMs)
      desired[name] = ("release;\(atMs)", nil, {
        func components(_ date: Date) -> DateComponents {
          let c = cal.dateComponents([.year, .month, .day, .hour, .minute, .second], from: date)
          return DateComponents(year: c.year, month: c.month, day: c.day, hour: c.hour, minute: c.minute, second: c.second)
        }
        let schedule = DeviceActivitySchedule(
          intervalStart: components(now.addingTimeInterval(-60)),
          intervalEnd: components(Date(timeIntervalSince1970: at / 1000)), repeats: false)
        try center.startMonitoring(DeviceActivityName(name), during: schedule, events: [:])
      })
    }

    // 3b. Digital detox: a one-shot schedule from its start to its end. intervalDidEnd releases the
    //     shield even when the app is closed (the shield itself is applied by reconcileDetox above).
    if let end = TIMCore.detoxEnd(config, now: now), let detox = config.detox, let selectionId = detox.selectionId,
      end.timeIntervalSince(now) >= 3
    {
      let endMs = TIMCore.detoxEndsAtMs(end)
      let startedMs = Int64(min(detox.startedAt ?? now.timeIntervalSince1970 * 1000, now.timeIntervalSince1970 * 1000))
      let name = TIMCore.detoxActivityName(endsAtMs: endMs)
      let signature = TIMCore.detoxMonitorSignature(endsAtMs: endMs, startedAtMs: startedMs, selectionId: selectionId)
      desired[name] = (signature, nil, {
        func components(_ date: Date) -> DateComponents {
          let c = cal.dateComponents([.year, .month, .day, .hour, .minute, .second], from: date)
          return DateComponents(year: c.year, month: c.month, day: c.day, hour: c.hour, minute: c.minute, second: c.second)
        }
        let schedule = DeviceActivitySchedule(
          intervalStart: components(Date(timeIntervalSince1970: Double(startedMs) / 1000)),
          intervalEnd: components(end), repeats: false)
        try center.startMonitoring(DeviceActivityName(name), during: schedule, events: [:])
      })
    }

    // 4. Stop monitors that are no longer desired (old generation, deleted rule, unlock).
    let active = Set(center.activities.map { $0.rawValue })
    let toStop = active.filter { $0.hasPrefix("tim.") && desired[$0] == nil }
    if !toStop.isEmpty {
      center.stopMonitoring(toStop.map { DeviceActivityName($0) })
      for n in toStop { state.records.removeValue(forKey: n) }
      result.stopped = Array(toStop)
    }
    for key in state.records.keys where desired[key] == nil { state.records.removeValue(forKey: key) }

    // 5. (Re)register changed monitors.
    for (name, entry) in desired {
      let current = state.records[name]
      let upToDate = current?.signature == entry.signature
        && (name == TIMConstants.totalActivityName || name == TIMConstants.eveningActivityName
          || name.hasPrefix(TIMConstants.detoxActivityPrefix) || name.hasPrefix(TIMCore.windowActivityPrefix)
          || name.hasPrefix(TIMCore.releaseActivityPrefix)
          || current?.dayKey == dayKey)
        && active.contains(name)
      if upToDate { continue }
      do {
        if active.contains(name) { center.stopMonitoring([DeviceActivityName(name)]) }
        try entry.register()
        state.records[name] = TIMMonitorRecord(activity: name, dayKey: dayKey,
                                               signature: entry.signature, limitMinutes: entry.limit)
        result.registered.append(name)
      } catch {
        result.errors.append("\(name): \(error)")
      }
    }

    state.lastSyncAt = now
    state.lastError = result.errors.first
    state.warnings = result.warnings
    store.saveMonitorState(state)
    if !result.registered.isEmpty || !result.stopped.isEmpty || !result.errors.isEmpty {
      store.log("sync/\(source)", "registered=\(result.registered) stopped=\(result.stopped) errors=\(result.errors)")
    }
    return result
  }
}
