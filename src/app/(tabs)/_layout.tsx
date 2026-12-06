// Two main tabs: 情報 (statistics) and 制限アプリ (the limits).
// The system's native tab bar (UITabBarController): it follows the device's light/dark setting by
// itself and gets the current iOS look (Liquid Glass on iOS 26, translucent blur before). The app
// never forces a theme: everything is dynamic (PlatformColor / DynamicColorIOS).
import { NativeTabs } from "expo-router/unstable-native-tabs";
import React from "react";

import { color } from "../../ui/theme";

export default function TabsLayout() {
  return (
    <NativeTabs tintColor={color.accent}>
      <NativeTabs.Trigger name="info">
        <NativeTabs.Trigger.Label>情報</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "chart.bar", selected: "chart.bar.fill" }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="targets">
        <NativeTabs.Trigger.Label>制限アプリ</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "lock", selected: "lock.fill" }} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
