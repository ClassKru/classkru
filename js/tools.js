// ==================== เครื่องมือช่วยสอน (Teaching Tools Hub) ====================
// ฮับแบบ registry — เพิ่มเครื่องมือใหม่ = push เข้า TEACHING_TOOLS + เขียน handler (status:'ready')
// ไม่ต้องแตะโครง ฮับ render กริดจากลิสต์เอง (ดู OWNERSHIP.md — ไฟล์นี้เพิ่มเครื่องมือได้อิสระ)

const TEACHING_TOOLS = [
  { id:'random-name',   name:'สุ่มรายชื่อ',  desc:'สุ่มผู้ตอบคำถาม',   icon:'hgi-shuffle',        tint:'green',  status:'ready', open: openRandomNameTool },
  { id:'random-group',  name:'สุ่มจับกลุ่ม',  desc:'แบ่งกลุ่มอัตโนมัติ', icon:'hgi-user-group',     tint:'blue',   status:'ready', open: openRandomGroupTool },
  { id:'countdown',     name:'นับถอยหลัง',   desc:'ตั้งเวลากิจกรรม',    icon:'hgi-alarm-clock',    tint:'coral',  status:'ready', open: openCountdownTool },
  { id:'timer',         name:'จับเวลา',      desc:'จับเวลาเดินหน้า',    icon:'hgi-timer-02',       tint:'amber',  status:'ready', open: openTimerTool },
  { id:'random-number', name:'สุ่มตัวเลข',    desc:'สุ่มเลข / หัวข้อ',   icon:'hgi-dice-faces-05',  tint:'purple', status:'ready', open: openRandomNumberTool },
];

let teachingToolsYear = null;
let teachingToolsCategory = 'all';

