'use strict';
// The look "Card with a drawing", drawn without a browser: what only this one does, and all that it can say. What every look has to say is in gamepages.test.js, and npm run check:panel draws every card in the real page.
const { test, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const LOOKS = path.join(__dirname, '..', 'src', 'ui', 'looks');

// --- As much of a browser as this look asks for ---
/** Cuts at a sign that stands outside of brackets. */
function cut(text, sign) {
  const parts = [''];
  let deep = 0;
  for (const c of text) {
    if (c === '(') deep++; else if (c === ')') deep--;
    if (c === sign && !deep) parts.push(''); else parts[parts.length - 1] += c;
  }
  return parts.map((p) => p.trim()).filter(Boolean);
}
const PIECES = /^[\w-]+|\.[\w-]+|:[\w-]+(?:\((?:[^()]|\([^()]*\))*\))?/g;
const STATES = { is: (el, inner) => el.matches(inner), not: (el, inner) => !el.matches(inner), 'first-child': (el) => el.parentNode.children[0] === el, 'last-child': (el) => el.parentNode.children.at(-1) === el, 'only-child': (el) => el.parentNode.children.length === 1, 'nth-child': (el, n) => el.parentNode.children.indexOf(el) + 1 >= Number(/^n \+ (\d+)$/.exec(n)[1]) };
function isPiece(el, piece) {
  if (piece[0] === '.') return el.classList.contains(piece.slice(1));
  if (piece[0] !== ':') return el.localName === piece;
  const [, name, inner] = /^:([\w-]+)(?:\((.*)\))?$/.exec(piece);
  return STATES[name](el, inner);
}
/** Goes up from the last step of a selector to its first. */
function chain(el, steps) {
  const [rest, last] = [steps.slice(0, -1), steps.at(-1)];
  if (!last.match(PIECES).every((p) => isPiece(el, p))) return false;
  if (!rest.length) return true;
  if (rest.at(-1) === '>') return !!el.parentNode && chain(el.parentNode, rest.slice(0, -1));
  for (let up = el.parentNode; up; up = up.parentNode) if (chain(up, rest)) return true;
  return false;
}
class Node {
  parentNode = null;
  remove() { const all = this.parentNode?.childNodes; all?.splice(all.indexOf(this), 1); this.parentNode = null; }
}
class Words extends Node { constructor(text) { super(); this.textContent = text; } }
class Element extends Node {
  childNodes = []; attributes = new Map(); styled = [];
  style = new Proxy({}, { set: (_, name) => this.styled.push(name), get: (_, name) => (name === 'setProperty' ? (what) => this.styled.push(what) : '') });
  constructor(name) { super(); this.localName = name; }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  removeAttribute(name) { this.attributes.delete(name); }
  get className() { return this.getAttribute('class') ?? ''; }
  set className(value) { this.setAttribute('class', value); }
  get classList() {
    const all = () => this.className.split(/\s+/).filter(Boolean);
    const put = (names, on) => { this.className = [...all().filter((x) => !names.includes(x)), ...(on ? names : [])].join(' '); };
    return { contains: (name) => all().includes(name), add: (...names) => put(names, true), remove: (...names) => put(names, false), toggle: (name, on = !all().includes(name)) => put([name], on) };
  }
  get children() { return this.childNodes.filter((n) => n instanceof Element); }
  get childElementCount() { return this.children.length; }
  get lastElementChild() { return this.children.at(-1) ?? null; }
  get parentElement() { return this.parentNode; }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  append(...nodes) { for (const n of nodes) { const node = n instanceof Node ? n : new Words(String(n)); node.remove(); node.parentNode = this; this.childNodes.push(node); } }
  insertBefore(node, next) { node.remove(); node.parentNode = this; this.childNodes.splice(next ? this.childNodes.indexOf(next) : this.childNodes.length, 0, node); }
  replaceChildren(...nodes) { for (const n of [...this.childNodes]) n.remove(); this.append(...nodes); }
  contains(node) { for (let n = node; n; n = n.parentNode) if (n === this) return true; return false; }
  matches(selector) { return cut(selector, ',').some((one) => chain(this, cut(one.replace(/\s*>\s*/g, ' > '), ' '))); }
  closest(selector) { return this.matches(selector) ? this : this.parentNode?.closest(selector) ?? null; }
  querySelectorAll(selector) { const all = (el) => el.children.flatMap((x) => [x, ...all(x)]); return all(this).filter((x) => x.matches(selector)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  animate(steps, how) { moves.push([this, steps, how]); }
  // Nothing is laid out here. A test says how high and how wide things are, if it asks for that.
  get offsetHeight() { return high(this); }
  get clientWidth() { return 100; }
  get scrollWidth() { return wide(this); }
}
const LINE = 16;
let moves; let high; let wide; let calm;
beforeEach(() => { moves = []; high = () => LINE; wide = () => 100; calm = false; });
Object.assign(globalThis, {
  Node, document: { activeElement: null, createElement: (name) => new Element(name), createElementNS: (_, name) => new Element(name) },
  getComputedStyle: () => ({ lineHeight: `${LINE}px` }), matchMedia: () => ({ get matches() { return calm; } }),
});

let draw; let PICTURES;
before(async () => {
  ({ draw } = await import(pathToFileURL(path.join(LOOKS, 'drawing.mjs'))));
  ({ PICTURES } = await import(pathToFileURL(path.join(LOOKS, 'pictures.mjs'))));
});

/** Everything that is written there, a blank between its parts. */
const words = (el) => el.childNodes.map((n) => (n instanceof Element ? words(n) : n.textContent)).join(' ').replace(/\s+/g, ' ').replace(/ (?=[,.:])/g, '').trim();
const paint = (card, how = {}) => draw(new Element('main'), card, { now: NOW, still: true, ...how });
const said = (card, how) => words(paint(card, how));
const all = (selector, el) => el.querySelectorAll(selector).map(words);
const times = (text, what) => text.match(what)?.length ?? 0;

// --- Cards ---
const NOW = new Date(2026, 11, 23, 22).getTime();
const DAY = 86400000;
const KEY = 'Ctrl + Alt + K';
const CALLED = { stays: 12000 }; // a card that the key asked for
const offer = (price, place, more = {}) => ({ price, place, shop: 'Admin', system: 'Stanton', terminalId: price, updatedAt: NOW - 2 * DAY, old: false, stockCode: 3, demand: price % 100, stock: null, ...more });
const NONE = { illegal: false, sell: [], sells: 0, offers: [], usualSell: null, here: null, piece: null, buy: null, rent: null, profit: null, glance: [], stats: [], risks: [], notes: [] };
const CARGO = {
  ...NONE, id: 'cargo', kind: 'commodity', name: 'Quantainium', line: 'Cargo, mineral', illegal: true, sells: 9, usualSell: 6444, profit: 3556,
  sell: [offer(9111, 'Levski, Delamar', { system: 'Nyx' }), offer(8222, 'Area 18, ArcCorp', { shop: 'TDD' }), offer(7333, 'Lorville, Hurston', { old: true, updatedAt: NOW - 100 * DAY })],
  here: offer(5444, 'Grim HEX, Yela', { demand: 66 }), buy: offer(5555, 'Port Olisar, Crusader', { stock: 77 }), risks: ['It blows up after a while.'],
  notes: ['Wikelo wants 5 SCU for a helmet', 'Crafting material for 3 blueprints', 'Keep it for the goal "Worm"'],
};
const GUN = {
  ...NONE, id: 'gun', kind: 'item', name: 'P4-AR', line: 'Personal weapon', sells: 1, sell: [offer(2126, 'Everus Harbor, Hurston', { shop: 'Armor' })], piece: { worth: 1333.4 }, buy: offer(4252, 'Orison, Crusader', { shop: 'Kel-To', stockCode: 1 }),
  glance: ['Damage 12 a shot, 810 a minute', '162 damage a second, 40 in the magazine'], notes: ['A blueprint exists for this'],
};
const SHIP = {
  ...NONE, id: 'ship', kind: 'ship', name: 'Vulture', line: 'Ship, salvage', buy: offer(2513700, 'Lorville, Hurston', { shop: 'New Deal' }), rent: offer(69457, 'Levski, Delamar', { shop: "Teach's Rentals", system: 'Nyx' }),
  stats: [{ label: 'Cargo', value: 12, unit: ' SCU' }, { label: 'Crew', value: '1' }],
};
const JOB = {
  id: 'job', kind: 'mission', name: 'Data heist', line: 'Hurston Dynamics, mercenary', illegal: true, pay: 'About 170,000 to 479,500 aUEC', can: 'no', says: "You can't take this job yet", miss: 'the rank Member with them',
  tips: ['You fight on foot here.', 'Can reward a blueprint.', 'Bring a friend, it is a long way down.'],
};
const BOOT = { ...NONE, id: 'boot', kind: 'item', name: 'Old Boot', line: 'Footwear', buy: offer(40, 'Area 18, ArcCorp', { shop: 'Casaba', updatedAt: NOW }) };
const NOTHING = { ...NONE, id: 'thing', kind: 'item', name: 'Unidentifiable Thing', line: 'Item' };

// --- What it says ---
test('opened, it says everything that is known', () => {
  for (const [card, ...facts] of [
    [CARGO, /Quantainium/, /illegal cargo, mineral/i, /9,111/, /per SCU/, /Levski/, /Delamar/, /Admin office/, /2 days ago/, /room for 11 SCU/i, /right here/i, /5,444/, /66 SCU/, /8,222/, /Area 18/, /TDD/, /room for 22 SCU/, /7,333/, /Lorville/, /3 months old/, /NEXT BEST usually 6,444 Area 18/,
      /5,555/, /Port Olisar/, /77 SCU in stock/, /profit 3,556 per SCU/, /It blows up after a while/, /Wikelo wants 5 SCU for a helmet/, /Crafting material for 3 blueprints/, /Keep it for the goal "Worm"/],
    [GUN, /P4-AR/, /Personal weapon/, /2,126/, /Everus Harbor/, /Armor/, /one piece should bring about 1,333 aUEC/i, /4,252/, /Orison/, /Kel-To/, /sold out, 2 days ago/, /Damage per shot 12/, /Shots a minute 810/, /Damage a second 162/, /Magazine 40/, /Blueprint exists/],
    [{ ...GUN, stats: [{ label: 'Range', value: 2004, unit: ' m' }, { label: 'Weight', value: null }], glance: [] }, /Range 2,004 m/, /Blueprint exists/],
    [SHIP, /Vulture/, /Ship, salvage/, /buy/i, /2,513,700/, /Lorville/, /New Deal/, /rent/i, /69,457/, /a day/, /Levski/, /Teach's Rentals/, /Cargo 12 SCU/, /Crew 1/],
    [JOB, /Data heist/, /Illegal, Hurston Dynamics, mercenary/, /pays about 170,000 to 479,500 aUEC/i, /You can't take this job yet/, /The rank Member with them/, /Fights on foot/, /Blueprint possible/, /Bring a friend, it is a long way down/],
    [{ ...NOTHING, notes: ['Found as loot: Contested zones, Onyx Facilities and more'] }, /No sell reports/, /Found as loot Contested zones, Onyx Facilities and more/i],
  ]) {
    const text = said({ ...card, ...CALLED });
    for (const what of facts) assert.match(text, what);
    assert.doesNotMatch(text, /undefined|null|NaN|\[object/);
    assert.equal(said(card, { full: true }), text, 'for pictures it can be opened too');
  }
});
test('a card that comes by itself says what a glance can take in: the best place, the next ones, what it costs, a risk and four facts', () => {
  const text = said({ ...CARGO, here: null });
  for (const what of [/9,111/, /8,222/, /7,333/, /5,555/, /3,556/, /It blows up/, /Wikelo wants/, /Keep it/]) assert.match(text, what);
  for (const rest of [/room for/i, /in stock/, /usually/, /Crafting material/]) assert.doesNotMatch(text, rest);
  assert.deepEqual(all('dt', paint({ ...SHIP, stats: ['Cargo', 'Shield', 'Armor', 'Hull', 'Crew'].map((label, value) => ({ label, value: value + 1 })) })), ['Cargo', 'Shield', 'Armor', 'Hull']);
});
test('what is illegal says so before what it is, and keeps its own capitals', () => {
  assert.match(said({ ...GUN, illegal: true, line: 'Shield, size 1, grade A, Military' }), /^P4-AR Illegal shield, size 1, grade A, Military SELL/);
});
test('what is illegal and has no words of its own says just that, and a job without such words leaves no empty line', () => {
  assert.match(said({ ...GUN, illegal: true, line: '' }), /^P4-AR Illegal SELL/);
  assert.match(said({ ...JOB, line: '' }), /^Data heist Illegal PAYS ABOUT/);
  assert.equal(paint({ ...JOB, illegal: false, line: '' }).querySelector('p.quiet'), null);
});
test('how old a report is stands in whole days, in hours below that, and what speaks against a place comes first', () => {
  const text = (at, more = {}, card = GUN) => all('.age', paint({ ...card, sell: [offer(5, 'Levski', { updatedAt: at, ...more })] }))[0];
  const at = (days, hour) => new Date(2026, 11, 23 - days, hour).getTime();
  assert.deepEqual([at(0, 21), at(0, 1), at(1, 23), at(1, 1), at(2, 23), at(59, 12), at(70, 12), null].map((t) => text(t)), ['1 h ago', '21 h ago', '23 h ago', '1 day ago', '1 day ago', '59 days ago', '2 months ago', 'no date']);
  assert.equal(text(at(100, 12), { old: true }), '3 months old');
  assert.deepEqual(all('.age', paint({ ...CARGO, sell: [CARGO.sell[0], offer(8000, 'Levski', { stockCode: 7 })], here: null, buy: offer(3, 'Orison', { stockCode: 1, updatedAt: NOW }) })), ['2 days ago', 'full, 2 days ago', 'sold out, just now']);
  const main = said({ ...CARGO, sell: [offer(9111, 'Levski', { stockCode: 7 })], here: null });
  assert.match(main, /Full, buys nothing/, 'this one is said on every card');
});
test('a place in another star system says so in its own line, because the small one below it can go', () => {
  const far = { ...CARGO, here: null, sell: [offer(9111, "Rod's, Pyro V", { system: 'Pyro' }), offer(8222, 'Fallow Field, Pyro IV', { system: 'Pyro' })], buy: offer(5555, 'Nyx Gateway (Pyro), Pyro', { system: 'Pyro' }) };
  for (const more of [{}, CALLED]) {
    const text = said({ ...far, ...more });
    assert.match(text, /Fallow Field Pyro IV 2 days ago 8,222/);
    assert.equal(times(text, /Pyro IV/g), 1, 'and the small line does not say it again');
    assert.match(text, /Nyx Gateway \(Pyro\) 2 days ago 5,555/, 'once is enough');
    assert.match(text, /Rod's Pyro V, Admin office/, 'and this small line always stays');
  }
});
test('in a shop that buys it for less it says what they pay there, and lists only places that pay more', () => {
  const here = offer(7500, 'Orison, Crusader', { demand: 50 });
  const [closed, open] = [{}, CALLED].map((more) => said({ ...CARGO, here, ...more }));
  for (const text of [closed, open]) { assert.match(text, /Right here.*2 days ago 7,500/); assert.match(text, /8,222/); assert.doesNotMatch(text, /7,333/); }
  assert.doesNotMatch(closed, /room for 50 SCU/);
  assert.match(open, /Right here room for 50 SCU 2 days ago 7,500/);
  const only = said({ ...CARGO, here: offer(8300, 'Orison, Crusader'), ...CALLED });
  assert.doesNotMatch(only, /8,222/, 'nowhere but at the best place they pay more');
  assert.match(only, /Usual price 6,444/, 'which has no list to stand beside then');
});
test('where nobody pays more than the shop they are in, that is the place to sell it', () => {
  for (const here of [CARGO.sell[0], offer(9111, 'Orison, Crusader', { terminalId: 77 })]) {
    const [closed, open] = [{}, CALLED].map((more) => said({ ...CARGO, here, ...more }));
    for (const text of [closed, open]) { assert.match(text, /You are here/); assert.match(text, new RegExp(here.place.split(',')[0])); }
    assert.equal(times(closed, /9,111/g), 1, closed);
    assert.doesNotMatch(closed, /8,222/, 'no reason to fly on');
    assert.match(open, /8,222/);
  }
  const old = said({ ...CARGO, here: offer(9200, 'Orison, Crusader', { old: true, updatedAt: NOW - 92 * DAY }) });
  assert.match(old, /9,111.*Levski.*Right here 3 months old 9,200/, 'an old price proves nothing');
});
test('if the shop they are in is full, it names the next ones, and those that are full too come last', () => {
  const here = { ...CARGO.sell[0], stockCode: 7 };
  const text = said({ ...CARGO, here, sell: [here, offer(8222, 'Area 18', { stockCode: 7 }), offer(7333, 'Lorville')] });
  assert.match(text, /Full, buys nothing.*You are here.*Lorville.*7,333.*Area 18.*full.*8,222/);
});
test('what food and medicine do is said in words, on every card', () => {
  const pen = { ...NONE, id: 'pen', kind: 'item', name: 'MedPen (Hemozal)', line: 'Consumable', glance: ['Restores health and stops bleeding. Gets a downed player back up.'] };
  const bar = { ...NONE, id: 'bar', kind: 'item', name: 'Protein Bar', line: 'Food', glance: ['Fills hunger by 30, thirst by 10', 'Stronger muscles and hungry later for 40 min, raises the blood drug level by 5'] };
  for (const more of [{}, CALLED]) {
    assert.match(said({ ...pen, ...more }), /Restores health and stops bleeding. Gets a downed player back up\./);
    const text = said({ ...bar, ...more });
    assert.match(text, /EFFECT Fills hunger by 30, thirst by 10 Stronger muscles and hungry later for 40 min, raises the blood drug level by 5/);
  }
});
test('a sentence that names several things is one fact for each, and none of its words are lost', () => {
  const facts = (...glance) => { const root = paint({ ...GUN, glance, notes: [], ...CALLED }); const [names, values] = ['dt', 'dd'].map((x) => all(x, root)); return names.map((name, i) => `${name}: ${values[i]}`); };
  assert.deepEqual(facts('Damage 36 a shot with all 8 pellets, 60 a minute'), ['Damage per shot: 36 with all 8 pellets', 'Shots a minute: 60']);
  assert.deepEqual(facts('Damage 1,200 a shot when fully charged'), ['Charged shot: 1,200']);
  assert.deepEqual(facts('Takes away 40% of the damage, −62 to 92 °C', 'Stores 6,500 µSCU'), ['Protection: 40%', 'Temperature: −62 to 92 °C', 'Holds: 6,500 µSCU']);
  assert.deepEqual([...facts('Fits medium and heavy torso armor'), ...facts('Fits heavy torso armor only')], ['Fits torso armor: medium and heavy', 'Fits torso armor: heavy only']);
});

// --- Jobs ---
const pairs = (root) => { const [names, values] = ['dt', 'dd'].map((x) => all(x, root)); return names.map((name, i) => `${name}: ${values[i]}`); };
const LONG = 'and it would be a real shame if anything went wrong along the way, because people are counting on every single crate of it out there this week.';
test('of what a briefing says a player learns what to bring, however long the sentence about it is', () => {
  const facts = (...tips) => pairs(paint({ ...JOB, tips, ...CALLED }));
  for (const [text, ...what] of [
    ['You\'ll need a ship that can transport 32 SCU cargo containers and a heavy-duty tractor beam to move it all.', 'Bring: a heavy-duty tractor beam', 'Containers: 32 SCU'],
    [`Please remember to bring a handheld tractor beam, as you’ll be handling cargo containers up to 8 SCU, ${LONG}`, 'Bring: a tractor beam', 'Containers: up to 8 SCU'],
    [`They got cargo (16 SCU or smaller) ready for you, ${LONG}`, 'Containers: up to 16 SCU'],
    [`If you could bring a salvaging tool with enough canisters of RMC, ${LONG}`, 'Bring: a salvaging tool and RMC'],
    [`Reminder, all the materials must be refined before delivery, ${LONG}`, 'Materials: must be refined'],
    [`There is a bonus of (varies) MG Scrip for the main contractor, ${LONG}`, 'Bonus: MG Scrip'],
  ]) assert.deepEqual(facts(text), what, text);
  assert.deepEqual(facts('Take a heavy-duty tractor beam.', 'Bring a heavy-duty tractor beam and room for 8 SCU containers.'), ['Bring: a heavy-duty tractor beam', 'Containers: 8 SCU'], 'once is enough');
  assert.deepEqual(facts('You move 40 to 60 SCU of Gold.', 'You have something to protect here, not only enemies to kill.', 'After you finish it, about 20 minutes go by before it comes up again.', 'MRT means medium-risk target.'),
    ['Cargo: 40 to 60 SCU of Gold', 'Goal: protect, not only kill', 'MRT: medium-risk target', 'Comes again after: about 20 minutes']);
  assert.deepEqual(facts('You can share it with your party. Friends can usually join even without the rank, and pay and reputation are split.'), ['With a party: pay is split']);
  const [dd] = paint({ ...JOB, tips: ['Bring or move up to 1 × Antium Core.', 'Bring or move up to 20 × Vanduul Metal.'] }).querySelectorAll('dd');
  assert.equal(dd.textContent.replaceAll('\u00a0', '_'), 'up_to_1_×_Antium Core, up_to_20_×_Vanduul Metal', 'a number stays in one line with what it counts');
});
test('the other sentences of a job stand below when it is opened, as far as there is room, those of the helper itself first', () => {
  const tips = [`One, ${LONG}`, `Two, ${LONG}`, 'The game fills in the name of this job, so it is called something else in your mobiGlas.'];
  const root = paint({ ...JOB, tips, ...CALLED });
  assert.deepEqual(all('.told', root), [tips[2], tips[0], tips[1]]);
  assert.deepEqual(all('.told', paint({ ...JOB, tips })), []);
  const page = new Element('main');
  high = (el) => (el === page ? 300 + 60 * page.querySelectorAll('.told').length : LINE);
  draw(page, { ...JOB, tips: [...tips, 'Bring a heavy-duty tractor beam.'], ...CALLED }, { now: NOW });
  assert.deepEqual(all('.told', page), [tips[2]]);
  assert.match(words(page), /a heavy-duty tractor beam/);
});
test('a job with no pay in the data says so, and one that can not be taken says why', () => {
  assert.match(said({ ...JOB, pay: 'Pay not listed' }), /Pay not listed.*You can't take this job yet The rank Member with them/);
  assert.match(said({ ...JOB, pay: '1,250 prison merits', illegal: false }), /pays 1,250 prison merits/i);
  assert.doesNotMatch(said({ ...JOB, can: 'yes', says: 'You can take this job', miss: 'nothing' }), /nothing/i);
});

// --- Lists, timers, pages ---
const LIST = { kind: 'list', more: 0, ...CALLED };
const rowOf = (name, root) => words(root.querySelectorAll('li').find((li) => words(li).includes(name)));
test('a list says of each thing what it brings and where, and what nobody is known to buy costs', () => {
  const root = paint({ ...LIST, rows: [CARGO, BOOT, SHIP, { ...SHIP, id: 'idris', name: 'Idris-M', buy: null }, NOTHING] });
  assert.match(words(root), /^On your screen sell Best place for each aUEC /i);
  assert.equal(rowOf('Quantainium', root), 'Quantainium per SCU Illegal Risky 9,111 Levski, Nyx 2 days ago'.replace(', Nyx', ' Nyx'));
  assert.match(rowOf('Old Boot', root), /^Old Boot buy 40 Area 18, just now no sell reports$/i);
  assert.match(rowOf('Vulture', root), /^Vulture buy 2,513,700 Lorville 2 days ago$/i);
  assert.match(rowOf('Idris-M', root), /^Idris-M No shop known$/);
  assert.match(rowOf('Unidentifiable', root), /^Unidentifiable Thing No sell reports$/);
  assert.match(words(paint({ ...LIST, rows: [CARGO, { ...CARGO, name: 'Gold' }] })), /aUEC per SCU Quantainium (?!per)/, 'said once if it holds for all');
  assert.match(rowOf('Quantainium', paint({ ...LIST, rows: [{ ...CARGO, sell: [offer(9111, 'Levski', { stockCode: 7 })] }, GUN] })), /full, 2 days ago$/);
});
test('the word above the numbers is the one that holds for them, and a row that is something else says so', () => {
  const head = (...rows) => all('.list b, b', paint({ ...LIST, rows }));
  assert.deepEqual([head(GUN, CARGO), head(BOOT, SHIP), head(JOB, JOB), head(NOTHING, NOTHING)].map((x) => x.filter(Boolean).map((w) => w.toUpperCase())), [['SELL'], ['BUY'], ['PAYS'], []]);
  assert.match(said({ ...LIST, rows: [NOTHING, NOTHING] }), /^On your screen Unidentifiable Thing No sell reports/, 'where nothing has a number there is no unit either');
  assert.deepEqual(head(GUN, BOOT, JOB).map((w) => w.toUpperCase()), ['SELL', 'BUY', 'PAYS']);
  const idris = { ...SHIP, id: 'idris', name: 'Idris-M', buy: null };
  for (const rows of [[SHIP, idris], [idris, SHIP], [BOOT, NOTHING], [BOOT, { ...JOB, pay: 'Pay not listed' }]]) assert.deepEqual(head(...rows).map((w) => w.toUpperCase()), ['BUY'], 'a row without a number changes nothing');
});
test('in a list a job says all of its pay, also that it is not exact, and whether they can take it', () => {
  const row = (more) => rowOf('Data heist', paint({ ...LIST, rows: [{ ...JOB, ...more }, JOB2] }));
  const JOB2 = { ...JOB, id: 'two', name: 'Other' };
  assert.equal(row({}), "Data heist Illegal about 170,000 You can't take this job yet to 479,500");
  assert.equal(row({ pay: '96,000 aUEC', illegal: false, can: 'yes', says: 'You can take this job' }), 'Data heist 96,000 You can take this job');
  assert.equal(row({ pay: '450 to 900 prison merits', illegal: false }), "Data heist 450 You can't take this job yet to 900 prison merits");
  assert.match(row({ pay: 'Pay not listed' }), /not listed$/);
});
test('a list of one says that this is not what the mouse is on', () => {
  assert.match(said({ ...LIST, rows: [GUN] }), /^Not where you point, .*but on the screen: aUEC P4-AR 2,126/i);
  assert.match(said({ ...LIST, rows: [GUN], more: 3 }), /Not where you point.*and 3 more$/i);
  assert.doesNotMatch(said({ ...LIST, rows: [GUN, BOOT] }), /Not where you point|\bmore\b/i);
});
test('what a list, the timers or a page have no room for is counted, together with what the helper left out before', () => {
  const names = [...'ABCDEFGHIJKL'].map((x) => `${x}-thing`);
  const some = (kind) => ({ list: { ...LIST, rows: names.slice(0, 7).map((name) => ({ ...GUN, id: name, name })), more: 5 }, timer: { kind: 'timer', timers: names.map((text) => ({ text, until: null, late: false })) }, page: { kind: 'page', ok: true, title: 'Ranks read', lines: names.map((name) => `${name}: Member`), unsure: [] } })[kind];
  const there = (root) => names.filter((n) => words(root).includes(n)).length;
  for (const [kind, left] of [['list', [7, 5]], ['list', [3, 9]], ['timer', [3, 9]], ['page', [3, 9]]]) {
    const root = new Element('main');
    high = (el) => (el === root ? 100 + (left[0] === 7 ? 40 : 100) * there(root) : LINE);
    draw(root, some(kind), { now: NOW });
    assert.deepEqual([there(root), Number(/and (\d+) more/.exec(words(root))[1])], left, kind);
  }
  high = () => 1000;
  assert.match(said(some('list')), /A-thing.*and 11 more/, 'one stays whatever happens');
});
test('a timer that is up says so, and what the game has to say is not up', () => {
  assert.equal(said({ kind: 'timer', timers: [{ text: 'Refinery order', until: NOW, late: false }, { text: 'Ship claim', until: new Date(2026, 11, 23, 18, 20).getTime(), late: true }, { text: '10 minutes left', until: null }] }).replace(/\d+:20( [AP]M)?/, '18:20'), 'Refinery order Time is up Ship claim Time was up at 18:20 10 minutes left');
});
test('a page that was read says what was written down, how to take it back, and what is left to do by hand', () => {
  const text = said({ kind: 'page', ok: true, title: '2 ranks read', lines: ['Covalex, hauling: Member, was Junior', '214,500 aUEC'], unsure: ['Ling', 'Red Wind', 'Shubin', 'Foxwell', 'Crusader', 'Hurston'] });
  assert.match(text, /^2 ranks read Wrong\? Take it back in the helper's window, under Progress, About you\. Covalex, hauling Member, was Junior Money 214,500 aUEC not sure set them by hand Ling, Red Wind, Shubin, Foxwell and 2 more$/i);
  const root = paint({ kind: 'page', ok: true, title: 'Money read', lines: ['214,500 aUEC', 'Covalex: Member'], unsure: [] });
  assert.deepEqual([all('dt', root), all('dd', root)], [['Money', 'Covalex'], ['214,500 aUEC', 'Member']]);
  assert.equal(said({ kind: 'page', ok: false, title: "The game isn't open", lines: ['Start it first.'], unsure: [] }), "The game isn't open Start it first.");
});
test('of a note the first sentence is the headline', () => {
  const root = paint({ kind: 'note', name: 'Hover panel on. Rest the mouse on an item, or look straight at one.' });
  assert.deepEqual([all('h1', root), all('p', root)], [['Hover panel on'], ['Rest the mouse on an item, or look straight at one.']]);
  assert.equal(said({ kind: 'note', name: 'Reading the page…' }), 'Reading the page…');
});

// --- The key for the rest ---
test('a card that comes by itself names the key for the rest in one quiet line, the last on it, and only if there is a rest', () => {
  const last = (card, how) => { const root = paint(card, { hint: KEY, ...how }); return [root.querySelectorAll('.hint').length, words(root).endsWith('Ctrl + Alt + K shows more')]; };
  for (const card of [CARGO, { ...CARGO, here: null }, GUN, JOB, { ...NOTHING, notes: ['A blueprint exists for this'] }]) assert.deepEqual(last(card), [1, true], card.name); // the last of these has nothing else below its two parts
  for (const card of [NOTHING, BOOT, { kind: 'note', name: 'Reading the page…' }, { kind: 'timer', timers: [{ text: 'Refinery', until: NOW }] }, { ...CARGO, ...CALLED }, { ...LIST, rows: [GUN, BOOT] }]) assert.deepEqual(last(card), [0, false], card.name ?? card.kind);
  assert.deepEqual(paint(CARGO, { hint: KEY }).querySelector('.hint').children, [], 'blue and white letters are for what the card says');
  assert.deepEqual(last(CARGO, { hint: null }), [0, false]);
  assert.deepEqual(last(CARGO, { full: true }), [0, false]);
});
test('half of all jobs have nothing but a party to speak of, and the key would show the same card once more', () => {
  const card = { ...JOB, tips: ['You fight on foot here.', 'You can share it with your party. Friends can usually join even without the rank, and pay and reputation are split.', 'You fail if you become a criminal during it.'] };
  assert.match(said(card, { hint: KEY }), /With a party pay is split Crime fails it$/);
});
test('the key is not named if the opened card has no room for the rest and would say the same', () => {
  const card = { ...GUN, sell: [{ ...GUN.sell[0], demand: null }], notes: ['A blueprint exists for this'], glance: [], piece: null, buy: null };
  assert.match(said(card, { hint: KEY }), /shows more/);
  const root = new Element('main');
  high = (el) => (el === root && words(root).includes('Blueprint') ? 500 : LINE);
  draw(root, card, { now: NOW, hint: KEY });
  assert.doesNotMatch(words(root), /shows more/);
});

// --- Room ---
test('what is too long for its line gets narrower letters, then the narrowest, and only then a second line', () => {
  const [letter, line] = [5, 100];
  wide = (el) => (el.matches('.wraps') ? 100 : words(el).length * letter * (el.matches('.tight') ? 0.75 : el.matches('.narrow') ? 0.875 : 1));
  high = (el) => LINE * (el.matches('.wraps') ? Math.ceil((words(el).length * letter * (el.matches('.tight') ? 0.75 : el.matches('.narrow') ? 0.875 : 1)) / line) : 1);
  const how = (name) => { const h2 = paint({ ...LIST, rows: [{ ...GUN, name }, BOOT] }).querySelectorAll('h2')[0]; return ['wraps', 'narrow', 'tight'].filter((way) => h2.matches(`.${way}`)); };
  assert.deepEqual([20, 22, 26, 27, 40, 45, 53].map((n) => how('x'.repeat(n))), [[], ['narrow'], ['tight'], ['wraps'], ['wraps'], ['wraps', 'narrow'], ['wraps', 'tight']]);
  const merits = paint({ ...LIST, rows: [{ ...JOB, pay: '3,000 to 5,000 prison merits' }, BOOT] }).querySelectorAll('li > .quiet')[0];
  assert.deepEqual([words(merits), merits.matches('.narrow')], ['to 5,000 prison merits', true], 'this one too');
});
test('a card with too much in it moves closer together, then loses one thing after the other, first what counts least, and never its prices, a risk or what is here', () => {
  const rich = { ...CARGO, here: offer(7000, 'Orison, Crusader', { demand: 50 }), glance: ['Damage 12 a shot, 810 a minute', '162 damage a second, 40 in the magazine'], ...CALLED };
  const root = new Element('main');
  let texts = [];
  let close = [];
  const shrink = (card) => {
    [texts, close] = [[], []];
    for (let letter = 0.5; letter < 3; letter += 0.01) { // the higher a letter is, the less of them there is room for
      high = (el) => (el === root ? words(root).length * letter * (root.matches('.dense') ? 0.95 : 1) : LINE);
      draw(root, card, { now: NOW });
      texts.push(words(root));
      close.push(root.matches('.dense'));
    }
  };
  const first = (what) => { const n = texts.findIndex((text) => !text.includes(what)); return n < 0 ? texts.length : n; };
  shrink(rich);
  const order = [close.indexOf(true), ...['room for 22 SCU', 'Crafting material', '7,333', 'Admin office, 77 SCU', 'Magazine', '8,222', 'Worm'].map(first)];
  assert.ok(order[0] > 0 && order.every((n, i) => !i || n > order[i - 1]) && order.at(-1) < texts.length, order.join(' < '));
  for (const text of texts) for (const what of [/Quantainium/, /illegal/i, /9,111/, /per SCU/, /Levski/, /2 days ago/, /Right here/, /7,000/, /It blows up/, /5,555/, /Port Olisar/]) assert.match(text, what);
  shrink({ ...rich, here: CARGO.sell[0] });
  const spare = ['7,333', '8,222', 'Admin office, 77 SCU', 'Magazine'].map(first);
  assert.ok(spare.every((n, i) => !i || n > spare[i - 1]), `where nobody pays more than here, the other places go before what the closed card says: ${spare.join(' < ')}`);
});

// --- The drawing ---
test('each thing has the picture of its kind, and what fits none has a price tag', () => {
  const which = (card) => { const drawn = paint(card).querySelector('.picture').children.map((p) => p.getAttribute('d')).join('|'); return Object.keys(PICTURES).filter((name) => PICTURES[name].paths.join('|') === drawn).join(); };
  assert.deepEqual([CARGO, SHIP, JOB, { kind: 'note', name: 'Hello' }, { kind: 'timer', timers: [{ text: 'Refinery' }] }, { kind: 'page', ok: true, title: 'Read', lines: [] }].map(which), ['crate', 'ship', 'job', 'note', 'timer', 'page']);
  const things = {
    gun: ['Ship gun, size 1, grade A: Omnisky III Cannon', 'Mining laser, size 1: Arbor MH1 Mining Laser', 'Turret, size 5: VariPuck S5 Gimbal Mount'], missile: ['Missile, size 2: Ignite II Missile', 'Bomb rack: CST-313 "Castillo"', 'Item: PX-T12 "Apex" Torpedo', 'Weapon attachment: Animus Missile'],
    part: ['Cooler, size 3, grade C, Industrial: ThermalCore', 'Shield, size 1: Shroud', 'Flight blade: Arrow PHB Flight Blade', 'Ship module: Galaxy Refinery Module'], rifle: ['Personal weapon: P4-AR Rifle', 'Personal weapon: P8-SC "Desert Shadow" SMG', 'Handheld tool: Cambio SRT', 'Handheld tool: MaxLift Tractor Beam'],
    pistol: ['Personal weapon: Arclight "Glimmer" Pistol', 'Handheld tool: Pyro RYT Multi-Tool'], knife: ['Knife: Kamba Knife', 'Consumable: Tigersclaw'], sight: ['Weapon attachment: Gamma Plus LL (3x Holographic)', 'Weapon attachment: Tacit Suppressor1', 'Handheld tool: XDL Monocular Rangefinder'], magazine: ['Weapon attachment: FS-9 Magazine (75 Cap)', 'Magazine: Cambio SRT Canister (Filled)'],
    crate: ['Container: Argo Ore Pod', 'Decoration: Covalex Container Model'], helmet: ['Helmet: J-5 Helmet', 'Hat: Ready-Up Helmet'], torso: ['Torso armor: Venture Core Red'], arm: ['Arm armor: Palatino Arms Corelight'], legs: ['Leg armor: Piecemeal Armor Legs Corelight'], suit: ['Undersuit: Venture Undersuit Base', 'Jacket: Falston Jumpsuit "Ling Edition"'],
    pack: ['Backpack: CSP-68L Backpack'], jacket: ['Jacket: IndVest Jacket'], shirt: ['Shirt: Hannu Shirt', 'Shirt: Torpedo Burrito T-Shirt'], trousers: ['Legwear: Emilion Pants'], boots: ['Footwear: Lorber Shoes', 'Footwear: SafeCore Boots'], glove: ['Gloves: Ventra Gloves'], cap: ['Hat: Ketchum Beanie Aqua', 'Hat: TruBarrier Hazard Suit Mask Slate'],
    paint: ['Ship paint: PTV Cherry Livery'], food: ['Food: Merguez Sandwich', 'Drink: Vestal Water'], pen: ['Consumable: OxyPen', 'Medical item: VitalityPen', 'Personal weapon: ParaMed Medical Device'], ship: ['Ship: Aegis Gladius Dunlevy'],
    tag: ['Decoration: Carrack Plushie', 'Decoration: Holographic Vanduul Skull', 'Access card or chip: Storage Container Access Card', 'Item: Unidentifiable Thing', 'Something nobody has heard of: Thing'],
  };
  for (const [name, some] of Object.entries(things)) for (const thing of some) { const [line, called] = thing.split(': '); assert.equal(which({ ...NONE, id: thing, kind: 'item', line, name: called }), name, thing); }
  assert.deepEqual(Object.keys(PICTURES).filter((name) => !things[name] && !['job', 'note', 'timer', 'page'].includes(name)), [], 'every picture has its use');
});
test('every picture is as wide as its field, and has the seven parts that the stylesheet gives their colors', () => {
  for (const [name, { box, paths }] of Object.entries(PICTURES)) {
    assert.equal(box, `0 0 ${['note', 'timer'].includes(name) ? 104 : 120} 212`, name);
    assert.equal(paths.length, 7, name);
    for (const d of paths) assert.match(d, /^(M[-\d. a-zA-Z]+)?$/, name);
  }
});

// --- The page around it ---
const css = fs.readFileSync(path.join(LOOKS, 'drawing.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** The selectors of all rules, those within @media too. */
const selectors = (text) => [...text.matchAll(/([^{}]+)\{/g)].map(([, s]) => s.trim());
test('its stylesheet needs no other one and is only about the panel, so nothing of it stays when another look is put on', () => {
  assert.doesNotMatch(css, /@import|url\(/);
  assert.match(css, /@font-face\s*\{[^}]*font-family: Sign;[^}]*local\("Bahnschrift"\)[^}]*font-stretch: 75% 100%/, 'called by its plain name Windows leaves out the narrowest letters');
  assert.match(css, /font: [^;]*Sign, Bahnschrift/);
  const rules = selectors(css).filter((s) => !/^@/.test(s));
  assert.ok(rules.length > 30, rules.length);
  for (const rule of rules) for (const one of cut(rule, ',')) assert.match(one, /^\.panel\b/, rule);
});
test('it leaves nothing on the element it draws in but its class, and nothing around it', () => {
  const root = new Element('main');
  const page = JSON.stringify(Object.keys(globalThis));
  for (const card of [CARGO, { ...LIST, rows: [GUN, BOOT] }, { kind: 'note', name: 'Hello' }, { kind: 'timer', timers: [{ text: 'Refinery' }] }, { ...JOB, ...CALLED }]) {
    draw(root, card, { hint: KEY, now: NOW });
    assert.deepEqual([[...root.attributes.keys()], root.styled, root.className.split(' ')[0]], [['class'], [], 'panel'], card.kind);
    for (const el of root.querySelectorAll('.top, .rest, .field')) assert.deepEqual(el.styled, []);
  }
  assert.equal(JSON.stringify(Object.keys(globalThis)), page);
  draw(root, GUN, { now: NOW });
  assert.doesNotMatch(root.className, /illegal|small|list|page/, 'nor anything of the card before');
});
test('something new comes up softly, once, and not for somebody who wants no motion', () => {
  const root = new Element('main');
  const moved = (card, how) => { moves = []; draw(root, card, { now: NOW, ...how }); return moves.length; };
  assert.deepEqual([moved(GUN), moved({ ...GUN, stats: [{ label: 'Range', value: 3 }] }), moved(SHIP), moved(GUN)], [1, 0, 1, 1], 'the slower facts of the same thing come in without a flash');
  assert.equal(moved(SHIP, { still: true }), 0);
  calm = true;
  assert.equal(moved(GUN), 0);
});
