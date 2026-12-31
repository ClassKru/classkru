// Firefox only. Render the real screen markup and handlers against synthetic state.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const home = process.env.PLAYWRIGHT_HOME || '/Users/supakit/CODEX/ClassKru/outputs/CK-20261215-002/firefox-test';
const icons = process.env.PHASE3_ICON_DIR || '/Users/supakit/CODEX/ClassKru/outputs/Design23';
process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(home, 'browsers');
const { firefox } = require(path.join(home, 'node_modules/playwright'));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('index.html');
const screens = ['classrooms','timetable','tools','games','curriculum','settings'];
function divMarkup(start) {
  const index = html.indexOf(start);
  assert(index >= 0, start);
  const tags = /<\/?div\b[^>]*>/g;
  tags.lastIndex = index;
  let depth = 0, match;
  while ((match = tags.exec(html))) {
    depth += match[0].startsWith('</') ? -1 : 1;
    if (!depth) return html.slice(index, tags.lastIndex);
  }
  throw Error('Unclosed ' + start);
}
const sidebarStart = html.indexOf('<aside class="sidebar"');
const sidebar = html.slice(sidebarStart, html.indexOf('</aside>', sidebarStart) + 8);
const styles = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)]
  .map(m => m[1]).filter(url => !url.startsWith('http'))
  .map(url => '<link rel="stylesheet" href="/' + url + '">').join('');
const fixture = '<!doctype html><html lang="th" class="icons-ready"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">' + styles +
  '<link rel="stylesheet" href="/fixture-icons.css"></head><body><div id="main-app" style="display:flex">' +
  sidebar + '<div class="main-content"><header class="app-header" id="app-header">' +
  '<div class="app-title-container"><span class="app-header-eyebrow">CLASSKRU WORKSPACE</span>' +
  '<h2 id="web-header-title">ClassKru</h2></div></header><div class="app-content">' +
  screens.map(id => divMarkup('<div id="web-screen-' + id + '"')).join('') +
  '</div></div><nav class="mobile-bottom-nav" id="mobile-bottom-nav"></nav></div>' +
  divMarkup('<div class="modal-overlay qr-score-overlay"') + '</body></html>';

function fixtureState() {
  const appState = {
    activeWebScreen:'classrooms',
    classes:[
      {id:'c1', subject:'คณิตศาสตร์', className:'ม.2/3', gradeLevel:'m2', academicYear:2569,
        students:[{id:'s1',name:'นักเรียนตัวอย่าง'}], attendance:{},
        scores:{items:[{id:'i1',name:'ใบงานที่ 1',bucket:'before',max:10}],marks:{}}},
      {id:'c2', subject:'ภาษาไทย', className:'ป.3/1', gradeLevel:'p3', academicYear:2569,
        students:[{id:'s2',name:'ตัวอย่างสอง'}], attendance:{}, scores:{items:[],marks:{}}}
    ],
    timetable:[{dow:1,period:1,classId:'c1'}, {dow:2,period:2,classId:'c2'}]
  };
  const DAY_NAMES = ['วันอาทิตย์','วันจันทร์','วันอังคาร','วันพุธ','วันพฤหัสบดี','วันศุกร์','วันเสาร์'];
  const DAY_TINT = {1:{bg:'#fef9c3',text:'#a9750a'},2:{bg:'#fce7f3',text:'#be185d'}};
  const actions = [];
  let swipeClassId = null, swipeResults = {}, currentClassId = null;
  function getNowDate() { return new Date(2026,11,21,9,0); }
  function getTodayString() { return '2026-12-21'; }
  function getPeriodSlots() { return [{period:1,s:'08:30',e:'09:20'},{period:2,s:'09:30',e:'10:20'}]; }
  function timetableEntryMatches(t,d,p) { return t.dow === d && t.period === p; }
  function getClassColor() { return {text:'#138d70',bg:'#e5f5ef'}; }
  function calculateAttendancePercentage() { return 0; }
  function notifyTourAction() {}
  function navigateToWebScreen(id, param) {
    actions.push('navigate:' + id + (param ? ':' + param : ''));
    appState.activeWebScreen = id;
    document.querySelectorAll('[id^="web-screen-"]').forEach(el => {
      el.style.display = el.id === 'web-screen-' + id ? 'block' : 'none';
    });
    updateNavigationState(id);
    if (id === 'classrooms') renderWebClassrooms();
    if (id === 'timetable') renderWebTimetable();
    if (id === 'tools') renderTeachingToolsPage();
    if (id === 'curriculum') renderMainCurriculumCatalog();
  }
  window.fixture = {actions};
}
const shell = read('js/shell.js');
const nav = shell.slice(shell.indexOf('const APP_NAVIGATION ='), shell.indexOf('const EYE_CARE_STORAGE_KEY'));
const extras = read('js/extras.js');
const profile = extras.slice(extras.indexOf('// Present the existing settings controls as a profile card'));
const stubActions = [
  'openClassModal','switchClassTab','manageStudentsFromCard','openPeriodModal','openPeriodSettings',
  'openTimetableImport','openMobileTimetableQuickAdd','saveTeacherNameFromInput','setTeacherNameSaveState',
  'openChangePasswordModal','openRecoveryEmailModal','linkGoogleIdentity','linkLineIdentity',
  'deleteAllDataEverywhere','logoutTeacher','runTool'
].map(name => 'window.' + name + ' = (...args) => fixture.actions.push(' + JSON.stringify(name) + ' + ":" + args.join(","));').join('\n');
const themes = [
  'window.setDarkMode = on => { document.documentElement.classList.toggle("dark-mode", on); document.documentElement.classList.remove("eye-care-mode"); };',
  'window.setEyeCareMode = on => { document.documentElement.classList.toggle("eye-care-mode", on); document.documentElement.classList.remove("dark-mode"); };'
].join('\n');
const scripts = ['js/dashboard.js','js/classrooms.js','js/timetable.js','js/tools.js',
  'js/curriculum-science-2560.js','js/curriculum-math-2560.js','js/curriculum-catalog.js',
  'js/scores.js','js/qr-scores.js','js/games.js'].map(read);
