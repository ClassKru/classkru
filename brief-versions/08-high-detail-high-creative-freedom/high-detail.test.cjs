'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const id = path.basename(__dirname);
const previous = '07-minimal-instruction';
const root = path.resolve(__dirname,'../..');
const roles = ['conversation','architect','builder'];
function load(folder) {
  return roles.map(role => require(path.join(root,'brief-versions',folder,role+'-prompts')).buildRequest);
}
const [talk, plan, build] = load(id);
const data = message => JSON.parse(message.content.slice(message.content.indexOf('\n')+1));
const three = {media:{rendering_strategy:'html-css-three-js'}};
const revision = {instruction:'ใช้สีเดิม เปลี่ยนขนาดตัวหนังสือ',intent:{category:'visual'},html:'<main>ฉบับเดิม</main>',previousSpecification:three};

test('all versions and all three roles remain available', () => {
  const catalog = require('../../api/_lib/interactive-v5/cloud/brief-version-catalog').createBriefVersionCatalog({root:path.dirname(__dirname)});
  const ids = catalog.versions().map(v=>v.id);
  for (let i=1;i<=8;i++) {
    const entry = ids.find(x=>x.startsWith('0'+i+'-'));
    assert.ok(entry);
    for(const role of roles) {
      const request=catalog.builder(entry,role)({history:[],draft:{},maxHistoryTurns:16});
      assert.ok(request.systemPrompt.length>0);
      if(i===8) assert.match(request.systemPromptVersion,/high-detail-high-creative-freedom$/);
    }
  }
});

test('original request survives truncation, later correction and full draft stay separate', () => {
  const first={role:'teacher', content:'เปรียบเทียบการเดินทางสองเส้นทาง'};
  const last={role:'teacher',content:'ขอเปลี่ยนหน่วยเป็นนาที ใช้เส้นทางเดิม'};
  const draft={constraints:['สองเส้นทาง'], assumptions:['เดินเท้า']};
  const out=talk({history:[first,{role:'assistant',content:'แสดงเป็นชั่วโมง'},last],maxHistoryTurns:2,draft});
  assert.ok(out.messages[0].content.includes(first.content));
  assert.equal(out.messages.at(-2).content,last.content);
  assert.deepEqual(data(out.messages.at(-1)), draft);
  const long={role:'teacher',content:'ก'.repeat(5000)+'จบ'};
  assert.equal(talk({history:[long],maxHistoryTurns:16}).messages[0].content,long.content);
  assert.equal(talk({history:[first,last],maxHistoryTurns:16}).messages.length,3);
});

test('ideas only on opening turn, separate mode and interaction', () => {
  const open={ideaDiscoveryContext:{subjects:[]},mediaMode:'3d'};
  assert.match(talk(open).systemPrompt,/3D with local Three.js/);
  assert.match(talk(open).systemPrompt,/help finding an idea/);
  assert.doesNotMatch(talk({...open,history:[{role:'assistant',content:'เสนอ'}]}).systemPrompt,/help finding an idea/);
  assert.match(talk({}).systemPrompt,/normal, non-3D/);
  assert.throws(()=>talk({mediaMode:'auto'}),{code:'media_mode_invalid'});
});

test('architect keeps input and revisions in the existing contract',()=>{
  const brief={design_context:{recent_conversation:[{role:'teacher',content:'ให้ดูอย่างเดียว'}]},constraints:['ไม่แสดงปุ่ม']};
  const req=plan(brief,revision);
  assert.deepEqual(data(req.messages[0]),brief);
  assert.deepEqual(data(req.messages[1]).previous_specification,three);
  for(const s of ['45000','"deny"','"1.1"','presentation_strategy','acceptance_criteria','teacher_review_required','interaction_preference'])assert.ok(req.systemPrompt.includes(s));
  assert.doesNotMatch(plan(brief).systemPrompt,/Revise the previous specification/);
});

test('3D, repair and revision can be combined without leaking into 2D',()=>{
  const repair={issues:['image_alt_missing'],artifact:{html:'<img>'}};
  for(const spec of [{},three]) for(const change of [null,revision]) for(const fix of [null,repair]) {
    const out=build(spec,change,fix);
    assert.equal(out.messages.length,1+Number(!!change)+Number(!!fix));
    assert.deepEqual(data(out.messages[0]),spec);
    assert.equal(out.systemPrompt.split("import * as THREE from '/vendor/three.module.js';").length-1, Number(spec===three));
    assert.equal(out.systemPrompt.includes('previous validated HTML'),!!change);
    assert.equal(out.systemPrompt.includes('Diagnose each listed failure'),!!fix);
    if(change) assert.equal(data(out.messages[1]).previous_html,revision.html);
    if(fix) assert.deepEqual(data(out.messages.at(-1)).validation_issues,repair.issues);
    for(const word of ['sandbox','external resources','keyboard','<!doctype html>'])assert.ok(out.systemPrompt.includes(word));
  }
});

test('measure actual system instructions and check subject neutrality',()=>{
  for(const version of [previous,id]){
    const [c,a,b]=load(version);
    const out=[c({}),a({}),b({}),b(three)].map(r=>r.systemPrompt);
    if(version===id)assert.doesNotMatch(out.join(' '),/magnet|แม่เหล็ก/i);
    const [conversation,architect,normal,spatial]=out.map(s=>s.length);
    console.log(version,{conversation,architect,normal,spatial,total2d:conversation+architect+normal,total3d:conversation+architect+spatial});
  }
  assert.equal(fs.existsSync(path.join(__dirname,'กฎกลาง.md')),true);
});
