// What the pages about ships and their parts say in the same way: which ship counts, what is known of it, the kinds of parts and their numbers, how a change is told, the way to a shop, its other shops.
import { a, age, answer, buttons, card, countedFrom, dot, empty, gauge, h, howOld, late, links, main, minutes, note, now, num, onlyIn, place, plural, rows, shop, short, small, steps, tabs, tag, wayTo, where, who } from '../parts/index.mjs';
import { soon } from './shared-make.mjs';

/** The ship all advice counts with: the one picked in the line Me. The game writes the one that is flown there by itself. */
export const shipOf = ({ settings, me }) => settings.shipId || me.ship?.id || null;
/** What many players begin with, the smallest first. */
export const STARTERS = ['Mustang Alpha', 'Aurora Mk II', 'Golem', '100i', 'Avenger Titan', 'Cutlass Black'];
/** Makes a ship the one all pages count with, and says so. Its hold comes along, and Undo takes both back. */
export async function makeMine(view, { id, name, cargo }) {
  const { shipId, scu } = view.settings; await view.call('coachSet', { shipId: id });
  view.toast(`${name} is your ship now.${cargo > 0 ? ` Advice, job checks and trade routes count with ${num(cargo)} SCU.` : ''}`, { undo: async () => { await view.call('coachSet', { shipId: shipId || null }); if (scu != null) await view.call('setSettings', { scu }); } });
}
/** The left column while nobody has said which ship it is: the same question on every page that counts with one. */
export const askShip = (view, line) => [
  () => (view.me.ship ? empty({ at: 'column', words: `Nobody has listed the ${view.me.ship.name} yet`, line: 'You fly it now, but no list knows its parts. Pick another ship to plan with.' }) : answer({ at: 'column', over: who({ picture: 'ship', name: 'Your ship' }), words: 'Which ship do you fly?', lines: [line] })),
  () => main({ words: 'Pick your ship', sign: 'ship', go: (e) => view.ask('ship', e.currentTarget) }),
  () => links([{ words: 'Which one do I start with?', sign: 'ship', go: ['ships'] }]),
];

/** What a ship carries, who flies it and the pad it needs, in words. */
export const hold = (s) => (s.cargo > 0 ? `${num(s.cargo)} SCU` : s.cargo === 0 ? 'no hold' : 'hold not known');
export const crew = (s) => { const [low, high] = [s.crewMin, s.crew].map((n) => n ?? null); return low == null && high == null ? null : high == null ? `${low} or more` : low == null || low >= high ? num(high) : `${low} to ${high}`; };
export const PADS = { XS: ['extra small', 1], S: ['small', 2], M: ['medium', 3], L: ['large', 4], XL: ['extra large', 5] };
/** What no dealer has: a word for a row, the answer of its page and the line under it. trade: one of Wikelo's that gives it. */
export const without = (s, trade, patch) => (trade ? ['from Wikelo', 'Wikelo trades it', 'No dealer sells it. Hand in what he asks for.']
  : !s.flying ? ['not in the game yet', 'Not in the game yet', 'It has been announced, but there is no way to fly it yet.'] : s.isNew ? [`new in ${patch}`, 'No shop is known yet', 'It came with the newest patch.'] : ['not sold', 'No shop sells or rents it', 'No place in the game is known for it.']);
/** How old a price in a list is: the dot of the chosen pictures, with its words on hover. "2,468 1 day" would read as a price for one day. Words only for what is old. */
export const seen = (o) => (o?.updatedAt == null ? null : late(o.updatedAt) ? age(o, { how: 'row' }) : dot(o.updatedAt));
/** Who carries a vehicle that cannot fly to the work by itself, out of `rides` of the service. */
export const carries = (rides, own, what = 'vehicle') => (!rides ? null : rides.own ? `Your ${own} carries it.` : rides.room && own ? `Your ${own} has the room, if the ${what} can drive into it.` : `You need a ship that carries it, such as ${a(rides.by[0])}.`);
const CARRIED = /[^.]*\bcarries it\b[^.]*\.\s*/;
/** What the guides say of a ship. They cannot know whether the own one carries it, so that sentence is taken out and stands in `carried`, as the page Ships has it. */
export async function guideOf(view, id) {
  const g = (await view.call('coachShips')).rows.find((r) => r.id === id) ?? null; if (!g || !CARRIED.test(g.why)) return g;
  const { rides } = (await Promise.all(g.kinds.map((work) => view.call('shipFor', { work, ...reach(view) })))).flatMap((x) => [x, ...x.other]).find((x) => x.ship?.id === id) ?? {}; const own = rides?.own || rides?.room ? await view.call('ship', shipOf(view)) : null;
  return rides ? { ...g, why: g.why.replace(CARRIED, '').trim(), carried: carries(rides, own?.name, g.name) } : g;
}
/** Steps that a press unfolds can lie below the edge of the window: then the first one is brought into the middle of it, clear of the search that stays at the top. */
export const unfolded = (key) => requestAnimationFrame(() => { const el = document.querySelector(`[data-key="${key}"]`); const at = el?.getBoundingClientRect(); if (at && (at.top < 0 || at.top > innerHeight - 160)) (el.querySelector('li') ?? el).scrollIntoView({ block: 'center' }); });
/** The trades of Wikelo's that give a ship, by the ship. */
export const traded = (trades) => new Map(trades.flatMap((t) => t.gives.filter((g) => g.entryId).map((g) => [g.entryId, t.uuid])));
/** A sentence as part of a line: without its full stop. */
export const clause = (text) => String(text ?? '').replace(/\.$/, '');

