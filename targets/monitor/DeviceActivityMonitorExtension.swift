// DeviceActivityMonitorExtension.swift
// Runs without the app being open.
//  - intervalDidStart: new day (or re-registration) -> clear yesterday's shields,
//    register today's per-rule thresholds (weekday rules, pending changes).
//  - eventDidReachThreshold on tim.rule.*: shield that rule's apps for the rest of today.
//  - eventDidReachThreshold on tim.total: cumulative-usage yen notification (once per day/threshold).

import DeviceActivity
import Foundation
import ManagedSettings
import UserNotifications

class DeviceActivityMonitorExtension: DeviceActivityMonitor {
  let store = TIMStore.shared

  override func intervalDidStart(for activity: DeviceActivityName) {
    super.intervalDidStart(for: activity)
    store.log("monitor", "intervalDidStart \(activity.rawValue)")
    if activity.rawValue == TIMConstants.eveningActivityName {
      handleEveningSummary(now: Date())
    }
    // A window opens: apply its shield (a few seconds ahead, the callback can come early).
    if TIMCore.parseWindowActivity(activity.rawValue) != nil {
      TIMShieldController.reconcileWindows(config: store.loadConfig(), skew: 3, store: store)
    }
    TIMScheduler.sync(source: "intervalDidStart")
  }

  override func intervalDidEnd(for activity: DeviceActivityName) {
    super.intervalDidEnd(for: activity)
    // Intentionally no limit-shield changes here: stopMonitoring() during a re-sync
    // also calls intervalDidEnd, and today's shields must survive that.
    store.log("monitor", "intervalDidEnd \(activity.rawValue)")
    // The detox is the exception: its monitor ends exactly when the detox does. A re-registered detox
    // (new end time) has a different activity name, so an old monitor ending cannot release a new one.
    // A window closes (the clock decides, so a re-sync that stops the monitor is harmless).
    if TIMCore.parseWindowActivity(activity.rawValue) != nil {
      TIMShieldController.reconcileWindows(config: store.loadConfig(), skew: 3, store: store)
    }
    // A strict template's release timer ended: it counts as off now (a few seconds of skew for early callbacks).
    if activity.rawValue.hasPrefix(TIMCore.releaseActivityPrefix) {
      TIMShieldController.reconcile(config: store.loadConfig(), now: Date().addingTimeInterval(3), store: store)
    }
    if let endedAtMs = TIMCore.parseDetoxActivity(activity.rawValue) {
      TIMShieldController.reconcileDetox(config: store.loadConfig(), endedEndsAtMs: endedAtMs, store: store)
    }
  }

  override func eventDidReachThreshold(_ event: DeviceActivityEvent.Name, activity: DeviceActivityName) {
    super.eventDidReachThreshold(event, activity: activity)
    let now = Date()
    store.log("monitor", "threshold \(activity.rawValue)/\(event.rawValue)")

    if activity.rawValue == TIMConstants.totalActivityName {
      handleUsageThreshold(event: event.rawValue, now: now)
      return
    }
    if let parsed = TIMCore.parseRuleActivity(activity.rawValue),
      event.rawValue == TIMConstants.ruleLimitEventName
    {
      // Make sure today's registration is in place (missed midnight callback),
      // then decide whether this event really belongs to today.
      TIMScheduler.sync(now: now, source: "ruleEvent")
      TIMShieldController.shieldForThreshold(ruleId: parsed.ruleId, generation: parsed.generation, now: now)
    }
  }

  private func handleUsageThreshold(event: String, now: Date) {
    guard let hours = TIMCore.parseUsageEvent(event) else { return }
    let config = store.loadConfig()
    #if DEBUG
      let thresholdMinutes = config.debugShortThresholds == true ? hours : hours * 60
    #else
      let thresholdMinutes = hours * 60
    #endif
    let cal = TIMCore.calendar()
    guard TIMCore.isPlausibleForToday(thresholdMinutes: thresholdMinutes, now: now, calendar: cal) else {
      store.log("usage", "ignored late event h\(hours)")
      return
    }
    let dayKey = TIMCore.dayKey(now, calendar: cal)
    let marked = TIMCore.markNotified(store.loadNotified(), dayKey: dayKey, hours: hours)
    guard marked.isNew else {
      store.log("usage", "duplicate h\(hours) on \(dayKey)")
      return
    }
    store.saveNotified(marked.map)
    // Every hour is recorded (for the evening summary); only even hours notify.
    guard TIMConstants.usageThresholdHours.contains(hours) else { return }
    // iOS can deliver several thresholds in a burst (after the phone was idle, or when monitoring is
    // re-registered). A lower hour that arrives after a higher one is stale: do not announce it.
    if TIMCore.highestReachedHour(marked.map, dayKey: dayKey) > hours {
      store.log("usage", "skipped stale h\(hours) (higher already reached)")
      return
    }
    #if DEBUG
      let devPrefix = config.debugShortThresholds == true ? "[DEV 短縮: 実際は\(hours)分] " : ""
    #else
      let devPrefix = ""
    #endif
    postNotification(hours: hours, rate: config.hourlyRateYen, dayKey: dayKey, prefix: devPrefix)
  }

