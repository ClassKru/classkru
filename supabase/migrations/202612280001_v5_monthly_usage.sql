begin;
create table public.v5_quota_calls (
  attempt_id uuid primary key,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  service text not null check (service in ('conversation','architect','builder')),
  started_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  tokens bigint check(tokens >= 0),
  provider_id text,
  outcome text not null default 'pending' check(outcome in ('pending','response','http_error','transport_error','not_sent','unknown'))
);
create index v5_quota_teacher_time on public.v5_quota_calls(teacher_id, started_at);
alter table public.v5_quota_calls enable row level security;
revoke all on public.v5_quota_calls from public, anon, authenticated;
create function public.v5_monthly_usage(p_teacher uuid, p_action text, p_attempt uuid default null,
 p_service text default null, p_tokens bigint default null, p_provider_id text default null,
 p_outcome text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  stamp timestamptz;
  local_month timestamp;
  period_start timestamptz;
  next_month timestamptz;
  used bigint;
  missing bigint;
  active bigint;
begin
  if p_teacher is null then raise exception 'teacher required'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_teacher::text, 519));
  stamp := clock_timestamp();
  if p_action = 'finish' then
    if p_outcome is null or p_outcome not in ('response','http_error','transport_error','not_sent') then raise exception 'invalid outcome'; end if;
    update public.v5_quota_calls set finished_at=stamp, tokens=p_tokens,
      provider_id=left(p_provider_id,200), outcome=p_outcome
      where teacher_id=p_teacher and attempt_id=p_attempt and (outcome in ('pending','unknown') or (tokens is null and p_tokens is not null));
    if not found and not exists(select 1 from public.v5_quota_calls where attempt_id=p_attempt and teacher_id=p_teacher)
      then raise exception 'unknown attempt'; end if;
    return jsonb_build_object('ok',true);
  end if;
  local_month := date_trunc('month',stamp at time zone 'Asia/Bangkok');
  period_start := local_month at time zone 'Asia/Bangkok';
  next_month := (local_month + interval '1 month') at time zone 'Asia/Bangkok';
  -- Recover crashed workers well beyond the HTTP timeout. A late finish may still reconcile.
  update public.v5_quota_calls set outcome='unknown',finished_at=stamp
    where teacher_id=p_teacher and outcome='pending' and started_at < stamp - interval '5 minutes';
  select coalesce(sum(tokens),0),count(*) filter(where tokens is null and outcome <> 'pending'),count(*) filter(where outcome='pending')
    into used,missing,active from public.v5_quota_calls
    where teacher_id=p_teacher and started_at>=period_start and started_at<next_month;
  if p_action='read' then
    return jsonb_build_object('limit_tokens',100000,'used_tokens',case when missing+active=0 then used end,
      'percent_remaining',case when missing+active=0 then greatest(0,(100000-used)/1000.0) end,
      'is_exhausted',used>=100000,'reset_at',next_month,'unavailable_calls',missing+active,'pending_calls',active);
  elsif p_action='begin' then
    if missing>0 then return jsonb_build_object('error','monthly_quota_unavailable'); end if;
    if used>=100000 then return jsonb_build_object('error','monthly_token_quota_exhausted'); end if;
    if exists(select 1 from public.v5_quota_calls where teacher_id=p_teacher and outcome='pending' and started_at>=period_start) then
      return jsonb_build_object('error','monthly_quota_busy');
    end if;
    insert into public.v5_quota_calls(attempt_id,teacher_id,service,started_at)
      values(p_attempt,p_teacher,p_service,stamp);
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'unknown quota action';
end;
$$;
revoke all on function public.v5_monthly_usage(uuid,text,uuid,text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.v5_monthly_usage(uuid,text,uuid,text,bigint,text,text) to service_role;
commit;
