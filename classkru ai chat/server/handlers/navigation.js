'use strict';

const fs = require('node:fs');
const { authenticatedUser } = require('../../../api/_lib/supabase-user');
const { sendJson, parseBody, requestOriginIsValid } = require('../../../api/_lib/http');
const navigation = require('../lib/navigation');
const briefs = require('../lib/brief-store');
const openrouter = require('../lib/openrouter');
const cloudSettings = require('../lib/cloud-model-settings');
const { isClassKruMediaDeveloper } = require('../../../api/_lib/classkru-developers');
const requests = new Map();
const crypto = require('node:crypto');

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const actionIds = new Set(navigation.registry.map(entry => entry.id));
const executionResults = new Set(['navigated', 'blocked', 'failed']);
const modelIdPattern = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\/[a-zA-Z0-9][a-zA-Z0-9._:-]*$/;

function resolveModelId(brief, env) {
  const settingsPathEnv = brief.config.modelSettingsPathEnv;
  const settingsPath = settingsPathEnv ? String(env[settingsPathEnv] || '') : '';
  const settingsRole = String(brief.config.modelSettingsRole || 'conversation');
  if (settingsPath) {
    try {
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      const selected = settings?.[settingsRole];
      if (typeof selected === 'string' && modelIdPattern.test(selected)) return selected;
    } catch (_) {}
  }
  return String(env[brief.config.modelEnv] || env[brief.config.fallbackModelEnv] || '');
}

function logRecord(logger, record) {
  try { logger(JSON.stringify(record)); } catch (_) {}
}
function cleanUsage(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const output = {};
  for (const key of ['prompt_tokens', 'completion_tokens', 'total_tokens', 'cost']) {
    if (value[key] == null || value[key] === '') continue;
    const number = Number(value[key]);
    if (Number.isFinite(number) && number >= 0) output[key] = number;
  }
  return Object.keys(output).length ? output : null;
}

function combineUsage(values) {
  const clean = values.map(cleanUsage).filter(Boolean);
  if (!clean.length) return null;
  const output = {};
  for (const key of ['prompt_tokens', 'completion_tokens', 'total_tokens', 'cost']) {
    const present = clean.map(value => value[key]).filter(Number.isFinite);
    if (present.length) output[key] = present.reduce((sum, value) => sum + value, 0);
  }
  return Object.keys(output).length ? output : null;
}

function expectedToolForAnswer(answer) {
  if (answer.readIntent) return { kind: 'classroom_read', intent: answer.readIntent };
  if (answer.action) return { kind: 'navigation_result', target: answer.action.target };
  return null;
}

function continuationSigningKey(env, explicitSecret = '') {
  const secret = String(explicitSecret || env.CLASSKRU_AI_NAV_CONTINUATION_SECRET
    || env.CLASSKRU_AI_NAV_OPENROUTER_API_KEY || env.OPENROUTER_API_KEY || '');
  return secret ? crypto.createHash('sha256').update('classkru-ai-continuation:v1\0').update(secret).digest() : null;
}

function cleanExpectedTool(value) {
  if (value == null) return null;
  if (value.kind === 'navigation_result' && actionIds.has(value.target)
    && Object.keys(value).sort().join(',') === 'kind,target') return { kind: 'navigation_result', target: value.target };
  if (value.kind === 'classroom_read' && Object.keys(value).sort().join(',') === 'intent,kind') {
    return { kind: 'classroom_read', intent: navigation.validateReadIntent(value.intent) };
  }
  throw Object.assign(new Error('invalid_continuation'), { code: 'invalid_continuation' });
}

