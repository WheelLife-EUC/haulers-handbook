'use strict';
// Reads one build of the public game data dump (github.com/voidput/sc-gamedata-dumps) into the shapes
// the wiki sources have, so a newer patch can be laid over the wiki's data.
const { LABELS, sortSlots } = require('./ships');
const { WIKELO } = require('./wikelo');
const { workedPay, isRough } = require('./pay');

const { norm } = require('./text');

const MINUTE = 60; // the job files count waiting times in minutes: 2880 and 10080 are two days and a week
const FILES = ['item-tags', 'ship-components', 'weapons', 'armor', 'ships', 'commodities', 'reputation', 'missions', 'contracts', 'wikelo-trades', 'blueprints', 'mining-spawns'];

const last = (record) => String(record ?? '').split('.').pop();
const code = (record) => last(record).toLowerCase();
const round = (n, digits = 1) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10 ** digits) / 10 ** digits : null);
const numbers = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number' && Number.isFinite(v)));
const words = (text) => text.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim();
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const push = (map, key, value) => (map.get(key) ?? map.set(key, []).get(key)).push(value);

function timeLabel(seconds) {
  if (!(seconds > 0)) return null;
  const parts = [[86400, 'day'], [3600, 'hour'], [60, 'minute'], [1, 'second']];
  let rest = Math.round(seconds);
  return parts.flatMap(([size, unit]) => { const n = Math.floor(rest / size); rest -= n * size; return n ? [`${n} ${unit}${n === 1 ? '' : 's'}`] : []; }).join(' ');
}

// --- Ship parts: the same numbers as metrics.js, read from this dump's own field names ---
const PART_NUMBERS = {
  shields: (x) => ({ hp: x.stats?.MaxShieldHealth, regen: x.stats?.MaxShieldRegen, delay: x.stats?.DamagedRegenDelay }),
  coolers: (x) => ({ cooling: x.stats?.coolantOutput }),
  powerPlants: (x) => ({ power: x.stats?.powerOutput }),
  quantumDrives: ({ stats: s = {} }) => ({ speed: s.driveSpeed / 1000, spool: s.spoolUpTime, cooldown: s.cooldownTime, fuel: s.quantumFuelRequirement }),
  missileRacks: (x) => ({ count: x.stats?.missileCount, msize: x.stats?.missileSize }),
  radars: ({ detail: d }) => ({ ir: d?.signatureDetectionByType?.ir?.sensitivity, em: d?.signatureDetectionByType?.em?.sensitivity }),
};
function readParts(files) {
  const out = new Map();
  for (const [list, pick] of Object.entries(PART_NUMBERS)) for (const x of files['ship-components'][list] ?? []) out.set(x.id, numbers(pick(x)));
  for (const g of files.weapons.shipWeapons ?? []) if (g.type === 'WeaponGun') out.set(g.id, numbers({ dps: round(g.dps), sustained: round(g.sustainedDps), alpha: round(g.alpha), range: round(g.range, 0), velocity: round(g.speed, 0) }));
  for (const m of files.weapons.missiles ?? []) out.set(m.id, numbers({ damage: round(m.damageTotal), speed: m.speed, lock: m.lockTime, range: m.lockRangeMax }));
  return out;
}

// --- Ships ---
const NOT_FLOWN = /_(?:PU|AI|NPC|CRIM|CIV|UEE|Boarded|Unmanned|Derelict|Wreck|Template|Story|Survey|FirstLegion|FrontierFighters|Moraine)(?:_|$)/i; // copies only the game itself flies or wrecks
const MOST_SHIELDS = 2; // a ship with more generators keeps the rest as spares
/** "MISC PELICAN" is the maker and a shouted name; other sites just say "Pelican". */
function shipName(v) {
  const [first, ...rest] = String(v.displayName ?? v.name ?? '').trim().split(' ');
  const maker = [v.manufacturerCode, String(v.manufacturerName ?? '').split(' ')[0]].map((m) => String(m ?? '').toLowerCase().replace(/_\d+$/, ''));
  const known = rest.length && (maker.includes(first.toLowerCase()) || /^(?:MISC|RSI|ARGO|CNOU|C\.O\.|Greycat|Mirai|Gatac|Esperia|Aopoa|Banu|Vanduul|Tumbril|Kruger)$/i.test(first));
  return (known ? rest : [first, ...rest]).map((w) => (/^[A-Z]{5,}$/.test(w) ? capital(w.toLowerCase()) : w)).join(' ');
}
const fold = (list) => (list ?? []).flatMap((x) => Array.from({ length: x.count ?? 1 }, () => x));
const SLOT_LISTS = { weapons: 'WeaponGun', shields: 'Shield', powerPlants: 'PowerPlant', coolers: 'Cooler', quantumDrives: 'QuantumDrive', radars: 'Radar', lifeSupport: 'LifeSupportGenerator' };
const canSwap = (port) => (port.flags ?? []).some((f) => /^\$?editable$/.test(f));

