'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { describe, it } = require('node:test');

const { MARKER, PATCH_SPECS, applySpeechRecognitionPatch } = require('./patch-expo-speech-recognition.cjs');

const REPO_ROOT = path.resolve(__dirname, '..');
const SCRIPT_PATH = path.join(REPO_ROOT, 'scripts', 'patch-expo-speech-recognition.cjs');

const SAMPLE_RECOGNIZER_SWIFT = [
  'enum RecognizerError: Error {',
  '  case nilRecognizer',
  '  case audioRouteChanged',
  '',
  '  var message: String {',
  '    switch self {',
  '    case .nilRecognizer: return "nil"',
  '    case .audioRouteChanged: return "Audio route changed and failed to restart the audio engine"',
  '    }',
  '  }',
  '}',
  '',
  'func startRecognizer() {',
  '    guard let recognizer, recognizer.isAvailable else {',
  '      errorHandler(RecognizerError.recognizerIsUnavailable)',
  '      reset(andEmitEnd: true)',
  '      return',
  '    }',
  '    let request = Self.prepareRequest(options: options, recognizer: recognizer)',
  '}',
  '',
  'func prepareRequest() {',
  '    if recognizer.supportsOnDeviceRecognition {',
  '      request.requiresOnDeviceRecognition = options.requiresOnDeviceRecognition',
  '    }',
  '}',
  '',
].join('\n');

const SAMPLE_MODULE_SWIFT = [
  'AsyncFunction("getSupportedLocales") { (options: GetSupportedLocaleOptions, promise: Promise) in',
  '      let supportedLocales = SFSpeechRecognizer.supportedLocales().map { $0.identifier }.sorted()',
  '      let installedLocales = supportedLocales',
  '',
  '      // Return as an object',
  '      promise.resolve([',
  '        "locales": supportedLocales,',
  '        // On iOS, the installed locales are the same as the supported locales',
  '        "installedLocales": installedLocales,',
  '      ])',
  '}',
  '',
  'func handleRecognitionError(_ error: Error) {',
  '      switch recognitionError {',
  '      case .audioRouteChanged:',
  '        sendEvent("error", ["error": "audio-capture", "message": recognitionError.message])',
  '      }',
  '}',
  '',
].join('\n');

function createFixtureRoot(recognizerContent = SAMPLE_RECOGNIZER_SWIFT, moduleContent = SAMPLE_MODULE_SWIFT) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sprachbluete-speech-patch-'));
  const iosDir = path.join(dir, 'node_modules', 'expo-speech-recognition', 'ios');
  fs.mkdirSync(iosDir, { recursive: true });
  fs.writeFileSync(path.join(iosDir, 'ExpoSpeechRecognizer.swift'), recognizerContent, 'utf8');
  fs.writeFileSync(path.join(iosDir, 'ExpoSpeechRecognitionModule.swift'), moduleContent, 'utf8');
  return { dir, iosDir };
}

