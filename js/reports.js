function escapeReportHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function loadWebAttendanceMatrix() {
  const select = document.getElementById('web-attendance-class-select');
  if (!select) return;
  const curVal = select.value;
  select.innerHTML = '';
  appState.classes.forEach(c => {
    select.innerHTML += `<option value="${c.id}" ${curVal===c.id?'selected':''}>${c.subject} (${c.className})</option>`;
  });
  if (!select.value && appState.classes.length > 0) select.value = appState.classes[0].id;
  const c = appState.classes.find(x => x.id === select.value);
  const table = document.getElementById('web-attendance-matrix-table');
  if (!c || c.students.length === 0) { table.innerHTML = '<tr><td class="empty-state">ไม่มีข้อมูล</td></tr>'; return; }
  const dates = Object.keys(c.attendance || {}).sort().slice(-10);
  let html = '<thead><tr><th>ชื่อ</th>';
  dates.forEach(d => { html += `<th style="text-align:center;font-size:0.65rem;">${d.slice(5)}</th>`; });
  html += '</tr></thead><tbody>';
  c.students.forEach(s => {
    html += `<tr><td style="font-weight:700;font-size:0.78rem;white-space:nowrap;">${s.name}</td>`;
    dates.forEach(d => {
      const st = (c.attendance[d] || {})[s.id] || '';
      const colors = { present:'var(--color-present)', late:'var(--color-late)', absent:'var(--color-absent)', leave:'var(--color-leave)' };
      const bg = colors[st] || '#e5e5ea';
      html += `<td style="text-align:center;"><span style="display:inline-block;width:14px;height:14px;border-radius:50%;background:${bg};"></span></td>`;
    });
    html += '</tr>';
  });
  html += '</tbody>';
  table.innerHTML = html;
}

// ==================== REPORTS ====================
// หน้าเลือกวิชา (renderWebReports) ถูกยกเลิกแล้ว — เข้ารายงานผ่านการ์ดหน้าห้องเรียนวิชาสอนเท่านั้น
// routing กลาง (navigateToWebScreen) เด้ง #reports ที่ไม่มีห้อง → หน้าห้องเรียนวิชาสอน

function goBackToWebReportsSelection() {
  // เข้ารายงานจากการ์ดห้อง → กลับหน้าห้องเรียนวิชาสอน (การ์ดคือตัวเลือกห้องอยู่แล้ว)
  // เลิกหน้าเลือกวิชาของรายงานแล้ว — เดสก์ท็อป/มือถือกลับที่เดียวกัน
  navigateToWebScreen('classrooms');
}

function switchWebReportTab(tab) {
  // รายคาบถูกรวมไว้ในภาพรวมแล้ว แต่รองรับลิงก์เก่าให้เปิดหน้าใหม่ได้ตามปกติ
  if (tab === 'weekly') tab = 'overall';
  currentWebReportTab = tab;
  document.querySelectorAll('.report-tab-item').forEach(b => b.classList.toggle('active', b.getAttribute('data-tab') === tab));
  ['today','term','overall'].forEach(t => {
    const el = document.getElementById(`web-rep-content-${t}`);
    if (el) el.style.display = t === tab ? 'block' : 'none';
  });
  if (tab === 'today') renderTodayReport();
  else if (tab === 'term') renderTermReport();
  else if (tab === 'overall') {
    renderOverallReport();
    requestAnimationFrame(() => renderWeeklyReport());
  }
}

function renderTodayReport() {
  const c = appState.classes.find(x => x.id === currentClassId);
  if (!c) return;
  const dateObj = repSelectedDate || getNowDate();
  const today = getTodayString(dateObj);
  const isToday = today === getTodayString();
  const rec = (c.attendance || {})[today] || {};
  let p=0,l=0,a=0,lv=0;
  c.students.forEach(s => {
    const st = rec[s.id];
    if (st === 'present') p++; else if (st === 'late') l++; else if (st === 'absent') a++; else if (st === 'leave') lv++;
  });
  const total = p+l+a+lv;
  const pct = total > 0 ? Math.round((p+l) / total * 100) : 0;
  const MONTHS_FULL = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  const MONTHS_SHORT = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  const labelFull = `${dateObj.getDate()} ${MONTHS_FULL[dateObj.getMonth()]} ${dateObj.getFullYear()+543}`;
  const labelShort = `${dateObj.getDate()} ${MONTHS_SHORT[dateObj.getMonth()]}`;
  document.getElementById('web-rep-today-date-label').innerText = isToday ? `${labelFull}` : labelFull;

  // เช็คตารางสอนก่อน: ถ้าวันนั้นห้องนี้ไม่มีคาบ → "ไม่มีคาบสอน" (แม้จะมีข้อมูลเช็คชื่อค้าง),
  // ถ้ามีคาบแต่ยังไม่เช็ค → "ยังไม่ได้เช็คชื่อ" (กันสับสนกับ 0/0% หรือแสดงข้อมูลผิดวัน)
  const progressWrap = document.getElementById('web-rep-today-pct').closest('.progress-container');
  const hasPeriod = appState.timetable.some(t => t.classId === c.id && t.dow === dateObj.getDay());
  if (!hasPeriod || total === 0) {
    const noPeriod = !hasPeriod;
    const icon = noPeriod ? 'hgi-calendar-remove-01' : 'hgi-task-01';
    const msg  = noPeriod ? 'ไม่มีคาบสอน' : 'ยังไม่ได้เช็คชื่อ';
    const sub  = noPeriod ? 'วันนี้ห้องนี้ไม่มีตารางสอน' : 'ยังไม่ได้บันทึกการเช็คชื่อของวันนี้';
    document.getElementById('web-rep-today-pills').innerHTML =
      `<div style="width:100%;text-align:center;color:var(--text-muted);padding:18px 8px;">
        <i class="hgi-stroke ${icon}" style="font-size:2.1rem;display:block;margin-bottom:8px;opacity:0.55;"></i>
        <div style="font-weight:800;font-size:0.98rem;color:var(--text-main);">${msg}</div>
        <div style="font-size:0.8rem;margin-top:3px;">${sub}</div>
      </div>`;
    if (progressWrap) progressWrap.style.display = 'none';
    const badgeEl = document.getElementById('web-rep-today-status-badge');
    badgeEl.innerHTML = `<i class="hgi-stroke ${icon}"></i> ${msg}`;
    badgeEl.style.background = '#f2f2f7';
    badgeEl.style.color = 'var(--text-muted)';
    document.getElementById('web-rep-today-abnormal-card').style.display = 'none';
    return;
  }
  if (progressWrap) progressWrap.style.display = '';

  document.getElementById('web-rep-today-pills').innerHTML = `
    <span class="summary-pill" style="background:var(--color-present-bg);color:var(--color-present);">มา ${p}</span>
    <span class="summary-pill" style="background:var(--color-late-bg);color:var(--color-late-text);">สาย ${l}</span>
    <span class="summary-pill" style="background:var(--color-absent-bg);color:var(--color-absent);">ขาด ${a}</span>
    <span class="summary-pill" style="background:var(--color-leave-bg);color:var(--color-leave);">ลา ${lv}</span>`;
  // อนิเมชัน: บาร์วิ่ง 0 → ค่าจริง + ตัวเลข % นับขึ้น (เหมือนแท็บภาพรวม)
  const todayPctEl = document.getElementById('web-rep-today-pct');
  const todayBar = document.getElementById('web-rep-today-progress');
  todayBar.style.transition = 'none';
  todayBar.style.width = '0%';
  todayPctEl.innerText = '0%';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    todayBar.style.transition = 'width 0.9s cubic-bezier(0.22,1,0.36,1)';
    todayBar.style.width = `${pct}%`;
    const duration = 900, startTime = performance.now();
    (function tick(now){ const t=Math.min((now-startTime)/duration,1); const eased=1-Math.pow(1-t,3); todayPctEl.innerText=Math.round(eased*pct)+'%'; if(t<1)requestAnimationFrame(tick); })(performance.now());
  }));
  const badge = document.getElementById('web-rep-today-status-badge');
  if (a === 0) { badge.innerText = '✅ ปกติ ไม่มีขาดเรียน'; badge.style.background = 'var(--color-present-bg)'; badge.style.color = 'var(--color-present)'; }
  else { badge.innerText = `⚠️ มีขาดเรียน ${a} คน`; badge.style.background = 'var(--color-absent-bg)'; badge.style.color = 'var(--color-absent)'; }

  const abnormalCard = document.getElementById('web-rep-today-abnormal-card');
  const abnormalList = document.getElementById('web-rep-today-abnormal-list');
  const absentStudents = c.students.filter(s => rec[s.id] === 'absent' || rec[s.id] === 'late');
  if (absentStudents.length > 0) {
    abnormalCard.style.display = 'block';
    abnormalList.innerHTML = absentStudents.map(s => `<div style="display:flex;align-items:center;gap:8px;padding:8px;background:${rec[s.id]==='absent'?'var(--color-absent-bg)':'var(--color-late-bg)'};border-radius:8px;font-size:0.82rem;font-weight:700;color:${rec[s.id]==='absent'?'var(--color-absent)':'var(--color-late-text)'}"><i class="hgi-stroke hgi-user"></i> ${s.name} — ${rec[s.id]==='absent'?'ขาด':'สาย'}</div>`).join('');
  } else { abnormalCard.style.display = 'none'; }
}

