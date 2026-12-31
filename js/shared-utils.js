function openClassModal(classId) {
  editingClassId = classId || null;
  const title = document.querySelector('#modal-class h3');
  const btn = document.getElementById('btn-class-submit');
  let selectedClass = null;
  if (classId) {
    const c = appState.classes.find(x => x.id === classId);
    selectedClass = c || null;
    if (c) {
      document.getElementById('input-subject-name').value = c.subject;
      document.getElementById('input-class-name').value = numericClassName(c.className);
      const idx = appState.classes.findIndex(x => x.id === classId);
      selectedClassColorIndex = (typeof c.colorIndex === 'number') ? c.colorIndex : (idx % TT_CLASS_COLORS.length);
    }
    if (title) title.innerText = 'แก้ไขห้องเรียน';
    if (btn) btn.innerText = 'บันทึก';
  } else {
    document.getElementById('input-subject-name').value = '';
    document.getElementById('input-class-name').value = '';
    // ห้องใหม่: default เป็นสีแรกในจานสี
    selectedClassColorIndex = TT_COLOR_ORDER[0];
    if (title) title.innerText = 'เพิ่มห้องเรียนวิชาสอน';
    if (btn) btn.innerText = 'เพิ่มห้องเรียน';
  }
  populateClassAcademicYearField(selectedClass);
  selectClassStage(classStageFromClass(selectedClass));
  renderClassColorPicker();
  document.getElementById('modal-class').classList.add('show');
  document.body.classList.add('modal-open');
  if (!classId) notifyTourAction('class-modal-opened');
}

function renderClassColorPicker() {
  const box = document.getElementById('class-color-picker');
  if (!box) return;
  box.innerHTML = TT_COLOR_ORDER.map((i) => {
    const col = TT_CLASS_COLORS[i];
    const on = i === selectedClassColorIndex;
    return `<button type="button" onclick="selectedClassColorIndex=${i};renderClassColorPicker();"
      style="width:18px;height:18px;border-radius:50%;background:${col.text};cursor:pointer;padding:0;
      border:2px solid ${on ? '#fff' : 'transparent'};
      box-shadow:0 0 0 ${on ? '2px '+col.text : '1px var(--border-color)'};
      transition:transform 0.12s;transform:scale(${on ? 1.25 : 1});"></button>`;
  }).join('');
}

function closeClassModal() {
  document.getElementById('modal-class').classList.remove('show');
  document.body.classList.remove('modal-open');
  editingClassId = null;
}

function saveClass() {
  const subject = document.getElementById('input-subject-name').value.trim();
  const classNameInput = document.getElementById('input-class-name');
  const numericName = classNameInput.value.trim();
  const classStage = document.getElementById('input-class-stage')?.value === 'primary' ? 'primary' : 'secondary';
  const academicYear = Number(document.getElementById('input-class-year').value) || getCurrentThaiAcademicYear();
  if (!subject || !numericName) { showToast('กรุณากรอกข้อมูลให้ครบ', 'warning'); return; }
  if (!/^[1-6]\/[1-9][0-9]?$/.test(numericName)) {
    showToast('กรอกห้องเรียนเป็นตัวเลข เช่น 1/2, 5/4 หรือ 6/4', 'warning');
    classNameInput.focus();
    return;
  }
  const gradeNumber = numericName.split('/')[0];
  const gradeLevel = `${classStage === 'primary' ? 'p' : 'm'}${gradeNumber}`;
  const className = `${classStagePrefix(classStage)}${numericName}`;

  const isNew = !editingClassId;
  if (editingClassId) {
    const c = appState.classes.find(x => x.id === editingClassId);
    if (c) { c.subject = subject; c.className = className; c.academicYear = academicYear; c.gradeLevel = gradeLevel; c.colorIndex = selectedClassColorIndex; }
  } else {
    appState.classes.push({ id: 'c_' + Date.now(), subject, className, academicYear, gradeLevel, colorIndex: selectedClassColorIndex, students: [], attendance: {}, notes: {} });
  }
  saveState();
  closeClassModal();
  renderWebClassrooms();
  if (isNew) notifyTourAction('class-created');
}

function openStudentModal(studentId) {
  editingStudentId = studentId || null;
  const title = document.querySelector('#modal-student h3');
  const btn = document.getElementById('btn-student-submit');
  const c = appState.classes.find(x => x.id === currentClassId);
  if (studentId) {
    const s = c && c.students.find(x => x.id === studentId);
    document.getElementById('input-student-no').value = s ? (s.no || '') : '';
    document.getElementById('input-student-code').value = s ? (s.studentCode || '') : '';
    document.getElementById('input-student-name').value = s ? (s.name || '') : '';
    document.getElementById('input-student-nickname').value = s ? (s.nickname || '') : '';
    document.getElementById('input-student-comment').value = s ? (s.comment || '') : '';
    if (title) title.innerText = 'แก้ไขข้อมูลนักเรียน';
    if (btn) btn.innerText = 'บันทึก';
  } else {
    // เพิ่มใหม่: default เลขที่ = ถัดจากคนสุดท้าย, ที่เหลือว่าง
    document.getElementById('input-student-no').value = c ? (c.students.length + 1) : '';
    document.getElementById('input-student-code').value = '';
    document.getElementById('input-student-name').value = '';
    document.getElementById('input-student-nickname').value = '';
    document.getElementById('input-student-comment').value = '';
    if (title) title.innerText = 'เพิ่มนักเรียน';
    if (btn) btn.innerText = 'เพิ่ม';
  }
  document.getElementById('modal-student').classList.add('show');
  if (!studentId) notifyTourAction('student-modal-opened');
}

