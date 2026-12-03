'use strict';

const registry = require('../../assets/classkru-ai-actions.json');
const byId = new Map(registry.map(entry => [entry.id, entry]));
const screenIds = new Set(registry.map(entry => entry.screen));
const scoreGrades = new Set(['4', '3.5', '3', '2.5', '2', '1.5', '1', '0']);
const readMetrics = new Set(['roster_count', 'grade_count', 'attendance_count', 'score_summary']);
const readScopes = new Set(['selected_class', 'requested_class', 'academic_year', 'all_classes', 'needs_clarification']);
const attendanceStatuses = new Set(['', 'present', 'absent', 'late', 'leave', 'unmarked']);

function validDateKey(value, allowTokens = true) {
  if (allowTokens && ['', 'today', 'selected', 'clarify'].includes(value)) return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateReadIntent(value) {
  if (value == null) return null;
  const keys = ['metric', 'scope', 'grade', 'attendanceStatus', 'date', 'granularity', 'academicYear'];
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).sort().join(',') !== [...keys].sort().join(',')) {
    throw new Error('invalid_read_intent');
  }
  const { metric, scope, grade, attendanceStatus, date, granularity, academicYear } = value;
  if (!readMetrics.has(metric) || !readScopes.has(scope) || !scoreGrades.has(grade) && grade !== ''
    || !attendanceStatuses.has(attendanceStatus) || !validDateKey(date)
    || !['day', 'lesson', 'unspecified'].includes(granularity)
    || !(academicYear === null || (Number.isInteger(academicYear) && academicYear >= 2500 && academicYear <= 3000))) {
    throw new Error('invalid_read_intent');
  }
  if (metric === 'grade_count') {
    if (!grade || !['selected_class', 'requested_class', 'needs_clarification'].includes(scope)
      || attendanceStatus || date || granularity !== 'unspecified' || academicYear !== null) throw new Error('invalid_read_intent');
  } else if (metric === 'attendance_count') {
    if (!attendanceStatus || !['selected_class', 'requested_class', 'needs_clarification'].includes(scope)
      || !date || grade || academicYear !== null) throw new Error('invalid_read_intent');
  } else if (metric === 'roster_count') {
    if (grade || attendanceStatus || date || granularity !== 'unspecified') throw new Error('invalid_read_intent');
    if (scope === 'academic_year' && academicYear === null) throw new Error('invalid_read_intent');
    if (scope !== 'academic_year' && academicYear !== null) throw new Error('invalid_read_intent');
  } else if (metric === 'score_summary') {
    if (!['selected_class', 'requested_class', 'needs_clarification'].includes(scope)
      || grade || attendanceStatus || date || granularity !== 'unspecified' || academicYear !== null) throw new Error('invalid_read_intent');
  }
  return { metric, scope, grade, attendanceStatus, date, granularity, academicYear };
}

