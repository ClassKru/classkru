'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createCloudBenchmarkStore, sanitizeEvaluation } = require('../api/_lib/interactive-v5/cloud/benchmark-store');
const { promptRecord, usageRecord, createExperimentIdentity } = require('../api/_lib/interactive-v5/benchmark-analytics/records');
const { beginProviderCall } = require('../api/_lib/interactive-v5/benchmark-analytics/provider-call');
const { sanitizeRuntimeSession } = require('../api/_lib/interactive-v5/benchmark-analytics/runtime-record');
const { createRuntimeInstrumentationScript } = require('../api/_lib/interactive-v5/benchmark-analytics/runtime-instrumentation');
const { RUNTIME_DIAGNOSTICS_SCRIPT } = require('../api/_lib/interactive-v5/html-media-builder-ai/runtime-preview');
const { callObservationState, computeSummary, filterRows, makeListRow } = require('../api/_lib/developer-v5-benchmark');
const { previewDocument } = require('../api/_lib/developer-v5-preview');

const TEACHER = '4fd1ac02-31e2-4e0a-9897-392ad93fa3b2';
const EXPERIMENT = 'ae99842a-2115-4fc9-a145-1ab15a1f5611';
const JOB = '1beeb5fc-8838-444b-8dde-2aa6f8d59366';
const REQUEST = '295d6918-70c4-48f9-9e03-6f1ecde3a0b4';
const RUNTIME = '4f957876-8e8b-402d-b9e6-03786d499265';

function externalExtensionClassifier(script) {
  const source = script.match(/function isExternalExtensionError\([^)]*\)\s*\{[\s\S]*?\}/)?.[0];
  assert.ok(source, 'generated runtime filter should be present');
  return new Function(source + '; return isExternalExtensionError;')();
}

function memoryServices() {
  const tables = new Map();
  const objects = new Map();
  const calls = [];
  const db = {
    calls,
    async selectRows(table, options = {}) {
      calls.push({ kind:'select', table, options });
      let rows = tables.get(table) || [];
      for (const [key, filter] of Object.entries(options.filters || {})) {
        const expected = String(filter).startsWith('eq.') ? String(filter).slice(3) : null;
        if (expected !== null) rows = rows.filter(row => String(row[key] ?? '') === expected);
      }
      if (options.select && options.select !== '*') {
        const columns = options.select.split(',');
        rows = rows.map(row => Object.fromEntries(columns.map(column => [column, row[column]])));
      }
      return structuredClone(rows.slice(0, options.limit || rows.length));
    },
    async mutateRows(table, method, options = {}) {
      calls.push({ kind:method, table, options });
      const rows = tables.get(table) || [];
      if (method === 'POST') {
        const row = { ...structuredClone(options.body), created_at:new Date().toISOString() };
        rows.push(row); tables.set(table, rows); return [structuredClone(row)];
      }
      const filters = options.query || {};
      const row = rows.find(item => Object.entries(filters).every(([key, value]) => {
        if (key === 'on_conflict') return true;
        if (String(value).startsWith('eq.')) return String(item[key] ?? '') === String(value).slice(3);
        return true;
      }));
      if (!row) return [];
      if (method === 'PATCH') Object.assign(row, structuredClone(options.body));
      if (method === 'DELETE') tables.set(table, rows.filter(item => item !== row));
      return [structuredClone(row)];
    }
  };
  const storage = {
    async put(path, value) { if (objects.has(path)) return false; objects.set(path, structuredClone(value)); return true; },
    async get(path) { return structuredClone(objects.get(path) || null); },
    async remove(path) { objects.delete(path); }
  };
  return { db, storage, objects, tables, calls };
}

test('benchmark identity records exact prompt hashes and leaves prompt payload out unless opted in', () => {
  const request = { systemPrompt:'system', messages:[{ role:'user', content:'make an orbit model' }] };
  const summary = promptRecord(request, { temperature:0.2 }, false);
  const captured = promptRecord(request, { temperature:0.2 }, true);
  assert.match(summary.prompt_hash, /^[a-f0-9]{64}$/);
  assert.equal(summary.prompt_size_bytes > 0, true);
  assert.deepEqual(summary.prompt_parts.message_parts.map(part => [part.index,part.role,part.size_bytes]), [[0,'user',19]]);
  assert.equal(Object.hasOwn(summary, 'prompt_payload'), false);
  assert.deepEqual(captured.prompt_payload.messages, request.messages);
  assert.equal(usageRecord(null).usage_available, false);
  assert.equal(usageRecord({}).total_tokens, null);
  assert.equal(usageRecord({ prompt_tokens:12, completion_tokens:7, cost:0.002 }).total_tokens, null);
  assert.deepEqual(createExperimentIdentity({ input:{ test_name:'  geometry  ', test_category:'Geometry Benchmark' }, experimentId:EXPERIMENT }).test_name, 'geometry');
});

