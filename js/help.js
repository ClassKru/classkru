const HELP_DETAILS = {
  'getting-started': {
    icon: 'hgi-book-02', title: 'เริ่มต้นใช้งาน ClassKru', intro: 'ตั้งค่าครั้งแรกให้พร้อมเช็กชื่อได้ในไม่กี่ขั้นตอน',
    steps: [['01', 'สร้างห้องเรียน', 'เพิ่มรายวิชา ห้องเรียน และข้อมูลพื้นฐานที่ต้องใช้'], ['02', 'เพิ่มรายชื่อนักเรียน', 'เพิ่มทีละคน หรือนำเข้ารายชื่อจากไฟล์ Excel/CSV'], ['03', 'เริ่มเช็กชื่อ', 'เลือกคาบเรียน แล้วแตะหรือปัดเพื่อบันทึกการเข้าเรียน']]
  },
  report: { icon: 'hgi-alert-02', title: 'แจ้งปัญหา', intro: 'ช่วยบอกเราให้ละเอียดที่สุด เพื่อให้ทีมงานตรวจสอบได้เร็วขึ้น', tips: ['หน้าหรือฟีเจอร์ที่พบปัญหา', 'ขั้นตอนที่ทำก่อนเกิดปัญหา', 'ภาพหน้าจอ หรือข้อความแจ้งเตือนที่พบ'] },
  feature: { icon: 'hgi-bulb', title: 'ความคิดเห็นสำหรับการพัฒนาหรือการแก้ไข', intro: 'บอกความคิดเห็น ไอเดีย หรือปัญหาจากการใช้งานจริง เพื่อช่วยให้ทีมงานพัฒนา ClassKru ได้ตรงจุด', tips: ['สิ่งที่อยากให้พัฒนาเพิ่มเติม', 'ปัญหาหรือขั้นตอนที่อยากให้แก้ไข', 'ตัวอย่างการใช้งานที่คุณอยากเห็น'] },
  contact: { icon: 'hgi-message-02', title: 'ติดต่อทีมงานผ่าน LINE', intro: 'ใช้สำหรับสอบถาม แจ้งปัญหา หรือให้ทีมงานช่วยแนะนำการใช้งานเบื้องต้น', tips: ['พิมพ์คำถามหรือรายละเอียดที่ต้องการให้ช่วย', 'แนบภาพหน้าจอได้เมื่อจำเป็น', 'เริ่มใช้งาน ClassKru ได้จากระบบโดยตรง ไม่จำเป็นต้องติดต่อ LINE ก่อน'] }
};

const PUBLIC_HELP_DETAILS = {
  'getting-started': { title: 'เริ่มต้นใช้งาน ClassKru', intro: 'เริ่มจากสร้างห้องเรียน เพิ่มรายชื่อ แล้วเช็กชื่อได้ทันที', items: ['สมัครบัญชีหรือเข้าสู่ระบบ', 'สร้างห้องเรียนและเพิ่มรายชื่อนักเรียน', 'เลือกคาบเรียนเพื่อเริ่มเช็กชื่อ'], link: { href: 'guide.html', label: 'อ่านคู่มือทีละขั้นพร้อมภาพประกอบ' } },
  account: { title: 'บัญชีและรหัสผ่าน', intro: 'จัดการการเข้าสู่ระบบได้ง่าย ๆ จากหน้า Login', items: ['สมัครใหม่ด้วยอีเมล หรือดำเนินการต่อด้วย Google', 'กรอกอีเมลแล้วกด “ลืมรหัสผ่าน?” เพื่อรับลิงก์ตั้งรหัสใหม่', 'หากไม่พบอีเมล ลองตรวจสอบโฟลเดอร์จดหมายขยะ'] },
  report: { title: 'แจ้งปัญหา', intro: 'รายละเอียดที่ครบช่วยให้ทีมงานตรวจสอบและตอบกลับได้เร็วขึ้น', items: ['ชื่อหน้าหรือฟีเจอร์ที่พบปัญหา', 'ขั้นตอนก่อนเกิดปัญหา', 'ภาพหน้าจอหรือข้อความแจ้งเตือน'] },
  contact: { title: 'ติดต่อทีมงานผ่าน LINE', intro: 'มีคำถามก่อนเริ่มใช้งาน หรืออยากให้ทีมงานช่วยแนะนำเบื้องต้น ทัก LINE ได้เลย', items: ['บอกสิ่งที่ต้องการให้ช่วยอย่างสั้น ๆ', 'แนบภาพหน้าจอได้เมื่อจำเป็น', 'LINE เป็นช่องทางติดต่อทีมงาน ไม่ใช่ขั้นตอนบังคับในการใช้งานระบบ'] }
};

