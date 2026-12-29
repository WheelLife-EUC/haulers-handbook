import { h, set } from '../lib/dom.mjs';
import { num, when } from '../lib/format.mjs';
import { systemMark, spot, room, stock } from '../lib/price.mjs';
import { aged, joined, takes, isGone, besides, verdict, brief, saysMore, PAY, hasNumber, statsOf, written, TAKE_BACK } from './words.mjs';
import { makeRoom } from './room.mjs';
import { PICTURES } from './pictures.mjs';

const HIGH = 400; // higher than this it must not be: it covers the game
const FULL = 7; // UEX stock code
let now = Date.now();

const svg = (tag, props, ...kids) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(props)) el.setAttribute(k, v); el.append(...kids); return el; };
const drawing = (name, box, strokes) => svg('svg', { class: name, viewBox: box, preserveAspectRatio: 'xMinYMin slice', 'aria-hidden': 'true' }, ...strokes.map((d) => svg('path', { d })));
const RING = 'M8 1.75a6.25 6.25 0 1 0 0 12.5a6.25 6.25 0 1 0 0-12.5z';
const ICONS = {
  yes: [RING, 'M5.2 8.2l2 2l3.7-4.2'],
  likely: [RING, 'M4.9 8.9c1-1.6 2-1.6 3.1-.8s2.1.8 3.1-.8'],
  ask: [RING, 'M6.2 6.4c.2-2.2 3.7-2.1 3.6.1c0 1.3-1.8 1.3-1.8 2.7', 'M8 11.3v.1'],
  no: [RING, 'M5.8 5.8l4.4 4.4', 'M10.2 5.8l-4.4 4.4'],
  here: ['M8 14.2c3-3.2 4.7-5.6 4.7-7.8a4.7 4.7 0 1 0-9.4 0c0 2.2 1.7 4.6 4.7 7.8z', 'M8 4.9a1.6 1.6 0 1 0 0 3.2a1.6 1.6 0 1 0 0-3.2z'],
  warn: ['M8 2.2l6.2 11.3h-12.4z', 'M8 6.6v3', 'M8 11.6v.1'],
};
const icon = (name) => drawing('icon', '0 0 16 16', ICONS[name]);

/** Which picture shows a thing: the first of these words found in its kind or its name. What fits none of them gets a price tag. */
const LOOKS = {
  food: /^(Food|Drink)|^Item .*(Bottle|Ration)/,
  tag: /^(Access card|Decoration(?!.*Container))|^Item .*(Model|Poster|Plushie|Coin|Trophy|Display|Banner|Medal|Flag|Schematic|Glasses|Goggles|Card|Skull)/,
  paint: /^Ship paint|Livery/,
  gun: /^(Ship gun|Turret|Mining laser|Salvage head|Tractor beam)/,
  missile: /^(Missile|Bomb)|Missile$|Torpedo(?! Burrito)|Bomb Rack/,
  part: /^(Power plant|Cooler|Shield|Radar|Quantum|Life support|EMP|Docking|External)|Flight blade|module/i,
  ship: /^Ship /,
  magazine: /Magazine|Battery|Canister/,
  crate: /^Cargo|Container|Crate/,
  helmet: /Helmet/,
  pack: /backpack/i,
  cap: /^Hat|Hat |Beanie/,
  glove: /Gloves/,
  trousers: /^Legwear|Pants|Trousers|Shorts/,
  boots: /^Footwear|Boots|Shoes/,
  suit: /Undersuit|Jumpsuit|Coverall|Flight Suit|Exploration Suit|Hazard Suit/,
  jacket: /Jacket|Vest|Coat|Apron|Sweater/,
  shirt: /Shirt/,
  torso: /^Torso/,
  arm: /^Arm /,
  legs: /^Leg /,
  pistol: /Pistol|Multi-Tool/,
  knife: /Knife|Tigersclaw/,
  pen: /^(Consumable|Medical item)|Medical Device/,
  sight: /^Weapon attachment|Rangefinder/,
  rifle: /^Personal weapon|^Handheld tool .*(SRT|Beam)/,
};
const lookOf = (c) => ({ commodity: 'crate', ship: 'ship' })[c.kind] ?? Object.keys(LOOKS).find((look) => LOOKS[look].test(`${c.line} ${c.name}`)) ?? 'tag';

