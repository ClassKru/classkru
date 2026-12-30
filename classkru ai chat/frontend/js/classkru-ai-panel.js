(function () {
  'use strict';

  const panel = document.getElementById('ck-ai-panel');
  if (!panel) return;
  const historyElement = document.getElementById('ck-ai-history');
  const input = document.getElementById('ck-ai-input');
  const form = document.getElementById('ck-ai-form');
  const sendButton = document.getElementById('ck-ai-send');
  const statusElement = document.getElementById('ck-ai-status');
  const starters = document.getElementById('ck-ai-starters');
  const minimize = document.getElementById('ck-ai-minimize');
  const expand = document.getElementById('ck-ai-expand');
  const newChat = document.getElementById('ck-ai-new-chat');
  const clearChat = document.getElementById('ck-ai-clear-chat');
  const clearDialog = document.getElementById('ck-ai-clear-dialog');
  const clearCancel = document.getElementById('ck-ai-clear-cancel');
  const clearConfirm = document.getElementById('ck-ai-clear-confirm');
  const memoryOpen = document.getElementById('ck-ai-memory-open');
  const memoryDialog = document.getElementById('ck-ai-memory-dialog');
  const memoryClose = document.getElementById('ck-ai-memory-close');
  const memoryPreferencesInput = document.getElementById('ck-ai-memory-preferences');
  const memorySave = document.getElementById('ck-ai-memory-save');
  const memoryClearRecent = document.getElementById('ck-ai-memory-clear-recent');
  const memoryDelete = document.getElementById('ck-ai-memory-delete');
  const memoryRecent = document.getElementById('ck-ai-memory-recent');
  const memoryEmpty = document.getElementById('ck-ai-memory-empty');
  const memoryStatus = document.getElementById('ck-ai-memory-status');
  const launcher = document.getElementById('classkru-ai-launcher');

  // Only the attendance overlay needs a separate stacking layer. Restore the
  // original nodes when it closes so screen CSS and logout still apply.
  const mainApp = document.getElementById('main-app');
  const swipeOverlay = document.getElementById('swipe-overlay');
  const layerEntries = [];
  if (mainApp && swipeOverlay && document.body && typeof MutationObserver !== 'undefined') {
    for (const surface of [document.getElementById('classkru-ai-dock'), panel, clearDialog, memoryDialog]) {
      if (!surface?.parentNode) continue;
      const anchor = document.createComment('ClassKru AI surface');
      surface.parentNode.insertBefore(anchor, surface);
      layerEntries.push({ surface, anchor });
    }
    const syncSurfaceLayer = () => {
      const useOverlayLayer = swipeOverlay.classList.contains('show') && !mainApp.hidden && mainApp.style.display !== 'none';
      for (const { surface, anchor } of layerEntries) {
        if (useOverlayLayer && surface.parentNode !== document.body) document.body.appendChild(surface);
        else if (!useOverlayLayer && anchor.parentNode && surface.parentNode !== anchor.parentNode)
          anchor.parentNode.insertBefore(surface, anchor.nextSibling);
      }
    };
    const observer = new MutationObserver(syncSurfaceLayer);
    observer.observe(swipeOverlay, { attributes: true, attributeFilter: ['class'] });
    observer.observe(mainApp, { attributes: true, attributeFilter: ['style', 'hidden'] });
    syncSurfaceLayer();
  }

  const icons = {
    spark: '<path d="m12 3 1.8 6.2L20 11l-6.2 1.8L12 19l-1.8-6.2L4 11l6.2-1.8z"/><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
    new: '<path d="M12 5v14M5 12h14"/>',
    memory: '<path d="M5 6h14v12H5zM8 9h8M8 12h6M8 15h4"/>',
    expand: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
    minimize: '<path d="M5 15h14"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    calendar: '<path d="M4 7h16v13H4zM8 3v5m8-5v5M4 11h16"/>',
    students: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/>',
    scores: '<path d="M5 20V10m7 10V4m7 16v-7"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3h.01"/>'
  };
  function iconMarkup(name) {
    return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (icons[name] || icons.spark) + '</svg>';
  }
  const starterSets = {
    dashboard: [['help', 'ClassKru ทำอะไรได้บ้าง?'], ['calendar', 'พาไปหน้าตารางสอน'], ['students', 'เพิ่มนักเรียนยังไง?'], ['scores', 'พาไปหน้ารายงาน']],
    classrooms: [['help', 'ClassKru ทำอะไรได้บ้าง?'], ['calendar', 'พาไปหน้าเช็กชื่อ'], ['students', 'อยากสร้างรายวิชา'], ['students', 'เพิ่มนักเรียนยังไง?']],
    students: [['students', 'เพิ่มนักเรียนยังไง?'], ['scores', 'ห้องนี้มีกี่คน'], ['calendar', 'พาไปหน้าเช็กชื่อ']],
    checkin: [['calendar', 'วันนี้ห้องนี้ขาดกี่คน'], ['students', 'ห้องนี้มีกี่คน'], ['scores', 'พาไปหน้าคะแนน']],
    scores: [['scores', 'ห้องนี้ได้เกรด 4 กี่คน'], ['students', 'ห้องนี้มีกี่คน'], ['calendar', 'พาไปหน้าเช็กชื่อ']],
    reports: [['scores', 'สรุปคะแนนห้องนี้'], ['students', 'ห้องนี้มีกี่คน'], ['help', 'ClassKru ทำอะไรได้บ้าง?']]
  };
  let starterScreen = null;
  function refreshStarters() {
    if (!starters) return;
    const screen = ClassKruAiActions.context?.().screen || 'dashboard';
    if (screen === starterScreen) return;
    starterScreen = screen;
    const intro = document.createElement('div');
    intro.className = 'ck-ai-welcome';
    const mark = document.createElement('span');
    mark.className = 'ck-ai-welcome-mark';
    mark.innerHTML = iconMarkup('spark');
    const title = document.createElement('strong');
    title.textContent = 'วันนี้ให้ช่วยอะไรดีคะ';
    const description = document.createElement('small');
    description.textContent = 'ถามข้อมูลหรือให้ช่วยเปิดหน้าที่ต้องการใน ClassKru';
    intro.append(mark, title, description);
    const suggestions = document.createElement('div');
    suggestions.className = 'ck-ai-suggestions';
    const contextual = starterSets[screen] || starterSets.dashboard;
    const prompts = [['students', 'ดูข้อมูลห้องเรียน', 'overview'], ['calendar', 'เช็คชื่อ', 'attendance'], ...(screen === 'classrooms' ? contextual : contextual.slice(0, 2))];
    if (['scores', 'reports'].includes(screen)) prompts.push(['scores', 'วิเคราะห์คะแนน', 'analytics']);
    if (['scores', 'reports', 'students', 'checkin', 'attendance'].includes(screen))
      prompts.push(['students', 'ติดตามนักเรียน', 'student_analytics']);
    if (screen === 'checkin' || screen === 'attendance') prompts.push(['calendar', 'สรุปการเข้าเรียนย้อนหลัง', 'analytics']);
    for (const [icon, prompt, guide] of prompts) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('data-prompt', prompt);
      if (guide) button.setAttribute('data-guide', guide);
      const symbol = document.createElement('span');
      symbol.innerHTML = iconMarkup(icon);
      const label = document.createElement('span');
      label.textContent = prompt;
      button.append(symbol, label);
      suggestions.appendChild(button);
    }
    starters.replaceChildren(intro, suggestions);
  }
  function decorateControls() {
    const heading = panel.querySelector?.('.ck-ai-panel-head > div:first-child');
    if (heading) {
      const mark = document.createElement('span');
      mark.className = 'ck-ai-head-mark';
      mark.innerHTML = iconMarkup('spark');
      heading.prepend(mark);
    }
    icons.trash = '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 10v7m4-7v7"/>';
    for (const [id, icon] of [['ck-ai-new-chat','new'], ['ck-ai-clear-chat','trash'], ['ck-ai-memory-open','memory'], ['ck-ai-expand','expand'], ['ck-ai-minimize','minimize'], ['ck-ai-close','close']]) {
      const button = document.getElementById(id);
      if (button) button.innerHTML = iconMarkup(icon);
    }
  }

  const OWNER_KEY = 'classkru_state_owner_v1';
  const MEMORY_PREFIX = 'classkru_ai_memory_v1:';
  const MEMORY_TTL = 7 * 24 * 60 * 60 * 1000;
  const MAX_UI_MESSAGES = 16;
  const MAX_UI_CHARS = 6000;
  const MAX_MEMORY_MESSAGES = 12;
  const MAX_MEMORY_CHARS = 4200;
  const MAX_MEMORY_MESSAGE_CHARS = 600;
  const MAX_PREFERENCES = 3;
  const MAX_PREFERENCE_CHARS = 80;
  const DEFAULT_TURN_TIMEOUT_MS = 45000;
  const MAX_TEST_TURN_TIMEOUT_MS = 60000;

  let history = [];
  let identityUserId = null;
  let observedStorageOwner = null;
  let identityEpoch = 0;
  let memory = emptyMemory();
  let memoryStorageAvailable = true;
  let busy = false;
  let activeTurn = null;
  let nextTurnId = 0;
  let composerRevision = 0;
  let activeBriefVersion = null;
  let conversationId = null;
  let continuationToken = null;
  let conversationEpoch = 0;
  let conversationResetGeneration = 0;
  let conversationTokenTotal = 0;
  let providerDiagnostic = null;
  let memoryLoadWarning = '';
  let lastReadIntent = null;
  let transientRoomContext = null;
  let pendingToolTurn = null;
  let guidedMenu = null;
  let guidedSequence = 0;

  function emptyMemory() { return { recent: [], preferences: [] }; }

  function renderTokenTotal() {
    const tokenTotalElement = document.getElementById('ck-ai-token-total');
    if (!tokenTotalElement) return;
    const isDeveloper = Boolean(window.classKruAiDeveloper);
    tokenTotalElement.hidden = !isDeveloper;
    if (!isDeveloper) return;
    const formattedTotal = conversationTokenTotal.toLocaleString('en-US');
    const providerLabel = providerDiagnostic ? `${providerDiagnostic.provider} · ${providerDiagnostic.modelId}` : 'รอข้อมูลจาก API';
    tokenTotalElement.textContent = `${providerLabel} · ${formattedTotal} tokens`;
    tokenTotalElement.title = `provider/model จากคำตอบ API ล่าสุด · ${providerLabel} · ยอดรวม input และ output tokens ${formattedTotal}`;
  }

  function addTokenUsage(usage) {
    if (!window.classKruAiDeveloper || !usage || typeof usage !== 'object') return;
    const total = Number.isFinite(Number(usage.total_tokens))
      ? Number(usage.total_tokens)
      : Number(usage.prompt_tokens || 0) + Number(usage.completion_tokens || 0);
    if (!Number.isFinite(total) || total < 0) return;
    conversationTokenTotal += total;
    renderTokenTotal();
  }

  function recordProviderDiagnostic(result) {
    if (!window.classKruAiDeveloper || !result || typeof result !== 'object') return;
    const provider = String(result.provider || '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32);
    const modelId = String(result.modelId || '').replace(/[^a-zA-Z0-9._:/-]/g, '').slice(0, 100);
    if (provider && modelId) providerDiagnostic = { provider, modelId };
    addTokenUsage(result.tokenUsage);
    renderTokenTotal();
  }

  function newConversationId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
      const value = Math.random() * 16 | 0;
      return (char === 'x' ? value : (value & 3 | 8)).toString(16);
    });
  }

  function status(message, error = false) {
    if (!statusElement) return;
    statusElement.textContent = message;
    statusElement.classList.toggle('error', error);
  }

  function isCurrentTurn(turn) { return Boolean(turn && activeTurn === turn && !turn.cancelled); }

  function turnAbortError() {
    const error = new Error('ยกเลิกการประมวลผลแล้ว');
    error.name = 'AbortError';
    return error;
  }

  function turnTimeoutError() {
    const error = new Error('ผู้ช่วยใช้เวลานานเกินกำหนด');
    error.name = 'TimeoutError';
    return error;
  }

  function turnTimeoutMs() {
    const override = Number(window.classKruAiTurnTimeoutMs);
    return window.classKruAiDeveloper && Number.isFinite(override) && override >= 1 && override <= MAX_TEST_TURN_TIMEOUT_MS
      ? override : DEFAULT_TURN_TIMEOUT_MS;
  }

  function updateTurnProgress(turn) {
    if (!isCurrentTurn(turn)) return;
    status(turn.stage);
  }

  function setTurnStage(turn, stage) {
    if (!isCurrentTurn(turn)) throw turnAbortError();
    turn.stage = stage;
    updateTurnProgress(turn);
  }

  function beginTurn(stage) {
    if (busy) return null;
    const timeoutMs = turnTimeoutMs();
    const turn = {
      id: ++nextTurnId, startedAt: Date.now(), deadline: Date.now() + timeoutMs,
      timeoutMs, stage, controller: new AbortController(), cancelled: false,
      userId: identityUserId, ownerId: observedStorageOwner, cancelReason: null
    };
    activeTurn = turn;
    busy = true;
    if (sendButton) {
      sendButton.disabled = false;
      sendButton.textContent = 'ยกเลิก';
      sendButton.setAttribute('aria-label', 'ยกเลิกการตอบ');
      sendButton.setAttribute('title', 'ยกเลิกการประมวลผล');
    }
    updateTurnProgress(turn);

    return turn;
  }

  function finishTurn(turn) {
    if (turn?.progressTimer) clearInterval(turn.progressTimer);
    if (activeTurn !== turn) return;
    activeTurn = null;
    busy = false;
    if (sendButton) {
      sendButton.disabled = false;
      sendButton.textContent = 'ส่ง';
      sendButton.setAttribute('aria-label', 'ส่งข้อความ');
      sendButton.setAttribute('title', 'ส่งข้อความ');
    }
  }

  function cancelActiveTurn(reason = 'user') {
    const turn = activeTurn;
    if (!turn || turn.cancelled) return;
    turn.cancelled = true;
    turn.cancelReason = reason;
    try { turn.controller.abort(); } catch (_) {}
    pendingToolTurn = null;
    if (reason === 'user') {
      turn.restoreSubmittedValue?.();
      status('หยุดรอแล้วค่ะ แก้ข้อความหรือกดส่งอีกครั้งได้');
    } else if (reason === 'account_changed') {
      status('บัญชีเปลี่ยนแล้ว จึงหยุดคำตอบเดิมค่ะ', true);
    }
    finishTurn(turn);
  }

  function expireTurn(turn) {
    if (!isCurrentTurn(turn)) return;
    turn.cancelled = true;
    turn.cancelReason = 'timeout';
    try { turn.controller.abort(); } catch (_) {}
  }

  async function awaitTurn(value, turn, stage = turn?.stage) {
    if (!isCurrentTurn(turn)) throw turnAbortError();
    setTurnStage(turn, stage);
    const remaining = turn.deadline - Date.now();
    if (remaining <= 0) { expireTurn(turn); throw turnTimeoutError(); }
    let timer;
    let onAbort;
    try {
      const result = await Promise.race([
        Promise.resolve(value),
        new Promise((_, reject) => {
          onAbort = () => reject(turnAbortError());
          turn.controller.signal.addEventListener('abort', onAbort, { once: true });
          if (turn.controller.signal.aborted) onAbort();
        }),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            expireTurn(turn);
            reject(turnTimeoutError());
          }, remaining);
        })
      ]);
      if (!isCurrentTurn(turn)) throw turnAbortError();
      return result;
    } finally {
      if (timer) clearTimeout(timer);
      if (onAbort) turn.controller.signal.removeEventListener('abort', onAbort);
    }
  }

  function ownerSnapshot() {
    try { return { available: true, ownerId: String(localStorage.getItem(OWNER_KEY) || '').trim() }; }
    catch (_) { return { available: false, ownerId: '' }; }
  }

  function validPreference(value) {
    const text = String(value || '').replace(/[\r\n]+/g, ' ').normalize('NFKC').trim().slice(0, MAX_PREFERENCE_CHARS);
    if (!text || /\p{N}|@|นักเรียน|คะแนน|รายชื่อ|รหัส|ห้องเรียน|(?:^|\s)[a-f0-9-]{20,}(?:$|\s)/iu.test(text)) return '';
    return /ชอบ|อยากให้|ต้องการ|ใช้ภาษา|เรียกฉันว่า|ให้เรียก|ตอบสั้น|อธิบายละเอียด/iu.test(text) ? text : '';
  }

  function sanitizePreferences(values) {
    const output = [];
    (Array.isArray(values) ? values : []).forEach(value => {
      const text = validPreference(value);
      if (text && !output.includes(text) && output.length < MAX_PREFERENCES) output.push(text);
    });
    return output;
  }

  function memoryKey(userId = identityUserId) { return userId ? `${MEMORY_PREFIX}${userId}` : ''; }

  function boundedRecent(values, now = Date.now()) {
    let recent = (Array.isArray(values) ? values : []).filter(item => {
      const role = item?.role === 'assistant' || item?.role === 'user';
      const at = Number(item?.at);
      return role && Number.isFinite(at) && at > 0 && now - at <= MEMORY_TTL && typeof item?.content === 'string' && item.content.trim();
    }).map(item => ({ role: item.role, content: String(item.content).slice(0, MAX_MEMORY_MESSAGE_CHARS), at: Number(item.at) }))
      .slice(-MAX_MEMORY_MESSAGES);
    while (recent.reduce((sum, item) => sum + item.content.length, 0) > MAX_MEMORY_CHARS) recent = recent.slice(1);
    return recent;
  }

  function loadMemory(userId) {
    if (!userId) return emptyMemory();
    memoryStorageAvailable = true;
    memoryLoadWarning = '';
    let raw = null;
    try {
      raw = localStorage.getItem(memoryKey(userId));
    } catch (_) {
      memoryStorageAvailable = false;
      status('เบราว์เซอร์อ่านความจำไม่ได้ จึงใช้แชตชั่วคราว', true);
      return emptyMemory();
    }
    if (!raw) return emptyMemory();
    try {
      const value = JSON.parse(raw);
      if (!value || value.version !== 1 || !Array.isArray(value.preferences) || !Array.isArray(value.recent)) {
        memoryLoadWarning = 'รูปแบบความจำเดิมอ่านไม่ได้ เริ่มด้วยความจำว่างและบันทึกทับได้';
        return emptyMemory();
      }
      return { preferences: sanitizePreferences(value.preferences), recent: boundedRecent(value.recent) };
    } catch (_) {
      memoryLoadWarning = 'ความจำเดิมเสียหาย เริ่มด้วยความจำว่างและบันทึกทับได้';
      return emptyMemory();
    }
  }

  function persistMemory() {
    const key = memoryKey();
    const owner = ownerSnapshot();
    if (!key || !owner.available || owner.ownerId !== identityUserId) return false;
    try {
      memory = { preferences: sanitizePreferences(memory.preferences), recent: boundedRecent(memory.recent) };
      localStorage.setItem(key, JSON.stringify({ version: 1, updatedAt: Date.now(), preferences: memory.preferences, recent: memory.recent }));
      memoryStorageAvailable = true;
      return true;
    } catch (_) {
      memoryStorageAvailable = false;
      status('เบราว์เซอร์บันทึกความจำไม่ได้ พื้นที่จัดเก็บอาจไม่พร้อมใช้งาน', true);
      return false;
    }
  }

  function renderBubble(role, content, choices = []) {
    const bubble = document.createElement('div');
    bubble.className = `ck-ai-message ${role}`;
    if (content === 'สวัสดีค่ะ บอกได้เลยว่าอยากทำอะไรใน ClassKru ฉันจะช่วยพาไปและชี้ตำแหน่งให้') bubble.className += ' ck-ai-welcome-placeholder';
    const text = document.createElement('p');
    text.textContent = content;
    bubble.appendChild(text);
    if (choices.length) {
      if (choices[0].kind === 'guided') bubble.className += ' ck-ai-has-guided-options';
      const group = document.createElement('div');
      group.className = 'ck-ai-message-choices';
      if (choices.length > 8 || choices[0].searchType === 'student') {
        const search = document.createElement('input');
        search.type = 'search';
        search.className = 'ck-ai-choice-search';
        search.placeholder = choices[0].searchType === 'student' ? 'ค้นหาชื่อหรือเลขที่' : 'ค้นหาห้องหรือรายวิชา';
        search.setAttribute('aria-label', search.placeholder);
        search.addEventListener('input', () => {
          const query = search.value.trim().toLocaleLowerCase('th');
          Array.from(group.children).forEach(button => { button.hidden = !button.textContent.toLocaleLowerCase('th').includes(query); });
        });
        bubble.appendChild(search);
      }
      choices.forEach(choice => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = choice.label;
        button.addEventListener('click', () => {
          if (choice.kind === 'guided') void runGuidedChoice(choice);
          else void runLocalChoice(choice);
        });
        group.appendChild(button);
      });
      bubble.appendChild(group);
    }
    historyElement.appendChild(bubble);
    historyElement.scrollTop = historyElement.scrollHeight;
  }

  function trimHistory() {
    history = history.slice(-MAX_UI_MESSAGES);
    while (history.reduce((sum, item) => sum + item.content.length, 0) > MAX_UI_CHARS) history.shift();
    while (historyElement.children.length > history.length) historyElement.removeChild(historyElement.firstChild);
  }

  function addMessage(role, content, options = {}) {
    const value = String(content || '').slice(0, 1500);
    if (starters && role === 'user') starters.hidden = true;
    renderBubble(role, options.displayContent || value, options.choices || []);
    history.push({ role, content: value, kind: options.kind || 'conversation', at: Date.now() });
    trimHistory();
    if (options.persist !== false && options.kind !== 'live-data' && options.kind !== 'memory-control') saveRecentConversation();
  }

  function saveRecentConversation() {
    if (!identityUserId || observedStorageOwner !== identityUserId) return;
    memory.recent = boundedRecent(history.filter(item => item.kind === 'conversation')
      .map(item => ({ role: item.role, content: item.content, at: item.at })));
    persistMemory();
  }

  function restoreConversation() {
    history = [];
    if (starters) starters.hidden = false;
    historyElement.replaceChildren();
    conversationId = null;
    continuationToken = null;
    lastReadIntent = null;
    transientRoomContext = null;
    pendingToolTurn = null;
    guidedMenu = null;
    conversationTokenTotal = 0;
    providerDiagnostic = null;
    renderTokenTotal();
    memory.recent.forEach(item => addMessage(item.role, item.content, { kind: 'conversation', persist: false }));
  }

  function adoptIdentity(userId, storageOwner) {
    const nextUserId = userId || null;
    const nextStorageOwner = storageOwner || '';
    if (identityUserId === nextUserId && observedStorageOwner === nextStorageOwner) return;
    if (activeTurn?.userId && (activeTurn.userId !== nextUserId || activeTurn.ownerId !== nextStorageOwner)) {
      cancelActiveTurn('account_changed');
    }
    identityUserId = nextUserId;
    observedStorageOwner = nextStorageOwner;
    conversationEpoch++;
    identityEpoch++;
    history = [];
    if (starters) starters.hidden = false;
    historyElement.replaceChildren();
    conversationTokenTotal = 0;
    providerDiagnostic = null;
    renderTokenTotal();
    conversationId = null;
    continuationToken = null;
    activeBriefVersion = null;
    lastReadIntent = null;
    transientRoomContext = null;
    pendingToolTurn = null;
    guidedMenu = null;
    memory = identityUserId && observedStorageOwner === identityUserId ? loadMemory(identityUserId) : emptyMemory();
    if (identityUserId && observedStorageOwner === identityUserId) restoreConversation();
    if (!panel.hidden && history.length === 0) addMessage('assistant', 'สวัสดีค่ะ บอกได้เลยว่าอยากทำอะไรใน ClassKru ฉันจะช่วยพาไปและชี้ตำแหน่งให้', { kind: 'system', persist: false });

    if (!memoryDialog.hidden) renderMemoryDialog();
  }

  async function readIdentity(turn = null) {
    let session = null;
    try {
      const client = typeof supabaseClient !== 'undefined' ? supabaseClient : null;
      const request = client?.auth?.getSession();
      const result = turn ? await awaitTurn(request, turn, 'กำลังยืนยันบัญชี') : await request;
      session = result?.data?.session || null;
    } catch (error) {
      if (turn && (error.name === 'TimeoutError' || !isCurrentTurn(turn))) throw error;
    }
    if (turn && !isCurrentTurn(turn)) throw turnAbortError();
    const userId = String(session?.user?.id || '').trim() || null;
    const owner = ownerSnapshot();
    adoptIdentity(userId, owner.available ? owner.ownerId : null);
    if (turn && !isCurrentTurn(turn)) throw turnAbortError();
    if (turn && !turn.userId) {
      turn.userId = userId;
      turn.ownerId = owner.ownerId;
    }
    return {
      userId,
      token: session?.access_token || null,
      ownerId: owner.ownerId,
      storageAvailable: owner.available,
      epoch: identityEpoch
    };
  }

  function identityIsReady(identity) {
    return Boolean(identity?.token && identity.userId && identity.storageAvailable && identity.ownerId === identity.userId);
  }

  function contextFingerprint() {
    const context = ClassKruAiActions.context();
    const classId = ClassKruAiActions.currentClassId?.() || '';
    return JSON.stringify([context.screen, classId, context.academicYear ?? null, context.today || null, context.selectedAttendanceDate ?? null]);
  }

  function contextSnapshot() {
    const context = ClassKruAiActions.context();
    return {
      screen: context.screen,
      classId: ClassKruAiActions.currentClassId?.() || null,
      academicYear: context.academicYear ?? null,
      today: context.today || null,
      selectedAttendanceDate: context.selectedAttendanceDate ?? null
    };
  }

  function providerContext() {
    const fingerprint = contextFingerprint();
    if (transientRoomContext && transientRoomContext.fingerprint !== fingerprint) transientRoomContext = null;
    const context = ClassKruAiActions.providerContext?.(lastReadIntent, transientRoomContext?.classId || null) || ClassKruAiActions.context();
    return { ...context, preferences: sanitizePreferences(memory.preferences) };
  }

  function safeProviderHistory(values) {
    return (Array.isArray(values) ? values : []).slice(-8).map(turn => ({
      role: turn.role === 'assistant' ? 'assistant' : 'user',
      content: String(ClassKruAiActions.sanitizeForProvider?.(turn.content) || turn.content || '').slice(0, 800)
    })).filter(turn => turn.content);
  }

  function setLatestMessageKind(kind) {
    for (let index = history.length - 1; index >= 0; index--) {
      if (history[index].role === 'user') { history[index].kind = kind; break; }
    }
    if (kind === 'conversation') saveRecentConversation();
  }

  function setPanelOpen(open, { focus = true, restoreLauncherFocus = false } = {}) {
    const next = Boolean(open);
    panel.hidden = !next;
    const dock = document.getElementById('classkru-ai-dock');
    const header = panel.querySelector?.('.ck-ai-panel-controls');
    const destination = next ? header : dock;
    if (destination) {
      for (const id of ['ck-ai-brief-controls', 'ck-ai-model-controls', 'ck-ai-token-total']) {
        const control = document.getElementById(id);
        if (control) destination.appendChild(control);
      }
    }
    launcher?.setAttribute('aria-expanded', String(next));
    launcher?.setAttribute('aria-label', next ? 'ย่อ ClassKru AI' : 'เปิด ClassKru AI');
    launcher?.setAttribute('title', next ? 'ย่อ ClassKru AI' : 'เปิด ClassKru AI');
    if (next) refreshStarters();
    if (next && focus) input.focus();
    else if (!next && (focus || restoreLauncherFocus)) launcher?.focus();
  }

  async function identityStillCurrent(identity, expectedContext = null, expectedConversationEpoch = null, turn = null) {
    const current = await readIdentity(turn);
    return identityIsReady(current) && current.userId === identity.userId && current.epoch === identity.epoch
      && (expectedConversationEpoch == null || expectedConversationEpoch === conversationEpoch)
      && (!expectedContext || contextFingerprint() === expectedContext);
  }

  function resetConversation(version = null, message = 'เริ่มบทสนทนาใหม่แล้ว ความชอบที่บันทึกไว้ยังอยู่ค่ะ') {
    cancelActiveTurn('reset');
    conversationEpoch++;
    conversationResetGeneration++;
    history = [];
    conversationTokenTotal = 0;
    providerDiagnostic = null;
    renderTokenTotal();
    historyElement.replaceChildren();
    activeBriefVersion = version;
    conversationId = newConversationId();
    continuationToken = null;
    lastReadIntent = null;
    transientRoomContext = null;
    pendingToolTurn = null;
    memory.recent = [];
    persistMemory();
    status(message);
    ClassKruAiActions.hideGuide();
  }

  function updateMemoryStatus(message, error = false) {
    memoryStatus.textContent = message;
    memoryStatus.classList.toggle('error', error);
  }

  function renderMemoryDialog() {
    memoryPreferencesInput.value = memory.preferences.join('\n');
    memoryRecent.replaceChildren();
    memoryEmpty.hidden = memory.recent.length > 0;
    memory.recent.forEach((item, index) => {
      const row = document.createElement('li');
      const text = document.createElement('span');
      text.textContent = `${item.role === 'user' ? 'คุณ' : 'AI'}: ${item.content}`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'ลบ';
      remove.setAttribute('aria-label', `ลบข้อความความจำลำดับ ${index + 1}`);
      remove.addEventListener('click', () => {
        const previous = memory.recent;
        memory.recent = memory.recent.filter((_, itemIndex) => itemIndex !== index);
        if (!persistMemory()) {
          memory.recent = previous;
          renderMemoryDialog();
          updateMemoryStatus('ลบข้อความไม่ได้ เพราะเบราว์เซอร์บันทึกความจำไม่สำเร็จ', true);
          return;
        }
        renderMemoryDialog();
        updateMemoryStatus('ลบข้อความจากความจำแล้ว');
      });
      row.append(text, remove);
      memoryRecent.appendChild(row);
    });
    const currentOwner = ownerSnapshot();
    const hasAccount = Boolean(identityUserId && observedStorageOwner === identityUserId
      && currentOwner.available && currentOwner.ownerId === identityUserId);
    [memoryPreferencesInput, memorySave, memoryClearRecent, memoryDelete].forEach(element => { element.disabled = !hasAccount || !memoryStorageAvailable; });
    if (!currentOwner.available) updateMemoryStatus('เบราว์เซอร์ยืนยันเจ้าของความจำไม่ได้', true);
    else if (!hasAccount) updateMemoryStatus('บัญชีเปลี่ยนหรือยังไม่พร้อม กรุณาเปิดความจำอีกครั้งหลังยืนยันบัญชี', true);
    else if (!memoryStorageAvailable) updateMemoryStatus('เบราว์เซอร์ไม่พร้อมอ่านหรือบันทึกความจำ', true);
    else if (memoryLoadWarning) updateMemoryStatus(memoryLoadWarning, true);
    else updateMemoryStatus('ความจำนี้อยู่ในเบราว์เซอร์เครื่องนี้และผูกกับบัญชีที่เข้าสู่ระบบ');
  }

  function saveEditedPreferences() {
    const lines = memoryPreferencesInput.value.split('\n').map(value => value.trim()).filter(Boolean);
    if (lines.length > MAX_PREFERENCES || lines.some(value => !validPreference(value))) {
      updateMemoryStatus('ใส่ได้ไม่เกิน 3 ความชอบสั้น ๆ และไม่รวมข้อมูลนักเรียน คะแนน หรือรหัสค่ะ', true);
      return;
    }
    const previous = memory.preferences;
    memory.preferences = sanitizePreferences(lines);
    if (!persistMemory()) {
      memory.preferences = previous;
      renderMemoryDialog();
      updateMemoryStatus('บันทึกไม่ได้เพราะพื้นที่จัดเก็บของเบราว์เซอร์ไม่พร้อม', true);
      return;
    }
    renderMemoryDialog();
    updateMemoryStatus('บันทึกความชอบแล้ว');
  }

  function clearRecentMemory() {
    const previous = memory.recent;
    memory.recent = [];
    if (!persistMemory()) {
      memory.recent = previous;
      renderMemoryDialog();
      updateMemoryStatus('ลบประวัติไม่ได้ เพราะเบราว์เซอร์บันทึกความจำไม่สำเร็จ', true);
      return;
    }
    renderMemoryDialog();
    updateMemoryStatus('ลบประวัติสนทนาที่บันทึกไว้แล้ว');
  }

  function deleteAllMemory() {
    const owner = ownerSnapshot();
    const key = memoryKey();
    if (!key || !identityUserId || !owner.available || owner.ownerId !== identityUserId
      || observedStorageOwner !== identityUserId) {
      renderMemoryDialog();
      updateMemoryStatus('บัญชีเปลี่ยนหรือยังไม่พร้อม จึงไม่ได้ลบความจำ กรุณายืนยันบัญชีก่อน', true);
      return;
    }
    try { localStorage.removeItem(key); }
    catch (_) {
      memoryStorageAvailable = false;
      renderMemoryDialog();
      updateMemoryStatus('เบราว์เซอร์ลบความจำไม่ได้', true);
      return;
    }
    cancelActiveTurn('reset');
    memoryStorageAvailable = true;
    conversationEpoch++;
    conversationResetGeneration++;
    memory = emptyMemory();
    history = [];
    if (starters) starters.hidden = false;
    historyElement.replaceChildren();
    conversationId = newConversationId();
    continuationToken = null;
    conversationTokenTotal = 0;
    providerDiagnostic = null;
    lastReadIntent = null;
    transientRoomContext = null;
    pendingToolTurn = null;
    renderTokenTotal();
    renderMemoryDialog();
    updateMemoryStatus('ลบความจำของบัญชีนี้แล้ว');
  }

  function clearGuidedOptions() {
    document.querySelectorAll?.('.ck-ai-has-guided-options .ck-ai-message-choices, .ck-ai-has-guided-options .ck-ai-choice-search')
      .forEach(element => { element.hidden = true; });
  }

  function guidedOptions(text, options, state, ownerId, privateDisplay = false) {
    const id = ++guidedSequence;
    guidedMenu = { id, options, state, ownerId };
    addMessage('assistant', privateDisplay ? 'ผลวิเคราะห์รายบุคคล' : text, { kind: 'live-data', persist: false,
      displayContent: privateDisplay ? text : null,
      choices: options.map(option => ({ label: option.label, kind: 'guided', menuId: id, value: option.value,
        searchType: state.stage === 'student_pick' ? 'student' : null })) });
    status('');
  }

  function guidedResultText(result) {
    if (!result.ok) {
      if (result.reason === 'no_classes') return 'ยังไม่มีห้องเรียนที่โหลดค่ะ เพิ่มห้องเรียนแล้วลองอีกครั้งได้เลย';
      if (result.reason === 'no_records') return 'ยังไม่มีรายการสำหรับขอบเขตนี้ค่ะ ลองตรวจข้อมูลในหน้าที่เกี่ยวข้อง';
      return 'ยังอ่านข้อมูลไม่ได้ค่ะ กรุณาตรวจการเข้าสู่ระบบและการซิงก์ แล้วลองอีกครั้ง';
    }
    const partial = result.noRecords || result.unavailable
      ? ` รวมเฉพาะ ${result.included} จาก ${result.rooms} ห้องที่มีข้อมูลพร้อมใช้` : '';
    const overlap = result.rooms > 1 ? ' นับตามรายวิชา ผู้เรียนอาจซ้ำกัน' : '';
    const years = result.years?.length > 1 ? ` รวมปีการศึกษา ${result.years.join(', ')}` : '';
    const source = result.source === 'browser' ? ' · ข้อมูลในเบราว์เซอร์อาจยังไม่ซิงก์' : '';
    if (result.metric === 'roster_count') return `${result.label} มีรายชื่อ ${result.total} รายการค่ะ${partial}${overlap}${years}${source}`;
    if (result.metric === 'score_summary') return `${result.label} มีรายการคะแนน ${result.items} รายการ บันทึกครบ ${result.complete} รายชื่อ และยังไม่ครบ ${result.incomplete} รายชื่อค่ะ${partial}${overlap}${years}${source}`;
    return `${result.label} วันนี้ มา ${result.present} ขาด ${result.absent} สาย ${result.late} ลา ${result.leave} และยังไม่ระบุ ${result.unmarked} รายชื่อค่ะ${partial}${overlap}${years}${source}`;
  }

  async function runGuidedChoice(choice) {
    if (busy) return;
    const initial = Boolean(choice.start);
    const menu = guidedMenu;
    if (!initial && (!menu || choice.menuId !== menu.id || !menu.options.some(item => item.value === choice.value))) {
      status('ตัวเลือกนี้หมดอายุแล้ว กรุณาเริ่มจากคำถามล่าสุดค่ะ', true);
      return;
    }
    const owner = ownerSnapshot();
    if (!initial && (!owner.available || owner.ownerId !== menu.ownerId)) {
      guidedMenu = null;
      status('บัญชีเปลี่ยนแล้ว กรุณาเริ่มใหม่ค่ะ', true);
      return;
    }
    const selectedOption = initial ? null : menu.options.find(item => item.value === choice.value);
    const state = initial ? { stage: choice.start, query: choice.query || '', plan: choice.plan || null, prior: choice.prior || null }
      : { ...menu.state, value: choice.value, roomIdentity: menu.state.stage === 'student_pick'
        ? menu.state.roomIdentity : selectedOption?.identity || menu.state.roomIdentity || null };
    clearGuidedOptions();
    guidedMenu = null;
    pendingToolTurn = null;
    const studentFlow = (choice.start || menu?.state.stage || '').startsWith('student_');
    addMessage('user', studentFlow ? 'วิเคราะห์รายบุคคล' : choice.label, { kind: 'live-data', persist: false });
    const turn = beginTurn('กำลังตรวจข้อมูลห้องเรียน');
    if (!turn) return;
    try {
      const identity = await readIdentity(turn);
      if (!identityIsReady(identity) || !initial && identity.userId !== menu.ownerId) throw new Error('กรุณายืนยันบัญชีและรอข้อมูลซิงก์ก่อนค่ะ');
      if (!await identityStillCurrent(identity, null, null, turn)) throw new Error('บัญชีเปลี่ยนแล้ว กรุณาเริ่มใหม่ค่ะ');
      const show = (text, options, next, privateDisplay = false) => guidedOptions(text, options, next, identity.userId, privateDisplay);
      const rooms = () => {
        const result = ClassKruAiActions.guidedRooms(identity.userId, state.query || '');
        if (!result.ok) throw new Error('ข้อมูลห้องเรียนยังไม่พร้อม กรุณารอการซิงก์แล้วลองอีกครั้งค่ะ');
        return result.rooms;
      };
      const analytics = window.ClassKruAiAnalytics;
      const today = ClassKruAiActions.context().today;
      const showStudentResult = (plan, query, roomId, roomIdentity, studentId, studentIdentity) => {
        const result = ClassKruAiActions.studentAnalytics(identity.userId, query, roomId, roomIdentity,
          plan, studentId, studentIdentity);
        if (!result.ok) throw new Error('รายชื่อหรือห้องเปลี่ยนแล้ว กรุณาเลือกใหม่ค่ะ');
        show(result.text, [{ label: 'เลือกคนอื่น', value: 'students' }, { label: 'เปลี่ยนห้อง', value: 'rooms' }],
          { stage: 'student_result', plan: { ...plan, focus: 'person' }, query, roomId, roomIdentity }, true);
      };
      const pickStudents = (plan, query, roomId, roomIdentity) => {
        const result = ClassKruAiActions.studentAnalytics(identity.userId, query, roomId, roomIdentity, plan);
        if (!result.ok) throw new Error('ข้อมูลห้องเปลี่ยนหรือยังไม่พร้อม กรุณาเลือกห้องใหม่ค่ะ');
        if (result.named.length === 1) {
          const student = result.named[0];
          return showStudentResult(plan, query, roomId, roomIdentity, student.id, student.identity);
        }
        const choices = result.named.length ? result.named : result.choices;
        const options = choices.map((student, index) => ({ label: student.label + (plan.focus === 'follow' && student.flags.length
          ? ' · ' + student.flags.join(' / ') : ''), value: 'student:' + index, studentId: student.id, identity: student.identity }));
        const next = { stage: 'student_pick', plan, query, roomId, roomIdentity, students: options };
        const descriptions = { score: 'คะแนนครบและต่ำกว่า ' + plan.threshold + '/100',
          attendance: 'ขาดอย่างน้อย 3 วัน หรือขาดอย่างน้อย 20% เมื่อเช็ก 5 วันขึ้นไป', missing: 'มีงานที่ยังไม่ครบ' };
        const criterion = (plan.criteria || ['score', 'attendance', 'missing']).map(key => descriptions[key]).filter(Boolean).join(' หรือ ');
        const coverage = result.coverage;
        show((options.length ? 'เลือกนักเรียนเพื่อดูหลักฐานและแนวทางติดตามค่ะ' : 'ยังไม่พบรายชื่อที่ตรงเกณฑ์ในข้อมูลที่มีค่ะ')
          + '\nเกณฑ์ ' + criterion + ' · ช่วงเข้าเรียน ' + plan.range.start + ' ถึง ' + plan.range.end
          + '\nข้อมูลที่ประเมินได้ คะแนน ' + coverage.score + '/' + coverage.roster + ' · เข้าเรียน ' + coverage.attendance + '/' + coverage.roster
          + ' · งาน ' + coverage.work + '/' + coverage.roster,
          [...options, { label: 'เปลี่ยนห้อง', value: 'rooms' }], next);
      };
      const pickStudentRoom = (plan, query, prior = null) => {
        const result = ClassKruAiActions.analyticsRooms(identity.userId, query, 'choose');
        if (!result.ok || !result.rooms.length) throw new Error('ยังไม่พบห้องที่ตรงกัน กรุณาระบุห้องและรายวิชาค่ะ');
        const current = ClassKruAiActions.currentClassId?.();
        const previous = prior?.ownerId === identity.userId
          ? result.rooms.find(room => String(room.id) === String(prior.roomId) && room.identity === prior.roomIdentity) : null;
        const match = previous || (result.explicit && result.rooms.length === 1 ? result.rooms[0]
          : !result.explicit ? result.rooms.find(room => String(room.id) === String(current)) : null);
        if (match) return pickStudents(plan, query, match.id, match.identity);
        show('เลือกห้องที่จะวิเคราะห์ค่ะ', result.rooms.map((room, i) => ({ label: room.label, value: 'room:' + i,
          roomId: room.id, identity: room.identity })), { stage: 'student_room', plan, query });
      };
      const showReport = (plan, query, selection, page = 0) => {
        const report = ClassKruAiActions.analyticsReport(identity.userId, query, selection.mode, selection.id, selection.identity, plan, page);
        if (!report.ok) throw new Error('ห้องหรือข้อมูลเปลี่ยนไปแล้ว กรุณาเลือกขอบเขตใหม่ค่ะ');
        const options = [];
        if (report.page > 0) options.push({ label: 'หน้าก่อน', value: 'prev' });
        if (report.page + 1 < report.pages) options.push({ label: 'หน้าถัดไป', value: 'next' });
        if (selection.mode === 'single') options.push({ label: 'เปรียบเทียบทุกห้อง', value: 'compare' });
        options.push({ label: 'เลือกขอบเขตใหม่', value: 'scope' });
        if (plan.kind === 'attendance') options.push({ label: 'ย้อนหลัง 7 วัน', value: 'week' }, { label: 'ย้อนหลัง 30 วัน', value: 'month' });
        show(report.text, options, { stage: 'analytics_page', plan, query, selection, page: report.page });
      };
      const chooseScope = (plan, query) => {
        if (plan.scope === 'all') return showReport(plan, analytics.allQuery(query), { mode: 'all' });
        const result = ClassKruAiActions.analyticsRooms(identity.userId, query, plan.scope === 'current' ? 'current' : 'choose');
        if (!result.ok) throw new Error('ข้อมูลห้องเรียนยังไม่พร้อม กรุณาลองใหม่ค่ะ');
        if (!result.rooms.length) throw new Error('ไม่พบห้องที่ตรงกับคำถาม กรุณาระบุชื่อหรือปีใหม่ค่ะ');
        if (plan.scope === 'current') {
          const current = ClassKruAiActions.currentClassId?.() || (transientRoomContext?.fingerprint === contextFingerprint() ? transientRoomContext.classId : null);
          const room = result.rooms.find(item => String(item.id) === String(current));
          if (room) return showReport(plan, query, { mode: 'single', id: room.id, identity: room.identity });
        }
        if (plan.scope !== 'current' && result.explicit && result.rooms.length === 1)
          return showReport(plan, query, { mode: 'single', id: result.rooms[0].id, identity: result.rooms[0].identity });
        if (result.explicit) {
          return show('เลือกห้องที่ต้องการค่ะ', result.rooms.map((room, i) => ({ label: room.label, value: 'room:' + i,
            identity: room.identity, roomId: room.id })), { stage: 'analytics_room', plan, query });
        }
        show('ต้องการดูขอบเขตไหนคะ', [{ label: 'รายห้อง', value: 'room' }, { label: 'ทุกห้อง', value: 'all' },
          { label: 'เปรียบเทียบห้อง', value: 'compare' }], { stage: 'analytics_scope', plan, query });
      };
      if (state.stage === 'student_analytics') {
        const plan = state.plan || analytics.parseStudent(state.query, today);
        if (!plan) throw new Error('กรุณาระบุสิ่งที่ต้องการวิเคราะห์ค่ะ');
        if (plan.thresholdInvalid) throw new Error('กรุณาระบุเกณฑ์คะแนนเป็นตัวเลข 0–100 ต่อ 100 ค่ะ');
        if (plan.dateChoice) show('เลือกช่วงเข้าเรียนที่ต้องการค่ะ', [{ label: 'วันนี้', value: '1' },
          { label: 'ย้อนหลัง 7 วัน', value: '7' }, { label: 'ย้อนหลัง 30 วัน', value: '30' }],
          { stage: 'student_date', plan, query: state.query });
        else pickStudentRoom(plan, state.query, state.prior);
      } else if (state.stage === 'student_date') {
        const range = analytics.parse('สรุปการเข้าเรียนย้อนหลัง ' + state.value + ' วัน', today).range;
        pickStudentRoom({ ...state.plan, range, scoreRange: range, dateChoice: false }, state.query);
      } else if (state.stage === 'student_room') {
        pickStudents(state.plan, state.query, selectedOption.roomId, selectedOption.identity);
      } else if (state.stage === 'student_pick') {
        if (state.value === 'rooms') pickStudentRoom(state.plan, analytics.allQuery(state.query));
        else showStudentResult(state.plan, state.query, state.roomId, state.roomIdentity, selectedOption.studentId, selectedOption.identity);
      } else if (state.stage === 'student_result') {
        if (state.value === 'rooms') pickStudentRoom(state.plan, analytics.allQuery(state.query));
        else pickStudents({ ...state.plan, ignoreNamed: true }, state.query, state.roomId, state.roomIdentity);
      } else if (state.stage === 'analytics') {
        const plan = state.plan || analytics?.parse(state.query, today);
        if (!plan) throw new Error('ยังไม่เข้าใจขอบเขตการวิเคราะห์ค่ะ');
        if (plan.combined) {
          show('ต้องการดูคะแนนหรือการเข้าเรียนก่อนคะ', [{ label: 'คะแนน', value: 'score' }, { label: 'การเข้าเรียน', value: 'attendance' }],
            { stage: 'analytics_metric', plan, query: state.query });
        } else if (plan.dateChoice) {
          show('ต้องการช่วงวันที่ไหนคะ', [{ label: 'วันนี้', value: 'today' }, { label: 'ย้อนหลัง 7 วัน', value: 'week' },
            { label: 'ย้อนหลัง 30 วัน', value: 'month' }, { label: 'ระบุวันที่เอง', value: 'custom' }],
          { stage: 'analytics_date', plan, query: state.query });
        } else chooseScope(plan, state.query);
      } else if (state.stage === 'analytics_metric') {
        const plan = { ...state.plan, kind: state.value, combined: false };
        if (plan.kind === 'score' && !/ย้อนหลัง|ช่วง|วันที่|วันนี้|เมื่อวาน|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}/u.test(state.query)) {
          plan.range = null;
          plan.dateChoice = false;
        }
        if (plan.dateChoice) show('ต้องการช่วงวันที่ไหนคะ', [{ label: 'วันนี้', value: 'today' }, { label: 'ย้อนหลัง 7 วัน', value: 'week' },
          { label: 'ย้อนหลัง 30 วัน', value: 'month' }, { label: 'ระบุวันที่เอง', value: 'custom' }], { stage: 'analytics_date', plan, query: state.query });
        else chooseScope(plan, state.query);
      } else if (state.stage === 'analytics_date' || state.stage === 'analytics_date_input') {
        if (state.value === 'custom') {
          show('พิมพ์วันที่ เช่น 2026-12-01 ถึง 2026-12-07 ค่ะ', [{ label: 'วันนี้', value: 'today' }],
            { stage: 'analytics_date_input', plan: state.plan, query: state.query });
        } else {
          const days = state.value === 'week' ? 7 : state.value === 'month' ? 30 : 1;
          const range = analytics.parse('สรุปการเข้าเรียนย้อนหลัง ' + days + ' วัน', today).range;
          chooseScope({ ...state.plan, range, dateChoice: false }, state.query);
        }
      } else if (state.stage === 'analytics_scope') {
        if (state.value === 'room') {
          const result = ClassKruAiActions.analyticsRooms(identity.userId, state.query, 'choose');
          if (!result.ok || !result.rooms.length) throw new Error('ไม่พบห้องที่ตรงกับคำถามค่ะ');
          show('เลือกห้องที่ต้องการค่ะ', result.rooms.map((room, i) => ({ label: room.label, value: 'room:' + i,
            identity: room.identity, roomId: room.id })), { stage: 'analytics_room', plan: state.plan, query: state.query });
        } else showReport({ ...state.plan, focus: state.value === 'compare' ? 'compare' : state.plan.focus }, analytics.allQuery(state.query), { mode: 'all' });
      } else if (state.stage === 'analytics_room') {
        showReport(state.plan, state.query, { mode: 'single', id: selectedOption.roomId, identity: selectedOption.identity });
      } else if (state.stage === 'analytics_page') {
        if (state.value === 'next' || state.value === 'prev') showReport(state.plan, state.query, state.selection, state.page + (state.value === 'next' ? 1 : -1));
        else if (state.value === 'compare') showReport({ ...state.plan, focus: 'compare' }, analytics.allQuery(state.query), { mode: 'all' });
        else if (state.value === 'scope') {
          show('ต้องการดูขอบเขตไหนคะ', [{ label: 'รายห้อง', value: 'room' }, { label: 'ทุกห้อง', value: 'all' },
            { label: 'เปรียบเทียบห้อง', value: 'compare' }], { stage: 'analytics_scope', plan: state.plan, query: analytics.allQuery(state.query) });
        } else {
          const days = state.value === 'week' ? 7 : 30;
          const range = analytics.parse('สรุปการเข้าเรียนย้อนหลัง ' + days + ' วัน', today).range;
          showReport({ ...state.plan, range }, state.query, state.selection);
        }
      } else if (state.stage === 'overview') {
        show('อยากดูข้อมูลส่วนไหนคะ', [
          { label: 'จำนวนนักเรียน', value: 'roster_count' }, { label: 'สรุปคะแนน', value: 'score_summary' },
          { label: 'การเข้าเรียนวันนี้', value: 'attendance_count' },
          { label: 'วิเคราะห์คะแนน', value: 'analytics_score' }, { label: 'สรุปการเข้าเรียนย้อนหลัง', value: 'analytics_attendance' }
        ], { stage: 'metric' });
      } else if (state.stage === 'metric' && ['analytics_score', 'analytics_attendance'].includes(state.value)) {
        const query = state.value === 'analytics_score' ? 'วิเคราะห์คะแนนเฉลี่ย' : 'สรุปการเข้าเรียนย้อนหลัง';
        const plan = analytics?.parse(query, today);
        if (!plan) throw new Error('ยังวิเคราะห์ข้อมูลไม่ได้ค่ะ');
        if (plan.dateChoice) show('ต้องการช่วงวันที่ไหนคะ', [{ label: 'วันนี้', value: 'today' }, { label: 'ย้อนหลัง 7 วัน', value: 'week' },
          { label: 'ย้อนหลัง 30 วัน', value: 'month' }, { label: 'ระบุวันที่เอง', value: 'custom' }], { stage: 'analytics_date', plan, query });
        else chooseScope(plan, query);
      } else if (state.stage === 'attendance') {
        show('ต้องการเช็กชื่อแบบไหนคะ', [{ label: 'เช็กชื่อปกติ', value: 'normal' }, { label: 'เช็กชื่อด้วย QR', value: 'qr' }],
          { stage: 'mode', query: state.query });
      } else if (state.stage === 'metric' || state.stage === 'mode') {
        const available = rooms();
        if (!available.length) {
          addMessage('assistant', 'ยังไม่มีห้องเรียนที่โหลดค่ะ เพิ่มห้องเรียนแล้วลองอีกครั้งได้เลย', { kind: 'live-data', persist: false });
          status('');
          return;
        }
        const next = state.stage === 'metric' ? { stage: 'room', metric: state.value } : { stage: 'confirm_room', mode: state.value, query: state.query };
        const options = available.map(room => ({ label: room.label, value: String(room.id), identity: room.identity }));
        if (state.stage === 'metric') options.unshift({ label: 'ทุกห้อง', value: 'all' });
        show('เลือกห้องเรียนที่ต้องการค่ะ', options, next);
      } else if (state.stage === 'room') {
        const result = ClassKruAiActions.guidedOverview(state.metric, identity.userId, state.value === 'all' ? null : state.value, state.roomIdentity);
        if (result.ok || result.reason === 'no_records') {
          transientRoomContext = state.value === 'all' ? null : { classId: state.value, fingerprint: contextFingerprint() };
          lastReadIntent = state.value === 'all' && state.metric !== 'roster_count' ? null : {
            metric: state.metric, scope: state.value === 'all' ? 'all_classes' : 'selected_class',
            grade: '', attendanceStatus: state.metric === 'attendance_count' ? 'present' : '',
            date: state.metric === 'attendance_count' ? 'today' : '',
            granularity: state.metric === 'attendance_count' ? 'day' : 'unspecified', academicYear: null
          };
        }
        show(guidedResultText(result), [{ label: 'ดูข้อมูลห้องเรียนอีกครั้ง', value: 'overview' }, { label: 'เช็กชื่อ', value: 'attendance' }],
          { stage: 'restart' });
      } else if (state.stage === 'confirm_room') {
        const room = rooms().find(item => String(item.id) === state.value);
        if (!room || room.identity !== state.roomIdentity) throw new Error('ห้องที่เลือกเปลี่ยนแล้ว กรุณาเริ่มใหม่ค่ะ');
        const current = ClassKruAiActions.currentClassId?.();
        const verb = current && String(current) !== state.value ? 'เปลี่ยนห้อง' : 'เปิดหน้าเช็กชื่อ';
        show(`ยืนยัน${verb} ${room.label} แบบ${state.mode === 'qr' ? ' QR' : 'ปกติ'} ไหมคะ`, [
          { label: `${verb} · ยืนยัน`, value: 'confirm' }, { label: 'ยกเลิก', value: 'cancel' }
        ], { stage: 'confirm', mode: state.mode, roomId: state.value, roomLabel: room.label, roomIdentity: room.identity, query: state.query, from: contextFingerprint() });
      } else if (state.stage === 'confirm') {
        if (state.value !== 'confirm') {
          addMessage('assistant', 'ยกเลิกการเปิดหน้าแล้วค่ะ', { kind: 'live-data', persist: false });
          status('');
          return;
        }
        const room = rooms().find(item => String(item.id) === state.roomId && item.identity === state.roomIdentity);
        if (!room || state.from !== contextFingerprint()) throw new Error('ห้องหรือหน้าจอเปลี่ยนแล้ว กรุณาเลือกใหม่ค่ะ');
        const expectedContext = { screen: ClassKruAiActions.context().screen, classId: ClassKruAiActions.currentClassId?.() || null };
        const outcome = await awaitTurn(ClassKruAiActions.executeModelAction({ type: 'navigate', target: 'checkin', highlight: true }, {
          userId: identity.userId, classId: room.id, selectedByUser: true, message: state.query || '', expectedContext, signal: turn.controller.signal
        }), turn, 'กำลังตรวจหน้าเช็กชื่อ');
        if (!outcome.navigation?.ok || !await verifyNavigation(outcome.navigation)
          || !await identityStillCurrent(identity, null, null, turn)) throw new Error('เปิดห้องที่เลือกไม่สำเร็จค่ะ กรุณาลองใหม่');
        addMessage('assistant', state.mode === 'qr' ? 'เปิดหน้าเช็กชื่อแล้วค่ะ กดเช็กชื่อด้วย QR ในหน้านั้นเพื่อเริ่มได้เลย' : 'เปิดหน้าเช็กชื่อห้องที่เลือกแล้วค่ะ',
          { kind: 'live-data', persist: false });
        status('');
        minimizeAfterNavigation();
      } else if (state.stage === 'restart') {
        show(state.value === 'overview' ? 'อยากดูข้อมูลส่วนไหนคะ' : 'ต้องการเช็กชื่อแบบไหนคะ',
          state.value === 'overview' ? [{ label: 'จำนวนนักเรียน', value: 'roster_count' }, { label: 'สรุปคะแนน', value: 'score_summary' }, { label: 'การเข้าเรียนวันนี้', value: 'attendance_count' }]
            : [{ label: 'เช็กชื่อปกติ', value: 'normal' }, { label: 'เช็กชื่อด้วย QR', value: 'qr' }],
          { stage: state.value === 'overview' ? 'metric' : 'mode' });
      }
    } catch (error) {
      if (isCurrentTurn(turn)) {
        addMessage('assistant', error.message || 'ดำเนินการไม่สำเร็จค่ะ กรุณาลองใหม่', { kind: 'live-data', persist: false });
        status('', false);
      }
    } finally { finishTurn(turn); }
  }

  async function runLocalChoice(choice) {
    if (busy || typeof choice?.run !== 'function') return;
    const choiceTurn = pendingToolTurn;
    if (!choiceTurn || choice.turnId && choice.turnId !== choiceTurn.turnId) return;
    const turn = beginTurn('กำลังตรวจตัวเลือกห้องเรียน');
    if (!turn) return;
    try {
      const turnConversationEpoch = choiceTurn.conversationEpoch ?? conversationEpoch;
      const identity = await readIdentity(turn);
      if (!identityIsReady(identity)) throw new Error('กำลังเตรียมข้อมูลบัญชีนี้ กรุณารอสักครู่แล้วลองใหม่');
      if (!await identityStillCurrent(choiceTurn.identity, choiceTurn.contextAtRequest, turnConversationEpoch, turn)
        || identity.userId !== choiceTurn.identity.userId) {
        pendingToolTurn = null;
        throw new Error('บัญชีหรือห้องเรียนเปลี่ยนแล้ว กรุณาถามคำถามเดิมอีกครั้ง');
      }
      addMessage('user', choice.label, { kind: 'live-data', persist: false });
      const result = await awaitTurn(Promise.resolve().then(() => {
        if (!isCurrentTurn(turn)) throw turnAbortError();
        return choice.run(turn.controller.signal);
      }), turn, 'กำลังอ่านข้อมูลห้องเรียน');
      const navigationChoice = choice.kind === 'navigation';
      if (navigationChoice
        ? !await identityStillCurrent(identity, null, turnConversationEpoch, turn)
        : !await identityStillCurrent(identity, choiceTurn.contextAtRequest || null, turnConversationEpoch, turn)) {
        pendingToolTurn = null;
        status('บัญชีหรือห้องเรียนเปลี่ยนระหว่างประมวลผล จึงไม่แสดงผลเดิมค่ะ', true);
        return;
      }
      if (result?.localClassId) transientRoomContext = { classId: result.localClassId, fingerprint: contextFingerprint() };
      if (result?.toolResult && choiceTurn) {
        const responseContext = contextFingerprint();
        if (result.navigation?.ok && !await verifyNavigation(result.navigation)) {
          pendingToolTurn = null;
          status('หน้าจอหรือห้องที่เปิดไม่ตรงกับรายการที่เลือก จึงไม่ยืนยันผลค่ะ', true);
          return;
        }
        const composed = await requestAi({
          identity, message: choiceTurn.providerMessage, history: choiceTurn.history, mode: 'compose',
          toolResult: result.toolResult, expectedContext: responseContext, turn
        });
        if (!await identityStillCurrent(identity, responseContext, turnConversationEpoch, turn)
          || result.navigation?.ok && !await verifyNavigation(result.navigation)) {
          pendingToolTurn = null;
          status('บัญชี ห้องเรียน หรือหน้าจอเปลี่ยนระหว่างเรียบเรียงคำตอบ จึงทิ้งผลเดิมค่ะ', true);
          return;
        }
        const reply = ClassKruAiActions.renderToolReply(composed.reply, result.toolResult);
        addMessage('assistant', reply, { kind: choiceTurn.persistAnswer ? 'conversation' : 'live-data', persist: Boolean(choiceTurn.persistAnswer) });
        pendingToolTurn = null;
        if (result.navigation?.ok) {
          transientRoomContext = null;
          status(result.navigation.guided ? 'ยืนยันปลายทางและเน้นตำแหน่งแล้ว' : 'ยืนยันปลายทางแล้ว');
          minimizeAfterNavigation();
        } else status('');
      } else {
        addMessage('assistant', result?.reply || 'ยังอ่านข้อมูลที่เลือกไม่ได้ค่ะ', {
          kind: 'live-data', persist: false,
          choices: (result?.choices || []).map(item => ({ label: item.label, classId: item.classId, kind: item.kind, run: item.run, turnId: choiceTurn.turnId }))
        });
      }
      if (!result?.navigation?.ok) status('');
    } catch (error) {
      if (turn.cancelled && turn.cancelReason !== 'timeout') return;
      if (turn.cancelReason === 'timeout' || error.name === 'TimeoutError') {
        if (!turn.cancelled) expireTurn(turn);
        pendingToolTurn = null;
        status(`เกิน ${Math.ceil(turn.timeoutMs / 1000)} วินาทีแล้ว จึงหยุดรอ กดถามหรือเลือกห้องอีกครั้งได้ค่ะ`, true);
      } else {
        status(error.message || 'เลือกข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง', true);
      }
    } finally {
      finishTurn(turn);
    }
  }

  async function verifyNavigation(result) {
    const context = ClassKruAiActions.context();
    const classId = ClassKruAiActions.currentClassId?.() || null;
    return context.screen === result.screen && (!result.classId || classId === result.classId);
  }

  function minimizeAfterNavigation() {
    setPanelOpen(false);
  }

  function providerError(result) {
    const descriptions = {
      navigation_disabled: 'ClassKru AI ปิดใช้งานอยู่ในสภาพแวดล้อมนี้',
      authentication_required: 'กรุณาเข้าสู่ระบบใหม่',
      rate_limited: 'ส่งข้อความถี่เกินไป กรุณารอสักครู่',
      action_not_allowed: 'คำแนะนำนี้ไม่อยู่ในรายการที่อนุญาต',
      developer_access_required: 'บัญชีนี้ไม่มีสิทธิ์เลือก Brief Version',
      invalid_brief_version: 'ไม่พบ AI Brief Version ที่เลือก',
      provider_not_configured: 'ยังไม่ได้ตั้งค่า OpenRouter สำหรับ ClassKru AI',
      provider_timeout: 'การตอบกลับใช้เวลานานเกินไป กรุณาลองอีกครั้ง',
      provider_unavailable: 'เชื่อมต่อ AI ไม่สำเร็จในขณะนี้',
      provider_rate_limited: 'ส่งข้อความถี่เกินไป กรุณารอสักครู่',
      active_version_changed: 'AI Brief มีการอัปเดต เริ่มบทสนทนาใหม่แล้ว กรุณาส่งข้อความอีกครั้ง'
    };
    const error = result?.error;
    const message = descriptions[error] || 'ผู้ช่วยยังตอบไม่ได้ กรุณาลองอีกครั้ง';
    return ['provider_not_configured', 'provider_timeout', 'provider_unavailable', 'provider_rate_limited'].includes(error)
      ? `${message} ลองอีกครั้งได้เมื่อการเชื่อมต่อพร้อมค่ะ`
      : message;
  }

  async function requestAi({ identity, message, history: previousHistory, mode = 'interpret', toolResult = null, expectedContext = null, turn }) {
    if (!isCurrentTurn(turn)) throw turnAbortError();
    const requestConversationEpoch = conversationEpoch;
    const requestConversationId = conversationId;
    const requestContinuationToken = continuationToken;
    const stage = mode === 'compose' ? 'กำลังให้ AI เรียบเรียงคำตอบ' : 'กำลังให้ AI วิเคราะห์ข้อความ';
    const response = await awaitTurn(fetch('/api/ai/navigation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${identity.token}` },
      body: JSON.stringify({
        message,
        context: providerContext(),
        history: safeProviderHistory(previousHistory),
        ...(mode === 'compose' ? { mode, toolResult } : {}),
        ...(activeBriefVersion ? { briefVersion: activeBriefVersion } : {}),
        ...(requestConversationId ? { conversationId: requestConversationId } : {}),
        ...(requestContinuationToken ? { continuationToken: requestContinuationToken } : {})
      }),
      signal: turn.controller.signal
    }), turn, stage);
    let result;
    try {
      result = await awaitTurn(response.json(), turn, 'กำลังรับผลจาก AI');
    } catch (error) {
      if (error.name === 'TimeoutError' || !isCurrentTurn(turn)) throw error;
      result = {};
    }
    if (expectedContext && !await identityStillCurrent(identity, expectedContext, requestConversationEpoch, turn)) throw new Error('บัญชี ห้องเรียน หรือบทสนทนาเปลี่ยนระหว่างประมวลผล จึงทิ้งคำตอบเดิมค่ะ');
    if (requestConversationEpoch !== conversationEpoch) throw new Error('บทสนทนาเริ่มใหม่ระหว่างประมวลผล จึงทิ้งคำตอบเดิมค่ะ');
    if (!response.ok) {
      if (['active_version_changed', 'brief_version_changed'].includes(result.error)) resetConversation(window.classKruAiDeveloper ? window.classKruAiBriefVersion : null);
      throw new Error(providerError(result));
    }
    const hasReadIntent = result.readIntent && typeof result.readIntent === 'object' && !Array.isArray(result.readIntent);
    const blankInterpretation = mode === 'interpret' && hasReadIntent && result.action == null;
    if (typeof result.reply !== 'string' || !result.reply.trim() && !blankInterpretation) throw new Error('คำตอบจากผู้ช่วยไม่ถูกต้อง');
    if (!isCurrentTurn(turn)) throw turnAbortError();
    if (typeof result.continuationToken === 'string' && result.continuationToken.length <= 4096) continuationToken = result.continuationToken;
    else if (result.action || result.readIntent) throw new Error('ระบบต่อขั้นตอนตรวจข้อมูลไม่ได้ กรุณาเริ่มข้อความนี้ใหม่ค่ะ');
    activeBriefVersion = result.briefVersion || activeBriefVersion;
    conversationId = result.conversationId || conversationId;
    recordProviderDiagnostic(result);
    return result;
  }

  async function send(message) {
    const text = String(message || '').trim();
    if (busy || !text || text.length > 1000) return;
    const privateQuestion = (ClassKruAiActions.sanitizeForProvider?.(text) || text) !== text
      && /คะแนน|เกรด|เข้าเรียน|ขาด|งาน|ติดตาม/u.test(text);
    if (guidedMenu?.state.stage === 'student_pick' && !privateQuestion
      && !window.ClassKruAiAnalytics?.parseStudent(text, ClassKruAiActions.context().today)) {
      const query = text.toLocaleLowerCase('th');
      const matches = guidedMenu.options.filter(option => option.studentId != null && option.label.toLocaleLowerCase('th').includes(query));
      if (matches.length === 1) {
        if (input.value.trim() === text) input.value = '';
        void runGuidedChoice({ ...matches[0], menuId: guidedMenu.id });
      } else status('กรุณาเลือกชื่อที่ตรงกันจากรายการ หรือค้นด้วยชื่อที่ชัดเจนขึ้นค่ะ', true);
      return;
    }
    if (guidedMenu?.state.stage === 'analytics_date_input') {
      const { plan, query } = guidedMenu.state;
      const parsed = window.ClassKruAiAnalytics?.parse((plan.kind === 'score' ? 'สรุปคะแนน ' : 'สรุปการเข้าเรียน ') + text, ClassKruAiActions.context().today);
      if (!parsed?.range || parsed.dateChoice) { status('กรุณาระบุวันที่หรือช่วงวันที่ที่ถูกต้อง ไม่เกิน 366 วันค่ะ', true); return; }
      if (input.value.trim() === text) input.value = '';
      void runGuidedChoice({ label: text, start: 'analytics', query, plan: { ...plan, range: parsed.range, dateChoice: false } });
      return;
    }
    const typedOption = guidedMenu?.options.find(option => option.label === text || option.value === text);
    const quickStart = ['ดูข้อมูลห้องเรียน', 'เช็คชื่อ', 'เช็กชื่อ'].includes(text) ? (text === 'ดูข้อมูลห้องเรียน' ? 'overview' : 'attendance') : null;
    if (typedOption || quickStart) {
      if (input.value.trim() === text) input.value = '';
      void runGuidedChoice(typedOption ? { ...typedOption, menuId: guidedMenu.id } : { label: text, start: quickStart });
      return;
    }
    const today = ClassKruAiActions.context().today;
    const sanitized = ClassKruAiActions.sanitizeForProvider?.(text) || text;
    const studentPlan = window.ClassKruAiAnalytics?.parseStudent(text, today)
      || (sanitized !== text ? window.ClassKruAiAnalytics?.parseStudent('นักเรียน ' + text, today) : null);
    if (studentPlan) {
      if (input.value.trim() === text) input.value = '';
        const prior = ['student_result', 'student_pick'].includes(guidedMenu?.state.stage) ? { roomId: guidedMenu.state.roomId,
          roomIdentity: guidedMenu.state.roomIdentity, ownerId: guidedMenu.ownerId } : null;
        void runGuidedChoice({ label: 'วิเคราะห์รายบุคคล', start: 'student_analytics', query: text, plan: studentPlan, prior });
      return;
    }
    if (sanitized !== text) {
      if (input.value.trim() === text) input.value = '';
      status('เพื่อความเป็นส่วนตัว กรุณาเลือกติดตามนักเรียนจากหน้าห้องเรียนค่ะ', true);
      return;
    }
    const analyticsPlan = window.ClassKruAiAnalytics?.parse(text, today);
    if (analyticsPlan) {
      if (input.value.trim() === text) input.value = '';
      void runGuidedChoice({ label: text, start: 'analytics', query: text, plan: analyticsPlan });
      return;
    }
    clearGuidedOptions();
    guidedMenu = null;
    const turn = beginTurn('กำลังยืนยันบัญชี');
    if (!turn) return;
    const submittedValue = input.value;
    const submittedRevision = composerRevision;
    const sendResetGeneration = conversationResetGeneration;
    const sendIdentityEpoch = identityEpoch;
    const sendIdentityUserId = identityUserId;
    let sendConversationEpoch = conversationEpoch;
    const clearSubmittedValue = submittedValue.trim() === text;
    const restoreSubmittedValue = () => {
      if (sendConversationEpoch === conversationEpoch && clearSubmittedValue && composerRevision === submittedRevision && !input.value) input.value = submittedValue;
    };
    turn.restoreSubmittedValue = restoreSubmittedValue;
    if (clearSubmittedValue) input.value = '';
    const previousHistory = history.filter(item => item.kind === 'conversation').slice(-8)
      .map(({ role, content }) => ({ role, content }));
    try {
      const identity = await readIdentity(turn);
      if (!isCurrentTurn(turn)) throw turnAbortError();
      if (sendResetGeneration !== conversationResetGeneration) {
        status('เริ่มบทสนทนาใหม่ระหว่างยืนยันตัวตน จึงทิ้งข้อความเดิมค่ะ', true);
        return;
      }
      if (sendIdentityUserId && (sendIdentityEpoch !== identityEpoch || sendIdentityUserId !== identityUserId)) {
        status('บัญชีเปลี่ยนระหว่างเริ่มส่ง จึงทิ้งข้อความเดิมค่ะ', true);
        return;
      }
      sendConversationEpoch = conversationEpoch;
      if (!identity.token || !identity.userId) {
        addMessage('user', text, { kind: 'live-data', persist: false });
        throw new Error('กรุณาเข้าสู่ระบบใหม่');
      }
      if (!identity.storageAvailable || identity.ownerId !== identity.userId) {
        addMessage('user', text, { kind: 'live-data', persist: false });
        throw new Error('กำลังเตรียมข้อมูลบัญชีนี้ ยังไม่ส่งข้อความจนกว่าจะยืนยันเจ้าของข้อมูลได้');
      }

      const contextAtRequest = contextFingerprint();
      const readContextAtRequest = contextSnapshot();
      pendingToolTurn = null;
      addMessage('user', text, { kind: 'pending', persist: false });
      const providerMessage = ClassKruAiActions.sanitizeForProvider?.(text) || text;
      const result = await requestAi({ identity, message: providerMessage, history: previousHistory, expectedContext: contextAtRequest, turn });
      if (!isCurrentTurn(turn)) throw turnAbortError();
      if (!await identityStillCurrent(identity, contextAtRequest, null, turn)) {
        status('บัญชีหรือห้องเรียนเปลี่ยนระหว่างประมวลผล จึงทิ้งคำตอบเดิมค่ะ', true);
        return;
      }

      if (result.readIntent) {
        setLatestMessageKind('live-data');
        lastReadIntent = result.readIntent;
        pendingToolTurn = { identity, message: text, providerMessage, history: previousHistory, contextAtRequest,
          conversationEpoch: sendConversationEpoch, turnId: turn.id, readIntent: result.readIntent };
        const read = await awaitTurn(Promise.resolve().then(() => {
          if (!isCurrentTurn(turn)) throw turnAbortError();
          return ClassKruAiActions.executeReadIntent(result.readIntent, {
            userId: identity.userId, message: text, classId: transientRoomContext?.classId || undefined,
            expectedContext: readContextAtRequest, signal: turn.controller.signal
          });
        }), turn, 'กำลังอ่านข้อมูลห้องเรียน');
        if (!await identityStillCurrent(identity, contextAtRequest, sendConversationEpoch, turn)) {
          pendingToolTurn = null;
          status('บัญชีหรือห้องเรียนเปลี่ยนระหว่างอ่านข้อมูล จึงทิ้งผลเดิมค่ะ', true);
          return;
        }
        const needsRoomChoice = Array.isArray(read.choices) && read.choices.length > 0;
        if (needsRoomChoice) {
          addMessage('assistant', 'พบหลายห้องค่ะ เลือกห้องที่ต้องการเพื่ออ่านข้อมูลต่อได้เลย', {
            kind: 'live-data', persist: false,
            choices: read.choices.map(option => ({ label: option.label, classId: option.classId, kind: option.kind, run: option.run, turnId: turn.id }))
          });
          status('เลือกห้องเรียนเพื่อดำเนินการต่อ');
          return;
        }
        const composed = await requestAi({ identity, message: providerMessage, history: previousHistory, mode: 'compose', toolResult: read.toolResult, expectedContext: contextAtRequest, turn });
        if (!await identityStillCurrent(identity, contextAtRequest, sendConversationEpoch, turn)) {
          pendingToolTurn = null;
          status('บัญชีหรือห้องเรียนเปลี่ยนระหว่างเรียบเรียงคำตอบ จึงทิ้งผลเดิมค่ะ', true);
          return;
        }
        const reply = ClassKruAiActions.renderToolReply(composed.reply, read.toolResult);
        const choices = needsRoomChoice ? read.choices.map(option => ({ label: option.label, classId: option.classId, kind: option.kind, run: option.run, turnId: turn.id })) : [];
        if (!needsRoomChoice) {
          if (read.localClassId) transientRoomContext = { classId: read.localClassId, fingerprint: contextFingerprint() };
          pendingToolTurn = null;
        }
        addMessage('assistant', reply, { kind: 'live-data', persist: false, choices });
        status('');
        return;
      }

      if (result.action?.target === 'checkin') {
        setLatestMessageKind('live-data');
        guidedOptions('ต้องการเช็กชื่อแบบไหนคะ', [
          { label: 'เช็กชื่อปกติ', value: 'normal' }, { label: 'เช็กชื่อด้วย QR', value: 'qr' }
        ], { stage: 'mode', query: text }, identity.userId);
        return;
      }

      if (result.action) {
        setLatestMessageKind(providerMessage === text ? 'conversation' : 'live-data');
        const routingContextAtRequest = {
          screen: ClassKruAiActions.context().screen,
          classId: ClassKruAiActions.currentClassId?.() || transientRoomContext?.classId || null
        };
        const outcome = await awaitTurn(ClassKruAiActions.executeModelAction(result.action, {
          message: text,
          classId: routingContextAtRequest.classId,
          expectedContext: routingContextAtRequest,
          userId: identity.userId,
          signal: turn.controller.signal
        }), turn, 'กำลังตรวจเส้นทางใน ClassKru');
        if (!await identityStillCurrent(identity, null, sendConversationEpoch, turn)) {
          status('บัญชีหรือห้องเรียนเปลี่ยนระหว่างนำทาง จึงไม่ยืนยันผลเดิมค่ะ', true);
          return;
        }
        if (window.classKruAiDeveloper) {
          void fetch('/api/ai/navigation', {
            method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${identity.token}` },
            body: JSON.stringify({ event: 'execution', action: result.action.target, result: outcome.navigation?.ok ? 'navigated' : 'blocked', requestId: result.requestId, briefVersion: result.briefVersion })
          }).catch(() => {});
        }
        const navigationResult = outcome.toolResult;
        const hasChoices = Array.isArray(outcome.choices) && outcome.choices.length > 0;
        if (hasChoices) pendingToolTurn = {
          identity, message: text, providerMessage, history: previousHistory, contextAtRequest,
          conversationEpoch: sendConversationEpoch, turnId: turn.id, choiceKind: 'navigation', persistAnswer: providerMessage === text
        };
        const actionNavigation = outcome.navigation;
        if (actionNavigation?.ok && !await verifyNavigation(actionNavigation)) {
          pendingToolTurn = null;
          status('หน้าจอหรือห้องที่เปิดไม่ตรงกับที่ขอ จึงไม่ยืนยันผลค่ะ', true);
          return;
        }
        const navigationFingerprint = contextFingerprint();
        if (hasChoices) {
          addMessage('assistant', 'เลือกห้องเรียนที่ต้องการเปิดได้เลยค่ะ', {
            kind: 'live-data', persist: false,
            choices: outcome.choices.map(option => ({ label: option.label, classId: option.classId, kind: option.kind, run: option.run, turnId: turn.id }))
          });
          status('เลือกห้องเรียนเพื่อดำเนินการต่อ');
          return;
        }
        const composed = await requestAi({ identity, message: providerMessage, history: previousHistory, mode: 'compose', toolResult: navigationResult, expectedContext: navigationFingerprint, turn });
        if (!await identityStillCurrent(identity, navigationFingerprint, sendConversationEpoch, turn) || actionNavigation?.ok && !await verifyNavigation(actionNavigation)) {
          pendingToolTurn = null;
          status('หน้าจอเปลี่ยนระหว่างยืนยันการนำทาง จึงทิ้งคำตอบเดิมค่ะ', true);
          return;
        }
        const reply = ClassKruAiActions.renderToolReply(composed.reply, navigationResult);
        const choices = hasChoices ? outcome.choices.map(option => ({ label: option.label, classId: option.classId, kind: option.kind, run: option.run, turnId: turn.id })) : [];
        addMessage('assistant', reply, { kind: providerMessage === text ? 'conversation' : 'live-data', persist: providerMessage === text, choices });
        if (!hasChoices) pendingToolTurn = null;
        transientRoomContext = null;
        status(actionNavigation?.ok ? (actionNavigation.guided ? 'ยืนยันปลายทางและเน้นตำแหน่งแล้ว' : 'ยืนยันปลายทางแล้ว') : hasChoices ? 'เลือกห้องเรียนเพื่อดำเนินการต่อ' : 'นำทางไม่สำเร็จ', !actionNavigation?.ok && !hasChoices);
        if (actionNavigation?.ok) minimizeAfterNavigation();
      } else {
        const kind = providerMessage === text ? 'conversation' : 'live-data';
        setLatestMessageKind(kind);
        addMessage('assistant', result.reply.slice(0, 1500), { kind, persist: kind === 'conversation' });
        status('');
      }
    } catch (error) {
      if (turn.cancelled && turn.cancelReason !== 'timeout') return;
      if (turn.cancelReason === 'timeout' || error.name === 'TimeoutError') {
        if (!turn.cancelled) expireTurn(turn);
        pendingToolTurn = null;
        restoreSubmittedValue();
        status(`เกิน ${Math.ceil(turn.timeoutMs / 1000)} วินาทีแล้ว จึงหยุดรอคำตอบ กดส่งอีกครั้งได้ค่ะ`, true);
        return;
      }
      if (!isCurrentTurn(turn)) return;
      pendingToolTurn = null;
      restoreSubmittedValue();
      status(error.message || 'เชื่อมต่อผู้ช่วยไม่ได้', true);
      if (/เชื่อมต่อ|ผู้ช่วยยังตอบไม่ได้|ใช้เวลานาน|OpenRouter/u.test(error.message || '')) {
        addMessage('assistant', 'ยังติดต่อ AI ไม่ได้ค่ะ หากต้องการใช้ข้อมูลในแอป เลือกทางลัดได้เลย', {
          kind: 'live-data', persist: false, choices: [
            { label: 'ดูข้อมูลห้องเรียน', kind: 'guided', start: 'overview' },
            { label: 'เช็กชื่อ', kind: 'guided', start: 'attendance' }
          ]
        });
      }
    } finally {
      finishTurn(turn);
    }
  }

  window.setClassKruAiBriefVersion = function (version) {
    if (!window.classKruAiDeveloper || typeof version !== 'string' || version === activeBriefVersion) return;
    window.classKruAiBriefVersion = version;
    resetConversation(version, 'เปลี่ยน Brief แล้ว เริ่มบทสนทนาใหม่ค่ะ');
  };

  window.configureClassKruAiDeveloper = function (enabled, activeVersion) {
    const wasDeveloper = Boolean(window.classKruAiDeveloper);
    window.classKruAiDeveloper = Boolean(enabled);
    renderTokenTotal();
    if (!enabled) {
      window.classKruAiBriefVersion = null;
      if (wasDeveloper) resetConversation(null, 'ปิดโหมดทดสอบแล้ว เริ่มบทสนทนาใหม่ค่ะ');
    } else if (activeVersion) window.setClassKruAiBriefVersion(activeVersion);
  };

  decorateControls();
  input.addEventListener('input', () => { composerRevision += 1; });
  sendButton.addEventListener('click', event => {
    if (!activeTurn) return;
    event.preventDefault();
    cancelActiveTurn('user');
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (activeTurn) cancelActiveTurn('user');
    else void send(input.value);
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (activeTurn) cancelActiveTurn('user');
      else void send(input.value);
    }
  });
  starters.addEventListener('click', event => {
    const button = event.target.closest('[data-prompt]');
    const prompt = button?.dataset.prompt;
    if (button?.dataset.guide) void runGuidedChoice({ label: prompt, start: button.dataset.guide, query: prompt });
    else if (prompt) void send(prompt);
  });
  minimize.addEventListener('click', () => {
    setPanelOpen(false);
  });
  expand.addEventListener('click', () => {
    const expanded = panel.classList.toggle('is-expanded');
    expand.setAttribute('aria-label', expanded ? 'ลดขนาดแผงสนทนา' : 'ขยายแผงสนทนา');
    expand.setAttribute('aria-pressed', String(expanded));
  });
  newChat.addEventListener('click', () => {
    resetConversation(window.classKruAiDeveloper ? activeBriefVersion : null);
    addMessage('assistant', 'เริ่มบทสนทนาใหม่ได้เลยค่ะ ความชอบที่บันทึกไว้ยังใช้ได้', { kind: 'system', persist: false });
    input.focus();
  });
  clearChat?.addEventListener('click', () => {
    if (!clearDialog) return;
    clearDialog.hidden = false;
    clearCancel?.focus();
  });
  function closeClearDialog() {
    if (clearDialog) clearDialog.hidden = true;
    clearChat?.focus();
  }
  clearCancel?.addEventListener('click', closeClearDialog);
  clearConfirm?.addEventListener('click', () => {
    // Abort first so a late response or navigation cannot repopulate this chat.
    cancelActiveTurn('reset');
    conversationEpoch++;
    conversationResetGeneration++;
    history = [];
    historyElement.replaceChildren();
    if (starters) starters.hidden = false;
    conversationId = newConversationId();
    continuationToken = null;
    lastReadIntent = null;
    transientRoomContext = null;
    pendingToolTurn = null;
    guidedMenu = null;
    conversationTokenTotal = 0;
    providerDiagnostic = null;
    renderTokenTotal();
    // The saved recent transcript is the current chat; preferences stay intact.
    const previousRecent = memory.recent;
    memory.recent = [];
    const saved = persistMemory();
    if (!saved) memory.recent = previousRecent;
    ClassKruAiActions.hideGuide();
    status(saved ? 'ล้างแชตปัจจุบันแล้วค่ะ ความชอบที่บันทึกไว้ยังอยู่'
      : 'ล้างแชตบนหน้าจอแล้วค่ะ แต่ยังลบประวัติที่บันทึกไว้ไม่ได้', !saved);
    closeClearDialog();
    input.focus();
  });
  memoryOpen.addEventListener('click', async () => {
    memoryDialog.hidden = false;
    await readIdentity();
    renderMemoryDialog();
    memoryPreferencesInput.focus();
  });
  memoryClose.addEventListener('click', () => { memoryDialog.hidden = true; memoryOpen.focus(); });
  memoryDialog.addEventListener('click', event => { if (event.target === memoryDialog) memoryDialog.hidden = true; });
  memorySave.addEventListener('click', saveEditedPreferences);
  memoryClearRecent.addEventListener('click', clearRecentMemory);
  memoryDelete.addEventListener('click', deleteAllMemory);
  document.getElementById('ck-ai-close').addEventListener('click', () => {
    memoryDialog.hidden = true;
    ClassKruAiActions.hideGuide();
    setPanelOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab' && clearDialog && !clearDialog.hidden) {
      if (event.shiftKey && document.activeElement === clearCancel) { event.preventDefault(); clearConfirm?.focus(); }
      else if (!event.shiftKey && document.activeElement === clearConfirm) { event.preventDefault(); clearCancel?.focus(); }
      return;
    }
    if (event.key === 'Escape' && clearDialog && !clearDialog.hidden) {
      event.preventDefault?.();
      closeClearDialog();
      return;
    }
    if (event.key === 'Escape' && !memoryDialog.hidden) {
      memoryDialog.hidden = true;
      memoryOpen.focus();
      return;
    }
    if (event.key === 'Escape' && !panel.hidden) {
      ClassKruAiActions.hideGuide();
      setPanelOpen(false);
    }
  });

  window.openClassKruAi = function () {
    let disabled = false;
    try { disabled = localStorage.getItem('classkru-ai-navigation-enabled') === '0'; } catch (_) {}
    if (disabled) {
      if (typeof showToast === 'function') showToast('ClassKru AI ปิดใช้งานอยู่', 'info');
      return;
    }
    setPanelOpen(true);
    if (!history.length) addMessage('assistant', 'สวัสดีค่ะ บอกได้เลยว่าอยากทำอะไรใน ClassKru ฉันจะช่วยพาไปและชี้ตำแหน่งให้', { kind: 'system', persist: false });
    void readIdentity();
  };

  window.toggleClassKruAi = function () {
    if (panel.hidden) window.openClassKruAi();
    else {
      ClassKruAiActions.hideGuide();
      setPanelOpen(false, { focus: false });
    }
  };
  launcher?.setAttribute('aria-expanded', String(!panel.hidden));
  launcher?.setAttribute('aria-controls', 'ck-ai-panel');

  function registerAuthState() {
    const client = typeof supabaseClient !== 'undefined' ? supabaseClient : null;
    client?.auth?.onAuthStateChange?.((_event, session) => {
      const owner = ownerSnapshot();
      adoptIdentity(session?.user?.id || null, owner.available ? owner.ownerId : null);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', registerAuthState, { once: true });
  else registerAuthState();
})();
