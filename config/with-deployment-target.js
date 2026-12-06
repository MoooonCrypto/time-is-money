// Raises the iOS deployment target of the app target and the Pods.
// Expo SDK 55's template defaults to iOS 15.1, but the shared Screen Time code
// (targets/_shared, ManagedSettingsStore.Name etc.) needs iOS 16+, and README
// documents 16.4 as the minimum. (SDK 58 defaulted to 16.4.) No extra package needed.
const { withPodfileProperties, withXcodeProject } = require("expo/config-plugins");

module.exports = function withDeploymentTarget(config, { deploymentTarget }) {
  config = withPodfileProperties(config, (c) => {
    c.modResults["ios.deploymentTarget"] = deploymentTarget;
    return c;
  });
  return withXcodeProject(config, (c) => {
    const configs = c.modResults.pbxXCBuildConfigurationSection();
    for (const key of Object.keys(configs)) {
      const settings = configs[key] && configs[key].buildSettings;
      if (settings && settings.IPHONEOS_DEPLOYMENT_TARGET) settings.IPHONEOS_DEPLOYMENT_TARGET = deploymentTarget;
    }
    return c;
  });
};
