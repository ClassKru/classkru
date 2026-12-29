'use strict';

const { registry, cleanContext, cleanHistory, cleanTeacherText, cleanToolResult } = require('./navigation');
const { buildV3Messages } = require('./prompt-context');

const legacySchema = Object.freeze({
  type: 'object', additionalProperties: false, required: ['reply', 'action'],
  properties: {
    reply: { type: 'string' },
    action: {
      type: ['object', 'null'], additionalProperties: false, required: ['type', 'target', 'highlight'],
      properties: {
        type: { type: 'string', enum: ['navigate'] },
        target: { type: 'string', enum: registry.map(entry => entry.id) },
        highlight: { type: 'boolean' }
      }
    }
  }
});

const readIntentSchema = Object.freeze({
  type: ['object', 'null'], additionalProperties: false,
  required: ['metric', 'scope', 'grade', 'attendanceStatus', 'date', 'granularity', 'academicYear'],
  properties: {
    metric: { type: 'string', enum: ['roster_count', 'grade_count', 'attendance_count', 'score_summary'] },
    scope: { type: 'string', enum: ['selected_class', 'requested_class', 'academic_year', 'all_classes', 'needs_clarification'] },
    grade: { type: 'string', enum: ['', '4', '3.5', '3', '2.5', '2', '1.5', '1', '0'] },
    attendanceStatus: { type: 'string', enum: ['', 'present', 'absent', 'late', 'leave', 'unmarked'] },
    date: { type: 'string', pattern: '^(|today|selected|clarify|[0-9]{4}-[0-9]{2}-[0-9]{2})$' },
    granularity: { type: 'string', enum: ['day', 'lesson', 'unspecified'] },
    academicYear: { type: ['integer', 'null'] }
  }
});

const phaseOneSchema = Object.freeze({
  type: 'object', additionalProperties: false, required: ['reply', 'action', 'readIntent'],
  properties: { ...legacySchema.properties, readIntent: readIntentSchema }
});

const composeSchema = Object.freeze({
  type: 'object', additionalProperties: false, required: ['reply', 'action', 'readIntent'],
  properties: {
    reply: { type: 'string' },
    action: { type: 'null' },
    readIntent: { type: 'null' }
  }
});

function positiveInt(value, fallback, max) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? Math.min(number, max) : fallback;
}

function requiredComposeTokenGroups(toolResult) {
  if (toolResult?.kind === 'navigation_result') return [['routeStatus']];
  if (toolResult?.kind !== 'classroom_read') return [];
  const hasCompactRoom = /(?:ป|ม)\.?\s*[\p{N}]+(?:\s*\/\s*[\p{N}]+)?/iu.test(String(toolResult.classLabel || ''));
  const classToken = hasCompactRoom ? ['class', 'room'] : ['class'];
  if (toolResult.status === 'ok') {
    if (toolResult.metric === 'grade_count') return [['grade'], ['count'], classToken];
    if (toolResult.metric === 'attendance_count') return [['count'], ['date'], classToken];
    if (toolResult.metric === 'roster_count') return [['count']];
    if (toolResult.metric === 'score_summary') return [['items'], ['complete'], ['incomplete'], ['recorded'], ['missing'], classToken];
  }
  if (toolResult.status === 'no_records') return [['date'], classToken];
  if (toolResult.status === 'no_score_items') return [classToken];
  return [];
}

