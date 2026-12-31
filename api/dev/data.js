'use strict';

const { sendJson, requestOriginIsValid } = require('../_lib/http');
const { verifySession } = require('../_lib/dev-auth');
const crypto = require('node:crypto');
const db = require('../_lib/supabase-admin');
const storage = require('../_lib/media-db');
const { selectRows, mutateRows } = db;
const { loadBusinessAnalytics } = require('../_lib/business-analytics');
const { loadStudioMedia } = require('../_lib/developer-v2-media');
const { loadV2Media } = require('../_lib/developer-v2-media');
const { loadV5Benchmarks, loadV5BenchmarkDetail } = require('../_lib/developer-v5-benchmark');
const { createCloudBenchmarkStore, sanitizeEvaluation } = require('../_lib/interactive-v5/cloud/benchmark-store');
const { sanitizeRuntimeSession } = require('../_lib/interactive-v5/benchmark-analytics/runtime-record');
const { createCloudArtifactStore } = require('../_lib/interactive-v5/html-media-builder-ai/cloud-artifact-store');
const { RUNTIME_CSP, instrumentRuntimeHtml, runtimeCspForHost } = require('../_lib/interactive-v5/html-media-builder-ai/runtime-preview');
const handleV5Preview = require('../_lib/developer-v5-preview').createDeveloperV5PreviewHandler({
  sessionCheck: verifySession, database: db, objectStorage: storage
});

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ISSUE_REPORT_FIELDS = 'id,reporter_id,category,message,page_url,browser_info,status,created_at,updated_at';
const LEGACY_ISSUE_REPORT_FIELDS = 'id,reporter_id,message,page_url,browser_info,status,created_at,updated_at';

function normalize(value, maxLength = 120) {
  return String(value || '').trim().toLocaleLowerCase('th-TH').slice(0, maxLength);
}

function reportCategory(report) {
  const legacyCategory = String(report.browser_info || '').match(/feedback-category:(issue|feature)/)?.[1];
  if (legacyCategory) return legacyCategory;
  return report.category === 'feature' ? 'feature' : 'issue';
}

function queryValue(value) {
  return Array.isArray(value) ? String(value[0] || '') : String(value || '');
}

function validId(value) {
  return ID.test(queryValue(value));
}

async function loadV5Artifact(teacherId, jobId, artifactId) {
  const [row] = await selectRows('interactive_v5_tasks', {
    select: 'state',
    filters: { teacher_id: `eq.${teacherId}`, 'state->jobs': `cs.${JSON.stringify([{ id: jobId }])}` },
    limit: 1
  });
  const job = (row?.state?.jobs || []).find(item => item?.id === jobId && item?.state === 'succeeded' && item?.artifact_id === artifactId);
  if (!job) return null;
  return createCloudArtifactStore({ storage, teacherId }).getValidated(artifactId);
}

async function loadReportRows() {
  const options = { order: 'created_at.desc', limit: 500 };
  try {
    const rows = await selectRows('issue_reports', { ...options, select: ISSUE_REPORT_FIELDS });
    return rows
      .filter(report => !String(report.page_url || '').startsWith('developer-'))
      .map(report => ({ ...report, category: reportCategory(report) }));
  } catch (error) {
    if (error.code !== 'DATABASE_REQUEST_FAILED') throw error;
    const rows = await selectRows('issue_reports', { ...options, select: LEGACY_ISSUE_REPORT_FIELDS });
    return rows
      .filter(report => !String(report.page_url || '').startsWith('developer-'))
      .map(report => ({ ...report, category: reportCategory(report) }));
  }
}

function filterReports(rows, query) {
  const category = normalize(query.category, 30);
  const status = normalize(query.status, 30);
  const search = normalize(query.q, 100);
  return rows.filter(row => {
    if (category && row.category !== category) return false;
    if (status && row.status !== status) return false;
    if (!search) return true;
    return normalize(row.message, 4000).includes(search);
  });
}

