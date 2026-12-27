'use strict';
// "Show it over the game" on the pages where somebody chooses what to mine, which wreck to buy or what to trade, and the steps on the page of the way itself.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');

const playing = { game: 'playing' }; const OVER = 'Show it over the game';
test('a trade run, a claim and the best ore go over the game with one press, and a second one stops nothing', { skip }, async () => {
  for (const [at, kind, id] of [['sell?tab=runs', 'run', null], ['mine?tab=claims', 'earn', 'salvage-claims'], ['mine?tab=ores&how=ship', 'earn', 'ship-mining-rented'], ['mine?tab=ores&how=roc', 'earn', 'roc-mining']]) {
    const page = await open(at, playing); await page.press(OVER); const hand = await page.api.followed(); assert.equal(hand.kind, kind, at); assert.equal(hand.id, id ?? page.data.run.key, at); assert.equal((await page.api.boot()).settings.strip, true);
    await page.again(); await page.press('Shown over the game'); assert.equal((await page.api.followed()).id, hand.id, at);
    const card = await page.api.stepCard(); assert.ok(card.how.length > 0 && card.how.length <= 8 && card.then, at);
  }
});
test('the ore on the page is the one the card leads to', { skip }, async () => {
  for (const how of ['ship', 'roc']) { const page = await open(`mine?tab=ores&how=${how}`, playing); const [top] = page.data.rows; await page.press(OVER); const { steps } = await page.api.followed(); const fly = steps.find((s) => s.title.startsWith('Fly to ')); assert.equal(fly.go.params.place, top.go.place); assert.ok(fly.how[0].includes(top.name), fly.how[0]); }
});
test('the page of the way names the same place as the card', { skip }, async () => {
  const page = await open('mine?tab=start&way=ship-mining-rented', playing); await page.press(OVER); await page.again(); const { steps } = await page.api.followed(); const { title } = steps.find((s) => s.title.startsWith('Fly to ')); assert.ok(page.text.includes(title), title);
});
