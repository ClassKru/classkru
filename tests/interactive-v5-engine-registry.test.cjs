'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ENGINES, inventory, plannerContext } = require('../api/_lib/interactive-v5/engine-registry/registry');
const { validateArtifact } = require('../api/_lib/interactive-v5/html-media-builder-ai/contracts');
const { runtimeCspForEngines, RUNTIME_CSP } = require('../api/_lib/interactive-v5/html-media-builder-ai/runtime-preview');

const root = path.resolve(__dirname, '..');
const ids = ['three','rapier','mathjs','chartjs','maplibre','cesium','phaser','tone','turf','satellite'];

test('registry exposes the ten pinned engines with local browser entries', () => {
  assert.deepEqual(ENGINES.map(engine => engine.id), ids);
  assert.equal(inventory().every(engine => engine.status === 'installed-local' && engine.importUrl?.startsWith('/vendor/engines/')), true);
  assert.equal(plannerContext('ทดสอบเรื่องน้ำ').candidates.length, 10);
  assert.match(plannerContext('ทดสอบเรื่องน้ำ').summary, /satellite/);
  assert.equal(JSON.stringify(ENGINES).toLowerCase().includes('open-meteo'), false);
});

test('build planner sees every engine and keeps keyword suggestions separate', () => {
  const context = plannerContext('อยากสร้างแผนที่ภูมิศาสตร์แบบออฟไลน์');
  assert.equal(context.candidates.length, 10);
  assert.equal(context.candidates.find(engine => engine.id === 'maplibre').suggested, true);
  assert.equal(context.candidates.find(engine => engine.id === 'tone').suggested, false);
});

test('validated artifacts get only the selected local import map', () => {
  const html = '<!doctype html><html lang="th"><head><title>บทเรียน</title></head><body><button id="run">คำนวณ</button><script type="module">import { distance } from "/vendor/engines/turf/turf-browser-entry.js"; document.querySelector("#run").textContent = String(distance([0, 0], [1, 1]));</script></body></html>';
  const artifact = validateArtifact({ title:'บทเรียน', summary:'ทดสอบ', html }, { maxHtmlCharacters:20000, engineIds:['turf'] });
  assert.match(artifact.html, /data-v5-approved-engines/);
  assert.match(artifact.html, /@turf\/distance/);
  assert.doesNotMatch(artifact.html, /mathjs/);
});

test('unselected engine imports remain rejected', () => {
  const html = '<!doctype html><html><head><title>บทเรียน</title></head><body><button>คำนวณ</button><script type="module">import * as math from "/vendor/engines/mathjs/lib/browser/math.js"; console.log(math);</script></body></html>';
  assert.throws(() => validateArtifact({ title:'บทเรียน', summary:'ทดสอบ', html }, { maxHtmlCharacters:20000, engineIds:['turf'] }), error => error.code === 'artifact_validation_failed' && error.validationErrors.includes('module_import_not_allowed'));
});

test('CSP grants only engine-specific capabilities', () => {
  assert.match(runtimeCspForEngines(['rapier']), /connect-src 'self'/);
  assert.match(runtimeCspForEngines(['cesium']), /'unsafe-eval'/);
  assert.doesNotMatch(runtimeCspForEngines(['three']), /'unsafe-eval'/);
  assert.equal(runtimeCspForEngines([]), RUNTIME_CSP);
});

test('committed vendor bundle includes all local runtime entry files and licenses', () => {
  const required = [
    'engine-manifest.json','LICENSES/three.txt','LICENSES/rapier.txt','LICENSES/mathjs.txt','LICENSES/chartjs.txt','LICENSES/maplibre.txt','LICENSES/cesium.txt','LICENSES/phaser.txt','LICENSES/tone.txt','LICENSES/turf.txt','LICENSES/satellite.txt','three/build/three.module.js','three/build/three.core.js',
    'rapier/dist/rapier.mjs','rapier/dist/rapier_wasm3d_bg.wasm','mathjs/lib/browser/math.js',
    'chartjs/dist/chart.js','chartjs/dist/chunks/helpers.dataset.js','chartjs/@kurkle/color/dist/color.esm.js',
    'maplibre/dist/maplibre-gl.mjs','maplibre/dist/maplibre-gl-worker.mjs','maplibre/dist/maplibre-gl.css',
    'cesium/Build/Cesium/Cesium.js','phaser/dist/phaser.esm.js','tone/build/esm/index.js',
    'tone/standardized-audio-context/build/es2019/module.js','tone/automation-events/build/es2019/module.js',
    'tone/tslib/tslib.es6.mjs','turf/turf-browser-entry.js','turf/@turf/distance/dist/esm/index.js',
    'satellite/dist/index.js'
  ];
  for (const file of required) assert.equal(fs.existsSync(path.join(root, 'public/vendor/engines', file)), true, `missing ${file}`);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/vendor/engines/engine-manifest.json'), 'utf8'));
  assert.deepEqual(manifest.engines, ids);
});
