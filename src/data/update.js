'use strict';
// The wiki takes a while to publish a new patch. Until it does, this lays the changes of the newest
// live build over the wiki's data: new numbers, new things, and what was taken out.
const http = require('./http');
const { readBuild, FILES } = require('./dump');
const { norm, makerName } = require('./text');
const { shipKey } = require('./catalog');
const { kindName } = require('./labels');

const REPO = 'voidput/sc-gamedata-dumps';
const RELEASES = `https://api.github.com/repos/${REPO}/releases?per_page=60`;
const FILE = (build, name) => `https://raw.githubusercontent.com/${REPO}/${build}/data/game-${name}.json`;
const TEXTS = 'https://raw.githubusercontent.com/Azharran/sc-unpacked-data/HEAD/labels.json'; // the words the first one leaves out
const LAYOUT = 12; // raise when makeUpdate changes what it returns
const AT_ONCE = 4;
const SAME = 0.03; // the two sites round differently
const MOSTLY = 0.6; // this share of a number must agree with the wiki before the dump's newer one is trusted

const patchOf = (text) => (/^\d+(?:\.\d+)+/.exec(text ?? '')?.[0] ?? '').split('.').map(Number);
const compare = (a, b) => { for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0); return 0; };

/**
 * Which build to take the changes from, and which one the wiki's own data was made from. Once the wiki has
 * caught up they are the same build: then nothing has changed, but the facts the wiki lacks still come along.
 */
function pickBuilds(releases, wikiVersion) {
  const builds = (releases ?? []).filter((r) => !r.draft && !r.prerelease).flatMap((r) => {
    const m = /^([\d.]+)\s+(LIVE|HOTFIX)\b/.exec(r.name ?? '');
    return m ? [{ build: r.tag_name, patch: m[1], channel: m[2], date: r.published_at?.slice(0, 10) ?? null }] : [];
  }).sort((a, b) => compare(patchOf(b.build), patchOf(a.build)));
  const wiki = patchOf(wikiVersion);
  const [after] = builds;
  if (!after || !wiki[0] || compare(patchOf(after.patch), wiki) < 0) return null;
  const before = builds.find((b) => { const p = patchOf(b.patch); return p[0] === wiki[0] && p[1] === wiki[1]; });
  return before ? { after, before, newer: compare(patchOf(after.patch), wiki) > 0 } : null;
}

// The wiki pays the rep of one company to its owner. The game, and the wiki's own faction list, use the company's name.
const TRUE_NAMES = { 'Miles Eckhart': 'Eckhart Security' };
const withTrueNames = (m) => (m.reputation?.some((r) => TRUE_NAMES[r.faction]) ? { ...m, reputation: m.reputation.map((r) => ({ ...r, faction: TRUE_NAMES[r.faction] ?? r.faction })) } : m);

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const near = (a, b) => Math.abs(a - b) <= Math.max(0.06, Math.abs(b) * SAME);
const marks = (text) => (text == null ? null : String(text).replace(/~mission\(([^)]*)\)/g, '[$1]')); // the wiki writes these with brackets

/** The names the wiki gives to factions, learned from the jobs both know. */
function learnFactions(files, missions) {
  const wiki = new Map(missions.map((m) => [m.uuid, withTrueNames(m)]));
  const votes = new Map(); // record -> name -> count
  for (const c of files.contracts.contracts ?? []) {
    for (const r of c.results?.reputation ?? []) {
      const names = new Set((wiki.get(c.id)?.reputation ?? []).filter((x) => x.scope === r.scope && x.amount === r.amount).map((x) => x.faction));
      if (names.size !== 1) continue;
      const [name] = names;
      const count = votes.get(r.faction) ?? votes.set(r.faction, new Map()).get(r.faction);
      count.set(name, (count.get(name) ?? 0) + 1);
    }
  }
  return new Map([...votes].map(([record, names]) => [record, [...names].sort((a, b) => b[1] - a[1])[0][0]]));
}

