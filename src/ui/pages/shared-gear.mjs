// What the six pages about gear have in common: where a thing is bought and the button that leads there, how that shop was picked, the other shops, the one line of Guide me, and which drawing shows a thing.
import { age, ages, card, few, h, info, inline, late, link, main, note, num, onlyIn, price, rows, shop, short, small, start, steps, tag, thingOf, wayTo, where } from '../parts/index.mjs';
import { sketches } from './shared-help.mjs';

/** The counter by the name one reads over its door: "CenterMass" for "CenterMass - IO North Tower - Area 18". */
export const counter = (o) => shop(o).split(', ')[0];
/** The same within a sentence. Some shops are called by what they sell: "6 at the shop "Armor"", else nobody takes it for a name. */
const PLAIN = /^(Admin|Armor|Guns|Noodles|Pizza|Rust|Sundries|Tools & Supplies|Weapons and Armor)$|^(Bar|Cargo Services|Clothing Shop|FPS Shop|Medical Shop|Pharmacy)$/;
export const door = (o) => { const name = counter(o); const [, is, does] = PLAIN.exec(name) ?? []; return is ? `the shop "${name}"` : does ? `the ${name}` : name; };
/** Where a thing is bought, as the end of a sentence: "at CenterMass, here in Area 18", "at Pyro Gateway (Stanton), 2 min away". The counter is named where one stands, and with `whole` for a list that one counter has all of. */
export const at = (o, whole = o.here) => `at ${[whole && door(o), where(o)].filter(Boolean).join(', ')}`;
/** Where the main button leads: to the list of just these things, each with its counter, its price and "I bought it", also when one stands in the place already: a shop with 300 things would hide them. buy: an id, or a list of { id, count, shop }. counters: at how many of them. */
export const leads = (o, buy = null, counters = 1) => ({ ...(o.here ? { sign: 'shop', words: counters > 1 ? `Show ${counters === 2 ? 'both' : `all ${few(counters)}`} shops` : 'Show the shop' } : { sign: 'route', words: wayTo(o) }), go: ['way', { place: o.place, system: o.system, placeId: o.placeId, buy }] });
export const toShop = (o, buy, counters) => main(leads(o, buy, counters));
/** The button where nothing of a page is left to buy. */
export const moreGear = () => main({ sign: 'box', words: 'What else to take along', go: ['gear', {}] });

/** Where one's own things lie, in a sentence: the notebook writes "my Cutlass Black". */
export const inYour = (place) => `in ${place.replace(/^my /, 'your ')}`;

/** The rule of pick() in the service, in words. */
const RULE = 'The price, plus 3,000 aUEC if you have to leave, 1,000 for each minute of flight, 5,000 for each jump to another star system and 100 for each day the report is old. The lowest total wins.';
export const picked = () => info({ about: 'how this shop was picked', title: 'How this shop was picked', lines: [RULE, 'Prices are reports of other players.'] });
/** The quiet line under an answer: how old the price is, the sign that says how the shop was picked, and what leads to the other shops. */
export const known = (updatedAt, more = null) => inline([age(updatedAt, { look: 'full' }), picked(), more]);

/** Prices in a list. One age stands for all of them in its head, and what is older than two weeks says so in its own row. */
export const since = (offers) => ages(offers.filter((o) => o && !late(o.updatedAt)));
export const near = (o) => (o.here ? 'here' : short(o));
export const cost = (o, unit = near(o)) => price(o, { unit, look: late(o.updatedAt) ? 'row' : 'bare' });
/** The end of a row in a list: the price, or that a shop has it and nobody has ever reported for how much. */
export const paid = (r) => (r.pick ? cost(r.pick) : r.inShops ? h('span.quiet', 'price not known') : null);

/** The name in a list, with the word "new" behind what came with the patch that is played. */
export const named = (r) => (r.isNew ? [r.name, ' ', tag('new', { tone: 'new' })] : r.name);

