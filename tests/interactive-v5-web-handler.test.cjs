'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createInteractiveV5Handler } = require('../api/_lib/interactive-v5/web-handler');
const { RUNTIME_CSP, createRuntimePreviewService, instrumentRuntimeHtml, runtimeCspForHost } = require('../api/_lib/interactive-v5/html-media-builder-ai/runtime-preview');

function response() {
  return {
    statusCode: 200,
    headers: {},
    payload: null,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(value) { this.statusCode = value; return this; },
    json(value) { this.payload = value; return this; },
    send(value) { this.payload = value; return this; }
  };
}

function request(path, method = 'GET') { return { method, query: { path }, headers: {} }; }

test('V5 landing reset and saved-work controls do not remain locked by a stale task state', () => {
  const clientScript = fs.readFileSync(path.join(__dirname, '..', 'v5.js'), 'utf8');
  const showHome = clientScript.slice(clientScript.indexOf('function showHome('), clientScript.indexOf('async function continueLast('));
  const library = clientScript.slice(clientScript.indexOf('async function refreshLibrary('), clientScript.indexOf('function openLibrary('));
  const developerAccess = clientScript.slice(clientScript.indexOf('async function refreshDeveloperAccess('), clientScript.indexOf('function closeDeveloperDialogs('));

  assert.doesNotMatch(showHome, /dataset\.view === 'landing'\) \{ window\.scrollTo\(0, 0\); return; \}/);
  assert.match(showHome, /state\.conversation = null; state\.job = null; state\.previewJob = null;/);
  assert.match(showHome, /renderBrief\(null\); renderBuildStatus\(null\);/);
  assert.match(developerAccess, /api\('\/api\/local\/v5\/developer-access'\)/);
  assert.doesNotMatch(developerAccess, /api\/dev\/auth/);
  assert.doesNotMatch(library, /edit\.addEventListener\('click', async \(\) => \{\s*if \(state\.busy\) return;/);
  assert.match(library, /edit\.textContent = 'กำลังเปิด…';/);
  assert.match(library, /#library-status'\)\.textContent = `\$\{isConversationOnly/);
});

test('V5 web gateway stays disabled until its explicit feature flag is enabled', async () => {
  let authenticated = false;
  const handler = createInteractiveV5Handler({ env: {}, authenticate: async () => { authenticated = true; return { id: 'teacher' }; } });
  const res = response();
  await handler(request('status'), res);
  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.payload, { error: 'interactive_v5_not_enabled' });
  assert.equal(authenticated, false);
});

test('V5 status requires an authenticated, same-origin request and reports server-side readiness only', async () => {
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true', OPENROUTER_API_KEY: 'server-key' },
    authenticate: async () => ({ id: 'teacher-id' }),
    originIsValid: () => true,
    checkDatabase: async () => true,
    storageIsReady: () => true
  });
  const res = response();
  await handler(request('status'), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.payload, {
    mode: 'live', show_task_usage: false,
    conversation_configured: true, architect_configured: true, builder_configured: true,
    ai_configured: true, database_ready: true, storage_ready: true, ready: true
  });
});

test('V5 reports developer controls from the authenticated ClassKru developer account', async () => {
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true' },
    authenticate: async () => ({ id: 'developer-id', email: 'CLASSKRU.DEV@GMAIL.COM' }),
    originIsValid: () => true,
    storageIsReady: async () => false,
    servicesForTeacher: async () => { throw new Error('developer-access check must not depend on Storage'); }
  });
  const res = response();
  await handler(request('developer-access'), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.payload, { developer: true });
  assert.equal(res.headers['cache-control'], 'no-store, private');
});

test('V5 developer access endpoint does not expose controls to ordinary accounts', async () => {
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true' },
    authenticate: async () => ({ id: 'teacher-id', email: 'teacher@example.com' }),
    originIsValid: () => true
  });
  const res = response();
  await handler(request('developer-access'), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.payload, { developer: false });
});

test('V5 settings APIs reject ordinary accounts before loading settings', async () => {
  let servicesCreated = false;
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true' },
    authenticate: async () => ({ id: 'teacher-id', email: 'teacher@example.com' }),
    originIsValid: () => true,
    storageIsReady: async () => true,
    servicesForTeacher: async () => { servicesCreated = true; throw new Error('ordinary account must be rejected first'); }
  });
  const res = response();
  await handler(request('model-settings'), res);
  assert.equal(res.statusCode, 403);
  assert.deepEqual(res.payload, { error: 'developer_access_required' });
  assert.equal(res.headers['cache-control'], 'no-store, private');
  assert.equal(servicesCreated, false);
});

