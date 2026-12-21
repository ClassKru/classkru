'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = file => fs.readFileSync(require.resolve('../' + file), 'utf8');
test('score workspace keeps existing accessible tabs and score inputs', () => {
  const js = read('js/scores.js'), css = read('css/07-scores.css');
  assert.match(js, /role="tablist"/);
  assert.match(js, /aria-disabled="true"/);
  assert.match(js, /class="score-cell-input"/);
  assert.match(css, /\.score-worktab\.active/);
  assert.match(css, /\.score-matrix-table thead :is\(\.sc-c-no/);
  assert.match(css, /focus-visible/);
});
test('QR and PP5 styles retain disabled controls and print layout', () => {
  assert.match(read('css/12-qr-scores.css'), /select:disabled/);
  assert.match(read('css/pp5.css'), /@media print/);
  assert.match(read('css/pp5.css'), /@media screen/);
});
test('mobile matrix releases frozen identity columns and keeps tabs scrollable', () => {
  const css = read('css/07-scores.css');
  assert.match(css, /\.score-matrix-scroll \.score-matrix-table :is\(\.sc-c-no,\.sc-c-code,\.sc-c-name\)\s*\{\s*position: static/);
  assert.match(css, /flex-wrap: nowrap;\s*overflow-x: auto/);
  assert.match(css, /body:has\(\.score-cell-input:focus\) #help-fab/);
});