function openClassKruLine(topic) {
  if (typeof openHelpLine === 'function') {
    openHelpLine(topic);
    return;
  }
  const message = encodeURIComponent(`#${topic}`);
  window.open(`https://line.me/R/oaMessage/%40731idhsu/?${message}`, '_blank', 'noopener');
}

function showPublicHelp() {
  const login = document.getElementById('login-content');
  const help = document.getElementById('public-help-view');
  if (!login || !help) return;
  login.style.display = 'none';
  help.style.display = 'block';
  history.replaceState(null, '', '#help-public');
  const fab = document.getElementById('help-fab');
  if (fab) fab.style.display = 'none';
}

function closePublicHelp() {
  const login = document.getElementById('login-content');
  const help = document.getElementById('public-help-view');
  if (!login || !help) return;
  help.style.display = 'none';
  login.style.display = 'flex';
  history.replaceState(null, '', window.location.pathname + window.location.search);
  const fab = document.getElementById('help-fab');
  if (fab) fab.style.display = 'flex';
}

function openPublicHelpDetail(key) {
  const item = PUBLIC_HELP_DETAILS[key];
  const hub = document.getElementById('public-help-hub');
  const detail = document.getElementById('public-help-detail');
  if (!item || !hub || !detail) return;
  hub.style.display = 'none';
  const action = key === 'contact' || key === 'report'
    ? `<button class="btn btn-primary" type="button" onclick="openClassKruLine('${key === 'report' ? 'แจ้งปัญหา' : 'ติดต่อเรา'}')"><i class="hgi-stroke hgi-message-02"></i> ติดต่อผ่าน LINE</button><button class="btn" type="button" onclick="closePublicHelp();document.getElementById('login-email')?.focus();">เข้าสู่ระบบ</button>`
    : `${item.link ? `<a class="btn btn-primary" href="${item.link.href}"><i class="hgi-stroke hgi-book-open-01"></i> ${item.link.label}</a>` : ''}<button class="btn${item.link ? '' : ' btn-primary'}" type="button" onclick="closePublicHelp();document.getElementById('login-email')?.focus();"><i class="hgi-stroke hgi-login-03"></i> กลับไปเข้าสู่ระบบ</button>`;
  detail.innerHTML = `<button class="help-back" type="button" onclick="renderPublicHelpHub()"><i class="hgi-stroke hgi-arrow-left-01"></i> กลับศูนย์ช่วยเหลือ</button><div class="help-detail-heading"><span class="help-category-icon tint-green"><i class="hgi-stroke hgi-help-circle"></i></span><div><span class="help-eyebrow">ClassKru Help Center</span><h3>${item.title}</h3><p>${item.intro}</p></div></div><div class="help-tip-box"><strong>สิ่งที่ควรรู้</strong><ul>${item.items.map(item => `<li>${item}</li>`).join('')}</ul></div><div class="help-detail-actions">${action}</div>`;
  detail.style.display = 'block';
}

function renderPublicHelpHub() {
  const hub = document.getElementById('public-help-hub');
  const detail = document.getElementById('public-help-detail');
  if (hub) hub.style.display = 'block';
  if (detail) { detail.style.display = 'none'; detail.innerHTML = ''; }
}

document.addEventListener('DOMContentLoaded', () => {
  if (location.hash === '#help-public' && document.getElementById('login-overlay')) showPublicHelp();
});

function refreshGuideCompletionState() {
  const completed = (appState.onboarding && appState.onboarding.guidesCompleted) || {};
  document.querySelectorAll('[data-guide-key]').forEach(card => {
    const key = card.dataset.guideKey;
    const done = !!completed[key];
    card.classList.toggle('is-completed', done);
    let status = card.querySelector('.ck-help-tour-status');
    if (!status) {
      const copy = card.querySelector('span:nth-child(2)');
      if (!copy) return;
      status = document.createElement('span');
      status.className = 'ck-help-tour-status';
      copy.append(status);
    }
    status.innerHTML = '<i class="hgi-stroke hgi-checkmark-circle-02"></i> ดูแล้ว';
  });
}

function renderHelpHub() {
  const hub = document.getElementById('help-hub-view');
  const detail = document.getElementById('help-detail-view');
  if (hub) hub.style.display = 'block';
  if (detail) { detail.style.display = 'none'; detail.innerHTML = ''; }
  refreshGuideCompletionState();
}

