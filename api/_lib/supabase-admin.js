'use strict';

const DEFAULT_SUPABASE_URL = 'https://dzntiiuyqvkaxqpqzxeh.supabase.co';

function configuration() {
  const url = process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!key) {
    const error = new Error('Supabase admin access is not configured');
    error.code = 'SUPABASE_NOT_CONFIGURED';
    throw error;
  }
  return { url, key };
}

async function selectRows(table, options = {}) {
  const { url, key } = configuration();
  const query = new URLSearchParams();
  query.set('select', options.select || '*');
  if (options.order) query.set('order', options.order);
  if (options.limit) query.set('limit', String(options.limit));
  if (Number.isInteger(options.offset) && options.offset >= 0) query.set('offset', String(options.offset));
  for (const [column, filter] of Object.entries(options.filters || {})) query.set(column, filter);
  const headers = { apikey: key };
  if (!key.startsWith('sb_secret_')) headers.Authorization = `Bearer ${key}`;
  const response = await fetch(`${url}/rest/v1/${table}?${query.toString()}`, { headers, ...(Number.isFinite(options.timeoutMs) ? { signal: AbortSignal.timeout(options.timeoutMs) } : {}) });
  if (!response.ok) {
    const error = new Error(`Database request failed (${response.status})`);
    error.code = 'DATABASE_REQUEST_FAILED';
    throw error;
  }
  return response.json();
}

async function mutateRows(table, method, options = {}) {
  const { url, key } = configuration();
  const query = new URLSearchParams(options.query || {});
  const headers = { apikey: key, 'Content-Type': 'application/json', Prefer: options.prefer || 'return=representation' };
  if (!key.startsWith('sb_secret_')) headers.Authorization = `Bearer ${key}`;
  const response = await fetch(`${url}/rest/v1/${table}?${query.toString()}`, {
    method,
    headers,
    body: JSON.stringify(options.body || {}),
    ...(Number.isFinite(options.timeoutMs) ? { signal: AbortSignal.timeout(options.timeoutMs) } : {})
  });
  if (!response.ok) {
    const error = new Error(`Database request failed (${response.status})`);
    error.code = 'DATABASE_REQUEST_FAILED';
    throw error;
  }
  return response.json();
}

async function callRpc(functionName, args = {}) {
  const { url, key } = configuration();
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (!key.startsWith('sb_secret_')) headers.Authorization = `Bearer ${key}`;
  const response = await fetch(`${url}/rest/v1/rpc/${encodeURIComponent(functionName)}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(args)
  });
  if (!response.ok) {
    const error = new Error(`Database RPC failed (${response.status})`);
    error.code = 'DATABASE_REQUEST_FAILED';
    throw error;
  }
  return response.json();
}

module.exports = { configuration, selectRows, mutateRows, callRpc };
