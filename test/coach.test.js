const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const temp = require('./temp.cjs');
const path = require('node:path');
const { buildCatalog } = require('../src/data/catalog');
const { buildTracks } = require('../src/data/rep');
const { buildOres } = require('../src/data/mining');
const { buildAreas } = require('../src/data/deposits');
const { buildPlaces } = require('../src/data/places');
const { createBook } = require('../src/data/book');
const { createSettings } = require('../src/settings');
const { SIGNS, followPath, moneyLog, milestones, nextMilestone, suits, rateWays, planFor, advise, helpRows, findHelp, answerFrom, at } = require('../src/data/coach');
const { question } = require('../src/data/search');
const coachPart = require('../src/api/coach');
const youPart = require('../src/api/you');
const playerPart = require('../src/api/player');
const shopPart = require('../src/api/shop');
const nextPart = require('../src/api/next');
const others = ['gear', 'ships', 'work', 'travel', 'around', 'stash', 'trade', 'outfit'].map((name) => require(`../src/api/${name}`));
const { raw, NOW, O3, O6 } = require('./fixture.cjs');

const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const sec = (days) => Math.floor(NOW / 1000) - days * 86400;
const ids = (rows) => rows.map((r) => r.id);

// --- Content in the shape of the real files ---
const facts = { sources: [{ title: 'Star Citizen Wiki', url: 'https://starcitizen.tools/', date: '2026-12-01', patch: '5.0.0' }], sure: 'high' };
const step = (id, more = {}) => ({ id, title: `Title ${id}`, why: `Why ${id}.`, how: [`Do ${id}.`], keys: [{ action: 'Open', keys: 'F1' }], where: null, done: `It shows ${id}.`, minutes: 5, tip: null, go: null, ...facts, ...more });
const stage = (id, level, ...steps) => ({ id, name: `Stage ${id}`, goal: `You can ${id}.`, level, steps });
const STAGES = [
  stage('wake', 'new', step('bed', { where: { 'Area 18': 'Take the east lift.', Lorville: 'Take the west lift.' } }), step('lift')),
  stage('fly', 'flying', step('call'), step('land', { where: { 'New Babbage': 'Fly low.' } }), step('jump')),
  stage('work', 'earning', step('job'), step('sell')),
];
const way = (id, more = {}, needs = {}) => ({
  id, name: `Work ${id}`, kind: 'jobs', what: `What ${id} is.`, needs: { money: 0, ship: 'none', shipNames: [], rentable: null, gear: [], rank: null, ...needs }, crew: 'either', minutes: 30,
  pays: { low: 20000, high: 40000, per: 'hour', from: 'player reports', date: '2026-12-01', patch: '5.0.0' }, risk: 1, riskWhy: 'Little can go wrong.', steps: ['Go.'], mistakes: ['Being late.'], next: null, opens: [], go: null, ...facts, ...more,
});
const kit = (id, items, more = {}) => ({ id, name: `Kit ${id}`, for: 'A trip.', kinds: ['on foot'], items: items.map((i) => ({ count: 1, why: 'You need it.', must: true, instead: [], ...i })), note: null, ...facts, ...more });
const ship = (id, name, more = {}) => ({ id, name, opens: `Opens ${id}.`, kinds: ['hauling'], why: 'It is good.', rentFirst: true, crew: 'alone', after: [], ...facts, ...more });
const CONTENT = () => ({
  path: { stages: STAGES },
  money: { ways: [
    way('courier', { opens: ['haul'], next: 'Take bigger boxes.' }),
    way('haul', { kind: 'hauling', pays: { low: 50000, high: 70000, per: 'hour', from: 'player reports', date: '2026-12-01', patch: '5.0.0' }, risk: 2 }, { ship: 'cargo', shipNames: ['Cutter'], rentable: true, gear: ['LH86 Pistol', 'Nobody Sells This'] }),
    way('trade', { kind: 'trading', risk: 3 }, { money: 77000, ship: 'cargo', shipNames: ['Titan'], rentable: true }), // a load for 50,000 and the ship for a day
    way('mine', { kind: 'mining', risk: 2 }, { ship: 'mining', shipNames: ['Prospector'], rentable: true }),
    way('dig', { kind: 'mining' }),
    way('raid', { crew: 'friends', kind: 'on foot', risk: 5 }),
    way('guard', { kind: 'jobs' }, { rank: { with: 'Headhunters', name: 'Jr. Contractor' } }),
  ] },
  trouble: { troubles: [
    { id: 'no-ship', say: 'My ship is not in the hangar', also: ['ship missing', 'where is my ship'], kind: 'my ship', now: ['Go to a fleet terminal.', 'Press Retrieve.'], still: ['Claim it.'], why: 'It is stored somewhere else.', avoid: 'Store it where you sleep.', go: { screen: 'ships', params: {} }, related: ['refuel', 'scu'], ...facts },
    { id: 'stuck', say: 'I am stuck in a wall', also: [], kind: 'me', now: ['Open the chat.'], still: [], why: 'The game slipped.', avoid: null, go: null, ...facts },
  ] },
  howto: { answers: [
    { id: 'sell-armor', ask: 'How do I sell armor?', also: ['sell gear', 'get rid of loot'], kind: 'money and shops', short: 'Shops that sell armor also buy it.', steps: ['Walk to the shop.', 'Open the terminal.'], keys: [{ action: 'Use', keys: 'F' }], note: 'Helmets count too.', go: null, ...facts },
    { id: 'refuel', ask: 'How do I refuel my ship?', also: ['out of gas'], kind: 'my ship', short: 'Land on a pad and ask for fuel.', steps: ['Open the mobiGlas.', 'Pick refuel.'], keys: [], note: null, go: null, ...facts },
  ] },
  kits: {
    kits: [kit('basic', [{ name: 'LH86 Pistol', count: 2 }, { name: 'Omnisky III Cannon', instead: ['Omnisky VI Cannon', 'Nobody Sells This'] }, { name: 'Nobody Sells This' }, { name: 'Omnisky VI Cannon', must: false }]), kit('dig', [{ name: 'LH86 Pistol' }], { kinds: ['mining'] })],
    checks: [{ id: 'fuel', text: 'Fuel is full', why: 'You get home.', when: 'always', ...facts }, { id: 'grid', text: 'Boxes are on the grid', why: 'They stay put.', when: 'hauling', ...facts }, { id: 'laser', text: 'The laser is on', why: 'Rocks are hard.', when: 'mining', ...facts }],
    ships: [ship('cutter', 'Cutter'), ship('titan', 'Titan', { after: ['cutter'] }), ship('prospector', 'Prospector', { kinds: ['mining'], opens: 'Mining alone.', after: ['cutter'] }), ship('vulture', 'Vulture', { kinds: ['salvage'], after: ['prospector'] })],
    mistakes: [{ id: 'no-store', wrong: 'Leaving your ship on the pad', right: 'Store it at a terminal.', costs: 'It gets towed.', ...facts }],
  },
  words: {
    words: [{ id: 'scu', word: 'SCU', also: ['standard cargo unit'], means: 'One box of cargo.', matters: 'It says what fits in a hold.', ...facts }],
    friends: [{ id: 'party', title: 'Play with a friend', how: ['Open contacts.', 'Invite them.'], ...facts }],
    know: [{ id: 'stuck', title: 'Servers restart sometimes', text: 'Your ship is kept.', ...facts }],
  },
});

