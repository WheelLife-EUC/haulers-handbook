'use strict';
// The one search of the window. What somebody types leads to one answer, and to at most eight names beside it.
// Nothing is chosen or counted here: each value is asked from the part that shows it on its page, at the time of the call, so both say the same.
const { doorTo, doorAsked, doorsLike, sound, told: toldIn } = require('../data/doors');
const { searchNames, nearest, findKeys, findCrimes, question } = require('../data/search');
const { helpRows, findHelp } = require('../data/coach');
const { oreKey } = require('../data/deposits');
const { titleFor } = require('../data/missions');
const { ONLY_MAP } = require('../data/places');
const { newest } = require('../data/stops');
const { whatIs } = require('../data/labels');
const { norm, glue, closeTo } = require('../data/text');
const { counterOf } = require('../data/travel');
const { options } = require('./shape');

const TROUBLE = /\b(?:cant|cannot|wont|doesnt|dont|not|no|isnt|stuck|gone|lost|missing)\b/; // whoever types this has a problem and wants no lesson
const EXTRA = /battery|magazine|livery|t shirt|paint| cap$/; // these carry the name of the thing they are for
const HEARD = 4; // letters that have to be left of a word, or too many words sound like it
const ROWS = 8;
const ON_PAGE = 3; // rows of a group on the page with all results
const MOST = 80; // and of its table of things
const KIND = { cargo: (e) => e.kind === 'commodity', ships: (e) => e.kind === 'ship', gear: (e) => e.kind !== 'commodity' && e.kind !== 'ship' }; // the tabs of this table
const SOME = 3; // answers to a question that has more words than any of them
const PATIENCE = 1500; // ms to wait for the game's status page

// What a player wants from the thing whose name stands beside such a word.
const WANTS = {
  sell: 'sell selling sells', price: 'price prices worth value', buy: 'buy buying purchase cost costs', rent: 'rent renting rental', craft: 'craft crafting blueprint blueprints recipe make build', mine: 'mine mining ore', refine: 'refine refining refinery',
  trade: 'trade trading route routes run runs', wikelo: 'wikelo', job: 'job jobs mission missions contract contracts', rank: 'rank ranks rep reputation standing',
  key: 'key keys keybind keybinds hotkey button', law: 'law laws crime fine penalty legal illegal',
};
const PAGES = new Set(['wikelo', 'job', 'rank', 'key', 'law']); // these open a page with only what has the other words
const WANT = new Map(Object.entries(WANTS).flatMap(([want, words]) => words.split(' ').map((w) => [w, want])));
// Parts of a ship: how players name them, what the game's files call them, the label the helper uses, and the words of a card: "takes 9,600 damage before your hull is hit".
const PARTS = [
  { words: /\bshields?(?: generators?)?\b/, type: 'Shield', label: 'Shield', one: 'shield', all: 'Shields', does: ['takes', 'damage before your hull is hit'] },
  { words: /\bpower ?plants?\b/, type: 'PowerPlant', label: 'Power plant', one: 'power plant', all: 'Power plants', does: ['gives', 'power'] },
  { words: /\bcoolers?\b/, type: 'Cooler', label: 'Cooler', one: 'cooler', all: 'Coolers', does: ['gives', 'cooling'] },
  { words: /\bquantum drives?\b|\bqd\b/, type: 'QuantumDrive', label: 'Quantum drive', one: 'quantum drive', all: 'Quantum drives', does: ['flies', 'km/s'] },
  { words: /\b(?:laser |ballistic )?(?:can+ons?|repeaters?|gatlings?)\b|\b(?:ship|s(?:ize )?\d+) (?:guns?|weapons?)\b/, type: 'WeaponGun', label: 'Ship gun', one: 'gun', all: 'Guns', does: ['does', 'damage a second'] },
];
const BESIDE_A_PART = /\b(?:best|better|good|strong(?:est)?|fast(?:est)?|cheap(?:est)?|new|upgrades?|buy|ships?|laser|ballistic|size \d+|s\d+)\b/g;
// A ship for some kind of work: what the page "Ships" calls it, the words for the card, and how players ask for it.
const WORKS = [
  ['mining', 'mining', 'mining miner'], ['salvage', 'salvage', 'salvage salvaging salvager'], ['rescue', 'rescue', 'medical rescue medic'], ['hauling', 'hauling', 'cargo hauling hauler freight trading'],
  ['ship combat', 'fighting', 'combat fighting fighter'], ['racing', 'racing', 'racing race'], ['refuel', 'refueling', 'refuel refueling'],
].map(([work, name, words]) => ({ work, name, words: words.split(' ') }));
const KEY_NAMES = new Map(Object.entries({
  scan: 'Scanning mode on or off', ping: 'Radar ping', 'landing gear': 'Landing gear down or up', wheels: 'Landing gear down or up', 'open map': 'Open or close the map', mobiglas: 'Open or close the mobiGlas', inventory: 'Open or close the inventory',
  lights: 'Headlights on or off', headlights: 'Headlights on or off', flashlight: 'Flashlight on or off', 'quantum jump': 'Start quantum travel', 'third person': 'Third-person view on or off', jettison: 'Throw out cargo (jettison)',
}));
// How somebody asks for a key in a whole sentence: "how do I turn on the lights", "how do I drop cargo".
const TURN = /\b(?:turn|switch|toggle)\b(?=.*\b(?:on|off)\b)|\b(?:open|close|lower|raise|use|start|fire|launch|press|on|off|up|down)\b/g;
const KEY_ASKED = new Map(Object.entries({
  run: 'Sprint', engine: 'Thrusters on or off', engines: 'Thrusters on or off', thrusters: 'Thrusters on or off', power: 'All power on or off', shields: 'Shields on or off', missile: 'Launch missiles', missiles: 'Launch missiles', decoys: 'Launch decoys', flares: 'Launch decoys',
  'drop cargo': 'Throw out cargo (jettison)', 'dump cargo': 'Throw out cargo (jettison)', 'switch weapon': 'Change the weapon', 'switch weapons': 'Change the weapon', 'change weapon': 'Change the weapon', 'change weapons': 'Change the weapon', 'helmet off': 'Put your helmet on or take it off',
  chat: 'Write in the chat', 'night vision': 'Night vision on or off', 'cruise control': 'Cruise control on or off',
}));
const some = (n, one, more) => (n === 1 ? `one ${one}` : `${n} ${more}`);
// What shows a number on the scanner, the likeliest first.
const SHOWN = {
  ship: (n, names) => `${some(n, 'rock', 'rocks')} of ${names}`, hand: (n) => `${some(n, 'rock', 'rocks')} with gems for your hands`, vehicle: (n) => `${some(n, 'rock', 'rocks')} with gems for a ROC`,
  plants: (n) => some(n, 'plant', 'plants'), salvage: (n) => some(n, 'loose hull piece', 'loose hull pieces'), remains: (n) => some(n, 'trace of an animal', 'traces of animals'),
};
const LIKELY = Object.keys(SHOWN);

