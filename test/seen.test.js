'use strict';
// The prices the player saw themselves: what is noted, what their own runs make of it, and what goes to UEX, and only then. UEX is a stand-in on this PC, and the key is made up.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { market, price, numberOf, AT, idOf, NOW, DAY } = require('./market.cjs');
const { createUex, SITE } = require('../src/data/uex');
const { isSight } = require('../src/data/sights');
const { createService } = require('../src/service');

const MIN = 60000;
const HOUR = 60 * MIN;
const KEY = 'made-up-kettle-of-soup'; // no real one
const TOKEN = 'made-up-lamp-of-tin'; // nor is this
const GOLD = 'commodity|gold';
const TIN = 'commodity|tin';
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]).toString('base64');
const LOCK = { ready: async () => true, seal: async (text) => Buffer.from([...text].reverse().join('')), open: async (sealed) => ({ text: [...sealed.toString()].reverse().join(''), stale: false }) };

// Gold is bought at Samson's and sold at two others, tin only ever sold by players.
const PRICES = () => [
  price('Gold', 'samson', { buy: 1000, stock: 500, days: 4, code: 5 }), price('Gold', 'arc', { sell: 1500, room: 900, days: 4 }), price('Gold', 'hur', { sell: 1300, room: 900, days: 4 }), price('Gold', 'ruin', { sell: 1200, room: 900, days: 4 }),
  price('Tin', 'arc', { sell: 300, room: 50, days: 4 }), price('Tin', 'hur', { sell: 310, room: 50, days: 4 }), price('Tin', 'tdd', { sell: 320, room: 50, days: 4 }), price('Tin', 'samson', { sell: 305, room: 50, days: 4 }),
];
/** The line to the game. at('Stanton', 'Hurston', …) lets it say for eight seconds that the player is there: only what stays that long counts. */
function played() {
  const line = { state: 'off' };
  let sequence = 100;
  const say = (state) => { if (state !== line.state) { line.state = state; line.given.onState(state); } };
  line.dial = (given) => { line.given = given; return { start: () => say(given.key() ? 'calling' : 'key'), retry() { if (line.state !== 'off') say(given.key() ? 'calling' : 'key'); }, hurry() {}, stop: () => say('off'), state: () => line.state }; };
  line.at = async (...names) => {
    if (line.state === 'off') { await line.s.api.gameKey('made-up comet lantern'); line.s.api.setSettings({ game: true }); await line.s.game.start(); test.after(() => line.s.game.stop()); }
    say('open');
    for (let i = 0; i < 8; i++) {
      line.clock.at += 1000;
      line.given.onFrame({ header: { sequence: ++sequence, time: line.clock.at }, game: { state: 'playing', mode: 'SC_Default' }, actor: { named: true, motion: 'foot', role: '', food: 0.8, water: 0.8, job: null, place: { path: names.map((name) => ({ id: `Record_${name}`, name })), law: null }, money: 100000, crime: 0 }, vehicle: null, events: [] });
    }
  };
  return line;
}
/** The service with those prices, and a clock the test moves on. */
function start({ prices = PRICES(), net, at = NOW, ...more } = {}) {
  const clock = { at };
  const line = played(); line.clock = clock;
  const made = market({ prices, now: () => clock.at, dial: line.dial, lock: LOCK, net: net && { share: net }, ...more });
  line.s = made.s;
  return { ...made, clock, line, seen: () => made.api.seen() };
}
const fact = (id, name, side, cost, scu, status = 3) => ({ id, name, side, price: cost, scu, status, about: false, sizes: null });
const look = (m, facts, { lines = [], began = m.clock.at } = {}) => m.s.takeKiosk(facts, { began, lines: lines.map((text) => ({ text })) });
const offers = (m, id = GOLD) => { const c = m.s.card(id); return c.offers; };

