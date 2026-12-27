'use strict';
// The real service for pictures and tests of pages: on saved data that is never changed, at the time it was taken, without internet, and with a game that this file plays. Nothing is ever connected to.
//   const { service, now, close } = await stage({ data: '<folder with cache, details, book.json, settings.json>', dir: '<empty folder of its own>', who: 'sample', game: 'playing' });
// who:   'sample' the notebook and settings of the folder, 'new' somebody who has told nothing yet
// game:  'off' never connected; 'playing', 'rough', 'menu', 'loading', 'other', 'soon'; 'key', 'calling', 'away', 'asleep', 'wrong', 'unset', 'odd': the states of gamestates.cjs; 'later': it was connected ten hours ago
// guided: true or false turns Guide me on or off, as its switch does; without it it stays off for the sample player, and nobody was asked yet for somebody new. The sample player then stands at step 14 of 50, "Start up and leave the hangar", as somebody who has just started and lives in Area 18
// settings: anything of settings.js, over what is saved
// lists: 'here'; 'down' the sites do not answer, what was saved counts; 'coming' nothing is saved and it is on its way; 'lost' nothing is saved and nothing comes
const fs = require('node:fs');
const path = require('node:path');
const light = require('./light.cjs');

const SAMPLE = 1798099373644; // 24 December 2026, 12:02 AM on the player's clock: the moment the sample data was taken
const SEC = 1000; const MIN = 60 * SEC; const HOUR = 60 * MIN;
const LOCK = { ready: async () => true, seal: async (text) => Buffer.from([...text].reverse().join('')), open: async (sealed) => ({ text: [...sealed.toString()].reverse().join(''), stale: false }) };
const KEY = 'made-up comet lantern'; // no real one, and it goes nowhere
const HAUL = '0466b429-89a3-4d4b-a298-d1870092d0e1'; // a job of the sample data that this player may take, "Junior Rank - Direct Small Cargo Haul"

const at = (...names) => ({ path: names.map((name) => ({ id: `Record_${name}`, name })), law: null });
const ship = (name, model, more) => ({ name, model, type: 'ship', landed: null, fuel: 0.9, jumpFuel: 0.9, travel: null, ...more });
const job = (title, endsAt, more) => ({ revision: 7, details: { id: '', title, from: '', step: null, done: 0, total: 0, endsAt, ...more } });
const PILOT = { motion: 'seat', role: 'pilot' };

/** Every file of a folder as a second name of the same file: quick, and safe, because the store never writes into a file, it puts a new one in its place. */
function link(from, to) {
  fs.mkdirSync(to, { recursive: true });
  if (fs.existsSync(from)) for (const f of fs.readdirSync(from)) try { fs.linkSync(path.join(from, f), path.join(to, f)); } catch { fs.copyFileSync(path.join(from, f), path.join(to, f)); }
}

