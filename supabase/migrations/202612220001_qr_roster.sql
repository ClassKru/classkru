-- Additive QR roster workflow. No changes to existing attendance or score RPCs.
begin;
create table public.qr_roster_sessions (
  code text primary key,
  teacher_id uuid not null,
  classroom_id text not null,
  expires_at timestamptz not null,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (teacher_id, classroom_id) references public.classrooms(teacher_id,id)
);
create table public.qr_roster_entries (
  id uuid primary key default gen_random_uuid(),
  session_code text not null references public.qr_roster_sessions(code),
  client_token uuid not null,
  name text not null,
  student_no integer not null check (student_no between 1 and 9999),
  student_code text not null default '',
  revision integer not null default 1,
  imported_student_id text,
  created_at timestamptz not null default now(),
  unique(session_code,client_token)
);
alter table public.qr_roster_sessions enable row level security;
alter table public.qr_roster_entries enable row level security;
revoke all on public.qr_roster_sessions, public.qr_roster_entries from public, anon, authenticated;

create function public.qr_roster_name_key(v text) returns text
language sql immutable set search_path = pg_catalog, public as $$
  select lower(regexp_replace(regexp_replace(btrim(normalize(coalesce(v,''), NFKC)),
    '^((เด็กชาย|เด็กหญิง|นางสาว|นาย|นาง|ด[.]ช[.]|ด[.]ญ[.]|น[.]ส[.])[[:space:]]*)+', '', 'i'),
    '[[:space:]]+', '', 'g'))
$$;
create function public.qr_roster_open(p_classroom_id text,p_restart boolean default false) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare uid uuid := auth.uid(); c public.classrooms%rowtype; active public.qr_roster_sessions%rowtype; k text := replace(gen_random_uuid()::text,'-',''); expiry timestamptz := now() + interval '30 minutes';
begin
  if uid is null then raise exception 'authentication required' using errcode='42501'; end if;
  select * into c from public.classrooms where teacher_id=uid and id=p_classroom_id and deleted_at is null for update;
  if not found then raise exception 'classroom unavailable' using errcode='42501'; end if;
  select * into active from public.qr_roster_sessions where teacher_id=uid and classroom_id=c.id
    order by created_at desc limit 1;
  if found and not coalesce(p_restart,false) then return jsonb_build_object('code',active.code,'expires_at',active.expires_at,'subject',c.subject,'class_name',c.class_name); end if;
  update public.qr_roster_sessions set closed_at=now() where teacher_id=uid and classroom_id=c.id and closed_at is null;
  insert into public.qr_roster_sessions(code,teacher_id,classroom_id,expires_at) values(k,uid,c.id,expiry);
  return jsonb_build_object('code',k,'expires_at',expiry,'subject',c.subject,'class_name',c.class_name);
end $$;
create function public.qr_roster_sessions_for_class(p_classroom_id text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if auth.uid() is null or not exists(select 1 from public.classrooms where teacher_id=auth.uid() and id=p_classroom_id and deleted_at is null)
    then raise exception 'classroom unavailable' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('code',s.code,'created_at',s.created_at,
    'pending',(select count(*) from public.qr_roster_entries e where e.session_code=s.code and e.imported_student_id is null))
    order by s.created_at desc) from public.qr_roster_sessions s
    where s.teacher_id=auth.uid() and s.classroom_id=p_classroom_id),'[]'::jsonb);
