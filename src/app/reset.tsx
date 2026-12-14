// Typed confirmation for the two ways out of everything: 全て無効化 and 緊急解除 (src/domain/strict.ts).
// The person types the action's name; nothing else enables the button (no slip of the finger can do it).
import { router, Stack, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import { TextInput, View } from "react-native";

import { disableAllApp, emergencyApp } from "../components/BulkUnlock";
import { CONFIRM_DISABLE_ALL, CONFIRM_EMERGENCY, emergencyRemaining } from "../domain/strict";
import { useAppStore } from "../state/AppStore";
import { Button, haptic, HeaderIconButton, Screen, T } from "../ui/components";
import { color, HIT, radius, space, type } from "../ui/theme";

export default function ConfirmSheet() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const emergency = kind === "emergency";
  const word = emergency ? CONFIRM_EMERGENCY : CONFIRM_DISABLE_ALL;
  const store = useAppStore();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const left = emergencyRemaining(store.config, Date.now());
  const ok = text.trim() === word && (!emergency || left > 0);

  const run = async () => {
    if (!ok) return;
    setBusy(true);
    haptic.warning();
    try {
      await (emergency ? emergencyApp(store) : disableAllApp(store));
      router.dismissAll();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: "", headerLeft: () => <HeaderIconButton label="閉じる" icon="xmark" onPress={() => router.back()} /> }} />
      <Screen footer={<Button testID="confirm-run" title={word} onPress={() => void run()} disabled={!ok} loading={busy} />}>
        <View style={{ gap: space.l, paddingTop: space.l }}>
          <T variant="headline">「{word}」と入力してください</T>
          {emergency ? (
            <T variant="subheadline" color={color.secondaryLabel}>
              今月あと {left} 回
            </T>
          ) : null}
          <TextInput
            testID="confirm-input"
            value={text}
            onChangeText={setText}
            placeholder={word}
            placeholderTextColor={color.placeholder}
            autoCapitalize="none"
            autoCorrect={false}
            style={{ ...type.body, color: color.label, backgroundColor: color.surface, borderRadius: radius.control, paddingHorizontal: space.l, minHeight: HIT + 6 }}
            accessibilityLabel={`「${word}」と入力`}
            returnKeyType="done"
          />
        </View>
      </Screen>
    </>
  );
}
