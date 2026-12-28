'use strict';
// The pages about ships in the new window: my ship, the parts for a slot, which ship next, the list of all ships, one ship. The names are those of the plan.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');
const n = (x) => Math.round(x).toLocaleString('en-US');
const ID = { cutlass: 'b58f7735-9454-4a0a-b724-2bc8d61961d7', vulture: '34077e67-5e2c-4903-a17c-2d0e163751c7', prospector: 'f68ee841-88d1-46f3-a1e2-5dc71d9d5d97', mole: 'ecdfd0df-6c5f-4183-a24b-9e1546e00a4e', roc: '62e33393-5d68-4191-aba5-3b81ce4f3bf9',
  arrow: 'eaeb562d-d4ac-43bd-a843-e8a6d69fad82', carrack: 'f6d606c9-b324-4efa-814f-15a59047a6a5', idris: '4b0585b0-b60b-4c52-a744-d812e5e9ad58', raptor: 'b090aa00-d50e-4c85-8796-10774208ff64', asgard: 'afae3e97-7f7e-45a3-9f3b-fe268479775b', golem: 'b616b3ad-123c-40f2-80bd-b8f4109633aa', galaxy: '01051d26-084e-4b4f-9566-ebd2251db0aa' };
/** The ships of the sample data whose parts were looked up. */
const LOOKED = ['Cutlass Black', 'HM6 Auxilia', 'M60', 'M80 Wikelo Sneak Special', 'MFC', 'Pelican', 'Pitbull Wikelo Sneak Special', 'Raptor', 'Starlite Wikelo Work Special', 'Vulture', 'MISC Prospector', 'Ironclad Assault Wikelo War Special', 'Ironclad Wikelo Work Special', 'Tiburon Wikelo War Special'];
const looked = async (api) => { const { rows } = await api.ships({}); return LOOKED.map((name) => rows.find((s) => s.name === name)).filter(Boolean); };
const mains = (page) => page.root.querySelectorAll('.main').filter((b) => b.checkVisibility()).length;
const count = (text) => text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

