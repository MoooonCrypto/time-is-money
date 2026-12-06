import { ActionSheetIOS, Alert, Platform } from "react-native";

import { resetAllRules } from "../domain/rules";
import type { AppStore } from "../state/AppStore";
import { haptic } from "../ui/components";

/**
 * Irregular case: delete every limit at once. Locks are released immediately and the settings are
 * removed (nothing is kept disabled). Destructive confirmation as an action sheet (HIG).
 */
export function confirmResetAll(store: AppStore) {
  const message =
    "設定した制限をすべて削除し、かかっているロックもすぐに解除します。元には戻せません。利用時間の集計と通知は続きます。";
  const run = () => {
    haptic.warning();
    void store.updateConfig((c) => resetAllRules(c, new Date()));
  };
  if (Platform.OS === "ios") {
    ActionSheetIOS.showActionSheetWithOptions(
      { title: "全制限を削除しますか？", message, options: ["全制限を削除", "キャンセル"], destructiveButtonIndex: 0, cancelButtonIndex: 1 },
      (i) => i === 0 && run(),
    );
  } else {
    Alert.alert("全制限を削除しますか？", message, [
      { text: "キャンセル", style: "cancel" },
      { text: "削除", style: "destructive", onPress: run },
    ]);
  }
}
