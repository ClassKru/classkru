'use strict';

const state = { view: 'overview', overview: null, business: null, businessAccountSort: 'registered', reports: [], billing: null, studioMedia: null, v2Media: null, v5Benchmarks: null, benchmarkPage: 1, benchmarkSelected: new Set(), ideas: { biggy: [], petchpetch: [] }, mediaModels: null, mediaCatalog: { text: [], image: [] } };
const byId = id => document.getElementById(id);
const ui = {
  loginView: byId('login-view'), consoleView: byId('console-view'), loginForm: byId('login-form'),
  password: byId('password-input'), togglePassword: byId('toggle-password'), loginButton: byId('login-button'),
  loginStatus: byId('login-status'), logout: byId('logout-button'), refresh: byId('refresh-button'),
  globalStatus: byId('global-status'), summary: byId('summary-grid'),
  recent: byId('recent-list'), lastUpdated: byId('last-updated'), reportFilters: byId('report-filters'),
  searchFilter: byId('search-filter'), categoryFilter: byId('category-filter'), statusFilter: byId('status-filter'),
  reportsCards: byId('reports-cards'), reportsEmpty: byId('reports-empty'), tableSelect: byId('table-select'),
  loadTable: byId('load-table-button'), databaseTable: byId('database-table'), modal: byId('detail-modal'),
  modalTitle: byId('detail-title'), modalContent: byId('detail-content'), closeModal: byId('close-modal')
  ,billingSummary: byId('billing-summary'), billingTable: byId('billing-table'), billingSalesTable: byId('billing-sales-table'),
  mediaModelsForm: byId('media-models-form'), mediaModelsUpdated: byId('media-models-updated'), mediaModelCatalogKind: byId('media-model-catalog-kind'), mediaModelSearch: byId('media-model-search'), mediaModelRefresh: byId('media-model-refresh'), mediaPlannerModel: byId('media-planner-model'), mediaBuilderModel: byId('media-builder-model'), mediaImageModel: byId('media-image-model'), mediaModelSave: byId('media-model-save'), mediaModelSaveStatus: byId('media-model-save-status'),
  businessSummary: byId('business-summary'), businessAvailable: byId('business-available'), businessFuture: byId('business-future'), businessUpdated: byId('business-updated'), businessAccountList: byId('business-account-list'), usageSearch: byId('usage-search'), usageFilter: byId('usage-filter'), usageList: byId('usage-list'), usageCount: byId('usage-count'), usageUpdated: byId('usage-updated'), studioMediaRows: byId('studio-media-rows'), studioMediaCount: byId('studio-media-count'), studioMediaUpdated: byId('studio-media-updated'), studioMediaRefresh: byId('studio-media-refresh'), v2MediaRows: byId('v2-media-rows'), v2MediaCount: byId('v2-media-count'), v2MediaUpdated: byId('v2-media-updated'), v2MediaRefresh: byId('v2-media-refresh'),
  benchmarkRows: byId('v5-benchmark-rows'), benchmarkSummary: byId('v5-benchmark-summary'), benchmarkCharts: byId('v5-benchmark-charts'), benchmarkFilters: byId('v5-benchmark-filters'), benchmarkUpdated: byId('v5-benchmark-updated'), benchmarkCount: byId('v5-benchmark-count'), benchmarkPage: byId('v5-benchmark-page'), benchmarkPrev: byId('v5-benchmark-prev'), benchmarkNext: byId('v5-benchmark-next'), benchmarkRefresh: byId('v5-benchmark-refresh'), benchmarkSelectPage: byId('v5-benchmark-select-page'), benchmarkReset: byId('v5-benchmark-reset')
};

const STATUS_LABELS = Object.freeze({ new: 'ใหม่', reviewing: 'กำลังตรวจสอบ', resolved: 'แก้ไขแล้ว', closed: 'ปิดรายการ' });
const CATEGORY_LABELS = Object.freeze({ issue: 'แจ้งปัญหา', feature: 'ความคิดเห็นสำหรับการพัฒนาหรือการแก้ไข' });
const DEVELOPER_LABELS = Object.freeze({ biggy: 'Biggy', petchpetch: 'PetchPetch' });

async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
    ...options
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || 'request_failed');
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function formatDate(value, includeTime = false) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('th-TH', includeTime
    ? { dateStyle: 'medium', timeStyle: 'short' }
    : { day: '2-digit', month: 'short', year: '2-digit' }).format(new Date(value));
}

function setLoginStatus(message, type = '') {
  ui.loginStatus.textContent = message;
  ui.loginStatus.className = `form-status ${type}`.trim();
}

function showLogin(message = '') {
  ui.loginView.hidden = false;
  ui.consoleView.hidden = true;
  if (message) setLoginStatus(message);
  ui.password.focus();
}

function showConsole() {
  ui.loginView.hidden = true;
  ui.consoleView.hidden = false;
  switchView('overview');
}

function statusPill(status) {
  return element('span', `status-pill status-${status}`, STATUS_LABELS[status] || status || '—');
}

function categoryPill(category) {
  const value = category === 'feature' ? 'feature' : 'issue';
  return element('span', `category-pill category-${value}`, CATEGORY_LABELS[value]);
}

function reportDetail(report) {
  ui.modalTitle.textContent = 'รายละเอียดความคิดเห็น';
  ui.modalContent.replaceChildren();
  const fields = [
    ['หมวดหมู่', CATEGORY_LABELS[report.category] || CATEGORY_LABELS.issue],
    ['สถานะ', STATUS_LABELS[report.status] || report.status],
    ['วันที่และเวลา', formatDate(report.created_at, true)],
    ['ความคิดเห็น', report.message],
    ['หน้าที่พบปัญหา', report.page_url || 'ไม่ได้ระบุ'],
    ['ข้อมูลเบราว์เซอร์', report.browser_info || 'ไม่ได้ระบุ'],
    ['Reporter ID', report.reporter_id || 'ไม่ระบุ'],
    ['Report ID', report.id]
  ];
  fields.forEach(([label, value]) => {
    const box = element('div', 'detail-field');
    box.append(element('span', '', label), element('p', '', value || '—'));
    ui.modalContent.append(box);
  });
  ui.modal.hidden = false;
  ui.closeModal.focus();
}

function rawDetail(title, row) {
  ui.modalTitle.textContent = title;
  ui.modalContent.replaceChildren();
  const box = element('div', 'detail-field');
  box.append(element('span', '', 'JSON แบบอ่านอย่างเดียว'));
  const pre = element('pre', '', JSON.stringify(row, null, 2));
  box.append(pre);
  ui.modalContent.append(box);
  ui.modal.hidden = false;
  ui.closeModal.focus();
}

function renderOverview(data) {
  state.overview = data;
  ui.summary.replaceChildren();
  const cards = [
    ['ทั้งหมด', data.total || 0, 'total'],
    ['แจ้งปัญหา', data.categories?.issue || 0, 'issue'], ['ความคิดเห็นสำหรับการพัฒนาหรือการแก้ไข', data.categories?.feature || 0, 'feature'],
    ['ใหม่', data.statuses?.new || 0, 'new'],
    ['กำลังตรวจสอบ', data.statuses?.reviewing || 0, 'reviewing'], ['แก้ไขแล้ว', data.statuses?.resolved || 0, 'resolved'],
    ['ปิดรายการ', data.statuses?.closed || 0, 'closed']
  ];
  cards.forEach(([label, value, type]) => {
    const card = element('article', `summary-card ${type}`);
    card.append(element('span', '', label), element('strong', '', value));
    ui.summary.append(card);
  });

  ui.recent.replaceChildren();
  (data.recent || []).forEach(report => {
    const button = element('button', 'recent-item');
    button.type = 'button';
    button.append(element('span', 'recent-date', formatDate(report.created_at)));
    const copy = element('span');
    copy.append(element('strong', '', report.message), element('small', '', formatDate(report.created_at, true)));
    const badges = element('span', 'recent-badges');
    badges.append(categoryPill(report.category), statusPill(report.status));
    button.append(copy, badges);
    button.addEventListener('click', () => reportDetail(report));
    ui.recent.append(button);
  });
  if (!(data.recent || []).length) ui.recent.append(element('p', 'database-note', 'ยังไม่มีความคิดเห็น'));
  ui.lastUpdated.textContent = `อัปเดต ${formatDate(new Date().toISOString(), true)}`;
}

async function loadOverview() {
  ui.globalStatus.textContent = 'กำลังโหลดข้อมูลจากฐานข้อมูล…';
  try {
    const data = await request('/api/dev/data?resource=overview');
    renderOverview(data);
    ui.globalStatus.textContent = '';
  } catch (error) {
    handleDataError(error);
  }
}

function renderReports(data) {
  state.reports = data.rows || [];
  ui.reportsCards.replaceChildren();
  state.reports.forEach(report => {
    const card = element('article', 'feedback-card');
    const header = element('header', 'feedback-card-header');
    const date = element('time', 'feedback-card-time', formatDate(report.created_at, true));
    date.dateTime = report.created_at;
    const badges = element('span', 'feedback-card-badges');
    badges.append(categoryPill(report.category), statusPill(report.status));
    header.append(date, badges);
    const message = element('p', 'feedback-card-message', report.message);
    const footer = element('footer', 'feedback-card-footer');
    footer.append(element('span', '', report.page_url || 'ไม่ระบุหน้า'));
    const button = element('button', 'row-button', 'ดูรายละเอียด');
    button.type = 'button';
    button.addEventListener('click', () => reportDetail(report));
    footer.append(button);
    card.append(header, message, footer);
    ui.reportsCards.append(card);
  });
  ui.reportsEmpty.hidden = state.reports.length > 0;
}

