// Two or three things side by side: what do I win and lose? The large line says what the best of them does best, the one below what the others have over it, the table shows it row by row. One page for ships, for gear and for parts of ships. Which one is best in a row comes from the service (`best` there).
import { and, answer, buttons, buyWay, compare, empty, h, kept, link, links, liters, main, minutes, num, short, signed, start, thing, where } from '../parts/index.mjs';
import { free, most, onlyHere, over, soon } from './shared-make.mjs';
import { drawn } from './shared-gear.mjs';
import { bare, NUMBERS, pictureOf, shipOf, SLOT_OF, written } from './shared-ships.mjs';

export const title = 'What do I win and lose against the others?';
export const lists = (params, screen) => [screen === 'ships' ? 'ships' : 'gear']; // ships do not wait for the prices of gear

const asked = ({ compare: ids }) => [...new Set([ids].flat().flatMap((k) => String(k ?? '').split(',')).filter(Boolean))];
const FIT = 3; // so many stand side by side
export async function load(view) {
  const all = asked(view.params); const keys = all.slice(0, FIT); const of = view.screen; const got = !keys.length ? { things: [], best: {} } : of === 'ships' ? await ships(view, keys) : await gear(view, keys);
  return { of, keys, gone: keys.length - got.things.length, left: all.length - keys.length, ...got };
}
/** Beds, seats and what a ship costs for real money only the wiki knows: the rows stand without them until it has told. */
async function ships(view, keys) {
  const o = free(view); const full = await soon(view, `ships ${keys}`, () => view.call('shipCompare', keys, true, o)); const { ships: all, best, guided } = full ?? await view.call('shipCompare', keys, false, o);
  const ways = await Promise.all(all.map((s) => (s.buy ? null : view.call('howToGet', s.id))));
  return { things: all.map((s, i) => ({ ...s, traded: ways[i]?.how === 'trade' })), best, guided, waits: !full };
}
/** What stands in the lists of gear, else parts of ships. Of a mixture each is asked for alone, and what nobody knows is gone. */
async function gear(view, keys) {
  const ask = async (list) => { for (const call of ['gearCompare', 'partsCompare']) { const got = await view.call(call, list, free(view)); if (got.things.length === list.length) return got; } return null; };
  const all = await ask(keys); if (all) return all;
  const each = await Promise.all(keys.map((k) => ask([k]))); const there = keys.filter((_, i) => each[i]); const left = there.length > 1 && there.length < keys.length ? await ask(there) : null;
  return left ?? { things: each.flatMap((x) => x?.things ?? []), best: {}, guided: each.find((x) => x?.guided)?.guided ?? null };
}

// --- The rows ---
// key: the number in `best`. of: what stands there for one thing, a number, words or { value, words, age }; no() for what does not exist, null for what nobody knows. says: what the number means.
// alike: "All three …" where they all say the same. lack: "None of them …" where none has it. late: only the wiki knows it.
const no = (words) => ({ words, no: true });
const cost = (o, none) => (o ? { value: o.price, age: o.updatedAt } : none);
const whole = (n) => (n == null ? null : Math.round(n));
const spot = (o) => (o ? buyWay(o, 'row') : no('nowhere'));
const unit = (u) => (n) => ({ value: n, words: `${num(n)}${u}` });
const PADS = { XS: 'extra small', S: 'small', M: 'medium', L: 'large', XL: 'extra large' }; const pad = (s) => PADS[s.pad] ?? s.pad;
const crew = (s) => { const [least, all] = [s.crewMin, s.crew].filter((n) => n > 0).sort((x, y) => x - y); return least == null ? null : all > least ? `${num(least)} to ${num(all)}` : num(least); };
const jumps = (s, n) => whole(n) ?? (s.scm || !s.flying ? no('none') : null); // what flies and has no such number has no jump drive

