const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'noobs-install-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'scripts'));
  fs.copyFileSync(path.join(__dirname, '../scripts/install.js'), path.join(root, 'scripts/install.js'));
  fs.copyFileSync(path.join(__dirname, '../runtime.js'), path.join(root, 'runtime.js'));
  return root;
}

const supported = ['win32', 'linux'].includes(process.platform) && process.arch === 'x64';

test('installs a prebuilt addon without node-gyp or source dependencies', { skip: !supported }, (t) => {
  const root = fixture(t);
  fs.mkdirSync(path.join(root, 'dist'));
  fs.writeFileSync(path.join(root, 'dist', `noobs-${process.platform}-${process.arch}.node`), 'prebuilt');
  const result = spawnSync(process.execPath, ['scripts/install.js'], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.existsSync(path.join(root, 'build')), false);
});

test('reports an incomplete release instead of attempting an implicit rebuild', { skip: !supported }, (t) => {
  const root = fixture(t);
  const result = spawnSync(process.execPath, ['scripts/install.js'], { cwd: root, encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Install a complete noobs release tarball/);
});
