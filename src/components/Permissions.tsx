// Permission blocks: symbol, name, state and the button (no prose).
import React from "react";
import { Linking, View } from "react-native";

import { notificationAction, screenTimeAction } from "../domain/permissions";
import { useAppStore } from "../state/AppStore";
import { Glyph } from "../ui/art";
import { Button, StateLabel, T } from "../ui/components";
import { space } from "../ui/theme";

export function PermissionBlock({ kind }: { kind: "screenTime" | "notifications" }) {
  const store = useAppStore();
  const isST = kind === "screenTime";
  const action = isST
    ? screenTimeAction(store.screenTimeStatus, store.screenTimeRequestedThisSession)
    : notificationAction(store.notificationStatus);
  const status = isST ? store.screenTimeStatus : store.notificationStatus;
  const granted = status === "approved" || status === "granted" || status === "provisional";

  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.m }}>
        <Glyph kind={isST ? "hourglass" : "bell"} size={44} />
        <T variant="headline" style={{ flex: 1 }}>
          {isST ? "スクリーンタイム" : "通知"}
        </T>
        {granted ? (
          <StateLabel tone="ok" icon="checkmark" label="許可済み" />
        ) : status === "checking" ? (
          <StateLabel tone="quiet" label="確認中" />
        ) : status === "denied" ? (
          <StateLabel tone="quiet" label="オフ" />
        ) : null}
      </View>
      {action.kind === "request" ? (
        <Button
          testID={isST ? "permission-screentime" : "permission-notifications"}
          kind={isST ? "primary" : "secondary"}
          title={isST ? "スクリーンタイムを許可" : "通知を許可"}
          onPress={() => void (isST ? store.requestScreenTime() : store.requestNotifications())}
        />
      ) : action.kind === "openSettings" ? (
        <>
          <Button kind="secondary" title="設定アプリを開く" onPress={() => void Linking.openSettings()} />
        </>
      ) : null}
    </View>
  );
}
