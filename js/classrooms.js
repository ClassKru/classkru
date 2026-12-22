const CLASSROOM_GRADE_OPTIONS = [
  { value: 'k1', label: 'อนุบาล 1' }, { value: 'k2', label: 'อนุบาล 2' }, { value: 'k3', label: 'อนุบาล 3' },
  { value: 'p1', label: 'ป.1' }, { value: 'p2', label: 'ป.2' }, { value: 'p3', label: 'ป.3' },
  { value: 'p4', label: 'ป.4' }, { value: 'p5', label: 'ป.5' }, { value: 'p6', label: 'ป.6' },
  { value: 'm1', label: 'ม.1' }, { value: 'm2', label: 'ม.2' }, { value: 'm3', label: 'ม.3' },
  { value: 'm4', label: 'ม.4' }, { value: 'm5', label: 'ม.5' }, { value: 'm6', label: 'ม.6' },
  { value: 'voc1', label: 'ปวช.1' }, { value: 'voc2', label: 'ปวช.2' }, { value: 'voc3', label: 'ปวช.3' },
  { value: 'highvoc1', label: 'ปวส.1' }, { value: 'highvoc2', label: 'ปวส.2' },
  { value: 'other', label: 'อื่น ๆ' }
];

let classroomFilterYear = null;
let classroomFilterGrade = 'all';

function getCurrentThaiAcademicYear(date = new Date()) {
  // ปีการศึกษาไทยเริ่มช่วงเดือนพฤษภาคม: ม.ค.–เม.ย. ยังเป็นปีการศึกษาก่อนหน้า
  return date.getFullYear() + (date.getMonth() < 4 ? 542 : 543);
}

function getClassAcademicYear(c) {
  const year = Number(c && c.academicYear);
  return Number.isFinite(year) && year > 0 ? year : getCurrentThaiAcademicYear();
}

function sortClassroomsForDisplay(classes) {
  const gradeOrder = new Map(CLASSROOM_GRADE_OPTIONS.map((option, index) => [option.value, index]));
  return classes
    .map((classroom, index) => ({ classroom, index }))
    .sort((a, b) => {
      const yearDiff = getClassAcademicYear(b.classroom) - getClassAcademicYear(a.classroom);
      if (yearDiff) return yearDiff;

      const gradeDiff = (gradeOrder.get(inferClassGrade(a.classroom)) ?? gradeOrder.size)
        - (gradeOrder.get(inferClassGrade(b.classroom)) ?? gradeOrder.size);
      if (gradeDiff) return gradeDiff;

      const classNameDiff = String(a.classroom.className || '').localeCompare(
        String(b.classroom.className || ''), 'th', { numeric: true, sensitivity: 'base' }
      );
      if (classNameDiff) return classNameDiff;

      const subjectDiff = String(a.classroom.subject || '').localeCompare(
        String(b.classroom.subject || ''), 'th', { sensitivity: 'base' }
      );
      return subjectDiff || a.index - b.index;
    })
    .map(({ classroom }) => classroom);
}

function inferClassGrade(c) {
  if (c && CLASSROOM_GRADE_OPTIONS.some(o => o.value === c.gradeLevel)) return c.gradeLevel;
  const name = String((c && c.className) || '').replace(/\s+/g, '').toLowerCase();
  let match = name.match(/(?:อนุบาล|อ\.?)([1-3])/);
  if (match) return `k${match[1]}`;
  match = name.match(/ปวส\.?([1-2])/);
  if (match) return `highvoc${match[1]}`;
  match = name.match(/ปวช\.?([1-3])/);
  if (match) return `voc${match[1]}`;
  match = name.match(/ป\.?([1-6])/);
  if (match) return `p${match[1]}`;
  match = name.match(/ม\.?([1-6])/);
  if (match) return `m${match[1]}`;
  // ClassKru เน้นครูมัธยม: ชื่อย่อแบบ 5/1 จึงตีความเป็น ม.5
  match = name.match(/^([1-6])(?:\/|-)/);
  if (match) return `m${match[1]}`;
  return 'other';
}

