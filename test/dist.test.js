const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { createDistribution } = require('../dist');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'noobs-dist-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (name, value = name) => {
    const target = path.join(root, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, value);
    return target;
  };
  write('build/Release/noobs.node', 'addon');
  write('bin/data/effects/default.effect');
  for (const platform of ['linux', 'win64']) {
    write(`bin/obs-plugins/${platform}/plugin.${platform === 'linux' ? 'so' : 'dll'}`);
    write(`bin/obs-plugins/${platform}/plugin.pdb`);
    write(`bin/native/${platform}/ffmpeg${platform === 'linux' ? '' : '.exe'}`);
  }
  return { root, write };
}

test('packages only the selected runtime, its plugins and required helpers', (t) => {
  const { root, write } = fixture(t);
  write('bin/native/win64/obs.dll');
  write('bin/native/win64/obs.pdb');
  write('bin/native/win64/obs64.exe');
  const runtime = createDistribution(root, 'win32', 'x64');
  assert.equal(fs.readFileSync(runtime.binaryPath, 'utf8'), 'addon');
  assert.deepEqual(fs.readdirSync(runtime.binPath).sort(), ['ffmpeg.exe', 'obs.dll']);
  assert.equal(fs.existsSync(path.join(runtime.distPath, 'bin/linux')), false);
  assert.deepEqual(fs.readdirSync(path.join(runtime.distPath, 'obs-plugins/win64')), ['plugin.dll']);
  assert.ok(fs.existsSync(path.join(runtime.distPath, 'data/effects/default.effect')));
});

test('keeps the previous distribution when build inputs are missing', (t) => {
  const { root, write } = fixture(t);
  write('dist/existing.node', 'previous build');
  fs.unlinkSync(path.join(root, 'build/Release/noobs.node'));
  assert.throws(() => createDistribution(root, 'linux', 'x64'), /Missing build input/);
  assert.equal(fs.readFileSync(path.join(root, 'dist/existing.node'), 'utf8'), 'previous build');
});

test('materializes Linux library symlinks and preserves helper execute permissions', { skip: process.platform === 'win32' }, (t) => {
  const { root, write } = fixture(t);
  write('bin/native/linux/libobs.so.30', 'library');
  fs.symlinkSync('libobs.so.30', path.join(root, 'bin/native/linux/libobs.so'));
  fs.chmodSync(path.join(root, 'bin/native/linux/ffmpeg'), 0o755);
  write('bin/native/linux/obs', 'unneeded GUI');
  const runtime = createDistribution(root, 'linux', 'x64');
  const alias = path.join(runtime.binPath, 'libobs.so');
  assert.equal(fs.lstatSync(alias).isSymbolicLink(), false);
  assert.equal(fs.readFileSync(alias, 'utf8'), 'library');
  assert.ok(fs.statSync(path.join(runtime.binPath, 'ffmpeg')).mode & 0o111);
  assert.equal(fs.existsSync(path.join(runtime.binPath, 'obs')), false);
  assert.equal(fs.existsSync(path.join(runtime.distPath, 'bin/win64')), false);
});
