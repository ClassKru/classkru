'use strict';

const ENGINES = Object.freeze([
  { id:'three', name:'Three.js', package:'three', version:'0.180.0', entry:'build/three.module.js', group:'rendering', capabilities:['render-3d','scene','camera','webgl'], when:/3d|สามมิติ|โมเดล|ภูมิประเทศ|หมุนรอบ|โครงสร้างเชิงพื้นที่/i, guide:'Use for purposeful 3D, with a readable 2D fallback and disposed renderer resources.' },
  { id:'rapier', name:'Rapier', package:'@dimforge/rapier3d-compat', version:'0.21.0', entry:'dist/rapier.mjs', group:'physics', capabilities:['rigid-body','collision','gravity','joints','physics-3d'], when:/ชน|การชน|แรงโน้มถ่วง|มวล|แรงเสียดทาน|ฟิสิกส์วัตถุ|ลูกบอลตก/i, guide:'Use only when rigid-body collision or constraints improve the learning task. Initialize WASM asynchronously.' },
  { id:'mathjs', name:'Math.js', package:'mathjs', version:'15.3.0', entry:'lib/browser/math.js', classic:true, group:'computation', capabilities:['units','vectors','matrices','scientific-math'], when:/สมการ|คำนวณ|หน่วย|เวกเตอร์|เมทริกซ์|จำนวนเชิงซ้อน|วิทยาศาสตร์|สูตร/i, guide:'Use the pinned local Math.js browser bundle for selected numerical operations. State the academic equation and units.' },
  { id:'chartjs', name:'Chart.js', package:'chart.js', version:'4.6.4', entry:'dist/chart.js', group:'visualization', capabilities:['charts','datasets','interactive-graphs'], when:/กราฟ|เปรียบเทียบข้อมูล|แนวโน้ม|สถิติ|ผลสำรวจ|ข้อมูลทดลอง|แผนภูมิ/i, guide:'Use only when the graph teaches the concept. Keep chart labels and the underlying lesson data accessible.' },
  { id:'maplibre', name:'MapLibre GL JS', package:'maplibre-gl', version:'6.23.1', entry:'dist/maplibre-gl.mjs', style:'dist/maplibre-gl.css', group:'geospatial', capabilities:['maps','vector-tiles','geojson'], when:/แผนที่|จังหวัด|พิกัด|ภูมิศาสตร์|เชิงพื้นที่|สถานที่จริง/i, guide:'Use a local blank style and inline or teacher-provided GeoJSON only. Never request online tiles, fonts, sprites, geocoding, or map data.' },
  { id:'cesium', name:'CesiumJS', package:'cesium', version:'1.148.1', entry:'Build/Cesium/Cesium.js', classic:true, group:'geospatial-3d', capabilities:['globe','terrain','3d-geospatial'], when:/โลกสามมิติ|โลก 3 มิติ|ภูมิประเทศสามมิติ|ลูกโลก|โลกและดาวเทียม/i, guide:'Set window.CESIUM_BASE_URL to /vendor/engines/cesium/Build/Cesium/. Use an ellipsoid and inline or teacher-provided local GeoJSON. Do not use Cesium ion, online imagery, terrain, or geocoding.' },
  { id:'phaser', name:'Phaser', package:'phaser', version:'4.3.0', entry:'dist/phaser.esm.js', group:'game', capabilities:['game-scenes','sprites','2d-game'], when:/เกม|ด่าน|คะแนน|ผจญภัย|จับคู่|เกมการเรียน/i, guide:'Use only when a scene-based game improves the learning goal. Keep accessible HTML instructions and controls.' },
  { id:'tone', name:'Tone.js', package:'tone', version:'15.1.22', entry:'build/esm/index.js', group:'audio', capabilities:['synthesis','oscillators','audio-scheduling'], when:/เสียง|ความถี่เสียง|คลื่นเสียง|จังหวะ|ดนตรี|ฟัง|แอมพลิจูด/i, guide:'Start audio only after a learner gesture and stop/dispose all audio nodes when the activity closes.' },
  { id:'turf', name:'Turf.js', package:'@turf/turf', version:'7.5.1', entry:'turf-browser-entry.js', localAsset:'assets/engine-registry/turf-browser-entry.js', group:'geospatial-computation', capabilities:['geojson-analysis','distance','area','length','centroid','bbox','spatial-operations'], when:/ระยะทางบนแผนที่|พื้นที่บนแผนที่|วิเคราะห์พื้นที่|แนวเขต|พื้นที่จังหวัด|ข้อมูลเชิงพื้นที่/i, guide:'Use approved local helpers with coordinates or inline GeoJSON and state coordinate assumptions.' },
  { id:'satellite', name:'satellite.js', package:'satellite.js', version:'7.2.0', entry:'dist/index.js', group:'orbital-computation', capabilities:['tle','omm','sgp4','satellite-position'], when:/ดาวเทียม|วงโคจร|tle|omm|sgp4/i, guide:'Use supported TLE/OMM inputs and identify their epoch. Do not present an educational approximation as live tracking.' }
]);

function inventory() {
  return ENGINES.map(engine => Object.freeze({
    ...engine, status:'installed-local',
    importUrl: engine.entry ? `/vendor/engines/${engine.id}/${engine.entry}` : null
  }));
}
function selectCandidates(brief, _root, limit = 5) {
  const source = JSON.stringify(brief || '');
  return inventory().filter(engine => engine.when.test(source)).slice(0, limit);
}
function plannerContext(brief) {
  const catalog = inventory();
  const suggested = selectCandidates(brief).map(engine => engine.id);
  const candidates = catalog.map(engine => Object.freeze({ ...engine, suggested:suggested.includes(engine.id) }));
  const summary = candidates.map(engine => `- ${engine.id} (${engine.name} ${engine.version})${engine.suggested ? ' [keyword hint]' : ''}: ${engine.capabilities.join(', ')}`).join('\n');
  const runtime = catalog.map(engine => `- ${engine.id}: ${engine.guide}`).join('\n');
  return Object.freeze({ candidates, catalog, suggested, summary, runtime });
}

module.exports = { ENGINES, inventory, selectCandidates, plannerContext };
