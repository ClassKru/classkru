// Synthetic local-only Phase 8 integration. No production credentials or requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const home = process.env.PLAYWRIGHT_HOME || '/Users/supakit/CODEX/ClassKru/outputs/CK-20261215-002/firefox-test';
process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(home,'browsers');
const {firefox,webkit,chromium} = require(path.join(home,'node_modules/playwright'));
const out = process.env.QR_PHASE8_OUTPUT || '/tmp/QRPhase8';
fs.mkdirSync(out,{recursive:true});
const root = process.cwd();
const fixture = `<!doctype html><html lang="th"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/css/qr-notebook.css"><body><button onclick="openQrNotebook('a')">ตรวจสมุด</button>
<script>
const appState={classes:[
 {id:'a',subject:'คณิตศาสตร์',className:'ป.3/1',academicYear:2569,students:[
 {id:'s1',no:1,name:'เด็กทดสอบ หนึ่ง',studentCode:'001'},{id:'s2',no:2,name:'เด็กทดสอบ สอง',studentCode:'002'}],
 scores:{items:[{id:'w',name:'สมุดบทที่ 1',max:10}],marks:{w:{s1:0}}},notes:{other:'keep'}},
 {id:'b',subject:'ภาษาไทย',className:'ป.3/2',academicYear:2569,students:[{id:'s3',name:'เด็กทดสอบ สาม',studentCode:'003'}],scores:{items:[]}}
]};
const remote=JSON.parse(JSON.stringify(appState)); let revision=1, relationalMode='legacy';
const ensureScores=c=>c.scores, scoreOrderedItems=c=>c.scores.items;
const saveStateLocalOnly=()=>localStorage.setItem('classkru_mobile_v4',JSON.stringify(appState));
const showToast=()=>{}; const supabaseClient={auth:{getUser:async()=>({data:{user:{id:'teacher',email:'teacher@example.test'}}})},
 from:()=>{let patch=null,rev=null;const q={select(){return q},eq(k,v){if(k==='updated_at')rev=v;return q},
 single:async()=>({data:{state:structuredClone(remote),updated_at:String(revision)}}),
 update(p){patch=p;return q},then(resolve){if(String(revision)!==rev)return resolve({data:[],error:null});
 Object.assign(remote,structuredClone(patch.state));revision++;resolve({data:[{email:'teacher@example.test'}],error:null})}};return q}};
localStorage.setItem('classmanager_email','teacher@example.test');saveStateLocalOnly();
</script><script src="/js/qr-scores.js"></script><script src="/js/qr-notebook.js"></script></body></html>`;
const server=http.createServer((req,res)=>{
  const pathname = new URL(req.url,'http://localhost').pathname;
  if(pathname==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(fixture);}
  const file=path.resolve(root,'.'+pathname);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8'})[path.extname(file)]||'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port;
 try {
 for(const [name,type] of [['firefox',firefox],['webkit',webkit]]){
  const browser=await type.launch({headless:true});
  try {for(const width of [1440,390,320]){
   const page=await browser.newPage({viewport:{width,height:width===1440?900:844}});
   const errors=[];page.on('pageerror',e=>{errors.push(e.message); console.error('fixture page error:',e.message)});
   await page.goto(url);await page.getByText('ตรวจสมุด',{exact:true}).click();
   assert((await page.locator('#qn-class').boundingBox()).height>=44);
   await page.selectOption('#qn-task','w');await page.selectOption('#qn-student','s2');
   await page.locator('[data-qn-score="10"]').click();
   await page.getByText('บันทึกคะแนนแล้ว พร้อมคนถัดไป').waitFor();
   assert.equal(await page.evaluate(()=>appState.classes[0].scores.marks.w.s2),10);
   await page.locator('#qn-undo').click();await page.getByText('คืนค่ารายการล่าสุดแล้ว').waitFor();
   assert.equal(await page.evaluate(()=>appState.classes[0].scores.marks.w.s2),undefined);
   await page.locator('[data-qn-mode="submit"]').click();await page.selectOption('#qn-student','s2');
   await page.getByText('รับงานแล้ว พร้อมคนถัดไป').waitFor();
   assert.equal(await page.evaluate(()=>appState.classes[0].scores.marks.w.s2),undefined);
   await page.selectOption('#qn-student','s2');await page.getByText('รับงานคนนี้แล้ว ไม่บันทึกซ้ำ').waitFor();
   assert.equal(await page.evaluate(()=>qrNotebookResolve('CKSTU:b:s3',appState.classes[0])),null);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   await page.screenshot({path:path.join(out,name+'-notebook-'+width+'.png')});
   await page.locator('.qr-notebook-close').click();
   await page.goto(url+'/student-qr-cards.html?classId=a&mode=stickers');
   await page.locator('.sticker-check').first().uncheck();
   assert.match(await page.locator('#sticker-count').innerText(),/1 คน/);
   assert.equal(await page.locator('.student-card.is-selected').count(),1);
   assert(await page.locator('.student-card').first().evaluate(card=>{
     const a=card.getBoundingClientRect(), b=card.querySelector('.qr').getBoundingClientRect();
     return b.left>=a.left && b.right<=a.right && Math.abs(b.width-b.height)<2;
   }));
   await page.locator('#sticker-all').check();
   if(width===1440){
     await page.addScriptTag({url:url+'/js/vendor/html5-qrcode.min.js'});
     const decoded=await page.evaluate(async()=>{
       const canvas=document.querySelector('.student-card .qr canvas');
       const padded=document.createElement('canvas');padded.width=canvas.width+64;padded.height=canvas.height+64;
       const g=padded.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,padded.width,padded.height);g.drawImage(canvas,32,32);
       const blob=await new Promise(resolve=>padded.toBlob(resolve));
       const reader=document.createElement('div');reader.id='test-reader';document.body.append(reader);
       const scanner=new Html5Qrcode('test-reader');
       try{return await scanner.scanFile(new File([blob],'sticker.png',{type:'image/png'}),false);}
       finally{scanner.clear();reader.remove();}
     });
     assert.equal(decoded,'CKSTU:a:s1');
   }
   if(width===1440) await page.screenshot({path:path.join(out,name+'-stickers.png')});
   assert.deepEqual(errors,[]);await page.close();
   console.log(name,width,'passed');
  }} finally {await browser.close();}
 }
 try {
  const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser=await chromium.launch({headless:true,...(fs.existsSync(chrome)?{executablePath:chrome}:{})});const page=await browser.newPage();
  await page.route('**/*', route => new URL(route.request().url()).origin === url ? route.continue() : route.abort());
  await page.goto(url);await page.goto(url+'/student-qr-cards.html?classId=a&mode=stickers');
  await page.locator('.student-card').first().waitFor({timeout:10000}).catch(async e=>{console.error('Synthetic print fixture:',(await page.locator('body').innerText()).slice(0,250));throw e;});
  await page.pdf({path:path.join(out,'sample-stickers-a4.pdf'),format:'A4',printBackground:true});
  await browser.close();console.log('A4 PDF saved');
 }catch(e){console.log('PDF browser unavailable:',e.message.split('\n')[0]);}
 }finally{server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