function closeStudentModal() { document.getElementById('modal-student').classList.remove('show'); }

function saveStudent() {
  const name = document.getElementById('input-student-name').value.trim();
  if (!name) { showToast('กรุณากรอกชื่อ', 'warning'); return; }
  if (!currentClassId) { showToast('กรุณาเลือกห้องเรียน', 'warning'); return; }
  const c = appState.classes.find(x => x.id === currentClassId);
  if (!c) return;
  const no = parseInt(document.getElementById('input-student-no').value);
  const studentCode = document.getElementById('input-student-code').value.trim();
  const nickname = document.getElementById('input-student-nickname').value.trim();
  const comment = document.getElementById('input-student-comment').value.trim();
  if (editingStudentId) {
    const s = c.students.find(x => x.id === editingStudentId);
    if (s) { s.name = name; s.no = no || s.no; s.studentCode = studentCode; s.nickname = nickname; s.comment = comment; }
  } else {
    c.students.push({ id: 's_' + Date.now(), name, no: no || (c.students.length + 1), studentCode, nickname, comment, score: 0 });
  }
  saveState();
  closeStudentModal();
  renderWebStudents();
  refreshSwipeIfOpen();
  if (!editingStudentId) notifyTourAction('student-added');
}

function openPeriodModal(dow, period) {
  currentEditDow = Number(dow);
  currentEditPeriod = Number(period);
  const existing = (appState.timetable || []).find(t => timetableEntryMatches(t, currentEditDow, currentEditPeriod));
  const existingClass = existing && appState.classes.find(c => c.id === existing.classId);
  
  document.getElementById('modal-period-info').innerText = `${DAY_NAMES[currentEditDow]} · คาบ ${currentEditPeriod}`;
  document.getElementById('modal-period-title').innerText = existing ? 'แก้ไขคาบเรียน' : 'เพิ่มคาบเรียน';
  
  const subjectSelect = document.getElementById('input-period-subject');
  const classSelect = document.getElementById('input-period-class');
  subjectSelect.innerHTML = '<option value="">-- เลือกวิชา --</option>';
  const uniqueSubjects = [...new Set(appState.classes.map(c => c.subject))];
  uniqueSubjects.forEach(s => { subjectSelect.innerHTML += `<option value="${s}">${s}</option>`; });

  if (existing) {
    subjectSelect.value = (existingClass && existingClass.subject) || existing.subject || '';
    filterPeriodClassBySubject(existing.classId);
    document.getElementById('btn-period-delete').style.display = 'block';
  } else {
    filterPeriodClassBySubject();
    document.getElementById('btn-period-delete').style.display = 'none';
  }
  if (typeof populateMobilePeriodEditor === 'function') populateMobilePeriodEditor(existing ? existing.classId : '');
  document.getElementById('modal-period').classList.add('show');
  notifyTourAction('period-modal-opened');
}

function closePeriodModal() { document.getElementById('modal-period').classList.remove('show'); }

function filterPeriodClassBySubject(preselectClassId) {
  const subject = document.getElementById('input-period-subject').value;
  const classSelect = document.getElementById('input-period-class');
  const filtered = subject
    ? appState.classes.filter(c => c.subject === subject)
    : appState.classes;
  classSelect.innerHTML = '<option value="">-- เลือกห้อง --</option>';
  filtered.forEach(c => { classSelect.innerHTML += `<option value="${c.id}">${c.className}</option>`; });
  if (preselectClassId) classSelect.value = preselectClassId;
}

function savePeriodSlot() {
  const mobileEditor = typeof isMobileView === 'function' && isMobileView();
  const mobileClassId = document.getElementById('input-period-mobile-class')?.value || '';
  const subject = document.getElementById('input-period-subject').value;
  const classId = mobileEditor ? mobileClassId : document.getElementById('input-period-class').value;
  if (!classId) { showToast(mobileEditor ? 'กรุณาเลือกวิชาและห้องเรียน' : 'กรุณาเลือกห้องเรียน', 'warning'); return; }
  const activeWeek = 'A';
  const c = appState.classes.find(x => x.id === classId);
  if (!c) { showToast('ไม่พบข้อมูลห้องเรียน กรุณาเลือกใหม่', 'warning'); return; }
  if (!mobileEditor && !subject) { showToast('กรุณาเลือกวิชา', 'warning'); return; }

  // Remove existing
  appState.timetable = (appState.timetable || []).filter(t => !timetableEntryMatches(t, currentEditDow, currentEditPeriod));
  appState.timetable.push({ dow: Number(currentEditDow), period: Number(currentEditPeriod), classId, subject: c.subject || subject, className: c.className || '', week: activeWeek });

  saveState();
  closePeriodModal();
  renderWebTimetable();
  renderWebDashboard();
  showToast('บันทึกตารางสอนแล้ว หน้าหลักอัปเดตเรียบร้อย', 'success');
  notifyTourAction('period-added');
}

