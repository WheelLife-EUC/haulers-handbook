'use strict';
const { norm, glue, isPlaceholder, realName, makerName, called } = require('./text');
const { withRepeats } = require('./missions');

const ms = (sec) => (sec ? sec * 1000 : null);
const positive = (n) => (typeof n === 'number' && n > 0 ? n : null);
/** "8,16" as numbers, smallest first. Empty when nobody has said. */
const boxSizes = (text) => String(text ?? '').split(/[,|]/).map(Number).filter((n) => n > 0).sort((a, b) => a - b);
const OLD_MS = 60 * 86400000; // older than this and prices have usually changed
const isOld = (updatedAt, now) => !updatedAt || now - updatedAt > OLD_MS;

const spotOf = (t) => t.city_name || called(t.space_station_name) || t.outpost_name;
function describeTerminal(t, fallbackName) {
  if (!t) return { shop: fallbackName ?? 'Unknown shop', place: '', system: '' };
  const spot = spotOf(t) || t.moon_name;
  const around = t.moon_name && t.moon_name !== spot ? t.moon_name : t.planet_name;
  const place = [...new Set([spot, around].filter(Boolean))].join(', ');
  return { shop: t.name || fallbackName, place, system: t.star_system_name || '', ...(t.is_nqa ? { stolen: true } : {}) }; // a terminal where no questions are asked
}

/** The shops by their id, with their planets and moons as the game and its map write them: the list has "MicroTech". */
function terminalsOf(raw) {
  const written = new Map((raw.gameMap?.places ?? []).filter((b) => b.body).map((b) => [norm(b.name), b.name]));
  const say = (name) => written.get(norm(name)) ?? name;
  return new Map((raw.uexTerminals ?? []).map((t) => [t.id, { ...t, planet_name: say(t.planet_name), moon_name: say(t.moon_name) }]));
}

const PLACES = { id_city: 'uexCities', id_space_station: 'uexStations', id_outpost: 'uexOutposts', id_poi: 'uexPoi' };
/** The ids that data/places.js gives the places, to be asked by a terminal or by a name. What stands in two of the lists is one place there, under the id of the first. */
function placeIds(raw) {
  const [ids, places, names] = [new Map(), new Map(), new Map()];
  for (const [field, list] of Object.entries(PLACES)) {
    for (const r of raw[list] ?? []) {
      if (!r.name || !r.is_available_live || r.is_decommissioned) continue;
      const [id, name, system] = [`${field}:${r.id}`, called(r.name), r.star_system_name || ''];
      const key = [name, [r.moon_name, r.planet_name].filter(Boolean).join(', ') || r.orbit_name || '', system].join('|');
      if (!places.has(key)) places.set(key, id);
      ids.set(id, places.get(key));
      if (!names.has(`${system}|${glue(norm(name))}`)) names.set(`${system}|${glue(norm(name))}`, places.get(key));
    }
  }
  return {
    of: (t) => Object.keys(PLACES).map((field) => t?.[field] && ids.get(`${field}:${t[field]}`)).find(Boolean) ?? null,
    named: (name, system) => names.get(`${system}|${glue(norm(name))}`) ?? null,
  };
}

/** The wiki has a ship that takes modules once for each of them, all under one name: "rsi-galaxy" and "rsi-galaxy-temp-cargo". */
function withModules(list, vehicles) {
  const plain = new Map([...vehicles.values()].map((v) => [v.slug, v]));
  return list.flatMap((v) => {
    const [, slug, what] = /^(.+?)-temp-([a-z][a-z-]*)$/.exec(v.slug ?? '') ?? [];
    const base = plain.get(slug);
    return base && base.name === v.name && !vehicles.has(v.uuid) ? [{ v, base, module: what.replaceAll('-', ' ') }] : [];
  }).sort((a, b) => a.v.slug.localeCompare(b.v.slug));
}

/**
 * Reads the way to a shop as CStone writes it: "Stanton - ArcCorp - Area18 - Plaza - Centermass". There the planet comes before its city, and the rooms after it.
 * A place that UEX knows gets the name it has there, so that it is called the same everywhere: "Area 18, ArcCorp", and "CRU-L5 Beautiful Glen Station" for "CRU-L5".
 */
