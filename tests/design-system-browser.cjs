// Local, synthetic workspace fixture. No app scripts, accounts or API requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const home = process.env.PLAYWRIGHT_HOME;
if (home && !process.env.PLAYWRIGHT_BROWSERS_PATH) process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(home, 'browsers');
const engines = require(home ? path.join(home, 'node_modules/playwright') : 'playwright');
const iconDir = process.env.PHASE5_ICON_DIR;
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
let html = read('index.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  .replace(/<link\b[^>]*href="https?:[^>]*>/gi, '');
if (!iconDir) html = html.replace('</head>', '<link rel="stylesheet" href="https://cdn.hugeicons.com/font/hgi-stroke-rounded.css"></head>');
else html = html.replace('</head>', '<link rel="stylesheet" href="/fixture-icons.css"></head>');
const mime = {'.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/+/, '');
  if (!name) { res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}); return res.end(html); }
  if (name === 'fixture-icons.css' && iconDir) {
    res.writeHead(200, {'Content-Type':'text/css'});
    return res.end(fs.readFileSync(path.join(iconDir, 'icons.css'), 'utf8')
      .replace(/^[^}]*}/, '@font-face{font-family:hgi-stroke-rounded;src:url(/fixture-icons.woff2)}'));
  }
  const file = name === 'fixture-icons.woff2' && iconDir ? path.join(iconDir, 'hgi-stroke-rounded.woff2') : path.resolve(root, name);
  if (!(file.startsWith(root + path.sep) || (iconDir && name === 'fixture-icons.woff2')) ||
      !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, {'Content-Type':mime[path.extname(file)] || 'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
});
const shell = read('js/shell.js');
const navigation = shell.slice(shell.indexOf('const APP_NAVIGATION ='), shell.indexOf('const EYE_CARE_STORAGE_KEY'));
const screens = ['dashboard','classrooms','timetable','library','tools','games','curriculum','help','subscription','settings','students','scores','reports'];
const hash = buffer => crypto.createHash('sha256').update(buffer).digest('hex');
async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations()
      .filter(animation => animation.effect?.getTiming().iterations !== Infinity)
      .map(animation => animation.finished.catch(() => {})));
  });
}
async function iconInfo(locator) {
  return locator.evaluate(el => {
    const s = getComputedStyle(el), before = getComputedStyle(el, '::before');
    return {family:s.fontFamily, weight:s.fontWeight, size:s.fontSize, synthesis:s.fontSynthesis,
      glyph:before.content, beforeWeight:before.fontWeight};
  });
}
function checkIcon(info, size, context) {
  assert.match(info.family, /hgi-stroke-rounded/, context);
  assert.equal(info.weight, '400', context);
  assert.equal(info.beforeWeight, '400', context);
  assert.equal(info.size, size + 'px', context);
  assert.equal(info.synthesis, 'none', context);
  assert.ok(!['none','normal','""'].includes(info.glyph), context + ' missing glyph');
}
async function navigate(page, id) {
  await page.evaluate(id => {
    appState.activeWebScreen = id;
    document.querySelectorAll('[id^="web-screen-"]').forEach(el => {
      el.style.display = el.id === 'web-screen-' + id ? 'block' : 'none';
    });
    updateNavigationState(id);
  }, id);
  await settle(page);
}
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    for (const engine of (process.env.PHASE5_ENGINE ? [process.env.PHASE5_ENGINE] : ['firefox','webkit'])) {
      const browser = await engines[engine].launch({headless:true});
      try {
        for (const width of (process.env.PHASE5_WIDTH ? [Number(process.env.PHASE5_WIDTH)] : [1440,820,390,320])) {
          const page = await browser.newPage({viewport:{width,height:900}});
          const errors = [];
          page.on('pageerror', e => errors.push(e.message));
          await page.route('**/*', route => {
            const url = new URL(route.request().url());
            return url.hostname === '127.0.0.1' || (!iconDir && url.hostname === 'cdn.hugeicons.com')
              ? route.continue() : route.abort();
          });
          await page.goto('http://127.0.0.1:' + server.address().port + '/');
          await page.evaluate(() => {
            document.documentElement.classList.add('icons-ready');
            document.getElementById('login-overlay').style.display = 'none';
            document.getElementById('main-app').style.display = 'flex';
            window.appState = {activeWebScreen:'dashboard'};
          });
          await page.addScriptTag({content:navigation});
          // Render real dashboard and classroom cards with synthetic state.
          await page.evaluate(() => {
            Object.assign(appState, {
              classes:[
                {id:'c1',subject:'คณิตศาสตร์',className:'ม.2/3',gradeLevel:'m2',academicYear:2569,
                  students:[{id:'s1',studentCode:'12345',name:'สมชาย เรียนดี'}],attendance:{},scores:{items:[],marks:{}}},
                {id:'c2',subject:'ภาษาไทย',className:'ป.3/1',gradeLevel:'p3',academicYear:2569,
                  students:[{id:'s2',studentCode:'23456',name:'มานี ใจดี'}],attendance:{},scores:{items:[],marks:{}}}
              ], timetable:[{dow:1,period:1,classId:'c1'}]
            });
          });
          await page.addScriptTag({content:`
            const DAY_NAMES=['วันอาทิตย์','วันจันทร์','วันอังคาร','วันพุธ','วันพฤหัสบดี','วันศุกร์','วันเสาร์'];
            const MONTH_NAMES=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
            let homeSelectedDate=null;
            function getNowDate(){return new Date(2026,11,21,9,0)}
            function getTodayString(d=getNowDate()){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
            function getPeriodSlots(){return [{period:1,s:'08:30',e:'09:20'}]}
            function getTimetableEntriesForDay(d){return appState.timetable.filter(t=>t.dow===d)}
            function getClassColor(){return {text:'#327b70',bg:'#e1f3ed'}}
            function calculateAttendancePercentage(){return 0}
            function navigateToWebScreen(id) {
              appState.activeWebScreen=id;
              document.querySelectorAll('[id^="web-screen-"]').forEach(el=>{el.style.display=el.id==='web-screen-'+id?'block':'none'});
              updateNavigationState(id);
            }
            function openMobileMoreMenu(){document.getElementById('mobile-more-menu').classList.add('show')}
            function closeMobileMoreMenu(){document.getElementById('mobile-more-menu').classList.remove('show')}
            function openSwipeAttendance(){}
          `});
          for (const file of ['js/dashboard.js','js/classrooms.js']) await page.addScriptTag({content:read(file)});
          const context = engine + ' ' + width;
          await page.evaluate(() => {renderWebDashboard(); renderWebClassrooms();});
          await settle(page);
          assert.ok(await page.evaluate(() => document.fonts.check('400 22px hgi-stroke-rounded')), context + ' icon font');
          const navIcon = page.locator(width <= 768 ? '#mobile-bottom-nav [data-nav-id="dashboard"] i' : '#desktop-navigation [data-nav-id="classrooms"] i');
          const iconHashes = new Set(), navHeights = new Set();
          for (const theme of ['light','dark-mode','eye-care-mode']) {
            await page.evaluate(t => {
              document.documentElement.classList.remove('dark-mode','eye-care-mode');
              if (t !== 'light') document.documentElement.classList.add(t);
            }, theme);
            for (const id of screens) {
              await navigate(page, id);
              checkIcon(await iconInfo(navIcon), 22, context + ' ' + theme + ' ' + id);
              if (id === 'classrooms') {
                const title = await page.locator('#web-screen-classrooms > .card:first-child .card-title')
                  .evaluate(el => [getComputedStyle(el).fontSize, getComputedStyle(el).fontWeight]);
                assert.deepEqual(title, [width <= 768 ? '22px' : '28px', '650'], context + ' page heading');
                const card = await page.locator('.ck-class-card > div > div > strong').first()
                  .evaluate(el => [getComputedStyle(el).fontSize, getComputedStyle(el).fontWeight]);
                assert.deepEqual(card, ['18px', '600'], context + ' card heading');
              }
              if (width <= 768) {
                const metrics = await page.locator('#mobile-bottom-nav .mob-nav-btn').first().evaluate(el => {
                  const s = el.querySelector('span'), r = el.getBoundingClientRect();
                  return [r.height, getComputedStyle(s).lineHeight, getComputedStyle(s).fontWeight];
                });
                navHeights.add(metrics.join('/'));
                assert.deepEqual(metrics, [48,'16px','600'], context + ' mobile navigation');
              }
              const dimensions = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
              assert.equal(dimensions[0], dimensions[1], context + ' ' + id + ' horizontal overflow');
              if (process.env.PHASE5_SCREENSHOTS && theme === 'light' && [1440,390].includes(width) &&
                  ['dashboard','classrooms','settings'].includes(id)) {
                fs.mkdirSync(process.env.PHASE5_SCREENSHOTS, {recursive:true});
                await page.screenshot({path:path.join(process.env.PHASE5_SCREENSHOTS, engine + '-' + id + '-' + width + '.png')});
              }
              if (process.env.PHASE5_SCREENSHOTS && width === 390 && id === 'classrooms' && theme !== 'light') {
                fs.mkdirSync(process.env.PHASE5_SCREENSHOTS, {recursive:true});
                await page.screenshot({path:path.join(process.env.PHASE5_SCREENSHOTS, engine + '-classrooms-' + theme + '-' + width + '.png')});
              }
            }
          }
          if (width <= 768) assert.equal(navHeights.size, 1, context);
          await page.evaluate(() => document.documentElement.classList.remove('dark-mode','eye-care-mode'));
          // Compare glyph pixels with a common ink and background to ignore
          // intentional active/hover colors. The actual font is still used.
          const style = await page.addStyleTag({content:`
            #desktop-navigation .nav-item i, #mobile-bottom-nav .mob-nav-btn i {
              color:#222 !important; background:#fff !important; opacity:1 !important;
            }
          `});
          for (const id of ['dashboard','classrooms','help','settings']) {
            await navigate(page, id);
            await page.mouse.move(width - 2, 2);
            iconHashes.add(hash(await navIcon.screenshot()));
            await navIcon.hover();
            iconHashes.add(hash(await navIcon.screenshot()));
          }
          assert.equal(iconHashes.size, 1, context + ' navigation glyph changes across screens or hover');
          await style.evaluate(el => el.remove());
          if (width > 768) {
            await page.evaluate(() => document.documentElement.classList.add('sidebar-compact'));
            checkIcon(await iconInfo(navIcon), 22, context + ' compact');
            await page.evaluate(() => document.documentElement.classList.remove('sidebar-compact'));
          } else {
            await page.locator('#mobile-bottom-nav [data-nav-id="more"]').click();
            const more = page.locator('#mobile-more-navigation .mobile-more-item i').first();
            checkIcon(await iconInfo(more), 22, context + ' more menu');
            await page.locator('#mobile-more-menu .mobile-more-close').click();
          }
          await navigate(page, 'classrooms');
          const add = page.locator('#btn-add-class-header');
          assert.ok(await add.isVisible(), context + ' add classroom');
          checkIcon(await iconInfo(add.locator('i')), 18, context + ' button icon');
          await page.keyboard.press('Tab');
          await add.focus();
          assert.ok(await add.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'), context + ' focus');
          await page.evaluate(() => document.getElementById('modal-score-item').classList.add('show'));
          const modal = page.locator('#modal-score-item .modal-header h3');
          assert.ok(await modal.isVisible(), context + ' score dialog');
          assert.equal(await modal.evaluate(el => getComputedStyle(el).fontWeight), '600', context + ' dialog heading');
          await page.evaluate(() => document.getElementById('modal-score-item').classList.remove('show'));
          assert.deepEqual(errors, [], context + ' page errors');
          await page.close();
          console.log(context + ' passed');
        }
      } finally { await browser.close(); }
    }
  } finally { server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