function cleanToolResult(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid_tool_result');
  const allowed = value.kind === 'classroom_read'
    ? ['kind', 'metric', 'status', 'scope', 'classLabel', 'academicYear', 'date', 'grade', 'attendanceStatus', 'count', 'total', 'complete', 'incomplete', 'items', 'recorded', 'missing', 'membershipsMayOverlap', 'source', 'reason']
    : value.kind === 'navigation_result'
      ? ['kind', 'status', 'target', 'screen', 'guided', 'guidance', 'classLabel', 'reason'] : [];
  if (!allowed.length || Object.keys(value).some(key => !allowed.includes(key))) throw new Error('invalid_tool_result');
  const numberFields = ['academicYear', 'count', 'total', 'complete', 'incomplete', 'items', 'recorded', 'missing'];
  for (const key of numberFields) {
    if (value[key] != null && (!Number.isSafeInteger(value[key]) || value[key] < 0 || value[key] > 100000)) throw new Error('invalid_tool_result');
  }
  for (const key of ['classLabel', 'date', 'reason', 'guidance', 'screen', 'target']) {
    if (value[key] != null && (typeof value[key] !== 'string' || value[key].length > (key === 'classLabel' ? 120 : 80))) throw new Error('invalid_tool_result');
  }
  if (value.kind === 'classroom_read') {
    if (!readMetrics.has(value.metric)
      || !['ok', 'no_records', 'no_score_items', 'no_classes', 'class_selection_required', 'room_not_found', 'room_ambiguous', 'data_not_ready', 'clarification_required', 'unsupported', 'invalid_data'].includes(value.status)
      || !['selected_class', 'requested_class', 'academic_year', 'all_classes', 'none'].includes(value.scope)
      || !['account', 'browser', 'unknown'].includes(value.source)
      || !(value.date == null || validDateKey(value.date, false))
      || !(value.grade == null || value.grade === '' || scoreGrades.has(value.grade))
      || !(value.attendanceStatus == null || attendanceStatuses.has(value.attendanceStatus))
      || !(value.membershipsMayOverlap === undefined || typeof value.membershipsMayOverlap === 'boolean')) throw new Error('invalid_tool_result');
    if (value.status === 'ok') {
      if (value.metric === 'grade_count' && (!Number.isSafeInteger(value.count) || !value.grade || !value.classLabel
        || !Number.isSafeInteger(value.total) || !Number.isSafeInteger(value.complete) || !Number.isSafeInteger(value.incomplete)
        || !Number.isSafeInteger(value.items) || !Number.isSafeInteger(value.recorded) || !Number.isSafeInteger(value.missing)
        || value.items < 1 || value.count > value.complete || value.complete + value.incomplete !== value.total
        || value.recorded + value.missing !== value.total * value.items)) throw new Error('invalid_tool_result');
      if (value.metric === 'attendance_count' && (!Number.isSafeInteger(value.count) || !value.date || !value.classLabel || !value.attendanceStatus
        || !Number.isSafeInteger(value.total) || value.count > value.total)) throw new Error('invalid_tool_result');
      if (value.metric === 'roster_count' && (!Number.isSafeInteger(value.count) || !Number.isSafeInteger(value.total) || value.count !== value.total
        || !['selected_class', 'requested_class', 'academic_year', 'all_classes'].includes(value.scope)
        || ['selected_class', 'requested_class'].includes(value.scope) && !value.classLabel)) throw new Error('invalid_tool_result');
      if (value.metric === 'score_summary' && (!Number.isSafeInteger(value.items) || !Number.isSafeInteger(value.complete)
        || !Number.isSafeInteger(value.incomplete) || !Number.isSafeInteger(value.recorded) || !Number.isSafeInteger(value.missing)
        || !Number.isSafeInteger(value.total) || !value.classLabel || value.complete + value.incomplete !== value.total
        || value.recorded + value.missing !== value.total * value.items)) throw new Error('invalid_tool_result');
    }
    if (value.status === 'no_records' && (value.metric !== 'attendance_count' || !value.date || !value.classLabel
      || value.count != null || !Number.isSafeInteger(value.total))) throw new Error('invalid_tool_result');
    if (value.status === 'no_score_items' && (!['grade_count', 'score_summary'].includes(value.metric) || !value.classLabel)) throw new Error('invalid_tool_result');
    if (value.status === 'class_selection_required' || value.status === 'room_ambiguous' || value.status === 'room_not_found') {
      if (!['selected_class', 'requested_class'].includes(value.scope)) throw new Error('invalid_tool_result');
    }
  } else if (value.kind === 'navigation_result') {
    const action = byId.get(value.target);
    if (!['verified', 'blocked'].includes(value.status) || !action
      || !screenIds.has(value.screen) || typeof value.guided !== 'boolean'
      || !(value.guidance == null || ['add-control', 'menu', 'menu-button'].includes(value.guidance))
      || !(value.classLabel == null || typeof value.classLabel === 'string' && value.classLabel.length <= 120)) throw new Error('invalid_tool_result');
    if (value.status === 'blocked' && (value.guided || value.guidance != null)) throw new Error('invalid_tool_result');
    if (value.guidance === 'add-control' && value.target !== 'add_student') throw new Error('invalid_tool_result');
    if (value.status === 'verified' && (value.screen !== action.screen
      || action.requiresClass && !value.classLabel || !action.requiresClass && value.classLabel != null)) throw new Error('invalid_tool_result');
  }
  return { ...value };
}