async function loadReports() {
  ui.globalStatus.textContent = 'กำลังโหลดรายงาน…';
  const params = new URLSearchParams({ resource: 'reports' });
  if (ui.searchFilter.value.trim()) params.set('q', ui.searchFilter.value.trim());
  if (ui.categoryFilter.value) params.set('category', ui.categoryFilter.value);
  if (ui.statusFilter.value) params.set('status', ui.statusFilter.value);
  try {
    renderReports(await request(`/api/dev/data?${params}`));
    ui.globalStatus.textContent = '';
  } catch (error) {
    handleDataError(error);
  }
}

function renderIdeas(owner, data) {
  state.ideas[owner] = data.rows || [];
  const list = byId(`ideas-list-${owner}`);
  list.replaceChildren();
  state.ideas[owner].forEach(idea => {
    const card = element('article', `idea-card${idea.is_completed ? ' is-completed' : ''}`);
    const header = element('header', 'idea-card-header');
    const time = element('time', 'idea-card-time', formatDate(idea.created_at, true));
    time.dateTime = idea.created_at;
    const completed = element('label', 'idea-complete-control');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = Boolean(idea.is_completed);
    checkbox.dataset.ideaComplete = idea.id;
    checkbox.dataset.owner = owner;
    completed.append(checkbox, document.createTextNode(' ทำเสร็จแล้ว'));
    header.append(time, completed);
    card.append(header, element('p', 'idea-card-text', idea.idea_text));

    const comments = element('section', 'idea-comments');
    comments.append(element('h3', '', `คอมเมนต์ (${(idea.comments || []).length})`));
    const commentList = element('div', 'idea-comment-list');
    (idea.comments || []).forEach(comment => {
      const item = element('article', 'idea-comment');
      const meta = element('div', 'idea-comment-meta');
      meta.append(element('strong', '', DEVELOPER_LABELS[comment.author] || comment.author), element('time', '', formatDate(comment.created_at, true)));
      item.append(meta, element('p', '', comment.comment_text));
      commentList.append(item);
    });
    if (!(idea.comments || []).length) commentList.append(element('p', 'idea-comment-empty', 'ยังไม่มีคอมเมนต์'));
    comments.append(commentList);

    const form = element('form', 'idea-comment-form');
    form.dataset.commentForm = idea.id;
    form.dataset.owner = owner;
    const authorLabel = element('label', '', 'ผู้คอมเมนต์');
    const author = document.createElement('select');
    author.name = 'author';
    Object.entries(DEVELOPER_LABELS).forEach(([value, label]) => {
      const option = element('option', '', label);
      option.value = value;
      author.append(option);
    });
    author.value = owner === 'biggy' ? 'petchpetch' : 'biggy';
    authorLabel.append(author);
    const commentLabel = element('label', '', 'ข้อความ');
    const input = document.createElement('textarea');
    input.name = 'commentText';
    input.rows = 2;
    input.maxLength = 2000;
    input.minLength = 5;
    input.required = true;
    input.placeholder = 'แสดงความคิดเห็นหรือช่วยต่อยอดไอเดีย… (อย่างน้อย 5 ตัวอักษร)';
    commentLabel.append(input);
    const submit = element('button', 'secondary-button', 'ส่งคอมเมนต์');
    submit.type = 'submit';
    form.append(authorLabel, commentLabel, submit);
    comments.append(form);
    card.append(comments);
    list.append(card);
  });
  if (!state.ideas[owner].length) list.append(element('div', 'empty-state', 'ยังไม่มีไอเดีย เริ่มจดบันทึกใบแรกได้เลย'));
}

async function loadIdeas(owner) {
  ui.globalStatus.textContent = `กำลังโหลดไอเดียของ ${DEVELOPER_LABELS[owner]}…`;
  try {
    renderIdeas(owner, await request(`/api/dev/ideas?owner=${encodeURIComponent(owner)}`));
    ui.globalStatus.textContent = '';
  } catch (error) {
    handleDataError(error);
  }
}

async function saveIdea(form) {
  const owner = form.dataset.ideaForm;
  const textarea = form.querySelector('textarea');
  const ideaText = textarea.value.trim();
  if (!ideaText) return;
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    await request('/api/dev/ideas', { method: 'POST', body: JSON.stringify({ action: 'idea', owner, ideaText }) });
    textarea.value = '';
    await loadIdeas(owner);
  } catch (error) {
    handleDataError(error);
  } finally {
    button.disabled = false;
  }
}

async function saveComment(form) {
  const owner = form.dataset.owner;
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    await request('/api/dev/ideas', {
      method: 'POST',
      body: JSON.stringify({ action: 'comment', ideaId: form.dataset.commentForm, author: form.elements.author.value, commentText: form.elements.commentText.value.trim() })
    });
    await loadIdeas(owner);
  } catch (error) {
    handleDataError(error);
  } finally {
    button.disabled = false;
  }
}

async function toggleIdea(checkbox) {
  checkbox.disabled = true;
  try {
    await request('/api/dev/ideas', {
      method: 'PATCH',
      body: JSON.stringify({ action: 'complete', ideaId: checkbox.dataset.ideaComplete, completed: checkbox.checked })
    });
    await loadIdeas(checkbox.dataset.owner);
  } catch (error) {
    checkbox.checked = !checkbox.checked;
    handleDataError(error);
  } finally {
    checkbox.disabled = false;
  }
}

function renderDatabase(data) {
  ui.databaseTable.replaceChildren();
  if (!data.rows?.length) {
    ui.databaseTable.append(element('div', 'empty-state', 'ตารางนี้ยังไม่มีข้อมูล'));
    return;
  }
  const columns = Object.keys(data.rows[0]);
  const table = document.createElement('table');
  const head = document.createElement('thead');
  const headRow = document.createElement('tr');
  columns.forEach(column => headRow.append(element('th', '', column)));
  headRow.append(element('th', '', 'รายละเอียด'));
  head.append(headRow);
  const body = document.createElement('tbody');
  data.rows.forEach(rowData => {
    const row = document.createElement('tr');
    columns.forEach(column => {
      const value = typeof rowData[column] === 'object' ? JSON.stringify(rowData[column]) : rowData[column];
      row.append(element('td', '', value === null || value === undefined ? '—' : value));
    });
    const action = document.createElement('td');
    const button = element('button', 'row-button', 'JSON');
    button.type = 'button';
    button.addEventListener('click', () => rawDetail(`${data.table} · รายการ`, rowData));
    action.append(button);
    row.append(action);
    body.append(row);
  });
  table.append(head, body);
  ui.databaseTable.append(table);
}

async function loadDatabase() {
  ui.globalStatus.textContent = 'กำลังโหลดตารางแบบอ่านอย่างเดียว…';
  try {
    const table = encodeURIComponent(ui.tableSelect.value);
    renderDatabase(await request(`/api/dev/data?resource=table&table=${table}`));
    ui.globalStatus.textContent = '';
  } catch (error) {
    handleDataError(error);
  }
}

function renderBilling(data) {
  state.billing = data;
  ui.billingSummary.replaceChildren();
  const paidAmount = (Number(data.paidAmountSatang || 0) / 100).toLocaleString('th-TH', { minimumFractionDigits: 2 });
  [['บัญชีครูทั้งหมด', data.totalTeachers], ['ใช้งานได้', data.activeTeachers], ['หมดอายุ', data.expiredTeachers], ['รายการชำระสำเร็จ', data.paidOrders], ['ยอดขายรวม', `${paidAmount} บาท`]].forEach(([label, value]) => {
    const card = element('article', 'summary-card');
    card.append(element('span', 'summary-card-label', label), element('strong', 'summary-card-value', value || 0));
    ui.billingSummary.append(card);
  });
  ui.billingSalesTable.replaceChildren();
  const teachersById = new Map((data.rows || []).map(item => [item.teacher_id, item.email]));
  if (!data.orders?.length) ui.billingSalesTable.append(element('div', 'empty-state', 'ยังไม่มีรายการชำระเงิน'));
  else {
    const salesTable = document.createElement('table');
    const salesHead = document.createElement('thead');
    const salesHeader = document.createElement('tr');
    ['วันที่', 'อีเมลครู', 'แพ็กเกจ', 'จำนวนเงิน', 'สถานะ', 'ช่องทาง'].forEach(label => salesHeader.append(element('th', '', label)));
    salesHead.append(salesHeader);
    const salesBody = document.createElement('tbody');
    data.orders.forEach(item => {
      const tr = document.createElement('tr');
      const amount = (Number(item.amount_satang || 0) / 100).toLocaleString('th-TH', { minimumFractionDigits: 2 });
      [formatDate(item.created_at, true), teachersById.get(item.teacher_id) || item.teacher_id || '—', item.plan_id || '—', `${amount} บาท`, item.status || '—', item.gateway || '—'].forEach(value => tr.append(element('td', '', value)));
      salesBody.append(tr);
    });
    salesTable.append(salesHead, salesBody); ui.billingSalesTable.append(salesTable);
  }
  ui.billingTable.replaceChildren();
  if (!data.rows?.length) { ui.billingTable.append(element('div', 'empty-state', 'ยังไม่มีข้อมูลสมาชิก')); return; }
  const table = document.createElement('table');
  const head = document.createElement('thead');
  const row = document.createElement('tr');
  ['อีเมล', 'สถานะ', 'วันหมดอายุ', 'อัปเดตล่าสุด'].forEach(label => row.append(element('th', '', label)));
  head.append(row);
  const body = document.createElement('tbody');
  data.rows.forEach(item => {
    const tr = document.createElement('tr');
    [item.email, item.subscription_status, formatDate(item.paid_until), formatDate(item.updated_at, true)].forEach(value => tr.append(element('td', '', value || '—')));
    body.append(tr);
  });
  table.append(head, body); ui.billingTable.append(table);
}

