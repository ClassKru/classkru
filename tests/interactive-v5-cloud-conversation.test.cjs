'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createCloudConversation } = require('../api/_lib/interactive-v5/cloud/cloud-conversation');

function memoryStore() {
  const rows = new Map();
  return {
    async create(id, state) { if (rows.has(id)) throw new Error('duplicate'); const row = { id, revision: 0, state: structuredClone(state) }; rows.set(id, row); return structuredClone(row); },
    async get(id) { const row = rows.get(id); return row ? structuredClone(row) : null; },
    async update(id, revision, state) { const row = rows.get(id); if (!row || row.revision !== revision) throw new Error('conflict'); const next = { ...row, revision: revision + 1, state: structuredClone(state) }; rows.set(id, next); return structuredClone(next); }
  };
}

test('V5 idea discovery uses its dedicated prompt context and is idempotent', async () => {
  const store = memoryStore();
  const observed = [];
  const client = {
    createConversation: () => ({ id: 'new-id', revision: 0, turns: [], draft: {}, status: 'draft' }),
    async reply({ conversation, teacherMessage }) {
      observed.push({ idea_discovery_context: conversation.idea_discovery_context, teacherMessage });
      return { conversation: { ...conversation, idea_discovery_context: null, turns: [{ id: 'turn-1', role: 'assistant', content: 'ลองทำสื่อเรื่องแรงโน้มถ่วง' }], last_reply: 'ลองทำสื่อเรื่องแรงโน้มถ่วง' } };
    }
  };
  const service = createCloudConversation({ store, conversationClient: client, teacherId: '4fd1ac02-31e2-4e0a-9897-392ad93fa3b2' });
  const first = await service.startIdeaDiscovery({ subjectStatus: 'unavailable', startKey: 'idea-start-1', message: '' });
  const second = await service.startIdeaDiscovery({ subjectStatus: 'unavailable', startKey: 'idea-start-1', message: '' });
  assert.equal(first.context_status, 'unavailable');
  assert.equal(second.conversation.id, first.conversation.id);
  assert.equal(observed.length, 1);
  assert.deepEqual(observed[0].idea_discovery_context, { subjects: [] });
});

test('conversation quota key is bound to the conversation and request idempotency key', async () => {
  const store=memoryStore();
  let observed;
  const client={
    createConversation:()=>({id:'new-id',revision:0,turns:[],draft:{},status:'draft'}),
    async reply(input){observed=input.quotaKey;return {conversation:{...input.conversation,turns:[{role:'assistant',content:'สังเคราะห์'}]}};}
  };
  const service=createCloudConversation({store,conversationClient:client,teacherId:'4fd1ac02-31e2-4e0a-9897-392ad93fa3b2'});
  const conversation=await service.start(null,'quota-start-1');
  await service.send(conversation.id,'สวัสดี','quota-message-1');
  assert.equal(observed,`conversation:${conversation.id}:quota-message-1`);
});

test('benchmark conversation attempts close with an observed outcome until generation is queued', async () => {
  const store = memoryStore();
  const experimentUpdates = [];
  const benchmarkStore = {
    async startExperiment() {},
    async updateExperiment(experimentId, patch) { experimentUpdates.push({ experimentId, patch }); }
  };
  const client = {
    createConversation: () => ({ id:'new-id', revision:0, turns:[], draft:{}, status:'draft' }),
    async reply({ conversation }) {
      return { conversation:{ ...conversation, turns:[{ role:'assistant', content:'คำตอบสังเคราะห์' }] } };
    }
  };
  const service = createCloudConversation({ store, conversationClient:client, benchmarkStore, teacherId:'4fd1ac02-31e2-4e0a-9897-392ad93fa3b2' });
  const conversation = await service.start(null, 'benchmark-start-1', 'normal', null, { test_name:'Synthetic test' }, true);
  const completed = await service.send(conversation.id, 'ช่วยคิดกิจกรรมสังเคราะห์', 'benchmark-message-1', { benchmarkEnabled:true });
  assert.equal(completed.benchmark.experiment_status, 'conversation_succeeded');
  assert.ok(completed.benchmark.completed_at);
  assert.equal(experimentUpdates.at(-1).experimentId, completed.benchmark.experiment_id);
  assert.equal(experimentUpdates.at(-1).patch.experiment_status, 'conversation_succeeded');
  assert.equal(experimentUpdates.at(-1).patch.job_id, null);
});

test('failed benchmark conversations close as failed without claiming a generation job', async () => {
  const store = memoryStore();
  const experimentUpdates = [];
  const benchmarkStore = {
    async startExperiment() {},
    async updateExperiment(experimentId, patch) { experimentUpdates.push({ experimentId, patch }); }
  };
  const client = {
    createConversation: () => ({ id:'new-id', revision:0, turns:[], draft:{}, status:'draft' }),
    async reply() { throw Object.assign(new Error('provider unavailable'), { code:'provider_unavailable' }); }
  };
  const service = createCloudConversation({ store, conversationClient:client, benchmarkStore, teacherId:'4fd1ac02-31e2-4e0a-9897-392ad93fa3b2' });
  const conversation = await service.start(null, 'benchmark-fail-start', 'normal', null, { test_name:'Synthetic failure' }, true);
  await assert.rejects(service.send(conversation.id, 'prompt', 'benchmark-fail-message', { benchmarkEnabled:true }), { code:'provider_unavailable' });
  const saved = await store.get(conversation.id);
  assert.equal(saved.state.conversation.benchmark.experiment_status, 'conversation_failed');
  assert.equal(experimentUpdates.at(-1).patch.experiment_status, 'conversation_failed');
  assert.equal(experimentUpdates.at(-1).patch.job_id, null);
});
