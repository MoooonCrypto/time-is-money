// Persistent settings (device only). Serialized as JSON into the App Group
// (key "tim.config.v1") so the DeviceActivityMonitor / Shield / Report
// extensions can read it. Swift decoder: targets/_shared/TIMCore.swift (TIMConfig).

import type { DayKey } from "./dates";

export type LimitMode = "daily" | "weekly";

/** Minutes per weekday, index 0 = Sunday. null = 制限なし. */
export type WeeklyLimits = (number | null)[];

/** "limit" = a daily usage limit; "window" = the apps are locked during a time of day on chosen weekdays. */
export type RuleKind = "limit" | "window";

/** A further time-of-day window of a template (the first is windowStartMinute/EndMinute/Days). Pro. */
export interface WindowSpan {
  start: number;
  end: number;
  days: number[];
}

export interface RuleVersion {
  versionId: string;
  effectiveFrom: DayKey;
  deleted: boolean;
  kind: RuleKind;
  /** Window only: minutes from midnight. The end may be earlier than the start (crosses midnight). */
  windowStartMinute: number | null;
  windowEndMinute: number | null;
  /** Window only: weekdays (0 = Sunday) on which the window starts. */
  windowDays: number[];
  /** Window only: further windows (at most MAX_WINDOWS - 1). */
  extraWindows: WindowSpan[];
  /** Opaque FamilyActivitySelection id stored natively. */
  selectionId: string | null;
  mode: LimitMode;
  dailyLimitMinutes: number | null;
  weeklyLimitMinutes: WeeklyLimits;
}

export interface Rule {
  id: string;
  name: string;
  /** A template is applied only while it is switched on. Several can be on at once. */
  enabled: boolean;
  /** 厳格: cannot be switched off, edited or deleted; releasing starts a 24 hour timer (releaseAt). */
  strict: boolean;
  /** Epoch ms at which the release timer ends (the template is then switched off and no longer strict). */
  releaseAt: number | null;
  /** Ordered by creation; the latest one with effectiveFrom <= day applies. */
  versions: RuleVersion[];
}

export interface BulkUnlock {
  active: boolean;
  /** Incremented on every unlock/resume; stale monitor events carry an old generation. */
  generation: number;
  changedAt: string | null;
}

/**
 * Digital detox: the apps to lock (a native selection id, kept between detoxes) and, while a
 * detox runs, when it started and ends (epoch ms). endsAt = null means no detox is running.
 */
export type DetoxPreset = "day" | "morning" | "custom";
/** How the end is chosen: "timer" = hours + minutes from now, "until" = a date and time. */
export type DetoxMode = "timer" | "until";

export interface Detox {
  selectionId: string | null;
  startedAt: number | null;
  endsAt: number | null;
  /** The period used last time: the default for the next detox. */
  lastPreset: DetoxPreset;
  /** Length of the last 指定 detox in minutes (the next one defaults to the same length). */
  lastCustomMinutes: number | null;
  /** The way the end was chosen last time (the next detox opens in the same mode). */
  lastMode: DetoxMode;
  /** The last 日時 end as days from that day and minute of the day (the next default repeats it). */
  lastUntilDayOffset: number | null;
  lastUntilMinuteOfDay: number | null;
  /** 厳格: the running detox cannot be released early (only by an emergency release). */
  strict: boolean;
}

/** Daily screen-time goal per weekday (index 0 = Sunday), in minutes; null = no goal that day. */
export interface Goals {
  /** False until the person has been asked (first launch) and confirmed or skipped. */
  set: boolean;
  dailyMinutes: (number | null)[];
}

export const DEFAULT_GOAL_MINUTES = 180;
export const MAX_GOAL_MINUTES = 23 * 60 + 30;

export function defaultGoals(): Goals {
  return { set: false, dailyMinutes: Array(7).fill(DEFAULT_GOAL_MINUTES) };
}

