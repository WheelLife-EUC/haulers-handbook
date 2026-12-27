'use strict';
const { getJson, pool } = require('./http');
const { fetchCstoneIndex } = require('./cstone');
const { metricsFor, COMPONENT_TYPES } = require('./metrics');
const { slimPlaces } = require('./deposits');
const { slimCommodity, slimMiningGear, miningMetrics } = require('./mining');
const { slimFaction } = require('./rep');
const { slimJob, WIKELO } = require('./wikelo');
const { loadUpdate, FILE, LAYOUT: UPDATE_LAYOUT } = require('./update');
const { readLoot, source: LOOT } = require('./loot');
const { readKeys, source: KEYS } = require('./keys');
const { readLaw, source: LAW } = require('./law');
const { readMap, source: MAP } = require('./travel');
const { readKit, source: KIT } = require('./kit');
const UEX = 'https://api.uexcorp.space/2.0';
const WIKI = 'https://api.star-citizen.wiki/api';
const HOUR = 3600000;
const WEEK = 168; // hours. The wiki's game data only changes with the game, and a new version is fetched right away
const MONTH = 720;
const DETAILS_AT_ONCE = 4;

// --- What a list has to look like ---
const UNREADABLE = 'the site sent something the helper cannot read';
const isRow = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);
const isText = (x) => typeof x === 'string';
const isList = (x) => Array.isArray(x) && !x.includes(null);
const most = (good, all) => good.length * 2 > all.length; // when it's fewer, the site writes its lists another way now and none of it can be trusted
const isNamed = (x) => isList(x) && x.every((y) => isList(y) && isText(y[0]));
/**
 * Keeps the rows that have these texts and lists, so a bad row costs only itself. A number, or a text in `some`, may be missing here and there, but is never something else.
 * A number in `maybe` may even be missing everywhere. `named` are lists of short lists that start with a text.
 */
const rows = ({ text = [], some = [], number = [], maybe = [], list = [], named = [] }) => {
  const fits = (r) => { // plain loops: this runs over 50,000 rows at every start
    if (!isRow(r)) return false;
    for (const k of text) if (!isText(r[k])) return false;
    for (const k of some) if (r[k] != null && !isText(r[k])) return false;
    for (const k of number) if (r[k] != null && !Number.isFinite(r[k])) return false;
    for (const k of maybe) if (r[k] != null && !Number.isFinite(r[k])) return false;
    for (const k of list) if (!isList(r[k])) return false;
    for (const k of named) if (r[k] != null && !isNamed(r[k])) return false;
    return true;
  };
  return (data) => {
    const all = isRow(data) && Object.keys(data).every((k) => /^\d+$/.test(k)) ? Object.values(data) : data; // some sites number their lists
    const good = Array.isArray(all) ? all.filter(fits) : [];
    return most(good, all) && number.every((k) => good.some((r) => r[k] != null)) ? good : null;
  };
};
/** The same for things that are kept by their id. */
const byId = (fits) => (data) => {
  const all = isRow(data) ? Object.keys(data) : [];
  const good = all.filter((id) => fits(data[id]));
  return !most(good, all) ? null : good.length === all.length ? data : Object.fromEntries(good.map((id) => [id, data[id]]));
};
/** What can be used of a list, or null. */
const fit = (source, data) => (source.keep && data != null ? source.keep(data) : data);
const spots = rows({ text: ['name'], number: ['id'] });
const kitRows = (maybe, some) => rows({ text: ['name', 'kind'], some, maybe, list: ['looks'], named: ['looks', 'effects'] });
const KIT_ROWS = {
  guns: kitRows(['size', 'shot', 'pellets', 'rate', 'dps', 'charge', 'mag', 'full', 'far', 'gone', 'room'], ['type', 'fire']),
  suits: kitRows(['less', 'cold', 'hot', 'rads', 'scrub', 'store', 'g'], ['weight']),
  meds: kitRows(['drug', 'food', 'water'], ['cure']),
};

const isSalvageJob = (m) => m.type === 'Salvage' || /salvag|wreck/i.test(m.title ?? '');
const wikiDetail = async (kind, uuid) => (await getJson(`${WIKI}/${kind}/${encodeURIComponent(uuid)}`)).data;

const uex = (path) => async () => {
  const got = await getJson(`${UEX}/${path}`);
  if (got.status !== 'ok') throw new Error(`UEX answered "${got.status}"`);
  return got.data;
};

