const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const scriptPath = path.join(__dirname, 'build-tone-tool.cjs');
const outputPath = path.join(__dirname, 'tone-analysis.js');

test('scripts/tone-analysis.js stimmt mit src/lib/speaking/analysis.ts überein (--check)', () => {
  assert.doesNotThrow(() => {
    execFileSync(process.execPath, [scriptPath, '--check'], { stdio: 'pipe' });
  });
});

test('generierter Messkern ist ausführbar und stellt ToneAnalysis bereit', () => {
  const code = fs.readFileSync(outputPath, 'utf8');
  assert.match(code, /^\/\/ Generated from src\/lib\/speaking\/analysis\.ts by scripts\/build-tone-tool\.cjs\./);
  const sandbox = { globalThis: {} };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox, { filename: outputPath });
  assert.equal(typeof sandbox.ToneAnalysis?.analyzeToneContour, 'function');
  assert.equal(typeof sandbox.ToneAnalysis?.summarizeContour, 'function');
});