function shipReader(files) {
  const parts = new Map(); // class name -> part record
  for (const list of Object.values(files['ship-components'])) if (Array.isArray(list)) for (const x of list) if (x?.recordName) parts.set(code(x.recordName), x);
  for (const g of files.weapons.shipWeapons ?? []) if (g.recordName && !parts.has(code(g.recordName))) parts.set(code(g.recordName), g);
  const guns = new Map((files['item-tags'].items ?? []).map((i) => [i.className.toLowerCase(), i]));
  const partOf = (item) => parts.get(code(item)) ?? guns.get(code(item)) ?? null;
  const claimOf = (i) => (i?.baseWaitTimeMinutes ? { minutes: i.baseWaitTimeMinutes, fastMinutes: i.mandatoryWaitTimeMinutes ?? null, fastCost: i.baseExpeditingFee ?? null } : null);
  const steady = new Map((files.weapons.shipWeapons ?? []).map((g) => [code(g.recordName), g.sustainedDps]));
  /** Damage a second of the guns it comes with, for as long as they can keep it up. Null if one of them isn't known. */
  const damage = (v, ...who) => {
    const all = (v.loadout?.weapons ?? []).filter((w) => w.type === 'WeaponGun').flatMap((w) => (w.stations ?? []).filter((s) => who.includes(s.control)).map(() => steady.get(code(w.item)) ?? NaN));
    return round(all.reduce((a, b) => a + b, 0)) || null;
  };
  const real = (files.ships.vehicles ?? []).filter((v) => !v.isTemplate && !NOT_FLOWN.test(last(v.recordName)));

  const ships = new Map(real.map((v) => {
    const shields = fold(v.loadout?.shields).map((s) => partOf(s.item)?.stats?.MaxShieldHealth ?? 0).sort((a, b) => b - a);
    const drive = partOf(v.loadout?.quantumDrives?.[0]?.item)?.stats;
    const hull = files.ships.hullDefinitions?.[v.hull?.definition] ?? [];
    return [v.id, {
      uuid: v.id, name: shipName(v), slug: code(v.recordName).replace(/_/g, '-'), maker: v.manufacturerName ?? null, cargo: v.totals?.cargoScu ?? null, crewMin: v.crewSize ?? null, crew: null,
      role: v.role ?? null, career: v.career ?? null, health: hull.reduce((sum, p) => sum + (p.health ?? 0), 0) || null, armor: v.armor?.health ?? null, shield: shields.slice(0, MOST_SHIELDS).reduce((a, b) => a + b, 0) || null,
      scm: v.flight?.scmSpeed ?? null, max: v.flight?.maxSpeed ?? null, length: v.boundingBox?.y ?? null, width: v.boundingBox?.x ?? null, height: v.boundingBox?.z ?? null,
      quantumSpeed: drive?.driveSpeed ? drive.driveSpeed / 1000 : null, quantumRange: drive?.quantumFuelRequirement && v.totals?.quantumFuel ? v.totals.quantumFuel / drive.quantumFuelRequirement : null,
      guns: damage(v, 'pilot'), turrets: damage(v, 'manned', 'remote'), turn: v.flight?.pitch ?? null, missiles: v.totals?.missiles || null, claim: claimOf(v.insurance),
      loaners: [], status: 'flight-ready', ore: null, medical: null,
    }];
  }));

  const byId = new Map(real.map((v) => [v.id, v]));
  /** The dump lists what a ship is sold with, not the slots themselves, so a slot is as big as the part in it. */
  function slots(uuid) {
    const v = byId.get(uuid);
    if (!v) return [];
    const out = [];
    const add = (type, x, name) => out.push({
      id: `d${out.length}`, name, label: LABELS[type], type, min: x.size ?? 0, max: x.size ?? 0, note: null, subTypes: [], stockUuid: partOf(x.item)?.id ?? null, stockName: x.name ?? partOf(x.item)?.name ?? null, tags: [],
    });
    for (const [list, kind] of Object.entries(SLOT_LISTS)) {
      for (const x of v.loadout?.[list] ?? []) for (const port of (x.ports ?? []).filter(canSwap)) add(LABELS[x.type] ? x.type : kind, x, port.name);
    }
    const racks = Map.groupBy((v.loadout?.missiles ?? []).filter((m) => m.rack), (m) => m.rack);
    for (const [rack, missiles] of racks) {
      const r = partOf(rack);
      const held = missiles.reduce((n, m) => n + (m.count ?? 1), 0);
      for (let i = 0; r && i < Math.round(held / (r.stats?.missileCount || held)); i++) add('MissileLauncher', { item: rack, name: r.name, size: r.size }, `rack ${i + 1}`);
    }
    return sortSlots(out);
  }
  const text = (uuid) => byId.get(uuid)?.descriptionKey ?? (byId.has(uuid) ? `vehicle_desc${code(byId.get(uuid).recordName)}` : null);
  return { ships, slots, shipText: text, shipByCode: new Map((files.ships.vehicles ?? []).map((v) => [code(v.recordName), { id: v.id, name: shipName(v) }])) };
}

// --- Names of factions and ranks ---
const FACTIONS = {
  FactionReputation_Wikelo: WIKELO, FactionReputation_Guild_Industrial: 'United Resource Workers', FactionReputation_Guild_Science: 'Academy of Science',
  FactionReputation_Guild_Transport: 'Interstellar Transport Guild', FactionReputation_Guild_Mercenary: 'Mercenary Guild', FactionReputation_Guild_Sports: 'Imperial Sports Federation',
};
/** What a faction is called: the dump's own list, else the name on its contracts, else the words in its record. */
function factionNames(files, known) {
  const seen = new Map();
  for (const c of files.contracts.contracts ?? []) if (c.contractor && c.standing?.faction) push(seen, c.standing.faction, c.contractor);
  const usual = (list) => [...Map.groupBy(list, (x) => x)].sort((a, b) => b[1].length - a[1].length)[0][0];
  return (record) => {
    if (!record) return null;
    const listed = known?.get(record) ?? FACTIONS[record] ?? files.missions.factions?.[record]?.name;
    if (listed) return listed;
    const guild = /_Guild_(\w+)$/.exec(record);
    if (guild) return `${words(guild[1])} Guild`;
    return seen.has(record) ? usual(seen.get(record)) : words(record.replace(/^FactionReputation_(?:Lawful_|Unlawful_)?/, ''));
  };
}