function addressReader(terminals, others, ids) {
  const bodies = new Set([...terminals, ...others].flatMap((t) => [t.planet_name, t.moon_name]).filter(Boolean).map(norm));
  const known = [...new Map(terminals.filter(spotOf).map((t) => [`${t.star_system_name}|${spotOf(t)}`, { key: norm(spotOf(t)), placeId: ids.of(t), ...describeTerminal(t) }])).values()];
  const placeOf = (name, system) => {
    const there = known.filter((p) => p.system === system);
    const longer = there.filter((p) => p.key.startsWith(`${norm(name)} `));
    return there.find((p) => glue(p.key) === glue(norm(name))) ?? (longer.length === 1 ? longer[0] : null);
  };
  return (location) => {
    const way = location.split(' - ');
    const system = way.length > 1 ? way.shift() : '';
    const shop = way.pop();
    const around = []; // the nearest first
    while (way.length && bodies.has(norm(way[0]))) around.unshift(way.shift());
    const [spot, ...rooms] = way;
    const there = spot ? placeOf(spot, system) : null;
    return { shop: [...rooms, shop].join(' - '), place: there?.place ?? (spot ? [spot, ...around.slice(0, 1)] : around).join(', '), system, placeId: there?.placeId ?? (spot ? ids.named(spot, system) : null) };
  };
}

function cstoneOffers(page, read, now) {
  return (page?.rows ?? []).map((r) => ({
    price: r.price, ...read(r.location), updatedAt: r.verifiedAt, old: isOld(r.verifiedAt, now), source: 'CStone', stock: null, demand: null, usual: null,
  }));
}

