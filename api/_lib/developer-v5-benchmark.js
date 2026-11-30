'use strict';

const { selectRows } = require('./supabase-admin');
const storage = require('./media-db');
const { createCloudArtifactStore } = require('./interactive-v5/html-media-builder-ai/cloud-artifact-store');

const PAGE_SIZE = 1000;
const MAX_ROWS = 5000;
const STALE_STARTED_CALL_MS = 10 * 60 * 1000;
const TABLES = Object.freeze({
  experiments: 'interactive_v5_benchmark_experiments',
  calls: 'interactive_v5_benchmark_calls',
  runtime: 'interactive_v5_benchmark_runtime_sessions',
  evaluations: 'interactive_v5_benchmark_evaluations'
});
const isId = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
const numeric = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;

function callObservationState(call, now = Date.now()) {
  if (String(call?.status || '') !== 'started') return String(call?.status || 'unknown');
  const updatedAt = Date.parse(call?.updated_at || call?.request_started_at || '');
  return Number.isFinite(updatedAt) && now - updatedAt >= STALE_STARTED_CALL_MS ? 'stale_incomplete' : 'pending';
}

async function allRows(table, options = {}) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await selectRows(table, { ...options, limit: PAGE_SIZE, offset });
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
    if (rows.length >= MAX_ROWS) { rows.truncated = true; return rows; }
  }
}

function taskJobs(row) {
  const state = row?.state && typeof row.state === 'object' ? row.state : {};
  return (Array.isArray(state.jobs) ? state.jobs : []).filter(job => isId(job?.id)).map(job => ({
    job, task: row, conversation: state.conversation || {}
  }));
}

function makeListRow({ job, task, conversation, teacher, experiment, calls, runtime, evaluation }) {
  const costs = calls.map(call => numeric(call.api_cost)).filter(value => value !== null);
  const completeSum = field => calls.length && calls.every(call => numeric(call[field]) !== null)
    ? calls.reduce((sum, call) => sum + numeric(call[field]), 0) : null;
  const runtimes = runtime || [];
  const benchmark = job.benchmark || experiment || null;
  const artifact = benchmark?.artifact_metadata || experiment?.metadata?.artifact_metadata || {};
  const generationStartedAt = Date.parse(benchmark?.generation_started_at || experiment?.metadata?.generation_started_at || '');
  const generationCompletedAt = Date.parse(benchmark?.completed_at || experiment?.completed_at || '');
  const generationTimeMs = Number.isFinite(generationStartedAt) && Number.isFinite(generationCompletedAt)
    ? Math.max(0, generationCompletedAt - generationStartedAt) : null;
  return {
    jobId: job.id,
    taskId: task.id,
    teacher: teacher || task.teacher_id,
    title: String(job.specification?.media?.title || job.brief?.learning?.topic || job.brief?.topic || job.brief?.title || job.brief?.name || artifact.title || 'สื่อการเรียนรู้').slice(0, 240),
    source: 'ClassKru Studio V5',
    createdAt: job.created_at || experiment?.created_at || task.created_at || task.updated_at || null,
    updatedAt: job.benchmark?.completed_at || experiment?.completed_at || task.updated_at || null,
    generationStatus: job.state || experiment?.experiment_status || 'unknown',
    generationErrorCode: job.error?.code || benchmark?.error_code || experiment?.metadata?.error_code || null,
    experimentId: benchmark?.experiment_id || experiment?.experiment_id || null,
    experimentGroupId: benchmark?.experiment_group_id || experiment?.experiment_group_id || null,
    testName: benchmark?.test_name || experiment?.test_name || null,
    category: benchmark?.test_category || experiment?.test_category || null,
    model: calls.find(call => call.model_id)?.model_id || calls.find(call => call.requested_model_id)?.requested_model_id || null,
    provider: calls.find(call => call.provider)?.provider || null,
    runtimeEngine: artifact.detected_engine || artifact.declared_engine || null,
    creationMode: benchmark?.creation_mode || experiment?.creation_mode || null,
    attemptNumber: benchmark?.attempt_number || experiment?.attempt_number || null,
    revisionId: benchmark?.revision_id || experiment?.revision_id || job.revision || null,
    parentRevisionId: benchmark?.parent_revision_id || experiment?.parent_revision_id || null,
    runtimeStatus: runtimes.some(item => item.runtime_status === 'first_render_succeeded') ? 'success'
      : runtimes.some(item => item.runtime_status === 'runtime_execution_failed') ? 'failure'
        : runtimes.some(item => item.runtime_status === 'runtime_initialization_timeout') ? 'timeout'
          : runtimes.length ? 'unknown' : 'not_observed',
    experimentAvailable: Boolean(benchmark?.enabled || experiment),
    hasPromptCapture: calls.some(call => Boolean(call.prompt_storage_reference)),
    artifact: {
      id: job.artifact_id || artifact.artifact_id || experiment?.media_id || null,
      htmlSizeBytes: numeric(artifact.html_size_bytes), contentHash: artifact.content_hash || null,
      engine: artifact.detected_engine || artifact.declared_engine || null
    },
    metrics: {
      generationTimeMs,
      aiCallTimeMs: completeSum('duration_ms'),
      inputTokens: completeSum('input_tokens'),
      outputTokens: completeSum('output_tokens'),
      apiCost: completeSum('api_cost'),
      reportedApiCostSubtotal: costs.length ? costs.reduce((a, b) => a + b, 0) : null,
      averageFps: (() => { const values = runtimes.map(item => numeric(item.average_fps)).filter(value => value !== null); return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null; })(),
      drawCalls: runtimes.map(item => numeric(item.draw_calls)).find(value => value !== null) ?? null,
      triangles: runtimes.map(item => numeric(item.triangles)).find(value => value !== null) ?? null,
      sceneObjectCount: runtimes.map(item => numeric(item.scene_object_count)).find(value => value !== null) ?? null,
      visualQuality: evaluation?.evaluation?.scores?.overall_quality ?? null
    }
  };
}