// ========== REPORT DATE CALENDAR PICKER ==========
function toggleRepCalendar() {
  const popup = document.getElementById('rep-calendar-popup');
  if (!popup) return;
  if (popup.style.display === 'none' || !popup.style.display) {
    const d = repSelectedDate || getNowDate();
    repCalViewYear = d.getFullYear();
    repCalViewMonth = d.getMonth();
    renderRepCalendar();
    popup.style.display = 'block';
    setTimeout(() => document.addEventListener('click', closeRepCalOnOutside), 10);
  } else {
    closeRepCalendar();
  }
}

function closeRepCalendar() {
  const popup = document.getElementById('rep-calendar-popup');
  if (popup) popup.style.display = 'none';
  document.removeEventListener('click', closeRepCalOnOutside);
}

function closeRepCalOnOutside(e) {
  const popup = document.getElementById('rep-calendar-popup');
  const btn = document.getElementById('rep-date-btn');
  if (btn && btn.contains(e.target)) return;
  if (popup && !popup.contains(e.target)) closeRepCalendar();
}

function renderRepCalendar() {
  const popup = document.getElementById('rep-calendar-popup');
  if (!popup) return;
  const thaiMonths = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  const today = getNowDate();
  const todayStr = getTodayString(today);
  const selectedStr = repSelectedDate ? getTodayString(repSelectedDate) : todayStr;
  const firstDay = new Date(repCalViewYear, repCalViewMonth, 1);
  const startDow = firstDay.getDay();
  const daysInMonth = new Date(repCalViewYear, repCalViewMonth + 1, 0).getDate();
  const thaiYear = repCalViewYear + 543;

  let html = `<div class="cal-header">
    <button class="cal-nav-btn" onclick="repCalNavMonth(-1);event.stopPropagation();"><i class="hgi-stroke hgi-arrow-left-01"></i></button>
    <span class="cal-header-title">${thaiMonths[repCalViewMonth]} ${thaiYear}</span>
    <button class="cal-nav-btn" onclick="repCalNavMonth(1);event.stopPropagation();"><i class="hgi-stroke hgi-arrow-right-01"></i></button>
  </div><div class="cal-grid">`;
  ['อา','จ','อ','พ','พฤ','ศ','ส'].forEach(d => { html += `<div class="cal-dow">${d}</div>`; });
  for (let i = 0; i < startDow; i++) html += '<div></div>';

  // จุดใต้วันที่มีคาบสอนของห้องนี้ — ให้เหมือนปฏิทินหน้าเช็คชื่อ (ดู renderSwipeCalendar)
  const scheduledDoWs = classScheduledDoWs(currentClassId);

  for (let d = 1; d <= daysInMonth; d++) {
    const dObj = new Date(repCalViewYear, repCalViewMonth, d);
    const dStr = getTodayString(dObj);
    const dow = dObj.getDay();
    const isWknd = dow === 0 || dow === 6;
    const isTdy = dStr === todayStr;
    const isSel = dStr === selectedStr && !isTdy;
    let cls = 'cal-day';
    if (isTdy) cls += ' today';
    else if (isSel) cls += ' selected';
    if (isWknd && !isTdy && !isSel) cls += ' weekend';
    if (scheduledDoWs.has(dow)) cls += ' has-class';
    html += `<div class="${cls}" onclick="selectRepCalDate(${repCalViewYear},${repCalViewMonth},${d});event.stopPropagation();">${d}</div>`;
  }
  html += `</div><button class="cal-today-btn" onclick="selectRepCalToday();event.stopPropagation();">วันนี้</button>`;
  popup.innerHTML = html;
}

function repCalNavMonth(delta) {
  repCalViewMonth += delta;
  if (repCalViewMonth > 11) { repCalViewMonth = 0; repCalViewYear++; }
  if (repCalViewMonth < 0) { repCalViewMonth = 11; repCalViewYear--; }
  renderRepCalendar();
}

function selectRepCalDate(y, m, d) {
  repSelectedDate = new Date(y, m, d);
  closeRepCalendar();
  renderTodayReport();
}

function selectRepCalToday() {
  repSelectedDate = null;
  closeRepCalendar();
  renderTodayReport();
}