/** What was reported of one cargo at one shop since the game has its newest version. A shop of which nobody said anything has an empty list. */
const pastRows = rows({ number: ['date_added'], maybe: ['price_buy', 'price_sell', 'scu_buy', 'scu_sell', 'status_buy', 'status_sell'] });
async function pricePast(terminal, commodity) {
  const got = await uex(`commodities_prices_history?id_terminal=${Number(terminal)}&id_commodity=${Number(commodity)}`)();
  const list = Array.isArray(got) && !got.length ? got : pastRows(got);
  if (!list) throw new Error(UNREADABLE);
  return list;
}

/**
 * One list made of many small pages. A page that fails gets another try at the end, and is left out if that fails too.
 * When more than one in twenty fail, or the site stops answering, there is no list and the old copy stays.
 */
async function collect(items, fn) {
  const late = [];
  const got = await pool(items, DETAILS_AT_ONCE, async (x, i) => { try { return await fn(x); } catch (err) { if (err.silent || late.push(i) > items.length / 20) throw err; return null; } });
  for (const i of late) try { got[i] = await fn(items[i]); } catch (err) { if (err.silent) throw err; }
  return got.filter((x) => x != null);
}

/** A whole list. The first page says how many there are, the rest come a few at a time. */
async function wikiAll(path, size, slim) {
  const page = (n) => getJson(`${WIKI}/${path}${path.includes('?') ? '&' : '?'}limit=${size}&page%5Bnumber%5D=${n}`);
  const first = await page(1);
  const rest = await pool(Array.from({ length: Math.max(0, (first.meta?.last_page ?? 1) - 1) }, (_, i) => i + 2), DETAILS_AT_ONCE, async (n) => (await page(n)).data.map(slim));
  return [first.data.map(slim), ...rest].flat();
}

/** Something read straight from the files of the newest build. */
const fromBuild = (source, files, read, keep) => ({
  ...source, keep, queue: 'wiki', tagFrom: 'gameUpdate',
  load: async (store) => {
    const build = store.read('gameUpdate')?.data?.build;
    if (!build) throw new Error('the newest patch has to load first');
    return read(Object.fromEntries(await pool(files, 2, async (name) => [name, await getJson(FILE(build, name))])));
  },
});

const slimComponent = (i) => {
  const mining = i.type === 'WeaponMining' || i.type === 'MiningModifier' ? slimMiningGear(i) : undefined;
  return {
    uuid: i.uuid, name: i.name, type: i.type, subType: i.sub_type, size: i.size, grade: i.grade,
    itemClass: i.class ?? null, maker: i.manufacturer?.name ?? null,
    requiredTags: i.required_tags ?? [], lootable: !!i.is_lootable, metrics: mining ? miningMetrics(mining) : metricsFor(i), mining,
  };
};
const slimVehicle = (v) => ({
  uuid: v.uuid, name: v.name, slug: v.slug, maker: v.manufacturer?.name ?? null, cargo: v.cargo_capacity ?? 0,
  crewMin: v.crew?.min ?? null, crew: v.crew?.max ?? null, role: v.role ?? null, career: v.career ?? null, health: v.health ?? null, shield: v.shield_hp ?? null,
  scm: v.speed?.scm ?? null, max: v.speed?.max ?? null, length: v.dimension?.length ?? null, width: v.dimension?.width ?? null, height: v.dimension?.height ?? null,
  quantumSpeed: v.quantum?.quantum_speed ? v.quantum.quantum_speed / 1000 : null, quantumRange: v.quantum?.quantum_range ? v.quantum.quantum_range / 1e9 : null, // km/s and million km
  claim: v.insurance?.claim_time != null ? { minutes: v.insurance.claim_time, fastMinutes: v.insurance.expedite_time ?? null, fastCost: v.insurance.expedite_cost ?? null } : null,
  loaners: (v.loaner ?? []).map((l) => ({ uuid: l.uuid, name: l.name })), status: v.production_status?.en_EN ?? null, ore: v.ore_capacity ?? null, medical: v.max_medical_tier ?? null,
});
const slimBlueprint = (b) => ({
  uuid: b.uuid, outputUuid: b.output_item_uuid, name: b.output_name, seconds: b.craft_time_seconds,
  time: b.craft_time_label, isDefault: !!b.is_available_by_default, missionCount: b.unlocking_missions_count ?? 0,
  type: b.output?.type_label ?? null,
  ingredients: (b.ingredients ?? []).map((i) => ({ name: i.name ?? 'Unnamed material', uuid: i.item_uuid, scu: i.quantity_scu, count: i.quantity })),
});
/** The wiki reads the game's minutes as seconds, so waiting times are left to the game files. It also says "can't be shared" where the game says nothing. */
const slimMission = (m) => ({
  uuid: m.uuid, title: m.title, description: m.description, debug: m.debug_name ?? null, giver: m.mission_giver, faction: m.faction?.name ?? null, factionUuid: m.faction?.uuid ?? null,
  type: m.reward_scope ?? null, illegal: !!m.illegal, shareable: m.shareable ? true : null, onceOnly: !!m.once_only,
  enemyMin: m.enemy_count_min, enemyMax: m.enemy_count_max, defend: !!m.has_defend_objective,
  rewardMin: m.reward_min, rewardMax: m.reward_max, currency: m.reward_currency, minutes: m.time_to_complete_minutes,
  systems: m.star_systems ?? [], hasBlueprints: !!m.has_blueprints, hasPrerequisites: !!m.has_prerequisites,
  hauling: m.hauling_summary ?? [], standing: m.min_standing?.name ?? null, minRep: m.min_standing?.min_reputation ?? null, maxRep: m.max_standing?.min_reputation ?? null, cost: m.cost,
  maxPlayers: m.max_players_per_instance, cooldown: null, prison: !!m.available_in_prison,
  failIfCriminal: !!m.fail_if_became_criminal, released: m.released !== false && !m.not_for_release && !m.work_in_progress,
  reputation: (m.reputation_gained ?? []).map((r) => ({ faction: r.faction, amount: r.amount, scope: r.scope ?? null })),
  crimeMin: m.min_crime_stat ?? null, crimeMax: m.max_crime_stat ?? null, url: m.web_url,
});