async function loadBilling() {
  ui.globalStatus.textContent = 'กำลังโหลดข้อมูลสมาชิก…';
  try { renderBilling(await request('/api/dev/data?resource=billing')); ui.globalStatus.textContent = ''; }
  catch (error) { handleDataError(error); }
}

function setMediaModelStatus(message, type = '') {
  ui.mediaModelSaveStatus.textContent = message;
  ui.mediaModelSaveStatus.className = type;
}

function modelLabel(model) {
  const prices = model.prompt_price || model.completion_price ? ` · $${model.prompt_price || '0'}/$${model.completion_price || '0'} ต่อ token` : '';
  return `${model.name} — ${model.id}${prices}`;
}

function populateModelSelect(select, models, selectedId) {
  select.replaceChildren();
  const matched = models.some(model => model.id === selectedId);
  if (selectedId && !matched) select.append(new Option(`${selectedId} (ค่าปัจจุบัน — ไม่พบใน catalog)`, selectedId));
  models.forEach(model => select.append(new Option(modelLabel(model), model.id)));
  select.value = selectedId || models[0]?.id || '';
}

function renderMediaModels() {
  const settings = state.mediaModels;
  if (!settings) return;
  const query = ui.mediaModelSearch.value.trim().toLocaleLowerCase('th-TH');
  const matches = kind => state.mediaCatalog[kind].filter(model => !query || `${model.id} ${model.name} ${model.description}`.toLocaleLowerCase('th-TH').includes(query));
  populateModelSelect(ui.mediaPlannerModel, matches('text'), settings.planner_model);
  populateModelSelect(ui.mediaBuilderModel, matches('text'), settings.builder_model);
  populateModelSelect(ui.mediaImageModel, matches('image'), settings.image_model);
  ui.mediaModelsUpdated.textContent = settings.storage_ready
    ? `บันทึกล่าสุด ${formatDate(settings.updated_at, true)}`
    : 'ยังไม่พบตารางการตั้งค่า — ต้องรัน migration ก่อนบันทึก';
}

async function loadMediaCatalog(kind, force = false) {
  if (!force && state.mediaCatalog[kind].length) return;
  const data = await request(`/api/dev/media-models?resource=catalog&kind=${encodeURIComponent(kind)}`);
  state.mediaCatalog[kind] = data.models || [];
}

async function loadMediaModels() {
  ui.globalStatus.textContent = 'กำลังโหลดการตั้งค่า AI Media Studio…';
  try {
    const data = await request('/api/dev/media-models?resource=settings');
    state.mediaModels = data.settings;
    await Promise.all([loadMediaCatalog('text'), loadMediaCatalog('image')]);
    renderMediaModels();
    setMediaModelStatus(data.catalog_configured ? '' : 'ยังไม่พบ OpenRouter key สำหรับโหลด catalog', data.catalog_configured ? '' : 'error');
    ui.globalStatus.textContent = '';
  } catch (error) {
    handleDataError(error);
    setMediaModelStatus('โหลดโมเดลไม่สำเร็จ กรุณาตรวจ OpenRouter key และ migration', 'error');
  }
}

async function refreshMediaCatalog() {
  const kind = ui.mediaModelCatalogKind.value;
  ui.mediaModelRefresh.disabled = true;
  setMediaModelStatus(`กำลังโหลดโมเดล${kind === 'image' ? 'สร้างภาพ' : 'ข้อความ'}…`);
  try {
    await loadMediaCatalog(kind, true);
    renderMediaModels();
    setMediaModelStatus(`โหลดรายการ ${state.mediaCatalog[kind].length} โมเดลแล้ว`, 'success');
  } catch (error) {
    handleDataError(error);
    setMediaModelStatus('โหลดรายการโมเดลไม่สำเร็จ', 'error');
  } finally {
    ui.mediaModelRefresh.disabled = false;
  }
}

async function saveMediaModels(event) {
  event.preventDefault();
  const payload = { action: 'save', planner_model: ui.mediaPlannerModel.value, builder_model: ui.mediaBuilderModel.value, image_model: ui.mediaImageModel.value };
  if (!payload.planner_model || !payload.builder_model || !payload.image_model) return setMediaModelStatus('กรุณาเลือกโมเดลให้ครบ', 'error');
  ui.mediaModelSave.disabled = true;
  setMediaModelStatus('กำลังบันทึก…');
  try {
    const data = await request('/api/dev/media-models', { method: 'POST', body: JSON.stringify(payload) });
    state.mediaModels = data.settings;
    renderMediaModels();
    setMediaModelStatus('บันทึกแล้ว · งานใหม่จะใช้โมเดลที่เลือกทันที', 'success');
  } catch (error) {
    if (error.status === 401) return handleDataError(error);
    setMediaModelStatus(error.payload?.error === 'model_not_supported_for_task' ? 'โมเดลนี้ไม่รองรับประเภทงานที่เลือก' : 'บันทึกไม่สำเร็จ กรุณาตรวจ migration และรายการโมเดล', 'error');
  } finally {
    ui.mediaModelSave.disabled = false;
  }
}
function renderBusiness(data) {
  state.business = data;
  const accounts = data.accounts || {};
  const payments = data.payments || {};
  const paidAmount = (Number(payments.paidAmountSatang || 0) / 100).toLocaleString('th-TH', { minimumFractionDigits: 2 });
  ui.businessSummary.replaceChildren();
  [
    ['บัญชีทั้งหมด', accounts.total, 'business-total'],
    ['มีห้องเรียนแล้ว', accounts.activated, 'business-active'],
    ['บันทึกงานวันนี้', accounts.recordedToday, 'business-active'],
    ['บันทึกงานใน 7 วัน', accounts.recorded7d, 'business-active'],
    ['บันทึกงานใน 30 วัน', accounts.recorded30d, 'business-active'],
    ['บัญชีทดลอง', accounts.trial, 'business-trial'],
    ['บัญชีที่จ่ายเงินแล้ว', accounts.paid, 'business-paid'],
    ['ยอดชำระสำเร็จ', `${paidAmount} บาท`, 'business-revenue']
  ].forEach(([label, value, type]) => {
    const card = element('article', `summary-card ${type}`);
    card.append(element('span', '', label), element('strong', '', value ?? '—'));
    ui.businessSummary.append(card);
  });
  const renderList = (target, rows, disabled = false) => {
    target.replaceChildren();
    rows.forEach(([title, detail]) => {
      const item = element('div', `business-availability-item${disabled ? ' is-disabled' : ''}`);
      item.append(element('strong', '', title), element('span', '', detail));
      target.append(item);
    });
  };
  renderList(ui.businessAvailable, [
    ['บัญชีผู้ใช้', 'จำนวนจาก teacher_profiles'],
    ['มีห้องเรียนแล้ว', `${accounts.activated ?? 0} จาก ${accounts.total ?? 0} บัญชี`],
    ['สถานะสมาชิก', `${accounts.eligible ?? 0} บัญชีสถานะปกติ · ${accounts.expired ?? 0} หมดอายุ`],
    ['คำสั่งซื้อที่ชำระแล้ว', `${payments.paidOrders || 0} รายการ`],
    ['ยอดชำระรวม', `${paidAmount} บาท`]
  ]);
  renderList(ui.businessFuture, [
    ['ออนไลน์ตอนนี้', 'ต้องเพิ่ม heartbeat หรือ session presence'],
    ['เปิดเว็บโดยไม่บันทึกงาน', 'ต้องเพิ่ม activity log'],
    ['เอกสารที่สร้าง', 'ต้องเพิ่ม document usage event'],
    ['AI token และค่าใช้จ่าย', 'ต้องเพิ่ม AI usage ledger']
  ], true);
  ui.businessUpdated.textContent = `อัปเดต ${formatDate(data.generatedAt, true)}`;
  renderBusinessAccounts();
  renderUsage();
}

function renderBusinessAccounts() {
  const rows = [...(state.business?.rows || [])];
  const sort = state.businessAccountSort;
  rows.sort((a, b) => {
    if (sort === 'classrooms') return (b.classrooms || 0) - (a.classrooms || 0) || String(a.email).localeCompare(String(b.email));
    if (sort === 'activity') return (Date.parse(b.lastRecordedAt || '') || 0) - (Date.parse(a.lastRecordedAt || '') || 0) || String(a.email).localeCompare(String(b.email));
    return (Date.parse(b.registeredAt || '') || 0) - (Date.parse(a.registeredAt || '') || 0) || String(a.email).localeCompare(String(b.email));
  });
  ui.businessAccountList.replaceChildren();
  rows.slice(0, 5).forEach(row => {
    const button = element('button', 'account-preview-item');
    button.type = 'button';
    const detail = sort === 'classrooms' ? `${row.classrooms || 0} ห้องเรียน` : sort === 'activity' ? (row.lastRecordedAt ? formatDate(row.lastRecordedAt, true) : 'ยังไม่พบงานที่บันทึก') : formatDate(row.registeredAt, true);
    button.append(element('strong', '', row.email), element('span', '', detail));
    button.addEventListener('click', () => accountDetail(row));
    ui.businessAccountList.append(button);
  });
  if (!rows.length) ui.businessAccountList.append(element('p', 'database-note', 'ยังไม่มีบัญชีผู้ใช้'));
}

