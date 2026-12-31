// ==================== SCHEDULE GUARD (กันเช็คชื่อผิดวัน) ====================
let activeQrAttendance = null;
let qrAttendancePollTimer = null;
let swipeDoneFinishReadyAt = 0;
let swipeStatusAdvanceTimer = null;

const SWIPE_EDIT_STATUS = {
  present: { label: 'มา', icon: 'hgi-tick-02' },
  late: { label: 'สาย', icon: 'hgi-clock-01' },
  absent: { label: 'ขาด', icon: 'hgi-cancel-01' },
  leave: { label: 'ลา', icon: 'hgi-file-02' }
};

// Read-only aggregate used by ClassKru AI. Missing date records are distinct
// from a recorded day where every student's status is still unmarked.
function summarizeClassAttendanceForAi(classroom, dateKey) {
  const students = classroom?.students;
  if (!Array.isArray(students) || students.some(student => student?.id == null || String(student.id).trim() === '')
    || new Set(students.map(student => String(student.id))).size !== students.length) {
    return { ok: false, reason: 'invalid_roster' };
  }
  const attendance = classroom?.attendance;
  if (!attendance || typeof attendance !== 'object' || Array.isArray(attendance)
    || !Object.prototype.hasOwnProperty.call(attendance, dateKey)) {
    return { ok: true, recorded: false, total: students.length };
  }
  const day = attendance[dateKey];
  if (!day || typeof day !== 'object' || Array.isArray(day)) return { ok: false, reason: 'invalid_attendance' };
  if (Object.keys(day).length === 0) return { ok: true, recorded: false, total: students.length };
  const counts = { present: 0, late: 0, absent: 0, leave: 0, unmarked: 0 };
  for (const student of students) {
    const status = day[String(student.id)];
    if (status == null || status === '') counts.unmarked++;
    else if (Object.prototype.hasOwnProperty.call(counts, status) && status !== 'unmarked') counts[status]++;
    else return { ok: false, reason: 'invalid_attendance_status' };
  }
  return { ok: true, recorded: true, total: students.length, ...counts };
}

window.ClassKruAttendanceRead = Object.freeze({ summarize: summarizeClassAttendanceForAi });

function escapeAttendanceHtml(value) {
  return String(value || '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[ch]);
}

// รับผลเช็คชื่อจากหน้ากิจกรรมที่เปิดเป็นหน้าต่างย่อย แล้วบันทึกผ่านระบบหลัก
// เพื่อให้หน้ารายชื่อและข้อมูลบน cloud ใช้แหล่งข้อมูลเดียวกัน
window.addEventListener('message', event => {
  if (event.origin !== window.location.origin) return;
  const data = event.data || {};
  if (data.type !== 'classkru:activity-attendance') return;

  const classId = String(data.classId || '');
  const dateKey = String(data.dateKey || '');
  const marks = Array.isArray(data.marks) ? data.marks.map(String) : [];
  const classroom = appState.classes.find(item => item.id === classId);
  if (!classroom || !dateKey || !marks.length) return;

  if (!classroom.attendance) classroom.attendance = {};
  if (!classroom.attendance[dateKey]) classroom.attendance[dateKey] = {};

  let changed = false;
  marks.forEach(studentId => {
    if (!classroom.students.some(student => String(student.id) === studentId)) return;
    if (classroom.attendance[dateKey][studentId] !== 'present') {
      classroom.attendance[dateKey][studentId] = 'present';
      changed = true;
    }
  });
  if (!changed) return;

  saveState();
  if (typeof loadWebAttendanceMatrix === 'function' && appState.activeWebScreen === 'attendance') {
    loadWebAttendanceMatrix();
  }
  if (swipeClassId === classId) {
    swipeResults = { ...(classroom.attendance[dateKey] || {}) };
    updateSwipeSummary();
    if (typeof renderDesktopSwipeTable === 'function') renderDesktopSwipeTable();
    if (typeof renderSwipeCard === 'function') renderSwipeCard();
  }
});

// วันในสัปดาห์ที่ห้องนี้มีคาบตามตาราง
function classScheduledDoWs(classId) {
  const set = new Set();
  (appState.timetable || []).forEach(t => { if (t.classId === classId) set.add(t.dow); });
  return set;
}

function isClassScheduledOn(classId, dateObj) {
  return classScheduledDoWs(classId).has(dateObj.getDay());
}

// อนุญาตให้เช็คไหม: มีคาบตามตาราง หรือเคยยืนยันเป็นคาบเสริมของวันนั้นแล้ว
function isSwipeDateAllowed() {
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c) return true;
  const dObj = swipeSelectedDate || getNowDate();
  if (isClassScheduledOn(swipeClassId, dObj)) return true;
  const dateKey = getTodayString(dObj);
  return !!(c.extraDays && c.extraDays[dateKey]);
}

// เรียกก่อนบันทึกทุกครั้ง: ถ้าวันนี้ไม่มีคาบและยังไม่ยืนยันคาบเสริม → ถามยืนยันก่อน
function ensureSwipeDateAllowed(onOk) {
  if (isSwipeDateAllowed()) { onOk(); return; }
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c) return;
  const dObj = swipeSelectedDate || getNowDate();
  const dateKey = getTodayString(dObj);
  const dayName = (typeof DAY_NAMES !== 'undefined') ? DAY_NAMES[dObj.getDay()] : '';
  showConfirm(
    `<b>${dayName}</b> ห้องนี้ไม่มีคาบสอนตามตารางเรียน<br>ต้องการบันทึกเป็น <b>คาบเสริม / ชดเชย</b> ใช่หรือไม่?`,
    () => {
      if (!c.extraDays) c.extraDays = {};
      c.extraDays[dateKey] = true;
      saveState();
      updateSwipeScheduleWarning();
      onOk();
    },
    { title: 'ไม่มีคาบตามตาราง', icon: '<i class="hgi-stroke hgi-alert-02" style="color:#F59E0B;"></i>', okText: 'ใช่ เพิ่มเป็นคาบเสริม', okSafe: true }
  );
}

// แถบเตือน/สถานะคาบเสริม เหนือการ์ดเช็คชื่อ
function updateSwipeScheduleWarning() {
  const el = document.getElementById('swipe-schedule-warning');
  if (!el) return;
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c) { el.style.display = 'none'; return; }
  const dObj = swipeSelectedDate || getNowDate();
  const dateKey = getTodayString(dObj);
  if (isClassScheduledOn(swipeClassId, dObj)) { el.style.display = 'none'; return; }
  const isExtra = !!(c.extraDays && c.extraDays[dateKey]);
  el.style.display = 'flex';
  if (isExtra) {
    el.className = 'swipe-schedule-warning is-extra';
    el.innerHTML = `<i class="hgi-stroke hgi-calendar-add-01"></i><span>คาบเสริม / ชดเชย</span>`;
  } else {
    el.className = 'swipe-schedule-warning';
    el.innerHTML = `<i class="hgi-stroke hgi-alert-02"></i><span>ไม่มีคาบตามตาราง</span><button onclick="ensureSwipeDateAllowed(updateSwipeScheduleWarning)">เพิ่มคาบเสริม</button>`;
  }
}

function cancelSwipeExtraDay() {
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c || !c.extraDays) return;
  const dateKey = getTodayString(swipeSelectedDate || getNowDate());
  showConfirm('ยกเลิกการบันทึกวันนี้เป็นคาบเสริม? (ผลเช็คชื่อที่บันทึกไว้จะยังอยู่)', () => {
    delete c.extraDays[dateKey];
    saveState();
    updateSwipeScheduleWarning();
  }, { title: 'ยกเลิกคาบเสริม', icon: '<i class="hgi-stroke hgi-calendar-remove-01"></i>', okText: 'ยกเลิกคาบเสริม' });
}

function toggleSwipeCalendar() {
  const popup = document.getElementById('swipe-calendar-popup');
  if (!popup) return;
  if (popup.style.display === 'none' || !popup.style.display) {
    const d = swipeSelectedDate || getNowDate();
    swipeCalViewYear = d.getFullYear();
    swipeCalViewMonth = d.getMonth();
    renderSwipeCalendar();
    popup.style.display = 'block';
    setTimeout(() => {
      document.addEventListener('click', closeSwipeCalOnOutside);
    }, 10);
  } else {
    closeSwipeCalendar();
  }
}

function closeSwipeCalendar() {
  const popup = document.getElementById('swipe-calendar-popup');
  if (popup) popup.style.display = 'none';
  document.removeEventListener('click', closeSwipeCalOnOutside);
}

