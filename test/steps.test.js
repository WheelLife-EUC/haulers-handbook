const test = require('node:test');
const assert = require('node:assert/strict');
const { goalOf, stepsOf, boxOf, dropOff, wreckOf, wayWords } = require('../src/data/steps');

const job = (extra = {}) => ({ uuid: 'j', title: 'A job', debug: null, type: null, group: null, systems: ['Stanton'], places: null, board: null, description: '', hauling: [], cost: 0, enemyMin: null, enemyMax: null, defend: false, ...extra });
const fly = (place, system) => ({ 'Monox|Pyro': { seconds: 402, words: '7 min, one jump' }, 'Ruin Station|Pyro': { seconds: 900, words: '15 min, one jump' }, 'Nyx I|Nyx': { seconds: 600, words: '10 min, one jump' }, 'Orison, Crusader|Stanton': { seconds: 200, words: '3 min' } }[`${place}|${system}`] ?? null);
const from = { fly, mine: 'Stanton', away: () => 'one jump away' };
const says = (m, o) => stepsOf(job(m), { ...from, ...o }).steps.map((s) => [s.draw, s.big, s.small]);
const DRAWN = ['take', 'fly', 'crate', 'ships', 'foot', 'find', 'beam', 'switch'];

test('a haul says where to take it, how large the boxes are, what lifts them and where they go', () => {
  const m = { type: 'Hauling', group: 'Hauling', systems: ['Pyro'], places: ['Ruin Station', 'Monox'], description: "The goods are in 8 SCU cargo containers.\n\nDROP OFF\nJackson's Swap.\n" };
  assert.deepEqual(says(m, { tool: 'A handheld tractor beam' }), [
    ['fly', 'Fly to Monox', '7 min, one jump'], ['take', 'Take the job there', 'F1, Contracts, Hauling'],
    ['crate', 'Load boxes of 8 SCU', 'with a handheld tractor beam'], ['crate', 'Hand it over', "Jackson's Swap"]], 'the nearest of its places');
  assert.deepEqual(stepsOf(job(m), from).steps.map((s) => s.way), [undefined, undefined, 'up', 'down']);
});
test('a job in another star system says so, and one in your own does not', () => {
  assert.deepEqual(says({ type: 'Assassination', group: 'Mercenary', systems: ['Pyro'], enemyMin: 2, enemyMax: 4 }, { fight: 'ships' }), [['take', 'Take the job', 'F1, Contracts, Mercenary'], ['fly', 'Fly to Pyro', 'one jump away'], ['ships', 'Beat them in your ship', '2 to 4 ships']]);
  assert.deepEqual(says({ type: 'Assassination', group: 'Mercenary', enemyMax: 1 }, { fight: 'ships' }), [['take', 'Take the job', 'F1, Contracts, Mercenary'], ['fly', 'Fly to the spot it marks', 'in Stanton'], ['ships', 'Beat them in your ship', '1 ship']]);
});
test('without a place nobody says how far it is', () => {
  const none = { fly: () => null, away: () => null, mine: 'Stanton' };
  assert.deepEqual(says({ type: 'Hauling', group: 'Hauling', systems: ['Pyro'], places: ['Monox'] }, none)[0], ['fly', 'Fly to Monox', null]);
  assert.deepEqual(says({ type: 'Hauling', group: 'Hauling', systems: ['Pyro'] }, none)[1], ['fly', 'Fly to Pyro', null]);
});
test('a job from a board is not looked for in the mobiGlas', () => {
  assert.deepEqual(says({ board: 'guild', type: 'Mercenary', systems: ['Nyx'] }).slice(0, 2), [['fly', 'Fly to a hub on Nyx I', '10 min, one jump'], ['take', 'Take it in the Guild Hall', 'from the contract board']]);
  assert.deepEqual(says({ board: 'local', type: 'Mercenary', systems: ['Nyx'] })[1], ['take', 'Take it from the notice board', 'not in the mobiGlas']);
});
test('the platforms of Orison are taken on the spot', () => {
  assert.deepEqual(says({ debug: 'SOO2' }, { fight: 'foot' }), [['fly', 'Fly to Orison', '3 min'], ['take', 'Take the shuttle', 'at Inspiration Station'], ['switch', 'Turn off three inverters', 'on foot, against Nine Tails']]);
});
test('a fight nobody knows more about is no step, unless it is the work', () => {
  assert.deepEqual(says({ debug: 'X_RecoverCargo', type: 'Recovery', hauling: [{ name: 'Gold (Ore)', min_amount: 2, max_amount: 6, unit: 'SCU' }] }), [['take', 'Take the job', 'F1, Contracts'], ['crate', 'Find and take it', 'Gold'], ['crate', 'Hand it over', 'where the contract says']]);
  assert.deepEqual(says({ type: 'Bounty Hunter', group: 'Bounty Hunter' }).at(-1), ['ships', 'Take out the target', null]);
  assert.equal(stepsOf(job({ type: 'Bounty Hunter' }), from).steps.at(-1).ring, true, 'its drawing is an empty ring');
});
test('an owned claim is kept, a job for somebody else is handed over', () => {
  assert.deepEqual(says({ type: 'Salvage', cost: 15000 }).slice(1), [['beam', 'Strip the wreck', null], ['crate', 'Keep everything', 'and sell it']]);
  assert.deepEqual(says({ type: 'Salvage' }).slice(1), [['beam', 'Strip the wreck', null], ['crate', 'Hand it over', 'where the contract says']]);
});
test('whether a salvage job comes with a wreck, as far as its briefing says so', () => {
  const said = {
    'Head to <EM4>[Location|Address]</EM4> and strip an abandoned ship approved for salvage.': true, 'Word got passed over that there is a large derelict ship out near [Location].': true, 'Find a [ship] that got punched out around [location]. Anything you scrap is yours to keep.': true,
    'We seek help by stripping abandoned ships. We recommend searching for wreckage at Lagrange points or you could purchase a salvage claim from us.': false, 'Should be able to find some wrecks orbiting around most planets. Bring it to [Location|Address].': false,
    "After finishing some work at [Location|Address], they've set aside some scrap.": null, 'Need a small ship salvaged and the RMC taken to [Destination|Address].': null, '': null,
  };
  const wreck = (description, more) => wreckOf(job({ type: 'Salvage', description, ...more }));
  assert.deepEqual(Object.keys(said).map((text) => wreck(text)), Object.values(said), 'a heap of scrap is no wreck');
  assert.deepEqual([wreck('', { cost: 250 }), wreck('An abandoned ship lies there.', { type: 'Mining' }), wreckOf(job({ type: 'Salvage', description: null }))], [true, null, null], 'a claim is the right to a wreck');
  assert.deepEqual(says({ type: 'Salvage', description: 'We recommend searching for wreckage at Lagrange points.' }).slice(1), [['beam', 'Strip a wreck', 'search for one, or buy a claim'], ['crate', 'Hand it over', 'where the contract says']], 'nobody looks for one that is not there');
});
test('ore says how much of what', () => {
  assert.deepEqual(says({ type: 'Mining', group: 'Collection', hauling: [{ name: 'Agricium (Ore)', min_amount: 4, max_amount: 4, unit: 'SCU' }] }).slice(1), [['find', 'Find the rocks', 'Agricium'], ['beam', 'Mine them', '4 SCU of Agricium'], ['crate', 'Hand it over', 'where the contract says']]);
  assert.deepEqual(says({ group: 'Wikelo', hauling: [{ name: 'Favor' }, { name: 'Pistol' }] }).slice(1), [['crate', 'Get what he wants', '2 things'], ['crate', 'Hand it over', 'to Wikelo']]);
});
test('what a job is about comes from its kind and its own name, and nothing is made up', () => {
  const goal = (extra) => goalOf(job(extra));
  assert.deepEqual([goal({ debug: 'X_BlackBox_1' }), goal({ debug: 'X_MissingPerson' }), goal({ debug: 'X_PowerOn' }), goal({ debug: 'Refueling_A' }), goal({ debug: 'X_ScanMineRocks' }), goal({ debug: 'X_Download' }), goal({ type: 'Investigation' }), goal({ defend: true }), goal({ debug: 'X_Patrol' }), goal({ debug: 'X_HarvestPlants' }), goal({ group: 'Maintenance' }), goal({ type: 'Other' })],
    ['blackbox', 'person', 'power', 'refuel', 'scan', 'data', 'look', 'defend', 'patrol', 'gather', 'repair', null]);
  assert.deepEqual(says({ type: 'Other' }), [['take', 'Take the job', 'F1, Contracts'], ['find', 'Do what the briefing says', null]]);
});
test('every job has two to five steps, each with one of eight drawings and a few large words', () => {
  const kinds = [{ type: 'Hauling' }, { type: 'Recovery' }, { type: 'Salvage' }, { type: 'Mining' }, { type: 'Investigation' }, { type: 'Delivery' }, { type: 'Security' }, { group: 'Wikelo' }, { debug: 'SOO2' }, { debug: 'Refueling_A' }, { debug: 'X_BlackBox' }, { debug: 'X_Upload' }, { debug: 'X_ScanMineRocks' }, { debug: 'X_Gather' }, {}];
  for (const kind of kinds) for (const fight of [null, 'ships', 'foot', 'both']) for (const more of [{}, { board: 'guild' }, { systems: ['Pyro'] }, { places: ['Monox'], systems: ['Pyro'] }, { systems: [] }]) {
    const { steps } = stepsOf(job({ ...kind, ...more, enemyMin: 3, enemyMax: 5 }), { ...from, fight });
    const name = JSON.stringify([kind, fight, more, steps]);
    assert.ok(steps.length >= 2 && steps.length <= 5, name);
    for (const s of steps) { assert.ok(DRAWN.includes(s.draw), name); assert.ok(s.big.split(' ').length <= 7 && s.small !== undefined, name); }
    assert.deepEqual(structuredClone(steps), steps);
  }
});
test('the largest box of a briefing, and where it sends the goods', () => {
  assert.deepEqual([boxOf('in 2 SCU cargo containers or 16 SCU cargo containers'), boxOf('containers up to 32 SCU'), boxOf('8 SCU of Waste'), boxOf(null)], [16, 32, null, null]);
  const said = {
    'It takes containers up to <EM4>8 SCU</EM4> in size.': 8, 'They have cargo (32 SCU or smaller) at two places.': 32, 'Containers 8 SCU in size or smaller.': 8, 'None of the containers are bigger than 4 SCU.': 4, 'The largest cargo container on this run will be 16 SCU.': 16,
    'A ship big enough for a 24 SCU box.': 24, 'Room for size 2 SCU containers.': 2, 'All containers will be at most 4 SCU in size.': 4, 'You lift up to .25 SCU boxes.': null, 'A ship with 240 SCU of cargo storage.': null, 'A ship that can carry 16 SCU.': null,
  };
  assert.deepEqual(Object.keys(said).map(boxOf), Object.values(said), 'companies say it in many ways. A package that somebody can carry needs no hold');
  const adagio = '> About the job <\nAll boxes 4 SCU or smaller.\n\nDROP OFF\nThe elevator at <EM4>Levski</EM4>.\n\n> Requirements <';
  assert.deepEqual([boxOf(adagio), dropOff(adagio)], [4, 'Levski'], 'what stands between two of its headings is no tag');
  assert.deepEqual([dropOff('DROP OFF LOCATION:\n<EM4>The office at the Riker Memorial Spaceport.</EM4>'), dropOff('DROP OFF\n[Location|Address]'), dropOff('Bring it home.'), dropOff(null)], ['Riker Memorial Spaceport', null, null, null]);
});
test('a flight in words: "under 1 min" only below half a minute', () => {
  assert.deepEqual([[29, 0], [30, 0], [52, 0], [402, 1], [1000, 2]].map(([seconds, jumps]) => wayWords({ seconds, jumps })), ['under 1 min', '1 min', '1 min', '7 min, one jump', '17 min, 2 jumps']);
  assert.deepEqual([wayWords(null), wayWords({ seconds: null, jumps: 1 })], [null, null]);
  assert.deepEqual([wayWords({ seconds: 0, jumps: 0, here: true }), wayWords({ seconds: 0, jumps: 0, here: false })], ['you are here', 'same planet'], 'the map knows no more than the planet');
});
test('one enemy is one enemy', () => {
  const small = (n) => stepsOf({ type: 'Mercenary', enemyMin: n, enemyMax: n, systems: ['Stanton'] }, { fight: 'foot' }).steps.at(-1).small;
  assert.deepEqual([small(1), small(2)], ['1 enemy', '2 enemies']);
});
