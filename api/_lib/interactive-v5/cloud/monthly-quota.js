'use strict';

const { randomUUID } = require('node:crypto');
const statuses = { monthly_token_quota_exhausted:429, monthly_quota_busy:409, monthly_quota_duplicate:409, monthly_quota_unavailable:503 };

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
      result = await db.callRpc('v5_monthly_usage_v2', {
        p_teacher:teacherId, p_action:action, p_attempt:null, p_service:null, p_tokens:null,
        p_provider_id:null, p_outcome:null, p_prompt_tokens:0, p_requested_output:1, p_request_key:null,
        ...args
      });
    } catch { throw failure(); }
    if (result?.error && Object.hasOwn(statuses, result.error)) throw failure(result.error);
    if (action === 'read' ? !(Number.isSafeInteger(result?.used_tokens) || (result?.used_tokens === null && result.unavailable_calls > 0)) : result?.ok !== true) throw failure();
    return result;
  }

  // Wrap each HTTP attempt, including internal JSON repair and service retries.
  const forRole = service => async (url, options) => {
    const p_attempt = randomUUID();
    const headerEntries = options?.headers instanceof Headers ? [...options.headers.entries()] : Object.entries(options?.headers || {});
    const requestKeyEntry = headerEntries.find(([key]) => key.toLowerCase() === 'x-classkru-quota-key');
    const p_request_key = requestKeyEntry?.[1];
    if (typeof p_request_key !== 'string' || !/^[a-zA-Z0-9:_-]{8,200}$/.test(p_request_key)) throw failure();
    let requestBody;
    try { requestBody = JSON.parse(options?.body); } catch { throw failure(); }
    const tokenField = Number.isSafeInteger(requestBody?.max_tokens) ? 'max_tokens'
      : Number.isSafeInteger(requestBody?.max_completion_tokens) ? 'max_completion_tokens' : null;
    if (!tokenField || requestBody[tokenField] < 1) throw failure();
    // The UTF-8 JSON request body is a conservative upper bound for visible prompt tokens.
    // The extra margin covers provider-side framing. Completion tokens are capped in the
    // same request, so the reservation cannot grow beyond the monthly limit.
    const p_prompt_tokens = Buffer.byteLength(options.body, 'utf8') + 1024;
    const result = await rpc('begin', {
      p_attempt, p_request_key, p_service: service, p_prompt_tokens,
      p_requested_output: requestBody[tokenField]
    });
    if (!Number.isSafeInteger(result.output_limit) || result.output_limit < 1) throw failure();
    requestBody[tokenField] = result.output_limit;
    options = { ...options, headers:Object.fromEntries(headerEntries.filter(([key]) => key.toLowerCase() !== 'x-classkru-quota-key')), body: JSON.stringify(requestBody) };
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