const HIDDEN = 'Affinity';
function rankReader(files, nameOf) {
  const standings = new Map((files.reputation.standings ?? []).map((s) => [last(s.recordName), { name: s.displayName ?? null, min: s.minReputation, ...(s.driftReputation > 0 && { back: timeLabel((-s.minReputation / s.driftReputation) * s.driftTimeHours * 3600) }) }]));
  const at = (record) => standings.get(last(record)) ?? null;
  const need = (r) => { const min = at(r.minStanding); const max = at(r.maxStanding); return min && { faction: nameOf(r.faction), scope: r.scope, name: min.name, min: min.min, max: max?.min ?? null }; };
  const asked = (c, isRival) => [c.standing, ...(c.requires?.reputation ?? [])].filter((r) => r?.minStanding && r.scope !== HIDDEN && !!r.exclude === isRival).map(need).filter(Boolean);
  const sameLadder = (a) => (b) => a.faction === b.faction && a.scope === b.scope;
  /** What every copy of a job asks for stops a player too, by the lowest of it. */
  const ofCopies = (c) => {
    const [first, ...rest] = (c.subContracts ?? []).map((s) => asked(s, false));
    return (first ?? []).flatMap((n) => {
      const all = [n, ...rest.map((list) => list.find(sameLadder(n)))];
      if (!all.every(Boolean)) return [];
      return [{ ...all.reduce((a, b) => (b.min < a.min ? b : a)), max: all.some((x) => x.max == null) ? null : Math.max(...all.map((x) => x.max)) }];
    });
  };
  /** Two conditions about one ladder are one: the higher start and the lower end. */
  const together = (rows) => rows.reduce((out, n) => {
    const old = out.find(sameLadder(n));
    if (!old) out.push({ ...n });
    else { if (n.min > old.min) Object.assign(old, { name: n.name, min: n.min }); if (n.max != null && (old.max == null || n.max < old.max)) old.max = n.max; }
    return out;
  }, []);
  /** Standing that shuts the player out, such as with the company the job is aimed at. */
  const rivalsOf = (c) => asked(c, true);
  /** The older job list keeps "at least", "more than", "exactly" and "at most" as separate lines. */
  const olderNeeds = (set) => [...Map.groupBy((set ?? []).filter((r) => r.scope !== HIDDEN && at(r.standing)), (r) => `${r.faction}|${r.scope}`).values()].flatMap((rows) => {
    const low = rows.find((r) => /^(?:Greater|Equal)/.test(r.comparison));
    const high = rows.find((r) => /^(?:Less|Equal)/.test(r.comparison));
    if (!low && !high) return [];
    const floor = low && at(low.standing);
    const min = !low ? ladderOf(high.standing)[0] : low.comparison === 'GreaterThan' ? ladderOf(low.standing).find((r) => r.min > floor.min) : floor;
    return min ? [{ faction: nameOf(rows[0].faction), scope: rows[0].scope, name: min.name, min: min.min, max: high ? at(high.standing).min : null }] : [];
  });
  const needsOf = (c, set) => together([...asked(c, false), ...ofCopies(c), ...olderNeeds(set)]);

  // The record names of one ladder are the same but for one word: Bounty_Junior_BountyHuntersGuild, Bounty_Senior_BountyHuntersGuild.
  // So a few ranks that jobs ask for lead to all the others. The first two words name the ladder itself.
  const families = (name) => { const w = name.split('_'); return w.map((_, i) => w.map((x, j) => (i === j ? '*' : x)).join('_')).slice(2); };
  const named = [...standings].filter(([, r]) => r.name && r.min >= 0);
  const members = new Map();
  for (const [name, r] of named) for (const f of families(name)) push(members, f, { name: r.name, min: r.min });
  const ladderOf = (record) => families(last(record)).map((f) => members.get(f) ?? []).reduce((a, b) => (b.length > a.length ? b : a), []).toSorted((a, b) => a.min - b.min);
  const used = new Map(); // scope -> the ranks its jobs ask for
  const note = (r, record) => { if (record && r.scope !== HIDDEN) (used.get(r.scope) ?? used.set(r.scope, new Set()).get(r.scope)).add(last(record)); };
  for (const c of files.contracts.contracts ?? []) for (const r of [c.standing, ...(c.requires?.reputation ?? [])]) if (r) { note(r, r.minStanding); note(r, r.maxStanding); }
  for (const set of Object.values(files.missions.requiresSets ?? {})) for (const r of set) note(r, r.standing);
  const ladders = {};
  for (const [scope, records] of used) {
    const votes = Map.groupBy([...records].flatMap(families), (f) => f);
    const size = (f) => members.get(f)?.length ?? 0;
    const top = [...votes].sort((a, b) => b[1].length - a[1].length || size(b[0]) - size(a[0]))[0];
    if (top && top[1].length * 2 > records.size && size(top[0]) > 1) ladders[scope] = [...standings].filter(([name, r]) => r.name && r.min < 0 && families(name).includes(top[0])).map(([, r]) => r).concat(members.get(top[0])).sort((a, b) => a.min - b.min);
  }
  return { standings, needsOf, rivalsOf, ladders };
}

