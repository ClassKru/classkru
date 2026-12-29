'use strict';
// Loopback-only UI fixture using the real assistant and attendance markup/CSS.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { webkit, firefox } = require('playwright');
const root = path.resolve(__dirname, '../..');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const output = process.env.CK_AI_SCREENSHOTS;
function section(id, tag) {
  return index.match(new RegExp('<' + tag + ' id="' + id + '"[\\s\\S]*?<\\/' + tag + '>'))[0];
}
function div(id) {
  const start = index.indexOf('<div id="' + id + '"');
  assert.ok(start >= 0);
  const tags = /<div\b[^>]*>|<\/div>/g;
  tags.lastIndex = start;
  let depth = 0, match;
  while ((match = tags.exec(index))) {
    depth += match[0].startsWith('</') ? -1 : 1;
    if (!depth) return index.slice(start, tags.lastIndex);
  }
  throw Error('Unclosed div ' + id);
}
const dock = div('classkru-ai-dock');
const panel = section('ck-ai-panel', 'section');
const clear = section('ck-ai-clear-dialog', 'section');
const memory = section('ck-ai-memory-dialog', 'section');
const overlay = div('swipe-overlay');
const base = '/classkru%20ai%20chat/frontend/';
const styles = ['01-base-layout.css','04-modal-misc.css','06-attendance.css','07-scores.css','08-responsive-toast.css','phase4.css','16-sidebar-redesign.css'];
const html = `<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${styles.map(s=>'<link rel="stylesheet" href="/css/'+s+'">').join('')}
<link rel="stylesheet" href="${base}css/16-classkru-ai-launcher.css"><link rel="stylesheet" href="${base}css/17-classkru-ai-panel.css">
<div id="main-app" style="display:flex"><header class="app-header">ClassKru</header><main class="app-content"><div id="web-screen-scores" style="display:none">คะแนนตัวอย่าง</div></main>
${dock}${panel}${clear}${memory}</div>
${overlay}<div id="modal-class" class="modal-overlay"><div class="bottom-sheet"><button>ปิดหน้าต่าง</button></div></div>
<script>
const teacher='synthetic-teacher';
document.querySelector('#swipe-class-title').textContent='คณิตคิดสนุก · ห้องสายรุ้ง';
document.querySelector('#swipe-card-name').textContent='นักเรียนตัวอย่าง';
document.querySelector('#swipe-desktop-table-body').innerHTML='<div class="d-student-row" style="padding:16px">01　นักเรียนตัวอย่าง</div><div class="d-student-row" style="padding:16px">02　นักเรียนตัวอย่าง</div>';
localStorage.setItem('classkru_state_owner_v1',teacher);
window.appState={activeWebScreen:'dashboard',classes:[
{id:'a',subject:'คณิตคิดสนุก',className:'ห้องสายรุ้ง',academicYear:2569,students:[{id:'s1'}]},
{id:'b',subject:'ภาษาไทย',className:'ห้องสายรุ้ง',academicYear:2569,students:[{id:'s2'}]}]};
window.getCurrentThaiAcademicYear=()=>2569;
window.getTodayString=()=> '2026-12-30';
window.supabaseClient={auth:{getSession:async()=>({data:{session:{access_token:'synthetic',user:{id:teacher}}}}),onAuthStateChange(){}}};
window.navigateToWebScreen=(screen,id)=>{appState.activeWebScreen=screen;location.hash=screen+(id?':'+id:'')};
window.fetch=async url=>{if(String(url).includes('/api/ai/navigation')) return {ok:true,json:async()=>({reply:'คำตอบตัวอย่าง',action:null,readIntent:null})};
return {ok:true,json:async()=>[{id:'checkin',requiresClass:true}]}};
</script>
<script src="${base}js/classkru-ai-data-bridge.js"></script><script src="${base}js/classkru-ai-actions.js"></script>
<script src="${base}js/classkru-ai-panel.js"></script><script src="${base}js/classkru-ai-launcher.js"></script></html>`;
const allowed = new Set([...styles.map(x=>'css/'+x),
  ...['16-classkru-ai-launcher.css','17-classkru-ai-panel.css'].map(x=>'classkru ai chat/frontend/css/'+x),
  ...['classkru-ai-data-bridge.js','classkru-ai-actions.js','classkru-ai-panel.js','classkru-ai-launcher.js'].map(x=>'classkru ai chat/frontend/js/'+x),
  'classkru ai chat/assets/classkru-ai-actions.json']);
