import { h, set } from '../lib/dom.mjs';
import { num, when } from '../lib/format.mjs';
import { systemMark, spot, room, stock } from '../lib/price.mjs';
import { aged, since, joined, isGone, besides, alsoOf, verdict, brief, PAY, hasNumber, statsOf, written, TAKE_BACK } from './words.mjs';
import { makeRoom } from './room.mjs';

const [EMPTY, FULL] = [1, 7]; // UEX stock codes
const MOST = 392; // higher than this it must not be: it covers the game
let now = Date.now();

// Drawn for the helper, each on a sheet of 32 x 32
const SIGNS = {
  crate: 'M16 4.5 26.5 10.3v11.4L16 27.5 5.5 21.7V10.3zM5.5 10.3 16 16l10.5-5.7M16 16v11.5M10.7 7.4l10.6 5.8v4.3',
  gun: 'M3.5 12.5h4l2.500-3H17v13H10l-2.500-3h-4zM13 9.500v13M17 12h9M17 20h9M26 10.500h3v3h-3zM26 18.500h3v3h-3zM10.500 22.500V27M15.500 22.500V27M8 27h10',
  rifle: 'M3 12v7h4.5l3-3.5H13l2 7h4l-2-7h5V12zM22 13.5h7M11 12V9.5h6V12',
  helmet: 'M6 18v-3.5a10 10 0 0 1 20 0V18l-2.5 6.5-3.5 3h-8l-3.5-3zM9.5 14.5h13V19l-3 2.5h-7l-3-2.5z',
  armor: 'M11 5 5 8v7.5L9 17v6.5l7 4 7-4V17l4-1.5V8l-6-3-2 3.5h-6zM9 17l7 3 7-3M16 20v7.5',
  clothes: 'M11.5 5 5 8.5l1.5 7 3.5-1V27h12V14.5l3.500 1 1.500-7L20.500 5a4.700 4.700 0 0 1-9 0z',
  paint: 'M6 5.5h16.500V12H6zM22.500 8.500H26v7H15V19M13 19h4v8h-4z',
  food: 'M13 4.500h6M13.500 4.500V9L10 13.500v14h12v-14L18.500 9V4.500M10 17h12M10 23h12',
  medicine: 'M12.500 5h7v7.500H27v7h-7.500V27h-7v-7.500H5v-7h7.500z',
  part: 'M6 8h20v12.5L21.5 25H6zM21 16.5a5 5 0 1 1-10 0 5 5 0 0 1 10 0zM16 11.5v3M20.3 19l-2.6-1.5M11.7 19l2.6-1.5M11 8V5h10v3M8.5 25v2.5M18.5 25v2.5',
  ship: 'M16 3.5l3 8v5l8 5.5v3.5l-8.5-2-1 4.5h-3l-1-4.5-8.5 2V22l8-5.5v-5zM16 9v3',
  item: 'M5.5 5.5h10l12 12-10 10-12-12zM12.5 11a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z',
  job: 'M11 6.5H7V27h13.5l4.5-4.5v-16h-4M11 4.5h10V9H11zM11.5 16.5l3 3 6-6M11.5 23.5h5',
  timer: 'M26 18a10 10 0 1 1-20 0 10 10 0 0 1 20 0zM16 12.5V18l4 2.5M13 4h6M16 4v4M24.5 8l1.5 1.5',
  page: 'M5 11V5h6M21 5h6v6M27 21v6h-6M11 27H5v-6M10.5 12h11M10.5 16h11M10.5 20h6',
  found: 'M22 13a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM19.5 19.5 28 28M9 11h8M9 15h5',
  note: 'M27 16a11 11 0 1 1-22 0 11 11 0 0 1 22 0zM16 15v6.5M16 10.5v.5',
  pin: 'M16 30c7-7.500 11-12.500 11-17.500a11 11 0 1 0-22 0C5 17.500 9 22.500 16 30zM16 8.500a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  more: 'M2 9l14 14L30 9', less: 'M2 23 16 9l14 14',
  yes: 'M4 17l8 8L28 8', no: 'M7 7l18 18M25 7 7 25', ask: 'M9 10.500a7 7 0 1 1 10.500 6.200C17 18.300 16 19.500 16 22M16 28v.500',
};
const THINGS = [
  ['gun', /^(Ship gun|Turret|Missile|Bomb)/], ['rifle', /^(Personal weapon|Handheld tool|Weapon attachment|Magazine|Knife|Grenade)/], ['helmet', /^Helmet/], ['armor', /armor|backpack|^(Undersuit|Backpack)/],
  ['clothes', /^(Jacket|Shirt|Legwear|Footwear|Hat|Gloves|Glasses)/], ['paint', /^Ship paint/], ['food', /^(Food|Drink)/], ['medicine', /^(Medical|Consumable)/],
  ['part', /^(Shield|Power plant|Cooler|Quantum|Radar|Life support|Mining|Salvage|Scraper|Tractor|Flight blade|Jump module|External fuel|Docking|Ship module|EMP)/],
];
const signOf = (c) => ({ commodity: 'crate', ship: 'ship', mission: 'job' })[c.kind] ?? THINGS.find(([, words]) => words.test(c.line))?.[0] ?? 'item';
function sign(name) {
  const [svg, path] = ['svg', 'path'].map((tag) => document.createElementNS('http://www.w3.org/2000/svg', tag));
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('class', name);
  path.setAttribute('d', SIGNS[name]);
  svg.append(path);
  return svg;
}