function renderClassroomFilters(classes) {
  const bar = document.getElementById('classroom-filterbar');
  const yearSelect = document.getElementById('classroom-filter-year');
  const gradeSelect = document.getElementById('classroom-filter-grade');
  if (!bar || !yearSelect || !gradeSelect) return;
  bar.style.display = classes.length ? '' : 'none';
  if (!classes.length) return;

  const years = [...new Set(classes.map(getClassAcademicYear))].sort((a, b) => b - a);
  if (classroomFilterYear === null) classroomFilterYear = String(years[0] || getCurrentThaiAcademicYear());
  if (classroomFilterYear !== 'all' && !years.includes(Number(classroomFilterYear))) classroomFilterYear = String(years[0]);
  yearSelect.innerHTML = '<option value="all">ทุกปีการศึกษา</option>'
    + years.map(y => `<option value="${y}">ปีการศึกษา ${y}</option>`).join('');
  yearSelect.value = classroomFilterYear;

  const availableGrades = [...new Set(classes
    .filter(c => classroomFilterYear === 'all' || getClassAcademicYear(c) === Number(classroomFilterYear))
    .map(inferClassGrade))];
  const gradeOptions = CLASSROOM_GRADE_OPTIONS.filter(o => availableGrades.includes(o.value));
  if (classroomFilterGrade !== 'all' && !availableGrades.includes(classroomFilterGrade)) classroomFilterGrade = 'all';
  gradeSelect.innerHTML = '<option value="all">ทุกระดับชั้น</option>'
    + gradeOptions.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
  gradeSelect.value = classroomFilterGrade;
}

function setClassroomFilter(key, value) {
  if (key === 'year') {
    classroomFilterYear = value;
    classroomFilterGrade = 'all';
  } else if (key === 'grade') {
    classroomFilterGrade = value;
  }
  closeClassMenu();
  renderWebClassrooms();
}

function resetClassroomFilters() {
  classroomFilterYear = 'all';
  classroomFilterGrade = 'all';
  renderWebClassrooms();
}

function classStageFromClass(c) {
  const gradeLevel = String((c && c.gradeLevel) || '').toLowerCase();
  const className = String((c && c.className) || '').replace(/\s+/g, '').toLowerCase();
  if (gradeLevel.startsWith('p') || /^ป\.?[1-6]/.test(className)) return 'primary';
  return 'secondary';
}

function classStagePrefix(stage) {
  return stage === 'primary' ? 'ป.' : 'ม.';
}

function selectClassStage(stage) {
  const selected = stage === 'primary' ? 'primary' : 'secondary';
  const input = document.getElementById('input-class-stage');
  if (input) input.value = selected;
  document.querySelectorAll('.ck-class-stage-tab').forEach(button => {
    const active = button.dataset.stage === selected;
    button.classList.toggle('active', active);
    button.setAttribute('aria-checked', active ? 'true' : 'false');
  });
  const prefix = document.getElementById('class-name-prefix');
  if (prefix) prefix.textContent = classStagePrefix(selected);
}

function formatClassroomNumberInput(input) {
  // รองรับความเคยชินทั้งสองแบบ: 1/2 คงเครื่องหมาย / ไว้ และ 12 ช่วยจัดเป็น 1/2
  const raw = String(input.value || '');
  const digits = raw.replace(/\D/g, '').slice(0, 3);
  if (raw.includes('/')) {
    input.value = digits ? `${digits[0]}/${digits.slice(1)}` : '';
  } else {
    input.value = digits.length > 1 ? `${digits[0]}/${digits.slice(1)}` : digits;
  }
  input.setCustomValidity('');
}

function numericClassName(value) {
  const match = String(value || '').replace(/\s+/g, '').match(/(?:[อปม]\.?|ปวช\.?|ปวส\.?)?([1-6])\/([0-9]{1,2})/i);
  return match ? `${match[1]}/${match[2]}` : String(value || '');
}

function populateClassAcademicYearField(c) {
  const yearSelect = document.getElementById('input-class-year');
  if (!yearSelect) return;
  const current = getCurrentThaiAcademicYear();
  const selectedYear = c ? getClassAcademicYear(c) : current;
  const years = [...new Set([selectedYear, current + 1, current, current - 1, current - 2])].sort((a, b) => b - a);
  yearSelect.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('');
  yearSelect.value = String(selectedYear);
}