function closeSwipeCalOnOutside(e) {
  const popup = document.getElementById('swipe-calendar-popup');
  const btn = document.getElementById('swipe-date-btn');
  if (btn && btn.contains(e.target)) return;
  if (popup && !popup.contains(e.target)) closeSwipeCalendar();
}

function renderSwipeCalendar() {
  const popup = document.getElementById('swipe-calendar-popup');
  if (!popup) return;
  const thaiMonths = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  const today = getNowDate();
  const todayStr = getTodayString(today);
  const selectedStr = swipeSelectedDate ? getTodayString(swipeSelectedDate) : todayStr;

  const firstDay = new Date(swipeCalViewYear, swipeCalViewMonth, 1);
  const startDow = firstDay.getDay();
  const daysInMonth = new Date(swipeCalViewYear, swipeCalViewMonth + 1, 0).getDate();
  const thaiYear = swipeCalViewYear + 543;

  let html = `<div class="cal-header">
    <button class="cal-nav-btn" onclick="swipeCalNavMonth(-1);event.stopPropagation();"><i class="hgi-stroke hgi-arrow-left-01"></i></button>
    <span class="cal-header-title">${thaiMonths[swipeCalViewMonth]} ${thaiYear}</span>
    <button class="cal-nav-btn" onclick="swipeCalNavMonth(1);event.stopPropagation();"><i class="hgi-stroke hgi-arrow-right-01"></i></button>
  </div><div class="cal-grid">`;

  ['อา','จ','อ','พ','พฤ','ศ','ส'].forEach(d => { html += `<div class="cal-dow">${d}</div>`; });
  for (let i = 0; i < startDow; i++) html += '<div></div>';

  const scheduledDoWs = classScheduledDoWs(swipeClassId);

  for (let d = 1; d <= daysInMonth; d++) {
    const dObj = new Date(swipeCalViewYear, swipeCalViewMonth, d);
    const dStr = getTodayString(dObj);
    const dow = dObj.getDay();
    const isWknd = dow === 0 || dow === 6;
    const isTdy = dStr === todayStr;
    const isSel = dStr === selectedStr && !isTdy;
    const hasCls = scheduledDoWs.has(dow);

    let cls = 'cal-day';
    if (isTdy) cls += ' today';
    else if (isSel) cls += ' selected';
    if (isWknd && !isTdy && !isSel) cls += ' weekend';
    if (hasCls) cls += ' has-class';

    html += `<div class="${cls}" onclick="selectSwipeCalDate(${swipeCalViewYear},${swipeCalViewMonth},${d});event.stopPropagation();">${d}</div>`;
  }
  html += `</div><button class="cal-today-btn" onclick="selectSwipeCalToday();event.stopPropagation();">วันนี้</button>`;
  popup.innerHTML = html;
}

function swipeCalNavMonth(delta) {
  swipeCalViewMonth += delta;
  if (swipeCalViewMonth > 11) { swipeCalViewMonth = 0; swipeCalViewYear++; }
  if (swipeCalViewMonth < 0) { swipeCalViewMonth = 11; swipeCalViewYear--; }
  renderSwipeCalendar();
}

function selectSwipeCalDate(y, m, d) {
  swipeSelectedDate = new Date(y, m, d);
  closeSwipeCalendar();
  updateSwipeDateDisplay();
  loadSwipeForDate();
}

function selectSwipeCalToday() {
  swipeSelectedDate = getNowDate();
  closeSwipeCalendar();
  updateSwipeDateDisplay();
  loadSwipeForDate();
}

// สีประจำวันแบบไทย (อา จ อ พ พฤ ศ ส) — ใช้ระบายขอบ+ตัวอักษรปุ่มวันที่
const THAI_DAY_COLORS = ['#e5544b', '#e0a81a', '#d4547e', '#22a565', '#f97316', '#3b7fd4', '#8b5cf6'];

function updateSwipeDateDisplay() {
  const d = swipeSelectedDate || getNowDate();
  const thaiMonthsShort = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  const el = document.getElementById('swipe-date-display');
  if (el) el.innerHTML = `${d.getDate()} ${thaiMonthsShort[d.getMonth()]}<span class="ck-date-year"> ${d.getFullYear() + 543}</span>`;
  // ขอบ + ตัวอักษรตามสีประจำวัน
  const btn = document.getElementById('swipe-date-btn');
  if (btn) {
    const col = THAI_DAY_COLORS[d.getDay()];
    btn.style.borderColor = col;
    btn.style.color = col;
  }
}


function openSwipeAttendance(classId, forDate, options = {}) {
  if (swipeStatusAdvanceTimer) clearTimeout(swipeStatusAdvanceTimer);
  swipeStatusAdvanceTimer = null;
  swipeClassId = classId;
  swipeStudentIndex = 0;
  swipeResults = {};
  swipeHistory = [];
  swipeDoneFinishReadyAt = 0;

  const c = appState.classes.find(x => x.id === classId);
  if (!c) return;

  if (options.returnTo) {
    setCheckinReturnTarget(options.returnTo);
  } else if (appState.activeWebScreen !== 'checkin') {
    clearCheckinReturnTarget();
  }

  // ใช้วันที่ที่ส่งเข้ามา (เช่น วันที่เลือกจากปฏิทินหน้าหลัก) ไม่งั้น default เป็นวันนี้
  swipeSelectedDate = forDate ? new Date(forDate) : getNowDate();
  updateSwipeDateDisplay();

  // Load existing attendance for today
  const dateKey = getTodayString(swipeSelectedDate);
  const existing = (c.attendance || {})[dateKey];
  if (existing) {
    swipeResults = { ...existing };
    swipeHistory = Object.entries(existing).map(([sid, st]) => ({ studentId: sid, status: st }));
  }

  // Update UI info — จุดสีประจำห้องหน้าชื่อวิชา
  const swipeCol = getClassColor(c.id);
  document.getElementById('swipe-class-title').innerHTML =
    `<span style="width:12px;height:12px;border-radius:50%;background:${swipeCol.text};flex-shrink:0;"></span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;">${c.subject} (${c.className})</span>`;
  document.getElementById('swipe-class-meta').innerText = `${c.students.length} คน`;

  const ckTab = document.getElementById('checkin-classtab-holder');
  if (ckTab) ckTab.innerHTML = renderClassTabBar(classId, 'checkin');

  // Show overlay
  document.getElementById('swipe-overlay').classList.add('show');

  renderSwipeCard();
  updateSwipeSummary();
  updateSwipeScheduleWarning();

  // ทำให้ URL / sidebar / ชื่อหน้า ตรงกับหน้าที่เห็น (เช็คชื่อเป็นหน้าจริงแล้ว ไม่ใช่ overlay ลอย)
  applyCheckinRoute(classId);

  notifyTourAction('opened-checkin');
  if (typeof maybeStartScreenGuide === 'function') {
    maybeStartScreenGuide('checkin');
  }
}

function closeSwipeAttendance() {
  if (swipeStatusAdvanceTimer) clearTimeout(swipeStatusAdvanceTimer);
  swipeStatusAdvanceTimer = null;
  stopQrAttendancePolling();
  document.getElementById('swipe-overlay').classList.remove('show');
  // ออกจากหน้าเช็คชื่อ → กลับไปหน้าที่มา (URL ต้องเปลี่ยนตามด้วย ไม่งั้นค้างที่ #checkin)
  // ถ้ามาถึงตรงนี้เพราะ hash เปลี่ยนไปหน้าอื่นอยู่แล้ว (กดปุ่ม back) ก็ไม่ต้องสั่งซ้ำ
  const stillOnCheckin = parseHash().screen === 'checkin';
  if (stillOnCheckin) {
    const returnTarget = consumeCheckinReturnTarget();
    if (navigateToCheckinReturnTarget(returnTarget)) return;
    // มือถือ: กลับหน้าห้องเรียนเสมอ ให้ทางออกของทุกแท็บในห้องเป็นทางเดียวกัน
    // (บนมือถือหน้าเช็คชื่อไม่มีแถบแท็บแล้ว การ์ดห้องคือทางแยกไปแท็บอื่น)
    const isMobile = window.matchMedia('(max-width: 768px)').matches;
    navigateToWebScreen(isMobile ? 'classrooms' : (screenBeforeCheckin || 'classrooms'));
    return;
  }
  // Refresh current screen
  const screen = appState.activeWebScreen;
  if (screen === 'classrooms') renderWebClassrooms();
  else if (screen === 'attendance') loadWebAttendanceMatrix();
  else if (screen === 'dashboard') renderWebDashboard();
}

