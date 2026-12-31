function openOcrModal(classId) {
  ocrTargetClassId = classId;
  ocrExtractedNames = [];
  resetOcrUI();
  document.getElementById('modal-ocr-scan').classList.add('show');
}

function closeOcrModal() {
  document.getElementById('modal-ocr-scan').classList.remove('show');
  ocrTargetClassId = null;
  ocrExtractedNames = [];
}

function resetOcrModal() {
  ocrExtractedNames = [];
  resetOcrUI();
}

function resetOcrUI() {
  document.getElementById('ocr-step-upload').style.display = 'block';
  document.getElementById('ocr-step-processing').style.display = 'none';
  document.getElementById('ocr-step-results').style.display = 'none';
  document.getElementById('ocr-close-btn').style.display = 'flex';
  document.getElementById('ocr-preview-area').style.display = 'none';
  document.getElementById('ocr-progress-bar').style.width = '0%';
  document.getElementById('ocr-progress-text').innerText = 'เตรียมตัว...';
  // Reset file inputs
  const cam = document.getElementById('ocr-camera-input');
  const file = document.getElementById('ocr-file-input');
  if (cam) cam.value = '';
  if (file) file.value = '';
}

function handleOcrImageSelect(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    const img = document.getElementById('ocr-preview-img');
    img.src = e.target.result;
    document.getElementById('ocr-preview-area').style.display = 'block';

    // Auto start OCR after short delay
    setTimeout(() => startOcrProcess(e.target.result), 500);
  };
  reader.readAsDataURL(file);
}

async function startOcrProcess(imageSrc) {
  // Switch to processing step
  document.getElementById('ocr-step-upload').style.display = 'none';
  document.getElementById('ocr-step-processing').style.display = 'block';
  document.getElementById('ocr-close-btn').style.display = 'none';

  try {
    const worker = await Tesseract.createWorker('tha+eng', 1, {
      logger: (m) => {
        if (m.status === 'recognizing text') {
          const pct = Math.round(m.progress * 100);
          document.getElementById('ocr-progress-bar').style.width = pct + '%';
          document.getElementById('ocr-progress-text').innerText = `กำลังอ่านข้อความ... ${pct}%`;
        } else if (m.status) {
          document.getElementById('ocr-progress-text').innerText = m.status;
        }
      }
    });

    const { data: { text } } = await worker.recognize(imageSrc);
    await worker.terminate();

    // Parse extracted text into names
    ocrExtractedNames = parseNamesFromOcrText(text);
    showOcrResults();

  } catch (err) {
    console.error('OCR Error:', err);
    showToast('เกิดข้อผิดพลาดในการสแกน: ' + err.message, 'error');
    resetOcrUI();
  }
}

function parseNamesFromOcrText(rawText) {
  const lines = rawText.split('\n').map(l => l.trim()).filter(l => l.length > 2);
  const names = [];

  for (const line of lines) {
    // Try to extract Thai names from each line
    // Pattern: optional number + Thai name (first + last)
    // Remove leading numbers, dots, parentheses, special chars
    let cleaned = line
      .replace(/^[\d\s\.\)\(\-\|]+/, '') // strip leading numbers/dots
      .replace(/[^\u0E00-\u0E7F\sa-zA-Z\.]/g, ' ') // keep Thai, English, spaces, dots
      .replace(/\s+/g, ' ')
      .trim();

    // Must contain Thai characters to be a name
    if (!/[\u0E00-\u0E7F]/.test(cleaned)) continue;

    // Must be at least 4 chars (shortest Thai name possible)
    if (cleaned.length < 4) continue;

    // Skip lines that look like headers or labels
    const skipWords = ['รายชื่อ', 'นักเรียน', 'ห้อง', 'วิชา', 'ครู', 'เลขที่', 'ชื่อ', 'ลำดับ', 'หมายเหตุ', 'สถานะ', 'คะแนน', 'ลายเซ็น', 'ลายมือ'];
    if (skipWords.some(w => cleaned.includes(w) && cleaned.length < 20)) continue;

    // Try to extract name parts - common formats:
    // "ด.ช. ชื่อ นามสกุล" or "เด็กชาย ชื่อ นามสกุล" or just "ชื่อ นามสกุล"
    let displayName = cleaned
      .replace(/^(ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง|นาย|น\.ส\.|นางสาว|นาง)\s*/i, '')
      .trim();

    if (displayName.length >= 3) {
      // Avoid duplicates
      if (!names.find(n => n.name === displayName)) {
        names.push({ name: displayName, checked: true });
      }
    }
  }

  return names;
}

function showOcrResults() {
  document.getElementById('ocr-step-processing').style.display = 'none';
  document.getElementById('ocr-step-results').style.display = 'block';
  document.getElementById('ocr-close-btn').style.display = 'none';
  document.getElementById('ocr-found-count').innerText = ocrExtractedNames.length;

  const listEl = document.getElementById('ocr-names-list');
  if (ocrExtractedNames.length === 0) {
    listEl.innerHTML = '<div style="text-align:center;padding:30px;color:var(--text-muted);"><i class="hgi-stroke hgi-sad-01" style="font-size:2rem;margin-bottom:10px;display:block;"></i><p>ไม่พบรายชื่อในรูปภาพ</p><p style="font-size:0.8rem;">ลองถ่ายรูปใหม่ให้ชัดกว่านี้</p></div>';
    return;
  }

  let html = '';
  ocrExtractedNames.forEach((item, idx) => {
    html += `
      <label class="ocr-name-item">
        <span class="ocr-name-no">${idx + 1}</span>
        <input type="checkbox" id="ocr-check-${idx}" ${item.checked ? 'checked' : ''} onchange="ocrExtractedNames[${idx}].checked = this.checked">
        <span class="ocr-name-text">${item.name}</span>
      </label>`;
  });
  listEl.innerHTML = html;
}

function ocrSelectAll() {
  const allChecked = ocrExtractedNames.every(n => n.checked);
  ocrExtractedNames.forEach((n, i) => {
    n.checked = !allChecked;
    const cb = document.getElementById('ocr-check-' + i);
    if (cb) cb.checked = !allChecked;
  });
}

function confirmOcrImport() {
  const selected = ocrExtractedNames.filter(n => n.checked);
  if (selected.length === 0) {
    showToast('กรุณาเลือกอย่างน้อย 1 รายชื่อ', 'warning');
    return;
  }

  const targetClass = appState.classes.find(c => c.id === ocrTargetClassId);
  if (!targetClass) {
    showToast('ไม่พบห้องเรียน', 'error');
    return;
  }

  let imported = 0;
  selected.forEach((item) => {
    const no = targetClass.students.length + 1;
    targetClass.students.push({
      id: 's_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      name: item.name,
      no,
      score: 0,
      comment: ''
    });
    imported++;
  });

  saveState();
  showToast(`สแกนนำเข้าสำเร็จ ${imported} คน! 📷`, 'success');
  closeOcrModal();
  navigateToWebScreen(appState.activeWebScreen);
}

// ============================================================
// ====  ONBOARDING TOUR — coach marks (เฟส 0+1)          ====
// ============================================================
function isMobileView() { return window.matchMedia('(max-width: 768px)').matches; }