const TOOLBOX_SHORTCUTS = [
  { id:'checkin', name:'เช็คชื่อปกติ', desc:'เปิดเช็คชื่อห้องที่เลือก', category:'checking', icon:'check' },
  { id:'checkin-qr', name:'เช็คชื่อ QR แบบด่วน', desc:'สแกนเพื่อเช็คชื่อโดยไม่ต้องตอบคำถาม', category:'checking', icon:'qr' },
  { id:'checkin-questions', name:'เช็คชื่อ QR แบบตอบคำถาม', desc:'ให้นักเรียนตอบคำถามพร้อมเช็คชื่อ', category:'checking', icon:'qr' },
  { id:'scores', name:'กรอกคะแนน', desc:'เปิดสมุดคะแนนรายห้อง', category:'checking', icon:'score' },
  { id:'qr-notebook', name:'ตรวจสมุดด้วย QR', desc:'ให้คะแนนหรือรับงานต่อเนื่อง', category:'checking', icon:'qr' },
  { id:'sticker-qr', name:'พิมพ์สติกเกอร์ QR', desc:'เลือกนักเรียนเพื่อพิมพ์สติกเกอร์ A4', category:'printing', icon:'print' },
  { id:'qr-score', name:'ตรวจงานด้วย QR', desc:'เปิดตัวเลือกงานสำหรับสแกน', category:'checking', icon:'qr' },
  { id:'print-qr', name:'พิมพ์ QR นักเรียน', desc:'เปิดหน้าพิมพ์บัตร QR', category:'printing', icon:'print' },
  { id:'report', name:'รายงานการเข้าเรียน', desc:'ดูรายงานของห้องที่เลือก', category:'reports', icon:'report' },
  { id:'score-report', name:'สรุปคะแนน', desc:'เปิดสรุปผลคะแนนรายห้อง', category:'reports', icon:'report' }
];
const TOOLBOX_CATEGORIES = [
  ['all','ทั้งหมด'], ['classroom','กิจกรรมหน้าชั้น'], ['checking','เช็คชื่อและคะแนน'],
  ['printing','พิมพ์'], ['reports','รายงาน']
];
function toolboxIcon(name) {
  const paths = {
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
    check:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
    qr:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4v4h-7v-4m7-3v3"/>',
    score:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h4"/>',
    print:'<path d="M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7zM16 11h1"/>',
    report:'<path d="M5 3h10l4 4v14H5zM15 3v5h4M8 17v-3m4 3v-6m4 6v-4"/>',
    search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>'
  };
  if (paths[name]) return '<svg class="ck-ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + paths[name] + '</svg>';
  const extra = {
    'hgi-magic-wand-01': 'tools', 'hgi-cancel-01': 'close'
  };
  if (name === 'hgi-maximize-01') return '<svg class="ck-ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/></svg>';
  if (name === 'hgi-shuffle') return '<svg class="ck-ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 4-3 5-5m2-4c2-3 3-3 5-3h3m-4-4 4 4-4 4"/></svg>';
  return extra[name] && typeof navigationToolIcon === 'function' ? navigationToolIcon(extra[name]) : ckUiIcon(name);
}
function toolboxItems() {
  return [...TEACHING_TOOLS.map(t => ({ ...t, category:'classroom' })), ...TOOLBOX_SHORTCUTS];
}
function toolboxClass() {
  return (appState.classes || []).find(c => c.id === swipeClassId) || null;
}
// Original illustrations, drawn locally for the toolbox cards.
function toolboxArt(id) {
  const shapes = {
    'random-name':'<rect x="37" y="22" width="65" height="49" rx="7" fill="#fff5ce"/><path d="M49 36h35m-35 10h27m-27 10h19"/><circle cx="111" cy="47" r="15" fill="#72c9ae"/><path d="m103 47 6 6 10-13"/>',
    'random-group':'<circle cx="53" cy="34" r="11" fill="#ffb980"/><circle cx="104" cy="34" r="11" fill="#9ebcf2"/><path d="M33 66q0-23 20-23t20 23z" fill="#f2a36d"/><path d="M84 66q0-23 20-23t20 23z" fill="#8ca9e6"/><path d="M73 24l8-5 8 5"/>',
    countdown:'<circle cx="80" cy="48" r="29" fill="#ffbd91"/><circle cx="80" cy="48" r="22" fill="#fff4d9"/><path d="M80 32v17l12 7M71 13h18m-9 0v6"/>',
    timer:'<circle cx="80" cy="48" r="29" fill="#9ac7f2"/><circle cx="80" cy="48" r="22" fill="#eaf6ff"/><path d="M80 32v16l-10 8M72 12h16m-8 0v7m24 7 5-5"/>',
    'random-number':'<g transform="rotate(-12 70 45)"><rect x="43" y="20" width="53" height="53" rx="10" fill="#bc9de9"/><g fill="#554276"><circle cx="55" cy="32" r="3"/><circle cx="84" cy="61" r="3"/><circle cx="70" cy="46" r="3"/></g></g><path d="m110 29 5-8m-1 20 9-3"/>',
    checkin:'<rect x="48" y="17" width="62" height="58" rx="8" fill="#9bd6bf"/><rect x="63" y="12" width="31" height="12" rx="4" fill="#ffe1a0"/><path d="m59 47 9 9 21-22m-30 32h35"/>',
    'checkin-qr':'<rect x="46" y="14" width="68" height="61" rx="9" fill="#fff4d9"/><path d="M56 25h15v15H56zM89 25h15v15H89zM56 49h15v15H56zM87 49h8v8h9v7H87z" fill="#75b9a3"/>',
    'checkin-questions':'<path d="M43 20h64q8 0 8 8v28q0 8-8 8H76L59 76V64H43q-8 0-8-8V28q0-8 8-8z" fill="#b8a6e9"/><path d="M67 35q3-10 13-8t8 11q-1 4-8 8v4m0 6h.1"/>',
    scores:'<rect x="46" y="16" width="67" height="59" rx="7" fill="#a3c8f0"/><path d="M60 30h39m-39 12h39m-39 12h21m-21 11h32"/>',
    'qr-notebook':'<rect x="46" y="16" width="65" height="58" rx="8" fill="#a8d7bf"/><path d="M56 28h15v15H56zM85 28h15v15H85zM56 51h15v15H56zM85 51h15v15H85z"/>',
    'sticker-qr':'<rect x="45" y="15" width="70" height="61" rx="6" fill="#ffe0a1"/><path d="M56 26h17v17H56zM84 26h19v17H84zM56 51h17v16H56zM84 51h19v16H84z"/>',
    'qr-score':'<rect x="42" y="18" width="64" height="56" rx="7" fill="#c9b0ef"/><path d="M51 27h14v14H51zM80 27h14v14H80zM51 49h14v14H51zM79 50h14v13H79z"/><path d="m106 43 9 8-17 19-8 2 2-9z" fill="#ffc781"/>',
    'print-qr':'<rect x="55" y="13" width="48" height="26" rx="3" fill="#fff4d9"/><rect x="39" y="32" width="80" height="32" rx="7" fill="#9bc7e6"/><rect x="52" y="51" width="54" height="24" rx="3" fill="#fff4d9"/><path d="M61 60h36m-36 7h23"/>',
    report:'<path d="M48 15h48l16 16v44H48z" fill="#ffe0a1"/><path d="M95 15v17h17M60 62V49h9v13m5 0V39h9v23m5 0V46h9v16"/>',
    'score-report':'<rect x="43" y="18" width="72" height="57" rx="8" fill="#a8d7bf"/><path d="m55 58 15-15 11 8 22-25m-11 0h11v11M55 66h48"/>'
  };
  return '<svg class="tb-art" viewBox="0 0 160 88" aria-hidden="true" focusable="false"><g fill="none" stroke="#435268" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M24 30l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#ffc66d" stroke="none"/><circle cx="132" cy="57" r="3" fill="#f49d79" stroke="none"/>' +
    (shapes[id] || shapes.report) + '</g></svg>';
}
function teachingToolCardsHtml() {
  const items = toolboxItems().filter(t =>
    teachingToolsCategory === 'all' || t.category === teachingToolsCategory);
  return items.length ? items.map(t => `<article class="tb-card" data-tb-kind="${t.category}" data-tb-id="${t.id}">
      <button type="button" class="tb-card-open" data-tb-open="${t.id}">
        <span class="tb-illustration">${toolboxArt(t.id)}</span>
        <span class="tb-card-copy"><strong>${t.id === 'checkin-questions' ? 'เช็คชื่อ QR แบบตอบ<span class="tb-nowrap">คำถาม</span>' : t.name}</strong><small>${t.desc}</small></span>
      </button></article>`).join('') : '<p class="tb-empty">ไม่พบเครื่องมือในหมวดนี้</p>';
}
function renderToolboxCards() {
  const grid = document.getElementById('teaching-tools-grid');
  if (grid) grid.innerHTML = teachingToolCardsHtml();
}
function bindToolbox() {
  const root = document.getElementById('web-screen-tools');
  if (!root || root.dataset.tbBound) return;
  root.dataset.tbBound = '1';
  root.addEventListener('click', e => {
    const open = e.target.closest('[data-tb-open]');
    const cat = e.target.closest('[data-tb-category]');
    if (open) runTool(open.dataset.tbOpen);
    else if (cat) {
      teachingToolsCategory = cat.dataset.tbCategory;
      root.querySelectorAll('[data-tb-category]').forEach(b => b.setAttribute('aria-pressed', String(b === cat)));
      renderToolboxCards();
    }
  });
}
function renderTeachingToolsPage() {
  const yearSelect = document.getElementById('teaching-tools-year');
  const classSelect = document.getElementById('teaching-tools-class');
  if (!yearSelect || !classSelect) return;
  const classes = Array.isArray(appState.classes) ? appState.classes : [];
  const current = toolboxClass();
  const years = [...new Set(classes.map(getClassAcademicYear))].sort((a, b) => b - a);
  if (teachingToolsYear === null || !years.includes(Number(teachingToolsYear)) || (current && getClassAcademicYear(current) !== Number(teachingToolsYear)))
    teachingToolsYear = String(current ? getClassAcademicYear(current) : years[0] || getCurrentThaiAcademicYear());
  yearSelect.innerHTML = years.length ? years.map(y => `<option value="${y}">${y}</option>`).join('')
    : `<option value="${teachingToolsYear}">${teachingToolsYear}</option>`;
  yearSelect.value = teachingToolsYear;
  const available = classes.filter(c => getClassAcademicYear(c) === Number(teachingToolsYear));
  if (!available.some(c => c.id === swipeClassId)) swipeClassId = available[0]?.id || null;
  classSelect.innerHTML = available.length ? available.map(c => `<option value="${_tlEsc(c.id)}">${_tlEsc(c.subject)} · ${_tlEsc(c.className)}</option>`).join('')
    : '<option value="">ยังไม่มีห้องเรียนในปีนี้</option>';
  classSelect.value = swipeClassId || '';
  classSelect.disabled = !available.length;
  setTeachingToolsClass(swipeClassId || '', false);
  bindToolbox(); renderToolboxCards();
}
function setTeachingToolsYear(year) {
  teachingToolsYear = year; swipeClassId = null; renderTeachingToolsPage();
}
function setTeachingToolsClass(classId, updateSelect = true) {
  const c = (appState.classes || []).find(x => x.id === classId && getClassAcademicYear(x) === Number(teachingToolsYear)) || null;
  swipeClassId = c?.id || null;
  swipeResults = c ? { ...((c.attendance || {})[getTodayString()] || {}) } : {};
  if (updateSelect) { const select = document.getElementById('teaching-tools-class'); if (select) select.value = swipeClassId || ''; }
}