const SHIP = [[
  { key: 'rentPrice', name: 'Rent for a day', less: true, of: (s) => cost(s.rent, no('not for rent')), says: 'What a dealer asks for one day, in aUEC.', alike: (s) => `cost ${num(s.rent.price)} a day`, lack: 'is for rent' },
  { key: 'cargo', name: 'Cargo', unit: 'SCU', of: (s) => (s.cargo === 0 ? no('none') : s.cargo), says: 'How much its hold takes. SCU is the measure for boxes.', alike: (s) => `carry ${num(s.cargo)} SCU`, lack: 'has a cargo hold' },
  { key: 'ore', name: 'Ore hold', unit: 'SCU', of: (s) => s.ore ?? (s.roles.includes('mining') ? null : no('none')), says: 'Where a mining ship puts what its laser breaks.', alike: (s) => `hold ${num(s.ore)} SCU of ore` },
  { key: 'guns', name: 'Guns over a minute', unit: 'damage a second', of: (s) => whole(s.guns) ?? no('none known'), says: 'What all guns the pilot fires do each second, with the time a hot or empty gun has to rest.', alike: () => 'hit equally hard', lack: 'has guns for the pilot' },
  { key: 'shield', name: 'Shield', of: (s) => s.shield, says: 'The damage its shields take before the hull is hit.', alike: () => 'have the same shield' },
  { key: 'health', name: 'Hull', of: (s) => s.health, says: 'The damage its hull takes.', alike: () => 'have the same hull' },
  { key: 'scm', name: 'Combat speed', unit: 'm/s', of: (s) => whole(s.scm), says: 'How fast it flies in a fight, with weapons and shields on.', alike: () => 'are equally fast in a fight' },
  { key: 'quantumRange', name: 'Jump range', unit: 'million km', of: (s) => jumps(s, s.quantumRange), says: 'How far a full tank of quantum fuel takes it.', alike: () => 'fly equally far', lack: 'can jump' },
  { key: 'claim', name: 'New one if lost', less: true, of: (s) => s.claim && { value: s.claim, words: minutes(Math.ceil(s.claim)) }, says: 'How long the insurance takes to bring you a new one.', alike: (s) => `are back ${minutes(Math.ceil(s.claim))} after you lose them` },
], [
  { key: 'price', name: 'Buy', less: true, of: (s) => cost(s.buy, no(s.traded ? 'from Wikelo' : s.flying ? 'not sold' : 'not in the game yet')), says: 'What a dealer asks for it, in aUEC.', alike: (s) => `cost ${num(s.buy.price)} to buy`, lack: 'is sold by a dealer' },
  { name: 'Where to buy', of: (s) => spot(s.buy) }, { name: 'Where to rent', of: (s) => spot(s.rent) },
  { name: 'Largest box', unit: 'SCU', best: false, of: (s) => s.box ?? (s.cargo ? null : no('none')), says: 'The largest box that goes into its hold.', alike: (s) => `take boxes of up to ${num(s.box)} SCU` },
  { name: 'Crew', of: crew, says: 'How many people it takes to use all of it.', alike: (s) => (crew(s) === '1' ? 'are for one player' : `take a crew of ${crew(s)}`) },
  { name: 'Landing pad', of: pad, says: 'The smallest pad it can land on.', alike: (s) => `need a ${pad(s)} landing pad` },
  { name: 'Size', of: (s) => { const all = [s.length, s.width, s.height].filter(Boolean); return all.length ? `${all.map(num).join(' × ')} m` : null; }, says: 'Length, width and height.' },
  { key: 'armor', name: 'Armor', of: (s) => s.armor, says: 'The damage its armor takes.', alike: () => 'have the same armor' },
  { key: 'turrets', name: 'Turrets over a minute', unit: 'damage a second', of: (s) => whole(s.turrets) ?? no('none known'), says: 'What the guns the crew fires do each second, with the time a hot or empty gun has to rest.', alike: () => 'have equally strong turrets', lack: 'has turrets' },
  { key: 'missiles', name: 'Missiles', of: (s) => s.missiles ?? no('none known'), says: 'How many it carries.', alike: (s) => `carry ${num(s.missiles)} missiles`, lack: 'has missiles' },
  { key: 'max', name: 'Top speed', unit: 'm/s', of: (s) => whole(s.max), says: 'How fast it flies without a jump, with weapons and shields off.', alike: () => 'have the same top speed' },
  { key: 'turn', name: 'Turns', of: (s) => s.turn && { value: s.turn, words: `${num(s.turn)}°` }, says: 'How far it turns in a second.', alike: () => 'turn equally fast' },
  { key: 'quantumSpeed', name: 'Jump speed', unit: 'km/s', of: (s) => jumps(s, s.quantumSpeed), says: 'How fast it travels between planets.', alike: () => 'jump equally fast' },
  { name: 'Bed on board', late: true, of: (s) => (s.bed ? 'yes' : no('none known')), says: 'With a bed you can leave the game on board and come back there.', alike: () => 'have a bed on board', lack: 'has a bed on board' },
  { key: 'seats', name: 'Extra seats', late: true, of: (s) => s.seats || no('none known'), says: 'Seats for passengers.', alike: (s) => `have ${num(s.seats)} extra seats`, lack: 'has extra seats' },
  { key: 'storage', name: 'Personal storage', unit: 'SCU', late: true, of: (s) => s.storage, says: 'Room for your own things, apart from the hold.', alike: (s) => `have ${num(s.storage)} SCU of personal storage` },
  { name: 'For real money', late: true, best: false, of: (s) => s.dollars && { value: s.dollars, words: `$${num(s.dollars)}` }, says: 'What it costs in the store of the game.', alike: (s) => `cost $${num(s.dollars)} for real money` },
]];