// --- Jobs ---
/** Kinds of work, in the words the wiki uses for them. */
function jobType(c) {
  const kind = c.missionType ?? '';
  const name = c.debugName ?? '';
  const detail = `${c.template} ${name}`;
  if (/salvag/i.test(`${kind} ${name}`)) return 'Salvage';
  if (/bounty/i.test(kind)) return 'Bounty Hunter';
  if (/mining/i.test(`${kind} ${name}`) || /_(?:S|FPS|GV|H)Mine/.test(name)) return 'Mining';
  if (/recover|lostcargo|retrieve/i.test(detail)) return 'Recovery';
  if (/mercenary|priority/i.test(kind)) return /eliminate.?specific|locate|kill/i.test(detail) ? 'Assassination' : 'Security';
  if (/delivery|hauling/i.test(kind)) return 'Hauling';
  return /investigation|search|maintenance/i.test(kind) ? 'Investigation' : 'Other';
}
/** The groups of the contract list in the game, in its own words. */
const GROUPS = {
  mercenary: 'Mercenary', bountyhunter: 'Bounty Hunter', 'missiontype.delivery': 'Delivery', hauling: 'Hauling', hauling_solar: 'Hauling - Stellar', hauling_interstellar: 'Hauling - Interstellar', hauling_planetary: 'Hauling - Planetary',
  collection: 'Collection', investigation: 'Investigation', maintenance: 'Maintenance', refueling: 'Refueling', salvage: 'Salvage', shipmining: 'Ship Mining', 'missiontype.search': 'Search', priority: 'Priority', battaglia: 'Battaglia',
};
const groupOf = (c) => (c.generator === 'TheCollector' ? 'Wikelo' : GROUPS[c.missionType] ?? null);
const HINTS = [['Nyx', /nyx|levski|starch/i], ['Pyro', /pyro/i], ['Stanton', /stanton/i]];
/** The star systems a job runs in: from its places, or else from its code name. */
function jobSystems(codes, hints, known) {
  const listed = codes.map(last).flatMap((code) => (/^Region/i.test(code) ? ['Pyro'] : code.split('And').map((s) => /^(Stanton|Pyro|Nyx)/.exec(s)?.[1] ?? known[`StarMapObject.${s}`]?.system))).filter(Boolean);
  return [...new Set(listed.length ? listed : HINTS.filter(([, re]) => re.test(hints)).map(([s]) => s))].sort();
}
// The game writes some notice board titles only when you open the board. The record's own name still says what the work is.
const BOARD_WORK = [[/CampsiteTake/, 'fetch something from a campsite'], [/CampsiteDeliver/, 'bring something to a campsite'], [/Download/, 'download data'], [/Sabotage/, 'sabotage servers'], [/Recover/, 'recover an item'], [/Kill/, 'take out a target']];
const boardTitle = (debug) => `Notice board job: ${(BOARD_WORK.find(([re]) => re.test(debug ?? '')) ?? [0, 'see the board'])[1]}`;
/** Where a job is taken when the mobiGlas doesn't list it. */
const boardOf = (c) => (!c.availability?.hideInMobiGlas ? null : /NoticeBoard/i.test(c.generator) ? 'local' : /CareerBoard/i.test(c.generator) ? 'guild' : null);
/** Boards stand only on Nyx I, though many of their jobs leave that out. */
const BOARD_SYSTEM = 'Nyx';
/** The studio left a contract in that was only made for trying things out. */
const isTest = (c) => /TEST/.test(c.handler ?? '');
const boardGiver = (c) => (/NoticeBoard_Nyx1/i.test(c.generator ?? '') ? 'Notice board on Nyx I' : null);
/** The game rates its jobs in four ways, from 1 to 7. The number ends the name of each rating. */
function hardness(d) {
  const [skill, focus, risk, know] = ['mechanicalSkill', 'mentalLoad', 'riskOfLoss', 'gameKnowledge'].map((k) => Number(/_(\d)$/.exec(d?.[k] ?? '')?.[1]) || null);
  return skill || focus || risk || know ? { skill, focus, risk, know } : null;
}
/** Jobs that count towards an event are only on offer while it runs. */
const isEvent = (c) => !!c.results?.scenarioProgress?.length || /^Event_/.test(c.generator ?? '');
const isGuild = (r) => r.scope === 'Guild';
/**
 * How jobs hang together. `before` says what has to be done first, in groups: one job of each group is enough, or `count` runs of them,
 * or `count` points where they add different amounts. A group without jobs is a count that no known job adds to. `gone` names a job that is switched off, where no other does the same.
 * `ends` are the jobs that take this one away once they are done.
 */
function chains(contracts) {
  const givers = new Map(); // tag -> job -> how much it adds
  const switchedOff = new Map(); // tag -> the jobs that gave it once
  for (const c of contracts) for (const { tag, count, outcomes } of c.results?.completionTags ?? []) { if (outcomes && !outcomes.includes(0)) continue; if (c.notForRelease) push(switchedOff, tag, c); else (givers.get(tag) ?? givers.set(tag, new Map()).get(tag)).set(c.id, count ?? 1); }
  const from = (list) => new Map(list.flatMap((tag) => [...(givers.get(tag) ?? [])]));
  /** One group for each thing that has to be done. Several of them in one condition mean all of them: a story names every part before it. */
  const groups = (c, list) => {
    const seen = new Map();
    for (const { tag, requiredCount } of (list ?? []).flatMap((t) => (t.required ?? []).map((tag) => ({ ...t, tag })))) {
      const jobs = givers.get(tag) ?? new Map();
      const any = [...jobs.keys()].filter((id) => id !== c.id).sort();
      if (jobs.size && !any.length) continue; // no job waits for itself
      const count = Math.max(1, requiredCount ?? 1);
      const past = (!jobs.size && switchedOff.get(tag)?.filter((x) => x.title)) || [];
      if (past.length) any.push(...past.map((x) => x.id).sort());
      seen.set(`${any}|${count}`, { any, count, points: count > 1 && [...jobs.values()].some((n) => n > 1), ...(past.length && { gone: past[0].title }) });
    }
    return [...seen.values()];
  };
  const handlerOf = (c) => `${c.generator}|${c.handler}|${c.handlerType}`;
  const shared = new Map(); // handler -> marks that every one of its contracts asks for. They go for all copies, which only list what is their own
  for (const list of Map.groupBy(contracts, handlerOf).values()) if (list.length > 1) shared.set(handlerOf(list[0]), list.map((c) => new Set((c.requires?.completedTags ?? []).flatMap((t) => t.required ?? []))).reduce((a, b) => a.intersection(b)));
  /** Copies for other places can ask for less. Only what all of them ask for stops a player. */
  const before = (c) => {
    const sure = new Set(groups(c, (c.requires?.completedTags ?? []).map((t) => ({ ...t, required: (t.required ?? []).filter((tag) => shared.get(handlerOf(c))?.has(tag)) }))).map((g) => `${g.any}|${g.count}`));
    const copies = (c.subContracts ?? []).map((s) => groups(c, s.requires?.completedTags)).filter((list) => list.length);
    return groups(c, c.requires?.completedTags).flatMap((g) => {
      if (sure.has(`${g.any}|${g.count}`)) return [g];
      const same = copies.map((list) => list.find((x) => x.count === g.count && (x.any.some((id) => g.any.includes(id)) || (!x.any.length && !g.any.length))));
      return same.every(Boolean) ? [{ ...g, any: [...new Set([g, ...same].flatMap((x) => x.any))].sort() }] : [];
    });
  };
  const ends = (c) => [...new Set((c.requires?.completedTags ?? []).filter((t) => t.excluded?.length && !(t.excludedCount > 1)).flatMap((t) => [...from(t.excluded).keys()]))].sort();
  return { before, ends };
}

