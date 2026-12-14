// Hours + minutes wheels (native SwiftUI, like the Timer app). `time` = a time of day, otherwise a length.
// Without the native view (Jest / web) two buttons step by 15 minutes.
import React from "react";
import { View } from "react-native";

import { NativeWheelPickerView } from "../../modules/screen-time";
import { Button } from "../ui/components";
import { space } from "../ui/theme";

export function Wheel({
  value,
  onChange,
  time,
  maxHours = 99,
  testID,
}: {
  value: number;
  onChange: (totalMinutes: number) => void;
  time?: boolean;
  maxHours?: number;
  testID?: string;
}) {
  const hours = time ? 23 : maxHours;
  if (NativeWheelPickerView) {
    return (
      <NativeWheelPickerView
        testID={testID}
        style={{ alignSelf: "stretch", height: 150 }}
        value={value}
        maxHours={hours}
        hourUnit={time ? "時" : "時間"}
        minuteUnit="分"
        onWheelChange={(e) => onChange(e.nativeEvent.value)}
      />
    );
  }
  const wrap = (m: number) => (time ? (m + 24 * 60) % (24 * 60) : Math.max(0, Math.min(hours * 60 + 59, m)));
  return (
    <View style={{ flexDirection: "row", justifyContent: "center", gap: space.l, padding: space.m }}>
      <Button kind="secondary" title="−15分" onPress={() => onChange(wrap(value - 15))} />
      <Button kind="secondary" title="+15分" onPress={() => onChange(wrap(value + 15))} />
    </View>
  );
}