function normalizedDigits(value) {
  const thaiDigits = '๐๑๒๓๔๕๖๗๘๙';
  const ascii = String(value).normalize('NFKC').replace(/[๐-๙]/g, digit => String(thaiDigits.indexOf(digit)));
  if (!/^\d+(?:\.\d+)?$/.test(ascii)) return null;
  const number = Number(ascii);
  return Number.isFinite(number) ? number : null;
}

function normalizedRoomCode(value) {
  const thaiDigits = '๐๑๒๓๔๕๖๗๘๙';
  return String(value).normalize('NFKC')
    .replace(/[๐-๙]/g, digit => String(thaiDigits.indexOf(digit)))
    .replace(/[.\s]/g, '').toLocaleLowerCase();
}

function compactRoomCode(value) {
  const match = String(value || '').match(/(?:ป|ม)\.?\s*[\p{N}]+(?:\s*\/\s*[\p{N}]+)?/iu);
  if (!match) return null;
  const thaiDigits = '๐๑๒๓๔๕๖๗๘๙';
  return match[0].normalize('NFKC')
    .replace(/[๐-๙]/g, digit => String(thaiDigits.indexOf(digit)))
    .replace(/\s*\/\s*/g, '/')
    .replace(/^([ปม])(?=[0-9])/u, '$1.')
    .replace(/\s+/g, '');
}

function normalizeGroundedToolLiterals(value, toolResult) {
  let reply = String(value || '');
  const replaceLiteral = (literal, token) => {
    if (literal == null || literal === '') return;
    reply = reply.split(String(literal)).join(token);
  };

  replaceLiteral(toolResult.classLabel, '{{class}}');
  replaceLiteral(toolResult.date, '{{date}}');

  const roomCodePattern = /(?:ป|ม)\.?\s*[\p{N}]+(?:\s*\/\s*[\p{N}]+)?/giu;
  const roomCodes = String(toolResult.classLabel || '').match(roomCodePattern) || [];
  reply = reply.replace(roomCodePattern, value => roomCodes.some(code => normalizedRoomCode(code) === normalizedRoomCode(value)) ? '{{room}}' : value);

  if (toolResult.grade != null && toolResult.grade !== '') {
    reply = reply.replace(/((?:เกรด|grade)\s*)([\p{N}]+(?:[.,][\p{N}]+)?)/giu, (match, prefix, value) =>
      normalizedDigits(value) === normalizedDigits(toolResult.grade) ? `${prefix}{{grade}}` : match);
  }
  if (toolResult.academicYear != null) {
    reply = reply.replace(/((?:ปีการศึกษา|พ\.?\s*ศ\.?|ปี\s*พ\.?\s*ศ\.?)\s*)([\p{N}]{4})/giu, (match, prefix, value) =>
      normalizedDigits(value) === toolResult.academicYear ? `${prefix}{{year}}` : match);
  }

  if (toolResult.count != null) {
    const peopleUnit = '(?:คน|ราย|นักเรียน|students?|people)';
    const countPattern = new RegExp(`([\\p{N}]+(?:[.,][\\p{N}]+)?)(?=\\s*${peopleUnit})`, 'giu');
    reply = reply.replace(countPattern, value => {
      if (normalizedDigits(value) !== toolResult.count) throw new Error('invalid_ai_response');
      return '{{count}}';
    });
  }
  return reply;
}