function deletePeriodSlot() {
  appState.timetable = (appState.timetable || []).filter(t => !timetableEntryMatches(t, currentEditDow, currentEditPeriod));
  saveState();
  closePeriodModal();
  renderWebTimetable();
  renderWebDashboard();
  showToast('ลบคาบเรียนแล้ว', 'success');
}

function openStudentDetailModal(studentId, classId) {
  detailedStudentId = studentId;
  currentClassId = classId || currentClassId;
  const c = appState.classes.find(x => x.id === currentClassId);
  if (!c) return;
  const s = c.students.find(x => x.id === studentId);
  if (!s) return;

  document.getElementById('student-detail-name').innerText = s.nickname ? `${s.name} (${s.nickname})` : s.name;
  document.getElementById('student-detail-class').innerText = `${c.subject} (${c.className})`;
  document.getElementById('student-detail-no').value = s.no || '';
  document.getElementById('student-detail-code').value = s.studentCode || '';
  document.getElementById('student-detail-fullname').value = s.name || '';
  document.getElementById('student-detail-nickname').value = s.nickname || '';
  document.getElementById('student-detail-comment').value = s.comment || '';
  const photoPreview = document.getElementById('student-detail-photo-preview');
  if (photoPreview) {
    photoPreview.src = s.photoBase64 || '';
    photoPreview.style.display = s.photoBase64 ? 'block' : 'none';
  }
  const photoRemove = document.getElementById('student-detail-photo-remove');
  if (photoRemove) photoRemove.style.display = s.photoBase64 ? 'inline-flex' : 'none';

  // เลิกนับ/แสดงสถิติ มา-สาย-ขาด-ลา ในหน้านี้แล้ว — modal นี้เป็น "แก้ไขข้อมูล" อย่างเดียว
  // ดูรายงานเข้าเรียนได้ที่หน้ารายงาน หรือ modal สรุปนักเรียน (openStudentSummaryModal)
  document.getElementById('modal-student-detail').classList.add('show');
}

function closeStudentDetailModal() { document.getElementById('modal-student-detail').classList.remove('show'); }

