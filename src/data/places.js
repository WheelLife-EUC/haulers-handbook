'use strict';
const { norm, called, alsoCalled, glue, closeTo, decodeHtml } = require('./text');
const { keyOf, counterOf, createMap } = require('./travel');
const { wayInside, photoOf, planOf, spotsOf } = require('./inside');
const { short } = require('./worth');
const { question } = require('./search');
const { taskOf } = require('./first');

const ONLY_MAP = 'Only on the star map';
// Names on that map which are no place to go to by themselves: a clinic inside a station, a bare point in space, a claim that only a job leads to, a stage for an event.
const NO_PLACE = /\bclinic$|^(?:mining claim|distress beacon|area18 central|rsi event platform|defensecon|downded relay)\b|\bL\d(?:-[A-Z])?(?: Entrance)?$|jump point$/i;

const SERVICES = [
  ['refinery', 'Refinery', 'has_refinery'], ['trade', 'Cargo trading', 'has_trade_terminal'], ['shops', 'Shops', 'has_shops'], ['clinic', 'Clinic', 'has_clinic'],
  ['refuel', 'Refuel', 'has_refuel'], ['repair', 'Repair', 'has_repair'], ['habs', 'Habs', 'has_habitation'], ['food', 'Food', 'has_food'],
  ['freight', 'Freight elevator', 'has_freight_elevator'], ['cargo', 'Cargo center', 'has_cargo_center'], ['loading', 'Loading dock', 'has_loading_dock'], ['docking', 'Docking port', 'has_docking_port'],
  ['stolen', 'Buys stolen cargo', null], // the terminals say it, not the place
];

/** A few places are in two of the lists. The first one stays and learns what only the second one knows. */
function join(p, other) {
  p.services.push(...other.services.filter((s) => !p.services.includes(s)));
  if (p.type === p.kind) p.type = other.type;
  for (const k of ['pads', 'faction', 'wiki']) p[k] ??= other[k];
  for (const k of ['armistice', 'monitored', 'marker']) p[k] ||= other[k];
  p.hay += ` ${other.hay}`;
}

const CLOSE = 0.5; // million km. What flies this near a planet or a moon belongs to it, also where the lists don't say so
/** Says of the places that the lists leave without a planet at which one the star map has them: `around`, and `floats` because they are not on the ground. */
function settle(places, map) {
  if (!map?.places?.length) return;
  const { place } = createMap(map, places);
  const away = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const nearest = (at, body) => map.places.filter((b) => b.body === body && b.system === at.system).map((b) => [away(at, b), b]).sort((a, b) => a[0] - b[0])[0] ?? [Infinity];
  for (const p of places) {
    const at = !p.around && place(p.name, p.system);
    if (!at) continue;
    const [[far, planet], [close, moon]] = [nearest(at, 'Planet'), nearest(at, 'Moon')];
    if (Math.min(far, close) > CLOSE) continue;
    const on = close < far ? [moon.name, nearest(moon, 'Planet')[1]?.name] : [planet.name];
    Object.assign(p, { around: on.filter(Boolean).join(', '), floats: true });
    p.hay += ` ${norm(p.around)}`;
  }
}

