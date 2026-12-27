'use strict';
// The warning before a job the player can't finish: one line that says what is missing and what to do about it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createCheck } = require('../src/data/eligible');
const { warnOf, warnNow } = require('../src/data/warn');
const { make, world, mission } = require('./world.cjs');

const TRACKS = [
  { id: 'Covalex|Hauling', faction: 'Covalex', scope: 'Hauling', label: 'Hauling', ranks: [{ name: 'Rookie', min: 0 }, { name: 'Junior', min: 500 }, { name: 'Member', min: 950 }] },
  { id: 'Foxwell|FactionReputation', faction: 'Foxwell', scope: 'FactionReputation', label: 'Reputation', ranks: [{ name: 'Applicant', min: 0 }, { name: 'Contractor', min: 750 }] },
];
const need = (faction, min, name, max = null) => ({ faction, scope: faction === 'Covalex' ? 'Hauling' : 'FactionReputation', name, min, max });
const job = (uuid, more = {}) => ({ uuid, title: `Job ${uuid}`, description: '', faction: 'Covalex', giver: null, type: 'Security', systems: ['Stanton'], reputation: [], hauling: [], released: true, before: [], hard: null, ...more });
const haul = (uuid, min, max = min, more = {}) => job(uuid, { type: 'Hauling', hauling: [{ name: 'Waste', min_amount: min, max_amount: max, unit: 'SCU' }], ...more });
const CUTLASS = { id: 'c', name: 'Cutlass Black', cargo: 46, box: 16, salvage: false, ore: 0, refuel: false };
const ME = { rep: { 'Covalex|Hauling': 100, 'Foxwell|FactionReputation': 0 }, all: false, crime: 0, money: 32000, crew: null, did: new Set(), events: new Set() };
const rankIn = (id, points) => TRACKS.find((t) => t.id === id)?.ranks.findLast((r) => r.min <= points)?.name ?? null;
/** The warning for jobs that share a name, all of which the player sees on the screen as one. */
function warn(jobs, me = {}, ship = CUTLASS, more = []) {
  const list = [jobs].flat(); const who = { ...ME, ...me, ship };
  const { check } = createCheck({ missions: new Map([...list, ...more].map((m) => [m.uuid, m])), tracks: TRACKS });
  return warnOf(list.map((m) => ({ m, check: check(m, who) })), who, ship, { rankIn, readKey: 'Ctrl + Alt + R' });
}
const brief = (w) => [w.state, w.text, w.do];
function now(jobs, ship = CUTLASS, o) {
  const list = [jobs].flat(); const { check } = createCheck({ missions: new Map(list.map((m) => [m.uuid, m])), tracks: TRACKS });
  return warnNow(list.map((m) => ({ m, check: check(m, { ...ME, ship }) })), ship, o);
}