function computeSummary(rows) {
  const average = values => {
    const usable = values.map(numeric).filter(value => value !== null);
    return usable.length ? usable.reduce((sum, value) => sum + value, 0) / usable.length : null;
  };
  const benchmarks = rows.filter(row => row.experimentAvailable);
  const runtimeObserved = benchmarks.filter(row => row.runtimeStatus !== 'not_observed');
  const successful = benchmarks.filter(row => ['succeeded', 'generation_succeeded'].includes(row.generationStatus));
  return {
    totalExperiments: benchmarks.length,
    generationSuccessRate: benchmarks.length ? successful.length / benchmarks.length : null,
    runtimeSuccessRate: runtimeObserved.length ? runtimeObserved.filter(row => row.runtimeStatus === 'success').length / runtimeObserved.length : null,
    timeoutRate: benchmarks.length ? benchmarks.filter(row => row.runtimeStatus === 'timeout' || /timeout/i.test(row.generationErrorCode || '')).length / benchmarks.length : null,
    averageGenerationTimeMs: average(benchmarks.map(row => row.metrics.generationTimeMs)),
    averageInputTokens: average(benchmarks.map(row => row.metrics.inputTokens)),
    averageOutputTokens: average(benchmarks.map(row => row.metrics.outputTokens)),
    averageApiCost: average(benchmarks.map(row => row.metrics.apiCost)),
    totalApiCost: benchmarks.some(row => row.metrics.apiCost != null) ? benchmarks.reduce((sum, row) => sum + (row.metrics.apiCost || 0), 0) : null,
    experimentsWithReportedCost: benchmarks.filter(row => row.metrics.apiCost != null).length,
    experimentsWithoutReportedCost: benchmarks.filter(row => row.metrics.apiCost == null).length,
    averageFps: average(benchmarks.map(row => row.metrics.averageFps)),
    averageVisualQuality: average(benchmarks.map(row => row.metrics.visualQuality))
  };
}

function filterRows(rows, query = {}) {
  const q = String(query.q || '').trim().toLocaleLowerCase('th-TH');
  const dateBound = (value, endOfDay = false) => {
    const text = String(value || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      return Date.parse(`${text}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}+07:00`);
    }
    return Date.parse(text);
  };
  const from = query.from ? dateBound(query.from) : NaN;
  const to = query.to ? dateBound(query.to, true) : NaN;
  return rows.filter(row => {
    const date = Date.parse(row.createdAt || '');
    if (q && !`${row.title} ${row.teacher} ${row.testName || ''} ${row.jobId}`.toLocaleLowerCase('th-TH').includes(q)) return false;
    if (query.category && row.category !== query.category) return false;
    if (query.model && row.model !== query.model) return false;
    if (query.provider && row.provider !== query.provider) return false;
    if (query.engine && row.runtimeEngine !== query.engine) return false;
    if (query.groupId && row.experimentGroupId !== query.groupId) return false;
    if (query.creationMode && row.creationMode !== query.creationMode) return false;
    if (query.revision === 'revision' && row.creationMode !== 'revision') return false;
    if (query.revision === 'original' && row.creationMode === 'revision') return false;
    if (query.generationStatus && row.generationStatus !== query.generationStatus) return false;
    if (query.runtimeStatus && row.runtimeStatus !== query.runtimeStatus) return false;
    if (Number.isFinite(from) && (!Number.isFinite(date) || date < from)) return false;
    if (Number.isFinite(to) && (!Number.isFinite(date) || date > to)) return false;
    return true;
  });
}

