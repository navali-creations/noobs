// Requires a fresh dbus-run-session and Xvfb. The service denies synthetic
// requests; no desktop picker, user window, or microphone is accessed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const noobs = require('../index');

async function main() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'noobs-portal-state-'));
  const response = path.join(root, 'response');
  fs.writeFileSync(response, '1');
  const server = spawn('python3', [path.join(__dirname, 'portal-response-service.py'), response],
    { stdio: ['ignore', 'pipe', 'inherit'] });
  let initialized = false;
  try {
    const [ready] = await Promise.race([once(server.stdout, 'data'), delay(5000).then(() => { throw new Error('D-Bus test service did not start'); })]);
    assert.match(ready.toString(), /ready/);
    server.stdout.on('data', chunk => console.log(chunk.toString().trim()));
    noobs.Init(path.join(__dirname, '../dist'), root, () => {});
    initialized = true;
    assert.throws(() => noobs.GetSourceCaptureState(42), /source name/);
    assert.equal(noobs.GetSourceCaptureState('missing'), 'missing');
    const unavailable = noobs.CreateSource('Unavailable source', 'noobs-missing-source-type', {});
    assert.equal(noobs.GetSourceCaptureState(unavailable), 'missing');
    noobs.DeleteSource(unavailable);
    for (const [code, expected] of [[1, 'cancelled'], [2, 'failed']]) {
      fs.writeFileSync(response, String(code));
      const source = noobs.CreateSource('Synthetic portal request', 'pipewire-screen-capture-source', {});
      noobs.AddSourceToScene(source);
      const deadline = Date.now() + 5000;
      while (noobs.GetSourceCaptureState(source) === 'pending' && Date.now() < deadline) await delay(25);
      if (noobs.GetSourceCaptureState(source) !== expected) {
        for (const file of fs.readdirSync(root).filter(file => file.endsWith('.log') || file.endsWith('.txt')))
          console.error(fs.readFileSync(path.join(root, file), 'utf8').slice(-10000));
      }
      assert.equal(noobs.GetSourceCaptureState(source), expected);
      assert.equal(noobs.GetSourceSettings(source)['noobs.portal-capture-state'], undefined);
      noobs.RemoveSourceFromScene(source);
      noobs.DeleteSource(source);
      assert.equal(noobs.GetSourceCaptureState(source), 'missing');
    }
    console.log('Native portal cancellation and failure states passed');
  } finally {
    if (initialized) noobs.Shutdown();
    server.kill();
    await once(server, 'exit');
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