/** A number of the lists of gear, or the words that stand there for it. */
const told = (key, say = (n) => n) => (t) => (typeof t[key] === 'number' ? say(t[key]) : t.rows?.find((r) => r.key === key)?.value ?? null);
const holds = (n) => ({ value: n, words: liters(n) });
const degrees = (n) => `${num(n)} °C`; // no bar: degrees do not start at zero
/** How one comes by a thing that no shop has: what stands in the table, and the sentence for all of them. */
const GOT = { shop: ['in shops', 'are in shops, but nobody knows the price'], find: ['found as loot', 'turn up only as loot'], job: ['a job gives it', 'come from a job'], trade: ['from Wikelo', 'come from Wikelo'], chance: ['from Wikelo, by chance', 'come from Wikelo, by chance'], make: ['only crafted', 'can only be crafted'] };
const got = (t) => GOT[t.inShops ? 'shop' : t.loot || t.found?.length ? 'find' : t.get?.how] ?? (t.blueprintId ? GOT.make : null);
const place = (t) => (t.pick.here ? 'here' : short(t.pick)); const look = (name) => /["“](.+?)["”]/.exec(name)?.[1] ?? name;
const PRICE = { key: 'price', name: 'Price', less: true, of: (t) => cost(t.pick, t.inShops ? null : no('not sold')), says: 'What a shop asks for one, in aUEC.', alike: (t) => `cost ${num(t.pick.price)}`, lack: 'is sold in a shop' };
const WHERE = { name: 'Where', of: (t) => (t.pick ? `${place(t)}${t.soldAs && t.soldAs !== t.name ? `, as ${look(t.soldAs)}` : ''}` : got(t)?.[0] ?? no('nobody knows')), alike: (t) => (t.pick ? `are sold ${t.pick.here ? 'here' : `at ${place(t)}`}` : got(t)[1]) };
const DOES = { name: 'What it does', of: (t) => (t.does?.length ? t.does.join(' ') : no('no effect known')), alike: () => 'do the same' };
const [SELLS, FOUND, PLAN] = [
  { name: 'Sells for', best: false, of: (t) => cost(t.sell, no('no sell reports')), says: 'What a shop pays you for one, in aUEC.', lack: 'has sell reports' },
  { name: 'Where to find it', of: (t) => (t.found?.length ? t.found[0].where : t.loot ? 'as loot, nobody knows where' : no('nowhere known')), lack: 'turns up as loot' },
  { name: 'Blueprint', of: (t) => (t.blueprintId ? { words: link({ words: 'Open it', ear: `The blueprint of ${t.name}`, key: `blueprint ${t.id}`, go: ['blueprints', { id: t.blueprintId }] }) } : no('none known')), lack: 'has a known blueprint' },
];
/** What the kinds of gear are held against each other by, and what stands behind "4 more rows". */
const GEAR = {
  gun: [[PRICE, WHERE,
    { key: 'dps', name: 'Damage a second', of: told('dps'), says: 'As long as you hold the trigger and hit.', alike: () => 'do the same damage a second' },
    { key: 'shot', name: 'A shot', of: told('shot'), says: 'The damage of one shot from close up.', alike: (t) => `do ${num(t.shot)} damage a shot` },
    { key: 'rate', name: 'Shots a minute', of: told('rate'), alike: () => 'shoot equally fast' },
    { key: 'mag', name: 'Magazine', of: told('mag'), says: 'How many shots you have before you reload.', alike: (t) => `hold ${num(t.mag)} shots` },
    { key: 'full', name: 'Full damage to', of: told('full', unit(' m')), says: 'Up to here a shot does its full damage, farther out it does less.', alike: (t) => `do their full damage up to ${num(t.full)} m` },
    { key: 'far', name: 'Far away', of: told('far'), says: 'The damage of one shot far away.', alike: () => 'do the same damage far away' },
    { key: 'ammo', name: 'New magazine', less: true, of: (t) => cost(t.ammo?.pick, no(t.ammo ? 'not sold' : 'none needed')), says: 'What a shop asks for a full one, in aUEC.', alike: (t) => `take magazines for ${num(t.ammo.pick.price)}` },
  ], [
    { name: 'Charged', of: (t) => told('held')(t) ?? no('no'), says: 'The damage of a shot you hold back first.' },
    { key: 'room', name: 'Room it takes', less: true, of: told('room', holds), alike: () => 'take the same room' }, SELLS, FOUND, PLAN]],
  suit: [[PRICE, WHERE,
    { key: 'less', name: 'Takes off a hit', of: told('less', unit('%')), says: 'How much of the damage never reaches you.', alike: (t) => `take ${num(t.less)}% off every hit` },
    { key: 'cold', name: 'Cold down to', of: told('cold', degrees), alike: (t) => `keep you alive down to ${degrees(t.cold)}` },
    { key: 'hot', name: 'Heat up to', of: told('hot', degrees), alike: (t) => `keep you alive up to ${degrees(t.hot)}` },
    { key: 'store', name: 'Room', of: (t) => told('store', holds)(t) ?? no('none'), says: 'How much you can put into it.', alike: (t) => `hold ${liters(t.store)}` },
    { name: 'Class', of: told('weight'), says: 'Heavier armor takes more off a hit. A backpack needs armor of its own class or a heavier one.', alike: (t) => `are ${told('weight')(t)}` },
  ], [
    { key: 'rads', name: 'Radiation it holds off', of: told('rads', unit(' REM')), alike: () => 'hold off the same radiation' },
    { key: 'scrub', name: 'Radiation it clears', of: told('scrub', (n) => ({ value: n, words: `${num(Math.round(n))} REM a second` })), alike: () => 'clear radiation equally fast' },
    { key: 'g', name: 'G-force tolerance', of: (t) => (typeof t.g === 'number' ? `${signed(t.g)}%` : told('g')(t)), says: 'How well you stand hard turns in a ship. Below zero you black out sooner.' }, SELLS, FOUND, PLAN]],
  pen: [[DOES, PRICE, WHERE, { key: 'drug', name: 'Drug level', less: true, of: told('drug', (n) => ({ value: n, words: `+${num(n)}` })), says: 'What it adds to the drug in your blood. Too much of that makes you ill.', alike: (t) => `add ${num(t.drug)} to your drug level` }], [SELLS, FOUND, PLAN]],
  meal: [[PRICE, WHERE, { key: 'food', name: 'Against hunger', of: (t) => told('food')(t) ?? no('nothing'), alike: () => 'fill you equally well', lack: 'fills you' }, { key: 'water', name: 'Against thirst', of: (t) => told('water')(t) ?? no('nothing'), alike: () => 'quench thirst equally well', lack: 'quenches thirst' }, DOES],
    [{ key: 'drug', name: 'Drug level', less: true, of: (t) => told('drug')(t) ?? no('no change') }, SELLS, FOUND, PLAN]],
};
const WORN = ['helmet', 'torso', 'arms', 'legs', 'undersuit', 'backpack'];
/** What it can be held against at all: a rifle against a pistol, a helmet only against a helmet, a part only against its own kind. */
const sortOf = (t) => (t.metrics ? `part ${t.group ?? t.what}` : t.kind === 'medicine' ? 'pen' : ['food', 'drink'].includes(t.kind) ? 'meal' : WORN.includes(t.kind) ? `suit ${t.kind}` : 'gun');

