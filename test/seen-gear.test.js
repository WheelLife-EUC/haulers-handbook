'use strict';
// The prices of gear the player saw in a shop: what is noted, which shop it counts for, what has to be confirmed, and what goes to UEX by the press. UEX is a stand-in here, and the key is made up.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { market, price, gear, numberOf, AT, idOf, NOW, DAY } = require('./market.cjs');
const { isSight, reportOf } = require('../src/data/sights');
const { createService } = require('../src/service');

const MIN = 60000;
const KEY = 'made-up-kettle-of-soup'; // no real one
const TOKEN = 'made-up-lamp-of-tin'; // nor is this
const LOCK = { ready: async () => true, seal: async (text) => Buffer.from([...text].reverse().join('')), open: async (sealed) => ({ text: [...sealed.toString()].reverse().join(''), stale: false }) };
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]).toString('base64');
const RIFLE = 'item|plain rifle';
const HELM = 'item|plain helmet';
const THINGS = () => [
  gear('Plain Rifle', 'tdd', { buy: 1000, days: 4 }), gear('Plain Rifle', 'arc', { buy: 1100, days: 4 }), gear('Plain Rifle', 'hur', { buy: 1050, sell: 400, days: 4 }),
  gear('Plain Helmet', 'arc', { buy: 300, days: 4 }), gear('Plain Helmet', 'hur', { buy: 300, days: 4 }),
];
function start(more = {}) {
  const clock = { at: NOW };
  const sent = [];
  const share = { user: async () => ({ ok: true, data: {} }), submit: async (key, token, body) => { sent.push(body); return { ok: true, data: { ids_reports: body.prices.map((_, i) => String(i + 1)) } }; } };
  const m = market({ prices: [price('Gold', 'hur', { sell: 1300, room: 900, days: 4 })], things: THINGS(), now: () => clock.at, lock: LOCK, net: { share }, ...more });
  return { ...m, clock, sent, seen: () => m.api.seen() };
}
const fact = (id, cost, more) => ({ id, name: id, price: cost, unsure: false, side: 'buy', ...more });
const look = (m, facts, { lines = [], began = m.clock.at } = {}) => m.s.takeShop(facts, { began, lines: lines.map((text) => ({ text })) });
const typed = (m, key = 'hur') => m.api.setSettings({ at: { place: AT[key], name: key, system: 'Stanton', by: 'you', seen: m.clock.at } });
const at = (m, id, key) => m.s.api.entry(id).buy.find((o) => o.terminalId === idOf[key]);