function escapeStudentSummaryHtml(value) {
  return String(value || '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[ch]);
}

let studentSummaryReturnFocus = null;

// modal สรุปนักเรียน (ดูข้อมูล view-only): เข้าเรียน + คะแนน/เกรด — คนละอันกับหน้าแก้ไข
function openStudentSummaryModal(studentId, classId) {
  const c = appState.classes.find(x => x.id === (classId || currentClassId));
  if (!c) return;
  const s = c.students.find(x => x.id === studentId);
  if (!s) return;

  const realIdx = c.students.indexOf(s);
  const av = (typeof mscAvatar === 'function') ? mscAvatar(s, realIdx < 0 ? 0 : realIdx) : { bg: 'var(--primary-light)', fg: 'var(--primary)' };
  const avatarText = escapeStudentSummaryHtml((s.nickname || '').trim() || String(s.name || 'นักเรียน').trim().split(/\s+/)[0].slice(0, 1));
  const avatarClass = avatarText.length > 5 ? ' is-tiny' : (avatarText.length > 3 ? ' is-small' : '');
  const avatarEl = document.getElementById('student-summary-avatar');
  if (avatarEl) {
    avatarEl.style.setProperty('--av-bg', av.bg);
    avatarEl.style.setProperty('--av-fg', av.fg);
    const source = s.photoBase64 || (typeof mscAvatarImageSource === 'function'
      ? mscAvatarImageSource(s, realIdx < 0 ? 0 : realIdx) : '');
    avatarEl.innerHTML = source
      ? `<img class="${s.photoBase64 ? 'is-uploaded-avatar' : 'is-default-avatar'}" src="${escapeStudentSummaryHtml(source)}" alt="">`
      : `<span class="student-summary-avatar-text${avatarClass}">${avatarText || '—'}</span>`;
  }

  document.getElementById('student-summary-name').innerText = s.name || 'นักเรียน';
  const nickname = document.getElementById('student-summary-nickname');
  nickname.textContent = s.nickname ? `ชื่อเล่น ${s.nickname}` : '';
  nickname.hidden = !s.nickname;
  document.getElementById('student-summary-class').innerText = `${c.subject} (${c.className})`;
  const codeTxt = s.studentCode ? String(s.studentCode) : '—';
  document.getElementById('student-summary-idline').innerHTML =
    `<span>เลขที่ <b>${escapeStudentSummaryHtml(s.no || '—')}</b></span><span>เลขประจำตัว <b>${escapeStudentSummaryHtml(codeTxt)}</b></span>`;

  // นับเข้าเรียน (เหมือนหน้าแก้ไข)
  let p = 0, l = 0, a = 0, lv = 0;
  Object.keys(c.attendance || {}).forEach(d => {
    const st = (c.attendance[d] || {})[studentId];
    if (st === 'present') p++; else if (st === 'late') l++; else if (st === 'absent') a++; else if (st === 'leave') lv++;
  });
  document.getElementById('student-summary-present').innerText = p;
  document.getElementById('student-summary-late').innerText = l;
  document.getElementById('student-summary-absent').innerText = a;
  document.getElementById('student-summary-leave').innerText = lv;
  const pct = (typeof studentAttendancePct === 'function') ? studentAttendancePct(c, studentId) : null;
  document.getElementById('student-summary-attpct').innerText = (pct !== null && !isNaN(pct)) ? `เวลาเรียน ${pct}%` : '';

  // คะแนน + เกรด (ปพ.5) — reuse computeStudentScore
  const sc = computeStudentScore(c, studentId);
  const grade = (typeof effectiveGrade === 'function') ? effectiveGrade(c, studentId) : sc.grade;
  // Display only entered numeric marks. The score calculation remains unchanged.
  const scoreData = ensureScores(c);
  const entered = { before: false, after: false, mid: false, final: false };
  scoreData.items.forEach(item => {
    const mark = (scoreData.marks[item.id] || {})[studentId];
    if (Object.hasOwn(entered, item.bucket) &&
        (typeof mark === 'number' || (typeof mark === 'string' && mark.trim() !== '')) &&
        Number.isFinite(Number(mark))) entered[item.bucket] = true;
  });
  const anyScore = Object.values(entered).some(Boolean);
  const override = scoreData.gradeOverride?.[studentId];
  const hasOverride = override !== undefined && override !== null && String(override).trim() !== '';
  document.getElementById('student-summary-total').innerText = anyScore ? sc.total : '—';
  document.getElementById('student-summary-grade').innerText = hasOverride ? override : (anyScore ? grade : '—');
  const r1 = v => Math.round(v * 10) / 10;
  // 3 ช่องตาม ปพ.5 — คะแนนเก็บ(ก่อน+หลัง) / สอบกลางภาค / สอบปลายภาค · หาร weight จาก config.ratio
  const collect    = r1(sc.cats.before.scaled + sc.cats.after.scaled);
  const collectMax = r1(sc.cats.before.weight + sc.cats.after.weight);
  document.getElementById('student-summary-collect').innerText = entered.before || entered.after ? collect : '—';
  document.getElementById('student-summary-collect-max').innerText = `/${collectMax}`;
  document.getElementById('student-summary-mid').innerText = entered.mid ? r1(sc.cats.mid.scaled) : '—';
  document.getElementById('student-summary-mid-max').innerText = `/${r1(sc.cats.mid.weight)}`;
  document.getElementById('student-summary-final').innerText = entered.final ? r1(sc.cats.final.scaled) : '—';
  document.getElementById('student-summary-final-max').innerText = `/${r1(sc.cats.final.weight)}`;
  document.getElementById('student-summary-breakdown').innerText = anyScore ? '' : 'ยังไม่มีการกรอกคะแนน';

  // ปุ่มสะพานไปหน้าแก้ไข
  document.getElementById('student-summary-edit-btn').onclick = function () { closeStudentSummaryModal(); openStudentDetailModal(studentId, c.id); };
  // ปุ่มลบนักเรียน (ทางลบหลักบนมือถือ — แถวไม่มีปุ่มลบแล้ว)
  document.getElementById('student-summary-delete-btn').onclick = function () { currentClassId = c.id; closeStudentSummaryModal(); deleteStudent(studentId); };

  const modal = document.getElementById('modal-student-summary');
  if (!modal.classList.contains('show')) studentSummaryReturnFocus = document.activeElement;
  modal.classList.add('show');
  modal.querySelector('.student-summary-close').focus({ preventScroll: true });
}

function closeStudentSummaryModal() {
  document.getElementById('modal-student-summary').classList.remove('show');
  if (studentSummaryReturnFocus?.isConnected) studentSummaryReturnFocus.focus({ preventScroll: true });
  studentSummaryReturnFocus = null;
}

function handleStudentSummaryKeydown(event) {
  const modal = document.getElementById('modal-student-summary');
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeStudentSummaryModal();
  } else if (event.key === 'Tab') {
    const buttons = [...modal.querySelectorAll('button:not([disabled])')];
    const first = buttons[0], last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}

// แก้รหัสประจำตัวแบบ inline จากช่องในตาราง (เช็คชื่อ/จัดการรายชื่อ) — เขียนลงฟิลด์เดียวกับ modal
function setStudentCodeInline(classId, studentId, val) {
  const c = appState.classes.find(x => x.id === classId);
  if (!c) return;
  const s = c.students.find(x => x.id === studentId);
  if (!s) return;
  s.studentCode = String(val || '').trim();
  saveState();
}

function saveStudentDetailChanges() {
  const c = appState.classes.find(x => x.id === currentClassId);
  if (!c) return;
  const s = c.students.find(x => x.id === detailedStudentId);
  if (!s) return;
  const newName = document.getElementById('student-detail-fullname').value.trim();
  if (!newName) { showToast('กรุณากรอกชื่อ-นามสกุล', 'warning'); return; }
  s.name = newName;
  s.no = parseInt(document.getElementById('student-detail-no').value) || s.no;
  s.studentCode = document.getElementById('student-detail-code').value.trim();
  s.nickname = document.getElementById('student-detail-nickname').value.trim();
  s.comment = document.getElementById('student-detail-comment').value.trim();
  saveState();
  closeStudentDetailModal();
  // ถ้าเปิดจากหน้าเช็คชื่อ → refresh ทั้งการ์ดมือถือ + ตารางเดสก์ท็อป (กันข้อมูลค้างหลังแก้ไข)
  // refreshSwipeIfOpen() คงตัวนักเรียนที่กำลังแสดงไว้ (ไม่กระโดดข้ามคน) เพราะคนปัจจุบันยังไม่ถูกเช็ค
  const swipeOverlay = document.getElementById('swipe-overlay');
  if (swipeOverlay && swipeOverlay.classList.contains('show')) {
    refreshSwipeIfOpen();
  } else if (appState.activeWebScreen === 'scores' && typeof scoreCurrentClassId !== 'undefined' && scoreCurrentClassId) {
    // แก้จากหน้าคะแนน → refresh ตารางคะแนน (ชื่อ/รหัส/เลขที่อัปเดต ลิ้งกับข้อมูลชุดเดียว)
    renderScoreMatrix(c);
  } else {
    renderWebStudents();
  }
}


// ==================== DELETE / MANAGE ====================
function deleteCurrentClass() {
  showConfirm('ลบห้องเรียนนี้?', () => {
    appState.classes = appState.classes.filter(x => x.id !== currentClassId);
    appState.timetable = appState.timetable.filter(p => p.classId !== currentClassId);
    saveState();
    currentClassId = null;
    renderWebClassrooms();
  }, { title: 'ลบห้องเรียน', icon: '🗑️', okText: 'ลบ' });
}

function deleteClassById(classId) {
  const c = appState.classes.find(x => x.id === classId);
  if (!c) return;
  showConfirm(`รายชื่อ ${c.students.length} คน และสถิติทั้งหมดจะถูกลบถาวร`, () => {
    appState.classes = appState.classes.filter(x => x.id !== classId);
    appState.timetable = appState.timetable.filter(p => p.classId !== classId);
    if (currentClassId === classId) currentClassId = null;
    saveState();
    renderWebClassrooms();
    renderWebDashboard();
  }, { title: `ลบห้อง "${c.subject} (${c.className})"?`, icon: '⚠️', okText: 'ลบถาวร' });
}

function deleteStudent(studentId) {
  const c = appState.classes.find(x => x.id === currentClassId);
  if (!c) return;
  const s = c.students.find(x => x.id === studentId);
  if (!s) return;
  showConfirm(`ลบ "${s.name}" ออกจากห้องเรียน?`, () => {
    c.students = c.students.filter(x => x.id !== studentId);
    c.students.forEach((s,i) => s.no = i + 1);
    Object.keys(c.attendance || {}).forEach(d => { delete c.attendance[d][studentId]; });
    saveState();
    showToast('ลบนักเรียนแล้ว', 'success');
    renderWebStudents();
  }, { title: `ลบ "${s.name}"?`, icon: '🗑️', okText: 'ลบ' });
}

function deleteAllStudentsInClass(classId) {
  const c = appState.classes.find(x => x.id === classId);
  if (!c) return;
  if (c.students.length === 0) {
    showToast('ไม่มีนักเรียนในห้องนี้', 'info');
    return;
  }
  showConfirm(`ข้อมูลการเช็คชื่อทั้งหมดจะหายไปด้วย`, () => {
    c.students = [];
    c.attendance = {};
    saveState();
    showToast('ลบรายชื่อนักเรียนทั้งหมดแล้ว', 'success');
    renderWebStudents();
  }, { title: `ลบนักเรียน ${c.students.length} คน?`, icon: '⚠️', okText: 'ลบทั้งหมด' });
}

// ==================== STATE MANAGEMENT ====================
function initAppState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    appState = JSON.parse(saved);
    appState.classes = Array.isArray(appState.classes) ? appState.classes : [];
    const savedTimetable = JSON.stringify(appState.timetable || []);
    appState.timetable = normalizeTimetableEntries(appState.timetable);
    appState.timetableWeek = 'A';
    // Migrate: add periodSettings if missing
    if (!appState.periodSettings) {
      appState.periodSettings = { startTime: '08:30', duration: 50, breakTime: 0, count: 7 };
    }
    pruneEmptyAttendance();
    if (savedTimetable !== JSON.stringify(appState.timetable)) saveStateLocalOnly(false);
  }
  else { initAppStateDefault(); }
  if (typeof initializeRelationalBaseline === 'function') {
    initializeRelationalBaseline(appState, localStorage.getItem('classmanager_email'));
  }
}

