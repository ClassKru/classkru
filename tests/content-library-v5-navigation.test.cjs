'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname, '..');
const libraryScript = fs.readFileSync(path.join(projectRoot, 'js/content-library.js'), 'utf8');
const classKruAuth = fs.readFileSync(path.join(projectRoot, 'js/core.js'), 'utf8');
const v5Client = fs.readFileSync(path.join(projectRoot, 'v5.js'), 'utf8');

test('Mini Lab V5 uses the same persistent Supabase project credentials as ClassKru', () => {
  const classKruUrl = classKruAuth.match(/const SB_URL = '([^']+)'/)?.[1];
  const classKruKey = classKruAuth.match(/const SB_KEY = '([^']+)'/)?.[1];
  const v5ClientConfig = v5Client.match(/createClient\('([^']+)', '([^']+)', \{ auth:\{([^}]+)\}/);
  assert.ok(classKruUrl && classKruKey);
  assert.ok(v5ClientConfig);
  assert.equal(v5ClientConfig[1], classKruUrl);
  assert.equal(v5ClientConfig[2], classKruKey);
  assert.match(classKruAuth, /persistSession:\s*true/);
  assert.match(v5ClientConfig[3], /persistSession:\s*true/);
  assert.match(v5Client, /session\.user\?\.id/);
  assert.match(v5Client, /setAccountStorageKeys\(session\.user\.id\)/);
  assert.doesNotMatch(v5Client, /loadedUserId\s*=\s*['"]local['"]/);
});

test('AI media card opens the existing origin in a new tab with an accurate visible status', () => {
  const start = libraryScript.indexOf('function bindCreationCardActions(root) {');
  const end = libraryScript.indexOf('  function bindLibraryControls(root)', start);
  assert.ok(start >= 0 && end > start);
  for (const [hostname, origin, href] of [
    ['www.classkru.com', 'https://www.classkru.com', 'https://www.classkru.com/mini-lab-v5'],
    ['localhost', 'http://localhost:3000', 'http://127.0.0.1:4178/interactive-v5'],
    ['127.0.0.1', 'http://127.0.0.1:3000', 'http://127.0.0.1:4178/interactive-v5']
  ]) {
    const status = { textContent: 'เดิม' };
    const description = { textContent: '' };
    const bind = vm.runInNewContext('(' + libraryScript.slice(start, end) + ')', {
      URL, window: { location: { hostname, origin } },
      document: {
        createElement(tag) {
          assert.equal(tag, 'a');
          return {
            attributes: {}, className: '', href: '', innerHTML: '',
            setAttribute(name, value) { this.attributes[name] = value; },
            querySelector(selector) {
              if (selector === '.cl-media-studio-status') return status;
              if (selector === 'p') return description;
              return null;
            }
          };
        }
      }
    });
    const card = {
      className: 'cl-create-card interactive cl-media-studio-entry',
      dataset: { createAction: 'interactive' },
      innerHTML: '<span id="cl-media-studio-status">เดิม</span>',
      replaceWith(link) { this.replacement = link; }
    };
    bind({ querySelectorAll: () => [card] });
    const link = card.replacement;
    assert.equal(link.href, href);
    assert.equal(link.target, '_blank');
    assert.equal(link.rel, 'noopener');
    assert.equal(link.attributes['aria-describedby'], 'cl-media-studio-status');
    assert.match(status.textContent, /แท็บใหม่/);
    assert.match(description.textContent, /สร้างสื่อโต้ตอบ/);
  }
});