/** UEX as a program on this PC. `says(req)` makes the answer: [status, body]. */
async function site(t, says) {
  const got = [];
  const server = http.createServer((req, res) => {
    let text = '';
    req.on('data', (d) => { text += d; }).on('end', () => {
      got.push({ method: req.method, url: req.url, key: req.headers['secret-key'], token: req.headers.authorization, body: text ? JSON.parse(text) : null });
      const [status, body, more] = says(got.at(-1), got.length);
      if (status === 0) { res.socket.destroy(); return; }
      res.writeHead(status, { 'content-type': 'application/json', ...more }).end(typeof body === 'string' ? body : JSON.stringify(body));
    });
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  t.after(() => server.close());
  return { got, share: createUex({ site: `http://127.0.0.1:${server.address().port}/2.0`, timeout: 2000 }) };
}
const taken = ({ body }) => [200, { status: 'ok', data: { ids_reports: body.prices.map((_, i) => String(900 + i)), date_added: 1, username: 'somebody' } }];

// --- For their own runs ---
test('a price seen at a place the game tells is the newest report for that shop, wherever prices are worked out', async () => {
  const m = start();
  await m.line.at('Stanton', 'Hurston', 'HUR-L1 Green Glade Station');
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  const [first] = offers(m);
  assert.deepEqual([first.terminalId, first.price, first.demand, first.stockCode, first.old, first.sight, isSight(first.updatedAt), Math.floor(first.updatedAt)], [idOf.hur, 2600, 700, 4, false, true, true, m.clock.at]);
  assert.equal(offers(m).length, 3, 'it took the place of the old one');
  const card = m.s.card(GOLD);
  assert.equal(card.sell[0].price, 2600, 'the panel');
  assert.equal(m.api.worth(GOLD).best.price, 2600, 'where to sell');
  assert.deepEqual(m.seen().visits.map((v) => [v.shop, v.own.id, v.own.by, v.rows[0].was.price]), [[null, idOf.hur, 'game', 1300]]);
});
test('the runs are worked out anew at once, and go back when the price is taken away', async () => {
  const m = start();
  const best = () => { const w = m.api.runs({}).rows?.[0] ?? null; return w && [w.to.terminalId, w.to.price]; };
  assert.deepEqual(best(), [idOf.arc, 1500]);
  let heard = 0;
  m.s.on('book', () => { heard++; });
  await m.line.at('Stanton', 'Hurston', 'HUR-L1 Green Glade Station');
  heard = 0;
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  assert.ok(heard >= 1, 'the pages are told');
  assert.deepEqual(best(), [idOf.hur, 2600]);
  const [v] = m.seen().visits;
  const was = m.api.removeSeen(v.id, `sell:${GOLD}`);
  assert.deepEqual([best(), m.seen().visits.length], [[idOf.arc, 1500], 0]);
  m.api.restoreSeen(was);
  assert.deepEqual(best(), [idOf.hur, 2600]);
});
test('a shop that is out, or full, is seen as such', async () => {
  const m = start();
  await m.line.at('Stanton', 'Hurston', "Samson & Son's");
  look(m, [fact(GOLD, 'GOLD', 'buy', 1000, 0, 1)]);
  assert.equal(m.api.runs({}).rows.length, 0, 'nothing left to buy');
  m.clock.at += MIN;
  look(m, [fact(GOLD, 'GOLD', 'buy', 1100, 20, 2)], { began: m.clock.at - MIN });
  const [run] = m.api.runs({}).rows;
  assert.deepEqual([run.from.price, run.scu], [1100, 20]);
});
test('a newer public report wins over an older sight, and after a week nothing is left of it', async () => {
  const prices = PRICES();
  prices[2] = price('Gold', 'hur', { sell: 1350, room: 10, days: -1 / 24 }); // reported in an hour
  const m = start({ prices });
  await m.line.at('Stanton', 'Hurston', 'HUR-L1 Green Glade Station');
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  assert.equal(offers(m).find((o) => o.terminalId === idOf.hur).price, 1350);
  const n = start();
  await n.line.at('Stanton', 'Hurston', 'HUR-L1 Green Glade Station');
  look(n, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  n.clock.at += 7 * DAY;
  assert.deepEqual(n.seen().visits, []);
  assert.equal(offers(n).find((o) => o.terminalId === idOf.hur).price, 1300);
});
test('they are still there after a restart, in a file of their own', async () => {
  const m = start();
  await m.line.at('Stanton', 'Hurston', 'HUR-L1 Green Glade Station');
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  const again = createService({ dir: m.dir, now: () => m.clock.at + MIN, lock: LOCK, net: { refresh: async () => [] } });
  assert.equal(again.card(GOLD).offers.find((o) => o.terminalId === idOf.hur).price, 2600);
  assert.ok(fs.existsSync(path.join(m.dir, 'seen.json')));
});

// --- Which shop ---
test('without the game a place counts only when it was typed in a short time ago, else the helper asks', async () => {
  const place = (seen) => { const m = start(); m.api.setSettings({ at: { place: AT.hur, name: 'HUR-L1', system: 'Stanton', by: 'you', seen } }); look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]); return m.seen().visits[0].own; };
  assert.deepEqual([place(NOW - 5 * MIN)?.id, place(NOW - 5 * MIN)?.by], [idOf.hur, 'you']);
  assert.equal(place(NOW - HOUR), null);
  const m = start();
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  assert.deepEqual([m.seen().visits[0].own, m.seen().visits[0].shop, offers(m).some((o) => o.sight)], [null, null, false], 'nobody knows where it was');
  m.api.setSeenShop(m.seen().visits[0].id, idOf.hur);
  assert.equal(offers(m)[0].price, 2600, 'the player said so');
});
test('of two shops in one place the goods or the name on the screen decide, else nobody', async () => {
  const second = { id: 299, name: 'Locker Room - HUR-L1', nickname: 'HUR-L1 Locker', planet_name: 'Hurston', star_system_name: 'Stanton', space_station_name: 'HUR-L1 Green Glade Station', id_space_station: 2, is_available_live: 1 };
  const both = async (...rows) => {
    const { TERMINALS } = require('./market.cjs');
    const m = start({ prices: [...PRICES(), ...rows.map((name) => ({ ...price(name, 'hur', { sell: 1111, room: 5, days: 4 }), id_terminal: 299 }))], more: { uexTerminals: [...TERMINALS, second] } });
    await m.line.at('Stanton', 'Hurston', 'HUR-L1 Green Glade Station');
    return m;
  };
  const own = (m) => { const [v] = m.seen().visits; return (v.own ?? v.shop)?.id ?? null; };
  let m = await both('Silk'); look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]); assert.equal(own(m), idOf.hur, 'the other one never had gold');
  m = await both('Gold', 'Silk'); look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]); assert.equal(own(m), null);
  m = await both('Gold', 'Silk'); look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)], { lines: ['Locker Room - HUR-L1'] }); assert.equal(own(m), 299);
  m = await both('Gold', 'Silk'); look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)], { lines: ['WELCOME TO HUR-L1'] }); assert.equal(own(m), null);
});
test('the list of shops to pick from says nothing about where the game sees the player', async () => {
  const list = async (...at) => { const m = start(); if (at.length) await m.line.at(...at); look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]); return m.api.seenShops(m.seen().visits[0].id, ''); };
  const none = await list();
  assert.deepEqual(none.map((s) => s.id), [idOf.arc, idOf.hur, idOf.ruin], 'only those that buy gold, by the name of the place');
  assert.deepEqual(await list('Stanton', 'Hurston', 'HUR-L1 Green Glade Station'), none);
  const m = start(); look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  assert.deepEqual(m.api.seenShops(m.seen().visits[0].id, 'tiny').map((s) => s.name), []);
  assert.deepEqual(m.api.seenShops(m.seen().visits[0].id, 'samson').map((s) => s.name), ["Samson & Son's"], 'typed in, any shop for cargo');
});

