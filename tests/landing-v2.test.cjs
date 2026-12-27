'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync(require.resolve('../home.html'),'utf8');
const css=fs.readFileSync(require.resolve('../css/home.css'),'utf8');
test('landing retains OAuth and app forwarding',()=>{
  assert.match(html,/hasOAuthResponse/);
  assert.match(html,/forwardedParams\.delete\('media_test'\)/);
  assert.match(html,/location\.replace\(`index\.html/);
});
test('local assets and approved destinations',()=>{
  for(const url of ['https://www.classkru.com/index.html','https://demo.classkru.com/index.html?demo=1&amp;preview=demo#dashboard','https://www.classkru.com/guide.html','https://www.classkru.com/index.html#help-public']) assert.ok(html.includes(url));
  for(const source of [html,css]) for(const match of source.matchAll(/\/assets\/landing-v2\/[\w.-]+/g)) assert.ok(fs.existsSync('.'+match[0]),match[0]);
  assert.match(css,/prefers-reduced-motion/);
  assert.doesNotMatch(css,/data:font/);
});
test('social footer uses decorative local icons and retains link protections',()=>{
  for(const name of ['line','facebook','tiktok']) {
    assert.ok(fs.existsSync('assets/landing-v2/'+name+'.svg'));
    assert.match(html,new RegExp(name+'\\.svg" alt=""'));
  }
  assert.equal((html.match(/class="network"/g)||[]).length,3);
  assert.match(css,/max-width:780px/);
});
