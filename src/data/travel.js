'use strict';
// How far two places are apart, and how long a ship is in quantum travel between them. The places and the drives come from the newest game files.
// And what to do on the way there, step by step.
const { norm, glue, called } = require('./text');

const source = { name: 'gameMap', label: 'Where places are and how fast ships fly', host: 'github', maxAgeHours: 168, shape: 1, files: ['starmap', 'ship-components'] };

const METRES = 1e9; // in a million km
const tidy = (millionKm) => Math.round(millionKm * 1e4) / 1e4; // to the nearest 100 km

/** The star map and the ship parts, cut down to the places that have a name and a position, and the quantum drives. */
function readMap({ starmap, 'ship-components': parts }) {
  const byRecord = new Map(starmap.locations.map((l) => [l.recordName, l]));
  const climb = (l, ok, steps = 20) => (!l || ok(l) ? l : steps ? climb(byRecord.get(l.parent), ok, steps - 1) : null); // up to what a place is on or around
  const seen = new Map();
  for (const l of starmap.locations) {
    const spot = climb(l, (x) => x.position); // a city has none of its own, it turns with its planet
    if (!l.displayName || !spot || (spot !== l && spot.type === 'Star')) continue; // somewhere around the star is not in the star
    const [x, y, z] = [spot.position.x, spot.position.y, spot.position.z].map((n) => tidy(n / METRES));
    if (![x, y, z].every(Number.isFinite)) continue;
    const on = climb(l, (x) => x.type === 'Planet' || x.type === 'Moon');
    const p = { name: l.displayName, system: l.system ?? l.displayName, x, y, z }; // only the stars name no system: they are one
    if (on && on !== l) p.on = on.displayName;
    if (['Star', 'Planet', 'Moon'].includes(l.type)) p.body = l.type;
    if (['Star', 'Planet'].includes(l.type)) p.size = tidy((l.quantum?.obstructionRadius ?? 0) / METRES); // how close a ship can pass in quantum travel. Moons are too small to matter
    if (l.hiddenInStarmap) p.hidden = true;
    const key = [p.system, p.name, x, y, z].join('|');
    if (!seen.has(key) || seen.get(key).hidden) seen.set(key, p);
  }
  const drives = parts.quantumDrives.map(({ name, stats: s, stockOn }) => ({
    name, speed: s.driveSpeed, first: s.stageOneAccelRate, second: s.stageTwoAccelRate, engage: s.engageSpeed, spool: s.spoolUpTime,
    ships: (stockOn ?? []).map((ship) => ship.replace(/^.*\./, '').toLowerCase().replaceAll('_', '-')), // as the wiki writes them in its links
  })).filter((d) => [d.speed, d.first, d.second, d.engage, d.spool].every((n) => n > 0) && d.speed > d.engage);
  return { places: [...seen.values()], drives };
}

/**
 * Seconds in flight. A drive speeds up evenly until it engages, then harder and harder up to its top speed, and brakes the same way.
 * Players measured that in the game (starcitizen.tools, "Guide:Quantum travel mechanics"). Distance by speed alone would be a third too short.
 */
function driveTime(metres, { speed, first, second, engage }) {
  const early = engage / first;
  const late = (2 * (speed - engage)) / (first + second);
  const way = (t) => {
    const u = Math.max(0, t - early);
    return (first * Math.min(t, early) ** 2) / 2 + engage * u + (first * u ** 2) / 2 + ((second - first) * u ** 3) / (6 * late);
  };
  const full = early + late;
  if (metres >= 2 * way(full)) return 2 * full + (metres - 2 * way(full)) / speed;
  let [low, high] = [0, full]; // too short for the top speed: half the way is speeding up, the other half braking
  for (let i = 0; i < 50; i++) { const t = (low + high) / 2; if (way(t) < metres / 2) low = t; else high = t; }
  return 2 * low;
}

/** One key for the ways the sites spell a place: "Area 18" and "Area18", "Checkmate" and "Checkmate Station", "Pyro Gateway (Stanton)". */
const keyOf = (name) => glue(norm(called(name.replace(/\s*\([^)]*\)$/, ''))).replace(/ (station|outpost)$/, ''));
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** The one spot they all mean, or null when they lie apart. */
const single = (list) => (list.length && list.every((p) => p.system === list[0].system && !apart(p, list[0])) ? list[0] : null);

