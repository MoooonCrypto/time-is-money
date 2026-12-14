// Digital detox: lock the chosen apps until a time. Pure logic; the native side (TIMCore /
// TIMShieldController / TIMScheduler) reads `config.detox` and does the actual locking.

import type { AppConfig, Detox, DetoxMode, DetoxPreset } from "./config";

export type { DetoxMode, DetoxPreset };

/** DeviceActivity rejects schedules shorter than 15 minutes. */
export const MIN_DETOX_MINUTES = 15;
export const MAX_DETOX_DAYS = 30;

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export const MORNING_HOUR = 6;

/** End time of a preset. "day" = 24 hours from now; "morning" = the next 6:00 (at least 15 min away). */
export function presetEnd(preset: Exclude<DetoxPreset, "custom">, now: Date): Date {
  if (preset === "day") return new Date(now.getTime() + 24 * HOUR_MS);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), MORNING_HOUR, 0, 0, 0);
  if (end.getTime() - now.getTime() < MIN_DETOX_MINUTES * MINUTE_MS) end.setDate(end.getDate() + 1);
  return end;
}

/** Earliest / latest end time the picker offers. */
export function minDetoxEnd(now: Date): Date {
  return new Date(now.getTime() + MIN_DETOX_MINUTES * MINUTE_MS);
}
export function maxDetoxEnd(now: Date): Date {
  return new Date(now.getTime() + MAX_DETOX_DAYS * 24 * HOUR_MS);
}

export function isValidDetoxEnd(end: Date, now: Date): boolean {
  return end.getTime() >= minDetoxEnd(now).getTime() && end.getTime() <= maxDetoxEnd(now).getTime();
}

export function isDetoxActive(detox: Detox, now: Date): boolean {
  return detox.endsAt !== null && detox.endsAt > now.getTime();
}

/** Milliseconds left (0 when not running). */
export function remainingMs(detox: Detox, now: Date): number {
  return detox.endsAt !== null ? Math.max(0, detox.endsAt - now.getTime()) : 0;
}

/** 0 at the start, 1 at the end. */
export function progress(detox: Detox, now: Date): number {
  if (detox.startedAt === null || detox.endsAt === null) return 0;
  const total = detox.endsAt - detox.startedAt;
  if (total <= 0) return 1;
  return Math.max(0, Math.min(1, (now.getTime() - detox.startedAt) / total));
}

export function setDetoxSelection(config: AppConfig, selectionId: string | null): AppConfig {
  if (isDetoxActive(config.detox, new Date())) return config; // the target cannot change mid-detox
  return { ...config, detox: { ...config.detox, selectionId } };
}

/**
 * Starts a detox and remembers how it was set as the next default: the mode, plus the length (timer)
 * or the day offset and time of day (until).
 */
export function startDetox(config: AppConfig, end: Date, now: Date, mode: DetoxMode = "timer", strict = false): AppConfig {
  if (!config.detox.selectionId) throw new Error("detox: no apps selected");
  if (!isValidDetoxEnd(end, now)) throw new Error("detox: invalid end time");
  const minutes = Math.round((end.getTime() - now.getTime()) / MINUTE_MS);
  return {
    ...config,
    detox: {
      ...config.detox,
      startedAt: now.getTime(),
      endsAt: end.getTime(),
      strict,
      lastPreset: "custom",
      lastCustomMinutes: mode === "timer" ? minutes : config.detox.lastCustomMinutes,
      lastMode: mode,
      lastUntilDayOffset: mode === "until" ? dayOffset(end, now) : config.detox.lastUntilDayOffset,
      lastUntilMinuteOfDay: mode === "until" ? end.getHours() * 60 + end.getMinutes() : config.detox.lastUntilMinuteOfDay,
    },
  };
}

/** Whole calendar days from `now`'s day to `end`'s day. */
function dayOffset(end: Date, now: Date): number {
  return Math.round(
    (new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime() -
      new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
      (24 * HOUR_MS),
  );
}

/** Timer default: the same length as last time (24 hours the first time). */
export function defaultTimerMinutes(detox: Detox): number {
  return detox.lastCustomMinutes ?? 24 * 60;
}

/**
 * 日時 default: the day offset and time of day used last time, counted from today; the next 6:00 the
 * first time. Always inside the allowed range (too early moves to the earliest, too late to the latest).
 */
export function defaultUntilEnd(detox: Detox, now: Date): Date {
  if (detox.lastUntilDayOffset === null || detox.lastUntilMinuteOfDay === null) return presetEnd("morning", now);
  const m = detox.lastUntilMinuteOfDay;
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + detox.lastUntilDayOffset, Math.floor(m / 60), m % 60, 0, 0);
  return clampDetoxEnd(end, now);
}

export function clampDetoxEnd(end: Date, now: Date): Date {
  const lo = minDetoxEnd(now);
  const hi = maxDetoxEnd(now);
  if (end.getTime() < lo.getTime()) return lo;
  if (end.getTime() > hi.getTime()) return hi;
  return end;
}

/** The apps in the lock confirmation: "A、B、Cほか2件". Names are listed while they fit in `budget` characters. */
export function appsSummaryText(names: string[], total: number, budget = 48): string {
  if (total <= 0) return "";
  if (names.length === 0) return `${total}件のアプリ`;
  const shown: string[] = [];
  let used = 0;
  for (const n of names) {
    if (shown.length > 0 && used + n.length + 1 > budget) break;
    shown.push(n);
    used += n.length + 1;
  }
  const rest = Math.max(0, total - shown.length);
  return shown.join("、") + (rest > 0 ? `ほか${rest}件` : "");
}

export function endDetox(config: AppConfig): AppConfig {
  return { ...config, detox: { ...config.detox, startedAt: null, endsAt: null, strict: false } };
}

/** A detox whose end has passed is cleared (the selection stays). */
export function compactDetox(detox: Detox, now: Date): Detox {
  if (detox.endsAt !== null && detox.endsAt <= now.getTime()) return { ...detox, startedAt: null, endsAt: null, strict: false };
  return detox;
}

/** Countdown as H:MM:SS (tabular, so the figure does not jitter). */
export function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const sec = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h}:${pad(m)}:${pad(sec)}`;
}

/** A span as "24時間" / "9時間30分" / "45分" (for the lock confirmation). */
export function formatSpan(ms: number): string {
  const total = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}分`;
  return m === 0 ? `${h}時間` : `${h}時間${m}分`;
}

/** "12月14日（月）6:00" for the lock confirmation. */
export function formatEndLong(end: Date): string {
  const days = ["日", "月", "火", "水", "木", "金", "土"];
  return `${end.getMonth() + 1}月${end.getDate()}日（${days[end.getDay()]}）${end.getHours()}:${String(end.getMinutes()).padStart(2, "0")}`;
}

/** "今日 18:00" / "明日 6:00" / "12/9 18:00" for the end time. */
export function formatEnd(end: Date, now: Date): string {
  const time = `${end.getHours()}:${String(end.getMinutes()).padStart(2, "0")}`;
  const dayDiff = Math.round(
    (new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime() -
      new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
      (24 * HOUR_MS),
  );
  if (dayDiff === 0) return `今日 ${time}`;
  if (dayDiff === 1) return `明日 ${time}`;
  return `${end.getMonth() + 1}/${end.getDate()} ${time}`;
}