// --- A small world: ships with fresh, old and missing prices, one faction with ranks, a few jobs ---
const job = (uuid, title, more = {}) => ({
  uuid, title, description: 'Do it.', debug: null, giver: null, faction: 'Headhunters', factionUuid: 'hh', type: 'Hauling', illegal: false, shareable: true, onceOnly: false, enemyMin: null, enemyMax: null, defend: false, rewardMin: null, rewardMax: null,
  currency: 'UEC', minutes: 10, systems: ['Stanton'], hasBlueprints: false, hasPrerequisites: false, hauling: [], standing: null, minRep: null, maxRep: null, cost: 0, maxPlayers: null, cooldown: null, prison: false, failIfCriminal: false, released: true,
  reputation: [{ faction: 'Headhunters', amount: 50, scope: 'FactionReputation' }], url: null, ...more,
});
function world() {
  const r = raw(); r.uexTerminals.find((x) => x.id === 107).name = 'CenterMass - Area 18'; // as the real list writes it
  r.uexVehicles = [
    { id: 9, name: 'Gladius', name_full: 'Aegis Gladius', uuid: 'b6b59889', scu: 0, is_military: 1 }, { id: 10, name: 'Cutter', name_full: 'Drake Cutter', uuid: 'cutter', scu: 4, is_cargo: 1 },
    { id: 11, name: 'Titan', name_full: 'Aegis Avenger Titan', uuid: 'titan', scu: 8, is_cargo: 1 }, { id: 12, name: 'Prospector', name_full: 'MISC Prospector', uuid: 'prospector', scu: 0, is_mining: 1 },
    { id: 13, name: 'ROC', name_full: 'Greycat ROC', uuid: 'roc', scu: 0, is_mining: 1, is_ground_vehicle: 1 }, { id: 14, name: 'Vulture', name_full: 'Drake Vulture', uuid: 'vulture', scu: 12, is_salvage: 1 }, { id: 15, name: 'Tug', name_full: 'Tug', uuid: 'tug', scu: 2 },
  ];
  r.wikiVehicles = [
    { uuid: 'b6b59889', name: 'Gladius', slug: 'gladius', maker: 'Aegis', cargo: 0, role: 'Light Fighter', career: 'Combat' }, { uuid: 'prospector', name: 'MISC Prospector', slug: 'prospector', maker: 'MISC', cargo: 0, role: 'Light Mining', ore: 32 },
    { uuid: 'roc', name: 'ROC', slug: 'roc', maker: 'Greycat', cargo: 0, role: 'Light Mining', ore: 1.2 }, { uuid: 'golem', name: 'Golem', slug: 'golem', maker: 'Drake', cargo: 0, role: 'Starter', ore: 32 },
    { uuid: 'cutter', name: 'Cutter', slug: 'cutter', maker: 'Drake', cargo: 4, role: 'Starter / Light Freight' }, { uuid: 'titan', name: 'Titan', slug: 'titan', maker: 'Aegis', cargo: 8, role: 'Light Freight' },
    { uuid: 'vulture', name: 'Vulture', slug: 'vulture', maker: 'Drake', cargo: 12, role: 'Light Salvage' }, { uuid: 'tug', name: 'Tug', slug: 'tug', maker: null, cargo: 2, role: 'Cargo' },
  ];
  r.uexVehicleBuy = [
    { id_vehicle: 9, id_terminal: 107, price_buy: 2381400, date_modified: sec(3) }, { id_vehicle: 10, id_terminal: 107, price_buy: 600000, date_modified: sec(3) },
    { id_vehicle: 11, id_terminal: 107, price_buy: 1290000, date_modified: sec(3) }, { id_vehicle: 12, id_terminal: 107, price_buy: 2780000, date_modified: sec(3) },
  ];
  r.uexVehicleRent = [
    { id_vehicle: 10, id_terminal: 107, price_rent: 9000, date_modified: sec(3) }, { id_vehicle: 10, id_terminal: 12, price_rent: 8000, date_modified: sec(90) }, { id_vehicle: 11, id_terminal: 107, price_rent: 27000, date_modified: sec(3) },
    { id_vehicle: 12, id_terminal: 107, price_rent: 70000, date_modified: sec(90) },
  ];
  r.uexCommodities.push({ id: 4, name: 'Hadanite', kind: 'Mineral', is_illegal: 0 }, { id: 5, name: 'Janalite', kind: 'Mineral', is_illegal: 0 });
  r.uexCommodityPrices.push(
    { id_commodity: 4, id_terminal: 12, price_sell: 600000, status_sell: 2, date_modified: sec(1), commodity_name: 'Hadanite' },
    { id_commodity: 5, id_terminal: 12, price_sell: 1800000, status_sell: 2, date_modified: sec(90), commodity_name: 'Janalite' });
  r.wikiCommodities = [{ name: 'Hadanite', refined: null, tier: null, methods: ['By hand'] }, { name: 'Janalite', refined: null, tier: null, methods: ['By hand'] }];
  r.uexCities = [{ id: 1, name: 'Area 18', star_system_name: 'Stanton', planet_name: 'ArcCorp', is_available_live: 1, has_habitation: 1 }];
  r.wikiFactions = [{ uuid: 'hh', name: 'Headhunters', scope: 'FactionReputation', ranks: [{ name: 'Neutral', min: 0 }, { name: 'Jr. Contractor', min: 800 }] }];
  r.wikiMissions = [job('j1', 'Move one box'), job('j2', 'Move one box', { rewardMin: 9000 }), job('j3', 'Move ten boxes', { standing: 'Jr. Contractor', minRep: 800, rewardMin: 20000 }), job('j4', 'Closed for now', { released: false, off: true }), job('j5', 'Hunt a thief', { type: 'Bounty Hunter' })];
  return r;
}
/** The coach part on its own, with a clock that can be moved. */
function make({ content = CONTENT(), data = world(), dir = temp() } = {}) {
  let now = NOW;
  const catalog = buildCatalog(data, NOW);
  const areas = buildAreas(data.wikiPlaces ?? []);
  const m = { raw: data, catalog, areas, missions: new Map(catalog.missions.map((x) => [x.uuid, x])), ores: buildOres(data, catalog, areas), tracks: buildTracks(data.wikiFactions ?? [], catalog.missions), places: buildPlaces(data), trades: [] };
  const events = [];
  const ctx = { m, api: {}, now: () => now, emit: (name) => events.push(name), on: () => {}, book: createBook(path.join(dir, 'book.json')), settings: createSettings(path.join(dir, 'settings.json')) };
  const { api: you } = youPart(ctx);
  const { api: player } = playerPart(ctx); // its goals are part of the advice
  const { api } = coachPart(ctx, content);
  shopPart(ctx);
  Object.assign(ctx.api, you, player, api, nextPart(ctx).api, ...others.map((part) => part(ctx).api)); // the closest rank, the shops of the ships, the runs and the packing lists are worked out there
  const miss = (uuid) => ctx.you.check(m.missions.get(uuid)).miss; // what is in the way, in the words every list of jobs uses
  return { api, you, player, miss, ctx, events, dir, wait: (ms) => { now += ms; }, book: () => JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8')) };
}

// --- Where the player is ---
test('with no answers at all it asks first, and starts at the very first step', () => {
  const s = make().api.coach();
  assert.deepEqual([s.on, s.asked], [true, false]);
  assert.deepEqual(s.me, { level: null, home: null, shipId: null, shipName: null, money: null, minutes: null, crew: null, likes: [], risk: null, passed: null });
  assert.deepEqual(ids(s.levels), ['new', 'flying', 'earning', 'settled']);
  assert.deepEqual(s.homes, ['Area 18', 'Lorville', 'New Babbage']);
  assert.ok(s.kinds.length === 9 && !ids(s.kinds).includes('jobs') && !ids(s.kinds).includes('other'));
  assert.equal(s.step.id, 'bed');
  assert.deepEqual([s.step.stage, s.step.stageName, s.step.n, s.step.of], ['wake', 'Stage wake', 1, 7]);
  assert.deepEqual([s.step.way, s.step.ways], [null, { 'Area 18': 'Take the east lift.', Lorville: 'Take the west lift.' }]);
  assert.deepEqual(s.then, [{ id: 'lift', title: 'Title lift' }, { id: 'call', title: 'Title call' }, { id: 'land', title: 'Title land' }]);
  assert.deepEqual(s.stages.map((x) => [x.id, x.done, x.of, x.state]), [['wake', 0, 2, 'now'], ['fly', 0, 3, 'later'], ['work', 0, 2, 'later']]);
  assert.deepEqual([s.done, s.of, s.finished, s.log, s.reached], [0, 7, false, null, []]);
  assert.ok(s.advice.length >= 1 && s.advice.length <= 3);
});
test('a level skips the stages before it, and they count as known', () => {
  const { api } = make();
  const s = api.coachSet({ level: 'flying' });
  assert.equal(s.step.id, 'call');
  assert.deepEqual([s.step.n, s.done, s.of], [3, 2, 7]);
  assert.deepEqual(s.stages.map((x) => [x.done, x.of, x.state]), [[2, 2, 'done'], [0, 3, 'now'], [0, 2, 'later']]);
  assert.deepEqual(api.coachPath().map((x) => x.steps.map((y) => y.state)), [['known', 'known'], ['now', 'open', 'open'], ['open', 'open']]);
  assert.deepEqual(s.reached, [], 'knowing something already is no milestone');
});
test('whoever knows more than the path teaches has nothing left; without levels in the content it starts at the front', () => {
  assert.deepEqual([followPath(STAGES, { level: 'settled' }).now, followPath(STAGES, { level: 'settled' }).finished], [null, true]);
  const bare = STAGES.map(({ level, ...s }) => s);
  assert.equal(followPath(bare, { level: 'settled' }).now.step.id, 'bed');
  assert.equal(followPath(STAGES, { level: 'nonsense' }).now.step.id, 'bed');
  assert.deepEqual([followPath([], {}).now, followPath([], {}).finished, followPath([], {}).of], [null, false, 0]);
});
test('a step says which sight of the game ticks it off, and every step that has one is on the path', () => {
  const known = Object.values(SIGNS).flat();
  const { stages } = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/data/coach/path.json'), 'utf8'));
  assert.deepEqual(known.filter((id) => !stages.some((s) => s.steps.some((x) => x.id === id))), []);
  const { api } = make({ content: { ...CONTENT(), path: { stages: [stage('a', 'new', step('call-ship'), step('take-off'), step('first-jump'), step('land'), step('eat'))] } } });
  const signs = ['call-ship', 'take-off', 'first-jump', 'land', 'eat'].map((id) => { const { sign } = api.coach().step; api.coachStep(id, 'done'); return sign; });
  assert.deepEqual(signs, ['seat', 'takeoff', 'jump', 'landed', null]);
});
test('done and skip both go on, and undo brings the step back', () => {
  const { api } = make();
  assert.equal(api.coachStep('bed', 'done').step.id, 'lift');
  assert.equal(api.coachStep('lift', 'skip').step.id, 'call');
  assert.deepEqual(api.coachPath()[0].steps.map((s) => s.state), ['done', 'skipped']);
  const s = api.coach();
  assert.deepEqual([s.done, s.stages[0].done, s.stages[0].state], [1, 1, 'done'], 'a skipped step is over but not done');
  assert.equal(api.coachStep('lift', 'undo').step.id, 'lift');
  assert.deepEqual(api.coachPath()[0].steps.map((x) => x.state), ['done', 'now']);
  assert.equal(api.coachStep('bed', 'undo').step.id, 'bed');
  assert.equal(api.coachStep('bed', 'done').step.id, 'lift', 'and it goes on as before');
});
test('the step ticked or skipped last is named for an hour, however it was ticked, and not once it is taken back', (t) => {
  const { api, ctx, wait, dir } = make();
  const last = (a = api) => { const { last: x } = a.coach(); return x && [x.id, x.title, x.what, ctx.now() - x.at]; };
  assert.equal(last(), null);
  api.coachSet({ on: true, asked: true });
  api.coachStep('bed', 'done');
  assert.deepEqual(last(), ['bed', 'Title bed', 'done', 0]);
  assert.deepEqual(last(make({ dir }).api), ['bed', 'Title bed', 'done', 0], 'also after a new start of the helper');
  assert.equal(last(make({ dir, content: { ...CONTENT(), path: { stages: STAGES.slice(1) } } }).api), null, 'a step that is not on the path any more');
  wait(5 * MIN);
  api.coachStep('lift', 'skip');
  assert.deepEqual(last(), ['lift', 'Title lift', 'skip', 0]);
  api.coachStep('bed', 'undo');
  assert.equal(last()[0], 'lift', 'an older one was taken back');
  api.coachStep('lift', 'undo');
  assert.equal(last(), null);
  ctx.coach.see(['lift']);
  assert.deepEqual(last(), ['lift', 'Title lift', 'auto', 0], 'the game showed it');
  const saves = t.mock.method(fs, 'renameSync');
  ctx.coach.mark('call', 'done');
  assert.equal(saves.mock.callCount(), 1, 'the tick and this are saved as one');
  assert.deepEqual(last(), ['call', 'Title call', 'done', 0], 'the key over the game');
  wait(HOUR - 1);
  assert.equal(last()[0], 'call');
  wait(1);
  assert.equal(last(), null);
  for (const junk of ['x', { id: 'call', what: 'eaten', at: ctx.now() }, { id: 'call', what: 'done', at: 'now' }, { id: 'land', what: 'done', at: ctx.now() }]) { ctx.book.setCoach({ last: junk }); assert.equal(last(), null, JSON.stringify(junk)); }
});
test('the last tick is taken back with all that was ticked at the same moment, and the guide stands where it stood before', () => {
  const { api, ctx, dir } = make();
  api.coachSet({ asked: true });
  const stands = (a = api) => [a.coach().step.id, a.coachPath().flatMap((s) => s.steps).filter((s) => ['done', 'skipped'].includes(s.state)).map((s) => s.id).join(' ')];
  /** What the note says after `tick`, once it is seen that taking it back leaves nothing behind. */
  const back = (tick) => {
    const was = stands();
    tick();
    const { last } = api.coach();
    assert.notDeepEqual(stands(), was);
    api.coachStep(last.id, 'undo');
    assert.deepEqual([stands(), api.coach().last], [was, null], last.id);
    return [last.id, last.what, last.before];
  };
  assert.deepEqual(back(() => ctx.coach.see(['bed', 'lift', 'call'])), ['call', 'auto', 2], 'the guide stood at the first of them');
  api.coachJump('lift');
  assert.deepEqual(back(() => ctx.coach.see(['call', 'land'])), ['land', 'auto', 1], 'it stood before them');
  assert.deepEqual(back(() => api.coachStep('lift', 'done')), ['lift', 'done', 0]);
  assert.deepEqual(back(() => api.coachStep('lift', 'skip')), ['lift', 'skip', 0]);
  assert.deepEqual(back(() => api.coachStep('jump', 'done')), ['jump', 'done', 0], 'a step that lies ahead');

  ctx.coach.see(['call', 'land']);
  const next = make({ dir }).api;
  assert.equal(next.coach().last.before, 1);
  next.coachStep('land', 'undo');
  assert.deepEqual(stands(next), ['lift', ''], 'also after a new start of the helper');

  api.coachJump('sell');
  api.coachStep('land', 'undo');
  assert.deepEqual(stands(), ['sell', ''], 'where they went by themselves since, they stay');
  api.coachJump('bed');
  ctx.coach.see(['bed', 'lift', 'call']);
  assert.deepEqual([api.coachStep('lift', 'undo').step.id, api.coach().last.before], ['lift', 1], 'one of them was opened by hand: the guide goes there');
  api.coachStep('call', 'undo');
  assert.deepEqual(stands(), ['bed', '']);
  api.coachJump('sell');
  for (const id of ['call', 'lift', 'bed']) api.coachStep(id, 'undo');
  assert.deepEqual(stands(), ['sell', ''], 'a step that is open has nothing to take back, and moves nobody');
});
test('a note about the last step from before, or a damaged one, takes back that step alone', () => {
  const { api, ctx } = make();
  for (const more of [{}, { others: 'lift' }, { others: [5, null, 'nope', 'call'], from: 5 }, { others: { 0: 'lift' }, from: undefined }]) {
    api.coachJump('land');
    ctx.book.setCoach({ done: ['lift', 'call'], last: { id: 'call', what: 'auto', at: ctx.now(), ...more } });
    const { last } = api.coach();
    assert.deepEqual([last.id, last.before], ['call', 0], JSON.stringify(more));
    assert.deepEqual([api.coachStep('call', 'undo').step.id, api.coachPath().flatMap((s) => s.steps).filter((s) => s.state === 'done').map((s) => s.id)], [more.from ? 'land' : 'call', ['lift']], JSON.stringify(more));
  }
});
test('the same step ticked twice moves on once, and ticking another one does not move the current one', () => {
  const { api } = make();
  api.coachStep('bed', 'done');
  assert.equal(api.coachStep('bed', 'done').step.id, 'lift');
  assert.equal(api.coachStep('jump', 'done').step.id, 'lift');
  assert.equal(api.coach().done, 2);
});
test('jumping goes on from there, and what was left out comes at the end', () => {
  const { api } = make();
  assert.equal(api.coachJump('jump').step.id, 'jump');
  assert.deepEqual(ids(api.coach().then), ['job', 'sell', 'bed']);
  assert.equal(api.coachStep('jump', 'done').step.id, 'job');
  api.coachStep('job', 'done');
  assert.equal(api.coachStep('sell', 'done').step.id, 'bed', 'back to the first one left out');
  assert.equal(api.coachStep('sell', 'undo').step.id, 'sell');
});
test('whoever begins at a later step has those before it behind them, and is not led back to them', () => {
  const { api, dir } = make();
  api.coachSet({ on: true, asked: true, level: 'new' });
  const all = STAGES.flatMap((s) => ids(s.steps));
  const c = api.coachJump('jump', { start: true });
  assert.deepEqual([c.step.id, ids(c.then), c.done], ['jump', ['job', 'sell'], all.indexOf('jump')], 'nothing waits at the end');
  assert.deepEqual(api.coachPath().flatMap((s) => s.steps).slice(0, all.indexOf('jump')).map((s) => s.state), all.slice(0, all.indexOf('jump')).map(() => 'known'));
  assert.deepEqual([c.reached, c.stages[0].state], [[], 'done'], 'which is nothing they reached');
  const next = make({ dir }).api;
  for (const id of ['jump', 'job']) next.coachStep(id, 'done');
  assert.deepEqual([next.coachStep('sell', 'done').finished, next.coach().step], [true, null], 'also after a new start of the helper');
  assert.equal(next.coachJump('bed').step.id, 'bed', 'every one of them can still be opened');
  assert.deepEqual([next.coachSet({ level: 'new' }).step.id, next.coach().finished], ['bed', false], 'who begins anew begins at the first');
});
test('a skipped, done or known step can be picked again', () => {
  const { api } = make();
  api.coachSet({ level: 'flying' });
  api.coachStep('call', 'done');
  api.coachStep('land', 'skip');
  assert.equal(api.coachJump('land').step.id, 'land');
  assert.equal(api.coachStep('land', 'done').step.id, 'jump');
  const again = api.coachJump('call');
  assert.deepEqual([again.step.id, again.done], ['call', 4], 'reading a done step again does not undo it');
  assert.equal(api.coachStep('call', 'done').step.id, 'jump');
  assert.equal(api.coachJump('bed').step.id, 'bed');
  assert.equal(api.coachStep('bed', 'done').step.id, 'lift', 'from a known step it goes on with the next known one');
  assert.equal(api.coachStep('lift', 'done').step.id, 'jump');
});
test('the last step, and a finished path', () => {
  const { api } = make();
  const all = STAGES.flatMap((s) => ids(s.steps));
  for (const id of all.slice(0, -1)) api.coachStep(id, 'done');
  assert.deepEqual([api.coach().step.id, api.coach().then, api.coach().finished], ['sell', [], false]);
  const end = api.coachStep('sell', 'done');
  assert.deepEqual([end.step, end.then, end.finished, end.done, end.of], [null, [], true, 7, 7]);
  assert.ok(end.stages.every((s) => s.state === 'done'));
  assert.equal(api.coachStep('sell', 'undo').step.id, 'sell');
  assert.equal(api.coach().finished, false);
});
test('a step that names its jobs opens the one of the star system they start from, in the version that is the most open', () => {
  const data = world();
  const j = (uuid, system, more) => job(uuid, 'First haul', { faction: 'Covalex', systems: [system], ...more });
  data.wikiMissions.push(j('nyx', 'Nyx', { rewardMax: 90000 }), j('shut', 'Stanton', { before: [{ any: ['nyx'], count: 1, points: false }] }), j('here', 'Stanton'), j('other', 'Stanton', { faction: 'Somebody' }));
  const content = CONTENT();
  const step = content.path.stages.flatMap((s) => s.steps).find((s) => s.id === 'job');
  const names = (system) => ({ title: 'First haul', from: 'Covalex', system });
  Object.assign(step, { go: { screen: 'missions', params: { q: 'first haul' } }, jobs: [names('Nyx'), names('Stanton')] });
  const open = (go, change) => { const c = structuredClone(content); change?.(c.path.stages.flatMap((s) => s.steps).find((s) => s.id === 'job')); if (go) c.path.stages.flatMap((s) => s.steps).find((s) => s.id === 'job').go = go; const { api } = make({ content: c, data }); return api.coachJump('job').step.go; };
  assert.deepEqual(open(), { screen: 'missions', params: { id: 'here' } });
  assert.deepEqual(open(null, (s) => { s.jobs = [names('Nyx')]; }), { screen: 'missions', params: { q: 'first haul' } }, 'none there: the search');
  assert.deepEqual(open({ screen: 'missions', params: { mine: 'can', type: 'Delivery' } }, (s) => { delete s.jobs; }), { screen: 'missions', params: { mine: 'can', type: 'Delivery', system: 'Stanton' } }, 'a list of what is open shows that star system');
});
test('the way from the player\'s own starting place, however it is spelled', () => {
  const { api } = make({ content: { ...CONTENT(), path: { stages: [stage('a', 'new', step('one', { where: { Area18: 'Go left.', Lorville: 'Go right.' } }))] } } });
  assert.equal(api.coachSet({ home: 'Area 18' }).me.home, 'Area18');
  assert.equal(api.coach().step.way, 'Go left.');
  const other = make();
  other.api.coachSet({ home: 'New Babbage' });
  assert.equal(other.api.coach().step.way, null, 'no directions from there');
});
test('without a path the homes come from the cities in the data', () => {
  assert.deepEqual(make({ content: {} }).api.coach().homes, ['Area 18']);
});

// --- Answers ---
test('whoever went on without saying how well they know the game is not asked again', () => {
  const { dir, api } = make();
  const passed = () => api.coach().me.passed;
  assert.equal(passed(), null);
  for (const junk of [false, 'yes', 1]) { api.coachSet({ passed: junk }); assert.equal(passed(), null); }
  api.coachSet({ passed: true });
  assert.deepEqual([passed(), make({ dir }).api.coach().me.passed], [true, true], 'also after a new start');
  api.coachSet({ passed: null });
  assert.equal(passed(), null);
  api.coachSet({ passed: true });
  api.coachSet({ level: 'earning' });
  api.coachSet({ level: null });
  assert.equal(passed(), null, 'a level that is told takes it back');
});
test('answers are kept and junk is not', () => {
  const { api, dir } = make();
  api.coachSet({ level: 'earning', home: 'Lorville', shipId: 'cutter', money: 45000, minutes: 60, crew: 'alone', likes: ['mining', 'hauling', 'mining', 'knitting'], risk: 2 });
  api.coachSet({ level: 'boss', home: 'Mars', shipId: 'no-such-ship', money: -5, minutes: 'soon', crew: 'crowd', likes: 'mining', risk: 9, done: ['bed'], log: [], toString: 1 });
  const me = { level: 'earning', home: 'Lorville', shipId: 'cutter', shipName: 'Cutter', money: 45000, minutes: 60, crew: 'alone', likes: ['mining', 'hauling'], risk: 2, passed: null };
  assert.deepEqual(api.coach().me, me);
  assert.deepEqual(make({ dir }).api.coach().me, me, 'also after a restart');
  api.coachSet({ level: null, home: null, shipId: null, minutes: null, crew: null, likes: [], risk: null });
  assert.deepEqual(api.coach().me, { level: null, home: null, shipId: null, shipName: null, money: 45000, minutes: null, crew: null, likes: [], risk: null, passed: null });
  assert.equal(api.coachSet({ money: '80,000' }).me.money, 80000);
  for (const much of [1e99, '99999999999999999999', Infinity]) assert.equal(api.coachSet({ money: much }).me.money, 80000, 'nobody has that much');
});
test('money and ship typed in here change the rest of the app, and the other way round while nothing was answered here', () => {
  const { api, ctx, events } = make();
  ctx.settings.set({ budget: 70000, shipId: 'titan' });
  assert.deepEqual([api.coach().me.money, api.coach().me.shipName], [70000, 'Titan']);
  api.coachSet({ money: 0, shipId: 'cutter' });
  assert.deepEqual([ctx.settings.get().budget, ctx.settings.get().shipId, ctx.settings.get().scu], [0, 'cutter', 4]);
  assert.ok(events.includes('settings') && events.includes('book'), 'the window and the panel hear about it');
  ctx.settings.set({ budget: 999, shipId: 'titan' });
  assert.deepEqual([api.coach().me.money, api.coach().me.shipName], [0, 'Cutter'], 'an answer given here counts');
  api.coachSet({ shipId: 'b6b59889' });
  assert.equal(ctx.settings.get().scu, 4, 'a ship without a hold leaves the cargo space alone');
  api.coachSet({ shipId: '' });
  assert.deepEqual([api.coach().me.shipId, ctx.settings.get().shipId], [null, '']);
});
test('the money the app starts with is not an answer, and a cleared answer is gone', () => {
  const { api, ctx } = make();
  assert.equal(ctx.settings.get().budget, 50000);
  assert.equal(api.coach().me.money, null);
  api.coachSet({ money: 5000000 });
  assert.equal(api.coachSet({ money: null }).me.money, null);
  assert.equal(ctx.settings.get().budget, 50000);
  ctx.settings.set({ budget: 200000 });
  assert.equal(api.coach().me.money, 200000, 'what they want to spend stands in for it');
  assert.deepEqual([api.coachSet({ money: null }).me.money, ctx.settings.get().budget], [null, 50000], 'and goes when they empty the field');
  api.coachMoney(5000000);
  ctx.settings.set({ budget: 200000 });
  api.coachSet({ money: null });
  assert.equal(ctx.settings.get().budget, 200000, 'one they set beside an amount of money stays');
});
test('one click turns it off and on again, and neither forgets anything', () => {
  const { api } = make();
  api.coachSet({ level: 'flying', asked: true });
  const off = api.coachSet({ on: false });
  assert.deepEqual([off.on, off.asked, off.step.id], [false, true, 'call']);
  assert.equal(api.coachSet({ risk: 2 }).on, false, 'an answer does not turn it on');
  assert.equal(api.coachSet({ on: true }).on, true);
  assert.equal(make().api.coachSet({ level: 'flying' }).asked, false, 'one answer is not the end of the questions');
  for (const junk of [null, 'yes', 1]) assert.deepEqual([api.coachSet({ on: junk, asked: junk }).on, api.coach().asked], [true, true]);
});
test('a new level starts at its own stage, even after a jump', () => {
  const { api } = make();
  api.coachJump('sell');
  assert.equal(api.coachSet({ level: 'flying' }).step.id, 'call');
  api.coachJump('sell');
  assert.equal(api.coachSet({ level: 'flying', risk: 1 }).step.id, 'sell', 'the same answer again changes nothing');
});
test('a book from before the guide still works, and so does one with a broken part', () => {
  const dir = temp();
  const old = { goals: [{ id: 'g1', title: 'Mine', from: null, addedAt: 1, steps: [] }], ticks: { worm: ['a'] }, owned: ['bp1'], pins: [], rep: {}, hangar: null, notes: 'hello' };
  fs.writeFileSync(path.join(dir, 'book.json'), JSON.stringify(old));
  const { api, book } = make({ dir });
  assert.equal(api.coachStep('bed', 'done').step.id, 'lift');
  assert.deepEqual([book().notes, book().goals[0].title, book().coach.done], ['hello', 'Mine', ['bed']]);
  for (const coach of [null, 'x', { on: true }, { done: null, log: 5, likes: 'x', reached: null }]) {
    fs.writeFileSync(path.join(dir, 'book.json'), JSON.stringify({ ...old, coach }));
    assert.equal(make({ dir }).api.coachStep('bed', 'done').step.id, 'lift');
  }
});
test('a book that was damaged inside is read as far as it makes sense', () => {
  const dir = temp();
  const coach = { level: 'master', home: 'Mars', shipId: 'no-such-ship', money: 'much', minutes: -5, crew: 'cat', risk: 99, likes: [null, 7, 'mining', 'sleeping'], log: [null, 5, { at: 'x', money: 5 }, { at: NOW, money: 'x' }, { at: NOW, money: -1 }, { at: NOW, money: 700 }], reached: { 'money-100000': 'yes', goal: NOW } };
  fs.writeFileSync(path.join(dir, 'book.json'), JSON.stringify({ goals: [], coach }));
  const { api } = make({ dir });
  const s = api.coach();
  assert.deepEqual(s.me, { level: null, home: null, shipId: null, shipName: null, money: null, minutes: null, crew: null, likes: ['mining'], risk: null, passed: null });
  assert.deepEqual([s.log.list, ids(s.reached)], [[{ at: NOW, money: 700 }], ['goal']]);
  assert.equal(api.coachMoney(900).log.list.length, 2);
  api.coachPlan(); api.coachKits(); api.coachShips();
});

// --- Ways to earn ---
const rowOf = (api, id, o) => api.coachWays(o).rows.find((r) => r.id === id);
test('with no money only the work that needs none is open, and the rest says what it takes', () => {
  const { api } = make();
  api.coachSet({ money: 0 });
  const got = api.coachWays();
  assert.deepEqual(ids(got.rows.filter((r) => r.open)).sort(), ['courier', 'dig']);
  assert.deepEqual([got.total, got.openCount], [7, 2]);
  assert.deepEqual(rowOf(api, 'haul').missing, ['A ship with room for 4 SCU. The Cutter rents for 9,000 aUEC a day at CenterMass, Area 18, 9,000 more than you have']);
  assert.deepEqual(rowOf(api, 'trade').missing, ['A ship with room for 8 SCU. The Titan rents for 27,000 aUEC a day at CenterMass, Area 18. In all you need 77,000 aUEC to start, 77,000 more than you have']);
  assert.ok(got.rows.every((r) => r.open === (r.missing.length === 0)));
});
test('some money rents a ship, but not a ship and a load as well', () => {
  const { api } = make();
  api.coachSet({ money: 60000 });
  const haul = rowOf(api, 'haul');
  assert.deepEqual([haul.open, haul.missing], [true, []]);
  assert.equal(haul.fits[0], 'The Cutter rents for 9,000 aUEC a day at CenterMass, Area 18', 'the condition comes before the reasons');
  const trade = rowOf(api, 'trade');
  assert.equal(trade.open, false, '60,000 is not enough for the load and the ship');
  assert.match(trade.missing[0], /17,000 more than you have$/);
  assert.equal(rowOf(api, 'trade', { money: 76999 }).open, false);
  assert.equal(rowOf(api, 'trade', { money: 77000 }).open, true);
});
test('much money opens everything money can open', () => {
  const { api } = make();
  api.coachSet({ money: 5000000 });
  assert.deepEqual(ids(api.coachWays().rows.filter((r) => !r.open)).sort(), ['guard', 'raid'], 'a rank and friends cannot be bought');
});
test('money that was never given is not guessed', () => {
  const { api } = make();
  assert.deepEqual(rowOf(api, 'trade').missing, ['A ship with room for 8 SCU. The Titan rents for 27,000 aUEC a day at CenterMass, Area 18. In all you need 77,000 aUEC to start']);
  assert.deepEqual(rowOf(api, 'haul').missing, ['A ship with room for 4 SCU. The Cutter rents for 9,000 aUEC a day at CenterMass, Area 18']);
  api.coachSet({ shipId: 'titan' });
  assert.deepEqual(rowOf(api, 'trade').missing, ['50,000 aUEC to start with']);
  assert.deepEqual(rowOf(api, 'trade', { money: 49000 }).missing, ['1,000 aUEC more to start with']);
  assert.ok(rowOf(api, 'trade', { money: 50000 }).fits.includes('You have the 50,000 aUEC it takes to start'), 'their own ship needs no rent');
});
test('the player\'s own ship fits by name or by what the data says about it', () => {
  const { api } = make();
  api.coachSet({ money: 0, shipId: 'cutter' });
  assert.equal(rowOf(api, 'haul').open, true, 'named');
  assert.deepEqual(rowOf(api, 'haul').fits, ['Your Cutter can do it', 'Needs no money']);
  assert.equal(rowOf(api, 'mine').open, false);
  api.coachSet({ shipId: 'titan' });
  assert.equal(rowOf(api, 'haul').open, true, 'a bigger hold than the ship that is named');
  api.coachSet({ shipId: 'tug' });
  assert.equal(rowOf(api, 'haul').open, false, 'a smaller hold than the smallest ship named');
  api.coachSet({ shipId: 'golem' });
  assert.equal(rowOf(api, 'mine').open, true, 'as much room for ore');
  api.coachSet({ shipId: 'roc' });
  assert.equal(rowOf(api, 'mine').open, false, 'a ground vehicle is no ship');
});
test('fighters, salvage and medical ships are told by their role, a special ship only by its name', () => {
  const known = (id, can) => ({ id, name: id, cargo: 0, ore: 0, ground: false, fighter: false, salvage: false, medical: false, rent: null, buy: null, ...can });
  const all = { gladius: known('gladius', { fighter: true }), vulture: known('vulture', { salvage: true }), red: known('red', { medical: true }) };
  const open = (need, who, names = []) => rateWays([way('x', {}, { ship: need, shipNames: names })], { money: 0, likes: [], ship: all[who] }, { shipOf: (n) => all[n] ?? null, rankOf: () => null })[0].open;
  assert.deepEqual(['gladius', 'vulture', 'red'].map((w) => open('fighter', w)), [true, false, false]);
  assert.deepEqual(['gladius', 'vulture', 'red'].map((w) => open('salvage', w)), [false, true, false]);
  assert.deepEqual(['gladius', 'vulture', 'red'].map((w) => open('medical', w)), [false, false, true]);
  assert.deepEqual(['gladius', 'vulture', 'red'].map((w) => open('special', w, ['red'])), [false, false, true]);
  assert.equal(open('any', 'gladius'), true);
  const { api } = make();
  assert.deepEqual(['b6b59889', 'vulture', 'titan'].map((shipId) => { api.coachSet({ shipId }); return api.coachWays().rows.find((r) => r.id === 'haul').open; }), [false, true, true], 'a fighter has no hold');
  const [content, data] = [CONTENT(), world()];
  content.money.ways = [way('hunt', {}, { ship: 'fighter' })];
  const built = { uexVehicles: ['Polaris', 'Corsair'].map((name, i) => ({ id: 30 + i, name, name_full: name, uuid: name, scu: 100 })), wikiVehicles: [['Polaris', 'Corvette'], ['Corsair', 'Expedition']].map(([name, role]) => ({ uuid: name, name, slug: name, maker: 'RSI', cargo: 100, role })) };
  for (const [key, more] of Object.entries(built)) data[key].push(...more);
  const hunt = make({ content, data }).api;
  assert.deepEqual(['Polaris', 'Corsair'].map((shipId) => { hunt.coachSet({ shipId, money: 1 }); const [r] = hunt.coachWays().rows; return [r.open, r.missing]; }), [[true, []], [false, ['A ship built for fighting']]], 'a warship is one, and of the others nobody says that they have no guns');
});
test('salvage and mining go by size too, a special edition counts as its ship, and one that only shares the name does not', () => {
  const known = (name, more) => ({ id: name, name, model: name.toLowerCase(), cargo: 0, ore: 0, ground: false, ...more });
  const list = [known('Reclaimer', { salvage: true, cargo: 420 }), known('Reclaimer 2949 Edition', { salvage: true, cargo: 180 }), known('Vulture', { salvage: true, cargo: 12 }), known('Fortune', { salvage: true, cargo: 16 }), known('MOLE', { mining: true, ore: 96 }), known('MOLE Carbon Edition', { mining: true }),
    known('Golem', { mining: true, ore: 32 }), known('Golem OX', { cargo: 64 }), known('Freelancer', { cargo: 66 }), known('Freelancer MIS', { cargo: 36 }), known('Orion', { mining: true, ore: 900, concept: true })];
  const by = Object.fromEntries(list.map((x) => [x.name, x]));
  const can = (need, who, ...names) => suits(need, by[who], names.map((n) => by[n]));
  assert.deepEqual([can('salvage', 'Vulture', 'Reclaimer'), can('salvage', 'Fortune', 'Vulture'), can('salvage', 'Reclaimer 2949 Edition', 'Reclaimer')], [false, true, true], 'a small wreck cutter is no Reclaimer');
  assert.deepEqual([can('mining', 'MOLE Carbon Edition', 'MOLE'), can('mining', 'Golem', 'MOLE'), can('mining', 'Golem OX', 'Golem')], [true, false, false]);
  assert.equal(can('cargo', 'Freelancer MIS', 'Freelancer'), false, 'for cargo only the hold counts');
  assert.equal(can('mining', 'Orion', 'Golem'), false, 'nobody can fly it yet');
});
test('whoever has a smaller ship of that kind is told to get a bigger one', () => {
  const content = CONTENT();
  content.money.ways = [way('crew', {}, { ship: 'mining', shipNames: ['Prospector'], rentable: true }), way('wrecks', {}, { ship: 'salvage', shipNames: ['Reclaimer'], rentable: true })];
  const data = world();
  data.wikiVehicles.push({ uuid: 'small', name: 'Small Digger', slug: 'small', maker: null, cargo: 0, role: 'Mining', ore: 8 }, { uuid: 'reclaimer', name: 'Reclaimer', slug: 'reclaimer', maker: null, cargo: 420, role: 'Heavy Salvage' });
  const { api } = make({ content, data });
  assert.match(rowOf(api, 'crew').missing[0], /^A mining ship\./);
  api.coachSet({ shipId: 'small' });
  assert.match(rowOf(api, 'crew').missing[0], /^A bigger mining ship\./);
  api.coachSet({ shipId: 'vulture' });
  assert.match(rowOf(api, 'wrecks').missing[0], /^A bigger salvage ship\./);
});
test('room for ore is no room for boxes', () => {
  const data = world();
  data.uexVehicles.push({ id: 16, name: 'Golem', name_full: 'Drake Golem', uuid: 'golem', scu: 32, is_mining: 1 });
  const { api, ctx } = make({ data });
  const { scu } = ctx.settings.get();
  api.coachSet({ shipId: 'golem', money: 0 });
  assert.deepEqual([rowOf(api, 'haul').open, rowOf(api, 'mine').open], [false, true]);
  assert.equal(ctx.settings.get().scu, scu, 'and the trade screen is not told so either');
});
test('a ship that has to carry a vehicle is not promised to have a door for it', () => {
  const content = CONTENT();
  content.money.ways = [way('gems', { kind: 'mining' }, { money: 27000, ship: 'cargo', shipNames: ['ROC', 'Titan'], rentable: true })];
  const { api } = make({ content });
  api.coachSet({ shipId: 'vulture', money: 90000 });
  assert.equal(rowOf(api, 'gems').fits[0], 'Your Vulture has the room, if the ROC can drive into it');
  api.coachSet({ shipId: 'titan' });
  assert.equal(rowOf(api, 'gems').fits[0], 'Your Titan carries the ROC', 'the texts name it');
});
test('an old rent price is used and named as old, and no price says so', () => {
  const { api } = make();
  assert.match(rowOf(api, 'mine', { money: 100000 }).fits.join(' '), /Prospector rents for 70,000 aUEC a day .*old price/);
  assert.match(rowOf(api, 'mine', { money: 10 }).missing[0], /old price/);
  const content = CONTENT();
  content.money.ways = [way('strip', {}, { ship: 'salvage', shipNames: ['Vulture'], rentable: null }), way('never', {}, { ship: 'cargo', shipNames: ['Cutter'], rentable: false }), way('unknown', {}, { ship: 'special', shipNames: ['Nobody Flies This'] })];
  const other = make({ content }).api;
  const missing = (id) => rowOf(other, id, { money: 9e9 }).missing;
  assert.deepEqual(missing('strip'), ['A salvage ship. No shop price is known for the Vulture']);
  assert.deepEqual(missing('never'), ['A ship with room for 4 SCU. The Cutter costs 600,000 aUEC at CenterMass, Area 18, and you have that. Nobody rents it out']);
  assert.deepEqual(rowOf(other, 'never', { money: 599999 }).missing, ['A ship with room for 4 SCU. The Cutter costs 600,000 aUEC at CenterMass, Area 18, 1 more than you have. Nobody rents it out']);
  assert.deepEqual(missing('unknown'), ['A ship made for this work. No shop price is known for the Nobody Flies This']);
});
test('the money in the texts is everything it takes, so a ship of their own takes its rent off', () => {
  const content = CONTENT();
  content.money.ways = [
    way('ore', {}, { money: 27050, ship: 'cargo', shipNames: ['Titan'], rentable: true }), way('gems', { kind: 'mining' }, { money: 31250, ship: 'cargo', shipNames: ['ROC', 'Titan'], rentable: true }),
    way('fleet', {}, { money: 900000, ship: 'cargo', shipNames: ['Cutter'], rentable: false }), way('dream', {}, { money: 5000, ship: 'special', shipNames: ['Nobody Flies This'] }),
  ];
  const { api } = make({ content });
  api.coachSet({ money: 31250 });
  assert.deepEqual(rowOf(api, 'gems').fits, ['The Titan rents for 27,000 aUEC a day at CenterMass, Area 18', 'You have the 31,250 aUEC it takes to start'], 'the car is what the ship carries');
  assert.deepEqual(rowOf(api, 'gems', { money: 30000 }).missing, ['A ship with room for 8 SCU. The Titan rents for 27,000 aUEC a day at CenterMass, Area 18. In all you need 31,250 aUEC to start, 1,250 more than you have']);
  assert.deepEqual(rowOf(api, 'fleet').missing, ['A ship with room for 4 SCU. The Cutter costs 600,000 aUEC at CenterMass, Area 18. Nobody rents it out. In all you need 900,000 aUEC to start, 868,750 more than you have']);
  assert.deepEqual(rowOf(api, 'dream', { money: 1000 }).missing, ['A ship made for this work. No shop price is known for the Nobody Flies This. In all you need 5,000 aUEC to start, 4,000 more than you have']);
  api.coachSet({ shipId: 'titan', money: 0 });
  assert.deepEqual(rowOf(api, 'ore').fits, ['Your Titan can do it', 'Needs no money'], 'the texts round up a little');
  assert.deepEqual(rowOf(api, 'gems').missing, ['4,250 aUEC more to start with']);
  api.coachSet({ shipId: 'cutter' });
  assert.equal(rowOf(api, 'gems', { money: 5000 }).open, false, 'too small for the car');
});
test('the last few aUEC of the texts are left out where nothing but a ship is to get: the sum is its price', () => {
  const content = CONTENT();
  content.money.ways = [way('ore', {}, { money: 27050, ship: 'cargo', shipNames: ['Titan'], rentable: true }), way('gems', { kind: 'mining' }, { money: 29040, ship: 'cargo', shipNames: ['ROC', 'Titan'], rentable: true })];
  const data = world();
  data.uexVehicleRent.push({ id_vehicle: 13, id_terminal: 107, price_rent: 2000, date_modified: sec(1) });
  const { api } = make({ content, data });
  const totals = () => [rowOf(api, 'ore').need.total, rowOf(api, 'gems').need.total];
  assert.deepEqual(totals(), [27000, 29000], 'the rent, or both of them');
  api.coachSet({ shipId: 'titan' });
  assert.deepEqual(totals(), [0, 2000], 'theirs can do the first one. For the other they still rent the vehicle');
});
test('where the texts know of no rent, they count the price of the ship, also on the day somebody rents it out', () => {
  const content = CONTENT();
  content.money.ways = [way('fuel', {}, { money: 1300000, ship: 'special', shipNames: ['Titan'], rentable: null })];
  const { api } = make({ content });
  api.coachSet({ money: 40000 });
  assert.deepEqual(rowOf(api, 'fuel').fits, ['The Titan rents for 27,000 aUEC a day at CenterMass, Area 18', 'You have the 37,000 aUEC it takes to start'], '10,000 for the start and the ship for a day');
  api.coachSet({ shipId: 'titan', money: 0 });
  assert.deepEqual(rowOf(api, 'fuel').missing, ['10,000 aUEC more to start with']);
});
test('a rank has to be reached, going by the points the player entered', () => { // "points" everywhere, as the pages say it
  const { api, ctx } = make();
  assert.deepEqual(rowOf(api, 'guard').missing, ["You need Jr. Contractor with Headhunters, 800 points. Your standing there isn't known yet"], 'nobody said they have none');
  ctx.book.setRepAll(true);
  assert.deepEqual(rowOf(api, 'guard').missing, ['You need Jr. Contractor with Headhunters, 800 more points'], 'no standing beside the ones written down');
  ctx.book.setRepAll(false);
  ctx.book.setRep('Headhunters|FactionReputation', 700);
  assert.match(rowOf(api, 'guard').missing[0], /100 more points$/);
  ctx.book.setRep('Headhunters|FactionReputation', 800);
  assert.equal(rowOf(api, 'guard').open, true);
  const content = CONTENT();
  content.money.ways = [way('a', {}, { rank: { with: 'Headhunters', name: 'Neutral' } }), way('b', {}, { rank: { with: 'Nobody', name: 'King' } })];
  const other = make({ content }).api;
  assert.equal(rowOf(other, 'a').open, true, 'the lowest rank is everyone\'s');
  assert.match(rowOf(other, 'b').missing[0], /King with Nobody/);
});
test('work for a group needs a friend, and work for one stays open with friends', () => {
  const { api } = make();
  assert.deepEqual(rowOf(api, 'raid', { crew: 'alone' }).missing, ['A friend to come along']);
  assert.equal(rowOf(api, 'raid').open, false, 'not answered counts as alone');
  assert.equal(rowOf(api, 'raid', { crew: 'friends' }).open, true);
  assert.equal(rowOf(api, 'raid', { crew: 'either' }).open, true);
  const content = CONTENT();
  content.money.ways = [way('solo', { crew: 'alone' }), way('both', { crew: 'either' })];
  assert.deepEqual(ids(make({ content }).api.coachWays({ crew: 'friends' }).rows.filter((r) => r.open)), ['both', 'solo'], 'but what friends can join comes first');
});
test('order: open first, then what they like, then pay, less for too much risk, too little time or a shaky source', () => {
  const pays = (n, per = 'hour') => ({ low: n, high: n, per, from: 'player reports', date: null, patch: null });
  const order = (ways, o, likes = []) => { const content = CONTENT(); content.money.ways = ways; const { api } = make({ content }); api.coachSet({ likes }); return ids(api.coachWays(o).rows); };
  assert.deepEqual(order([way('shut', { pays: pays(9e6) }, { money: 5 }), way('low', { pays: pays(1000) }), way('high', { pays: pays(9000) })], { money: 0 }), ['high', 'low', 'shut']);
  assert.deepEqual(order([way('high', { pays: pays(9000) }), way('fun', { kind: 'mining', pays: pays(10) })], {}, ['mining']), ['fun', 'high']);
  assert.deepEqual(order([way('hour', { pays: pays(9000) }), way('round', { pays: pays(3000, 'round'), minutes: 10 }), way('unknown', { pays: null })]), ['round', 'hour', 'unknown'], '3,000 every ten minutes is 18,000 an hour');
  const two = [way('wild', { pays: pays(12000), risk: 4 }), way('calm', { pays: pays(9000), risk: 1 })];
  assert.deepEqual(order(two), ['calm', 'wild'], 'who has not said how much danger is okay gets the calm one first');
  assert.deepEqual(order(two, { risk: 4 }), ['wild', 'calm']);
  assert.deepEqual(order([way('guess', { sure: 'low' }), way('sure'), way('risky', { risk: 3 })], { risk: 5 }), ['sure', 'risky', 'guess']);
  assert.deepEqual(order([way('solo', { crew: 'alone', pays: pays(12000) }), way('group', { crew: 'friends', pays: pays(9000) })], { crew: 'friends' }), ['group', 'solo']);
});
test('order: what the work pays at least, less the rent, counts, and less again if it takes most of their money', () => {
  const pays = (low, high = low) => ({ low, high, per: 'hour', from: 'player reports', date: null, patch: null });
  const order = (ways, o) => { const content = CONTENT(); content.money.ways = ways; return ids(make({ content }).api.coachWays(o).rows); };
  assert.deepEqual(order([way('luck', { pays: pays(1000, 90000) }), way('steady', { pays: pays(9000, 12000) })]), ['steady', 'luck'], 'one lucky run is not what they can count on');
  const two = [way('flown', { pays: pays(30000) }, { money: 27000, ship: 'cargo', shipNames: ['Titan'], rentable: true }), way('foot', { pays: pays(9000) })];
  assert.deepEqual([order(two, { money: 90000, minutes: 60 }), order(two, { money: 90000, minutes: 180 })], [['foot', 'flown'], ['flown', 'foot']], 'a day of rent for an hour, and for three');
  const stake = [way('all', { pays: pays(12000) }, { money: 50000 }), way('some', { pays: pays(9000) }, { money: 5000 })];
  assert.deepEqual([order(stake, { money: 60000 }), order(stake, { money: 600000 })], [['some', 'all'], ['all', 'some']]);
});
test('order: without a word about danger the calm work comes first, whatever the other pays', () => {
  const pays = (n) => ({ low: n, high: n, per: 'hour', from: 'player reports', date: null, patch: null });
  const content = CONTENT();
  content.money.ways = [way('gold', { pays: pays(5000000), risk: 4 }), way('calm', { pays: pays(9000), risk: 2 })];
  const { api } = make({ content });
  api.coachSet({ level: 'earning' });
  assert.deepEqual([ids(api.coachWays().rows), api.coach().advice[0].way], [['calm', 'gold'], 'calm']);
  assert.deepEqual(ids(api.coachWays({ risk: 5 }).rows), ['gold', 'calm']);
});
test('how long they play moves long work down, and as a filter it leaves it out', () => {
  const content = CONTENT();
  content.money.ways = [way('long', { pays: { low: 12000, high: 12000, per: 'hour', from: 'player reports', date: null, patch: null }, minutes: 120 }), way('short', { pays: { low: 9000, high: 9000, per: 'hour', from: 'player reports', date: null, patch: null }, minutes: 30 })];
  const { api } = make({ content });
  assert.deepEqual(ids(api.coachWays().rows), ['long', 'short']);
  api.coachSet({ minutes: 45 });
  assert.deepEqual(ids(api.coachWays().rows), ['short', 'long']);
  assert.ok(rowOf(api, 'short').fits.includes('Fits into the time you have'));
  assert.deepEqual(ids(api.coachWays({ minutes: 60 }).rows), ['short']);
  assert.deepEqual(ids(api.coachWays({ minutes: null }).rows), ['short', 'long'], 'a filter that was cleared');
});
test('more danger than they accept is left out, whether they picked it here or answered it before', () => {
  const { api } = make();
  assert.ok(ids(api.coachWays().rows).includes('raid'));
  assert.ok(!ids(api.coachWays({ risk: 4 }).rows).includes('raid'));
  api.coachSet({ risk: 1 });
  assert.deepEqual(ids(api.coachWays().rows).sort(), ['courier', 'dig', 'guard']);
  assert.equal(api.coachWays({ risk: 5 }).rows.length, 7);
});
const LESSON = (more) => way('lesson', { name: 'Finish the lessons', pays: null, sure: 'low', go: { screen: 'missions', params: { q: 'lesson' } }, ...more });
const lessons = () => { const data = world(); data.wikiMissions.push(job('l1', 'Lesson one', { onceOnly: true }), job('l2', 'Lesson two', { onceOnly: true })); return data; };
test('as little danger as possible still leaves work: the least dangerous there is', () => {
  const content = CONTENT();
  content.money.ways = [LESSON(), way('box', { risk: 2 }), way('fight', { risk: 3 })];
  const { api } = make({ content, data: lessons() });
  api.coachSet({ level: 'earning', risk: 1 });
  const { rows } = api.coachWays();
  assert.deepEqual([ids(rows), ids(rows.filter((r) => r.best))], [['box', 'lesson'], ['box']]);
  assert.deepEqual([api.coach().advice.map((a) => a.way), api.coachPlan(60).items.find((i) => i.way).way, api.coachWay('box').best], [['box'], 'box', true]);
  assert.deepEqual(ids(api.coachWays({ risk: 2 }).rows), ['box', 'lesson']);
  content.money.ways.push(way('safe'));
  const safe = make({ content, data: lessons() }).api;
  safe.coachSet({ level: 'earning' });
  assert.deepEqual(ids(safe.coachWays({ risk: 1 }).rows), ['safe', 'lesson'], 'something that safe brings money in');
});
test('somebody who has never flown is sent to the lessons first, and nobody else is', () => {
  const content = CONTENT();
  content.money.ways = [way('pick', { kind: 'on foot', pays: { low: 200000, high: 200000, per: 'hour', from: 'player reports', date: null, patch: null } }, { ship: 'any', shipNames: ['Cutter'] }), LESSON()];
  content.path = { stages: [{ ...STAGES[0], steps: [step('bed', { title: 'Do the first lesson' }), step('lift')] }, ...STAGES.slice(1)] };
  const { api } = make({ content, data: lessons() });
  const told = () => { const s = api.coach(); const { rows } = api.coachWays(); return [s.advice.map((a) => a.way), ids(rows.filter((r) => r.best)), api.coachPlan(300).items.filter((i) => i.way).map((i) => i.way)]; };
  assert.deepEqual(told(), [['lesson'], ['lesson'], []], 'flying there comes later in the guide, and in a plan the steps are the lessons');
  assert.equal(api.coach().advice[0].why, 'It needs no money and no ship. You can do it only once.');
  api.coachSet({ level: 'new', money: 0 });
  assert.deepEqual(told()[0], ['lesson'], 'and no word yet about the next ship');
  api.coachStep('bed', 'done');
  assert.deepEqual(told(), [[], [], []], 'the step about the lessons is ticked off');
  api.coachStep('lift', 'done');
  assert.deepEqual(told(), [['pick', null], ['pick'], ['pick']], 'once the first stage is over, and now it names a ship to save up for');
  api.coachSet({ level: 'settled' });
  assert.equal(told()[0][0], 'pick');
  assert.equal(make({ content, data: lessons() }).api.coachSet({ money: 300000 }).advice[0].way, 'pick', 'so much money comes from playing');
});
test('one way is marked best, the filters leave things out, and the counts stay whole', () => {
  const { api } = make();
  api.coachSet({ money: 60000 });
  const all = api.coachWays();
  assert.deepEqual(ids(all.rows.filter((r) => r.best)), [all.rows[0].id]);
  assert.equal(all.rows[0].id, 'haul', 'the best paid one that is open');
  const open = api.coachWays({ openOnly: true });
  assert.ok(open.rows.every((r) => r.open) && open.rows.length === all.openCount && open.total === 7);
  assert.deepEqual(ids(api.coachWays({ kind: 'mining' }).rows).sort(), ['dig', 'mine']);
  assert.deepEqual(api.coachWays({ kind: 'knitting' }), { rows: [], total: 7, openCount: 0, answer: null });
  assert.ok(!make().api.coachWays({ kind: 'trading' }).rows.some((r) => r.best), 'nothing open, nothing best');
  const [row] = all.rows;
  assert.deepEqual(Object.keys(row).sort(), ['ask', 'best', 'crew', 'fits', 'hour', 'id', 'kind', 'line', 'minutes', 'missing', 'name', 'need', 'once', 'open', 'over', 'pays', 'risk', 'riskName', 'round', 'steps', 'sure', 'what']);
  assert.equal(row.riskName, 'Mostly safe');
});
test('a way opened up says the same as its line in the list, whatever filters are picked', () => {
  const { api } = make();
  api.coachSet({ money: 60000, crew: 'alone', minutes: 20 });
  for (const picked of [{ crew: 'friends', risk: 5 }, { crew: 'alone', risk: 5 }, { minutes: 240, risk: 5 }, { risk: 5 }]) {
    const { rows } = api.coachWays(picked);
    for (const r of rows) {
      const { open, best, fits, missing, ask } = api.coachWay(r.id, picked);
      assert.deepEqual({ open, best, fits, missing, ask }, { open: r.open, best: r.best, fits: r.fits, missing: r.missing, ask: r.ask }, `${r.id} with ${JSON.stringify(picked)}`);
    }
  }
  assert.equal(api.coachWay('raid').open, false, 'without filters the answers count');
  assert.equal(api.coachWay('raid', { crew: 'friends' }).open, true);
  for (const junk of [null, 'friends', 7, { crew: 'nobody' }]) assert.equal(api.coachWay('raid', junk).open, false);
});
test('a way opened up: gear and ships with prices, what to check first, where it leads', () => {
  const { api } = make();
  api.coachSet({ money: 5000, shipId: 'titan' });
  const w = api.coachWay('haul');
  assert.equal(w.riskWhy, 'Little can go wrong.');
  assert.deepEqual(w.gear.map((g) => [g.name, !!g.entryId, g.offer?.price ?? null]), [['LH86 Pistol', true, 700], ['Nobody Sells This', false, null]]);
  assert.deepEqual(w.ships.map((s) => [s.name, s.id, s.rent.price, s.buy.price, s.mine]), [['Cutter', 'cutter', 9000, 600000, false]]);
  assert.deepEqual(ids(w.checks), ['fuel', 'grid']);
  assert.deepEqual(ids(api.coachWay('mine').checks), ['fuel', 'laser']);
  assert.deepEqual(api.coachWay('courier').opens, [{ id: 'haul', name: 'Work haul', kind: 'hauling' }]);
  assert.equal(api.coachWay('courier').next, 'Take bigger boxes.');
  assert.equal(api.coachWay('nope'), null);
});

// --- What a way takes, in numbers ---
const REAL = Object.fromEntries(['path', 'money', 'trouble', 'howto', 'kits', 'words', 'steps'].map((name) => [name, require(`../src/data/coach/${name}.json`)]));
test('each way says in numbers what is missing, what the first thing costs and since when, and what it takes in all', () => {
  const { api } = make();
  const need = (id, o) => { const { things, flight, ...n } = rowOf(api, id, o).need; return n; };
  const AT = { place: 'Area 18, ArcCorp', system: 'Stanton' };
  api.coachSet({ money: 60000 });
  assert.deepEqual(need('trade'), { what: 'money', rank: null, ship: 'Titan', how: 'rent', price: 27000, ...AT, updatedAt: NOW - 3 * DAY, total: 77000, short: 17000, oldest: NOW - 3 * DAY });
  assert.deepEqual(need('mine'), { what: 'money', rank: null, ship: 'Prospector', how: 'rent', price: 70000, ...AT, updatedAt: NOW - 90 * DAY, total: 70000, short: 10000, oldest: NOW - 90 * DAY });
  assert.deepEqual([need('haul').what, need('haul').price, need('haul').short], [null, 9000, 0], 'they have what it takes');
  assert.deepEqual(need('courier'), { what: null, rank: null, ship: null, how: null, price: null, place: null, system: null, updatedAt: null, total: 0, short: 0, oldest: null });
  assert.equal(need('raid').what, 'friend');
  assert.deepEqual([need('guard').what, need('guard').rank], ['ask', 'Headhunters|FactionReputation'], 'they can say what rank they have');
  api.coachSet({ shipId: 'titan' });
  assert.deepEqual([need('trade').ship, need('trade').price, need('trade').total, need('trade').what], [null, null, 50000, null], 'their own ship needs no rent');
  const nobody = make().api;
  assert.deepEqual([rowOf(nobody, 'trade').need.what, rowOf(nobody, 'trade').need.short], ['money', null], 'nobody said how much they have');
});
test('a rank that is too low, a ship nobody sells, and what is over are told apart', () => {
  const content = CONTENT();
  content.money.ways = [
    way('guard', {}, { rank: { with: 'Headhunters', name: 'Jr. Contractor' } }), way('dream', {}, { money: 5000, ship: 'special', shipNames: ['Nobody Flies This'] }), way('own', {}, { ship: 'cargo', shipNames: ['Cutter'], rentable: false }),
    way('lesson', { name: 'Do this once', go: { screen: 'missions', params: { q: 'lesson' } } }), way('ten', { jobs: [{ title: 'Move ten boxes', from: 'Headhunters', system: null }] }), way('two', { jobs: [{ title: 'Second one', from: 'Headhunters', system: null }] }),
  ];
  const data = world();
  data.wikiMissions.push(job('l1', 'Lesson one', { onceOnly: true }), job('s2', 'Second one', { hasPrerequisites: true, prerequisites: [['First one']] }), job('s1', 'First one'));
  const { api, you } = make({ content, data });
  api.coachSet({ money: 700000 });
  you.setRepAll(true);
  const need = (id) => rowOf(api, id).need;
  assert.deepEqual([need('guard').what, need('guard').rank, need('ten').what, need('ten').rank], ['rank', 'Headhunters|FactionReputation', 'rank', 'Headhunters|FactionReputation']);
  assert.deepEqual([need('dream').what, need('dream').price, need('dream').total], ['ship', null, 5000]);
  assert.deepEqual([need('own').what, need('own').how, need('own').price, need('own').short], ['ship', 'buy', 600000, 0], 'they have the money, and nobody rents it out');
  assert.equal(rowOf(api, 'lesson').once, true);
  assert.equal(rowOf(api, 'guard').once, false);
  you.setDid('l1', true);
  assert.deepEqual([need('lesson').what, rowOf(api, 'lesson').open], ['over', false]);
});
/** Two places have everything the gem hunters need, and a third one has the tool alone, for next to nothing. */
function digging(needs = {}) {
  const content = CONTENT();
  content.money.ways = [way('gems', { kind: 'mining' }, { money: 1000, ship: 'any', gear: ['Hand Drill', 'Drill Bit'], ...needs })];
  const data = world();
  const at = (id, city, planet) => ({ id, name: `Shop ${city}`, star_system_name: 'Stanton', planet_name: planet, city_name: city });
  data.uexTerminals.push(at(130, 'Orison', 'Crusader'), at(131, 'Lorville', 'Hurston'));
  const sold = (id_item, item_name, id_terminal, price_buy, days) => ({ id_item, id_category: 18, id_terminal, price_buy, price_sell: 0, date_modified: sec(days), item_name, item_uuid: '' });
  data.uexItemPrices.push(sold(71, 'Hand Drill', 107, 900, 1), sold(71, 'Hand Drill', 130, 700, 2), sold(71, 'Hand Drill', 131, 100, 1), sold(72, 'Drill Bit', 107, 404, 5), sold(72, 'Drill Bit', 130, 290, 2));
  const made = make({ content, data });
  made.ctx.travel = { flight: () => ({ seconds: 300, minutes: 5, jumps: 0 }) };
  return made;
}
test('what it takes to start is enough in the shops the player is sent to', () => {
  const { api, ctx } = digging();
  api.coachSet({ money: 1200 });
  const need = () => rowOf(api, 'gems').need;
  assert.deepEqual([need().total, need().price, need().place, need().oldest, rowOf(api, 'gems').open], [990, 990, 'Orison, Crusader', NOW - 2 * DAY, true], 'the text knows of 10 aUEC more, and that is only its rounding');
  assert.deepEqual(need().things.map((t) => [t.name, t.how, t.price, t.place]), [['Hand Drill', 'buy', 700, 'Orison, Crusader'], ['Drill Bit', 'buy', 290, 'Orison, Crusader']], 'one place for both, although another one has the drill for 100');
  ctx.settings.set({ at: { place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW } });
  assert.deepEqual([need().total, need().price, need().place, need().oldest], [1304, 1304, 'Area 18, ArcCorp', NOW - 5 * DAY], 'where they are it costs more, and nobody flies off to save 314 aUEC');
  assert.deepEqual([need().short, need().what, rowOf(api, 'gems').open, rowOf(api, 'gems').missing], [104, 'money', false, ['104 aUEC more to start with']]);
  assert.deepEqual([need().flight.here, need().ship], [true, null]);
});
test('gear is bought where the ship is rented, and a vehicle it carries is rented first', () => {
  const { api, ctx } = digging({ money: 30000, ship: 'cargo', shipNames: ['ROC', 'Titan'], rentable: true });
  api.coachSet({ money: 0 });
  const need = () => rowOf(api, 'gems').need;
  assert.deepEqual(need().things.map((t) => [t.name, t.how, t.place]), [['Titan', 'rent', 'Area 18, ArcCorp'], ['Hand Drill', 'buy', 'Orison, Crusader'], ['Drill Bit', 'buy', 'Orison, Crusader']], 'without a place nobody knows what is near');
  ctx.settings.set({ at: { place: 'Lorville, Hurston', name: 'Lorville', system: 'Stanton', by: 'you', seen: NOW } });
  assert.deepEqual(need().things.map((t) => t.place), ['Area 18, ArcCorp', 'Area 18, ArcCorp', 'Area 18, ArcCorp']);
  assert.deepEqual([need().total, need().ship], [30000, 'Titan'], 'the text counts with a load, too');
  ctx.m.catalog.byId.get('roc').rent.push({ ...ctx.m.catalog.byId.get('titan').rent[0], price: 2000 });
  assert.deepEqual([need().ship, need().price, need().total, need().things.map((t) => t.name)], ['ROC', 2000, 30304, ['ROC', 'Titan', 'Hand Drill', 'Drill Bit']], 'the text leaves 1,000 for the gear, and there it costs 1,304');
  api.coachSet({ shipId: 'titan' });
  assert.deepEqual([need().ship, need().total, need().things.map((t) => t.name)], ['ROC', 3304, ['ROC', 'Hand Drill', 'Drill Bit']], 'the ship is theirs, the vehicle is not');
});
test('with nothing within reach the way that takes the least money to start is the answer', () => {
  const { api } = make();
  assert.equal(api.coachWays({ kind: ['mining', 'trading'] }).answer, 'dig', 'open to everybody');
  assert.deepEqual(ids(api.coachWays({ kind: ['mining', 'trading'] }).rows).sort(), ['dig', 'mine', 'trade']);
  const content = CONTENT();
  content.money.ways = content.money.ways.filter((w) => ['trade', 'mine', 'haul'].includes(w.id));
  const poor = make({ content }).api;
  assert.deepEqual([poor.coachWays().answer, poor.coachWays({ kind: 'trading' }).answer, poor.coachWays({ kind: 'nothing' }).answer], ['haul', 'trade', null]);
  poor.coachSet({ money: 80000 });
  const { rows, answer } = poor.coachWays();
  assert.equal(answer, rows.find((r) => r.best).id);
});

// --- The short steps ---
const DRAWN = ['fly', 'take', 'crate', 'ships', 'foot', 'find', 'beam', 'refinery']; // the names of the drawings in src/ui/art. There is none called "switch"
test('each way of mining and salvage has five or six short steps, and every sentence of its text stands behind one of them', () => {
  const ways = REAL.money.ways.filter((w) => ['mining', 'salvage'].includes(w.kind));
  assert.deepEqual(ids(ways).sort(), Object.keys(REAL.steps.ways).sort());
  const { api } = make({ content: REAL });
  for (const w of ways) {
    const { short, steps, line, round } = api.coachWay(w.id);
    assert.deepEqual(steps, w.steps, 'the long text stays');
    assert.ok(short.length === 5 || short.length === 6, w.id);
    for (const s of short) {
      assert.ok(DRAWN.includes(s.draw) && (s.draw !== 'crate' || ['up', 'down'].includes(s.way)), `${w.id}: ${s.draw} ${s.way}`);
      assert.ok(s.big.split(' ').length <= 4 && s.how.length && !/[{}]|undefined/.test(JSON.stringify([s.small, s.how])), `${w.id}: ${s.big}`);
      assert.equal(s.done, false);
    }
    const table = REAL.steps.ways[w.id].steps;
    assert.deepEqual([...new Set(table.flatMap((s) => s.of))].sort((a, b) => a - b), w.steps.map((_, i) => i + 1), w.id);
    for (const [i, s] of table.entries()) assert.equal(short[i].how.length, s.of.length + (s.also?.length ?? 0));
    assert.ok(line && (round === null || /^for /.test(round)));
    assert.deepEqual(rowOf(api, w.id).steps, short);
  }
  assert.deepEqual([rowOf(api, 'loot-and-sell').steps, rowOf(api, 'loot-and-sell').line, api.coachWay('loot-and-sell').short], [null, null, null]);
  assert.match(api.coachWay('roc-mining').short[2].how.join(' '), /cold.*its outposts buy the gems/, 'why it goes there');
});
test('the short steps name the keys of the game, and new ones as soon as those change', () => {
  const row = (action, ...keys) => ({ group: 'Mining', action, keys, also: [], how: 'press', note: null, device: null, called: '' });
  const [plain, data] = [world(), world()];
  data.gameKeys = [row('Next industrial mode, such as mining or salvage', 'N'), row('Radar ping', 'Left Ctrl', 'Tab'), row('Fire the fracturing tool', 'Left Shift', 'W'), row('Fire the disintegration tool', 'Left Shift', 'X')];
  const facts = (d, id) => make({ content: REAL, data: d }).api.coachWay(id).short.map((s) => s.small);
  assert.deepEqual(facts(plain, 'roc-mining').slice(3, 5), ['hold Tab, let go', 'M, mouse wheel, Left Alt']);
  assert.deepEqual(facts(plain, 'hand-mined-gems').slice(1, 4), ['F1, Contracts, Collection', 'the journal says where', '5, Left Alt and mouse wheel, F']);
  assert.deepEqual([facts(plain, 'crew-salvage')[3], facts(plain, 'salvage-claims')[4]], ['M, Right Alt and W, then S', 'M, left button']);
  assert.deepEqual(facts(data, 'roc-mining').slice(3, 5), ['hold Left Ctrl and Tab, let go', 'N, mouse wheel, Left Alt']);
  assert.equal(facts(data, 'crew-salvage')[3], 'N, Left Shift and W, then X');
  const beam = make({ content: REAL, data }).api.coachWay('crew-salvage').short[3];
  assert.deepEqual(beam.how, ['Press N and scrape the whole hull.', 'Press Left Shift + W to break the bare wreck apart.', 'Press Left Shift + X to dissolve the pieces into boxes.']);
  assert.deepEqual(beam.keys, [{ action: 'Next industrial mode, such as mining or salvage', keys: 'N' }, { action: 'Fire the chosen salvage tools', keys: 'Left Mouse' }, { action: 'Fire the fracturing tool', keys: 'Left Shift + W' }, { action: 'Fire the disintegration tool', keys: 'Left Shift + X' }]);
});
test('nobody is told to rent a ship when their own can do it, and the first step says where to go', () => {
  const { api, ctx } = make({ content: REAL });
  const first = (id) => { const [s] = api.coachWay(id).short; return [s.done, s.big, s.small]; };
  api.coachSet({ shipId: 'vulture' });
  assert.deepEqual([first('rented-salvage-ship'), first('salvage-claims')], [[true, 'Rent a Fortune', 'Your Vulture can do it'], [true, 'Rent a Fortune', 'Your Vulture can do it']]);
  assert.equal(first('roc-mining')[0], false);
  api.coachSet({ shipId: 'roc' });
  assert.deepEqual(first('roc-mining'), [true, 'Rent a ROC', 'Your ROC can do it']);
  assert.deepEqual(first('ship-mining-rented'), [false, 'Rent a Golem', 'CenterMass, Area 18'], 'here only the Prospector has a price');
  ctx.travel = { flight: () => ({ seconds: 300, minutes: 5, jumps: 0 }) };
  ctx.settings.set({ at: { place: 'Lorville, Hurston', name: 'Lorville', system: 'Stanton', by: 'you', seen: NOW } });
  const [rent, fly] = api.coachWay('ship-mining-rented').short;
  assert.deepEqual([rent.small, fly.small, fly.go], ['CenterMass, Area 18, 5 min', '5 min', { screen: 'way', params: { place: 'Cellin', system: 'Stanton' } }]);
  assert.deepEqual(rent.go, { screen: 'way', params: { place: 'Area 18, ArcCorp', system: 'Stanton', buy: { id: 'prospector', rent: true } } });
  ctx.settings.set({ at: { place: 'Area 18, ArcCorp', name: 'Area 18', system: 'Stanton', by: 'you', seen: NOW } });
  assert.equal(api.coachWay('ship-mining-rented').short[0].small, 'CenterMass, here in Area 18');
  assert.deepEqual(api.coachWay('ship-mining-rented').short[5].go, { screen: 'mine', params: { tab: 'refine' } }, 'the tab about refining says who buys the ore, the other one is about salvage');
});
test('the sentence that gets a ship is ticked when their own can do it, also in the ways without short steps', () => {
  const { api } = make({ content: REAL });
  const yours = (id) => api.coachWay(id).yours;
  assert.equal(yours('covalex-hauls-stanton'), null, 'nobody said what they fly');
  api.coachSet({ shipId: 'titan' });
  assert.deepEqual([yours('covalex-hauls-stanton'), yours('trial-hauls-pyro')], [{ steps: [1], text: 'Your Titan can do it' }, { steps: [1], text: 'Your Titan can do it' }]);
  assert.deepEqual([yours('rented-salvage-ship'), yours('plants-for-rayari')], [null, null], 'it cannot scrape, and to pick plants nobody has to rent a thing');
  api.coachSet({ shipId: 'vulture' });
  assert.deepEqual(yours('rented-salvage-ship'), { steps: [1, 2], text: 'Your Vulture can do it' });
  for (const [id, numbers] of Object.entries(REAL.steps.ship)) for (const n of numbers) assert.match(REAL.money.ways.find((w) => w.id === id).steps[n - 1], /\b(?:Rent|Buy|Borrow|Switch)\b/, id);
});
test('live facts: the best run for this hold and money, the best gem to dig, the jobs that are open', () => {
  const { api, ctx } = make();
  api.coachSet({ money: 16000, shipId: 'titan' });
  assert.deepEqual(api.coachWay('trade').live, [{ text: "The best run inside Stanton right now with 8 SCU and 16,000 aUEC: buy Agricium at Samson & Son's, sell it at Area 18, and keep 3,000 aUEC. The older of the two prices is 2 days old.", go: { screen: 'trade', params: {} } }]);
  assert.deepEqual(api.coachWay('dig').live, [{ text: 'Hadanite pays best of what you can mine by hand: 600,000 aUEC for 1 SCU at Area 18, 1 day old.', go: { screen: 'mining', params: { tab: 'ores', id: 'hadanite' } } }], 'Janalite has only an old price');
  assert.deepEqual(api.coachWay('haul').live, [{ text: '1 of 2 hauling jobs is open to you now. It pays 9,000 aUEC. For one more there is something to check first.', go: { screen: 'missions', params: { type: 'Hauling' } } }], 'one needs a rank, and the other comes in two versions');
  ctx.book.setRep('Headhunters|FactionReputation', 800);
  assert.equal(api.coachWay('haul').live[0].text, 'Both hauling jobs are open to you now. They pay 9,000 to 20,000 aUEC.');
  assert.deepEqual(api.coachWay('courier').live, [], 'nothing says which jobs these are');
});
test('live facts: a price is as old as the hours and the days that have passed, never rounded up', () => {
  const said = (hours) => { const { api, wait } = make(); wait((hours - 24) * HOUR); return /for 1 SCU at Area 18, (.*)\.$/.exec(api.coachWay('dig').live[0].text)[1]; }; // the report is a day old. The days of the calendar, which counted here before, say "2 days" after 34 hours
  assert.deepEqual([0.01, 0.6, 1, 1.9, 20.6, 34.5, 48, 24 * 20.9].map(said), ['1 min old', '36 min old', '1 hour old', '1 hour old', '20 hours old', '1 day old', '2 days old', '20 days old']);
});
test('live facts: where to sell is the place of the one rule, not the highest report', () => {
  const data = world();
  data.uexCommodities.push({ id: 6, name: 'Recycled Material Composite', kind: 'Processed', is_illegal: 0 });
  const sells = (id_commodity, commodity_name, id_terminal, price_sell) => ({ id_commodity, commodity_name, id_terminal, price_sell, status_sell: 2, date_modified: sec(1) });
  data.uexCommodityPrices.push(sells(6, 'Recycled Material Composite', 12, 8000), sells(6, 'Recycled Material Composite', 90, 8500), sells(4, 'Hadanite', 90, 640000));
  const content = CONTENT();
  content.money.ways.push(way('scrape', { kind: 'salvage' }));
  const { api, ctx } = make({ data, content });
  const said = () => ['scrape', 'dig'].map((id) => api.coachWay(id).live[0].text);
  const [scrap, gem] = ['What you scrape off a hull, Recycled Material Composite, sells best at', 'Hadanite pays best of what you can mine by hand:'];
  assert.deepEqual(said(), [`${scrap} Area 18: 8,000 aUEC for 1 SCU, 1 day old.`, `${gem} 600,000 aUEC for 1 SCU at Area 18, 1 day old.`], 'nobody goes through a jump tunnel for less than a tenth more');
  data.uexCommodityPrices.at(-2).price_sell = 9500;
  const far = make({ data, content });
  assert.equal(far.api.coachWay('scrape').live[0].text, `${scrap} Ruin Station: 9,500 aUEC for 1 SCU, 1 day old.`);
  far.api.coachSet({ on: true, asked: true });
  assert.equal(far.api.coachWay('scrape').live[0].text, `${scrap} Area 18: 8,000 aUEC for 1 SCU, 1 day old.`, 'the guide keeps them in their own star system');
  assert.equal(ctx.shop.best(ctx.m.catalog.find('commodity', 'Hadanite')).offer.price, 600000);
});
test('live facts: the best run is the one that the page about trade runs names', () => {
  const data = world();
  data.uexTerminals.push({ id: 203, name: 'Far', type: 'commodity', displayname: 'Rayari Far Research Outpost', star_system_name: 'Stanton', outpost_name: 'Rayari Far Research Outpost', planet_name: 'microTech', is_available_live: 1, is_player_owned: 0 });
  const [buys] = data.uexCommodityPrices.filter((p) => p.commodity_name === 'Agricium' && p.price_buy);
  const [sells] = data.uexCommodityPrices.filter((p) => p.commodity_name === 'Agricium' && p.price_sell && p.id_terminal === 12);
  assert.ok(buys && sells);
  data.uexCommodityPrices.unshift({ ...sells, id_terminal: 203 }); // pays the same, and lies further away
  const { api, ctx } = make({ data });
  standing(ctx, 'Area 18, ArcCorp');
  ctx.travel = { flight: (from, to) => { const minutes = /Rayari/.test(`${from.place} ${to.place}`) ? 15 : 2; return { seconds: 60 * minutes, minutes, jumps: 0 }; } };
  api.coachSet({ money: 16000, shipId: 'titan' });
  const { best } = ctx.runs({ system: 'Stanton' });
  assert.match(api.coachWay('trade').live[0].text, new RegExp(`buy ${best.name} at ${best.from.short}, sell it at Area 18, and keep ${best.profit.toLocaleString('en-US')} aUEC`));
  api.coachSet({ on: true, asked: true });
  assert.match(api.coachWay('trade').live[0].text, /with 8 SCU and 12,800 aUEC: /, 'a fifth of the money stays with a player who is guided, as on that page');
});
test('live facts: a link to the jobs in the text decides which ones are counted', () => {
  const content = CONTENT();
  content.money.ways = [way('thieves', { go: { screen: 'missions', params: { q: 'thief' } } }), way('none', { go: { screen: 'missions', params: { q: 'dragons' } } }), way('else', { kind: 'looting', go: { screen: 'places', params: {} } }), way('ten', { go: { screen: 'missions', params: { q: 'ten boxes' } } })];
  const { api, you } = make({ content });
  assert.equal(api.coachWay('ten').live[0].text, 'The one job that fits "ten boxes" has something to check first: your rank with Headhunters not known yet.');
  you.setRepAll(true);
  assert.equal(api.coachWay('ten').live[0].text, 'The one job that fits "ten boxes" is not open to you now: you need Jr. Contractor with Headhunters, 800 more points.');
  assert.deepEqual(api.coachWay('thieves').live, [{ text: 'The one job that fits "thief" is open to you now.', go: { screen: 'missions', params: { q: 'thief' } } }]);
  assert.deepEqual([api.coachWay('none').live, api.coachWay('else').live], [[], []]);
});
test('live facts: the jobs are counted in whole sentences', () => {
  const content = CONTENT();
  const link = (id, params) => way(id, { go: { screen: 'missions', params } });
  content.money.ways = [link('box', { q: 'move one box' }), link('move', { q: 'move' }), link('thief', { q: 'thief' }), link('guards', { q: 'guard' }), link('safe', { q: 'escort' })];
  const data = world();
  data.wikiMissions = [job('a', 'Move one box', { rewardMin: 9000 }), job('b', 'Move one box, please', { rewardMin: 9000 }), job('b2', 'Move one box, please', { rewardMin: 9500 }), job('c', 'Move ten boxes', { standing: 'Jr. Contractor', minRep: 800 }), job('d', 'Move a crate', { standing: 'Jr. Contractor', minRep: 800 }), job('e', 'Hunt a thief', { rewardMin: 4000 }),
    job('f', 'Guard a gate', { standing: 'Jr. Contractor', minRep: 800 }), job('g', 'Guard a door', { standing: 'Jr. Contractor', minRep: 800 }), job('h', 'Guard a wall', { standing: 'Jr. Contractor', minRep: 800 }), job('i', 'Escort a ship', { payAbout: 5000 }), job('j', 'Escort a train', { payAbout: 7000 })];
  const { api, you } = make({ content, data });
  const said = (id) => api.coachWay(id).live[0].text;
  assert.equal(said('box'), 'Both jobs that fit "move one box" are open to you now. They pay 9,000 to 9,500 aUEC.', 'two versions of a job are one job');
  assert.equal(said('move'), '2 of 4 jobs that fit "move" are open to you now. They pay 9,000 to 9,500 aUEC. For 2 more there is something to check first.');
  assert.equal(said('guards'), 'All 3 jobs that fit "guard" have something to check first: your rank with Headhunters not known yet.');
  you.setRepAll(true);
  assert.equal(said('move'), '2 of 4 jobs that fit "move" are open to you now. They pay 9,000 to 9,500 aUEC.');
  assert.equal(said('thief'), 'The one job that fits "thief" is open to you now. It pays 4,000 aUEC.');
  assert.equal(said('guards'), 'None of the 3 jobs that fit "guard" is open to you now: you need Jr. Contractor with Headhunters, 800 more points.');
  assert.equal(said('safe'), 'Both jobs that fit "escort" are open to you now. They pay about 5,000 to 7,000 aUEC.');
});
test('live facts: jobs that wait for others, or came only once, are not called open', () => {
  const content = CONTENT();
  const link = (id, q) => way(id, { go: { screen: 'missions', params: { q } } });
  content.money.ways = [link('all', 'gauntlet'), link('later', 'gauntlet second'), link('mixed', 'mixed'), link('lesson', 'lesson')];
  const data = world();
  const after = { hasPrerequisites: true };
  data.wikiMissions.push(job('g1', 'Gauntlet first'), job('g2', 'Gauntlet second', after), job('g3', 'Gauntlet third', after), job('m1', 'Mixed one'), job('m2', 'Mixed two', after), job('m3', 'Mixed three', { ...after, standing: 'Jr. Contractor', minRep: 800 }),
    job('l1', 'Lesson one', { onceOnly: true }), job('l2', 'Lesson two', { onceOnly: true }));
  const { api, you, miss } = make({ content, data });
  const said = (id) => api.coachWay(id).live[0]?.text;
  assert.equal(said('all'), '1 of 3 jobs that fit "gauntlet" is open to you now. For 2 more there is something to check first.');
  assert.equal(said('later'), `The one job that fits "gauntlet second" has something to check first: it comes ${miss('g2')}.`);
  assert.equal(said('mixed'), '1 of 3 jobs that fit "mixed" is open to you now. For 2 more there is something to check first.');
  assert.equal(said('lesson'), 'Both jobs that fit "lesson" are open to you now.');
  you.setDid('l1', true);
  assert.equal(said('lesson'), '1 of 2 jobs that fit "lesson" is open to you now.');
  you.setDid('l2', true);
  assert.deepEqual([said('lesson'), rowOf(api, 'lesson').missing], [undefined, ['You did this already, and it comes only once']], 'said once is enough');
});
test('live facts: the best run stays inside Stanton, as the steps beside it say, unless the player picked another system', () => {
  const data = world();
  data.uexTerminals.push(...[['Chawla', 201], ['Ashland', 202]].map(([name, id]) => ({ id, name, type: 'commodity', displayname: name, star_system_name: 'Pyro', outpost_name: name, planet_name: 'Pyro IV', is_available_live: 1, is_player_owned: 0 })));
  data.uexCommodityPrices.push({ id_commodity: 4, id_terminal: 201, price_buy: 1000, status_buy: 7, scu_buy: 900, date_modified: sec(1), commodity_name: 'Hadanite' }, { id_commodity: 4, id_terminal: 202, price_sell: 90000, status_sell: 1, scu_sell: 900, date_modified: sec(1), commodity_name: 'Hadanite' });
  const { api, ctx } = make({ data });
  api.coachSet({ money: 16000, shipId: 'titan' });
  const said = () => api.coachWay('trade').live[0].text;
  assert.match(said(), /^The best run inside Stanton right now .* buy Agricium at Samson/, 'the other one brings far more, but it lies in Pyro');
  ctx.settings.set({ system: 'Pyro' });
  assert.match(said(), /^The best run inside Pyro right now .* buy Hadanite at Chawla, sell it at Ashland/);
});
test('live facts: the money for the best run is what the rent leaves, or what the texts count on', () => {
  const { api } = make();
  const run = (money, more = {}) => { api.coachSet({ money, ...more }); return /^The best run inside Stanton right now with (.*?): /.exec(api.coachWay('trade').live[0].text)[1]; };
  assert.equal(run(77000), '8 SCU and 50,000 aUEC');
  assert.equal(run(87000), '8 SCU and 60,000 aUEC');
  assert.equal(run(20000), '8 SCU and 50,000 aUEC', 'not enough yet, so it says what it would bring');
  assert.equal(run(20000, { shipId: 'titan' }), '8 SCU and 20,000 aUEC');
  assert.equal(run(0), '8 SCU and 50,000 aUEC');
  assert.equal(/with (.*?): /.exec(make().api.coachWay('trade').live[0].text)[1], '8 SCU and 50,000 aUEC', 'nobody said how much');
});
test('no data, no live facts', () => {
  const { api } = make({ data: {} });
  for (const id of ['trade', 'dig', 'mine', 'haul', 'courier', 'guard']) assert.deepEqual(api.coachWay(id).live, []);
  assert.deepEqual(api.coachWay('haul').ships, [{ name: 'Cutter', id: null, rent: null, buy: null, mine: false }]);
});

test('work that comes only once is over when every step of its list is ticked, and open again with one of them', () => {
  const data = world();
  data.wikiMissions.push(job('n1', 'New work', { onceOnly: true, payAbout: 20000 }));
  const content = CONTENT();
  content.money.ways = [way('lessons', { name: 'Finish the tutorial jobs', steps: ['Go.', 'Walk.'] }), way('first', { jobs: [{ title: 'New work' }], steps: ['Take it.', 'Bring it.'] }), way('again', { steps: ['Go.', 'Sell.'] })];
  const { api, ctx } = make({ content, data });
  const now = (id) => { const { open, over, missing } = rowOf(api, id); return [open, over, missing]; };
  const OPEN = [true, false, []];
  const OVER = [false, true, ['You did this already, and it comes only once']];
  for (const [id, after] of [['lessons', OVER], ['first', OVER], ['again', OPEN]]) {
    assert.deepEqual(now(id), OPEN, id);
    ctx.api.follow({ kind: 'earn', id });
    ctx.api.stepDone();
    assert.deepEqual(now(id), OPEN, `${id}: one step is left`);
    if (id === 'first') assert.deepEqual(['lessons', 'first', 'again', 'nope', null].map(ctx.coach.onceJobs), [[], ['n1'], [], [], []], 'the jobs that are marked as done with it');
    ctx.api.stepDone();
    assert.deepEqual(now(id), after, `${id}: that was the last one`);
  }
  assert.deepEqual([api.coachWays().answer, api.coachWays().rows.at(-1).over], ['again', true]);
  assert.deepEqual([Object.keys(ctx.book.get().did), ctx.coach.onceJobs('first'), now('first')], [['n1'], [], OVER], 'they are, and it is said once');
  const g = ctx.goals().own.find((x) => x.title === 'Finish the tutorial jobs');
  ctx.tickOff(g.id, g.steps[1].id, false);
  assert.deepEqual(now('lessons'), OPEN, 'a step is open again');
});
test('work that comes only once is over when its jobs are marked as done', () => {
  const data = world();
  for (const id of ['j1', 'j2', 'j5']) data.wikiMissions.find((m) => m.uuid === id).onceOnly = true;
  const content = CONTENT();
  const jobs = (id, q, what = 'Go.') => way(id, { what, go: { screen: 'missions', params: { q } }, pays: { ...content.money.ways[0].pays, low: 90000, high: 90000 } });
  content.money.ways = [jobs('thief', 'thief'), jobs('box', 'move one box', 'Its first job pays well, and you can do it only once.'), jobs('move', 'move'), way('other')];
  const { api, ctx } = make({ content, data });
  const now = () => api.coachWays().rows.map((r) => [r.id, r.open, r.missing]);
  assert.ok(now().every(([, open]) => open));
  ctx.book.get().did = { j5: NOW };
  assert.deepEqual(now().at(-1), ['thief', false, ['You did this already, and it comes only once']]);
  assert.ok(!api.coach().advice.some((a) => a.way === 'thief') && !api.coachPlan(240).items.some((i) => i.way === 'thief'));
  assert.equal(now().filter(([, open]) => open).length, 3);
  ctx.book.get().did = { j2: NOW };
  assert.deepEqual(now().filter(([, open]) => !open).map(([id]) => id), ['box'], 'a copy of the job counts, but work that also has other jobs goes on');
});

// --- Ways that name their jobs ---
const HUNTERS = 'Hunters';
const gives = (faction, amount = 50) => ({ faction, reputation: [{ faction, amount, scope: 'FactionReputation' }] });
const bounties = () => {
  const data = world();
  const rank = { standing: 'Jr. Contractor', minRep: 800 };
  data.wikiMissions.push(
    job('t1', 'Easy target', { ...gives(HUNTERS), payAbout: 11250 }), job('t2', 'Easy target', { ...gives(HUNTERS), payAbout: 26000, systems: ['Nyx'] }), job('t3', 'Easy target', { faction: null, giver: 'Someone', reputation: [], rewardMin: 90000 }),
    job('t4', 'Easy target', { ...gives(HUNTERS), payAbout: 9000000, released: false, off: true }), job('m1', 'Move steel', { payAbout: 50000, payRough: true }), job('l1', 'Listed work', { rewardMin: 4000, rewardMax: 6000 }), job('c1', 'Paid work', { rewardMax: 9000, cost: 2000 }),
    job('p1', 'Prison work', { rewardMax: 500, currency: 'MER' }), job('r1', 'Ranked work', { ...rank, payAbout: 30000 }), job('r2', 'Ranked and later', { ...rank, before: [{ any: ['j5'], count: 1, points: false }], payAbout: 70000 }), job('n1', 'New work', { onceOnly: true, payAbout: 20000 }),
  );
  return data;
};
const REPORTED = { low: 20000, high: 40000, per: 'hour', from: 'player reports', date: '2026-12-01', patch: '5.0.0' };
const withJobs = (jobs, more = {}, needs = {}, data = bounties()) => { const content = CONTENT(); content.money.ways = [way('x', { jobs: jobs.map((j) => (typeof j === 'string' ? { title: j } : j)), pays: REPORTED, ...more }, needs)]; return make({ content, data }); };
const FROM_JOBS = { per: 'round', from: 'jobs', about: true, rough: false, date: null, patch: '4.10.3' };
test('the pay of a way comes from the jobs it names, all versions of them, from the least to the most', () => {
  const paid = (...args) => rowOf(withJobs(...args).api, 'x').pays;
  assert.deepEqual(paid([{ title: 'Easy target', from: HUNTERS }]), { low: 11250, high: 26000, ...FROM_JOBS }, 'not the one that is switched off');
  assert.deepEqual(paid([{ title: 'Easy target', from: HUNTERS, system: 'Nyx' }]), { low: 26000, high: 26000, ...FROM_JOBS });
  assert.deepEqual([paid(['Easy target']).high, paid([{ title: 'Easy target', from: 'Someone' }])], [90000, { ...FROM_JOBS, low: 90000, high: 90000, about: false }], 'without a name it is whoever gives such a job');
  assert.deepEqual(paid(['Move steel', 'Listed work']), { ...FROM_JOBS, low: 6000, high: 50000, rough: true });
  assert.deepEqual([paid(['Paid work']).low, paid(['Listed work']).about], [7000, false], 'what is left once the job itself is paid');
  assert.deepEqual([paid(['Hunt a thief']), paid(['Prison work']), paid(['No such job']), paid([])], [REPORTED, REPORTED, REPORTED, REPORTED], 'nobody knows what they pay in aUEC, so what players reported stands');
  assert.equal(paid(['Hunt a thief'], { pays: null }), null);
  const data = bounties();
  data.applied = { patch: '5.0.0', channel: 'LIVE', build: '1', date: '2026-12-23', newer: true };
  assert.equal(paid(['Easy target'], {}, {}, data).patch, '5.0.0', 'the patch the data is from');
});
test('advice and plan say whose word the pay is', () => {
  const told = (jobs, more) => { const { api } = withJobs(jobs, more); api.coachSet({ level: 'settled' }); const said = [api.coach().advice[0].why, api.coachPlan(60).items[0].why].map((why) => /(?<=\. )(?:The game|Going|Players).*$/.exec(why)?.[0]); assert.equal(said[0], said[1]); return said[0]; };
  assert.equal(told([{ title: 'Easy target', from: HUNTERS }]), 'The game pays about 11,250 to 26,000 aUEC for one job.');
  assert.equal(told(['Listed work']), 'The game pays 6,000 aUEC for one job.');
  assert.equal(told(['Move steel']), 'The game pays about 50,000 aUEC for one job, but players have seen from half to double of that.');
  assert.equal(told([]), 'Players reported 20,000 to 40,000 aUEC an hour.');
  assert.equal(told([], { pays: { ...REPORTED, from: 'worked out from prices' } }), 'Going by prices it brings 20,000 to 40,000 aUEC an hour.');
});
test('a rough sum counts from half to double', () => {
  const pays = { low: 50000, high: 60000, per: 'round', from: 'jobs', about: true, rough: false, date: null, patch: null };
  const [exact, rough] = [false, true].map((is) => rateWays([way('x', { pays: { ...pays, rough: is } })], { money: 0, likes: [] }, { shipOf: () => null, rankOf: () => null })[0].pay);
  assert.deepEqual([exact, rough], [{ low: 100000, high: 120000 }, { low: 50000, high: 240000 }]);
  const flown = (rough1) => planFor(35, { ways: rateWays([way('x', { minutes: 10, pays: { ...pays, low: 10000, rough: rough1 } }, { money: 27000, ship: 'cargo', shipNames: ['Titan'], rentable: true })], { money: 900000, likes: [] }, { shipOf: () => ({ id: 'titan', name: 'Titan', cargo: 8, ore: 0, ground: false, rent: { price: 27000, place: 'Area 18' }, buy: null }), rankOf: () => null }) }).length;
  assert.deepEqual([flown(false), flown(true)], [2, 0], 'three rounds for 27,000 only if they bring what the sum says');
});
test('a way is open if one of its jobs is, and otherwise it says what is missing', () => {
  const { api, you, miss } = withJobs(['Ranked work', 'Ranked and later']);
  const now = () => { const r = rowOf(api, 'x'); return [r.open, r.ask, r.missing]; };
  assert.deepEqual(now(), [true, 'your rank with Headhunters not known yet', []], 'nobody knows, so it stays open with something to check, and it says whose rank that is');
  assert.ok(miss('r1').length < miss('r2').length, 'the shortest of the reasons');
  you.setRepAll(true);
  assert.deepEqual(now(), [false, null, ['You need Jr. Contractor with Headhunters, 800 more points']]);
  assert.equal(miss('r1'), 'Jr. Contractor with Headhunters, 800 more points', 'as every list of jobs has it. A name alone makes no sentence, so here it gets one');
  api.coachSet({ level: 'settled' });
  assert.deepEqual([api.coach().advice.some((a) => a.way === 'x'), api.coachPlan(60).items.some((i) => i.way === 'x')], [false, false]);
  const fine = withJobs(['Ranked work', 'Listed work']);
  assert.deepEqual([rowOf(fine.api, 'x').open, rowOf(fine.api, 'x').ask], [true, null], 'one that is open is enough');
});
test('what is in the way makes sense without the name of the job beside it', () => {
  const data = bounties();
  data.wikiMissions.push(job('s1', 'Second night', { before: [{ any: ['r1'], count: 1, points: false }], payAbout: 1000 }), job('s2', 'Dark work', { illegal: true, onceOnly: true, payAbout: 1000 }));
  const ask = (title) => rowOf(withJobs([title], {}, {}, data).api, 'x').ask;
  assert.deepEqual([ask('Second night'), ask('Paid work'), ask('Ranked work')], ['it comes after "Ranked work"', 'it takes 2,000 aUEC', 'your rank with Headhunters not known yet']);
  const [dark] = withJobs(['Dark work'], {}, {}, data).api.coachWay('x').jobs;
  assert.deepEqual([dark.illegal, dark.onceOnly], [true, true], 'the marks every list of jobs has');
});
test('work that brings something without its jobs too goes on when they are closed, with what it brings then', () => {
  const { api, you } = withJobs(['Ranked work'], { onOwn: true });
  const now = () => { const r = rowOf(api, 'x'); return [r.open, r.ask, r.missing, r.fits.filter((f) => /without/.test(f)), r.pays?.low, r.pays?.from]; };
  assert.deepEqual(now(), [true, 'your rank with Headhunters not known yet', [], [], 30000, 'jobs'], 'as long as they may be open it counts on them');
  you.setRepAll(true);
  assert.deepEqual(now(), [true, null, [], ['Goes without a job too: you sell what you get'], 20000, 'player reports']);
  api.coachSet({ level: 'settled' });
  assert.match(api.coachPlan(65).items[0].why, /Players reported 20,000 to 40,000 aUEC an hour/);
  const bare = withJobs(['Ranked work'], { onOwn: true, pays: null });
  bare.you.setRepAll(true);
  assert.deepEqual([rowOf(bare.api, 'x').open, rowOf(bare.api, 'x').pays], [true, null], 'nobody knows what that brings');
});
test('the least that is missing is the fewest things, not the fewest letters', () => {
  const data = bounties();
  const long = 'A first job with quite a long name';
  data.wikiMissions.push(job('a1', long, { payAbout: 1000 }), job('a2', 'After the long one', { before: [{ any: ['a1'], count: 1, points: false }], payAbout: 1000 }));
  const { api, miss } = withJobs(['Ranked and later', 'After the long one'], {}, {}, data);
  assert.ok(miss('r2').length < miss('a2').length);
  assert.equal(rowOf(api, 'x').ask, `it comes after "${long}"`);
});
test('what the jobs ask for stands in for the rank in the text', () => {
  const rank = { rank: { with: 'Headhunters', name: 'Jr. Contractor' } };
  const closed = withJobs(['Ranked work'], {}, rank);
  closed.you.setRepAll(true);
  assert.deepEqual(rowOf(closed.api, 'x').missing, ['You need Jr. Contractor with Headhunters, 800 more points'], 'said once');
  assert.deepEqual(rowOf(withJobs(['Easy target'], {}, rank).api, 'x').missing, [], 'the game itself does not ask for it');
  assert.match(rowOf(withJobs(['No such job'], {}, rank).api, 'x').missing[0], /^You need Jr\. Contractor/, 'as long as the data does not have the job');
});
test('jobs that are over say nothing about the others', () => {
  const { api, you } = withJobs(['New work', 'Ranked work']);
  you.setRepAll(true);
  you.setDid('n1', true);
  assert.deepEqual(rowOf(api, 'x').missing, ['You need Jr. Contractor with Headhunters, 800 more points'], 'not that they did the first one');
  const once = withJobs(['New work']);
  assert.equal(rowOf(once.api, 'x').open, true);
  once.you.setDid('n1', true);
  assert.deepEqual(rowOf(once.api, 'x').missing, ['You did this already, and it comes only once']);
  const data = bounties();
  data.wikiMissions.push(job('w1', 'Work that ends', { ends: ['j1'], payAbout: 1000 }));
  const ended = withJobs(['Work that ends'], {}, {}, data);
  ended.you.setDid('j1', true);
  assert.deepEqual(rowOf(ended.api, 'x').missing, ['Gone since another job'], 'they never did this one');
});
test('work that never opens again is told from work that is still to come, and stands last', () => {
  const data = bounties();
  data.wikiMissions.push(job('w1', 'Work that ends', { ends: ['j1'], payAbout: 1000 }), job('b1', 'For beginners', { standing: 'Neutral', minRep: 0, maxRep: 0, payAbout: 1000 }));
  const over = (titles, act = () => {}) => { const x = withJobs(titles, {}, {}, data); act(x.you, x.ctx); return rowOf(x.api, 'x').over; };
  assert.deepEqual([over(['Ranked work'], (you) => you.setRepAll(true)), over(['New work'])], [false, false], 'a rank to work for, and work that is open');
  assert.equal(over(['New work'], (you) => you.setDid('n1', true)), true, 'it came only once');
  assert.equal(over(['Work that ends'], (you) => you.setDid('j1', true)), true, 'another job ended it');
  assert.equal(over(['For beginners'], (_, { book }) => book.setRep('Headhunters|FactionReputation', 800)), true, 'their rank is past it');
  assert.equal(over(['New work', 'Ranked work'], (you) => { you.setRepAll(true); you.setDid('n1', true); }), false, 'the other one is still to come');
  const stand = { a: { open: false, ask: null, miss: 'your rank is too high', over: true }, b: { open: false, ask: null, miss: 'takes a rank', over: false } };
  const list = rateWays([way('a'), way('b')], { money: 0, likes: [] }, { shipOf: () => null, rankOf: () => null, jobs: (w) => stand[w.id] });
  assert.deepEqual(list.map((r) => [r.id, r.open, r.over]), [['b', false, false], ['a', false, true]]);
});
test('advice and plan say what to check first, and prefer what is surely open', () => {
  const content = CONTENT();
  const pays = { ...REPORTED, low: 31000 };
  content.money.ways = [way('sure', { pays }), way('maybe', { jobs: [{ title: 'Ranked work' }], kind: 'ship combat', minutes: 30 })];
  const { api } = make({ content, data: bounties() });
  api.coachSet({ level: 'settled' });
  assert.equal(api.coach().advice[0].way, 'sure', '31,000 for sure is more than 60,000 for perhaps');
  api.coachSet({ likes: ['ship combat'] });
  assert.equal(api.coach().advice[0].why, 'It needs no money, and you like fighting in a ship. Something to check first: your rank with Headhunters not known yet. The game pays about 30,000 aUEC for one job.');
  api.coachSet({ money: 50000 });
  assert.equal(api.coach().advice[0].why, 'You like fighting in a ship. Something to check first: your rank with Headhunters not known yet. The game pays about 30,000 aUEC for one job.');
  assert.match(api.coachPlan(60).items[0].why, /^The best work, if its jobs are open to you\. Something to check first: /);
  api.coachSet({ likes: [] });
  content.money.ways.shift();
  assert.match(make({ content, data: bounties() }).api.coachSet({ level: 'settled', money: 50000 }).advice[0].why, /^This may suit you best\. Something to check first: /);
});
test('a way opened up lists its jobs: what the player can take first, then the best paid', () => {
  const { api, you } = withJobs(['Easy target', 'Ranked work', 'Ranked and later', 'New work', 'Hunt a thief', 'Paid work']);
  const w = api.coachWay('x');
  assert.deepEqual(w.jobs.map((j) => [j.title, j.from, j.pay, j.can]), [
    ['Easy target', 'Someone', 90000, 'yes'], ['Easy target', HUNTERS, 26000, 'yes'], ['New work', 'Headhunters', 20000, 'likely'], ['Easy target', HUNTERS, 11250, 'yes'], ['Hunt a thief', 'Headhunters', null, 'yes'],
    ['Ranked and later', 'Headhunters', 70000, 'ask'], ['Ranked work', 'Headhunters', 30000, 'ask'], ['Paid work', 'Headhunters', 7000, 'ask'],
  ]);
  assert.deepEqual(w.jobs[1], { uuid: 't2', title: 'Easy target', from: HUNTERS, pay: 26000, about: true, rough: false, can: 'yes', miss: null, did: false, systems: ['Nyx'], illegal: false, onceOnly: false });
  assert.deepEqual([w.jobsMore, w.live], [0, []], 'the list says it all, so there is no second word about the jobs');
  you.setRepAll(true);
  you.setDid('n1', true);
  const after = api.coachWay('x').jobs;
  assert.deepEqual(after.slice(-3).map((j) => [j.title, j.can, j.miss, j.did]), [['Ranked and later', 'no', 'Jr. Contractor with Headhunters, 800 more points and 1 more thing', false], ['Ranked work', 'no', 'Jr. Contractor with Headhunters, 800 more points', false], ['New work', 'no', 'already done', true]]);
  assert.deepEqual([api.coachWay('x').jobs.length, withJobs([]).api.coachWay('x').jobs, withJobs([]).api.coachWay('x').jobsMore], [8, [], 0]);
});
test('versions of a job that pay the same are one line, and no more than eight lines are shown', () => {
  const data = bounties();
  const rank = { standing: 'Jr. Contractor', minRep: 800 };
  data.wikiMissions.push(job('v1', 'Twin work', { ...rank, payAbout: 5000 }), job('v2', 'Twin work', { payAbout: 5000, systems: ['Pyro', 'Stanton'] }), ...Array.from({ length: 9 }, (_, i) => job(`e${i}`, 'Many of these', { payAbout: 1000 + i * 100 })));
  const [twin] = withJobs(['Twin work'], {}, {}, data).api.coachWay('x').jobs;
  assert.deepEqual([twin.uuid, twin.can, twin.systems], ['v2', 'yes', ['Stanton', 'Pyro']], 'the one that is open stands for both');
  const many = withJobs(['Many of these', 'Twin work'], {}, {}, data).api.coachWay('x');
  assert.deepEqual([many.jobs.length, many.jobsMore, many.jobs[0].title, many.jobs[7].pay], [8, 2, 'Twin work', 1200]);
});
test('the lessons of the game stay lessons, also now that their pay is known', () => {
  const content = CONTENT();
  const data = world();
  data.wikiMissions.push(job('g1', 'Tutorial one', { faction: null, giver: 'How to Play Guide', reputation: [], onceOnly: true, rewardMin: 900000 }), job('g2', 'First day', { onceOnly: true, payAbout: 40000 }));
  content.money.ways = [way('lesson', { pays: null, jobs: [{ title: 'Tutorial one', from: 'How to Play Guide' }] }), way('first', { pays: null, jobs: [{ title: 'First day' }] })];
  const { api } = make({ content, data });
  api.coachSet({ level: 'settled' });
  assert.equal(rowOf(api, 'lesson').pays.low, 900000);
  assert.deepEqual(api.coach().advice.map((a) => a.way), ['first'], 'nobody who can fly is sent to the lessons, but work that comes once and pays is work');
  assert.match(api.coach().advice[0].why, /You can do it only once\./);
});
test('new data brings new pay', () => {
  const { api, ctx } = withJobs(['Easy target']);
  assert.equal(rowOf(api, 'x').pays.high, 90000);
  const data = bounties();
  data.wikiMissions.find((m) => m.uuid === 't3').rewardMin = 95000;
  Object.assign(ctx.m, { raw: data, catalog: buildCatalog(data, NOW) });
  ctx.m.missions = new Map(ctx.m.catalog.missions.map((x) => [x.uuid, x]));
  assert.equal(rowOf(api, 'x').pays.high, 95000);
});
test('with many jobs in the data the answer still comes at once', () => {
  const data = world();
  const rank = { standing: 'Jr. Contractor', minRep: 800 };
  data.wikiMissions = Array.from({ length: 1500 }, (_, i) => job(`q${i}`, `Work number ${i % 300}`, { payAbout: 1000 + i, ...(i % 3 ? rank : {}) }));
  const content = CONTENT();
  content.money.ways = Array.from({ length: 30 }, (_, i) => way(`w${i}`, { jobs: Array.from({ length: 5 }, (_, k) => ({ title: `Work number ${i * 5 + k}` })) }));
  const { api, ctx } = make({ content, data });
  api.coachSet({ level: 'earning', money: 5000 });
  ctx.book.setRep('Headhunters|FactionReputation', 700);
  const times = Array.from({ length: 15 }, () => { const start = performance.now(); api.coach(); return performance.now() - start; }).sort((a, b) => a - b);
  assert.ok(times[0] < 60, `${times[0].toFixed(1)} ms`); // the fastest one: the others also measure what else the computer is doing
});

test('the ways look up a shop and check a job once, until something they go by is another one', () => {
  const content = CONTENT();
  content.money.ways.push(way('boxes', { minutes: 5, jobs: [{ title: 'Move one box' }, { title: 'Move ten boxes' }] }));
  content.money.ways.find((w) => w.id === 'haul').needs.money = 100000;
  const { api, ctx, wait } = make({ content });
  standing(ctx, 'Area 18, ArcCorp');
  let [shops, jobs] = [0, []];
  const { pick } = ctx.hangar; const { ranked } = ctx.shop; const { looker } = ctx.you;
  ctx.hangar.pick = (...x) => { shops++; return pick(...x); };
  ctx.shop.ranked = (...x) => { shops++; return ranked(...x); };
  ctx.you.looker = () => { const look = looker(); return (m) => { jobs.push(m.uuid); return look(m); }; };
  const looked = () => { [shops, jobs] = [0, []]; return api.coachWays(); };
  const first = looked();
  assert.ok(shops > 0 && jobs.length >= 2);
  assert.equal(new Set(jobs).size, jobs.length, 'no job twice');
  assert.deepEqual([looked(), shops], [first, 0], 'the same answer, and no shop was looked up again');
  const change = {
    place: () => standing(ctx, 'Lorville, Hurston'), ship: () => ctx.settings.set({ shipId: 'titan' }), guide: () => ctx.book.setCoach({ on: true, asked: true }), hour: () => wait(HOUR), prices: () => { ctx.m = { ...ctx.m }; },
  };
  for (const [what, make1] of Object.entries(change)) { make1(); looked(); assert.ok(shops > 0, what); looked(); assert.equal(shops, 0, `${what}, and once more`); }
  const pistol = ctx.m.catalog.find('item', 'LH86 Pistol');
  const price = () => api.coachWay('haul').gear.find((g) => g.name === 'LH86 Pistol').offer.price;
  const before = price();
  pistol.buy.push({ ...pistol.buy[0], price: 5 }); // as its own page does, when it brings the shops of CStone
  assert.deepEqual([before > 5, price(), rowOf(api, 'haul').need.things.find((t) => t.name === 'LH86 Pistol').price], [true, 5, 5], 'a shop that came to the list later');
});

// --- What to get next ---
test('ships: what is missing to buy one, what can be rented today, which one is mine', () => {
  const { api } = make();
  api.coachSet({ money: 610000, shipId: 'titan', likes: ['mining'] });
  const { money, rows } = api.coachShips();
  const by = Object.fromEntries(rows.map((r) => [r.name, r]));
  assert.equal(money, 610000);
  assert.deepEqual([by.Cutter.need, by.Cutter.canRent, by.Cutter.mine], [null, true, false], 'nothing is missing');
  const p = by.Prospector;
  assert.deepEqual([p.id, p.need, p.canRent, p.liked, p.rent.old], ['prospector', 2170000, true, true, true], 'the text says Prospector, the data MISC Prospector');
  assert.deepEqual([by.Vulture.rent, by.Vulture.buy, by.Vulture.need, by.Vulture.canRent], [null, null, null, false]);
  assert.equal(by.Titan.mine, true);
  assert.deepEqual(rows.map((r) => r.name), ['Prospector', 'Vulture', 'Cutter', 'Titan'], 'what they like, then the rest by price, then what led up to theirs, what they have last');
  assert.ok(!('ship' in p));
  assert.equal(api.coachShips().rental, null, 'the texts have no such check');
  const unknown = make().api.coachShips();
  assert.deepEqual([unknown.money, unknown.rows[0].need, unknown.rows[0].canRent], [null, null, false]);
});
/** A place to stand at, with a flight to everywhere else: two minutes, or through the jump tunnel. */
function standing(ctx, place, system = 'Stanton') {
  ctx.travel = { flight: (from, to) => ({ seconds: 120, minutes: 2, jumps: from.system === to.system ? 0 : 1 }) };
  ctx.settings.set({ at: { place, name: place.split(', ')[0], system, by: 'you', seen: NOW } });
}
test('ships: the way, the list and the advice name the shop of the one rule, not the first report', () => {
  const data = world();
  data.uexVehicleRent.push({ id_vehicle: 10, id_terminal: 90, price_rent: 8500, date_modified: sec(1) }, { id_vehicle: 11, id_terminal: 90, price_rent: 26000, date_modified: sec(1) });
  data.uexVehicleBuy.push({ id_vehicle: 10, id_terminal: 90, price_buy: 400000, date_modified: sec(1) });
  const { api, ctx } = make({ data });
  const shops = () => { const [way] = api.coachWay('haul').ships; const row = api.coachShips().rows.find((r) => r.name === 'Cutter'); return [way.rent, way.buy, row.rent, row.buy].map((o) => [o.short, o.price]); };
  const both = (rent, buy) => [rent, buy, rent, buy];
  api.coachSet({ on: false, level: 'flying', money: 60000, likes: ['hauling'], risk: 2 });
  assert.deepEqual(shops(), both(['Area 18', 9000], ['Area 18', 600000]), 'nobody said where they are, so the star system they live in counts');
  assert.match(api.coach().advice.find((a) => a.text === 'Rent the Titan for a day').why, /27,000 aUEC a day at CenterMass, Area 18/);
  standing(ctx, 'Area 18, ArcCorp');
  assert.deepEqual(shops(), both(['Area 18', 9000], ['Ruin Station', 400000]), 'for 500 aUEC nobody goes through the tunnel, for 200,000 they do');
  assert.deepEqual([api.coachWay('haul').need.place, api.coachWay('haul').need.price], ['Area 18, ArcCorp', 9000]);
  api.coachSet({ on: true, asked: true, shipId: 'titan' });
  assert.deepEqual(shops(), both(['Area 18', 9000], ['Area 18', 600000]), 'with Guide me on only the own star system answers, as on the pages about ships');
  standing(ctx, 'Ruin Station, Pyro VI', 'Pyro');
  assert.deepEqual(shops(), both(['Ruin Station', 8500], ['Ruin Station', 400000]));
});
test('ships: those that led up to the one they have open no new work, so they stand at the end', () => {
  const content = CONTENT();
  content.kits.ships = [ship('cutter', 'Cutter'), ship('titan', 'Titan', { after: ['cutter'] }), ship('vulture', 'Vulture', { kinds: ['salvage'], after: ['titan'] }), ship('prospector', 'Prospector', { kinds: ['mining'], after: ['titan'] })];
  const names = (me) => { const { api } = make({ content }); api.coachSet({ level: 'settled', money: 300000, likes: ['hauling'], ...me }); return api.coachShips().rows.map((r) => r.name); };
  assert.deepEqual(names({ shipId: 'prospector' }), ['Vulture', 'Cutter', 'Titan', 'Prospector'], 'also if they like what those can do');
  assert.deepEqual(names({}), ['Cutter', 'Titan', 'Prospector', 'Vulture'], 'without a ship nothing lies behind them');
});
test('ships: the one to look at first is a step up for them, and one they are ready for', () => {
  const first = (me, more = []) => {
    const content = CONTENT();
    content.kits.ships = [ship('cutter', 'Cutter'), ship('titan', 'Titan', { kinds: ['hauling', 'ship combat'], after: ['cutter'] }), ship('prospector', 'Prospector', { kinds: ['mining'], after: ['titan'] }), ...more];
    const { api } = make({ content });
    api.coachSet({ level: 'settled', ...me });
    return api.coachShips().first;
  };
  assert.equal(first({ money: 300000, shipId: 'titan', likes: ['hauling'] }), 'prospector', 'nobody goes back to a ship with half the room. If there is nothing better for what they like, it is something new');
  assert.equal(first({ money: 50000, shipId: 'cutter', likes: ['hauling'] }), 'titan', 'twice the room');
  assert.equal(first({ money: 300000, shipId: 'cutter' }), 'titan', 'the one after it has to wait');
  assert.equal(first({ money: 300000, shipId: 'cutter', likes: ['mining'] }), 'prospector', 'unless it is what they like');
  assert.equal(first({ money: 1000, likes: ['hauling'] }), 'titan', 'the first ones are what everybody starts with');
  assert.equal(first({ money: 50000, shipId: 'cutter' }, [ship('big', 'Gladius', { kinds: ['ship combat'], after: ['cutter'] })]), 'titan', 'nobody rents out a Gladius');
  assert.equal(first({ money: 300000, shipId: 'prospector', likes: ['mining'] }), 'titan', 'their own is the best for that, and it has no hold');
  const both = [ship('digger', 'Prospector', { kinds: ['mining'] }), ship('small', 'Cutter', { after: ['digger'] }), ship('more', 'Titan', { kinds: ['hauling', 'ship combat'], after: ['digger'] })];
  const digger = (likes) => { const { api } = make({ content: { ...CONTENT(), kits: { ships: both } } }); return api.coachSet({ level: 'settled', money: 10000, shipId: 'prospector', likes }) && api.coachShips().first; };
  assert.deepEqual([digger(['hauling']), digger([])], ['cutter', 'titan'], 'the one they can rent now, or without a favorite the one that can do the most');
  const { api } = make({ content: { ...CONTENT(), kits: {} } });
  assert.equal(api.coachShips().first, null);
});
test('kits: today\'s price for every item, the total, and the shop with most of it', () => {
  const { api } = make();
  const [k] = api.coachKits();
  assert.deepEqual(k.items.map((i) => [i.name, i.entryId, i.count, i.offer?.price ?? null]), [['LH86 Pistol', 'item|lh86 pistol', 2, 700], ['Omnisky III Cannon', O3, 1, 15461], ['Nobody Sells This', null, 1, null], ['Omnisky VI Cannon', O6, 1, 34786]]);
  assert.equal(k.total, 2 * 700 + 15461, 'what is nice to have is not counted');
  assert.deepEqual(k.unpriced, ['Nobody Sells This']);
  assert.deepEqual(k.items[1].instead.map((i) => [i.name, i.entryId, i.offer?.price ?? null, i.offer?.old ?? null]), [['Omnisky VI Cannon', O6, 34786, true], ['Nobody Sells This', null, null, null]]);
  assert.equal(k.oneShop, null, 'no shop has more than one of them, going by fresh prices');
  api.coachSet({ likes: ['mining'] });
  assert.deepEqual(ids(api.coachKits()), ['dig', 'basic'], 'what they like first');
  const data = world();
  data.uexItemPrices.push({ id_item: 3, id_category: 18, id_terminal: 107, price_buy: 900, price_sell: 0, date_modified: sec(2), item_name: 'LH86 Pistol', item_uuid: '' });
  assert.deepEqual(make({ data }).api.coachKits()[0].oneShop, { shop: 'CenterMass - Area 18', place: 'Area 18, ArcCorp', system: 'Stanton', covers: 2 });
  assert.equal(make({ data }).api.coachKits()[0].total, 2 * 900 + 15461, 'the total counts what the shops cost that are named: nobody goes to Pyro for a pistol'); // it counted the cheapest report, from a shop no line named
});
test('while the guide is on, the gear for some work comes from the own star system too, as long as somebody there has it', () => {
  const data = world();
  const sold = (id_item, item_name, id_terminal, price_buy) => ({ id_item, id_category: 18, id_terminal, price_buy, price_sell: 0, date_modified: sec(1), item_name, item_uuid: '' });
  data.uexItemPrices = data.uexItemPrices.filter((p) => p.item_name !== 'LH86 Pistol');
  data.uexItemPrices.push(sold(3, 'LH86 Pistol', 107, 90000), sold(3, 'LH86 Pistol', 90, 700), sold(81, 'CSP-68H Backpack', 90, 2250));
  const content = CONTENT();
  Object.assign(content.money.ways.find((w) => w.id === 'haul').needs, { gear: ['LH86 Pistol', 'CSP-68H Backpack'], money: 100000 });
  const { api, ctx } = make({ data, content });
  standing(ctx, 'Area 18, ArcCorp');
  const gear = () => rowOf(api, 'haul').need.things.filter((t) => t.how === 'buy').map((t) => [t.name, t.system, t.price]);
  assert.deepEqual(gear(), [['LH86 Pistol', 'Pyro', 700], ['CSP-68H Backpack', 'Pyro', 2250]]);
  api.coachSet({ on: true, asked: true });
  assert.deepEqual(gear(), [['LH86 Pistol', 'Stanton', 90000], ['CSP-68H Backpack', 'Pyro', 2250]], 'nobody in Stanton has the backpack');
});
test('a place has the one short name of all pages, also in the sentences', () => {
  assert.deepEqual([{ place: 'Rayari McGrath Research Outpost, microTech' }, { place: 'HUR-L1 Green Glade Station, Hurston' }, { place: "Samson & Son's, Wala" }, { place: '', shop: 'CenterMass' }].map(at), ['Rayari McGrath', 'HUR-L1', "Samson & Son's", 'CenterMass']);
  const data = world();
  Object.assign(data.uexTerminals.find((t) => t.id === 107), { space_station_name: 'HUR-L1 Green Glade Station', city_name: null, planet_name: 'Hurston', displayname: 'HUR-L1 Green Glade Station' });
  const { api } = make({ data });
  api.coachSet({ money: 50000 });
  assert.match(rowOf(api, 'haul').fits[0], /^The Cutter rents for 9,000 aUEC a day at CenterMass, HUR-L1$/);
});
test('kits, goals and ways send the player to the shop of the one rule, not to the first report', () => {
  const data = world();
  const sold = (id_item, item_name, id_terminal, price_buy) => ({ id_item, id_category: 18, id_terminal, price_buy, price_sell: 0, date_modified: sec(1), item_name, item_uuid: '' });
  data.uexItemPrices.push(sold(3, 'LH86 Pistol', 107, 900), sold(81, 'CSP-68H Backpack', 90, 2250), sold(81, 'CSP-68H Backpack', 107, 2604), sold(3, 'LH86 Pistol', 75, 700));
  const { api, player, ctx } = make({ data });
  const shops = () => [api.coachKits()[0].items[0], api.coachWay('haul').gear[0], player.goals().builtIn.find((g) => g.id === 'first-mining').kit.find((x) => /Backpack/.test(x.name))].map(({ offer: o }) => [o.short, o.price]);
  ctx.travel = { flight: (from, to) => ({ seconds: 120, minutes: 2, jumps: from.system === to.system ? 0 : 1 }) };
  assert.deepEqual(shops(), [["Samson & Son's", 700], ["Samson & Son's", 700], ['Area 18', 2604]], 'nobody goes through a jump tunnel for 354 aUEC');
  standing(ctx, 'Area 18, ArcCorp');
  assert.deepEqual(shops(), [['Area 18', 900], ['Area 18', 900], ['Area 18', 2604]], 'nor leaves the city for 200');
  standing(ctx, 'Ruin Station, Pyro VI', 'Pyro');
  assert.deepEqual(shops(), [['Ruin Station', 700], ['Ruin Station', 700], ['Ruin Station', 2250]]);
  for (const k of api.coachKits()) { const { top } = ctx.api.packing(k.id); assert.deepEqual(k.oneShop && [k.oneShop.place, k.oneShop.shop], top?.shops[0].n > 1 ? [top.place, top.shops[0].shop] : null, k.id); }
});

test('the check for a rented ship stands where a ship is rented', () => {
  const content = CONTENT();
  content.kits.checks.push({ id: 'check-rental', text: 'The rented ship has time left', why: 'The clock runs on.', when: 'always', ...facts });
  const { api } = make({ content });
  assert.deepEqual(api.coachShips().rental, { id: 'check-rental', text: 'The rented ship has time left', why: 'The clock runs on.' });
  assert.deepEqual([ids(api.coachWay('haul').checks), ids(api.coachWay('courier').checks)], [['fuel', 'grid', 'check-rental'], ['fuel']], 'nobody rents a ship for work on foot');
  api.coachSet({ shipId: 'cutter' });
  assert.deepEqual(ids(api.coachWay('haul').checks), ['fuel', 'grid'], 'nor with a ship of their own');
});
test('what to check before a way is what its work asks for', () => { // whoever is new and picks plants must not read about turrets and missiles
  const { api } = make({ content: REAL });
  const of = (id) => ids(api.coachWay(id).checks);
  const [suit, fight, ship] = [['check-backpack', 'check-climate'], ['check-magazines', 'check-landing-spot'], ['check-target', 'check-missiles']];
  const asks = (id) => [suit, fight, ship].map((all) => all.filter((x) => of(id).includes(x)).length);
  assert.deepEqual(['plants-for-rayari', 'first-fights-on-foot', 'loot-and-sell', 'rescue-beacons', 'space-bounties', 'small-trading'].map(asks), [[2, 0, 0], [2, 2, 0], [2, 2, 0], [2, 2, 0], [0, 0, 2], [0, 0, 0]]);
});
test('kits: what can be rented counts with the rent of a day, and what buying costs stands beside it', () => {
  const data = world();
  data.uexVehicleBuy.push({ id_vehicle: 13, id_terminal: 107, price_buy: 98000, date_modified: sec(3) });
  data.uexVehicleRent.push({ id_vehicle: 13, id_terminal: 107, price_rent: 2400, date_modified: sec(3) }, { id_vehicle: 13, id_terminal: 12, price_rent: 2300, date_modified: sec(90) });
  const content = CONTENT();
  content.kits.kits = [kit('gems', [{ name: 'ROC', instead: ['Cutter'] }, { name: 'LH86 Pistol' }, { name: 'Titan', must: false }]), kit('plain', [{ name: 'LH86 Pistol' }]), kit('rental', [{ name: 'Prospector' }, { name: 'Vulture' }])];
  const [gems, plain, rental] = make({ content, data }).api.coachKits();
  assert.deepEqual([gems.total, gems.bought, gems.rented, gems.unpriced], [3100, 98700, ['ROC'], []]);
  assert.deepEqual([gems.items[0].rent.price, gems.items[0].offer.price, gems.items[0].instead[0].rent.price, gems.items[1].rent], [2400, 98000, 9000, null]);
  assert.deepEqual([plain.total, plain.bought, plain.rented], [700, null, []], 'nothing to rent, nothing to say');
  assert.deepEqual([rental.total, rental.bought, rental.rented, rental.unpriced], [70000, 2780000, ['Prospector'], ['Vulture']]);
});

// --- Help ---
test('help: every word has to be there, word starts will do, titles come first', () => {
  const { api } = make();
  const find = (q, part) => ids(api.coachHelp({ q, part }).rows);
  assert.deepEqual(find('sell armo'), ['sell-armor']);
  assert.deepEqual(find('ARMOR selling'), ['sell-armor'], 'selling is close enough to sell');
  assert.deepEqual(find('mobiglas refuel'), ['refuel'], 'a word from the steps');
  assert.deepEqual(find('standard cargo'), ['scu'], 'its other name');
  assert.equal(find('ship')[0], 'no-ship');
  assert.ok(find('ship').indexOf('no-store') < find('ship').length && find('ship').includes('refuel'));
  assert.deepEqual(find('ship', 'howto'), ['refuel']);
  assert.deepEqual(find('zebra'), []);
});
test('help: if nothing has all the words in its title, some of them will do', () => {
  const { api } = make();
  const find = (q) => ids(api.coachHelp({ q }).rows);
  assert.deepEqual(find('armor zebra'), ['sell-armor'], 'better than nothing at all');
  assert.deepEqual(find('mobiglas zebra'), [], 'but not if the word stands somewhere in the steps');
  const rows = helpRows({ howto: { answers: [{ id: 'lift', ask: "I'm stuck in an elevator", short: '', steps: [] }, { id: 'job', ask: 'My job does not finish', short: '', steps: ['Is the elevator broken? Take another one.'] }, { id: 'door', ask: 'The doors are broken', also: ['broken hangar door'], short: '', steps: [] }] } });
  const [first, ...others] = findHelp(rows, { q: 'elevator broken' }).map((r) => r.id);
  assert.deepEqual([first, others.sort()], ['job', ['door', 'lift']], 'both words, but only somewhere in the steps');
  assert.deepEqual(findHelp(rows, { q: 'hangar door' }).map((r) => r.id), ['door']);
  assert.deepEqual(findHelp(rows, { q: 'elevator hangar' }).map((r) => r.id), ['lift', 'door'], 'a part of another name will do too');
});
test('help: the small words decide between two that fit as well', () => {
  const rows = helpRows({ trouble: { troubles: [{ id: 'shut', say: "I don't get permission to land", also: ["can't land"], now: ['Ask again.'], still: [] }] }, howto: { answers: [{ id: 'land', ask: 'How do I land?', short: 'Slowly.', steps: [] }] } });
  assert.deepEqual(findHelp(rows, { q: 'how do I land' }).map((r) => r.id), ['land', 'shut']);
  assert.deepEqual(findHelp(rows, { q: "can't land" }).map((r) => r.id), ['shut', 'land']);
});
test('help: small words and small slips do not get in the way', () => {
  const { api } = make();
  const find = (q) => ids(api.coachHelp({ q }).rows);
  assert.deepEqual(find('where can I sell my armor'), ['sell-armor']);
  assert.deepEqual(find('sell amor'), ['sell-armor']);
  assert.deepEqual(find('refeul'), ['refuel']);
  assert.equal(find('how do i').length, 0 + api.coachHelp({ q: 'how do i' }).total);
  assert.equal(find('My ship will not leave the hangar in Lorville')[0], 'no-ship', 'a whole sentence finds what comes closest');
});
test('help: without a question everything is listed, with the common troubles on top', () => {
  const { api } = make();
  const all = api.coachHelp();
  assert.equal(all.total, 8);
  assert.deepEqual(all.rows.map((r) => r.part), ['trouble', 'trouble', 'howto', 'howto', 'word', 'friends', 'know', 'mistake']);
  assert.deepEqual(all.common, [{ id: 'no-ship', title: 'My ship is not in the hangar' }, { id: 'stuck', title: 'I am stuck in a wall' }]);
  assert.deepEqual(Object.keys(all.rows[0]).sort(), ['id', 'kind', 'part', 'short', 'title']);
  assert.equal(api.coachHelp({ part: 'word' }).rows[0].short, 'One box of cargo.');
  const content = CONTENT();
  content.trouble.troubles = Array.from({ length: 12 }, (_, i) => ({ ...content.trouble.troubles[0], id: `t${i}` }));
  assert.equal(make({ content }).api.coachHelp().common.length, 8);
  content.trouble.troubles.at(-1).kind = 'law';
  assert.deepEqual(make({ content }).api.coachHelp().common.slice(0, 3).map((x) => x.id), ['t0', 't11', 't1'], 'the first of every kind, then the second');
});
test('help: a whole question works like its telling words', () => {
  const { api } = make();
  const first = (q) => api.coachHelp({ q }).rows[0]?.id;
  assert.deepEqual([first('what does SCU mean?'), first('please help me, I want to refuel'), first('how do I sell all of my old armor quickly')], ['scu', 'refuel', 'sell-armor']);
  assert.equal(api.coachHelp({ q: 'the' }).rows.length > 0, true, 'only small words are searched as they are');
});
test('help: another name is as good as the title if the question says all of it', () => {
  const rows = helpRows({ howto: { answers: [{ id: 'long', ask: 'You strip every empty ship you find', short: '', steps: [] }, { id: 'part', ask: 'Go home', also: ['find a ship to rent'], short: '', steps: [] }, { id: 'gone', ask: 'My ship is gone', also: ["can't find my ship"], short: '', steps: [] }] } });
  assert.deepEqual(findHelp(rows, { q: 'cant find my ship' }).map((r) => r.id), ['gone', 'long', 'part']);
});
test('help: a whole page pasted in is answered at once', () => {
  const rows = helpRows({ howto: { answers: Array.from({ length: 300 }, (_, i) => ({ id: `a${i}`, ask: `How do I repair part number${i}?`, short: 'Land at a station.', steps: Array.from({ length: 6 }, (_, j) => `Walk over to counter${i} and press button${j} until the panel${j} lights up.`) })) } });
  const page = `repair station ${Array.from({ length: 800 }, (_, i) => `longword${i}`).join(' ')}`;
  const start = performance.now();
  assert.ok(findHelp(rows, { q: page }).length > 0);
  assert.ok(performance.now() - start < 400, `${Math.round(performance.now() - start)} ms`);
  const long = `${'x'.repeat(250)} repair`;
  assert.deepEqual([findHelp(rows, { q: long }).length, findHelp(rows, { q: question(long) }).length], [0, 0], 'it reads as much of it as the search does');
});
test('an answer has every field, whatever part it comes from', () => {
  const { api } = make();
  const all = api.coachHelp().rows;
  assert.equal(new Set(ids(all)).size, 8, 'two files may use the same id, the answers still have their own');
  for (const r of all) {
    const a = api.coachAnswer(r.id);
    assert.deepEqual(Object.keys(a).sort(), ['avoid', 'go', 'id', 'keys', 'note', 'part', 'related', 'short', 'sources', 'steps', 'still', 'sure', 'title', 'why']);
    assert.deepEqual([a.id, a.part, a.title], [r.id, r.part, r.title]);
    assert.ok([a.steps, a.still, a.keys, a.related, a.sources].every(Array.isArray));
    assert.ok(!ids(a.related).includes(r.id));
  }
  const t = api.coachAnswer('no-ship');
  assert.deepEqual([t.steps.length, t.still, t.why, t.avoid, t.go.screen], [2, ['Claim it.'], 'It is stored somewhere else.', 'Store it where you sleep.', 'ships']);
  assert.deepEqual([t.short, ids(t.related)], ['Go to a fleet terminal.', ['refuel', 'scu']]);
  assert.deepEqual([api.coachAnswer('scu').short, api.coachAnswer('scu').note, api.coachAnswer('scu').steps], ['One box of cargo.', 'It says what fits in a hold.', []]);
  assert.deepEqual([api.coachAnswer('party').steps.length, api.coachAnswer('no-store').short, api.coachAnswer('no-store').note], [2, 'Store it at a terminal.', 'It gets towed.']);
  assert.equal(api.coachAnswer('nope'), null);
});

test('what to read after an answer stands in its own list, in that order, and is never guessed from the words of a title', () => {
  const rows = helpRows({ howto: { answers: [{ id: 'drop', ask: 'How do I drop a job?', short: '', steps: [], related: ['take', 'gone', 'drop', 'end'] }, { id: 'take', ask: 'How do I take a job?', short: '', steps: [], related: [] }, { id: 'end', ask: "My job doesn't finish", short: '', steps: [] }] } });
  const after = (id) => answerFrom(rows.find((r) => r.id === id), rows).related;
  assert.deepEqual(after('drop'), [{ id: 'take', title: 'How do I take a job?' }, { id: 'end', title: "My job doesn't finish" }], 'without itself, and without one that is not there any more');
  assert.deepEqual([after('take'), after('end')], [[], []], 'rather none than one that only shares the word "job"');
});
test('a step brings its own fixes along, for whoever is stuck', () => {
  const { api } = make({ content: { ...CONTENT(), path: { stages: [stage('a', 'new', step('call-ship', { fixes: ['no-ship', 'gone', 'refuel'] }), step('land'))] } } });
  assert.deepEqual(api.coach().step.fixes, [{ id: 'no-ship', title: 'My ship is not in the hangar' }, { id: 'refuel', title: 'How do I refuel my ship?' }]);
  api.coachStep('call-ship', 'done');
  assert.deepEqual(api.coach().step.fixes, []);
});

// --- A plan for the time there is ---
test('a plan never takes longer than the time given', () => {
  const ways = (list) => rateWays(list, { money: 0, likes: [] }, { shipOf: () => null, rankOf: () => null });
  const sets = [[], [way('a')], [way('a', { minutes: 7 })], [way('a', { minutes: 0 })], [way('a', { minutes: 500 }), way('b', { minutes: 45, risk: 3 })], [way('shut', {}, { money: 1 })]];
  const steps = [[], [step('a')], [step('a', { minutes: 0 }), step('b', { minutes: 90 })], Array.from({ length: 40 }, (_, i) => step(`s${i}`, { minutes: 4 + (i % 9) }))];
  for (const w of sets) for (const s of steps) for (let minutes = 1; minutes < 400; minutes += 7) {
    const items = planFor(minutes, { steps: s, ways: ways(w) });
    const sum = items.reduce((n, i) => n + i.minutes, 0);
    assert.ok(sum <= minutes, `${sum} of ${minutes}`);
    assert.ok(items.every((i) => i.minutes > 0 && i.title && i.why));
  }
});
test('a plan: the next steps for a third of the time, then whole rounds of the best work, then five minutes to sell', () => {
  const { api } = make();
  const p = api.coachPlan(90);
  assert.equal(p.minutes, 90);
  assert.deepEqual(p.items.map((i) => [i.step, i.way, i.minutes]), [['bed', null, 5], ['lift', null, 5], ['call', null, 5], ['land', null, 5], ['jump', null, 5], ['job', null, 5], [null, 'courier', 30], ['sell', null, 5], [null, null, 5]], 'no second round fits, but one more step does');
  assert.match(p.items.at(-1).title, /sell/i);
  for (const id of STAGES.flatMap((s) => ids(s.steps))) api.coachStep(id, 'done');
  assert.deepEqual(api.coachPlan(90).items.map((i) => [i.step, i.way, i.minutes]), [[null, 'courier', 60], [null, null, 5]], 'a finished path leaves the time for work');
  api.coachSet({ minutes: 40 });
  assert.equal(api.coachPlan().minutes, 40);
  assert.equal(api.coachPlan('soon').minutes, 40);
  assert.equal(make().api.coachPlan().minutes, 60);
});
test('a plan without any work that fits goes on with the guide', () => {
  const content = CONTENT();
  content.money.ways = [way('long', { minutes: 300 })];
  assert.deepEqual(make({ content }).api.coachPlan(20).items.map((i) => i.step), ['bed', 'lift', 'call', 'land']);
  assert.deepEqual(make({ content: {} }).api.coachPlan(60), { minutes: 60, items: [], spare: 60 });
});
test('a plan does what can be done only once a single time, and goes on with other work', () => {
  const rich = { low: 90000, high: 90000, per: 'hour', from: 'player reports', date: null, patch: null };
  const plan = (first, once = [], steps = []) => planFor(125, { steps, ways: rateWays([way('trial', { pays: rich, ...first }), way('box')], { money: 0, likes: [] }, { shipOf: () => null, rankOf: () => null, onceOnly: (w) => once.includes(w.id) }) });
  const short = (items) => items.map((i) => [i.way ?? i.step, i.minutes]);
  assert.deepEqual(short(plan({})), [['trial', 120], [null, 5]]);
  assert.deepEqual(short(plan({ pays: null }, ['trial'])), [['box', 120], [null, 5]], 'a lesson is no work');
  const items = plan({}, ['trial']);
  assert.deepEqual(short(items), [['trial', 30], ['box', 90], [null, 5]]);
  assert.match(items[0].why, /^The best of the safer work open to you now\. You can do it only once\./);
  assert.match(items[1].why, /^The best work you can repeat\./);
  const both = planFor(125, { ways: rateWays([way('trial', { pays: rich }), way('second', { pays: { ...rich, low: 80000 } })], { money: 0, likes: [] }, { shipOf: () => null, rankOf: () => null, onceOnly: () => true }) });
  assert.match(both[1].why, /^The next best work\. You can do it only once\./);
  assert.deepEqual(short(plan({ name: 'Do the one-time trial' })), [['trial', 30], ['box', 90], [null, 5]], 'the words say it');
  assert.deepEqual(short(plan({ what: 'It pays well for a first job, which you can do once.' })), [['trial', 30], ['box', 90], [null, 5]]);
  const alone = planFor(125, { steps: Array.from({ length: 40 }, (_, i) => step(`s${i}`)), ways: rateWays([way('trial')], { money: 0, likes: [] }, { shipOf: () => null, rankOf: () => null, onceOnly: () => true }) });
  assert.deepEqual([alone.reduce((n, i) => n + i.minutes, 0), alone.filter((i) => i.way).length, alone.at(-1).step], [125, 1, null], 'nothing to repeat, so the guide goes on');
});
test('whether work can be done only once is read from the jobs it points to', () => {
  const content = CONTENT();
  const link = (id, q, more) => way(id, { go: { screen: 'missions', params: { q } }, ...more });
  content.path = { stages: [] };
  content.money.ways = [link('thief', 'thief', { pays: { low: 90000, high: 90000, per: 'hour', from: 'player reports', date: null, patch: null } }), link('boxes', 'move')];
  const data = world();
  data.wikiMissions.find((m) => m.uuid === 'j5').onceOnly = true;
  data.wikiMissions.find((m) => m.uuid === 'j1').onceOnly = true;
  const { api } = make({ content, data });
  assert.deepEqual(api.coachPlan(125).items.map((i) => [i.way, i.minutes]), [['thief', 30], ['boxes', 90], [null, 5]], 'of the boxes only one is like that');
});
test('without the jobs in the data the lessons are lessons all the same', () => {
  const content = CONTENT();
  content.path = { stages: [] };
  content.money.ways = [way('lesson', { name: 'Finish the tutorial jobs', pays: { low: 900000, high: 900000, per: 'round', from: 'player reports', date: null, patch: null }, go: { screen: 'missions', params: { q: 'Tutorial' } } }), way('box')];
  const { api } = make({ content, data: { ...world(), wikiMissions: [] } });
  api.coachSet({ level: 'settled' });
  assert.deepEqual(api.coach().advice.map((a) => a.way), ['box'], 'nobody who can fly is sent to the lessons');
  assert.deepEqual(api.coachPlan(125).items.map((i) => [i.way, i.minutes]), [['box', 120], [null, 5]], 'and nobody does them four times');
});
test('a plan has no more rounds than the work has left before the player is past its rank', () => {
  const rich = { low: 90000, high: 90000, per: 'hour', from: 'player reports', date: null, patch: null };
  const low = { standing: 'Neutral', minRep: 0, maxRep: 0 };
  const items = (jobs, have = 0, minutes = 245) => {
    const content = CONTENT();
    content.path = { stages: [] };
    content.money.ways = [way('trial', { pays: rich, jobs: [{ title: 'Trial haul' }] }), way('box')];
    const data = world();
    data.wikiMissions = jobs.map((more, i) => job(`h${i}`, 'Trial haul', more));
    const { api, ctx } = make({ content, data });
    if (have) ctx.book.setRep('Headhunters|FactionReputation', have);
    return api.coachPlan(minutes).items;
  };
  const short = (...args) => items(...args).map((i) => [i.title, i.minutes]);
  const end = ['Sell what you have and put your things away', 5];
  const gives = (amount) => ({ reputation: [{ faction: 'Headhunters', amount, scope: 'FactionReputation' }] });
  assert.deepEqual(short([{ ...low, ...gives(200) }]), [['Work trial, 4 times', 120], ['Work box, 4 times', 120], end], '800 reputation is the next rank, and four of these bring it');
  assert.match(items([{ ...low, ...gives(200) }])[0].why, /After that your rank is too high for these jobs\./);
  assert.match(items([{ ...low, ...gives(200) }])[1].why, /^The best work you can repeat\./);
  assert.deepEqual(short([{ ...low, ...gives(200) }], 500), [['Work trial, 2 times', 60], ['Work box, 6 times', 180], end], 'they have some of it already');
  assert.deepEqual(short([{ ...low, ...gives(200) }], 0, 65), [['Work trial, 2 times', 60], end]);
  assert.doesNotMatch(items([{ ...low, ...gives(200) }], 0, 65)[0].why, /After that/);
  assert.deepEqual(short([{ ...low, ...gives(200) }, gives(200)]), [['Work trial, 8 times', 240], end], 'one of them stays');
  const said = (jobs, ...more) => items(jobs, ...more)[0].why;
  const inTwo = [{ ...low, ...gives(200), systems: ['Stanton', 'Nyx'] }, { ...gives(200), systems: ['Nyx'] }];
  assert.match(said(inTwo), / After 4 rounds your rank is too high for all but the ones in Nyx\./, 'only some of the places still have one');
  assert.match(said(inTwo, 800), / With your rank only the ones in Nyx are left\./, 'and that is so already');
  assert.doesNotMatch(said(inTwo, 0, 125), /Nyx/, 'four rounds are fine everywhere');
  assert.doesNotMatch(said([{ ...low, ...gives(200) }, gives(200)]), /too high|are left/, 'there is still one everywhere');
  assert.deepEqual(short([{ ...low, ...gives(0) }]), [['Work trial, 8 times', 240], end], 'it brings no rank');
  assert.deepEqual(short([{ ...low, ...gives(200) }, { ...low, ...gives(100) }]), [['Work trial, 8 times', 240], end], 'the smaller ones go further');
});
test('a plan fills the time that the best work leaves', () => {
  const pays = (n) => ({ low: n, high: n, per: 'round', from: 'player reports', date: null, patch: null });
  const titan = { id: 'titan', name: 'Titan', cargo: 8, ore: 0, ground: false, rent: { price: 100, place: 'Area 18', old: false }, buy: null };
  const big = way('big', { minutes: 45, pays: pays(90000) });
  const small = way('small', { minutes: 30, pays: pays(20000) });
  const flown = way('flown', { minutes: 15, pays: pays(15000) }, { money: 100, ship: 'cargo', shipNames: ['Titan'], rentable: true });
  const plan = (minutes, ways, steps = []) => planFor(minutes, { steps, ways: rateWays(ways, { money: 900000, likes: [], minutes }, { shipOf: () => titan, rankOf: () => null }) });
  const short = (...args) => plan(...args).map((i) => [i.way ?? i.step, i.minutes]);
  assert.deepEqual(short(90, [big, small]), [['big', 45], ['small', 30], [null, 5]], 'one round of the best, and there are 40 minutes left');
  assert.match(plan(90, [big, small])[1].why, /^It fits into the time that is left\./);
  assert.deepEqual(short(95, [big, small]), [['big', 90], [null, 5]]);
  assert.deepEqual(short(70, [big, flown]), [['big', 45], [null, 5]], 'nobody rents a ship to fill a gap');
  assert.deepEqual(short(70, [big], Array.from({ length: 9 }, (_, i) => step(`s${i}`))), [['s0', 5], ['s1', 5], ['s2', 5], ['s3', 5], ['big', 45], [null, 5]]);
  assert.deepEqual(short(90, [big], [step('long', { minutes: 35 }), step('s1')]), [['big', 45], ['long', 35], ['s1', 5], [null, 5]], 'a step that is too long for its third comes after the work');
});
test('a plan does not repeat a job sooner than it comes up again', () => {
  const plan = (jobs, { minutes = 245, did = [] } = {}) => {
    const content = CONTENT();
    content.path = { stages: [] };
    content.money.ways = [way('trial', { pays: { low: 90000, high: 90000, per: 'hour', from: 'player reports', date: null, patch: null }, jobs: [{ title: 'Trial haul' }, { title: 'Small haul' }] }), way('box')];
    const data = world();
    data.wikiMissions = jobs.map(([title, more], i) => job(`h${i}`, title, { rewardMin: 90000, ...more }));
    const { api, you } = make({ content, data });
    for (const id of did) you.setDid(id, true);
    return api.coachPlan(minutes).items;
  };
  const short = (...args) => plan(...args).slice(0, -1).map((i) => [i.title, i.minutes]);
  const once = ['Trial haul', { onceOnly: true }];
  const slow = ['Small haul', { cooldown: '45m' }];
  assert.deepEqual(short([once, slow]), [['Work trial, 2 times', 60], ['Work box, 6 times', 180]], 'the test, one of the others, and then there is none for a while');
  assert.match(plan([once, slow])[0].why, / After that about 45 minutes go by before the job comes up again\./);
  assert.match(plan([once, slow])[1].why, /^The best work you can repeat\./);
  assert.deepEqual(short([once, slow], { did: ['h0'] }), [['Work trial', 30], ['Work box, 7 times', 210]], 'the test is behind them');
  for (const cooldown of ['45m', null]) assert.deepEqual(short([once, slow, ['Small haul', { cooldown, systems: ['Nyx'] }]]), [['Work trial, 2 times', 60], ['Work box, 6 times', 180]], 'nobody flies to another star system for the same small job');
  assert.deepEqual(short([once, ['Small haul', { cooldown: '45m', systems: ['Nyx'] }]]), [['Work trial, 2 times', 60], ['Work box, 6 times', 180]], 'unless there is none at home');
  assert.deepEqual(short([once, slow], { minutes: 40 }), [['Work trial', 30]], 'there is no time for a second one');
  assert.doesNotMatch(plan([once, slow], { minutes: 40 })[0].why, /comes up again/);
  assert.deepEqual(short([once, ['Small haul', { cooldown: '20m' }]]), [['Work trial, 8 times', 240]], 'back before the round is over');
  assert.deepEqual(short([once, slow, ['Small haul', {}]]), [['Work trial, 8 times', 240]], 'one of them is always there');
});
test('what an hour brings counts the time until a job comes up again', () => {
  const data = world();
  data.wikiMissions = [job('h0', 'Small haul', { rewardMin: 90000, cooldown: '2h' })];
  const content = CONTENT();
  content.money.ways = [way('haul', { jobs: [{ title: 'Small haul' }] }), way('box', { pays: { low: 120000, high: 120000, per: 'hour', from: 'player reports', date: null, patch: null } })];
  const { api } = make({ content, data });
  api.coachSet({ level: 'settled', minutes: 120 });
  assert.deepEqual(ids(api.coachWays().rows), ['box', 'haul'], '90,000 for half an hour, and then nothing for two');
  data.wikiMissions[0].cooldown = null;
  const often = make({ content, data }).api;
  often.coachSet({ level: 'settled', minutes: 120 });
  assert.deepEqual(ids(often.coachWays().rows), ['haul', 'box']);
});
test('a plan rents a ship only if this much time brings the rent in', () => {
  const pays = (n) => ({ low: n, high: n * 2, per: 'round', from: 'player reports', date: null, patch: null });
  const titan = { id: 'titan', name: 'Titan', cargo: 8, ore: 0, ground: false, rent: { price: 27000, place: 'Area 18', old: false }, buy: null };
  const flown = way('flown', { minutes: 10, pays: pays(10000) }, { money: 27000, ship: 'cargo', shipNames: ['Titan'], rentable: true });
  const plan = (minutes, more = {}, ways = [flown, way('foot', { minutes: 10, pays: pays(100) })]) => planFor(minutes, { ways: rateWays(ways, { money: 900000, likes: [], minutes, ...more }, { shipOf: () => titan, rankOf: () => null }) }).map((i) => i.way);
  assert.deepEqual([plan(35), plan(25), plan(25, { ship: titan })], [['flown', null], ['foot', null], ['flown', null]], 'three rounds for 27,000, two rounds, and with their own ship');
  assert.deepEqual(plan(25, {}, [flown]), [], 'nothing is better than a loss');
  assert.deepEqual(plan(60, {}, [way('flown', { pays: null }, flown.needs)]), [], 'nobody knows what it brings');
});
test('a plan without a ship does not end with putting one away', () => {
  const end = (needs) => planFor(60, { ways: rateWays([way('a', {}, needs)], { money: 0, likes: [], ship: { id: 'x', name: 'X', cargo: 9, ore: 0, ground: false } }, { shipOf: () => null, rankOf: () => null }) }).at(-1).title;
  assert.deepEqual([/ship/.test(end({ ship: 'none' })), /ship/.test(end({ ship: 'cargo' })), /ship/.test(end({ ship: 'any' }))], [false, true, true]);
});

// --- The money log ---
const log = (...rows) => moneyLog(rows.map(([minutes, money]) => ({ at: NOW + minutes * MIN, money })));
test('money log: what came in during one session, and what that is per hour', () => {
  assert.equal(moneyLog([]), null);
  assert.deepEqual(log([0, 50000]), { money: 50000, at: NOW, gained: null, perHour: null, since: NOW, list: [{ at: NOW, money: 50000 }] });
  assert.deepEqual([log([0, 50000], [10, 60000]).gained, log([0, 50000], [10, 60000]).perHour], [10000, null], 'too short to say');
  assert.equal(log([0, 50000], [20, 60000]).perHour, 30000);
  const three = log([0, 1000], [100, 5000], [120, 9000]);
  assert.deepEqual([three.gained, three.perHour, three.since, three.list.length], [8000, 4000, NOW, 3]);
});
test('money log: three hours without a number starts a new session', () => {
  assert.equal(log([0, 1000], [179, 9000]).gained, 8000);
  const next = log([0, 1000], [180, 9000]);
  assert.deepEqual([next.gained, next.perHour, next.since], [null, null, NOW + 3 * HOUR]);
  const later = log([0, 1000], [600, 9000], [660, 12000]);
  assert.deepEqual([later.gained, later.perHour, later.since], [3000, 3000, NOW + 10 * HOUR]);
});
test('money log: equal numbers earned nothing, and a number that goes down is no pay', () => {
  assert.deepEqual([log([0, 5000], [60, 5000]).gained, log([0, 5000], [60, 5000]).perHour], [0, null]);
  const spent = log([0, 100000], [60, 60000]);
  assert.deepEqual([spent.money, spent.gained, spent.perHour], [60000, -40000, null]);
  const cargo = log([0, 100000], [30, 20000], [120, 140000]);
  assert.deepEqual([cargo.gained, cargo.perHour], [40000, 20000], 'what the cargo cost is not earned money');
});
test('every number typed in is logged once, in both places, and only the last 500 stay', () => {
  const { api, ctx, wait } = make();
  assert.equal(api.coachSet({ money: 1000 }).log.money, 1000);
  assert.equal(api.coachSet({ money: 1000, risk: 1 }).log.list.length, 1, 'the same answer sent again is no new number');
  assert.equal(api.coachMoney(1000).log.list.length, 1, 'nor is pressing Enter twice');
  wait(30 * MIN);
  assert.equal(api.coachMoney(1000).log.list.length, 2, 'half an hour later it says that nothing came in');
  wait(30 * MIN);
  const s = api.coachMoney(21000);
  assert.deepEqual([s.me.money, s.log.gained, s.log.perHour, ctx.settings.get().budget], [21000, 20000, 20000, 21000]);
  for (const junk of [undefined, null, 'lots', NaN, -1, {}, []]) assert.equal(api.coachMoney(junk).log.list.length, 3);
  for (let i = 0; i < 510; i++) { wait(MIN); api.coachMoney(i); }
  assert.equal(api.coach().log.list.length, 500);
  assert.equal(api.coach().log.money, 509);
});
/** Rows of [minutes, money, how]: typed in, the "first" from the game after connecting, or one that came "later". The game said the last one again until then. */
const heard = (until, ...rows) => moneyLog(rows.map(([minutes, money, how]) => ({ at: NOW + minutes * MIN, money, ...(how && { told: true }), ...(how === 'first' && { start: true }) })), until === null ? undefined : NOW + until * MIN);
test('money log: with the game telling, a session begins with the first amount after connecting', () => {
  const s = heard(40, [0, 1000], [10, 5000, 'first'], [30, 9000, 'later']);
  assert.deepEqual([s.since, s.gained, s.perHour, s.money, s.at], [NOW + 10 * MIN, 4000, 8000, 9000, NOW + 40 * MIN], 'what was typed before that is another story');
  const again = heard(30, [0, 1000, 'first'], [5, 7000, 'later'], [20, 7000, 'first']);
  assert.deepEqual([again.since, again.gained, again.perHour], [NOW + 20 * MIN, null, null]);
});
test('money log: hours without a change are no new session while the game tells, and they count for the pay per hour', () => {
  const rows = [[0, 1000, 'first'], [10, 51000, 'later']];
  assert.equal(heard(null, ...rows).perHour, null, 'after ten minutes it is too early to say');
  assert.deepEqual([20, 60, 300].map((until) => heard(until, ...rows).perHour), [150000, 50000, 10000]);
  const late = heard(300, ...rows, [290, 61000, 'later']);
  assert.deepEqual([late.since, late.gained, late.perHour], [NOW, 60000, 12000]);
});
test('money log: an amount typed over the one from the game counts from when it was typed', () => {
  const s = heard(60, [0, 1000, 'first'], [10, 51000, 'later'], [30, 21000]);
  assert.deepEqual([s.at, s.gained, s.perHour, s.since], [NOW + 30 * MIN, 20000, 40000, NOW]);
  const day = heard(null, [0, 1000, 'first'], [10, 51000, 'later'], [24 * 60, 70000]);
  assert.deepEqual([day.since, day.gained], [NOW + DAY, null], 'the next evening starts anew');
});

// --- Milestones ---
test('milestones are saved the moment they are first seen, and only once', () => {
  const { api, wait, book, dir } = make();
  api.coachMoney(600000);
  assert.deepEqual(api.coach().reached.map((r) => [r.id, r.name, r.at]), [['money-100000', 'Your first 100,000 aUEC', NOW], ['money-500000', 'Your first 500,000 aUEC', NOW]]);
  wait(DAY);
  api.coachMoney(20);
  api.coachMoney(700000);
  assert.deepEqual(api.coach().reached.map((r) => r.at), [NOW, NOW], 'losing it and earning it again changes nothing');
  api.coachStep('bed', 'done');
  assert.equal(api.coach().reached.length, 2);
  api.coachStep('lift', 'done');
  assert.deepEqual(api.coach().reached.at(-1), { id: 'stage-wake', name: 'Finished "Stage wake"', at: NOW + DAY }, 'the newest comes last');
  api.coachStep('lift', 'undo');
  assert.equal(api.coach().reached.length, 3, 'what was reached stays');
  assert.deepEqual(Object.keys(book().coach.reached).sort(), ['money-100000', 'money-500000', 'stage-wake']);
  assert.equal(make({ dir }).api.coach().reached.length, 3);
});
test('milestones: blueprints, a finished goal and the first higher rank', () => {
  const { api, ctx } = make();
  const reached = () => ids(api.coach().reached);
  ctx.book.setOwned('bp0', true);
  assert.deepEqual(reached(), ['blueprint-1']);
  for (let i = 1; i < 10; i++) ctx.book.setOwned(`bp${i}`, true);
  assert.ok(reached().includes('blueprint-10'));
  const g = ctx.book.addGoal({ title: 'Mine', steps: [{ text: 'a' }, { text: 'b' }] });
  ctx.book.check(g.id, g.steps[0].id, true);
  assert.ok(!reached().includes('goal'));
  ctx.book.check(g.id, g.steps[1].id, true);
  assert.ok(reached().includes('goal'));
  ctx.book.addGoal({ title: 'Empty' });
  ctx.book.setRep('Headhunters|FactionReputation', 799);
  assert.ok(!reached().includes('rank'));
  ctx.book.setRep('Headhunters|FactionReputation', 800);
  assert.ok(reached().includes('rank'));
});
test('the next milestone is the one that is closest', () => {
  const { api } = make();
  assert.deepEqual(api.coach().nextMilestone, { id: 'stage-wake', name: 'Finish "Stage wake"', left: '2 steps', have: 0, of: 2 });
  api.coachStep('bed', 'done');
  assert.deepEqual(api.coach().nextMilestone, { id: 'stage-wake', name: 'Finish "Stage wake"', left: '1 step', have: 1, of: 2 });
  assert.deepEqual(api.coachMoney(55000).nextMilestone, { id: 'money-100000', name: 'Your first 100,000 aUEC', left: '45,000 aUEC', have: 55000, of: 100000 });
  assert.equal(api.coachMoney(100000).nextMilestone.id, 'stage-wake');
  assert.equal(api.coachStep('lift', 'skip').nextMilestone.id, 'money-500000', 'a stage that is over is not ahead any more');
  assert.equal(api.coachSet({ level: 'settled' }).nextMilestone.id, 'money-500000');
});
test('the next milestone counts the money they have, also where no amount was ever noted with its time', () => {
  const { api, ctx } = make();
  for (let s = api.coach().step ?? (api.coachSet({ on: true }), api.coach().step); s; s = api.coach().step) api.coachStep(s.id, 'done');
  const next = () => { const { reached, nextMilestone: { name, left, have, of } } = api.coach(); return [ids(reached).filter((id) => /^money/.test(id)), name, left, have, of]; };
  ctx.settings.set({ budget: 214500 }); // typed in as what to spend under Trade, before the helper kept a list of amounts
  assert.equal(api.coach().me.money, 214500);
  assert.deepEqual(next(), [[], 'Your first 500,000 aUEC', '285,500 aUEC', 214500, 500000], 'nobody knows when they had their first 100,000, so nothing is said about it');
  api.coachMoney(230000);
  assert.deepEqual(next(), [['money-100000'], 'Your first 500,000 aUEC', '270,000 aUEC', 230000, 500000]);
});
test('the next milestone has its numbers, for a gauge', () => {
  const { api, ctx } = make();
  ctx.book.setRep('Headhunters|FactionReputation', 700);
  assert.deepEqual(api.coach().nextMilestone, { id: 'rank', name: 'Your first higher rank', left: '100 points', have: 700, of: 800 });
  const [goal] = milestones({ stages: [], log: [], owned: 9, goals: [], ranks: [] }).filter((m) => m.id === 'goal');
  assert.deepEqual([goal.left, goal.have, goal.of], ['1 goal', null, null], 'no goal has been set, so there is nothing to count');
  assert.deepEqual(nextMilestone(milestones({ stages: [], log: [], owned: 9, goals: [], ranks: [] }), {}), { id: 'blueprint-10', name: 'Ten blueprints', left: '1 blueprint', have: 9, of: 10 });
  assert.deepEqual(nextMilestone(milestones({ stages: [], log: [], owned: 10, goals: [{ done: 3, total: 4 }], ranks: [] }), {}), { id: 'goal', name: 'Your first finished goal', left: '1 step', have: 3, of: 4 });
});

// --- What the game tells ---
test('an amount from the game goes where a typed one goes, and what to spend goes along', () => {
  const { api, ctx, events, wait, book } = make();
  ctx.coach.told.money(214500, ctx.now(), true);
  assert.deepEqual([api.coach().me.money, api.coach().log.money, ctx.settings.get().budget], [214500, 214500, 214500], 'nobody had chosen what to spend');
  assert.deepEqual(events, ['settings'], 'whoever writes down more says "book" once for all of it');
  assert.deepEqual(book().told, { money: NOW });
  wait(30 * MIN);
  ctx.coach.told.money(224500, ctx.now(), false);
  assert.deepEqual([api.coach().log.gained, api.coach().log.perHour, ctx.settings.get().budget], [10000, 20000, 224500]);
});
test('an amount to spend that the player chose stays', () => {
  const { api, ctx, events } = make();
  api.coachMoney(20000);
  ctx.settings.set({ budget: 5000 });
  events.length = 0;
  ctx.coach.told.money(90000, ctx.now(), true);
  assert.deepEqual([api.coach().me.money, ctx.settings.get().budget, events], [90000, 5000, []]);
  const other = make();
  other.ctx.settings.set({ budget: 30000 });
  other.ctx.coach.told.money(90000, NOW, true);
  assert.equal(other.ctx.settings.get().budget, 30000, 'also when the helper knew nothing about the money yet');
});
test('a sum that was only there for a moment is a milestone all the same', () => {
  const { api, ctx, wait } = make();
  for (const [money, first] of [[40000, true], [1200000], [30000], [25000]]) { ctx.coach.told.money(money, ctx.now(), first); wait(10000); }
  assert.deepEqual(ids(api.coach().reached), ['money-100000', 'money-500000', 'money-1000000']);
  assert.equal(api.coach().log.money, 25000);
});
test('the ship they fly goes where a chosen one goes, with its hold if it has one', () => {
  const { api, ctx, book } = make();
  const now = () => [api.coach().me.shipId, ctx.settings.get().shipId, ctx.settings.get().scu];
  ctx.coach.told.ship('titan', NOW);
  assert.deepEqual([now(), book().told], [['titan', 'titan', 8], { ship: NOW, shipId: 'titan', scu: 8 }]);
  ctx.coach.told.ship('b6b59889', NOW + 5);
  assert.deepEqual([now(), book().told], [['b6b59889', 'b6b59889', 8], { ship: NOW + 5, shipId: 'b6b59889', scu: 8 }], 'a fighter leaves the cargo space alone');
  ctx.coach.told.ship('prospector', NOW);
  assert.deepEqual([now(), book().told.scu], [['prospector', 'prospector', 8], 8], 'room for ore is no room for cargo');
  ctx.coach.told.ship('nobody knows it', NOW);
  assert.equal(now()[0], 'prospector');
});
test('whoever empties the ship gets rid of the cargo space that came from the game too, but not of one they chose', () => {
  const { api, ctx, book } = make();
  const { scu } = ctx.settings.get();
  const now = () => { const { shipId, scu: space } = ctx.settings.get(); return [shipId, space, book().told]; };
  ctx.coach.told.ship('titan', NOW);
  ctx.coach.told.ship('b6b59889', NOW); // the space is still that of the one before
  api.coachSet({ shipId: null });
  assert.deepEqual(now(), ['', scu, {}]);
  ctx.coach.told.ship('titan', NOW);
  api.coachSet({ shipId: 'b6b59889' });
  assert.deepEqual(now(), ['b6b59889', 8, { shipId: 'titan', scu: 8 }]);
  api.coachSet({ shipId: '' });
  assert.deepEqual(now(), ['', scu, {}], 'also when they picked another one meanwhile');
  ctx.coach.told.ship('titan', NOW);
  ctx.settings.set({ scu: 20 });
  api.coachSet({ shipId: null });
  assert.deepEqual(now(), ['', 20, {}]);
});
test('a cargo space the player typed is theirs, also if it is just what the ship from the game has', (t) => {
  const { api, player, ctx, book } = make();
  const space = () => ctx.settings.get().scu;
  ctx.coach.told.ship('titan', NOW);
  player.setSettings({ scu: 20 });
  player.setSettings({ scu: 8 });
  assert.equal(book().told.scu, undefined);
  api.coachSet({ shipId: null });
  assert.equal(space(), 8);
  ctx.coach.told.ship('titan', NOW);
  player.setSettings({ shipId: 'b6b59889', scu: 8 });
  api.coachSet({ shipId: null });
  assert.equal(space(), 8, 'with another ship picked too');
  ctx.coach.told.ship('titan', NOW);
  t.mock.method(console, 'error', () => {});
  t.mock.method(fs, 'writeFileSync', () => { throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); });
  assert.equal(player.setSettings({ scu: 8 }).scu, 8, 'on a full disk it counts too, without a complaint');
  t.mock.restoreAll();
  ctx.book.keep();
  assert.equal(book().told.scu, undefined, 'and is saved as soon as there is room');
});
test('an amount the player types on a full disk counts, and is saved as soon as there is room', (t) => {
  const { api, ctx, book } = make();
  ctx.coach.told.money(1007, NOW, true);
  t.mock.method(console, 'error', () => {});
  t.mock.method(fs, 'writeFileSync', () => { throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); });
  assert.throws(() => api.coachMoney(5000003), /could not be saved/);
  assert.deepEqual([api.coach().me.money, ctx.settings.get().budget], [5000003, 5000003]);
  t.mock.restoreAll();
  ctx.book.keep();
  assert.deepEqual([book().coach.money, book().told.money], [5000003, undefined]);
});
test('whoever empties money and ship finds nothing of them in the settings, even when the notebook can\'t be saved', (t) => {
  const { api, ctx, dir, book } = make();
  ctx.coach.told.money(7654321, NOW, true);
  ctx.coach.told.ship('titan', NOW);
  t.mock.method(console, 'error', () => {});
  const rename = fs.renameSync;
  t.mock.method(fs, 'renameSync', (from, to) => { if (path.basename(to) === 'book.json') throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); return rename(from, to); });
  assert.throws(() => api.coachSet({ money: null, shipId: null }), /could not be saved/);
  t.mock.restoreAll();
  assert.doesNotMatch(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'), /7654321|titan|"scu": 8\b/);
  ctx.book.keep();
  assert.deepEqual([book().told, book().coach.money, book().coach.shipId, book().coach.log, book().coach.reached], [{}, null, null, [], {}]);
});
test('a milestone that stays because the player typed the amount too has the day they typed it', () => {
  const { api, ctx, wait, book } = make();
  ctx.coach.told.money(1200000, ctx.now(), true);
  wait(DAY);
  api.coachMoney(150000);
  wait(DAY);
  api.coachMoney(600000);
  api.coachSet({ money: null });
  assert.deepEqual(book().coach.reached, { 'money-100000': NOW + DAY, 'money-500000': NOW + 2 * DAY });
});
test('many evenings of news from the game push nothing out that the player typed', () => {
  const { api, ctx, wait } = make();
  const evenings = () => ctx.book.once(() => { for (let evening = 0; evening < 30; evening++) { wait(DAY); for (let i = 0; i < 20; i++) { wait(10 * MIN); ctx.coach.told.money(1000 * evening + i, ctx.now(), !i); } } });
  api.coachMoney(1200000);
  evenings();
  assert.equal(api.coach().log.list.length, 500);
  api.coachSet({ money: null });
  assert.deepEqual([api.coach().log.list.map((x) => x.money), ids(api.coach().reached)], [[1200000], ['money-100000', 'money-500000', 'money-1000000']]);
  const other = make();
  other.api.coachMoney(150000);
  other.ctx.coach.told.money(6000000, NOW, true);
  other.api.coachSet({ money: null });
  assert.deepEqual(ids(other.api.coach().reached), ['money-100000'], 'what only the game told goes');
});
test('each of them is one change of the settings, and one save of these and of the notebook', (t) => {
  const { ctx, events } = make();
  const saves = t.mock.method(fs, 'renameSync');
  ctx.coach.told.money(5000, NOW, true);
  assert.deepEqual([events, saves.mock.callCount()], [['settings'], 2]);
  ctx.coach.told.ship('cutter', NOW);
  assert.deepEqual([events, saves.mock.callCount()], [['settings', 'settings'], 4]);
  ctx.coach.told.money(5000, NOW + MIN, true);
  assert.deepEqual([events.length, saves.mock.callCount()], [2, 5], 'the same amount after a new start changes nothing about what to spend');
});
test('what the game saw ticks the steps that are still open on the way, and the guide moves on', () => {
  const { api, ctx } = make();
  assert.equal(ctx.coach.see(['bed']), null, 'the guide is only on offer yet');
  api.coachSet({ asked: true });
  api.coachStep('lift', 'skip');
  assert.deepEqual(ctx.coach.see(['bed', 'lift', 'call', 'nope']), [{ id: 'bed', title: 'Title bed' }, { id: 'call', title: 'Title call' }]);
  assert.deepEqual([api.coach().step.id, api.coachPath()[0].steps.map((x) => x.state)], ['land', ['done', 'skipped']]);
  assert.deepEqual(ctx.coach.see(['bed', 'call']), []);
  api.coachJump('bed');
  assert.deepEqual([ctx.coach.see(['bed']), api.coach().step.id], [[], 'bed'], 'whoever reads an old step once more is not sent on');
  api.coachJump('land');
  assert.deepEqual(ctx.coach.see(['jump']).map((x) => x.id), ['jump']);
  assert.equal(api.coach().step.id, 'land', 'a later step does not take the current one along');
  api.coachSet({ on: false });
  assert.equal(ctx.coach.see(['land']), null);
});
test('steps the player knew before are not on their way', () => {
  const { api, ctx } = make();
  api.coachSet({ asked: true, level: 'flying' });
  assert.deepEqual(ctx.coach.see(['bed', 'lift', 'call']).map((x) => x.id), ['call']);
  api.coachJump('bed');
  assert.deepEqual(ctx.coach.see(['bed']).map((x) => x.id), ['bed'], 'unless they went back to one');
  api.coachSet({ level: 'settled' });
  assert.deepEqual(ctx.coach.see(['land']), [], 'nothing is left to do');
});

