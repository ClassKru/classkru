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
  const choice = normalizeMediaMode(value) === '3d' ? '3D with local Three.js' : 'normal, non-3D';
  return 'Use ' + choice + ' unless the teacher explicitly changes it. Interaction is independent.';
}

module.exports = { MEDIA_MODES, normalizeMediaMode, mediaModeInstruction };
