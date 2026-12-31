begin;

alter table public.v5_quota_calls
  add column if not exists reserved_tokens bigint not null default 0;
alter table public.v5_quota_calls
  add column if not exists logical_request_key text;
alter table public.v5_quota_calls
  drop constraint if exists v5_quota_calls_reserved_tokens_check;
alter table public.v5_quota_calls
  add constraint v5_quota_calls_reserved_tokens_check check (reserved_tokens >= 0);
create unique index v5_quota_teacher_logical_request
  on public.v5_quota_calls(teacher_id, logical_request_key) where logical_request_key is not null;
create unique index v5_quota_teacher_provider_id
  on public.v5_quota_calls(teacher_id, provider_id) where provider_id is not null;

create table public.v5_quota_reset_markers (
  id bigint generated always as identity primary key,
  teacher_id uuid references auth.users(id) on delete cascade,
  month_start date not null,
  reset_at timestamptz not null,
  reset_by uuid references auth.users(id) on delete set null
);
create unique index v5_quota_reset_teacher_month
  on public.v5_quota_reset_markers(teacher_id, month_start) where teacher_id is not null;
create unique index v5_quota_reset_all_month
  on public.v5_quota_reset_markers(month_start) where teacher_id is null;
alter table public.v5_quota_reset_markers enable row level security;
revoke all on public.v5_quota_reset_markers from public, anon, authenticated;
grant all on public.v5_quota_reset_markers to service_role;
grant usage, select on sequence public.v5_quota_reset_markers_id_seq to service_role;

create table public.v5_quota_reset_audit (
  id bigint generated always as identity primary key,
  scope text not null check (scope in ('account', 'all')),
  teacher_id uuid references auth.users(id) on delete set null,
  month_start date not null,
  reset_at timestamptz not null,
  affected_accounts integer not null check (affected_accounts >= 0),
  actor_id uuid references auth.users(id) on delete set null
);
create index v5_quota_reset_audit_time on public.v5_quota_reset_audit(reset_at desc);
alter table public.v5_quota_reset_audit enable row level security;
revoke all on public.v5_quota_reset_audit from public, anon, authenticated;
revoke all on sequence public.v5_quota_reset_markers_id_seq, public.v5_quota_reset_audit_id_seq from public, anon, authenticated;
grant all on public.v5_quota_reset_audit to service_role;
grant usage, select on sequence public.v5_quota_reset_audit_id_seq to service_role;

create table public.v5_teacher_reviews (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  teacher_email text not null check (char_length(teacher_email) between 3 and 320),
  message text not null check (char_length(trim(message)) between 1 and 6000),
  created_at timestamptz not null default clock_timestamp()
);
create index v5_teacher_reviews_created_at on public.v5_teacher_reviews(created_at desc);
alter table public.v5_teacher_reviews enable row level security;
revoke all on public.v5_teacher_reviews from public, anon, authenticated;
grant all on public.v5_teacher_reviews to service_role;

create function public.v5_monthly_usage_v2(
  p_teacher uuid,
  p_action text,
  p_attempt uuid default null,
  p_service text default null,
  p_tokens bigint default null,
  p_provider_id text default null,
  p_outcome text default null,
  p_prompt_tokens bigint default null,
  p_requested_output bigint default null,
  p_request_key text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  stamp timestamptz;
  local_month timestamp;
  period_start timestamptz;
  next_month timestamptz;
  reset_stamp timestamptz;
  used bigint;
  missing bigint;
  active bigint;
  reserved bigint;
  available_output bigint;
  output_limit bigint;
begin
  if p_teacher is null then raise exception 'teacher required'; end if;
  -- Shared with normal quota operations and exclusive for reset-all, so a global
  -- reset cannot race a request that has not yet inserted its reservation.
  perform pg_catalog.pg_advisory_xact_lock_shared(617, 520);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_teacher::text, 519));
  stamp := clock_timestamp();
  if p_action = 'finish' then
    if p_outcome is null or p_outcome not in ('response','http_error','transport_error','not_sent') then raise exception 'invalid outcome'; end if;
    if p_tokens is not null and p_tokens < 0 then raise exception 'invalid tokens'; end if;
    update public.v5_quota_calls set finished_at=stamp, tokens=p_tokens,
      reserved_tokens=case when p_tokens is null then reserved_tokens else 0 end,
      provider_id=left(p_provider_id,200), outcome=p_outcome
      where teacher_id=p_teacher and attempt_id=p_attempt and (outcome in ('pending','unknown') or (tokens is null and p_tokens is not null));
    if not found and not exists(select 1 from public.v5_quota_calls where attempt_id=p_attempt and teacher_id=p_teacher)
      then raise exception 'unknown attempt'; end if;
    return jsonb_build_object('ok',true);
  end if;
  local_month := date_trunc('month',stamp at time zone 'Asia/Bangkok');
  period_start := local_month at time zone 'Asia/Bangkok';
  next_month := (local_month + interval '1 month') at time zone 'Asia/Bangkok';
  select max(reset_at) into reset_stamp from public.v5_quota_reset_markers
    where month_start=local_month::date and (teacher_id=p_teacher or teacher_id is null);
  -- Crashed workers remain unavailable after the short pending window. Their
  -- reservation and original usage-history row are retained for reconciliation.
  update public.v5_quota_calls set outcome='unknown',finished_at=stamp
    where teacher_id=p_teacher and outcome='pending' and started_at < stamp - interval '5 minutes';
  select coalesce(sum(tokens) filter(where reset_stamp is null or finished_at>=reset_stamp),0),
         count(*) filter(where tokens is null and outcome <> 'pending'),
         count(*) filter(where outcome='pending'),
         coalesce(sum(reserved_tokens) filter(where outcome in ('pending','unknown')),0)
    into used,missing,active,reserved
    from public.v5_quota_calls
    where teacher_id=p_teacher and started_at>=period_start and started_at<next_month;
  if p_action='read' then
    return jsonb_build_object('limit_tokens',100000,'used_tokens',case when missing+active=0 then used end,
      'percent_remaining',case when missing+active=0 then greatest(0,(100000-used)/1000.0) end,
      'is_exhausted',used>=100000,'reset_at',next_month,'unavailable_calls',missing+active,'pending_calls',active);
  elsif p_action='begin' then
    if p_request_key is null or length(p_request_key)<8 or length(p_request_key)>200 or p_request_key !~ '^[a-zA-Z0-9:_-]+$' then
      return jsonb_build_object('error','monthly_quota_unavailable');
    end if;
    if exists(select 1 from public.v5_quota_calls where teacher_id=p_teacher and logical_request_key=p_request_key) then
      return jsonb_build_object('error','monthly_quota_duplicate');
    end if;
    if missing>0 then return jsonb_build_object('error','monthly_quota_unavailable'); end if;
    if active>0 then return jsonb_build_object('error','monthly_quota_busy'); end if;
    if used+reserved>=100000 then return jsonb_build_object('error','monthly_token_quota_exhausted'); end if;
    if p_prompt_tokens is null or p_prompt_tokens<0 or p_requested_output is null or p_requested_output<1 then
      return jsonb_build_object('error','monthly_quota_unavailable');
    end if;
    available_output := 100000-used-reserved-p_prompt_tokens;
    if available_output<1 then return jsonb_build_object('error','monthly_token_quota_exhausted'); end if;
    output_limit := least(p_requested_output,available_output);
    if p_attempt is null or p_service not in ('conversation','architect','builder') then raise exception 'invalid attempt'; end if;
    insert into public.v5_quota_calls(attempt_id,teacher_id,service,started_at,reserved_tokens,logical_request_key)
      values(p_attempt,p_teacher,p_service,stamp,p_prompt_tokens+output_limit,p_request_key);
    return jsonb_build_object('ok',true,'output_limit',output_limit);
  end if;
  raise exception 'unknown quota action';