// ลบ record เช็คชื่อที่ว่างเปล่า (ไม่มีนักเรียนสักคน) — กันรายงานนับเป็น "คาบ 0%" ค้าง
// เกิดจากโค้ดเก่าที่เก็บ c.attendance[date] = {} ตอนล้าง/ยกเลิกเช็ค. คืน true ถ้ามีการลบ
function pruneEmptyAttendance() {
  let changed = false;
  (appState.classes || []).forEach(c => {
    if (!c.attendance) return;
    Object.keys(c.attendance).forEach(d => {
      const rec = c.attendance[d];
      if (!rec || Object.keys(rec).length === 0) { delete c.attendance[d]; changed = true; }
    });
  });
  return changed;
}

function initAppStateDefault() {
  appState.classes = [];
  appState.timetable = [];
  appState.timetableWeek = 'A';
  appState.periodSettings = { startTime: '08:30', duration: 50, breakTime: 0, count: 7 };
  appState.lastModified = 0; // Extremely old so it ALWAYS pulls from cloud if exists
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
}

function generateMockHistory(classId, totalDays) {
  const mock = {};
  const today = new Date();
  let offset = 1, added = 0;
  const dows = { m11: [1,3,5], m12: [2,4] };
  const targets = dows[classId] || [1];
  while (added < totalDays) {
    const d = new Date(today); d.setDate(today.getDate() - offset);
    if (targets.includes(d.getDay())) {
      const key = d.toISOString().split('T')[0];
      const rec = {};
      if (classId === 'm11') { rec.m11_s1='present'; rec.m11_s2='present'; rec.m11_s3 = (added===2||added===4)?'absent':'present'; }
      else { rec.m12_s1 = added===1?'late':'present'; rec.m12_s2 = added===3?'absent':'present'; rec.m12_s3='present'; }
      mock[key] = rec;
      added++;
    }
    offset++;
  }
  return mock;
}

