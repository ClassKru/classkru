const test = require('node:test');
const assert = require('node:assert/strict');
const {createQuota,tokens} = require('../api/_lib/interactive-v5/cloud/monthly-quota');
const fs = require('node:fs');
const {randomUUID} = require('node:crypto');

test('usage never double counts or guesses partial data',()=>{
  assert.equal(tokens({total_tokens:12,input_tokens:8,output_tokens:4}),12);
  assert.equal(tokens({prompt_tokens:8,completion_tokens:4}),12);
  assert.equal(tokens({input_tokens:8}),null);
  assert.equal(tokens(null),null);
});

test('reads preserve unknown usage without showing a balance',async()=>{
  const info=await createQuota({callRpc:async()=>({limit_tokens:100000,used_tokens:null,percent_remaining:null,is_exhausted:false,reset_at:'2027-01-31T17:00:00Z',unavailable_calls:1,pending_calls:0})},'teacher').read();
  assert.equal(info.used_tokens,null);
  assert.equal(info.percent_remaining,null);
  assert.equal(info.unavailable_calls,1);
});

test('retries settlement without repeating HTTP and captures unsuccessful responses',async()=>{
  const calls=[];
  let sends=0;
  const q=createQuota({async callRpc(name,a){
    calls.push(a);
    if(a.p_action==='finish' && calls.filter(item=>item.p_action==='finish').length===1) throw Error('lost reply');
    if(a.p_action==='begin') return {ok:true,output_limit:a.p_requested_output};
    return {ok:true};
  }},'owner',async()=>{ sends++; return Response.json({usage:{total_tokens:23}},{status:400}); });
  const run=q.forRole('builder');
  const requestOptions={method:'POST',headers:{'X-ClassKru-Quota-Key':'job-1:generation:1:builder:outer:1:inner:1'},body:JSON.stringify({messages:[],max_tokens:500})};
  assert.equal((await (await run('url',requestOptions)).json()).usage.total_tokens,23);
  await run('url',{...requestOptions,headers:{'X-ClassKru-Quota-Key':'job-1:generation:1:builder:outer:1:inner:2'}});
  assert.equal(sends,2);
  const finishes=calls.filter(item=>item.p_action==='finish');
  assert.equal(finishes[0].p_tokens,23);
  assert.equal(finishes[0].p_outcome,'http_error');
  assert.equal(finishes[0].p_attempt,finishes[1].p_attempt);
  assert.notEqual(finishes[1].p_attempt,finishes[2].p_attempt);
});

test('transport failure tracked, denied or unavailable reservation prevents fetch',async()=>{
  let seen;
  const q=createQuota({async callRpc(n,a){seen=a;return {ok:true,output_limit:a.p_requested_output}}},'teacher',async()=>{throw Error('abort')});
  await assert.rejects(q.forRole('architect')('url',{headers:{'X-ClassKru-Quota-Key':'job-2:architect:1'},body:JSON.stringify({max_tokens:250})}),/abort/);
  assert.equal(seen.p_tokens,null);
  assert.equal(seen.p_outcome,'transport_error');
  for(const result of [null,{error:'monthly_quota_busy'},{error:'monthly_token_quota_exhausted'}]){
    let sent=false;
    await assert.rejects(createQuota({callRpc:async(name,args)=>args.p_action==='begin'?result:{ok:true}},'teacher',async()=>{sent=true}).forRole('conversation')('url',{headers:{'X-ClassKru-Quota-Key':'conversation-1:message-1'},body:JSON.stringify({max_tokens:250})}),/monthly_/);
    assert.equal(sent,false);
  }
});

test('each provider attempt reserves a prompt upper bound and caps max_tokens before HTTP',async()=>{
  let begin;
  let sentBody;
  const q=createQuota({async callRpc(_name,args){if(args.p_action==='begin'){begin=args;return {ok:true,output_limit:321};}return {ok:true};}},'teacher',async(_url,options)=>{
    assert.equal(Object.keys(options.headers).some(key=>key.toLowerCase()==='x-classkru-quota-key'),false);
    sentBody=JSON.parse(options.body);
    return Response.json({usage:{total_tokens:17}});
  });
  const body=JSON.stringify({messages:[{role:'system',content:'สังเคราะห์'}],max_tokens:9000});
  await q.forRole('architect')('url',{method:'POST',headers:{'X-ClassKru-Quota-Key':'job-3:architect:1:inner:1'},body});
  assert.equal(sentBody.max_tokens,321);
  assert.equal(begin.p_requested_output,9000);
  assert.equal(begin.p_request_key,'job-3:architect:1:inner:1');
  assert.ok(begin.p_prompt_tokens>=Buffer.byteLength(body,'utf8')+1024);
});

