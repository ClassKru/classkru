const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = p => fs.readFileSync(p, 'utf8');

test('question QR preserves the current class and guards dates before opening', () => {
  const source = read('js/attendance.js');
  const fn = source.slice(source.indexOf('function openAttendanceActivity()'), source.indexOf('function clearSwipeChecks()'));
  const calls = [];
  const context = vm.createContext({
    appState: { classes: [{ id: 'a' }] }, swipeClassId: 'a', swipeSelectedDate: 'today',
    getNowDate: () => 'today', getTodayString: x => x, isSwipeDateAllowed: () => true,
    ensureSwipeDateAllowed: () => calls.push('confirm'),
    showToast: (...args) => calls.push(['toast', ...args]),
    URLSearchParams, localStorage: { setItem: (...args) => calls.push(['save', ...args]) },
    window: { open: (...args) => calls.push(['open', ...args]) }
  });
  vm.runInContext(fn, context);
  vm.runInContext('openAttendanceActivity()', context);
  assert.equal(calls[1][0], 'open');
  assert.match(calls[1][1], /classId=a&mode=teacher/);
  calls.length = 0;
  vm.runInContext("swipeSelectedDate='yesterday'; openAttendanceActivity()", context);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'toast');
  calls.length = 0;
  vm.runInContext("swipeSelectedDate='today'; swipeClassId='missing'; openAttendanceActivity()", context);
  assert.equal(calls[0][0], 'toast');
  calls.length = 0;
  vm.runInContext("swipeClassId='a'; isSwipeDateAllowed=()=>false; openAttendanceActivity()", context);
  assert.deepEqual(calls, ['confirm']);
});

test('QR entry points have distinct names and retain their original handlers', () => {
  const tools = read('js/tools.js'), index = read('index.html');
  assert.match(tools, /เช็คชื่อ QR แบบด่วน/);
  assert.match(tools, /เช็คชื่อ QR แบบตอบคำถาม/);
  assert.match(tools, /openQrAttendanceTeacher\(c\.id\)/);
  assert.match(tools, /openAttendanceActivity\(\)/);
  assert.match(index, /onclick="openAttendanceActivity\(\)"/);
  assert.match(index, /onclick="copyQrAttendanceLink\(\)"/);
});
