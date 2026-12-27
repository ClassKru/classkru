'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { mockReply, validateAnswer, registry, cleanContext, cleanHistory, cleanTeacherText, cleanToolResult, validateToolReply } = require('../server/lib/navigation');
const briefs = require('../server/lib/brief-store');
const { createHandler } = require('../server/handlers/navigation');
let exchangeTime = Date.now();

function exchange(body, options = {}) {
  let statusCode;
  let payload;
  const res = {
    setHeader() {},
    status(code) { statusCode = code; return this; },
    json(value) { payload = value; return this; }
  };
  const req = { method: 'POST', headers: {}, body };
  const now = options.now || (() => exchangeTime);
  if (!options.now) exchangeTime += 60_001;
  const defaultTestProvider = async (message, context) => ({ ...mockReply(message, context), readIntent: null });
  const handler = createHandler({
    authenticate: options.authenticate || (async () => ({ id: 'teacher-test' })),
    originIsValid: options.originIsValid || (() => true),
    provider: Object.hasOwn(options, 'provider') ? options.provider : defaultTestProvider,
    continuationSecret: options.continuationSecret || 'test-only-continuation-secret',
    env: { CLASSKRU_AI_NAV_ENABLED: options.disabled ? 'false' : 'true', CLASSKRU_AI_NAV_MODEL: 'openai/test-model', ...(options.env || {}) },
    now,
    isDeveloper: options.isDeveloper || undefined
  });
  return handler(req, res).then(() => ({ statusCode, payload }));
}

test('Thai questions and read-only navigation resolve to registered actions', () => {
  const examples = [
    ['ClassKru ทำอะไรได้บ้าง?', null],
    ['พาไปหน้าเช็กชื่อ', 'checkin'],
    ['อยากสร้างรายวิชา', 'add_class'],
    ['เพิ่มนักเรียนยังไง?', 'add_student']
  ];
  for (const [question, target] of examples) {
    const answer = validateAnswer(mockReply(question, { selectedClassId: 'owned-class' }));
    assert.equal(answer.action?.target || null, target);
    if (target) assert.ok(registry.some(entry => entry.id === target));
  }
});

test('class-dependent request falls back to choosing a classroom', () => {
  assert.equal(mockReply('พาไปหน้าเช็กชื่อ').action.target, 'classrooms');
  assert.equal(mockReply('เพิ่มนักเรียนยังไง?').action.target, 'classrooms');
});

test('unregistered commands and executable text cannot become actions', () => {
  assert.throws(() => validateAnswer({ reply: 'done', action: { type: 'navigate', target: 'delete_student' } }), /action_not_allowed/);
  assert.throws(() => validateAnswer({ reply: 'done', action: { type: 'javascript', target: 'dashboard', code: 'alert(1)' } }), /action_not_allowed/);
});

test('history is bounded before it reaches the provider', () => {
  const history = Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x'.repeat(900) }));
  const cleaned = cleanHistory(history);
  assert.equal(cleaned.length, 8);
  assert.ok(cleaned.every(turn => turn.content.length === 800));
});

test('provider context keeps only a verified screen hint, a class-presence bit, and explicit safe preferences', () => {
  assert.deepEqual(cleanContext({
    screen: 'scores', selectedClassId: 'private-class-id', hasSelectedClass: true,
    preferences: ['ชอบตอบสั้น', 'คะแนน 95 ของนักเรียน', 'ห้องเรียน ม.3/2', 'อยากให้เรียกห้อง ม.๓/๒', 'อยากให้เรียก Ｍ．３／２', 'ใช้ภาษาไทย']
  }), { screen: 'scores', hasSelectedClass: true, preferences: ['ชอบตอบสั้น', 'ใช้ภาษาไทย'] });
  assert.deepEqual(cleanContext({ screen: 'forged-screen', selectedClassId: 'private-class-id' }), {
    screen: 'unknown', hasSelectedClass: true, preferences: []
  });
});

