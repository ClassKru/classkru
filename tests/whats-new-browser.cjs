// Run from the repository root with PLAYWRIGHT_MODULE pointing to Playwright.
// The server is loopback-only and all non-local requests are blocked.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = process.cwd();
const output = process.env.WHATS_NEW_SCREENSHOT_DIR;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }).end(data);
  });
});

function installSyntheticAuth(instant) {
  const RealDate = Date;
  const fixed = RealDate.parse(instant);
  const now = () => Number(sessionStorage.getItem('fixture-now') ?? fixed);
  window.__setFixtureNow = value => sessionStorage.setItem('fixture-now', String(value));
  window.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [now()])); }
    static now() { return now(); }
  };
  const listeners = [];
  const read = () => JSON.parse(sessionStorage.getItem('fixture-session') || 'null');
  const emit = (event, session) => listeners.forEach(fn => fn(event, session));
  const auth = {
    async getSession() { return { data: { session: read() }, error: null }; },
    async getUser() { return { data: { user: read()?.user || null }, error: null }; },
    onAuthStateChange(fn) { listeners.push(fn); return { data: { subscription: { unsubscribe() {} } } }; },
    async signInWithPassword({ email }) {
      const id = email.startsWith('second') ? '22222222-2222-4222-8222-222222222222' : '11111111-1111-4111-8111-111111111111';
      const session = { user: { id, email, app_metadata: {}, identities: [] } };
      sessionStorage.setItem('fixture-session', JSON.stringify(session));
      queueMicrotask(() => emit('SIGNED_IN', session));
      return { data: { session }, error: null };
    },
    async signOut() {
      sessionStorage.removeItem('fixture-session');
      queueMicrotask(() => emit('SIGNED_OUT', null));
      return { error: null };
    }
  };
  window.__fixtureWrites = [];
  window.__fixtureReports = {};
  window.supabase = { createClient() { return { auth, from(table) {
    const filters = {};
    const q = {
      select() { return q; }, eq(key, value) { filters[key] = value; return q; },
      limit() { return q; }, single() { return Promise.resolve(result()); },
      maybeSingle() { return Promise.resolve(result()); },
      upsert() { return Promise.resolve({ data: null, error: null }); },
      async insert(payload) {
        if (table !== 'issue_reports') return { data: null, error: null };
        window.__fixtureWrites.push({ ...payload });
        if (window.__fixtureReports[payload.id]) return { error: { code: '23505' } };
        window.__fixtureReports[payload.id] = { ...payload };
        if (window.__holdNextResponse) {
          window.__holdNextResponse = false;
          return new Promise(resolve => { window.__releaseResponse = () => { window.__releaseResponse = null; resolve({ error: null }); }; });
        }
        if (window.__loseNextResponse) { window.__loseNextResponse = false; return { error: { code: 'NETWORK' } }; }
        return { error: null };
      },
      then(resolve, reject) { return Promise.resolve(result()).then(resolve, reject); }
    };
    function result() {
      if (table === 'issue_reports') return { data: window.__fixtureReports[filters.id] || null, error: null };
      if (table === 'teacher_profiles') return { data: null, error: { code: 'PGRST205' } };
      return { data: null, error: null };
    }
    return q;
  } }; } };
}

