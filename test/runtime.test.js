const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const { configureWindowsPath, getRuntimePaths } = require('../runtime');

test('resolves platform-specific binaries outside the asar archive', () => {
  const root = path.resolve('resources', 'app.asar', 'node_modules', 'noobs');
  for (const [platform, binDir] of [['win32', 'win64'], ['linux', 'linux']]) {
    const runtime = getRuntimePaths(root, platform, 'x64');
    assert.ok(runtime.binaryPath.endsWith(`noobs-${platform}-x64.node`));
    assert.ok(runtime.binaryPath.includes(`app.asar.unpacked${path.sep}`));
    assert.equal(runtime.binPath, path.join(runtime.distPath, 'bin', binDir));
    assert.deepEqual(getRuntimePaths(root.replace('app.asar', 'app.asar.unpacked'), platform, 'x64'), runtime);
  }
});

test('rejects platforms without binaries instead of selecting the Linux runtime', () => {
  for (const [platform, arch] of [['darwin', 'arm64'], ['darwin', 'x64'], ['linux', 'arm64'], ['win32', 'ia32']]) {
    assert.throws(() => getRuntimePaths(__dirname, platform, arch), /Available runtimes: win32-x64 and linux-x64/);
  }
});

test('puts bundled DLLs first and preserves the existing Windows PATH', () => {
  const env = { Path: 'C:\\Windows;C:\\Tools' };
  configureWindowsPath('C:\\Noobs', env);
  assert.equal(env.Path, 'C:\\Noobs;C:\\Windows;C:\\Tools');
  configureWindowsPath('c:\\noobs', env);
  assert.equal(env.Path, 'C:\\Noobs;C:\\Windows;C:\\Tools');
  assert.equal(env.PATH, undefined);
  const existing = { PATH: 'C:\\OtherOBS;C:\\Noobs;C:\\Windows' };
  configureWindowsPath('c:\\noobs', existing);
  assert.equal(existing.PATH, 'C:\\Noobs;C:\\OtherOBS;C:\\Windows');
  const empty = {};
  configureWindowsPath('C:\\Noobs', empty);
  assert.equal(empty.PATH, 'C:\\Noobs');
});

test('entry point loads the selected addon and leaves Linux PATH unchanged', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
  for (const platform of ['win32', 'linux']) {
    const env = { PATH: '/usr/bin' };
    const addon = {};
    const root = path.resolve('test-package');
    const runtime = getRuntimePaths(root, platform, 'x64');
    const module = { exports: {} };
    vm.runInNewContext(source, {
      __dirname: root, module, process: { platform, env },
      require: (specifier) => {
        if (specifier === './runtime') return {
          getRuntimePaths: () => runtime,
          configureWindowsPath: (binPath) => configureWindowsPath(binPath, env),
        };
        assert.equal(specifier, runtime.binaryPath);
        return addon;
      },
    });
    assert.equal(module.exports, addon);
    assert.equal(env.PATH, platform === 'linux' ? '/usr/bin' : `${runtime.binPath};/usr/bin`);
  }
});