test('provider context can carry a safe current room label without its private class ID', () => {
  assert.deepEqual(cleanContext({
    screen: 'scores', hasSelectedClass: true,
    currentClass: { subject: 'คณิตศาสตร์', className: 'ม.3/1', academicYear: 2569, id: 'private-room-id' }
  }), {
    screen: 'scores', hasSelectedClass: true, preferences: [],
    currentClass: { subject: 'คณิตศาสตร์', className: 'ม.3/1', academicYear: 2569 }
  });
});

test('Unicode room-like preferences are absent from provider context', async () => {
  let receivedContext;
  const result = await exchange({
    message: 'ช่วยอธิบายเมนูนี้',
    context: { screen: 'scores', preferences: ['อยากให้เรียกห้อง ม.๓/๒', 'ชอบตอบสั้น'] }
  }, {
    provider: async (_message, context) => {
      receivedContext = context;
      return { reply: 'อธิบายเมนูได้ค่ะ', action: null, readIntent: null };
    }
  });
  assert.equal(result.statusCode, 200);
  assert.deepEqual(receivedContext.preferences, ['ชอบตอบสั้น']);
  assert.doesNotMatch(JSON.stringify(receivedContext), /๓|２/);
});

test('API denies access without a teacher session and when disabled', async () => {
  assert.equal((await exchange({ message: 'พาไปหน้าเช็กชื่อ' }, { authenticate: async () => null })).statusCode, 401);
  assert.equal((await exchange({ message: 'พาไปหน้าเช็กชื่อ' }, { disabled: true })).payload.error, 'navigation_disabled');
});

test('API handles unavailable provider without navigating or mutating', async () => {
  const result = await exchange({ message: 'พาไปหน้าเช็กชื่อ' }, { provider: async () => { throw new Error('offline'); } });
  assert.equal(result.statusCode, 502);
  assert.equal(result.payload.error, 'provider_unavailable');
  assert.equal(result.payload.action, undefined);
});

test('API rejects an ungrounded classroom count when the model skips the read tool', async () => {
  for (const reply of ['มีนักเรียน 14 คนค่ะ', 'มีนักเรียนสิบสี่คนค่ะ']) {
    const result = await exchange({ message: 'ห้องนี้มีนักเรียนขาดกี่คน' }, {
      provider: async () => ({ reply, action: null, readIntent: null })
    });
    assert.equal(result.statusCode, 502);
    assert.equal(result.payload.error, 'invalid_ai_response');
  }
  const clarification = await exchange({ message: 'ห้องนี้มีนักเรียนกี่คน' }, {
    provider: async () => ({ reply: 'ต้องการตรวจห้องไหนคะ?', action: null, readIntent: null })
  });
  assert.equal(clarification.statusCode, 200);
  assert.equal(clarification.payload.reply, 'ต้องการตรวจห้องไหนคะ?');
});

test('API rejects a provider action outside the registry', async () => {
  const result = await exchange({ message: 'ลบข้อมูล' }, { provider: async () => ({ reply: 'ลบแล้ว', action: { type: 'navigate', target: 'delete_all' }, readIntent: null }) });
  assert.equal(result.statusCode, 502);
  assert.equal(result.payload.error, 'action_not_allowed');
});

test('API response is read-only guidance for an owned classroom context', async () => {
  const result = await exchange({ message: 'พาไปหน้าเช็กชื่อ', context: { screen: 'dashboard', selectedClassId: 'owned-class' } });
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.payload.action, { type: 'navigate', target: 'checkin', highlight: true });
});

