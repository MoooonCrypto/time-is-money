import { defaultConfig, type AppConfig } from "../config";
import { draftFromVersion, saveRule } from "../rules";
import { isInWindow } from "../window";
import {
  cancelRelease,
  disableAll,
  emergencyRelease,
  emergencyRemaining,
  hasAnythingToDisable,
  makeStrict,
  settleReleases,
  startRelease,
} from "../strict";
import { setRuleEnabled } from "../templates";

const H = 3_600_000;
// 2026-12-15 (Tuesday) noon.
const NOW = new Date(2026, 11, 15, 12, 0).getTime();

function twoRules() {
  let c = defaultConfig();
  const a = saveRule(c, null, { ...draftFromVersion("A", null), selectionId: "s" }, null, new Date(NOW));
  const b = saveRule(a.config, null, { ...draftFromVersion("B", null), selectionId: "s" }, null, new Date(NOW));
  c = setRuleEnabled(setRuleEnabled(b.config, a.ruleId, true), b.ruleId, true);
  return { c, a: a.ruleId, b: b.ruleId };
}

describe("strict templates", () => {
  test("a release starts a 24 hour timer, can be cancelled, and settles into plain off", () => {
    const { c, a } = twoRules();
    let x = makeStrict(c, a);
    expect(x.rules[0]).toMatchObject({ strict: true, enabled: true, releaseAt: null });
    x = startRelease(x, a, NOW);
    expect(x.rules[0].releaseAt).toBe(NOW + 24 * H);
    expect(startRelease(x, a, NOW + H).rules[0].releaseAt).toBe(NOW + 24 * H); // the timer is not restarted
    expect(settleReleases(x, NOW + 24 * H - 1).rules[0].strict).toBe(true);
    expect(settleReleases(x, NOW + 24 * H).rules[0]).toMatchObject({ strict: false, enabled: false, releaseAt: null });
    expect(cancelRelease(x, a).rules[0].releaseAt).toBeNull();
  });
});

describe("全て無効化", () => {
  test("plain templates go off now, strict ones start their timer, nothing is deleted", () => {
    const { c, a } = twoRules();
    const x = disableAll(makeStrict(c, a), NOW);
    expect(x.rules).toHaveLength(2);
    expect(x.rules[0]).toMatchObject({ strict: true, enabled: true, releaseAt: NOW + 24 * H });
    expect(x.rules[1]).toMatchObject({ strict: false, enabled: false });
  });
  test("a plain lockdown ends, a strict one stays", () => {
    const base = { ...defaultConfig(), detox: { ...defaultConfig().detox, selectionId: "s", startedAt: NOW, endsAt: NOW + 5 * H } };
    expect(disableAll(base, NOW).detox.endsAt).toBeNull();
    const strict = { ...base, detox: { ...base.detox, strict: true } };
    expect(disableAll(strict, NOW).detox).toMatchObject({ endsAt: NOW + 5 * H, strict: true });
    expect(hasAnythingToDisable(strict, NOW)).toBe(false);
    expect(hasAnythingToDisable(base, NOW)).toBe(true);
  });
});

describe("緊急解除", () => {
  test("releases everything, strict included, and is limited to three a calendar month", () => {
    const { c, a } = twoRules();
    let x: AppConfig = { ...makeStrict(c, a), detox: { ...c.detox, selectionId: "s", startedAt: NOW, endsAt: NOW + 5 * H, strict: true } };
    expect(emergencyRemaining(x, NOW)).toBe(3);
    x = emergencyRelease(x, NOW);
    expect(x.rules.every((r) => !r.enabled && !r.strict && r.releaseAt === null)).toBe(true);
    expect(x.detox).toMatchObject({ endsAt: null, strict: false });
    expect(emergencyRemaining(x, NOW)).toBe(2);
    x = emergencyRelease(emergencyRelease(x, NOW + 1), NOW + 2);
    expect(emergencyRemaining(x, NOW + 3)).toBe(0);
    const blocked = emergencyRelease({ ...x, rules: x.rules.map((r) => ({ ...r, enabled: true })) }, NOW + 4);
    expect(blocked.rules.every((r) => r.enabled)).toBe(true); // no uses left: nothing changes
    // the first of the next month starts over
    expect(emergencyRemaining(x, new Date(2027, 0, 1, 0, 1).getTime())).toBe(3);
  });
});

describe("several windows", () => {
  test("a template is locked inside any of its windows", () => {
    const v = {
      kind: "window" as const,
      windowStartMinute: 9 * 60,
      windowEndMinute: 10 * 60,
      windowDays: [2],
      extraWindows: [{ start: 20 * 60, end: 21 * 60, days: [2, 3] }],
    };
    expect(isInWindow(v, new Date(2026, 11, 15, 9, 30))).toBe(true);
    expect(isInWindow(v, new Date(2026, 11, 15, 15, 0))).toBe(false);
    expect(isInWindow(v, new Date(2026, 11, 15, 20, 30))).toBe(true);
    expect(isInWindow(v, new Date(2026, 11, 16, 20, 30))).toBe(true);
    expect(isInWindow(v, new Date(2026, 11, 16, 9, 30))).toBe(false); // the first window is Tuesday only
  });
});
