'use strict';
// Hauling jobs that go the same way as a trade run or a trade loop: where a job begins and ends as far as the data says it, how well that fits the stops of the route, and what is left of its pay once its boxes have taken the place of cargo.
// Nobody but the game knows the exact places of most jobs before they are accepted. So each fit has a level, and a job of which nothing is known but its star system never counts as more than that.
const { nameOf, earnings, cleanText } = require('./missions');
const { boxOf } = require('./jobs');
const { short } = require('./worth');

const STARS = new Set(['Stanton', 'Pyro', 'Nyx']);
const BOARD = 'Nyx I'; // where all boards hang, as in jobs.js
/** Who looks for something lost has to find it first, at a wreck or a camp nobody can name, and some goods lie behind a fight. Neither can be done in passing. */
const NO_ERRAND = /Recover|BlackBox|CampsiteTake|_(?:PAF|OLP|ASD)_|UnderAttack/i;
const isErrand = (m) => m.type === 'Hauling' && !NO_ERRAND.test(m.debug ?? '');

// --- Where a job goes ---
const PLANETS = { Stanton1: 'Hurston', Stanton2: 'Crusader', Stanton3: 'ArcCorp', Stanton4: 'microTech', Pyro1: 'Pyro I', Pyro2: 'Monox', Pyro3: 'Bloom', Pyro4: 'Pyro IV', Pyro5: 'Pyro V', Pyro6: 'Terminus' }; // as in dump.js
const BODIES = new Set([...Object.values(PLANETS), BOARD]);
const REGIONS = { A: ['Pyro I', 'Monox'], B: ['Bloom'], C: ['Pyro IV', 'Pyro V'], D: ['Terminus'] };
const PORTS = { 'Teasa Spaceport': 'Lorville', 'August Dunlow Spaceport': 'Orison', 'Riker Memorial Spaceport': 'Area 18', 'New Babbage Interstellar Spaceport': 'New Babbage' }; // what a briefing calls the city it belongs to
const KINDS = new Set(['City', 'Station', 'Outpost']);
const LEAST = 5; // letters. A shorter name may be a word of the sentence
const plain = (text) => String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const BLANK = '\\((?:location|pickup|drop-off|target)\\)';
/** Makes the function that finds the places in a briefing, each with what the text says of it: { name, place, role }. `role` is 'from', 'to' or null, and a blank that the game fills in has no place. */
function createReader(places) {
  const by = new Map();
  for (const p of places) if (KINDS.has(p.kind)) for (const name of new Set([p.name, short(p.name), p.name.replace(/\s*\([^)]*\)$/, '')])) if (name.length >= LEAST) by.set(name, [...(by.get(name) ?? []), p]); // the gates say in brackets in which star system they stand
  for (const [port, city] of Object.entries(PORTS)) if (by.has(city) && !by.has(port)) by.set(port, by.get(city));
  const names = [...by.keys()].sort((a, b) => b.length - a.length).map(escape);
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...names, BLANK].join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  const code = places.filter((p) => KINDS.has(p.kind)).map((p) => ({ key: plain(p.name), p }));
  /** Only a name that one place alone has there is known: two star systems have a gate of the same name. */
  const only = (list, systems) => { const some = list.filter((p) => !systems.length || systems.includes(p.system)); return some.length === 1 ? some[0] : null; };
  return {
    read(text, systems = []) {
      const said = cleanText(text).replace(/\b(?:a|the)? ?freight elevators? (?:at|in) /gi, '@ ');
      return [...said.matchAll(re)].map((hit) => ({ name: hit[0], place: hit[0].startsWith('(') ? null : only(by.get(hit[0]), systems), role: roleOf(said.slice(0, hit.index)) })).filter((x) => x.place || x.name.startsWith('('));
    },
    /** The place in the code name of a job that stays at one: "ChawlasBeach" is Chawla's Beach, and "Megumi" is Megumi Refueling. */
    byCode(word, systems = []) { const key = plain(word); return key.length < LEAST ? null : only(code.filter((x) => x.key === key).map((x) => x.p), systems) ?? only(code.filter((x) => x.key.startsWith(key)).map((x) => x.p), systems); },
  };
}
const HEADS = [[/PICK[ -]?UP(?: LOCATIONS?)?(?: \(ANY ORDER\))?/g, 'from'], [/DROP[ -]?OFF(?: LOCATIONS?)?(?: \(ANY ORDER\))?/g, 'to']];
const WAYS = { from: 'from', at: 'from', inside: 'from', to: 'to', into: 'to' };
/** What the words before a name say of it: goods lie at a place, or are taken to it. A list under a heading counts by the heading, up to the first empty line that no list goes on after. */
function roleOf(before) {
  const [line] = /[^\n]*$/.exec(before);
  if (/^\s*[-•*]? ?@ $/.test(line)) { // a line of its own in a list
    const [last] = HEADS.map(([re, role]) => ({ role, at: [...before.matchAll(re)].at(-1)?.index ?? -1 })).sort((a, b) => b.at - a.at);
    return last.at >= 0 ? last.role : null;
  }
  const said = line.split(/(?<=[.!?])\s/).at(-1).replace(/@ /g, '');
  if (/\b(?:head|go) to\s*$/i.test(said)) return 'from'; // "head to Orison and take what you find there"
  const word = [...said.matchAll(/\b(from|at|inside|to|into)\b/gi)].at(-1)?.[1].toLowerCase();
  return WAYS[word] ?? null;
}

