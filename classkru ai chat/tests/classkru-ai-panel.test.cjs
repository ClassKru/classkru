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
  const attributes = new Map();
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
    setAttribute(name, value) { attributes.set(name, String(value)); },
    getAttribute(name) { return attributes.get(name) ?? null; },
    focus() { this.focused = true; }
  };
}

function makePanelHarness(options = {}) {
  const ids = [
    'ck-ai-panel','ck-ai-history','ck-ai-input','ck-ai-form','ck-ai-send','ck-ai-status','ck-ai-starters',
    'ck-ai-minimize','ck-ai-expand','ck-ai-new-chat','ck-ai-clear-chat','ck-ai-clear-dialog','ck-ai-clear-cancel','ck-ai-clear-confirm','ck-ai-memory-open','ck-ai-memory-dialog','ck-ai-memory-close',
    'ck-ai-memory-preferences','ck-ai-memory-save','ck-ai-memory-clear-recent','ck-ai-memory-delete',
    'ck-ai-memory-recent','ck-ai-memory-empty','ck-ai-memory-status','ck-ai-close','ck-ai-token-total','classkru-ai-launcher'
  ];
  const elements = Object.fromEntries(ids.map(id => [id, fakeElement()]));
  elements['ck-ai-panel'].hidden = true;
  elements['ck-ai-memory-dialog'].hidden = true;
  elements['ck-ai-clear-dialog'].hidden = true;
  const store = new Map([['classkru_state_owner_v1', 'teacher-a']]);
  elements['ck-ai-send'].textContent = 'ส่ง';
  let failSetItem = false;
  const localStorage = {
    getItem(key) { return store.get(key) || null; },
    setItem(key, value) { if (failSetItem) throw new Error('quota exceeded'); store.set(key, value); },
    removeItem(key) { store.delete(key); }
  };
  let currentScreen = 'dashboard';
  let currentUserId = 'teacher-a';
  let fetchCalls = 0;
  const fetchBodies = [];
  const window = {};
  const documentListeners = new Map();
  let authStateCallback = null;
  const document = {
    readyState: 'complete',
    getElementById: id => elements[id],
    createElement: fakeElement,
    addEventListener(name, callback) { documentListeners.set(name, callback); },
    fire(name, event = {}) { return documentListeners.get(name)?.(event); }
  };
  const source = fs.readFileSync(path.join(__dirname, '../frontend/js/classkru-ai-panel.js'), 'utf8');
  vm.runInNewContext(source, {
    window, document, localStorage,
    supabaseClient: { auth: {
      getSession: options.getSession || (async () => ({ data: { session: { access_token: 'test-token', user: { id: currentUserId } } } })),
      onAuthStateChange(_listener, callback) { authStateCallback = callback; }
    } },
    ClassKruAiActions: options.actions || {
      context: () => ({ screen: currentScreen, hasSelectedClass: false }), providerContext: () => ({ screen: currentScreen, hasSelectedClass: false }), currentClassId: () => null,
      sanitizeForProvider: value => value,
      handleLocal: options.handleLocal || (() => ({ handled: false })),
      execute: async action => { currentScreen = action.target === 'timetable' ? 'timetable' : action.target; return { ok: true, guided: true, screen: currentScreen, classId: null }; },
      executeModelAction: async action => {
        currentScreen = action.target === 'timetable' ? 'timetable' : action.target;
        return {
          toolResult: { kind: 'navigation_result', status: 'verified', target: action.target, screen: currentScreen, guided: true, guidance: null, classLabel: null, reason: null },
          navigation: { ok: true, guided: true, screen: currentScreen, classId: null }
        };
      },
      renderToolReply: value => value,
      finish: async pending => pending, hideGuide() {}
    },
    fetch: options.fetch || (async (_url, request = {}) => {
      fetchCalls++;
      const body = JSON.parse(request.body || '{}');
      fetchBodies.push(body);
      const answer = body.mode === 'compose'
        ? { reply: 'คำตอบสุดท้ายจาก API แล้วค่ะ', action: null, readIntent: null }
        : /ตารางสอน/u.test(body.message || '')
          ? { reply: 'กำลังตรวจปลายทางค่ะ', action: { type: 'navigate', target: 'timetable', highlight: true }, readIntent: null }
          : { reply: 'คำตอบจาก API แล้วค่ะ', action: null, readIntent: null };
      return { ok: true, json: async () => ({ ...answer, conversationId: body.conversationId || '00000000-0000-4000-8000-000000000001', continuationToken: 'signed-test-continuation' }) };
    }),
    matchMedia: () => ({ matches: true }), AbortSignal, AbortController,
    setTimeout, clearTimeout, setInterval, clearInterval, showToast() {},
    crypto: { randomUUID: () => 'conversation-test' }
  });
  return {
    window, document, elements, localStorage, store,
    setCurrentAccount(userId) {
      currentUserId = userId;
      localStorage.setItem('classkru_state_owner_v1', userId);
      authStateCallback?.('SIGNED_IN', { access_token: `token-${userId}`, user: { id: userId } });
    },
    useShortTurnTimeout(ms = 25) { window.classKruAiDeveloper = true; window.classKruAiTurnTimeoutMs = ms; },
    setSetItemFailure(value) { failSetItem = Boolean(value); },
    fetchCalls: () => fetchCalls,
    fetchBodies
  };
}

