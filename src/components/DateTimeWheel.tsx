// Date + time wheels (native UIDatePicker, like the Alarm app). Value and range are epoch milliseconds.
// Without the native view (Jest / web) two buttons step by 15 minutes.
import React from "react";
import { View } from "react-native";

import { NativeDateTimePickerView } from "../../modules/screen-time";
import { Button } from "../ui/components";
import { space } from "../ui/theme";

export function DateTimeWheel({
  value,
  min,
  max,
  onChange,
  testID,
}: {
  value: Date;
  min: Date;
  max: Date;
  onChange: (date: Date) => void;
  testID?: string;
}) {
  if (NativeDateTimePickerView) {
    return (
      <NativeDateTimePickerView
        testID={testID}
        style={{ alignSelf: "stretch", height: 170 }}
        minimumDate={min.getTime()}
        maximumDate={max.getTime()}
        value={value.getTime()}
        onDatePicked={(e) => onChange(new Date(e.nativeEvent.value))}
      />
    );
  }
  const step = (minutes: number) => onChange(new Date(Math.min(max.getTime(), Math.max(min.getTime(), value.getTime() + minutes * 60_000))));
  return (
    <View style={{ flexDirection: "row", justifyContent: "center", gap: space.l, padding: space.m }}>
      <Button kind="secondary" title="−15分" onPress={() => step(-15)} />
      <Button kind="secondary" title="+15分" onPress={() => step(15)} />
    </View>
  );
}