const offline = async () => ({ ok: false, code: 'offline', reached: false }); // UEX, which no test may ever reach
async function stage({ data, dir, who = 'sample', game = 'off', lists = 'here', guided = null, settings = {}, time = SAMPLE, share = { user: offline, submit: offline } }) {
  fs.mkdirSync(dir, { recursive: true }); require('./room.cjs').sit(); require('./shelf.cjs'); // not too many of us at once, and the lists only once for all services of this process
  const { createService } = require('../../src/service');
  if (lists === 'here' || lists === 'down') for (const name of ['cache', 'details', 'history']) if (name !== 'history' || fs.existsSync(path.join(data, name))) link(path.join(data, name), path.join(dir, name));
  if (who === 'sample') for (const name of ['book.json', 'settings.json', 'seen.json']) if (fs.existsSync(path.join(data, name))) fs.copyFileSync(path.join(data, name), path.join(dir, name));
  if (who === 'sample') { const file = path.join(dir, 'book.json'); if (fs.existsSync(file)) { const book = JSON.parse(fs.readFileSync(file, 'utf8')); const seen = new Set(); book.timers = (book.timers ?? []).filter((t) => !seen.has(t.text) && seen.add(t.text)); fs.writeFileSync(file, JSON.stringify(book)); } } // the sample holds its two timers twice
  let off = null; let still = time - 10 * SEC; // stands still while the game is played up to the moment, and runs from there
  const now = () => (off === null ? still : Date.now() + off);
  const down = async () => { throw new Error('site is down'); };
  const refresh = lists === 'coming' ? () => new Promise(() => {}) : async (store, { sources = require('../../src/data/sources').SOURCES } = {}) => (lists === 'here' ? [] : sources.map((s) => ({ name: s.name, ok: false, error: 'The site does not answer.' })));
  const line = { state: 'off' };
  const say = (name) => { if (name !== line.state) { line.state = name; line.given.onState(name); } };
  const dial = (given) => { line.given = given; return { start() { if (line.state === 'off') say(given.key() ? 'calling' : 'key'); }, retry() {}, hurry() {}, stop: () => say('off'), state: () => line.state }; };
  const service = createService({ dir, now, net: { wikiDetail: down, fetchCstonePage: down, fetchGuide: down, fetchStatus: down, pricePast: down, refresh, share }, lock: LOCK, dial }); require('./shelf.cjs').harden();
  const { api } = service; const states = require('../gamestates.cjs')(time);
  if (!states[game] && game !== 'later') throw new Error(`There is no state "${game}". There are: later, ${Object.keys(states).join(', ')}`);
  if (Object.keys(settings).length) api.setSettings(settings);
  if (guided !== null || who === 'sample') api.coachSet({ on: !!guided, asked: true, ...(guided && who === 'sample' && { level: 'new', home: 'Area 18' }) });
  if (guided && who === 'sample') api.coachJump('take-off');
  let sequence = 0; let frame = () => {}; let beat = null;
  if (game !== 'off') {
    if (game !== 'key') await api.gameKey(KEY);
    api.setSettings({ game: true, gameAsked: true });
    await service.game.start();
    const send = ({ vehicle = null, happens = [], game: how, ...actor } = {}) => line.given.onFrame({
      header: { sequence: ++sequence, time: now() }, game: { state: 'playing', mode: 'SC_Default', ...how },
      actor: { named: true, motion: 'foot', role: '', money: 214500, crime: 0, food: 0.8, water: 0.8, place: { ...at('Stanton', 'ArcCorp', 'Area18'), law: { id: 'l', name: 'ArcCorp' } }, job: null, ...actor }, vehicle, events: happens,
    });
    const play = (ms, what) => { for (let i = 0; i < ms; i += 100) { still += 100; send(typeof what === 'function' ? what() : what); } };
    if (['away', 'wrong', 'unset', 'odd'].includes(game)) say(game);
    else if (game === 'asleep') { service.game.front(true); say('away'); still += 3 * MIN; } else if (!['key', 'calling'].includes(game)) say('open');
    if (['playing', 'later'].includes(game)) {
      const ends = time + 35 * MIN; if (game === 'later') still = time - 10 * HOUR - 4 * SEC;
      const now_ = { vehicle: ship('Cutlass Black', 'DRAK_Cutlass_Black'), ...PILOT, job: job('Small cargo haul to Area18', ends, { id: HAUL, from: 'Covalex', step: 'Deliver 3/5 SCU of Agricium to Area18', done: 2, total: 5 }) };
      play(4 * SEC, now_); frame = () => send(now_);
      if (game === 'later') { say('away'); frame = () => {}; }
    } else if (game === 'rough') {
      const rough = { money: 950, water: 0.15, crime: null, place: at('Stanton', 'Crusader', 'Daymar', 'Wreck of the Persephone'), job: job('A job nobody has written down', null) }; const there = at('Stanton', 'Crusader', 'Daymar'); const arrives = time + 2 * MIN;
      still = time - 4 * MIN - 3 * SEC; play(3 * SEC, { ...rough, place: there }); send({ ...rough, place: there, happens: ['dead'] }); still = time - 6 * SEC;
      const flying = () => ({ ...rough, ...PILOT, vehicle: ship('Prototype X', 'XXXX_Prototype', { fuel: 0.6, jumpFuel: 0.1, travel: { state: 'traveling', to: { id: 'p', name: 'Port Tressler' }, seconds: Math.max(0, (arrives - now()) / SEC) } }) });
      play(6 * SEC, flying); frame = () => send(flying());
    } else {
      const how = { loading: { game: { state: 'loading' } }, menu: { game: { state: 'menu' } }, other: { game: { mode: 'EA_FreeFlight' }, place: null }, soon: { named: false, place: null } }[game];
      if (how) { send(how); still += 3 * SEC; send(how); frame = () => send(how); }
    }
  }
  off = time - Date.now();
  if (game !== 'off') { beat = setInterval(() => frame(), SEC); beat.unref?.(); }
  if (lists !== 'here') { const asked = service.api.refresh(); if (lists !== 'coming') await asked; else asked.catch(() => {}); }
  return { service, api: new Proxy(api, { get(all, name) { light(); return all[name]; } }), now, states, line, close() { clearInterval(beat); try { service.game.stop(); } catch { /* it never ran */ } } };
}
module.exports = { stage, SAMPLE };