const Tour = {
  steps: [], i: -1, active: false, opts: {},
  suspended: false, _clickEl: null, _clickHandler: null, _reposition: null,

  start(steps, opts = {}) {
    // กรอง step ตาม device (มือถือ/คอม เช็คชื่อคนละแบบ)
    this.steps = steps.filter(s => {
      if (typeof s.skipIf === 'function' && s.skipIf()) return false;
      if (s.mobileOnly && !isMobileView()) return false;
      if (s.desktopOnly && isMobileView()) return false;
      return true;
    });
    this.opts = opts; this.i = -1; this.active = true; this.suspended = false;
    this._buildDom();
    this.next();
  },

  _buildDom() {
    if (document.getElementById('tour-root')) return;
    const root = document.createElement('div');
    root.id = 'tour-root';
    if (this.opts.guideKey === 'add-student') {
      root.classList.add('tour-student');
      root.addEventListener('click', event => event.stopPropagation());
    }
    root.innerHTML =
      '<div class="tour-mask" data-m="top"></div>' +
      '<div class="tour-mask" data-m="bottom"></div>' +
      '<div class="tour-mask" data-m="left"></div>' +
      '<div class="tour-mask" data-m="right"></div>' +
      '<div class="tour-ring" id="tour-ring"></div>' +
      '<div class="tour-bubble" id="tour-bubble"></div>';
    document.body.appendChild(root);
    this._reposition = () => { if (this.active) this._place(); };
    window.addEventListener('resize', this._reposition);
    window.addEventListener('scroll', this._reposition, true);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', this._reposition);
      window.visualViewport.addEventListener('scroll', this._reposition);
    }
  },

  _viewport() {
    const vv = window.visualViewport;
    return {
      width: vv ? vv.width : window.innerWidth,
      height: vv ? vv.height : window.innerHeight
    };
  },

  _show() { const r = document.getElementById('tour-root'); if (r && !this.suspended) r.style.display = ''; },
  _hide() { const r = document.getElementById('tour-root'); if (r) r.style.display = 'none'; },

  // Modal ที่เปิดจากระหว่างทัวร์ต้องอยู่เหนือและใช้งานได้ โดยไม่ทำให้ไกด์จบกลางทาง
  suspend() {
    if (!this.active) return false;
    this.suspended = true;
    this._hide();
    return true;
  },

  resume() {
    if (!this.active || !this.suspended) return;
    this.suspended = false;
    this._show();
    this._place();
  },

  next() {
    this._detachAdvance();
    do {
      this.i++;
    } while (this.i < this.steps.length && typeof this.steps[this.i].skipIf === 'function' && this.steps[this.i].skipIf());
    if (this.i >= this.steps.length) return this.end(true);
    this._hide();
    const step = this.steps[this.i];
    step.__tourWaits = 0;
    const run = () => this._placeAndAttach(step);
    if (step.before) { try { step.before(); } catch (e) {} }
    if (step.nav) {
      this._setNavigationQuiet();
      navigateToWebScreen(step.nav);
    }
    setTimeout(run, (step.nav || step.before) ? 320 : 60);
  },

  _setNavigationQuiet() {
    window.__ckQuietClassTabMotion = true;
    clearTimeout(window.__ckQuietClassTabMotionTimer);
    window.__ckQuietClassTabMotionTimer = setTimeout(() => {
      window.__ckQuietClassTabMotion = false;
    }, 900);
  },

  _placeAndAttach(step) {
    if (!this.active || this.steps[this.i] !== step) return;
    if (this.opts.guideKey === 'add-student' && this.i === 0 && isMobileView() && !this._target(step)) {
      studentGuideView('menu');
    }
    if (step.target && !this._target(step)) {
      this._hide();
      step.__tourWaits = (step.__tourWaits || 0) + 1;
      if (step.__tourWaits <= 12) {
        setTimeout(() => this._placeAndAttach(step), 120);
        return;
      }
      // เป้าหมายหายไปจาก DOM จริง ๆ: จบทัวร์อย่างสงบ แทนการข้ามไปขั้นถัดไป
      // เพราะระหว่างเปลี่ยนหน้าทัวร์อาจยังตามหา target ของขั้นก่อนหน้าอยู่
      this.end(false);
      return;
    }
    step.__tourWaits = 0;
    this._show();
    this._place();
    this._attachAdvance(step);
  },

  _target(step) {
    if (!step || !step.target) return null;
    // selector อาจแมตช์หลายตัว (เช่นปุ่มเดียวกันทั้งฝั่งมือถือ+เดสก์ท็อป) — เลือกตัวแรกที่ "มองเห็นจริง"
    // ข้ามตัวที่ถูกซ่อน (display:none → rect 0×0) ไม่งั้นจะไฮไลต์ไม่ขึ้น
    const els = document.querySelectorAll(step.target);
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden') return el;
    }
    return null;
  },

  _place() {
    const step = this.steps[this.i]; if (!step) return;
    const el = this._target(step);
    const ring = document.getElementById('tour-ring');
    const masks = [...document.querySelectorAll('.tour-mask')];
    const maskPointer = step.allowInteraction ? ';pointer-events:none' : '';
    if (step.target && !el) {
      // _place ถูกเรียกซ้ำจาก resize/scroll และหลัง render หน้าจอใหม่ได้
      // ห้ามสั่ง next ที่นี่ ไม่เช่นนั้น target ขั้นก่อนหน้าที่ถูก render ทิ้ง
      // จะทำให้ทัวร์ข้ามขั้นเองก่อน action ของผู้ใช้ทำงาน
      this._hide();
      return;
    }
    const viewport = this._viewport();
    if (el && (el.getBoundingClientRect().top < 0 || el.getBoundingClientRect().bottom > viewport.height)) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    let r = el ? el.getBoundingClientRect() : null;
    if (r && r.width === 0 && r.height === 0) r = null;
    const W = viewport.width, H = viewport.height, pad = 6;
    if (r) {
      const x = r.left - pad, y = r.top - pad, w = r.width + pad * 2, h = r.height + pad * 2;
      if (step.noMask) {
        masks.forEach(mask => { mask.style.display = 'none'; });
      } else {
        masks[0].style.cssText = `left:0;top:0;width:100%;height:${Math.max(0, y)}px${maskPointer}`;
        masks[1].style.cssText = `left:0;top:${y + h}px;width:100%;height:${Math.max(0, H - (y + h))}px${maskPointer}`;
        masks[2].style.cssText = `left:0;top:${y}px;width:${Math.max(0, x)}px;height:${h}px${maskPointer}`;
        masks[3].style.cssText = `left:${x + w}px;top:${y}px;width:${Math.max(0, W - (x + w))}px;height:${h}px${maskPointer}`;
      }
      ring.style.cssText = `display:block;left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    } else {
      masks[0].style.cssText = `left:0;top:0;width:100%;height:100%${maskPointer}`;
      masks[1].style.display = 'none'; masks[2].style.display = 'none'; masks[3].style.display = 'none';
      ring.style.display = 'none';
    }
    this._renderBubble(step, r);
  },

  _renderBubble(step, r) {
    const bubble = document.getElementById('tour-bubble');
    if (step.bubble === false) {
      bubble.style.display = 'none';
      return;
    }
    const total = this.steps.length, n = this.i + 1, last = this.i === this.steps.length - 1;
    const body = (isMobileView() && step.mobileBody) ? step.mobileBody : (step.body || '');
    const gated = step.advance && step.advance.indexOf('action') === 0;
    const advBtn = (!step.advance || step.advance === 'next')
      ? `<button class="btn btn-primary" style="padding:8px 18px;font-size:0.85rem;" onclick="Tour.next()">${last ? 'เสร็จสิ้น' : 'ถัดไป'}</button>`
      : `<button style="background:none;border:none;color:var(--text-muted);font-size:0.8rem;cursor:pointer;text-decoration:underline;" onclick="Tour.next()">ข้ามขั้นนี้ →</button>`;
    const hint = gated ? '<span style="font-size:0.78rem;color:var(--primary);font-weight:700;"><i class="hgi-stroke hgi-cursor-magic-selection-02"></i> ทำตามขั้นตอนได้เลย</span>' : '';
    const backBtn = this.i > 0 ? `<button onclick="Tour.prev()" style="background:none;border:none;color:var(--text-muted);font-size:0.8rem;cursor:pointer;display:inline-flex;align-items:center;gap:3px;"><i class="hgi-stroke hgi-arrow-left-01"></i> ย้อนกลับ</button>` : '<span></span>';
    bubble.innerHTML =
      `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <span style="font-size:0.72rem;font-weight:700;color:var(--text-muted);">ขั้นที่ ${n}/${total}</span>
        <button onclick="Tour.skip()" style="background:none;border:none;color:var(--text-muted);font-size:0.78rem;cursor:pointer;">ข้ามทั้งหมด</button>
      </div>` +
      (step.title ? `<div style="font-weight:800;font-size:1rem;margin-bottom:6px;color:var(--text-main);">${step.title}</div>` : '') +
      `<div style="font-size:0.87rem;color:var(--text-main);line-height:1.65;">${body}</div>` +
      (hint ? `<div style="margin-top:12px;">${hint}</div>` : '') +
      `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:12px;">${backBtn}<div style="margin-left:auto;">${advBtn}</div></div>`;
    bubble.style.display = 'block';
    const viewport = this._viewport();
    const bw = bubble.offsetWidth, bh = bubble.offsetHeight, W = viewport.width, H = viewport.height, m = 12;
    let bx, by;
    if (this.opts.guideKey === 'add-student' && isMobileView()) {
      bx = Math.max(m, (W - bw) / 2);
      by = r && r.top + r.height / 2 > H / 2 ? m : Math.max(m, H - bh - m);
    } else if (r) {
      if (r.bottom + bh + m < H) by = r.bottom + m;
      else if (r.top - bh - m > 0) by = r.top - bh - m;
      else by = Math.max(m, (H - bh) / 2);
      bx = Math.min(Math.max(m, r.left + r.width / 2 - bw / 2), W - bw - m);
    } else { bx = (W - bw) / 2; by = (H - bh) / 2; }
    bubble.style.left = bx + 'px'; bubble.style.top = by + 'px';
  },

  _attachAdvance(step) {
    // step ที่ต้องกดเป้าจริง (click/action): ซ่อน overlay ตอนกด เพื่อให้ modal/หน้าถัดไปใช้งานได้
    const gated = step.blockTarget || step.advance === 'click' || (step.advance && step.advance.indexOf('action') === 0);
    if (gated) {
      if (step.waitForActionOnly) return;
      const el = this._target(step);
      if (el) {
        this._clickEl = el;
        this._clickHandler = event => {
          if (step.blockTarget) {
            event.preventDefault();
            event.stopPropagation();
            this.next();
            return;
          }
          if (step.hideOnClick !== false) this._hide();
          if (step.advance === 'click') setTimeout(() => this.next(), 120);
        };
        el.addEventListener('click', this._clickHandler, !!step.blockTarget);
      }
    }
  },

  _detachAdvance() {
    if (this._clickEl && this._clickHandler) {
      this._clickEl.removeEventListener('click', this._clickHandler);
      this._clickEl.removeEventListener('click', this._clickHandler, true);
    }
    this._clickEl = null; this._clickHandler = null;
  },

  // เรียกจากจุดที่ผู้ใช้ทำ action สำเร็จ (สร้างห้อง/เพิ่มนักเรียน/เปิดเช็คชื่อ)
  action(name) {
    if (!this.active) return;
    const step = this.steps[this.i];
    if (step && step.advance === 'action:' + name) setTimeout(() => {
      if (this.active && this.steps[this.i] === step) this.next();
    }, 80);
  },

  prev() {
    if (this.i <= 0) return;
    this.i -= 2; // next() จะ +1 → กลับไปขั้นก่อนหน้า
    this.next();
  },

  skip() { this.end(false); },

  end(completed) {
    this.active = false;
    this.suspended = false;
    this._detachAdvance();
    const root = document.getElementById('tour-root'); if (root) root.remove();
    if (this._reposition) {
      window.removeEventListener('resize', this._reposition);
      window.removeEventListener('scroll', this._reposition, true);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', this._reposition);
        window.visualViewport.removeEventListener('scroll', this._reposition);
      }
    }
    if (this.opts.guideKey === 'add-student') studentGuideView('leave');
    if (this.opts.onEnd) this.opts.onEnd(completed);
  }
};