function finishSwipeAttendance() {
  if (Date.now() < swipeDoneFinishReadyAt) return;
  const classId = swipeClassId;
  stopQrAttendancePolling();
  document.getElementById('swipe-overlay').classList.remove('show');
  if (classId) switchClassTab('reports', classId);
  else navigateToWebScreen('classrooms');
}

function finishSwipeAttendanceFromDone(event) {
  if (event) event.stopPropagation();
  finishSwipeAttendance();
}

function isSwipeAttendanceComplete() {
  const c = appState.classes.find(x => x.id === swipeClassId);
  return !!(c && c.students.length > 0 && c.students.every(s => swipeResults[s.id]));
}

function finishMobileSwipeAttendanceSoon() {
  // Mobile should stay on the completion summary so teachers can review or edit
  // the last marks. Leaving the screen now requires tapping "เสร็จสิ้น".
  return;
}

// เพิ่ม/นำเข้ารายชื่อจากหน้าเช็คชื่อ (ใช้ห้องปัจจุบันของหน้าเช็คชื่อ)
function addStudentFromSwipe() {
  if (!swipeClassId) return;
  currentClassId = swipeClassId;
  openStudentModal();
}
function importStudentsFromSwipe() {
  if (!swipeClassId) return;
  currentClassId = swipeClassId;
  triggerDirectClassExcelImport(swipeClassId);
}

function makeQrAttendanceCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'QA';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function getQrAttendanceLink(code) {
  const base = window.location.href.split('#')[0].replace(/index\.html(?:\?.*)?$/, '');
  return `${base.replace(/\/?$/, '/') }attendance-qr.html?code=${encodeURIComponent(code)}`;
}

function qrEscapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[ch]);
}

function buildQrAttendanceRoster(c) {
  return (c.students || []).map(s => ({
    id: String(s.id || ''),
    name: String(s.name || '').trim(),
    nickname: String(s.nickname || '').trim(),
    studentNo: String(s.no || s.number || s.studentNo || '').trim(),
    studentCode: String(s.code || s.studentCode || '').trim()
  })).filter(s => s.id && s.name);
}

async function qrAttendanceRpc(name, args) {
  if (!supabaseClient) throw new Error('ยังเชื่อมต่อระบบเก็บข้อมูลไม่ได้');
  const { data, error } = await supabaseClient.rpc(name, args);
  if (error) throw error;
  return data;
}

function getQrAttendanceErrorMessage(err, fallback) {
  const msg = String(err?.message || '');
  const code = String(err?.code || '');
  if (code === '42883' || /function .* does not exist|could not find the function/i.test(msg)) {
    return 'ระบบเช็คชื่อด้วย QR ยังติดตั้งไม่ครบ กรุณาแจ้งผู้ดูแลระบบ';
  }
  if (code === '42501' || /permission denied|not authorized|execute/i.test(msg)) {
    return 'ระบบยังไม่อนุญาตให้เปิดเช็คชื่อด้วย QR กรุณาแจ้งผู้ดูแลระบบ';
  }
  if (code === '23505' || /duplicate key|unique constraint/i.test(msg)) {
    return 'รหัส QR ซ้ำ กำลังลองสร้างใหม่';
  }
  if (/teacher authentication required|jwt|not authenticated|session not found/i.test(msg)) {
    return 'สิทธิ์ครูไม่พร้อม กรุณาเข้าสู่ระบบใหม่แล้วเปิด QR อีกครั้ง';
  }
  if (/failed to fetch|networkerror|load failed|timeout/i.test(msg)) {
    return 'เชื่อมต่อระบบเก็บข้อมูลไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่';
  }
  return fallback;
}

function setQrAttendanceStatus(text, type = 'info') {
  const el = document.getElementById('qr-attendance-status');
  if (!el) return;
  el.textContent = text;
  el.className = `qr-attendance-status ${type}`;
}

function renderQrAttendanceList(marks) {
  const list = document.getElementById('qr-attendance-list');
  const presentEl = document.getElementById('qr-attendance-present');
  const rosterEl = document.getElementById('qr-attendance-roster');
  const c = appState.classes.find(x => x.id === swipeClassId);
  const rosterCount = c ? (c.students || []).length : 0;
  if (presentEl) presentEl.textContent = marks.length;
  if (rosterEl) rosterEl.textContent = rosterCount;
  if (!list) return;
  if (marks.length === 0) {
    list.innerHTML = '<div class="qr-attendance-empty">ยังไม่มีนักเรียนเช็คชื่อผ่าน QR</div>';
    return;
  }
  list.innerHTML = marks.map(mark => {
    const name = qrEscapeHtml(mark.student_name || mark.studentName || 'นักเรียน');
    const timeText = mark.updated_at ? new Date(mark.updated_at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) : '';
    return `<div class="qr-attendance-row"><strong>${name}</strong><span>${timeText || 'เช็คชื่อแล้ว'}</span></div>`;
  }).join('');
}

function applyQrAttendanceMarks(marks) {
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c) return 0;
  let changed = 0;
  marks.forEach(mark => {
    const sid = mark.student_id || mark.studentId;
    if (!sid || !c.students.some(s => s.id === sid)) return;
    if (!swipeResults[sid]) {
      swipeResults[sid] = 'present';
      swipeHistory.push({ studentId: sid, status: 'present' });
      changed++;
    }
  });
  if (changed) {
    autoSaveAttendance();
    updateSwipeSummary();
    renderDesktopSwipeTable();
    renderSwipeCard();
  }
  return changed;
}

let qrAttendanceCreating = null;
let qrAttendancePolling = false;
const qrAttendanceTabs = new WeakMap();

