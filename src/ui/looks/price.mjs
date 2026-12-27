import { h, set } from '../lib/dom.mjs';
import { num, when } from '../lib/format.mjs';
import { systemMark, spot, room, stock } from '../lib/price.mjs';
import { aged, since, joined, takes, isGone, besides, verdict, brief, saysMore, hasNumber, statsOf, written, TAKE_BACK } from './words.mjs';
import { makeRoom } from './room.mjs';

// --- Our own little pictures: thin lines in a field of 24 by 24 ---
const RING = 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z';
const ICONS = {
  crate: 'M12 3.5l7.5 4v9l-7.5 4-7.5-4v-9z M4.5 7.5l7.5 4 7.5-4 M12 11.5v9 M8.25 5.5l7.5 4v3.25',
  gun: 'M3 19.5h13 M5.5 19.5V17a4 4 0 0 1 8 0v2.5 M10.8 13.2L16 8 M13.3 15.7l5.2-5.2 M14.75 6.75l5 5 1.5-1.5-5-5z',
  rifle: 'M2 9.5V15h3.75L8 12.25h1.75L11.5 18h3.25L13 12.25h4.5V9.5z M17.5 10.75H22 M8.5 9.5V7h5v2.5',
  helmet: 'M12 3.5A7.5 7.5 0 0 0 4.5 11v4.5L8 20.5h8l3.5-5V11A7.5 7.5 0 0 0 12 3.5z M7.5 10.5h9v3l-2 2h-5l-2-2z',
  armor: 'M8.5 4L5 5.5v5L6.5 12v5.5l5.5 3 5.5-3V12l1.5-1.5v-5L15.5 4 14 6.5h-4z M6.5 12l5.5 2.5 5.5-2.5 M12 14.5v6',
  clothes: 'M8.5 4l-5 3L5 11.5l2.5-1V20h9v-9.5l2.5 1L20.5 7l-5-3a3.7 3.7 0 0 1-7 0z',
  food: 'M10 3.5h4 M10.5 3.5V7L8 10v10.5h8V10l-2.5-3V3.5 M8 13h8 M8 17h8',
  medicine: 'M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z',
  paint: 'M4.5 4H16v5H4.5z M16 6.5h3.5v5H11v3 M9.5 14.5h3v6h-3z',
  part: 'M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  ship: 'M12 2.5l2.5 6v4l6 4.5v2.5l-6-1.5-1 3h-3l-1-3-6 1.5V17l6-4.5v-4z M12 8.5V12',
  job: 'M3.5 8h17v11.5h-17z M9 8V5h6v3 M3.5 13h7 M13.5 13h7 M10.5 11.5h3v3h-3z',
  timer: 'M12 6a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z M12 9.5v4l2.5 2 M10 3h4 M12 3v3',
  page: 'M4 8V4h4 M16 4h4v4 M20 16v4h-4 M8 20H4v-4 M8 9h8 M8 12h8 M8 15h5',
  list: 'M4 4.75h2.5v2.5H4z M4 10.75h2.5v2.5H4z M4 16.75h2.5v2.5H4z M10 6h10 M10 12h10 M10 18h10',
  thing: 'M4.5 4.5h7L20 13l-7 7-8.5-8.5z M8.5 8.5v.1',
  pin: 'M12 21c4.5-4.8 6.8-8.3 6.8-11.2a6.8 6.8 0 1 0-13.6 0C5.2 12.7 7.5 16.2 12 21z M12 7.5a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6z',
  note: `${RING} M12 11.25V16 M12 8v.1`,
  yes: `${RING} M8.25 12.25L10.75 14.75l5-5.25`,
  ask: `${RING} M9.75 9.75a2.3 2.3 0 1 1 3.6 1.9c-.9.6-1.35 1.05-1.35 2 M12 16.4v.1`,
  no: `${RING} M9.25 9.25l5.5 5.5 M14.75 9.25l-5.5 5.5`,
};
ICONS.likely = ICONS.yes;
const SVG = 'http://www.w3.org/2000/svg';
function icon(name) {
  const [svg, path] = ['svg', 'path'].map((tag) => document.createElementNS(SVG, tag));
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}
const KINDS = { commodity: 'crate', ship: 'ship', mission: 'job' };
const WORDS = [
  [/^(ship gun|turret|missile|bomb)/i, 'gun'], [/^(personal weapon|weapon attachment|gadget|knife|grenade|magazine)/i, 'rifle'], [/^helmet/i, 'helmet'], [/armor|undersuit|backpack/i, 'armor'],
  [/^(jacket|shirt|legwear|footwear|hat|gloves)/i, 'clothes'], [/paint/i, 'paint'], [/^(food|drink)/i, 'food'], [/^(medical|consumable)/i, 'medicine'],
  [/^(shield|power|cooler|quantum|radar|life|mining|salvage|scraper|tractor|flight|jump|external|docking|emp|ship module)/i, 'part'],
];
const pictureOf = (c) => KINDS[c.kind] ?? WORDS.find(([words]) => words.test(c.line ?? ''))?.[1] ?? 'thing';