// --- My ship ---
test('the first change is better in one thing and worse in none', { skip }, async () => {
  const page = await open('myship', { game: 'playing' }); let seen = 0;
  for (const ship of await looked(page.api)) {
    await page.api.setSettings({ shipId: ship.id }); await page.again(); const [first] = page.data.plan.changes; if (!first || first.gain == null || page.data.plan.groups.some((g) => g.choice)) continue; seen++; // an empty slot is a question of taste and comes first
    const row = (await page.api.upgrades(ship.id, first.slots[0], {})).find((u) => u.id === first.id); assert.equal(row.metrics[0].verdict, 'better', `${ship.name}: ${first.name}`); assert.ok(row.metrics.every((m) => m.verdict !== 'worse'), `${ship.name}: ${first.name}`);
    assert.match(page.big, /^\S.* Best change for your money Fit /, ship.name); assert.ok(page.big.includes(n(first.offer.cost)), `${ship.name}: ${page.big}`);
  }
  assert.ok(seen >= 8, String(seen));
});
test('the first change is within the money, all slots of a group counted', { skip }, async () => {
  const page = await open('myship', { game: 'playing' }); const two = page.data.plan.changes.find((c) => c.type === 'Cooler'); assert.equal(two.count, 2); assert.equal(two.offer.cost, 2 * two.offer.price);
  assert.ok(page.data.plan.changes.every((c) => c.offer.cost <= page.view.me.money)); assert.match(page.region('third'), /2 RapidCool coolers.*44,000/);
  const poor = await open('myship', { before: (api) => api.coachMoney(40000) }); assert.match(poor.big, /Fit a 39% stronger shield for 29,992 aUEC/); assert.doesNotMatch(poor.text, /RapidCool/);
});
test('the change with the most gain for the money comes first', { skip }, async () => {
  const page = await open('myship', { game: 'playing' }); assert.deepEqual(page.data.plan.changes.map((c) => c.type), ['Shield', 'Cooler', 'QuantumDrive', 'WeaponGun', 'PowerPlant']);
  const worth = page.data.plan.changes.map((c) => c.gain / c.offer.total); assert.deepEqual(worth, [...worth].sort((a, b) => b - a));
  assert.equal(page.big, 'Cutlass Black Best change for your money Fit a 39% stronger shield for 30,000 aUEC 5MA \'Chimalli\', here at Dumper\'s Depot'); await page.press('All 6 changes'); assert.deepEqual(page.rows().map((r) => r.match(/coolers|drive|SW16BR3|Trommel|Observer/)[0]), ['coolers', 'drive', 'SW16BR3', 'Trommel', 'Observer'], 'what is only better in another number comes last');
});
test('a part that is better in another number only is a change, too, and says which one', { skip }, async () => {
  const page = await open('myship', { game: 'playing', before: () => {} }); const [also] = page.data.plan.also; assert.equal(also.metric.key, 'assist'); await page.press('All 6 changes'); const row = page.rows().at(-1); assert.match(row, /^Observer radar helps you aim from farther, New Babbage, 5 min 24,000/); assert.doesNotMatch(row, /%/, '8% stronger would not be true');
  await page.press('Observer radar'); assert.match(page.big, /A small change Fit a radar that helps you aim from farther for 24,000 aUEC Observer, at Omega Pro, New Babbage/); assert.match(page.region('left'), /1,200 m now ?1,300 m with the new one/);
  for (let i = 0; i < 8 && page.data.plan.changes.length; i++) { const c = page.data.plan.changes[0]; await page.api.setFitted(ID.cutlass, c.slots, c.id); await page.view.set({ slot: null }); await page.again(); }
  assert.match(page.region('left'), /^Cutlass Black Your ship It has the best parts for your money Only small things are left to improve\./, 'small things never become the answer, else the page would never come to an end'); assert.equal(page.main, 'See the trades'); assert.match(page.part('Small things left'), /Observer radar.*24,000/); assert.equal(mains(page), 1);
});
test('equal slots are one tile, and no slot is left out', { skip }, async () => {
  const page = await open('myship', { game: 'playing' }); const tiles = page.root.querySelectorAll('.r-right .slot').map((s) => s.getAttribute('aria-label') ?? s.textContent); const { slots } = await page.api.shipMore(ID.cutlass);
  assert.equal(tiles.length, 10); assert.equal(tiles.reduce((sum, t) => sum + (Number(/^\d+/.exec(t)?.[0]) || 1), 0), slots.length); assert.equal(slots.length, 19);
  await page.press('2 coolers'); assert.deepEqual(page.went, { screen: 'parts', ship: ID.cutlass, slot: page.data.plan.groups.find((g) => g.type === 'Cooler').slots[0] });
});
test('a fitted part counts from then on', { skip }, async () => {
  const page = await open('myship', { game: 'playing', before: () => {} }); await page.press('Show me the steps'); assert.match(page.part('How to fit it'), /Now Buy it here at Dumper's Depot Show the shop .* choose Insure Loadout there/); await page.press('Done, it is fitted'); await page.news('book');
  assert.equal(page.said, "Noted: your Cutlass Black has a 5MA 'Chimalli'."); assert.match(page.big, /Fit 2 coolers that cool 26% better for 44,000 aUEC/); assert.equal(page.main, 'Show me the steps', 'the steps of the next change start closed'); assert.match(page.region('right'), /Shield 5MA 'Chimalli'/);
  await page.note.undo(); await page.news('book'); assert.match(page.big, /39% stronger shield/); assert.match(page.region('right'), /Shield STOP/);
});
test('a rented ship gets no advice to change parts', { skip }, async () => {
  const page = await open('myship', { game: 'playing', before: () => {} }); const prices = page.data.plan.changes.map((c) => n(c.offer.cost)); await page.press('I rent it'); await page.news('book');
  assert.match(page.big, /You rent it Rented ships keep the parts they came with/); for (const p of prices) assert.ok(!page.text.includes(p), p); assert.doesNotMatch(page.region('right'), /\+\d+%/); assert.equal(page.main, 'Which ship comes next?');
  await page.press('I rent it'); await page.news('book'); assert.match(page.big, /39% stronger shield/);
});
test('what the ship has as a whole follows the parts', { skip }, async () => {
  const page = await open('myship', { game: 'playing', before: () => {} }); const part = () => page.part('With these parts'); assert.match(part(), /Shield 6,912/); assert.match(part(), /Guns 3,124 damage/); assert.match(part(), /16 missiles on board/);
  await page.press('I have fitted it'); await page.news('book'); assert.match(part(), /Shield 9,600/); assert.equal(page.data.plan.sums.shield, 9600);
});
test('the shield question takes one press and no reading', { skip }, async () => {
  const { AREAS, areas } = await import('../src/ui/frame/doors.mjs').then((m) => ({ AREAS: null, areas: null, ...m })); const area = (AREAS ?? areas ?? []).find((x) => x.id === 'ships'); if (area) assert.deepEqual(area.tabs[0], ['My ship', ['myship', {}]]);
  const page = await open('myship', { game: 'playing' }); const before = page.text.split('Fit a 39% stronger shield')[0]; assert.ok(count(before) <= 30, `${count(before)}: ${before}`); assert.equal(page.tab, 'My ship');
});
test('every state of my ship says one thing to do', { skip }, async () => {
  const states = [[{ game: 'playing' }, 'Show me the steps'], [{ guided: true }, 'Close the steps'], [{ who: 'new' }, 'Pick your ship'], [{ game: 'rough' }, 'How to earn that'], [{ settings: { shipId: ID.prospector } }, 'Choose what matters'], [{ settings: { shipId: ID.mole } }, 'Try again'], [{ lists: 'down' }, 'Show me the steps'], [{ settings: { shipId: 'gone' } }, 'Pick your ship']];
  for (const [options, words] of states) { const page = await open('myship', options); assert.equal(page.main, words, JSON.stringify(options)); assert.equal(mains(page), 1, JSON.stringify(options)); }
  const plan = await (await open('myship', { game: 'playing' })).api.shipPlan(ID.cutlass, {}); const none = { ...plan, changes: [], also: [], next: null };
  const calm = await open('myship', { game: 'playing', answers: { shipPlan: () => none } }); assert.match(calm.big, /It needs nothing from the shops/); assert.equal(calm.main, 'See the trades'); await calm.press('See the trades'); assert.equal(calm.went.slot, plan.trade.slots[0]);
  const bare = await open('myship', { game: 'playing', answers: { shipPlan: () => ({ ...none, trade: null }) } }); assert.equal(bare.main, 'Which ship comes next?'); const empty = await open('myship', { game: 'playing', answers: { shipPlan: () => ({ ...none, loaded: true, groups: [] }) } }); assert.match(empty.big, /Nobody has listed its parts yet/); assert.equal(mains(empty), 1);
});
test('the timer of the claim runs with one press, and the paid one with a second', { skip }, async () => {
  const page = await open('myship', { game: 'playing', before: () => {} }); assert.match(page.part('If you lose it'), /10 min ?free .*4 min for 6,251 aUEC/); await page.press('Start the timer'); assert.equal(page.said, 'The timer runs for 10 min.'); assert.match(page.part('If you lose it'), /Ready in 10 min/);
  await page.note.button.go(); await page.settled(); assert.equal(page.said, 'The timer runs for 4 min.'); assert.equal((await page.api.timers()).filter((t) => t.text === 'Insurance claim: Cutlass Black').length, 1); assert.match(page.part('If you lose it'), /Ready in 3 min/);
});

// --- Parts ---
const line = (li) => { const text = (css) => li.querySelector(css)?.textContent.replace(/\s+/g, ' ').trim() ?? ''; return { name: text('.name b'), under: text('.name small'), wide: li.querySelector('.bar')?.style.getPropertyValue('width') || null, number: text('.number'), price: text('.more') }; };
const bars = (page) => page.root.querySelectorAll('.bars li').filter((li) => li.checkVisibility()).map(line);
const slot = (id, one) => `parts?ship=${id}&slot=${one}`;
/** Every slot page of the three ships whose slots the sample data has, opened once for the tests that go through them all: what stood there first, and how many parts there are after all of its "more" buttons. */
let through = null;
const everySlot = () => (through ??= (async () => {
  const page = await open(slot(ID.cutlass, 56), { game: 'playing' }); const out = []; const { api } = page;
  for (const id of [ID.cutlass, ID.vulture, ID.prospector]) for (const g of (await api.shipPlan(id, {})).groups) {
    page.view.set({ ship: id, slot: g.slots[0], part: null }); await page.settled(); const { ups } = page.data; const it = { id, g, ups, text: page.text, main: page.main, all: await api.upgrades(id, g.slots[0], {}) }; out.push(it); if (g.choice) continue;
    for (let i = 0; i < 6; i++) { const next = page.root.querySelectorAll('.r-cards button, .r-cards a').find((b) => b.checkVisibility() && b.getAttribute('aria-pressed') !== 'true' && /^\d+ (more|stronger|faster|better)/.test(b.textContent.trim())); if (!next) break; await page.press(next.textContent.replace(/\s+/g, ' ').trim()); }
    it.shown = page.root.querySelectorAll('.bars li, .list .row').filter((x) => x.checkVisibility()).length;
  }
  return out;
})());
test('parts fit the slot, and none is counted twice', { skip }, async () => {
  const slots = (await everySlot()).filter((x) => !x.g.choice); assert.ok(slots.length >= 20, String(slots.length));
  for (const { id, g, all, shown } of slots) { assert.equal(new Set(all.map((u) => u.id)).size, all.length); assert.equal(shown, all.length, `${id}, ${g.label} ${g.slots[0]}: ${shown} of ${all.length}`); }
});
test('at equal strength the lower price is on top', { skip }, async () => {
  const page = await open(slot(ID.cutlass, 56), { game: 'playing' }); const rows = bars(page); assert.deepEqual(rows.slice(0, 3).map((r) => r.name.replace(/best for you/, '').trim()), ["5MA 'Chimalli'", "6MA 'Kozane'", "7MA 'Lorica'"]); assert.deepEqual(rows.slice(0, 3).map((r) => r.number), ['9,600', '9,600', '9,600']);
  assert.match(page.big, /Take the 5MA 'Chimalli' for 30,000 aUEC here at Dumper's Depot/);
});
test('the fitted line stands at the number of my part', { skip }, async () => {
  const page = await open(slot(ID.cutlass, 56), { game: 'playing' }); const mine = bars(page).find((r) => r.price === 'yours'); assert.equal(mine.name, 'STOP'); assert.equal(mine.number, '6,912');
  const at = Number(page.root.querySelector('ul.bars').style.getPropertyValue('--line')); assert.ok(at > 0 && at < 1, String(at)); assert.ok(Math.abs(at * 100 - parseFloat(mine.wide)) < 0.1, `${at}, ${mine.wide}`); assert.match(page.root.querySelector('.bars .of').textContent, /Yours 6,912/);
});
test('best for you is never worse in any number', { skip }, async () => {
  const best = (await everySlot()).filter((x) => /best for you/.test(x.text)); assert.ok(best.length >= 5, String(best.length));
  for (const { g, ups, text, main } of best) { const one = ups.find((u) => u.best); assert.ok(one && one.metrics.every((m) => m.verdict !== 'worse'), g.label); assert.match(text, /nothing worse/); assert.equal(main, 'Show me the steps'); }
  const radar = await open(slot(ID.cutlass, 50), { game: 'playing' }); assert.match(radar.text, /Helps you aim from farther than your Chernykh, nothing worse/); assert.doesNotMatch(radar.text, /No shop sells/); // equal in the first number, better in the last
});
test('what is not sold is never called a price', { skip }, async () => {
  const page = await open(slot(ID.cutlass, 56), { game: 'playing', form: 'wide' }); await page.press('7 stronger, not in shops'); const lost = page.data.ups.filter((u) => !u.sold).map((u) => u.name); const rows = bars(page).filter((r) => lost.some((name) => name.startsWith(r.name))); assert.equal(rows.length, 7);
  for (const r of rows) { assert.equal(r.price, 'not sold', r.name); assert.match(r.under, /found as loot|make it yourself|a job gives it|has a blueprint, but no known job|nobody knows where from|last seen/, r.name); }
  const kind = await open('parts?kind=Shield&fits=0&size=2', { game: 'playing' }); await kind.press('Only what shops sell'); const shown = kind.root.querySelectorAll('.bars li').length; assert.ok(shown > 0); for (const u of kind.data.list.rows.filter((x) => !x.sold)) { const r = bars(kind).find((x) => x.name === u.name); if (r) assert.equal(r.price, 'not sold'); }
  const seen = await open('parts?kind=Radar&fits=0&size=4&all=1&part=441e0d9d-f432-4e7a-825f-6c4c5e10d9da', { game: 'playing' }); assert.match(seen.big, /The BroadSpec-Max is in shops, price not known/); const r = bars(seen).find((x) => x.name === 'BroadSpec-Max'); assert.equal(r.price, 'no price'); assert.equal(r.under, 'in shops, price not known');
});
test('where every part has a drawback the page says so', { skip }, async () => {
  const laser = await open(slot(ID.prospector, '50.0.0'), { game: 'playing' }); assert.match(laser.big, /Every stronger mining laser gives one thing and takes another/); assert.doesNotMatch(laser.text, /best for you/i); for (const r of bars(laser).filter((x) => x.price !== 'in it now')) assert.match(r.under, /^worse: /, r.name);
  for (const words of ['More power', 'Rocks heat up easier', 'Calmer rocks', 'Wider green zone', 'Extracts more', 'Reaches farther']) assert.ok(laser.presses.includes(words), words); assert.equal(laser.main, 'Help me choose'); await laser.press('Help me choose'); assert.deepEqual(laser.went, { screen: 'mine', tab: 'gear', for: 'small' });
  const chosen = await open(`${slot(ID.prospector, '50.0.0')}&by=power`, { game: 'playing' }); assert.match(chosen.big, /Take the Helix I for 58,000 aUEC/); assert.match(chosen.text, /More power than its Arbor MH1, but /);
  const empty = await open(slot(ID.prospector, '50.0.0.0'), { game: 'playing' }); assert.match(empty.big, /What gives you the most trouble\?/); assert.equal(empty.main, null); assert.doesNotMatch(empty.big, /aUEC/);
  const gear = new Map(empty.data.gear.map((x) => [x.entryId, x])); for (const u of empty.data.ups.filter((x) => x.sold)) assert.ok(gear.get(u.id).effects.some((e) => !e.good), `${u.name} has a drawback`);
  await empty.press('Too hard to heat'); assert.match(empty.big, /Take the Rime for 1,045 aUEC at Refinery Shop, Pyro Gateway \(Stanton\)/); assert.match(empty.text, /25% less rock resistance.*but 15% less laser power/); assert.equal(empty.main, 'Show the way');
});
test('the number that matters to me decides', { skip }, async () => {
  const page = await open(slot(ID.cutlass, '11.3.0'), { game: 'playing' }); assert.match(page.big, /^4 guns, size 3 Most damage for your money Take 4 Predator for 202,500 aUEC/); assert.equal(page.main, 'Show me the steps'); assert.match(page.region('left'), /More damage than your CF-337 Panther, but it reaches less far/);
  const lit = () => page.root.querySelectorAll('.r-left [aria-checked="true"], .r-right .tile[aria-pressed="true"]').map((b) => b.textContent.trim()); assert.equal(lit().length, 2); assert.match(lit()[0], /^More damage/); assert.match(lit()[1], /^Damage 1,814/); assert.equal(page.root.querySelectorAll('.r-right .tile').length, 4); assert.match(page.region('right'), /1,814 over a minute, now 752/);
  await page.press('Harder shots'); assert.match(page.big, /^4 guns, size 3 Hardest shots for your money/); await page.press('Reach'); assert.match(page.big, /Reaches farthest for your money/); const one = page.data.ups.find((u) => page.big.includes(u.name.replace(/ (Repeater|Cannon|Gatling|Scattergun)$/, ''))); const reach = (u) => u.metrics.find((m) => m.key === 'range').value; const mine = page.data.ups.find((u) => u.is === 'yours');
  assert.ok(reach(one) > reach(mine)); assert.ok(one.pick.cost <= 214500); assert.match(page.text, /Reaches farther than your CF-337 Panther/); const rows = bars(page).map((r) => Number(r.number.replace(/[^\d.]/g, ''))); assert.deepEqual(rows, [...rows].sort((a, b) => b - a));
  const beam = await open(`${slot(ID.cutlass, '105.0')}&by=range`, { game: 'playing' }); assert.match(beam.big, /No shop beats your SureGrip S1 in that/);
});
test('the marked row and the answer name the same part', { skip }, async () => {
  const page = await open(slot(ID.cutlass, 56), { game: 'playing' }); page.reach(page.presses.find((w) => w.startsWith("5MA 'Chimalli' best"))); await page.key('ArrowDown'); await page.key('Enter');
  assert.match(page.big, /Take the 6MA 'Kozane' for 60,000 aUEC/); assert.match(page.region('right'), /Instead of your STOP Strength 9,600 now 6,912/); assert.ok(page.root.querySelector('.r-right [aria-label="The numbers of the 6MA \'Kozane\'"]')); assert.equal(page.root.querySelector('.bars .here .name b').textContent, "6MA 'Kozane'"); assert.match(page.region('left'), /Stronger than your STOP, nothing worse ?Grade [A-D], [a-z]+/);
  await page.key('Enter'); assert.equal(page.went.screen, 'gear'); assert.equal(page.went.id, page.data.ups.find((u) => /Kozane/.test(u.name)).id);
  const lost = await open(`${slot(ID.cutlass, 56)}&part=be9729fb-c973-4c49-93cb-6a6f7c877408`, { game: 'playing' }); assert.match(lost.big, /The FR-76 is found, not sold/); assert.equal(lost.main, 'Show where to find it');
});
test('every way to a shop takes along what is to be bought there', { skip }, async () => {
  const from = async (address, ...presses) => { const page = await open(address, { game: 'playing' }); for (const words of presses) await page.press(words); page.follows = true; return page; };
  const stv = named(await names((await open('ships')).api), 'STV').id; const rent = await from('ships?list=rent&pick=' + stv); await rent.press('Show the shop'); assert.match(rent.big, /^Go to Traveler Rentals and rent the STV for 1,890 aUEC a day/); await rent.back(); assert.match(rent.big, /^STV/);
  const part = await from(slot(ID.cutlass, 56), 'Show me the steps'); await part.press('Show the shop'); assert.match(part.big, /^Go to Dumper's Depot and buy the 5MA 'Chimalli' for 30,000 aUEC/);
  const other = await from('ships?id=' + ID.vulture, '5 shops sell it'); await other.press('New Deal, Teasa Spaceport'); assert.match(other.big, /^Fly to Lorville and buy the Vulture for 2,513,700 aUEC/);
  const pair = await from(slot(ID.cutlass, 68), 'Other shops'); await pair.press('Platinum Bay'); assert.match(pair.big, /buy (2|the) RapidCool/); assert.equal(pair.went.buy.count, 2);
});
test('a part no shop sells says the first true way to it, in whole sentences', { skip }, async () => {
  const says = { find: /^The .+ is found, not sold/, make: /^Make the .+ yourself.*\d+ jobs? gives? the blueprint/, job: /^A job gives the .+ gives it for (the job ".+"|one of its jobs)/, old: /^The .+ was last seen in .+ for [\d,]+ aUEC/, listed: /^The .+ is in shops, price not known/, trade: /^Wikelo trades/, chance: /^Wikelo draws/, soldout: /sold out everywhere/, nobody: /^Nobody knows where the .+ comes from/ };
  const under = { find: /found as loot/, make: /make it yourself/, job: /a job gives it/, old: /last seen/, listed: /in shops, price not known/, trade: /Wikelo trades it/, chance: /Wikelo draws it/, soldout: /sold out everywhere/, nobody: /nobody knows where from|has a blueprint, but no known job/ };
  const leads = { find: 'gear', make: 'blueprints', job: 'jobs' }; const met = {}; let rows_ = 0; const page = await open('parts?kind=Shield&fits=0', { game: 'playing' }); const { kinds } = await page.api.partsList({ kind: 'Shield' });
  for (const { kind } of kinds) { const { rows } = await page.api.partsList({ kind, size: null, sort: 'best', fits: false }); const list = rows.filter((u) => !u.sold); if (!list.length) continue;
    page.view.set({ kind, size: 'all', all: '1', part: null }); await page.settled(); while (page.presses.some((w) => /^\d+\smore$/.test(w))) await page.press(page.presses.find((w) => /^\d+\smore$/.test(w))); const lines = page.region('cards'); assert.doesNotMatch(lines, /null|undefined|NaN/, kind);
    for (const u of list) { const how = u.get?.how ?? 'nobody'; const key = `${how}${u.get?.blueprint ? (u.get.blueprint.jobs ? ' jobs' : ' blueprint') : ''}`; met[key] = (met[key] ?? 0) + 1; if (met[key] > 3) continue; // three of each sort
      page.view.set({ part: u.id }); await page.settled(); const left = page.region('left').replace(/\s+/g, ' '); assert.match(left.slice(left.search(/(The|Make|A job|Nobody|Wikelo) /)), says[how], `${u.name}: ${left}`); assert.doesNotMatch(left, /null|undefined|NaN|(^|[^\d]) ?% of the time/, `${u.name}: ${left}`);
      assert.equal(left.includes('Or make it yourself'), how !== 'make' && u.get?.blueprint?.jobs > 0, `${u.name}: ${left}`); assert.equal(/It has a blueprint, but nobody knows which job gives it/.test(left), how === 'nobody' && !!u.get?.blueprint, u.name);
      const row = page.root.querySelector('.bars .here, .rows .open'); if (row) { rows_++; assert.match(row.textContent, under[how], u.name); } await page.press(page.main); assert.equal(page.went.screen, leads[how] ?? 'gear', `${u.name}: ${page.main}`); await page.back(); }
  }
  assert.ok(rows_ >= 15, `${rows_} rows seen`); for (const key of ['find jobs', 'find blueprint', 'make jobs', 'job jobs', 'old jobs', 'listed jobs', 'nobody', 'nobody blueprint']) assert.ok(met[key], `${key}: ${JSON.stringify(met)}`);
  const gun = await open(slot(ID.cutlass, '11.3.0'), { game: 'playing' }); const ups = await gun.api.upgrades(ID.cutlass, '11.3.0'); gun.view.set({ part: ups.find((u) => u.name.includes('Hazard-Zone')).id }); await gun.settled(); assert.match(gun.region('left'), /A job gives the CF-337 Panther "Hazard-Zone".*Recco Battaglia gives it for the job "Blackbox Retrieval"/); assert.equal(gun.main, 'Open the job'); await gun.press('Or make it yourself'); assert.equal(gun.went.screen, 'blueprints'); await gun.back(); await gun.press('Open the job'); assert.equal(gun.went.tab, 'job'); const job = await open(`jobs?tab=job&id=${gun.went.id}`, { game: 'playing' }); assert.match(job.text, /Blackbox Retrieval/);
});
test('where no shop sells one the page says how much is known, and the only one there is stands there at once', { skip }, async () => {
  const guns = await open('parts?kind=Ship gun&size=7&fits=0', { game: 'playing' }); assert.match(guns.text, /No shop sells one ?5 parts are known, and nobody has written down where they come from\./); await guns.press('Show them all the same'); assert.equal(bars(guns).length, 5);
  const radar = await open('parts?kind=Radar&size=4&fits=0', { game: 'playing' }); assert.match(radar.big, /The BroadSpec-Max is in shops, price not known/); assert.ok(!radar.presses.includes('Only what shops sell')); assert.doesNotMatch(radar.text, /No shop sells one/);
});
test('without a ship the same page lists a whole kind', { skip }, async () => {
  const page = await open('parts?kind=Ship gun', { who: 'new' }); const guns = page.data.all.kinds.find((k) => k.kind === 'Ship gun'); assert.equal(guns.count, 157); assert.doesNotMatch(page.text, /Yours/); assert.match(page.text, /Which ship do you fly\?/);
  await page.press('Size 3'); assert.equal(page.data.list.total, 32); assert.match(page.big, /Strongest of size 3 in shops Predator for \d\d,\d{3} aUEC/); assert.equal(page.data.list.rows.find((u) => u.id === page.data.list.best).name, 'Predator Scattergun'); assert.ok(page.part('18 in shops')); assert.match(page.main, /^Show the way/); assert.ok(bars(page).every((r) => !/^size/.test(r.under)));
  await page.press('All'); for (const r of bars(page)) assert.match(r.under, /^size \d+, /, r.name); // of all sizes together each row says its own
  const mine = await open('parts?kind=Ship gun', { game: 'playing' }); assert.match(mine.big, /Take 2 SW16BR3 for 72,140 aUEC/); await mine.press('Fits my Cutlass Black'); assert.equal(mine.data.group, null); assert.equal(mine.data.list.rows.some((u) => u.name === 'Predator Scattergun') || mine.data.size !== 3, true);
  const bomb = await open('parts?kind=Bomb rack', { game: 'playing' }); assert.match(bomb.text, /Nobody has measured these parts, so they stand in the order of their price\./); const emp = await open('parts?kind=EMP&size=4', { game: 'playing' }); assert.match(emp.big, /No shop sells one/);
});
test('parts locked to another ship are left out', { skip }, async () => {
  const page = await open(slot(ID.vulture, '28.0'), { game: 'playing' }); assert.match(page.big, /No shop sells anything for this slot/); assert.equal(page.main, 'Back to Vulture');
  const { api } = page; const { ups } = page.data; const all = await api.partsList({ kind: 'Salvage head' }); assert.ok(all.total > ups.length, `${all.total} are known, ${ups.length} fit`); for (const u of ups) assert.ok(all.rows.some((x) => x.id === u.id));
});
test('the first look at a ship says that it takes a few seconds', { skip }, async () => {
  const early = (page) => ({ ...page.data, plan: { ...page.data.plan, loaded: false, waits: true, groups: [], changes: [], next: null }, group: null }); const drawn = (page) => { const d = page.module.draw(page.view, early(page)); return ['left', 'right', 'cards'].map((r) => (d[r] ?? []).map((part) => part()).flat(Infinity).filter(Boolean).map((el) => el.textContent).join(' ')).join(' '); };
  const mine = await open('myship', { game: 'playing' }); assert.match(drawn(mine), /Looking up what your Cutlass Black is fitted with\s*That takes a few seconds\./); assert.doesNotMatch(drawn(mine), /listed|could not/);
  const slot_ = await open(slot(ID.cutlass, 56), { game: 'playing' }); assert.match(drawn(slot_), /Looking up what fits here/); assert.doesNotMatch(drawn(slot_), /no such slot/);
  const asked = []; const { api } = mine; await open(['myship', {}], { settings: { shipId: ID.mole }, answers: { shipPlan: (id, o) => { asked.push(o); return api.shipPlan(id, o); } } }); assert.deepEqual(asked.map((o) => !!o.saved), [true, false]); // first what is saved, and only then the wiki
});
test('the slot of a ship that is not mine is not called mine', { skip }, async () => {
  const page = await open(slot(ID.vulture, '58'), { game: 'playing' }); assert.match(page.big, /^2 shields, size 1 on the Vulture Take 2 5SA 'Rhada' for/); assert.match(page.region('left'), /Stronger than its Bulwark, nothing worse/); assert.ok(page.part('Instead of its Bulwark')); assert.match(page.text, /Now 2,527.*in it now/); assert.doesNotMatch(page.region('left') + page.region('right') + page.region('cards'), /\b[Yy]ours?\b/);
  await page.press('Bulwark'); assert.match(page.big, /Its Bulwark is in these slots/); await page.press('Back to Vulture'); assert.deepEqual(page.went, { screen: 'ships', id: ID.vulture });
  for (const address of [slot(ID.vulture, '58'), slot(ID.vulture, '999')]) { const back = await open(address, { game: 'playing' }); assert.ok(back.presses.includes('Vulture'), `${address}: the way back over the page leads to that ship`); await back.press('Vulture'); assert.deepEqual(back.went, { screen: 'ships', id: ID.vulture }); }
  const own = await open(slot(ID.vulture, '58'), { settings: { shipId: ID.vulture } }); assert.match(own.big, /on your Vulture/); assert.ok(own.presses.includes('My ship')); await own.press('Bulwark'); await own.press('Back to Vulture'); assert.equal(own.went.screen, 'myship');
});
test('the sign i explains the numbers by the names they have on the page', { skip }, async () => {
  const page = await open(slot(ID.cutlass, 56), { game: 'playing' }); await page.press('About these numbers'); for (const words of ['Strength: ', 'Strength comes back: ', 'Waits after a hit: ']) { assert.ok(page.small.includes(words), page.small); assert.ok(page.text.includes(words.slice(0, -2)), words); }
});
test('without a ship the slot asks which one it is, and an old address still says that a ship is gone', { skip }, async () => {
  for (const guided of [false, true]) { const page = await open('parts?slot=56', { who: 'new', guided }); assert.match(page.big, /Which ship do you fly\?/); assert.equal(page.main, 'Pick your ship'); assert.doesNotMatch(page.text, /no longer/); }
  assert.match((await open('parts?ship=gone&slot=56', { who: 'new' })).big, /no longer in the data/); const none = await open('parts?kind=Ship gun&size=7&all=1&fits=0', { game: 'playing' }); assert.equal(none.main, 'Show all sizes'); await none.press('Show all sizes'); assert.ok(none.data.list.rows.some((u) => u.sold));
});
test('every state of the parts says one thing to do', { skip }, async () => {
  const states = [[slot(ID.cutlass, 56), { game: 'rough' }, 'How to earn that', /Save up for the 5MA 'Chimalli'/], [slot(ID.vulture, '28.0.0'), { game: 'playing' }, 'Back to Vulture', /No shop sells a faster scraper than its Cinch/], [slot(ID.cutlass, 50), { game: 'playing' }, 'Show me the steps', /Take the Observer for 24,000 aUEC/], [slot(ID.cutlass, 999), { game: 'playing' }, 'Back to my ship', /Your Cutlass Black has no such slot/], [slot(ID.mole, 1), { game: 'playing' }, 'Try again', /The slots of the MOLE could not be looked up/], [slot('gone', 1), { game: 'playing' }, 'Back to my ship', /no longer in the data/], [slot(ID.cutlass, 56), { guided: true }, 'Close the steps', /Take the 5MA/]];
  for (const [at, options, words, big] of states) { const page = await open(at, options); assert.equal(page.main, words, at); assert.match(page.big, big); assert.equal(mains(page), 1, at); }
  const rented = await open(slot(ID.cutlass, 56), { before: (api) => api.setRented(ID.cutlass, true) }); assert.match(rented.big, /Rented ships keep the parts they came with/); assert.equal(rented.main, 'Back to Cutlass Black');
});

// --- Which ship next ---
const WORKS = ['Mining', 'Salvage', 'Rescue', 'Hauling', 'Fighting', 'Racing'];
const names = async (api) => (await api.ships({})).rows; const named = (all, name) => all.find((s) => s.name === name);
const tile = (page, word) => page.root.querySelectorAll('.tiles .tile').find((t) => t.textContent.trim().startsWith(word));
test('for each work one ship that does this work', { skip }, async () => {
  const page = await open('ships', { game: 'playing' }); const { tiles, work } = page.data.best; assert.deepEqual(page.root.querySelectorAll('.tiles .tile b').map((b) => b.textContent.trim()), WORKS);
  const kinds = { mining: 'mining', salvage: 'salvage', rescue: 'medical', hauling: 'cargo', 'ship combat': 'military', racing: 'racing' };
  for (const t of tiles) { const s = await page.api.ship(t.ship.id); assert.ok(s.roles.includes(kinds[t.work]), `${t.work}: ${t.ship.name} ${s.roles}`); assert.ok(tile(page, WORKS[tiles.indexOf(t)]).textContent.includes(t.ship.name)); }
  assert.equal(work, 'mining'); assert.equal(page.big, 'Mining Cheapest way into new work Rent a ROC for 2,468 aUEC a day at Vantage Rentals, Pyro Gateway (Stanton), 2 min away'); assert.equal(page.main, 'Show the way'); assert.equal(mains(page), 1);
});
test('the money decides between rent, buy and save up', { skip }, async () => {
  const at = async (money, work) => { const page = await open('ships', { before: (api) => api.coachMoney(money) }); await page.press(work); return page; };
  assert.match((await at(214500, 'Mining')).big, /Rent a ROC for 2,468 aUEC a day/); const poor = await at(1000, 'Mining'); assert.match(poor.big, /Save up for a ROC/); assert.equal(poor.main, 'How to earn that'); assert.match(poor.region('left'), /You have 1,000/);
  await poor.press('How to earn that'); assert.deepEqual([poor.went.screen, poor.went.tab, poor.went.need], ['jobs', 'ways', poor.data.one.short]); const rich = await at(3000000, 'Fighting'); assert.match(rich.big, /Buy an Arrow for 1,984,500 aUEC/); assert.doesNotMatch(rich.big, /a day/);
});
test('a vehicle is only offered with the word on who carries it', { skip }, async () => {
  const page = await open('ships?work=mining', { game: 'playing' }); assert.match(page.region('left'), /Your Cutlass Black carries it\./); const gladius = named(await names(page.api), 'Gladius');
  const other = await open('ships?work=mining', { settings: { shipId: gladius.id } }); assert.match(other.region('left'), /You need a ship that carries it, such as a Nomad\./);
});
test('two pages say the same about who carries a vehicle', { skip }, async () => {
  const gladius = named(await names((await open('ships')).api), 'Gladius').id; const says = (page) => page.region('left').match(/[^.]*carries it[^.]*\./)?.[0].match(/You.*/)[0];
  for (const [options, words] of [[{ game: 'playing' }, 'Your Cutlass Black carries it.'], [{ settings: { shipId: gladius } }, 'You need a ship that carries it, such as a Nomad.']]) for (const address of ['ships?work=mining', 'ships?id=' + ID.roc, `ships?id=${ID.roc}&how=buy`, 'ships?list=rent&work=mining']) { const page = await open(address, options); assert.equal(says(page), words, address); assert.equal(page.region('left').match(/carries it/g).length, 1); }
});
test('cheapest is only said where nothing cheaper is listed', { skip }, async () => {
  const page = await open('ships', { game: 'playing' }); const roles = { mining: 'mining', salvage: 'salvage', rescue: 'medical', hauling: 'cargo', 'ship combat': 'military', racing: 'racing' }; let good = 0;
  for (const [work, role] of Object.entries(roles)) { page.view.set({ work }); await page.settled(); const { offer } = page.data.one; const cheap = (await page.api.ships({ role, pay: 'rent', sort: 'cheap' })).rows[0].rentPick.price; if (/Cheapest/.test(page.big)) assert.ok(offer.price <= cheap, work); else good += /A good way into it/.test(page.big) ? 1 : 0; }
  assert.ok(good >= 2);
});
test('a price in a list has the dot for its age, not a number of days beside it', { skip }, async () => {
  for (const address of ['ships', 'ships?work=hauling', 'ships?list=rent', 'ships?list=buy&as=table', slot(ID.cutlass, 56), 'parts?kind=Shield', 'myship']) { const page = await open(address, { game: 'playing' }); const lists = page.root.querySelectorAll('.tiles, .outlines, .rows, .bars, table').filter((x) => x.checkVisibility()); assert.ok(lists.length, address); for (const x of lists) for (const el of x.querySelectorAll('.age')) assert.match(el.textContent, /old$/, `${address}: ${el.textContent}`); assert.ok(lists.some((x) => x.querySelector('i.dot')), address); }
});
test('the rental clock takes what works and says so before', { skip }, async () => {
  const page = await open('ships', { game: 'playing', before: () => {} }); await page.press('How renting works'); const at = async (days) => { await page.press('Rented, start the clock'); assert.match(page.small, /up to 30 days/); await page.type('Days', days, { enter: false }); await page.press('Start the clock'); return (await page.api.timers()).filter((x) => x.text === 'ROC rental ends').map((x) => Math.round((x.until - page.now()) / 864000) / 100); };
  for (const days of ['1.5', 'abc', '', '31', '0']) { assert.deepEqual(await at(days), [], days); assert.match(page.small, /How many days/); await page.key('Escape'); } assert.deepEqual(await at('30'), [30]); assert.ok(!page.small);
});
test('my own ship is never offered to me', { skip }, async () => {
  for (const [id, word] of [[ID.vulture, 'Salvage'], [ID.roc, 'Mining'], [named(await names((await open('ships', {})).api), 'MISC Hull C').id, 'Hauling']]) {
    const page = await open('ships', { settings: { shipId: id } }); const own = page.data.ship.name; for (const t of page.data.best.tiles) assert.ok(t.ship.id !== id || !t.offer, `${own}: ${t.work}`); await page.press(word); assert.doesNotMatch(page.big, new RegExp(`(Rent|Buy|Save up for) an? ${own}`), own); assert.ok(page.main, own);
  }
});
test('a bigger hauler means more cargo than mine', { skip }, async () => {
  const page = await open('ships?work=hauling', { game: 'playing' }); assert.match(page.big, /Your Cutlass Black hauls already, 46 SCU Rent a MISC Hull A/); for (const x of [page.data.one, ...page.data.one.other]) assert.ok(x.ship.cargo > 46, x.ship.name);
  assert.match(page.part('Ships for hauling, to scale'), /MISC Hull A 32,319 64 SCU C1 Spirit 62,370 64 SCU RAFT 67,331 38 days,? old 192 SCU/);
});
test('the price in a tile is the price on the page of the ship', { skip }, async () => {
  const page = await open('ships', { game: 'playing' }); for (const t of page.data.best.tiles) { const own = await open(['ships', { id: t.ship.id }], { game: 'playing' }); assert.ok(own.big.includes(n(t.offer.price)), `${t.work}: ${own.big}`); assert.ok(tile(page, WORKS[page.data.best.tiles.indexOf(t)]).textContent.includes(n(t.offer.price))); }
});
test('outlines are true to scale', { skip }, async () => {
  const page = await open('ships?work=salvage', { game: 'playing' }); const [person, ...ships] = page.root.querySelectorAll('.to-scale .stand').map((s) => s.firstElementChild); const all = [page.data.one, ...page.data.one.other].map((x) => x.ship).slice(0, 4); const drawn = ships.map((s, i) => [Number(s.getAttribute('height')), all[i].length]);
  const scale = drawn[0][0] / drawn[0][1]; for (const [high, long] of drawn.filter(([, long]) => long)) assert.ok(Math.abs(high - long * scale) <= 1, `${high} for ${long} m`); const you = person.matches('svg') ? person : person.querySelector('svg'); assert.ok(Math.abs(Number(you.getAttribute('height')) - 1.8 * scale) <= 1);
  const [i, none] = [all.findIndex((s) => !s.length), 'size not known']; assert.ok(i > 0 && page.part('Ships for salvage, to scale').includes(none)); await page.press('Vulture', { inside: page.root.querySelector('.to-scale') }); assert.match(page.big, /Another ship for it Rent a Vulture for 69,457 aUEC a day at Teach's Rentals, Levski, 9 min and one jump away/); await page.press('MISC Fortune', { inside: page.root.querySelector('.to-scale') }); assert.match(page.big, /Rent a MISC Fortune/);
});
test('choosing a work here does not change my wishes', { skip }, async () => {
  const page = await open('ships', { game: 'playing' }); const before = (await page.api.coach()).me.likes; for (const word of WORKS) { await page.press(word); assert.ok(page.big.startsWith(word), page.big); }
  assert.deepEqual((await page.api.coach()).me.likes, before); assert.equal(page.asked.filter(([call]) => /^(set|coach(Set|Answer|Money)|add)/.test(call)).length, 0);
});
test('one work, one press', { skip }, async () => {
  const { AREAS } = await import('../src/ui/frame/doors.mjs'); const [, address] = AREAS.find((x) => x.id === 'ships').tabs.find(([word]) => word === 'Ships'); const page = await open(address, { game: 'playing' }); await page.press('Salvage'); assert.match(page.big, /^Salvage Cheapest way into it Rent a MISC Fortune/); assert.equal(page.tab, 'Ships');
  const mark = page.data.one.ship.id; await page.press('All ships for salvage'); assert.deepEqual(page.went, { screen: 'ships', list: 'all', work: 'salvage', mark }); await page.settled(); assert.ok(page.data.rows.length > 4 && page.data.rows.every((s) => s.roles.includes('salvage')));
});
test('every state of which ship next says one thing to do', { skip }, async () => {
  const states = [[{ who: 'new' }, 'This is my ship'], [{ game: 'rough' }, 'Quick ways to earn that'], [{ game: 'playing', lists: 'down' }, 'Show the way'], [{}, 'Show the way'], [{ game: 'playing', guided: true }, 'Show me my next step']];
  for (const [options, words] of states) { const page = await open('ships', options); assert.equal(page.main, words, JSON.stringify(options)); assert.equal(mains(page), 1); }
  const nobody = { work: 'mining', does: false, kind: null, offer: null, short: null, ship: null, opens: null, why: null, rides: null, other: [], tiles: [], first: null }; // the first day, while hardly any list is there
  const none = await open('ships?work=mining', { game: 'playing', answers: { shipFor: () => nobody } }); assert.match(none.big, /No ship for mining found/); assert.equal(none.main, 'All ships for mining'); assert.equal(mains(none), 1); assert.doesNotMatch(none.text, /to scale|What do you want to do/);
  const first = await open('ships', { who: 'new', answers: { ships: () => ({ rows: [], counts: { all: 0, rent: { all: 0, within: 0 }, buy: { all: 0, within: 0 } } }), shipFor: () => nobody } }); assert.match(first.big, /Which ship do you have\?/); assert.equal(first.main, 'Pick your ship'); assert.equal(mains(first), 1);
  const page = await open('ships', { game: 'playing', before: () => {} }); await page.press('How renting works'); assert.match(page.part('How to rent it'), /Choose the ROC/); await page.press('Rented, start the clock'); assert.match(page.small, /How many days\?/); await page.type('Days', 3, { enter: false }); await page.press('Start the clock');
  assert.equal(page.said, 'The clock runs for 3 days.'); assert.ok((await page.api.timers()).some((x) => x.text === 'ROC rental ends' && Math.round((x.until - page.now()) / 86400000) === 3));
});
test('while the prices of the ships are missing, the window says so instead of a page without them', { skip }, async () => {
  for (const [page, list] of [['ships', 'ships'], ['ship', 'ships'], ['myship', 'gear'], ['parts', 'gear']]) assert.deepEqual((await import(`../src/ui/pages/${page}.mjs`)).lists, [list], page);
  for (const lists of ['coming', 'lost']) for (const address of ['ships', 'ships?list=rent', 'ships?id=' + ID.vulture, 'myship', 'parts?kind=Shield']) assert.equal((await open(address, { game: 'playing', lists })).waits, true, `${address} ${lists}`);
});

// --- The list of ships ---
const FORMS = ['tall', 'wide', 'narrow'];
const ordered = (list, way = 1) => list.every((x, i) => !i || way * (x - list[i - 1]) >= 0);
const numbers = (words) => Number(String(words).replace(/[^\d]/g, ''));
const opened = async (address, options) => { const page = await open(address, options); page.go = async (patch) => { page.view.set(patch); await page.settled(); }; page.all = async () => { const more = page.presses.find((x) => /^\d+ more$/.test(x)); if (more) await page.press(more); return page.rows('ships'); }; return page; };
test('the list opens on what I can pay, cheapest first', { skip }, async () => {
  const page = await opened('ships?list=rent', { game: 'playing' }); assert.equal(page.part('40 ships to rent with your money').startsWith('40 ships'), true); assert.match(page.rows('ships')[0], /^MPUV Tractor 16 SCU Baijini Point, under 1 min 1,246$/); assert.match(page.big, /^ROC Light mining Rent it for 2,468 aUEC a day/);
  const rows = await page.all(); assert.equal(rows.length, 40); const prices = page.data.rows.map((s) => s.rentPick.price); assert.ok(ordered(prices)); assert.ok(prices.every((p) => p <= page.view.me.money)); await page.press('Only what I can pay'); assert.match(page.text, /46 ships to rent /); assert.equal((await page.all()).length, 46);
  const poor = await opened('ships?list=rent', { game: 'rough' }); assert.match(poor.big, /^MPUV Tractor Light freight Save up for it 1,246 aUEC a day/); assert.match(poor.region('left'), /You have 950 ?296 to go/); assert.equal(poor.main, 'How to earn that'); assert.ok(poor.part('46 ships to rent')); assert.doesNotMatch(poor.text, /No ship fits|with your money/); // never an empty list because of the money
});
test('no ship gets lost when editions fold', { skip }, async () => {
  const page = await opened('ships?list=all', { game: 'playing' }); assert.equal(page.data.rows.length, 334); const rows = await page.all(); const under = page.data.rows.filter((s) => s.foldInto); assert.equal(rows.length + under.length, 334); assert.ok(under.length > 50, String(under.length));
  assert.ok(under.every((s) => page.data.rows.some((x) => x.id === s.foldInto && !x.foldInto))); const cat = page.data.rows.find((s) => s.name === 'Caterpillar'); assert.match(rows.find((r) => r.startsWith('Caterpillar')), /and 2 editions/); assert.match(rows.find((r) => r.startsWith('Galaxy')), /with cargo module or medical module too/); await page.go({ pick: cat.id }); assert.deepEqual((await page.all()).filter((r) => r.startsWith('Caterpillar')).length, 3);
});
test('the count in the heading is the number of rows', { skip }, async () => {
  const page = await opened('ships?list=rent', { game: 'playing' }); for (const list of ['rent', 'buy', 'all']) for (const word of ['Any work', ...WORKS]) { await page.go({ list, sort: null }); await page.press(word); const head = page.data.head; assert.equal(numbers(/^(?:All )?(\d+|No)/.exec(head)[1]), page.data.rows.length, `${list} ${word}: ${head}`); assert.ok(page.text.includes(head)); }
});
test('the number the list goes by is in every row', { skip }, async () => {
  const says = { cheap: /\d{1,3}(,\d{3})*( \d+ days old)?$/, cargo: / (\d[\d,]* SCU|no hold|hold not known) /, crew: / crew (\d|not known)/, name: /^\S/, near: /(, here|, (under )?\d+ min|, one jump) / }; const page = await opened('ships?list=buy&as=list&dear=1', { game: 'playing' });
  for (const form of FORMS) { await page.turn(form); for (const [sort, words] of Object.entries(says)) { await page.go({ sort }); const rows = await page.all(); assert.ok(rows.length > 100); for (const r of rows) assert.match(r, words, `${form} ${sort}`); } }
  await page.go({ sort: 'cargo' }); assert.ok(ordered(page.data.rows.map((s) => s.cargo ?? 0), -1)); await page.go({ sort: 'crew' }); assert.ok(ordered(page.data.rows.map((s) => s.crewMin ?? s.crew ?? 99))); await page.go({ sort: 'cheap' }); assert.ok(ordered(page.data.rows.map((s) => s.buyPick.price)));
});
test('no column of today is missing', { skip }, async () => {
  const page = await opened('ships?list=all', { game: 'playing' }); await page.press('As a table'); const heads = () => page.root.querySelectorAll('thead th').map((x) => [x.textContent.trim(), x.getAttribute('aria-sort')]); assert.deepEqual(heads().map(([x]) => x), ['Ship', 'Cargo', 'Crew', 'Pad', 'Rent a day', 'Buy']);
  while (page.presses.some((x) => /^Show \d+ more$/.test(x))) await page.press(page.presses.find((x) => /^Show \d+ more$/.test(x))); assert.equal(page.table.length, 334);
  for (const [i, word] of ['Ship', 'Cargo', 'Crew', 'Pad', 'Rent a day', 'Buy'].entries()) { const first = heads()[i][1]; await page.press(word, { inside: page.root.querySelector('thead') }); assert.ok(heads()[i][1] && heads()[i][1] !== first, word); if (['Cargo', 'Rent a day', 'Buy'].includes(word)) assert.ok(ordered(page.table.map((r) => r[i]).filter((x) => /^\d/.test(x)).map((x) => numbers(/^[\d,]+/.exec(x)[0])), word === 'Cargo' ? -1 : 1), word); }
  assert.ok(page.table.every((r) => r.every(Boolean)), 'no empty field'); await page.turn('narrow'); assert.equal(page.table[0].length, 6);
});
test('one set of words for the work', { skip }, async () => {
  const page = await open('ships', { game: 'playing' }); const words = page.root.querySelectorAll('.tiles .tile b').map((b) => b.textContent.trim()); await page.press('40 ships to rent'); const { went } = page; const list = await open('ships?list=rent', { game: 'playing' }); const chips = list.presses.slice(list.presses.indexOf('Any work'));
  assert.deepEqual(words, WORKS); assert.deepEqual(chips.slice(0, 8), ['Any work', ...words, 'More']); assert.deepEqual(went, { screen: 'ships', list: 'rent', mark: ID.roc }); await list.press('More'); assert.match(list.small, /Ground vehicles.*Exploration.*Starter.*Refueling.*New in 5\.0.*Carries boxes of 32 SCU/);
});
test('an edition with its own dealer shows its price', { skip }, async () => {
  const page = await opened('ships?list=all&q=titan', { game: 'playing' }); assert.match((await page.all()).join(' | '), /Avenger Titan 8 SCU Lorville, 2 min also as Renegade for 1,759,590/); await page.go({ q: 'gladius' }); assert.match((await page.all()).join(' | '), /also as Valiant for 2,765,070/);
});
test('the answer follows the marked row', { skip }, async () => {
  const page = await opened('ships?list=rent', { game: 'playing' }); page.reach(page.rows('ships')[0]); for (let i = 0; i < 3; i++) await page.key('ArrowDown'); await page.key('Enter'); const fourth = page.data.rows[3]; assert.ok(page.big.startsWith(`${fourth.name} `), page.big); assert.ok(page.big.includes(n(fourth.rentPick.price)));
  await page.key('Enter'); assert.deepEqual(page.went, { screen: 'ships', id: fourth.id, how: 'rent' }); await page.back(); assert.ok(page.big.startsWith(`${fourth.name} `)); assert.equal(page.went.list, 'rent');
});
test('up to three ships, the ticks stay', { skip }, async () => {
  const page = await opened('ships', { game: 'playing' }); page.follows = true; await page.press('Compare ships'); assert.match(page.region('left'), /Tick two or three ships\./); const tick = async (i) => { page.root.querySelectorAll('.rows [role="checkbox"], .rows [role="switch"], .rows .tick').filter((x) => x.matches('button, [role]'))[i].click(); await page.settled(); };
  await tick(0); assert.match(page.text, /Tick one more/); await tick(1); assert.match(page.text, /Compare 2 side by side/); await tick(2); await tick(3); assert.equal(page.said, 'Three fit side by side. Take one out first.'); assert.equal(page.data.held.length, 3); const held = page.data.held.map((s) => s.id);
  await page.press('Close the list'); assert.equal(page.went.list, undefined); await page.press('40 ships to rent'); assert.deepEqual(page.data.held.map((s) => s.id), held); await page.press('Compare 3 side by side'); assert.deepEqual(page.went, { screen: 'ships', compare: held }); await page.back();
  for (const id of held) { page.view.set({ ticks: page.data.held.map((s) => s.id).filter((x) => x !== id) }); await page.settled(); } assert.equal(page.data.held.length, 0); page.follows = false;
});
test('a box size leaves only ships that take it', { skip }, async () => {
  const page = await opened('ships?list=rent&box=32', { game: 'playing' }); assert.equal(page.data.head, '6 ships to rent with your money carry boxes of 32 SCU'); assert.equal((await page.all()).length, 6); assert.match(page.big, /^C1 Spirit Light freight Rent it for 62,370/); assert.match(page.rows('ships')[0], /^MISC Freelancer .*59,251 38 days,? old$/); assert.match(page.text, /The box size of 4 more is not known\./);
  for (const s of page.data.rows) assert.ok(s.boxes.split(',').includes('32'), s.name); await page.press('Only what I can pay'); assert.equal(page.data.rows.length, 7); await page.press('32 SCU boxes'); assert.equal(page.view.params.box ?? null, null); assert.equal(page.data.rows.length, 46);
});
test('ships without a dealer say why', { skip }, async () => {
  const page = await opened('ships?list=all', { game: 'playing' }); const rows = await page.all(); const none = page.data.rows.filter((s) => !s.foldInto && !s.rentPick && !s.buyPick); assert.ok(none.length > 80); for (const s of none) assert.match(rows.find((r) => r.startsWith(`${s.name} `)), /not sold|from Wikelo|not in the game yet|new in 5\.0/, s.name);
  for (const word of ['not sold', 'from Wikelo', 'not in the game yet', 'new in 5.0']) assert.ok(rows.some((r) => r.includes(word)), word); await page.press('As a table'); await page.press('Buy', { inside: page.root.querySelector('thead') }); assert.ok(page.table.every((r) => r[5]));
});
test('nothing found keeps the way out, and the search finds a ship or a maker', { skip }, async () => {
  const page = await opened('ships?list=all&q=zzz', { game: 'playing' }); assert.match(page.big, /No ship fits all of this/); assert.equal(page.main, 'Clear all filters'); await page.press('Clear all filters'); assert.equal(page.data.rows.length, 334); const drake = await page.find('drake'); assert.ok(drake.length > 10); assert.deepEqual(drake[0].address[0], 'ships'); assert.ok((await page.find('vultu')).some((r) => r.address[1].id === ID.vulture));
  for (const form of ['tall', 'wide', 'narrow']) for (const as of ['', '&as=table']) { const none = await open(`ships?list=rent&work=refuel${as}`, { game: 'playing', form }); assert.match(none.big, /No ship fits all of this/, `${form}${as}`); assert.equal(none.main, 'Clear all filters'); assert.equal(none.root.textContent.match(/No ship fits/g).length, 1, 'said once'); assert.ok(!none.presses.includes('As a table') && !none.presses.includes('As a list')); await none.press('Clear all filters'); assert.ok(none.data.rows.length > 10); assert.equal(none.view.params.list, 'rent'); }
});
test('the list for one kind of work marks the ship that its page names', { skip }, async () => {
  for (const game of ['playing', 'rough']) for (const work of ['mining', 'salvage', 'rescue', 'hauling', 'ship combat', 'racing', 'refuel']) { const page = await open(`ships?work=${work}`, { game }); const said = /(?:Rent|Buy|Save up for) an? (.+?) (?:for )?([\d,]+) aUEC/.exec(page.big); assert.ok(said, page.big);
    for (const [form, as] of [['tall', 'list'], ['wide', 'table']]) { const list = await open(`ships?list=all&work=${work}&as=${as}`, { game, form }); assert.equal(list.data.one.name, said[1], `${game} ${work} ${form} ${as}: ${list.big}`); assert.ok(list.big.includes(said[2]), list.big); } }
  const all = await open('ships?list=all', { game: 'playing' }); assert.deepEqual(all.data.rows.slice(0, 3).map((s) => s.name), [...all.data.rows].map((s) => s.name).sort((p, q) => p.localeCompare(q)).slice(0, 3)); // without a kind of work by name
});

// --- One ship ---
test('one large line says how I get this ship', { skip }, async () => {
  const page = await open('ships?id=' + ID.vulture, { game: 'playing' }); const seen = {}; const ways = { rent: /Rent it for [\d,]+ aUEC a day/, buy: /Buy it for [\d,]+ aUEC/, save: /Save up for it [\d,]+ aUEC/, wikelo: /Wikelo trades it/, none: /No shop sells or rents it/, fresh: /No shop is known yet/, later: /Not in the game yet/, yours: /You fly this one/ };
  const met = new Set(); const some = (await names(page.api)).filter((s, i) => { const like = [!!s.rentPick, !!s.buyPick, !!s.rentShort, !!s.short, s.flying, s.isNew, !!s.facts].join(); const first = !met.has(like); met.add(like); return first || i % 6 === 0 || Object.values(ID).includes(s.id); }); assert.ok(some.length >= 60, String(some.length)); // one of each sort and every sixth: all 332 were opened once, that takes half a minute
  for (const s of some) { page.view.set({ id: s.id }); await page.settled(); const fits = Object.entries(ways).filter(([, words]) => words.test(page.big)).map(([k]) => k); assert.equal(fits.length, 1, `${s.name}: ${page.big}`); seen[fits[0]] = (seen[fits[0]] ?? 0) + 1; assert.equal(mains(page), 1, s.name); assert.ok(page.big.startsWith(s.name), s.name); }
  assert.deepEqual(Object.keys(seen).sort(), ['buy', 'fresh', 'later', 'none', 'rent', 'save', 'wikelo', 'yours'].sort(), JSON.stringify(seen)); assert.equal(seen.yours, 1);
});
test('the bar and the missing sum agree', { skip }, async () => {
  const page = await open('ships?id=' + ID.vulture, { game: 'playing' }); assert.match(page.part('To keep it'), /2,513,700 aUEC .*You have 214,500 ?2,299,200 to go/); assert.equal(214500 + page.data.ship.short, page.data.ship.buyPick.price); assert.equal(page.view.me.money, 214500);
  const arrow = await open('ships?id=' + ID.arrow, { game: 'playing' }); const { short, buyPick } = arrow.data.ship; assert.equal(short + 214500, buyPick.price); assert.ok(arrow.region('left').includes(`${n(short)} to go`)); assert.equal(arrow.main, 'How to earn that'); await arrow.press('How to earn that'); assert.equal(arrow.went.need, short);
});
test('the mark is the typical ship of the same pad', { skip }, async () => {
  const page = await open('ships?id=' + ID.vulture, { game: 'playing' }); const usual = page.data.usual; assert.deepEqual(usual, (await page.api.shipMiddle()).S); const known = [];
  for (const s of await names(page.api)) { const shield = s.pad === 'S' && (s.rentPick || s.buyPick) ? (await page.api.ship(s.id)).facts?.shield : null; if (shield != null) known.push(shield); }
  assert.ok(known.filter((x) => x < usual.shield).length <= known.length / 2 && known.filter((x) => x > usual.shield).length <= known.length / 2, `${usual.shield} of ${known.length}`);
  const bar = page.root.querySelectorAll('.bars li').find((li) => li.textContent.includes('Shield')).querySelector('.bar'); const share = page.data.ship.facts.shield / usual.shield; assert.ok(Math.abs(parseFloat(bar.style.getPropertyValue('width')) - share * 50) < 0.1, `${bar.style.getPropertyValue('width')} for ${share}`); assert.equal(Number(page.root.querySelector('ul.bars').style.getPropertyValue('--line')), 0.5); assert.match(page.part('What it can do'), /Usual for its size/);
});
test('no gauge without a number', { skip }, async () => {
  const page = await open('ships?id=' + ID.vulture, { game: 'playing' }); let seen = 0;
  for (const s of await names(page.api)) {
    const one = await page.api.ship(s.id); if (!one.pad || !one.facts || one.facts.quantumRange || seen >= 3) continue; page.view.set({ id: s.id }); await page.settled(); const li = page.root.querySelectorAll('.bars li').find((x) => x.textContent.includes('Jump range')); if (!li) continue;
    seen++; assert.match(li.textContent, s.roles.includes('ground') || one.quantum === false ? /none/ : /not known/, s.name); assert.ok(!li.querySelector('.bar i'), s.name);
  }
  assert.equal(seen, 3); page.view.set({ id: ID.carrack }); await page.settled(); assert.equal(page.root.querySelectorAll('.bars li').length, 0); assert.match(page.part('What it can do'), /456 SCU cargo .*172,800 shield /);
});
test('nothing of today is gone', { skip }, async () => {
  const page = await open(['ships', { id: ID.vulture, facts: 'all' }], { game: 'playing' }); const f = page.data.ship.facts; const x = page.data.more.extras;
  const all = ['Light salvage, by Drake', '12 SCU', n(f.shield), n(f.health), `${n(f.scm)} m/s`, `${n(f.max)} m/s`, `${n(f.quantumRange)} million km`, `${n(f.quantumSpeed)} km/s`, 'Crew 1', '34 m long', 'Small landing pad', 'Boxes up to 8 SCU', `${n(f.guns)} damage a second`, `Armor ${n(f.armor)}`, 'Armor keeps shots', '34 × 16 × 9 m', '9 min', '3 min for 3,040 aUEC', 'Buccaneer your loaner until then',
    'Ore hold none', 'Medical beds none', 'Turrets none known', 'Missiles none known', `Turns ${x.turn}° a second`, 'Bed on board yes', 'Extra seats', `Rifle racks ${x.rifles}`, `Personal storage ${x.storage} SCU`, `For real money $${x.dollars}`, 'Parts to change 16', '5 shops sell it'];
  for (const words of all) assert.ok(page.text.includes(words), words); await page.press('About it'); assert.match(page.text, /Good for: taking apart bigger wrecks alone\. It is the classic salvage ship .* You alone\. /); assert.ok(page.text.includes(page.data.more.description.slice(0, 40))); assert.ok(!page.text.includes('Armor keeps shots'), 'one fold at a time');
  await page.press('Wiki page'); assert.equal(page.opened.at(-1), page.data.more.url); await page.press('Parts to change'); await page.press('2 shields'); assert.equal(page.went.screen, 'parts'); assert.equal(page.went.ship, ID.vulture);
});
test('what nobody has written down is not called none', { skip }, async () => {
  const all = await names((await open('ships')).api); const page = await open(['ships', { id: named(all, 'Cutlass Black Best In Show Edition').id }], { game: 'playing' }); assert.equal(page.data.ship.facts, null); assert.doesNotMatch(page.part('What it can do') ?? '', /none|Shield|Hull/); assert.equal(page.root.querySelectorAll('.bars li').length, 0);
  let seen = 0; for (const s of all) { const one = await page.api.ship(s.id); if (one.facts && !['shield', 'health', 'scm', 'quantumRange'].some((k) => !one.facts[k])) continue; if (++seen % 4) continue; page.view.set({ id: s.id }); await page.settled(); const says = page.root.querySelectorAll('.bars li').map((li) => li.textContent); // every fourth of those with a gap
    for (const [word, key] of [['Shield', 'shield'], ['Hull', 'health'], ['Combat speed', 'scm'], ['Jump range', 'quantumRange']]) { const row = says.find((t) => t.includes(word)); if (row && /none/.test(row)) { assert.ok(one.facts && !one.facts[key], s.name); assert.ok(s.roles.includes('ground') || (key === 'quantumRange' && one.quantum === false) || one.facts[key] === 0, `${s.name}: ${row}`); } } }
  assert.ok(seen > 40, String(seen));
});
test('buying chosen in the list opens the ship on buying', { skip }, async () => {
  for (const form of ['tall', 'wide']) { const list = await open('ships?list=buy&work=mining&pick=' + ID.roc, { game: 'playing', form }); assert.match(list.big, /Buy it for 98,753 aUEC at New Deal, Teasa Spaceport, Lorville/); await list.press('Open the ROC'); assert.deepEqual(list.went, { screen: 'ships', id: ID.roc, how: 'buy' }); const page = await open(['ships', { id: ID.roc, how: 'buy' }], { game: 'playing', form }); assert.match(page.big, /Buy it for 98,753 aUEC at New Deal, Teasa Spaceport, Lorville/); assert.match(page.part('Or rent it'), /2,468 aUEC a day/); }
  assert.match((await open(['ships', { id: ID.idris, how: 'buy' }], { game: 'playing' })).big, /No shop sells or rents it|Not in the game yet|Wikelo/);
});
test('the photo carries its credit, and only the wiki is asked', { skip }, async () => {
  const page = await open('ships?id=' + ID.vulture, { game: 'playing' }); const img = page.root.querySelector('.r-right img'); assert.match(img.getAttribute('src'), /^https:\/\/media\.starcitizen\.tools\//); assert.match(page.region('right'), /Picture: Star Citizen Wiki/);
  await page.press('Star Citizen Wiki'); assert.match(page.opened.at(-1), /^https:\/\/(starcitizen\.tools|api\.star-citizen\.wiki)\//); assert.equal(page.calls('shipMore').length, 1);
});
test('a ship without photo shows its outline', { skip }, async () => {
  const at = async (id, options = {}) => { const page = await open(['ships', { id }], { game: 'playing', ...options }); assert.equal(page.root.querySelectorAll('.r-right img').length, 0); assert.ok(page.root.querySelector('.r-right .to-scale svg')); return page; };
  assert.match((await at(ID.golem)).text, /Photo not loaded/); assert.doesNotMatch((await at(ID.raptor)).text, /photo/); const all = await names((await open('ships')).api);
  assert.match((await at(named(all, 'MOLE Carbon Edition').id)).text, /Nothing else is listed for it yet: no picture, no speeds and no parts\./);
  const page = await open('ships?id=' + ID.vulture, { game: 'playing' }); const early = page.module.draw(page.view, { ...page.data, waiting: true, more: null, plan: null }).right.map((part) => part()).flat(Infinity).filter(Boolean); assert.ok(early.some((el) => /Looking up the photo and the parts\. That takes a few seconds\./.test(el.textContent))); assert.ok(early.some((el) => el.matches('figure.to-scale')));
  page.root.querySelector('.r-right img').dispatch('error'); assert.match(page.region('right'), /Photo not loaded/); assert.doesNotMatch(page.region('right'), /Star Citizen Wiki|No picture/); // the wiki has one, but it does not come
});
test('every press on the page of a ship says what it did', { skip }, async () => {
  const page = await open('ships?id=' + ID.vulture, { game: 'playing', before: () => {} }); await page.press(page.presses.find((x) => /^Save for it/.test(x))); assert.equal(page.said, 'Added to your goals.'); await page.press('In your goals'); assert.equal(page.went.tab, 'goal'); await page.back();
  await page.press('Watch the price'); assert.equal(page.said, 'It is on your Home page now.'); await page.press('Watching the price'); assert.equal(page.said, 'Vulture is no longer watched.');
  await page.press('5 shops sell it'); assert.match(page.small, /5 shops sell the Vulture .*Best for you.*Cheapest.*Nearest.*2,513,700/); await page.key('Escape');
  const counted = async () => { const { settings } = await page.api.boot(); return [settings.shipId, settings.scu, (await page.api.runs({})).with.scu]; }; const was = await counted(); assert.equal(was[1], 46);
  await page.press('This is my ship'); assert.deepEqual(await counted(), [ID.vulture, 12, 12], 'what the note says is true'); assert.equal(page.said, 'Vulture is your ship now. Advice, job checks and trade routes count with 12 SCU.'); await page.news('book'); assert.match(page.big, /You fly this one/); assert.equal(page.main, 'See what to change first'); assert.match(page.part('To get another one'), /2,513,700 aUEC to buy .*69,457 aUEC a day/); await page.note.undo(); assert.deepEqual(await counted(), was); await page.news('book'); assert.match(page.big, /Rent it for/);
  const fresh = await open('ships?id=' + ID.vulture, { who: 'new', before: () => {} }); const begun = (await fresh.api.boot()).settings; await fresh.press('This is my ship'); assert.equal((await fresh.api.boot()).settings.scu, 12); await fresh.note.undo(); const { shipId, scu } = (await fresh.api.boot()).settings; assert.deepEqual([shipId, scu], [begun.shipId, begun.scu]);
});
test('every way out of the page of a ship leads where it says', { skip }, async () => {
  const page = await open('ships?id=' + ID.vulture, { game: 'playing' }); await page.press('Show the way to Levski'); assert.deepEqual([page.went.screen, page.went.buy.id, page.went.buy.rent], ['way', ID.vulture, true]); await page.back();
  await page.press('Compare it'); assert.deepEqual([page.went.list, page.went.tick, page.went.pick], ['all', ID.vulture, ID.vulture]); await page.back(); await page.press('Buccaneer'); assert.equal(page.went.screen, 'ships'); assert.notEqual(page.went.id, ID.vulture); await page.back(); assert.match(page.big, /^Vulture/);
  for (const form of ['tall', 'wide']) { const galaxy = await open(['ships', { id: ID.galaxy }], { game: 'playing', form }); assert.match(galaxy.part('If you lose it'), /Carrack ?your loaner until then/); await galaxy.press('Carrack'); assert.deepEqual(galaxy.went, { screen: 'ships', id: ID.carrack }); }
  const { ship } = (await open(['ships', { id: ID.galaxy }], { game: 'playing' })).data; const nameless = await open(['ships', { id: ID.galaxy }], { game: 'playing', answers: { ship: (id) => (id === ID.galaxy ? { ...ship, loaners: [{ id: null, name: 'Carrack' }] } : null) } }); assert.match(nameless.part('If you lose it'), /Carrack ?your loaner until then/, 'a loaner no list knows is named all the same');
});
test('every state of one ship says one thing to do', { skip }, async () => {
  const states = [[ID.vulture, {}, 'Show the way to Levski'], [ID.vulture, { who: 'new' }, 'Show the way to Levski'], [ID.vulture, { game: 'playing', guided: true }, 'Show the way to Levski'], [ID.arrow, { game: 'playing' }, 'How to earn that'], [ID.cutlass, { game: 'playing' }, 'See what to change first'], [ID.idris, { game: 'playing' }, 'Tell me when a shop has it'], [ID.raptor, { game: 'playing' }, 'Tell me when a shop has it'], [ID.asgard, { game: 'playing' }, 'See the trade'], [ID.vulture, { game: 'playing', lists: 'down' }, 'Show the way to Levski'], ['gone', { game: 'playing' }, 'Back to ships']];
  for (const [id, options, words] of states) { const page = await open(['ships', { id }], options); assert.equal(page.main, words, `${id} ${JSON.stringify(options)}`); assert.equal(mains(page), 1); assert.doesNotMatch(page.text, /undefined|NaN|null/); }
  const page = await open(['ships', { id: 'gone' }], { game: 'playing' }); assert.equal(page.big, 'This ship is no longer in the data'); await page.press('Back to ships'); assert.deepEqual(page.went, { screen: 'ships' });
  const watch = await open(['ships', { id: ID.idris }], { game: 'playing', before: () => {} }); await watch.press('Tell me when a shop has it'); assert.equal(watch.said, 'It is on your Home page now.'); assert.equal(watch.main, 'Watching for a shop');
});
test('without internet the pages say so and do not blame the wiki', { skip }, async () => {
  const cut = { loaded: false, unasked: false, error: 'offline', groups: [], best: null, also: [], trade: null }; const { api } = await open('myship', { game: 'playing' }); const plan = await api.shipPlan(ID.cutlass, {});
  for (const [error, says, not] of [['offline', /No internet/, /wiki does not answer/], ['the site is down', /The wiki does not answer/, /No internet/]]) for (const a of ['myship', slot(ID.cutlass, 'x')]) {
    const page = await open(a, { game: 'playing', answers: { shipPlan: () => ({ ...plan, ...cut, error }) } }); assert.match(page.text, says, a); assert.doesNotMatch(page.text, not, a); assert.equal(page.main, 'Try again', a);
  }
});
test('in a narrow window the comparison has its one large press under the answer', { skip }, async () => {
  const at = ['ships', { compare: [ID.prospector, ID.mole] }]; const compared = async (form) => open(at, { game: 'playing', form });
  for (const form of ['tall', 'narrow']) { const page = await compared(form); assert.equal(mains(page), 1, form); assert.match(page.main, /^Take the /, form); assert.equal(/Take the/.test(page.region('left') ?? ''), form === 'narrow', form); }
});
test('the opened steps of a part are not pushed away by the drawing', { skip }, async () => {
  for (const form of ['tall', 'wide', 'narrow']) { const page = await open('myship', { game: 'playing', form }); assert.match(page.text, /Rough positions/, form); await page.press('Show me the steps'); assert.match(page.text, /How to fit it/, form); assert.equal(/Rough positions/.test(page.text), form === 'tall', form); }
});
test('where the answer is to buy, the sums below it name no second saving', { skip }, async () => {
  const page = await open(['blueprints', { id: '126749c2-1e22-4e39-9c79-e04b7761bb3e' }], { who: 'new' }); assert.match(page.big, /Buy a Hemera/); assert.match(page.text, /The Hemera costs [\d,]+ more A fabricator, 100,000 once, is counted in\./); assert.equal((page.text.match(/Making saves/g) ?? []).length, 1);
});
test('the shops that rent a ship out are counted without the old reports', { skip }, async () => {
  const page = await open(['ships', { id: ID.cutlass }], { game: 'playing' }); const { rent } = page.data.ship; const fresh = rent.filter((o) => !o.old).length; assert.ok(fresh > 1 && fresh < rent.length);
  const words = `${fresh} shops rent it out, ${rent.length - fresh} old reports`; assert.ok(page.presses.includes(words), page.presses.join(' | ')); await page.press(words); assert.match(page.small, new RegExp(`${fresh} shops rent out the Cutlass Black`));
});
test('the damage of a ship says over a minute on every page, like the parts', { skip }, async () => {
  for (const [address, words] of [['myship', /Guns 3,124 damage a second over a minute Turret 1,503 damage a second over a minute/], [['ships', { id: ID.cutlass }], /Guns, 3,124 damage a second over a minute/], [`ships?compare=${ID.cutlass},${ID.vulture}`, /Guns over a minute damage a second 3,124/]]) assert.match((await open(address, { game: 'playing' })).text, words);
});
test('the price in a tile says its unit and what it is for', { skip }, async () => {
  for (const who of ['new', 'sample']) { const page = await open('ships', { who, game: 'playing' }); const all = page.root.querySelectorAll('.tiles .tile'); assert.equal(all.length, WORKS.length); for (const t of all) { assert.match(t.textContent, /[\d,]+ aUEC (a day|to\sbuy)|does it$/); assert.equal(t.querySelector('i.dot'), null); } }
});
test('a hold that is large enough is not called a ship that carries the vehicle, nor one that does not', { skip }, async () => {
  const cat = named(await names((await open('ships', {})).api), 'Caterpillar').id; const says = /Your Caterpillar has the room, if the ROC can drive into it\./;
  for (const address of ['ships?work=mining', ['ships', { id: ID.roc }]]) { const page = await open(address, { settings: { shipId: cat } }); if (address[0] === 'ships' || page.big.includes('ROC')) assert.match(page.text, says, page.text); }
});
