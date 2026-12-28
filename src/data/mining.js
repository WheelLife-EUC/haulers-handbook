'use strict';
const { norm, isPlaceholder, called } = require('./text');
const { oreKey, findOre } = require('./deposits');
const { describeTerminal, terminalsOf, placeIds, isOld, highFirst } = require('./catalog');
const { RAW, best, hot, wayCost } = require('./worth');

const MINED = ['ship', 'vehicle', 'hand', 'plants'];
const METHOD = { ship: 'Ship', vehicle: 'ROC or vehicle', hand: 'By hand', plants: 'Pick by hand' };

const slimCommodity = (c) => ({
  uuid: c.uuid, name: c.name, refined: c.refined_version?.name ?? null, tier: c.tier ?? null, instability: c.instability ?? null,
  resistance: c.resistance ?? null, volatility: c.volatility ?? null, methods: c.methods ?? [], density: c.density_g_per_cc ?? null,
});

const signed = (n) => `${n > 0 ? '+' : ''}${Math.round(n * 10) / 10}%`;
// Every effect on a laser or module, and which way helps the miner, going by the items' own descriptions.
// The wiki also lists "All Charge Rates". No item text mentions it and it always repeats the waste-rock number, so it is left out.
const EFFECTS = [
  { key: 'power', label: 'Mining laser power', better: 'high', re: /^mining laser power$/i },
  { key: 'extraction', label: 'Extraction power', better: 'high', re: /^extraction laser power$/i },
  { key: 'resistance', label: 'Rock resistance', better: 'low', re: /^resistance$/i },
  { key: 'instability', label: 'Instability', better: 'low', re: /^(?:laser[ _])?instability$/i },
  { key: 'window', label: 'Green zone size', better: 'high', re: /^optimal[ _]charge[ _]window(?:[ _]size)?$/i },
  { key: 'rate', label: 'Green zone charge speed', better: 'high', re: /^optimal[ _]charge[ _](?:window[ _])?rate$/i },
  { key: 'overcharge', label: 'Overcharge speed', better: 'low', re: /^(?:catastrophic[ _]charge|overcharge)[ _]rate$/i },
  { key: 'shatter', label: 'Damage when it shatters', better: 'low', re: /^shatter[ _]damage$/i },
  { key: 'inert', label: 'Waste rock collected', better: 'low', re: /^inert[ _]materials?$/i },
];
const effect = (def, n) => ({ key: def.key, label: def.label, value: signed(n), n, better: def.better, good: (n > 0) === (def.better === 'high') });

function readEffects(rows) {
  const out = [];
  for (const { name, value } of rows) {
    const def = EFFECTS.find((d) => d.re.test(name ?? ''));
    let n = parseFloat(String(value ?? '').replace(/\s/g, ''));
    if (!def || !n || !Number.isFinite(n) || out.some((e) => e.key === def.key)) continue;
    if (/power$/i.test(name)) n -= 100; // the text gives "135%", meaning a third more
    if (def.key === 'inert') n = -Math.abs(n); // stored as +20 on modules, but their text says they reduce it
    if (n) out.push(effect(def, n));
  }
  return out;
}

function slimMiningGear(i) {
  const base = { uuid: i.uuid, name: i.name, size: i.size ?? null };
  if (i.type === 'WeaponMining') {
    const l = i.mining_laser ?? {};
    return { ...base, kind: 'laser', powerMin: l.laser_power?.min ?? null, powerMax: l.laser_power?.max ?? null, range: l.optimal_range ?? null, maxRange: l.maximum_range ?? null, slots: l.module_slots ?? null, extraction: l.extraction_throughput ?? null, effects: readEffects(l.modifiers ?? []) };
  }
  const m = i.mining_modifier ?? {};
  const listed = readEffects(i.mining_module?.modifiers ?? []);
  const effects = readEffects(i.description_data ?? []);
  for (const e of listed) if (!effects.some((x) => x.key === e.key)) effects.push(e);
  if (m.power_modifier && !effects.some((e) => e.key === 'power' || e.key === 'extraction')) {
    effects.push({ ...effect(EFFECTS[0], m.power_modifier * 100), label: 'Laser power' }); // which beam isn't stated
  }
  effects.sort((a, b) => EFFECTS.findIndex((d) => d.key === a.key) - EFFECTS.findIndex((d) => d.key === b.key));
  return { ...base, kind: /gadget/i.test(m.item_type ?? '') ? 'gadget' : 'module', active: m.type === 'Active', charges: m.charges ?? null, seconds: m.duration ?? null, effects };
}

