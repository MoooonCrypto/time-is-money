import { defaultConfig, parseConfig, serializeConfig } from "../config";

describe("config", () => {
  test("round-trips", () => {
    const c = {
      ...defaultConfig(),
      hourlyRateYen: 1500,
      onboardingCompleted: true,
      rules: [
        {
          id: "r1",
          name: "X",
          enabled: true,
          strict: false,
          releaseAt: null,
          versions: [
            {
              versionId: "v1",
              effectiveFrom: "2026-11-22",
              deleted: false,
              kind: "limit" as const,
              windowStartMinute: null,
              windowEndMinute: null,
              windowDays: [],
              extraWindows: [],
              selectionId: "s1",
              mode: "weekly" as const,
              dailyLimitMinutes: null,
              weeklyLimitMinutes: [null, 20, 20, 20, 20, 20, 60],
            },
          ],
        },
      ],
    };
    expect(parseConfig(serializeConfig(c, { allowDebug: false }))).toEqual(c);
  });

  test("detox round-trips and a config without it gets the default", () => {
    const c = { ...defaultConfig(), detox: { selectionId: "s", startedAt: 1000, endsAt: 5000, lastPreset: "morning" as const, lastCustomMinutes: 90, lastMode: "until" as const, lastUntilDayOffset: 1, lastUntilMinuteOfDay: 360, strict: false } };
    expect(parseConfig(serializeConfig(c, { allowDebug: false })).detox).toEqual(c.detox);
    expect(parseConfig('{"rules":[]}').detox).toEqual(defaultConfig().detox);
    // an end before the start is not a running detox
    const bad = parseConfig('{"detox":{"selectionId":"s","startedAt":5000,"endsAt":1000}}').detox;
    expect(bad).toEqual({ ...defaultConfig().detox, selectionId: "s" });
  });

  test("templates: a window version round-trips; old rules count as on; several can be on", () => {
    const win = { versionId: "v", effectiveFrom: "2026-11-22", selectionId: "s", kind: "window", windowStartMinute: 1320, windowEndMinute: 420, windowDays: [5, 1, 1, 9] };
    const parsed = parseConfig(JSON.stringify({ rules: [{ id: "a", name: "A", versions: [win] }, { id: "b", name: "B", enabled: true, versions: [win] }, { id: "c", name: "C", enabled: false, versions: [win] }] }));
    expect(parsed.rules.map((r) => r.enabled)).toEqual([true, true, false]);
    expect(parsed.rules[0].versions[0]).toMatchObject({ kind: "window", windowStartMinute: 1320, windowEndMinute: 420, windowDays: [1, 5] });
    expect(parseConfig(JSON.stringify({ rules: [{ id: "a", name: "A", versions: [{ ...win, windowStartMinute: 99999 }] }] })).rules[0].versions[0].windowStartMinute).toBeNull();
  });

  test("tolerates garbage", () => {
    expect(parseConfig("not json")).toEqual(defaultConfig());
    expect(parseConfig(null)).toEqual(defaultConfig());
    expect(parseConfig('{"rules":[{"id":1}],"hourlyRateYen":-5}')).toEqual(defaultConfig());
  });

  test("normalizes weekly arrays to 7 entries and drops non-positive limits", () => {
    const c = parseConfig(
      JSON.stringify({
        rules: [
          {
            id: "r",
            name: "n",
            versions: [{ versionId: "v", effectiveFrom: "2026-01-01", mode: "weekly", weeklyLimitMinutes: [0, 10] }],
          },
        ],
      }),
    );
    expect(c.rules[0].versions[0].weeklyLimitMinutes).toEqual([null, 10, null, null, null, null, null]);
  });

  test("debug flag is stripped unless allowed", () => {
    const c = { ...defaultConfig(), debugShortThresholds: true };
    expect(JSON.parse(serializeConfig(c, { allowDebug: false })).debugShortThresholds).toBeUndefined();
    expect(JSON.parse(serializeConfig(c, { allowDebug: true })).debugShortThresholds).toBe(true);
  });

  test("goals: defaults before they are asked, nulls kept once set, values clamped", () => {
    expect(parseConfig(null).goals).toEqual({ set: false, dailyMinutes: Array(7).fill(180) });
    expect(parseConfig(JSON.stringify({ goals: { set: true, dailyMinutes: [null, 60, 90.4, 99999, -5, 0, "x"] } })).goals).toEqual({
      set: true,
      dailyMinutes: [null, 60, 90, 1410, null, null, null],
    });
    expect(parseConfig(JSON.stringify({ defaultsSeeded: true })).defaultsSeeded).toBe(true);
  });

  test("strict templates, release timers, extra windows and emergency uses round-trip; garbage is dropped", () => {
    const win = { versionId: "v", effectiveFrom: "2026-11-22", selectionId: "s", kind: "window", windowStartMinute: 540, windowEndMinute: 1080, windowDays: [1], extraWindows: [{ start: 1200, end: 1320, days: [6, 0] }, { start: 5, end: 99999, days: [1] }, { start: 1, end: 2, days: [] }] };
    const parsed = parseConfig(JSON.stringify({ rules: [{ id: "a", name: "A", strict: true, releaseAt: 123456, versions: [win] }, { id: "b", name: "B", strict: false, releaseAt: 5, versions: [win] }], emergency: { usedAt: [30, "x", 10, -1] } }));
    expect(parsed.rules[0]).toMatchObject({ strict: true, releaseAt: 123456 });
    expect(parsed.rules[1]).toMatchObject({ strict: false, releaseAt: null });
    expect(parsed.rules[0].versions[0].extraWindows).toEqual([{ start: 1200, end: 1320, days: [0, 6] }]);
    expect(parsed.emergency.usedAt).toEqual([10, 30]);
    expect(parseConfig(JSON.stringify({ detox: { selectionId: "s", startedAt: 1, endsAt: 9, strict: true } })).detox.strict).toBe(true);
    expect(parseConfig(JSON.stringify({ detox: { selectionId: "s", strict: true } })).detox.strict).toBe(false);
  });
});