/** Part numbers: only those where the dump's old value was the wiki's value too, so both mean the same thing. */
function partChanges(components, before, after) {
  const agree = new Map();
  for (const c of components) {
    for (const m of c.metrics ?? []) {
      const old = before.parts.get(c.uuid)?.[m.key];
      if (old == null) continue;
      const one = agree.get(`${c.type}.${m.key}`) ?? agree.set(`${c.type}.${m.key}`, { yes: 0, all: 0 }).get(`${c.type}.${m.key}`);
      one.all++;
      if (near(old, m.value)) one.yes++;
    }
  }
  const trusted = new Set([...agree].filter(([, n]) => n.yes / n.all >= MOSTLY).map(([key]) => key));
  const parts = {};
  for (const c of components) {
    for (const m of c.metrics ?? []) {
      const now = after.parts.get(c.uuid)?.[m.key];
      const was = before.parts.get(c.uuid)?.[m.key];
      // Two ways of rounding are no change. Where the sites differ from the start, the dump's own number keeps a list comparable.
      if (now == null || !trusted.has(`${c.type}.${m.key}`) || now === m.value || (now === was && near(now, m.value))) continue;
      (parts[c.uuid] ??= {})[m.key] = now;
    }
  }
  return { parts, skipped: [...agree.keys()].filter((key) => !trusted.has(key)).sort() };
}

const PATCH_NOTES = { Pelican: { cargo: 2 } }; // RSI's notes for 5.0.0: "size 3 rear module cargo bed that carries 2 SCU"
const SHIP_FIELDS = ['cargo', 'crewMin', 'role', 'career'];
const FLIGHT = ['scm', 'max', 'quantumSpeed', 'quantumRange']; // the files say it for the ship as it is sold, so they decide. For cargo they don't: they leave out some of the holds
const plainKey = (name) => shipKey(name, false);
function shipChanges(vehicles, before, after) {
  const ships = {};
  for (const v of vehicles) {
    const [was, now] = [before.ships.get(v.uuid), after.ships.get(v.uuid)];
    if (!now) continue;
    const change = {};
    for (const k of ['armor', 'guns', 'turrets', 'turn', 'missiles', 'claim']) if (now[k] != null) change[k] = now[k]; // the wiki's list doesn't have these, or older ones
    if (v.shield && now.shield && was?.shield && now.shield !== was.shield) change.shield = near(was.shield, v.shield) ? now.shield : Math.round(v.shield * (now.shield / was.shield));
    if (v.health && now.health && was?.health && now.health !== was.health) change.health = Math.round(v.health * (now.health / was.health));
    for (const k of SHIP_FIELDS) if (was && now[k] && !same(was[k], now[k])) change[k] = now[k];
    for (const k of FLIGHT) if (now[k] && (v[k] == null || !near(v[k], now[k]))) change[k] = now[k];
    if (Object.keys(change).length) ships[v.uuid] = change;
  }
  const known = new Set(vehicles.map((v) => norm(v.name)));
  const newShips = [];
  for (const s of after.ships.values()) {
    if (before.ships.has(s.uuid) || known.has(norm(s.name)) || !s.name) continue;
    known.add(norm(s.name));
    // A special edition is the plain ship with other parts, so what the dump doesn't list comes from that one.
    const plain = vehicles.filter((v) => plainKey(s.name).startsWith(`${plainKey(v.name)} `)).sort((a, b) => b.name.length - a.name.length)[0];
    const from = plain && /wikelo/i.test(s.name) ? { cargo: s.cargo || plain.cargo, crew: plain.crew, claim: s.claim ?? plain.claim, loaners: plain.loaners, ore: plain.ore, medical: plain.medical } : {};
    newShips.push({ ...s, ...from, ...(s.cargo == null ? PATCH_NOTES[s.name] : null), isNew: true });
  }
  return { ships, newShips };
}

const JOB_FIELDS = ['illegal', 'onceOnly', 'minutes', 'cost', 'maxPlayers', 'hasBlueprints', 'rewardMin', 'rewardMax'];
const EMPTY_TEXT = /^\s*(?:\[[^\]]*\]|TBD|WIP.*)\s*$/; // filled in by the game, or not written yet
/** What the wiki doesn't say about taking a job: which jobs come first, which one ends it, who must not know you, and where it is taken. */
const terms = ({ before, ends, rivals, board, onceOnly }) => ({ before, hasPrerequisites: before.length > 0, ...(ends.length && { ends }), ...(rivals.length && { rivals }), ...(board && { board }), ...(onceOnly && { onceOnly }) });

/** What the game files say better than the wiki does, whether or not the patch changed it. The wiki takes waiting times for seconds, for one. */
function facts(m, now) {
  const change = {};
  for (const k of ['crimeMin', 'crimeMax', 'places']) if (now[k] != null && !same(m[k], now[k])) change[k] = now[k];
  if (now.hauling.length || now.versions) change.hauling = now.hauling;
  if (now.group) change.group = now.group;
  if (!now.older) for (const k of ['shareable', 'cooldown', 'reach', 'oneTry', 'versions']) if (!same(m[k], now[k])) change[k] = now[k] ?? null;
  return change;
}