async function waitForIdle(fixture, limit = 40) {
  for (let index = 0; index < limit && fixture.elements['ck-ai-send'].textContent === 'ยกเลิก'; index++) {
    await new Promise(resolve => setImmediate(resolve));
  }
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function makeActions({ readiness, registryFetch = async () => ({ ok: true, json: async () => actionRegistry }) }) {
  const appState = { activeWebScreen: 'dashboard', classes: [] };
  const location = { hash: '#dashboard' };
  const navigationCalls = [];
  const window = { addEventListener() {}, ClassKruAiDataBridge: { readiness: () => readiness } };
  const document = { createElement: fakeElement, body: { append() {} }, querySelector: () => null };
  const source = fs.readFileSync(path.join(__dirname, '../frontend/js/classkru-ai-actions.js'), 'utf8');
  vm.runInNewContext(source, {
    document, window, appState, location,
    fetch: registryFetch,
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

test('panel uses API interpretation and composition for navigation, then collapses to its launcher', async () => {
  const fixture = makePanelHarness();
  const { window, elements, fetchCalls, fetchBodies } = fixture;
  window.openClassKruAi();
  assert.equal(elements['ck-ai-panel'].hidden, false);
  assert.equal(elements['classkru-ai-launcher'].getAttribute('aria-expanded'), 'true');
  assert.equal(elements['classkru-ai-launcher'].getAttribute('aria-controls'), 'ck-ai-panel');
  elements['ck-ai-input'].value = 'พาไปหน้าตารางสอน';
  elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(elements['ck-ai-history'].children.length, 3);
  assert.equal(elements['ck-ai-input'].value, '');
  assert.equal(fetchCalls(), 2);
  assert.equal(fetchBodies[0].mode, undefined);
  assert.equal(fetchBodies[1].mode, 'compose');
  assert.equal(fetchBodies[1].continuationToken, 'signed-test-continuation');
  assert.deepEqual(JSON.parse(JSON.stringify(fetchBodies[1].toolResult)), {
    kind: 'navigation_result', status: 'verified', target: 'timetable', screen: 'timetable', guided: true, guidance: null, classLabel: null, reason: null
  });
  assert.match(elements['ck-ai-history'].children[2].children[0].textContent, /คำตอบสุดท้ายจาก API/);
  assert.equal(elements['ck-ai-panel'].hidden, true);
  assert.equal(elements['classkru-ai-launcher'].getAttribute('aria-expanded'), 'false');
  assert.equal(elements['classkru-ai-launcher'].focused, true);
  assert.equal(elements['ck-ai-panel'].classList.contains('is-minimized'), false);
  elements['ck-ai-close'].fire('click');
  assert.equal(elements['ck-ai-panel'].hidden, true);
  window.openClassKruAi();
  assert.equal(elements['ck-ai-history'].children.length, 3);
  elements['ck-ai-minimize'].fire('click');
  assert.equal(elements['ck-ai-panel'].hidden, true);
  assert.equal(elements['classkru-ai-launcher'].getAttribute('aria-expanded'), 'false');
  window.toggleClassKruAi();
  window.toggleClassKruAi();
  assert.equal(elements['ck-ai-panel'].hidden, true);
  assert.equal(elements['classkru-ai-launcher'].getAttribute('aria-expanded'), 'false');
  window.openClassKruAi();
  elements['ck-ai-input'].focused = false;
  fixture.document.fire('keydown', { key: 'Escape' });
  assert.equal(elements['ck-ai-panel'].hidden, true);
  assert.equal(elements['classkru-ai-launcher'].focused, true);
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

test('clear current chat requires confirmation, keeps preferences and discards a late response', async () => {
  let release;
  const fixture = makePanelHarness({ fetch: () => new Promise(resolve => {
    release = () => resolve({ ok: true, json: async () => ({ reply: 'คำตอบเก่า', action: null }) });
  }) });
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-memory-open'].fire('click');
  await new Promise(resolve => setImmediate(resolve));
  fixture.elements['ck-ai-memory-preferences'].value = 'ตอบสั้น';
  fixture.elements['ck-ai-memory-save'].fire('click');
  await new Promise(resolve => setImmediate(resolve));
  fixture.elements['ck-ai-input'].value = 'ข้อความที่กำลังส่ง';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let i = 0; i < 20 && !release; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof release, 'function');
  fixture.elements['ck-ai-clear-chat'].fire('click');
  assert.equal(fixture.elements['ck-ai-clear-dialog'].hidden, false);
  fixture.elements['ck-ai-clear-cancel'].fire('click');
  assert.equal(fixture.elements['ck-ai-clear-dialog'].hidden, true);
  assert.ok(fixture.elements['ck-ai-history'].children.length);
  fixture.elements['ck-ai-clear-chat'].fire('click');
  fixture.elements['ck-ai-clear-confirm'].fire('click');
  fixture.elements['ck-ai-input'].value = 'ร่างใหม่';
  fixture.elements['ck-ai-input'].fire('input');
  release();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fixture.elements['ck-ai-history'].children.length, 0);
  assert.equal(fixture.elements['ck-ai-input'].value, 'ร่างใหม่');
  const saved = JSON.parse(fixture.store.get('classkru_ai_memory_v1:teacher-a'));
  assert.deepEqual(saved.preferences, ['ตอบสั้น']);
  assert.deepEqual(saved.recent, []);
});

test('starting a new chat drops the prior signed continuation before the next request', async () => {
  const fixture = makePanelHarness();
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'ช่วยอธิบายภาพรวม';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  const firstConversation = fixture.fetchBodies[0].conversationId;
  assert.equal(fixture.fetchBodies[0].continuationToken, undefined);
  fixture.elements['ck-ai-new-chat'].fire('click');
  fixture.elements['ck-ai-input'].value = 'ช่วยอธิบายอีกเรื่อง';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fixture.fetchBodies.length, 2);
  assert.equal(fixture.fetchBodies[1].continuationToken, undefined);
  assert.notEqual(fixture.fetchBodies[1].conversationId, firstConversation);
});

test('a response from the prior chat cannot restore its continuation after reset', async () => {
  let releaseResponse;
  let fetchCount = 0;
  const bodies = [];
  const fixture = makePanelHarness({ fetch: (_url, request) => {
    fetchCount++;
    bodies.push(JSON.parse(request.body));
    if (fetchCount === 1) return new Promise(resolve => {
      releaseResponse = () => resolve({ ok: true, json: async () => ({
        reply: 'คำตอบเก่าหลังเริ่มแชตใหม่', action: null,
        conversationId: '00000000-0000-4000-8000-000000000005', continuationToken: 'old-chat-token'
      }) });
    });
    return Promise.resolve({ ok: true, json: async () => ({
      reply: 'คำตอบของแชตใหม่', action: null, conversationId: bodies.at(-1).conversationId, continuationToken: 'new-chat-token'
    }) });
  } });
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'คำถามของแชตเก่า';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 10 && !releaseResponse; index++) await new Promise(resolve => setImmediate(resolve));
  fixture.elements['ck-ai-new-chat'].fire('click');
  releaseResponse();
  await waitForIdle(fixture);
  const oldVisible = fixture.elements['ck-ai-history'].children.map(item => item.children[0]?.textContent).join(' ');
  assert.doesNotMatch(oldVisible, /คำตอบเก่าหลังเริ่มแชตใหม่/);
  assert.equal(fixture.elements['ck-ai-input'].value, '');
  fixture.elements['ck-ai-input'].value = 'คำถามใหม่';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(bodies.length, 2);
  assert.equal(bodies[1].continuationToken, undefined);
});

test('new chat during identity lookup cancels the pending send without leaking old history or restoring its draft', async () => {
  let holdIdentity = false;
  let resolveIdentity;
  const fixture = makePanelHarness({
    getSession: () => holdIdentity
      ? new Promise(resolve => { resolveIdentity = resolve; })
      : Promise.resolve({ data: { session: { access_token: 'test-token', user: { id: 'teacher-a' } } } })
  });
  fixture.window.openClassKruAi();

  fixture.elements['ck-ai-input'].value = 'ข้อความที่สร้างประวัติเก่า';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 10 && fixture.elements['ck-ai-history'].children.at(-1)?.children[0]?.textContent !== 'คำตอบจาก API แล้วค่ะ'; index++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(fixture.fetchCalls(), 1);

  const fetchesBeforePendingSend = fixture.fetchCalls();
  holdIdentity = true;
  fixture.elements['ck-ai-input'].value = 'ข้อความเก่าที่กำลังรอยืนยันบัญชี';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof resolveIdentity, 'function');

  fixture.elements['ck-ai-new-chat'].fire('click');
  fixture.elements['ck-ai-input'].value = 'ร่างใหม่ในแชตใหม่';
  fixture.elements['ck-ai-input'].fire('input');
  resolveIdentity({ data: { session: { access_token: 'test-token', user: { id: 'teacher-a' } } } });
  await waitForIdle(fixture);

  assert.equal(fixture.fetchCalls(), fetchesBeforePendingSend);
  assert.equal(fixture.fetchBodies.length, fetchesBeforePendingSend);
  assert.equal(fixture.elements['ck-ai-input'].value, 'ร่างใหม่ในแชตใหม่');
  assert.match(fixture.elements['ck-ai-status'].textContent, /เริ่มบทสนทนาใหม่/u);
  const visibleMessages = fixture.elements['ck-ai-history'].children.map(item => item.children[0]?.textContent || '').join(' ');
  assert.doesNotMatch(visibleMessages, /ข้อความที่สร้างประวัติเก่า|ข้อความเก่าที่กำลังรอยืนยันบัญชี/u);
  assert.match(visibleMessages, /เริ่มบทสนทนาใหม่/u);
});

test('account switch during identity lookup discards the old account history and pending prompt', async () => {
  let activeUserId = 'teacher-a';
  let holdIdentity = false;
  let resolveIdentity;
  const fixture = makePanelHarness({
    getSession: () => holdIdentity
      ? new Promise(resolve => { resolveIdentity = resolve; })
      : Promise.resolve({ data: { session: { access_token: `token-${activeUserId}`, user: { id: activeUserId } } } })
  });
  fixture.window.openClassKruAi();

  fixture.elements['ck-ai-input'].value = 'บริบทส่วนตัวจากบัญชีเอ';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 10 && fixture.elements['ck-ai-history'].children.at(-1)?.children[0]?.textContent !== 'คำตอบจาก API แล้วค่ะ'; index++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(fixture.fetchCalls(), 1);

  const fetchesBeforePendingSend = fixture.fetchCalls();
  holdIdentity = true;
  fixture.elements['ck-ai-input'].value = 'ข้อความรอส่งจากบัญชีเอ';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof resolveIdentity, 'function');

  activeUserId = 'teacher-b';
  fixture.setCurrentAccount(activeUserId);
  fixture.elements['ck-ai-input'].value = 'ร่างใหม่ของบัญชีบี';
  fixture.elements['ck-ai-input'].fire('input');
  resolveIdentity({ data: { session: { access_token: 'token-teacher-b', user: { id: 'teacher-b' } } } });
  await waitForIdle(fixture);

  assert.equal(fixture.fetchCalls(), fetchesBeforePendingSend);
  assert.equal(fixture.fetchBodies.length, fetchesBeforePendingSend);
  assert.equal(fixture.elements['ck-ai-input'].value, 'ร่างใหม่ของบัญชีบี');
  assert.match(fixture.elements['ck-ai-status'].textContent, /บัญชีเปลี่ยน/u);
  const visibleMessages = fixture.elements['ck-ai-history'].children.map(item => item.children[0]?.textContent || '').join(' ');
  assert.doesNotMatch(visibleMessages, /บริบทส่วนตัวจากบัญชีเอ|ข้อความรอส่งจากบัญชีเอ/u);
  assert.match(visibleMessages, /สวัสดีค่ะ/u);
});

