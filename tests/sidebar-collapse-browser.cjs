// Isolated Firefox fixture using the real sidebar markup and navigation renderer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const home = process.env.PLAYWRIGHT_HOME || '/Users/supakit/CODEX/ClassKru/outputs/CK-20261215-002/firefox-test';
process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(home, 'browsers');
const { firefox } = require(path.join(home, 'node_modules/playwright'));
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('index.html');
const sidebar = html.slice(html.indexOf('<aside class="sidebar"'), html.indexOf('</aside>', html.indexOf('<aside class="sidebar"')) + 8);
const shell = read('js/shell.js');
const navigation = shell.slice(shell.indexOf('const APP_NAVIGATION ='), shell.indexOf('const EYE_CARE_STORAGE_KEY'));
const extras = read('js/extras.js').split('// Desktop sidebar preference and keyboard-accessible compact-menu tooltips.')[1];
const css = ['css/01-base-layout.css','css/08-responsive-toast.css','css/16-sidebar-redesign.css'].map(read).join('\n');
(async () => {
 const browser = await firefox.launch({headless:true});
 try {
  const context = await browser.newContext({viewport:{width:1440,height:900}});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // Use a local origin so the preference can be checked across reloads.
  const fixture = '<!doctype html><html lang="th"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><body>'+sidebar+'<div class="main-content">เนื้อหา</div><nav id="mobile-bottom-nav" class="mobile-bottom-nav"></nav><div id="mobile-more-navigation"></div></body></html>';
  await context.route('http://sidebar.test/**', route => route.fulfill({contentType:'text/html',body:fixture}));
  await page.goto('http://sidebar.test/');
  const install = async () => {
   await page.addScriptTag({content:'const appState={activeWebScreen:"dashboard"}; function navigateToWebScreen(id){window.lastDestination=id;} function openQrScoreScanner(){window.lastDestination="qr-score";} function mobileCheckinTap(){}\n'+navigation+'\n'+extras});
  };
  await install();
  const width = async () => { await page.waitForTimeout(280); return Math.round((await page.locator('#app-sidebar').boundingBox()).width); };
  assert.equal(await width(),232);
  const toggle = page.locator('.sidebar-toggle');
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  const ids = await page.locator('#desktop-navigation .nav-item').evaluateAll(els=>els.map(e=>e.dataset.navId));
  assert(ids.includes('qr-score') && ids.includes('help') && ids.includes('settings'));
  assert(!ids.includes('reports'));
  await toggle.focus(); await page.keyboard.press('Enter');
  assert.equal(await width(),68);
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  const qr = page.locator('#desktop-navigation [data-nav-id="qr-score"]');
  await qr.focus();
  assert(await page.locator('#sidebar-menu-tooltip').isVisible());
  assert.equal(await page.locator('#sidebar-menu-tooltip').innerText(),'กรอกคะแนนด้วย QR');
  await page.keyboard.press('Escape');
  assert(await page.locator('#sidebar-menu-tooltip').isHidden());
  await qr.click();
  assert.equal(await page.evaluate(()=>window.lastDestination),'qr-score');
  await page.reload(); await install();
  assert.equal(await width(),68);
  await page.locator('.sidebar-toggle').click();
  assert.equal(await width(),232);
  await page.setViewportSize({width:900,height:800});
  assert.equal(await width(),232);
  await page.setViewportSize({width:390,height:844});
  assert(await page.locator('#app-sidebar').isHidden());
  assert(await page.locator('#mobile-bottom-nav').isVisible());
  assert.equal(await page.locator('#mobile-bottom-nav .mob-nav-btn').count(),6);
  await page.setViewportSize({width:1440,height:900});
  assert.equal(await width(),232);
  assert.deepEqual(errors,[]);
  console.log('Firefox sidebar: desktop, tablet, mobile, keyboard, routing and persistence passed');
  await context.close();
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