test('V5 settings APIs allow the configured developer account', async () => {
  const models = { conversation: 'conversation-model', architect: 'architect-model', builder: 'builder-model' };
  const defaults = { conversation: 'default-conversation', architect: 'default-architect', builder: 'default-builder' };
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true' },
    authenticate: async () => ({ id: 'developer-id', email: 'classkru.dev@gmail.com' }),
    originIsValid: () => true,
    storageIsReady: async () => true,
    servicesForTeacher: async () => ({ settings: { getModels: async () => models, defaults: () => defaults } })
  });
  const res = response();
  await handler(request('model-settings'), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.payload, { models, default_models: defaults });
});

test('V5 gateway rejects an invalid origin before accessing account data', async () => {
  let authenticated = false;
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true' },
    originIsValid: () => false,
    authenticate: async () => { authenticated = true; return { id: 'teacher-id' }; }
  });
  const res = response();
  await handler(request('status'), res);
  assert.equal(res.statusCode, 403);
  assert.deepEqual(res.payload, { error: 'invalid_origin' });
  assert.equal(authenticated, false);
});

test('V5 status fails readiness when its Supabase migration is missing without exposing database details', async () => {
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true', OPENROUTER_API_KEY: 'server-key' },
    authenticate: async () => ({ id: 'teacher-id' }),
    originIsValid: () => true,
    checkDatabase: async () => { throw new Error('relation public.interactive_v5_tasks does not exist'); },
    storageIsReady: () => true
  });
  const res = response();
  await handler(request('status'), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.payload.database_ready, false);
  assert.equal(res.payload.ready, false);
  assert.equal(JSON.stringify(res.payload).includes('does not exist'), false);
});

test('V5 status fails readiness when the configured Storage bucket is missing or unsafe without exposing details', async () => {
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true', OPENROUTER_API_KEY: 'server-key' },
    authenticate: async () => ({ id: 'teacher-id' }),
    originIsValid: () => true,
    checkDatabase: async () => true,
    storageIsReady: async () => { throw Object.assign(new Error('private storage diagnostic'), { code: 'storage_bucket_unsafe' }); }
  });
  const res = response();
  await handler(request('status'), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.payload.storage_ready, false);
  assert.equal(res.payload.ready, false);
  assert.equal(JSON.stringify(res.payload).includes('private storage diagnostic'), false);
});

test('V5 blocks non-status API requests when async Storage readiness is false', async () => {
  let servicesCreated = false;
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true' },
    authenticate: async () => ({ id: 'teacher-id', email: 'classkru.dev@gmail.com' }),
    originIsValid: () => true,
    storageIsReady: async () => false,
    servicesForTeacher: async () => { servicesCreated = true; throw new Error('services must not be created'); }
  });
  const res = response();
  await handler(request('model-settings'), res);
  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.payload, { error: 'storage_not_configured' });
  assert.equal(servicesCreated, false);
});

test('V5 developer can disable Benchmark Mode when Storage is unavailable', async () => {
  let savedValue = null;
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true' },
    authenticate: async () => ({ id:'developer-id', email:'classkru.dev@gmail.com' }),
    originIsValid: () => true,
    storageIsReady: async () => false,
    servicesForTeacher: async () => ({ settings:{ saveBenchmarkMode:async enabled => { savedValue=enabled; return enabled; } } })
  });
  const req = { ...request('benchmark-mode','POST'), body:{ enabled:false } };
  const res = response();
  await handler(req,res);
  assert.equal(res.statusCode,200);
  assert.deepEqual(res.payload,{ enabled:false });
  assert.equal(savedValue,false);
});

test('V5 serves the pinned Three.js module with anonymous CORS for sandboxed previews', async () => {
  let authenticated = false;
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true' },
    authenticate: async () => { authenticated = true; return { id: 'teacher-id' }; }
  });
  const res = response();
  await handler(request('three'), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['access-control-allow-origin'], '*');
  assert.match(res.headers['content-type'], /^text\/javascript/);
  assert.match(res.payload, /three\.core\.js/);
  assert.equal(authenticated, false);
});

test('V5 sandbox CSP allows only its exact ClassKru or project Vercel origin for Three.js modules', () => {
  const productionPolicy = runtimeCspForHost('www.classkru.com:443');
  assert.match(productionPolicy, /script-src 'unsafe-inline' 'self' https:\/\/www\.classkru\.com/);
  assert.match(productionPolicy, /connect-src 'none'/);
  assert.match(productionPolicy, /sandbox allow-scripts/);

  const previewPolicy = runtimeCspForHost('classkru-git-main-classkru-dev.vercel.app');
  assert.match(previewPolicy, /https:\/\/classkru-git-main-classkru-dev\.vercel\.app/);
  assert.equal(runtimeCspForHost('attacker.example'), RUNTIME_CSP);
});