// ---------- Hub ----------
function openToolsHub() {
  let ov = document.getElementById('tools-hub-overlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'tools-hub-overlay';
    ov.className = 'modal-overlay';
    ov.style.zIndex = '9500';
    ov.onclick = (e) => { if (e.target === ov) closeToolsHub(); };
    document.body.appendChild(ov);
  }
  const cards = TEACHING_TOOLS.map(t => `<button class="tool-card ready" onclick="runTool('${t.id}')">${toolboxIcon(t.icon)} ${t.name}</button>`).join('');
  ov.innerHTML = `<div class="bottom-sheet tools-hub-sheet">
      <div class="modal-header">
        <h3>${toolboxIcon('hgi-magic-wand-01')} กล่องเครื่องมือครู</h3>
        <button type="button" class="btn btn-text" onclick="closeToolsHub()" aria-label="ปิด">${toolboxIcon('hgi-cancel-01')}</button>
      </div>
      <p class="tools-hub-sub">เลือกเครื่องมือมาใช้หน้าชั้นได้ทันที</p>
      <div class="tools-grid">${cards}</div>
      <p class="tools-hub-foot">เพิ่มเครื่องมือใหม่ได้เรื่อยๆ</p>
    </div>`;
  ov.classList.add('show');
}
function closeToolsHub() {
  const ov = document.getElementById('tools-hub-overlay');
  if (ov) ov.classList.remove('show');
}
function runTool(id) {
  const item = toolboxItems().find(t => t.id === id);
  if (!item) return;
  const c = toolboxClass();
  if (!c && (item.category !== 'classroom' || ['random-name','random-group'].includes(id))) {
    showToast('กรุณาเลือกห้องเรียนก่อน', 'warning'); return;
  }
  closeToolsHub();
  const actions = {
    'checkin': () => navigateToWebScreen('checkin', c.id),
    'checkin-questions': () => { navigateToWebScreen('checkin', c.id); openAttendanceActivity(); },
    'checkin-qr': () => { openQrAttendanceTeacher(c.id); },
    'scores': () => navigateToWebScreen('scores', c.id),
    'qr-notebook': () => openQrNotebook(c.id),
    'sticker-qr': () => openQrStickerSheet(c.id),
    'qr-score': () => openQrScoreScanner(c.id),
    'print-qr': () => openStudentQrCards(c.id),
    'report': () => navigateToWebScreen('reports', c.id),
    'score-report': () => { navigateToWebScreen('scores', c.id); setScoreWorkspaceMode('report-summary', c.id); }
  };
  if (item.open) item.open();
  else actions[id]?.();

}

// ---------- เครื่องมือ: สุ่มรายชื่อ ----------
let _rnMode = 'all';   // 'all' | 'present'
let _rnUsed = [];      // id ที่สุ่มไปแล้ว (โหมดสุ่มไม่ซ้ำ)