test('benchmark persistence captures call start and finish, private prompts, and runtime session', async () => {
  const { db, storage, objects, calls } = memoryServices();
  const store = createCloudBenchmarkStore({ db, storage, teacherId:TEACHER });
  await store.startExperiment({ experiment_id:EXPERIMENT, test_name:'Orbit', test_category:'Geometry Benchmark' });
  const prompt = promptRecord({ systemPrompt:'private instructions', messages:[{ role:'user', content:'orbit' }] }, {}, true);
  await store.addCallStart(EXPERIMENT, {
    request_id:REQUEST, job_id:JOB, stage:'builder', attempt_number:1, call_attempt_number:2,
    retry_count:1, provider:'openrouter', request_started_at:'2026-11-30T00:00:00.000Z',
    status:'started', ...prompt
  });
  assert.equal([...objects.values()][0].payload.system_prompt, 'private instructions');
  await store.finishCall(EXPERIMENT, {
    request_id:REQUEST, job_id:JOB, stage:'builder', status:'finished', provider_request_id:'gen-benchmark-123',
    input_tokens:null, output_tokens:null, total_tokens:null, api_cost:null,
    usage_available:false, response_received_at:'2026-11-30T00:00:01.000Z'
  });
  await store.saveRuntimeSession(EXPERIMENT, {
    runtime_session_id:RUNTIME, job_id:JOB, runtime_status:'first_render_succeeded',
    frame_metrics_by_state:{ idle:{sample_count:10,average_fps:58}, interaction:{sample_count:4,average_fps:55} }
  });
  const start = calls.find(call => call.table === 'interactive_v5_benchmark_calls' && call.kind === 'POST');
  const finish = calls.find(call => call.table === 'interactive_v5_benchmark_calls' && call.kind === 'PATCH');
  const runtime = calls.find(call => call.table === 'interactive_v5_benchmark_runtime_sessions');
  assert.equal(start.options.body.status, 'started');
  assert.equal(finish.options.body.usage_available, false);
  assert.equal(finish.options.body.status, 'finished');
  assert.equal(finish.options.body.provider_request_id, 'gen-benchmark-123');
  assert.equal(runtime.options.query.on_conflict, 'experiment_id,runtime_session_id');
  assert.match(runtime.options.prefer, /resolution=merge-duplicates/);
  const migration = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261130111841_add_provider_request_id_to_interactive_v5_benchmark_calls.sql'), 'utf8');
  assert.match(migration, /add column if not exists provider_request_id text/i);
});

test('prompt cleanup fails closed and evaluation accepts only human scores in range', async () => {
  const { db, storage, objects } = memoryServices();
  const store = createCloudBenchmarkStore({ db, storage, teacherId:TEACHER });
  const prompt = promptRecord({ systemPrompt:'system', messages:[] }, {}, true);
  await store.startExperiment({ experiment_id:EXPERIMENT });
  await store.addCallStart(EXPERIMENT, { request_id:REQUEST, ...prompt });
  const path = [...objects.keys()][0];
  const originalSelect = db.selectRows;
  db.selectRows = async (table, options) => {
    if (table === 'interactive_v5_benchmark_calls') throw Object.assign(new Error('temporary failure'), { code:'DATABASE_REQUEST_FAILED' });
    return originalSelect(table, options);
  };
  await assert.rejects(store.deleteExperiment(EXPERIMENT), { code:'DATABASE_REQUEST_FAILED' });
  assert.equal(objects.has(path), true);
  const saved = sanitizeEvaluation({ scores:{ visual_quality:10, overall_quality:11, animation_quality:'not_applicable' }, passed:true, summary:'human note' });
  assert.equal(saved.scores.visual_quality, 10);
  assert.equal(saved.scores.overall_quality, null);
  assert.equal(saved.scores.animation_quality, null);
  assert.equal(saved.summary, 'human note');
});