async function loadV5Benchmarks(query = {}) {
  const [tasks, experiments, calls, runtime, evaluations, teachers] = await Promise.all([
    allRows('interactive_v5_tasks', { select: 'id,teacher_id,state,revision,created_at,updated_at', order: 'updated_at.desc' }),
    allRows(TABLES.experiments, { select: '*', order: 'created_at.desc' }),
    allRows(TABLES.calls, { select: '*', order: 'request_started_at.desc' }),
    allRows(TABLES.runtime, { select: '*', order: 'observed_at.desc' }),
    allRows(TABLES.evaluations, { select: '*', order: 'updated_at.desc' }),
    allRows('teacher_profiles', { select: 'teacher_id,email' })
  ]);
  const emailByTeacher = new Map(teachers.map(row => [row.teacher_id, row.email]));
  const jobs = tasks.flatMap(taskJobs);
  const experimentsByJob = new Map(experiments.filter(row => row.job_id).map(row => [row.job_id, row]));
  const indexRows = (items, key) => {
    const index = new Map();
    for (const item of items) {
      const value = item[key];
      if (!value) continue;
      if (!index.has(value)) index.set(value, []);
      index.get(value).push(item);
    }
    return index;
  };
  const callsByExperiment = indexRows(calls, 'experiment_id');
  const callsByJob = indexRows(calls, 'job_id');
  const runtimeByExperiment = indexRows(runtime, 'experiment_id');
  const runtimeByJob = indexRows(runtime, 'job_id');
  const evaluationsByExperiment = indexRows(evaluations, 'experiment_id');
  const rows = jobs.map(({ job, task, conversation }) => {
    const experiment = experimentsByJob.get(job.id) || null;
    const identity = job.benchmark || experiment || null;
    const experimentId = identity?.experiment_id;
    const relatedCalls = [...new Set([...(callsByExperiment.get(experimentId) || []), ...(callsByJob.get(job.id) || [])])];
    const relatedRuntime = [...new Set([...(runtimeByExperiment.get(experimentId) || []), ...(runtimeByJob.get(job.id) || [])])];
    const evaluation = evaluationsByExperiment.get(experimentId)?.[0] || null;
    return makeListRow({ job, task, conversation, teacher: emailByTeacher.get(task.teacher_id), experiment, calls: relatedCalls, runtime: relatedRuntime, evaluation });
  });
  const filtered = filterRows(rows, query).sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));
  const filteredExperimentIds = new Set(filtered.map(row => row.experimentId).filter(Boolean));
  const stageTokens = {};
  for (const call of calls) {
    if (!filteredExperimentIds.has(call.experiment_id)) continue;
    const stage = String(call.stage || 'unknown');
    stageTokens[stage] ||= { input: 0, output: 0, known: 0 };
    for (const [key, field] of [['input', 'input_tokens'], ['output', 'output_tokens']]) {
      if (call[field] != null && Number.isFinite(Number(call[field]))) {
        stageTokens[stage][key] += Number(call[field]);
        stageTokens[stage].known += 1;
      }
    }
  }
  const chartRows = filtered.slice(0, 20).map(row => ({
    jobId: row.jobId, title: row.testName || row.title, generationTimeMs: row.metrics.generationTimeMs, aiCallTimeMs: row.metrics.aiCallTimeMs,
    apiCost: row.metrics.apiCost, averageFps: row.metrics.averageFps,
    visualQuality: row.metrics.visualQuality, drawCalls: row.metrics.drawCalls,
    triangles: row.metrics.triangles, sceneObjectCount: row.metrics.sceneObjectCount,
    generationStatus: row.generationStatus, generationErrorCode: row.generationErrorCode, runtimeStatus: row.runtimeStatus
  }));
  const statusCounts = {
    generation_success: filtered.filter(row => ['succeeded','generation_succeeded'].includes(row.generationStatus)).length,
    generation_failure: filtered.filter(row => ['failed','retryable_failed'].includes(row.generationStatus)).length,
    runtime_success: filtered.filter(row => row.runtimeStatus === 'success').length,
    runtime_failure: filtered.filter(row => row.runtimeStatus === 'failure').length,
    runtime_timeout: filtered.filter(row => row.runtimeStatus === 'timeout').length
  };
  const page = Math.max(1, Math.min(10000, Number.parseInt(query.page, 10) || 1));
  const pageSize = 100;
  return {
    generatedAt: new Date().toISOString(), rows: filtered.slice((page - 1) * pageSize, page * pageSize),
    totalRows: filtered.length, page, pageSize, summary: computeSummary(filtered), charts: { rows: chartRows, stageTokens, statusCounts },
    dataCoverage: { limited: [tasks,experiments,calls,runtime,evaluations,teachers].some(rows => rows.truncated === true), maximumRowsPerTable: MAX_ROWS },
    filters: {
      categories: [...new Set(rows.map(row => row.category).filter(Boolean))].sort(),
      models: [...new Set(rows.map(row => row.model).filter(Boolean))].sort(),
      providers: [...new Set(rows.map(row => row.provider).filter(Boolean))].sort(),
      engines: [...new Set(rows.map(row => row.runtimeEngine).filter(Boolean))].sort()
    }
  };
}

