-- Keep the provider's request identifier with the corresponding benchmark call.
-- It is non-secret metadata and supports tracing provider responses.
begin;

alter table public.interactive_v5_benchmark_calls
  add column if not exists provider_request_id text;

commit;
