// Isolated Firefox fixture. Serve only repository assets and synthetic state.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const home = process.env.PLAYWRIGHT_HOME || '/Users/supakit/CODEX/ClassKru/outputs/CK-20261215-002/firefox-test';
const design = process.env.PHASE3_ICON_DIR || '/Users/supakit/CODEX/ClassKru/outputs/Design23';
process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(home, 'browsers');
const { firefox } = require(path.join(home, 'node_modules/playwright'));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('index.html');
const screens = ['dashboard', 'help', 'library', 'subscription'];
function screenMarkup(id) {
  const start = html.indexOf('<div id="web-screen-' + id + '"');
  const end = html.indexOf('<div id="web-screen-', start + 1);
  assert(start >= 0 && end > start);
  return html.slice(start, end);
}
const sidebarStart = html.indexOf('<aside class="sidebar"');
const sidebar = html.slice(sidebarStart, html.indexOf('</aside>', sidebarStart) + 8);
const styles = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)]
  .map(match => match[1]).filter(url => !url.startsWith('http'))
  .map(url => '<link rel="stylesheet" href="/' + url + '">').join('');
const fixture = '<!doctype html><html lang="th" class="icons-ready"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' + styles +
  '<link rel="stylesheet" href="/fixture-icons.css"></head><body><div id="main-app" style="display:flex">' +
  sidebar + '<div class="main-content"><header class="app-header" id="app-header"><div class="app-title-container">' +
  '<span class="app-header-eyebrow">CLASSKRU WORKSPACE</span><h2 id="web-header-title">หน้าหลัก</h2>' +
  '<p id="web-header-subtitle" class="subtitle">ตารางสอนและเช็คชื่อด่วน</p></div></header>' +
  '<div class="app-content">' + screens.concat('classrooms').map(screenMarkup).join('') +
  '</div></div><nav class="mobile-bottom-nav" id="mobile-bottom-nav" aria-label="เมนูด่วน"></nav></div></body></html>';
function fixtureState() {
  const appState = {
    activeWebScreen: 'dashboard', mediaLibrary: [{id:'q1', type:'quiz', title:'แบบทดสอบคณิตศาสตร์'}],
    classes: [
      {id:'c1', subject:'คณิต', className:'ม.2/3', gradeLevel:'m2', students:[{id:'s1'}], attendance:{}, scores:{items:[]}},
      {id:'c2', subject:'ไทย', className:'ป.3/1', gradeLevel:'p3', students:[{id:'s2'}], attendance:{}, scores:{items:[]}}
    ],
    timetable: [{dow:1, period:1, classId:'c1'}, {dow:1, period:2, classId:'c2'}]
  };
  let fixtureNow = new Date(2026, 11, 27, 12, 0);
  let homeSelectedDate = null, calViewMonth, calViewYear;
  const DAY_NAMES = ['วันอาทิตย์','วันจันทร์','วันอังคาร','วันพุธ','วันพฤหัสบดี','วันศุกร์','วันเสาร์'];
  const MONTH_NAMES = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  const actions = [];
  function getNowDate() { return new Date(fixtureNow); }
  function getTodayString(d) { return d.getFullYear() + '-' + (d.getMonth()+1) + '-' + d.getDate(); }
  function getTimetableEntriesForDay(d) { return appState.timetable.filter(t => t.dow === d); }
  function getPeriodSlots() { return [{period:1,s:'08:30',e:'09:20'}, {period:2,s:'09:30',e:'10:20'}]; }
  function getClassColor() { return {text:'#138d70', bg:'#e5f5ef'}; }
  function openSwipeAttendance(id) { actions.push('checkin:' + id); }
  function startMainTour() { actions.push('tour'); }
  function startStudentSetup(id) { actions.push('student:' + id); }
  function startScheduleSetup() { actions.push('schedule'); }
  function openQrScoreScanner() { actions.push('qr'); }
  function mobileCheckinTap() { actions.push('checkin'); }
  function navigateToWebScreen(id, param) {
    actions.push('navigate:' + id + (param ? ':' + param : ''));
    appState.activeWebScreen = id;
    document.querySelectorAll('[id^="web-screen-"]').forEach(el => {
      el.style.display = el.id === 'web-screen-' + id ? 'block' : 'none';
    });
    updateNavigationState(id);
    if (id === 'dashboard') renderWebDashboard();
    if (id === 'library') renderContentLibrary();
    if (id === 'help') renderHelpHub();
    if (id === 'subscription') renderSubscriptionPage();
  }
  window.fixture = { actions, setTime: (day, hour, minute) => { fixtureNow = new Date(2026, 11, day, hour, minute); } };
}
const shell = read('js/shell.js');
const nav = shell.slice(shell.indexOf('const APP_NAVIGATION ='), shell.indexOf('const EYE_CARE_STORAGE_KEY'));
const extras = read('js/extras.js').split('// Desktop sidebar preference and keyboard-accessible compact-menu tooltips.')[1]
  .split('// Present the existing settings controls as a profile card')[0];