// --- Words ---
let now = 0; // when the card is drawn: the ages count from there
/** How old a report is. A `word` that speaks against the place stands before it: "full 3 days ago". */
const age = (o, word) => h('small.age', { class: o.old || word ? 'warn' : '' }, word === 'full' ? since(word, o, now) : [word && `${word} `, aged(o, now)]);
const list = (...parts) => parts.filter(Boolean).flatMap((x, i) => (i ? [', ', x] : [x]));
const start = (s) => s.replace(/^./, (c) => c.toUpperCase());
const small = (...text) => h('small', text);
/** "Full" and "sold out" change what to do, so they stand out. */
const told = (text) => (/^(full|sold out)/.test(text ?? '') ? h('span.warn', text) : text);
const isFull = (o) => !!room(o)?.startsWith('full');
const shut = (o) => isFull(o) && 'full';
/** "ARC-L4 Faint Glen Station, ArcCorp": what to look for, what it is near, and `far`, another star system in words, because a flight there is long. Nothing is said twice. */
function where(o) {
  const { place, counter } = spot(o);
  const [, at, near] = place.match(/^(.+), (.+)$/) ?? [null, place, ''];
  const own = near.includes(o.system); // "Pyro IV" says it already
  return { at, near: !own && !counter?.includes(near) && near, counter, far: o.system && !at.includes(o.system) && (o.system !== 'Stanton' || !near) && (own ? near : o.system) };
}
const briefly = (place) => place.replace(/^([A-Z]{3}-L\d .+) Station$/, '$1').replace(/ Research(?= Outpost$)/, '');

