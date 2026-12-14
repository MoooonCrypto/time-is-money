// TIMShieldController.swift
// Applies / removes Shields with one named ManagedSettingsStore per rule,
// so each app limit is independent (X reaching its limit never locks YouTube).

import FamilyControls
import Foundation
import ManagedSettings

public enum TIMShieldController {
  static func storeName(ruleId: String) -> ManagedSettingsStore.Name {
    return ManagedSettingsStore.Name("tim.rule.\(ruleId)")
  }

  public static func apply(ruleId: String, selection: FamilyActivitySelection) {
    let store = ManagedSettingsStore(named: storeName(ruleId: ruleId))
    store.shield.applications = selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
    store.shield.applicationCategories = selection.categoryTokens.isEmpty
      ? nil : .specific(selection.categoryTokens, except: Set())
    store.shield.webDomains = selection.webDomainTokens.isEmpty ? nil : selection.webDomainTokens
    store.shield.webDomainCategories = selection.categoryTokens.isEmpty
      ? nil : .specific(selection.categoryTokens, except: Set())
  }

  /// Every app and website (the "すべてのアプリ" templates).
  public static func applyAll(ruleId: String) {
    let store = ManagedSettingsStore(named: storeName(ruleId: ruleId))
    store.shield.applications = nil
    store.shield.applicationCategories = .all(except: Set())
    store.shield.webDomains = nil
    store.shield.webDomainCategories = .all(except: Set())
  }

  public static func clear(ruleId: String) {
    ManagedSettingsStore(named: storeName(ruleId: ruleId)).clearAllSettings()
  }

  /// Shields a rule for today after its threshold event, guarding against
  /// races with "bulk unlock" written concurrently by the app.
  /// Returns true when a shield remains applied.
  @discardableResult
  public static func shieldForThreshold(ruleId: String, generation: Int, now: Date = Date(),
                                        store: TIMStore = .shared) -> Bool {
    let cal = TIMCore.calendar()
    let config = store.loadConfig()
    guard !config.bulkUnlock.active, config.bulkUnlock.generation == generation else {
      store.log("shield", "ignored rule=\(ruleId): bulk unlock active or stale generation \(generation)")
      return false
    }
    guard let rule = config.rules.first(where: { $0.id == ruleId }),
      let today = TIMCore.todaysLimit(rule, now: now, calendar: cal),
      let selectionId = today.version.selectionId
    else {
      store.log("shield", "ignored rule=\(ruleId): no limit today")
      return false
    }
    // The registered monitor must be for today; otherwise it is a late event.
    let dayKey = TIMCore.dayKey(now, calendar: cal)
    let monitor = store.loadMonitorState().records[TIMCore.ruleActivityName(ruleId: ruleId, generation: generation)]
    if let monitor = monitor, monitor.dayKey != dayKey {
      store.log("shield", "ignored rule=\(ruleId): monitor registered for \(monitor.dayKey)")
      return false
    }
    let registeredLimit = monitor?.limitMinutes ?? today.minutes
    guard TIMCore.isPlausibleForToday(thresholdMinutes: min(registeredLimit, today.minutes), now: now, calendar: cal) else {
      store.log("shield", "ignored rule=\(ruleId): implausible for today (late event)")
      return false
    }
    // If the limit was raised for today (should only happen via next-day change),
    // the registered (lower) threshold is stale: do not shield.
    if registeredLimit < today.minutes {
      store.log("shield", "ignored rule=\(ruleId): registered \(registeredLimit) < today \(today.minutes)")
      return false
    }
    guard let selection = TIMSelections.load(selectionId, store: store), !TIMSelections.isEmpty(selection) else {
      store.log("shield", "ignored rule=\(ruleId): selection missing")
      return false
    }

    apply(ruleId: ruleId, selection: selection)
    var records = store.loadShieldRecords()
    records[ruleId] = TIMShieldRecord(ruleId: ruleId, dayKey: dayKey, limitMinutes: today.minutes,
                                      generation: generation, selectionId: selectionId, appliedAt: now)
    store.saveShieldRecords(records)

    // Re-check: the app may have bulk-unlocked while we were applying.
    let after = store.loadConfig()
    if after.bulkUnlock.active || after.bulkUnlock.generation != generation {
      clear(ruleId: ruleId)
      var r = store.loadShieldRecords()
      r.removeValue(forKey: ruleId)
      store.saveShieldRecords(r)
      store.log("shield", "rolled back rule=\(ruleId): bulk unlock raced")
      return false
    }
    store.log("shield", "applied rule=\(ruleId) limit=\(today.minutes)")
    return true
  }

