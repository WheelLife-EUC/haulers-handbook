// What the pages of mining say in the same words: the name of an ore, what a scanner number is, how hard a rock is, how often something turns up.
import { UNKNOWN, a, and, main, now, num, numberLine, odds, pick, rocks, sceneFor, short, start, starMap, tabs, wayTo, word } from '../parts/index.mjs';

/** What players call it: without the note that it is raw. */
export const plain = (name) => name.replace(/ \((?:ore|raw|r)\)$|^raw /i, '');
/** The name of an ore is the same before and after refining, except for ice. */
export const oreName = (o) => (/^raw ice$/i.test(o.name) ? plain(o.name) : o.refinedName ?? plain(o.name));

// --- Words of the game that answer when one presses them, each once on a page ---
export const MEANS = {
  instability: 'How much the bar jumps while you heat a rock. High means the green zone is hard to hold, so ease off early.',
  resistance: 'How slowly a rock heats up. High means you need a stronger laser.',
  'green zone': 'The part of the bar in which a rock breaks safely. Keep the power there until it does.',
};
export const SCU = () => word('SCU');
/** The first word of `names` in a sentence answers, unless it is in `left` no more: a Set of those one has not met yet on this page. */
export function telling(text, left) {
  for (const name of left) { const at = String(text).indexOf(name); if (at < 0) continue; left.delete(name); return [text.slice(0, at), word(name, { says: MEANS[name] ?? null }), text.slice(at + name.length)].filter(Boolean); } return text;
}
/** "at ARC L5, CRU L4": the first of such names says what a Lagrange point is. */
export const points = (text) => { const [name] = /\b[A-Z]{3}\d?[ \u00a0]L\d\b/.exec(text) ?? []; if (!name) return text; const at = text.indexOf(name); return [text.slice(0, at), word(name, { of: 'Lagrange point' }), text.slice(at + name.length)].filter(Boolean); };
/** "both", "all three", "all 22" */
export const allOf = (n) => (n === 2 ? 'both' : n === 3 ? 'all three' : `all ${num(n)}`);

const several = (count, one, many = `${one}s`) => `${num(count)} ${count === 1 ? one : many}`;
const LOOSE = /^(Reclaimer Multi Geo|Ship Debris)$/; // pieces of no ship one could name
/** What a number on the scanner can be, a hit of signature(): what it is in words, the names it can have, and which drawing and sign show it. */
export function found({ kind, count, names }) {
  const or = and(names.map(plain), { word: 'or', most: 4 });
  if (kind === 'ship') return { words: `${several(count, 'rock')} of ${or}`, names: null, draw: 'rock', sign: 'ore' };
  if (kind === 'vehicle') return { words: `${several(count, 'gem')} for a ROC`, names: or, draw: 'gems', sign: 'ore' };
  if (kind === 'hand') return { words: `${several(count, 'gem')} for your hands`, names: or, draw: 'gems', sign: 'hand' };
  if (kind === 'plants') return { words: several(count, 'plant'), names: null, draw: 'plant', sign: 'plant' };
  if (kind === 'salvage') return names.some((n) => LOOSE.test(n)) ? { words: several(count, 'loose hull piece'), names: null, draw: 'wreck', sign: 'wreck' } : { words: `${several(count, 'wreck')} of ${and(names.map((n) => a(n.replace(/^Debris \((.+)\)$/, '$1'))), { word: 'or' })}`, names: null, draw: 'wreck', sign: 'wreck' };
  return { words: several(count, 'other find'), names: or, draw: 'rock', sign: 'help' };
}

