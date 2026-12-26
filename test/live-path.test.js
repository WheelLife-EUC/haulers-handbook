'use strict';
// What the guide, the page of a job and the runs say of one thing is the same, on the sample data.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');
const content = require('../src/data/coach/path.json');

const steps = content.stages.flatMap((s) => s.steps);
const service = async (o) => (await open('home', o)).api;

test('every job that a step names is there under that name, from that company and in that star system', { skip }, async () => {
  const api = await service({ game: 'off' }); const named = steps.flatMap((s) => (s.jobs ?? []).map((j) => [s.id, j]));
  assert.ok(named.length > 5);
  for (const [id, { title, from, system }] of named) {
    const { rows } = await api.missions({ q: title, system, limit: 200 });
    assert.ok(rows.some((r) => r.title === title && r.from === from), `${id}: ${title}, ${from}, ${system}`);
  }
});
test('a job that a step calls good again and again does not come only once on its page', { skip }, async () => {
  const api = await service({ game: 'off' });
  const { title, from, system } = steps.find((s) => s.id === 'first-delivery').jobs.find((j) => j.system === 'Stanton');
  const row = (await api.missions({ q: title, system, limit: 200 })).rows.find((r) => r.title === title && r.from === from);
  assert.equal(row.onceOnly, false);
  assert.ok(!JSON.stringify(await api.mission(row.uuid)).includes('It comes only once'));
});
test('a run starts at every place the player can stand at, whether the game or they themselves said so', { skip }, async () => {
  const { api } = await open('home', { game: 'off', before: () => {} }); let runs = 0;
  for (const { name, system } of (await api.places({})).rows) {
    await api.setSettings({ at: { place: name, name, system, by: 'you', seen: Date.now() } });
    const { here, with: w } = await api.runs({}); if (!here) continue;
    runs += 1; assert.equal((await api.runs({ start: { place: w.from.place, system: w.from.system } })).best?.profit, here.profit, name);
  }
  assert.ok(runs > 15);
});