function qrAttendanceContextMatches(session) {
  return Boolean(session && appState.activeWebScreen === 'checkin' && session.classId === swipeClassId &&
    session.dateKey === getTodayString(swipeSelectedDate || getNowDate()) &&
    session.email === localStorage.getItem('classmanager_email') &&
    appState.classes.some(c => c.id === session.classId));
}
function qrAttendanceContext() {
  return { classId: swipeClassId, dateKey: getTodayString(swipeSelectedDate || getNowDate()),
    email: localStorage.getItem('classmanager_email') };
}
async function ensureQrAttendanceSession() {
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c || !supabaseClient || !localStorage.getItem('classmanager_email') || !c.students?.length)
    throw new Error('กรุณาเลือกห้อง เข้าสู่ระบบ และตรวจสอบรายชื่อนักเรียนก่อนเปิด QR');
  if (!isSwipeDateAllowed()) throw new Error('กรุณาเลือกวันที่อนุญาตให้เช็คชื่อก่อน');
  const context = qrAttendanceContext();
  if (activeQrAttendance) {
    if (qrAttendanceContextMatches(activeQrAttendance)) return activeQrAttendance;
    throw new Error('มี QR ของห้องหรือวันอื่นเปิดอยู่ กรุณาปิด QR เดิมก่อน');
  }
  if (qrAttendanceCreating) {
    if (qrAttendanceCreating.key !== JSON.stringify(context)) throw new Error('กำลังเปิด QR ของอีกห้อง กรุณารอสักครู่');
    return qrAttendanceCreating.promise;
  }
  const promise = (async () => {
    let code = '';
    for (let attempt = 0; attempt < 5; attempt++) {
      code = makeQrAttendanceCode();
      try {
        await qrAttendanceRpc('attendance_qr_create_session', {
          p_code: code, p_classroom_id: c.id, p_teacher_email: context.email,
          p_room_label: `${c.subject || 'วิชา'} (${c.className || 'ห้องเรียน'})`,
          p_date_key: context.dateKey, p_roster: buildQrAttendanceRoster(c)
        });
        break;
      } catch (err) {
        if (!(String(err?.code) === '23505' || /duplicate key|unique constraint/i.test(String(err?.message || ''))) || attempt === 4) throw err;
      }
    }
    const session = { ...context, code };
    activeQrAttendance = session;
    if (!qrAttendanceContextMatches(session)) {
      if (localStorage.getItem('classmanager_email') === context.email) {
        try {
          await qrAttendanceRpc('attendance_qr_close_session', { p_code: code });
          if (activeQrAttendance === session) activeQrAttendance = null;
        } catch (_) { /* Keep the session available for explicit close. */ }
      } else if (activeQrAttendance === session) activeQrAttendance = null;
      throw new Error('ห้องหรือวันที่เปลี่ยนแล้ว กรุณาเปิด QR อีกครั้ง');
    }
    return session;
  })();
  qrAttendanceCreating = { key: JSON.stringify(context), promise };
  try { return await promise; } finally { qrAttendanceCreating = null; }
}
async function readQrAttendanceSnapshot(session = activeQrAttendance) {
  if (session !== activeQrAttendance || !qrAttendanceContextMatches(session)) throw new Error('ห้องหรือวันที่เปลี่ยนแล้ว');
  const snapshot = await qrAttendanceRpc('attendance_qr_teacher_snapshot', { p_code: session.code });
  if (session !== activeQrAttendance || !qrAttendanceContextMatches(session)) throw new Error('ห้องหรือวันที่เปลี่ยนแล้ว');
  const marks = Array.isArray(snapshot?.marks) ? snapshot.marks : [];
  const changed = applyQrAttendanceMarks(marks);
  renderQrAttendanceList(marks);
  setQrAttendanceStatus('เปิดรับเช็คชื่ออยู่' + (changed ? ` · รับใหม่ ${changed} คน` : ''), 'success');
  return { marks, rosterCount: (appState.classes.find(c => c.id === session.classId)?.students || []).length };
}
async function pollQrAttendance() {
  if (!activeQrAttendance || qrAttendancePolling) return;
  const session = activeQrAttendance;
  qrAttendancePolling = true;
  try { await readQrAttendanceSnapshot(session); }
  catch (_) { if (session === activeQrAttendance) setQrAttendanceStatus('ดูผลล่าสุดไม่ได้ กรุณาตรวจสอบห้องและการเชื่อมต่อ', 'warning'); }
  finally { qrAttendancePolling = false; }
}
function startQrAttendancePolling() {
  stopQrAttendancePolling();
  pollQrAttendance();
  qrAttendancePollTimer = setInterval(pollQrAttendance, 2500);
}
function stopQrAttendancePolling() {
  if (qrAttendancePollTimer) clearInterval(qrAttendancePollTimer);
  qrAttendancePollTimer = null;
}
function drawTeacherAttendanceQr(el, link) {
  if (!el || typeof QRCode === 'undefined') throw new Error('โหลดตัวสร้าง QR ไม่สำเร็จ');
  el.replaceChildren();
  new QRCode(el, { text: link, width: 280, height: 280, correctLevel: QRCode.CorrectLevel.M });
}
async function openQrAttendanceModal() {
  const modal = document.getElementById('modal-qr-attendance');
  modal?.classList.add('show');
  const context = qrAttendanceContext();
  const label = document.getElementById('qr-attendance-context');
  if (label) {
    const c = appState.classes.find(x => x.id === context.classId);
    label.textContent = [c?.subject, c?.className, context.dateKey].filter(Boolean).join(' · ');
  }
  setQrAttendanceStatus('กำลังสร้าง QR...', 'info');
  document.getElementById('qr-attendance-img')?.replaceChildren();
  try {
    const session = await ensureQrAttendanceSession();
    if (!qrAttendanceContextMatches(session)) return;
    drawTeacherAttendanceQr(document.getElementById('qr-attendance-img'), getQrAttendanceLink(session.code));
    renderQrAttendanceList([]);
    startQrAttendancePolling();
  } catch (err) {
    setQrAttendanceStatus(getQrAttendanceErrorMessage(err, 'สร้าง QR ไม่สำเร็จ'), 'warning');
  }
}
// Called synchronously from the click, before any network work. The child uses
// this same-origin bridge to keep attendance updates in the original window.
function openQrAttendanceTeacher(classId) {
  const id = classId || swipeClassId;
  if (!appState.classes.some(c => c.id === id)) { showToast('กรุณาเลือกห้องเรียนก่อน', 'warning'); return; }
  const tab = window.open('qr-attendance-teacher.html', '_blank');
  if (id !== swipeClassId || appState.activeWebScreen !== 'checkin') navigateToWebScreen('checkin', id);
  if (!tab) { void openQrAttendanceModal(); return; }
  qrAttendanceTabs.set(tab, qrAttendanceContext());
  // The teacher page requests its session through the bridge after loading.
}
window.ClassKruQrTeacher = {
  async open(tab) {
    const expected = qrAttendanceTabs.get(tab);
    if (!expected || !qrAttendanceContextMatches(expected)) throw new Error('ห้องหรือวันที่เปลี่ยนแล้ว กรุณาเปิดจากหน้าครูอีกครั้ง');
    const session = await ensureQrAttendanceSession();
    if (!qrAttendanceContextMatches(expected)) throw new Error('ห้องหรือวันที่เปลี่ยนแล้ว');
    if (!qrAttendanceContextMatches(session)) throw new Error('ห้องหรือวันที่เปลี่ยนแล้ว');
    startQrAttendancePolling();
    const c = appState.classes.find(x => x.id === session.classId);
    return { session, link: getQrAttendanceLink(session.code), subject: c.subject, room: c.className, date: session.dateKey };
  },
  snapshot(session) { return readQrAttendanceSnapshot(session); },
  async close(session) {
    if (session !== activeQrAttendance) throw new Error('QR นี้เปลี่ยนแล้ว');
    return closeActiveQrAttendanceSession();
  }
};
function closeQrAttendanceModal() {
  document.getElementById('modal-qr-attendance')?.classList.remove('show');
}
async function closeActiveQrAttendanceSession() {
  const session = activeQrAttendance;
  if (!session) { closeQrAttendanceModal(); return true; }
  if (session.email !== localStorage.getItem('classmanager_email')) return false;
  try {
    await qrAttendanceRpc('attendance_qr_close_session', { p_code: session.code });
    if (activeQrAttendance === session) activeQrAttendance = null;
    stopQrAttendancePolling();
    setQrAttendanceStatus('ปิด QR แล้ว', 'info');
    closeQrAttendanceModal();
    showToast('ปิด QR เช็คชื่อแล้ว', 'success');
    return true;
  } catch (_) { showToast('ปิด QR ไม่สำเร็จ', 'error'); return false; }
}
async function copyQrAttendanceLink() {
  if (!activeQrAttendance) return;
  try {
    await navigator.clipboard.writeText(getQrAttendanceLink(activeQrAttendance.code));
    showToast('คัดลอกลิงก์ QR แล้ว', 'success');
  } catch (_) { showToast('คัดลอกไม่ได้ กรุณาตรวจสอบสิทธิ์คลิปบอร์ด', 'warning'); }
}

// แก้ไขข้อมูลนักเรียนของการ์ดที่กำลังแสดงอยู่ (หน้าเช็คชื่อมือถือ)
// event.stopPropagation() กัน touch gesture ของ carousel ขณะกดปุ่มบนการ์ด
function editCurrentSwipeStudent(event) {
  if (event) event.stopPropagation();
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c) return;
  const student = c.students[swipeStudentIndex];
  if (!student) return;
  openStudentDetailModal(student.id, swipeClassId);
}

function openSwipeStudentPhoto(event) {
  if (event) event.stopPropagation();
  if (!ensureStudentPhotoPermission()) return;
  const sheet = document.getElementById('swipe-photo-source-sheet');
  if (!sheet) {
    document.getElementById('swipe-student-photo-input')?.click();
    return;
  }
  sheet.classList.add('show');
  sheet.setAttribute('aria-hidden', 'false');
}

function closeSwipePhotoSource() {
  const sheet = document.getElementById('swipe-photo-source-sheet');
  if (!sheet) return;
  sheet.classList.remove('show');
  sheet.setAttribute('aria-hidden', 'true');
}

function chooseSwipePhotoSource(source) {
  closeSwipePhotoSource();
  const inputId = source === 'camera' ? 'swipe-student-camera-input' : 'swipe-student-photo-input';
  document.getElementById(inputId)?.click();
}

// รูปนักเรียนเป็นข้อมูลส่วนบุคคล: ให้ครูรับทราบหน้าที่และยืนยันสิทธิ์ก่อนใช้ฟีเจอร์ทดลองครั้งแรก
function ensureStudentPhotoPermission() {
  const key = 'classkru_photo_notice_ack_v1';
  if (localStorage.getItem(key) === '1') return true;
  const accepted = window.confirm(
    'รูปนักเรียนเป็นข้อมูลส่วนบุคคล\n\n' +
    'โปรดใช้เฉพาะรูปที่ได้รับอนุญาตจากผู้ปกครองหรือผู้มีสิทธิ์ และใช้เพื่อช่วยจัดการชั้นเรียนเท่านั้น\n\n' +
    'อ่านนโยบายความเป็นส่วนตัวได้ที่หน้าแรกของ ClassKru\n\n' +
    'ต้องการเพิ่มรูปต่อหรือไม่?'
  );
  if (accepted) localStorage.setItem(key, '1');
  return accepted;
}

