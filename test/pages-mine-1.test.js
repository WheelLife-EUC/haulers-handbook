'use strict';
// Mining: Start, Scanner, Ores, One ore, Places. The names are those of the plan (work.md, sections 4 to 8).
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip, words } = require('./page.cjs');
const playing = { game: 'playing' };
/** Every price a page says has to say how old it is: what it says for "not known" must never be a zero. */
const sane = (page) => { assert.doesNotMatch(page.text, /\b(undefined|null|NaN|Infinity)\b/); assert.ok(page.count + 33 < 200, `${page.count + 33} words in view: ${page.big}`); };

// --- Scanner ---
const scan = (n, more) => open(n == null ? 'mine?tab=scanner' : `mine?tab=scanner&n=${n}`, { ...playing, ...more });
test('scanner: 7,170 is 2 rocks of Gold', { skip }, async () => {
  const page = await scan(7170); const gold = await page.api.ore('gold', { system: 'Stanton' });
  assert.match(page.big, /^2 rocks of Gold/); assert.match(page.big, new RegExp(`${gold.best.price.toLocaleString('en-US')} aUEC for 1 SCU`)); assert.match(page.region('left'), /refined 18 hours old/);
  const ores = await page.api.ores({ method: 'Ship' }); assert.match(page.region('left'), new RegExp(`${ores.findIndex((o) => o.key === 'gold') + 1}th of ${ores.length} ores by price`));
  assert.equal(page.main, 'Refine or sell Gold'); assert.match(page.region('left'), new RegExp(`Instability ${gold.instability}: jumpy, ease off early Resistance ${gold.resistance * 100}%: hard to heat`)); sane(page);
  for (const [n, says] of [[7770, '2 rocks of Agricium'], [6340, '2 rocks of Quantainium'], [3585, '1 rock of Gold']]) assert.match((await scan(n)).big, new RegExp(`^${says}`));
  assert.match((await scan(7170, { form: 'narrow' })).region('left'), /31,000 aUEC for 1 SCU refined.*Instability 550: jumpy, ease off early Resistance 50%: hard to heat Refine or sell Gold/); // in the small window the button stands under it at once
});
test('scanner: the presses lead on, and typing puts the next rock there', { skip }, async () => {
  const page = await scan(7170); await page.press('Refine or sell Gold'); assert.deepEqual(page.went, { screen: 'mine', tab: 'refine', key: 'gold' }); await page.back();
  await page.press('Where to find more'); assert.deepEqual(page.went, { screen: 'mine', tab: 'ore', id: 'gold' }); await page.back();
  await page.press('Taranite'); assert.match(page.big, /^1 rock of Taranite/); assert.equal(Number(page.went.n), 3555);
  await page.type('Your scanner shows', '6,340', { enter: false }); assert.match(page.big, /^2 rocks of Quantainium/); // without Enter
  await page.type('Your scanner shows', ''); assert.match(page.big, /^Type the number, and you see what the rock is/); assert.equal(page.went.n, undefined);
  assert.deepEqual(page.presses.filter((p) => /^\d,\d{3}$/.test(p)).slice(0, 3), ['6,340', '3,555', '7,170']); await page.press('3,555'); assert.match(page.big, /^1 rock of Taranite/); // the last ones wait under the empty field
});
test('scanner: a comma or a space does no harm', { skip }, async () => {
  const page = await scan(null); for (const text of ['7 170', '7,170', '7170', ' 7170 ']) { await page.type('Your scanner shows', text); assert.match(page.big, /^2 rocks of Gold/, text); }
  for (const n of ['7,170', '7%20170']) assert.match((await scan(n)).big, /^2 rocks of Gold/);
  const wrong = await scan('abc'); assert.match(wrong.big, /^Type the number/);
});
test('scanner: a miss names three numbers that do fit', { skip }, async () => {
  for (const n of [9999, 5000, 7700]) {
    const page = await scan(n); const shown = n.toLocaleString('en-US');
    if (!(await page.api.signature(n)).length) { assert.equal(page.big, `No rock shows ${shown}`); assert.equal(page.rows().length, 3); } for (const { number } of await page.api.nearNumbers(n)) assert.ok((await page.api.signature(number)).some((h) => h.usual), `${number}`);
  }
  const page = await scan(9999); assert.deepEqual(page.rows(), ['10,000 5 loose hull pieces', '10,110 3 rocks of Ouratite', '10,155 3 rocks of Riccite']); await page.press('10,110'); assert.match(page.big, /^3 rocks of Ouratite/); sane(page);
});
test('scanner: several answers, the rare ones folded', { skip }, async () => {
  const page = await scan(6000); assert.equal(page.big, '6,000 can be one of three'); assert.deepEqual(page.rows(), ['2 gems for your hands Aphorite, Dolivine, Hadanite or Janalite, 3,000 each', '3 loose hull pieces 2,000 each', '3 plants 2,000 each']);
  await page.press('Two more, but rare'); assert.equal(page.rows().length, 5); assert.equal(page.main, null); await page.press('2 gems for your hands'); assert.deepEqual(page.went, { screen: 'mine', tab: 'ores', how: 'hand' });
  const wreck = await scan(2400); assert.match(wreck.big, /^1 wreck of a C2/); assert.match(wreck.region('left'), /Nobody publishes what is still in it\./); assert.equal(wreck.main, 'How to strip a wreck'); await wreck.press('How to strip a wreck'); assert.equal(wreck.went.way, 'rented-salvage-ship');
});
test('scanner: a number of another star system says so', { skip }, async () => {
  const page = await scan(3200); assert.match(page.big, /^1 rock of Savrilium/); assert.match(page.region('left'), /ores by price, only in Nyx/); assert.match(page.region('left'), /That is not found in Stanton\.\s*Look at your scanner once more\./);
  const fresh = await scan(3200, { who: 'new', game: 'off' }); assert.doesNotMatch(fresh.region('left'), /That is not found/); assert.match(fresh.region('left'), /only in Nyx/);
  const small = (await scan(3200, { form: 'narrow' })).region('left'); assert.match(small, /ores by price, only in Nyx Instability .*That is not found in Stanton\. Look at your scanner once more\. Refine or sell Savrilium/); assert.equal(small.match(/not found in Stanton/g).length, 1); // one line there, so that the button is in view
});
test('scanner: the groups are complete, the lower the more', { skip }, async () => {
  const page = await scan(null); const ores = (await page.api.ores({ method: 'Ship' })).filter((o) => o.signature); const { tiers, sheet } = page.data;
  assert.equal(ores.length, 26); assert.equal(tiers.length, 5); const names = tiers.flatMap((t) => t.names); assert.equal(new Set(names).size, 26);
  assert.deepEqual(names.map((n) => sheet.find((x) => x.name === n).number), ores.map((o) => o.signature).sort((a, b) => a - b));
  assert.equal(page.data.falls, true); assert.ok(page.part('The lower the group, the more it is worth')); for (const [i, t] of tiers.entries()) if (i) assert.ok(tiers[i - 1].least > t.middle);
  const dear = await scan(null, { answers: { ores: async () => (await page.api.ores({ method: 'Ship' })).map((o) => (o.key === 'iron' ? { ...o, refinedPrice: 999999 } : o)) } }); assert.equal(dear.part('The lower the group'), null); assert.ok(dear.part('What one rock shows'));
});
test('scanner: all numbers for 1 to 6 rocks, and those of Nyx I', { skip }, async () => {
  const page = await scan(7170); await page.press('All numbers for 1 to 6 rocks'); const all = page.table; assert.equal(all.length, 26); assert.equal(all[0][0], 'Quantainium'); assert.deepEqual(all.find((r) => r[0] === 'Gold').filter(Boolean), ['Gold', '3,585', '7,170', '10,755', '14,340']); // a row ends where the usual group ends
  await page.press('7,770'); assert.match(page.big, /^2 rocks of Agricium/); assert.equal(page.table.length, 26); await page.press('Show only the groups'); assert.equal(page.table, null);
  await page.press('Other numbers on Nyx I'); assert.match(page.small, /Gold 1,782/); await page.press('Gold'); assert.match(page.big, /^1 rock of Gold/);
});
test('scanner: a new player, no connection, prices that are missing', { skip }, async () => {
  const fresh = await scan(null, { who: 'new', game: 'off' }); assert.match(fresh.region('left'), /Hold Tab in the game and let go: a pulse shows numbers around you\./); assert.equal(fresh.main, null); sane(fresh); assert.deepEqual(fresh.asks, []);
  const off = await scan(7170, { game: 'off' }); const on = await scan(7170); assert.equal(off.text, on.text);
  const down = await scan(7170, { lists: 'down' }); assert.match(down.big, /31,000/); assert.equal((await scan(7170, { lists: 'coming' })).waits, true);
  const bare = (o) => ({ ...o, refinedPrice: null, best: null, sells: [] }); const none = await scan(7170, { answers: { ores: async () => (await on.api.ores({ method: 'Ship' })).map(bare), ore: async (...a) => bare(await on.api.ore(...a)) } }); assert.equal(none.big, '2 rocks of Gold'); assert.match(none.region('left'), /No sell reports/); assert.doesNotMatch(none.text, /ores by price/); sane(none);
});