// The marks are where the advice changes: the ores fall into clear groups there.
const JUMPY = [500, 800]; const HARD = [0.5, 0.9];
/** How hard a rock is, as gauges that say what to do about it. */
export function temper({ instability, resistance }) {
  const shaky = instability >= JUMPY[1] ? 'very jumpy, ease off early' : instability >= JUMPY[0] ? 'jumpy, ease off early' : 'calm'; const heat = resistance >= HARD[1] ? 'takes a strong laser' : resistance >= HARD[0] ? 'hard to heat' : resistance >= 0 ? 'easy to heat' : 'heats quickly, start low';
  return [
    instability != null && { name: 'Instability', says: MEANS.instability, have: instability, of: 1000, words: `${num(instability)}: ${shaky}`, long: `Instability ${num(instability)} of 1,000: ${shaky}`, marks: [{ at: JUMPY[0], words: 'jumpy from here on' }, { at: JUMPY[1], words: 'very jumpy from here on' }] },
    resistance != null && { name: 'Resistance', says: MEANS.resistance, have: Math.max(0, resistance), of: 1, words: `${num(resistance * 100)}%: ${heat}`, long: `Resistance ${num(resistance * 100)}%: ${heat}`, marks: [{ at: HARD[0], words: 'hard to heat from here on' }, { at: HARD[1], words: 'needs a strong laser from here on' }] },
  ].filter(Boolean);
}

/** Where the guide sends somebody on a first trip with a ROC, out of its short steps: a cold moon, for which one needs no heat gear. { place, system, far: "2 min" or null } or null. */
export function firstTrip(way) { const step = way?.short?.find((s) => /\bcold\b/i.test(s.how.join(' '))); const go = step?.go?.params; return go?.place ? { place: go.place, system: go.system ?? null, far: /\bmin\b/.test(step.small ?? '') ? step.small : null } : null; }
/** The way to it, beside an answer that names another place because it pays more. */
export const easier = (first, { place, name, system }) => first && first.place !== place && first.place !== name && (!first.system || first.system === system) ? { sign: 'help', words: ['First time? ' + first.place, 'cold', first.far].filter(Boolean).join(', '), key: 'first time', go: ['mine', { tab: 'start', way: 'roc-mining' }] } : null;

const HEAP = 4; // so many of them the drawings show together
/** What the scanner shows for one of them and for the groups it comes in (`least` to `most`). Of a group too large to be drawn it says the smallest and the largest number. */
export const onScanner = (each, least, most, kind) => (most > HEAP ? numberLine({ groups: [{ from: each, kind, words: 'alone' }, { from: each * least, to: each * most, kind, words: `${least === most ? num(most) : `${num(least)} to ${num(most)}`} together` }] }) : rocks({ small: true, each, count: most, kind, words: `One shows ${num(each)}, several show the sum` }));

/** The four ways to dig, by the word the address and the service know: what they are called, the kind of a find that belongs to it, and what shows it. */
export const HOW = {
  ship: { words: 'With a ship', by: 'with a mining ship', one: 'ore', kind: 'ship', method: 'Ship', picture: 'rock', sign: 'ore', scene: 'rocks', finds: 'rocks for ships' },
  roc: { words: 'With a ROC', by: 'with a ROC', one: 'gem', kind: 'vehicle', method: 'ROC or vehicle', picture: 'gems', sign: 'ore', scene: 'outpost', finds: 'gems for a ROC' },
  hand: { words: 'By hand', by: 'by hand', one: 'gem', kind: 'hand', method: 'By hand', picture: 'gems', sign: 'hand', scene: 'cave', finds: 'gems' },
  plants: { words: 'Plants', by: 'picked by hand', one: 'plant', kind: 'plants', method: 'Pick by hand', picture: 'plant', sign: 'plant', scene: 'outpost', finds: 'plants' },
};
export const howOf = (methods) => Object.keys(HOW).find((k) => methods.includes(HOW[k].method)) ?? 'ship';

export const KINDS = Object.keys(HOW);

