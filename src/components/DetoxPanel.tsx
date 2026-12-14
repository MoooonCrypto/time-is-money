// Digital detox: one big lock button; below it the apps and the period. Pressing the lock asks once
// (apps + length), then the lock closes and a countdown ring takes over. A running detox has no
// end button: the only way out is the full reset in the settings.
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, useColorScheme, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import type { DetoxMode } from "../domain/config";
import {
  appsSummaryText,
  clampDetoxEnd,
  defaultTimerMinutes,
  defaultUntilEnd,
  formatEnd,
  formatEndLong,
  formatSpan,
  formatRemaining,
  isDetoxActive,
  isValidDetoxEnd,
  maxDetoxEnd,
  minDetoxEnd,
  progress,
  remainingMs,
  setDetoxSelection,
  startDetox,
} from "../domain/detox";
import { screenTime } from "../native/screenTime";
import { useAppStore } from "../state/AppStore";
import { usePro } from "../state/Pro";
import { useArtPalette } from "../ui/art";
import { haptic, Icon, Segmented, T } from "../ui/components";
import { LockIcon } from "../ui/LockIcon";
import { color, radius, space } from "../ui/theme";
import { DateTimeWheel } from "./DateTimeWheel";
import { PermissionGate, useNeedsPermission } from "./PermissionGate";
import { SelectionLabel } from "./SelectionLabel";
import { Wheel } from "./Wheel";

const BUTTON = 168;
const RING = 248;
const RING_STROKE = 10;

