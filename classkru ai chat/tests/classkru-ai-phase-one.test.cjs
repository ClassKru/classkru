'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const actionRegistry = require('../assets/classkru-ai-actions.json');

function element() {
  return { style: {}, hidden: true, isConnected: false, append() {}, addEventListener() {}, setAttribute() {} };
}

function makeActions({ classes = [], screen = 'dashboard', hash, readiness = { ready: true, source: 'account' }, fetchImpl } = {}) {
  const appState = { activeWebScreen: screen, classes };
  const location = { hash: hash || `#${screen}` };
  const navigationCalls = [];
  const window = { addEventListener() {}, ClassKruAiDataBridge: { readiness: () => readiness } };
  const document = { createElement: element, body: { append() {} }, querySelector: () => null };
  const source = fs.readFileSync(path.join(__dirname, '../frontend/js/classkru-ai-actions.js'), 'utf8');
  vm.runInNewContext(source, {
    document, window, appState, location,
    fetch: fetchImpl || (async () => ({ ok: true, json: async () => actionRegistry })),
    navigateToWebScreen: (nextScreen, classId) => {
      navigationCalls.push({ screen: nextScreen, classId: classId || null });
      appState.activeWebScreen = nextScreen;
      location.hash = classId ? `#${nextScreen}:${classId}` : `#${nextScreen}`;
    },
    getCurrentThaiAcademicYear: () => 2569,
    getScreenFromHash: () => String(location.hash).replace(/^#/, '').split(':')[0],
    cancelAnimationFrame() {}, requestAnimationFrame() {}, matchMedia: () => ({ matches: false })
  });
  return { actions: window.ClassKruAiActions, appState, location, navigationCalls };
}

function room(id, subject, className, academicYear, students, scores = undefined, gradeLevel = undefined) {
  return { id, subject, className, academicYear, gradeLevel, students, scores };
}

const classes = [
  room('room-math-69', 'คณิตศาสตร์', 'ม.3/2', 2569, [{ id: 'student-secret-a' }, { id: 'student-secret-b' }]),
  room('room-science-69', 'วิทยาศาสตร์', 'ม.3/2', 2569, [{ id: 'student-secret-b' }, { id: 'student-secret-c' }]),
  room('room-math-68', 'คณิตศาสตร์', 'ม.3/2', 2568, [{ id: 'student-secret-old' }]),
  room('room-primary-69', 'วิทยาศาสตร์', 'ป.3/2', 2569, [{ id: 'student-secret-p' }])
];

async function finish(actions, intent) {
  assert.equal(intent.handled, true);
  return intent.pending ? actions.finish(intent.pending) : intent;
}

test('loading and owner mismatch are not reported as zero; a ready empty snapshot can report zero', async () => {
  const loading = makeActions({ readiness: { ready: false, reason: 'loading' } });
  const loadingReply = await finish(loading.actions, loading.actions.handleLocal('มีห้องเรียนกี่ห้อง', 'teacher-a'));
  assert.match(loadingReply.reply, /กำลังโหลด/);
  assert.doesNotMatch(loadingReply.reply, /0 ห้อง/);

  const wrongOwner = makeActions({ readiness: { ready: false, reason: 'owner_mismatch' } });
  const ownerReply = await finish(wrongOwner.actions, wrongOwner.actions.handleLocal('มีห้องเรียนกี่ห้อง', 'teacher-b'));
  assert.match(ownerReply.reply, /เจ้าของข้อมูล/);
  assert.doesNotMatch(ownerReply.reply, /0 ห้อง/);

  const empty = makeActions({ classes: [] });
  const zeroReply = await finish(empty.actions, empty.actions.handleLocal('มีห้องเรียนกี่ห้อง', 'teacher-a'));
  assert.match(zeroReply.reply, /ปีการศึกษา 2569 มี 0 ห้อง/);
});

test('room and subject overview uses the visible academic year and counts memberships, not unique students', async () => {
  const { actions, appState } = makeActions({ classes });
  const total = await finish(actions, actions.handleLocal('นักเรียนที่สอนทั้งหมดกี่คน', 'teacher-a'));
  assert.match(total.reply, /ปีการศึกษา 2569 มี 5 รายชื่อสมาชิกใน 3 ห้อง/);
  assert.match(total.reply, /อาจซ้ำข้ามวิชา/);
  assert.doesNotMatch(total.reply, /student-secret/);
  assert.equal(appState.activeWebScreen, 'dashboard');

  const overview = await finish(actions, actions.handleLocal('ฉันสอนวิชาอะไรบ้าง', 'teacher-a'));
  assert.match(overview.reply, /คณิตศาสตร์ ม.3\/2/);
  assert.match(overview.reply, /วิทยาศาสตร์ ป.3\/2/);
  assert.doesNotMatch(overview.reply, /2568/);
});

test('a named room count never falls back to the current room; an unscoped count offers room and year choices', async () => {
  const { actions, appState } = makeActions({ classes, screen: 'students', hash: '#students:room-math-69' });
  const named = actions.handleLocal('นักเรียน ม.3/2 มีกี่คน', 'teacher-a');
  assert.equal(named.handled, true);
  assert.equal(named.options.length, 3);
  assert.equal(appState.activeWebScreen, 'students');

  const vague = actions.handleLocal('มีกี่คน', 'teacher-a');
  assert.equal(vague.handled, true);
  assert.match(vague.reply, /ห้องใด หรือภาพรวมปีการศึกษา 2569/);
  assert.equal(vague.options[0].label, 'ภาพรวมปีการศึกษา 2569');
  assert.equal(vague.options.length, 4);
});

test('Thai-digit room resolution offers duplicate subjects/years and navigates only the selected exact room', async () => {
  const { actions, appState, location, navigationCalls } = makeActions({ classes });
  const duplicate = actions.handleLocal('พาไปคะแนน ม.๓/๒', 'teacher-a');
  assert.equal(duplicate.handled, true);
  assert.equal(duplicate.options.length, 3);
  assert.ok(duplicate.options.some(option => option.label.includes('คณิตศาสตร์') && option.label.includes('2568')));
  assert.ok(duplicate.options.some(option => option.label.includes('วิทยาศาสตร์') && option.label.includes('2569')));
  assert.equal(navigationCalls.length, 0);

  const named = actions.handleLocal('พาไปคะแนน วิทยาศาสตร์ ม.๓/๒ ปีการศึกษา 2569', 'teacher-a');
  assert.equal(named.handled, true);
  const result = await actions.finish(named.pending);
  assert.match(result.reply, /เปิดหน้าคะแนน/);
  assert.match(result.reply, /วิทยาศาสตร์ · ม.3\/2 · ปีการศึกษา 2569 มีนักเรียน 2 คน/);
  assert.deepEqual(navigationCalls, [{ screen: 'scores', classId: 'room-science-69' }]);
  assert.equal(appState.activeWebScreen, 'scores');
  assert.equal(location.hash, '#scores:room-science-69');
  assert.equal(actions.currentClassId(), 'room-science-69');
  assert.doesNotMatch(result.reply, /student-secret/);
});

test('simple registered navigation remains available locally when no model is needed', async () => {
  const { actions, appState, location } = makeActions({ classes });
  const result = await finish(actions, actions.handleLocal('พาไปหน้าตารางสอน', 'teacher-a'));
  assert.match(result.reply, /เปิดหน้าตารางสอนแล้ว/);
  assert.equal(appState.activeWebScreen, 'timetable');
  assert.equal(location.hash, '#timetable');
});

test('an old hidden swipe class is ignored and an explicit unmatched room never falls back to it', async () => {
  const appState = { activeWebScreen: 'dashboard', classes };
  const location = { hash: '#dashboard' };
  const window = { addEventListener() {}, ClassKruAiDataBridge: { readiness: () => ({ ready: true, source: 'account' }) } };
  const document = { createElement: element, body: { append() {} }, querySelector: () => null };
  const source = fs.readFileSync(path.join(__dirname, '../frontend/js/classkru-ai-actions.js'), 'utf8');
  vm.runInNewContext(source, {
    document, window, appState, location, swipeClassId: 'room-math-69', scoreCurrentClassId: 'room-math-69', currentClassId: 'room-math-69',
    fetch: async () => ({ ok: true, json: async () => actionRegistry }),
    navigateToWebScreen: () => assert.fail('must not navigate'),
    getCurrentThaiAcademicYear: () => 2569, cancelAnimationFrame() {}, requestAnimationFrame() {}, matchMedia: () => ({ matches: false })
  });
  const query = window.ClassKruAiActions.handleLocal('พาไปคะแนน ม.6/1 ปีการศึกษา 2569', 'teacher-a');
  assert.equal(query.handled, true);
  assert.match(query.reply, /ไม่พบห้อง/);
  assert.equal(window.ClassKruAiActions.currentClassId(), null);
});

test('score summary treats zero as recorded, empty/null as missing, and no items as no score list', async () => {
  const scored = room('room-score', 'วิทยาศาสตร์', 'ม.3/2', 2569, [{ id: 's1' }, { id: 's2' }], {
    items: [{ id: 'work-1', max: 10 }, { id: 'work-2', max: 20 }],
    marks: { 'work-1': { s1: 0, s2: null }, 'work-2': { s1: 5, s2: '' } }
  });
  const fixture = makeActions({ classes: [scored], screen: 'scores', hash: '#scores:room-score' });
  const scoreResult = await finish(fixture.actions, fixture.actions.handleLocal('สรุปคะแนนห้องนี้', 'teacher-a'));
  assert.match(scoreResult.reply, /2 งาน/);
  assert.match(scoreResult.reply, /คะแนนครบ 1 คน/);
  assert.match(scoreResult.reply, /ยังมีช่องคะแนนขาด 1 คน/);
  assert.match(scoreResult.reply, /2\/4 ช่องบันทึกแล้ว; ขาด 2 ช่อง/);

  const noItems = makeActions({ classes: [room('room-empty-score', 'คณิตศาสตร์', 'ม.2/1', 2569, [{ id: 's1' }])], screen: 'scores', hash: '#scores:room-empty-score' });
  const noItemReply = await finish(noItems.actions, noItems.actions.handleLocal('สรุปคะแนนห้องนี้', 'teacher-a'));
  assert.match(noItemReply.reply, /ยังไม่มีรายการคะแนน/);
  assert.doesNotMatch(noItemReply.reply, /ทุกคน|ได้ศูนย์|ขาดคะแนน/);
});

test('an in-flight navigation is discarded if the active room changes before execution', async () => {
  let releaseRegistry;
  const fetchImpl = () => new Promise(resolve => { releaseRegistry = () => resolve({ ok: true, json: async () => actionRegistry }); });
  const fixture = makeActions({ classes: [room('room-a', 'วิทยาศาสตร์', 'ม.3/2', 2569, [])], fetchImpl });
  const promise = fixture.actions.execute({ type: 'navigate', target: 'scores' }, {
    classId: 'room-a', expectedContext: { screen: 'dashboard', classId: null }
  });
  fixture.appState.activeWebScreen = 'students';
  fixture.location.hash = '#students:room-a';
  releaseRegistry();
  const result = await promise;
  assert.equal(result.reason, 'context_changed');
  assert.deepEqual(fixture.navigationCalls, []);
});
