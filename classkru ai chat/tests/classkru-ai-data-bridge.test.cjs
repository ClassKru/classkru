'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../frontend/js/classkru-ai-data-bridge.js'), 'utf8');

function makeBridge() {
  const values = new Map([['classkru_state_owner_v1', 'teacher-a']]);
  const localStorage = {
    getItem(key) { return values.get(key) || null; },
    setItem(key, value) { values.set(key, value); },
    removeItem(key) { values.delete(key); }
  };
  const cloud = { status: null };
  const window = {
    updateCloudStatus(status) { cloud.status = status; },
    async syncBackgroundCloud() {
      window.updateCloudStatus('syncing', 'loading');
      window.updateCloudStatus(cloud.nextStatus || 'online', 'done');
      return true;
    }
  };
  vm.runInNewContext(source, { window, localStorage, appState: { classes: [] } });
  return { bridge: window.ClassKruAiDataBridge, window, localStorage, values, cloud };
}

test('read readiness waits for the current account sync and reports the actual source', async () => {
  const fixture = makeBridge();
  assert.deepEqual(JSON.parse(JSON.stringify(fixture.bridge.readiness('teacher-a'))), { ready: false, reason: 'not_ready' });
  const promise = fixture.window.syncBackgroundCloud('teacher@example.test');
  assert.deepEqual(JSON.parse(JSON.stringify(fixture.bridge.readiness('teacher-a'))), { ready: false, reason: 'loading' });
  await promise;
  assert.deepEqual(JSON.parse(JSON.stringify(fixture.bridge.readiness('teacher-a'))), { ready: true, source: 'account' });
  assert.deepEqual(JSON.parse(JSON.stringify(fixture.bridge.readiness('teacher-b'))), { ready: false, reason: 'owner_mismatch' });
});

test('failed cloud sync keeps local-first data readable with a stale-source marker', async () => {
  const fixture = makeBridge();
  fixture.cloud.nextStatus = 'offline';
  await fixture.window.syncBackgroundCloud('teacher@example.test');
  assert.deepEqual(JSON.parse(JSON.stringify(fixture.bridge.readiness('teacher-a'))), { ready: true, source: 'browser' });
});

test('a stale prior-account sync cannot mark a new account snapshot ready', async () => {
  const fixture = makeBridge();
  let releaseOld;
  fixture.window.syncBackgroundCloud = async function delayedSync(email) {
    if (email === 'teacher-a') await new Promise(resolve => { releaseOld = resolve; });
    else fixture.window.updateCloudStatus('online', 'done');
    return true;
  };
  // Reinstall the bridge around the delayed source sync.
  vm.runInNewContext(source, { window: fixture.window, localStorage: fixture.localStorage, appState: { classes: [] } });
  fixture.bridge = fixture.window.ClassKruAiDataBridge;
  const oldSync = fixture.window.syncBackgroundCloud('teacher-a');
  fixture.localStorage.setItem('classkru_state_owner_v1', 'teacher-b');
  const newSync = fixture.window.syncBackgroundCloud('teacher-b');
  await newSync;
  assert.equal(fixture.bridge.readiness('teacher-b').ready, true);
  releaseOld();
  await oldSync;
  assert.equal(fixture.bridge.readiness('teacher-b').ready, true);
  assert.equal(fixture.bridge.readiness('teacher-a').ready, false);
});

test('storage failures fail closed instead of treating unknown ownership as empty data', async () => {
  const window = { syncBackgroundCloud: async () => true };
  const localStorage = { getItem() { throw new Error('disabled'); } };
  vm.runInNewContext(source, { window, localStorage, appState: { classes: [] } });
  assert.deepEqual(JSON.parse(JSON.stringify(window.ClassKruAiDataBridge.readiness('teacher-a'))), { ready: false, reason: 'storage_unavailable' });
});
