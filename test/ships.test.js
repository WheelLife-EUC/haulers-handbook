const test = require('node:test');
const assert = require('node:assert/strict');
const { getSlots, getUpgrades, sideOf, groupSlots, gainOf, planOf, sumsOf, editionOf, middle } = require('../src/data/ships');
const { pick } = require('../src/data/worth');
const { buildCatalog } = require('../src/data/catalog');
const { raw, NOW, O3, O6 } = require('./fixture.cjs');

const port = (name, type, size, eq, extra = {}) => ({
  name, type, editable: true, sizes: { min: size, max: size }, compatible_types: [{ type, sub_types: [] }],
  equipped_item: eq && { uuid: eq, name: eq }, ports: null, ...extra,
});
const gun = () => port('hardpoint_class_2', 'WeaponGun', 3, 'Panther');
const gladius = {
  port_tags: ['AEGS_Gladius_Base'],
  ports: [
    port('hardpoint_seat', 'SeatAccess', 1, 'x', { editable: false }),
    ...['left_wing', 'right_wing', 'nose'].map((n) => port(`hardpoint_gun_${n}`, 'Turret', 3, 'VariPuck', { ports: [gun()] })),
    port('hardpoint_shield_generator_left', 'Shield', 1, 'AllStop'), port('hardpoint_shield_generator_right', 'Shield', 1, 'AllStop'),
    port('Hardpoint_cooler_left', 'Cooler', 1, 'Bracer'), port('Hardpoint_cooler_right', 'Cooler', 1, 'Bracer'),
    port('hardpoint_power_plant', 'PowerPlant', 1, 'Regulus'), port('hardpoint_quantum_drive', 'QuantumDrive', 1, 'Beacon'),
  ],
};

test('Gladius slots, including guns inside gimbals', () => {
  const slots = getSlots(gladius);
  const count = (t) => slots.filter((s) => s.type === t).length;
  assert.deepEqual([count('WeaponGun'), count('Shield'), count('Cooler'), count('PowerPlant'), count('QuantumDrive')], [3, 2, 2, 1, 1]);
  assert.ok(slots.filter((s) => s.type === 'WeaponGun').every((s) => s.max === 3));
  assert.equal(new Set(slots.map((s) => s.id)).size, slots.length);
});
test('no ports gives no slots', () => assert.deepEqual(getSlots({}), []));
test('the mount around a slot is kept, for only its name tells left from right', () => {
  const slots = getSlots(gladius);
  assert.deepEqual(slots.filter((s) => s.type === 'WeaponGun').map((s) => [s.name, s.outer, sideOf(s)]), [
    ['hardpoint_class_2', 'hardpoint_gun_left_wing', 'left'], ['hardpoint_class_2', 'hardpoint_gun_right_wing', 'right'], ['hardpoint_class_2', 'hardpoint_gun_nose', null],
  ]);
  assert.ok(slots.filter((s) => s.type !== 'WeaponGun').every((s) => s.outer === null), 'nothing is around a slot of the hull itself');
  assert.deepEqual(['hardpoint_cooler_l', 'Left_Pylon_03', 'hardpoint_Right_Pylon_03', 'hardpoint_shield_generator_r', 'hardpoint_lower', 'hardpoint_radar'].map((name) => sideOf({ name })), ['left', 'left', 'right', 'right', null, null]);
  assert.equal(sideOf({ name: 'hardpoint_class_2' }), null, 'a ship that was saved before has no outer name');
});
test('a gun in a turret belongs to the crew', () => {
  const cab = { ports: [port('hardpoint_turret', 'TurretBase', 5, 'Turret', { sub_type: 'MannedTurret', ports: [port('left_gun', 'Turret', 3, 'VariPuck', { sub_type: 'GunTurret', ports: [gun()] })] }), port('nose', 'Turret', 3, 'VariPuck', { sub_type: 'GunTurret', ports: [gun()] })] };
  assert.deepEqual(getSlots(cab).map((s) => [s.outer, s.crew]), [['left_gun', true], ['nose', false]]);
});

const slot = { id: 's', type: 'WeaponGun', min: 1, max: 2, subTypes: ['Gun'], stockUuid: O3, stockName: 'Omnisky III Cannon', tags: ['AEGS_Gladius_Base'] };
const cat = (extra = []) => { const r = raw(); r.wikiComponents.push(...extra); return buildCatalog(r, NOW); };