const SYSTEMS = ['Stanton', 'Pyro', 'Nyx']; export const ALL = 'all';
/** The sky behind a map of this star system. */
export const skyOf = (system) => sceneFor({ system });
/** What stands in place of a price: nobody has reported one, or the list of all prices is not here itself. */
export const noPrice = (view) => ({ coming: 'price on its way', never: 'price not known' })[view.missing('cargo')] ?? UNKNOWN.sell;
const picked = { how: null, system: null }; // what one picked last on Ores or on Places: both go on with it as long as the window is there
/** What the player's ship can do: mine rocks, carry a ROC, or bring somebody who digs by hand. */
async function able(view) {
  const { ship } = view.me; if (!ship) return 'hand'; const [mine, roc] = await Promise.all([view.call('ship', ship.id), view.call('coachWay', 'roc-mining')]);
  if (mine?.roles.includes('mining')) return mine.roles.includes('ground') ? 'roc' : 'ship'; return roc?.fits.some((f) => f.startsWith('Your ')) ? 'roc' : 'hand';
}
/** Which way to dig and which star system: what the address says, else what was picked last, else what the ship can do and where the player is. `asks` is the system as the service takes it, '' for all. more: further ways that only this page knows. */
export async function choice(view, more = []) {
  const how = view.params.how ?? picked.how; const system = view.params.system ?? picked.system ?? view.me.place?.system; const known = system === ALL || SYSTEMS.includes(system) ? system : SYSTEMS[0];
  return { how: Object.hasOwn(HOW, how ?? '') || more.includes(how) ? how : await able(view), system: known, asks: known === ALL ? '' : known };
}
/** The two filters both pages begin with. counts: how many each way has, where the page knows it. */
export const filters = (view, { how, system }, counts = null) => {
  const turn = (patch) => { Object.assign(picked, patch); view.set({ ...patch, id: null, all: null }); };
  return [() => pick({ about: 'How you dig', key: 'how', value: how, rows: KINDS.map((k) => ({ value: k, words: HOW[k].words, ...(counts && { count: counts[k] }) })), onpick: (k) => turn({ how: k }) }), () => tabs({ about: 'Star system', key: 'system', open: system, onpick: (s) => turn({ system: s }), rows: [...SYSTEMS, ALL].map((s) => ({ id: s, words: s === ALL ? 'All' : s })) })];
};

/** "1 in 6" out of a share of 18 (of 100), "nearly all" from 95 on, null when nobody knows. */
export const often = (share) => (share > 0 ? odds(share / 100, { of: 'all' }) : null);

/** "1 find in 6", "2 finds in 5", "nearly all finds" */
export const finds = (odds) => (/^1 in/.test(odds) ? odds.replace('1 in', '1 find in') : / in /.test(odds) ? odds.replace(' in', ' finds in') : `${odds} finds`);

// --- Places where something lies: { name, type, parent, places, system } ---
const CAVE = /, caves$/; const BELT = / (halo|belt|ring)$/i;
/** The caves have it in their name, a sentence has it once. Of more than four it names two. "HUR L2" stays on one line. */
export const spotName = (name) => String(name ?? '').replace(/^(.+), caves$/, (_, names) => { const all = names.split(/, | and /); return all.length > 4 ? `${all[0]}, ${all[1]} and ${num(all.length - 2)} more` : names; }).replace(/\b([A-Z]{3}) (L\d)\b/g, '$1\u00a0$2');
export const onOrAt = (type) => (type === 'Moon' || type === 'Planet' ? 'on' : 'at');
/** What sort of place that is. told: a tab beside it says the star system already. */
export function whatIs({ name, type, parent, places = [], system }, told = false) {
  const of = parent && parent !== system ? parent : null; const inside = told ? '' : ` in ${system}`;
  if (CAVE.test(name)) return places.length > 1 ? `Caves${inside}` : of ? `A cave on ${of}` : `A cave${inside}`;
  if (type === 'Moon') return of || !told ? `A moon of ${of ?? system}` : 'A moon'; if (type === 'Planet') return `A planet${inside}`;
  if (BELT.test(name)) return of ? `A belt of asteroids around ${of}` : `A belt of asteroids${inside}`;
  return told && /\basteroids?\b/i.test(name) ? null : `Asteroids${inside}`;
}
const GROUND = { arid: 'on dry ground', 'semi arid': 'on half dry ground', balanced: 'on ground that is neither dry nor wet', granite: 'on granite', limestone: 'on limestone', 'loose rock': 'among loose rocks', 'grass low': 'in short grass', 'grass high': 'in tall grass', 'water stagnant': 'near standing water', 'stagnant water': 'near standing water', 'deciduous tree': 'near leafy trees', 'tall tree': 'near tall trees', 'fauna sustaining': 'where animals live' };
/** Where on a planet to look, as far as only its ground is known: "near standing water". */
export const groundOf = (list) => and([...new Set((list ?? []).map((g) => GROUND[g] ?? `on ${g}`))], { word: 'or' });