function jobChanges(missions, before, after, text) {
  const jobs = {};
  const gone = [];
  const copies = []; // other versions of a haul that is listed once, and hauls that were never finished
  for (const m of missions) {
    const [was, now] = [before.jobs.get(m.uuid), after.jobs.get(m.uuid)];
    if (!now) { if (was) gone.push(m.uuid); continue; }
    if (now.copyOf || now.template) { copies.push(m.uuid); continue; }
    const change = facts(m, now);
    if (now.systems.length && (!m.systems.length || (was && !same(was.systems, now.systems)))) change.systems = now.systems;
    if (now.event) change.event = true;
    if (now.older) change.older = true;
    if (now.needs.length) Object.assign(change, { needs: now.needs, standing: now.needs[0].name, minRep: now.needs[0].min, maxRep: now.needs[0].max });
    if (now.older && now.before.length) Object.assign(change, { before: now.before, hasPrerequisites: true });
    if (!now.older) {
      if (!now.released) { if (m.released) gone.push(m.uuid); continue; }
      if (!now.needs.length && was?.needs.length) Object.assign(change, { needs: [], standing: null, minRep: null, maxRep: null });
      for (const k of JOB_FIELDS) if (was && !same(was[k], now[k])) change[k] = now[k];
      if (was && !same(was.reputation, now.reputation)) change.reputation = now.reputation;
      Object.assign(change, terms(now));
      if (now.hard) change.hard = now.hard;
      if (now.payAbout) Object.assign(change, { payAbout: now.payAbout }, now.payRough && { payRough: true });
    }
    if (Object.keys(change).length) jobs[m.uuid] = change;
  }
  const known = new Set(missions.map((m) => m.uuid));
  const newJobs = [];
  for (const j of after.jobs.values()) {
    if (j.older || !j.released || j.copyOf || j.template || known.has(j.uuid)) continue;
    const isNew = !before.jobs.has(j.uuid);
    const { titleKey, textKey, ...rest } = j;
    const title = j.title ?? text(titleKey);
    if (!isNew && !title) continue; // the wiki left it out, and there is nothing to call it by
    const briefing = marks(text(textKey));
    newJobs.push({ ...rest, title: marks(title ?? '[Title]'), description: EMPTY_TEXT.test(briefing ?? '') ? null : briefing, giver: j.giver ?? j.faction, ...(isNew && { isNew }) });
  }
  return { jobs, gone, copies, newJobs };
}

/** Factions that hand out rep but have no page on the wiki, described by the words the game's own rep app shows. */
function moreFactions(factions, after, words) {
  const known = new Set(factions.map((f) => f.name));
  const prefix = new Map();
  for (const [key, value] of words) { const m = /^(.+)_repui_(?:display)?name(?:,p)?$/.exec(key); if (m && !prefix.has(value)) prefix.set(value, m[1]); }
  const fact = (name, ...fields) => {
    const got = fields.flatMap((f) => [`${prefix.get(name)}_repui_${f}`, `${prefix.get(name)}_repui_${f},p`]).map((k) => words.get(k)).find(Boolean);
    return got && !EMPTY_TEXT.test(got) ? got.trim() : null;
  };
  return [...after.lawful].filter(([name]) => name && !known.has(name)).map(([name, lawful]) => ({
    uuid: null, name, description: fact(name, 'description'), hq: fact(name, 'headquarters', 'hq', 'headquaters'), area: fact(name, 'area'), focus: fact(name, 'focus'), lawful, scope: null, ranks: [],
  }));
}

/** Rank names and amounts that moved. The same old rank must always lead to the same new one. */
function rankChanges(before, after) {
  const moves = new Map(); // "name|min" -> Set of new "name|min"
  for (const [record, was] of before.standings) {
    const now = after.standings.get(record);
    if (!was.name || !now?.name) continue;
    const key = `${was.name}|${was.min}`;
    (moves.get(key) ?? moves.set(key, new Set()).get(key)).add(`${now.name}|${now.min}`);
  }
  return Object.fromEntries([...moves].filter(([key, to]) => to.size === 1 && !to.has(key)).map(([key, [to]]) => { const cut = to.lastIndexOf('|'); return [key, { name: to.slice(0, cut), min: Number(to.slice(cut + 1)) }]; }));
}