let _storageWarnShown = false;
function saveStateLocalOnly(updateTime = true) {
  if (updateTime) appState.lastModified = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
    _storageWarnShown = false;
  } catch (e) {
    if (!_storageWarnShown) {
      _storageWarnShown = true;
      showToast('⚠️ พื้นที่เก็บข้อมูลเต็ม — <a href="clear-cache.html" style="color:#fbbf24;text-decoration:underline;">คลิกล้าง Cache</a>', 'warning', 8000);
    }
  }
}

let _cloudPushTimer = null;
function saveState() {
  localStorage.removeItem('classkru_skip_sync');
  saveStateLocalOnly();
  if (typeof relationalMode !== 'undefined') {
    if (relationalMode === 'ready') {
      persistRelationalState(appState);
      return;
    }
    // Keep edits local while the table capability check is temporarily unavailable.
    // A deployment known to be legacy still uses the whole-document fallback below.
    if (relationalMode === 'unknown') return;
  }
  clearTimeout(_cloudPushTimer);
  _cloudPushTimer = setTimeout(() => {
    const email = localStorage.getItem('classmanager_email');
    if (email && supabaseClient) {
      pushStateToCloudDirectly(email, appState);
      if (typeof probeRelationalAfterLegacySave === 'function') probeRelationalAfterLegacySave(email);
    }
  }, 500);
}

async function syncBackgroundCloud(email) {
  if (!supabaseClient) { updateCloudStatus('offline', 'ยังบันทึกออนไลน์ไม่ได้'); return; }
  if (localStorage.getItem('classkru_skip_sync')) {
    updateCloudStatus('online', 'ล้างข้อมูลแล้ว');
    return;
  }
  try {
    updateCloudStatus('syncing', 'กำลังตรวจข้อมูลล่าสุด...');
    if (typeof trySyncRelationalState === 'function' && await trySyncRelationalState(email)) {
      if (typeof refreshQrScoreSetupAfterCloudSync === 'function') refreshQrScoreSetupAfterCloudSync();
      return;
    }
    const { data, error } = await supabaseClient.from('classmanager_profiles').select('state').eq('email', email).single();
    if (error && error.code !== 'PGRST116') throw error;
    if (data && data.state) {
      const cloudState = data.state;
      const cloudModified = cloudState.lastModified || 0;
      const localModified = appState.lastModified || 0;
      
      // Pull from cloud if it's newer, or if we have no classes locally but cloud does
      if (cloudModified > localModified || (cloudState.classes && cloudState.classes.length > 0 && appState.classes.length === 0)) {
        appState = cloudState;
        appState.classes = Array.isArray(appState.classes) ? appState.classes : [];
        const cloudTimetable = JSON.stringify(appState.timetable || []);
        appState.timetable = normalizeTimetableEntries(appState.timetable);
        appState.timetableWeek = 'A';
        pruneEmptyAttendance();
        const timetableMigrated = cloudTimetable !== JSON.stringify(appState.timetable);
        if (timetableMigrated) appState.lastModified = Date.now();
        saveStateLocalOnly(false);
        if (timetableMigrated) {
          await pushStateToCloudDirectly(email, appState);
        }
        updateProfileImages();
        // deep-link (LINE OA) ชนะ activeWebScreen ที่ค้างใน cloud — แต่ถ้าผู้ใช้เปลี่ยนหน้าเองแล้ว pendingDeepLink=null
        navigateToWebScreen(pendingDeepLink || appState.activeWebScreen || 'dashboard', pendingDeepLinkParam);
      } else if (localModified > cloudModified) {
        await pushStateToCloudDirectly(email, appState);
      }
    } else {
      // Legacy fallback only; relational deployments create teacher_profiles instead.
      await pushStateToCloudDirectly(email, appState);
    }
    updateCloudStatus('online', 'ข้อมูลเป็นปัจจุบัน');
  } catch (err) {
    console.warn('Cloud sync error:', err);
    updateCloudStatus('offline', 'ยังบันทึกออนไลน์ไม่ได้');
  }
  if (typeof refreshQrScoreSetupAfterCloudSync === 'function') refreshQrScoreSetupAfterCloudSync();
}

