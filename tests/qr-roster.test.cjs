const test=require('node:test');
const assert=require('node:assert/strict');
const {splitName,fullName,nameKey,issue,joinUrl,pendingSubmission}=require('../js/qr-roster.js');

test('prefixes normalize once without guessing a prefix',()=>{
  assert.deepEqual(splitName('ด.ญ. เด็กหญิง มินา สุขใจ'),{prefix:'เด็กหญิง',name:'มินา สุขใจ'});
  assert.equal(fullName('ด.ช.กานต์ ใจดี','เด็กชาย'),'เด็กชาย กานต์ ใจดี');
  assert.equal(fullName('กานต์ ใจดี',''),'กานต์ ใจดี');
  assert.equal(nameKey('น.ส. มินา สุขใจ'),nameKey('นางสาวมินา สุขใจ'));
  assert.equal(fullName('น้ำใส คำดี',''),'น้ำใส คำดี');
  assert.equal(nameKey('น้ำใส คำดี'),nameKey('น้ําใส คําดี'));
});
test('pending submission reuses the same token after reload and clears on confirmation',()=>{
  const data=new Map();
  const storage={get length(){return data.size;},key:i=>Array.from(data.keys())[i],getItem:k=>data.get(k)||null,
    setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const code='a'.repeat(32), payload={p_code:code,p_token:'11111111-1111-4111-8111-111111111111',p_name:'น้ำใส คำดี',p_no:2,p_student_code:'001'};
  assert.deepEqual(pendingSubmission(storage,code,payload,1000),payload);
  assert.deepEqual(pendingSubmission(storage,code,{...payload,p_token:'22222222-2222-4222-8222-222222222222'},2000),payload);
  pendingSubmission(storage,code,null,2000);
  assert.equal(storage.length,0);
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
