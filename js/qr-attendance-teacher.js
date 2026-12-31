// This page only talks to the authenticated, same-origin teacher window.
(() => {
  const el = id => document.getElementById('qat-' + id);
  let session = null, link = '', timer = null, busy = false, closed = false, generation = 0;
  const notice = text => { el('notice').textContent = text; };
  const status = (text, state) => { el('status').textContent = text; el('status').dataset.state = state; };
  function bridge() {
    if (!window.opener || window.opener.closed || !window.opener.ClassKruQrTeacher) throw new Error('กรุณาเปิดจากหน้าครูใน ClassKru อีกครั้ง');
    return window.opener.ClassKruQrTeacher;
  }
  function stop() { if (timer) clearInterval(timer); timer = null; }
  function unavailable(message) {
    stop(); status('หยุดอัปเดต', 'warning'); notice(message);
    el('code').replaceChildren(); el('copy').disabled = true; el('retry').hidden = false;
    el('list').replaceChildren(); el('present').textContent = '–'; el('roster').textContent = '–';
  }
  function render(result) {
    const marks = result.marks || [];
    el('present').textContent = marks.length;
    el('roster').textContent = result.rosterCount;
    el('list').replaceChildren(...marks.map(mark => {
      const li = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = mark.student_name || mark.studentName || 'นักเรียน';
      const time = document.createElement('span');
      time.textContent = mark.updated_at ? new Date(mark.updated_at).toLocaleTimeString('th-TH', {hour:'2-digit',minute:'2-digit'}) : 'เช็คแล้ว';
      li.append(name, time); return li;
    }));
    el('empty').hidden = marks.length > 0;
  }
  async function poll() {
    if (busy || closed || !session) return;
    busy = true;
    const current = generation;
    try {
      const result = await bridge().snapshot(session);
      if (current !== generation || closed) return;
      render(result); status('เปิดรับอยู่', 'live'); notice('');
    } catch (_) {
      if (current === generation && !closed) unavailable('ดูผลล่าสุดไม่ได้ ตรวจสอบหน้าครู ห้องเรียน และการเชื่อมต่อ');
    } finally { busy = false; }
  }
  async function start() {
    stop(); const current = ++generation;
    el('retry').hidden = true; status('กำลังเตรียม', ''); notice('');
    try {
      const data = await bridge().open(window);
      if (current !== generation || closed) return;
      session = data.session; link = data.link;
      el('context').textContent = [data.subject, data.room, data.date].filter(Boolean).join(' · ');
      el('code').replaceChildren();
      new QRCode(el('code'), { text: link, width: 320, height: 320, correctLevel: QRCode.CorrectLevel.M });
      el('copy').disabled = false; el('close').disabled = false;
      status('เปิดรับอยู่', 'live');
      await poll();
      if (current === generation && !closed && el('retry').hidden) timer = setInterval(poll, 2500);
    } catch (_) {
      if (current === generation && !closed) unavailable('เปิด QR ไม่สำเร็จ กรุณาตรวจสอบหน้าครูและลองอีกครั้ง');
    }
  }
  el('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(link); notice('คัดลอกลิงก์แล้ว'); }
    catch (_) { notice('คัดลอกไม่ได้ กรุณาตรวจสอบสิทธิ์คลิปบอร์ด'); }
  });
  el('close').addEventListener('click', async () => {
    if (!session) return;
    el('close').disabled = true;
    try {
      if (!await bridge().close(session)) throw new Error();
      closed = true; generation++; stop(); session = null; link = '';
      el('code').replaceChildren(); el('copy').disabled = true;
      status('ปิด QR แล้ว', ''); notice('ปิดรับเช็คชื่อแล้ว');
    } catch (_) { notice('ปิด QR ไม่สำเร็จ กรุณาลองอีกครั้ง'); el('close').disabled = false; }
  });
  el('retry').addEventListener('click', start);
  window.addEventListener('pagehide', () => { closed = true; generation++; stop(); });
  void start();
})();