const list = (...parts) => parts.flat().filter(Boolean).flatMap((x, i) => (i ? [', ', x] : [x]));
const start = (text) => text[0].toUpperCase() + text.slice(1);
const small = (...text) => h('small', text);
const warn = (text) => h('span.maybe', text);
/** How old the report is. One that speaks against the place says so before it: "full now", "sold out 2 days ago". */
const age = (o, but) => h('span.whole', { class: but || o.old ? 'maybe' : '' }, but ? since(but, o, now) : aged(o, now));
const full = (o) => o.stockCode === FULL && 'full';
const out = (o) => o.stockCode === EMPTY && 'sold out';

const SHOPS = { 'Shop Terminal': '', 'Refinery Ore Sales': 'Refinery' };
/** "ARC-L4 Faint Glen Station, ArcCorp" in its parts: what to look for on the map, the rest of its name, what it is near, and the shop. `far` is another star system in words, because a flight there is long. */
function where(o) {
  const { place, counter } = spot(o);
  const cut = o.place ? place.lastIndexOf(', ') : -1;
  const [at, near] = cut > 0 ? [place.slice(0, cut), place.slice(cut + 2)] : [place, null];
  const [, name, rest] = at.match(/^([A-Z]{3}-L\d)( .+?)(?: Station)?$/) ?? at.match(/^(.+?)( Research Outpost)$/) ?? [null, at];
  const own = near?.includes(o.system); // "Pyro IV" says it already
  const far = (!near || o.system !== 'Stanton') && !at.includes(o.system) && (own ? near : o.system);
  const [shop] = counter.split(', ');
  return { name, rest, near: !own && near, far, shop: SHOPS[shop] ?? shop };
}
/** A part that may go where the line is too short for all of it. */
const spare = (text) => text && h('span.spare', text);
const place = (o, ...more) => { const { name, rest } = where(o); return h('p.place.one', systemMark(o.system), name, spare(rest), more); };
/** In a row the other star system stands beside the place. Below it there is less room, and beside the one large number none at all. */
const placeFar = (o) => { const { far } = where(o); return place(o, far && [' ', h('span.far', far)]); };
const under = (o, but, ...more) => { const { near } = where(o); return h('small.one', spare(near && `${near}, `), list(...more, age(o, but))); };
const price = (o) => h('b', num(o.price));
const none = (c) => (c.kind === 'ship' ? 'No shop is known to sell this' : 'No sell reports');

