// Synthetic integration test. Install playwright and @electric-sql/pglite outside the app.
// Set PLAYWRIGHT_MODULE and PGLITE_MODULE to their module paths when needed.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {firefox}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const uid='11111111-1111-4111-8111-111111111111';
const origin='https://qr.local.test';
async function main() {
  const db=await PGlite.create();
  let browser;
  try {
    await db.exec("create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text);"+
      "create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;"+
      "create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email','teacher@example.invalid','sub',auth.uid())$$;"+
      "grant usage on schema auth to anon,authenticated;");
    const base=read('supabase/migrations/202608260001_classkru_relational_schema.sql');
    await db.exec(base.split('-- Seed the eight')[0]+base.slice(base.indexOf('-- RLS is enabled')));
    await db.exec("insert into auth.users values ('"+uid+"','teacher@example.invalid');"+
      "insert into teacher_profiles(teacher_id,email) values ('"+uid+"','teacher@example.invalid');"+
      "insert into classrooms(teacher_id,id,subject,class_name) values ('"+uid+"','room1','วิทยาศาสตร์','ป.5/1');");
    await db.exec(read('supabase/migrations/202612220001_qr_roster.sql'));
    await db.exec(read('supabase/tests/qr_roster.sql'));
    browser=await firefox.launch({headless:true});
    let queue=Promise.resolve(), offline=false, loseResponse=false, late=false, joinCode='';
    async function pageFor(teacher,width) {
      const page=await browser.newPage({viewport:{width,height:864}});
      await page.exposeFunction('mockRpc',(name,args)=>{
        const run=async()=>{
          if (offline && name==='qr_roster_submit') return {data:null,error:{message:'offline'}};
          try {
            assert.match(name,/^qr_roster_[a-z_]+$/);
            const keys=Object.keys(args); keys.forEach(k=>assert.match(k,/^p_[a-z_]+$/));
            await db.exec("reset role;set request.jwt.claim.sub='"+(teacher?uid:'')+"';set role "+(teacher?'authenticated':'anon'));
            if (late && name==='qr_roster_snapshot') {
              late=false;
              await db.query("select qr_roster_submit($1,$2,$3,$4,$5)",[joinCode,'22222222-2222-4222-8222-222222222222','คนมาทีหลัง',3,'00003']);
            }
            const sql='select public.'+name+'('+keys.map((k,i)=>k+'=> $'+(i+1)).join(',')+') as data';
            const result=await db.query(sql,Object.values(args).map(v=>v&&typeof v==='object'?JSON.stringify(v):v));
            if (loseResponse && name==='qr_roster_submit') {
              loseResponse=false;
              return {data:null,error:{message:'response lost after commit'}};
            }
            return {data:result.rows[0].data,error:null};
          } catch (_) { return {data:null,error:{message:'RPC failed'}}; }
        };
        const next=queue.then(run,run); queue=next.then(()=>{}); return next;
      });
      await page.addInitScript(({uid,teacher})=>{
        const user=teacher?{id:uid}:null;
        window.supabase={createClient:()=>({rpc:window.mockRpc,auth:{getSession:async()=>({data:{session:user?{user}:null}})}})};
        Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copied=value;}}});
      },{uid,teacher});
      await page.route('**/*',route=>{
        const url=new URL(route.request().url()), rel=url.pathname.slice(1);
        if (url.origin===origin && /^(join-activity\.html|js\/(?:vendor\/)?[\w.-]+\.js|css\/qr-roster\.css)$/.test(rel) && fs.existsSync(path.join(root,rel)))
          return route.fulfill({path:path.join(root,rel)});
        return route.abort();
      });
      return page;
    }
    const teacher=await pageFor(true,1440), student=await pageFor(false,390);
    const shot=async(page,name)=>{
      if (process.env.QR_SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.QR_SCREENSHOT_DIR,name+'.png'),fullPage:true});
    };
    await teacher.goto(origin+'/join-activity.html?classId=room1&mode=roster');
    await teacher.locator('[data-action=copy]').click();
    await shot(teacher,'teacher');
    const url=await teacher.evaluate(()=>window.copied);
    joinCode=new URL(url).searchParams.get('roster');
    await student.goto(url);
    await student.locator('#qr-student-form').waitFor();
    await shot(student,'student');
    await student.locator('[data-prefix]').nth(1).click();
    await student.locator('[name=name]').fill('ด.ญ.เด็กหญิง มินา สุขใจ');
    await student.locator('[name=no]').fill('2');
    await student.locator('[name=code]').fill('00103');
    offline=true;
    await student.locator('[type=submit]').click();
    await student.locator('[data-notice]').getByText('ยังดำเนินการไม่ได้',{exact:false}).waitFor();
    offline=false; loseResponse=true;
    await student.locator('[type=submit]').click();
    await student.locator('[data-notice]').getByText('ยังดำเนินการไม่ได้',{exact:false}).waitFor();
    await student.reload();
    await student.getByText('ลองส่งชื่อเดิมอีกครั้ง').waitFor();
    assert.equal(await student.locator('[name=code]').inputValue(),'00103');
    await student.locator('[type=submit]').click();
    await student.getByText('ส่งชื่อให้ครูแล้ว').waitFor();
    assert.equal(await student.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('classkru_qr_pending:')).length),0);
    await teacher.locator('[data-field=name]').waitFor({timeout:10000});
    await teacher.reload();
    await teacher.locator('[data-field=name]').waitFor();
    await teacher.locator('[data-action=project]').click();
    assert.equal(await teacher.locator('.qrr-row').count(),0);
    const normal=await teacher.locator('.qrr-code').boundingBox();
    assert(normal.width>300);
    await shot(teacher,'project');
    await teacher.locator('[data-action=project]').click();
    late=true;
    await teacher.locator('[data-action=import]').click();
    await teacher.getByText('เพิ่มเข้าห้องแล้ว 1 คน').waitFor();
    await teacher.locator('[data-field=name]').waitFor();
    await teacher.locator('[data-action=stop]').click();
    await teacher.locator('[data-action=open]').click();
    await teacher.locator('[data-round]').waitFor();
    await teacher.locator('[data-round]').selectOption(joinCode);
    await teacher.locator('[data-field=name]').waitFor();
    assert.equal(await teacher.locator('[data-field=name]').inputValue(),'คนมาทีหลัง');
    assert.equal(await student.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    await db.exec('reset role');
    const rows=(await db.query('select student_code from students order by student_code')).rows;
    assert.deepEqual(rows.map(x=>x.student_code),['00103']);
    console.log('PASS: local SQL, Firefox, retry, reload, projection, late arrival, restart and recovery');
  } finally { if (browser) await browser.close(); await db.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