function validateToolReply(value, toolResult) {
  const reply = normalizeGroundedToolLiterals(value, toolResult);
  if (!reply.trim() || reply.length > 1500) throw new Error('invalid_ai_response');
  const fields = {
    class: toolResult.classLabel,
    room: compactRoomCode(toolResult.classLabel),
    year: toolResult.academicYear,
    date: toolResult.date,
    count: toolResult.count,
    total: toolResult.total,
    complete: toolResult.complete,
    incomplete: toolResult.incomplete,
    items: toolResult.items,
    recorded: toolResult.recorded,
    missing: toolResult.missing,
    grade: toolResult.grade,
    attendanceStatus: toolResult.attendanceStatus,
    routeStatus: toolResult.kind === 'navigation_result'
      ? (toolResult.status === 'verified' ? 'verified' : 'blocked') : null
  };
  const matched = [];
  const withoutPlaceholders = reply.replace(/\{\{([A-Za-z]+)\}\}/g, (_match, key) => {
    if (!Object.hasOwn(fields, key) || fields[key] == null || fields[key] === '') throw new Error('invalid_ai_response');
    matched.push(key);
    return 'x';
  });
  if (/[\p{N}]/u.test(withoutPlaceholders) || /\{\{[^}]*\}\}/.test(withoutPlaceholders)) throw new Error('invalid_ai_response');
  if (hasUnverifiedMetricCount('กี่คน', { reply: withoutPlaceholders })) throw new Error('invalid_ai_response');
  const has = key => matched.includes(key);
  const hasClass = () => has('class') || has('room');
  if (toolResult.kind === 'classroom_read') {
    if (toolResult.status === 'ok' && toolResult.metric === 'grade_count' && (!has('count') || !has('grade') || !hasClass())) throw new Error('invalid_ai_response');
    if (toolResult.status === 'ok' && toolResult.metric === 'attendance_count' && (!has('count') || !has('date') || !hasClass())) throw new Error('invalid_ai_response');
    if (toolResult.status === 'ok' && toolResult.metric === 'roster_count' && !has('count')) throw new Error('invalid_ai_response');
    if (toolResult.status === 'ok' && toolResult.metric === 'score_summary'
      && (!has('items') || !has('complete') || !has('incomplete') || !has('recorded') || !has('missing') || !hasClass())) throw new Error('invalid_ai_response');
    if (toolResult.status === 'no_records' && (!has('date') || !hasClass())) throw new Error('invalid_ai_response');
    if (toolResult.status === 'no_score_items' && !hasClass()) throw new Error('invalid_ai_response');
  } else if (toolResult.kind === 'navigation_result') {
    if (!has('routeStatus')) throw new Error('invalid_ai_response');
    const claimsSuccess = /(?:เปิด|พาไป|นำทาง)[^.!?\n]{0,36}(?<!ไม่)(?:แล้ว|เรียบร้อย|สำเร็จ)|(?<!ไม่)(?:สำเร็จ|เรียบร้อย|เสร็จ)(?:แล้ว|ค่ะ|นะคะ)?/u.test(withoutPlaceholders);
    const claimsFailure = /(?:เปิด|พาไป|นำทาง)[^.!?\n]{0,36}(?:ไม่ได้|ไม่สำเร็จ|ไม่ตรง|ล้มเหลว)|(?:ไม่สำเร็จ|ล้มเหลว)/u.test(withoutPlaceholders);
    if (toolResult.status === 'blocked' && claimsSuccess || toolResult.status === 'verified' && claimsFailure) {
      throw new Error('invalid_ai_response');
    }
  }
  return reply;
}

function cleanPreferences(value) {
  const output = [];
  (Array.isArray(value) ? value : []).slice(0, 16).forEach(item => {
    if (output.length >= 3) return;
    const text = String(item || '').replace(/[\r\n]+/g, ' ').normalize('NFKC').trim().slice(0, 80);
    if (!text || /\p{N}|@|นักเรียน|คะแนน|รายชื่อ|รหัส|ห้องเรียน|(?:^|\s)[a-f0-9-]{20,}(?:$|\s)/iu.test(text)) return;
    if (!/ชอบ|อยากให้|ต้องการ|ใช้ภาษา|เรียกฉันว่า|ให้เรียก|ตอบสั้น|อธิบายละเอียด/iu.test(text)) return;
    if (!output.includes(text)) output.push(text);
  });
  return output;
}