function _rnClass() { return appState.classes.find(x => x.id === swipeClassId) || null; }
// สีประจำตัวนักเรียน = พาเลตต์ avatar เดิม (MSC_AV ใน scores.js) ไล่ตามลำดับคนในห้อง
// → คนเดียวกันได้สีเดิมทุกหน้าทั้งแอป ไม่ใช่สุ่มใหม่ทุกครั้ง
function _rnColor(s) {
  const pal = (typeof MSC_AV !== 'undefined' && MSC_AV.length) ? MSC_AV : [['#e1f5ee', '#0f6e56']];
  const c = _rnClass();
  const idx = (c && c.students) ? c.students.findIndex(x => x.id === s.id) : 0;
  const p = pal[(idx < 0 ? 0 : idx) % pal.length];
  return { bg: p[0], fg: p[1] };
}
function _rnIsPresent(s) { const st = swipeResults[s.id]; return st === 'present' || st === 'late'; }
function _rnPool() {
  const c = _rnClass();
  if (!c || !c.students) return [];
  return _rnMode === 'present' ? c.students.filter(_rnIsPresent) : c.students.slice();
}

function openRandomNameTool() {
  const c = _rnClass();
  if (!c || !c.students || c.students.length === 0) { showToast('ยังไม่มีรายชื่อนักเรียนในห้องนี้'); return; }
  _rnMode = 'all'; _rnUsed = [];
  let ov = document.getElementById('random-name-overlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'random-name-overlay';
    ov.className = 'modal-overlay';
    ov.style.zIndex = '9600';
    ov.onclick = (e) => { if (e.target === ov) closeRandomName(); };
    document.body.appendChild(ov);
  }
  ov.innerHTML = `<div class="rn-fullscreen">
      ${_tlStageBtn()}
      <button class="rn-close" onclick="closeRandomName()" aria-label="ปิด">${toolboxIcon('hgi-cancel-01')}</button>
      <div class="rn-seg-wrap">
        <button class="rn-seg on" data-mode="all" onclick="_rnSetMode('all')">ทั้งห้อง <b id="rn-count-all">0</b></button>
        <button class="rn-seg" data-mode="present" onclick="_rnSetMode('present')">เฉพาะคนมา <b id="rn-count-present">0</b></button>
      </div>
      <div class="rn-stage">
        <div class="rn-reveal-no" id="rn-reveal-no">–</div>
        <div class="rn-reveal-name" id="rn-reveal-name">กดสุ่มเลย</div>
        <div class="rn-reveal-full" id="rn-reveal-full"></div>
        <div class="rn-hint" id="rn-hint">เลขที่ · ชื่อ จะเด้งขึ้นตรงนี้</div>
      </div>
      <div class="rn-controls">
        <button class="rn-spin" id="rn-spin" onclick="_rnSpin()">${toolboxIcon('hgi-shuffle')} สุ่ม</button>
        <label class="rn-nodup-row"><input type="checkbox" id="rn-nodup" checked> สุ่มไม่ซ้ำ (จนครบห้องแล้วเริ่มใหม่)</label>
      </div>
    </div>`;
  ov.classList.add('show');
  _rnRenderCounts();
  _tlScreenEl = ov.querySelector('.rn-fullscreen');
  _tlStageBtnState(); _tlSync();
}
function closeRandomName() {
  const ov = document.getElementById('random-name-overlay');
  if (ov) ov.classList.remove('show');
  _tlScreenEl = null; _tlSync();
}
function _rnSetMode(m) {
  _rnMode = m; _rnUsed = [];
  document.querySelectorAll('#random-name-overlay .rn-seg').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  _rnRenderCounts();
  const h = document.getElementById('rn-hint'); if (h) h.textContent = 'พร้อมสุ่มใหม่';
  _tlSync();
}
function _rnRenderCounts() {
  const c = _rnClass(); if (!c || !c.students) return;
  const a = document.getElementById('rn-count-all'), p = document.getElementById('rn-count-present');
  if (a) a.textContent = c.students.length;
  if (p) p.textContent = c.students.filter(_rnIsPresent).length;
}
function _rnSpin() {
  const hint = document.getElementById('rn-hint');
  const nodup = document.getElementById('rn-nodup');
  const total = _rnPool().length;
  if (total === 0) { if (hint) hint.textContent = _rnMode === 'present' ? 'ยังไม่มีคนเช็คว่ามา' : 'ไม่มีรายชื่อในห้อง'; return; }
  let pool = _rnPool();
  const noDup = nodup ? nodup.checked : true;
  if (noDup) {
    let left = pool.filter(s => _rnUsed.indexOf(s.id) < 0);
    if (left.length === 0) { _rnUsed = []; left = pool; if (hint) hint.textContent = 'ครบทุกคนแล้ว เริ่มรอบใหม่'; }
    pool = left;
  } else if (hint) { hint.textContent = ''; }

  const spin = document.getElementById('rn-spin');
  const noEl = document.getElementById('rn-reveal-no');
  const nameEl = document.getElementById('rn-reveal-name');
  const fullEl = document.getElementById('rn-reveal-full');
  const ticks = 16;
  let i = 0;
  // เส้นตาย: ถ้าแท็บถูกซ่อน เบราว์เซอร์จะหน่วง setTimeout จนลูปไม่จบและปุ่มค้าง disabled
  // → พอกลับมาแล้ว tick แรกที่เลยเวลาให้จบทันที
  const deadline = Date.now() + 2000;
  spin.disabled = true; spin.style.opacity = '.6';
  const scr = document.querySelector('#random-name-overlay .rn-fullscreen');
  const step = () => {
    const r = pool[Math.floor(Math.random() * pool.length)];
    // โชว์ชื่อเล่น ถ้าไม่มีใช้ชื่อจริงคำแรก (เหมือนการ์ดเช็คชื่อ) + ชื่อเต็มตัวรอง
    const nick = (r.nickname || '').trim();
    const firstName = (r.name || '').trim().split(/\s+/)[0] || '';
    const display = nick || firstName || '(ไม่มีชื่อ)';
    const col = _rnColor(r);
    if (scr) { scr.style.setProperty('--rn-fg', col.fg); scr.style.setProperty('--rn-bg', col.bg); }
    noEl.textContent = (r.no !== null && r.no !== undefined && r.no !== '') ? r.no : '–';
    nameEl.textContent = display;
    // ชื่อเล่นไทยยาวๆ ไม่มีช่องว่างให้ตัดบรรทัด ถ้าปล่อยขนาดคงที่จะล้นจอและพุ่งไปทับวงเลขที่
    // ~145/จำนวนตัวอักษร = ความกว้างราว 90% ของจอ แล้วเพดานเดิม 12vw ยังคุมชื่อสั้นไว้
    nameEl.style.fontSize = `clamp(1.7rem, ${Math.min(12, 145 / Math.max(1, display.length)).toFixed(2)}vw, 9rem)`;
    if (fullEl) fullEl.textContent = (r.name && r.name !== display) ? r.name : '';
    i++;
    if (i >= ticks || Date.now() >= deadline) {
      spin.disabled = false; spin.style.opacity = '1';
      if (noDup) { _rnUsed.push(r.id); if (hint) hint.textContent = `สุ่มแล้ว ${_rnUsed.length}/${total} คน`; }
      else if (hint) { hint.textContent = 'สุ่มอีกได้เลย'; }
      _tlSync();
      return;
    }
    _tlSync();
    setTimeout(step, 45 + i * 7); // ค่อยๆ ช้าลง (ease-out) ให้ลุ้น
  };
  step();
}