test('upgrades fit the size, flag the stock part and compare to it', () => {
  const ups = getUpgrades(slot, cat());
  assert.deepEqual(ups.map((u) => u.entry.id), [O6, O3]);
  assert.equal(ups[1].isStock, true);
  assert.deepEqual({ value: ups[0].metrics[0].value, stock: ups[0].metrics[0].stock, verdict: ups[0].metrics[0].verdict }, { value: 300, stock: 243, verdict: 'better' });
  assert.deepEqual(getUpgrades({ ...slot, max: 1 }, cat()).map((u) => u.entry.id), [O3]);
});
test('parts locked to another ship are left out', () => {
  const part = (uuid, tags) => ({ uuid, name: `Gun ${uuid}`, type: 'WeaponGun', subType: 'Gun', size: 2, requiredTags: tags, metrics: [] });
  const ids = getUpgrades(slot, cat([part('vang', ['AEGS_Vanguard_Base']), part('own', ['AEGS_Gladius_Base'])])).map((u) => u.entry.id);
  assert.ok(ids.includes('own'));
  assert.ok(!ids.includes('vang'));
});

test('mining lasers and their empty module slots can be swapped', () => {
  const ship = {
    port_tags: ['MISC_Prospector_Base'],
    ports: [port('arm', 'ToolArm', 1, 'Mining Arm', { editable: false, ports: [
      port('gimbal', 'UtilityTurret', 1, 'mount', { ports: [
        port('laser', 'WeaponMining', 1, 'Arbor MH1 Mining Laser', { required_tags: ['miningMount'], ports: [
          { name: 'BONE_ItemPort_Consumable_1', type: null, editable: true, sizes: { min: 1, max: 1 }, compatible_types: [{ type: 'MiningModifier', sub_types: ['Gun'] }], required_tags: ['miningConsumable'], equipped_item: null },
        ] }),
      ] }),
    ] })],
  };
  const slots = getSlots(ship);
  assert.deepEqual(slots.map((x) => [x.label, x.stockName]), [['Mining lasers', 'Arbor MH1 Mining Laser'], ['Mining modules', null]]);
  const part = (uuid, type, tags) => ({ uuid, name: `Part ${uuid}`, type, subType: 'Gun', size: 1, requiredTags: tags, metrics: [] });
  const c = cat([part('helix', 'WeaponMining', ['miningMount']), part('pitman', 'WeaponMining', ['DRAK_Golem', 'miningMount']), part('focus', 'MiningModifier', ['miningConsumable'])]);
  assert.deepEqual(getUpgrades(slots[0], c).map((u) => u.entry.id), ['helix']);
  assert.deepEqual(getUpgrades(slots[1], c).map((u) => u.entry.id), ['focus']);
});
test('scraper modules are shown even though the wiki calls the slot fixed, and say so', () => {
  const ship = { ports: [port('arm', 'ToolArm', 1, 'arm', { editable: false, ports: [port('head', 'SalvageHead', 2, 'Baler', { ports: [port('sub', 'SalvageModifier', 1, 'Cinch Scraper Module', { editable: false })] })] })] };
  const slots = getSlots(ship);
  assert.deepEqual(slots.map((x) => [x.label, !!x.note]), [['Salvage heads', false], ['Scraper modules', true]]);
  assert.match(slots[1].note, /fixed/);
});
test('of equally strong parts the cheaper one goes first, and what no shop sells last', () => {
  const part = (uuid, hp, regen) => ({ uuid, name: `Gun ${uuid}`, type: 'WeaponGun', subType: 'Gun', size: 2, requiredTags: [], metrics: [{ key: 'hp', label: 'HP', value: hp, better: 'high' }, { key: 'regen', label: 'Regen', value: regen, better: 'high' }] });
  const r = raw();
  r.wikiComponents = [part('dear', 9600, 3000), part('cheap', 9600, 2470), part('nowhere', 9600, 9000), part('ago', 9600, 9000), part('weak', 7181, 9999)];
  r.uexItemPrices.push(...[['dear', 120000, 1], ['cheap', 30000, 5], ['ago', 100, 200], ['weak', 5, 1]].map(([id, price, days]) => ({ id_item: 9, id_category: 32, id_terminal: 107, price_buy: price, date_modified: NOW / 1000 - days * 86400, item_name: `Gun ${id}`, item_uuid: id })));
  assert.deepEqual(getUpgrades({ ...slot, stockUuid: null, stockName: null }, buildCatalog(r, NOW)).map((u) => u.entry.id), ['cheap', 'dear', 'ago', 'nowhere', 'weak']);
});
test('a part that somebody fitted takes the place of the one from the shipyard', () => {
  const [six, three] = getUpgrades(slot, cat(), O6);
  assert.deepEqual([six.entry.id, six.isStock, three.isStock, three.fromYard], [O6, true, false, true]);
  assert.deepEqual([three.metrics[0].stock, three.metrics[0].verdict], [300, 'worse']);
  assert.equal(getUpgrades(slot, cat(), 'gone')[1].isStock, true, 'a part the lists do not have any more changes nothing');
});
test('where the first number and the price are the same the next number decides', () => {
  const part = (uuid, dps, range) => ({ uuid, name: `Gun ${uuid}`, type: 'WeaponGun', subType: 'Gun', size: 2, requiredTags: [], metrics: [{ key: 'dps', label: 'DPS', value: dps, better: 'high' }, { key: 'heat', label: 'Heat', value: range, better: 'low' }] });
  const r = raw();
  r.wikiComponents = [part('a', 300, 9), part('b', 300, 5), part('c', 300, 5), part('d', 310, 20)];
  r.uexItemPrices.push(...[['b', 900], ['c', 200]].map(([id, price]) => ({ id_item: 9, id_category: 32, id_terminal: 107, price_buy: price, date_modified: NOW / 1000, item_name: `Gun ${id}`, item_uuid: id })));
  assert.deepEqual(getUpgrades({ ...slot, stockUuid: null, stockName: null }, buildCatalog(r, NOW)).map((u) => u.entry.id), ['d', 'c', 'b', 'a']);
});