/** `listed` are the helper's own places. They say what is a station, and a station is not on its planet. */
function createMap({ places, drives }, listed = []) {
  const byName = Map.groupBy(places, (p) => keyOf(p.name));
  const systems = [...new Set(places.map((p) => p.system))];
  const bodies = Object.groupBy(places.filter((p) => p.size), (p) => p.system);
  const stations = new Set(listed.filter((p) => p.kind === 'Station').map((p) => `${p.system}|${p.name}`));

  /** Where a place is: "Area 18", or "Area 18, ArcCorp" as the offers write it. `near` names its moon or planet when only that is on the map. */
  function place(name, system = null) {
    const [spot, ...around] = String(name ?? '').split(', ');
    const said = systems.find((s) => spot.endsWith(`(${s})`) || spot.endsWith(`(${s} system)`));
    const named = (text) => (byName.get(keyOf(text)) ?? []).filter((p) => p.system === (system || said || p.system));
    const all = named(spot);
    const own = single(all.filter((p) => p.on && around.some((a) => keyOf(a) === keyOf(p.on)))) ?? single(all.filter((p) => !p.hidden)) ?? single(all);
    const body = own ? null : around.map((a) => single(named(a).filter((p) => p.body === 'Moon' || p.body === 'Planet'))).find(Boolean);
    if (!own && (!body || (body.body !== 'Moon' && stations.has(`${body.system}|${spot}`)))) return null;
    const { x, y, z, system: where } = own ?? body;
    return { name: spot, system: where, x, y, z, near: body?.name ?? null };
  }

  /** "Pyro Gateway" in Stanton comes out at "Stanton Gateway" in Pyro. One without the other leads nowhere yet. */
  const gate = (from, to) => place(`${to} Gateway`, from);
  /** The systems on the way, with as few jumps as possible: each one costs time that nobody has measured. */
  function wayTo(from, to) {
    const ways = [[from]];
    for (const way of ways) {
      const here = way.at(-1);
      if (here === to) return way;
      ways.push(...systems.filter((s) => !way.includes(s) && gate(here, s) && gate(s, here)).map((s) => [...way, s]));
    }
    return null;
  }
  /** The star or planet that the straight line runs into, unless you start or land there. */
  function inTheWay(a, b) {
    const length = apart(a, b);
    return (bodies[a.system] ?? []).find((c) => {
      if (!length || Math.min(apart(a, c), apart(b, c)) < 2 * c.size) return false;
      const t = Math.min(1, Math.max(0, ((c.x - a.x) * (b.x - a.x) + (c.y - a.y) * (b.y - a.y) + (c.z - a.z) * (b.z - a.z)) / length ** 2));
      return apart(c, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: a.z + t * (b.z - a.z) }) < c.size;
    }) ?? null;
  }

  /** The drive a ship comes with. Special editions are not in the files, but have the speed of their drive in the wiki. */
  function driveOf(ship) {
    if (!ship) return null;
    const same = drives.filter((d) => Math.abs(d.speed / 1000 - ship.quantumSpeed) < 1).sort((a, b) => b.ships.length - a.ships.length);
    return drives.find((d) => d.ships.includes(ship.slug)) ?? same[0] ?? null;
  }
  /** Of many ships one with the drive that more of them come with than any other. */
  function typical(ships) {
    const alike = [...Map.groupBy(ships.filter(driveOf), (s) => driveOf(s).name).values()];
    return alike.sort((a, b) => b.length - a.length)[0]?.[0] ?? null;
  }

  /** The whole trip for the screens. Places as text or as `{ place, system }`, the ship as the wiki lists it. Null when a place or a way is not known; the time is null without a drive. */
  function flight(from, to, ship) {
    const [a, b] = [from, to].map((p) => (p && typeof p === 'object' ? place(p.place, p.system) : place(p)));
    const way = a && b && wayTo(a.system, b.system);
    if (!way) return null;
    const drive = driveOf(ship);
    const blocks = [];
    const legs = way.map((system, i) => {
      const [start, end] = [i ? gate(system, way[i - 1]) : a, i < way.length - 1 ? gate(system, way[i + 1]) : b];
      const block = inTheWay(start, end);
      if (block) blocks.push(`the way round ${block.body === 'Star' ? 'the star' : block.name}`);
      const long = apart(start, end);
      return { system, from: start.name, to: end.name, distance: tidy(long), seconds: !drive ? null : long ? Math.round(drive.spool + driveTime(long * METRES, drive)) : 0 };
    });
    const sum = (key) => legs.reduce((n, l) => n + l[key], 0);
    const seconds = drive ? sum('seconds') : null;
    return {
      from: { name: a.name, system: a.system, near: a.near }, to: { name: b.name, system: b.system, near: b.near }, legs, jumps: legs.length - 1, distance: tidy(sum('distance')),
      drive: drive?.name ?? null, seconds, minutes: seconds && Math.max(1, Math.round(seconds / 60)),
      missing: [...blocks, ...(legs.length > 1 ? ['the jump tunnel'] : []), 'take-off', 'lining up the ship', 'landing', 'loading'], // not in the time, because it is not known
    };
  }

  return { place, flight, driveOf, typical, distance: (from, to) => flight(from, to)?.distance ?? null, tripTime: (from, to, ship) => flight(from, to, ship)?.seconds ?? null };
}

