const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'v5.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'v5-landing.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'v5.js'), 'utf8');

test('landing mounts the two selectable six-card groups and chosen-card controls', () => {
  assert.match(html, /id="ideas"/);
  assert.match(html, /id="tabs"/);
  assert.equal([...html.match(/<div id="tabs">.*?<\/div>/)[0].matchAll(/aria-pressed=/g)].length, 2);
  assert.match(html, /id="picks"/);
  for (const id of ['chosen-cards', 'card-notice', 'card-symbols']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(js, /const studioLabels = \[/);
  assert.match(js, /\['เข้าใจเรื่องยาก','ทดลองด้วยตัวเอง','เห็นสิ่งที่มองไม่เห็น','ฝึกคิดแก้ปัญหา','เปรียบเทียบ','ดูการเปลี่ยนแปลง'\]/);
  assert.match(js, /\['เกมการเรียนรู้','ห้องทดลองเสมือน','แบบจำลอง 3 มิติ','ภาพเคลื่อนไหว','นิทานและเรื่องราว','แบบฝึกหัดและแบบทดสอบ'\]/);
});

test('all local illustrations exist and contain standalone SVGs', () => {
  const assetRoot = path.join(root, 'assets/v5-landing');
  for (const file of ['sketch0.png', 'sketch1.png']) assert.ok(fs.statSync(path.join(assetRoot, file)).size > 0, file);
  const paths = fs.readdirSync(assetRoot).filter(file => file.endsWith('.svg'));
  assert.ok(paths.length >= 14);
  for (const asset of paths) {
    const svg = fs.readFileSync(path.join(assetRoot, asset), 'utf8');
    assert.match(svg, /<svg[^>]+viewBox=/);
    assert.doesNotMatch(svg, /<script|<foreignObject|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i);
  }
});

test('existing form, navigation and state controls remain addressable', () => {
  const ids = ['app-shell','home-brand','home-button','library-open','new-conversation',
    'theme-toggle','side','menu','fullscreen','service-notice','chat-form','message-input',
    'message-count','send-button','think-button','continue-last','review-brief',
    'media-mode-picker','chat-log','card-directions','build-status', 'chosen-cards',
    'card-notice', 'card-symbols', 'ideas', 'tabs', 'picks'];
  for (const id of ids) assert.equal([...html.matchAll(new RegExp('id="' + id + '"', 'g'))].length, 1, id);
  assert.match(html, /name="media-mode" value="normal" checked/);
  assert.match(html, /name="media-mode" value="3d"/);
  assert.equal([...html.matchAll(/id="library-open"/g)].length, 1);
  assert.equal([...html.matchAll(/id="library-open"[^>]*>[\s\S]*?ผลงานของฉัน/g)].length, 1);
  assert.doesNotMatch(html, /id="profile"|id="recent-list"|id="more"/);
  assert.match(html, /id="review-brief"[^>]*disabled/);
  assert.match(html, /id="continue-last"[^>]*hidden/);
  assert.match(html, /href="\/v5-landing\.css\?v=studio-full-2"/);
});

test('landing styles include dark, small-screen, focus and reduced-motion support', () => {
  assert.match(css, /data-view="landing"/);
  assert.match(css, /data-theme="dark"/);
  assert.match(css, /max-width: 620px/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test('keyboard reading order places the prompt before format and submit', () => {
  const positions = ['message-input', 'media-mode-picker', 'send-button', 'think-button']
    .map(id => html.indexOf('id="' + id + '"'));
  assert.ok(positions.every(position => position >= 0));
  assert.deepEqual([...positions].sort((a, b) => a - b), positions);
  assert.match(css, /\.landing-card-copy\s*\{[\s\S]*?width: 100%;[\s\S]*?min-width: 0;/);
});

test('V2 artwork, local fonts and licenses are bundled', () => {
  for (const file of ['folio.jpg','dm-sans-latin-wght-normal.woff2','noto-sans-thai-thai-wght-normal.woff2','dm-sans.txt','noto-sans-thai.txt']) {
    assert.ok(fs.statSync(path.join(root, 'assets/v5-landing', file)).size > 0, file);
  }
  assert.match(html, /id="home-brand".*class="plane"/);
  assert.match(html, /href="\/v5-session\.css\?v=studio-entry-3"/);
});

test('Studio initialization and library use controls present in the web shell', () => {
  for (const [, id] of js.matchAll(/\$\(['"]#([\w-]+)['"]\)/g)) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
});