const CODE = /_((?:Stanton[1-4]|Pyro[1-6]))[a-z]?(?:_|$)/;
/** The planet that stands in the code name of a job. Its goods stay around it. */
const planetIn = (m) => PLANETS[CODE.exec(m.debug ?? '')?.[1]] ?? null;
const none = () => ({ places: [], open: true });
/**
 * Where a job goes, as far as its data says it: `from` and `to` are { places, open }, `open` as long as the game keeps one of them to itself, `at` the one place it doesn't leave, `planets` those that its code name says (`own`) or where it is on offer,
 * `leaves` is true when it goes on to another star system, and `systems` are those it is on offer in. Some hauls stand for many: `some` is { all, by: Map of planet -> how many of them stay around it }, by the code names of these (`kin`).
 * `exact` says how much that is: 'place', 'planet', 'some', 'system' or 'nothing'.
 */
function seatOf(m, { read, byCode }, kin = []) {
  const systems = m.systems ?? []; const one = !m.versions; const debug = one ? m.debug ?? '' : ''; // one that stands for many says nothing about the others by its own name
  const leaves = /_Interstellar/i.test(m.debug ?? '');
  const local = /^(?:CFP|HH|RR)_Pyro_(\w+?)_Local_/.exec(debug); const at = (local && byCode(local[1], systems)) || null;
  const found = !one || at ? [] : read(m.description, leaves ? [] : systems);
  const side = (role) => { const all = found.filter((x) => x.role === role); return all.length ? { places: [...new Set(all.map((x) => x.place).filter(Boolean))], open: all.some((x) => !x.place) } : none(); };
  const own = one ? planetIn(m) : null; const regions = [...debug.matchAll(/_(?:To)?Region([A-D])(?=_|$)/g)].map((x) => REGIONS[x[1]]);
  const offered = (m.board ? [BOARD] : m.places ?? []).filter((name) => BODIES.has(name));
  const planets = own ? [own] : !one ? [] : offered.length ? offered : regions[0] ?? [];
  const all = one ? [] : [m, ...kin]; const by = new Map(); for (const x of all) { const p = planetIn(x); if (p) by.set(p, (by.get(p) ?? 0) + 1); }
  const seat = { from: side('from'), to: side('to'), at, planets, own: !!own && !leaves, some: by.size && kin.length ? { all: all.length, by } : null, leaves, systems };
  const named = !!at || seat.from.places.length > 0 || seat.to.places.length > 0;
  return { ...seat, exact: named ? 'place' : planets.length ? 'planet' : seat.some ? 'some' : systems.length ? 'system' : 'nothing' };
}

