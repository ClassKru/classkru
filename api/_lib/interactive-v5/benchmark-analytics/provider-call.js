'use strict';

const crypto = require('node:crypto');
const { promptRecord, usageRecord } = require('./records');

async function beginProviderCall({ benchmark, request, config, parameters, attemptNumber = 1, callAttemptNumber = null, retryCount = null, clock = Date.now } = {}) {
  if (!benchmark?.enabled || typeof benchmark.recordCallStart !== 'function' || typeof benchmark.recordCallFinish !== 'function') return null;
  const startedAt = new Date(clock()).toISOString();
  const callId = crypto.randomUUID();
  const { messages: _messages, ...safeParameters } = parameters || {};
  const prompt = promptRecord(request, safeParameters, benchmark.capture_prompts === true);
  const actualCallAttempt = Math.max(1, Number(callAttemptNumber ?? attemptNumber) || 1);
  const experimentAttempt = Math.max(1, Number(benchmark.attempt_number ?? attemptNumber) || 1);
  const record = {
    request_id: callId,
    experiment_id: benchmark.experiment_id,
    job_id: benchmark.job_id || null,
    stage: benchmark.stage || 'unknown',
    attempt_number: experimentAttempt,
    call_attempt_number: actualCallAttempt,
    retry_count: Math.max(0, Number(retryCount ?? Math.max(0, (Number(attemptNumber) || 1) - 1)) || 0),
    conversation_id: benchmark.conversation_id || null,
    provider: 'openrouter',
    requested_model_id: config?.modelId || parameters?.model || null,
    model_parameters: safeParameters,
    request_started_at: startedAt,
    status: 'started',
    ...prompt
  };
  const startLog = Promise.resolve().then(() => benchmark.recordCallStart(record)).catch(() => null);

  let completed = false;
  let actualStartedAt = null;
  const finish = async ({ response = null, payload = null, errorCode = null, finishReason = null, nativeFinishReason = null, responseReceivedAt = new Date(clock()).toISOString() } = {}) => {
    if (completed) return;
    completed = true;
    const usage = usageRecord(payload?.usage);
    await startLog;
    const requestStartedAt = actualStartedAt || startedAt;
    const started = Date.parse(requestStartedAt);
    const ended = Date.parse(responseReceivedAt);
    const status = response?.status;
    const result = {
      request_id: callId,
      experiment_id: benchmark.experiment_id,
      job_id: benchmark.job_id || null,
      conversation_id: benchmark.conversation_id || null,
      stage: benchmark.stage || 'unknown',
      attempt_number: record.attempt_number,
      call_attempt_number: record.call_attempt_number,
      retry_count: record.retry_count,
      provider: String(payload?.provider || 'openrouter').slice(0, 80),
      provider_request_id: typeof payload?.id === 'string' ? payload.id.slice(0, 200) : null,
      model_id: typeof payload?.model === 'string' ? payload.model.slice(0, 160) : record.requested_model_id,
      request_started_at: requestStartedAt,
      response_received_at: responseReceivedAt,
      duration_ms: Number.isFinite(started) && Number.isFinite(ended) ? Math.max(0, ended - started) : null,
      status: errorCode ? ( /timeout/i.test(errorCode) ? 'timed_out' : 'failed' ) : 'succeeded',
      http_status: Number.isInteger(status) ? status : null,
      finish_reason: typeof finishReason === 'string' ? finishReason.slice(0, 80) : null,
      native_finish_reason: typeof nativeFinishReason === 'string' ? nativeFinishReason.slice(0, 120) : null,
      error_code: errorCode ? String(errorCode).slice(0, 100) : null,
      error_message: errorCode ? String(errorCode).slice(0, 240) : null,
      timeout_status: Boolean(errorCode && /timeout/i.test(errorCode)),
      ...usage
    };
    try { await benchmark.recordCallFinish(result); } catch (_) { /* Analytics must never interrupt generation. */ }
  };
  finish.markRequestStarted = () => {
    if (!actualStartedAt) actualStartedAt = new Date(clock()).toISOString();
  };
  return finish;
}

module.exports = { beginProviderCall };