let _cloudWriteQueue = Promise.resolve();

// ทุกจุดเขียน state ใช้คิวเดียวกัน ป้องกัน request เก่าที่ช้ากว่าเขียนทับคะแนนล่าสุด
function enqueueCloudStateWrite(email, state, options = {}) {
  const strict = Boolean(options.strict);
  const snapshot = typeof structuredClone === 'function' ? structuredClone(state) : JSON.parse(JSON.stringify(state));
  const write = async () => {
    updateCloudStatus('syncing', 'กำลังบันทึก...');
    if (!supabaseClient) throw new Error('Supabase client unavailable');
    const { error } = await supabaseClient.from('classmanager_profiles').upsert({ email, state: snapshot, updated_at: new Date().toISOString() });
    if (error) throw error;
    updateCloudStatus('online', 'บันทึกแล้ว');
  };
  const queued = _cloudWriteQueue.then(write, write);
  _cloudWriteQueue = queued.catch(() => {});
  if (strict) return queued;
  return queued.catch(err => {
    console.warn(err);
    updateCloudStatus('offline', 'ยังบันทึกออนไลน์ไม่ได้');
  });
}

async function pushStateToCloudDirectly(email, state) {
  return enqueueCloudStateWrite(email, state);
}

function updateCloudStatus(status, text) {
  const dot = document.getElementById('cloud-sync-dot');
  const textEl = document.getElementById('cloud-sync-text');
  if (!dot || !textEl) return;
  textEl.innerText = text;
  const colors = { online:'var(--color-present)', syncing:'var(--color-leave)', offline:'var(--color-absent)' };
  dot.style.backgroundColor = colors[status] || 'var(--text-muted)';
}

function calculateAttendancePercentage(c) {
  const today = getTodayString();
  const dates = Object.keys(c.attendance || {}).filter(d => d <= today);
  if (dates.length === 0 || c.students.length === 0) return 0;
  // คนที่ยังไม่ได้เช็ค (ไม่มีข้อมูล) = ไม่นับ — หารเฉพาะช่องที่เช็คจริง
  let present = 0, checked = 0;
  dates.forEach(d => {
    c.students.forEach(s => {
      const st = (c.attendance[d] || {})[s.id];
      if (!st) return;
      checked++;
      if (st === 'present' || st === 'late' || st === 'leave') present++;
    });
  });
  return checked > 0 ? Math.round((present / checked) * 100) : 0;
}

function logoutTeacher() {
  showConfirm('ออกจากระบบ ClassKru?', async () => {
    localStorage.removeItem('classmanager_email');
    localStorage.removeItem(STORAGE_KEY);
    if (supabaseClient) await supabaseClient.auth.signOut();
    window.location.reload();
  }, { title: 'ออกจากระบบ', icon: '👋', okText: 'ออก', okSafe: true });
}

async function forcePullFromCloud() {
  const email = localStorage.getItem('classmanager_email');
  if (!email || !supabaseClient) return;
  localStorage.removeItem('classkru_skip_sync');
  try {
    updateCloudStatus('syncing', 'กำลังดึงข้อมูล...');
    if (typeof relationalMode !== 'undefined' && relationalMode === 'ready') {
      const pulled = await forcePullRelationalState();
      if (pulled) {
        showToast('ดึงข้อมูลล่าสุดในบัญชีสำเร็จ! 🎉', 'success', 1500);
        setTimeout(() => window.location.reload(), 1000);
        return;
      }
    }
    const { data, error } = await supabaseClient.from('classmanager_profiles').select('state').eq('email', email).single();
    if (error && error.code !== 'PGRST116') throw error;
    if (data && data.state) {
      appState = data.state;
      appState.classes = Array.isArray(appState.classes) ? appState.classes : [];
      appState.timetable = normalizeTimetableEntries(appState.timetable);
      appState.timetableWeek = 'A';
      pruneEmptyAttendance();
      appState.lastModified = Date.now(); // Stamp it so it becomes the latest local
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
      showToast('ดึงข้อมูลล่าสุดในบัญชีสำเร็จ! 🎉', 'success', 1500);
      setTimeout(() => window.location.reload(), 1000);
    } else {
      showToast('ไม่พบข้อมูลที่บันทึกไว้ในบัญชี', 'warning');
      updateCloudStatus('online', 'ข้อมูลเป็นปัจจุบัน');
    }
  } catch (err) {
    console.warn(err);
    showToast('เกิดข้อผิดพลาดในการดึงข้อมูล', 'error');
    updateCloudStatus('offline', 'ยังบันทึกออนไลน์ไม่ได้');
  }
}

