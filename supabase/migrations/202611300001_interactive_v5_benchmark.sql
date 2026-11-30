-- Private runtime benchmark telemetry for developer-approved Mini Lab V5 runs.
-- Runtime artifacts remain in the existing encrypted private Storage bucket.
begin;

create table if not exists public.interactive_v5_benchmark_experiments (
  experiment_id uuid primary key,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid,
  job_id uuid,
  media_id uuid,
  revision_id uuid,
  parent_revision_id uuid,
  experiment_group_id uuid not null,
  attempt_number integer not null default 1 check (attempt_number > 0),
  creation_mode text not null check (creation_mode in ('new','revision')),
  runtime_version text not null,
  test_name text not null,
  test_category text not null,
  experiment_status text not null,
  capture_prompts boolean not null default false,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists interactive_v5_benchmark_experiments_owner_created_idx
  on public.interactive_v5_benchmark_experiments (teacher_id, created_at desc);
create index if not exists interactive_v5_benchmark_experiments_group_idx
  on public.interactive_v5_benchmark_experiments (experiment_group_id, created_at);
create index if not exists interactive_v5_benchmark_experiments_category_idx
  on public.interactive_v5_benchmark_experiments (test_category, created_at desc);

create table if not exists public.interactive_v5_benchmark_calls (
  request_id uuid primary key,
  experiment_id uuid not null references public.interactive_v5_benchmark_experiments(experiment_id) on delete cascade,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid,
  job_id uuid,
  stage text not null,
  attempt_number integer not null default 1 check (attempt_number > 0),
  call_attempt_number integer not null default 1 check (call_attempt_number > 0),
  retry_count integer not null default 0 check (retry_count >= 0),
  provider text,
  requested_model_id text,
  model_id text,
  model_parameters jsonb not null default '{}'::jsonb check (jsonb_typeof(model_parameters) = 'object'),
  request_started_at timestamptz not null,
  response_received_at timestamptz,
  duration_ms bigint check (duration_ms is null or duration_ms >= 0),
  status text not null default 'started',
  input_tokens bigint check (input_tokens is null or input_tokens >= 0),
  output_tokens bigint check (output_tokens is null or output_tokens >= 0),
  reasoning_tokens bigint check (reasoning_tokens is null or reasoning_tokens >= 0),
  cached_tokens bigint check (cached_tokens is null or cached_tokens >= 0),
  total_tokens bigint check (total_tokens is null or total_tokens >= 0),
  api_cost numeric(18,9) check (api_cost is null or api_cost >= 0),
  cost_currency text,
  usage_available boolean not null default false,
  finish_reason text,
  native_finish_reason text,
  http_status smallint check (http_status is null or http_status between 100 and 599),
  error_code text,
  error_message text,
  timeout_status boolean not null default false,
  prompt_hash text,
  prompt_size_bytes bigint check (prompt_size_bytes is null or prompt_size_bytes >= 0),
  prompt_parameters_hash text,
  prompt_parts jsonb not null default '{}'::jsonb check (jsonb_typeof(prompt_parts) = 'object'),
  prompt_storage_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists interactive_v5_benchmark_calls_experiment_started_idx
  on public.interactive_v5_benchmark_calls (experiment_id, request_started_at);
create index if not exists interactive_v5_benchmark_calls_owner_started_idx
  on public.interactive_v5_benchmark_calls (teacher_id, request_started_at desc);
create index if not exists interactive_v5_benchmark_calls_model_stage_idx
  on public.interactive_v5_benchmark_calls (model_id, stage, request_started_at desc);

create table if not exists public.interactive_v5_benchmark_runtime_sessions (
  experiment_id uuid not null references public.interactive_v5_benchmark_experiments(experiment_id) on delete cascade,
  runtime_session_id uuid not null,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid,
  revision_id uuid,
  runtime_status text not null,
  runtime_started_at timestamptz,
  runtime_ready_time_ms numeric,
  first_render_time_ms numeric,
  average_fps numeric,
  median_fps numeric,
  frame_time_p95_ms numeric,
  frame_time_max_ms numeric,
  renderer_type text,
  webgl_context_status text,
  webgl_context_lost_count integer check (webgl_context_lost_count is null or webgl_context_lost_count >= 0),
  draw_calls bigint check (draw_calls is null or draw_calls >= 0),
  triangles bigint check (triangles is null or triangles >= 0),
  points bigint check (points is null or points >= 0),
  lines bigint check (lines is null or lines >= 0),
  geometry_count bigint check (geometry_count is null or geometry_count >= 0),
  texture_count bigint check (texture_count is null or texture_count >= 0),
  scene_object_count bigint check (scene_object_count is null or scene_object_count >= 0),
  measurement_state text check (measurement_state is null or measurement_state in ('idle','interaction')),
  measurement_duration_ms numeric,
  frame_metrics_by_state jsonb not null default '{}'::jsonb check (jsonb_typeof(frame_metrics_by_state) = 'object'),
  viewport jsonb not null default '{}'::jsonb check (jsonb_typeof(viewport) = 'object'),
  device_pixel_ratio numeric,
  browser_info text,
  metric_availability jsonb not null default '{}'::jsonb check (jsonb_typeof(metric_availability) = 'object'),
  errors jsonb not null default '[]'::jsonb check (jsonb_typeof(errors) = 'array'),
  fallback_status text,
  observed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (experiment_id, runtime_session_id)
);

create index if not exists interactive_v5_benchmark_runtime_owner_observed_idx
  on public.interactive_v5_benchmark_runtime_sessions (teacher_id, observed_at desc);
create index if not exists interactive_v5_benchmark_runtime_status_idx
  on public.interactive_v5_benchmark_runtime_sessions (runtime_status, observed_at desc);

create table if not exists public.interactive_v5_benchmark_evaluations (
  id uuid primary key,
  experiment_id uuid not null references public.interactive_v5_benchmark_experiments(experiment_id) on delete cascade,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  evaluator_key text not null,
  evaluation jsonb not null check (jsonb_typeof(evaluation) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (experiment_id, evaluator_key)
);

create index if not exists interactive_v5_benchmark_evaluations_owner_idx
  on public.interactive_v5_benchmark_evaluations (teacher_id, updated_at desc);

alter table public.interactive_v5_benchmark_experiments enable row level security;
alter table public.interactive_v5_benchmark_calls enable row level security;
alter table public.interactive_v5_benchmark_runtime_sessions enable row level security;
alter table public.interactive_v5_benchmark_evaluations enable row level security;
revoke all on table public.interactive_v5_benchmark_experiments, public.interactive_v5_benchmark_calls,
  public.interactive_v5_benchmark_runtime_sessions, public.interactive_v5_benchmark_evaluations from public, anon, authenticated;
grant select, insert, update, delete on public.interactive_v5_benchmark_experiments,
  public.interactive_v5_benchmark_calls, public.interactive_v5_benchmark_runtime_sessions,
  public.interactive_v5_benchmark_evaluations to service_role;

commit;
