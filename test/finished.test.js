'use strict';
// A tracked job that goes away with its pay: ticked where that is sure, one question where it is not, and nothing at all without a pay.
const test = require('node:test');
const assert = require('node:assert/strict');
const { playing, HAUL, job, SEC, MIN } = require('./playing.cjs');

const did = (p) => Object.keys(p.saved().did ?? {});
test('job gone and its pay there: ticked by itself, said over the game, and Undo takes it back', async (t) => {
  const p = await playing(t); p.play({ job: job() }, MIN); p.play({ job: null }); p.pays(-50000);
  assert.deepEqual(did(p), [HAUL]); assert.ok(p.notes.includes('Done and ticked: "Small haul"'), JSON.stringify(p.notes)); assert.equal(p.a.jobAsk(), null);
  const [read] = p.a.you().reads; assert.deepEqual([read.title, read.lines], ['Finished job', ['Done: Small haul']]); p.a.undoRead(read.at); assert.deepEqual(did(p), []);
});
test('the pay may come first', async (t) => {
  const p = await playing(t); p.play({ job: job() }, MIN); p.pays(-50000); assert.deepEqual(did(p), []); p.play({ job: null }); assert.deepEqual(did(p), [HAUL]);
});
test('another sum is one short question, and the answer counts', async (t) => {
  for (const yes of [true, false]) {
    const p = await playing(t); p.play({ job: job() }, MIN); p.play({ job: null }); p.pays(-25000); assert.deepEqual(did(p), []); const q = p.a.jobAsk(); assert.deepEqual([q.id, q.title, q.sum], [HAUL, 'Small haul', 25000]);
    p.a.setJobAnswer(yes); assert.deepEqual([did(p), p.a.jobAsk()], [yes ? [HAUL] : [], null]);
  }
});
test('no pay, a far other sum, one that comes late, a job nobody knows, or one that is ticked: nothing', async (t) => {
  const gone = async (then, j = job(), more) => { const p = await playing(t, more); p.play({ job: j }, MIN); p.play({ job: null }); then(p); return p; };
  for (const p of [await gone((p) => p.play({}, MIN)), await gone((p) => p.pays(-900000)), await gone((p) => { p.play({}, 2 * MIN); p.pays(-50000); }), await gone((p) => p.pays(-50000), job({ id: 'nobody', title: 'Nobody knows it' })), await gone((p) => p.pays(3000))]) assert.deepEqual([did(p), p.a.jobAsk()], [[], null]);
  const p = await gone((x) => x.pays(-25000), job(), { book: { did: { [HAUL]: 1700000000000 } } }); assert.equal(p.a.jobAsk(), null); assert.equal(p.saved().did[HAUL], 1700000000000);
});
test('a step of the guide tells the way in the city the game sees them in, without an answer about their home', async (t) => {
  const { a } = await playing(t); a.coachSet({ on: true, asked: true }); let step; for (let i = 0; i < 40 && !(step = a.coach().step)?.ways; i++) a.coachStep(step.id, 'skip');
  assert.ok(step?.ways, 'there is a step with ways'); const [city, other] = Object.keys(step.ways); assert.equal(step.way, null);
  a.setSettings({ at: { place: `${other}, x`, name: other, system: 'Stanton', by: 'game', seen: 1796000000000 } }); assert.equal(a.coach().step.way, step.ways[other]);
  a.coachSet({ home: city }); assert.equal(a.coach().step.way, step.ways[city], 'what they picked themselves counts'); a.coachSet({ home: null });
  a.setSettings({ at: { place: `${other}, x`, name: other, system: 'Stanton', by: 'you', seen: 1796000000000 } }); assert.equal(a.coach().step.way, null);
});
