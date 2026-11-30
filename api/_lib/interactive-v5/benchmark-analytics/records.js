'use strict';

const crypto = require('node:crypto');

const TEST_CATEGORIES = Object.freeze([
  'Visual Benchmark', 'Geometry Benchmark', 'Animation Benchmark',
  'Interaction Benchmark', 'Physics Benchmark', 'Performance Benchmark',
  'Game Benchmark', 'Runtime Stress Test', 'Custom Test'
]);

function nonNegativeNumber(value) {
  return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0
    ? Number(value)
    : null;
}

function contentHash(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function promptRecord(request, parameters = {}, includePayload = false) {
  const payload = {
    system_prompt: typeof request?.systemPrompt === 'string' ? request.systemPrompt : '',
    messages: Array.isArray(request?.messages) ? request.messages : []
  };
  const serialized = JSON.stringify(payload);
  const messagesByRole = {};
  const messageParts = payload.messages.map((message, index) => {
    const role = typeof message?.role === 'string' ? message.role : 'unknown';
    const content = typeof message?.content === 'string' ? message.content : JSON.stringify(message?.content ?? '');
    const sizeBytes = Buffer.byteLength(content, 'utf8');
    messagesByRole[role] = (messagesByRole[role] || 0) + sizeBytes;
    return { index, role, size_bytes:sizeBytes };
  });
  return {
    prompt_hash: contentHash(serialized),
    prompt_size_bytes: Buffer.byteLength(serialized, 'utf8'),
    prompt_parameters_hash: contentHash(JSON.stringify(parameters || {})),
    prompt_parts: {
      system_prompt_bytes: Buffer.byteLength(payload.system_prompt, 'utf8'),
      messages_by_role_bytes: messagesByRole,
      message_parts:messageParts,
      message_count: payload.messages.length
    },
    ...(includePayload ? { prompt_payload: payload } : {})
  };
}

function normalizeExperimentInput(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) input = {};
  const name = typeof input.test_name === 'string' ? input.test_name.trim().slice(0, 120) : '';
  const category = TEST_CATEGORIES.includes(input.test_category) ? input.test_category : 'Custom Test';
  return {
    test_name: name || 'Runtime Benchmark',
    test_category: category,
    capture_prompts: input.capture_prompts === true
  };
}

function createExperimentIdentity({
  input, idFactory = crypto.randomUUID, experimentId = null, groupId = null,
  attemptNumber = 1, creationMode = 'new', parentRevisionId = null,
  conversationId = null, jobId = null, mediaId = null, now = new Date().toISOString()
} = {}) {
  const normalized = normalizeExperimentInput(input);
  const id = experimentId || idFactory();
  return {
    experiment_id: id,
    test_name: normalized.test_name,
    test_category: normalized.test_category,
    job_id: jobId,
    media_id: mediaId,
    revision_id: creationMode === 'revision' ? jobId : null,
    parent_revision_id: parentRevisionId,
    experiment_group_id: groupId || id,
    attempt_number: Math.max(1, Number.isSafeInteger(attemptNumber) ? attemptNumber : 1),
    creation_mode: creationMode === 'revision' ? 'revision' : 'new',
    runtime_version: 'classkru-interactive-v5',
    conversation_id: conversationId,
    created_at: now,
    completed_at: null,
    experiment_status: 'queued',
    capture_prompts: normalized.capture_prompts
  };
}

function inlineBlockBytes(html, tag) {
  const matches = [...String(html || '').matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}\\s*>`, 'gi'))];
  return matches.reduce((total, match) => total + Buffer.byteLength(match[1], 'utf8'), 0);
}

function artifactRecord({ html, artifactId, specification, validatorVersion, validationErrors = [] } = {}) {
  const source = typeof html === 'string' ? html : '';
  const dependencies = new Set();
  for (const match of source.matchAll(/<(?:script|img|iframe|source|link)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    const value = match[1].trim();
    if (/^(?:https?:)?\/\//i.test(value)) dependencies.add(value);
  }
  const strategy = specification?.media?.rendering_strategy || null;
  const declared = strategy === 'html-css-three-js' ? 'three.js'
    : strategy === 'html-css-canvas-js' ? 'canvas'
      : strategy === 'html-css-svg-js' ? 'svg' : strategy ? 'html-css-js' : null;
  const detected = /three(?:\.module)?\.js|THREE\.WebGLRenderer|new\s+WebGLRenderer/i.test(source) ? 'three.js'
    : /getContext\s*\(\s*['"]2d['"]/.test(source) ? 'canvas'
      : /<svg\b/i.test(source) ? 'svg' : 'html-css-js';
  return {
    artifact_id: artifactId || null,
    artifact_storage_reference: artifactId || null,
    html_size_bytes: Buffer.byteLength(source, 'utf8'),
    javascript_size_bytes: inlineBlockBytes(source, 'script'),
    css_size_bytes: inlineBlockBytes(source, 'style'),
    line_count: source ? source.split(/\r\n|\r|\n/).length : 0,
    content_hash: contentHash(source),
    declared_engine: declared,
    detected_engine: detected,
    external_dependency_count: dependencies.size,
    validation_status: validationErrors.length ? 'failed' : validatorVersion ? 'passed' : 'unknown',
    validation_errors: validationErrors.map(value => String(value).slice(0, 300)).slice(0, 30),
    validator_version: validatorVersion || null
  };
}

function usageRecord(usage) {
  if (!usage || typeof usage !== 'object') return {
    input_tokens: null, output_tokens: null, reasoning_tokens: null, cached_tokens: null,
    total_tokens: null, api_cost: null, cost_currency: null, usage_available: false
  };
  const cost = nonNegativeNumber(usage.cost);
  const record = {
    input_tokens: nonNegativeNumber(usage.prompt_tokens ?? usage.input_tokens),
    output_tokens: nonNegativeNumber(usage.completion_tokens ?? usage.output_tokens),
    reasoning_tokens: nonNegativeNumber(usage.completion_tokens_details?.reasoning_tokens ?? usage.reasoning_tokens),
    cached_tokens: nonNegativeNumber(usage.prompt_tokens_details?.cached_tokens ?? usage.input_tokens_details?.cached_tokens ?? usage.cached_tokens),
    total_tokens: nonNegativeNumber(usage.total_tokens),
    api_cost: cost,
    cost_currency: cost === null ? null : 'USD',
    usage_available: false
  };
  record.usage_available = [record.input_tokens, record.output_tokens, record.reasoning_tokens, record.cached_tokens, record.total_tokens, record.api_cost].some(value => value !== null);
  return record;
}

module.exports = {
  TEST_CATEGORIES, artifactRecord, contentHash, createExperimentIdentity,
  normalizeExperimentInput, nonNegativeNumber, promptRecord, usageRecord
};
