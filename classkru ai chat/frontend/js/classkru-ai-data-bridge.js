(function installClassKruAiDataBridge() {
  'use strict';

  const ownerKey = 'classkru_state_owner_v1';
  const localOnlyKey = 'classkru_skip_sync';
  let sequence = 0;
  let syncState = { phase: 'idle', ownerId: '', source: null, syncStatus: null };

  function ownerId() {
    try { return String(localStorage.getItem(ownerKey) || '').trim(); }
    catch (_) { return null; }
  }

  const updateCloudStatus = window.updateCloudStatus;
  if (typeof updateCloudStatus === 'function') {
    window.updateCloudStatus = function trackAiCloudStatus(status, message) {
      if (syncState.phase === 'loading') syncState.syncStatus = String(status || '');
      return updateCloudStatus.apply(this, arguments);
    };
  }

  const syncBackgroundCloud = window.syncBackgroundCloud;
  if (typeof syncBackgroundCloud === 'function') {
    window.syncBackgroundCloud = async function trackAiDataReadiness() {
      const activeOwner = ownerId();
      const request = ++sequence;
      let localOnly = false;
      try { localOnly = localStorage.getItem(localOnlyKey) === '1'; } catch (_) {}
      syncState = {
        phase: activeOwner ? 'loading' : 'idle',
        ownerId: activeOwner || '',
        source: null,
        syncStatus: null
      };
      try {
        const result = await syncBackgroundCloud.apply(this, arguments);
        if (request === sequence && ownerId() === activeOwner && activeOwner) {
          syncState.phase = 'ready';
          syncState.source = localOnly || syncState.syncStatus === 'offline' ? 'browser' : 'account';
        }
        return result;
      } catch (error) {
        if (request === sequence && ownerId() === activeOwner && activeOwner) {
          syncState.phase = 'ready';
          syncState.source = 'browser';
        }
        throw error;
      }
    };
  }

  function readiness(userId) {
    const activeOwner = ownerId();
    if (activeOwner === null) return { ready: false, reason: 'storage_unavailable' };
    if (!userId || activeOwner !== String(userId)) return { ready: false, reason: 'owner_mismatch' };
    if (syncState.ownerId !== activeOwner || syncState.phase !== 'ready') {
      return { ready: false, reason: syncState.phase === 'loading' ? 'loading' : 'not_ready' };
    }
    if (typeof appState === 'undefined' || !Array.isArray(appState?.classes)) {
      return { ready: false, reason: 'data_unavailable' };
    }
    return { ready: true, source: syncState.source === 'browser' ? 'browser' : 'account' };
  }

  window.ClassKruAiDataBridge = { readiness };
})();