test('collapsing during an API request preserves the draft, history, and in-flight reply', async () => {
  let releaseResponse;
  const fixture = makePanelHarness({ fetch: () => new Promise(resolve => {
    releaseResponse = () => resolve({ ok: true, json: async () => ({ reply: 'คำตอบมาถึงหลังย่อแผงแล้วค่ะ', action: null, readIntent: null }) });
  }) });
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'ช่วยอธิบายหัวข้อนี้';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 10 && !releaseResponse; index++) await new Promise(resolve => setImmediate(resolve));
  fixture.elements['ck-ai-input'].value = 'ร่างคำถามถัดไป';
  fixture.elements['ck-ai-input'].fire('input');
  fixture.elements['ck-ai-minimize'].fire('click');
  assert.equal(fixture.elements['ck-ai-panel'].hidden, true);
  releaseResponse();
  for (let index = 0; index < 10 && !fixture.elements['ck-ai-history'].children.at(-1)?.children[0]?.textContent.includes('มาถึงหลังย่อ'); index++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(fixture.elements['ck-ai-panel'].hidden, true);
  assert.equal(fixture.elements['classkru-ai-launcher'].getAttribute('aria-expanded'), 'false');
  assert.equal(fixture.elements['ck-ai-input'].value, 'ร่างคำถามถัดไป');
  assert.match(fixture.elements['ck-ai-history'].children.at(-1).children[0].textContent, /คำตอบมาถึงหลังย่อ/);
});

