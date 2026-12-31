(async () => {
  'use strict';
  // The same public project key and persisted session used by the app.
  if (window.supabase) window.newsSupabase = window.supabase.createClient(
    'https://dzntiiuyqvkaxqpqzxeh.supabase.co', 'sb_publishable_SePLBF-dsJfx5T6Yvvcuew_vntSr3Vc');
  const api = window.ClassKruNews, main = document.getElementById('news-main');
  const status = document.getElementById('news-status'), list = document.getElementById('news-list');
  const filters = document.getElementById('news-filters');
  const slug = new URLSearchParams(location.search).get('slug') || (location.pathname.match(/^\/news\/([^/]+)\/?$/) || [])[1];
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text) node.textContent = text; return node; };
  function card(article) {
    const box = el('article', 'news-card'), link = el('a', 'news-card-link');
    link.href = api.href(article); link.onclick = () => { void api.markRead(article.id); };
    const art = el('div', 'news-cover'); api.cover(art, article);
    const copy = el('div', 'news-card-copy');
    copy.append(el('span', 'news-tag', api.labels[article.category] || ''), el('h2', '', article.title),
      el('p', '', article.summary), el('span', 'news-read', 'อ่านข่าว →'));
    link.append(art, copy); box.append(link); return box;
  }
  async function imageForBody(article) {
    if (!article.has_body_image) return;
    const { token } = await api.identity();
    const r = await fetch('/api/news?image=' + encodeURIComponent(article.id) + '&kind=body', {
      headers: token ? { Authorization: 'Bearer ' + token } : {}, cache: 'no-store' });
    if (!r.ok) return;
    const img = el('img', 'news-body-image'); img.alt = 'ภาพประกอบข่าว';
    const url = URL.createObjectURL(await r.blob()); img.onload = img.onerror = () => URL.revokeObjectURL(url);
    img.src = url; document.querySelector('.news-article-body').append(img);
  }
  async function detail(article) {
    main.replaceChildren();
    const back = el('a', 'news-back', '← ข่าวทั้งหมด'); back.href = '/news'; main.append(back);
    const tag = el('p', 'news-kicker', api.labels[article.category]);
    const title = el('h1', '', article.title), lead = el('p', 'news-lead', article.summary);
    const art = el('div', 'news-cover news-detail-cover'); api.cover(art, article);
    const body = el('section', 'news-article-body');
    for (const paragraph of article.body.split(/\n\s*\n/)) body.append(el('p', '', paragraph));
    const actions = el('div', 'news-share'), url = location.origin + api.href(article);
    for (const [name, target] of [['LINE', 'https://social-plugins.line.me/lineit/share?url='],
      ['Facebook', 'https://www.facebook.com/sharer/sharer.php?u=']]) {
      const a = el('a', '', 'แชร์ ' + name); a.href = target + encodeURIComponent(url); a.target = '_blank'; a.rel = 'noopener noreferrer'; actions.append(a);
    }
    const copy = el('button', '', 'คัดลอกลิงก์'); copy.onclick = async () => {
      try { await navigator.clipboard.writeText(url); copy.textContent = 'คัดลอกแล้ว'; }
      catch { copy.textContent = 'คัดลอกไม่ได้ กรุณาคัดลอกจากแถบที่อยู่'; }
    };
    actions.append(copy);
    const destinations = {
      'student-qr-cards': ['/index.html#classrooms', 'เลือกห้องเพื่อพิมพ์ QR →'],
      'individual-ai-analysis': ['/index.html#scores', 'เลือกห้องเพื่อดูคะแนน →'],
      'share-feedback': ['/index.html#help', 'เปิดศูนย์ช่วยเหลือ →'],
      'teacher-voices': ['/index.html#help', 'ส่งความคิดเห็น →']
    };
    const [target, label] = destinations[article.slug] || ['/index.html#dashboard', 'ลองใช้ ClassKru →'];
    const cta = el('a', 'news-cta', label); cta.href = target;
    main.append(tag, title, lead, art, body, actions, cta);
    document.title = article.title + ' | ClassKru';
    void api.markRead(article.id);
    void api.request('', { method: 'POST', body: JSON.stringify({ id: article.id }) }).catch(() => {});
    await imageForBody(article).catch(() => {});
  }
  try {
    if (slug) { const { article } = await api.request('?slug=' + encodeURIComponent(slug)); await detail(article); return; }
    const { articles } = await api.request();
    let selected = 'all';
    function render() {
      filters.replaceChildren(); list.replaceChildren();
      for (const [key, name] of [['all','ทั้งหมด'], ...Object.entries(api.labels)]) {
        const button = el('button', '', name); button.type = 'button'; button.setAttribute('aria-pressed', String(key === selected));
        button.onclick = () => { selected = key; render(); }; filters.append(button);
      }
      const visible = articles.filter(a => selected === 'all' || a.category === selected);
      status.textContent = visible.length ? '' : 'ยังไม่มีข่าวในหมวดนี้';
      visible.forEach(article => list.append(card(article)));
    }
    render();
  } catch { status.textContent = 'ยังโหลดข่าวไม่ได้ หรือข่าวนี้ไม่พร้อมให้อ่าน กรุณาลองใหม่'; }
})();