/** What explains an answer, and its main button. In one column the button comes first: behind them it would lie under the edge of a low window. */
export const reasoned = (view, button, ...why) => (view.form === 'narrow' ? [button, ...why] : [...why, button]);
/** How far the money goes towards a price. */
export const saving = (view, cost, missing) => { const have = view.me.money ?? 0; return gauge({ name: `You have ${num(have)}`, have, of: cost, right: `${num(missing)} to go`, long: `You have ${num(have)} of ${num(cost)} aUEC, ${num(missing)} to go` }); };
/** The time until the insurance has a lost ship ready runs as a timer. Whoever paid for the quick one says so. */
export const claimOf = (ship) => `Insurance claim: ${ship.name}`;
export const whole = (n) => minutes(Math.ceil(n));
export async function claiming(view, ship, claim, min = claim.minutes) {
  await view.call('addTimer', claimOf(ship), min, true); const paid = min !== claim.fastMinutes && claim.fastMinutes;
  view.toast(`The timer runs for ${whole(min)}.`, { button: paid ? { words: `I paid, ${whole(paid)}`, go: () => claiming(view, ship, claim, paid) } : { words: 'Open timers', go: ['progress', { tab: 'timers' }] } }); view.again();
}

const KINDS = {
  WeaponGun: ['gun', 'guns', (n) => `do ${n} more damage`], Shield: ['shield', 'shields', (n) => `are ${n} stronger`, (n) => `a ${n} stronger shield`], Cooler: ['cooler', 'coolers', (n) => `cool ${n} better`],
  PowerPlant: ['power plant', 'power plants', (n) => `give ${n} more power`, (n) => `a power plant with ${n} more power`], QuantumDrive: ['quantum drive', 'quantum drives', (n) => `jump ${n} faster`], Radar: ['radar', 'radars', (n) => `see ${n} farther`],
  MissileLauncher: ['missile rack', 'missile racks', (n) => `hold ${n} more missiles`], BombLauncher: ['bomb rack', 'bomb racks', (n) => `hold ${n} more bombs`], TractorBeam: ['tractor beam', 'tractor beams', (n) => `pull ${n} harder`],
  WeaponMining: ['mining laser', 'mining lasers', (n) => `are ${n} stronger`], MiningModifier: ['mining module', 'mining modules', (n) => `are ${n} stronger`], SalvageHead: ['salvage head', 'salvage heads', (n) => `pull ${n} harder`], SalvageModifier: ['scraper', 'scrapers', (n) => `work ${n} faster`],
  LifeSupportGenerator: ['life support', 'life supports'], EMP: ['EMP', 'EMPs'], QuantumInterdictionGenerator: ['quantum enforcement', 'quantum enforcements'],
};
/** For each kind: its drawing, and the word for the best of all. */
const LOOKS = { WeaponGun: ['gun', 'strongest'], Turret: ['turret', 'strongest'], Shield: ['shield', 'strongest'], Cooler: ['cooler', 'strongest'], PowerPlant: ['power', 'strongest'], QuantumDrive: ['quantum', 'fastest'], Radar: ['radar'], MissileLauncher: ['rack', 'fullest'], Missile: ['missile', 'strongest'], BombLauncher: ['rack', 'fullest'], TractorBeam: ['tractor', 'strongest'], WeaponMining: ['miner', 'strongest'], MiningModifier: ['module'], SalvageHead: ['scraper', 'strongest'], SalvageModifier: ['scraper', 'fastest'] };
export const pictureOf = (type) => LOOKS[type]?.[0] ?? 'part';
/** "stronger", "faster" or "better" as one word before the kind. */
export const stronger = (type) => ({ QuantumDrive: 'faster', SalvageModifier: 'faster', Radar: 'better' })[type] ?? 'stronger';
export const topOf = (type) => LOOKS[type]?.[1] ?? 'best';
/** The kinds as the lists of parts call them, and the slots they go into. */
export const SLOT_OF = { 'Ship gun': 'WeaponGun', Shield: 'Shield', 'Power plant': 'PowerPlant', Cooler: 'Cooler', 'Quantum drive': 'QuantumDrive', Radar: 'Radar', Missile: 'Missile', 'Missile rack': 'MissileLauncher', Turret: 'Turret', 'Mining laser': 'WeaponMining', 'Mining module': 'MiningModifier', 'Salvage head': 'SalvageHead', 'Scraper module': 'SalvageModifier', 'Tractor beam': 'TractorBeam', 'Bomb rack': 'BombLauncher', 'Life support': 'LifeSupportGenerator', EMP: 'EMP', 'Quantum enforcement': 'QuantumInterdictionGenerator' };