/** The same numbers in the form the ship upgrade table compares. An effect a part doesn't have counts as 0%. */
function miningMetrics(g) {
  const row = (key, label, value, better, unit) => (value == null ? [] : [{ key, label, value, better, unit }]);
  const has = (key) => g.effects.find((e) => e.key === key)?.n ?? 0;
  const effects = (keys) => keys.map((k) => { const d = EFFECTS.find((x) => x.key === k); return { key: k, label: d.label, value: has(k), better: d.better, unit: '%' }; });
  if (g.kind !== 'laser') return effects(['power', 'extraction', 'resistance', 'instability', 'window', 'inert']);
  return [
    ...row('power', 'Max power', g.powerMax, 'high', ''), ...effects(['resistance', 'instability', 'window', 'rate', 'inert']),
    ...row('slots', 'Module slots', g.slots ?? 0, 'high', ''), ...row('range', 'Best range', g.range, 'high', ' m'), ...row('pull', 'Extraction', g.extraction, 'high', ''),
  ];
}

/** Every laser, module and gadget once, with its cheapest shop. The game files hold copies; the fullest one is kept. */
function miningGear(raw, catalog) {
  const byName = new Map();
  for (const c of raw.wikiComponents ?? []) {
    if (!c.mining || isPlaceholder(c.name) || c.name === 'Mining Modules') continue;
    const old = byName.get(c.name);
    if (!old || c.mining.effects.length > old.effects.length) byName.set(c.name, c.mining);
  }
  const order = ['laser', 'module', 'gadget'];
  return [...byName.values()].map((g) => {
    const e = catalog.find('item', g.name);
    return { ...g, entryId: e?.id ?? null, buy: e?.buy[0] ?? null };
  }).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || (a.size ?? 0) - (b.size ?? 0) || a.name.localeCompare(b.name));
}

// What a page asks for is looked up in tables that inherit nothing, or "constructor" would be in each of them.
const BEAM = { __proto__: null, roc: 0, small: 1, mole: 2 }; // the size of the laser: a ROC, a Prospector or a Golem, a MOLE. The data of the ships doesn't hold it
const HELPS = { __proto__: null, heat: ['resistance'], jumpy: ['instability'], zone: ['window', 'rate'], weak: ['power'], waste: ['inert'] };
/** The best first: of the things a shop sells the strongest, then the one with the fewest drawbacks, then the cheapest. What nobody sells stands behind them, with no offer. */
const byHelp = (a, b) => !a.offer - !b.offer || b.strong - a.strong || a.bad.length - b.bad.length || (a.offer?.price ?? 0) - (b.offer?.price ?? 0) || a.name.localeCompare(b.name);
/**
 * What helps against a problem with a rock: it takes too long to heat, the needle is jumpy, the green zone is too small, the laser too weak, or too much waste comes along. `kind` is laser or module, and `shop` gives { offer } for a thing: its shop, or null.
 * `strong` is the effect as a number, `bad` are the drawbacks with the worst first, and `also` what else gets better.
 */
function gearFor(gear, { ship, problem, kind = 'laser', shop }) {
  const keys = HELPS[problem] ?? [];
  const beams = gear.filter((g) => g.kind === 'laser' && g.size === BEAM[ship]);
  const some = kind === 'laser' ? beams : beams.some((g) => g.slots > 0) ? gear.filter((g) => g.kind === kind) : []; // no laser of a ROC takes a module
  const least = Math.min(...beams.map((g) => g.powerMax).filter((n) => n != null));
  const told = ({ key, label, value }) => ({ key, label, value });
  const most = (a, b) => Math.abs(b.n) - Math.abs(a.n);
  return some.flatMap((g) => {
    const on = g.effects.filter((e) => keys.includes(e.key)).sort(most);
    const full = kind === 'laser' && problem === 'weak' && g.powerMax > least ? { key: 'powerMax', label: 'Full power', value: g.powerMax.toLocaleString('en-US'), n: g.powerMax } : null; // the numbers of a laser say it outright
    const help = full ?? (on.every((e) => e.good) ? on[0] : null); // more speed is no help when the zone itself gets smaller
    if (!help) return [];
    const others = g.effects.filter((e) => e !== help).sort(most);
    return [{ name: g.name, kind: g.kind, size: g.size, entryId: g.entryId ?? null, effect: `${help.label} ${help.value}`, ...told(help), strong: Math.abs(help.n), bad: others.filter((e) => !e.good).map(told), also: others.filter((e) => e.good).map(told), slots: g.slots ?? null, active: g.active ?? null, charges: g.charges ?? null, seconds: g.seconds ?? null, ...shop(g) }];
  }).sort(byHelp);
}

