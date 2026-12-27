'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'v5-session.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'v5.html'), 'utf8');

test('session stylesheet is loaded after landing styles', () => {
  assert.ok(html.indexOf('/v5-session.css') > html.indexOf('/v5-landing.css'));
  assert.match(css, /data-view="session"/);
  assert.match(css, /--studio-paper/);
});

test('conversation uses one centered column until a brief is present', () => {
  assert.match(css, /grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(css, /:has\(#brief-card:not\(\[hidden\]\)\)/);
  assert.match(css, /max-width: 620px/);
  assert.match(css, /\.suggested-action/);
  for (const id of ['brief-card','result-panel','message-input','send-button','review-brief','library-open','home-brand']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
});

test('session placeholder and shared navigation icon follow theme colors', () => {
  const landing = fs.readFileSync(path.join(root, 'v5-landing.css'), 'utf8');
  assert.match(css, /textarea::placeholder\s*\{\s*color: var\(--studio-muted\);\s*opacity: 1;/);
  assert.match(landing, /#home-button > span\s*\{\s*color: inherit;/);
  const heading = landing.match(/\.studio-hero h1\s*\{([^}]+)\}/)[1];
  assert.match(heading, /width: 100%;/);
  assert.match(heading, /max-width: none;/);
  assert.match(heading, /text-align: center;/);
});