function renderWebClassrooms() {
  const container = document.getElementById('web-classrooms-grid');
  if (!container) return;
  container.innerHTML = '';
  const allClasses = appState.classes || [];
  renderClassroomFilters(allClasses);
  if (allClasses.length === 0) {
    container.innerHTML = '<div class="empty-state ck-classroom-empty" style="grid-column:1/-1;"><div class="ck-classroom-empty-icon"><i class="hgi-stroke hgi-school"></i></div><p>ยังไม่มีห้องเรียน เริ่มสร้างวิชาสอนแรกของคุณได้เลย</p><button class="btn btn-primary ck-empty-classroom-cta" onclick="openClassModal()"><span class="ck-empty-classroom-plus" aria-hidden="true"></span><span>เพิ่มห้องเรียน</span></button></div>';
    return;
  }
  const filteredClasses = allClasses.filter(c => {
    const yearMatches = classroomFilterYear === 'all' || getClassAcademicYear(c) === Number(classroomFilterYear);
    const gradeMatches = classroomFilterGrade === 'all' || inferClassGrade(c) === classroomFilterGrade;
    return yearMatches && gradeMatches;
  });
  const sortedClasses = sortClassroomsForDisplay(filteredClasses);
  const summary = document.getElementById('classroom-filter-summary');
  if (summary) summary.textContent = `แสดง ${sortedClasses.length} จาก ${allClasses.length} วิชา`;
  if (!sortedClasses.length) {
    container.innerHTML = '<div class="empty-state ck-classroom-filter-empty" style="grid-column:1/-1;"><i class="hgi-stroke hgi-filter-horizontal" style="font-size:2.4rem;"></i><p>ไม่พบห้องเรียนในหมวดที่เลือก</p><button class="btn" onclick="resetClassroomFilters()"><i class="hgi-stroke hgi-cancel-circle"></i> ล้างตัวกรอง</button></div>';
    return;
  }
  sortedClasses.forEach(c => {
    const pct = calculateAttendancePercentage(c);
    const pctColor = pct >= 80 ? 'var(--color-present)' : pct >= 60 ? 'var(--color-late-text)' : 'var(--color-absent)';
    const col = getClassColor(c.id);
    const card = document.createElement('div');
    card.className = 'card ck-class-card';
    card.dataset.studioRoom = String(c.id);
    // แตะตัวการ์ด = เปิดแฟ้มนักเรียนของห้องนั้น · เช็คชื่อยังเป็นปุ่ม action ชัดเจนด้านล่าง
    // เคยตัดปุ่มพวกนี้ออกไปให้การ์ดสะอาด แล้วพบว่าทำให้ต้องมีสถานะซ่อนคอยเดาปลายทางแทน
    // ซึ่งสับสนกว่ามาก รอบนี้เอากลับมาเป็นไอคอนล้วน เตี้ยกว่าปุ่มชุดเดิม
    card.style.cssText = `padding:0;gap:0;cursor:pointer;--cc:${col.text};${studioTileStyle(c.subject)};`;
    card.onclick = () => enterClassRoom(c.id);
    card.innerHTML = `
      <div class="studio-class-art" aria-hidden="true">${studioRoomCoverMarkup(c)}</div>
      <div style="padding:16px 18px;display:flex;align-items:flex-start;gap:8px;">
        <div style="flex:1;min-width:0;">
          <strong style="font-size:1.05rem;font-weight:700;display:flex;align-items:center;gap:9px;line-height:1.2;"><span class="ck-class-dot" style="width:11px;height:11px;border-radius:50%;background:${col.text};flex-shrink:0;"></span>${c.subject}</strong>
          <span class="subtitle ck-class-sub" style="display:block;">${c.className} · <span style="font-weight:700;color:var(--text-main);">${c.students.length}</span> คน</span>
          <div class="progress-container" style="margin-top:12px;">
            <div class="progress-label-row"><span>เข้าเรียน</span><span style="font-weight:800;color:${pctColor};">${pct}%</span></div>
            <div class="progress-bar-bg"><div class="progress-bar-fill" style="width:${pct}%;background:${col.text};"></div></div>
          </div>
        </div>
        <button class="ck-class-menu-btn" aria-label="จัดการห้องเรียน" title="จัดการห้องเรียน" onclick="event.stopPropagation();toggleClassMenu(event,'${c.id}')"><i class="hgi-stroke hgi-settings-01"></i></button>
      </div>
      <div class="ck-class-actions">
        <button onclick="event.stopPropagation();switchClassTab('scores','${c.id}')"><i class="hgi-stroke hgi-award-01"></i><span>คะแนน</span></button>
        <button onclick="event.stopPropagation();switchClassTab('checkin','${c.id}')"><i class="hgi-stroke hgi-task-done-01"></i><span>เช็คชื่อ</span></button>
        <button class="ck-class-students-btn" onclick="event.stopPropagation();manageStudentsFromCard('${c.id}')"><i class="hgi-stroke hgi-user-multiple"></i><span>รายชื่อ</span></button>
        <button onclick="event.stopPropagation();switchClassTab('reports','${c.id}')"><i class="hgi-stroke hgi-pie-chart"></i><span>การเข้าเรียน</span></button>
      </div>`;
    container.appendChild(card);
  });
}

