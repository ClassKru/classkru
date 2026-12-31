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
