const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const html=fs.readFileSync('student-qr-cards.html','utf8');
function render(classes,classId='a') {
  const codes=[], elements=new Map();
  function element(){return {children:[],className:'',textContent:'',classList:{add(){}},append(...n){this.children.push(...n)},appendChild(n){this.children.push(n)}}}
  const document={getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id)},createElement:element};
  function QRCode(target,options){codes.push(options.text)} QRCode.CorrectLevel={M:1};
  const state={classes};
  const ctx={document,QRCode,URLSearchParams,location:{search:'?classId='+classId},localStorage:{getItem:k=>k==='classmanager_email'?'teacher@example.test':JSON.stringify(state)}};
  vm.runInNewContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1],ctx);
  return {codes,print:document.getElementById('print-btn')};
}
test('prints codes where unique and scoped IDs for missing or duplicate codes',()=>{
  const {codes,print}=render([{id:'a',students:[{id:'s1',studentCode:'001'},{id:'s2',studentCode:'002'},{id:'s3',studentCode:'002'},{id:'s4'}]},
    {id:'b',students:[{id:'s5',studentCode:'003'}]}]);
  assert.deepEqual(codes,['CKSTU:001','CKSTU:a:s2','CKSTU:a:s3','CKSTU:a:s4']);assert.equal(print.disabled,false);
});
test('code and ID collisions use scoped IDs; missing identity cannot print',()=>{
  const {codes,print}=render([{id:'a',students:[{id:'s1',studentCode:'s2'},{id:'s2',studentCode:'001'},{}]}]);
  assert.deepEqual(codes,['CKSTU:a:s1','CKSTU:001']);assert.equal(print.disabled,false);
  assert.equal(render([{id:'a',students:[{}]}]).print.disabled,true);
  assert.equal(render([], 'missing').print.disabled,undefined);
});
test('separate subject memberships do not invalidate a selected room card',()=>{
  const {codes,print}=render([{id:'a',students:[{id:'math-id',studentCode:'001'}]},
    {id:'b',students:[{id:'thai-id',studentCode:'001'}]}]);
  assert.deepEqual(codes,['CKSTU:001']);assert.equal(print.disabled,false);
});