// Share of the ore that comes back, by the method's yield rating. From the wiki's Refining page.
const COMES_BACK = { 1: 0.315, 2: 0.3825, 3: 0.45 };
const round = (n) => Math.round(n * 1000) / 1000;

// Yield, cost and speed of each method from 1 to 3, by the first word of its name. From the game's own files (refining.json, 5.0), where the speed has nine steps: three of them make one here.
const RATINGS = { cormack: [1, 2, 3], dinyx: [3, 1, 1], electrostarolysis: [2, 2, 2], ferron: [3, 2, 1], gaskin: [2, 3, 3], kazen: [1, 1, 2], pyrometric: [3, 3, 2], thermonatic: [2, 1, 1], xcr: [1, 3, 3] };
/** What UEX lists for a method is partly wrong: it calls a fast one slow and two cheap ones medium. It only counts for a method that is new. */
function refineRating(m) {
  const [good, cost, speed] = RATINGS[oreKey(m.name).split(' ')[0]] ?? [m.rating_yield, m.rating_cost, m.rating_speed];
  return { yield: good, cost, speed };
}

/** Is a load worth more raw or refined? Leaves out the refinery's fee, which no source lists. `sum(back)` is what a shop pays for that much, where one was asked: it may have no room for all of it. */
function refineEstimate(ore, { scu, rating = 3, bonus = 0, sum = (back) => (ore.refinedPrice ? Math.round(back * ore.refinedPrice) : null) } = {}) {
  if (!(Number(scu) > 0) || !COMES_BACK[rating]) return null;
  const back = scu * COMES_BACK[rating] * (1 + (Number(bonus) || 0) / 100);
  const raw = ore.rawPrice ? Math.round(scu * ore.rawPrice) : null;
  const refined = sum(back);
  return { back: round(back), raw, refined, better: raw == null || refined == null ? null : refined > raw ? 'refine' : 'raw' };
}

const CLOSE = 3; // points of bonus that a shorter flight is worth
/** Where to have it refined: the nearest of the refineries in this star system that give about as much back as the best one there. Without one there, the best anywhere. `flight` gives { seconds } to one, or null. */
function refineryFor(refineries, { system, flight = () => null }) {
  const own = refineries.filter((r) => r.system === system);
  const top = Math.max(...own.map((r) => r.bonus));
  const far = (r) => flight(r)?.seconds ?? Infinity;
  const [near] = own.filter((r) => r.bonus >= top - CLOSE).map((r) => ({ r, far: far(r) })).sort((a, b) => (a.far === b.far ? 0 : a.far - b.far) || b.r.bonus - a.r.bonus);
  return near?.r ?? refineries.reduce((a, b) => (!a || b.bonus > a.bonus ? b : a), null);
}

// --- Which rock, and where ---
const KIND = { __proto__: null, ship: 'ship', roc: 'vehicle', hand: 'hand', plants: 'plants' }; // what a player mines with -> the rocks for it
const nearer = (a, b) => (a.flight?.jumps ?? 1) - (b.flight?.jumps ?? 1) || (a.flight?.seconds ?? 1e9) - (b.flight?.seconds ?? 1e9);
/** Is a player without heat gear dead before the first rock? A cave on such a moon is reached over its ground too. */
const boils = (place, parent) => hot({ place: [place.replace(/ \((.+)\)$/, ', $1'), parent].filter(Boolean).join(', ') });
/** The places of an area with the way to each, the nearest first. */
const waysTo = (a, flight) => a.places.map((place) => ({ place, system: a.system, flight: flight(place, a.system), hot: boils(place, a.parent) })).sort(nearer);