function resetApplicationData() {
  showConfirm('ข้อมูลในบัญชีจะไม่หาย ระบบจะล้างเฉพาะข้อมูลที่เก็บไว้ในเครื่องนี้', () => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.setItem('classkru_skip_sync', '1');
    showToast('ล้างข้อมูลในเครื่องแล้ว', 'success', 1200);
    setTimeout(() => window.location.reload(), 800);
  }, { title: 'ล้างข้อมูลในเครื่อง?', icon: '🔄', okText: 'ล้างข้อมูล', okSafe: true });
}

function deleteAllDataEverywhere() {
  showConfirm('ข้อมูลจะถูกนำออกจากหน้าครูทุกเครื่อง และเก็บสำเนาที่ลบไว้สำหรับการกู้คืน', async () => {
    const email = localStorage.getItem('classmanager_email');
    if (!email || !supabaseClient) {
      showToast('ยังเชื่อมต่อระบบไม่ได้ ข้อมูลจึงยังไม่ถูกลบ', 'error');
      return;
    }
    try {
      const emptyState = { ...appState, classes: [], timetable: [], lastModified: Date.now() };
      if (typeof relationalMode !== 'undefined' && relationalMode === 'ready') {
        await persistRelationalState(emptyState, { strict: true });
      } else if (typeof relationalMode === 'undefined' || relationalMode === 'legacy') {
        await enqueueCloudStateWrite(email, emptyState, { strict: true });
      } else {
        throw new Error('ยังตรวจสอบระบบตารางไม่สำเร็จ');
      }
      appState = emptyState;
      localStorage.setItem('classkru_skip_sync', '1');
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      console.warn('Delete cloud error:', e);
      updateCloudStatus('offline', 'ลบไม่สำเร็จ');
      showToast('ลบข้อมูลไม่สำเร็จ ข้อมูลเดิมยังอยู่ กรุณาลองใหม่', 'error');
      return;
    }
    showToast('ลบข้อมูลทั้งหมดแล้ว', 'success', 1200);
    setTimeout(() => window.location.reload(), 800);
  }, { title: 'นำข้อมูลทั้งหมดออก?', icon: '🗑️', okText: 'นำข้อมูลออก' });
}

// ==================== OCR SCAN IMPORT ====================
let ocrTargetClassId = null;
let ocrExtractedNames = [];

// Core workspace controls remain visible when the external icon font is unavailable.
function ckUiIcon(name) {
  const paths = {
    'hgi-edit-02': '<path d="m14 5 5 5M4 20l4.5-1 12-12a2.1 2.1 0 0 0-3-3l-12 12L4 20Z"/>',
    'hgi-delete-02': '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 10v7m4-7v7"/>',
    'hgi-tick-02': '<path d="m4 12 5 5L20 6"/>',
    'hgi-clock-01': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
    'hgi-cancel-01': '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
    'hgi-qr-code': '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4v4h-7v-4m7-3v3"/>',
    'hgi-shuffle': '<path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 4-3 5-6m3-5c1-1 2-1 4-1h3m-4-4 4 4-4 4"/>',
    'hgi-user-group': '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
    'hgi-alarm-clock': '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M3 5l4-3m10 0 4 3"/>',
    'hgi-timer-02': '<circle cx="12" cy="14" r="8"/><path d="M9 2h6m-3 0v4m0 4v4l3 2m4-9 2-2"/>',
    'hgi-dice-faces-05': '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 8h.1m8 0h.1M12 12h.1m-4 4h.1m8 0h.1"/>',
    'hgi-magic-wand-01': '<path d="m4 20 12-12 4 4L8 24M13 11l4 4M5 3v5m-2.5-2.5h5M18 2v4m-2-2h4"/>',
    'hgi-maximize-01': '<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>',
    'hgi-file-02': '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>'
  };
  return paths[name] ? '<svg class="ck-ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + paths[name] + '</svg>' : '';
}

// Account-scoped tool preferences contain tool IDs only.
function ckToolboxPreferences(next) {
  try {
    const account = localStorage.getItem('classmanager_email');
    if (!account) return { favorites: [], recent: [] };
    const key = 'classkru-toolbox:' + encodeURIComponent(account.trim().toLowerCase());
    if (next) localStorage.setItem(key, JSON.stringify(next));
    const data = JSON.parse(localStorage.getItem(key) || '{}');
    return { favorites: Array.isArray(data.favorites) ? data.favorites : [], recent: Array.isArray(data.recent) ? data.recent : [] };
  } catch (_) { return { favorites: [], recent: [] }; }
}