  /// Removes shields that do not belong to today, belong to deleted rules,
  /// or exist while bulk unlock is active.
  public static func reconcile(config: TIMConfig, now: Date = Date(), store: TIMStore = .shared) {
    let dayKey = TIMCore.dayKey(now)
    var records = store.loadShieldRecords()
    var changed = false
    for (ruleId, record) in records {
      let ruleStillLimitedToday = config.rules.first(where: { $0.id == ruleId })
        .flatMap { TIMCore.todaysLimit($0, now: now) } != nil
      if config.bulkUnlock.active || record.dayKey != dayKey || !ruleStillLimitedToday
        || record.generation != config.bulkUnlock.generation
      {
        clear(ruleId: ruleId)
        records.removeValue(forKey: ruleId)
        changed = true
        store.log("shield", "cleared rule=\(ruleId) (day=\(record.dayKey), unlock=\(config.bulkUnlock.active))")
      }
    }
    if config.bulkUnlock.active {
      // Also clear stores for rules that never recorded a shield (belt and braces).
      for rule in config.rules { clear(ruleId: rule.id) }
    }
    if changed { store.saveShieldRecords(records) }
    reconcileWindows(config: config, now: now, store: store)
    reconcileDetox(config: config, now: now, store: store)
  }

  // MARK: Time-of-day windows (template kind "window"; no shield record, the clock decides)

  /// Makes every window template's store match the clock: shielded inside its window while the template
  /// is on, released otherwise. Idempotent. `skew` moves the clock forward for monitor callbacks, which
  /// can fire a moment before the boundary they announce.
  public static func reconcileWindows(config: TIMConfig, now: Date = Date(), skew: TimeInterval = 0,
                                      store: TIMStore = .shared) {
    let at = now.addingTimeInterval(skew)
    let cal = TIMCore.calendar()
    let key = TIMCore.dayKey(at, calendar: cal)
    for rule in config.rules {
      let version = TIMCore.effectiveVersion(rule, dayKey: key)
      guard version?.kind == "window" else { continue }
      guard let v = version, rule.isOn(at: at), !config.bulkUnlock.active, TIMCore.windowActive(v, now: at, calendar: cal),
        let id = v.selectionId
      else {
        clear(ruleId: rule.id)
        continue
      }
      if TIMSelections.isAll(id) {
        applyAll(ruleId: rule.id)
      } else if let selection = TIMSelections.load(id, store: store), !TIMSelections.isEmpty(selection) {
        apply(ruleId: rule.id, selection: selection)
      } else {
        clear(ruleId: rule.id)
      }
    }
  }