function composeTokenInstruction(toolResult, repairAttempt) {
  const groups = requiredComposeTokenGroups(toolResult);
  const required = groups.map(group => group.map(key => `{{${key}}}`).join(' หรือ ')).join(', ');
  const base = required
    ? `องค์ประกอบที่ต้องมีใน reply นี้: ${required}. ใส่ token ตามตัวอักษรทุกตัว ห้ามพิมพ์ค่าตัวเลขของ token เอง; ระบบจะแทนด้วยค่าจากผล tool ที่ตรวจแล้ว`
    : 'อธิบายสถานะตามผล tool โดยไม่เพิ่มตัวเลขหรืออ้างข้อมูลนอกผลนั้น';
  const zeroCount = toolResult?.kind === 'classroom_read' && toolResult.status === 'ok'
    && ['grade_count', 'attendance_count', 'roster_count'].includes(toolResult.metric) && toolResult.count === 0
    ? ' แม้ count เป็นศูนย์ก็ต้องใส่ {{count}} อย่างชัดเจน เช่น “มี {{count}} คน” ห้ามตัดจำนวนออกหรือเปลี่ยนเป็นข้อสรุปที่ไม่ระบุจำนวน' : '';
  const roomGuidance = groups.some(group => group.includes('class'))
    ? ' ถ้าข้อความมีชื่อวิชาหรือปีการศึกษาอยู่แล้ว ให้เลือก {{room}} เพื่อแสดงเฉพาะรหัสห้อง; ใช้ {{class}} เมื่อระบุป้ายห้องเต็มในประโยคเดียว' : '';
  const retry = repairAttempt
    ? ' ร่างก่อนหน้าไม่ผ่านการตรวจรูปแบบ ให้เขียนคำตอบใหม่ทั้งหมดโดยไม่กล่าวถึงการตรวจหรือร่างก่อนหน้า และทำตาม token ที่กำหนดครบถ้วน' : '';
  return `\nข้อกำหนดรูปแบบคำตอบจากผลที่ตรวจแล้ว: ${base}.${zeroCount}${roomGuidance}${retry}`;
}