function accountDetail(row) {
  ui.modalTitle.textContent = row.email || 'รายละเอียดบัญชี';
  ui.modalContent.replaceChildren();
  const classDetails = Array.isArray(row.classDetails) && row.classDetails.length
    ? row.classDetails.map(item => [item.subject || 'ไม่ระบุรายวิชา', item.gradeLevel || 'ไม่ระบุระดับชั้น', item.className].filter(Boolean).join(' · ')).join('\n')
    : 'ยังไม่มีข้อมูลรายวิชา/ระดับชั้น';
  const fields = [
    ['อีเมล', row.email],
    ['สถานะสมาชิก', row.subscriptionStatus || 'ไม่ระบุ'],
    ['สมัครเมื่อ', formatDate(row.registeredAt, true)],
    ['วันหมดอายุ', formatDate(row.paidUntil)],
    ['เคยชำระเงิน', row.hasPaid ? 'ใช่' : 'ยังไม่พบรายการชำระสำเร็จ'],
    ['จำนวนห้องเรียน', row.classrooms ?? 0],
    ['รายวิชา / ระดับชั้น', classDetails],
    ['รายการตารางสอน', row.timetableEntries ?? 0],
    ['รายการเช็กชื่อที่แก้ไขใน 30 วัน', row.attendance30d ?? 0],
    ['หัวข้อคะแนนที่แก้ไขใน 30 วัน', row.scoreItems30d ?? 0],
    ['คะแนนนักเรียนที่แก้ไขใน 30 วัน', row.studentScores30d ?? 0],
    ['งานล่าสุดที่พบ', formatDate(row.lastRecordedAt, true)],
    ['บัญชี ID', row.teacherId]
  ];
  fields.forEach(([label, value]) => {
    const box = element('div', 'detail-field');
    box.append(element('span', '', label), element('p', '', value ?? '—'));
    ui.modalContent.append(box);
  });
  ui.modal.hidden = false;
  ui.closeModal.focus();
}

function renderUsage() {
  const data = state.business;
  if (!data) return;
  const query = ui.usageSearch.value.trim().toLocaleLowerCase('th-TH');
  const filter = ui.usageFilter.value;
  const rows = (data.rows || []).filter(row => {
    if (query && !String(row.email || '').toLocaleLowerCase('th-TH').includes(query)) return false;
    if (filter === 'recorded7d') return row.recorded7d;
    if (filter === 'recorded30d') return row.recorded30d;
    if (filter === 'activated') return row.classrooms > 0;
    if (filter === 'unactivated') return row.classrooms === 0;
    if (filter === 'paid') return row.hasPaid;
    return true;
  });
  ui.usageList.replaceChildren();
  rows.forEach(row => {
    const card = element('article', 'usage-account-card');
    const main = element('div', 'usage-account-main');
    main.append(element('strong', '', row.email), element('span', '', `สถานะ ${row.subscriptionStatus || 'ไม่ระบุ'} · สมัคร ${formatDate(row.registeredAt)}`));
    const metrics = element('div', 'usage-account-metrics');
    metrics.append(
      element('span', '', `${row.classrooms} ห้องเรียน`),
      element('span', '', `เช็กชื่อ 30 วัน ${row.attendance30d}`),
      element('span', '', row.recorded7d ? 'บันทึกงานใน 7 วัน' : 'ไม่พบบันทึกงานใน 7 วัน'),
      element('span', '', row.lastRecordedAt ? `งานล่าสุด ${formatDate(row.lastRecordedAt, true)}` : 'ยังไม่พบงานที่บันทึก')
    );
    const button = element('button', 'row-button', 'รายละเอียด');
    button.type = 'button';
    button.addEventListener('click', () => accountDetail(row));
    card.append(main, metrics, button);
    ui.usageList.append(card);
  });
  if (!rows.length) ui.usageList.append(element('div', 'empty-state', 'ไม่พบบัญชีที่ตรงกับตัวกรอง'));
  ui.usageCount.textContent = `แสดง ${rows.length} จาก ${data.rows?.length || 0} บัญชี`;
  ui.usageUpdated.textContent = `อัปเดต ${formatDate(data.generatedAt, true)}`;
}

async function loadBusiness() {
  ui.globalStatus.textContent = 'กำลังโหลดภาพรวมธุรกิจ…';
  try { renderBusiness(await request('/api/dev/data?resource=business')); ui.globalStatus.textContent = ''; }
  catch (error) { handleDataError(error); }
}

function tokenCell(usage) {
  const cell = element('td', 'v2-token-cell');
  if (usage?.available === false) {
    cell.append(element('strong', '', '—'), element('small', '', 'ไม่มี usage log ย้อนหลัง'));
    return cell;
  }
  cell.append(element('strong', '', Number(usage?.tokens || 0).toLocaleString('th-TH')));
  if (usage?.unavailable) cell.append(element('small', '', `ไม่รายงาน ${usage.unavailable} ครั้ง`));
  return cell;
}

function renderStudioMedia(data) {
  state.studioMedia = data;
  ui.studioMediaRows.replaceChildren();
  const rows = data.rows || [];
  for (const row of rows) {
    const tr = document.createElement('tr');
    tr.append(element('td', 'v2-media-user', row.teacher || '—'));
    const source = element('td', 'v2-media-source', row.sourceLabel || 'ClassKru Studio');
    source.append(element('small', '', row.source === 'v5' ? 'Artifact จากคลัง V5' : 'Runtime จากคลัง V2'));
    const title = element('td', 'v2-media-title', row.title || 'สื่อการเรียนรู้');
    const version = row.versionId ? ` · Ver ${String(row.versionId).slice(0, 8)}` : '';
    title.append(element('small', '', `${formatDate(row.updatedAt, true)}${version}`));
    tr.append(source, title, tokenCell(row.chat), tokenCell(row.build));
    const runtimeCell = document.createElement('td');
    if (row.runtimeUrl) {
      const runtime = element('a', 'secondary-button v2-runtime-link', row.runtimeLabel || 'เปิด Runtime');
      runtime.href = row.runtimeUrl;
      runtime.target = '_blank';
      runtime.rel = 'noopener noreferrer';
      runtimeCell.append(runtime);
    } else runtimeCell.append(element('span', 'muted-text', 'ยังไม่ตั้งค่า Media Host'));
    tr.append(runtimeCell);
    ui.studioMediaRows.append(tr);
  }
  if (!rows.length) {
    const tr = document.createElement('tr');
    tr.append(element('td', 'empty-state', 'ยังไม่พบสื่อที่สร้างสำเร็จจาก ClassKru Studio'));
    tr.firstElementChild.colSpan = 6;
    ui.studioMediaRows.append(tr);
  }
  const sourceCounts = data.sourceCounts || {};
  const sourceSummary = `V2 ${Number(sourceCounts.v2 || 0).toLocaleString('th-TH')} · V5 ${Number(sourceCounts.v5 || 0).toLocaleString('th-TH')}`;
  ui.studioMediaCount.textContent = `พบ ${Number(data.generatedVersions || rows.length).toLocaleString('th-TH')} สื่อ · ${sourceSummary} · ${Number(data.generatedSessions || 0).toLocaleString('th-TH')} Session · ตรวจ ${Number(data.scannedTeachers || 0).toLocaleString('th-TH')} บัญชี`;
  ui.studioMediaUpdated.textContent = data.sourceErrors?.v5
    ? `อัปเดต ${formatDate(data.generatedAt, true)} · V5 ยังอ่านไม่ได้ (${data.sourceErrors.v5})`
    : `อัปเดต ${formatDate(data.generatedAt, true)}`;
}

async function loadStudioMedia() {
  ui.globalStatus.textContent = 'กำลังโหลดรายการสื่อจาก ClassKru Studio…';
  ui.studioMediaRefresh.disabled = true;
  try {
    renderStudioMedia(await request('/api/dev/data?resource=studio-media'));
    ui.globalStatus.textContent = '';
  } catch (error) {
    if (error.status === 401) handleDataError(error);
    else ui.globalStatus.textContent = error.status === 503
      ? 'ยังไม่พร้อมอ่านข้อมูล ClassKru Studio กรุณาตรวจการตั้งค่า Storage และฐานข้อมูล'
      : 'โหลดรายการสื่อจาก ClassKru Studio ไม่สำเร็จ กรุณาลองใหม่';
  } finally {
    ui.studioMediaRefresh.disabled = false;
  }
}

function metricText(value, suffix = '') {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  return `${Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })}${suffix}`;
}

function renderBenchmarkSummary(summary = {}) {
  const percent = value => value == null ? '—' : `${(Number(value) * 100).toFixed(1)}%`;
  const cost = value => value == null ? '—' : `$${Number(value).toFixed(5)}`;
  const cards = [
    ['Total Experiments', summary.totalExperiments, 'total'],
    ['Generation Success', percent(summary.generationSuccessRate), 'success'],
    ['Runtime Success', percent(summary.runtimeSuccessRate), 'runtime'],
    ['Timeout Rate', percent(summary.timeoutRate), 'timeout'],
    ['Average Generation Time', metricText(summary.averageGenerationTimeMs, ' ms'), 'time'],
    ['Average Input Tokens', metricText(summary.averageInputTokens), 'tokens'],
    ['Average Output Tokens', metricText(summary.averageOutputTokens), 'tokens'],
    ['Average API Cost', cost(summary.averageApiCost), 'cost'],
    ['Total Complete API Cost', cost(summary.totalApiCost), 'cost'],
    ['Average FPS', metricText(summary.averageFps), 'fps'],
    ['Average Visual Quality', metricText(summary.averageVisualQuality, ' / 10'), 'quality']
  ];
  ui.benchmarkSummary.replaceChildren();
  cards.forEach(([label, value, type]) => {
    const card = element('article', `summary-card benchmark-${type}`);
    card.append(element('span', '', label), element('strong', '', value ?? '—'));
    ui.benchmarkSummary.append(card);
  });
}

function svgElement(name, attributes = {}, text = null) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  if (text !== null) node.textContent = String(text);
  return node;
}

