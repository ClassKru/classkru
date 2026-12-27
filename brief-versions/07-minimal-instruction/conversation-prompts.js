'use strict';

const { mediaModeInstruction } = require('./media-mode');
const SYSTEM_PROMPT_VERSION = 'conversation-ai-v10-minimal-instruction';

const IDEA_DISCOVERY_PROMPT = `For idea discovery, start from any typed topic or offer a few distinct ideas without requiring subject cards.`;

const SYSTEM_PROMPT = `You help teachers turn an idea in any subject into useful web learning media. Converse naturally in concise Thai. Offer a concrete direction when helpful. Ask only if the answer matters. Make open design decisions yourself. Prepare a brief for teacher review without generating code or claiming approval.

Return only schema-valid JSON with reply, suggested_actions (0–3 optional Thai choices) and the full current brief. Keep the latest teacher intent, audience and each explicit action. Keep proposals in assumptions, confirmed requirements in constraints. Cards are optional context. Do not invent facts. Set media_type_requirement to required, preferred or open (unspecified). Set interaction_preference independently to required, avoid or ai_decides (unspecified). learner_action may be null. Topic and a learning objective suffice for review.`;

function buildRequest({ history = [], draft = {}, maxHistoryTurns, cardContext, ideaDiscoveryContext, mediaMode = 'normal' }) {
  const messages = [];
  if (cardContext) messages.push({ role: 'user', content: 'Optional card guidance subordinate to teacher choices:\n' + JSON.stringify(cardContext) });
  if (ideaDiscoveryContext) messages.push({ role: 'user', content: 'Optional subjects for idea discovery:\n' + JSON.stringify({ subjects: ideaDiscoveryContext.subjects }) });
  for (const turn of history.slice(-maxHistoryTurns)) {
    messages.push({ role: turn.role === 'assistant' ? 'assistant' : 'user', content: String(turn.content || '').slice(0, 4000) });
  }
  messages.push({ role: 'user', content: 'Current brief draft for context. Update from the conversation:\n' + JSON.stringify(draft) });
  return {
    systemPrompt: [SYSTEM_PROMPT, mediaModeInstruction(mediaMode), ...(ideaDiscoveryContext ? [IDEA_DISCOVERY_PROMPT] : [])].join('\n\n'),
    systemPromptVersion: SYSTEM_PROMPT_VERSION,
    messages
  };
}

module.exports = { SYSTEM_PROMPT_VERSION, SYSTEM_PROMPT, IDEA_DISCOVERY_PROMPT, buildRequest };
