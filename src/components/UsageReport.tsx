// The meter. With Screen Time access the report extension (SwiftUI) draws it with
// real data; usage never reaches JS. Without access we draw the same shape empty,
// never "0".
import { router } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

import { NativeUsageReportView, type UsageRange } from "../../modules/screen-time";
import { useRuleRows } from "./RuleList";
import { formatYen } from "../domain/money";
import { homeDataState, screenTimeAction } from "../domain/permissions";
import { screenTime } from "../native/screenTime";
import { useAppStore } from "../state/AppStore";
import { Button, HourRuler, T } from "../ui/components";
import { color, space } from "../ui/theme";

export const RANGE_OPTIONS: { value: StatsRange; label: string }[] = [
  { value: "today", label: "今日" },
  { value: "week", label: "今週" },
  { value: "total", label: "累計" },
];

export type StatsRange = Exclude<UsageRange, "limits">;

/** Height reserved for the native report (it scrolls inside if longer). */
const REPORT_HEIGHT = { today: 520, week: 640, total: 560 } as const;

/** Today's usage vs. the limit of each rule (remaining time), drawn by the report extension. */
export function LimitsStatus() {
  const store = useAppStore();
  const count = useRuleRows().statuses.length;
  if (count === 0 || store.screenTimeStatus !== "approved" || !NativeUsageReportView || screenTime.kind !== "native") return null;
  return (
    <View style={{ height: 56 + count * 52, marginHorizontal: -space.screen, overflow: "hidden" }} testID="limits-status">
      <NativeUsageReportView style={StyleSheet.absoluteFill} range="limits" refreshToken={store.limitsToken} />
    </View>
  );
}

export function UsageReport({ range }: { range: StatsRange }) {
  const store = useAppStore();
  const state = homeDataState(store.screenTimeStatus);
  const rate = store.config.hourlyRateYen;

  // Each range is loaded the first time it is opened and then kept mounted (hidden), so switching
  // 今日/今週/累計 is instant instead of a 5–10 s reload. They are re-read only when the data went
  // stale or the rate changed (see AppStore.refreshToken). Not-yet-opened ranges cost nothing.
  const [opened, setOpened] = useState<readonly StatsRange[]>([range]);
  if (!opened.includes(range)) setOpened([...opened, range]);

  const Report = NativeUsageReportView;
  if (state === "ready" && Report && screenTime.kind === "native") {
    return (
      <View style={{ height: REPORT_HEIGHT[range], marginHorizontal: -space.screen, overflow: "hidden" }}>
        {opened.map((r) => (
          <View
            key={r}
            pointerEvents={r === range ? "auto" : "none"}
            accessibilityElementsHidden={r !== range}
            importantForAccessibility={r === range ? "auto" : "no-hide-descendants"}
            style={[StyleSheet.absoluteFill, { opacity: r === range ? 1 : 0 }]}
          >
            <Report style={StyleSheet.absoluteFill} range={r} refreshToken={store.refreshToken} />
          </View>
        ))}
      </View>
    );
  }

  const action = screenTimeAction(store.screenTimeStatus, store.screenTimeRequestedThisSession);
  const message =
    state === "checking"
      ? "スクリーンタイムの状態を確認しています。"
      : state === "screenTimeUnavailable"
        ? "この端末では利用時間を取得できません。iPhoneでスクリーンタイムを許可すると表示されます。"
        : "スクリーンタイムを許可すると、使った時間をこの金額で表示します。";

  return (
    <View style={{ gap: space.l }} testID="meter-placeholder">
      <View>
        <T variant="display" color={color.tertiaryLabel} accessibilityLabel="金額は未取得">
          ¥ --
        </T>
        <T variant="subheadline" color={color.secondaryLabel}>
          {rate ? `1時間 ${formatYen(rate)}円で換算` : "1時間の価値が未設定です"}
        </T>
      </View>
      <HourRuler hours={null} />
      <T variant="subheadline" color={color.secondaryLabel}>
        {message}
      </T>
      {action.kind === "request" ? (
        <Button testID="request-screentime" title="スクリーンタイムを許可" onPress={() => void store.requestScreenTime()} />
      ) : action.kind === "openSettings" ? (
        <Button kind="secondary" title="許可の方法を見る" onPress={() => router.push("/permissions")} />
      ) : null}
    </View>
  );
}
