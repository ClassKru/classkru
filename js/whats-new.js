(() => {
  'use strict';
  const VERSION = '2026-12-31';
  const SEEN_PREFIX = 'classkru_whats_new_seen:';
  const seenInMemory = new Set();
  let pendingUser = null;
  let generation = 0;
  let timer = null;
  let checking = false;
  let authClient = null;
  let dialog = null;
  let owner = null;
  let trigger = null;
  let sending = false;
  // Only explicitly submitted messages are retained in memory, for retry
  // deduplication. Nothing from the editor is written to browser storage.
  const attempts = [];

  function isClassKruNewYearPeriod(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(date);
    const value = type => parts.find(part => part.type === type).value;
    const day = `${value('year')}-${value('month')}-${value('day')}`;
    return day >= '2026-12-31' && day <= '2027-01-07';
  }

  function seenKey(userId) { return `${SEEN_PREFIX}${VERSION}:${userId}`; }
  function wasSeen(userId) {
    const key = seenKey(userId);
    try { return seenInMemory.has(key) || localStorage.getItem(key) === '1'; }
    catch { return seenInMemory.has(key); }
  }
  function markSeen(userId) {
    const key = seenKey(userId);
    seenInMemory.add(key);
    try { localStorage.setItem(key, '1'); } catch { /* browser storage unavailable */ }
  }
  function stopTimer() {
    if (timer !== null) clearInterval(timer);
    timer = null;
  }
  function resetClassKruWhatsNew() {
    generation++;
    pendingUser = null;
    checking = false;
    stopTimer();
    attempts.length = 0;
    trigger = null;
    if (dialog) closeDialog(true);
  }
  function watchAuth() {
    const client = typeof supabaseClient !== 'undefined' ? supabaseClient : null;
    if (!client || authClient === client) return;
    authClient = client;
    client.auth.onAuthStateChange((event, session) => {
      const id = session?.user?.id;
      if (event === 'SIGNED_OUT' || (id && ((pendingUser && pendingUser !== id) || (owner && owner !== id)))) {
        resetClassKruWhatsNew();
      }
    });
  }
  async function queueClassKruWhatsNew(userId) {
    if (!userId) return;
    watchAuth();
    const before = generation;
    if (await sessionUserId() !== userId || before !== generation) return;
    generation++;
    stopTimer();
    pendingUser = userId;
    checking = false;
    if (wasSeen(userId)) { pendingUser = null; return; }
    timer = setInterval(tryAutomatic, 900);
    setTimeout(tryAutomatic, 200);
  }
  function visible(element) {
    return Boolean(element && element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden');
  }
  function canOpen(automatic) {
    const main = document.getElementById('main-app');
    if (!visible(main) || document.getElementById('login-overlay')?.classList.contains('show')) return false;
    if (automatic && (typeof appState === 'undefined' || appState.activeWebScreen !== 'dashboard')) return false;
    if (typeof Tour !== 'undefined' && Tour.active) return false;
    if (document.getElementById('tour-root')) return false;
    const overlays = document.querySelectorAll('.modal-overlay.show, #swipe-overlay.show, dialog[open], .issue-report-modal:not([hidden]), .ck-ai-memory-dialog:not([hidden]), .ck-ai-model-dialog:not([hidden])');
    if (Array.from(overlays).some(visible)) return false;
    const focused = document.activeElement;
    return !(automatic && visible(focused) && focused.matches('input, textarea, select, [contenteditable="true"]'));
  }
  async function sessionUserId() {
    if (typeof supabaseClient === 'undefined' || !supabaseClient) return null;
    try {
      const { data, error } = await supabaseClient.auth.getSession();
      return error ? null : data?.session?.user?.id || null;
    } catch { return null; }
  }
  async function tryAutomatic() {
    const id = pendingUser;
    if (!id || checking || dialog || !canOpen(true)) return;
    if (wasSeen(id)) { pendingUser = null; stopTimer(); return; }
    const current = generation;
    checking = true;
    const sessionId = await sessionUserId();
    if (current !== generation) return;
    checking = false;
    // Another tab may have displayed this version while the session was checked.
    if (wasSeen(id)) { pendingUser = null; stopTimer(); return; }
    if (sessionId !== id || pendingUser !== id || !canOpen(true)) return;
    if (renderDialog(id)) { pendingUser = null; stopTimer(); }
  }
  async function openClassKruWhatsNew() {
    watchAuth();
    if (dialog || !canOpen(false)) return;
    const current = generation;
    const id = await sessionUserId();
    if (!id || current !== generation || dialog || !canOpen(false)) return;
    renderDialog(id);
  }
  function createReportId() {
    if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
    if (!globalThis.crypto?.getRandomValues) return null;
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  }
  function feedbackAttempt(id, category, text) {
    const previous = attempts.find(item => item.owner === id && item.category === category && item.text === text);
    if (previous) return previous;
    if (attempts.length >= 32) {
      const index = attempts.findIndex(item => item.inFlight === 0);
      if (index < 0) return null;
      attempts.splice(index, 1);
    }
    const reportId = createReportId();
    if (!reportId) return null;
    const attempt = { owner: id, category, text, reportId, inFlight: 0, confirmed: false };
    attempts.push(attempt);
    return attempt;
  }
  function renderDialog(id) {
    const festive = isClassKruNewYearPeriod();
    const el = document.createElement('dialog');
    el.className = 'ck-whats-new';
    el.setAttribute('aria-labelledby', 'ck-wn-title');
    el.setAttribute('aria-describedby', 'ck-wn-intro');
    el.innerHTML = `
      <div class="ck-wn-content">
        <header class="ck-wn-hero ${festive ? 'is-festive' : ''}">
          <button type="button" class="ck-wn-close" aria-label="ปิดข่าวอัปเดต">×</button>
          ${festive ? '<svg class="ck-wn-confetti" viewBox="240 0 160 150" preserveAspectRatio="xMaxYMin meet" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M320 18v15m0 30v15m-30-30h15m30 0h15m-51-21 11 11m20 20 11 11m0-42-11 11m-20 20-11 11M366 93v10m0 16v10m-18-18h10m16 0h10m-31-13 7 7m12 12 7 7m0-26-7 7m-12 12-7 7"/><path d="m255 20 3 7 7 3-7 3-3 7-3-7-7-3 7-3zM282 93l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></g><g fill="currentColor"><circle cx="300" cy="13" r="2"/><circle cx="379" cy="40" r="2"/><path d="m268 54 5 3-2 4-5-3zM343 87l4-4 3 3-4 4z"/></g></svg>' : ''}
          <div class="ck-wn-hero-copy">
            <span class="ck-wn-badge">${festive ? '✦ &nbsp; HAPPY NEW YEAR 2027' : '✦ &nbsp; CLASSKRU UPDATE'}</span>
            <h2 id="ck-wn-title">${festive ? 'สวัสดีปีใหม่ 2570' : 'ข่าวอัปเดต ClassKru'}</h2>
            <p id="ck-wn-intro">${festive ? 'ขอให้คุณครูมีความสุข สุขภาพแข็งแรง และมีพลังดี ๆ ตลอดปีใหม่' : 'อัปเดตเครื่องมือที่ช่วยให้คุณครูทำงานได้สะดวกขึ้น'}</p>
          </div>
          <img class="ck-wn-mascot" src="assets/classkru-mascot-support.png" alt="">
        </header>
        <section class="ck-wn-news" aria-label="สิ่งใหม่ใน ClassKru">
          <div class="ck-wn-news-item">
            <span class="ck-wn-news-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zm4 4h3v3h-3zm2-5h2v3"/></svg></span>
            <div><strong>พิมพ์ QR นักเรียนได้ครบทุกคน</strong><p>รองรับคนที่ไม่มีรหัสหรือมีรหัสซ้ำ และยังใช้บัตรเดิมได้</p></div>
          </div>
          <div class="ck-wn-news-item">
            <span class="ck-wn-news-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m12 2 2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4zM19 16l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/></svg></span>
            <div><strong>AI ช่วยวิเคราะห์รายบุคคล</strong><p>ดูคะแนน การเข้าเรียน และงานที่ควรติดตามจากข้อมูลในห้อง</p></div>
          </div>
        </section>
        <form class="ck-wn-form">
          <div class="ck-wn-form-heading"><label for="ck-wn-message">อยากบอกอะไรเรา…</label><span>ไม่บังคับ</span></div>
          <fieldset class="ck-wn-types"><legend>ประเภทข้อความ</legend>
            <label><input type="radio" name="category" value="feature" checked> เสนอฟีเจอร์</label>
            <label><input type="radio" name="category" value="issue"> แจ้งปัญหา</label>
          </fieldset>
          <textarea id="ck-wn-message" name="message" rows="2" maxlength="4000" aria-describedby="ck-wn-hint" placeholder="พิมพ์ความคิดเห็นสั้น ๆ ได้เลย"></textarea>
          <p id="ck-wn-hint" class="ck-wn-hint" hidden>อย่างน้อย 5 ตัวอักษร</p>
          <p class="ck-wn-status" role="status" aria-live="polite"></p>
          <div class="ck-wn-actions"><button type="button" class="ck-wn-skip">ข้ามไว้ก่อน</button><button type="submit" class="ck-wn-submit" disabled>ส่งความคิดเห็น</button></div>
        </form>
      </div>`;
    document.body.append(el);
    dialog = el;
    owner = id;
    trigger = document.activeElement;
    const form = el.querySelector('form');
    const message = form.elements.message;
    const submit = form.querySelector('[type="submit"]');
    const status = form.querySelector('.ck-wn-status');
    const hint = form.querySelector('#ck-wn-hint');
    const update = () => {
      const length = Array.from(message.value.trim()).length;
      hint.hidden = length === 0 || length >= 5;
      submit.disabled = sending || length < 5 || length > 4000;
    };
    message.addEventListener('input', () => { status.textContent = ''; update(); });
    el.querySelector('.ck-wn-close').addEventListener('click', () => closeDialog());
    el.querySelector('.ck-wn-skip').addEventListener('click', () => closeDialog());
    el.addEventListener('cancel', event => { event.preventDefault(); closeDialog(); });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (sending || submit.disabled || dialog !== el) return;
      const category = new FormData(form).get('category');
      const text = message.value.trim();
      const current = generation;
      const attempt = feedbackAttempt(id, category, text);
      if (!attempt) { status.textContent = 'ยังส่งไม่ได้ กรุณาลองใหม่ภายหลัง'; return; }
      sending = true;
      update();
      setBusy(el, true);
      status.textContent = 'กำลังส่งความคิดเห็น… ปิดหน้าต่างได้ระหว่างรอ';
      attempt.inFlight++;
      try {
        if (!attempt.confirmed) {
          await sendClassKruFeedback({ category, message: text, expectedUserId: id, reportId: attempt.reportId,
            pageUrl: location.origin + location.pathname });
          attempt.confirmed = true;
        }
        if (dialog !== el || current !== generation) return;
        sending = false;
        closeDialog();
        if (typeof showToast === 'function') showToast('ส่งความคิดเห็นแล้ว ขอบคุณคุณครูค่ะ', 'success', 2500);
      } catch (error) {
        if (dialog !== el || current !== generation) return;
        if (attempt.confirmed) {
          closeDialog();
          if (typeof showToast === 'function') showToast('ส่งความคิดเห็นแล้ว ขอบคุณคุณครูค่ะ', 'success', 2500);
          return;
        }
        status.textContent = error.message === 'feedback_auth_required'
          ? 'กรุณาเข้าสู่ระบบบัญชีเดิมอีกครั้งก่อนส่ง'
          : 'ส่งไม่สำเร็จ กรุณาลองอีกครั้ง';
      } finally {
        attempt.inFlight--;
        if (dialog === el) {
          sending = false;
          setBusy(el, false);
          update();
        }
      }
    });
    try {
      el.showModal();
      markSeen(id);
      el.querySelector('.ck-wn-close').focus({ preventScroll: true });
      return true;
    } catch {
      closeDialog(true);
      return false;
    }
  }
  function setBusy(el, busy) {
    el.querySelectorAll('textarea, input').forEach(control => { control.disabled = busy; });
  }
  function closeDialog(force = false) {
    if (!dialog) return;
    const el = dialog;
    const previous = trigger;
    dialog = null;
    owner = null;
    trigger = null;
    sending = false;
    if (el.open) el.close();
    el.remove();
    if (!force && previous?.isConnected && visible(previous)) previous.focus({ preventScroll: true });
  }
  Object.assign(window, { isClassKruNewYearPeriod, queueClassKruWhatsNew, openClassKruWhatsNew, resetClassKruWhatsNew });
})();
