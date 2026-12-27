'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DOORS, doorTo, doorsLike, sound } = require('../src/data/doors');
const { norm } = require('../src/data/text');
const { make, mission } = require('./world.cjs');
const { market, price, gear, AT, idOf, NOW, DAY } = require('./market.cjs');
const { yard } = require('./yard.cjs');

// --- A small world with every kind of name a player types ---
const [CUTLASS, RED, GLADIUS, FOXFIRE] = ['cutlass-black', 'cutlass-red', 'gladius', 'fox-fire'];
const FLIES = [
  [CUTLASS, 'Cutlass Black', 46, 'Medium Freight'], [RED, 'Cutlass Red', 12, 'Medical'], ['cutlass-blue', 'Cutlass Blue', 12, 'Interdiction'], [GLADIUS, 'Gladius', 0, 'Light Fighter'],
  ['890-jump', '890 Jump', 388, 'Luxury Touring'], ['polaris', 'Polaris', 576, 'Corvette'], ['golem', 'Golem', 0, 'Starter'], ['mole', 'MOLE', 0, 'Medium Mining'],
];
const inside = { star_system_name: 'Stanton', is_available_live: 1, has_trade_terminal: 1 };
const at = (id, name, planet_name, more) => ({ id, name, planet_name, ...inside, ...more });
const rock = (name, signature, tier) => ({ name, share: 20, signature, tier, qMin: 0, qMax: 700, cMin: 3, cMax: 5, cChance: 100, inside: [] });
const area = (uuid, name, system, items) => ({ uuid, name, system, type: 'Moon', parent: 'Crusader', groups: [{ kind: 'ship', chance: 6, lists: ['a'], items }, { kind: 'plants', chance: 6, lists: ['b'], items: [rock('Pitambu', 2000, null)] }] });
const ladder = (name, uuid) => ({ uuid, name, scope: 'FactionReputation', ranks: [{ name: 'Applicant', min: 0 }, { name: 'Jr. Contractor', min: 350 }, { name: 'Contractor', min: 900 }] });
const job = (uuid, title, faction, more) => mission(uuid, title, { faction, rewardMax: 20000, reputation: [{ faction, amount: 50, scope: 'FactionReputation' }], ...more });
const swap = (uuid, wants, gives) => ({ uuid, wants, gives, wrecks: [], after: [] });
const key = (group, action, press, how = 'press') => ({ group, action, keys: [press], also: [], how, note: null, device: null, called: action });
const crime = (name, aka, note) => ({ crime: name, kind: 'felony', fine: null, prison: 5000, where: ['UEE'], note, aka, over: null, goods: [] });