// เปิดหน้าเช็คชื่อของห้องในทัวร์ให้แน่ใจ (กันกรณี overlay ถูกปิดไปแล้ว)
function ensureCheckinOpen() {
  const cid = swipeClassId || (appState.classes[0] && appState.classes[0].id);
  const ov = document.getElementById('swipe-overlay');
  if (cid && ov && !ov.classList.contains('show')) openSwipeAttendance(cid);
}

function hasAnyClass() {
  return !!((appState.classes || []).length);
}

function getGuideClassId() {
  const classes = appState.classes || [];
  const validId = id => id && classes.some(c => c.id === id);
  if (typeof currentClassId !== 'undefined' && validId(currentClassId)) return currentClassId;
  if (typeof scoreCurrentClassId !== 'undefined' && validId(scoreCurrentClassId)) return scoreCurrentClassId;
  if (typeof swipeClassId !== 'undefined' && validId(swipeClassId)) return swipeClassId;
  return (appState.classes && appState.classes[0] && appState.classes[0].id) || null;
}

function guideNeedsClass(key) {
  return ['add-student', 'checkin', 'scores', 'qr-score', 'reports', 'add-period'].includes(key);
}

function guideNeedsStudent(key) {
  return ['scores', 'qr-score', 'reports'].includes(key);
}

function guideClassHasStudents(classId) {
  const c = (appState.classes || []).find(room => room.id === classId);
  return !!(c && c.students && c.students.length);
}

function guideClassHasScoreItems(classId) {
  const c = (appState.classes || []).find(room => room.id === classId);
  return !!(c && c.scores && Array.isArray(c.scores.items) && c.scores.items.length);
}

function ensureQrScoreGuideSetup() {
  const classId = getGuideClassId();
  if (classId && typeof openQrScoreScanner === 'function') openQrScoreScanner(classId);
}

function ensureStudentModalOpen() {
  if (!document.getElementById('modal-student')?.classList.contains('show')) openStudentModal();
}

function notifyTourAction(name) {
  if (typeof Tour !== 'undefined' && Tour && typeof Tour.action === 'function') {
    Tour.action(name);
  }
}

let studentGuideOpenedImport = false;
let studentGuideReview = null;
function studentGuideView(view) {
  const modal = document.getElementById('modal-direct-excel');
  const hideImport = () => { if (studentGuideOpenedImport) modal?.classList.remove('show'); };
  const closeMenu = () => { if (document.getElementById('ck-class-menu')) closeClassMenu(); };
  if (view === 'leave') {
    hideImport(); closeMenu();
    if (studentGuideReview && smartRoster === studentGuideReview && smartRoster.stage === 0 && smartRoster.rows.length) {
      smartRoster.stage = 1; smartRender();
    }
    studentGuideOpenedImport = false; studentGuideReview = null;
    return;
  }
  if (view === 'menu') {
    hideImport();
    if (isMobileView() && !document.querySelector('#ck-class-menu[data-for="students-actions"]')) {
      const button = [...document.querySelectorAll('#btn-students-actions-mobile, .ck-class-menu-btn')]
        .find(el => el.getBoundingClientRect().width && el.getBoundingClientRect().height);
      button?.click();
    }
    return;
  }
  closeMenu();
  if (!modal || !currentClassId) return;
  if (!modal.classList.contains('show')) {
    openSmartRosterImport(currentClassId);
    studentGuideOpenedImport = true;
    directExcelTourSuspended = false;
    Tour.suspended = false;
  }
  if (smartRoster?.stage === 1) {
    studentGuideReview = smartRoster;
    smartRoster.stage = 0; smartRender();
  }
  document.getElementById(view === 'paste' ? 'smart-paste-tab' : 'smart-file-tab')?.click();
}

// Selecting paste hides the file target. Advance before the tour can lose its anchor.
document.addEventListener('click', event => {
  if (!event.target.closest('#smart-paste-tab') || !Tour.active || Tour.opts.guideKey !== 'add-student' || Tour.i !== 1) return;
  const step = Tour.steps[Tour.i];
  setTimeout(() => { if (Tour.active && Tour.steps[Tour.i] === step) Tour.next(); }, 0);
}, true);