test('API first returns a structured read intent and then composes from a validated local aggregate', async () => {
  const intent = { metric: 'grade_count', scope: 'selected_class', grade: '3', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null };
  const toolResult = {
    kind: 'classroom_read', metric: 'grade_count', status: 'ok', scope: 'selected_class',
    classLabel: 'คณิตศาสตร์ · ม.3/1 · ปีการศึกษา 2569', academicYear: 2569, date: null,
    grade: '3', attendanceStatus: '', count: 2, total: 4, complete: 3, incomplete: 1,
    items: 2, recorded: 5, missing: 3, membershipsMayOverlap: false, source: 'account', reason: null
  };
  const phases = [];
  const provider = async (_message, _context, _history, options) => {
    phases.push(options.mode);
    return options.mode === 'interpret'
      ? { answer: { reply: 'กำลังตรวจคำถามเกรด ๓ สำหรับห้อง ม.3/1 ค่ะ', action: null, readIntent: intent }, provider: 'openrouter', modelId: 'openai/test-model', usage: { total_tokens: 8 } }
      : { answer: { reply: 'คณิตศาสตร์ ม.๓/๑ มีผู้ได้เกรด 3 จำนวน ๒ คนค่ะ', action: null, readIntent: null }, provider: 'openrouter', modelId: 'openai/test-model', usage: { total_tokens: 6 } };
  };
  const interpreted = await exchange({ message: 'ห้องนี้มีเกรด๓ กี่คน', context: { screen: 'scores', hasSelectedClass: true } }, { provider });
  assert.equal(interpreted.statusCode, 200);
  assert.equal(interpreted.payload.readIntent.metric, 'grade_count');
  assert.equal(interpreted.payload.reply, '', 'pre-tool model wording must never reach the UI');
  const mismatched = await exchange({
    message: 'ห้องนี้มีเกรด๓ กี่คน', mode: 'compose',
    toolResult: { ...toolResult, metric: 'roster_count', grade: '', count: 4 },
    context: { screen: 'scores', hasSelectedClass: true }, conversationId: interpreted.payload.conversationId,
    continuationToken: interpreted.payload.continuationToken
  }, { provider });
  assert.equal(mismatched.statusCode, 409);
  assert.equal(mismatched.payload.error, 'invalid_tool_result');
  const composed = await exchange({
    message: 'ห้องนี้มีเกรด๓ กี่คน', mode: 'compose', toolResult,
    context: { screen: 'scores', hasSelectedClass: true }, conversationId: interpreted.payload.conversationId,
    continuationToken: interpreted.payload.continuationToken
  }, { provider });
  assert.equal(composed.statusCode, 200);
  assert.equal(composed.payload.phase, 'compose');
  assert.equal(composed.payload.reply, 'คณิตศาสตร์ {{room}} มีผู้ได้เกรด {{grade}} จำนวน {{count}} คนค่ะ');
  assert.deepEqual(phases, ['interpret', 'compose']);
});

test('compose retries one invalid model draft with the same provider and accepts only grounded placeholders', async () => {
  const intent = { metric: 'grade_count', scope: 'selected_class', grade: '3', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null };
  const toolResult = {
    kind: 'classroom_read', metric: 'grade_count', status: 'ok', scope: 'selected_class',
    classLabel: 'คณิตศาสตร์ · ม.3/1 · ปีการศึกษา 2569', academicYear: 2569, date: null,
    grade: '3', attendanceStatus: '', count: 2, total: 4, complete: 3, incomplete: 1,
    items: 2, recorded: 5, missing: 3, membershipsMayOverlap: false, source: 'account', reason: null
  };
  const calls = [];
  const provider = async (_message, _context, _history, options) => {
    calls.push({ mode: options.mode, repairAttempt: options.repairAttempt });
    if (options.mode === 'interpret') return { answer: { reply: 'กำลังตรวจค่ะ', action: null, readIntent: intent }, modelId: 'openai/test-model' };
    if (!options.repairAttempt) return { answer: { reply: 'เกรด 3 มี 2 คนค่ะ', action: null, readIntent: null }, modelId: 'openai/test-model' };
    return { answer: { reply: 'คณิตศาสตร์ {{room}} มีผู้ได้เกรด {{grade}} จำนวน {{count}} คนค่ะ', action: null, readIntent: null }, modelId: 'openai/test-model' };
  };
  const interpreted = await exchange({ message: 'ห้องนี้มีเกรด 3 กี่คน' }, { provider });
  assert.equal(interpreted.statusCode, 200);
  const composed = await exchange({
    message: 'ห้องนี้มีเกรด 3 กี่คน', mode: 'compose', toolResult,
    conversationId: interpreted.payload.conversationId, continuationToken: interpreted.payload.continuationToken
  }, { provider });
  assert.equal(composed.statusCode, 200, JSON.stringify(composed.payload));
  assert.equal(composed.payload.reply, 'คณิตศาสตร์ {{room}} มีผู้ได้เกรด {{grade}} จำนวน {{count}} คนค่ะ');
  assert.deepEqual(calls, [
    { mode: 'interpret', repairAttempt: false },
    { mode: 'compose', repairAttempt: false },
    { mode: 'compose', repairAttempt: true }
  ]);
});