end;
$$;
revoke all on function public.v5_monthly_usage_v2(uuid,text,uuid,text,bigint,text,text,bigint,bigint,text) from public,anon,authenticated;
grant execute on function public.v5_monthly_usage_v2(uuid,text,uuid,text,bigint,text,text,bigint,bigint,text) to service_role;

-- Keep the prior RPC name available during rolling Production deploys. Old
-- deployments may read and settle existing calls, but cannot start an AI call
-- without sending a prompt and output reservation understood by the new path.
create or replace function public.v5_monthly_usage(
  p_teacher uuid, p_action text, p_attempt uuid default null, p_service text default null,
  p_tokens bigint default null, p_provider_id text default null, p_outcome text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_action='begin' then return jsonb_build_object('error','monthly_quota_unavailable'); end if;
  return public.v5_monthly_usage_v2(p_teacher,p_action,p_attempt,p_service,p_tokens,p_provider_id,p_outcome,0,1,null);
end;
$$;
revoke all on function public.v5_monthly_usage(uuid,text,uuid,text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.v5_monthly_usage(uuid,text,uuid,text,bigint,text,text) to service_role;

create function public.v5_reset_monthly_usage(p_teacher uuid, p_actor uuid, p_scope text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  stamp timestamptz;
  local_month timestamp;
  month_key date;
  period_start timestamptz;
  next_month timestamptz;
  affected integer;
begin
  if p_actor is null or p_scope not in ('account','all') then raise exception 'invalid reset'; end if;
  stamp := clock_timestamp();
  local_month := date_trunc('month',stamp at time zone 'Asia/Bangkok');
  month_key := local_month::date;
  period_start := local_month at time zone 'Asia/Bangkok';
  next_month := (local_month + interval '1 month') at time zone 'Asia/Bangkok';
  if p_scope='account' then
    if p_teacher is null or p_teacher<>p_actor then raise exception 'invalid reset owner'; end if;
    perform pg_catalog.pg_advisory_xact_lock_shared(617, 520);
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_teacher::text, 519));
    insert into public.v5_quota_reset_markers(teacher_id,month_start,reset_at,reset_by)
      values(p_teacher,month_key,stamp,p_actor)
      on conflict (teacher_id,month_start) where teacher_id is not null
      do update set reset_at=excluded.reset_at, reset_by=excluded.reset_by;
    affected := 1;
  else
    if p_teacher is not null then raise exception 'invalid reset owner'; end if;
    perform pg_catalog.pg_advisory_xact_lock(617, 520);
    select count(distinct teacher_id)::integer into affected from public.v5_quota_calls
      where started_at>=period_start and started_at<next_month;
    insert into public.v5_quota_reset_markers(teacher_id,month_start,reset_at,reset_by)
      values(null,month_key,stamp,p_actor)
      on conflict (month_start) where teacher_id is null
      do update set reset_at=excluded.reset_at, reset_by=excluded.reset_by;
  end if;
  insert into public.v5_quota_reset_audit(scope,teacher_id,month_start,reset_at,affected_accounts,actor_id)
    values(p_scope,p_teacher,month_key,stamp,affected,p_actor);
  return jsonb_build_object('ok',true,'scope',p_scope,'month_start',month_key,'reset_at',stamp,'affected_accounts',affected);
end;
$$;
revoke all on function public.v5_reset_monthly_usage(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.v5_reset_monthly_usage(uuid,uuid,text) to service_role;

commit;