const GUIDE_STEPS = {
  classrooms: [
  { nav: 'classrooms', target: '#btn-add-class-header', title: 'เริ่มจากสร้างห้องเรียน',
    body: 'กดปุ่มนี้เพื่อเปิดฟอร์มสร้างวิชา/ห้องเรียนแรกของคุณ',
    advance: 'action:class-modal-opened', skipIf: hasAnyClass },
  { target: '#modal-class .bottom-sheet',
    advance: 'action:class-created', waitForActionOnly: true, bubble: false, allowInteraction: true, noMask: true }
  ],
  dashboard: [
    { nav: 'dashboard', target: '#home-date-card', title: 'หน้าแรกคือภาพรวมวันนี้',
      body: 'ดูวันที่ สรุปมา/สาย/ขาด/ลา และภาพรวมงานที่ต้องทำวันนี้จากตรงนี้',
      blockTarget: true },
    { target: '#home-next-card-area', title: 'คาบถัดไป',
      body: 'ถ้าลงตารางสอนไว้ ระบบจะดึงคาบถัดไปมาให้กดเช็คชื่อได้เร็วขึ้น',
      blockTarget: true },
    { target: '.home-schedule-card', title: 'ตารางวันนี้',
      body: 'การ์ดคาบสอนช่วยให้เห็นทั้งวันแบบเร็ว ๆ คาบไหนเช็คแล้วหรือยังไม่เช็คจะสังเกตได้จากสถานะ',
      blockTarget: true }
  ],
  'add-student': [
    { nav:'students', target:'#btn-students-import-excel, #ck-class-menu .student-menu-import-excel',
      title:'นำเข้ารายชื่อทั้งห้อง', body:'ปุ่มนำเข้ารายชื่อใช้เพิ่มนักเรียนหลายคนจากไฟล์หรือข้อความที่คัดลอกมา',
      before:()=>studentGuideView('menu'), blockTarget:true },
    { target:'#smart-drop', title:'เลือกไฟล์รายชื่อ',
      body:'ลากไฟล์ Excel หรือ CSV มาวางในกรอบ หรือกดเลือกไฟล์รายชื่อ แล้วตรวจสอบก่อนบันทึก',
      mobileBody:'แตะเลือกไฟล์รายชื่อเพื่อเปิด Excel หรือ CSV แล้วตรวจสอบรายชื่อก่อนบันทึก',
      before:()=>studentGuideView('file'), allowInteraction:true },
    { target:'#smart-paste-tab', title:'คัดลอกแล้ววาง',
      body:'คัดลอกแถวจาก Excel หรือ Google Sheets แล้วเลือกแท็บนี้เพื่อวางและตรวจรายชื่อ',
      before:()=>studentGuideView('paste'), allowInteraction:true },
    { target:'#btn-students-join-activity, #ck-class-menu .student-menu-qr', title:'เพิ่มนักเรียนด้วย QR',
      body:'เปิด QR ให้นักเรียนสแกนกรอกชื่อ แล้วครูตรวจรายชื่อก่อนเพิ่มเข้าห้อง',
      before:()=>studentGuideView('menu'), blockTarget:true },
    { target:'#btn-add-student-roster, #ck-class-menu .student-menu-single', title:'เพิ่มนักเรียนทีละคน',
      body:'หากต้องการเพิ่มเพียงคนเดียว กดเพิ่มนักเรียนเพื่อกรอกข้อมูลได้เลย',
      before:()=>studentGuideView('menu'), blockTarget:true }
  ],
  checkin: [
    { before: ensureCheckinOpen, target: '#swipe-card', title: 'การ์ดเช็คชื่อ',
      body: 'ทีละคน ชัด ๆ แตะหรือปัดการ์ดเพื่อบันทึกสถานะ เหมาะกับมือถือเวลาอยู่หน้าห้อง',
      mobileOnly: true, blockTarget: true },
    { before: ensureCheckinOpen, target: '.swipe-action-buttons', title: 'ปุ่มสถานะ',
      body: 'ถ้าไม่อยากปัด ใช้ปุ่ม มา · สาย · ขาด · ลา ได้เลย และมีปุ่มย้อนเมื่อกดพลาด',
      mobileOnly: true, blockTarget: true },
    { before: ensureCheckinOpen, target: '.swipe-summary-pills', title: 'สรุปเช็คชื่อ',
      body: 'ดูจำนวนมา สาย ขาด ลา ของคาบนี้แบบทันทีหลังเช็ค',
      mobileOnly: true, blockTarget: true },
    { before: ensureCheckinOpen, target: '.d-attendance-table, .d-col-status', title: 'เช็คชื่อบนจอใหญ่',
      body: 'บนเว็บ/เดสก์ท็อปจะเห็นเป็นตาราง กดสถานะในแต่ละแถวเพื่อเช็คชื่อเร็ว ๆ',
      desktopOnly: true, blockTarget: true },
    { target: '.swipe-progress-actions', title: 'ตำแหน่งแถบเครื่องมือเช็คชื่อ',
      body: 'แถบนี้อยู่ใต้สรุปจำนวน มา · สาย · ขาด · ลา — ปุ่ม QR อยู่ฝั่งซ้าย, “มาทุกคน” อยู่ตรงกลางติดกับตัวนับจำนวนที่เช็คแล้ว และ “ล้างข้อมูล” อยู่ฝั่งขวา',
      desktopOnly: true, blockTarget: true },
    { target: '.swipe-progress-actions .swipe-mini-btn.primary', title: 'ใช้ “มาทุกคน” เมื่อทั้งห้องมา',
      body: 'ปุ่มสีเขียวตรงกลางตั้งสถานะนักเรียนทุกคนเป็น “มา” พร้อมกัน และแทนที่สถานะเดิมของทั้งห้อง หากต้องเช็คสถานะไม่เหมือนกัน ให้เลือก มา · สาย · ขาด · ลา ในแถวของนักเรียนแต่ละคนแทน',
      desktopOnly: true, blockTarget: true },
    { target: '.swipe-progress-actions .swipe-mini-btn.danger', title: 'ล้างผลเช็คชื่อของวันที่เลือก',
      body: 'ใช้เมื่อต้องการเริ่มเช็คชื่อใหม่ ระบบจะแสดงหน้าต่างยืนยันก่อนล้างผลเช็คชื่อของวันที่เลือก และการล้างจะย้อนกลับไม่ได้',
      desktopOnly: true, blockTarget: true },
    { before: ensureCheckinOpen, target: '.swipe-mini-btn.qr', title: 'ขั้นสุดท้าย: เช็คชื่อด้วย QR',
      body: 'เมื่อจัดการเช็คชื่อในห้องเรียบร้อยแล้ว กดปุ่มนี้เพื่อเปิดหน้า QR ในแท็บใหม่ ให้นักเรียนสแกนและส่งสถานะเข้ามาได้',
      desktopOnly: true, advance: 'click' }
  ],
  scores: [
    { target: '#web-scores-detail-title', title: 'คะแนนของห้อง',
      body: 'เริ่มจากสร้างรายการคะแนน แล้วกรอกคะแนนของนักเรียนในห้องนี้',
      blockTarget: true },
    { target: '.sc-add-item-btn, .sc-add-last', title: 'เพิ่มรายการคะแนน',
      body: 'บนจอใหญ่กดปุ่ม + ในหมวดที่ต้องการ แล้วตั้งชื่องานกับคะแนนเต็ม',
      desktopOnly: true, skipIf: () => guideClassHasScoreItems(getGuideClassId()),
      advance: 'action:score-item-modal-opened' },
    { target: '.msc-card', title: 'เลือกนักเรียน',
      body: 'บนมือถือแตะชื่อนักเรียนก่อน แล้วจึงกรอกคะแนนรายคนให้จบในหน้าเดียว',
      mobileOnly: true, advance: 'action:mobile-score-student-opened' },
    { target: '.msc-add', title: 'เพิ่มรายการคะแนน',
      body: 'ถ้ายังไม่มีงาน ให้กดเพิ่มรายการในหมวดที่ต้องการก่อนเริ่มกรอกคะแนน',
      mobileOnly: true, skipIf: () => guideClassHasScoreItems(getGuideClassId()),
      advance: 'action:score-item-modal-opened' },
    { target: '#modal-score-item .bottom-sheet', title: 'ตั้งค่างาน',
      body: 'กำหนดชื่องาน คะแนนเต็ม และรายละเอียดที่ต้องการให้ครบก่อนบันทึก',
      skipIf: () => guideClassHasScoreItems(getGuideClassId()) },
    { target: '#input-score-name', title: 'ชื่องาน',
      body: 'ตั้งชื่อให้จำง่าย เช่น ใบงานบทที่ 1 หรือแบบทดสอบย่อย',
      skipIf: () => guideClassHasScoreItems(getGuideClassId()) },
    { target: '#input-score-max', title: 'คะแนนเต็ม',
      body: 'กำหนดคะแนนเต็มของงานนี้ ระบบจะไม่ให้กรอกคะแนนเกินค่านี้',
      skipIf: () => guideClassHasScoreItems(getGuideClassId()) },
    { target: '#btn-score-item-submit', title: 'บันทึกรายการคะแนน',
      body: 'กดเพิ่มเพื่อสร้างงานจริง แล้วระบบจะแสดงช่องกรอกคะแนนให้ทันที',
      skipIf: () => guideClassHasScoreItems(getGuideClassId()),
      advance: 'action:score-item-saved', hideOnClick: false },
    { target: '.score-cell-input', title: 'กรอกคะแนนในตาราง',
      body: 'บนจอใหญ่พิมพ์คะแนนในช่องของนักเรียนได้เลย แล้วกด Enter เพื่อไปช่องถัดไป',
      desktopOnly: true, advance: 'action:score-mark-saved' },
    { target: '.msc-in', title: 'กรอกคะแนนรายคน',
      body: 'บนมือถือกรอกคะแนนของนักเรียนคนนี้ แล้วกดยืนยันบันทึกก่อนเปลี่ยนคน',
      mobileOnly: true, advance: 'action:score-mark-saved' },
    { target: '.msc-slide-handle', title: 'ปรับคะแนนด้วยการลาก',
      body: 'ถ้าต้องการเร็วขึ้น ลากแถบนี้ขึ้นเพื่อเพิ่มคะแนน หรือลงเพื่อลดคะแนน',
      mobileOnly: true, allowInteraction: true },
    { target: '.msc-nav', title: 'ไปยังคนถัดไป',
      body: 'ใช้ปุ่มคนก่อนและคนถัดไปเพื่อกรอกคะแนนไล่ทั้งห้องโดยไม่ต้องย้อนกลับไปรายชื่อ',
      mobileOnly: true, allowInteraction: true }
  ],
  'qr-score': [
    { before: ensureQrScoreGuideSetup, target: '#modal-qr-score .qr-score-sheet', title: 'กรอกคะแนนด้วย QR',
      body: 'นี่เป็นทางลัดหลังจากสร้างงานคะแนนแล้ว เหมาะกับการเก็บคะแนนต่อเนื่องหน้าชั้น' },
    { target: '#qr-score-task-trigger', title: 'เลือกงานที่จะกรอก',
      body: 'เลือกงานหรือกิจกรรมที่ต้องการเก็บคะแนน ระบบจะแสดงเฉพาะงานของห้องนี้',
      advance: 'action:qr-score-task-selected' },
    { target: '#qr-score-default-score', title: 'คะแนนเริ่มต้น',
      body: 'ใส่ค่าเริ่มต้นได้เมื่อเด็กส่วนใหญ่ได้คะแนนเท่ากัน แต่ปล่อยว่างไว้ก็ได้',
      allowInteraction: true },
    { target: '#qr-score-start-btn', title: 'เริ่มสแกนเมื่อพร้อม',
      body: 'กดเริ่มสแกนแล้วจึงอนุญาตใช้กล้อง ระบบจะให้ตรวจชื่อและยืนยันคะแนนของแต่ละคนก่อนบันทึก',
      advance: 'action:qr-score-scan-started' }
  ],
  timetable: [
    { nav: 'timetable', target: '#web-timetable-matrix-container, #m-timetable-days', title: 'ตารางสอนของคุณ',
      body: 'ลงคาบสอนไว้เพื่อให้หน้าแรกเตือนคาบถัดไป และช่วยเปิดเช็คชื่อได้ตรงเวลา',
      blockTarget: true },
    { target: '#web-timetable-matrix-container td[onclick^="openPeriodModal"], .m-tt-add-btn, .m-tt-day-add', title: 'เพิ่มคาบสอน',
      body: 'กดช่องว่างหรือปุ่มเพิ่มคาบ แล้วเลือกวิชา/ห้องให้ตรงกับตารางจริง',
      blockTarget: true },
    { target: '.timetable-manage-btn', title: 'จัดการคาบเรียน',
      body: 'กดปุ่มนี้เพื่อกำหนดเวลาเริ่ม ความยาวคาบ เวลาพัก และจำนวนคาบต่อวันให้ตรงกับตารางของโรงเรียน',
      desktopOnly: true, advance: 'click' },
    { target: '.ps-brk-chip[data-val="custom"]', title: 'กำหนดเวลาพักเอง',
      body: 'คลิก “กำหนดเอง” เพื่อเปิดช่องสำหรับใส่เวลาพักของโรงเรียน แล้วไกด์ตารางสอนจะจบลง',
      desktopOnly: true, advance: 'click' }
  ],
  'add-period': [
    { nav: 'timetable', target: '#web-timetable-matrix-container td[onclick^="openPeriodModal"], .m-tt-add-btn, .m-tt-day-add, .m-tt-no-class', title: 'เลือกช่องคาบสอน',
      body: 'เริ่มจากกดช่องว่างในตาราง หรือปุ่ม “เพิ่มคาบ” บนมือถือ เพื่อเปิดฟอร์มเพิ่มคาบ',
      advance: 'action:period-modal-opened' },
    { target: '#modal-period .period-editor-sheet', title: 'ฟอร์มเพิ่มคาบ',
      body: 'คาบสอนประกอบด้วยวัน เวลา และวิชา/ห้องเรียน เลือกให้ตรงกับตารางจริงของครู',
      blockTarget: true },
    { target: '#input-period-subject', title: 'เลือกวิชา',
      body: 'บนจอใหญ่ให้เลือกวิชาก่อน ระบบจะกรองห้องที่อยู่ในวิชานั้นให้',
      desktopOnly: true },
    { target: '#input-period-class', title: 'เลือกห้อง',
      body: 'เลือกห้องเรียนที่จะสอนในคาบนี้ เช่น ม.1/1 หรือ ม.2/1',
      desktopOnly: true },
    { target: '#input-period-mobile-day, #input-period-mobile-slot', title: 'เลือกวันและคาบ',
      body: 'บนมือถือเลือกวันและคาบจากช่องนี้ ถ้ากดจากปุ่มของวัน ระบบจะตั้งค่าเริ่มต้นให้แล้ว',
      mobileOnly: true },
    { target: '#input-period-mobile-class', title: 'เลือกวิชาและห้อง',
      body: 'บนมือถือเลือกครั้งเดียวได้ทั้งวิชาและห้อง เพื่อลดขั้นตอนตอนใช้งานจริง',
      mobileOnly: true },
    { target: '#btn-period-save', title: 'บันทึกคาบ',
      body: 'กดบันทึกคาบ เมื่อเลือกวิชา/ห้องแล้ว หน้าแรกจะใช้ข้อมูลนี้เพื่อเตือนคาบถัดไป',
      advance: 'action:period-added' },
    { nav: 'dashboard', target: '#home-next-card-area, #home-date-card', title: 'ผลลัพธ์บนหน้าแรก',
      body: 'หลังเพิ่มคาบ ตารางวันนี้และคาบถัดไปจะถูกใช้ช่วยเตือน และเปิดเช็คชื่อได้เร็วขึ้น',
      blockTarget: true }
  ],
  reports: [
    { target: '#web-rep-detail-class-title, #web-reports-class-list', title: 'รายงานของห้อง',
      body: 'ดูสรุปวันนี้ ภาพรวมการเข้าเรียน รายภาค และส่งออกข้อมูลสำหรับงานเอกสาร',
      blockTarget: true },
    { target: '.report-tabs', title: 'เลือกมุมมองรายงาน',
      body: 'สลับแท็บเพื่อดูรายงานแบบที่ต้องการ โดยไม่ต้องเปลี่ยนเมนูหลัก',
      blockTarget: true },
    { target: '#web-rep-today-pills, #web-rep-today-progress', title: 'สรุปภาพรวม',
      body: 'ดูจำนวนและเปอร์เซ็นต์การเข้าเรียน ช่วยจับปัญหาได้เร็ว',
      blockTarget: true },
    { target: '.ck-btn-pdf', title: 'ส่งออกเอกสาร',
      body: 'เมื่อข้อมูลพร้อม ใช้ปุ่มส่งออกเพื่อเก็บไฟล์รายงานหรือส่งต่อได้',
      blockTarget: true }
  ],
  tools: [
    { nav: 'tools', target: '.teaching-tools-context', title: 'เลือกห้องก่อนใช้เครื่องมือ',
      body: 'เครื่องมือบางอย่างต้องรู้ว่ากำลังใช้กับห้องไหน เพื่อดึงรายชื่อและข้อมูลได้ถูกต้อง',
      blockTarget: true },
    { target: '#teaching-tools-grid', title: 'กล่องเครื่องมือครู',
      body: 'เลือกเครื่องมือที่เหมาะกับกิจกรรมในห้อง เช่น สุ่มชื่อ จับเวลา หรือเครื่องมือหน้าชั้นเรียน',
      blockTarget: true },
    { target: '#teaching-tools-grid .tool-card.ready', title: 'เปิดใช้เครื่องมือ',
      body: 'แตะการ์ดเครื่องมือเพื่อเริ่มใช้งานได้ทันที เครื่องมือที่ยังไม่พร้อมจะมีสถานะบอกไว้',
      blockTarget: true }
  ],
  games: [
    { nav: 'games', target: '.games-hero', title: 'เกมการศึกษา',
      body: 'หน้านี้รวมกิจกรรมเกมสำหรับใช้เสริมการสอน เลือกตามสถานการณ์ในห้องเรียน',
      blockTarget: true },
    { target: '.game-card .games-play-button', title: 'เริ่มเกม',
      body: 'กดปุ่มเริ่มในเกมที่ต้องการ แล้วเลือกห้องหรือข้อมูลที่เกี่ยวข้องตามขั้นตอน',
      blockTarget: true }
  ]
};

