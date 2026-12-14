// Template editor sheet: キャンセル (header) / 保存 (pinned bottom).
import { router, Stack, useLocalSearchParams } from "expo-router";
import React from "react";
import { ActionSheetIOS, Alert, Platform, Switch, View } from "react-native";

import { scheduleLine } from "../components/RuleList";
import { RuleEditor } from "../components/RuleEditor";
import { RELEASE_HOURS } from "../domain/config";
import { cancelRelease, makeStrict, releaseRemainingMs, startRelease } from "../domain/strict";
import { usePro } from "../state/Pro";
import { cancelPendingChanges, deleteRule, pendingVersions, ruleStatuses } from "../domain/rules";
import { setRuleEnabled } from "../domain/templates";
import { useAppStore } from "../state/AppStore";
import { Button, haptic, HeaderAction, Icon, Row, Screen, Section, T } from "../ui/components";
import { color, space } from "../ui/theme";

/** A strict template: nothing can be changed; it can only be released (24 hours after asking). */
function StrictLocked({ ruleId }: { ruleId: string }) {
  const store = useAppStore();
  const [, tick] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
  }, []);
  const rule = store.config.rules.find((r) => r.id === ruleId);
  const st = ruleStatuses(store.config, new Date(), store.shieldRecords).find((x) => x.ruleId === ruleId);
  if (!rule || !st) return null;
  const left = releaseRemainingMs(rule, Date.now());
  const releasing = rule.releaseAt !== null;
  const ask = () =>
    Alert.alert("解除しますか？", `${RELEASE_HOURS}時間後に解除されます。それまでは厳格モードのままです。`, [
      { text: "キャンセル", style: "cancel" },
      {
        text: "解除を始める",
        style: "destructive",
        onPress: () => {
          haptic.warning();
          void store.updateConfig((c) => startRelease(c, ruleId, Date.now()));
        },
      },
    ]);
  return (
    <>
      <Stack.Screen options={{ title: "", headerLeft: () => <HeaderAction label="閉じる" onPress={() => router.back()} /> }} />
      <Screen>
        <View style={{ alignItems: "center", gap: space.m, paddingTop: space.xl }}>
          <Icon name="lock.fill" size={52} tint={color.accent} />
          <T variant="headline" align="center">
            {st.autoName ? "アプリ" : st.name}
          </T>
          <T variant="subheadline" color={color.secondaryLabel} align="center">
            {scheduleLine(st)}
          </T>
          {releasing ? (
            <T testID="release-left" variant="display" style={{ fontSize: 34, lineHeight: 40, fontVariant: ["tabular-nums"] }}>
              {Math.floor(left / 3_600_000)}時間{Math.floor((left % 3_600_000) / 60_000)}分
            </T>
          ) : null}
        </View>
        {releasing ? (
          <Button testID="release-cancel" kind="secondary" title="解除をキャンセル" onPress={() => void store.updateConfig((c) => cancelRelease(c, ruleId))} />
        ) : (
          <Button testID="release-start" kind="destructiveText" title="解除する" onPress={ask} />
        )}
      </Screen>
    </>
  );
}

export default function LimitEditorSheet() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const store = useAppStore();
  const pro = usePro();
  const rule = id ? store.config.rules.find((r) => r.id === id) ?? null : null;
  const pending = rule ? pendingVersions(rule, new Date()) : [];

  const confirmDelete = () => {
    if (!rule) return;
    const title = "削除しますか？";
    const run = async () => {
      haptic.warning();
      // Off first, so the native side releases its shield; only then is the template removed.
      await store.updateConfig((c) => setRuleEnabled(c, rule.id, false));
      await store.updateConfig((c) => deleteRule(c, rule.id, new Date()));
      router.back();
    };
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { title, options: ["削除", "キャンセル"], destructiveButtonIndex: 0, cancelButtonIndex: 1 },
        (i) => i === 0 && void run(),
      );
    } else {
      Alert.alert(title, undefined, [
        { text: "キャンセル", style: "cancel" },
        { text: "削除", style: "destructive", onPress: () => void run() },
      ]);
    }
  };

  const askStrict = () => {
    if (!rule) return;
    if (!pro.isPro) return router.push("/paywall");
    Alert.alert(
      "厳格モード",
      `オフにする・編集する・削除することができなくなります。解除するには${RELEASE_HOURS}時間かかります。`,
      [
        { text: "キャンセル", style: "cancel" },
        {
          text: "オンにする",
          style: "destructive",
          onPress: () => {
            haptic.warning();
            void store.updateConfig((c) => makeStrict(c, rule.id)).then(() => router.back());
          },
        },
      ],
    );
  };

  if (rule?.strict) return <StrictLocked ruleId={rule.id} />;

  return (
    <>
      <Stack.Screen
        options={{
          title: "",
          headerLeft: () => <HeaderAction label="キャンセル" onPress={() => router.back()} />,
        }}
      />
      <RuleEditor
        config={store.config}
        ruleId={rule?.id ?? null}
        saveLabel={rule ? "保存" : "追加"}
        onSave={async (result) => {
          await store.updateConfig(() => result.config);
          router.back();
        }}
      >
        {rule ? (
          <Section inset>
            {pending.length > 0 ? (
              <Row
                inset
                accent
                title="予定の変更を取り消す"
                onPress={async () => {
                  await store.updateConfig((c) => cancelPendingChanges(c, rule.id, new Date()));
                  router.back();
                }}
              />
            ) : null}
            <Row
              inset
              testID="strict-toggle"
              title="厳格モード"
              leading={<Icon name="lock.fill" size={20} tint={color.accent} />}
              trailing={<Switch trackColor={{ true: color.accent }} accessibilityLabel="厳格モード" value={false} onValueChange={askStrict} />}
            />
            <Row inset testID="delete-template" title="削除" destructive onPress={confirmDelete} />
          </Section>
        ) : null}
      </RuleEditor>
    </>
  );
}