// ==================================================================
// โครงร่วมของเครื่องมือเต็มจอ (ฉายให้นักเรียนดู)
// กติกา: หนึ่งจอมีของสำคัญชิ้นเดียวที่ใหญ่ที่สุด · ปุ่มตั้งค่าอยู่ล่างสุดตัวเล็ก
// ==================================================================
const _tlCleanup = {};   // id ของ overlay → ฟังก์ชันหยุด interval ตอนปิด

// ---------- จอฉาย: หน้าแยกสำหรับต่อโปรเจกเตอร์ (stage.html) ----------
// ครูคุมบนหน้าต่างตัวเอง (ปุ่ม/ตัวเลือกครบ) · นักเรียนเห็นเฉพาะ stage.html (เหลือแต่ผลลัพธ์)
// ใช้ลิงก์ target="_blank" ไม่ใช่ window.open เพราะ popup โดนบล็อกได้แม้กดเอง
// ส่งภาพข้ามหน้าต่างด้วย BroadcastChannel (same-origin เท่านั้น)
let _tlChan = null;       // ช่องสื่อสารกับจอฉาย
let _tlStageUp = false;   // จอฉายเปิดอยู่ไหม (รู้จาก hello/bye ที่ stage.html ส่งมา)
let _tlScreenEl = null;   // element ของเครื่องมือที่เปิดอยู่ = ต้นทางที่ส่งไปวาด

function _tlChanGet() {
  if (_tlChan) return _tlChan;
  try {
    _tlChan = new BroadcastChannel('classkru-stage');
    _tlChan.onmessage = (e) => {
      const d = e.data || {};
      if (d.hello) { _tlStageUp = true; _tlStageBtnState(); _tlSync(); }
      if (d.bye) { _tlStageUp = false; _tlStageBtnState(); }
    };
  } catch (e) { _tlChan = null; }
  return _tlChan;
}
function _tlStageBtn() {
  return `<div class="tl-stage-actions">
      <button type="button" class="tl-fullscreen-btn" onclick="_tlRequestFullscreen()">${toolboxIcon('hgi-maximize-01')} เต็มจอ</button>
      <a class="tl-stage-btn" id="tl-stage-btn" href="stage.html" target="_blank" rel="noopener">เปิดจอฉาย</a>
    </div>`;
}
function _tlRequestFullscreen() {
  const root = document.documentElement;
  if (document.fullscreenElement) { document.exitFullscreen?.(); return; }
  const request = root.requestFullscreen || root.webkitRequestFullscreen;
  if (!request) { showToast('เบราว์เซอร์นี้ไม่รองรับโหมดเต็มจอ'); return; }
  Promise.resolve(request.call(root)).catch(() => showToast('ไม่สามารถเปิดโหมดเต็มจอได้'));
}
function _tlStageBtnState() {
  const b = document.getElementById('tl-stage-btn');
  if (!b) return;
  b.classList.toggle('is-live', _tlStageUp);
  b.textContent = _tlStageUp ? 'ฉายอยู่' : 'เปิดจอฉาย';
}
// เรียกทุกครั้งที่ภาพบนจอเปลี่ยน
function _tlSync() {
  const ch = _tlChanGet();
  if (!ch) return;
  try {
    if (!_tlScreenEl || !document.body.contains(_tlScreenEl)) { ch.postMessage({ idle: 1 }); return; }
    ch.postMessage({
      cls: _tlScreenEl.className,
      style: _tlScreenEl.getAttribute('style') || '',
      html: _tlScreenEl.innerHTML
    });
  } catch (e) { /* จอฉายไม่ทำงานก็ไม่ควรทำให้จอครูพัง */ }
}