const fixtureScript = fixtureState.toString().slice(fixtureState.toString().indexOf('{') + 1, fixtureState.toString().lastIndexOf('}'));
const mime = {'.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.svg':'image/svg+xml'};
async function serve(route) {
  const url = new URL(route.request().url());
  if (url.origin !== 'http://remaining.test') return route.abort();
  const file = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  if (!file) return route.fulfill({contentType:'text/html; charset=utf-8',body:fixture});
  if (file === 'fixture-icons.css') {
    const css = fs.readFileSync(path.join(icons,'icons.css'),'utf8')
      .replace(/^[^}]*}/, '@font-face{font-family:hgi-stroke-rounded;src:url(/fixture-icons.woff2)}');
    return route.fulfill({contentType:'text/css',body:css});
  }
  if (file === 'fixture-icons.woff2') return route.fulfill({contentType:'font/woff2',path:path.join(icons,'hgi-stroke-rounded.woff2')});
  const target = path.resolve(root,file);
  if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) return route.abort();
  return route.fulfill({contentType:mime[path.extname(target)] || 'application/octet-stream',path:target});
}
async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity)
      .map(a => a.finished.catch(() => {})));
  });
}
async function checkLayout(page, id, width) {
  const result = await page.evaluate(({id,width}) => {
    const root = document.getElementById('web-screen-' + id);
    const text = root.querySelector('h2,h3,.card-title,.m-tt-page-head,.settings-section-title,.tool-name');
    const icon = document.querySelector('#desktop-navigation svg.nav-local-icon');
    const content = document.querySelector('.app-content').getBoundingClientRect();
    const art = root.querySelector('.teaching-tools-head,.games-hero');
    const frames = art ? ['::before','::after'].map(p => {
      const s = getComputedStyle(art,p);
      return s.content !== 'none' && s.display !== 'none' ? parseFloat(s.width) : 0;
    }) : [];
    const subjectLabels = id === 'curriculum' ? [...root.querySelectorAll('.curriculum-subject-copy :is(strong,small)')]
      .map(el => ({width:el.clientWidth, scroll:el.scrollWidth, whiteSpace:getComputedStyle(el).whiteSpace})) : [];
    return {overflow:document.documentElement.scrollWidth, width, contentWidth:content.width,
      font:text && getComputedStyle(text).fontFamily, icon:icon && parseFloat(getComputedStyle(icon).width),
      thai:[...document.fonts].some(f => f.family === 'PhaseThai' && f.status === 'loaded'),frames,subjectLabels};
  }, {id,width});
  assert.equal(result.overflow,width,id + ' document overflow at ' + width);
  assert(result.contentWidth > 200, id + ' content width');
  assert.match(result.font,/PhaseDM/,id + ' text font');
  assert(result.icon > 0,'local navigation icon');
  assert(result.thai,'Thai font loaded');
  if (result.frames.length) assert(result.frames.every(w => w === 0), id + ' title has no artwork');
  for (const label of result.subjectLabels) {
    assert(label.width > 0 && label.scroll <= label.width + 1 && label.whiteSpace === 'normal', 'Readable curriculum subject labels');
  }
}