// เมนู ⋮ ต่อการ์ดห้อง — ยุบ แก้ไข/นำเข้า/สถิติ/ลบ ไว้ที่เดียว (append body กัน overflow:hidden ของการ์ดตัด)
function toggleClassMenu(ev, classId) {
  ev.stopPropagation();
  const existing = document.getElementById('ck-class-menu');
  const wasFor = existing ? existing.dataset.for : null;
  closeClassMenu();
  if (wasFor === classId) return; // กดปุ่มเดิมซ้ำ = ปิด
  const trigger = ev.currentTarget;
  const r = trigger.getBoundingClientRect();
  const menu = document.createElement('div');
  menu.id = 'ck-class-menu';
  menu.className = 'ck-class-menu';
  menu.dataset.for = classId;
  menu.innerHTML = `
    <button class="studio-cover-menu"><i class="hgi-stroke hgi-image-01"></i><span>เปลี่ยนภาพปก</span></button>
    <button onclick="closeClassMenu();openClassModal('${classId}')"><i class="hgi-stroke hgi-pencil-edit-02"></i><span>แก้ไข</span></button>
    <button onclick="closeClassMenu();triggerDirectClassExcelImport('${classId}')"><i class="hgi-stroke hgi-file-import"></i><span>นำเข้ารายชื่อ</span></button>
    <button onclick="closeClassMenu();viewWebClassReport('${classId}')"><i class="hgi-stroke hgi-pie-chart"></i><span>สถิติ</span></button>
    <button class="danger" onclick="closeClassMenu();deleteClassById('${classId}')"><i class="hgi-stroke hgi-delete-02"></i><span>ลบ</span></button>`;
  menu.querySelector(".studio-cover-menu").onclick = () => { closeClassMenu(); openStudioCoverEditor(classId, trigger); };
  document.body.appendChild(menu);
  menu.style.top = (r.bottom + window.scrollY + 6) + 'px';
  menu.style.left = (r.right + window.scrollX - menu.offsetWidth) + 'px';
  setTimeout(() => document.addEventListener('click', closeClassMenuOnOutside), 0);
}

function closeClassMenu() {
  const m = document.getElementById('ck-class-menu');
  if (m) m.remove();
  document.removeEventListener('click', closeClassMenuOnOutside);
}

function closeClassMenuOnOutside(e) {
  const m = document.getElementById('ck-class-menu');
  if (m && !m.contains(e.target)) closeClassMenu();
}

function startWebClassroomsCheckin(classId) {
  currentClassId = classId;
  navigateToWebScreen('attendance');
}

function manageStudentsFromCard(classId) {
  navigateToWebScreen('students', classId);
  notifyTourAction('students-opened');
}

// ==================== แถบแท็บภายในห้อง (detail tabs) — template กลางอันเดียว ใช้ทุกหน้า ====================
// เสียบใต้หัวจอของแต่ละหน้า (คะแนน/นักเรียน/รายงาน) — ปุ่ม action เดิมของแต่ละหน้าอยู่ที่เดิม
// แตะตัวการ์ดห้อง → แฟ้มนักเรียนของห้องนั้น เป็น default ตามบริบทใหม่ของ ClassKru
// งาน action เร็ว (เช็คชื่อ/คะแนน/การเข้าเรียน) เป็นปุ่มที่มองเห็นบนการ์ด ดู renderWebClassrooms
//
// เคยลองให้ระบบเดาปลายทางมาแล้ว 2 แบบ ถอยออกทั้งคู่:
//   1. จำแท็บล่าสุดข้ามเซสชัน — ครูลืมไปแล้วว่าครั้งก่อนออกจากแท็บไหน
//   2. ธงทางเข้าจาก bottom nav — การ์ดใบเดียวกันแตะแล้วได้คนละหน้าแล้วแต่ว่าเดินมาทางไหน
// บทเรียน: การ์ด 1 ใบพาไป 4 หน้าไม่ได้ ถ้าปลายทางมีหลายอันก็ต้องมีปุ่มหลายอันให้เห็น
function enterClassRoom(classId) {
  switchClassTab('students', classId);
}

function renderClassTabBar(classId, active) {
  // มีห้องเดียว = แตะชื่อห้องแล้วไม่เกิดอะไร → ซ่อนลูกศรสลับห้อง (CSS อ่านคลาสนี้)
  // ตั้งที่นี่เพราะทุกหน้าในห้องเรียกฟังก์ชันนี้ตอน render และจำนวนห้องเปลี่ยนได้ระหว่างใช้งาน
  document.body.classList.toggle('ck-one-class', (appState.classes || []).length < 2);
  const tabs = [
    { key: 'checkin',  label: 'เช็คชื่อ',     icon: 'hgi-task-done-01' },
    { key: 'scores',   label: 'คะแนน',       icon: 'hgi-award-01' },
    { key: 'students', label: 'รายชื่อนักเรียน', icon: 'hgi-user-multiple' },
    { key: 'reports',  label: 'การเข้าเรียน', icon: 'hgi-pie-chart' }
  ];
  // สีของแท็บที่เลือกคุมด้วย CSS (.ck-classtab.active → var(--primary))
  // ไม่ผูกกับสีประจำห้องแล้ว เพื่อให้เป็นแม่แบบเดียวกับแถบแท็บหน้ารายงาน
  const btns = tabs.map(t => {
    const on = t.key === active;
    return `<button class="ck-classtab${on ? ' active' : ''}" onclick="switchClassTab('${t.key}','${classId}')"><i class="hgi-stroke ${t.icon}"></i><span>${t.label}</span></button>`;
  }).join('');
  // index ของแท็บที่เลือก ส่งให้ thumb รู้ว่าต้องวิ่งไปช่องไหน
  const idx = tabs.findIndex(t => t.key === active);
  // เรียกทั้ง rAF และ timeout — rAF ไม่ยิงตอนแท็บถูกซ่อน/เบราว์เซอร์หรี่การวาด
  // ฟังก์ชันทำงานซ้ำได้ ไม่มีผลข้างเคียง เรียกสองรอบจึงปลอดภัย
  requestAnimationFrame(() => positionClassTabThumb());
  setTimeout(() => positionClassTabThumb(), 0);
  return `<div class="ck-classtab-bar" data-active="${idx}">${btns}<span class="ck-classtab-thumb"></span></div>`;
}

