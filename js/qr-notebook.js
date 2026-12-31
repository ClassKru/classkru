/* QR notebook workspace. Submission receipts live in the existing classroom notes
 * object; scores remain in the existing score ledger. No student-facing writes. */
const QR_NOTEBOOK_KEY = 'qrNotebookSubmissionsV1';
let qrNotebookSession = null;

function qrNotebookEscape(value) {
  return String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
}
function qrNotebookEntries(c) {
  const value = c?.notes?.[QR_NOTEBOOK_KEY];
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
function qrNotebookItem(c, id) {
  return (c?.scores?.items || []).find(item => String(item.id) === String(id));
}
function qrNotebookValue(c, itemId, studentId, mode) {
  if (mode === 'submit') return qrNotebookEntries(c)[itemId]?.[studentId] ?? null;
  const value = c?.scores?.marks?.[itemId]?.[studentId];
  return value === undefined || value === null || value === '' ? null : Number(value);
}
function qrNotebookValidate(c, itemId, studentId, mode, value) {
  if (!c || !c.academicYear || !c.subject || !c.className) return 'ไม่พบข้อมูลห้องเรียนที่สมบูรณ์';
  if (!(c.students || []).some(s => String(s.id) === String(studentId))) return 'นักเรียนไม่ได้อยู่ในห้องนี้แล้ว';
  const item = qrNotebookItem(c, itemId);
  if (!item) return 'ไม่พบงานนี้ในห้องเรียน';
  if (!['score','submit'].includes(mode)) return 'โหมดไม่ถูกต้อง';
  if (mode === 'score' && (value === '' || value == null || !Number.isFinite(Number(value)) ||
      !Number.isFinite(Number(item.max)) || Number(value) < 0 || Number(value) > Number(item.max))) return 'คะแนนอยู่นอกช่วงที่กำหนด';
  return '';
}
function qrNotebookApply(c, itemId, studentId, mode, value) {
  if (mode === 'submit') {
    if (!c.notes || typeof c.notes !== 'object') c.notes = {};
    const entries = c.notes[QR_NOTEBOOK_KEY] ||= {};
    const task = entries[itemId] ||= {};
    if (value == null) delete task[studentId];
    else task[studentId] = value;
    if (!Object.keys(task).length) delete entries[itemId];
  } else {
    const scores = ensureScores(c);
    const marks = scores.marks[itemId] ||= {};
    if (value == null) delete marks[studentId];
    else marks[studentId] = Number(value);
  }
}
function qrNotebookSame(a, b) { return JSON.stringify(a ?? null) === JSON.stringify(b ?? null); }
function qrNotebookClass(id) {
  return (appState.classes || []).find(c => String(c.id) === String(id));
}
async function qrNotebookIdentity() {
  const email = String(localStorage.getItem('classmanager_email') || '').trim().toLowerCase();
  if (!email || !supabaseClient) throw new Error('กรุณาเข้าสู่ระบบและเชื่อมต่ออินเทอร์เน็ต');
  const {data, error} = await supabaseClient.auth.getUser();
  const user = data?.user;
  if (error || !user?.id || String(user.email || '').toLowerCase() !== email ||
      String(localStorage.getItem('classmanager_email') || '').toLowerCase() !== email)
    throw new Error('กรุณาเข้าสู่ระบบบัญชีเดิมอีกครั้ง');
  return {id:user.id, email};
}
function qrNotebookAccountCurrent(identity) {
  return String(localStorage.getItem('classmanager_email') || '').trim().toLowerCase() === identity.email &&
    (typeof relationalTeacherIdValue === 'undefined' || relationalMode !== 'ready' || relationalTeacherIdValue === identity.id);
}
// Compare-and-set against the cloud value. Never replace an entire relational
// classroom or score ledger. The legacy document is merged from its latest copy.
async function qrNotebookPersist(classId, itemId, studentId, mode, expected, value) {
  try {
    const identity = await qrNotebookIdentity();
    if (!qrNotebookAccountCurrent(identity)) throw new Error('บัญชีเปลี่ยนแล้ว กรุณาเปิดใหม่');
    let local = qrNotebookClass(classId);
    let committedEntries = null;
    const validation = qrNotebookValidate(local, itemId, studentId, mode, mode === 'score' && value == null ? 0 : value);
    if (validation) throw new Error(validation);
    if (typeof relationalMode !== 'undefined' && relationalMode === 'ready') {
      if (typeof relationalWriteQueue !== 'undefined') await relationalWriteQueue;
      const scoped = (table, columns) => supabaseClient.from(table).select(columns).eq('teacher_id', identity.id);
      const [{data:room,error:roomError},{data:item,error:itemError},{data:member,error:memberError}] = await Promise.all([
        scoped('classrooms','id,notes,updated_at,deleted_at').eq('id',classId).is('deleted_at',null).maybeSingle(),
        scoped('score_items','id,max_score,deleted_at').eq('classroom_id',classId).eq('id',itemId).is('deleted_at',null).maybeSingle(),
        scoped('classroom_students','student_id,deleted_at').eq('classroom_id',classId).eq('student_id',studentId).is('deleted_at',null).maybeSingle()
      ]);
      if (roomError || itemError || memberError || !room?.updated_at || !item || !member) throw new Error('ห้อง งาน หรือนักเรียนเปลี่ยนแล้ว กรุณาเปิดใหม่');
      if (mode === 'score' && value != null && (Number(value) < 0 || Number(value) > Number(item.max_score))) throw new Error('คะแนนเกินคะแนนเต็มปัจจุบัน');
      if (mode === 'submit') {
        const remote = {notes:room.notes || {}};
        if (!qrNotebookSame(qrNotebookValue(remote,itemId,studentId,mode),expected)) throw new Error('สถานะเปลี่ยนแล้ว กรุณาโหลดใหม่');
        const next = JSON.parse(JSON.stringify(remote));
        qrNotebookApply(next,itemId,studentId,mode,value);
        if (!qrNotebookAccountCurrent(identity)) throw new Error('บัญชีเปลี่ยนแล้ว');
        const {data,error} = await supabaseClient.from('classrooms').update({notes:next.notes})
          .eq('teacher_id',identity.id).eq('id',classId).is('deleted_at',null)
          .eq('updated_at',room.updated_at).select('id');
        if (error || !data?.length) throw new Error('สถานะเปลี่ยนแล้ว หรือบันทึกไม่สำเร็จ กรุณาโหลดใหม่');
        committedEntries = next.notes[QR_NOTEBOOK_KEY] || {};
      } else {
        const query = () => scoped('student_scores','score,deleted_at').eq('classroom_id',classId)
          .eq('score_item_id',itemId).eq('student_id',studentId);
        const {data:old,error:readError} = await query().maybeSingle();
        if (readError) throw new Error('อ่านคะแนนไม่ได้');
        const current = old && !old.deleted_at ? Number(old.score) : null;
        if (!qrNotebookSame(current,expected)) throw new Error('คะแนนเปลี่ยนแล้ว กรุณาโหลดใหม่');
        if (!qrNotebookAccountCurrent(identity)) throw new Error('บัญชีเปลี่ยนแล้ว');
        let result;
        if (!old && value != null) {
          result = await supabaseClient.from('student_scores').insert({teacher_id:identity.id,classroom_id:classId,
            score_item_id:itemId,student_id:studentId,score:Number(value),source:'teacher'}).select('student_id');
        } else if (old) {
          let update = supabaseClient.from('student_scores').update(value == null
            ? {deleted_at:new Date().toISOString()} : {score:Number(value),deleted_at:null,source:'teacher'})
            .eq('teacher_id',identity.id).eq('classroom_id',classId).eq('score_item_id',itemId).eq('student_id',studentId)
            .eq('score',old.score);
          update = old.deleted_at ? update.eq('deleted_at',old.deleted_at) : update.is('deleted_at',null);
          result = await update.select('student_id');
        } else throw new Error('ไม่พบคะแนนที่จะคืนค่า');
        if (result.error || !result.data?.length) throw new Error('คะแนนเปลี่ยนแล้ว หรือบันทึกไม่สำเร็จ กรุณาโหลดใหม่');
      }
    } else if (typeof relationalMode === 'undefined' || relationalMode === 'legacy') {
      if (typeof _cloudWriteQueue !== 'undefined') await _cloudWriteQueue;
      const {data:row,error} = await supabaseClient.from('classmanager_profiles').select('state,updated_at')
        .eq('email',identity.email).single();
      if (error || !row?.state || !row.updated_at) throw new Error('อ่านข้อมูลล่าสุดไม่ได้');
      const next = JSON.parse(JSON.stringify(row.state));
      const room = (next.classes || []).find(c => String(c.id) === String(classId));
      const invalid = qrNotebookValidate(room,itemId,studentId,mode,mode === 'score' && value == null ? 0 : value);
      if (invalid || !qrNotebookSame(qrNotebookValue(room,itemId,studentId,mode),expected)) throw new Error('ข้อมูลเปลี่ยนแล้ว กรุณาโหลดใหม่');
      qrNotebookApply(room,itemId,studentId,mode,value);
      next.lastModified = Date.now();
      if (!qrNotebookAccountCurrent(identity)) throw new Error('บัญชีเปลี่ยนแล้ว');
      const {data,error:writeError} = await supabaseClient.from('classmanager_profiles')
        .update({state:next,updated_at:new Date().toISOString()}).eq('email',identity.email)
        .eq('updated_at',row.updated_at).select('email');
      if (writeError || !data?.length) throw new Error('ข้อมูลเปลี่ยนแล้ว หรือบันทึกไม่สำเร็จ กรุณาโหลดใหม่');
      if (mode === 'submit') committedEntries = room.notes?.[QR_NOTEBOOK_KEY] || {};
    } else throw new Error('ยังตรวจสอบระบบซิงก์ไม่สำเร็จ');
    if (qrNotebookAccountCurrent(identity)) {
      local = qrNotebookClass(classId);
      if (local && qrNotebookSame(qrNotebookValue(local,itemId,studentId,mode),expected)) {
        qrNotebookApply(local,itemId,studentId,mode,value);
        if (committedEntries) (local.notes ||= {})[QR_NOTEBOOK_KEY] = JSON.parse(JSON.stringify(committedEntries));
        // Reflect only this successful write in the relational diff baseline.
        if (typeof relationalBaseline !== 'undefined' && relationalBaseline?.classes) {
          const baseline = relationalBaseline.classes.find(c => String(c.id) === String(classId));
          if (baseline) {
            qrNotebookApply(baseline,itemId,studentId,mode,value);
            if (committedEntries) (baseline.notes ||= {})[QR_NOTEBOOK_KEY] = JSON.parse(JSON.stringify(committedEntries));
          }
        }
        saveStateLocalOnly();
      }
    }
    return {success:true};
  } catch (error) {
    return {success:false,message:error.message || 'บันทึกไม่สำเร็จ'};
  }
}

function qrNotebookResolve(raw, c) {
  const p = parseQrStudentPayload(raw);
  if (!c) return null;
  if (p.classId && String(p.classId) !== String(c.id)) return null;
  const students = c.students || [];
  if (p.classId && p.studentId) return students.find(s => String(s.id) === String(p.studentId)) || null;
  const token = p.studentCode || p.legacyToken || p.studentId;
  if (!token) return null;
  const matches = (appState.classes || []).flatMap(room => (room.students || [])
    .filter(s => String(s.studentCode || '').trim() === token || String(s.id) === token)
    .map(student => ({room,student})));
  const ids = new Set(matches.map(match => String(match.student.id)));
  return ids.size === 1 ? matches.find(match => String(match.room.id) === String(c.id))?.student || null : null;
}
function qrNotebookProgress(c, itemId, mode) {
  const students = c?.students || [];
  return {total:students.length, done:students.filter(s => qrNotebookValue(c,itemId,s.id,mode) != null).length};
}
function qrNotebookActive(session) {
  return qrNotebookSession === session && !session.closed &&
    String(localStorage.getItem('classmanager_email') || '').toLowerCase() === session.email;
}
function qrNotebookStatus(session, message, kind = '') {
  if (!qrNotebookActive(session)) return;
  const el = document.getElementById('qr-notebook-status');
  if (el) { el.textContent = message; el.dataset.kind = kind; }
}
function qrNotebookIcon(kind) {
  const paths = {
    book:'<path d="M4 5h6a3 3 0 0 1 3 3v12a4 4 0 0 0-4-3H4zM20 5h-4a3 3 0 0 0-3 3v12a4 4 0 0 1 4-3h3z"/>',
    qr:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4v4h-7z"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    undo:'<path d="M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12"/>',
    print:'<path d="M6 8V3h12v5M6 17H3V9h18v8h-3M6 14h12v7H6z"/>'
  };
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[kind] || paths.book) + '</svg>';
}
function openQrNotebook(classId) {
  if (qrNotebookSession) closeQrNotebook();
  const classes = qrScoreClasses();
  if (!classes.length) { showToast('กรุณาเพิ่มห้องเรียนก่อน', 'warning'); return; }
  const email = String(localStorage.getItem('classmanager_email') || '').toLowerCase();
  if (!email) { showToast('กรุณาเข้าสู่ระบบก่อน', 'warning'); return; }
  const session = qrNotebookSession = {email, classId:classes.some(c => c.id === classId) ? classId : '', itemId:'',
    mode:'score', scanner:null, cameraGeneration:0, scanning:false, busy:false, studentId:'', last:null, closed:false};
  const overlay = document.createElement('div');
  overlay.id = 'qr-notebook-overlay';
  overlay.className = 'qr-notebook-overlay';
  overlay.innerHTML = `<section class="qr-notebook-dialog" role="dialog" aria-modal="true" aria-labelledby="qr-notebook-title">
    <header class="qr-notebook-head"><span class="qr-notebook-mark">${qrNotebookIcon('book')}</span><div><small>กล่องเครื่องมือครู</small><h2 id="qr-notebook-title">ตรวจสมุดและรับงานด้วย QR</h2></div>
    <button type="button" class="qr-notebook-close" aria-label="ปิด" onclick="closeQrNotebook()">${qrNotebookIcon('close')}</button></header>
    <div class="qr-notebook-body">
      <div class="qr-notebook-setup">
        <label>ห้องเรียน<select id="qn-class"></select></label>
        <label>งานที่จะตรวจ<select id="qn-task"></select></label>
        <fieldset><legend>วิธีบันทึก</legend><div class="qn-modes">
          <button type="button" data-qn-mode="score">ให้คะแนน</button><button type="button" data-qn-mode="submit">รับงานเท่านั้น</button>
        </div></fieldset>
      </div>
      <div class="qr-notebook-work">
        <section class="qn-scan"><div class="qn-scan-head"><strong>${qrNotebookIcon('qr')} สแกนบัตรนักเรียน</strong>
        <button type="button" id="qn-camera-toggle">เปิดกล้อง</button></div>
        <div id="qn-camera-wrap" hidden><div id="qn-camera"></div></div>
        <label>หรือเลือกนักเรียน<select id="qn-student"></select></label>
        <div id="qn-entry"></div></section>
        <section class="qn-roster"><div class="qn-roster-head"><strong>ความคืบหน้า</strong><span id="qn-count"></span></div>
        <progress id="qn-progress" max="1" value="0"></progress><div id="qn-roster-list"></div></section>
      </div>
      <p id="qr-notebook-status" class="qn-status" role="status" aria-live="polite">เลือกห้องและงานเพื่อเริ่มตรวจ</p>
    </div>
    <footer class="qn-footer"><button type="button" id="qn-undo" disabled>${qrNotebookIcon('undo')} คืนค่ารายการล่าสุด</button>
    <button type="button" onclick="openQrNotebookStickers()">${qrNotebookIcon('print')} พิมพ์สติกเกอร์</button></footer>
  </section>`;
  document.body.appendChild(overlay);
  const $ = id => document.getElementById(id);
  $('qn-class').innerHTML = '<option value="">เลือกห้องเรียน</option>' + classes.map(c =>
    `<option value="${qrNotebookEscape(c.id)}">${qrNotebookEscape(c.subject)} · ${qrNotebookEscape(c.className)} · ${qrNotebookEscape(c.academicYear || '—')}</option>`).join('');
  $('qn-class').value = session.classId;
  $('qn-class').onchange = () => {
    qrNotebookStopCamera(session);
    session.classId = $('qn-class').value; session.itemId = ''; session.studentId = ''; session.last = null;
    qrNotebookRender(session);
  };
  $('qn-task').onchange = () => {
    qrNotebookStopCamera(session);
    session.itemId = $('qn-task').value; session.studentId = ''; session.last = null; qrNotebookRender(session);
  };
  overlay.querySelectorAll('[data-qn-mode]').forEach(b => b.onclick = () => {
    if (session.busy) return;
    qrNotebookStopCamera(session);
    session.mode = b.dataset.qnMode; session.studentId = ''; session.last = null; qrNotebookRender(session);
  });
  $('qn-student').onchange = () => {
    session.studentId = $('qn-student').value;
    if (session.studentId && session.mode === 'submit') qrNotebookReceive(session, session.studentId);
    else qrNotebookRenderEntry(session);
  };
  $('qn-camera-toggle').onclick = () => session.scanning ? qrNotebookStopCamera(session) : qrNotebookStartCamera(session);
  $('qn-undo').onclick = () => qrNotebookUndo(session);
  overlay.onclick = e => { if (e.target === overlay) closeQrNotebook(); };
  qrNotebookRender(session);
  overlay.querySelector('.qr-notebook-close').focus();
}
function qrNotebookRender(session) {
  if (!qrNotebookActive(session)) return;
  const $ = id => document.getElementById(id);
  const c = qrNotebookClass(session.classId);
  const tasks = c ? scoreOrderedItems(c) : [];
  if (!tasks.some(t => String(t.id) === String(session.itemId))) session.itemId = '';
  $('qn-task').innerHTML = '<option value="">เลือกงาน</option>' + tasks.map(t =>
    `<option value="${qrNotebookEscape(t.id)}">${qrNotebookEscape(t.name)} · เต็ม ${qrNotebookEscape(t.max)}</option>`).join('');
  $('qn-task').value = session.itemId;
  $('qn-task').disabled = !c || session.busy;
  $('qn-class').disabled = session.busy;
  const ready = Boolean(c && qrNotebookItem(c,session.itemId));
  $('qn-student').disabled = !ready || session.busy;
  $('qn-camera-toggle').disabled = !ready || session.busy;
  document.querySelectorAll('[data-qn-mode]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.qnMode === session.mode)); b.disabled = session.busy;
  });
  $('qn-student').innerHTML = '<option value="">เลือกนักเรียน</option>' + (c?.students || []).map(s =>
    `<option value="${qrNotebookEscape(s.id)}">${qrNotebookEscape(s.no || '—')} · ${qrNotebookEscape(s.name)}</option>`).join('');
  $('qn-student').value = session.studentId || '';
  const p = ready ? qrNotebookProgress(c,session.itemId,session.mode) : {total:0,done:0};
  $('qn-count').textContent = `${p.done}/${p.total} คน`;
  $('qn-progress').max = p.total || 1; $('qn-progress').value = p.done;
  $('qn-roster-list').innerHTML = ready ? (c.students || []).map(s => {
    const v = qrNotebookValue(c,session.itemId,s.id,session.mode);
    return `<div class="qn-roster-row"><span>${qrNotebookEscape(s.no || '—')} · ${qrNotebookEscape(s.name)}</span><b>${v == null ? 'ยังไม่บันทึก' : session.mode === 'submit' ? 'รับแล้ว' : qrNotebookEscape(v)}</b></div>`;
  }).join('') : '<p>เลือกห้องและงานเพื่อดูรายชื่อ</p>';
  $('qn-undo').disabled = !session.last || session.busy;
  qrNotebookRenderEntry(session);
}
function qrNotebookRenderEntry(session) {
  if (!qrNotebookActive(session)) return;
  const el = document.getElementById('qn-entry');
  const c = qrNotebookClass(session.classId), item = qrNotebookItem(c,session.itemId);
  const s = c?.students?.find(x => String(x.id) === String(session.studentId));
  if (!s || !item || session.mode !== 'score') { el.innerHTML = ''; return; }
  const old = qrNotebookValue(c,item.id,s.id,'score'), max = Number(item.max);
  const values = Number.isInteger(max) && max <= 20 ? Array.from({length:max+1},(_,i)=>i) : [...new Set([0,Math.round(max/2*100)/100,max])];
  el.innerHTML = `<div class="qn-selected"><strong>${qrNotebookEscape(s.name)}</strong><span>คะแนนเดิม ${old == null ? 'ยังไม่มี' : qrNotebookEscape(old)}</span></div>
    <div class="qn-score-taps">${values.map(v => `<button type="button" data-qn-score="${v}">${v}</button>`).join('')}</div>
    <form class="qn-custom"><label>คะแนนอื่น (เต็ม ${qrNotebookEscape(max)})<input type="number" min="0" max="${qrNotebookEscape(max)}" step="any" required></label><button>บันทึก</button></form>`;
  el.querySelectorAll('[data-qn-score]').forEach(b => b.onclick = () => qrNotebookRecord(session,s.id,Number(b.dataset.qnScore)));
  el.querySelector('form').onsubmit = e => { e.preventDefault(); qrNotebookRecord(session,s.id,Number(e.target.querySelector('input').value)); };
}
async function qrNotebookReceive(session, studentId) {
  if (!qrNotebookActive(session) || session.busy || !session.itemId) return;
  const c = qrNotebookClass(session.classId);
  const s = c?.students?.find(x => String(x.id) === String(studentId));
  if (!s) { qrNotebookStatus(session,'ไม่พบนักเรียนในห้องที่เลือก','error'); return; }
  session.studentId = s.id;
  if (session.mode === 'submit') {
    const previous = qrNotebookValue(c,session.itemId,s.id,'submit');
    if (previous != null) {
      session.studentId = ''; qrNotebookRender(session);
      qrNotebookStatus(session,'รับงานคนนี้แล้ว ไม่บันทึกซ้ำ','warning'); return;
    }
    await qrNotebookRecord(session,s.id,new Date().toISOString());
  } else { qrNotebookRender(session); qrNotebookStatus(session,'เลือกคะแนนเพื่อบันทึก'); }
}
async function qrNotebookRecord(session, studentId, value) {
  if (!qrNotebookActive(session) || session.busy) return;
  const c = qrNotebookClass(session.classId);
  const invalid = qrNotebookValidate(c,session.itemId,studentId,session.mode,value);
  if (invalid) { qrNotebookStatus(session,invalid,'error'); return; }
  const expected = qrNotebookValue(c,session.itemId,studentId,session.mode);
  if (qrNotebookSame(expected,value)) { qrNotebookStatus(session,'บันทึกค่านี้แล้ว','warning'); return; }
  if (expected != null && !window.confirm('มีคะแนนเดิมอยู่ ต้องการเขียนทับหรือไม่?')) return;
  const {classId,itemId,mode} = session;
  session.busy = true; qrNotebookRender(session);
  const result = await qrNotebookPersist(classId,itemId,studentId,mode,expected,value);
  if (!qrNotebookActive(session)) return;
  session.busy = false;
  if (!result.success) {
    if (mode === 'submit') session.studentId = '';
    qrNotebookRender(session); qrNotebookStatus(session,result.message,'error'); return;
  }
  session.last = {classId,itemId,studentId,mode,before:expected,after:value};
  session.studentId = '';
  qrNotebookRender(session);
  qrNotebookStatus(session,mode === 'submit' ? 'รับงานแล้ว พร้อมคนถัดไป' : 'บันทึกคะแนนแล้ว พร้อมคนถัดไป','success');
}
async function qrNotebookUndo(session) {
  if (!qrNotebookActive(session) || session.busy || !session.last) return;
  const last = session.last;
  session.busy = true; qrNotebookRender(session);
  const result = await qrNotebookPersist(last.classId,last.itemId,last.studentId,last.mode,last.after,last.before);
  if (!qrNotebookActive(session)) return;
  session.busy = false;
  if (result.success) session.last = null;
  qrNotebookRender(session);
  qrNotebookStatus(session,result.success ? 'คืนค่ารายการล่าสุดแล้ว' : result.message,result.success ? 'success' : 'error');
}
async function qrNotebookStartCamera(session) {
  if (!qrNotebookActive(session) || !session.itemId || session.scanning) return;
  const generation = ++session.cameraGeneration;
  const wrap = document.getElementById('qn-camera-wrap');
  wrap.hidden = false;
  qrNotebookStatus(session,'กำลังเปิดกล้อง');
  try {
    await ensureQrScoreLibrary();
    if (!qrNotebookActive(session) || generation !== session.cameraGeneration) return;
    const scanner = new window.Html5Qrcode('qn-camera',{verbose:false});
    session.scanner = scanner;
    let last = '', lastAt = 0;
    await scanner.start({facingMode:'environment'},{fps:10,qrbox:(w,h)=>({width:Math.floor(Math.min(w,h)*.65),height:Math.floor(Math.min(w,h)*.65)})},raw => {
      if (!qrNotebookActive(session) || generation !== session.cameraGeneration || session.busy || session.studentId) return;
      const now = Date.now();
      if (raw === last && now-lastAt < 3000) return;
      last = raw; lastAt = now;
      const student = qrNotebookResolve(raw,qrNotebookClass(session.classId));
      if (!student) { qrNotebookStatus(session,'ไม่พบนักเรียนในห้องนี้ หรือรหัสซ้ำ','error'); return; }
      qrNotebookReceive(session,student.id);
    },() => {});
    if (!qrNotebookActive(session) || generation !== session.cameraGeneration) {
      try { await scanner.stop(); scanner.clear(); } catch (_) {}
      return;
    }
    session.scanning = true;
    document.getElementById('qn-camera-toggle').textContent = 'ปิดกล้อง';
    qrNotebookStatus(session,'พร้อมสแกน');
  } catch (_) {
    if (qrNotebookActive(session) && generation === session.cameraGeneration) {
      qrNotebookStopCamera(session);
      qrNotebookStatus(session,'เปิดกล้องไม่ได้ กรุณาอนุญาตกล้องหรือเลือกนักเรียน','error');
    }
  }
}
function qrNotebookStopCamera(session) {
  ++session.cameraGeneration;
  const scanner = session.scanner;
  session.scanner = null; session.scanning = false;
  if (scanner) Promise.resolve().then(async () => {
    try { if (scanner.isScanning) await scanner.stop(); } catch (_) {}
    try { scanner.clear(); } catch (_) {}
  });
  const wrap = document.getElementById('qn-camera-wrap');
  if (wrap) wrap.hidden = true;
  const toggle = document.getElementById('qn-camera-toggle');
  if (toggle) toggle.textContent = 'เปิดกล้อง';
}
function openQrNotebookStickers() {
  openQrStickerSheet(qrNotebookSession?.classId);
}
function openQrStickerSheet(id) {
  const room = qrNotebookClass(id);
  if (!room) { showToast('กรุณาเลือกห้องเรียนก่อน','warning'); return; }
  if (!room.students?.length) { showToast('ห้องนี้ยังไม่มีนักเรียน','warning'); return; }
  const tab = window.open(`student-qr-cards.html?classId=${encodeURIComponent(id)}&mode=stickers`,'_blank');
  if (tab) tab.opener = null;
  else showToast('กรุณาอนุญาตหน้าต่างใหม่','warning');
}
function closeQrNotebook() {
  const session = qrNotebookSession;
  if (!session) return;
  if (session.busy) { qrNotebookStatus(session,'กำลังบันทึก กรุณารอสักครู่','warning'); return; }
  session.closed = true;
  qrNotebookStopCamera(session);
  document.getElementById('qr-notebook-overlay')?.remove();
  qrNotebookSession = null;
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && qrNotebookSession) closeQrNotebook();
});