test('compose stays an honest error when the one model repair is still ungrounded', async () => {
  const intent = { metric: 'grade_count', scope: 'selected_class', grade: '3', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null };
  const toolResult = {
    kind: 'classroom_read', metric: 'grade_count', status: 'ok', scope: 'selected_class',
    classLabel: 'คณิตศาสตร์ · ม.3/1 · ปีการศึกษา 2569', academicYear: 2569, date: null,
    grade: '3', attendanceStatus: '', count: 2, total: 4, complete: 3, incomplete: 1,
    items: 2, recorded: 5, missing: 3, membershipsMayOverlap: false, source: 'account', reason: null
  };
  const calls = [];
  const provider = async (_message, _context, _history, options) => {
    calls.push(options.repairAttempt);
    return options.mode === 'interpret'
      ? { answer: { reply: 'กำลังตรวจค่ะ', action: null, readIntent: intent }, modelId: 'openai/test-model' }
      : { answer: { reply: 'เกรด 3 มี 2 คนค่ะ', action: null, readIntent: null }, modelId: 'openai/test-model' };
  };
  const interpreted = await exchange({ message: 'ห้องนี้มีเกรด 3 กี่คน' }, { provider });
  const composed = await exchange({
    message: 'ห้องนี้มีเกรด 3 กี่คน', mode: 'compose', toolResult,
    conversationId: interpreted.payload.conversationId, continuationToken: interpreted.payload.continuationToken
  }, { provider });
  assert.equal(composed.statusCode, 502);
  assert.equal(composed.payload.error, 'invalid_ai_response');
  assert.equal(composed.payload.reply, undefined, 'never replace a failed model response with a canned count');
  assert.deepEqual(calls, [false, false, true]);
});

test('named classroom grade interpretation accepts realistic numeric preambles but returns only the structured intent', async () => {
  const intent = { metric: 'grade_count', scope: 'requested_class', grade: '3', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null };
  const result = await exchange({
    message: 'วิชาคณิตศาสตร์ ป.3/1 มีนักเรียนได้เกรด 3 กี่คน',
    context: { screen: 'dashboard', hasSelectedClass: false }
  }, {
    provider: async () => ({
      answer: { reply: 'กำลังตรวจวิชาคณิตศาสตร์ ป.3/1 ว่ามีนักเรียนได้เกรด 3 กี่คนค่ะ', action: null, readIntent: intent },
      provider: 'openrouter', modelId: 'openai/test-model'
    })
  });
  assert.equal(result.statusCode, 200, JSON.stringify(result.payload));
  assert.equal(result.payload.reply, '');
  assert.deepEqual(result.payload.readIntent, intent);
});

