'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const youPart = require('../src/api/you');
const { mission } = require('./world.cjs');

/** Only what the check of a job asks the rest of the helper for. */
function player() {
  const notes = { rep: {}, repAt: {}, repIn: {}, repAll: false, did: {}, crime: null };
  const me = { money: null, crew: null, ship: null };
  const jobs = [mission('one', 'First job'), mission('two', 'Second job', { before: [{ any: ['one'], count: 1, points: false }] }), mission('dear', 'Dear job', { cost: 5000 })];
  const data = () => ({ missions: new Map(jobs.map((m) => [m.uuid, m])), tracks: [], catalog: { missions: jobs, events: [], older: [] } });
  let hear = null;
  const ctx = { m: data(), book: { get: () => notes, setRepIn() {} }, coach: { player: () => me }, on: (name, fn) => { if (name === 'game') hear = fn; } };
  youPart(ctx);
  return { ctx, notes, me, data, sit: (ship) => hear({ now: ship && { ship: { pilot: true, ...ship } } }) };
}

test('all jobs are checked in one go, with the same answer as one by one', () => {
  const { ctx } = player();
  const all = ctx.you.looked();
  assert.deepEqual([...all.keys()], ['one', 'two', 'dear']);
  for (const [id, m] of ctx.m.missions) assert.deepEqual(all.get(id), ctx.you.check(m));
  assert.deepEqual([...all.values()].map((x) => x.can), ['yes', 'ask', 'ask']);
});
test('who checks a few jobs takes the kept answers, and never starts to check them all', () => {
  const { ctx, me } = player();
  const dear = ctx.m.missions.get('dear');
  const alone = ctx.you.looker()(dear);
  const all = ctx.you.looked();
  assert.notEqual(alone, all.get('dear'), 'nothing was kept yet');
  assert.equal(ctx.you.looker()(dear), all.get('dear'));
  me.money = 100;
  const now = ctx.you.looker()(dear);
  assert.deepEqual([now.can, all.get('dear').can], ['no', 'ask'], 'they hold no longer');
  assert.deepEqual(now, ctx.you.check(dear));
  assert.notEqual(ctx.you.looker()(dear), now, 'and nothing new was kept');
});
test('the answers are kept until something about the player or the data changes', () => {
  const { ctx, notes, me, data, sit } = player();
  let last = ctx.you.looked();
  assert.equal(ctx.you.looked(), last, 'nothing new, so nothing is worked out again');
  const changed = (id) => { const now = ctx.you.looked(); assert.notEqual(now, last); assert.equal(ctx.you.looked(), now); last = now; return now.get(id).can; };
  notes.did.one = 1;
  assert.equal(changed('two'), 'yes', 'a finished job');
  me.money = 100;
  assert.equal(changed('dear'), 'no', 'money');
  me.money = 9000;
  assert.equal(changed('dear'), 'yes');
  me.ship = { id: 's', name: 'Aurora', cargo: 3 };
  changed('one');
  sit({ id: 's', name: 'Aurora', cargo: 3 });
  assert.equal(ctx.you.looked(), last, 'they sit in the ship they plan with');
  sit({ id: null, name: 'Prototype X', cargo: null });
  changed('one');
  me.ship = { id: 't', name: 'Titan', cargo: 8 };
  changed('one'); // the lists go by the one they plan with
  sit(null);
  changed('one');
  notes.crime = 2;
  changed('one');
  delete notes.did.one;
  assert.equal(changed('two'), 'ask', 'taken back');
  ctx.m = data();
  changed('one');
});