async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  if (output) fs.mkdirSync(output, { recursive: true });
  try {
    for (const engine of ['firefox', 'webkit']) {
      const browser = await playwright[engine].launch({ headless: true });
      try {
        for (const [width, height, instant, festive] of [
          [1440, 900, '2026-12-31T05:00:00Z', true],
          [390, 844, '2027-01-02T05:00:00Z', true],
          [320, 700, '2027-01-02T05:00:00Z', true],
          [1440, 900, '2027-01-08T05:00:00Z', false],
          [390, 844, '2027-01-08T05:00:00Z', false],
          [320, 700, '2027-01-08T05:00:00Z', false]
        ]) {
          const context = await browser.newContext({ viewport: { width, height } });
          await context.addInitScript(installSyntheticAuth, instant);
          await context.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.origin === origin && url.pathname === '/api/news') return route.fulfill({ json: { articles: [
              { id:'news-test', slug:'synthetic', title:'ข่าวจำลอง', popup:false }
            ] } });
            return url.origin === origin ? route.continue() : route.abort();
          });
          const page = await context.newPage();
          await page.goto(origin + '/index.html', { waitUntil: 'domcontentloaded' });
          const modal = page.locator('dialog.ck-whats-new');
          assert.equal(await modal.count(), 0);
          async function login(email) {
            await page.locator('#login-email').fill(email);
            await page.locator('#login-password').fill('synthetic-password');
            await page.locator('#btn-login').click();
          }
          await login('first@example.test');
          await page.locator('#modal-welcome.show').waitFor();
          assert.equal(await modal.count(), 0, 'onboarding must take priority');
          await page.evaluate(() => { const tour = document.createElement('div'); tour.id = 'tour-root'; document.body.append(tour); });
          await page.getByRole('button', { name: 'ข้ามไปก่อน' }).click();
          await page.waitForTimeout(1100);
          assert.equal(await modal.count(), 0, 'tour must take priority');
          await page.evaluate(() => document.getElementById('tour-root').remove());
          await modal.waitFor();
          assert.equal(await modal.locator('.is-festive').count(), festive ? 1 : 0);
          const copy = await modal.locator('.ck-wn-hero-copy').boundingBox();
          const art = await modal.locator('.ck-wn-art').boundingBox();
          assert(copy.x + copy.width <= art.x + 1, 'decoration must not overlap the text');
          assert(await modal.locator('.ck-wn-art-whale').evaluate(el => getComputedStyle(el).backgroundImage.includes('3dab646aec0c885c.jpg')));
          assert.equal(await modal.locator('.ck-wn-form input[type="radio"]').count(), 2);
          assert.equal(await modal.locator('.ck-wn-submit').isDisabled(), true);
          const bounds = await modal.boundingBox();
          assert(bounds.x >= 0 && bounds.x + bounds.width <= width + 1);
          if (output) await page.screenshot({ path: path.join(output, `${engine}-${width}-${festive ? 'new-year' : 'normal'}.png`) });
          await modal.locator('textarea').fill('ข้อความที่ไม่ควรส่ง');
          await page.keyboard.press('Escape');
          await modal.waitFor({ state: 'detached' });
          assert.equal(await page.evaluate(() => window.__fixtureWrites.length), 0);
          const bell = page.locator('#ck-news-bell .ck-news-bell-button');
          await bell.waitFor({ state:'visible' });
          await page.locator('#ck-news-bell .ck-news-dot').waitFor({ state:'visible' });
          await bell.click();
          await page.locator('.ck-news-popover').getByText('ข่าวจำลอง').waitFor();
          await page.keyboard.press('Escape');
          assert.equal(await bell.getAttribute('aria-expanded'), 'false');
          await page.evaluate(() => ClassKruNews.markRead('news-test'));
          await page.locator('#ck-news-bell .ck-news-dot').waitFor({ state:'hidden' });

          await page.reload({ waitUntil: 'domcontentloaded' });
          await page.locator('#main-app').waitFor({ state: 'visible' });
          await page.waitForTimeout(1200);
          assert.equal(await modal.count(), 0, 'shown dialog must not reopen on restore');
          if (width === 390 && !festive) {
            const firstShown = await page.evaluate(() => Date.now());
            await page.evaluate(value => window.__setFixtureNow(value), firstShown + 7 * 86400000 - 1);
            await page.reload({ waitUntil: 'domcontentloaded' });
            await page.locator('#main-app').waitFor({ state: 'visible' });
            await page.waitForTimeout(1200);
            assert.equal(await modal.count(), 0, 'one millisecond before seven days remains quiet');
            await page.evaluate(value => window.__setFixtureNow(value), firstShown + 7 * 86400000);
            await page.reload({ waitUntil: 'domcontentloaded' });
            await modal.waitFor();
            const displayedAt = firstShown + 7 * 86400000;
            await page.evaluate(value => window.__setFixtureNow(value), displayedAt + 2 * 86400000);
            await modal.getByRole('button', { name: 'ปิดการแจ้งเตือนสัปดาห์นี้' }).click();
            await modal.waitFor({ state: 'detached' });
            const shownKey = 'classkru_whats_new_last_shown:11111111-1111-4111-8111-111111111111';
            assert.equal(await page.evaluate(key => localStorage.getItem(key), shownKey), String(displayedAt),
              'delayed dismissal must not change the display timestamp');
            await page.reload({ waitUntil: 'domcontentloaded' });
            await page.locator('#main-app').waitFor({ state: 'visible' });
            await page.waitForTimeout(1200);
            assert.equal(await modal.count(), 0, 'weekly dismissal does not send or reopen');
            assert.equal(await page.evaluate(() => window.__fixtureWrites.length), 0);
            await page.evaluate(value => window.__setFixtureNow(value), displayedAt + 7 * 86400000 - 1);
            await page.reload({ waitUntil: 'domcontentloaded' });
            await page.locator('#main-app').waitFor({ state: 'visible' });
            await page.waitForTimeout(1200);
            assert.equal(await modal.count(), 0, 'still quiet just before seven days from display');
            await page.evaluate(value => window.__setFixtureNow(value), displayedAt + 7 * 86400000);
            await page.reload({ waitUntil: 'domcontentloaded' });
            await modal.waitFor();
            await modal.getByRole('button', { name: 'ปิดข่าวอัปเดต' }).click();
            await modal.waitFor({ state: 'detached' });
          }
          // A restored session without a recent display also gets the notice.
          await page.evaluate(() => {
            for (const key of Object.keys(localStorage)) {
              if (key.startsWith('classkru_whats_new_last_shown:')) localStorage.removeItem(key);
            }
          });
          await page.reload({ waitUntil: 'domcontentloaded' });
          await modal.waitFor();
          await modal.getByRole('button', { name: 'ปิดข่าวอัปเดต' }).click();
          await modal.waitFor({ state: 'detached' });
          assert.equal(await page.evaluate(() => window.__fixtureWrites.length), 0);
          await page.evaluate(() => navigateToWebScreen('help'));
          await page.getByRole('button', { name: /ข่าวอัปเดต ClassKru/ }).click();
          await modal.waitFor();
          assert.equal(await modal.locator('textarea').inputValue(), '');
          await modal.getByRole('radio', { name: 'แจ้งปัญหา' }).check();
          await modal.locator('textarea').fill('พบปัญหาทดสอบการใช้งาน');
          await page.evaluate(() => { window.__loseNextResponse = true; });
          await modal.getByRole('button', { name: 'ส่งความคิดเห็น' }).click();
          await modal.getByRole('status').getByText(/ส่งไม่สำเร็จ/).waitFor();
          await modal.getByRole('button', { name: 'ส่งความคิดเห็น' }).click();
          await modal.waitFor({ state: 'detached' });
          const writes = await page.evaluate(() => window.__fixtureWrites);
          assert.equal(writes.length, 2);
          assert.equal(writes[0].id, writes[1].id);
          assert.equal(writes[0].category, 'issue');
          assert(!writes[0].page_url.includes('#'));
          assert(!writes[0].page_url.includes('?'));
          await page.evaluate(() => openClassKruWhatsNew());
          await modal.waitFor();
          await modal.locator('textarea').fill('ข้อเสนอแนะจำลอง');
          await modal.getByRole('button', { name: 'ส่งความคิดเห็น' }).click();
          await modal.waitFor({ state: 'detached' });
          assert.equal(await page.evaluate(() => window.__fixtureWrites.at(-1).category), 'feature');
          for (const dismissal of ['close', 'skip', 'escape']) {
            await page.evaluate(() => openClassKruWhatsNew());
            await modal.waitFor();
            await modal.locator('textarea').fill('สั้น');
            assert(await modal.getByText('อย่างน้อย 5 ตัวอักษร').isVisible());
            assert(await modal.getByRole('button', { name: 'ส่งความคิดเห็น' }).isDisabled());
            const text = 'ข้อความทดสอบการปิดระหว่างส่ง ' + dismissal;
            await modal.locator('textarea').fill(text);
            assert(!(await modal.getByText('อย่างน้อย 5 ตัวอักษร').isVisible()));
            await page.evaluate(() => { window.__holdNextResponse = true; });
            await modal.getByRole('button', { name: 'ส่งความคิดเห็น' }).click();
            await page.waitForFunction(() => typeof window.__releaseResponse === 'function');
            if (dismissal === 'close') await modal.getByRole('button', { name: 'ปิดข่าวอัปเดต' }).click();
            else if (dismissal === 'skip') await modal.getByRole('button', { name: 'ปิดการแจ้งเตือนสัปดาห์นี้' }).click();
            else await page.keyboard.press('Escape');
            await modal.waitFor({ state: 'detached' });
            await page.evaluate(() => openClassKruWhatsNew());
            await modal.waitFor();
            assert.equal(await modal.locator('textarea').inputValue(), '');
            await modal.locator('textarea').fill(text);
            await modal.getByRole('button', { name: 'ส่งความคิดเห็น' }).click();
            await modal.waitFor({ state: 'detached' });
            const retries = await page.evaluate(value => window.__fixtureWrites.filter(row => row.message === value), text);
            assert.equal(retries.length, 2);
            assert.equal(retries[0].id, retries[1].id, 'retry after dismissal must reuse the report ID');
            await page.evaluate(() => window.__releaseResponse());
          }
          await page.evaluate(() => logoutTeacher());
          await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.locator('#ck-ok-btn').click()]);
          await page.locator('#login-overlay.show').waitFor();
          await login('second@example.test');
          await page.locator('#modal-welcome.show').waitFor();
          await page.getByRole('button', { name: 'ข้ามไปก่อน' }).click();
          await page.evaluate(() => navigateToWebScreen('dashboard'));
          await modal.waitFor();
          assert.equal(await modal.locator('textarea').inputValue(), '');
          await modal.getByRole('button', { name: 'ปิดการแจ้งเตือนสัปดาห์นี้' }).click();
          await modal.waitFor({ state: 'detached' });
          await context.close();
          console.log(`${engine} ${width}x${height} ${festive ? 'new-year' : 'normal'}: passed`);
        }
      } finally { await browser.close(); }
    }
  } finally { server.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