test('a rank that is missing is named with the one they have, and how much is left', () => {
  assert.deepEqual(brief(warn(job('a', { needs: [need('Covalex', 500, 'Junior')] }))), ['no', 'Needs rank Junior with Covalex, you are Rookie', 'Get 400 more points there first. Progress in the helper shows how.']);
  assert.match(warn(job('a', { needs: [need('Covalex', 0, 'Rookie', 0)] }), { rep: { 'Covalex|Hauling': 960 } }).text, /^Your rank with Covalex is too high, it goes up to Rookie$/);
  assert.match(warn(job('a', { needs: [need('Covalex', 500, 'Junior')] }), { rep: { 'Covalex|Hauling': -5 } }).text, /^Covalex is hostile to you$/);
});
test('a CrimeStat that is too high says what is allowed and how it goes away, and one that is too low says so', () => {
  assert.deepEqual(brief(warn(job('a', { crimeMin: 0, crimeMax: 0 }), { crime: 2 })), ['no', 'You have CrimeStat 2, this needs none', 'Pay your fines first, at a Fines and Citations terminal.']);
  assert.equal(warn(job('a', { crimeMin: 0, crimeMax: 1 }), { crime: 2 }).text, 'You have CrimeStat 2, this needs 1 or lower');
  assert.equal(warn(job('a', { crimeMin: 3, crimeMax: 5 }), { crime: 1 }).text, 'Needs a CrimeStat of 3 or more, you have 1');
});
test('money that is missing for taking it', () => {
  assert.deepEqual(brief(warn(job('a', { cost: 50000 }))), ['no', 'Costs 50,000 aUEC to take, you have 32,000', 'Earn 18,000 more first.']);
});
test('a job that comes only once, one that was closed, and one that comes after another', () => {
  assert.deepEqual(brief(warn(job('a', { onceOnly: true }), { did: new Set(['a']) })), ['no', 'It comes only once: you have done it', 'Pick another job.']);
  const first = job('x', { title: 'First steps' });
  const w = warn(job('a', { before: [{ any: ['x'], count: 1 }] }), {}, CUTLASS, [first]);
  assert.deepEqual(brief(w), ['maybe', 'Not known: whether you did "First steps"', 'If you did, tick it off in the helper.']);
  assert.equal(warn(job('a', { before: [{ any: ['x'], count: 1, gone: 'First steps' }] }), {}, CUTLASS, [first]).state, 'no');
  assert.equal(warn(job('a', { off: true })).text, 'Switched off in the game, nobody can take it');
});
test('a company that turns away whoever stands well with another', () => {
  const m = job('a', { rivals: [{ faction: 'Foxwell', scope: 'FactionReputation', min: 0, max: null }] });
  assert.deepEqual([warn(m, { rep: { 'Foxwell|FactionReputation': 40 } }).state, warn(m, { rep: { 'Foxwell|FactionReputation': 40 } }).text], ['no', 'Needs no standing with Foxwell: you have 40, so they turn you away']);
  assert.equal(warn(m).state, 'yes', 'they have none'); assert.match(warn(m, { rep: {} }).text, /^Not known: your standing with Foxwell/);
});
test('a ship that can not do the work, one without a hold, and boxes that are too large', () => {
  assert.deepEqual(brief(warn(job('a', { type: 'Salvage' }))), ['no', "It takes a ship that can salvage, your Cutlass Black can't", 'Take or rent one that can.']);
  assert.deepEqual(brief(warn(haul('a', 96), {}, { ...CUTLASS, name: 'Gladius', cargo: 0, box: null })), ['no', 'Your Gladius has no cargo hold, this is 96 SCU', 'Take a ship with a hold.']);
  const big = haul('a', 40, 40, { description: 'You need a ship for 32 SCU containers.' });
  assert.deepEqual(brief(warn(big)), ['no', 'Its boxes can be 32 SCU, your Cutlass Black takes up to 16', 'Take a ship for larger boxes.']);
});
test('more than the hold takes is a matter of trips, and says how many at least', () => {
  assert.deepEqual(brief(warn(haul('a', 96))), ['maybe', 'At least 3 trips: your Cutlass Black holds 46 SCU, this is 96', 'Or take a ship with more room.']);
  assert.match(warn(haul('a', 61, 432)).text, /^At least 2 trips: .* this is 61 to 432$/, 'the least of it counts, nobody knows more');
  assert.match(warn(haul('a', 4, 96)).text, /^Maybe more than one trip: .* this is 4 to 96$/);
  assert.equal(warn(haul('a', 96, 96, { description: 'Covalex will set a delivery time limit.' })).do, 'It has a time limit, so more room is safer.');
});
test('too much for one player only where the game says so, and not for whoever plays with friends', () => {
  const m = job('a', { hard: { skill: 6, focus: 7, risk: 5, know: 4 } });
  assert.deepEqual(brief(warn(m)), ['maybe', 'Too much for one player, as the game rates it', 'Take a friend along, or pick another job.']);
  assert.equal(warn(m, { crew: 'friends' }).state, 'yes'); assert.equal(warn(job('a')).state, 'yes', 'without a rating nothing is said');
});
test('a job that is known to be broken says so', () => {
  const w = warn(job('a', { debug: 'HH_OLP_AtoB_WTP_MedicalSupplies' })); assert.deepEqual([w.state, w.text], ['maybe', 'This one may be broken']); assert.match(w.do, /Grim HEX on December 26/);
});
test('all is known and fine: one short line', () => {
  const m = haul('a', 20, 32, { needs: [need('Covalex', 500, 'Junior')], crimeMin: 0, crimeMax: 0, cost: 1000 });
  assert.deepEqual(warn(m, { rep: { 'Covalex|Hauling': 600 } }), { state: 'yes', text: 'You can take it, and it fits in your Cutlass Black', do: null, also: [] });
  assert.deepEqual(brief(warn(job('a'))), ['yes', 'You can take it', null]);
  assert.equal(warn(job('a', { description: 'Bring a handheld tractor beam.' })).do, 'Bring a handheld tractor beam.');
});
test('what is not known is called that, and never fine', () => {
  const says = (...x) => { const w = warn(...x); assert.equal(w.state, 'maybe'); return w.text; };
  const w = warn(job('a', { needs: [need('Covalex', 500, 'Junior')] }), { rep: {} });
  assert.deepEqual(brief(w), ['maybe', 'Not known: your rank with Covalex', 'Press F1, open Rep, pick Covalex and press Ctrl + Alt + R.']);
  assert.equal(says(job('a', { crimeMin: 0, crimeMax: 0 }), { crime: null }), 'Not known: your CrimeStat, this needs none');
  assert.equal(says(job('a', { crimeMin: 3, crimeMax: 5 }), { crime: null }), 'Not known: your CrimeStat, this needs 3 or more', 'not told is not the same as none');
  assert.equal(says(job('a', { cost: 50000 }), { money: null }), 'Not known: your money, it costs 50,000 aUEC to take');
  assert.equal(says(haul('a', 96), {}, null), 'Not known: which ship you fly'); assert.equal(warn(job('a'), {}, null).state, 'yes', 'a job that needs no ship does not ask for it');
  assert.equal(says(haul('a', 96), {}, { name: 'Zeus', cargo: null }), 'Not known: how much your Zeus holds');
  assert.equal(says(job('a', { type: 'Hauling' })), 'Not known: how much cargo it is', 'the data has no amount');
  assert.equal(says(haul('a', 20, 20, { description: 'All in 8 SCU containers.' }), {}, { ...CUTLASS, box: null }), 'It fits in your Cutlass Black, if that takes boxes of 8 SCU');
  assert.equal(says(haul('a', 60, 60, { description: 'All in 8 SCU containers.' }), {}, { ...CUTLASS, box: null }), 'At least 2 trips: your Cutlass Black holds 46 SCU, this is 60');
  assert.equal(says(job('a', { onceOnly: true })), 'Not known: whether you did it before, it comes only once');
});
test('a ship with modules is only held against more than it holds in any case once its module is said', () => {
  const galaxy = { ...CUTLASS, name: 'Galaxy', cargo: 64, box: 32, asks: true };
  assert.equal(warn(haul('a', 96), {}, galaxy).text, 'Not known: which module is in your Galaxy'); assert.equal(warn(haul('a', 40), {}, galaxy).state, 'yes');
  assert.equal(warn(haul('a', 96), {}, { ...galaxy, cargo: 720, asks: false }).state, 'yes');
});
test('the reason that weighs most stands first, and the others behind it', () => {
  const w = warn(haul('a', 96, 96, { needs: [need('Covalex', 500, 'Junior')], cost: 50000, onceOnly: true }), { did: new Set(['a']) });
  assert.equal(w.text, 'It comes only once: you have done it', 'nobody shall work for a rank that opens nothing'); assert.deepEqual(w.also.map((x) => x.slice(0, 11)), ['Needs rank ', 'Costs 50,00', 'At least 3 ']);
});
test('of jobs that share a title only what goes for all of them is certain', () => {
  assert.match(warn([haul('a', 20, 40), haul('b', 60, 90)]).text, /^Maybe more than one trip: .* this is 20 to 90$/);
  assert.equal(warn([haul('a', 20, 20), job('b', { type: 'Hauling' })]).text, 'Not known: how much cargo it is');
  const box = (id, n) => haul(id, 20, 20, { description: `Up in ${n} SCU containers.` });
  assert.equal(warn([box('a', 8), box('b', 32)]).text, 'Not known: how large its boxes are'); assert.equal(warn([box('a', 24), box('b', 32)]).state, 'no');
  assert.match(warn([job('a', { cost: 40000 }), job('b', { cost: 50000 })]).do, /^2 jobs have this name, and this goes for one of them\. Earn 8,000/);
});