function _tlEsc(v) {
  return String(v === undefined || v === null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function _tlOpen(id, inner) {
  let ov = document.getElementById(id);
  if (!ov) {
    ov = document.createElement('div');
    ov.id = id;
    ov.className = 'modal-overlay';
    ov.style.zIndex = '9600';
    ov.onclick = (e) => { if (e.target === ov) _tlClose(id); };
    document.body.appendChild(ov);
  }
  ov.innerHTML = `<div class="tl-screen">
      ${_tlStageBtn()}
      <button class="tl-close" onclick="_tlClose('${id}')" aria-label="ปิด">${toolboxIcon('hgi-cancel-01')}</button>
      ${inner}
    </div>`;
  ov.classList.add('show');
  _tlScreenEl = ov.querySelector('.tl-screen');
  _tlStageBtnState(); _tlSync();
  return ov;
}
function _tlClose(id) {
  const ov = document.getElementById(id);
  if (ov) ov.classList.remove('show');
  if (typeof _tlCleanup[id] === 'function') _tlCleanup[id]();   // กัน interval ค้างวิ่งหลังปิดจอ
  _tlScreenEl = null; _tlSync();                                // จอฉายกลับไปหน้าว่าง ไม่ค้างภาพเก่า
}
// วินาที → mm:ss (เกิน 60 นาทีค่อยโชว์ h:mm:ss)
function _tlFmt(sec) {
  const t = Math.max(0, Math.round(sec));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
// เสียงเตือน — สร้างตอนกดปุ่มเท่านั้น (เบราว์เซอร์บล็อกเสียงที่ไม่ได้มาจากการกด)
function _tlBeep(times) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + i * 0.3;
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
      o.connect(g); g.connect(ctx.destination);
      o.start(t0); o.stop(t0 + 0.26);
    }
    setTimeout(() => { try { ctx.close(); } catch (e) {} }, times * 320 + 500);
  } catch (e) { /* ไม่มีเสียงก็ยังใช้งานได้ ไม่ต้องแจ้ง */ }
}

// ---------- เครื่องมือ: จับเวลา (เดินหน้า) ----------
let _tmAcc = 0, _tmFrom = 0, _tmInt = null;

function openTimerTool() {
  _tmAcc = 0; _tmFrom = 0; _tmStop();
  _tlOpen('tool-timer-overlay', `
      <div class="tl-kicker">จับเวลา</div>
      <div class="tl-plate"><div class="tl-digits" id="tm-digits">00:00</div></div>
      <div class="tl-btns">
        <button class="tl-btn" id="tm-toggle" onclick="_tmToggle()">เริ่ม</button>
        <button class="tl-btn is-warm" onclick="_tmReset()">ตั้งใหม่</button>
      </div>`);
  _tlCleanup['tool-timer-overlay'] = _tmStop;
}
function _tmStop() { if (_tmInt) { clearInterval(_tmInt); _tmInt = null; } }
function _tmElapsed() { return _tmAcc + (_tmFrom ? (Date.now() - _tmFrom) / 1000 : 0); }
function _tmPaint() { const d = document.getElementById('tm-digits'); if (d) d.textContent = _tlFmt(_tmElapsed()); _tlSync(); }
function _tmToggle() {
  const b = document.getElementById('tm-toggle');
  if (_tmInt) {                      // กำลังเดิน → หยุด
    _tmAcc = _tmElapsed(); _tmFrom = 0; _tmStop();
    if (b) b.textContent = 'เดินต่อ';
  } else {                           // หยุดอยู่ → เดิน
    _tmFrom = Date.now();
    _tmInt = setInterval(_tmPaint, 200);   // setInterval ไม่ใช่ rAF — แท็บที่ถูกซ่อนยังเดิน
    if (b) b.textContent = 'หยุด';
  }
  _tmPaint();
}
function _tmReset() {
  _tmAcc = 0; _tmFrom = 0; _tmStop();
  const b = document.getElementById('tm-toggle'); if (b) b.textContent = 'เริ่ม';
  _tmPaint();
}

// ---------- เครื่องมือ: นับถอยหลัง ----------
const CD_PRESETS = [1, 3, 5, 10, 15];
let _cdTotal = 300, _cdLeft = 300, _cdEnd = 0, _cdInt = null;

