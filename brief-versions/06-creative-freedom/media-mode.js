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
    ? '3D with local Three.js. Give depth or viewpoint a clear learning purpose. Observation alone is allowed.'
    : 'normal, non-3D. Choose freely within HTML, CSS, JavaScript, SVG and Canvas. Use Three.js only if the teacher later explicitly requests 3D.';
  return 'Startup media mode: ' + choice +
    ' Carry this choice forward unless a later explicit teacher request changes it. Determine interaction separately. No need to ask for this selection again.';
}

module.exports = { MEDIA_MODES, normalizeMediaMode, mediaModeInstruction };
