// Exercise the signed-in markup with synthetic data only, in Firefox and WebKit.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname, '..');
const home = process.env.PLAYWRIGHT_HOME || '/Users/supakit/CODEX/ClassKru/outputs/CK-20261215-002/firefox-test';
const icons = process.env.PHASE3_ICON_DIR || '/Users/supakit/CODEX/ClassKru/outputs/Design23';
process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(home, 'browsers');
const engines = require(path.join(home, 'node_modules/playwright'));
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const html = read('index.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
  .replace(/<link\b[^>]*href="https?:[^>]*>/gi,'')
  .replace('</head>', '<link rel="stylesheet" href="/fixture-icons.css"></head>');
const mime = {'.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server = http.createServer((req,res) => {
  const name = decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/+/, '');
  if (!name) { res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}); return res.end(html); }
  if (name === 'fixture-icons.css') {
    res.writeHead(200,{'Content-Type':'text/css'});
    return res.end(fs.readFileSync(path.join(icons,'icons.css'),'utf8').replace(/^[^}]*}/,'@font-face{font-family:hgi-stroke-rounded;src:url(/fixture-icons.woff2)}'));
  }
  const file = name === 'fixture-icons.woff2' ? path.join(icons,'hgi-stroke-rounded.woff2') : path.resolve(root,name);
  if ((name !== 'fixture-icons.woff2' && !file.startsWith(root+path.sep)) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); return res.end();
  }
  res.writeHead(200,{'Content-Type':mime[path.extname(file)] || 'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
});
function setup() {
  document.documentElement.classList.add('icons-ready');
  document.getElementById('login-overlay').style.display='none';
  document.getElementById('main-app').style.display='flex';
  const appState = {activeWebScreen:'dashboard', classes:[
    {id:'c1',subject:'คณิตศาสตร์',className:'ม.2/3',gradeLevel:'m2',academicYear:2569,
      students:[{id:'s1',no:1,studentCode:'12345',name:'สมชาย เรียนดี'}],
      attendance:{},scores:{items:[{id:'i1',name:'ใบงานที่ 1',bucket:'before',max:10}],marks:{}}},
    {id:'c2',subject:'ภาษาไทย',className:'ป.3/1',gradeLevel:'p3',academicYear:2569,
      students:[{id:'s2',no:2,name:'มานี ใจดี'}],attendance:{},scores:{items:[],marks:{}}}
  ], timetable:[{dow:1,period:1,classId:'c1'},{dow:2,period:2,classId:'c2'}]};
  const DAY_NAMES=['วันอาทิตย์','วันจันทร์','วันอังคาร','วันพุธ','วันพฤหัสบดี','วันศุกร์','วันเสาร์'];
  const MONTH_NAMES=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  let currentClassId=null, homeSelectedDate=null, currentWebReportTab='today', repSelectedDate=null;
  let swipeClassId=null, swipeResults={};
  const actions=[];
  function getNowDate(){return new Date(2026,11,21,9,0);}
  function getTodayString(d=getNowDate()){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
  function getPeriodSlots(){return [{period:1,s:'08:30',e:'09:20'},{period:2,s:'09:30',e:'10:20'}];}
  function timetableEntryMatches(t,d,p){return t.dow===d && t.period===p;}
  function getTimetableEntriesForDay(d){return appState.timetable.filter(t=>t.dow===d);}
  function calculateAttendancePercentage(){return 0;}
  function notifyTourAction(){}
  function navigateToWebScreen(id, classId) {
    actions.push('navigate:'+id);
    appState.activeWebScreen=id;
    document.querySelector('.app-content').scrollTop=0; window.scrollTo(0,0);
    document.querySelectorAll('[id^="web-screen-"]').forEach(el=>el.style.display=el.id==='web-screen-'+id?'block':'none');
    updateNavigationState(id);
    if(id==='dashboard') renderWebDashboard();
    if(id==='classrooms') renderWebClassrooms();
    if(id==='timetable') renderWebTimetable();
    if(id==='tools') renderTeachingToolsPage();
    if(id==='curriculum') renderMainCurriculumCatalog();
    if(id==='students' && classId) {
      document.getElementById('web-student-class-filter').value=classId;
      window.__forceStudentClassId=classId; renderWebStudents();
    }
    if(id==='scores' && classId) viewClassScores(classId);
    if(id==='reports' && classId) {
      currentClassId=classId;
      document.getElementById('web-reports-selection-view').style.display='none';
      document.getElementById('web-reports-detail-view').style.display='block';
      document.getElementById('reports-classtab-holder').innerHTML=renderClassTabBar(classId,'reports');
      switchWebReportTab('today');
    }
  }
  function openClassModal(){actions.push('class');document.getElementById('modal-class').classList.add('show');}
  function openPeriodSettings(){actions.push('period');document.getElementById('modal-period-settings').classList.add('show');}
  function openPeriodModal(){actions.push('period-slot');document.getElementById('modal-period').classList.add('show');}
  function openSwipeAttendance(id){
    actions.push('checkin:'+id);
    document.getElementById('swipe-class-title').textContent=appState.classes.find(c=>c.id===id)?.subject || 'วิชา';
    document.getElementById('checkin-classtab-holder').innerHTML=renderClassTabBar(id,'checkin');
    document.getElementById('swipe-overlay').classList.add('show');
  }
  function closeSwipeAttendance(){document.getElementById('swipe-overlay').classList.remove('show');navigateToWebScreen('classrooms');}
  window.fixture={actions};
}
const setupSource = setup.toString().slice(setup.toString().indexOf('{')+1,setup.toString().lastIndexOf('}'));
const shell=read('js/shell.js');
const nav=shell.slice(shell.indexOf('const APP_NAVIGATION ='),shell.indexOf('const EYE_CARE_STORAGE_KEY'));
const scripts=['js/dashboard.js','js/classrooms.js','js/timetable.js','js/students.js','js/scores.js',
  'js/reports.js','js/tools.js','js/curriculum-science-2560.js','js/curriculum-math-2560.js','js/curriculum-catalog.js','js/games.js'];
async function settle(page) {
  await page.evaluate(async()=>{await document.fonts.ready; await Promise.all(document.getAnimations()
    .filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});
}
async function dimensions(page,selector,min) {
  const data=await page.locator(selector).evaluateAll(els=>els.filter(el=>el.getClientRects().length && getComputedStyle(el).visibility!=='hidden')
    .map(el=>({height:el.getBoundingClientRect().height, font:getComputedStyle(el).fontSize, text:el.textContent.trim().slice(0,25)})));
  assert(data.length, 'visible '+selector);
  for(const item of data) assert(item.height>=min-1, selector+' '+JSON.stringify(item));
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    for(const engine of (process.env.PHASE4_ENGINE ? [process.env.PHASE4_ENGINE] : ['firefox','webkit'])) {
      const browser=await engines[engine].launch({headless:true});
      try {
        for(const width of (process.env.PHASE4_WIDTH ? [Number(process.env.PHASE4_WIDTH)] : [1440,820,390,320])) {
          const page=await browser.newPage({viewport:{width,height:900}});
          const errors=[];page.on('pageerror',e=>errors.push(e.message));
          await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
          await page.goto('http://127.0.0.1:'+server.address().port+'/');
          await page.addScriptTag({content:setupSource});
          await page.addScriptTag({content:nav});
          for(const file of scripts) await page.addScriptTag({content:read(file)});
          await page.evaluate(()=>{renderAppNavigation();initGamesFilters();});
          for(const theme of ['light','dark-mode','eye-care-mode']) {
            await page.evaluate(t=>{document.documentElement.classList.remove('dark-mode','eye-care-mode');if(t!=='light')document.documentElement.classList.add(t);},theme);
            for(const id of ['dashboard','classrooms','timetable','library','tools','games','curriculum','help','subscription','settings']) {
              await page.evaluate(id=>navigateToWebScreen(id),id);
              await settle(page);
              const size=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));
              assert.equal(size.scroll,size.client,engine+' '+width+' '+theme+' '+id+' overflow');
              if(theme==='light' && [1440,390].includes(width) && ['dashboard','classrooms','timetable'].includes(id) && process.env.PHASE4_SCREENSHOTS) {
                fs.mkdirSync(process.env.PHASE4_SCREENSHOTS,{recursive:true});
                await page.screenshot({path:path.join(process.env.PHASE4_SCREENSHOTS,engine+'-'+id+'-'+width+'.png')});
              }
              if(id==='classrooms') {
                await dimensions(page,'#btn-add-class-header',44);
                await dimensions(page,'.ck-class-actions button',36);
                await dimensions(page,'.ck-classroom-filter-field select',44);
                const controls=await page.locator('.ck-class-actions button').evaluateAll(els=>els.map(el=>({width:el.clientWidth,scroll:el.scrollWidth})));
                assert(controls.every(c=>c.scroll<=c.width+1),'card actions fit '+width);
                const hit=await page.locator('#btn-add-class-header').evaluate(el=>{
                  const r=el.getBoundingClientRect();
                  return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
                });
                assert(hit,engine+' '+width+' add classroom must not be covered');
                const icon=await page.locator('#btn-add-class-header i').evaluate(el=>({
                  visibility:getComputedStyle(el).visibility, glyph:getComputedStyle(el,'::before').content,
                  family:getComputedStyle(el).fontFamily
                }));
                assert(icon.visibility==='visible' && !['none','normal','""'].includes(icon.glyph) && /hgi-stroke-rounded/.test(icon.family),'visible add icon');
                if(width<=768) {
                  const size=await page.locator('#btn-add-class-header').evaluate(el=>[el.offsetWidth,el.offsetHeight,getComputedStyle(el).fontSize]);
                  assert.deepEqual(size,[44,44,'0px'],'compact add icon button');
                }
              }
              if(id==='dashboard') {
                await dimensions(page,'.next-action-btn',44);
                const type=await page.locator('.next-action-btn').evaluate(el=>[getComputedStyle(el).fontSize,getComputedStyle(el).fontWeight,getComputedStyle(el).fontFamily]);
                assert.equal(type[0],'14px'); assert.equal(type[1],'600'); assert.match(type[2],/PhaseDM/);
                if(width<=768) {
                  const gap=await page.locator('.home-next-card[style*="--tile"]').evaluate(card=>{
                    const box=card.getBoundingClientRect(), tag=card.querySelector('.next-tag').getBoundingClientRect();
                    const art=getComputedStyle(card,'::after');
                    return box.right-parseFloat(art.right)-parseFloat(art.width)-tag.right;
                  });
                  assert(gap>=4,'dashboard tag must clear artwork '+width+' '+gap);
                }
              }
              if(id==='timetable') {
                await dimensions(page,width<=768?'.m-tt-add-btn':'.timetable-manage-btn',44);
                if(width<=768) assert.deepEqual(await page.locator('.m-tt-add-btn span').evaluate(el=>[getComputedStyle(el).fontSize,getComputedStyle(el).fontWeight]),['14px','600']);
              }
              if(id==='tools') await dimensions(page,'.teaching-tools-context select',44);
              if(id==='games') await dimensions(page,'.games-filter-chip',40);
            }
            for(const [id,field] of [['modal-score-item','input-score-date'],['modal-student','input-student-code'],['modal-student-detail','student-detail-code']]) {
              await page.evaluate(id=>document.getElementById(id).classList.add('show'),id);
              await settle(page);
              const bounds=await page.locator('#'+field).evaluate(el=>{
                const a=el.getBoundingClientRect(),b=el.parentElement.getBoundingClientRect(),c=el.closest('.bottom-sheet').getBoundingClientRect();
                return {left:a.left,right:a.right,parentLeft:b.left,parentRight:b.right,sheetRight:c.right};
              });
              assert(bounds.left>=bounds.parentLeft-1 && bounds.right<=bounds.parentRight+1 && bounds.right<=bounds.sheetRight+1,
                engine+' '+width+' '+theme+' '+field+' '+JSON.stringify(bounds));
              await dimensions(page,'#'+field,44);
              await page.evaluate(id=>document.getElementById(id).classList.remove('show'),id);
            }
          }
          await page.evaluate(()=>{document.documentElement.classList.remove('dark-mode','eye-care-mode');navigateToWebScreen('classrooms');});
          await page.locator('#btn-add-class-header').click();
          assert(await page.locator('#modal-class').isVisible());
          await page.evaluate(()=>document.getElementById('modal-class').classList.remove('show'));
          await page.evaluate(()=>navigateToWebScreen('timetable'));
          await page.locator(width<=768?'.m-tt-settings-btn':'.timetable-manage-btn').click();
          assert(await page.locator('#modal-period-settings').isVisible());
          await page.evaluate(()=>{document.getElementById('modal-period-settings').classList.remove('show');navigateToWebScreen('scores','c1');});
          await settle(page);
          await dimensions(page,'#web-scores-detail-view .ck-classtab',40);
          await page.locator('#scores-classtab-holder .ck-classtab').filter({hasText:'รายชื่อนักเรียน'}).click();
          assert(await page.locator('#web-screen-students').isVisible());
          await page.locator('#students-classtab-holder .ck-classtab').filter({hasText:'การเข้าเรียน'}).click();
          assert(await page.locator('#web-screen-reports').isVisible());
          for(const tab of ['today','term','overall']) {
            await page.locator('.report-tab-item[data-tab="'+tab+'"]').click();
            assert(await page.locator('#web-rep-content-'+tab).isVisible());
          }
          await page.evaluate(()=>navigateToWebScreen('dashboard'));
          await page.locator('.next-action-btn').click();
          assert(await page.locator('#swipe-overlay').isVisible());
          await dimensions(page,'#swipe-date-btn',40);
          if(width>768) await page.locator('#checkin-classtab-holder .ck-classtab').filter({hasText:'คะแนน'}).click();
          else {
            assert(!(await page.locator('#checkin-classtab-holder .ck-classtab').first().isVisible()));
            await page.locator('#swipe-overlay .btn-back').click();
            await page.locator('.ck-class-actions button').first().click();
          }
          assert(await page.locator('#web-screen-scores').isVisible());
          await page.evaluate(()=>document.getElementById('modal-qr-score').classList.add('show'));
          await settle(page);
          assert(await page.locator('#qr-score-start-btn').isDisabled());
          await dimensions(page,'#qr-score-start-btn',44);
          await page.evaluate(()=>document.getElementById('modal-qr-score').classList.remove('show'));
          assert.deepEqual(errors,[],engine+' '+width+' page errors');
          await page.close();
          console.log(engine,width,'Phase 4 passed');
        }
      } finally {await browser.close();}
    }
  } finally {server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