// --- Parts of the strip ---
const chips = (c) => [c.illegal && h('i.chip.no', 'Illegal'), c.risks?.length > 0 && h('i.chip.maybe', 'Risky')];
const line = (...parts) => h('div.line', parts);
/** The head: what it is, and the one number everything is about. It stands still when the rest comes out below it. */
const band = (of, word, name, unit, words, number) => h('header', h('div.tile', sign(of), h('b', word)), h('div.text', line(h('h1.one', name), unit && small(unit)), h('div.main', h('div', words), number)));
/** The same, lower, where there is no number. */
const low = (of, name, words, side) => h('header.low', h('div.tile', sign(of)), h('div.text', line(h('h1.one', name), side), words));
/** A row below. Its word stands under the sign and belongs to the number at its right end. */
const row = (word, kind, ...kids) => h('section', { class: kind }, h('b.word', word), h('div', kids));
const big = (text) => h('b.big', { class: text.length > 8 ? 'close' : '' }, text); // a long number stands closer, so that it stays as high as the others
const andMore = (n) => n > 0 && small(`and ${n} more`);
const rest = (n) => n > 0 && row('', '', andMore(n));

/** One that pays more than the place at the top stands below it because its report is old, `dear`. */
const inLine = (o, dear) => line(placeFar(o), small(dear && warn('but '), age(o, full(o))), price(o));
/** Two lines that belong together: the place and its number, and small below them what else there is to say. */
const offer = (words, number, ...below) => h('div.offer', line(words, number), line(below));