test('guided add-student asks for a room locally, then composes after verified navigation', async () => {
  let currentScreen = 'dashboard';
  let currentClassId = null;
  const actions = {
    context: () => ({ screen: currentScreen, hasSelectedClass: Boolean(currentClassId) }),
    providerContext: () => ({ screen: currentScreen, hasSelectedClass: Boolean(currentClassId) }),
    currentClassId: () => currentClassId,
    sanitizeForProvider: value => value,
    handleLocal: () => assert.fail('natural-language reads must not be handled by local regexes'),
    hideGuide() {},
    executeModelAction: async (_action, options) => {
      if (!options.classId) return {
        toolResult: { kind: 'navigation_result', status: 'blocked', target: 'add_student', screen: 'dashboard', guided: false, guidance: null, classLabel: null, reason: 'class_selection_required' },
        choices: [{ label: 'คณิตศาสตร์ · ม.3/1 · ปีการศึกษา 2569', classId: 'class-math', kind: 'navigation', run: async () => {
          currentScreen = 'students'; currentClassId = 'class-math';
          return {
            toolResult: { kind: 'navigation_result', status: 'verified', target: 'add_student', screen: 'students', guided: true, guidance: 'add-control', classLabel: 'คณิตศาสตร์ · ม.3/1 · ปีการศึกษา 2569', reason: null },
            localClassId: currentClassId,
            navigation: { ok: true, guided: true, guidance: 'add-control', screen: currentScreen, classId: currentClassId }
          };
        } }]
      };
      throw new Error('unexpected room selection');
    },
    renderToolReply: value => value,
    execute: async () => ({ ok: false }),
    registry: async () => new Map()
  };
  const fixture = makePanelHarness({ actions, fetch: async (_url, request) => {
    const body = JSON.parse(request.body);
    fixture.fetchBodies.push(body);
    return { ok: true, json: async () => body.mode === 'compose'
      ? { reply: 'เลือกห้อง หรือเปิดรายชื่อนักเรียนที่ยืนยันแล้วค่ะ {{routeStatus}}', action: null, readIntent: null, conversationId: body.conversationId || '00000000-0000-4000-8000-000000000002', continuationToken: 'signed-test-continuation' }
      : { reply: 'กำลังเปิดแบบมีคำแนะนำค่ะ', action: { type: 'navigate', target: 'add_student', highlight: true }, readIntent: null, conversationId: body.conversationId || '00000000-0000-4000-8000-000000000002', continuationToken: 'signed-test-continuation' } };
  } });
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'เพิ่มนักเรียนยังไง?';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 10 && !fixture.elements['ck-ai-history'].children.at(-1)?.children[1]; index++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(fixture.fetchBodies.length, 1);
  const choiceButton = fixture.elements['ck-ai-history'].children.at(-1).children[1].children[0];
  choiceButton.fire('click');
  for (let index = 0; index < 20 && fixture.fetchBodies.length < 2; index++) await new Promise(resolve => setImmediate(resolve));
  for (let index = 0; index < 20 && !fixture.elements['ck-ai-panel'].hidden; index++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(fixture.fetchBodies.length, 2);
  assert.equal(fixture.fetchBodies[1].mode, 'compose');
  assert.equal(fixture.fetchBodies[1].toolResult.status, 'verified');
  assert.equal(fixture.fetchBodies[1].toolResult.target, 'add_student');
  assert.equal(fixture.fetchBodies[1].continuationToken, 'signed-test-continuation');
  assert.equal(fixture.elements['ck-ai-panel'].hidden, true);
  assert.equal(currentScreen, 'students');
  assert.equal(currentClassId, 'class-math');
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

test('the whole turn deadline releases Send when Supabase getSession never resolves', async () => {
  const fixture = makePanelHarness({ getSession: () => new Promise(() => {}) });
  fixture.useShortTurnTimeout(20);
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'ช่วยแนะนำกิจกรรม';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await delay(60);
  assert.equal(fixture.fetchCalls(), 0);
  assert.equal(fixture.elements['ck-ai-send'].textContent, 'ส่ง');
  assert.equal(fixture.elements['ck-ai-send'].disabled, false);
  assert.equal(fixture.elements['ck-ai-input'].value, 'ช่วยแนะนำกิจกรรม');
  assert.match(fixture.elements['ck-ai-status'].textContent, /หยุดรอคำตอบ/);
});

test('timeout preserves a newly typed draft and late fetch completion cannot affect a newer turn', async () => {
  let calls = 0;
  let releaseOldFetch;
  const fixture = makePanelHarness({ fetch: (_url, request) => {
    const body = JSON.parse(request.body);
    fixture.fetchBodies.push(body);
    calls++;
    if (calls === 1) return new Promise(resolve => {
      releaseOldFetch = () => resolve({ ok: true, json: async () => ({
        reply: 'คำตอบเก่ามาช้า', action: null, conversationId: body.conversationId,
        continuationToken: 'old-continuation', provider: 'openrouter', modelId: 'model-x', tokenUsage: { total_tokens: 100 }
      }) });
    });
    return Promise.resolve({ ok: true, json: async () => ({
      reply: 'คำตอบใหม่สำเร็จ', action: null, conversationId: body.conversationId,
      continuationToken: 'new-continuation', provider: 'openrouter', modelId: 'model-x', tokenUsage: { total_tokens: 7 }
    }) });
  } });
  fixture.useShortTurnTimeout(25);
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'คำถามเก่าที่ช้า';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 10 && !releaseOldFetch; index++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof releaseOldFetch, 'function');
  fixture.elements['ck-ai-input'].value = 'ร่างที่พิมพ์ระหว่างรอ';
  fixture.elements['ck-ai-input'].fire('input');
  await delay(60);
  assert.equal(fixture.elements['ck-ai-input'].value, 'ร่างที่พิมพ์ระหว่างรอ');
  assert.match(fixture.elements['ck-ai-status'].textContent, /หยุดรอคำตอบ/);

  fixture.elements['ck-ai-input'].value = 'คำถามใหม่';
  fixture.elements['ck-ai-input'].fire('input');
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await waitForIdle(fixture);
  assert.equal(fixture.fetchBodies[1].continuationToken, undefined);
  releaseOldFetch();
  await delay(10);
  const visible = fixture.elements['ck-ai-history'].children.map(item => item.children[0]?.textContent || '').join(' ');
  assert.match(visible, /คำตอบใหม่สำเร็จ/);
  assert.doesNotMatch(visible, /คำตอบเก่ามาช้า/);
  assert.match(fixture.elements['ck-ai-token-total'].textContent, /7 tokens/);
  assert.doesNotMatch(fixture.elements['ck-ai-token-total'].textContent, /107 tokens/);
  assert.equal(fixture.elements['ck-ai-send'].textContent, 'ส่ง');
});

test('a stalled response body is bounded by the same whole-turn deadline', async () => {
  const fixture = makePanelHarness({ fetch: async () => ({ ok: true, json: () => new Promise(() => {}) }) });
  fixture.useShortTurnTimeout(20);
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'คำถามที่ body ไม่จบ';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await delay(60);
  assert.equal(fixture.elements['ck-ai-input'].value, 'คำถามที่ body ไม่จบ');
  assert.match(fixture.elements['ck-ai-status'].textContent, /หยุดรอคำตอบ/);
  assert.equal(fixture.elements['ck-ai-send'].textContent, 'ส่ง');
});

test('a stalled compose phase cannot leave the turn busy after interpretation and local read', async () => {
  const intent = { metric: 'grade_count', scope: 'selected_class', grade: '3', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null };
  let calls = 0;
  const actions = {
    context: () => ({ screen: 'scores', hasSelectedClass: true }),
    providerContext: () => ({ screen: 'scores', hasSelectedClass: true }),
    currentClassId: () => 'room-3-1', sanitizeForProvider: value => value,
    executeReadIntent: () => ({ toolResult: { kind: 'classroom_read', metric: 'grade_count', status: 'ok', scope: 'selected_class', count: 2, total: 4, grade: '3' }, localClassId: 'room-3-1' }),
    renderToolReply: value => value, hideGuide() {}
  };
  const fixture = makePanelHarness({ actions, fetch: (_url, request) => {
    calls++;
    if (calls === 1) return Promise.resolve({ ok: true, json: async () => ({
      reply: '', action: null, readIntent: intent, conversationId: 'conversation-read', continuationToken: 'read-token'
    }) });
    return new Promise(() => {});
  } });
  fixture.useShortTurnTimeout(25);
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'ห้องนี้มีเกรด 3 กี่คน';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await delay(60);
  assert.equal(calls, 2);
  assert.equal(fixture.elements['ck-ai-input'].value, 'ห้องนี้มีเกรด 3 กี่คน');
  assert.match(fixture.elements['ck-ai-status'].textContent, /หยุดรอคำตอบ/);
  assert.doesNotMatch(fixture.elements['ck-ai-history'].children.map(item => item.children[0]?.textContent || '').join(' '), /เรียบเรียงเสร็จ/);
  assert.equal(fixture.elements['ck-ai-send'].textContent, 'ส่ง');
});

test('a stalled room choice is bounded and cannot compose after its late result', async () => {
  const intent = { metric: 'grade_count', scope: 'selected_class', grade: '3', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null };
  let calls = 0;
  let releaseChoice;
  const actions = {
    context: () => ({ screen: 'scores', hasSelectedClass: false }),
    providerContext: () => ({ screen: 'scores', hasSelectedClass: false }),
    currentClassId: () => null, sanitizeForProvider: value => value,
    executeReadIntent: () => ({
      toolResult: { kind: 'classroom_read', metric: 'grade_count', status: 'blocked', reason: 'class_selection_required' },
      choices: [{ label: 'คณิตศาสตร์ · ม.3/1', classId: 'room-3-1', run: () => new Promise(resolve => { releaseChoice = resolve; }) }]
    }),
    renderToolReply: value => value, hideGuide() {}
  };
  const fixture = makePanelHarness({ actions, fetch: async (_url, request) => {
    calls++;
    const body = JSON.parse(request.body);
    return { ok: true, json: async () => body.mode === 'compose'
      ? { reply: 'เลือกห้องเรียนก่อนค่ะ', action: null, readIntent: null, conversationId: 'conversation-choice', continuationToken: 'choice-token' }
      : { reply: '', action: null, readIntent: intent, conversationId: 'conversation-choice', continuationToken: 'choice-token' } };
  } });
  fixture.useShortTurnTimeout(25);
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'เกรด 3 กี่คน';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 20 && !fixture.elements['ck-ai-history'].children.at(-1)?.children[1]?.children[0]; index++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  const choiceButton = fixture.elements['ck-ai-history'].children.at(-1).children[1].children[0];
  choiceButton.fire('click');
  for (let index = 0; index < 10 && !releaseChoice; index++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof releaseChoice, 'function');
  await delay(60);
  assert.match(fixture.elements['ck-ai-status'].textContent, /หยุดรอ กดถาม/);
  assert.equal(fixture.elements['ck-ai-send'].textContent, 'ส่ง');
  assert.equal(calls, 1);
  releaseChoice({ reply: 'ผลเลือกห้องมาช้า', toolResult: {} });
  await delay(10);
  assert.equal(calls, 1);
  assert.doesNotMatch(fixture.elements['ck-ai-history'].children.map(item => item.children[0]?.textContent || '').join(' '), /ผลเลือกห้องมาช้า/);
});

test('cancelling a model navigation prevents a late registry result from navigating', async () => {
  let releaseRegistry;
  const { actions, navigationCalls } = makeActions({
    readiness: { ready: true },
    registryFetch: () => new Promise(resolve => { releaseRegistry = () => resolve({ ok: true, json: async () => actionRegistry }); })
  });
  const fixture = makePanelHarness({ actions, fetch: async () => ({ ok: true, json: async () => ({
    reply: 'กำลังเปิดตารางสอนค่ะ', action: { type: 'navigate', target: 'timetable' }, readIntent: null,
    conversationId: 'conversation-route', continuationToken: 'route-token'
  }) }) });
  fixture.useShortTurnTimeout(5000);
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'พาไปตารางสอน';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 50 && !releaseRegistry; index++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof releaseRegistry, 'function', fixture.elements['ck-ai-status'].textContent);
  assert.equal(fixture.elements['ck-ai-input'].value, '');
  fixture.elements['ck-ai-send'].fire('click', { preventDefault() {} });
  assert.equal(fixture.elements['ck-ai-send'].textContent, 'ส่ง');
  assert.equal(fixture.elements['ck-ai-input'].value, 'พาไปตารางสอน');
  assert.match(fixture.elements['ck-ai-status'].textContent, /หยุดรอแล้ว/);
  assert.equal(navigationCalls.length, 0);
  releaseRegistry();
  await delay(10);
  assert.equal(navigationCalls.length, 0);
  assert.match(fixture.elements['ck-ai-status'].textContent, /หยุดรอแล้ว/);
});

test('deleting all memory cancels a pending navigation before a delayed registry can act', async () => {
  let releaseRegistry;
  const { actions, navigationCalls } = makeActions({
    readiness: { ready: true },
    registryFetch: () => new Promise(resolve => { releaseRegistry = () => resolve({ ok: true, json: async () => actionRegistry }); })
  });
  const fixture = makePanelHarness({ actions, fetch: async (_url, request) => {
    const body = JSON.parse(request.body);
    return { ok: true, json: async () => ({
      reply: 'กำลังตรวจเส้นทางค่ะ', action: { type: 'navigate', target: 'timetable' }, readIntent: null,
      conversationId: body.conversationId, continuationToken: 'pending-navigation-token'
    }) };
  } });
  fixture.useShortTurnTimeout(5000);
  fixture.store.set('classkru_ai_memory_v1:teacher-a', JSON.stringify({ version: 1, updatedAt: Date.now(), preferences: [], recent: [] }));
  fixture.window.openClassKruAi();
  await new Promise(resolve => setImmediate(resolve));
  fixture.elements['ck-ai-input'].value = 'พาไปตารางสอน';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 30 && !releaseRegistry; index++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof releaseRegistry, 'function');
  assert.equal(navigationCalls.length, 0);

  fixture.elements['ck-ai-memory-open'].fire('click');
  await new Promise(resolve => setImmediate(resolve));
  fixture.elements['ck-ai-memory-delete'].fire('click');
  assert.equal(fixture.store.has('classkru_ai_memory_v1:teacher-a'), false);
  assert.equal(fixture.elements['ck-ai-history'].children.length, 0);
  assert.equal(fixture.elements['ck-ai-send'].textContent, 'ส่ง');

  releaseRegistry();
  await delay(10);
  assert.equal(navigationCalls.length, 0);
  assert.equal(fixture.elements['ck-ai-history'].children.length, 0);
});

