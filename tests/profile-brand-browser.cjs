// Firefox-only isolated profile fixture. No account, network or storage service.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const home = process.env.PLAYWRIGHT_HOME || '/Users/supakit/CODEX/ClassKru/outputs/CK-20261215-002/firefox-test';
process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(home,'browsers');
const {firefox} = require(path.join(home,'node_modules/playwright'));
const read = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const html = read('index.html');
const sidebar = html.slice(html.indexOf('<aside class="sidebar"'),html.indexOf('</aside>',html.indexOf('<aside class="sidebar"'))+8);
const start = html.indexOf('<div id="web-screen-settings"');
const settings = html.slice(start,html.indexOf('<!-- MOBILE BOTTOM NAV',start));
assert(settings.includes('settings-profile-card') && settings.includes('logoutTeacher'));
const css = ['css/01-base-layout.css','css/03-reports.css','css/06-attendance.css','css/08-responsive-toast.css','css/16-sidebar-redesign.css'].map(read).join('\n');
const extras = read('js/extras.js').split('// Desktop sidebar preference and keyboard-accessible compact-menu tooltips.')[1];
const shell = read('js/shell.js');
const navigation = shell.slice(shell.indexOf('const APP_NAVIGATION ='), shell.indexOf('const EYE_CARE_STORAGE_KEY'));
const fixtureScript = `
const appState={activeWebScreen:'settings'};
function navigateToWebScreen(){} function openQrScoreScanner(){} function mobileCheckinTap(){}
window.actions = [];
function saveTeacherNameFromInput(){ actions.push('save'); document.getElementById('web-settings-profile-name').textContent=document.getElementById('settings-name-input').value; }
function setTeacherNameSaveState(){ actions.push('input'); }
function handleProfileUpload(){ actions.push('upload'); }
function setEyeCareMode(on){ document.documentElement.classList.toggle('eye-care-mode',on); if(on){document.documentElement.classList.remove('dark-mode'); document.getElementById('settings-dark-mode-toggle').checked=false;} actions.push('warm'); }
function setDarkMode(on){ document.documentElement.classList.toggle('dark-mode',on); if(on){document.documentElement.classList.remove('eye-care-mode'); document.getElementById('settings-eye-care-toggle').checked=false;} actions.push('dark'); }
function openChangePasswordModal(){actions.push('password')}
function openRecoveryEmailModal(){actions.push('recovery')}
function linkGoogleIdentity(){actions.push('google')}
function linkLineIdentity(){actions.push('line')}
function deleteAllDataEverywhere(){actions.push('delete')}
function logoutTeacher(){actions.push('logout')}
`;
(async()=>{
 const browser=await firefox.launch({headless:true});
 try {
  for(const width of [1366,820,390,320]){
   const context=await browser.newContext({viewport:{width,height:width>800?900:844}});
   const page=await context.newPage(), errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const fixture='<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><body>'+sidebar+'<div class="main-content"><div class="app-content">'+settings+'</div></div><nav id="mobile-bottom-nav" class="mobile-bottom-nav"></nav></body></html>';
   await context.route('http://profile.test/**',route=>{
    if(route.request().url().includes('logo.png')) return route.fulfill({contentType:'image/png',body:fs.readFileSync(path.join(__dirname,'../logo.png'))});
    return route.fulfill({contentType:'text/html; charset=utf-8',body:fixture});
   });
   await page.goto('http://profile.test/');
   await page.addScriptTag({content:fixtureScript+'\n'+navigation+'\n'+extras});
   await page.evaluate(()=>{
    document.getElementById('web-screen-settings').style.display='block';
    document.getElementById('web-settings-profile-name').textContent='ครูพิมพ์ใจ';
    document.getElementById('web-settings-profile-email').textContent='teacher@example.com';
    document.getElementById('settings-name-input').value='ครูพิมพ์ใจ';
   });
   await page.waitForTimeout(80);
   assert.equal(await page.locator('.settings-avatar-initial').innerText(),'พ');
   assert(await page.locator('#settings-profile-img').isHidden());
   assert.equal(await page.locator('.settings-mobile-brand').isVisible(),width<=768);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   if(process.env.PROFILE_SCREENSHOTS && [1366,390].includes(width)){
    fs.mkdirSync(process.env.PROFILE_SCREENSHOTS,{recursive:true});
    await page.screenshot({path:path.join(process.env.PROFILE_SCREENSHOTS,'profile'+width+'.png'),fullPage:true,style:'.mobile-bottom-nav { position: static !important; }'});
   }
   await page.locator('#settings-name-input').fill('ครูชื่อยาวมากสำหรับทดสอบการแสดงผลบนหน้าจอขนาดเล็ก'.repeat(2).slice(0,60));
   await page.locator('#settings-name-save').click();
   await page.waitForTimeout(50);
   assert((await page.locator('#web-settings-profile-name').innerText()).includes('ชื่อยาว'));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   await page.locator('.settings-avatar-wrap').focus();
   await page.keyboard.press('Enter');
   await page.locator('#profile-upload').setInputFiles({name:'photo.png',mimeType:'image/png',buffer:fs.readFileSync(path.join(__dirname,'../logo.png'))});
   await page.evaluate(()=>document.getElementById('settings-profile-img').src='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aS8AAAAASUVORK5CYII=');
   await page.waitForTimeout(50);
   assert(await page.locator('#settings-profile-img').isVisible());
   await page.locator('label[for="settings-eye-care-toggle"]').click();
   assert(await page.evaluate(()=>document.documentElement.classList.contains('eye-care-mode')));
   await page.locator('label[for="settings-dark-mode-toggle"]').click();
   assert(await page.evaluate(()=>document.documentElement.classList.contains('dark-mode')));
   if (process.env.PROFILE_SCREENSHOTS && width === 390) {
    await page.waitForTimeout(400);
    await page.screenshot({path:path.join(process.env.PROFILE_SCREENSHOTS,'profile-dark390.png')});
   }
   await page.locator('label[for="settings-dark-mode-toggle"]').click();
   await page.locator('label[for="settings-eye-care-toggle"]').click();
   await page.evaluate(()=>{
    document.getElementById('web-settings-profile-email').textContent='เข้าสู่ระบบด้วย LINE';
    document.getElementById('btn-link-line').style.display='none';
    document.getElementById('settings-line-link-status').textContent='เชื่อม LINE แล้ว ข้อมูลห้องเรียนยังอยู่ในบัญชีเดิม';
   });
   assert(await page.locator('#settings-line-link-status').isVisible());
   assert.equal(await page.locator('#web-settings-profile-email').innerText(),'เข้าสู่ระบบด้วย LINE');
   await page.locator('#btn-link-line').evaluate(e=>e.style.display='flex');
   for(const selector of ['#btn-link-google','#btn-link-line','.settings-row-danger','.settings-row-logout']) await page.locator(selector).click();
   await page.locator('#btn-add-recovery-email').evaluate(e=>e.style.display='flex');
   await page.locator('#btn-add-recovery-email').click();
   const actions=await page.evaluate(()=>window.actions);
   for(const action of ['save','upload','warm','dark','google','line','delete','logout','recovery']) assert(actions.includes(action),action);
   assert.deepEqual(errors,[]);
   await context.close();
   console.log('Firefox profile',width,'passed');
  }
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