// --- To UEX ---
test('nothing goes out without a key, a shop the player picked and the press', async (t) => {
  const { got, share } = await site(t, taken);
  const m = start({ net: share });
  await m.line.at('Stanton', 'Hurston', 'HUR-L1 Green Glade Station');
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  assert.equal((await m.api.sendSeen()).to, 'key');
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  m.s.api.seen(); m.s.card(GOLD);
  assert.deepEqual([(await m.api.sendSeen()).sent, m.seen().ready, got.length], [0, 0, 0], 'the game knows the place, and that is no reason to send it');
  m.api.setSeenShop(m.seen().visits[0].id, idOf.arc);
  assert.equal(got.length, 0);
  assert.equal(m.seen().ready, 1);
});
test('a report has the shop the player picked and never the place from the game', async (t) => {
  const { got, share } = await site(t, taken);
  const m = start({ net: share, more: { uexVersion: { live: '5.0.0', ptu: null } } });
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  await m.line.at('Stanton', 'Hurston', 'HUR-L1 Green Glade Station');
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4), fact(TIN, 'TIN', 'sell', 311, 7, 2)]);
  const [v] = m.seen().visits;
  assert.deepEqual([v.own.id, v.own.by], [idOf.hur, 'game']);
  m.api.setSeenShop(v.id, idOf.arc); // elsewhere on purpose: what goes out can only come from here
  const said = await m.api.sendSeen();
  assert.deepEqual([said.ok, said.sent, said.shops, said.words], [true, 2, ['ARC-L1'], null]);
  assert.equal(got.length, 1);
  const [{ method, url, key, token, body }] = got;
  assert.equal(token, `Bearer ${TOKEN}`, 'UEX wants both codes');
  assert.ok(method === 'POST' && url === '/2.0/data_submit' && key === KEY, 'the key stands in the header');
  assert.deepEqual(body, {
    id_terminal: idOf.arc, type: 'commodity', is_production: 1, date_added: Math.floor(m.clock.at / 1000), game_version: '5.0.0',
    prices: [{ id_commodity: numberOf('Gold'), price_sell: 2600, scu_sell: 400, status_sell: 4 }, { id_commodity: numberOf('Tin'), price_sell: 311, scu_sell: 7, status_sell: 2 }],
  });
  const text = JSON.stringify(got.map(({ key: _, token: __, ...rest }) => rest));
  assert.ok(!text.includes(String(idOf.hur)) && !/HUR-L1|Hurston|Green Glade|Record_/.test(text) && !text.includes(KEY));
  assert.deepEqual(m.seen().visits[0].rows.map((r) => [r.name, !!r.sent]), [['Gold', true], ['Tin', true]]);
  assert.deepEqual([(await m.api.sendSeen()).sent, got.length], [0, 1], 'the same one not twice');
});
test('only ticked rows go that are whole, and a row that was put right can go again', async (t) => {
  const { got, share } = await site(t, taken);
  const m = start({ net: share });
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, null), { ...fact(TIN, 'TIN', 'sell', 311, 7, 2), about: true }, fact('commodity|gold', 'GOLD', 'buy', 990, 3, 2)].slice(0, 2));
  const [{ id }] = m.seen().visits;
  m.api.setSeenShop(id, idOf.hur);
  assert.deepEqual(m.seen().visits[0].rows.map((r) => r.lack), ['level', 'price']);
  assert.equal((await m.api.sendSeen()).sent, 0);
  m.api.setSeen(id, `sell:${GOLD}`, { status: 4 });
  m.api.setSeen(id, `sell:${TIN}`, { price: 312, on: false });
  assert.deepEqual((await m.api.sendSeen()).sent, 1);
  assert.deepEqual(got[0].body.prices.map((p) => p.price_sell), [2600]);
  m.api.setSeen(id, `sell:${GOLD}`, { price: 2650 });
  m.api.setSeen(id, `sell:${GOLD}`, { price: -5, scu: 1.5, status: 9 });
  await m.api.sendSeen();
  assert.deepEqual(got[1].body.prices, [{ id_commodity: numberOf('Gold'), price_sell: 2650, scu_sell: 400, status_sell: 4 }]);
  look(m, [fact(TIN, 'TIN', 'sell', 311, 7, 2)]);
  m.clock.at += 12 * HOUR;
  assert.equal(m.seen().visits[0].rows.find((r) => r.name === 'Tin').lack, 'late');
  assert.equal((await m.api.sendSeen()).sent, 0, 'half a day later it is no news');
});
test('each answer of the site is told in plain words, and what to do', async (t) => {
  let answer = [400, { status: 'x' }];
  const { got, share } = await site(t, () => answer);
  const m = start({ net: share });
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  m.api.setSeenShop(m.seen().visits[0].id, idOf.hur);
  for (const [code, words, to] of [
    ['missing_secret_key', /didn't get your key/, 'key'], ['invalid_secret_key', /doesn't know this key/, 'key'], ['no_api_found', /doesn't know this access token/, 'key'], ['access_denied', /doesn't know this access token/, 'key'], ['user_not_found', /no account/, 'key'], ['user_not_allowed', /doesn't take prices from you/, 'page'],
    ['user_disabled', /switched off/, 'page'], ['screenshot_required', /wants a picture/, null], ['screenshot_length_exceeds_limit', /too large/, null], ['too_many_reports', /too many reports/, null],
    ['ptu_reports_not_allowed', /test version/, null], ['terminal_not_found', /doesn't know this shop/, null], ['no_commodities_found', /doesn't know these goods/, null], ['invalid_status_sell', /how full a shelf/, null], ['service_unavailable', /taking no prices/, null], ['something_nobody_knows', /turned this down/, null],
  ]) {
    for (const body of [{ status: code }, { status: 'error', http_code: 400, message: code }, { status: 'error', data: { error: [code] } }]) {
      answer = [code === 'too_many_reports' ? 429 : 400, body];
      const said = await m.api.sendSeen();
      assert.deepEqual([said.ok, said.sent, said.to], [false, 0, to], code);
      assert.match(said.words, words, code);
      assert.ok(said.line && !JSON.stringify(said).includes(KEY), code);
      assert.equal(m.seen().ready, 1, `${code}: it can be sent again`);
    }
  }
  assert.ok(got.every((x) => x.key === KEY));
});
test('when UEX had some of them already, part of the report may have arrived, so the next press does not send it again', async (t) => {
  const { got, share } = await site(t, () => [400, { status: 'duplicated_report' }]);
  const m = start({ net: share });
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  const [{ id }] = m.seen().visits;
  m.api.setSeenShop(id, idOf.hur);
  assert.ok(m.s.kioskPicture(id, JPG));
  const said = await m.api.sendSeen();
  assert.match(said.words, /part of this report may have arrived/);
  assert.match(said.line, /Look at your reports on UEX/);
  const [row] = m.seen().visits[0].rows;
  assert.deepEqual([row.on, !!row.maybe, row.sent, m.seen().ready, m.seen().visits[0].picture], [false, true, null, 0, true]);
  await m.api.sendSeen();
  assert.equal(got.length, 1);
});
test('when nobody knows whether it arrived, the prices are not sent again by the next press', async (t) => {
  const { got, share } = await site(t, () => [0]);
  const m = start({ net: share });
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  const [{ id }] = m.seen().visits;
  m.api.setSeenShop(id, idOf.hur);
  assert.match((await m.api.sendSeen()).words, /nobody knows whether it arrived/);
  const [row] = m.seen().visits[0].rows;
  assert.deepEqual([row.on, !!row.maybe, row.sent, m.seen().ready], [false, true, null, 0]);
  await m.api.sendSeen();
  assert.equal(got.length, 1);
  m.api.setSeen(id, row.key, { on: true });
  await m.api.sendSeen();
  assert.equal(got.length, 2, 'ticked again it goes');
});
test('two presses at once are one, and rows without a number of their own were not taken', async (t) => {
  const { got, share } = await site(t, () => [200, { status: 'ok', data: { ids_reports: ['77', null] } }]);
  const m = start({ net: share });
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4), fact(TIN, 'TIN', 'sell', 311, 7, 2)]);
  m.api.setSeenShop(m.seen().visits[0].id, idOf.hur);
  const [a, b] = await Promise.all([m.api.sendSeen(), m.api.sendSeen()]);
  assert.equal(got.length, 1);
  assert.deepEqual([a.sent, a.ok, a === b], [1, false, true]);
  assert.match(a.words, /left out 1/);
  assert.deepEqual(m.seen().visits[0].rows.map((r) => !!r.sent), [true, false]);
});