const RULERS = { UEE: 'United Empire of Earth' }; // the lists have it under both names
/** Cities, stations, outposts and points of interest in one list, with what each one offers. */
function buildPlaces(raw) {
  const written = new Map((raw.gameMap?.places ?? []).filter((b) => b.body).map((b) => [norm(b.name), b.name])); // the lists have "MicroTech", the game "microTech"
  const places = [];
  const byRef = new Map();
  const known = new Map(); // name, surroundings and system -> place
  const take = (rows, kind, field) => {
    for (const r of rows ?? []) {
      if (!r.name || !r.is_available_live || r.is_decommissioned) continue;
      const on = [r.moon_name, r.planet_name].filter(Boolean);
      const [lies, ruler] = [on.join(', ') || r.orbit_name || '', decodeHtml(r.faction_name || r.jurisdiction_name || '')];
      const p = {
        id: `${field}:${r.id}`, name: called(r.name), kind, type: r.subtype && r.subtype !== r.type ? r.subtype : r.type || kind, system: r.star_system_name || '',
        around: on.map((x) => written.get(norm(x)) ?? x).join(', ') || (keyOf(lies) === keyOf(r.name) ? '' : lies), // what flies free is its own orbit
        services: SERVICES.filter(([, , flag]) => r[flag]).map(([key]) => key), pads: r.pad_types || null, armistice: !!r.is_armistice, monitored: !!r.is_monitored, marker: !!r.has_quantum_marker,
        faction: RULERS[ruler] ?? (ruler || null), fuel: null, shops: [], desks: [], spots: [], plan: planOf(called(r.name)), wiki: r.wiki || null, hay: '',
      };
      p.hay = norm([p.name, r.name, ...alsoCalled(p.name), r.nickname, r.code, lies, p.system, kind, r.type, r.subtype, ruler, p.faction !== ruler && p.faction].filter(Boolean).join(' '));
      const key = [p.name, lies, p.system].join('|'); // as data/catalog.js does it for the offers
      const twin = known.get(key);
      if (twin) join(twin, p); else { places.push(p); known.set(key, p); }
      byRef.set(p.id, twin ?? p);
    }
  };
  take(raw.uexCities, 'City', 'id_city');
  take(raw.uexStations, 'Station', 'id_space_station');
  take(raw.uexOutposts, 'Outpost', 'id_outpost');
  take(raw.uexPoi, 'Point of interest', 'id_poi');

  const placeOf = new Map();
  for (const t of raw.uexTerminals ?? []) {
    const p = ['id_city', 'id_space_station', 'id_outpost', 'id_poi'].map((f) => t[f] && byRef.get(`${f}:${t[f]}`)).find(Boolean);
    if (!p) continue;
    placeOf.set(t.id, p);
    if (t.is_nqa && !p.services.includes('stolen')) p.services.push('stolen');
    if (t.type === 'commodity' && t.is_available_live !== 0) { const at = counterOf({ shop: t.name, place: p.name }); p.desks.push({ counter: at.counter, inside: at.inside, how: wayInside({ ...at, place: p.name })?.how ?? null, photo: photoOf(t) }); }
    const shop = t.displayname || t.name;
    if (['item', 'vehicle_buy', 'vehicle_rent'].includes(t.type) && shop && !p.shops.includes(shop)) p.shops.push(shop);
  }
  for (const f of raw.uexFuel ?? []) {
    const p = placeOf.get(f.id_terminal);
    if (!p || !(f.price_buy > 0)) continue;
    p.fuel ??= { hydrogen: null, quantum: null };
    p.fuel[/quantum/i.test(f.commodity_name) ? 'quantum' : 'hydrogen'] = { price: f.price_buy, updatedAt: (f.date_modified || 0) * 1000 || null };
  }
  for (const p of places) { p.shops.sort(); p.spots = spotsOf(p); }
  settle(places, raw.gameMap);
  return places.sort((a, b) => a.system.localeCompare(b.system) || a.name.localeCompare(b.name));
}

const BUNKER = /^(?!Security Post Kareah)(?:ArcCorp |MT )?Security ?(?:Post|Center)\b/; // what players call bunkers. Kareah is a station in space
/**
 * Places that only the game's own star map has: data centers, bunkers, camps. Nobody reports shops or prices there, so they come up when somebody looks
 * for them and stay out of the plain list. Several of one name on one moon are one line.
 */
function mapOnly(map, places) {
  const known = new Set(places.map((p) => `${p.system}|${keyOf(p.name)}`));
  const spots = new Map();
  for (const p of map?.places ?? []) {
    if (p.body || NO_PLACE.test(p.name) || known.has(`${p.system}|${keyOf(p.name)}`)) continue;
    const around = p.on ?? '';
    const id = `map:${p.system}|${around}|${p.name}`;
    if (spots.has(id)) { spots.get(id).times += 1; continue; }
    spots.set(id, {
      id, name: p.name, kind: ONLY_MAP, type: ONLY_MAP, system: p.system, around, times: 1, hidden: !!p.hidden, services: [], pads: null, armistice: false, monitored: false, marker: true, faction: null,
      fuel: null, shops: [], desks: [], spots: spotsOf(p.name), plan: null, wiki: null, hay: norm([p.name, around, p.system, BUNKER.test(p.name) && 'bunker'].filter(Boolean).join(' ')),
    });
  }
  return [...spots.values()].sort((a, b) => a.system.localeCompare(b.system) || a.name.localeCompare(b.name, 'en', { numeric: true }) || a.around.localeCompare(b.around));
}

