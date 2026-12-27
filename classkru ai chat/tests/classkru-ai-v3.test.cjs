'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const briefs = require('../server/lib/brief-store');
const navigation = require('../server/lib/navigation');
const openrouter = require('../server/lib/openrouter');

test('V3 remains a compact Developer test brief and V5 is the production default', () => {
  const v1 = briefs.load('v1');
  const v2 = briefs.load('v2');
  const v3 = briefs.load('v3');
  assert.equal(briefs.catalog().activeVersion, 'v5');
  assert.equal(briefs.catalog().defaultVersion, 'v5');
  assert.ok(v3.system.length + v3.navigation.length < v2.system.length + v2.navigation.length);
  assert.match(v3.system, /ประวัติ/);
  assert.match(v3.navigation, /ข้อมูลบัญชี/);
  assert.equal(v1.id, 'v1');
});

test('V3 builds a smaller model context, omits the classroom ID, and preserves follow-up history', async () => {
  const history = [
    { role: 'assistant', content: 'ต้องการให้พาไปหน้าห้องเรียนไหมคะ?' },
    { role: 'user', content: 'พาไปเลย' }
  ];
  let requestBody;
  const result = await openrouter.respond({
    message: 'พาไปเลย',
    context: { screen: 'dashboard', selectedClassId: 'teacher-private-class-id' },
    history,
    brief: briefs.load('v3'),
    actionRegistry: navigation.registry,
    env: { CLASSKRU_AI_NAV_MODEL: 'test/mock-model', CLASSKRU_AI_NAV_OPENROUTER_API_KEY: 'test-only' },
    fetchImpl: async (_url, options) => {
      requestBody = JSON.parse(options.body);
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: JSON.stringify({ reply: 'กำลังเปิดหน้าห้องเรียนค่ะ', action: { type: 'navigate', target: 'classrooms', highlight: false } }) } }] })
      };
    }
  });

  const system = requestBody.messages[0].content;
  assert.equal(result.answer.action.target, 'classrooms');
  assert.ok(system.includes('"hasSelectedClass":true'));
  assert.ok(!system.includes('teacher-private-class-id'));
  assert.deepEqual(requestBody.messages.slice(1, 3), [
    { role: 'assistant', content: history[0].content },
    { role: 'user', content: history[1].content }
  ]);
  assert.equal(requestBody.response_format.json_schema.schema.required.join(','), 'reply,action');

  const registryText = system.match(/Action Registry ที่อนุญาต: (\[[^\n]*\])/);
  assert.ok(registryText);
  const sentActions = JSON.parse(registryText[1]);
  assert.equal(sentActions.length, navigation.registry.length);
  assert.ok(sentActions.every(action => !Object.hasOwn(action, 'screen')));
  assert.ok(sentActions.every(action => navigation.registry.some(entry => entry.id === action.id)));
});

test('V2 prompt construction remains on its existing path', async () => {
  let requestBody;
  await openrouter.respond({
    message: 'พาไปหน้าตารางสอน',
    context: { screen: 'dashboard', selectedClassId: 'v2-context-id' },
    history: [],
    brief: briefs.load('v2'),
    actionRegistry: navigation.registry,
    env: { CLASSKRU_AI_NAV_MODEL: 'test/mock-model', CLASSKRU_AI_NAV_OPENROUTER_API_KEY: 'test-only' },
    fetchImpl: async (_url, options) => {
      requestBody = JSON.parse(options.body);
      return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ reply: 'กำลังเปิดหน้าตารางสอนค่ะ', action: { type: 'navigate', target: 'timetable', highlight: false } }) } }] }) };
    }
  });
  const allowedActions = navigation.registry.map(({ id, screen, label, requiresClass }) => ({ id, screen, label, requiresClass: Boolean(requiresClass) }));
  const expectedSystemPrompt = [
    briefs.load('v2').system,
    briefs.load('v2').navigation,
    `\nบริบทปัจจุบัน (ข้อมูลอ้างอิงเท่านั้น): ${JSON.stringify({ screen: 'dashboard', hasSelectedClass: true, preferences: [] })}\nAction Registry ที่อนุญาต (เลือก target จาก id เท่านั้น): ${JSON.stringify(allowedActions)}\nส่งกลับ JSON ตาม schema; เมื่อไม่ควรนำทางให้ action เป็น null.\n`
  ].join('\n\n');
  assert.equal(requestBody.messages[0].content, expectedSystemPrompt);
});