// --- What it brings along ---
/** How much room a job wants: { min, max } in SCU, or null when nobody says it, and `boxes`, how many it has where only those are counted. `most`: worked out from the largest box, so it can be less. */
function loadOf(m) {
  if (m.versions) return { min: m.versions.scuMin, max: m.versions.scuMax, boxes: null, most: false };
  const goods = m.hauling ?? []; const top = (h) => h.max_amount ?? h.min_amount ?? null;
  if (!goods.length || goods.some((h) => !(top(h) > 0))) return { min: null, max: null, boxes: null, most: false };
  if (goods.every((h) => h.unit === 'SCU')) return { min: goods.reduce((n, h) => n + (h.min_amount || top(h)), 0), max: goods.reduce((n, h) => n + top(h), 0), boxes: null, most: false };
  if (goods.some((h) => h.unit)) return { min: null, max: null, boxes: null, most: false };
  const boxes = goods.reduce((n, h) => n + top(h), 0); const small = Number(/(?<![\d.])0?(\.\d+) SCU/.exec(m.description ?? '')?.[1]) || null; const size = small ?? boxOf(m);
  return { min: size && boxes * size, max: size && boxes * size, boxes, most: !!size };
}

// --- How well it fits ---
const LEVELS = { both: 5, stop: 4, planet: 3, some: 2, system: 1 }; // from the best on
/**
 * How well a job fits a route: { level, begin, end, near, planet, own, some }, or { away: true } when what is known of it leads somewhere else or back. `stops` are { place, system, planet } in the order they are flown to, and a loop goes `round` and round.
 * both: it begins and ends at stops, in this order. stop: one end is a stop, and the other one only the game knows. planet: it stays around the planet of a stop, begins near it, or is on offer there. some: so do some of its many versions. system: nobody knows more than the star system.
 * `begin` and `end` are the numbers of the stops where that is known, `near` the place it goes by that is no stop itself.
 */
function fitOf(seat, { stops, round = false }, planetOf) {
  const systems = new Set(stops.map((s) => s.system)); const away = { away: true };
  if (!seat.systems.some((s) => systems.has(s))) return away;
  const got = (level, more = {}) => ({ level, begin: null, end: null, near: null, planet: null, own: false, some: null, ...more });
  const [from, to] = [seat.from, seat.to].map(({ places }) => (seat.at ? [seat.at] : places)); const named = [...new Set([...from, ...to])];
  if (seat.leaves && (systems.size < 2 || (!round && !named.length && !seat.systems.includes(stops[0].system)))) return away;
  /** Where on the route a place is: the stop itself, else all stops around the same planet. */
  const seen = (p) => { const i = stops.findIndex((s) => s.place === p); const planet = planetOf(p); return i >= 0 ? [i] : planet ? stops.flatMap((s, n) => (s.planet === planet && s.system === p.system ? [n] : [])) : []; };
  if (named.length) {
    const [f, t] = [from.map(seen), to.map(seen)]; if ([...f, ...t].some((x) => !x.length)) return away;
    const near = named.find((p) => !stops.some((s) => s.place === p)) ?? null; const [first, final] = [f.length ? Math.min(...f.flat()) : null, t.length ? Math.max(...t.flat()) : null];
    if (!round && !seat.at && final != null && (first == null ? final === 0 : first > final || (first === final && !near))) return away; // that is the way back
    const ends = { begin: first, end: final, near }; if (near) return got('planet', { ...ends, planet: planetOf(near), own: !!seat.at });
    return got(seat.at || (!seat.from.open && !seat.to.open) ? 'both' : 'stop', ends);
  }
  const around = (planet) => stops.findIndex((s) => s.planet === planet);
  if (seat.planets.length) { const [planet] = seat.planets.filter((p) => around(p) >= 0).sort((a, b) => around(a) - around(b)); return planet ? got('planet', { planet, own: seat.own, begin: around(planet) }) : away; }
  const [some] = [...(seat.some?.by ?? [])].filter(([p]) => around(p) >= 0).sort((a, b) => around(a[0]) - around(b[0]) || b[1] - a[1]);
  return some ? got('some', { planet: some[0], begin: around(some[0]), some: { count: some[1], all: seat.some.all } }) : got('system');
}

