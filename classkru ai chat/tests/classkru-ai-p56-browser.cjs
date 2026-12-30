'use strict';
// Synthetic, loopback-only visual and interaction review. No application credentials or live API.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { firefox, webkit } = require('playwright');
const root = path.resolve(__dirname, '../..');
const output = process.env.CK_AI_SCREENSHOTS;
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const dock = index.match(/<div id="classkru-ai-dock"[\s\S]*?(?=\s*<section id="ck-ai-panel")/)[0];
const panel = index.match(/<section id="ck-ai-panel"[\s\S]*?<\/section>/)[0];
const memory = index.match(/<section id="ck-ai-memory-dialog"[\s\S]*?<\/section>/)[0];
const base = '/classkru%20ai%20chat/frontend/';
const shared=fs.readFileSync(path.join(root,'js/shared-utils.js'),'utf8');
const iconHelper=shared.slice(shared.indexOf('function ckUiIcon(name)'));
const harness = `<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/css/01-base-layout.css"><link rel="stylesheet" href="/css/06-attendance.css"><link rel="stylesheet" href="/css/07-scores.css"><link rel="stylesheet" href="/css/16-sidebar-redesign.css">
<link rel="stylesheet" href="https://cdn.hugeicons.com/font/hgi-stroke-rounded.css"><link rel="stylesheet" href="${base}css/16-classkru-ai-launcher.css"><link rel="stylesheet" href="${base}css/17-classkru-ai-panel.css">
<style>*{box-sizing:border-box}body{margin:0;font-family:Sarabun,sans-serif}.fixture{padding:32px;max-width:780px}.fixture h1{font-size:1.5rem}.fixture p{color:var(--text-muted)}#swipe-overlay{display:none}@media(max-width:640px){.fixture{padding:12px}}</style>
<div id="main-app">${dock}<main class="fixture"><h1>ห้องเรียนของฉัน</h1><p>ข้อมูลจำลองสำหรับตรวจหน้าตา ClassKru AI</p><section id="web-screen-students"><h2 id="web-students-detail-title">รายชื่อนักเรียน</h2>
<select id="web-student-class-filter"><option value="room-0" selected>ห้อง</option></select>
<div id="web-students-content-area"><span id="web-students-count-label"></span><div id="web-students-list" class="student-card-grid"></div></div>
<div id="web-students-empty-state"></div></section>
<div id="swipe-overlay"><div id="swipe-desktop-view"><div id="swipe-desktop-table-body"></div></div></div><div id="web-scores-matrix-wrap" hidden></div></main>${panel}${memory}</div>
<script>
const teacher='synthetic-teacher';
localStorage.setItem('classkru_state_owner_v1',teacher);
window.appState={activeWebScreen:'dashboard',classes:Array.from({length:16},(_,i)=>({id:'room-'+i,subject:i===0?'คณิตศาสตร์':i===1?'ภาษาไทย':'รายวิชา '+i,className:'ป.3/1',academicYear:2569,students:[{id:'s'+i,no:'1',name:'เด็กชายสมมติ ชื่อสกุลยาวสำหรับตรวจสอบ',nickname:'ต้นกล้า'},{id:'t'+i,no:'2',name:'เด็กหญิงตัวอย่าง สกุลจำลอง',nickname:'ใบชา'}],scores:{config:{ratio:{before:30,after:20,mid:20,final:30}},items:[{id:'x',name:'งานแรก',bucket:'before',max:20,date:'2026-11-01'},{id:'y',name:'งานสอง',bucket:'before',max:10,date:'2026-12-01'}],marks:{x:{['s'+i]:12,['t'+i]:20},y:{['s'+i]:0,['t'+i]:10}}},attendance:{'2026-12-03':{['s'+i]:'present',['t'+i]:'absent'}}}))};
${iconHelper}
let swipeClassId='room-0', swipeResults={s0:'present'}, currentClassId=null;
window.renderClassTabBar=()=>'';
window.getCurrentThaiAcademicYear=()=>2569;
window.syntheticProviderCalls=0;
window.getTodayString=()=> '2026-12-03';
window.syncBackgroundCloud=async()=>{};
window.navigateToWebScreen=(screen,id)=>{appState.activeWebScreen=screen;location.hash=screen+(id?':'+id:'');document.getElementById('web-student-class-filter').value=id||''};
window.supabaseClient={auth:{getSession:async()=>({data:{session:{access_token:'synthetic',user:{id:teacher}}}}),onAuthStateChange(){}}};
const realFetch=window.fetch.bind(window);
window.fetch=async(url,opts)=>{if(!String(url).includes('/api/ai/navigation'))return realFetch(url,opts);
window.syntheticProviderCalls++;const body=JSON.parse(opts.body);const action=body.mode==='compose'?null:{type:'navigate',target:'checkin',highlight:false};
return {ok:true,json:async()=>({reply:body.mode==='compose'?'เปิดหน้าที่เลือกแล้วค่ะ':'กำลังตรวจค่ะ',action,readIntent:null,conversationId:'00000000-0000-4000-8000-000000000001',continuationToken:'synthetic-token'})}};
</script>
<script src="/js/scores.js"></script><script src="/js/attendance.js"></script><script src="/js/students.js"></script>
<script>renderWebStudents();renderDesktopSwipeTable();renderScoreMatrix(appState.classes[0]);</script>
<script src="${base}js/classkru-ai-data-bridge.js"></script><script src="${base}js/classkru-ai-analytics.js"></script><script src="${base}js/classkru-ai-actions.js"></script>
<script>void syncBackgroundCloud()</script><script src="${base}js/classkru-ai-panel.js"></script><script src="${base}js/classkru-ai-launcher.js"></script></html>`;
const allowed = new Set([
  'css/01-base-layout.css','css/06-attendance.css','css/07-scores.css','css/16-sidebar-redesign.css','css/design-system.css',
  'js/scores.js','js/attendance.js','js/students.js',
  'classkru ai chat/assets/classkru-ai-actions.json',
  ...['16-classkru-ai-launcher.css','17-classkru-ai-panel.css'].map(x=>'classkru ai chat/frontend/css/'+x),
  ...['classkru-ai-analytics.js','classkru-ai-data-bridge.js','classkru-ai-actions.js','classkru-ai-panel.js','classkru-ai-launcher.js'].map(x=>'classkru ai chat/frontend/js/'+x)
]);
const server = http.createServer((req,res)=>{
  const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);
  if (!name) {res.setHeader('Content-Type','text/html; charset=utf-8'); return res.end(harness);}
  if (!allowed.has(name) && !/^assets\/student-avatar-cartoon-v[23]-\d+\.png$/.test(name) && !/^assets\/landing-v2\/[\w.-]+$/.test(name)) {res.statusCode=404; return res.end();}
  res.setHeader('Content-Type',name.endsWith('.css')?'text/css':name.endsWith('.json')?'application/json':name.endsWith('.png')?'image/png':name.endsWith('.woff2')?'font/woff2':'text/javascript');
  fs.createReadStream(path.join(root,name)).pipe(res);
});
(async()=>{
  if(output) fs.mkdirSync(output,{recursive:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  try {
    for(const [engine,launcher] of [['firefox',firefox],['webkit',webkit]]) {
      if (process.env.CK_AI_ENGINE && process.env.CK_AI_ENGINE !== engine) continue;
      const browser=await launcher.launch({headless:true});
      try {
        for(const [size,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}],['small',{width:320,height:640}]]) {
          if (process.env.CK_AI_SIZE && process.env.CK_AI_SIZE !== size) continue;
          const page=await browser.newPage({viewport});
          await page.route('https://**/*', route => route.abort());
          const errors=[]; page.on('pageerror', e => errors.push(e.message));
          await page.goto(url);
          await page.locator('.student-roster-card').first().waitFor();
          assert.equal(await page.locator('.student-roster-card').count(),2);
          const card=page.locator('.student-roster-card').first();
          assert.equal(await card.locator('.student-card-icon-btn:visible svg').count(),2);
          assert.equal(await card.getByRole('button',{name:'แก้ไขข้อมูลนักเรียน'}).isVisible(),true);
          assert.equal(await card.getByRole('button',{name:'ลบนักเรียน'}).isVisible(),true);
          assert.equal(await card.locator('.student-card-name-line').evaluate(el=>getComputedStyle(el).whiteSpace),'normal');
          assert.equal(await card.locator('.student-card-actions').evaluate(el=>getComputedStyle(el).display),'flex');
          assert.equal(await page.locator('.d-status-btn svg').count(),8);
          assert.equal(await page.locator('#swipe-overlay .d-manage-btn svg').count(),4);
          assert.equal(await page.locator('#web-scores-matrix-wrap .d-manage-btn svg').count(),4);
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
          assert.deepEqual(errors,[]);
          if(output) await page.screenshot({path:path.join(output,engine+'-'+size+'-roster.png')});
          await page.locator('#classkru-ai-launcher').click();
          await page.locator('#ck-ai-input').fill('นักเรียนคนไหนคะแนนต่ำกว่า 50 คณิตศาสตร์ ป.3/1');
          await page.locator('#ck-ai-send').click();
          await page.getByText(/เกณฑ์ คะแนนครบและต่ำกว่า 50/).waitFor();
          await page.locator('.ck-ai-message-choices button').first().click();
          await page.getByText(/ค่าเฉลี่ยห้อง 70/).waitFor();
          await page.getByText(/แนวโน้มตามวันที่/).waitFor();
          if(output) await page.screenshot({path:path.join(output,engine+'-'+size+'-student.png')});
          await page.getByRole('button',{name:'เลือกคนอื่น',exact:true}).click();
          await page.locator('.ck-ai-choice-search:visible').waitFor();
          assert.equal(await page.locator('.ck-ai-message-choices button:visible').count(),3);
          assert.equal(await page.evaluate(()=>window.syntheticProviderCalls),0);
          await page.locator('#ck-ai-input').fill('คะแนนของต้นกล้า');
          await page.locator('#ck-ai-input').press('Enter');
          await page.waitForFunction(()=>Array.from(document.querySelectorAll('.ck-ai-message.assistant p'))
            .filter(p=>p.textContent.includes('ค่าเฉลี่ยห้อง 70')).length>=2, null, {timeout:5000})
            .catch(async error => { console.error(await page.locator('#ck-ai-history').innerText()); throw error; });
          assert.equal(await page.evaluate(()=>window.syntheticProviderCalls),0);
          assert.equal(await page.evaluate(()=>Object.values(localStorage).some(v=>v.includes('เด็กชายสมมติ'))),false);
          await page.getByRole('button',{name:'เลือกคนอื่น',exact:true}).click();
          await page.evaluate(()=>{appState.classes[0].students[0].name='เปลี่ยนชื่อจำลอง';});
          await page.locator('.ck-ai-message-choices button:visible').first().click();
          await page.getByText(/รายชื่อหรือห้องเปลี่ยนแล้ว/).waitFor();
          await page.close();
        }
      } finally {await browser.close();}
      console.log(engine+' desktop/mobile/small passed');
    }
  } finally {server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