const GUIDE_SCREEN_MAP = {
  dashboard: 'dashboard',
  classrooms: 'classrooms',
  'add-student': 'students',
  checkin: 'checkin',
  scores: 'scores',
  timetable: 'timetable',
  'add-period': 'timetable',
  reports: 'reports',
  tools: 'tools',
  games: 'games'
};

let pendingGuideKey = null;
let pendingGuideClearTimer = null;

function setPendingGuide(key) {
  pendingGuideKey = key;
  clearTimeout(pendingGuideClearTimer);
  pendingGuideClearTimer = setTimeout(() => {
    if (pendingGuideKey === key) pendingGuideKey = null;
  }, 1600);
}

function clearPendingGuide(key) {
  if (!key || pendingGuideKey === key) pendingGuideKey = null;
  clearTimeout(pendingGuideClearTimer);
}

function getGuidesSeen() {
  appState.onboarding = appState.onboarding || {};
  appState.onboarding.guidesSeen = appState.onboarding.guidesSeen || {};
  return appState.onboarding.guidesSeen;
}

function getGuidesCompleted() {
  appState.onboarding = appState.onboarding || {};
  appState.onboarding.guidesCompleted = appState.onboarding.guidesCompleted || {};
  return appState.onboarding.guidesCompleted;
}