/** Where to find an ore: every place with it, the best share first, then the shortest way. Places where nobody knows how often it turns up stand last. */
function spotsOf(areas, key, { how = null, system = null, flight = () => null } = {}) {
  return findOre(areas, key, { system, kind: how && KIND[how] }).filter((f) => MINED.includes(f.kind))
    .flatMap((f) => waysTo(f, flight).map((w) => ({ area: f.area, areaId: f.areaId, share: f.share, ...w }))).sort((a, b) => (b.share ?? -1) - (a.share ?? -1) || nearer(a, b));
}
/** What players call an ore: by its refined name, or without the note that it is raw where the refinery makes something of another name of it. Ice becomes Pressurized Ice. */
const oreName = (o) => (o.refinedName && oreKey(o.refinedName) === o.key ? o.refinedName : o.name.replace(RAW, ''));
/**
 * Which ore is worth the time: what 1 SCU of it brings times how much of a find it is, and by hand, where one picks pieces, what one of them brings. That is an order, no income. At the same worth the shorter ways win, to the rock and to the buyer.
 * Those without a price, a size or a share stand last, among themselves by what is known of the same. `offer` gives the one that counts for an ore, or null, `other` one that only shows what it would bring elsewhere, and `flight` the way to a place.
 * `spot` has the best share, and `go` is where to fly: never to a moon that boils.
 */
function rockWorth(ores, areas, { how, system = null, offer, other = () => null, flight }) {
  const picked = how === 'hand' || how === 'plants';
  const far = (r) => wayCost(r.spot.flight) + wayCost(r.best?.flight);
  const about = (r) => (r.share ?? 0) * ((r.best ?? r.other)?.price ?? 0);
  const each = (r) => ((r.best ?? r.other)?.price ?? 0) * ((picked && r.piece) || 1); // one gem, or 1 SCU
  const lacking = (a, b) => !a.best - !b.best || about(b) - about(a) || (b.share ?? -1) - (a.share ?? -1) || (a.share == null && each(b) - each(a)) || far(a) - far(b);
  return ores.flatMap((o) => {
    const spots = KIND[how] ? spotsOf(areas, o.key, { how, system, flight }) : [];
    if (!spots.length) return [];
    const [spot] = spots;
    const best = offer(o);
    const gem = o.piece && best ? Math.round(o.piece * best.price * 100) / 100 : null;
    const one = picked ? gem : best?.price ?? null;
    return [{
      key: o.key, name: oreName(o), best, other: other(o), piece: o.piece, gem,
      share: spot.share, spot, go: spots.find((s) => !s.hot) ?? null, value: one != null && spot.share != null ? (one * spot.share) / 100 : null, volatility: o.volatility,
    }];
  }).sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || (a.value == null ? lacking(a, b) : far(a) - far(b)) || a.name.localeCompare(b.name));
}

/** What the ore in 1 SCU of rock sells for on average, `pays` for each. Null where nobody knows how often each rock turns up, or what any of them brings. A rock for ships holds several ores, all others are what they are called. */
function rockValue(items, pays, kind = 'ship') {
  const known = items.filter((i) => i.share > 0);
  const all = known.reduce((n, i) => n + i.share, 0);
  const holds = (i) => (kind === 'ship' ? (i.inside ?? []).map((c) => ({ part: (c.min + c.max) / 200, price: pays(oreKey(c.name)) })) : [{ part: 1, price: pays(oreKey(i.name)) }]);
  const priced = known.flatMap((i) => holds(i).filter((c) => c.price != null).map((c) => i.share * c.part * c.price));
  return priced.length ? priced.reduce((n, x) => n + x, 0) / all : null;
}
const ABOUT = 0.95; // places that are worth this much of the best one count the same
/**
 * Where to look: what 1 SCU of rock there is worth times how often a spot holds any. The first one is the answer: of the places that are about as good as the best the nearest, and never one that boils.
 * Where nobody knows what the finds of any place bring, the nearest is as good as every other.
 * `ore` gives { name, offer } for the key of one. `top` are the two ores that bring the most, and `oldest` is the oldest of the prices that went into it.
 */
