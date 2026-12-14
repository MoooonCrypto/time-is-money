// Create/edit one template (sheet): a name, the apps, and either a time-of-day window on chosen weekdays
// or a daily usage limit. Inset-grouped form; Save pinned in the thumb zone. No explanatory prose:
// the controls (symbols, wheels, weekday dots) carry the meaning.
import { router } from "expo-router";
import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from "react-native";

import { MAX_WINDOWS, type AppConfig } from "../domain/config";
import { addDays, dayKey, formatDayKeyJa } from "../domain/dates";
import { formatDuration } from "../domain/money";
import {
  ALL_APPS_ID,
  ALL_DAYS,
  classifyChange,
  draftFromVersion,
  effectiveVersion,
  LIMIT_PRESETS_MINUTES,
  pendingVersions,
  saveRule,
  validateDraft,
  type RuleDraft,
  type SaveResult,
  type SelectionRelation,
} from "../domain/rules";
import { DISPLAY_ORDER, formatMinuteOfDay, WEEKDAY_SHORT } from "../domain/templates";
import { screenTime } from "../native/screenTime";
import { usePro } from "../state/Pro";
import { Button, haptic, Icon, Row, Screen, Section, Segmented, T } from "../ui/components";
import { color, HIT, radius, space, type } from "../ui/theme";
import { SelectionLabel } from "./SelectionLabel";
import { Wheel } from "./Wheel";

const DEV_PRESETS = [1, 2, 3];
const WEEKDAY_NAMES = ["日曜日", "月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日"];

