(() => {
  'use strict';
  const labels = { updates: 'มีอะไรใหม่', tips: 'เทคนิคสำหรับครู', announcements: 'ประกาศ', teachers: 'เสียงจากคุณครู' };
  async function identity() {
    const client = typeof supabaseClient !== 'undefined' ? supabaseClient : window.newsSupabase;
    if (!client) return { id: 'public', token: '' };
    try {
      const { data } = await client.auth.getSession();
      return { id: data?.session?.user?.id || 'public', token: data?.session?.access_token || '' };
    } catch { return { id: 'public', token: '' }; }
  }
  async function request(query = '', options = {}) {
    const viewer = await identity();
    const response = await fetch('/api/news' + query, { ...options,
      headers: { ...(viewer.token ? { Authorization: 'Bearer ' + viewer.token } : {}),
        ...(options.body ? { 'Content-Type': 'application/json' } : {}) }, cache: 'no-store' });
    if (!response.ok) throw new Error('news_unavailable');
    return response.json();
  }
  const href = article => '/news/' + encodeURIComponent(article.slug);
  async function readSet() {
    const { id } = await identity();
    try { return { key: 'classkru_news_read:' + id, ids: new Set(JSON.parse(localStorage.getItem('classkru_news_read:' + id) || '[]')) }; }
    catch { return { key: 'classkru_news_read:' + id, ids: new Set() }; }
  }
  async function markRead(id) {
    const state = await readSet();
    state.ids.add(id);
    try { localStorage.setItem(state.key, JSON.stringify([...state.ids].slice(-500))); } catch {}
    refresh();
  }
  function cover(element, article) {
    element.classList.add('ck-news-art');
    element.dataset.cover = article.cover_key || 'announce';
    if (article.has_image) {
      const image = document.createElement('img');
      image.alt = '';
      // Restricted images must be fetched with the same verified bearer as the article.
      identity().then(async viewer => {
        const response = await fetch('/api/news?image=' + encodeURIComponent(article.id), {
          headers: viewer.token ? { Authorization: 'Bearer ' + viewer.token } : {}, cache: 'no-store' });
        if (!response.ok || !element.isConnected) return;
        const url = URL.createObjectURL(await response.blob());
        image.src = url;
        image.onload = image.onerror = () => URL.revokeObjectURL(url);
        element.append(image);
      }).catch(() => {});
    }
  }
  let revision = 0;
  async function refresh() {
    const mount = document.getElementById('ck-news-bell');
    if (!mount) return;
    const current = ++revision;
    mount.replaceChildren();
    const button = document.createElement('button');
    button.className = 'ck-news-bell-button'; button.type = 'button';
    button.setAttribute('aria-label', 'ข่าวสารและอัปเดต'); button.setAttribute('aria-expanded', 'false');
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 20h4"/></svg><span class="ck-news-dot" hidden></span>';
    const panel = document.createElement('div'); panel.className = 'ck-news-popover'; panel.hidden = true;
    mount.append(button, panel);
    button.onclick = () => { panel.hidden = !panel.hidden; button.setAttribute('aria-expanded', String(!panel.hidden)); };
    try {
      const [{ articles }, { ids }] = await Promise.all([request(), readSet()]);
      if (current !== revision) return;
      button.querySelector('.ck-news-dot').hidden = !articles.some(a => !ids.has(a.id));
      const title = document.createElement('strong'); title.textContent = 'ข่าวล่าสุด'; panel.append(title);
      for (const article of articles.slice(0, 5)) {
        const link = document.createElement('a'); link.href = href(article); link.textContent = article.title;
        link.onclick = () => { void markRead(article.id); }; panel.append(link);
      }
      const all = document.createElement('a'); all.href = '/news'; all.textContent = 'ดูข่าวทั้งหมด →'; panel.append(all);
    } catch { const link = document.createElement('a'); link.href = '/news'; link.textContent = 'เปิดหน้าข่าว'; panel.append(link); }
  }
  window.ClassKruNews = { labels, identity, request, href, readSet, markRead, cover, refresh };
  function closePopover(focus = false) {
    const mount = document.getElementById('ck-news-bell');
    const panel = mount?.querySelector('.ck-news-popover'), button = mount?.querySelector('.ck-news-bell-button');
    if (!panel || panel.hidden) return;
    panel.hidden = true; button.setAttribute('aria-expanded', 'false');
    if (focus) button.focus();
  }
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closePopover(true); });
  document.addEventListener('pointerdown', event => {
    if (!event.target.closest('#ck-news-bell')) closePopover();
  });
  document.addEventListener('DOMContentLoaded', refresh);
})();
