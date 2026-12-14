import { defaultConfig } from "../config";
import { describeDays, formatMinuteOfDay, seedDefaultTemplates, setRuleEnabled, DEFAULT_TEMPLATES } from "../templates";
import { saveRule, validateDraft, draftFromVersion, classifyChange, ruleStatuses, type RuleDraft } from "../rules";
import { isInWindow, windowLength } from "../window";

// 2026-12-07 is a Monday.
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m);
const night = { kind: "window" as const, windowStartMinute: 22 * 60, windowEndMinute: 7 * 60, windowDays: [1, 2, 3, 4, 5] };

describe("isInWindow", () => {
  test("a window across midnight belongs to the day it started", () => {
    expect(isInWindow(night, at(7, 23))).toBe(true); // Mon 23:00
    expect(isInWindow(night, at(7, 21, 59))).toBe(false);
    expect(isInWindow(night, at(8, 6, 59))).toBe(true); // Tue 6:59, started Monday
    expect(isInWindow(night, at(8, 7))).toBe(false); // the end is exclusive
    expect(isInWindow(night, at(12, 23))).toBe(false); // Saturday night: not a start day
    expect(isInWindow(night, at(12, 3))).toBe(true); // Saturday 3:00: Friday started one
    expect(isInWindow(night, at(13, 3))).toBe(false); // Sunday 3:00: Saturday started none
  });
  test("a same-day window", () => {
    const office = { kind: "window" as const, windowStartMinute: 540, windowEndMinute: 1080, windowDays: [1] };
    expect(isInWindow(office, at(7, 9))).toBe(true);
    expect(isInWindow(office, at(7, 18))).toBe(false);
    expect(isInWindow(office, at(8, 12))).toBe(false);
  });
  test("a limit is never a window", () => {
    expect(isInWindow({ ...night, kind: "limit" }, at(7, 23))).toBe(false);
  });
  test("length wraps past midnight", () => {
    expect(windowLength(22 * 60, 7 * 60)).toBe(9 * 60);
    expect(windowLength(9 * 60, 18 * 60)).toBe(9 * 60);
  });
});

describe("window drafts", () => {
  const draft: RuleDraft = { ...draftFromVersion("おやすみ", null), selectionId: "s" };
  test("need 15 minutes and a weekday", () => {
    expect(validateDraft(draft)).toBeNull();
    expect(validateDraft({ ...draft, windowEndMinute: 22 * 60 + 10 })).not.toBeNull();
    expect(validateDraft({ ...draft, windowDays: [] })).not.toBeNull();
  });
  test("saving is immediate; a new template starts off", () => {
    const r = saveRule(defaultConfig(), null, draft, null, at(7, 10));
    expect(r.timing).toBe("immediate");
    expect(r.config.rules[0].enabled).toBe(false);
    expect(r.config.rules[0].versions[0]).toMatchObject({ kind: "window", windowStartMinute: 1320 });
    const edited = saveRule(r.config, r.ruleId, { ...draft, windowEndMinute: 6 * 60 }, null, at(7, 10));
    expect(classifyChange(r.config.rules[0].versions[0], { ...draft, windowEndMinute: 6 * 60 }, null)).toBe("immediate");
    expect(edited.timing).toBe("immediate");
  });
});

describe("several templates can be on", () => {
  test("switching one on leaves the others; a strict one cannot be switched off", () => {
    let c = defaultConfig();
    const a = saveRule(c, null, { ...draftFromVersion("A", null), selectionId: "s" }, null, at(7, 10));
    const b = saveRule(a.config, null, { ...draftFromVersion("B", null), selectionId: "s" }, null, at(7, 10));
    c = setRuleEnabled(b.config, a.ruleId, true);
    c = setRuleEnabled(c, b.ruleId, true);
    expect(c.rules.map((r) => r.enabled)).toEqual([true, true]);
    c = { ...c, rules: c.rules.map((r) => (r.id === a.ruleId ? { ...r, strict: true } : r)) };
    c = setRuleEnabled(c, a.ruleId, false);
    c = setRuleEnabled(c, b.ruleId, false);
    expect(c.rules.map((r) => r.enabled)).toEqual([true, false]);
  });
  test("status reports the window as locked only while it is on and inside", () => {
    const r = saveRule(defaultConfig(), null, { ...draftFromVersion("N", null), selectionId: "s", windowDays: [0, 1, 2, 3, 4, 5, 6] }, null, at(7, 10));
    expect(ruleStatuses(r.config, at(7, 23), [])[0].lockedNow).toBe(false); // off
    const on = setRuleEnabled(r.config, r.ruleId, true);
    expect(ruleStatuses(on, at(7, 23), [])[0].lockedNow).toBe(true);
    expect(ruleStatuses(on, at(7, 12), [])[0].lockedNow).toBe(false);
  });
});

describe("helpers", () => {
  test("labels", () => {
    expect(formatMinuteOfDay(7 * 60)).toBe("7:00");
    expect(describeDays([0, 1, 2, 3, 4, 5, 6])).toBe("毎日");
    expect(describeDays([1, 2, 3, 4, 5])).toBe("平日");
    expect(describeDays([0, 6])).toBe("週末");
    expect(describeDays([3, 1])).toBe("月水");
  });
  test("ready-made templates are valid once their apps exist", () => {
    for (const t of DEFAULT_TEMPLATES) {
      const d = draftFromVersion(t.name, null);
      const filled: RuleDraft = { ...d, kind: t.kind, selectionId: t.selectionId ?? "s", ...(t.kind === "window" ? { windowStartMinute: t.windowStartMinute!, windowEndMinute: t.windowEndMinute!, windowDays: t.windowDays! } : { dailyLimitMinutes: t.dailyLimitMinutes! }) };
      expect(validateDraft(filled)).toBeNull();
    }
  });
  test("the one default (仕事モード) is seeded once, off, for all apps", () => {
    const seeded = seedDefaultTemplates(defaultConfig(), new Date(2026, 11, 13));
    expect(seeded.rules.map((r) => r.name)).toEqual(["仕事モード"]);
    expect(seeded.rules[0]).toMatchObject({ enabled: false, strict: false, releaseAt: null });
    expect(seeded.rules[0].versions[0].selectionId).toBe("tim.all");
    // deleting it sticks
    const without = { ...seeded, rules: [] };
    expect(seedDefaultTemplates(without, new Date(2026, 11, 14)).rules).toHaveLength(0);
  });
});