const SOURCES = [
  { name: 'uexVersion', label: 'UEX game version', host: 'uex', maxAgeHours: 12, load: uex('game_versions'), keep: (d) => (isRow(d) ? d : null) },
  { name: 'uexCommodityPrices', label: 'UEX cargo prices', host: 'uex', maxAgeHours: 2, load: uex('commodities_prices_all'), keep: rows({ text: ['commodity_name'], number: ['price_buy', 'price_sell'] }) },
  { name: 'uexItemPrices', label: 'UEX item prices', host: 'uex', maxAgeHours: 6, load: uex('items_prices_all'), keep: rows({ text: ['item_name'], number: ['price_buy'] }) },
  { name: 'uexTerminals', label: 'UEX shops', host: 'uex', maxAgeHours: 48, load: uex('terminals'), keep: spots },
  { name: 'uexCategories', label: 'UEX categories', host: 'uex', maxAgeHours: 48, load: uex('categories'), keep: spots },
  { name: 'uexCommodities', label: 'UEX commodities', host: 'uex', maxAgeHours: 48, load: uex('commodities'), keep: spots },
  { name: 'uexVehicles', label: 'UEX ships', host: 'uex', maxAgeHours: 48, load: uex('vehicles'), keep: rows({ text: ['name', 'name_full'], number: ['id'] }) },
  { name: 'uexVehicleBuy', label: 'UEX ship prices', host: 'uex', maxAgeHours: 24, load: uex('vehicles_purchases_prices_all'), keep: rows({ number: ['id_vehicle', 'price_buy'] }) },
  { name: 'uexVehicleRent', label: 'UEX rental prices', host: 'uex', maxAgeHours: 24, load: uex('vehicles_rentals_prices_all'), keep: rows({ number: ['id_vehicle', 'price_rent'] }) },
  { name: 'uexRawPrices', label: 'UEX raw ore prices', host: 'uex', maxAgeHours: 6, load: uex('commodities_raw_prices_all'), keep: rows({ text: ['commodity_name'], number: ['price_sell'] }) },
  { name: 'uexRefineryYields', label: 'UEX refinery bonuses', host: 'uex', maxAgeHours: 12, load: uex('refineries_yields'), keep: rows({ text: ['commodity_name'], number: ['value'] }) },
  { name: 'uexRefineryCapacities', label: 'UEX refinery load', host: 'uex', maxAgeHours: 12, load: uex('refineries_capacities'), keep: rows({ number: ['id_terminal', 'value'] }) },
  { name: 'uexRefineryMethods', label: 'UEX refining methods', host: 'uex', maxAgeHours: 168, load: uex('refineries_methods'), keep: rows({ text: ['name'] }) },
  { name: 'uexFuel', label: 'UEX fuel prices', host: 'uex', maxAgeHours: 24, load: uex('fuel_prices_all'), keep: rows({ text: ['commodity_name'], number: ['price_buy'] }) },
  { name: 'uexCities', label: 'UEX cities', host: 'uex', maxAgeHours: 72, load: uex('cities'), keep: spots },
  { name: 'uexStations', label: 'UEX stations', host: 'uex', maxAgeHours: 72, load: uex('space_stations'), keep: spots },
  { name: 'uexOutposts', label: 'UEX outposts', host: 'uex', maxAgeHours: 72, load: uex('outposts'), keep: spots },
  { name: 'uexPoi', label: 'UEX points of interest', host: 'uex', maxAgeHours: 72, load: uex('poi'), keep: spots },
  { name: 'uexJumpPoints', label: 'UEX jump points', host: 'uex', maxAgeHours: 168, load: uex('jump_points'), keep: rows({ text: ['star_system_origin_name', 'star_system_destination_name'] }) },
  { name: 'cstoneIndex', label: 'CStone item list', host: 'cstone', maxAgeHours: 48, load: fetchCstoneIndex, keep: rows({ text: ['id', 'name'] }) },
  { name: 'wikiVersion', label: 'Wiki game version', host: 'wiki', maxAgeHours: 12,
    load: async () => { const g = (await getJson(`${WIKI}/game-versions`)).data; return (g.find((v) => v.is_default) ?? g[0]).code; }, keep: (d) => (isText(d) ? d : null) },
  { name: 'wikiBlueprints', label: 'Wiki blueprints', host: 'wiki', maxAgeHours: WEEK, tagFrom: 'wikiVersion', load: () => wikiAll('blueprints', 200, slimBlueprint), keep: rows({ text: ['uuid'], some: ['name', 'type'], list: ['ingredients'] }) },
  { name: 'wikiComponents', label: 'Wiki ship parts', host: 'wiki', maxAgeHours: WEEK, tagFrom: 'wikiVersion', shape: 3,
    load: async () => { const all = []; for (const t of COMPONENT_TYPES) all.push(...await wikiAll(`items?filter%5Btype%5D=${t}`, 200, slimComponent)); return all; }, keep: rows({ text: ['uuid', 'name'], list: ['metrics'] }) },
  { name: 'wikiVehicles', label: 'Wiki ships', host: 'wiki', maxAgeHours: WEEK, tagFrom: 'wikiVersion', shape: 2, load: () => wikiAll('vehicles', 50, slimVehicle), keep: rows({ text: ['uuid', 'name', 'slug'] }) },
  { name: 'wikiMissions', label: 'Wiki missions', host: 'wiki', maxAgeHours: WEEK, tagFrom: 'wikiVersion', shape: 3, load: () => wikiAll('missions?filter%5Bgrouped%5D=false', 200, slimMission), keep: rows({ text: ['uuid', 'title'], some: ['description'], list: ['systems', 'hauling', 'reputation'] }) }, // one title can stand for many jobs, and the wiki shows only one of them unless asked
  { name: 'wikiCommodities', label: 'Wiki ores and goods', host: 'wiki', maxAgeHours: WEEK, tagFrom: 'wikiVersion', load: () => wikiAll('commodities', 200, slimCommodity), keep: rows({ text: ['name'], list: ['methods'] }) },
  { name: 'wikiPlaces', label: 'Wiki deposits', host: 'wiki', maxAgeHours: MONTH, tagFrom: 'wikiVersion', shape: 2,
    load: async () => {
      const ids = await wikiAll('locations?filter%5Bhas_resources%5D=true', 200, (l) => l.uuid);
      return (await collect(ids, async (id) => slimPlaces((await getJson(`${WIKI}/locations/${id}?include=resources`)).data))).flat();
    }, keep: rows({ text: ['uuid', 'name', 'system'], list: ['groups'] }) },
  { name: 'wikiFactions', label: 'Wiki factions', host: 'wiki', maxAgeHours: MONTH, tagFrom: 'wikiVersion', shape: 1,
    load: (store) => {
      const ids = [...new Set((store.read('wikiMissions')?.data ?? []).map((m) => m.factionUuid).filter(Boolean))];
      return collect(ids, async (id) => slimFaction(await wikiDetail('factions', id)));
    }, keep: rows({ text: ['name'], some: ['scope'], list: ['ranks'] }) },
  { name: 'wikiJobs', label: 'Wiki trades and salvage jobs', host: 'wiki', maxAgeHours: MONTH, tagFrom: 'wikiVersion', shape: 2,
    load: async (store) => {
      const wanted = (store.read('wikiMissions')?.data ?? []).filter((m) => m.released && (m.faction === WIKELO || isSalvageJob(m)));
      const jobs = await collect(wanted, async (m) => slimJob(await wikiDetail('missions', m.uuid)));
      return Object.fromEntries(jobs.map((j) => [j.uuid, j]));
    }, keep: byId((j) => isRow(j) && isList(j.wants) && isList(j.gives)) },
  // What the newest patch changed. It is measured against the wiki's data, so it waits until that is in.
  { name: 'gameUpdate', label: 'Newest patch, from the game files', host: 'github', queue: 'wiki', maxAgeHours: 24, tagFrom: 'wikiVersion', shape: UPDATE_LAYOUT, load: (store) => loadUpdate(store), keep: (d) => (isText(d?.build) ? d : null) },
  fromBuild(LOOT, LOOT.files, readLoot, byId((l) => isList(l) && l.every((x) => isText(x.where)))),
  fromBuild(KEYS, [KEYS.file], (files) => readKeys(files[KEYS.file]), rows({ text: ['action', 'group'], list: ['keys', 'also'] })),
  fromBuild(LAW, [LAW.file], (files) => readLaw(files[LAW.file]), rows({ text: ['crime', 'kind'], list: ['where'] })),
  fromBuild(KIT, KIT.files, readKit, (d) => { const [guns, suits, meds] = ['guns', 'suits', 'meds'].map((k) => KIT_ROWS[k](d[k] ?? [])); return guns && suits && meds && { guns, suits, meds }; }),
  fromBuild(MAP, MAP.files, readMap, (d) => {
    const places = rows({ text: ['name', 'system'], some: ['on', 'body'], number: ['x', 'y', 'z'], maybe: ['size'] })(d.places ?? []);
    const drives = rows({ text: ['name'], number: ['speed'], list: ['ships'] })(d.drives ?? []);
    return places && drives && { places, drives };
  }),
];