// --- Advice ---
const unrented = () => { const data = world(); data.uexVehicleRent = data.uexVehicleRent.filter((r) => r.id_vehicle !== 11); return data; }; // nobody rents out a Titan
test('advice: at most three, the most useful first, each with a reason', () => {
  const { api, ctx } = make({ data: unrented() });
  api.coachSet({ money: 600, likes: ['mining'], risk: 2 });
  assert.deepEqual(api.coach().advice[0], { text: 'Work dig', why: 'It needs no money, and you like mining. Players reported 20,000 to 40,000 aUEC an hour.', go: { screen: 'coach', params: { tab: 'money', id: 'dig' } }, way: 'dig' }, 'nearly no money');
  api.coachSet({ money: 200000 });
  const { advice } = api.coach();
  assert.ok(advice.length <= 3 && advice.every((a) => a.text && a.why && a.go));
  assert.equal(new Set(advice.map((a) => a.text)).size, advice.length);
  assert.deepEqual(advice.find((a) => a.go.screen === 'ships'), { text: 'Rent the Prospector for a day', why: 'You like mining. It costs 70,000 aUEC a day at CenterMass, Area 18, an old price, and you have that.', go: { screen: 'ships', params: { id: 'prospector' } }, way: null });
  assert.match(api.coachSet({ money: 90000 }).advice.find((a) => a.go.screen === 'ships').why, /most of what you have/);
  api.coachSet({ money: 1090000, shipId: 'cutter', likes: ['hauling'] });
  const next = api.coach().advice.find((a) => a.go.screen === 'ships');
  assert.deepEqual([next.text, next.why], ['Save up for the Titan', 'It costs 1,290,000 aUEC at CenterMass, Area 18, and you are 200,000 aUEC short. At what your best work pays, that is about 3 to 4 hours.'], '200,000 at 50,000 to 70,000 an hour, and no renting of what their own ship can do');
  ctx.book.setRep('Headhunters|FactionReputation', 790);
  const rank = api.coach().advice.find((a) => /Jr\. Contractor/.test(a.text));
  assert.deepEqual(rank, { text: 'One more job makes you Jr. Contractor with Headhunters', why: 'You have 790 of 800 points. "Move one box" gives 50.', go: { screen: 'reputation', params: { id: 'Headhunters|FactionReputation' } }, way: null });
});
test('advice: the next ship follows the one they have, fits what they like, and earns something', () => {
  const offerOf = (price) => ({ price, shop: 'Shop', place: 'Lorville, Hurston', old: false });
  const list = [
    ['aurora', [], ['jobs', 'ship combat'], 900000], ['stv', ['aurora'], ['other'], 75000], ['titan', ['aurora'], ['ship combat', 'hauling', 'jobs'], 1290000, 27000], ['golem', ['aurora'], ['mining'], 1000000, 15000],
    ['cutlass', ['titan'], ['ship combat', 'hauling', 'trading'], 2000000, 50000], ['roc', ['cutlass'], ['mining'], 98000, 2400], ['prospector', ['golem'], ['mining'], 2780000, 70000],
  ];
  const CARGO = { titan: 8, cutlass: 46, freighter: 100, ox: 64 };
  const facts2 = (id) => ({ id, name: id, cargo: CARGO[id] ?? 0, ore: ['golem', 'prospector', 'roc'].includes(id) ? 32 : 0, ground: id === 'roc', fighter: false, salvage: false, medical: false, starter: ['mustang', 'ox'].includes(id) });
  const next = (own, likes, money = 0) => advise({
    me: { money, likes, ship: own && facts2(own) }, ways: [], goal: null, rank: null,
    ships: list.map(([key, after, kinds, buy, rent]) => ({ id: key, key, after, name: key, kinds, ship: facts2(key), mine: key === own, liked: kinds.some((k) => likes.includes(k)), need: buy > money ? buy - money : null, buy: offerOf(buy), rent: rent ? offerOf(rent) : null, canRent: !!rent && rent <= money })),
  }).map((a) => a.text);
  assert.deepEqual(next(null, []), ['Save up for the titan'], 'can do the most of those that follow a first ship, and the cheaper car earns nothing');
  assert.deepEqual(next(null, ['mining']), ['Save up for the golem'], 'the cheaper one needs a ship that carries it');
  assert.deepEqual(next(null, ['mining'], 20000), ['Rent the golem for a day']);
  assert.deepEqual(next(null, ['ship combat']), ['Save up for the titan'], 'nobody saves up for the ship they start with');
  assert.deepEqual([next('titan', []), next('cutlass', ['mining']), next('golem', ['mining'])], [['Save up for the cutlass'], ['Save up for the roc'], ['Save up for the prospector']]);
  assert.deepEqual(next('cutlass', ['hauling']), [], 'not a smaller one of what they have');
  assert.deepEqual(next('freighter', []), [], 'a ship the texts do not know says nothing about the next one');
  assert.deepEqual(next('mustang', []), ['Save up for the titan'], 'but one that people start with is as good as the first ones in the texts');
  assert.deepEqual(next('ox', ['hauling']), [], 'unless it has more room than the next one');
});
test('advice: a ship to rent or to save up for is a step up for the work they like', () => {
  const offerOf = (price) => ({ price, shop: 'Shop', place: 'Lorville, Hurston', old: false });
  const list = [['fighter', [], ['ship combat'], 2300000], ['lighter', ['fighter'], ['ship combat'], 1900000], ['heavier', ['fighter'], ['ship combat'], 4600000], ['cutter', [], ['salvage'], 2500000, 69000], ['twin', [], ['salvage'], 1800000, 28000], ['giant', ['cutter'], ['salvage'], 8000000, 223000], ['buggy', ['fighter'], ['on foot', 'other'], 75000, 1800], ['truck', ['fighter'], ['ship combat', 'hauling'], 2600000, 50000]];
  const room = { cutter: 12, twin: 16, giant: 224, truck: 46 };
  const facts2 = (id) => ({ id, name: id, cargo: room[id] ?? 0, ore: 0, ground: id === 'buggy', fighter: ['fighter', 'lighter', 'heavier', 'truck'].includes(id), salvage: ['cutter', 'twin', 'giant'].includes(id), medical: false, buy: offerOf(list.find((x) => x[0] === id)[3]) });
  const told = (own, likes, money, only = list.map((x) => x[0])) => advise({
    me: { money, likes, ship: facts2(own) }, ways: [], goal: null, rank: null,
    ships: list.filter((x) => only.includes(x[0])).map(([key, after, kinds, buy, rent]) => ({ id: key, key, after, name: key, kinds, ship: facts2(key), mine: key === own, liked: kinds.some((k) => likes.includes(k)), need: buy > money ? buy - money : null, buy: offerOf(buy), rent: rent ? offerOf(rent) : null, canRent: !!rent && rent <= money })),
  }).map((a) => a.text);
  assert.deepEqual(told('fighter', ['ship combat'], 100000, ['fighter', 'lighter', 'heavier']), ['Save up for the heavier'], 'not for a cheaper one of the same kind');
  assert.deepEqual(told('fighter', [], 100000, ['fighter', 'lighter', 'heavier']), ['Save up for the heavier']);
  assert.deepEqual(told('cutter', ['salvage'], 100000), ['Save up for the giant'], 'one with a little more room is nothing new to try');
  assert.deepEqual(told('fighter', ['on foot'], 100000), [], 'nobody needs a buggy for jobs on foot');
  assert.deepEqual(told('fighter', ['hauling', 'on foot'], 100000), ['Rent the truck for a day'], 'it can also fight, but they have no hold yet');
});
test('advice and plan name the rent if the work needs a ship first', () => {
  const { api } = make();
  api.coachSet({ money: 20000, likes: ['hauling'], risk: 2 });
  assert.equal(api.coach().advice[0].why, 'You like hauling cargo, and you can start now. The Cutter rents for 9,000 aUEC a day at CenterMass, Area 18. Players reported 50,000 to 70,000 aUEC an hour.');
  assert.match(api.coachPlan(60).items.find((x) => x.way).why, /The Cutter rents for 9,000 aUEC a day at CenterMass, Area 18\. Players/);
  assert.deepEqual(api.coach().advice.map((a) => a.text), ['Work haul', 'Save up for the Titan'], 'the rent was named before, so it is no second advice');
  api.coachSet({ shipId: 'cutter' });
  assert.doesNotMatch(api.coach().advice[0].why, /rents/);
  api.coachSet({ shipId: null, money: 100000, likes: ['trading'], risk: 3 });
  assert.match(api.coach().advice[0].why, /The Titan rents for 27,000 aUEC a day at CenterMass, Area 18, and in all it takes 77,000 aUEC to start\./);
});
test('advice and plan call something the best of the safer work as long as nobody said how much danger is okay', () => {
  const content = CONTENT();
  content.money.ways = [way('calm', { pays: { ...REPORTED, low: 20000 } }), way('wild', { risk: 5, pays: { ...REPORTED, low: 90000, high: 90000 } })];
  const { api } = make({ content });
  const said = (me) => { api.coachSet({ level: 'settled', money: 50000, ...me }); const [a] = api.coach().advice; const p = api.coachPlan(60).items.find((i) => i.way); return [a.way, a.why.split('.')[0], p.way, p.why.split('.')[0]]; };
  assert.deepEqual(said({}), ['calm', 'Of the safer work open to you now, this suits you best', 'calm', 'The best of the safer work open to you now']);
  assert.deepEqual(said({ risk: 5 }), ['wild', 'Of all the work open to you now, this suits you best', 'wild', 'The best work open to you now']);
  content.money.ways = [way('wild', { risk: 5 })];
  const only = make({ content }).api;
  only.coachSet({ level: 'settled', money: 50000 });
  assert.match(only.coach().advice[0].why, /^Of all the work/, 'nothing safer is open');
});
test('advice: work that takes most of their money says so', () => {
  const { api } = make();
  api.coachSet({ money: 100000, likes: ['trading'], risk: 3 });
  assert.match(api.coach().advice[0].why, /to start\. That is most of what you have\. Players/);
  assert.doesNotMatch(api.coachSet({ money: 200000 }).advice[0].why, /most of what you have/);
});
test('advice: the hours to the next ship go by work that can be repeated, from its best to its worst pay', () => {
  const pays = (low, high) => ({ low, high, per: 'hour', from: 'player reports', date: null, patch: null });
  const why = (ways, money = 1090000, data = unrented()) => { const { api } = make({ content: { ...CONTENT(), money: { ways } }, data }); return api.coachSet({ level: 'earning', money, shipId: 'cutter', likes: ['hauling'] }).advice.find((a) => /^Save up/.test(a.text)).why; };
  const end = (...args) => /\. (At what .*)$/.exec(why(...args))?.[1];
  assert.equal(end([way('a', { pays: pays(20000, 100000) })]), 'At what your best work pays, that is about 2 to 10 hours.');
  assert.equal(end([way('a', { pays: pays(100000, 100000) })]), 'At what your best work pays, that is about 2 hours.');
  assert.equal(end([way('a', { pays: pays(100000, 900000) })]), 'At what your best work pays, that is up to 2 hours.');
  assert.equal(end([way('a', { pays: pays(900000, 900000) })]), 'At what your best work pays, that is less than an hour.');
  const data = unrented();
  data.wikiMissions.find((m) => m.uuid === 'j5').onceOnly = true;
  const once = way('trial', { pays: pays(900000, 900000), go: { screen: 'missions', params: { q: 'thief' } } });
  assert.equal(end([once, way('box', { pays: pays(100000, 100000) })], 1090000, data), 'At what "Work box" pays, that is about 2 hours.');
  assert.equal(end([once], 1090000, data), undefined, 'nothing to count with');
  assert.equal(end([way('flown', { pays: pays(10000, 59000) }, { money: 9000, ship: 'fighter', shipNames: ['Cutter'], rentable: true })]), 'At what your best work pays, that is about 3 to 20 hours.', 'their own ship is named, so there is no rent');
  assert.equal(why([way('a', { pays: pays(100000, 100000) })], 0), 'It costs 1,290,000 aUEC at CenterMass, Area 18. At what your best work pays, that is about 13 hours.', 'nobody with nothing has to hear how much that is short');
});
test('advice: work that ends before the money is there does not count for the hours to the next ship', () => {
  const pays = (low) => ({ low, high: low, per: 'hour', from: 'player reports', date: null, patch: null });
  const why = (money) => {
    const data = unrented();
    data.wikiMissions = [job('h1', 'Trial haul', { standing: 'Neutral', minRep: 0, maxRep: 0, reputation: [{ faction: 'Headhunters', amount: 200, scope: 'FactionReputation' }] })];
    const { api } = make({ content: { ...CONTENT(), money: { ways: [way('trial', { pays: pays(100000), jobs: [{ title: 'Trial haul' }] }), way('box', { pays: pays(50000) })] } }, data });
    return /At what (.*)$/.exec(api.coachSet({ level: 'earning', money, shipId: 'cutter', likes: ['hauling'] }).advice.find((a) => /^Save up/.test(a.text)).why)[1];
  };
  assert.equal(why(1090000), 'your best work pays, that is about 2 hours.', 'four rounds of half an hour bring the 200,000');
  assert.equal(why(990000), '"Work box" pays, that is about 6 hours.', 'but not 300,000');
});
test('advice: the job for a close rank is one they can get', () => {
  const data = world();
  data.wikiFactions.push({ uuid: 'gg', name: 'Guild', scope: 'Guild', ranks: [{ name: 'Guest', min: 0 }, { name: 'Member', min: 500 }] });
  const gives = (amount) => [{ faction: 'Headhunters', amount, scope: 'FactionReputation' }];
  data.wikiMissions = [job('x1', 'Guild work', { reputation: gives(900), needs: [{ faction: 'Guild', scope: 'Guild', name: 'Member', min: 500, max: null }] }), job('x2', 'Second part', { reputation: gives(700), hasPrerequisites: true }), job('x3', 'First day', { reputation: gives(600), onceOnly: true }), job('x4', 'Any day', { reputation: gives(30) })];
  const said = (d, did = {}) => { const { api, ctx } = make({ data: d }); ctx.book.get().did = did; ctx.book.setRep('Guild|Guild', 0); ctx.book.setRep('Headhunters|FactionReputation', 790); return api.coach().advice.find((a) => /Jr\. Contractor/.test(a.text)).why; };
  assert.equal(said(data), 'You have 790 of 800 points. "Any day" gives 30.');
  data.wikiMissions.splice(2, 2);
  assert.equal(said(data), 'You have 790 of 800 points. "Second part" gives 700. Something to check first: it comes after other jobs.', 'what the check says about it');
  data.wikiMissions.splice(1, 1);
  assert.equal(said(data), 'You have 790 of 800 points.');
  data.wikiMissions.push(job('x5', 'First night', { reputation: gives(600), onceOnly: true }));
  assert.equal(said(data), 'You have 790 of 800 points. "First night" gives 600.');
  assert.equal(said(data, { x5: NOW }), 'You have 790 of 800 points.', 'they had it already');
});
test('advice: a goal in progress is remembered', () => {
  const content = { ...CONTENT(), money: { ways: [] }, kits: { kits: [], checks: [], ships: [], mistakes: [] } };
  const { api, ctx } = make({ content });
  assert.deepEqual(api.coach().advice, []);
  const g = ctx.book.addGoal({ title: 'Build a gun', steps: [{ text: 'Find iron' }, { text: 'Craft it' }] });
  const [a] = api.coach().advice;
  assert.match(`${a.text} ${a.why}`, /Build a gun.*Find iron/);
  assert.deepEqual(a.go, { screen: 'goals', params: { id: g.id } });
});

