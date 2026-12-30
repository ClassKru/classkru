(function () {
  'use strict';

  let registryPromise;
  let guideTarget = null;
  let guideScreen = null;
  let guideFrame = 0;
  const ring = document.createElement('div');
  ring.className = 'ck-ai-guide-ring';
  ring.hidden = true;
  const note = document.createElement('div');
  note.className = 'ck-ai-guide-note';
  note.hidden = true;
  const noteText = document.createElement('span');
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.textContent = 'ยกเลิก';
  dismiss.setAttribute('aria-label', 'ยกเลิกคำแนะนำ ClassKru AI');
  note.append(noteText, dismiss);
  document.body.append(ring, note);

  const thaiDigits = '๐๑๒๓๔๕๖๗๘๙';
  const roomPattern = /(?:(ประถม(?:ศึกษา)?|มัธยม(?:ศึกษา)?|ป\.?|ม\.?)\s*)?([1-6])\s*[/／-]\s*([1-9][0-9]?)/u;
  const classDetailTargets = new Set(['checkin', 'scores', 'reports', 'students', 'add_student']);
  const screenIds = new Set(['dashboard', 'classrooms', 'students', 'checkin', 'scores', 'reports', 'timetable', 'library', 'curriculum', 'tools', 'games', 'help', 'settings']);
  const scoreGrades = new Set(['4', '3.5', '3', '2.5', '2', '1.5', '1', '0']);

  function registry() {
    registryPromise ||= fetch('/classkru%20ai%20chat/assets/classkru-ai-actions.json?v=1')
      .then(response => { if (!response.ok) throw new Error('registry_unavailable'); return response.json(); })
      .then(entries => new Map(entries.map(entry => [entry.id, entry])));
    return registryPromise;
  }

  function normalizeText(value) {
    return String(value || '').normalize('NFKC').replace(/[๐-๙]/g, digit => String(thaiDigits.indexOf(digit)))
      .toLocaleLowerCase('th').replace(/[\s\u200b]+/g, ' ').trim();
  }

  function normalizeCompact(value) { return normalizeText(value).replace(/[\s.]/g, ''); }

  function screenNow() {
    return (typeof appState !== 'undefined' && appState?.activeWebScreen)
      || (typeof getScreenFromHash === 'function' ? getScreenFromHash() : null)
      || 'dashboard';
  }

  function classrooms() {
    return typeof appState !== 'undefined' && Array.isArray(appState?.classes) ? appState.classes : [];
  }

  function classExists(id) { return Boolean(id && classrooms().some(item => String(item?.id) === String(id))); }

  function routeDetail() {
    const raw = String(location?.hash || '').replace(/^#/, '');
    const split = raw.indexOf(':');
    if (split < 0) return { screen: raw, classId: null };
    return { screen: raw.slice(0, split), classId: raw.slice(split + 1) || null };
  }

  function currentClassId() {
    const screen = screenNow();
    if (!['students', 'scores', 'reports', 'checkin'].includes(screen)) return null;
    const route = routeDetail();
    return route.screen === screen && classExists(route.classId) ? route.classId : null;
  }

  function context() {
    const screen = screenNow();
    const year = activeAcademicYear();
    return {
      screen,
      hasSelectedClass: Boolean(currentClassId()),
      academicYear: Number.isInteger(year) ? year : null,
      today: todayDateKey(),
      selectedAttendanceDate: selectedAttendanceDate(screen)
    };
  }

  function todayDateKey() {
    return typeof getTodayString === 'function' ? getTodayString() : new Date().toISOString().slice(0, 10);
  }

  function selectedAttendanceDate(screen = screenNow()) {
    return ['checkin', 'attendance'].includes(screen) && typeof swipeSelectedDate !== 'undefined' && swipeSelectedDate
      ? getTodayString(swipeSelectedDate) : null;
  }

  function providerContext(priorRead = null, transientClassId = null) {
    const screen = screenNow();
    const year = activeAcademicYear();
    const today = todayDateKey();
    const selectedDate = selectedAttendanceDate(screen);
    const classId = transientClassId || currentClassId();
    const selectedClass = classId ? classrooms().find(item => String(item?.id) === String(classId)) : null;
    return {
      screen,
      hasSelectedClass: Boolean(selectedClass),
      academicYear: Number.isInteger(year) ? year : null,
      today,
      selectedAttendanceDate: selectedDate,
      ...(selectedClass ? { currentClass: {
        subject: String(selectedClass.subject || '').slice(0, 80),
        className: String(selectedClass.className || '').slice(0, 80),
        academicYear: academicYear(selectedClass)
      } } : {}),
      ...(validateReadIntent(priorRead) ? { priorRead } : {})
    };
  }

  function sanitizeForProvider(message) {
    const raw = String(message || '').slice(0, 1000);
    const lower = raw.toLocaleLowerCase('th');
    const students = classrooms().flatMap(classroom => Array.isArray(classroom?.students) ? classroom.students : []);
    const privateTerms = new Set();
    students.forEach(student => {
      ['id', 'studentId', 'studentCode', 'code', 'fullName', 'name', 'studentName', 'firstName', 'lastName', 'nickname']
        .forEach(key => {
          const value = String(student?.[key] || '').trim();
          if (value.length >= 3 && (key.toLowerCase().includes('id') || key.toLowerCase().includes('code') || /\p{L}/u.test(value))) privateTerms.add(value);
        });
      const first = String(student?.firstName || '').trim();
      const last = String(student?.lastName || '').trim();
      const name = String(student.name || student.fullName || '').trim()
        .replace(/^(?:เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นางสาว|นาย|นาง)\s*/u, '');
      const parts = [...name.split(/\s+/u), first, last, String(student.nickname || '').trim()].filter(Boolean);
      for (const part of parts) {
        const term = part.toLocaleLowerCase('th');
        if (term.length >= 3 || term.length >= 1 && (lower === term ||
          ['ชื่อ', 'ของ', 'นักเรียน', 'ชื่อเล่น'].some(cue => lower.includes(cue + term)))) privateTerms.add(term);
      }
      const number = String(student.no ?? '').trim();
      if (number && [...raw.matchAll(/(?:เลขที่|คนที่)\s*([0-9๐-๙]+)/gu)]
        .some(match => match[1].replace(/[๐-๙]/g, d => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d))) === number)) privateTerms.add(raw);
      if (first && last) privateTerms.add(`${first} ${last}`);
    });
    const mentionsPrivateTerm = [...privateTerms].some(term => lower.includes(term.toLocaleLowerCase('th')));
    const explicitPersonalData = /(?:นักเรียนชื่อ\s*[\p{L}]|ชื่อ(?:จริง)?ของนักเรียน|รหัสนักเรียน\s*[:#]?\s*[\p{L}\p{N}]|เลขประจำตัวนักเรียน\s*[:#]?\s*[\p{L}\p{N}]|คะแนนรายบุคคล|คะแนน(?:ดิบ)?\s*(?:ของ\s*)?(?:นักเรียน\s*)?[\p{N}]|(?:ได้คะแนน|คะแนนที่ได้|ทำคะแนนได้)\s*[\p{N}]|\b[0-9a-f]{8}-[0-9a-f-]{27,}\b)/iu.test(raw);
    if (mentionsPrivateTerm || explicitPersonalData) return 'คำถามนี้เกี่ยวกับข้อมูลรายบุคคลของนักเรียน โปรดอธิบายขอบเขตความเป็นส่วนตัวและแนะนำให้ครูตรวจในหน้าของแอป';
    return raw;
  }

  function hideGuide() {
    guideTarget = null;
    guideScreen = null;
    ring.hidden = true;
    note.hidden = true;
    cancelAnimationFrame(guideFrame);
  }

  function placeGuide() {
    if (!guideTarget || !guideTarget.isConnected || !guideTarget.getClientRects().length) { hideGuide(); return; }
    const box = guideTarget.getBoundingClientRect();
    if (!box.width || !box.height) { hideGuide(); return; }
    Object.assign(ring.style, { left: `${box.left - 5}px`, top: `${box.top - 5}px`, width: `${box.width + 10}px`, height: `${box.height + 10}px` });
    const noteWidth = Math.min(280, window.innerWidth - 24);
    Object.assign(note.style, {
      width: `${noteWidth}px`,
      left: `${Math.max(12, Math.min(window.innerWidth - noteWidth - 12, box.left))}px`,
      top: `${box.bottom + 12 + 54 < window.innerHeight ? box.bottom + 12 : Math.max(12, box.top - 64)}px`
    });
  }

  function guide(selector, label) {
    hideGuide();
    const target = document.querySelector(selector);
    if (!target || !target.getClientRects().length) return false;
    guideTarget = target;
    guideScreen = screenNow();
    noteText.textContent = `ตรงนี้: ${label}`;
    ring.hidden = false;
    note.hidden = false;
    target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
    placeGuide();
    guideFrame = requestAnimationFrame(() => placeGuide());
    return true;
  }

  function validateAction(action, entries) {
    if (!action || action.type !== 'navigate' || typeof action.target !== 'string') return null;
    const entry = entries.get(action.target);
    return entry ? { entry, highlight: action.highlight === true } : null;
  }

  function parsedHash() {
    const raw = String(location?.hash || '').replace(/^#/, '');
    const split = raw.indexOf(':');
    return { screen: split < 0 ? raw : raw.slice(0, split), classId: split < 0 ? null : raw.slice(split + 1) || null };
  }

  async function execute(action, options = {}) {
    const entries = await registry();
    if (options.signal?.aborted) return { ok: false, reason: 'cancelled' };
    const validated = validateAction(action, entries);
    if (!validated) return { ok: false, reason: 'action_not_allowed' };
    const { entry, highlight } = validated;
    if (options.expectedContext && (screenNow() !== options.expectedContext.screen
      || currentClassId() !== options.expectedContext.classId)) {
      return { ok: false, reason: 'context_changed' };
    }
    if (entry.requiresClass && options.userId != null) {
      const readiness = window.ClassKruAiDataBridge?.readiness?.(options.userId);
      if (!readiness?.ready) return { ok: false, reason: readiness?.reason || 'owner_mismatch' };
    }
    const classId = options.classId !== undefined ? options.classId : currentClassId();
    if (entry.requiresClass && !classId) return { ok: false, reason: 'class_required' };
    if (classId && !classExists(classId)) return { ok: false, reason: 'class_unavailable' };
    if (options.expectedRoomIdentity && entry.requiresClass) {
      const selected = classrooms().find(item => String(item.id) === String(classId));
      if (!selected || roomIdentity(selected) !== options.expectedRoomIdentity) return { ok: false, reason: 'class_unavailable' };
    }
    if (options.signal?.aborted) return { ok: false, reason: 'cancelled' };
    hideGuide();
    navigateToWebScreen(entry.screen, entry.requiresClass ? classId : undefined);
    const route = parsedHash();
    if (screenNow() !== entry.screen || route.screen !== entry.screen
      || (entry.requiresClass && route.classId !== String(classId))) {
      return { ok: false, reason: 'navigation_unavailable' };
    }
    if (entry.id === 'add_student' && typeof document.getElementById === 'function') {
      const filter = document.getElementById('web-student-class-filter');
      if (!filter || String(filter.value) !== String(classId)) return { ok: false, reason: 'navigation_unavailable' };
    }
    let guided = false;
    let guidance = null;
    if (highlight) {
      let selector = entry.highlight;
      let label = entry.label;
      if (entry.id === 'add_student' && matchMedia('(max-width: 768px)').matches) {
        const addControlSelector = '[data-for="students-actions"] button:first-child';
        let addControl = document.querySelector(addControlSelector);
        if (!addControl) {
          const menuButton = document.getElementById('btn-students-actions-mobile') || document.querySelector('.ck-class-menu-btn');
          if (menuButton && typeof toggleStudentsActionMenu === 'function') {
            toggleStudentsActionMenu({ currentTarget: menuButton, stopPropagation() {} });
            addControl = document.querySelector(addControlSelector);
          }
        }
        if (addControl) {
          selector = addControlSelector;
          label = 'ปุ่มเพิ่มนักเรียน';
          guidance = 'add-control';
        } else {
          const menu = document.querySelector('#ck-class-menu[data-for="students-actions"]');
          if (menu) {
            selector = '#ck-class-menu[data-for="students-actions"]';
            label = 'เมนูจัดการรายชื่อ';
            guidance = 'menu';
          } else {
            const menuButton = document.getElementById('btn-students-actions-mobile') || document.querySelector('.ck-class-menu-btn');
            if (menuButton) {
              selector = menuButton.id ? `#${menuButton.id}` : '.ck-class-menu-btn';
              label = 'ปุ่มเมนูจัดการรายชื่อ';
              guidance = 'menu-button';
            }
          }
        }
      } else if (entry.id === 'add_student') {
        guidance = 'add-control';
      }
      guided = guide(selector, label);
      if (!guided) guidance = null;
    }
    return { ok: true, guided, guidance, screen: entry.screen, classId: entry.requiresClass ? String(classId) : null };
  }

  function academicYear(classroom) {
    const value = Number(classroom?.academicYear);
    if (Number.isFinite(value) && value > 0) return value;
    if (typeof getCurrentThaiAcademicYear === 'function') return getCurrentThaiAcademicYear();
    const now = new Date();
    return now.getFullYear() + (now.getMonth() < 4 ? 542 : 543);
  }

  function activeAcademicYear() {
    if (typeof classroomFilterYear !== 'undefined' && Number(classroomFilterYear) > 0) return Number(classroomFilterYear);
    if (typeof getCurrentThaiAcademicYear === 'function') return getCurrentThaiAcademicYear();
    const now = new Date();
    return now.getFullYear() + (now.getMonth() < 4 ? 542 : 543);
  }

  function requestedYear(text) {
    const match = normalizeText(text).match(/ปี(?:การศึกษา)?\s*(25[0-9]{2})/u);
    return match ? Number(match[1]) : activeAcademicYear();
  }

  function hasRequestedYear(text) { return /ปี(?:การศึกษา)?\s*25[0-9]{2}/u.test(normalizeText(text)); }

  function roomToken(value, gradeLevel = '') {
    const text = normalizeText(value);
    const match = text.match(roomPattern);
    let stage = '';
    if (match) {
      const prefix = normalizeCompact(match[1] || '');
      if (prefix.startsWith('ป') || prefix.startsWith('ประถม')) stage = 'p';
      if (prefix.startsWith('ม') || prefix.startsWith('มัธยม')) stage = 'm';
    }
    if (!stage) {
      const grade = String(gradeLevel || '').toLocaleLowerCase('en-US').match(/^(p|m)([1-6])$/);
      if (grade) stage = grade[1];
    }
    return match ? { stage, grade: Number(match[2]), section: Number(match[3]) } : null;
  }

  function requestedRoom(text) { return roomToken(text); }

  function requestedGrade(text) {
    const match = normalizeText(text).match(/(?:เกรด|grade)\s*(4(?:\.0)?|3\.5|3|2\.5|2|1\.5|1|0)(?![\d.])/u);
    if (!match) return null;
    const grade = match[1] === '4.0' ? '4' : match[1];
    return scoreGrades.has(grade) ? grade : null;
  }

  function asksHowToAddStudent(text) {
    const add = '(?:เพิ่ม(?:รายชื่อ)?นักเรียน|ลงทะเบียนนักเรียน)';
    const how = '(?:ยังไง|อย่างไร|วิธี|ที่ไหน|ตรงไหน)';
    return new RegExp(`${add}.*${how}|${how}.*${add}`, 'u').test(text);
  }

  function roomLabel(classroom, duplicateIndex = null) {
    const subject = String(classroom?.subject || 'ไม่ระบุวิชา').trim();
    const className = String(classroom?.className || 'ไม่ระบุห้อง').trim();
    const year = academicYear(classroom);
    const base = `${subject} · ${className} · ปีการศึกษา ${year}`;
    return duplicateIndex == null ? base : `${base} · รายการ ${duplicateIndex + 1}`;
  }

  function sourceNote(source) {
    return source === 'browser' ? 'ข้อมูลจากเบราว์เซอร์นี้ อาจยังไม่ซิงก์กับบัญชี' : 'ข้อมูลจากบัญชีที่โหลดใน ClassKru';
  }

  function dataSnapshot(userId) {
    const readiness = window.ClassKruAiDataBridge?.readiness?.(userId);
    if (!readiness?.ready) return readiness || { ready: false, reason: 'not_ready' };
    return { ...readiness, classes: classrooms() };
  }

  function parseIntent(message) {
    const text = normalizeText(message);
    const room = requestedRoom(text);
    const year = requestedYear(text);
    if (asksHowToAddStudent(text)) {
      return { type: 'navigate', target: 'add_student', room, year, yearExplicit: hasRequestedYear(text), explicitRoom: Boolean(room), text };
    }
    const navRequested = /(?:พาไป|พาเข้า|เปิด(?:หน้า)?|ไปที่|นำทาง|ขอไป)/u.test(text);
    if (navRequested) {
      let target = null;
      if (/เช็กชื่อ|เช็คชื่อ|ลงเวลา/u.test(text)) target = 'checkin';
      else if (/คะแนน|เก็บคะแนน/u.test(text)) target = 'scores';
      else if (/รายงาน/u.test(text)) target = 'reports';
      else if (/รายชื่อ|นักเรียน/u.test(text)) target = 'students';
      else if (/ห้องเรียนของฉัน|จัดการห้อง|รายวิชา/u.test(text)) target = 'classrooms';
      else if (/ตารางสอน/u.test(text)) target = 'timetable';
      else if (/คลังสื่อ|สื่อการสอน/u.test(text)) target = 'library';
      else if (/ตัวชี้วัด/u.test(text)) target = 'curriculum';
      else if (/เครื่องมือ/u.test(text)) target = 'tools';
      else if (/เกม/u.test(text)) target = 'games';
      else if (/ตั้งค่า/u.test(text)) target = 'settings';
      else if (/ช่วยเหลือ|คู่มือ/u.test(text)) target = 'help';
      else if (/หน้าหลัก/u.test(text)) target = 'dashboard';
      if (room && (!target || target === 'classrooms')) target = 'students';
      if (target && room && !classDetailTargets.has(target)) {
        return { type: 'unsupported-room-route', target, room, text };
      }
      if (target && (!room || classDetailTargets.has(target))) {
        return { type: 'navigate', target, room, year, yearExplicit: hasRequestedYear(text), explicitRoom: Boolean(room), text };
      }
    }

    const allStudentCount = !room && /(?:นักเรียน|เด็ก).*(?:ทั้งหมด|ทุกห้อง|ทั้งปี|โดยรวม).*(?:กี่คน|จำนวน)|(?:กี่คน|จำนวน).*(?:นักเรียน|เด็ก).*(?:ทั้งหมด|ทุกห้อง|ทั้งปี|โดยรวม)/u.test(text);
    const studentCount = /(?:นักเรียน|เด็ก|ห้องนี้|ห้องนี้มี|ในห้อง).*(?:กี่คน|จำนวน)|(?:กี่คน|จำนวน).*(?:นักเรียน|เด็ก|ห้อง)/u.test(text)
      || Boolean(room && /(?:กี่คน|จำนวน)/u.test(text));
    const vagueCount = !room && /กี่คน/u.test(text) && !/(?:นักเรียน|เด็ก|ห้อง)/u.test(text);
    const roomList = /วิชา(?:ที่)?สอน|สอนวิชาอะไร|มีวิชาอะไร|ห้องเรียน(?:ของฉัน)?.*(?:มีอะไร|วิชา|รายการ)|รายวิชา(?:ที่)?สอน|(?:มี|ทั้งหมด)?\s*กี่ห้อง/u.test(text);
    const roomCount = /(?:กี่ห้อง|จำนวนห้อง)/u.test(text);
    const grade = requestedGrade(text);
    const gradeCount = Boolean(grade && /(?:กี่\s*คน|จำนวน\s*(?:กี่\s*คน|นักเรียน|นร|เด็ก|คน))/u.test(text));
    const scoreSummary = /(?:สรุป|สถานะ|ขาด|ครบ|บันทึก|มีรายการ).*(?:คะแนน|งาน)|(?:คะแนน|รายการคะแนน).*(?:ห้องนี้|กี่|ขาด|ครบ|บันทึก|สรุป|สถานะ|ม\.|ป\.|[1-6]\s*[/／-])/u.test(text);
    const yearExplicit = hasRequestedYear(text);
    if (gradeCount) return { type: 'grade-count', grade, room, year, yearExplicit, explicitRoom: Boolean(room), text };
    if (roomList || roomCount) return { type: roomCount ? 'room-count' : 'room-list', room, year, yearExplicit, explicitRoom: Boolean(room), text };
    if (allStudentCount) return { type: 'year-students', room: null, year, yearExplicit, explicitRoom: false, text };
    if (studentCount || vagueCount) return { type: 'student-count', room, year, yearExplicit, explicitRoom: Boolean(room), ambiguous: vagueCount, text };
    if (scoreSummary) return { type: 'score-summary', room, year, yearExplicit, explicitRoom: Boolean(room), text };
    return null;
  }

  function matchesRoom(classroom, descriptor, year, subject) {
    if (academicYear(classroom) !== year) return false;
    if (subject && normalizeCompact(classroom?.subject) !== normalizeCompact(subject)) return false;
    const token = roomToken(classroom?.className, classroom?.gradeLevel);
    if (!descriptor || !token) return false;
    return token.grade === descriptor.grade && token.section === descriptor.section
      && (!descriptor.stage || token.stage === descriptor.stage);
  }

  function matchingRooms(intent, classes) {
    return explicitRoomCandidates(intent.text || '', classes)
      || classes.filter(item => academicYear(item) === intent.year);
  }

  function currentClass(classes) {
    const id = currentClassId();
    return id ? classes.find(item => String(item.id) === String(id)) || null : null;
  }

  function chooseRooms(intent, classes, userId, includeYear = false) {
    const options = [];
    if (includeYear) {
      options.push({
        label: `ภาพรวมปีการศึกษา ${intent.year}`,
        run: () => completeIntent(intent, null, userId, true)
      });
    }
    const choices = matchingRooms(intent, classes);
    roomChoicesWithLabels(choices).forEach(({ item, label }) => {
      const expectedRoomIdentity = roomIdentity(item);
      options.push({
        label,
        run: () => completeIntent(intent, item.id, userId, true, null, expectedRoomIdentity)
      });
    });
    return options;
  }

  function countStudents(classroom) { return Array.isArray(classroom?.students) ? classroom.students.length : 0; }

  function studentCountReply(classes, year, source, targetClass = null) {
    if (targetClass) {
      return `${roomLabel(targetClass)} มีนักเรียน ${countStudents(targetClass)} คน · ${sourceNote(source)}`;
    }
    const rooms = classes.filter(item => academicYear(item) === year);
    const memberships = rooms.reduce((total, item) => total + countStudents(item), 0);
    return `ปีการศึกษา ${year} มี ${memberships} รายชื่อสมาชิกใน ${rooms.length} ห้อง (รายชื่อคนเดิมอาจซ้ำข้ามวิชา) · ${sourceNote(source)}`;
  }

  function roomListReply(classes, year, source) {
    const rooms = classes.filter(item => academicYear(item) === year);
    if (!rooms.length) return `ปีการศึกษา ${year} ยังไม่มีห้องเรียนในข้อมูลที่โหลด · ${sourceNote(source)}`;
    const subjects = [...new Set(rooms.map(item => String(item.subject || '').trim()).filter(Boolean))];
    const list = rooms.slice(0, 12).map(item => `${String(item.subject || 'ไม่ระบุวิชา')} ${String(item.className || 'ไม่ระบุห้อง')}`).join('、');
    const more = rooms.length > 12 ? ` และอีก ${rooms.length - 12} ห้อง` : '';
    return `ปีการศึกษา ${year} มี ${rooms.length} ห้องใน ${subjects.length} วิชา: ${list}${more} · ${sourceNote(source)}`;
  }

  function scoreSummaryReply(classroom, source) {
    const students = Array.isArray(classroom?.students) ? classroom.students : [];
    const items = Array.isArray(classroom?.scores?.items) ? classroom.scores.items : [];
    if (!items.length) return `${roomLabel(classroom)} ยังไม่มีรายการคะแนน · ${sourceNote(source)}`;
    if (!students.length) return `${roomLabel(classroom)} มีรายการคะแนน ${items.length} งาน แต่ยังไม่มีนักเรียนให้สรุป · ${sourceNote(source)}`;
    const marks = classroom?.scores?.marks && typeof classroom.scores.marks === 'object' ? classroom.scores.marks : {};
    let recorded = 0;
    let completeStudents = 0;
    students.forEach(student => {
      let complete = true;
      items.forEach(item => {
        const value = marks?.[item.id]?.[student?.id];
        const valid = value !== null && value !== undefined && String(value).trim() !== '' && Number.isFinite(Number(value));
        if (valid) recorded++;
        else complete = false;
      });
      if (complete) completeStudents++;
    });
    const total = students.length * items.length;
    const missing = total - recorded;
    return `${roomLabel(classroom)} มี ${items.length} งาน · คะแนนครบ ${completeStudents} คน · ยังมีช่องคะแนนขาด ${students.length - completeStudents} คน (${recorded}/${total} ช่องบันทึกแล้ว; ขาด ${missing} ช่อง) · ${sourceNote(source)}`;
  }

  function scoreReadView(classroom) {
    const source = classroom?.scores;
    const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
    const cloneRecord = (value, label) => {
      if (value == null) return value;
      if (!isRecord(value)) throw new Error(`Invalid ${label}`);
      return { ...value };
    };
    const marks = Object.fromEntries(Object.entries(cloneRecord(source?.marks, 'marks') || {}).map(([itemId, values]) => [itemId, cloneRecord(values, 'mark row') || {}]));
    const rawConfig = source?.config;
    const config = rawConfig == null ? rawConfig : {
      ...cloneRecord(rawConfig, 'score config'),
      ratio: cloneRecord(rawConfig.ratio, 'score ratio'),
      gradeCut: rawConfig.gradeCut == null ? rawConfig.gradeCut
        : Array.isArray(rawConfig.gradeCut) && rawConfig.gradeCut.length > 0
          ? rawConfig.gradeCut.map(cut => {
            if (!isRecord(cut) || cut.min == null || String(cut.min).trim() === ''
              || !Number.isFinite(Number(cut.min)) || cut.g == null || String(cut.g).trim() === '') {
              throw new Error('Invalid grade cut');
            }
            return { ...cut };
          })
          : (() => { throw new Error('Invalid grade cuts'); })()
    };
    return {
      students: (Array.isArray(classroom?.students) ? classroom.students : []).map(student => ({ id: student?.id })),
      scores: {
        ...source,
        config,
        items: Array.isArray(source?.items) ? source.items.map(item => item && typeof item === 'object' ? { ...item } : item) : source?.items,
        marks,
        gradeOverride: cloneRecord(source?.gradeOverride)
      }
    };
  }

  function gradeCountReply(classroom, grade, source) {
    if (!Array.isArray(classroom?.students)) {
      return `${roomLabel(classroom)} อ่านรายชื่อนักเรียนเพื่อสรุปเกรดไม่ได้ค่ะ · ${sourceNote(source)}`;
    }
    const students = classroom.students;
    const scores = classroom?.scores;
    if (!scores || typeof scores !== 'object') {
      return `${roomLabel(classroom)} ยังไม่มีรายการคะแนน จึงยังสรุปจำนวนผู้ได้เกรด ${grade} ไม่ได้ · ${sourceNote(source)}`;
    }
    if (scores.items == null || (Array.isArray(scores.items) && !scores.items.length)) {
      return `${roomLabel(classroom)} ยังไม่มีรายการคะแนน จึงยังสรุปจำนวนผู้ได้เกรด ${grade} ไม่ได้ · ${sourceNote(source)}`;
    }
    if (!Array.isArray(scores.items)) return `${roomLabel(classroom)} อ่านรายการคะแนนเพื่อสรุปเกรดไม่ได้ค่ะ · ${sourceNote(source)}`;
    if (typeof scoreOrderedItems !== 'function' || typeof effectiveGrade !== 'function') {
      return `${roomLabel(classroom)} ระบบคำนวณเกรดยังไม่พร้อมตรวจสอบ จึงยังนับผู้ได้เกรด ${grade} ไม่ได้ค่ะ · ${sourceNote(source)}`;
    }
    const studentIds = students.map(student => student && typeof student === 'object' ? student.id : null);
    if (studentIds.some(id => id == null || String(id).trim() === '')
      || new Set(studentIds.map(String)).size !== studentIds.length) {
      return `${roomLabel(classroom)} ข้อมูลรายชื่อนักเรียนไม่สมบูรณ์ จึงยังสรุปเกรดไม่ได้ค่ะ · ${sourceNote(source)}`;
    }

    let view, items, completeStudents;
    try {
      view = scoreReadView(classroom);
      items = scoreOrderedItems(view).filter(item => Number.isFinite(Number(item?.max)) && Number(item.max) > 0);
      if (!items.length) return `${roomLabel(classroom)} มีข้อมูลรายการคะแนน แต่ยังไม่มีรายการที่คะแนนเต็มมากกว่า 0 จึงสรุปเกรดไม่ได้ · ${sourceNote(source)}`;
      if (!students.length) return `${roomLabel(classroom)} ยังไม่มีนักเรียนให้สรุปเกรด · ${sourceNote(source)}`;
      const marks = view.scores.marks;
      completeStudents = view.students.filter(student => items.every(item => {
        const value = marks?.[item.id]?.[student?.id];
        return value !== null && value !== undefined && String(value).trim() !== '' && Number.isFinite(Number(value));
      }));
      const count = completeStudents.reduce((total, student) => total + (String(effectiveGrade(view, student.id)) === grade ? 1 : 0), 0);
      return `${roomLabel(classroom)} มีผู้ได้เกรด ${grade} จำนวน ${count} คน จาก ${completeStudents.length} คนที่มีคะแนนครบทุกชิ้นงาน · คะแนนยังไม่ครบ ${students.length - completeStudents.length} คน · ${sourceNote(source)}`;
    } catch (_) {
      return `${roomLabel(classroom)} อ่านข้อมูลหรือเกณฑ์ตัดเกรดไม่ได้ จึงยังนับผู้ได้เกรด ${grade} ไม่ได้ค่ะ · ${sourceNote(source)}`;
    }
  }

  function validateReadIntent(intent) {
    const grades = ['4', '3.5', '3', '2.5', '2', '1.5', '1', '0'];
    const metrics = ['roster_count', 'grade_count', 'attendance_count', 'score_summary'];
    const scopes = ['selected_class', 'requested_class', 'academic_year', 'all_classes', 'needs_clarification'];
    const statuses = ['', 'present', 'absent', 'late', 'leave', 'unmarked'];
    if (!intent || typeof intent !== 'object' || Array.isArray(intent)
      || Object.keys(intent).sort().join(',') !== ['academicYear', 'attendanceStatus', 'date', 'grade', 'granularity', 'metric', 'scope'].sort().join(',')) return false;
    if (!metrics.includes(intent.metric) || !scopes.includes(intent.scope)
      || !(intent.grade === '' || grades.includes(intent.grade)) || !statuses.includes(intent.attendanceStatus)
      || !['', 'today', 'selected', 'clarify'].includes(intent.date) && !/^\d{4}-\d{2}-\d{2}$/.test(intent.date)
      || !['day', 'lesson', 'unspecified'].includes(intent.granularity)
      || !(intent.academicYear === null || Number.isInteger(intent.academicYear) && intent.academicYear >= 2500 && intent.academicYear <= 3000)) return false;
    if (intent.metric === 'grade_count') return Boolean(intent.grade) && ['selected_class', 'requested_class', 'needs_clarification'].includes(intent.scope)
      && !intent.attendanceStatus && !intent.date && intent.granularity === 'unspecified' && intent.academicYear === null;
    if (intent.metric === 'attendance_count') return Boolean(intent.attendanceStatus) && ['selected_class', 'requested_class', 'needs_clarification'].includes(intent.scope)
      && Boolean(intent.date) && !intent.grade && intent.academicYear === null;
    if (intent.metric === 'score_summary') return ['selected_class', 'requested_class', 'needs_clarification'].includes(intent.scope)
      && !intent.grade && !intent.attendanceStatus && !intent.date && intent.granularity === 'unspecified' && intent.academicYear === null;
    return !intent.grade && !intent.attendanceStatus && !intent.date && intent.granularity === 'unspecified'
      && (intent.scope === 'academic_year' ? Number.isInteger(intent.academicYear) : intent.academicYear === null);
  }

  function dateKeyFromIntent(date, message) {
    const today = typeof getTodayString === 'function' ? getTodayString() : new Date().toISOString().slice(0, 10);
    const selected = ['checkin', 'attendance'].includes(screenNow()) && typeof swipeSelectedDate !== 'undefined' && swipeSelectedDate
      ? getTodayString(swipeSelectedDate) : null;
    const text = normalizeText(message);
    const shiftDate = (key, days) => {
      const value = new Date(`${key}T00:00:00`);
      value.setDate(value.getDate() + days);
      return getTodayString(value);
    };
    if (date === 'clarify') return { ok: false, reason: 'date_ambiguous' };
    if (date === 'today' || date === 'selected') {
      if (date === 'today' && /เมื่อวาน|พรุ่งนี้/u.test(text)) return { ok: false, reason: 'date_mismatch' };
      return { ok: true, dateKey: date === 'selected' && selected ? selected : today };
    }
    const explicitIso = /\b(\d{4}-\d{2}-\d{2})\b/u.exec(text)?.[1] || null;
    const slash = /(?:วัน(?:ที่)?\s*)?(\d{1,2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(25\d{2}|20\d{2})/u.exec(text);
    let explicitNumeric = null;
    if (slash) {
      let year = Number(slash[3]);
      if (year >= 2400) year -= 543;
      const parsed = new Date(Date.UTC(year, Number(slash[2]) - 1, Number(slash[1])));
      if (parsed.getUTCFullYear() === year && parsed.getUTCMonth() === Number(slash[2]) - 1 && parsed.getUTCDate() === Number(slash[1])) {
        explicitNumeric = parsed.toISOString().slice(0, 10);
      }
    }
    let relative = null;
    if (/เมื่อวาน/u.test(text)) relative = shiftDate(today, -1);
    else if (/พรุ่งนี้/u.test(text)) relative = shiftDate(today, 1);
    else if (/วันนี้/u.test(text)) relative = today;
    const permitted = explicitIso || explicitNumeric || relative;
    if (!permitted || date !== permitted) return { ok: false, reason: 'date_not_verified' };
    return { ok: true, dateKey: permitted };
  }

  function makeReadResult(intent, status, scope, source, fields = {}) {
    return { toolResult: {
      kind: 'classroom_read', metric: intent.metric, status, scope,
      classLabel: fields.classLabel || null, academicYear: fields.academicYear ?? null,
      date: fields.date ?? null, grade: intent.grade || '', attendanceStatus: intent.attendanceStatus || '',
      count: fields.count ?? null, total: fields.total ?? null, complete: fields.complete ?? null,
      incomplete: fields.incomplete ?? null, items: fields.items ?? null, recorded: fields.recorded ?? null,
      missing: fields.missing ?? null, membershipsMayOverlap: fields.membershipsMayOverlap === true,
      source: ['account', 'browser'].includes(source) ? source : 'unknown', reason: fields.reason || null
    } };
  }

  function explicitRoomCandidates(message, classes) {
    const text = normalizeText(message);
    const roomText = text.replace(/\b\d{4}-\d{2}-\d{2}\b|\d{1,2}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*\d{2,4}/gu, ' ');
    const room = requestedRoom(roomText);
    const compact = normalizeCompact(text);
    // Match complete loaded labels. Prefer the longer label when one course
    // name contains another, but retain separate mentions as a choice.
    const labels = [...new Set(classes.map(item => String(item?.subject || '').trim()).filter(Boolean))]
      .map(label => ({ label, key: normalizeCompact(label) })).filter(item => item.key.length > 1);
    const mentions = labels.flatMap(item => {
      const index = compact.indexOf(item.key);
      return index < 0 ? [] : [{ ...item, start: index, end: index + item.key.length }];
    });
    const subjects = mentions.filter(item => !mentions.some(other =>
      other !== item && other.start <= item.start && other.end >= item.end && other.key.length > item.key.length));
    const customNames = [...new Set(classes.map(item => String(item?.className || '').trim()).filter(Boolean))]
      .filter(name => !roomToken(name) && normalizeCompact(name).length >= 3)
      .filter(name => compact.includes(normalizeCompact(name)));
    const customKeys = new Set(customNames.map(normalizeCompact));
    const roomWords = [...text.matchAll(/ห้อง\s*([\p{L}\p{M}\p{N}]+)/gu)].map(match => match[1]);
    const unknownRoomName = !room && !customKeys.size && roomWords.some(word =>
      !/^(?:นี้|นั้น|เรียน|ของ|ไหน|อะไร|ทั้งหมด|ปัจจุบัน|ที่|ละ|มี|ได้|ขาด|เช็ก|เช็ค|[ปม]\d|\d)/u.test(word));
    const year = hasRequestedYear(text) ? requestedYear(text) : null;
    // An explicitly named subject that is not in the loaded classes must not
    // fall back to a previously selected room.
    const subjectCue = /(?:รายวิชา|วิชา)\s*(?!ที่|อะไร|ไหน|นี้|ทั้งหมด|ของ|มี|เรียน)[\p{L}]+|ภาษา(?:ไทย|อังกฤษ|จีน|ญี่ปุ่น|เกาหลี|ฝรั่งเศส|เยอรมัน|มลายู)/u.test(text);
    if (unknownRoomName || !subjects.length && subjectCue) return [];
    if (!room && !subjects.length && !customKeys.size && year == null) return null;
    return classes.filter(item => {
      if (year != null && academicYear(item) !== year) return false;
      if (subjects.length && !subjects.some(subject => normalizeCompact(item.subject) === subject.key)) return false;
      if (customKeys.size && !customKeys.has(normalizeCompact(item.className))) return false;
      return !room || matchesRoom(item, room, academicYear(item), null);
    });
  }

  function roomIdentity(item) {
    return JSON.stringify([String(item?.id ?? ''), String(item?.subject ?? ''), String(item?.className ?? ''), academicYear(item)]);
  }

  function roomChoicesWithLabels(rooms) {
    const groups = new Map();
    for (const item of rooms) {
      const label = roomLabel(item);
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(item);
    }
    for (const group of groups.values()) group.sort((a, b) => String(a.id).localeCompare(String(b.id)));
    return rooms.map(item => {
      const group = groups.get(roomLabel(item));
      return { item, label: group.length > 1 ? roomLabel(item, group.indexOf(item)) : roomLabel(item) };
    });
  }

  function resolveReadRooms(intent, message, classes) {
    return explicitRoomCandidates(message, classes) || [];
  }

  function readClassChoices(intent, classes, userId, message, expectedContext) {
    const candidates = explicitRoomCandidates(message, classes) || classes.slice();
    return roomChoicesWithLabels(candidates).map(({ item, label }) => {
      const expectedRoomIdentity = roomIdentity(item);
      return {
        label,
        classId: item.id,
        kind: 'read',
        run: signal => executeReadIntent(intent, { userId, message, classId: item.id, selectedByUser: true, expectedRoomIdentity, expectedContext, signal })
      };
    });
  }

  function scoreReadTool(classroom, intent, source) {
    if (!Array.isArray(classroom?.students)) return makeReadResult(intent, 'invalid_data', 'selected_class', source, { classLabel: roomLabel(classroom), reason: 'roster_unavailable' });
    const scores = classroom.scores;
    if (scores == null) {
      return makeReadResult(intent, 'no_score_items', 'selected_class', source, { classLabel: roomLabel(classroom), total: classroom.students.length });
    }
    if (typeof scores !== 'object' || Array.isArray(scores)) return makeReadResult(intent, 'invalid_data', 'selected_class', source, { classLabel: roomLabel(classroom), reason: 'invalid_score_data' });
    if (scores.items == null || Array.isArray(scores.items) && scores.items.length === 0) {
      return makeReadResult(intent, 'no_score_items', 'selected_class', source, { classLabel: roomLabel(classroom), total: classroom.students.length });
    }
    if (!Array.isArray(scores.items)) return makeReadResult(intent, 'invalid_data', 'selected_class', source, { classLabel: roomLabel(classroom), reason: 'invalid_score_items' });
    if (typeof scoreOrderedItems !== 'function' || typeof effectiveGrade !== 'function') {
      return makeReadResult(intent, 'unsupported', 'selected_class', source, { classLabel: roomLabel(classroom), reason: 'score_helpers_unavailable' });
    }
    const ids = classroom.students.map(student => student && typeof student === 'object' ? student.id : null);
    if (ids.some(id => id == null || String(id).trim() === '') || new Set(ids.map(String)).size !== ids.length) {
      return makeReadResult(intent, 'invalid_data', 'selected_class', source, { classLabel: roomLabel(classroom), reason: 'invalid_roster' });
    }
    try {
      const view = scoreReadView(classroom);
      const items = scoreOrderedItems(view).filter(item => Number.isFinite(Number(item?.max)) && Number(item.max) > 0);
      if (!items.length) return makeReadResult(intent, 'unsupported', 'selected_class', source, { classLabel: roomLabel(classroom), total: classroom.students.length, reason: 'no_positive_score_items' });
      const marks = view.scores.marks;
      let recorded = 0;
      const completeStudents = view.students.filter(student => {
        let complete = true;
        items.forEach(item => {
          const value = marks?.[item.id]?.[student?.id];
          const valid = value !== null && value !== undefined && String(value).trim() !== '' && Number.isFinite(Number(value));
          if (valid) recorded++;
          else complete = false;
        });
        return complete;
      });
      const totalCells = view.students.length * items.length;
      const baseFields = {
        classLabel: roomLabel(classroom), academicYear: academicYear(classroom), total: view.students.length,
        complete: completeStudents.length, incomplete: view.students.length - completeStudents.length,
        items: items.length, recorded, missing: totalCells - recorded
      };
      if (intent.metric === 'score_summary') return makeReadResult(intent, 'ok', 'selected_class', source, baseFields);
      const count = completeStudents.reduce((sum, student) => sum + (String(effectiveGrade(view, student.id)) === intent.grade ? 1 : 0), 0);
      return makeReadResult(intent, 'ok', 'selected_class', source, { ...baseFields, count });
    } catch (_) {
      return makeReadResult(intent, 'invalid_data', 'selected_class', source, { classLabel: roomLabel(classroom), reason: 'invalid_score_data' });
    }
  }

  function executeReadIntent(intent, options = {}) {
    if (!validateReadIntent(intent)) return { ...makeReadResult({ metric: 'roster_count' }, 'unsupported', 'none', 'unknown', { reason: 'invalid_read_intent' }), localClassId: null };
    const userId = options.userId;
    const expectedContext = options.expectedContext || null;
    const current = context();
    if (expectedContext && (current.screen !== expectedContext.screen || currentClassId() !== expectedContext.classId
      || expectedContext.academicYear != null && current.academicYear !== expectedContext.academicYear
      || expectedContext.today && current.today !== expectedContext.today
      || expectedContext.selectedAttendanceDate !== undefined && current.selectedAttendanceDate !== expectedContext.selectedAttendanceDate)) {
      return { ...makeReadResult(intent, 'data_not_ready', 'none', 'unknown', { reason: 'context_changed' }), localClassId: null };
    }
    const snapshot = dataSnapshot(userId);
    const source = snapshot?.source;
    if (!snapshot.ready) return { ...makeReadResult(intent, 'data_not_ready', 'none', source, { reason: snapshot.reason || 'not_ready' }), localClassId: null };
    const classes = snapshot.classes;
    if (intent.scope === 'needs_clarification') {
      return { ...makeReadResult(intent, 'clarification_required', 'none', source, { reason: 'scope_unclear' }), localClassId: null };
    }
    if (intent.metric === 'roster_count' && ['academic_year', 'all_classes'].includes(intent.scope)) {
      const year = intent.scope === 'academic_year' ? intent.academicYear : null;
      const rooms = classes.filter(item => year == null || academicYear(item) === year);
      if (!rooms.length) return { ...makeReadResult(intent, 'no_classes', intent.scope, source, { academicYear: year }), localClassId: null };
      if (rooms.some(item => !Array.isArray(item.students))) return { ...makeReadResult(intent, 'invalid_data', intent.scope, source, { academicYear: year, reason: 'roster_unavailable' }), localClassId: null };
      const memberships = rooms.reduce((sum, item) => sum + (Array.isArray(item.students) ? item.students.length : 0), 0);
      return { ...makeReadResult(intent, 'ok', intent.scope, source, { count: memberships, total: memberships, items: rooms.length, academicYear: year, membershipsMayOverlap: true }), localClassId: null };
    }
    let classroom = null;
    const explicitCandidates = explicitRoomCandidates(options.message || '', classes);
    const candidates = explicitCandidates || (intent.scope === 'requested_class' ? [] : classes);
    if (options.selectedByUser && options.classId != null) {
      classroom = candidates.find(item => String(item.id) === String(options.classId)) || null;
      if (!classroom || options.expectedRoomIdentity && roomIdentity(classroom) !== options.expectedRoomIdentity)
        return { ...makeReadResult(intent, 'clarification_required', 'none', source, { reason: 'class_unavailable' }), localClassId: null };
    } else if (explicitCandidates) {
      if (!candidates.length) return { ...makeReadResult(intent, 'room_not_found', 'requested_class', source, { reason: 'class_not_found' }), localClassId: null };
      if (candidates.length === 1) classroom = candidates[0];
    } else if (intent.scope === 'selected_class') {
      const requestedId = options.classId || currentClassId();
      classroom = requestedId ? candidates.find(item => String(item.id) === String(requestedId)) || null : null;
    } else if (intent.scope === 'requested_class' && candidates.length === 1) {
      classroom = candidates[0];
    }
    if (!classroom) {
      const choices = readClassChoices(intent, classes, userId, options.message || '', expectedContext);
      const state = candidates.length > 1 ? 'room_ambiguous' : choices.length ? 'class_selection_required' : 'clarification_required';
      return { ...makeReadResult(intent, state, 'none', source, { total: choices.length }), choices, localClassId: null };
    }
    if (intent.metric === 'roster_count') {
      if (!Array.isArray(classroom?.students)) return { ...makeReadResult(intent, 'invalid_data', intent.scope, source, { classLabel: roomLabel(classroom), reason: 'roster_unavailable' }), localClassId: classroom?.id || null };
      const count = classroom.students.length;
      return { ...makeReadResult(intent, 'ok', intent.scope, source, { classLabel: roomLabel(classroom), academicYear: academicYear(classroom), count, total: count }), localClassId: classroom.id };
    }
    if (intent.metric === 'grade_count' || intent.metric === 'score_summary') {
      const result = scoreReadTool(classroom, intent, source);
      return { ...result, localClassId: classroom.id };
    }
    if (intent.metric === 'attendance_count') {
      if (intent.granularity === 'lesson') return { ...makeReadResult(intent, 'unsupported', intent.scope, source, { classLabel: roomLabel(classroom), reason: 'attendance_is_daily' }), localClassId: classroom.id };
      const resolvedDate = dateKeyFromIntent(intent.date, options.message || '');
      if (!resolvedDate.ok) return { ...makeReadResult(intent, 'clarification_required', intent.scope, source, { classLabel: roomLabel(classroom), reason: resolvedDate.reason }), localClassId: classroom.id };
      const summary = window.ClassKruAttendanceRead?.summarize?.(classroom, resolvedDate.dateKey);
      if (!summary?.ok) return { ...makeReadResult(intent, 'invalid_data', intent.scope, source, { classLabel: roomLabel(classroom), date: resolvedDate.dateKey, reason: summary?.reason || 'attendance_reader_unavailable' }), localClassId: classroom.id };
      if (!summary.recorded) return { ...makeReadResult(intent, 'no_records', intent.scope, source, { classLabel: roomLabel(classroom), academicYear: academicYear(classroom), date: resolvedDate.dateKey, total: summary.total }), localClassId: classroom.id };
      return { ...makeReadResult(intent, 'ok', intent.scope, source, { classLabel: roomLabel(classroom), academicYear: academicYear(classroom), date: resolvedDate.dateKey, count: summary[intent.attendanceStatus], total: summary.total }), localClassId: classroom.id };
    }
    return { ...makeReadResult(intent, 'unsupported', intent.scope, source, { reason: 'metric_unsupported' }), localClassId: classroom?.id || null };
  }

  function navigationToolResult(action, status, screen, options = {}) {
    return {
      kind: 'navigation_result', status, target: action.target,
      screen: screenIds.has(screen) ? screen : 'dashboard',
      guided: status === 'verified' && Boolean(options.guided),
      guidance: status === 'verified' && ['add-control', 'menu', 'menu-button'].includes(options.guidance) ? options.guidance : null,
      classLabel: options.classroom ? roomLabel(options.classroom) : null,
      reason: options.reason ? String(options.reason).slice(0, 80) : null
    };
  }

  async function executeModelAction(action, options = {}) {
    const entries = await registry();
    if (options.signal?.aborted) return { toolResult: navigationToolResult(action || { target: 'dashboard' }, 'blocked', screenNow(), { reason: 'cancelled' }), localClassId: null };
    const validated = validateAction(action, entries);
    if (!validated) return { toolResult: navigationToolResult({ target: 'dashboard' }, 'blocked', screenNow(), { reason: 'action_not_allowed' }), localClassId: null };
    const { entry } = validated;
    const userId = options.userId;
    const expectedContext = options.expectedContext || { screen: screenNow(), classId: currentClassId() };
    if (!entry.requiresClass) {
      const outcome = await execute(action, { userId, expectedContext, signal: options.signal });
      return { toolResult: navigationToolResult(action, outcome.ok ? 'verified' : 'blocked', outcome.screen || screenNow(), { guided: outcome.guided, guidance: outcome.guidance, reason: outcome.reason }), localClassId: null, navigation: outcome };
    }
    const readiness = window.ClassKruAiDataBridge?.readiness?.(userId);
    if (!readiness?.ready) return { toolResult: navigationToolResult(action, 'blocked', screenNow(), { reason: readiness?.reason || 'owner_mismatch' }), localClassId: null };
    const classes = classrooms();
    let candidates = [];
    const explicitCandidates = explicitRoomCandidates(options.message || '', classes);
    if (explicitCandidates) {
      candidates = explicitCandidates;
    } else {
      const requestedId = options.classId || currentClassId();
      const selected = requestedId ? classes.find(item => String(item.id) === String(requestedId)) : null;
      candidates = selected ? [selected] : classes;
    }
    if (!candidates.length) return { toolResult: navigationToolResult(action, 'blocked', screenNow(), { reason: explicitCandidates ? 'class_not_found' : 'no_classes' }), localClassId: null };
    if (options.selectedByUser) {
      const selected = candidates.find(item => String(item.id) === String(options.classId));
      if (!selected || options.expectedRoomIdentity && roomIdentity(selected) !== options.expectedRoomIdentity)
        return { toolResult: navigationToolResult(action, 'blocked', screenNow(), { reason: 'class_not_found' }), localClassId: null };
      candidates = [selected];
    }
    if (candidates.length > 1) {
      const choices = roomChoicesWithLabels(candidates).map(({ item: classroom, label }) => {
        const expectedRoomIdentity = roomIdentity(classroom);
        return {
          label,
          classId: classroom.id,
          kind: 'navigation',
          run: signal => executeModelAction(action, { ...options, signal, classId: classroom.id, selectedByUser: true, expectedRoomIdentity, expectedContext })
        };
      });
      return { toolResult: navigationToolResult(action, 'blocked', screenNow(), { reason: 'class_selection_required' }), choices, localClassId: null };
    }
    const classroom = candidates[0];
    const outcome = await execute(action, { userId, classId: classroom.id, expectedContext, expectedRoomIdentity: roomIdentity(classroom), signal: options.signal });
    return {
      toolResult: navigationToolResult(action, outcome.ok ? 'verified' : 'blocked', outcome.screen || screenNow(), {
        classroom, guided: outcome.guided, guidance: outcome.guidance, reason: outcome.reason
      }),
      localClassId: outcome.ok ? classroom.id : null,
      navigation: outcome
    };
  }

  function renderToolReply(template, toolResult) {
    function compactRoomCode(value) {
      const match = String(value || '').match(/(?:ป|ม)\.?\s*[\p{N}]+(?:\s*\/\s*[\p{N}]+)?/iu);
      if (!match) return null;
      return match[0].normalize('NFKC').replace(/[๐-๙]/g, digit => String(thaiDigits.indexOf(digit)))
        .replace(/\s*\/\s*/g, '/').replace(/^([ปม])(?=[0-9])/u, '$1.').replace(/\s+/g, '');
    }
    const allowed = {
      class: toolResult?.classLabel,
      room: compactRoomCode(toolResult?.classLabel),
      year: toolResult?.academicYear,
      date: toolResult?.date,
      count: toolResult?.count,
      total: toolResult?.total,
      complete: toolResult?.complete,
      incomplete: toolResult?.incomplete,
      items: toolResult?.items,
      recorded: toolResult?.recorded,
      missing: toolResult?.missing,
      grade: toolResult?.grade,
      attendanceStatus: toolResult?.attendanceStatus,
      routeStatus: toolResult?.kind === 'navigation_result'
        ? (toolResult.status === 'verified' ? 'ยืนยันแล้ว' : 'ยังเปิดไม่สำเร็จ') : null
    };
    const text = String(template || '');
    const withoutTokens = text.replace(/\{\{([A-Za-z]+)\}\}/g, (_match, key) => Object.hasOwn(allowed, key) && allowed[key] != null ? 'x' : '');
    if (/[\p{N}]/u.test(withoutTokens) || /\{\{[^}]*\}\}/.test(withoutTokens)) throw new Error('unverified_numeric_reply');
    return text.replace(/\{\{([A-Za-z]+)\}\}/g, (_match, key) => {
      if (!Object.hasOwn(allowed, key) || allowed[key] == null) throw new Error('unverified_numeric_reply');
      return String(allowed[key]);
    });
  }

  function localFailure(reason) {
    const messages = {
      loading: 'กำลังโหลดข้อมูลห้องเรียนจากบัญชีค่ะ ยังไม่สรุปตัวเลขเป็นศูนย์ ลองถามอีกครั้งเมื่อโหลดเสร็จ',
      not_ready: 'ข้อมูลห้องเรียนยังไม่พร้อมตรวจสอบค่ะ ลองอีกครั้งหลังแอปโหลดข้อมูลเสร็จ',
      owner_mismatch: 'กำลังตรวจสอบบัญชีและข้อมูลห้องเรียนค่ะ ยังไม่แสดงข้อมูลจนกว่าจะยืนยันเจ้าของข้อมูลได้',
      storage_unavailable: 'เบราว์เซอร์อ่านสถานะบัญชีนี้ไม่ได้ จึงยังตรวจข้อมูลห้องเรียนไม่ได้ค่ะ',
      data_unavailable: 'ข้อมูลห้องเรียนที่โหลดมายังไม่อยู่ในรูปแบบที่ตรวจสอบได้ค่ะ'
    };
    return messages[reason] || messages.not_ready;
  }

  function routeChoice(intent, classes, userId) {
    if (intent.type === 'navigate' && !classDetailTargets.has(intent.target)) {
      return { handled: true, pending: { intent, classId: null, userId } };
    }
    let selected = null;
    let expectedContext = null;
    if (intent.explicitRoom || explicitRoomCandidates(intent.text || '', classes)) {
      const matches = matchingRooms(intent, classes);
      if (!matches.length) return { handled: true, reply: `ไม่พบห้องที่ตรงกับ ${intent.room.stage ? (intent.room.stage === 'p' ? 'ป.' : 'ม.') : ''}${intent.room.grade}/${intent.room.section}${intent.yearExplicit ? ` ในปีการศึกษา ${intent.year}` : ''} ค่ะ ลองระบุวิชาหรือปีการศึกษาเพิ่มได้` };
      if (matches.length > 1) {
        return { handled: true, reply: 'พบห้องที่ชื่อใกล้กันหลายรายการ เลือกวิชาและปีการศึกษาที่ต้องการค่ะ', options: chooseRooms(intent, classes, userId) };
      }
      selected = matches[0];
    } else {
      selected = currentClass(classes);
      if (selected) expectedContext = { screen: screenNow(), classId: currentClassId() };
      if (!selected) {
        if (!classes.length) {
          const addClass = { type: 'navigate', target: 'add_class', text: '' };
          return {
            handled: true,
            reply: `ยังไม่มีห้องเรียนในข้อมูลที่โหลด จึงยังเปิด${intent.target === 'add_student' ? 'รายชื่อเพื่อเพิ่มนักเรียน' : 'หน้านี้'}ไม่ได้ค่ะ สร้างห้องเรียนก่อนนะคะ`,
            options: [{ label: 'ไปสร้างห้องเรียนก่อน', run: () => completeIntent(addClass, null, userId, true) }]
          };
        }
        return { handled: true, reply: 'ต้องการเปิดห้องไหนคะ? เลือกห้องที่ต้องการได้เลย', options: chooseRooms(intent, classes, userId) };
      }
    }
    return { handled: true, pending: { intent, classId: selected.id, userId, expectedContext } };
  }

  async function completeIntent(intent, classId, userId, selectedByUser = false, expectedContext = null, expectedRoomIdentity = null) {
    if (intent.type === 'navigate' && !classDetailTargets.has(intent.target)) {
      const result = await execute({ type: 'navigate', target: intent.target, highlight: true }, { userId });
      if (!result.ok) return { reply: 'เปิดหน้าที่ขอไม่ได้ค่ะ ลองเลือกจากเมนู ClassKru ได้อีกครั้ง', kind: 'live-data' };
      const labels = {
        dashboard: 'หน้าหลัก', classrooms: 'ห้องเรียนของฉัน', add_class: 'ห้องเรียนของฉัน', timetable: 'ตารางสอน', library: 'คลังสื่อ',
        curriculum: 'ตัวชี้วัด', tools: 'เครื่องมือ', games: 'เกม', settings: 'ตั้งค่า', help: 'ช่วยเหลือ'
      };
      return { reply: `เปิดหน้า${labels[intent.target] || 'ที่ขอ'}แล้วค่ะ`, kind: 'live-data', navigation: result };
    }

    if (expectedContext && (screenNow() !== expectedContext.screen || currentClassId() !== expectedContext.classId)) {
      return { reply: 'ห้องหรือหน้าจอเปลี่ยนระหว่างประมวลผลค่ะ ยังไม่ใช้ข้อมูลเดิม กรุณาถามอีกครั้ง', kind: 'live-data' };
    }
    const snapshot = dataSnapshot(userId);
    if (!snapshot.ready) return { reply: localFailure(snapshot.reason), kind: 'live-data' };
    const classes = snapshot.classes;
    const classroom = classId == null ? null : classes.find(item => String(item?.id) === String(classId));
    if (classId != null && (!classroom || expectedRoomIdentity && roomIdentity(classroom) !== expectedRoomIdentity))
      return { reply: 'ห้องที่เลือกเปลี่ยนไปแล้วค่ะ กรุณาเลือกห้องอีกครั้ง', kind: 'live-data' };
    if (classId != null && !intent.explicitRoom && !selectedByUser && !expectedContext && currentClassId() !== String(classId)) {
      return { reply: 'ห้องที่เปิดอยู่เปลี่ยนไประหว่างประมวลผลค่ะ ตรวจสอบห้องปัจจุบันแล้วถามอีกครั้งได้เลย', kind: 'live-data' };
    }
    if (intent.type === 'year-students') return { reply: studentCountReply(classes, intent.year, snapshot.source), kind: 'live-data' };
    if (intent.type === 'student-count') {
      if (classroom) return { reply: studentCountReply(classes, intent.year, snapshot.source, classroom), kind: 'live-data' };
      if (intent.ambiguous) return { reply: studentCountReply(classes, intent.year, snapshot.source), kind: 'live-data' };
      return { reply: `ปีการศึกษา ${intent.year} ยังไม่มีห้องเรียนในข้อมูลที่โหลดค่ะ · ${sourceNote(snapshot.source)}`, kind: 'live-data' };
    }
    if (intent.type === 'room-list') return { reply: roomListReply(classes, intent.year, snapshot.source), kind: 'live-data' };
    if (intent.type === 'room-count') {
      const count = classes.filter(item => academicYear(item) === intent.year).length;
      return { reply: `ปีการศึกษา ${intent.year} มี ${count} ห้องเรียน · ${sourceNote(snapshot.source)}`, kind: 'live-data' };
    }
    if (intent.type === 'grade-count') {
      if (!classroom) return { reply: `เลือกห้องเรียนก่อน จึงจะนับผู้ได้เกรด ${intent.grade} ตามรายวิชาได้ค่ะ`, kind: 'live-data' };
      return { reply: gradeCountReply(classroom, intent.grade, snapshot.source), kind: 'live-data' };
    }
    if (intent.type === 'score-summary') return { reply: scoreSummaryReply(classroom, snapshot.source), kind: 'live-data' };
    if (intent.type === 'navigate') {
      const options = { classId: classroom?.id, expectedRoomIdentity: classroom ? roomIdentity(classroom) : null };
      if (expectedContext) options.expectedContext = expectedContext;
      options.userId = userId;
      const result = await execute({ type: 'navigate', target: intent.target, highlight: true }, options);
      if (!result.ok) return { reply: result.reason === 'class_required'
        ? 'ยังไม่ได้ระบุห้องเรียนที่ต้องการค่ะ เลือกห้องจากรายการได้อีกครั้ง'
        : 'เปิดห้องที่เลือกไม่สำเร็จค่ะ ข้อมูลห้องหรือหน้าจอเปลี่ยนไป กรุณาลองอีกครั้ง', kind: 'live-data' };
      if (intent.target === 'add_student') {
        const nextStep = result.guidance === 'add-control'
          ? 'เน้นปุ่ม “เพิ่มนักเรียน” แล้ว แตะปุ่มเพื่อเปิดฟอร์มได้เลย'
          : result.guidance === 'menu'
            ? 'เปิดเมนูจัดการรายชื่อแล้ว เลือก “เพิ่มนักเรียน” เพื่อเปิดฟอร์ม'
            : result.guidance === 'menu-button'
              ? 'แตะปุ่มเมนูจัดการรายชื่อ แล้วเลือก “เพิ่มนักเรียน” เพื่อเปิดฟอร์ม'
            : 'เลือกปุ่ม “เพิ่มนักเรียน” บนหน้านี้เพื่อเปิดฟอร์ม';
        return {
          reply: `เปิดรายชื่อนักเรียนของ ${roomLabel(classroom)} แล้วค่ะ ${nextStep} ยังไม่มีการบันทึกหรือเปลี่ยนข้อมูล · ${sourceNote(snapshot.source)}`,
          kind: 'live-data', navigation: result
        };
      }
      const room = roomLabel(classroom);
      const followUp = `${room} มีนักเรียน ${countStudents(classroom)} คน · ถามต่อได้ว่า “สรุปคะแนนห้องนี้”`;
      return { reply: `เปิด${intent.target === 'scores' ? 'หน้าคะแนน' : intent.target === 'reports' ? 'หน้ารายงาน' : intent.target === 'checkin' ? 'หน้าเช็กชื่อ' : 'รายชื่อนักเรียน'}ของ ${followUp} · ${sourceNote(snapshot.source)}`, kind: 'live-data', navigation: result };
    }
    return { reply: 'คำถามนี้ยังไม่มีขอบเขตข้อมูลที่รองรับค่ะ', kind: 'live-data' };
  }

  function handleLocal(message, userId) {
    const intent = parseIntent(message);
    if (!intent) return { handled: false };
    if (intent.type === 'navigate' && !classDetailTargets.has(intent.target)) {
      return { handled: true, pending: { intent, classId: null, userId } };
    }
    const snapshot = dataSnapshot(userId);
    if (!snapshot.ready) return { handled: true, reply: localFailure(snapshot.reason), kind: 'live-data' };
    const classes = snapshot.classes;

    if (intent.type === 'year-students') return { handled: true, pending: { intent, classId: null, userId } };
    if (intent.type === 'student-count' && intent.ambiguous) {
      return { handled: true, reply: `หมายถึงรายชื่อในห้องใด หรือภาพรวมปีการศึกษา ${intent.year} คะ?`, kind: 'live-data', options: chooseRooms(intent, classes, userId, true) };
    }
    if (intent.type === 'student-count' && !intent.room) {
      const selected = currentClass(classes);
      if (selected) return { handled: true, pending: { intent, classId: selected.id, userId } };
      return { handled: true, reply: `ต้องการนับห้องใด หรือภาพรวมปีการศึกษา ${intent.year} คะ?`, kind: 'live-data', options: chooseRooms(intent, classes, userId, true) };
    }
    if (intent.type === 'room-list' || intent.type === 'room-count' || intent.type === 'year-students') {
      return { handled: true, pending: { intent, classId: null, userId } };
    }
    if (intent.type === 'score-summary' || intent.type === 'grade-count' || intent.type === 'navigate') {
      const routed = routeChoice(intent, classes, userId);
      if (!routed.handled) return { handled: false };
      if (routed.pending) return { handled: true, pending: routed.pending };
      return routed;
    }
    if (intent.type === 'student-count' && intent.room) {
      const matches = matchingRooms(intent, classes);
      if (!matches.length) return { handled: true, reply: `ไม่พบห้องที่ตรงกับระดับ ${intent.room.grade}/${intent.room.section}${intent.yearExplicit ? ` ในปีการศึกษา ${intent.year}` : ''} ค่ะ ลองระบุวิชาหรือปีการศึกษาเพิ่มได้`, kind: 'live-data' };
      if (matches.length > 1) return { handled: true, reply: 'พบห้องชื่อนี้หลายรายการ เลือกวิชาและปีการศึกษาก่อนค่ะ', kind: 'live-data', options: chooseRooms(intent, classes, userId) };
      return { handled: true, pending: { intent, classId: matches[0].id, userId } };
    }
    if (intent.type === 'unsupported-room-route') {
      return { handled: true, reply: 'ระบุห้องได้เมื่อขอคะแนน รายชื่อ นักเรียน เช็กชื่อ หรือรายงานค่ะ หน้าอื่นเปิดแยกต่างหากได้โดยไม่ต้องใส่ชื่อห้อง', kind: 'live-data' };
    }
    return { handled: true, reply: 'คำถามนี้ยังไม่มีขอบเขตข้อมูลที่รองรับค่ะ', kind: 'live-data' };
  }

  async function finish(pending) {
    return completeIntent(pending.intent, pending.classId, pending.userId, pending.selectedByUser === true, pending.expectedContext || null);
  }

  dismiss.addEventListener('click', hideGuide);
  window.addEventListener('resize', placeGuide);
  window.addEventListener('scroll', placeGuide, true);
  window.addEventListener('hashchange', () => {
    if (guideScreen && guideScreen !== screenNow()) hideGuide();
    else placeGuide();
  });
  function guidedRooms(userId, message = '') {
    const snapshot = dataSnapshot(userId);
    if (!snapshot.ready) return { ok: false, reason: snapshot.reason || 'not_ready', rooms: [] };
    const rooms = explicitRoomCandidates(message, snapshot.classes) || snapshot.classes;
    return { ok: true, source: snapshot.source, rooms: roomChoicesWithLabels(rooms).map(({ item, label }) => ({
      id: item.id, label, year: academicYear(item), identity: roomIdentity(item)
    })) };
  }

  function guidedOverview(metric, userId, classId = null, expectedRoomIdentity = null) {
    if (!['roster_count', 'score_summary', 'attendance_count'].includes(metric)) return { ok: false, reason: 'unsupported' };
    const available = guidedRooms(userId);
    if (!available.ok) return available;
    const rooms = classId == null ? available.rooms : available.rooms.filter(room => String(room.id) === String(classId));
    if (!rooms.length) return { ok: false, reason: classId == null ? 'no_classes' : 'class_unavailable' };
    if (classId != null && expectedRoomIdentity && rooms[0].identity !== expectedRoomIdentity)
      return { ok: false, reason: 'class_unavailable' };
    const fields = { count: 0, total: 0, complete: 0, incomplete: 0, items: 0, recorded: 0, missing: 0,
      present: 0, absent: 0, late: 0, leave: 0, unmarked: 0 };
    let included = 0;
    let noRecords = 0;
    let unavailable = 0;
    for (const room of rooms) {
      const intent = { metric, scope: 'selected_class', grade: '', attendanceStatus: metric === 'attendance_count' ? 'present' : '',
        date: metric === 'attendance_count' ? 'today' : '', granularity: metric === 'attendance_count' ? 'day' : 'unspecified', academicYear: null };
      const read = executeReadIntent(intent, { userId, classId: room.id, selectedByUser: true }).toolResult;
      if (read.status === 'no_records' || read.status === 'no_score_items') { noRecords++; continue; }
      if (read.status !== 'ok') { unavailable++; continue; }
      if (metric === 'attendance_count') {
        const classroom = classrooms().find(item => String(item.id) === String(room.id));
        const summary = window.ClassKruAttendanceRead?.summarize?.(classroom, read.date);
        if (!summary?.ok || !summary.recorded) { unavailable++; continue; }
        for (const key of ['present', 'absent', 'late', 'leave', 'unmarked']) fields[key] += Number(summary[key] || 0);
      } else {
        for (const key of ['count', 'total', 'complete', 'incomplete', 'items', 'recorded', 'missing']) fields[key] += Number(read[key] || 0);
      }
      included++;
    }
    if (!included) return { ok: false, reason: unavailable ? 'data_unavailable' : 'no_records', rooms: rooms.length };
    return { ok: true, metric, label: classId == null ? 'ทุกห้อง' : rooms[0].label, rooms: rooms.length,
      included, noRecords, unavailable, source: available.source,
      years: [...new Set(rooms.map(room => room.year))].sort(),
      date: metric === 'attendance_count' ? todayDateKey() : null, ...fields };
  }

  function analyticsScope(userId, message = '', mode = 'choose', classId = null, expectedIdentity = null) {
    const snapshot = dataSnapshot(userId);
    if (!snapshot.ready) return { ok: false, reason: snapshot.reason || 'not_ready', rooms: [] };
    // Expanding to all rooms drops the previous room/subject constraint.
    // Keep the requested academic year; the date range belongs to the plan.
    if (mode === 'all') message = window.ClassKruAiAnalytics?.allQuery(message) || 'ทุกห้อง';
    const query = String(message).replace(/ทุกห้อง(?:เรียน)?|ทุกปีการศึกษา|รายห้อง|แต่ละห้อง|เทียบห้อง|ห้องนี้|วิชานี้/gu, ' ');
    const explicit = explicitRoomCandidates(query, snapshot.classes);
    const yearOf = room => {
      const year = Number(room?.academicYear);
      return Number.isInteger(year) && year >= 2500 && year <= 3000 ? year : null;
    };
    let rooms = explicit || snapshot.classes.slice();
    if (hasRequestedYear(query)) rooms = rooms.filter(room => yearOf(room) === requestedYear(query));
    let year = null, unknownYears = 0;
    if (mode === 'all' || mode === 'choose' && explicit === null) {
      if (!/ทุกปีการศึกษา/u.test(message)) {
        year = hasRequestedYear(query) ? requestedYear(query) : activeAcademicYear();
        unknownYears = rooms.filter(room => yearOf(room) === null).length;
        rooms = rooms.filter(room => yearOf(room) === year);
      }
    }
    if (mode === 'single') {
      if (snapshot.classes.filter(room => String(room.id) === String(classId)).length !== 1)
        return { ok: false, reason: 'class_unavailable', rooms: [] };
      rooms = rooms.filter(room => String(room.id) === String(classId));
      if (!rooms.length || !expectedIdentity || analyticsIdentity(rooms[0]) !== expectedIdentity)
        return { ok: false, reason: 'class_unavailable', rooms: [] };
    }
    return { ok: true, source: snapshot.source, explicit: explicit !== null, rooms, year, unknownYears };
  }

  function analyticsIdentity(room) {
    return JSON.stringify([String(room.id), String(room.subject || ''), String(room.className || ''), room.academicYear ?? null]);
  }

  function analyticsLabels(rooms) {
    return roomChoicesWithLabels(rooms).map(({ item, label }) => {
      const year = Number(item.academicYear);
      if (!Number.isInteger(year) || year < 2500 || year > 3000)
        label = label.replace('ปีการศึกษา ' + academicYear(item), 'ปีการศึกษาไม่ระบุ');
      return { item, label };
    });
  }

  function analyticsReport(userId, message, mode, classId, expectedIdentity, plan, page = 0) {
    if (!window.ClassKruAiAnalytics) return { ok: false, reason: 'unsupported' };
    const scope = analyticsScope(userId, message, mode === 'single' ? 'single' : 'all', classId, expectedIdentity);
    if (!scope.ok) return scope;
    const rooms = analyticsLabels(scope.rooms).map(({ item, label }) => ({ data: item, label, year: item.academicYear ?? null }));
    const report = window.ClassKruAiAnalytics.analyze(rooms, plan, {
      source: scope.source, view: scoreReadView,
      items: view => scoreOrderedItems(view),
      total: (view, id) => computeStudentScore(view, id),
      attendance: (room, date) => window.ClassKruAttendanceRead?.summarize?.(room, date)
    });
    if (!report.rows) return report;
    report.year = scope.year;
    report.unknownYears = scope.unknownYears;
    const pages = Math.max(1, Math.ceil(report.rows.length / window.ClassKruAiAnalytics.pageSize(report)));
    const safePage = Math.max(0, Math.min(pages - 1, Number.isInteger(page) ? page : 0));
    return { ok: true, text: window.ClassKruAiAnalytics.format(report, safePage), page: safePage, pages };
  }

  function analyticsRooms(userId, message, mode = 'choose', classId = null, identity = null) {
    const scope = analyticsScope(userId, message, mode, classId, identity);
    if (!scope.ok) return scope;
    return { ok: true, explicit: scope.explicit,
      rooms: analyticsLabels(scope.rooms).map(({ item, label }) => ({ id: item.id, label, identity: analyticsIdentity(item) })) };
  }

  function studentAnalytics(userId, query, roomId, roomIdentity, plan, studentId = null, studentIdentity = null) {
    const scope = analyticsScope(userId, query, 'single', roomId, roomIdentity);
    if (!scope.ok || scope.rooms.length !== 1) return { ok: false };
    const room = scope.rooms[0];
    const students = room.students;
    if (!Array.isArray(students) || students.some(s => s?.id == null || !String(s.id).trim())
      || new Set(students.map(s => String(s.id))).size !== students.length) return { ok: false };
    const identity = s => JSON.stringify([String(s.id), String(s.name || ''), String(s.no || ''), String(s.nickname || '')]);
    const label = s => [s.no ? 'เลขที่ ' + s.no : '', s.name || 'ไม่ระบุชื่อ', s.nickname ? '· ' + s.nickname : ''].filter(Boolean).join(' ');
    const helpers = { view: scoreReadView, items: view => scoreOrderedItems(view),
      total: (view, id) => computeStudentScore(view, id), attendance: (r, d) => window.ClassKruAttendanceRead?.summarize?.(r, d) };
    const analytics = window.ClassKruAiAnalytics;
    let insights;
    if (!plan || plan.thresholdInvalid || !Number.isFinite(plan.threshold) || plan.threshold < 0 || plan.threshold > 100) return { ok: false };
    try { insights = analytics.studentInsights(room, plan.range, helpers, plan.scoreRange, plan.threshold); }
    catch (_) { return { ok: false }; }
    if (!insights) return { ok: false };
    if (studentId != null) {
      const student = students.find(s => String(s.id) === String(studentId));
      const row = insights.find(r => String(r.id) === String(studentId));
      if (!student || !row || !studentIdentity || identity(student) !== studentIdentity) return { ok: false };
      const roomLabelText = analyticsLabels([room])[0].label;
      const text = label(student) + '\n' + analytics.studentText(row, { label: roomLabelText }, plan.range, {
        scoreRange: plan.scoreRange,
        studentTrend: () => analytics.scoreRoom({ ...room, students: [student] }, helpers, plan.scoreRange).trend
      }, true);
      return { ok: true, text };
    }
    const flag = row => (plan.criteria || ['score', 'attendance', 'missing']).some(key =>
      key === 'score' ? row.score !== null && row.score < plan.threshold
        : key === 'attendance' ? row.flags.includes('ขาดถึงเกณฑ์ติดตาม')
          : key === 'missing' && row.missing > 0);
    const choices = students.map((student, i) => ({ id: student.id, identity: identity(student), label: label(student), flags: insights[i].flags }));
    const text = normalizeText(query);
    const named = plan.ignoreNamed ? [] : choices.filter((_, i) => {
      const student = students[i];
      const name = String(student.name || '').replace(/^(?:เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นางสาว|นาย|นาง)\s*/u, '');
      return [name, ...name.split(/\s+/u), student.nickname].some(value => {
        if (typeof value !== 'string' || !value.trim()) return false;
        const term = normalizeText(value);
        return term.length >= 3 ? text.includes(term)
          : ['ชื่อ', 'ของ', 'นักเรียน', 'ชื่อเล่น'].some(cue => text.includes(cue + term));
      });
    });
    const coverage = { roster: insights.length, score: insights.filter(r => r.score !== null).length,
      attendance: insights.filter(r => r.marked > 0).length, work: insights.filter(r => r.missing !== null).length };
    return { ok: true, named, coverage, choices: plan.focus === 'follow' ? choices.filter((_, i) => flag(insights[i])) : choices };
  }

  window.ClassKruAiActions = { guidedRooms, guidedOverview, analyticsRooms, analyticsReport, studentAnalytics, context, currentClassId, execute, executeModelAction, executeReadIntent, finish, handleLocal, hideGuide, providerContext, renderToolReply, sanitizeForProvider, validateAction, registry };
})();
