'use strict';
// A service with somebody at play: a small market with gold and tin beside the usual goods, a stand-in for the line to the game, and what one says over it.
const fs = require('node:fs');
const path = require('node:path');
const { createService } = require('../src/service');
const { createStore } = require('../src/data/store');
const { world, mission } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');
const temp = require('./temp.cjs');

const SEC = 1000;
const HAUL = '2598694a-6283-4800-bd13-a921dba84526';
const LOCK = { ready: async () => true, seal: async (text) => Buffer.from(text), open: async (sealed) => ({ text: sealed.toString(), stale: false }) };
const at = (...names) => ({ path: names.map((name) => ({ id: `Record_${name}`, name })), law: null });
const PLACE = { shop: at('Stanton', 'Hurston', "Samson & Son's"), hurston: at('Stanton', 'Hurston'), area18: at('Stanton', 'ArcCorp', 'Area18'), space: at('Stanton') };
const job = (more = {}) => ({ revision: 7, details: { id: HAUL, title: 'Small haul', from: 'Covalex', step: null, done: 0, total: 2, endsAt: null, ...more } });

async function playing(t, { book, dir = temp(), clock = { now: NOW }, settings = {}, game = true, prices = [], net = {} } = {}) {
  const data = world();
  data.wikiMissions.push(mission(HAUL, 'Small haul', { giver: 'Covalex', faction: 'Covalex', type: 'Hauling', rewardMax: 50000 }));
  data.wikiVehicles.push(...[['u-cutlass', 'Cutlass Black', 'drak-cutlass-black', 46], ['u-titan', 'Avenger Titan', 'aegs-avenger-titan', 8]].map(([uuid, name, slug, cargo]) => ({ uuid, name, slug, maker: 'Drake', cargo, role: 'Medium Freight', shield: 2000, health: 800, status: 'flight-ready' })));
  const agricium = data.uexCommodities.find((c) => c.name === 'Agricium');
  for (const [id, name, buy, sell, from = 75, to = 12] of [[901, 'Gold', 5000, 6000], [902, 'Tin', 300, 400], ...prices]) {
    if (!data.uexCommodities.some((c) => c.name === name)) data.uexCommodities.push({ ...agricium, id, name, code: name.toUpperCase() });
    const { id: own } = data.uexCommodities.find((c) => c.name === name);
    if (buy) data.uexCommodityPrices.push({ id_commodity: own, id_terminal: from, price_buy: buy, price_sell: 0, scu_buy: 900, status_buy: 3, date_modified: Math.floor(NOW / 1000), commodity_name: name });
    if (sell) data.uexCommodityPrices.push({ id_commodity: own, id_terminal: to, price_buy: 0, price_sell: sell, scu_sell: 900, status_sell: 2, date_modified: Math.floor(NOW / 1000), commodity_name: name });
  }
  const cache = createStore(path.join(dir, 'cache'));
  for (const [name, value] of Object.entries(data)) if (name !== 'cstonePages') cache.write(name, value);
  if (book) fs.writeFileSync(path.join(dir, 'book.json'), typeof book === 'string' ? book : JSON.stringify(book));
  const line = { state: 'off' };
  const say = (state) => { if (state !== line.state) { line.state = state; line.given.onState(state); } };
  const dial = (given) => { line.given = given; return { start: () => say('calling'), retry() {}, hurry() {}, stop: () => say('off'), state: () => line.state }; };
  const s = createService({ dir, now: () => clock.now, net, lock: LOCK, dial });
  t.after(() => s.game.stop());
  const [ticks, notes] = [[], []];
  s.on('ticked', (x) => ticks.push(...x)); s.on('note', (x) => notes.push(x));
  if (game) await s.api.gameKey('made-up comet lantern');
  s.api.setSettings({ game, shipId: 'u-cutlass', scu: 46, ...settings });
  if (game) { await s.game.start(); say('open'); }
  let sequence = 0;
  const now = { money: 1000000, place: PLACE.shop, job: null, fly: null, happens: [] };
  /** `fly`: null on foot, else { landed, ship }. */
  function frame() {
    const { fly, place, happens, money, job: j } = now;
    line.given.onFrame({
      header: { sequence: ++sequence, time: clock.now }, game: { state: 'playing', mode: 'SC_Default' },
      actor: { named: true, motion: fly ? 'seat' : 'foot', role: fly ? 'pilot' : '', money, crime: 0, food: 0.8, water: 0.8, place, job: j },
      vehicle: fly && { name: fly.ship ?? 'Cutlass Black', model: { 'Avenger Titan': 'AEGS_Avenger_Titan' }[fly.ship] ?? 'DRAK_Cutlass_Black', type: 'ship', landed: fly.landed, fuel: 0.9, jumpFuel: 0.9, travel: null }, events: happens,
    });
    now.happens = [];
  }
  function play(more = {}, ms = 8 * SEC) { Object.assign(now, more); for (let i = 0; i < ms; i += 500) { clock.now += 500; frame(); } }
  /** The money changes by this much. */
  const pays = (sum, more = {}) => play({ ...more, money: now.money - sum });
  /** The mouse rests on the card of these goods at the kiosk, and the price in it is read like this. */
  const look = (id, price, { own = true } = {}) => s.lookedAt({ id, score: 1, box: { x: 100, y: 100, w: 500, h: 160, own } }, [{ text: 'SOMETHING', x: 120, y: 110, w: 100, h: 20 }, ...(price ? [{ text: price, x: 450, y: 150, w: 110, h: 16 }] : []), { text: '9,000/SCU', x: 450, y: 400, w: 110, h: 16 }]);
  if (game) play();
  return { dir, s, a: s.api, clock, play, pays, look, ticks, notes, say, now, wait: (ms) => { clock.now += ms; }, saved: () => JSON.parse(fs.readFileSync(path.join(dir, 'book.json'), 'utf8')) };
}
module.exports = { playing, PLACE, HAUL, job, RUN: 'commodity|agricium:75:12', AGRICIUM: 'commodity|agricium', GOLD: 'commodity|gold', TIN: 'commodity|tin', SEC, MIN: 60 * SEC };
