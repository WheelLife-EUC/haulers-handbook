'use strict';
// The closest ranks as src/api/next.js gives them to Home and Progress while "Guide me" is on. How one row is worked out stands in rep.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { make, mission, world } = require('./world.cjs');

const RANKS = [{ name: 'Neutral', min: 0 }, { name: 'Member', min: 800 }];
const idOf = (faction) => `${faction}|FactionReputation`;
const work = (uuid, faction, amount, system = 'Stanton') => mission(uuid, `Job ${uuid}`, { type: 'Delivery', systems: [system], rewardMax: 1000, minutes: 10, faction, reputation: [{ faction, scope: 'FactionReputation', amount }] });
const MAP = {
  places: [{ name: 'microTech', system: 'Stanton', x: 0, y: 0, z: 0, body: 'Planet', size: 0.001 }, { name: 'Port Tressler', system: 'Stanton', x: 0, y: 0, z: 0, on: 'microTech' }],
  drives: [{ name: 'Plain Drive', speed: 200e6, first: 10e6, second: 10e6, engage: 1500, spool: 5, ships: ['hauler'] }],
};
/** Somebody in Stanton, who has these points. */
function player(jobs, reps, more = {}) {
  const { api } = make({ data: { ...world(), ...more, wikiFactions: ['Covalex', 'Red Wind', 'Foxwell'].map((name) => ({ uuid: name, name, scope: 'FactionReputation', ranks: RANKS, lawful: true })), wikiMissions: jobs } }).s;
  for (const [faction, rep] of Object.entries(reps)) api.setRep(idOf(faction), rep);
  return api;
}
const brief = (rows) => rows.map((r) => [r.faction, r.runs, r.job?.title ?? null, r.guided]);

test('with Guide me on the closest rank is one with a job in the own star system, and a row says so where that is another answer', () => {
  const api = player([work('near', 'Covalex', 400), work('far', 'Covalex', 800, 'Pyro'), work('away', 'Red Wind', 800, 'Pyro'), work('slow', 'Foxwell', 100)], { Covalex: 10, 'Red Wind': 5, Foxwell: 5 });
  const all = [['Covalex', 1, 'Job far', null], ['Red Wind', 1, 'Job away', null], ['Foxwell', 8, 'Job slow', null]];
  const own = [['Covalex', 2, 'Job near', 'Stanton'], ['Foxwell', 8, 'Job slow', null], ['Red Wind', 1, 'Job away', null]];
  assert.deepEqual([brief(api.nextRanks()), brief(api.nextRanks({ guided: true }))], [all, own], 'the job there, although one elsewhere takes fewer');
  api.coachSet({ on: true, asked: true });
  assert.deepEqual([brief(api.nextRanks()), brief(api.nextRanks({ limit: 1 })), brief(api.nextRanks({ guided: false }))], [own, own.slice(0, 1), all]);
  assert.deepEqual(brief(api.nextRanks({ system: 'Pyro' })), all, 'whoever is in Pyro gets the same with it as without');
  api.setRep(idOf('Covalex'), null);
  assert.deepEqual(brief(api.nextRanks()), [['Foxwell', 8, 'Job slow', 'Stanton'], ['Red Wind', 1, 'Job away', null]], 'the same job, but another rank is the first one');
  api.setRep(idOf('Foxwell'), null);
  assert.deepEqual(brief(api.nextRanks()), [['Red Wind', 1, 'Job away', null]], 'where nobody has a job there it is the one for everybody');
});

test('from a star system that no list has nobody knows how many jumps it is, and no gate is made up', () => {
  const api = player([{ ...work('there', 'Covalex', 400), places: ['Lorville'] }, work('somewhere', 'Red Wind', 400, 'Pyro')], {}, { gameMap: MAP });
  const ways = (at) => { api.setSettings({ shipId: '', at: at && { ...at, name: at.place, by: 'game', seen: 1 } }); return api.missions({ mine: 'can' }).rows.map((r) => [r.title, r.start, r.way]).sort(); };
  assert.deepEqual(ways({ place: 'Terra Prime', system: 'Terra' }), [['Job somewhere', 'unknown', null], ['Job there', 'place', { to: 'Lorville', system: 'Stanton', minutes: null, jumps: null }]]);
  assert.deepEqual(ways(null), ways({ place: 'Terra Prime', system: 'Terra' }), 'no more than from nowhere');
  assert.deepEqual(ways({ place: 'Port Tressler', system: 'Stanton' })[0], ['Job somewhere', 'gate', { to: 'Pyro Gateway (Stanton)', system: 'Stanton', minutes: null, jumps: 1 }], 'from Stanton it is known');
});
test('a rank that was put right can be put back as it stood, with its day', () => {
  const api = player([work('near', 'Covalex', 400)], { Covalex: 10 });
  const [was, id] = [api.you().ranks, idOf('Covalex')];
  api.setRep(id, 900);
  assert.equal(api.repTracks().find((t) => t.id === id).rep, 900);
  assert.equal(api.undoRep(id), true);
  assert.deepEqual([api.you().ranks, api.repTracks().find((t) => t.id === id).rep], [was, 10]);
  for (const nothing of [id, idOf('Foxwell'), 'nobody', null, undefined]) assert.equal(api.undoRep(nothing), false, 'there is nothing to take back');
});
test('where no open job leads up, the way begins with the one most others wait for', () => {
  const first = { any: ['permit'], count: 1, points: false };
  const jobs = [{ ...work('small', 'Covalex', 60), onceOnly: true }, { ...work('permit', 'Covalex', 50), onceOnly: true }, { ...work('big', 'Covalex', 400), before: [first] }, { ...work('long', 'Covalex', 200), before: [first] }];
  const at = (rep, list = jobs) => player(list, rep == null ? {} : { Covalex: rep }).repPlan(idOf('Covalex')).first;
  assert.deepEqual(at(100), { uuid: 'permit', title: 'Job permit', asks: 2 });
  assert.deepEqual([at(null), at(800), at(100, [...jobs, work('open', 'Covalex', 100)]), at(100, jobs.slice(0, 1))], [null, null, null, null], 'the rank is not known, it is the highest, a job leads up already, and nobody waits for one');
});
