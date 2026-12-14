// Time-of-day windows (no imports: shared by rules.ts and templates.ts).
// Native mirror: TIMCore.windowActive (targets/_shared/TIMCore.swift).

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export interface WindowFields {
  windowStartMinute: number | null;
  windowEndMinute: number | null;
  windowDays: number[];
  /** Further windows of the same template. */
  extraWindows?: { start: number; end: number; days: number[] }[];
}

/** Length of a window in minutes (the end may be on the next day). */
export function windowLength(startMinute: number, endMinute: number): number {
  return (endMinute - startMinute + 24 * 60) % (24 * 60);
}

function inSpan(a: number, b: number, days: number[], now: Date): boolean {
  if (a === b) return false;
  const minute = now.getHours() * 60 + now.getMinutes();
  const today = now.getDay();
  const yesterday = (today + 6) % 7;
  if (a < b) return days.includes(today) && minute >= a && minute < b;
  return (days.includes(today) && minute >= a) || (days.includes(yesterday) && minute < b);
}

/** Is `now` inside any window? A window that ends before it starts crosses midnight and belongs to the day it started. */
export function isInWindow(v: WindowFields & { kind?: "limit" | "window" }, now: Date): boolean {
  if (v.kind !== undefined && v.kind !== "window") return false;
  const a = v.windowStartMinute;
  const b = v.windowEndMinute;
  if (a !== null && b !== null && inSpan(a, b, v.windowDays, now)) return true;
  return (v.extraWindows ?? []).some((w) => inSpan(w.start, w.end, w.days, now));
}