const start = (s) => s.replace(/^./, (x) => x.toUpperCase());
/** How old a report is. A shop that takes or has nothing says that first, and one that pays more than the `top` why it is not there. */
function age(o, state, top = Infinity) {
  const shut = state?.match(/^(full|sold out)/)?.[0];
  return h('span.age', { class: o.old || shut ? 'maybe' : '' }, shut ? `${shut}, ` : o.old && o.price > top && 'but ', aged(o, now));
}
/** The place to go to, and then in small what that is `near` and which counter. Pyro and Nyx are `far`: a flight there is long, so where there is no room for the small line they are named beside the place, and the `rest` stands below. */
function where(o) {
  const { place, counter } = spot(o);
  const [name, ...near] = place.split(', ');
  const line = (parts) => [...parts, counter].filter(Boolean).join(', ');
  const far = ['Pyro', 'Nyx'].includes(o.system) && !name.includes(o.system) && (near.find((x) => x.includes(o.system)) ?? o.system); // "Pyro IV" says it as well
  return { name, far, near: line(near), rest: line(near.filter((x) => x !== far)) };
}
/** A place with the mark of its star system. */
const place = (o, name, far) => h('p.place', systemMark(o.system), h('span', name), far && h('small', far));
const small = (text) => text && h('p.near', text);
const same = (a, b) => !!a && !!b && a.terminalId === b.terminalId;
const full = (o) => o.stockCode === FULL;

const head = (word, side) => h('p.head', h('b', word), side && h('span.quiet', side));
/** The price that counts, large, and under it where. */
const best = (word, o, unit, state) => [h('p.head', h('b', word), age(o)), h('p.price', num(o.price), h('span.unit', unit)), place(o, where(o).name, !where(o).near.includes(where(o).far) && where(o).far), small(where(o).near), state && h('p.near', { class: /^full|^sold/.test(state) ? 'maybe' : '' }, start(state))];
/** Any other price stands in a line of its own, with what is `near` in small below it. */
const row = (o, state, near, top) => [h('div.row', place(o, where(o).name.replace(/^([A-Z]{3}-L\d .+) Station$/, '$1'), where(o).far), age(o, state, top), h('span.sum', num(o.price))), small(near)];
/** The same with all that is known about the place. That it is full or sold out stands beside its age. */
const whole = (o, state, top) => row(o, state, [where(o).rest, !/^(full|sold)/.test(state) && state].filter(Boolean).join(', '), top);
const group = (kind, word, side, ...rows) => h(`section.${kind}`, head(word, side), rows);
/** The two parts, and under them whatever else there is. */
const card = (look, words, ...rest) => [h('section.top', h('div.words', words), h('div.field', drawing('picture', PICTURES[look].box, PICTURES[look].paths))), rest.flat(Infinity).some(Boolean) && h('section.rest', rest)];
const naming = (key) => key && h('p.hint', `${key} shows more`);

