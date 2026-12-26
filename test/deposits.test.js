const test = require('node:test');
const assert = require('node:assert/strict');
const { slimPlace, slimPlaces, buildAreas, findOre, lookupSignature, nearNumbers, wrecks, oreKey } = require('../src/data/deposits');

const rock = (name, share, signature, lo, hi, extra = {}) => ({
  name, signature, tier: 'common', quality_min: 245, quality_max: 1000, relative_probability_max_percent: share,
  clustering: lo ? { min_size: lo, max_size: hi } : null, provider_names: ['HPP_X'],
  materials: [{ name, is_current: true, min_percentage: 39.18, max_percentage: 83.18, instability: 0, resistance: -0.4 }, { name: 'Corundum (Raw)', is_current: false, min_percentage: 5, max_percentage: 10, instability: 50, resistance: 0.1 }],
  ...extra,
});
const place = (name, type, groups, system = 'Stanton System', parent = 'Hurston') => ({ uuid: name, name, system, type: { name: type }, parent: { name: parent }, resources: groups });
const group = (group_name, chance, resources) => ({ group_name, mining_type: 'x', group_probability_max_percent: chance, resources });

const raw = () => [
  place('Aberdeen', 'Moon', [
    group('SpaceShip_Mineables', 6, [rock('Aluminum (Ore)', 29.7, 4285, 4, 6), rock('Quantainium (Raw)', 2, 3170, 2, 2)]),
    group('FPS_Mineables', 25, [rock('Hadanite', 6, 3000, 10, 25)]),
  ]),
  place('Mining Base #1', 'Asteroid', [group('SpaceShip_Mineables', 30, [rock('Quantainium (Raw)', 2, 3170, 2, 2), rock('Raw Ice', 10.4, 4300, 4, 6)]), group('Salvage_FreshDerelicts', 4, [
    rock('Debris (890)', 0.22, 3000, null, null, { materials: [{ name: null }] }), rock('Reclaimer Multi Geo', 99.23, 2000, 3, 15), rock('Ship Debris (Avenger Nose)', 11.11, 2000, 2, 2), rock('Ship Debris (Jav Panel A)', 11.11, 2000, 2, 2)])]),
  place('Jumptown', 'Outpost', [group('FPS_Mineables', 60, [rock('Aphorite', 57.3, 3000, 5, 9), rock('Aphorite', 57.3, 3000, 2, 12), rock('Hadanite', 6, 3000, 3, 4)].map((r) => ({ ...r, provider_names: ['Loot_Caves_Occupied_Sand_Stanton'] })))], 'Stanton System', 'Yela'),
  place('RMB-ALME', 'Asteroid', [group('SpaceShip_Mineables', 10, [rock('Stileron (Ore)', 2, 3185, 2, 2)])], 'Pyro System', 'Pyro'),
];
const many = () => {
  const list = raw();
  for (let i = 2; i <= 12; i++) list.push({ ...list[1], uuid: `b${i}`, name: `Mining Base #${i}` });
  for (const p of list.filter((x) => /Mining Base/.test(x.name))) for (const g of p.resources) for (const r of g.resources) r.provider_names = ['HPP_AaronHalo'];
  return list;
};
const areas = () => buildAreas(many().map(slimPlace));

