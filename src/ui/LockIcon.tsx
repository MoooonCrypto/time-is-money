// Padlock drawn with SVG. `locked` animates between an open lock (the right leg of the shackle
// lifted off the body) and a closed one. Reduce Motion: switches without animating.
import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

/** Shackle path for t = 0 (open) ... 1 (closed) in a 120x120 box. The left leg stays in the body. */
export function shacklePath(t: number): string {
  const rightLegEnd = 60 - 26 * (1 - t); // closed: inside the body; open: lifted clear of it
  return `M40 60 V38 A20 20 0 0 1 80 38 V${rightLegEnd.toFixed(2)}`;
}

/** Whole shackle rises a little while open. */
export function shackleLift(t: number): number {
  return -8 * (1 - t);
}

/** Eases a value toward 1 (locked) or 0 (open). */
function useLockProgress(locked: boolean, durationMs = 380): number {
  const [t, setT] = useState(locked ? 1 : 0);
  const current = useRef(t);
  useEffect(() => {
    const target = locked ? 1 : 0;
    let cancelled = false;
    let raf: ReturnType<typeof requestAnimationFrame> | null = null;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        current.current = target;
        return setT(target);
      }
      const from = current.current;
      const start = Date.now();
      const tick = () => {
        const k = Math.min(1, (Date.now() - start) / durationMs);
        const eased = 1 - Math.pow(1 - k, 3);
        current.current = from + (target - from) * eased;
        setT(current.current);
        if (k < 1 && !cancelled) raf = requestAnimationFrame(tick);
      };
      tick();
    });
    return () => {
      cancelled = true;
      if (raf !== null) cancelAnimationFrame(raf);
    };
  }, [locked, durationMs]);
  return t;
}

export function LockIcon({ locked, size = 96, ink, hole }: { locked: boolean; size?: number; ink: string; hole: string }) {
  const t = useLockProgress(locked);
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={shacklePath(t)} transform={`translate(0 ${shackleLift(t)})`} stroke={ink} strokeWidth={9} strokeLinecap="round" fill="none" />
      <Rect x={26} y={56} width={68} height={50} rx={13} fill={ink} />
      <Circle cx={60} cy={77} r={6.5} fill={hole} />
      <Rect x={57} y={80} width={6} height={13} rx={3} fill={hole} />
    </Svg>
  );
}
