'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const actionRegistry = require('../assets/classkru-ai-actions.json');

function fakeElement() {
  const classes = new Set();
  const listeners = new Map();
  return {
    hidden: false, value: '', textContent: '', children: [], scrollTop: 0, scrollHeight: 0,
    classList: {
      add(name) { classes.add(name); }, remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); },
      toggle(name, force) { const on = force === undefined ? !classes.has(name) : force; if (on) classes.add(name); else classes.delete(name); return on; }
    },
    addEventListener(name, callback) { listeners.set(name, callback); },
    fire(name, event = {}) { return listeners.get(name)?.(event); },
    append(...children) { this.children.push(...children); },
    appendChild(child) { this.children.push(child); return child; },
    removeChild(child) { const index = this.children.indexOf(child); if (index >= 0) this.children.splice(index, 1); return child; },
    replaceChildren() { this.children = []; },
    setAttribute() {}, focus() { this.focused = true; }
  };
}

function makePanelHarness(options = {}) {
  const ids = [
    'ck-ai-panel','ck-ai-history','ck-ai-input','ck-ai-form','ck-ai-send','ck-ai-status','ck-ai-starters',
    'ck-ai-minimize','ck-ai-expand','ck-ai-new-chat','ck-ai-memory-open','ck-ai-memory-dialog','ck-ai-memory-close',
    'ck-ai-memory-preferences','ck-ai-memory-save','ck-ai-memory-clear-recent','ck-ai-memory-delete',
    'ck-ai-memory-recent','ck-ai-memory-empty','ck-ai-memory-status','ck-ai-close','ck-ai-token-total','classkru-ai-launcher'
  ];
  const elements = Object.fromEntries(ids.map(id => [id, fakeElement()]));
  elements['ck-ai-panel'].hidden = true;
  elements['ck-ai-memory-dialog'].hidden = true;
  const store = new Map([['classkru_state_owner_v1', 'teacher-a']]);
  let failSetItem = false;
  const localStorage = {
    getItem(key) { return store.get(key) || null; },
    setItem(key, value) { if (failSetItem) throw new Error('quota exceeded'); store.set(key, value); },
    removeItem(key) { store.delete(key); }
  };
  let currentScreen = 'dashboard';
  let currentUserId = 'teacher-a';
  let fetchCalls = 0;
  const window = {};
  const document = {
    readyState: 'complete',
    getElementById: id => elements[id],
    createElement: fakeElement,
    addEventListener() {}
  };
  const source = fs.readFileSync(path.join(__dirname, '../frontend/js/classkru-ai-panel.js'), 'utf8');
  vm.runInNewContext(source, {
    window, document, localStorage,
    supabaseClient: { auth: {
      getSession: async () => ({ data: { session: { access_token: 'test-token', user: { id: currentUserId } } } }),
      onAuthStateChange() {}
    } },
    ClassKruAiActions: options.actions || {
      context: () => ({ screen: currentScreen, hasSelectedClass: false }), currentClassId: () => null,
      handleLocal: options.handleLocal || (() => ({ handled: false })),
      execute: async action => { currentScreen = action.target === 'timetable' ? 'timetable' : action.target; return { ok: true, guided: true, screen: currentScreen, classId: null }; },
      finish: async pending => pending, hideGuide() {}
    },
    fetch: options.fetch || (async () => { fetchCalls++; return { ok: true, json: async () => ({ reply: 'กำลังเปิดหน้าตารางสอนค่ะ', action: { type: 'navigate', target: 'timetable' } }) }; }),
    matchMedia: () => ({ matches: true }), AbortSignal, showToast() {},
    crypto: { randomUUID: () => 'conversation-test' }
  });
  return {
    window, elements, localStorage, store,
    setCurrentAccount(userId) { currentUserId = userId; localStorage.setItem('classkru_state_owner_v1', userId); },
    setSetItemFailure(value) { failSetItem = Boolean(value); },
    fetchCalls: () => fetchCalls
  };
}

