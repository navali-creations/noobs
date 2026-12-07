const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { getRuntimePaths } = require('../runtime');

const root = path.resolve(__dirname, '..');
const runtime = getRuntimePaths(root);

// Published tarballs include Node-API binaries. Avoid npm's implicit node-gyp
// rebuild, which would otherwise require compilers on end users' machines.
if (!fs.existsSync(runtime.binaryPath)) {
  if (!fs.existsSync(path.join(root, 'bin', 'data'))) {
    throw new Error(`Missing prebuilt addon: ${runtime.binaryPath}. Install a complete noobs release tarball.`);
  }
  const nodeGyp = require.resolve('node-gyp/bin/node-gyp.js');
  execFileSync(process.execPath, [nodeGyp, 'rebuild'], { cwd: root, stdio: 'inherit' });
  require('../dist').createDistribution(root);
}