/** What the shop lists leave out about a thing: what it is, who makes it, and whether this patch brought it. */
function thingFacts(raw, before, after) {
  const had = new Set([...before.items.values()].map((i) => i.id));
  const byId = new Map([...after.items.values()].map((i) => [i.id, i]));
  const listed = [...(raw.cstoneIndex ?? []).map((c) => c.id), ...(raw.uexItemPrices ?? []).map((p) => p.item_uuid), ...[...after.blueprints.values()].map((b) => b.outputUuid)];
  const things = {};
  for (const id of new Set(listed)) {
    const ship = after.ships.get(id); // some special editions have no page on the wiki
    const i = ship ? { type: 'Ship', manufacturerName: ship.maker } : byId.get(id);
    if (!i) continue;
    const maker = makerName(i.manufacturerName);
    const type = ship ? 'Ship' : kindName(i.type, i.subType);
    const fact = { ...(type && { type }), ...(maker && { maker }), ...(!had.has(id) && !before.ships.has(id) && { isNew: true }) };
    if (Object.keys(fact).length) things[id] = fact;
  }
  return things;
}

/** What changes hands in a trade. Names are left out: an item can be renamed without the trade changing. */
const deal = (t) => JSON.stringify([t.wants.map((w) => [w.uuid ?? w.name, w.count, w.scu]), t.gives.map((g) => [g.uuid ?? g.name, g.count])]);