function markGuideCompleted(key) {
  getGuidesCompleted()[key] = true;
  saveStateLocalOnly(false);
  if (typeof refreshGuideCompletionState === 'function') refreshGuideCompletionState();
}

function markGuideSeen(key) {
  const seen = getGuidesSeen();
  seen[key] = true;
  if (key === 'classrooms' || key === 'add-student') {
    seen.students = true;
    seen['add-student'] = true;
  }
  if (key === 'timetable' || key === 'add-period') {
    seen['add-period'] = true;
  }
  saveStateLocalOnly(false);
}

function shouldNavigateForGuide(screenId, classId) {
  if (appState.activeWebScreen !== screenId) return true;
  if (!classId) return false;
  if (screenId === 'scores') return typeof scoreCurrentClassId === 'undefined' || scoreCurrentClassId !== classId;
  if (screenId === 'students' || screenId === 'reports') return typeof currentClassId === 'undefined' || currentClassId !== classId;
  return false;
}

function startGuide(key = 'classrooms', opts = {}) {
  const steps = GUIDE_STEPS[key];
  if (!steps) return;

  if (guideNeedsClass(key) && !hasAnyClass()) {
    if (!opts.auto) showToast('เริ่มจากสร้างห้องเรียนก่อน แล้วค่อยเปิดไกด์นี้นะครับ', 'info');
    navigateToWebScreen('classrooms');
    return;
  }

  const cid = getGuideClassId();
  if (guideNeedsStudent(key) && !guideClassHasStudents(cid)) {
    if (!opts.auto) {
      showToast('เพิ่มรายชื่อนักเรียนก่อน แล้วค่อยดูไกด์คะแนน/รายงานนะครับ', 'info');
      startGuide('add-student', { delay: 500 });
      return;
    }
    if (cid) navigateToWebScreen('students', cid);
    return;
  }

  if (key === 'qr-score' && !guideClassHasScoreItems(cid)) {
    if (!opts.auto) showToast('สร้างรายการคะแนนก่อน แล้วค่อยลองกรอกด้วย QR นะครับ', 'info');
    startGuide('scores', { delay: 500 });
    return;
  }

  clearTimeout(window.__ckClassroomsGuideTimer);
  setPendingGuide(key);
  if (Tour.active) Tour.end(false);
  if (typeof closePublicHelp === 'function') closePublicHelp();

  if (key === 'checkin') {
    if (cid) openSwipeAttendance(cid);
  } else if (['students', 'scores', 'qr-score', 'reports'].includes(key)) {
    const screenId = key === 'qr-score' ? 'scores' : key;
    if (shouldNavigateForGuide(screenId, cid)) navigateToWebScreen(screenId, cid);
  } else {
    const targetScreen = GUIDE_SCREEN_MAP[key] || key;
    if (shouldNavigateForGuide(targetScreen, cid)) navigateToWebScreen(targetScreen, targetScreen === 'students' ? cid : undefined);
  }

  window.__ckClassroomsGuideTimer = setTimeout(() => {
    clearPendingGuide(key);
    Tour.start(steps, {
      guideKey: key,
      onEnd: completed => {
        markGuideSeen(key);
        if (completed) markGuideCompleted(key);
        if (typeof opts.onEnd === 'function') opts.onEnd(completed);
        else if (completed && key === 'checkin') startGuide('timetable');
        else if (completed) showGuideComplete(key);
      }
    });
  }, opts.delay || 360);
}

function startClassroomsGuide(opts = {}) {
  startGuide('classrooms', opts);
}

function maybeStartClassroomsGuide() {
  maybeStartScreenGuide('classrooms');
}