async function respond({ message, context, history, brief, actionRegistry, mode = 'interpret', toolResult = null, repairAttempt = false, env = process.env, fetchImpl = globalThis.fetch }) {
  const apiKey = String(env.CLASSKRU_AI_NAV_OPENROUTER_API_KEY || env.OPENROUTER_API_KEY || '');
  const modelId = String(env[brief.config.modelEnv] || env[brief.config.fallbackModelEnv] || '');
  if (!apiKey || !modelId) throw Object.assign(new Error('provider_not_configured'), { code: 'provider_not_configured' });
  if (!['interpret', 'compose'].includes(mode) || (mode === 'compose' && brief.id !== 'v5')) {
    throw Object.assign(new Error('invalid_ai_response'), { code: 'invalid_ai_response' });
  }
  const safeContext = cleanContext(context);
  const safeMessage = cleanTeacherText(message);
  const safeHistory = cleanHistory(history);
  const safeToolResult = mode === 'compose' ? cleanToolResult(toolResult) : null;

  const messages = brief.id === 'v3'
    ? buildV3Messages({ message: safeMessage, context: safeContext, history: safeHistory, brief, actionRegistry })
    : (() => {
      const allowedActions = actionRegistry.map(({ id, screen, label, requiresClass }) => ({ id, screen, label, requiresClass: Boolean(requiresClass) }));
      const systemPrompt = [
        brief.system,
        brief.navigation,
        `\nบริบทปัจจุบัน (ข้อมูลอ้างอิงเท่านั้น): ${JSON.stringify(safeContext)}\nAction Registry ที่อนุญาต (เลือก target จาก id เท่านั้น): ${JSON.stringify(allowedActions)}\nส่งกลับ JSON ตาม schema; เมื่อไม่ควรนำทางให้ action เป็น null.\n`
      ];
      if (brief.id === 'v5') {
        systemPrompt.push('ตอบภาษาไทยสั้นตรงประเด็น วางผลที่ตรวจสอบได้ก่อนใน 1–2 ประโยค ถ้าข้อมูลไม่พอให้ถามทีละเรื่อง ห้ามเดาจำนวน ห้อง วันที่ หรืออ้างว่าเปิดหน้า/บันทึกแล้วโดยไม่มีผลยืนยัน เมื่อมีทางเลือกให้บอกขั้นต่อไปสั้น ๆ การเช็กชื่อ QR เป็นการเปิดหน้าที่ครูกดยืนยันเอง ห้ามสั่งบันทึกหรือส่งข้อมูลส่วนบุคคล');
        systemPrompt.push(mode === 'compose'
          ? `\nขั้นตอน compose: ระบบดำเนินการ tool ในแอปและส่งผลที่ตรวจสอบแล้วด้านล่าง ใช้เฉพาะผลนั้นในการตอบ ห้ามเพิ่มหรือคาดเดาตัวเลข ห้ามเรียก tool ซ้ำหรือส่ง action/readIntent ในขั้นนี้ หาก status ไม่ใช่ ok ให้บอกข้อจำกัดตามผลอย่างตรงไปตรงมา และคงขอบเขต/วันที่/วิชาที่ระบุไว้\nผล tool ที่ผ่าน allowlist แล้ว: ${JSON.stringify(safeToolResult)}${composeTokenInstruction(safeToolResult, repairAttempt)}`
          : '\nขั้นตอน interpret: เข้าใจเจตนาจากภาษาธรรมชาติ ใช้ readIntent เฉพาะคำถามข้อมูลห้อง/คะแนน/เช็กชื่อที่รองรับ และส่งเฉพาะ metric/filter ใน allowlist ห้ามคำนวณหรือแต่งตัวเลข หากต้องเลือกห้อง/วันที่/คาบ ให้ตอบถามเฉพาะสิ่งที่ขาดและให้ readIntent เป็น null หรือ scope=needs_clarification. ห้ามมี action และ readIntent พร้อมกัน. หากต้องนำทางให้ใช้ action จาก registry. เมื่อมี readIntent ค่า reply เป็นข้อมูล protocol ก่อน tool ที่เซิร์ฟเวอร์จะทิ้ง ไม่แสดงให้ครูเห็น และห้ามใส่ผลรวมที่ยังไม่ตรวจ; สามารถทวนตัวเลขที่เป็นเพียงชั้น/ห้อง/เกรด/วันที่จากคำถามได้. คำตอบที่ครูเห็นต้องเกิดหลัง browser tool อ่านข้อมูลจริงและ model compose เท่านั้น');
      }
      const systemText = systemPrompt.join('\n\n');
      return [
        { role: 'system', content: systemText },
        ...safeHistory.slice(-positiveInt(brief.config.maxHistoryTurns, 8, 16)).map(turn => ({ role: turn.role === 'assistant' ? 'assistant' : 'user', content: String(turn?.content || '').slice(0, 800) })).filter(turn => turn.content),
        { role: 'user', content: safeMessage }
      ];
    })();

  let response;
  try {
    response = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`,
        ...(env.OPENROUTER_SITE_URL ? { 'HTTP-Referer': env.OPENROUTER_SITE_URL } : {}),
        'X-Title': 'ClassKru Navigation AI'
      },
      signal: AbortSignal.timeout(positiveInt(brief.config.timeoutMs, 25000, 60000)),
      body: JSON.stringify({
        model: modelId, messages,
        max_tokens: positiveInt(brief.config.maxTokens, 650, 1200),
        provider: { data_collection: 'deny', require_parameters: true },
        response_format: { type: 'json_schema', json_schema: { name: mode === 'compose' ? 'classkru_ai_verified_tool_reply' : 'classkru_ai_interpretation', strict: true, schema: mode === 'compose' ? composeSchema : brief.id === 'v5' ? phaseOneSchema : legacySchema } }
      })
    });
  } catch (error) {
    const code = error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'provider_timeout' : 'provider_unavailable';
    throw Object.assign(new Error(code), { code });
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(response.status === 429 ? 'provider_rate_limited' : 'provider_unavailable'), { code: response.status === 429 ? 'provider_rate_limited' : 'provider_unavailable' });
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw Object.assign(new Error('invalid_ai_response'), { code: 'invalid_ai_response' });
  let answer;
  try { answer = JSON.parse(content); } catch (_) { throw Object.assign(new Error('invalid_ai_response'), { code: 'invalid_ai_response' }); }
  return { answer, usage: payload.usage || null, modelId, provider: 'openrouter' };
}

module.exports = { respond, schema: legacySchema, phaseOneSchema, composeSchema };