function makeUpdate({ before: oldFiles, after: newFiles, raw, labels, info }) {
  const missions = raw.wikiMissions ?? [];
  const before = readBuild(oldFiles, { factions: learnFactions(oldFiles, missions) });
  const after = readBuild(newFiles, { factions: learnFactions(newFiles, missions) });
  const words = new Map(Object.entries(labels ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  const text = (key) => { // some keys end in ",P", and not always on both sides
    const k = String(key ?? '').toLowerCase().replace(/^@/, '').replace(/,p$/, '');
    return (k && (words.get(k) ?? words.get(`${k},p`))) || null;
  };

  const blueprints = {};
  const newBlueprints = [];
  const details = { blueprints: {}, ships: {}, gear: {} };
  const givers = new Map(); // blueprint -> jobs that can hand it out
  for (const p of Object.values(after.pools)) for (const b of p.blueprints) for (const [id] of p.jobs) (givers.get(b) ?? givers.set(b, new Set()).get(b)).add(id);
  const onWiki = new Map((raw.wikiBlueprints ?? []).map((b) => [b.uuid, b]));
  for (const b of after.blueprints.values()) {
    const missionCount = givers.get(b.uuid)?.size ?? 0;
    const was = before.blueprints.get(b.uuid);
    const recipe = was && (!same(was.ingredients, b.ingredients) || was.seconds !== b.seconds);
    if (!onWiki.has(b.uuid)) newBlueprints.push({ ...b, missionCount, ...(was ? {} : { isNew: true }) });
    else if (recipe) blueprints[b.uuid] = { missionCount, ingredients: b.ingredients, seconds: b.seconds, time: b.time };
    else if (onWiki.get(b.uuid).missionCount !== missionCount) blueprints[b.uuid] = { missionCount };
    if (!onWiki.has(b.uuid) || recipe) details.blueprints[b.uuid] = { parts: after.blueprintParts(b.uuid) };
  }

  const ships = shipChanges(raw.wikiVehicles ?? [], before, after);
  for (const s of ships.newShips) details.ships[s.uuid] = { slots: after.slots(s.uuid), description: text(after.shipText(s.uuid)) };
  const oldItems = new Set([...before.items.values()].map((i) => i.id));
  for (const [id, g] of after.gear) if (!oldItems.has(id)) details.gear[id] = { stats: g.stats, description: text(g.textKey) };

  const trades = {};
  for (const [id, t] of after.trades) {
    const was = before.trades.get(id);
    if (!was) trades[id] = t;
    else if (deal(was) !== deal(t)) trades[id] = { wants: t.wants, gives: t.gives, changed: true };
  }

  const known = new Set((raw.wikiPlaces ?? []).map((p) => norm(p.name)));
  return {
    layout: LAYOUT, ...info, ...partChanges(raw.wikiComponents ?? [], before, after), ...ships, ...jobChanges(missions, before, after, text),
    blueprints, newBlueprints, pieces: after.pieces, pools: after.pools, ranks: rankChanges(before, after), ladders: after.ladders, trades, newFactions: moreFactions(raw.wikiFactions ?? [], after, words), things: thingFacts(raw, before, after), hadShopList: !!raw.cstoneIndex,
    newPlaces: after.places.filter((p) => !known.has(norm(p.name))).map((p) => ({ ...p, ...(info.newer ? { isNew: true } : {}) })), details,
  };
}

const merge = (list, changes, added = []) => [...(list ?? []).map((x) => (changes[x.uuid] ? { ...x, ...changes[x.uuid] } : x)), ...added];

/** The wiki's data with the newer patch laid over it. Gives back what it got when the update is for something else, or was saved by an older version of the helper. */
function applyUpdate(raw, update) {
  if (!update?.build || update.layout !== LAYOUT || update.fits !== raw.wikiVersion) return raw;
  const gone = new Set(update.gone);
  const copies = new Set(update.copies);
  const moved = (r) => update.ranks[`${r.name}|${r.min}`] ?? r;
  const ranked = (m) => { const to = !update.jobs[m.uuid]?.needs && m.standing && update.ranks[`${m.standing}|${m.minRep}`]; return to ? { ...m, standing: to.name, minRep: to.min } : m; };
  return {
    ...raw,
    wikiComponents: (raw.wikiComponents ?? []).map((c) => (update.parts[c.uuid] ? { ...c, metrics: c.metrics.map((m) => ({ ...m, value: update.parts[c.uuid][m.key] ?? m.value })) } : c)),
    wikiVehicles: merge(raw.wikiVehicles, update.ships, update.newShips),
    wikiBlueprints: merge(raw.wikiBlueprints, update.blueprints, update.newBlueprints),
    wikiMissions: merge((raw.wikiMissions ?? []).filter((m) => !copies.has(m.uuid)), update.jobs, update.newJobs).map((m) => withTrueNames(ranked(m.released && gone.has(m.uuid) ? { ...m, released: false, off: true } : m))),
    wikiFactions: [...(raw.wikiFactions ?? []).map((f) => ({ ...f, ranks: (f.ranks ?? []).map(moved).map((r) => ({ name: r.name, min: r.min })) })), ...update.newFactions],
    wikiJobs: { ...raw.wikiJobs, ...Object.fromEntries(Object.entries(update.trades).map(([id, t]) => [id, { ...raw.wikiJobs?.[id], ...t }])) },
    wikiPlaces: [...(raw.wikiPlaces ?? []), ...update.newPlaces],
    copied: (raw.wikiMissions ?? []).filter((m) => copies.has(m.uuid)), // their code names say around which planets a haul can go
    ladders: update.ladders, pieces: update.pieces ?? {}, applied: update,
  };
}

/** Fetch the two builds and work out the difference. Only the difference is kept. */
async function loadUpdate(store, getJson = http.getJson) {
  const read = (name) => store.read(name)?.data;
  const fits = read('wikiVersion');
  if (!fits) throw new Error('the wiki has to load first');
  const builds = pickBuilds(await getJson(RELEASES), fits);
  if (!builds) return { layout: LAYOUT, build: null, fits };
  const saved = read('gameUpdate');
  const complete = saved?.hadShopList || !read('cstoneIndex'); // on the very first start that list may still be on its way
  if (complete && saved?.build === builds.after.build && saved.fits === fits && saved.layout === LAYOUT) return saved;
  const fetchBuild = async (build) => Object.fromEntries(await http.pool(FILES, AT_ONCE, async (name) => [name, await getJson(FILE(build, name))]));
  const before = await fetchBuild(builds.before.build);
  const after = builds.newer ? await fetchBuild(builds.after.build) : before;
  const labels = await getJson(TEXTS).catch(() => null);
  const raw = Object.fromEntries(['wikiMissions', 'wikiComponents', 'wikiVehicles', 'wikiBlueprints', 'wikiPlaces', 'wikiFactions', 'cstoneIndex', 'uexItemPrices'].map((name) => [name, read(name)]));
  return makeUpdate({ before, after, raw, labels, info: { fits, ...builds.after, base: builds.before.build, newer: builds.newer } });
}

module.exports = { shipChanges, LAYOUT, FILE, pickBuilds, makeUpdate, applyUpdate, loadUpdate, learnFactions, withTrueNames };