function maybeStartScreenGuide(screenId) {
  // ทัวร์ต้องเริ่มจากความตั้งใจของครูเสมอ: การเปิดหน้า/เปลี่ยนแท็บเองไม่ควรทำให้
  // มี overlay เด้งขึ้นหรือพาเปลี่ยนหน้า เพราะรบกวนงานที่กำลังทำและทำให้ดูเหมือนรีเฟรช
  void screenId;
}

let onboardingChecked = false;
function maybeStartOnboarding() {
  if (onboardingChecked) return;
  onboardingChecked = true;
  const done = appState.onboarding && appState.onboarding.done;
  if (!done && (appState.classes || []).length === 0) {
    document.getElementById('modal-welcome').classList.add('show');
  }
}

function startMainTour() {
  document.getElementById('modal-welcome').classList.remove('show');
  appState.onboarding = { ...(appState.onboarding || {}), setupActive: true, setupStep: 'classroom' };
  saveStateLocalOnly(false);
  startGuide('classrooms', { onEnd: finishClassroomSetup });
}

function finishClassroomSetup(completed) {
  if (!completed || !hasAnyClass()) return;
  appState.onboarding = { ...(appState.onboarding || {}), setupActive: true, setupStep: 'students' };
  saveStateLocalOnly(false);
  showSetupNext('students');
}

function startStudentSetup(classId) {
  closeSetupNext();
  if (classId) currentClassId = classId;
  startGuide('add-student', { onEnd: finishStudentSetup });
}

function finishStudentSetup(completed) {
  const classId = getGuideClassId();
  if (!completed || !guideClassHasStudents(classId)) return;
  appState.onboarding = { ...(appState.onboarding || {}), done: true, setupActive: false, setupStep: 'schedule' };
  saveStateLocalOnly(false);
  showSetupNext('schedule');
}

function startScheduleSetup() {
  closeSetupNext();
  startGuide('add-period', { onEnd: finishOnboarding });
}

function showSetupNext(step) {
  const modal = document.getElementById('modal-onboarding-next');
  const title = document.getElementById('onboarding-next-title');
  const body = document.getElementById('onboarding-next-body');
  const button = document.getElementById('onboarding-next-button');
  if (!modal || !title || !body || !button) return;
  if (step === 'students') {
    title.textContent = 'สร้างห้องเรียนแล้ว';
    body.textContent = 'ต่อไปเพิ่มรายชื่อนักเรียน เพื่อให้เช็คชื่อ เก็บคะแนน และดูรายงานได้';
    button.innerHTML = '<i class="hgi-stroke hgi-user-add-01"></i> ต่อไป: เพิ่มนักเรียน';
    button.onclick = startStudentSetup;
  } else {
    title.textContent = 'ห้องพร้อมใช้งานแล้ว';
    body.textContent = 'เพิ่มตารางสอนต่อได้เลย เพื่อให้หน้าแรกเตือนคาบถัดไปให้คุณ';
    button.innerHTML = '<i class="hgi-stroke hgi-calendar-add-01"></i> ต่อไป: สร้างตารางสอน';
    button.onclick = startScheduleSetup;
  }
  modal.classList.add('show');
}

function closeSetupNext() {
  document.getElementById('modal-onboarding-next')?.classList.remove('show');
}

function showGuideComplete(key) {
  const modal = document.getElementById('modal-guide-complete');
  const title = document.getElementById('guide-complete-title');
  const body = document.getElementById('guide-complete-body');
  const primary = document.getElementById('guide-complete-primary');
  const secondary = document.getElementById('guide-complete-secondary');
  if (!modal || !title || !body || !primary || !secondary) return;
  const labels = {
    classrooms: 'สร้างห้องเรียน', dashboard: 'หน้าแรก', 'add-student': 'เพิ่มนักเรียน',
    checkin: 'เช็คชื่อ', scores: 'คะแนน', 'qr-score': 'กรอกคะแนนด้วย QR', timetable: 'ตารางสอน',
    'add-period': 'เพิ่มคาบสอน', reports: 'รายงาน', tools: 'เครื่องมือ', games: 'เกม'
  };
  title.textContent = `จบทัวร์${labels[key] || ''}แล้ว`;
  if (key === 'scores') {
    body.textContent = 'ตอนนี้ลองใช้ QR เพื่อกรอกคะแนนต่อเนื่องหน้าชั้นได้ หรือเปิดดูไกด์อื่นที่ศูนย์ช่วยเหลือ';
    primary.innerHTML = '<i class="hgi-stroke hgi-qr-code"></i> ลองกรอกด้วย QR';
    primary.onclick = startQrScoreGuide;
    secondary.innerHTML = '<i class="hgi-stroke hgi-headphones"></i> ไปศูนย์ช่วยเหลือ';
    secondary.onclick = openGuideHelpCenter;
  } else {
    body.textContent = 'เครื่องหมายติ๊กในศูนย์ช่วยเหลือจะบอกว่าดูหัวข้อนี้แล้ว และเปิดดูซ้ำได้ทุกเมื่อ';
    primary.innerHTML = '<i class="hgi-stroke hgi-headphones"></i> ไปศูนย์ช่วยเหลือ';
    primary.onclick = openGuideHelpCenter;
    secondary.textContent = 'ปิด';
    secondary.onclick = closeGuideComplete;
  }
  modal.classList.add('show');
}

function closeGuideComplete() {
  document.getElementById('modal-guide-complete')?.classList.remove('show');
}

function openGuideHelpCenter() {
  closeGuideComplete();
  navigateToWebScreen('help');
}

function startQrScoreGuide() {
  closeGuideComplete();
  startGuide('qr-score');
}

// เปิดทัวร์ซ้ำจากศูนย์ช่วยเหลือ — เดิมทัวร์เปิดได้ครั้งเดียวตอนยังไม่มีห้องเรียน
// ครูที่ใช้ไปแล้วจะไม่มีทางกลับมาดูได้อีก ทั้งที่ toast บอกว่าเปิดซ้ำได้
function replayMainTour() {
  if (typeof closePublicHelp === 'function') closePublicHelp();
  startGuide('classrooms');
}

function finishOnboarding(completed) {
  appState.onboarding = { ...(appState.onboarding || {}), done: true, setupActive: false, setupStep: completed ? 'complete' : 'schedule' };
  saveState();
  if (completed) showGuideComplete('add-period');
}

function skipOnboarding() {
  document.getElementById('modal-welcome').classList.remove('show');
  appState.onboarding = { ...(appState.onboarding || {}), done: true };
  saveState();
}

