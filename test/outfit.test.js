'use strict';
// Ships and gear for the player: what to change on a ship, which one to take next, which parts there are, and what an average one can do.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createStore } = require('../src/data/store');
const { yard, port, metric, shield, gun, plain, DAY, AREA18, HURSTON, PYRO, NOW } = require('./yard.cjs');
const { market, gear, AT, idOf } = require('./market.cjs');

const planned = (plan) => plan.changes.map((c) => [c.count, c.name, c.offer.cost]);
const groupOf = (plan, label) => plan.groups.find((g) => g.label === label);
/** The page of the Cutlass as it was saved some time ago, by the version of the helper and of the wiki that `tag` names. */
const saved = (dir, tag, { days = 1, slots = [['0.0', 'hardpoint_class_2', 'WeaponGun', 'Panther'], ['1', 'hardpoint_cooler_right', 'Cooler', 'ColdSnap']] } = {}) => createStore(path.join(dir, 'details'), () => NOW - days * DAY * 1000).write('ship-s-Cutlass', {
  slots: slots.map(([id, name, type, eq]) => ({ id, name, label: type, type, min: 2, max: 2, note: null, subTypes: [], stockUuid: `p-${eq}`, stockName: eq, tags: [] })), extras: null, image: null, description: null, url: null,
}, tag);
const VERSION = '4.10.3-LIVE.13165946'; // of the game, as the wiki of the small world has it
/** The answer, or a word when it takes longer than what lies on the disk. */
const atOnce = (work) => Promise.race([work, new Promise((done) => setTimeout(done, 1000, 'still waiting').unref())]);

// --- What to change on a ship ---

