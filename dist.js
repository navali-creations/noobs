const fs = require('node:fs');
const path = require('node:path');
const { getRuntimePaths } = require('./runtime');

const helpers = new Set([
  'obs-ffmpeg-mux', 'obs-amf-test', 'obs-nvenc-test', 'obs-qsv-test',
  'ffmpeg', 'ffprobe',
]);

function createDistribution(root = __dirname, platform = process.platform, arch = process.arch) {
  const runtime = getRuntimePaths(root, platform, arch);
  const binDir = platform === 'win32' ? 'win64' : 'linux';
  const sourceBin = path.join(root, 'bin', 'native', binDir);
  const sourcePlugins = path.join(root, 'bin', 'obs-plugins', binDir);
  const addon = path.join(root, 'build', 'Release', 'noobs.node');

  // Validate inputs before replacing a previously built distribution.
  for (const required of [addon, sourceBin, sourcePlugins, path.join(root, 'bin', 'data')]) {
    if (!fs.existsSync(required)) {
      throw new Error(`Missing build input: ${required}`);
    }
  }

  fs.rmSync(runtime.distPath, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(runtime.binPath), { recursive: true });
  fs.copyFileSync(addon, runtime.binaryPath);

  // npm pack omits symlinks. Materialize library aliases in the distribution
  // so dlopen("libobs-opengl.so") still works after installing the tarball.
  const copyOptions = { recursive: true, dereference: true };
  fs.cpSync(sourceBin, runtime.binPath, {
    ...copyOptions,
    filter: (source) => {
      if (source === sourceBin) return true;
      const name = path.basename(source);
      return platform === 'win32'
        ? name.endsWith('.dll') || helpers.has(name.replace(/\.exe$/, ''))
        : /\.so(?:\.|$)/.test(name) || helpers.has(name);
    },
  });
  fs.cpSync(sourcePlugins, path.join(runtime.distPath, 'obs-plugins', binDir), {
    ...copyOptions,
    filter: (source) => !source.endsWith('.pdb'),
  });
  fs.cpSync(path.join(root, 'bin', 'data'), path.join(runtime.distPath, 'data'), copyOptions);
  return runtime;
}

if (require.main === module) {
  console.log(`Created ${createDistribution().distPath}`);
}

module.exports = { createDistribution };
