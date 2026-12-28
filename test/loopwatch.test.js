'use strict';
// Loops that watch themselves: what is said when the one in hand brings less, or another one more, when nothing is said, and the press that changes over.
const test = require('node:test');
const assert = require('node:assert/strict');
const { market: plainMarket, price, NOW, TERMINALS } = require('./market.cjs');
const { open, skip } = require('./page.cjs');
const { faults } = require('./faults.cjs');

/** The small market with a third place where the station loads: loops only go where that time is known. */
const market = (o) => plainMarket({ ...o, more: { uexTerminals: TERMINALS.map((x) => (x.key === 'cru' ? { ...x, is_auto_load: 1 } : x)) } });
/** A gold and tin loop between two stations, and copper with zinc from the first one to a city. */
const goods = ({ gold = 2000, copper = 700, stock = 500, at = NOW } = {}) => [
  price('Gold', 'arc', { buy: 1000, stock }), price('Gold', 'hur', { sell: gold, room: 900 }), price('Tin', 'hur', { buy: 500, stock: 900 }), price('Tin', 'arc', { sell: 1000, room: 900 }),
  price('Copper', 'arc', { buy: 500, stock: 900 }), price('Copper', 'cru', { sell: copper, room: 900 }), price('Zinc', 'cru', { buy: 500, stock: 900 }), price('Zinc', 'arc', { sell: 700, room: 900 }),
].map((p) => ({ ...p, date_modified: Math.floor(at / 1000) }));
async function start(o) {
  const clock = { now: NOW }; let next = null; const m = market({ prices: goods(o), now: () => clock.now, net: { refresh: async (store) => { store.write('uexCommodityPrices', next); return [{ name: 'uexCommodityPrices', label: 'prices', ok: true, fetched: true }]; } } }); const { api } = m;
  const { rows } = api.loops({}); api.follow({ kind: 'run', loop: rows[0].key });
  const news = async (x) => { clock.now += 5 * 60000; next = goods({ ...o, ...x, at: clock.now }); await api.refresh({ force: true }); return api.loopNews(); };
  return { ...m, clock, rows, news, first: () => api.stepCard().how[0] };
}

test('as long as nothing changes nothing is said, and what an hour brought at the start is kept', async () => {
  const { api, rows, first } = await start(); assert.equal(rows.length, 2); assert.equal(api.followed().loop.was, Math.round(rows[0].perHour)); assert.equal(api.loopNews(), null); assert.doesNotMatch(first(), /[Ll]oop/); assert.equal(api.stepCard().swap, undefined); assert.equal(api.swapLoop(), null);
});
test('its price has fallen: the card says so, names the better loop, how old its prices are and the key', async () => {
  const { api, news, first, rows } = await start(); const got = await news({ gold: 1300, copper: 1500 }); assert.equal(got.why, 'less'); assert.equal(got.to.key.split('-').sort().join(), rows[1].key.split('-').sort().join()); assert.ok(got.to.perHour > got.now);
  assert.match(first(), /^This loop brings about [\d,]+ aUEC an hour now, it was [\d,]+ when you began\. Better: .+ and back, about [\d,]+ aUEC an hour, .+\.$/); assert.equal(api.stepCard().swap, true);
  const now = api.swapLoop(); assert.equal(now.loop.key, got.to.key); assert.equal(api.followed().loop.key, got.to.key); assert.equal(api.followed().loop.lap, 1); assert.equal(api.loopNews(), null, 'this one is the best');
});
test('a loop over a place they marked as dangerous is not offered', async () => {
  const { api, news, rows } = await start(); const only = rows[1].stops.find((x) => !rows[0].stops.some((y) => y.place === x.place)); const { id } = api.addDanger({ place: only.place, system: only.system, how: 'killed' });
  assert.equal(await news({ copper: 9000 }), null); assert.equal(api.swapLoop(), null); api.dropDanger(id); assert.ok((await news({ copper: 9100 })).to);
});
test('a little less, or a little more elsewhere, is no reason to change', async () => { const { news } = await start(); assert.equal(await news({ gold: 1900 }), null); assert.equal(await news({ gold: 2000, copper: 800 }), null); });
test('another one brings clearly more while their own is as good as ever', async () => { const { news, first } = await start(); const got = await news({ copper: 9000 }); assert.equal(got.why, null); assert.match(first(), /^Another loop brings more now\. Better: /); });
test('with goods aboard they sell those first', async () => {
  const { api, news } = await start(); while (!api.followed().steps.some((s) => s.kind === 'buy' && s.done)) api.stepDone({ n: api.followed().n }); assert.equal(await news({ copper: 9000 }), null); assert.equal(api.swapLoop(), null);
  const lap = api.followed().loop.n; for (let i = 0; i < 20 && api.followed().loop.n === lap; i++) api.stepDone({ n: api.followed().n }); assert.ok(api.loopNews()?.to, 'and hear of it once they are sold');
});
test('whoever flies on without it is not asked again for an hour', async () => {
  const { api, news, clock } = await start(); assert.ok((await news({ copper: 9000 })).to); const { n } = api.followed().loop; for (let i = 0; i < 20 && api.followed().loop.n === n; i++) api.stepDone({ n: api.followed().n });
  assert.equal(api.loopNews(), null); clock.now += 61 * 60000; assert.ok(api.loopNews()?.to);
});
test('nothing pays any more: it says so, with the other loop or without one', async () => {
  const { news, first } = await start(); const got = await news({ gold: 900 }); assert.ok(got); assert.ok(['gone', 'less'].includes(got.why)); const none = await news({ gold: 0, copper: 0 }); if (none) assert.match(first(), /No other loop fits now|no longer pays|Better/);
});
test('no loop in hand, no word', () => { const { api } = market({ prices: goods() }); assert.equal(api.loopNews(), null); assert.equal(api.swapLoop(), null); const [l] = api.loops({}).rows; api.follow({ kind: 'run', id: l.legs[0].key }); assert.equal(api.loopNews(), null); });

test('mining: another field is named when it brings more, and the page changes over with one press', { skip }, async () => {
  let ids; const before = async (api) => { const { rows } = api.digs({}); ids = [rows[0].id, rows[9].id]; api.follow({ kind: 'dig', id: rows[9].id }); };
  await open(['mine', { tab: 'loops' }], { before });
  for (const form of ['wide', 'tall', 'narrow']) { const page = await open(['mine', { tab: 'loops', dig: ids[1] }], { form, before }); assert.deepEqual(faults(page), [], form); assert.match(page.text, /Another loop brings more now\. Better: /); if (form === 'wide') { await page.press('Change over'); assert.equal(page.api.followed().kind, 'dig'); assert.notEqual(page.api.followed().id, ids[1]); } }
});
test('trade: the page of the loop and of its flight say it, and change over', { skip }, async () => {
  let key; let run; const before = async (api) => { const { rows } = api.loops({}); key = rows.at(-1).key; run = api.follow({ kind: 'run', loop: key }).id; };
  await open('sell?tab=loops', { before }); const page = await open(['sell', { tab: 'loops', loop: key }], { before }); assert.deepEqual(faults(page), []);
  if (page.api.loopNews()?.to) { assert.match(page.text, /Better: /); const flight = await open(['sell', { tab: 'runs', run }], { before }); assert.deepEqual(faults(flight), []); await flight.press('Change over'); assert.notEqual(flight.api.followed().loop.key, key); }
});