test('equal slots are one group, and the price is for all of them', async () => {
  const { s } = yard();
  const plan = await s.api.shipPlan('s-Cutlass');
  assert.deepEqual(plan.groups.map((g) => [g.count, g.label, g.part?.name ?? null, g.side]), [[3, 'Guns', 'Panther', null], [1, 'Shields', 'Stop', 'left'], [2, 'Coolers', 'ColdSnap', null], [1, 'Mining modules', null, null]]);
  assert.equal(plan.groups.reduce((n, g) => n + g.count, 0), 7, 'no slot is left out');
  assert.deepEqual(planned(plan), [[1, 'Chimalli', 3000], [2, 'RapidCool', 10000]]);
  assert.deepEqual([plan.changes[0].gain, plan.changes[0].metric], [0.5, { key: 'hp', label: 'hp', value: 150, stock: 100, unit: '' }]);
  assert.deepEqual([plan.ship, plan.rented, plan.loaded, plan.error, plan.claim], [{ id: 's-Cutlass', name: 'Cutlass' }, false, true, null, { minutes: 9.99, fastMinutes: 3.33, fastCost: 6251 }]);
  plain(plan);
});
test('nothing is better that takes something away', async () => {
  const { s } = yard();
  const plan = await s.api.shipPlan('s-Cutlass');
  const { best, fit, better, soldNotBetter, notSold, own } = groupOf(plan, 'Shields');
  assert.equal(best.name, 'Chimalli', 'the Shroud is stronger for 100, but it waits longer');
  assert.deepEqual([fit, better, soldNotBetter, notSold, own], [7, 3, 2, 1, 1]);
  assert.equal(groupOf(plan, 'Guns').best, null);
  assert.equal(plan.trade.name, 'Shroud');
  const rows = await s.api.upgrades('s-Cutlass', groupOf(plan, 'Shields').slots[0]);
  assert.deepEqual(rows.map((r) => [r.name, r.is, r.sold]), [['Rare', 'better', false], ['Chimalli', 'better', true], ['Lorica', 'better', true], ['Shroud', 'trade', true], ['Obscura', 'better', true], ['Stop', 'yours', true], ['Weak', 'less', true]]);
  assert.deepEqual(rows.filter((r) => r.best).map((r) => r.name), ['Chimalli']);
  plain(rows);
});
test('what is only better in another number than the first is named beside the changes', async () => {
  const { s } = yard({ parts: { Quick: [shield(150, 7), 8000], Quicker: [shield(100, 6), 10] } });
  const plan = await s.api.shipPlan('s-Cutlass');
  assert.deepEqual([planned(plan), plan.also], [[[1, 'Chimalli', 3000], [2, 'RapidCool', 10000]], []], 'a stronger shield comes first');
  const [slot] = groupOf(plan, 'Shields').slots;
  const of = (rows) => Object.fromEntries(rows.map((r) => [r.name, [r.is, r.by, r.gain]]));
  const { Chimalli, Quicker, Shroud, Stop, Weak } = of(await s.api.upgrades('s-Cutlass', slot));
  assert.deepEqual([Chimalli, Quicker, Shroud, Stop, Weak], [['better', 'hp', 0.5], ['less', 'delay', 0.25], ['trade', 'hp', 0.4], ['yours', null, 0], ['less', null, -0.4]], '`by` is the number the gain is about');
  await s.api.setFitted('s-Cutlass', [slot], 'p-Chimalli');
  const after = await s.api.shipPlan('s-Cutlass');
  assert.deepEqual([planned(after), after.also.map((c) => [c.name, c.metric.key, c.gain, c.offer.cost, c.sums.shield])], [[[2, 'RapidCool', 10000]], [['Quick', 'delay', 0.125, 8000, 150]]]);
  assert.deepEqual(of(await s.api.upgrades('s-Cutlass', slot)).Lorica, ['less', null, 0], 'the same in every number');
  await s.api.setRented('s-Cutlass', true);
  assert.deepEqual((await s.api.shipPlan('s-Cutlass')).also, []);
  plain(after);
});
test('what costs more than the money is "save up for"', async () => {
  const of = async (money) => { const { changes, next } = await yard({ money }).s.api.shipPlan('s-Cutlass'); return [changes.map((c) => c.name), next && [next.name, next.short]]; };
  assert.deepEqual(await of(9999), [['Chimalli'], ['RapidCool', 1]], 'the coolers cost 10,000 together');
  assert.deepEqual(await of(10000), [['Chimalli', 'RapidCool'], null]);
  assert.deepEqual(await of(0), [[], ['Chimalli', 3000]]);
  assert.deepEqual(await of(null), [['Chimalli', 'RapidCool'], null], 'nobody told how much money there is: no limit');
});
test('a part that was fitted counts as the one that is there, and can be taken back', async () => {
  const { s } = yard();
  const { sums, groups } = await s.api.shipPlan('s-Cutlass');
  assert.deepEqual(sums, { guns: 200, turrets: 100, shield: 100, missiles: 4 });
  const [slot] = groups.find((g) => g.label === 'Shields').slots;
  assert.deepEqual(await s.api.setFitted('s-Cutlass', [slot], 'p-Chimalli'), { [slot]: 'p-Chimalli' });
  const after = await s.api.shipPlan('s-Cutlass');
  assert.deepEqual([planned(after), after.sums.shield, groupOf(after, 'Shields').part.name, groupOf(after, 'Shields').fitted], [[[2, 'RapidCool', 10000]], 150, 'Chimalli', true]);
  assert.deepEqual((await s.api.upgrades('s-Cutlass', slot)).filter((r) => r.isStock || r.fromYard).map((r) => [r.name, !!r.fromYard]), [['Chimalli', false], ['Stop', true]]);
  assert.deepEqual(await s.api.setFitted('s-Cutlass', [slot], null), {}, 'the part of the shipyard again');
  assert.deepEqual((await s.api.shipPlan('s-Cutlass')).sums, sums);
  await s.api.setFitted('s-Cutlass', [slot], 'p-Lorica');
  assert.deepEqual(await s.api.setFitted('s-Cutlass', [slot], 'p-Stop'), {}, 'and so is naming it');
  for (const [ship, slots, part] of [['nobody', [slot], 'p-Lorica'], ['s-Cutlass', ['99'], 'p-Lorica'], ['s-Cutlass', [slot], 'nothing'], ['s-Cutlass', [slot], 'p-RapidCool'], ['s-Cutlass', [], 'p-Lorica'], [null, null, null]]) assert.equal(await s.api.setFitted(ship, slots, part), null);
  assert.deepEqual((await s.api.shipPlan('s-Cutlass')).groups.filter((g) => g.fitted), [], 'nothing of that was noted');
});
test('noting a part goes by the slots that are saved, and never waits for the wiki', async () => {
  const silent = () => yard({ net: { wikiDetail: () => new Promise(() => {}) } });
  const note = ({ s }) => atOnce(s.api.setFitted('s-Cutlass', ['1'], 'p-RapidCool'));
  const [never, before] = [silent(), silent()];
  assert.deepEqual([await note(never), never.calls], [null, []], 'the slots of a ship whose page was never opened are not known');
  saved(before.dir, '4.10.2-LIVE.1 / layout 3');
  assert.deepEqual([await note(before), before.calls], [{ 1: 'p-RapidCool' }, []]);
});
test('each change says what the whole ship would do with it', async () => {
  const { s } = yard({ money: 5000 });
  const { sums, changes, next } = await s.api.shipPlan('s-Cutlass');
  assert.deepEqual([sums.shield, changes.map((c) => [c.name, c.sums.shield, c.sums.guns]), next.name, next.sums], [100, [['Chimalli', 150, 200]], 'RapidCool', sums]);
  const armed = yard({ more: (_, data) => data.wikiComponents.push({ uuid: 'p-Rhino', name: 'Rhino', type: 'WeaponGun', subType: 'Gun', size: 2, requiredTags: [], metrics: gun(160)[1] }), parts: { Rhino2: [gun(150), 10] } });
  const rhino = (await armed.s.api.shipPlan('s-Cutlass')).changes.find((c) => c.name === 'Rhino2');
  assert.deepEqual([rhino.count, rhino.sums.guns, rhino.sums.turrets], [3, 300, 150], 'two for the pilot and one in the turret');
});
test('a gun in the turret is a gun of the crew', async () => {
  const { s } = yard({ more: (_, data) => data.wikiComponents.push({ uuid: 'p-Rhino', name: 'Rhino', type: 'WeaponGun', subType: 'Gun', size: 2, requiredTags: [], metrics: gun(160)[1] }) });
  const [, , turret] = groupOf(await s.api.shipPlan('s-Cutlass'), 'Guns').slots;
  await s.api.setFitted('s-Cutlass', turret, 'p-Rhino');
  const plan = await s.api.shipPlan('s-Cutlass');
  assert.deepEqual([plan.sums.guns, plan.sums.turrets], [200, 160]);
  assert.deepEqual(plan.groups.filter((g) => g.label === 'Guns').map((g) => [g.count, g.part.name]), [[2, 'Panther'], [1, 'Rhino']]);
});
test('a rented ship gets no changes', async () => {
  const { s } = yard();
  assert.equal(s.api.setRented('s-Cutlass', true), true);
  const plan = await s.api.shipPlan('s-Cutlass');
  assert.deepEqual([plan.rented, plan.changes, plan.next, plan.trade, groupOf(plan, 'Shields').best, plan.groups.length, plan.sums.shield], [true, [], null, null, null, 4, 100]);
  assert.equal(s.api.setRented('s-Cutlass', false), false);
  assert.equal((await s.api.shipPlan('s-Cutlass')).changes.length, 2);
  assert.equal(s.api.setRented('nobody', true), null);
});
test('an empty slot is a choice when every part takes something', async () => {
  const { s } = yard();
  const module = groupOf(await s.api.shipPlan('s-Cutlass'), 'Mining modules');
  assert.deepEqual([module.empty, module.choice, module.best, module.fit, module.sold], [true, true, null, 2, 2], 'the Vaux looks free of drawbacks, but its green zone charges slower');
  const free = yard({ more: (_, data) => { for (const c of data.wikiComponents) if (c.mining) c.mining.effects = c.mining.effects.filter((x) => x.good); for (const c of data.wikiComponents) if (c.name === 'Focus') c.metrics = [metric('window', 30)]; } });
  const plan = await free.s.api.shipPlan('s-Cutlass');
  assert.deepEqual(planned(plan).slice(0, 1), [[1, 'Vaux', 2000]], 'nothing has to come out for it, so it goes first, and the cheapest one wins');
});
test('a ship whose page was never opened, one without slots, and none', async () => {
  const { s } = yard({ net: { wikiDetail: async () => { throw new Error('site is down'); } } });
  const plan = await s.api.shipPlan('s-Cutlass');
  assert.deepEqual([plan.loaded, plan.groups, plan.changes, plan.next, plan.sums.shield], [false, [], [], null, 100]);
  assert.match(plan.error, /site is down/);
  const bare = yard({ net: { wikiDetail: async () => ({}) } });
  const empty = await bare.s.api.shipPlan('s-Cutlass');
  assert.deepEqual([empty.loaded, empty.groups, empty.error], [true, [], null]);
  for (const id of ['nobody', null, undefined, 7, {}, 'p-Stop']) assert.equal(await s.api.shipPlan(id), null);
});
test('a saved ship is the answer at once, however old it is, and the wiki is asked behind it', async () => {
  for (const [tag, days] of [[`${VERSION} / layout 3`, 1], ['4.10.2-LIVE.1 / layout 3', 1], [`${VERSION} / layout 2`, 1], [`${VERSION} / layout 4`, 91]]) {
    const { s, dir, calls } = yard({ net: { wikiDetail: () => new Promise(() => {}) } });
    saved(dir, tag, { days });
    const plan = await atOnce(s.api.shipPlan('s-Cutlass'));
    assert.deepEqual([plan.error, plan.loaded, plan.groups?.map((g) => [g.label, g.side])], [null, true, [['WeaponGun', null], ['Cooler', 'right']]], `${tag}, ${days} days`);
    const { slots, error } = await atOnce(s.api.shipMore('s-Cutlass'));
    assert.deepEqual([slots.map((x) => [x.name, x.outer]), error], [[['hardpoint_class_2', null], ['hardpoint_cooler_right', null]], null], 'what an old page lacks is not known, and nothing to complain about');
    assert.equal(calls.length, 1);
  }
});
test('a saved page of a ship with something else in it counts as missing, also for what asks nobody', async () => {
  for (const data of ['text', [], {}, { slots: 'x' }, { slots: {} }, { slots: [null] }, { slots: [{ id: '1', type: 'Cooler' }] }]) {
    const { s, dir } = yard({ net: { wikiDetail: async () => { throw new Error('site is down'); } } });
    createStore(path.join(dir, 'details')).write('ship-s-Cutlass', data, `${VERSION} / layout 4`);
    const { loaded, unasked, groups } = await s.api.shipPlan('s-Cutlass', { saved: true });
    assert.deepEqual([loaded, unasked, groups, s.api.partsList({ kind: 'Cooler' }).slots, s.api.worth('p-RapidCool').unasked?.name, s.api.setFitted('s-Cutlass', ['1'], 'p-RapidCool')], [false, true, [], false, 'Cutlass', null], JSON.stringify(data));
  }
});
test('what the wiki has by now comes into the open page by itself, and a site that is down is no news', async () => {
  let answer = null;
  const { s, dir } = yard({ net: { wikiDetail: () => new Promise((yes, no) => { answer = { yes, no }; }) } });
  saved(dir, '4.10.2-LIVE.1 / layout 3');
  const told = [];
  s.on('data', () => told.push(1));
  const labels = async (o) => (await atOnce(s.api.shipPlan('s-Cutlass', o))).groups?.map((g) => g.label);
  assert.deepEqual([await labels(), told], [['WeaponGun', 'Cooler'], []]);
  answer.yes({ ports: [port('hardpoint_shield_generator_left', 'Shield', 'Stop')] });
  await new Promise((done) => setTimeout(done, 20));
  assert.deepEqual([told, await labels({ saved: true }), await labels()], [[1], ['Shields'], ['Shields']]);
  const down = yard({ net: { wikiDetail: async () => { throw new Error('site is down'); } } });
  saved(down.dir, '4.10.2-LIVE.1 / layout 3');
  down.s.on('data', () => told.push(2));
  assert.deepEqual([(await down.s.api.shipPlan('s-Cutlass')).error, (await down.s.api.shipMore('s-Cutlass')).slots.length], [null, 2]);
  await new Promise((done) => setTimeout(done, 20));
  assert.deepEqual(told, [1]);
});
test('without internet the parts of a ship that was never opened are not known, in one word', async () => {
  const { s } = yard({ net: { wikiDetail: async () => { throw Object.assign(new Error('could not connect to api.star-citizen.wiki'), { silent: true, cut: true }); } } });
  const { groups, loaded, error } = await s.api.shipPlan('s-Cutlass');
  assert.deepEqual([groups, loaded, error, (await s.api.shipMore('s-Cutlass')).error], [[], false, 'offline', 'offline']);
});
test('the plan of a ship from what is saved asks nobody, and says when there is something to ask for', async () => {
  const { s: { api }, calls } = yard();
  const plan = await api.shipPlan('s-Cutlass', { saved: true });
  assert.deepEqual([plan.loaded, plan.unasked, plan.error, plan.groups, plan.changes, calls], [false, true, null, [], [], []]);
  const asked = await api.shipPlan('s-Cutlass');
  const again = await api.shipPlan('s-Cutlass', { saved: true });
  assert.deepEqual([asked.unasked, calls.length], [false, 1]);
  assert.deepEqual(again, asked);
});