function signContinuation({ userId, conversationId, versionId, modelId, provider, expectedTool }, key, now = Date.now) {
  if (!key || !modelIdPattern.test(String(modelId || ''))) throw Object.assign(new Error('provider_not_configured'), { code: 'provider_not_configured' });
  const issuedAt = Math.floor(now() / 1000);
  const payload = {
    v: 1, sub: String(userId), cid: String(conversationId), versionId: String(versionId),
    modelId: String(modelId), provider: String(provider), expectedTool: cleanExpectedTool(expectedTool),
    iat: issuedAt, exp: issuedAt + 1800
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', key).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

function verifyContinuation(token, key, { userId, conversationId, now = Date.now } = {}) {
  const fail = code => { throw Object.assign(new Error(code), { code }); };
  if (!key || typeof token !== 'string' || token.length > 4096) fail('invalid_continuation');
  const [encoded, signature, extra] = token.split('.');
  if (!encoded || !signature || extra !== undefined) fail('invalid_continuation');
  const expected = crypto.createHmac('sha256', key).update(encoded).digest();
  let received;
  try { received = Buffer.from(signature, 'base64url'); } catch (_) { fail('invalid_continuation'); }
  if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) fail('invalid_continuation');
  let payload;
  try { payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')); } catch (_) { fail('invalid_continuation'); }
  const keys = ['v', 'sub', 'cid', 'versionId', 'modelId', 'provider', 'expectedTool', 'iat', 'exp'];
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)
    || Object.keys(payload).sort().join(',') !== keys.sort().join(',')
    || payload.v !== 1 || payload.sub !== String(userId) || payload.cid !== String(conversationId)
    || typeof payload.versionId !== 'string' || !payload.versionId
    || !modelIdPattern.test(String(payload.modelId || ''))
    || !['openrouter', 'injected-test-provider'].includes(payload.provider)
    || !Number.isSafeInteger(payload.iat) || !Number.isSafeInteger(payload.exp)) fail('invalid_continuation');
  const stamp = Math.floor(now() / 1000);
  if (payload.exp <= stamp) fail('continuation_expired');
  if (payload.iat > stamp + 60 || payload.exp <= payload.iat || payload.exp - payload.iat > 1800) fail('invalid_continuation');
  return { ...payload, expectedTool: cleanExpectedTool(payload.expectedTool) };
}

function toolResultMatchesExpected(expected, result) {
  if (!expected || !result || result.kind !== expected.kind) return false;
  if (expected.kind === 'navigation_result') return result.target === expected.target;
  const intent = expected.intent;
  if (!intent || result.metric !== intent.metric) return false;
  const compatibleScopes = {
    selected_class: new Set(['selected_class', 'none']),
    requested_class: new Set(['requested_class', 'selected_class', 'none']),
    academic_year: new Set(['academic_year', 'none']),
    all_classes: new Set(['all_classes', 'none']),
    needs_clarification: new Set(['none'])
  };
  if (!compatibleScopes[intent.scope]?.has(result.scope)) return false;
  if (intent.grade && result.grade !== intent.grade) return false;
  if (intent.attendanceStatus && result.attendanceStatus !== intent.attendanceStatus) return false;
  if (intent.academicYear != null && result.academicYear !== intent.academicYear) return false;
  if (/^\d{4}-\d{2}-\d{2}$/u.test(intent.date) && result.date !== intent.date) return false;
  if (intent.date === 'clarify' && result.status !== 'clarification_required') return false;
  if (intent.granularity === 'lesson' && result.status !== 'unsupported') return false;
  return true;
}

function isIntermediateToolResult(result) {
  return result?.status === 'class_selection_required'
    || result?.status === 'room_ambiguous'
    || result?.status === 'clarification_required'
    || result?.kind === 'navigation_result' && result.status === 'blocked'
      && ['class_selection_required', 'room_ambiguous', 'class_required'].includes(result.reason);
}

