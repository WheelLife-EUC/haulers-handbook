'use strict';
// The shop the screen gives away: when it is filled in, when the player is asked, and what then goes to UEX. What the game tells about the place plays no part in it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { market, price, gear, AT, idOf, NOW, TERMINALS } = require('./market.cjs');

const WAIT = 20000;
const [KEY, TOKEN] = ['made-up-kettle-of-soup', 'made-up-lamp-of-tin']; // no real ones
const LOCK = { ready: async () => true, seal: async (text) => Buffer.from([...text].reverse().join('')), open: async (sealed) => ({ text: [...sealed.toString()].reverse().join(''), stale: false }) };
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]).toString('base64');
const [RIFLE, HELM, BOOTS, GLOVES] = ['item|plain rifle', 'item|plain helmet', 'item|plain boots', 'item|plain gloves'];
const cost = { [RIFLE]: 1100, [HELM]: 300, [BOOTS]: 200, [GLOVES]: 100 };
const fact = (id) => ({ id, name: id, price: cost[id], unsure: false, side: 'buy' });
// Three shops of one chain. All have the rifle, two the helmet, one the boots and the gloves
const CHAIN = ['tdd', 'arc', 'hur'];
const things = () => [...CHAIN.map((k) => gear('Plain Rifle', k, { buy: 1100, days: 4 })), ...['arc', 'hur'].map((k) => gear('Plain Helmet', k, { buy: 300, days: 4 })), gear('Plain Boots', 'hur', { buy: 200, days: 4 }), gear('Plain Gloves', 'hur', { buy: 100, days: 4 })];
const NAMED = TERMINALS.map((t) => (CHAIN.includes(t.key) ? { ...t, displayname: 'Center Mass' } : t));
async function start(t, { on = true } = {}) {
  const clock = { at: NOW }; const sent = []; const notes = [];
  const share = { user: async () => ({ ok: true, data: {} }), submit: async (key, token, body) => { sent.push(body); return { ok: true, data: { ids_reports: body.prices.map((_, i) => String(i + 1)) } }; } };
  const m = market({ prices: [price('Gold', 'hur', { sell: 1300, room: 900, days: 4 })], things: things(), more: { uexTerminals: NAMED }, now: () => clock.at, lock: LOCK, net: { share } });
  await m.api.setShareKey(KEY); await m.api.setShareToken(TOKEN); m.api.setSettings({ autoSend: on }); m.s.on?.('note', (text) => notes.push(text));
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => { setImmediate(r); }); };
  const wait = async (ms = WAIT) => { clock.at += ms; t.mock.timers.tick(ms); await settle(); };
  const look = (ids, lines = [], { began = clock.at, picture = true } = {}) => { const id = m.s.takeShop(ids.map(fact), { began, lines: lines.map((text) => ({ text })) }); if (picture) m.s.kioskPicture(id, JPG); clock.at += 1; return id; };
  const visit = (id) => m.api.seen().visits.find((v) => v.id === id);
  return { ...m, clock, sent, notes, wait, settle, look, visit };
}
const is = (v) => [v.shop?.id ?? null, v.filled];