// --- One ore ---
const comma = (n) => Number(n).toLocaleString('en-US');
/** Where the player says to be, without the game. */
const AT = { pyro: { place: 'Checkmate, Monox', name: 'Checkmate', system: 'Pyro', by: 'you', seen: 1798099373644 } };
const ore = (id, more) => open(`mine?tab=ore&id=${id}`, { ...playing, ...more });
test('one ore: the answer is where I am', { skip }, async () => {
  const page = await ore('gold'); assert.match(page.big, /1 find in 6 at ARC L5, CRU L4 and MIC L3$/); assert.equal(page.main, 'Show the way to CRU L4'); sane(page);
  await page.press('Show the way to CRU L4'); assert.deepEqual(page.went, { screen: 'way', place: 'CRU L4', system: 'Stanton' }); await page.back();
  const pyro = await ore('gold', { game: 'off', settings: { at: AT.pyro } }); assert.match(pyro.big, /finds? in \d+ at PYR3 L1 to L5$/); assert.equal(pyro.data.at.system, 'Pyro'); assert.match(pyro.region('left'), /Asteroids, \d+ min away/); assert.match(pyro.main, /^Show the way to PYR3 L\d$/);
  const fresh = await ore('gold', { who: 'new', game: 'off' }); assert.match(fresh.main, /on the map$/); assert.match(fresh.region('left'), /Where are you\?/); assert.doesNotMatch(fresh.region('left'), /min away/);
});
test('one ore: raw and refined are the same amount', { skip }, async () => {
  for (const id of ['gold', 'quantainium', 'quartz']) {
    const page = await ore(id); const o = await page.api.ore(id, { system: 'Stanton' }); const made = (await page.api.refine(id, 1)).methods[0]; assert.ok(page.part('1 SCU of it brings'));
    const bars = page.part('1 SCU of it brings'); const refined = Number(/~([\d,]+)/.exec(bars)[1].replace(/,/g, '')); assert.ok(Math.abs(refined - made.refined) <= (made.refined < 100000 ? 50 : 500), `${id}: ${refined} for ${made.refined}`); assert.match(bars, new RegExp(`\\b${comma(o.rawPrice)}\\b`));
    assert.ok(refined < o.best.price, `${id}: the bar says what 1 SCU of raw ore brings after refining, not what 1 SCU of the refined costs`);
  }
  const odd = await ore('lindinium'); assert.ok(odd.data.o.rawPrice == null); const { refined } = (await odd.api.refine('lindinium', 1)).methods[0]; const part = odd.part('1 SCU of it brings'); assert.ok(part.includes(`~${comma(Math.round(refined / 100) * 100)}`), part); assert.match(part, /Raw price not known\./); assert.doesNotMatch(odd.region('left'), /51,000/); assert.match(odd.region('third'), /^Who buys it refined in Stanton All pay 51,000\./); assert.match(odd.part('More about Lindinium'), /Refineries MIC-L5, 7% more/); sane(odd); // nobody has said what it brings raw
  const page = await ore('gold'); assert.match(page.part('1 SCU of it brings'), /Refining gives back 48%\./); await page.press('Refine or sell?'); assert.deepEqual(page.went, { screen: 'mine', tab: 'refine', key: 'gold' });
});
test('one ore: the marks of the gauges sit at 500, 800, 50% and 90%', { skip }, async () => {
  const { temper } = await import('../src/ui/pages/shared-mine-1.mjs'); const says = (instability, resistance) => temper({ instability, resistance }).map((g) => g.words.replace(/^[^:]+: /, '')); // without the number itself
  assert.deepEqual(temper({ instability: 550, resistance: 0.5 }).map((g) => g.marks.map((m) => m.at)), [[500, 800], [0.5, 0.9]]);
  const [calm, jumpy, wild] = [says(499, 0.49), says(500, 0.5), says(800, 0.9)]; assert.equal(new Set([calm[0], jumpy[0], wild[0]]).size, 3); assert.equal(new Set([calm[1], jumpy[1], wild[1]]).size, 3);
  assert.deepEqual([says(799, 0.89), says(1000, 1)], [jumpy, wild]);
});
test('one ore: a gem has no refinery', { skip }, async () => {
  const page = await ore('hadanite'); assert.equal(page.part('1 SCU of it brings'), null); assert.doesNotMatch(page.text, /refine/i); assert.match(page.region('left'), /~600 aUEC a gem\s*600,000 for 1 SCU at SAL-2/); assert.match(page.main, /^Show the way to Paradise Cove$/); sane(page);
});
test('one ore: Quantainium warns first', { skip }, async () => {
  for (const more of [{}, { game: 'rough' }, { guided: true }]) sane(await ore('quantainium', more)); const page = await ore('quantainium'); assert.match(page.region('left'), /Explodes in your hold after a while\.\s*Sell or refine it right away\./); assert.ok(page.text.indexOf('Explodes in your hold') < page.text.indexOf(page.main)); sane({ text: page.text, count: 0 });
  assert.doesNotMatch((await ore('gold')).text, /Explodes/); assert.match((await ore('quantainium')).region('left'), /in \d/); const list = await open('mine?tab=ores&how=ship&system=Stanton', { ...playing, form: 'wide' }); await list.press('Show all 22'); // a page opened after another takes its place assert.ok(list.table.some((r) => /^Quantainium/.test(r[0])));
});
test('one ore: nothing of today\'s detail is lost', { skip }, async () => {
  const page = await ore('gold'); const o = await page.api.ore('gold', { system: 'Stanton' }); assert.match(page.region('left'), /with a mining ship, rare/);
  for (const price of [...new Set(o.sells.filter((s) => s.system === 'Stanton').map((s) => s.price))].slice(0, 3)) assert.ok(page.region('third').includes(comma(price)), comma(price)); // the others behind "See all buyers"
  await page.press('About these numbers'); assert.match(page.small, /"1 find in 6".*Raw it sells for the same everywhere/); await page.press('About instability and resistance'); assert.match(page.small, /How much the bar jumps.*How slowly a rock heats up.*breaks safely/);
  const scanner = page.part('On your scanner'); for (const x of [comma(o.signature), 'groups of', `Instability ${o.instability}`, `Resistance ${o.resistance * 100}%`]) assert.ok(scanner.includes(x), x); assert.match(page.part('For crafting'), /64 blueprints.*Quality 245 to 1,000/);
  await page.press('All 7 places'); for (const f of o.found) assert.ok(page.rows('places').some((r) => r.includes(f.area.replace(/, caves$/, ''))), f.area); // every place with its chance
  const { station } = await page.api.refine('gold', 1); assert.ok(page.part('More about Gold').includes(`${station.short}, ${station.bonus}% more`)); await page.press('Refineries'); assert.equal(page.rows('refineries').length, 8); assert.match(page.text, /As players reported it/); await page.press(`Show ${o.refineries.length - 8} more`); assert.equal(page.rows('refineries').length, o.refineries.length); await page.press('Also in the rock'); assert.match(page.text, /Borase/); assert.match(page.text, /Bexalite/);
  for (const [button, went] of [['See all buyers', { screen: 'sell', tab: 'worth', id: 'commodity|gold', places: 'sell' }], ['Gear that helps', { screen: 'mine', tab: 'gear', problem: 'jumpy' }], ['See the blueprints', { screen: 'blueprints', material: 'gold' }]]) { await page.press(button); assert.deepEqual(page.went, went); await page.back(); }
  const goals = await ore('gold', { before: () => {} }); await goals.press('Add to goals'); await goals.type('I want', '25'); await goals.press('Add'); assert.equal(goals.said, 'Added to your goals.'); assert.deepEqual(goals.calls('addGoal')[0][0].steps.map((x) => [x.need, x.unit]), [[25, 'SCU']]);
  const gems = await ore('glacosite'); const f = (await gems.api.ore('glacosite', { system: 'Stanton' })).found.find((x) => x.cMax); assert.match(gems.part('On your scanner'), new RegExp(`${comma(f.signature)}\\s*alone\\s*${comma(f.signature * f.cMin)} to ${comma(f.signature * f.cMax)}\\s*${f.cMin} to ${f.cMax} together`)); // a group too large to draw says its numbers
});
test('one ore: what nobody knows is said, and a name that is gone has a way on', { skip }, async () => {
  const hidden = await ore('sadaryx'); assert.match(hidden.big, /It lies on Nyx I, how often is not known/); assert.match(hidden.region('left'), /500,000 aUEC for 1 SCU at Area 18, here/); sane(hidden);
  const real = await hidden.api.ore('gold', { system: 'Stanton' }); const bare = await ore('gold', { answers: { ore: async () => ({ ...real, best: null, sells: [], refinedPrice: null, rawPrice: null, rawBest: null }) } }); assert.match(bare.region('left'), /No sell reports/); assert.doesNotMatch(bare.text, /\b0 aUEC/);
  const gone = await ore('unobtainium'); assert.equal(gone.big, 'Nothing is listed about this ore any more'); await gone.press('Show all ores'); assert.deepEqual(gone.went, { screen: 'mine', tab: 'ores' });
});

