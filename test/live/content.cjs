// Holds the texts of "Guide me" (src/data/coach/*.json) and the built-in goals against a data folder, run by hand: npm run check:content -- [data folder]
// Do the ships, things, shops, places, jobs and ranks in them exist, do their links find something, and are their keys the ones in the game's own list?
// It only reads. It ends with an error if a name is unknown, and prints the pay of the named jobs and every key with what the game does on it, for reading.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { readAll } = require('../../src/data/sources');
const { applyUpdate } = require('../../src/data/update');
const { createStore } = require('../../src/data/store');
const { buildCatalog, shipKey } = require('../../src/data/catalog');
const { buildPlaces, mapOnly, searchPlaces } = require('../../src/data/places');
const { buildTracks } = require('../../src/data/rep');
const { titleFor, payOf, searchMissions } = require('../../src/data/missions');
const { payOfJobs, giverOf } = require('../../src/data/coach');
const { search } = require('../../src/data/search');
const { BUILT_IN } = require('../../src/data/goals-builtin');
const { norm } = require('../../src/data/text');

const ROOT = path.join(__dirname, '..', '..');
const DATA = path.resolve(process.argv[2] ?? path.join(ROOT, 'data'));
if (!fs.existsSync(path.join(DATA, 'cache'))) { console.log(`There is no data in ${DATA}. Start the helper once, or name another folder.`); process.exit(1); }
const texts = Object.fromEntries(['path', 'money', 'trouble', 'howto', 'kits', 'words'].map((name) => [name, JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/coach/${name}.json`), 'utf8'))]));
const base = readAll(createStore(path.join(DATA, 'cache')));
const raw = applyUpdate(base, base.gameUpdate);
// Without a build there is nothing newer than the wiki, and that is fine.
if (raw === base && base.gameUpdate?.build !== null) console.log('note  The changes of the newest patch are missing here, or an older version of the helper saved them. Jobs that are new in it then count as unknown: start the helper once, then check again.');
const catalog = buildCatalog(raw);
const listed = buildPlaces(raw);
const places = [...listed, ...mapOnly(raw.gameMap, listed)];
const tracks = buildTracks(raw.wikiFactions ?? [], catalog.missions, raw.ladders);

let wrong = 0;
const report = (what, bad, all) => { wrong += bad.length; console.log(`${bad.length ? 'WRONG' : 'ok   '} ${what}: ${bad.length ? bad.join(' | ') : `all ${all} found`}`); };
const once = (list) => [...new Set(list)];

// --- Ships and things ---
const ships = catalog.list.filter((e) => e.kind === 'ship');
const ship = (name) => catalog.find('ship', name) ?? ships.find((x) => shipKey(x.name) === shipKey(name)) ?? null;
const thing = (name) => catalog.find('item', name) ?? catalog.find('commodity', name) ?? catalog.find('component', name) ?? ship(name);
const steps = texts.path.stages.flatMap((s) => s.steps);
const { ways } = texts.money;
const { kits } = texts.kits;
{
  const named = once(kits.flatMap((k) => k.items.flatMap((i) => [i.name, ...i.instead])).concat(ways.flatMap((w) => w.needs.gear)));
  report('things to bring', named.filter((n) => !thing(n)), named.length);
  const flown = once([...texts.kits.ships.map((s) => s.name), ...ways.flatMap((w) => w.needs.shipNames)]);
  report('ships', flown.filter((n) => !ship(n)), flown.length);
  const nowhere = named.filter((n) => thing(n) && !thing(n).buy.length && !thing(n).rent.length);
  if (nowhere.length) console.log(`      no shop known for: ${nowhere.join(' | ')}`);
}

// --- Jobs that ways rest on, with what they pay ---
{
  const { update, wiki } = catalog.versions;
  const patch = update?.patch ?? wiki?.split('-')[0];
  const jobsOf = (j) => catalog.missions.filter((m) => titleFor(m) === j.title && (!j.from || giverOf(m) === j.from) && (!j.system || m.systems.includes(j.system)));
  const named = ways.flatMap((w) => (w.jobs ?? []).map((j) => ({ w, j, found: jobsOf(j) })));
  report('jobs of the ways', named.filter((x) => !x.found.length).map(({ w, j }) => `${w.id}: ${j.title} (${j.from}, ${j.system ?? 'any system'})`), named.length);
  for (const w of ways) {
    const own = named.filter((x) => x.w === w);
    if (!own.length) continue;
    const pay = payOfJobs(once(own.flatMap((x) => x.found)), patch);
    console.log(`      ${w.id}, ${w.minutes} minutes: ${pay ? `${pay.about ? 'about ' : ''}${pay.low} to ${pay.high}${pay.rough ? ', rough' : ''}` : 'no pay known'}`);
    for (const { j, found } of own) console.log(`        ${j.title}: ${found.map((m) => { const p = payOf(m); return `${p.about ? '~' : ''}${p.pay} in ${Math.round(m.minutes ?? 0) || '?'} min`; }).join(', ')}`);
  }
}

// --- What it takes to start: the ship for a day, the gear and the first load that a text names ---
{
  const least = (offers) => [...offers].sort((a, b) => a.old - b.old || a.price - b.price)[0]?.price ?? 0;
  const onGround = new Set(raw.uexVehicles.filter((v) => v.is_ground_vehicle).map((v) => shipKey(v.name)));
  const takes = ways.filter((w) => w.needs.money).map((w) => {
    const own = w.needs.shipNames.map(ship).filter(Boolean);
    const flying = own.filter((e) => !onGround.has(shipKey(e.name)));
    const rents = (flying.length ? flying : own).map((e) => least(e.rent)).filter(Boolean);
    const rent = w.needs.rentable && !['none', 'any'].includes(w.needs.ship) && rents.length ? Math.min(...rents) : 0;
    const load = Number(/([\d,]+) aUEC of goods/.exec(w.what)?.[1].replace(/,/g, '') ?? 0);
    return { w, all: rent + w.needs.gear.map(thing).filter(Boolean).reduce((n, e) => n + least(e.buy), 0) + load };
  });
  report('money to start with', takes.filter(({ w, all }) => w.needs.money < all * 0.97).map(({ w, all }) => `${w.id}: says ${w.needs.money}, but ship, gear and load come to ${all}`), takes.length); // prices move a little every day
}

// --- Ranks and places ---
{
  const ranks = ways.map((w) => w.needs.rank).filter(Boolean);
  report('ranks', ranks.filter((r) => !tracks.some((t) => norm(t.faction) === norm(r.with) && t.ranks.some((x) => norm(x.name) === norm(r.name)))).map((r) => `${r.with}: ${r.name}`), ranks.length);
  const homes = once(steps.flatMap((s) => Object.keys(s.where ?? {})));
  report('places to start', homes.filter((n) => !places.some((p) => p.name === n)), homes.length);
}

// --- Links into the app: a search that finds nothing helps nobody ---
const flat = (x) => String(x ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const all = (o) => (o && typeof o === 'object' ? [...(typeof o.id === 'string' && o.sources ? [o] : []), ...Object.values(o).flatMap(all)] : []);
const entries = Object.entries(texts).flatMap(([file, data]) => all(data).map((e) => ({ ...e, file })));
{
  const listed = (q, words) => norm(q).split(' ').every((w) => words.includes(w));
  const about = ({ q }) => !q || tracks.some((t) => norm(t.faction).includes(norm(q)));
  const LOOK = {
    reputation: ({ q, tab }) => (tab === 'wikelo' ? true : about({ q })),
    search: ({ q }) => !q || search(catalog, q).length, missions: ({ q }) => !q || searchMissions(catalog.missions, q).length, places: ({ q }) => !q || searchPlaces(places, q).length,
    keys: ({ q }) => !q || raw.gameKeys.some((k) => listed(q, norm(`${k.group} ${k.action} ${k.note ?? ''}`))), mining: ({ q }) => !q || search(catalog, q).length, salvage: ({ q }) => !q || search(catalog, q).length,
  };
  const goals = BUILT_IN.flatMap((g) => g.steps.map((s) => ({ g, s })));
  const going = goals.filter(({ s }) => s.go && LOOK[s.go.screen]);
  const kits = BUILT_IN.flatMap((g) => (g.kit ?? []).map((name) => ({ g, name })));
  report('things to buy for the goals', kits.filter(({ name }) => !catalog.find('item', name)?.buy.length).map(({ g, name }) => `${g.id}: ${name}`), kits.length);
  const given = BUILT_IN.flatMap((g) => (g.gives ?? []).map((name) => ({ g, name, all: catalog.list.filter((e) => e.kind !== 'ship' && e.name.startsWith(name)) })));
  report('things the goals give', given.filter(({ all }) => !all.length || all.some((e) => e.buy.length)).map(({ g, name, all }) => `${g.id}: ${name}${all.length ? ' is sold in shops' : ''}`), given.length);
  report('links of the goals', going.filter(({ s }) => { const { screen, ...params } = s.go; return !LOOK[screen](params); }).map(({ g, s }) => `${g.id} ${s.id}: ${JSON.stringify(s.go)}`), going.length);
  const ranked = goals.filter(({ s }) => s.rank);
  const startOf = ({ who, name }) => tracks.filter((t) => t.faction === who).flatMap((t) => t.ranks).find((r) => r.name === name)?.min;
  report('ranks of the goals', ranked.filter(({ s }) => startOf(s.rank) !== s.need).map(({ g, s }) => `${g.id} ${s.id}: ${s.rank.name} starts at ${startOf(s.rank) ?? '?'}, not ${s.need}`), ranked.length);
  const linked = entries.filter((e) => e.go && LOOK[e.go.screen]);
  report('links into the app', linked.filter((e) => !LOOK[e.go.screen](e.go.params)).map((e) => `${e.file} ${e.id}: ${e.go.screen} ${JSON.stringify(e.go.params)}`), linked.length);
}

// --- Names in the sentences ---
// Whatever is written like a name has to be one: of a thing, ship, place, shop, job, company, rank or word in the data, a key, or one of these, which the data doesn't have.
const OTHER = [
  // What the game writes on its screens: buttons, lists, headings, notices.
  `1 Day Rental|A Forager's Guide|Abandon|Accept Contract|Accept Offer|Accepted|Actions|Activate Jump Point|Add Friends|Advanced Controls Customization|Alter Flight Path|Assets|Auto Fill|Backpack|Basics|Block Player
  Blueprint Rewards|Broadcast Beacon|Buy|Cannot Sell|Captured|Character Repair|Choose Destination|Choose Source|Claim Default Loadout|Claim Insured Loadout|Classic Race|Collect|Confirm|Confirm Purchase|Confirm Rental|Control Profiles|Corpse
  Deliver|Dismantle|Doors|Drag Body|Elimination|Enroll|Exit to Menu|Failed to Retrieve Vehicle|Find Local Work Here|Fines & Citations|Fines and Citations|Free Flight|Freight Manager|Friends|Gamerules|Get Quote|Graphics|Graphics Renderer
  Guide System|Invite to Hangar|Invite to Party|Join Friend|Journal|Keybindings|Landing|Lock All|Log Out|Lower Elevator|Maps|Marked|Manual|Max Inventory|Medical Care|Mining Fundamentals|No Deliver|No Demand|No Questions Asked|Obstructed|Offers|Options
  Pay All Fines|Pay Fine|Perform Treatment|Pirate Swarm|Place In Bed|Play the Tutorial|Pod Management|Please Leave|Power Management|Prohibited|Purchase Ship|Raise Elevator|Received Blueprint|Refuel|Refueling Service|Removed From Storage|Repair|Repositioning Player
  Request Delivery|Retrieve|Route|Select Location|Select System|Sell|Send|Send Friend Request|Server Error|Server Full|Settings|Setup Work Order|Share|Skip|Stop & Collect|Storage Access|Store|Surrender|Tech|Tier 1|Tier 2|Time|Time Until Rescue
  Track|Transfer Imprint|Treatment|Universe|Unknown|Unlock All|Unverified|Vanduul Swarm|Vehicle|Vehicles|Where to Mine|Windowed|You Have No Outstanding Fines|Your Sentence`,
  // Spots inside places, regions of the servers, and names the texts explain where they stand.
  `A18|AC CityFlight|ArcCorp Plaza|ASIA|AUS|BEST|Brentworth Care Center|Checkmate Clinic|Contested Zone|Delta|Emergency Medical Drop-Off|Empire Health Services|EU|Executive Hangar|Green Circle Lobby|Ground Floor|Hangars|Inmate Processing|Mercy Hospital
  Metroloop|MT Metroloop|NB|OM-2|Orbituary Clinic|Orison General|Ruin Clinic|S2|S3|Spaceport|Spaceport Line|Storm Breaker|Sublevel 01|FIZZ|USA|Work Release|BRK-127|Rucksack`,
  // The pages of the helper. test/content.test.js looks that the window has them.
  `Goals|Mining and salvage|Progress|Ranks|Sell and trade|Ships and gear|Trade runs`,
  // Two jobs on the official list of known issues. The game's files no longer offer them, so the texts only say what to do if one comes up.
  `Evict Illegal Occupants|Repel Raid on Orison`,
  // Things around the game.
  `Aurora Mk I|AZERTY|CIG-TSR|DirectX|DLSS|Free Fly|Games|GB|Guide|Guides|IAE|LX|Celsius|First Flight Pack|Nvidia|PC|PvE|ReShade|RSI|RSI Support|Spectrum|SSD|Verify|VPN|Vulkan|Windows|Xbox Game Bar`,
].flatMap((x) => x.split(/[|\n]\s*/));
{
  const known = new Set();
  const know = (...list) => { for (const x of list) if (x) known.add(norm(x)); };
  for (const e of catalog.list) know(e.name, e.fullName, e.maker, ...(e.also ?? []).map((x) => x.name));
  for (const p of places) know(p.name, ...String(p.around ?? '').split(', '), p.system);
  for (const t of raw.uexTerminals) know(...[t.name, t.fullname, t.nickname, t.displayname].filter(Boolean).flatMap((n) => [n, ...n.split(' - ')]), t.city_name, t.space_station_name, t.outpost_name, t.moon_name, t.planet_name, t.orbit_name, t.star_system_name);
  for (const p of Object.values(raw.wikiPlaces ?? {}).flat()) know(p?.name);
  // A text may name a job by the part before the colon, and "(target)" is where the game puts a name.
  for (const m of [...catalog.missions, ...(catalog.events ?? [])]) know(titleFor(m), ...titleFor(m).split(/: |\. | \| | - |\(/), m.giver, m.faction, m.standing);
  for (const t of tracks) know(t.faction, t.name, ...t.ranks.map((r) => r.name));
  for (const w of texts.words.words) know(w.word, ...w.also);
  for (const x of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') know(x);
  for (let n = 1; n < 13; n++) know(`F${n}`, new Date(2026, n - 1).toLocaleString('en-US', { month: 'long' }));
  know('Left Alt', 'Right Alt', 'Left Ctrl', 'Left Shift', 'Space', 'Tab', 'Enter', 'Escape', 'Esc', 'Backspace', ...OTHER);
  const LINK = /^(?:of|the|a|and|for|to|in|with|on|&|#|-|\/)$/;
  const WORD = "[#(]?[A-Z0-9][\\w'’]*(?:[-.][\\w'’]+)*\\)?";
  const NAME = new RegExp(`(?<![\\w'’])${WORD}(?: (?:(?:of|the|a|and|for|to|in|with|on|&|#|-|/) )*(?=[A-Z0-9#(])${WORD})*`, 'g');
  // "MaxLift" and "Shubin" are short for something longer, so the beginning of a name will do.
  const starts = new Set([...known].flatMap((n) => n.split(' ').map((_, i, words) => words.slice(0, i + 1).join(' '))));
  const isKnown = (s) => { const n = norm(s); return !n || /^[\d ]+(?:st|nd|rd|th)?$/.test(n) || starts.has(n) || starts.has(n.replace(/ ?s$/, '')); };
  /** Can a run of words be cut into names we know? The first word of a sentence is written large anyway, so it may be left out. */
  const fits = (words, first) => {
    while (words.length && LINK.test(words[0])) words = words.slice(1);
    if (!words.length || (first && fits(words.slice(1), false))) return true;
    for (let n = words.length; n > 0; n--) if (isKnown(words.slice(0, n).join(' ')) && fits(words.slice(n), false)) return true;
    return false;
  };
  const strange = new Map();
  let seen = 0;
  const walk = (o, at) => {
    if (typeof o === 'string') {
      for (const m of o.matchAll(NAME)) {
        seen += 1;
        if (!fits(m[0].split(' '), m.index === 0 || /[.?!:] $/.test(o.slice(0, m.index)))) strange.set(m[0], (strange.get(m[0]) ?? new Set()).add(at));
      }
    } else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!['id', 'go', 'opens', 'after', 'sources', 'sure', 'kind', 'kinds', 'level', 'also', 'jobs', 'from', 'patch', 'date'].includes(k)) walk(v, at);
  };
  for (const e of entries) walk(e, `${e.file} ${e.id}`);
  report('names in the sentences', [...strange].map(([n, at]) => `${n} (${[...at].slice(0, 2).join(', ')})`), seen);
}

// --- Keys ---
{
  // Two on the map come from the official help page "How to Quantum Travel"; the game's list has no entry for the mouse there.
  const MAP = new Set(['turn the map = hold left mouse', 'move the map = hold right mouse']);
  const does = new Map();
  for (const k of raw.gameKeys) for (const x of [k.keys, ...(k.also ?? [])]) { const t = flat(Array.isArray(x) ? x.join(' + ') : x); if (t) does.set(t, [...(does.get(t) ?? []), `${k.action}${k.how ? ` (${k.how})` : ''}`]); }
  /** "Hold Y" is the key Y, and "W / S", "W A S D", "Q or E", "1, 2 or 3" and "Hold B while aiming" are one or more keys with words around them. */
  const single = (hint) => { const t = flat(hint).replace(/, then release$/, '').replace(/^(hold )?(?:(.+) and )?\+ on the number pad$/, (_, hold, first) => `${hold ?? ''}${first ? `${first} + ` : ''}numpad +`).replace(/^(?:hold and release|hold, then release|double tap|double press|press|hold|tap) /, '').replace(/ (?:while|when|then|and let go|again|in) .*$/, ''); return does.has(t) ? [t] : /^[a-z](?: [a-z])+$/.test(t) ? t.split(' ') : t.split(/ \/ |, | or /); };
  const MOUSE = { 'left mouse button': 'left mouse', 'right mouse button': 'right mouse' };
  const at = (k) => does.get(k) ?? does.get(MOUSE[k]) ?? null;
  const hints = new Map();
  for (const e of entries) for (const k of e.keys ?? []) { const t = `${k.action} = ${k.keys}`; hints.set(t, [...(hints.get(t) ?? []), e.id]); }
  const lost = [...hints].filter(([t]) => !MAP.has(flat(t)) && !single(t.split(' = ').at(-1)).every(at));
  report('keys in the lists', lost.map(([t, ids]) => `${t} (${ids[0]})`), hints.size);
  // Keys inside the sentences: "Press F1", "hold Y", "Left Alt + N", "Left Alt and N", "the map (F2)".
  const KEY = /\b(?:[Pp]ress|[Hh]old|[Tt]ap|[Uu]se)(?: and hold)? ((?:(?:Left|Right) (?:Alt|Shift|Ctrl) (?:\+|and) )?(?:F\d+|[A-Z0-9](?![\w'])|Tab\b|Space\b|Enter\b|Backspace\b|\[))|\((F\d+|[A-Z])\)|\b((?:Left|Right) (?:Alt|Shift|Ctrl) (?:\+|and) (?:F\d+|[A-Z0-9]\b|left mouse|right mouse|mouse wheel))/g;
  const said = new Map();
  const walk = (o, id) => { if (typeof o === 'string') for (const m of o.matchAll(KEY)) { const k = flat(m[1] ?? m[2] ?? m[3]).replace(' and ', ' + '); said.set(k, (said.get(k) ?? new Set()).add(id)); } else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (k !== 'sources' && k !== 'keys') walk(v, id); };
  for (const e of entries) walk(e, `${e.file} ${e.id}`);
  report('keys in the sentences', [...said].filter(([k]) => !at(k)).map(([k, ids]) => `${k} (${[...ids].slice(0, 3).join(', ')})`), said.size);
  // The helmet has two keys that are easy to mix up.
  const helmet = [...hints].filter(([t]) => /helmet/i.test(t));
  report('keys of the helmet', helmet.filter(([t]) => (/hip/i.test(t) ? 'left alt + h' : /visor|wipe|lamp|light/i.test(t) ? single(t.split(' = ').at(-1))[0] : 'right alt + h') !== flat(t.split(' = ').at(-1))).map(([t, ids]) => `${t} (${ids.join(', ')})`), helmet.length);
  if (process.argv.includes('--keys')) for (const [t] of [...hints].sort()) console.log(`      ${t}   [${single(t.split(' = ').at(-1)).map((k) => once(at(k) ?? ['?']).slice(0, 6).join(' / ')).join(' ; ')}]`);
}

console.log(wrong ? `\n${wrong} to put right.` : '\nEverything named exists.');
process.exitCode = wrong ? 1 : 0;
