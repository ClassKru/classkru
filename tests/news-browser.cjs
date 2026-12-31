// Synthetic browser integration. No real account or external service is contacted.
const http=require('node:http'), fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const pw=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=process.cwd(), output=process.env.NEWS_SCREENSHOT_DIR;
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const route=url.pathname === '/news' || url.pathname.startsWith('/news/') ? '/news.html' : url.pathname;
  const file=path.resolve(root,'.'+route);
  if(!file.startsWith(root+path.sep)) return res.writeHead(403).end();
  fs.readFile(file,(e,data)=>{if(e)return res.writeHead(404).end();res.setHeader('Content-Type',
    ({'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(data);});
});
const initial=[{id:'11111111-1111-4111-8111-111111111111',slug:'student-qr-cards',title:'พิมพ์บัตร QR นักเรียนได้ครบทุกคน',
  summary:'รองรับรหัสว่างและรหัสซ้ำ',body:'เลือกห้องแล้วพิมพ์บัตร',category:'updates',audience:'all',status:'published',
  cover_key:'qr',popup:true,pinned:true,views:2,updated_at:'2026-12-31T00:00:00Z'}];
for (const [id,slug,title,category,cover_key,summary] of [
  ['2','individual-ai-analysis','ดูแนวโน้มรายบุคคลด้วย ClassKru AI','tips','ai','ใช้คะแนนและการเข้าเรียนช่วยวางแผนติดตามนักเรียน'],
  ['3','share-feedback','ส่งข้อเสนอแนะผ่านศูนย์ช่วยเหลือ','announcements','help','แจ้งปัญหาหรือเสนอฟีเจอร์ผ่านแบบฟอร์มเดิม'],
  ['4','teacher-voices','พื้นที่เสียงจากคุณครู','teachers','announce','ช่องทางรวบรวมข้อเสนอแนะเพื่อพัฒนา ClassKru']
]) initial.push({...initial[0],id:id.repeat(8)+'-'+id.repeat(4)+'-4'+id.repeat(3)+'-8'+id.repeat(3)+'-'+id.repeat(12),
  slug,title,category,cover_key,summary,pinned:false,popup:false});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r)); const origin='http://127.0.0.1:'+server.address().port;
 if(output)fs.mkdirSync(output,{recursive:true});
 try{
 for(const engine of ['firefox','webkit']){
  const browser=await pw[engine].launch({headless:true});
  try{for(const width of [1440,390]){
   const rows=structuredClone(initial);
   const ctx=await browser.newContext({viewport:{width,height:900}});
   await ctx.route('**/*',async route=>{
    const req=route.request(), u=new URL(req.url());
    if(u.origin!==origin)return route.abort();
    const json=data=>route.fulfill({json:data});
    if(u.pathname==='/api/news'){
      if(req.method()==='POST')return json({ok:true});
      if(u.searchParams.has('slug')){const a=rows.find(x=>x.slug===u.searchParams.get('slug')&&x.status==='published'&&x.audience==='all');return a?json({article:a}):route.fulfill({status:404,json:{error:'not_found'}});}
      return json({articles:rows.filter(x=>x.status==='published'&&x.audience==='all')});
    }
    if(u.pathname==='/api/dev/session')return json({authenticated:true,configured:true});
    if(u.pathname==='/api/dev/data'){
      if(u.searchParams.get('resource')!=='news')return json({});
      if(req.method()==='GET')return json(u.searchParams.has('id')?{article:rows.find(x=>x.id===u.searchParams.get('id'))}:{articles:rows});
      const b=req.postDataJSON();
      if(b.action==='delete'){const i=rows.findIndex(x=>x.id===b.id);if(i>=0)rows.splice(i,1);return json({ok:true});}
      if(b.id)Object.assign(rows.find(x=>x.id===b.id),b.article);
      else rows.push({...b.article,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',updated_at:'2026-12-31T01:00:00Z'});
      return json({ok:true});
    }
    if(u.pathname.startsWith('/api/'))return json({});
    return route.continue();
   });
   const page=await ctx.newPage();
   await page.goto(origin+'/news'); await page.getByRole('heading',{name:'ข่าวสารและอัปเดต'}).waitFor();
   await page.getByRole('link',{name:/พิมพ์บัตร QR/}).waitFor();
   if(output)await page.screenshot({path:path.join(output,engine+'-news-'+width+'.png')});
   await page.getByRole('button',{name:'เทคนิคสำหรับครู'}).click();
   assert.equal(await page.locator('.news-card').count(),1);
   await page.getByRole('button',{name:'ทั้งหมด'}).click();
   await page.getByRole('link',{name:/พิมพ์บัตร QR/}).click();
   await page.getByRole('heading',{name:/พิมพ์บัตร QR/}).waitFor();
   assert(await page.getByRole('link',{name:'แชร์ LINE'}).isVisible());
   await page.goto(origin+'/developer/index.html');
   await page.getByRole('button',{name:'ข่าวสารและอัปเดต'}).click();
   await page.getByRole('button',{name:'เพิ่มข่าว'}).click();
   await page.locator('#dev-news-form [name=title]').fill('ข่าวจำลอง');
   await page.locator('#dev-news-form [name=slug]').fill('synthetic-news');
   await page.locator('#dev-news-form [name=summary]').fill('คำเกริ่นจำลอง');
   await page.locator('#dev-news-form [name=body]').fill('เนื้อหาจำลอง');
   await page.locator('#dev-news-form [name=starts_at]').fill('2027-01-01T09:00');
   assert.equal(await page.locator('#dev-news-preview h3').textContent(),'ข่าวจำลอง');
   if(output) { await page.locator('#dev-news-form h3').first().scrollIntoViewIfNeeded(); await page.screenshot({path:path.join(output,engine+'-developer-news-'+width+'.png')}); }
   const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
   for(const name of ['image','body_image']) await page.locator('#dev-news-form [name='+name+']').setInputFiles({name:name+'.png',mimeType:'image/png',buffer:png});
   await page.locator('#dev-news-preview img').nth(1).waitFor();
   await page.getByRole('button',{name:'บันทึกข่าว'}).click();
   await page.getByText('บันทึกข่าวแล้ว').waitFor();
   assert.equal(rows.at(-1).starts_at,'2027-01-01T09:00:00+07:00');
   assert(rows.at(-1).image.startsWith('data:image/png;base64,'));
   assert(rows.at(-1).body_image.startsWith('data:image/png;base64,'));
   await page.locator('.dev-news-row').filter({hasText:'ข่าวจำลอง'}).getByRole('button',{name:'แก้ไข'}).click();
   await page.locator('#dev-news-form [name=status]').selectOption('hidden');
   await page.getByRole('button',{name:'บันทึกข่าว'}).click();
   await page.getByText('บันทึกข่าวแล้ว').waitFor();
   assert.equal(rows.at(-1).status,'hidden');
   page.once('dialog',d=>d.accept());
   await page.locator('.dev-news-row').filter({hasText:'ข่าวจำลอง'}).getByRole('button',{name:'ลบ'}).click();
   await page.locator('.dev-news-row').filter({hasText:'ข่าวจำลอง'}).waitFor({state:'detached'});
   await ctx.close(); console.log(engine,width,'passed');
  }}finally{await browser.close();}
 }
 }finally{server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