test('stateless continuation survives a cold handler between interpretation and composition', async () => {
  const intent = { metric: 'roster_count', scope: 'selected_class', grade: '', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null };
  const toolResult = {
    kind: 'classroom_read', metric: 'roster_count', status: 'ok', scope: 'selected_class',
    classLabel: 'คณิตศาสตร์ · ม.3/1 · ปีการศึกษา 2569', academicYear: 2569, date: null, grade: '', attendanceStatus: '',
    count: 4, total: 4, complete: null, incomplete: null, items: null, recorded: null, missing: null,
    membershipsMayOverlap: false, source: 'account', reason: null
  };
  const provider = async (_message, _context, _history, options) => options.mode === 'interpret'
    ? { answer: { reply: 'กำลังตรวจค่ะ', action: null, readIntent: intent }, modelId: 'openai/test-model' }
    : { answer: { reply: '{{class}} มี {{count}} คนค่ะ', action: null, readIntent: null }, modelId: 'openai/test-model' };
  const interpreted = await exchange({ message: 'ห้องนี้มีกี่คน' }, { provider });
  assert.equal(interpreted.statusCode, 200);
  const coldInstanceCompose = await exchange({
    message: 'ห้องนี้มีกี่คน', mode: 'compose', toolResult,
    conversationId: interpreted.payload.conversationId, continuationToken: interpreted.payload.continuationToken
  }, { provider });
  assert.equal(coldInstanceCompose.statusCode, 200, JSON.stringify(coldInstanceCompose.payload));
  assert.match(coldInstanceCompose.payload.continuationToken, /^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/u);
});

test('continuation signature is bound to its authenticated user and rejects tampering', async () => {
  const provider = async () => ({ reply: 'พร้อมค่ะ', action: null, readIntent: null });
  const interpreted = await exchange({ message: 'อธิบายภาพรวม ClassKru' }, { provider });
  const token = interpreted.payload.continuationToken;
  const [payload, signature] = token.split('.');
  const tamperedToken = `${payload.startsWith('A') ? 'B' : 'A'}${payload.slice(1)}.${signature}`;
  const request = { message: 'ต่อจากเดิม', mode: 'compose', toolResult: {}, conversationId: interpreted.payload.conversationId };
  const tampered = await exchange({ ...request, continuationToken: tamperedToken }, { provider });
  assert.equal(tampered.statusCode, 409);
  assert.equal(tampered.payload.error, 'invalid_continuation');
  const wrongUser = await exchange({ ...request, continuationToken: token }, {
    provider, authenticate: async () => ({ id: 'another-teacher' })
  });
  assert.equal(wrongUser.statusCode, 409);
  assert.equal(wrongUser.payload.error, 'invalid_continuation');
});

test('room selection blocked step preserves its signed navigation continuation through verified choice', async () => {
  const provider = async (_message, _context, _history, options) => options.mode === 'interpret'
    ? { reply: 'กำลังเปิดรายชื่อนักเรียนค่ะ', action: { type: 'navigate', target: 'add_student', highlight: true }, readIntent: null }
    : { reply: options.toolResult.status === 'blocked' ? 'ยังเปิดไม่สำเร็จค่ะ: {{routeStatus}}' : 'เปิดรายชื่อนักเรียนแล้วค่ะ: {{routeStatus}}', action: null, readIntent: null };
  const conversationId = '00000000-0000-4000-8000-000000000017';
  const interpreted = await exchange({ message: 'เพิ่มนักเรียนยังไง?', conversationId }, { provider });
  assert.equal(interpreted.statusCode, 200);
  const blocked = await exchange({
    message: 'เพิ่มนักเรียนยังไง?', mode: 'compose', conversationId,
    continuationToken: interpreted.payload.continuationToken,
    toolResult: { kind: 'navigation_result', status: 'blocked', target: 'add_student', screen: 'dashboard', guided: false, guidance: null, classLabel: null, reason: 'class_selection_required' }
  }, { provider });
  assert.equal(blocked.statusCode, 200);
  const verified = await exchange({
    message: 'เพิ่มนักเรียนยังไง?', mode: 'compose', conversationId,
    continuationToken: blocked.payload.continuationToken,
    toolResult: { kind: 'navigation_result', status: 'verified', target: 'add_student', screen: 'students', guided: true, guidance: 'add-control', classLabel: 'คณิตศาสตร์ · ม.3/1', reason: null }
  }, { provider });
  assert.equal(verified.statusCode, 200);
  assert.equal(verified.payload.reply, 'เปิดรายชื่อนักเรียนแล้วค่ะ: {{routeStatus}}');
});

