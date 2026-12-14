// 目標 sheet: the daily screen-time goal for each weekday. キャンセル (header) / 保存 (pinned bottom).
import { router, Stack } from "expo-router";
import React, { useState } from "react";

import { GoalEditor } from "../components/GoalEditor";
import { useAppStore } from "../state/AppStore";
import { Button, haptic, HeaderAction, Screen } from "../ui/components";

export default function GoalsSheet() {
  const store = useAppStore();
  const [value, setValue] = useState<(number | null)[]>(store.config.goals.dailyMinutes);
  const save = async () => {
    haptic.success();
    await store.updateConfig((c) => ({ ...c, goals: { set: true, dailyMinutes: value } }));
    router.back();
  };
  return (
    <>
      <Stack.Screen options={{ title: "目標", headerLeft: () => <HeaderAction label="キャンセル" onPress={() => router.back()} /> }} />
      <Screen grouped footer={<Button testID="goals-save" title="保存" onPress={() => void save()} />}>
        <GoalEditor value={value} onChange={setValue} />
      </Screen>
    </>
  );
}