function processStudentPhotoFile(file, student, onDone) {
  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => {
      const max = 256;
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;
      const canvas = document.createElement('canvas');
      canvas.width = max;
      canvas.height = max;
      canvas.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, max, max);
      student.photoBase64 = canvas.toDataURL('image/jpeg', 0.78);
      onDone();
    };
    img.onerror = () => showToast('เปิดรูปไม่สำเร็จ', 'error');
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function handleSwipeStudentPhoto(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    showToast('กรุณาเลือกไฟล์รูปภาพ', 'warning');
    event.target.value = '';
    return;
  }
  const c = appState.classes.find(x => x.id === swipeClassId);
  const student = c && c.students[swipeStudentIndex];
  if (!student) return;

  processStudentPhotoFile(file, student, () => {
    saveState();
    renderSwipeCard();
    showToast('บันทึกรูปนักเรียนแล้ว', 'success');
  });
  event.target.value = '';
}

function openStudentDetailPhoto(event) {
  if (event) event.stopPropagation();
  if (!ensureStudentPhotoPermission()) return;
  // ตัวเลือกแบบ bottom sheet ใช้เฉพาะมือถือ; desktop เปิด file picker โดยตรง
  const sidebar = document.getElementById('app-sidebar');
  const isMobileLayout = window.matchMedia('(max-width: 768px)').matches
    || (sidebar && getComputedStyle(sidebar).display === 'none');
  if (!isMobileLayout) {
    document.getElementById('student-detail-photo-input')?.click();
    return;
  }
  const sheet = document.getElementById('student-detail-photo-source-sheet');
  if (!sheet) {
    document.getElementById('student-detail-photo-input')?.click();
    return;
  }
  sheet.classList.add('show');
  sheet.setAttribute('aria-hidden', 'false');
}

function closeStudentDetailPhotoSource() {
  const sheet = document.getElementById('student-detail-photo-source-sheet');
  if (!sheet) return;
  sheet.classList.remove('show');
  sheet.setAttribute('aria-hidden', 'true');
}

function chooseStudentDetailPhotoSource(source) {
  closeStudentDetailPhotoSource();
  const inputId = source === 'camera' ? 'student-detail-photo-camera-input' : 'student-detail-photo-input';
  document.getElementById(inputId)?.click();
}

function handleStudentDetailPhoto(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    showToast('กรุณาเลือกไฟล์รูปภาพ', 'warning');
    event.target.value = '';
    return;
  }
  const c = appState.classes.find(x => x.id === currentClassId);
  const student = c && c.students.find(x => x.id === detailedStudentId);
  if (!student) return;
  processStudentPhotoFile(file, student, () => {
    const preview = document.getElementById('student-detail-photo-preview');
    if (preview) { preview.src = student.photoBase64; preview.style.display = 'block'; }
    saveState();
    if (swipeClassId === currentClassId) renderSwipeCard();
    showToast('บันทึกรูปนักเรียนแล้ว', 'success');
  });
  event.target.value = '';
}

function removeStudentDetailPhoto(event) {
  if (event) event.stopPropagation();
  const c = appState.classes.find(x => x.id === currentClassId);
  const student = c && c.students.find(x => x.id === detailedStudentId);
  if (!student || !student.photoBase64) return;
  if (!window.confirm('ต้องการลบรูปนักเรียนนี้หรือไม่?')) return;
  delete student.photoBase64;
  const preview = document.getElementById('student-detail-photo-preview');
  const removeButton = document.getElementById('student-detail-photo-remove');
  if (preview) { preview.src = ''; preview.style.display = 'none'; }
  if (removeButton) removeButton.style.display = 'none';
  saveState();
  if (swipeClassId === currentClassId) renderSwipeCard();
  showToast('ลบรูปนักเรียนแล้ว', 'success');
}
// รีเฟรชหน้าเช็คชื่อถ้ากำลังเปิดอยู่ (หลังเพิ่ม/นำเข้ารายชื่อ)
function refreshSwipeIfOpen() {
  const ov = document.getElementById('swipe-overlay');
  if (ov && ov.classList.contains('show') && swipeClassId) {
    const c = appState.classes.find(x => x.id === swipeClassId);
    if (c) document.getElementById('swipe-class-meta').innerText = `${c.students.length} คน`;
    renderSwipeCard();
    updateSwipeSummary();
  }
}

function mobileCheckinTap() {
  if (appState.classes.length === 0) {
    showToast('กรุณาเพิ่มห้องเรียนก่อน', 'info');
    navigateToWebScreen('classrooms');
    return;
  }
  if (appState.classes.length === 1) {
    openSwipeAttendance(appState.classes[0].id);
    return;
  }
  showMobileClassPicker();
}

// popup เลือกห้อง — ใช้ร่วมกันหลายที่ (เช็คชื่อ/คะแนน) ปลายทางส่งเข้ามาทาง onPick
// เก็บ callback ไว้ในตัวแปรเพราะ onclick ใน HTML string ส่งฟังก์ชันตรงๆ ไม่ได้
let __ckPickerOnPick = null;
function ckPickerChoose(classId) {
  const ov = document.querySelector('.ck-confirm-overlay');
  if (ov) ov.remove();
  const cb = __ckPickerOnPick;
  __ckPickerOnPick = null;
  if (cb) cb(classId);
}

