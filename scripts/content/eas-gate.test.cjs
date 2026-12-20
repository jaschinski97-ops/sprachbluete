const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function laufeGate(ergebnis, { profile = 'rc-ios', patchError = null } = {}) {
  const aufruf = {};
  const patchAufruf = {};
  const processStub = { env: { EAS_BUILD_PROFILE: profile } };
  const warnungen = [];
  const fehler = [];
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'eas-gate.cjs'), 'utf8'), {
    __dirname, process: processStub, console: { error(text) { fehler.push(text); }, warn(text) { warnungen.push(text); } },
    require(name) {
      if (name === '../patch-expo-speech-recognition.cjs') return { applySpeechRecognitionPatch(options) {
        Object.assign(patchAufruf, options);
        if (patchError) throw patchError;
        return { changed: false, status: 'ok', files: [] };
      } };
      if (name === './check.cjs') return { checkContent(root, options) {
        Object.assign(aufruf, { root, options });
        return ergebnis;
      } };
      return require(name);
    },
  });
  return { aufruf, patchAufruf, exitCode: processStub.exitCode, warnungen, fehler };
}

test('EAS prüft den Projektordner und blockiert fehlerhafte Inhalte', () => {
  const { aufruf, patchAufruf, exitCode } = laufeGate({ errors: ['Fixture: fehlendes Medium'], missing: {} });
  assert.equal(patchAufruf.rootDir, path.resolve(__dirname, '../..'));
  assert.equal(patchAufruf.checkOnly, true);
  assert.equal(aufruf.root, path.resolve(__dirname, '../..'));
  assert.equal(aufruf.options.integrityOnly, true);
  assert.equal(exitCode, 1);
});

test('Fehlende Bilder oder Situationen warnen nur und blockieren den Build nicht', () => {
  const { exitCode, warnungen } = laufeGate({ errors: [], missing: { images: ['a', 'b'], situations: [], audio: [] } });
  assert.equal(exitCode, undefined);
  assert.match(warnungen.join('\n'), /images 2/);
});

test('Fehlender On-Device-Spracherkennung-Patch blockiert den EAS-Build mit klarer Meldung', () => {
  const { exitCode, fehler } = laufeGate(
    { errors: [], missing: {} },
    { patchError: new Error('Patch fehlt in ExpoSpeechRecognizer.swift') },
  );
  assert.equal(exitCode, 1);
  assert.match(fehler.join('\n'), /On-Device-Spracherkennung-Patch/);
  assert.match(fehler.join('\n'), /ExpoSpeechRecognizer\.swift/);
});

test('Patch-Prüfung läuft auch im development-Profil, Inhaltsprüfung dort nicht', () => {
  const { aufruf, patchAufruf, exitCode } = laufeGate(
    { errors: ['sollte ignoriert werden'], missing: {} },
    { profile: 'development', patchError: new Error('Patch fehlt') },
  );
  assert.equal(patchAufruf.checkOnly, true);
  assert.equal(aufruf.root, undefined);
  assert.equal(exitCode, 1);
});