/** "gun" or "guns" for the kind of a slot. */
export const kindOf = (type, count = 1, label = 'part') => KINDS[type]?.[count === 1 ? 0 : 1] ?? label.toLowerCase();
export const much = (gain) => `${num(Math.round(gain * 100))}%`;
const an = (name) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
const alone = (does) => does.replace(/^(\w+)/, (w) => ({ are: 'is', do: 'does', reach: 'reaches' })[w] ?? `${w}s`);
/** "a 39% stronger shield", "2 coolers that cool 26% better". What the part does comes from its first number, and where that one stays the same from the other that gets better: "a radar that helps you aim from farther". */
export function better({ type, count = 1, gain, label, metric }) {
  const [, , does = (n) => `are ${n} better`, single] = KINDS[type] ?? []; const n = much(gain ?? 0); const name = kindOf(type, count, label); const other = NUMBERS[metric?.key]?.does; if (other) return count > 1 ? `${count} ${name} that ${other}` : `${an(name)} that ${alone(other)}`;
  return count > 1 ? `${count} ${name} that ${does(n)}` : single ? single(n) : `${an(name)} that ${alone(does(n))}`;
}
/** The name without the words that only say again what kind it is: "CF-337 Panther" for the CF-337 Panther Repeater. */
export const bare = (name, type) => String(name).replace({ WeaponGun: /\s+(repeater|cannon|gatling|scattergun)( gun)?$/i, MissileLauncher: /\s+(missile )?(rack|launcher)$/i, Missile: /\s+missile$/i, TractorBeam: /\s+tractor beam$/i, WeaponMining: /\s+mining laser$/i, MiningModifier: /\s+module$/i, SalvageModifier: /\s+(scraper )?module$/i, SalvageHead: /\s+salvage head$/i }[type] ?? /$^/, '') || String(name);
/** "2 RapidCool coolers", "Hemera quantum drive". */
export const pieces = ({ name, type, count = 1, label }) => `${count > 1 ? `${count} ` : ''}${bare(name, type)} ${kindOf(type, count, label)}`;

