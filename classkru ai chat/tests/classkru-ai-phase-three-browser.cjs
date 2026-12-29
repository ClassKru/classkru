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
const harness = `<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/css/01-base-layout.css"><link rel="stylesheet" href="${base}css/16-classkru-ai-launcher.css"><link rel="stylesheet" href="${base}css/17-classkru-ai-panel.css">
<style>*{box-sizing:border-box}body{margin:0;font-family:Sarabun,sans-serif}.fixture{padding:32px;max-width:780px}.fixture h1{font-size:1.5rem}.fixture p{color:var(--text-muted)}</style>
<div id="main-app">${dock}<main class="fixture"><h1>ห้องเรียนของฉัน</h1><p>ข้อมูลจำลองสำหรับตรวจหน้าตา ClassKru AI</p><h2 id="swipe-class-title">เช็กชื่อ</h2><h2 id="web-students-detail-title">รายชื่อนักเรียน</h2><input id="web-student-class-filter"></main>${panel}${memory}</div>
<script>
const teacher='synthetic-teacher';
localStorage.setItem('classkru_state_owner_v1',teacher);
window.appState={activeWebScreen:'dashboard',classes:Array.from({length:16},(_,i)=>({id:'room-'+i,subject:i===0?'คณิตศาสตร์':i===1?'ภาษาไทย':'รายวิชา '+i,className:'ป.3/1',academicYear:2569,students:[{id:'s'+i},{id:'t'+i}],scores:{items:[{id:'work',max:100}],marks:{work:{['s'+i]:80,['t'+i]:70}}}}))};
window.scoreOrderedItems=c=>c.scores.items;
window.effectiveGrade=()=> '4';
window.ClassKruAttendanceRead={summarize:(c,date)=>({ok:true,recorded:date==='2026-12-03',total:2,present:1,absent:1,late:0,leave:0,unmarked:0})};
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
<script src="${base}js/classkru-ai-data-bridge.js"></script><script src="${base}js/classkru-ai-actions.js"></script>
<script>void syncBackgroundCloud()</script><script src="${base}js/classkru-ai-panel.js"></script><script src="${base}js/classkru-ai-launcher.js"></script></html>`;
const allowed = new Set([
  'css/01-base-layout.css',
  'classkru ai chat/assets/classkru-ai-actions.json',
  ...['16-classkru-ai-launcher.css','17-classkru-ai-panel.css'].map(x=>'classkru ai chat/frontend/css/'+x),
  ...['classkru-ai-data-bridge.js','classkru-ai-actions.js','classkru-ai-panel.js','classkru-ai-launcher.js'].map(x=>'classkru ai chat/frontend/js/'+x)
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
          await page.locator('.ck-ai-welcome').waitFor();
          assert.equal(await page.locator('#classkru-ai-launcher').isVisible(),false);
          assert.equal(await page.locator('.ck-ai-suggestions button').count(),4);
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
          if(output) await page.screenshot({path:path.join(output,engine+'-'+size+'-welcome.png')});
          await page.locator('#ck-ai-minimize').click();
          await page.evaluate(()=>{appState.activeWebScreen='classrooms'; location.hash='classrooms';});
          await page.locator('#classkru-ai-launcher').click();
          assert.equal(await page.getByRole('button',{name:'พาไปหน้าเช็กชื่อ'}).isVisible(),true);
          assert.equal(await page.getByRole('button',{name:'อยากสร้างรายวิชา'}).isVisible(),true);
          await page.locator('#ck-ai-minimize').click();
          await page.evaluate(()=>{appState.activeWebScreen='dashboard'; location.hash='';});
          await page.locator('#classkru-ai-launcher').click();
          await page.getByRole('button',{name:'ดูข้อมูลห้องเรียน',exact:true}).click();
          await page.getByRole('button',{name:'จำนวนนักเรียน',exact:true}).click();
          await page.locator('.ck-ai-choice-search:visible').waitFor();
          if(output) await page.screenshot({path:path.join(output,engine+'-'+size+'-rooms.png')});
          await page.getByRole('button',{name:'ทุกห้อง',exact:true}).click();
          await page.getByText(/ทุกห้อง มีรายชื่อ 32 รายการ/).waitFor();
          await page.getByRole('button',{name:'ดูข้อมูลห้องเรียนอีกครั้ง'}).click();
          await page.getByRole('button',{name:'สรุปคะแนน',exact:true}).click();
          await page.locator('.ck-ai-choice-search:visible').fill('ภาษาไทย');
          await page.locator('.ck-ai-message-choices button:visible').click();
          await page.getByText(/ภาษาไทย.*มีรายการคะแนน 1 รายการ/).waitFor();
          await page.getByRole('button',{name:'เช็กชื่อ',exact:true}).last().click();
          await page.getByRole('button',{name:'เช็กชื่อด้วย QR',exact:true}).click();
          await page.locator('.ck-ai-choice-search:visible').fill('ภาษาไทย');
          await page.locator('.ck-ai-message-choices button:visible').click();
          await page.getByText(/ยืนยันเปิดหน้าเช็กชื่อ/).waitFor();
          assert.equal(await page.evaluate(()=>location.hash.startsWith('#checkin:')),false);
          if(output) await page.screenshot({path:path.join(output,engine+'-'+size+'-confirm.png')});
          await page.getByRole('button',{name:/เปิดหน้าเช็กชื่อ · ยืนยัน/}).click();
          await page.waitForFunction(()=>location.hash==='#checkin:room-1');
          await page.locator('#ck-ai-panel').waitFor({state:'hidden'});
          await page.locator('#classkru-ai-launcher').click();
          await page.locator('#ck-ai-input').fill('เช็คชื่อ');
          await page.locator('#ck-ai-input').press('Enter');
          await page.getByRole('button',{name:'เช็กชื่อปกติ',exact:true}).click();
          await page.locator('.ck-ai-choice-search:visible').fill('คณิตศาสตร์');
          await page.locator('.ck-ai-message-choices button:visible').click();
          await page.getByText(/ยืนยันเปลี่ยนห้อง/).waitFor();
          await page.getByRole('button',{name:'ยกเลิก',exact:true}).click();
          assert.equal(await page.evaluate(()=>location.hash),'#checkin:room-1');
          await page.locator('#ck-ai-input').fill('ดูข้อมูลห้องเรียน');
          await page.locator('#ck-ai-input').press('Enter');
          await page.getByRole('button',{name:'การเข้าเรียนวันนี้'}).last().click();
          await page.getByRole('button',{name:'ทุกห้อง',exact:true}).last().click();
          await page.getByText(/วันนี้ มา 16 ขาด 16/).waitFor();
          assert.equal(await page.evaluate(()=>window.syntheticProviderCalls),0);
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
          if(output) await page.screenshot({path:path.join(output,engine+'-'+size+'-result.png')});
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
