'use strict';

const fs = require('node:fs');
const path = require('node:path');

const MARKER = '// sprachbluete:on-device-only';

const PATCH_SPECS = [
  {
    relativePath: path.join('node_modules', 'expo-speech-recognition', 'ios', 'ExpoSpeechRecognizer.swift'),
    hunks: [
      {
        name: 'RecognizerError.onDeviceRecognitionNotSupported',
        original: '  case audioRouteChanged\n',
        patched: `  case audioRouteChanged\n  case onDeviceRecognitionNotSupported ${MARKER}\n`,
      },
      {
        name: 'RecognizerError.message',
        original: '    case .audioRouteChanged: return "Audio route changed and failed to restart the audio engine"\n',
        patched: `    case .audioRouteChanged: return "Audio route changed and failed to restart the audio engine"\n    case .onDeviceRecognitionNotSupported: return "On-device speech recognition is not supported for this locale" ${MARKER}\n`,
      },
      {
        name: 'startRecognizer.guardOnDevice',
        original: [
          '    guard let recognizer, recognizer.isAvailable else {',
          '      errorHandler(RecognizerError.recognizerIsUnavailable)',
          '      reset(andEmitEnd: true)',
          '      return',
          '    }',
          '',
        ].join('\n'),
        patched: [
          '    guard let recognizer, recognizer.isAvailable else {',
          '      errorHandler(RecognizerError.recognizerIsUnavailable)',
          '      reset(andEmitEnd: true)',
          '      return',
          '    }',
          '',
          `    ${MARKER}`,
          '    if options.requiresOnDeviceRecognition && !recognizer.supportsOnDeviceRecognition {',
          '      errorHandler(RecognizerError.onDeviceRecognitionNotSupported)',
          '      reset(andEmitEnd: true)',
          '      return',
          '    }',
          '',
        ].join('\n'),
      },
      {
        name: 'prepareRequest.requiresOnDeviceRecognition',
        original: [
          '    if recognizer.supportsOnDeviceRecognition {',
          '      request.requiresOnDeviceRecognition = options.requiresOnDeviceRecognition',
          '    }',
          '',
        ].join('\n'),
        patched: [
          `    ${MARKER}`,
          '    if options.requiresOnDeviceRecognition {',
          '      request.requiresOnDeviceRecognition = true',
          '    }',
          '',
        ].join('\n'),
      },
    ],
  },
  {
    relativePath: path.join('node_modules', 'expo-speech-recognition', 'ios', 'ExpoSpeechRecognitionModule.swift'),
    hunks: [
      {
        name: 'getSupportedLocales.installedLocales',
        original: [
          '      let supportedLocales = SFSpeechRecognizer.supportedLocales().map { $0.identifier }.sorted()',
          '      let installedLocales = supportedLocales',
          '',
          '      // Return as an object',
          '      promise.resolve([',
          '        "locales": supportedLocales,',
          '        // On iOS, the installed locales are the same as the supported locales',
          '        "installedLocales": installedLocales,',
          '      ])',
          '',
        ].join('\n'),
        patched: [
          '      let supportedLocales = SFSpeechRecognizer.supportedLocales().map { $0.identifier }.sorted()',
          `      ${MARKER}`,
          '      let installedLocales = SFSpeechRecognizer.supportedLocales()',
          '        .filter { SFSpeechRecognizer(locale: $0)?.supportsOnDeviceRecognition == true }',
          '        .map { $0.identifier }',
          '        .sorted()',
          '',
          '      // Return as an object',
          '      promise.resolve([',
          '        "locales": supportedLocales,',
          '        // Patched: only locales that actually support on-device recognition.',
          '        "installedLocales": installedLocales,',
          '      ])',
          '',
        ].join('\n'),
      },
      {
        name: 'handleRecognitionError.onDeviceRecognitionNotSupported',
        original: [
          '      case .audioRouteChanged:',
          '        sendEvent("error", ["error": "audio-capture", "message": recognitionError.message])',
          '',
        ].join('\n'),
        patched: [
          '      case .audioRouteChanged:',
          '        sendEvent("error", ["error": "audio-capture", "message": recognitionError.message])',
          `      case .onDeviceRecognitionNotSupported: ${MARKER}`,
          '        sendEvent("error", ["error": "language-not-supported", "message": recognitionError.message])',
          '',
        ].join('\n'),
      },
    ],
  },
];

