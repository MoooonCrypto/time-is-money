// ロックダウン tab: the lock, then what to lock and until when.
import { Redirect } from "expo-router";
import React from "react";

import { DetoxPanel } from "../../components/DetoxPanel";
import { TabHeader } from "../../components/TabHeader";
import { useAppStore } from "../../state/AppStore";
import { Page } from "../../ui/components";

export default function Lockdown() {
  const store = useAppStore();
  if (!store.config.onboardingCompleted) return <Redirect href="/onboarding" />;
  return (
    <Page>
      <TabHeader />
      <DetoxPanel />
    </Page>
  );
}