const to = (screen, params = {}) => ({ screen, params });
const num = (n) => Math.round(n).toLocaleString('en-US');
const upper = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const lower = (text) => (/^[A-Z]{2}/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));
const listOf = (names, last) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} ${last} ${names.at(-1)}` : names[0] ?? '');
const plain = (name) => name.replace(/\s*\((?:ore|raw|r)\)$/i, '').replace(/^Raw /, '');
const bare = (name) => name.replace(/\s*\(.*\)$/, '');

/** What was typed, whole, as the help reads it, and without the words that say nothing. */
function read(text) {
  const typed = question(text);
  const line = MISHEARD.reduce((said, [is, meant]) => said.replace(is, meant), typed).replace(WISH, 'how do I ');
  const whole = norm(line);
  const wants = line.replace(/\bwho sells\b/i, 'buy').replace(/\bwho buys\b/i, 'sell');
  return { typed, line, whole, asked: line.replace(/\bwhat['’]?s\b/i, 'what is'), told: toldIn(wants) || whole, wants, asks: [QUESTION, HAPPENED, ORDER].some((is) => is.test(line)) };
}
// How players write what they have only heard. No name in the lists has one of these words. "Stuff" says nothing beside another word, but "my stuff" is what somebody left somewhere.
const MISHEARD = [[/\bhangers?\b/gi, 'hangar'], [/\b(?:wicklow|wikilo|wikielo|wikello)\b/gi, 'wikelo'], [/\bkilling\b/gi, 'kill'], [/^(?!.*\bmy stuff$)(\S.*\S) stuff$/i, '$1']];
// "I want to mine" asks how to mine.
const WISH = /^(?:please )?(?:help me|(?:show|tell|teach) me how to|(?:i|we)(?: really)? (?:want|need|have|try) to|i wanna|(?:i|we)(?: would|['’]?d) like to|(?:(?:i|we)(?:['’]?m| am| are) )?trying to) (?=\S)/i;
// Somebody asks, or says what happened. One word alone is neither.
const QUESTION = /^(?:where|how|what|whats|why|when|which|who|can|could|should|do|does|did|is|are|am|will)\b.*\s|\s.*\?$/i;
const HAPPENED = /^(?:i|im|i['’]m|ive|i['’]ve|my|the|there|cant|can['’]t|cannot|wont|won['’]t)\b.*\s/i;
const ORDER = /\s(?:my|a|an|the)\s/i; // "take a job", and no thing is called so
const exact = (key, q) => glue(key) === glue(q);
/** Does a word of this name begin like each of the words? The spaces don't count: "fox fire" is the FoxFire. */
function says(name, q) {
  const own = name.split(' ');
  return q.split(' ').every((w) => own.some((x) => (/^\d+$/.test(w) ? x === w : x.startsWith(w)))) || (glue(q).length > 2 && glue(name).startsWith(glue(q)));
}
/** Asks once for each question, however many rules need the answer. */
const once = (ask) => { const kept = new Map(); return (q) => { if (!kept.has(q)) kept.set(q, ask(q)); return kept.get(q); }; };

let texts = null;
/** The help and how much of it there is. All of it is part of the program, so it answers before anything was loaded. */
function helpTexts() {
  if (texts) return texts;
  const content = Object.fromEntries(['money', 'trouble', 'howto', 'kits', 'words'].map((n) => [n, require(`../data/coach/${n}.json`)]));
  const rows = helpRows(content);
  const of = (part) => rows.filter((r) => r.part === part).length;
  return (texts = { rows, numbers: { ways: content.money.ways.length, fixes: of('trouble'), answers: of('howto'), friends: of('friends'), mistakes: of('mistake'), facts: of('know'), words: of('word') } });
}
/** What a question says, as the help reads it: all its words, and those that say what it is about. */
const readAsHelp = (q) => { const { said: [said], names: [telling] } = helpRows({ trouble: { troubles: [{ id: 'asked', say: q, now: [], also: [] }] } })[0]; return { said, telling }; };
const tellingOf = (q) => readAsHelp(q).telling;
const alike = (x, t) => t.w === x.w || (t.stem === x.stem && x.w !== 'not'); // "notes" has the same stem
/** "Use the tractor beam" is about the tractor beam. */
const about = (words) => { const rest = words.filter((x) => x.w !== 'use'); return rest.length ? rest : words; };
/** Is something called exactly so? */
const strict = (names, telling) => { const [a, b] = [about(names), about(telling)]; return a.length === b.length && a.every((x) => b.some((t) => alike(x, t))); };
const EXPLAINS = new Set(['word', 'know', 'mistake']); // what the game means by it. The other parts of the help say what to do
/** How much of what was typed a name says, small words included: "where is my ship" is all of a name of "My ship is gone", and a quarter of the name "ship". */
const shareOf = (name, said) => said.filter((w) => name.includes(w)).length / Math.max(said.length, name.length);
/** Do its title and its other names have every word? With `same` spelled exactly so. */
const holds = (row, telling, same = false) => about(telling).every((t) => row.found.slice(0, 2).some((list) => list.some((x) => (same ? x.w === t.w : alike(x, t) || x.w.startsWith(t.w)))));

module.exports = (ctx) => {
  let made = { of: null };
  /** Names of everything, once for each copy of the data. */
  function data() {
    if (made.of === ctx.m) return made;
    const { catalog, trades, tracks } = ctx.m;
    const called = new Map();
    const add = (key, x) => { const k = glue(key); (called.get(k) ?? called.set(k, []).get(k)).push(x); };
    const firms = [...new Set(tracks.map((t) => t.faction))].filter(Boolean).map((name) => ({ key: norm(name), firm: name }));
    const spots = [...ctx.m.places, ...ctx.m.spots].map((place) => ({ key: norm(place.name), place }));
    for (const e of catalog.list) for (const { key } of [e, ...(e.also ?? [])]) add(key, { key, thing: e });
    for (const x of [...spots, ...firms]) add(x.key, x);
    for (const x of spots) if (bare(x.place.name) !== x.place.name) add(norm(bare(x.place.name)), x); // a gate stands in two star systems under one name
    for (const e of catalog.list.filter((x) => x.kind === 'commodity' && plain(x.name) !== x.name)) {
      const metal = norm(plain(e.name));
      for (const x of called.get(glue(metal)) ?? []) if (x.thing) add(`refined ${metal}`, x);
      for (const name of [`raw ${metal}`, `${metal} raw`, `${metal} ore`]) add(name, { key: e.key, thing: e });
    }
    const bodies = bodiesOf([...ctx.m.places, ...ctx.m.spots]);
    for (const x of bodies) add(x.key, x);
    const swaps = trades.map((t) => ({ t, title: norm(t.title), gives: t.gives.map((x) => norm(x.name)), wants: t.wants.map((x) => norm(x.name)) }));
    const jobs = new Map();
    const his = new Set(swaps.map((x) => x.title)); // Wikelo's trades are contracts too, and stand there already
    for (const m of [...catalog.missions, ...catalog.events]) { const key = norm(titleFor(m)); if (!jobs.has(key) && !his.has(key)) jobs.set(key, m); }
    return (made = { of: ctx.m, called, firms, spots, bodies, sounds: null, jobs: [...jobs].map(([key, m]) => ({ key, m })), trades: swaps });
  }
  /** The planets and moons, by the places that name them as what is around: "Daymar, Crusader". */
  function bodiesOf(places) {
    const bodies = new Map();
    for (const p of places) {
      const around = p.around.split(', ').filter((name) => name && bare(name) !== bare(p.name));
      around.forEach((name, i) => {
        const key = norm(name);
        if (!bodies.has(key)) bodies.set(key, { key, body: { name, system: p.system, of: null, moons: false } });
        if (i > 0) bodies.get(key).body.moons = true;
        bodies.get(key).body.of ??= around[i + 1] ?? null;
      });
    }
    return [...bodies.values()];
  }
  const mine = () => ctx.coach.player().shipId ?? null;
  /** Of places with the same name the one in the player's own star system goes first. */
  const nearFirst = (list, of = (x) => x) => { const system = ctx.shop.from()?.system ?? ctx.shop.home(); return [...list].sort((a, b) => (of(b)?.system === system) - (of(a)?.system === system)); };
  /** The ladder of a company. Of two the one on which the player's points are known. */
  const ladder = (firm) => { const all = ctx.api.repTracks().filter((t) => t.faction === firm); return all.find((t) => t.rep != null) ?? all[0]; };
  const goals = () => { const { builtIn, own } = ctx.api.goals(); return [...own, ...builtIn].map((goal) => ({ key: norm(goal.title), goal })); };
  const oreOf = (e) => { const key = oreKey(e.name); return e.kind === 'commodity' ? ctx.m.ores.find((o) => o.key === key || o.entryId === e.id) ?? null : null; };
  const tradesOf = (q) => data().trades.map((x) => ({ ...x, gift: x.gives.findIndex((k) => says(k, q)), want: x.wants.findIndex((k) => says(k, q)) })).filter((x) => x.gift >= 0 || x.want >= 0 || says(x.title, q));
  const jobsOf = (q) => data().jobs.filter((x) => says(x.key, q));
  /** Is a word of the game the name of a thing as well, like Quantainium? Then the thing says more. */
  const isThing = (word) => data().called.has(glue(norm(word.title)));

  /**
   * The one thing with this name, or null when several are equally right: it is called exactly so, or all the others with the name are made for it or are special versions of it.
   * A drive and a ship can share a name, so then nobody knows which is meant.
   */
  function oneOf(hits, q) {
    const so = data().called.get(glue(q)) ?? [];
    const same = hits.filter((e) => so.some((x) => x.thing === e));
    if (same.length) return new Set(same.map((e) => e.kind === 'ship')).size > 1 ? null : same[0];
    const kin = hits.filter((e) => !EXTRA.test(e.key));
    const [name, ...others] = new Set(kin.map((e) => norm(e.name.replace(/"[^"]*"|\([^)]*\)/g, ' '))));
    return name && !others.length && says(name, q) ? kin.find((e) => e.key === name) ?? (kin.length === 1 ? kin[0] : null) : null;
  }
  /** What sounds like it, places before things, short names first. */
  function heard(q) {
    const words = q.split(' ').map((w) => ({ w, said: sound(w) }));
    if (!words.some((x) => x.said.length >= HEARD)) return [];
    const known = data();
    known.sounds ??= [...known.spots, ...known.bodies, ...ctx.m.catalog.list.map((e) => ({ key: e.key, thing: e })), ...known.firms].map((x) => ({ ...x, own: x.key.split(' ').map((w) => ({ w, said: sound(w) })) }));
    const like = ({ w, said }, own) => own.some((x) => (said.length >= HEARD ? x.said === said : x.w.startsWith(w)));
    const order = (x) => (x.place || x.body ? 0 : x.thing ? 1 : 2) * 2 + EXTRA.test(x.key);
    return known.sounds.filter((x) => words.every((w) => like(w, x.own))).sort((a, b) => order(a) - order(b) || a.key.length - b.key.length);
  }

  // --- Cards ---
  const card = (rule, kind, name, more) => ({ rule, kind, id: null, name, sub: null, near: false, lines: [], prices: [], guided: null, slip: null, label: null, go: null, more: [], ...more });
  const BUYS = /^(Costs|New|A day costs)$/; // for these one has to find the shop, so it is named
  /** A price with its place and the time of the report. The page writes the age beside it. */
  const price = (label, o, more) => (o ? [{ label, shop: BUYS.test(label) ? counterOf(o).counter : null, price: o.price, per: null, count: 1, place: o.short ?? ctx.shop.short(o.place), system: o.system, here: !!o.here, updatedAt: o.updatedAt, ...more }] : []);
  const shipWord = (e) => { const what = whatIs(e); return /(?:fighter|bomber|ship|corvette|frigate|destroyer|tank|carrier|interceptor)$/i.test(what) ? what : `${what} ship`; };

  /** What a thing brings and where, before what a new one costs. With `want` only what was asked for. */
  function thingCard(rule, e, { guided }, want = null) {
    if (e.kind === 'ship') return shipCard(rule, e, { guided }, want);
    const worth = (x) => ctx.api.worth(x.id, { guided }) ?? {};
    const w = worth(e);
    const cargo = e.kind === 'commodity';
    const per = cargo ? 'SCU' : null;
    const ore = oreOf(e);
    const twin = w.twin ? ctx.m.catalog.byId.get(w.twin) : null;
    const its = twin ? worth(twin) : null;
    const [refined, raw] = ctx.shop.kindOf(e) === 'raw' ? [its, w] : [w, its];
    const sold = twin ? [...price('Refined', refined.best, { per }), ...price('Raw', raw.best, { per })] : price('Shops pay', w.best, { per });
    const old = sold.length ? [] : price('Last report', w.last, { per });
    const costs = price(cargo ? 'Costs' : 'New', w.buy?.pick, { per });
    const button = (label, screen, params) => ({ label, go: to(screen, params) });
    const sell = button('Where to sell it', 'sell', { tab: 'worth', id: e.id });
    const open = { ...sell, label: 'Open it' };
    const buy = cargo ? button('Where to buy it', 'sell', { tab: 'worth', id: e.id, places: 'buy' }) : button('Where to buy it', 'gear', { id: e.id });
    const keep = w.goal ? [button('Open the goal', 'progress', { tab: 'goal', id: w.goal.id })] : [];
    const make = e.blueprintId ? [button('Build it yourself', 'blueprints', { id: e.blueprintId })] : [];
    const dig = ore ? [button('Where to find it', 'mine', { tab: 'ore', id: ore.key })] : [];
    const both = ore && twin ? [button('Raw or refined?', 'mine', { tab: 'refine', key: ore.key })] : [];
    const show = (name, prices, lines, [main, ...more]) => card(rule, 'thing', name, {
      id: e.id, own: [e.id, twin?.id], sub: twin && ore?.tier ? `Cargo, ${ore.tier} ore` : [whatIs(e), e.size != null && `size ${e.size}`].filter(Boolean).join(', '), illegal: !!e.illegal, prices, guided: w.guided ?? (want === 'buy' ? null : its?.guided) ?? null, lines: lines.filter(Boolean), ...main, more,
    });
    if (want === 'buy') return show(`Buy ${e.name}`, costs, [!costs.length && 'No shop is known to sell it.'], [costs.length ? buy : { ...buy, label: 'How to get it' }, ...make, ...dig]);
    if (want === 'craft' && make.length) return show(`Craft ${e.name}`, costs, [ctx.book.get().owned.includes(e.blueprintId) ? 'You have the blueprint.' : 'You do not have the blueprint yet.'], [...make, ...(costs.length ? [buy] : [])]);
    if (want === 'mine' && dig.length) return show(e.name, sold, [], [...dig, ...both, sell]);
    if (want === 'refine' && both.length) return show(e.name, sold, [], [...both, sell, ...dig]);
    const sells = sold.length + old.length > 0;
    const lines = [
      !sells && 'No sell reports', w.gem && ctx.shop.kindOf(e) === 'gem' && `One piece brings about ${num(w.gem)}.`,
      w.verdict === 'goal' && w.goal && `Keep it for your goal "${w.goal.title}".`, w.verdict === 'fits' && 'It fits your ship, and is better than what sits there now.',
      !sells && w.verdict === 'wikelo' && `Keep it for Wikelo: ${w.wanted === 1 ? 'one of his trades asks' : `${w.wanted} of his trades ask`} for it.`, !sells && w.verdict === 'craft' && w.uses && `Keep it for crafting: ${w.uses.count === 1 ? 'one blueprint asks' : `${w.uses.count} blueprints ask`} for it.`,
    ];
    const get = dig.length ? dig : costs.length ? [buy] : [];
    if (want === 'sell') return show(`Sell ${e.name}`, [...sold, ...old], lines, [sells ? sell : open, ...both, ...(sells ? [] : get)]);
    return show(e.name, [...sold, ...old, ...costs], lines, [...keep, ...(sells ? [sell, ...get, ...both] : costs.length ? [buy, open] : [open, ...dig]), ...make]);
  }

  function shipCard(rule, e, o, want = null) {
    const own = e.id === mine();
    const { buy, rent, guided } = ctx.hangar.guide(o, (only) => ({ buy: ctx.hangar.pick(e, { only }), rent: ctx.hangar.pick(e, { rent: true, only }) }), (x) => [want !== 'rent' && x.buy, x.rent].map((p) => p && [p.place, p.shop]));
    const open = { label: 'Open it', go: own ? to('myship') : to('ships', { id: e.id }) };
    const there = (label, o, more) => (o ? [{ label, go: to('way', { place: o.place, system: o.system, buy: { id: e.id, ...more } }) }] : []);
    const hire = there('Where to rent it', rent, { rent: true });
    const about = { id: e.id, own: [e.id], sub: [upper(shipWord(e)), e.cargo > 0 && `${num(e.cargo)} SCU`].filter(Boolean).join(', ') };
    const show = (name, prices, lines, [main, ...more]) => card(rule, 'thing', name, { ...about, prices, guided, lines: [own && 'Your ship', ...lines].filter(Boolean), ...main, more });
    if (want === 'rent') return show(`Rent ${e.name}`, price('A day costs', rent), [!rent && 'No place is known that rents it out.'], [...hire, open]);
    const none = !buy && 'No shop is known to sell it.';
    return want === 'buy' ? show(`Buy ${e.name}`, price('Costs', buy), [none], [...there('Where to buy it', buy), open, ...hire]) : show(e.name, price('Costs', buy), [none], [open, ...hire]);
  }

  /** "Outpost on Aberdeen, Hurston" */
  function whereIs({ name, kind: is, around, system }) {
    const kind = is === ONLY_MAP ? 'Place' : is;
    return around && bare(around) !== bare(name) ? `${kind} ${kind === 'Station' ? 'near' : 'on'} ${around}` : `${kind} in ${system}`;
  }
  function placeCard(rule, p) {
    const open = { label: 'Open this place', go: to('places', { tab: 'place', id: p.id }) };
    return card(rule, 'place', p.name, { id: p.id, own: [p.id], sub: whereIs(p), ...(hasShop(p) ? { label: 'What can I sell here?', go: to('sell', { tab: 'have', place: p.id }), more: [open] } : open) });
  }
  const hasShop = (p) => p.services.some((s) => s === 'trade' || s === 'shops');
  /** A planet or a moon: all that is there. Beside it stand its city and its shops first. */
  function bodyCard(rule, { name, system, of, moons }) {
    const { rows, total } = ctx.api.places({ q: name, limit: Infinity });
    const area = ctx.m.areas.find((a) => a.system === system && norm(a.name) === norm(name));
    const what = of ? `Moon of ${of}, ${system}` : `${moons || area?.type === 'Planet' ? 'Planet' : 'Place'} in ${system}`;
    const shops = rows.filter(hasShop).length;
    const order = (p) => (p.kind === 'City' ? 0 : !hasShop(p) ? 3 : norm(p.around.split(', ')[0]) === norm(name) ? 1 : 2);
    return card(rule, 'body', area?.name ?? name, {
      sub: what, lines: [total === 1 ? 'One place is there.' : `${num(total)} places are there${shops ? `, ${num(shops)} of them with a shop` : ''}.`], label: 'Open the list', go: to('places', { tab: 'list', q: name }),
      more: area ? [{ label: 'What to mine there', go: to('mine', { tab: 'places', system, id: area.id }) }] : [], there: rows.sort((a, b) => order(a) - order(b)),
    });
  }
  function companyCard(rule, name) {
    const t = ladder(name);
    const line = t.rep == null ? 'Your rank there is not known yet.' : `You have ${num(t.rep)} points. ${t.next ? `${num(t.next.min - t.rep)} more make you ${t.next.name}.` : 'That is the highest rank.'}`;
    return card(rule, 'company', name, { id: t.id, sub: 'Company', lines: [line], label: 'Open its ranks', go: to('progress', { tab: 'rank', id: t.id }), more: t.jobs ? [{ label: 'Its jobs', go: to('jobs', { tab: 'all', q: name }) }] : [] });
  }
  const goalCard = (rule, g) => card(rule, 'goal', g.title, { id: g.id, own: [g.id], sub: 'Goal', lines: [g.summary].filter(Boolean), label: 'Open the goal', go: to('progress', { tab: 'goal', id: g.id }) });
  /** The card of whatever has the name. */
  const cardOf = (rule, x, ask) => (x.thing ? thingCard(rule, x.thing, ask) : x.place ? placeCard(rule, x.place) : x.body ? bodyCard(rule, x.body) : x.firm ? companyCard(rule, x.firm) : goalCard(rule, x.goal));

  function answerCard(rule, id) {
    const a = ctx.api.coachAnswer(id);
    return card(rule, a.part === 'trouble' ? 'fix' : 'answer', a.title, { id, lines: a.steps.length ? a.steps.slice(0, 2) : [a.short], label: 'All steps', go: to('help', { tab: 'answer', id }) });
  }
  const placeOfHelp = ({ id, part }) => (EXPLAINS.has(part) ? to('help', { tab: 'list', part, id }) : to('help', { tab: 'answer', id }));
  function wordCard(rule, row) {
    const page = ctx.api.guides().find((g) => [g.name, g.title].some((name) => norm(name) === norm(row.title)));
    const more = { label: row.part === 'word' ? 'More words' : 'Open it', go: placeOfHelp(row) };
    return card(rule, 'word', row.title, { id: row.id, lines: [row.short], ...(page ? { label: 'Read more', go: to('help', { tab: 'guide', title: page.title }), more: [more] } : more) });
  }

  // --- A page, a setting or a fact about the player ---
  /** What stands on a page right now, where that says more than what the page is for. */
  const NOW = {
    news() {
      const [all, open] = [{}, { mine: 'can' }].map((o) => ctx.api.missions({ show: 'new', limit: 0, ...o }).total);
      return all ? `${num(all)} new jobs, ${num(open)} of them open to you` : null;
    },
    notes: () => ctx.book.get().notes.split('\n').map((line) => line.trim()).find(Boolean),
  };
  const fill = (line) => line?.replace(/\{(\w+)\}/g, (_, name) => helpTexts().numbers[name]);
  const FACTS = {
    crime(line) {
      const { crime } = ctx.book.get();
      const what = { label: 'What is a crime?', go: to('help', { tab: 'law' }) };
      return { name: crime > 0 ? `You are wanted: CrimeStat ${crime}` : crime === 0 ? 'No CrimeStat' : 'CrimeStat', lines: [line], crime: { value: crime, live: ctx.game?.live() ?? false }, ...(crime > 0 ? { label: 'How to lose it', go: to('help', { tab: 'answer', id: 'wanted-by-law' }), more: [what] } : what) };
    },
    async servers(line) {
      let timer;
      const late = new Promise((done) => { timer = setTimeout(done, PATIENCE, null); });
      const status = await Promise.race([ctx.api.serverStatus(), late]).finally(() => clearTimeout(timer));
      if (!status) return { lines: [line] };
      return status.ok == null ? { lines: ['The status page of the game does not answer.'] } : { name: status.ok ? 'All game servers are up' : upper(status.summary), at: status.at };
    },
  };
  async function doorCard(rule, { door, set }) {
    if (door.kind === 'fix') return answerCard(rule, door.go.params.id);
    const about = { id: door.id, sub: door.menu, label: 'Open', go: door.go };
    if (door.kind === 'fact') return card(rule, 'fact', door.name, { ...about, ...(await FACTS[door.id](door.line)) });
    if (door.kind === 'page') return card(rule, 'page', door.name, { ...about, lines: [NOW[door.id]?.() ?? fill(door.line)].filter(Boolean) });
    const { key, name, line } = set ?? door.switches[0];
    return card(rule, 'setting', name, { ...about, lines: [key === 'game' && ctx.api.game().says, line].filter(Boolean), setting: { key, value: ctx.settings.get()[key] }, label: 'Open Settings' });
  }

  // --- The rules, in this order. The first that is sure makes the card ---
  const pays = (ore, guided) => { const w = ore?.entryId ? ctx.api.worth(ore.entryId, { guided }) : null; return { prices: price('Refined', w?.best, { per: 'SCU' }), guided: w?.guided ?? null }; };
  /** 1. Digits only: what the scanner of a ship shows. */
  function byNumber({ typed, guided }) {
    if (!/^[\d\s.,']*\d[\d\s.,']*$/.test(typed)) return null;
    const n = Number(typed.replace(/\D/g, ''));
    const [hit, ...others] = ctx.api.signature(n).filter((h, _, all) => h.usual || !all[0].usual).sort((a, b) => LIKELY.indexOf(a.kind) - LIKELY.indexOf(b.kind));
    const page = { label: 'Open the scanner page', go: to('mine', { tab: 'scanner', n }) };
    if (!hit) {
      if (n < 1000) return null; // "890" is a ship
      if (!ctx.m.areas.some((a) => a.groups.some((g) => g.items.some((i) => i.signature)))) return card(1, 'number', 'The numbers of the rocks are not loaded yet', { lines: [`As soon as they are, this says what ${num(n)} is.`], ...page });
      const near = ctx.api.nearNumbers(n).map((x) => num(x.number));
      return card(1, 'number', `No rock shows ${num(n)}`, { lines: [near.length && `Nearest: ${listOf(near, 'and')}.`, 'Type the number under the rock on your scanner. Several rocks together show a multiple of it.'].filter(Boolean), ...page });
    }
    const say = (h) => SHOWN[h.kind](h.count, listOf(h.names.map(plain), 'or'));
    const ore = hit.kind === 'ship' ? ctx.m.ores.find((o) => o.key === oreKey(hit.names[0])) : null;
    const [each, found] = [hit.count > 1 ? `${num(hit.each)} each. ` : '', `found in ${listOf(hit.systems, 'and')}.`];
    return card(1, 'number', `${n} is ${say(hit)}`, {
      id: ore?.key ?? null, lines: [`${each}${hit.tier ? `${upper(hit.tier)}, ${found}` : upper(found)}`, !ore && hit.kind !== 'salvage' && `${listOf(hit.names.length > 4 ? [...hit.names.slice(0, 3), `${hit.names.length - 3} others`] : hit.names, 'or')}.`, others.length && `It can also be ${listOf(others.map(say), 'or')}.`].filter(Boolean),
      ...pays(ore, guided), ...page, more: ore ? [{ label: 'Where to find it', go: to('mine', { tab: 'ore', id: ore.key }) }] : [],
    });
  }
  /** The whole title of an answer, as somebody types it who knows it from the help, and "what is" with a word of the game. Nothing else can be meant. */
  function byTitle(ask) {
    const { whole, word, sorted } = ask;
    if (word && /^what(?:s| is| are) |^what do(?:es)? .+ (?:mean|do)$/.test(whole)) return wordCard(8, word);
    const row = sorted.find((x) => !EXPLAINS.has(x.part) && norm(x.title) === whole);
    return row ? answerCard(6, row.id) : null;
  }
  /** The page for "buy a gun" and "armor price". */
  function shelf(want, rest) { const page = ['buy', 'price'].includes(want) && rest ? doorTo(rest) : null; return page?.door.kind === 'page' ? page : null; }
  /** Which part of the help answers first: what to do about it where something went wrong, the way there where somebody asks how. */
  const wrong = ({ whole, line }) => TROUBLE.test(whole) || /^why\b/.test(whole) || (HAPPENED.test(line) && !QUESTION.test(line));
  const partsFor = (ask) => (wrong(ask) || /^(?:where|what|which|when|who)?s? ?(?:is|are|am|did|was|does|will)\b/.test(ask.whole) ? ['trouble', 'howto', 'friends'] : ['howto', 'friends', 'trouble']);
  /**
   * Somebody asks, or says what happened: "where is my ship", "why can't I sell", "my game crashed". Then an answer of the help goes before a page, a key or a thing that has a word of it in its name, as soon as it says more of what was typed than they do.
   * Not where the words are the name of one thing: "where is Lorville". And where somebody asks for a place or a list, not how it is done, the page that has it goes first: "where can I rent a ship".
   */
  function byQuestion(ask) {
    const { asks, said, told, telling, helps, door } = ask;
    if (!asks || door?.door.kind === 'fix' || ask.exactly()) return null;
    const [order, key] = [partsFor(ask), keyOf(ask)];
    const inTitle = (x) => about(telling).every((t) => x.names[0].some((w) => alike(w, t)));
    const rated = helps.filter((x) => !EXPLAINS.has(x.part)).map((row) => {
      const named = Math.max(...row.names.map((name, i) => (strict(name, telling) ? shareOf(row.said[i], said) : 0)));
      return { row, named, rank: order.indexOf(row.part), share: Math.max(named, inTitle(row) ? shareOf(row.said[0], said) : 0) };
    }).filter((x) => x.share);
    // Where something went wrong the fixes go first. Else an answer that is called so goes before one with more in its title: "how do I fly" is not yet "to another star system".
    const first = (x) => x.rank === 0 && (wrong(ask) || x.named > 0);
    const [best] = rated.sort((a, b) => first(b) - first(a) || b.share - a.share || a.rank - b.rank);
    const shares = { door: !door ? 0 : door.asked || !door.name ? 1 : shareOf(norm(door.name).split(' '), said), key: key ? shareOf(told.split(' '), said) : 0 };
    if (best?.row.part === 'howto' && !/^how\b/.test(ask.whole) && QUESTION.test(ask.line) && (door ?? shelf(WANT.get(told.split(' ')[0]), told.split(' ').slice(1).join(' ')))) return null;
    if (best && (best.share > Math.max(shares.door, shares.key) || (best.share === shares.door && door.door.kind === 'setting'))) return answerCard(6, best.row.id);
    return key && !door?.asked && /^how\b/.test(ask.whole) ? byKey(ask) : null; // "how do I run" asks for no trade run
  }
  /** 2. A page, a setting or a fact, by exactly one of its names. */
  const byDoor = async ({ door, whole, told }) => door && { ...(await doorCard(2, door)), about: doorTo(told)?.door === door.door ? told : whole };
  /** 3. A key, by what it does or by the one word players use for that. */
  function keyOf({ whole, told, asks, wants }) {
    const noun = asks ? toldIn(wants.replace(TURN, ' ')) : '';
    const name = KEY_NAMES.get(whole) ?? KEY_NAMES.get(told) ?? (asks ? KEY_ASKED.get(told) ?? KEY_NAMES.get(noun) ?? KEY_ASKED.get(noun) : null);
    const same = ctx.api.keys().filter((k) => k.action === name || [whole, told].includes(norm(k.action)));
    return same.find((x) => x.action === name) ?? same.find((x) => x.group === 'Flying') ?? same[0] ?? null;
  }
  function byKey(ask) {
    const k = keyOf(ask);
    return k ? card(3, 'key', k.action, { sub: k.group, lines: [k.how], keys: k.keys, also: k.also, label: 'All keys', go: to('help', { tab: 'keys' }) }) : null;
  }
  /** 4. The name of one thing, place, company or goal: exactly, the only one that begins so, the plain one of several versions, or the one that sounds like it. */
  function byName(ask) {
    const { whole, told, said, sells, doors, helps, things, places, known, only: sure } = ask;
    const how = /^how (?!much|many)/.test(whole); // that asks for a way to do something, so only a whole word means a thing: "how do I travel" is no Traveler's Day Dinner
    const all = [...data().called.get(glue(whole)) ?? [], ...data().called.get(glue(told)) ?? [], ...goals().filter((g) => exact(g.key, whole) || exact(g.key, told))].filter((x) => !(sells && x.thing?.kind === 'ship'));
    if (all[0]?.thing) { const e = oneOf(things(all[0].key), all[0].key); return e && thingCard(4, e, ask); }
    if (all.length) return cardOf(4, nearFirst(all, (x) => x.place)[0], ask);
    const inWords = (x) => !how || ` ${x.key} `.includes(` ${told} `);
    const [hits, spots] = [things(told).filter(inWords), places(told)];
    if (told.length > 3 && !doors.length) {
      const begins = (x) => (x.key.startsWith(told) || glue(x.key).startsWith(glue(told))) && inWords(x);
      const words = told.split(' ');
      const only = [
        ...hits.filter((e) => begins(e) && !EXTRA.test(e.key)).map((thing) => ({ thing })), ...spots.filter((p) => { const own = norm(p.name).split(' '); return words.every((w) => own.includes(w)); }).map((place) => ({ place })),
        ...[...data().firms, ...goals()].filter((x) => x.key.startsWith(told) || (x.goal && !ask.answer && words.length > 1 && says(x.key, told))),
      ];
      const one = spots.length ? null : oneOf(hits, told);
      if (sure) return one && exact(norm(bare(one.name)), told) ? thingCard(4, one, ask) : null; // "melt" is a word of the game, and no Melty Dog
      const thing = only.length === 1 ? only[0].thing : only.length ? null : one;
      if (thing && !sells && !` ${thing.key} `.includes(` ${told} `)) { // "travel" is a name of the answer about the quantum drive, and only the beginning of a word in Traveler's Day Dinner
        const row = ['howto', 'trouble'].map((part) => helps.find((x) => x.part === part && x.said.some((name) => name.length === said.length && name.every((w) => said.includes(w))))).find(Boolean); if (row) return answerCard(6, row.id);
      }
      if (only.length === 1) return cardOf(4, only[0], ask);
      if (one) return thingCard(4, one, ask);
    }
    const [like] = known() || sure ? [] : heard(told);
    return like ? { ...cardOf(4, like, ask), near: true } : null;
  }
  /** 5. Two things in one question: a part and a ship or a size, or what to do and with what. */
  /** The whole name of something, with small words in it that say nothing elsewhere: "rent a Hull A", "buy Aurora MK I Green and Gold Livery". What else was typed says what to do with it. */
  function inFull(typed) {
    const words = typed.split(/\s+/);
    for (let long = words.length - 1; long > 1; long--) for (let from = 0; from + long <= words.length; from++) {
      const name = words.slice(from, from + long).join(' ');
      const want = toldIn(name) !== norm(name) && data().called.has(glue(norm(name))) && WANT.get(toldIn(words.toSpliced(from, long).join(' ')));
      if (want) return { want, name: norm(name) };
    }
    return null;
  }
  async function byTwo(ask) {
    const { told } = ask;
    const it = inFull(ask.wants);
    const whole = it && wanted(it.want, it.name, ask);
    if (whole) return whole;
    const part = PARTS.find((p) => p.words.test(told));
    const got = part ? await partCard(part, ask) : workCard(ask);
    const words = told.split(' ');
    if (got || words.length < 2) return got || null;
    for (const [first, others] of [[words[0], words.slice(1)], [words.at(-1), words.slice(0, -1)]]) {
      const [want, rest] = [WANT.get(first), others.join(' ')];
      const page = shelf(want, rest); // "buy a gun" means no jacket of gunmetal
      if (page) return { ...(await doorCard(5, page)), about: rest };
      const hit = want && !((ask.answer ?? ask.word) && PAGES.has(want)) && wanted(want, rest, ask); // "take a job" is a question of the help, and no job with "take" in its name
      if (hit) return hit;
      if (want && !ask.named() && (ask.things(rest).length || ask.places(rest).length)) ask.rest ??= rest; // "rent cutlass": nobody knows which, but all of them can be shown
    }
    return null;
  }
  /** The thing named beside such a word. Here a slip is only a slip: "sell quantanium" can mean nothing else. */
  function meant(q, { things, places }, fits) {
    const hits = things(q).filter(fits);
    if (hits.length || places(q).length || q.length <= 3 || doorTo(q)) return { e: oneOf(hits, q), near: false };
    return { e: heard(q).find((x) => x.thing && fits(x.thing))?.thing ?? nearest(ctx.m.catalog, q).find(fits) ?? null, near: true };
  }
  function wanted(want, q, ask) {
    const only = (n, one, more, name, go) => (n ? card(5, 'page', `${name}, only "${q}"`, { lines: [`${n === 1 ? `One ${one}` : `${num(n)} ${more}`}.`], label: 'Open', go, about: q }) : null);
    if (want === 'wikelo') return only(tradesOf(q).length, 'trade has it', 'trades have it', 'Wikelo', to('progress', { tab: 'wikelo', q }));
    if (want === 'job') return only(jobsOf(q).length, 'job has it in its name', 'jobs have it in their names', 'Jobs', to('jobs', { tab: 'all', q }));
    if (want === 'law') return only(findCrimes(ctx.api.law(), q).length, 'law is about it', 'laws are about it', 'Law', to('help', { tab: 'law', q }));
    if (want === 'key') return byKey({ whole: q, told: q }) ?? only(findKeys(ctx.api.keys(), q).length, 'key has to do with it', 'keys have to do with it', 'Keys', to('help', { tab: 'keys', q }));
    if (want === 'rank') { const [firm, ...others] = data().firms.filter((x) => says(x.key, q)); return firm && !others.length ? { ...companyCard(5, firm.firm), about: q } : null; }
    const { e, near } = meant(q, ask, want === 'rent' ? (x) => x.kind === 'ship' : ['buy', 'price'].includes(want) ? () => true : (x) => x.kind !== 'ship');
    if (want === 'craft' && !e?.blueprintId) return ask.answer ? null : only(ctx.api.blueprints({ q }).total, 'blueprint has it in its name or kind', 'blueprints have it in their name or kind', 'Blueprints', to('blueprints', { q }));
    if (!e) { const [p, ...others] = want === 'sell' ? ask.places(q).filter((x) => exact(norm(x.name), q) || q.split(' ').every((w) => norm(x.name).split(' ').includes(w))) : []; return p && !others.length ? { ...placeCard(5, p), about: q } : null; }
    const more = { near, about: near ? norm(e.name) : q };
    if (want === 'trade') return e.kind === 'commodity' && e.buy.length && e.sell.length ? card(5, 'page', `Trade runs, only ${e.name}`, { lines: ['Buy here, sell there: the best run for your ship, your money and your place.'], label: 'Open', go: to('sell', { tab: 'runs', id: e.id }), ...more }) : null;
    return ['mine', 'refine'].includes(want) && !oreOf(e) ? null : { ...thingCard(5, e, ask, want), ...more };
  }

  /** "5MA 'Chimalli' takes 9,600 damage before your hull is hit. Yours takes 6,912." */
  function gainOf({ does: [verb, what] }, { name, metric }, own) {
    const [now, then] = [metric.stock, metric.value].map((v) => `${verb} ${num(v)}`);
    return `${name} ${then} ${own ? what : what.replace('your', 'the')}. ${own ? 'Yours' : 'The one it comes with'} ${now}.`;
  }
  /** A part of the ship that was named, or else of the player's own. With a size and no ship all parts of this size. */
  async function partCard(part, { told, guided }) {
    const size = Number(/\b(?:size |s)(\d+)\b/.exec(told)?.[1] ?? NaN);
    const rest = told.replace(part.words, ' ').replace(BESIDE_A_PART, ' ').trim().replace(/ +/g, ' ');
    if (size >= 0 && !rest) {
      const { rows, total, sold } = ctx.api.partsList({ kind: part.label, size, guided });
      return total ? card(5, 'part', `${part.all} of size ${size}`, { lines: [`${num(total)} kinds, ${sold ? num(sold) : 'none'} of them in shops.`], label: 'Open the list', go: to('parts', { kind: part.label, size }), kin: rows }) : null;
    }
    const own = mine();
    const ships = rest ? searchNames(ctx.m.catalog, rest, { kind: 'ship' }).named : [];
    if (rest && !ships.length) return null;
    const ship = ships.find((e) => e.id === own) ?? ships[0] ?? ctx.m.catalog.byId.get(own);
    if (!ship) return card(5, 'part', 'Which ship do you fly?', { lines: [`Then you see which ${part.one} fits, and what is best for your money.`], label: 'Pick your ship', go: to('ships', { pick: true }) });
    const plan = await ctx.api.shipPlan(ship.id, { saved: true, guided }); // whoever types a word has not opened its page
    const groups = plan?.groups.filter((g) => g.type === part.type) ?? [];
    const better = plan?.changes.find((c) => groups.some((g) => g.best?.id === c.id)) ?? null;
    const equal = (better ? null : plan?.also)?.find((c) => groups.some((g) => g.slots[0] === c.slots[0])) ?? null; const one = better ?? equal;
    const group = groups.find((g) => (better ? g.best?.id === better.id : g.slots[0] === equal?.slots[0])) ?? groups[0];
    const says = [
      [better, () => gainOf(part, better, ship.id === own)], [plan?.rented, () => 'A rented ship keeps the parts it came with.'], [equal, () => `${equal.name} is as good as ${ship.id === own ? 'yours' : 'the one it comes with'} in what counts most, and better in something else.`],
      [group?.better, () => 'Shops have better ones, but they cost more than you have.'], [group, () => 'No shop has a better one without a drawback.'], [true, () => 'Its parts are known once this ship was opened with the wiki in reach.'],
    ];
    const whose = `${ship.id === own ? 'your' : 'the'} ${ship.name}`;
    const list = { label: 'Everything that fits', go: to('parts', { ship: ship.id }) };
    return card(5, 'part', one && part.type !== 'WeaponGun' ? `A better ${part.one} for ${whose}` : `${part.all} for ${whose}`, {
      id: one?.id ?? null, lines: [says.find(([is]) => is)[1]()], prices: one ? price('Costs', { ...one.offer, price: one.offer.cost }, { count: one.count }) : [], guided: plan?.guided ?? null,
      ...(group ? { label: 'Open the slot', go: to('parts', { ship: ship.id, slot: group.slots[0].id ?? group.slots[0] }), more: [list] } : list),
    });
  }

  /** "medical ship": the one to get next for this work, as the page "Ships" names it. */
  function workCard({ told, guided }) {
    const word = /\bships?\b/.test(told) && told.replace(BESIDE_A_PART, ' ').trim();
    const of = WORKS.find((x) => x.words.includes(word));
    const got = of && ctx.api.shipFor({ work: of.work, guided });
    if (!got?.ship) return null;
    const { kind, ship, offer, opens, does } = got;
    const [what, label] = { rent: [`Rent the ${ship.name}.`, 'A day costs'], buy: [`Buy the ${ship.name}.`, 'Costs'], save: [`Save up for the ${ship.name}.`, 'Costs'], have: [`Your ${ship.name} is good for that.`] }[kind];
    return card(5, 'ship', `A ${does && kind !== 'have' ? 'better ' : ''}ship for ${of.name}`, {
      id: ship.id, own: [ship.id], lines: [what, opens].filter(Boolean), prices: offer ? price(label, { ...offer, price: offer.cost }) : [], guided: got.guided ?? null, label: 'See your choice', go: to('ships', { work: of.work }), more: [{ label: `Open the ${ship.name}`, go: to('ships', { id: ship.id }) }], about: told, kin: got.other.map((o) => o.ship),
    });
  }

  /** 6. A fix or an answer that is called exactly so. */
  function byHelp({ whole, told, telling, helps, doors, things, places, inFull }) {
    const trouble = TROUBLE.test(whole);
    // "Ship blew up" is hardly by chance the same as a name of the help. But "multi-tool" may be meant for what has it in its name, and a single word for a page.
    const one = (text) => ` ${text.split(' ').map((w) => w.replace(/s$/, '')).join(' ')} `;
    let named = null; // looked up once: of single letters thousands of things have some
    const within = () => (named ??= [...things(told).map((e) => e.key), ...places(told).map((p) => norm(p.name))].some((name) => one(name).includes(one(told))));
    const parts = trouble ? ['trouble', 'howto', 'friends'] : ['howto', 'trouble', 'friends'];
    const inTitle = (x) => telling.length > 1 && about(telling).every((t) => x.names[0].some((w) => alike(w, t)));
    // Where something doesn't work the fix whose title says so goes before an answer that is called so: "ship won't start" wants no lesson.
    const ways = [(x) => trouble && x.part === 'trouble' && x.names.some((n) => strict(n, telling)), (x) => trouble && x.part === 'trouble' && inTitle(x), (x) => strict(x.names[0], telling), (x) => x === inFull || ((telling.length > 1 || !doors.length) && !within() && x.names.some((n) => strict(n, telling)))];
    for (const is of ways) {
      const row = parts.map((part) => helps.find((x) => x.part === part && is(x))).find(Boolean);
      if (row) return answerCard(6, row.id);
    }
    return null;
  }
  /** Again 6: for a question the first answer that has all its words in its title or its other names. */
  function byAnswer(ask) {
    if (!ask.asks || ask.exactly()) return null;
    const all = ask.helps.filter((x) => holds(x, ask.telling));
    const row = (/^(?:how|where|why)\b/.test(ask.whole) || wrong(ask) ? partsFor(ask).map((part) => all.find((x) => x.part === part)).find(Boolean) : null) ?? all[0];
    return row ? (EXPLAINS.has(row.part) ? wordCard(8, row) : answerCard(6, row.id)) : null;
  }
  /** 8. A word of the game. Where things are called so they are listed instead, but a star system has no other name. */
  function byWord({ told, word, things, places }) {
    const called = (key) => key.startsWith(`${told} `);
    return word && !isThing(word) && (ctx.m.places.some((p) => norm(p.system) === told) || !(things(told).some((e) => called(e.key)) || places(told).some((p) => called(norm(p.name))))) ? wordCard(8, word) : null;
  }
  /** Again 6: nothing is called so, but one single answer has the words. */
  function byOnlyAnswer({ helps, telling, named }) {
    const [row, ...others] = named() || !ctx.m.catalog.list.length ? [] : helps.filter((x) => !EXPLAINS.has(x.part));
    return row && !others.length && holds(row, telling) ? answerCard(6, row.id) : null;
  }
  /** 7. What comes closest by its letters, a place before a thing. Before a guess comes what stands in a list that has no rows here: "murder" is a word of the law. */
  function byLetters(ask) {
    const { told, helps, doors, beside } = ask;
    if (doors.length || beside()) return null; // the rows say enough
    for (const list of ['law', 'job', 'wikelo', 'key']) { const listed = wanted(list, told, ask); if (listed) return listed; }
    const off = closeTo(told);
    const [body] = data().bodies.filter((x) => off(x.key) != null);
    const [place] = ctx.api.places({ q: told, limit: 1 }).rows.filter((p) => off(norm(p.name)) != null);
    const [thing] = place || body || helps.length ? [] : nearest(ctx.m.catalog, told, { limit: 1 });
    return body || place || thing ? { ...cardOf(7, { ...body, place, thing }, ask), near: true } : null;
  }
  /** A word that is known for sure goes before a guess by letters. */
  const RULES = [byNumber, byTitle, byQuestion, byDoor, byKey, byName, byTwo, byHelp, byAnswer, byWord, byOnlyAnswer, byLetters];

  // --- What stands beside the answer ---
  const line = (group, name, more) => ({ group, id: null, kind: null, name, sub: null, tag: null, label: null, price: null, per: null, place: null, system: null, here: false, updatedAt: null, go: null, ...more });
  /** What a thing costs, or the words for it when nobody sells it. */
  function costOf(e, guided) { const [p] = price('Costs', ctx.hangar.pick(e, { amount: 1, only: ctx.hangar.nearby(guided) }), { per: e.kind === 'commodity' ? 'SCU' : null }); return p ?? { label: 'Not sold in shops' }; }
  /** What shops pay for it. An old report is better than nothing, but says so. */
  function payOf(e, best) { const [p] = price(best ? 'Shops pay' : 'Last report', best ?? newest(e.sell), { per: e.kind === 'commodity' ? 'SCU' : null }); return p ?? { label: 'No sell reports' }; }
  /** A name leads to what a thing brings. Ships, and parts that were asked for by their size, to what they cost. */
  function thingLine(e, { toBuy = e.kind === 'ship', both = false, guided }) {
    const ship = e.kind === 'ship';
    const own = e.id === mine();
    const { tag, best } = ctx.hit(e, { guided });
    const { count: _, ...shown } = toBuy ? costOf(e, guided) : payOf(e, best);
    const go = ship ? (own ? to('myship') : to('ships', { id: e.id })) : toBuy ? to('gear', { id: e.id }) : to('sell', { tab: 'worth', id: e.id });
    return line('Things', e.name, { id: e.id, kind: e.kind, sub: own ? 'your ship' : lower(ship ? shipWord(e) : whatIs(e)), tag, ...shown, go, ...(both && { sells: ship ? null : payOf(e, best), costs: costOf(e, guided) }) });
  }
  const amount = ({ count: n, scu }) => (scu ? `${num(scu)} SCU` : num(n ?? 1));
  /** Answers that have all the words. For a question that has more of them than any answer, a few of those with the first word that any of them has: "does insurance cost money" is about insurance. */
  function answers({ helps, telling }, some) {
    const all = helps.filter((r) => holds(r, telling));
    if (all.length || !some) return all;
    const having = ({ w }) => [...new Set([0, 1].flatMap((i) => helpTexts().rows.filter((r) => r.found[i].some((x) => x.w === w))))]; // in the title first
    return telling.map(having).find((rows) => rows.length)?.slice(0, SOME) ?? [];
  }
  /** What else has the words in its name, group by group. A row is made only when it is shown. */
  function beside(ask, found, all, only) {
    const q = found?.about ?? (found?.near ? norm(found.name) : ask.rest ?? ask.told);
    const helps = q === ask.told ? ask : { helps: findHelp(helpTexts().rows, { q }), telling: tellingOf(q) };
    const other = (x) => !found?.own?.includes(x.id);
    const own = mine();
    const named = ask.things(q);
    const things = found?.kin?.map((x) => ctx.m.catalog.byId.get(x.id)) ?? (named.length || found ? named : ask.about(q)); // where no name has the words, the maker or the kind may
    const wants = ({ t, want }) => t.wants[want]?.scu ?? t.wants[want]?.count ?? 0;
    return {
      pages: { all: [found?.rule !== 2 && ask.door?.door, ...ask.doors].filter((d) => d && (d.kind !== 'fix' || d.go.params.id !== found?.id)), row: (d) => line('Pages and settings', d.name, { id: d.id, kind: d.kind, sub: d.menu, go: d.go }) },
      things: { most: MOST, all: things.filter((e) => other(e) && (!only || KIND[only](e))).sort((a, b) => (b.id === own) - (a.id === own) || EXTRA.test(a.key) - EXTRA.test(b.key)), row: (e) => thingLine(e, { toBuy: found?.kin ? true : undefined, both: all, guided: ask.guided }) },
      places: { all: (found?.there ?? ask.places(q)).filter(other), row: (p) => line('Places', p.name, { id: p.id, sub: lower(whereIs(p)), go: to('places', { tab: 'place', id: p.id }) }), more: to('places', { tab: 'list', q }) },
      trades: { all: tradesOf(q).sort((a, b) => (b.gift >= 0) - (a.gift >= 0) || wants(a) - wants(b)), row: ({ t, want, gift }) => line('Trades with Wikelo', t.title, { id: t.uuid, sub: gift >= 0 ? `gives ${t.gives[gift].name}` : want >= 0 ? `asks for ${amount(t.wants[want])}` : null, go: to('progress', { tab: 'trade', id: t.uuid }) }), more: to('progress', { tab: 'wikelo', q }) },
      companies: { all: data().firms.filter((x) => says(x.key, q) && x.firm !== found?.name), row: ({ firm }) => line('Companies', firm, { id: ladder(firm).id, go: to('progress', { tab: 'rank', id: ladder(firm).id }) }), more: to('progress', { tab: 'ranks' }) },
      goals: { all: goals().filter((x) => says(x.key, q) && other(x.goal)), row: ({ goal }) => line('Goals', goal.title, { id: goal.id, go: to('progress', { tab: 'goal', id: goal.id }) }), more: to('progress', { tab: 'goals' }) },
      jobs: { all: jobsOf(q), row: (x) => { const { m } = ctx.you.byTitle(x.m); return line('Jobs', titleFor(m), { id: m.uuid, go: to('jobs', { tab: 'job', id: m.uuid }) }); }, more: to('jobs', { tab: 'all', q }) },
      help: { all: answers(helps, ask.asks && !found).filter((r) => r.id !== found?.id), row: (r) => line('Help', r.part === 'word' ? `What is ${r.title}?` : r.title, { id: r.id, kind: r.part, go: placeOfHelp(r) }) },
      keys: { all: q.length > 2 ? findKeys(ctx.api.keys(), q === ask.told ? ask.typed : q) : [], row: (k) => line('Keys', k.action, { sub: k.group, keys: k.keys, also: k.also, go: to('help', { tab: 'keys', q: k.action }) }), more: to('help', { tab: 'keys', q }) },
      law: { all: q.length > 2 ? findCrimes(ctx.api.law(), q) : [], row: (c) => line('Law', c.crime, { sub: c.note, go: to('help', { tab: 'law', q: c.crime }) }), more: to('help', { tab: 'law', q }) },
      wiki: { all: ctx.api.guides().filter((g) => says(norm(g.name), q)), row: (g) => line('Guides', g.name, { id: g.title, go: to('help', { tab: 'guide', title: g.title }) }), more: to('help', { tab: 'guides' }) },
    };
  }
  const rowsOf = ({ all, row }, most) => all.slice(0, most).map(row);
  /** At most this many out of several groups: one of each first, then by their order. */
  function shared(groups, most) {
    const sizes = groups.map((g) => Math.min(1, g.all.length));
    groups.forEach((g, i) => { sizes[i] += Math.min(most - sizes.reduce((a, b) => a + b, 0), g.all.length - sizes[i]); });
    return groups.flatMap((g, i) => rowsOf(g, sizes[i]));
  }

  /**
   * What somebody typed. `sell: true` for the pages that sell: things before pages, and no ships.
   * For a question `about` says what was looked for: "ship" for "where is my ship".
   * `all: true` for the page with all results: every group with its number, its first rows and where the rest stands. The table of things has more of them, each with both prices.
   * With `kind` (cargo, gear, ships) only the things of this kind, with their own number, and `kind` in the answer.
   * While Guide me is on the shops of the own star system answer, and `guided` of the card names it where the others would have given another answer. `guided: false` looks everywhere.
   */
  async function find(text, o) {
    const { sell, all, guided, kind } = options(o);
    const only = all === true && typeof kind === 'string' && Object.hasOwn(KIND, kind) ? kind : null;
    const { typed, line, whole, asked, told, wants, asks } = read(text);
    if (!whole) return { typed, card: null, rows: [], total: 0, ...(all === true && { groups: [] }), ...(only && { kind: only }) };
    const ships = sell !== true;
    const hits = once((q) => searchNames(ctx.m.catalog, q, { ships }));
    const ask = {
      typed, line, whole, told, wants, asks, guided, sells: !ships, rest: null, ...readAsHelp(asked), helps: findHelp(helpTexts().rows, { q: asked }), door: doorTo(whole) ?? (asks ? doorAsked(wants) : doorTo(told)), doors: [],
      things: (q) => hits(q).named, about: (q) => hits(q).about,
      places: once((q) => nearFirst(ctx.api.places({ q, limit: Infinity }).rows.filter((p) => !p.near && says(norm(p.name), q)))),
      named: () => ask.things(told).length + ask.places(told).length > 0,
      /** Are the words the whole name of a thing, a place, a company or a goal? */
      exactly() { const one = ask.places(told).length ? null : oneOf(ask.things(told), told); return data().called.has(glue(told)) || goals().some((g) => exact(g.key, told)) || !!one && exact(norm(bare(one.name)), told); },
      beside: () => ask.named() || ask.about(told).length > 0 || [...data().firms, ...goals()].some((x) => says(x.key, told)),
      // Not counting trades: one asks for "Expired Quantanium Fuel Canister", and still the ore is meant.
      known: () => ask.beside() || jobsOf(told).length + findCrimes(ctx.api.law(), told).length + findKeys(ctx.api.keys(), told).length > 0 || ask.helps.some((x) => !EXPLAINS.has(x.part) && holds(x, ask.telling, true)),
    };
    ask.doors = doorsLike(told).filter((d) => d !== ask.door?.door);
    const inTurn = [...partsFor(ask), ...EXPLAINS];
    ask.sorted = ask.helps.toSorted((a, b) => inTurn.indexOf(a.part) - inTurn.indexOf(b.part));
    const calledSo = (explains, names) => ask.sorted.find((x) => EXPLAINS.has(x.part) === explains && names(x).some((n) => strict(n, ask.telling))) ?? null;
    /** The answer that has all that was typed as one of its names, if that is more than a word, and no word of the game: "jump point". */
    ask.inFull = whole.includes(' ') && !ask.helps.some((x) => x.part === 'word' && norm(x.title) === whole) ? ask.sorted.find((x) => !EXPLAINS.has(x.part) && x.said.some((name) => name.join(' ') === whole)) ?? null : null;
    ask.word = calledSo(true, (x) => x.names);
    ask.answer = calledSo(false, (x) => x.names);
    ask.only = ask.word && !isThing(ask.word) ? ask.word : calledSo(false, (x) => [x.names[0]]);
    let found = null;
    for (const rule of RULES) { found = await rule(ask) || null; if (found) break; }
    const groups = found?.kind === 'number' ? {} : beside(ask, found, all === true, only);
    const { pages, things, places, trades, companies, goals: big, jobs, help } = groups;
    const every = only ? [things].filter(Boolean) : asks && help ? [help, ...Object.values(groups).filter((g) => g !== help)] : Object.values(groups);
    const first = pages && [rowsOf(pages, 2), rowsOf(things, 3)];
    const others = pages ? [...(ships ? first : first.reverse()).flat(), ...rowsOf(places, 2), ...shared([trades, companies, big], 3), ...rowsOf(jobs, 1)] : [];
    // Beside the answer to a question other answers help, and a page. Things, places and jobs only share a word with it.
    // "Lost" is what a helmet is called, and still most of them need help.
    const rows = (!pages ? [] : !asks ? (!found && ask.answer && !ask.doors.length ? [...rowsOf({ ...help, all: [ask.answer, ...help.all.filter((x) => x !== ask.answer)] }, 2), ...others] : [...others, ...rowsOf(help, 2)]) : ['fix', 'answer', 'word'].includes(found?.kind) ? [...rowsOf(pages, 1), ...rowsOf(help, 4), ...rowsOf(pages, 2).slice(1)] : [...rowsOf(help, 2), ...others]).slice(0, ROWS);
    const { about, kin, own, there, ...shown } = found ?? {};
    return {
      typed, card: found && { ...shown, slip: found.near ? `You typed "${typed}"` : null }, rows, total: every.reduce((n, g) => n + g.all.length, 0), ...(asks && told !== whole && { about: told }),
      ...(all === true && { groups: every.filter((g) => g.all.length).map((g) => { const top = rowsOf(g, g.most ?? ON_PAGE); return { group: top[0].group, total: g.all.length, rows: top, more: g.more ?? null }; }) }), ...(only && { kind: only }),
    };
  }

  return { api: { find }, hover: {} };
};