export interface AppConfig {
  schemaVersion: 1;
  hourlyRateYen: number | null;
  onboardingCompleted: boolean;
  rules: Rule[];
  bulkUnlock: BulkUnlock;
  detox: Detox;
  /** The screen-time goals (stats compare real usage with them). */
  goals: Goals;
  /** Emergency releases used (epoch ms), newest last. */
  emergency: { usedAt: number[] };
  /** The ready-made templates (おやすみモード, SNS, 仕事) were added once; deleting them later sticks. */
  defaultsSeeded: boolean;
  /** Development builds only: thresholds in minutes instead of hours. Native ignores it in Release. */
  debugShortThresholds?: boolean;
}

/** Most templates (iOS limits how many monitors can be registered; the real number is not documented). */
export const MAX_RULES = 15;
/** Templates the free plan can have. */
export const FREE_TEMPLATE_LIMIT = 2;
/** Most windows one template can have (each weekday of each window is one schedule). */
export const MAX_WINDOWS = 4;
/** Hours a strict template stays locked after its release was asked for. */
export const RELEASE_HOURS = 24;
/** Emergency releases per calendar month. */
export const EMERGENCY_PER_MONTH = 3;

export function defaultConfig(): AppConfig {
  return {
    schemaVersion: 1,
    hourlyRateYen: null,
    onboardingCompleted: false,
    rules: [],
    bulkUnlock: { active: false, generation: 0, changedAt: null },
    detox: { selectionId: null, startedAt: null, endsAt: null, lastPreset: "day", lastCustomMinutes: null, lastMode: "timer", lastUntilDayOffset: null, lastUntilMinuteOfDay: null, strict: false },
    emergency: { usedAt: [] },
    goals: defaultGoals(),
    defaultsSeeded: false,
  };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function parseWeekly(v: unknown): WeeklyLimits {
  const arr = Array.isArray(v) ? v : [];
  return Array.from({ length: 7 }, (_, i) => {
    const n = num(arr[i]);
    return n !== null && n > 0 ? Math.round(n) : null;
  });
}

function parseMinute(v: unknown): number | null {
  const n = num(v);
  return n !== null && Number.isInteger(n) && n >= 0 && n < 24 * 60 ? n : null;
}

function parseDays(v: unknown): number[] {
  const arr = Array.isArray(v) ? v : [];
  return [...new Set(arr.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
}

function parseExtraWindows(v: unknown): WindowSpan[] {
  if (!Array.isArray(v)) return [];
  return v
    .flatMap((w): WindowSpan[] => {
      if (!isObj(w)) return [];
      const start = parseMinute(w.start);
      const end = parseMinute(w.end);
      const days = parseDays(w.days);
      return start !== null && end !== null && days.length > 0 ? [{ start, end, days }] : [];
    })
    .slice(0, MAX_WINDOWS - 1);
}

function parseVersion(v: unknown): RuleVersion | null {
  if (!isObj(v) || typeof v.versionId !== "string" || typeof v.effectiveFrom !== "string") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.effectiveFrom)) return null;
  const daily = num(v.dailyLimitMinutes);
  return {
    versionId: v.versionId,
    effectiveFrom: v.effectiveFrom,
    deleted: v.deleted === true,
    kind: v.kind === "window" ? "window" : "limit",
    windowStartMinute: parseMinute(v.windowStartMinute),
    windowEndMinute: parseMinute(v.windowEndMinute),
    windowDays: parseDays(v.windowDays),
    extraWindows: parseExtraWindows(v.extraWindows),
    selectionId: typeof v.selectionId === "string" ? v.selectionId : null,
    mode: v.mode === "weekly" ? "weekly" : "daily",
    dailyLimitMinutes: daily !== null && daily > 0 ? Math.round(daily) : null,
    weeklyLimitMinutes: parseWeekly(v.weeklyLimitMinutes),
  };
}

/** Tolerant parser: unknown/invalid input falls back to defaults instead of crashing. */
export function parseConfig(json: string | null | undefined): AppConfig {
  const base = defaultConfig();
  if (!json) return base;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return base;
  }
  if (!isObj(raw)) return base;
  const rate = num(raw.hourlyRateYen);
  const rules: Rule[] = Array.isArray(raw.rules)
    ? raw.rules.flatMap((r): Rule[] => {
        if (!isObj(r) || typeof r.id !== "string") return [];
        const versions = Array.isArray(r.versions)
          ? r.versions.map(parseVersion).filter((x): x is RuleVersion => x !== null)
          : [];
        if (versions.length === 0) return [];
        const releaseAt = num(r.releaseAt);
        const strict = r.strict === true;
        return [
          {
            id: r.id,
            name: typeof r.name === "string" ? r.name : "",
            enabled: r.enabled !== false,
            strict,
            releaseAt: strict && releaseAt !== null && releaseAt > 0 ? Math.round(releaseAt) : null,
            versions,
          },
        ];
      })
    : [];
  const bu = isObj(raw.bulkUnlock) ? raw.bulkUnlock : {};
  const dx = isObj(raw.detox) ? raw.detox : {};
  const dxStart = num(dx.startedAt);
  const dxEnd = num(dx.endsAt);
  const dxRunning = dxStart !== null && dxEnd !== null && dxEnd > dxStart;
  const em = isObj(raw.emergency) ? raw.emergency : {};
  const gl = isObj(raw.goals) ? raw.goals : {};
  const glArr = Array.isArray(gl.dailyMinutes) ? gl.dailyMinutes : [];
  const goals: Goals = {
    set: gl.set === true,
    dailyMinutes: Array.from({ length: 7 }, (_, i) => {
      const n = num(glArr[i]);
      return n !== null && n > 0 ? Math.min(MAX_GOAL_MINUTES, Math.round(n)) : gl.set === true ? null : DEFAULT_GOAL_MINUTES;
    }),
  };
  return {
    schemaVersion: 1,
    hourlyRateYen: rate !== null && rate > 0 ? Math.round(rate) : null,
    onboardingCompleted: raw.onboardingCompleted === true,
    rules,
    bulkUnlock: {
      active: bu.active === true,
      generation: num(bu.generation) ?? 0,
      changedAt: typeof bu.changedAt === "string" ? bu.changedAt : null,
    },
    detox: {
      selectionId: typeof dx.selectionId === "string" ? dx.selectionId : null,
      startedAt: dxRunning ? Math.round(dxStart) : null,
      endsAt: dxRunning ? Math.round(dxEnd) : null,
      lastPreset: dx.lastPreset === "morning" || dx.lastPreset === "custom" ? dx.lastPreset : "day",
      lastCustomMinutes: num(dx.lastCustomMinutes) !== null && (num(dx.lastCustomMinutes) as number) > 0 ? Math.round(num(dx.lastCustomMinutes) as number) : null,
      lastMode: dx.lastMode === "until" ? "until" : "timer",
      lastUntilDayOffset: num(dx.lastUntilDayOffset) !== null && (num(dx.lastUntilDayOffset) as number) >= 0 ? Math.round(num(dx.lastUntilDayOffset) as number) : null,
      strict: dx.strict === true && dxRunning,
      lastUntilMinuteOfDay:
        num(dx.lastUntilMinuteOfDay) !== null && (num(dx.lastUntilMinuteOfDay) as number) >= 0 && (num(dx.lastUntilMinuteOfDay) as number) < 1440
          ? Math.round(num(dx.lastUntilMinuteOfDay) as number)
          : null,
    },
    emergency: {
      usedAt: (Array.isArray(em.usedAt) ? em.usedAt : [])
        .filter((t): t is number => typeof t === "number" && Number.isFinite(t) && t > 0)
        .map((t) => Math.round(t))
        .sort((a, b) => a - b)
        .slice(-24),
    },
    goals,
    defaultsSeeded: raw.defaultsSeeded === true,
    ...(raw.debugShortThresholds === true ? { debugShortThresholds: true } : {}),
  };
}

export function serializeConfig(config: AppConfig, opts: { allowDebug: boolean }): string {
  const out: AppConfig = { ...config };
  if (!opts.allowDebug) delete out.debugShortThresholds;
  return JSON.stringify(out);
}
