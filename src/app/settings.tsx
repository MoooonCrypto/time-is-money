import Constants from "expo-constants";
import { router } from "expo-router";
import { Alert, Linking } from "react-native";
import React from "react";

import { EMERGENCY_PER_MONTH } from "../domain/config";
import { emergencyRemaining, hasAnythingToDisable } from "../domain/strict";
import { usePro } from "../state/Pro";
import { useAppStore } from "../state/AppStore";
import { Icon, Row, Screen, Section } from "../ui/components";
import { color } from "../ui/theme";

export default function SettingsScreen() {
  const store = useAppStore();
  const pro = usePro();
  const extra = (Constants.expoConfig?.extra ?? {}) as { privacyUrl?: string | null; termsUrl?: string | null };
  const privacyUrl = extra.privacyUrl || null;
  const termsUrl = extra.termsUrl || null;
  const st = store.screenTimeStatus;
  const nt = store.notificationStatus;
  const stLabel = st === "approved" ? "許可済み" : st === "checking" ? "確認中" : st === "unavailable" ? "利用不可" : "未許可";
  const ntLabel = nt === "granted" || nt === "provisional" ? "オン" : nt === "unavailable" ? "利用不可" : "オフ";

  const now = Date.now();
  const anything = hasAnythingToDisable(store.config, now);
  const left = emergencyRemaining(store.config, now);

  // Both ways out start with a warning, then a screen where the action's name has to be typed.
  const confirmDisableAll = () =>
    Alert.alert(
      "全て無効化",
      "すべてのテンプレートがオフになり、通常のロックダウンは終了します。厳格モードのものは、24時間後に解除されます。（削除はされません）",
      [
        { text: "キャンセル", style: "cancel" },
        { text: "続ける", style: "destructive", onPress: () => router.push({ pathname: "/reset", params: { kind: "disable" } }) },
      ],
    );
  const confirmEmergency = () =>
    Alert.alert(
      "緊急解除",
      `厳格モードのものも含め、すべてのロックを今すぐ解除します。月${EMERGENCY_PER_MONTH}回まで使えます（今月あと${left}回）。`,
      [
        { text: "キャンセル", style: "cancel" },
        { text: "続ける", style: "destructive", onPress: () => router.push({ pathname: "/reset", params: { kind: "emergency" } }) },
      ],
    );

  return (
    <Screen grouped>
      <Section inset>
        <Row inset testID="settings-screentime" title="スクリーンタイム" value={stLabel} chevron onPress={() => router.push("/permissions")} />
        <Row inset testID="settings-notifications" title="お知らせ" value={ntLabel} chevron onPress={() => router.push("/permissions")} />
      </Section>
      <Section inset>
        <Row inset testID="open-paywall" title="Pro" value={pro.isPro ? "ご利用中" : undefined} leading={<Icon name="lock.shield.fill" size={20} tint={color.accent} />} chevron onPress={() => router.push("/paywall")} />
      </Section>
      <Section inset>
        <Row inset testID="disable-all" title="全て無効化" destructive disabled={!anything} leading={<Icon name="power" size={20} tint={color.destructive} />} onPress={confirmDisableAll} />
        <Row inset testID="emergency-release" title="緊急解除" value={`今月あと${left}回`} destructive disabled={left <= 0} leading={<Icon name="exclamationmark.triangle" size={20} tint={color.destructive} />} onPress={confirmEmergency} />
      </Section>
      {__DEV__ ? (
        <Section inset title="DEV">
          <Row inset title="開発用ツール" chevron onPress={() => router.push("/dev")} />
        </Section>
      ) : null}
      {privacyUrl || termsUrl ? (
        <Section inset>
          {privacyUrl ? <Row inset testID="settings-privacy" title="プライバシーポリシー" chevron onPress={() => void Linking.openURL(privacyUrl)} /> : null}
          {termsUrl ? <Row inset testID="settings-terms" title="利用規約" chevron onPress={() => void Linking.openURL(termsUrl)} /> : null}
        </Section>
      ) : null}
      <Section inset>
        <Row inset title="バージョン" value={Constants.expoConfig?.version ?? "1.0.0"} />
      </Section>
    </Screen>
  );
}
