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
    if(calls.length===2) throw Error('lost reply');
    return {ok:true};
  }},'owner',async()=>{ sends++; return Response.json({usage:{total_tokens:23}},{status:400}); });
  const run=q.forRole('builder');
  assert.equal((await (await run()).json()).usage.total_tokens,23);
  await run();
  assert.equal(sends,2);
  assert.equal(calls[1].p_tokens,23);
  assert.equal(calls[1].p_outcome,'http_error');
  assert.equal(calls[1].p_attempt,calls[2].p_attempt);
  assert.notEqual(calls[1].p_attempt,calls[3].p_attempt);
});

test('transport failure tracked, denied or unavailable reservation prevents fetch',async()=>{
  let seen;
  const q=createQuota({async callRpc(n,a){seen=a;return {ok:true}}},'teacher',async()=>{throw Error('abort')});
  await assert.rejects(q.forRole('architect')(),/abort/);
  assert.equal(seen.p_tokens,null);
  assert.equal(seen.p_outcome,'transport_error');
  for(const result of [null,{error:'monthly_quota_busy'},{error:'monthly_token_quota_exhausted'}]){
    let sent=false;
    await assert.rejects(createQuota({callRpc:async()=>result},'teacher',async()=>{sent=true}).forRole('conversation')(),/monthly_/);
    assert.equal(sent,false);
  }
});

// Optional isolated PostgreSQL integration. No network or production credentials.
test('migration, simultaneous requests, settlement replay, teacher isolation and reset', {skip:!process.env.V5_TEST_PGLITE},async t=>{
  const {PGlite}=require('@electric-sql/pglite');
  const pg=new PGlite();
  t.after(()=>pg.close());
  const owner=randomUUID(),other=randomUUID();
  await pg.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users(id uuid primary key); insert into auth.users values ('${owner}'),('${other}');`);
  await pg.exec(fs.readFileSync('supabase/migrations/20261229060705_v5_monthly_usage.sql','utf8'));
  const db={async callRpc(n,a){
    const vals=['teacher','action','attempt','service','tokens','provider_id','outcome'].map(k=>a['p_'+k]??null);
    return (await pg.query('select public.v5_monthly_usage($1,$2,$3,$4,$5,$6,$7) as q',vals)).rows[0].q;
  }};
  const begin=()=>db.callRpc('',{p_teacher:owner,p_action:'begin',p_attempt:randomUUID(),p_service:'builder'});
  const id=randomUUID();
  const args={p_teacher:owner,p_attempt:id,p_service:'architect'};
  await db.callRpc('',{...args,p_action:'begin'});
  assert.equal((await begin()).error,'monthly_quota_busy');
  for(let i=0;i<2;i++)await db.callRpc('',{...args,p_action:'finish',p_outcome:'response',p_tokens:100001});
  const info=await createQuota(db,owner).read();
  assert.equal(info.used_tokens,100001);
  assert.equal(info.percent_remaining,0);
  assert.equal(new Date(info.reset_at).getUTCHours(),17);
  assert.equal((await begin()).error,'monthly_token_quota_exhausted');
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
  const q=createQuota({async callRpc(n,a){last=a;return {ok:true}}},'teacher',async()=>assert.fail());
  await assert.rejects(q.forRole('conversation')('url',{signal:AbortSignal.abort()}),{name:'AbortError'});
  assert.equal(last.p_outcome,'not_sent');
  assert.equal(last.p_tokens,0);
});
