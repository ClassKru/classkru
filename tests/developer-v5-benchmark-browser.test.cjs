'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { launchBrowser } = require('../api/_lib/media-check');

const root = path.join(__dirname, '..', 'developer');
const files = Object.fromEntries([
  'index.html','app.js','roadmap.js','style.css','roadmap.css','media-models.css','v2-media.css','v5-benchmark.css','modal-navigation.css'
].map(name => [`/developer/${name}`, name]));
const jobId = '1beeb5fc-8838-444b-8dde-2aa6f8d59366';
const experimentId = 'ae99842a-2115-4fc9-a145-1ab15a1f5611';
const row = {
  jobId, taskId:'a9b720e0-0f30-487e-9f27-3bce6ef4f290', teacher:'teacher@example.test',
  title:'Orbit model', source:'ClassKru Studio V5', createdAt:'2026-11-30T00:00:00.000Z',
  generationStatus:'succeeded', runtimeStatus:'success', experimentAvailable:true, testName:'Orbit stress',
  category:'Geometry Benchmark', model:'vendor/model', provider:'openrouter', runtimeEngine:'three.js',
  creationMode:'new', attemptNumber:1, revisionId:null, parentRevisionId:null,
  artifact:{ id:'b5b5d45d-4c1b-4630-b8b5-b6f2ed13e3fc', htmlSizeBytes:1200, contentHash:'a'.repeat(64), engine:'three.js' },
  metrics:{ generationTimeMs:1800, aiCallTimeMs:1500, inputTokens:120, outputTokens:300, apiCost:0.001, averageFps:58, drawCalls:14, triangles:5000, sceneObjectCount:12, visualQuality:null }
};
const detail = {
  available:true, job:row,
  identity:{
    experiment_id:experimentId, test_name:'Orbit stress', test_category:'Geometry Benchmark',
    experiment_group_id:experimentId, attempt_number:1, creation_mode:'new',
    runtime_version:'classkru-interactive-v5', job_id:jobId, media_id:row.artifact.id,
    revision_id:null, parent_revision_id:null, status:'generation_succeeded',
    created_at:row.createdAt, completed_at:'2026-11-30T00:00:02.000Z', artifact_metadata:{ html_size_bytes:1200 }
  },
  calls:[{
    request_id:'295d6918-70c4-48f9-9e03-6f1ecde3a0b4', stage:'builder', call_attempt_number:1,
    provider:'openrouter', model_id:'vendor/model', status:'finished', duration_ms:1800,
    input_tokens:120, output_tokens:300, api_cost:0.001, cost_currency:'USD',
    usage_available:true, prompt_hash:'b'.repeat(64), prompt_size_bytes:500
  }],
  runtimes:[{
    runtime_session_id:'4f957876-8e8b-402d-b9e6-03786d499265', runtime_status:'first_render_succeeded',
    average_fps:58, median_fps:60, frame_time_p95_ms:18, draw_calls:14, triangles:5000,
    renderer_type:'webgl', measurement_state:'idle', frame_metrics_by_state:{ idle:{sample_count:10,average_fps:58}, interaction:{sample_count:0} },
    metric_availability:{ renderer_info:true, webgl:true, fps:true }, errors:[]
  }],
  evaluations:[], artifact:{ id:row.artifact.id, html:'<!doctype html><title>Orbit</title>' },
  comparison:[{ attempt_number:1, revision_id:null, job_id:jobId, status:'generation_succeeded', artifact_metadata:{html_size_bytes:1200}, metrics:{runtime_status:'success', average_fps:58, draw_calls:14, overall_quality:null,error_count:0} }]
};

