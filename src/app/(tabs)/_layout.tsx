// Three tabs: ロックダウン (lock the chosen apps now, until a time), 時間制限 (the templates) and 統計.
// The system's native tab bar (UITabBarController): it follows the device's light/dark setting by
// itself and gets the current iOS look (Liquid Glass on iOS 26, translucent blur before). The app
// never forces a theme: everything is dynamic (PlatformColor / DynamicColorIOS).
import { NativeTabs } from "expo-router/unstable-native-tabs";
import React from "react";

import { color } from "../../ui/theme";

export default function TabsLayout() {
  return (
    <NativeTabs tintColor={color.accent}>
      <NativeTabs.Trigger name="lockdown">
        <NativeTabs.Trigger.Label>ロックダウン</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "moon", selected: "moon.fill" }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="targets">
        <NativeTabs.Trigger.Label>時間制限</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "timer", selected: "timer" }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="stats">
        <NativeTabs.Trigger.Label>統計</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "chart.bar", selected: "chart.bar.fill" }} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
