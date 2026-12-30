(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ClassKruAiAnalytics = api;
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  const DAY = 86400000;
  const digits = '๐๑๒๓๔๕๖๗๘๙';
  const normalize = value => String(value || '').replace(/[๐-๙]/g, d => String(digits.indexOf(d))).trim();
  function dayKey(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
  }
  function shift(day, offset) { return new Date(Date.parse(day + 'T00:00:00Z') + offset * DAY).toISOString().slice(0, 10); }
  function parseDate(value) {
    if (dayKey(value)) {
      const year = Number(value.slice(0, 4));
      return year >= 2400 ? dayKey(String(year - 543) + value.slice(4)) : value;
    }
    const m = String(value).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) return null;
    const year = Number(m[3]) >= 2400 ? Number(m[3]) - 543 : Number(m[3]);
    return dayKey(year + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'));
  }
  function dateRange(start, end) {
    if (!dayKey(start) || !dayKey(end)) return null;
    const days = Math.round((Date.parse(end) - Date.parse(start)) / DAY) + 1;
    return days > 0 && days <= 366 ? { start, end, days } : null;
  }
  function parse(message, today, previous = null) {
    const text = normalize(message);
    if (!dayKey(today) || /พาไป|เปิดหน้า|ไปที่|นำทาง|เพิ่มนักเรียน|สร้างรายวิชา/u.test(text)) return null;
    const score = /คะแนน.*เฉลี่ย|เฉลี่ย.*คะแนน|วิเคราะห์คะแนน|สรุปคะแนน|จุดอ่อน|แนวโน้ม(?:คะแนน|ผลการเรียน)|ผลการเรียน/u.test(text);
    const attendance = /(?:สรุป|วิเคราะห์|สถิติ|แนวโน้ม|ย้อนหลัง).*?(?:เข้าเรียน|เช็กชื่อ|เช็คชื่อ|ขาดเรียน|การมาเรียน)|(?:เข้าเรียน|การมาเรียน|ขาดเรียน).*?(?:สรุป|ย้อนหลัง|กี่วัน|แนวโน้ม)/u.test(text);
    const follow = previous && /^(?:แล้ว|ขอ|ดู)?(?:ทุกห้อง|รายห้อง|เทียบห้อง|ย้อนหลัง|วันนี้|เมื่อวาน|7 วัน|30 วัน)/u.test(text);
    if (!score && !attendance && !follow) return null;
    const kind = attendance ? 'attendance' : score ? 'score' : previous.kind;
    const focus = /เปรียบเทียบ|เทียบห้อง|เทียบแต่ละห้อง/u.test(text) ? 'compare'
      : /จุดอ่อน|งานที่.*ต่ำ/u.test(text) ? 'weak'
      : /แนวโน้ม/u.test(text) ? 'trend' : 'summary';
    const scope = /ทุกห้อง|ทั้งหมด|เทียบห้อง|เปรียบเทียบ.*ห้อง/u.test(text) ? 'all'
      : /ห้องนี้|วิชานี้/u.test(text) ? 'current' : null;
    let range = kind === 'attendance' ? dateRange(today, today) : null, dateChoice = false;
    if (kind === 'attendance' || /ย้อนหลัง|ช่วง|ระหว่าง|วันที่|วันนี้|เมื่อวาน|พรุ่งนี้|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}/u.test(text)) {
      const explicit = [...text.matchAll(/\b\d{4}-\d{2}-\d{2}\b|\d{1,2}\/\d{1,2}\/\d{4}/g)].map(m => parseDate(m[0]));
      const last = text.match(/(?:ย้อนหลัง|ช่วง|ล่าสุด)\s*(\d+)\s*วัน/u);
      if (explicit.length) {
        range = explicit.length === 1 ? dateRange(explicit[0], explicit[0]) : explicit.length === 2 ? dateRange(explicit[0], explicit[1]) : null;
        dateChoice = !range || explicit.length === 2 && !/ถึง|–|—| - /u.test(text);
      } else if (last) {
        const days = Number(last[1]);
        range = days > 0 && days <= 366 ? dateRange(shift(today, 1 - days), today) : null;
        dateChoice = !range;
      } else if (/เมื่อวาน/u.test(text)) range = dateRange(shift(today, -1), shift(today, -1));
      else if (/วันนี้/u.test(text)) range = dateRange(today, today);
      else if (/ย้อนหลัง|ช่วง|ระหว่าง|เดือน|สัปดาห์|วันที่|พรุ่งนี้|\d{1,2}\/\d{1,2}\/\d{4}/u.test(text)) dateChoice = true;
      // Never silently replace an unsupported short-year date with today.
      if (/\d{1,2}\/\d{1,2}\/\d{2,3}(?!\d)/u.test(text)) dateChoice = true;
    }
    return { kind, focus, scope, range, dateChoice, combined: Boolean(score && attendance) };
  }
  function allQuery(message) {
    const text = normalize(message);
    const year = text.match(/ปี(?:การศึกษา)?\s*(25\d{2})/);
    return 'ทุกห้อง' + (/ทุกปีการศึกษา/u.test(text) ? ' ทุกปีการศึกษา' : year ? ' ปีการศึกษา ' + year[1] : '');
  }
  const average = values => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const validMark = (raw, max) => ['number', 'string'].includes(typeof raw) && String(raw).trim() !== ''
    && Number.isFinite(Number(raw)) && Number(raw) >= 0 && Number(raw) <= max;
  function rosterValid(students) {
    return Array.isArray(students) && students.every(s => s && s.id != null && String(s.id).trim())
      && new Set(students.map(s => String(s.id))).size === students.length;
  }
  function scoreRoom(room, helpers, range = null) {
    if (!rosterValid(room.students)) return { status: 'invalid', roster: null };
    const roster = room.students.length;
    if (room.scores == null || Array.isArray(room.scores.items) && !room.scores.items.length) return { status: 'no_items', roster };
    if (!Array.isArray(room.scores.items)) return { status: 'invalid', roster };
    try {
      const view = helpers.view(room);
      let items = helpers.items(view).filter(i => i?.id != null && Number.isFinite(Number(i.max)) && Number(i.max) > 0);
      if (!items.length) return { status: 'no_items', roster };
      const undated = items.filter(i => !dayKey(i.date)).length;
      if (range) {
        if (!dateRange(range.start, range.end)) return { status: 'invalid', roster };
        items = items.filter(i => dayKey(i.date) && i.date >= range.start && i.date <= range.end);
        if (!items.length) return { status: 'no_items_in_range', roster, undated };
      }
      // The app's book uses fixed weights out of 100. For cross-room
      // analytics, rescale only buckets that actually have valid items.
      view.scores.items = items;
      const buckets = ['before', 'after', 'mid', 'final'];
      const ratio = view.scores.config?.ratio;
      if (!ratio || buckets.some(key => !Number.isFinite(Number(ratio[key])) || Number(ratio[key]) < 0))
        return { status: 'invalid', roster };
      const active = buckets.filter(key => Number(ratio[key]) > 0 && items.some(item => item.bucket === key));
      const weight = active.reduce((sum, key) => sum + Number(ratio[key]), 0);
      if (!weight) return { status: 'no_weight', roster };
      const weightedItems = items.filter(item => active.includes(item.bucket));
      if (new Set(items.map(i => String(i.id))).size !== items.length) return { status: 'invalid', roster };
      const rows = items.map((item, index) => {
        const max = Number(item.max), marks = view.scores.marks?.[item.id] || {};
        const values = room.students.map(s => validMark(marks[s.id], max) ? Number(marks[s.id]) / max * 100 : null);
        return { label: String(item.name || 'งาน ' + (index + 1)).slice(0, 80), date: dayKey(item.date), index, values,
          mean: average(values.filter(v => v !== null)), recorded: values.filter(v => v !== null).length };
      });
      const complete = room.students.map((student, index) => {
        if (!weightedItems.every(item => validMark(view.scores.marks?.[item.id]?.[student.id], Number(item.max)))) return null;
        const score = helpers.total(view, student.id);
        const scaled = active.reduce((sum, key) => sum + Number(score.cats?.[key]?.scaled), 0);
        return Number.isFinite(scaled) ? Math.round(scaled / weight * 10000) / 100 : null;
      }).filter(v => v !== null && v >= 0 && v <= 100);
      let trend = null;
      if (rows.length >= 2) {
        const dated = rows.every(r => r.date) && new Set(rows.map(r => r.date)).size >= 2;
        const ordered = [...rows].sort(dated ? (a, b) => a.date.localeCompare(b.date) || a.index - b.index : (a, b) => a.index - b.index);
        const dates = dated ? [...new Set(ordered.map(r => r.date))] : [];
        const split = dated ? dates[Math.ceil(dates.length / 2) - 1] : null;
        const early = dated ? ordered.filter(r => r.date <= split) : ordered.slice(0, Math.ceil(ordered.length / 2));
        const late = dated ? ordered.filter(r => r.date > split) : ordered.slice(Math.ceil(ordered.length / 2));
        const pairs = room.students.map((_, index) => [
          average(early.map(r => r.values[index]).filter(v => v !== null)),
          average(late.map(r => r.values[index]).filter(v => v !== null))
        ]).filter(([a, b]) => a !== null && b !== null);
        if (pairs.length) trend = { basis: dated ? 'date' : 'order', early: average(pairs.map(p => p[0])),
          late: average(pairs.map(p => p[1])), paired: pairs.length,
          first: dated ? early[0].date + '–' + early.at(-1).date : 'งาน 1–' + early.length,
          last: dated ? late[0].date + '–' + late.at(-1).date : 'งาน ' + (early.length + 1) + '–' + rows.length };
      }
      const recorded = rows.reduce((n, r) => n + r.recorded, 0);
      return { status: 'ok', roster, undated, weight, active, complete: complete.length, sum: complete.reduce((a, b) => a + b, 0),
        items: rows.length, recorded, cells: rows.length * roster, trend,
        weak: rows.filter(r => r.mean !== null).sort((a, b) => a.mean - b.mean || a.index - b.index)
          .slice(0, 3).map(({ label, mean, recorded }) => ({ label, mean, recorded, roster })) };
    } catch (_) { return { status: 'invalid', roster }; }
  }
  function attendanceRoom(room, range, summarize) {
    if (!rosterValid(room.students)) return { status: 'invalid' };
    if (!dateRange(range?.start, range?.end)) return { status: 'invalid' };
    const counts = { present: 0, late: 0, absent: 0, leave: 0, unmarked: 0 };
    let recordedDays = 0, invalidDays = 0;
    for (let d = range.start; d <= range.end; d = shift(d, 1)) {
      const day = summarize(room, d);
      if (!day?.ok) { invalidDays++; continue; }
      if (!day.recorded) continue;
      if (Object.keys(counts).some(k => !Number.isInteger(day[k]) || day[k] < 0)
        || Object.keys(counts).reduce((n, k) => n + day[k], 0) !== room.students.length) { invalidDays++; continue; }
      recordedDays++;
      for (const key of Object.keys(counts)) counts[key] += day[key];
    }
    return { status: recordedDays ? 'ok' : 'no_records', roster: room.students.length, recordedDays, invalidDays, ...counts };
  }
  function analyze(rooms, plan, helpers) {
    if (!Array.isArray(rooms) || !rooms.length || !['score', 'attendance'].includes(plan?.kind)) return { ok: false, reason: 'no_classes' };
    if (plan.kind === 'attendance' && !dateRange(plan.range?.start, plan.range?.end)) return { ok: false, reason: 'date_required' };
    const rows = rooms.map(room => ({ label: String(room.label).slice(0, 120), year: room.year,
      ...(plan.kind === 'score' ? scoreRoom(room.data, helpers, plan.range) : attendanceRoom(room.data, plan.range, helpers.attendance)) }));
    const valid = rows.filter(r => r.status === 'ok');
    const totals = plan.kind === 'score' ? {
      complete: valid.reduce((n, r) => n + r.complete, 0), sum: valid.reduce((n, r) => n + r.sum, 0),
      roster: rows.reduce((n, r) => n + (r.roster || 0), 0),
      recorded: valid.reduce((n, r) => n + r.recorded, 0), cells: valid.reduce((n, r) => n + r.cells, 0)
    } : { ...Object.fromEntries(['present', 'late', 'absent', 'leave', 'unmarked', 'recordedDays', 'invalidDays'].map(k =>
      [k, rows.reduce((n, r) => n + (r[k] || 0), 0)])), expectedDays: rooms.length * plan.range.days };
    if (plan.focus === 'compare') rows.sort((a, b) => {
      if (a.status !== 'ok' || b.status !== 'ok') return Number(a.status !== 'ok') - Number(b.status !== 'ok');
      return plan.kind === 'score'
        ? (b.complete ? b.sum / b.complete : -1) - (a.complete ? a.sum / a.complete : -1) || a.label.localeCompare(b.label, 'th')
        : a.label.localeCompare(b.label, 'th');
    });
    return { ok: valid.length > 0, reason: valid.length ? null : 'no_records', kind: plan.kind, focus: plan.focus,
      range: plan.range, rows, totals, included: valid.length, source: helpers.source };
  }
  function pageSize(report) { return report.kind === 'score' && report.focus !== 'compare' ? 1 : 5; }
  function format(report, page = 0) {
    if (!report.rows) return 'ยังสรุปไม่ได้ค่ะ กรุณาตรวจสอบห้องและช่วงวันที่';
    const num = n => Number(n).toLocaleString('th-TH', { maximumFractionDigits: 1 });
    const { rows, totals } = report;
    const size = pageSize(report), pages = Math.max(1, Math.ceil(rows.length / size));
    const index = Math.max(0, Math.min(pages - 1, page));
    const visible = rows.slice(index * size, (index + 1) * size);
    const lines = [];
    const missing = rows.filter(r => r.status !== 'ok').length;
    if (report.year) lines.push('ปีการศึกษา ' + report.year);
    if (report.unknownYears) lines.push('ไม่รวมห้องไม่ระบุปี ' + report.unknownYears + ' ห้อง');
    if (report.kind === 'score') {
      if (report.range) lines.push('ช่วงคะแนน ' + report.range.start + ' ถึง ' + report.range.end + ' (ไม่รวมงานไม่มีวันที่)');
      lines.push(totals.complete ? 'คะแนนเฉลี่ย ' + num(totals.sum / totals.complete) + '/100 จาก ' + num(totals.complete) + '/' + num(totals.roster) + ' รายชื่อที่คะแนนครบ' : 'ยังไม่มีคะแนนครบสำหรับคำนวณค่าเฉลี่ย');
      lines.push('ช่องคะแนนที่มีข้อมูล ' + totals.recorded + '/' + totals.cells + ' (เฉพาะห้องที่อ่านได้)');
      if (rows.length > 1 && index === 0 && ['summary', 'weak'].includes(report.focus)) {
        const lowest = rows.flatMap(r => (r.weak || []).map(w => ({ ...w, room: r.label })))
          .sort((a, b) => a.mean - b.mean).slice(0, 3);
        for (const w of lowest) lines.push('งานเฉลี่ยต่ำสุด: ' + w.room + ' · ' + w.label + ' ' + num(w.mean) + '% (' + w.recorded + '/' + w.roster + ')');
      }
      for (const r of visible) {
        if (r.status !== 'ok') { lines.push(r.label + ': ' + (r.status === 'no_items' ? 'ไม่มีรายการคะแนน' : r.status === 'no_items_in_range' ? 'ไม่มีงานลงวันที่ในช่วงนี้' : r.status === 'no_weight' ? 'หมวดที่มีงานไม่มีน้ำหนักมากกว่า 0' : 'ข้อมูลคะแนนไม่สมบูรณ์')); continue; }
        lines.push(r.label + ' · ฐานน้ำหนักหมวดที่มีงาน ' + num(r.weight) + ' ปรับเป็น 100');
        if (rows.length > 1) lines.push(r.label + ': ' + (r.complete ? num(r.sum / r.complete) + '/100' : 'ยังไม่มีคะแนนครบ') + ' (' + r.complete + '/' + r.roster + ' รายชื่อ)');
        if (report.focus !== 'compare') {
          lines.push('บันทึก ' + r.recorded + '/' + r.cells + ' ช่อง');
          if (rows.length === 1 && (report.focus === 'weak' || report.focus === 'summary')) for (const w of r.weak)
            lines.push('งานเฉลี่ยต่ำสุด: ' + w.label + ' ' + num(w.mean) + '% (' + w.recorded + '/' + w.roster + ' รายชื่อ)');
          if (report.focus === 'trend' || report.focus === 'summary') lines.push(r.trend
            ? 'แนวโน้ม' + (r.trend.basis === 'date' ? 'ตามวันที่ ' : 'ตามลำดับงาน ไม่ใช่เวลา ') + r.trend.first + ' → ' + r.trend.last
              + ': ' + num(r.trend.early) + '% → ' + num(r.trend.late) + '% (' + r.trend.paired + ' รายชื่อที่มีคะแนนทั้งสองช่วง)'
            : 'ข้อมูลสองช่วงที่เทียบกันได้ยังไม่พอ');
        }
      }
    } else {
      lines.push('การเข้าเรียน ' + report.range.start + ' ถึง ' + report.range.end + ' · มีบันทึก ' + totals.recordedDays + '/' + totals.expectedDays + ' ห้อง-วัน');
      const status = r => 'มา ' + r.present + ' สาย ' + r.late + ' ขาด ' + r.absent + ' ลา ' + r.leave + ' ยังไม่เช็ก ' + r.unmarked
        + ' (หน่วยรายชื่อ-วัน)';
      if (totals.recordedDays) lines.push(status(totals));
      if (rows.length > 1) for (const r of visible) lines.push(r.label + ': ' + (r.status === 'ok' ? status(r) + ' (' + r.recordedDays + ' วัน)' : 'ยังไม่มีข้อมูลที่ใช้ได้'));
      if (totals.invalidDays) lines.push('อ่านไม่ได้ ' + totals.invalidDays + ' ห้อง-วัน');
    }
    if (missing) lines.push('มี ' + missing + ' ห้องที่ไม่มีข้อมูลเพียงพอ');
    if (rows.length > 1 || report.kind === 'attendance') lines.push('นับตามรายวิชา/ห้อง-วัน ผู้เรียนอาจซ้ำได้');
    if (report.source === 'browser') lines.push('ข้อมูลในเบราว์เซอร์อาจยังไม่ซิงก์');
    if (pages > 1) lines.push('หน้า ' + (index + 1) + '/' + pages);
    return lines.join('\n') + ' ค่ะ';
  }

  function parseStudent(message, today) {
    const text = normalize(message);
    if (!dayKey(today) || /พาไป|เปิดหน้า|เพิ่มนักเรียน|ลบนักเรียน|แก้ไขข้อมูล/u.test(text)) return null;
    if (/กี่คน/u.test(text) && !/คนไหน|ใคร|ติดตาม/u.test(text)) return null;
    const student = /นักเรียน|รายบุคคล|รายคน|คนไหน|ใครบ้าง|ใคร/u.test(text);
    const metric = /คะแนน|เกรด|จุดอ่อน|แนวโน้ม|ขาด(?:เรียน)?บ่อย|เข้าเรียน|มาเรียน|งานไม่ครบ|งานค้าง|ติดตาม|วิเคราะห์นักเรียน|วิเคราะห์รายบุคคล/u.test(text);
    if (!student || !metric) return null;
    const datePlan = parse('สรุปการเข้าเรียน ' + text, today);
    const hasPeriod = /ย้อนหลัง|ช่วง|ระหว่าง|วันที่|วันนี้|เมื่อวาน|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4}/u.test(text);
    const thresholdMatch = text.match(/(?:ต่ำกว่า|น้อยกว่า|ไม่ถึง|<)\s*(-?\d+(?:\.\d+)?)/u);
    const threshold = thresholdMatch ? Number(thresholdMatch[1]) : 60;
    const thresholdInvalid = /ต่ำกว่า|น้อยกว่า|ไม่ถึง|</u.test(text) && (!thresholdMatch || threshold < 0 || threshold > 100
      || /เกรด/u.test(text));
    const criteria = [];
    if (/คะแนนต่ำ/u.test(text) || thresholdMatch) criteria.push('score');
    if (/ขาด(?:เรียน)?บ่อย/u.test(text)) criteria.push('attendance');
    if (/งานไม่ครบ|งานค้าง/u.test(text)) criteria.push('missing');
    if (!criteria.length) criteria.push('score', 'attendance', 'missing');
    return { focus: /คนไหน|ใครบ้าง|ใคร|ติดตาม|คะแนนต่ำ|ขาด(?:เรียน)?บ่อย|งานไม่ครบ|งานค้าง/u.test(text) || thresholdMatch ? 'follow' : 'person',
      threshold, thresholdInvalid: Boolean(thresholdInvalid), criteria, criterion: criteria.length === 1 ? criteria[0] : 'any',
      range: hasPeriod ? datePlan?.range : dateRange(shift(today, -29), today),
      scoreRange: hasPeriod ? datePlan?.range : null,
      dateChoice: hasPeriod && (!datePlan?.range || datePlan.dateChoice) };
  }
  // All identities and per-student values stay in this browser. A missing mark
  // never contributes a zero; absence rates use marked days only.
  function studentInsights(room, range, helpers, scoreRange = null, threshold = 60) {
    if (!rosterValid(room?.students) || !dateRange(range?.start, range?.end)) return null;
    const classScore = scoreRoom(room, helpers, scoreRange);
    let view = null, items = [], active = [], weight = 0;
    try {
      if (['ok', 'no_weight'].includes(classScore.status)) {
        view = helpers.view(room);
        items = helpers.items(view).filter(i => i?.id != null && Number.isFinite(Number(i.max)) && Number(i.max) > 0);
        if (scoreRange) items = items.filter(i => dayKey(i.date) && i.date >= scoreRange.start && i.date <= scoreRange.end);
        view.scores.items = items;
        active = classScore.active || [];
        weight = classScore.weight || 0;
      }
    } catch (_) { view = null; }
    const weighted = items.filter(i => active.includes(i.bucket));
    const itemMeans = items.map(item => {
      const max = Number(item.max), marks = view.scores.marks?.[item.id] || {};
      const values = room.students.map(s => validMark(marks[s.id], max) ? Number(marks[s.id]) / max * 100 : null);
      return { label: String(item.name || 'งาน').slice(0, 80), max, marks, mean: average(values.filter(v => v !== null)) };
    });
    const days = [];
    let invalidDays = 0;
    for (const key of Object.keys(room.attendance || {})) {
      if (!dayKey(key) || key < range.start || key > range.end) continue;
      const summary = helpers.attendance(room, key);
      if (!summary?.ok) { invalidDays++; continue; }
      if (summary.recorded) days.push(room.attendance[key]);
    }
    const classMean = classScore.complete ? classScore.sum / classScore.complete : null;
    return room.students.map(student => {
      const id = student.id;
      const missing = view ? items.filter(i => !validMark(view.scores.marks?.[i.id]?.[id], Number(i.max))).length : null;
      const missingLabels = view ? items.filter(i => !validMark(view.scores.marks?.[i.id]?.[id], Number(i.max)))
        .slice(0, 2).map(i => String(i.name || 'งาน').slice(0, 80)) : [];
      const weightedMissing = view ? weighted.some(i => !validMark(view.scores.marks?.[i.id]?.[id], Number(i.max))) : true;
      let score = null;
      if (view && weight && !weightedMissing) {
        const total = helpers.total(view, id);
        const scaled = active.reduce((n, key) => n + Number(total.cats?.[key]?.scaled), 0);
        if (Number.isFinite(scaled)) score = Math.round(scaled / weight * 10000) / 100;
      }
      const counts = { present: 0, late: 0, absent: 0, leave: 0, unmarked: 0 };
      for (const day of days) {
        const status = day[id];
        if (Object.prototype.hasOwnProperty.call(counts, status) && status !== 'unmarked') counts[status]++;
        else counts.unmarked++;
      }
      const marked = counts.present + counts.late + counts.absent + counts.leave;
      const frequent = counts.absent >= 3 || marked >= 5 && counts.absent / marked >= 0.2;
      const flags = [];
      if (score !== null && score < threshold) flags.push('คะแนนต่ำกว่า ' + threshold + '/100');
      if (frequent) flags.push('ขาดถึงเกณฑ์ติดตาม');
      if (missing > 0) flags.push('คะแนนงานยังไม่ครบ');
      const weak = itemMeans.flatMap(item => validMark(item.marks[id], item.max) && item.mean !== null
        ? [{ label: item.label, value: Number(item.marks[id]) / item.max * 100, mean: item.mean }] : [])
        .sort((a, b) => (a.value - a.mean) - (b.value - b.mean) || a.value - b.value).slice(0, 2);
      return { id, score, classMean, missing, itemCount: items.length, counts, marked, recordedDays: days.length,
        invalidDays, flags, weak, missingLabels, trend: null, weight, threshold };
    });
  }
  function studentText(row, room, range, helpers, person = false) {
    const num = n => Number(n).toLocaleString('th-TH', { maximumFractionDigits: 1 });
    const lines = [room.label, row.score === null ? (row.missing === null ? 'ยังไม่มีข้อมูลคะแนนที่ใช้ได้'
      : !row.weight ? 'ยังไม่มีหมวดที่มีน้ำหนักสำหรับค่าเฉลี่ย' : 'ยังมีคะแนนไม่ครบสำหรับค่าเฉลี่ย') :
      'คะแนน ' + num(row.score) + '/100' + (row.classMean === null ? '' : ' · ค่าเฉลี่ยห้อง ' + num(row.classMean) + '/100')
        + ' (ฐานน้ำหนัก ' + num(row.weight) + ' ปรับเป็น 100)',
      row.missing === null ? 'ยังไม่มีข้อมูลคะแนนที่ใช้ได้' : 'งานที่ยังไม่ครบ ' + row.missing + '/' + row.itemCount,
      'เข้าเรียน ' + range.start + ' ถึง ' + range.end + ' · มีบันทึก ' + row.recordedDays + ' วัน'];
    if (helpers.scoreRange) lines.splice(1, 0, 'ช่วงคะแนน ' + helpers.scoreRange.start + ' ถึง ' + helpers.scoreRange.end);
    if (row.recordedDays) lines.push('มา ' + row.counts.present + ' สาย ' + row.counts.late + ' ขาด ' + row.counts.absent
      + ' ลา ' + row.counts.leave + ' ยังไม่เช็ก ' + row.counts.unmarked + ' (จากวันที่มีบันทึก)');
    else lines.push('ยังไม่มีบันทึกเข้าเรียนในช่วงนี้');
    if (row.invalidDays) lines.push('อ่านข้อมูลเข้าเรียนไม่ได้ ' + row.invalidDays + ' วัน');
    for (const w of row.weak) lines.push(w.label + ': ' + num(w.value) + '% · เฉลี่ยห้อง ' + num(w.mean) + '%');
    const actions = [];
    if (row.missing > 0) actions.push('ตรวจงาน “' + row.missingLabels.join('”, “') + '” และนัดส่งงาน');
    const review = row.weak.find(w => w.value < w.mean || row.score !== null && row.score < row.threshold && w.value < row.threshold);
    if (review) actions.push('ทบทวนงาน “' + review.label + '” ร่วมกัน แล้วตรวจงานถัดไปในหัวข้อเดียวกัน');
    if (row.flags.includes('ขาดถึงเกณฑ์ติดตาม')) actions.push('ตรวจบันทึกวันที่ขาดและพูดคุยเพื่อวางแผนติดตาม');
    if (actions.length) lines.push('ลอง ' + actions.join(' · '));
    if (person && typeof helpers.studentTrend === 'function') {
      const t = helpers.studentTrend();
      if (t) lines.push('แนวโน้ม' + (t.basis === 'date' ? 'ตามวันที่' : 'ตามลำดับงาน ไม่ใช่เวลา') + ' ' + t.first + ' → ' + t.last
        + ': ' + num(t.early) + '% → ' + num(t.late) + '%');
      else lines.push('ข้อมูลสองช่วงยังไม่พอสำหรับแนวโน้ม');
    }
    return lines.join('\n') + ' ค่ะ';
  }
  return { parse, parseStudent, allQuery, dateRange, scoreRoom, attendanceRoom, analyze, format, pageSize,
    studentInsights, studentText };
});
