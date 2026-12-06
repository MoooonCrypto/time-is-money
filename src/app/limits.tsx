// Legacy route: the limits list is now the 制限アプリ tab.
import { Redirect } from "expo-router";
import React from "react";

export default function LimitsRedirect() {
  return <Redirect href="/targets" />;
}