end $$;
create function public.qr_roster_close(p_code text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  update public.qr_roster_sessions set closed_at=coalesce(closed_at,now()) where code=p_code and teacher_id=auth.uid();
  if not found then raise exception 'session unavailable' using errcode='42501'; end if;
  return true;
end $$;
create function public.qr_roster_public(p_code text) returns jsonb
language sql security definer set search_path = pg_catalog, public as $$
  select jsonb_build_object('subject',c.subject,'class_name',c.class_name,'expires_at',s.expires_at,
    'open',s.closed_at is null and s.expires_at>now())
  from public.qr_roster_sessions s join public.classrooms c on c.teacher_id=s.teacher_id and c.id=s.classroom_id
  where s.code=p_code and c.deleted_at is null
$$;
create function public.qr_roster_submit(p_code text,p_token uuid,p_name text,p_no integer,p_student_code text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare s public.qr_roster_sessions%rowtype; e public.qr_roster_entries%rowtype;
begin
  select * into s from public.qr_roster_sessions where code=p_code for update;
  if not found then raise exception 'session unavailable'; end if;
  select * into e from public.qr_roster_entries where session_code=p_code and client_token=p_token;
  if found then return jsonb_build_object('id',e.id,'submitted',true); end if;
  if s.closed_at is not null or s.expires_at<=now() or not exists
    (select 1 from public.classrooms where teacher_id=s.teacher_id and id=s.classroom_id and deleted_at is null)
    then raise exception 'session closed'; end if;
  if p_token is null or length(btrim(coalesce(p_name,''))) not between 2 and 100 or length(public.qr_roster_name_key(p_name))<2
    or p_no is null or p_no not between 1 and 9999 or length(coalesce(p_student_code,''))>40
    then raise exception 'invalid entry'; end if;
  if (select count(*) from public.qr_roster_entries where session_code=p_code)>=500 then raise exception 'session full'; end if;
  insert into public.qr_roster_entries(session_code,client_token,name,student_no,student_code)
    values(p_code,p_token,btrim(p_name),p_no,btrim(coalesce(p_student_code,''))) returning * into e;
  return jsonb_build_object('id',e.id,'submitted',true);
end $$;
create function public.qr_roster_snapshot(p_code text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare s public.qr_roster_sessions%rowtype; c public.classrooms%rowtype; result jsonb;
begin
  select * into s from public.qr_roster_sessions where code=p_code and teacher_id=auth.uid();
  if not found then raise exception 'session unavailable' using errcode='42501'; end if;
  select * into c from public.classrooms where teacher_id=s.teacher_id and id=s.classroom_id and deleted_at is null;
  if not found then raise exception 'classroom unavailable'; end if;
  select jsonb_build_object('code',s.code,'subject',c.subject,'class_name',c.class_name,'expires_at',s.expires_at,
    'open',s.closed_at is null and s.expires_at>now(),
    'entries',coalesce((select jsonb_agg((to_jsonb(e)-'client_token'-'session_code') || jsonb_build_object('import_verified',
      e.imported_student_id is not null and exists(select 1 from public.classroom_students m join public.students t
        on t.teacher_id=m.teacher_id and t.id=m.student_id where m.teacher_id=s.teacher_id
        and m.classroom_id=s.classroom_id and m.student_id=e.imported_student_id and m.deleted_at is null and t.deleted_at is null))
      order by e.created_at,e.id)
      from public.qr_roster_entries e where e.session_code=s.code),'[]'::jsonb),
    'roster',coalesce((select jsonb_agg(jsonb_build_object('name',t.name,'student_no',m.student_no,'student_code',t.student_code))
      from public.classroom_students m join public.students t on t.teacher_id=m.teacher_id and t.id=m.student_id
      where m.teacher_id=s.teacher_id and m.classroom_id=s.classroom_id and m.deleted_at is null and t.deleted_at is null),'[]'::jsonb))
    into result;
  return result;
end $$;
-- Save a teacher's review with optimistic concurrency. Student submissions never edit it.
create function public.qr_roster_review(p_code text,p_id uuid,p_revision integer,p_name text,p_no integer,p_student_code text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare e public.qr_roster_entries%rowtype;
begin
  if auth.uid() is null or not exists(select 1 from public.qr_roster_sessions where code=p_code and teacher_id=auth.uid())
    then raise exception 'session unavailable' using errcode='42501'; end if;
  select * into e from public.qr_roster_entries where id=p_id and session_code=p_code for update;
  if not found or e.imported_student_id is not null or e.revision is distinct from p_revision
    then raise exception 'entry changed; refresh review'; end if;
  if length(btrim(coalesce(p_name,''))) not between 2 and 100 or length(public.qr_roster_name_key(p_name))<2 or p_no is null or p_no not between 1 and 9999
    or length(coalesce(p_student_code,''))>40 then raise exception 'invalid entry'; end if;
  update public.qr_roster_entries set name=btrim(p_name),student_no=p_no,student_code=btrim(coalesce(p_student_code,'')),
    revision=revision+1 where id=e.id returning * into e;
  return to_jsonb(e)-'client_token'-'session_code';
end $$;
-- The selected batch is validated against the latest committed roster in one transaction.
-- Deterministic student IDs make a repeated request safe even if the first response was lost.
create function public.qr_roster_import(p_code text,p_entries jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare s public.qr_roster_sessions%rowtype; e public.qr_roster_entries%rowtype;
  item jsonb; n text; no integer; sc text; sid text; added jsonb := '[]'; idx integer; seen uuid[] := '{}';
begin
  if auth.uid() is null then raise exception 'authentication required' using errcode='42501'; end if;
  select * into s from public.qr_roster_sessions where code=p_code and teacher_id=auth.uid();
  if not found then raise exception 'session unavailable' using errcode='42501'; end if;
  perform 1 from public.classrooms where teacher_id=s.teacher_id and id=s.classroom_id and deleted_at is null for update;
  if not found then raise exception 'classroom unavailable'; end if;
  select * into s from public.qr_roster_sessions where code=p_code for update;
  if jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries) not between 1 and 500
    then raise exception 'invalid batch'; end if;
  select coalesce(max(sort_order),0) into idx from public.classroom_students where teacher_id=s.teacher_id and classroom_id=s.classroom_id;
  for item in select value from jsonb_array_elements(p_entries) loop
    select * into e from public.qr_roster_entries where id=(item->>'id')::uuid and session_code=p_code for update;
    if not found or e.id=any(seen) then raise exception 'invalid entry'; end if;
    seen := array_append(seen,e.id);
    if e.imported_student_id is not null then
      if not exists(select 1 from public.classroom_students where teacher_id=s.teacher_id and classroom_id=s.classroom_id
        and student_id=e.imported_student_id and deleted_at is null) then raise exception 'import verification failed'; end if;
      added := added || jsonb_build_array(jsonb_build_object('id',e.id,'student_id',e.imported_student_id));
      continue;
    end if;
    if (item->>'revision')::integer is distinct from e.revision then raise exception 'entry changed; refresh review'; end if;
    n := btrim(coalesce(item->>'name','')); no := (item->>'student_no')::integer; sc := btrim(coalesce(item->>'student_code',''));
    if length(n) not between 2 and 100 or length(public.qr_roster_name_key(n))<2 or no is null or no not between 1 and 9999 or length(sc)>40
      then raise exception 'invalid entry'; end if;
    if exists(select 1 from public.classroom_students m join public.students t on t.teacher_id=m.teacher_id and t.id=m.student_id
      where m.teacher_id=s.teacher_id and m.classroom_id=s.classroom_id and m.deleted_at is null and t.deleted_at is null
      and (m.student_no=no or (sc<>'' and btrim(t.student_code)=sc))) then raise exception 'duplicate number or code'; end if;
    if coalesce((item->>'allow_same_name')::boolean,false)=false and exists
      (select 1 from public.classroom_students m join public.students t on t.teacher_id=m.teacher_id and t.id=m.student_id
       where m.teacher_id=s.teacher_id and m.classroom_id=s.classroom_id and m.deleted_at is null and t.deleted_at is null
       and public.qr_roster_name_key(t.name)=public.qr_roster_name_key(n)) then raise exception 'same name requires confirmation'; end if;
    sid := 'qr_'||e.id::text;
    insert into public.students(teacher_id,id,name,student_code) values(s.teacher_id,sid,n,sc);
    idx := idx+1;
    insert into public.classroom_students(teacher_id,classroom_id,student_id,student_no,sort_order)
      values(s.teacher_id,s.classroom_id,sid,no,idx);
    update public.qr_roster_entries set name=n,student_no=no,student_code=sc,revision=revision+1,imported_student_id=sid where id=e.id;
    added := added || jsonb_build_array(jsonb_build_object('id',e.id,'student_id',sid));
  end loop;
  return jsonb_build_object('added',added);
end $$;
revoke all on function public.qr_roster_name_key(text), public.qr_roster_open(text,boolean), public.qr_roster_sessions_for_class(text), public.qr_roster_close(text),
 public.qr_roster_public(text), public.qr_roster_submit(text,uuid,text,integer,text), public.qr_roster_snapshot(text),
 public.qr_roster_review(text,uuid,integer,text,integer,text), public.qr_roster_import(text,jsonb) from public, anon, authenticated;
grant execute on function public.qr_roster_public(text), public.qr_roster_submit(text,uuid,text,integer,text) to anon, authenticated;
grant execute on function public.qr_roster_open(text,boolean), public.qr_roster_sessions_for_class(text), public.qr_roster_close(text), public.qr_roster_snapshot(text),
 public.qr_roster_review(text,uuid,integer,text,integer,text), public.qr_roster_import(text,jsonb) to authenticated;
commit;
