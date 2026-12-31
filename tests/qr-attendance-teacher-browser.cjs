// Synthetic teacher window, real QR page and local QR renderer. No backend.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.resolve(__dirname,'..'), home = process.env.PLAYWRIGHT_HOME;
if (home && !process.env.PLAYWRIGHT_BROWSERS_PATH) process.env.PLAYWRIGHT_BROWSERS_PATH=path.join(home,'browsers');
const engines=require(home ? path.join(home,'node_modules/playwright') : 'playwright');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const source=read('js/attendance.js');
const slice=source.slice(source.indexOf('function makeQrAttendanceCode()'),source.indexOf('// แก้ไขข้อมูลนักเรียน'));
const fixture=`
let activeQrAttendance=null, qrAttendancePollTimer=null, swipeClassId='a', swipeSelectedDate='2026-12-03';
let swipeResults={}, swipeHistory=[];
const appState={activeWebScreen:'checkin',classes:[{id:'a',subject:'คณิตศาสตร์',className:'ป.3/1',students:[{id:'s1',name:'ทดสอบ'}]},{id:'b',subject:'ภาษาไทย',className:'ป.3/2',students:[]}]};
localStorage.setItem('classmanager_email','synthetic@example.test');
const calls=[];
const supabaseClient={rpc:async (name,args)=>{calls.push(name);return {data:name==='attendance_qr_teacher_snapshot'?{marks:[{student_id:'s1',student_name:'นักเรียนทดสอบ'}]}:{}};}};
function getTodayString(x){return x}
function getNowDate(){return '2026-12-03'}
function isSwipeDateAllowed(){return true}
function showToast(){}
function navigateToWebScreen(_,id){swipeClassId=id}
function autoSaveAttendance(){}
function updateSwipeSummary(){}
function renderDesktopSwipeTable(){}
function renderSwipeCard(){}
function switchRoom(){swipeClassId='b'}
`+slice;
const index=read('index.html'), modal=index.slice(index.indexOf('<div class="modal-overlay" id="modal-qr-attendance"'),index.indexOf('<!-- กรอกคะแนนด้วย QR แบบสแกนต่อเนื่อง -->'));
const html='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/css/01-base-layout.css"><link rel="stylesheet" href="/css/06-attendance.css"></head><body>'+
  '<button id="open" onclick="openQrAttendanceTeacher()">ด่วน</button><button id="switch" onclick="switchRoom()">เปลี่ยนห้อง</button>'+modal+
  '<script src="/js/vendor/qrcode.min.js"></script><script src="/fixture.js"></script></body></html>';
const server=http.createServer((req,res)=>{
  const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);
  if (!name) {res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html);}
  if (name==='fixture.js') {res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(fixture);}
  const file=path.resolve(root,name);
  if (!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()) {res.writeHead(404);return res.end();}
  res.writeHead(200,{'Content-Type':name.endsWith('.css')?'text/css':name.endsWith('.js')?'text/javascript':'text/html; charset=utf-8'});
  fs.createReadStream(file).pipe(res);
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try {
    for (const engine of ['firefox','webkit']) {
      const browser=await engines[engine].launch({headless:true});
      try {
        for (const width of [1440,390,320]) {
          const context=await browser.newContext({viewport:{width,height:850}});
          await context.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__copied=t;}}}));
          const page=await context.newPage();
          await page.goto('http://127.0.0.1:'+server.address().port+'/');
          const [child]=await Promise.all([page.waitForEvent('popup'),page.locator('#open').click()]);
          await child.locator('#qat-status[data-state="live"]').waitFor();
          await child.locator('#qat-code canvas:visible, #qat-code img:visible').first().waitFor();
          assert.equal(await child.locator('#qat-present').textContent(),'1');
          assert.match(await child.locator('#qat-context').textContent(),/คณิตศาสตร์/);
          assert.doesNotMatch(await child.locator('body').innerText(),/QA[A-Z2-9]{6}|https?:\/\//);
          assert.ok(await child.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
          if (process.env.QAT_SCREENSHOTS) {
            fs.mkdirSync(process.env.QAT_SCREENSHOTS,{recursive:true});
            await child.screenshot({path:path.join(process.env.QAT_SCREENSHOTS,engine+'-'+width+'.png'),fullPage:true});
          }
          await child.locator('#qat-copy').click();
          assert.match(await child.evaluate(()=>window.__copied),/attendance-qr\.html\?code=/);
          await child.locator('#qat-close').click();
          await child.locator('#qat-status').filter({hasText:'ปิด QR แล้ว'}).waitFor();
          assert.ok(await page.evaluate(()=>calls.includes('attendance_qr_close_session')));
          await child.close();
          if (width === 390) {
            const [other] = await Promise.all([page.waitForEvent('popup'),page.locator('#open').click()]);
            await other.locator('#qat-status[data-state="live"]').waitFor();
            await page.locator('#switch').click();
            await other.locator('#qat-status[data-state="warning"]').waitFor({timeout:10000});
            assert.equal(await other.locator('#qat-code canvas, #qat-code img').count(),0);
            await other.locator('#qat-close').click();
            await other.locator('#qat-status').filter({hasText:'ปิด QR แล้ว'}).waitFor();
            await other.close();
            await page.evaluate(()=>{swipeClassId='a';});
          }
          await page.evaluate(()=>{window.open=()=>null;});
          await page.locator('#open').click();
          await page.locator('#modal-qr-attendance.show').waitFor();
          assert.equal(await page.locator('#qr-attendance-code, #qr-attendance-link').count(),0);
          await context.close();
          console.log(engine,width,'passed');
        }
      } finally {await browser.close();}
    }
  } finally {server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
