// Pages of the first-launch carousel: one picture and a few words each.
import React, { useEffect, useState } from "react";
import { StyleSheet, useColorScheme, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { useArtPalette } from "../ui/art";
import { Icon, T } from "../ui/components";
import { LockIcon } from "../ui/LockIcon";
import { color, radius, space } from "../ui/theme";

/** An open lock that keeps closing and opening: "one tap locks". */
export function LoopingLock({ size = 200 }: { size?: number }) {
  const art = useArtPalette();
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setLocked((l) => !l), 1500);
    return () => clearInterval(id);
  }, []);
  return (
    <View style={[s.disc, { width: size, height: size, borderRadius: size / 2, backgroundColor: art.accent }]}>
      <LockIcon locked={locked} size={size * 0.62} ink="#FFFFFF" hole={art.accent} />
    </View>
  );
}

/** Three templates, one switched on: "only one runs at a time". */
export function TemplateTiles() {
  const items = ["moon.zzz.fill", "bubble.left.and.bubble.right.fill", "briefcase.fill"] as const;
  return (
    <View style={{ flexDirection: "row", gap: space.m }}>
      {items.map((icon, i) => (
        <View key={icon} style={[s.tile, i === 0 && s.tileOn]}>
          <Icon name={icon} size={34} tint={i === 0 ? color.accent : color.tertiaryLabel} />
          <Icon name={i === 0 ? "checkmark.circle.fill" : "circle"} size={22} tint={i === 0 ? color.accent : color.tertiaryLabel} />
        </View>
      ))}
    </View>
  );
}

/** A ring that is slowly filling around a closed lock: "until the time comes". */
export function RingLock({ size = 200 }: { size?: number }) {
  const art = useArtPalette();
  const page = useColorScheme() === "dark" ? "#000000" : "#FFFFFF";
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={art.soft} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={art.accent}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * 0.7} ${c}`}
          rotation={-90}
          origin={`${size / 2}, ${size / 2}`}
          fill="none"
        />
      </Svg>
      <LockIcon locked size={size * 0.4} ink={art.accent} hole={page} />
    </View>
  );
}

export function Page({ picture, title }: { picture: React.ReactNode; title: string }) {
  return (
    <View style={s.page}>
      <View style={{ minHeight: 220, alignItems: "center", justifyContent: "center" }}>{picture}</View>
      <T variant="title" accessibilityRole="header" style={{ fontSize: 28, lineHeight: 34, textAlign: "center" }}>
        {title}
      </T>
    </View>
  );
}

const s = StyleSheet.create({
  disc: { alignItems: "center", justifyContent: "center" },
  tile: {
    width: 92,
    height: 120,
    alignItems: "center",
    justifyContent: "space-around",
    borderRadius: radius.group,
    borderCurve: "continuous",
    backgroundColor: color.surface,
    borderWidth: 2,
    borderColor: "transparent",
  },
  tileOn: { borderColor: color.accent, backgroundColor: color.accentSoft },
  page: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.xxl, paddingHorizontal: space.screen },
});
