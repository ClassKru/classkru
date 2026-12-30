'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const analytics = require('../frontend/js/classkru-ai-analytics.js');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
function fixture(classes) {
  const window = { ClassKruAiAnalytics: analytics, ClassKruAiDataBridge: { readiness: id => ({ ready: id === 'teacher', source: 'account', reason: 'owner_mismatch' }) }, addEventListener() {} };
  const document = { createElement: () => ({ append() {}, addEventListener() {}, setAttribute() {} }), body: { append() {} } };
  const context = vm.createContext({ window, document, appState: { classes, activeWebScreen: 'dashboard' },
    location: { hash: '#dashboard' }, getCurrentThaiAcademicYear: () => 2569, getTodayString: () => '2026-12-03' });
  const scores = read('js/scores.js');
  vm.runInContext(scores.slice(scores.indexOf('const SCORE_WK'), scores.indexOf('function studentAttendancePct')), context);
  vm.runInContext(scores.slice(scores.indexOf('function scoreOrderedItems(c)'), scores.indexOf('function scoreFileBase')), context);
  const attendance = read('js/attendance.js');
  vm.runInContext(attendance.slice(attendance.indexOf('function summarizeClassAttendanceForAi'), attendance.indexOf('function escapeAttendanceHtml')), context);
  vm.runInContext(read('classkru ai chat/frontend/js/classkru-ai-actions.js'), context);
  return { actions: window.ClassKruAiActions, context };
}
function room(id, subject, year = 2569) {
  return { id, subject, className: 'ป.3/1', academicYear: year, students: [{ id: 'a' }, { id: 'b' }],
    scores: { config: { ratio: { before: 30, after: 20, mid: 20, final: 30 } },
      items: [{ id: 'x', name: 'งานแรก', bucket: 'before', max: 20, date: '2026-11-01' },
        { id: 'y', name: 'งานสอง', bucket: 'before', max: 10, date: '2026-12-01' },
        { id: 'bad', name: 'เต็มไม่ถูกต้อง', bucket: 'before', max: 0 }],
      marks: { x: { a: 12, b: 20 }, y: { a: 0, b: 10 }, bad: { a: 500, b: 500 } } },
    attendance: { '2026-12-03': { a: 'present', b: 'absent' }, '2026-12-02': { a: 'late', b: 'leave' } } };
}
const plan = (kind, focus = 'summary', range = null) => ({ kind, focus, range });

