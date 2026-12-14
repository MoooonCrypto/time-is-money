import { defaultConfig } from "../config";
import {
  compactDetox,
  defaultTimerMinutes,
  defaultUntilEnd,
  appsSummaryText,
  formatEndLong,
  minDetoxEnd,
  maxDetoxEnd,
  endDetox,
  formatEnd,
  formatRemaining,
  isDetoxActive,
  isValidDetoxEnd,
  presetEnd,
  progress,
  setDetoxSelection,
  startDetox, formatSpan } from "../detox";
import { compactConfig, referencedSelectionIds } from "../rules";

const NOW = new Date(2026, 11, 8, 20, 30, 0); // Tue 2026-12-08 20:30 local

const withApps = () => setDetoxSelection(defaultConfig(), "sel1");

describe("detox presets", () => {
  test("24 hours", () => {
    expect(presetEnd("day", NOW).getTime() - NOW.getTime()).toBe(24 * 3600 * 1000);
  });
  test("next morning 6:00", () => {
    const end = presetEnd("morning", NOW);
    expect([end.getDate(), end.getHours(), end.getMinutes()]).toEqual([9, 6, 0]);
  });
  test("morning before 6:00 is today", () => {
    const end = presetEnd("morning", new Date(2026, 11, 8, 3, 0));
    expect([end.getDate(), end.getHours()]).toEqual([8, 6]);
  });
  test("morning within 15 minutes rolls to tomorrow", () => {
    const end = presetEnd("morning", new Date(2026, 11, 8, 5, 50));
    expect(end.getDate()).toBe(9);
  });
});

describe("start / end", () => {
  test("starts with selection and valid end", () => {
    const c = startDetox(withApps(), presetEnd("day", NOW), NOW);
    expect(isDetoxActive(c.detox, NOW)).toBe(true);
    expect(c.detox.startedAt).toBe(NOW.getTime());
    expect(c.detox.selectionId).toBe("sel1");
  });
  test("needs apps", () => {
    expect(() => startDetox(defaultConfig(), presetEnd("day", NOW), NOW)).toThrow();
  });
  test("end must be 15 minutes to 30 days away", () => {
    expect(isValidDetoxEnd(new Date(NOW.getTime() + 14 * 60000), NOW)).toBe(false);
    expect(isValidDetoxEnd(new Date(NOW.getTime() + 15 * 60000), NOW)).toBe(true);
    expect(isValidDetoxEnd(new Date(NOW.getTime() + 31 * 86400000), NOW)).toBe(false);
  });
  test("ending keeps the selection", () => {
    const c = endDetox(startDetox(withApps(), presetEnd("day", NOW), NOW));
    expect(c.detox).toMatchObject({ selectionId: "sel1", startedAt: null, endsAt: null });
  });
  test("the timer length is remembered as the next default", () => {
    const t = startDetox(withApps(), new Date(NOW.getTime() + 90 * 60000), NOW, "timer");
    expect(t.detox).toMatchObject({ lastMode: "timer", lastCustomMinutes: 90 });
    expect(defaultTimerMinutes(t.detox)).toBe(90);
    expect(defaultTimerMinutes(withApps().detox)).toBe(24 * 60);
  });
  test("the 日時 end is remembered as day offset and time of day, the timer length stays", () => {
    const timer = startDetox(withApps(), new Date(NOW.getTime() + 90 * 60000), NOW, "timer");
    const until = startDetox(timer, new Date(2026, 11, 10, 6, 30), NOW, "until");
    expect(until.detox).toMatchObject({ lastMode: "until", lastUntilDayOffset: 2, lastUntilMinuteOfDay: 390, lastCustomMinutes: 90 });
    const later = new Date(2026, 11, 20, 9, 0);
    expect(defaultUntilEnd(until.detox, later)).toEqual(new Date(2026, 11, 22, 6, 30));
  });
  test("the 日時 default is the next 6:00 the first time, and always inside the range", () => {
    expect(defaultUntilEnd(withApps().detox, NOW)).toEqual(new Date(2026, 11, 9, 6, 0));
    const today630 = { ...withApps().detox, lastUntilDayOffset: 0, lastUntilMinuteOfDay: 20 * 60 + 35 };
    expect(defaultUntilEnd(today630, NOW).getTime()).toBe(minDetoxEnd(NOW).getTime()); // 20:35 is under 15 min away
    const far = { ...withApps().detox, lastUntilDayOffset: 90, lastUntilMinuteOfDay: 0 };
    expect(defaultUntilEnd(far, NOW).getTime()).toBe(maxDetoxEnd(NOW).getTime());
  });
  test("the target cannot change while running", () => {
    const c = startDetox(withApps(), new Date(Date.now() + 3600_000), new Date());
    expect(setDetoxSelection(c, "other")).toBe(c);
  });
});