/** A place as the map wants it, with what is around it: "Area 18, ArcCorp". */
const inFull = (p) => [p.name, p.around].filter(Boolean).join(', ');

const plain = (text) => glue(norm(text)); // letters and digits only
/**
 * Finds a place by its id, or by a name: that of the lists, the short one, or the way an offer or the game writes it ("ARC-L4 Faint Glen Station, ArcCorp", "Area18"). As text, or as { place, system, placeId }.
 * Of several with one name the first is the one with the surroundings that were said, then the one in the star system `home`. It never guesses: null when nothing is called so.
 */
function createFinder(places, spots = []) {
  const all = [...places, ...spots];
  const [ids, names] = [new Map(all.map((p) => [p.id, p])), new Map()];
  for (const p of all) for (const key of new Set([plain(p.name), plain(short(p.name)), keyOf(p.name)])) names.set(key, [...(names.get(key) ?? []), p]);
  return (asked, home = null) => {
    const { place: text, system, placeId } = typeof asked === 'string' ? { place: asked } : asked ?? {};
    const known = ids.get(placeId) ?? ids.get(text);
    if (known || typeof text !== 'string') return known ?? null;
    const [spot, ...around] = text.split(', ');
    const said = [...around, /\((.+?)(?: system)?\)$/.exec(spot)?.[1]].map(plain).filter(Boolean);
    const named = (key) => (names.get(key) ?? []).filter((p) => !system || p.system === system);
    const fits = (p) => { const own = [p.system, ...p.around.split(', ')].map(plain); return said.filter((x) => own.includes(x)).length * 2 + (p.system === home); };
    const exact = named(plain(spot));
    return (exact.length ? exact : named(keyOf(spot))).map((p) => [fits(p), p]).sort((a, b) => b[0] - a[0])[0]?.[1] ?? null;
  };
}

/**
 * Tells which planet and which moon a place belongs to: { planet, moon }. Some of the lists name only the moon, and then the others know its planet, or the star map: it is the nearest one.
 * `bodies` are the stars, planets and moons of that map, whose way to write the names wins.
 */
function planetsOf(places, bodies = []) {
  const key = (system, name) => `${system}|${norm(name)}`;
  const written = new Map(bodies.map((b) => [key(b.system, b.name), b.name]));
  const planets = new Map();
  for (const p of places) { const [moon, planet] = p.around.split(', '); if (planet) planets.set(key(p.system, moon), planet); }
  for (const m of bodies) {
    if (m.body !== 'Moon' || planets.has(key(m.system, m.name))) continue;
    const away = (b) => Math.hypot(b.x - m.x, b.y - m.y, b.z - m.z);
    const [nearest] = bodies.filter((b) => b.body === 'Planet' && b.system === m.system).sort((a, b) => away(a) - away(b));
    if (nearest) planets.set(key(m.system, m.name), nearest.name);
  }
  return ({ system, around }) => {
    const [first, second = planets.get(key(system, first))] = around.split(', ');
    const said = (name) => (name ? written.get(key(system, name)) ?? name : null);
    return second ? { planet: said(second), moon: said(first) } : { planet: said(first), moon: null };
  };
}

