// Real student cards and summary, with synthetic data and no network access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { firefox, webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const origin = 'http://students.test';
const icons = process.env.STUDENT_ICON_DIR;
const output = process.env.STUDENT_SCREENSHOTS;
const html = read('index.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  .replace(/<link\b[^>]*href="https?:[^>]*>/gi, '')
  .replace('</head>', (icons ? '<link rel="stylesheet" href="/fixture-icons.css">' : '') + '</head>');
const mime = { '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

async function setup(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const rel = decodeURIComponent(url.pathname.slice(1));
    if (!rel) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    if (icons && rel === 'fixture-icons.css') return route.fulfill({ contentType: 'text/css',
      body: fs.readFileSync(path.join(icons, 'icons.css'), 'utf8').replace(/^[^}]*}/,
        '@font-face{font-family:hgi-stroke-rounded;src:url(/fixture-icons.woff2)}') });
    if (icons && rel === 'fixture-icons.woff2') return route.fulfill({
      path: path.join(icons, 'hgi-stroke-rounded.woff2'), contentType: 'font/woff2' });
    const file = path.resolve(root, rel);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
    return route.fulfill({ path: file, contentType: mime[path.extname(file)] || 'application/octet-stream' });
  });
  await page.goto(origin);
  await page.evaluate(() => {
    document.documentElement.classList.add('icons-ready');
    document.getElementById('login-overlay').style.display = 'none';
    document.getElementById('main-app').style.display = 'flex';
    document.querySelectorAll('[id^="web-screen-"]').forEach(el => el.style.display = 'none');
    document.getElementById('web-screen-students').style.display = 'block';
    window.appState = { classes: [{
      id: 'c1', subject: 'คณิตศาสตร์', className: 'ม.2/3',
      students: [
        { id: 's1', no: 1, name: 'เด็กหญิงกมลชนก ศรีวัฒนกุลอนันต์', nickname: 'มะลิ', studentCode: '1234567890' },
        { id: 's2', no: 2, name: 'เด็กชายธนภัทร ใจดี', nickname: 'ต้นกล้า', studentCode: '1234567891' },
        { id: 's3', no: 3, name: 'เด็กหญิงอรุณี เรียนดี', nickname: '', studentCode: '' }
      ],
      attendance: { '2026-01-01': { s1: 'present' }, '2026-01-02': { s1: 'late' }, '2026-01-03': { s1: 'absent' } },
      scores: { config: { ratio: { before: 40, after: 30, mid: 10, final: 20 }, gradeCut: [{ min: 0, g: '0' }], attendanceMin: 60 },
        items: [{ id: 'a', bucket: 'before', max: 10 }, { id: 'b', bucket: 'mid', max: 10 }, { id: 'c', bucket: 'final', max: 10 }],
        marks: { a: { s1: 0, s2: '', s3: ' ' }, b: { s1: '', s2: null, s3: 'not a number' } },
        gradeOverride: { s2: '3.5', s3: 0 } }
    }] };
    window.currentClassId = 'c1';
    window.getTodayString = () => '2026-01-04';
    window.renderClassTabBar = () => '';
    window.getClassColor = () => ({ text: '#327b70' });
  });
  for (const file of ['js/scores.js', 'js/students.js', 'js/shared-utils.js']) await page.addScriptTag({ content: read(file) });
  const upload = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'assets/student-avatar-cartoon-v3-2.png')).toString('base64');
  await page.evaluate(upload => {
    appState.classes[0].students[1].photoBase64 = upload;
    window.openStudentDetailModal = (id, cid) => { window.lastAction = ['edit', id, cid]; };
    window.deleteStudent = id => { window.lastAction = ['delete', id]; };
    document.getElementById('web-student-class-filter').innerHTML = '<option value="c1">c1</option>';
    document.getElementById('web-student-class-filter').value = 'c1';
    renderWebStudents();
  }, upload);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

(async () => {
  for (const [engine, type] of [['firefox', firefox], ['webkit', webkit]]) {
    const browser = await type.launch({ headless: true });
    try {
      for (const width of [1440, 390, 320]) {
        const page = await setup(browser, width);
        try {
          const cards = page.locator('.student-roster-card');
          assert.equal(await cards.count(), 3);
          assert.notEqual(await cards.first().evaluate(el => getComputedStyle(el).borderInlineStartWidth), '4px');
          const avatar = await cards.first().locator('.student-card-avatar img').getAttribute('src');
          await page.waitForTimeout(600);
          if (output) { fs.mkdirSync(output, { recursive: true }); await page.screenshot({ path: path.join(output, engine+'-'+width+'-roster.png') }); }
          await cards.first().focus();
          await page.keyboard.press('Enter');
          const modal = page.locator('#modal-student-summary');
          assert.ok(await modal.isVisible());
          assert.equal(await modal.locator('img').getAttribute('src'), avatar);
          assert.equal(await page.locator('#student-summary-total').innerText(), '0');
          assert.equal(await page.locator('#student-summary-collect').innerText(), '0');
          assert.equal(await page.locator('#student-summary-mid').innerText(), '—');
          const bounds = await modal.locator('.bottom-sheet').evaluate(el => {
            const r = el.getBoundingClientRect();
            return { x: r.x, right: r.right, scroll: el.scrollWidth, client: el.clientWidth };
          });
          assert.ok(bounds.x >= -1 && bounds.right <= width + 1 && bounds.scroll <= bounds.client + 1, JSON.stringify(bounds));
          await page.waitForTimeout(300);
          if (output) await page.screenshot({ path: path.join(output, engine+'-'+width+'-summary.png') });
          const trashCentered = await modal.locator('#student-summary-delete-btn').evaluate(button => {
            const b = button.getBoundingClientRect(), icon = button.querySelector('svg').getBoundingClientRect();
            return Math.abs((b.left + b.right) / 2 - (icon.left + icon.right) / 2) < 1 &&
              Math.abs((b.top + b.bottom) / 2 - (icon.top + icon.bottom) / 2) < 1;
          });
          assert.ok(trashCentered, 'delete icon centered');
          await page.keyboard.press('Shift+Tab');
          assert.equal(await page.evaluate(() => document.activeElement.id), 'student-summary-edit-btn');
          await page.keyboard.press('Tab');
          assert.ok(await modal.locator('.student-summary-close').evaluate(el => el === document.activeElement));
          await page.keyboard.press('Escape');
          assert.ok(!(await modal.isVisible()));
          assert.ok(await cards.first().evaluate(el => el === document.activeElement));
          const uploaded = await cards.nth(1).locator('img').getAttribute('src');
          await cards.nth(1).click();
          assert.equal(await modal.locator('img').getAttribute('src'), uploaded);
          assert.equal(await page.locator('#student-summary-total').innerText(), '—');
          assert.equal(await page.locator('#student-summary-grade').innerText(), '3.5');
          assert.equal(await page.locator('#student-summary-breakdown').innerText(), 'ยังไม่มีการกรอกคะแนน');
          await page.locator('#student-summary-edit-btn').click();
          assert.deepEqual(await page.evaluate(() => window.lastAction), ['edit', 's2', 'c1']);
          await cards.nth(2).click();
          assert.equal(await page.locator('#student-summary-total').innerText(), '—');
          assert.equal(await page.locator('#student-summary-grade').innerText(), '0');
          await page.locator('#student-summary-delete-btn').click();
          assert.deepEqual(await page.evaluate(() => window.lastAction), ['delete', 's3']);
          console.log(engine, width, 'passed');
        } finally { await page.close(); }
      }
    } finally { await browser.close(); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
