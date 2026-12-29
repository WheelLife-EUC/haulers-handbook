'use strict';
// Prices that go to UEX by themselves once the player has named the shop: when they go, how they are stopped, and what never goes without a press. UEX is a stand-in here, and the key is made up.
const test = require('node:test');
const assert = require('node:assert/strict');
const { market, price, gear, AT, idOf, NOW } = require('./market.cjs');

const WAIT = 20000;
const KEY = 'made-up-kettle-of-soup'; // no real one
const TOKEN = 'made-up-lamp-of-tin'; // nor is this
const LOCK = { ready: async () => true, seal: async (text) => Buffer.from([...text].reverse().join('')), open: async (sealed) => ({ text: [...sealed.toString()].reverse().join(''), stale: false }) };
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]).toString('base64');
const [RIFLE, HELM, GOLD] = ['item|plain rifle', 'item|plain helmet', 'commodity|gold'];
const THINGS = () => [
  gear('Plain Rifle', 'tdd', { buy: 1000, days: 4 }), gear('Plain Rifle', 'arc', { buy: 1100, days: 4 }), gear('Plain Rifle', 'hur', { buy: 1050, days: 4 }),
  gear('Plain Helmet', 'arc', { buy: 300, days: 4 }), gear('Plain Helmet', 'hur', { buy: 300, days: 4 }),
];
const fact = (id, cost) => ({ id, name: id, price: cost, unsure: false, side: 'buy' });
/** The service with a key, the switch on, and a clock for the wait that the test moves on. */
async function start(t, { on = true, ...more } = {}) {
  const clock = { at: NOW }; const sent = []; const notes = []; const uex = { answer: null, gate: null };
  const share = { user: async () => ({ ok: true, data: {} }), submit: async (key, token, body) => { sent.push(body); await uex.gate; return uex.answer ?? { ok: true, data: { ids_reports: body.prices.map((_, i) => String(i + 1)) } }; } };
  const m = market({ prices: [price('Gold', 'hur', { sell: 1300, room: 900, days: 4 }), price('Gold', 'arc', { sell: 1500, room: 900, days: 4 })], things: THINGS(), now: () => clock.at, lock: LOCK, net: { share }, ...more });
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN); m.api.setSettings({ autoSend: on }); m.s.on('note', (text) => notes.push(text));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => { setImmediate(r); }); };
  const wait = async (ms = WAIT) => { clock.at += ms; t.mock.timers.tick(ms); await settle(); };
  /** They look into a shop. → the visit */
  const look = (facts = [fact(RIFLE, 1110), fact(HELM, 310)], { picture = true } = {}) => { const id = m.s.takeShop(facts, { began: clock.at, lines: [] }); if (picture) assert.ok(m.s.kioskPicture(id, JPG)); clock.at += 1; return id; };
  const visit = (id) => m.api.seen().visits.find((v) => v.id === id);
  return { ...m, clock, sent, uex, notes, wait, settle, look, visit, seen: () => m.api.seen() };
}
const costs = (body) => body.prices.map((p) => p.price_buy);

