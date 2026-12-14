// Time-limit templates: a named rule (apps + a daily limit, or apps + a time-of-day window on chosen
// weekdays) that can be switched on and off. Only one is on at a time.
// Native mirror of the window test: TIMCore.windowActive (targets/_shared/TIMCore.swift).

import { MAX_RULES, type AppConfig, type Rule } from "./config";
import { dayKey } from "./dates";
import { ALL_APPS_ID, effectiveVersion, newId } from "./rules";
import { isInWindow, windowLength, type WindowFields } from "./window";

export const WEEKDAY_SHORT = ["日", "月", "火", "水", "木", "金", "土"] as const;
/** Monday-first display order (data stays Sunday = 0). */
export const DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export function formatMinuteOfDay(m: number): string {
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}

/** "22:00–7:00", with the weekdays only when they are not every day. */
export function describeWindow(v: WindowFields): string {
  const a = v.windowStartMinute;
  const b = v.windowEndMinute;
  if (a === null || b === null) return "";
  return `${formatMinuteOfDay(a)}–${formatMinuteOfDay(b)}`;
}

export function describeDays(days: number[]): string {
  if (days.length === 7) return "毎日";
  const set = new Set(days);
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => set.has(d))) return "平日";
  if (days.length === 2 && set.has(0) && set.has(6)) return "週末";
  return DISPLAY_ORDER.filter((d) => set.has(d)).map((d) => WEEKDAY_SHORT[d]).join("");
}

/** Switches a template on or off. Several can be on at once; a strict one cannot be switched off. */
export function setRuleEnabled(config: AppConfig, ruleId: string, on: boolean): AppConfig {
  return { ...config, rules: config.rules.map((r) => (r.id === ruleId && (on || !r.strict) ? { ...r, enabled: on } : r)) };
}

export interface DefaultTemplate {
  key: string;
  name: string;
  kind: "window" | "limit";
  windowStartMinute?: number;
  windowEndMinute?: number;
  windowDays?: number[];
  dailyLimitMinutes?: number;
  /** ALL_APPS_ID, or null when the apps cannot be preset (the person picks them once). */
  selectionId: string | null;
}

/** The one ready-made template every install starts with: an example (switched off, editable, deletable). */
export const DEFAULT_TEMPLATES: DefaultTemplate[] = [
  { key: "work", name: "仕事モード", kind: "window", windowStartMinute: 9 * 60, windowEndMinute: 18 * 60, windowDays: [1, 2, 3, 4, 5], selectionId: ALL_APPS_ID },
];

/** Adds the ready-made templates once (the flag keeps a deleted one deleted). */
export function seedDefaultTemplates(config: AppConfig, now: Date): AppConfig {
  if (config.defaultsSeeded) return config;
  const today = dayKey(now);
  const rules: Rule[] = DEFAULT_TEMPLATES.map((t) => ({
    id: newId("r"),
    name: t.name,
    enabled: false,
    strict: false,
    releaseAt: null,
    versions: [
      {
        versionId: newId("v"),
        effectiveFrom: today,
        deleted: false,
        kind: t.kind,
        windowStartMinute: t.kind === "window" ? (t.windowStartMinute ?? null) : null,
        windowEndMinute: t.kind === "window" ? (t.windowEndMinute ?? null) : null,
        windowDays: t.kind === "window" ? [...(t.windowDays ?? [])] : [],
        extraWindows: [],
        selectionId: t.selectionId,
        mode: "daily",
        dailyLimitMinutes: t.kind === "limit" ? (t.dailyLimitMinutes ?? null) : null,
        weeklyLimitMinutes: Array(7).fill(null),
      },
    ],
  }));
  return { ...config, defaultsSeeded: true, rules: [...config.rules, ...rules].slice(0, MAX_RULES) };
}

/** One short line for a template: what it does, e.g. "22:00–7:00 毎日" or "1時間／日". */
export function describeTemplate(rule: Rule, now: Date, fmtDuration: (m: number) => string): string {
  const v = effectiveVersion(rule, dayKey(now)) ?? rule.versions[rule.versions.length - 1];
  if (!v) return "";
  if (v.kind === "window") return `${describeWindow(v)} ${describeDays(v.windowDays)}`;
  if (v.mode === "daily") return v.dailyLimitMinutes ? `${fmtDuration(v.dailyLimitMinutes)}／日` : "";
  return "曜日別";
}

export { isInWindow, windowLength };