function renderBarChart(title, items, valueKey, formatter = value => metricText(value)) {
  const figure = element('figure', 'benchmark-chart');
  figure.append(element('figcaption', '', title));
  const values = (items || []).filter(item => item[valueKey] !== null && item[valueKey] !== undefined && item[valueKey] !== '').map(item => ({ ...item, value: Number(item[valueKey]) })).filter(item => Number.isFinite(item.value));
  if (!values.length) { figure.append(element('p', 'benchmark-chart-empty', 'ยังไม่มีข้อมูลที่วัดได้')); return figure; }
  const shown = values.slice(0, 8), max = Math.max(...shown.map(item => item.value), 0.000001);
  const height = 38 * shown.length + 14, svg = svgElement('svg', { viewBox: `0 0 720 ${height}`, role: 'img', 'aria-label': title });
  shown.forEach((item, index) => {
    const y = index * 38 + 20, label = String(item.title || item.stage || item.jobId || 'Experiment').slice(0, 22);
    svg.append(svgElement('text', { x: 0, y, class: 'chart-label' }, label));
    svg.append(svgElement('rect', { x: 178, y: y - 13, width: Math.max(2, 420 * item.value / max), height: 20, rx: 5, class: 'chart-bar' }));
    svg.append(svgElement('text', { x: 610, y, class: 'chart-value' }, formatter(item.value)));
    svg.append(svgElement('title', {}, `${item.title || item.stage || item.jobId || 'Experiment'} · ${formatter(item.value)}`));
  });
  figure.append(svg);
  return figure;
}

function renderScatterChart(title, rows, xKey, yKey, xLabel, yLabel) {
  const figure = element('figure', 'benchmark-chart benchmark-scatter');
  figure.append(element('figcaption', '', title));
  const values = (rows || []).filter(row => row[xKey] != null && row[yKey] != null).map(row => ({ ...row, x: Number(row[xKey]), y: Number(row[yKey]) })).filter(row => Number.isFinite(row.x) && Number.isFinite(row.y));
  if (!values.length) { figure.append(element('p', 'benchmark-chart-empty', 'ยังไม่มีข้อมูลที่วัดได้')); return figure; }
  const maxX = Math.max(...values.map(row => row.x), 1), maxY = Math.max(...values.map(row => row.y), 1);
  const svg = svgElement('svg', { viewBox: '0 0 420 220', role: 'img', 'aria-label': `${title}: ${xLabel} เทียบกับ ${yLabel}` });
  svg.append(svgElement('path', { d: 'M38 12 V182 H405', class: 'chart-axis' }));
  values.slice(0, 60).forEach(row => {
    const cx = 40 + 360 * row.x / maxX, cy = 180 - 160 * row.y / maxY;
    const circle = svgElement('circle', { cx, cy, r: 5, class: 'chart-point' });
    circle.append(svgElement('title', {}, `${row.title || row.jobId}: ${xLabel} ${metricText(row.x)}, ${yLabel} ${metricText(row.y)}`));
    svg.append(circle);
  });
  svg.append(svgElement('text', { x: 40, y: 207, class: 'chart-axis-label' }, xLabel));
  svg.append(svgElement('text', { x: 45, y: 12, class: 'chart-axis-label' }, yLabel));
  figure.append(svg);
  return figure;
}

function renderBenchmarkCharts(data = {}) {
  const rows = data.charts?.rows || [];
  const stageTokens = Object.entries(data.charts?.stageTokens || {}).filter(([, values]) => values.known > 0).map(([stage, values]) => ({ stage, title: stage, value: values.input + values.output }));
  const counts = data.charts?.statusCounts || {};
  const statuses = [
    { title: 'Generation สำเร็จ', value: counts.generation_success || 0 },
    { title: 'Generation ผิดพลาด', value: counts.generation_failure || 0 },
    { title: 'Runtime สำเร็จ', value: counts.runtime_success || 0 },
    { title: 'Runtime ผิดพลาด', value: counts.runtime_failure || 0 },
    { title: 'หมดเวลา', value: counts.runtime_timeout || 0 }
  ];
  ui.benchmarkCharts.replaceChildren(
    renderBarChart('Generation Time by Experiment', rows.map(row => ({ ...row, title: row.title, value: row.generationTimeMs })), 'value', value => metricText(value, ' ms')),
    renderBarChart('API Cost by Experiment', rows.map(row => ({ ...row, title: row.title, value: row.apiCost })), 'value', value => `$${value.toFixed(5)}`),
    renderBarChart('FPS by Experiment', rows.map(row => ({ ...row, title: row.title, value: row.averageFps })), 'value', value => metricText(value, ' FPS')),
    renderBarChart('Reported Token Usage by Stage', stageTokens, 'value', value => metricText(value, ' tokens')),
    renderScatterChart('Visual Quality vs API Cost', rows, 'apiCost', 'visualQuality', 'API Cost (USD)', 'Quality / 10'),
    renderScatterChart('Visual Quality vs Generation Time', rows, 'generationTimeMs', 'visualQuality', 'Generation Time (ms)', 'Quality / 10'),
    renderScatterChart('Runtime Complexity vs Performance', rows, 'drawCalls', 'averageFps', 'Draw Calls', 'Average FPS'),
    renderBarChart('Success and Failure Distribution', statuses, 'value')
  );
}

function setOptions(select, values) {
  const previous = select.value;
  select.replaceChildren(new Option('ทั้งหมด', ''));
  (values || []).forEach(value => select.add(new Option(value, value)));
  if ([...select.options].some(option => option.value === previous)) select.value = previous;
}

function benchmarkQuery(page = state.benchmarkPage) {
  const params = new URLSearchParams({ resource: 'v5-benchmarks', page: String(page) });
  for (const [key, value] of new FormData(ui.benchmarkFilters).entries()) if (String(value).trim()) params.set(key, String(value).trim());
  return params;
}

function renderBenchmarkRows(data) {
  ui.benchmarkRows.replaceChildren();
  const rows = data.rows || [];
  if (!rows.length) {
    const tr = document.createElement('tr'); const td = element('td', 'empty-state', 'ไม่พบงานที่ตรงกับตัวกรอง');
    td.colSpan = 10; tr.append(td); ui.benchmarkRows.append(tr);
  }
  for (const row of rows) {
    const tr = document.createElement('tr');
    const selectCell = document.createElement('td'), checkbox = document.createElement('input');
    checkbox.type = 'checkbox'; checkbox.checked = state.benchmarkSelected.has(row.jobId); checkbox.setAttribute('aria-label', `เลือก ${row.title}`);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) state.benchmarkSelected.add(row.jobId); else state.benchmarkSelected.delete(row.jobId);
      updateBenchmarkExportButtons();
    });
    selectCell.append(checkbox);
    const title = element('td', 'benchmark-row-title');
    title.append(element('strong', '', row.testName || row.title), element('small', '', `${row.title} · ${formatDate(row.createdAt, true)} · ${String(row.jobId).slice(0, 8)}`));
    const measured = element('td', 'benchmark-row-metrics', `${metricText(row.metrics?.generationTimeMs, ' ms')} total · ${metricText(row.metrics?.aiCallTimeMs, ' ms')} AI · ${metricText(row.metrics?.inputTokens)} in / ${metricText(row.metrics?.outputTokens)} out · ${row.metrics?.apiCost == null ? '—' : '$' + Number(row.metrics.apiCost).toFixed(5)}`);
    const quality = element('td', 'benchmark-row-metrics', `${metricText(row.metrics?.averageFps, ' FPS')} · ${metricText(row.metrics?.visualQuality, ' / 10')}`);
    const revision = element('td', 'benchmark-row-metrics', row.creationMode === 'revision' ? `Rev ${String(row.revisionId || row.jobId).slice(0, 8)} ← ${String(row.parentRevisionId || '—').slice(0, 8)}` : row.creationMode ? 'สร้างใหม่' : '—');
    const action = document.createElement('td'), button = element('button', 'row-button', 'ดูข้อมูล');
    button.type = 'button'; button.addEventListener('click', () => void openBenchmarkDetail(row.jobId));
    action.append(button);
    tr.append(selectCell, element('td', 'v2-media-user', row.teacher || '—'), title, element('td', '', row.category || '—'), statusPill(row.generationStatus), element('td', '', row.runtimeStatus || '—'), measured, quality, revision, action);
    ui.benchmarkRows.append(tr);
  }
  const page = data.page || 1, pages = Math.max(1, Math.ceil((data.totalRows || 0) / (data.pageSize || 100)));
  const coverageNote = data.dataCoverage?.limited ? ' · รายงานข้อมูลล่าสุดสูงสุด 5,000 แถวต่อ Table' : '';
  ui.benchmarkCount.textContent = `พบ ${Number(data.totalRows || 0).toLocaleString('th-TH')} งาน · เลือก ${state.benchmarkSelected.size} งาน · แสดงหน้า ${page}${coverageNote}`;
  ui.benchmarkPage.textContent = `หน้า ${page} / ${pages}`;
  ui.benchmarkPrev.disabled = page <= 1; ui.benchmarkNext.disabled = page >= pages;
  ui.benchmarkSelectPage.checked = rows.length > 0 && rows.every(row => state.benchmarkSelected.has(row.jobId));
  ui.benchmarkSelectPage.indeterminate = rows.some(row => state.benchmarkSelected.has(row.jobId)) && !ui.benchmarkSelectPage.checked;
  updateBenchmarkExportButtons();
}

function updateBenchmarkExportButtons() {
  const selected = state.benchmarkSelected.size || (state.v5Benchmarks?.rows || []).length;
  document.querySelector('[data-benchmark-export="html"]').disabled = selected !== 1;
}

