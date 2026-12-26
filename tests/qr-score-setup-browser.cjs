// Run with PLAYWRIGHT_HOME pointing at the isolated Firefox test installation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const home = process.env.PLAYWRIGHT_HOME || '/Users/supakit/CODEX/ClassKru/outputs/CK-20261215-002/firefox-test';
process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(home, 'browsers');
const { firefox } = require(path.join(home, 'node_modules/playwright'));
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('index.html');
const start = html.indexOf('<div class="modal-overlay qr-score-overlay"');
const end = html.indexOf('<!-- Hidden file input', start);
assert(start >= 0 && end > start);
const markup = html.slice(start, end);
const css = ['css/01-base-layout.css', 'css/04-modal-misc.css', 'css/08-responsive-toast.css', 'css/16-sidebar-redesign.css', 'css/12-qr-scores.css'].map(read).join('\n');
const fixture = `
const appState = {classes: [
 {id:'c1',subject:'คณิตศาสตร์',className:'ป.3/1',academicYear:2569,students:Array(24).fill({id:'s'}),items:[{id:'w1',name:'ใบงานที่ 1',max:10}]},
 {id:'c2',subject:'ภาษาไทย',className:'ป.4/1',academicYear:2569,students:[],items:[]}
]};
const scoreOrderedItems = c => c.items;
const ensureScores = c => c;
const getClassColor = () => ({text:'#087e60'});
const notifyTourAction = () => {};
const showToast = () => {};
let scoreCurrentClassId = null, currentClassId = null, quickScoreItemId = null;
`;
(async () => {
 const browser = await firefox.launch({headless:true});
 try {
  for (const width of [1440, 820, 580, 390, 320]) {
   const page = await browser.newPage({viewport:{width,height:width===1440?900:844}});
   const errors = [];
   page.on('pageerror', e => errors.push(e.message));
   await page.setContent('<!doctype html><html lang="th"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><body>'+markup+'</body></html>');
   await page.addScriptTag({content:fixture+'\n'+read('js/qr-scores.js')});
   await page.evaluate(() => openQrScoreScanner());
   assert(await page.locator('#qr-score-start-btn').isDisabled());
   await page.locator('#qr-score-class-trigger').click();
   assert.equal(await page.locator('#qr-score-class-trigger').getAttribute('aria-expanded'),'true');
   await page.locator('#qr-score-class-list button').first().click();
   await page.locator('#qr-score-task-trigger').click();
   await page.locator('#qr-score-task-list button').first().click();
   assert(await page.locator('#qr-score-start-btn').isEnabled());
   await page.locator('#qr-score-default-score').fill('8');
   const bounds = await page.locator('.qr-score-sheet').boundingBox();
   assert(bounds.x >= -1 && bounds.x+bounds.width <= width+1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   if (process.env.SCORE_SCREENSHOTS && [1440,390].includes(width)) {
    fs.mkdirSync(process.env.SCORE_SCREENSHOTS,{recursive:true});
    await page.locator('#qr-score-default-score').blur();
    await page.waitForTimeout(350);
    await page.screenshot({path:path.join(process.env.SCORE_SCREENSHOTS,'setup'+width+'.png')});
   }
   await page.evaluate(() => { window.open = () => ({opener:null}); });
   await page.locator('#qr-score-print-cards').click();
   await page.locator('#qr-score-default-score').fill('12');
   await page.locator('#qr-score-start-btn').click();
   assert.match(await page.locator('#qr-score-setup-error').innerText(), /0–10/);
   await page.locator('#qr-score-default-score').fill('8');
   await page.evaluate(() => { startQrScoreCamera = async () => {}; });
   await page.locator('#qr-score-start-btn').click();
   assert(await page.locator('#qr-score-scan').isVisible());
   await page.keyboard.press('Escape');
   await page.locator('#modal-qr-score').waitFor({state:'hidden'});
   assert.deepEqual(errors,[]);
   await page.close();
   console.log('Firefox setup',width,'passed');
  }
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