// จำแท็บก่อนหน้าไว้ เพื่อให้ thumb "วิ่ง" จากช่องเดิมไปช่องใหม่
// (แถบถูกสร้างใหม่ทุกครั้งที่เปลี่ยนหน้า ถ้าไม่จำ มันจะโผล่ที่ช่องใหม่เฉยๆ ไม่มีการเคลื่อน)
let __ckPrevTabIndex = null;

function positionClassTabThumb() {
  // หน้าไหน active อยู่ก็มีแถบเดียวที่มองเห็น — เอาอันที่วัดความกว้างได้จริง
  const bars = [...document.querySelectorAll('.ck-classtab-bar')].filter(b => b.offsetWidth > 0);
  bars.forEach(bar => {
    const thumb = bar.querySelector('.ck-classtab-thumb');
    const btns = [...bar.querySelectorAll('.ck-classtab')];
    const to = Number(bar.dataset.active);
    if (!thumb || !btns[to]) return;
    // thumb เป็น absolute left:0 → offsetLeft ของปุ่ม (วัดจากขอบ padding ของ bar เหมือนกัน) ใช้ตรงๆ ได้
    const put = (i) => {
      thumb.style.width = btns[i].offsetWidth + 'px';
      thumb.style.transform = `translateX(${btns[i].offsetLeft}px)`;
    };
    // จัดตำแหน่งได้แล้ว → สลับจากพื้นหลังสำรองบนปุ่มมาใช้ thumb
    const already = bar.classList.contains('thumb-ready');
    bar.classList.add('thumb-ready');
    if (window.__ckQuietClassTabMotion) {
      thumb.style.transition = 'none';
      put(to);
      void thumb.offsetWidth;
      thumb.style.transition = '';
      return;
    }
    const from = (!already && __ckPrevTabIndex !== null && btns[__ckPrevTabIndex]) ? __ckPrevTabIndex : to;
    if (from === to) {
      // ไม่ได้ย้ายช่อง (เข้าหน้าครั้งแรก / render ซ้ำ) → วางเลย ไม่ต้องวิ่ง
      thumb.style.transition = 'none';
      put(to);
      void thumb.offsetWidth;              // บังคับ reflow ก่อนคืน transition ไม่งั้นเฟรมถัดไปจะวิ่งย้อน
      thumb.style.transition = '';
    } else {
      // วางที่ช่องเดิมแบบไม่มี transition แล้วบังคับ reflow ให้เบราว์เซอร์ "ยอมรับ" ค่าเริ่มต้นก่อน
      // จากนั้นค่อยเปิด transition แล้วสั่งไปช่องใหม่ → วิ่งได้โดยไม่ต้องพึ่ง rAF
      // (rAF ไม่ยิงตอนแท็บถูกซ่อน จะทำให้ thumb ค้างอยู่ช่องเดิม)
      thumb.style.transition = 'none';
      put(from);
      void thumb.offsetWidth;
      thumb.style.transition = '';
      put(to);
      bar.classList.add('tab-moved');   // ปลดล็อกให้ไอคอนเด้ง (เฉพาะตอนเปลี่ยนแท็บจริง)
    }
  });
  const anyBar = bars[0];
  if (anyBar) __ckPrevTabIndex = Number(anyBar.dataset.active);
}

// ย่อ/ขยายจอแล้วความกว้างปุ่มเปลี่ยน — จัด thumb ใหม่ (ไม่ต้องวิ่ง เพราะช่องเดิม)
window.addEventListener('resize', () => positionClassTabThumb());

// แตะชื่อห้องบนหัวจอ → popup เลือกห้อง แล้วสลับไปห้องใหม่โดยอยู่แท็บเดิม
// (มีห้องเดียวก็ไม่ต้องเด้ง — ไม่มีอะไรให้เลือก)
function openClassSwitcher(tab) {
  if ((appState.classes || []).length < 2) return;
  showMobileClassPicker({ icon: 'hgi-exchange-01', onPick: id => switchClassTab(tab, id) });
}