// --- The rest of the app ---
test('the start page gets the step in short, and an offer as long as nobody has answered', () => {
  const { api, ctx } = make();
  const step1 = { id: 'bed', title: 'Title bed', why: 'Why bed.', stage: 'Stage wake', n: 1, of: 7 };
  assert.deepEqual(ctx.coach.summary(), { on: false, asked: false, step: step1 });
  api.coachSet({ asked: true });
  assert.deepEqual(ctx.coach.summary(), { on: true, asked: true, step: step1 });
  api.coachSet({ on: false });
  assert.deepEqual([ctx.coach.summary().on, ctx.coach.summary().asked], [false, true]);
  api.coachSet({ on: true, level: 'settled' });
  assert.deepEqual(ctx.coach.summary(), { on: true, asked: true, step: null });
});
test('without any content files nothing breaks', () => {
  const { api } = make({ content: {} });
  const s = api.coach();
  assert.deepEqual([s.step, s.then, s.stages, s.advice, s.finished], [null, [], [], [], false]);
  assert.deepEqual([api.coachPath(), api.coachKits(), api.coachWays().rows, api.coachShips().rows, api.coachHelp().rows, api.coachHelp().common], [[], [], [], [], [], []]);
});
test('unknown ids give null, and junk never throws', () => {
  const { api } = make();
  for (const call of ['coachWay', 'coachAnswer', 'coachStep', 'coachJump']) for (const id of ['nope', undefined, null, 5, {}, [], '__proto__', 'constructor']) assert.equal(api[call](id, 'done'), null, `${call} ${String(id)}`);
  assert.equal(api.coachStep('bed', 'eat').step.id, 'bed');
  for (const fn of Object.values(api)) for (const junk of [undefined, null, 'nope', 5, NaN, [], [null], { q: 5, kind: {}, money: 'x', minutes: -1, crew: 7, risk: 'high', part: [], likes: [{}] }, () => {}]) assert.doesNotThrow(() => fn(junk, junk));
});
test('what the screens get can be sent to them', () => {
  const { api } = make();
  api.coachSet({ money: 5000, likes: ['mining'], shipId: 'cutter' });
  for (const got of [api.coach(), api.coachPath(), api.coachWays(), api.coachWay('haul'), api.coachWay('trade'), api.coachShips(), api.coachKits(), api.coachHelp(), api.coachAnswer('no-ship'), api.coachPlan(60)]) assert.deepEqual(structuredClone(got), got);
});
test('search and rows work on their own', () => {
  const rows = helpRows(CONTENT());
  assert.equal(findHelp(rows, { q: 'scu' })[0].id, 'scu');
});
test('the content that ships with the app opens everywhere', () => {
  const dir = path.join(__dirname, '../src/data/coach');
  const content = Object.fromEntries(['path', 'money', 'trouble', 'howto', 'kits', 'words'].map((n) => { try { return [n, JSON.parse(fs.readFileSync(path.join(dir, `${n}.json`), 'utf8'))]; } catch { return [n, undefined]; } }));
  const { api } = make({ content });
  for (const r of api.coachWays().rows) assert.equal(api.coachWay(r.id).id, r.id);
  for (const r of api.coachHelp().rows) assert.equal(api.coachAnswer(r.id).id, r.id);
  for (const s of api.coachPath()) for (const x of s.steps) assert.equal(api.coachJump(x.id).step.id, x.id);
  api.coachKits();
  api.coachShips();
});
test('a ship with strong guns that turns well can hunt too, and one built for it is still something new', () => {
  const [content, data] = [CONTENT(), world()];
  content.money.ways = [way('hunt', {}, { ship: 'fighter' })];
  const built = [['Corsair', 'Expedition', 10647, 26], ['Trader', 'Light Freight', 2751, 53], ['Barge', 'Medium Freight', 4552, 20], ['Yacht', 'Luxury Touring', 1200, 50], ['Tank', 'Light Tank', 3447, 40], ['Unknown', 'Expedition', null, null]];
  data.uexVehicles.push(...built.map(([name], i) => ({ id: 60 + i, name, name_full: name, uuid: name, scu: 10, is_ground_vehicle: name === 'Tank' ? 1 : 0 })), ...['Corsair Gold Edition', 'Barge Gold Edition'].map((name, i) => ({ id: 80 + i, name, name_full: name, uuid: name, scu: 10 })));
  data.wikiVehicles.push(...built.map(([name, role, guns, turn]) => ({ uuid: name, name, slug: name, maker: 'RSI', cargo: 10, role, guns, turn })));
  const { api } = make({ content, data });
  const open = (shipId) => { api.coachSet({ shipId, money: 1 }); return api.coachWays().rows[0].open; };
  assert.deepEqual(built.map(([id]) => open(id)), [true, true, false, false, false, false]);
  assert.deepEqual([open('ship|corsair gold edition'), open('ship|barge gold edition')], [true, false], 'an edition without numbers of its own is as good as the ship it was made from');
  const ships = [['aurora', [], [], {}], ['gladius', ['aurora'], ['ship combat'], { fighter: true }]].map(([key, after, kinds, can]) => ({ id: key, key, after, name: key, kinds, ship: { id: key, ...can }, mine: false, liked: true, need: null, buy: null, rent: { price: 30000, shop: 'Shop', place: 'Area 18', old: false }, canRent: true }));
  const told = (ship) => advise({ me: { money: 100000, likes: ['ship combat'], ship }, ways: [], goal: null, rank: null, ships }).map((a) => a.text);
  assert.deepEqual([told({ id: 'trader', armed: true, fighter: false }), told({ id: 'arrow', fighter: true })], [['Rent the gladius for a day'], []]);
});
test('a plan says how much of the time stays free', () => {
  const { api } = make();
  api.coachSet({ level: 'settled', money: 100000 });
  for (const minutes of [30, 60, 125, 240]) { const p = api.coachPlan(minutes); assert.equal(p.spare, minutes - p.items.reduce((sum, i) => sum + i.minutes, 0)); assert.ok(p.spare >= 0); }
});
test('a ship that carries the vehicle is the one the steps speak of', () => {
  const data = world();
  data.uexVehicles.push({ id: 30, name: 'Cutlass Black', name_full: 'Drake Cutlass Black', uuid: 'cutlass', scu: 46 }, { id: 31, name: 'Nomad', name_full: 'CO Nomad', uuid: 'nomad', scu: 24 });
  data.wikiVehicles.push({ uuid: 'cutlass', name: 'Cutlass Black', slug: 'cutlass-black', maker: 'Drake', cargo: 46, role: 'Medium Freight' }, { uuid: 'nomad', name: 'Nomad', slug: 'nomad', maker: 'CO', cargo: 24, role: 'Light Freight' });
  const { api, ctx } = make({ content: REAL, data });
  assert.equal(api.coachWay('roc-mining').steps[0], 'Rent a ROC and a Nomad.');
  api.coachSet({ shipId: 'cutlass' });
  const w = api.coachWay('roc-mining');
  assert.deepEqual(w.steps.slice(0, 2), ['Rent a ROC.', 'Drive the ROC onto the cargo deck of your Cutlass Black.']);
  assert.ok(!/Nomad/.test(JSON.stringify([w.steps, w.short, ctx.coach.list('roc-mining')])));
});
test('each kind of digging has its own checks', () => {
  const { api } = make({ content: REAL });
  const has = (id) => ids(api.coachWay(id).checks).filter((x) => ['check-refinery', 'check-mining-vehicle'].includes(x));
  assert.deepEqual(['hand-mined-gems', 'roc-mining', 'ship-mining-rented', 'crew-mining'].map(has), [[], ['check-mining-vehicle'], ['check-refinery'], ['check-refinery']]);
});
test('no step names a place to rent or to buy that the line above it names otherwise, and the title of a job stands in quotes', () => {
  for (const w of REAL.money.ways) {
    for (const text of w.steps) assert.ok(!/^(?:Rent|Buy)\b.*\b(?:at|in) (?:station )?(?:[A-Z]{3}-L\d|Baijini|Pyro Gateway|Area 18)/.test(text), text);
    for (const text of [...w.steps, w.next ?? '']) assert.ok(!/(?:Nyx|Pyro|Stanton) Gateway(?! \()/.test(text), `${text} (there are two of them)`);
    for (const { title } of w.jobs ?? []) for (const text of w.steps) if (text.includes(title)) assert.ok(text.includes(`"${title}"`), text);
  }
});
test('while the list of ships is on its way nobody hears what a ship costs', () => {
  const data = world();
  Object.assign(data, { uexVehicles: [], wikiVehicles: [], uexVehicleBuy: [], uexVehicleRent: [] });
  const { api, ctx } = make({ content: REAL, data });
  for (const e of ctx.m.catalog.list.filter((x) => x.kind === 'ship')) ctx.m.catalog.list.splice(ctx.m.catalog.list.indexOf(e), 1);
  const w = api.coachWay('trial-hauls-pyro');
  assert.deepEqual([w.open, w.missing, w.need.what, w.need.total, w.need.short, w.need.things, w.hour], [false, [], 'coming', null, null, [], null]);
  assert.equal(api.coachWay('plants-for-rayari').open, true, 'to pick plants takes no ship of one kind');
});
test('an hour of a way counts its rounds, and its waits', () => {
  const { api } = make();
  assert.deepEqual(rowOf(api, 'courier').hour, { low: 20000, high: 40000 });
});
test('gear counts in every color, and what the player has costs nothing', () => {
  const { api, ctx } = digging();
  api.coachSet({ money: 1200 });
  assert.deepEqual(api.coachWay('gems').gear.map((g) => g.have), [0, 0]);
  const drill = ctx.m.catalog.find('item', 'Hand Drill').id;
  ctx.book.setHave(drill, true);
  const { gear, need } = api.coachWay('gems');
  assert.deepEqual([gear.map((g) => g.have), need.things.map((x) => x.name)], [[1, 0], ['Drill Bit']]);
  assert.equal(need.total, 900, 'the sum of the texts without the cheapest drill');
});
test('a step that names a place says which', () => {
  const content = CONTENT();
  content.money.ways = [way('far', { steps: ['Go.', 'Fly to Area 18.'] })];
  assert.deepEqual(make({ content }).api.coachWay('far').places, [null, { place: 'Area 18', system: 'Stanton' }]);
});
test('help: at equal hits its own title counts first, then what to do about a problem before how it is done', () => {
  const rows = helpRows({ trouble: { troubles: [{ id: 'hurt', say: 'I am hurt or bleeding', also: ['bleeding'], now: ['a'] }] }, howto: { answers: [{ id: 'heal', ask: 'How do I heal myself?', also: ['bleeding'], short: 'b', steps: [] }] } });
  assert.deepEqual(findHelp(rows, { q: 'i am bleeding' }).map((r) => r.id), ['hurt', 'heal']);
  const own = helpRows(Object.fromEntries(['money', 'trouble', 'howto', 'kits', 'words'].map((n) => [n, require(`../src/data/coach/${n}.json`)])));
  const wanted = { bleeding: 'hurt-or-bleeding', 'screen is red': 'hurt-or-bleeding', wanted: 'wanted-by-law', 'i am dead': 'lost-things-after-dying', 'my gun is gone': 'lost-things-after-dying', 'elevator does not come': 'stuck-in-elevator-or-train', "door won't open": 'ship-doors-wont-open', 'door won t open': 'ship-doors-wont-open' };
  assert.deepEqual(Object.fromEntries(Object.keys(wanted).map((q) => [q, findHelp(own, { q })[0]?.id])), wanted);
});
