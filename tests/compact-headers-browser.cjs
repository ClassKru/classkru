// Compare real overview headers with the classroom header using offline synthetic state.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'..');
if(process.env.PLAYWRIGHT_HOME && !process.env.PLAYWRIGHT_BROWSERS_PATH)
  process.env.PLAYWRIGHT_BROWSERS_PATH=path.join(process.env.PLAYWRIGHT_HOME,'browsers');
const {firefox,webkit}=require(process.env.PLAYWRIGHT_HOME ? path.join(process.env.PLAYWRIGHT_HOME,'node_modules/playwright') : 'playwright');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=read('index.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*href="https?:[^>]*>/gi,'');
const origin='http://compact.test';
const mime={'.css':'text/css','.woff2':'font/woff2','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'};
(async()=>{
  for(const [engine,type] of [['firefox',firefox],['webkit',webkit]]) {
    const browser=await type.launch({headless:true});
    try {
      for(const width of [1440,820,390,320]) {
        const page=await browser.newPage({viewport:{width,height:900}});
        try {
          await page.route('**/*',async route=>{
            const url=new URL(route.request().url());
            if(url.origin!==origin) return route.abort();
            const rel=decodeURIComponent(url.pathname.slice(1));
            if(!rel) return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
            const file=path.resolve(root,rel);
            if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()) return route.abort();
            return route.fulfill({path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
          });
          await page.goto(origin);
          await page.evaluate(()=>{
            document.getElementById('login-overlay').style.display='none';
            document.getElementById('main-app').style.display='flex';
            window.appState={classes:[{id:'a',subject:'คณิตศาสตร์',className:'ป.3/1',academicYear:2569,students:[]}],mediaLibrary:[]};
            window.getClassAcademicYear=c=>c.academicYear;
            window.getCurrentThaiAcademicYear=()=>2569;
            window.getTodayString=()=> '2026-12-31';
            window.swipeClassId=null; window.swipeResults={};
          });
          await page.addScriptTag({content:read('js/content-library.js')});
          const shared=read('js/shared-utils.js');
          await page.addScriptTag({content:shared.slice(shared.indexOf('function ckUiIcon('))});
          await page.addScriptTag({content:read('js/tools.js')});
          await page.evaluate(()=>renderContentLibrary());
          await page.evaluate(()=>renderTeachingToolsPage());
          await page.evaluate(()=>document.fonts.ready);
          for(const theme of ['light','dark-mode','eye-care-mode']) {
            await page.evaluate(theme=>{document.documentElement.className=theme==='light'?'':theme;},theme);
            let reference;
            for(const [screen,selector] of [['classrooms','#web-screen-classrooms > .card:first-child'],
              ['tools','#web-screen-tools .compact-page-title'],['library','#web-screen-library .compact-page-title'],
              ['games','#web-screen-games .compact-page-title']]) {
              await page.evaluate(screen=>{
                document.querySelectorAll('[id^="web-screen-"]').forEach(el=>el.style.display=el.id==='web-screen-'+screen?'block':'none');
              },screen);
              await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
              const metrics=await page.locator(selector).evaluate(el=>{
                const s=getComputedStyle(el), title=el.querySelector('.card-title'), t=getComputedStyle(title), r=el.getBoundingClientRect();
                return {radius:s.borderRadius,background:s.backgroundColor,border:s.borderTopColor,shadow:s.boxShadow,
                  padding:s.padding,font:t.fontFamily,size:t.fontSize,weight:t.fontWeight,
                  height:r.height,width:r.width,children:el.children.length,
                  text:title.textContent.trim(),before:getComputedStyle(el,'::before').content,after:getComputedStyle(el,'::after').content,
                  art:(()=>{const p=getComputedStyle(el,'::after'); return {position:p.position,transform:p.transform,
                    border:p.borderTopWidth,shadow:p.boxShadow,size:p.backgroundSize,positioning:p.backgroundPosition,
                    repeat:p.backgroundRepeat,image:p.backgroundImage,width:p.width,height:p.height};})(),
                  image:s.backgroundImage};
              });
              if(screen==='classrooms') reference=metrics;
              else {
                for(const key of ['radius','border','shadow','padding','size','weight'])
                  assert.equal(metrics[key],reference[key],engine+' '+width+' '+theme+' '+screen+' '+key+' '+JSON.stringify({metrics,reference}));
                assert.equal(metrics.children,1);
                assert.equal(metrics.before,'none'); assert.equal(metrics.after,'""');
                assert.equal(metrics.image,'none');
                assert.equal(metrics.art.position,'static'); assert.equal(metrics.art.transform,'none');
                assert.equal(metrics.art.border,'0px'); assert.equal(metrics.art.shadow,'none');
                assert.equal(metrics.art.size.split(',')[0].trim(),'contain', JSON.stringify(metrics.art)); assert.equal(metrics.art.repeat.split(',')[0].trim(),'no-repeat');
                assert.match(metrics.art.image,/data:image\/svg/);
                assert.equal((metrics.art.image.match(/url\(/g)||[]).length,1,metrics.art.image);
                assert.doesNotMatch(metrics.art.image,/\.jpe?g/);
                assert.equal(metrics.art.width,width<=768?'58px':'82px');
                assert.equal(metrics.art.height,width<=768?'34px':'46px');
                assert.ok(metrics.height < (width<=768?65:100),'compact frame height');
                assert.equal(await page.locator('#toolbox-search').count(),0);
              }
              if(process.env.COMPACT_SCREENSHOTS && theme==='light') {
                fs.mkdirSync(process.env.COMPACT_SCREENSHOTS,{recursive:true});
                await page.locator(selector).screenshot({path:path.join(process.env.COMPACT_SCREENSHOTS,engine+'-'+width+'-'+screen+'.png')});
                await page.evaluate(()=>window.scrollTo(0,0));
                await page.screenshot({path:path.join(process.env.COMPACT_SCREENSHOTS,engine+'-'+width+'-'+screen+'-page.png')});
              }
              if(screen==='library' && theme==='light') {
                const search=page.locator('[data-library-search]');
                await search.fill('คณิตศาสตร์');
                assert.equal(await page.locator('[data-library-search]').inputValue(),'คณิตศาสตร์');
                await page.locator('[data-library-search]').fill('');
              }
            }
          }
          console.log(engine,width,'passed');
        } finally {await page.close();}
      }
    } finally {await browser.close();}
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
