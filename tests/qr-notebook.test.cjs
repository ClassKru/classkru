const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('js/qr-notebook.js','utf8');
const scanner = fs.readFileSync('js/qr-scores.js','utf8');
function fixture() {
  const room = {id:'a',subject:'คณิตศาสตร์',className:'ป.3/1',academicYear:2569,
    students:[{id:'s1',studentCode:'001',name:'ทดสอบ หนึ่ง'},{id:'s2',studentCode:'002'}],
    scores:{items:[{id:'w',name:'สมุด',max:10}],marks:{w:{s1:0}}},notes:{other:'keep'}};
  const other = {id:'b',subject:'ภาษาไทย',className:'ป.3/2',academicYear:2569,students:[{id:'s3',studentCode:'003'}],scores:{items:[]}};
  const ctx = vm.createContext({appState:{classes:[room,other]},console,JSON,Date,Number,String,Set,Promise,
    document:{addEventListener(){}},localStorage:{getItem:()=> 'teacher@example.test'},
    ensureScores:c=>c.scores,saveStateLocalOnly(){}});
  vm.runInContext(scanner,ctx); vm.runInContext(source,ctx);
  return {ctx,room,run:s=>vm.runInContext(s,ctx)};
}
test('submission is independent of grades, including zero and undo',()=>{
  const {run,room}=fixture();
  run("qrNotebookApply(appState.classes[0],'w','s2','submit','2026-12-31T00:00:00Z')");
  assert.equal(room.scores.marks.w.s1,0); assert.equal(room.scores.marks.w.s2,undefined);
  assert.equal(room.notes.other,'keep');
  assert.equal(run("qrNotebookProgress(appState.classes[0],'w','submit').done"),1);
  run("qrNotebookApply(appState.classes[0],'w','s2','submit',null)");
  assert.equal(run("qrNotebookProgress(appState.classes[0],'w','submit').done"),0);
  assert.equal(run("qrNotebookProgress(appState.classes[0],'w','score').done"),1);
});
test('scoped QR, legacy codes, duplicate and wrong room protection',()=>{
  const {run}=fixture();
  assert.equal(run("qrNotebookResolve('CKSTU:a:s1',appState.classes[0]).id"),'s1');
  assert.equal(run("qrNotebookResolve('CKSTU:b:s3',appState.classes[0])"),null);
  assert.equal(run("qrNotebookResolve('CKSTU:001',appState.classes[0]).id"),'s1');
  run("appState.classes[1].students.push({id:'s4',studentCode:'001'})");
  assert.equal(run("qrNotebookResolve('CKSTU:001',appState.classes[0])"),null);
  assert.equal(run("qrNotebookResolve('CKSTU:a:s1',appState.classes[0]).id"),'s1');
});
test('score validation rejects wrong room and out of range, accepts zero/full',()=>{
  const {run}=fixture();
  assert.equal(run("qrNotebookValidate(appState.classes[0],'w','s1','score',0)"),'');
  assert.equal(run("qrNotebookValidate(appState.classes[0],'w','s1','score',10)"),'');
  assert.ok(run("qrNotebookValidate(appState.classes[0],'w','s1','score',11)"));
  assert.ok(run("qrNotebookValidate(appState.classes[0],'w','s3','submit','now')"));
});
test('cloud write fails closed without authenticated identity',async()=>{
  const {run,ctx,room}=fixture();
  ctx.supabaseClient={auth:{getUser:async()=>({data:{user:{id:'x',email:'other@example.test'}}})}};
  const result=await run("qrNotebookPersist('a','w','s2','submit',null,'now')");
  assert.equal(result.success,false); assert.equal(room.notes.qrNotebookSubmissionsV1,undefined);
});
function relationalFixture() {
  const f=fixture(), calls=[];
  const rows={
    classrooms:[{teacher_id:'teacher',id:'a',notes:{other:'keep',qrNotebookSubmissionsV1:{w:{s1:'earlier'}}},updated_at:'v1',deleted_at:null}],
    score_items:[{teacher_id:'teacher',classroom_id:'a',id:'w',max_score:10,deleted_at:null}],
    classroom_students:[{teacher_id:'teacher',classroom_id:'a',student_id:'s2',deleted_at:null}],
    student_scores:[]
  };
  f.ctx.relationalMode='ready';f.ctx.relationalTeacherIdValue='teacher';
  f.ctx.supabaseClient={auth:{getUser:async()=>({data:{user:{id:'teacher',email:'teacher@example.test'}}})},from(table){
    let filters=[],patch=null,insert=null;
    const match=()=>rows[table].filter(row=>filters.every(([k,v])=>row[k]===v));
    const q={select(){return q},eq(k,v){filters.push([k,v]);calls.push([table,k,v]);return q},is(k,v){filters.push([k,v]);return q},
      maybeSingle:async()=>({data:match()[0]||null}),update(p){patch=p;return q},insert(p){insert=p;return q},
      then(resolve){if(insert){rows[table].push({...insert,deleted_at:null});return resolve({data:[insert]});}
        const matches=match();matches.forEach(r=>Object.assign(r,patch,table==='classrooms'?{updated_at:'v2'}:{}));
        resolve({data:matches});}};
    return q;
  }};
  return {...f,rows,calls};
}
test('relational receipt CAS uses timestamp, preserves other notes and never writes scores',async()=>{
  const {run,rows,calls,room}=relationalFixture();
  const result=await run("qrNotebookPersist('a','w','s2','submit',null,'now')");
  assert.equal(result.success,true);
  assert.equal(rows.classrooms[0].notes.other,'keep');
  assert.equal(rows.classrooms[0].notes.qrNotebookSubmissionsV1.w.s1,'earlier');
  assert.equal(rows.classrooms[0].notes.qrNotebookSubmissionsV1.w.s2,'now');
  assert.equal(rows.student_scores.length,0);assert.equal(room.scores.marks.w.s2,undefined);
  assert.ok(calls.some(([,k])=>k==='updated_at'));assert.ok(!calls.some(([,k])=>k==='notes'));
  assert.equal((await run("qrNotebookPersist('a','w','s2','submit',null,'duplicate')")).success,false);
  assert.equal((await run("qrNotebookPersist('a','w','s2','submit','now',null)")).success,true);
  assert.equal(rows.classrooms[0].notes.qrNotebookSubmissionsV1.w.s2,undefined);
});
test('score zero, conditional undo and changed values are protected',async()=>{
  const {run,rows,room}=relationalFixture();
  assert.equal((await run("qrNotebookPersist('a','w','s2','score',null,0)")).success,true);
  assert.equal(room.scores.marks.w.s2,0);assert.equal(rows.student_scores[0].score,0);
  assert.equal((await run("qrNotebookPersist('a','w','s2','score',9,null)")).success,false);
  assert.equal((await run("qrNotebookPersist('a','w','s2','score',0,null)")).success,true);
  assert.ok(rows.student_scores[0].deleted_at);assert.equal(room.scores.marks.w.s2,undefined);
});
test('report distinguishes receipt from missing score without treating it as zero',()=>{
  const {ctx,room}=fixture();
  const scores=fs.readFileSync('js/scores.js','utf8');
  ctx.escapeScore=v=>String(v);ctx.clampMark=Number;ctx.ensureScores=c=>c.scores;ctx.scoreOrderedItems=c=>c.scores.items;
  const helper=scores.slice(scores.indexOf('function scoreReportHasReceipt'),scores.indexOf('function scoreReportMissingDetail'));
  const detail=scores.slice(scores.indexOf('function scoreReportStudentDetail'),scores.indexOf('function bindScoreReportStudentRows'));
  vm.runInContext(helper+detail,ctx);
  room.notes.qrNotebookSubmissionsV1={w:{s2:'now'}};
  const html=vm.runInContext("scoreReportStudentDetail(appState.classes[0],'s2')",ctx);
  assert.match(html,/ส่งแล้ว รอตรวจ/);assert.match(html,/มีคะแนน 0\/1/);
  assert.equal(room.scores.marks.w.s2,undefined);
});
