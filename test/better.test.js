'use strict';
// The step card of a followed run after the player saw another price: another run or another shop, said by itself.
const test = require('node:test');
const assert = require('node:assert/strict');
const { playing, PLACE, GOLD, MIN } = require('./playing.cjs');

const RUN = `${GOLD}:75:12`;
/** They follow the run with gold, and a kiosk is read with these prices. */
async function start(t, o = {}) {
  const p = await playing(t, { ...o, prices: [[902, 'Tin', 0, 900, 75, 13], [903, 'Copper', 1000, 1500], ...(o.prices ?? [])] }); const { a, s, clock } = p; const heard = []; s.on('followed', () => heard.push(1));
  a.follow({ kind: 'run', id: RUN, amounts: { [GOLD]: 34 } });
  const see = (side, price, { shop = side === 'buy' ? 75 : 12, scu = 500, status = 3 } = {}) => { clock.now += 60000; const id = s.takeKiosk([{ id: GOLD, name: 'Gold', side, price, scu, status, about: false, sizes: null }], { began: clock.now, lines: [{ text: 'x' }] }); a.setSeenShop(id, shop); };
  return { ...p, see, heard, first: () => a.stepCard().how[0], buy: () => a.stepDone({ n: a.followed().steps.find((x) => x.kind === 'buy').n }) };
}
test('a price they saw makes the run a loss: the card names the better one, with its age', async (t) => {
  const { see, first, heard, wait, a } = await start(t); assert.match(first(), /^Buy 34 SCU of Gold/); const before = heard.length;
  see('buy', 7000); assert.equal(first(), "This run no longer pays: 1 SCU of Gold costs 7,000 aUEC and sells for 6,000. Better: 30 SCU of Agricium from Samson & Son's to Area 18, about 45,000 aUEC profit, reported 2 days ago.");
  assert.ok(heard.length > before, 'the card over the game hears of it'); assert.ok(a.stepCard().how.length <= 8); wait(130 * MIN); assert.doesNotMatch(first(), /Better/, 'after two hours nobody goes by it');
});
test('nothing left on the shelf, and a run that still pays best', async (t) => {
  const { see, first } = await start(t); see('buy', 5000, { scu: 0, status: 1 }); assert.match(first(), /^Samson & Son's has no Gold now\. Better: 30 SCU of Agricium/);
  const good = await start(t); good.see('buy', 4900); assert.match(good.first(), /^Buy 34 SCU of Gold at 4,900/);
});
test('with the load aboard it names the shop that pays more', async (t) => {
  const { see, first, buy } = await start(t, { prices: [[901, 'Gold', 0, 5800, 75, 13]] }); buy();
  see('sell', 3000); assert.match(first(), /^Area 18 pays only 102,000 aUEC for your Gold now\. Better: .+, about 197,200 aUEC, reported today\.$/);
  see('sell', 3000, { scu: 0, status: 7 }); assert.match(first(), /^Area 18 takes no Gold now\. Better: /);
  see('sell', 5700); assert.doesNotMatch(first(), /Better/, 'a little more is no reason to fly elsewhere');
});
test('only reports, or another way: nothing is said', async (t) => {
  const { a, first } = await start(t); assert.doesNotMatch(first(), /Better/); a.unfollow(); a.follow({ kind: 'way', stops: [{ place: PLACE.area18.path[2].name, system: 'Stanton' }] }); assert.doesNotMatch(JSON.stringify(a.stepCard() ?? {}), /Better/);
});
test('new lists that come by themselves reach the followed run and the runs page without a press', async (t) => {
  const { createStore } = require('../src/data/store'); const path = require('node:path'); let p;
  const refresh = async () => { const cache = createStore(path.join(p.dir, 'cache'), () => p.clock.now); const rows = cache.read('uexCommodityPrices').data.map((r) => (r.commodity_name === 'Gold' && r.price_buy ? { ...r, price_buy: 5100 } : r)); cache.write('uexCommodityPrices', rows); return [{ name: 'uexCommodityPrices', label: 'x', ok: true, fetched: true }]; };
  p = await start(t, { net: { refresh } }); const before = p.heard.length; await p.a.refresh();
  assert.match(p.first(), /^Buy 34 SCU of Gold at 5,100/); assert.ok(p.heard.length > before, 'the card over the game hears of it'); assert.equal(p.a.run(RUN, { amount: 34 }).from.price, 5100);
});