function cleanup(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

describe('patch-expo-speech-recognition', () => {
  it('wendet den Patch sauber an und besteht danach --check', () => {
    const { dir, iosDir } = createFixtureRoot();
    try {
      const applied = applySpeechRecognitionPatch({ rootDir: dir, checkOnly: false });
      assert.equal(applied.changed, true);
      assert.equal(applied.status, 'patched');

      const recognizer = fs.readFileSync(path.join(iosDir, 'ExpoSpeechRecognizer.swift'), 'utf8');
      const moduleSwift = fs.readFileSync(path.join(iosDir, 'ExpoSpeechRecognitionModule.swift'), 'utf8');

      assert.ok(recognizer.includes(MARKER));
      assert.ok(recognizer.includes('case onDeviceRecognitionNotSupported'));
      assert.ok(recognizer.includes('if options.requiresOnDeviceRecognition && !recognizer.supportsOnDeviceRecognition'));
      assert.ok(recognizer.includes('if options.requiresOnDeviceRecognition {\n      request.requiresOnDeviceRecognition = true\n    }'));
      assert.ok(!recognizer.includes('if recognizer.supportsOnDeviceRecognition {\n      request.requiresOnDeviceRecognition = options.requiresOnDeviceRecognition\n    }'));

      assert.ok(moduleSwift.includes(MARKER));
      assert.ok(moduleSwift.includes('.filter { SFSpeechRecognizer(locale: $0)?.supportsOnDeviceRecognition == true }'));
      assert.ok(moduleSwift.includes('case .onDeviceRecognitionNotSupported:'));
      assert.ok(moduleSwift.includes('sendEvent("error", ["error": "language-not-supported", "message": recognitionError.message])'));

      const checked = applySpeechRecognitionPatch({ rootDir: dir, checkOnly: true });
      assert.equal(checked.changed, false);
      assert.equal(checked.status, 'ok');
    } finally {
      cleanup(dir);
    }
  });

  it('ist idempotent bei mehrfachem Ausführen', () => {
    const { dir, iosDir } = createFixtureRoot();
    try {
      applySpeechRecognitionPatch({ rootDir: dir, checkOnly: false });
      const afterFirstRecognizer = fs.readFileSync(path.join(iosDir, 'ExpoSpeechRecognizer.swift'), 'utf8');
      const afterFirstModule = fs.readFileSync(path.join(iosDir, 'ExpoSpeechRecognitionModule.swift'), 'utf8');

      const second = applySpeechRecognitionPatch({ rootDir: dir, checkOnly: false });
      assert.equal(second.changed, false);
      assert.equal(second.status, 'already-patched');
      assert.equal(fs.readFileSync(path.join(iosDir, 'ExpoSpeechRecognizer.swift'), 'utf8'), afterFirstRecognizer);
      assert.equal(fs.readFileSync(path.join(iosDir, 'ExpoSpeechRecognitionModule.swift'), 'utf8'), afterFirstModule);
    } finally {
      cleanup(dir);
    }
  });

  it('bricht mit --check ab, wenn der Patch noch nicht angewendet wurde', () => {
    const { dir } = createFixtureRoot();
    try {
      assert.throws(
        () => applySpeechRecognitionPatch({ rootDir: dir, checkOnly: true }),
        /Patch fehlt/
      );
      assert.throws(
        () => execFileSync(process.execPath, [SCRIPT_PATH, '--check', '--root', dir], { stdio: 'pipe' }),
        /Command failed/
      );
    } finally {
      cleanup(dir);
    }
  });

  it('schlägt fail-closed fehl, wenn Upstream-Code weder Original noch Marker enthält (auch mit --check)', () => {
    const brokenRecognizer = SAMPLE_RECOGNIZER_SWIFT.replace(
      'if recognizer.supportsOnDeviceRecognition {',
      'if recognizer.someNewUpstreamFlag {'
    );
    const { dir, iosDir } = createFixtureRoot(brokenRecognizer, SAMPLE_MODULE_SWIFT);
    try {
      const moduleBefore = fs.readFileSync(path.join(iosDir, 'ExpoSpeechRecognitionModule.swift'), 'utf8');
      assert.throws(
        () => applySpeechRecognitionPatch({ rootDir: dir, checkOnly: false }),
        /Upstream-Code passt nicht/
      );
      assert.throws(
        () => applySpeechRecognitionPatch({ rootDir: dir, checkOnly: true }),
        /Upstream-Code passt nicht/
      );
      // Atomar: Keine Teilschreibvorgänge in der zweiten Datei bei Fehler in der ersten.
      assert.equal(fs.readFileSync(path.join(iosDir, 'ExpoSpeechRecognitionModule.swift'), 'utf8'), moduleBefore);
    } finally {
      cleanup(dir);
    }
  });

  it('schlägt fail-closed fehl, wenn eine erwartete Swift-Datei fehlt', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sprachbluete-speech-missing-'));
    try {
      assert.throws(
        () => applySpeechRecognitionPatch({ rootDir: dir, checkOnly: false }),
        /Datei fehlt/
      );
      assert.throws(
        () => applySpeechRecognitionPatch({ rootDir: dir, checkOnly: true }),
        /Datei fehlt/
      );
    } finally {
      cleanup(dir);
    }
  });

  it('meldet einen Fehler bei unvollständigem Patch (nur Marker an einer Stelle)', () => {
    const partialRecognizer = SAMPLE_RECOGNIZER_SWIFT.replace(
      '  case audioRouteChanged\n',
      `  case audioRouteChanged\n  case onDeviceRecognitionNotSupported ${MARKER}\n`
    );
    const { dir } = createFixtureRoot(partialRecognizer, SAMPLE_MODULE_SWIFT);
    try {
      assert.throws(
        () => applySpeechRecognitionPatch({ rootDir: dir, checkOnly: true }),
        /Patch fehlt/
      );
      // Repariert fehlende Hunks atomar bei !checkOnly.
      const repaired = applySpeechRecognitionPatch({ rootDir: dir, checkOnly: false });
      assert.equal(repaired.changed, true);
      assert.equal(applySpeechRecognitionPatch({ rootDir: dir, checkOnly: true }).status, 'ok');
    } finally {
      cleanup(dir);
    }
  });

  it('bewahrt CRLF-Zeilenenden beim Patchen', () => {
    const { dir, iosDir } = createFixtureRoot(
      SAMPLE_RECOGNIZER_SWIFT.replace(/\n/g, '\r\n'),
      SAMPLE_MODULE_SWIFT.replace(/\n/g, '\r\n')
    );
    try {
      const result = applySpeechRecognitionPatch({ rootDir: dir, checkOnly: false });
      assert.equal(result.changed, true);
      const patched = fs.readFileSync(path.join(iosDir, 'ExpoSpeechRecognizer.swift'), 'utf8');
      assert.ok(patched.includes('\r\n'));
      assert.equal(applySpeechRecognitionPatch({ rootDir: dir, checkOnly: true }).status, 'ok');
    } finally {
      cleanup(dir);
    }
  });

  it('enthält beide erwarteten Zielpfade in PATCH_SPECS', () => {
    assert.equal(PATCH_SPECS.length, 2);
  });
});
