'use strict';

const MEDIA_MODES = Object.freeze(['normal', '3d']);

function normalizeMediaMode(value = 'normal') {
  const mode = value ?? 'normal';
  if (!MEDIA_MODES.includes(mode)) {
    throw Object.assign(new Error('media_mode_invalid'), { code: 'media_mode_invalid' });
  }
  return mode;
}

function mediaModeInstruction(value = 'normal') {
  const choice = normalizeMediaMode(value) === '3d'
    ? '3D with local Three.js. Identify the useful spatial relationship or viewpoint, even for an observation-only experience.'
    : 'normal, non-3D. Choose an approach within HTML, CSS, inline JavaScript, SVG and Canvas.';
  return 'Starting mode: ' + choice +
    ' Keep this mode unless the teacher explicitly changes it. Preserve any later change in the brief. Mode and learner interaction are independent. Do not ask the teacher to choose a technology.';
}

module.exports = { MEDIA_MODES, normalizeMediaMode, mediaModeInstruction };