/** Somebody who stands in Area 18 with the guide on. The colder Frost and a cheaper ship for rocks are behind the jump tunnel too. */
const taught = () => {
  const { s } = yard({ ship: 'Cutlass Black', money: 100000, parts: { Frost: [['Cooler', [metric('cooling', 200)]], 13000], Slush: [['Cooler', [metric('cooling', 50)]], 40000] }, more(add, data) {
    fleet(add, data);
    data.uexVehicleRent = data.uexVehicleRent.filter((o) => o.vehicle_name !== 'ROC');
    const cheap = { id_terminal: PYRO, date_modified: NOW / 1000 - DAY };
    for (const name of ['Frost', 'Slush']) data.uexItemPrices.push({ ...cheap, id_item: 100, id_category: 202, price_buy: 1000, item_name: name, item_uuid: `p-${name}` });
    data.uexVehicleRent.push({ ...cheap, id_vehicle: data.uexVehicles.find((v) => v.name === 'Mustang Gamma').id, price_rent: 500, vehicle_name: 'Mustang Gamma' });
  } });
  s.api.setSettings({ at: { place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW } });
  s.api.coachSet({ on: true, asked: true });
  return s.api;
};
test('while the guide is on, parts and ships come from the own star system, and the answer says so', async () => {
  const api = taught();
  const frost = (plan) => { const c = plan.changes.find((x) => x.name === 'Frost'); return [c.offer.cost, c.offer.system, plan.guided]; };
  assert.deepEqual([frost(await api.shipPlan('s-Cutlass')), frost(await api.shipPlan('s-Cutlass', { guided: false }))], [[26000, 'Stanton', 'Stanton'], [2000, 'Pyro', null]]);
  const ship = ({ ship: s, offer, guided }) => [s.name, offer.cost, guided];
  assert.deepEqual([ship(api.shipFor({ work: 'mining' })), ship(api.shipFor({ work: 'mining', guided: false }))], [['Prospector', 69575, 'Stanton'], ['Golem', 1500, null]]);
  assert.deepEqual([api.shipFor({ work: 'hauling' }).ship.name, api.shipFor({ work: 'hauling' }).guided], ['MISC Hull A', null], 'the same answer as without the guide');
  assert.equal(api.shipFor().guided, 'Stanton', 'without a work too');
});
test('the guide sends nobody to a shop whose pads are too small for the ship, here as on the page of the thing', () => {
  const { api, here } = market({ ship: 'barge', things: [gear('Lamp', 'tiny', { buy: 10 }), gear('Lamp', 'ash', { buy: 500 }), gear('Rope', 'tiny', { buy: 10 })] });
  api.setSettings({ at: { ...here, name: 'Area 18', by: 'you', seen: NOW } });
  api.coachSet({ on: true, asked: true });
  const shops = (name) => { const { id } = api.search(name)[0]; return [api.howToGet(id).offer.place, api.worth(id).buy.pick.place]; };
  assert.deepEqual([shops('lamp'), shops('rope')], [[AT.ash, AT.ash], [AT.tiny, AT.tiny]], 'only where nobody else has it');
});
test('the own star system of the guide is that of the player, also when the way goes on from a shop elsewhere', () => {
  const [tool, beam] = ['Pyro RYT Multi-Tool', 'TruHold Tractor Beam Attachment'];
  const cutter = { uexVehicles: [{ id: 60, name: 'Cutter', name_full: 'Drake Cutter', uuid: 'cutter', scu: 4, pad_type: 'S' }], wikiVehicles: [{ uuid: 'cutter', name: 'Cutter', slug: 'cutter', maker: 'Drake', cargo: 4, status: 'flight-ready' }], uexVehicleRent: [{ id_vehicle: 60, id_terminal: idOf.tdd, price_rent: 5000, date_modified: NOW / 1000 - 86400 }] };
  const { api, here } = market({ ship: null, money: 50000, things: [gear(tool, 'ash', { buy: 500 }), gear(beam, 'ash', { buy: 100 }), gear(beam, 'arc', { buy: 900 })], more: cutter });
  api.setSettings({ at: { ...here, name: 'Area 18', by: 'you', seen: NOW } });
  const places = () => api.coachWays().rows.find((w) => w.id === 'small-trading').need.things.map((t) => t.place);
  assert.deepEqual(places(), [AT.tdd, AT.ash, AT.ash]);
  api.coachSet({ on: true, asked: true });
  assert.deepEqual(places(), [AT.tdd, AT.ash, AT.arc], 'only the first one has to come from Pyro');
});
test('a list and a page ask the own star system too while the guide is on, or everywhere', async () => {
  const api = taught();
  const both = (ask) => [undefined, { guided: false }].map((o) => ask(o));
  assert.deepEqual(both((o) => { const { rentPick, deal, guided } = api.ship('s-Mustang Gamma', o); return [rentPick.cost, deal.how, guided]; }), [[29453, 'rent', 'Stanton'], [500, 'rent', null]]);
  assert.deepEqual(both((o) => api.ships({ q: 'gamma', ...o }).rows[0].rentPick.cost), [29453, 500]);
  const slush = (rows) => rows.find((r) => r.name === 'Slush').pick.cost;
  assert.deepEqual(both((o) => slush(api.partsList({ kind: 'Cooler', ...o }).rows)), [40000, 1000]);
  const { id } = api.search('slush')[0];
  assert.deepEqual(both((o) => { const { offer, guided } = api.howToGet(id, o); return [offer.cost, guided]; }), [[40000, 'Stanton'], [1000, null]], 'the page of one thing');
  assert.deepEqual(both((o) => { const { things: [x], guided } = api.partsCompare([id], o); return [x.pick.cost, guided]; }), [[40000, 'Stanton'], [1000, null]], 'side by side');
  const beside = await Promise.all(both((o) => api.shipCompare(['s-Mustang Gamma'], false, o)));
  assert.deepEqual(beside.map(({ ships: [x], guided }) => [x.rentPick.cost, guided]), [[29453, 'Stanton'], [500, null]]);
  const [slot] = groupOf(await api.shipPlan('s-Cutlass'), 'Coolers').slots;
  assert.deepEqual([slush(await api.upgrades('s-Cutlass', slot)), slush(await api.upgrades('s-Cutlass', slot, { guided: false }))], [80000, 2000]);
  api.coachSet({ on: false });
  assert.deepEqual([api.ship('s-Mustang Gamma').rentPick.cost, api.ship('s-Mustang Gamma').guided, api.ship('s-Mustang Gamma', { guided: true }).rentPick.cost], [500, null, 29453]);
});

