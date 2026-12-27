'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const id = path.basename(__dirname);
const root = path.resolve(__dirname, '../..');
const roles = ['conversation', 'architect', 'builder'];
const [talk, plan, build] = roles.map(role => require('./' + role + '-prompts').buildRequest);
const data = msg => JSON.parse(msg.content.slice(msg.content.indexOf('\n') + 1));
const brief = { brief_id: 'test', revision: 1, design_context: { media_mode: '3d', recent_conversation: ['หมุนกล้องและเลือกดาว'] } };
const spec = { media: { rendering_strategy: 'html-css-three-js' } };
const change = { instruction: 'ปรับสีอย่างเดียว', intent: { category: 'visual' }, previousSpecification: spec, html: '<p>เดิม</p>' };

test('06 keeps optional guidance separate from the teacher and the draft', () => {
  const draft = { topic: 'ดาว', constraints: ['หมุนกล้อง', 'เลือกดาว'] };
  const req = talk({ draft, maxHistoryTurns: 2, history: [
    { role: 'user', content: 'เก่า' }, { role: 'assistant', content: 'ลองดูดาว' },
    { role: 'user', content: 'หมุนกล้องและเลือกดาว' }
  ], cardContext: { hint: 'ท้องฟ้า' }, ideaDiscoveryContext: { subjects: [] }, mediaMode: '3d' });
  assert.equal(req.messages.length, 5);
  assert.equal(req.messages[2].role, 'assistant');
  assert.equal(req.messages[3].content, 'หมุนกล้องและเลือกดาว');
  assert.deepEqual(data(req.messages.at(-1)), draft);
  assert.match(req.systemPrompt, /AI ช่วยคิดไอเดียให้/);
  assert.match(req.systemPrompt, /3D with local Three.js/);
  assert.match(talk({}).systemPrompt, /normal, non-3D/);
  assert.doesNotMatch(talk({}).systemPrompt, /AI ช่วยคิดไอเดียให้/);
  assert.throws(() => talk({mediaMode:'unknown'}), {code:'media_mode_invalid'});
});

test('06 architect carries the brief and scopes revisions separately', () => {
  const req = plan(brief, change);
  assert.deepEqual(data(req.messages[0]), brief);
  assert.deepEqual(data(req.messages[1]).previous_specification, spec);
  assert.match(req.systemPrompt, /45000/);
  assert.match(req.systemPrompt, /"deny"/);
  assert.match(req.systemPrompt, /Revise the previous specification/);
  assert.doesNotMatch(plan(brief).systemPrompt, /Revise the previous specification/);
  assert.equal(plan(brief).messages.length, 1);
});

test('06 common rules remain on plain builds without optional branches', () => {
  for (const rendering_strategy of ['html-css-js', 'html-css-svg-js', 'html-css-canvas-js']) {
    const req = build({media:{rendering_strategy}});
    assert.equal(req.messages.length, 1);
    assert.doesNotMatch(req.systemPrompt, /vendor\/|previous HTML|Repair the failed attempt/);
    assert.match(req.systemPrompt, /sandbox/);
    assert.match(req.systemPrompt, /accessible names/);
    assert.match(req.systemPrompt, /<!doctype html>/);
    assert.match(req.systemPrompt, /each answer counts once/);
  }
});

test('06 handles 3D, revision and repair alone and in combination', () => {
  const repair = { issues: ['image_alt_missing'], artifact: {html:'<img>'} };
  for (const rev of [null, change]) for (const fix of [null, repair]) {
    const req = build(spec, rev, fix);
    assert.equal(req.messages.length, 1 + Number(!!rev) + Number(!!fix));
    assert.deepEqual(data(req.messages[0]), spec);
    assert.equal(req.systemPrompt.split("import * as THREE from '/vendor/three.module.js';").length, 2);
    assert.match(req.systemPrompt, /visible fallback/);
    assert.equal(req.systemPrompt.includes('previous HTML'), !!rev);
    assert.equal(req.systemPrompt.includes('Repair the failed attempt'), !!fix);
    if (rev) assert.deepEqual(data(req.messages[1]), { requested_change:rev.instruction, intent:rev.intent, previous_html:rev.html });
    if (fix) assert.deepEqual(data(req.messages.at(-1)), {validation_issues:fix.issues, previous_artifact:fix.artifact});
  }
});

function checkRoles(resolve) {
  for (const role of roles) {
    const req = resolve(role)({});
    assert.match(req.systemPromptVersion, /creative-freedom$/);
    assert.ok(req.systemPrompt && req.messages.length);
  }
}
test('06 has distinct request versions', () => checkRoles(role => require('./'+role+'-prompts').buildRequest));

const catalogFile = path.join(root, 'api/_lib/interactive-v5/cloud/brief-version-catalog.js');
if (fs.existsSync(catalogFile)) test('06 is discoverable through Studio', () => {
  const catalog = require(catalogFile).createBriefVersionCatalog({root:path.dirname(__dirname)});
  assert.ok(catalog.versions().some(entry => entry.id === id));
  checkRoles(role => catalog.builder(id,role));
});

const localFile = path.join(root, 'services/interactive-orchestrator/local-brief-versions.js');
if (fs.existsSync(localFile)) test('06 can be selected in Mini Lab without changing teacher settings', t => {
  const localRoot = fs.mkdtempSync(path.join(os.tmpdir(),'classkru-test-06-'));
  t.after(() => {
    fs.unlinkSync(path.join(localRoot, 'brief-version.json'));
    fs.rmdirSync(localRoot);
  });
  const local = require(localFile).createBriefVersions({root,localRoot});
  assert.equal(local.select(id).selected,id);
  checkRoles(role => local.builder(role));
  assert.equal(local.select('05-visual-refinement-quality').selected, '05-visual-refinement-quality');
});
