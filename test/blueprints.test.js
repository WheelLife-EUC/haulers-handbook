const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { slimBlueprintDetail, isBlueprintPage, realEffects, buildUses } = require('../src/data/blueprints');
const { createStore } = require('../src/data/store');
const { shipyard, looked, plain, DAY, NOW } = require('./yard.cjs');
const { mission } = require('./world.cjs');

const mod = (label, better, range, at, segments = null) => ({ label, better_when: better, quality_range: { min: range[0], max: range[1] }, modifier_range: { at_min_quality: at[0], at_max_quality: at[1] }, value_range_type: 'linear', value_segments: segments });
const detail = {
  uuid: 'bp', dismantle: { time_seconds: 15, time_label: '15 seconds', efficiency: 0.5 },
  dismantle_returns: [{ name: 'Iron', quantity_scu: 1.04 }],
  requirement_groups: [
    { name: 'Frame', required_count: 1, children: [{ kind: 'resource', name: 'Iron', quantity_scu: 2.08, quantity: null, min_quality: 1 }], modifiers: [mod('Integrity', 'higher', [0, 1000], [0.9, 1.1])] },
    { name: 'Aperture Iris', required_count: 1, children: [{ kind: 'item', name: 'Hadanite', quantity_scu: null, quantity: 7, min_quality: 300 }], modifiers: [
      mod('Quantum Fuel Burn', 'lower', [0, 500], [1.2, 1], [{ quality_min: 0, quality_max: 500, modifier_at_start: 1.2, modifier_at_end: 1 }, { quality_min: 501, quality_max: 1000, modifier_at_start: 1, modifier_at_end: 0.8 }])] },
  ],
  unlocking_missions: [
    { title: 'Deal with [TargetName]', chance: 1, web_url: 'https://api.star-citizen.wiki/missions/m1' },
    { title: 'Deal with [TargetName]', chance: 1, web_url: 'https://api.star-citizen.wiki/missions/m2' },
    { title: 'Raid', chance: 0.25, web_url: 'https://api.star-citizen.wiki/missions/m3' }],
};