function countOccurrences(haystack, needle) {
  let count = 0;
  let offset = 0;
  while (true) {
    const index = haystack.indexOf(needle, offset);
    if (index === -1) return count;
    count += 1;
    offset = index + needle.length;
  }
}

/**
 * Wendet den On-Device-Only-Patch für `expo-speech-recognition` (iOS) an oder prüft ihn.
 * Fail-closed: wirft einen klaren Fehler bei fehlenden Dateien, unvollständigem Patch
 * oder unerwartetem Upstream-Code.
 */
function applySpeechRecognitionPatch({ rootDir = process.cwd(), checkOnly = false } = {}) {
  const pendingWrites = [];
  const touchedFiles = [];
  const checkedFiles = [];
  const missingHunks = [];

  for (const spec of PATCH_SPECS) {
    const absolutePath = path.join(rootDir, spec.relativePath);
    if (!fs.existsSync(absolutePath)) {
      throw new Error(`expo-speech-recognition Patch fehlgeschlagen: Datei fehlt (${spec.relativePath}).`);
    }

    const raw = fs.readFileSync(absolutePath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    let normalized = raw.replace(/\r\n/g, '\n');
    let fileChanged = false;

    for (const hunk of spec.hunks) {
      const patchedCount = countOccurrences(normalized, hunk.patched);
      const originalCount = countOccurrences(normalized, hunk.original);

      if (patchedCount === 1) {
        continue;
      }

      if (patchedCount > 1) {
        throw new Error(
          `expo-speech-recognition Patch fehlgeschlagen: Marker-Block mehrfach gefunden (${spec.relativePath} :: ${hunk.name}).`
        );
      }

      if (originalCount !== 1) {
        throw new Error(
          `expo-speech-recognition Patch fehlgeschlagen: Upstream-Code passt nicht (${spec.relativePath} :: ${hunk.name}, Treffer=${originalCount}).`
        );
      }

      if (checkOnly) {
        missingHunks.push(`${spec.relativePath} :: ${hunk.name}`);
        continue;
      }

      normalized = normalized.replace(hunk.original, hunk.patched);
      fileChanged = true;
    }

    checkedFiles.push(spec.relativePath);
    if (fileChanged) {
      pendingWrites.push({
        absolutePath,
        content: eol === '\r\n' ? normalized.replace(/\n/g, '\r\n') : normalized,
      });
      touchedFiles.push(spec.relativePath);
    }
  }

  if (missingHunks.length > 0) {
    throw new Error(
      `expo-speech-recognition Patch fehlt (${missingHunks.join(', ')}). Bitte node scripts/patch-expo-speech-recognition.cjs ausführen.`
    );
  }

  for (const item of pendingWrites) {
    fs.writeFileSync(item.absolutePath, item.content, 'utf8');
  }

  return {
    changed: touchedFiles.length > 0,
    status: checkOnly ? 'ok' : touchedFiles.length > 0 ? 'patched' : 'already-patched',
    files: touchedFiles.length > 0 ? touchedFiles : checkedFiles,
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const checkOnly = args.includes('--check');
  const rootIndex = args.indexOf('--root');
  const rootDir = rootIndex !== -1 && args[rootIndex + 1] ? path.resolve(args[rootIndex + 1]) : process.cwd();

  try {
    const result = applySpeechRecognitionPatch({ rootDir, checkOnly });
    if (checkOnly) {
      console.log(`expo-speech-recognition on-device patch OK (${result.files.length} Dateien).`);
    } else if (result.changed) {
      console.log(`expo-speech-recognition on-device patch angewendet (${result.files.join(', ')}).`);
    } else {
      console.log('expo-speech-recognition on-device patch bereits aktiv.');
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

module.exports = {
  MARKER,
  PATCH_SPECS,
  applySpeechRecognitionPatch,
};