test('API refuses a success claim when the browser reports blocked navigation', async () => {
  const provider = async (_message, _context, _history, options) => options.mode === 'interpret'
    ? { reply: 'กำลังเปิดค่ะ', action: { type: 'navigate', target: 'add_student', highlight: true }, readIntent: null }
    : { reply: 'เปิดรายชื่อนักเรียนเรียบร้อยแล้วค่ะ {{routeStatus}}', action: null, readIntent: null };
  const interpreted = await exchange({ message: 'เพิ่มนักเรียนยังไง?' }, { provider });
  const result = await exchange({
    message: 'เพิ่มนักเรียนยังไง?', mode: 'compose', conversationId: interpreted.payload.conversationId,
    continuationToken: interpreted.payload.continuationToken,
    toolResult: { kind: 'navigation_result', status: 'blocked', target: 'add_student', screen: 'dashboard', guided: false, guidance: null, classLabel: null, reason: 'class_selection_required' }
  }, { provider });
  assert.equal(result.statusCode, 502);
  assert.equal(result.payload.error, 'invalid_ai_response');
});

test('self-consistent forged aggregate is trusted only as caller-local output, not cross-account data', async () => {
  const intent = { metric: 'grade_count', scope: 'selected_class', grade: '3', attendanceStatus: '', date: '', granularity: 'unspecified', academicYear: null };
  const provider = async (_message, _context, _history, options) => options.mode === 'interpret'
    ? { answer: { reply: 'กำลังตรวจค่ะ', action: null, readIntent: intent }, modelId: 'openai/test-model' }
    : { answer: { reply: '{{class}} มีผู้ได้เกรด {{grade}} จำนวน {{count}} คนค่ะ', action: null, readIntent: null }, modelId: 'openai/test-model' };
  const interpreted = await exchange({ message: 'ห้องนี้มีเกรด 3 กี่คน' }, { provider });
  const forgedButConsistent = {
    kind: 'classroom_read', metric: 'grade_count', status: 'ok', scope: 'selected_class',
    classLabel: 'ห้องของผู้ร้องขอ', academicYear: 2569, date: null, grade: '3', attendanceStatus: '',
    count: 99, total: 99, complete: 99, incomplete: 0, items: 1, recorded: 99, missing: 0,
    membershipsMayOverlap: false, source: 'account', reason: null
  };
  const composed = await exchange({
    message: 'ห้องนี้มีเกรด 3 กี่คน', mode: 'compose', toolResult: forgedButConsistent,
    conversationId: interpreted.payload.conversationId, continuationToken: interpreted.payload.continuationToken
  }, { provider });
  assert.equal(composed.statusCode, 200, JSON.stringify(composed.payload));
  assert.equal(composed.payload.reply, '{{class}} มีผู้ได้เกรด {{grade}} จำนวน {{count}} คนค่ะ');
});

test('API rejects tool composition that did not follow an interpretation in the same conversation', async () => {
  const result = await exchange({
    message: 'ห้องนี้มีนักเรียนกี่คน', mode: 'compose', conversationId: '00000000-0000-4000-8000-000000000007',
    toolResult: {
      kind: 'classroom_read', metric: 'roster_count', status: 'ok', scope: 'selected_class',
      classLabel: 'คณิตศาสตร์ · ม.3/1 · ปีการศึกษา 2569', academicYear: 2569, date: null, grade: '', attendanceStatus: '',
      count: 4, total: 4, complete: null, incomplete: null, items: null, recorded: null, missing: null,
      membershipsMayOverlap: false, source: 'account', reason: null
    }
  });
  assert.equal(result.statusCode, 409);
  assert.equal(result.payload.error, 'invalid_tool_result');
});

