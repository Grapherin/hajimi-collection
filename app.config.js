// Supply only owner-confirmed, non-secret identifiers at native build time.
// Expo Go and JS-only export do not require a registered store identity.
module.exports = ({ config }) => {
  const ios = process.env.MEOW_IOS_BUNDLE_ID;
  const android = process.env.MEOW_ANDROID_PACKAGE;
  if (process.env.EAS_BUILD_PROFILE === 'production' &&
      process.env.EAS_BUILD_PLATFORM === 'ios' && (!ios || /^invalid\./i.test(ios))) {
    throw new Error('Production requires the confirmed iOS Bundle ID');
  }
  if (ios && !/^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(ios)) {
    throw new Error('Invalid MEOW_IOS_BUNDLE_ID');
  }
  if (android && !/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/.test(android)) {
    throw new Error('Invalid MEOW_ANDROID_PACKAGE');
  }
  return {
    ...config,
    ios: { ...config.ios, ...(ios && { bundleIdentifier: ios }) },
    android: { ...config.android, ...(android && { package: android }) },
  };
};