test('without the second code nothing goes out, and the helper says what is missing', async (t) => {
  const { got, share } = await site(t, taken);
  const m = start({ net: share });
  await m.api.setShareKey(KEY);
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  m.api.setSeenShop(m.seen().visits[0].id, idOf.hur);
  const said = await m.api.sendSeen();
  assert.deepEqual([said.sent, said.to, got.length, m.seen().share.app, m.seen().ready], [0, 'key', 0, false, 1]);
  assert.match(said.words, /second code/);
  await m.api.setShareToken(TOKEN);
  assert.equal((await m.api.sendSeen()).sent, 1);
});

// --- The key ---
test('the key is sealed, never shown and never said, and "Forget it" takes everything along', async (t) => {
  const said = [];
  for (const how of ['log', 'warn', 'error']) t.mock.method(console, how, (...x) => said.push(x.map(String).join(' ')));
  const { got, share } = await site(t, ({ url }) => (url === '/2.0/user/' ? [200, { status: 'ok', data: [{ username: 'somebody', is_datarunner: 1, is_datarunner_banned: 0, email: 'x@example.org' }] }] : [500, 'broken']));
  const m = start({ net: share });
  await assert.rejects(m.api.setShareKey('  '), /can't be the key/);
  await m.api.setShareKey(` ${KEY}\n`);
  await assert.rejects(m.api.setShareToken(' '), /can't be the access token/);
  await assert.rejects(m.api.setShareToken(KEY), /This is your secret key/);
  await m.api.setShareToken('x'.repeat(900)); // some tokens are long
  await assert.rejects(m.api.setShareToken('x'.repeat(5000)), /can't be the access token/);
  const set = await m.api.setShareToken(` Bearer ${TOKEN}\n`);
  const all = (x) => JSON.stringify(x);
  const checked = await m.api.checkShare();
  assert.deepEqual([set.set, checked.who.state, checked.who.name], [true, 'yes', 'somebody']);
  assert.ok(got[0].method === 'GET' && got[0].url === '/2.0/user/' && got[0].key === KEY);
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  m.api.setSeenShop(m.seen().visits[0].id, idOf.hur);
  assert.ok(m.s.kioskPicture(m.seen().visits[0].id, JPG));
  const outs = [set, checked, await m.api.sendSeen(), m.seen(), m.api.saved(), m.api.boot(), said];
  assert.ok(!outs.some((x) => [KEY, TOKEN, 'example.org'].some((word) => all(x).includes(word))));
  const files = fs.readdirSync(m.dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => fs.readFileSync(path.join(f.parentPath, f.name), 'latin1'));
  assert.ok(!files.some((x) => x.includes(KEY) || x.includes(TOKEN)));
  await m.api.forgetShare();
  assert.deepEqual([m.seen().share, m.api.seenPicture(m.seen().visits[0].id), fs.readdirSync(m.dir).filter((f) => /uex|kiosk/.test(f))], [{ set: false, app: false, kept: true, who: null }, null, []]);
  assert.equal(m.seen().visits.length, 1, 'the prices stay');
});
test('"Check my codes" says in plain words what is missing', async (t) => {
  let answer;
  const { share } = await site(t, () => answer);
  const m = start({ net: share });
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  const check = async (status, body) => { answer = [status, body]; const { who } = await m.api.checkShare(); return [who.state, who.words]; };
  assert.deepEqual(await check(200, { status: 'ok', data: { is_datarunner: 0 } }), ['wait', "UEX hasn't accepted you as a reporter yet"]);
  assert.deepEqual(await check(200, { status: 'ok', data: { is_datarunner: 1, is_datarunner_banned: 1 } }), ['no', 'UEX has stopped taking prices from you']);
  assert.deepEqual(await check(200, { status: 'ok', data: {} }), ['odd', 'UEX knows this key']);
  assert.deepEqual(await check(400, { status: 'invalid_secret_key' }), ['no', "UEX doesn't know this key."]);
  assert.deepEqual(await check(403, { status: 'access_denied', message: 'Invalid bearer token.' }), ['token', "UEX doesn't know this access token."]);
  await m.api.setShareToken(`${TOKEN}s`); assert.equal(m.seen().share.who, null, 'a new one is another question');
  assert.deepEqual(await check(200, '<html>'), ['away', 'UEX said something the helper does not understand']);
  assert.deepEqual(await check(0), ['away', 'UEX gave no answer']);
});
test('the real door leads to UEX alone, over a safe line, and follows nobody elsewhere', async () => {
  assert.equal(SITE, 'https://api.uexcorp.uk/2.0');
  const asked = [];
  const uex = createUex({ fetch: async (url, o) => { asked.push([url, o]); throw Object.assign(new TypeError(`no ${KEY}`), { cause: { code: 'ENOTFOUND' } }); } });
  assert.deepEqual([await uex.user(KEY), await uex.submit(KEY, TOKEN, { a: 1 })], Array(2).fill({ ok: false, code: 'offline', reached: false }));
  assert.deepEqual(asked.map(([url, o]) => [url, o.method, o.redirect]), [['https://api.uexcorp.uk/2.0/user/', 'GET', 'error'], ['https://api.uexcorp.uk/2.0/data_submit', 'POST', 'error']]);
  assert.deepEqual(asked.map(([, o]) => o.headers.Authorization), [undefined, `Bearer ${TOKEN}`]);
  assert.ok(asked.every(([url, o]) => !url.includes(TOKEN) && !(o.body ?? '').includes(TOKEN)));
  assert.ok(asked.every(([url, o]) => !url.includes(KEY) && !(o.body ?? '').includes(KEY) && o.headers['secret-key'] === KEY));
});

// --- The picture ---
test('a picture is kept only while sharing is set up, the last one of each kiosk, for a day, and goes with the report', async (t) => {
  const { got, share } = await site(t, taken);
  const m = start({ net: share });
  const files = () => fs.readdirSync(m.dir).filter((f) => /^kiosk/.test(f));
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  const id = m.seen().visits[0].id;
  assert.deepEqual([m.s.wantsPicture(), m.s.kioskPicture(id, JPG), files()], [false, false, []]);
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  assert.equal(m.s.wantsPicture(), true);
  assert.deepEqual([m.s.kioskPicture(id, 'bm90IGEganBn'), m.s.kioskPicture(12345, JPG), files().length], [false, false, 0]);
  m.s.kioskPicture(id, JPG); m.clock.at += 5; m.s.kioskPicture(id, JPG);
  assert.equal(files().length, 1);
  assert.deepEqual(m.api.seenPicture(id), { id, at: m.clock.at, jpg: JPG });
  m.clock.at += DAY;
  assert.deepEqual([m.api.seenPicture(id), files()], [null, []]);
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  const next = m.seen().visits[0].id;
  m.s.kioskPicture(next, JPG);
  m.api.removeSeenPicture(next);
  assert.deepEqual([m.seen().visits[0].picture, files()], [false, []], 'left out');
  m.s.kioskPicture(next, JPG);
  m.api.setSeenShop(next, idOf.hur);
  await m.api.sendSeen();
  assert.deepEqual([got.at(-1).body.screenshot === JPG, files()], [true, []]);
});

/** Looks at so many kiosks, one every ten minutes, each with a picture that says which one it was. → the ids, the first one first. */
function tour(m, n) {
  return Array.from({ length: n }, (_, i) => {
    m.clock.at += 10 * MIN;
    const id = look(m, [fact(i % 2 ? TIN : GOLD, 'x', 'sell', 1000 + i, 5)]);
    assert.ok(m.s.kioskPicture(id, jpgOf(i)));
    return id;
  });
}
const jpgOf = (i) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, i)]).toString('base64');
const onDisk = (m) => fs.readdirSync(m.dir).filter((f) => /^kiosk/.test(f)).map((f) => Number(f.split('-')[1])).sort((a, b) => a - b);
test('several shops go with one press, each with its own picture and no other', async (t) => {
  let answer = taken;
  const { got, share } = await site(t, (req, n) => answer(req, n));
  const m = start({ net: share });
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  const [a, b, c, d] = tour(m, 4);
  assert.deepEqual(m.seen().visits.map((v) => [v.id, v.picture]), [d, c, b, a].map((id) => [id, true]));
  assert.deepEqual([a, b, c, d].map((id) => m.api.seenPicture(id).jpg), [0, 1, 2, 3].map(jpgOf));
  m.api.removeSeenPicture(b);
  assert.deepEqual([m.api.seenPicture(b), onDisk(m)], [null, [a, c, d]], 'left out by itself');
  [[a, 'arc'], [b, 'hur'], [c, 'ruin']].forEach(([id, key]) => m.api.setSeenShop(id, idOf[key]));
  answer = (req, n) => (req.body.id_terminal === idOf.ruin ? [400, { status: 'service_unavailable' }] : taken(req, n));
  await m.api.sendSeen();
  answer = taken;
  await m.api.sendSeen();
  const by = new Map(got.map(({ body }) => [body.id_terminal, body.screenshot]));
  assert.deepEqual([by.get(idOf.arc), by.get(idOf.hur), by.get(idOf.ruin)], [jpgOf(0), undefined, jpgOf(2)]);
  assert.deepEqual(onDisk(m), [d], 'what was sent needs none any more');
});
test('the pictures of the 12 newest visits are kept, and each goes with its visit', async () => {
  const m = start();
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  const ids = tour(m, 14);
  assert.deepEqual(onDisk(m), ids.slice(2));
  m.api.removeSeen(ids[5]);
  assert.deepEqual(onDisk(m), ids.slice(2).filter((id) => id !== ids[5]), 'deleted with the prices');
  m.clock.at = ids[8] + DAY + 1;
  m.seen();
  assert.deepEqual(onDisk(m), ids.slice(9), 'a day each');
  await m.api.forgetShare();
  assert.deepEqual(onDisk(m), []);
});
test('while the visit still has prices to send, its picture stays for them', async (t) => {
  const { share } = await site(t, () => [200, { status: 'ok', data: { ids_reports: ['77', null] } }]);
  const m = start({ net: share });
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  const id = look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4), fact(TIN, 'TIN', 'sell', 311, 7, 2)]);
  m.s.kioskPicture(id, JPG);
  m.api.setSeenShop(id, idOf.hur);
  await m.api.sendSeen();
  assert.deepEqual(onDisk(m), [id]);
});
test('pictures that belong to no visit are gone after the start', async () => {
  const m = start();
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  const [id] = tour(m, 1);
  const file = (name) => fs.writeFileSync(path.join(m.dir, name), 'x');
  file(`kiosk-999-${m.clock.at}.jpg`); file(`kiosk-${id}-${m.clock.at}.jpg.tmp`); file('kiosk-mine.jpg');
  createService({ dir: m.dir, now: () => m.clock.at, lock: LOCK, net: { refresh: async () => [] } });
  for (let i = 0; i < 100 && fs.readdirSync(m.dir).filter((f) => /^kiosk/.test(f)).length > 2; i++) await new Promise((r) => { setTimeout(r, 5); });
  assert.deepEqual(fs.readdirSync(m.dir).filter((f) => /^kiosk/.test(f)).sort(), [`kiosk-${id}-${m.clock.at}.jpg`, 'kiosk-mine.jpg'].sort(), 'what the helper did not write stays');
});