function renderWeeklyReport() {
  const c = appState.classes.find(x => x.id === currentClassId);
  if (!c) return;
  const MONTHS_TH = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  const DOW_TH = ['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'];
  const today = getTodayString();
  // แต่ละวันที่เช็คชื่อ = 1 คาบ (report รายคาบ ไม่รวมเป็นสัปดาห์)
  const sessions = Object.keys(c.attendance || {}).filter(d => d <= today).sort();

  // นิยามเดียวทั้งระบบ: เฉพาะ "ขาด" หักเวลาเรียน — สาย/ลา นับเป็นมา
  // คนที่ยังไม่ได้เช็ค (ไม่มีข้อมูล) = ไม่นับ (หารเฉพาะคนที่เช็คจริงในคาบนั้น)
  const statDay = d => {
    let absent=0, late=0, leave=0, checked=0;
    c.students.forEach(s => {
      const st=(c.attendance[d]||{})[s.id];
      if(!st) return; // ไม่มีข้อมูล = ไม่นับ
      checked++;
      if(st==='absent')absent++; else if(st==='late')late++; else if(st==='leave')leave++;
    });
    return { absent, late, leave, checked, pct: checked>0 ? Math.round((checked-absent)/checked*100) : 0 };
  };
  const dateLabel = d => { const o = new Date(d+'T00:00:00'); return `${o.getDate()} ${MONTHS_TH[o.getMonth()]}`; };
  const dowLabel  = d => { const o = new Date(d+'T00:00:00'); return DOW_TH[o.getDay()]; };

  const lessonsEl = document.getElementById('web-rep-weekly-lessons');
  const pillsEl   = document.getElementById('web-rep-weekly-pills');
  const insEl     = document.getElementById('web-rep-weekly-insights');
  const chart     = document.getElementById('web-rep-weekly-trend-chart');

  if (!sessions.length) {
    lessonsEl.innerText = '0 คาบ';
    pillsEl.innerHTML = '<span class="subtitle">ยังไม่มีข้อมูลการเช็คชื่อ</span>';
    insEl.innerText = 'ยังไม่มีข้อมูล';
    chart.innerHTML = '';
    return;
  }

  // สรุปภาพรวมทุกคาบ
  const perSession = sessions.map(d => ({ d, s: statDay(d) }));
  let oAbsent=0, oLate=0, oLeave=0, oChecked=0;
  perSession.forEach(x => { oAbsent+=x.s.absent; oLate+=x.s.late; oLeave+=x.s.leave; oChecked+=x.s.checked; });
  const overallPct = oChecked>0 ? Math.round((oChecked-oAbsent)/oChecked*100) : 0;

  lessonsEl.innerText = `${sessions.length} คาบ`;
  pillsEl.innerHTML =
    `<span class="summary-pill" style="background:var(--color-present-bg);color:var(--color-present);font-weight:800;">เข้าเรียนเฉลี่ย ${overallPct}%</span>`
    + `<span class="summary-pill" style="background:var(--color-absent-bg);color:var(--color-absent);">ขาด ${oAbsent} ครั้ง</span>`
    + `<span class="summary-pill" style="background:var(--color-late-bg);color:var(--color-late-text);">สาย ${oLate} ครั้ง</span>`
    + `<span class="summary-pill" style="background:var(--color-leave-bg);color:var(--color-leave);">ลา ${oLeave} ครั้ง</span>`;

  // insight: ภาพรวม + คาบที่เข้าเรียนน้อยสุด
  const worst = perSession.reduce((a, x) => (!a || x.s.pct < a.s.pct ? x : a), null);
  insEl.innerText = `จากทั้งหมด ${sessions.length} คาบ เข้าเรียนเฉลี่ย ${overallPct}%`
    + (oAbsent>0 ? ` · ขาดรวม ${oAbsent} ครั้ง` : ' · ไม่มีขาด')
    + (worst && worst.s.pct < 100 ? ` · คาบที่เข้าเรียนน้อยสุด ${dateLabel(worst.d)} (${worst.s.pct}%)` : '');

  // กราฟแท่งรายคาบ: Y = % เข้าเรียน, X = แต่ละคาบ (วันที่) — เลื่อนแนวนอนได้
  const PAD = { top: 32, right: 16, bottom: 48, left: 44 };
  const H = 210;
  const slotW = 56;
  const minW = chart.clientWidth || 600;
  const W = Math.max(minW, PAD.left + sessions.length * slotW + PAD.right);
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;
  const barW = Math.min(slotW * 0.55, 26);

  const yTicks = [0, 25, 50, 75, 100];
  const yPos = pct => PAD.top + chartH - (pct / 100) * chartH;
  const xCenter = i => PAD.left + slotW * i + slotW / 2;

  let gridSvg = '';
  yTicks.forEach(t => {
    const y = yPos(t);
    gridSvg += `<line x1="${PAD.left}" y1="${y}" x2="${PAD.left + chartW}" y2="${y}"
      stroke="${t === 0 ? '#bbb' : '#ebebeb'}" stroke-width="${t === 0 ? 1.5 : 1}" stroke-dasharray="${t === 0 ? '' : '4,3'}"/>
      <text x="${PAD.left - 6}" y="${y + 4}" text-anchor="end" font-size="12" fill="#888" font-family="LINE Seed Sans TH, sans-serif">${t}%</text>`;
  });

  const baseline = PAD.top + chartH;
  let barsSvg = '', xLabelSvg = '';
  perSession.forEach((w, i) => {
    const cx = xCenter(i);
    const barH = Math.max((w.s.pct / 100) * chartH, 2);
    const barY = baseline - barH;
    const color = w.s.pct >= 80 ? '#2ecc71' : w.s.pct >= 60 ? '#f39c12' : '#e74c3c';

    // แท่งงอกจากพื้น 0 → ความสูงจริง (SVG animate รีรันทุกครั้งที่ render แท็บ) + ป้าย % ค่อยปรากฏ
    barsSvg += `
      <rect x="${cx - barW/2}" y="${baseline}" width="${barW}" height="0" rx="3" ry="3" fill="${color}" opacity="0.85">
        <animate attributeName="y" values="${baseline};${barY}" dur="0.8s" begin="0s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.22 1 0.36 1"/>
        <animate attributeName="height" values="0;${barH}" dur="0.8s" begin="0s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.22 1 0.36 1"/>
      </rect>
      <text x="${cx}" y="${barY - 6}" text-anchor="middle" font-size="11" font-weight="800" fill="#333" font-family="LINE Seed Sans TH, sans-serif" opacity="0">${w.s.pct}%<animate attributeName="opacity" values="0;1" begin="0.45s" dur="0.35s" fill="freeze"/></text>`;
    xLabelSvg += `
      <text x="${cx}" y="${PAD.top + chartH + 17}" text-anchor="middle" font-size="12" font-weight="800" fill="#333" font-family="LINE Seed Sans TH, sans-serif">${i + 1}</text>
      <text x="${cx}" y="${PAD.top + chartH + 31}" text-anchor="middle" font-size="9" fill="#888" font-family="LINE Seed Sans TH, sans-serif">${dateLabel(w.d)}</text>`;
  });

  chart.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="display:block;overflow:visible;">
    ${gridSvg}
    ${barsSvg}
    ${xLabelSvg}
  </svg>`;
}

function renderTermReport() {
  const c = appState.classes.find(x => x.id === currentClassId);
  if (!c) return;
  const todayStr = getTodayString();
  const dates = Object.keys(c.attendance || {}).filter(d => d <= todayStr).sort();
  
  // Student attendance grid: ชื่อ + สีแต่ละคาบ
  const heatmap = document.getElementById('web-rep-term-heatmap-grid');
  heatmap.innerHTML = '';

  const STATUS_COLOR = {
    present: 'var(--color-present)',
    late:    'var(--color-late)',
    absent:  'var(--color-absent)',
    leave:   'var(--color-leave)',
  };
  const STATUS_LABEL = { present: 'มา', late: 'สาย', absent: 'ขาด', leave: 'ลา' };
  const dateTitle = d => {
    const o = new Date(d + 'T00:00:00');
    const months = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
    return `${o.getDate()} ${months[o.getMonth()]} ${o.getFullYear() + 543}`;
  };
  const dateParts = d => {
    const o = new Date(d + 'T00:00:00');
    const months = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
    const days = ['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'];
    return { dow: days[o.getDay()], dayMonth: `${o.getDate()} ${months[o.getMonth()]}`, year: o.getFullYear() + 543 };
  };
  const scheduleTitle = d => {
    const dow = new Date(d + 'T00:00:00').getDay();
    const periods = (appState.timetable || [])
      .filter(entry => entry.classId === c.id && Number(entry.dow) === dow)
      .map(entry => Number(entry.period)).filter(Number.isFinite).sort((a, b) => a - b);
    return periods.length ? ` · ตามตารางสอนคาบ ${periods.join(', ')}` : '';
  };

  // วันที่จริงต้องอ่านครบวัน/เดือน/ปี จึงกว้างกว่าจุดสถานะเดิมและเลื่อนแนวนอนได้
  const gridCols = `140px repeat(${dates.length}, 68px) minmax(90px, 1fr)`;

  // ===== เดสก์ท็อป: ตาราง dot รายคาบเต็ม =====
  let desktop = `<div class="term-grid-row term-grid-header" style="--term-cols:${gridCols};"><div class="term-grid-name"></div>`;
  dates.forEach(d => {
    const parts = dateParts(d);
    desktop += `<div class="term-grid-cell term-grid-date">
      <label class="term-date-editor" title="วันที่บันทึก ${dateTitle(d)}${scheduleTitle(d)} · คลิกเพื่อแก้ไข">
        <span class="term-date-dow">${parts.dow}</span>
        <span class="term-date-day">${parts.dayMonth}</span>
        <span class="term-date-year">${parts.year}</span>
        <input type="date" value="${d}" max="${todayStr}" aria-label="แก้ไขวันที่บันทึก ${dateTitle(d)}"
          onchange="changeTermAttendanceDate('${c.id}','${d}',this)">
      </label>
    </div>`;
  });
  desktop += `<div class="term-grid-summary is-header">รวม</div></div>`;

  // ===== มือถือ: การ์ดสรุปต่อคน มา/สาย/ขาด/ลา + % (dot รายคาบไปดูบนคอม) =====
  let mobile = '';

  c.students.forEach(s => {
    let absent=0, late=0, leave=0, present=0;
    let cells = '';
    dates.forEach(d => {
      const st = (c.attendance[d]||{})[s.id] || '';
      if (st==='present') present++;
      else if (st==='late') late++;
      else if (st==='absent') absent++;
      else if (st==='leave') leave++;
      const bg = STATUS_COLOR[st] || '#d1d5db';
      cells += `<div class="term-grid-cell"><button class="term-dot-btn" type="button" title="วันที่บันทึก ${dateTitle(d)}${scheduleTitle(d)}" onclick="openAttendanceDateFromReport(event,'${c.id}','${d}')"><span style="background:${bg};"></span></button></div>`;
    });
    const attended = present + late + leave;
    const pctS = dates.length > 0 ? Math.round(attended / dates.length * 100) : 0;
    const pctColor = pctS >= 80 ? 'var(--color-present)' : pctS >= 60 ? 'var(--color-late-text)' : 'var(--color-absent)';
    const nameLabel = `${s.no ? s.no+'. ' : ''}${s.name}`;

    desktop += `<div class="term-grid-row term-clickable" style="--term-cols:${gridCols};" onclick="openStudentSummaryModal('${s.id}','${c.id}')">
      <div class="term-grid-name">${nameLabel}</div>
      ${cells}
      <div class="term-grid-summary">
        <span style="font-weight:800;font-size:0.82rem;color:${pctColor};white-space:nowrap;">${pctS}%</span>
      </div>
    </div>`;

    const stat = (color, label, n) => `<span class="tm-stat${n>0?' on':''}"><span class="tm-dot" style="background:${color};"></span>${label} <b>${n}</b></span>`;
    mobile += `<div class="term-mcard term-clickable" onclick="openStudentSummaryModal('${s.id}','${c.id}')">
      <div class="term-mcard-top">
        <span class="term-mcard-name">${nameLabel}</span>
        <span class="term-mcard-pct" style="color:${pctColor};">${dates.length>0 ? pctS+'%' : '—'} <i class="hgi-stroke hgi-view tm-chev"></i></span>
      </div>
      <div class="term-mcard-stats">
        ${stat('var(--color-present)','มา',present)}
        ${stat('var(--color-late)','สาย',late)}
        ${stat('var(--color-absent)','ขาด',absent)}
        ${stat('var(--color-leave)','ลา',leave)}
      </div>
    </div>`;
  });

  heatmap.innerHTML = `<div class="term-desktop-view">${desktop}</div><div class="term-mobile-view">${mobile}</div>`;
}

function changeTermAttendanceDate(classId, oldDate, input) {
  const c = appState.classes.find(x => x.id === classId);
  const newDate = String(input?.value || '');
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(newDate)
    && !Number.isNaN(Date.parse(newDate + 'T00:00:00'))
    && newDate <= getTodayString();
  if (!c || !c.attendance?.[oldDate] || !validDate) {
    if (input) input.value = oldDate;
    showToast('วันที่ไม่ถูกต้อง กรุณาเลือกใหม่', 'warning');
    return;
  }
  if (newDate === oldDate) return;
  if (c.attendance[newDate]) {
    input.value = oldDate;
    showToast('วันที่นี้มีข้อมูลการเช็กชื่ออยู่แล้ว จึงยังไม่ได้เปลี่ยน', 'warning');
    return;
  }

  c.attendance[newDate] = c.attendance[oldDate];
  delete c.attendance[oldDate];
  saveState();
  renderTermReport();
  showToast('แก้ไขวันที่บันทึกเรียบร้อย', 'success');
}

function openAttendanceDateFromReport(event, classId, dateKey) {
  if (event) event.stopPropagation();
  openSwipeAttendance(classId, dateKey, {
    returnTo: {
      screen: 'reports',
      classId,
      reportTab: currentWebReportTab || 'term'
    }
  });
}

function renderFrequentAbsentees(c, dates) {
  const container = document.getElementById('web-rep-frequent-absentees');
  if (!container) return;
  if (!dates.length || !c.students?.length) {
    container.innerHTML = '<span class="report-empty-note">ยังไม่มีข้อมูลการขาดเรียน</span>';
    return;
  }

  const rows = c.students.map(student => {
    const absent = dates.reduce((count, date) => count + ((c.attendance?.[date]?.[student.id] === 'absent') ? 1 : 0), 0);
    return { student, absent };
  }).filter(row => row.absent > 0).sort((a, b) => b.absent - a.absent || String(a.student.name || '').localeCompare(String(b.student.name || ''), 'th')).slice(0, 8);

  if (!rows.length) {
    container.innerHTML = '<span class="report-empty-note">ยังไม่มีนักเรียนที่ขาดเรียน</span>';
    return;
  }

  container.innerHTML = rows.map(({ student, absent }) => {
    const label = `${student.no ? `${student.no}. ` : ''}${student.name || 'ไม่ระบุชื่อ'}`;
    const ratio = Math.round(absent / dates.length * 100);
    return `<button type="button" class="report-absent-row" onclick="openStudentSummaryModal('${escapeReportHtml(student.id)}','${escapeReportHtml(c.id)}')">
      <span class="report-absent-rank">${rows.findIndex(row => row.student.id === student.id) + 1}</span>
      <span class="report-absent-name">${escapeReportHtml(label)}</span>
      <span class="report-absent-count"><strong>${absent}</strong> ครั้ง <small>${ratio}% ของคาบ</small></span>
      <i class="hgi-stroke hgi-arrow-right-01 report-absent-arrow"></i>
    </button>`;
  }).join('');
}

function renderOverallReport() {
  const c = appState.classes.find(x => x.id === currentClassId);
  if (!c) return;
  const pct = calculateAttendancePercentage(c);
  const pctEl = document.getElementById('web-rep-overall-pct');
  const circle = document.getElementById('web-rep-overall-circle');

  // ไล่สีตามคะแนน: เขียว(ดี) → ส้ม(ต้องติดตาม) → แดง(วิกฤต)
  const health = pct >= 90
    ? { color: 'var(--color-present)',    icon: 'hgi-checkmark-circle-02', msg: 'เข้าเรียนสม่ำเสมอ', bg: 'var(--color-present-bg)', fg: 'var(--color-present)' }
    : pct >= 75
    ? { color: '#f59e0b',                 icon: 'hgi-alert-circle',        msg: 'ควรติดตามการเข้าเรียน',  bg: 'var(--color-late-bg)',    fg: 'var(--color-late-text)' }
    : { color: 'var(--color-absent)',     icon: 'hgi-alert-02',            msg: 'ต้องติดตามเร่งด่วน',     bg: 'var(--color-absent-bg)',  fg: 'var(--color-absent)' };
  if (circle) circle.style.stroke = health.color;
  if (pctEl) pctEl.style.color = health.color;

  if (circle && pctEl) {
    const targetOffset = 251.2 - (251.2 * pct / 100);
    // Reset to 0 first
    circle.style.transition = 'none';
    circle.style.strokeDashoffset = 251.2;
    pctEl.innerText = '0%';
    // Double rAF ensures browser paints the reset before animating
    requestAnimationFrame(() => requestAnimationFrame(() => {
      circle.style.transition = '';
      circle.style.strokeDashoffset = targetOffset;
      // Count-up number animation
      const duration = 900;
      const startTime = performance.now();
      function tick(now) {
        const t = Math.min((now - startTime) / duration, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        pctEl.innerText = Math.round(eased * pct) + '%';
        if (t < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }));
  }
  
  let totalPresent=0, totalAbsent=0, totalLate=0, totalLeave=0;
  const dates = Object.keys(c.attendance || {}).filter(d => d <= getTodayString()).sort();
  dates.forEach(d => { c.students.forEach(s => { const st=(c.attendance[d]||{})[s.id]; if(st==='present')totalPresent++; if(st==='absent')totalAbsent++; if(st==='late')totalLate++; if(st==='leave')totalLeave++; }); });
  document.getElementById('web-rep-overall-present').innerText = totalPresent;
  document.getElementById('web-rep-overall-absent').innerText = totalAbsent;
  document.getElementById('web-rep-overall-late').innerText = totalLate;
  document.getElementById('web-rep-overall-leave').innerText = totalLeave;

  const badge = document.getElementById('web-rep-overall-health-badge');
  badge.innerHTML = `<i class="hgi-stroke ${health.icon}"></i> ${health.msg}`;
  badge.style.background = health.bg;
  badge.style.color = health.fg;
  renderFrequentAbsentees(c, dates);

}

// ==================== EXCEL EXPORT ====================
function printReport() {
  const titleEl = document.getElementById('web-rep-detail-class-title');
  const subject = titleEl ? titleEl.innerText.trim() : 'รายงานการเข้าเรียน';
  const email = localStorage.getItem('classmanager_email') || '';
  const fallback = email ? `ครู${email.split('@')[0]}` : 'คุณครู';
  const teacher = (appState.teacherName || '').trim() || fallback;
  const activeTab = document.querySelector('#web-screen-reports .report-tab-item.active');
  const tabName = activeTab ? activeTab.innerText.trim() : '';
  const now = new Date();
  const dateStr = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear() + 543}`;
  const hdr = document.getElementById('ck-print-header');
  if (hdr) {
    hdr.innerHTML =
      `<div class="ck-print-brand">ClassKru · รายงานการเข้าเรียน</div>` +
      `<div class="ck-print-title">${subject}</div>` +
      `<div class="ck-print-sub">ครูผู้สอน: ${teacher} &nbsp;·&nbsp; มุมมอง: ${tabName} &nbsp;·&nbsp; พิมพ์เมื่อ ${dateStr}</div>`;
  }
  window.print();
}