// --- What the helper says in sentences, as a label and its value ---
const SAID = [
  [/^Damage (\S+) a shot( with all \d+ pellets)?( when fully charged)?$/, 'Damage a shot', '$1$2$3'], [/^(\S+) a minute$/, 'Shots a minute', '$1'], [/^(\S+) damage a second$/, 'Damage a second', '$1'],
  [/^(\S+) in the magazine$/, 'Magazine', '$1'], [/^Takes away (\S+) of the damage$/, 'Less damage', '$1'], [/^(\S+ to \S+ °C)$/, 'Temperature', '$1'], [/^Stores (.+)$/, 'Holds', '$1'],
  [/^Fits (.+) torso armor( only)?$/, 'Fits torso armor', '$1$2'], [/^(?:Fills )?(hunger|thirst) by (\S+)$/, 'Fills $1', '$2'], [/^raises the blood drug level by (\S+)$/i, 'Blood drug level', '+$1'],
  [/^You have something to protect here.*$/, 'Goal', 'protect, not only kill'], [/^You fight on foot here\.$/, 'Fights', 'on foot'], [/^You fight in a ship and on foot here\.$/, 'Fights', 'in a ship and on foot'], [/^Expect (.+?) ships? to appear.*$/, 'Ships that appear', '$1'],
  [/^You can share it.*$/, 'With your party', 'yes, pay is split'], [/^You can't share it.*$/, 'With your party', 'no'], [/^You fail if you become a criminal.*$/, 'If you commit a crime', 'you fail'],
  [/^After you finish it, (.+) go by.*$/, 'Comes again after', '$1'], [/^Involves (.+)\.$/, 'Involves', '$1'], [/^(?:You|Bring or) move (.+)\.$/, 'Move', '$1'], [/^([A-Z]{3,4}) means (.+)\.$/, '$1', '$2'],
  [/^Can reward a blueprint\.$/, 'Blueprint', 'possible reward'], [/^A blueprint exists for this$/, 'Blueprint', 'exists'], [/^You own the blueprint for this$/, 'Blueprint', 'you own it'],
  [/^(Crafting material for|Found as loot):? (.+)$/, '$1', '$2'], [/^(Wikelo wants|Keep it) (.+)$/, '$1', '$2'],
];
function pair(text) {
  const [words, ...to] = SAID.find(([words]) => words.test(text)) ?? [];
  return words ? to.map((x) => text.replace(words, x)) : [text];
}
/** "Damage 12 a shot, 810 a minute" are two facts. "Relieves breathing trouble, weak muscles" is one sentence. */
function pairs(text) {
  const [whole, parts] = [pair(text), text.split(', ').map(pair)];
  return whole[1] || !parts.some((x) => x[1]) ? [whole] : parts;
}
const HALF = 20; // letters: two facts this short stand side by side
/** Label and value, what counts most first. */
function table(all) {
  const rows = all.filter((x) => x?.[0] && x[1]);
  const short = rows.filter(([label, value]) => `${label}${value}`.length <= HALF);
  if (short.length % 2) short.pop(); // it has nobody to stand beside
  return rows.length > 0 && h('dl', rows.map((x) => h('div', { class: short.includes(x) ? '' : 'wide' }, h('dt', start(x[0])), h('dd', x[1]))));
}
const facts = (all) => { const rows = table(all); return rows && row('FACTS', 'facts', rows); };

// --- The kinds of cards ---
/** How good the place is where they stand. Only new reports are compared, because shops may pay something else by now. */
function rank({ offers }) {
  const places = (all) => new Set(all.map((o) => o.place ?? o.shop)).size;
  const n = places(offers.filter((o) => !o.old));
  if (!n && places(offers) > 1) return warn('Only old reports');
  return h('span.yes', n > 1 ? `Best of ${num(n)} places` : places(offers) > 1 ? 'Only new report' : 'The only place known');
}
/** Cargo, gear, a ship: what it brings and where. What nobody is known to buy says so, and then what it costs. */
function thing(c, open) {
  const ship = c.kind === 'ship';
  const cargo = c.kind === 'commodity';
  const unit = cargo ? 'aUEC per SCU' : 'aUEC';
  const best = ship ? c.buy : c.sell[0];
  const here = !ship && c.here;
  const there = here && here.terminalId === best?.terminalId;
  const stay = here && best && (there || (here.price >= best.price && (!here.old || best.old))) && here.stockCode !== FULL; // nobody pays more than this place
  const o = stay ? here : best;
  const others = ship ? [] : c.sell.filter((x) => (stay || x !== best) && x.terminalId !== here?.terminalId && (stay || !here || full(here) || x.price > here.price)) // whoever stands in a shop that buys it leaves only for more
    .sort((a, b) => !!full(a) - !!full(b)); // one that buys nothing now is no way out
  const dear = stay && c.offers.filter((x) => x.old && x.price > o.price && x.terminalId !== here.terminalId).sort((a, b) => b.price - a.price)[0]; // whoever stays shall know that somebody once got more elsewhere
  const next = dear ? [...others.filter((x) => x.terminalId !== dear.terminalId).slice(0, open ? 1 : 0), dear] : others.slice(0, open ? 2 : stay ? 0 : 1);
  const [keep, loot] = [/^(Keep it|Wikelo wants)/, /^Found as loot/].map((words) => c.notes.find((n) => words.test(n)));
  const cost = (word, x, side) => row(word, '', offer(placeFar(x), price(x), under(x, out(x), !out(x) && stock(x), !cargo && where(x).shop), small(side)));
  const usual = c.sells > 2 && c.usualSell;

  const name = [joined(c.name), chips(c)];
  const at = stay ? [h('p.place.one', sign('pin'), 'Right here'), h('small.one', rank(c), !cargo && where(o).shop && spare(`, ${where(o).shop}`), ', ', age(o))] : o && [place(o), under(o, ship ? out(o) : full(o), where(o).far, there && 'you are here', !cargo && where(o).shop)];
  const head = o ? band(signOf(c), ship ? 'BUY' : 'SELL', name, unit, at, big(num(o.price))) : low(signOf(c), name, h('p', none(c)));
  if (stay) head.classList.add('here');
  const rows = [
    here && !stay && !there && row('HERE', 'here', line(h('p.place.one', sign('pin'), where(here).shop || 'Right here'), small(list(open && !full(here) && room(here), age(here, full(here)))), price(here))),
    c.piece && row('PIECE', '', line(h('p', 'One should bring about'), h('b', num(Math.round(c.piece.worth)), small(' aUEC')))),
    next.length > 0 && row('NEXT', 'next', next.map((x) => inLine(x, x.old && x.price > o.price)), open && usual && line(small('Usual price'), h('b.usual', num(usual)))),
    !ship && !best && c.buy && cost('BUY', c.buy, unit),
    ship && c.rent && cost('RENT', c.rent, 'aUEC a day'),
    !o && !c.buy && (keep ? row('KEEP', '', h('p', keep)) : loot && row('LOOT', '', h('p', loot.replace(/^Found as loot: /, '')))),
  ].filter(Boolean);
  if (!open) return [head, rows[0]];
  const shown = !o && !c.buy && (keep ?? loot);
  const said = [...(c.glance ?? []).flatMap(pairs), ...c.notes.filter((n) => n !== shown).map(pair)];
  const does = said.filter((x) => !x[1]); // what food and medicine do
  return [head, rows,
    best && !ship && c.buy && cost('BUY', c.buy, c.profit ? `${num(c.profit)} profit per SCU` : unit),
    c.risks.length > 0 && row('RISK', 'maybe', c.risks.map((text) => h('p', text))),
    does.length > 0 && row('EFFECT', '', does.map(([text]) => h('p', start(text)))),
    facts([cargo ? o && ['Shop', where(o).shop] : c.line !== 'Item' && !c.name.includes(c.line) && ['Type', c.line], cargo && o && !full(o) && ['Room for', room(o)?.replace(/^room for /, '')], !next.length && usual && ['Usual price', num(usual)], ...statsOf(c), ...said]),
  ];
}

const LONG = 130; // letters: such a sentence is mostly a story
/** Help and supplies. Whoever comes without them has flown there for nothing, so such a sentence is there whatever its length. */
const HELP = /\b(ammo|backup|ballistic|combat[ -](pilots|ready|ships|support)|(crew|pilots|ships) you can|enough fuel|fuses|ordnance|skilled fleet|support ships|team of|wingmen)\b/;
/** What a player has to know before they take a job, out of a sentence that is too long for the strip. */
function gist(text) {
  const find = (words) => text.match(words)?.slice(1).find(Boolean);
  const size = find(/(\d+ SCU)(?: \w+)? containers?|containers? (?:up to )?(\d+ SCU)|(\d+ SCU) or smaller/);
  return [
    ['Bring', find(/((?:handheld |heavy-duty )?tractor beam)/)], ['Bring', find(/(salvaging tool)/) && [find(/\b((?:three |six )?fuses)\b/), 'salvaging tool and RMC'].filter(Boolean).join(', ')], ['Containers', size && `${/up to|smaller/.test(text) ? 'up to ' : ''}${size}`],
    ['Materials', find(/(must be refined)/)], ['Bonus', find(/\(varies\) (\w+ Scrip)/)],
  ].filter(([, value]) => value);
}
const stateOf = (c) => verdict(c).state;
const may = (c, text = verdict(c).text) => (isGone(c) && !c.warn ? 'Probably gone from the game' : text.replace('this job', 'it'));
/** A job: what it pays, whether the player can take it, and if not, why. */
function job(c, open) {
  const [, about, least, most, unit] = c.pay.match(PAY) ?? [];
  const state = stateOf(c);
  const can = h('p.can', { class: state }, sign(c.warn ? { maybe: 'ask' }[state] ?? state : c.can === 'likely' ? 'yes' : c.can), h('span', may(c)));
  const name = [joined(c.name), chips(c)];
  const pays = h('p.range', about && small('about'), h('b', least), most && small('to'), most && h('b', most));
  const head = !least ? low('job', name, c.warn ? [can, small(c.pay)] : line(can, small(c.pay)))
    : c.warn ? band('job', 'PAYS', name, unit, [can, pays]) // the reason needs the whole line, and it is read before the pay
    : most ? band('job', 'PAYS', name, null, [h('p.range', about && small('about'), h('b', least), small('to'), h('b', most)), line(can, small(unit))])
      : band('job', 'PAYS', name, unit, can, h('div.sum', about && small('about'), big(least)));
  const said = c.tips.map(pair);
  const free = said.filter(([, value]) => !value).map(([text]) => text);
  const help = free.filter((text) => HELP.test(text));
  const told = [...help, ...free.filter((text) => text.length < LONG && !help.includes(text))].slice(0, Math.max(2, help.length)); // the rest of the briefing is in the game
  const asks = new Map(free.filter((text) => c.warn || text.length >= LONG || !told.includes(text)).flatMap(gist).map((x) => [x[1], x])).values(); // each once, because two sentences can ask for the same
  const why = besides(c);
  return [head,
    why && row(c.warn ? (c.warn.do ? 'DO' : '') : isGone(c) ? 'ALSO' : c.can === 'no' ? 'WHY' : 'CHECK', state, c.warn ? [c.warn.do && h('p', c.warn.do), alsoOf(c) && h('small.also', alsoOf(c))] : h('p', start(why))),
    open && facts([[/^[a-z]/.test(c.line) ? 'Type' : 'For', c.line], ...asks, ...said]),
    open && told.length > 0 && row('', 'told', told.map((text) => h('p', text)))];
}

// Of these three only so many lines are drawn as there is room for, `most`, and the others are counted.
const LINES = { list: 7, timer: 7, page: 9 };
/** Everything known that is on the screen, a row for each. The helper has left out `more` already. A single thing there is not what the mouse is on, or it would have a card of its own. */
function found({ rows, more = 0 }, _, most) {
  const cargo = rows.every((c) => c.kind === 'commodity');
  const one = (c) => {
    const o = c.sell?.[0] ?? c.buy;
    const name = h('p.one', c.name, chips(c));
    if (c.kind === 'mission') {
      const [, about, least, most, unit] = c.pay.match(PAY) ?? [];
      return row('PAYS', '', offer(name, least ? h('div.range', about && small('about'), h('b', least), most && small('to'), most && h('b', most)) : small(c.pay), h('small.one', h('span', { class: stateOf(c) }, may(c, brief(c)))), least && unit !== 'aUEC' && small(unit)));
    }
    if (!o) return row('', '', offer(name, null, small(none(c))));
    const { name: spot, rest, far } = where(o);
    const at = [systemMark(o.system), spot, spare(rest), far && `, ${far}`];
    const per = !cargo && c.kind === 'commodity' && 'per SCU';
    if (o !== c.buy) return row('SELL', '', offer(name, price(o), h('small.one', at), small(list(per, age(o, full(o))))));
    return row('BUY', 'cost', offer(name, price(o), h('small.one', at, ', ', age(o, out(o))), small(list(per, c.kind !== 'ship' && 'no sell reports'))));
  };
  const [title, below] = rows.length > 1 ? ['On your screen'] : ['Not where you point,', h('p', 'but on the screen:')];
  return [low('found', title, below, rows.some(hasNumber) && small(cargo ? 'aUEC per SCU' : 'aUEC')), h('div.found', [...rows.slice(0, most).map(one), rest(more + Math.max(0, rows.length - most))])];
}

/** The first sentence says it, the others explain it. */
function note({ name }) {
  const [, first, rest] = name.match(/^(.+?[.!?])\s+(.+)$/) ?? [null, name, null];
  return low('note', first.replace(/\.$/, ''), rest && h('p', rest));
}
/** What is ready now, and what the game has to say beside it. */
function timer({ timers }, _, most) {
  const [first, ...others] = timers.slice(0, most);
  const up = (t) => t.until && (t.late ? `Time was up at ${when(t.until, now)}` : 'Time is up');
  return [low('timer', first.text, up(first) && h('p', up(first))), others.map((t) => row('', '', offer(h('p', t.text), null, up(t) && small(up(t))))), rest(timers.length - 1 - others.length)];
}

/** What the helper read off a page of the game and wrote down. */
function page({ ok, title, lines, unsure = [] }, _, most) {
  const all = lines.map((text) => (ok ? written(text) : [text]));
  const rows = all.filter((x) => x[1]);
  const names = `${unsure.slice(0, 3).join(', ')}${unsure.length > 3 ? ` and ${unsure.length - 3} more` : ''}`;
  return [low('page', title, all.filter((x) => !x[1]).map(([text]) => h('p', text))),
    rows.length > 0 && row('', '', table(rows.slice(0, most)), andMore(rows.length - most)),
    unsure.length > 0 && row('CHECK', 'maybe', offer(h('p', `Not sure about ${names}`), null, small(`Set ${unsure.length > 1 ? 'them' : 'it'} by hand`))),
    rows.length > 0 && row('', '', small(TAKE_BACK))];
}

/** For the first few times: what the sign in the corner means, and the real key. */
const naming = (key) => h('section.hint', sign('more'), h('p', key.split(' + ').map((x) => h('kbd', x)), 'shows more'));

const LEAST = ['.told p + p', '.told', '.also', '.facts dl > :nth-child(n + 7)', '.next .line:not(:first-child, :last-child)', '.facts dl > div'];
const lines = (el) => Math.round(el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight) + 0.4);
/** Narrower letters, but only where they save a line. */
function squeeze(el) {
  el.classList.remove('narrow');
  const n = lines(el);
  if (n > 1) el.classList.add('narrow');
  if (lines(el) === n) el.classList.remove('narrow');
}
/** What is too long for its line gets narrower letters, and then loses its spare part. A card with too much loses what matters least. A note is only as wide as its words. */
function fit(root) {
  for (const el of root.querySelectorAll('.range')) el.classList.toggle('narrow', el.scrollWidth > el.clientWidth);
  for (const el of root.querySelectorAll('.one')) {
    squeeze(el);
    if (!(lines(el) > 1)) continue;
    if (el.matches('.found p')) el.parentElement.nextSibling.append(...[...el.parentElement.children].slice(1)); // in the list a long name has its line to itself, and the number stands one lower
    el.querySelector('.spare')?.remove();
    if (el.matches('.found small')) el.parentElement.querySelector('.range')?.classList.add('close'); // both ends of the pay leave little room for the answer beside them
    squeeze(el);
  }
  root.classList.toggle('tight', root.offsetHeight > MOST);
  makeRoom(root, LEAST, () => root.offsetHeight > MOST);
  if (!root.matches('.note')) return;
  const words = document.createRange();
  const reach = (el) => { words.selectNodeContents(el); return words.getBoundingClientRect().right; };
  root.style.width = `${Math.ceil(Math.max(...[...root.querySelectorAll('h1, p')].map(reach)) - root.getBoundingClientRect().left) + 16}px`;
}