describe("expiry and compaction", () => {
  test("an expired detox is cleared, the selection stays", () => {
    const c = startDetox(withApps(), presetEnd("day", NOW), NOW);
    const later = new Date(NOW.getTime() + 25 * 3600 * 1000);
    expect(compactDetox(c.detox, later)).toMatchObject({ selectionId: "sel1", startedAt: null, endsAt: null });
    expect(compactConfig(c, later).detox.endsAt).toBeNull();
    expect(compactConfig(c, NOW).detox.endsAt).toBe(c.detox.endsAt);
  });
  test("the detox selection is kept by garbage collection", () => {
    expect(referencedSelectionIds(withApps())).toContain("sel1");
  });
  test("progress runs 0 to 1", () => {
    const c = startDetox(withApps(), presetEnd("day", NOW), NOW);
    expect(progress(c.detox, NOW)).toBe(0);
    expect(progress(c.detox, new Date(NOW.getTime() + 12 * 3600 * 1000))).toBeCloseTo(0.5);
    expect(progress(c.detox, new Date(NOW.getTime() + 48 * 3600 * 1000))).toBe(1);
  });
});

describe("formatting", () => {
  test("countdown", () => {
    expect(formatRemaining(14 * 3600e3 + 32 * 60e3 + 8e3)).toBe("14:32:08");
    expect(formatRemaining(0)).toBe("0:00:00");
  });
  test("end time", () => {
    expect(formatEnd(new Date(2026, 11, 8, 23, 0), NOW)).toBe("今日 23:00");
    expect(formatEnd(new Date(2026, 11, 9, 6, 0), NOW)).toBe("明日 6:00");
    expect(formatEnd(new Date(2026, 11, 12, 18, 5), NOW)).toBe("12/12 18:05");
  });
});


describe("formatSpan", () => {
  test("hours and minutes", () => {
    expect(formatSpan(24 * 3600_000)).toBe("24時間");
    expect(formatSpan(9.5 * 3600_000)).toBe("9時間30分");
    expect(formatSpan(45 * 60_000)).toBe("45分");
  });
});

describe("lock confirmation text", () => {
  test("lists every name that fits, then how many more", () => {
    expect(appsSummaryText(["LINE", "X", "YouTube"], 3)).toBe("LINE、X、YouTube");
    expect(appsSummaryText(["LINE", "X", "YouTube"], 5)).toBe("LINE、X、YouTubeほか2件");
    expect(appsSummaryText(["アプリ名がとても長いアプリその一", "アプリ名がとても長いアプリその二", "アプリ名がとても長いアプリその三", "四"], 4, 40)).toBe(
      "アプリ名がとても長いアプリその一、アプリ名がとても長いアプリその二ほか2件",
    );
  });
  test("without names it falls back to the count", () => {
    expect(appsSummaryText([], 7)).toBe("7件のアプリ");
    expect(appsSummaryText([], 0)).toBe("");
  });
  test("the end with date and weekday", () => {
    expect(formatEndLong(new Date(2026, 11, 14, 6, 5))).toBe("12月14日（月）6:05");
  });
});
