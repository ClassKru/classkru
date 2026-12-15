const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'v5.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'v5-landing.css'), 'utf8');
const expectedCards = [
  {
    "type": "idea-card",
    "seed": "อยากให้เด็กเข้าใจแนวคิดสำคัญเรื่อง ",
    "title": "เข้าใจแนวคิดสำคัญ"
  },
  {
    "type": "idea-card",
    "seed": "อยากให้นักเรียนทดลองเปลี่ยนค่าและสังเกตผลเรื่อง ",
    "title": "ทดลองและค้นพบ"
  },
  {
    "type": "idea-card",
    "seed": "อยากให้นักเรียนเรียนผ่านเกมฝึกเรื่อง ",
    "title": "เรียนผ่านเกม"
  },
  {
    "type": "idea-card",
    "seed": "อยากทำให้เรื่องที่มองไม่เห็นหรือจินตนาการยากอย่าง ",
    "title": "ทำสิ่งที่มองไม่เห็นให้มองเห็น"
  },
  {
    "type": "idea-card",
    "seed": "อยากให้นักเรียนฝึกทักษะและแก้ปัญหาเรื่อง ",
    "title": "ฝึกทักษะและแก้ปัญหา"
  },
  {
    "type": "idea-card",
    "seed": "อยากให้นักเรียนเปรียบเทียบและสังเกตเรื่อง ",
    "title": "เปรียบเทียบและสังเกต"
  },
  {
    "type": "idea-card",
    "seed": "อยากให้นักเรียนเข้าใจกระบวนการเรื่อง ",
    "title": "เข้าใจกระบวนการ"
  },
  {
    "type": "idea-card",
    "seed": "อยากให้นักเรียนลองทำนายและตรวจสอบเรื่อง ",
    "title": "ทำนายและตรวจสอบ"
  },
  {
    "type": "idea-guide-card",
    "seed": "ถ้าเปลี่ยน... จะเกิดอะไรขึ้นกับ ",
    "title": "ถ้าเปลี่ยน..."
  },
  {
    "type": "idea-guide-card",
    "seed": "ทำไม... ถึงเป็นแบบนี้? เรื่องที่อยากชวนเด็กสำรวจคือ ",
    "title": "ทำไม..."
  },
  {
    "type": "idea-guide-card",
    "seed": "อยากให้นักเรียนลองทำนายและตรวจสอบเรื่อง ",
    "title": "ทำนายก่อน"
  },
  {
    "type": "idea-guide-card",
    "seed": "อยากให้นักเรียนลองจัด เรียง หรือจับคู่เรื่อง ",
    "title": "จัด / เรียง / จับคู่"
  },
  {
    "type": "idea-guide-card",
    "seed": "อยากให้นักเรียนลองทำก่อน แล้วค่อยตรวจคำตอบเรื่อง ",
    "title": "ลองทำก่อน"
  },
  {
    "type": "idea-guide-card",
    "seed": "อยากให้นักเรียนเลือกคำตอบที่สมเหตุสมผลที่สุด แล้วอธิบายเหตุผลเรื่อง ",
    "title": "ลองเลือกคำตอบ"
  }
];

test('landing preserves the 8 + 6 registry order, seeds and titles', () => {
  const buttons = [...html.matchAll(/<button class="(idea-card|idea-guide-card)[^"]*" type="button" data-seed="([^"]*)">([\s\S]*?)<\/button>/g)];
  assert.equal(buttons.length, 14);
  assert.deepEqual(buttons.map(([, type, seed, body]) => ({
    type, seed, title: body.match(/<strong>(.*?)<\/strong>/)[1]
  })), expectedCards);
  for (const [, , , body] of buttons) {
    assert.match(body, /landing-card-action[^>]*>เริ่มคุย/);
    assert.match(body, /<img src="\/assets\/v5-landing\/[a-z-]+\.svg" alt=""/);
  }
});

test('all local illustrations exist and contain standalone SVGs', () => {
  const paths = [...html.matchAll(/src="(\/assets\/v5-landing\/[a-z-]+\.svg)"/g)].map(match => match[1]);
  assert.equal(paths.length, 14);
  assert.equal(new Set(paths).size, paths.length);
  for (const asset of paths) {
    const svg = fs.readFileSync(path.join(root, asset.slice(1)), 'utf8');
    assert.match(svg, /<svg[^>]+viewBox=/);
    assert.doesNotMatch(svg, /<script|<foreignObject|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i);
  }
});

test('existing form, navigation and state controls remain addressable', () => {
  const ids = ['app-shell','home-brand','home-button','library-open','new-conversation',
    'theme-toggle','sidebar-usage-title','service-notice','chat-form','message-input',
    'message-count','send-button','think-button','continue-last','review-brief',
    'media-mode-picker','chat-log','card-directions','build-status'];
  for (const id of ids) assert.equal([...html.matchAll(new RegExp('id="' + id + '"', 'g'))].length, 1, id);
  assert.match(html, /name="media-mode" value="normal" checked/);
  assert.match(html, /name="media-mode" value="3d"/);
  assert.match(html, /id="review-brief"[^>]*disabled/);
  assert.match(html, /id="continue-last"[^>]*hidden/);
  assert.match(html, /href="\/v5-landing\.css\?v=ck-20261215-002-r2"/);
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
  assert.match(html, /src="\/logo\.png"/);
  assert.match(html, /href="\/v5-session\.css\?v=ck-20261215-002-r2"/);
});
