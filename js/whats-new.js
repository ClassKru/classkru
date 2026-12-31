(() => {
  'use strict';
  const LAST_SHOWN_PREFIX = 'classkru_whats_new_last_shown:';
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const shownInMemory = new Map();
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

  function shownKey(userId) { return LAST_SHOWN_PREFIX + userId; }
  function wasShownWithinWeek(userId) {
    const key = shownKey(userId);
    let stamp = shownInMemory.get(key);
    try {
      const stored = localStorage.getItem(key);
      if (stored !== null && stored.trim() !== '') {
        const value = Number(stored);
        if (Number.isFinite(value) && value >= 0) stamp = Math.max(stamp ?? 0, value);
      }
    } catch { /* fall back to memory */ }
    if (stamp === undefined) return false;
    const elapsed = Date.now() - stamp;
    // A small clock correction should not immediately show the dialog again.
    return elapsed < WEEK_MS && elapsed >= -WEEK_MS;
  }
  function markShown(userId) {
    const key = shownKey(userId), stamp = Date.now();
    shownInMemory.set(key, stamp);
    try { localStorage.setItem(key, String(stamp)); } catch { /* browser storage unavailable */ }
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
    if (wasShownWithinWeek(userId)) { pendingUser = null; return; }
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
    if (wasShownWithinWeek(id)) { pendingUser = null; stopTimer(); return; }
    const current = generation;
    checking = true;
    const sessionId = await sessionUserId();
    if (current !== generation) return;
    checking = false;
    // Another tab may have displayed the dialog while the session was checked.
    if (wasShownWithinWeek(id)) { pendingUser = null; stopTimer(); return; }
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
          <div class="ck-wn-hero-copy">
            ${festive ? '<span class="ck-wn-badge">HAPPY NEW YEAR 2027</span>' : ''}
            <h2 id="ck-wn-title">${festive ? 'สวัสดีปีใหม่ 2570' : 'คุยกับ ClassKru'}</h2>
            <p id="ck-wn-intro">ช่วงนี้เรากำลังปรับปรุงฟีเจอร์ของ ClassKru</p>
          </div>
          <div class="ck-wn-art" aria-hidden="true"><span class="ck-wn-art-whale"></span><span class="ck-wn-art-robot"></span></div>
        </header>
        <div class="ck-wn-news" hidden></div>
        <form class="ck-wn-form">
          <div class="ck-wn-form-heading"><strong>คุณครูอยากให้เราช่วยเรื่องไหนบ้าง?</strong></div>
          <fieldset class="ck-wn-types"><legend>ประเภทข้อความ</legend>
            <label><input type="radio" name="category" value="feature" checked> เสนอฟีเจอร์</label>
            <label><input type="radio" name="category" value="issue"> แจ้งปัญหา</label>
          </fieldset>
          <label class="ck-wn-message-label" for="ck-wn-message">อยากบอกอะไรเรา</label>
          <textarea id="ck-wn-message" name="message" rows="2" maxlength="4000" aria-describedby="ck-wn-hint" placeholder="พิมพ์ความคิดเห็นสั้น ๆ ได้เลย"></textarea>
          <p id="ck-wn-hint" class="ck-wn-hint" hidden>อย่างน้อย 5 ตัวอักษร</p>
          <p class="ck-wn-status" role="status" aria-live="polite"></p>
          <div class="ck-wn-actions"><button type="button" class="ck-wn-skip">ปิดการแจ้งเตือนสัปดาห์นี้</button><button type="submit" class="ck-wn-submit" disabled>ส่งความคิดเห็น</button></div>
        </form>
      </div>`;
    document.body.append(el);
    if (window.ClassKruNews) {
      const news = window.ClassKruNews;
      news.request().then(({ articles }) => {
        if (dialog !== el) return;
        const slot = el.querySelector('.ck-wn-news');
        for (const article of articles.filter(item => item.popup).slice(0, 3)) {
          const link = document.createElement('a');
          link.href = news.href(article); link.target = '_blank'; link.rel = 'noopener';
          link.textContent = article.title + ' →';
          link.onclick = () => { void news.markRead(article.id); };
          slot.append(link);
        }
        const all = document.createElement('a'); all.href = '/news'; all.target = '_blank'; all.rel = 'noopener';
        all.textContent = 'ดูข่าวสารทั้งหมด →'; slot.append(all); slot.hidden = false;
      }).catch(() => {});
    }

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
      markShown(id);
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