test('Enter cancels the active turn and preserves a draft typed while it was running', async () => {
  let releaseFetch;
  const fixture = makePanelHarness({ fetch: () => new Promise(resolve => { releaseFetch = resolve; }) });
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'คำถามที่กำลังส่ง';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 20 && !releaseFetch; index++) await new Promise(resolve => setImmediate(resolve));
  fixture.elements['ck-ai-input'].value = 'ร่างใหม่ที่ยังไม่ส่ง';
  fixture.elements['ck-ai-input'].fire('input');
  fixture.elements['ck-ai-input'].fire('keydown', { key: 'Enter', shiftKey: false, preventDefault() {} });
  assert.equal(fixture.elements['ck-ai-send'].textContent, 'ส่ง');
  assert.equal(fixture.elements['ck-ai-input'].value, 'ร่างใหม่ที่ยังไม่ส่ง');
  assert.match(fixture.elements['ck-ai-status'].textContent, /หยุดรอแล้ว/);
  releaseFetch({ ok: true, json: async () => ({ reply: 'คำตอบที่มาช้า', action: null }) });
  await delay(10);
  const visible = fixture.elements['ck-ai-history'].children.map(item => item.children[0]?.textContent || '').join(' ');
  assert.doesNotMatch(visible, /คำตอบที่มาช้า/);
});

