const test=require('node:test');
const assert=require('node:assert/strict');
const {splitName,fullName,nameKey,issue,joinUrl}=require('../js/qr-roster.js');

test('prefixes normalize once without guessing a prefix',()=>{
  assert.deepEqual(splitName('ด.ญ. เด็กหญิง มินา สุขใจ'),{prefix:'เด็กหญิง',name:'มินา สุขใจ'});
  assert.equal(fullName('ด.ช.กานต์ ใจดี','เด็กชาย'),'เด็กชาย กานต์ ใจดี');
  assert.equal(fullName('กานต์ ใจดี',''),'กานต์ ใจดี');
  assert.equal(nameKey('น.ส. มินา สุขใจ'),nameKey('นางสาวมินา สุขใจ'));
});
test('duplicate checks retain code zeros and distinguish missing numbers',()=>{
  const row={name:'เด็กชาย กานต์ ใจดี',student_no:2,student_code:'00102'};
  assert.equal(issue(row,[],[]),'');
  assert.equal(issue(row,[{name:'คนอื่น',student_no:2}],[]),'เลขที่ซ้ำ');
  assert.equal(issue(row,[],[{name:'คนอื่น',student_code:'00102'}]),'รหัสซ้ำ');
  assert.equal(issue(row,[],[{name:'ด.ช.กานต์ ใจดี',student_no:3}]),'ชื่อซ้ำ');
  assert.equal(issue({...row,student_no:''},[],[]),'กรอกชื่อและเลขที่ให้ถูกต้อง');
});
test('join link removes teacher-only query and hash',()=>{
  assert.equal(joinUrl('https://classkru.com/join-activity.html?classId=secret&mode=roster#x','abc'),
    'https://classkru.com/join-activity.html?roster=abc');
});