function rockSpots(areas, { how, system = null, ore, flight }) {
  const kind = KIND[how];
  const rows = areas.filter((a) => !system || a.system === system).flatMap((a) => a.groups.filter((g) => kind && g.kind === kind).map((g) => {
    const ways = waysTo(a, flight);
    const offers = g.items.filter((i) => i.share > 0).flatMap((i) => (kind === 'ship' ? (i.inside ?? []).map((c) => c.name) : [i.name])).map((name) => ore(oreKey(name))?.offer).filter(Boolean);
    const finds = g.items.map((i) => { const o = ore(oreKey(i.name)); return { key: oreKey(i.name), name: o?.name ?? i.name, share: i.share, price: o?.offer?.price ?? null, signature: i.signature, qMin: i.qMin, qMax: i.qMax, cMin: i.cMin, cMax: i.cMax, cChance: i.cChance }; }).sort((x, y) => (y.share ?? -1) - (x.share ?? -1) || (y.price ?? -1) - (x.price ?? -1));
    const worth = rockValue(g.items, (key) => ore(key)?.offer?.price, kind);
    const dates = offers.map((o) => o.updatedAt).filter(Boolean);
    return {
      id: a.id, name: a.name, system: a.system, type: a.type, parent: a.parent, worth, chance: g.chance, value: worth != null && g.chance != null ? (worth * g.chance) / 100 : null, go: ways.find((w) => !w.hot) ?? null, hot: ways.every((w) => w.hot),
      top: finds.filter((f) => f.share && f.price).sort((x, y) => y.share * y.price - x.share * x.price).slice(0, 2).map((f) => f.name), oldest: dates.length ? Math.min(...dates) : null, finds,
    };
  })).sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || (b.worth ?? -1) - (a.worth ?? -1) || a.name.localeCompare(b.name));
  if (rows.every((r) => r.value == null)) { // without any price the chance is all there is to go by
    rows.sort((a, b) => (b.chance ?? -1) - (a.chance ?? -1) || nearer(a.go ?? {}, b.go ?? {}) || a.name.localeCompare(b.name));
    return [...rows.filter((r) => !r.hot).slice(0, 1), ...rows.filter((r) => r !== rows.find((x) => !x.hot))];
  }
  const best = rows.find((r) => !r.hot);
  const alike = (r) => (best.value != null ? r.value != null && r.value >= best.value * ABOUT : best.worth == null && r.worth == null);
  const [first] = rows.filter((r) => !r.hot && alike(r)).sort((a, b) => nearer(a.go, b.go));
  const answer = first ?? best;
  return answer ? [answer, ...rows.filter((r) => r !== answer)] : rows;
}

