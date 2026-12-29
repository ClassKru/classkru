// Compare the four real classroom shells using synthetic state only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { firefox, webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const origin = 'http://classroom.test';
const icons = process.env.CLASSROOM_ICON_DIR;
const baseline = process.env.CLASS_TABS_BASELINE === '1';
const html = read('index.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
  .replace(/<link\b[^>]*href="https?:[^>]*>/gi,'')
  .replace('</head>',(icons ? '<link rel="stylesheet" href="/fixture-icons.css">' : '')+'</head>');
const rooms = read('js/classrooms.js');
const tabCode = rooms.slice(rooms.indexOf('function renderClassTabBar('),rooms.indexOf('function openClassSwitcher('));
const mime = {'.css':'text/css','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'};
const out = process.env.CLASS_TABS_OUTPUT;
async function setup(browser,width) {
  const page = await browser.newPage({viewport:{width,height:900}});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin) return route.abort();
    const rel=decodeURIComponent(url.pathname.slice(1));
    if(!rel) return route.fulfill({contentType:'text/html',body:html});
    if(rel==='fixture-icons.css' && icons) return route.fulfill({contentType:'text/css',
      body:fs.readFileSync(path.join(icons,'icons.css'),'utf8').replace(/^[^}]*}/,'@font-face{font-family:hgi-stroke-rounded;src:url(/fixture-icons.woff2)}')});
    if(rel==='fixture-icons.woff2' && icons) return route.fulfill({path:path.join(icons,'hgi-stroke-rounded.woff2'),contentType:'font/woff2'});
    const file=path.resolve(root,rel);
    if(!file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
    return route.fulfill({path:file,contentType:mime[path.extname(file)] || 'application/octet-stream'});
  });
  await page.goto(origin+'/');
  await page.evaluate(()=>{
    document.documentElement.classList.add('icons-ready');
    document.getElementById('login-overlay').style.display='none';
    document.getElementById('main-app').style.display='flex';
    window.appState={classes:[{id:'c1'},{id:'c2'}]};
    window.switchClassTab=(tab)=>{window.requestedTab=tab};
  });
  await page.addScriptTag({content:tabCode});
  return page;
}
async function show(page,tab) {
  await page.evaluate(tab=>{
    document.querySelectorAll('[id^="web-screen-"]').forEach(el=>el.style.display='none');
    document.getElementById('swipe-overlay').classList.toggle('show',tab==='checkin');
    document.getElementById('web-reports-selection-view').style.display='none';
    document.getElementById('web-scores-selection-view').style.display='none';
    if(tab==='checkin') {
      document.getElementById('checkin-classtab-holder').innerHTML=renderClassTabBar('c1',tab);
      document.getElementById('swipe-class-title').innerHTML=
        '<span style="width:12px;height:12px;border-radius:50%;background:#327b70;flex-shrink:0"></span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0">คณิตศาสตร์ (ม.2/3)</span>';
    } else {
      document.getElementById('web-screen-'+tab).style.display='block';
      if(tab!=='students') document.getElementById('web-'+tab+'-detail-view').style.display='block';
      document.getElementById(tab+'-classtab-holder').innerHTML=renderClassTabBar('c1',tab);
      const title={students:'web-students-detail-title',scores:'web-scores-detail-title',reports:'web-rep-detail-class-title'}[tab];
      document.getElementById(title).innerHTML=
        '<span style="width:12px;height:12px;border-radius:50%;background:#327b70;flex-shrink:0"></span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0">คณิตศาสตร์ (ม.2/3)</span>';
    }
  },tab);
  await page.evaluate(async()=>{
    await document.fonts.ready;
    await new Promise(resolve=>setTimeout(resolve,550));
  });
}
async function measure(page,tab) {
  return page.evaluate(tab=>{
    const header=document.querySelector({checkin:'#swipe-overlay .swipe-class-card',
      students:'#web-screen-students .rep-detail-header-card',scores:'#web-scores-detail-view .rep-detail-header-card',
      reports:'#web-reports-detail-view .rep-detail-header-card'}[tab]);
    const bar=document.querySelector('#'+(tab==='checkin'?'checkin':tab)+'-classtab-holder .ck-classtab-bar');
    const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
    return {header:rect(header),bar:rect(bar),buttons:[...bar.querySelectorAll('.ck-classtab')].map(rect),
      bg:getComputedStyle(header).backgroundColor,visible:!!bar.getClientRects().length,
      viewport:[innerWidth,document.documentElement.clientWidth,document.documentElement.scrollWidth],
      buttonFit:[...bar.querySelectorAll('.ck-classtab')].map(el=>({
        scroll:el.scrollWidth,client:el.clientWidth,scrollH:el.scrollHeight,clientH:el.clientHeight
      })),
      summary:tab==='checkin' ? rect(document.querySelector('#swipe-overlay .swipe-compact-header')) : null};
  },tab);
}
(async()=>{
  for(const [engine,type] of [['firefox',firefox],['webkit',webkit]].filter(([name])=>!process.env.CLASS_TABS_ENGINE || name===process.env.CLASS_TABS_ENGINE)) {
    const browser=await type.launch({headless:true});
    try {
      for(const width of (process.env.CLASS_TABS_WIDTH ? [Number(process.env.CLASS_TABS_WIDTH)] : [1470,1024,820,768,390,375,320])) {
        const page=await setup(browser,width), metrics={};

        for(const tab of ['checkin','scores','students','reports']) {
          await show(page,tab); metrics[tab]=await measure(page,tab);
          if (!baseline) {
            await page.locator('#'+tab+'-classtab-holder .ck-classtab').first().click();
            assert.equal(await page.evaluate(()=>window.requestedTab),'checkin','tab action');
          }
          if(out && [1470,390].includes(width)) {
            fs.mkdirSync(out,{recursive:true});
            await page.screenshot({path:path.join(out,engine+'-'+width+'-'+tab+(baseline?'-before':'-after')+'.png')});
          }
        }
        console.log(engine,width,JSON.stringify(metrics));
        if(!baseline) {
          const ref=metrics.checkin;
          for(const [tab,m] of Object.entries(metrics)) {
            assert.ok(m.visible,engine+' '+width+' '+tab+' visible tabs');
            for(const key of ['x','y','w','h']) assert.ok(Math.abs(m.header[key]-ref.header[key])<=1,
              engine+' '+width+' '+tab+' header '+key);
            for(const key of ['x','y','w','h']) assert.ok(Math.abs(m.bar[key]-ref.bar[key])<=1,
              engine+' '+width+' '+tab+' bar '+key);
            assert.equal(m.bg,ref.bg,tab+' header background');
            for(const button of m.buttons) assert.ok(button.h>=36,tab+' button height');
            for (let i=0;i<m.buttons.length;i++) {
              const a=m.buttons[i], b=ref.buttons[i], fit=m.buttonFit[i];
              assert.ok(Math.abs(a.x-b.x)<=1 && Math.abs(a.w-b.w)<=1,
                engine+' '+width+' '+tab+' track '+i);
              assert.ok(fit.scroll<=fit.client+1 && fit.scrollH<=fit.clientH+1,
                engine+' '+width+' '+tab+' clipped '+i+' '+JSON.stringify(fit));
            }
            assert.equal(m.viewport[1],m.viewport[2],tab+' page overflow');
          }
          if(width>768) {
            assert.ok(Math.abs(ref.summary.x-ref.header.x)<=1 &&
              Math.abs(ref.summary.w-ref.header.w)<=1,'checkin summary alignment');
          }
        }
        await page.close();
      }
    } finally {await browser.close()}
  }
})().catch(error=>{console.error(error);process.exitCode=1});