/** Sentences that are really a label and its value, the ones that count most first. A long one is cut down to what a player has to know before they go. The last word is for a card with room. */
const FACTS = [
  [/^Damage (\S+) a shot( with all \d+ pellets)?$/, 'Damage per shot', '$1', '$1$2'], [/^Damage (\S+) a shot( with all \d+ pellets)? when fully charged$/, 'Charged shot', '$1', '$1$2'], [/^(\S+) a minute$/, 'Shots a minute', '$1'], [/^(\S+) damage a second$/, 'Damage a second', '$1'], [/^(\S+) in the magazine$/, 'Magazine', '$1'],
  [/^Takes away (\S+) of the damage$/, 'Protection', '$1'], [/^(\S+ to \S+ °C)$/, 'Temperature', '$1'], [/^Stores (.+)$/, 'Holds', '$1'], [/^Fits (.+) torso armor( only)?$/, 'Fits torso armor', '$1$2'],
  [/^You fight on foot here\.$/, 'Fights', 'on foot'], [/^You fight in a ship and on foot here\.$/, 'Fights', 'in a ship, on foot'], [/^Expect (.+?) ships? to appear.*$/, 'Ships to expect', '$1'],
  [/^.*handheld tractor beam.*$/, 'Bring', 'a tractor beam'], [/^.*(heavy-duty tractor beam).*$/, 'Bring', 'a $1'], [/^.*?\b((?:(?:three|six) )?fuses)\b.*salvaging tool.*$/, 'Bring', '$1, a salvaging tool and RMC'], [/^(?!.*fuses).*salvaging tool.*$/, 'Bring', 'a salvaging tool and RMC'],
  [/^.*?(up to )?(?<![.\d])(\d+ SCU)(?: \w+)? (?:container|box).*$/, 'Containers', '$1$2'], [/^.*containers? (up to )?(\d+ SCU).*$/, 'Containers', '$1$2'], [/^.*?(\d+ SCU) or smaller.*$/, 'Containers', 'up to $1'],
  [/^Involves (.+)\.$/, 'Cargo', '$1'], [/^You move (.+)\.$/, 'Cargo', '$1'], [/^Bring or move (.+)\.$/, 'Bring or move', '$1'], [/^.*(must be refined).*$/, 'Materials', '$1'], [/^.*\(varies\) (\w+ Scrip).*$/, 'Bonus', '$1'], [/^Can reward a blueprint\.$/, 'Blueprint', 'possible'],
  [/^You have something to protect here.*$/, 'Goal', 'protect, not only kill'], [/^You can share it.*$/, 'With a party', 'pay is split'], [/^You can't share it.*$/, 'With a party', 'no'], [/^You fail if you become a criminal.*$/, 'Crime', 'fails it'], [/^([A-Z]{3,4}) means (.+)\.$/, '$1', '$2'], [/^After you finish it, (.+) go by.*$/, 'Comes again after', '$1'],
  [/^A blueprint exists for this$/, 'Blueprint', 'exists'], [/^You own the blueprint for this$/, 'Blueprint', 'you own it'], [/^(Crafting material for) (.+)$/, '$1', '$2'], [/^Found as loot$/, 'Found', 'as loot'],
];
const factsIn = (text, open) => FACTS.flatMap(([words, label, value, more], rank) => (words.test(text) ? { rank, label: text.replace(words, label), value: text.replace(words, (open && more) || value) } : []));
/** What these sentences say as labels and values, each label once, and the sentences that are no such thing. "Damage 12 a shot, 810 a minute" are two facts. */
function sorted(texts, open) {
  const [facts, others] = [[], []];
  for (const text of texts) {
    const parts = factsIn(text, open).length ? [text] : text.split(', ');
    if (!parts.some((part) => factsIn(part).length)) { others.push(text); continue; }
    for (const part of parts) { const found = factsIn(part, open); facts.push(...found); if (!found.length) others.push(part); }
  }
  const known = new Map();
  for (const { label, value } of facts.sort((a, b) => a.rank - b.rank)) known.set(label, [...new Set([...(known.get(label) ?? []), value])]);
  return { facts: [...known].map(([label, values]) => ({ label, value: values.join(', ').replace(/(?<=up|to|\d|×) /g, '\u00a0') })), others };
}
const FEW = 4;
/** Three or four stand side by side if there is room, or in pairs. Else each gets a line of its own. */
const table = (all, kind = 'first') => all.length > 0 && [h(`dl.${kind}`, { class: all.length < 3 ? '' : 'facts' }, all.slice(0, FEW).map((f) => h('div', h('dt', f.label), h('dd', joined(f.value))))), table(all.slice(FEW), 'more')];

const TITLED = /^(Keep it|Wikelo|Found as loot):? (.+)$/;
/** Cargo, gear, a ship: what it brings and where. What nobody is known to buy says so, and then what it costs. */
function thing(c, open, _, key) {
  const [ship, cargo] = [c.kind === 'ship', c.kind === 'commodity'];
  const [top, here] = [ship ? c.buy : c.sell[0], !ship && c.here];
  const stay = here && top && (same(top, here) || (here.price >= top.price && (!here.old || top.old))) && !full(here); // nobody pays more than the shop they are in
  const main = stay ? here : top;
  const next = ship ? [] : c.sell.filter((o) => o !== main && !same(o, here) && (stay || !here || full(here) || o.price > here.price)) // whoever stands in a shop only leaves it for more
    .sort((a, b) => full(a) - full(b)).slice(0, 2); // one that buys nothing now is no way out
  const usual = open && c.sells > 2 && c.usualSell;
  const titled = (words) => c.notes.map((t) => t.match(TITLED)).filter((t) => t && words.test(t[1])).map(([, word, text]) => group('note', word, null, h('p.say', text)));
  const { facts, others } = sorted(c.glance ?? [], open);
  const notes = sorted(open ? c.notes.filter((t) => !TITLED.test(t)) : [], open);
  const known = [...(usual && !next.length ? [{ label: 'Usual price', value: num(usual) }] : []), ...statsOf(c).map(([label, value]) => ({ label, value })), ...facts, ...(cargo ? [] : notes.facts)];
  const clear = c.line === 'Item' || c.name.toLowerCase().includes(c.line.toLowerCase()); // the name says already what it is
  const kind = c.illegal ? h('p.quiet', h('span.no', 'Illegal'), c.line && ` ${c.line[0].toLowerCase()}${c.line.slice(1)}`) : !clear && h('p.quiet', c.line);
  return [c.illegal && 'illegal', card(lookOf(c), [h('h1', joined(c.name)), kind, main ? best(ship ? 'BUY' : 'SELL', main, cargo ? 'aUEC per SCU' : 'aUEC', ship ? stock(main) : (open || full(main)) && takes(main)) : h('p.none', ship ? 'No shop is known to sell this' : 'No sell reports')],
    here && h('div.row.here', h('p.place', icon('here'), h('span', same(main, here) ? 'You are here' : 'Right here'), !same(main, here) && open && !full(here) && room(here) && h('small', room(here))), !same(main, here) && [age(here, room(here)), h('span.sum', num(here.price))]),
    c.risks?.length > 0 && h('section.risk', c.risks.map((t) => h('p.can.maybe', icon('warn'), t))),
    titled(/^Keep|^Wikelo/),
    c.piece && h('div.row.piece', h('span.quiet', 'One piece should bring about'), h('span.sum', num(Math.round(c.piece.worth)), h('span.unit', ' aUEC'))),
    next.length > 0 && (open || !stay) && group(stay ? 'next.spare' : 'next', 'NEXT BEST', usual && `usually ${num(usual)}`, next.map((o) => (open ? whole(o, room(o), main.price) : row(o, room(o), null, main.price)))),
    !ship && c.buy && group('cost', 'BUY', !cargo ? 'aUEC' : c.profit ? `profit ${num(c.profit)} per SCU` : 'aUEC per SCU', cargo && !open ? row(c.buy, stock(c.buy)) : whole(c.buy, stock(c.buy))),
    c.rent && group('cost', 'RENT', 'aUEC a day', whole(c.rent)),
    others.length > 0 && group('note', 'EFFECT', null, others.map((t) => h('p.say', t))),
    titled(/^Found/),
    table(open ? known : known.slice(0, FEW)), cargo && table(notes.facts, 'more'), notes.others.map((t) => h('p.quiet', t)), naming(key))];
}

const OWN = /^The game /; // words of the helper itself. All others are from the briefing, which is in the game as well
/** "About 170,000 to 479,500 aUEC" with the numbers large, and whether the player can take the job. */
function job(c, open, most, key) {
  const [, about, from, to, coin] = c.pay.match(PAY) ?? [];
  const word = about ? 'PAYS ABOUT' : 'PAYS';
  const [who, what] = c.line.split(', ');
  const { facts, others } = sorted(c.tips, open);
  const cut = c.tips.filter((t) => saysMore(t) && factsIn(t).some((f) => ['Bring', 'Containers'].includes(f.label)));
  const told = [...others.filter((t) => OWN.test(t)), ...cut, ...others.filter((t) => !OWN.test(t))];
  const why = besides(c);
  return [c.illegal && 'illegal', card('job', [h('h1', joined(c.name)), (c.illegal || c.line) && h('p.quiet', c.illegal && h('span.no', c.line ? 'Illegal, ' : 'Illegal'), what && who.toLowerCase().includes(what) ? who : c.line),
    to ? h('div.range', h('b', word), h('p.price', `${from} to ${to}`), h('span.unit', coin)) : from ? [head(word), h('p.price', from, h('span.unit', coin))] : h('p.none', c.pay),
    h('p.can', { class: c.warn?.state ?? c.can }, icon({ maybe: 'ask' }[c.warn?.state] ?? c.warn?.state ?? c.can), h('span', verdict(c).text)), why && h('p.near.miss', isGone(c) && !c.warn ? `Also: ${why}` : start(why))],
  table(open ? facts : facts.slice(0, FEW)), open && told.slice(0, most).map((t) => h('p.told', t)), naming(key))];
}

// Words of the helper itself. Of a list, the timers and a page only as many lines are drawn, `most`, as there is room for, and the others are counted
const andMore = (n) => n > 0 && `and ${n} more`;
function note({ name }) {
  const [first, ...more] = name.split(/(?<=[.!?]) /);
  return ['small', card('note', [h('h1', more.length ? first.replace(/\.$/, '') : first), more.length > 0 && h('p.quiet', more.join(' '))])];
}
const timer = ({ timers }, _, most) => ['small', card('timer', [timers.slice(0, most).map((t) => [h('h1', joined(t.text)), t.until && h('p.quiet', t.late ? `Time was up at ${when(t.until, now)}` : 'Time is up')]), timers.length > most && h('p.quiet.count', andMore(timers.length - most))])];

const NAMES = 4;
/** What the helper read off a page of the game and wrote down. */
function page({ ok, title, lines, unsure = [] }, _, most) {
  const all = lines.map((line) => (ok ? written(line) : [line]));
  const read = all.filter(([, value]) => value);
  return ['page', card('page', [h('h1', title), all.filter(([, value]) => !value).map(([t]) => h('p.quiet', t)), read.length > 0 && h('p.quiet', TAKE_BACK)],
    read.length > 0 && h('dl', read.slice(0, most).map(([name, value]) => h('div', h('dt', name), h('dd', value))), read.length > most && h('div', h('dt', andMore(read.length - most)))),
    unsure.length > 0 && h('section.ask', head('NOT SURE', `Set ${unsure.length > 1 ? 'them' : 'it'} by hand`), h('p', [unsure.slice(0, NAMES).join(', '), andMore(unsure.length - NAMES)].filter(Boolean).join(' '))))];
}

/** Everything known that is on the screen: the names on the left, what they bring on the right. A single thing there is not what the mouse is on, or it would have a card of its own. */
function list({ rows, more = 0 }, _, most) {
  const all = (test) => rows.every(test);
  const cargo = all((c) => c.kind === 'commodity');
  const jobs = all((c) => c.pay);
  const priced = rows.filter(hasNumber); // the word at the top is about numbers, and only these have one
  const word = priced.length > 0 && (priced.every((c) => c.pay) ? 'PAYS' : priced.every((c) => !c.pay && !c.sell.length) ? 'BUY' : 'SELL');
  const other = (what) => what !== word && h('b', `${what} `); // a number that is not what the word at the top says
  const line = (c) => {
    const o = c.sell?.[0] ?? c.buy;
    const name = h('h2', c.name, c.kind === 'commodity' && !cargo && h('span.unit', ' per SCU'), c.illegal && h('span.unit.no', ' Illegal'), c.risks?.length > 0 && h('span.unit.maybe', ' Risky'));
    if (c.pay) {
      const [, about, from, to, coin] = c.pay.match(PAY) ?? [];
      return h('li', name, h('span.sum', from && [other('PAYS'), about && h('small', 'about '), from]), h('p.can', { class: c.warn?.state ?? c.can }, brief(c)), h('span.quiet', from ? [to && `to ${to}`, coin !== 'aUEC' && coin].filter(Boolean).join(' ') : 'not listed'));
    }
    if (!o) return h('li', name, h('span'), h('p.quiet', c.kind === 'ship' ? 'No shop known' : 'No sell reports'));
    const at = place(o, where(o).name, where(o).far);
    if (o !== c.buy) return h('li', name, h('span.sum', num(o.price)), at, age(o, room(o)));
    if (c.kind === 'ship') return h('li', name, h('span.sum', other('BUY'), num(o.price)), at, age(o, stock(o)));
    at.append(', ', age(o, stock(o)));
    return h('li', name, h('span.sum', other('BUY'), num(o.price)), at, h('span.quiet', 'no sell reports'));
  };
  const [title, below] = rows.length === 1 ? ['Not where you point,', 'but on the screen:'] : ['On your screen', jobs ? 'What each job pays' : word && 'Best place for each'];
  const left = more + Math.max(0, rows.length - most);
  return ['list', [h('div', h('h1', title), h('b', word), h('p.quiet', below), h('span.quiet', word && (cargo ? 'aUEC per SCU' : 'aUEC'))), h('ul', rows.slice(0, most).map(line)), left > 0 && h('p.quiet.count', andMore(left))]];
}

const lines = (el) => Math.round(el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight));
const long = (el) => (el.matches('h1, .wraps') ? lines(el) > 2 : el.scrollWidth > el.clientWidth);
const WAYS = ['narrow', 'tight', 'wraps', 'wraps narrow', 'wraps tight'];
/** What is too long for its line gets narrower letters, then the narrowest there are, and only then a second line. Names have two lines from the start, and numbers never. */
function squeeze(el) {
  for (const way of el.matches('h1, .price, .sum, .age') ? WAYS.slice(0, 2) : WAYS) {
    if (!long(el)) return;
    el.classList.remove('narrow', 'tight', 'wraps');
    el.classList.add(...way.split(' '));
  }
}
/** What is too long for its line, and then what is too high for the card. That first moves closer together. */
function fit(root) {
  for (const el of root.querySelectorAll('h1, h2, .price, .place > span, li > .place, li > .can, li > .quiet, .near:not(.miss), .sum, .age')) squeeze(el);
  for (const el of root.querySelectorAll('.facts')) {
    for (const way of ['narrow', 'pairs']) if (long(el)) { el.classList.remove('narrow'); el.classList.add(way); }
    if (long(el)) el.classList.remove('facts', 'pairs');
  }
  root.classList.toggle('dense', root.offsetHeight > HIGH);
}
// What a card can do without, what counts least first. Never the price at the top, what is here, where to buy it, a risk or the key. `spare` are the places for somebody who already stands in the best shop
const LEAST = ['.next .near', '.more > div', '.next .row:nth-child(n + 3)', '.spare', '.rest .near', 'dl > div', '.next', '.note'];

