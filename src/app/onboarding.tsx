// First launch: the two permissions come first (nothing works without them), then a swipeable carousel
// (one picture and a few words per page).
import { router } from "expo-router";
import React, { useRef, useState } from "react";
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LoopingLock, Page, RingLock, TemplateTiles } from "../components/Onboarding";
import { GoalEditor } from "../components/GoalEditor";
import { PermissionBlock } from "../components/Permissions";
import { useAppStore } from "../state/AppStore";
import { ProgressCapsules } from "../ui/art";
import { Button, haptic, T } from "../ui/components";
import { color, space } from "../ui/theme";

const PAGES = 5;

export default function Onboarding() {
  const store = useAppStore();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scroll = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const [goals, setGoals] = useState<(number | null)[]>(store.config.goals.dailyMinutes);
  const last = index === PAGES - 1;

  const finish = async () => {
    haptic.success();
    await store.updateConfig((c) => ({ ...c, onboardingCompleted: true, goals: { set: true, dailyMinutes: goals } }));
    router.replace("/");
  };
  const next = () => {
    if (last) return void finish();
    scroll.current?.scrollTo({ x: (index + 1) * width, animated: true });
    setIndex(index + 1);
  };
  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width));

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.top}>
        <ProgressCapsules count={PAGES} index={index} />
      </View>
      <ScrollView
        ref={scroll}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onEnd}
        style={{ flex: 1 }}
      >
        <View style={{ width, justifyContent: "center", paddingHorizontal: space.screen, gap: space.xxl }}>
          <PermissionBlock kind="screenTime" />
          <PermissionBlock kind="notifications" />
        </View>
        <View style={{ width }}>
          <ScrollView contentContainerStyle={{ paddingHorizontal: space.screen, paddingVertical: space.xl, gap: space.xl }} showsVerticalScrollIndicator={false}>
            <T variant="title" align="center">
              1日の目標
            </T>
            <GoalEditor value={goals} onChange={setGoals} />
          </ScrollView>
        </View>
        <View style={{ width }}>
          <Page picture={<LoopingLock />} title="ワンタップでロック" />
        </View>
        <View style={{ width }}>
          <Page picture={<TemplateTiles />} title="時間割で自動ロック" />
        </View>
        <View style={{ width }}>
          <Page picture={<RingLock />} title="終わるまで開けない" />
        </View>
      </ScrollView>
      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, space.l) }]}>
        <Button testID="onboarding-next" title={last ? "はじめる" : "次へ"} onPress={next} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.background },
  top: { alignItems: "center", justifyContent: "center", height: 44 },
  footer: { paddingHorizontal: space.screen, paddingTop: space.m, backgroundColor: color.background },
});
