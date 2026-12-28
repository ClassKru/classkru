const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const tokens = read('css/design-system.css');

test('the workspace imports the shared system after Studio styles', () => {
  const entry = read('css/16-sidebar-redesign.css');
  const imports = [...entry.matchAll(/@import url\("\.\/([^"]+)"\);/g)].map(m => m[1]);
  assert.deepEqual(imports.slice(0, 4), ['phase3.css', 'phase3-remaining.css', 'phase4.css', 'design-system.css']);
  for (const file of imports) assert.ok(fs.existsSync(path.join(root, 'css', file)), file);
});

test('shared font assets and licenses are local and present', () => {
  const faces = [...tokens.matchAll(/src: url\("([^"]+\.woff2)"\)/g)];
  assert.equal(faces.length, 4);
  assert.equal(new Set(faces.map(face => face[1])).size, 2);
  for (const [, file] of faces) assert.ok(fs.statSync(path.resolve(root, 'css', file)).size > 0);
  for (const file of ['dm-sans.txt', 'noto-sans-thai.txt']) assert.ok(read('assets/landing-v2/' + file).length > 0);
  assert.match(tokens, /--ds-font:.*PhaseDM, PhaseThai/);
  assert.doesNotMatch(tokens, /https?:\/\//);
});

test('typography, sizing and spacing tokens have the approved values', () => {
  const expected = {
    'page-size':'28px', 'page-weight':'650', 'card-size':'18px', 'card-weight':'600',
    'body-size':'15px', 'body-weight':'400', 'label-size':'14px', 'label-weight':'600',
    'nav-icon':'22px', 'button-icon':'18px', 'icon-weight':'400',
    'control-primary':'44px', 'control-secondary':'40px', 'control-compact':'36px',
    'radius-card':'18px', 'space-1':'4px', 'space-2':'8px', 'space-3':'12px',
    'space-4':'16px', 'space-6':'24px', 'space-8':'32px'
  };
  for (const [name, value] of Object.entries(expected)) {
    assert.ok(tokens.includes('--ds-' + name + ': ' + value + ';'), name);
  }
  const rules = ['css/phase3.css','css/phase3-remaining.css','css/phase4.css'].map(read).join('\n');
  for (const name of ['page-size','page-weight','body-size','card-weight','control-primary','control-secondary','control-compact','button-icon','radius-card']) {
    assert.ok(rules.includes('var(--ds-' + name + ')'), 'unused ' + name);
  }
});

test('icon weight and synthesis do not depend on the active screen', () => {
  assert.match(tokens, /#main-app, \.modal-overlay:not\(#login-overlay\), #swipe-overlay\s*\{\s*font-synthesis: none/);
  assert.match(tokens, /font-family: "hgi-stroke-rounded" !important;\s*font-weight: var\(--ds-icon-weight\) !important/);
  for (const file of ['css/phase3.css','css/phase3-remaining.css','css/phase4.css']) {
    assert.doesNotMatch(read(file), /font-synthesis\s*:/, file);
  }
  assert.match(tokens, /#mobile-bottom-nav \.mob-nav-btn > span[\s\S]*?line-height: 16px/);
});

test('CI runs the portable contract and design guidance is present', () => {
  assert.match(read('.github/workflows/ci.yml'), /node --test tests\/design-system\.test\.cjs/);
  assert.match(read('AGENTS.md'), /DESIGN_SYSTEM\.md/);
  assert.match(read('DESIGN_SYSTEM.md'), /Noto Sans Thai/);
});