function cleanContext(value) {
  const screen = String(value?.screen || '').slice(0, 40);
  const output = {
    screen: screenIds.has(screen) ? screen : 'unknown',
    hasSelectedClass: value?.hasSelectedClass === true || Boolean(value?.selectedClassId),
    preferences: cleanPreferences(value?.preferences)
  };
  if (Number.isInteger(value?.academicYear) && value.academicYear >= 2500 && value.academicYear <= 3000) output.academicYear = value.academicYear;
  if (validDateKey(value?.today, false)) output.today = value.today;
  if (validDateKey(value?.selectedAttendanceDate, false)) output.selectedAttendanceDate = value.selectedAttendanceDate;
  const currentClass = value?.currentClass;
  if (currentClass && typeof currentClass === 'object' && !Array.isArray(currentClass)) {
    const subject = String(currentClass.subject || '').replace(/[\r\n\u0000-\u001f]+/g, ' ').trim().slice(0, 80);
    const className = String(currentClass.className || '').replace(/[\r\n\u0000-\u001f]+/g, ' ').trim().slice(0, 80);
    const currentYear = Number.isInteger(currentClass.academicYear) && currentClass.academicYear >= 2500 && currentClass.academicYear <= 3000
      ? currentClass.academicYear : null;
    if (subject || className || currentYear != null) output.currentClass = { subject, className, academicYear: currentYear };
  }
  const prior = value?.priorRead;
  if (prior && typeof prior === 'object' && !Array.isArray(prior)) {
    try { output.priorRead = validateReadIntent(prior); } catch (_) {}
  }
  return output;
}

function cleanHistory(value) {
  return (Array.isArray(value) ? value : []).slice(-8).map(turn => ({
    role: turn?.role === 'assistant' ? 'assistant' : 'user',
    content: cleanTeacherText(turn?.content, 800)
  })).filter(turn => turn.content);
}