// Desktop sidebar preference and keyboard-accessible compact-menu tooltips.
(() => {
  function initSidebarPreference() {
    const sidebar = document.getElementById('app-sidebar');
    const brand = sidebar?.querySelector('.sidebar-brand-main');
    const nav = document.getElementById('desktop-navigation');
    if (!sidebar || !brand || !nav || sidebar.querySelector('.sidebar-toggle')) return;
    const root = document.documentElement;
    const toolsHeading = nav.querySelector('.sidebar-section-label:has(+ [data-nav-id="library"]) span');
    if (toolsHeading) toolsHeading.textContent = 'กล่องเครื่องมือครู';
    const key = 'classkru-sidebar-compact';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'sidebar-toggle';
    toggle.setAttribute('aria-controls', 'desktop-navigation');
    toggle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 4v16"/></svg>';
    brand.append(toggle);
    const tip = document.createElement('div');
    tip.id = 'sidebar-menu-tooltip';
    tip.className = 'sidebar-menu-tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    document.body.append(tip);
    const desktop = window.matchMedia('(min-width: 769px)');
    let described = null;
    function hideTip() {
      if (described) described.removeAttribute('aria-describedby');
      described = null;
      tip.hidden = true;
    }
    function setCompact(compact) {
      root.classList.toggle('sidebar-compact', compact);
      toggle.setAttribute('aria-expanded', String(!compact));
      toggle.setAttribute('aria-label', compact ? 'ขยายเมนูด้านข้าง' : 'ย่อเมนูด้านข้าง');
      toggle.title = compact ? 'ขยายเมนูด้านข้าง' : 'ย่อเมนูด้านข้าง';
      hideTip();
    }
    let compact = false;
    try { compact = localStorage.getItem(key) === '1'; } catch (_) {}
    setCompact(compact);
    toggle.addEventListener('click', () => {
      compact = !root.classList.contains('sidebar-compact');
      setCompact(compact);
      try { localStorage.setItem(key, compact ? '1' : '0'); } catch (_) {}
    });
    function showTip(button) {
      if (!button || !desktop.matches || !root.classList.contains('sidebar-compact')) return;
      hideTip();
      tip.textContent = button.getAttribute('aria-label') || '';
      if (!tip.textContent) return;
      const rect = button.getBoundingClientRect();
      tip.style.left = (sidebar.getBoundingClientRect().right + 8) + 'px';
      tip.style.top = Math.max(20, Math.min(window.innerHeight - 20, rect.top + rect.height / 2)) + 'px';
      tip.hidden = false;
      described = button;
      button.setAttribute('aria-describedby', tip.id);
    }
    const findButton = event => event.target.closest('.nav-item');
    nav.addEventListener('pointerover', event => showTip(findButton(event)));
    nav.addEventListener('pointerout', event => {
      if (!described?.contains(event.relatedTarget)) hideTip();
    });
    nav.addEventListener('focusin', event => showTip(findButton(event)));
    nav.addEventListener('focusout', hideTip);
    nav.addEventListener('click', hideTip);
    sidebar.addEventListener('keydown', event => { if (event.key === 'Escape') hideTip(); });
    sidebar.addEventListener('scroll', hideTip, true);
    window.addEventListener('resize', hideTip);
    window.addEventListener('scroll', hideTip, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initSidebarPreference);
  else initSidebarPreference();
})();

// Present the existing settings controls as a profile card without replacing handlers.
(() => {
  function initProfilePresentation() {
    const screen = document.getElementById('web-screen-settings');
    const card = screen?.querySelector('.settings-profile-card');
    const avatar = document.getElementById('settings-profile-img');
    const name = document.getElementById('web-settings-profile-name');
    const email = screen?.querySelector('.settings-email-row');
    const wrap = screen?.querySelector('.settings-avatar-wrap');
    const stack = screen?.querySelector('.settings-stack');
    if (!card || !avatar || !name || !email || !wrap || !stack || card.querySelector('.settings-profile-hero')) return;

    const darkLabel = screen.querySelector('.settings-dark-mode-row .settings-eye-care-label > span:last-child');
    if (darkLabel?.firstChild?.nodeType === Node.TEXT_NODE) darkLabel.firstChild.textContent = 'โหมดมืด';
    screen.querySelectorAll('div.settings-row[onclick]').forEach(row => {
      row.setAttribute('role', 'button');
      row.tabIndex = 0;
      row.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          row.click();
        }
      });
    });
    // These live regions are already populated by the account callbacks.
    [['btn-link-google', 'settings-google-link-status'], ['btn-link-line', 'settings-line-link-status'],
      ['btn-add-recovery-email', 'settings-recovery-email-status']].forEach(([rowId, statusId]) => {
      const row = document.getElementById(rowId);
      if (!row || document.getElementById(statusId)) return;
      const status = document.createElement('p');
      status.id = statusId;
      status.className = 'settings-link-status';
      status.setAttribute('role', 'status');
      if (rowId === 'btn-add-recovery-email') {
        status.textContent = 'ใช้อีเมลสำหรับกู้คืนบัญชีเมื่อจำรหัสผ่านไม่ได้';
        status.style.display = 'none';
      }
      row.after(status);
    });
    const icons = {
      'hgi-camera-01': '<path d="M3 7h5l2-3h4l2 3h5v13H3z"/><circle cx="12" cy="13" r="4"/>',
      'hgi-mail-01': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
      'hgi-sun-03': '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
      'hgi-moon-02': '<path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11z"/>',
      'hgi-square-lock-02': '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
      'hgi-message-01': '<path d="M21 11a9 9 0 0 1-9 9H4l2-4a9 9 0 1 1 15-5z"/>',
      'hgi-arrow-right-01': '<path d="m9 6 6 6-6 6"/>',
      'hgi-delete-02': '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
      'hgi-logout-03': '<path d="M10 4H4v16h6m4-13 5 5-5 5m-6-5h11"/>'
    };
    screen.querySelectorAll('i.hgi-stroke').forEach(old => {
      const key = Object.keys(icons).find(key => old.classList.contains(key));
      if (!key) return;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '1.8');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      svg.setAttribute('aria-hidden', 'true');
      if (old.classList.contains('settings-row-arrow')) svg.classList.add('settings-row-arrow');
      svg.innerHTML = icons[key];
      old.replaceWith(svg);
    });
    const hero = document.createElement('div');
    hero.className = 'settings-profile-hero';
    const flight = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    flight.setAttribute('class', 'settings-profile-flight');
    flight.setAttribute('viewBox', '0 0 390 148');
    flight.setAttribute('aria-hidden', 'true');
    flight.innerHTML = '<path d="M0 151C65 42 148 99 120 118S95 66 255 69" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="6 7"/><g transform="translate(238 36) rotate(-12)"><path fill="white" d="M0 24L106 0 43 71 34 42Z"/><path fill="#6cc6af" d="M34 42L106 0 30 63Z"/><path fill="#269e84" d="M30 63L43 51 35 40Z"/></g><path fill="#ffaf35" d="M195 17l4 11 11 4-11 4-4 11-4-11-11-4 11-4zM330 91l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/><circle cx="155" cy="55" r="5" fill="white"/>';
    const identity = document.createElement('div');
    identity.className = 'settings-profile-identity';
    name.removeAttribute('style');
    identity.append(name, email);
    const initial = document.createElement('span');
    initial.className = 'settings-avatar-initial';
    initial.setAttribute('aria-hidden', 'true');
    wrap.append(initial);
    wrap.setAttribute('role', 'button');
    wrap.setAttribute('tabindex', '0');
    wrap.setAttribute('aria-label', 'เปลี่ยนรูปประจำตัว');
    wrap.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        wrap.click();
      }
    });
    hero.append(flight, wrap, identity);
    card.prepend(hero);
    function updateAvatarPresentation() {
      const src = avatar.getAttribute('src') || '';
      const hasPhoto = Boolean(src && !/(^|\/)logo\.png(?:[?#]|$)/i.test(src));
      wrap.classList.toggle('has-profile-photo', hasPhoto);
      const display = name.textContent.trim().replace(/^ครู\s*/, '') || name.textContent.trim() || 'ค';
      const grapheme = typeof Intl.Segmenter === 'function'
        ? new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(display)[Symbol.iterator]().next().value.segment
        : Array.from(display)[0];
      initial.textContent = grapheme.replace(/\p{M}/gu, '') || grapheme;
    }
    updateAvatarPresentation();
    const observer = new MutationObserver(updateAvatarPresentation);
    observer.observe(avatar, { attributes: true, attributeFilter: ['src'] });
    observer.observe(name, { childList: true, characterData: true, subtree: true });

    const brand = document.createElement('div');
    brand.className = 'settings-mobile-brand';
    brand.setAttribute('role', 'img');
    brand.setAttribute('aria-label', 'ClassKru');
    brand.innerHTML = '<i></i><b></b>';
    stack.prepend(brand);
    const sections = Array.from(stack.querySelectorAll(':scope > .settings-section'));
    if (sections.length === 5) {
      ['profile', 'display', 'security', 'data', 'logout'].forEach((section, index) => {
        sections[index].classList.add('settings-' + section + '-section');
      });
      const footer = document.createElement('div');
      footer.className = 'settings-profile-footer';
      sections[3].before(footer);
      footer.append(sections[3], sections[4]);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initProfilePresentation);
  else initProfilePresentation();
})();
