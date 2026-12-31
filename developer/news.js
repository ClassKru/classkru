(() => {
  'use strict';
  const form = document.getElementById('dev-news-form'), list = document.getElementById('dev-news-list');
  const status = document.getElementById('dev-news-status'), preview = document.getElementById('dev-news-preview');
  let editing = null, images = {}, generation = 0;
  const field = name => form.elements.namedItem(name);
  const node = (tag, text) => { const n = document.createElement(tag); if (text) n.textContent = text; return n; };
  async function api(body, id) {
    const response = await fetch('/api/dev/data?resource=news' + (id ? '&id=' + encodeURIComponent(id) : ''), {
      method: body ? 'POST' : 'GET', credentials:'same-origin', cache:'no-store',
      headers: body ? { 'Content-Type':'application/json' } : {}, ...(body ? { body:JSON.stringify(body) } : {}) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'news_unavailable');
    return result;
  }
  function bangkokInput(value) {
    if (!value) return '';
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    const shifted = new Date(date.getTime() + 7 * 3600000);
    return shifted.toISOString().slice(0,16);
  }
  const iso = value => value ? value + ':00+07:00' : null;
  function readImage(file) {
    if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 1048576) return Promise.reject(new Error('invalid_image'));
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  function drawPreview() {
    preview.replaceChildren(node('h3', field('title').value || 'ชื่อข่าว'), node('p', field('summary').value));
    if (!images.image) {
      const art = node('div'); art.className='ck-news-art dev-news-cover'; art.dataset.cover=field('cover_key').value || 'announce'; preview.append(art);
    }
    if (images.image) { const img = node('img'); img.src = images.image; img.alt = 'ภาพปก'; preview.append(img); }
    preview.append(node('p', field('body').value));
    if (images.body_image) { const img = node('img'); img.src = images.body_image; img.alt = 'ภาพประกอบ'; preview.append(img); }
  }
  function close() { generation++; editing = null; images = {}; form.reset(); form.hidden = true;
    form.querySelector('[type=submit]').disabled = false; }
  async function edit(id) {
    const current = ++generation;
    try {
      const article = id ? (await api(null, id)).article : {};
      if (current !== generation) return;
      status.textContent = '';
      editing = id ? article : null;
      images = { image:article.image || null, body_image:article.body_image || null };
      form.reset(); form.querySelector('[type=submit]').disabled = false;
      for (const key of ['title','slug','summary','body','category','audience','status','cover_key']) if (article[key] != null) field(key).value = article[key];
      for (const key of ['pinned','popup']) field(key).checked = Boolean(article[key]);
      for (const key of ['starts_at','ends_at']) field(key).value = bangkokInput(article[key]);
      form.hidden = false; drawPreview(); field('title').focus();
    } catch { status.textContent = 'โหลดข่าวไม่ได้ กรุณาลองใหม่'; }
  }
  async function load() {
    status.textContent = 'กำลังโหลด…';
    try {
      const { articles } = await api(); list.replaceChildren();
      for (const a of articles) {
        const row = node('div'); row.className = 'dev-news-row';
        row.append(node('strong', a.title), node('span', a.status + ' · ' + a.audience + ' · ' + a.views + ' ครั้ง'));
        const editButton = node('button','แก้ไข'); editButton.type='button'; editButton.onclick=()=>edit(a.id);
        const remove = node('button','ลบ'); remove.type='button'; remove.onclick=async()=>{
          if (!confirm('ลบข่าวนี้ถาวรหรือไม่?')) return;
          try { await api({ action:'delete', id:a.id, updated_at:a.updated_at }); if (editing?.id === a.id) close(); await load(); }
          catch { status.textContent = 'ลบไม่ได้ ข่าวอาจถูกแก้ไขแล้ว กรุณาโหลดใหม่'; }
        };
        row.append(editButton,remove); list.append(row);
      }
      status.textContent = articles.length ? '' : 'ยังไม่มีข่าว';
    } catch { status.textContent = 'โหลดข่าวไม่ได้ กรุณาลองใหม่'; }
  }
  for (const key of ['image','body_image']) {
    field(key).addEventListener('change', () => {
      const file = field(key).files[0];
      if (!file) return;
      if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 1048576) {
        field(key).value = ''; status.textContent = 'กรุณาเลือกภาพ PNG/JPEG/WebP ไม่เกิน 1 MB'; return;
      }
      const current = generation;
      readImage(file).then(value => {
        if (current !== generation || field(key).files[0] !== file) return;
        images[key] = value; field('remove_' + key).checked = false; drawPreview();
      }).catch(() => { status.textContent = 'อ่านภาพไม่ได้ กรุณาเลือกใหม่'; });
    });
    field('remove_' + key).onchange = () => { if (field('remove_' + key).checked) { images[key] = null; field(key).value=''; drawPreview(); } };
  }
  form.addEventListener('input', drawPreview);
  form.onsubmit = async event => {
    event.preventDefault();
    const current = generation, target = editing && { id:editing.id, updated_at:editing.updated_at };
    const button = form.querySelector('[type=submit]'); button.disabled = true;
    status.textContent = 'กำลังบันทึก…';
    const article = {};
    for (const key of ['title','slug','summary','body','category','audience','status','cover_key']) article[key] = field(key).value;
    for (const key of ['pinned','popup']) article[key] = field(key).checked;
    for (const key of ['starts_at','ends_at']) article[key] = iso(field(key).value);
    try {
      for (const key of ['image','body_image']) {
        if (field(key).files.length) article[key] = await readImage(field(key).files[0]);
        article['remove_' + key] = field('remove_' + key).checked;
      }
      if (current !== generation) return;
      await api({ action:'save', id:target?.id, updated_at:target?.updated_at, article });
      if (current === generation) { close(); await load(); status.textContent='บันทึกข่าวแล้ว'; }
    }
    catch { if (current === generation) status.textContent='บันทึกไม่ได้ ตรวจข้อมูลหรือโหลดข่าวใหม่หากมีการแก้ไขพร้อมกัน'; }
    finally { if (current === generation) button.disabled = false; }
  };
  document.getElementById('dev-news-new').onclick=()=>edit();
  document.getElementById('dev-news-cancel').onclick=close;
  window.ClassKruDeveloperNews = { load };
})();