function openHelpDetail(key) {
  const item = HELP_DETAILS[key];
  const hub = document.getElementById('help-hub-view');
  const detail = document.getElementById('help-detail-view');
  if (!item || !hub || !detail) return;
  hub.style.display = 'none';
  const action = key === 'report'
    ? `<button class="btn btn-primary" type="button" onclick="openIssueReportForm('issue')"><i class="hgi-stroke hgi-alert-02"></i> เปิดแบบฟอร์มแจ้งปัญหา</button><button class="btn" type="button" onclick="openClassKruLine('${item.title}')"><i class="hgi-stroke hgi-message-02"></i> ติดต่อผ่าน LINE</button>`
    : key === 'feature'
      ? `<button class="btn btn-primary" type="button" onclick="openIssueReportForm('feature')"><i class="hgi-stroke hgi-bulb"></i> ส่งความคิดเห็น</button>`
      : `<button class="btn btn-primary" type="button" onclick="openClassKruLine('${item.title}')"><i class="hgi-stroke hgi-message-02"></i> ติดต่อผ่าน LINE</button>`;
  detail.innerHTML = `<button class="help-back" onclick="renderHelpHub()"><i class="hgi-stroke hgi-arrow-left-01"></i> กลับศูนย์ช่วยเหลือ</button><div class="help-detail-heading"><span class="help-category-icon tint-green"><i class="hgi-stroke ${item.icon}"></i></span><div><span class="help-eyebrow">Help Center</span><h3>${item.title}</h3><p>${item.intro}</p></div></div>${item.steps ? `<div class="help-step-list">${item.steps.map(s => `<div class="help-step"><b>${s[0]}</b><div><strong>${s[1]}</strong><p>${s[2]}</p></div></div>`).join('')}</div>` : `<div class="help-tip-box"><strong>รายละเอียดที่ช่วยให้เราดูแลได้ไวขึ้น</strong><ul>${item.tips.map(t => `<li>${t}</li>`).join('')}</ul></div>`}<div class="help-detail-actions">${action}</div>`;
  detail.style.display = 'block';
  detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

let issueReportTrigger = null;

function ensureIssueReportModal() {
  let modal = document.getElementById('issue-report-modal');
  if (modal) return modal;
  modal = document.createElement('div');
  modal.id = 'issue-report-modal';
  modal.className = 'issue-report-modal';
  modal.hidden = true;
  modal.innerHTML = `<section class="issue-report-card" role="dialog" aria-modal="true" aria-labelledby="issue-report-title"><header><div><span id="issue-report-eyebrow" class="help-eyebrow">REPORT TO CLASSKRU</span><h2 id="issue-report-title">แจ้งปัญหา</h2><p id="issue-report-intro" class="issue-report-intro"></p></div><button class="issue-report-close" type="button" aria-label="ปิดแบบฟอร์ม">×</button></header><form id="issue-report-form"><input type="hidden" name="category" value="issue"><label>รายละเอียด<textarea name="message" minlength="5" maxlength="4000" rows="8" required placeholder="พิมพ์รายละเอียดปัญหาที่พบ…"></textarea></label><div class="issue-report-actions"><button class="btn" type="button" data-close-report>ยกเลิก</button><button class="btn btn-primary" type="submit" disabled>ส่ง</button></div><p id="issue-report-status" class="issue-report-status" role="status" aria-live="polite"></p></form></section>`;
  document.body.append(modal);
  modal.querySelector('.issue-report-close').addEventListener('click', closeIssueReportForm);
  modal.querySelector('[data-close-report]').addEventListener('click', closeIssueReportForm);
  modal.addEventListener('click', event => { if (event.target === modal) closeIssueReportForm(); });
  modal.querySelector('form').addEventListener('submit', submitIssueReport);
  return modal;
}

async function openIssueReportForm(category = 'issue') {
  issueReportTrigger = document.activeElement;
  const modal = ensureIssueReportModal();
  const form = modal.querySelector('form');
  const message = form.querySelector('[name="message"]');
  const submit = form.querySelector('[type="submit"]');
  const status = modal.querySelector('#issue-report-status');
  form.reset();
  const selectedCategory = category === 'feature' ? 'feature' : 'issue';
  const categoryInput = form.querySelector('[name="category"]');
  const eyebrow = modal.querySelector('#issue-report-eyebrow');
  const title = modal.querySelector('#issue-report-title');
  const intro = modal.querySelector('#issue-report-intro');
  categoryInput.value = selectedCategory;
  eyebrow.textContent = selectedCategory === 'feature' ? 'CLASSKRU FEEDBACK' : 'REPORT TO CLASSKRU';
  title.textContent = selectedCategory === 'feature' ? 'ความคิดเห็นสำหรับการพัฒนาหรือการแก้ไข' : 'แจ้งปัญหา';
  intro.textContent = selectedCategory === 'feature'
    ? 'ร่วมเสนอความคิดเห็น เพื่อช่วยพัฒนา ClassKru ให้ดียิ่งขึ้นสำหรับทุกคน'
    : 'ช่วยบอกปัญหาที่พบ เพื่อให้ทีมงานตรวจสอบและแก้ไขได้ตรงจุด';
  message.placeholder = selectedCategory === 'feature'
    ? 'พิมพ์ความคิดเห็น สิ่งที่อยากให้พัฒนา หรือปัญหาที่อยากให้แก้ไข…'
    : 'พิมพ์รายละเอียดปัญหาที่พบ…';
  submit.disabled = true;
  status.textContent = 'กำลังเตรียมแบบฟอร์ม…';
  status.className = 'issue-report-status';
  modal.hidden = false;
  message.focus();

  if (!supabaseClient) {
    status.textContent = 'ไม่สามารถเชื่อมต่อระบบรายงานได้ กรุณาลองใหม่หรือติดต่อผ่าน LINE';
    return;
  }
  const { data: authData } = await supabaseClient.auth.getUser();
  if (!authData?.user) {
    status.textContent = 'กรุณาเข้าสู่ระบบก่อนส่งรายงาน';
    return;
  }
  status.textContent = '';
  submit.disabled = false;
}

function closeIssueReportForm() {
  const modal = document.getElementById('issue-report-modal');
  if (modal) modal.hidden = true;
  if (issueReportTrigger?.focus) issueReportTrigger.focus();
}

// Shared by the report form and the update dialog. The optional ID lets a
// retry recover a response lost after insertion without creating a second row.
async function sendClassKruFeedback({ category, message, expectedUserId = null, reportId = null, pageUrl = null }) {
  const text = String(message || '').trim();
  if (!supabaseClient || !['issue', 'feature'].includes(category)
    || Array.from(text).length < 5 || Array.from(text).length > 4000) {
    throw new Error('invalid_feedback');
  }
  const { data: authData, error: authError } = await supabaseClient.auth.getUser();
  if (authError || !authData?.user?.id || (expectedUserId && authData.user.id !== expectedUserId)) {
    throw new Error('feedback_auth_required');
  }
  const payload = {
    ...(reportId ? { id: reportId } : {}),
    reporter_id: authData.user.id,
    category,
    message: text,
    page_url: String(pageUrl ?? `${location.origin}${location.pathname}${location.hash}`).slice(0, 800),
    browser_info: `${navigator.userAgent} | ${window.innerWidth}x${window.innerHeight}`.slice(0, 800),
    status: 'new'
  };
  let { error } = await supabaseClient.from('issue_reports').insert(payload);
  const categoryColumnMissing = error?.code === 'PGRST204'
    && String(error.message || '').toLowerCase().includes('category');
  if (categoryColumnMissing) {
    const fallback = { ...payload };
    delete fallback.category;
    fallback.browser_info = `${payload.browser_info} | feedback-category:${category}`.slice(0, 800);
    ({ error } = await supabaseClient.from('issue_reports').insert(fallback));
  }
  if (error?.code === '23505' && reportId) {
    // RLS permits reading only this account's reports. Confirm the exact
    // attempted report before treating a duplicate as a successful retry.
    const { data, error: readError } = await supabaseClient.from('issue_reports')
      .select('id,reporter_id,category,message').eq('id', reportId).eq('reporter_id', authData.user.id).maybeSingle();
    if (!readError && data?.id === reportId && data.reporter_id === authData.user.id
      && data.category === category && data.message === text) return;
  }
  if (error) throw new Error('feedback_submit_failed');
}

async function submitIssueReport(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('[type="submit"]');
  const status = form.querySelector('#issue-report-status');
  const values = new FormData(form);
  submit.disabled = true;
  const message = String(values.get('message') || '').trim();
  const category = values.get('category') === 'feature' ? 'feature' : 'issue';
  status.textContent = category === 'feature' ? 'กำลังส่งข้อเสนอแนะ…' : 'กำลังส่งรายงาน…';
  try {
    await sendClassKruFeedback({ category, message });
  } catch (error) {
    status.textContent = error.message === 'feedback_auth_required'
      ? 'Session หมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
      : category === 'feature' ? 'ส่งข้อเสนอแนะไม่สำเร็จ กรุณาตรวจข้อมูลแล้วลองใหม่' : 'ส่งรายงานไม่สำเร็จ กรุณาตรวจข้อมูลแล้วลองใหม่';
    submit.disabled = false;
    return;
  }
  status.textContent = category === 'feature'
    ? 'ส่งข้อเสนอแนะเรียบร้อยแล้ว ขอบคุณที่ช่วยให้ ClassKru ดีขึ้น'
    : 'ส่งรายงานเรียบร้อยแล้ว ขอบคุณที่ช่วยให้ ClassKru ดีขึ้น';
  status.classList.add('success');
  form.reset();
  setTimeout(closeIssueReportForm, 1400);
}

document.addEventListener('keydown', event => {
  const modal = document.getElementById('issue-report-modal');
  if (event.key === 'Escape' && modal && !modal.hidden) closeIssueReportForm();
});
