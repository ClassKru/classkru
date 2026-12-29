'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const actionRegistry = require('../assets/classkru-ai-actions.json');
const { validateToolReply } = require('../server/lib/navigation');

function element() {
  return { style: {}, hidden: true, isConnected: true, append() {}, addEventListener() {}, setAttribute() {},
    getClientRects: () => [{}], getBoundingClientRect: () => ({ left: 12, top: 20, right: 112, bottom: 60, width: 100, height: 40 }), scrollIntoView() {} };
}

function makeActions({ classes = [], screen = 'dashboard', hash, readiness = { ready: true, source: 'account' }, fetchImpl, selectedAttendanceDate,
  scoreOrderedItems: orderedItemsImpl, effectiveGrade: effectiveGradeImpl, querySelector, toggleStudentsActionMenu, matchMedia, navigateImpl, attendanceReader } = {}) {
  const appState = { activeWebScreen: screen, classes };
  const location = { hash: hash || `#${screen}` };
  const navigationCalls = [];
  const studentFilter = { value: '' };
  const window = { innerWidth: 390, innerHeight: 844, addEventListener() {}, ClassKruAiDataBridge: { readiness: () => readiness }, ClassKruAttendanceRead: attendanceReader };
  const document = {
    createElement: element, body: { append() {} },
    querySelector: selector => querySelector?.(selector) || null,
    getElementById: id => id === 'web-student-class-filter' ? studentFilter : null
  };
  const source = fs.readFileSync(path.join(__dirname, '../frontend/js/classkru-ai-actions.js'), 'utf8');
  vm.runInNewContext(source, {
    document, window, appState, location,
    swipeSelectedDate: selectedAttendanceDate,
    fetch: fetchImpl || (async () => ({ ok: true, json: async () => actionRegistry })),
    navigateToWebScreen: (nextScreen, classId) => {
      navigationCalls.push({ screen: nextScreen, classId: classId || null });
      if (navigateImpl) return navigateImpl(nextScreen, classId, appState, location, studentFilter);
      appState.activeWebScreen = nextScreen;
      location.hash = classId ? `#${nextScreen}:${classId}` : `#${nextScreen}`;
      if (nextScreen === 'students') studentFilter.value = classId || '';
    },
    getCurrentThaiAcademicYear: () => 2569,
    getTodayString: value => typeof value === 'string' ? value : value?.current || (value ? value.toISOString().slice(0, 10) : '2026-12-03'),
    getScreenFromHash: () => String(location.hash).replace(/^#/, '').split(':')[0],
    scoreOrderedItems: orderedItemsImpl,
    effectiveGrade: effectiveGradeImpl,
    toggleStudentsActionMenu,
    cancelAnimationFrame() {}, requestAnimationFrame() {}, matchMedia: matchMedia || (() => ({ matches: false }))
  });
  return { actions: window.ClassKruAiActions, appState, location, navigationCalls, studentFilter };
}

function room(id, subject, className, academicYear, students, scores = undefined, gradeLevel = undefined) {
  return { id, subject, className, academicYear, gradeLevel, students, scores };
}

function gradeHelpers(evaluated = [], inspected = []) {
  const buckets = ['before', 'after', 'mid', 'final'];
  const ensureScores = classroom => {
    classroom.scores ||= {};
    classroom.scores.config ||= {};
    classroom.scores.config.ratio ||= { before: 40, after: 30, mid: 10, final: 20 };
    classroom.scores.config.gradeCut ||= [
      { min: 80, g: '4' }, { min: 75, g: '3.5' }, { min: 70, g: '3' }, { min: 65, g: '2.5' },
      { min: 60, g: '2' }, { min: 55, g: '1.5' }, { min: 50, g: '1' }, { min: 0, g: '0' }
    ];
    classroom.scores.items ||= [];
    classroom.scores.marks ||= {};
    classroom.scores.gradeOverride ||= {};
    return classroom.scores;
  };
  return {
    scoreOrderedItems(classroom) {
      inspected.push({ classroom, studentKeys: classroom.students.map(student => Object.keys(student).sort()) });
      return [...ensureScores(classroom).items].sort((a, b) => buckets.indexOf(a.bucket) - buckets.indexOf(b.bucket));
    },
    effectiveGrade(classroom, studentId) {
      evaluated.push(studentId);
      const scores = ensureScores(classroom);
      if (scores.gradeOverride?.[studentId]) return scores.gradeOverride[studentId];
      let total = 0;
      for (const bucket of buckets) {
        const items = scores.items.filter(item => item.bucket === bucket);
        const max = items.reduce((sum, item) => sum + (Number(item.max) || 0), 0);
        const raw = items.reduce((sum, item) => sum + (Number(scores.marks[item.id]?.[studentId]) || 0), 0);
        total += max > 0 ? raw / max * (Number(scores.config.ratio[bucket]) || 0) : 0;
      }
      for (const cut of [...scores.config.gradeCut].sort((a, b) => b.min - a.min)) {
        if (total >= cut.min) return cut.g;
      }
      return '0';
    }
  };
}

function gradedRoom(id, subject = 'คณิตศาสตร์', year = 2569) {
  return room(id, subject, 'ม.3/1', year, [
    { id: 'secret-s1', name: 'ชื่อส่วนตัวหนึ่ง' }, { id: 'secret-s2', name: 'ชื่อส่วนตัวสอง' },
    { id: 'secret-s3', name: 'ชื่อส่วนตัวสาม' }, { id: 'secret-s4', name: 'ชื่อส่วนตัวสี่' }
  ], {
    config: { ratio: { before: 100, after: 0, mid: 0, final: 0 }, gradeCut: [{ min: 90, g: '4' }, { min: 60, g: '3' }, { min: 0, g: '0' }] },
    items: [{ id: 'work-valid', max: 100, bucket: 'before' }, { id: 'work-invalid', max: 0, bucket: 'before' }],
    marks: { 'work-valid': { 'secret-s1': 90, 'secret-s2': 80, 'secret-s3': 70, 'secret-s4': '' } },
    gradeOverride: { 'secret-s2': '4' }
  });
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

test('simple registered navigation is executed only after the model returns an allowlisted action', async () => {
  const { actions, appState, location } = makeActions({ classes });
  const result = await actions.executeModelAction({ type: 'navigate', target: 'timetable', highlight: true }, {
    userId: 'teacher-a', message: 'พาไปหน้าตารางสอน', expectedContext: { screen: 'dashboard', classId: null }
  });
  assert.equal(result.navigation.ok, true);
  assert.equal(result.toolResult.target, 'timetable');
  assert.equal(appState.activeWebScreen, 'timetable');
  assert.equal(location.hash, '#timetable');
});

test('grade-count intent wins over roster count and survives classroom selection with report semantics', async () => {
  const evaluated = [];
  const math = gradedRoom('math-69');
  const originalMathScores = JSON.stringify(math.scores);
  const science = gradedRoom('science-69', 'วิทยาศาสตร์');
  const oldMath = gradedRoom('math-68', 'คณิตศาสตร์', 2568);
  const inspected = [];
  const fixture = makeActions({ classes: [math, science, oldMath], ...gradeHelpers(evaluated, inspected) });
  const query = fixture.actions.handleLocal('นร ม.3/1 ได้เกรด 4 กี่คน', 'teacher-a');
  assert.equal(query.handled, true);
  assert.equal(query.options.length, 3, 'same room name across subjects and years must be disambiguated');
  const choice = query.options.find(option => option.label.includes('คณิตศาสตร์') && option.label.includes('ปีการศึกษา 2569'));
  assert.ok(choice);
  const answer = await choice.run();
  assert.match(answer.reply, /คณิตศาสตร์ · ม\.3\/1 · ปีการศึกษา 2569 มีผู้ได้เกรด 4 จำนวน 2 คน จาก 3 คนที่มีคะแนนครบทุกชิ้นงาน · คะแนนยังไม่ครบ 1 คน/);
  assert.doesNotMatch(answer.reply, /secret-s[1-4]|ชื่อส่วนตัว/);
  assert.deepEqual(evaluated, ['secret-s1', 'secret-s2', 'secret-s3'], 'incomplete marks do not receive a grade');
  assert.deepEqual(inspected[0].studentKeys, [['id'], ['id'], ['id'], ['id']], 'grade helpers only receive student identifiers');
  assert.notEqual(inspected[0].classroom.scores, math.scores, 'score helpers receive a detached read view');
  assert.equal(JSON.stringify(math.scores), originalMathScores, 'grade calculation does not mutate classroom state');
  assert.deepEqual(fixture.navigationCalls, [], 'an information question does not navigate');

  const rosterFixture = makeActions({ classes: [math] });
  const roster = await rosterFixture.actions.finish(rosterFixture.actions.handleLocal('นักเรียน ม.3/1 มีกี่คน', 'teacher-a').pending);
  assert.match(roster.reply, /มีนักเรียน 4 คน/);
  assert.doesNotMatch(roster.reply, /เกรด/);
});

test('grade-count uses the current room and normalizes Thai and full-width grade digits', async () => {
  const evaluated = [];
  const fixture = makeActions({
    classes: [gradedRoom('math-69')], screen: 'scores', hash: '#scores:math-69', ...gradeHelpers(evaluated)
  });
  for (const question of ['นร ได้เกรด 4 กี่คน', 'นร ได้เกรด ๔ กี่คน', 'นักเรียนได้เกรด ４ กี่คน', 'นักเรียนได้เกรด 4.0 จำนวนกี่คน', 'นร ได้เกรด 4 จำนวนกี่คน']) {
    const pending = fixture.actions.handleLocal(question, 'teacher-a');
    assert.equal(pending.handled, true, question);
    const answer = await fixture.actions.finish(pending.pending);
    assert.match(answer.reply, /มีผู้ได้เกรด 4 จำนวน 2 คน/);
  }
});

test('grade-count keeps the app default ratio when scores have no saved ratio and does not mutate state', async () => {
  const classroom = room('default-grading', 'คณิตศาสตร์', 'ม.3/1', 2569, [{ id: 'student-1', name: 'ชื่อส่วนตัว' }], {
    config: { gradeCut: [{ min: 80, g: '4' }, { min: 0, g: '0' }] },
    items: [
      { id: 'before', max: 100, bucket: 'before' }, { id: 'after', max: 100, bucket: 'after' },
      { id: 'mid', max: 100, bucket: 'mid' }, { id: 'final', max: 100, bucket: 'final' }
    ],
    marks: { before: { 'student-1': 100 }, after: { 'student-1': 100 }, mid: { 'student-1': 100 }, final: { 'student-1': 100 } }
  });
  const original = JSON.stringify(classroom.scores);
  const fixture = makeActions({ classes: [classroom], screen: 'scores', hash: '#scores:default-grading', ...gradeHelpers() });
  const answer = await fixture.actions.finish(fixture.actions.handleLocal('นักเรียนได้เกรด 4 กี่คน', 'teacher-a').pending);
  assert.match(answer.reply, /มีผู้ได้เกรด 4 จำนวน 1 คน/);
  assert.equal(JSON.stringify(classroom.scores), original, 'ensureScores only mutates its detached read view');
});

test('grade-count is honest when scores are absent, unusable, or classroom data is not ready', async () => {
  const noItems = makeActions({ classes: [room('no-score', 'คณิตศาสตร์', 'ม.3/1', 2569, [], { items: [] })],
    screen: 'students', hash: '#students:no-score', ...gradeHelpers() });
  const noItemsAnswer = await noItems.actions.finish(noItems.actions.handleLocal('นร ได้เกรด 4 กี่คน', 'teacher-a').pending);
  assert.match(noItemsAnswer.reply, /ยังไม่มีรายการคะแนน/);
  assert.doesNotMatch(noItemsAnswer.reply, /จำนวน 0 คน/);

  const noStudents = makeActions({ classes: [room('empty-roster', 'คณิตศาสตร์', 'ม.3/1', 2569, [], {
    config: { ratio: { before: 100, after: 0, mid: 0, final: 0 }, gradeCut: [{ min: 0, g: '0' }] },
    items: [{ id: 'work', max: 100, bucket: 'before' }], marks: {}
  })], screen: 'scores', hash: '#scores:empty-roster', ...gradeHelpers() });
  const noStudentsAnswer = await noStudents.actions.finish(noStudents.actions.handleLocal('นร ได้เกรด 4 กี่คน', 'teacher-a').pending);
  assert.match(noStudentsAnswer.reply, /ยังไม่มีนักเรียนให้สรุปเกรด/);
  assert.doesNotMatch(noStudentsAnswer.reply, /จำนวน 0 คน/);

  const invalid = makeActions({ classes: [room('invalid-score', 'คณิตศาสตร์', 'ม.3/1', 2569, [{ id: 's1' }], {
    items: [{ id: 'bad', max: 0, bucket: 'before' }], marks: { bad: { s1: 0 } }
  })], screen: 'scores', hash: '#scores:invalid-score', ...gradeHelpers() });
  const invalidAnswer = await invalid.actions.finish(invalid.actions.handleLocal('นรได้เกรด 4 กี่คน', 'teacher-a').pending);
  assert.match(invalidAnswer.reply, /คะแนนเต็มมากกว่า 0/);
  assert.doesNotMatch(invalidAnswer.reply, /จำนวน 0 คน/);

  const loading = makeActions({ classes: [gradedRoom('math-69')], readiness: { ready: false, reason: 'loading' }, ...gradeHelpers() });
  const loadingAnswer = loading.actions.handleLocal('นร ได้เกรด 4 กี่คน', 'teacher-a');
  assert.match(loadingAnswer.reply, /กำลังโหลด/);
  assert.doesNotMatch(loadingAnswer.reply, /จำนวน 0 คน/);

  const malformed = makeActions({ classes: [room('malformed', 'คณิตศาสตร์', 'ม.3/1', 2569, [{ name: 'ไม่มี id' }], {
    config: { ratio: { before: 100 }, gradeCut: [] },
    items: [{ id: 'work', max: 100, bucket: 'before' }], marks: {}
  })], screen: 'scores', hash: '#scores:malformed', ...gradeHelpers() });
  const malformedAnswer = await malformed.actions.finish(malformed.actions.handleLocal('นร ได้เกรด 4 กี่คน', 'teacher-a').pending);
  assert.match(malformedAnswer.reply, /ข้อมูลรายชื่อนักเรียนไม่สมบูรณ์/);
  assert.doesNotMatch(malformedAnswer.reply, /จำนวน 0 คน/);

  const invalidCuts = makeActions({ classes: [room('invalid-cuts', 'คณิตศาสตร์', 'ม.3/1', 2569, [{ id: 's1' }], {
    config: { ratio: { before: 100, after: 0, mid: 0, final: 0 }, gradeCut: [] },
    items: [{ id: 'work', max: 100, bucket: 'before' }], marks: { work: { s1: 100 } }
  })], screen: 'scores', hash: '#scores:invalid-cuts', ...gradeHelpers() });
  const invalidCutsAnswer = await invalidCuts.actions.finish(invalidCuts.actions.handleLocal('นร ได้เกรด 4 กี่คน', 'teacher-a').pending);
  assert.match(invalidCutsAnswer.reply, /อ่านข้อมูลหรือเกณฑ์ตัดเกรดไม่ได้/);
  assert.doesNotMatch(invalidCutsAnswer.reply, /จำนวน 0 คน/);
});

test('quick add-student asks for a room, routes to its roster, and opens the mobile add menu without saving', async () => {
  let menuOpen = false;
  let menuButton;
  let addControl;
  const queried = [];
  const fixture = makeActions({
    classes: [room('math-69', 'คณิตศาสตร์', 'ม.3/1', 2569, []), room('science-69', 'วิทยาศาสตร์', 'ม.3/1', 2569, [])],
    matchMedia: query => ({ matches: query === '(max-width: 768px)' }),
    querySelector: selector => {
      queried.push(selector);
      if (selector === '.ck-class-menu-btn') return menuButton;
      if (selector === '[data-for="students-actions"] button:first-child') return menuOpen ? addControl : null;
      return null;
    },
    toggleStudentsActionMenu: event => { assert.ok(event.currentTarget); menuOpen = true; }
  });
  menuButton = element();
  addControl = element();
  const local = fixture.actions.handleLocal('เพิ่มนักเรียนยังไง?', 'teacher-a');
  assert.equal(local.handled, true);assert.equal(local.options.length, 2);
  assert.deepEqual(fixture.navigationCalls, [], 'room choice comes before routing');
  const scienceChoice = local.options.find(option => option.label.includes('วิทยาศาสตร์'));
  assert.ok(scienceChoice);
  const answer = await scienceChoice.run();
  assert.deepEqual(fixture.navigationCalls, [{ screen: 'students', classId: 'science-69' }]);
  assert.equal(fixture.location.hash, '#students:science-69');
  assert.equal(fixture.studentFilter.value, 'science-69');
  assert.equal(menuOpen, true);
  assert.ok(queried.includes('[data-for="students-actions"] button:first-child'));
  assert.match(answer.reply, /เปิดรายชื่อนักเรียนของ วิทยาศาสตร์ · ม\.3\/1 · ปีการศึกษา 2569 แล้ว/);
  assert.match(answer.reply, /เน้นปุ่ม “เพิ่มนักเรียน”/);
  assert.match(answer.reply, /ยังไม่มีการบันทึกหรือเปลี่ยนข้อมูล/);
});

test('quick add-student with a selected room highlights the desktop add control and failed navigation stays truthful', async () => {
  let highlighted = false;
  const target = element();
  const desktop = makeActions({
    classes: [room('math-69', 'คณิตศาสตร์', 'ม.3/1', 2569, [])], screen: 'students', hash: '#students:math-69',
    querySelector: selector => selector === '#btn-add-student-roster' ? (highlighted = true, target) : null
  });
  const desktopAnswer = await desktop.actions.finish(desktop.actions.handleLocal('เพิ่มนักเรียนยังไง?', 'teacher-a').pending);
  assert.equal(highlighted, true);
  assert.match(desktopAnswer.reply, /เน้นปุ่ม “เพิ่มนักเรียน”/);
  assert.equal(desktop.studentFilter.value, 'math-69');

  const failed = makeActions({
    classes: [room('math-69', 'คณิตศาสตร์', 'ม.3/1', 2569, [])],
    navigateImpl: (_screen, _id, appState, location) => {
      appState.activeWebScreen = 'classrooms';
      location.hash = '#classrooms';
    }
  });
  const failure = await failed.actions.finish(failed.actions.handleLocal('เพิ่มนักเรียนยังไง ม.3/1', 'teacher-a').pending);
  assert.match(failure.reply, /เปิดห้องที่เลือกไม่สำเร็จ/);
  assert.doesNotMatch(failure.reply, /เปิดรายชื่อนักเรียนของ/);
});

test('quick add-student does not claim a mobile menu opened when only its button is available', async () => {
  const target = element();
  const mobile = makeActions({
    classes: [room('math-69', 'คณิตศาสตร์', 'ม.3/1', 2569, [])], screen: 'students', hash: '#students:math-69',
    matchMedia: query => ({ matches: query === '(max-width: 768px)' }),
    querySelector: selector => selector === '.ck-class-menu-btn' ? target : null
  });
  const result = await mobile.actions.finish(mobile.actions.handleLocal('เพิ่มนักเรียนยังไง?', 'teacher-a').pending);
  assert.match(result.reply, /เปิดรายชื่อนักเรียนของ/);
  assert.match(result.reply, /แตะปุ่มเมนูจัดการรายชื่อ/);
  assert.doesNotMatch(result.reply, /เปิดเมนูจัดการรายชื่อแล้ว/);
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

test('API read intents preserve grade semantics, class choices, and roster distinction', () => {
  const math = gradedRoom('math-69');
  const science = gradedRoom('science-69', 'วิทยาศาสตร์');
  const oldMath = gradedRoom('math-68', 'คณิตศาสตร์', 2568);
  const evaluated = [];
  const fixture = makeActions({
    classes: [math, science, oldMath], screen: 'scores', hash: '#scores:math-69',
    ...gradeHelpers(evaluated)
  });
  const gradeThree = {
    metric: 'grade_count', scope: 'selected_class', grade: '3', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null
  };
  const gradeResult = fixture.actions.executeReadIntent(gradeThree, { userId: 'teacher-a', message: 'ห้องนี้มีเกรด๓ กี่คน' });
  assert.equal(gradeResult.toolResult.metric, 'grade_count');
  assert.equal(gradeResult.toolResult.count, 1);
  assert.equal(gradeResult.toolResult.complete, 3);
  assert.equal(gradeResult.toolResult.incomplete, 1);
  assert.doesNotMatch(JSON.stringify(gradeResult.toolResult), /secret-s|ชื่อส่วนตัว/);

  const malformedRoom = gradedRoom('malformed-score-items');
  malformedRoom.scores.items = 'not-an-array';
  const malformed = makeActions({ classes: [malformedRoom], screen: 'scores', hash: '#scores:malformed-score-items', ...gradeHelpers() });
  const malformedResult = malformed.actions.executeReadIntent(gradeThree, { userId: 'teacher-a', message: 'ห้องนี้มีเกรด 3 กี่คน' });
  assert.equal(malformedResult.toolResult.status, 'invalid_data');
  assert.equal(malformedResult.toolResult.reason, 'invalid_score_items');

  const unusableRoom = room('zero-max-score-items', 'คณิตศาสตร์', 'ม.3/1', 2569, [{ id: 's1' }], {
    items: [{ id: 'zero', max: 0, bucket: 'before' }], marks: { zero: { s1: 0 } }
  });
  const unusable = makeActions({ classes: [unusableRoom], screen: 'scores', hash: '#scores:zero-max-score-items', ...gradeHelpers() });
  const unsupported = unusable.actions.executeReadIntent(gradeThree, { userId: 'teacher-a', message: 'ห้องนี้มีเกรด 3 กี่คน' });
  assert.equal(unsupported.toolResult.status, 'unsupported');
  assert.equal(unsupported.toolResult.reason, 'no_positive_score_items');

  const rosterResult = fixture.actions.executeReadIntent({
    metric: 'roster_count', scope: 'selected_class', grade: '', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null
  }, { userId: 'teacher-a', message: 'ห้องนี้มีกี่คน' });
  assert.equal(rosterResult.toolResult.count, 4);
  assert.equal(rosterResult.toolResult.metric, 'roster_count');

  const requested = fixture.actions.executeReadIntent({
    ...gradeThree, scope: 'requested_class'
  }, { userId: 'teacher-a', message: 'นร ม.3/1 ได้เกรด 3 กี่คน' });
  assert.equal(requested.toolResult.status, 'room_ambiguous');
  assert.equal(requested.choices.length, 3, 'keep same room names distinct across subjects and years');
  assert.ok(evaluated.includes('secret-s3'));
});

test('API attendance intent never falls back to roster count and separates missing days from zero absences', () => {
  const classroom = room('attendance-room', 'ภาษาไทย', 'ป.3/1', 2569, [{ id: 's1' }, { id: 's2' }, { id: 's3' }]);
  const date = '2026-12-03';
  const fixture = makeActions({
    classes: [classroom], screen: 'checkin', hash: '#checkin:attendance-room',
    selectedAttendanceDate: '2026-12-02',
    attendanceReader: { summarize: (_room, day) => day === date
      ? { ok: true, recorded: true, total: 3, present: 1, late: 0, absent: 1, leave: 0, unmarked: 1 }
      : { ok: true, recorded: false, total: 3 } }
  });
  const intent = {
    metric: 'attendance_count', scope: 'selected_class', grade: '', attendanceStatus: 'absent', date, granularity: 'day', academicYear: null
  };
  const result = fixture.actions.executeReadIntent(intent, { userId: 'teacher-a', message: `ห้องนี้มีนักเรียนขาดกี่คน วันที่ ${date}` });
  assert.equal(result.toolResult.metric, 'attendance_count');
  assert.equal(result.toolResult.count, 1);
  assert.equal(result.toolResult.total, 3);
  const missingDay = fixture.actions.executeReadIntent({ ...intent, date: 'selected' }, { userId: 'teacher-a', message: 'ห้องนี้มีนักเรียนขาดกี่คน' });
  assert.equal(missingDay.toolResult.status, 'no_records');
  assert.equal(missingDay.toolResult.count, null);
  const lesson = fixture.actions.executeReadIntent({ ...intent, granularity: 'lesson' }, { userId: 'teacher-a', message: `คาบนี้มีนักเรียนขาดกี่คน ${date}` });
  assert.equal(lesson.toolResult.status, 'unsupported');
  assert.equal(lesson.toolResult.metric, 'attendance_count');
});

test('selected attendance date is part of context and stale date reads fail closed', () => {
  const selectedDate = { current: '2026-12-02' };
  const classroom = room('selected-date-room', 'ภาษาไทย', 'ป.3/1', 2569, [{ id: 's1' }]);
  const fixture = makeActions({
    classes: [classroom], screen: 'checkin', hash: '#checkin:selected-date-room', selectedAttendanceDate: selectedDate,
    attendanceReader: { summarize: (_room, date) => ({ ok: true, recorded: true, total: 1, present: 0, late: 0, absent: date === '2026-12-03' ? 1 : 0, leave: 0, unmarked: 0 }) }
  });
  const intent = { metric: 'attendance_count', scope: 'selected_class', grade: '', attendanceStatus: 'absent', date: 'selected', granularity: 'day', academicYear: null };
  const context = fixture.actions.context();
  assert.equal(context.selectedAttendanceDate, '2026-12-02');
  const expectedContext = {
    screen: context.screen, classId: 'selected-date-room', academicYear: context.academicYear,
    today: context.today, selectedAttendanceDate: context.selectedAttendanceDate
  };
  const beforeChange = fixture.actions.executeReadIntent(intent, { userId: 'teacher-a', message: 'ขาดกี่คน', expectedContext });
  assert.equal(beforeChange.toolResult.status, 'ok');
  assert.equal(beforeChange.toolResult.date, '2026-12-02');
  selectedDate.current = '2026-12-03';
  const afterChange = fixture.actions.executeReadIntent(intent, { userId: 'teacher-a', message: 'ขาดกี่คน', expectedContext });
  assert.equal(afterChange.toolResult.status, 'data_not_ready');
  assert.equal(afterChange.toolResult.reason, 'context_changed');
});

test('navigation composition inserts only the locally verified route status', () => {
  const actions = makeActions().actions;
  assert.equal(actions.renderToolReply('ปลายทาง {{routeStatus}}', {
    kind: 'navigation_result', status: 'verified'
  }), 'ปลายทาง ยืนยันแล้ว');
  assert.equal(actions.renderToolReply('ปลายทาง {{routeStatus}}', {
    kind: 'navigation_result', status: 'blocked'
  }), 'ปลายทาง ยังเปิดไม่สำเร็จ');
});

test('grounded classroom reply uses a compact room placeholder without duplicating subject or year', () => {
  const actions = makeActions().actions;
  const result = {
    kind: 'classroom_read', metric: 'grade_count', status: 'ok',
    classLabel: 'คณิตศาสตร์ · ม.3/1 · ปีการศึกษา 2569', academicYear: 2569, grade: '3', count: 2
  };
  const template = validateToolReply('คณิตศาสตร์ ม.๓/๑ ปีการศึกษา ๒๕๖๙ มีผู้ได้เกรด ๓ จำนวน ๒ คนค่ะ', result);
  assert.equal(template, 'คณิตศาสตร์ {{room}} ปีการศึกษา {{year}} มีผู้ได้เกรด {{grade}} จำนวน {{count}} คนค่ะ');
  assert.equal(actions.renderToolReply(template, result), 'คณิตศาสตร์ ม.3/1 ปีการศึกษา 2569 มีผู้ได้เกรด 3 จำนวน 2 คนค่ะ');
});

test('explicit subject and year outrank stale room context; selected navigation is revalidated', async () => {
  const math = room('math', 'คณิตศาสตร์', 'ป.3/1', 2569, []);
  const thai = room('thai', 'ภาษาไทย', 'ป.3/1', 2569, []);
  const oldThai = room('thai-old', 'ภาษาไทย', 'ป.3/1', 2568, []);
  const fixture = makeActions({ classes: [math, thai, oldThai] });
  const action = { type: 'navigate', target: 'checkin', highlight: false };
  const result = await fixture.actions.executeModelAction(action, {
    userId: 'teacher-a', message: 'พาไปเช็กชื่อ ภาษาไทย ปีการศึกษา 2568', classId: 'math'
  });
  assert.equal(result.localClassId, 'thai-old');
  assert.equal(fixture.navigationCalls[0].classId, 'thai-old');

  const choices = await fixture.actions.executeModelAction(action, {
    userId: 'teacher-a', message: 'พาไปเช็กชื่อ ป.3/1'
  });
  assert.equal(choices.choices.length, 3);
  const second = choices.choices.find(choice => choice.classId === 'thai');
  const selected = await second.run();
  assert.equal(selected.localClassId, 'thai');
  assert.equal(fixture.navigationCalls.at(-1).classId, 'thai');
  fixture.appState.classes = [math, oldThai];
  const removed = await second.run();
  assert.equal(removed.toolResult.status, 'blocked');
  assert.equal(removed.localClassId, null);
});

test('read and navigation choices include every room and select the chosen ID after reordering', async () => {
  const rooms = Array.from({ length: 16 }, (_, index) =>
    room('room-' + index, 'วิชา ' + index, 'ป.3/1', 2569, [{ id: 's' + index }]));
  const fixture = makeActions({ classes: rooms });
  const intent = { metric: 'roster_count', scope: 'requested_class', grade: '', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null };
  const read = fixture.actions.executeReadIntent(intent, { userId: 'teacher-a', message: 'ป.3/1 มีกี่คน' });
  assert.equal(read.choices.length, 16);
  fixture.appState.classes = [...rooms].reverse();
  const result = read.choices[15].run();
  assert.equal(result.localClassId, 'room-15');
  assert.equal(result.toolResult.count, 1);
  const navigation = await fixture.actions.executeModelAction({ type: 'navigate', target: 'checkin', highlight: false }, {
    userId: 'teacher-a', message: 'พาไปเช็กชื่อ ป.3/1'
  });
  assert.equal(navigation.choices.length, 16);
  const chosen = await navigation.choices[15].run();
  assert.equal(chosen.localClassId, 'room-0');
});

test('custom room labels, subjects and years resolve by ID and reject a renamed choice', async () => {
  const rooms = [
    room('custom-math', 'คณิตคิดสนุก', 'ห้องสายรุ้ง', 2569, [{ id: 'a' }, { id: 'b' }]),
    room('custom-thai', 'ภาษาไทยสร้างสรรค์', 'ห้องสายรุ้ง', 2569, [{ id: 'c' }]),
    room('custom-old', 'คณิตคิดสนุก', 'ห้องสายรุ้ง', 2568, [{ id: 'd' }])
  ];
  const fixture = makeActions({ classes: rooms, screen: 'students', hash: '#students:custom-thai' });
  const intent = { metric: 'roster_count', scope: 'requested_class', grade: '', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null };
  const named = fixture.actions.executeReadIntent(intent, { userId: 'teacher-a', message: 'ห้องสายรุ้ง วิชาคณิตคิดสนุก ปีการศึกษา 2569 มีกี่คน' });
  assert.equal(named.localClassId, 'custom-math');
  assert.equal(named.toolResult.count, 2);
  const ambiguous = fixture.actions.executeReadIntent(intent, { userId: 'teacher-a', message: 'ห้องสายรุ้ง มีกี่คน' });
  assert.equal(ambiguous.toolResult.status, 'room_ambiguous');
  const choice = ambiguous.choices.find(item => item.classId === 'custom-math');
  rooms[0].className = 'ห้องใหม่';
  assert.equal(choice.run().toolResult.status, 'clarification_required');
  fixture.appState.activeWebScreen = 'students';
  fixture.location.hash = '#students:custom-math';
  rooms[2].className = 'ห้องเก่า';
  const stale = fixture.actions.executeReadIntent({ ...intent, scope: 'selected_class' }, {
    userId: 'teacher-a', message: 'ห้องสายรุ้ง มีกี่คน'
  });
  assert.equal(stale.localClassId, 'custom-thai');
  rooms[1].className = 'ห้องใหม่อีกห้อง';
  const missing = fixture.actions.executeReadIntent({ ...intent, scope: 'selected_class' }, {
    userId: 'teacher-a', message: 'ห้องสายรุ้ง มีกี่คน'
  });
  assert.equal(missing.localClassId, null);
  assert.equal(missing.toolResult.count, null);
  rooms[1].className = 'ห้องสายรุ้ง';
  rooms[2].className = 'ห้องสายรุ้ง';
  assert.equal(fixture.actions.guidedOverview('roster_count', 'teacher-a', 'custom-math',
    fixture.actions.guidedRooms('teacher-a').rooms.find(item => item.id === 'custom-thai').identity).ok, false);
  const nav = await fixture.actions.executeModelAction({ type: 'navigate', target: 'checkin', highlight: false }, {
    userId: 'teacher-a', message: 'พาไปเช็กชื่อ ห้องสายรุ้ง'
  });
  const navChoice = nav.choices.find(item => item.classId === 'custom-thai');
  rooms[1].subject = 'ภาษาไทยใหม่';
  assert.equal((await navChoice.run()).toolResult.status, 'blocked');
  assert.equal(fixture.navigationCalls.length, 0);
});

test('custom labels scope score and attendance to the requested subject and year', () => {
  const math = gradedRoom('math', 'คณิตคิดสนุก', 2569);
  const thai = gradedRoom('thai', 'ภาษาไทยสร้างสรรค์', 2568);
  math.className = thai.className = 'ห้องสายรุ้ง';
  const fixture = makeActions({ classes: [math, thai], ...gradeHelpers(), attendanceReader: {
    summarize: classroom => ({ ok: true, recorded: true, total: 4, present: 4, absent: classroom.id === 'thai' ? 2 : 1 })
  } });
  const grade = { metric: 'grade_count', scope: 'requested_class', grade: '4', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null };
  const scores = fixture.actions.executeReadIntent(grade, { userId: 'teacher-a', message: 'ห้องสายรุ้ง วิชาคณิตคิดสนุก ปีการศึกษา 2569 ได้เกรด 4 กี่คน' });
  assert.equal(scores.localClassId, 'math');
  assert.equal(scores.toolResult.count, 2);
  const attendance = { metric: 'attendance_count', scope: 'requested_class', grade: '', attendanceStatus: 'absent', date: 'today', granularity: 'day', academicYear: null };
  const read = fixture.actions.executeReadIntent(attendance, { userId: 'teacher-a', message: 'วันนี้ห้องสายรุ้ง วิชาภาษาไทยสร้างสรรค์ ปีการศึกษา 2568 ขาดกี่คน' });
  assert.equal(read.localClassId, 'thai');
  assert.equal(read.toolResult.count, 2);
});

test('guided overview uses authenticated aggregates and distinguishes missing records and overlapping memberships', () => {
  const rooms = [
    gradedRoom('math', 'คณิตศาสตร์'),
    gradedRoom('thai', 'ภาษาไทย', 2568)
  ];
  const fixture = makeActions({ classes: rooms, ...gradeHelpers(), attendanceReader: {
    summarize: (room, date) => ({ ok: true, recorded: room.id === 'math', total: 4, present: 2, absent: 1, late: 0, leave: 0, unmarked: 1 })
  } });
  assert.equal(fixture.actions.guidedRooms('teacher-a', 'ภาษาไทย').rooms[0].id, 'thai');
  const roster = fixture.actions.guidedOverview('roster_count', 'teacher-a');
  assert.equal(roster.total, 8);
  assert.equal(roster.rooms, 2);
  assert.equal(roster.years.length, 2);
  const attendance = fixture.actions.guidedOverview('attendance_count', 'teacher-a');
  assert.equal(attendance.included, 1);
  assert.equal(attendance.noRecords, 1);
  assert.equal(attendance.absent, 1);
  assert.equal(fixture.actions.guidedOverview('roster_count', 'teacher-a', 'missing').ok, false);
  const unavailable = makeActions({ classes: rooms, readiness: { ready: false, reason: 'owner_mismatch' } });
  assert.equal(unavailable.actions.guidedRooms('other').ok, false);
  assert.equal(unavailable.actions.guidedOverview('roster_count', 'other').ok, false);
});
