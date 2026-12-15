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
