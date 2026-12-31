const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
function fixture() {
  const calls = [], elements = new Map(), storage = new Map([['classmanager_email','teacher@example.test']]);
  const el = id => {
    if (!elements.has(id)) elements.set(id, {textContent:'', innerHTML:'', className:'',
      classList:{add(){},remove(){}}, replaceChildren(){}, style:{}});
    return elements.get(id);
  };
  const context = vm.createContext({
    window:{location:{href:'https://example.test/index.html#checkin'},open:()=>null},
    localStorage:{getItem:k=>storage.get(k)}, document:{getElementById:el},
    appState:{activeWebScreen:'checkin',classes:[{id:'a',subject:'คณิต',className:'ป.3/1',
      students:[{id:'s1',name:'ทดสอบ'}]},{id:'b',students:[]}]},
    swipeClassId:'a', swipeSelectedDate:'2026-12-03', swipeResults:{}, swipeHistory:[],
    getTodayString:x=>x, getNowDate:()=> '2026-12-03', isSwipeDateAllowed:()=>true,
    supabaseClient:{rpc:async (name,args)=>{calls.push([name,args]);return {data:{marks:[]}};}},
    showToast(){}, navigateToWebScreen(){}, autoSaveAttendance(){}, updateSwipeSummary(){},
    renderDesktopSwipeTable(){}, renderSwipeCard(){}, setInterval:()=>1, clearInterval(){},
    navigator:{clipboard:{writeText:async()=>{}}}, URLSearchParams
  });
  vm.runInContext('let activeQrAttendance=null, qrAttendancePollTimer=null;',context);
  const source=fs.readFileSync('js/attendance.js','utf8');
  vm.runInContext(source.slice(source.indexOf('function makeQrAttendanceCode()'),source.indexOf('// แก้ไขข้อมูลนักเรียน')),context);
  return {context,calls,storage,el,run:code=>vm.runInContext(code,context)};
}
test('creates one session, keeps student link and polls only the bound room', async () => {
  const {run,calls,context} = fixture();
  const [a,b] = await Promise.all([run('ensureQrAttendanceSession()'),run('ensureQrAttendanceSession()')]);
  assert.equal(a,b); assert.equal(calls.filter(x=>x[0]==='attendance_qr_create_session').length,1);
  assert.match(run('getQrAttendanceLink(activeQrAttendance.code)'),/attendance-qr\.html\?code=QA/);
  context.swipeClassId='b';
  await assert.rejects(run('readQrAttendanceSnapshot(activeQrAttendance)'));
  assert.equal(calls.filter(x=>x[0]==='attendance_qr_teacher_snapshot').length,0);
});
test('late snapshot cannot apply to a changed room or account', async () => {
  const {run,context,storage} = fixture();
  await run('ensureQrAttendanceSession()');
  let finish;
  context.supabaseClient.rpc=()=>new Promise(resolve=>{finish=resolve;});
  const pending=run('readQrAttendanceSnapshot(activeQrAttendance)');
  storage.set('classmanager_email','other@example.test');
  finish({data:{marks:[{student_id:'s1'}]}});
  await assert.rejects(pending);
  assert.equal(Object.keys(context.swipeResults).length,0);
});
test('popup fallback and close keep raw links out of UI', async () => {
  const {run,calls,el} = fixture();
  run('openQrAttendanceTeacher()');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls[0][0],'attendance_qr_create_session');
  assert.equal(el('qr-attendance-link').textContent,'');
  assert.equal(await run('closeActiveQrAttendanceSession()'),true);
  assert.equal(calls.at(-1)[0],'attendance_qr_close_session');
});