// สลับแท็บภายในห้อง — อ่านห้องจาก classId แล้วเปิดหน้าเป้าหมาย
// เช็คชื่อเป็น overlay ที่เหลือเป็น screen → ปิด overlay ก่อนถ้ากำลังเปิดอยู่
function switchClassTab(tab, classId) {
  // อ่าน "มาจากหน้าไหน" ก่อนแตะอะไรทั้งสิ้น — ขั้นตอนข้างล่างจะเปลี่ยน activeWebScreen ทิ้ง
  const fromInRoom = ['checkin', 'scores', 'students', 'reports'].includes(appState.activeWebScreen);

  // ปิด overlay เช็คชื่อตรงๆ ไม่เรียก closeSwipeAttendance เพราะหน้าที่ของมันคือ
  // "ออกจากห้องไปหน้าห้องเรียน" ซึ่งจะแวะ push ประวัติหน้าห้องเรียนคั่นกลางโดยเปล่าประโยชน์
  // ตอนสลับแท็บเราเปิดหน้าใหม่ต่อทันทีอยู่แล้ว
  const ov = document.getElementById('swipe-overlay');
  if (ov && ov.classList.contains('show') && tab !== 'checkin') ov.classList.remove('show');

  // เริ่มที่บนสุดทุกครั้ง — ไม่งั้นสลับกลับมาแล้วค้างตำแหน่ง scroll เดิมของหน้าก่อน
  const sc = document.querySelector('.app-content');
  if (sc) sc.scrollTop = 0;
  window.scrollTo(0, 0);
  // replace เฉพาะการเคลื่อนที่ "ภายในห้อง" (สลับแท็บ / สลับห้องคาแท็บเดิม) เท่านั้น
  // ถ้ามาจากนอกห้อง (แตะการ์ดหน้าห้องเรียน, แดชบอร์ด) = เข้าห้อง ต้อง push
  // ไม่งั้นไม่มี history entry ให้ปุ่ม back ของเครื่องใช้ออกจากห้อง
  __ckReplaceHashOnce = fromInRoom;
  if (tab === 'checkin') openSwipeAttendance(classId);
  else if (tab === 'scores') openClassScores(classId);
  else if (tab === 'students') manageStudentsFromCard(classId);
  else if (tab === 'reports') viewWebClassReport(classId);
}

// ทางเข้ารายงานรายวิชา (จากการ์ดห้อง/เมนู) → แนบ classId ผ่าน routing กลาง
// navigateToWebScreen จะเรียก showWebClassReport ให้เอง (ไม่มีห้อง = เด้งกลับห้องเรียนวิชาสอน)
function viewWebClassReport(classId) {
  navigateToWebScreen('reports', classId);
}

// เรนเดอร์รายละเอียดรายงานของวิชา — เรียกจาก routing dispatch หลังสลับหน้าแล้ว
function showWebClassReport(classId) {
  currentClassId = classId;
  document.getElementById('web-reports-selection-view').style.display = 'none';
  document.getElementById('web-reports-detail-view').style.display = 'block';
  const c = appState.classes.find(x => x.id === classId);
  if (c) {
    const repCol = getClassColor(c.id);
    document.getElementById('web-rep-detail-class-title').innerHTML =
      `<span style="width:12px;height:12px;border-radius:50%;background:${repCol.text};flex-shrink:0;"></span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;">${c.subject} (${c.className})</span>`;
  }
  const repTab = document.getElementById('reports-classtab-holder');
  if (repTab) repTab.innerHTML = renderClassTabBar(classId, 'reports');
  repSelectedDate = null;
  switchWebReportTab('today');
}

// ==================== WEB STUDENTS ====================