// The fixture declarations must share the classic-script global scope.
const scripts = fixtureState.toString().replace(/^function fixtureState\(\) \{|\}$/g, '') + '\n' +
  nav + '\n' + read('js/dashboard.js') + '\n' + read('js/content-library.js') + '\n' +
  read('js/help.js') + '\n' + read('js/subscription.js') + '\n' + extras +
  '\nrenderWebDashboard();';
const mime = {'.css':'text/css', '.js':'text/javascript', '.png':'image/png', '.jpg':'image/jpeg', '.woff2':'font/woff2', '.svg':'image/svg+xml'};
async function serve(route) {
  const url = new URL(route.request().url());
  if (url.origin !== 'http://phase3.test') return route.abort();
  const file = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  if (!file) return route.fulfill({contentType:'text/html; charset=utf-8', body:fixture});
  if (file === 'fixture-icons.css') {
    const css = fs.readFileSync(path.join(design, 'icons.css'), 'utf8')
      .replace(/^[^}]*}/, '@font-face{font-family:hgi-stroke-rounded;src:url(/fixture-icons.woff2)}');
    return route.fulfill({contentType:'text/css', body:css});
  }
  if (file === 'fixture-icons.woff2') return route.fulfill({contentType:'font/woff2', path:path.join(design,'hgi-stroke-rounded.woff2')});
  const target = path.resolve(root, file);
  if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) return route.abort();
  return route.fulfill({contentType:mime[path.extname(target)] || 'application/octet-stream', path:target});
}

async function inspectHero(page, screen, width) {
  const result = await page.evaluate(({screen, width}) => {
    const selector = {
      dashboard: width > 768 ? '.home-hero-card' : '.home-next-card-area', help: '.ck-help-hero',
      library: '.cl-hero', subscription: '.subscription-hero'
    }[screen];
    const el = document.querySelector('#web-screen-' + screen + ' ' + selector);
    const bounds = el.getBoundingClientRect();
    const rects = ['::before', '::after'].map(pseudo => {
      const s = getComputedStyle(el, pseudo);
      const w = parseFloat(s.width), h = parseFloat(s.height);
      if (s.display === 'none' || !w || !h) return null;
      const origin = s.transformOrigin.split(' ').map(parseFloat);
      const matrix = new DOMMatrix(s.transform === 'none' ? undefined : s.transform);
      const x = bounds.right - parseFloat(s.right) - w;
      const y = bounds.top + parseFloat(s.top);
      const points = [[0,0],[w,0],[0,h],[w,h]].map(([a,b]) => {
        const p = matrix.transformPoint(new DOMPoint(a-origin[0], b-origin[1]));
        return [x+origin[0]+p.x, y+origin[1]+p.y];
      });
      return {w, left:Math.min(...points.map(p=>p[0])), right:Math.max(...points.map(p=>p[0])),
        top:Math.min(...points.map(p=>p[1])), bottom:Math.max(...points.map(p=>p[1]))};
    }).filter(Boolean);
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const overlaps = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.textContent.trim() || node.parentElement.closest('i,svg,button[hidden]')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (!r.width || !r.height) continue;
        for (const art of rects) {
          if (r.left < art.right && r.right > art.left && r.top < art.bottom && r.bottom > art.top)
            overlaps.push(node.textContent.trim().slice(0, 40));
        }
      }
    }
    const text = el.querySelector(screen === 'dashboard' ? '.next-subject' : 'h2');
    return {rects, overlaps, font:getComputedStyle(text).fontFamily,
      overflow:document.documentElement.scrollWidth, width,
      icon:getComputedStyle(document.querySelector('#desktop-navigation i')).fontFamily};
  }, {screen, width});
  assert.equal(result.overflow, width, screen + ' document overflow');
  assert.match(result.font, /PhaseDM/);
  assert.match(result.icon, /hgi-stroke-rounded/);
  assert.equal(result.rects.length, screen === 'dashboard' && width > 768 && width <= 1100 ? 0 : 2, screen + ' artwork frames');
  if (width <= 390) assert(result.rects.every(r => r.w <= 42), screen + ' mobile art size');
  assert.deepEqual(result.overlaps, [], screen + ' ' + width + ' artwork overlaps text');
}