/** "Only Stanton, because Guide me is on": stands under an answer that would be another one without it. */
export const onlyHere = (view, system) => (system ? note({ sign: 'helmet', key: 'only here', words: onlyIn(system), buttons: [{ words: 'Look everywhere', go: () => view.set({ everywhere: true }) }] }) : null);
/** A word of the address, if the page knows it: one that nobody knows counts as not given. */
export const oneOf = (word, known, other = null) => (word != null && Object.hasOwn(known, word) ? word : other);
/** What stands behind a page: its painting where the cards begin below it. Where they lie on it, only the sky is calm enough: with large letters, and beside a long list. */
export const behind = (view, scene, long = false) => (view.form === 'narrow' || (view.size === 1 && !long) ? scene : 'space');
/** "Prices up to 5 days old", under prices that stand without an age of their own. */
export const dated = (offers) => { const words = ages(offers.filter(Boolean)); return words ? h('p.quiet', start(words)) : null; };
/** What every call of the service is given: with "Look everywhere" pressed the guide does not count on this page. */
export const free = (view) => (view.params.everywhere ? { guided: false } : {});

/** Where a text of the helper comes from, each one press away in the player's own browser. */
export const sources = (list) => (list?.length ? ['From ', list.map((s, i) => [i > 0 && (i === list.length - 1 ? ' and ' : ', '), link({ sign: null, out: true, words: s.title, go: s.url })])] : null);

/** Which drawing shows a piece of gear, by its kind and by the words in its name. */
const LOOKS = [['tractor', /Tractor|Multi-Tool/], ['miner', /Mining (Attachment|Laser)|OreBit/], ['scraper', /SRT(?!.*Canister)|Scraper/], ['pen', /Pen\b|LifeGuard Medical|ParaMed Medical|Injector/], ['magazine', /Magazine|Canister|Refill|Battery/], ['helmet', /Helmet/], ['pack', /Backpack/], ['suit', /suit\b/i], ['torso', /\bCore\b/], ['arm', /\bArms\b/], ['legs', /\bLegs\b/], ['pistol', /Pistol/], ['rifle', /Rifle|SMG|[LH]MG|Shotgun|Crossbow|Launcher|Railgun/], ['module', /Module|Sabir|Surge/], ['sight', /Flashlight|Scope|Rangefinder/], ['food', /CRUZ|Water|Meal|Bar\b/], ['part', /Fuse/]];
export const drawn = (x) => { const by = thingOf({ kind: x.kind, what: x.what ?? '', name: x.name }); return by !== 'tag' ? by : LOOKS.find(([, words]) => words.test(x.name))?.[0] ?? 'crate'; };

/** Rows in a small window at the pressed button; a press on one that does something shuts it. */
export function choose(el, { title, over = null, wide = false, rows: list }) {
  const box = small({ at: el, title, wide, content: h('div', typeof over === 'string' ? h('p.quiet', over) : over, rows({ about: title, key: 'choose', rows: list.map((r) => ({ ...r, go: Array.isArray(r.go) ? r.go : () => { box.close(); r.go(); } })) })) });
  return box;
}

/** What explains the places where loot turns up: the goal that leads there, a word, or a list of them. The button asks what a player would ask. */
const goal = (id) => ['progress', { tab: 'goal', id }];
const EXPLAINED = [[/^hathor sites/i, 'Where are Hathor sites?', goal('align-mine')], [/^onyx facilities/i, 'Where are Onyx Facilities?', goal('onyx')], [/^storm breaker sites/i, 'Where are Storm Breaker sites?', goal('worm')], [/^executive hangar/i, 'Where is the Executive Hangar?', goal('exec-hangar')], [/^contested zones/i, 'What are contested zones?', ['help', { tab: 'list', part: 'word', id: 'contested-zone' }]], [/^siege of orison/i, 'What is the Siege of Orison?', goal('siege-orison')], [/^qv logistics station/i, 'Where is the QV Logistics Station?', goal('tech-smugglers')], [/^qv breaker stations/i, 'Where are QV Breaker Stations?', goal('rock-breaker')], [/^qv extraction station/i, 'Where is the QV Extraction Station?', goal('strike-group')], [/^distribution centers/i, 'Where are distribution centers?', ['places', { tab: 'list', q: 'Distribution Center' }]], [/^bunkers/i, 'What is a bunker?', ['help', { tab: 'list', part: 'word', id: 'bunker' }]]];
export const whereIs = (place) => { const x = EXPLAINED.find(([is]) => is.test(place ?? '')); return x ? { words: x[1], go: x[2] } : null; };

