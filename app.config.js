const appJson = require('./app.json');
const { validateStoreEndpoint } = require('./utils/storeEndpoints');

function requireSecureUrl(name, value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error(`${name} must be a valid URL`); }
  if (parsed.protocol !== 'https:') throw new Error(`${name} must use HTTPS/WSS in production`);
  return parsed;
}

module.exports = ({ config }) => {
  const expo = appJson.expo;
  const profile = process.env.EAS_BUILD_PROFILE || '';
  const production = profile === 'production' || profile === 'testflight';
  const stagingBuild = profile === 'preview';
  const development = profile === 'development';
  const infoPlist = { ...expo.ios.infoPlist };
  delete infoPlist.NSAppTransportSecurity;
  delete infoPlist.NSCameraUsageDescription;
  delete infoPlist.NSMicrophoneUsageDescription;

  if (production) {
    validateStoreEndpoint('EXPO_PUBLIC_BACKEND_URL', process.env.EXPO_PUBLIC_BACKEND_URL);
    validateStoreEndpoint('EXPO_PUBLIC_SOCKET_URL', process.env.EXPO_PUBLIC_SOCKET_URL);
  } else if (stagingBuild) {
    if (process.env.EXPO_PUBLIC_DEPLOYMENT_ENV !== 'staging') {
      throw new Error(`${profile} builds require EXPO_PUBLIC_DEPLOYMENT_ENV=staging`);
    }
    for (const name of ['EXPO_PUBLIC_BACKEND_URL', 'EXPO_PUBLIC_SOCKET_URL']) {
      const parsed = requireSecureUrl(name, process.env[name]);
      if (!parsed.hostname.toLowerCase().split('.').some((label) => label.includes('staging'))) {
        throw new Error(`${name} must point to a staging hostname in ${profile}`);
      }
    }
  } else if (development) {
    infoPlist.NSAppTransportSecurity = { NSAllowsArbitraryLoads: true };
  }

  return {
    ...config,
    ...expo,
    plugins: expo.plugins.map((plugin) => {
      if (Array.isArray(plugin) && plugin[0] === 'expo-camera') {
        return ['expo-camera', { ...plugin[1], cameraPermission: false, microphonePermission: false }];
      }
      return plugin;
    }),
    ios: { ...expo.ios, infoPlist },
  };
};
