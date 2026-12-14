// Top row of both tabs: the settings gear at the top right (the tab bar names the screen).
// Pulled well up into the status-bar gap on phones with a Dynamic Island / notch (there is room beside
// the island); on phones with a plain status bar it stays below the clock and battery.
import { router } from "expo-router";
import React from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HeaderAction } from "../ui/components";
import { space } from "../ui/theme";

export function TabHeader({ trailing }: { trailing?: React.ReactNode }) {
  const lift = useSafeAreaInsets().top >= 47 ? space.xl : space.s;
  return (
    <View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: space.s, marginTop: -lift, marginBottom: -space.s }}>
      {trailing}
      <HeaderAction testID="open-settings" label="設定" icon="gearshape" iconSize={28} onPress={() => router.push("/settings")} />
    </View>
  );
}