(async () => {
  const browser = await firefox.launch({headless:true});
  try {
    for (const width of [1440,820,390,320]) {
      const context = await browser.newContext({viewport:{width,height:900}});
      await context.route('**/*', serve);
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('http://remaining.test/');
      await page.addScriptTag({content:fixtureScript});
      await page.addScriptTag({content:nav});
      for (const content of scripts) await page.addScriptTag({content});
      await page.addScriptTag({content:stubActions + '\n' + themes + '\n' + profile});
      await page.evaluate(() => { initGamesFilters(); navigateToWebScreen('classrooms'); });
      for (const id of screens) {
        await page.evaluate(id => navigateToWebScreen(id), id);
        await settle(page);
        await checkLayout(page,id,width);
        if (process.env.PHASE3_SCREENSHOTS && [1440,390].includes(width)) {
          fs.mkdirSync(process.env.PHASE3_SCREENSHOTS,{recursive:true});
          await page.screenshot({path:path.join(process.env.PHASE3_SCREENSHOTS,id + width + '.png')});
        }
      }
      await page.evaluate(() => navigateToWebScreen('classrooms'));
      assert.equal(await page.locator('.ck-class-card').count(),2);
      await page.locator('#classroom-filter-grade').selectOption('m2');
      assert.equal(await page.locator('.ck-class-card').count(),1);
      await page.locator('.ck-class-menu-btn').first().click();
      assert(await page.locator('#ck-class-menu .studio-cover-menu').isVisible());
      await page.evaluate(() => closeClassMenu());
      await page.locator('.ck-class-actions button').first().click();
      assert((await page.evaluate(() => fixture.actions)).some(a => a.startsWith('switchClassTab:')), JSON.stringify({actions:await page.evaluate(() => fixture.actions),errors}));
      await page.evaluate(() => navigateToWebScreen('timetable'));
      if (width > 768) {
        assert(await page.locator('#web-timetable-matrix-container table').isVisible());
        await page.locator('#web-timetable-matrix-container td.has-class').first().click();
      } else {
        assert.equal(await page.locator('.m-tt-day:visible').count(),5);
        await page.locator('.m-tt-row').first().click();
      }
      assert((await page.evaluate(() => fixture.actions)).some(a => a.startsWith('openPeriodModal:')));
      await page.evaluate(() => navigateToWebScreen('tools'));
      await page.locator('#teaching-tools-class').selectOption('c2');
      await page.locator('.tb-card-open').first().click();
      assert((await page.evaluate(() => fixture.actions)).some(a => a.startsWith('runTool:')));
      await page.evaluate(() => navigateToWebScreen('games'));
      await page.locator('[data-game-filter="subject"][data-game-value="math"]').click();
      assert.equal(await page.locator('[data-game-card]:visible').count(),2);
      await page.evaluate(() => navigateToWebScreen('curriculum'));
      await page.locator('.curriculum-subject-btn').filter({hasText:'คณิตศาสตร์'}).click();
      await page.locator('.curriculum-search input').fill('ทดสอบ');
      await page.evaluate(() => navigateToWebScreen('settings'));
      await page.locator('label[for="settings-dark-mode-toggle"]').click();
      assert(await page.evaluate(() => document.documentElement.classList.contains('dark-mode')));
      await page.locator('label[for="settings-eye-care-toggle"]').click();
      assert(await page.evaluate(() => document.documentElement.classList.contains('eye-care-mode')));
      for (const theme of ['dark-mode','eye-care-mode']) {
        await page.evaluate(t => {
          document.documentElement.classList.remove('dark-mode','eye-care-mode');
          document.documentElement.classList.add(t);
        },theme);
        for (const id of screens) {
          await page.evaluate(id => navigateToWebScreen(id),id);
          await settle(page);
          await checkLayout(page,id,width);
        }
      }
      await page.evaluate(() => {
        document.documentElement.classList.remove('dark-mode','eye-care-mode');
        openQrScoreScanner();
      });
      await settle(page);
      assert(await page.locator('#qr-score-setup').isVisible());
      assert(await page.locator('#qr-score-start-btn').isDisabled());
      await page.locator('#qr-score-class-trigger').click();
      await page.locator('#qr-score-class-list .qr-score-picker-option').filter({hasText:'คณิตศาสตร์'}).click();
      await page.locator('#qr-score-task-trigger').click();
      await page.locator('#qr-score-task-list .qr-score-picker-option').first().click();
      assert(await page.locator('#qr-score-start-btn').isEnabled());
      const qr = await page.evaluate(() => ({
        width:document.documentElement.scrollWidth,
        font:getComputedStyle(document.querySelector('#qr-score-title')).fontFamily,
        scan: getComputedStyle(document.querySelector('#qr-score-scan')).display
      }));
      assert.equal(qr.width,width);
      assert.match(qr.font,/PhaseDM/);
      assert.equal(qr.scan,'none');
      if (process.env.PHASE3_SCREENSHOTS && [1440,390].includes(width))
        await page.screenshot({path:path.join(process.env.PHASE3_SCREENSHOTS,'qr-setup' + width + '.png')});
      assert.deepEqual(errors,[]);
      await context.close();
      console.log('Firefox remaining Studio',width,'passed');
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