test('conversation pins its selected provider model across interpretation and composition', async () => {
  const settings = { CLASSKRU_AI_NAV_MODEL: 'openai/model-a' };
  const provider = async (_message, _context, _history, options) => options.mode === 'interpret'
    ? { answer: { reply: 'กำลังตรวจค่ะ', action: null, readIntent: null } }
    : { answer: { reply: 'ตรวจสอบแล้วค่ะ', action: null, readIntent: null } };
  const first = await exchange({ message: 'อธิบายภาพรวม ClassKru', context: {} }, { provider, env: settings, isDeveloper: () => true });
  assert.equal(first.payload.modelId, 'openai/model-a');
  settings.CLASSKRU_AI_NAV_MODEL = 'openai/model-b';
  const second = await exchange({ message: 'อธิบายภาพรวม ClassKru', context: {}, conversationId: first.payload.conversationId, continuationToken: first.payload.continuationToken }, { provider, env: settings, isDeveloper: () => true });
  assert.equal(second.payload.modelId, 'openai/model-a');
});

test('production handler reports missing provider configuration instead of using a mock', async () => {
  const result = await exchange({ message: 'ช่วยอธิบายเมนูนี้' }, { provider: null });
  assert.equal(result.statusCode, 502);
  assert.equal(result.payload.error, 'provider_not_configured');
});

test('personal names, student codes and individual marks are removed before model context', () => {
  assert.match(cleanTeacherText('นักเรียนชื่อสมชายได้กี่คะแนน'), /ข้อมูลรายบุคคล/);
  assert.match(cleanTeacherText('คะแนน 78 ของนักเรียนคนนี้'), /ข้อมูลรายบุคคล/);
  assert.equal(cleanTeacherText('ห้องนี้มีเกรด๓ กี่คน'), 'ห้องนี้มีเกรด๓ กี่คน');
  assert.match(cleanHistory([{ role: 'user', content: 'รหัสนักเรียน 65001 ได้คะแนน 78' }])[0].content, /ข้อมูลรายบุคคล/);
});