function showMobileClassPicker(opts) {
  const o = opts || {};
  __ckPickerOnPick = o.onPick || (id => openSwipeAttendance(id));
  const headIcon = o.icon || 'hgi-task-done-01';
  const overlay = document.createElement('div');
  overlay.className = 'ck-confirm-overlay';
  // ใช้ลำดับเดียวกับหน้าห้องเรียนหลัก เพื่อไม่ให้ popup นี้ดูเหมือนข้อมูลคนละชุด
  // และสร้างรายการใหม่ทุกครั้งที่เปิด เพื่ออ่านข้อมูลห้องล่าสุดจาก appState
  const classes = typeof sortClassroomsForDisplay === 'function'
    ? sortClassroomsForDisplay(appState.classes || [])
    : [...(appState.classes || [])];
  const items = classes.map(c => {
    const pct = calculateAttendancePercentage(c);
    const year = getClassAcademicYear(c);
    return `<div onclick="ckPickerChoose('${c.id}')"
      style="display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--border-color);cursor:pointer;transition:background 0.15s;"
      onmouseover="this.style.background='var(--primary-light)'" onmouseout="this.style.background=''">
      <div>
        <div style="font-weight:800;font-size:0.95rem;display:flex;align-items:center;gap:10px;"><span style="width:12px;height:12px;border-radius:50%;background:${getClassColor(c.id).text};flex-shrink:0;"></span>${c.subject}</div>
        <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;margin-left:22px;">ปี ${year} · ${c.className} · ${c.students.length} คน</div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;">
        <span style="font-size:0.78rem;font-weight:700;color:var(--primary);">${pct}%</span>
        <i class="hgi-stroke hgi-arrow-right-01" style="color:var(--text-muted);font-size:0.75rem;"></i>
      </div>
    </div>`;
  }).join('');

  overlay.innerHTML = `
    <div class="ck-confirm-box" style="padding:0;overflow:hidden;width:360px;">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:16px 20px;border-bottom:1px solid var(--border-color);">
        <div style="font-size:1rem;font-weight:800;"><i class="hgi-stroke ${headIcon}" style="color:var(--primary);margin-right:8px;"></i>เลือกห้องเรียน</div>
        <button onclick="this.closest('.ck-confirm-overlay').remove()" style="border:none;background:none;font-size:1.2rem;cursor:pointer;color:var(--text-muted);">✕</button>
      </div>
      <div style="max-height:60vh;overflow-y:auto;">${items}</div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
}

function showSwipeClassPicker() {
  showMobileClassPicker();
}

function loadSwipeForDate() {
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c) return;
  const dateKey = getTodayString(swipeSelectedDate || getNowDate());
  const existing = (c.attendance || {})[dateKey];
  swipeResults = existing ? { ...existing } : {};
  swipeHistory = existing ? Object.entries(existing).map(([sid, st]) => ({ studentId: sid, status: st })) : [];
  swipeStudentIndex = 0;
  renderSwipeCard();
  updateSwipeSummary();
  updateSwipeScheduleWarning();
}

function renderSwipeCard(refreshDesktop = true) {
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c) return;
  if (refreshDesktop) renderDesktopSwipeTable(); // ตอนลาก scrubber ไม่ต้อง render ตารางเดสก์ท็อปซ้ำทุกตำแหน่ง
  if (c.students.length === 0) {
    updateSwipeStudentScrubber(c);
    document.getElementById('swipe-card').style.display = 'none';
    document.getElementById('swipe-done-state').style.display = 'flex';
    document.getElementById('swipe-done-state').innerHTML = `
      <i class="hgi-stroke hgi-user-block-01" style="font-size:3rem;color:var(--text-muted);margin-bottom:12px;"></i>
      <h3 style="color:var(--text-muted);">ยังไม่มีนักเรียนในห้องนี้</h3>
      <p style="font-size:0.82rem;color:var(--text-muted);margin-top:8px;">เพิ่มรายชื่อเองทีละคน หรือนำเข้าจากไฟล์ Excel</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:16px;">
        <button class="btn btn-primary" style="padding:10px 20px;display:inline-flex;align-items:center;gap:8px;" onclick="addStudentFromSwipe()">
          <i class="hgi-stroke hgi-user-add-01"></i> เพิ่มนักเรียน
        </button>
        <button class="btn" style="padding:10px 20px;background-color:#E8F5E9;color:#2E7D32;border:1px solid #C8E6C9;display:inline-flex;align-items:center;gap:8px;" onclick="importStudentsFromSwipe()">
          <i class="hgi-stroke hgi-google-sheet"></i> นำเข้ารายชื่อ
        </button>
      </div>`;
    return;
  }

  const card = document.getElementById('swipe-card');
  const doneState = document.getElementById('swipe-done-state');

  swipeStudentIndex = Math.max(0, Math.min(swipeStudentIndex, c.students.length - 1));
  updateSwipeStudentScrubber(c);

  card.style.display = 'flex';
  doneState.style.display = 'none';

  const student = c.students[swipeStudentIndex];

  // Calculate historical stats
  let histPresent = 0, histLate = 0, histAbsent = 0;
  const dates = Object.keys(c.attendance || {});
  dates.forEach(d => {
    const st = (c.attendance[d] || {})[student.id];
    if (st === 'present') histPresent++;
    else if (st === 'late') histLate++;
    else if (st === 'absent') histAbsent++;
  });

  document.getElementById('swipe-card-no').innerText = `เลขที่ ${student.no || (swipeStudentIndex + 1)}`;
  document.getElementById('swipe-card-code').innerText = student.studentCode ? `รหัส ${student.studentCode}` : '';
  // รูปนักเรียนถ้ามี; ถ้าไม่มี ใช้ชื่อเล่นหรือเลขที่เป็น fallback
  const nick = (student.nickname || '').trim();
  const seatNo = student.no || (swipeStudentIndex + 1);
  const avatar = document.getElementById('swipe-card-avatar');
  avatar.classList.toggle('has-photo', !!student.photoBase64);
  if (student.photoBase64) avatar.innerHTML = `<img src="${student.photoBase64}" alt="">`;
  else avatar.innerText = nick || seatNo;
  document.getElementById('swipe-card-name').innerText = student.name;
  document.getElementById('swipe-card-stats').innerHTML = `
    <span class="sc-stat present">มา ${histPresent}</span>
    <span class="sc-stat late">สาย ${histLate}</span>
    <span class="sc-stat absent">ขาด ${histAbsent}</span>`;

  renderSwipeCarouselContext(c);

  // Reset transform
  card.style.transform = '';
  card.classList.remove('swipe-out-right', 'swipe-out-left', 'swipe-out-up', 'hint-right', 'hint-left');
}

function renderSwipeCarouselContext(c) {
  const student = c.students[swipeStudentIndex];
  const previous = c.students[swipeStudentIndex - 1];
  const next = c.students[swipeStudentIndex + 1];

  const previousButton = document.getElementById('swipe-card-nav-previous');
  const nextButton = document.getElementById('swipe-card-nav-next');
  if (previousButton) previousButton.disabled = !previous;
  if (nextButton) nextButton.disabled = !next;
  document.querySelectorAll('.swipe-action-buttons .swipe-btn[data-status]').forEach(button => {
    const active = button.dataset.status === swipeResults[student.id];
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  const completeBanner = document.getElementById('swipe-complete-banner');
  if (completeBanner) completeBanner.hidden = !isSwipeAttendanceComplete();
}

function updateSwipeStudentScrubber(c) {
  const wrap = document.getElementById('swipe-student-scrubber');
  const range = document.getElementById('swipe-student-range');
  if (!wrap || !range) return;

  const count = c?.students?.length || 0;
  wrap.hidden = count < 2;
  if (count < 2) return;

  const student = c.students[swipeStudentIndex];
  const max = count - 1;
  const progress = max > 0 ? (swipeStudentIndex / max) * 100 : 0;
  range.max = String(max);
  range.value = String(swipeStudentIndex);
  range.setAttribute('aria-valuetext', `${swipeStudentIndex + 1} จาก ${count}: ${student?.name || ''}`);
  range.style.setProperty('--swipe-scrub-progress', `${progress}%`);
}

function selectSwipeStudentFromScrubber(value) {
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c || !c.students.length) return;
  const nextIndex = Math.max(0, Math.min(Number(value) || 0, c.students.length - 1));
  if (nextIndex === swipeStudentIndex) return;
  swipeStudentIndex = nextIndex;
  renderSwipeCard(false);
}

function moveSwipeStudent(delta) {
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c || !c.students.length) return;
  const nextIndex = Math.max(0, Math.min(swipeStudentIndex + delta, c.students.length - 1));
  const card = document.getElementById('swipe-card');
  if (nextIndex === swipeStudentIndex) {
    card?.classList.add('swipe-edge-bump');
    setTimeout(() => card?.classList.remove('swipe-edge-bump'), 180);
    return;
  }
  swipeStudentIndex = nextIndex;
  renderSwipeCard();
}

// ========== DESKTOP VIEW TABLE LOGIC ==========
function renderDesktopSwipeTable() {
  const c = appState.classes.find(x => x.id === swipeClassId);
  const tbody = document.getElementById('swipe-desktop-table-body');
  if (!c || !tbody) return;

  if (c.students.length === 0) {
    tbody.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:56px 20px;color:var(--text-muted);">
        <i class="hgi-stroke hgi-user-block-01" style="font-size:3rem;margin-bottom:12px;"></i>
        <h3 style="color:var(--text-muted);margin:0 0 6px;font-weight:700;">ยังไม่มีนักเรียนในห้องนี้</h3>
        <p style="font-size:0.85rem;margin:0 0 18px;">เพิ่มรายชื่อเองทีละคน หรือนำเข้าจากไฟล์ Excel</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
          <button class="btn btn-primary" style="padding:10px 20px;display:inline-flex;align-items:center;gap:8px;" onclick="addStudentFromSwipe()"><i class="hgi-stroke hgi-user-add-01"></i> เพิ่มนักเรียน</button>
          <button class="btn" style="padding:10px 20px;background-color:#E8F5E9;color:#2E7D32;border:1px solid #C8E6C9;display:inline-flex;align-items:center;gap:8px;" onclick="importStudentsFromSwipe()"><i class="hgi-stroke hgi-google-sheet"></i> นำเข้ารายชื่อ</button>
        </div>
      </div>`;
    return;
  }

  let html = '';
  c.students.forEach((s, index) => {
    const currentStatus = swipeResults[s.id] || '';
    const numberColors = typeof mscAvatar === 'function'
      ? mscAvatar(s, index)
      : { bg: 'var(--primary-light)', fg: 'var(--primary)' };

    let sPresent = 0, sAbsent = 0, sLate = 0, sLeave = 0;
    Object.values(c.attendance || {}).forEach(dayRecord => {
      const st = (dayRecord || {})[s.id];
      if (st === 'present') sPresent++;
      else if (st === 'absent') sAbsent++;
      else if (st === 'late') sLate++;
      else if (st === 'leave') sLeave++;
    });

    html += `
      <div class="d-student-row">
        <div class="d-col-no"><span class="d-no-badge" style="--av-bg:${numberColors.bg};--av-fg:${numberColors.fg};">${escapeAttendanceHtml(s.no || (index + 1))}</span></div>
        <div class="d-col-code"><input class="d-code-input" type="text" value="${String(s.studentCode||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}" placeholder="—" onchange="setStudentCodeInline('${c.id}','${s.id}',this.value)"></div>
        <div class="d-col-name">${s.name}</div>
        <div class="d-col-status">
          <button class="d-status-btn type-present ${currentStatus === 'present' ? 'present' : ''}"
            onclick="setDesktopStudentStatus('${s.id}', 'present')">${ckUiIcon('hgi-tick-02')} มา</button>

          <button class="d-status-btn type-late ${currentStatus === 'late' ? 'late' : ''}"
            onclick="setDesktopStudentStatus('${s.id}', 'late')">${ckUiIcon('hgi-clock-01')} สาย</button>

          <button class="d-status-btn type-absent ${currentStatus === 'absent' ? 'absent' : ''}"
            onclick="setDesktopStudentStatus('${s.id}', 'absent')">${ckUiIcon('hgi-cancel-01')} ขาด</button>

          <button class="d-status-btn type-leave ${currentStatus === 'leave' ? 'leave' : ''}"
            onclick="setDesktopStudentStatus('${s.id}', 'leave')">${ckUiIcon('hgi-file-02')} ลา</button>
        </div>
        <div class="d-col-stats">
          <span style="color:var(--color-present);font-weight:700;">มา ${sPresent}</span>
          <span style="color:var(--color-absent);font-weight:700;">ขาด ${sAbsent}</span>
          <span style="color:var(--color-leave);font-weight:700;">ลา ${sLeave}</span>
          <span style="color:var(--color-late-text);font-weight:700;">สาย ${sLate}</span>
        </div>
        <div class="d-col-note">
          <input type="text" placeholder="หมายเหตุ..." style="width:100%;padding:6px 10px;border:1px solid var(--border-color);border-radius:6px;font-size:0.8rem;background:#fbfbfd;">
        </div>
        <div class="d-col-manage">
          <button type="button" class="d-manage-btn" title="แก้ไขข้อมูล" aria-label="แก้ไขข้อมูลนักเรียน" onclick="currentClassId='${c.id}';openStudentDetailModal('${s.id}','${c.id}')">${ckUiIcon('hgi-edit-02')}</button>
          <button type="button" class="d-manage-btn danger" title="ลบนักเรียน" aria-label="ลบนักเรียน" onclick="currentClassId='${c.id}';deleteStudentFromSwipe('${s.id}')">${ckUiIcon('hgi-delete-02')}</button>
        </div>
      </div>
    `;
  });
  tbody.innerHTML = html;
}