function cleanTeacherText(value, maxLength = 1000) {
  const text = String(value || '').replace(/[\r\n\u0000-\u001f]+/g, ' ').trim().slice(0, maxLength);
  const personal = /(?:นักเรียนชื่อ\s*[\p{L}]|ชื่อ(?:จริง)?ของนักเรียน|รหัสนักเรียน\s*[:#]?\s*[\p{L}\p{N}]|เลขประจำตัวนักเรียน\s*[:#]?\s*[\p{L}\p{N}]|คะแนนรายบุคคล|คะแนน(?:ดิบ)?\s*(?:ของ\s*)?(?:นักเรียน\s*)?[\p{N}]|(?:ได้คะแนน|คะแนนที่ได้|ทำคะแนนได้)\s*[\p{N}]|[0-9a-f]{8}-[0-9a-f-]{27,})/iu;
  return personal.test(text)
    ? 'คำถามนี้เกี่ยวกับข้อมูลรายบุคคลของนักเรียน โปรดอธิบายขอบเขตความเป็นส่วนตัวและแนะนำให้ครูตรวจในหน้าของแอป'
    : text;
}

function validateAnswer(value, options = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid_ai_response');
  const expectedKeys = options.readSupport || options.compose ? ['action', 'readIntent', 'reply'] : ['action', 'reply'];
  if (Object.keys(value).sort().join(',') !== [...expectedKeys].sort().join(',')
    || !expectedKeys.every(key => Object.hasOwn(value, key))) throw new Error('invalid_ai_response');
  const reply = String(value.reply || '').trim().slice(0, 1500);
  if (!reply) throw new Error('invalid_ai_response');
  const actionValue = value.action == null ? null : value.action;
  let readIntent = null;
  if (options.readSupport) {
    readIntent = validateReadIntent(value.readIntent);
    if (actionValue && readIntent) throw new Error('invalid_ai_response');
  } else if (value.readIntent != null) throw new Error('invalid_ai_response');
  if (options.compose && (actionValue || readIntent)) throw new Error('invalid_ai_response');
  if (actionValue == null) return { reply: readIntent ? '' : reply, action: null, ...(options.readSupport ? { readIntent } : {}) };
  const action = actionValue;
  if (!action || action.type !== 'navigate' || !byId.has(action.target)) throw new Error('action_not_allowed');
  return { reply, action: { type: 'navigate', target: action.target, highlight: action.highlight === true }, ...(options.readSupport ? { readIntent } : {}) };
}

function hasUnverifiedMetricCount(message, answer) {
  if (answer?.readIntent) return false;
  const request = String(message || '').normalize('NFKC');
  const asksForCount = /กี่\s*(?:คน|ห้อง|ราย|รายการ|งาน|ครั้ง)|จำนวน\s*(?:นักเรียน|นร|คน|ห้อง|คะแนน|เกรด|งาน|รายการ)/u.test(request);
  if (!asksForCount) return false;
  const reply = String(answer?.reply || '');
  const thaiNumber = /(?:ศูนย์|หนึ่ง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ|ร้อย|พัน|หมื่น|แสน|ล้าน|ยี่สิบ|สามสิบ|สี่สิบ|ห้าสิบ|หกสิบ|เจ็ดสิบ|แปดสิบ|เก้าสิบ)+\s*(?:คน|ห้อง|ราย|รายการ|งาน|ครั้ง|คะแนน|เปอร์เซ็นต์)/u;
  const englishNumber = /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+|\w+-\w+)\s+(?:students?|people|rooms?|records?|items?|assignments?|scores?)\b/i;
  return /[\p{N}]/u.test(reply) || thaiNumber.test(reply) || englishNumber.test(reply);
}

function mockReply(message, context = {}) {
  const text = String(message).toLowerCase();
  const hasClass = context.hasSelectedClass === true || Boolean(context.selectedClassId);
  if (/เช็กชื่อ|เช็คชื่อ|ลงเวลา/.test(text)) return {
    reply: hasClass ? 'จะพาไปหน้าเช็กชื่อของห้องที่เลือก โดยยังไม่บันทึกการเช็กชื่อให้นะคะ' : 'ไปที่ห้องเรียนของฉันก่อน แล้วเลือกห้องที่ต้องการเช็กชื่อค่ะ',
    action: { type: 'navigate', target: hasClass ? 'checkin' : 'classrooms', highlight: true }
  };
  if (/สร้างรายวิชา|เพิ่มรายวิชา|สร้างห้อง|เพิ่มห้อง/.test(text)) return {
    reply: 'เปิดหน้าห้องเรียนแล้วค่ะ กดปุ่ม “เพิ่มห้องเรียน” เพื่อสร้างรายวิชาของคุณ',
    action: { type: 'navigate', target: 'add_class', highlight: true }
  };
  if (/เพิ่มนักเรียน|รายชื่อนักเรียน/.test(text)) return {
    reply: hasClass ? 'เปิดรายชื่อนักเรียนแล้วค่ะ กดปุ่ม “เพิ่มนักเรียน” เพื่อกรอกข้อมูลด้วยตัวเอง' : 'เลือกห้องเรียนก่อนค่ะ แล้วจึงเปิดรายชื่อนักเรียนเพื่อเพิ่มนักเรียน',
    action: { type: 'navigate', target: hasClass ? 'add_student' : 'classrooms', highlight: true }
  };
  const destinations = [
    [/ตารางสอน/, 'timetable'], [/คะแนน/, 'scores'], [/รายงาน/, 'reports'],
    [/คลังสื่อ|สื่อการสอน/, 'library'], [/ตัวชี้วัด/, 'curriculum'],
    [/เครื่องมือ/, 'tools'], [/เกม/, 'games'], [/ตั้งค่า/, 'settings'], [/ช่วยเหลือ|คู่มือ/, 'help'], [/หน้าหลัก/, 'dashboard']
  ];
  const destination = destinations.find(([pattern]) => pattern.test(text));
  if (destination) {
    const entry = byId.get(destination[1]);
    if (entry.requiresClass && !hasClass) return { reply: `เลือกห้องเรียนก่อนเข้า${entry.label}ค่ะ`, action: { type: 'navigate', target: 'classrooms', highlight: true } };
    return { reply: `จะพาไป${entry.label}ค่ะ`, action: { type: 'navigate', target: entry.id, highlight: true } };
  }
  return { reply: 'ClassKru ช่วยจัดการห้องเรียน เช็กชื่อ ตารางสอน คะแนน รายงาน และสื่อการสอนได้ค่ะ บอกได้เลยว่าอยากไปหน้าหรือทำขั้นตอนไหน แล้วฉันจะช่วยชี้ทางให้', action: null };
}

module.exports = { registry, cleanHistory, cleanContext, cleanPreferences, cleanTeacherText, validateAnswer, validateReadIntent, cleanToolResult, validateToolReply, hasUnverifiedMetricCount, mockReply };