test('compose rejects forged, incomplete or inconsistent tool results', () => {
  assert.throws(() => cleanToolResult({ kind: 'classroom_read', metric: 'grade_count', status: 'ok', scope: 'selected_class', count: 99, source: 'account', forged: true }), /invalid_tool_result/);
  assert.throws(() => cleanToolResult({ kind: 'classroom_read', metric: 'score_summary', status: 'ok', scope: 'selected_class', classLabel: 'คณิตศาสตร์ ม.3/1', items: 2, total: 4, complete: 2, incomplete: 1, recorded: 5, missing: 3, source: 'account' }), /invalid_tool_result/);
  assert.throws(() => cleanToolResult({
    kind: 'classroom_read', metric: 'grade_count', status: 'ok', scope: 'selected_class', classLabel: 'คณิตศาสตร์ · ม.3/1',
    grade: '3', count: 4, total: 4, complete: 2, incomplete: 2, items: 1, recorded: 4, missing: 0, source: 'account'
  }), /invalid_tool_result/);
  assert.throws(() => cleanToolResult({
    kind: 'navigation_result', status: 'verified', target: 'add_student', screen: 'dashboard', guided: true,
    guidance: 'add-control', classLabel: 'คณิตศาสตร์ · ม.3/1'
  }), /invalid_tool_result/);
  assert.throws(() => validateToolReply('{{class}} มีนักเรียนสิบสี่คน โดยเกรด {{grade}} มี {{count}} คนค่ะ', {
    kind: 'classroom_read', metric: 'grade_count', status: 'ok', classLabel: 'คณิตศาสตร์ ม.3/1', grade: '3', count: 2
  }), /invalid_ai_response/);
  const groundedGradeResult = {
    kind: 'classroom_read', metric: 'grade_count', status: 'ok', classLabel: 'คณิตศาสตร์ · ม.3/1 · ปีการศึกษา 2569',
    academicYear: 2569, grade: '3', count: 2
  };
  assert.equal(
    validateToolReply('คณิตศาสตร์ ม.๓/๑ ปีการศึกษา ๒๕๖๙ มีผู้ได้เกรด ๓ จำนวน ๒ คนค่ะ', groundedGradeResult),
    'คณิตศาสตร์ {{room}} ปีการศึกษา {{year}} มีผู้ได้เกรด {{grade}} จำนวน {{count}} คนค่ะ'
  );
  assert.throws(() => validateToolReply('คณิตศาสตร์ ม.3/1 มีผู้ได้เกรด 3 จำนวน 14 คนค่ะ', groundedGradeResult), /invalid_ai_response/);
  const blockedNavigation = {
    kind: 'navigation_result', status: 'blocked', target: 'add_student', screen: 'dashboard', guided: false,
    guidance: null, classLabel: null, reason: 'class_selection_required'
  };
  assert.throws(() => validateToolReply('เปิดรายชื่อนักเรียนเรียบร้อยแล้วค่ะ {{routeStatus}}', blockedNavigation), /invalid_ai_response/);
  assert.throws(() => validateToolReply('ทำรายการเสร็จเรียบร้อยแล้วค่ะ {{routeStatus}}', blockedNavigation), /invalid_ai_response/);
  assert.throws(() => validateToolReply('ยังเปิดไม่สำเร็จค่ะ', blockedNavigation), /invalid_ai_response/);
  assert.equal(validateToolReply('ยังเปิดไม่สำเร็จค่ะ: {{routeStatus}}', blockedNavigation), 'ยังเปิดไม่สำเร็จค่ะ: {{routeStatus}}');
  const verifiedNavigation = { ...blockedNavigation, status: 'verified', screen: 'students', classLabel: 'คณิตศาสตร์ · ม.3/1', reason: null };
  assert.throws(() => validateToolReply('ยังเปิดรายชื่อนักเรียนไม่ได้ค่ะ {{routeStatus}}', verifiedNavigation), /invalid_ai_response/);
  assert.ok(briefs.catalog().versions.some(version => version.id === 'v5'));
});

test('browser executor rejects unregistered or unowned destinations before routing', async () => {
  const navigationCalls = [];
  const element = () => ({ style: {}, hidden: true, append() {}, addEventListener() {}, setAttribute() {} });
  const document = { createElement: element, body: { append() {} }, querySelector: () => null };
  const appState = { activeWebScreen: 'dashboard', classes: [] };
  const window = { addEventListener() {} };
  const location = { hash: '' };
  const source = fs.readFileSync(path.join(__dirname, '../frontend/js/classkru-ai-actions.js'), 'utf8');
  vm.runInNewContext(source, {
    document, window, appState, location,
    fetch: async () => ({ ok: true, json: async () => registry }),
    navigateToWebScreen: (screen, classId) => {
      navigationCalls.push([screen, classId]);
      appState.activeWebScreen = screen;
      location.hash = classId ? `#${screen}:${classId}` : `#${screen}`;
    },
    getScreenFromHash: () => 'dashboard', cancelAnimationFrame() {}, requestAnimationFrame() {}
  });
  assert.equal((await window.ClassKruAiActions.execute({ type: 'navigate', target: 'delete_all' })).reason, 'action_not_allowed');
  assert.equal((await window.ClassKruAiActions.execute({ type: 'navigate', target: 'checkin' })).reason, 'class_required');
  assert.equal(navigationCalls.length, 0);
  appState.classes.push({ id: 'outside-class' });
  assert.equal((await window.ClassKruAiActions.execute({ type: 'navigate', target: 'checkin' }, { classId: 'outside-class' })).ok, true);
  assert.equal(navigationCalls[0][0], 'checkin');
  assert.equal(navigationCalls[0][1], 'outside-class');
});