test('V5 sends a strict read intent to the selected API model without private classroom data', async () => {
  const brief = briefs.load('v5');
  const intent = { metric: 'grade_count', scope: 'selected_class', grade: '3', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null };
  let requestBody;
  const result = await openrouter.respond({
    message: 'ห้องนี้มีเกรด๓ กี่คน',
    context: { screen: 'scores', selectedClassId: 'private-class-id', hasSelectedClass: true, academicYear: 2569 },
    history: [{ role: 'user', content: 'ชื่อของนักเรียนสมชาย' }],
    brief, actionRegistry: navigation.registry, mode: 'interpret',
    env: { CLASSKRU_AI_NAV_MODEL: 'openai/test-model', CLASSKRU_AI_NAV_OPENROUTER_API_KEY: 'test-only' },
    fetchImpl: async (_url, options) => {
      requestBody = JSON.parse(options.body);
      return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ reply: 'กำลังตรวจสอบค่ะ', action: null, readIntent: intent }) } }] }) };
    }
  });
  assert.equal(result.answer.readIntent.metric, 'grade_count');
  assert.deepEqual(requestBody.response_format.json_schema.schema.required, ['reply', 'action', 'readIntent']);
  assert.match(requestBody.messages[0].content, /เซิร์ฟเวอร์จะทิ้ง/);
  assert.equal(requestBody.provider.data_collection, 'deny');
  assert.match(requestBody.messages[0].content, /“ห้องนี้มีเกรด 3 กี่คน”/);
  assert.ok(!JSON.stringify(requestBody.messages).includes('private-class-id'));
  assert.ok(!JSON.stringify(requestBody.messages).includes('สมชาย'));
  assert.match(requestBody.messages.at(-1).content, /ห้องนี้มีเกรด๓ กี่คน/);
});

test('V5 compose receives only a minimal verified aggregate for model wording', async () => {
  const brief = briefs.load('v5');
  const toolResult = { kind: 'classroom_read', metric: 'attendance_count', status: 'ok', scope: 'selected_class', classLabel: 'คณิตศาสตร์ · ม.3/1 · ปีการศึกษา 2569', academicYear: 2569, date: '2026-12-03', grade: '', attendanceStatus: 'absent', count: 1, total: 14, complete: null, incomplete: null, items: null, recorded: null, missing: null, membershipsMayOverlap: false, source: 'account', reason: null };
  let requestBody;
  const result = await openrouter.respond({
    message: 'ห้องนี้มีนักเรียนขาดกี่คน', context: { screen: 'checkin', hasSelectedClass: true }, history: [], brief,
    actionRegistry: navigation.registry, mode: 'compose', toolResult,
    env: { CLASSKRU_AI_NAV_MODEL: 'openai/test-model', CLASSKRU_AI_NAV_OPENROUTER_API_KEY: 'test-only' },
    fetchImpl: async (_url, options) => {
      requestBody = JSON.parse(options.body);
      return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ reply: '{{class}} มีผู้ขาดวันที่ {{date}} จำนวน {{count}} คนค่ะ', action: null, readIntent: null }) } }] }) };
    }
  });
  assert.equal(result.answer.reply, '{{class}} มีผู้ขาดวันที่ {{date}} จำนวน {{count}} คนค่ะ');
  const system = requestBody.messages[0].content;
  assert.match(system, /"metric":"attendance_count"/);
  assert.match(system, /"count":1/);
  assert.ok(!system.includes('student-secret'));
  assert.ok(!/ชื่อส่วนตัว|student-secret/u.test(system));
});

test('V5 compose repair prompt names mandatory grounded tokens and zero-count handling', async () => {
  const brief = briefs.load('v5');
  const toolResult = {
    kind: 'classroom_read', metric: 'grade_count', status: 'ok', scope: 'selected_class',
    classLabel: 'คณิตศาสตร์ · ม.3/1 · ปีการศึกษา 2569', academicYear: 2569, date: null,
    grade: '3', attendanceStatus: '', count: 0, total: 14, complete: 14, incomplete: 0,
    items: 2, recorded: 28, missing: 0, membershipsMayOverlap: false, source: 'account', reason: null
  };
  let requestBody;
  const result = await openrouter.respond({
    message: 'ห้องนี้มีเกรด 3 กี่คน', context: { screen: 'scores', hasSelectedClass: true }, history: [], brief,
    actionRegistry: navigation.registry, mode: 'compose', toolResult, repairAttempt: true,
    env: { CLASSKRU_AI_NAV_MODEL: 'openai/test-model', CLASSKRU_AI_NAV_OPENROUTER_API_KEY: 'test-only' },
    fetchImpl: async (_url, options) => {
      requestBody = JSON.parse(options.body);
      return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ reply: 'คณิตศาสตร์ {{room}} เกรด {{grade}} มี {{count}} คนค่ะ', action: null, readIntent: null }) } }] }) };
    }
  });
  assert.equal(result.answer.reply, 'คณิตศาสตร์ {{room}} เกรด {{grade}} มี {{count}} คนค่ะ');
  const system = requestBody.messages[0].content;
  assert.match(system, /องค์ประกอบที่ต้องมีใน reply นี้/);
  assert.match(system, /\{\{grade\}\}/);
  assert.match(system, /\{\{count\}\}/);
  assert.match(system, /\{\{class\}\} หรือ \{\{room\}\}/);
  assert.match(system, /แม้ count เป็นศูนย์ก็ต้องใส่ \{\{count\}\}/);
  assert.match(system, /ร่างก่อนหน้าไม่ผ่านการตรวจรูปแบบ/);
});