const SAME = /^(?:Strength|Cooling|Power|Speed|Damage|Reach|Shot speed|Missile size|Pull|Rock resistance|Instability|Green zone|Waste|Extraction|Beam width)$/; // names that stand behind "have the same"
const SIZE = { name: 'Size and grade', of: (t) => [t.size != null && `size ${num(t.size)}`, t.grade && `grade ${t.grade}`].filter(Boolean).join(', ') || null, alike: (t) => `are ${SIZE.of(t)}` };
/** The numbers of a kind of part, called as on the pages of the parts. A number that says nothing by itself (fuel, 0.0084) is held against the one that takes the most. Another size goes into another ship, so that comes first. */
function partRows(things) {
  const at = (t, key) => t.metrics.find((x) => x.key === key); const mixed = things.some((t) => t.size !== things[0].size);
  const row = ({ key, label, better, unit: u }) => {
    const name = NUMBERS[key]?.name ?? label; const top = Math.max(...things.map((t) => at(t, key)?.value ?? 0)); const small = better === 'low' && !u?.trim() && top > 0 && top < 1;
    const say = (m) => (!small ? written(m) : m.value === top ? 'the most' : `${num(Math.round((1 - m.value / top) * 100))}% less`);
    return { key, name, less: better === 'low', says: NUMBERS[key]?.what, of: (t) => { const m = at(t, key); return m?.value == null ? null : { value: m.value, words: say(m) }; }, alike: SAME.test(name) ? () => `have the same ${name.toLowerCase()}` : null };
  };
  return [[mixed && SIZE, ...(things.find((t) => t.metrics.length)?.metrics ?? []).map(row), PRICE, WHERE].filter(Boolean), [!mixed && SIZE, { name: 'Maker', of: (t) => t.maker, alike: (t) => `come from ${t.maker}` }, SELLS, PLAN].filter(Boolean)];
}
const rowsFor = ({ of, things }, sort) => (of === 'ships' ? SHIP : sort === null ? [[{ name: 'What it is', of: (t) => t.what }, { ...PRICE, best: false }, WHERE], [SELLS, PLAN]] : sort.startsWith('part') ? partRows(things) : GEAR[sort.split(' ')[0]]);

