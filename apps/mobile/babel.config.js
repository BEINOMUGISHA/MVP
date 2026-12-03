module.exports = function (api) {
  api.cache(true);

  return {
    presets: [
      // `jsxImportSource: nativewind` makes every component use NativeWind's
      // `className` prop instead of React Native's `style`.
      ['babel-preset-expo', { jsxImportSource: 'nativewind' }],
      'nativewind/babel',
    ],
    plugins: [
      // Reanimated 4 ships its Babel plugin in `react-native-worklets`.
      // It must stay last in the plugin list.
      'react-native-worklets/plugin',
    ],
  };
};