test('a name that only one shop has fills it in', async (t) => {
  const m = await start(t, { on: false });
  assert.deepEqual(is(m.visit(m.look([RIFLE], ['ADMIN - ARC-L1']))), [idOf.arc, true]);
  assert.deepEqual(is(m.visit(m.look([BOOTS, GLOVES], ['Admin - ARC-L1']))), [null, false], 'but not where that shop has nothing of what was seen');
});
test('a name that several shops have fills one in only when all the others lack two of the things', async (t) => {
  const m = await start(t, { on: false }); const name = ['CENTER MASS'];
  assert.deepEqual(is(m.visit(m.look([RIFLE], name))), [null, false]);
  assert.deepEqual(is(m.visit(m.look([RIFLE, BOOTS], name))), [null, false], 'one thing may just be missing in the reports');
  assert.deepEqual(is(m.visit(m.look([BOOTS, GLOVES], name))), [idOf.hur, true]);
  assert.deepEqual(is(m.visit(m.look([BOOTS, GLOVES]))), [null, false], 'no name, no shop: the goods alone prove nothing');
});
test('two names on the screen leave the shop that has both', async (t) => {
  const m = await start(t, { on: false });
  assert.deepEqual(is(m.visit(m.look([RIFLE], ['Center Mass', 'Admin - HUR-L1']))), [idOf.hur, true]);
});
test('what the game tells about the place, or the player typed as their place, fills in nothing', async (t) => {
  const m = await start(t); m.api.setSettings({ at: { place: AT.hur, name: 'hur', system: 'Stanton', by: 'you', seen: m.clock.at } });
  const id = m.look([RIFLE, HELM]); assert.equal(m.visit(id).own.id, idOf.hur, 'it counts for their own runs'); assert.deepEqual(is(m.visit(id)), [null, false]);
  await m.wait(); await m.wait(); assert.equal(m.sent.length, 0);
});
test('while it is open more is seen: the shop comes in as soon as it is clear, and goes again if it no longer fits', async (t) => {
  const m = await start(t, { on: false }); const began = m.clock.at;
  const id = m.look([BOOTS], ['Center Mass'], { began }); assert.deepEqual(is(m.visit(id)), [null, false]);
  assert.equal(m.look([GLOVES], ['Center Mass'], { began }), id); assert.deepEqual(is(m.visit(id)), [idOf.hur, true]);
  const other = m.clock.at; const two = m.look([RIFLE], ['Admin - ARC-L1'], { began: other }); assert.equal(m.visit(two).shop.id, idOf.arc);
  m.look([BOOTS, GLOVES], [], { began: other }); assert.deepEqual(is(m.visit(two)), [null, false]);
});
test('what the player says always wins, also over what is read later', async (t) => {
  const m = await start(t, { on: false }); const began = m.clock.at;
  const id = m.look([BOOTS, GLOVES], ['Center Mass'], { began }); m.api.setSeenShop(id, idOf.arc); m.look([RIFLE], ['Admin - HUR-L1'], { began });
  assert.deepEqual(is(m.visit(id)), [idOf.arc, false]);
  m.api.setSeenShop(id, null); m.look([HELM], ['Admin - HUR-L1'], { began }); assert.deepEqual(is(m.visit(id)), [null, false]);
});
test('a filled-in shop goes to UEX only after a word over the game and a full wait after it, all prices together', async (t) => {
  const m = await start(t); const began = m.clock.at;
  const id = m.look([BOOTS, GLOVES], ['Center Mass'], { began }); assert.equal(m.visit(id).goes, 2);
  await m.wait(15000); m.look([HELM], ['Center Mass'], { began }); assert.equal(m.visit(id).goes, 3);
  await m.wait(15000); assert.equal(m.notes.length, 0, 'not while they still look around');
  await m.wait(5000); assert.equal(m.notes.length, 1); assert.match(m.notes[0], /^3 prices go to UEX in 20 seconds, from .*HUR-L1/); assert.equal(m.sent.length, 0);
  await m.wait(WAIT - 1); assert.equal(m.sent.length, 0); await m.wait(1);
  assert.equal(m.sent.length, 1); assert.deepEqual([m.sent[0].id_terminal, m.sent[0].prices.length, m.sent[0].screenshot], [idOf.hur, 3, JPG]);
  await m.wait(); await m.wait(); assert.equal(m.sent.length, 1);
});
test('a stop holds, also when they go on looking at the same shop', async (t) => {
  for (const [name, stop] of [['stop', (m, id) => m.api.waitSeen(id, false)], ['picture', (m, id) => m.api.removeSeenPicture(id)], ['switch', (m) => m.api.setSettings({ autoSend: false })]]) await t.test(name, async (t2) => {
    const m = await start(t2); const began = m.clock.at; const id = m.look([BOOTS, GLOVES], ['Center Mass'], { began }); await m.wait(); assert.equal(m.notes.length, 1);
    stop(m, id); m.look([HELM], ['Center Mass'], { began }); await m.wait(); await m.wait(); await m.wait(); assert.equal(m.sent.length, 0); assert.equal(m.visit(id).goes, null);
  });
});
test('with the switch off a filled-in shop waits for the press', async (t) => {
  const m = await start(t, { on: false }); m.look([BOOTS, GLOVES], ['Center Mass']); await m.wait(); await m.wait(); assert.deepEqual([m.sent.length, m.notes.length], [0, 0]);
  assert.equal((await m.api.sendSeen()).sent, 2); assert.equal(m.sent[0].id_terminal, idOf.hur);
});
test('the shops they named lately are offered, the last one first, and only those that have such things', async (t) => {
  const m = await start(t, { on: false }); const offered = (id) => m.visit(id).usual.map((s) => s.id);
  assert.deepEqual(offered(m.look([RIFLE])), []);
  m.api.setSeenShop(m.look([RIFLE]), idOf.tdd); m.api.setSeenShop(m.look([RIFLE]), idOf.arc); m.look([RIFLE], ['Admin - HUR-L1']);
  assert.deepEqual(offered(m.look([RIFLE])), [idOf.arc, idOf.tdd], 'one that was filled in was not named by them');
  assert.deepEqual(offered(m.look([BOOTS, GLOVES])), []); assert.deepEqual(offered(m.look([HELM], ['Center Mass'])), [], 'one whose name is on the screen is offered as that');
  assert.deepEqual(m.visit(m.look([HELM], ['Center Mass'])).reads.map((s) => s.id).slice(0, 2).sort(), [idOf.arc, idOf.hur].sort(), 'those that have it come first');
});
test('they outlast a restart, with who said it', async (t) => {
  const { createSights } = require('../src/data/sights'); const fs = require('node:fs'); const path = require('node:path');
  const m = await start(t, { on: false }); const id = m.look([BOOTS, GLOVES], ['Center Mass']); const hand = m.look([RIFLE]); m.api.setSeenShop(hand, idOf.tdd);
  const file = path.join(m.dir, 'seen.json'); const again = createSights({ file, now: () => m.clock.at }); assert.deepEqual([again.visit(id).filled, again.visit(hand).filled], [true, false]);
  const old = JSON.parse(fs.readFileSync(file)); for (const v of old.visits) delete v.filled; fs.writeFileSync(file, JSON.stringify(old)); const before = createSights({ file, now: () => m.clock.at });
  assert.equal(before.visit(hand).filled, false, 'in an older file every shop was named by the player');
});
