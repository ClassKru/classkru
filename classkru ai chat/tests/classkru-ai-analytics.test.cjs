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
test('room codes are not dates; real dates and invalid ranges are handled', () => {
  assert.equal(analytics.parse('คะแนนเฉลี่ย คณิตศาสตร์ ป.3/1', '2026-12-03').dateChoice, false);
  assert.equal(analytics.parse('สรุปการเข้าเรียน ป.1/2', '2026-12-03').dateChoice, false);
  const dated = analytics.parse('สรุปการเข้าเรียน 2/12/2569 ถึง 3/12/2569', '2026-12-03');
  assert.deepEqual(dated.range, { start: '2026-12-02', end: '2026-12-03', days: 2 });
  assert.equal(analytics.parse('สรุปการเข้าเรียนย้อนหลัง 400 วัน', '2026-12-03').dateChoice, true);
  assert.equal(analytics.parse('สรุปการเข้าเรียน วันที่ 31/02/2569', '2026-12-03').dateChoice, true);
  assert.equal(analytics.parse('สรุปการเข้าเรียนวันนี้ 4/12/68', '2026-12-03').dateChoice, true);
  assert.equal(analytics.allQuery('คะแนนเฉลี่ย คณิตศาสตร์ ป.3/1 ปีการศึกษา ๒๕๖๘'), 'ทุกห้อง ปีการศึกษา 2568');
});
test('weighted average normalizes active buckets, excludes invalid maxima and leaves source unchanged', () => {
  const c = room('math', 'คณิตศาสตร์'), { actions } = fixture([c]);
  const before = JSON.stringify(c);
  const report = actions.analyticsReport('teacher', 'ทุกห้อง', 'all', null, null, plan('score'));
  assert.equal(report.ok, true);
  assert.match(report.text, /70\/100/);
  assert.match(report.text, /ฐานน้ำหนักหมวดที่มีงาน 30/);
  assert.match(report.text, /งานเฉลี่ยต่ำ/);
  assert.match(report.text, /ตามวันที่/);
  assert.equal(JSON.stringify(c), before);
  const filtered = actions.analyticsReport('teacher', 'ทุกห้อง', 'all', null, null,
    plan('score', 'summary', { start: '2026-12-01', end: '2026-12-03', days: 3 }));
  assert.match(filtered.text, /50\/100/);
  assert.match(filtered.text, /ยังไม่พอ/);
});
test('missing and zero weight scores never become zero; coverage and valid zeros remain distinct', () => {
  const c = room('math', 'คณิตศาสตร์');
  c.scores.marks.y.a = '';
  let f = fixture([c]);
  assert.match(f.actions.analyticsReport('teacher', 'ทุกห้อง', 'all', null, null, plan('score')).text, /100\/100 จาก 1\/2/);
  c.scores.config.ratio.before = 0;
  assert.match(f.actions.analyticsReport('teacher', 'ทุกห้อง', 'all', null, null, plan('score')).text, /ไม่มีน้ำหนักมากกว่า 0/);
  c.scores.config.ratio.before = -1;
  assert.match(f.actions.analyticsReport('teacher', 'ทุกห้อง', 'all', null, null, plan('score')).text, /ไม่สมบูรณ์/);
});
test('attendance sums only recorded room-days and distinguishes missing from unmarked', () => {
  const a = room('a', 'คณิตศาสตร์'), b = room('b', 'ภาษาไทย');
  b.attendance = { '2026-12-03': { a: 'present' } };
  const { actions } = fixture([a, b]);
  const report = actions.analyticsReport('teacher', 'ทุกห้อง', 'all', null, null,
    plan('attendance', 'compare', { start: '2026-12-01', end: '2026-12-03', days: 3 }));
  assert.match(report.text, /มีบันทึก 3\/6 ห้อง-วัน/);
  assert.match(report.text, /มา 2 สาย 1 ขาด 1 ลา 1 ยังไม่เช็ก 1/);
  assert.match(report.text, /หน่วยรายชื่อ-วัน/);
  assert.equal(actions.analyticsReport('other', 'ทุกห้อง', 'all', null, null, plan('score')).ok, false);
});
test('scope selection binds IDs and identity; expanding to all removes room filters and preserves year', () => {
  const a = room('a', 'คณิตศาสตร์', 2568), b = room('b', 'ภาษาไทย', 2568), c = room('c', 'วิทยาศาสตร์');
  const { actions } = fixture([a, b, c]);
  const selected = actions.analyticsRooms('teacher', 'คณิตศาสตร์ ป.3/1 ปีการศึกษา 2568', 'choose');
  assert.equal(selected.rooms.length, 1);
  const identity = selected.rooms[0].identity;
  assert.equal(actions.analyticsReport('teacher', 'คณิตศาสตร์ ป.3/1 ปีการศึกษา 2568', 'single', 'a', identity, plan('score')).ok, true);
  a.className = 'ห้องใหม่';
  assert.equal(actions.analyticsReport('teacher', 'คณิตศาสตร์ ป.3/1 ปีการศึกษา 2568', 'single', 'a', identity, plan('score')).ok, false);
  const all = analytics.allQuery('คณิตศาสตร์ ป.3/1 ปีการศึกษา 2568');
  const rooms = actions.analyticsRooms('teacher', all, 'all');
  assert.deepEqual(Array.from(rooms.rooms, r => r.id).sort(), ['a', 'b']);
  const expanded = actions.analyticsRooms('teacher', 'คณิตศาสตร์ ป.3/1 ปีการศึกษา 2568', 'all');
  assert.deepEqual(Array.from(expanded.rooms, r => r.id).sort(), ['a', 'b']);
});
test('trend uses paired marks and labels item order when dates are unavailable', () => {
  const c = room('math', 'คณิตศาสตร์');
  delete c.scores.items[0].date;
  delete c.scores.items[1].date;
  c.scores.marks.y.b = '';
  const { actions } = fixture([c]);
  const report = actions.analyticsReport('teacher', 'ทุกห้อง', 'all', null, null, plan('score'));
  assert.match(report.text, /ตามลำดับงาน ไม่ใช่เวลา/);
  assert.match(report.text, /1 รายชื่อที่มีคะแนนทั้งสองช่วง/);
  c.scores.marks.y.a = false;
  assert.match(actions.analyticsReport('teacher', 'ทุกห้อง', 'all', null, null, plan('score')).text, /ยังไม่มีคะแนนครบ/);
});
test('missing attendance days and invalid rosters do not create absent counts', () => {
  const c = room('math', 'คณิตศาสตร์');
  const range = { start: '2026-11-01', end: '2026-11-02', days: 2 };
  const { actions } = fixture([c]);
  let result = actions.analyticsReport('teacher', 'ทุกห้อง', 'all', null, null, plan('attendance', 'summary', range));
  assert.match(result.text, /มีบันทึก 0\/2 ห้อง-วัน/);
  assert.doesNotMatch(result.text, /ขาด 0/);
  c.students[1].id = 'a';
  result = actions.analyticsReport('teacher', 'ทุกห้อง', 'all', null, null, plan('attendance', 'summary', range));
  assert.match(result.text, /ไม่มีข้อมูลเพียงพอ/);
});
