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

  let history = [];
  let identityUserId = null;
  let observedStorageOwner = null;
  let identityEpoch = 0;
  let memory = emptyMemory();
  let memoryStorageAvailable = true;
  let busy = false;
  let composerRevision = 0;
  let activeBriefVersion = null;
  let conversationId = null;
  let conversationTokenTotal = 0;
  let memoryLoadWarning = '';

  function emptyMemory() { return { recent: [], preferences: [] }; }

  function renderTokenTotal() {
    const tokenTotalElement = document.getElementById('ck-ai-token-total');
    if (!tokenTotalElement) return;
    const isDeveloper = Boolean(window.classKruAiDeveloper);
    tokenTotalElement.hidden = !isDeveloper;
    if (!isDeveloper) return;
    const formattedTotal = conversationTokenTotal.toLocaleString('en-US');
    tokenTotalElement.textContent = `โทเคนรวม ${formattedTotal}`;
    tokenTotalElement.title = `ยอดรวม input และ output tokens ตาม API ในบทสนทนานี้ · ${formattedTotal} tokens`;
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
    const text = document.createElement('p');
    text.textContent = content;
    bubble.appendChild(text);
    if (choices.length) {
      const group = document.createElement('div');
      group.className = 'ck-ai-message-choices';
      choices.slice(0, 13).forEach(choice => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = choice.label;
        button.addEventListener('click', () => { void runLocalChoice(choice); });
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
    renderBubble(role, value, options.choices || []);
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
    historyElement.replaceChildren();
    conversationId = null;
    conversationTokenTotal = 0;
    renderTokenTotal();
    memory.recent.forEach(item => addMessage(item.role, item.content, { kind: 'conversation', persist: false }));
  }

  function adoptIdentity(userId, storageOwner) {
    if (identityUserId === userId && observedStorageOwner === storageOwner) return;
    identityUserId = userId || null;
    observedStorageOwner = storageOwner || '';
    identityEpoch++;
    history = [];
    historyElement.replaceChildren();
    conversationTokenTotal = 0;
    renderTokenTotal();
    conversationId = null;
    memory = identityUserId && observedStorageOwner === identityUserId ? loadMemory(identityUserId) : emptyMemory();
    if (identityUserId && observedStorageOwner === identityUserId) restoreConversation();
    if (!panel.hidden && history.length === 0) addMessage('assistant', 'สวัสดีค่ะ บอกได้เลยว่าอยากทำอะไรใน ClassKru ฉันจะช่วยพาไปและชี้ตำแหน่งให้', { kind: 'system', persist: false });
    if (!memoryDialog.hidden) renderMemoryDialog();
  }

  async function readIdentity() {
    let session = null;
    try {
      const client = typeof supabaseClient !== 'undefined' ? supabaseClient : null;
      const result = await client?.auth?.getSession();
      session = result?.data?.session || null;
    } catch (_) {}
    const userId = String(session?.user?.id || '').trim() || null;
    const owner = ownerSnapshot();
    adoptIdentity(userId, owner.available ? owner.ownerId : null);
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
    return `${context.screen}:${classId}`;
  }

  async function identityStillCurrent(identity, expectedContext = null) {
    const current = await readIdentity();
    return identityIsReady(current) && current.userId === identity.userId && current.epoch === identity.epoch
      && (!expectedContext || contextFingerprint() === expectedContext);
  }

  function resetConversation(version = null, message = 'เริ่มบทสนทนาใหม่แล้ว ความชอบที่บันทึกไว้ยังอยู่ค่ะ') {
    history = [];
    conversationTokenTotal = 0;
    renderTokenTotal();
    historyElement.replaceChildren();
    activeBriefVersion = version;
    conversationId = newConversationId();
    memory.recent = [];
    persistMemory();
    status(message);
    ClassKruAiActions.hideGuide();
  }

  function setPreferenceFromMessage(text) {
    const match = String(text || '').trim().match(/^(?:จำไว้ว่า|โปรดจำว่า|จดจำว่า)\s*(.{1,100})$/u);
    if (!match) return null;
    const value = validPreference(match[1]);
    if (!value) return { handled: true, reply: 'ความจำเก็บได้เฉพาะความชอบสั้น ๆ เช่น “จำไว้ว่าชอบตอบสั้น” และไม่เก็บข้อมูลนักเรียนหรือคะแนนค่ะ', saved: false };
    if (!memory.preferences.includes(value) && memory.preferences.length >= MAX_PREFERENCES) {
      return { handled: true, reply: 'ความจำมีได้ไม่เกิน 3 ข้อค่ะ เปิด “ความจำ” เพื่อลบหรือแก้รายการเดิมก่อน', saved: false };
    }
    memory.preferences = sanitizePreferences([...memory.preferences, value]);
    const saved = persistMemory();
    return { handled: true, reply: saved ? `จำความชอบ “${value}” ไว้ในเบราว์เซอร์ของบัญชีนี้แล้วค่ะ` : 'ความชอบนี้ใช้ได้ในแชตนี้ แต่เบราว์เซอร์บันทึกถาวรไม่ได้ค่ะ', saved };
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
    memoryStorageAvailable = true;
    memory = emptyMemory();
    history = [];
    historyElement.replaceChildren();
    conversationId = newConversationId();
    conversationTokenTotal = 0;
    renderTokenTotal();
    renderMemoryDialog();
    updateMemoryStatus('ลบความจำของบัญชีนี้แล้ว');
  }

  async function runLocalChoice(choice) {
    if (busy || typeof choice?.run !== 'function') return;
    busy = true;
    sendButton.disabled = true;
    try {
      const identity = await readIdentity();
      if (!identityIsReady(identity)) throw new Error('กำลังเตรียมข้อมูลบัญชีนี้ กรุณารอสักครู่แล้วลองใหม่');
      addMessage('user', choice.label, { kind: 'live-data', persist: false });
      const result = await choice.run();
      if (!await identityStillCurrent(identity)) { status('บัญชีเปลี่ยนระหว่างประมวลผล จึงไม่แสดงผลเดิมค่ะ', true); return; }
      if (result?.navigation && !await verifyNavigation(result.navigation)) {
        addMessage('assistant', 'หน้าจอหรือห้องเปลี่ยนก่อนยืนยันการนำทางค่ะ กรุณาส่งคำสั่งอีกครั้ง', { kind: 'live-data', persist: false });
        status('ไม่ได้ยืนยันปลายทางตามที่เลือก', true);
        return;
      }
      addMessage('assistant', result?.reply || 'ยังตอบรายการที่เลือกไม่ได้ค่ะ', { kind: 'live-data', persist: false });
      if (result?.navigation) minimizeAfterNavigation();
      status('');
    } catch (error) {
      status(error.message || 'เลือกข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง', true);
    } finally {
      busy = false;
      sendButton.disabled = false;
    }
  }

  async function verifyNavigation(result) {
    const context = ClassKruAiActions.context();
    const classId = ClassKruAiActions.currentClassId?.() || null;
    return context.screen === result.screen && (!result.classId || classId === result.classId);
  }

  function minimizeAfterNavigation() {
    if (matchMedia('(max-width: 768px)').matches) {
      panel.classList.add('is-minimized');
      minimize.setAttribute('aria-label', 'ขยายแผงสนทนา');
    }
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
      ? `${message} หากต้องการนำทาง ลองสั่งตรง ๆ เช่น “เปิดตารางสอน” หรือ “เปิดช่วยเหลือ” ได้ค่ะ`
      : message;
  }

  async function send(message) {
    const text = String(message || '').trim();
    if (busy || !text || text.length > 1000) return;
    const submittedValue = input.value;
    const submittedRevision = composerRevision;
    const clearSubmittedValue = submittedValue.trim() === text;
    if (clearSubmittedValue) input.value = '';
    const restoreSubmittedValue = () => {
      if (clearSubmittedValue && composerRevision === submittedRevision && !input.value) input.value = submittedValue;
    };
    const previousHistory = history.filter(item => item.kind === 'conversation').slice(-8)
      .map(({ role, content }) => ({ role, content }));
    busy = true;
    sendButton.disabled = true;
    status('กำลังประมวลผล…');
    try {
      const identity = await readIdentity();
      if (!identity.token || !identity.userId) {
        addMessage('user', text, { kind: 'live-data', persist: false });
        throw new Error('กรุณาเข้าสู่ระบบใหม่');
      }
      if (!identity.storageAvailable || identity.ownerId !== identity.userId) {
        addMessage('user', text, { kind: 'live-data', persist: false });
        throw new Error('กำลังเตรียมข้อมูลบัญชีนี้ ยังไม่ส่งข้อความจนกว่าจะยืนยันเจ้าของข้อมูลได้');
      }

      const preferenceRequest = setPreferenceFromMessage(text);
      if (preferenceRequest) {
        addMessage('user', text, { kind: 'memory-control', persist: false });
        addMessage('assistant', preferenceRequest.reply, { kind: 'memory-control', persist: false });
        if (!preferenceRequest.saved) restoreSubmittedValue();
        status(preferenceRequest.saved ? 'บันทึกความจำแล้ว' : 'ไม่ได้บันทึกความจำ', !preferenceRequest.saved);
        return;
      }

      const local = ClassKruAiActions.handleLocal(text, identity.userId);
      if (local.handled) {
        addMessage('user', text, { kind: 'live-data', persist: false });
        if (local.pending) {
          const answer = await ClassKruAiActions.finish(local.pending);
          if (!await identityStillCurrent(identity)) { status('บัญชีเปลี่ยนระหว่างประมวลผล จึงไม่แสดงผลเดิมค่ะ', true); return; }
          if (answer?.navigation && !await verifyNavigation(answer.navigation)) {
            addMessage('assistant', 'ห้องหรือหน้าจอเปลี่ยนก่อนยืนยันการนำทางค่ะ กรุณาส่งคำสั่งอีกครั้ง', { kind: 'live-data', persist: false });
            restoreSubmittedValue();
            status('ไม่ได้ยืนยันปลายทางตามที่ขอ', true);
            return;
          }
          addMessage('assistant', answer?.reply || 'ยังตอบจากข้อมูลที่โหลดไม่ได้ค่ะ', { kind: 'live-data', persist: false });
          if (answer?.navigation) minimizeAfterNavigation();
        } else {
          const choices = (local.options || []).map(option => ({ label: option.label, run: option.run }));
          addMessage('assistant', local.reply || 'เลือกขอบเขตข้อมูลที่ต้องการค่ะ', { kind: 'live-data', persist: false, choices });
        }
        status('');
        return;
      }

      addMessage('user', text, { kind: 'conversation' });
      const context = ClassKruAiActions.context();
      const contextAtRequest = contextFingerprint();
      const routingContextAtRequest = { screen: context.screen, classId: ClassKruAiActions.currentClassId?.() || null };
      const response = await fetch('/api/ai/navigation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${identity.token}` },
        body: JSON.stringify({ message: text, context: { ...context, preferences: sanitizePreferences(memory.preferences) }, history: previousHistory,
          ...(activeBriefVersion ? { briefVersion: activeBriefVersion } : {}), ...(conversationId ? { conversationId } : {}) }),
        signal: AbortSignal.timeout(25000)
      });
      const result = await response.json().catch(() => ({}));
      if (!await identityStillCurrent(identity, contextAtRequest)) {
        status('บัญชีหรือห้องเรียนเปลี่ยนระหว่างประมวลผล จึงทิ้งคำตอบเดิมค่ะ', true);
        return;
      }
      if (!response.ok) {
        if (['active_version_changed', 'brief_version_changed'].includes(result.error)) {
          resetConversation(window.classKruAiDeveloper ? window.classKruAiBriefVersion : null);
        }
        throw new Error(providerError(result));
      }
      if (typeof result.reply !== 'string' || !result.reply.trim()) throw new Error('คำตอบจากผู้ช่วยไม่ถูกต้อง');
      activeBriefVersion = result.briefVersion || activeBriefVersion;
      conversationId = result.conversationId || conversationId;
      addTokenUsage(result.tokenUsage);
      if (result.action) {
        const outcome = await ClassKruAiActions.execute(result.action, {
          classId: routingContextAtRequest.classId,
          expectedContext: routingContextAtRequest,
          userId: identity.userId
        });
        if (!await identityStillCurrent(identity)) {
          status('บัญชีหรือห้องเรียนเปลี่ยนระหว่างนำทาง จึงไม่ยืนยันผลเดิมค่ะ', true);
          return;
        }
        if (window.classKruAiDeveloper) {
          void fetch('/api/ai/navigation', {
            method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${identity.token}` },
            body: JSON.stringify({ event: 'execution', action: result.action.target, result: outcome.ok ? 'navigated' : 'blocked', requestId: result.requestId, briefVersion: result.briefVersion })
          }).catch(() => {});
        }
        if (!outcome.ok) {
          addMessage('assistant', outcome.reason === 'class_required' ? 'กรุณาเปิดห้องเรียนที่ต้องการก่อน แล้วค่อยสั่งนำทางค่ะ' : 'ยังเปิดหน้าที่แนะนำไม่ได้ค่ะ ลองส่งคำสั่งอีกครั้ง', { kind: 'conversation' });
          restoreSubmittedValue();
          status(outcome.reason === 'class_required' ? 'กรุณาเลือกห้องเรียนก่อน' : 'นำทางไม่สำเร็จ', true);
          return;
        }
        addMessage('assistant', result.reply.slice(0, 1500), { kind: 'conversation' });
        minimizeAfterNavigation();
        status(outcome.guided ? 'เน้นตำแหน่งที่เกี่ยวข้องแล้ว' : 'เปิดหน้าที่แนะนำแล้ว');
      } else {
        addMessage('assistant', result.reply.slice(0, 1500), { kind: 'conversation' });
        status('');
      }
    } catch (error) {
      restoreSubmittedValue();
      const message = error.name === 'TimeoutError' ? 'การตอบกลับใช้เวลานานเกินไป กรุณาลองอีกครั้ง' : error.message || 'เชื่อมต่อผู้ช่วยไม่ได้';
      status(message, true);
    } finally {
      busy = false;
      sendButton.disabled = false;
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

  input.addEventListener('input', () => { composerRevision += 1; });
  form.addEventListener('submit', event => { event.preventDefault(); void send(input.value); });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send(input.value); }
  });
  starters.addEventListener('click', event => {
    const prompt = event.target.closest('[data-prompt]')?.dataset.prompt;
    if (prompt) void send(prompt);
  });
  minimize.addEventListener('click', () => {
    const minimized = panel.classList.toggle('is-minimized');
    minimize.setAttribute('aria-label', minimized ? 'ขยายแผงสนทนา' : 'ย่อแผงสนทนา');
    if (!minimized) input.focus();
  });
  expand.addEventListener('click', () => {
    const expanded = panel.classList.toggle('is-expanded');
    expand.setAttribute('aria-label', expanded ? 'ลดขนาดแผงสนทนา' : 'ขยายแผงสนทนา');
  });
  newChat.addEventListener('click', () => {
    resetConversation(window.classKruAiDeveloper ? activeBriefVersion : null);
    addMessage('assistant', 'เริ่มบทสนทนาใหม่ได้เลยค่ะ ความชอบที่บันทึกไว้ยังใช้ได้', { kind: 'system', persist: false });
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
    panel.hidden = true;
    ClassKruAiActions.hideGuide();
    document.getElementById('classkru-ai-launcher')?.focus();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !memoryDialog.hidden) {
      memoryDialog.hidden = true;
      memoryOpen.focus();
      return;
    }
    if (event.key === 'Escape' && !panel.hidden) {
      ClassKruAiActions.hideGuide();
      panel.hidden = true;
    }
  });

  window.openClassKruAi = function () {
    let disabled = false;
    try { disabled = localStorage.getItem('classkru-ai-navigation-enabled') === '0'; } catch (_) {}
    if (disabled) {
      if (typeof showToast === 'function') showToast('ClassKru AI ปิดใช้งานอยู่', 'info');
      return;
    }
    panel.hidden = false;
    panel.classList.remove('is-minimized');
    minimize.setAttribute('aria-label', 'ย่อแผงสนทนา');
    if (!history.length) addMessage('assistant', 'สวัสดีค่ะ บอกได้เลยว่าอยากทำอะไรใน ClassKru ฉันจะช่วยพาไปและชี้ตำแหน่งให้', { kind: 'system', persist: false });
    void readIdentity();
    input.focus();
  };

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