test('it is off until the player turns it on, and then a shop that was named before stays as it is', async (t) => {
  const m = await start(t, { on: false }); const id = m.look();
  assert.equal(m.seen().auto.on, false); m.api.setSeenShop(id, idOf.arc); await m.wait(); await m.wait();
  assert.deepEqual([m.sent.length, m.visit(id).goes], [0, null]);
  m.api.setSettings({ autoSend: true }); await m.wait(); await m.wait();
  assert.equal(m.sent.length, 0, 'only a shop that is named from now on'); assert.equal((await m.api.sendSeen()).sent, 2, 'the press works as ever');
});
test('named: the prices wait a moment, then they go once, with the picture and the shop they named', async (t) => {
  const m = await start(t); m.api.setSettings({ at: { place: AT.hur, name: 'hur', system: 'Stanton', by: 'you', seen: m.clock.at } }); const id = m.look();
  await m.wait(); assert.equal(m.sent.length, 0, 'the shop the helper guessed is no reason to send');
  m.api.setSeenShop(id, idOf.arc); assert.equal(m.visit(id).goes, 2);
  await m.wait(WAIT - 1); assert.equal(m.sent.length, 0); await m.wait(1);
  assert.equal(m.sent.length, 1); assert.deepEqual([m.sent[0].id_terminal, costs(m.sent[0]), m.sent[0].screenshot], [idOf.arc, [1110, 310], JPG]);
  assert.ok(m.visit(id).rows.every((r) => r.sent)); assert.deepEqual([m.visit(id).goes, m.seen().auto.said.sent, m.seen().auto.said.words], [null, 2, null]);
  await m.wait(); assert.equal(m.sent.length, 1);
});
test('it can be stopped: by the press for it, by taking the shop back, the picture away, the prices away, the switch off or the key away', async (t) => {
  for (const [name, stop] of [
    ['stop', (m, id) => m.api.waitSeen(id, false)], ['shop', (m, id) => m.api.setSeenShop(id, null)], ['picture', (m, id) => m.api.removeSeenPicture(id)], ['prices', (m, id) => m.api.removeSeen(id)],
    ['switch', (m) => m.api.setSettings({ autoSend: false })], ['key', (m) => m.api.forgetShare()], ['untick', (m, id) => { for (const r of m.visit(id).rows) m.api.setSeen(id, r.key, { on: false }); }],
  ]) await t.test(name, async (t2) => {
    const m = await start(t2); const id = m.look(); m.api.setSeenShop(id, idOf.arc); await m.wait(5000);
    await stop(m, id); await m.settle(); assert.equal(m.visit(id)?.goes ?? null, null); await m.wait(); await m.wait(); assert.equal(m.sent.length, 0);
  });
});
test('a price put right while it waits goes as it is now, after the full wait', async (t) => {
  const m = await start(t); const id = m.look(); m.api.setSeenShop(id, idOf.arc); await m.wait(15000);
  m.api.setSeen(id, `buy:${RIFLE}`, { price: 1120 }); await m.wait(15000); assert.equal(m.sent.length, 0); await m.wait(5000); assert.deepEqual(costs(m.sent[0]), [1120, 310]);
});
test('while they look at a price it waits for them, and goes on when they are done', async (t) => {
  const m = await start(t); const id = m.look(); m.api.setSeenShop(id, idOf.arc);
  m.api.waitSeen(id, false); await m.wait(); assert.equal(m.sent.length, 0); m.api.waitSeen(id, true); assert.equal(m.visit(id).goes, 2); await m.wait(); assert.equal(m.sent.length, 1);
});
test('what is far off, or what nobody else reported, stays for the press', async (t) => {
  const m = await start(t); const id = m.s.takeKiosk([{ id: GOLD, name: 'Gold', side: 'sell', price: 15000, scu: 40, status: 3, about: false, sizes: null }, { id: GOLD, name: 'Gold', side: 'buy', price: 900, scu: 40, status: 3, about: false, sizes: null }], { began: m.clock.at });
  assert.ok(m.s.kioskPicture(id, JPG)); m.api.setSeenShop(id, idOf.arc);
  assert.deepEqual([m.visit(id).goes, m.visit(id).rows.map((r) => r.far)], [null, [true, true]]); await m.wait(); assert.equal(m.sent.length, 0); assert.equal(m.seen().ready, 2);
  m.api.setSeen(id, `sell:${GOLD}`, { price: 1510 }); m.api.waitSeen(id, true); assert.equal(m.visit(id).goes, 1); await m.wait(); assert.deepEqual(m.sent.map((b) => b.prices.map((p) => p.price_sell)), [[1510]]);
});
test('a stock level that is read only after they named the shop goes along by itself, and nothing does once they stopped it', async (t) => {
  for (const stopped of [false, true]) await t.test(String(stopped), async (t2) => {
    const m = await start(t2); const began = m.clock.at;
    const see = (status) => { const id = m.s.takeKiosk([{ id: GOLD, name: 'Gold', side: 'sell', price: 1500, scu: 40, status, about: false, sizes: null }], { began }); m.s.kioskPicture(id, JPG); return id; };
    const id = see(null); m.api.setSeenShop(id, idOf.arc); await m.wait(); assert.equal(m.sent.length, 0, 'UEX wants the level too');
    if (stopped) m.api.waitSeen(id, false);
    assert.equal(see(3), id); await m.wait(); await m.wait();
    assert.deepEqual(m.sent.map((b) => b.prices.map((p) => [p.price_sell, p.status_sell])), stopped ? [] : [[[1500, 3]]]);
  });
});
test('a doubtful one goes by itself only after they said it is right', async (t) => {
  const m = await start(t); const id = m.look([fact(RIFLE, 10500), fact(HELM, 310)]); m.api.setSeenShop(id, idOf.arc); assert.equal(m.visit(id).goes, 1);
  m.api.setSeen(id, `buy:${RIFLE}`, { sure: true }); assert.equal(m.visit(id).goes, 2); await m.wait(); assert.deepEqual(costs(m.sent[0]), [10500, 310]);
});
test('without a picture nothing goes by itself, since UEX may turn it down', async (t) => {
  const m = await start(t); const id = m.look(undefined, { picture: false }); m.api.setSeenShop(id, idOf.arc); await m.wait(); assert.deepEqual([m.sent.length, m.visit(id).goes, m.visit(id).ready], [0, null, 2]); assert.equal((await m.api.sendSeen()).sent, 2);
});
test('a price that was seen after they named the shop goes along, but only after a word over the game and the whole wait', async (t) => {
  const m = await start(t); const id = m.look([fact(RIFLE, 1110)]); m.api.setSeenShop(id, idOf.arc); await m.wait(5000);
  assert.equal(m.s.takeShop([fact(HELM, 310)], { began: m.visit(id).updatedAt - 60000, lines: [] }), id, 'the same visit');
  await m.wait(15000); assert.deepEqual([m.sent.length, m.notes.length], [0, 0]); await m.wait(5000); assert.equal(m.sent.length, 0); assert.match(m.notes.join(), /2 prices go to UEX in 20 seconds/);
  await m.wait(WAIT - 1); assert.equal(m.sent.length, 0); await m.wait(1); assert.deepEqual(m.sent.map(costs), [[1110, 310]]); await m.wait(); assert.equal(m.sent.length, 1);
});
test('what is read after the first prices went is sent too, with its own picture', async (t) => {
  const m = await start(t); const began = m.clock.at; const id = m.look([fact(RIFLE, 1110)]); m.api.setSeenShop(id, idOf.arc); await m.wait(); assert.equal(m.sent.length, 1);
  assert.equal(m.s.takeShop([fact(HELM, 310)], { began, lines: [] }), id); assert.ok(m.s.kioskPicture(id, JPG)); await m.wait(); await m.wait(); assert.deepEqual(m.sent.map(costs), [[1110], [310]]);
});
test('a no from UEX is told once and never tried again by itself, and one about the player stops the others too', async (t) => {
  const m = await start(t); const one = m.look([fact(RIFLE, 1110)]); const two = m.look([fact(HELM, 310)]); assert.notEqual(one, two);
  m.uex.answer = { ok: false, code: 'user_not_allowed', reached: true }; m.api.setSeenShop(one, idOf.arc); await m.wait(5000); m.api.setSeenShop(two, idOf.hur); await m.wait(15000);
  assert.equal(m.sent.length, 1); const { said } = m.seen().auto; assert.match(said.words, /doesn't take prices from you/); assert.ok(!JSON.stringify(m.seen()).includes(KEY));
  await m.wait(); await m.wait(); assert.equal(m.sent.length, 1); assert.equal(m.seen().ready, 2, 'they can be sent by the press');
  m.uex.answer = null; assert.equal((await m.api.sendSeen()).sent, 2); assert.equal(m.seen().auto.said, null, 'the old word is gone');
});
test('a press while it waits sends all at once, and nothing goes twice', async (t) => {
  const m = await start(t); const id = m.look(); m.api.setSeenShop(id, idOf.arc); await m.wait(5000); assert.equal((await m.api.sendSeen()).sent, 2); await m.wait(); await m.wait(); assert.equal(m.sent.length, 1);
});
test('a press while one is on its way waits for it, then sends the rest', async (t) => {
  const m = await start(t); const one = m.look([fact(RIFLE, 1110)]); const two = m.look([fact(HELM, 310)]); let open; m.uex.gate = new Promise((r) => { open = r; });
  m.api.setSeenShop(one, idOf.arc); await m.wait(); assert.equal(m.sent.length, 1); m.api.setSeenShop(two, idOf.hur); const press = m.api.sendSeen(); await m.settle(); assert.equal(m.sent.length, 1);
  open(); assert.equal((await press).sent, 1); assert.deepEqual(m.sent.map((b) => b.id_terminal), [idOf.arc, idOf.hur]); await m.wait(); assert.equal(m.sent.length, 2);
});
test('without the key the switch goes off, so another key starts without it', async (t) => {
  const m = await start(t); await m.api.forgetShare(); assert.equal(m.api.boot().settings.autoSend, false); await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN); assert.equal(m.seen().auto.on, false);
});

