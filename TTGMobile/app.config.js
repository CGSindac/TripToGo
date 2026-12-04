export default ({ config }) => {
  const key = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim();

  return {
    ...config,
    extra: { ...config.extra, androidGoogleMapsConfigured: Boolean(key) },
    plugins: key
      ? [...(config.plugins ?? []), ['react-native-maps', { androidGoogleMapsApiKey: key }]]
      : config.plugins,
  };
};