/** Every ore, gem and plant: how it is mined, what it sells for raw and refined, where to refine, where to look. */
function buildOres(raw, catalog, areas) {
  const ores = new Map();
  const get = (name) => {
    const key = oreKey(name);
    return ores.get(key) ?? ores.set(key, { key, name, refinedName: null, entryId: null, methods: [], tier: null, instability: null, resistance: null, volatility: null, signature: null, rawSells: [], refineries: [], best: null }).get(key);
  };
  const shown = new Map(); // ore -> number on the scanner -> how many places have it. New ground can have numbers of its own, so the usual one counts.
  for (const a of areas) {
    for (const g of a.groups) {
      if (!MINED.includes(g.kind)) continue;
      for (const i of g.items) {
        const o = get(i.name);
        if (i.signature) { const n = shown.get(o) ?? shown.set(o, new Map()).get(o); n.set(i.signature, (n.get(i.signature) ?? 0) + 1); }
        o.tier ??= i.tier; o.instability ??= i.instability; o.resistance ??= i.resistance;
        if (!o.methods.includes(METHOD[g.kind])) o.methods.push(METHOD[g.kind]);
      }
    }
  }
  for (const [o, n] of shown) o.signature = [...n].sort((a, b) => b[1] - a[1])[0][0];
  for (const c of raw.wikiCommodities ?? []) {
    if (isPlaceholder(c.name) || (!c.methods.length && !ores.has(oreKey(c.name)))) continue;
    if (!RAW.test(c.name) && ores.has(oreKey(c.name)) && ores.get(oreKey(c.name)).name !== c.name) continue; // the refined bar, not the rock
    const o = get(c.name);
    o.refinedName ??= c.refined; o.tier ??= c.tier; o.instability ??= c.instability; o.resistance ??= c.resistance; o.volatility ??= c.volatility;
    if (!o.methods.length) o.methods.push(...c.methods);
  }
  const terminals = terminalsOf(raw);
  const ids = placeIds(raw);
  for (const r of raw.uexRawPrices ?? []) {
    const o = ores.get(oreKey(r.commodity_name));
    if (!o || !(r.price_sell > 1)) continue; // a price of 1 is someone filling in a blank
    const updatedAt = (r.date_modified || r.date_added || 0) * 1000 || null;
    const terminal = terminals.get(r.id_terminal);
    o.rawSells.push({ price: r.price_sell, ...describeTerminal(terminal, r.terminal_name), terminalId: r.id_terminal, placeId: ids.of(terminal), updatedAt, old: isOld(updatedAt, catalog.builtAt), source: 'UEX', stock: null, demand: null, usual: null }); // as an offer of the catalog. Nobody keeps an average for raw ore
  }
  for (const e of catalog.list) for (const s of e.kind === 'commodity' ? e.sell : []) { // what the player saw at such a counter since then
    const o = s.sight && s.raw && ores.get(oreKey(e.name));
    if (o) o.rawSells = [...o.rawSells.filter((x) => x.terminalId !== s.terminalId || x.updatedAt > s.updatedAt), s];
  }
  const load = new Map((raw.uexRefineryCapacities ?? []).map((c) => [c.id_terminal, c])); // how full it is in percent, as players estimate it
  for (const y of raw.uexRefineryYields ?? []) {
    const o = ores.get(oreKey(y.commodity_name));
    if (!o || y.value == null) continue;
    const t = describeTerminal(terminals.get(y.id_terminal), y.terminal_name);
    o.refineries.push({ station: called(y.space_station_name) || y.city_name || y.outpost_name || t.place || t.shop, system: y.star_system_name || t.system, bonus: y.value, used: load.get(y.id_terminal)?.value ?? null, usedAt: (load.get(y.id_terminal)?.date_modified || 0) * 1000 || null, updatedAt: (y.date_modified || 0) * 1000 || null });
  }
  const rocks = new Map(catalog.list.filter((e) => e.kind === 'commodity' && RAW.test(e.name)).map((e) => [oreKey(e.name), e]));
  for (const o of ores.values()) {
    const entry = [o.refinedName, o.key, o.name].filter(Boolean).map((n) => catalog.find('commodity', n)).find(Boolean) ?? null;
    o.entryId = entry?.id ?? null;
    o.refinedName ??= entry?.name ?? null;
    const rock = rocks.get(o.key);
    const asItIs = !!entry && (rock ? entry === rock : norm(entry.name) === norm(o.name)); // a gem, a plant, or an ore nobody knows the refined name of
    o.rawId = rock?.id ?? (asItIs ? entry.id : null);
    o.refinedId = asItIs ? null : o.entryId;
    o.piece = entry?.piece ?? null;
    o.rawSells.sort(highFirst);
    o.refineries.sort((a, b) => b.bonus - a.bonus || a.station.localeCompare(b.station));
    // Ore sells for the same price everywhere, so the newest report is the true one; a higher one is just old.
    const newest = o.rawSells.reduce((a, b) => (!a || (b.updatedAt ?? 0) > (a.updatedAt ?? 0) ? b : a), null);
    o.rawPrice = newest?.price ?? null;
    o.rawAt = newest?.updatedAt ?? null;
    const buyer = best(entry?.sell ?? [], { now: catalog.builtAt })?.offer;
    o.refinedPrice = buyer?.price ?? null;
    o.refinedAt = buyer?.updatedAt ?? null;
    const [top] = findOre(areas, o.key);
    o.best = top ? { area: top.area, system: top.system, share: top.share } : null;
  }
  return [...ores.values()].sort((a, b) => (b.refinedPrice ?? -1) - (a.refinedPrice ?? -1) || a.name.localeCompare(b.name));
}

module.exports = { slimCommodity, slimMiningGear, miningMetrics, miningGear, gearFor, byHelp, buildOres, refineEstimate, refineRating, refineryFor, spotsOf, oreName, rockWorth, rockValue, rockSpots, boils, COMES_BACK };
