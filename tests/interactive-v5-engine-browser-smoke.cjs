'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { launchBrowser } = require('../api/_lib/media-check');

const root = path.resolve(__dirname, '..');
const vendorRoot = path.join(root, 'public', 'vendor', 'engines');
const importMap = {
  imports: {
    '@kurkle/color':'/vendor/engines/chartjs/@kurkle/color/dist/color.esm.js',
    'standardized-audio-context':'/vendor/engines/tone/standardized-audio-context/build/es2019/module.js',
    'automation-events':'/vendor/engines/tone/automation-events/build/es2019/module.js',
    tslib:'/vendor/engines/tone/tslib/tslib.es6.mjs',
    ...Object.fromEntries(['distance','area','length','centroid','bbox','helpers','invariant','meta'].map(name=>[`@turf/${name}`,`/vendor/engines/turf/@turf/${name}/dist/esm/index.js`]))
  }
};
const preview = `<!doctype html><html><head><meta charset="utf-8"><title>V5 Engine Smoke</title><script type="importmap">${JSON.stringify(importMap)}</script><script>window.CESIUM_BASE_URL='/vendor/engines/cesium/Build/Cesium/';</script><script src="/vendor/engines/mathjs/lib/browser/math.js"></script><script src="/vendor/engines/cesium/Build/Cesium/Cesium.js"></script></head><body><button id="ready">Loading local engines</button><script type="module">
import * as THREE from '/vendor/engines/three/build/three.module.js';
import * as RAPIER from '/vendor/engines/rapier/dist/rapier.mjs';
import { Chart } from '/vendor/engines/chartjs/dist/chart.js';
import * as maplibregl from '/vendor/engines/maplibre/dist/maplibre-gl.mjs';
import * as Phaser from '/vendor/engines/phaser/dist/phaser.esm.js';
import * as Tone from '/vendor/engines/tone/build/esm/index.js';
import { distance, area, length, centroid, bbox, point } from '/vendor/engines/turf/turf-browser-entry.js';
import * as satellite from '/vendor/engines/satellite/dist/index.js';
try {
  await RAPIER.init();
  const result = { ok:true, three:typeof THREE.Scene, rapier:typeof RAPIER.World, math:window.math.evaluate('2+2'), chart:typeof Chart, maplibre:typeof maplibregl.Map, cesium:typeof window.Cesium.Viewer, phaser:typeof Phaser.Game, tone:typeof Tone.Synth, turf:distance([0,0],[1,1]) > 0 && area({type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,1],[0,0]] ]}) > 0 && length({type:'LineString',coordinates:[[0,0],[1,1]]}) > 0 && centroid(point([1,2])).geometry.coordinates[0] === 1 && bbox(point([1,2]))[0] === 1, satellite:typeof satellite.propagate };
  document.querySelector('#ready').textContent=JSON.stringify(result);
  parent.postMessage({type:'v5-engine-smoke',result},'*');
} catch (error) { parent.postMessage({type:'v5-engine-smoke',error:String(error && error.message || error)},'*'); }
</script></body></html>`;

function mime(file) {
  const ext = path.extname(file).toLowerCase();
  if (!ext && /\\(?:standardized-audio-context|automation-events)\\build\\es2019\\/.test(file)) return 'text/javascript; charset=utf-8';
  return ({'.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.wasm':'application/wasm','.json':'application/json; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'})[ext] || 'application/octet-stream';
}

async function main() {
  const requestedFiles=[];
  const server = http.createServer((req,res) => {
    if (req.url === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    if (req.url === '/harness') {
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
      res.end('<!doctype html><html><body><script>addEventListener("message",event=>{if(event.data?.type==="v5-engine-smoke"||event.data?.type==="v5-engine-error"){document.body.dataset.result=JSON.stringify(event.data.result||{error:event.data.error})}})</script><iframe sandbox="allow-scripts" src="/preview"></iframe></body></html>');
      return;
    }
    if (req.url === '/preview') {
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; sandbox allow-scripts"});
      res.end(preview.replace('<body>','<body><script>addEventListener("error",event=>parent.postMessage({type:"v5-engine-error",error:String(event.message||"script error")},"*"),true);addEventListener("unhandledrejection",event=>parent.postMessage({type:"v5-engine-error",error:String(event.reason?.message||event.reason)},"*"))</script>'));
      return;
    }
    const requested = decodeURIComponent(String(req.url || '').split('?')[0]);
    const file = path.resolve(vendorRoot, `.${requested.replace(/^\/vendor\/engines/, '')}`);
    requestedFiles.push({path:requested,found:fs.existsSync(file)});
    if (!file.startsWith(vendorRoot + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200,{'Content-Type':mime(file),'Access-Control-Allow-Origin':'*','Cross-Origin-Resource-Policy':'cross-origin','Cache-Control':'public, max-age=3600'});
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser = await launchBrowser();
    const page = await browser.newPage();
    const failures=[];
    page.on('pageerror',error=>failures.push(error.message));
    page.on('requestfailed',request=>failures.push(`${request.url()} ${request.failure()?.errorText||'request failed'}`));
    page.on('response',response=>{if(response.status()>=400)failures.push(`${response.status()} ${response.url()}`);});
    page.on('console',message=>{if(message.type()==='error')failures.push(message.text());});
    await page.goto(`http://127.0.0.1:${server.address().port}/harness`);
    try { await page.waitForFunction(()=>Boolean(document.body.dataset.result),{timeout:60000}); }
    catch(error) { throw new Error(`${error.message}; browser_errors=${JSON.stringify(failures)}; requested_files=${JSON.stringify(requestedFiles)}`); }
    const result=JSON.parse(await page.$eval('body',el=>el.dataset.result));
    assert.equal(result.ok,true,JSON.stringify({result,failures,requestedFiles}));
    assert.deepEqual(failures,[]);
    console.log('V5 engine browser smoke passed: ten pinned local engines loaded in a sandbox with no external hosts.');
  } finally {
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