test('V5 Benchmark dashboard opens per-job detail and accepts human evaluation on desktop and mobile', async t => {
  let savedEvaluation = null;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/api/dev/session') {
      res.setHeader('Content-Type','application/json'); res.end(JSON.stringify({ authenticated:true })); return;
    }
    if (url.pathname === '/api/dev/data') {
      res.setHeader('Content-Type','application/json');
      if (url.searchParams.get('resource') === 'v5-benchmarks') {
        res.end(JSON.stringify({ generatedAt:new Date().toISOString(), rows:[row], totalRows:1, page:1, pageSize:100, summary:{
          totalExperiments:1,generationSuccessRate:1,runtimeSuccessRate:1,timeoutRate:0,averageGenerationTimeMs:1800,
          averageInputTokens:120,averageOutputTokens:300,averageApiCost:0.001,totalApiCost:0.001,averageFps:58,averageVisualQuality:null
        }, filters:{ categories:['Geometry Benchmark'],models:['vendor/model'],providers:['openrouter'],engines:['three.js'] },
        charts:{ rows:[{...row.metrics,visualQuality:8,jobId,title:row.title}],stageTokens:{builder:{input:120,output:300,known:2}},statusCounts:{generation_success:1,generation_failure:0,runtime_success:1,runtime_failure:0,runtime_timeout:0} } }));
        return;
      }
      if (url.searchParams.get('resource') === 'v5-benchmark-detail') { res.end(JSON.stringify(detail)); return; }
      if (url.searchParams.get('resource') === 'overview') { res.end(JSON.stringify({total:0,statuses:{},categories:{},recent:[]})); return; }
      if (url.searchParams.get('resource') === 'v5-evaluation' && req.method === 'POST') {
        let body = ''; req.on('data', chunk => { body += chunk; }); req.on('end', () => {
          savedEvaluation = JSON.parse(body).evaluation;
          res.end(JSON.stringify({ saved:true, evaluation:savedEvaluation }));
        }); return;
      }
      res.end(JSON.stringify({}));
      return;
    }
    const file = files[url.pathname];
    if (!file) { res.writeHead(404); res.end(); return; }
    const extension = path.extname(file);
    res.setHeader('Content-Type', extension === '.html' ? 'text/html; charset=utf-8' : extension === '.css' ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8');
    res.end(fs.readFileSync(path.join(root, file)));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await launchBrowser();
  } catch (error) {
    await new Promise(resolve => server.close(resolve));
    t.skip(`browser unavailable in this environment: ${error.message.split('\n')[0]}`);
    return;
  }
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewport({ width:1440, height:1000 });
    await page.goto(`http://127.0.0.1:${server.address().port}/developer/index.html`);
    await page.waitForSelector('#console-view:not([hidden])');
    await page.click('[data-view="v5-benchmark"]');
    await page.waitForSelector('#v5-benchmark-rows .row-button');
    assert.equal(await page.$$('#v5-benchmark-summary .summary-card').then(cards => cards.length), 11);
    assert.equal(await page.$$('#v5-benchmark-charts svg').then(charts => charts.length), 8);
    await page.click('#v5-benchmark-rows .row-button');
    await page.waitForSelector('.benchmark-evaluation-form');
    assert.match(await page.$eval('#detail-content', node => node.textContent), /Revision Comparison/);
    await page.select('.benchmark-evaluation-form select[name="visual_quality"]', '9');
    await page.type('.benchmark-evaluation-form textarea[name="summary"]', 'ผู้ทดลองประเมินด้วยตนเอง');
    await page.click('.benchmark-evaluation-form button[type="submit"]');
    await page.waitForFunction(() => document.querySelector('.benchmark-evaluation-form button[type="submit"]').textContent === 'บันทึกแล้ว');
    assert.equal(savedEvaluation.scores.visual_quality, 9);
    assert.equal(savedEvaluation.summary, 'ผู้ทดลองประเมินด้วยตนเอง');
    await page.click('[data-view="overview"]');
    assert.equal(await page.$eval('#detail-modal', node => node.hidden), true);
    assert.equal(await page.$eval('#view-overview', node => node.classList.contains('active')), true);
    await page.setViewport({ width:390, height:844 });
    const layout = await page.evaluate(() => ({ width:document.documentElement.clientWidth, scroll:document.documentElement.scrollWidth }));
    assert.ok(layout.scroll <= layout.width + 2, `mobile overflow: ${JSON.stringify(layout)}`);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
});