/** One row for compare(), and in `is` where it belongs: into the table, or into one sentence because all say the same, none has it or nobody knows it. */
function rowFor({ key, of, late, alike, lack, ...row }, { things, best, waits }) {
  const cells = things.map((t) => { if (late && waits) return { wait: true }; const c = of(t); return c == null || c === false ? {} : typeof c === 'object' ? c : typeof c === 'number' ? { value: c } : { words: c }; });
  const said = cells.map((c) => (c.wait || c.no ? null : c.value ?? c.words ?? null)); const marks = key ? best[key] : null;
  const is = cells.every((c) => c.no) ? 'none' : cells.every((c) => !c.wait && c.value == null && c.words == null) ? 'unknown' : alike && things.length > 1 && said.every((x) => x != null && x === said[0]) ? 'alike' : 'row';
  return { ...row, is, lack, alike: is === 'alike' ? alike(things[0]) : null, cells: cells.map(({ no: _, ...c }, i) => (row.best === false || !key ? c : { ...c, best: marks ? marks.includes(i) : key === 'price' && things[i].price == null ? false : undefined })) }; // a price of long ago wins nothing
}

// --- What they win and lose, in words ---
/** Each belongs to a number of `best`. What a player asks for first comes first. */
const WINS = {
  ships: { cargo: 'carries more', guns: 'hits harder', rentPrice: 'is cheaper to rent', price: 'is cheaper to buy', shield: 'has the stronger shield', health: 'has the stronger hull', quantumRange: 'flies farther', scm: 'is faster in a fight', turn: 'turns quicker', armor: 'has the thicker armor', claim: 'is back sooner', ore: 'holds more ore', quantumSpeed: 'jumps faster', max: 'has the higher top speed', turrets: 'has the stronger turrets', missiles: 'carries more missiles', seats: 'seats more people', storage: 'stows more' },
  gear: { dps: 'hits harder', full: 'reaches farther', rate: 'shoots faster', price: 'costs less', mag: 'holds more shots', far: 'is better far away', less: 'protects better', cold: 'stands more cold', hot: 'stands more heat', store: 'holds more', food: 'fills you better', water: 'quenches thirst better', shot: 'does more damage a shot', rads: 'holds off more radiation', scrub: 'clears radiation faster', room: 'takes less room', ammo: 'has the cheaper magazines' },
};
/** Work only some ships can do: beside the own ship it is an addition, among others it is what sets one apart. */
const WORK = { salvage: ['adds salvage', 'salvages'], mining: ['adds mining ore', 'mines ore'], medical: ['adds a medical bed', 'has a medical bed'], refuel: ['adds refueling', 'refuels others'] };
/** Names short enough for a button: without the letters of the maker, the kind of gun, and what is inside a pen. */
const GUN = / (?:Sniper Rifle|Rifle|SMG|LMG|HMG|Pistol|Shotgun|Crossbow|(?:Grenade|Missile|Rocket) Launcher|Railgun)$/;
const plain = (name) => name.replace(/ \([^)]*\)$/, '');
function brief(t) {
  if (SLOT_OF[t.what]) return bare(t.name, SLOT_OF[t.what]);
  const letters = t.roles && (t.maker?.match(/\b[A-Z]/g) ?? []).join(''); return plain(letters && t.name.startsWith(`${letters} `) ? t.name.slice(letters.length + 1) : t.name).replace(GUN, '');
}
/** Two of them in one breath: "is cheaper to rent and buy", "has the stronger shield and hull". */
function both([one, two]) {
  if (!two) return one; const [a, b] = [one, two].map((x) => x.split(' ')); let n = 0; while (a[n] === b[n]) n++;
  return `${one} and ${['is', 'has', 'stands'].includes(a[0]) && n < Math.min(a.length, b.length) ? b.slice(n).join(' ') : two}`;
}
/** { large, line, own, win }: the two lines, the place of the own one, and of the one to take. No winner for what is not for the same work. */
function verdict(view, { of, things, best }, sort) {
  const ship = of === 'ships'; const own = things.findIndex((t) => (ship ? t.id === shipOf(view) : t.yours)); const places = [...things.keys()]; const { metrics } = things[0];
  const full = (i) => (i === own ? `Your ${things[i].name}` : ship ? `The ${things[i].name}` : plain(things[i].name)); const small = (i) => (i === own ? `your ${things[i].name}` : `the ${brief(things[i])}`);
  const words = ship ? WINS.ships : metrics ? { ...Object.fromEntries(metrics.map((m) => [m.key, over(m.label)])), price: 'costs less' } : WINS.gear;
  /** What one of them does best, first what it shares with nobody. */
  const wins = (i) => { const mine = Object.keys(words).filter((key) => best[key]?.includes(i)); return [...mine.filter((key) => best[key].length === 1), ...mine.filter((key) => best[key].length > 1)].map((key) => (things.length > 2 ? most(words[key]) : words[key])); };
  const count = (i) => Object.values(best).filter((all) => all.includes(i)).length; const price = (i) => things[i].price ?? things[i].rentPrice ?? Infinity;
  const [first] = [...places].sort((a, b) => count(b) - count(a) || price(a) - price(b)); const win = sort !== null && sort !== 'pen' && wins(first).length ? first : null;
  const alone = new Map(Object.keys(WORK).flatMap((job) => { const who = places.filter((i) => things[i].roles?.includes(job)); return who.length === 1 ? [[who[0], WORK[job]]] : []; }));
  const adds = places.filter((i) => alone.has(i) && own >= 0 && i !== own).map((i) => `${small(i)} ${alone.get(i)[0]}`); const only = places.filter((i) => alone.has(i) && (own < 0 || i === own)).map((i) => `Only ${small(i)} ${alone.get(i)[1]}`);
  const rest = places.filter((i) => i !== win && !alone.has(i) && wins(i).length).map((i) => `${ship ? start(small(i)) : full(i)} ${wins(i)[0]}`); const alike = (say) => things.every((t) => say(t) === say(things[0]));
  const draw = sort === null ? 'They do different things' : sort === 'pen' ? `They help against ${alike((t) => String(t.does)) ? 'the same' : 'different'} things` : alike((t) => t.name.replace(/\s*["“].+?["”]/, '')) ? 'Only their colors differ' : 'No number tells them apart';
  return { own, win, large: win === null ? draw : `${full(win)} ${both(wins(win))}`, line: [adds.length > 0 && start(adds.join(', ')), ...only, ...rest].filter(Boolean).map((x) => `${x}.`).join(' ') };
}

