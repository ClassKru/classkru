'use strict';
// Only raster images are accepted. No SVG or external URLs are rendered.
const MAX_BYTES = 1024 * 1024;
// Positions in the existing landing artwork sprite.
const COVERS = Object.freeze({ qr: 2, ai: 5, help: 6, announce: 8 });
function validateImage(input) {
  if (!input) return null;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(input));
  if (!match || match[2].length > Math.ceil(MAX_BYTES / 3) * 4) throw new Error('invalid_image');
  const bytes = Buffer.from(match[2], 'base64');
  const type = match[1];
  const valid = type === 'png' ? bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    : type === 'jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!valid || bytes.length > MAX_BYTES || bytes.toString('base64') !== match[2]) throw new Error('invalid_image');
  return { mime: 'image/' + type, base64: match[2] };
}
module.exports = { COVERS, validateImage, MAX_BYTES };