function exportAttendanceExcel() {
  if (!currentClassId) return;
  const c = appState.classes.find(x => x.id === currentClassId);
  if (!c) return;

  const dates = Object.keys(c.attendance || {}).sort();
  if (dates.length === 0) {
    showToast('ไม่มีข้อมูลการเช็คชื่อสำหรับส่งออก', 'warning');
    return;
  }

  // Create Headers
  const header = ['เลขที่', 'รหัสประจำตัว', 'ชื่อ-นามสกุล', ...dates.map(d => {
    // Format YYYY-MM-DD to DD/MM/YYYY
    const [y, m, day] = d.split('-');
    return `${day}/${m}/${y}`;
  }), 'มา', 'สาย', 'ขาด', 'ลา'];

  const rows = [];
  rows.push(header);

  // Student Rows
  c.students.forEach((s, idx) => {
    const row = [s.no || (idx + 1), s.studentCode || '', s.name];
    let p = 0, l = 0, a = 0, lv = 0;
    
    dates.forEach(d => {
      const st = (c.attendance[d] || {})[s.id];
      let txt = '';
      if (st === 'present') { txt = 'มา'; p++; }
      else if (st === 'late') { txt = 'สาย'; l++; }
      else if (st === 'absent') { txt = 'ขาด'; a++; }
      else if (st === 'leave') { txt = 'ลา'; lv++; }
      else { txt = '-'; }
      row.push(txt);
    });
    
    row.push(p, l, a, lv);
    rows.push(row);
  });

  // Create Workbook and export
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Attendance");
  XLSX.writeFile(wb, `เช็คชื่อ_${c.subject}_${c.className}.xlsx`);
}

// ==================== EXCEL IMPORT ====================
function downloadStudentsTemplate() {
  try {
    const data = [
      ["เลขที่", "รหัสประจำตัว", "ชื่อ", "นามสกุล", "ชั้นเรียน"],
      [1,  "13001", "เด็กชายอนันต์",    "มีสุข",       "ม.1/1"],
      [2,  "13002", "เด็กหญิงกนกวรรณ", "สว่างจิต",    "ม.1/1"],
      [3,  "13003", "เด็กชายธนภัทร",   "ชูศรี",       "ม.1/1"],
      [4,  "13004", "เด็กหญิงปิยะดา",  "แก้วมณี",     "ม.1/1"],
      [5,  "13005", "เด็กชายวรพล",     "ทองดี",       "ม.1/1"],
      [6,  "13006", "เด็กหญิงณัฐธิดา", "พรหมบุตร",    "ม.1/1"],
      [7,  "13007", "เด็กชายพีรพัฒน์", "รุ่งเรือง",   "ม.1/1"],
      [8,  "13008", "เด็กหญิงสุภาพร",  "ดวงดี",       "ม.1/1"],
      [9,  "13009", "เด็กชายกิตติพงษ์","ศรีวิชัย",    "ม.1/1"],
      [10, "13010", "เด็กหญิงอัจฉรา",  "บุญรักษา",    "ม.1/1"],
    ];
    const ws = XLSX.utils.aoa_to_sheet(data);
    // Column widths
    ws['!cols'] = [{ wch: 8 }, { wch: 14 }, { wch: 22 }, { wch: 18 }, { wch: 10 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "รายชื่อนักเรียน");
    XLSX.writeFile(wb, "ClassKru_รายชื่อนักเรียน_template.xlsx");
  } catch (err) {
    showToast("เกิดข้อผิดพลาด: " + err.message, "error");
  }
}

function downloadTimetableTemplate() {
  try {
    const data = [
      ["วัน", "คาบ", "ห้องเรียน", "วิชา"],
      ["จันทร์", 1, "ม.1/1", "คณิตศาสตร์"],
      ["จันทร์", 2, "ม.1/1", "วิทยาศาสตร์"],
      ["อังคาร", 1, "ม.1/2", "ภาษาอังกฤษ"],
      ["อังคาร", 2, "ม.1/2", "ภาษาไทย"]
    ];
    const ws = XLSX.utils.aoa_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ตารางสอน");
    XLSX.writeFile(wb, "classkru_timetable_template.xlsx");
  } catch (err) {
    showToast("เกิดข้อผิดพลาด: " + err.message, "error");
  }
}

function switchExcelImportTab(tab) {
  currentExcelImportTab = tab;
  document.getElementById('btn-excel-tab-students').classList.toggle('active', tab === 'students');
  document.getElementById('btn-excel-tab-timetable').classList.toggle('active', tab === 'timetable');
  document.getElementById('excel-panel-students').style.display = tab === 'students' ? 'block' : 'none';
  document.getElementById('excel-panel-timetable').style.display = tab === 'timetable' ? 'block' : 'none';
}

let directImportTargetClassId = null;
let directExcelTourSuspended = false;
let directStudentImportDraft = null;

function triggerDirectClassExcelImport(classId) {
  return openSmartRosterImport(classId);
}

function closeDirectExcelModal() {
  invalidateSmartRosterImport();
  document.getElementById('modal-direct-excel').classList.remove('show');
  clearDirectStudentImportDraft();
  if (directExcelTourSuspended && typeof Tour !== 'undefined' && Tour && typeof Tour.resume === 'function') {
    directExcelTourSuspended = false;
    setTimeout(() => {
      Tour.resume();
      if (Tour.active && Tour.opts.guideKey === 'add-student') {
        while (Tour.active && Tour.i < 3) Tour.next();
      }
    }, 60);
  }
}

function handleDragOver(event) {
  event.preventDefault();
  event.currentTarget.classList.add('dragover');
}

function handleDragLeave(event) {
  event.preventDefault();
  event.currentTarget.classList.remove('dragover');
}

function handleExcelDrop(event, inputId) {
  event.preventDefault();
  event.currentTarget.classList.remove('dragover');
  const files = event.dataTransfer.files;
  if (files && files.length > 0) {
    const input = document.getElementById(inputId);
    input.files = files;
    // Trigger the change event manually
    const changeEvent = new Event('change', { bubbles: true });
    input.dispatchEvent(changeEvent);
  }
}

function handleDirectClassExcelUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const wb = XLSX.read(e.target.result, { type: 'array' });
      const sheets = wb.SheetNames.map(name => {
        const grid = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: false });
        return { ...ClassKruStudentImport.detectTable(grid), sheetName: name };
      }).filter(sheet => sheet.rows.length);
      if (!sheets.length) { showToast('ไม่พบแถวข้อมูลนักเรียนในไฟล์นี้', 'warning'); return; }
      directStudentImportDraft = {
        ...ClassKruStudentImport.selectBestSheet(sheets),
        fileName: file.name,
        sheetOptions: sheets
      };
      renderDirectStudentImportReview(file.name);
    } catch (err) {
      showToast('อ่านไฟล์ไม่ได้: ' + err.message, 'error');
    } finally {
      event.target.value = ''; // Reset input
    }
  };
  reader.readAsArrayBuffer(file);
}