test('student insight uses normalized Phase 4 weights and evidence without changing source', () => {
  const c = room('math', 'คณิตศาสตร์');
  c.students[0].name = 'สมมติ หนึ่ง'; c.students[1].name = 'สมมติ สอง';
  c.attendance = Object.fromEntries(['2026-11-29','2026-11-30','2026-12-01','2026-12-02','2026-12-03'].map(d => [d, { a:'absent', b:'present' }]));
  const { actions } = fixture([c]), before = JSON.stringify(c);
  const roomChoice = actions.analyticsRooms('teacher', 'คณิตศาสตร์ ป.3/1', 'choose').rooms[0];
  const p = analytics.parseStudent('นักเรียนคนไหนคะแนนต่ำ ขาดบ่อย', '2026-12-03');
  const list = actions.studentAnalytics('teacher', 'คณิตศาสตร์ ป.3/1', roomChoice.id, roomChoice.identity, p);
  assert.equal(list.choices.length, 1);
  assert.match(list.choices[0].flags.join(' '), /คะแนนต่ำกว่า 60/);
  assert.match(list.choices[0].flags.join(' '), /ขาดถึงเกณฑ์/);
  const choice = list.choices[0];
  const report = actions.studentAnalytics('teacher', 'คณิตศาสตร์ ป.3/1', roomChoice.id, roomChoice.identity, p, choice.id, choice.identity);
  assert.match(report.text, /40\/100/);
  assert.match(report.text, /ค่าเฉลี่ยห้อง 70\/100/);
  assert.match(report.text, /ขาด 5/);
  assert.match(report.text, /แนวโน้มตามวันที่/);
  assert.match(report.text, /ทบทวนงาน/);
  assert.equal(JSON.stringify(c), before);
  assert.equal(actions.studentAnalytics('other', '', roomChoice.id, roomChoice.identity, p, choice.id, choice.identity).ok, false);
  c.students[0].name = 'เปลี่ยนชื่อ';
  assert.equal(actions.studentAnalytics('teacher', '', roomChoice.id, roomChoice.identity, p, choice.id, choice.identity).ok, false);
});
test('missing marks, unmarked attendance, duplicate IDs and no records do not imply low scores or absences', () => {
  const c = room('math', 'คณิตศาสตร์');
  c.scores.marks.y.a = ''; c.attendance = { '2026-12-03': { b:'present' } };
  const { actions } = fixture([c]);
  const r = actions.analyticsRooms('teacher', 'คณิตศาสตร์', 'choose').rooms[0];
  const p = analytics.parseStudent('ติดตามนักเรียน', '2026-12-03');
  const list = actions.studentAnalytics('teacher', '', r.id, r.identity, p);
  assert.equal(list.choices.length, 1);
  assert.deepEqual(Array.from(list.choices[0].flags), ['คะแนนงานยังไม่ครบ']);
  const report = actions.studentAnalytics('teacher', '', r.id, r.identity, p, list.choices[0].id, list.choices[0].identity);
  assert.match(report.text, /ยังไม่เช็ก 1/);
  assert.doesNotMatch(report.text, /คะแนน 0\/100/);
  c.students[1].id = 'a';
  assert.equal(actions.studentAnalytics('teacher', '', r.id, r.identity, p).ok, false);
});
test('named queries stay local and unsupported dates request clarification', () => {
  assert.equal(analytics.parseStudent('พาไปเพิ่มนักเรียน', '2026-12-03'), null);
  assert.equal(analytics.parseStudent('นักเรียนขาดบ่อย 4/12/68', '2026-12-03').dateChoice, true);
  const c = room('math', 'คณิตศาสตร์'); c.students[0].name = 'สมมติ หนึ่ง';
  const { actions } = fixture([c]);
  const r = actions.analyticsRooms('teacher', '', 'choose').rooms[0];
  const p = analytics.parseStudent('คะแนนของสมมติ หนึ่ง', '2026-12-03') || analytics.parseStudent('นักเรียนคะแนนของสมมติ หนึ่ง', '2026-12-03');
  const list = actions.studentAnalytics('teacher', 'นักเรียนคะแนนของสมมติ หนึ่ง', r.id, r.identity, p);
  assert.equal(list.named.length, 1);
});
test('Thai follow-up intents preserve aggregate queries and explicit thresholds', () => {
  for (const text of ['นักเรียนคนไหนขาดเรียนบ่อย', 'ใครขาดเรียนบ่อย', 'วิเคราะห์รายบุคคล'])
    assert.ok(analytics.parseStudent(text, '2026-12-03'));
  assert.equal(analytics.parseStudent('นักเรียนที่ได้เกรด 4 มีกี่คน', '2026-12-03'), null);
  const p = analytics.parseStudent('นักเรียนคนไหนคะแนนต่ำกว่า ๕๐', '2026-12-03');
  assert.equal(p.threshold, 50); assert.equal(p.criterion, 'score');
  assert.equal(analytics.parseStudent('นักเรียนคะแนนต่ำกว่า ห้าสิบ', '2026-12-03').thresholdInvalid, true);
  assert.equal(analytics.parseStudent('นักเรียนคะแนนต่ำกว่า 101', '2026-12-03').thresholdInvalid, true);
  const c = room('math', 'คณิตศาสตร์'), { actions } = fixture([c]);
  const r = actions.analyticsRooms('teacher', '', 'choose').rooms[0];
  assert.equal(actions.studentAnalytics('teacher', '', r.id, r.identity, p).choices.length, 1);
  const named = { ...p, focus: 'person', ignoreNamed: true };
  assert.equal(actions.studentAnalytics('teacher', 'สมมติ หนึ่ง', r.id, r.identity, named).named.length, 0);
});
test('student names, partial names, short nicknames and roster numbers are withheld from provider', () => {
  const c = room('math', 'คณิตศาสตร์');
  c.students[0] = { id: 'a', no: '7', name: 'เด็กชายสมชาย ใจดี', nickname: 'อู' };
  const { actions } = fixture([c]);
  for (const text of ['คะแนนของสมชาย', 'คะแนนของอู', 'คะแนนเลขที่ 7', 'คะแนนของใจดี'])
    assert.notEqual(actions.sanitizeForProvider(text), text);
});