test('for a job that is taken only the ship counts, and only what is certain', () => {
  assert.equal(now(haul('a', 96)), 'At least 3 trips: your Cutlass Black holds 46 SCU, this is 96. Or take a ship with more room.');
  assert.equal(now(haul('a', 96, 96, { needs: [need('Covalex', 500, 'Junior')], cost: 90000 }), { ...CUTLASS, cargo: 100 }), null, 'it was handed out');
  for (const [what, m, ship] of [['it may fit', haul('a', 4, 96)], ['nobody knows the hold', haul('a', 96), { name: 'Zeus', cargo: null }], ['nor the ship', haul('a', 96), null], ['nor the amount', job('a', { type: 'Hauling' })], ['nor the module', haul('a', 96), { ...CUTLASS, asks: true }]]) assert.equal(now(m, ship), null, what);
  assert.match(now(job('a', { type: 'Salvage' })), /can't\. Take or rent one that can\.$/);
});
test('what the game itself says is left goes before the data', () => {
  assert.equal(now(haul('a', 96), CUTLASS, { left: 40 }), null, 'the last trip'); assert.match(now(haul('a', 4, 96), CUTLASS, { left: 60 }), /^At least 2 trips: your Cutlass Black holds 46 SCU, 60 are left\./);
  assert.match(now([], CUTLASS, { left: 60 }), /^At least 2 trips/, 'also of a job no list has');
});

test('the card of a job under the mouse has the warning, by what the helper knows of the player', () => {
  const data = world(); data.wikiMissions.push(mission('h', 'Freight for Levski', { type: 'Hauling', faction: 'Covalex', rewardMax: 9000, hauling: [{ name: 'Waste', min_amount: 96, max_amount: 96, unit: 'SCU' }] }));
  data.wikiVehicles.push({ uuid: 'u-cut', name: 'Cutlass Black', slug: 'drak-cutlass-black', maker: 'Drake', cargo: 46, shield: 1, health: 1, status: 'flight-ready' });
  const { s } = make({ data }); assert.equal(s.card('mission:h').warn.text, 'Not known: which ship you fly');
  s.api.coachSet({ shipId: 'u-cut' }); assert.match(s.card('mission:h').warn.text, /^At least 3 trips: your Cutlass Black holds 46 SCU/); assert.equal(s.card('mission:h').can, s.api.mission('h').check.can, 'the checklist stays as it is');
});