test('memory is account-scoped and capped to short recent history', async () => {
  const fixture = makePanelHarness();
  const { window, elements, store } = fixture;
  window.openClassKruAi();
  elements['ck-ai-input'].value = 'จำไว้ว่า ชอบตอบสั้น';
  elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fixture.fetchCalls(), 1, 'a natural-language memory request still goes through the API');
  assert.deepEqual(JSON.parse(store.get('classkru_ai_memory_v1:teacher-a')).preferences, []);
  elements['ck-ai-memory-open'].fire('click');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(elements['ck-ai-memory-dialog'].hidden, false);
  elements['ck-ai-memory-preferences'].value = 'ชอบตอบสั้น';
  elements['ck-ai-memory-save'].fire('click');
  assert.deepEqual(JSON.parse(store.get('classkru_ai_memory_v1:teacher-a')).preferences, ['ชอบตอบสั้น']);
  elements['ck-ai-memory-preferences'].value = 'ใช้ภาษาไทย';
  elements['ck-ai-memory-save'].fire('click');
  assert.deepEqual(JSON.parse(JSON.stringify(JSON.parse(store.get('classkru_ai_memory_v1:teacher-a')).preferences)), ['ใช้ภาษาไทย']);
  elements['ck-ai-memory-delete'].fire('click');
  assert.equal(store.has('classkru_ai_memory_v1:teacher-a'), false);
});

