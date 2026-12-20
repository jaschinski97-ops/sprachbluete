const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { syncWebContent } = require('./sync-web-content.cjs');

test('syncWebContent ersetzt abgeschnittene Dateien über .tmp + rename und räumt Altlasten weg (P-14)', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sprachbluete-sync-'));
  const source = path.join(root, 'src');
  const target = path.join(root, 'dst');
  fs.mkdirSync(source);
  fs.mkdirSync(target);
  try {
    fs.writeFileSync(path.join(source, 'ok.mp3'), Buffer.from('12345'));
    fs.writeFileSync(path.join(source, 'broken.mp3'), Buffer.from('abcdef'));
    fs.writeFileSync(path.join(target, 'ok.mp3'), Buffer.from('12345'));
    fs.writeFileSync(path.join(target, 'broken.mp3'), Buffer.alloc(0));
    fs.writeFileSync(path.join(target, 'stale.mp3'), Buffer.from('old'));
    fs.writeFileSync(path.join(target, 'orphan.mp3.tmp'), Buffer.from('partial'));

    const result = syncWebContent(source, target);
    assert.deepEqual(result, { copied: 1, skipped: 1, removed: 2, total: 2 });
    assert.equal(fs.readFileSync(path.join(target, 'broken.mp3'), 'utf8'), 'abcdef');
    assert.equal(fs.existsSync(path.join(target, 'stale.mp3')), false);
    assert.equal(fs.existsSync(path.join(target, 'orphan.mp3.tmp')), false);
    assert.equal(fs.existsSync(path.join(target, 'broken.mp3.tmp')), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
