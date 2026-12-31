const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function context(extra = {}) {
  const sandbox = { window: { innerWidth: 390, innerHeight: 844 }, document: { addEventListener() {} },
    Intl, Date, navigator: { userAgent: 'synthetic' }, location: { origin: 'https://example.test', pathname: '/index.html', hash: '#private' },
    ...extra };
  vm.createContext(sandbox);
  return sandbox;
}
function load(sandbox, path) { vm.runInContext(fs.readFileSync(path, 'utf8'), sandbox, { filename: path }); }

test('New Year greeting follows inclusive Bangkok calendar dates', () => {
  const sandbox = context();
  load(sandbox, 'js/whats-new.js');
  const period = sandbox.window.isClassKruNewYearPeriod;
  for (const [instant, expected] of [
    ['2026-12-30T16:59:59Z', false], ['2026-12-30T17:00:00Z', true],
    ['2027-01-07T16:59:59Z', true], ['2027-01-07T17:00:00Z', false],
    ['2027-03-01T00:00:00Z', false]
  ]) assert.equal(period(new Date(instant)), expected, instant);
});

test('weekly display uses elapsed time per account across years and versions', () => {
  let now = 0;
  const storage = new Map([['classkru_whats_new_seen:old:teacher-b', '1']]);
  const localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value)
  };
  const Clock = class extends Date { static now() { return now; } };
  const sandbox = context({ Date: Clock, localStorage });
  const source = fs.readFileSync('js/whats-new.js', 'utf8');
  // Expose the actual scheduling helpers only inside this test's VM.
  vm.runInContext(source.replace('  Object.assign(window,',
    '  window.scheduleTest = { markShown, wasShownWithinWeek };\n  Object.assign(window,'), sandbox);
  const { markShown, wasShownWithinWeek } = sandbox.window.scheduleTest;
  const week = 7 * 24 * 60 * 60 * 1000;
  assert.equal(wasShownWithinWeek('teacher-a'), false);
  markShown('teacher-a');
  assert.equal(storage.get('classkru_whats_new_last_shown:teacher-a'), '0');
  assert.equal(wasShownWithinWeek('teacher-a'), true);
  assert.equal(wasShownWithinWeek('teacher-b'), false, 'legacy version keys have no timestamp');
  now = week - 1;
  assert.equal(wasShownWithinWeek('teacher-a'), true);
  now = week;
  assert.equal(wasShownWithinWeek('teacher-a'), false);
  now = Date.parse('2026-12-31T23:59:00Z');
  markShown('teacher-a');
  now += 2 * 60 * 1000;
  assert.equal(wasShownWithinWeek('teacher-a'), true, 'year rollover does not reset the interval');
  assert.equal(wasShownWithinWeek('teacher-b'), false);
});

test('weekly display tolerates unavailable storage and invalid timestamps', () => {
  let stored = 'not-a-timestamp';
  let unavailable = false;
  const localStorage = {
    getItem() { if (unavailable) throw Error('unavailable'); return stored; },
    setItem() { if (unavailable) throw Error('unavailable'); }
  };
  const sandbox = context({ Date: class extends Date { static now() { return 1000; } }, localStorage });
  const source = fs.readFileSync('js/whats-new.js', 'utf8');
  vm.runInContext(source.replace('  Object.assign(window,',
    '  window.scheduleTest = { markShown, wasShownWithinWeek };\n  Object.assign(window,'), sandbox);
  const { markShown, wasShownWithinWeek } = sandbox.window.scheduleTest;
  for (stored of ['', 'NaN', '-1', '999999999999']) assert.equal(wasShownWithinWeek('teacher'), false);
  unavailable = true;
  markShown('teacher');
  assert.equal(wasShownWithinWeek('teacher'), true);
  assert.equal(wasShownWithinWeek('another'), false);
});

test('feedback binds account, omits hash when specified and verifies an uncertain retry', async () => {
  const writes = [];
  let user = { id: 'teacher-a' }, existing = null;
  const client = {
    auth: { getUser: async () => ({ data: { user } }) },
    from(table) {
      assert.equal(table, 'issue_reports');
      const query = {
        async insert(payload) {
          writes.push(payload);
          if (existing) return { error: { code: '23505' } };
          existing = payload;
          return { error: null };
        },
        select() { return this; }, eq() { return this; },
        async maybeSingle() { return { data: existing, error: null }; }
      };
      return query;
    }
  };
  const sandbox = context({ supabaseClient: client });
  load(sandbox, 'js/help.js');
  const send = vm.runInContext('sendClassKruFeedback', sandbox);
  const request = { category: 'feature', message: 'ทดสอบข้อเสนอ', expectedUserId: 'teacher-a',
    reportId: 'report-a', pageUrl: 'https://example.test/index.html' };
  await send(request);
  await send(request);
  assert.equal(writes.length, 2);
  assert.equal(writes[0].page_url, request.pageUrl);
  assert.equal(writes[0].status, 'new');
  assert.equal(writes[0].reporter_id, 'teacher-a');
  await assert.rejects(send({ ...request, message: 'ข้อความที่เปลี่ยนไป' }), /feedback_submit_failed/);
  user = { id: 'teacher-b' };
  await assert.rejects(send(request), /feedback_auth_required/);
  await assert.rejects(send({ ...request, message: 'สั้น' }), /invalid_feedback/);
  assert.equal(writes.length, 3);
});

test('legacy category fallback is limited to a missing category column', async () => {
  const writes = [];
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: 'teacher' } } }) },
    from() { return { async insert(payload) {
      writes.push(payload);
      return writes.length === 1 ? { error: { code: 'PGRST204', message: 'category column missing' } } : { error: null };
    } }; }
  };
  const sandbox = context({ supabaseClient: client });
  load(sandbox, 'js/help.js');
  await vm.runInContext('sendClassKruFeedback', sandbox)({ category: 'issue', message: 'รายละเอียดปัญหา' });
  assert.equal(writes.length, 2);
  assert.equal(writes[1].category, undefined);
  assert.match(writes[1].browser_info, /feedback-category:issue/);
});
