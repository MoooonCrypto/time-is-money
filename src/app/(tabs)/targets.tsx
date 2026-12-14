// 時間制限 tab: templates. The one that is on sits in a card at the top; the others are a list with switches.
// Adding is always in reach: the + at the top right, the big + while the list is empty, and the row at the end.
import { Redirect, router } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { PermissionGate, useNeedsPermission } from "../../components/PermissionGate";
import { RuleRows, useRuleRows } from "../../components/RuleList";
import { TabHeader } from "../../components/TabHeader";
import { FREE_TEMPLATE_LIMIT, MAX_RULES } from "../../domain/config";
import { usePro } from "../../state/Pro";
import { useAppStore } from "../../state/AppStore";
import { haptic, HeaderAction, Icon, InlineNotice, Page, Row, Section } from "../../ui/components";
import { color, space } from "../../ui/theme";

const ADD = 120;

export default function Targets() {
  const store = useAppStore();
  const pro = usePro();
  const { statuses } = useRuleRows();
  const needsPermission = useNeedsPermission();
  if (!store.config.onboardingCompleted) return <Redirect href="/onboarding" />;

  const full = store.config.rules.length >= MAX_RULES;
  const syncErrors = store.lastSync?.errors.filter((e) => e !== "notAuthorized" && e !== "unavailable") ?? [];
  // The free plan has two templates; more needs Pro (the paywall opens instead of the editor).
  const add = () => {
    haptic.selection();
    if (!pro.isPro && store.config.rules.length >= FREE_TEMPLATE_LIMIT) return router.push("/paywall");
    router.push("/limit-editor");
  };

  return (
    <Page>
      <TabHeader trailing={!needsPermission && !full ? <HeaderAction testID="add-limit-header" label="テンプレートを追加" icon="plus" iconSize={26} onPress={add} /> : null} />
      {needsPermission ? (
        <PermissionGate kind="hourglass" />
      ) : statuses.length === 0 ? (
        <View style={s.empty}>
          <Pressable
            testID="add-limit"
            accessibilityRole="button"
            accessibilityLabel="テンプレートを追加"
            onPress={add}
            style={({ pressed }) => [s.add, pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] }]}
          >
            <Icon name="plus" size={52} tint={color.onAccent} weight="medium" />
          </Pressable>
        </View>
      ) : (
        <>
          <Section>
            <RuleRows />
            {!full ? (
              <Row testID="add-limit" title="テンプレートを追加" accent leading={<Icon name="plus.circle.fill" size={22} tint={color.accent} />} onPress={add} />
            ) : null}
          </Section>
        </>
      )}
      {syncErrors.length > 0 ? <InlineNotice icon="exclamationmark.triangle" text={`登録できませんでした：${syncErrors[0]}`} /> : null}
    </Page>
  );
}

const s = StyleSheet.create({
  empty: { alignItems: "center", gap: space.xxl, paddingTop: space.xxl },
  add: { width: ADD, height: ADD, borderRadius: ADD / 2, backgroundColor: color.accent, alignItems: "center", justifyContent: "center" },
});
