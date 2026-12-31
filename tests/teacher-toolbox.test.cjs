const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = p => fs.readFileSync(p, 'utf8');
function fixture() {
  const store = new Map([['classmanager_email','teacher@example.test']]), calls = [];
  const context = vm.createContext({
    localStorage: {getItem:k => store.get(k) ?? null, setItem:(k,v) => store.set(k,v)},
    appState:{classes:[{id:'a',academicYear:2569},{id:'b',academicYear:2568}]},
    swipeClassId:'a', getClassAcademicYear:c => c.academicYear, getCurrentThaiAcademicYear:() => 2569,
    getTodayString:() => '2026-12-03', document:{getElementById:() => null},
    navigateToWebScreen:(...args) => calls.push(['navigate',...args]),
    openQrScoreScanner:(...args) => calls.push(['qr',...args]),
    openStudentQrCards:(...args) => calls.push(['print',...args]),
    setScoreWorkspaceMode:(...args) => calls.push(['score-mode',...args]),
    showToast:(...args) => calls.push(['toast',...args])
  });
  const shared = read('js/shared-utils.js');
  vm.runInContext(shared.slice(shared.indexOf('function ckUiIcon(')), context);
  vm.runInContext(read('js/tools.js'), context);
  return {context,store,calls,run:code => vm.runInContext(code, context)};
}
test('all classroom activities and real shortcut categories are available', () => {
  const {run} = fixture();
  assert.equal(run("TEACHING_TOOLS.length"), 5);
  assert.equal(run("new Set(toolboxItems().map(t=>t.id)).size"), 13);
  assert.equal(run("toolboxItems().every(t=>!!toolboxIcon(t.icon))"), true);
});
test('shortcuts bind to selected class and refuse missing class', () => {
  const {run,calls} = fixture();
  run("runTool('score-report'); runTool('qr-score'); runTool('print-qr')");
  assert.deepEqual(calls, [['navigate','scores','a'],['score-mode','report-summary','a'],['qr','a'],['print','a']]);
  run("swipeClassId=null; runTool('checkin')");
  assert.equal(calls.at(-1)[0], 'toast');
});
test('opening tools leaves existing saved preferences untouched', () => {
  const {run,store} = fixture();
  const key = 'classkru-toolbox:teacher%40example.test';
  store.set(key, '{"favorites":["timer"],"recent":["timer"]}');
  run("runTool('qr-score'); runTool('checkin'); runTool('scores'); runTool('report')");
  assert.equal(store.get(key), '{"favorites":["timer"],"recent":["timer"]}');
  assert.equal(run("typeof ckToolboxPreferences"), 'undefined');
  assert.doesNotMatch(run("teachingToolCardsHtml()"), /data-tb-star|รายการโปรด/);
});
test('navigation icons render before shared utilities are loaded', () => {
  const shell = read('js/shell.js');
  const source = shell.slice(shell.indexOf('const APP_NAVIGATION ='), shell.indexOf('function renderAppNavigation()'));
  const context = vm.createContext({});
  vm.runInContext(source, context);
  const count = vm.runInContext('APP_NAVIGATION.length', context);
  assert.ok(count >= 11);
  const nav = vm.runInContext("APP_NAVIGATION.map(item => navigationButton(item,'desktop'))", context);
  for (const html of nav) {
    assert.match(html, /<svg/);
    assert.match(html, /aria-label=/);
    assert.doesNotMatch(html, /<i /);
  }
});