// --- Which ship next ---

/** The ships a guide names, as far as these tests need them. */
const fleet = (add, data) => {
  for (const list of ['uexVehicleBuy', 'uexVehicleRent']) data[list] = data[list].filter((o) => o.vehicle_name !== 'Gladius');
  add('Cutlass Black', { scu: 46, buy: 2000000 });
  add('ROC', { rent: 2468, buy: 98000, ore: 1.2, uex: { is_ground_vehicle: 1, is_mining: 1 } });
  add('Golem', { rent: 1500, at: PYRO, ore: 32, uex: { is_mining: 1 } });
  add('Prospector', { rent: 69575, buy: 2100000, ore: 32, uex: { is_mining: 1 } });
  add('STV', { rent: 1890, uex: { is_ground_vehicle: 1 } });
  add('MISC Hull A', { scu: 64, rent: 32000 });
  add('Nomad', { scu: 24, rent: 100 });
  add('Arrow', { buy: 1984500 });
  add('Mustang Gamma', { rent: 29453, uex: { is_racing: 1 } });
};
const next = (o, f) => yard({ ship: 'Cutlass Black', more: fleet, money: 214500, ...o }).s.api.shipFor(f);

test('a ship for a kind of work: rent before buying, and buying before saving', () => {
  const say = ({ kind, ship, offer, short }) => [kind, ship?.name ?? null, offer?.cost ?? null, short];
  assert.deepEqual(say(next({}, { work: 'mining' })), ['rent', 'ROC', 2468, null], 'the Golem costs less, but stands in another star system');
  assert.deepEqual(say(next({ money: 1000 }, { work: 'mining' })), ['save', 'ROC', 2468, 1468]);
  assert.deepEqual(say(next({ money: 1000 }, { work: 'on foot' })), ['save', 'STV', 1890, 890]);
  assert.deepEqual(say(next({ money: 3000000 }, { work: 'ship combat' })), ['buy', 'Arrow', 1984500, null]);
  assert.deepEqual(say(next({}, { work: 'ship combat' })), ['save', 'Arrow', 1984500, 1770000]);
  assert.deepEqual(say(next({ money: null }, { work: 'mining' })), ['rent', 'ROC', 2468, null], 'nobody told how much money there is');
  assert.deepEqual(say(next({}, { work: 'mining', money: 100 })), ['save', 'ROC', 2468, 2368], 'or another sum is asked for');
  assert.deepEqual([['100', 2368], ['0', 2468], ['', null], ['much', null], [-5, null], [Infinity, null]].map(([sum]) => [sum, next({}, { work: 'mining', money: sum }).short]), [['100', 2368], ['0', 2468], ['', null], ['much', null], [-5, null], [Infinity, null]], 'as text too, and what is no sum counts as none said');
  assert.deepEqual(say(next({}, { work: 'racing' })), ['rent', 'Mustang Gamma', 29453, null]);
  assert.deepEqual(say(next({}, { work: 'rescue' })), [null, null, null, null], 'no ship is listed for it');
  for (const junk of [undefined, null, 7, 'mining', {}, { work: 'dancing' }, { work: null, money: 'much' }]) plain(next({}, junk));
});
test('my own ship is never offered, and what it does already only a better one does', () => {
  const haul = next({}, { work: 'hauling' });
  assert.deepEqual([haul.kind, haul.ship.name, haul.does], ['rent', 'MISC Hull A', true], 'the Nomad costs less and holds less than the own ship');
  const mine = next({ ship: 'MISC Hull A' }, { work: 'hauling' });
  assert.deepEqual([mine.kind, mine.ship.name, mine.offer, mine.does], ['have', 'MISC Hull A', null, true]);
  const rocks = next({ ship: 'Prospector' }, { work: 'mining' });
  assert.deepEqual([rocks.kind, rocks.ship.name], ['have', 'Prospector'], 'none holds more ore');
  assert.ok(next({}, { work: 'mining' }).other.every((x) => x.ship.name !== 'Cutlass Black'));
  assert.deepEqual(next({}, { work: 'mining' }).other.map((x) => [x.kind, x.ship.name]), [['rent', 'Prospector'], ['rent', 'Golem']]);
});
test('a vehicle comes with the word on who carries it', () => {
  assert.deepEqual(next({}, { work: 'mining' }).rides, { own: true, room: false, by: ['Nomad', 'Cutlass Black', 'MISC Freelancer MAX'] });
  assert.equal(next({ ship: 'Arrow' }, { work: 'mining' }).rides.own, false);
  assert.equal(next({}, { work: 'on foot' }).rides, null, 'nobody has written down who carries an STV');
  assert.equal(next({}, { work: 'hauling' }).rides, null);
});
test('any work: the cheapest way into something the own ship does not do, and first what the player likes', () => {
  const any = next({}, {});
  assert.deepEqual([any.work, any.kind, any.ship.name], ['mining', 'rent', 'ROC']);
  assert.deepEqual(any.tiles.map((t) => [t.work, t.kind, t.ship.name, t.liked]), [['mining', 'rent', 'ROC', false], ['hauling', 'rent', 'MISC Hull A', false], ['ship combat', 'save', 'Arrow', false], ['racing', 'rent', 'Mustang Gamma', false]]);
  const { s } = yard({ ship: 'Cutlass Black', more: fleet, money: 214500 });
  s.api.coachSet({ likes: ['hauling'] });
  const liked = s.api.shipFor();
  assert.deepEqual([liked.work, liked.tiles[0].work, liked.tiles[0].liked], ['hauling', 'hauling', true]);
  const poor = next({ money: 50 }, {});
  assert.deepEqual([poor.kind, poor.first.ship.name, poor.first.offer.cost, poor.first.short], ['save', 'Nomad', 100, 50], 'the cheapest of all, for a first rental');
});

