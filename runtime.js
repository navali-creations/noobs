const path = require('node:path');

function getRuntimePaths(root, platform = process.platform, arch = process.arch) {
  if (!['win32', 'linux'].includes(platform) || arch !== 'x64') {
    throw new Error(
      `noobs does not support ${platform}-${arch}. Available runtimes: win32-x64 and linux-x64 (experimental).`,
    );
  }

  // Match a path segment so names such as app.asar.unpacked stay unchanged.
  const distPath = path.resolve(root, 'dist')
    .replace(/([\\/])app\.asar(?=[\\/])/, '$1app.asar.unpacked');
  const binDir = platform === 'win32' ? 'win64' : 'linux';

  return {
    distPath,
    binPath: path.join(distPath, 'bin', binDir),
    binaryPath: path.join(distPath, `noobs-${platform}-${arch}.node`),
  };
}

function configureWindowsPath(binPath, env = process.env) {
  const key = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  const entries = (env[key] ?? '').split(';').filter(Boolean);
  const isRuntime = (entry) => entry.toLowerCase() === binPath.toLowerCase();
  env[key] = [entries.find(isRuntime) ?? binPath, ...entries.filter((entry) => !isRuntime(entry))].join(';');
}

module.exports = { getRuntimePaths, configureWindowsPath };
