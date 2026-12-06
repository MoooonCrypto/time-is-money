// Onboarding: welcome (the concept, animated) -> rate (live value demo) -> permission primes -> first limit.
// Each step is personalization or a permission prime. No skip button: the flow is short.
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PermissionBlock } from "../components/Permissions";
import { RateEditor, useRateInput } from "../components/RateEditor";
import { NoRules, RuleRows } from "../components/RuleList";
import { WelcomeHero } from "../components/WelcomeHero";
import { useAppStore } from "../state/AppStore";
import { ProgressCapsules } from "../ui/art";
import { Button, haptic, Section, T } from "../ui/components";
import { color, space } from "../ui/theme";

const STEPS = [
  { title: "スマホ時間を\nお金で換算", body: "使いすぎをお金で見える化。上限を決めてアプリをロック。" },
  { title: "あなたの1時間は\nいくらですか", body: "スマホに使った時間を、この金額で数えます。" },
  { title: "2つの許可", body: "使う直前に、それぞれ確認します。" },
  { title: "最初の制限", body: "上限に達したアプリは、その日の終わりまで開けなくなります。" },
];

export default function Onboarding() {
  const store = useAppStore();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const rate = useRateInput(store.config.hourlyRateYen);
  const canEditLimits = store.screenTimeStatus === "approved";
  const last = step === STEPS.length - 1;
  const welcome = step === 0;

  // Each page eases in (fade + 12pt rise) so the flow feels like one continuous motion.
  const [enter] = useState(() => new Animated.Value(0));
  useEffect(() => {
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [step, enter]);

  const finish = async () => {
    haptic.success();
    await store.updateConfig((c) => ({ ...c, onboardingCompleted: true }));
    router.replace("/");
  };
  const next = async () => {
    if (step === 1 && rate.parsed.ok) {
      const value = rate.parsed.value;
      await store.updateConfig((c) => ({ ...c, hourlyRateYen: value }));
    }
    if (!last) setStep(step + 1);
    else await finish();
  };

  return (
    <KeyboardAvoidingView style={[s.root, { paddingTop: insets.top }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={s.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="戻る"
          disabled={step === 0}
          onPress={() => setStep(step - 1)}
          hitSlop={12}
          style={s.topSide}
        >
          {step > 0 ? <T variant="body" color={color.accent}>戻る</T> : null}
        </Pressable>
        <ProgressCapsules count={STEPS.length} index={step} />
        <View style={s.topSide} />
      </View>

      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Animated.View style={{ gap: space.xxl, opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
          {welcome ? <WelcomeHero /> : null}
          <View style={{ gap: space.s }}>
            <T variant="title" accessibilityRole="header" style={{ fontSize: welcome ? 32 : 28, lineHeight: welcome ? 40 : 34, textAlign: welcome ? "center" : "left" }}>
              {STEPS[step].title}
            </T>
            <T variant="body" color={color.secondaryLabel} style={{ textAlign: welcome ? "center" : "left" }}>
              {STEPS[step].body}
            </T>
          </View>

          {step === 1 ? <RateEditor input={rate} /> : null}
          {step === 2 ? (
            <View style={{ gap: space.xxl }}>
              <PermissionBlock kind="screenTime" />
              <PermissionBlock kind="notifications" />
            </View>
          ) : null}
          {step === 3 ? (
            <Section>
              {store.config.rules.length === 0 ? (
                canEditLimits ? <NoRules /> : (
                  <T variant="subheadline" color={color.secondaryLabel}>
                    スクリーンタイムを許可すると、ホームから追加できます。
                  </T>
                )
              ) : (
                <RuleRows />
              )}
            </Section>
          ) : null}
        </Animated.View>
      </ScrollView>

      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, space.l) }]}>
        {last && canEditLimits && store.config.rules.length === 0 ? (
          <>
            <Button testID="onboarding-create-limit" title="アプリを選んで制限する" onPress={() => router.push("/limit-editor")} />
            <Button testID="onboarding-later" kind="text" title="あとで" onPress={() => void finish()} />
          </>
        ) : (
          <Button
            testID="onboarding-next"
            title={welcome ? "はじめる" : last ? "完了" : "次へ"}
            disabled={step === 1 && !rate.parsed.ok}
            onPress={() => void next()}
          />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.background },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.screen, height: 44 },
  topSide: { minWidth: 72, height: 44, justifyContent: "center" },
  content: { flexGrow: 1, paddingHorizontal: space.screen, paddingTop: space.l, paddingBottom: space.xl },
  footer: { paddingHorizontal: space.screen, paddingTop: space.m, gap: space.xs, backgroundColor: color.background },
});