// --- Ores ---
const ores = (more = '', options) => open(`mine?tab=ores${more}`, { ...playing, ...options });
const SHIPS = { prospector: 'f68ee841-88d1-46f3-a1e2-5dc71d9d5d97', golem: 'b616b3ad-123c-40f2-80bd-b8f4109633aa', roc: '62e33393-5d68-4191-aba5-3b81ce4f3bf9' };
test('ores: the list opens with what I can do', { skip }, async () => { // first of these tests: what one picks on a chip is remembered as long as the window is there
  assert.match((await ores()).big, /^Feynmaline .*2 finds in 5 on Daymar$/); // a Cutlass Black carries a ROC
  for (const [ship, how] of [['prospector', 'ship'], ['golem', 'ship'], ['roc', 'roc']]) assert.equal((await ores('', { game: 'off', settings: { shipId: SHIPS[ship] } })).data.how, how, ship);
  const fresh = await ores('', { who: 'new', game: 'off' }); assert.match(fresh.big, /^Aphorite ~110 aUEC a gem 3 finds in 5/); assert.equal(fresh.main, 'Open Aphorite'); assert.doesNotMatch(fresh.region('left'), /min away/); await fresh.press('Which tool do I need?'); assert.deepEqual(fresh.went, { screen: 'mine', way: 'hand-mined-gems' }); sane(fresh);
});
test('ores: price alone does not win', { skip }, async () => {
  const page = await ores('&how=ship&system=Stanton'); assert.match(page.big, /^Gold .*31,000 aUEC for 1 SCU, refined 1 find in 6 at CRU L4$/); assert.equal(page.main, 'Show the way to CRU L4'); sane(page);
  const names = page.data.rows.map((r) => r.key); assert.ok(names.indexOf('quantainium') >= 5, names.join()); assert.match(page.part('Next best'), /Quantainium 1 in 50,.*explodes in your hold/); assert.ok(page.data.rows.every((r) => r.price.price <= 170000)); assert.equal(page.data.rows.find((r) => r.key === 'quantainium').price.price, 170000);
  const values = page.data.rows.map((r) => r.value).filter((v) => v != null); assert.ok(values.every((v, i) => !i || v <= values[i - 1] * 1.05 + 1), 'the order is price times chance');
});
test('ores: a hot moon is never the answer', { skip }, async () => {
  const page = await ores('&how=roc&system=Stanton'); assert.match(page.big, /on Daymar$/); assert.match(page.region('left'), /Also on Aberdeen, 2 min: 2 finds in 3, but hot, wear heat gear\./); assert.doesNotMatch(page.part('Next best'), /Feynmaline/); // the answer is no next best assert.match(page.part('A full ROC brings'), /~468,000 aUEC/); sane(page);
  for (const how of ['ship', 'roc', 'hand', 'plants']) assert.ok((await ores(`&how=${how}&system=Stanton`)).data.rows.every((r) => !r.go?.hot), how);
});
/** The rows of "Next best" with a bar: the number as it is read ("3 in 10" is 0.3), and how long its bar is. */
const held = (page) => page.root.querySelectorAll('[data-key="next"] li').map((li) => { const text = words(li.querySelector('.number')); const odds = /(\d+) in (\d+)/.exec(text); return { number: odds ? odds[1] / odds[2] : Number(text.replace(/[^\d.]/g, '')), bar: Number.parseFloat(li.querySelector('.bar')?.style.width) }; });
test('ores and places: a bar is the number beside it', { skip }, async () => {
  for (const how of ['ship', 'roc', 'hand', 'plants']) { const page = await ores(`&how=${how}&system=Stanton`); const top = page.data.rows[0]; const rows = page.root.querySelectorAll('[data-key="next"] li').map((li) => words(li)); assert.ok(!rows.some((r) => r.startsWith(`${top.name} `)), `${how}: ${top.name} again`); }
  const bars = held(await ores('&how=ship&system=Stanton')); assert.equal(bars.length, 7); for (const [a, b] of bars.flatMap((x) => bars.map((y) => [x, y]))) if (a.number > b.number) assert.ok(a.bar >= b.bar, `${a.number} and ${b.number}`);
  for (const how of ['ship', 'roc']) { const all = held(await places(`&how=${how}&system=Stanton`)); assert.ok(all.length > 2); for (const [a, b] of all.flatMap((x) => all.map((y) => [x, y]))) if (a.number > b.number) assert.ok(a.bar >= b.bar, `${how}: ${a.number} and ${b.number}`); }
});
test('ores and places: the first trip with a ROC is the one of Start', { skip }, async () => {
  const to = (await (await open('mine', playing)).api.coachWay('roc-mining')).short.find((s) => s.go?.params.place && /cold/.test(s.how.join(' '))).go.params.place;
  for (const at of [ores, places]) { const page = await at('&how=roc&system=Stanton'); const says = page.presses.find((p) => p.startsWith('First time?')); assert.equal(says, `First time? ${to}, cold, 2 min`); await page.press(says); assert.equal(page.went.way, 'roc-mining'); }
  for (const at of [() => ores('&how=ship&system=Stanton'), () => places('&how=roc&system=Pyro')]) assert.ok(!(await at()).presses.some((p) => p.startsWith('First time?')));
});
test('ores: a chance in words is honest', { skip }, async () => {
  const { often } = await import('../src/ui/pages/shared-mine-1.mjs'); for (const [share, words] of [[2, '1 in 50'], [6, '1 in 17'], [18, '1 in 6'], [28.5, '3 in 10'], [40, '2 in 5'], [64, '2 in 3'], [88, '9 in 10'], [94, '9 in 10'], [95, 'nearly all'], [100, 'all'], [0, null], [null, null]]) assert.equal(often(share), words, String(share));
  const page = await ores('&how=ship&system=Stanton'); await page.press('About these numbers'); assert.match(page.small, /"1 in 6": of the rocks for ships that turn up there, about 1 in 6 is Gold\. From the game's own tables\./);
});
test('ores: a chip counts its own list, and all of it opens', { skip }, async () => {
  const page = await ores('&how=ship&system=Stanton'); const lists = Object.fromEntries(await Promise.all(['ship', 'roc', 'hand', 'plants'].map(async (how) => [how, (await page.api.rockWorth(how, 'Stanton')).length]))); const counts = Object.values(lists);
  assert.match(page.region('left'), new RegExp(`With a ship ${counts[0]} With a ROC ${counts[1]} By hand ${counts[2]} Plants ${counts[3]}`)); await page.press(`Show all ${counts[0]}`); assert.equal(page.table.length, counts[0]); assert.equal(page.went.all, '1');
  await page.press('Every way'); assert.equal(page.table.length, counts.reduce((a, b) => a + b)); assert.equal(page.went.all, 'every'); await page.press('Back to the map'); assert.equal(page.table, null); assert.equal(page.went.all, undefined);
  await page.press('Plants'); assert.match(page.big, /^Prota ~41 aUEC a plant/); assert.equal(page.went.how, 'plants'); await page.press('Pyro'); assert.equal(page.went.system, 'Pyro'); assert.equal(page.went.how, 'plants');
  const later = await ores(); assert.equal(later.data.how, 'plants'); assert.equal(later.data.system, 'Pyro'); await later.press('With a ROC'); await later.press('Stanton'); // both choices are kept for the next visit
});
test('ores: every price has its age', { skip }, async () => {
  const page = await ores('&how=ship&system=Stanton'); assert.match(page.region('left'), /18 hours old/); assert.ok(page.data.rows.every((r) => !r.price || r.price.updatedAt > 1e12)); const beside = page.root.querySelectorAll('[data-key="next"] li'); assert.equal(beside.length, 7); for (const li of beside) assert.ok(li.querySelector('.age, .dot')?.textContent, li.textContent); // the age stands right behind the price, a dot as long as it is new
  await page.press('Show all 22'); assert.match(page.region('right'), /aUEC for 1 SCU, prices up to 3 days old, raw ones up to 7 months old\./);
  const none = await ores('&how=roc&system=Pyro'); assert.match(none.region('left'), /No sell reports in Pyro\s*HDMS-Edmond in Stanton pays 390,000 for 1 SCU\./); for (const li of none.root.querySelectorAll('[data-key="next"] li')) assert.ok(/ in Stanton/.test(li.textContent) && li.querySelector('.age, .dot'), li.textContent); sane(none); // the price of another system names it, and has its age as well
});
test('ores: a price is from the system it names', { skip }, async () => {
  const page = await ores('&how=ship&system=Stanton'); assert.match(page.part('Next best'), /Bexalite 1 in 6, HUR L3, 3 min 29,000/); assert.ok(page.data.rows.every((r) => !r.price || r.price.system === 'Stanton'));
  const all = await ores('&how=ship&system=all'); assert.match(all.part('Next best'), /Bexalite 1 in 6, Stanton, 3 min 34,000/); sane(all);
});
test('ores: the presses lead on, and the search field knows every ore', { skip }, async () => {
  const page = await ores('&how=ship&system=Stanton'); await page.press('Show the way to CRU L4'); assert.deepEqual(page.went, { screen: 'way', place: 'CRU L4', system: 'Stanton' }); await page.back(); await page.press('Open Gold'); assert.deepEqual(page.went, { screen: 'mine', tab: 'ore', id: 'gold' }); await page.back();
  await page.press('Quantainium'); assert.deepEqual(page.went, { screen: 'mine', tab: 'ore', id: 'quantainium' }); await page.back(); assert.match(page.find('hadan')[0].line, /^600,000 for 1 SCU, 1 in 17 at /); assert.equal(page.find('zzz'), null);
});
test('ores: nothing listed, prices missing, on its way', { skip }, async () => {
  const empty = await ores('&how=roc&system=Nyx', { answers: { rockWorth: async () => [] } }); assert.equal(empty.big, 'Nothing is listed for this choice yet'); await empty.press('Show all systems'); assert.equal(empty.went.system, 'all');
  assert.equal((await ores('', { lists: 'coming' })).waits, true); assert.match((await ores('&how=ship&system=Stanton', { lists: 'down' })).big, /^Gold/);
});

// --- Start, and one way on its own page ---
const DIGS = ['mining', 'salvage']; const way = (id, more) => open(`mine?tab=start&way=${id}`, { ...playing, ...more });
/** One thing alone at its own price, as on its own page. A sum of several is rounded up by the service. */
const takes = ({ things, total }) => (things.length === 1 && total - things[0].price < 100 ? things[0].price : total);
const digs = async (page) => (await page.api.coachWays()).rows.filter((w) => DIGS.includes(w.kind));
test('start: the answer can be started now', { skip }, async () => {
  const page = await open('mine', playing); const all = await digs(page); assert.equal(all.length, 7); assert.equal(page.data.way.id, all.find((w) => w.open).id); assert.ok(page.data.way.need.total <= 214500);
  assert.match(page.big, /^Mine gems with a ROC 132,000 to 468,000 aUEC for a full one, 45 min$/); assert.equal(page.main, 'Show the way'); assert.match(page.part('You need'), /2,468 aUEC to rent a ROC for a day Fits your Cutlass Black Mostly safe/); sane(page);
  const fresh = await open('mine', { who: 'new' }); assert.match(fresh.big, /^The cheapest start, in any ship Mine gems by hand ~45,250 to 103,000 aUEC for one order, 20 min$/); assert.equal(fresh.main, 'Show me what to buy'); assert.match(fresh.region('left'), /Which ship do you fly\?/); sane(fresh);
  const needs = (await digs(fresh)).map((w) => w.need).sort((a, b) => a.total - b.total); assert.equal(fresh.data.way.need.total, needs[0].total); assert.deepEqual(fresh.data.others.map((w) => w.total), needs.slice(1).map(takes));
  const poor = await open('mine', { game: 'rough' }); assert.match(poor.big, /^Earn 1,520 aUEC first That buys what it takes to mine gems by hand\. You have 950\.$/); assert.equal(poor.main, 'Show a job that pays it'); assert.match(poor.region('left'), /[\d,]+ short/); assert.match(poor.part('You need'), /1,520 aUEC to buy .* days? old/); sane(poor); await poor.press('Show a job that pays it'); assert.deepEqual(poor.went, { screen: 'jobs' });
});
test('start: a pay that nobody knows is not drawn', { skip }, async () => {
  const page = await open('mine', { who: 'new' }); const row = (id) => page.root.querySelector(`[data-key="others ${id}"]`); assert.match(row('ship-mining-rented').textContent, /pay not known/); assert.equal(row('ship-mining-rented').querySelector('.stretch'), null); assert.ok(row('rented-salvage-ship').querySelector('.stretch'));
  const one = await way('ship-mining-rented'); assert.match(one.big, /Mine ore with a rented ship Pay not known, 60 min$/); sane(one);
});
test('start: a price always has its age', { skip }, async () => {
  const page = await open('mine', playing); assert.match(page.region('head'), /Prices 1 day old$/); assert.match(page.part('Other ways'), /^Other ways prices 5 days old/); await page.press('3 more'); assert.equal(page.root.querySelectorAll('[data-key="others"] li').length, 6); assert.match(page.region('left'), /(?<!~)26,806 short/); assert.match(page.region('left'), /(?<!~)8,756 short/); assert.match(page.region('left'), /All 28 ways to earn$/);
  const real = await page.api.coachWay('roc-mining'); assert.match(page.part('You need'), /for a day Fits/); const other = await way('roc-mining', { answers: { coachWay: async () => ({ ...real, pays: { ...real.pays, date: '2026-12-19' } }) } }); assert.match(other.region('head'), /Prices [4-5] days old$/); assert.match(other.part('You need'), /for a day 1 day old/); // one line for both only where they are as old as each other
  const eldest = Math.min(...page.data.others.map((w) => w.oldest)); assert.ok(page.now() - eldest > 4.5 * 864e5 && page.now() - eldest < 5.5 * 864e5, `${(page.now() - eldest) / 864e5} days`);
  for (const [id, show, key] of [['hand-mined-gems', 'gear', 'gear of it'], ['roc-mining', 'ships', 'ships of it'], ['salvage-claims', 'gear', 'gear of it']]) { const one = await open(`mine?tab=start&way=${id}&show=${show}`, playing); const rows = one.root.querySelectorAll(`[data-key="${key}"] li`); assert.ok(rows.length); for (const li of rows) if (/\d,?\d{3}|\b\d{3}\b/.test(li.textContent) && !/yours/.test(li.textContent)) assert.ok(li.querySelector('.age, .dot'), li.textContent); }
});
test('start: what it takes to start is enough', { skip }, async () => {
  const page = await open('mine', playing); for (const w of await digs(page)) { const one = await way(w.id); const { need } = one.data.way; assert.ok(need.total >= need.things.reduce((sum, t) => sum + t.price, 0), w.id); if (need.total) assert.ok(one.part('You need').includes(`${comma(takes(need))} aUEC to `), w.id); }
  const hand = await way('hand-mined-gems'); assert.equal(hand.data.way.need.total, 2107); assert.match(hand.part('You need'), /1 Buy the tools Cubby Blast, here in Area 18/); assert.ok(hand.data.way.need.things.every((t) => /Area 18/.test(t.place)), 'not 1,520 from a shop in Orison');
});
test('start: every way has its short steps', { skip }, async () => {
  const { DOINGS, THINGS } = await import('../src/ui/parts/index.mjs'); const drawn = (name) => name === 'crate' || DOINGS.includes(name) || THINGS.includes(name);
  const page = await open('mine', playing); for (const w of await digs(page)) { const { short, steps } = (await way(w.id)).data.way; assert.ok(short.length === 5 || short.length === 6, `${w.id}: ${short.length}`); const how = short.flatMap((x) => x.how).join(' ');
    for (const x of short) { assert.ok(x.big.split(' ').length <= 4, x.big); assert.ok(drawn(x.draw), x.draw); } for (const text of steps.map((t) => t.replace(/where the helper shows|where this app shows/, 'where the tab Sell shows').replace(/in this app's mining areas|in the helper, under Mining and salvage/, 'on the tab Ores'))) assert.ok(how.includes(text) || text.split(/(?<=[.;:]) /).every((part) => how.toLowerCase().includes(part.toLowerCase().replace(/[.;:]$/, ''))), `${w.id}: ${text}`); }
});
test('start: the way says why it goes there, and its keys are caps', { skip }, async () => {
  const page = await way('roc-mining'); assert.doesNotMatch(page.text, /buy the gems/); await page.press('More about: Fly to Ita'); assert.match(page.part('You need'), /cold.*its outposts buy the gems/);
  const hand = await way('hand-mined-gems'); const caps = hand.root.querySelectorAll('.steps kbd').map((k) => k.textContent); for (const k of ['F1', '5', 'Left Alt', 'F']) assert.ok(caps.includes(k), `${k} in ${caps}`);
  const real = await page.api.coachWay('roc-mining'); const other = await way('roc-mining', { answers: { coachWay: async () => ({ ...real, short: real.short.map((x) => ({ ...x, small: x.small.replace(/^M,/, 'N,'), how: x.how.map((t) => t.replace('press M ', 'press N ')), keys: x.keys.map((k) => (k.keys === 'M' ? { ...k, keys: 'N' } : k)) })) }) } });
  const now = other.root.querySelectorAll('.steps kbd').map((k) => k.textContent); assert.ok(now.includes('N') && !now.includes('M'), `${now}`); await other.press('Heat, then collect'); assert.match(other.part('You need'), /press N for mining mode/);
});
test('start: nobody is told to rent a ship when their own can do it', { skip }, async () => {
  const off = await open('mine', playing); const vulture = (await off.api.ships({ q: 'Vulture' })); const id = (vulture.rows ?? vulture).find((x) => x.name === 'Vulture').id; const own = { game: 'off', settings: { shipId: id } };
  for (const name of ['rented-salvage-ship', 'salvage-claims']) { const page = await way(name, own); assert.equal(page.data.way.short[0].done, true); assert.match(page.root.querySelector('.steps li').textContent, /Your Vulture can do it.*Rent a Fortune/); assert.doesNotMatch(page.main, /^Show the way to Traveler Rentals/); sane(page); }
  assert.match((await open('mine', own)).big, /^(Scrape wrecks with a rented ship|Buy a wreck and empty it)/, 'and it stands before what has to be rented');
});
/** Everything a way shows: its steps unfolded, then each view of the list with all it holds. */
async function everything(page) {
  for (const x of page.data.way.short) await page.press(x.go ? `More about: ${x.big}` : x.big); let text = `${page.text} ${page.ear}`; const views = page.root.querySelectorAll('[data-key="views"] button').map((b) => b.querySelector('b, .name')?.textContent ?? b.textContent);
  for (const v of views.slice(1)) { await page.press(v); if (v === 'Before you go') await page.press('Say why, too'); if (v === 'About this way') await page.press('Where this is from'); const more = page.presses.find((x) => /^Show \d+ more$/.test(x)); if (more) await page.press(more); text += ` ${page.region('cards')}`; }
  return text;
}
const plainly = (text) => String(text).replace(/[\s\u00a0]+/g, ' ').replace(/ ([,.;:!?)])/g, '$1').trim();
test('start: nothing of a way is lost', { skip }, async () => {
  for (const w of await digs(await open('mine', playing))) {
    const page = await way(w.id); const d = page.data.way; const text = plainly(await everything(page)); const has = (x, what) => assert.ok(text.toLowerCase().includes(plainly(x).toLowerCase()), `${w.id}, ${what}: ${x}`);
    has(d.name, 'name'); has(d.what, 'what'); if (d.line) has(d.line, 'line'); has(d.riskName, 'risk'); has(d.riskWhy, 'why'); for (const x of d.short) { has(x.big, 'step'); for (const t of x.how) has(t, 'how'); }
    for (const m of d.mistakes) has(m, 'mistake'); for (const c of d.checks) { has(c.text, 'check'); has(c.why, 'check, why'); } for (const g of d.gear) has(g.name, 'gear'); for (const x of d.ships) has(x.name, 'ship'); for (const j of d.jobs) has(j.title, 'job'); if (d.next) has(d.next, 'next'); for (const o of d.opens) has(o.name, 'opens'); for (const l of d.live) has(l.text, 'live');
  }
});
test('start: followed, the step that counts stands in full, and the end leads on', { skip }, async () => {
  const page = await way('roc-mining', { before: () => {} }); await page.press('Show it over the game'); assert.deepEqual(page.calls('setSettings'), [[{ strip: true }]]); assert.equal(page.said, 'Run the game in borderless window mode, or Windows will not draw it there.'); await page.again();
  assert.match(page.big, /^Step 1 of 6 Mine gems with a ROC/); assert.equal(page.main, "Done, what's next?"); assert.match(page.part('You need'), /1 Now Rent a ROC Vantage Rentals, Pyro Gateway \(Stanton\), 2 min Rent a ROC\. Show the way 2 /); sane(page);
  await page.press('Shown over the game'); assert.equal(page.said, 'Your next step stands over the game while it runs.'); assert.equal((await page.api.settings()).strip, true); assert.equal((await page.api.followed()).id, 'roc-mining'); // a second press takes nothing away
  await page.press("Done, what's next?"); assert.equal(page.said, 'Step 1 is done.'); await page.again(); assert.match(page.big, /^Step 2 of 6/); await page.note.undo(); await page.again(); assert.match(page.big, /^Step 1 of 6/);
  await Promise.all([page.press("Done, what's next?"), page.press("Done, what's next?")]); await page.again(); assert.match(page.big, /^Step 2 of 6/, 'two quick presses are one step'); await page.note.undo(); await page.again(); assert.match(page.big, /^Step 1 of 6/);
  await page.press('Stop this way'); await page.again(); assert.match(page.big, /^You can start now/); assert.equal(await page.api.followed(), null); await page.press('Show it over the game'); await page.again();
  for (let i = 0; i < 6; i++) { sane(page); await page.press("Done, what's next?"); await page.again(); } assert.match(page.big, /^Mine gems with a ROC That was all of it/); assert.equal(page.main, 'Do it once more'); assert.match(page.region('right'), /Now you can Mine ore with a rented ship/); sane(page);
  await page.press('Undo'); await page.again(); assert.match(page.big, /^Step 6 of 6/); await page.press('Stop this way');
});
test('start: the presses lead on, and Back brings everything back', { skip }, async () => {
  const page = await open('mine', { ...playing, before: () => {} }); await page.press('Show the way'); assert.equal(page.went.screen, 'way'); assert.equal(page.went.place, 'Pyro Gateway (Stanton)'); assert.equal(page.went.buy.rent, true); await page.back();
  await page.press('Mine gems by hand'); assert.deepEqual(page.went, { screen: 'mine', tab: 'start', way: 'hand-mined-gems' }); await page.back(); await page.press('What can go wrong'); assert.deepEqual(page.went, { screen: 'mine', tab: 'start', way: 'roc-mining', show: 'wrong' }); await page.back(); await page.press('More'); assert.equal(page.went.way, 'roc-mining'); await page.back();
  const claims = await way('salvage-claims', { before: () => {} }); assert.equal(claims.main, 'Show the way to Traveler Rentals'); await claims.press('Add to goals'); assert.equal(claims.said, 'Added to your goals.'); assert.equal(claims.calls('addGoal')[0][0].steps.length, claims.data.way.steps.length); await claims.again(); assert.ok(claims.presses.includes('In your goals')); await claims.note.undo(); await claims.again(); assert.ok(claims.presses.includes('Add to goals'));
  const hand = await way('hand-mined-gems'); await hand.press('Show me what to buy'); assert.match(hand.region('cards'), /^What to bring/); assert.match(hand.main, /^Show the way to /); await hand.press(hand.main); assert.equal(hand.went.place, hand.data.way.need.things[0].place); // the list first, then the way to its counter
  const crew = await way('crew-mining'); assert.match(crew.big, /^Not open to you yet/); assert.match(crew.part('You need'), /[^~]8,756 more than you have/); assert.equal(crew.main, 'Show what earns it'); await crew.press('Show what earns it'); assert.deepEqual(crew.went, { screen: 'jobs', tab: 'ways' });
});
test('start: under 200 words in all seven, on their way, sites down, and a way that is gone', { skip }, async () => {
  for (const w of await digs(await open('mine', playing))) for (const more of [{}, { game: 'off' }, { guided: true }]) sane(await way(w.id, more));
  for (const more of [{}, { game: 'off' }, { guided: true }, { lists: 'down' }, { game: 'rough' }, { who: 'new', guided: true, game: 'off' }]) { const page = await open('mine', { ...playing, ...more }); sane(page); assert.equal(!!page.part('Other ways'), !more.guided); if (more.guided) assert.ok(page.presses.some((p) => /^\d other ways$/.test(p))); } // with Guide me on the others are one press away
  const soon = await open('mine', { lists: 'coming', game: 'playing' }); assert.match(soon.big, /Pay and prices are on their way\. How it goes stands here already\.$/); assert.ok(soon.root.querySelectorAll('.steps li').length >= 5); sane(soon);
  const gone = await way('nonsense'); assert.equal(gone.big, 'This way is no longer in the guide'); await gone.press('All ways to dig'); assert.deepEqual(gone.went, { screen: 'mine', tab: 'start' });
  const small = await way('roc-mining', { form: 'narrow' }); await small.press('What can go wrong'); assert.match(small.region('foot'), /the rock explodes/); assert.match((await open('mine', { ...playing, form: 'narrow' })).region('foot'), /^Other ways/);
});

// --- Places to mine ---
const places = (more = '', options) => open(`mine?tab=places${more}`, { ...playing, ...options }); const BELT = '8c462714-a82e-4d91-8d13-33b325a8efa5:HPP_Stanton2c_Belt';
const percents = (text) => [...text.matchAll(/([A-Z][^%\d]*?) (\d+)(?: to (\d+))?%( each)?/g)].map(([, names, low, high, each]) => ({ many: names.split(/, | and /).filter(Boolean).length, low: +low, high: +(high ?? low), each: !!each }));
test('places: the answer weighs both numbers', { skip }, async () => {
  const page = await places('&how=ship&system=Stanton'); assert.match(page.big, /^Aaron Halo A belt of asteroids 3 in 10 spots hold rocks for ships worth ~5,300 for 1 SCU$/); assert.equal(page.main, 'Show the way to Aaron Halo'); assert.match(page.region('left'), /under 1 min away/); sane(page);
  const all = await page.api.spots('ship', 'Stanton'); const cellin = all.find((r) => r.name === 'Cellin'); const best = all.find((r) => r.name === 'Aaron Halo'); assert.ok(cellin.worth > best.worth && cellin.chance < best.chance, 'a moon has the better rocks, but hardly any'); assert.equal(all[0].name, 'Aaron Halo'); assert.ok(all.every((r) => (r.value ?? 0) <= all[0].value * 1.06));
  const off = await places('&how=ship&system=Stanton', { game: 'off' }); sane(off); const fresh = await places('', { who: 'new', game: 'off' }); assert.match(fresh.region('left'), /Where are you\?/); assert.doesNotMatch(fresh.region('left'), /min away/); sane(fresh);
});
test('places: a hot moon is a row, never the answer', { skip }, async () => {
  const page = await places('&how=roc&system=Stanton'); assert.match(page.big, /^Daymar A moon of Crusader 1 in 8 spots holds gems for a ROC worth ~252,000 for 1 SCU$/); const all = await page.api.spots('roc', 'Stanton'); const hot = all.filter((r) => r.hot).map((r) => r.name); assert.deepEqual(hot.sort(), ['Aberdeen', 'Arial']); assert.ok(all.filter((r) => r.hot).some((r) => r.worth > 252000), 'even where it pays more'); sane(page);
  for (const name of hot) assert.match(page.part('Next best'), new RegExp(`${name} 2 min, hot, wear heat gear`)); assert.match(page.part('Next best'), /Ita 2 min, cold, good for a first try/);
  await page.press('Aberdeen'); assert.equal(page.went.id, all.find((r) => r.name === 'Aberdeen').id); assert.match(page.region('left'), /Aberdeen is boiling hot\. Wear heat gear\./);
  for (const how of ['ship', 'roc', 'hand', 'plants']) for (const system of ['Stanton', 'Pyro', 'Nyx']) { const one = await places(`&how=${how}&system=${system}`); assert.notEqual(one.data.best?.hot, true, `${how} ${system}`); sane(one); }
});
test('places: chances and shares are not mixed up', { skip }, async () => {
  const page = await places('&how=ship&system=Stanton'); const pieces = percents(page.part('What you find there').split('More about Aaron Halo')[1]); const sum = pieces.reduce((n, p) => n + p.many * (p.low + p.high) / 2, 0); assert.ok(sum > 97 && sum < 104, `${sum} in ${JSON.stringify(pieces)}`); assert.ok(pieces.length <= 4); // the pieces are shares of one spot
  assert.equal(page.data.best.chance, 30); assert.match(page.big, /3 in 10 spots hold/); await page.press('About these numbers'); assert.match(page.small, /up to 30 of 100/); // and the sentence is how many spots have one
  const odd = await places('&how=plants&system=Stanton&id=' + (await page.api.spots('plants', 'Stanton')).find((r) => /^Ludlow/.test(r.name)).id); assert.match(odd.part('What you find there'), /Each spot has its own mix, so these are the highest shares\..*up to/); sane(odd);
});
test('places: a column of prices names its oldest', { skip }, async () => {
  for (const [how, days] of [['ship', 3], ['roc', 1]]) { const page = await places(`&how=${how}&system=Stanton`); assert.match(page.region('left'), new RegExp(`prices up to ${days} days? old(?!\\.)`)); const shown = [page.data.best, ...page.data.next.slice(0, 5)].map((r) => r.oldest).filter(Boolean); assert.equal(Math.floor((page.now() - Math.min(...shown)) / 864e5), days); }
  const real = await (await places('&how=ship&system=Stanton')).api.spots('ship', 'Stanton'); const older = await places('&how=ship&system=Stanton', { answers: { spots: async () => real.map((r, i) => (i ? r : { ...r, oldest: r.oldest - 17 * 864e5 })) } }); assert.match(older.region('left'), /prices up to 20 days,? old/); // it goes with the reports
});
test('places: an unknown chance is said', { skip }, async () => {
  const page = await places(`&how=ship&id=${encodeURIComponent(BELT)}`); assert.match(page.big, /^Yela belt A belt of asteroids around Yela How many spots hold rocks for ships is not known/); assert.match(page.region('left'), /The wiki files these under Terminus/); sane(page);
  const all = await page.api.spots('ship', 'Stanton'); const at = all.findIndex((r) => r.id === BELT); assert.ok(at >= all.filter((r) => r.chance != null).length, 'behind those that are known'); const list = await places('&how=ship&system=Stanton&all=1'); const row = list.table.find((r) => /^Yela belt/.test(r[0])); assert.ok(row.includes('not known'), `${row}`);
  const nyx = await places('&how=ship&system=Nyx&all=1'); const one = nyx.table.find((r) => /^Nyx I/.test(r[0])); assert.ok(one.includes('worth not known'), `${one}`); assert.ok(!one.includes('No sell reports'), 'its ores have prices, only their shares are not published');
});
test('places: the way leads somewhere the ship can fly to', { skip }, async () => {
  const page = await places('&how=ship&system=Stanton'); await page.press('Show the way to Aaron Halo'); assert.equal(page.went.screen, 'way'); const { places: inside } = (await page.api.areas({})).find((r) => r.id === page.data.best.id); assert.ok(inside.includes(page.went.place), page.went.place); assert.ok(await page.api.flight({ place: 'Area 18', system: 'Stanton' }, { place: page.went.place, system: 'Stanton' }));
  const lost = await places('&how=ship&system=Nyx'); assert.match(lost.big, /^Keeger Belt/); assert.match(lost.region('left'), /way not known/); assert.doesNotMatch(lost.main, /^Show the way/); const off = await places('&how=ship&system=Stanton', { game: 'off' }); assert.match(off.main, /on the map$/); sane(lost); // nobody knows a way there, or where one starts
});
test('places: every place of today is still there', { skip }, async () => {
  const page = await places('&how=any&system=all'); const all = await page.api.areas({}); assert.equal(page.table.length, all.length); const { spotName } = await import('../src/ui/pages/shared-mine-1.mjs'); for (const r of all) assert.ok(page.table.some((row) => row[0].startsWith(spotName(r.name).replace(/\u00a0/g, ' '))), r.name);
  const kinds = new Map(all.map((r) => [r.groups.map((g) => g.kind).join(), r])); assert.ok(kinds.size > 6); // one place of each mixture of finds
  for (const r of kinds.values()) { const one = await places(`&id=${encodeURIComponent(r.id)}`); assert.equal(one.data.gone, false, r.name); assert.doesNotMatch(one.text, /\b(undefined|null|NaN)\b/); const text = `${one.text} ${JSON.stringify(one.data.open.others)}`; for (const g of r.groups) for (const i of g.items.slice(0, 1)) if (g.kind !== 'loot') assert.ok(text.includes(i.name.replace(/^Debris \((.+)\)$/, '$1').replace(/ \((Ore|Raw|R)\)$|^Raw /, '')) || /salvage|loose|panel/i.test(`${g.kind} ${i.name}`), `${r.name}, ${g.kind}: ${i.name}`); }
});
test('places: the presses lead on, and the choice is shared with Ores', { skip }, async () => {
  const page = await places('&how=ship&system=Stanton'); await page.press('Show all 22'); assert.equal(page.went.all, '1'); assert.equal(page.table.length, 22); await page.press('Back to the map'); assert.equal(page.went.all, undefined);
  await page.press('More about Aaron Halo'); assert.equal(page.went.id, page.data.best.id); assert.ok(page.table.some((r) => /^Quantainium/.test(r[0]))); await page.press('Quantainium'); assert.deepEqual(page.went, { screen: 'mine', tab: 'ore', id: 'quantainium' }); await page.back(); await page.press('All places'); assert.equal(page.went.id, undefined);
  await page.press('Beryl'); assert.deepEqual(page.went, { screen: 'mine', tab: 'ore', id: 'beryl' }); await page.back(); await page.press('With a ROC'); assert.equal(page.went.how, 'roc'); assert.match(page.part('Who buys them'), /HDMS-Edmond buys all three\. 2 min away/); await page.press('Show the way there'); assert.deepEqual(page.went, { screen: 'way', place: page.data.buyer.place, system: 'Stanton' }); assert.match(page.went.place, /^HDMS-Edmond/); await page.back();
  assert.equal((await places()).data.how, 'roc'); assert.equal((await ores()).data.how, 'roc'); const wrecks = await places('&how=ship&system=Stanton'); await wrecks.press('Other finds'); await wrecks.press('Wrecks'); assert.deepEqual(wrecks.went, { screen: 'mine', tab: 'wrecks' });
  assert.equal(wrecks.find('daym')[0].name, 'Daymar'); assert.equal(wrecks.find('zzz'), null); const wide = await places('&how=roc&system=Stanton', { form: 'wide' }); assert.match(wide.region('cards'), /^What you find there.*Who buys them/); assert.doesNotMatch(wide.region('third'), /Who buys them/); // beside the first card, so that both are in view
});
test('places: nothing listed, a place that is gone, prices missing, on its way', { skip }, async () => {
  const gone = await places('&id=nonsense'); assert.equal(gone.big, 'This place is not listed any more'); await gone.press('Show the best places'); assert.equal(gone.went.id, undefined); assert.match(gone.big, /spots hold|not known/);
  const none = await places('&how=roc&system=Nyx', { answers: { spots: async () => [] } }); assert.equal(none.big, 'Nothing is listed for this choice yet'); await none.press('Show all systems'); assert.equal(none.went.system, 'all');
  const real = await gone.api.spots('ship', 'Stanton'); const bare = await places('&how=ship&system=Stanton', { answers: { spots: async () => real.map((r) => ({ ...r, worth: null, value: null, oldest: null, finds: r.finds.map((f) => ({ ...f, price: null })) })) } }); assert.match(bare.big, /No sell reports$/); assert.doesNotMatch(bare.text, /\b0 aUEC|Prices up to/); sane(bare);
  assert.equal((await places('', { lists: 'coming' })).waits, true); assert.match((await places('&how=ship&system=Stanton', { lists: 'down' })).big, /^Aaron Halo/);
  for (const how of ['remains', 'fossils', 'loot']) { const one = await places(`&how=${how}&system=Stanton`); assert.match(one.big, /spots hold (remains|fossils|boxes to open)$/); sane(one); }
});

// --- As on the first start: the places are there, the prices are still on their way ---
const unpriced = (loading) => ({ before: (api) => {
  const { sources, spots, rockWorth, ore, refine } = api; api.sources = async () => (await sources()).map((s) => (s.name === 'uexCommodityPrices' ? { ...s, savedAt: null, loading } : s));
  api.spots = async (...a) => { const rows = (await spots(...a)).map((r) => ({ ...r, worth: null, value: null, oldest: null, top: [], finds: r.finds.map((f) => ({ ...f, price: null })) })).sort((x, y) => y.chance - x.chance || (x.go?.flight?.jumps ?? 1) - (y.go?.flight?.jumps ?? 1) || (x.go?.flight?.seconds ?? 1e9) - (y.go?.flight?.seconds ?? 1e9)); { const i = rows.findIndex((r) => !r.hot); return i > 0 ? [rows[i], ...rows.filter((r, n) => n !== i)] : rows; } }; // so does the service itself: src/data/mining.js
  api.rockWorth = async (...a) => (await rockWorth(...a)).map((r) => ({ ...r, best: null, gem: null, value: null, full: null })).sort((x, y) => (y.share ?? -1) - (x.share ?? -1)); api.ore = async (...a) => { const o = await ore(...a); return o && { ...o, best: null, sells: [], refinedPrice: null }; };
  api.refine = async (...a) => { const r = await refine(...a); return r && { ...r, sell: null, methods: r.methods.map((m) => ({ ...m, refined: null, better: null })) }; };
} });
test('without prices: the order is how often, and nobody is blamed for no reports', { skip }, async () => {
  const odds = (page) => page.root.querySelectorAll('[data-key="next"] li').map((li) => /(\d+) in (\d+)/.exec(li.textContent)).map(([, a, b]) => a / b); const falls = (list) => list.every((x, i) => !i || x <= list[i - 1]);
  for (const how of ['ship', 'roc', 'hand']) for (const form of ['tall', 'narrow']) {
    const what = await ores(`&how=${how}&system=Stanton`, { ...unpriced(true), form }); assert.match(what.region('left'), /Prices are missing, so this list shows what turns up most often\.$/); assert.match(what.part('Next best'), /how often/); assert.ok(falls(odds(what)), `${how} ${odds(what)}`); assert.doesNotMatch(what.text, /No sell reports|Longer bars/); sane(what);
    const where = await places(`&how=${how}&system=Stanton`, { ...unpriced(true), form }); assert.match(where.region('left'), new RegExp(`Prices are missing, so the order is by how many spots hold ${how === 'ship' ? 'rocks' : 'gems'}\\.$`)); assert.match(where.part('Next best'), /spots with (rocks|gems)/); assert.doesNotMatch(where.text, /No sell reports|worth|for 1 SCU/); sane(where);
    const { best, next } = where.data; assert.equal(best.hot, false); assert.ok(next.every((r) => r.hot || r.chance < best.chance || (r.chance === best.chance && (r.go?.jumps || r.go?.minutes == null || r.go.minutes >= (best.go.minutes ?? 0)))), `${how}: ${best.name}`); assert.ok(falls(next.map((r) => r.chance ?? 0)), how);
  }
  const all = await ores('&how=ship&system=Stanton&all=1', unpriced(false)); assert.doesNotMatch(all.region('right'), /refined|price not known|No sell/); assert.equal(all.table.length, 22);
  assert.match((await ore('gold', unpriced(true))).region('left'), /1,932 aUEC for 1 SCU, raw .*Refined: price on its way/); assert.match((await ore('hadanite', unpriced(false))).region('left'), /What it brings Price not known/);
});

// --- What a second pair of eyes found ---
const seven = async () => digs(await open('mine', playing));
test('start: every link to what comes next opens its page', { skip }, async () => {
  let elsewhere = 0; for (const w of await seven()) { for (const o of (await way(w.id)).data.way.opens) {
    const page = await way(w.id); await page.press('Where it leads'); await page.press(o.name); const { screen, ...rest } = page.went; const one = await open(`${screen}?${new URLSearchParams(rest)}`, playing); assert.match(one.big, new RegExp(o.name.replace(/[()]/g, '.')), `${w.id}: ${o.name}`); if (screen !== 'mine') { elsewhere++; assert.deepEqual({ screen, ...rest }, { screen: 'jobs', tab: 'ways', way: o.id }); }
  } } assert.ok(elsewhere, 'some lead to another kind of work');
  const page = await way('salvage-claims', { before: () => {} }); if (page.main !== 'Show it over the game') await page.press('Show it over the game'); else await page.press(page.main); await page.again(); for (let i = 0; i < page.data.way.short.length; i++) { await page.press("Done, what's next?"); await page.again(); } // the same links on the card at its end
  for (const o of page.data.way.opens.slice(0, 2)) if (page.region('right').includes(o.name)) { await page.press(o.name); assert.equal(page.went.way, o.id); assert.equal(page.went.screen, ['mining', 'salvage'].includes(o.kind) ? 'mine' : 'jobs'); await page.back(); } await page.press('Undo'); await page.again(); await page.press('Stop this way');
});
test('start: a way without short steps is still drawn', { skip }, async () => {
  const page = await open('mine', playing); const real = await page.api.coachWay('roc-mining'); const bare = await way('roc-mining', { answers: { coachWay: async () => ({ ...real, short: null }) } }); assert.equal(bare.root.querySelectorAll('.steps li').length, real.steps.length);
});
test('start: without prices no money is for a wreck', { skip }, async () => {
  for (const lists of ['coming', 'lost']) for (const w of await seven()) { const page = await way(w.id, { lists }); const { need } = page.data.way; if (!need.things.length && need.total) { assert.doesNotMatch(page.part('You need'), /aUEC to (rent|buy|pay)/, `${w.id}, ${lists}`); assert.ok(page.part('You need').includes(`${comma(need.total)} aUEC to start`), page.part('You need')); } sane(page); }
  assert.match((await way('salvage-claims')).part('You need'), /pay 10,000 for a claim Your first one costs only 500\./); assert.match((await open('mine', { ...playing })).text, /39,300 to start, 10,000 of it for a claim/); for (const id of ['roc-mining', 'hand-mined-gems', 'rented-salvage-ship']) assert.doesNotMatch((await way(id)).part('You need'), /for a claim/);
});
test('start: two quick presses are one goal', { skip }, async () => {
  const page = await way('salvage-claims', { before: () => {} }); await Promise.all([page.press('Add to goals'), page.press('Add to goals')]); assert.equal(page.calls('addGoal').length, 1); await page.again(); await page.note.undo(); await page.again(); await page.press('Add to goals'); assert.equal(page.calls('addGoal').length, 2, 'and after Undo it can be added again'); await page.again(); await page.note.undo();
});
test('start: a tick shows at once, and a way that is stopped can be gone back to', { skip }, async () => {
  const page = await open('mine?tab=start&way=roc-mining&show=checks', { ...playing, before: () => {} }); const first = page.data.way.checks[0].text; const on = () => page.root.querySelectorAll('[data-key="checks"] [aria-checked="true"], [data-key="checks"] [aria-pressed="true"], [data-key="checks"] input').filter((e) => e.checked !== false).length; assert.equal(on(), 0); await page.press(first); assert.equal(on(), 1);
  await page.press('Show it over the game'); await page.again(); await page.press('Stop this way'); assert.match(page.said, /"Mine gems with a ROC" is stopped\./); await page.again(); assert.match(page.big, /^You can start now/);
});
test('start: gems by hand can be dug with the ship one has', { skip }, async () => {
  const page = await open('mine?tab=start&way=hand-mined-gems&show=ships', playing); assert.match(page.region('cards'), /Any ship will do, your Cutlass Black too\./); assert.match(page.rows('ships of it')[0], /^Cutlass Black/); assert.equal(page.root.querySelectorAll('[data-key="ships of it"] li')[0].querySelector('a, button') != null, true); sane(page);
  assert.doesNotMatch((await open('mine?tab=start&way=roc-mining&show=ships', playing)).region('cards'), /Any ship will do/);
});
test('the words of the game explain themselves', { skip }, async () => {
  const terms = (page) => page.root.querySelectorAll('button.term').map((b) => b.textContent); for (const [address, word] of [['mine?tab=scanner&n=7170', 'SCU'], ['mine?tab=ores&how=ship&system=Stanton', 'SCU'], ['mine?tab=ores&how=ship&system=Stanton', 'CRU L4'], ['mine?tab=ore&id=gold', 'SCU'], ['mine?tab=ore&id=gold', 'ARC L5'], ['mine?tab=places&how=ship&system=Stanton', 'SCU']]) { const page = await open(address, playing); const all = terms(page).map((t) => t.replace(/\u00a0/g, ' ')); assert.ok(all.includes(word), `${address}: ${word} in ${all}`); assert.equal(new Set(all).size, all.length, 'each once'); }
});
test('scanner: a number of one moon says so, and what shows where I am', { skip }, async () => {
  const page = await scan(1782); assert.match(page.big, /^1 rock of Gold/); assert.match(page.region('left'), /This number shows only on Nyx I\.\s*In Stanton one rock of Gold shows 3,585\./); assert.doesNotMatch(page.region('left'), /not found in Stanton/); sane(page);
  assert.doesNotMatch((await scan(2000)).region('left'), /each/, 'one alone is not "each"'); const dot = await scan('7.170'); assert.match(dot.big, /^2 rocks of Gold/);
});
test('ores: the answer and the page of an ore name the same place', { skip }, async () => {
  const page = await ores('&how=ship&system=Stanton'); for (const id of ['ouratite', 'titanium']) { const row = page.data.rows.find((r) => r.key === id); const one = await ore(id); assert.ok(row.spot.share >= (row.go?.share ?? 0) && row.spot.hot !== true, id); assert.equal(one.data.at.id ?? one.data.at.areaId, row.spot.id, `${id}: ${row.spot.name}`); }
});
test('ores: under 200 words for every choice', { skip }, async () => {
  for (const how of ['ship', 'roc', 'hand', 'plants']) for (const system of ['Stanton', 'Pyro', 'Nyx', 'all']) sane(await ores(`&how=${how}&system=${system}`));
});
test('ores: what nobody here buys names who does', { skip }, async () => {
  const pyro = await ores('&how=roc&system=Pyro'); assert.match(pyro.big, /^Feynmaline All finds on Terminus$/); assert.match(pyro.part('Next best'), /Beradom all, Bloom, 7 min, one jump 170,000 in Stanton/); assert.match((await ores('&how=ship&system=Nyx&all=1')).region('right'), /in (Stanton|Pyro)|raw/);
  const nyx = await ores('&how=plants&system=Nyx'); assert.match(nyx.big, /an uncommon plant/); assert.match(nyx.part('Next best'), /No sell reports in Nyx/); assert.match((await ores('&how=hand&system=Nyx')).part('Next best'), /[\d,]+ for 1 SCU in (Stanton|Pyro)/); // beside what one gem brings a price for 1 SCU says so
  assert.match((await ores('&how=roc&system=Stanton', { form: 'narrow' })).big, /^Feynmaline with a ROC/); const hand = await ores('', { who: 'new', game: 'off', ...{} }); assert.ok(hand.presses.filter((p) => p === 'Which tool do I need?').length <= 1);
});
test('places: a new player is led to a cave the map knows', { skip }, async () => {
  for (const more of ['&how=hand&system=Stanton', '&how=hand&system=all']) { const page = await places(more, { who: 'new', game: 'off' }); assert.match(page.big, /^Dunboro A cave/); assert.match(page.big, /and 2 more like it/); assert.equal(page.main, 'Show it on the map'); assert.doesNotMatch(page.region('right') ?? '', /Dunboro: not on this map/); assert.ok(page.data.map?.seats[page.data.seats[page.data.best.id]]); await page.press(page.main); assert.ok(page.went.marks.includes('Dunboro')); sane(page); }
  const { spotName } = await import('../src/ui/pages/shared-mine-1.mjs'); assert.equal(spotName('A, B, C, D and E, caves'), 'A, B and 3 more'); assert.equal(spotName('A, B, C and D, caves'), 'A, B, C and D');
});
test('places: a belt is not drawn at the planet next to it', { skip }, async () => {
  assert.match((await places('&how=roc&system=Pyro')).big, /for 1 SCU, sold in Stanton$/); // nobody in Pyro buys what lies there
  for (const page of [await places('&how=ship&system=Stanton'), await ore('beryl'), await ore('quantainium')]) assert.match(page.region('right'), /Aaron Halo: not on this map/);
});
test('places: the nearest one of several is the first', { skip }, async () => {
  const halo = (await (await places('&how=ship&system=Stanton')).api.areas({})).find((r) => r.name === 'Aaron Halo'); const page = await places(`&id=${encodeURIComponent(halo.id)}`); const near = page.data.best.far.place; assert.ok(page.rows().some((r) => r.includes(near)) || page.region('cards').includes(near), near);
  const { allOf } = await import('../src/ui/pages/shared-mine-1.mjs'); assert.deepEqual([2, 3, 4].map(allOf), ['both', 'all three', 'all 4']); const nyx = await places('&how=roc&system=Nyx'); assert.match(nyx.part('Who buys them'), /buys both\./); assert.doesNotMatch(nyx.text, /all 2/);
  const hand = await places('&how=hand&system=Stanton', { who: 'new', game: 'off', guided: true }); assert.match(hand.part('Next best'), /All of them are as good\./); assert.doesNotMatch(hand.part('Next best'), /Longer bars/);
});

// --- All five, without a mouse ---
/** What Tab reaches next behind the large line. */
const behind = (page) => { const all = page.root.querySelectorAll('*'); const h1 = page.root.querySelector('h1'); return all.slice(all.indexOf(h1) + 1).find((e) => !h1.contains(e) && e.matches('a[href], button, input') && e.checkVisibility() && e.tabIndex >= 0); };
test('the field has the cursor', { skip }, async () => {
  for (const n of [null, 7170]) { const page = await scan(n); const { cursor } = page.module.draw(page.view, page.data); const field = page.root.querySelectorAll('[data-key]').find((e) => e.dataset.key === cursor); assert.ok(field.matches('input') || field.querySelector('input'), cursor); }
  const page = await scan(7170); page.root.querySelector('input').focus(); await page.key('Escape'); assert.equal(page.went.n, undefined); assert.match(page.big, /^Type the number/); // Esc empties it for the next rock
});
test('the keyboard alone: from the large line to the main button, with the arrows through the lists', { skip }, async () => {
  for (const [address, from, to] of [['mine', 'Scrape wrecks', 'Mine gems by hand'], ['mine?tab=start&way=roc-mining', 'Steps', 'Right now'], ['mine?tab=ores&how=ship&system=Stanton', 'Borase', 'Bexalite'], ['mine?tab=ore&id=gold', '31,000', '30,000'], ['mine?tab=places&how=ship&system=Stanton', 'CRU L1', 'ARC L1']]) {
    const page = await open(address, playing); assert.equal(behind(page)?.textContent.replace(/\s+/g, ' ').trim(), page.main, address); page.reach(from); await page.key('ArrowDown'); assert.match(page.focus, new RegExp(to), address); await page.key('ArrowUp'); assert.match(page.focus, new RegExp(from), address); const before = JSON.stringify(page.went); await page.key('ArrowDown'); await page.key('Enter'); assert.notEqual(JSON.stringify([page.went, page.region('cards')]), before, address); }
});
test('start: what is missing for one thing is exact, as on Ways to earn', { skip }, async () => {
  const page = await way('crew-mining'); const { things: [ship] } = (await page.api.coachWay('crew-mining')).need; assert.ok(page.text.includes(`${(ship.price - 214500).toLocaleString('en-US')} more than you have`), page.text); assert.doesNotMatch(page.text, /~8,800/);
});