function makeActions({ readiness }) {
  const appState = { activeWebScreen: 'dashboard', classes: [] };
  const location = { hash: '#dashboard' };
  const navigationCalls = [];
  const window = { addEventListener() {}, ClassKruAiDataBridge: { readiness: () => readiness } };
  const document = { createElement: fakeElement, body: { append() {} }, querySelector: () => null };
  const source = fs.readFileSync(path.join(__dirname, '../frontend/js/classkru-ai-actions.js'), 'utf8');
  vm.runInNewContext(source, {
    document, window, appState, location,
    fetch: async () => ({ ok: true, json: async () => actionRegistry }),
    navigateToWebScreen: (screen, classId) => {
      navigationCalls.push({ screen, classId: classId || null });
      appState.activeWebScreen = screen;
      location.hash = classId ? `#${screen}:${classId}` : `#${screen}`;
    },
    getCurrentThaiAcademicYear: () => 2569,
    getScreenFromHash: () => String(location.hash).replace(/^#/, '').split(':')[0],
    cancelAnimationFrame() {}, requestAnimationFrame() {}, matchMedia: () => ({ matches: false })
  });
  return { actions: window.ClassKruAiActions, appState, location, navigationCalls };
}

test('registered simple navigation works while classroom data is loading without using the AI provider', async () => {
  const navigation = makeActions({ readiness: { ready: false, reason: 'loading' } });
  const fixture = makePanelHarness({ actions: navigation.actions });
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'พาไปหน้าตารางสอน';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(fixture.fetchCalls(), 0);
  assert.match(fixture.elements['ck-ai-history'].children[2].children[0].textContent, /เปิดหน้าตารางสอนแล้ว/);
  assert.deepEqual(navigation.navigationCalls, [{ screen: 'timetable', classId: null }]);
  assert.equal(navigation.appState.activeWebScreen, 'timetable');
  assert.equal(navigation.location.hash, '#timetable');
});

test('panel keeps a bounded chat, verifies a successful route, and minimizes after mobile navigation', async () => {
  const { window, elements } = makePanelHarness();
  window.openClassKruAi();
  assert.equal(elements['ck-ai-panel'].hidden, false);
  elements['ck-ai-input'].value = 'พาไปหน้าตารางสอน';
  elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(elements['ck-ai-history'].children.length, 3);
  assert.equal(elements['ck-ai-input'].value, '');
  assert.equal(elements['ck-ai-panel'].classList.contains('is-minimized'), true);
  assert.match(elements['ck-ai-history'].children[2].children[0].textContent, /กำลังเปิดหน้าตารางสอน/);
  elements['ck-ai-close'].fire('click');
  assert.equal(elements['ck-ai-panel'].hidden, true);
  window.openClassKruAi();
  assert.equal(elements['ck-ai-history'].children.length, 3);
  assert.equal(elements['ck-ai-panel'].classList.contains('is-minimized'), false);
});

test('Enter clears the sent text and preserves a new draft typed while the provider is pending', async () => {
  let releaseResponse;
  const fixture = makePanelHarness({ fetch: () => new Promise(resolve => {
    releaseResponse = () => resolve({ ok: true, json: async () => ({ reply: 'คำตอบเสร็จแล้ว', action: null }) });
  }) });
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'ช่วยอธิบายเรื่องทั่วไป';
  fixture.elements['ck-ai-input'].fire('keydown', { key: 'Enter', shiftKey: false, preventDefault() {} });
  assert.equal(fixture.elements['ck-ai-input'].value, '');
  for (let index = 0; index < 10 && !releaseResponse; index++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof releaseResponse, 'function');

  fixture.elements['ck-ai-input'].value = 'ข้อความใหม่ที่ยังไม่ส่ง';
  fixture.elements['ck-ai-input'].fire('input');
  releaseResponse();
  for (let index = 0; index < 10 && !fixture.elements['ck-ai-history'].children.at(-1)?.children[0]?.textContent.includes('คำตอบเสร็จแล้ว'); index++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.match(fixture.elements['ck-ai-history'].children.at(-1).children[0].textContent, /คำตอบเสร็จแล้ว/);
  assert.equal(fixture.elements['ck-ai-input'].value, 'ข้อความใหม่ที่ยังไม่ส่ง');
});

test('provider errors restore the submitted text when the composer has not changed', async () => {
  const fixture = makePanelHarness({ fetch: async () => ({ ok: false, json: async () => ({ error: 'provider_timeout' }) }) });
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'ช่วยอธิบายเรื่องทั่วไป';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 10 && !fixture.elements['ck-ai-status'].textContent.includes('เวลานานเกินไป'); index++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.match(fixture.elements['ck-ai-status'].textContent, /เวลานานเกินไป/);
  assert.equal(fixture.elements['ck-ai-input'].value, 'ช่วยอธิบายเรื่องทั่วไป');
});

test('memory is account-scoped and capped to short recent history', async () => {
  const { window, elements, store } = makePanelHarness();
  window.openClassKruAi();
  elements['ck-ai-input'].value = 'จำไว้ว่า ชอบตอบสั้น';
  elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  const saved = JSON.parse(store.get('classkru_ai_memory_v1:teacher-a'));
  assert.deepEqual(JSON.parse(JSON.stringify(saved.preferences)), ['ชอบตอบสั้น']);
  assert.deepEqual(JSON.parse(JSON.stringify(saved.recent)), []);
  elements['ck-ai-memory-open'].fire('click');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(elements['ck-ai-memory-dialog'].hidden, false);
  assert.equal(elements['ck-ai-memory-preferences'].value, 'ชอบตอบสั้น');
  elements['ck-ai-memory-preferences'].value = 'ใช้ภาษาไทย';
  elements['ck-ai-memory-save'].fire('click');
  assert.deepEqual(JSON.parse(JSON.stringify(JSON.parse(store.get('classkru_ai_memory_v1:teacher-a')).preferences)), ['ใช้ภาษาไทย']);
  elements['ck-ai-memory-delete'].fire('click');
  assert.equal(store.has('classkru_ai_memory_v1:teacher-a'), false);
});

test('room-like preferences with Thai or full-width numerals are rejected before storage', async () => {
  const fixture = makePanelHarness();
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'จำไว้ว่า อยากให้เรียกห้อง ม.๓/๒';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fixture.store.has('classkru_ai_memory_v1:teacher-a'), false);
  fixture.elements['ck-ai-input'].value = 'จำไว้ว่า อยากให้เรียกห้อง Ｍ．３／２';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fixture.store.has('classkru_ai_memory_v1:teacher-a'), false);
});