test('explicit memory controls reject room-like preferences with Thai or full-width numerals', async () => {
  const fixture = makePanelHarness();
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-memory-open'].fire('click');
  fixture.elements['ck-ai-memory-preferences'].value = 'อยากให้เรียกห้อง ม.๓/๒';
  fixture.elements['ck-ai-memory-save'].fire('click');
  assert.match(fixture.elements['ck-ai-memory-status'].textContent, /ไม่รวมข้อมูลนักเรียน/);
  fixture.elements['ck-ai-memory-preferences'].value = 'อยากให้เรียกห้อง Ｍ．３／２';
  fixture.elements['ck-ai-memory-save'].fire('click');
  assert.equal(fixture.store.has('classkru_ai_memory_v1:teacher-a'), false);
});

test('read intent goes through the API, uses a structured local result, then returns to the API for wording', async () => {
  const gradeIntent = { metric: 'grade_count', scope: 'selected_class', grade: '3', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null };
  const executed = [];
  const actions = {
    context: () => ({ screen: 'scores', hasSelectedClass: true }),
    providerContext: () => ({ screen: 'scores', hasSelectedClass: true }),
    currentClassId: () => 'room-3-1',
    sanitizeForProvider: value => value,
    handleLocal: () => assert.fail('natural-language reads must not be handled by local regexes'),
    executeReadIntent: intent => {
      executed.push(intent);
      return { toolResult: { kind: 'classroom_read', metric: 'grade_count', status: 'ok', scope: 'selected_class', classLabel: 'คณิตศาสตร์ · ม.3/1 · ปีการศึกษา 2569', academicYear: 2569, date: null, grade: '3', attendanceStatus: '', count: 2, total: 4, complete: 3, incomplete: 1, items: 2, recorded: 5, missing: 3, membershipsMayOverlap: false, source: 'account', reason: null }, localClassId: 'room-3-1' };
    },
    renderToolReply: template => template.replace('{{class}}', 'คณิตศาสตร์ · ม.3/1 · ปีการศึกษา 2569').replace('{{grade}}', '3').replace('{{count}}', '2'),
    hideGuide() {}
  };
  const fixture = makePanelHarness({ actions, fetch: async (_url, request) => {
    const body = JSON.parse(request.body);
    fixture.fetchBodies.push(body);
    return { ok: true, json: async () => body.mode === 'compose'
      ? { reply: '{{class}} มีผู้ได้เกรด {{grade}} จำนวน {{count}} คนค่ะ', action: null, readIntent: null, conversationId: body.conversationId || '00000000-0000-4000-8000-000000000003', continuationToken: 'signed-test-continuation' }
      : { reply: '', action: null, readIntent: gradeIntent, conversationId: body.conversationId || '00000000-0000-4000-8000-000000000003', continuationToken: 'signed-test-continuation' } };
  } });
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'ห้องนี้มีเกรด๓ กี่คน';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fixture.fetchBodies.length, 2);
  assert.equal(fixture.fetchBodies[0].message, 'ห้องนี้มีเกรด๓ กี่คน');
  assert.equal(fixture.fetchBodies[1].mode, 'compose');
  assert.equal(fixture.fetchBodies[1].continuationToken, 'signed-test-continuation');
  assert.equal(fixture.fetchBodies[1].toolResult.metric, 'grade_count');
  assert.equal(fixture.fetchBodies[1].toolResult.count, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(executed)), [gradeIntent]);
  assert.match(fixture.elements['ck-ai-history'].children.at(-1).children[0].textContent, /ได้เกรด 3 จำนวน 2 คน/);
  const renderedHistory = fixture.elements['ck-ai-history'].children.map(item => item.children[0]?.textContent || '').join('\n');
  assert.doesNotMatch(renderedHistory, /กำลังตรวจข้อมูล/);
  assert.equal(fixture.store.has('classkru_ai_memory_v1:teacher-a'), false);
});