const bar = (scu, cost = 1500) => ({ id: GOLD, name: 'Gold', side: 'sell', price: cost, scu, status: 3, about: false, sizes: null });
/** They stand at the kiosk and named the shop, and its price has gone. `again` is one more look. */
async function gone(t, answer = null) {
  const m = await start(t); const began = m.clock.at; m.uex.answer = answer;
  const again = (fact) => { const id = m.s.takeKiosk([fact], { began }); m.s.kioskPicture(id, JPG); m.clock.at += 1; return id; };
  const id = again(bar(40)); m.api.setSeenShop(id, idOf.arc); await m.wait(); await m.wait(); assert.equal(m.sent.length, 1);
  return { ...m, id, again, row: () => m.visit(id).rows[0] };
}
test('when the player trades there and only the stock moves, the same price does not go again for half an hour, and their list has the new stock', async (t) => {
  const m = await gone(t); m.again(bar(25));
  assert.deepEqual([m.row().scu, !!m.row().sent, m.seen().ready, m.visit(m.id).picture], [25, true, 0, false]);
  await m.wait(); await m.wait(); assert.equal((await m.api.sendSeen()).sent, 0); assert.equal(m.sent.length, 1);
  m.clock.at += 30 * 60000; m.again(bar(12)); await m.wait(); await m.wait(); assert.deepEqual(m.sent.map((b) => b.prices[0].scu_sell ?? b.prices[0].scu), [40, 12]);
});
test('another price is news at once', async (t) => {
  const m = await gone(t); m.again(bar(40, 1520)); await m.wait(); await m.wait();
  assert.deepEqual(m.sent.map((b) => b.prices[0].price_sell), [1500, 1520]);
});
test('one that UEX had already stays unticked when the stock moves, and so does one the player unticked', async (t) => {
  await t.test('had already', async (t2) => { const m = await gone(t2, { ok: false, code: 'duplicated_report', reached: true }); m.again(bar(25)); await m.wait(); await m.wait(); assert.deepEqual([m.sent.length, m.row().on, !!m.row().maybe], [1, false, true]); });
  await t.test('unticked', async (t2) => {
    const m = await start(t2); const began = m.clock.at; const look = (scu) => { const id = m.s.takeKiosk([bar(scu)], { began }); m.s.kioskPicture(id, JPG); m.clock.at += 1; return id; };
    const id = look(40); m.api.setSeen(id, `sell:${GOLD}`, { on: false }); m.api.setSeenShop(id, idOf.arc); look(25); await m.wait(); await m.wait(); assert.deepEqual([m.sent.length, m.visit(id).rows[0].on], [0, false]);
  });
});