/**
 * What the boxes of a job cost of the cargo of the route: `free` is how much of the trade goods has to stay behind (`up`: at the most, the job may bring less), and `lost` the profit that goes with it. Null for both when nobody says how much the job brings.
 * Each leg is { scu, gain } with the profit of one SCU. Where the job is aboard is known only between two known stops. Otherwise the flight counts on which it costs the most, so that it can only get better.
 */
function roomFor(load, fit, { legs, hold, step = 1, round = false }) {
  if ((!round && fit.begin === legs.length) || (fit.level === 'both' && fit.begin === fit.end)) return { free: 0, lost: 0, up: false }; // where the run ends the hold is empty again, and what stays at one stop is done before anything is loaded
  if (load.max == null) return { free: null, lost: null, up: false };
  const max = Math.min(load.max, hold);
  const sure = fit.level === 'both'; const aboard = !sure ? legs : legs.filter((_, i) => (fit.begin < fit.end ? i >= fit.begin && i < fit.end : i >= fit.begin || i < fit.end));
  const each = aboard.map((l) => { const free = Math.min(l.scu, Math.ceil(Math.max(0, max - (hold - l.scu)) / step) * step); return { free, lost: Math.round(free * l.gain) }; });
  const free = Math.max(...each.map((x) => x.free));
  return { free, lost: sure ? each.reduce((n, x) => n + x.lost, 0) : Math.max(...each.map((x) => x.lost)), up: free > 0 && (load.min !== load.max || load.most || !sure) };
}

const OPEN = { yes: 0, likely: 0, ask: 1 };
const most = (a, b) => (b ?? -Infinity) - (a ?? -Infinity);
const better = (a, b) => LEVELS[b.fit.level] - LEVELS[a.fit.level] || OPEN[a.can] - OPEN[b.can] || most(a.adds, b.adds) || most(a.net, b.net) || a.m.uuid.localeCompare(b.m.uuid);
/**
 * The jobs that fit a route, the better fit first and then what they add after the cargo that has to stay behind. `route` is { stops, legs, hold, step, round }, `look` says whether the player can take a job, `ship` whether theirs can do it (`why` of jobs.js).
 * One row for each name: on the game's screen all its versions look alike. The one in the middle by what it adds stands for those that fit as well, and `like` of `versions` are as good, so nobody is promised the best of them.
 * `counts` are the names that were left out: { away, shut, big, illegal }.
 */
function alongJobs(jobs, route, { seat, planetOf, look, ship = () => ({ why: null, unknown: false }), legalOnly = false, isDone = () => false, loaded = false }) {
  const counts = { away: 0, shut: 0, big: 0, illegal: 0 }; const rows = [];
  for (const versions of Map.groupBy(jobs.filter(isErrand), nameOf).values()) {
    const left = new Set(); const fits = [];
    for (const m of versions) {
      const fit = fitOf(seat(m), route, planetOf);
      if (fit.away) { left.add('away'); continue; }
      if (legalOnly && m.illegal) { left.add('illegal'); continue; }
      const { can } = look(m) ?? {};
      if (!(can in OPEN) || (m.onceOnly && isDone(m.uuid))) { left.add('shut'); continue; }
      const load = loadOf(m); const { why = null, unknown = false } = ship(m) ?? {};
      if (why || load.min > route.hold) { left.add('big'); continue; }
      const room = roomFor(load, fit, route); if (loaded && room.free > 0) { left.add('big'); continue; } // what is aboard is paid for
      const money = earnings(m); fits.push({ m, fit, can, load, unknown, ...room, ...money, adds: money.net == null || room.lost == null ? null : money.net - room.lost }); // without its cargo nobody knows what it costs
    }
    if (!fits.length) { const why = ['illegal', 'big', 'shut', 'away'].find((k) => left.has(k)); counts[why]++; continue; }
    fits.sort(better); const [top] = fits; const alike = fits.filter((x) => x.fit.level === top.fit.level && OPEN[x.can] === OPEN[top.can] && (x.adds == null) === (top.adds == null));
    rows.push({ ...alike[Math.floor(alike.length / 2)], like: alike.length, versions: versions.length });
  }
  return { rows: rows.sort(better), counts };
}

module.exports = { isErrand, createReader, planetIn, seatOf, loadOf, fitOf, roomFor, alongJobs, LEVELS };
