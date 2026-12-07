const { configureWindowsPath, getRuntimePaths } = require('./runtime');

const runtime = getRuntimePaths(__dirname);

if (process.platform === 'win32') {
  configureWindowsPath(runtime.binPath);
}

module.exports = require(runtime.binaryPath);