/** What one does where a thing turns up, and what its chance counts for. */
export const FIND = { 'Loot crates': ['Find it in loot crates', 'per crate', 'crate'], 'Weapon racks': ['Find it on weapon racks', 'per rack', 'rifle'], 'Lying around': ['Find it lying around', 'per spot', 'crate'], 'Carried by enemies': ['Take it from enemies', 'per spot', 'helmet'], 'Carried by guards': ['Guards carry it', 'per spot', 'helmet'], Harvested: ['Find it growing outdoors', 'per spot', 'plant'] };
export const chance = (f) => (f.chance == null ? null : `up to ${f.chance < 1 ? String(Math.round(f.chance * 10) / 10) : num(Math.round(f.chance))}%`);
export const per = (f) => FIND[f.how]?.[1] ?? 'per spot';
const PEOPLE = /^Carried by/;
/** The places as they stand within a sentence: "contested zones, Onyx Facilities and more". */
const COMMON = /^(Asteroid bases|Bunkers|Caves|Contested zones|Derelicts|Distribution centers|Fighters|Orbital laser|Outlaws|Outposts|Security guards|Shipping containers|Stations)/;
export const listed = (where) => (/ and more$/.test(where) ? where : where.replace(/, ([^,]+)$/, ' and $1')); const within = (where) => listed(COMMON.test(where) ? where[0].toLowerCase() + where.slice(1) : where);
const upper = (words) => words[0].toUpperCase() + words.slice(1);
/** "Up to 50% per rack at Hathor sites, up to 33% at Storm Breaker sites. First Legion and outlaws carry it too." said: the finds that are in it, the list at the right leaves them out. */
export function turnsUp(first, found) {
  const again = found.find((f) => f !== first && f.how === first.how && f.where !== first.where && !PEOPLE.test(f.how)); const carried = found.find((f) => f.where !== first.where && f.how === 'Carried by enemies');
  const here = (f, whole) => [chance(f) && `${chance(f)}${whole ? ` ${per(f)}` : ''}`, `at ${within(f.where)}`].filter(Boolean).join(' ');
  const words = PEOPLE.test(first.how) ? `${upper(within(first.where))} carry it.` : `${upper([here(first, true), again && here(again)].filter(Boolean).join(', '))}.`;
  return { words: [words, carried && `${upper(within(carried.where))} carry it too.`].filter(Boolean).join(' '), said: [first, again, carried].filter(Boolean) };
}

/** An answer of the help with its steps, in the place of the cards of a page. Drawn like the page of the help itself, where at least every second step has a drawing. */
export function howTo(view, { help, id, title, about }) {
  const draw = view.form === 'narrow' ? [] : sketches(help.steps); const drawn = draw.length > 0 && draw.filter(Boolean).length * 2 >= draw.length;
  return card({ key: 'how to', title, line: help.note, parts: [steps({ look: drawn ? 'drawn' : 'list', rows: help.steps.map((words, i) => ({ title: words, draw: drawn ? draw[i] : null })), names: help.keys, about })],
  link: [{ sign: 'help', words: 'Read it in Help', go: ['help', { tab: 'answer', id }] }, { sign: 'close', words: 'Close', key: 'close steps', go: () => view.set({ steps: null }) }] });
}