const KINDS = { mission: job, list: found, note, timer, page };
const last = new WeakMap(); // what an element shows, so that only something new appears softly
/**
 * Fills `root` with a card: the slim strip or, when the key asked for it, the same strip with the rest below it.
 * `hint` is that key in words, like "Ctrl + Alt + K", if the card shall name it. For pictures a card can also be opened, `full`, stand `still`, and be drawn at another time, `now`.
 */
export function draw(root, card, { now: at = Date.now(), hint = null, full = !!card.stays, still = false } = {}) {
  now = at;
  const id = card.id ?? card.name ?? card.title ?? card.kind;
  const before = last.get(root);
  last.set(root, { id, full });
  const parts = (open, most) => (KINDS[card.kind] ?? thing)(card, open, most);
  const [few, all] = [false, true].map((open) => h('div', parts(open)).textContent);
  root.className = ['panel', card.kind, card.illegal && 'illegal', card.ok === false && 'failed', !still && before?.id === id && full && !before.full && 'opens'].filter(Boolean).join(' ');
  root.style.width = '';
  let most = LINES[card.kind];
  do {
    root.classList.remove('tight');
    set(root, parts(full, most), few !== all && !full && hint && naming(hint));
    if (few !== all) root.querySelector('.line').append(sign(full ? 'less' : 'more'));
    fit(root);
  } while (--most > 0 && root.offsetHeight > MOST);
  if (!still && before?.id !== id && !matchMedia('(prefers-reduced-motion: reduce)').matches) root.animate({ opacity: [0, 1] }, { duration: 120, easing: 'ease-out' });
  return root;
}