/** The helper's own sentences, as a label and its value. What a briefing says stays a sentence. */
const ROWS = [
  [/^Damage (\S+) a shot( with all \d+ pellets)?( when fully charged)?$/, 'Damage a shot', '$1$2$3'], [/^(\S+) a minute$/, 'Shots a minute', '$1'], [/^(\S+) damage a second$/, 'Damage a second', '$1'],
  [/^(\S+) in the magazine$/, 'Magazine', '$1'], [/^Takes away (\S+) of the damage$/, 'Damage taken away', '$1'], [/^(\S+ to \S+ °C)$/, 'Temperature', '$1'], [/^Stores (.+)$/, 'Holds', '$1'],
  [/^Fits (.+) torso armor( only)?$/, 'Fits torso armor', '$1$2'], [/^(?:Fills )?(hunger|thirst) by (\S+)$/, 'Fills $1', '$2'], [/^raises the blood drug level by (\S+)$/i, 'Blood drug level', '+$1'],
  [/^You fight on foot here\.$/, 'Fights', 'on foot'], [/^You fight in a ship and on foot here\.$/, 'Fights', 'in a ship and on foot'], [/^Expect (.+?) ships? to appear.*$/, 'Ships that appear', '$1'],
  [/^You can share it.*$/, 'With your party', 'yes, pay is split'], [/^You can't share it.*$/, 'With your party', 'no'], [/^You fail if you become a criminal.*$/, 'Crime during the job', 'you fail'],
  [/^Can reward a blueprint\.$/, 'Blueprint', 'possible reward'], [/^After you finish it, (.+) go by.*$/, 'Comes again after', '$1'],
  [/^You have something to protect here.*$/, 'Goal', 'protect, not only kill'], [/^The game fills in the name of this job.*$/, 'Name in your mobiGlas', 'differs'], [/^.*\(varies\) (\w+ Scrip).*$/, 'Bonus', '$1'],
  [/^Involves (.+)\.$/, 'Involves', '$1'], [/^You move (.+)\.$/, 'Move', '$1'], [/^Bring or move (.+)\.$/, 'Bring or move', '$1'], [/^([A-Z]{3,4}) means (.+)\.$/, '$1', '$2'],
  [/^A blueprint exists for this$/, 'Blueprint', 'exists'], [/^You own the blueprint for this$/, 'Blueprint', 'you own it'],
  [/^(.+?): (.+)$/, '$1', '$2'],
];
const LINE = 48; // letters
function rowOf(text) {
  const [pattern, ...parts] = ROWS.find(([words]) => words.test(text)) ?? [];
  const row = parts.map((x) => text.replace(pattern, x));
  return row.length && row.join(' ').length <= LINE ? row : [text];
}
/** "Damage 12 a shot, 810 a minute" are two facts. What is none stays one sentence, because "Stronger muscles, hungry later for 8 min" are both over then. */
function rowsOf(text) {
  const whole = rowOf(text);
  if (whole[1]) return [whole];
  const parts = text.split(', ').map((x) => rowOf(x));
  const rest = parts.filter((r) => !r[1]).join(', ');
  return [...(rest ? [[rest]] : []), ...parts.filter((r) => r[1])];
}
/** What a briefing asks the player to bring: "you'll need a ship that can hold 8 SCU containers and a handheld tractor beam". */
function toBring(text) {
  const [beam] = text.match(/((handheld|heavy-duty) )?tractor beam/) ?? [];
  const size = text.match(/(?<![\d.])(\d+ SCU)(?: \w+)? (?:containers?|box)\b|containers? (?:up to )?(\d+ SCU)|(\d+ SCU) or smaller/)?.slice(1).find(Boolean);
  return [beam && ['Bring', beam], size && ['Containers', `${/up to|smaller|largest/.test(text) ? 'up to ' : ''}${size}`]].filter(Boolean);
}

// --- Parts of a card. On the left what and where, on the right how much and how old ---
const head = (picture, name, ...under) => h('header', h('div', h('h1', joined(name)), under), h('i.tile', icon(picture)));
/** What kind of thing it is, unless its name says so. */
function kind({ name, line, illegal, risks }) {
  const text = line && line !== 'Item' && !name.toLowerCase().includes(line.toLowerCase()) && start(line);
  return (text || illegal || risks?.length > 0) && h('p.kind', text && h('span', text), illegal && h('span.chip.bad', 'Illegal'), risks?.length > 0 && h('span.chip.warn', 'Risky'));
}
const title = (name, side) => h('h2', h('span', name), side);
const box = (name, side, ...rows) => h('section.box', title(name, side), rows);
const none = (text) => h('section.strong', h('p.pay.none', h('b', text)));
const nobody = (c) => (c.kind === 'ship' ? 'No shop is known to sell this' : 'No sell reports');
const andMore = (n) => n > 0 && small(`and ${n} more`);

/** A place on two lines. With `unit` its price stands beside it. */
function place(o, more, unit) {
  const { at, near, far, counter } = where(o);
  return h('div.at', systemMark(o.system), h('p', at), unit != null && h('b', num(o.price)), small(list(near, far, counter, more)), unit && small(unit));
}
/** The one strong line: how much, and where. */
const strong = (name, o, unit, more, usual) => h('section.strong', title(name, age(o)), h('p.pay', h('b', num(o.price)), h('span', usual && small(`usually ${num(usual)}`), small(unit))), place(o, more));
/** Places on one line each. How old the price of a single one is stands in the heading. One that pays more than the `top` stands down here because its report is old. */
function places(name, all, top = Infinity) {
  const since = (o) => age(o, shut(o) || (o.old && o.price > top && 'but'));
  const row = (o) => { const { at, near, far } = where(o); return h('li', systemMark(o.system), h('p', briefly(at), far ? h('span.far', far) : near && h('span', near)), all.length > 1 && since(o), h('b', num(o.price))); };
  return box(name, all.length === 1 && since(all[0]), h('ul.places', all.map(row)));
}

const SHORT = 19; // letters: facts shorter than this stand side by side
/** What counts most comes first. A short one stands beside the next short one. */
function facts(rows) {
  const short = rows.filter((r) => r.join('').length < SHORT);
  return rows.length > 0 && box('Facts', null, h('dl.facts', rows.map((r) => h('div', { class: short.length > 1 && short.includes(r) ? '' : 'wide' }, h('dt', start(r[0])), h('dd', r[1])))));
}
const notes = (all) => all.length > 0 && h('ul.notes', all);

const unitOf = (c) => (c.kind === 'commodity' ? 'aUEC per SCU' : 'aUEC');
/** What it costs. That is money to pay, so it has no box and a quiet number. */
const buying = (c, open) => h('section.cost', title('Buy', age(c.buy)), place(c.buy, (open || stock(c.buy) === 'sold out') && told(stock(c.buy)), c.sell.length ? '' : unitOf(c)), open && c.profit && h('div.row', h('span', 'Profit per SCU'), h('b', num(c.profit))));

function selling(c, open, keep) {
  const { here, sell: [best] } = c;
  if (!best) return [none(nobody(c)), keep, c.buy && buying(c, open)];
  const isHere = here && (here.terminalId === best.terminalId || (here.price >= best.price && (!here.old || best.old) && !isFull(here))); // nobody pays more than this place
  const o = isHere ? here : best;
  const others = c.sell.filter((x) => x.terminalId !== o.terminalId && x.terminalId !== here?.terminalId)
    .filter((x) => isHere || !here || isFull(here) || x.price > here.price) // whoever stands in a shop that buys it only leaves for more
    .sort((a, b) => isFull(a) - isFull(b)); // one that buys nothing now is no way out
  const stuck = isFull(o) && (!here || isFull(here)); // nobody named so far takes it now
  const top = strong(isHere ? (isFull(o) ? 'You are here' : 'Sell right here') : 'Sell', o, unitOf(c), (open || isFull(o)) && told(takes(o)), open && c.usualSell !== o.price && c.usualSell);
  if (isHere && !isFull(o)) top.classList.add('is-here');
  return [
    top,
    here && !isHere && h('section.here', icon('pin'), title('Right here'), small(list(open && !isFull(here) && room(here), age(here, shut(here)))), h('b', num(here.price))),
    c.piece && h('section.box.row', title('One piece'), h('b', small('should bring about '), num(Math.round(c.piece.worth)), small(' aUEC'))),
    keep,
    others.length > 0 && (open || stuck || !(here || keep.length)) && places('Next best', others.slice(0, open ? 2 : 1), o.price),
    open && c.buy && buying(c, open),
  ];
}
const costing = (c, open, keep) => [
  c.buy ? strong('Buy', c.buy, 'aUEC', told(stock(c.buy))) : none(nobody(c)),
  keep,
  c.rent && (open ? box('Rent for a day', age(c.rent), place(c.rent, null, '')) : places('Rent for a day', [c.rent])),
];

/** A reason not to sell it. */
function kept(note) {
  const [, goal, amount, trade, more] = note.match(/^Keep it for the goal "(.+)"$|^Wikelo wants ([\d,]+(?: SCU)?) for (.+?)(?:, and in (\d+ more trades?))?$/) ?? [];
  if (goal) return h('section.box.keep', title('Keep it for the goal'), h('p', `"${goal}"`));
  return trade && h('section.box.keep', title(`Wikelo wants ${amount} for`, more && small(`and ${more}`)), h('p', trade));
}
const LOOT = /^Found as loot: /;
function thing(c, open) {
  const keep = c.notes.map(kept).filter(Boolean);
  const loot = c.notes.find((n) => LOOT.test(n));
  const others = c.notes.filter((n) => !LOOT.test(n) && !kept(n)).map((n) => rowOf(n));
  return [
    head(pictureOf(c), c.name, kind(c)),
    (c.kind === 'ship' ? costing : selling)(c, open, open ? keep : keep.slice(0, 1)),
    loot && (open || !(c.sell.length || c.buy)) && h('section.box.loot', title('Found as loot'), h('p', start(loot.replace(LOOT, '')))),
    open && facts([...statsOf(c), ...(c.glance ?? []).flatMap(rowsOf), ...others.filter((r) => r[1])]),
    open && notes([...c.risks.map((n) => h('li.warn', n)), ...others.filter((r) => !r[1]).map(([n]) => h('li', n))]),
  ];
}

/** What the player has to do or to look out for. The rest of a briefing is a story. */
const ADVICE = /\b(must|bring|deliver|your priority|recommend(ed)?|advised|critical|danger(ous)?|backup|protect(ing|ion)?|you(['’]ll)?( will)?( also)? need)\b/i;
function job(c, open) {
  const pay = c.pay.replace(/^About /, '').split(/(\d[\d,.]*)/).filter((x) => x.trim());
  const said = c.tips.map((t) => rowOf(t));
  const rows = [...c.tips.flatMap(toBring), ...said.filter((r) => r[1])];
  const why = besides(c);
  const rest = said.filter(([t, value]) => !value && (!toBring(t).length || saysMore(t))).map(([t]) => t).sort((a, b) => ADVICE.test(b) - ADVICE.test(a));
  return [
    head('job', c.name, kind(c)),
    /\d/.test(c.pay) ? h('section.strong', title(c.pay.startsWith('About') ? 'Pays about' : 'Pays'), h('p.pay', { class: pay.length > 2 ? 'range' : '' }, pay.map((x) => h(/\d/.test(x) ? 'b' : 'small', x.trim())))) : none(c.pay),
    h('section.box.can', { class: c.warn?.state ?? c.can }, icon({ maybe: 'ask' }[c.warn?.state] ?? c.warn?.state ?? c.can), h('p', verdict(c).text), why && small(isGone(c) && !c.warn ? `Also: ${why}` : start(why))),
    open && facts(rows.filter((r, i) => rows.findIndex((x) => x.join() === r.join()) === i)), // often said twice
    open && notes(rest.map((t) => h('li', t))),
  ];
}

// Of these three only so many lines are drawn as there is room for, `most`, and the others are counted.
const LINES = { list: 7, timer: 7, page: 6 };
/** Everything known that is on the screen, and the best place for each. The helper has left out `more` already. A single thing there is not what the mouse is on, or it would have a card of its own. */
function found({ rows, more = 0 }, _, most) {
  const all = (kind) => rows.every((c) => c.kind === kind);
  const one = rows.length === 1;
  const spots = one ? 'Best place' : 'Best places';
  const line = (name, number, below, side) => h('li', h('div', name, number), h('div', small(below), side && small(side)));
  const row = (c) => {
    const name = h('p', c.name, c.illegal && h('span.chip.bad', 'Illegal'), c.risks?.length > 0 && h('span.chip.warn', 'Risky'));
    if (c.kind === 'mission') {
      const [, about, sum, unit] = c.pay.match(/^(About )?([\d,]+(?: to [\d,]+)?) (.+)$/) ?? [];
      return line(name, sum && h('b', about && small('about '), sum), h('span', { class: `may ${c.warn?.state ?? c.can}` }, brief(c)), !sum ? c.pay : unit === 'aUEC' ? 'pay' : unit);
    }
    const [best] = c.sell;
    const o = best ?? c.buy;
    if (!o) return line(name, null, nobody(c));
    const at = [systemMark(o.system), list(briefly(where(o).at), where(o).far)];
    const per = !all('commodity') && c.kind === 'commodity' && 'per SCU';
    if (best) return line(name, h('b', num(o.price)), at, list(per, age(o, shut(o))));
    const cost = h('b.costs', small('to buy '), num(o.price));
    return c.kind === 'ship' ? line(name, cost, at, age(o)) : line(name, cost, list(at, stock(o) === 'sold out' && told('sold out'), age(o)), list(per, 'no sell reports'));
  };
  return [
    head('list', one ? 'Not where you point, but on the screen:' : 'On your screen', rows.some(hasNumber) && h('p.kind', all('commodity') ? `${spots} to sell, aUEC per SCU` : all('mission') ? 'Pay in aUEC' : `${spots}, in aUEC`)),
    h('section.box', h('ul.rows', rows.slice(0, most).map(row)), andMore(more + Math.max(0, rows.length - most))),
  ];
}

/** What the helper read off a page of the game and wrote down. */
function page({ ok, title: name, lines, unsure = [] }, _, most) {
  const all = lines.map((l) => (ok ? written(l) : [l]));
  const rows = all.filter((r) => r[1]);
  const change = (value) => { const [after, before] = value.split(', was '); return before ? [`${after}, `, small(`was ${before}`)] : after; };
  return [
    head('page', name, all.filter((r) => !r[1]).map(([text]) => h('p.kind', text.replaceAll(' + ', '\u00a0+\u00a0')))), // keys stay on one line
    rows.length > 0 && box('Written down', andMore(rows.length - most), h('dl', rows.slice(0, most).map(([label, value]) => h('div.wide', h('dt', label), h('dd', change(value)))))),
    unsure.length > 0 && h('section.box.unsure', title('Not sure', small(`Set ${unsure.length > 1 ? 'them' : 'it'} by hand`)), h('p', `${unsure.slice(0, 4).join(', ')}${unsure.length > 4 ? ` and ${unsure.length - 4} more` : ''}`)),
    rows.length > 0 && notes([h('li', TAKE_BACK)]),
  ];
}

/** What is ready now, and what the game has to say beside it. */
function timer({ timers: [first, ...more] }, _, most) {
  const up = (t) => t.until && h('p.kind', t.late ? `Time was up at ${when(t.until, now)}` : 'Time is up');
  const shown = more.slice(0, most - 1);
  return [head('timer', first.text, up(first)), more.length > 0 && box('Also', andMore(more.length - shown.length), h('ul.also', shown.map((t) => h('li', h('p', t.text), up(t)))))];
}

/** The first sentence says it, the others explain it. */
function note({ name }) {
  const [first, ...rest] = name.split(/(?<=\.) /);
  return head('note', first.replace(/\.$/, ''), rest.length > 0 && h('p.kind', rest.join(' ')));
}

const WAYS = { mission: job, list: found, note, timer, page };

/** For the first few times: the real key for the rest. */
const naming = (key) => h('div.hint', key.split(' + ').map((x) => h('kbd', x)), small('shows more'));

const MOST = 399; // higher than this it must not be: it covers the game. 400 would do, but what is measured here is rounded
// What goes first where there is too much. Dangers and reasons to keep it go last.
const LEAST = ['.notes li:not(.warn, .facts, :first-child)', '.places li + li', '.notes li:not(.warn, .facts)', '.facts > div', '.facts', 'section:has(> .places)', '.cost > .row', '.loot', '.keep + .keep', '.cost', '.notes li + li', '.keep', '.notes li'];
const lines = (el) => Math.round(el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight) + 0.4);
const over = (root) => root.offsetHeight > MOST;
/** What is too long for its line loses what stands beside it, then gets narrower letters. A card with too much moves closer together, writes its table as one small line, then loses what matters least. */
function fit(root, least) {
  for (const p of root.querySelectorAll('.places p')) if (lines(p) > 1) p.querySelector('span:not(.far)')?.remove();
  for (const way of ['narrow', 'tight']) for (const el of root.querySelectorAll('h1, dd, .at > p, .places p, .rows p, .rows small, .here small')) if (lines(el) > (el.localName === 'h1' ? 2 : 1)) el.classList.add(way);
  root.classList.toggle('dense', over(root));
  const table = root.querySelector('.box:has(> .facts)');
  if (table && over(root) && !root.matches('.mission')) table.replaceWith(notes([h('li.facts', [...table.querySelectorAll('.facts > div')].map((x) => [...x.children].map((y) => y.textContent).join(' ').trim().replace(/\.$/, '')).join(', '))]));
  makeRoom(root, least, () => over(root));
  root.classList.remove('dense'); // perhaps there is room again
  root.classList.toggle('dense', over(root));
  // A short message is only as wide as its words.
  const words = root.querySelector('header:only-child > div');
  if (words) words.style.width = `${Math.ceil(Math.max(...[...words.children].map((el) => { const all = document.createRange(); all.selectNodeContents(el); return all.getBoundingClientRect().width; })))}px`;
}

let last = null;
/**
 * Fills `root` with a card. At rest it says what a glance can take in. When the key asked for it, or with `full`, it says the rest as well.
 * `hint` is that key in words, like "Ctrl + Alt + K", if the card shall name it. Drawn again a card does not appear anew. For pictures it can also stand `still`, and be drawn at another time, `now`.
 */
export function draw(root, card, { now: at = Date.now(), hint = null, full = !!card.stays, still = false } = {}) {
  now = at;
  const parts = (open, most) => (WAYS[card.kind] ?? thing)(card, open, most);
  const [few, all] = [false, true].map((open) => h('div', parts(open)).textContent);
  root.className = `card ${card.kind}${card.illegal ? ' illegal' : ''}${card.ok === false ? ' not' : ''}`;
  let most = LINES[card.kind];
  do {
    set(root, parts(full, most), !full && few !== all && hint && naming(hint));
    fit(root, most ? [] : LEAST);
  } while (--most > 0 && over(root));
  if (!still && (!card.id || card.id !== last) && !matchMedia('(prefers-reduced-motion: reduce)').matches) root.animate({ opacity: [0, 1] }, { duration: 120, easing: 'ease-out' });
  last = card.id;
  return root;
}
