// Time-limit templates as rows: symbol, name, one short line, and the on/off switch.
// The template that is on is lifted into a card at the top of the screen (ActiveTemplate).
import { router } from "expo-router";
import React from "react";
import { StyleSheet, Switch, View } from "react-native";

import { formatDuration } from "../domain/money";
import { dayKey } from "../domain/dates";
import { effectiveVersion, ruleStatuses, type RuleStatus } from "../domain/rules";
import { describeDays, describeWindow, setRuleEnabled } from "../domain/templates";
import { useAppStore } from "../state/AppStore";
import { haptic, Icon, Row } from "../ui/components";
import { color } from "../ui/theme";
import { SelectionLabel } from "./SelectionLabel";

export function useRuleRows() {
  const store = useAppStore();
  return {
    statuses: ruleStatuses(store.config, new Date(), store.shieldRecords),
    paused: store.config.bulkUnlock.active,
  };
}

/** The one short line under a template's name: its schedule. */
export function scheduleLine(st: RuleStatus): string {
  const v = st.version ?? st.pending?.version ?? null;
  if (!v) return "";
  if (v.kind === "window") {
    const extra = v.extraWindows?.length ?? 0;
    return `${describeWindow(v)}　${describeDays(v.windowDays)}${extra > 0 ? `　ほか${extra}件` : ""}`;
  }
  if (v.mode === "daily") return v.dailyLimitMinutes ? `${formatDuration(v.dailyLimitMinutes)}／日` : "";
  return "曜日別";
}

/** Switch that turns a template on (every other one goes off) or off. */
function useToggle() {
  const store = useAppStore();
  const canEdit = store.screenTimeStatus === "approved";
  return {
    canEdit,
    toggle: (id: string, on: boolean) => {
      if (!canEdit) return router.push("/permissions");
      const rule = store.config.rules.find((r) => r.id === id);
      const v = rule ? (effectiveVersion(rule, dayKey(new Date())) ?? rule.versions[rule.versions.length - 1]) : null;
      // A template without apps (SNS before its apps are chosen) opens its editor instead of switching on.
      if (on && v && !v.selectionId) return router.push({ pathname: "/limit-editor", params: { id } });
      haptic.selection();
      void store.updateConfig((c) => setRuleEnabled(c, id, on));
    },
  };
}

function Name({ st }: { st: RuleStatus }) {
  // A legacy limit without a name shows the app itself.
  return st.autoName && st.selectionId ? <SelectionLabel selectionId={st.selectionId} showTitles maxIcons={1} /> : null;
}

/** Hours and minutes left of a strict template's release timer. */
function releaseText(releaseAt: number): string {
  const ms = Math.max(0, releaseAt - Date.now());
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h}時間${m}分後に解除` : `${m}分後に解除`;
}

/** All templates: name, schedule, and the on/off switch (a lock instead for a strict one). */
export function RuleRows() {
  const { statuses } = useRuleRows();
  const { canEdit, toggle } = useToggle();
  return (
    <>
      {statuses.map((st) => (
        <Row
          key={st.ruleId}
          testID={`rule-${st.ruleId}`}
          title={st.autoName ? "アプリ" : st.name}
          titleNode={st.autoName && st.selectionId ? <Name st={st} /> : undefined}
          subtitle={st.strict && st.releaseAt !== null ? releaseText(st.releaseAt) : scheduleLine(st)}
          trailing={
            st.strict ? (
              <View accessibilityLabel="厳格モード" style={s.badge}>
                <Icon name="lock.fill" size={18} tint={color.accent} />
              </View>
            ) : (
              <Switch
                trackColor={{ true: color.accent }}
                testID={`toggle-${st.ruleId}`}
                accessibilityLabel={st.autoName ? "アプリ" : st.name}
                value={st.enabled}
                onValueChange={(on) => toggle(st.ruleId, on)}
              />
            )
          }
          disabled={!canEdit}
          onPress={() => router.push({ pathname: "/limit-editor", params: { id: st.ruleId } })}
        />
      ))}
    </>
  );
}

const s = StyleSheet.create({
  badge: { flexDirection: "row", alignItems: "center", gap: 5 },
});