const newer = (a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
/** Best price first, and of equal prices the one reported last. Old reports come after every fresh one, newest first, since an old price has often changed. */
const bestFirst = (dir) => (a, b) => a.old - b.old || (a.old ? newer(a, b) : 0) || dir * (a.price - b.price) || newer(a, b);
const lowFirst = bestFirst(1);
const highFirst = bestFirst(-1);
const sortOffers = (e) => {
  e.buy.sort(lowFirst);
  e.sell.sort(highFirst);
  e.rent.sort(lowFirst);
  e.usualSell = usualOf(e.sell);
};
/** Some shops pay ten times what others do, so the best price alone would mislead. */
function usualOf(sell) {
  const fresh = sell.filter((o) => !o.old);
  return fresh.length >= 3 ? fresh[Math.floor(fresh.length / 2)].price : null;
}

const NOT_IN_EVERY_NAME = new Set('misc rsi argo aegis anvil drake origin crusader tumbril greycat mirai esperia gatac aopoa kruger banu cnou hm6 super tank'.split(' '));
/** The sites disagree on "MISC Starlite" and "Starlite", on "Ballista" and "HM6 Ballista", and on the order of words. */
function shipKey(name, sorted = true) {
  const words = norm(name).split(' ').filter((w) => !NOT_IN_EVERY_NAME.has(w) && !/^29\d\d$/.test(w));
  return (sorted ? words.sort() : words).join(' ');
}

/**
 * UEX has given a few things the id of another one: the price of a big gun stood under a small one. So a name that belongs to something else counts before the id.
 * Not where only the thing with the id is sold, and UEX has it under no other name: there it just calls it something else.
 */
function rightIds(raw) {
  const known = [...(raw.wikiComponents ?? []).map((c) => [norm(c.name), c.uuid]), ...(raw.wikiBlueprints ?? []).map((b) => [norm(b.name), b.outputUuid]), ...(raw.cstoneIndex ?? []).map((c) => [norm(c.name), c.id])].filter(([, id]) => id);
  const byName = Map.groupBy(known, ([name]) => name);
  const byId = Map.groupBy(known, ([, id]) => id);
  const sold = new Set((raw.cstoneIndex ?? []).filter((c) => c.Sold).map((c) => c.id));
  const listed = new Set((raw.uexItemPrices ?? []).map((r) => norm(r.item_name)));
  return (name, id) => {
    const [named, others] = [byName.get(norm(name)), byId.get(id)];
    if (!named || !others || named.some(([, x]) => x === id)) return id;
    const own = (named.find(([, x]) => sold.has(x)) ?? named[0])[1];
    return sold.has(id) && !sold.has(own) && !others.some(([other]) => listed.has(other)) ? id : own;
  };
}

/** Join every source into one list. Same UUID is the same thing; without a UUID, same name is. */
function buildCatalog(raw, now = Date.now()) {
  const byId = new Map();
  const byName = new Map(); // `${kind}|${name}` -> Entry
  const terminals = terminalsOf(raw);
  const ids = placeIds(raw);
  const read = addressReader([...terminals.values()], [...(raw.uexStations ?? []), ...(raw.uexOutposts ?? [])], ids); // a new planet has places before anybody enters a shop there
  const addShops = (e, page, at) => mergeCstone(e, page, read, at);
  const categories = new Map((raw.uexCategories ?? []).map((c) => [c.id, c]));

  const add = (kind, name, uuid, fields = {}) => {
    const key = `${kind}|${norm(name)}`;
    let e = (uuid && byId.get(uuid)) || null;
    if (!e) {
      const same = byName.get(key);
      if (same && (!uuid || !same.uuid)) e = same;
    }
    if (!e) {
      e = {
        id: uuid || key, kind, name, uuid: uuid || null, category: null, size: null, grade: null, itemClass: null,
        maker: null, type: null, stats: [], buy: [], sell: [], rent: [], usualSell: null, blueprintId: null, cstoneId: null,
        lootable: false, illegal: false,
      };
      byId.set(e.id, e);
      if (!byName.has(key)) byName.set(key, e);
    } else if (uuid && !e.uuid) {
      e.uuid = uuid;
      byId.set(uuid, e);
    }
    for (const [k, v] of Object.entries(fields)) if (v != null && v !== '' && (e[k] == null || e[k] === false)) e[k] = v;
    return e;
  };

  const offer = (row, price, extra = {}) => {
    const updatedAt = ms(row.date_modified || row.date_added);
    const terminal = terminals.get(row.id_terminal);
    return {
      price, ...describeTerminal(terminal, row.terminal_name),
      terminalId: row.id_terminal, placeId: ids.of(terminal), updatedAt, old: isOld(updatedAt, now), source: 'UEX', stock: null, demand: null, usual: null, ...extra,
    };
  };
  const put = (list, o) => {
    const i = list.findIndex((x) => x.terminalId === o.terminalId);
    if (i < 0) list.push(o);
    else if ((o.updatedAt ?? 0) > (list[i].updatedAt ?? 0) && list[i].stockCode == null) list[i] = o;
  };

  for (const c of raw.uexCommodities ?? []) {
    add('commodity', c.name, null, { category: c.kind || 'Commodity', code: c.code, illegal: !!c.is_illegal, risks: [c.is_volatile_time && 'It becomes unstable with time.', c.is_volatile_qt && 'It is unstable in quantum travel.', c.is_explosive && 'It can explode in your hold.'].filter(Boolean) });
  }
  for (const r of raw.uexCommodityPrices ?? []) {
    const e = add('commodity', r.commodity_name, null, { category: 'Commodity' });
    const buy = positive(r.price_buy);
    const sell = positive(r.price_sell);
    const boxes = boxSizes(r.container_sizes); // what it comes in there, in SCU
    const usual = (average) => (average > 0 ? Math.round(average) : null); // of all reports from that shop so far. Nobody keeps one for gear and raw ore
    if (buy) put(e.buy, offer(r, buy, { stock: positive(r.scu_buy) ?? positive(r.scu_buy_avg), stockCode: r.status_buy || 0, boxes, usual: usual(r.price_buy_avg) }));
    if (sell) put(e.sell, offer(r, sell, { demand: positive(r.scu_sell) ?? positive(r.scu_sell_avg), stockCode: r.status_sell || 0, boxes, usual: usual(r.price_sell_avg) }));
  }
  for (const [name, scu] of Object.entries(raw.pieces ?? {})) { const e = byName.get(`commodity|${name}`); if (e) e.piece = scu; }
  // Raw ore has a price list of its own, without a word on how much there is room for. A price of 1 there is someone filling in a blank.
  for (const r of raw.uexRawPrices ?? []) {
    if (r.commodity_name && r.price_sell > 1) put(add('commodity', r.commodity_name, null, { category: 'Raw ore' }).sell, offer(r, r.price_sell, { raw: true }));
  }
  const rightId = rightIds(raw);
  for (const r of raw.uexItemPrices ?? []) {
    if (!r.item_name) continue;
    const cat = categories.get(r.id_category);
    const asCargo = cat?.section === 'Commodities' && byName.get(`commodity|${norm(r.item_name)}`);
    const e = asCargo || add('item', r.item_name, rightId(r.item_name, r.item_uuid), { category: cat?.name, section: cat?.section });
    const buy = positive(r.price_buy);
    const sell = positive(r.price_sell);
    if (buy) put(e.buy, offer(r, buy));
    if (sell) put(e.sell, offer(r, sell));
  }

  for (const c of raw.wikiComponents ?? []) {
    if (isPlaceholder(c.name)) continue;
    const e = add('item', c.name, c.uuid, { size: c.size, grade: c.grade, itemClass: c.itemClass, maker: c.maker, type: c.type, lootable: c.lootable });
    e.stats = c.subType === 'SalvageModifier_TractorBeam' ? [] : c.metrics ?? []; // a tractor beam that goes in a scraper's slot: its scraping numbers mean nothing
    e.component = c;
    e.category ??= c.type;
  }
  const shipNames = new Map([...(raw.wikiVehicles ?? []).map((v) => [v.uuid, v.name]), ...(raw.uexVehicles ?? []).filter((v) => !v.is_addon).map((v) => [norm(v.name_full), v.name])]);
  const longNames = []; // that list has whole ships too, with the maker in front, the way the game writes them
  for (const c of raw.cstoneIndex ?? []) {
    if (isPlaceholder(c.name)) continue;
    const ship = shipNames.get(c.id) ?? shipNames.get(norm(c.name));
    if (ship) { longNames.push([ship, c.name]); continue; }
    const e = add('item', c.name.replace(/\\n/g, ' ').trim(), byId.has(c.id) ? c.id : null, {}); // a few names there have a line break written out
    if (!e.cstoneId || c.Sold) e.cstoneId = c.id;
    e.cstoneSold = e.cstoneSold || !!c.Sold;
  }
  for (const [id, page] of Object.entries(raw.cstonePages ?? {})) {
    const e = [...(byId.has(id) ? [byId.get(id)] : [])][0] ?? [...byId.values()].find((x) => x.cstoneId === id);
    if (e) addShops(e, page, now);
  }

  const blueprints = new Map();
  for (const b of raw.wikiBlueprints ?? []) {
    if (isPlaceholder(b.name)) continue;
    for (const i of b.ingredients ?? []) if (i.scu != null) i.scu = Math.round(i.scu * 1e6) / 1e6; // added up by the wiki without rounding: 3.0999999999999996 for 3.1
    blueprints.set(b.uuid, b);
    const e = add('item', b.name, b.outputUuid, { category: b.type });
    e.blueprintId ??= b.uuid;
    b.entryId = e.id;
  }

  // Showroom copies of a ship repeat its name; keep the real one.
  const uexShipIds = new Set((raw.uexVehicles ?? []).map((v) => v.uuid).filter(Boolean));
  const vehicles = new Map();
  const rank = (v) => (uexShipIds.has(v.uuid) ? 0 : 1000) + (/-display$/.test(v.slug) ? 500 : 0) + v.slug.length;
  for (const v of [...(raw.wikiVehicles ?? [])].sort((a, b) => rank(a) - rank(b))) {
    if (isPlaceholder(v.name) || byName.has(`ship|${norm(v.name)}`)) continue;
    const e = add('ship', v.name, v.uuid, { maker: v.maker, category: v.role || 'Ship', isNew: v.isNew });
    e.ship = v;
    vehicles.set(v.uuid, v);
  }
  const fitted = withModules(raw.wikiVehicles ?? [], vehicles).map(({ v, base, module }) => {
    const e = add('ship', `${v.name} with ${module} module`, v.uuid, { maker: v.maker, category: v.role || 'Ship' });
    e.ship = v;
    e.moduleOf = base.uuid;
    vehicles.set(v.uuid, v);
    return { e, base: byId.get(base.uuid), module };
  });
  const shipByUex = new Map();
  const sure = (v) => byName.get(`ship|${norm(v.name)}`) ?? byId.get(v.uuid) ?? null; // by name first: UEX has given two ships the id of another one
  const matched = new Set((raw.uexVehicles ?? []).map(sure));
  const spelled = new Map([...vehicles.keys()].map((id) => byId.get(id)).filter((e) => !matched.has(e)).map((e) => [shipKey(e.name), e]));
  for (const v of raw.uexVehicles ?? []) {
    if (v.is_addon) { shipByUex.set(v.id, add('item', v.name, null, { category: 'Ship module' })); continue; }
    const e = sure(v) ?? spelled.get(shipKey(v.name)) ?? add('ship', v.name, null, { category: 'Ship' });
    e.fullName = v.name_full;
    e.maker = makerName(e.maker) ?? v.company_name ?? null;
    longNames.push([e.name, v.name], [e.name, v.name_full]);
    e.cargo = e.ship?.cargo ?? v.scu ?? null; // the wiki has it from the game's own files. The one on UEX is typed in, often for an older version, and sometimes counts the ore or a module
    e.box = boxSizes(v.container_sizes).at(-1) ?? null; // the largest one its hold takes
    e.pad = v.pad_type || null; // the landing pad it needs, from XS to XL
    shipByUex.set(v.id, e);
  }
  for (const { e, base, module } of fitted) { // the module is all that tells them apart. It is sold by itself, so the prices stay with the plain ship
    Object.assign(e, { fullName: `${base.fullName ?? base.name} with ${module} module`, maker: base.maker, cargo: e.ship.cargo ?? null, box: base.box ?? null, pad: base.pad ?? null });
    base.modules ??= [{ id: base.id, name: 'No module', cargo: base.cargo ?? base.ship.cargo ?? null }];
    base.modules.push({ id: e.id, name: `${module[0].toUpperCase()}${module.slice(1)} module`, cargo: e.cargo });
  }
  for (const r of raw.uexVehicleBuy ?? []) {
    const e = shipByUex.get(r.id_vehicle);
    if (e && positive(r.price_buy)) put(e.buy, offer(r, r.price_buy));
  }
  for (const r of raw.uexVehicleRent ?? []) {
    const e = shipByUex.get(r.id_vehicle);
    if (e && positive(r.price_rent)) put(e.rent, offer(r, r.price_rent));
  }

  for (const [name, other] of longNames) {
    const [e, key] = [byName.get(`ship|${norm(name)}`), norm(other)];
    if (!e || !key || key === norm(e.name) || e.also?.some((x) => x.key === key)) continue;
    (e.also ??= []).push({ key, name: other });
    if (!byName.has(`ship|${key}`)) byName.set(`ship|${key}`, e);
  }

  // The game writes "Raw Ice" and "Hadanite (Raw)" where the lists have "Ice (Raw)" and "Hadanite". Only what is sold as it comes out of the rock gets those names, never what a refinery made.
  for (const c of raw.uexCommodities ?? []) {
    const [e, base] = [byName.get(`commodity|${norm(c.name)}`), String(c.name ?? '').replace(/\s*\((?:raw|ore)\)$/i, '')];
    if (!e || (base === c.name && !(c.is_raw && !c.is_refinable))) continue;
    for (const other of [`${base} (Raw)`, `${base} (Ore)`, `Raw ${base}`]) if (!byName.has(`commodity|${norm(other)}`) && !e.also?.some((x) => x.key === norm(other))) (e.also ??= []).push({ key: norm(other), name: other });
  }

  foldCopies(byId, byName);
  const list = [...new Set(byId.values())];
  const things = raw.applied?.things ?? {};
  const loot = raw.gameLoot ?? {};
  for (const e of list) {
    const fact = e.kind === 'item' && (things[e.uuid] ?? things[e.cstoneId]);
    if (fact) {
      if (!e.type) e.category ??= fact.type ?? null;
      e.maker = makerName(e.maker) ?? fact.maker ?? null;
      if (fact.isNew) e.isNew = true;
    }
    if (e.kind === 'item' && !e.type && !e.category && /\b(?:livery|paint)$/i.test(e.name)) e.category = 'Ship paint';
    if (loot[e.uuid] ?? loot[e.cstoneId]) e.lootable = true;
    sortOffers(e);
    e.maker = makerName(e.maker);
    e.key = norm(e.name);
    e.hay = norm([e.name, e.fullName, e.code, e.category, e.section, e.maker, e.itemClass, e.size != null ? `size ${e.size} s${e.size}` : '', e.grade ? `grade ${e.grade}` : ''].filter(Boolean).join(' '));
  }
  const single = new Map((raw.wikiMissions ?? []).map((m) => [m.uuid, m])); // the pages of the wiki overlap while they are loaded, so some jobs come twice
  const jobs = [...single.values()].filter((m) => !isPlaceholder(m.title)).map((m) => (m.giver ? { ...m, giver: realName(m.giver) } : m));
  const names = (list) => new Set(list.map((m) => `${m.title}|${m.faction ?? m.giver}`)); // many jobs exist in several copies
  const not = (...lists) => { const all = lists.map(names); return (m) => !all.some((had) => had.has(`${m.title}|${m.faction ?? m.giver}`)); };
  // Since Alpha 4.0 the game takes its jobs from a new list. The old one is still in its files, but hardly anything there is handed out any more.
  const live = withRepeats(jobs.filter((m) => m.released && !m.older));
  const ended = jobs.filter((m) => m.off).filter(not(live));
  const older = jobs.filter((m) => m.released && m.older).filter(not(live, ended.filter((m) => !m.older)));
  return {
    list, byId, vehicles, blueprints, builtAt: now, addShops,
    find: (kind, name) => byName.get(`${kind}|${norm(name)}`) ?? null,
    missions: live.filter((m) => !m.event), events: live.filter((m) => m.event), older, off: ended.filter(not(older)),
    versions: { game: raw.uexVersion?.live ?? null, wiki: raw.wikiVersion ?? null, update: patchOf(raw.applied) },
  };
}

/** The patch laid over the wiki's data, in short. `newer` means the wiki itself is still behind. */
const patchOf = (u) => (u ? { patch: u.patch, channel: u.channel, build: u.build, date: u.date, newer: u.newer } : null);

const richness = (e) => e.buy.length + e.sell.length + (e.cstoneSold ? 0.5 : 0) + (e.blueprintId ? 0.2 : 0) + (e.stats.length ? 0.1 : 0);

/**
 * The game files hold copies of the same item under other ids (ship-mounted versions, old ids).
 * Copies without prices fold into the one with prices, or into the cargo entry of the same name.
 */
function foldCopies(byId, byName) {
  const groups = Map.groupBy([...new Set(byId.values())].filter((e) => e.kind === 'item'), (e) => norm(e.name));
  for (const [name, group] of groups) {
    const cargo = byName.get(`commodity|${name}`);
    group.sort((a, b) => richness(b) - richness(a));
    const keep = cargo ?? group[0];
    for (const e of group) {
      if (e === keep || e.buy.length + e.sell.length > 0) continue;
      if (cargo && e.component) continue; // Mercury is a metal, and a cooler
      if (keep.type && e.type && keep.type !== e.type) continue;
      if (keep.blueprintId && e.blueprintId && keep.size !== e.size) continue; // BroadSpec is a radar in two sizes, each with a blueprint of its own
      for (const k of ['size', 'grade', 'itemClass', 'maker', 'type', 'component', 'blueprintId', 'cstoneId', 'cstoneSold', 'uuid']) {
        if (!keep[k] && e[k]) keep[k] = e[k];
      }
      if (!keep.stats.length) keep.stats = e.stats;
      for (const [id, x] of byId) if (x === e) byId.set(id, keep);
      if (!cargo) byName.set(`item|${name}`, keep);
    }
  }
}

/** CStone fills in shops only where UEX has no buy price, so one shop is never listed twice. */
function mergeCstone(e, page, read, now) {
  if (e.buy.some((o) => o.source === 'UEX')) return;
  e.buy = cstoneOffers(page, read, now);
  sortOffers(e);
}

module.exports = { buildCatalog, shipKey, describeTerminal, terminalsOf, placeIds, isOld, highFirst, lowFirst, usualOf };