async function loadV5BenchmarkDetail(jobId) {
  if (!isId(jobId)) return null;
  const tasks = await selectRows('interactive_v5_tasks', { select: 'id,teacher_id,state,revision,created_at,updated_at', filters: { 'state->jobs': `cs.${JSON.stringify([{ id: jobId }])}` }, limit: 1 });
  const task = tasks[0];
  const job = taskJobs(task).find(item => item.job.id === jobId)?.job;
  if (!task || !job) return null;
  const [experimentRows, teacherRows] = await Promise.all([
    allRows(TABLES.experiments, { select: '*', filters: { teacher_id: `eq.${task.teacher_id}` }, order: 'created_at.desc' }),
    selectRows('teacher_profiles', { select: 'teacher_id,email', filters: { teacher_id: `eq.${task.teacher_id}` }, limit: 1 })
  ]);
  const experiment = experimentRows.find(row => row.job_id === jobId) || experimentRows.find(row => row.experiment_id === job.benchmark?.experiment_id) || null;
  const identity = job.benchmark || experiment;
  const experimentId = identity?.experiment_id;
  const artifactId = job.artifact_id || identity?.media_id;
  const storedArtifact = isId(task.teacher_id) && isId(artifactId)
    ? await createCloudArtifactStore({ storage, teacherId: task.teacher_id }).getValidated(artifactId).catch(() => null)
    : null;
  const artifact = storedArtifact ? { id: storedArtifact.id, title: storedArtifact.title || '', html: storedArtifact.html || '', createdAt: storedArtifact.created_at || null } : null;
  if (!experimentId) return { job: makeListRow({ job, task, conversation: {}, teacher: teacherRows[0]?.email, calls: [], runtime: [], evaluation: null }), available: false, notice: 'งานนี้ไม่มี Benchmark Log ย้อนหลัง', artifact };
  const groupExperiments = experimentRows.filter(item => item.experiment_group_id === identity.experiment_group_id);
  const groupIds = groupExperiments.map(item => item.experiment_id).filter(isId);
  const inGroup = groupIds.length ? `in.(${groupIds.join(',')})` : `eq.${experimentId}`;
  const [calls, runtimes, evaluations, groupCalls, groupRuntimes, groupEvaluations] = await Promise.all([
    allRows(TABLES.calls, { select: '*', filters: { teacher_id: `eq.${task.teacher_id}`, experiment_id: `eq.${experimentId}` }, order: 'request_started_at.asc' }),
    allRows(TABLES.runtime, { select: '*', filters: { teacher_id: `eq.${task.teacher_id}`, experiment_id: `eq.${experimentId}` }, order: 'observed_at.asc' }),
    allRows(TABLES.evaluations, { select: '*', filters: { teacher_id: `eq.${task.teacher_id}`, experiment_id: `eq.${experimentId}` }, order: 'updated_at.desc' }),
    allRows(TABLES.calls, { select: 'experiment_id,duration_ms,input_tokens,output_tokens,api_cost,stage,model_id', filters: { teacher_id: `eq.${task.teacher_id}`, experiment_id: inGroup } }),
    allRows(TABLES.runtime, { select: 'experiment_id,runtime_status,average_fps,draw_calls,triangles,geometry_count,texture_count,scene_object_count,errors', filters: { teacher_id: `eq.${task.teacher_id}`, experiment_id: inGroup } }),
    allRows(TABLES.evaluations, { select: 'experiment_id,evaluation,updated_at', filters: { teacher_id: `eq.${task.teacher_id}`, experiment_id: inGroup } })
  ]);
  const email = teacherRows[0]?.email || task.teacher_id;
  const listJob = makeListRow({ job, task, conversation: {}, teacher: email, experiment, calls, runtime: runtimes, evaluation: evaluations[0] });
  const prompts = {};
  for (const call of calls) {
    if (!call.prompt_storage_reference || !call.prompt_hash) continue;
    const stored = await storage.get(call.prompt_storage_reference).catch(() => null);
    if (stored?.content_hash === call.prompt_hash) prompts[call.request_id] = stored.payload;
  }
  const safeCalls = calls.map(call => {
    const { teacher_id:_teacher, prompt_storage_reference:_storageReference, ...safe } = call;
    return { ...safe, telemetry_state:callObservationState(call), prompt_payload:prompts[call.request_id] || null };
  });
  return {
    available: true, job: listJob,
    identity: {
      experiment_id: identity.experiment_id, test_name: identity.test_name, test_category: identity.test_category,
      experiment_group_id: identity.experiment_group_id, attempt_number: identity.attempt_number,
      creation_mode: identity.creation_mode, runtime_version: identity.runtime_version,
      job_id: job.id, media_id: artifactId || null, revision_id: identity.revision_id || null,
      parent_revision_id: identity.parent_revision_id || null, status: identity.experiment_status || experiment?.experiment_status,
      created_at: identity.created_at || experiment?.created_at, completed_at: identity.completed_at || experiment?.completed_at,
      artifact_metadata: identity.artifact_metadata || experiment?.metadata?.artifact_metadata || {},
    },
    calls: safeCalls,
    runtimes, evaluations: evaluations.map(item => ({ id: item.id, evaluation: item.evaluation, created_at: item.created_at, updated_at: item.updated_at })),
    artifact,
    comparison: groupExperiments.map(item => {
      const itemCalls = groupCalls.filter(call => call.experiment_id === item.experiment_id);
      const itemRuntime = groupRuntimes.filter(record => record.experiment_id === item.experiment_id);
      const itemEvaluation = groupEvaluations.find(record => record.experiment_id === item.experiment_id)?.evaluation || null;
      const sum = field => itemCalls.length && itemCalls.every(call => numeric(call[field]) !== null)
        ? itemCalls.reduce((total, call) => total + numeric(call[field]), 0) : null;
      const fps = itemRuntime.map(record => numeric(record.average_fps)).filter(value => value !== null);
      return {
        experiment_id: item.experiment_id, job_id: item.job_id, revision_id: item.revision_id,
        parent_revision_id: item.parent_revision_id, attempt_number: item.attempt_number,
        creation_mode: item.creation_mode, status: item.experiment_status,
        created_at: item.created_at, completed_at: item.completed_at,
        artifact_metadata: item.metadata?.artifact_metadata || {},
        metrics: {
          generation_time_ms: (() => { const start=Date.parse(item.metadata?.generation_started_at || ''); const end=Date.parse(item.completed_at || ''); return Number.isFinite(start)&&Number.isFinite(end)?Math.max(0,end-start):null; })(),
          ai_call_time_ms: sum('duration_ms'), input_tokens: sum('input_tokens'),
          output_tokens: sum('output_tokens'), api_cost: sum('api_cost'),
          average_fps: fps.length ? fps.reduce((a, b) => a + b, 0) / fps.length : null,
          draw_calls: itemRuntime.map(record => numeric(record.draw_calls)).find(value => value !== null) ?? null,
          triangles: itemRuntime.map(record => numeric(record.triangles)).find(value => value !== null) ?? null,
          scene_object_count: itemRuntime.map(record => numeric(record.scene_object_count)).find(value => value !== null) ?? null,
          runtime_status: itemRuntime.some(record => record.runtime_status === 'first_render_succeeded') ? 'success' : itemRuntime.length ? itemRuntime[0].runtime_status : 'not_observed',
          overall_quality: itemEvaluation?.scores?.overall_quality ?? null,
          error_count: itemRuntime.reduce((total, record) => total + (Array.isArray(record.errors) ? record.errors.length : 0), 0)
        }
      };
    }).sort((a, b) => (a.attempt_number || 0) - (b.attempt_number || 0))
  };
}

module.exports = { TABLES, callObservationState, computeSummary, filterRows, loadV5BenchmarkDetail, loadV5Benchmarks, makeListRow };