// --- What to do on the way ---
// The words are those of the help answers (coach/howto.json), and the keys come from there, so that a step never says something else than the help behind it.
const { answers } = require('./coach/howto.json');
const keysFor = (help, ...actions) => { const { keys } = answers.find((a) => a.id === help); return actions.map((action) => keys.find((k) => k.action === action)); };
const [MAP, ROUTE, INSIDE] = keysFor('use-the-map', 'Map', 'Plan a route', 'Map of the place I am in');
const LED = { words: `Press ${MAP.keys}, then ${INSIDE.keys}, for the map of the place. It can guide you there.`, keys: [MAP, INSIDE] };
const [NAV, START] = keysFor('quantum-travel', 'Switch travel mode on or off', 'Start the jump');
const [OPEN] = keysFor('fly-to-another-system', 'Open the jump point');
const [ASK, GEAR, SINK] = keysFor('land', 'Ask for a landing spot', 'Landing gear', 'Land by itself');

const low = (text) => text[0].toLowerCase() + text.slice(1);
const say = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 3 });
/** What is worked out from something nobody reported: "~630", and from 100,000 on in whole thousands. */
const about = (n) => `~${say(n >= 100000 ? Math.round(n / 1000) * 1000 : Math.round(n))}`;
// The same rule as several() of the window (ui/parts/say.mjs): what one counts gets an s, what ends in a color, an edition or a number stays as it is.
const COUNTED = /(rifle|pistol|shotgun|crossbow|scattergun|repeater|cannon|gatling|railgun|laser|launcher|gun|knife|scope|magazine|grenade|helmet|backpack|undersuit|core|suit|module|cooler|shield|drive|radar|turret|torpedo|missile|rack|pod|blade|beam|jet|[LSH]MG|tool|device|battery|canister|medpen|pen|bottle|crate|box|gem|crystal|stone|ship|part|piece|coin|token|fabricator|elevator)$/i;
function several(name) {
  if (!COUNTED.test(name)) return name;
  if (/knife$/i.test(name)) return name.replace(/fe$/, 'ves');
  return /(x|s|ch|sh)$/i.test(name) ? `${name}es` : /[^aeiou]y$/i.test(name) ? `${name.slice(0, -1)}ies` : `${name}s`;
}
/** "12 SCU Agricium", "3 CR-60", "2 P4-AR Rifles". */
const thingWords = ({ amount, cargo, name }) => [say(amount), cargo && 'SCU', name && !cargo && amount !== 1 ? several(name) : name].filter(Boolean).join(' ');
/** The same inside a sentence: "12 SCU of Agricium", "2 P4-AR Rifles", "the P4-AR Rifle". */
const thingOf = ({ amount, cargo, name }) => (!name ? 'it' : cargo ? `${say(amount)} SCU of ${name}` : amount > 1 ? thingWords({ amount, name }) : /^the /i.test(name) ? name : `the ${name}`);
const minutesOf = (seconds) => { const n = Math.round(seconds / 60); return `${n < 1 ? 'under 1' : n} min`; };

