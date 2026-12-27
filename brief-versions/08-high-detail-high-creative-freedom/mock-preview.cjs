'use strict';
// Run from Studio-Local with Playwright available. The browser may only reach the ephemeral mock server.
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), assert=require('node:assert/strict');
const { chromium }=require('playwright');
const { once }=require('node:events');
const id=path.basename(__dirname), root=path.resolve(__dirname,'../..');
const original=fs.readFileSync(path.join(root,'.interactive-v5-local/brief-version.json'),'utf8');
const { createServer }=require('../../scripts/server.cjs');
const { createLocalComposition }=require('../../api/_lib/interactive-v5/interactive-orchestrator/local-composition');
let externalCalls=0;
global.fetch=async()=>{externalCalls++;throw Error('No provider calls allowed')};
async function run(){
  const temp=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'ck08-mock-'));
  let browser, server;
  try {
    const dest=path.join(temp.path,'brief-versions');
    for(const name of fs.readdirSync(path.dirname(__dirname)).filter(n=>/^0[1-8]-/.test(n))){
      fs.cpSync(path.join(path.dirname(__dirname),name),path.join(dest,name),{recursive:true});
    }
    const composition=createLocalComposition({root:temp.path,mode:'mock',env:{}});
    composition.briefVersions.select('07-minimal-instruction');
    server=createServer({composition});
    server.listen(0,'127.0.0.1');await once(server,'listening');
    const host='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({channel:'msedge',headless:true});
    const p=await browser.newPage({viewport:{width:1366,height:840}});
    p.setDefaultTimeout(8000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)});
    await p.route('**/*',route=>new URL(route.request().url()).origin===host?route.continue():route.abort());
    await p.goto(host+'/mini-lab-v5');
    await p.click('#brief-versions-open');
    await p.selectOption('#brief-version-select',id);
    const saved=p.waitForResponse(r=>r.url().endsWith('/brief-versions')&&r.request().method()==='POST');
    await p.click('#brief-versions-save');
    assert.equal((await saved).status(),200);
    assert.equal(composition.briefVersions.status().selected,id);
    for(const role of ['conversation','architect','builder'])assert.match(composition.briefVersions.builder(role)({}).systemPromptVersion,/high-detail-high-creative-freedom/);
    await p.reload();
    await p.fill('#message-input','อยากให้เด็กเข้าใจสถานะของน้ำ');
    await p.click('#send-button');await p.click('#review-brief');await p.click('#brief-confirm');
    const frame=p.frameLocator('#preview-frame');
    await frame.locator('#temperature').waitFor();
    for(const width of [1366,360]){
      await p.setViewportSize({width,height:840});
      await frame.locator('#temperature').press('End');
      assert.equal(await frame.locator('#amount').innerText(),'100');
      const restart=frame.locator('#restart');
      await restart.scrollIntoViewIfNeeded();
      await p.waitForTimeout(450);
      await restart.click();
      await frame.locator('#amount').filter({hasText:/^0$/}).waitFor({timeout:1800});
      assert.equal(await frame.locator('#amount').innerText(),'0');
      console.log('Mock preview, adjust and reset OK at',width);
    }
    const info=await (await p.request.get(host+'/api/local/v5/status')).json();
    assert.equal(info.mode,'mock');assert.equal(info.calls,0);assert.equal(info.brief,id);
    assert.equal(externalCalls,0);assert.deepEqual(errors,[]);
    assert.equal(fs.readFileSync(path.join(root,'.interactive-v5-local/brief-version.json'),'utf8'),original);
    console.log('PASS',info.mode,info.brief,'API calls:',info.calls,'Live unchanged');
  }finally{
    if(browser)await browser.close();
    if(server){server.close();server.closeAllConnections()}
    temp.remove();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