/** Where one flies to, as the parts read a place. The minutes with their parts: under half a minute is less than one. */
export const flown = (go) => go && { place: go.place, system: go.system, short: go.place, minutes: go.flight?.seconds == null ? go.flight?.minutes ?? null : go.flight.seconds / 60, jumps: go.flight?.jumps ?? 0, here: go.flight?.here ?? false };
/** What a spot is called: a rock of a belt has a number for a name, then the belt says more ("Aaron Halo", not "Mining Base #A73-HTJ"). */
export const spotOf = (place, area) => (LOST.test(place ?? '') ? spotName(area) : place);
/** "Show the way to CRU L4", and "Show the way there" where the name is too long for the button. */
export const leadTo = (go, area) => { const name = spotOf(go.short, area); return name.length > 26 ? 'Show the way there' : wayTo({ ...go, short: name }); };

/** The button under a place where something lies: the way there, and as long as nobody knows the way the star map, with the place on it if the map has it. */
export function goThere(view, { go, name, places, system, title }, map) {
  if (view.me.place && go?.minutes != null) return main({ sign: 'route', words: leadTo(go, name), go: ['way', { place: go.place, system: go.system }] });
  const seen = places.filter((p) => map?.seats[p]); return main({ sign: 'globe', words: !seen.length ? `Show ${system} on the map` : seen.length > 1 ? 'Show them on the map' : 'Show it on the map', go: ['places', { tab: 'map', system, ...(seen.length > 0 && { marks: seen, title }) }] });
}

const LOST = /#|^RMB-/; // rocks with a number for a name
const flat = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** The seat of a place on the map of its star system: a point or a planet of that name, a moon by a point on it, else by its planet. Several belts are not on it: then neither is a single rock of them, for it would mark the planet that is next to it. */
function seat({ points, planets }, name) {
  const key = flat(name); if (!key || LOST.test(name)) return null;
  const at = points.find((p) => flat(p.name) === key || flat(p.short) === key) ?? planets.find((p) => flat(p.name) === key) ?? points.find((p) => flat(p.moon) === key) ?? planets.find((p) => p.moons.some((m) => flat(m) === key));
  return at ? { x: at.x, y: at.y } : null;
}
/** What a page keeps of a star system: planets, the player's own seat, the gate one comes in by, and the seats of `places` ([name, parent]) that are on it. */
export async function chart(view, system, places) {
  const m = system ? await view.call('starMap', system) : null; if (!m) return null; const home = view.me.place?.system; const gate = home && home !== m.system ? m.gates.find((g) => g.to === home) : null;
  return { system: m.system, planets: m.planets.map(({ name, x, y }) => ({ name, x, y })), here: m.here ? { name: m.here.name, x: m.here.x, y: m.here.y } : null, gate: gate ? { id: gate.id, name: gate.name, x: gate.x, y: gate.y, to: gate.to } : null, seats: Object.fromEntries(places.map(([name, parent]) => [name, seat(m, name) ?? seat(m, parent)]).filter(([, at]) => at)) };
}
const LATELY = 30 * 60000;
/** The map of a star system with what lies there. A mark takes its seat by the name of its place; what is not on the map has none, the list beside it names it all the same. When that is the answer itself, the map says so: `at` is what its place is called. */
export function rockMap(view, map, { about, marks, others = [], open = null, onpick = null }) {
  const seen = marks.filter((m) => map?.seats[m.place]).map((m) => ({ ...m, ...map.seats[m.place] })); if (!map || !seen.length) return null; const lost = marks.find((m) => m.best && !map.seats[m.place]); const legend = lost?.at && { mark: null, words: `${lost.at}: not on this map` }; const { place, live } = view.me; const still = live || !place?.at || now() - place.at < LATELY;
  return starMap({ about, planets: map.planets, legend, others, open, onpick, trip: !!map.here && !seen.some((m) => m.best && m.here), gates: map.gate ? [{ ...map.gate, words: `from ${map.gate.to}` }] : [], marks: [...(map.here ? [{ id: 'you', name: short(map.here.name), x: map.here.x, y: map.here.y, here: true, words: `${short(map.here.name)}, ${still ? 'you are here' : 'where you were'}` }] : []), ...seen] });
}