test('a price seen in the shop of the place counts there as the newest, on the pages and in the panel', () => {
  const m = start(); typed(m);
  look(m, [fact(RIFLE, 900)]);
  const o = at(m, RIFLE, 'hur');
  assert.deepEqual([o.price, o.sight, isSight(o.updatedAt), Math.floor(o.updatedAt), o.stockCode], [900, true, true, m.clock.at, undefined]);
  assert.equal(m.s.api.entry(RIFLE).buy.length, 3, 'it took the place of the old one');
  assert.equal(m.s.card(RIFLE).buy.price, 900, 'the panel');
  assert.equal(at(m, RIFLE, 'arc').price, 1100);
  assert.equal(m.s.api.entry(RIFLE).sell[0].price, 400, 'what the shop pays was not seen, so it stays');
  const [v] = m.seen().visits;
  assert.deepEqual([v.kind, v.own.id, v.own.by, v.shop, v.rows[0].was.price, v.rows[0].scu], ['gear', idOf.hur, 'you', null, 1050, null]);
  m.api.removeSeen(v.id);
  assert.equal(at(m, RIFLE, 'hur').price, 1050);
});
test('where nobody knows the shop the player is asked, and may pick any that has these things', () => {
  const m = start();
  look(m, [fact(RIFLE, 900), fact(HELM, 310)]);
  const [v] = m.seen().visits;
  assert.deepEqual([v.own, v.shop], [null, null]);
  assert.ok(!m.s.api.entry(RIFLE).buy.some((o) => o.sight));
  assert.deepEqual(m.api.seenShops(v.id, '').map((s) => s.id).sort(), [idOf.tdd, idOf.arc, idOf.hur].sort());
  assert.deepEqual(m.api.seenShops(v.id, 'samson'), [], 'no shop for gear');
  m.api.setSeenShop(v.id, idOf.samson);
  assert.equal(m.seen().visits[0].shop, null);
  m.api.setSeenShop(v.id, idOf.arc);
  assert.deepEqual([at(m, RIFLE, 'arc').price, at(m, HELM, 'arc').price], [900, 310]);
});
test('a price far from what others reported counts only after the player says it is right', () => {
  const m = start(); typed(m);
  look(m, [fact(RIFLE, 10500), fact(HELM, 310)]);
  const row = () => m.seen().visits[0].rows.find((r) => r.id === RIFLE);
  assert.deepEqual([row().doubt, row().usual, at(m, RIFLE, 'hur').price, at(m, HELM, 'hur').price], [true, 1050, 1050, 310]);
  m.api.setSeen(m.seen().visits[0].id, row().key, { sure: true });
  assert.deepEqual([row().doubt, at(m, RIFLE, 'hur').price], [false, 10500]);
  m.clock.at += MIN;
  look(m, [fact(RIFLE, 10500)], { began: m.clock.at - MIN });
  assert.equal(row().doubt, false, 'said once is enough');
  m.clock.at += DAY; typed(m);
  look(m, [fact(RIFLE, 10500)]);
  assert.equal(row().doubt, false, 'also on another day');
});
test('a price put right by hand counts, and a doubtful one never takes the place of one that counts', () => {
  const m = start(); typed(m);
  look(m, [fact(RIFLE, 10500)]);
  const [v] = m.seen().visits;
  m.api.setSeen(v.id, v.rows[0].key, { price: 1040 });
  assert.deepEqual([at(m, RIFLE, 'hur').price, m.seen().visits[0].rows[0].doubt], [1040, false]);
  m.clock.at += MIN;
  look(m, [fact(RIFLE, 104)], { began: m.clock.at - MIN });
  assert.equal(at(m, RIFLE, 'hur').price, 1040);
});
test('cargo and gear stay apart, also when both are looked at in one go', () => {
  const m = start();
  m.s.takeKiosk([{ id: 'commodity|gold', name: 'Gold', side: 'sell', price: 1310, scu: 5, status: 3, about: false, sizes: null }], { began: NOW });
  look(m, [fact(RIFLE, 900)]);
  assert.deepEqual(m.seen().visits.map((v) => [v.kind, v.rows.length]).sort(), [['cargo', 1], ['gear', 1]]);
});
test('to UEX goes the number UEX has, what the player pays, the shop they picked, and nothing without the press', async () => {
  const m = start({ more: { uexVersion: { live: '5.0.0', ptu: null } } }); typed(m);
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  look(m, [fact(RIFLE, 900), fact(HELM, 310)]);
  const [v] = m.seen().visits;
  assert.deepEqual([v.own.id, (await m.api.sendSeen()).sent, m.sent.length], [idOf.hur, 0, 0], 'the shop the helper guessed is no reason to send');
  m.api.setSeenShop(v.id, idOf.arc);
  assert.deepEqual([m.seen().ready, m.sent.length], [2, 0]);
  const said = await m.api.sendSeen();
  assert.deepEqual([said.ok, said.sent, m.sent], [true, 2, [{ id_terminal: idOf.arc, type: 'item', is_production: 1, prices: [{ id_item: 1000 + numberOf('Plain Rifle'), price_buy: 900 }, { id_item: 1000 + numberOf('Plain Helmet'), price_buy: 310 }], date_added: Math.floor(NOW / 1000), game_version: '5.0.0' }]]);
  assert.equal((await m.api.sendSeen()).sent, 0, 'the same one not twice');
});
test('a doubtful price goes only after the player confirmed it, and one UEX has no number for never does', async () => {
  const m = start({ more: { cstoneIndex: [{ id: 'cccccccc-0000-4000-8000-000000000001', name: 'Rare Knife', Sold: 1 }] } });
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  const knife = m.s.api.search('Rare Knife').find((r) => r.name === 'Rare Knife').id;
  look(m, [fact(RIFLE, 10500), fact(knife, 650)]);
  const [v] = m.seen().visits;
  m.api.setSeenShop(v.id, idOf.arc);
  const lack = () => Object.fromEntries(m.seen().visits[0].rows.map((r) => [r.id, r.lack]));
  assert.deepEqual([lack(), m.seen().ready, (await m.api.sendSeen()).sent], [{ [RIFLE]: 'doubt', [knife]: 'number' }, 0, 0]);
  m.api.setSeen(v.id, `buy:${RIFLE}`, { sure: true });
  assert.deepEqual([(await m.api.sendSeen()).sent, m.sent[0].prices.map((x) => x.price_buy)], [1, [10500]]);
});
test('the picture of the shop goes along just as that of a kiosk, for a day at most', async () => {
  const m = start();
  look(m, [fact(RIFLE, 900)]);
  const { id } = m.seen().visits[0];
  assert.deepEqual([m.s.wantsPicture(), m.s.kioskPicture(id, JPG)], [false, false], 'none without a key');
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  assert.equal(m.s.kioskPicture(id, JPG), true);
  assert.deepEqual([m.seen().visits[0].picture, m.api.seenPicture(id).jpg], [true, JPG]);
  m.api.setSeenShop(id, idOf.arc);
  await m.api.sendSeen();
  assert.deepEqual([m.sent[0].screenshot, m.api.seenPicture(id)], [JPG, null]);
  look(m, [fact(HELM, 310)]);
  const next = m.seen().visits[0].id;
  assert.ok(m.s.kioskPicture(next, JPG));
  m.clock.at += DAY;
  assert.equal(m.api.seenPicture(next), null, 'a day at most');
});
test('a shop with more than 500 things goes in as many presses as it takes', () => {
  const rows = Array.from({ length: 550 }, (_, i) => ({ id: `item|${i}`, name: `${i}`, side: 'buy', price: 5, scu: null, status: null, at: NOW, about: false, off: false, doubt: false, sent: null, maybe: null }));
  const { keys, body } = reportOf({ kind: 'gear', shop: 7, rows }, { numberOf: () => 1, version: '5.0.0', now: NOW });
  assert.deepEqual([keys.length, body.prices.length], [500, 500]);
});
test('two shops for gear, one after the other, never end up in one report', () => {
  const m = start();
  look(m, [fact(RIFLE, 900)]);
  m.clock.at += MIN;
  look(m, [fact(HELM, 310)]);
  assert.equal(m.seen().visits.length, 2);
  look(m, [fact(RIFLE, 900)], { began: m.clock.at });
  assert.equal(m.seen().visits.length, 2, 'scrolling on in the same one is the same visit');
});
test('what UEX says about gear is told in plain words', async () => {
  let code = '';
  const m = start({ net: { share: { user: async () => ({ ok: true, data: {} }), submit: async () => ({ ok: false, code, reached: false }) } } });
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  look(m, [fact(RIFLE, 900)]);
  m.api.setSeenShop(m.seen().visits[0].id, idOf.arc);
  for (code of ['no_items_found', 'invalid_id_item', 'missing_id_category', 'id_item_or_name_not_provided', 'has_both_price_buy_and_price_sell', 'invalid_game_version', 'max_rows_exceeded', 'image_upload_error', 'not_allowed_player_terminal']) {
    const said = await m.api.sendSeen();
    assert.ok(said.sent === 0 && said.words && said.line && !/turned this down|_/.test(`${said.words} ${said.line}`), `${code}: ${said.words}`);
  }
});
test('they outlast a restart, and an old file without kinds is read as cargo', () => {
  const m = start(); typed(m);
  look(m, [fact(RIFLE, 900)]);
  const again = () => createService({ dir: m.dir, now: () => m.clock.at + MIN, lock: LOCK, net: { refresh: async () => [] } });
  assert.equal(again().api.entry(RIFLE).buy.find((o) => o.terminalId === idOf.hur).price, 900);
  assert.equal(m.api.saved().find((r) => r.kind === 'seen').count, 1);
  fs.writeFileSync(path.join(m.dir, 'seen.json'), JSON.stringify({ visits: [{ id: 5, last: NOW, where: null, shop: idOf.hur, reads: [], rows: [{ id: 'commodity|gold', name: 'Gold', side: 'sell', price: 1310, scu: 5, status: 3, at: NOW }, { id: RIFLE, name: 'x', side: 'buy', price: 5, scu: null, status: null, at: NOW }] }] }));
  assert.deepEqual(again().api.seen().visits.map((v) => [v.kind, v.rows.length]), [['cargo', 1]]);
});
test('a thing whose name something else has too is left out', () => {
  const id = (n) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;
  const m = start({ things: [...THINGS(), gear('Twin Radar', 'hur', { buy: 500, id: id(1) }), gear('Twin Radar', 'arc', { buy: 900, id: id(2) })] });
  const card = (name) => [{ text: name, x: 1260, y: 535, w: 300, h: 26 }, { text: 'Volume: 610 pscu', x: 1259, y: 566, w: 207, h: 28 }, { text: 'Ä 273', x: 1273, y: 685, w: 124, h: 34 }, { text: 'QUICK BUY', x: 1039, y: 780, w: 148, h: 25 }];
  assert.deepEqual(m.s.seeShop({ lines: card('PLAIN RIFLE') }).cards.map((c) => [c.id, c.price]), [[RIFLE, 273]]);
  assert.deepEqual(m.s.seeShop({ lines: card('TWIN RADAR') }).cards, []);
  assert.deepEqual(m.s.seeShop({ lines: card('GOLD') }).cards, [], 'cargo has a kiosk of its own');
});
test('shops that another site knows still come in beside a price the player saw, and stay when it is taken back', async () => {
  const id = 'bbbbbbbb-0000-4000-8000-000000000001';
  const m = start({ more: { cstoneIndex: [{ id, name: 'Rare Knife', Sold: 1 }] }, net: { fetchCstonePage: async () => [{ location: 'Stanton - ArcCorp - Area18 - Cubby Blast', price: 700, verifiedAt: NOW - DAY }] } });
  const knife = m.s.api.search('Rare Knife').find((r) => r.name === 'Rare Knife').id;
  look(m, [fact(knife, 650)]);
  const [v] = m.seen().visits;
  m.api.setSeenShop(v.id, idOf.arc);
  assert.deepEqual(m.s.api.entry(knife).buy.map((o) => o.price), [650]);
  assert.deepEqual((await m.s.api.entryMore(knife)).buy.map((o) => [o.price, o.source]), [[650, 'UEX'], [700, 'CStone']]);
  m.api.removeSeen(v.id);
  assert.deepEqual(m.s.api.entry(knife).buy.map((o) => o.price), [700]);
});