function openSwipeMobileEdit() {
  const sheet = document.getElementById('swipe-mobile-edit-sheet');
  if (!sheet) return;
  renderSwipeMobileEditList();
  sheet.classList.add('show');
  sheet.setAttribute('aria-hidden', 'false');
}

function closeSwipeMobileEdit() {
  const sheet = document.getElementById('swipe-mobile-edit-sheet');
  if (!sheet) return;
  sheet.classList.remove('show');
  sheet.setAttribute('aria-hidden', 'true');
}

function renderSwipeMobileEditList() {
  const c = appState.classes.find(x => x.id === swipeClassId);
  const list = document.getElementById('swipe-mobile-edit-list');
  const subtitle = document.getElementById('swipe-mobile-edit-subtitle');
  if (!c || !list) return;

  const checked = c.students.filter(s => swipeResults[s.id]).length;
  if (subtitle) subtitle.innerText = `${checked} / ${c.students.length} คน · แตะสถานะเพื่อแก้ไข`;

  list.innerHTML = c.students.map((s, index) => {
    const currentStatus = swipeResults[s.id] || '';
    const currentLabel = SWIPE_EDIT_STATUS[currentStatus]?.label || 'ยังไม่ได้เช็ก';
    const name = escapeAttendanceHtml(s.name || `นักเรียน ${index + 1}`);
    const code = s.studentCode ? ` · รหัส ${escapeAttendanceHtml(s.studentCode)}` : '';
    const no = escapeAttendanceHtml(s.no || (index + 1));
    const buttons = Object.entries(SWIPE_EDIT_STATUS).map(([status, meta]) => `
      <button type="button" class="swipe-edit-status-btn ${status} ${currentStatus === status ? 'active' : ''}"
        onclick="setSwipeMobileEditStatus('${s.id}', '${status}')">
        ${ckUiIcon(meta.icon)}<span>${meta.label}</span>
      </button>`).join('');

    return `<div class="swipe-edit-student-row ${currentStatus ? '' : 'unchecked'}">
      <div class="swipe-edit-student-main">
        <span class="swipe-edit-no">${no}</span>
        <div>
          <strong>${name}</strong>
          <small>${currentLabel}${code}</small>
        </div>
      </div>
      <div class="swipe-edit-status-grid">${buttons}</div>
    </div>`;
  }).join('');
}

function setSwipeMobileEditStatus(studentId, status) {
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c || !SWIPE_EDIT_STATUS[status]) return;
  if (!isSwipeDateAllowed()) { ensureSwipeDateAllowed(() => setSwipeMobileEditStatus(studentId, status)); return; }
  const student = c.students.find(s => s.id === studentId);
  if (!student) return;

  const previousStatus = swipeResults[studentId] || '';
  swipeResults[studentId] = status;
  swipeHistory.push({ studentId, status, previousStatus });
  notifyTourAction('attendance-marked');

  const nextUnchecked = c.students.findIndex(s => !swipeResults[s.id]);
  swipeStudentIndex = nextUnchecked >= 0 ? nextUnchecked : c.students.findIndex(s => s.id === studentId);

  autoSaveAttendance();
  updateSwipeSummary();
  renderDesktopSwipeTable();
  renderSwipeCard();
  renderSwipeMobileEditList();
}

// ลบนักเรียนจากหน้าเช็คชื่อ — confirm + re-render ตาราง desktop หลังลบเสร็จ
function deleteStudentFromSwipe(studentId) {
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c) return;
  const s = c.students.find(x => x.id === studentId);
  if (!s) return;
  showConfirm(`ลบ "${s.name}" ออกจากห้องเรียน?`, () => {
    c.students = c.students.filter(x => x.id !== studentId);
    c.students.forEach((st, i) => st.no = i + 1);
    Object.keys(c.attendance || {}).forEach(d => { delete c.attendance[d][studentId]; });
    delete swipeResults[studentId];
    saveState();
    showToast('ลบนักเรียนแล้ว', 'success');
    renderDesktopSwipeTable();
    updateSwipeSummary();
    document.getElementById('swipe-class-meta').innerText = `${c.students.length} คน`;
  }, { title: `ลบ "${s.name}"?`, icon: '🗑️', okText: 'ลบ' });
}

function setDesktopStudentStatus(studentId, status) {
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c) return;
  if (!isSwipeDateAllowed()) { ensureSwipeDateAllowed(() => setDesktopStudentStatus(studentId, status)); return; }

  // Set the status
  swipeResults[studentId] = status;
  notifyTourAction('attendance-marked');

  // Try to find the next unchecked student to update swipeStudentIndex for the mobile view
  let foundUnchecked = false;
  for (let i = 0; i < c.students.length; i++) {
    if (!swipeResults[c.students[i].id]) {
      swipeStudentIndex = i;
      foundUnchecked = true;
      break;
    }
  }
  
  if (!foundUnchecked && c.students.length > 0) {
    swipeStudentIndex = 0; // fallback
  }

  // Record history for mobile view's undo functionality
  swipeHistory.push({ studentId, status });

  // บันทึกลง c.attendance ก่อน เพื่อให้สถานะสะสม (ขาด/ลา/สาย) อัปเดตเรียลไทม์
  autoSaveAttendance();

  // Update UI (อ่านค่าสะสมจาก c.attendance ที่เพิ่งบันทึก)
  updateSwipeSummary();
  renderDesktopSwipeTable();

  // Re-render mobile card in case the current card was checked from desktop
  renderSwipeCard();
}


function updateSwipeSummary() {
  let p=0,l=0,a=0,lv=0;
  Object.values(swipeResults).forEach(st => {
    if (st === 'present') p++;
    else if (st === 'late') l++;
    else if (st === 'absent') a++;
    else if (st === 'leave') lv++;
  });
  document.getElementById('swipe-cnt-present').innerText = p;
  document.getElementById('swipe-cnt-late').innerText = l;
  document.getElementById('swipe-cnt-absent').innerText = a;
  document.getElementById('swipe-cnt-leave').innerText = lv;

  const total = appState.classes.find(x => x.id === swipeClassId)?.students.length || 0;
  const checked = p + l + a + lv;
  document.getElementById('swipe-checked-count').innerText = checked;
  const totalEl = document.getElementById('swipe-total-count');
  if (totalEl) totalEl.innerText = total;
}

