// Synthetic local fixture using the production toolbox markup, scripts and CSS.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname, '..');
const home = process.env.PLAYWRIGHT_HOME;
if (home && !process.env.PLAYWRIGHT_BROWSERS_PATH) process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(home,'browsers');
const engines = require(home ? path.join(home,'node_modules/playwright') : 'playwright');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const index = read('index.html');
const section = index.slice(index.indexOf('<div id="web-screen-tools"'), index.indexOf('<!-- MEMBERSHIP -->'));
const links = [...index.matchAll(/<link rel="stylesheet" href="(css\/[^"]+)">/g)].map(m => '<link rel="stylesheet" href="/'+m[1]+'">').join('');
const html = '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">'+links+
  '</head><body><main id="main-app" style="display:block"><div class="app-content">'+section+'</div></main></body></html>';
const server = http.createServer((req,res) => {
  const name = decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);
  if (!name) {res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); return res.end(html);}
  const file = path.resolve(root,name);
  if (!file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {res.writeHead(404); return res.end();}
  res.writeHead(200,{'Content-Type':name.endsWith('.css') ? 'text/css' : 'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
});
(async () => {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  try {
    for (const engine of ['firefox','webkit']) {
      const browser = await engines[engine].launch({headless:true});
      try {
        for (const width of [1440,1100,820,390,320]) {
          const page = await browser.newPage({viewport:{width,height:850}});
          const errors = []; page.on('pageerror',e=>errors.push(e.message));
          await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
          await page.goto('http://127.0.0.1:'+server.address().port+'/');
          await page.evaluate(() => {
            document.getElementById('web-screen-tools').style.display='block';
            localStorage.setItem('classmanager_email','synthetic@example.test');
            window.appState={classes:[{id:'a',subject:'คณิตศาสตร์',className:'ป.3/1',academicYear:2569,students:[{id:'s1',name:'ทดสอบ'}]}]};
            window.swipeClassId='a'; window.swipeResults={}; window.calls=[];
            window.getClassAcademicYear=c=>c.academicYear; window.getCurrentThaiAcademicYear=()=>2569;
            window.getTodayString=()=> '2026-12-03'; window.showToast=(...args)=>calls.push(['toast',...args]);
            window.navigateToWebScreen=(...args)=>calls.push(['navigate',...args]);
            window.openQrScoreScanner=(...args)=>calls.push(['qr',...args]);
            window.openStudentQrCards=(...args)=>calls.push(['print',...args]);
            window.setScoreWorkspaceMode=(...args)=>calls.push(['mode',...args]);
          });
          const shared=read('js/shared-utils.js');
          await page.addScriptTag({content:shared.slice(shared.indexOf('function ckUiIcon('))});
          await page.addScriptTag({content:read('js/tools.js')});
          await page.evaluate(()=>renderTeachingToolsPage());
          await page.evaluate(async () => {
            await document.fonts.ready;
            await Promise.all(document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity)
              .map(a => a.finished.catch(() => {})));
          });
          assert.equal(await page.locator('.tb-card').count(),12);
          const layout = await page.locator('#teaching-tools-grid').evaluate(el => ({
            columns: getComputedStyle(el).gridTemplateColumns.split(' ').length,
            firstTop: el.querySelector('.tb-card').getBoundingClientRect().top,
            tints: [...el.querySelectorAll('.tb-icon')].map(x => getComputedStyle(x).backgroundColor)
          }));
          assert.equal(layout.columns, width >= 1400 ? 5 : width > 1000 ? 4 : width > 640 ? 3 : 2);
          assert.ok(new Set(layout.tints).size >= 3, 'distinct category tints');
          const viewport = await page.evaluate(() => ({inner:innerWidth, client:document.documentElement.clientWidth,
            scroll:document.documentElement.scrollWidth, x:scrollX}));
          assert.equal(viewport.inner, width, JSON.stringify(viewport));
          assert.ok(viewport.scroll <= width + 1 && viewport.x === 0, JSON.stringify(viewport));
          assert.ok(layout.firstTop < (width <= 640 ? 600 : 850), 'first tools should appear above the fold: ' + width + ' at ' + layout.firstTop);
          if (process.env.TOOLBOX_SCREENSHOTS) {
            fs.mkdirSync(process.env.TOOLBOX_SCREENSHOTS,{recursive:true});
            await page.screenshot({path:path.join(process.env.TOOLBOX_SCREENSHOTS,engine+'-'+width+'.png'),fullPage:true});
          }
          await page.locator('[data-tb-star="timer"]').click();
          assert.equal(await page.locator('[data-tb-star="timer"]').getAttribute('aria-pressed'),'true');
          await page.locator('[data-tb-category="checking"]').click();
          assert.equal(await page.locator('.tb-card').count(),4);
          await page.locator('[data-tb-open="scores"]').last().click();
          assert.deepEqual(await page.evaluate(()=>calls[0]),['navigate','scores','a']);
          await page.locator('[data-tb-category="all"]').click();
          await page.locator('#toolbox-search').fill('จับเวลา');
          assert.equal(await page.locator('.tb-card').count(),1);
          await page.locator('#toolbox-search').fill('');
          for (const [id,overlay] of [['random-name','random-name-overlay'],['random-group','tool-group-overlay'],['timer','tool-timer-overlay'],['countdown','tool-countdown-overlay'],['random-number','tool-number-overlay']]) {
            await page.locator('[data-tb-open="'+id+'"]').last().click();
            const close=page.locator('#'+overlay+' :is(.tl-close,.rn-close)');
            assert.equal(await close.locator('svg').count(),1);
            assert.equal(await close.isVisible(),true);
            const box=await close.boundingBox(); assert.ok(box && box.x>=0 && box.x+box.width<=width+1);
            await close.click();
            assert.equal(await page.locator('#'+overlay).evaluate(e=>e.classList.contains('show')),false);
          }
          assert.deepEqual(errors,[]);
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
          await page.close();
          console.log(engine,width,'passed');
        }
      } finally {await browser.close();}
    }
  } finally {server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
