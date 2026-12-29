'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'vendor', 'engines');
const source = process.env.V5_ENGINE_NODE_MODULES ? path.resolve(process.env.V5_ENGINE_NODE_MODULES) : null;

function copy(from, to) {
  const sourcePath = path.join(source, from);
  if (!fs.existsSync(sourcePath)) throw new Error(`engine_asset_missing:${from}`);
  const destinationPath = path.join(output, to);
  fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
  fs.cpSync(sourcePath, destinationPath, { recursive: true, dereference: true });
}

function copyJavaScriptTree(from, to) {
  const sourceDirectory = path.join(source, from);
  const destinationDirectory = path.join(output, to);
  const pending = [sourceDirectory];
  while (pending.length) {
    const current = pending.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes:true })) {
      const file = path.join(current, entry.name);
      if (entry.isDirectory()) { pending.push(file); continue; }
      if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
      const relative = path.relative(sourceDirectory, file);
      const destination = path.join(destinationDirectory, relative);
      fs.mkdirSync(path.dirname(destination), { recursive:true });
      fs.copyFileSync(file, destination);
    }
  }
}

function addExtensionlessModuleAliases(relativeRoot) {
  const directory = path.join(output, relativeRoot);
  const pending = [directory];
  while (pending.length) {
    const current = pending.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes:true })) {
      const file = path.join(current, entry.name);
      if (entry.isDirectory()) { pending.push(file); continue; }
      if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
      const alias = path.join(path.dirname(file), entry.name.slice(0, -3));
      fs.copyFileSync(file, alias);
    }
  }
}

if (source) {
  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });
  copy('three/build/three.module.js', 'three/build/three.module.js');
  copy('three/build/three.core.js', 'three/build/three.core.js');
  copy('@dimforge/rapier3d-compat/dist/rapier.mjs', 'rapier/dist/rapier.mjs');
  copy('@dimforge/rapier3d-compat/dist/rapier_wasm3d_bg.wasm', 'rapier/dist/rapier_wasm3d_bg.wasm');
  copy('mathjs/lib/browser/math.js', 'mathjs/lib/browser/math.js');
  copy('chart.js/dist/chart.js', 'chartjs/dist/chart.js');
  copy('chart.js/dist/chunks', 'chartjs/dist/chunks');
  copy('@kurkle/color/dist/color.esm.js', 'chartjs/@kurkle/color/dist/color.esm.js');
  copy('maplibre-gl/dist/maplibre-gl.mjs', 'maplibre/dist/maplibre-gl.mjs');
  copy('maplibre-gl/dist/maplibre-gl-worker.mjs', 'maplibre/dist/maplibre-gl-worker.mjs');
  copy('maplibre-gl/dist/maplibre-gl.css', 'maplibre/dist/maplibre-gl.css');
  copy('cesium/Build/Cesium', 'cesium/Build/Cesium');
  copy('phaser/dist/phaser.esm.js', 'phaser/dist/phaser.esm.js');
  copy('tone/build/esm', 'tone/build/esm');
  copyJavaScriptTree('standardized-audio-context/build/es2019', 'tone/standardized-audio-context/build/es2019');
  copyJavaScriptTree('automation-events/build/es2019', 'tone/automation-events/build/es2019');
  addExtensionlessModuleAliases('tone/standardized-audio-context/build/es2019');
  addExtensionlessModuleAliases('tone/automation-events/build/es2019');
  copy('tslib/tslib.es6.mjs', 'tone/tslib/tslib.es6.mjs');
  for (const name of ['distance','area','length','centroid','bbox','helpers','invariant','meta']) copy(`@turf/${name}/dist/esm/index.js`, `turf/@turf/${name}/dist/esm/index.js`);
  copy('satellite.js/dist', 'satellite/dist');
  fs.copyFileSync(path.join(root, 'assets', 'engine-registry', 'turf-browser-entry.js'), path.join(output, 'turf', 'turf-browser-entry.js'));
  const licenseRoot = path.join(output, 'LICENSES');
  fs.mkdirSync(licenseRoot, { recursive: true });
  const packages = [['three','three'],['rapier','@dimforge/rapier3d-compat'],['mathjs','mathjs'],['chartjs','chart.js'],['chartjs-color','@kurkle/color'],['maplibre','maplibre-gl'],['cesium','cesium'],['phaser','phaser'],['tone','tone'],['turf','@turf/turf'],['satellite','satellite.js'], ...['distance','area','length','centroid','bbox','helpers','invariant','meta'].map(name=>[`turf-${name}`,`@turf/${name}`])];
  for (const [id, name] of packages) {
    const packageRoot = path.join(source, name);
    const license = ['LICENSE', 'LICENSE.md', 'LICENSE.txt'].map(file => path.join(packageRoot, file)).find(file => fs.existsSync(file));
    if (license) fs.copyFileSync(license, path.join(licenseRoot, `${id}.txt`));
  }
  fs.writeFileSync(path.join(output, 'engine-manifest.json'), JSON.stringify({
    version:1,
    engines:['three','rapier','mathjs','chartjs','maplibre','cesium','phaser','tone','turf','satellite'],
    versions:{three:'0.180.0',rapier:'0.21.0',mathjs:'15.3.0',chartjs:'4.6.4',maplibre:'6.23.1',cesium:'1.148.1',phaser:'4.3.0',tone:'15.1.22',turf:'7.5.1',satellite:'7.2.0'}
  }), 'utf8');
}

