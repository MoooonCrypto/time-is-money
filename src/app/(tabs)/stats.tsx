// 統計 tab: today (by the hour) and this week (by the day) with the goals and the top 10 apps.
// The report extension draws it (usage never reaches JS). A range is loaded the first time it is
// opened and then kept mounted (hidden), so switching is instant afterwards.
import { Redirect, router } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NativeUsageReportView } from "../../../modules/screen-time";
import { PermissionGate, useNeedsPermission } from "../../components/PermissionGate";
import { TabHeader } from "../../components/TabHeader";
import { screenTime } from "../../native/screenTime";
import { useAppStore } from "../../state/AppStore";
import { haptic, HeaderAction, Segmented } from "../../ui/components";
import { color, space } from "../../ui/theme";

type Range = "stats-day" | "stats-week";

export default function Stats() {
  const store = useAppStore();
  const insets = useSafeAreaInsets();
  const needsPermission = useNeedsPermission();
  const [range, setRange] = useState<Range>("stats-day");
  const [opened, setOpened] = useState<readonly Range[]>(["stats-day"]);
  if (!store.config.onboardingCompleted) return <Redirect href="/onboarding" />;
  const choose = (r: Range) => {
    haptic.selection();
    setRange(r);
    if (!opened.includes(r)) setOpened([...opened, r]);
  };
  const Report = NativeUsageReportView;

  return (
    <View style={[s.root, { paddingTop: insets.top + space.s }]}>
      <View style={s.head}>
        <TabHeader
          trailing={<HeaderAction testID="open-goals" label="目標" icon="target" iconSize={26} onPress={() => router.push("/goals")} />}
        />
        {needsPermission ? null : (
          <Segmented<Range>
            testID="stats-range"
            options={[
              { value: "stats-day", label: "日次" },
              { value: "stats-week", label: "週間" },
            ]}
            value={range}
            onChange={choose}
          />
        )}
      </View>
      {needsPermission ? (
        <PermissionGate kind="hourglass" />
      ) : Report && screenTime.kind === "native" ? (
        <View style={s.report}>
          {opened.map((r) => (
            <View
              key={r}
              style={[StyleSheet.absoluteFill, { opacity: r === range ? 1 : 0 }]}
              pointerEvents={r === range ? "auto" : "none"}
              accessibilityElementsHidden={r !== range}
              importantForAccessibility={r === range ? "auto" : "no-hide-descendants"}
            >
              <Report style={StyleSheet.absoluteFill} range={r} refreshToken={store.refreshToken} />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.background },
  head: { paddingHorizontal: space.screen, gap: space.l, paddingBottom: space.l },
  report: { flex: 1 },
});
