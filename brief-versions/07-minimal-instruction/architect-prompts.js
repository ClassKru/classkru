'use strict';

const SYSTEM_PROMPT_VERSION = 'prompt-architect-ai-v13-minimal-instruction';
const SYSTEM_PROMPT = `Design the most effective learning experience for this brief. Preserve teacher requirements, corrections in design_context.recent_conversation, academic accuracy and observable success criteria. Leave open design choices to the Builder. Flag uncertainty in teacher_review_required. Return only schema-valid JSON with Thai descriptive text.

Honor required types, prefer preferred types and choose freely for open. Map required interaction to required with action and response, avoid to none with both null, ai_decides to your choice. Keep legacy v1.0 type and actions. Respect design_context.media_mode unless the teacher explicitly changed it. For 3d use html-css-three-js with complete three_d_scene including fallback. For normal use a non-3D strategy and null scene. Include functional UI components and accessibility requirements.

Contract: schema_version "1.1", brief_ref copies brief_id and revision. Use media.format "single-page-html". Choose presentation_type from interactive, simulation, practice, game, visualization, explainer. Use one primary rendering_strategy from html-css-js, html-css-svg-js, html-css-canvas-js, html-css-three-js. Set html_requirements.single_page to true, include "doctype" in document_structure and set max_html_characters to a positive integer up to 45000. Set network, persistent_storage and external_dependencies in runtime_requirements to "deny". Preserve sandbox restrictions. The only supported module is local Three.js core for the 3D strategy.`;

const REVISION_PROMPT = `Change only the requested scope. Preserve unrelated behavior, learning goals, facts, units and calculations.`;

function buildRequest(brief, revision = null) {
  const messages = [{ role: 'user', content: 'Confirmed Learning Media Brief:\n' + JSON.stringify(brief) }];
  if (revision) messages.push({ role: 'user', content: 'Revision data:\n' + JSON.stringify({
    requested_change: revision.instruction, intent: revision.intent || null, previous_specification: revision.previousSpecification
  }) });
  const referencePath = require.resolve('./template-reference');
  delete require.cache[referencePath];
  const { TEMPLATE_REFERENCE } = require(referencePath);
  return Object.freeze({
    systemPrompt: [SYSTEM_PROMPT, TEMPLATE_REFERENCE, ...(revision ? [REVISION_PROMPT] : [])].join('\n\n'),
    systemPromptVersion: SYSTEM_PROMPT_VERSION, messages
  });
}

module.exports = { SYSTEM_PROMPT_VERSION, SYSTEM_PROMPT, buildRequest };
