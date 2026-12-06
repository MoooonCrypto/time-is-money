// Rules as quiet rows: name, today's limit, state (symbol + text; colored only when locked).
import { router } from "expo-router";
import React from "react";
import { View } from "react-native";

import { formatDayKeyJa, weekdayOfKey } from "../domain/dates";
import { formatDuration } from "../domain/money";
import { screenTime } from "../native/screenTime";
import {
  limitForWeekday,
  ruleStatuses,
  selectionItemCount,
  type RuleStatus,
} from "../domain/rules";
import { useAppStore } from "../state/AppStore";
import { Glyph } from "../ui/art";
import { SelectionLabel } from "./SelectionLabel";
import { Row, StateLabel, T } from "../ui/components";
import { color, space } from "../ui/theme";

function stateFor(st: RuleStatus) {
  if (st.notYetEffective) return <StateLabel tone="quiet" label="明日から" />;
  if (st.lockedNow)
    return <StateLabel tone="alert" icon="lock.fill" label="ロック中" />;
  if (!st.limitToday) return <StateLabel tone="quiet" label="今日は制限なし" />;
  return null;
}

export function useRuleRows() {
  const store = useAppStore();
  return {
    statuses: ruleStatuses(store.config, new Date(), store.shieldRecords),
    paused: store.config.bulkUnlock.active,
  };
}

export function RuleRows({ showPending }: { showPending?: boolean }) {
  const store = useAppStore();
  const { statuses } = useRuleRows();
  const canEdit = store.screenTimeStatus === "approved";
  return (
    <>
      {statuses.map((st) => {
        // Old rules without a group name that cover several items: no single app name to show.
        const sum =
          st.autoName && st.selectionId
            ? screenTime.getSelectionSummary(st.selectionId)
            : null;
        const unnamedGroup = !!sum && selectionItemCount(sum) > 1;
        return (
          <Row
            key={st.ruleId}
            testID={`rule-${st.ruleId}`}
            title={
              st.autoName ? (unnamedGroup ? "複数のアプリ" : "アプリ") : st.name
            }
            // A single app is shown under its own name (drawn natively); a group under its group name.
            titleNode={
              st.autoName && st.selectionId && !unnamedGroup ? (
                <SelectionLabel
                  selectionId={st.selectionId}
                  showTitles
                  maxIcons={1}
                />
              ) : undefined
            }
            subtitle={
              showPending && st.pending
                ? pendingText(st.pending, st.limitToday)
                : undefined
            }
            value={st.limitToday ? formatDuration(st.limitToday) : undefined}
            trailing={<View>{stateFor(st)}</View>}
            disabled={!canEdit}
            onPress={() =>
              router.push({
                pathname: "/limit-editor",
                params: { id: st.ruleId },
              })
            }
          />
        );
      })}
    </>
  );
}

/** What a not-yet-effective change will do, e.g. "12/5(金)から 1時間に変更". */
function pendingText(
  p: NonNullable<RuleStatus["pending"]>,
  currentLimit: number | null,
): string {
  const from = formatDayKeyJa(p.effectiveFrom);
  if (p.deleted) return `${from}に削除`;
  const limit = limitForWeekday(p.version, weekdayOfKey(p.effectiveFrom));
  if (limit === currentLimit) return `${from}から 対象アプリを変更`;
  return `${from}から ${limit ? `${formatDuration(limit)}に変更` : "制限なしに変更"}`;
}

export function NoRules() {
  return (
    <View style={{ gap: space.m, alignItems: "flex-start" }}>
      <Glyph kind="lock" size={48} />
      <T variant="subheadline" color={color.secondaryLabel}>
        まだ制限はありません。使いすぎたくないアプリに、1日の上限を決めましょう。
      </T>
    </View>
  );
}
