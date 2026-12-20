'use strict';

const { withDangerousMod } = require('expo/config-plugins');

const { applySpeechRecognitionPatch } = require('./patch-expo-speech-recognition.cjs');

/**
 * Expo Config Plugin: erzwingt beim iOS-Prebuild den fail-closed On-Device-Patch
 * für `expo-speech-recognition` und bricht bei Abweichung ab.
 */
function withOnDeviceSpeech(config) {
  return withDangerousMod(config, [
    'ios',
    (modConfig) => {
      const rootDir = modConfig.modRequest?.projectRoot || process.cwd();
      applySpeechRecognitionPatch({ rootDir, checkOnly: false });
      return modConfig;
    },
  ]);
}

module.exports = withOnDeviceSpeech;