test('ore names from different sites meet in the middle', () => {
  assert.equal(oreKey('Constructor'), 'constructor', 'a word that is typed is a word, whatever tables call their own');
  assert.equal(oreKey('Quantainium (Raw)'), oreKey('Quantainium'));
  assert.equal(oreKey('Raw Ice'), oreKey('Ice (Raw)'));
  assert.equal(oreKey('Hephaestanite (R)'), oreKey('Hephaestanite (Raw)'));
  assert.equal(oreKey('Stileron (Ore)'), oreKey('Stileron (Raw)'));
  assert.equal(oreKey('Quantanium'), oreKey('Quantainium'), 'the spelling most players use');
  assert.notEqual(oreKey('Carinite (Pure)'), oreKey('Carinite'));
});
test('a rock listed by several spawn lists is one rock', () => {
  const p = slimPlace(raw()[2]);
  assert.equal(p.system, 'Stanton');
  assert.deepEqual(p.groups[0].items.map((i) => i.name), ['Aphorite', 'Hadanite']);
  const a = p.groups[0].items[0];
  assert.deepEqual([a.cMin, a.cMax, a.share], [2, 12, 57.3]);
});
test('difficulty comes from the ore itself, not what is mixed in', () => {
  const q = slimPlace(raw()[0]).groups[0].items[0];
  assert.deepEqual([q.instability, q.resistance], [0, -0.4]);
  assert.deepEqual(q.inside.map((m) => m.name), ['Aluminum (Ore)', 'Corundum (Raw)']);
});
test('places with the same deposits are one row', () => {
  const halo = areas().find((a) => a.places.length === 12);
  assert.equal(halo.name, 'Aaron Halo');
  assert.equal(areas().length, 4);
});
test('cave outposts say they are caves', () => {
  assert.match(areas().find((a) => a.places[0] === 'Jumptown').name, /Jumptown.*cave/i);
});
test('finding an ore: best share first, then where rocks are most common', () => {
  assert.deepEqual(findOre(areas(), 'quantanium').map((r) => r.area), ['Aaron Halo', 'Aberdeen']);
  assert.deepEqual(findOre(areas(), 'Stileron', { system: 'Stanton' }), []);
  assert.equal(findOre(areas(), 'Hadanite')[0].kind, 'hand');
  assert.deepEqual(findOre(areas(), 'nonsense'), []);
});
test('scanner numbers: one rock, several rocks, and nonsense', () => {
  const one = lookupSignature(areas(), 4285);
  assert.deepEqual([one[0].names, one[0].count], [['Aluminum (Ore)'], 1]);
  assert.deepEqual([lookupSignature(areas(), 6340)[0].names[0], lookupSignature(areas(), 6340)[0].count], ['Quantainium (Raw)', 2]);
  const hand = lookupSignature(areas(), '30,000');
  assert.ok(hand.some((h) => h.kind === 'hand' && h.count === 10 && h.names.length === 2), 'ores that share a number come together');
  assert.ok(hand.some((h) => h.kind === 'salvage' && h.count === 15));
  for (const bad of ['', 'abc', -5, 0, null, 7]) assert.deepEqual(lookupSignature(areas(), bad), []);
});
test('a count no cluster reaches is marked unusual and comes last', () => {
  const hits = lookupSignature(areas(), 4285 * 9);
  assert.equal(hits.at(-1).usual, false);
});
test('a number that adds up to nothing: the three nearest that do', () => {
  const near = (n) => nearNumbers(areas(), n).map((x) => [x.number, x.count]);
  assert.deepEqual(near(9999), [[10000, 5], [9000, 3], [8600, 2]]);
  assert.deepEqual(nearNumbers(areas(), '9,999')[0], { number: 10000, count: 5, names: ['Reclaimer Multi Geo', 'Ship Debris'] });
  assert.deepEqual(near(2500), [[2000, 1], [3000, 1], [3170, 1]], 'of two that are equally near the smaller one stands first');
  assert.equal(near(4285)[0][0], 4300, 'the number itself is not among them');
  assert.ok(!near(4285 * 9).some(([n]) => n === 4285 * 9 || n === 4300 * 9), 'no number that only an unusual count gives');
  for (const bad of ['', 'abc', -5, 0, null, undefined, 1e9, {}]) assert.deepEqual(near(bad), [], String(bad));
  assert.deepEqual(nearNumbers([], 9999), []);
});
test('wrecks: derelict ships and loose debris, by area', () => {
  const [w] = wrecks(areas());
  assert.equal(w.area, 'Aaron Halo');
  assert.equal(w.chance, 4);
  assert.deepEqual(w.derelicts.map((d) => d.name), ['890']);
  assert.deepEqual(wrecks(areas(), { system: 'Pyro' }), []);
});
test('a place with no resources does not crash', () => {
  assert.deepEqual(slimPlace({ uuid: 'x', name: 'Empty', system: null, type: null, parent: null, resources: null }).groups, []);
});

