'use strict';

const crypto = require('node:crypto');
const { isConfigured } = require('./config');
const { validateConfirmedBrief, normalizeSpecification, codedError } = require('./contracts');
const { buildRequest } = require('./prompts');
const { withCardGuidance } = require('../studio-cards');
const { plannerContext } = require('../engine-registry/registry');

function withEngineContext(request, brief) {
  const context = plannerContext(brief);
  const candidates = context.candidates.map(({ id, name, version, capabilities, importUrl }) => ({ id, name, version, capabilities, import_url:importUrl, suggested: context.suggested.includes(id) }));
  return Object.freeze({
    ...request,
    messages: [...request.messages, { role:'user', content:
      'Approved local Engine Registry. Select only listed IDs in engine_plan.engines and give a concise reason. An empty list is valid. A suggested flag is only a hint. Use only the exact same-origin import_url values for selected engines. MapLibre, Cesium, Turf, and satellite lessons must use teacher-provided or inline data without network. Never request online map tiles, imagery, weather, geocoding, or other external data.\n'
      + JSON.stringify(candidates) + '\nSelection notes\n' + context.runtime
    }]
  });
}

function createPromptArchitectService({ provider, config, buildRequest: selectedBuildRequest = buildRequest } = {}) {
  if (!provider || typeof provider.respond !== 'function') throw new TypeError('prompt_architect_provider_required');
  if (!isConfigured(config)) throw codedError('prompt_architect_not_configured');
  return Object.freeze({
    async createSpecification({ confirmedBrief, benchmark = null, quotaKey = crypto.randomUUID() }) {
      const brief = validateConfirmedBrief(confirmedBrief);
      const context = plannerContext(brief);
      const request = withEngineContext({ ...withCardGuidance(selectedBuildRequest(brief), 'architect', brief.design_context?.card_ids), quotaKey }, brief);
      const result = await provider.respond({ config, request, benchmark });
      try {
        return Object.freeze({ specification: normalizeSpecification(result.data, brief, context.candidates.map(item => item.id)), usage: sanitizeUsage(result.usage), attempts: result.attempts, finish_reason: result.finishReason || 'unknown' });
      } catch (error) { if (result.attempts) error.attempts = result.attempts; throw error; }
    },
    async reviseSpecification({ confirmedBrief, previousSpecification, instruction, intent, benchmark = null, quotaKey = crypto.randomUUID() }) {
      const brief = validateConfirmedBrief(confirmedBrief);
      const previous = normalizeSpecification(previousSpecification, brief);
      const text = typeof instruction === 'string' ? instruction.trim().slice(0, 6000) : '';
      if (!text) throw codedError('revision_instruction_invalid');
      const base = selectedBuildRequest(brief, { instruction:text, intent, previousSpecification:previous });
      const context = plannerContext(brief);
      const request = withEngineContext({ ...withCardGuidance(base, 'architect', brief.design_context?.card_ids), quotaKey }, brief);
      const result = await provider.respond({ config, request, benchmark });
      try {
        return Object.freeze({ specification: normalizeSpecification(result.data, brief, context.candidates.map(item => item.id)), usage: sanitizeUsage(result.usage), attempts: result.attempts, finish_reason: result.finishReason || 'unknown' });
      } catch (error) { if (result.attempts) error.attempts = result.attempts; throw error; }
    }
  });
}

function sanitizeUsage(usage) {
  if (!usage || typeof usage !== 'object') return null;
  const number = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
  return Object.freeze({ input_tokens: number(usage.prompt_tokens ?? usage.input_tokens), output_tokens: number(usage.completion_tokens ?? usage.output_tokens), total_tokens: number(usage.total_tokens), cost: number(usage.cost) });
}

module.exports = { createPromptArchitectService, sanitizeUsage, withEngineContext };