/** The shop of an offer in one line, for the page of its place: "CenterMass, IO North Tower". One that is called like the place keeps that name. */
function shopName(offer, p) {
  const { counter, inside } = counterOf(offer);
  return [counter, inside].filter(Boolean).join(', ') || p.name;
}
const KNOWN_FOR = 3; // kinds of things a shop is told by
/** The shops of a place that deal in gear, the largest first: how many things they sell and buy, what they have the most of, and how old the newest report is. `shop` of a thing is its counter there. */
function shopsOf({ gearBuy, gearSell }) {
  const shops = new Map();
  const at = ({ shop }) => shops.get(shop) ?? shops.set(shop, { shop, sold: [], bought: [] }).get(shop);
  for (const r of gearBuy) at(r).sold.push(r);
  for (const r of gearSell) at(r).bought.push(r);
  return [...shops.values()].map(({ shop, sold, bought }) => {
    const { offer: newest } = [...sold, ...bought].reduce((a, b) => ((b.offer.updatedAt ?? 0) > (a.offer.updatedAt ?? 0) ? b : a));
    const kinds = [...Map.groupBy(sold.length ? sold : bought, (r) => (r.kind === 'ship' ? 'Ship' : r.what))].map(([name, list]) => ({ name, count: list.length })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    return { shop, sells: sold.length, buys: bought.length, kinds: kinds.slice(0, KNOWN_FOR), updatedAt: newest.updatedAt ?? null, old: !!newest.old };
  }).sort((a, b) => b.sells - a.sells || b.buys - a.buys || a.shop.localeCompare(b.shop));
}

const LEAST = 4; // letters. A shorter name may be a word of the sentence
/**
 * The step of the job on hand, if it names this place, with what is left to do here. Null if it names another one, or none. `spell` writes places as the lists do,
 * and `system` is the star system the player is in: two of them have a gate of one name.
 */
function stepAt(p, job, { spell = (text) => text, system = null } = {}) {
  if (!job?.step) return null;
  const said = spell(job.step);
  const todo = taskOf(said);
  const gate = p.system === system ? p.name.replace(/\s*\([^)]*\)$/, '') : p.name; // the game doesn't write "(Stanton)" behind it
  const named = ` ${norm(todo?.place ?? said)} `;
  if (![p.name, short(p.name), gate].some((name) => name.length >= LEAST && named.includes(` ${norm(name)} `))) return null;
  const { verb, have, left = null, unit = null, what = null } = todo ?? {};
  return { text: left ? `${verb} ${left.toLocaleString('en-US')}${have ? ' more' : ''} ${unit} of ${what} here` : said, left, unit, what, id: job.id ?? null, title: job.title ? spell(job.title) : null, from: job.from ?? null, endsAt: job.endsAt ?? null };
}

/** Where nothing fits as typed: names written in one word ("grimhex"), then names with a letter wrong. Those are marked `near`. */
function otherSpelling(places, query) {
  const joined = glue(norm(query));
  const glued = joined.length > 3 ? places.filter((p) => glue(p.hay).includes(joined)) : [];
  if (glued.length) return glued;
  const off = closeTo(query);
  return places.map((p) => [off(norm(`${p.name} ${p.around}`)), p]).filter(([d]) => d != null).sort((a, b) => a[0] - b[0]).map(([, p]) => ({ ...p, near: true }));
}

const SHORT = { a18: 'area 18', nb: 'new babbage' }; // what players write for these cities
function searchPlaces(places, asked, { system = null, kind = null, services = [], limit = 200 } = {}) {
  const query = question(asked);
  const typed = norm(query);
  const words = typed.split(' ').filter(Boolean);
  const some = places.filter((p) => (!system || p.system === system) && (!kind || p.kind === kind) && services.every((s) => p.services.includes(s)));
  const hits = [];
  for (const p of some) {
    const [list, name] = [p.hay.split(' '), norm(p.name)];
    const city = name === SHORT[typed];
    if (!city && !words.every((w) => list.some((x) => x.startsWith(w)))) continue;
    const called = city || (!!typed && [name, norm(short(p.name))].includes(typed)); // the very name goes before all that only have its words
    hits.push([called ? -1 : words.length && words.every((w) => name.split(' ').some((x) => x.startsWith(w))) ? 0 : 1, p]);
  }
  const found = hits.length || !words.length ? hits.sort((a, b) => a[0] - b[0]).map((h) => h[1]) : otherSpelling(some, query);
  return found.slice(0, limit);
}

module.exports = { buildPlaces, mapOnly, searchPlaces, inFull, createFinder, planetsOf, shopName, shopsOf, stepAt, ONLY_MAP, SERVICES: SERVICES.map(([key, label]) => ({ key, label })) };