function world(more = {}) {
  const prices = [
    price('Quantainium', 'cru', { sell: 170000, days: 2 }), price('Quantainium', 'ruin', { sell: 170000, days: 1 }), price('Agricium', 'hur', { sell: 12000 }), price('Agricium', 'arc', { buy: 9000, stock: 500 }),
    price('Compboard', 'tdd', { sell: 37000 }), price('WiDoW', 'ash', { sell: 5000 }),
  ];
  const things = [
    gear('Arclight Pistol', 'cru', { sell: 430, days: 54 }), gear('Arclight Pistol', 'hur', { buy: 778 }), gear('Arclight "Warhawk" Pistol', 'cru', { sell: 440 }), gear('Arclight Pistol Battery (30 Cap)', 'cru', { sell: 130 }),
    gear('P4-AR Rifle', 'cru', { sell: 2000 }), { ...gear('FoxFire', 'arc', { buy: 115500, id: FOXFIRE }), id_category: 23 }, gear('Scalpel Sniper Rifle', 'arc', { buy: 9000 }), gear('Scalpel "Permafrost" Sniper Rifle', 'arc', { buy: 9900 }), gear('Scalpel Sniper Rifle Magazine (12 Cap)', 'arc', { buy: 90 }),
    gear('Devastator Shotgun', 'cru', { sell: 1200 }), gear('MedPen (Hemozal)', 'cru', { sell: 133 }), gear('Stirling Helmet', 'arc', { buy: 25441 }), gear('Item Fabricator', 'arc', { sell: 35980, days: 105 }),
    gear('Radar', 'arc', { buy: 500 }), gear('Mauler Radar', 'arc', { buy: 700 }), gear('Karna Rifle', 'cru', { sell: 1800 }), gear('Karna "Fate" Rifle', 'cru', { sell: 1900 }), gear('Lorville T-Shirt', 'arc', { buy: 20 }), gear('Klescher Datachip', 'arc', { buy: 1 }),
    gear('Quantum Lamp', 'arc', { buy: 9 }), gear('Red Hangar Lamp', 'arc', { buy: 9 }), gear('Polaris Bit', 'arc', { buy: 9 }), gear('Landlite Boots', 'arc', { buy: 9 }), gear('Quantainium Water Bottle', 'arc', { buy: 9 }), gear('Day One Shirt (Refinery)', 'arc', { buy: 9 }),
  ];
  return {
    prices, things, ores: [price('Quantainium (Raw)', 'hur', { sell: 55000, days: 24 }), price('Agricium (Ore)', 'hur', { sell: 3000, days: 3 })], illegal: ['WiDoW'], ship: null, money: null,
    more: {
      uexCities: [at(1, 'Area 18', 'ArcCorp', { is_armistice: 1 }), at(2, 'Orison', 'Crusader'), at(3, 'Lorville', 'Hurston')],
      uexStations: [at(1, 'ARC-L1 Wide Forest Station', 'ArcCorp'), at(2, 'HUR-L1 Green Glade Station', 'Hurston'), at(3, 'Ruin Station', 'Pyro VI', { star_system_name: 'Pyro' }), at(24, 'Pyro Gateway (Stanton)', ''), at(56, 'Pyro Gateway (Nyx)', '', { star_system_name: 'Nyx' })],
      uexOutposts: [at(20, 'HDMS-Norgaard', 'Hurston', { moon_name: 'Aberdeen' }), at(3, 'Ashland', 'Pyro V', { star_system_name: 'Pyro' }), at(9, 'Klescher Rehabilitation Facility', 'Hurston', { has_trade_terminal: 0 }), at(10, 'Shady Glen', 'Crusader', { moon_name: 'Yela' }), at(11, 'Deakins', 'Crusader', { moon_name: 'Yela', has_trade_terminal: 0 })],
      uexCategories: [{ id: 18, name: 'Personal Weapons', section: 'Personal Weapons', type: 'item' }, { id: 23, name: 'Quantum Drives', section: 'Systems', type: 'item' }],
      uexVehicles: FLIES.map(([uuid, name, scu], i) => ({ id: 50 + i, name, name_full: `Drake ${name}`, uuid, scu, pad_type: 'M' })),
      wikiVehicles: FLIES.map(([uuid, name, cargo, role]) => ({ uuid, name, slug: uuid, maker: 'Drake', cargo, role, status: 'flight-ready' })),
      uexVehicleBuy: [[50, 2010960], [51, 2714800], [53, 2262330], [57, 6000000]].map(([id_vehicle, price_buy]) => ({ id_vehicle, id_terminal: idOf.hur, price_buy, date_modified: NOW / 1000 - 2 * 86400 })),
      uexVehicleRent: [[51, 50000], [56, 9000]].map(([id_vehicle, price_rent]) => ({ id_vehicle, id_terminal: idOf.arc, price_rent, date_modified: NOW / 1000 - 86400 })),
      gameKeys: [key('Scanning', 'Scanning mode on or off', 'V'), key('Landing and docking', 'Landing gear down or up', 'N'), key('Flying', 'Strafe left', 'A', 'hold'), key('Flying', 'Strafe right', 'D', 'hold')],
      gameLaw: [crime('Homicide', 'Murder', 'Killing someone on purpose.'), crime('Grand Theft', '', 'Taking a ship that is not yours.')],
      wikiComponents: [{ uuid: FOXFIRE, name: 'FoxFire', type: 'QuantumDrive', size: 1, grade: 'A', requiredTags: [], metrics: [{ key: 'speed', label: 'Speed', value: 200000, better: 'high' }] }],
      wikiBlueprints: [{ uuid: 'bp-fox', outputUuid: FOXFIRE, name: 'FoxFire', seconds: 540, time: '9 minutes', isDefault: false, missionCount: 1, type: 'Quantum Drive', ingredients: [{ name: 'Agricium', uuid: null, scu: 0.36, count: null }] }],
      wikiPlaces: [area('y', 'Yela', 'Stanton', [rock('Agricium (Ore)', 3885, 'uncommon'), rock('Iron (Ore)', 4270, 'common'), rock('Quantainium (Raw)', 3170, 'legendary')]), area('v', 'Vatra', 'Pyro', [rock('Agricium (Ore)', 3885, 'uncommon')])],
      wikiCommodities: [['Agricium (Ore)', 'uncommon'], ['Quantainium (Raw)', 'legendary']].map(([name, tier]) => ({ name, refined: name.replace(/ \(.*/, ''), tier, methods: ['Ship'], instability: 1, resistance: 0 })),
      wikiFactions: [ladder('InterSec Defense Solutions', 'is'), ladder('Covalex Shipping', 'cs'), { uuid: 'we', name: 'Wikelo Emporium', scope: 'Wikelo', ranks: [{ name: 'New Customer', min: 0 }] }],
      wikiMissions: [
        job('j1', 'Procure Refined Quantainium', 'Covalex Shipping'), job('j2', 'Used Quantum Drive Order', 'Covalex Shipping'), job('j3', 'Defend InterSec Operative', 'InterSec Defense Solutions'), job('j4', 'Scan and Mining Needed', 'InterSec Defense Solutions'),
        ...['Want Polaris? Need something special.', 'Very Hungry'].map((title, i) => mission(`w${i + 1}`, title, { faction: 'Wikelo Emporium', type: 'Other', reputation: [{ faction: 'Wikelo Emporium', amount: 20, scope: 'Wikelo' }] })),
      ],
      wikiJobs: {
        w1: swap('w1', [{ name: 'Quantainium', uuid: null, count: null, scu: 24 }], [{ name: 'Polaris Bit', uuid: null, count: 1 }]), w2: swap('w2', [{ name: 'Compboard', uuid: null, count: 2, scu: null }], [{ name: 'Karna Rifle', uuid: null, count: 1 }]),
      },
      ...more,
    },
  };
}

// What the part for ships says about the own ship. It asks the wiki for the slots, so here it is told.
const CHIMALLI = { id: 'chimalli', name: "5MA 'Chimalli'", count: 1, metric: { key: 'hp', label: 'Shield HP', value: 9600, stock: 6912, unit: '' }, gain: 0.39 };
const offer = { price: 30000, cost: 30000, total: 30500, place: AT.tdd, short: 'Area 18', system: 'Stanton', here: true, updatedAt: NOW - 5 * DAY };
const plan = (best) => ({
  ship: null, rented: false, loaded: true, error: null, changes: best ? [best] : [],
  groups: [{ type: 'Shield', slots: ['s1'], count: 1, part: { id: 'stop', name: 'STOP' }, better: 1, best }, { type: 'WeaponGun', slots: ['g1', 'g2'], count: 2, part: { id: 'p', name: 'Panther' }, better: 0, best: null }],
});
/** The service with this world, for somebody who stands in Area 18 with a Cutlass Black. */
function start({ ship = CUTLASS, more, net } = {}) {
  const { s, api } = market({ ...world(more), net });
  api.setSettings({ at: { place: AT.tdd, name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW }, ...(ship && { shipId: ship, scu: 46 }) });
  api.shipPlan = async () => plan({ ...CHIMALLI, offer });
  return { s, api };
}
const { api } = start();
const cardFor = async (text, o) => (await api.find(text, o)).card;
const names = ({ rows }, group) => rows.filter((r) => !group || r.group === group).map((r) => r.name);

// --- The doors ---
test('no name leads to two doors, and every door says what is behind it', () => {
  const seen = new Map();
  for (const door of DOORS) {
    assert.ok(door.id && door.name && door.go.screen && door.words.length, JSON.stringify(door));
    if (door.kind !== 'fix') assert.ok(door.line, door.id);
    for (const word of door.words) {
      const key = norm(word).split(' ').sort().join(' ');
      assert.ok(!seen.has(key), `"${word}" leads to ${seen.get(key)} and to ${door.id}`);
      seen.set(key, door.id);
      assert.equal(doorTo(word).door.id, door.id);
    }
  }
  assert.equal(new Set(DOORS.map((d) => d.id)).size, DOORS.length);
});
test('what stands on a page of the settings leads there under the very name it has', async () => {
  const wanted = {
    'Recognize job names too': 'panel', 'Also open it in this window': 'panel', 'How the panel looks': 'panel', 'What it read last': 'panel', 'Open the page of a job when I start to track it': 'game', 'Forget the passphrase': 'game',
    'Tell me over the game when a job is about to run out': 'game', 'Read each new step aloud': 'step', 'Show help over the game when I am down': 'step', 'Turn the panel on or off': 'keys', 'Tick off the step of Guide me': 'keys',
    'Keep this window on top of other windows': 'window', 'Your own picture behind the pages': 'window', 'Thanks to': 'data', 'Set everything back to how it came': 'saved', 'Take the helper off this PC': 'saved',
  };
  for (const [name, tab] of Object.entries(wanted)) { const card = await cardFor(name); assert.deepEqual([card?.name, card?.go.screen, card?.go.params.tab], [name, 'settings', tab]); }
  const { setting } = await cardFor('Read each new step aloud');
  assert.deepEqual([setting.key, typeof setting.value], ['speak', 'boolean'], 'its switch stands in the card');
});
test('names a player has only heard, and "stuff" beside another word', async () => {
  for (const typed of ['wicklow', 'wicklow stuff', 'wikilo', 'wikielo', 'wikello']) assert.equal((await cardFor(typed)).name, 'Wikelo', typed);
  for (const typed of ['executive hanger', 'executive hangers']) assert.equal((await cardFor(typed)).go.params.part, 'hangar', typed);
  assert.equal((await cardFor('killing the worm')).id, 'worm');
  assert.equal((await cardFor('my stuff')).name, 'Where I left things');
});
test('the words of a name can stand in any order, and a name is only known as a whole', () => {
  assert.equal(doorTo('Runs, trade!').door.id, 'runs');
  assert.equal(doorTo('CrimeStat').door.id, doorTo('crime stat').door.id);
  for (const word of ['', 'tra', 'trade runs please', 'xyzzy']) assert.equal(doorTo(word), null, word);
  assert.ok(doorsLike('hang').some((d) => d.name === 'Executive Hangar'), 'it has "hangar timer" as a name');
  assert.ok(doorsLike('scan').length > 1);
  assert.deepEqual(doorsLike('ore'), [], 'three letters begin too many names');
});
test('a name of a setting tells which of the switches is meant', () => {
  assert.equal(doorTo('letter size').set.key, 'letters');
  assert.equal(doorTo('step card').set.key, 'strip');
  assert.equal(doorTo('corner').set.key, 'stripCorner');
  assert.equal(doorTo('trade').set, null);
});
test('words that sound alike give the same letters', () => {
  for (const [heard, name] of [['arclite', 'arclight'], ['devestator', 'devastator'], ['norgard', 'norgaard'], ['lorvile', 'lorville'], ['loreville', 'lorville'], ['kwantanium', 'quantainium'], ['quantanium', 'quantainium'], ['gladeus', 'gladius']]) assert.equal(sound(heard), sound(name), heard);
  assert.notEqual(sound('cutlass'), sound('corsair'));
  assert.equal(sound('orison')[0], 'o', 'the first letter always stays');
});

// --- What was typed, the rule that found it, what the card says ---
const WORDS = {
  // these found nothing, or the wrong thing, before there were doors, sounds and two things at once
  'best trade': [2, 'Trade runs'], trade: [2, 'Trade runs'], 'best run': [2, 'Trade runs'], route: [2, 'Trade runs'], 'best job': [2, 'Jobs'], jobs: [2, 'Jobs'], money: [2, 'Ways to earn'], start: [2, 'Guide me'], 'how to start': [2, 'Guide me'], rank: [2, 'Ranks'],
  'rent ship': [2, 'Ships, for rent'], refinery: [2, 'Refine'], 'crime stat': [2, 'CrimeStat'], wanted: [2, 'CrimeStat'], shields: [2, 'My ship'], 'shield cutlass': [5, 'A better shield for your Cutlass Black'], scanner: [2, 'Scanner'], 7770: [1, '7770 is 2 rocks of Agricium'],
  'exec hangar': [2, 'Executive Hangar'], 'wikelo ship': [2, 'Wikelo'], arclite: [4, 'Arclight Pistol'], 'laser canon': [5, 'Guns for your Cutlass Black'], panel: [2, 'Show the panel by itself'], hover: [2, 'Show the panel by itself'], keybind: [2, 'Keys'],
  // and these have to go on working
  quantanium: [4, 'Quantainium'], 'sell quantainium': [5, 'Sell Quantainium'], 'size 1 quantum drive': [5, 'Quantum drives of size 1'], scan: [3, 'Scanning mode on or off'], radar: [4, 'Radar'], bounty: [2, 'Only bounties'], 'executive hangar': [2, 'Executive Hangar'],
  compboard: [4, 'Compboard'], intersec: [4, 'InterSec Defense Solutions'], foxfire: [4, 'FoxFire'], 'fox fire': [4, 'FoxFire'], 'blueprint foxfire': [5, 'Craft FoxFire'], 'new player': [2, 'Guide me'], crimestat: [2, 'CrimeStat'], crime: [2, 'CrimeStat'], wikelo: [2, 'Wikelo'],
  'wikelo polaris': [5, 'Wikelo, only "polaris"'], norgaard: [4, 'HDMS-Norgaard'], 'hdms norgard': [4, 'HDMS-Norgaard'], norgard: [4, 'HDMS-Norgaard'], 'area 18': [4, 'Area 18'], area18: [4, 'Area 18'], p4ar: [4, 'P4-AR Rifle'], 'p4-ar': [4, 'P4-AR Rifle'],
  scalpel: [4, 'Scalpel Sniper Rifle'], devestator: [4, 'Devastator Shotgun'], medpen: [4, 'MedPen (Hemozal)'], 'med pen': [4, 'MedPen (Hemozal)'], 'landing gear': [3, 'Landing gear down or up'], land: [6, 'How do I land?'], refine: [2, 'Refine'], salvage: [2, 'Wrecks'], prison: [6, "I'm in prison"],
  loot: [2, 'All gear that shops buy'], karna: [4, 'Karna Rifle'],
  // whole sentences, slips and other names
  'where do i sell quantainium': [5, 'Sell Quantainium'], 'Where do I sell Quantainium?': [5, 'Sell Quantainium'], 'how do i land': [6, 'How do I land?'], 'i died': [2, 'My things are gone after I died'], 'my ship is gone': [6, 'My ship is gone'], "can't take off": [6, "My ship won't start or take off"],
  'no permission to land': [6, "I don't get permission to land"], hungry: [6, "I'm hungry or thirsty"], 'letter size': [2, 'Letter size'], 'text too small': [2, 'Letter size'], "what's new?": [2, 'New in 5.0'], 'best ship': [2, 'Ships'], timer: [2, 'Timers'], passphrase: [2, 'Connect to the game'],
  lorvile: [4, 'Lorville'], loreville: [4, 'Lorville'], gladeus: [4, 'Gladius'], kwantanium: [4, 'Quantainium'], 3885: [1, '3885 is one rock of Agricium'], '7,770': [1, '7770 is 2 rocks of Agricium'], 9999: [1, 'No rock shows 9,999'], pyro: [8, 'Pyro'], murder: [5, 'Law, only "murder"'],
};
test('every word leads to where the player wanted to go', async () => {
  const wrong = [];
  for (const [typed, [rule, name]] of Object.entries(WORDS)) {
    const card = await cardFor(typed);
    if (card?.name !== name || card.rule !== rule) wrong.push(`${typed}: ${card ? `${card.name} (${card.rule})` : 'nothing'} instead of ${name} (${rule})`);
    else assert.ok(card.go?.screen && card.label, `${typed} has a button that leads somewhere`);
  }
  assert.deepEqual(wrong, []);
});
test('when several things are equally right, nobody chooses', async () => {
  for (const typed of ['cutlass', 'hangar', 'quantum', 'quant', 'klescher']) {
    const { card, rows } = await api.find(typed);
    assert.equal(card, null, typed);
    assert.ok(rows.length, typed);
  }
  const { rows } = await api.find('cutlass');
  assert.deepEqual(rows.map((r) => [r.name, r.sub]), [['Cutlass Black', 'your ship'], ['Cutlass Red', 'medical ship'], ['Cutlass Blue', 'interdiction ship']]);
  assert.deepEqual(rows[0].go, { screen: 'myship', params: {} });
});
test('a word that nobody knows gives nothing, and an odd question does no harm', async () => {
  for (const word of ['constructor', '__proto__', 'toString']) assert.deepEqual(await api.find(word), { typed: word, card: null, rows: [], total: 0 });
  assert.deepEqual(await api.find('xyzzy'), { typed: 'xyzzy', card: null, rows: [], total: 0 });
  for (const odd of [undefined, null, '', '   ', '?!', {}, [], () => 1, true]) assert.deepEqual([(await api.find(odd)).card, (await api.find(odd)).rows], [null, []]);
  const { typed } = await api.find('sell '.repeat(5000));
  assert.ok(typed.length <= 200);
  assert.equal((await api.find('trade', 'nope')).card.name, 'Trade runs');
});
test('every answer is plain data', async () => {
  for (const typed of Object.keys(WORDS)) { const got = await api.find(typed, { all: true }); assert.deepEqual(structuredClone(got), got, typed); }
});

// --- Numbers ---
test('digits are what the scanner shows: how many rocks, of what, and what it brings', async () => {
  const card = await cardFor(7770);
  assert.equal(card.kind, 'number');
  assert.deepEqual(card.lines, ['3,885 each. Uncommon, found in Pyro and Stanton.']);
  assert.deepEqual(card.prices.map((p) => [p.label, p.price, p.per, p.updatedAt]), [['Refined', 12000, 'SCU', NOW - DAY]]);
  assert.deepEqual([card.go, card.more[0].go], [{ screen: 'mine', params: { tab: 'scanner', n: 7770 } }, { screen: 'mine', params: { tab: 'ore', id: 'agricium' } }]);
  assert.equal((await cardFor('4270')).name, '4270 is one rock of Iron');
  assert.equal((await cardFor('2000')).name, '2000 is one plant');
});
test('a number that no rock shows names the nearest ones, and a small number can be a name', async () => {
  const card = await cardFor('9999');
  assert.match(card.lines[0], /^Nearest: [\d,]+, [\d,]+ and [\d,]+\.$/);
  const { card: none, rows } = await api.find('890');
  assert.equal(none, null);
  assert.equal(rows[0].name, '890 Jump');
});

// --- Things ---
test('a found gun is sold first and bought second, each price with its age', async () => {
  const card = await cardFor('arclight pistol');
  assert.deepEqual(card.prices.map((p) => [p.label, p.price, p.place, p.updatedAt]), [['Shops pay', 430, 'Orison', NOW - 54 * DAY], ['New', 778, 'HUR-L1', NOW - DAY]]);
  assert.deepEqual([card.label, card.go], ['Where to sell it', { screen: 'sell', params: { tab: 'worth', id: card.id } }]);
  assert.deepEqual(card.more.map((m) => [m.label, m.go.screen]), [['Where to buy it', 'gear']]);
});
test('what no shop buys says so, and leads to where it can be bought', async () => {
  const card = await cardFor('stirling helmet');
  assert.deepEqual([card.lines, card.label, card.more.map((m) => m.label)], [['No sell reports'], 'Where to buy it', ['Open it']]);
  const old = await cardFor('item fabricator');
  assert.deepEqual(old.prices.map((p) => [p.label, p.price, p.updatedAt]), [['Last report', 35980, NOW - 105 * DAY]]);
  assert.deepEqual(old.lines, []);
});
test('an ore shows both of its prices, and its other side is not listed again', async () => {
  const { card, rows } = await api.find('quantanium');
  assert.equal(card.sub, 'Cargo, legendary ore');
  assert.deepEqual(card.prices.map((p) => [p.label, p.price, p.place, p.per]), [['Refined', 170000, 'Orison', 'SCU'], ['Raw', 55000, 'HUR-L1', 'SCU']]);
  assert.deepEqual([card.label, ...card.more.map((m) => m.label)], ['Where to sell it', 'Where to find it', 'Raw or refined?']);
  assert.deepEqual(rows.map((r) => [r.group, r.name, r.sub]), [
    ['Things', 'Quantainium Water Bottle', 'personal weapon'], ['Trades with Wikelo', 'Want Polaris? Need something special.', 'asks for 24 SCU'], ['Jobs', 'Procure Refined Quantainium', null], ['Help', 'What is Quantainium?', null],
  ]);
  assert.equal(rows[0].label, 'No sell reports');
});
test('search and page name the same shop', async () => {
  for (const typed of ['quantainium', 'agricium', 'arclight pistol', 'karna', 'compboard']) {
    const card = await cardFor(typed);
    const { best, buy } = api.worth(card.id);
    assert.deepEqual([card.prices[0].price, card.prices[0].place, card.prices[0].updatedAt], [best.price, best.short, best.updatedAt], typed);
    const costs = card.prices.find((p) => ['New', 'Costs'].includes(p.label));
    if (costs) assert.deepEqual([costs.price, costs.place], [buy.pick.price, buy.pick.short], typed);
  }
  const { rows } = await api.find('karna rifle');
  for (const r of rows.filter((x) => x.group === 'Things')) assert.equal(r.price, api.worth(r.id).best.price, r.name);
});
test('a slip leads to what was meant, and says what was typed', async () => {
  const card = await cardFor('Lorvile');
  assert.deepEqual([card.name, card.near, card.slip], ['Lorville', true, 'You typed "Lorvile"']);
  const sure = await cardFor('Lorville');
  assert.deepEqual([sure.near, sure.slip], [false, null]);
  assert.deepEqual((await cardFor('sell quantanium')).slip, 'You typed "sell quantanium"');
  const wrongLetter = await cardFor('compboerd');
  assert.deepEqual([wrongLetter.name, wrongLetter.near], ['Compboard', true]);
});
test('special versions, magazines and shirts do not hide the plain thing', async () => {
  const { card, rows } = await api.find('scalpel');
  assert.equal(card.name, 'Scalpel Sniper Rifle');
  assert.deepEqual(names({ rows }, 'Things'), ['Scalpel "Permafrost" Sniper Rifle', 'Scalpel Sniper Rifle Magazine (12 Cap)']);
});
test('a ship says what it costs and where it can be rented, the own one leads to its own page', async () => {
  const red = await cardFor('cutlass red');
  assert.deepEqual([red.sub, red.prices.map((p) => [p.label, p.price, p.place]), red.lines], ['Medical ship, 12 SCU', [['Costs', 2714800, 'HUR-L1']], []]);
  assert.deepEqual([red.go, red.more.map((m) => [m.label, m.go.screen, m.go.params.buy])], [{ screen: 'ships', params: { id: RED } }, [['Where to rent it', 'way', { id: RED, rent: true }]]]);
  const own = await cardFor('cutlass black');
  assert.deepEqual([own.lines, own.go.screen], [['Your ship'], 'myship']);
  assert.equal((await cardFor('polaris')).lines[0], 'No shop is known to sell it.');
});

// --- Places, companies, goals ---
test('a place asks what can be sold there, and a place without shops only opens', async () => {
  const card = await cardFor('norgaard');
  assert.deepEqual([card.sub, card.label, card.go], ['Outpost on Aberdeen, Hurston', 'What can I sell here?', { screen: 'sell', params: { tab: 'have', place: card.id } }]);
  assert.deepEqual(card.more, [{ label: 'Open this place', go: { screen: 'places', params: { tab: 'place', id: card.id } } }]);
  const jail = await cardFor('klescher rehabilitation facility');
  assert.deepEqual([jail.label, jail.more], ['Open this place', []]);
});
test('a moon or a planet leads to all that is there', async () => {
  const { card, rows } = await api.find('yela');
  assert.deepEqual([card.kind, card.name, card.sub, card.lines], ['body', 'Yela', 'Moon of Crusader, Stanton', ['2 places are there, 1 of them with a shop.']]);
  assert.deepEqual([card.go, card.more], [{ screen: 'places', params: { tab: 'list', q: 'Yela' } }, [{ label: 'What to mine there', go: { screen: 'mine', params: { tab: 'places', system: 'Stanton', id: 'y' } } }]]);
  assert.deepEqual(names({ rows }, 'Places'), ['Shady Glen', 'Deakins'], 'the one with a shop first');
  assert.equal((await cardFor('crusader')).sub, 'Planet in Stanton');
  assert.deepEqual([(await cardFor('yella')).name, (await cardFor('yella')).slip], ['Yela', 'You typed "yella"']);
});
test('of two gates with the same name the one in your own star system is meant', async () => {
  const { card, rows } = await api.find('pyro gateway');
  assert.deepEqual([card.name, card.sub, names({ rows }, 'Places')], ['Pyro Gateway (Stanton)', 'Station in Stanton', ['Pyro Gateway (Nyx)']]);
});
test('a company says how far your points go', async () => {
  const { s, api: a } = start();
  assert.deepEqual((await a.find('intersec')).card.lines, ['Your rank there is not known yet.']);
  a.setRep(a.repTracks().find((t) => t.faction === 'InterSec Defense Solutions').id, 300);
  const { card } = await s.api.find('intersec');
  assert.deepEqual([card.lines, card.go.params.tab, card.more.map((m) => m.label)], [['You have 300 points. 50 more make you Jr. Contractor.'], 'rank', ['Its jobs']]);
  assert.equal((await a.find('rank intersec')).card.name, 'InterSec Defense Solutions');
});
test('a goal is found by its name', async () => {
  const [goal] = api.goals().builtIn;
  const card = await cardFor(goal.title);
  assert.deepEqual([card.kind, card.go], ['goal', { screen: 'progress', params: { tab: 'goal', id: goal.id } }]);
});

// --- Two things in one question ---
test('what to do and with what', async () => {
  assert.deepEqual((await cardFor('sell quantainium')).prices.map((p) => p.label), ['Refined', 'Raw']);
  const buy = await cardFor('buy foxfire');
  assert.deepEqual([buy.name, buy.prices.map((p) => [p.label, p.price]), buy.go.screen], ['Buy FoxFire', [['New', 115500]], 'gear']);
  const craft = await cardFor('blueprint foxfire');
  assert.deepEqual([craft.go, craft.lines], [{ screen: 'blueprints', params: { id: 'bp-fox' } }, ['You do not have the blueprint yet.']]);
  assert.deepEqual((await cardFor('rent cutlass red')).prices.map((p) => [p.label, p.price, p.place]), [['A day costs', 50000, 'ARC-L1']]);
  assert.deepEqual((await cardFor('buy a cutlass red')).go.params.buy, { id: RED });
  assert.deepEqual((await cardFor('refine agricium')).go, { screen: 'mine', params: { tab: 'refine', key: 'agricium' } });
  assert.deepEqual((await cardFor('mine agricium')).go, { screen: 'mine', params: { tab: 'ore', id: 'agricium' } });
  assert.deepEqual((await cardFor('agricium trade')).go, { screen: 'sell', params: { tab: 'runs', id: 'commodity|agricium' } });
  assert.equal((await cardFor('price arclight pistol')).prices.length, 2, 'whoever asks for the price wants to know both');
  assert.equal((await cardFor('key landing gear')).kind, 'key');
});
test('an "I", an "A" or an "and" that is part of the name is no filler word', async () => {
  const w = world(); const lasers = ['Helix I Mining Laser', 'Helix II Mining Laser', 'Aurora MK I Green and Gold Livery', 'Aurora MK II Green and Gold Livery'].flatMap((name) => [gear(name, 'arc', { buy: 900 }), gear(name, 'cru', { sell: 400 })]);
  const hulls = ['Hull A', 'Hull B'].map((name, i) => ({ uuid: `hull-${i}`, name, id: 90 + i }));
  const { api: its } = market({ ...w, things: [...w.things, ...lasers], more: { ...w.more,
    uexVehicles: [...w.more.uexVehicles, ...hulls.map(({ uuid, name, id }) => ({ id, name, name_full: `MISC ${name}`, uuid, scu: 64, pad_type: 'M' }))], wikiVehicles: [...w.more.wikiVehicles, ...hulls.map(({ uuid, name }) => ({ uuid, name, slug: uuid, maker: 'MISC', cargo: 64, role: 'Light Freight', status: 'flight-ready' }))],
    uexVehicleRent: [...w.more.uexVehicleRent, ...hulls.map(({ id }) => ({ id_vehicle: id, id_terminal: idOf.arc, price_rent: 30000 + id, date_modified: NOW / 1000 - 86400 }))],
  } });
  const called = async (text) => (await its.find(text)).card?.name ?? null;
  for (const [typed, name] of [
    ['Helix I Mining Laser', 'Helix I Mining Laser'], ['buy Helix I Mining Laser', 'Buy Helix I Mining Laser'], ['sell Helix I Mining Laser', 'Sell Helix I Mining Laser'], ['price of Helix I Mining Laser', 'Helix I Mining Laser'], ['where can I buy the Helix I Mining Laser?', 'Buy Helix I Mining Laser'],
    ['buy Helix II Mining Laser', 'Buy Helix II Mining Laser'], ['buy Aurora MK I Green and Gold Livery', 'Buy Aurora MK I Green and Gold Livery'], ['where do I buy an Aurora MK I green and gold livery', 'Buy Aurora MK I Green and Gold Livery'], ['hull a', 'Hull A'], ['rent hull a', 'Rent Hull A'], ['where do I rent a hull a', 'Rent Hull A'], ['rent a hull b', 'Rent Hull B'],
  ]) assert.equal(await called(typed), name, typed);
});
test('the raw side of a metal has many names', async () => {
  for (const typed of ['raw agricium', 'agricium raw', 'agricium ore', 'Agricium (Ore)']) assert.equal((await cardFor(typed)).name, 'Agricium (Ore)', typed);
  assert.equal((await cardFor('refined agricium')).name, 'Agricium');
  assert.equal((await cardFor('sell raw quantainium')).name, 'Sell Quantainium (Raw)');
});
test('"who sells" means to buy, "who buys" to sell', async () => {
  assert.equal((await cardFor('who sells the FoxFire?')).name, 'Buy FoxFire');
  assert.equal((await cardFor('who buys quantainium')).name, 'Sell Quantainium');
});
test('a ship for some kind of work is the one the page of ships names', async () => {
  const { card, rows } = await api.find('best mining ship');
  const { ship, offer: day } = api.shipFor({ work: 'mining' });
  assert.deepEqual([card.name, card.lines[0], card.prices.map((p) => [p.label, p.price]), card.go], ['A ship for mining', `Rent the ${ship.name}.`, [['A day costs', day.cost]], { screen: 'ships', params: { work: 'mining' } }]);
  assert.deepEqual(names({ rows }, 'Things'), ['MOLE'], 'the others stand beside it');
});
test('what stands only in names of jobs, in trades, in the law or among the keys opens that list', async () => {
  for (const [typed, name, line, go] of [
    ['operative', 'Jobs, only "operative"', 'One job has it in its name.', { screen: 'jobs', params: { tab: 'all', q: 'operative' } }], ['theft', 'Law, only "theft"', 'One law is about it.', { screen: 'help', params: { tab: 'law', q: 'theft' } }],
    ['strafe', 'Keys, only "strafe"', '2 keys have to do with it.', { screen: 'help', params: { tab: 'keys', q: 'strafe' } }], ['very hungry', 'Wikelo, only "very hungry"', 'One trade has it.', { screen: 'progress', params: { tab: 'wikelo', q: 'very hungry' } }],
  ]) { const card = await cardFor(typed); assert.deepEqual([card.name, card.lines, card.go, card.near], [name, [line], go, false], typed); }
});
test('where it is not clear which one, those that fit are listed', async () => {
  const { card, rows } = await api.find('sell karna fate scalpel');
  assert.equal(card, null);
  assert.deepEqual(rows.filter((r) => r.group === 'Things'), []);
  const { rows: ships } = await api.find('buy cutlass');
  assert.deepEqual(names({ rows: ships }, 'Things'), ['Cutlass Black', 'Cutlass Red', 'Cutlass Blue']);
});
test('a part for the ship that was named, or else for your own', async () => {
  const card = await cardFor('shield cutlass');
  assert.deepEqual(card.lines, ["5MA 'Chimalli' takes 9,600 damage before your hull is hit. Yours takes 6,912."]);
  assert.deepEqual(card.prices.map((p) => [p.label, p.price, p.place, p.here, p.updatedAt]), [['Costs', 30000, 'Area 18', true, NOW - 5 * DAY]]);
  assert.deepEqual([card.go, card.more], [{ screen: 'parts', params: { ship: CUTLASS, slot: 's1' } }, [{ label: 'Everything that fits', go: { screen: 'parts', params: { ship: CUTLASS } } }]]);
  assert.equal((await cardFor('best shield')).name, card.name);
  const other = await cardFor('gladius shield');
  assert.deepEqual([other.name, other.lines[0]], ['A better shield for the Gladius', "5MA 'Chimalli' takes 9,600 damage before the hull is hit. The one it comes with takes 6,912."]);
  assert.deepEqual((await cardFor('laser canon')).lines, ['No shop has a better one without a drawback.']);
});
test('what stands in the way of a better part is said', async () => {
  const { api: a } = start();
  const line = async (more, text = 'best shield') => { a.shipPlan = async () => ({ ...plan(null), ...more }); return (await a.find(text)).card.lines[0]; };
  assert.equal(await line({}), 'Shops have better ones, but they cost more than you have.');
  assert.equal(await line({ rented: true }), 'A rented ship keeps the parts it came with.');
  assert.equal(await line({ groups: [], error: 'offline' }), 'Its parts are known once this ship was opened with the wiki in reach.');
  const [shield, ...rest] = plan(null).groups;
  assert.equal(await line({ groups: [{ ...shield, better: 0 }, ...rest], also: [{ ...CHIMALLI, slots: [shield.slots[0]], metric: { key: 'regen', label: 'Regen', value: 2860, stock: 2470, unit: '/s' }, offer }] }), "5MA 'Chimalli' is as good as yours in what counts most, and better in something else.");
  assert.deepEqual((({ id, name, prices }) => [id, name, prices[0].price])((await a.find('best shield')).card), ['chimalli', 'A better shield for your Cutlass Black', 30000]);
  a.shipPlan = async () => null;
  assert.equal((await a.find('best shield')).card.label, 'Everything that fits');
});
test('while Guide me is on the search names the shop of the own star system, as the page behind it does, unless it is told to look everywhere', async () => {
  const at = (rows) => rows.map(([id_vehicle, key, n]) => ({ id_vehicle, id_terminal: idOf[key], price_buy: n, price_rent: n, date_modified: (NOW - DAY) / 1000 }));
  const { api: a } = start({ more: { uexVehicleBuy: at([[53, 'hur', 2262330], [53, 'ruin', 1000000]]), uexVehicleRent: at([[53, 'arc', 50000], [53, 'ash', 1000]]) } });
  const ask = async (text, o) => { const { card } = await a.find(text, o); return [card.prices[0].price, card.prices[0].system, card.guided]; };
  const row = async (o) => (await a.find('light fighter', o)).rows.find((r) => r.id === GLADIUS).price;
  assert.deepEqual([await ask('gladius'), await ask('rent gladius'), await row()], [[1000000, 'Pyro', null], [1000, 'Pyro', null], 1000000]);
  a.coachSet({ on: true, asked: true });
  assert.deepEqual([await ask('gladius'), await ask('buy gladius'), await ask('rent gladius'), await row()], [[2262330, 'Stanton', 'Stanton'], [2262330, 'Stanton', 'Stanton'], [50000, 'Stanton', 'Stanton'], 2262330]);
  assert.deepEqual([a.ship(GLADIUS).buyPick.price, a.ship(GLADIUS).rentPick.price], [2262330, 50000], 'the page of the ship says the same');
  assert.deepEqual([await ask('gladius', { guided: false }), await row({ guided: false })], [[1000000, 'Pyro', null], 1000000]);
  assert.equal((await a.find('fox fire')).card.guided, null, 'nothing to say where the answer is the same');
  const parts = [];
  a.shipPlan = async (id, o) => { parts.push(o); return { ...plan({ ...CHIMALLI, offer }), guided: 'Stanton' }; };
  assert.deepEqual([(await a.find('best shield')).card.guided, (await a.find('best shield', { guided: false })).card.guided, parts.map((o) => o.guided)], ['Stanton', 'Stanton', [undefined, false]], 'for a part the plan of the ship is asked');
  a.worth = (id, o) => ({ best: { price: 5, place: AT.tdd, system: 'Stanton', updatedAt: NOW }, guided: o?.guided === false ? null : 'Stanton' });
  assert.deepEqual([await ask('compboard'), await ask('compboard', { guided: false })], [[5, 'Stanton', 'Stanton'], [5, 'Stanton', null]], 'for all else worth()');
});
test('the search asks the wiki about no ship: its parts are known once its page was opened', async () => {
  const { s: { api: a }, calls } = yard();
  const { card } = await a.find('best shield');
  assert.deepEqual([calls, card.lines, card.go], [[], ['Its parts are known once this ship was opened with the wiki in reach.'], { screen: 'parts', params: { ship: 's-Cutlass' } }]);
  await a.shipPlan('s-Cutlass');
  assert.deepEqual([(await a.find('best shield')).card.name, calls.length], ['A better shield for your Cutlass', 1]);
});
test('without a ship a question for a part asks for the ship', async () => {
  const { api: a } = start({ ship: null });
  const { card } = await a.find('best shield');
  assert.deepEqual([card.name, card.label, card.go], ['Which ship do you fly?', 'Pick your ship', { screen: 'ships', params: { pick: true } }]);
});
test('all parts of one size stand under their card, with what they cost', async () => {
  const { card, rows } = await api.find('size 1 quantum drives');
  assert.deepEqual(card.go, { screen: 'parts', params: { kind: 'Quantum drive', size: 1 } });
  assert.deepEqual(names({ rows }, 'Things'), ['FoxFire']);
  assert.deepEqual([rows.at(0).label, rows.at(0).price, rows.at(0).go.screen], ['Costs', 115500, 'gear']);
});

// --- Pages, settings, facts, keys, help ---
test('a page says what it is for, or what is on it right now', async () => {
  assert.deepEqual((await cardFor('trade')).lines, ['Buy here, sell there: every good run for your ship and your money, with profit and stock.']);
  assert.match((await cardFor('money')).lines[0], /^\d+ ways to make money/);
  const { api: a } = start();
  assert.equal((await a.find('notes')).card.lines[0], 'What you want to remember for next time.');
  a.setNotes('\n  Take the box to Orison\nand more');
  assert.equal((await a.find('notes')).card.lines[0], 'Take the box to Orison');
});
test('a setting can be changed right in its answer', async () => {
  const { api: a } = start();
  assert.deepEqual((await a.find('panel')).card.setting, { key: 'hover', value: true });
  a.setSettings({ hover: false, letters: 1.25 });
  assert.equal((await a.find('panel')).card.setting.value, false);
  assert.deepEqual((await a.find('letter size')).card.setting, { key: 'letters', value: 1.25 });
  assert.equal((await a.find('step card')).card.setting.key, 'strip');
  assert.deepEqual([(await a.find('letters')).card.label, (await a.find('letters')).card.go], ['Open Settings', { screen: 'settings', params: { tab: 'window' } }]);
});
test('the CrimeStat is a fact about the player, as soon as it is known', async () => {
  const { api: a } = start();
  const ask = async () => { const { card } = await a.find('wanted'); return [card.name, card.crime.value, card.label]; };
  assert.deepEqual(await ask(), ['CrimeStat', null, 'What is a crime?']);
  a.setCrime(0);
  assert.deepEqual(await ask(), ['No CrimeStat', 0, 'What is a crime?']);
  a.setCrime(2);
  assert.deepEqual(await ask(), ['You are wanted: CrimeStat 2', 2, 'How to lose it']);
});
test('the state of the game servers comes with the time it was looked up, and nobody waits long for it', async () => {
  const status = { ok: true, summary: 'Operational', systems: [], at: NOW };
  const { api: a } = start({ net: { fetchStatus: async () => ({ ok: true, summary: 'Operational', systems: [] }) } });
  assert.equal((await a.find('servers')).card.name, 'All game servers are up');
  a.serverStatus = async () => ({ ...status, ok: false, summary: 'Partial outage' });
  assert.deepEqual([(await a.find('is the game down')).card.name, (await a.find('servers')).card.at], ['Partial outage', NOW]);
  a.serverStatus = () => new Promise(() => {});
  const began = performance.now();
  assert.equal((await a.find('servers')).card.name, 'Game servers');
  assert.ok(performance.now() - began < 5000);
});
test('a key comes with how it is pressed', async () => {
  const card = await cardFor('landing gear');
  assert.deepEqual([card.kind, card.lines.length, card.go], ['key', 1, { screen: 'help', params: { tab: 'keys' } }]);
  assert.ok(card.keys.length);
});
test('a fix and an answer begin with their first two steps', async () => {
  const fix = await cardFor("can't take off");
  assert.deepEqual([fix.kind, fix.lines.length, fix.label], ['fix', 2, 'All steps']);
  assert.deepEqual(fix.go, { screen: 'help', params: { tab: 'answer', id: fix.id } });
  assert.equal((await cardFor('how do i land')).kind, 'answer');
});
test('a word of the game is explained where nothing else is called so', async () => {
  for (const [typed, name] of [['shard', 'Shard'], ['melt', 'Melt'], ['what is quantainium', 'Quantainium'], ["What's a hab?", 'Hab'], ['pyro', 'Pyro']]) {
    const card = await cardFor(typed);
    assert.deepEqual([card.kind, card.rule, card.name, card.lines.length], ['word', 8, name, 1], typed);
  }
  assert.equal((await cardFor('hab')).kind, 'answer', 'what to do says more than what it is');
  assert.deepEqual(names(await api.find('hab'), 'Help'), ['What is Hab?']);
});
test('the whole title of an answer leads to it, even where a page has the same words as a name', async () => {
  const { card, rows } = await api.find('How do I sell cargo?');
  assert.deepEqual([card.kind, card.name, rows[0].name], ['answer', 'How do I sell cargo?', 'Sell what I have']);
  assert.equal((await cardFor('sell cargo')).name, 'Sell what I have');
  assert.equal((await cardFor('take a job')).name, 'How do I take a job?', 'and no job with "take" in its name');
});

// --- What stands beside the answer ---
test('at most eight rows, each group with its share, and none of them twice', async () => {
  const { rows, total } = await api.find('quantum');
  assert.ok(rows.length <= 8 && total >= rows.length);
  const order = ['Pages and settings', 'Things', 'Places', 'Trades with Wikelo', 'Companies', 'Goals', 'Jobs', 'Help'];
  const at = rows.map((r) => order.indexOf(r.group));
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  for (const r of rows) assert.ok(r.go?.screen, r.name);
  const { card, rows: beside } = await api.find('karna rifle');
  assert.ok(!beside.some((r) => r.id === card.id));
});
test('a name counts where one of its words begins like that, not in the middle of a word', async () => {
  const { rows } = await api.find('light');
  assert.ok(!names({ rows }, 'Things').some((name) => /Arclight/.test(name)), names({ rows }).join(', '));
  assert.deepEqual(names(await api.find('clight'), 'Things')[0]?.startsWith('Arclight'), true, 'but it is better than nothing');
});
test('a trade of Wikelo is a job too, and still listed once', async () => {
  const { rows } = await api.find('want polaris');
  assert.equal(rows.filter((r) => r.name === 'Want Polaris? Need something special.').length, 1);
});
test('everything with the word, group by group, with both prices of each thing', async () => {
  const { card, groups } = await api.find('cutlass', { all: true });
  assert.equal(card, null);
  const [things] = groups;
  assert.deepEqual([things.group, things.total, things.rows.length], ['Things', 3, 3]);
  assert.deepEqual(things.rows.map((r) => [r.name, r.kind, r.costs.price ?? null, r.costs.label]), [['Cutlass Black', 'ship', 2010960, 'Costs'], ['Cutlass Red', 'ship', 2714800, 'Costs'], ['Cutlass Blue', 'ship', null, 'Not sold in shops']]);
  const { groups: many } = await api.find('quantanium', { all: true });
  for (const g of many) assert.ok(g.total >= g.rows.length && g.rows.every((r) => r.group === g.group), g.group);
  assert.deepEqual(many.find((g) => g.group === 'Jobs').more, { screen: 'jobs', params: { tab: 'all', q: 'quantainium' } });
  assert.deepEqual((await api.find('', { all: true })).groups, []);
});
test('one kind of things alone has its own number and its own first rows', async () => {
  const w = world(); const { api: full } = market({ ...w, prices: [...w.prices, price('Agricium Dust', 'arc', { buy: 70, stock: 5 }), price('Agricium Dust', 'hur', { sell: 90 })], things: [...w.things, gear('Agricium Ring', 'arc', { buy: 9 }), ...Array.from({ length: 90 }, (_, i) => gear(`Cutlass Cap ${i + 1}`, 'arc', { buy: 9 }))] });
  const kinds = async (kind) => { const got = await full.find('cutlass', { all: true, ...(kind && { kind }) }); const things = got.groups.find((g) => g.group === 'Things'); return [got.kind ?? null, things?.total ?? 0, things?.rows.length ?? 0, got.groups.length > 1]; };
  assert.deepEqual([await kinds(), await kinds('ships'), await kinds('gear'), await kinds('cargo')], [[null, 93, 80, false], ['ships', 3, 3, false], ['gear', 90, 80, false], ['cargo', 0, 0, false]]);
  for (const odd of ['toString', 'Things', 7]) assert.deepEqual(await kinds(odd), await kinds(), `there is no kind ${odd}`);
  const [every, one] = [await full.find('quantainium', { all: true }), await full.find('quantainium', { all: true, kind: 'gear' })];
  assert.deepEqual([every.groups.length > 1, one.groups.map((g) => g.group), one.card], [true, ['Things'], every.card], 'the other groups stay away, and the sure answer is the same');
  const dust = (await full.find('agricium', { all: true, kind: 'cargo' })).groups[0].rows.find((r) => r.name === 'Agricium Dust');
  assert.deepEqual([dust.costs.price, dust.costs.per, dust.sells.price, dust.sells.per], [70, 'SCU', 90, 'SCU'], 'what cargo costs is said for a box of one size, like what it brings');
});
test('where something is to be sold, things come before pages and ships stay out', async () => {
  const { rows } = await api.find('scan', { sell: true });
  assert.deepEqual(names(await api.find('cutlass', { sell: true })), []);
  assert.ok(rows.every((r) => r.kind !== 'ship'));
  const lamp = await api.find('hangar', { sell: true });
  assert.deepEqual([lamp.rows[0].group, lamp.rows[1].group], ['Things', 'Pages and settings']);
  assert.equal((await api.find('hangar')).rows[0].group, 'Pages and settings');
});
test('the list of things to sell has an ore with both its sides, and with each what it brings', () => {
  const hits = api.search('quantainium', { sell: true, limit: 8 });
  assert.deepEqual(hits.slice(0, 2).map((h) => [h.name, h.tag, h.best.price]), [['Quantainium', 'refined', 170000], ['Quantainium (Raw)', 'raw ore', 55000]]);
  assert.deepEqual(api.search('agricium (ore)', { sell: true, limit: 2 }).map((h) => h.tag), ['raw ore', 'refined']);
  assert.deepEqual(api.search('foxfire', { sell: true }).map((h) => [h.tag, h.best]), [['size 1', null]]);
  assert.equal(api.search('widow', { sell: true })[0].tag, 'illegal');
  assert.deepEqual(api.search('cutlass', { sell: true }), []);
  assert.ok(api.search('cutlass').length === 3 && !('best' in api.search('cutlass')[0]), 'the search of today stays as it is');
  assert.equal(api.search('quantanium', { sell: true })[0].near, true);
});

// --- Whole questions, as somebody types them on the first evening. The title of the card stands for the way to it ---
// Things that share no more than a word with a question. Without them this small world would be too kind.
const LOOKALIKES = ['Why Not? Flight Helmet', 'RangeFinder Jacket Gunmetal', 'Lost Plague Helmet Red', 'Lost Plague Helmet Biohazard Blue', 'Cold Snap Shirt', 'Cold Front Jacket', 'Invictus Flyby Hat', 'Ship Ammunition', 'Ready-Up Helmet', 'Shooting Star Helmet', 'Get Up Coffee (Milk)', 'Moving Target Shirt', 'Fresh Food', 'Healer Shirt', "Ma's Ready to Eat Traveler's Day Dinner"].map((name) => gear(name, 'arc', { buy: 9, sell: 3 }));
const PLANS = [['Panther', 'Ship gun'], ['Badger', 'Ship gun'], ['Morozov Helmet', 'Helmet'], ['Aril Helmet', 'Helmet']].map(([name, type]) => ({ uuid: `bp-${name}`, outputUuid: null, name, seconds: 60, time: '1 minute', isDefault: false, missionCount: 1, type, ingredients: [] }));
const evening = (() => { const w = world(); return market({ ...w, things: [...w.things, ...LOOKALIKES], more: { ...w.more, wikiBlueprints: [...w.more.wikiBlueprints, ...PLANS] } }); })();
evening.api.setSettings({ at: { place: AT.tdd, name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW }, shipId: CUTLASS, scu: 46 });
const ASKED = {
  // the help has the answer, and pages, keys and things only share a word with it
  travel: 'How do I fly far away with the quantum drive?',
  'how to grind rep': 'Ranks', 'where is my ship': 'My ship is gone', 'Where is my ship?': 'My ship is gone', "can't find my ship": 'My ship is gone', 'how do i get my ship': 'How do I call my ship?', "why can't i sell": "The shop won't buy my goods", 'why cant i land': "I don't get permission to land",
  "why can't i take this job": "I can't accept a job", "why won't my ship start": "My ship won't start or take off", 'my ship wont start': "My ship won't start or take off", 'why cant i fly': 'How do I take off?', 'how do i fly': 'How do I take off?',
  'how do i heal': 'How do I heal myself?', 'im bleeding': "I'm hurt or bleeding", 'im lost': "I'm lost in the city", 'where is the spaceport': "I'm lost in the city", "i can't move": 'How do I get up, walk and use things?', 'cant move': 'How do I get up, walk and use things?', 'stuck in a wall': "I'm stuck in a wall or in the ground", 'how do i travel': 'How do I fly far away with the quantum drive?', "ship won't start": "My ship won't start or take off", "can't aim": "My injury won't go away", "i'm down": "I'm knocked out and can't get up",
  'my game crashed': 'The game crashes or closes by itself', 'where is my money': 'My money is missing', 'my ship exploded': 'My ship was destroyed', 'how do i reload': 'How do I reload my weapon?', 'how do i refuel': 'How do I refuel, repair and reload my ship?', 'how do i repair my ship': 'How do I refuel, repair and reload my ship?',
  'how do i use the tractor beam': 'How do I move boxes with a tractor beam?', 'how do i move boxes': 'How do I move boxes with a tractor beam?', 'how do i put on armor': 'How do I use my inventory and put on armor?', 'how do i eat': "I'm hungry or thirsty", 'how do i join a friend': 'How do I add a friend and make a party?',
  'how do i get rid of crimestat': 'How do I clear my name after a crime?', 'how do i talk to people': 'How do I talk to other players?', 'where do i spawn': 'How do I choose where I wake up after I die?', 'where is my body': 'My things are gone after I died', 'how do i get out of my ship': 'How do I get up, walk and use things?',
  'how do i get to pyro': 'How do I fly to another star system?', 'how do i use quantum travel': 'How do I fly far away with the quantum drive?', 'how do i upgrade my ship': "How do I change my ship's weapons and parts?", 'how do i get blueprints': 'How do I get a blueprint?', 'how do i buy a ship': 'How do I buy a ship with game money?',
  'how does insurance work': 'How ship insurance works now', 'what does scu mean': 'SCU',
  // a page is the answer, however it is asked
  'how do i make money': 'Ways to earn', 'best way to earn money': 'Ways to earn', 'fastest way to make money': 'Ways to earn', 'i need money': 'Ways to earn', 'i have no money': 'Ways to earn', 'what do i do now': 'Home', 'what should i do next': 'Home', 'how do i play': 'Guide me',
  'where can i mine': 'Places to mine', 'how do i mine': 'Start', 'what can i mine': 'Ores', 'where do i sell': 'Sell what I have', 'what can i sell here': 'Sell what I have', 'who buys weapons': 'Sell what I have', 'where can i buy a gun': 'Gear', 'where do i buy food': 'Medicine and food', 'where can i buy a helmet': 'Gear',
  'how do i level up': 'Ranks', 'best way to get rep': 'Ranks', 'how much money do i have': 'About you', 'what is my balance': 'About you', 'where is my stuff': 'Where I left things', 'is the server down': 'Game servers', 'when does the hangar open': 'Executive Hangar', 'how do i get into the executive hangar': 'Executive Hangar',
  'how do i connect to the game': 'Connect to the game', 'how do i make the letters bigger': 'Letter size', 'how do i turn off the panel': 'Show the panel by itself', 'how do i set a timer': 'Timers', 'how does this helper work': 'About the helper',
  // where something is to be had: the page that lists it, and how it is done: the steps
  'where do i buy armor': 'Gear', 'how do i buy armor': 'How do I buy something in a shop?', 'where can i rent a ship': 'Ships, for rent', 'how do i rent a ship': 'How do I rent a ship?', 'where can i refine': 'Refine', 'how do i refine ore': 'How do I refine ore?',
  'how do i change ships': 'How do I call my ship?', 'where do i store my stuff': 'How do I store my things and move them somewhere else?', 'how do i make a gun': 'Blueprints, only "gun"', 'craft a helmet': 'Blueprints, only "helmet"', 'how much cargo space do i have': 'My ship',
  // a wish is a question too
  'i want to mine': 'Start', 'i want to buy a ship': 'How do I buy a ship with game money?', "i'd like to go to pyro": 'How do I fly to another star system?', 'show me how to land': 'How do I land?', 'help me find my ship': 'My ship is gone',
  // no question, but more than one word, and nothing is called so
  'ship blew up': 'How do I get my ship back after it was destroyed?', 'get my ship back': 'My ship was destroyed', 'ship far away': 'My ship is in another place', 'start my ship': 'How do I take off?', 'weapons locked': "My weapon won't come out or won't shoot", 'use blueprint': 'How do I read a blueprint and make something?', 'too heavy': "My ship won't start or take off", 'get up': 'How do I get up, walk and use things?', 'first job': 'How do I take a job?', refuel: 'How do I refuel, repair and reload my ship?',
  // a key
  'how do i lower the landing gear': 'Landing gear down or up', 'how do i scan': 'How do I scan something?', 
  // the words are the name of something
  'where is lorville': 'Lorville', 'where do i sell quantainium': 'Sell Quantainium', 'how much is a cutlass black': 'Cutlass Black', 'where can i buy a medpen': 'Buy MedPen (Hemozal)', 'where can i find a medpen': 'MedPen (Hemozal)', 'how do i kill the worm': 'Kill the worm (Apex Valakkar)',
};
test('a question gets its answer first, and not a page or a thing that shares a word with it', async () => {
  const wrong = [];
  for (const [typed, name] of Object.entries(ASKED)) { const { card } = await evening.api.find(typed); if (card?.name.replace(/^No CrimeStat$/, 'CrimeStat') !== name) wrong.push(`${typed}: ${card ? `${card.name} (${card.rule})` : 'nothing'} instead of ${name}`); }
  assert.deepEqual(wrong, []);
});
test('beside the answer to a question stand other answers first, then pages, and no things that only share a word with it', async () => {
  const { rows } = await evening.api.find('where is my ship');
  assert.deepEqual([rows[0].name, rows[1].name], ['My ship', 'How do I call my ship?']);
  assert.ok(!rows.some((r) => r.group === 'Things'), names({ rows }).join(', '));
  const { groups } = await evening.api.find('where is my ship', { all: true });
  assert.equal(groups[0].group, 'Help');
  assert.ok(groups.some((g) => g.group === 'Things'), 'who wants to see them all does');
  assert.deepEqual([(await evening.api.find('where is my ship')).about, (await evening.api.find('Why can’t I sell my cargo?')).about, 'about' in (await evening.api.find('cutlass'))], ['ship', 'sell cargo', false], 'and what was looked for is said: nothing is called "where is my ship"');
  assert.equal((await evening.api.find('ship')).rows[0].group, 'Pages and settings', 'a word alone is no question');
  const lost = await evening.api.find('lost');
  assert.deepEqual([lost.card.name, names(lost, 'Things')], ["I'm lost in the city", ['Lost Plague Helmet Red', 'Lost Plague Helmet Biohazard Blue']], 'who types this has a problem, and still sees the things with the word');
  const cold = await evening.api.find('cold');
  assert.deepEqual([cold.card, cold.rows[0].name, names(cold, 'Things')], [null, "I'm too hot or too cold", ['Cold Snap Shirt', 'Cold Front Jacket']], 'where a word is a name in the help and a part of the name of a thing, nobody chooses, but the help stands first');
  const more = await evening.api.find('does insurance cost money');
  assert.deepEqual([more.card, more.rows[0].group, more.rows[0].name], [null, 'Help', 'How ship insurance works now'], 'where no answer has all the words those with the first of them are shown');
});
test('each title and each other name of the help leads to an answer that has it, typed as a question', async () => {
  const content = Object.fromEntries(['trouble', 'howto', 'words'].map((n) => [n, require(`../src/data/coach/${n}.json`)])); const wrong = [];
  for (const [title, id] of [...content.trouble.troubles.map((x) => [x.say, x.id]), ...content.howto.answers.map((x) => [x.ask, x.id])]) { const { card } = await evening.api.find(title); if (card?.id !== id) wrong.push(`${title}: ${card?.name ?? 'nothing'}`); }
  assert.deepEqual(wrong, []);
});

// --- Nothing there yet ---
test('before anything was loaded pages, settings, keys and fixes are found at once', async () => {
  const { s } = make({ data: {} });
  const got = {};
  for (const typed of ['trade', 'letter size', 'landing gear', 'my ship is gone', 'i died', 'pyro', 'quantainium', 'lorville', '7770', 'cutlass shield', 'whats new', 'wanted', 'sell quantainium', 'best shield']) got[typed] = (await s.api.find(typed)).card?.name ?? null;
  assert.deepEqual(got, {
    trade: 'Trade runs', 'letter size': 'Letter size', 'landing gear': 'How do I land?', 'my ship is gone': 'My ship is gone', 'i died': 'My things are gone after I died', pyro: 'How do I fly to another star system?', quantainium: 'Quantainium',
    lorville: 'How do I get from my room to my ship?', 7770: 'The numbers of the rocks are not loaded yet', // "No rock shows 7,770" stood here, and two rocks of Agricium do
    'cutlass shield': null, 'whats new': 'New in 5.0', wanted: 'CrimeStat', 'sell quantainium': null, 'best shield': 'Which ship do you fly?',
  });
  const { card } = await s.api.find('7,770');
  assert.deepEqual([card.lines, card.go, (await s.api.find('890')).card], [['As soon as they are, this says what 7,770 is.'], { screen: 'mine', params: { tab: 'scanner', n: 7770 } }, null]);
});