/** Where in a place one trades, out of an offer: "CenterMass - IO North Tower - Area 18" is CenterMass in the IO North Tower. No counter where the shop is called like its place. */
function counterOf({ shop, place, source }) {
  const bare = (text) => glue(norm(String(text ?? '').replace(/\band\b|&/g, ' '))).replace(/outpost$/, '');
  const where = bare(place);
  let parts = String(shop ?? '').split(/\s+-\s*|\s*-\s+/).map((x) => x.trim()).filter(Boolean);
  if (source === 'CStone') parts = parts.slice(-2).reverse(); // it writes "Plaza - IO-North tower - Centermass", from the outside in and without the place
  while (parts.length && where.includes(bare(parts.at(-1)))) parts.pop();
  const [name = null, ...more] = parts;
  const inside = more.at(-1) ?? null;
  const spelled = inside && inside.replace(/[^A-Z]/g, '') === name; // "TDD - Trade and Development Division" names no building
  return { counter: name === 'Admin' ? 'Admin office' : name, inside: spelled ? null : inside };
}
/** "Go to the Admin office", but "Go to CenterMass". */
const KINDS_OF = /^(Armor|Guns|Hot Dogs|Noodles|Personal Weapons|Pizza|Rust|Ship Parts|Ship Weapons|Sundries|Tools & Supplies|Weapons and Armor)$/; // named after what they sell: "Go to the shop "Armor""
const withThe = (counter) => (KINDS_OF.test(counter) ? `the shop "${counter}"` : /^(?!.*'s\b).*\b(?:office|shop|store|terminal|kiosk|refinery|pharmacy|bar|sales|services|center|clinic|hospital)$/i.test(counter) ? `the ${counter}` : counter);

const IN = { Station: ['in the station', 'at'], City: ['in the city', 'in'], Outpost: ['at the outpost', 'at'] };
/** One step in the form that the page and the card over the game share. `way` is the counter in one line, `lines` what stands on the receipt, and `doneBy` what the game has to show for it to be ticked, else the player does that. */
const step = (kind, title, how, help = null, keys = [], more = {}) => ({ kind, title, way: null, how: how.filter(Boolean), help, keys: keys.map((k) => ({ ...k })), lines: [], flight: null, doneBy: null, sign: null, ...more });

/**
 * To the next place. `legs` are the parts of the way between two jump tunnels: [{ system, call, name, to, flight, skip }], where `call` is what the map of the game calls the end of it.
 * Nobody has to fly a leg with `skip`, and how long a tunnel takes nobody knows. `area` is the belt they want to, where the map only has something in it. `to` of a flight is where the game sees them once it is over.
 */
const goSteps = (legs) => legs.flatMap(({ call, name, to, flight = null, skip = false, area = null }, i) => {
  const after = legs[i + 1]?.system;
  const which = legs.length > 1 ? ` to ${name}` : null;
  return [
    ...(skip ? [] : [
      step('route', `Plan the route${which ?? ''}`, [`Press ${MAP.keys}, click ${after ? call : name.replace(` (${to.system})`, '')}${area ? `, it lies in the ${area},` : ''} and press ${ROUTE.keys}.`], 'use-the-map', [MAP, ROUTE], { copy: call }),
      step('fly', which ? `Fly${which}` : 'Fly there', [`${NAV.keys} until NAV shows.`, `Point at the marker, ${low(START.keys)}.`], 'quantum-travel', [NAV, START], { flight, to, doneBy: 'place' }),
    ]),
    ...(after ? [step('jump', `Fly through the jump tunnel to ${after}`, [
      'Stay in NAV mode with QT on your display and fly through the rings.', `Hold still until your display says Activate Jump Point, then click ${low(OPEN.keys)}.`, 'Fly in and steer through the middle of the tunnel, around walls and pillars.',
    ], 'fly-to-another-system', [NAV, OPEN], { doneBy: 'jump' })] : []),
  ];
});
/** Down to the ground. `stored`: a trade screen there looks for the ship. `open`: there is nothing but ground, for somebody who mines on foot or with a ROC. */
function landStep(kind, { stored = false, open = false } = {}) {
  const down = (how, title = 'Land', keys = [ASK, SINK]) => step('land', title, how, 'land', keys, { doneBy: 'landed' });
  if (kind === 'Outpost') return down(['Use any free pad.', stored && 'Landing just anywhere, the trade screen does not find your ship.'], 'Land', [SINK]);
  if (kind === 'Station' || kind === 'City') return down([`Press ${ASK.keys} near the ${kind === 'City' ? 'spaceport' : 'station'}, follow the marker, ${low(SINK.keys)}.`, stored && 'Then use a Fleet Manager terminal.'], 'Land and store your ship');
  if (open) return down([`Press ${GEAR.keys} to put the landing gear down.`, `${SINK.keys} and let the ship land by itself.`], 'Land', [GEAR, SINK]);
  return down([`Press ${ASK.keys} to ask for a landing spot, follow the marker, ${low(SINK.keys)}.`]);
}
/** The end of a way to a place where there is nothing to trade. `bare`: nobody has reported a pad there. */
const beStep = (bare) => step('be', 'You are there', [bare && 'Nobody has reported landing pads there.'], null, [], { doneBy: 'place' });
const ROCKS = {
  ship: ['mine-with-ship', ['Ping', 'Mining mode'], ['Press M and hold Tab: the numbers of the rocks appear.']],
  vehicle: ['mine-with-vehicle', ['Ping', 'Mining mode'], ['Hold and release Tab to look for gem rocks nearby.', 'Drive close to a rock and press M for mining mode.']],
  hand: ['mine-by-hand', ['Scan'], ['Find a small rock with crystals in or near a cave, or on open rocky ground.', 'Hold right mouse on it to scan it.']],
  salvage: ['scrape-hull', ['Scanning mode', 'Salvage mode', 'Beam on or off'], ['Press V and scan a wreck: owner Gamerules means it is free to take.', 'Press M for salvage mode, fly close and press left mouse to start the beam.'], 'Find a wreck'],
};
/** The end of a way to a mining area, by how the rocks there are mined, or to one with wreckage. */
const rockStep = (by) => { const [help, actions, how, title = 'Find the rocks'] = ROCKS[by] ?? ROCKS.ship; return step('be', title, how, help, keysFor(help, ...actions)); };

const GONE = { no: 'Nobody has reported that they buy it there.', old: 'The last report from there is too old to count on.', full: 'It was reported full, and buys nothing now.', room: 'It was reported to have no room for more.' };
const ELSE = { buy: 'Nobody has reported that they sell it there.', rent: 'Nobody has reported that they rent it out there.' };
const DEALS = {
  sell: { cargo: ['sell-cargo', ['In the terminal, choose your ship as the source.']], gear: ['sell-found-gear', ['In the terminal, choose where the gear is.']] },
  buy: {
    cargo: ['buy-and-load-cargo', ['Press F at the trade kiosk and open Buy.', 'Under Choose Destination, pick your ship.']], gear: ['buy-in-shop', ['Press F at a shop screen to see everything it sells.', 'Under Choose Destination, pick yourself or local storage.']],
    ship: ['buy-ship', ["Press F at the shop's screen and choose the ship.", 'Press Purchase Ship, then Confirm Purchase.']],
  },
  rent: { ship: ['rent-ship', ['Press F at a rental screen and choose the ship.', 'Choose how many days you want it, then confirm and pay.', 'Call the ship at a Fleet Manager terminal.']] },
};
/**
 * At the counter: `does` is sell, buy or rent, and `lines` the receipt, [{ name, amount, cargo, ship, counter, inside, … }]. `walk` is the way there on foot (inside.js), and in a station or a city the map of the game leads on.
 * `why` is there when nothing of it can be sold (reasonOf in stops.js, `least` is its smallest box). Without lines and without that nothing is known yet.
 */
function dealStep(does, lines, { kind = null, here = false, walk = null, photo = null, plan = null, why = null, least = null }) {
  const [help, how] = !lines.length && !why ? [null, []] : DEALS[does][lines.some((l) => l.cargo) ? 'cargo' : lines.some((l) => l.ship) ? 'ship' : 'gear'] ?? Object.values(DEALS[does])[0];
  const keys = answers.find((a) => a.id === help)?.keys ?? [];
  const gone = ELSE[does] && why ? ELSE[does] : why === 'boxes' && least ? `They only take boxes of ${say(least)} SCU or larger.` : GONE[why];
  const [building, other] = [...new Set(lines.map((l) => l.inside))];
  const led = lines.length > 0 && (here || kind === 'Station' || kind === 'City');
  const where = [...Map.groupBy(lines, (l) => l.counter)].map(([counter, l]) => `${counter ? `${counter}: ` : ''}${l.map(thingWords).join(', ')}`).join('. ');
  const shops = does === 'sell' ? [] : [...new Set(lines.map((l) => l.counter))]; // whoever buys has to find the shop: with one alone its name is the title
  return step(does, `${{ sell: 'Sell', buy: 'Buy', rent: 'Rent' }[does]} ${shops.length === 1 && shops[0] ? `at ${withThe(shops[0])}` : IN[kind]?.[0] ?? 'there'}`, [
    ...(walk?.how ?? [building && !other && `It is in ${building}.`]), led && LED.words, ...(gone ? [gone] : how),
  ], help, [...(led ? LED.keys : []), ...keys.filter((k) => /^Use /.test(k.action))], { way: where || null, lines, photo, plan });
}
/** Bought cargo on board: by itself where the station does that (`loading`), else by hand. */
function loadStep({ kind = null, boxes = null, loading = null, walk = null }) {
  if (loading) return step('load', 'The station loads it', [`It takes ~${minutesOf(loading.seconds)} and costs ${about(loading.fee)} aUEC.`], 'buy-and-load-cargo', [], { loading });
  const beam = kind === 'Outpost';
  return step('load', boxes === 1 ? 'Load the box by hand' : `Load ${boxes ?? 'the'} boxes by hand`, [...(walk?.how ?? []), beam ? 'Load the boxes with your tractor beam: outposts do not do it for you.' : 'Bring the boxes up with the freight elevator and load them.'],
    beam ? 'use-tractor-beam' : 'use-freight-elevator', beam ? keysFor('use-tractor-beam', 'Grab', 'Closer or further away') : keysFor('use-freight-elevator', 'Use the screen'), { loading: null });
}
/** Something that the player left in another place comes along first. */
function fetchStep({ short, kind, flight, walk = null }, lines) {
  const cargo = lines.some((l) => l.cargo);
  const far = flight?.here ? 'right here' : flight?.seconds == null ? null : `${minutesOf(flight.seconds)}${flight.jumps ? ' and one jump' : ''} from here`;
  return step('load', `Fetch ${lines.length > 1 ? 'them' : 'it'} ${IN[kind]?.[1] ?? 'at'} ${short}`, [
    `${[lines.filter((l) => l.name).map(thingWords).join(', '), far].filter(Boolean).join(', ')}.`.replace(/^\.$/, '').replace(/^./, (c) => c.toUpperCase()), ...(cargo && walk ? walk.how : []), cargo ? 'Bring the boxes up with the freight elevator and load them.' : 'Press F at a Storage Access kiosk in your room, a hangar or a station.',
  ], cargo ? 'use-freight-elevator' : 'store-and-move-things', cargo ? keysFor('use-freight-elevator', 'Use the screen') : keysFor('store-and-move-things', 'Use the kiosk'), { flight, lines });
}
/** Raw ore into the refinery. `sell` is the short name of the place that buys what comes back. */
const refineStep = ({ method = null, back = null, sum = null, sell = null, ...ore }, walk = null) => step('refine', 'Hand in the ore', [
  ...(walk?.how ?? []),
  `${method ? `At the refinery choose ${method}. ` : ''}Fee and time stand on the screen.`, 'Add a timer, so the helper tells you when it is done.', back && sell && `Then sell ${say(back)} SCU at ${sell.short}${sum ? `: ${about(sum)} aUEC` : ''}.`,
], 'refine-ore', keysFor('refine-ore', 'Use the terminal'), { refine: { ...ore, method, back, sum, sell } });
/** The steps of a job as its page draws them. The flight to where it is offered stands before them already, and whoever takes it there has to know which one. */
const jobSteps = (steps, title = null) => (steps[0]?.draw === 'fly' ? steps.slice(1) : steps).map((s) => step('job', s.big, [s.small, s.draw === 'take' && title && `It is called "${title}".`], null, [], { sign: [s.draw, s.way].filter(Boolean).join(' ') || null }));

/** The large line for one stop: "Fly to CRU-L1 and sell for 233,184 aUEC". `what` are its parts, and `counters` those that are visited, for whoever stands in the place already. */
function headline({ short, kind, first, here, what, counters, cargo }) {
  const then = what.map((x) => ` and ${x}`).join('');
  const there = `${IN[kind]?.[1] ?? 'at'} ${short}`;
  if (!here) return `Fly ${first ? '' : 'on '}to ${short}${then}`;
  if (!then) return `You are ${there}`;
  return `Go to ${counters.length > 1 ? `${counters.length} counters ${there}` : withThe(counters[0] ?? (cargo ? 'trade kiosk' : 'shop'))}${then}`;
}
/** The large line where none of the goods that should be sold there can be. `left` is the first of them. */
const unsold = ({ short, kind, here, left }) => {
  const there = here ? 'here' : `${IN[kind]?.[1] ?? 'at'} ${short}`;
  return { full: `${short} was reported full`, room: `${short} has no room for more`, boxes: `${here ? 'They' : short} only take${here ? '' : 's'} larger boxes`, old: `No fresh reports ${here ? 'from here' : `from ${short}`}` }[left.why] ?? `Nobody ${there} buys it`;
};
/** What the first step that is not done asks for, as the largest words of the page, of Home and of the card over the game: nobody shall fly on without what still lies elsewhere. A stop has its own line, `title`, until one is there. */
function headlineOf(steps, stops) {
  const lit = steps.find((s) => !s.done) ?? steps.at(-1);
  if (!lit) return null;
  const stop = stops[lit.stop];
  const open = lit.lines.filter((l) => !l.done);
  const things = (list) => (list.length > 1 ? `${list.length} things` : thingOf(list[0]));
  const sum = open.reduce((n, l) => n + (l.sum ?? 0), 0);
  const worth = sum ? ` for ${say(sum)} aUEC` : '';
  if (lit.kind === 'load') return open.length ? lit.title.replace(/^Fetch (?:it|them)/, `Fetch ${open.length > 1 ? `${open.length} things` : open[0].name ? thingWords(open[0]) : 'it'}`) : lit.title;
  const begun = steps.some((s) => s.stop === lit.stop && s.done) || open.length < lit.lines.length;
  if (!begun || ['route', 'fly', 'jump', 'land'].includes(lit.kind) || (stop.left?.length && !lit.lines.length)) return stop.title;
  if (lit.kind === 'sell') return `${lit.title}${worth}`;
  if (['buy', 'rent'].includes(lit.kind)) return open.length ? `${lit.kind === 'buy' ? 'Buy' : 'Rent'} ${things(open)}${worth}${lit.kind === 'rent' && worth ? ' a day' : ''}` : lit.title;
  if (lit.kind === 'refine') return `Hand in ${oreWords(lit.refine)}`;
  return lit.kind === 'be' && !lit.help ? `You are ${IN[stop.kind]?.[1] ?? 'at'} ${stop.short}` : lit.title;
}
const oreWords = ({ scu }) => `${scu ? `${say(scu)} SCU of` : 'your'} raw ore`;

module.exports = {
  LED, several, thingOf, unsold, headlineOf, oreWords,
  source, readMap, createMap, driveTime, keyOf,
  counterOf, goSteps, landStep, beStep, rockStep, dealStep, loadStep, fetchStep, refineStep, jobSteps, headline, say, about, thingWords, minutesOf,
};