test('selected attendance date is bound to in-flight interpretation before local reads', async () => {
  let selectedDate = '2026-12-02';
  let readCalls = 0;
  let releaseResponse;
  const context = () => ({ screen: 'checkin', hasSelectedClass: true, academicYear: 2569, today: '2026-12-03', selectedAttendanceDate: selectedDate });
  const actions = {
    context,
    providerContext: () => context(),
    currentClassId: () => 'class-math-3-1',
    sanitizeForProvider: value => value,
    handleLocal: () => assert.fail('natural-language attendance reads must go through the API'),
    executeReadIntent: () => { readCalls++; return { toolResult: {}, localClassId: null }; },
    renderToolReply: value => value,
    hideGuide() {}
  };
  const fixture = makePanelHarness({ actions, fetch: () => new Promise(resolve => {
    releaseResponse = () => resolve({ ok: true, json: async () => ({
      reply: 'กำลังตรวจค่ะ', action: null,
      readIntent: { metric: 'attendance_count', scope: 'selected_class', grade: '', attendanceStatus: 'absent', date: 'selected', granularity: 'day', academicYear: null },
      conversationId: '00000000-0000-4000-8000-000000000004', continuationToken: 'signed-test-continuation'
    }) });
  }) });
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'วันนี้ห้องนี้ขาดกี่คน';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 10 && !releaseResponse; index++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof releaseResponse, 'function');
  selectedDate = '2026-12-03';
  releaseResponse();
  for (let index = 0; index < 10 && !fixture.elements['ck-ai-status'].textContent.includes('เปลี่ยนระหว่างประมวลผล'); index++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(readCalls, 0);
  assert.match(fixture.elements['ck-ai-status'].textContent, /เปลี่ยนระหว่างประมวลผล/);
});

test('provider timeout stays honest and offers only explicit local shortcuts', async () => {
  const fixture = makePanelHarness({ fetch: async () => ({ ok: false, json: async () => ({ error: 'provider_timeout' }) }) });
  fixture.window.openClassKruAi();
  fixture.elements['ck-ai-input'].value = 'ช่วยอธิบายเรื่องที่ยังไม่รองรับ';
  fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
  for (let index = 0; index < 10 && !fixture.elements['ck-ai-status'].textContent.includes('เวลานานเกินไป'); index++) {
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.match(fixture.elements['ck-ai-status'].textContent, /เวลานานเกินไป/);
  const fallback = fixture.elements['ck-ai-history'].children.at(-1);
  assert.match(fallback.children[0].textContent, /ยังติดต่อ AI ไม่ได้/);
  assert.equal(fallback.children[1].children.length, 2);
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

test('guided choices retain the metric, require navigation confirmation and accept typed options', async () => {
  let screen = 'dashboard';
  let selected = null;
  let navigations = 0;
  const actions = {
    context: () => ({ screen }), currentClassId: () => selected, sanitizeForProvider: value => value, hideGuide() {},
    guidedRooms: () => ({ ok: true, rooms: [{ id: 'thai', label: 'ภาษาไทย · ป.3/1', identity: 'thai-identity' }] }),
    guidedOverview: (metric, _user, id) => ({ ok: true, metric, label: id || 'ทุกห้อง', total: 7, rooms: 1 }),
    executeModelAction: async (_action, options) => {
      navigations++;
      screen = 'checkin';
      selected = options.classId;
      return { navigation: { ok: true, screen, classId: selected } };
    }
  };
  const fixture = makePanelHarness({ actions });
  fixture.window.openClassKruAi();
  await new Promise(resolve => setImmediate(resolve));
  async function type(value) {
    fixture.elements['ck-ai-input'].value = value;
    fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
    await waitForIdle(fixture);
  }
  await type('ดูข้อมูลห้องเรียน');
  await type('จำนวนนักเรียน');
  await type('ทุกห้อง');
  assert.match(fixture.elements['ck-ai-history'].children.at(-1).children[0].textContent, /7 รายการ/);
  await type('เช็คชื่อ');
  await type('เช็กชื่อด้วย QR');
  await type('ภาษาไทย · ป.3/1');
  assert.equal(navigations, 0);
  await type('เปิดหน้าเช็กชื่อ · ยืนยัน');
  assert.equal(navigations, 1);
  assert.equal(selected, 'thai');
  assert.equal(fixture.elements['ck-ai-panel'].hidden, true);
  assert.equal(fixture.fetchCalls(), 0);
});

test('model-requested check-in asks for mode and room before any navigation', async () => {
  let navigations = 0;
  let screen = 'dashboard';
  let selected = null;
  const actions = {
    context: () => ({ screen }), currentClassId: () => selected, sanitizeForProvider: value => value,
    guidedRooms: (_user, query) => ({ ok: true, rooms: query.includes('ภาษาไทย') ? [{ id: 'thai', label: 'ภาษาไทย · ป.3/1', identity: 'thai-identity' }] : [] }),
    executeModelAction: async (_action, options) => {
      navigations++;
      selected = options.classId;
      screen = 'checkin';
      return { navigation: { ok: true, screen, classId: selected } };
    },
    hideGuide() {}
  };
  const fixture = makePanelHarness({ actions, fetch: async () => ({ ok: true, json: async () => ({
    reply: 'กำลังตรวจค่ะ', action: { type: 'navigate', target: 'checkin', highlight: true }, readIntent: null,
    conversationId: '00000000-0000-4000-8000-000000000001', continuationToken: 'signed'
  }) }) });
  fixture.window.openClassKruAi();
  await new Promise(resolve => setImmediate(resolve));
  async function type(value) {
    fixture.elements['ck-ai-input'].value = value;
    fixture.elements['ck-ai-form'].fire('submit', { preventDefault() {} });
    await waitForIdle(fixture);
  }
  await type('พาไปเช็กชื่อ ภาษาไทย');
  await type('เช็กชื่อปกติ');
  await type('ภาษาไทย · ป.3/1');
  assert.equal(navigations, 0);
  await type('เปิดหน้าเช็กชื่อ · ยืนยัน');
  assert.equal(navigations, 1);
  assert.equal(selected, 'thai');
});