// --- Where a job is on offer ---
const PLANETS = { Stanton1: 'Hurston', Stanton2: 'Crusader', Stanton3: 'ArcCorp', Stanton4: 'microTech', Pyro1: 'Pyro I', Pyro2: 'Monox', Pyro3: 'Bloom', Pyro4: 'Pyro IV', Pyro5: 'Pyro V', Pyro6: 'Terminus' };
const AREAS = { RegionA: ['Pyro1', 'Pyro2'], RegionB: ['Pyro3'], RegionC: ['Pyro4', 'Pyro5'], RegionD: ['Pyro6'], Pyro5: ['Pyro4', 'Pyro5'] }; // the game counts Pyro IV, a moon of Pyro V, with its planet
const BASES = [[/Keeger/, 'the Keeger Belt'], [/Levski/, 'Levski'], [/^Delamar$/, 'Delamar']];
function placeReader(files) {
  const known = files.missions.places ?? {};
  const inWords = (code) => {
    const systems = code.split('And').map((s) => /^(Stanton|Pyro|Nyx)(?:Star|SolarSystem)?$/.exec(s)?.[1]);
    if (systems.every(Boolean)) return systems;
    const planets = AREAS[code] ?? [/^(?:Stanton[1-4]|Pyro[1-6])(?=_|$)/.exec(code)?.[0]].filter(Boolean);
    if (planets.length) return planets.map((p) => PLANETS[p]);
    const name = known[`StarMapObject.${code}`]?.name ?? BASES.find(([re]) => re.test(code))?.[1] ?? PLANETS[/^(?:Stanton[1-4]|Pyro[1-6])/.exec(code)?.[0]];
    return name ? [name] : [];
  };
  const system = (name) => Object.keys(PLANETS).find((k) => PLANETS[k] === name || known[`StarMapObject.${k}`]?.name === name)?.replace(/\d$/, '') ?? Object.values(known).find((p) => p.name === name)?.system ?? null;
  /** Planets, moons and stations by name, and a system by its own name where anywhere in it will do. */
  return (codes) => {
    const all = [...new Set(codes.map(last).flatMap(inWords))];
    const whole = ['Stanton', 'Pyro', 'Nyx'].filter((s) => all.includes(s) || (s !== 'Nyx' && Object.entries(PLANETS).every(([k, name]) => !k.startsWith(s) || all.includes(name))));
    return [...all.filter((name) => !['Stanton', 'Pyro', 'Nyx'].includes(name) && !whole.includes(system(name))), ...whole];
  };
}
/** A guild board marks its jobs: G for every hub on the planet, R and L for those with fitting places nearby. */
const reachOf = (c) => (/CareerBoard/i.test(c.generator ?? '') ? { G: 'all', R: 'some', L: 'some' }[/^CB_[A-Z]+_([A-Z])_/.exec(c.debugName ?? '')?.[1]] : undefined);

// The older list says only in its records' names what is an event, and what no company offers: help that players ask for, experiments, and the Siege of Orison before it was made anew.
const OLD_EVENT = /^(?:PU_)?(?:NTLockdown|HexPenetrator|Xenothreat|ShipIncursion|Jumptown|BlockadeRunner)/i;
const NOT_OFFERED = /ServiceBeacon|Prototype|TEMPLATE|^(?:PU_)?(?:GMCapture|SiegeOfOrison)/;
/** Some old hauls were never finished: "between 1 and 0 SCU". Nobody is offered those either. */
const isTemplate = (m) => NOT_OFFERED.test(last(m.recordName)) || (!!m.haulingItems?.length && m.haulingItems.every((h) => h.maxScu != null && h.maxScu < (h.minScu ?? 0)));
/** The load of a job from the older list, the same goods for several stops as one. */
function loadOf(m, good) {
  const out = new Map();
  for (const h of m?.haulingItems ?? []) { const name = good(h.resource); const old = out.get(name) ?? out.set(name, { name, min_amount: 0, max_amount: 0, unit: 'SCU' }).get(name); old.min_amount += h.minScu ?? 0; old.max_amount += h.maxScu ?? h.minScu ?? 0; }
  return [...out.values()];
}
/** The game has many versions of one haul, with other goods and other places. One of them stands for all. `pay` is the middle of what they pay. */
function haulVersions(contracts, olderOf) {
  const kinds = new Map();
  for (const c of contracts) {
    const m = c.notForRelease ? null : olderOf(c);
    if (!m || m.notForRelease || !m.haulingItems?.length) continue;
    const load = (k) => m.haulingItems.reduce((n, h) => n + (h[k] ?? 0), 0);
    push(kinds, `${m.titleKey}|${m.requiresSet}|${/_(Small|Supply|Bulk)Grade/.exec(m.recordName)?.[1]}`, { id: c.id, pay: m.reward ?? 0, min: load('minScu'), max: load('maxScu'), codes: placeCodes(c, m) });
  }
  const out = new Map();
  for (const list of kinds.values()) {
    if (list.length < 2) continue;
    const pays = list.map((x) => x.pay).sort((a, b) => a - b);
    const versions = { count: list.length, pay: pays[Math.floor(pays.length / 2)], payMin: pays[0], payMax: pays.at(-1), scuMin: Math.min(...list.map((x) => x.min)), scuMax: Math.max(...list.map((x) => x.max)) };
    const listed = list.map((x) => x.id).sort()[0];
    for (const { id } of list) out.set(id, { versions, codes: list.flatMap((x) => x.codes), listed });
  }
  return out;
}
/** Where a contract and its copies are on offer, in the game's own codes. */
const placeCodes = (c, m) => [...[c, ...(c?.subContracts ?? [])].flatMap((x) => [...(x?.requires?.localities ?? []), ...(x?.requires?.locations ?? [])]), ...(m?.locality ? [m.locality] : []), ...(m?.offeredAt ?? [])];