function openCountdownTool() {
  _cdStop(); _cdTotal = 300; _cdLeft = 300; _cdEnd = 0;
  const chips = CD_PRESETS.map(m =>
    `<button class="tl-chip${m === 5 ? ' on' : ''}" data-min="${m}" onclick="_cdPreset(${m})">${m} นาที</button>`).join('');
  _tlOpen('tool-countdown-overlay', `
      <div class="tl-kicker">นับถอยหลัง</div>
      <div class="tl-plate" id="cd-plate"><div class="tl-digits" id="cd-digits">05:00</div></div>
      <div class="tl-chips" id="cd-chips">${chips}</div>
      <div class="tl-custom-row">
        <label>กำหนดเอง <input type="number" id="cd-custom-min" min="1" max="999" value="5" inputmode="numeric"> นาที</label>
        <button class="tl-mini-btn" onclick="_cdCustom()">ใช้เวลา</button>
      </div>
      <div class="tl-btns">
        <button class="tl-btn" id="cd-toggle" onclick="_cdToggle()">เริ่ม</button>
        <button class="tl-btn is-warm" onclick="_cdReset()">ตั้งใหม่</button>
      </div>`);
  _tlCleanup['tool-countdown-overlay'] = _cdStop;
}
function _cdStop() { if (_cdInt) { clearInterval(_cdInt); _cdInt = null; } }
function _cdSetTotal(sec, presetMin) {
  _cdStop(); _cdEnd = 0;
  _cdTotal = Math.max(1, Math.round(sec));
  _cdLeft = _cdTotal;
  document.querySelectorAll('#cd-chips .tl-chip').forEach(b => b.classList.toggle('on', Number(b.dataset.min) === presetMin));
  const input = document.getElementById('cd-custom-min');
  if (input) input.value = Math.max(1, Math.round(_cdTotal / 60));
  const b = document.getElementById('cd-toggle'); if (b) b.textContent = 'เริ่ม';
  _cdPaint();
}
function _cdPreset(min) {
  _cdSetTotal(min * 60, min);
}
function _cdCustom() {
  const input = document.getElementById('cd-custom-min');
  const min = Math.max(1, Math.min(999, Math.round(Number(input && input.value) || 5)));
  _cdSetTotal(min * 60, CD_PRESETS.includes(min) ? min : null);
}
function _cdPaint() {
  const d = document.getElementById('cd-digits'), p = document.getElementById('cd-plate');
  if (d) d.textContent = _tlFmt(_cdLeft);
  if (p) {
    p.classList.toggle('is-final', _cdLeft > 0 && _cdLeft <= 10);   // 10 วิสุดท้าย = เปลี่ยนสี
    p.classList.toggle('is-done', _cdLeft <= 0);
  }
  _tlSync();
}
function _cdToggle() {
  const b = document.getElementById('cd-toggle');
  if (_cdInt) { _cdLeft = Math.max(0, (_cdEnd - Date.now()) / 1000); _cdStop(); _cdEnd = 0; if (b) b.textContent = 'เดินต่อ'; _cdPaint(); return; }
  if (_cdLeft <= 0) { _cdLeft = _cdTotal; }
  _cdEnd = Date.now() + _cdLeft * 1000;
  if (b) b.textContent = 'หยุด';
  _cdInt = setInterval(() => {
    _cdLeft = Math.max(0, (_cdEnd - Date.now()) / 1000);
    _cdPaint();
    if (_cdLeft <= 0) {
      _cdStop(); _cdEnd = 0;
      const bt = document.getElementById('cd-toggle'); if (bt) bt.textContent = 'เริ่มใหม่';
      _tlBeep(3);
    }
  }, 200);
  _cdPaint();
}
function _cdReset() {
  _cdStop(); _cdEnd = 0; _cdLeft = _cdTotal;
  const b = document.getElementById('cd-toggle'); if (b) b.textContent = 'เริ่ม';
  _cdPaint();
}

// ---------- เครื่องมือ: สุ่มตัวเลข ----------
function openRandomNumberTool() {
  _tlOpen('tool-number-overlay', `
      <div class="tl-kicker">สุ่มตัวเลข</div>
      <div class="tl-plate"><div class="tl-digits" id="nm-out">?</div></div>
      <div class="tl-range">
        <label>ตั้งแต่ <input type="number" id="nm-min" value="1" inputmode="numeric"></label>
        <label>ถึง <input type="number" id="nm-max" value="40" inputmode="numeric"></label>
      </div>
      <div class="tl-btns"><button class="tl-btn" id="nm-go" onclick="_nmSpin()">สุ่ม</button></div>`);
  _tlCleanup['tool-number-overlay'] = null;
}
function _nmSpin() {
  const out = document.getElementById('nm-out'), go = document.getElementById('nm-go');
  let lo = Math.round(Number(document.getElementById('nm-min').value) || 0);
  let hi = Math.round(Number(document.getElementById('nm-max').value) || 0);
  if (lo > hi) { const t = lo; lo = hi; hi = t; }               // ใส่กลับหัวก็ใช้ได้
  const pick = () => lo + Math.floor(Math.random() * (hi - lo + 1));
  let i = 0; const ticks = 16;
  const deadline = Date.now() + 2000;                            // กันปุ่มค้างตอนแท็บถูกซ่อน (ดู _rnSpin)
  go.disabled = true; go.style.opacity = '.6';
  const step = () => {
    out.textContent = pick();
    _tlSync();
    if (++i >= ticks || Date.now() >= deadline) { go.disabled = false; go.style.opacity = '1'; return; }
    setTimeout(step, 45 + i * 7);                                // ชะลอแบบเดียวกับสุ่มรายชื่อ
  };
  step();
}

// ---------- เครื่องมือ: สุ่มจับกลุ่ม ----------
// ใช้ตัวกรอง "เฉพาะคนที่มาวันนี้" ร่วมกับสุ่มรายชื่อ — ของฟรีทั่วไปทำไม่ได้เพราะไม่รู้ผลเช็คชื่อ
let _grMode = 'all', _grCount = 4;