test('missing logical request key fails closed before RPC or provider fetch',async()=>{
  let rpcCalls=0,fetchCalls=0;
  const quota=createQuota({async callRpc(){rpcCalls++;return {ok:true,output_limit:100}}},'teacher',async()=>{fetchCalls++;return Response.json({});});
  await assert.rejects(quota.forRole('builder')('url',{body:JSON.stringify({max_tokens:100})}),{code:'monthly_quota_unavailable',status:503});
  assert.equal(rpcCalls,0);
  assert.equal(fetchCalls,0);
});

// Optional isolated PostgreSQL integration. No network or production credentials.
test('reservation migration, replay protection, settlement, teacher isolation and reset', {skip:!process.env.V5_TEST_PGLITE},async t=>{
  const {PGlite}=require('@electric-sql/pglite');
  const pg=new PGlite();
  t.after(()=>pg.close());
  const owner=randomUUID(),other=randomUUID();
  await pg.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users(id uuid primary key); insert into auth.users values ('${owner}'),('${other}');`);
  await pg.exec(fs.readFileSync('supabase/migrations/20261229060705_v5_monthly_usage.sql','utf8'));
  await pg.exec(fs.readFileSync('supabase/migrations/20261231130000_v5_reviews_quota_reset_and_reservations.sql','utf8'));
  const permissions=(await pg.query(`select
    has_table_privilege('anon','public.v5_teacher_reviews','select') as anon_review_read,
    has_table_privilege('authenticated','public.v5_teacher_reviews','insert') as teacher_review_insert,
    has_table_privilege('service_role','public.v5_teacher_reviews','insert') as service_review_insert,
    has_function_privilege('anon','public.v5_reset_monthly_usage(uuid,uuid,text)','execute') as anon_reset,
    has_function_privilege('service_role','public.v5_reset_monthly_usage(uuid,uuid,text)','execute') as service_reset,
    (select relrowsecurity from pg_class where oid='public.v5_teacher_reviews'::regclass) as review_rls`)).rows[0];
  assert.deepEqual(permissions,{anon_review_read:false,teacher_review_insert:false,service_review_insert:true,anon_reset:false,service_reset:true,review_rls:true});
  const db={async callRpc(n,a){
    const vals=['teacher','action','attempt','service','tokens','provider_id','outcome','prompt_tokens','requested_output','request_key'].map(k=>a['p_'+k]??null);
    return (await pg.query('select public.v5_monthly_usage_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as q',vals)).rows[0].q;
  }};
  let requestNumber=0;
  const begin=(teacher=owner,prompt=1000,output=99000)=>db.callRpc('',{p_teacher:teacher,p_action:'begin',p_attempt:randomUUID(),p_request_key:`test-request-${++requestNumber}`,p_service:'builder',p_prompt_tokens:prompt,p_requested_output:output});
  const id=randomUUID();
  const key='test-replay-key-1';
  const args={p_teacher:owner,p_attempt:id,p_request_key:key,p_service:'architect',p_prompt_tokens:1000,p_requested_output:99000};
  await db.callRpc('',{...args,p_action:'begin'});
  assert.equal((await db.callRpc('',{...args,p_attempt:randomUUID(),p_action:'begin'})).error,'monthly_quota_duplicate');
  assert.equal((await begin()).error,'monthly_quota_busy');
  for(let i=0;i<2;i++)await db.callRpc('',{...args,p_action:'finish',p_outcome:'response',p_tokens:100001});
  const info=await createQuota(db,owner).read();
  assert.equal(info.used_tokens,100001);
  assert.equal(info.percent_remaining,0);
  assert.equal(new Date(info.reset_at).getUTCHours(),17);
  assert.equal((await begin()).error,'monthly_token_quota_exhausted');
  assert.equal((await createQuota(db,other).read()).used_tokens,0);
  await pg.query('select public.v5_reset_monthly_usage($1,$1,$2)',[owner,'account']);
  assert.equal((await createQuota(db,owner).read()).used_tokens,0);
  assert.equal((await pg.query('select count(*)::int as n from public.v5_quota_calls')).rows[0].n,1);
  await pg.query('select public.v5_reset_monthly_usage(null,$1,$2)',[owner,'all']);
  assert.equal((await createQuota(db,other).read()).used_tokens,0);
  await pg.exec("update public.v5_quota_calls set started_at=now()-interval '2 months'");
  assert.equal((await createQuota(db,owner).read()).used_tokens,0);
  const batch=await Promise.all([begin(),begin(),begin()]);
  assert.equal(batch.filter(x=>x.ok).length,1);
  assert.equal((await createQuota(db,owner).read()).percent_remaining,null);
  await pg.exec("update public.v5_quota_calls set outcome='unknown' where outcome='pending'");
  assert.equal((await begin()).error,'monthly_quota_unavailable');
  assert.equal((await createQuota(db,owner).read()).used_tokens,null);
  await pg.exec("update public.v5_quota_calls set outcome='transport_error' where outcome='unknown'");
  assert.equal((await begin()).error,'monthly_quota_unavailable');
  const lost=(await pg.query("select attempt_id from public.v5_quota_calls where outcome='transport_error'")).rows[0];
  await db.callRpc('',{...args,p_attempt:lost.attempt_id,p_action:'finish',p_tokens:99,p_outcome:'response'});
  assert.equal((await createQuota(db,owner).read()).used_tokens,99);

  const firstAttempt=randomUUID(),secondAttempt=randomUUID();
  const beginForOther=(attempt,key)=>db.callRpc('',{p_teacher:other,p_action:'begin',p_attempt:attempt,p_request_key:key,p_service:'conversation',p_prompt_tokens:100,p_requested_output:100});
  await beginForOther(firstAttempt,'provider-dedupe-first');
  await db.callRpc('',{p_teacher:other,p_attempt:firstAttempt,p_action:'finish',p_provider_id:'provider-shared-id',p_tokens:40,p_outcome:'response'});
  await beginForOther(secondAttempt,'provider-dedupe-second');
  await assert.rejects(db.callRpc('',{p_teacher:other,p_attempt:secondAttempt,p_action:'finish',p_provider_id:'provider-shared-id',p_tokens:40,p_outcome:'response'}));
  assert.equal((await pg.query("select sum(tokens)::int as tokens,count(*)::int as calls from public.v5_quota_calls where teacher_id=$1 and provider_id='provider-shared-id'",[other])).rows[0].tokens,40);
  assert.equal((await createQuota(db,other).read()).used_tokens,null);
});

test('quota endpoint scopes reads to the session and disables caching',async()=>{
  const {createInteractiveV5Handler}=require('../api/_lib/interactive-v5/web-handler');
  const handler=createInteractiveV5Handler({
    env:{INTERACTIVE_V5_WEB_ENABLED:'true'},originIsValid:()=>true,
    authenticate:async()=>({id:'teacher'}),
    quotaForTeacher:id=>({read:async()=>{assert.equal(id,'teacher');return {used_tokens:23}}}),
    respond:(res,status,data)=>({status,data})
  });
  let cache;
  const result=await handler({method:'GET',query:{path:'usage',teacher_id:'other'},headers:{}},
    {setHeader(k,v){if(k==='Cache-Control')cache=v}});
  assert.equal(result.status,200);
  assert.equal(result.data.monthly_quota.used_tokens,23);
  assert.match(cache,/no-store/);
});

test('pre-aborted request is known not sent',async()=>{
  let last;
  const q=createQuota({async callRpc(n,a){last=a;return {ok:true,output_limit:a.p_requested_output}}},'teacher',async()=>assert.fail());
  await assert.rejects(q.forRole('conversation')('url',{headers:{'X-ClassKru-Quota-Key':'conversation-preabort-1'},body:JSON.stringify({max_tokens:50}),signal:AbortSignal.abort()}),{name:'AbortError'});
  assert.equal(last.p_outcome,'not_sent');
  assert.equal(last.p_tokens,0);
});
