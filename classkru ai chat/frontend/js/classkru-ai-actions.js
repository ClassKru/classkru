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
    return { screen: screenNow(), hasSelectedClass: Boolean(currentClassId()) };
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
    const validated = validateAction(action, await registry());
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

  function requestedSubject(text, list) {
    const value = normalizeCompact(text);
    const subjects = [...new Set(list.map(item => String(item?.subject || '').trim()).filter(Boolean))]
      .sort((a, b) => normalizeCompact(b).length - normalizeCompact(a).length);
    return subjects.find(subject => normalizeCompact(subject).length > 1 && value.includes(normalizeCompact(subject))) || null;
  }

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
    const scopedRooms = intent.yearExplicit ? classes.filter(item => academicYear(item) === intent.year) : classes;
    if (!intent.room) return classes.filter(item => academicYear(item) === intent.year);
    const subject = requestedSubject(intent.text, scopedRooms);
    return scopedRooms.filter(item => matchesRoom(item, intent.room, academicYear(item), subject));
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
    const choices = intent.room ? matchingRooms(intent, classes) : classes.filter(item => academicYear(item) === intent.year);
    const duplicateLabels = new Map();
    choices.forEach(item => {
      const label = roomLabel(item);
      duplicateLabels.set(label, (duplicateLabels.get(label) || 0) + 1);
    });
    const seen = new Map();
    choices.slice(0, 12).forEach(item => {
      const base = roomLabel(item);
      const index = seen.get(base) || 0;
      seen.set(base, index + 1);
      options.push({
        label: duplicateLabels.get(base) > 1 ? roomLabel(item, index) : base,
        run: () => completeIntent(intent, item.id, userId, true)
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
    if (intent.explicitRoom) {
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

  async function completeIntent(intent, classId, userId, selectedByUser = false, expectedContext = null) {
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
    if (classId != null && !classroom) return { reply: 'ห้องที่เลือกไม่อยู่ในข้อมูลปัจจุบันแล้วค่ะ กรุณาเลือกห้องอีกครั้ง', kind: 'live-data' };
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
      const options = { classId: classroom?.id };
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
  window.ClassKruAiActions = { context, currentClassId, execute, finish, handleLocal, hideGuide, validateAction, registry };
})();
