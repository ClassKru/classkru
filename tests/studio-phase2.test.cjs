'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(require.resolve('../js/dashboard.js'), 'utf8'), context);
test('today summary deduplicates periods and treats zero scores as recorded', () => {
  const classes = [{id:'a', students:[{id:'s'},{id:'t'}], attendance:{today:{s:'absent',t:'present'}},
    scores:{items:[{id:'i'},{id:'j'}],marks:{i:{s:0,t:4},j:{s:2}}}}];
  const result = context.studioTodaySummary([{classId:'a',period:1},{classId:'a',period:1},{classId:'a',period:2}], classes, 'today');
  assert.equal(result.total,2);
  assert.equal(result.checked,2);
  assert.equal(result.absent,1);
  assert.equal(result.missingItems,1);
  assert.equal(result.firstScore,'a');
});
test('missing attendance is unchecked and does not invent absences', () => {
  const result = context.studioTodaySummary([{classId:'a',period:1}], [{id:'a',students:[{id:'s'}]}], 'today');
  assert.equal(result.checked,0);
  assert.equal(result.unchecked,1);
  assert.equal(result.absent,0);
  assert.equal(result.firstUnchecked,'a');
});
test('distinct absent students and per-class score drilldowns', () => {
  const classes = ['a','b'].map(id => ({id, students:[{id:'s',studentCode:'123'}],
    attendance:{today:{s:'absent'}}, scores:{items:[{id:'i'}],marks:{}}}));
  const result = context.studioTodaySummary([{classId:'x',period:1},{classId:'a',period:2}], classes, 'today');
  assert.equal(result.absent,1);
  assert.equal(result.firstPeriod,'a');
  assert.equal(result.absentClasses.length,2);
  assert.equal(result.scoreClasses.length,2);
});