// --- The list of ships ---

test('what a dealer asks, what is missing for it, and whom the money is enough for', () => {
  const { s } = yard({ ship: 'Cutlass Black', more: fleet, money: 30000 });
  const list = (o) => { const { rows, ...more } = s.api.ships(o); return { rows: rows.map((r) => r.name), ...more }; };
  const rent = list({ pay: 'rent', sort: 'cheap', within: true });
  assert.deepEqual([rent.rows, rent.counts.rent, rent.counts.buy.within, rent.best], [['Nomad', 'Golem', 'STV', 'ROC', 'Mustang Gamma'], { all: 8, within: 5 }, 0, 's-Nomad'], 'the Golem has its dealer behind the jump tunnel and is there all the same');
  const row = (name) => s.api.ships({}).rows.find((r) => r.name === name);
  assert.deepEqual([row('Arrow').short, row('Arrow').rentPick, row('Prospector').rentShort, row('STV').short], [1954500, null, 39575, null]);
  assert.equal(yard({ ship: null, money: null }).s.api.ships({}).rows.find((r) => r.name === 'Cutlass').short, null, 'nobody told how much money there is');
  assert.deepEqual(list({ pay: 'rent', sort: 'near' }).rows[0], 'Nomad');
  assert.deepEqual(list({ sort: 'crew' }).rows.length, list({}).rows.length);
  assert.deepEqual(s.api.ships({}).roles.slice(0, 6).map((r) => r.label), ['Mining', 'Salvage', 'Rescue', 'Hauling', 'Fighting', 'Racing'], 'the words of the jobs');
  assert.equal(list({ role: 'racing' }).rows.join(), 'Mustang Gamma');
  for (const junk of [{ sort: 'constructor' }, { pay: 'x', box: 'big', within: 7 }, { box: -1 }, { box: {} }]) plain(s.api.ships(junk));
});
test('a box size leaves only ships that take it, and says how many nobody knows about', () => {
  const { s } = yard({ more: (add) => { add('Big', { scu: 100, rent: 9, uex: { container_sizes: '1,2,4,8,16,24,32' } }); add('Unknown', { scu: 50, uex: { container_sizes: '' } }); add('Rented', { scu: 50, rent: 5, uex: { container_sizes: null } }); add('Flat', { uex: { container_sizes: null } }); } });
  const { rows, unknown } = s.api.ships({ box: 32 });
  assert.deepEqual([rows.map((r) => r.name), unknown], [['Big'], 2], 'one without a hold carries none at all');
  assert.equal(s.api.ships({ box: '32', pay: 'rent' }).unknown, 1);
  assert.deepEqual(s.api.ships({ box: 2 }).rows.map((r) => r.name), ['Big', 'Cutlass'], '32 is not 2');
});
test('an edition with its own dealer stays findable', () => {
  const { s } = yard({ more: (add) => { add('Cutlass Renegade', { buy: 1759590, at: HURSTON }); add('Cutlass Pirate'); add('Titan Valiant'); } });
  const { rows } = s.api.ships({});
  const by = Object.fromEntries(rows.map((r) => [r.name, r]));
  assert.deepEqual([by['Cutlass Renegade'].foldInto, by['Cutlass Pirate'].foldInto, by.Cutlass.editions, by.Cutlass.foldInto], ['s-Cutlass', 's-Cutlass', 2, null]);
  assert.deepEqual([by['Cutlass Pirate'].edition, by['Titan Valiant'].edition, by['Titan Valiant'].foldInto], ['Pirate', null, null], 'without a plain ship it is a ship like any other');
  assert.equal(by['Cutlass Renegade'].buyPick.price, 1759590);
  const sold = s.api.ships({ pay: 'buy', sort: 'cheap' }).rows.filter((r) => r.name.startsWith('Cutlass'));
  assert.deepEqual(sold.map((r) => [r.name, r.foldInto]), [['Cutlass', null], ['Cutlass Renegade', null]], 'among the prices it stands for itself');
  assert.deepEqual(s.api.ships({ q: 'renegade' }).rows.map((r) => [r.name, r.foldInto]), [['Cutlass Renegade', null]], 'and so it does when somebody looks for it');
});
test('rent it or buy it', () => {
  const deal = (money) => yard({ money, more: (add) => add('Mule', { rent: 5000, buy: 60000 }) }).s.api.ship('s-Mule').deal;
  assert.deepEqual([deal(1000).how, deal(10000).how, deal(61000).how, deal(600001).how, deal(null).how, deal(10000).days], ['save', 'rent', 'rent', 'buy', 'rent', 12]);
  assert.deepEqual(yard({ more: (add) => add('Gift') }).s.api.ship('s-Gift').deal, { how: null, days: null });
});
test('a middle value needs five', () => {
  const some = (n) => (add) => { for (let i = 1; i <= n; i++) add(`Boat ${i}`, { scu: i * 10, buy: 1000 * i, uex: { pad_type: 'S' }, shield: i * 100, health: i, scm: i, quantumRange: i, claim: { minutes: i } }); add('Not sold', { uex: { pad_type: 'S' }, shield: 1 }); };
  assert.deepEqual(yard({ more: some(6) }).s.api.shipMiddle().S, { ships: 6, shield: 300, hull: 3, scm: 3, claim: 3, range: 3, cargo: 30 }, 'of six the third');
  assert.deepEqual(yard({ more: some(4) }).s.api.shipMiddle().S, { ships: 4, shield: null, hull: null, scm: null, claim: null, range: null, cargo: null });
});