// --- What to change on a ship ---

const stat = (key, value, stock, better = 'high') => ({ key, label: key, unit: '', value, stock, better, verdict: stock == null || value === stock ? 'same' : (value > stock) === (better === 'high') ? 'better' : 'worse' });
const up = (id, metrics, price, extra = {}) => ({ entry: { id, name: id, buy: price ? [{ price, shop: 'S', place: 'P', system: 'Stanton', updatedAt: NOW, ...extra }] : [] }, isStock: false, metrics });
const yours = (id, metrics) => ({ ...up(id, metrics, 5), isStock: true });
const buy = (offers, o) => pick(offers, { now: NOW, ...o });
const group = (label, count, ups, extra = {}) => ({ label, type: label, min: 1, max: 2, side: null, slots: Array.from({ length: count }, (_, i) => `${label}${i}`), count, part: { id: 'own', name: 'own', stats: [] }, empty: false, fitted: false, ups, ...extra });

test('slots of one kind and size with the same part in them are one group', () => {
  const of = (slots, fitted) => groupSlots(slots, fitted).map((g) => [g.label, g.count, g.side, g.partId, g.fitted]);
  const slots = getSlots(gladius);
  assert.deepEqual(of(slots), [['Guns', 3, null, 'Panther', false], ['Shields', 2, null, 'AllStop', false], ['Power plants', 1, null, 'Regulus', false], ['Coolers', 2, null, 'Bracer', false], ['Quantum drive', 1, null, 'Beacon', false]]);
  const left = slots.find((s) => s.name === 'Hardpoint_cooler_left').id;
  assert.deepEqual(of(slots, { [left]: 'Glacier' }).filter(([label]) => label === 'Coolers'), [['Coolers', 1, 'left', 'Glacier', true], ['Coolers', 1, 'right', 'Bracer', false]]);
  assert.equal(groupSlots(slots).reduce((n, g) => n + g.count, 0), slots.length, 'no slot is left out');
});
test('a gain is a share of what is there, and with a low number better the other way round', () => {
  assert.deepEqual([gainOf(stat('hp', 150, 100)), gainOf(stat('wait', 5, 10, 'low')), gainOf(stat('hp', 100, null)), gainOf(stat('hp', 5, 0)), gainOf(undefined)], [0.5, 0.5, null, null, null]);
});
test('the change that gains the most for its price comes first, and it is better in one thing and worse in none', () => {
  const shield = group('Shields', 1, [up('double', [stat('hp', 200, 100), stat('wait', 9, 8, 'low')], 100), up('fifth', [stat('hp', 120, 100), stat('wait', 8, 8, 'low')], 1000), up('half', [stat('hp', 150, 100), stat('wait', 8, 8, 'low')], 2000), yours('own', [stat('hp', 100, 100)])]);
  const cooler = group('Coolers', 2, [up('cold', [stat('cooling', 150, 100)], 5000), up('gone', [stat('cooling', 900, 100)], null), up('empty', [stat('cooling', 800, 100)], 9, { stock: 0 }), up('ago', [stat('cooling', 700, 100)], 9, { old: true })]);
  const plan = planOf([cooler, shield], { pick: buy, money: 100000 });
  assert.deepEqual(plan.changes.map((c) => [c.name, c.count, c.gain, c.offer.cost]), [['half', 1, 0.5, 2000], ['cold', 2, 0.5, 10000]], 'half for 2,000 gains more a coin than a fifth for 1,000');
  assert.deepEqual(plan.changes[0].metric, { key: 'hp', label: 'hp', value: 150, stock: 100, unit: '' });
  assert.deepEqual([plan.groups[0].best, plan.groups[1].best], [plan.changes[1], plan.changes[0]], 'the groups keep the order of the ship');
  assert.deepEqual(plan.groups.map(({ fit, better, soldNotBetter, notSold, own }) => [fit, better, soldNotBetter, notSold, own]), [[4, 1, 0, 3, 0], [4, 2, 1, 0, 1]], 'and the four counts are all that fit');
  assert.deepEqual([plan.trade.name, plan.trade.gain, plan.next], ['double', 1, null], 'more, but it takes something for it');
});
test('a part that is the same in its first number and better in another one stands beside the changes, not among them', () => {
  const ir = stat('ir', 100, 100);
  const radar = group('Radar', 1, [
    up('dear', [ir, stat('assist', 1300, 1200)], 44000), up('farther', [ir, stat('assist', 1300, 1200)], 24000), up('nowhere', [ir, stat('assist', 1400, 1200)], null),
    up('catch', [ir, stat('assist', 1500, 1200), stat('em', 90, 100)], 10), up('same', [ir, stat('assist', 1200, 1200)], 5), yours('own', [ir]),
  ]);
  const shield = group('Shields', 1, [up('half', [stat('hp', 150, 100), stat('wait', 8, 8, 'low')], 2000), up('sooner', [stat('hp', 100, 100), stat('wait', 7, 8, 'low')], 60)]);
  const plan = planOf([radar, shield], { pick: buy, money: 30000 });
  assert.deepEqual([plan.changes.map((c) => c.name), plan.trade, plan.next], [['half'], null, null]);
  assert.deepEqual(plan.also.map((c) => [c.name, c.metric, Math.round(c.gain * 1000), c.offer.cost]), [['farther', { key: 'assist', label: 'assist', value: 1300, stock: 1200, unit: '' }, 83, 24000]], 'for the shield there is a stronger one, that comes first');
  assert.deepEqual([plan.groups[0].best, plan.groups[0].better, plan.groups[0].soldNotBetter], [null, 0, 4], 'the counts go by the first number');
  assert.deepEqual([planOf([radar], { pick: buy, money: 100 }).also, planOf([radar], { pick: buy, takes: () => true }).also], [[], []], 'nothing the money does not pay, and nothing that takes something away');
});
test('what costs more than the money is what to save up for', () => {
  const cooler = group('Coolers', 2, [up('cold', [stat('cooling', 150, 100)], 5000)]);
  const plan = planOf([cooler], { pick: buy, money: 9999 });
  assert.deepEqual([plan.changes, plan.groups[0].best, plan.next.name, plan.next.short], [[], null, 'cold', 1]);
  assert.deepEqual(planOf([cooler], { pick: buy, money: null }).changes.map((c) => c.name), ['cold'], 'without a word about money there is no limit');
});
test('an empty slot comes first, if there is a part that takes nothing for what it gives', () => {
  const full = group('Shields', 1, [up('half', [stat('hp', 150, 100)], 2)]);
  const hole = (takes) => planOf([full, group('Mining modules', 1, [up('dear', [stat('window', 30, null)], 900), up('cheap', [stat('window', 20, null)], 500)], { part: null, empty: true })], { pick: buy, takes: (part, g) => g.empty && takes(part) });
  assert.deepEqual(hole(() => false).changes.map((c) => [c.name, c.gain]), [['cheap', null], ['half', 0.5]]);
  const none = hole(() => true);
  assert.deepEqual([none.changes.map((c) => c.name), none.groups[1].best, none.groups[1].choice, none.groups[1].soldNotBetter], [['half'], null, true, 2]);
});
test('the numbers of the whole ship follow the parts', () => {
  const hp = (id, value) => ({ id, stats: [{ key: 'hp', value }] });
  const gunOf = (id, sustained) => ({ id, stats: [{ key: 'sustained', value: sustained }] });
  const rack = (id, count) => ({ id, stats: [{ key: 'count', value: count }] });
  const s = (id, type, stock, part = stock, extra) => ({ id, type, stock, part, ...extra });
  const facts = { guns: 200, turrets: 100, shield: 5000, missiles: 6 };
  const slots = [s('1', 'WeaponGun', gunOf('a', 100), undefined, { crew: false }), s('2', 'WeaponGun', gunOf('a', 100), undefined, { crew: false }), s('3', 'WeaponGun', gunOf('b', 50), undefined, { crew: true }), s('4', 'WeaponGun', gunOf('b', 50), undefined, { crew: true }), s('5', 'Shield', hp('x', 100)), s('6', 'Shield', hp('x', 100)), s('7', 'Shield', hp('x', 100)), s('8', 'MissileLauncher', rack('r', 4)), s('9', 'MissileLauncher', rack('q', 2))];
  const change = (id, part) => sumsOf(slots.map((x) => (x.id === id ? { ...x, part } : x)), facts);
  assert.deepEqual(sumsOf(slots, facts), facts, 'untouched the facts stand, whatever the parts add up to');
  assert.deepEqual(change('1', gunOf('c', 160)), { ...facts, guns: 260 });
  assert.deepEqual(change('3', gunOf('c', 160)), { ...facts, turrets: 210 });
  assert.deepEqual(change('6', hp('y', 160)), { ...facts, shield: 6000 }, 'a ship with a spare shield keeps its share');
  assert.deepEqual(change('9', rack('r', 4)), { ...facts, missiles: 8 });
  assert.deepEqual(change('1', { id: 'odd', stats: [] }), { ...facts, guns: null }, 'a gun nobody measured');
  const old = ['1.0', '2.0', '3.0.0', '3.1.0'].map((id, i) => s(id, 'WeaponGun', gunOf(i < 2 ? 'a' : 'b', i < 2 ? 100 : 50), id === '3.1.0' ? gunOf('c', 160) : undefined));
  assert.deepEqual(sumsOf(old, facts), { ...facts, turrets: 210 }, 'a page saved earlier does not know the turret, but two guns on one mount that do as much as the turrets are one');
  assert.deepEqual(sumsOf(old, { ...facts, turrets: 90 }), { ...facts, guns: null, turrets: null }, 'and where that does not add up nobody knows whose gun it was');
  assert.deepEqual(sumsOf(old, { ...facts, turrets: null }), { ...facts, guns: 310, turrets: null }, 'without a turret it is the pilot who fires');
  assert.deepEqual(sumsOf([], { guns: null, turrets: null, shield: null, missiles: null }), { guns: null, turrets: null, shield: null, missiles: null });
});

