/* QR roster is isolated from the legacy activity and never falls back to local data. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) {
    root.QrRoster = api;
    root.document.addEventListener('DOMContentLoaded', () => api.mount(root));
  }
})(typeof window === 'undefined' ? null : window, function () {
  const prefixes = ['เด็กชาย','เด็กหญิง','นาย','นางสาว'];
  const aliases = {'ด.ช.':'เด็กชาย','ด.ญ.':'เด็กหญิง','น.ส.':'นางสาว','เด็กชาย':'เด็กชาย','เด็กหญิง':'เด็กหญิง','นางสาว':'นางสาว','นาย':'นาย','นาง':'นาง'};
  const prefixPattern = /^(เด็กชาย|เด็กหญิง|นางสาว|นาย|นาง|ด\.ช\.|ด\.ญ\.|น\.ส\.)\s*/u;
  function splitName(value) {
    let name = String(value || '').trim().replace(/\s+/gu,' ');
    let prefix = '', match;
    while ((match = name.match(prefixPattern))) {
      if (!prefix) prefix = aliases[match[1]];
      name = name.slice(match[0].length).trim();
    }
    return {prefix, name};
  }
  function fullName(value, selected) {
    const parsed = splitName(value);
    const prefix = selected || parsed.prefix;
    return (prefix ? prefix + ' ' : '') + parsed.name;
  }
  function nameKey(value) { return splitName(value).name.normalize('NFKC').replace(/\s/gu,'').toLocaleLowerCase(); }
  function cleanRow(row) {
    const name = fullName(row.name, '');
    const no = Number(row.student_no);
    const code = String(row.student_code || '').trim();
    return {name, student_no:no, student_code:code};
  }
  function issue(row, others, roster) {
    const r = cleanRow(row);
    if (splitName(r.name).name.length < 2 || r.name.length > 100 || !Number.isInteger(r.student_no) || r.student_no < 1 || r.student_no > 9999 || r.student_code.length > 40) return 'กรอกชื่อและเลขที่ให้ถูกต้อง';
    const all = others.concat(roster).filter(x => !x.imported_student_id);
    if (all.some(x => Number(x.student_no) === r.student_no && x.student_no != null)) return 'เลขที่ซ้ำ';
    if (r.student_code && all.some(x => String(x.student_code || '').trim() === r.student_code)) return 'รหัสซ้ำ';
    if (all.some(x => nameKey(x.name) === nameKey(r.name))) return 'ชื่อซ้ำ';
    return '';
  }
  function joinUrl(href, code) {
    const url = new URL(href);
    url.search = ''; url.hash = ''; url.searchParams.set('roster',code);
    return url.href;
  }
  // A pending request must reuse its original token even after a tab reload.
  // Keep at most five short-lived records in this tab, never in shared local storage.
  const pendingPrefix='classkru_qr_pending:';
  const pendingTtl=60*60*1000;
  function pendingSubmission(storage, code, value, now=Date.now()) {
    if (!/^[a-f0-9]{32}$/.test(code)) throw Error('invalid QR');
    const key=pendingPrefix+code;
    const valid=r=>r && Number.isFinite(r.at) && r.at<=now && now-r.at<pendingTtl &&
      r.payload && r.payload.p_code===code && /^[0-9a-f-]{36}$/i.test(r.payload.p_token) &&
      typeof r.payload.p_name==='string' && Number.isInteger(r.payload.p_no) && typeof r.payload.p_student_code==='string';
    if (value===null) { storage.removeItem(key); return null; }
    const raw=storage.getItem(key);
    if (raw) {
      let saved;
      try { saved=JSON.parse(raw); } catch (_) { throw Error('invalid pending submission'); }
      if (valid(saved)) return saved.payload;
      storage.removeItem(key);
    }
    if (!value) return null;
    const keys=[];
    for (let i=0;i<storage.length;i++) if (storage.key(i)?.startsWith(pendingPrefix)) keys.push(storage.key(i));
    for (const other of keys) {
      try {
        const r=JSON.parse(storage.getItem(other));
        if (!r || !Number.isFinite(r.at) || r.at>now || now-r.at>=pendingTtl) storage.removeItem(other);
      } catch (_) { storage.removeItem(other); }
    }
    let count=0;
    for (let i=0;i<storage.length;i++) if (storage.key(i)?.startsWith(pendingPrefix)) count++;
    if (count>=5) throw Error('pending submission limit');
    const record={at:now,payload:value};
    if (!valid(record)) throw Error('invalid pending submission');
    storage.setItem(key,JSON.stringify(record));
    return value;
  }
  function mount(win) {
    const doc = win.document, params = new URLSearchParams(win.location.search);
    const code = params.get('roster'), classId = params.get('classId');
    if (!code && params.get('mode') !== 'roster') return;
    doc.body.classList.add('qr-roster-mode');
    const app = doc.createElement('main'); app.id = 'qr-roster-app'; doc.body.append(app);
    const escape = v => String(v == null ? '' : v).replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
    const btn = (action,label,cls='') => '<button type="button" data-action="'+action+'" class="'+cls+'">'+label+'</button>';
    const room = s => [s.subject,s.class_name].filter(Boolean).join(' · ');
    const notice = (message, error=false) => {
      const el = app.querySelector('[data-notice]');
      if (el) { el.textContent = message; el.className = error ? 'qrr-error' : 'qrr-note'; }
    };
    let displayed=new Map(), rounds=[], teacherId='', client, session=null, snapshot=null, busy=false, project=false, filter=false, drafts=new Map(), poll=null, stopped=false, studentPayload=null;
    function shell(content) {
      app.innerHTML = '<div class="qrr-wrap">'+content+'</div>';
    }
    function message(text) { shell('<section class="qrr-card qrr-phone"><h1>รับรายชื่อด้วย QR</h1><p role="status">'+escape(text)+'</p>'+btn('retry','ลองอีกครั้ง')+'</section>'); }
    async function rpc(name,args) {
      if (!client) throw Error('ยังเชื่อมต่อระบบไม่ได้');
      const {data,error} = await client.rpc(name,args);
      if (error) {
        const safe={
          'entry changed; refresh review':'รายการเปลี่ยนจากอีกเครื่อง กรุณาตรวจรายการล่าสุด',
          'duplicate number or code':'เลขที่หรือรหัสซ้ำ กรุณาตรวจรายชื่อ',
          'same name requires confirmation':'ชื่อซ้ำ กรุณายืนยันว่าเป็นคนละคน',
          'session closed':'รอบนี้หยุดรับแล้ว กรุณาขอ QR ใหม่'
        };
        throw Error(safe[error.message] || (error.code==='PGRST202' ? 'ระบบรับรายชื่อยังติดตั้งไม่ครบ กรุณาติดต่อผู้ดูแล' : 'ยังดำเนินการไม่ได้ กรุณาตรวจสอบการเชื่อมต่อและลองอีกครั้ง'));
      }
      return data;
    }
    async function teacherAuth() {
      const {data,error} = await client.auth.getSession();
      if (error || !data.session || !data.session.user) throw Error('กรุณาเข้าสู่ระบบครูก่อนเปิดรับรายชื่อ');
      teacherId=data.session.user.id;
    }
    function qrDraw() {
      const box = app.querySelector('.qrr-code');
      if (box && session && win.QRCode) {
        box.replaceChildren();
        new win.QRCode(box,{text:joinUrl(win.location.href,session.code),width:220,height:220,correctLevel:win.QRCode.CorrectLevel.M});
      }
    }
    function teacherRender() {
      if (!session) return;
      const active = snapshot && snapshot.open;
      const entries = snapshot ? snapshot.entries : [];
      if (project) {
        shell('<section class="qrr-project"><h1>'+escape(room(session))+'</h1><p>'+(active?'สแกนเพื่อส่งชื่อ':'หยุดรับรายชื่อแล้ว')+'</p>'+(active?'<div class="qrr-code"></div>':'')+'<h2>ส่งชื่อแล้ว '+entries.length+' คน</h2><div>'+btn('project','กลับหน้าครู')+'</div></section>');
        qrDraw(); return;
      }
      const shown = entries.filter(e => !filter || (!e.imported_student_id && issue(drafts.get(e.id)||e, entries.filter(x=>x.id!==e.id&&!x.imported_student_id),snapshot.roster)));
      displayed=new Map(shown.filter(e=>!e.imported_student_id).map(e=>[e.id,e.revision]));
      shell('<div class="qrr-head"><div><h1>รับนักเรียนด้วย QR</h1><p class="qrr-room">'+escape(room(session))+'</p></div>'+btn('closepage','ปิดหน้า')+'</div>'+
        (rounds.length>1?'<label>รอบรับรายชื่อ<select data-round>'+rounds.map(r=>'<option value="'+escape(r.code)+'" '+(r.code===session.code?'selected':'')+'>'+escape(new Date(r.created_at).toLocaleString('th-TH'))+' · ค้างตรวจ '+r.pending+'</option>').join('')+'</select></label>':'')+
        '<div class="qrr-grid"><section class="qrr-card qrr-poster"><h2>'+(active?'สแกนเพื่อเข้าห้องเรียน':'หยุดรับรายชื่อแล้ว')+'</h2>'+
        (active?'<div class="qrr-code"></div><p class="qrr-muted">ลิงก์ใช้ได้ถึง '+escape(new Date(session.expires_at).toLocaleTimeString('th-TH',{hour:'2-digit',minute:'2-digit'}))+'</p><div class="qrr-actions">'+btn('copy','คัดลอกลิงก์')+btn('project','ขยาย QR')+btn('stop','หยุดรับ')+'</div>':btn('open','เปิดรับอีกครั้ง','primary'))+
        '</section><section class="qrr-card"><div class="qrr-head"><h2>รายชื่อที่ส่งมา '+entries.length+' คน</h2>'+btn('filter',filter?'ดูทั้งหมด':'ดูรายการต้องแก้')+'</div><p class="qrr-muted">ตรวจเลขที่และชื่อก่อนเพิ่มเข้าห้อง รายการที่ซ้ำจะถูกพักไว้</p>'+
        '<div data-rows>'+(shown.map(e=>rowHtml(e,entries)).join('')||'<p class="qrr-muted">ยังไม่มีรายการในมุมมองนี้</p>')+'</div>'+
        '<div class="qrr-footer"><p role="status" data-notice></p><div class="qrr-actions">'+btn('import','เพิ่มเข้าห้อง '+readyCount()+' คน','primary')+'</div></div></section></div>'+
        '<p class="qrr-muted"><a href="join-activity.html?classId='+encodeURIComponent(classId)+'">เปิดกิจกรรมถามตอบเดิม</a></p>');
      qrDraw();
    }
    function readyCount() {
      const pending=snapshot.entries.filter(e=>!e.imported_student_id);
      return pending.filter(e=>displayed.has(e.id)).filter(e=>{
        const why=issue(drafts.get(e.id)||e,pending.filter(x=>x.id!==e.id).map(x=>drafts.get(x.id)||x),snapshot.roster);
        return !why || (why==='ชื่อซ้ำ' && sameNames.has(e.id));
      }).length;
    }
    function rowHtml(e,entries) {
      const r=drafts.get(e.id)||e;
      if (e.imported_student_id) return '<div class="qrr-row" data-id="'+escape(e.id)+'"><b>'+escape(e.name)+'</b><span class="qrr-note">เพิ่มแล้ว</span>'+
        (drafts.has(e.id)?'<span class="qrr-error">รายการนี้เพิ่มจากอีกเครื่องแล้ว การแก้ไขยังไม่ถูกบันทึก</span>'+btn('discard','คืนค่าจากระบบ'):'')+'</div>';
      const problem=issue(r,entries.filter(x=>x.id!==e.id&&!x.imported_student_id).map(x=>drafts.get(x.id)||x),snapshot.roster);
      return '<div class="qrr-row" data-id="'+escape(e.id)+'"><div class="qrr-fields">'+
        '<label>ชื่อและนามสกุล<input data-field="name" maxlength="100" value="'+escape(r.name)+'"></label>'+
        '<label>เลขที่<input data-field="student_no" inputmode="numeric" value="'+escape(r.student_no)+'"></label>'+
        '<label>รหัส (ถ้ามี)<input data-field="student_code" maxlength="40" value="'+escape(r.student_code)+'"></label></div>'+
        '<span data-issue class="'+(problem?'qrr-error':'qrr-note')+'">'+escape(problem||'พร้อมเพิ่ม')+'</span>'+
        (drafts.has(e.id)?btn('save-row','บันทึกการแก้ไข')+btn('discard','คืนค่าจากระบบ'):'')+
        (problem==='ชื่อซ้ำ'?'<label><span><input type="checkbox" data-samename '+(sameNames.has(e.id)?'checked':'')+'> ยืนยันว่าเป็นคนละคน</span></label>':'')+'</div>';
    }
    function mergeSnapshot(next) {
      snapshot=next;
      for (const [id,d] of drafts) {
        const remote=next.entries.find(e=>e.id===id);
        if (!remote || remote.imported_student_id || remote.revision!==d.revision) { d.conflict=true; sameNames.delete(id); }
      }
    }
    async function refresh(force=false) {
      if (!session || stopped || busy) return;
      try {
        const next=await rpc('qr_roster_snapshot',{p_code:session.code});
        if (!next || stopped || busy || next.code!==session.code) return;
        const changed=JSON.stringify(snapshot)!==JSON.stringify(next);
        mergeSnapshot(next);
        if ((changed||force) && !app.contains(doc.activeElement)) teacherRender();
        else if ((changed||force) && !app.querySelector('input:focus')) teacherRender();
        else if (changed) notice('มีข้อมูลใหม่ จะอัปเดตเมื่อออกจากช่องแก้ไข');
      } catch (_) { notice('อัปเดตรายชื่อไม่ได้ กรุณาตรวจการเชื่อมต่อ',true); }
    }
    async function open(restart=false) {
      await teacherAuth();
      if (!classId) throw Error('ไม่พบห้องเรียน กรุณาเปิดจากห้องที่ต้องการ');
      session=await rpc('qr_roster_open',{p_classroom_id:classId,p_restart:restart});
      rounds=await rpc('qr_roster_sessions_for_class',{p_classroom_id:classId});
      snapshot=null; drafts.clear(); project=false;
      snapshot=await rpc('qr_roster_snapshot',{p_code:session.code});
      teacherRender();
      if (!poll) poll=win.setInterval(()=>refresh(),4000);
    }
    async function saveRow(id) {
      const d=drafts.get(id);
      if (!d) return;
      if (d.conflict) throw Error('รายการเปลี่ยนจากอีกเครื่อง กรุณาคืนค่าแล้วตรวจใหม่');
      const r=cleanRow(d);
      if (issue(r,[],[])) throw Error('กรอกชื่อและเลขที่ให้ถูกต้องก่อนบันทึก');
      const saved=await rpc('qr_roster_review',{p_code:session.code,p_id:id,p_revision:d.revision,p_name:r.name,p_no:r.student_no,p_student_code:r.student_code});
      const current=drafts.get(id);
      if (current===d) drafts.delete(id);
      else if (current) drafts.set(id,{...current,revision:saved.revision});
      const at=snapshot.entries.findIndex(e=>e.id===id);
      if (at>=0) snapshot.entries[at]=saved;
    }
    async function importRows() {
      // Flush edits first, then re-read the server roster before selecting a safe batch.
      const reviewed=new Map(displayed);
      for (const id of Array.from(reviewed.keys())) {
        if (drafts.has(id)) {
          await saveRow(id);
          const saved=snapshot.entries.find(e=>e.id===id);
          if (saved && !drafts.has(id)) reviewed.set(id,saved.revision);
        }
      }
      if (drafts.size) throw Error('มีการแก้ไขใหม่ระหว่างบันทึก กรุณาตรวจอีกครั้ง');
      const fresh=await rpc('qr_roster_snapshot',{p_code:session.code});
      mergeSnapshot(fresh);
      const pending=fresh.entries.filter(e=>!e.imported_student_id);
      // Same-name overrides are explicit and never override number or code collisions.
      const selected=pending.filter(e=>reviewed.get(e.id)===e.revision).filter(e=>{
        const why=issue(e,pending.filter(x=>x.id!==e.id),fresh.roster);
        return !why || (why==='ชื่อซ้ำ' && sameNames.has(e.id));
      });
      if (!selected.length) { teacherRender(); notice('ไม่มีรายการที่พร้อมเพิ่ม กรุณาตรวจรายการล่าสุด',true); return; }
      const payload=selected.map(e=>({id:e.id,revision:e.revision,name:e.name,student_no:e.student_no,student_code:e.student_code,allow_same_name:sameNames.has(e.id)}));
      const result=await rpc('qr_roster_import',{p_code:session.code,p_entries:payload});
      const verified=await rpc('qr_roster_snapshot',{p_code:session.code});
      if (!result || !Array.isArray(result.added) || !payload.every(e=>verified.entries.some(x=>x.id===e.id&&x.imported_student_id&&x.import_verified))) throw Error('ยังยืนยันผลการเพิ่มไม่ได้ กรุณารีเฟรชก่อนลองอีกครั้ง');
      mergeSnapshot(verified); sameNames.clear(); teacherRender();
      notice('เพิ่มเข้าห้องแล้ว '+payload.length+' คน');
      // Signal other ClassKru tabs only after server verification.
      try { win.localStorage.setItem('classkru_qr_roster_changed',JSON.stringify({teacherId,at:Date.now()})); } catch (_) {}
    }
    const sameNames=new Set();
    function studentForm(info) {
      const choices=['ด.ช.','ด.ญ.','นาย','นางสาว'];
      shell('<section class="qrr-card qrr-phone"><h1>ส่งชื่อให้ครู</h1><p class="qrr-room">'+escape(room(info))+'</p>'+
        (info.open?'<form id="qr-student-form"><p class="qrr-muted">คำนำหน้า (ไม่บังคับ เลือกหรือพิมพ์เองได้)</p><div class="qrr-chips">'+choices.map(p=>'<button type="button" data-prefix="'+escape(p)+'" aria-pressed="false">'+escape(p)+'</button>').join('')+'</div>'+
        '<label>ชื่อและนามสกุล<input name="name" required maxlength="100" autocomplete="name"></label>'+
        '<label>เลขที่<input name="no" required inputmode="numeric" pattern="[0-9]{1,4}"></label>'+
        '<label>รหัสนักเรียน (ถ้ามี)<input name="code" maxlength="40"></label><p role="status" data-notice></p><button class="primary" type="submit">ส่งชื่อให้ครู</button></form>':'<p>รอบนี้หยุดรับรายชื่อแล้ว กรุณาแจ้งคุณครู</p>')+'</section>');
    }
    async function studentInit() {
      const info=await rpc('qr_roster_public',{p_code:code});
      if (!info) throw Error('ไม่พบรอบรับรายชื่อ กรุณาขอ QR ใหม่');
      try { studentPayload=pendingSubmission(win.sessionStorage,code); }
      catch (_) { throw Error('ไม่สามารถอ่านรายการส่งที่ค้างอยู่ กรุณาติดต่อครู'); }
      studentForm({...info,open:info.open || !!studentPayload});
      if (studentPayload) lockStudentForm();
    }
    function lockStudentForm() {
      const form=app.querySelector('#qr-student-form');
      if (!form) return;
      form.elements.name.value=studentPayload.p_name;
      form.elements.no.value=String(studentPayload.p_no);
      form.elements.code.value=studentPayload.p_student_code;
      form.querySelectorAll('input').forEach(x=>{x.readOnly=true;});
      form.querySelectorAll('[data-prefix]').forEach(x=>{x.disabled=true;});
      form.querySelector('[type=submit]').textContent='ลองส่งชื่อเดิมอีกครั้ง';
      notice('ยังไม่ยืนยันการส่งครั้งก่อน กรุณาลองส่งรายการเดิมอีกครั้ง');
    }
    async function submitStudent(form) {
      const data=new FormData(form), raw=String(data.get('name')||'');
      const selected=app.querySelector('[data-prefix][aria-pressed=true]')?.dataset.prefix;
      const name=fullName(raw,selected?aliases[selected]:'');
      const no=Number(data.get('no')), sc=String(data.get('code')||'').trim();
      if (splitName(name).name.length<2 || !Number.isInteger(no)||no<1||no>9999) { notice('กรุณากรอกชื่อและเลขที่ให้ถูกต้อง',true); return; }
      // Persist before sending. If storage is unavailable, do not risk a duplicate.
      if (!studentPayload) {
        const payload={p_code:code,p_token:win.crypto.randomUUID(),p_name:name,p_no:no,p_student_code:sc};
        try { studentPayload=pendingSubmission(win.sessionStorage,code,payload); }
        catch (_) { throw Error('ไม่สามารถเก็บรายการส่งชั่วคราวได้ กรุณาเปิดการจัดเก็บของเบราว์เซอร์'); }
        lockStudentForm();
      }
      const result=await rpc('qr_roster_submit',studentPayload);
      if (!result?.submitted) throw Error('ยังยืนยันการส่งไม่ได้ กรุณาลองอีกครั้ง');
      try { pendingSubmission(win.sessionStorage,code,null); } catch (_) {}
      shell('<section class="qrr-card qrr-phone"><h1>ส่งชื่อให้ครูแล้ว</h1><p>รอครูตรวจและเพิ่มเข้าห้อง ไม่ต้องส่งซ้ำ</p></section>');
    }
    app.addEventListener('input',ev=>{
      const row=ev.target.closest('[data-id]');
      if (!row || !ev.target.dataset.field) return;
      const id=row.dataset.id, original=snapshot.entries.find(e=>e.id===id);
      if (!original) return;
      const d={...(drafts.get(id)||original),[ev.target.dataset.field]:ev.target.value}; drafts.set(id,d);
      sameNames.delete(id);
      const label=row.querySelector('[data-issue]');
      const why=issue(d,snapshot.entries.filter(e=>e.id!==id&&!e.imported_student_id).map(e=>drafts.get(e.id)||e),snapshot.roster);
      label.textContent=why||'พร้อมเพิ่ม · ยังไม่บันทึก';
      if (!row.querySelector('[data-action="save-row"]')) label.insertAdjacentHTML('afterend',btn('save-row','บันทึกการแก้ไข')+btn('discard','คืนค่าจากระบบ'));
      const submit=app.querySelector('[data-action="import"]');
      if (submit) submit.textContent='เพิ่มเข้าห้อง '+readyCount()+' คน';
    });
    app.addEventListener('change',ev=>{
      if (ev.target.matches('[data-round]')) {
        const next=ev.target.value;
        if (drafts.size) { ev.target.value=session.code; notice('บันทึกหรือคืนค่าการแก้ไขก่อนเปลี่ยนรอบ',true); return; }
        run(async()=>{
          const snap=await rpc('qr_roster_snapshot',{p_code:next});
          session=snap; snapshot=snap; project=false; sameNames.clear(); teacherRender();
        });
      }
      if (ev.target.matches('[data-samename]')) {
        const id=ev.target.closest('[data-id]').dataset.id;
        if (ev.target.checked) sameNames.add(id); else sameNames.delete(id);
        const submit=app.querySelector('[data-action="import"]');
        if (submit) submit.textContent='เพิ่มเข้าห้อง '+readyCount()+' คน';
      }
    });
    app.addEventListener('focusout',()=>{ if (snapshot) win.setTimeout(()=>refresh(true),100); });
    app.addEventListener('submit',ev=>{
      if (ev.target.id!=='qr-student-form') return;
      ev.preventDefault(); run(()=>submitStudent(ev.target));
    });
    async function run(fn) {
      if (busy) return;
      busy=true;
      const submit=app.querySelector('button[type=submit]'); if (submit) submit.disabled=true;
      try { await fn(); } catch(e) { notice(e.message||'ดำเนินการไม่ได้',true); }
      finally { busy=false; if (submit) submit.disabled=false; }
    }
    app.addEventListener('click',ev=>{
      const prefix=ev.target.closest('[data-prefix]');
      if (prefix) {
        app.querySelectorAll('[data-prefix]').forEach(x=>x.setAttribute('aria-pressed',String(x===prefix && x.getAttribute('aria-pressed')!=='true')));
        return;
      }
      const b=ev.target.closest('[data-action]'); if (!b) return;
      const action=b.dataset.action, id=b.closest('[data-id]')?.dataset.id;
      if (action==='project') { project=!project; teacherRender(); return; }
      if (action==='filter') { filter=!filter; teacherRender(); return; }
      if (action==='discard') { drafts.delete(id); sameNames.delete(id); refresh(true); return; }
      if (action==='closepage') { win.close(); if (!win.closed) win.history.back(); return; }
      run(async()=>{
        if (action==='retry') return init();
        if (action==='open') {
          if (drafts.size) throw Error('บันทึกหรือคืนค่าการแก้ไขก่อนเปิดรอบใหม่');
          return open(true);
        }
        if (action==='stop') { await rpc('qr_roster_close',{p_code:session.code}); snapshot=await rpc('qr_roster_snapshot',{p_code:session.code}); teacherRender(); return; }
        if (action==='copy') { await win.navigator.clipboard.writeText(joinUrl(win.location.href,session.code)); notice('คัดลอกลิงก์แล้ว'); return; }
        if (action==='save-row') { await saveRow(id); teacherRender(); notice('บันทึกการแก้ไขแล้ว'); return; }
        if (action==='import') return importRows();
      });
    });
    async function init() {
      if (!win.supabase || typeof JOIN_SUPABASE_URL==='undefined' || typeof JOIN_SUPABASE_KEY==='undefined') throw Error('ระบบเชื่อมต่อยังไม่พร้อม');
      if (!client) client=win.supabase.createClient(JOIN_SUPABASE_URL,JOIN_SUPABASE_KEY);
      if (code) await studentInit(); else await open();
    }
    win.addEventListener('pagehide',()=>{ stopped=true; if(poll) win.clearInterval(poll); });
    win.addEventListener('beforeunload',ev=>{ if (drafts.size) { ev.preventDefault(); ev.returnValue=''; } });
    init().catch(e=>message(e.message));
  }
  return {prefixes,splitName,fullName,nameKey,cleanRow,issue,joinUrl,pendingSubmission,mount};
});
