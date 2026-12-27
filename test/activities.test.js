'use strict';
// What there is to do for fun: the table points only at what exists, the three tiers, who can start what, and the pick for now.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { ACTIVITIES, TIERS, suits, inTime } = require('../src/data/activities');
const { stage } = require('./ui/stage.cjs');
const temp = require('./temp.cjs');
const data = process.env.HELPER_SAMPLE || path.join(__dirname, '..', 'data');
const skip = fs.existsSync(path.join(data, 'cache')) ? false : 'needs lists that were fetched';
const open = async (t, more = {}) => { const st = await stage({ data, dir: temp(), game: 'playing', ...more }); t.after(() => st.close?.()); return st.api; };

test('every built-in goal stands in exactly one tier, and nothing points at what isn\'t there', { skip }, async (t) => {
  const api = await open(t); const goals = api.goals().builtIn.map((g) => g.id); const ways = api.coachWays({ crew: 'either', risk: 5 }).rows.map((w) => w.id);
  assert.deepEqual(ACTIVITIES.map((a) => a.goal).filter(Boolean).sort(), [...goals].sort()); for (const a of ACTIVITIES) if (a.way) assert.ok(ways.includes(a.way), a.id);
  for (const a of ACTIVITIES) { assert.ok(a.goal || a.way || a.jobs, a.id); assert.ok(TIERS.some((x) => x.id === a.tier), a.id); assert.ok(a.does.endsWith('.') && a.does.length < 60, a.id); }
  assert.equal(new Set(ACTIVITIES.map((a) => a.id)).size, ACTIVITIES.length);
});

test('each row has a name, a danger, its page and a way over the game, and says what is missing', { skip }, async (t) => {
  const { rows, tiers, rule } = (await open(t)).activities(); assert.equal(rows.length, ACTIVITIES.length); assert.match(rule, /^The more people, gear, time and danger/); assert.deepEqual(tiers.map((x) => x.id), ['top', 'second', 'third']);
  for (const r of rows) { assert.ok(r.name && r.riskName && r.go && r.follow, r.id); assert.ok(['yes', 'ask', 'no', 'done'].includes(r.state), `${r.id} ${r.state}`); assert.equal(r.state === 'no', r.missing.length > 0, r.id); if (r.state === 'ask') assert.ok(r.asks[0], r.id); }
  assert.deepEqual(rows.find((r) => r.id === 'worm').missing, ['a group']);
});

test('the gold run is the tips of Bit Zeros, with what the list asks for them', { skip }, async (t) => {
  const { rows, gold } = (await open(t)).activities({ tier: 'top' }); assert.ok(rows.every((r) => r.tier === 'top')); const heist = rows.find((r) => r.id === 'gold-run');
  assert.deepEqual(heist.jobs.map((j) => [j.title, j.cost]).sort((a, b) => a[1] - b[1]), [['Easy Pickings', 13500], ['Goods for the Getting', 33000], ['XenoThreat = GoodLoot', 43000]]);
  assert.deepEqual(heist.follow, { kind: 'earn', id: 'gold-run' }); assert.equal(heist.minutes, null); assert.ok(gold === null || gold.oldest > 0);
});

const row = (id, more = {}) => ({ id, tier: 'third', state: 'yes', alone: true, risk: 2, minutes: [30, 30], ...more });
const ids = (rows, by) => suits(rows, by).map((r) => r.id);
test('what suits now: begun first, then ready, then the higher tier; nothing that lacks, takes too long, is too dangerous or needs company', () => {
  const rows = [row('easy'), row('big', { tier: 'top' }), row('unsure', { tier: 'top', state: 'ask' }), row('begun', { begun: true }), row('lacks', { state: 'no' }), row('over', { state: 'done' }), row('group', { alone: false, tier: 'second' }), row('risky', { risk: 5 }), row('long', { minutes: [180, 200] }), row('cell', { only: 'x' }), row('new', { fresh: true })];
  assert.deepEqual(ids(rows, { risk: 4, minutes: 60 }), ['begun', 'big', 'easy', 'unsure']); assert.deepEqual(ids(rows, { risk: 4, minutes: 60, crew: 'friends' }), ['begun', 'big', 'group', 'easy', 'unsure']);
  assert.deepEqual(ids(rows, { risk: 4, minutes: 60, fresh: true, day: 0 }), ['begun', 'easy', 'new', 'big', 'unsure']); assert.deepEqual(ids(rows, { tier: 'top' }), ['big', 'unsure']);
  assert.deepEqual([0, 1, 2].map((day) => ids([row('a'), row('b')], { day })[0]), ['a', 'b', 'a']);
});
test('a time nobody knows is no time that fits, but no reason to leave it out either', () => {
  assert.equal(inTime(row('a', { minutes: null }), 60), null); assert.equal(inTime(row('a', { minutes: null, stop: true }), 60), true); assert.equal(inTime(row('a'), 20), false); assert.deepEqual(ids([row('dunno', { minutes: null }), row('fits')], { minutes: 60 }), ['fits', 'dunno']);
});

test('the pick goes round, listens to the choices, and a new player gets the easy tier', { skip }, async (t) => {
  const api = await open(t); const first = api.activityNow({ risk: 5 }); assert.ok(first.of > 3); const seen = new Set(); for (let n = 0; n < first.of; n++) seen.add(api.activityNow({ risk: 5, n }).row.id); assert.equal(seen.size, first.of); assert.equal(api.activityNow({ risk: 5, n: first.of }).row.id, first.row.id);
  assert.ok(!seen.has('worm')); assert.ok(api.activityNow({ tier: 'top', crew: 'friends', risk: 5 }).of > api.activityNow({ tier: 'top', crew: 'alone', risk: 5 }).of); assert.equal(api.activityNow({ tier: 'top', risk: 1 }).row, null);
  const fresh = await open(t, { who: 'new' }); assert.equal(fresh.activityNow({}).row?.tier, 'third');
});

test('the card over the game offers one thing for fun near the end, and it stays a good idea in another star system', { skip }, async (t) => {
  const api = await open(t); const all = api.ideas(); const fun = all.filter((x) => x.kind === 'fun'); assert.ok(fun.length <= 1); if (fun[0]) { assert.equal(all.at(-1), fun[0]); assert.ok(fun[0].step.how.length <= 4); assert.equal(api.ideaFits(fun[0]), true); }
  assert.equal(new Set(all.map((x) => x.step.title)).size, all.length);
});