function readJobs(files, nameOf, ranks, good) {
  const jobs = new Map();
  const contracts = files.contracts.contracts ?? [];
  const chain = chains(contracts);
  const inWords = placeReader(files);
  const older = new Map((files.missions.missions ?? []).map((m) => [last(m.recordName), m]));
  const olderOf = (c) => (c.missionBrokerEntry ? older.get(last(c.missionBrokerEntry)) : null); // some contracts only point to the older list, where the rest is written
  const versions = haulVersions(contracts, olderOf);
  const listed = (ids) => [...new Set(ids.map((id) => versions.get(id)?.listed ?? id))].sort();
  const before = (c) => chain.before(c).map((g) => ({ ...g, any: listed(g.any) }));
  const ends = (c) => listed(chain.ends(c));
  const systemsOf = (codes, ...hints) => jobSystems(codes, hints.join(' '), files.missions.places ?? {});
  const setOf = (m) => files.missions.requiresSets?.[m?.requiresSet];
  const placesOf = (codes) => { const names = inWords(codes); return names.length ? names : undefined; };
  /** The older list names what comes first by its record. A job that is switched off is named by its title. */
  const olderBefore = (m) => (m.chain?.requires ?? []).map((r) => older.get(last(r))).filter((x) => x && x.id !== m.id).map((x) => ({ any: listed([x.id]), count: 1, points: false, older: true, ...(x.notForRelease && { gone: x.title }) }));
  for (const m of older.values()) jobs.set(m.id, { uuid: m.id, older: true, needs: ranks.needsOf({}, setOf(m)), crimeMin: m.wantedLevel?.min ?? null, crimeMax: m.wantedLevel?.max ?? null, places: placesOf(placeCodes(null, m)), systems: systemsOf(placeCodes(null, m), m.recordName), hauling: loadOf(m, good), before: olderBefore(m), ...(isTemplate(m) && { template: true }), ...(OLD_EVENT.test(last(m.recordName)) && { event: true }) });
  for (const c of contracts) {
    const a = c.availability ?? {};
    const old = olderOf(c);
    const kind = versions.get(c.id);
    const codes = kind?.codes ?? placeCodes(c, old);
    const needs = ranks.needsOf(c, setOf(old));
    const crimeStat = c.requires?.crimeStat ?? old?.wantedLevel;
    const gained = (c.results?.reputation ?? []).filter((r) => r.amount > 0).map((r) => ({ faction: nameOf(r.faction), amount: r.amount, scope: r.scope }));
    const own = c.results?.reputation?.find((r) => !isGuild(r))?.faction ?? c.standing?.faction;
    const fixed = c.results?.fixedReward ?? (old?.reward ? { reward: old.reward, currencyType: old.currency } : null);
    const hard = hardness(c.difficulty);
    const over = ends(c);
    const first = before(c);
    const systems = systemsOf(codes, c.debugName, c.generator, c.template, c.titleKey);
    const payAbout = c.results?.calculatedReward ? workedPay(c.difficulty?.profile, hard, c.timeToComplete) : null;
    jobs.set(c.id, {
      uuid: c.id, title: c.title ?? (boardOf(c) === 'local' ? boardTitle(c.debugName) : null), titleKey: c.titleKey ?? null, textKey: c.descriptionKey ?? null, description: null, debug: c.debugName ?? null, giver: c.contractor ?? boardGiver(c), faction: own ? nameOf(own) : c.contractor ?? null, factionUuid: null,
      type: jobType(c), group: groupOf(c), illegal: !!c.illegal, shareable: c.canBeShared ?? null, onceOnly: !!a.onceOnly || over.includes(c.id), enemyMin: null, enemyMax: null, defend: false,
      rewardMin: fixed?.reward || null, rewardMax: fixed?.max || null, currency: fixed?.reward ? fixed.currencyType ?? 'UEC' : null, payAbout, payRough: !!payAbout && isRough(c.difficulty.profile), minutes: c.timeToComplete > 0 ? c.timeToComplete : null, systems: systems.length || !boardOf(c) ? systems : [BOARD_SYSTEM],
      hasBlueprints: (c.results?.blueprintPools ?? []).length > 0, hasPrerequisites: first.length > 0, hauling: kind ? [] : loadOf(old, good), // the goods of one version say nothing about the others
      standing: needs[0]?.name ?? null, minRep: needs[0]?.min ?? null, maxRep: needs[0]?.max ?? null, needs, cost: c.buyIn ?? null, maxPlayers: a.maxPlayersPerInstance ?? null,
      cooldown: a.hasPersonalCooldown ? timeLabel(a.personalCooldownTime * MINUTE) : null, prison: !!a.availableInPrison, failIfCriminal: false, released: !c.notForRelease && !old?.notForRelease, reputation: gained,
      crimeMin: crimeStat?.min ?? null, crimeMax: crimeStat?.max ?? null, url: null, board: boardOf(c), hard, event: isEvent(c), before: first, ends: over, rivals: ranks.rivalsOf(c),
      places: placesOf(codes), reach: reachOf(c), oneTry: (a.onceOnly && a.canReacceptAfterAbandoning === false && a.canReacceptAfterFailing === false) || undefined, versions: kind?.versions, ...(kind && kind.listed !== c.id && { copyOf: kind.listed }), ...(isTest(c) && { template: true }),
    });
  }
  return jobs;
}

