const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('js/extras.js','utf8');
const section=source.slice(source.indexOf("  'add-student': ["),source.indexOf('  checkin: ['));
test('student tour has five informational targets without forced student actions',()=>{
  assert.equal((section.match(/target:/g)||[]).length,5);
  for(const id of ['#btn-students-import-excel','#smart-drop','#smart-paste-tab','#btn-students-join-activity','#btn-add-student-roster']) assert(section.includes(id));
  assert(!section.includes('ensureStudentModalOpen'));
  assert(!section.includes('openClassJoinActivity'));
});
test('mobile student tour keeps its ring and import draft reuse',()=>{
  assert.match(fs.readFileSync('css/01-base-layout.css','utf8'),/tour-student \.tour-ring/);
  assert.match(fs.readFileSync('js/reports.js','utf8'),/smartRoster && smartRoster.id === id/);
});