/** The numbers of a part as a player says them: name for a column, unit and digits as they are written, over: the name where no kind of part stands beside it, plus and minus for "Stronger than your STOP, but it waits longer", what for the sign i. does: "2 guns that hit harder", for all that are not the first number of a kind. */
export const NUMBERS = {
  hp: { name: 'Strength', plus: 'Stronger', minus: 'it is weaker', what: 'Damage the shield soaks up before the hull is hit. The game calls it shield HP.' }, regen: { name: 'Comes back', over: 'Strength comes back', unit: 'a second', does: 'come back sooner', plus: 'Back sooner', minus: 'it comes back slower', what: 'How much of the shield comes back each second.' }, delay: { name: 'Waits', over: 'Waits after a hit', unit: 's', does: 'wait less', plus: 'Waits less', minus: 'it waits longer', what: 'Seconds after a hit before the shield starts to come back.' },
  cooling: { name: 'Cooling', plus: 'Cools better', minus: 'it cools less' }, power: { name: 'Power', plus: 'More power', minus: 'it has less power' },
  speed: { name: 'Speed', plus: 'Faster', minus: 'it is slower' }, spool: { name: 'Starts in', unit: 's', does: 'start sooner', plus: 'Starts sooner', minus: 'it starts later', what: 'The drive charges before each trip. The game calls it spooling.' }, cooldown: { name: 'Ready again in', unit: 's', does: 'are ready again sooner', plus: 'Ready again sooner', minus: 'it needs a longer rest', what: 'The rest between two trips.' }, fuel: { name: 'Fuel', does: 'burn less fuel', plus: 'Burns less fuel', minus: 'it burns more fuel', what: 'What it burns on the way.' },
  dps: { name: 'Damage', unit: 'a second', plus: 'More damage', minus: 'it does less damage' }, sustained: { name: 'Over a minute', unit: 'a second', does: 'do more damage over a minute', plus: 'More damage over a minute', minus: 'it does less over a whole minute', what: 'Damage a second, counted with the time a hot or empty gun has to rest.' }, alpha: { name: 'A shot', does: 'hit harder', plus: 'Harder shots', minus: 'each shot does less' }, range: { name: 'Reach', unit: 'm', does: 'reach farther', plus: 'Reaches farther', minus: 'it reaches less far' }, velocity: { name: 'Shot speed', unit: 'm/s', does: 'fire faster shots', plus: 'Faster shots', minus: 'its shots are slower', what: 'Fast shots are easier to hit with.' },
  ir: { name: 'Finds heat', plus: 'Finds more heat', minus: 'it finds less heat', what: 'How well it sees hot ships. The game calls it IR.' }, em: { name: 'Finds signals', does: 'find more signals', plus: 'Finds more signals', minus: 'it finds fewer signals', what: 'How well it sees running electronics. The game calls it EM.' }, assist: { name: 'Helps aim from', unit: 'm', does: 'help you aim from farther', plus: 'Helps you aim from farther', minus: 'it helps to aim later' },
  count: { name: 'Missiles', plus: 'More missiles', minus: 'it holds fewer' }, msize: { name: 'Missile size', does: 'hold larger missiles', plus: 'Larger missiles', minus: 'its missiles are smaller' }, damage: { name: 'Damage', plus: 'More damage', minus: 'it does less damage' }, lock: { name: 'Locks in', unit: 's', does: 'lock sooner', plus: 'Locks sooner', minus: 'it locks slower' },
  force: { name: 'Pull', unit: 'kN', plus: 'Pulls harder', minus: 'it pulls less' }, full: { name: 'Full strength to', unit: 'm', does: 'pull at full strength farther out', plus: 'Full strength farther out', minus: 'its full strength ends sooner' }, angle: { name: 'Widest angle', unit: '°', does: 'pull at a wider angle', plus: 'Wider angle', minus: 'its angle is narrower' },
  resistance: { name: 'Rock resistance', unit: '%', does: 'heat rocks easier', plus: 'Rocks heat up easier', minus: 'rocks resist more', what: 'How hard the rock is to heat. Less is better.' }, instability: { name: 'Instability', unit: '%', does: 'keep rocks calmer', plus: 'Calmer rocks', minus: 'rocks get jumpier', what: 'How wildly the heat of the rock jumps. Less is better.' }, window: { name: 'Green zone', unit: '%', does: 'give you a wider green zone', plus: 'Wider green zone', minus: 'the green zone is smaller', what: 'How wide the zone is in which the rock breaks well.' }, rate: { name: 'Zone fills', unit: '%', does: 'fill the green zone faster', plus: 'The zone fills faster', minus: 'the green zone fills slower' }, inert: { name: 'Waste', unit: '%', does: 'bring along less waste', plus: 'Less waste', minus: 'more waste comes along' }, slots: { name: 'Module slots', does: 'take more modules', plus: 'More module slots', minus: 'it takes fewer modules' }, pull: { name: 'Extraction', does: 'extract more', plus: 'Extracts more', minus: 'it extracts less' }, extraction: { name: 'Extraction', unit: '%', does: 'extract more', plus: 'Extracts more', minus: 'it extracts less' },
  radius: { name: 'Beam width', unit: '×', does: 'clean a wider path', plus: 'Wider beam', minus: 'its beam is narrower' }, efficiency: { name: 'Kept', unit: '%', does: 'keep more', plus: 'Keeps more', minus: 'more is lost', what: 'How much of the scraped hull ends up in your hold.' },
};
/** A number as it is written: "2,470", "8.3 s", "−30%". */
export const written = (m) => (m?.value == null ? null : `${num(m.value)}${joined(m)}`);
const joined = (m) => { const u = NUMBERS[m.key]?.unit ?? m.unit?.trim() ?? ''; return /^(s|m|kN|m\/s|km\/s)$/.test(u) ? ` ${u}` : /^[%°×]$/.test(u) ? u : ''; };