// --- Things by the game's own class name ---
const GEMS = /^harvestable_(?:mineral|ore)_1h_(\w+)$/;
function itemReader(files, shipByCode) {
  const items = new Map((files['item-tags'].items ?? []).map((i) => [i.className.toLowerCase(), i]));
  const goods = new Map((files.commodities.resources ?? []).map((r) => [r.name.toLowerCase(), r.displayName ?? r.name]));
  const item = (name) => {
    const hit = items.get(code(name)) ?? shipByCode.get(code(name));
    return { name: hit?.name ?? capital(words((GEMS.exec(code(name)) ?? [0, code(name)])[1])), uuid: hit?.id ?? null, type: hit?.type ?? null };
  };
  return { items, item, good: (name) => goods.get(String(name).toLowerCase()) ?? words(name) };
}

const HELD = { WeaponPersonal: 'FPS Weapon', WeaponAttachment: 'Weapon Attachment', WeaponGun: 'Weapon Gun', Char_Armor_Helmet: 'Helmet (Armor)', Char_Armor_Arms: 'Arms (Armor)', Char_Armor_Torso: 'Torso (Armor)', Char_Armor_Legs: 'Legs (Armor)', Char_Armor_Backpack: 'Backpack (Armor)', Char_Armor_Undersuit: 'Undersuit (Armor)' };
const LOWER_IS_BETTER = /recoil|spread|fuelrequirement|crafttime/; // for every other property, more is better
const percent = (factor) => Math.round((factor - 1) * 1000) / 10;

function blueprintReader(files, { item, good }) {
  const property = new Map((files.blueprints.properties ?? []).map((p) => [p.property, p.name]));
  const byId = new Map((files.blueprints.blueprints ?? []).map((b) => [b.id, b]));
  const slotsOf = (b) => (b.tiers?.[0]?.costs ?? []).flatMap((c) => (c.options?.some((o) => o.kind === 'choice') ? c.options : [c]));
  const material = (o) => (o.kind === 'resource' ? { name: good(o.resource), uuid: null, scu: o.scu ?? null, count: null } : { name: item(o.item).name, uuid: item(o.item).uuid, scu: null, count: o.quantity ?? null });
  /** Two parts made of the same material are one line on the shopping list. */
  const together = (list) => {
    const out = [];
    for (const m of list) {
      const old = out.find((x) => x.name === m.name);
      if (!old) out.push(m);
      else { if (m.scu) old.scu = round((old.scu ?? 0) + m.scu, 4); if (m.count) old.count = (old.count ?? 0) + m.count; }
    }
    return out;
  };
  const isMaterial = (o) => o.kind === 'resource' || o.kind === 'item';
  const effect = (m) => ({
    label: property.get(m.property) ?? words(m.property), better: LOWER_IS_BETTER.test(m.property) ? 'low' : 'high',
    points: (m.ranges ?? []).flatMap((r) => [[r.startQuality, percent(r.atStart)], [r.endQuality, percent(r.atEnd)]]),
  });
  const blueprints = new Map([...byId.values()].map((b) => {
    const made = item(b.produces);
    return [b.id, {
      uuid: b.id, outputUuid: made.uuid, name: String(b.displayName ?? b.name ?? '').trim(), seconds: b.tiers?.[0]?.craftTimeSeconds ?? null, time: timeLabel(b.tiers?.[0]?.craftTimeSeconds), isDefault: false, missionCount: 0,
      type: HELD[made.type] ?? (made.type ? words(made.type) : null), ingredients: together(slotsOf(b).flatMap((s) => (s.options ?? []).filter(isMaterial).map(material))),
    }];
  }));
  const blueprintParts = (uuid) => slotsOf(byId.get(uuid) ?? {}).map((s) => ({
    name: s.label ?? null, count: s.count ?? 1, options: (s.options ?? []).filter(isMaterial).map((o) => ({ ...material(o), minQuality: o.minQuality > 1 ? o.minQuality : null })),
    effects: (s.modifiers ?? []).filter((m) => m.kind === 'factor').map(effect),
  }));
  const idOf = new Map([...byId.values()].map((b) => [last(b.recordName), b.id]));
  const pools = {};
  for (const p of files.blueprints.rewardPools ?? []) pools[p.name] = { blueprints: p.blueprints.map((x) => idOf.get(last(x.blueprint))).filter(Boolean), jobs: [] };
  for (const c of files.contracts.contracts ?? []) {
    if (c.notForRelease) continue;
    for (const p of c.results?.blueprintPools ?? []) if (pools[p.pool] && !pools[p.pool].jobs.some(([id]) => id === c.id)) pools[p.pool].jobs.push([c.id, Math.round((p.chance ?? 0) * 100)]);
  }
  for (const [name, p] of Object.entries(pools)) if (!p.jobs.length) delete pools[name];
  return { blueprints, blueprintParts, pools };
}

function readTrades(files, { item, good }) {
  const jobs = Map.groupBy(files.contracts.contracts ?? [], (c) => c.debugName);
  const trades = new Map();
  for (const t of files['wikelo-trades'].trades ?? []) {
    const wants = (t.handIns ?? []).map((h) => (h.item ? { name: item(h.item).name, uuid: item(h.item).uuid, count: h.amount ?? null, scu: null } : { name: good(h.resource), uuid: null, count: null, scu: h.amount ?? null }));
    const gives = (t.rewards ?? []).map((r) => ({ name: item(r.item).name, uuid: item(r.item).uuid, count: r.amount ?? 1 }));
    for (const c of (t.contracts ?? []).flatMap((name) => jobs.get(name) ?? [])) trades.set(c.id, { uuid: c.id, wants, gives, wrecks: [], after: [] });
  }
  return trades;
}