async function loadV5Benchmarks() {
  ui.globalStatus.textContent = 'กำลังโหลดข้อมูล Runtime Benchmark…';
  ui.benchmarkRefresh.disabled = true;
  try {
    const data = await request(`/api/dev/data?${benchmarkQuery().toString()}`);
    state.v5Benchmarks = data;
    renderBenchmarkSummary(data.summary);
    renderBenchmarkCharts(data);
    renderBenchmarkRows(data);
    for (const [key, values] of Object.entries(data.filters || {})) {
      const select = ui.benchmarkFilters.querySelector(`[name="${key === 'engines' ? 'engine' : key.replace(/s$/, '')}"]`);
      if (select) setOptions(select, values);
    }
    ui.benchmarkUpdated.textContent = `อัปเดต ${formatDate(data.generatedAt, true)}`;
    ui.globalStatus.textContent = '';
  } catch (error) {
    if (error.status === 401) handleDataError(error);
    else ui.globalStatus.textContent = error.status === 503
      ? 'ยังไม่พบตาราง Benchmark กรุณารัน migration 202611300001_interactive_v5_benchmark.sql'
      : 'โหลดข้อมูล V5 Benchmark ไม่สำเร็จ กรุณาตรวจการตั้งค่า Database และ Storage';
  } finally { ui.benchmarkRefresh.disabled = false; }
}

function detailField(container, label, value, pre = false) {
  const box = element('div', 'detail-field'); box.append(element('span', '', label));
  box.append(element(pre ? 'pre' : 'p', '', value == null || value === '' ? '—' : typeof value === 'string' ? value : JSON.stringify(value, null, 2)));
  container.append(box); return box;
}

function makeEvaluationForm(detail) {
  const form = element('form', 'benchmark-evaluation-form');
  form.append(element('h3', '', 'Human Evaluation · คะแนนจากผู้ทดลอง'));
  const existing = detail.evaluations?.[0]?.evaluation || {};
  const scores = [
    ['visual_quality','Visual Quality'],['modeling_3d_quality','3D Modeling Quality'],['animation_quality','Animation Quality'],
    ['interaction_quality','Interaction Quality'],['ux_ui_quality','UX/UI Quality'],['scientific_accuracy','Scientific Accuracy'],
    ['runtime_stability','Runtime Stability'],['overall_quality','Overall Quality']
  ];
  const grid = element('div', 'benchmark-score-grid');
  for (const [key, label] of scores) {
    const field = element('label', 'benchmark-score-field'); field.append(element('span', '', label));
    const select = document.createElement('select'); select.name = key; select.append(new Option('N/A', 'na'));
    for (let score = 1; score <= 10; score++) select.add(new Option(String(score), String(score)));
    const value = existing.scores?.[key]; select.value = value == null ? 'na' : String(value);
    field.append(select); grid.append(field);
  }
  form.append(grid);
  const textFields = [['strengths','สิ่งที่ทำได้ดี'],['issues','ปัญหาที่พบ'],['observed_errors','ข้อผิดพลาดที่สังเกตได้'],['improvements','สิ่งที่ต้องปรับปรุง'],['summary','สรุปผลการทดลอง']];
  const existingName = { observed_errors:'observed_errors' };
  for (const [key, label] of textFields) {
    const field = element('label', 'benchmark-evaluation-text'); field.append(element('span', '', label));
    const input = document.createElement('textarea'); input.name = existingName[key] || key; input.rows = key === 'summary' ? 3 : 2; input.maxLength = key === 'summary' ? 3000 : 2000; input.value = existing[key] || '';
    field.append(input); form.append(field);
  }
  const passField = element('label', 'benchmark-evaluation-text'); passField.append(element('span', '', 'ผ่านเกณฑ์ที่ตั้งไว้'));
  const pass = document.createElement('select'); pass.name = 'passed'; pass.append(new Option('ยังไม่ประเมิน', ''), new Option('ผ่าน', 'true'), new Option('ไม่ผ่าน', 'false')); pass.value = existing.passed === true ? 'true' : existing.passed === false ? 'false' : '';
  passField.append(pass); form.append(passField);
  const submit = element('button', 'secondary-button', 'บันทึกผลประเมิน'); submit.type = 'submit'; form.append(submit);
  form.addEventListener('submit', async event => {
    event.preventDefault(); submit.disabled = true;
    const values = Object.fromEntries(new FormData(form).entries());
    const evaluation = { scores: Object.fromEntries(scores.map(([key]) => [key, values[key] === 'na' ? null : Number(values[key])])), strengths:values.strengths, issues:values.issues, observed_errors:values.observed_errors, improvements:values.improvements, summary:values.summary, passed:values.passed === '' ? null : values.passed === 'true' };
    try {
      await request('/api/dev/data?resource=v5-evaluation', { method:'POST', body:JSON.stringify({ job_id:detail.job.jobId, evaluation }) });
      submit.textContent = 'บันทึกแล้ว';
    } catch (error) {
      submit.textContent = error.status === 401 ? 'Session หมดอายุ' : 'บันทึกไม่สำเร็จ';
      if (error.status === 401) handleDataError(error);
    } finally { submit.disabled = false; }
  });
  return form;
}

function renderBenchmarkDetail(detail) {
  const row = detail.job;
  ui.modalTitle.textContent = row.testName || row.title || 'รายละเอียด V5 Benchmark';
  ui.modalContent.replaceChildren();
  if (!detail.available) {
    detailField(ui.modalContent, 'สถานะข้อมูล', detail.notice || 'งานนี้ไม่มี Benchmark Log ย้อนหลัง');
    detailField(ui.modalContent, 'งาน', `${row.title} · ${row.teacher} · ${formatDate(row.createdAt, true)}`);
    const actions = element('div', 'benchmark-detail-actions');
    if (row.generationStatus === 'succeeded' && row.artifact?.id) {
      const preview = element('a', 'secondary-button', 'เปิด Runtime Preview'); preview.href = `/api/dev/data?resource=v5-preview&job_id=${encodeURIComponent(row.jobId)}`; preview.target = '_blank'; preview.rel = 'noopener noreferrer'; actions.append(preview);
    }
    if (detail.artifact?.html) {
      const download = element('button', 'secondary-button', 'ดาวน์โหลด Generated HTML'); download.type = 'button';
      download.addEventListener('click', () => downloadFile(`classkru-v5-${row.jobId}.html`, detail.artifact.html, 'text/html;charset=utf-8'));
      actions.append(download);
    }
    if (actions.childElementCount) ui.modalContent.append(actions);
    ui.modal.hidden = false; ui.closeModal.focus(); return;
  }
  const identity = detail.identity;
  detailField(ui.modalContent, 'Experiment Identity', {
    experiment_id:identity.experiment_id, test_name:identity.test_name, test_category:identity.test_category,
    experiment_group_id:identity.experiment_group_id, attempt_number:identity.attempt_number,
    creation_mode:identity.creation_mode, job_id:identity.job_id, media_id:identity.media_id,
    revision_id:identity.revision_id, parent_revision_id:identity.parent_revision_id,
    runtime_version:identity.runtime_version, status:identity.status,
    created_at:identity.created_at, completed_at:identity.completed_at
  }, true);
  const actionRow = element('div', 'benchmark-detail-actions');
  if (row.generationStatus === 'succeeded' && row.artifact?.id) {
    const preview = element('a', 'secondary-button', 'เปิด Runtime Preview'); preview.href = `/api/dev/data?resource=v5-preview&job_id=${encodeURIComponent(row.jobId)}`; preview.target = '_blank'; preview.rel = 'noopener noreferrer'; actionRow.append(preview);
  }
  if (detail.artifact?.html) {
    const download = element('button', 'secondary-button', 'ดาวน์โหลด Generated HTML'); download.type = 'button';
    download.addEventListener('click', () => downloadFile(`classkru-v5-${row.jobId}.html`, detail.artifact.html, 'text/html;charset=utf-8'));
    actionRow.append(download);
  }
  const groupExport = element('button', 'secondary-button', 'Export Experiment Group'); groupExport.type = 'button';
  groupExport.addEventListener('click', () => void exportExperimentGroup(identity.experiment_group_id));
  actionRow.append(groupExport); ui.modalContent.append(actionRow);
  detailField(ui.modalContent, 'Generated Artifact Metrics', {
    ...(identity.artifact_metadata || {}), html_size_bytes:row.artifact?.htmlSizeBytes ?? identity.artifact_metadata?.html_size_bytes,
    content_hash:row.artifact?.contentHash || identity.artifact_metadata?.content_hash,
    generation_status:row.generationStatus, runtime_status:row.runtimeStatus
  }, true);
  detailField(ui.modalContent, 'บทสรุป Token / Cost / Runtime', row.metrics, true);

  const callsTitle = element('h3', 'benchmark-detail-heading', `AI Generation Calls · ${detail.calls?.length || 0}`);
  ui.modalContent.append(callsTitle);
  const callTable = document.createElement('table'); callTable.className = 'benchmark-call-table';
  const head = document.createElement('thead'), hr = document.createElement('tr');
  ['Stage','Model / Provider','Request','เวลา','Token in/out','Cost','Finish / Error'].forEach(value => hr.append(element('th', '', value)));
  head.append(hr); callTable.append(head);
  const body = document.createElement('tbody');
  for (const call of detail.calls || []) {
    const tr = document.createElement('tr');
    tr.append(element('td', '', `${call.stage} · #${call.call_attempt_number || call.attempt_number || 1}`));
    tr.append(element('td', '', `${call.model_id || call.requested_model_id || '—'} · ${call.provider || '—'}`));
    tr.append(element('td', '', `${call.request_id} · ${call.provider_request_id || 'no provider request id'}`));
    tr.append(element('td', '', metricText(call.duration_ms, ' ms')));
    tr.append(element('td', '', `${call.input_tokens ?? '—'} / ${call.output_tokens ?? '—'} · ${call.usage_available ? 'reported' : 'unavailable'}`));
    tr.append(element('td', '', call.api_cost == null ? '—' : `${call.api_cost} ${call.cost_currency || ''}`));
    const callStatus = call.telemetry_state === 'stale_incomplete'
      ? 'started · stale >10m (outcome and cause unknown)'
      : call.status || '—';
    tr.append(element('td', '', `${callStatus} · ${call.finish_reason || call.native_finish_reason || '—'} · ${call.error_code || '—'}`)); body.append(tr);
    if (call.prompt_payload) {
      const details = document.createElement('details'); details.className = 'benchmark-prompt-capture';
      details.append(element('summary', '', `Captured Prompt · ${call.stage} · ${call.prompt_size_bytes || 0} bytes · ${call.prompt_hash || ''}`));
      details.append(element('pre', '', JSON.stringify(call.prompt_payload, null, 2))); ui.modalContent.append(details);
    } else {
      const meta = element('p', 'benchmark-prompt-hash', `Prompt ${call.prompt_hash || '—'} · ${call.prompt_size_bytes == null ? 'ขนาดไม่พร้อม' : metricText(call.prompt_size_bytes, ' bytes')} · ไม่ได้เก็บฉบับเต็ม`);
      ui.modalContent.append(meta);
    }
  }
  if (!detail.calls?.length) {
    const tr = document.createElement('tr'), td = element('td', 'empty-state', 'ยังไม่มี API Call Log');
    td.colSpan = 7; tr.append(td); body.append(tr);
  }
  callTable.append(body); const callShell = element('div', 'table-shell benchmark-call-shell'); callShell.append(callTable); ui.modalContent.append(callShell);

  ui.modalContent.append(element('h3', 'benchmark-detail-heading', `Runtime Telemetry · ${detail.runtimes?.length || 0} Session`));
  if (!detail.runtimes?.length) detailField(ui.modalContent, 'Runtime Status', 'Not Observed · ยังไม่มีสัญญาณยืนยันการเปิด Preview');
  for (const runtime of detail.runtimes || []) {
    detailField(ui.modalContent, `Runtime ${runtime.runtime_session_id} · ${runtime.runtime_status}`, {
      runtime_started_at:runtime.runtime_started_at, first_render_time_ms:runtime.first_render_time_ms,
      runtime_ready_time_ms:runtime.runtime_ready_time_ms, average_fps:runtime.average_fps,
      median_fps:runtime.median_fps, frame_time_p95_ms:runtime.frame_time_p95_ms,
      frame_time_max_ms:runtime.frame_time_max_ms, renderer_type:runtime.renderer_type,
      webgl_context_status:runtime.webgl_context_status, webgl_context_lost_count:runtime.webgl_context_lost_count,
      draw_calls:runtime.draw_calls, triangles:runtime.triangles, points:runtime.points, lines:runtime.lines,
      geometry_count:runtime.geometry_count, texture_count:runtime.texture_count,
      scene_object_count:runtime.scene_object_count, measurement_state:runtime.measurement_state,
      measurement_duration_ms:runtime.measurement_duration_ms, frame_metrics_by_state:runtime.frame_metrics_by_state,
      viewport:runtime.viewport,
      device_pixel_ratio:runtime.device_pixel_ratio, browser_info:runtime.browser_info,
      metric_availability:runtime.metric_availability, errors:runtime.errors, fallback_status:runtime.fallback_status
    }, true);
  }
  if (detail.comparison?.length) {
    ui.modalContent.append(element('h3', 'benchmark-detail-heading', 'Revision Comparison'));
    const compare = document.createElement('table'); compare.className = 'benchmark-call-table';
    const compareBody = document.createElement('tbody');
    const compareHead = document.createElement('tr');
    ['Attempt / Revision','Status','HTML bytes','Token In/Out','API Cost','Total / AI Time','FPS','Draw Calls','Quality','Errors'].forEach(value => compareHead.append(element('th', '', value)));
    const compareHeadGroup = document.createElement('thead'); compareHeadGroup.append(compareHead); compare.append(compareHeadGroup);
    for (const item of detail.comparison) {
      const m = item.metrics || {}, tr = document.createElement('tr');
      [`#${item.attempt_number || '—'} · ${String(item.revision_id || item.job_id || '').slice(0, 8)}`,
        `${item.status || '—'} · ${m.runtime_status || '—'}`, metricText(item.artifact_metadata?.html_size_bytes, ' bytes'),
        `${metricText(m.input_tokens)} / ${metricText(m.output_tokens)}`, m.api_cost == null ? '—' : `$${Number(m.api_cost).toFixed(5)}`,
        `${metricText(m.generation_time_ms, ' ms')} / ${metricText(m.ai_call_time_ms, ' ms')}`, metricText(m.average_fps), metricText(m.draw_calls),
        metricText(m.overall_quality), metricText(m.error_count)].forEach(value => tr.append(element('td', '', value)));
      compareBody.append(tr);
    }
    compare.append(compareBody); const compareShell = element('div', 'table-shell benchmark-call-shell'); compareShell.append(compare); ui.modalContent.append(compareShell);
  }
  ui.modalContent.append(makeEvaluationForm(detail));
  ui.modal.hidden = false; ui.closeModal.focus();
}

