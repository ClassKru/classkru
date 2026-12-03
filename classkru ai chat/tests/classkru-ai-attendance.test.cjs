'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../../js/attendance.js'), 'utf8');
const start = source.indexOf('function summarizeClassAttendanceForAi(');
const end = source.indexOf('\nwindow.ClassKruAttendanceRead', start);
assert.ok(start >= 0 && end > start, 'attendance read helper is present');
const summarize = Function(`${source.slice(start, end)}\nreturn summarizeClassAttendanceForAi;`)();

test('daily attendance aggregate distinguishes no record, empty legacy record, and recorded zero absences', () => {
  const classroom = { students: [{ id: 's1' }, { id: 's2' }] };
  assert.deepEqual(summarize(classroom, '2026-12-03'), { ok: true, recorded: false, total: 2 });
  classroom.attendance = { '2026-12-03': {} };
  assert.deepEqual(summarize(classroom, '2026-12-03'), { ok: true, recorded: false, total: 2 });
  classroom.attendance['2026-12-03'] = { s1: 'present', s2: 'late' };
  assert.deepEqual(summarize(classroom, '2026-12-03'), {
    ok: true, recorded: true, total: 2, present: 1, late: 1, absent: 0, leave: 0, unmarked: 0
  });
});

test('daily attendance aggregate rejects invalid rosters and unknown statuses', () => {
  assert.deepEqual(summarize({ students: [{ id: 's1' }, { id: 's1' }] }, '2026-12-03'), { ok: false, reason: 'invalid_roster' });
  assert.deepEqual(summarize({ students: [{ id: 's1' }], attendance: { '2026-12-03': { s1: 'excused-ish' } } }, '2026-12-03'), { ok: false, reason: 'invalid_attendance_status' });
});
