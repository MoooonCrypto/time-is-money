// Header row of the two main tabs: settings (⚙) on the left, the title (date) centered, add (＋) on the right.
import { router } from "expo-router";
import React from "react";
import { View } from "react-native";

import { useAppStore } from "../state/AppStore";
import { HeaderAction, T } from "../ui/components";
import { MAX_RULES } from "../domain/config";
import { HIT } from "../ui/theme";

export function TabHeader({ title }: { title: React.ReactNode }) {
  const store = useAppStore();
  const canAdd = store.screenTimeStatus === "approved" && store.config.rules.length < MAX_RULES;
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <View style={{ width: HIT, alignItems: "flex-start" }}>
        <HeaderAction side="left" testID="open-settings" label="設定" icon="gearshape" onPress={() => router.push("/settings")} />
      </View>
      <T variant="headline" align="center" style={{ flex: 1 }} accessibilityRole="header">
        {title}
      </T>
      {/* Same width as the left slot so the title stays centered even without the add button. */}
      <View style={{ width: HIT, alignItems: "flex-end" }}>
        {canAdd ? <HeaderAction testID="header-add-limit" label="制限を追加" icon="plus" onPress={() => router.push("/limit-editor")} /> : null}
      </View>
    </View>
  );
}
