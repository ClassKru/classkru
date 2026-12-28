// Synthetic teacher UI checks. No live accounts, RPCs or QR services are contacted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { firefox, webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const iconDir = process.env.TEACHER_ICON_DIR;
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const origin = 'http://teacher.test';
const mime = {'.css':'text/css', '.woff2':'font/woff2', '.html':'text/html', '.js':'text/javascript'};
let qrPng;
async function fixture(browser, width, query = '') {
  const page = await browser.newPage({viewport:{width,height:900}});
  await page.addInitScript(() => {
    localStorage.setItem('classkru_mobile_v4', JSON.stringify({classes:[
      {id:'room1',subject:'คณิตศาสตร์',className:'ม.2/3',students:[
        {id:'s1',no:1,nickname:'บีม'}, {id:'s2',no:2,nickname:'มิน'}],attendance:{}}
    ]}));
    window.open = () => null;
    window.supabase = {createClient:()=>({
      auth:{getUser:async()=>({data:{user:{email:'teacher@example.invalid'}}})},
      rpc:async name => {
        const data = name === 'join_activity_teacher_snapshot' ? {
          code:'CK-TEST23', phase:'waiting', room_label:'คณิตศาสตร์ (ม.2/3)',
          participants:[{id:'p1',student_no:'1',nickname:'บีม'},{id:'p2',student_no:'2',nickname:'มิน'}],
          answers:[{participant_id:'p1',answer:'พร้อมมาก'}]
        } : name === 'join_activity_get_session' ? {code:'CK-TEST23',roomLabel:'ห้องทดลอง',phase:'waiting'} : {};
        return {data,error:null};
      }
    })};
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'api.qrserver.com') return route.fulfill({contentType:'image/png',body:qrPng});
    if (url.hostname === 'cdn.hugeicons.com' && iconDir) {
      const css = fs.readFileSync(path.join(iconDir,'icons.css'),'utf8')
        .replace(/^[^}]*}/, '@font-face{font-family:hgi-stroke-rounded;src:url(http://teacher.test/fixture-icons.woff2)}');
      return route.fulfill({contentType:'text/css',body:css});
    }
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/fixture-icons.woff2' && iconDir)
      return route.fulfill({path:path.join(iconDir,'hgi-stroke-rounded.woff2'),contentType:'font/woff2'});
    const rel = url.pathname.slice(1);
    if (!/^(activity-checkin\.html|css\/[\w.-]+\.css|assets\/landing-v2\/[\w.-]+\.woff2|js\/vendor\/qrcode\.min\.js)$/.test(rel))
      return route.abort();
    return route.fulfill({path:path.join(root,rel),contentType:mime[path.extname(rel)]});
  });
  await page.goto(origin + '/activity-checkin.html' + query);
  return page;
}
async function main() {
  for (const [name, engine] of [['firefox',firefox],['webkit',webkit]]) {
    const browser = await engine.launch({headless:true});
    try {
      for (const width of [1440,820,390,320]) {
        const page = await fixture(browser,width);
        const errors = [];
        page.on('pageerror',error=>errors.push(error.message));
        if (!qrPng) {
          await page.addScriptTag({path:path.join(root,'js/vendor/qrcode.min.js')});
          const data = await page.evaluate(()=>{
            const host=document.createElement('div');
            new QRCode(host,{text:'http://teacher.test/activity-checkin.html?code=CK-TEST23',width:256,height:256});
            return host.querySelector('canvas').toDataURL('image/png').split(',')[1];
          });
          qrPng=Buffer.from(data,'base64');
        }
        await page.evaluate(()=>document.fonts.ready);
        assert.ok(await page.locator('#teacher-view').isVisible());
        assert.ok(await page.locator('#qr-placeholder').isVisible());
        for (const select of await page.locator('#teacher-view select').all()) {
          assert.ok(await select.evaluate(el=>el.getBoundingClientRect().height>=44), 'select touch height');
        }
        assert.ok(await page.locator('#qr').isHidden());
        const size=await page.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.clientWidth]);
        assert.equal(size[0],size[1],name+' '+width+' overflow');
        assert.equal(await page.locator('#create-btn').evaluate(el=>Math.round(el.getBoundingClientRect().width)),
          await page.locator('.teacher-setup .actions').evaluate(el=>Math.round(el.getBoundingClientRect().width)));
        const shot=async state=>{
          if (!process.env.TEACHER_SCREENSHOTS) return;
          fs.mkdirSync(process.env.TEACHER_SCREENSHOTS,{recursive:true});
          await page.screenshot({path:path.join(process.env.TEACHER_SCREENSHOTS,name+'-'+width+'-'+state+'.png'),fullPage:true});
        };
        if ([1440,390,320].includes(width)) await shot('idle');
        await page.locator('#answer-type').selectOption('scale');
        assert.ok(await page.locator('#options').isHidden());
        await page.locator('#answer-type').selectOption('choice');
        assert.equal(await page.locator('#options .option').count(),3);
        await page.locator('#create-btn').click();
        await page.locator('#qr').waitFor({state:'visible'});
        await page.waitForFunction(()=>document.getElementById('qr').naturalWidth>0);
        try {
          await page.waitForFunction(()=>document.getElementById('joined').textContent==='2', null, {timeout:5000});
        } catch (error) {
          console.error('Snapshot state', await page.locator('#teacher-status').textContent(),
            await page.locator('#joined').textContent(), errors);
          throw error;
        }
        assert.ok(await page.locator('#qr-placeholder').isHidden());
        assert.ok(await page.locator('#join-link').isVisible());
        assert.equal(await page.locator('#list .row').count(),2);
        await page.waitForFunction(()=>document.getElementById('activity-status-joined').textContent==='2 คน');
        const quiet=await page.locator('.qr-box').evaluate(el=>({padding:parseInt(getComputedStyle(el).paddingLeft),background:getComputedStyle(el).backgroundColor}));
        assert.ok(quiet.padding>=24 && quiet.background==='rgb(255, 255, 255)');
        if ([1440,390,320].includes(width)) await shot('live');
        await page.locator('#start-btn').click();
        assert.ok(await page.locator('#start-btn').isHidden());
        await page.locator('#close-btn').click();
        assert.ok(await page.locator('#close-btn').isDisabled());
        assert.deepEqual(errors,[]);
        await page.close();
      }
      for (const query of ['?code=CK-TEST23','?view=present&code=CK-TEST23']) {
        const page=await fixture(browser,390,query);
        assert.ok(await page.locator('#teacher-view').isHidden());
        assert.ok(await page.locator(query.includes('present')?'#presentation-view':'#student-view').isVisible());
        await page.close();
      }
      console.log(name,'teacher idle/live, responsive and other views passed');
    } finally { await browser.close(); }
  }
}
main().catch(error=>{console.error(error);process.exitCode=1});
