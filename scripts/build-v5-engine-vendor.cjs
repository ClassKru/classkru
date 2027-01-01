'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ENGINES = Object.freeze([
  Object.freeze({
    id: 'three',
    packageName: 'three',
    version: '0.180.0',
    license: 'MIT',
    files: Object.freeze([
      Object.freeze({ source: 'build/three.module.js', destination: 'build/three.module.js', contentType: 'text/javascript; charset=utf-8' }),
      Object.freeze({ source: 'build/three.core.js', destination: 'build/three.core.js', contentType: 'text/javascript; charset=utf-8' }),
      Object.freeze({ source: 'LICENSE', destination: 'LICENSES/three.txt', contentType: 'text/plain; charset=utf-8' })
    ])
  })
]);

function isWithinDirectory(parent, candidate) {
  const relative = path.relative(path.resolve(parent), path.resolve(candidate));
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

function resolveConfinedPath(parent, relativePath) {
  if (typeof relativePath !== 'string' || !relativePath || path.isAbsolute(relativePath)) {
    throw new Error(`invalid_engine_path:${String(relativePath)}`);
  }
  const resolved = path.resolve(parent, relativePath);
  if (!isWithinDirectory(parent, resolved)) throw new Error(`invalid_engine_path:${relativePath}`);
  return resolved;
}

function readJson(file, missingCode) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error(missingCode);
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { throw new Error(`engine_metadata_invalid:${path.basename(file)}`); }
}

function buildV5EngineVendor({ projectRoot = path.resolve(__dirname, '..') } = {}) {
  projectRoot = path.resolve(projectRoot);
  const rootPackagePath = resolveConfinedPath(projectRoot, 'package.json');
  const rootPackage = readJson(rootPackagePath, 'engine_metadata_missing:package.json');
  const outputRoot = resolveConfinedPath(projectRoot, 'vendor/engines/three');
  const enginesRoot = resolveConfinedPath(projectRoot, 'vendor/engines');

  if (fs.existsSync(enginesRoot) && !isWithinDirectory(projectRoot, fs.realpathSync(enginesRoot))) {
    throw new Error('invalid_engine_output_path:vendor/engines');
  }

  const manifestFiles = [];
  const pendingFiles = [];

  for (const engine of ENGINES) {
    const declaredVersion = rootPackage.dependencies?.[engine.packageName]
      || rootPackage.devDependencies?.[engine.packageName];
    if (declaredVersion !== engine.version) throw new Error(`engine_dependency_version_mismatch:${engine.id}`);

    const packageRoot = resolveConfinedPath(projectRoot, path.join('node_modules', engine.packageName));
    if (!fs.existsSync(packageRoot) || !fs.statSync(packageRoot).isDirectory()) {
      throw new Error(`engine_package_missing:${engine.packageName}`);
    }
    const realPackageRoot = fs.realpathSync(packageRoot);
    const realNodeModules = fs.realpathSync(resolveConfinedPath(projectRoot, 'node_modules'));
    if (!isWithinDirectory(realNodeModules, realPackageRoot)) throw new Error(`invalid_engine_package_path:${engine.packageName}`);

    const installedPackage = readJson(path.join(realPackageRoot, 'package.json'), `engine_metadata_missing:${engine.packageName}/package.json`);
    if (installedPackage.version !== engine.version) throw new Error(`engine_installed_version_mismatch:${engine.id}`);
    if (installedPackage.license !== engine.license) throw new Error(`engine_license_mismatch:${engine.id}`);

    for (const file of engine.files) {
      const sourcePath = resolveConfinedPath(realPackageRoot, file.source);
      if (!fs.existsSync(sourcePath)) throw new Error(`engine_asset_missing:${engine.packageName}/${file.source}`);
      const realSourcePath = fs.realpathSync(sourcePath);
      if (!isWithinDirectory(realPackageRoot, realSourcePath)) throw new Error(`invalid_engine_path:${engine.packageName}/${file.source}`);
      if (!fs.statSync(realSourcePath).isFile()) throw new Error(`engine_asset_missing:${engine.packageName}/${file.source}`);

      const bytes = fs.readFileSync(realSourcePath);
      pendingFiles.push({ engine, file, bytes });
      manifestFiles.push({
        source: `node_modules/${engine.packageName}/${file.source.replace(/\\/g, '/')}`,
        path: file.destination.replace(/\\/g, '/'),
        content_type: file.contentType,
        license: engine.license,
        bytes: bytes.length,
        sha256: crypto.createHash('sha256').update(bytes).digest('hex')
      });
    }
  }

  if (fs.existsSync(outputRoot) && fs.lstatSync(outputRoot).isSymbolicLink()) {
    throw new Error('invalid_engine_output_path:vendor/engines/three');
  }
  fs.rmSync(outputRoot, { recursive: true, force: true });
  fs.mkdirSync(outputRoot, { recursive: true });

  for (const { file, bytes } of pendingFiles) {
    const destination = resolveConfinedPath(outputRoot, file.destination);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, bytes);
  }

  const manifest = {
    schema_version: 1,
    id: 'three',
    package: 'three',
    version: ENGINES[0].version,
    license: ENGINES[0].license,
    files: manifestFiles
  };
  fs.writeFileSync(resolveConfinedPath(outputRoot, 'engine-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return {
    outputRoot,
    manifest,
    totalBytes: manifestFiles.reduce((total, file) => total + file.bytes, 0)
  };
}

if (require.main === module) {
  const result = buildV5EngineVendor();
  console.log(`Verified the pinned same-origin Three.js ${result.manifest.version} assets (${result.totalBytes} bytes across ${result.manifest.files.length} files).`);
}

module.exports = { buildV5EngineVendor, resolveConfinedPath };
