'use strict';

const { randomUUID } = require('node:crypto');
const statuses = { monthly_token_quota_exhausted:429, monthly_quota_busy:409, monthly_quota_unavailable:503 };

function failure(code = 'monthly_quota_unavailable') {
  return Object.assign(new Error(code), { code, status: statuses[code] });
}

function tokens(usage) {
  const valid = x => Number.isSafeInteger(x) && x >= 0;
  if (valid(usage?.total_tokens)) return usage.total_tokens;
  const input = usage?.prompt_tokens ?? usage?.input_tokens;
  const output = usage?.completion_tokens ?? usage?.output_tokens;
  return valid(input) && valid(output) && valid(input + output) ? input + output : null;
}

function createQuota(db, teacherId, fetchImpl = globalThis.fetch) {
  async function rpc(action, args = {}) {
    let result;
    try {
      result = await db.callRpc('v5_monthly_usage', { p_teacher: teacherId, p_action: action, ...args });
    } catch { throw failure(); }
    if (result?.error && Object.hasOwn(statuses, result.error)) throw failure(result.error);
    if (action === 'read' ? !(Number.isSafeInteger(result?.used_tokens) || (result?.used_tokens === null && result.unavailable_calls > 0)) : result?.ok !== true) throw failure();
    return result;
  }

  // Wrap each HTTP attempt, including internal JSON repair and service retries.
  const forRole = service => async (url, options) => {
    const p_attempt = randomUUID();
    await rpc('begin', { p_attempt, p_service: service });
    if (options?.signal?.aborted) {
      await rpc('finish', { p_attempt, p_tokens: 0, p_outcome: 'not_sent' });
      options.signal.throwIfAborted();
    }
    let response, payload, networkError;
    try {
      response = await fetchImpl(url, options);
      payload = await response.clone().json().catch(() => null);
    } catch (error) { networkError = error; }
    const finish = () => rpc('finish', {
      p_attempt, p_tokens: tokens(payload?.usage),
      p_provider_id: typeof payload?.id === 'string' ? payload.id.slice(0,200) : null,
      p_outcome: networkError ? 'transport_error' : response.ok ? 'response' : 'http_error'
    });
    // Retrying the settlement uses the same key and never repeats the AI call.
    await finish().catch(finish);
    if (networkError) throw networkError;
    return response;
  };
  return { read: () => rpc('read'), forRole };
}
module.exports = { createQuota, tokens };