test('local live-data replies bypass the provider and remain out of persisted model history', async () => {
  const fixture = makePanelHarness({ handleLocal: () => ({ handled: true, pending: { reply: 'ปีการศึกษา 2569 มี 2 รายชื่อสมาชิกใน 1 ห้อง' } }) });
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'นักเรียนที่สอนทั้งหมดกี่คน';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fixture.fetchCalls(), 0);
  assert.match(fixture.elements['ck-ai-history'].children.at(-1).children[0].textContent, /2 รายชื่อสมาชิก/);
  assert.equal(fixture.store.has('classkru_ai_memory_v1:teacher-a'), false);
});

test('provider timeout leaves an honest direct-navigation fallback hint', async () => {
  const fixture = makePanelHarness({ fetch: async () => ({ ok: false, json: async () => ({ error: 'provider_timeout' }) }) });
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'ช่วยอธิบายเรื่องที่ยังไม่รองรับ';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 10 && !fixture.elements['ck-ai-status'].textContent.includes('ตารางสอน'); index++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.match(fixture.elements['ck-ai-status'].textContent, /เปิดตารางสอน/);
  assert.match(fixture.elements['ck-ai-status'].textContent, /เปิดช่วยเหลือ/);
});

test('account changes clear visible history and never restore another account preference', async () => {
  const fixture = makePanelHarness();
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'จำไว้ว่า ชอบตอบสั้น';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(fixture.store.has('classkru_ai_memory_v1:teacher-a'));
  fixture.setCurrentAccount('teacher-b');
  fixture.elements['ck-ai-memory-open'].fire('click');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fixture.elements['ck-ai-memory-preferences'].value, '');
  assert.equal(fixture.elements['ck-ai-memory-preferences'].disabled, false);
});

test('a provider reply from an old account is discarded after an in-flight account switch', async () => {
  let releaseResponse;
  const fixture = makePanelHarness({ fetch: () => new Promise(resolve => { releaseResponse = () => resolve({
    ok: true, json: async () => ({ reply: 'คำตอบเก่าของบัญชี A', action: null })
  }); }) });
  fixture.window.openClassKruAi();
  await new Promise(resolve => setImmediate(resolve));
  fixture.elements['ck-ai-input'].value = 'ช่วยอธิบายเรื่องทั่วไป';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 10 && !releaseResponse; index++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof releaseResponse, 'function');
  fixture.setCurrentAccount('teacher-b');
  releaseResponse();
  for (let index = 0; index < 10 && !fixture.elements['ck-ai-status'].textContent.includes('บัญชีเปลี่ยน'); index++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  const visible = fixture.elements['ck-ai-history'].children.map(item => item.children[0]?.textContent).join(' ');
  assert.doesNotMatch(visible, /คำตอบเก่าของบัญชี A/);
  assert.equal(fixture.store.has('classkru_ai_memory_v1:teacher-b'), false);
});

test('restored chat memory expires after seven days', async () => {
  const fixture = makePanelHarness();
  fixture.store.set('classkru_ai_memory_v1:teacher-a', JSON.stringify({
    version: 1, updatedAt: Date.now(), preferences: [],
    recent: [{ role: 'user', content: 'ข้อความเก่าที่หมดอายุ', at: Date.now() - 8 * 24 * 60 * 60 * 1000 }]
  }));
  fixture.window.openClassKruAi();
  await new Promise(resolve => setImmediate(resolve));
  assert.doesNotMatch(fixture.elements['ck-ai-history'].children.map(item => item.children[0]?.textContent).join(' '), /หมดอายุ/);
});