test('runtime telemetry binds to experiment/job/session and records unavailable counters as null', () => {
  const record = sanitizeRuntimeSession({
    experiment_id:EXPERIMENT, job_id:JOB, runtime_session_id:RUNTIME,
    runtime_status:'first_render_succeeded', errors:[
      { kind:'javascript_error', message:'https://example.test/a?token=secret user@example.test' },
      { kind:'external_extension_unhandled_rejection', message:'Failed to connect to MetaMask', source_scope:'external_extension' }
    ],
    metrics:{
      frame_metrics_by_state:{ idle:{ sample_count:3, average_fps:58 }, interaction:{ sample_count:0, average_fps:null } },
      draw_calls:null, webgl_context_lost_count:0, metric_availability:{ fps:true, renderer_info:false, scene_info:false, webgl:false }
    }
  }, { experimentId:EXPERIMENT, jobId:JOB });
  assert.equal(record.draw_calls, null);
  assert.equal(record.frame_metrics_by_state.idle.average_fps, 58);
  assert.equal(record.frame_metrics_by_state.interaction.average_fps, null);
  assert.equal(record.metric_availability.renderer_info, false);
  assert.equal(record.metric_availability.scene_info, false);
  assert.doesNotMatch(record.errors[0].message, /secret|user@example|example\.test/);
  assert.equal(record.errors[1].source_scope,'external_extension');
  assert.throws(() => sanitizeRuntimeSession({ experiment_id:EXPERIMENT, job_id:JOB, runtime_session_id:RUNTIME }, { experimentId:JOB, jobId:JOB }), { code:'benchmark_runtime_identity_invalid' });
});

test('provider timing excludes analytics start latency and keeps unknown usage null', async () => {
  let now = Date.parse('2026-11-30T00:00:00.000Z');
  let finished;
  const begin = await beginProviderCall({
    benchmark:{ enabled:true, experiment_id:EXPERIMENT, stage:'builder', recordCallStart:async()=>{}, recordCallFinish:async record=>{ finished=record; } },
    request:{ systemPrompt:'system', messages:[] }, config:{ modelId:'vendor/model' }, clock:()=>now
  });
  now += 900;
  begin.markRequestStarted();
  now += 120;
  await begin({ response:{ status:200 }, payload:{ usage:{} }, responseReceivedAt:new Date(now).toISOString() });
  assert.equal(finished.duration_ms, 120);
  assert.equal(finished.status, 'succeeded');
  assert.equal(finished.usage_available, false);
  assert.equal(finished.input_tokens, null);
});

test('benchmark summaries filter experiments and do not turn missing values into zero', () => {
  const rows = [
    { experimentAvailable:true, generationStatus:'succeeded', runtimeStatus:'success', category:'Geometry Benchmark', model:'m', experimentGroupId:EXPERIMENT, generationErrorCode:null, metrics:{ generationTimeMs:500, inputTokens:10, outputTokens:null, apiCost:0.001, averageFps:60, visualQuality:8 } },
    { experimentAvailable:true, generationStatus:'failed', runtimeStatus:'not_observed', category:'Visual Benchmark', model:'m2', experimentGroupId:JOB, generationErrorCode:'provider_error', metrics:{ generationTimeMs:null, inputTokens:null, outputTokens:null, apiCost:null, averageFps:null, visualQuality:null } }
  ];
  const summary = computeSummary(rows);
  assert.equal(summary.totalExperiments, 2);
  assert.equal(summary.averageOutputTokens, null);
  assert.equal(summary.averageGenerationTimeMs, 500);
  assert.equal(summary.runtimeSuccessRate, 1);
  assert.equal(filterRows(rows, { category:'Geometry Benchmark', model:'m' }).length, 1);
  assert.equal(filterRows(rows, { groupId:EXPERIMENT }).length, 1);
});

test('old started calls are reported as stale without inventing a final outcome', () => {
  const now = Date.parse('2026-11-30T12:00:00.000Z');
  assert.equal(callObservationState({ status:'started', updated_at:'2026-11-30T11:40:00.000Z' }, now), 'stale_incomplete');
  assert.equal(callObservationState({ status:'started', updated_at:'2026-11-30T11:59:00.000Z' }, now), 'pending');
  assert.equal(callObservationState({ status:'failed', updated_at:'2026-11-30T11:40:00.000Z' }, now), 'failed');
  assert.equal(callObservationState({ status:'started' }, now), 'pending');
});

