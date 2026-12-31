// Local synthetic QR print and scan integration.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const home=process.env.PLAYWRIGHT_HOME||'/Users/supakit/CODEX/ClassKru/outputs/CK-20261215-002/firefox-test';
process.env.PLAYWRIGHT_BROWSERS_PATH=path.join(home,'browsers');
const {firefox,webkit}=require(path.join(home,'node_modules/playwright'));
const root=process.cwd();
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.html')?'text/html; charset=utf-8':'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try {
  for(const [name,type] of [['firefox',firefox],['webkit',webkit]]){
   const browser=await type.launch({headless:true});
   try{for(const width of [1440,390,320]){
    const page=await browser.newPage({viewport:{width,height:850}});
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.addInitScript(()=>{
     localStorage.setItem('classmanager_email','teacher@example.test');
     const students=Array.from({length:14},(_,i)=>({id:'s'+(i+1),no:i+1,
       name:'เด็กทดสอบ ชื่อสกุลยาวสำหรับตรวจการแสดงผล '+(i+1),
       studentCode:i>=3&&i<=5?'':i===1||i===2?'002':i===6?'s8':String(i+1).padStart(3,'0')}));
     localStorage.setItem('classkru_mobile_v4',JSON.stringify({classes:[
       {id:'a',subject:'คณิตศาสตร์',className:'ป.3/1',academicYear:2569,students},
       {id:'b',className:'ป.3/1',subject:'ภาษาไทย',students:[{id:'other',studentCode:'001'}]}]}));
    });
    await page.goto(origin+'/student-qr-cards.html?classId=a');
    assert.equal(await page.locator('.student-card').count(),14);
    assert.equal(await page.locator('.student-card.is-invalid').count(),0);
    assert(await page.locator('#print-btn').isEnabled());
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await page.addScriptTag({url:origin+'/js/vendor/html5-qrcode.min.js'});
    await page.addScriptTag({url:origin+'/js/qr-scores.js'});
    const results=await page.evaluate(async()=>{
      window.appState=JSON.parse(localStorage.getItem('classkru_mobile_v4'));
      qrScoreState.classId='a';
      const results=[];
      for(const canvas of document.querySelectorAll('.student-card .qr canvas')){
        const padded=document.createElement('canvas');padded.width=canvas.width+64;padded.height=canvas.height+64;
        const ctx=padded.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,padded.width,padded.height);ctx.drawImage(canvas,32,32);
        const blob=await new Promise(resolve=>padded.toBlob(resolve));
        const reader=document.createElement('div');reader.id='reader-test';document.body.append(reader);
        const scanner=new Html5Qrcode('reader-test');
        try{
          const decoded=await scanner.scanFile(new File([blob],'card.png',{type:'image/png'}),false);
          const found=findQrScoreStudent(parseQrStudentPayload(decoded));
          results.push({decoded,id:found?.student?.id,room:found?.classroom?.id});
        }finally{scanner.clear();reader.remove();}
      }
      return {results,wrong:findQrScoreStudent(parseQrStudentPayload('CKSTU:b:other'))?.classroom?.id};
    });
    assert.equal(results.results.length,14);
    results.results.forEach((r,i)=>{assert.equal(r.id,'s'+(i+1));assert.equal(r.room,'a');});
    assert.equal(results.results[0].decoded,'CKSTU:001');
    assert.equal(results.results[1].decoded,'CKSTU:a:s2');
    assert.equal(results.results[3].decoded,'CKSTU:a:s4');
    assert.equal(results.wrong,'b');
    await page.emulateMedia({media:'print'});
    assert.equal(await page.locator('.student-card:visible').count(),14);
    await page.goto(origin+'/student-qr-cards.html?classId=b');
    assert.equal(await page.locator('.student-card:not(.is-invalid)').count(),1);
    assert(await page.locator('#print-btn').isEnabled());
    await page.close();console.log(name,width,'passed');
   }}finally{await browser.close();}
  }
 }finally{server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