const LISTS = { ships: ['ships', { list: 'all' }], gun: ['gear', { tab: 'weapons' }], suit: ['gear', { tab: 'armor' }], pen: ['gear', { tab: 'meds' }], meal: ['gear', { tab: 'meds' }] };
export function draw(view, d) {
  const { of, things, gone, left } = d; const ship = of === 'ships'; const sorts = [...new Set(things.map(sortOf))]; const sort = ship ? 'ships' : sorts.length === 1 ? sorts[0] : null; const kind = sort?.split(' ')[0]; const part = kind === 'part' && SLOT_OF[things[0].what]; const scene = ship || part ? 'space' : 'workshop';
  if (!things.length) return { scene, left: [() => empty({ at: 'column', words: 'These are no longer in the data', main: main({ words: 'Back to the list', sign: 'left', go: ship ? LISTS.ships : ['gear', {}] }) })] };
  const list = part ? ['parts', { kind: things[0].what, ...(things[0].size != null && { size: String(things[0].size) }) }] : LISTS[kind] ?? ['gear', {}]; const to = (t) => [of, { id: t.id }];
  const one = things.length === 1; const { own, win, large, line } = verdict(view, d, sort); const [all, none] = things.length > 2 ? ['All three', 'None of them'] : ['Both', 'Neither of them'];
  const open = kept('all rows', false); const take = !one && win !== null && win !== own && view.form === 'narrow'; /* in one column the button under the table lies far below the window */ const [front, back] = rowsFor(d, sort).map((rows) => rows.map((r) => rowFor(r, d))); const is = (rows, what) => rows.filter((r) => r.is === what);
  // What all have alike is one sentence each, three at most: the others stay rows. What none has, or nobody knows, is one sentence for all of it.
  const alike = is([...front, ...back], 'alike'); const later = [...alike.slice(3), ...is(back, 'row')]; const lacks = one ? [] : is([...front, ...(open.value ? back : [])], 'none').flatMap((r) => r.lack ?? []); const has = lacks.filter((x) => x.startsWith('has ')).map((x) => x.slice(4)); const dark = open.value && ship ? is([...front, ...back], 'unknown') : [];
  const same = [...alike.slice(0, 3).map((r) => `${all} ${r.alike}.`), ...lacks.filter((x) => !x.startsWith('has ')).map((x) => `${none} ${x}.`), has.length > 0 && `${none} has ${and(has, { word: 'or' })}.`, dark.length > 0 && `Nobody has written down: ${and(dark.map((r) => r.name.toLowerCase()))}.`].filter(Boolean);
  return {
    scene,
    left: [
      () => answer({ at: 'column', words: one ? 'Pick one more to compare' : large, lines: one ? [] : [line] }),
      () => one && main({ words: 'Open the list', sign: 'list', go: list }),
      () => take && main({ words: `Take the ${brief(things[win])}`, sign: ship ? 'ship' : 'arrow', go: to(things[win]) }),
      () => gone > 0 && h('p.quiet', `${gone > 1 ? 'Two of them are' : 'One of them is'} no longer in the data.`),
      () => left > 0 && h('p.quiet', `Three fit side by side, so ${left > 1 ? `${num(left)} more are` : 'one more is'} left out.`),
      () => onlyHere(view, d.guided),
      () => !one && links([{ words: ship ? 'Change a ship' : kind === 'gun' ? 'Change a gun' : 'Pick others', sign: 'swap', go: list }, things.length < FIT && { words: 'One more', sign: 'plus', go: list }].filter(Boolean)),
    ],
    right: [
      () => answer({ at: 'scene', words: 'Side by side', not: 'narrow' }),
      () => compare({ key: 'side', about: things.map((t) => t.name).join(', '), same, rows: [...is(front, 'row'), ...(open.value ? later : [])].map(({ name, unit: u, says, less, best, cells }) => ({ name, unit: u, says, less, best, cells })),
        heads: things.map((t, i) => ({ id: t.id, name: t.name, sub: i === own ? 'Yours' : ship ? t.what : t.metrics || sort === null ? null : t.what?.split(', ').slice(1).join(', '), go: to(t), ...(ship ? { length: t.length, width: t.width } : { picture: thing(part ? pictureOf(SLOT_OF[t.what]) : drawn(t)) }),
          button: one ? null : { words: i === own ? 'Open it' : `Take the ${brief(t)}`, main: i === win && i !== own && !take, go: i === own && ship ? ['myship', {}] : to(t) } })) }),
      () => later.length > 0 && buttons([{ words: open.value ? 'Fewer rows' : `${num(later.length)} more ${later.length === 1 ? 'row' : 'rows'}`, sign: open.value ? 'arrowup' : 'arrowdown', key: 'more rows', go: () => { open.value = !open.value; view.redraw(); } }]),
    ],
  };
}

export const find = (text, view, { things, of }) => things.filter((t) => t.name.toLowerCase().includes(text.toLowerCase())).map((t) => ({ name: t.name, sign: of === 'ships' ? 'ship' : 'swap', line: t.what, address: [of, { id: t.id }] }));