function directStudentImportOptions(selected) {
  return '<option value="">— ไม่ใช้ —</option>' + directStudentImportDraft.headers.map((header, index) =>
    `<option value="${index}" ${selected !== undefined && selected !== null && selected !== '' && Number(selected) === index ? 'selected' : ''}>${escapeReportHtml(header)}</option>`
  ).join('');
}

function directStudentImportColumn(field, label, selected, required = false) {
  const options = directStudentImportOptions(selected);
  return `<label style="display:grid;gap:5px;font-size:0.78rem;font-weight:700;color:var(--text-main);">${label}${required ? ' <span style="color:var(--text-muted)">*</span>' : ''}<select data-student-import-field="${field}" class="form-control" style="appearance:auto;min-width:0;">${options}</select></label>`;
}

function switchDirectStudentImportSheet(index) {
  const draft = directStudentImportDraft;
  const selected = draft?.sheetOptions?.[Number(index)];
  if (!selected) return;
  directStudentImportDraft = { ...selected, fileName: draft.fileName, sheetOptions: draft.sheetOptions };
  renderDirectStudentImportReview(directStudentImportDraft.fileName);
}

function directStudentImportRecords() {
  return ClassKruStudentImport.recordsFromTable(directStudentImportDraft);
}

function renderDirectStudentImportReview(fileName) {
  const modal = document.querySelector('#modal-direct-excel .bottom-sheet');
  if (!modal || !directStudentImportDraft) return;
  let panel = document.getElementById('direct-student-import-review');
  if (!panel) {
    panel = document.createElement('section');
    panel.id = 'direct-student-import-review';
    panel.style.cssText = 'display:none;margin-top:16px;padding:14px;border:1px solid var(--border-color);border-radius:14px;background:var(--bg-card);';
    document.getElementById('direct-excel-dropzone')?.after(panel);
  }
  const draft = directStudentImportDraft;
  const mapping = draft.mapping;
  const namesFound = mapping.fullName !== undefined || mapping.firstName !== undefined;
  const headerDescription = draft.headerRow < 0
    ? 'ไม่พบหัวตาราง จึงเดาคอลัมน์จากข้อมูล'
    : `พบหัวตารางแถว ${draft.headerRow + 1}${draft.headerEndRow > draft.headerRow ? `–${draft.headerEndRow + 1}` : ''}`;
  panel.style.display = 'block';
  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:8px;">
      <div><strong style="font-size:1rem;">ตรวจรายชื่อก่อนนำเข้า</strong><div style="font-size:0.76rem;color:var(--text-muted);margin-top:3px;">${escapeReportHtml(fileName)} · ${draft.rows.length} แถวข้อมูล · ${headerDescription}</div></div>
      <button class="btn btn-text" type="button" onclick="clearDirectStudentImportDraft()" aria-label="ปิดตัวอย่าง">ปิด</button>
    </div>
    ${draft.sheetOptions?.length > 1 ? `<label style="display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:8px;margin-bottom:12px;font-size:0.78rem;font-weight:700;">ชีตในไฟล์<select class="form-control" onchange="switchDirectStudentImportSheet(this.value)">${draft.sheetOptions.map((sheet, index) => `<option value="${index}" ${sheet.sheetName === draft.sheetName ? 'selected' : ''}>${escapeReportHtml(sheet.sheetName)} · ${sheet.rows.length} แถว</option>`).join('')}</select></label>` : ''}
    <p style="font-size:0.78rem;color:var(--text-muted);margin:0 0 12px;">เลือกคอลัมน์ชื่อได้ทั้งแบบชื่อ-นามสกุลช่องเดียว หรือแยกชื่อกับนามสกุล ระบบจะรวมชื่อให้ก่อนบันทึก</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin-bottom:12px;">
      ${directStudentImportColumn('fullName', 'ชื่อ-นามสกุลช่องเดียว', mapping.fullName)}
      ${directStudentImportColumn('firstName', 'ชื่อ', mapping.firstName, !namesFound)}
      ${directStudentImportColumn('lastName', 'นามสกุล', mapping.lastName)}
      ${directStudentImportColumn('title', 'คำนำหน้า', mapping.title)}
      ${directStudentImportColumn('no', 'เลขที่', mapping.no)}
      ${directStudentImportColumn('code', 'รหัสนักเรียน', mapping.code)}
    </div>
    <div id="direct-student-import-summary" style="font-size:0.8rem;margin:8px 0;color:var(--text-main);"></div>
    <div style="max-height:230px;overflow:auto;border:1px solid var(--border-color);border-radius:10px;">
      <table style="width:100%;border-collapse:collapse;font-size:0.78rem;"><thead><tr style="position:sticky;top:0;background:var(--bg-light);"><th style="padding:8px;text-align:left;">เลขที่</th><th style="padding:8px;text-align:left;">ชื่อที่จะนำเข้า</th><th style="padding:8px;text-align:left;">รหัส</th><th style="padding:8px;text-align:left;">สถานะ</th></tr></thead><tbody id="direct-student-import-preview"></tbody></table>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
      <button type="button" class="btn" onclick="clearDirectStudentImportDraft()">ยกเลิก</button>
      <button type="button" class="btn btn-primary" id="direct-student-import-confirm" onclick="confirmDirectStudentImport()">นำเข้ารายชื่อ</button>
    </div>`;
  panel.querySelectorAll('[data-student-import-field]').forEach(select => {
    select.addEventListener('change', () => {
      const field = select.dataset.studentImportField;
      const value = select.value === '' ? undefined : Number(select.value);
      if (field === 'fullName' && value !== undefined) {
        draft.mapping.fullName = value;
        draft.mapping.firstName = undefined;
        draft.mapping.lastName = undefined;
        panel.querySelector('[data-student-import-field="firstName"]').value = '';
        panel.querySelector('[data-student-import-field="lastName"]').value = '';
      } else {
        draft.mapping[field] = value;
        if ((field === 'firstName' || field === 'lastName') && value !== undefined) {
          draft.mapping.fullName = undefined;
          panel.querySelector('[data-student-import-field="fullName"]').value = '';
        }
      }
      updateDirectStudentImportPreview();
    });
  });
  updateDirectStudentImportPreview();
}

function updateDirectStudentImportPreview() {
  const draft = directStudentImportDraft;
  const tbody = document.getElementById('direct-student-import-preview');
  const summary = document.getElementById('direct-student-import-summary');
  const confirm = document.getElementById('direct-student-import-confirm');
  if (!draft || !tbody || !summary || !confirm) return;
  const targetClass = appState.classes.find(c => c.id === directImportTargetClassId);
  const records = directStudentImportRecords();
  const allNos = new Set((targetClass?.students || []).map(student => Number(student.no)).filter(Number.isFinite));
  let nextGeneratedNo = Math.max(0, ...allNos);
  let totalReady = 0, totalDuplicate = 0;
  const resolved = records.map(record => {
    let no = record.no;
    if (!no) {
      do { nextGeneratedNo++; } while (allNos.has(nextGeneratedNo));
      no = nextGeneratedNo;
    }
    const isDuplicate = allNos.has(no);
    if (isDuplicate) totalDuplicate++;
    else { totalReady++; allNos.add(no); }
    return { record, no, isDuplicate };
  });
  const preview = resolved.slice(0, 12).map(({ record, no, isDuplicate }) =>
    `<tr><td style="padding:7px;border-top:1px solid var(--border-color);">${no}</td><td style="padding:7px;border-top:1px solid var(--border-color);">${escapeReportHtml(record.name)}</td><td style="padding:7px;border-top:1px solid var(--border-color);">${escapeReportHtml(record.studentCode || '—')}</td><td style="padding:7px;border-top:1px solid var(--border-color);color:${isDuplicate ? 'var(--text-muted)' : 'var(--primary)'};">${isDuplicate ? 'เลขที่ซ้ำ · ข้าม' : 'พร้อม'}</td></tr>`
  ).join('');
  const missingNameCount = draft.rows.length - records.length;
  summary.textContent = `พร้อมนำเข้า ${totalReady} คน · ข้ามเลขที่ซ้ำ ${totalDuplicate} คน${missingNameCount ? ` · ไม่มีชื่อ ${missingNameCount} แถว` : ''}${records.length > 12 ? ` · แสดงตัวอย่าง 12 จาก ${records.length} คน` : ''}`;
  tbody.innerHTML = preview || '<tr><td colspan="4" style="padding:12px;text-align:center;color:var(--text-muted);">ยังไม่พบชื่อ ลองเปลี่ยนคอลัมน์ชื่อด้านบน</td></tr>';
  confirm.disabled = totalReady === 0;
  confirm.style.opacity = totalReady === 0 ? '.55' : '1';
}

function clearDirectStudentImportDraft() {
  directStudentImportDraft = null;
  const panel = document.getElementById('direct-student-import-review');
  if (panel) { panel.style.display = 'none'; panel.innerHTML = ''; }
}

function confirmDirectStudentImport() {
  const targetClass = appState.classes.find(c => c.id === directImportTargetClassId);
  if (!targetClass || !directStudentImportDraft) return;
  const records = directStudentImportRecords();
  const usedNos = new Set((targetClass.students || []).map(student => Number(student.no)).filter(Number.isFinite));
  let nextNo = Math.max(0, ...usedNos);
  let imported = 0, skipped = 0;
  records.forEach(record => {
    let no = record.no;
    if (!no) {
      do { nextNo++; } while (usedNos.has(nextNo));
      no = nextNo;
    }
    if (usedNos.has(no)) { skipped++; return; }
    usedNos.add(no);
    targetClass.students.push({ id: 's_' + Date.now() + Math.random().toString(36).slice(2, 7), name: record.name, no, studentCode: record.studentCode, score: 0, comment: '' });
    imported++;
  });
  if (!imported) { showToast('ไม่มีรายชื่อที่นำเข้าได้ กรุณาตรวจการจับคู่คอลัมน์', 'warning'); return; }
  saveState();
  renderWebClassrooms();
  refreshSwipeIfOpen();
  clearDirectStudentImportDraft();
  closeDirectExcelModal();
  showToast(`นำเข้าสำเร็จ ${imported} คน${skipped ? ` · ข้ามเลขที่ซ้ำ ${skipped} คน` : ''}`, 'success');
}

function handleExcelStudentsUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const wb = XLSX.read(e.target.result, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(ws, { header: 1 });
      if (json.length < 2) { showToast('ไฟล์ไม่มีข้อมูล', 'warning'); return; }
      parsedExcelHeaders = json[0].map(h => String(h || '').trim());
      parsedExcelRows = json.slice(1).filter(r => r.some(c => c));
      parsedExcelType = 'students';
      showStudentMappingUI();
    } catch (err) { showToast('อ่านไฟล์ไม่ได้: ' + err.message, 'error'); }
  };
  reader.readAsArrayBuffer(file);
}

function showStudentMappingUI() {
  document.getElementById('excel-students-mapping-area').style.display = 'block';
  const opts = '<option value="">-- เลือก --</option>' + parsedExcelHeaders.map((h,i) => `<option value="${i}">${escapeReportHtml(h)}</option>`).join('');
  ['map-student-no','map-student-code','map-student-name','map-student-lastname','map-student-class'].forEach(id => { document.getElementById(id).innerHTML = opts; });
  autoGuessMapping('students');
  
  // Target class dropdown
  const target = document.getElementById('map-student-target-class');
  target.innerHTML = '<option value="">-- สร้างอัตโนมัติ --</option>';
  appState.classes.forEach(c => { target.innerHTML += `<option value="${escapeReportHtml(c.id)}">${escapeReportHtml(c.subject)} (${escapeReportHtml(c.className)})</option>`; });

  // Preview
  const preview = document.getElementById('excel-students-preview-table');
  let html = '<thead><tr>' + parsedExcelHeaders.map(h => `<th>${escapeReportHtml(h)}</th>`).join('') + '</tr></thead><tbody>';
  parsedExcelRows.slice(0, 5).forEach(r => { html += '<tr>' + parsedExcelHeaders.map((_,i) => `<td>${escapeReportHtml(r[i])}</td>`).join('') + '</tr>'; });
  html += '</tbody>';
  preview.innerHTML = html;
}

function autoGuessMapping(type) {
  if (type === 'students') {
    parsedExcelHeaders.forEach((h, i) => {
      const low = h.toLowerCase();
      if (low.includes('เลขที่') || low.includes('ลำดับ') || low.includes('no')) document.getElementById('map-student-no').value = i;
      if (low.includes('รหัส') || low.includes('code') || low.includes('sid') || low === 'id') document.getElementById('map-student-code').value = i;
      if (low === 'ชื่อ' || low.includes('name') || low.includes('ชื่อ-สกุล') || low.includes('ชื่อ-นามสกุล')) document.getElementById('map-student-name').value = i;
      if (low.includes('นามสกุล') || low.includes('last') || low.includes('surname')) document.getElementById('map-student-lastname').value = i;
      if (low.includes('ชั้น') || low.includes('ห้อง') || low.includes('class')) document.getElementById('map-student-class').value = i;
    });
  }
}

function confirmStudentsExcelImport() {
  const nameIdx = parseInt(document.getElementById('map-student-name').value);
  const lastnameIdx = parseInt(document.getElementById('map-student-lastname').value);
  if (isNaN(nameIdx)) { showToast('กรุณาเลือกคอลัมน์ชื่อ', 'warning'); return; }
  const noIdx = parseInt(document.getElementById('map-student-no').value);
  const codeIdx = parseInt(document.getElementById('map-student-code').value);
  const classIdx = parseInt(document.getElementById('map-student-class').value);
  const targetClassId = document.getElementById('map-student-target-class').value;

  let imported = 0;
  parsedExcelRows.forEach((row, ri) => {
    let name = String(row[nameIdx] || '').trim();
    if (!name) return;
    
    // Add last name if mapped
    if (!isNaN(lastnameIdx)) {
      const lname = String(row[lastnameIdx] || '').trim();
      if (lname) name += ' ' + lname;
    }
    
    let targetClass;
    if (targetClassId) {
      targetClass = appState.classes.find(c => c.id === targetClassId);
    } else {
      const className = !isNaN(classIdx) ? String(row[classIdx] || '').trim() : 'ห้องเรียนใหม่';
      targetClass = appState.classes.find(c => c.className === className);
      if (!targetClass) {
        targetClass = { id: 'c_' + Date.now() + '_' + ri, subject: 'วิชาใหม่', className, students: [], attendance: {}, notes: {} };
        appState.classes.push(targetClass);
      }
    }
    if (!targetClass) return;

    const no = !isNaN(noIdx) ? parseInt(row[noIdx]) || (targetClass.students.length + 1) : targetClass.students.length + 1;
    const studentCode = !isNaN(codeIdx) ? String(row[codeIdx] || '').trim() : '';
    targetClass.students.push({ id: `s_${Date.now()}_${ri}`, name, no, studentCode, score: 0, comment: '' });
    imported++;
  });

  saveState();
  showToast(`นำเข้าสำเร็จ ${imported} คน! 🎉`, 'success');
  document.getElementById('excel-students-mapping-area').style.display = 'none';
  if (directImportTargetClassId) {
    closeDirectExcelModal();
    directImportTargetClassId = null;
  }
  navigateToWebScreen(appState.activeWebScreen);
}

function handleExcelTimetableUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const wb = XLSX.read(e.target.result, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(ws, { header: 1 });
      if (json.length < 2) { showToast('ไฟล์ไม่มีข้อมูล', 'warning'); return; }
      parsedExcelHeaders = json[0].map(h => String(h || '').trim());
      parsedExcelRows = json.slice(1).filter(r => r.some(c => c));
      showTimetableMappingUI();
    } catch (err) { showToast('อ่านไฟล์ไม่ได้: ' + err.message, 'error'); }
  };
  reader.readAsArrayBuffer(file);
}

function showTimetableMappingUI() {
  document.getElementById('excel-timetable-mapping-area').style.display = 'block';
  const opts = '<option value="">-- เลือก --</option>' + parsedExcelHeaders.map((h,i) => `<option value="${i}">${escapeReportHtml(h)}</option>`).join('');
  ['map-table-day','map-table-period','map-table-class','map-table-subject'].forEach(id => { document.getElementById(id).innerHTML = opts; });
  
  const preview = document.getElementById('excel-timetable-preview-table');
  let html = '<thead><tr>' + parsedExcelHeaders.map(h => `<th>${escapeReportHtml(h)}</th>`).join('') + '</tr></thead><tbody>';
  parsedExcelRows.slice(0, 5).forEach(r => { html += '<tr>' + parsedExcelHeaders.map((_,i) => `<td>${escapeReportHtml(r[i])}</td>`).join('') + '</tr>'; });
  html += '</tbody>';
  preview.innerHTML = html;
}

function confirmTimetableExcelImport() {
  const dayIdx = parseInt(document.getElementById('map-table-day').value);
  const periodIdx = parseInt(document.getElementById('map-table-period').value);
  const classIdx = parseInt(document.getElementById('map-table-class').value);
  const subjectIdx = parseInt(document.getElementById('map-table-subject').value);
  if (isNaN(dayIdx) || isNaN(periodIdx)) { showToast('กรุณาเลือกคอลัมน์วันและคาบ', 'warning'); return; }

  let imported = 0;
  parsedExcelRows.forEach(row => {
    const dayStr = String(row[dayIdx] || '').trim();
    const period = parseInt(row[periodIdx]);
    if (!dayStr || !period) return;
    const dowMap = {'จันทร์':1,'อังคาร':2,'พุธ':3,'พฤหัสบดี':4,'ศุกร์':5,'เสาร์':6,'อาทิตย์':0};
    const dow = dowMap[dayStr] !== undefined ? dowMap[dayStr] : parseInt(dayStr);
    if (isNaN(dow)) return;

    const className = !isNaN(classIdx) ? String(row[classIdx]||'').trim() : '';
    const subject = !isNaN(subjectIdx) ? String(row[subjectIdx]||'').trim() : '';
    const matchClass = appState.classes.find(c => c.className === className);

    appState.timetable.push({
      dow, period,
      classId: matchClass ? matchClass.id : '',
      subject: subject || (matchClass ? matchClass.subject : 'ไม่ระบุ'),
      className: className || (matchClass ? matchClass.className : ''),
      week: 'A'
    });
    imported++;
  });

  saveState();
  showToast(`นำเข้าตารางเรียน ${imported} คาบ! 🎉`, 'success');
  document.getElementById('excel-timetable-mapping-area').style.display = 'none';
  closeTimetableImport();
  renderWebTimetable();
  renderWebDashboard();
}

// ==========================================
// ====  SWIPE ATTENDANCE (NEW FEATURE)  ====
// ==========================================

// ========== SWIPE CALENDAR PICKER ==========

// Smart roster import stays in the existing direct import modal.
let smartRosterSession = 0;
let smartRoster = null;
const smartFields = { no:'เลขที่', code:'รหัสนักเรียน', title:'คำนำหน้า', fullName:'ชื่อ-นามสกุลรวม', firstName:'ชื่อ', lastName:'นามสกุล' };
const smartDigits = s => String(s ?? '').replace(/[๐-๙]/g, c => String(c.charCodeAt(0)-3664));
const smartEl = id => document.getElementById(id);
function invalidateSmartRosterImport() { smartRosterSession++; smartRoster = null; }
function openSmartRosterImport(id) {
  const room = appState.classes.find(c => c.id === id);
  if (!room) return showToast('ไม่พบห้องเรียน', 'warning');
  directImportTargetClassId = id;
  directExcelTourSuspended = typeof Tour !== 'undefined' && Tour && typeof Tour.suspend === 'function' ? Tour.suspend() : false;
  const modal = smartEl('modal-direct-excel');
  const sheet = modal.querySelector('.bottom-sheet');
  sheet.classList.add('smart-roster');
  if (smartRoster && smartRoster.id === id) {
    modal.classList.add('show');
    return;
  }
  invalidateSmartRosterImport();
  smartRoster = { id, stage:0, tab:'file', rows:[], sheets:[], token:smartRosterSession };
  smartRender();
  modal.classList.add('show');
}
function smartRender() {
  const state = smartRoster;
  if (!state) return;
  const room = appState.classes.find(c => c.id === state.id);
  const sheet = smartEl('modal-direct-excel').querySelector('.bottom-sheet');
  const esc = escapeReportHtml;
  sheet.classList.toggle('smart-review', state.stage === 1);
  sheet.innerHTML = `<div class="smart-head"><div><small>ClassKru · Smart Import</small><h3>${state.stage ? 'ตรวจสอบรายชื่อ' : 'นำเข้ารายชื่อ'}</h3></div><button class="btn btn-text" aria-label="ปิด" onclick="closeDirectExcelModal()">✕</button></div>
    <div class="smart-destination">ห้องเรียนปลายทาง <strong>${esc(room ? room.subject+' · '+room.className+' · '+(room.academicYear||'') : 'ไม่พบห้อง')}</strong></div><div id="smart-body"></div>`;
  const body = smartEl('smart-body');
  if (!state.stage) {
    body.innerHTML = `<p>เลือกไฟล์หรือวางรายชื่อเพื่อตรวจสอบก่อนบันทึก</p>
      <div class="smart-tabs"><button class="btn" id="smart-file-tab">ไฟล์ Excel / CSV</button><button class="btn" id="smart-paste-tab">คัดลอกแล้ววาง</button></div>
      <div id="smart-file-panel"><div class="smart-drop" id="smart-drop"><strong>ลากไฟล์รายชื่อมาวางที่นี่</strong><small> .xlsx / .csv · ไม่เกิน 5 MB</small><button class="btn btn-primary" id="smart-pick">เลือกไฟล์รายชื่อ</button><input hidden id="smart-file" type="file" accept=".xlsx,.csv"></div>
      <button class="btn" onclick="downloadStudentsTemplate()">ดาวน์โหลดเทมเพลต</button></div>
      <div id="smart-paste-panel"><textarea id="smart-text" class="form-control" placeholder="วางรายชื่อหรือตารางจาก Excel"></textarea><button class="btn btn-primary" id="smart-parse">ตรวจรายชื่อ</button></div><p id="smart-error" role="status"></p>`;
    const tab = t => { state.tab=t; smartEl('smart-file-panel').hidden=t!=='file'; smartEl('smart-paste-panel').hidden=t!=='paste'; smartEl('smart-file-tab').setAttribute('aria-pressed',t==='file'); smartEl('smart-paste-tab').setAttribute('aria-pressed',t==='paste'); };
    smartEl('smart-file-tab').onclick=()=>tab('file'); smartEl('smart-paste-tab').onclick=()=>tab('paste');
    smartEl('smart-pick').onclick=()=>smartEl('smart-file').click();
    smartEl('smart-file').onchange=e=>{if(e.target.files[0]) smartLoad(e.target.files[0]); e.target.value='';};
    const drop=smartEl('smart-drop');
    drop.ondragover=e=>{e.preventDefault();drop.classList.add('dragover');};
    drop.ondragleave=()=>drop.classList.remove('dragover');
    drop.ondrop=e=>{e.preventDefault();drop.classList.remove('dragover');if(e.dataTransfer.files.length===1) smartLoad(e.dataTransfer.files[0]);};
    smartEl('smart-parse').onclick=()=>{smartRosterSession++;try { smartBegin([{name:'ข้อความ',grid:smartParse(smartEl('smart-text').value)}]); } catch(e){smartError(e.message);} };
    tab(state.tab);
  } else smartReviewRender(body, state);
}
function smartError(message) { const el=smartEl('smart-error'); if(el) el.textContent=message; else showToast(message,'warning'); }
function smartParse(raw) {
  const s=String(raw).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
  if(!s.trim() || s.length>1000000) throw Error('กรุณาวางข้อมูลไม่เกิน 1 MB');
  const sep=s.includes('\t')?'\t':s.includes(',')?',':s.includes(';')?';':null;
  if(!sep) return s.split('\n').map(l=>{const m=l.trim().match(/^([\d๐-๙]+)[.)]\s*(.+)$/);return m?m.slice(1):[l.trim()];});
  const grid=[[]];let quote=false,cell='';
  for(let i=0;i<=s.length;i++){const c=s[i];if(c==='"'){if(quote&&s[i+1]==='"'){cell+='"';i++;}else quote=!quote;}
    else if(i===s.length||(!quote&&(c===sep||c==='\n'))){grid.at(-1).push(cell);cell='';if(c==='\n')grid.push([]);}
    else cell+=c;}
  if(quote) throw Error('เครื่องหมายคำพูดไม่ครบ');
  return grid;
}
async function smartLoad(file) {
  const state=smartRoster, token=++smartRosterSession;
  if(!state) return;
  try {
    if(!/\.(xlsx|csv)$/i.test(file.name)||file.size>5242880) throw Error('เลือก .xlsx หรือ .csv ไม่เกิน 5 MB');
    smartError('กำลังอ่านไฟล์…');
    const buf=await file.arrayBuffer();
    if(token!==smartRosterSession||smartRoster!==state) return;
    let sheets;
    if(/\.csv$/i.test(file.name)) {
      let raw;try{raw=new TextDecoder('utf-8',{fatal:true}).decode(buf);}catch{raw=new TextDecoder('windows-874').decode(buf);}
      sheets=[{name:file.name,grid:smartParse(raw)}];
    } else {
      if(typeof XLSX==='undefined') throw Error('เครื่องมือ Excel ยังไม่พร้อม');
      const wb=XLSX.read(buf,{type:'array',cellFormula:false});
      sheets=wb.SheetNames.map(name=>({name,grid:XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,raw:false,defval:''})}));
    }
    smartBegin(sheets);
  } catch(e){if(token===smartRosterSession) smartError(e.message);}
}
function smartBegin(sheets) {
  if(!smartRoster) return;
  sheets=sheets.filter(s=>s.grid.some(r=>r.some(v=>String(v).trim())));
  if(!sheets.length || sheets.some(s=>s.grid.length>3000||s.grid.some(r=>r.length>256))) throw Error('ไม่พบข้อมูลหรือตารางใหญ่เกินไป');
  if (typeof Tour !== 'undefined' && Tour.active && Tour.opts.guideKey === 'add-student' && !Tour.suspended) {
    directExcelTourSuspended = Tour.suspend();
  }
  smartRoster.sheets=sheets;smartRoster.stage=1;
  const best=ClassKruStudentImport.selectBestSheet(sheets.map(s=>({...s,...ClassKruStudentImport.detectTable(s.grid)})));
  smartRoster.index=Math.max(0,sheets.findIndex(s=>s.name===best?.name));
  smartChoose();
}
function smartChoose() {
  const s=smartRoster, grid=s.sheets[s.index].grid;
  s.pendingName=false;
  const t=ClassKruStudentImport.detectTable(grid);
  s.headers=t.headerRow>=0?t.headers:null;
  s.map={...t.mapping};
  if(t.headerRow>=0) {
    const header=grid[t.headerRow]||[];
    const nickname=v=>/ชื่อเล่น|nickname|nick name/i.test(String(v));
    if(nickname(header[s.map.firstName])) delete s.map.firstName;
    if(nickname(header[s.map.fullName])) delete s.map.fullName;
    if(s.map.fullName==null && s.map.firstName==null) s.pendingName=true;
  }
  s.start=t.headerEndRow>=0?t.headerEndRow+2:1;
  s.pending=!!s.pendingName || t.headerRow<0 || grid[ t.headerRow ]?.filter(v=>/ชื่อ|name/i.test(String(v))).length>1 && s.map.fullName!=null && s.map.firstName!=null;
  s.rows=[];smartRender();
}
function smartReviewRender(body,s) {
  const esc=escapeReportHtml, grid=s.sheets[s.index].grid, width=Math.max(...grid.map(r=>r.length));
  body.innerHTML=`<div class="smart-review-tools"><label>ชีต <select id="smart-sheet" class="form-control">${s.sheets.map((v,i)=>`<option value="${i}" ${i===s.index?'selected':''}>${esc(v.name)}</option>`).join('')}</select></label>
    ${s.pending?'<p role="status" class="smart-map-warning">กรุณายืนยันคอลัมน์ชื่อและแถวเริ่มต้นก่อนตรวจรายชื่อ</p>':''}
    <details ${s.pending?'open':''}><summary>จับคู่คอลัมน์และแถวเริ่มต้น</summary><div class="smart-map">
    <label>เริ่มแถว <input id="smart-start" type="number" min="1" value="${s.start}"></label>
    ${Object.entries(smartFields).map(([k,v])=>`<label>${v}<select data-smart-field="${k}" class="form-control"><option value="">ไม่ใช้</option>${Array.from({length:width},(_,i)=>`<option value="${i}" ${s.map[k]===i?'selected':''}>${i+1} · ${esc(String(s.headers?.[i] || 'คอลัมน์ '+(i+1)))}</option>`).join('')}</select></label>`).join('')}</div><button class="btn" id="smart-apply">ใช้การจับคู่</button></details></div>
    <div class="smart-summary"><strong id="smart-count"></strong><button class="btn" id="smart-filter">ดูรายการมีปัญหา</button></div><div id="smart-rows"></div>
    <div class="smart-actions"><button class="btn" id="smart-back">เปลี่ยนข้อมูล</button><button class="btn btn-primary" id="smart-confirm">ยืนยันนำเข้า</button></div>`;
  smartEl('smart-sheet').onchange=e=>{s.index=+e.target.value;smartChoose();};
  smartEl('smart-back').onclick=()=>{
    smartRosterSession++;s.stage=0;smartRender();
    if (directExcelTourSuspended && typeof Tour !== 'undefined' && Tour.opts.guideKey === 'add-student') {
      directExcelTourSuspended=false;
      studentGuideView(Tour.i === 2 ? 'paste' : 'file'); Tour.resume();
    }
  };
  smartEl('smart-apply').onclick=()=>{const map={};body.querySelectorAll('[data-smart-field]').forEach(el=>{if(el.value!=='')map[el.dataset.smartField]=+el.value;});
    const start=+smartEl('smart-start').value;
    if(!Number.isInteger(start)||start<1||start>grid.length||map.fullName==null&&map.firstName==null||new Set(Object.values(map)).size!==Object.values(map).length) return showToast('ตรวจการจับคู่คอลัมน์และแถวเริ่มต้น','warning');
    s.map=map;s.start=start;s.pending=false;smartPopulate();smartRender();};
  body.querySelector('details').oninput=()=>{s.pending=true;smartEl('smart-confirm').disabled=true;};
  smartEl('smart-filter').onclick=()=>{s.filter=!s.filter;smartPaintRows();};
  smartEl('smart-confirm').onclick=smartConfirm;
  if(!s.rows.length&&!s.pending) smartPopulate();
  smartPaintRows();
}
function smartPopulate() {
  const s=smartRoster,m=s.map;
  s.rows=s.sheets[s.index].grid.slice(s.start-1).filter(r=>r.some(v=>String(v).trim())).map(r=>{
    const get=k=>m[k]==null?'':String(r[m[k]]??'').trim();
    return {name:[get('title'),get('fullName')||get('firstName'),get('fullName')?'':get('lastName')].filter(Boolean).join(' '),code:get('code'),no:smartDigits(get('no')),skip:false};
  });
  const used=new Set(s.rows.map(r=>smartDigits(r.no)));let n=1;
  for(const r of s.rows) if(!r.no){while(used.has(String(n)))n++;r.no=String(n++);used.add(r.no);}
}
function smartValidate() {
  const s=smartRoster, room=appState.classes.find(c=>c.id===s.id);
  const nos=new Set((room?.students||[]).map(r=>Number(r.no))), codes=new Set((room?.students||[]).map(r=>String(r.studentCode||'').trim().toLowerCase()).filter(Boolean));
  const names=new Set((room?.students||[]).map(r=>String(r.name||'').trim().replace(/\s+/g,' ')));
  for(const r of s.rows){r.error='';if(r.skip)continue;
    const no=+smartDigits(r.no),code=r.code.trim().toLowerCase(),name=r.name.trim().replace(/\s+/g,' ');
    if(!/\p{L}/u.test(name)||/^(รวม|หมายเหตุ|ชื่อ.?นามสกุล|total)/i.test(name)||/^(ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง|นาย|นาง|นางสาว)$/.test(name)||/^[=+@-]/.test(name)) r.error='ตรวจชื่อ';
    else if(!/^\d+$/.test(smartDigits(r.no))||!Number.isSafeInteger(no)||no<1||no>9999) r.error='ตรวจเลขที่';
    else if(/^[=+@-]|^\d{13}$/.test(code)) r.error='ตรวจรหัส';
    else if(nos.has(no)||code&&codes.has(code)||!code&&names.has(name))r.error='ข้อมูลซ้ำ';
    else {nos.add(no);if(code)codes.add(code);names.add(name);}
  }
  return room;
}
function smartPaintRows() {
  const s=smartRoster, host=smartEl('smart-rows'),esc=escapeReportHtml;
  if(!host)return;
  smartValidate();
  host.innerHTML=s.rows.map((r,i)=>s.filter&&!r.error?'':`<div class="smart-row ${r.error?'issue':''}"><input aria-label="เลขที่" data-i="${i}" data-k="no" value="${esc(r.no)}" ${r.skip?'disabled':''}><input aria-label="รหัส" data-i="${i}" data-k="code" value="${esc(r.code)}" ${r.skip?'disabled':''}><input aria-label="ชื่อ" data-i="${i}" data-k="name" value="${esc(r.name)}" ${r.skip?'disabled':''}><button data-skip="${i}">${r.skip?'นำกลับ':'ข้าม'}</button><small>${esc(r.error)}</small></div>`).join('');
  host.oninput=e=>{const el=e.target;if(el.dataset.k){s.rows[+el.dataset.i][el.dataset.k]=el.value;smartUpdateStatus();}};
  host.onclick=e=>{if(e.target.dataset.skip!=null){const r=s.rows[+e.target.dataset.skip];r.skip=!r.skip;smartPaintRows();}};
  smartUpdateStatus();
}
function smartUpdateStatus() {
  const s=smartRoster,room=smartValidate(), bad=s.rows.filter(r=>r.error).length, ready=s.rows.filter(r=>!r.skip&&!r.error).length;
  smartEl('smart-count').textContent='พร้อม '+ready+' คน · ต้องตรวจ '+bad+' คน';
  smartEl('smart-confirm').disabled=s.pending||!room||!!bad||!ready;
  smartEl('smart-confirm').textContent='ยืนยันนำเข้า '+ready+' คน';
  smartEl('smart-rows').querySelectorAll('.smart-row').forEach(el=>{const i=+el.querySelector('[data-i]').dataset.i;el.classList.toggle('issue',!!s.rows[i].error);el.querySelector('small').textContent=s.rows[i].error;});
}
function smartConfirm() {
  const s=smartRoster;if(!s||s.pending)return;
  const room=smartValidate();if(!room||s.rows.some(r=>r.error))return smartPaintRows();
  const rows=s.rows.filter(r=>!r.skip);if(!rows.length)return;
  for(const r of rows) room.students.push({id:'s_'+Date.now()+Math.random().toString(36).slice(2,7),name:r.name.trim().replace(/\s+/g,' '),no:+smartDigits(r.no),studentCode:r.code.trim(),score:0,comment:''});
  saveState();renderWebClassrooms();
  if(typeof renderWebStudents==='function') renderWebStudents();
  refreshSwipeIfOpen();closeDirectExcelModal();showToast('นำเข้าสำเร็จ '+rows.length+' คน','success');
}