/** Current time, refreshed every `intervalMs`. */
function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Lock-button colors as plain hex (SVG cannot take PlatformColor): white on copper / dark on light copper. */
function useLockColors() {
  const dark = useColorScheme() === "dark";
  return dark ? { ink: "#1C1004", background: "#000000" } : { ink: "#FFFFFF", background: "#FFFFFF" };
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** How long the closed lock is shown before the panel switches to the countdown. */
const LOCK_SHOWN_MS = 600;

/** "A、B、Cほか2件": every name iOS gives us (while they fit), then how many more. */
function appsText(selectionId: string): string {
  const sum = screenTime.getSelectionSummary(selectionId);
  if (!sum) return "選択したアプリ";
  return appsSummaryText(sum.names ?? [], sum.applicationCount + sum.categoryCount + sum.webDomainCount);
}

/** The one question before locking: until when, which apps. */
function confirmLock(selectionId: string, end: Date, strict: boolean, onConfirm: () => void) {
  Alert.alert(
    "ロックダウン",
    `${formatEndLong(end)}まで、${appsText(selectionId)}が利用できなくなります。${strict ? "\n厳格モード：終了まで解除できません。（緊急解除のみ）" : ""}\nよろしいですか？`,
    [
      { text: "キャンセル", style: "cancel" },
      { text: "ロックする", onPress: onConfirm },
    ],
  );
}

export function DetoxPanel() {
  const store = useAppStore();
  const detox = store.config.detox;
  const running = isDetoxActive(detox, new Date());
  const now = useNow(running ? 1000 : 30_000);
  // The way (timer / 日時) and the value used last time are the defaults.
  const [mode, setMode] = useState<DetoxMode>(detox.lastMode);
  const [minutes, setMinutes] = useState(() => defaultTimerMinutes(detox));
  const [until, setUntil] = useState(() => defaultUntilEnd(detox, new Date()));
  const [locking, setLocking] = useState(false);
  const pro = usePro();
  const [strict, setStrict] = useState(false);
  const approved = store.screenTimeStatus === "approved";
  const needsPermission = useNeedsPermission();
  const lock = useLockColors();
  const art = useArtPalette();

  // The wheel's earliest time moves with the clock (to the minute); a stale pick is lifted to it.
  const min = new Date(Math.ceil(minDetoxEnd(now).getTime() / 60_000) * 60_000);
  const max = maxDetoxEnd(now);
  const idleEnd = mode === "timer" ? new Date(now.getTime() + minutes * 60_000) : clampDetoxEnd(until, now);
  const lengthOk = isValidDetoxEnd(idleEnd, now);

  const pickApps = async () => {
    if (!approved) return router.push("/permissions");
    try {
      const res = await screenTime.pickApps(detox.selectionId, null, "ロックするアプリ");
      if (res) await store.updateConfig((c) => setDetoxSelection(c, res.selectionId));
    } catch {
      router.push("/permissions");
    }
  };

  const lockNow = async () => {
    // A timer counts from the moment of confirming; a 日時 end is the picked time.
    const at = new Date();
    const end = mode === "timer" ? new Date(at.getTime() + minutes * 60_000) : clampDetoxEnd(until, at);
    if (!isValidDetoxEnd(end, at)) return;
    // The lock closes the moment it is confirmed; the countdown follows once the lock is shown.
    setLocking(true);
    haptic.success();
    try {
      await sleep(LOCK_SHOWN_MS);
      await store.updateConfig((c) => startDetox(c, end, at, mode, strict && pro.isPro));
    } finally {
      setLocking(false);
    }
  };

  const start = () => {
    if (locking) return;
    if (!approved) return router.push("/permissions");
    if (!detox.selectionId) return void pickApps();
    if (!lengthOk) return haptic.warning();
    const at = new Date();
    const end = mode === "timer" ? new Date(at.getTime() + minutes * 60_000) : clampDetoxEnd(until, at);
    confirmLock(detox.selectionId, end, strict && pro.isPro, () => void lockNow());
  };

  if (running) {
    return (
      <View style={s.panel}>
        <Ring detox={detox} now={now} accent={art.accent} soft={art.soft} hole={lock.background} />
        <AppsPill selectionId={detox.selectionId} />
        {detox.strict ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs }} accessible accessibilityLabel="厳格モード">
            <Icon name="lock.fill" size={14} tint={color.accent} weight="semibold" />
            <T variant="footnote" color={color.accent} weight="600">
              厳格
            </T>
          </View>
        ) : null}
      </View>
    );
  }

  if (needsPermission) return <PermissionGate kind="lock" />;

  return (
    <View style={s.panel}>
      <Pressable
        testID="detox-start"
        accessibilityRole="button"
        accessibilityLabel="ロックダウンを開始"
        onPress={start}
        style={({ pressed }) => [s.start, !lengthOk && { opacity: 0.4 }, pressed && !locking && { opacity: 0.85, transform: [{ scale: 0.97 }] }]}
      >
        <LockIcon locked={locking} size={104} ink={lock.ink} hole={art.accent} />
      </Pressable>
      <View style={{ alignSelf: "stretch" }}>
        <Segmented
          testID="detox-mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "timer", label: "タイマー" },
            { value: "until", label: "日時" },
          ]}
        />
      </View>
      {/* What to lock, then until when (like the Timer / Alarm apps). Both start from last time. */}
      <View style={s.group}>
        <AppsPill selectionId={detox.selectionId} onPress={() => void pickApps()} />
        <View style={s.hairline} />
        {mode === "timer" ? (
          <Wheel testID="detox-wheel" value={minutes} onChange={setMinutes} />
        ) : (
          <DateTimeWheel testID="detox-datetime" value={idleEnd} min={min} max={max} onChange={setUntil} />
        )}
        <View style={s.hairline} />
        <View style={s.strictRow}>
          <Icon name="lock.fill" size={18} tint={color.accent} />
          <T variant="body" style={{ flex: 1 }}>
            厳格モード
          </T>
          {pro.isPro ? null : <Icon name="lock.shield.fill" size={16} tint={color.tertiaryLabel} />}
          <Switch
            trackColor={{ true: color.accent }}
            testID="detox-strict"
            accessibilityLabel="厳格モード"
            value={strict && pro.isPro}
            onValueChange={(on) => {
              if (on && !pro.isPro) return router.push("/paywall");
              haptic.selection();
              setStrict(on);
            }}
          />
        </View>
        <View style={s.hairline} />
        <View
          style={s.endRow}
          accessible
          accessibilityLabel={mode === "timer" ? `${formatEnd(idleEnd, now)}まで` : formatSpan(idleEnd.getTime() - now.getTime())}
        >
          <Icon name={mode === "timer" ? "clock" : "hourglass"} size={20} tint={color.secondaryLabel} />
          <T variant="figure" color={lengthOk ? color.label : color.tertiaryLabel}>
            {mode === "timer" ? formatEnd(idleEnd, now) : formatSpan(idleEnd.getTime() - now.getTime())}
          </T>
        </View>
      </View>
    </View>
  );
}

