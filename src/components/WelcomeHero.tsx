// Onboarding page 1: the whole concept in one glance. A coin, a yen figure that counts up
// as the 0–24h ruler fills to the first notification point (2 h × 1,500 yen).
import React, { useState } from "react";
import { View } from "react-native";

import { formatYen } from "../domain/money";
import { BrandMark, HeroRuler, useProgress } from "../ui/art";
import { T } from "../ui/components";
import { color, space } from "../ui/theme";

const DEMO_RATE = 1500;
const DEMO_HOURS = 2;

export function WelcomeHero() {
  const progress = useProgress(1600, 350);
  const [width, setWidth] = useState(0);
  const yen = Math.round(DEMO_RATE * DEMO_HOURS * progress);
  return (
    <View style={{ alignItems: "center", gap: space.xl, paddingTop: space.l }} testID="welcome-hero">
      <BrandMark size={112} />
      <View style={{ alignItems: "center", gap: space.xs }} accessible accessibilityLabel={`たとえば、時給${formatYen(DEMO_RATE)}円で${DEMO_HOURS}時間なら、${formatYen(DEMO_RATE * DEMO_HOURS)}円`}>
        <T variant="display" style={{ fontSize: 52, lineHeight: 58 }}>
          ¥{formatYen(yen)}
        </T>
        <T variant="footnote" color={color.secondaryLabel}>
          {`たとえば 1,500円/時 × ${DEMO_HOURS}時間`}
        </T>
      </View>
      <View style={{ alignSelf: "stretch" }} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
        {width > 0 ? <HeroRuler progress={(progress * DEMO_HOURS) / 24} width={width} /> : <View style={{ height: 40 }} />}
      </View>
    </View>
  );
}