test('restored chat memory stays within message and character caps and can be cleared', async () => {
  const fixture = makePanelHarness();
  fixture.store.set('classkru_ai_memory_v1:teacher-a', JSON.stringify({
    version: 1, updatedAt: Date.now(), preferences: [],
    recent: Array.from({ length: 18 }, (_, index) => ({ role: index % 2 ? 'assistant' : 'user', content: `${index}: ${'x'.repeat(590)}`, at: Date.now() - index }))
  }));
  fixture.window.openClassKruAi();
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(fixture.elements['ck-ai-history'].children.length <= 16);
  fixture.elements['ck-ai-memory-open'].fire('click');
  await new Promise(resolve => setImmediate(resolve));
  fixture.elements['ck-ai-memory-preferences'].value = '';
  fixture.elements['ck-ai-memory-save'].fire('click');
  const saved = JSON.parse(fixture.store.get('classkru_ai_memory_v1:teacher-a'));
  assert.ok(saved.recent.length <= 12);
  assert.ok(saved.recent.reduce((total, item) => total + item.content.length, 0) <= 4200);
  fixture.elements['ck-ai-memory-clear-recent'].fire('click');
  assert.deepEqual(JSON.parse(fixture.store.get('classkru_ai_memory_v1:teacher-a')).recent, []);
});

test('memory delete controls report storage failures and preserve the stored transcript', async () => {
  const createStoredFixture = async () => {
    const fixture = makePanelHarness();
    fixture.store.set('classkru_ai_memory_v1:teacher-a', JSON.stringify({
      version: 1, updatedAt: Date.now(), preferences: [],
      recent: [{ role: 'user', content: 'เก็บไว้ในความจำ', at: Date.now() }]
    }));
    fixture.window.openClassKruAi();
    await new Promise(resolve => setImmediate(resolve));
    fixture.elements['ck-ai-memory-open'].fire('click');
    await new Promise(resolve => setImmediate(resolve));
    fixture.setSetItemFailure(true);
    return fixture;
  };

  const removeOne = await createStoredFixture();
  removeOne.elements['ck-ai-memory-recent'].children[0].children[1].fire('click');
  assert.equal(JSON.parse(removeOne.store.get('classkru_ai_memory_v1:teacher-a')).recent.length, 1);
  assert.equal(removeOne.elements['ck-ai-memory-recent'].children.length, 1);
  assert.match(removeOne.elements['ck-ai-memory-status'].textContent, /ลบข้อความไม่ได้/);
  assert.equal(removeOne.elements['ck-ai-memory-status'].classList.contains('error'), true);

  const clearAllRecent = await createStoredFixture();
  clearAllRecent.elements['ck-ai-memory-clear-recent'].fire('click');
  assert.equal(JSON.parse(clearAllRecent.store.get('classkru_ai_memory_v1:teacher-a')).recent.length, 1);
  assert.equal(clearAllRecent.elements['ck-ai-memory-recent'].children.length, 1);
  assert.match(clearAllRecent.elements['ck-ai-memory-status'].textContent, /ลบประวัติไม่ได้/);
  assert.equal(clearAllRecent.elements['ck-ai-memory-status'].classList.contains('error'), true);
});

test('delete all memory refuses to delete the previous owner after a storage account switch', async () => {
  const fixture = makePanelHarness();
  const original = JSON.stringify({
    version: 1, updatedAt: Date.now(), preferences: ['ชอบตอบสั้น'],
    recent: [{ role: 'user', content: 'ข้อมูลของ teacher-a', at: Date.now() }]
  });
  fixture.store.set('classkru_ai_memory_v1:teacher-a', original);
  fixture.window.openClassKruAi();
  await new Promise(resolve => setImmediate(resolve));
  fixture.elements['ck-ai-memory-open'].fire('click');
  await new Promise(resolve => setImmediate(resolve));
  fixture.localStorage.setItem('classkru_state_owner_v1', 'teacher-b');
  fixture.elements['ck-ai-memory-delete'].fire('click');
  assert.equal(fixture.store.get('classkru_ai_memory_v1:teacher-a'), original);
  assert.equal(fixture.store.has('classkru_ai_memory_v1:teacher-b'), false);
  assert.match(fixture.elements['ck-ai-memory-status'].textContent, /จึงไม่ได้ลบความจำ/);
});
