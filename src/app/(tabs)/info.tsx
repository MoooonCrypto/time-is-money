// 情報: the whole iPhone's Screen Time (today / week / total, in yen) and, separately, the remaining
// time of each limit.
import { Redirect, router } from "expo-router";
import React, { useState } from "react";
import { View } from "react-native";

import { TabHeader } from "../../components/TabHeader";
import { LimitsStatus, RANGE_OPTIONS, UsageReport, type StatsRange } from "../../components/UsageReport";
import { notificationAction } from "../../domain/permissions";
import { WEEKDAY_LABELS } from "../../domain/dates";
import { useAppStore } from "../../state/AppStore";
import { Button, InlineNotice, Page, Segmented, T } from "../../ui/components";
import { color, space } from "../../ui/theme";

export default function Info() {
  const store = useAppStore();
  const [range, setRange] = useState<StatsRange>("today");

  if (!store.config.onboardingCompleted) return <Redirect href="/onboarding" />;

  const now = new Date();
  const notifOff = notificationAction(store.notificationStatus).kind !== "none";
  const syncErrors = store.lastSync?.errors.filter((e) => e !== "notAuthorized" && e !== "unavailable") ?? [];

  return (
    <Page>
      <TabHeader
        title={
          <>
            今日 <T variant="headline" color={color.secondaryLabel}>{`${now.getMonth() + 1}月${now.getDate()}日（${WEEKDAY_LABELS[now.getDay()]}）`}</T>
          </>
        }
      />

      <View style={{ gap: space.l }}>
        <Segmented testID="range-segmented" options={RANGE_OPTIONS} value={range} onChange={setRange} />
        <UsageReport range={range} />
      </View>

      <LimitsStatus />

      {syncErrors.length > 0 ? <InlineNotice icon="exclamationmark.triangle" text={`制限を登録できませんでした：${syncErrors[0]}`} /> : null}
      {notifOff ? (
        <InlineNotice
          icon="bell.slash"
          text="お知らせはオフです"
          action={<Button kind="text" title="オンにする" onPress={() => router.push("/permissions")} />}
        />
      ) : null}
    </Page>
  );
}
