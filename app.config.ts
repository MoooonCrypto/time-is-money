// Expo app config — the source of truth for the generated ios/ project
// (Continuous Native Generation: ios/ is gitignored and rebuilt with
// `npx expo prebuild --clean -p ios`). Extension targets live in targets/*.
import type { ConfigContext, ExpoConfig } from "expo/config";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ids = require("./config/ids") as { bundleId(): string; appGroup(id?: string): string };

export default ({ config }: ConfigContext): ExpoConfig => {
  const bundleIdentifier = ids.bundleId();
  return {
    ...config,
    name: "Time Is Money",
    slug: "time-is-money",
    owner: "mokosau",
    scheme: "timeismoney",
    version: "1.0.0",
    platforms: ["ios"],
    orientation: "portrait",
    icon: "./assets/app-icon.png",
    userInterfaceStyle: "automatic",
    ios: {
      bundleIdentifier,
      // App Store Connect needs a higher build number for every upload of the same version.
      buildNumber: process.env.TIM_BUILD_NUMBER || "1",
      supportsTablet: false,
      // Quiet launch screen: a plain background with the clock mark, light and dark (follows the system).
      splash: {
        image: "./assets/splash-icon.png",
        resizeMode: "contain",
        backgroundColor: "#FFFFFF",
        dark: { image: "./assets/splash-icon-dark.png", backgroundColor: "#000000" },
      },
      // Development Team: set APPLE_TEAM_ID in .env.local (never commit it).
      ...(process.env.APPLE_TEAM_ID ? { appleTeamId: process.env.APPLE_TEAM_ID } : {}),
      entitlements: {
        "com.apple.developer.family-controls": true,
        "com.apple.security.application-groups": [ids.appGroup(bundleIdentifier)],
      },
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    plugins: [
      "expo-router",
      // SDK 55 defaults to iOS 15.1; the Screen Time code needs 16.4 (see the plugin).
      ["./config/with-deployment-target.js", { deploymentTarget: "16.4" }],
      // Local notifications only (posted by the DeviceActivityMonitor extension):
      // do not add the APNs entitlement.
      ["expo-notifications", { enableRemoteNotifications: false }],
      "@bacons/apple-targets",
    ],
    // Public pages (site/, docs/CLOUDFLARE_PAGES.md). Settings shows the links only when set.
    extra: {
      eas: { projectId: "e29450ad-2130-4e93-87c6-a03f23c86478" },
      privacyUrl: process.env.TIM_PRIVACY_URL ?? null,
      termsUrl: process.env.TIM_TERMS_URL ?? null,
      // RevenueCat public SDK key for iOS (appl_...). Public by design; set in .env.local / EAS env.
      revenueCatIosKey: process.env.TIM_REVENUECAT_IOS_KEY ?? null,
    },
    experiments: {
      typedRoutes: false,
    },
  };
};
