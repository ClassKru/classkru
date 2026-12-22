const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('js/reports.js','utf8').split('// Smart roster import stays in the existing direct import modal.')[1];
function fixture() {
  const context = vm.createContext({appState:{classes:[{id:'room',students:[{no:1,studentCode:'00123',name:'มาลี ใจดี'}]}]}});
  vm.runInContext(source,context);
  return {context,run:code=>vm.runInContext(code,context)};
}
test('paste preserves codes, Thai digits and quoted CSV',()=>{
  const {run}=fixture();
  const grid=run(`smartParse('เลขที่,รหัสนักเรียน,ชื่อ\\n๑,00123,"มาลี ใจดี"')`);
  assert.equal(grid[1][1],'00123');
  assert.equal(run("smartDigits('๑๒')"),'12');
});
test('existing numbers and codes and duplicate rows are flagged',()=>{
  const {run}=fixture();
  run("smartRoster={id:'room',rows:[{no:'1',code:'',name:'กานต์'},{no:'2',code:'00123',name:'ดาว'},{no:'3',code:'004',name:'นที'},{no:'4',code:'004',name:'มีนา'}]}; smartValidate()");
  assert.deepEqual(Array.from(run('smartRoster.rows.map(r=>r.error)')),['ข้อมูลซ้ำ','ข้อมูลซ้ำ','','ข้อมูลซ้ำ']);
});
test('mapping preserves leading zeros and excludes nickname when selected separately',()=>{
  const {run}=fixture();
  run("smartRoster={index:0,sheets:[{grid:[['ชื่อ','รหัส'],['มาลี','00123']]}],map:{firstName:0,code:1},start:2}; smartPopulate()");
  assert.equal(run('smartRoster.rows[0].code'),'00123');
  assert.equal(run('smartRoster.rows[0].name'),'มาลี');
});
test('sample school preamble and nickname do not replace the real name header',()=>{
  const parser=require('../js/student-import.js');
  const grid=[['โรงเรียนตัวอย่าง • ข้อมูลสมมติ'],['วิทยาศาสตร์ ป.5/1'],[],
    ['เลขที่','รหัสนักเรียน','คำนำหน้า','ชื่อเล่น','ชื่อจริง','นามสกุล','คะแนน'],
    ['1','00101','ด.ช.','กัน','กานต์','ใจดี','8']];
  const table=parser.detectTable(grid);
  assert.equal(table.headerRow,3);
  assert.equal(table.mapping.firstName,4);
  assert.equal(table.headers[4],'ชื่อจริง');
  assert.equal(parser.recordsFromTable(table)[0].name,'ด.ช. กานต์ ใจดี');
});
test('mobile mapping constrains intrinsic control widths',()=>{
  const css=fs.readFileSync('css/04-modal-misc.css','utf8');
  assert.match(css,/\.smart-map label[^\n]*min-width:0/);
  assert.match(css,/\.smart-map select[^\n]*width:100%/);
});
