/**
 * Optional webpack override for Expo web builds.
 * Expo 50+ typically uses Metro for web. To customize webpack instead, install
 * @expo/webpack-config and replace this with:
 *
 *   const createExpoWebpackConfigAsync = require('@expo/webpack-config');
 *   module.exports = async (env, argv) => {
 *     const config = await createExpoWebpackConfigAsync(env, argv);
 *     return config;
 *   };
 */
module.exports = async function () {
  return {};
};
