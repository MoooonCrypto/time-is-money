// App-wide state: settings (persisted in the App Group via the native module),
// permission statuses (re-checked whenever the app returns to the foreground),
// and native limit state for "現在の制限".
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";

import type { MonitorState, ShieldRecord, SyncResult } from "../../modules/screen-time";
import { type AppConfig, parseConfig, serializeConfig } from "../domain/config";
import type { NotificationStatus, ScreenTimeStatus } from "../domain/permissions";
import { compactConfig, referencedSelectionIds } from "../domain/rules";
import { settleReleases } from "../domain/strict";
import { seedDefaultTemplates } from "../domain/templates";
import { getNotificationStatus, requestNotificationPermission } from "../native/notifications";
import { screenTime } from "../native/screenTime";

export interface AppStore {
  loaded: boolean;
  config: AppConfig;
  screenTimeStatus: ScreenTimeStatus;
  screenTimeRequestedThisSession: boolean;
  notificationStatus: NotificationStatus;
  shieldRecords: ShieldRecord[];
  monitorState: MonitorState;
  lastSync: SyncResult | null;
  /** Bumped on foreground so embedded reports re-query iOS. */
  /** Bumped when the statistics must be re-read (rate changed, stale after backgrounding, new day). */
  refreshToken: number;
  /** Same for the limits section (also when the limits themselves change). */
  limitsToken: number;
  updateConfig(fn: (c: AppConfig) => AppConfig): Promise<AppConfig>;
  refresh(): Promise<void>;
  requestScreenTime(): Promise<ScreenTimeStatus>;
  requestNotifications(): Promise<NotificationStatus>;
}

const Ctx = createContext<AppStore | null>(null);

/** Reports older than this are re-read when the app returns to the foreground. */
const STALE_MS = 10 * 60 * 1000;

/** Drops what no longer applies: old days, ended detox, finished 厳格 release timers; adds the default template once. */
function tidy(c: AppConfig): AppConfig {
  const now = new Date();
  return seedDefaultTemplates(settleReleases(compactConfig(c, now), now.getTime()), now);
}

const allowDebug = typeof __DEV__ !== "undefined" && __DEV__;

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  // The App Group read is synchronous, so the saved config is available on first render.
  const [config, setConfig] = useState<AppConfig>(() =>
    tidy(parseConfig(screenTime.loadConfig())),
  );
  const configRef = useRef(config);
  const loaded = true;
  const [screenTimeStatus, setScreenTimeStatus] = useState<ScreenTimeStatus>("checking");
  const [requested, setRequested] = useState(false);
  const [notificationStatus, setNotificationStatus] = useState<NotificationStatus>("undetermined");
  const [shieldRecords, setShieldRecords] = useState<ShieldRecord[]>([]);
  const [monitorState, setMonitorState] = useState<MonitorState>({ warnings: [], activities: [] });
  const [lastSync, setLastSync] = useState<SyncResult | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [limitsToken, setLimitsToken] = useState(0);
  // When the reports were last (re)loaded. They are heavy (5-10 s), so they are NOT reloaded on every
  // refresh or tab switch: only when the data went stale (see STALE_MS) or the inputs changed.
  const reportsLoadedAt = useRef({ at: Date.now(), day: new Date().toDateString() });
  const bumpReports = useCallback((which: "all" | "limits") => {
    if (which === "all") {
      setRefreshToken((t) => t + 1);
      reportsLoadedAt.current = { at: Date.now(), day: new Date().toDateString() };
    }
    setLimitsToken((t) => t + 1);
  }, []);

  const persist = useCallback((next: AppConfig) => {
    configRef.current = next;
    setConfig(next);
    screenTime.saveConfig(serializeConfig(next, { allowDebug }));
  }, []);

  const readNativeState = useCallback(() => {
    setShieldRecords(screenTime.getShieldRecords());
    setMonitorState(screenTime.getMonitorState());
  }, []);

  const sync = useCallback(async () => {
    try {
      const r = await screenTime.syncMonitoring();
      setLastSync(r);
    } catch (e) {
      setLastSync({ registered: [], stopped: [], errors: [String(e)], warnings: [] });
    }
    readNativeState();
  }, [readNativeState]);

  const refresh = useCallback(async () => {
    const [notification, st] = await Promise.all([getNotificationStatus(), screenTime.getStatus()]);
    setScreenTimeStatus(st);
    setNotificationStatus(notification);
    // New day? Drop history that no longer applies (pending changes become current).
    const compacted = tidy(configRef.current);
    if (JSON.stringify(compacted) !== JSON.stringify(configRef.current)) persist(compacted);
    await sync();
  }, [persist, sync]);

  // Initial load: write back the compacted config, drop unreferenced selections, sync monitors.
  useEffect(() => {
    const initial = configRef.current;
    screenTime.saveConfig(serializeConfig(initial, { allowDebug }));
    screenTime.garbageCollectSelections(referencedSelectionIds(initial));
    // Asynchronous refresh (permissions, native state); state updates happen after awaits.
    void Promise.resolve().then(refresh);
  }, [refresh]);

  // Re-check permissions and day rollover whenever the app becomes active
  // (e.g. returning from the Settings app).
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") return;
      void refresh();
      const last = reportsLoadedAt.current;
      if (Date.now() - last.at > STALE_MS || last.day !== new Date().toDateString()) bumpReports("all");
    });
    return () => sub.remove();
  }, [refresh, bumpReports]);

  const updateConfig = useCallback(
    async (fn: (c: AppConfig) => AppConfig) => {
      const prev = configRef.current;
      const next = tidy(fn(prev));
      persist(next);
      await sync();
      // The yen amounts depend on the rate; the limits section on the rules.
      if (next.hourlyRateYen !== prev.hourlyRateYen) bumpReports("all");
      else if (JSON.stringify(next.rules) !== JSON.stringify(prev.rules)) bumpReports("limits");
      return next;
    },
    [persist, sync, bumpReports],
  );

  // A 厳格 release timer that ends while the app is open takes effect right away.
  useEffect(() => {
    const t = setInterval(() => {
      if (configRef.current.rules.some((r) => r.strict && r.releaseAt !== null && r.releaseAt <= Date.now())) void updateConfig((c) => c);
    }, 15_000);
    return () => clearInterval(t);
  }, [updateConfig]);

  const requestScreenTime = useCallback(async () => {
    setRequested(true);
    const s = await screenTime.requestAuthorization();
    setScreenTimeStatus(s);
    await sync();
    return s;
  }, [sync]);

  const requestNotifications = useCallback(async () => {
    const s = await requestNotificationPermission();
    setNotificationStatus(s);
    return s;
  }, []);

  const value = useMemo<AppStore>(
    () => ({
      loaded,
      config,
      screenTimeStatus,
      screenTimeRequestedThisSession: requested,
      notificationStatus,
      shieldRecords,
      monitorState,
      lastSync,
      refreshToken,
      limitsToken,
      updateConfig,
      refresh,
      requestScreenTime,
      requestNotifications,
    }),
    [
      loaded,
      config,
      screenTimeStatus,
      requested,
      notificationStatus,
      shieldRecords,
      monitorState,
      lastSync,
      refreshToken,
      limitsToken,
      updateConfig,
      refresh,
      requestScreenTime,
      requestNotifications,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppStore(): AppStore {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAppStore must be used inside AppStoreProvider");
  return v;
}