const server = http.createServer((req,res)=>{
  const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);
  if (!name) {res.setHeader('Content-Type','text/html; charset=utf-8'); return res.end(html);}
  if (!allowed.has(name)) {res.statusCode=404;return res.end();}
  res.setHeader('Content-Type',name.endsWith('.css')?'text/css':name.endsWith('.json')?'application/json':'text/javascript');
  fs.createReadStream(path.join(root,name)).pipe(res);
});
(async()=>{
  if(output) fs.mkdirSync(output,{recursive:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  try {
    for(const [engine, type] of [['webkit',webkit],['firefox',firefox]]) {
      const browser=await type.launch({headless:true});
      try {
        for(const [size,viewport] of [['desktop',{width:1470,height:833}],['mobile',{width:390,height:844}],['small',{width:320,height:640}]]) {
          const page=await browser.newPage({viewport});
          await page.goto(url);
          const launcher=page.locator('#classkru-ai-launcher');
          await launcher.waitFor({state:'visible'});
          assert.equal(await page.locator('#classkru-ai-dock').evaluate(el=>!!el.closest('#main-app')),true);
          await page.evaluate(()=>{document.querySelector('#web-screen-scores').style.display='block';appState.activeWebScreen='scores';});
          assert.equal(await page.locator('#classkru-ai-dock').evaluate(el=>!!el.closest('#main-app')),true);
          if(output) await page.screenshot({path:path.join(output,engine+'-'+size+'-scores.png')});
          await page.evaluate(()=>{document.querySelector('#web-screen-scores').style.display='none';appState.activeWebScreen='checkin';document.querySelector('#swipe-overlay').classList.add('show');});
          await page.waitForFunction(()=>document.querySelector('#classkru-ai-dock').parentNode===document.body);
          await launcher.waitFor({state:'visible'});
          await page.waitForTimeout(350);
          assert.equal(await launcher.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true);
          if(output) await page.screenshot({path:path.join(output,engine+'-'+size+'-attendance.png')});
          await launcher.click();
          await page.locator('#ck-ai-clear-chat').click();
          assert.equal(await page.getByRole('alertdialog').isVisible(),true);
          await page.getByRole('button',{name:'ยกเลิก',exact:true}).click();
          await page.locator('#ck-ai-clear-chat').click();
          if(output) await page.screenshot({path:path.join(output,engine+'-'+size+'-clear.png')});
          await page.locator('#ck-ai-clear-confirm').click();
          await page.locator('#ck-ai-minimize').click();
          await page.evaluate(()=>document.querySelector('#modal-class').classList.add('show'));
          assert.equal(await launcher.isVisible(),false);
          await page.evaluate(()=>{document.querySelector('#modal-class').classList.remove('show');document.querySelector('#swipe-overlay').classList.remove('show');});
          await page.waitForFunction(()=>!!document.querySelector('#classkru-ai-dock').closest('#main-app'));
          await page.evaluate(()=>{document.querySelector('#swipe-overlay').classList.add('show');document.querySelector('#main-app').style.display='none';});
          await page.waitForFunction(()=>!!document.querySelector('#classkru-ai-dock').closest('#main-app'));
          assert.equal(await launcher.isVisible(),false);
          await page.close();
        }
      } finally {await browser.close();}
      console.log(engine+' desktop/mobile/small passed');
    }
  } finally {server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
