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
const scoreSource=fs.readFileSync(path.join(root,'js/scores.js'),'utf8');
const attendanceSource=fs.readFileSync(path.join(root,'js/attendance.js'),'utf8');
const scoreHelpers=scoreSource.slice(scoreSource.indexOf('const SCORE_WK'),scoreSource.indexOf('function studentAttendancePct'))
  + '\n' + scoreSource.slice(scoreSource.indexOf('function scoreOrderedItems(c)'),scoreSource.indexOf('function scoreFileBase'));
const attendanceHelpers=attendanceSource.slice(attendanceSource.indexOf('function summarizeClassAttendanceForAi'),attendanceSource.indexOf('function escapeAttendanceHtml'));
const harness = `<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/css/01-base-layout.css"><link rel="stylesheet" href="${base}css/16-classkru-ai-launcher.css"><link rel="stylesheet" href="${base}css/17-classkru-ai-panel.css">
<style>*{box-sizing:border-box}body{margin:0;font-family:Sarabun,sans-serif}.fixture{padding:32px;max-width:780px}.fixture h1{font-size:1.5rem}.fixture p{color:var(--text-muted)}</style>
<div id="main-app">${dock}<main class="fixture"><h1>ห้องเรียนของฉัน</h1><p>ข้อมูลจำลองสำหรับตรวจหน้าตา ClassKru AI</p><h2 id="swipe-class-title">เช็กชื่อ</h2><h2 id="web-students-detail-title">รายชื่อนักเรียน</h2><input id="web-student-class-filter"></main>${panel}${memory}</div>
<script>
const teacher='synthetic-teacher';
localStorage.setItem('classkru_state_owner_v1',teacher);
window.appState={activeWebScreen:'dashboard',classes:Array.from({length:16},(_,i)=>({id:'room-'+i,subject:i===0?'คณิตศาสตร์':i===1?'ภาษาไทย':'รายวิชา '+i,className:'ป.3/1',academicYear:2569,students:[{id:'s'+i},{id:'t'+i}],scores:{config:{ratio:{before:30,after:20,mid:20,final:30}},items:[{id:'x',name:'งานแรก',bucket:'before',max:20,date:'2026-11-01'},{id:'y',name:'งานสอง',bucket:'before',max:10,date:'2026-12-01'}],marks:{x:{['s'+i]:12,['t'+i]:20},y:{['s'+i]:0,['t'+i]:10}}},attendance:{'2026-12-03':{['s'+i]:'present',['t'+i]:'absent'}}}))};
${scoreHelpers}
${attendanceHelpers}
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
<script src="${base}js/classkru-ai-data-bridge.js"></script><script src="${base}js/classkru-ai-analytics.js"></script><script src="${base}js/classkru-ai-actions.js"></script>
<script>void syncBackgroundCloud()</script><script src="${base}js/classkru-ai-panel.js"></script><script src="${base}js/classkru-ai-launcher.js"></script></html>`;
const allowed = new Set([
  'css/01-base-layout.css',
  'classkru ai chat/assets/classkru-ai-actions.json',
  ...['16-classkru-ai-launcher.css','17-classkru-ai-panel.css'].map(x=>'classkru ai chat/frontend/css/'+x),
  ...['classkru-ai-analytics.js','classkru-ai-data-bridge.js','classkru-ai-actions.js','classkru-ai-panel.js','classkru-ai-launcher.js'].map(x=>'classkru ai chat/frontend/js/'+x)
]);
const server = http.createServer((req,res)=>{
  const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);
  if (!name) {res.setHeader('Content-Type','text/html; charset=utf-8'); return res.end(harness);}
  if (!allowed.has(name)) {res.statusCode=404; return res.end();}
  res.setHeader('Content-Type',name.endsWith('.css')?'text/css':name.endsWith('.json')?'application/json':'text/javascript');
  fs.createReadStream(path.join(root,name)).pipe(res);
});
(async()=>{
  if(output) fs.mkdirSync(output,{recursive:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  try {
    for(const [engine,launcher] of [['firefox',firefox],['webkit',webkit]]) {
      const browser=await launcher.launch({headless:true});
      try {
        for(const [size,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}],['small',{width:320,height:640}]]) {
          const page=await browser.newPage({viewport});
          await page.goto(url);
          await page.locator('#classkru-ai-launcher').click();
          await page.locator('#ck-ai-input').fill('คะแนนเฉลี่ย คณิตศาสตร์ ป.3/1');
          await page.locator('#ck-ai-send').click();
          await page.getByText(/70\/100/).first().waitFor();
          await page.getByText(/ฐานน้ำหนักหมวดที่มีงาน 30/).waitFor();
          if(output) await page.screenshot({path:path.join(output,engine+'-'+size+'-score.png')});
          await page.getByRole('button',{name:'เปรียบเทียบทุกห้อง',exact:true}).click();
          await page.getByText(/หน้า 1\/4/).waitFor();
          await page.getByRole('button',{name:'หน้าถัดไป',exact:true}).click();
          await page.getByText(/หน้า 2\/4/).waitFor();
          await page.locator('#ck-ai-input').fill('สรุปการเข้าเรียนย้อนหลัง 2 วัน ทุกห้อง');
          await page.locator('#ck-ai-send').click();
          await page.getByText(/มีบันทึก 16\/32 ห้อง-วัน/).waitFor();
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
          if(output) await page.screenshot({path:path.join(output,engine+'-'+size+'-attendance.png')});
          assert.equal(await page.evaluate(()=>appState.activeWebScreen),'dashboard');
          await page.locator('#ck-ai-input').fill('ร่างข้อความ');
          await page.locator('#ck-ai-minimize').click();
          await page.locator('#classkru-ai-launcher').click();
          assert.equal(await page.locator('#ck-ai-input').inputValue(),'ร่างข้อความ');
          await page.close();
        }
      } finally {await browser.close();}
      console.log(engine+' desktop/mobile/small passed');
    }
  } finally {server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
