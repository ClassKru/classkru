const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = p => fs.readFileSync(p,'utf8');
test('three overview headers contain only their title', () => {
  const html=read('index.html'), library=read('js/content-library.js');
  assert.match(html,/teaching-tools-head compact-page-title"><h2 class="card-title">กล่องเครื่องมือครู<\/h2><\/section>/);
  assert.match(html,/games-hero card compact-page-title"><h2 class="card-title">เกมการศึกษา<\/h2><\/section>/);
  assert.match(library,/cl-hero card compact-page-title"><h2 class="card-title">สร้างสื่อการสอน<\/h2><\/section>/);
  assert.match(library,/data-library-search/);
});
test('toolbox removes search while keeping category and class controls', () => {
  const html=read('index.html'), tools=read('js/tools.js'), css=read('css/teacher-toolbox.css');
  assert.doesNotMatch(html,/toolbox-search|tb-search/);
  assert.doesNotMatch(tools,/teachingToolsSearch|toolbox-search/);
  assert.doesNotMatch(css,/toolbox-search|tb-search/);
  assert.match(html,/id="teaching-tools-year"/);
  assert.match(html,/id="teaching-tools-class"/);
  assert.match(html,/role="group" aria-label="เครื่องมือทั้งหมด"/);
  assert.match(tools,/data-tb-category/);
});

test('three compact headers have distinct local graphics and no external assets',()=>{
  const css=fs.readFileSync('css/compact-headers.css','utf8');
  for (const id of ['tools','library','games']) {
    assert.match(css,new RegExp('#web-screen-'+id+' \\.compact-page-title::after'));
  }
  assert.equal((css.match(/background-image: url\("data:image\/svg\+xml/g)||[]).length,3);
  assert.match(css,/content: "" !important/);
});
test('compact artwork resets inherited Phase 3 photo framing', () => {
  const css=read('css/compact-headers.css');
  for (const property of ['position: static !important','inset: auto !important',
    'transform: none !important','border: 0 !important','box-shadow: none !important',
    'background-size: contain !important','background-repeat: no-repeat !important']) {
    assert.ok(css.includes(property), property);
  }
});