async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return sendJson(res, 405, { error: 'method_not_allowed' });
  if (req.method === 'POST' && !requestOriginIsValid(req)) return sendJson(res, 403, { error: 'invalid_origin' });
  const session = verifySession(req);
  if (!session.ok) return sendJson(res, 401, { error: 'authentication_required' });

  try {
    const resource = normalize(req.query.resource || 'overview', 30);
    if (resource === 'news') return require('../_lib/news-page').developerNews(req, res);
    if (req.method === 'GET' && resource === 'v5-preview') return handleV5Preview(req, res);
    if (req.method === 'POST' && resource === 'v5-evaluation') {
      const body = readBody(req);
      const task = await findV5Job(body.job_id);
      const experimentId = task?.job?.benchmark?.experiment_id;
      if (!task || !task.job.benchmark?.enabled || !experimentId) return sendJson(res, 404, { error: 'benchmark_data_not_found' });
      const experiments = await selectRows('interactive_v5_benchmark_experiments', { select: 'experiment_id', filters: { teacher_id: `eq.${task.teacher_id}`, experiment_id: `eq.${experimentId}` }, limit: 1 });
      if (!experiments.length) return sendJson(res, 404, { error: 'benchmark_data_not_found' });
      const evaluation = sanitizeEvaluation(body.evaluation || {});
      const evaluatorKey = crypto.createHash('sha256').update(String(session.claims.nonce || '')).digest('hex');
      const rows = await mutateRows('interactive_v5_benchmark_evaluations', 'POST', {
        query: { on_conflict: 'experiment_id,evaluator_key' },
        prefer: 'resolution=merge-duplicates,return=representation',
        body: {
          id: crypto.randomUUID(), experiment_id: experimentId,
          teacher_id: task.teacher_id, evaluator_key: evaluatorKey,
          evaluation, updated_at: new Date().toISOString()
        }
      });
      return sendJson(res, 200, { saved: true, evaluation: rows?.[0]?.evaluation || evaluation });
    }
    if (req.method === 'POST' && resource === 'v5-runtime-telemetry') {
      const body = readBody(req);
      const task = await findV5Job(body.job_id);
      const job = task?.job;
      if (!job?.benchmark?.enabled) return sendJson(res, 404, { error: 'benchmark_data_not_found' });
      const runtime = sanitizeRuntimeSession(body, {
        experimentId: job.benchmark.experiment_id, jobId: job.id,
        revisionId: job.benchmark.revision_id || null
      });
      const benchmarkStore = createCloudBenchmarkStore({ db, storage, teacherId: task.teacher_id });
      await benchmarkStore.saveRuntimeSession(job.benchmark.experiment_id, runtime);
      return sendJson(res, 200, { saved: true, runtime_session_id: runtime.runtime_session_id });
    }
    if (req.method !== 'GET') return sendJson(res, 405, { error: 'method_not_allowed' });
    if (resource === 'business') return sendJson(res, 200, await loadBusinessAnalytics());
    if (resource === 'studio-media') return sendJson(res, 200, await loadStudioMedia());
    if (resource === 'v2-media') return sendJson(res, 200, await loadV2Media());
    if (resource === 'v5-benchmarks') return sendJson(res, 200, await loadV5Benchmarks(req.query));
    if (resource === 'v5-benchmark-detail') {
      const detail = await loadV5BenchmarkDetail(req.query.job_id);
      return detail ? sendJson(res, 200, detail) : sendJson(res, 404, { error: 'job_not_found' });
    }
    if (resource === 'studio-media-preview') {
      const teacherId = queryValue(req.query.teacher_id);
      const jobId = queryValue(req.query.job_id);
      const artifactId = queryValue(req.query.artifact_id);
      if (!validId(teacherId) || !validId(jobId) || !validId(artifactId)) return sendJson(res, 400, { error: 'invalid_preview' });
      if (!storage.configured()) return sendJson(res, 503, { error: 'storage_not_configured' });
      const artifact = await loadV5Artifact(teacherId, jobId, artifactId);
      if (!artifact?.html) return sendJson(res, 404, { error: 'preview_not_found' });
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('Content-Security-Policy', runtimeCspForHost(req.headers?.host, RUNTIME_CSP));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Referrer-Policy', 'no-referrer');
      return res.status(200).send(instrumentRuntimeHtml(artifact.html));
    }
    const reportRows = await loadReportRows();

    if (resource === 'overview') {
      const statuses = { new: 0, reviewing: 0, resolved: 0, closed: 0 };
      const categories = { issue: 0, feature: 0 };
      reportRows.forEach(report => {
        statuses[report.status] = (statuses[report.status] || 0) + 1;
        const category = report.category === 'feature' ? 'feature' : 'issue';
        categories[category] += 1;
      });
      return sendJson(res, 200, {
        total: reportRows.length,
        statuses,
        categories,
        recent: reportRows.slice(0, 8)
      });
    }

    if (resource === 'reports') {
      const filtered = filterReports(reportRows, req.query);
      return sendJson(res, 200, { total: filtered.length, rows: filtered });
    }

    if (resource === 'table') {
      const table = normalize(req.query.table, 40);
      if (table !== 'issue_reports') return sendJson(res, 400, { error: 'table_not_allowed' });
      return sendJson(res, 200, {
        table,
        readOnly: true,
        total: reportRows.length,
        rows: reportRows.slice(0, 200)
      });
    }

    if (resource === 'billing') {
      const teachers = await selectRows('teacher_profiles', { select: 'teacher_id,email,subscription_status,paid_until,updated_at', order: 'updated_at.desc', limit: 2000 });
      const orders = await selectRows('payment_orders', { select: 'id,teacher_id,plan_id,amount_satang,status,gateway,gateway_charge_id,paid_at,created_at', order: 'created_at.desc', limit: 2000 });
      const now = Date.now();
      const paidOrders = orders.filter(row => row.status === 'paid');
      return sendJson(res, 200, {
        totalTeachers: teachers.length,
        activeTeachers: teachers.filter(row => row.subscription_status !== 'expired' && (!row.paid_until || new Date(row.paid_until).getTime() >= now)).length,
        expiredTeachers: teachers.filter(row => row.subscription_status === 'expired' || (row.paid_until && new Date(row.paid_until).getTime() < now)).length,
        paidOrders: paidOrders.length,
        paidAmountSatang: paidOrders.reduce((total, row) => total + Number(row.amount_satang || 0), 0),
        rows: teachers,
        orders
      });
    }

    return sendJson(res, 400, { error: 'unknown_resource' });
  } catch (error) {
    const status = error.status || (['SUPABASE_NOT_CONFIGURED', 'DATABASE_REQUEST_FAILED'].includes(error.code) ? 503 : 502);
    return sendJson(res, status, { error: error.code || 'database_unavailable' });
  }
}

function readBody(req) {
  let body = req.body || {};
  if (typeof body === 'string') {
    if (Buffer.byteLength(body) > 30000) throw Object.assign(new Error('body_too_large'), { code: 'body_too_large', status: 413 });
    try { body = JSON.parse(body); } catch (_) { throw Object.assign(new Error('invalid_json'), { code: 'invalid_json', status: 400 }); }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body) || Buffer.byteLength(JSON.stringify(body)) > 30000) {
    throw Object.assign(new Error('invalid_body'), { code: 'invalid_body', status: 400 });
  }
  return body;
}

async function findV5Job(jobId) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(jobId || ''))) return null;
  const rows = await selectRows('interactive_v5_tasks', {
    select: 'id,teacher_id,state', filters: { 'state->jobs': `cs.${JSON.stringify([{ id: jobId }])}` }, limit: 1
  });
  const task = rows[0];
  const job = (Array.isArray(task?.state?.jobs) ? task.state.jobs : []).find(item => item.id === jobId);
  return task && job ? { ...task, job } : null;
}

module.exports = handler;