// --- The parts, without a ship ---

test('all parts of one kind: the strongest first, of equals the cheaper one', () => {
  const { s } = yard();
  const list = s.api.partsList({ kind: 'Shield' });
  assert.deepEqual(list.rows.map((r) => r.name), ['Rare', 'Chimalli', 'Lorica', 'Shroud', 'Obscura', 'Stop', 'Weak']);
  assert.deepEqual([list.total, list.measured, list.sold, list.sizes, list.best], [7, 7, 6, [2], 'p-Chimalli'], 'nobody sells the strongest');
  const [rare, first] = list.rows;
  assert.deepEqual([rare.sold, rare.pick, first.sold, first.pick.cost, first.pick.short], [false, null, true, 3000, 'Area 18']);
  assert.deepEqual(first.metrics.map((m) => [m.key, m.value]), [['hp', 150], ['delay', 8]]);
  assert.equal(rare.get.how, 'nobody', 'and how else to come by it');
  assert.equal(first.get, null);
  plain(list);
});
test('orders, filters and what fits the own ship', async () => {
  const { s } = yard({ more: (add, data) => data.wikiComponents.push({ uuid: 'p-Big', name: 'Big', type: 'Shield', subType: 'UNDEFINED', size: 3, grade: 'A', requiredTags: [], metrics: [metric('hp', 5000)] }) });
  const names = (o) => s.api.partsList({ kind: 'Shield', ...o }).rows.map((r) => r.name);
  assert.deepEqual(names({ sort: 'cheap', sold: true }), ['Weak', 'Shroud', 'Stop', 'Chimalli', 'Obscura', 'Lorica']);
  assert.deepEqual(names({ sort: 'delay' }).slice(-1), ['Big'], 'by any number of the kind. Who has none stands last');
  assert.deepEqual(names({ sort: 'delay' }).slice(-2, -1), ['Shroud']);
  assert.deepEqual([names({ size: 3 }), names({ size: '3' }), names({ q: 'chim' }), names({ q: 'nothing like it' })], [['Big'], ['Big'], ['Chimalli'], []]);
  assert.deepEqual(s.api.partsList({ kind: 'Shield' }).sizes, [2, 3]);
  assert.equal(s.api.partsList({ kind: 'Shield' }).rows[0].fits, null, 'nobody has looked at the slots of the ship yet');
  assert.deepEqual([s.api.partsList({ kind: 'Shield', fits: true }).rows.length, s.api.partsList({ kind: 'Shield' }).slots], [8, false], 'so nobody can cut the list to them');
  await s.api.shipPlan('s-Cutlass');
  const { rows } = s.api.partsList({ kind: 'Shield' });
  assert.deepEqual([rows[0].name, rows[0].fits, rows[1].fits, rows.find((r) => r.name === 'Stop').yours, rows[1].yours], ['Big', false, true, true, false]);
  assert.ok(!names({ fits: true }).includes('Big'));
  assert.deepEqual(Object.fromEntries(s.api.partsList().kinds.map((k) => [k.kind, k.fits])), { 'Ship gun': true, Shield: true, Cooler: true, 'Mining module': true });
  assert.deepEqual(names({ sort: 'near' }).length, 8);
});
test('parts nobody has measured go by their price, and a kind that does not exist is empty', () => {
  const { s } = yard({ more: (add, data) => {
    data.uexCategories.push({ id: 210, name: 'Turrets' });
    for (const [name, price, at] of [['T1', 900, AREA18], ['T2', 300, AREA18], ['T3', 200, PYRO], ['T4', 0, AREA18]]) {
      data.wikiComponents.push({ uuid: `p-${name}`, name, type: 'Turret', subType: 'UNDEFINED', size: 2, grade: null, requiredTags: [], metrics: [] });
      if (price) data.uexItemPrices.push({ id_item: 100, id_category: 210, id_terminal: at, price_buy: price, date_modified: NOW / 1000 - DAY, item_name: name, item_uuid: `p-${name}` });
    }
  } });
  const { rows, measured, total, sold, best } = s.api.partsList({ kind: 'Turret' });
  assert.deepEqual([rows.map((r) => r.name), measured, total, sold, best], [['T3', 'T2', 'T1', 'T4'], 0, 4, 3, null]);
  const none = s.api.partsList({ kind: 'Nonsense' });
  assert.deepEqual([none.rows, none.total, none.sizes], [[], 0, []]);
  for (const junk of [undefined, null, 7, 'Shield', {}, { kind: 5 }, { kind: 'Shield', size: {}, sort: 'constructor', q: 9 }]) plain(s.api.partsList(junk));
  assert.deepEqual(s.api.partsList().kinds.filter((k) => ['Shield', 'Ship gun', 'Turret'].includes(k.kind)).map((k) => [k.kind, k.label, k.count]), [['Ship gun', 'Guns', 4], ['Shield', 'Shields', 7], ['Turret', 'Turrets', 4]]);
});
test('up to three parts side by side, with the best one of each number', async () => {
  const { s } = yard();
  await s.api.shipPlan('s-Cutlass');
  const { things, best } = s.api.partsCompare(['p-Stop', 'p-Chimalli', 'p-ColdSnap', 'p-Shroud', 'p-Weak']);
  assert.deepEqual(things.map((x) => [x.name, x.price, x.yours]), [['Stop', 500, true], ['Chimalli', 3000, false], ['Shroud', 100, false]], 'of one kind, and three at most');
  assert.deepEqual(best, { hp: [1], delay: [0, 1], price: [2] });
  assert.deepEqual(things[1].metrics.map((m) => m.value), [150, 8]);
  assert.deepEqual([s.api.partsCompare(['p-Rare', 'nobody']).things.map((x) => x.price), s.api.partsCompare([]), s.api.partsCompare()], [[null], { things: [], best: {}, guided: null }, { things: [], best: {}, guided: null }]);
  for (const junk of [null, 7, 'p-Stop', {}, [{}, null]]) plain(s.api.partsCompare(junk));
});
test('a typical one of its kind has as many below it as above', () => {
  const { s } = yard();
  const middle = s.api.middleOf('Shield', 2);
  assert.deepEqual([middle.count, middle.numbers.map((m) => [m.key, m.value])], [7, [['hp', 140], ['delay', 8]]]);
  assert.equal(s.api.middleOf('Cooler', 2), null, 'two of them are too few');
  assert.equal(s.api.middleOf('Shield', 3), null);
  for (const junk of [[], [null], [7, 7], ['Shield', {}], ['constructor']]) plain(s.api.middleOf(...junk));
});
test('a missile fits a rack made for its size, and of a flight blade nobody can say it', async () => {
  const { s } = yard({ more: (_, data) => {
    data.uexCategories.push({ id: 211, name: 'Missiles' }, { id: 212, name: 'Flight Blade' });
    data.wikiComponents.push({ uuid: 'p-Rack', name: 'Rack', type: 'MissileLauncher', subType: 'UNDEFINED', size: 2, requiredTags: [], metrics: [metric('count', 4), metric('msize', 2)] });
    for (const size of [1, 2]) data.wikiComponents.push({ uuid: `p-M${size}`, name: `M${size}`, type: 'Missile', subType: 'UNDEFINED', size, requiredTags: [], metrics: [metric('damage', 1000 * size)] });
    data.uexItemPrices.push({ id_item: 100, id_category: 212, id_terminal: AREA18, price_buy: 10, date_modified: NOW / 1000 - DAY, item_name: 'Cutlass Flight Blade', item_uuid: null });
  }, net: { wikiDetail: async () => ({ ports: [port('hardpoint_missile_left', 'MissileLauncher', 'Rack')] }) } });
  await s.api.shipPlan('s-Cutlass');
  const fits = (kind) => s.api.partsList({ kind }).rows.map((r) => [r.name, r.fits]);
  assert.deepEqual([fits('Missile'), fits('Flight blade')], [[['M2', true], ['M1', false]], [['Cutlass Flight Blade', null]]]);
  assert.deepEqual(s.api.partsList().kinds.filter((k) => ['Missile', 'Flight blade', 'Shield'].includes(k.kind)).map((k) => k.fits), [false, true, null]);
});
test('knives, grenades and what goes on a gun have lists of their own', () => {
  const { s } = yard({ more: (_, data) => {
    data.uexCategories.push({ id: 213, name: 'Attachments' });
    const add = (name, category) => data.uexItemPrices.push({ id_item: 100, id_category: category, id_terminal: AREA18, price_buy: 10, date_modified: NOW / 1000 - DAY, item_name: name, item_uuid: null });
    for (const name of ['Gamma (3x Telescopic)', 'Sion Compensator3', 'FieldLite Flashlight', 'P4-AR Magazine (40 cap)', 'TruHold Tractor Beam Attachment', 'ParaMed Refill', 'Cambio SRT Canister']) add(name, 213);
    for (const name of ['FSK-8 Combat Knife', 'Shiv', 'MK-4 Frag Grenade', 'Pink QuikFlare']) add(name, 18);
  } });
  const of = (kind) => s.api.partsList({ kind }).rows.map((r) => [r.group, r.name]);
  assert.deepEqual(of(['Magazine', 'Sight', 'Barrel', 'Light']).map(([k]) => k).sort(), ['Barrel', 'Light', 'Magazine', 'Sight'], 'the heads and refills of tools are not among them');
  assert.deepEqual(of(['Knife', 'Grenade', 'Flare']).sort(), [['Flare', 'Pink QuikFlare'], ['Grenade', 'MK-4 Frag Grenade'], ['Knife', 'FSK-8 Combat Knife'], ['Knife', 'Shiv']]);
  assert.deepEqual(s.api.partsList({ kind: 'Knife' }).kinds.map((k) => [k.label, k.count]), [['Knives', 2], ['Grenades', 1], ['Flares and light sticks', 1]], 'and lead to each other');
});