(async () => {
  const browser = await firefox.launch({headless:true});
  try {
    for (const width of [1440, 820, 390, 320]) {
      const context = await browser.newContext({viewport:{width, height:width > 800 ? 900 : 844}});
      await context.route('**/*', serve);
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('http://phase3.test/');
      await page.addScriptTag({content:scripts});
      await page.evaluate(() => document.fonts.ready);
      for (const screen of screens) {
        await page.evaluate(id => navigateToWebScreen(id), screen);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForFunction(id => Number(getComputedStyle(document.getElementById('web-screen-' + id)).opacity) >= .99, screen);
        await page.evaluate(async () => {
          await Promise.all(document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity)
            .map(a => a.finished.catch(() => {})));
        });
        await inspectHero(page, screen, width);
        assert(await page.evaluate(() => [...document.fonts].some(f => f.family === 'PhaseThai' && f.status === 'loaded')));
        if (process.env.PHASE3_SCREENSHOTS && [1440,390].includes(width)) {
          fs.mkdirSync(process.env.PHASE3_SCREENSHOTS, {recursive:true});
          // Full-page captures place the fixed mobile bar at the document end.
          const navTop = await page.evaluate(() => document.documentElement.scrollHeight - document.querySelector('.mobile-bottom-nav').getBoundingClientRect().height);
          await page.screenshot({path:path.join(process.env.PHASE3_SCREENSHOTS, screen + width + '.png'), fullPage:true,
            style:width <= 768 ? '.mobile-bottom-nav { position: absolute !important; top: ' + navTop + 'px !important; bottom: auto !important; left: 0 !important; width: 100% !important; }' : undefined});
        }
      }
      await page.evaluate(() => navigateToWebScreen('dashboard'));
      await page.locator('#home-date-card').click();
      assert(await page.locator('#home-calendar-popup').isVisible());
      await page.locator('.cal-day:not(.today)').first().click();
      assert(await page.locator('#home-calendar-popup').isHidden());
      await page.evaluate(() => { selectCalToday(); fixture.setTime(21,9,0); renderWebDashboard(); });
      assert(await page.locator('.home-next-card.is-ongoing').isVisible());
      await page.locator(width <= 768 ? '.home-next-card.is-ongoing' : '.home-next-card.is-ongoing .next-action-btn').click();
      assert((await page.evaluate(() => fixture.actions)).includes('checkin:c1'));
      await page.evaluate(() => { fixture.setTime(21,9,25); renderWebDashboard(); });
      assert(await page.locator('.home-next-card.is-upcoming').isVisible());
      await page.evaluate(() => { fixture.setTime(21,12,0); renderWebDashboard(); });
      assert(await page.locator('.home-next-card.is-idle').isVisible());
      await page.locator('.home-insight-item summary').first().click();
      await page.evaluate(() => navigateToWebScreen('library'));
      await page.locator('[data-library-tab="quiz"]').click();
      assert.equal(await page.locator('[data-library-tab="quiz"]').getAttribute('aria-selected'), 'true');
      await page.locator('[data-library-search]').fill('ไม่พบ');
      assert(await page.locator('.cl-empty-library').isVisible());
      await page.locator('[data-library-search]').fill('');
      assert.equal(await page.locator('.cl-media-studio-entry').getAttribute('target'), '_blank');
      await page.evaluate(() => {
        navigateToWebScreen('subscription');
        document.getElementById('subscription-account-email').textContent = 'teacher.with.a.long.account.name@example.com';
      });
      await inspectHero(page, 'subscription', width);
      await page.evaluate(() => navigateToWebScreen('help'));
      assert(await page.locator('.ck-help-card').first().isVisible());
      if (width > 768) {
        await page.locator('.sidebar-toggle').click();
        await page.locator('#desktop-navigation [data-nav-id="help"]').focus();
        assert(await page.locator('#sidebar-menu-tooltip').isVisible());
        await page.locator('.sidebar-toggle').click();
      }
      for (const theme of ['dark-mode','eye-care-mode']) {
        await page.evaluate(t => document.documentElement.classList.add(t), theme);
        for (const screen of screens) {
          await page.evaluate(id => navigateToWebScreen(id), screen);
          await page.evaluate(() => document.fonts.ready);
          await inspectHero(page, screen, width);
        }
        await page.evaluate(t => document.documentElement.classList.remove(t), theme);
      }
      await page.evaluate(() => navigateToWebScreen('classrooms'));
      assert(!/PhaseDM/.test(await page.locator('#desktop-navigation .nav-item span').first()
        .evaluate(el => getComputedStyle(el).fontFamily)), 'navigation outside the approved screens');
      assert.deepEqual(errors, []);
      await context.close();
      console.log('Firefox Studio Phase 3', width, 'passed');
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
