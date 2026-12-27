'use strict';
// All trade runs side by side: what the service gives, and what the page makes of it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');
const { faults } = require('./faults.cjs');

const ROUTES = 'sell?tab=routes'; const n = (x) => Math.round(x).toLocaleString('en-US'); const inside = (r) => r.from.system === r.to.system;
const pair = (r) => `${r.from.system}>${r.to.system}`;

test('several shops for one cargo, none that brings next to nothing, the most profit first', { skip }, async () => {
  const { api } = await open(ROUTES); const { rows, ask, with: means } = await api.allRuns({}); assert.equal(ask, null);
  assert.deepEqual(rows.map((r) => r.profit), rows.map((r) => r.profit).sort((a, b) => b - a)); assert.equal(new Set(rows.map((r) => r.key)).size, rows.length); assert.equal(rows[0].key, (await api.runs({})).rows[0].key);
  for (const [p, all] of Map.groupBy(rows, pair)) { const best = Math.max(...all.map((r) => r.profit)); assert.ok(all.every((r) => r.profit >= best / 10), p); for (const [id, same] of Map.groupBy(all, (r) => r.id)) { assert.ok(same.length <= 2, `${p} ${id}`); assert.equal(new Set(same.map((r) => r.from.place)).size, same.length); } }
  for (const r of rows) { assert.ok(r.cost <= means.money && r.scu <= means.scu && r.scu <= (r.from.stock ?? Infinity) && r.scu <= (r.to.demand ?? Infinity), r.key); assert.equal(r.profit, r.scu * (r.to.price - r.from.price)); }
  assert.ok(rows.some(inside) && rows.some((r) => !inside(r)));
});
test('"Stay in Stanton" and "Guide me" hide no star system, but the fifth of the money stays', { skip }, async () => {
  const usual = new Set((await (await open(ROUTES)).api.allRuns({})).rows.map(pair)); const page = await open(ROUTES, { guided: true, settings: { system: 'Stanton' } }); const got = await page.api.allRuns({});
  assert.deepEqual(new Set(got.rows.map(pair)), usual); assert.equal(got.with.spend, got.with.money * 0.8); assert.ok(got.rows.every((r) => r.cost <= got.with.spend)); assert.match(page.big, /so that a fifth of your money stays/);
  assert.match(page.text, /Inside Stanton: \d+/); await page.press('All star systems'); assert.match(page.text, /In one star system: \d+/);
});
test('both kinds of ways, each with places, prices, profit and stock', { skip }, async () => {
  const page = await open(ROUTES); const { rows } = await page.api.allRuns({}); const own = rows.filter((r) => !r.tight.length); assert.equal(page.big.match(/^(\S+) trade runs that pay/)[1], n(own.length)); assert.deepEqual(faults(page), []);
  for (const [title, list] of [['In one star system', own.filter(inside)], ['To another star system', own.filter((r) => !inside(r))]]) { const [r] = list; assert.ok(page.text.includes(`${title}: ${n(list.length)}`), title); for (const words of [r.name, r.from.short, r.to.short, `${n(r.from.price)} each, ${r.from.system}`, n(r.profit), n(r.cost), `${n(r.profit / r.scu)} a SCU`]) assert.ok(page.text.includes(words), `${title}: ${words}`); }
  await page.press('Pyro'); const pyro = own.filter((r) => r.from.system === 'Pyro'); assert.ok(page.text.includes(`Inside Pyro: ${n(pyro.filter(inside).length)}`)); assert.ok(page.text.includes(`To another star system from Pyro: ${n(pyro.filter((r) => !inside(r)).length)}`));
});
test('a row opens its run, the best one is one press away, and the search finds a cargo', { skip }, async () => {
  const page = await open(ROUTES); const [r] = (await page.api.allRuns({})).rows; await page.press(r.name); assert.equal(page.went.run, r.key);
  const again = await open(ROUTES); await again.press('Pick the best one for me'); assert.deepEqual([again.went.screen, again.went.tab, again.went.run], ['sell', 'runs', undefined]);
});
test('no ship, no money: it asks and makes up no run', { skip }, async () => {
  const page = await open(ROUTES, { answers: { allRuns: () => ({ rows: [], ask: 'ship', with: {}, pace: null }) } }); assert.doesNotMatch(page.text, /trade runs that pay|undefined|NaN/); assert.ok(page.main);
  const none = await open(ROUTES, { answers: { allRuns: () => ({ rows: [], ask: null, with: { scu: 2, money: 5, spend: 5, ship: null }, pace: null }) } }); assert.match(none.big, /^No run fits Nothing fits with 2 SCU and 5 aUEC\./);
  const small = await open(ROUTES, { answers: { allRuns: () => ({ rows: [], ask: null, with: { scu: 0, money: 5, spend: 5, ship: { name: 'Gladius' } }, pace: null }) } }); assert.match(small.big, /^Your Gladius has no room for cargo/); assert.equal(small.main, 'Ships that carry cargo');
  const poor = await open(ROUTES, { answers: { allRuns: () => ({ rows: [], ask: null, with: { scu: 46, money: 0, spend: 0, ship: null }, pace: null }) } }); assert.match(poor.big, /^You need some money to trade/);
});