export function RuleEditor({
  config,
  ruleId,
  onSave,
  children,
  saveLabel = "保存",
}: {
  config: AppConfig;
  ruleId: string | null;
  onSave: (result: SaveResult) => Promise<void>;
  /** Extra sections after the form (e.g. delete). */
  children?: React.ReactNode;
  saveLabel?: string;
}) {
  const pro = usePro();
  const now = new Date();
  const today = dayKey(now);
  const rule = ruleId ? config.rules.find((r) => r.id === ruleId) ?? null : null;
  const current = rule ? effectiveVersion(rule, today) : null;
  // Start from the pending version if one exists so the user sees their latest intent.
  const pend = rule ? pendingVersions(rule, now) : [];
  const startFrom = pend.length > 0 && !pend[pend.length - 1].deleted ? pend[pend.length - 1] : current;

  const [draft, setDraft] = useState<RuleDraft>(() => draftFromVersion(rule?.name ?? "", startFrom));
  const [relation, setRelation] = useState<SelectionRelation | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const error = draft.name.trim() === "" ? "name" : validateDraft(draft);
  const timing = classifyChange(current, draft, relation);
  const tomorrowLabel = formatDayKeyJa(addDays(today, 1));

  const pick = async () => {
    setProblem(null);
    try {
      const res = await screenTime.pickApps(draft.selectionId, current?.selectionId ?? null);
      if (!res) return;
      setDraft((d) => ({ ...d, selectionId: res.selectionId }));
      setRelation(res.relation);
    } catch (e) {
      setProblem(String(e));
    }
  };

  const save = async () => {
    if (error) return;
    setSaving(true);
    setProblem(null);
    try {
      const result = saveRule(config, ruleId, draft, relation, now);
      haptic.success();
      await onSave(result);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const setWeekday = (i: number, m: number | null) =>
    setDraft((d) => {
      const w = d.weeklyLimitMinutes.slice();
      w[i] = m;
      return { ...d, weeklyLimitMinutes: w };
    });

  return (
    <Screen
      grouped
      footer={
        <>
          {problem ? (
            <T variant="footnote" color={color.destructive} align="center" accessibilityLiveRegion="polite">
              {problem}
            </T>
          ) : null}
          <Button testID="rule-save" title={saveLabel} onPress={() => void save()} disabled={!!error} loading={saving} />
        </>
      }
    >
      <Section inset>
        <TextInput
          testID="template-name"
          value={draft.name}
          onChangeText={(name) => setDraft((d) => ({ ...d, name }))}
          placeholder="名前"
          placeholderTextColor={color.placeholder}
          style={s.textInput}
          maxLength={20}
          accessibilityLabel="名前"
          clearButtonMode="while-editing"
          returnKeyType="done"
        />
        {draft.selectionId ? (
          <View style={{ paddingHorizontal: space.l, paddingVertical: space.m }}>
            <SelectionLabel selectionId={draft.selectionId} />
          </View>
        ) : null}
        <Row
          inset
          testID="pick-apps"
          title={draft.selectionId ? "アプリを変更" : "アプリを選ぶ"}
          accent
          leading={<Icon name="square.grid.2x2" size={20} tint={color.accent} />}
          chevron
          onPress={() => void pick()}
        />
        {draft.kind === "window" ? (
          <Row
            inset
            testID="pick-all-apps"
            title="すべてのアプリ"
            leading={<Icon name="square.grid.2x2.fill" size={20} tint={color.accent} />}
            trailing={draft.selectionId === ALL_APPS_ID ? <Icon name="checkmark" size={18} tint={color.accent} weight="semibold" /> : undefined}
            onPress={() => {
              haptic.selection();
              setRelation(null);
              setDraft((d) => ({ ...d, selectionId: ALL_APPS_ID }));
            }}
          />
        ) : null}
      </Section>

      <View style={{ paddingHorizontal: space.l }}>
        <Segmented
          testID="kind-segmented"
          options={[
            { value: "window", label: "時間帯" },
            { value: "limit", label: "上限時間" },
          ]}
          value={draft.kind}
          onChange={(kind) => setDraft((d) => ({ ...d, kind }))}
        />
      </View>

      {draft.kind === "window" ? (
        <>
          <WindowBlock
            idPrefix=""
            start={draft.windowStartMinute ?? 22 * 60}
            end={draft.windowEndMinute ?? 7 * 60}
            days={draft.windowDays}
            onChange={(p) => setDraft((d) => ({ ...d, windowStartMinute: p.start ?? d.windowStartMinute, windowEndMinute: p.end ?? d.windowEndMinute, windowDays: p.days ?? d.windowDays }))}
          />
          {draft.extraWindows.map((w, i) => (
            <WindowBlock
              key={i}
              idPrefix={`w${i + 1}-`}
              start={w.start}
              end={w.end}
              days={w.days}
              onChange={(p) => setDraft((d) => ({ ...d, extraWindows: d.extraWindows.map((x, k) => (k === i ? { start: p.start ?? x.start, end: p.end ?? x.end, days: p.days ?? x.days } : x)) }))}
              onRemove={() => setDraft((d) => ({ ...d, extraWindows: d.extraWindows.filter((_, k) => k !== i) }))}
            />
          ))}
          {draft.extraWindows.length < MAX_WINDOWS - 1 ? (
            <Section inset>
              <Row
                inset
                testID="add-window"
                title="時間帯を追加"
                accent
                leading={<Icon name="plus.circle.fill" size={20} tint={color.accent} />}
                trailing={pro.isPro ? undefined : <Icon name="lock.fill" size={16} tint={color.tertiaryLabel} />}
                onPress={() => {
                  haptic.selection();
                  if (!pro.isPro) return router.push("/paywall");
                  setDraft((d) => ({ ...d, extraWindows: [...d.extraWindows, { start: 12 * 60, end: 13 * 60, days: ALL_DAYS }] }));
                }}
              />
            </Section>
          ) : null}
        </>
      ) : (
        <Section inset>
          <View>
            <View style={{ padding: space.l, paddingBottom: draft.mode === "daily" ? space.s : space.l }}>
              <Segmented
                testID="mode-segmented"
                options={[
                  { value: "daily", label: "毎日同じ" },
                  { value: "weekly", label: "曜日別" },
                ]}
                value={draft.mode}
                onChange={(mode) => setDraft((d) => ({ ...d, mode }))}
              />
            </View>
            {draft.mode === "daily" ? (
              <View style={{ paddingBottom: space.l, gap: space.m }}>
                <View style={s.dailyValue}>
                  <T variant="display" style={{ fontSize: 44, lineHeight: 50 }} accessibilityLabel={`1日の上限 ${draft.dailyLimitMinutes ? formatDuration(draft.dailyLimitMinutes) : "未設定"}`}>
                    {draft.dailyLimitMinutes ? formatDuration(draft.dailyLimitMinutes) : "未設定"}
                  </T>
                  <Stepper value={draft.dailyLimitMinutes} onChange={(m) => setDraft((d) => ({ ...d, dailyLimitMinutes: m }))} />
                </View>
                <PresetChips value={draft.dailyLimitMinutes} onChange={(m) => setDraft((d) => ({ ...d, dailyLimitMinutes: m }))} />
              </View>
            ) : (
              DISPLAY_ORDER.map((i) => {
                const m = draft.weeklyLimitMinutes[i];
                return (
                  <View key={i}>
                    <View style={s.rowDivider} />
                    <View style={s.weekRow}>
                      <View style={{ flex: 1 }}>
                        <T variant="body">{WEEKDAY_NAMES[i]}</T>
                        <T variant="footnote" color={color.secondaryLabel} style={{ fontVariant: ["tabular-nums"] }}>
                          {m ? formatDuration(m) : "制限なし"}
                        </T>
                      </View>
                      {m ? <Stepper value={m} onChange={(v) => setWeekday(i, v)} /> : null}
                      <Switch
                        testID={`weekday-${i}-switch`}
                        accessibilityLabel={`${WEEKDAY_NAMES[i]}に上限を設定`}
                        value={m !== null}
                        onValueChange={(on) => {
                          haptic.selection();
                          setWeekday(i, on ? 30 : null);
                        }}
                      />
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </Section>
      )}

      {rule && !error && timing === "nextDay" ? (
        <View style={s.timing} accessibilityLabel={`${tomorrowLabel}から反映`}>
          <Icon name="calendar" size={18} tint={color.secondaryLabel} />
          <T variant="subheadline" color={color.secondaryLabel}>
            {tomorrowLabel}から
          </T>
        </View>
      ) : null}

      {children}
    </Screen>
  );
}

/** One time-of-day window: start and end as large figures (tap to show the wheel) and the weekdays. */
function WindowBlock({
  idPrefix,
  start,
  end,
  days,
  onChange,
  onRemove,
}: {
  idPrefix: string;
  start: number;
  end: number;
  days: number[];
  onChange: (patch: { start?: number; end?: number; days?: number[] }) => void;
  onRemove?: () => void;
}) {
  const [open, setOpen] = useState<"start" | "end" | null>(null);
  const toggleDay = (d: number) => {
    haptic.selection();
    onChange({ days: days.includes(d) ? days.filter((y) => y !== d) : [...days, d].sort() });
  };
  return (
    <Section inset>
      <View style={s.times}>
        <TimeField testID={`${idPrefix}window-start`} icon="lock.fill" label="開始" minute={start} open={open === "start"} onToggle={() => setOpen((o) => (o === "start" ? null : "start"))} />
        <Icon name="arrow.right" size={16} tint={color.tertiaryLabel} />
        <TimeField testID={`${idPrefix}window-end`} icon="lock.open.fill" label="終了" minute={end} open={open === "end"} onToggle={() => setOpen((o) => (o === "end" ? null : "end"))} />
      </View>
      {open ? <Wheel key={open} time value={open === "start" ? start : end} onChange={(m) => onChange(open === "start" ? { start: m } : { end: m })} /> : null}
      <View style={s.days}>
        {DISPLAY_ORDER.map((d) => {
          const on = days.includes(d);
          return (
            <Pressable
              key={d}
              testID={`${idPrefix}day-${d}`}
              accessibilityRole="button"
              accessibilityLabel={WEEKDAY_NAMES[d]}
              accessibilityState={{ selected: on }}
              onPress={() => toggleDay(d)}
              style={[s.day, on && s.dayOn]}
            >
              <T variant="subheadline" weight="600" color={on ? color.onAccent : color.label}>
                {WEEKDAY_SHORT[d]}
              </T>
            </Pressable>
          );
        })}
      </View>
      {onRemove ? <Row inset testID={`${idPrefix}remove-window`} title="この時間帯を削除" destructive onPress={onRemove} /> : null}
    </Section>
  );
}

/** One time of day (start or end of the window) as a large figure; tap to show its wheel. */
function TimeField({ icon, label, minute, open, onToggle, testID }: { icon: "lock.fill" | "lock.open.fill"; label: string; minute: number; open: boolean; onToggle: () => void; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${formatMinuteOfDay(minute)}`}
      accessibilityState={{ selected: open }}
      onPress={onToggle}
      style={[s.time, open && { backgroundColor: color.accentSoft }]}
    >
      <Icon name={icon} size={16} tint={open ? color.accent : color.secondaryLabel} />
      <T variant="display" style={{ fontSize: 32, lineHeight: 38 }} color={open ? color.accent : color.label}>
        {formatMinuteOfDay(minute)}
      </T>
    </Pressable>
  );
}

/** UIStepper-like control (−/＋), 5-minute steps by default (1 minute below 5 in development). */
export function Stepper({ value, onChange, step: fixedStep, min: fixedMin, max: fixedMax }: { value: number | null; onChange: (m: number) => void; step?: number; min?: number; max?: number }) {
  const min = fixedMin ?? (__DEV__ ? 1 : 5);
  const max = fixedMax ?? 23 * 60 + 55;
  const base = value ?? 30;
  const step = (dir: 1 | -1) => {
    const size = fixedStep ?? (base <= 5 && __DEV__ ? 1 : 5);
    haptic.selection();
    onChange(Math.min(max, Math.max(min, base + dir * size)));
  };
  return (
    <View style={s.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel="減らす" onPress={() => step(-1)} style={s.stepHalf} hitSlop={4}>
        <Icon name="minus" size={15} tint={color.label} weight="semibold" />
      </Pressable>
      <View style={s.stepDivider} />
      <Pressable accessibilityRole="button" accessibilityLabel="増やす" onPress={() => step(1)} style={s.stepHalf} hitSlop={4}>
        <Icon name="plus" size={15} tint={color.label} weight="semibold" />
      </Pressable>
    </View>
  );
}

function PresetChips({ value, onChange }: { value: number | null; onChange: (m: number) => void }) {
  const presets: number[] = [...(__DEV__ ? DEV_PRESETS : []), ...LIMIT_PRESETS_MINUTES];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
      {presets.map((m) => {
        const active = value === m;
        return (
          <Pressable
            key={m}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              haptic.selection();
              onChange(m);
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
  );
}

const s = StyleSheet.create({
  textInput: { ...type.body, color: color.label, paddingHorizontal: space.l, minHeight: HIT + 6 },
  dailyValue: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.l },
  weekRow: { minHeight: HIT + 12, paddingHorizontal: space.l, paddingVertical: space.s, flexDirection: "row", alignItems: "center", gap: space.m },
  rowDivider: { height: StyleSheet.hairlineWidth, backgroundColor: color.separator, marginLeft: space.l },
  stepper: { flexDirection: "row", alignItems: "center", backgroundColor: color.fill, borderRadius: 8, borderCurve: "continuous", height: 32 },
  stepHalf: { width: 47, height: 32, alignItems: "center", justifyContent: "center" },
  stepDivider: { width: StyleSheet.hairlineWidth, height: 18, backgroundColor: color.separator },
  chips: { paddingHorizontal: space.l, gap: space.s },
  chip: { paddingHorizontal: 14, height: 34, justifyContent: "center", borderRadius: radius.control, borderCurve: "continuous", backgroundColor: color.fill },
  chipActive: { backgroundColor: color.accentSoft },
  timing: { flexDirection: "row", gap: space.s, paddingHorizontal: space.l, alignItems: "center" },
  times: { flexDirection: "row", alignItems: "center", justifyContent: "space-around", padding: space.m },
  time: { flexDirection: "row", alignItems: "center", gap: space.s, paddingHorizontal: space.m, paddingVertical: space.s, borderRadius: radius.control, borderCurve: "continuous" },
  days: { flexDirection: "row", justifyContent: "space-between", padding: space.l },
  day: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: color.fill },
  dayOn: { backgroundColor: color.accent },
});
