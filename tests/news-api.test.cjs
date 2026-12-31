const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../api/_lib/supabase-admin');
const { publicNews, developerNews } = require('../api/_lib/news-page');
const { createSessionToken } = require('../api/_lib/dev-auth');
const id = '11111111-1111-4111-8111-111111111111';
function response() {
  return { headers:{}, setHeader(k,v){this.headers[k]=v;}, status(n){this.code=n;return this;},
    json(body){this.body=body;return this;}, send(body){this.body=body;return this;} };
}
test('public and developer routes enforce visibility, private images and session', async t => {
  const old = { ...process.env };
  process.env.DEV_CONSOLE_PASSWORD='synthetic'; process.env.DEV_SESSION_SECRET='x'.repeat(40);
  t.after(()=>{ if (old.DEV_CONSOLE_PASSWORD === undefined) delete process.env.DEV_CONSOLE_PASSWORD; else process.env.DEV_CONSOLE_PASSWORD=old.DEV_CONSOLE_PASSWORD;
    if (old.DEV_SESSION_SECRET === undefined) delete process.env.DEV_SESSION_SECRET; else process.env.DEV_SESSION_SECRET=old.DEV_SESSION_SECRET; });
  const row = {id,slug:'private',title:'ลับ',summary:'สรุป',body:'เนื้อหา',category:'updates',audience:'premium',
    status:'published',cover_key:'qr',image_mime:'image/png',image_base64:'YWJj',updated_at:'2026-12-31T00:00:00Z'};
  const selects=[];
  t.mock.method(db,'selectRows',async (table, opts) => {
    selects.push(opts);
    if (table === 'teacher_profiles') return [{subscription_status:'active',paid_until:'2099-01-01T00:00:00Z'}];
    return [row];
  });
  t.mock.method(global,'fetch',async()=>({ok:true,json:async()=>({id})}));
  const req={method:'GET',headers:{},query:{image:id}};
  let res=response(); await publicNews(req,res); assert.equal(res.code,404);
  res=response(); await publicNews({...req,headers:{authorization:'Bearer synthetic'}},res);
  assert.equal(res.code,200); assert.equal(res.headers['Content-Type'],'image/png');
  row.status='draft'; res=response(); await publicNews({...req,headers:{authorization:'Bearer synthetic'}},res); assert.equal(res.code,404);
  res=response(); await developerNews({method:'GET',headers:{},query:{}},res); assert.equal(res.code,401);
  const cookie='classkru_dev_session='+createSessionToken();
  res=response(); await developerNews({method:'GET',headers:{cookie},query:{}},res);
  assert.equal(res.code,200); assert(!selects.at(-1).select.includes('base64'));
  assert(!selects.at(-1).select.split(',').includes('body'));
  row.status='published'; row.audience='all';
  res=response(); await publicNews({method:'GET',headers:{},query:{}},res);
  assert.equal(res.code,200); assert(!selects.at(-1).select.split(',').includes('body'));
  assert.equal(res.body.articles[0].image_base64,undefined);
});
