// Shown in place of a tab's controls while Screen Time is not allowed: a dimmed picture and one button.
// No prose; the muted lock says "not usable", the button is the way out.
import { router } from "expo-router";
import React from "react";
import { View } from "react-native";

import { screenTimeAction } from "../domain/permissions";
import { useAppStore } from "../state/AppStore";
import { Glyph } from "../ui/art";
import { Button } from "../ui/components";
import { space } from "../ui/theme";

/** true when the tab's controls must not be used yet (not "checking": that is a short unknown, not a refusal). */
export function useNeedsPermission(): boolean {
  const status = useAppStore().screenTimeStatus;
  return status !== "approved" && status !== "checking";
}

export function PermissionGate({ kind }: { kind: "lock" | "hourglass" }) {
  const store = useAppStore();
  const action = screenTimeAction(store.screenTimeStatus, store.screenTimeRequestedThisSession);
  const unavailable = store.screenTimeStatus === "unavailable";
  return (
    <View style={{ alignItems: "center", gap: space.xl, paddingTop: space.xxl * 2, paddingBottom: space.xxl }} testID="permission-gate">
      <View style={{ opacity: 0.45 }}>
        <Glyph kind={kind} size={132} />
      </View>
      {unavailable ? null : (
        <Button
          testID="gate-allow"
          title="許可する"
          onPress={() => (action.kind === "request" ? void store.requestScreenTime() : router.push("/permissions"))}
        />
      )}
    </View>
  );
}
