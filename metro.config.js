const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  // Suppress watcher warnings - these options may not be recognized in this Metro version
  // but they don't affect functionality
  watchFolders: [],
  resolver: {
    // Suppress warnings about package.json "exports" field
    // React Native doesn't fully support it yet, but fallback resolution works fine
    unstable_enablePackageExports: false,
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