test('a deposit without a name is left out, the rest of its place stays', () => {
  const [first, ...others] = raw().map(slimPlace);
  const holed = { ...first, groups: first.groups.map((g, i) => (i ? g : { ...g, items: [{ ...g.items[0], name: null }, ...g.items.slice(1)] })) };
  const names = (list) => buildAreas(list).find((a) => a.name === first.name).groups.map((g) => g.items.map((i) => i.name));
  const [[, ...rest], ...more] = names([first, ...others]);
  assert.deepEqual(names([holed, ...others]), [rest, ...more], 'nobody can look for it, and every list of ores is sorted by names');
});
test('rocks filed under the wrong star system go where their own label says', () => {
  const list = (r, name) => ({ ...r, provider_names: [name] });
  const terminus = place('Terminus', 'Planet', [
    { ...group('SpaceShip_Mineables', 20, [list(rock('Copper (Ore)', 20.8, 4240, 4, 6), 'HPP_Pyro6'), list(rock('Raw Ouratite', 10, 3370, 2, 3), 'HPP_Stanton2c_Belt')]), group_probability_min_percent: 7.5 },
    { ...group('Salvage_FreshDerelicts', 20, [list(rock('Debris (Ares Inferno)', 0.11, 1850), 'HPP_Stanton2c_Belt')]), group_probability_min_percent: 0.03 },
  ], 'Pyro System', 'Pyro');
  const yela = place('Yela', 'Moon', [group('SpaceShip_Mineables', 6, [list(rock('Agricium (Ore)', 14, 3885, 3, 5), 'HPP_Stanton2c')])], 'Stanton System', 'Crusader');
  const got = buildAreas([terminus, yela].flatMap(slimPlaces));
  const t = got.find((a) => a.name === 'Terminus');
  const belt = got.find((a) => a.name === 'Yela belt');
  assert.deepEqual(t.groups.map((g) => [g.kind, g.items.map((i) => i.name)]), [['ship', ['Copper (Ore)']]]);
  assert.equal(t.groups[0].chance, null, 'one number covered both places, so neither gets it');
  assert.deepEqual([belt.system, belt.parent], ['Stanton', 'Yela']);
  assert.match(belt.note, /Terminus/);
  assert.equal(wrecks(got, { system: 'Stanton' })[0].chance, 20);
  assert.deepEqual(wrecks(got, { system: 'Pyro' }), []);
});
test('places sharing a name are told apart by what they orbit', () => {
  const cave = (n, parent, name = 'Hadanite') => ({ ...place('Derelict Outpost', 'Outpost', [group('FPS_Mineables', 60, [{ ...rock(name, 6, 3000, 3, 4), provider_names: ['Loot_Caves_X'] }])], 'Pyro System', parent), uuid: n });
  assert.deepEqual(buildAreas([cave('1', 'Fairo'), cave('2', 'Fuego'), cave('3', 'Adir', 'Aphorite')].map(slimPlace)).map((a) => a.name), ['Derelict Outpost (Adir), caves', 'Derelict Outpost (Fairo) and Derelict Outpost (Fuego), caves']);
});
test('a full run of Lagrange points is written short', () => {
  const l = (n) => ({ ...place(`PYR3 L${n}`, 'Asteroid', [group('SpaceShip_Mineables', 10, [rock('Raw Ice', 10, 4300, 4, 6)])], 'Pyro System', 'Pyro'), uuid: `l${n}` });
  assert.equal(buildAreas([1, 2, 3, 4, 5].map(l).map(slimPlace))[0].name, 'PYR3 L1 to L5');
  assert.equal(buildAreas([1, 2, 4].map(l).map(slimPlace))[0].name, 'PYR3 L1, L2 and L4');
});
test('how often rocks sit in a group is kept', () => {
  const p = slimPlace(place('A', 'Moon', [group('SpaceShip_Mineables', 6, [rock('Quantainium (Raw)', 2, 3170, 2, 2, { clustering: { min_size: 2, max_size: 2, probability_percent: 25 } })])]));
  assert.equal(p.groups[0].items[0].cChance, 25);
});
test('rarity comes from how a rock clusters, even when its label says otherwise', () => {
  const p = slimPlace(place('A', 'Moon', [group('SpaceShip_Mineables', 6, [
    rock('Bexalite (Raw)', 18, 3600, 2, 4, { tier: 'common', clustering: { min_size: 2, max_size: 4, probability_percent: 100 } }),
    rock('Corundum (Raw)', 18, 4225, 4, 6, { tier: 'rare', clustering: { min_size: 4, max_size: 6, probability_percent: 100 } }),
    rock('Quantainium (Raw)', 2, 3170, 2, 2, { tier: 'legendary', clustering: { min_size: 2, max_size: 2, probability_percent: 25 } }),
    rock('Odd', 2, 1, 9, 9, { tier: 'epic', clustering: { min_size: 9, max_size: 9, probability_percent: 1 } }),
  ])]));
  assert.deepEqual(p.groups[0].items.map((i) => i.tier), ['rare', 'common', 'legendary', 'epic']);
});
test('a place that came with the newest patch makes an area marked as new', () => {
  const nyx = { uuid: 'dump:Nyx1', name: 'Nyx I', system: 'Nyx', type: 'Planet', parent: null, isNew: true, groups: [{ kind: 'ship', chance: null, lists: ['Planet file Nyx1'], items: [{ name: 'Gold (Ore)', share: null, signature: 1782, ground: ['granite'], inside: [] }] }] };
  const list = buildAreas([...raw().map(slimPlace), nyx]);
  assert.equal(list.find((a) => a.name === 'Nyx I').isNew, true);
  assert.equal('isNew' in list.find((a) => a.name === 'Aberdeen'), false);
  assert.deepEqual(findOre(list, 'Gold')[0].ground, ['granite']);
});
