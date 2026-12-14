// Entry: onboarding first, then the ロックダウン tab.
import { Redirect } from "expo-router";
import React from "react";

import { useAppStore } from "../state/AppStore";

export default function Index() {
  const store = useAppStore();
  return <Redirect href={store.config.onboardingCompleted ? "/lockdown" : "/onboarding"} />;
}
