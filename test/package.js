const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { getRuntimePaths } = require('../runtime');
const pkg = require('../package.json');

const filename = `${pkg.name.replace(/^@/, '').replace('/', '-')}-${pkg.version}.tgz`;
const tarball = path.resolve(process.argv[2] ?? filename);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'noobs-package-'));

try {
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ private: true }));
  execFileSync(process.execPath, [process.env.npm_execpath, 'install', tarball, '--omit=dev', '--no-audit', '--no-fund'], {
    cwd: root, stdio: 'inherit',
  });
  const installed = path.join(root, 'node_modules', ...pkg.name.split('/'));
  // Also exercise the hook when the invoking npm version requires explicit
  // approval of dependency lifecycle scripts.
  execFileSync(process.execPath, [path.join(installed, 'scripts/install.js')], { cwd: root, stdio: 'inherit' });
  const runtime = getRuntimePaths(installed);
  // Load DLLs in a child so Windows can delete the installed files afterwards.
  execFileSync(process.execPath, ['-e', `
    const assert = require('node:assert/strict');
    const noobs = require(process.argv[1]);
    assert.equal(typeof noobs.Init, 'function');
    assert.throws(() => noobs.GetSourceSettings('missing'), /Obs not initialized/);
  `, installed], { stdio: 'inherit' });
  for (const name of ['ffmpeg', 'ffprobe']) {
    const executable = path.join(runtime.binPath, `${name}${process.platform === 'win32' ? '.exe' : ''}`);
    execFileSync(executable, ['-version'], { stdio: 'pipe' });
  }
  if (process.platform === 'linux') {
    assert.ok(fs.existsSync(path.join(runtime.binPath, 'libobs-opengl.so')));
  }
  console.log('Installed tarball, loaded native addon, and executed ffmpeg/ffprobe successfully.');
} finally {
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