async function openBenchmarkDetail(jobId) {
  ui.modalTitle.textContent = 'กำลังโหลดข้อมูลการทดลอง…'; ui.modalContent.replaceChildren(); ui.modal.hidden = false;
  try {
    const detail = await request(`/api/dev/data?resource=v5-benchmark-detail&job_id=${encodeURIComponent(jobId)}`);
    renderBenchmarkDetail(detail);
  } catch (error) {
    ui.modal.hidden = true;
    if (error.status === 401) handleDataError(error); else ui.globalStatus.textContent = 'โหลดรายละเอียดการทดลองไม่สำเร็จ';
  }
}

function downloadFile(filename, content, type) {
  const link = document.createElement('a'); const url = URL.createObjectURL(new Blob([content], { type }));
  link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function csvValue(value) {
  const text = value == null ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function selectedBenchmarkIds() {
  if (state.benchmarkSelected.size) return [...state.benchmarkSelected];
  return (state.v5Benchmarks?.rows || []).map(row => row.jobId);
}

function summarizeBenchmarkDetails(details) {
  const rows = details.map(detail => detail.job || {});
  const average = key => {
    const values = rows.map(row => row.metrics?.[key]).filter(value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))).map(Number);
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  };
  const costRows = rows.map(row => row.metrics?.apiCost).filter(value => value != null && Number.isFinite(Number(value)));
  const observedRuntime = rows.filter(row => !['not_observed','unknown'].includes(row.runtimeStatus));
  const successfulGeneration = rows.filter(row => ['succeeded','generation_succeeded'].includes(row.generationStatus));
  return {
    totalExperiments:rows.length,
    generationSuccessRate:rows.length ? successfulGeneration.length / rows.length : null,
    runtimeSuccessRate:observedRuntime.length ? observedRuntime.filter(row => row.runtimeStatus === 'success').length / observedRuntime.length : null,
    timeoutRate:rows.length ? rows.filter(row => row.runtimeStatus === 'timeout' || /timeout/i.test(row.generationErrorCode || '')).length / rows.length : null,
    averageGenerationTimeMs:average('generationTimeMs'), averageInputTokens:average('inputTokens'),
    averageOutputTokens:average('outputTokens'), averageApiCost:costRows.length ? costRows.reduce((sum,value)=>sum+Number(value),0)/costRows.length : null,
    totalApiCost:costRows.length ? costRows.reduce((sum,value)=>sum+Number(value),0) : null,
    experimentsWithReportedCost:costRows.length, experimentsWithoutReportedCost:rows.length-costRows.length,
    averageFps:average('averageFps'), averageVisualQuality:average('visualQuality')
  };
}

async function loadBenchmarkDetails(jobIds) {
  const details = [];
  for (let offset = 0; offset < jobIds.length; offset += 4) {
    const chunk = jobIds.slice(offset, offset + 4);
    details.push(...await Promise.all(chunk.map(jobId => request(`/api/dev/data?resource=v5-benchmark-detail&job_id=${encodeURIComponent(jobId)}`))));
  }
  return details;
}