  /// The end of the window the given token is shielded by right now (for the Shield text).
  public static func windowEnd(containing app: ApplicationToken?, category: ActivityCategoryToken?,
                               webDomain: WebDomainToken?, now: Date = Date(), store: TIMStore = .shared) -> (name: String, endMinute: Int)? {
    let config = store.loadConfig()
    let cal = TIMCore.calendar()
    let key = TIMCore.dayKey(now, calendar: cal)
    for rule in config.rules where rule.isOn(at: now) {
      guard let v = TIMCore.effectiveVersion(rule, dayKey: key), let window = TIMCore.activeWindow(v, now: now, calendar: cal),
        let id = v.selectionId
      else { continue }
      let end = window.end
      if TIMSelections.isAll(id) { return (rule.name, end) }
      guard let sel = TIMSelections.load(id, store: store) else { continue }
      if let app = app, sel.applicationTokens.contains(app) { return (rule.name, end) }
      if let category = category, sel.categoryTokens.contains(category) { return (rule.name, end) }
      if let webDomain = webDomain, sel.webDomainTokens.contains(webDomain) { return (rule.name, end) }
    }
    return nil
  }

  // MARK: Digital detox (its own store, independent of the per-rule limits)

  static var detoxStore: ManagedSettingsStore {
    return ManagedSettingsStore(named: ManagedSettingsStore.Name(TIMConstants.detoxStoreName))
  }

  public static func clearDetox() {
    detoxStore.clearAllSettings()
  }

  /// Makes the detox store match the config: the chosen apps are shielded while a detox runs and
  /// released otherwise. Idempotent, so it is safe to call from every sync.
  /// `endedEndsAtMs`: the end of the detox whose monitor just ended (intervalDidEnd). The monitor can
  /// fire a moment before endsAt, so a detox within 3 seconds of its end counts as over as well.
  @discardableResult
  public static func reconcileDetox(config: TIMConfig, now: Date = Date(), endedEndsAtMs: Int64? = nil,
                                    store: TIMStore = .shared) -> Date? {
    var running = TIMCore.detoxEnd(config, now: now)
    if let end = running {
      let ended = endedEndsAtMs.map { $0 == TIMCore.detoxEndsAtMs(end) } ?? false
      if ended || end.timeIntervalSince(now) < 3 { running = nil }
    }
    guard let end = running, let id = config.detox?.selectionId,
      let selection = TIMSelections.load(id, store: store), !TIMSelections.isEmpty(selection)
    else {
      clearDetox()
      return nil
    }
    let target = detoxStore
    target.shield.applications = selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
    target.shield.applicationCategories = selection.categoryTokens.isEmpty
      ? nil : .specific(selection.categoryTokens, except: Set())
    target.shield.webDomains = selection.webDomainTokens.isEmpty ? nil : selection.webDomainTokens
    target.shield.webDomainCategories = selection.categoryTokens.isEmpty
      ? nil : .specific(selection.categoryTokens, except: Set())
    return end
  }

  /// The end of the running detox when the given token is one of its apps (for the Shield text).
  public static func detoxEnd(containing app: ApplicationToken?, category: ActivityCategoryToken?,
                              webDomain: WebDomainToken?, now: Date = Date(), store: TIMStore = .shared) -> Date? {
    let config = store.loadConfig()
    guard let end = TIMCore.detoxEnd(config, now: now), let id = config.detox?.selectionId,
      let sel = TIMSelections.load(id, store: store)
    else { return nil }
    if let app = app, sel.applicationTokens.contains(app) { return end }
    if let category = category, sel.categoryTokens.contains(category) { return end }
    if let webDomain = webDomain, sel.webDomainTokens.contains(webDomain) { return end }
    return nil
  }

  /// Finds the shield record whose selection contains the given token.
  public static func record(containing app: ApplicationToken?, category: ActivityCategoryToken?,
                            webDomain: WebDomainToken?, store: TIMStore = .shared) -> TIMShieldRecord? {
    let today = TIMCore.dayKey(Date())
    for record in store.loadShieldRecords().values where record.dayKey == today {
      guard let sel = TIMSelections.load(record.selectionId, store: store) else { continue }
      if let app = app, sel.applicationTokens.contains(app) { return record }
      if let category = category, sel.categoryTokens.contains(category) { return record }
      if let webDomain = webDomain, sel.webDomainTokens.contains(webDomain) { return record }
    }
    return nil
  }
}