  /// 21:00: tell the usage so far today (lower bound: the highest whole hour reached). Once per day:
  /// registering the schedule while it is running also calls intervalDidStart.
  private func handleEveningSummary(now: Date) {
    let cal = TIMCore.calendar()
    guard cal.component(.hour, from: now) >= TIMConstants.eveningStartHour else { return }
    let dayKey = TIMCore.dayKey(now, calendar: cal)
    let marked = TIMCore.markNotified(store.loadNotified(), dayKey: dayKey, hours: TIMConstants.eveningMarker)
    guard marked.isNew else { return }
    store.saveNotified(marked.map)
    let hours = TIMCore.highestReachedHour(marked.map, dayKey: dayKey)
    let body = TIMCore.eveningNotificationBody(rate: store.loadConfig().hourlyRateYen, hours: hours)
    post(title: "Time Is Money", body: body,
         identifier: "\(TIMConstants.usageNotificationPrefix)\(dayKey).evening", type: "evening")
  }

  private func post(title: String, body: String, identifier: String, type: String) {
    let center = UNUserNotificationCenter.current()
    let done = DispatchSemaphore(value: 0)
    center.getNotificationSettings { settings in
      guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional
        || settings.authorizationStatus == .ephemeral
      else {
        done.signal()
        return
      }
      let content = UNMutableNotificationContent()
      content.title = title
      content.body = body
      content.sound = .default
      content.threadIdentifier = "tim.usage"
      content.userInfo = [
        "url": TIMConstants.statsDeepLink,
        "body": ["url": TIMConstants.statsDeepLink, "type": type],
      ]
      center.add(UNNotificationRequest(identifier: identifier, content: content, trigger: nil)) { error in
        self.store.log("usage", "posted \(type) error=\(String(describing: error))")
        done.signal()
      }
    }
    _ = done.wait(timeout: .now() + 5)
  }

  private func postNotification(hours: Int, rate: Int?, dayKey: String, prefix: String) {
    let center = UNUserNotificationCenter.current()
    let done = DispatchSemaphore(value: 0)
    center.getNotificationSettings { settings in
      guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional
        || settings.authorizationStatus == .ephemeral
      else {
        self.store.log("usage", "notification not authorized; skipped h\(hours)")
        done.signal()
        return
      }
      let content = UNMutableNotificationContent()
      content.title = "Time Is Money"
      content.body = prefix + TIMCore.usageNotificationBody(rate: rate, hours: hours)
      content.sound = .default
      content.threadIdentifier = "tim.usage"
      // expo-notifications exposes userInfo["body"] as `data` in JS.
      content.userInfo = [
        "url": TIMConstants.statsDeepLink,
        "body": ["url": TIMConstants.statsDeepLink, "type": "usageThreshold", "hours": hours],
      ]
      // One notification slot per day: a burst of thresholds replaces the previous one instead of
      // stacking 2h / 4h / 6h; and only the first of a burst (nothing delivered in the last 2 minutes)
      // makes a sound.
      let identifier = "\(TIMConstants.usageNotificationPrefix)\(dayKey).latest"
      center.getDeliveredNotifications { delivered in
        let recent = delivered.contains {
          $0.request.identifier == identifier && Date().timeIntervalSince($0.date) < 120
        }
        if recent { content.sound = nil }
        center.add(UNNotificationRequest(identifier: identifier, content: content, trigger: nil)) { error in
          self.store.log("usage", "notified h\(hours) silent=\(recent) error=\(String(describing: error))")
          done.signal()
        }
      }
    }
    _ = done.wait(timeout: .now() + 5)
  }
}
