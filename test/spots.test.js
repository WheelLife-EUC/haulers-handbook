'use strict';
// Every other spot one walks to: the cargo area, the refinery, the clinic. The same way stands on the page of the place, in a run and in a job.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spots } = require('../src/data/coach/inside.json');
const { SPOTS, spotsOf, waySpot, wayOfJob } = require('../src/data/inside');
const { loadStep, fetchStep, refineStep, LED } = require('../src/data/travel');

test('every spot has a kind the pages know, and no place has two ways to one of them', () => {
  assert.deepEqual(spots.filter((w) => !SPOTS[w.spot]).map((w) => w.id), []);
  const all = spots.flatMap((w) => w.places.map((p) => `${p} ${w.spot} ${w.name ?? ''}`));
  assert.deepEqual(all.filter((x, i) => all.indexOf(x) !== i), []);
});

test('a job leads to the cargo area with whole SCU and to the package desk with anything else', () => {
  const cargo = waySpot('Levski', 'cargo');
  assert.ok(cargo.how.length);
  assert.deepEqual(wayOfJob({ place: 'Levski', unit: 'SCU' }), cargo);
  assert.notDeepEqual(wayOfJob({ place: 'Levski', unit: 'boxes' }), cargo);
  assert.equal(wayOfJob({ place: 'Nowhere', unit: 'SCU' }), null);
  assert.equal(wayOfJob({ place: null, unit: 'SCU' }), null);
  assert.deepEqual(spotsOf(undefined), []);
});

test('what is loaded, fetched or refined begins with the way there, and without one stays as it was', () => {
  const walk = { how: ['Turn left.', 'Go up.'] };
  const more = (f) => [f(walk).how, f(null).how];
  for (const f of [(w) => loadStep({ kind: 'Station', boxes: 4, walk: w }), (w) => refineStep({ scu: 8 }, w)]) { const [with_, without] = more(f); assert.deepEqual(with_, [...walk.how, ...without]); }
  const [with_, without] = more((w) => fetchStep({ short: 'Levski', kind: 'Station', flight: null, walk: w }, [{ name: 'Gold', amount: 4, cargo: true }]));
  assert.deepEqual(with_, [without[0], ...walk.how, ...without.slice(1)]);
  const gear = fetchStep({ short: 'Levski', kind: 'Station', flight: null, walk }, [{ name: 'Rifle', amount: 1, cargo: false }]);
  assert.ok(!gear.how.includes('Turn left.'), 'gear lies in a kiosk and not in the cargo area');
  assert.match(LED.words, /^Press F2, then 1/);
});

test('a step of a goal that leads into a quest site has the way inside with it', () => {
  const { createService } = require('../src/service');
  const fs = require('node:fs'); const path = require('node:path'); const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-spots-'));
  const { api } = createService({ dir });
  const all = api.goals().builtIn;
  const steps = all.flatMap((g) => g.steps.map((s) => [`${g.id}/${s.id}`, s.finds ?? []]));
  const told = new Map(steps);
  assert.deepEqual(told.get('exec-hangar/red').map((f) => f.name), ['Red card printer']);
  assert.ok(told.get('exec-hangar/red')[0].how.length > 1);
  assert.ok(steps.filter(([, f]) => f.length).length >= 60);
  const g = all.find((x) => x.next?.finds);
  assert.ok(!g || g.steps.includes(g.next), 'the step in hand is one of the steps, not a copy of it');
  fs.rmSync(dir, { recursive: true, force: true });
});
test('a box for Green Imperial Medical goes to Grim HEX, and the marker says to which elevator', () => {
  const { createSpell } = require('../src/data/spell');
  const { taskOf } = require('../src/data/first');
  const todo = taskOf('Deliver 0/3 SCU of Medical Supplies to Green Imperial Medical', createSpell([{ name: 'Grim HEX' }]));
  assert.deepEqual([todo.place, todo.left], ['Grim HEX', 3]);
  assert.match(wayOfJob(todo).how.join(' '), /Follow the marker.*has refused job boxes/, 'a player tried the hangar and was turned away (2026-12-26), so nobody is told to stay there');
});
