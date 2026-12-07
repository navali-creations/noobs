const assert = require('node:assert/strict');
const { test } = require('node:test');
const noobs = require('../index');

test('loads the native addon and exposes the recording API', () => {
  for (const name of ['Init', 'Shutdown', 'CreateSource', 'StartBuffer', 'StartRecording', 'StopRecording', 'GetReplayBufferLengthSec', 'GetReplayBufferSizeMb']) {
    assert.equal(typeof noobs[name], 'function', name);
  }
});

test('rejects source access before OBS initialization', () => {
  assert.throws(() => noobs.GetSourceSettings('missing'), /Obs not initialized/);
  assert.throws(() => noobs.GetSourceCaptureState('missing'), /Obs not initialized/);
});