const KINDS = { note, timer, page, list, mission: job };
const LINES = { list: 7, timer: 7, page: 9, mission: 4 };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const shown = new WeakMap(); // what a root shows, so that slower facts about the same thing come in without a flash
/**
 * Fills `root` with any card. At rest it says what a glance can take in; `full`, or `stays` on a card the key asked for, says the rest as well.
 * `hint` is that key in words, like "Ctrl + Alt + K", if the card shall name it. For pictures it can stand `still` and be drawn at another time, `now`.
 */
export function draw(root, card, { now: at = Date.now(), hint = null, full: open = !!card.stays, still = false } = {}) {
  now = at;
  const put = (open, key) => {
    let most = LINES[card.kind] ?? 0;
    do {
      const [is, parts] = (KINDS[card.kind] ?? thing)(card, open, most, key);
      root.className = ['panel', is].filter(Boolean).join(' ');
      set(root, parts);
      fit(root);
    } while (root.offsetHeight > HIGH && --most >= (card.kind === 'mission' ? 0 : 1));
    makeRoom(root, LEAST, () => root.offsetHeight > HIGH);
    return root.textContent;
  };
  const more = hint && !open && put(true) !== put(false);
  put(open, more && hint);
  const id = card.id ?? card.name ?? card.title ?? card.kind;
  if (!still && !calm() && shown.get(root) !== id) root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
  shown.set(root, id);
  return root;
}
