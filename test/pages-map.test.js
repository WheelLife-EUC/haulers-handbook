'use strict';
// The map of the way: one step at a time, point by point, with a press for each point, one for the next and one step back.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');
const { routes } = require('../src/data/routes');
const text = (page) => page.root.textContent.replace(/\s+/g, ' ');

test('the platforms: it begins with the flight and the job, and the way is followed from the page', { skip }, async () => {
  const page = await open('activities?tab=map&id=siege-orison', { game: 'playing' });
  assert.match(text(page), /Free Orison \(Siege of Orison\)/); assert.match(text(page), /Set a route to Crusader on the map and jump there\./); assert.match(text(page), /accept Orison Platforms Under Attack/);
  assert.equal(page.main, 'Guide me there'); await page.press('Guide me there');
  const f = page.api.followed(); assert.deepEqual([f.id, f.kind, f.map, f.step.id], ['siege-orison', 'earn', 'siege-orison', 'party']);
});
test('Done goes from point to point, Back a step goes back, also over the border of a step, and Undo takes back what was pressed', { skip }, async () => {
  const page = await open('activities?tab=map&id=siege-orison', { game: 'playing' }); await page.press('Guide me there');
  assert.equal(page.main, 'Done, next step'); await page.press('Done, next step'); const at = () => { const f = page.api.followed(); return [f.step.id, f.point?.n ?? null]; };
  assert.deepEqual(at(), ['roof', 1]); assert.match(text(page), /Step 2 of 11, point 1 of 8/); await page.press('I am there, next point'); assert.deepEqual(at(), ['roof', 2]); assert.match(text(page), /Your hangar/);
  await page.press('Back a step'); assert.deepEqual(at(), ['roof', 1]); await page.press('Back a step'); assert.deepEqual(at(), ['party', null]); assert.ok(!page.api.goals().builtIn.find((g) => g.id === 'siege-orison').steps[0].done, 'the step is open again');
});
test('without an id it is the way that is followed, and else the list of all', { skip }, async () => {
  const page = await open('activities?tab=map', { game: 'playing' }); assert.equal(page.rows('maps').length, 30); page.api.follow({ kind: 'earn', id: 'worm' });
  const { data } = await open('activities?tab=map&id=worm', { game: 'playing' }); assert.equal(data.route.id, 'worm'); assert.equal(page.api.route({}).id, 'worm');
});
test('every map there is opens on every one of its steps, with no word that is broken', { skip }, async () => {
  const page = await open('home', { game: 'playing' }); assert.equal(page.api.maps().length, routes.length);
  for (const { id } of page.api.maps()) { const r = page.api.route({ id }); assert.ok(r.title && r.steps.length, id); assert.equal(r.steps.filter((s) => s.points.length).length, Object.keys(routes.find((x) => x.id.replace(/^way:/, '') === id).steps).length, `${id}: all its points are on a step`); assert.ok(r.steps.every((s) => s.title && !/undefined|null/.test(s.title)), id); }
  assert.equal(page.api.route({ id: 'nothing' }), null); assert.equal(page.api.route({ id: 5 }), null);
});
test('a map stands one press away from every activity that has one, from its goal and from Home', { skip }, async () => {
  const page = await open('activities?tab=top', { game: 'playing' }); await page.press('Map of the way: Free Orison (Siege of Orison)'); assert.deepEqual(page.went, { screen: 'activities', tab: 'map', id: 'siege-orison' });
  const goal = await open('progress?tab=goal&id=worm', { game: 'playing' }); await goal.press('Map of the way'); assert.equal(goal.went.id, 'worm');
  const way = await open('jobs?tab=ways&way=rescue-beacons', { game: 'playing' }); await way.press('Map of the way'); assert.equal(way.went.id, 'rescue-beacons');
});
