// Opened from usage notifications (range=today).
import { useLocalSearchParams } from "expo-router";
import React, { useState } from "react";

import { RANGE_OPTIONS, UsageReport, type StatsRange } from "../components/UsageReport";
import { Screen, Segmented } from "../ui/components";

export default function Stats() {
  const params = useLocalSearchParams<{ range?: string }>();
  const initial: StatsRange = params.range === "week" || params.range === "total" ? params.range : "today";
  const [range, setRange] = useState<StatsRange>(initial);
  return (
    <Screen>
      <Segmented options={RANGE_OPTIONS} value={range} onChange={setRange} />
      <UsageReport range={range} />
    </Screen>
  );
}