// --- Places whose rocks are listed in the planet's own file (Nyx I) ---
const PLANTS = { gatalafungus: 'Gatala Fungi', heart_of_woods: 'Heart of the Woods', sunset_berry: 'Sunset Berries', bluemoon_fungus: 'Bluemoon Fungus', lumborb: 'Lumborb Pods', pingala: 'Pingala Seeds' };
const SUFFIX = { ore: '(Ore)', raw: '(Raw)', r: '(R)' };
function elementName(element, deposits) {
  const parts = String(element).split('_');
  const end = SUFFIX[parts.at(-1)];
  const base = capital(words((end ? parts.slice(0, -1) : parts).join(' ')));
  return deposits.find((d) => d.replace(/ \((?:Ore|Raw|R)\)$/, '').toLowerCase() === base.toLowerCase().replace(/^aluminium$/, 'aluminum')) ?? (end ? `${base} ${end}` : base);
}
function readPlaces(files) {
  return (files['mining-spawns'].locations ?? []).filter((l) => l.source === 'planetFile').map((l) => {
    const deposits = [...new Set(l.entries.map((e) => e.deposit).filter(Boolean))];
    const kinds = new Map();
    for (const e of [...l.entries].sort((a, b) => (b.density ?? 0) - (a.density ?? 0))) {
      const kind = e.kind ?? 'plants';
      const name = e.deposit ?? PLANTS[e.harvestable] ?? capital(words(e.harvestable ?? ''));
      const ground = String(e.ground ?? '').split(',').map((g) => words(g.replace(/_\d+$/, '')).toLowerCase().trim()).filter(Boolean);
      const list = kinds.get(kind) ?? kinds.set(kind, []).get(kind);
      const same = list.find((i) => i.name === name);
      if (same) { same.ground = [...new Set([...same.ground, ...ground])]; continue; }
      const inside = [];
      for (const o of e.ores ?? []) {
        const n = elementName(o.element, deposits);
        const old = inside.find((x) => x.name === n);
        if (old) { old.min = Math.min(old.min, o.minPercent); old.max = Math.max(old.max, o.maxPercent); } else inside.push({ name: n, min: o.minPercent, max: o.maxPercent });
      }
      list.push({ name, share: null, signature: e.signature ?? null, tier: e.tier?.toLowerCase() ?? null, qMin: null, qMax: null, cMin: null, cMax: null, cChance: null, instability: null, resistance: null, inside, ground });
    }
    const list = `Planet file ${l.key}`;
    return { uuid: `dump:${l.key}`, name: l.place, system: l.system, type: 'Planet', parent: null, groups: ['ship', 'vehicle', 'hand', 'plants'].filter((k) => kinds.has(k)).map((kind) => ({ kind, chance: null, items: kinds.get(kind), lists: [list] })) };
  });
}

// --- Handheld guns and armor, in the same words as gear.js ---
const num = (n) => (Math.round(n * 10) / 10).toLocaleString('en-US');
function readGear(files) {
  const keys = new Map((files['item-tags'].items ?? []).map((i) => [i.id, i.descriptionKey ?? null]));
  const gear = new Map();
  const put = (id, rows) => gear.set(id, { stats: rows.filter(([, v]) => v != null).map(([label, value]) => ({ label, value: String(value) })), textKey: keys.get(id) ?? null });
  for (const w of files.weapons.fpsWeapons ?? []) {
    if (w.isTemplate || w.nameStatus || !(w.dps > 0)) continue;
    const pellets = w.modes?.[0]?.pellets;
    put(w.id, [['Type', w.damageType ? capital(w.damageType) : null], ['DPS', num(w.dps)], ['Damage per shot', w.alpha ? `${num(w.alpha)}${pellets > 1 ? ` in ${pellets} pellets` : ''}` : null], ['Rate of fire', w.fireRate ? `${num(w.fireRate)} rpm` : null], ['Magazine', w.ammoCapacity ? num(w.ammoCapacity) : null]]);
  }
  for (const a of files.armor?.armor ?? []) {
    const taken = a.resistances?.physical?.multiplier;
    put(a.id, [['Weight', /^(Light|Medium|Heavy)(?:Armor)?$/.exec(a.weight)?.[1] ?? null], ['Damage taken', taken != null && taken !== 1 ? `${num(Math.abs(1 - taken) * 100)}% ${taken < 1 ? 'less' : 'more'}` : null], ['Temperature', a.temperatureMin != null && a.temperatureMax != null ? `${a.temperatureMin} to ${a.temperatureMax} °C` : null], ['Radiation', a.radiationCapacity ? `${num(a.radiationCapacity)} REM` : null]]);
  }
  return gear;
}

/** Which side of the law each faction is on, from the name of its record. */
function lawfulBy(files, nameOf) {
  const sides = new Map();
  for (const c of files.contracts.contracts ?? []) for (const r of c.results?.reputation ?? []) sides.set(nameOf(r.faction), /_Lawful_/.test(r.faction) ? true : /_Unlawful_/.test(r.faction) ? false : null);
  return sides;
}

/** One build of the game, read. `factions` maps faction records to the names used elsewhere in the helper. */
/** How much one piece of small goods holds, in SCU: gems, plants, gifts. For ores and metals the files only have a standard value, which says nothing about what a player finds. */
function pieceSizes(files) {
  const small = (files.commodities.items ?? []).filter((i) => i.displayName && i.capacityScu > 0 && i.capacityScu < 0.005);
  return Object.fromEntries(small.map((i) => [norm(i.displayName), i.capacityScu]));
}

function readBuild(files, { factions = null } = {}) {
  const nameOf = factionNames(files, factions);
  const ranks = rankReader(files, nameOf);
  const { ships, slots, shipText, shipByCode } = shipReader(files);
  const look = itemReader(files, shipByCode);
  return {
    parts: readParts(files), ships, slots, shipText, ...blueprintReader(files, look), jobs: readJobs(files, nameOf, ranks, look.good), ladders: ranks.ladders, standings: ranks.standings,
    trades: readTrades(files, look), places: readPlaces(files), gear: readGear(files), pieces: pieceSizes(files), items: look.items, lawful: lawfulBy(files, nameOf),
  };
}

module.exports = { readBuild, timeLabel, FILES };
