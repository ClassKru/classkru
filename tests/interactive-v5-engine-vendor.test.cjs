'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildV5EngineVendor, resolveConfinedPath } = require('../scripts/build-v5-engine-vendor.cjs');

function makeProject() {
  const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'classkru-v5-engine-'));
  const packageRoot = path.join(projectRoot, 'node_modules', 'three');
  fs.mkdirSync(path.join(packageRoot, 'build'), { recursive: true });
  fs.writeFileSync(path.join(projectRoot, 'package.json'), JSON.stringify({ dependencies: { three: '0.180.0' } }));
  fs.writeFileSync(path.join(packageRoot, 'package.json'), JSON.stringify({ name: 'three', version: '0.180.0', license: 'MIT' }));
  fs.writeFileSync(path.join(packageRoot, 'build', 'three.module.js'), 'export * from "./three.core.js";\n');
  fs.writeFileSync(path.join(packageRoot, 'build', 'three.core.js'), 'export const REVISION = "180";\n');
  fs.writeFileSync(path.join(packageRoot, 'LICENSE'), 'MIT fixture license\n');
  return projectRoot;
}

function snapshotOutput(outputRoot) {
  return fs.readdirSync(outputRoot, { recursive: true }).sort().map(relative => {
    const file = path.join(outputRoot, relative);
    return fs.statSync(file).isFile()
      ? { path: relative.replace(/\\/g, '/'), bytes: fs.statSync(file).size, sha256: require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex') }
      : { path: relative.replace(/\\/g, '/'), directory: true };
  });
}

test('Three.js vendor build uses the pinned package, copies only allowlisted assets and records their license', t => {
  const projectRoot = makeProject();
  t.after(() => fs.rmSync(projectRoot, { recursive: true, force: true }));
  const result = buildV5EngineVendor({ projectRoot });
  assert.deepEqual(result.manifest.files.map(file => file.path), [
    'build/three.module.js', 'build/three.core.js', 'LICENSES/three.txt'
  ]);
  assert.ok(result.manifest.files.every(file => file.license === 'MIT' && /^[0-9a-f]{64}$/.test(file.sha256)));
  assert.equal(fs.readFileSync(path.join(result.outputRoot, 'build', 'three.module.js'), 'utf8'), 'export * from "./three.core.js";\n');
  assert.equal(fs.readFileSync(path.join(result.outputRoot, 'LICENSES', 'three.txt'), 'utf8'), 'MIT fixture license\n');
});

test('Three.js vendor build is deterministic across repeated runs', t => {
  const projectRoot = makeProject();
  t.after(() => fs.rmSync(projectRoot, { recursive: true, force: true }));
  const first = buildV5EngineVendor({ projectRoot });
  const firstManifest = JSON.stringify(first.manifest);
  const firstSnapshot = snapshotOutput(first.outputRoot);
  const second = buildV5EngineVendor({ projectRoot });
  assert.equal(JSON.stringify(second.manifest), firstManifest);
  assert.deepEqual(snapshotOutput(second.outputRoot), firstSnapshot);
});

test('Three.js vendor build fails clearly when an allowlisted asset is missing', t => {
  const projectRoot = makeProject();
  t.after(() => fs.rmSync(projectRoot, { recursive: true, force: true }));
  fs.unlinkSync(path.join(projectRoot, 'node_modules', 'three', 'build', 'three.core.js'));
  assert.throws(() => buildV5EngineVendor({ projectRoot }), /engine_asset_missing:three\/build\/three\.core\.js/);
});

test('Three.js vendor paths reject traversal outside their root', () => {
  assert.throws(() => resolveConfinedPath(path.join(os.tmpdir(), 'safe-root'), '../escape.js'), /invalid_engine_path/);
  assert.throws(() => resolveConfinedPath(path.join(os.tmpdir(), 'safe-root'), path.resolve(os.tmpdir(), 'escape.js')), /invalid_engine_path/);
});

test('Vercel function configuration includes only the generated Three.js output directory', () => {
  const config = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'vercel.json'), 'utf8'));
  const packageJson = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf8'));
  const includeFiles = config.functions['api/media-studio/index.js'].includeFiles;
  assert.equal(config.buildCommand, undefined);
  assert.equal(config.outputDirectory, '.');
  assert.match(packageJson.scripts['vercel-build'], /build-v5-engine-vendor\.cjs/);
  assert.match(includeFiles, /vendor\/engines\/three\/\*\*/);
  assert.doesNotMatch(includeFiles, /node_modules\/three\/build/);
});
