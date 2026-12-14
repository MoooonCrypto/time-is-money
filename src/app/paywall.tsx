// Pro sheet: what Pro adds (three rows, no prose), the two plans, restore. The legal lines the App Store
// asks for next to a subscription (renewal, cancelling, terms, privacy) sit at the bottom.
import Constants from "expo-constants";
import { router, Stack } from "expo-router";
import React, { useState } from "react";
import { Alert, Linking, View } from "react-native";

import { FREE_TEMPLATE_LIMIT, MAX_RULES } from "../domain/config";
import { usePro } from "../state/Pro";
import { Button, haptic, HeaderIconButton, Icon, Row, Screen, Section, T } from "../ui/components";
import { color, space } from "../ui/theme";

export const PRO_MONTHLY_FALLBACK = "¥100";
export const PRO_LIFETIME_FALLBACK = "¥1,000";

export default function Paywall() {
  const pro = usePro();
  const [busy, setBusy] = useState<"monthly" | "lifetime" | "restore" | null>(null);
  const extra = (Constants.expoConfig?.extra ?? {}) as { privacyUrl?: string | null; termsUrl?: string | null };

  const run = async (kind: "monthly" | "lifetime" | "restore") => {
    setBusy(kind);
    try {
      const ok = kind === "restore" ? await pro.restore() : await pro.buy(kind);
      if (ok) {
        haptic.success();
        router.back();
      } else if (kind === "restore") {
        Alert.alert("復元できる購入が見つかりませんでした");
      }
    } catch (e) {
      Alert.alert("購入できませんでした", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: "", headerLeft: () => <HeaderIconButton label="閉じる" icon="xmark" onPress={() => router.back()} /> }} />
      <Screen grouped>
        <View style={{ alignItems: "center", gap: space.m, paddingTop: space.l }}>
          <Icon name="lock.shield.fill" size={52} tint={color.accent} />
          <T variant="display" align="center" style={{ fontSize: 30, lineHeight: 36 }}>
            Pro
          </T>
        </View>

        <Section inset>
          <Row inset title="テンプレート" value={`${FREE_TEMPLATE_LIMIT} → 最大${MAX_RULES}件`} leading={<Icon name="square.stack.3d.up.fill" size={20} tint={color.accent} />} />
          <Row inset title="厳格モード" leading={<Icon name="lock.fill" size={20} tint={color.accent} />} />
          <Row inset title="複数の時間帯" leading={<Icon name="clock.fill" size={20} tint={color.accent} />} />
        </Section>

        <View style={{ gap: space.m }}>
          <Button
            testID="buy-monthly"
            title={`月額 ${pro.prices.monthly ?? PRO_MONTHLY_FALLBACK}`}
            onPress={() => void run("monthly")}
            loading={busy === "monthly"}
            disabled={!pro.available || busy !== null || pro.isPro}
          />
          <Button
            testID="buy-lifetime"
            kind="secondary"
            title={`買い切り ${pro.prices.lifetime ?? PRO_LIFETIME_FALLBACK}`}
            onPress={() => void run("lifetime")}
            loading={busy === "lifetime"}
            disabled={!pro.available || busy !== null || pro.isPro}
          />
          <Button testID="restore" kind="text" title="購入を復元" onPress={() => void run("restore")} loading={busy === "restore"} disabled={!pro.available || busy !== null} />
        </View>

        <View style={{ gap: space.s }}>
          {!pro.available ? (
            <T variant="footnote" color={color.secondaryLabel} align="center">
              購入は準備中です
            </T>
          ) : null}
          <T variant="footnote" color={color.secondaryLabel} align="center">
            月額プランは、期間終了の24時間前までに解約しない限り自動で更新されます。解約はAppleの設定（サブスクリプション）から行えます。購入はApple IDに請求されます。
          </T>
          <View style={{ flexDirection: "row", justifyContent: "center", gap: space.xl }}>
            {extra.termsUrl ? <Button kind="text" title="利用規約" onPress={() => void Linking.openURL(extra.termsUrl as string)} /> : null}
            {extra.privacyUrl ? <Button kind="text" title="プライバシー" onPress={() => void Linking.openURL(extra.privacyUrl as string)} /> : null}
          </View>
        </View>
      </Screen>
    </>
  );
}