/** "here at Dumper's Depot", "at Platinum Bay, Port Tressler, 5 min away"; "at Dumper's Depot in Area 18" while nobody knows where the player is, or knew it long ago. */
export function counter(o, view) {
  const name = shop(o); const here = o.here && !longAgo(view); if (!name) return here || !o.here ? where(o) : `in ${short(o)}`;
  return here ? `here at ${name}` : o.here || o.minutes == null ? `at ${name} in ${short(o)}` : `at ${name}, ${where(o)}`;
}
const longAgo = (view) => !!view?.me.place?.at && !view.me.live && now() - view.me.place.at > 30 * 60000;
/** From where the flights are counted, when that is no longer sure: "Counted from Area 18, where you were 10 h ago." */
export const counted = (view) => (longAgo(view) ? note({ words: countedFrom(view.me), buttons: [{ words: 'Somewhere else?', key: 'elsewhere', go: (e) => view.ask('place', e.currentTarget) }] }) : null);
/** While Guide me is on only the own star system answers. Where that changed the answer, one line says so. */
export const onlyHere = (view, system) => (system ? note({ sign: 'helmet', key: 'only here', words: onlyIn(system), buttons: [{ words: 'Look everywhere', go: () => view.set({ everywhere: true }) }] }) : null);
/** What the calls get for it: while the player looks everywhere, the guide does not narrow the answer. */
export const reach = (view) => (view.params.everywhere ? { guided: false } : {});
/** What sits in the slots of a ship, and what is better for them. A ship nobody has opened yet is looked up at the wiki first: `waits` until that is there, and the page stands without it. */
export async function planOf(view, id) {
  const plan = await view.call('shipPlan', id, { ...reach(view), saved: true }); if (!plan?.unasked) return plan;
  return await soon(view, `plan ${id}`, () => view.call('shipPlan', id, reach(view))) ?? { ...plan, waits: true };
}

/** How one gets a ship: rent it, buy it or save up for it, with the offer and what is missing. side: 'rent' or 'buy' where only that one counts. Null when no dealer has it. */
export function getting({ deal, rentPick, buyPick, rentShort, short: missing }, side = null) {
  const good = (o) => o && !o.old && o.stock !== 0; const how = side ? ((side === 'rent' ? rentShort : missing) ? 'save' : side) : deal?.how; const rent = side ? side === 'rent' : how === 'rent' || (how === 'save' && good(rentPick));
  const o = rent ? rentPick : buyPick; return how && o ? { kind: how, rent, offer: o, short: how === 'save' ? (rent ? rentShort : missing) ?? 0 : null } : null;
}

/** "22 shops rent it out, 6 old reports": how many can be counted on, and beside it what was last seen more than 60 days ago. */
export const shopsThat = (offers, [one, more], what) => { const old = offers.filter((o) => o.old).length; const n = offers.length - old; return !n ? plural(old, 'old report') : `${plural(n, 'shop')} ${n === 1 ? one : more} ${what}${old ? `, ${plural(old, 'old report')}` : ''}`; };

/** The way to buy or rent it, as a button. In the place itself that page leads to the counter, too, and says what to press there. */
export const toShop = (o, id, { count = 1, rent = false } = {}) => ({ words: wayTo(o, 'Show the shop'), sign: o.here ? 'shop' : 'route', go: ['way', { place: o.place, system: o.system, placeId: o.placeId, buy: rent ? { id, rent: true } : { id, count } }] });
export const earn = (missing, words = 'How to earn that') => ({ words, sign: 'coin', go: ['jobs', { tab: 'ways', need: missing }] });