test('date filters use Bangkok calendar days and runtime first render requires visible output evidence', () => {
  const rows = [
    { createdAt:'2026-11-29T17:10:00.000Z', title:'Thai date included' },
    { createdAt:'2026-11-29T16:59:00.000Z', title:'Previous Thai date excluded' }
  ];
  assert.deepEqual(filterRows(rows, { from:'2026-11-30', to:'2026-11-30' }).map(row => row.title), ['Thai date included']);
  const script = createRuntimeInstrumentationScript({ experimentId:EXPERIMENT, jobId:JOB, sessionId:RUNTIME });
  assert.match(script, /function hasVisibleContent\(\)/);
  assert.match(script, /function isExternalExtensionError\(message,source\)/);
  assert.match(script, /source_scope:scope/);
  assert.match(script, /external_extension_unhandled_rejection/);
  assert.match(script, /function hasVisibleContent\(\)[\s\S]*?var semantic=document\.body\.querySelectorAll/);
  assert.match(script, /if\(!visible\(el\)\|\|el\.closest\('\[data-v5-runtime-diagnostic-panel\]'\)\)continue/);
  assert.match(RUNTIME_DIAGNOSTICS_SCRIPT, /isExternalExtensionError/);
  assert.match(RUNTIME_DIAGNOSTICS_SCRIPT, /data-v5-runtime-diagnostic-panel/);
  for (const classifier of [externalExtensionClassifier(script), externalExtensionClassifier(RUNTIME_DIAGNOSTICS_SCRIPT)]) {
    assert.equal(classifier('Failed to connect to MetaMask', ''), true);
    assert.equal(classifier('runtime error in the learning media', ''), false);
    assert.equal(classifier('script error', 'chrome-extension://extension-id/runtime.js'), true);
  }
  assert.match(script, /!hasVisibleContent\(\)\)return;firstRenderAt=/);
  assert.match(script, /function begin\(\)[\s\S]*?setInterval\(scheduleFirstRenderProbe,250\)/);
  assert.match(script, /restoreDrawHooks\(\);emit\('runtime\.first_render'/);
  assert.match(script, /document\.visibilityState!=='visible'/);
  const scriptBody = script.slice(script.indexOf('>') + 1, script.lastIndexOf('</script>'));
  assert.doesNotThrow(() => new Function(scriptBody));
});

test('experiment totals retain nulls when any provider call has missing usage or timing', () => {
  const row = makeListRow({
    job:{ id:JOB, state:'succeeded', created_at:'2026-11-30T00:00:00.000Z', benchmark:{ enabled:true, experiment_id:EXPERIMENT, generation_started_at:'2026-11-30T00:00:00.000Z', completed_at:'2026-11-30T00:00:02.000Z' } },
    task:{ id:'a9b720e0-0f30-487e-9f27-3bce6ef4f290', teacher_id:TEACHER }, conversation:{}, teacher:'teacher@example.test', experiment:null,
    calls:[{ duration_ms:100, input_tokens:10, output_tokens:null, api_cost:0.01 },{ duration_ms:200, input_tokens:null, output_tokens:20, api_cost:null }],
    runtime:[], evaluation:null
  });
  assert.equal(row.metrics.generationTimeMs,2000);
  assert.equal(row.metrics.aiCallTimeMs,300);
  assert.equal(row.metrics.inputTokens,null);
  assert.equal(row.metrics.outputTokens,null);
  assert.equal(row.metrics.apiCost,null);
  assert.equal(row.metrics.reportedApiCostSubtotal,0.01);
});

test('developer Runtime Preview bridge only accepts its sandboxed child and posts no auth token', () => {
  const html = previewDocument(JOB, REQUEST);
  assert.match(html, /event\.source !== frame\.contentWindow/);
  assert.match(html, /event\.origin !== 'null'/);
  assert.match(html, /classkru\.runtime-benchmark\.v1/);
  assert.match(html, /sandbox="allow-scripts"/);
  assert.match(html, /credentials: 'same-origin'/);
  assert.doesNotMatch(html, /Authorization|Bearer /i);
});