const isEmpty = (d) => d == null || (Array.isArray(d) && d.length === 0) || (typeof d === 'object' && Object.keys(d).length === 0);

/** What a saved copy must be marked with to still count: the game version or build it came from, and our layout for it. */
const wantedTag = (s, store) => {
  const from = s.tagFrom && store.read(s.tagFrom)?.data;
  return [from?.build ?? from, s.shape && `layout ${s.shape}`].filter(Boolean).join(' / ') || undefined;
};

/** Why something failed, in words. What isn't one of our own messages comes from an answer nobody was ready for. */
const reason = (err) => (err.code ? 'it could not be saved on this PC' : err.name === 'Error' ? err.message : UNREADABLE);

/**
 * Fetch whatever is out of date, and `again` in any case. A source that fails keeps its last saved copy.
 * `onHost` gets the results so far each time one more site is through, but not after the last one.
 */
async function refresh(store, { sources = SOURCES, force = false, again = [], onProgress = () => {}, onHost = () => {} } = {}) {
  const results = [];
  const silent = new Map(); // sites that did not answer at all. Waiting two minutes for each of their lists would take half an hour
  const one = async (s) => {
    const got = store.read(s.name);
    const saved = isEmpty(fit(s, got?.data)) ? null : got; // a copy that is no good counts as none
    const base = { name: s.name, label: s.label ?? s.name };
    const tag = wantedTag(s, store);
    const age = Date.now() - (saved?.savedAt ?? 0); // below zero after the clock of this PC was wrong
    if (!force && !again.includes(s.name) && saved && saved.tag === tag && age >= 0 && age < s.maxAgeHours * HOUR) {
      results.push({ ...base, ok: true, savedAt: saved.savedAt, error: null, fetched: false });
      return;
    }
    onProgress(base.label, results);
    try {
      if (silent.has(s.host)) throw silent.get(s.host);
      const sent = await s.load(store);
      const data = fit(s, sent);
      if (isEmpty(data)) throw new Error(isEmpty(sent) ? 'the answer was empty' : UNREADABLE);
      store.write(s.name, data, tag);
      results.push({ ...base, ok: true, savedAt: Date.now(), error: null, fetched: true });
    } catch (err) {
      if (err.silent) silent.set(s.host, err);
      results.push({ ...base, ok: false, savedAt: saved?.savedAt ?? null, error: reason(err), fetched: false, silent: silent.has(s.host), cut: !!silent.get(s.host)?.cut });
    }
    onProgress(base.label, results);
  };
  // Sites run side by side, but each site gets one request at a time.
  const hosts = Map.groupBy(sources, (s) => s.queue ?? s.host);
  let left = hosts.size;
  await Promise.all([...hosts.values()].map(async (list) => { for (const s of list) await one(s); if (--left) onHost([...results]); }));
  return results;
}

const readAll = (store) => Object.fromEntries(SOURCES.map((s) => [s.name, store.read(s.name)?.data]));

module.exports = { SOURCES, UNREADABLE, reason, refresh, fit, rows, collect, readAll, wikiDetail, pricePast, isSalvageJob, slimMission, slimVehicle, slimComponent };