test('each part lists its material, how much, and the lowest quality it accepts', () => {
  const d = slimBlueprintDetail(detail);
  assert.deepEqual(d.parts.map((p) => [p.name, p.options[0].name, p.options[0].scu, p.options[0].count, p.options[0].minQuality]), [['Frame', 'Iron', 2.08, null, null], ['Aperture Iris', 'Hadanite', null, 7, 300]]);
  assert.deepEqual(d.back, { seconds: '15 seconds', share: 0.5, items: [{ name: 'Iron', scu: 1.04 }] });
});
test('a saved record is told from something else', () => {
  const good = JSON.parse(JSON.stringify(slimBlueprintDetail(detail)));
  assert.deepEqual([good, slimBlueprintDetail({})].map(isBlueprintPage), [true, true]);
  const [part] = good.parts;
  for (const page of [null, 'text', [], {}, { parts: [] }, { ...good, parts: [null] }, { ...good, parts: [{ name: 'Frame' }] }, { ...good, parts: [{ ...part, effects: [{}] }] }, { ...good, missions: [null] }, { ...good, missions: [{ title: 'Raid' }] }]) assert.equal(isBlueprintPage(page), false, JSON.stringify(page)?.slice(0, 80));
});
test('a number that quality moves says from where to where, and whether more of it is better', () => {
  const [frame, iris] = slimBlueprintDetail(detail).parts;
  const [integrity] = frame.effects;
  assert.equal(integrity.better, 'high');
  assert.deepEqual([integrity.points[0], integrity.points.at(-1)], [[0, -10], [1000, 10]]);
  assert.deepEqual([iris.effects[0].points[0], iris.effects[0].points.at(-1)], [[0, 20], [1000, -20]]);
  assert.equal(iris.effects[0].better, 'low');
});
test('a stat that only starts to change at 500 begins there', () => {
  const [p] = slimBlueprintDetail({ requirement_groups: [{ name: 'Liner', children: [], modifiers: [mod('Max Temp', 'higher', [500, 1000], [1, 1.2])] }] }).parts;
  assert.deepEqual(p.effects[0].points, [[500, 0], [1000, 20]]);
});
test('missions that can give it, once per title, best chance first', () => {
  assert.deepEqual(slimBlueprintDetail(detail).missions, [{ uuids: ['m1', 'm2'], title: 'Deal with (target)', chance: 100 }, { uuids: ['m3'], title: 'Raid', chance: 25 }]);
});
test('a blueprint with nothing listed gives empty lists, not a crash', () => {
  assert.deepEqual(slimBlueprintDetail({}), { parts: [], back: null, missions: [] });
});
test('what a material is used for, biggest amount first', () => {
  const uses = buildUses([
    { uuid: 'a', name: 'Rifle', type: 'FPS Weapon', ingredients: [{ name: 'Iron', scu: 0.02 }, { name: 'Iron', scu: 0.01 }] },
    { uuid: 'b', name: 'Gatling', type: 'Weapon Gun', ingredients: [{ name: 'Iron', scu: 2.08 }, { name: 'Hadanite', count: 7 }] }]);
  assert.deepEqual(uses.get('iron').list.map((u) => [u.name, u.scu]), [['Gatling', 2.08], ['Rifle', 0.03]]);
  assert.equal(uses.get('hadanite').name, 'Hadanite');
  assert.equal(uses.get('hadanite').list[0].count, 7);
});
test('a number that quality never changes is not listed as an effect', () => {
  const [p] = slimBlueprintDetail({ requirement_groups: [{ name: 'Coating', children: [], modifiers: [mod('Damage mitigation', 'neutral', [0, 1000], [1, 1]), mod('Weight', 'lower', [0, 1000], [1.1, 1])] }] }).parts;
  assert.deepEqual(realEffects(p).effects.map((e) => e.label), ['Weight']);
});
test('what quality does reads as at the fabricator: more recoil handling is better, and warmth counts from below zero', () => {
  const made = (label, better, points) => realEffects({ effects: [{ label, better, points }] }).effects[0];
  const turned = { better: 'high', points: [[0, -20], [500, 0], [1000, 20]] };
  for (const label of ['Recoil Handling', 'Recoil Smoothness']) assert.deepEqual(made(label, 'low', [[0, 20], [500, 0], [1000, -20]]), { label, ...turned }, 'the game turns these two round before it shows them');
  assert.deepEqual(made('Recoil Kick', 'low', [[0, 20], [1000, -20]]), { label: 'Recoil Kick', better: 'low', points: [[0, 20], [1000, -20]] });
  for (const label of ['Min Temp', 'Min. Assist Distance']) assert.equal(made(label, 'low', [[0, -20], [1000, 20]]).better, 'high', `${label}: good material raises it`);
});

// --- The list, with the shipyard of yard.cjs ---