/** Where the thing is on the shelf, in three orders of the same answer. */
export async function otherShops(view, at, { id, name, rent = false, count = 1 }) {
  const all = await view.call('offers', id, { side: rent ? 'rent' : 'buy', amount: count }); const list = Array.isArray(all) ? all : all?.rows ?? []; const fresh = list.filter((o) => !o.old); const old = list.filter((o) => o.old);
  const orders = { best: (a) => a, cheap: (a) => [...a].sort((x, y) => x.price - y.price), near: (a) => [...a].sort((x, y) => (y.here ? 1 : 0) - (x.here ? 1 : 0) || (x.jumps ?? 9) - (y.jumps ?? 9) || (x.minutes ?? 999) - (y.minutes ?? 999)) };
  const row = (o, i) => ({ id: `${o.terminalId ?? i} ${o.shop}`, name: shop(o) || short(o), line: place(o, { home: view.me.place?.system, how: 'row' }), marks: o.stock === 0 ? [tag('sold out', { tone: 'care' })] : [], number: num(o.price), age: seen(o), here: o.here, go: toShop(o, id, { count, rent }).go });
  const box = h('div'); const draw = (order) => box.replaceChildren(
    tabs({ about: 'Order', key: 'other shops', open: order, rows: [{ id: 'best', words: 'Best for you' }, { id: 'cheap', words: 'Cheapest' }, { id: 'near', words: 'Nearest' }], onpick: (to) => { draw(to); box.querySelector('[aria-selected="true"]')?.focus(); } }),
    rows({ about: `Shops with ${name}`, key: `shops ${order}`, first: 8, rows: orders[order](fresh).map(row), empty: 'No shop has reported it in the last 60 days.' }),
    ...(old.length ? [h('p.quiet', `Reported more than 60 days ago: ${old.map((o) => `${num(o.price)} at ${short(o)}, ${howOld(o.updatedAt, 'row')}`).join('; ')}`)] : []));
  draw('best'); small({ at, title: fresh.length ? shopsThat(fresh, rent ? ['rents out', 'rent out'] : ['sells', 'sell'], `the ${name}`) : 'Only old reports', content: box, wide: true });
}

/** From the shop to the insurance, as one card. part: { id, name, type, label, count, offer }; after: what happens when it is fitted. */
export function fitting(view, ship, part, after) {
  const o = part.offer; const many = part.count > 1;
  return card({ title: `How to fit ${many ? 'them' : 'it'}`, size: 'fill', key: 'how to', parts: [
    steps({ key: 'fit', about: `How to fit the ${bare(part.name, part.type)}`, warning: 'In 5.0, naming a ship can delete parts you added, so take them off first.', rows: [
      { title: `Buy ${many ? `${part.count} of them` : 'it'} ${counter(o, view)}`, state: 'now', button: toShop(o, part.id, { count: part.count }) },
      { title: `Store your ship ${o.here ? 'here' : 'there'}`, line: 'You can only change parts where it is stored.' }, { title: 'Press [F1] and open the Vehicles app' }, { title: `Pick your ${ship.name}, then the ${kindOf(part.type, 1, part.label)}` }, { title: 'Choose the new part and save' },
      { title: 'Call the ship at a Fleet Manager terminal and choose Insure Loadout there', line: 'Without it, a claim gives you the factory parts.' },
    ] }),
    buttons([{ words: 'Done, it is fitted', sign: 'check', key: 'done', go: after }]),
  ] });
}
/** Writes down what is in these slots now. had: the id that stood there before, null for what the ship came with. */
export async function fit(view, ship, part, had = null) {
  await view.call('setFitted', ship.id, part.slots, part.id);
  view.toast(`Noted: your ${ship.name} has ${part.count > 1 ? pieces(part) : a(bare(part.name, part.type))}.`, { undo: () => view.call('setFitted', ship.id, part.slots, had) });
}

// --- Does it pay for itself? ---
/** Hours of play, never more exact than they are: "~6 h". */
export const hours = (h) => (h == null ? null : h < 1 ? 'under 1 h' : `~${num(Math.round(h))} h`);
const DOES = { loop: 'Trade loops', mining: 'Mining loops', salvage: 'Salvage loops' };
export const kindName = (kind) => DOES[kind];
/** What is smarter, in a word or two, the best news first. */
export const ADVICE = { buy: ['Buy it', 'good'], rent: ['Rent it', 'good'], lease: ['Save for the rent', null], save: ['Save for it', null], fill: ['First money for goods', null], slow: ['Wait', null], no: ['Keep yours', null] };
/** What everything on the page is held against. */
export const nowWords = ({ now: n, ship }) => `You make ~${num(Math.round(n.perHour / 1000) * 1000)} aUEC an hour now: ${n.by === 'own' ? `your own rate${n.work ? ` in ${n.work.replace(/^./, (x) => x.toLowerCase())}` : ''}, over ${minutes(n.minutes)} of play` : n.by === 'reckoned' ? `worked out for ${DOES[n.work].toLowerCase()} with your ${ship.name}` : `worked out for "${n.work}"`}.`;
