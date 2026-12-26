'use strict';
// What stands on the pages about goals and trade routes besides the goals themselves: the same shop and the same pads as everywhere else.
const test = require('node:test');
const assert = require('node:assert/strict');
const { market, gear, price, AT, NOW, DAY } = require('./market.cjs');

/** The player stands in Area 18. */
const standing = (o) => { const made = market(o); made.api.setSettings({ at: { place: AT.tdd, name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW } }); return made; };

test('the list of a goal names the shop for all pieces of a thing, like the packing list does', () => {
  const { api } = standing({ things: [gear('FS-9 Magazine (75 Cap)', 'tdd', { buy: 1500 }), gear('FS-9 Magazine (75 Cap)', 'hur', { buy: 100 })] });
  const of = (items) => { const { count, offer } = items.find((x) => x.name === 'FS-9 Magazine (75 Cap)'); return [count, offer.place, offer.price]; };
  const list = of(api.coachKits().find((k) => k.id === 'kit-worm').items);
  assert.deepEqual(list, [6, AT.hur, 100], 'three minutes of flight are not worth 1,400, but 8,400');
  assert.deepEqual(of(api.goals().builtIn.find((g) => g.id === 'worm').kit), list);
});
test('a ship that is picked brings its hold, and picking none takes both away everywhere', () => {
  const { api } = market({ ship: null, money: 100000, prices: [price('Waste', 'tdd', { buy: 100, stock: 500 }), price('Waste', 'arc', { sell: 150, room: 500 })] });
  const facts = () => [api.you().ship?.name ?? null, api.settings().scu, api.runs().ask, api.runs().with.scu, api.first().ask];
  const before = facts();
  assert.deepEqual([before[0], before[2], before[3]], [null, 'ship', null]);
  api.setSettings({ shipId: 'barge' });
  assert.deepEqual([...facts().slice(0, 4), api.runs().best.scu], ['Barge', 100, null, 100, 100]);
  api.setSettings({ shipId: '' });
  assert.deepEqual(facts(), before);
  api.setSettings({ shipId: 'barge' });
  api.setSettings({ scu: 30 });
  api.setSettings({ shipId: '' });
  assert.deepEqual([api.settings().scu, api.runs().with.scu], [30, 30], 'what they typed is theirs');
});
test('a ship without a hold carries nothing, and one whose hold no list has is asked for', () => {
  const data = { more: { wikiVehicles: [['dart', 'Dart', 0], ['barge', 'Barge', null]].map(([uuid, name, cargo]) => ({ uuid, name, slug: uuid, maker: 'RSI', cargo, role: 'Freight', status: 'flight-ready' })), uexVehicles: [] } };
  const { api } = market({ ship: null, prices: [price('Waste', 'tdd', { buy: 100, stock: 500 }), price('Waste', 'arc', { sell: 150, room: 500 })], ...data });
  const of = (shipId) => { api.setSettings({ shipId }); const r = api.runs(); return [r.ask, r.with.scu, r.rows.length]; };
  assert.deepEqual([of('dart'), of('barge')], [[null, 0, 0], ['ship', null, 0]]);
});
test('a report grows too old while the helper stays open, as it does at the next start', () => {
  let now = NOW;
  const { api } = market({ now: () => now, prices: [price('Waste', 'arc', { sell: 150, room: 50, days: 58 })] });
  const { id } = api.search('Waste')[0];
  assert.deepEqual([api.worth(id).verdict, api.worth(id).best.price], ['sell', 150]);
  now += 3 * DAY;
  assert.deepEqual([api.worth(id).verdict, api.worth(id).best], ['old', null]);
});
test('a watched price names the shops that the page of the thing names', () => {
  const { api } = standing({ prices: [price('Waste', 'tiny', { sell: 900, room: 50 }), price('Waste', 'arc', { sell: 150, room: 50 }), price('Waste', 'ruin', { buy: 99, stock: 50 }), price('Waste', 'tdd', { buy: 100, stock: 50 }), price('Scrap', 'tdd', { buy: 7, stock: 50 })] });
  const ids = ['Waste', 'Scrap'].map((name) => api.search(name)[0].id);
  for (const id of ids) api.pin(id, true);
  const [waste, scrap] = api.home().pins;
  assert.deepEqual([waste.sell.place, waste.buy.place, waste.since], [AT.arc, AT.tdd, null], 'the camp pays most, but its pads are too small, and 1 aUEC is no reason to jump');
  const { best, buy } = api.worth(ids[0]);
  assert.deepEqual([waste.sell.place, waste.buy.place], [best.place, buy.pick.place]);
  assert.deepEqual([scrap.sell, scrap.buy.price], [null, 7], 'nobody buys it');
});
test('trade routes count with the hold and the money that were said, none at all included, and with the own ones for everything that is no amount', () => {
  const { api } = standing({ scu: 40, money: 5000, prices: [price('Waste', 'tdd', { buy: 100, stock: 500 }), price('Waste', 'arc', { sell: 150, room: 500 })] });
  const of = (o) => { const { rows, scu, budget } = api.routes(o); return [rows[0]?.scu ?? null, scu, budget]; };
  const own = [40, 40, 5000];
  for (const o of [undefined, {}, { scu: null, budget: null }, { scu: -1, budget: NaN }, { scu: 'abc', budget: Infinity }, { scu: '', budget: {} }]) assert.deepEqual(of(o), own);
  assert.deepEqual([of({ budget: 0 }), of({ scu: 0 })], [[null, 40, 0], [null, 0, 5000]], 'who has no money can buy nothing');
  assert.deepEqual(of({ scu: '10', budget: '700' }), [7, 10, 700]);
});
test('a goal to buy a thing sends them to the shop that the page of the thing names', () => {
  const { api } = standing({ prices: [price('Waste', 'ruin', { buy: 99, stock: 50 }), price('Waste', 'tdd', { buy: 100, stock: 50 })] });
  const [{ id }] = api.search('Waste');
  const { price: costs, place } = api.worth(id).buy.pick;
  const [save, buy] = api.addGoalFrom('entry', id).steps.map((s) => s.text);
  assert.deepEqual([costs, place, save], [100, AT.tdd, 'Save up 100 aUEC'], 'the first of the list is a jump away');
  assert.match(buy, /^Buy it for 100 aUEC in Area 18, ArcCorp/);
});
test('what is typed into the goal of a rank is noted as the standing, but nothing that is no number', () => {
  const { make, world } = require('./world.cjs');
  const { api } = make({ data: world(), now: () => NOW }).s;
  const track = api.repTracks().find((t) => t.faction === 'Headhunters').id;
  const { id, steps: [step] } = api.addGoalFrom('rank', track);
  const noted = (have) => { api.count(id, step.id, have); return api.repTracks().find((t) => t.id === track).rep; };
  for (const odd of ['', ' ', 'abc', NaN, Infinity, -5, {}, [], true]) assert.equal(noted(odd), null, `nobody told a standing with ${JSON.stringify(odd)}`);
  assert.deepEqual([noted('120'), noted('abc'), noted(null), noted(0.4)], [120, 120, 0, 0]);
});
test('a trade is one goal, however often it is added, and so is everything else until it is done', async () => {
  const { make, world } = require('./world.cjs');
  const lists = world();
  lists.wikiFactions[0].ranks.push({ name: 'Contractor', min: 2200 });
  let now = NOW;
  const { api } = make({ data: lists, now: () => now, net: { refresh: async (cache) => { cache.write('wikiJobs', lists.wikiJobs); return [{ name: 'wikiJobs', ok: true, fetched: true }]; } } }).s;
  const ladder = api.repTracks().find((t) => t.faction === 'Headhunters').id;
  const add = (kind, id) => { now += 1000; return api.addGoalFrom(kind, id); };
  const all = () => [['wikelo', 'w1'], ['blueprint', 'bp1'], ['rank', ladder], ['mission', 'm1'], ['entry', require('./fixture.cjs').O3]].map((x) => add(...x).id);
  const first = all();
  const [trade] = first;
  api.count(trade, api.goals().own.find((g) => g.id === trade).steps[0].id, 3);
  assert.deepEqual([all(), api.goals().own.length], [first, 5]);
  assert.equal(add('wikelo', 'w1').steps[0].have, 3, 'what was typed into it stays');
  assert.equal(api.home().goals[0].id, trade, 'it is the one in hand now');
  api.setRep(ladder, 900);
  const next = add('rank', ladder);
  assert.deepEqual([first.includes(next.id), next.title], [false, 'Reach Contractor with Headhunters'], 'after a rank comes the next one');
  lists.wikiJobs.w1.wants[0].scu = 8;
  await api.refresh();
  const more = add('wikelo', 'w1');
  assert.deepEqual([more.id === trade, more.steps[0].need], [false, 8], 'a patch made him ask for more');
  for (const s of more.steps) api.check(more.id, s.id, true);
  assert.ok(![trade, more.id].includes(add('wikelo', 'w1').id), 'what is done can be done once more');
  for (const [kind, id] of [['wikelo', 'nothing of the kind'], ...['__proto__', 'constructor', 'toString', null, undefined, 7].map((odd) => [odd, 'w1'])]) assert.equal(api.addGoalFrom(kind, id), null);
});
test('the clock of the Executive Hangar says how long a light takes and when it changes, and it can be set back after it was cleared', () => {
  const MIN = 60000;
  const { api } = standing({});
  assert.deepEqual([api.hangar(), api.hangarBeat()], [null, { charge: 24 * MIN, drain: 12 * MIN, dark: 5 * MIN }], 'who stands there to set it wants to know how long to wait');
  const { start, clock } = api.hangarSeen('turnedGreen', 3);
  assert.deepEqual([start, clock.changesAt, clock.changesIn], [NOW - 72 * MIN, NOW + 48 * MIN, 48 * MIN]);
  assert.deepEqual([api.hangarSeen('forget'), api.hangarSeen('at', start).start], [null, start]);
  for (const odd of [undefined, null, 'x', '5', NaN, -1, 1e300, NOW + MIN]) assert.equal(api.hangarSeen('at', odd).start, start, 'only a moment that has been');
});
