'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const storage=new Map();
const ctx=vm.createContext({relationalTeacherIdValue:'teacher-a',localStorage:{getItem:k=>storage.get(k)??null}});
const source=fs.readFileSync(require.resolve('../js/classrooms.js'),'utf8');
vm.runInContext(source.slice(source.indexOf('const STUDIO_COVERS')),ctx);
test('cover keys isolate accounts and rooms',()=>{
  const key=ctx.studioCoverKey('a','room');
  assert.notEqual(key,ctx.studioCoverKey('b','room'));
  assert.notEqual(key,ctx.studioCoverKey('a','other'));
  assert.equal(ctx.studioCoverKey('','room'),null);
  storage.set(ctx.studioCoverKey('teacher-a','room'),JSON.stringify({kind:'color',value:'#123abc'}));
  assert.equal(ctx.studioReadCover({id:'room'}).value,'#123abc');
  assert.equal(ctx.studioReadCover({id:'other'}),null);
});
test('reject invalid stored covers',()=>{
  for(const choice of [{kind:'art',value:99},{kind:'color',value:'red;evil'},{kind:'photo',value:'https://example.test/a.jpg'}])
    assert.equal(ctx.studioValidCover(choice),false);
  assert.equal(ctx.studioValidCover({kind:'art',value:26}),true);
});

test('cover dialog has an accessible name',()=>{
  assert.match(source,/dialog\.setAttribute\('aria-label', 'เปลี่ยนปกห้องเรียน'\)/);
});