function createHandler({ authenticate = authenticatedUser, originIsValid = requestOriginIsValid, provider, continuationSecret = '', isDeveloper = user => isClassKruMediaDeveloper(user?.email), env = process.env, now = Date.now, logger = record => console.info(record) } = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' });
    if (!originIsValid(req)) return sendJson(res, 403, { error: 'invalid_origin' });
    if (env.CLASSKRU_AI_NAV_ENABLED !== 'true') return sendJson(res, 503, { error: 'navigation_disabled' });
    const body = parseBody(req);
    try {
      if (Buffer.byteLength(typeof req.body === 'string' ? req.body : JSON.stringify(body)) > 32000) return sendJson(res, 413, { error: 'request_too_large' });
    } catch { return sendJson(res, 400, { error: 'invalid_request' }); }
    let user;
    try { user = await authenticate(req); } catch { return sendJson(res, 401, { error: 'authentication_required' }); }
    if (!user?.id) return sendJson(res, 401, { error: 'authentication_required' });
    const hasDeveloperAccess = Boolean(isDeveloper(user));
    if (body.event === 'execution') {
      if (!hasDeveloperAccess) return sendJson(res, 403, { error: 'developer_access_required' });
      if (!actionIds.has(body.action) || !executionResults.has(body.result)) return sendJson(res, 400, { error: 'invalid_execution_event' });
      logRecord(logger, { event: 'classkru_ai_navigation_execution', requestId: String(body.requestId || '').slice(0, 64), briefVersion: String(body.briefVersion || '').slice(0, 40), action: body.action, result: body.result });
      return sendJson(res, 200, { ok: true });
    }
    const signingKey = continuationSigningKey(env, continuationSecret);
    if (!signingKey) return sendJson(res, 503, { error: 'provider_not_configured' });
    const selectedProvider = provider ? 'injected-test-provider' : 'openrouter';
    const message = navigation.cleanTeacherText(body.message);
    if (message.length < 2 || message.length > 1000) return sendJson(res, 400, { error: 'invalid_message' });
    const mode = body.mode == null ? 'interpret' : String(body.mode);
    if (!['interpret', 'compose'].includes(mode)) return sendJson(res, 400, { error: 'invalid_ai_mode' });
    if ((mode === 'interpret' && Object.hasOwn(body, 'toolResult'))
      || (mode === 'compose' && !Object.hasOwn(body, 'toolResult'))) return sendJson(res, 400, { error: 'invalid_tool_result' });
    let catalog;
    try { catalog = briefs.catalog(); } catch { return sendJson(res, 503, { error: 'brief_unavailable' }); }
    const conversationId = typeof body.conversationId === 'string' && uuidPattern.test(body.conversationId)
      ? body.conversationId.toLowerCase() : body.conversationId ? '' : crypto.randomUUID();
    if (!conversationId) return sendJson(res, 400, { error: 'invalid_conversation' });
    let priorSession = null;
    if (body.continuationToken != null) {
      try { priorSession = verifyContinuation(body.continuationToken, signingKey, { userId: user.id, conversationId, now }); }
      catch (error) { return sendJson(res, 409, { error: error?.code === 'continuation_expired' ? 'continuation_expired' : 'invalid_continuation' }); }
      if (priorSession.provider !== selectedProvider) return sendJson(res, 409, { error: 'invalid_continuation' });
    }
    const requestedVersion = body.briefVersion ? String(body.briefVersion) : null;
    if (priorSession && requestedVersion && requestedVersion !== priorSession.versionId) return sendJson(res, 409, { error: 'brief_version_changed' });
    if (requestedVersion && !hasDeveloperAccess && requestedVersion !== catalog.activeVersion) return sendJson(res, 409, { error: 'active_version_changed' });
    if (requestedVersion && hasDeveloperAccess && !catalog.versions.some(version => version.id === requestedVersion)) return sendJson(res, 400, { error: 'invalid_brief_version' });
    let savedVersion = null;
    if (hasDeveloperAccess && cloudSettings.enabled(env) && !priorSession && !requestedVersion) {
      try { savedVersion = await cloudSettings.createStore().getBrief(user.id); }
      catch (_) { return sendJson(res, 503, { error: 'brief_settings_unavailable' }); }
    }
    const versionId = priorSession?.versionId || requestedVersion || (catalog.versions.some(item => item.id === savedVersion) ? savedVersion : catalog.activeVersion);
    let brief;
    try { brief = briefs.load(versionId); } catch { return sendJson(res, 400, { error: 'invalid_brief_version' }); }
    if (mode === 'compose' && brief.id !== 'v5') return sendJson(res, 400, { error: 'invalid_ai_mode' });
    let toolResult = null;
    if (mode === 'compose') {
      try { toolResult = navigation.cleanToolResult(body.toolResult); }
      catch { return sendJson(res, 400, { error: 'invalid_tool_result' }); }
      if (!priorSession?.expectedTool || !toolResultMatchesExpected(priorSession.expectedTool, toolResult)) {
        return sendJson(res, 409, { error: 'invalid_tool_result' });
      }
    }
    const stamp = now();
    const recent = (requests.get(user.id) || []).filter(time => stamp - time < 60000);
    if (recent.length >= 12) return sendJson(res, 429, { error: 'rate_limited' });
    recent.push(stamp);
    requests.set(user.id, recent);
    const context = navigation.cleanContext(body.context);
    const history = navigation.cleanHistory(body.history).slice(-Math.min(16, Number(brief.config.maxHistoryTurns) || 8));
    const requestId = crypto.randomUUID();
    const startedAt = now();
    const providerResults = [];
    let repairAttempted = false;
    let failureStage = 'provider';
    let modelId = priorSession?.modelId || resolveModelId(brief, env);
    if (!priorSession?.modelId && hasDeveloperAccess && cloudSettings.enabled(env)) {
      try { modelId = await cloudSettings.createStore().get(user.id) || modelId; }
      catch (_) { return sendJson(res, 503, { error: 'model_settings_unavailable' }); }
    }
    if (modelId && !modelIdPattern.test(modelId)) return sendJson(res, 503, { error: 'provider_not_configured' });
    const requestEnv = { ...env, [brief.config.modelEnv]: modelId };
    try {
      const callProvider = async repairAttempt => {
        let result;
        if (provider) {
          result = await provider(message, context, history, { brief, actionRegistry: navigation.registry, mode, toolResult, repairAttempt });
        } else if (env.CLASSKRU_AI_NAV_PROVIDER === 'openrouter') {
          result = await openrouter.respond({ message, context, history, brief, actionRegistry: navigation.registry, mode, toolResult, repairAttempt, env: requestEnv });
        } else {
          throw Object.assign(new Error('provider_not_configured'), { code: 'provider_not_configured' });
        }
        providerResults.push(result);
        return result;
      };
      const validateProviderResult = result => {
        failureStage = 'answer_schema';
        const answer = navigation.validateAnswer(result?.answer || result, { readSupport: brief.id === 'v5' && mode === 'interpret', compose: mode === 'compose' });
        if (brief.id === 'v5' && mode === 'interpret' && navigation.hasUnverifiedMetricCount(message, answer)) {
          throw Object.assign(new Error('invalid_ai_response'), { code: 'invalid_ai_response' });
        }
        if (mode === 'compose') {
          failureStage = 'grounded_compose';
          answer.reply = navigation.validateToolReply(answer.reply, toolResult);
        }
        return answer;
      };
      let result;
      let answer;
      try {
        result = await callProvider(false);
        answer = validateProviderResult(result);
      } catch (error) {
        const code = error?.code || error?.message;
        if (mode !== 'compose' || code !== 'invalid_ai_response') throw error;
        repairAttempted = true;
        failureStage = 'compose_repair';
        result = await callProvider(true);
        answer = validateProviderResult(result);
      }
      const usedModel = String(result?.modelId || modelId || 'unknown');
      const tokenUsage = combineUsage(providerResults.map(item => item?.usage));
      const usedProvider = String(result?.provider || (provider ? 'injected-test-provider' : 'openrouter'));
      const expectedTool = mode === 'interpret'
        ? expectedToolForAnswer(answer)
        : isIntermediateToolResult(toolResult) ? priorSession.expectedTool : null;
      const continuationToken = signContinuation({
        userId: user.id, conversationId, versionId, modelId,
        provider: selectedProvider, expectedTool
      }, signingKey, now);
      if (hasDeveloperAccess) logRecord(logger, { event: 'classkru_ai_navigation_request', requestId, briefVersion: brief.id, phase: mode, provider: usedProvider, modelId: usedModel, action: answer.action?.target || null, readMetric: answer.readIntent?.metric || null, actionValidation: 'accepted', composeRepairUsed: repairAttempted, latencyMs: Math.max(0, now() - startedAt), tokenUsage, errorType: null });
      return sendJson(res, 200, { ...answer, phase: mode, briefVersion: brief.id, conversationId, continuationToken, requestId, ...(hasDeveloperAccess ? { provider: usedProvider, modelId: usedModel, tokenUsage } : {}) });
    } catch (error) {
      const code = ['invalid_brief_version', 'action_not_allowed', 'invalid_ai_response', 'invalid_read_intent', 'invalid_tool_result', 'provider_timeout', 'provider_rate_limited', 'provider_not_configured'].includes(error?.code || error?.message)
        ? (error.code || error.message) : 'provider_unavailable';
      if (hasDeveloperAccess) logRecord(logger, { event: 'classkru_ai_navigation_request', requestId, briefVersion: brief.id, phase: mode, provider: provider ? 'injected-test-provider' : 'openrouter', modelId: modelId || 'unknown', action: null, readMetric: null, actionValidation: code === 'action_not_allowed' || code === 'invalid_read_intent' ? 'rejected' : 'not_available', composeRepairUsed: repairAttempted, failureStage, latencyMs: Math.max(0, now() - startedAt), tokenUsage: combineUsage(providerResults.map(item => item?.usage)), errorType: code });
      return sendJson(res, 502, { error: code });
    }
  };
}

module.exports = createHandler();
module.exports.createHandler = createHandler;
module.exports.cleanUsage = cleanUsage;
module.exports.resolveModelId = resolveModelId;
module.exports.toolResultMatchesExpected = toolResultMatchesExpected;