function markSwipeStatus(status) {
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c) return;
  if (!isSwipeDateAllowed()) { ensureSwipeDateAllowed(() => markSwipeStatus(status)); return; }

  // Find current visible student
  const student = c.students[swipeStudentIndex];
  if (!student) return;

  const previousStatus = swipeResults[student.id] || '';
  const markedIndex = swipeStudentIndex;
  swipeResults[student.id] = status;
  swipeHistory.push({ studentId: student.id, status, previousStatus });
  notifyTourAction('attendance-marked');

  const card = document.getElementById('swipe-card');
  card.classList.add('status-saved');
  updateSwipeSummary();
  autoSaveAttendance();

  if (swipeStatusAdvanceTimer) clearTimeout(swipeStatusAdvanceTimer);
  swipeStatusAdvanceTimer = setTimeout(() => {
    swipeStatusAdvanceTimer = null;
    card.classList.remove('status-saved');
    if (swipeStudentIndex === markedIndex && swipeStudentIndex < c.students.length - 1) swipeStudentIndex++;
    renderSwipeCard();
    finishMobileSwipeAttendanceSoon();
  }, 180);
}

function undoSwipe() {
  if (swipeHistory.length === 0) return;
  const last = swipeHistory.pop();
  if (last.previousStatus) swipeResults[last.studentId] = last.previousStatus;
  else delete swipeResults[last.studentId];

  const c = appState.classes.find(x => x.id === swipeClassId);
  if (c) {
    const idx = c.students.findIndex(s => s.id === last.studentId);
    if (idx >= 0) swipeStudentIndex = idx;
  }

  updateSwipeSummary();
  renderSwipeCard();
  autoSaveAttendance();
}

function setAllSwipePresent() {
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c) return;
  if (!isSwipeDateAllowed()) { ensureSwipeDateAllowed(setAllSwipePresent); return; }
  showConfirm(`เปลี่ยนสถานะนักเรียนทั้ง ${c.students.length} คน เป็น "มา" ทั้งหมด?`, () => {
    // ทับสถานะทุกคนเป็น "มา" (รวมที่ตั้ง ขาด/สาย/ลา ไว้)
    c.students.forEach(s => {
      swipeResults[s.id] = 'present';
      swipeHistory.push({ studentId: s.id, status: 'present' });
    });
    autoSaveAttendance();       // บันทึกก่อน เพื่อให้สถานะสะสมอัปเดตเรียลไทม์
    updateSwipeSummary();
    renderDesktopSwipeTable();  // รีเฟรชตาราง desktop
    renderSwipeCard();
    showToast(`ตั้งสถานะ "มา" ให้นักเรียนทั้ง ${c.students.length} คนแล้ว`, 'success');
    finishMobileSwipeAttendanceSoon();
  }, { title: 'มาทุกคน', icon: '<i class="hgi-stroke hgi-checkmark-circle-02" style="color:var(--color-present);"></i>', okText: 'ยืนยัน', okSafe: true });
}

function openAttendanceActivity() {
  if (!appState.classes.some(c => c.id === swipeClassId)) {
    showToast('กรุณาเลือกห้องเรียนก่อน', 'warning'); return;
  }
  // The activity page records responses for today.
  if (getTodayString(swipeSelectedDate || getNowDate()) !== getTodayString(getNowDate())) {
    showToast('QR แบบตอบคำถามใช้สำหรับวันนี้ กรุณาเลือกวันที่ปัจจุบัน', 'warning'); return;
  }
  if (!isSwipeDateAllowed()) { ensureSwipeDateAllowed(openAttendanceActivity); return; }
  try {
    // หน้ากิจกรรมเปิดเป็นหน้าต่างใหม่ จึงส่ง appState ล่าสุดไปให้ก่อนเปิด
    localStorage.setItem('classkru_mobile_v4', JSON.stringify(appState));
  } catch (error) {
    console.warn('Unable to sync classroom state before opening activity:', error);
  }
  const params = new URLSearchParams({ classId: swipeClassId, mode: 'teacher' });
  const url = `activity-checkin.html?${params.toString()}`;
  const tab = window.open(url, '_blank');
  if (!tab) showConfirm('เบราว์เซอร์ปิดกั้นแท็บใหม่ ต้องการเปิดกิจกรรมในแท็บนี้หรือไม่?', () => {
    window.location.href = url;
  }, { title: 'เปิดกิจกรรมเช็คชื่อ', okText: 'เปิดกิจกรรม' });
}

function clearSwipeChecks() {
  showConfirm('ต้องการล้างผลเช็คชื่อทั้งหมด?', () => {
    swipeResults = {};
    swipeHistory = [];
    swipeStudentIndex = 0;
    autoSaveAttendance();
    updateSwipeSummary();
    renderDesktopSwipeTable();
    renderSwipeCard();
  }, { title: 'ล้างข้อมูลเช็คชื่อ', icon: '🗑️', okText: 'ล้าง' });
}

function autoSaveAttendance() {
  const c = appState.classes.find(x => x.id === swipeClassId);
  if (!c) return;
  const date = getTodayString(swipeSelectedDate || getNowDate());
  if (!c.attendance) c.attendance = {};

  const finalResult = {};
  c.students.forEach(s => {
    if (swipeResults[s.id]) {
      finalResult[s.id] = swipeResults[s.id];
    }
  });
  // ถ้าไม่มีการเช็คเหลืออยู่เลย (เช่น ยกเลิก/ล้างหมด) → ลบ key วันที่ทิ้ง
  // ไม่งั้นจะเหลือ record ว่างค้าง แล้วรายงานนับเป็น "คาบ 0%" (ข้อมูลไม่ซิงก์)
  if (Object.keys(finalResult).length === 0) {
    delete c.attendance[date];
  } else {
    c.attendance[date] = finalResult;
  }

  saveState();
  // showSaveToast(); // ซ่อน toast "บันทึกแล้ว" ตามที่ผู้ใช้ต้องการ (auto-save เงียบ)

  // Also refresh parent views immediately so it reflects in background if visible
  if (appState.activeWebScreen === 'dashboard') renderWebDashboard();
  else if (appState.activeWebScreen === 'attendance') loadWebAttendanceMatrix();
  else if (appState.activeWebScreen === 'classrooms') renderWebClassrooms();
}

// ==================== TOAST SYSTEM ====================
function getToastContainer() {
  let c = document.getElementById('ck-toast-container');
  if (!c) {
    c = document.createElement('div');
    c.id = 'ck-toast-container';
    c.className = 'ck-toast-container';
    document.body.appendChild(c);
  }
  return c;
}

function showToast(msg, type = 'success', duration = 2200) {
  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  const container = getToastContainer();
  const el = document.createElement('div');
  el.className = `ck-toast ${type}`;
  el.innerHTML = `<span>${icons[type] || '✅'}</span><span>${msg}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.classList.add('fade-out');
    setTimeout(() => el.remove(), 300);
  }, duration);
}

function showConfirm(msg, onOk, { title = 'ยืนยัน', icon = '🗑️', okText = 'ยืนยัน', okSafe = false, onCancel = null } = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'ck-confirm-overlay';
  overlay.innerHTML = `
    <div class="ck-confirm-box">
      <div class="ck-confirm-icon">${icon}</div>
      <div class="ck-confirm-title">${title}</div>
      <div class="ck-confirm-msg">${msg}</div>
      <div class="ck-confirm-btns">
        <button onclick="this.closest('.ck-confirm-overlay').remove()">ยกเลิก</button>
        <button class="ck-confirm-ok ${okSafe ? 'safe' : ''}" id="ck-ok-btn">${okText}</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const cancel = () => {
    overlay.remove();
    if (typeof onCancel === 'function') onCancel();
  };
  overlay.querySelector('.ck-confirm-btns button').onclick = cancel;
  overlay.querySelector('#ck-ok-btn').onclick = () => { overlay.remove(); onOk(); };
  overlay.addEventListener('click', e => { if (e.target === overlay) cancel(); });
}

function showSaveToast() {
  showToast('<i class="hgi-stroke hgi-cloud-upload" style="margin-right:4px;"></i>บันทึกแล้ว', 'success', 1500);
}

// ==================== MODALS ====================