/** Countdown ring: the arc shrinks as the end approaches. */
function Ring({ detox, now, accent, soft, hole }: { detox: ReturnType<typeof useAppStore>["config"]["detox"]; now: Date; accent: string; soft: string; hole: string }) {
  const r = (RING - RING_STROKE) / 2;
  const c = 2 * Math.PI * r;
  const left = 1 - progress(detox, now);
  const end = new Date(detox.endsAt ?? now.getTime());
  return (
    <View
      style={{ width: RING, height: RING, alignItems: "center", justifyContent: "center" }}
      accessible
      accessibilityLabel={`残り ${formatRemaining(remainingMs(detox, now))}、${formatEnd(end, now)}まで`}
    >
      <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
        <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={soft} strokeWidth={RING_STROKE} fill="none" />
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={r}
          stroke={accent}
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
          strokeDasharray={`${c * left} ${c}`}
          rotation={-90}
          origin={`${RING / 2}, ${RING / 2}`}
          fill="none"
        />
      </Svg>
      <View style={{ alignItems: "center", gap: space.xs }}>
        <LockIcon locked size={34} ink={accent} hole={hole} />
        <T variant="display" style={{ fontSize: 40, lineHeight: 46 }} adjustsFontSizeToFit numberOfLines={1}>
          {formatRemaining(remainingMs(detox, now))}
        </T>
        <T variant="figure" color={color.secondaryLabel}>
          {formatEnd(end, now)}
        </T>
      </View>
    </View>
  );
}

/** The apps to lock, as their icons. Tappable (to change them) only while no detox runs. */
function AppsPill({ selectionId, onPress }: { selectionId: string | null; onPress?: () => void }) {
  return (
    <Pressable
      testID="detox-apps"
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel="デトックスするアプリ"
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [s.apps, !onPress && s.appsAlone, pressed && { backgroundColor: color.fill }]}
    >
      <Icon name="square.grid.2x2" size={20} tint={color.secondaryLabel} />
      <View style={{ flex: 1, minHeight: 30, justifyContent: "center" }}>
        {selectionId ? (
          <SelectionLabel selectionId={selectionId} maxIcons={6} />
        ) : (
          <T variant="body" color={color.accent}>
            アプリを選ぶ
          </T>
        )}
      </View>
      {onPress && selectionId ? <Icon name="chevron.right" size={13} tint={color.tertiaryLabel} weight="semibold" /> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  panel: { alignItems: "center", gap: space.xl, paddingVertical: space.l },
  start: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: BUTTON / 2,
    backgroundColor: color.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  apps: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: space.m,
    minHeight: 52,
    paddingHorizontal: space.l,
  },
  appsAlone: { borderRadius: radius.group, borderCurve: "continuous", backgroundColor: color.surface },
  group: { alignSelf: "stretch", borderRadius: radius.group, borderCurve: "continuous", backgroundColor: color.surface, overflow: "hidden" },
  hairline: { height: StyleSheet.hairlineWidth, backgroundColor: color.separator, marginLeft: space.l },
  strictRow: { flexDirection: "row", alignItems: "center", gap: space.m, minHeight: 52, paddingHorizontal: space.l },
  endRow: { flexDirection: "row", alignItems: "center", gap: space.m, minHeight: 52, paddingHorizontal: space.l },
});
