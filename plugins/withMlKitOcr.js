const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withMlKitOcr(config) {
  return withAndroidManifest(config, (config) => {
    const mainApplication = config.modResults.manifest.application?.[0];
    if (!mainApplication) return config;

    const metaData = mainApplication['meta-data'] ?? [];
    const key = 'com.google.mlkit.vision.DEPENDENCIES';
    const existing = metaData.find((item) => item.$?.['android:name'] === key);

    if (existing) {
      existing.$['android:value'] = 'ocr';
    } else {
      metaData.push({
        $: {
          'android:name': key,
          'android:value': 'ocr',
        },
      });
    }

    mainApplication['meta-data'] = metaData;
    return config;
  });
};