function openRandomGroupTool() {
  const c = _rnClass();
  if (!c || !c.students || c.students.length === 0) { showToast('ยังไม่มีรายชื่อนักเรียนในห้องนี้'); return; }
  _grMode = 'all'; _grCount = 4;
  const chips = [2, 3, 4, 5, 6].map(n =>
    `<button class="tl-chip${n === 4 ? ' on' : ''}" data-n="${n}" onclick="_grSetCount(${n})">${n} กลุ่ม</button>`).join('');
  _tlOpen('tool-group-overlay', `
      <div class="tl-kicker">สุ่มจับกลุ่ม</div>
      <div class="tl-seg-wrap">
        <button class="tl-seg on" data-mode="all" onclick="_grSetMode('all')">ทั้งห้อง <b id="gr-count-all">0</b></button>
        <button class="tl-seg" data-mode="present" onclick="_grSetMode('present')">เฉพาะคนมา <b id="gr-count-present">0</b></button>
      </div>
      <div class="tl-groups" id="gr-out"><div class="tl-empty">กดจับกลุ่มเพื่อเริ่ม</div></div>
      <div class="tl-chips" id="gr-chips">${chips}</div>
      <div class="tl-custom-row">
        <label>จำนวนกลุ่ม <input type="number" id="gr-custom-count" min="1" max="99" value="4" inputmode="numeric"> กลุ่ม</label>
        <button class="tl-mini-btn" onclick="_grCustomCount()">ใช้จำนวนนี้</button>
      </div>
      <div class="tl-btns"><button class="tl-btn" id="gr-go" onclick="_grShuffle()">จับกลุ่ม</button></div>`);
  _grRenderCounts();
  _tlCleanup['tool-group-overlay'] = null;
}
function _grRenderCounts() {
  const c = _rnClass(); if (!c || !c.students) return;
  const a = document.getElementById('gr-count-all'), p = document.getElementById('gr-count-present');
  if (a) a.textContent = c.students.length;
  if (p) p.textContent = c.students.filter(_rnIsPresent).length;
}
function _grSetMode(m) {
  _grMode = m;
  document.querySelectorAll('#tool-group-overlay .tl-seg').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  _grRenderCounts();
  _tlSync();
}
function _grSetCount(n) {
  _grCount = Math.max(1, Math.min(99, Math.round(Number(n) || 4)));
  document.querySelectorAll('#gr-chips .tl-chip').forEach(b => b.classList.toggle('on', Number(b.dataset.n) === _grCount));
  const input = document.getElementById('gr-custom-count');
  if (input) input.value = _grCount;
  _tlSync();
}
function _grCustomCount() {
  const input = document.getElementById('gr-custom-count');
  const n = Math.max(1, Math.min(99, Math.round(Number(input && input.value) || 4)));
  _grSetCount(n);
}
let _grBusy = false;

function _grName(s) {
  const nick = (s.nickname || '').trim();
  const first = (s.name || '').trim().split(/\s+/)[0] || '';
  return nick || first || '(ไม่มีชื่อ)';
}
function _grDeal(pool, n) {                                      // แจกวน = ขนาดกลุ่มต่างกันไม่เกิน 1
  const groups = Array.from({ length: n }, () => []);
  pool.forEach((s, i) => groups[i % n].push(s));
  return groups;
}
function _grPaint(groups, animate) {
  const out = document.getElementById('gr-out'); if (!out) return;
  out.innerHTML = groups.map((g, gi) => {
    const names = g.map(s => `<li>${_tlEsc(_grName(s))}</li>`).join('');
    const delay = animate ? ` style="animation-delay:${gi * 70}ms"` : '';
    return `<div class="tl-group g${gi % 6}${animate ? ' is-in' : ''}"${delay}>
        <div class="tl-group-h"><span>กลุ่ม ${gi + 1}</span><b>${g.length} คน</b></div>
        <ul>${names}</ul>
      </div>`;
  }).join('');
  _tlSync();
}
function _grShuffle() {
  if (_grBusy) return;
  const c = _rnClass(); if (!c || !c.students) return;
  const out = document.getElementById('gr-out'), go = document.getElementById('gr-go');
  let pool = _grMode === 'present' ? c.students.filter(_rnIsPresent) : c.students.slice();
  if (pool.length === 0) {
    out.innerHTML = `<div class="tl-empty">${_grMode === 'present' ? 'ยังไม่มีคนเช็คว่ามา' : 'ไม่มีรายชื่อในห้อง'}</div>`;
    return;
  }
  const mix = arr => {                                           // Fisher–Yates
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };
  const n = Math.min(_grCount, pool.length);                     // คนน้อยกว่ากลุ่ม = ลดจำนวนกลุ่มลง
  const final = _grDeal(mix(pool.slice()), n);

  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) { _grPaint(final, false); return; }

  // เฟสสับไพ่ — ชื่อสลับไปมาก่อนลงตัว (ให้ลุ้นแบบเดียวกับสุ่มรายชื่อ)
  // จำนวนคนต่อกลุ่มคงที่ทุกจังหวะ การ์ดเลยไม่กระตุกเปลี่ยนขนาด
  _grBusy = true; go.disabled = true; go.style.opacity = '.6';
  const ticks = 8, deadline = Date.now() + 1600;                 // เส้นตาย: กันค้างตอนแท็บถูกซ่อน (ดู _rnSpin)
  let i = 0;
  const step = () => {
    _grPaint(_grDeal(mix(pool.slice()), n), false);
    i++;
    if (i >= ticks || Date.now() >= deadline) {
      _grPaint(final, true);                                     // ลงตัว + การ์ดเด้งขึ้นทีละใบ
      _grBusy = false; go.disabled = false; go.style.opacity = '1';
      return;
    }
    setTimeout(step, 60 + i * 14);                               // ค่อยๆ ช้าลง
  };
  step();
}
