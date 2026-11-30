'use strict';

const { verifySession } = require('./dev-auth');
const db = require('./supabase-admin');
const storage = require('./media-db');
const { createTaskStore } = require('./interactive-v5/cloud/task-store');
const { createCloudArtifactStore } = require('./interactive-v5/html-media-builder-ai/cloud-artifact-store');
const { createPreviewTickets } = require('./interactive-v5/cloud/preview-tickets');

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function previewDocument(jobId, ticketId) {
  const job = JSON.stringify(jobId);
  const ticket = JSON.stringify(ticketId);
  return `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>ClassKru V5 Runtime Benchmark</title><style>*{box-sizing:border-box}body{margin:0;background:#07111f;color:#eef6ff;font:15px/1.5 system-ui,sans-serif}.bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;background:#0e1c2c}.status{color:#50d4c8}iframe{display:block;width:100%;height:calc(100vh - 48px);border:0;background:#fff}</style></head><body><header class="bar"><strong>ClassKru Studio V5 · Runtime Benchmark</strong><span id="status" class="status">กำลังเปิด Runtime และเก็บผล 15 วินาที…</span></header><iframe id="runtime" title="V5 Runtime Preview" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe><script>
(() => {
  'use strict';
  const jobId = ${job}, ticketId = ${ticket}, frame = document.getElementById('runtime'), status = document.getElementById('status');
  let submitted = false;
  window.addEventListener('message', async event => {
    const data = event.data;
    if (event.source !== frame.contentWindow || event.origin !== 'null' || !data || data.channel !== 'classkru.runtime-benchmark.v1' || data.type !== 'runtime.completed' || data.job_id !== jobId || !data.runtime_session_id || submitted) return;
    const extra = data.extra && typeof data.extra === 'object' ? data.extra : {};
    const payload = { experiment_id: data.experiment_id, job_id: data.job_id, runtime_session_id: data.runtime_session_id, runtime_status: extra.runtime_status, fallback_status: extra.fallback_status, metrics: extra.metrics, errors: extra.errors };
    if (JSON.stringify(payload).length > 28000) return;
    submitted = true;
    status.textContent = 'Runtime วัดเสร็จ กำลังบันทึกผล…';
    try {
      const response = await fetch('/api/dev/data?resource=v5-runtime-telemetry', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), keepalive: true });
      status.textContent = response.ok ? 'บันทึกผล Runtime แล้ว · ' + (payload.runtime_status || 'unknown') : 'วัดผลแล้ว แต่บันทึกไม่สำเร็จ';
    } catch (_) { status.textContent = 'วัดผลแล้ว แต่เชื่อมต่อเพื่อบันทึกไม่ได้'; }
  });
  frame.src = '/api/v5/preview/' + encodeURIComponent(ticketId);
})();
</script></body></html>`;
}

function createDeveloperV5PreviewHandler({ sessionCheck = verifySession, database = db, objectStorage = storage, send = (res, status, html) => res.status(status).send(html) } = {}) {
  const taskStoreForTeacher = teacherId => createTaskStore({ db: database, teacherId });
  const artifactStoreForTeacher = teacherId => createCloudArtifactStore({ storage: objectStorage, teacherId });
  const tickets = createPreviewTickets({
    storage: objectStorage,
    artifactStoreForTeacher,
    previewAllowed: async (teacherId, jobId, artifactId) => {
      const row = await taskStoreForTeacher(teacherId).findByJobId(jobId);
      return Boolean(row && !row.state.deletion_pending && row.state.jobs?.some(job => job.id === jobId && job.state === 'succeeded' && job.artifact_id === artifactId));
    },
    benchmarkForJob: async (teacherId, jobId) => {
      const row = await taskStoreForTeacher(teacherId).findByJobId(jobId);
      return row?.state?.jobs?.find(job => job.id === jobId && job.benchmark?.enabled)?.benchmark || null;
    }
  });
  return async function handler(req, res) {
    if (req.method !== 'GET') return send(res, 405, 'Method not allowed');
    if (!sessionCheck(req).ok) return send(res, 401, 'Authentication required');
    const jobId = String(req.query?.job_id || '');
    if (!ID.test(jobId)) return send(res, 404, 'Preview not found');
    try {
      const rows = await database.selectRows('interactive_v5_tasks', {
        select: 'id,teacher_id,state', filters: { 'state->jobs': `cs.${JSON.stringify([{ id: jobId }])}` }, limit: 1
      });
      const task = rows[0];
      const job = task?.state?.jobs?.find(item => item.id === jobId);
      if (!task || !job || job.state !== 'succeeded' || !job.artifact_id) return send(res, 404, 'Preview not found');
      const ticket = await tickets.issue(task.teacher_id, job.artifact_id, jobId);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; sandbox allow-scripts allow-same-origin");
      return send(res, 200, previewDocument(jobId, ticket.id));
    } catch (_) {
      return send(res, 404, 'Preview not found');
    }
  };
}

module.exports = { createDeveloperV5PreviewHandler, previewDocument };
