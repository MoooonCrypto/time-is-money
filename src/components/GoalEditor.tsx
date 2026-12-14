// Daily screen-time goal for each weekday (Monday first). One row per day: the length, − / ＋ in
// 30-minute steps, and a switch for "no goal that day". Shared by the first-launch page and the 目標 sheet.
import React from "react";
import { Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";

import { DEFAULT_GOAL_MINUTES, MAX_GOAL_MINUTES } from "../domain/config";
import { formatDuration } from "../domain/money";
import { DISPLAY_ORDER } from "../domain/templates";
import { haptic, T } from "../ui/components";
import { color, HIT, radius, space } from "../ui/theme";
import { Stepper } from "./RuleEditor";

const DAY_NAMES = ["日曜日", "月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日"];
const ALL_PRESETS = [60, 120, 180, 240, 300];
const STEP = 30;

export function GoalEditor({ value, onChange }: { value: (number | null)[]; onChange: (v: (number | null)[]) => void }) {
  const set = (i: number, m: number | null) => onChange(value.map((x, k) => (k === i ? m : x)));
  const allSame = value.every((m) => m !== null && m === value[0]) ? value[0] : null;
  return (
    <View style={{ gap: space.l }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} testID="goal-presets">
        {ALL_PRESETS.map((m) => {
          const active = allSame === m;
          return (
            <Pressable
              key={m}
              accessibilityRole="button"
              accessibilityLabel={`全曜日 ${formatDuration(m)}`}
              accessibilityState={{ selected: active }}
              onPress={() => {
                haptic.selection();
                onChange(Array(7).fill(m));
              }}
              style={[s.chip, active && s.chipActive]}
            >
              <T variant="subheadline" weight={active ? "600" : "400"} color={active ? color.accent : color.label}>
                {formatDuration(m)}
              </T>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={s.group}>
        {DISPLAY_ORDER.map((i, n) => {
          const m = value[i];
          return (
            <View key={i}>
              {n > 0 ? <View style={s.divider} /> : null}
              <View style={s.row}>
                <View style={{ flex: 1 }}>
                  <T variant="body">{DAY_NAMES[i]}</T>
                  <T variant="footnote" color={color.secondaryLabel} style={{ fontVariant: ["tabular-nums"] }}>
                    {m ? formatDuration(m) : "目標なし"}
                  </T>
                </View>
                {m ? <Stepper value={m} step={STEP} min={STEP} max={MAX_GOAL_MINUTES} onChange={(v) => set(i, v)} /> : null}
                <Switch
                  trackColor={{ true: color.accent }}
                  testID={`goal-${i}-switch`}
                  accessibilityLabel={`${DAY_NAMES[i]}の目標`}
                  value={m !== null}
                  onValueChange={(on) => {
                    haptic.selection();
                    set(i, on ? DEFAULT_GOAL_MINUTES : null);
                  }}
                />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  chips: { gap: space.s },
  chip: { paddingHorizontal: 14, height: 34, justifyContent: "center", borderRadius: radius.control, borderCurve: "continuous", backgroundColor: color.fill },
  chipActive: { backgroundColor: color.accentSoft },
  group: { borderRadius: radius.group, borderCurve: "continuous", backgroundColor: color.surface, overflow: "hidden" },
  row: { minHeight: HIT + 12, paddingHorizontal: space.l, paddingVertical: space.s, flexDirection: "row", alignItems: "center", gap: space.m },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: color.separator, marginLeft: space.l },
});