const names = (rows) => rows.map((b) => b.name);
test('two more views: cheaper to make, and what no shop has', async () => {
  const { api } = await looked({ money: 20000 });
  const worth = api.blueprints({ show: 'worth', sort: 'worth' });
  assert.deepEqual(worth.rows.map((b) => [b.name, b.make, b.shop.cost, b.instead?.name ?? null, b.worth, b.answer]), [['Huracan', 10000, 168000, 'Hemera', 158000, 'make'], ['Rush', 2000, 9000, null, 7000, 'fitted']], 'the Rush is in the ship already');
  assert.deepEqual([worth.total, worth.open], [2, 2]);
  assert.deepEqual(names(api.blueprints({ show: 'nosale' }).rows), ['Bulwark', 'Crafted Thing', 'Rare']);
  assert.deepEqual(names(api.blueprints({ show: 'nosale', sort: 'jobs' }).rows), ['Bulwark', 'Crafted Thing', 'Rare']);
  assert.deepEqual(api.blueprints({ q: 'mirage' }).rows.map((b) => [b.sold, b.shop.price, b.instead.name]), [[true, 3000, 'Chimalli']]);
  plain(worth);
});
test('the list, the page of a blueprint and "make it or buy it" say the same about what making costs and saves', async () => {
  const { api } = await looked({ money: 20000 });
  const all = api.blueprints({ limit: Infinity }).rows;
  for (const r of all) {
    const m = api.makeOrBuy(r.uuid);
    const b = api.blueprint(r.uuid);
    assert.deepEqual([r.saves, r.worth, b.saves], [m.saves, m.saves, m.saves], r.name);
    assert.deepEqual(b.cost, { total: m.make, unknown: m.missing.map((x) => x.name), updatedAt: m.old }, r.name);
    const { offer } = api.howToGet(r.entryId) ?? {};
    assert.deepEqual([b.shopPrice?.price, b.shopPrice?.place], [offer?.price, offer?.place], `${r.name}: the one rule picks the shop`);
  }
  assert.ok(all.some((r) => r.saves > 0) && all.some((r) => r.saves < 0));
  assert.deepEqual(names(api.blueprints({ sort: 'saves' }).rows), names(api.blueprints({ sort: 'worth' }).rows));
});
test('the list counts with the shops of the own star system while the guide is on, or with all, as each blueprint alone does', async () => {
  const { api } = await looked({ more: (add, data) => { for (const p of data.uexItemPrices) if (p.item_name === 'Hemera') p.id_terminal = 90; } });
  api.coachSet({ on: true, asked: true });
  const [huracan, open] = ['bp-Huracan', (o) => api.blueprints({ show: 'all', ...o })];
  const row = (o) => open(o).rows.find((r) => r.uuid === huracan);
  for (const [o, system] of [[undefined, 'Stanton'], [{ guided: false }, 'Pyro'], [{ guided: true }, 'Stanton']]) {
    assert.deepEqual([row(o).shop.system, api.blueprint(huracan, o).shop.system, api.makeOrBuy(huracan, o).shop.system], [system, system, system]);
    assert.deepEqual([row(o).saves, api.blueprint(huracan, o).saves], [api.makeOrBuy(huracan, o).saves, api.makeOrBuy(huracan, o).saves]);
    assert.equal(api.worthMaking(o).doors.worth, api.blueprints({ show: 'worth', ...o }).total);
  }
  assert.deepEqual([open().guided, open({ guided: false }).guided, api.blueprint(huracan).guided, api.blueprint(huracan, { guided: false }).guided], ['Stanton', null, 'Stanton', null]);
});
test('a row says what has no price, which part it would replace, and why the ship does not take it', async () => {
  const { api } = await looked({ more: (add, data) => { data.wikiComponents.find((c) => c.name === 'Lorica').size = 3; data.wikiComponents.find((c) => c.name === 'Mirage').size = 1; } });
  const row = (id) => api.blueprints().rows.find((r) => r.uuid === id);
  assert.deepEqual([row('bp-Bulwark').missing, row('bp-Rush').missing], [[{ name: 'Hadanite', scu: null, count: 7 }], []]);
  assert.deepEqual([row('bp-Rush').answer, row('bp-Rush').fitted, row('bp-Vaux').fitted, api.makeOrBuy('bp-Rush').fitted.numbers], ['better', { id: 'p-Rush', name: 'Rush' }, null, api.makeOrBuy('bp-Rush').fitted.numbers]);
  assert.deepEqual([row('bp-Lorica'), row('bp-Mirage'), row('bp-Bulwark')].map((r) => [r.fits, r.misfit]), [[false, 'large'], [false, 'small'], [true, null]]);
  const own = { id: 's-Cutlass', name: 'Cutlass' };
  assert.deepEqual([api.blueprints().ship, api.makeOrBuy('bp-Lorica').ship, api.makeOrBuy('bp-Lorica').misfit, api.worthMaking().ship], [own, own, 'large', own]);
  const none = shipyard({ ship: null }).s.api;
  assert.deepEqual([none.blueprints().ship, none.makeOrBuy('bp-Rush').ship, none.makeOrBuy('bp-Rush').fitted, none.worthMaking().ship], [null, null, null, null]);
});
test('while only legal jobs are wanted, those against the law give nobody a blueprint, and the list says how many that hides', async () => {
  const crime = (add, data) => { for (const m of data.wikiMissions) if (['easy', 'easy-2'].includes(m.uuid)) m.illegal = true; };
  const { api } = await looked({ more: crime });
  const open = (o) => { const b = api.blueprints({ show: 'open', ...o }); return [names(b.rows).sort(), b.hidden]; };
  const row = (id) => api.blueprints().rows.find((r) => r.uuid === id);
  api.setSettings({ legalOnly: false });
  assert.deepEqual([open(), row('bp-Rush').illegal, row('bp-Huracan').illegal], [[['Bulwark', 'Huracan', 'Lorica', 'Rush'], 0], true, false], 'one of the jobs for the Huracan is legal');
  api.setSettings({ legalOnly: true });
  assert.deepEqual(open(), [['Bulwark', 'Huracan', 'Lorica'], 1]);
  assert.deepEqual([row('bp-Rush').illegal, row('bp-Rush').group, api.blueprints({ grouped: true }).groups.find((g) => g.key === 'illegal')], [true, 'illegal', { key: 'illegal', label: 'Only from illegal jobs', count: 1 }]);
  assert.equal(api.worthMaking().doors.open, 3);
  assert.equal(api.makeOrBuy('bp-Rush').first.job.illegal, false, 'the legal one is named, though it wants a rank');
  api.setSettings({ legalOnly: false });
  assert.equal(api.makeOrBuy('bp-Rush').first.job.illegal, true);
  assert.deepEqual((await api.blueprintMore('bp-Rush')).missions.map((m) => [m.title, m.illegal]), [['Entry level courier needed', true], ['Senior courier', false]]);
});
test('every filter says how many it would show, and how many of them can be had', async () => {
  const { api } = await looked();
  const { views, materials, types } = api.blueprints({ q: 'rush', limit: 1 });
  assert.deepEqual(Object.fromEntries(Object.entries(views).map(([k, v]) => [k, [v.count, v.open]])), { all: [9, 4], owned: [1, 0], missing: [8, 4], default: [1, 0], jobs: [5, 4], new: [0, 0], open: [4, 4], worth: [2, 2], nosale: [3, 1] });
  for (const [show, { count }] of Object.entries(views)) assert.equal(api.blueprints({ show, limit: 0 }).total, count, show);
  assert.deepEqual(materials.map((m) => [m.name, m.count, m.open]), [['Agricium', 5, 2], ['Hadanite', 2, 1], ['Tungsten', 4, 3]]);
  for (const m of materials) assert.equal(api.blueprints({ material: m.key, limit: 0 }).total, m.count, m.name);
  assert.equal(types.reduce((n, x) => n + x.count, 0), 9);
});
test('the list goes by how a blueprint can be had: what fits the own ship first, and what is in it not', async () => {
  const { api } = await looked();
  api.setRep('Headhunters|FactionReputation', 0);
  const all = api.blueprints({ grouped: true, sort: 'worth' });
  assert.deepEqual(all.groups, [
    { key: 'have', label: 'You have', count: 1 }, { key: 'fits', label: 'Fits your Cutlass', count: 3 }, { key: 'open', label: 'Others you can get', count: 1 }, { key: 'no', label: 'Not open to you yet', count: 1 }, { key: 'nojob', label: 'No job known', count: 3 },
  ]);
  assert.deepEqual(all.rows.map((b) => [b.name, b.group, b.can]), [
    ['Crafted Thing', 'have', null], ['Huracan', 'fits', 'yes'], ['Lorica', 'fits', 'yes'], ['Bulwark', 'fits', 'likely'], ['Rush', 'open', 'yes'], ['Mirage', 'no', 'no'], ['Omnisky III Cannon', 'nojob', null], ['Vaux', 'nojob', null], ['Rare', 'nojob', null],
  ], 'and where nobody knows what it saves it comes last');
  const { rows } = api.blueprints({ sort: 'worth' });
  assert.deepEqual(rows.slice(0, 4).map((b) => [b.name, b.worth, b.upTo]), [['Huracan', 158000, null], ['Rush', 7000, null], ['Mirage', 1000, null], ['Omnisky III Cannon', null, 7461]], 'without groups it goes through the whole list, and "up to" something stands before what saves nothing');
  assert.deepEqual(names(rows), names(api.blueprints({ sort: 'saves' }).rows));
});
test('a rank that nobody knows is not called too low, and without the files of the patch nobody knows a job', async () => {
  const { api } = await looked();
  const mirage = api.blueprints({ q: 'mirage' });
  assert.deepEqual([mirage.rows[0].can, mirage.groups], ['ask', [{ key: 'ask', label: 'Your rank is not known yet', count: 1 }]]);
  const early = shipyard({ more: (add, data) => { delete data.gameUpdate; data.wikiBlueprints.find((b) => b.name === 'Mirage').missionCount = 3; } }).s.api.blueprints({ q: 'mirage' });
  assert.deepEqual([early.rows[0].can, early.rows[0].of, early.rows[0].missionCount, early.groups, early.open], [null, null, 3, [{ key: 'given', label: 'A job gives it', count: 1 }], 0]);
});
test('one of how many a job gives: the best of the jobs that can be taken says it', async () => {
  const { api } = await looked();
  const of = (q) => { const [b] = api.blueprints({ q }).rows; return [b.of, b.always, b.missionCount]; };
  assert.deepEqual([of('huracan'), of('rush'), of('mirage')], [[2, false, 2], [1, true, 2], [3, false, 1]]);
  assert.deepEqual(of('bulwark'), [1, false, 2], 'only now and then, so not always');
  const { missions } = await api.blueprintMore('bp-Bulwark');
  assert.deepEqual(missions.map((m) => [m.title, m.chance, m.of, m.once]), [['Need Resource for Research', 25, 1, true], ['Senior courier', 100, 3, false]]);
  assert.deepEqual((await api.blueprintMore('bp-Huracan')).missions.map((m) => [m.uuid, m.of, m.once, m.copies]), [['easy-2', 2, false, 1], ['first-run', 2, false, 2]], 'the first one, after which the other comes again and again');
});
test('a job in several versions: whether it comes again is said of the one that is shown', async () => {
  const ranked = mission('later', 'Entry level courier needed', { faction: 'FTL Courier', type: 'Delivery', systems: ['Stanton'], hasBlueprints: true, standing: 'Jr. Contractor', minRep: 800 });
  const { api } = await looked({ pools: { one: { blueprints: ['bp-Huracan'], jobs: [['later', 100], ['first-run', 100]] } }, more: (add, data) => data.wikiMissions.push(ranked) });
  const { missions: [row, ...others] } = await api.blueprintMore('bp-Huracan');
  assert.deepEqual([row.uuid, row.can, row.once, row.copies, row.again, others], ['first-run', 'yes', false, 2, 2, []], 'the first one is open, and after it the company has the other again and again');
  const { job } = api.makeOrBuy('bp-Huracan').first;
  assert.deepEqual([job.uuid, job.can, job.once, job.copies, job.again], [row.uuid, row.can, row.once, row.copies, row.again], 'and both answers say the same');
});
test('the parts of a blueprint that was opened before are there at once, however old the saved page is', async () => {
  const { s, dir, calls } = shipyard({ net: { wikiDetail: () => new Promise(() => {}) } });
  createStore(path.join(dir, 'details'), () => NOW - 100 * DAY * 1000).write('blueprint-bp-Huracan', slimBlueprintDetail(detail), '4.10.2-LIVE.1');
  const got = await Promise.race([s.api.blueprintMore('bp-Huracan'), new Promise((done) => setTimeout(done, 1000, {}).unref())]);
  assert.deepEqual([got.parts?.map((p) => p.name), got.error, calls.length], [['Frame', 'Aperture Iris'], null, 1], 'and the wiki is asked behind it');
});
test('ticking a blueprint changes the rows and the numbers at once', async () => {
  const { api } = await looked();
  api.setOwned('bp-Huracan', true);
  const { rows: [b], views, ownedCount } = api.blueprints({ q: 'huracan' });
  assert.deepEqual([b.owned, b.group, views.owned.count, views.open.count, ownedCount], [true, 'have', 2, 3, 2]);
  assert.equal(api.blueprint('bp-Huracan').group, 'have', 'and its page says the same');
});
test('the clock of a row is that of its oldest price', async () => {
  const { api } = await looked({ more: (add, data) => { for (const p of data.uexItemPrices) if (p.item_name === 'Hemera') p.date_modified -= 5 * 86400; } });
  const [b] = api.blueprints({ q: 'huracan' }).rows;
  assert.equal(b.old, b.shop.updatedAt);
  assert.ok(b.old < api.makeOrBuy('bp-Huracan').old, 'which is that of the material');
});
