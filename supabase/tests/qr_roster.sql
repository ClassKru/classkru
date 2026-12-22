-- Isolated local Supabase test database only. All synthetic writes roll back.
begin;
do $$
declare
  uid constant uuid := 'e0000000-0000-4000-8000-000000000001';
  other_uid constant uuid := 'e0000000-0000-4000-8000-000000000002';
  token constant uuid := 'e0000000-0000-4000-8000-000000000003';
  a jsonb; b jsonb; e jsonb; snap jsonb; code text; entry uuid; batch jsonb;
begin
  if has_function_privilege('anon','public.qr_roster_open(text,boolean)','execute')
    or has_function_privilege('anon','public.qr_roster_snapshot(text)','execute')
    or has_function_privilege('anon','public.qr_roster_import(text,jsonb)','execute')
    or not has_function_privilege('anon','public.qr_roster_submit(text,uuid,text,integer,text)','execute')
    then raise exception 'unexpected RPC grants'; end if;
  insert into auth.users(id,email) values(uid,'qr-test@example.invalid'),(other_uid,'qr-other@example.invalid');
  insert into public.teacher_profiles(teacher_id,email) values(uid,'qr-test@example.invalid'),(other_uid,'qr-other@example.invalid');
  insert into public.classrooms(teacher_id,id,subject,class_name) values(uid,'qr-test-room','วิทยาศาสตร์','ป.5/1');
  perform set_config('request.jwt.claim.sub',uid::text,true);
  a := public.qr_roster_open('qr-test-room',false); code := a->>'code';
  e := public.qr_roster_submit(code,token,'เด็กหญิง มินา สุขใจ',2,'00103');
  entry := (e->>'id')::uuid;
  if public.qr_roster_submit(code,token,'different',3,'') <> e then raise exception 'retry not idempotent'; end if;
  snap := public.qr_roster_snapshot(code);
  if jsonb_array_length(snap->'entries') <> 1 then raise exception 'duplicate retry'; end if;
  perform set_config('request.jwt.claim.sub',other_uid::text,true);
  begin
    perform public.qr_roster_snapshot(code);
    raise exception 'ownership bypass';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',uid::text,true);
  batch := jsonb_build_array(jsonb_build_object('id',entry,'revision',1,'name','เด็กหญิง มินา สุขใจ','student_no',2,'student_code','00103'));
  perform public.qr_roster_import(code,batch);
  perform public.qr_roster_import(code,batch);
  snap := public.qr_roster_snapshot(code);
  if not (snap->'entries'->0->>'import_verified')::boolean or jsonb_array_length(snap->'roster')<>1
    or snap->'roster'->0->>'student_code'<>'00103' then raise exception 'import not verified'; end if;
  perform public.qr_roster_submit(code,'e0000000-0000-4000-8000-000000000004','เด็กชาย คนใหม่',2,'');
  snap := public.qr_roster_snapshot(code);
  select id into entry from public.qr_roster_entries where session_code=code and client_token='e0000000-0000-4000-8000-000000000004';
  batch := jsonb_build_array(jsonb_build_object('id',entry,'revision',1,'name','เด็กชาย คนใหม่','student_no',2));
  begin
    perform public.qr_roster_import(code,batch);
    raise exception 'duplicate number accepted';
  exception when others then
    if sqlerrm <> 'duplicate number or code' then raise; end if;
  end;
  perform public.qr_roster_close(code);
  b := public.qr_roster_open('qr-test-room',false);
  if b->>'code' <> code then raise exception 'closed round not recovered'; end if;
  b := public.qr_roster_open('qr-test-room',true);
  if b->>'code'=code or jsonb_array_length(public.qr_roster_snapshot(code)->'entries')<>2
    or (public.qr_roster_public(code)->>'open')::boolean then raise exception 'restart lost prior round'; end if;
  begin
    perform public.qr_roster_submit(code,'e0000000-0000-4000-8000-000000000005','คนใหม่',3,'');
    raise exception 'closed session accepted';
  exception when others then
    if sqlerrm <> 'session closed' then raise; end if;
  end;
end $$;
rollback;
