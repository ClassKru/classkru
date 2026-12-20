'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const dashboard = read('js/dashboard.js');
test('subject artwork selects bounded positions in the shared sheet', () => {
  const context = vm.createContext({});
  vm.runInContext(dashboard, context);
  assert.equal(vm.runInContext("studioTileStyle('คณิตศาสตร์')", context), '--tile-x:50%;--tile-y:0%');
  assert.equal(vm.runInContext("studioTileStyle('วิทยาการคอมพิวเตอร์')", context), '--tile-x:100%;--tile-y:100%');
  assert.equal(vm.runInContext("studioTileStyle('')", context), '--tile-x:50%;--tile-y:0%');
});
test('studio surfaces retain existing classroom actions and responsive navigation', () => {
  const rooms = read('js/classrooms.js');
  const css = read('css/05-home.css');
  for (const action of ['toggleClassMenu', 'switchClassTab', 'manageStudentsFromCard', 'enterClassRoom']) assert.ok(rooms.includes(action));
  assert.match(css, /max-width: 768px/);
  assert.match(read('css/16-sidebar-redesign.css'), /eye-care-mode/);
  assert.ok(fs.statSync(path.join(__dirname, '../assets/studio-phase1/subjects-core.jpg')).size > 0);
});
test('date labels use theme ink on the studio paper surface at every width', () => {
  const css = read('css/05-home.css');
  assert.match(css, /#web-screen-dashboard \.home-date-card :is\(\.home-day-name, \.home-date-big, \.home-year\)\s*\{\s*color: var\(--studio-ink\)/);
  assert.match(css, /#web-screen-dashboard \.home-date-card \.home-year\s*\{\s*color: var\(--studio-muted\)/);
});