// --- How to get a thing ---

test('how to come by a thing: the first way that is true, with what belongs to it', () => {
  const { s } = yard({ more: (_, data) => {
    data.cstoneIndex.push(...['Crate', 'Firm', 'Reward', 'Wolf', 'Shelf', 'Nowhere', 'Irradiated Valakkar Fang (Apex)', 'Irradiated Valakkar Fang (Adult)', 'Tundra Kopion Horn'].map((name) => ({ id: `c-${name}`, name, Sold: name === 'Shelf' ? 1 : 0 })));
    const reward = 'Reward from jobs';
    data.gameLoot = { 'c-Crate': [{ where: 'Hathor sites', how: 'Loot crates', chance: 50 }, { where: 'Derelicts', how: 'Loot crates', chance: 3 }], 'c-Firm': [{ where: 'Hockrow Agency', how: reward, chance: null }], 'c-Reward': [{ where: 'Recco Battaglia, "Out of Salvage"', how: reward, chance: null }] };
    data.wikiJobs.w1.gives.push({ name: 'Wolf', uuid: null, count: 1 });
    data.uexItemPrices.push({ id_item: 7, id_category: 18, id_terminal: PYRO, price_buy: 70, date_modified: NOW / 1000 - 90 * DAY, item_name: 'Antique', item_uuid: null });
  } });
  const get = (name) => { const { id, ...x } = s.api.howToGet(s.api.search(name)[0].id); return Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null)); };
  assert.deepEqual([get('Chimalli').how, get('Chimalli').offer.cost], ['buy', 3000]);
  assert.deepEqual([get('Antique').how, get('Antique').offer.cost, get('Antique').offer.old], ['old', 70, true]);
  assert.deepEqual(get('Shelf'), { how: 'listed' });
  assert.deepEqual(get('Wolf'), { how: 'trade', trade: { uuid: 'w1', title: 'Arrive to System', gives: 2, sets: null } });
  assert.deepEqual(get('Crate'), { how: 'find', find: { where: 'Hathor sites', how: 'Loot crates', chance: 50 } });
  assert.deepEqual(get('Firm'), { how: 'job', job: { from: 'Hockrow Agency', title: null, uuid: null } });
  assert.deepEqual(get('Reward'), { how: 'job', job: { from: 'Recco Battaglia', title: 'Out of Salvage', uuid: 'm1' } });
  assert.deepEqual(get('Nowhere'), { how: 'nobody' });
  assert.deepEqual(get('Irradiated Valakkar Fang (Apex)'), { how: 'nobody', goal: { id: 'worm', title: 'Kill the worm (Apex Valakkar)' } }, 'no shop, no job and no crate, but a goal gives it');
  assert.deepEqual(get('Irradiated Valakkar Fang (Adult)'), { how: 'nobody' });
  assert.deepEqual(get('Tundra Kopion Horn'), { how: 'hunt', source: { words: 'Tundra Kopions on microTech drop it', go: null } }, 'only our own guides say it');
  for (const junk of ['nothing', null, undefined, 7, {}]) assert.equal(s.api.howToGet(junk), null);
});
test('the shop to get cargo at is the one that is cheapest for a whole box, as the page of the cargo has it', () => {
  const { api } = yard({ more: (_, data) => {
    data.uexCommodities.push({ id: 11, name: 'Tungsten', code: 'TUNG', kind: 'Metal', is_illegal: 0, uuid: null });
    for (const [id_terminal, price_buy, container_sizes] of [[12, 500, '32'], [HURSTON, 900, '1,2']]) data.uexCommodityPrices.push({ id_commodity: 11, commodity_name: 'Tungsten', id_terminal, price_buy, price_sell: 0, scu_buy: 100, status_buy: 5, container_sizes, date_modified: NOW / 1000 - DAY });
  } }).s;
  const { offer } = api.howToGet('commodity|tungsten');
  const { pick } = api.worth('commodity|tungsten').buy;
  assert.deepEqual([offer.place, offer.price, offer.cost], [pick.place, pick.price, pick.cost], 'one SCU at 500 is 16,000 where boxes begin at 32 SCU');
  assert.equal(offer.price, 900);
});
