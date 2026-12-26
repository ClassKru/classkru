// Isolated Firefox fixture using the production Tour, menu and Smart Import code.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {firefox}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const read=p=>fs.readFileSync(p,'utf8');
const extras=read('js/extras.js'), reports=read('js/reports.js'), students=read('js/students.js');
const tour=extras.slice(extras.indexOf('const Tour = {'),extras.indexOf('// เปิดหน้าเช็คชื่อของห้อง'));
const helper=extras.slice(extras.indexOf('let studentGuideOpenedImport'),extras.indexOf('const GUIDE_STEPS'));
const steps=extras.slice(extras.indexOf("  'add-student': ["),extras.indexOf('  checkin: ['));
const menu=students.slice(students.indexOf('function toggleStudentsActionMenu'),students.indexOf('// Local working prototype'));
const smart=reports.slice(reports.indexOf('let smartRosterSession'));
const importModal=reports.slice(reports.indexOf('let directImportTargetClassId'),reports.indexOf('function handleDragOver'));
async function main(){
 const browser=await firefox.launch({headless:true});
 try{
  for(const width of [1440,390,320]){
   const page=await browser.newPage({viewport:{width,height:900}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.setContent(`<style>
    body{font:16px sans-serif;--primary:#1d9e75;--bg-card:white;--text-main:#123;--text-muted:#567}
    main{padding:100px 24px} button{padding:12px;margin:4px} .modal-overlay{display:none;position:fixed;inset:0;background:#ddd;z-index:9000;align-items:center;justify-content:center}
    .modal-overlay.show{display:flex}.bottom-sheet{background:white;width:min(600px,95%);padding:16px;max-height:85vh;overflow:auto}
    .ck-class-menu{position:absolute;z-index:9500;background:white;display:grid}
    @media(max-width:768px){.desktop-only-flex,#btn-students-import-excel,#btn-students-join-activity,#btn-add-student-roster{display:none} }
    @media(min-width:769px){#btn-students-actions-mobile{display:none}}
   </style><main>
   <button id="btn-add-student-roster" onclick="window.unwanted++">เพิ่มนักเรียน</button>
   <button id="btn-students-import-excel" onclick="triggerDirectClassExcelImport(currentClassId)">นำเข้ารายชื่อ</button>
   <button id="btn-students-join-activity" onclick="window.unwanted++">เพิ่มนักเรียนด้วย QR</button>
   <button id="btn-students-actions-mobile" onclick="toggleStudentsActionMenu(event)">จัดการ</button>
   </main><div id="modal-direct-excel" class="modal-overlay"><div class="bottom-sheet"></div></div>`);
   await page.addStyleTag({content:read('css/01-base-layout.css')});
   await page.addStyleTag({content:read('css/04-modal-misc.css')});
   await page.addScriptTag({content:read('js/student-import.js')});
   await page.addScriptTag({content:`
    var currentClassId='room';var appState={classes:[{id:'room',subject:'คณิตศาสตร์',className:'ป.5/1',students:[]}]};
    var unwanted=0;const $=s=>document.querySelector(s);
    function isMobileView(){return matchMedia('(max-width:768px)').matches}
    function closeClassMenu(){document.getElementById('ck-class-menu')?.remove();document.removeEventListener('click',closeClassMenuOnOutside)}
    function closeClassMenuOnOutside(e){let m=document.getElementById('ck-class-menu');if(m&&!m.contains(e.target))closeClassMenu()}
    function notifyTourAction(){} function escapeReportHtml(s){return String(s)}
    function showToast(){} function navigateToWebScreen(){} function openStudentModal(){window.unwanted++}
    function saveState(){window.saved=(window.saved||0)+1} function renderWebClassrooms(){} function refreshSwipeIfOpen(){}
    function openClassJoinActivity(){window.unwanted++} function openStudentQrCardsFromRoster(){} function deleteAllStudentsInClass(){}
    function clearDirectStudentImportDraft(){}
    ${tour}
    ${helper}
    const GUIDE_STEPS={${steps}};
    ${menu}
    ${importModal}
    ${smart}
    function begin(){Tour.start(GUIDE_STEPS['add-student'],{guideKey:'add-student'})}
   `});
   await page.evaluate(()=>begin());
   const bubble=page.locator('#tour-bubble');
   const next=()=>bubble.getByRole('button',{name:'ถัดไป'}).click();
   const ring=page.locator('#tour-ring');
   const shot=async n=>{
     if (process.env.TOUR_SCREENSHOT_DIR && [1440,390].includes(width)) {
       await page.waitForTimeout(150);
       await page.screenshot({path:process.env.TOUR_SCREENSHOT_DIR+'/step'+n+'-'+width+'.png'});
     }
   };
   await ring.waitFor({state:'visible'});
   await bubble.getByText('นำเข้ารายชื่อทั้งห้อง',{exact:true}).waitFor();
   assert(await ring.isVisible());
   if(width<=768) assert(await page.locator('#ck-class-menu .student-menu-import-excel').isVisible());
   await shot(1);
   await page.locator(width<=768?'#ck-class-menu .student-menu-import-excel':'#btn-students-import-excel').click();
   await page.locator('#smart-drop').waitFor({state:'visible'});
   await bubble.getByText('เลือกไฟล์รายชื่อ',{exact:true}).waitFor();
   await shot(2);
   await page.locator('#smart-paste-tab').click();
   await page.locator('#smart-text').fill('1\tมาลี ใจดี');
   await bubble.getByText('คัดลอกแล้ววาง',{exact:true}).waitFor();
   await shot(3);
   await page.locator('#smart-paste-tab').waitFor({state:'visible'});
   assert.equal(await page.locator('#smart-text').inputValue(),'1\tมาลี ใจดี');
   await bubble.getByRole('button',{name:'ย้อนกลับ'}).click();
   await page.locator('#smart-drop').waitFor({state:'visible'});
   await bubble.getByText('เลือกไฟล์รายชื่อ',{exact:true}).waitFor();
   await next(); await bubble.getByText('คัดลอกแล้ววาง',{exact:true}).waitFor();
   await next(); await bubble.getByText('เพิ่มนักเรียนด้วย QR',{exact:true}).waitFor(); await shot(4); await next();
   await bubble.getByText('เพิ่มนักเรียนทีละคน',{exact:true}).waitFor();
   await page.waitForTimeout(400);
   assert.equal(await page.evaluate(()=>unwanted),0);
   await shot(5);
   await bubble.getByRole('button',{name:'เสร็จสิ้น'}).click();
   assert.equal(await page.locator('#tour-root').count(),0);
   await page.evaluate(()=>openSmartRosterImport('room'));
   assert.equal(await page.locator('#smart-text').inputValue(),'1\tมาลี ใจดี');
   await page.evaluate(()=>{document.getElementById('modal-direct-excel').classList.remove('show');begin()});
   await bubble.getByText('นำเข้ารายชื่อทั้งห้อง',{exact:true}).waitFor();
   await page.locator(width<=768?'#ck-class-menu .student-menu-import-excel':'#btn-students-import-excel').click();
   await bubble.getByText('เลือกไฟล์รายชื่อ',{exact:true}).waitFor();
   await next(); await bubble.getByText('คัดลอกแล้ววาง',{exact:true}).waitFor();
   await page.locator('#smart-text').fill('เลขที่\tชื่อ-นามสกุล\n1\tมาลี ใจดี');
   await page.locator('#smart-parse').click();
   await page.locator('#smart-confirm').waitFor();
   assert(await page.evaluate(()=>Tour.suspended));
   await page.locator('#smart-confirm').click();
   try { await bubble.getByText('เพิ่มนักเรียนด้วย QR',{exact:true}).waitFor({timeout:5000}); }
   catch (e) { console.error(await page.evaluate(()=>({i:Tour.i,active:Tour.active,suspended:Tour.suspended,html:document.querySelector('#tour-root')?.innerHTML.slice(-900)})),errors); throw e; }
   assert.equal(await page.evaluate(()=>appState.classes[0].students.length),1);
   assert.equal(await page.evaluate(()=>window.saved),1);
   await page.evaluate(()=>Tour.end(false));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
   assert.deepEqual(errors,[]);
   console.log(width+'px passed');
   await page.close();
  }
 } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