async function exportBenchmarks(format, overrideIds = null) {
  const ids = overrideIds || selectedBenchmarkIds();
  if (!ids.length) { ui.globalStatus.textContent = 'กรุณาเลือกงานที่ต้องการ Export'; return; }
  if (format === 'html' && ids.length !== 1) { ui.globalStatus.textContent = 'Generated HTML ต้องเลือกเพียงหนึ่งงาน'; return; }
  ui.globalStatus.textContent = `กำลังเตรียม Export ${ids.length} งาน…`;
  try {
    const details = await loadBenchmarkDetails(ids);
    if (format === 'html') {
      const detail = details[0];
      if (!detail.artifact?.html) throw new Error('artifact_not_available');
      downloadFile(`classkru-v5-${detail.job.jobId}.html`, detail.artifact.html, 'text/html;charset=utf-8');
    } else if (format === 'csv') {
      const columns = ['job_id','experiment_id','group_id','attempt','category','creation_mode','revision_id','parent_revision_id','generation_status','generation_time_ms','ai_call_time_ms','artifact_id','html_size_bytes','engine','stage','request_id','provider_request_id','requested_model_id','model_id','provider','call_attempt_number','retry_count','call_status','request_started_at','response_received_at','duration_ms','http_status','input_tokens','output_tokens','reasoning_tokens','cached_tokens','total_tokens','api_cost','currency','finish_reason','native_finish_reason','error_code','timeout_status','runtime_status','runtime_ready_time_ms','first_render_time_ms','average_fps','draw_calls','triangles','quality_score','prompt_hash'];
      const lines = [columns.join(',')];
      for (const detail of details) {
        const job = detail.job, identity = detail.identity || {}, evalScore = detail.evaluations?.[0]?.evaluation?.scores?.overall_quality;
        const calls = detail.calls?.length ? detail.calls : [null];
        for (const call of calls) {
          const runtime = detail.runtimes?.[0] || {};
          const values = [job.jobId,identity.experiment_id,identity.experiment_group_id,identity.attempt_number,identity.test_category,identity.creation_mode,identity.revision_id,identity.parent_revision_id,job.generationStatus,job.metrics?.generationTimeMs,job.metrics?.aiCallTimeMs,job.artifact?.id,job.artifact?.htmlSizeBytes,job.artifact?.engine,call?.stage,call?.request_id,call?.provider_request_id,call?.requested_model_id,call?.model_id,call?.provider,call?.call_attempt_number,call?.retry_count,call?.status,call?.request_started_at,call?.response_received_at,call?.duration_ms,call?.http_status,call?.input_tokens,call?.output_tokens,call?.reasoning_tokens,call?.cached_tokens,call?.total_tokens,call?.api_cost,call?.cost_currency,call?.finish_reason,call?.native_finish_reason,call?.error_code,call?.timeout_status,runtime.runtime_status,runtime.runtime_ready_time_ms,runtime.first_render_time_ms,runtime.average_fps,runtime.draw_calls,runtime.triangles,evalScore,call?.prompt_hash];
          lines.push(values.map(csvValue).join(','));
        }
      }
      downloadFile('classkru-v5-benchmark.csv', `\uFEFF${lines.join('\r\n')}`, 'text/csv;charset=utf-8');
    } else {
      const exportDetails = details.map(detail => {
        const { teacher:_teacher, taskId:_taskId, ...job } = detail.job || {};
        return {
          ...detail, job,
          runtimes:(detail.runtimes || []).map(({ teacher_id:_teacherId, ...runtime }) => runtime),
          evaluations:(detail.evaluations || []).map(({ teacher_id:_teacherId, ...evaluation }) => evaluation)
        };
      });
      const benchmarkDetails = exportDetails.filter(item => item.identity);
      const payload = format === 'summary'
        ? { exportedAt:new Date().toISOString(), summary:summarizeBenchmarkDetails(details.filter(item => item.available)), experiments:benchmarkDetails.map(item => ({ job:item.job, identity:item.identity, comparison:item.comparison, runtimes:item.runtimes, evaluations:item.evaluations })) }
        : { exportedAt:new Date().toISOString(), experiments:exportDetails };
      downloadFile(`classkru-v5-benchmark-${format === 'jsonForGroup' ? 'group' : format}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    }
    ui.globalStatus.textContent = '';
  } catch (error) {
    ui.globalStatus.textContent = error.status === 401 ? 'Session หมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง' : 'Export ไม่สำเร็จ หรือไม่มี Artifact ให้ดาวน์โหลด';
  }
}

async function exportExperimentGroup(groupId) {
  if (!groupId) return;
  ui.globalStatus.textContent = 'กำลังรวบรวม Revision ใน Experiment Group…';
  try {
    const ids = [];
    for (let page = 1; page <= 100; page++) {
      const params = new URLSearchParams({ resource:'v5-benchmarks', groupId, page:String(page) });
      const result = await request(`/api/dev/data?${params}`);
      ids.push(...(result.rows || []).map(row => row.jobId));
      if (ids.length >= result.totalRows || !(result.rows || []).length) break;
    }
    await exportBenchmarks('jsonForGroup', ids);
  } catch (_) { ui.globalStatus.textContent = 'Export Experiment Group ไม่สำเร็จ'; }
}

function handleDataError(error) {
  if (error.status === 401) {
    showLogin('Session หมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง');
    return;
  }
  ui.globalStatus.textContent = error.status === 503
    ? 'ระบบฐานข้อมูลฝั่งผู้พัฒนายังไม่ได้ตั้งค่า กรุณาตรวจ Environment Variables และ migration'
    : 'ไม่สามารถโหลดข้อมูลได้ในขณะนี้';
}

function switchView(view) {
  state.view = view;
  document.querySelectorAll('.workspace-view').forEach(panel => panel.classList.toggle('active', panel.id === `view-${view}`));
  document.querySelectorAll('.nav-button').forEach(button => {
    const active = button.dataset.view === view;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  if (view === 'overview') loadOverview();
  if (view === 'business' || view === 'usage') loadBusiness();
  if (view === 'reports') loadReports();
  if (view === 'ideas-biggy') loadIdeas('biggy');
  if (view === 'ideas-petchpetch') loadIdeas('petchpetch');
  if (view === 'database') loadDatabase();
  if (view === 'billing') loadBilling();
  if (view === 'media-models') loadMediaModels();
  if (view === 'studio-media') loadStudioMedia();
  if (view === 'v2-media') loadV2Media();
  if (view === 'v5-benchmark') loadV5Benchmarks();
}

ui.loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  const password = ui.password.value;
  if (!password) return setLoginStatus('กรุณากรอกรหัสผ่าน');
  ui.loginButton.disabled = true;
  setLoginStatus('กำลังตรวจสอบ…');
  try {
    await request('/api/dev/login', { method: 'POST', body: JSON.stringify({ password }) });
    ui.password.value = '';
    setLoginStatus('เข้าสู่ระบบสำเร็จ', 'success');
    showConsole();
  } catch (error) {
    if (error.status === 429) setLoginStatus('ลองรหัสผ่านเกินกำหนด กรุณารอ 15 นาที');
    else if (error.status === 503) setLoginStatus('Developer Console ยังไม่ได้ตั้งค่าบนเซิร์ฟเวอร์');
    else setLoginStatus(`รหัสผ่านไม่ถูกต้อง${Number.isInteger(error.payload?.attemptsLeft) ? ` (เหลือ ${error.payload.attemptsLeft} ครั้ง)` : ''}`);
  } finally {
    ui.loginButton.disabled = false;
  }
});

ui.togglePassword.addEventListener('click', () => {
  const show = ui.password.type === 'password';
  ui.password.type = show ? 'text' : 'password';
  ui.togglePassword.textContent = show ? 'ซ่อน' : 'แสดง';
  ui.togglePassword.setAttribute('aria-pressed', String(show));
  ui.togglePassword.setAttribute('aria-label', show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน');
});

ui.logout.addEventListener('click', async () => {
  await request('/api/dev/logout', { method: 'POST' }).catch(() => null);
  showLogin('ออกจากระบบแล้ว');
});
ui.refresh.addEventListener('click', () => switchView(state.view));
ui.studioMediaRefresh.addEventListener('click', loadStudioMedia);
ui.v2MediaRefresh.addEventListener('click', loadV2Media);
ui.benchmarkRefresh.addEventListener('click', loadV5Benchmarks);
ui.benchmarkFilters.addEventListener('submit', event => { event.preventDefault(); state.benchmarkPage = 1; void loadV5Benchmarks(); });
ui.benchmarkReset.addEventListener('click', () => { ui.benchmarkFilters.reset(); state.benchmarkPage = 1; void loadV5Benchmarks(); });
ui.benchmarkPrev.addEventListener('click', () => { if (state.benchmarkPage > 1) { state.benchmarkPage--; void loadV5Benchmarks(); } });
ui.benchmarkNext.addEventListener('click', () => { state.benchmarkPage++; void loadV5Benchmarks(); });
ui.benchmarkSelectPage.addEventListener('change', () => {
  const rows = state.v5Benchmarks?.rows || [];
  for (const row of rows) {
    if (ui.benchmarkSelectPage.checked) state.benchmarkSelected.add(row.jobId);
    else state.benchmarkSelected.delete(row.jobId);
  }
  renderBenchmarkRows(state.v5Benchmarks || {});
});
document.querySelectorAll('[data-benchmark-export]').forEach(button => button.addEventListener('click', () => void exportBenchmarks(button.dataset.benchmarkExport)));
ui.reportFilters.addEventListener('submit', event => { event.preventDefault(); loadReports(); });
ui.usageSearch.addEventListener('input', renderUsage);
ui.usageFilter.addEventListener('change', renderUsage);
document.querySelectorAll('[data-account-sort]').forEach(button => button.addEventListener('click', () => {
  state.businessAccountSort = button.dataset.accountSort;
  document.querySelectorAll('[data-account-sort]').forEach(tab => {
    const active = tab === button;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  renderBusinessAccounts();
}));
ui.loadTable.addEventListener('click', loadDatabase);
ui.mediaModelsForm.addEventListener('submit', saveMediaModels);
ui.mediaModelRefresh.addEventListener('click', refreshMediaCatalog);
ui.mediaModelSearch.addEventListener('input', () => { if (state.mediaModels) renderMediaModels(); });
ui.closeModal.addEventListener('click', () => { ui.modal.hidden = true; });
document.addEventListener('click', event => {
  if (!ui.modal.hidden && !ui.modal.contains(event.target)) ui.modal.hidden = true;
}, true);
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !ui.modal.hidden) ui.modal.hidden = true; });
document.querySelectorAll('.nav-button').forEach(button => button.addEventListener('click', () => switchView(button.dataset.view)));
document.querySelectorAll('[data-open-view]').forEach(button => button.addEventListener('click', () => switchView(button.dataset.openView)));
document.querySelectorAll('[data-idea-form]').forEach(form => form.addEventListener('submit', event => { event.preventDefault(); saveIdea(form); }));
document.addEventListener('submit', event => {
  const form = event.target.closest('[data-comment-form]');
  if (!form) return;
  event.preventDefault();
  saveComment(form);
});
document.addEventListener('change', event => {
  if (event.target.matches('[data-idea-complete]')) toggleIdea(event.target);
});

(async function initialize() {
  try {
    const session = await request('/api/dev/session');
    if (session.authenticated) showConsole();
    else showLogin(session.configured ? '' : 'Developer Console ยังไม่ได้ตั้งค่าบนเซิร์ฟเวอร์');
  } catch (_) {
    showLogin('ไม่สามารถตรวจสอบสถานะระบบได้');
  }
})();