test('runtime preview adds privacy-safe diagnostics before artifact scripts without loosening its sandbox', async () => {
  const artifactHtml = '<!doctype html><html><head><title>Preview</title></head><body><script>throw new Error("private artifact detail")</script></body></html>';
  const runtime = createRuntimePreviewService({
    artifactStore: { getValidated: async () => ({ id: 'artifact-1', html: artifactHtml }) }
  });
  const preview = await runtime.loadPreview('artifact-1');
  assert.ok(preview.html.indexOf('data-v5-runtime-diagnostics') < preview.html.indexOf('<script>throw'));
  assert.match(preview.html, /unhandledrejection/);
  assert.match(preview.html, /securitypolicyviolation/);
  assert.match(preview.html, /webgl_context_unavailable/);
  assert.match(preview.html, /isExternalExtensionError/);
  assert.ok(preview.html.includes('-extension:\\/\\/'));
  assert.doesNotMatch(preview.html, /report\([^)]*(?:event\.message|reason\.message)/);
  assert.doesNotMatch(preview.html, /panel\.textContent[^;]*(?:event\.message|reason\.message)/);
  assert.equal(preview.content_security_policy, RUNTIME_CSP);
  assert.equal(preview.iframe_sandbox, 'allow-scripts');
  assert.equal(preview.html.includes('private artifact detail'), true);
});

test('runtime diagnostics are not duplicated and support fragments without a head element', () => {
  const instrumented = instrumentRuntimeHtml('<body><main>Preview</main></body>');
  assert.ok(instrumented.indexOf('<body>') < instrumented.indexOf('data-v5-runtime-diagnostics'));
  assert.equal(instrumentRuntimeHtml(instrumented), instrumented);
});

test('V5 returns 401 with the default Supabase authenticator and no bearer token', async () => {
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true' }, originIsValid: () => true
  });
  const res = response();
  await handler(request('status'), res);
  assert.equal(res.statusCode, 401);
  assert.deepEqual(res.payload, { error: 'authentication_required' });
});

test('teachers can submit reviews with the server session identity and cannot read all reviews', async () => {
  let submitted;
  let listed = false;
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true' }, originIsValid: () => true,
    authenticate: async () => ({ id: 'teacher-id', email: 'Teacher@Example.com' }),
    reviewStore: {
      submit: async value => { submitted = value; return { saved: true, id: 'review-id', created_at: '2026-12-29T12:00:00Z' }; },
      list: async () => { listed = true; return []; }
    }
  });
  const post = { ...request('reviews', 'POST'), body: { message: '  ใช้งานดี  ', teacher_id: 'forged', email: 'forged@example.com', created_at: '2000-01-01' } };
  const saved = response();
  await handler(post, saved);
  assert.equal(saved.statusCode, 201);
  assert.deepEqual(submitted, { teacherId: 'teacher-id', email: 'Teacher@Example.com', message: '  ใช้งานดี  ' });

  const get = response();
  await handler(request('reviews'), get);
  assert.equal(get.statusCode, 403);
  assert.deepEqual(get.payload, { error: 'developer_access_required' });
  assert.equal(listed, false);
});

test('only an authenticated ClassKru developer can read review records', async () => {
  const reviews = [{ id: 'r1', email: 'teacher@example.com', message: 'ดีมาก', created_at: '2026-12-29T12:00:00Z' }];
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true' }, originIsValid: () => true,
    authenticate: async () => ({ id: 'developer-id', email: 'classkru.dev@gmail.com' }),
    reviewStore: { list: async () => reviews }
  });
  const res = response();
  await handler(request('reviews'), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.payload, { reviews });
  assert.match(res.headers['cache-control'], /no-store/);
});

test('quota reset uses the authenticated developer identity and ignores caller-supplied account IDs', async () => {
  let resetArgs;
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true' }, originIsValid: () => true,
    authenticate: async () => ({ id: 'developer-id', email: 'classkru.dev@gmail.com' }),
    resetMonthlyQuota: async args => { resetArgs = args; return { ok: true, affected_accounts: 1 }; }
  });
  const req = { ...request('quota/reset', 'POST'), body: { scope: 'account', teacher_id: 'forged-id' } };
  const res = response();
  await handler(req, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(resetArgs, { p_teacher: 'developer-id', p_actor: 'developer-id', p_scope: 'account' });
  assert.equal(res.payload.reset.affected_accounts, 1);
});

test('ordinary teachers cannot invoke either quota reset scope', async () => {
  let resetCalled = false;
  const handler = createInteractiveV5Handler({
    env: { INTERACTIVE_V5_WEB_ENABLED: 'true' }, originIsValid: () => true,
    authenticate: async () => ({ id: 'teacher-id', email: 'teacher@example.com' }),
    resetMonthlyQuota: async () => { resetCalled = true; return { ok: true }; }
  });
  const res = response();
  await handler({ ...request('quota/reset', 'POST'), body: { scope: 'all' } }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(resetCalled, false);
});