// --- Versions of a ship, and an average one ---

test('an edition is told by the mark at the end of its name', () => {
  assert.deepEqual(['Avenger Titan Renegade', 'Cutlass Black', 'Caterpillar Pirate', 'Zeus Mk II ES Wikelo War Special', 'Cutlass Black 2949 Best In Show Edition', 'ATLS Orange Line', 'Pirate'].map(editionOf), [
    { plain: 'Avenger Titan', mark: 'Renegade' }, null, { plain: 'Caterpillar', mark: 'Pirate' }, { plain: 'Zeus Mk II ES', mark: 'Wikelo War Special' }, { plain: 'Cutlass Black', mark: '2949 Best In Show Edition' }, { plain: 'ATLS', mark: 'Orange Line' }, null,
  ]);
});
test('a middle value needs five, and of an even number it is the lower one', () => {
  assert.deepEqual([middle([5, 1, 4, 2]), middle([5, 1, 4, 2, 3]), middle([6, 5, 1, 4, 2, 3]), middle([5, 1, 4, 2, 3, null, undefined]), middle([])], [null, 3, 3, 3, null], 'what nobody knows does not count');
});
test('who carries a vehicle: the same ships as in the guide, and of others only whether they have the room', () => {
  const { ridesOf, RIDES } = require('../src/data/ships');
  const [way] = require('../src/data/coach/money.json').ways.filter((w) => w.id === 'roc-mining');
  assert.deepEqual(RIDES.ROC, way.needs.shipNames.filter((name) => name !== 'ROC'));
  const cargoOf = (name) => ({ Nomad: 24, 'Cutlass Black': 46 })[name] ?? null;
  const say = (ship) => { const { own, room } = ridesOf('ROC', ship, cargoOf); return [own, room]; };
  assert.deepEqual([say({ name: 'Nomad', cargo: 24 }), say({ name: 'Caterpillar', cargo: 576 }), say({ name: 'Titan', cargo: 8 }), say(null)], [[true, false], [false, true], [false, false], [false, false]]);
  assert.equal(ridesOf('STV', { name: 'Nomad', cargo: 24 }, cargoOf), null, 'nobody has written it down');
});