// Covers are local presentation preferences. Never attach them to classroom data.
const STUDIO_COVERS = [
  ['ภาษาไทย','thai'],['คณิตศาสตร์','math'],['วิทยาศาสตร์','science'],
  ['ภาษาอังกฤษ','language'],['สังคมศึกษา','social'],['พลศึกษา','health'],
  ['ดนตรี','art'],['เกษตร','career'],['วิทยาการคำนวณ','tech'],
  ['วรรณคดี','thai'],['เรขาคณิต','math'],['เคมี','science'],
  ['ภาษาต่างประเทศ','language'],['ภูมิศาสตร์','social'],['สุขศึกษา','health'],
  ['ศิลปะ','art'],['การงานอาชีพ','career'],['เทคโนโลยี','tech'],
  ['ภาษาไทยและวรรณกรรม','thai'],['คณิตศาสตร์','math'],['ชีววิทยา','science'],
  ['ภาษาอังกฤษ','language'],['ประวัติศาสตร์','social'],['พลศึกษา','health'],
  ['ดนตรีไทย','art'],['การงานและเกษตร','career'],['คอมพิวเตอร์','tech']
];
const STUDIO_COLORS = ['#a7d5fa','#9cdecb','#ffdf91','#ffb597','#f8bdd4','#cbbcf6','#3b6aca','#147665','#d56741','#7152b1','#e2e5e9','#25324a'];
function studioCoverKey(account, room) {
  return account && room != null ? 'classkru.room-cover.v1:' + JSON.stringify([String(account),String(room)]) : null;
}
function studioCoverAccount() {
  return typeof relationalTeacherIdValue !== 'undefined' ? relationalTeacherIdValue : '';
}
function studioReadCover(room) {
  const key = studioCoverKey(studioCoverAccount(),room.id);
  if (!key) return null;
  try {
    const choice = JSON.parse(localStorage.getItem(key));
    return studioValidCover(choice) ? choice : null;
  } catch { return null; }
}
function studioValidCover(choice) {
  return !!choice && (choice.kind === 'art' && Number.isInteger(choice.value) && choice.value >= 0 && choice.value < STUDIO_COVERS.length ||
    choice.kind === 'color' && /^#[0-9a-f]{6}$/i.test(choice.value) ||
    choice.kind === 'photo' && typeof choice.value === 'string' && choice.value.length <= 300000 && /^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(choice.value));
}
function studioCoverArt(index) {
  const sheet = ['core','world','life'][Math.floor(index / 9)];
  const col = index % 3, row = Math.floor(index % 9 / 3);
  const y = sheet === 'world' ? [0.9,47.6,96.8][row] : row * 50;
  return '<span class="studio-cover-art sheet-' + sheet + '" style="--cover-x:' + col*50 + '%;--cover-y:' + y + '%"></span>';
}
function studioRoomCoverMarkup(room) {
  const choice = studioReadCover(room);
  if (choice?.kind === 'color') return '<span class="studio-cover-color" style="background:' + choice.value + '"></span>';
  if (choice?.kind === 'photo') return '<img class="studio-cover-photo" alt="" src="' + choice.value + '">';
  const fallback = studioSubjectTile(room.subject);
  const index = choice?.kind === 'art' ? choice.value : Math.round(fallback.y/50)*3 + Math.round(fallback.x/50);
  return studioCoverArt(index);
}
async function studioReadPhoto(file) {
  if (!file || !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 10*1024*1024)
    throw Error('เลือก JPG, PNG หรือ WebP ไม่เกิน 10 MB');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw Error('อ่านภาพไม่ได้');
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    if (!ctx) throw Error('ลดขนาดภาพไม่ได้');
    for (const limit of [1280,960,720,480]) {
      const scale = Math.min(1,limit/Math.max(image.naturalWidth,image.naturalHeight));
      canvas.width = Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height = Math.max(1,Math.round(image.naturalHeight*scale));
      ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const value = canvas.toDataURL('image/jpeg',.72);
      if (studioValidCover({kind:'photo',value})) return value;
    }
    throw Error('ลดขนาดภาพไม่ได้');
  } finally { URL.revokeObjectURL(url); }
}
function openStudioCoverEditor(id, trigger) {
  const room = appState.classes.find(c => c.id === id), account = studioCoverAccount();
  const key = studioCoverKey(account,id);
  if (!room || !key) { showToast('กรุณาเข้าสู่ระบบเพื่อเปลี่ยนปก','warning'); return; }
  let selected = studioReadCover(room), reset = false, busy = false, sequence = 0;
  const dialog = document.createElement('dialog');
  dialog.className = 'studio-cover-dialog';
  dialog.setAttribute('aria-label', 'เปลี่ยนปกห้องเรียน');
  const groups = [...new Set(STUDIO_COVERS.map(c => c[1]))];
  const labels = {thai:'ภาษาไทย',math:'คณิตศาสตร์',science:'วิทยาศาสตร์',language:'ภาษาต่างประเทศ',social:'สังคมศึกษา',health:'สุขศึกษาและพลศึกษา',art:'ศิลปะและดนตรี',career:'การงานอาชีพ',tech:'เทคโนโลยี'};
  dialog.innerHTML = `<header><h2>เปลี่ยนปกห้องเรียน</h2><button type="button" data-close>ปิด</button></header>
    <div class="studio-cover-preview"></div>
    <nav aria-label="ประเภทปก"><button data-tab="art">ภาพปก</button><button data-tab="color">สีพื้น</button><button data-tab="photo">รูปจากเครื่อง</button></nav>
    <section data-panel="art"><label>กรองตามวิชา <select class="studio-cover-filter"><option value="">ทุกวิชา</option>${groups.map(g=>'<option value="'+g+'">'+labels[g]+'</option>').join('')}</select></label>
    <div class="studio-cover-gallery">${STUDIO_COVERS.map(([name,g],i)=>'<button type="button" data-art="'+i+'" data-group="'+g+'" aria-label="'+name+'">'+studioCoverArt(i)+'<span>'+name+'</span></button>').join('')}</div></section>
    <section data-panel="color"><div class="studio-cover-colors">${STUDIO_COLORS.map(c=>'<button type="button" data-color="'+c+'" style="background:'+c+'" aria-label="สี '+c+'"></button>').join('')}</div><label>เลือกสีเอง <input type="color" value="#a7d5fa"></label></section>
    <section data-panel="photo"><label>JPG, PNG หรือ WebP ไม่เกิน 10 MB <input type="file" accept="image/jpeg,image/png,image/webp"></label><p>เก็บในเบราว์เซอร์นี้เท่านั้น</p></section>
    <p class="studio-cover-status" role="status"></p><footer><button type="button" data-reset>ใช้ปกเริ่มต้น</button><button type="button" data-close>ยกเลิก</button><button type="button" data-save>บันทึกปก</button></footer>`;
  document.body.append(dialog);
  const preview = dialog.querySelector('.studio-cover-preview'), status = dialog.querySelector('.studio-cover-status');
  const save = dialog.querySelector('[data-save]');
  function paint() {
    preview.innerHTML = selected?.kind === 'art' ? studioCoverArt(selected.value) :
      selected?.kind === 'color' ? '<span class="studio-cover-color" style="background:'+selected.value+'"></span>' :
      selected?.kind === 'photo' ? '<img alt="ตัวอย่างปก" src="'+selected.value+'">' : studioRoomCoverMarkup({...room,id:''});
    save.disabled = busy;
    dialog.querySelectorAll('[data-art],[data-color]').forEach(b => b.setAttribute('aria-pressed',
      String(selected?.kind === 'art' && b.dataset.art != null && selected.value === Number(b.dataset.art) ||
      selected?.kind === 'color' && selected.value === b.dataset.color)));
  }
  function tab(kind) {
    sequence++; busy = false;
    dialog.querySelectorAll('[data-panel]').forEach(el => el.hidden = el.dataset.panel !== kind);
    dialog.querySelectorAll('[data-tab]').forEach(el => el.setAttribute('aria-pressed',String(el.dataset.tab === kind)));
    status.textContent = ''; paint();
  }
  dialog.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-close')) dialog.close();
    else if (b.dataset.tab) tab(b.dataset.tab);
    else if (b.dataset.art != null) { selected={kind:'art',value:Number(b.dataset.art)}; reset=false; paint(); }
    else if (b.dataset.color) { selected={kind:'color',value:b.dataset.color}; reset=false; paint(); }
    else if (b.hasAttribute('data-reset')) { selected=null; reset=true; status.textContent='เลือกปกเริ่มต้นแล้ว'; paint(); }
    else if (b === save && !busy) {
      if (studioCoverAccount() !== account) { status.textContent='บัญชีเปลี่ยนแล้ว กรุณาเปิดใหม่'; return; }
      try {
        if (reset || !selected) localStorage.removeItem(key);
        else if (studioValidCover(selected)) localStorage.setItem(key,JSON.stringify(selected));
        else return;
      } catch { status.textContent='บันทึกไม่ได้ โปรดตรวจพื้นที่จัดเก็บ'; return; }
      document.querySelectorAll('.ck-class-card').forEach(card => {
        if (card.dataset.studioRoom === String(id)) card.querySelector('.studio-class-art').innerHTML=studioRoomCoverMarkup(room);
      });
      dialog.close();
    }
  });
  dialog.querySelector('.studio-cover-filter').onchange = e => {
    dialog.querySelectorAll('[data-group]').forEach(b => b.hidden=!!e.target.value && b.dataset.group!==e.target.value);
  };
  dialog.querySelector('[type=color]').oninput = e => { selected={kind:'color',value:e.target.value}; reset=false; paint(); };
  dialog.querySelector('[type=file]').onchange = async e => {
    const file=e.target.files[0]; if (!file) return;
    const token=++sequence; busy=true; status.textContent='กำลังเตรียมรูป…'; paint();
    try { const value=await studioReadPhoto(file); if (token!==sequence) return; selected={kind:'photo',value}; reset=false; status.textContent='พร้อมบันทึก'; }
    catch (error) { if (token===sequence) status.textContent=error.message; }
    finally { if (token===sequence) { busy=false; paint(); } }
  };
  dialog.addEventListener('close',()=>{ sequence++; dialog.remove(); trigger?.focus(); },{once:true});
  tab(selected?.kind || 'art'); dialog.showModal();
}