// --- What is saved ---
test('the prices, the key and the places of the game can each be deleted alone', async () => {
  const m = start();
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN);
  await m.line.at('Stanton', 'Hurston', 'HUR-L1 Green Glade Station');
  look(m, [fact(GOLD, 'GOLD', 'sell', 2600, 400, 4)]);
  const count = (kind) => m.api.saved().find((r) => r.kind === kind).count;
  assert.deepEqual([count('seen'), count('share')], [1, 1]);
  await m.api.forget('told');
  assert.deepEqual([count('seen'), m.seen().visits[0].own, offers(m).some((o) => o.sight)], [1, null, false]);
  assert.doesNotMatch(fs.readFileSync(path.join(m.dir, 'seen.json'), 'utf8'), /game/);
  await m.api.forget('share');
  assert.deepEqual([count('share'), m.seen().share.set], [0, false]);
  await m.api.forget('seen');
  assert.deepEqual([count('seen'), fs.existsSync(path.join(m.dir, 'seen.json')), m.seen().visits], [0, false, []]);
});
test('a damaged file starts anew, and rows in it that make no sense are left out', (t) => {
  t.mock.method(console, 'error', () => {});
  const m = start();
  const open = (text) => { fs.writeFileSync(path.join(m.dir, 'seen.json'), text); return createService({ dir: m.dir, now: () => NOW, lock: LOCK, net: { refresh: async () => [] } }).api.seen().visits; };
  assert.deepEqual(open('{"visits": [{'), []);
  const good = { id: GOLD, name: 'Gold', side: 'sell', price: 5, scu: 1, status: 2, at: NOW };
  assert.deepEqual(open(JSON.stringify({ visits: [null, { id: 1, last: NOW, where: { terminalId: 203, by: 'somebody' }, shop: 'x', rows: [good, { ...good, id: TIN, price: 1.5 }, 7] }] })).map((v) => [v.own, v.shop, v.rows.length]), [[null, null, 1]]);
});
