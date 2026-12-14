// The two ways out of everything (see src/domain/strict.ts): 全て無効化 and 緊急解除.
import { disableAll, emergencyRelease } from "../domain/strict";
import type { AppStore } from "../state/AppStore";

/** Every template off (strict ones start their 24 hour timers), a plain lockdown ended. Nothing is deleted. */
export async function disableAllApp(store: AppStore) {
  await store.updateConfig((c) => disableAll(c, Date.now()));
}

/** Everything off at once, strict included. Three a month. */
export async function emergencyApp(store: AppStore) {
  await store.updateConfig((c) => emergencyRelease(c, Date.now()));
}