if (!source) {
  const bundle = fs.readFileSync(path.join(__dirname, 'v5-runtime.gz'));
  if (require('node:crypto').createHash('sha256').update(bundle).digest('hex') !== 'f295b4e8d687f82e6606cfb80bf2a171c31e7307834a2f788743ef854cac89a2') throw Error('invalid_engine_bundle');
  const files = JSON.parse(require('node:zlib').gunzipSync(bundle));
  for (const [name, data] of Object.entries(files)) {
    const file = path.resolve(output, name);
    if (!file.startsWith(output + path.sep)) throw Error('invalid_engine_path');
    fs.mkdirSync(path.dirname(file), {recursive:true});
    fs.writeFileSync(file, Buffer.from(data,'base64'));
  }
}

const required = [
  'engine-manifest.json','three/build/three.module.js','three/build/three.core.js','rapier/dist/rapier.mjs','rapier/dist/rapier_wasm3d_bg.wasm',
  'mathjs/lib/browser/math.js','chartjs/dist/chart.js','chartjs/dist/chunks/helpers.dataset.js','chartjs/@kurkle/color/dist/color.esm.js','maplibre/dist/maplibre-gl.mjs',
  'maplibre/dist/maplibre-gl-worker.mjs','maplibre/dist/maplibre-gl.css','cesium/Build/Cesium/Cesium.js','phaser/dist/phaser.esm.js',
  'tone/build/esm/index.js','tone/standardized-audio-context/build/es2019/module.js','tone/automation-events/build/es2019/module.js',
  'tone/standardized-audio-context/build/es2019/factories/abort-error','tone/automation-events/build/es2019/classes/automation-event-list',
  'tone/tslib/tslib.es6.mjs','turf/turf-browser-entry.js','turf/@turf/distance/dist/esm/index.js','turf/@turf/area/dist/esm/index.js',
  'turf/@turf/length/dist/esm/index.js','turf/@turf/centroid/dist/esm/index.js','turf/@turf/bbox/dist/esm/index.js',
  'turf/@turf/helpers/dist/esm/index.js','turf/@turf/meta/dist/esm/index.js','turf/@turf/invariant/dist/esm/index.js',
  'satellite/dist/index.js', ...['three','rapier','mathjs','chartjs','maplibre','cesium','phaser','tone','turf','satellite'].map(id=>`LICENSES/${id}.txt`)
];
const missing = required.filter(file => !fs.existsSync(path.join(output, file)));
if (missing.length) throw new Error(`engine_assets_incomplete:${missing.join(',')}`);
const bytes = required.reduce((sum, file) => sum + fs.statSync(path.join(output, file)).size, 0);
console.log(`Verified the pinned, same-origin V5 engine assets (${bytes} bytes across required entry files).`);
