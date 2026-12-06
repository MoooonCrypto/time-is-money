// SVG artwork (react-native-svg). Geometry only: one accent, line art, no decoration for its own sake.
// Colors come from useArtPalette() (light/dark) because SVG paint cannot take PlatformColor reliably.
// Same motif as the Shield logo (coin + ¥ + meter ticks): targets/shield-config/ShieldConfigurationExtension.swift.
import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useColorScheme } from "react-native";
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { ACCENT } from "./theme";

export function useArtPalette() {
  const dark = useColorScheme() === "dark";
  return dark
    ? { accent: ACCENT.dark, coinHi: "#F7C27A", coinLo: "#D98A3A", onCoin: "#4A2508", ink: "#F2F2F7", faint: "#48484A", soft: "#F0A35E33" }
    : { accent: ACCENT.light, coinHi: "#F3C27A", coinLo: "#C9772A", onCoin: "#5A2E0C", ink: "#1C1C1E", faint: "#D1D1D6", soft: "#A8541A1F" };
}

/** Coin with ¥, ringed by 12 ticks (one per 2 hours: where the yen notification fires). */
export function BrandMark({ size = 112 }: { size?: number }) {
  const p = useArtPalette();
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs>
        <LinearGradient id="coin" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={p.coinHi} />
          <Stop offset="1" stopColor={p.coinLo} />
        </LinearGradient>
      </Defs>
      <G stroke={p.accent} strokeWidth={2.5} strokeLinecap="round" opacity={0.55}>
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i * 30 * Math.PI) / 180;
          const r1 = 53;
          const r2 = i % 3 === 0 ? 59 : 56.5;
          return <Line key={i} x1={60 + r1 * Math.sin(a)} y1={60 - r1 * Math.cos(a)} x2={60 + r2 * Math.sin(a)} y2={60 - r2 * Math.cos(a)} />;
        })}
      </G>
      <Circle cx={60} cy={60} r={44} fill="url(#coin)" />
      <Circle cx={60} cy={60} r={37} fill="none" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={1.5} />
      <G stroke={p.onCoin} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none">
        <Path d="M46 40 L60 62 L74 40" />
        <Path d="M60 62 V82" />
        <Path d="M49 66 H71" />
        <Path d="M49 74 H71" />
      </G>
    </Svg>
  );
}

/** Eases 0 → 1 once (skipped when Reduce Motion is on). */
export function useProgress(durationMs = 1400, delayMs = 250) {
  const [value, setValue] = useState(0);
  const raf = useRef<ReturnType<typeof requestAnimationFrame> | null>(null);
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      if (reduce) return setValue(1);
      timer = setTimeout(() => {
        const start = Date.now();
        const tick = () => {
          if (cancelled) return;
          const t = Math.min(1, (Date.now() - start) / durationMs);
          setValue(Easing.out(Easing.cubic)(t));
          if (t < 1) raf.current = requestAnimationFrame(tick);
        };
        tick();
      }, delayMs);
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    };
  }, [durationMs, delayMs]);
  return value;
}

/** 0–24h ruler, ticks every 2h, filled to `progress` (0–1 of 24h). Lights the ticks it has passed. */
export function HeroRuler({ progress, width }: { progress: number; width: number }) {
  const p = useArtPalette();
  const h = 40;
  const trackY = 20;
  return (
    <Svg width={width} height={h} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Rect x={0} y={trackY} width={width} height={8} rx={4} fill={p.soft} />
      <Rect x={0} y={trackY} width={Math.max(0, width * progress)} height={8} rx={4} fill={p.accent} />
      {Array.from({ length: 13 }, (_, i) => {
        const x = Math.min(width - 1, Math.max(1, (i / 12) * width));
        const lit = x / width <= progress + 0.001;
        return <Line key={i} x1={x} x2={x} y1={i % 3 === 0 ? 4 : 9} y2={trackY - 4} stroke={lit ? p.accent : p.faint} strokeWidth={2} strokeLinecap="round" />;
      })}
    </Svg>
  );
}

/** Line-art glyphs for the permission primes and empty states. 56×56 box. */
export function Glyph({ kind, size = 56 }: { kind: "hourglass" | "bell" | "lock"; size?: number }) {
  const p = useArtPalette();
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 56 56" fill="none" stroke={p.accent} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
        <Circle cx={28} cy={28} r={26} fill={p.soft} stroke="none" />
        {kind === "hourglass" ? (
          <>
            <Path d="M19 14 H37" />
            <Path d="M19 42 H37" />
            <Path d="M21 14 C21 24 28 25 28 28 C28 31 21 32 21 42" />
            <Path d="M35 14 C35 24 28 25 28 28 C28 31 35 32 35 42" />
            <Path d="M24.5 38.5 H31.5" />
          </>
        ) : null}
        {kind === "bell" ? (
          <>
            <Path d="M28 14 C22 14 19 19 19 25 V31 L16 36 H40 L37 31 V25 C37 19 34 14 28 14 Z" />
            <Path d="M24 40 C25 43 31 43 32 40" />
            <Circle cx={38} cy={16} r={4} fill={p.accent} stroke="none" />
          </>
        ) : null}
        {kind === "lock" ? (
          <>
            <Rect x={18} y={26} width={20} height={15} rx={4} />
            <Path d="M22 26 V22 C22 18.5 24.5 16 28 16 C31.5 16 34 18.5 34 22 V26" />
            <Circle cx={28} cy={33.5} r={1.8} fill={p.accent} stroke="none" />
          </>
        ) : null}
      </Svg>
    </View>
  );
}

/** Step indicator: past steps are short capsules, the current step is long. Replaces "1 / 4". */
export function ProgressCapsules({ count, index }: { count: number; index: number }) {
  const p = useArtPalette();
  const [widths] = useState(() => Array.from({ length: count }, (_, i) => new Animated.Value(i === index ? 22 : 7)));
  useEffect(() => {
    widths.forEach((w, i) => Animated.timing(w, { toValue: i === index ? 22 : 7, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start());
  }, [index, widths]);
  return (
    <View style={s.capsules} accessible accessibilityLabel={`ステップ ${index + 1} / ${count}`}>
      {widths.map((w, i) => (
        <Animated.View key={i} style={{ width: w, height: 7, borderRadius: 3.5, backgroundColor: i <= index ? p.accent : p.faint, opacity: i < index ? 0.45 : 1 }} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  capsules: { flexDirection: "row", alignItems: "center", gap: 5, height: 44 },
});
