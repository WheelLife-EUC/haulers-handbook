'use strict';
// The panel over the game, drawn without a browser. The answers come from the real service with a small world. Only what the game itself says is put in their way.
const { test, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createService } = require('../src/service');
const { world, make, mission } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');
const statesAt = require('./gamestates.cjs');

// --- As much of a browser as these pages ask for ---
/** Cuts at a sign that stands outside of brackets. */
function cut(text, sign) {
  const parts = [''];
  let deep = 0;
  for (const c of text) {
    if (c === '(' || c === '[') deep++; else if (c === ')' || c === ']') deep--;
    if (c === sign && !deep) parts.push(''); else parts[parts.length - 1] += c;
  }
  return parts.map((p) => p.trim()).filter(Boolean);
}
const PIECES = /^[\w-]+|#[\w-]+|\.[\w-]+|\[[^\]]*\]|:[\w-]+(?:\((?:[^()]|\([^()]*\))*\))?/g;
/** What stands beside it: 1 is the next one, -1 the one before. */
const beside = (el, by, all = []) => all[all.indexOf(el) + by] ?? null;
const STATES = {
  disabled: (el) => !!el.disabled, 'focus-visible': (el) => el === document.activeElement, 'first-child': (el) => !el.previousElementSibling, 'last-child': (el) => !el.nextElementSibling, 'only-child': (el) => el.parentNode?.children.length === 1,
  'nth-child': (el, inner) => el.parentNode.children.indexOf(el) + 1 >= Number(/^n \+ (\d+)$/.exec(inner)[1]), // the only kind that is used
  has: (el, inner) => (/^\s*>/.test(inner) ? el.children.some((x) => x.matches(inner.replace(/^\s*>\s*/, ''))) : !!el.querySelector(inner)),
};
const isPiece = (el, scope) => (p) => {
  if (p[0] === '#') return el.getAttribute('id') === p.slice(1);
  if (p[0] === '.') return el.classList.contains(p.slice(1));
  if (p[0] === '[') { const [, name, value = null] = /^\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]$/.exec(p); return value === null ? el.getAttribute(name) !== null : el.getAttribute(name) === value; }
  if (p[0] !== ':') return el.localName === p;
  const [, name, inner] = /^:([\w-]+)(?:\((.*)\))?$/.exec(p);
  return name === 'is' ? el.matches(inner) : name === 'not' ? !el.matches(inner) : name === 'scope' ? el === scope : STATES[name](el, inner);
};
function chain(el, steps, scope) {
  const rest = steps.slice(0, -1);
  if (!steps.at(-1).match(PIECES).every(isPiece(el, scope))) return false;
  if (!rest.length) return true;
  if (rest.at(-1) === '>') return !!el.parentNode && chain(el.parentNode, rest.slice(0, -1), scope);
  if (rest.at(-1) === '+') return !!el.previousElementSibling && chain(el.previousElementSibling, rest.slice(0, -1), scope);
  for (let up = el.parentNode; up; up = up.parentNode) if (chain(up, rest, scope)) return true;
  return false;
}
const fits = (el, selector, scope) => cut(selector, ',').some((one) => chain(el, cut(one.replace(/\s*>\s*/g, ' > '), ' '), scope));

class Node {
  parentNode = null;
  get parentElement() { return this.parentNode; }
  get nextSibling() { return beside(this, 1, this.parentNode?.childNodes); }
  get isConnected() { return this === document.body || !!this.parentNode?.isConnected; }
  remove() {
    if (!this.parentNode) return;
    const all = this.parentNode.childNodes;
    all.splice(all.indexOf(this), 1);
    if (this.contains?.(document.activeElement)) document.activeElement = document.body; // as in a browser: what is gone can't have the keyboard
    this.parentNode = null;
  }
}
class Words extends Node { constructor(data) { super(); this.textContent = data; } }
class Element extends Node {
  localName; childNodes = []; attributes = new Map(); heard = []; own = ''; scrollTop = 0; style = { setProperty() {} };
  constructor(name) { super(); this.localName = name; }
  get tagName() { return this.localName.toUpperCase(); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  removeAttribute(name) { this.attributes.delete(name); }
  get id() { return this.getAttribute('id') ?? ''; }
  get className() { return this.getAttribute('class') ?? ''; }
  set className(value) { this.setAttribute('class', value); }
  get classList() {
    const all = () => this.className.split(/\s+/).filter(Boolean);
    const put = (name, on) => { this.className = [...all().filter((x) => x !== name), ...(on ? [name] : [])].join(' '); };
    return { contains: (name) => all().includes(name), add: (name) => put(name, true), remove: (name) => put(name, false), toggle: (name, on = !all().includes(name)) => put(name, on) };
  }
  get dataset() { return new Proxy({}, { get: (_, name) => this.getAttribute(`data-${name}`) ?? undefined }); }
  get hidden() { return this.getAttribute('hidden') !== null; }
  set hidden(is) { if (is) this.setAttribute('hidden', ''); else this.removeAttribute('hidden'); }
  get open() { return this.getAttribute('open') !== null; }
  set open(is) { if (is) this.setAttribute('open', ''); else this.removeAttribute('open'); }
  get options() { return this.querySelectorAll('option'); }
  get value() { return this.localName === 'select' ? (this.options.findLast((o) => o.selected) ?? this.options[0])?.value ?? '' : this.own; }
  set value(v) { if (this.localName === 'select') for (const o of this.options) o.selected = o.value === String(v); else this.own = v == null ? '' : String(v); }
  get children() { return this.childNodes.filter((n) => n instanceof Element); }
  get childElementCount() { return this.children.length; }
  get lastElementChild() { return this.children.at(-1) ?? null; }
  get nextElementSibling() { return beside(this, 1, this.parentNode?.children); }
  get previousElementSibling() { return beside(this, -1, this.parentNode?.children); }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes.at(-1) ?? null; }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(text) { this.replaceChildren(...(text === '' ? [] : [text])); }
  insertBefore(node, next) {
    node.remove();
    node.parentNode = this;
    this.childNodes.splice(next ? this.childNodes.indexOf(next) : this.childNodes.length, 0, node);
    return node;
  }
  append(...nodes) { for (const n of nodes) this.insertBefore(n instanceof Node ? n : new Words(String(n)), null); }
  appendChild(node) { return this.insertBefore(node, null); }
  after(node) { const all = this.parentNode.childNodes; this.parentNode.insertBefore(node, all[all.indexOf(this) + 1] ?? null); }
  replaceChildren(...nodes) { for (const n of [...this.childNodes]) n.remove(); this.append(...nodes); }
  contains(node) { for (let n = node; n; n = n.parentNode) if (n === this) return true; return false; }
  matches(selector) { return fits(this, selector, null); }
  closest(selector) { return this.matches(selector) ? this : this.parentNode?.closest(selector) ?? null; }
  querySelectorAll(selector) { const all = (el) => el.children.flatMap((x) => [x, ...all(x)]); return all(this).filter((x) => fits(x, selector, this)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  addEventListener(type, fn) { this.heard.push([type, fn]); }
  dispatch(type, more = {}) {
    let stopped = false;
    const e = { type, target: this, ...more, preventDefault() {}, stopPropagation() { stopped = true; } };
    for (let el = this; el && !stopped; el = el.parentNode) { e.currentTarget = el; for (const [t, fn] of [...el.heard]) if (t === type) fn(e); }
  }
  click() { if (!this.disabled) this.dispatch('click'); }
  focus() { document.activeElement = this; this.dispatch('focus'); }
  select() {}
  scrollIntoView() { brought = this; }
  checkVisibility() { return true; }
  // Nothing is really laid out here. What there is more of is higher, and what asks how many lines a text has hears of one, unless a test says how high things are.
  getBoundingClientRect() { const height = 20 * (this.querySelectorAll('p, li, h1, section').length + 1); return { left: 0, top: 0, right: 400, bottom: height, width: 400, height }; }
  get offsetHeight() { return highOf(this); }
  get clientWidth() { return 100; }
  get scrollWidth() { return 100; }
  animate() { moved++; }
}
/** The link to the stylesheet of the panel. Another one comes a moment after it was put in. Until then the page wears none, although the link may still hold the one before. */
class Link extends Element {
  sheet = null;
  get href() { return this.getAttribute('href'); }
  set href(href) { this.setAttribute('href', href); if (this.isConnected) this.fetch(); }
  cloneNode() { const next = new Link(this.localName); next.attributes = new Map(this.attributes); return next; }
  replaceWith(next) { this.parentNode.insertBefore(next, this); this.remove(); next.fetch(); }
  fetch() {
    const { href } = this;
    wears = null;
    setImmediate(() => {
      if (!this.isConnected || this.href !== href) return;
      if (shut) shut--; else { this.sheet = { href }; wears = href; }
      this.dispatch(wears ? 'load' : 'error');
    });
  }
}
let wears = 'looks/slim.css'; // the stylesheet that the page of the panel really has
let shut = 0; // how often the file of a stylesheet can't be read
const LINE = 16;
let highOf = () => LINE;
let moved = 0; // how often something was told to move
let brought = null; // what was scrolled to last
let letters = async () => {}; // the ones the panel waits for
const document = {
  createElement: (name) => new Element(name), createElementNS: (_, name) => new Element(name), querySelector: (s) => document.body.querySelector(s), getElementById: (id) => document.body.querySelector(`#${id}`),
  createRange: () => ({ selectNodeContents() {}, getBoundingClientRect: () => ({ left: 0, right: 300, width: 300 }) }), fonts: [{ load: () => letters() }],
};
document.body = new Element('body');
document.activeElement = document.body;

const news = []; // who listens for what
const measured = []; // what the panel wore each time it said its size
const send = (event, data) => { for (const [name, fn] of news) if (name === event) fn(structuredClone(data)); };
let service; let asked; let given; // the helper behind the pages, what it was asked, and what a test answers in its place
let busy = 0; // how many answers are still on their way
const tick = () => new Promise(setImmediate);
/** Questions and answers go one after the other, and what happens on the way to an answer is heard before it, as between the real window and the helper. */
async function answer(name, args) {
  busy++;
  try {
    await tick();
    const got = await (given[name] ?? service.api[name] ?? (() => { throw new Error(`Nobody answers "${name}"`); }))(...args);
    await tick();
    return structuredClone(got);
  } finally { busy--; }
}
Object.assign(globalThis, { document, Node, getComputedStyle: () => ({ display: '', lineHeight: `${LINE}px` }), matchMedia: () => ({ matches: false }) });
const every = globalThis.setInterval;
globalThis.setInterval = (...args) => every(...args).unref(); // the clocks on the start page would keep this file running
globalThis.window = { helper: {
  call: (name, ...args) => { asked.push([name, ...args]); return answer(name, args); },
  on: (event, fn) => { news.push([event, fn]); },
  panelSize: (...size) => { asked.push(['panelSize', ...size]); measured.push(wears); },
} };

// --- The window around the pages ---
const ui = (name) => import(pathToFileURL(path.join(__dirname, '..', 'src', 'ui', name)));
const put = (el, id) => { el.setAttribute('id', id); document.body.append(el); return el; };
const [main, card, toast] = ['main', 'card', 'toast'].map((id) => put(document.createElement('div'), id));
Object.assign(put(new Link('link'), 'look'), { sheet: { href: wears } }).setAttribute('href', wears);
let nav; let format; let heard = null; // the last thing the game said
const pageOf = () => ({ render: async () => {} }); // behind the panel lies an empty page
let drawing = null; // the page that is being drawn
let drawn = 0;
/** Draws a page the way app.mjs does. */
async function draw({ screen, params }) {
  const mine = ++drawn;
  const root = document.createElement('div');
  root.className = 'screen';
  main.replaceChildren(root);
  await pageOf(screen).render({ root, params, boot: { ...service.api.boot(), systems: ['Pyro', 'Stanton'] }, alive: () => mine === drawn });
}
/** Waits until nothing is on its way any more. */
const settled = async () => { await drawing; for (let calm = 0; calm < 5; calm = busy ? 0 : calm + 1) await tick(); };
const open = async (screen, params) => { nav.go(screen, params); await settled(); };
const back = async () => { nav.back(); await settled(); };

let told; // what came from the game, as you() says it
/** The game says something new: the window hears of it first, then the page that is open. */
function hears(state) {
  heard = state;
  send('game', state);
}
const says = (state) => { hears(state); return settled(); };
const states = () => statesAt(Date.now());
/** Playing, with another place, amount of money or job. */
const playing = (now = {}) => { const s = states().playing; return { ...s, now: { ...s.now, ...now } }; };
const place = (name, at, more = {}) => ({ name, path: at ?? name, system: 'Stanton', at, around: false, id: null, sells: true, ...more });
const AREA18 = place('Area18', 'Area 18, ArcCorp');

const text = (el) => (el?.textContent ?? '').replace(/[\s\u2002]+/g, ' ').trim();
const all = (selector, inside = main) => inside.querySelectorAll(selector);
const one = (selector, inside = main) => inside.querySelector(selector);
const button = (label, inside = main) => all('button', inside).find((b) => text(b) === label);
const press = async (label, inside) => { const b = button(label, inside); assert.ok(b, `there is something to press called "${label}"`); b.click(); await settled(); };
/** The field with this label: its input or select. */
const field = (label, inside = main) => all('label', inside).find((l) => text(l).startsWith(label))?.querySelector('input, select') ?? null;
const type = async (box, value) => { box.value = value; box.dispatch('change'); await settled(); };
const count = (name) => asked.filter(([n]) => n === name).length;
const last = (name) => asked.findLast(([n]) => n === name)?.slice(1);

const DAY = 86400;
const at = (days) => Math.floor(NOW / 1000) - days * DAY;
/** The small world, with something to buy where the player lands, ships that carry it, and two versions of one job. */
function data() {
  const r = world();
  r.uexCommodityPrices.push(
    { id_commodity: 2, id_terminal: 12, price_buy: 300, price_sell: 0, scu_buy: 500, status_buy: 5, date_modified: at(1), commodity_name: 'Aluminum' },
    { id_commodity: 2, id_terminal: 75, price_buy: 0, price_sell: 500, scu_sell: 500, status_sell: 2, date_modified: at(1), commodity_name: 'Aluminum' },
  );
  for (const [id, name, cargo] of [[10, 'Cutlass Black', 46], [11, 'Freelancer', 66]]) {
    r.uexVehicles.push({ id, name, name_full: `Maker ${name}`, uuid: `u-${id}`, scu: cargo, crew: '2' });
    r.wikiVehicles.push({ uuid: `u-${id}`, name, slug: `make-${name.toLowerCase().replace(' ', '-')}`, maker: 'Maker', cargo });
  }
  r.uexCities = [[1, 'Area18', 'ArcCorp'], [2, 'Lorville', 'Hurston']].map(([id, name, planet_name]) => ({ id, name, planet_name, star_system_name: 'Stanton', is_available_live: 1, is_visible: 1 }));
  r.uexOutposts = [{ id: 5, name: "Samson & Son's", planet_name: 'Hurston', star_system_name: 'Stanton', is_available_live: 1, is_visible: 1 }];
  r.wikiMissions.push(mission('haul-a', 'Small cargo haul', { faction: 'Covalex', type: 'Hauling', rewardMax: 9000 }), mission('haul-b', 'Small cargo haul', { faction: 'Covalex', type: 'Hauling', rewardMax: 9000 }));
  return r;
}

before(async () => {
  nav = await ui('lib/nav.mjs');
  format = await ui('lib/format.mjs');
  await ui('panel.mjs');
  ({ s: service } = make({ data: data() }));
  [asked, given] = [[], {}];
  nav.start((stop) => { drawing = draw(stop); }, 'elsewhere', () => []);
});
beforeEach(async () => {
  await settled();
  ({ s: service } = make({ data: data() }));
  for (const event of ['book', 'settings']) service.on(event, (what) => send(event, what));
  told = { money: null, crime: null, law: null, ship: null, live: false };
  // No line to the game is up behind these tests. What came from it, and whether the connection is on, is said here instead.
  [asked, given] = [[], { you: () => ({ ...service.api.you(), told: { ...told } }), settings: () => ({ ...service.api.settings(), game: heard?.on }), hoverStatus: () => ({ on: true, state: 'watching', keys: { window: true, hover: true, scan: true, page: true }, last: null, seen: [] }) }];
  document.activeElement = document.body;
  [highOf, letters, shut, measured.length] = [() => LINE, async () => {}, 0, 0];
  await open('elsewhere', { n: drawn });
  await says(states().off);
});

const MIN = 60000;
const HOUR = 60 * MIN;

const RUIN = place('Ruin Station', 'Ruin Station, Pyro VI', { system: 'Pyro' });
const SEEN = Date.now() - 20 * MIN; // when they were there last
const seen = () => format.when(SEEN).replace(/\s+/g, ' ');
/** The offers for a thing with the one of the place they are at, as entry() and the card for the panel have it. Where they were last still counts for a while after the game is gone. */
function withHere() {
  let [at, hereAt] = [null, null];
  return (e) => {
    const now = heard?.now ?? null;
    if (now?.place) [at, hereAt] = [now.place.at, SEEN];
    return { ...e, here: service.api.entry(e.id).sell.find((o) => o.place === at) ?? null, hereAt };
  };
}

const LOOKS = ['slim', 'price', 'drawing'];
const KEY = 'Ctrl + Alt + K';
const CALLED = { stays: 12000 }; // a card that the key asked for: with all there is to say
const OLD = /ago|today|yesterday|old|now/;
/** Everything that is written there, a blank between its parts. */
const words = (el) => el.childNodes.map((n) => (n instanceof Element ? words(n) : n.textContent)).join(' ').replace(/\s+/g, ' ').replace(/ (?=[,.:])/g, '').trim();
/** Has a card drawn the way the helper does, and says what is written on it then. */
async function panel(what, look = 'slim', more = {}) { send('card', { turn: 7, card: what, look, hint: null, ...more }); await settled(); return words(card); }
/** What has to be true whatever the panel looks like. */
const inAll = (name, fn) => { for (const look of LOOKS) test(`The panel, ${look}: ${name}`, () => fn((what, more) => panel(what, look, more), look)); };
/** The part of a list that is about one thing: as much as can be cut out without any of the others. */
const about = (name, others, el = card) => (others.some((x) => words(el).includes(x)) ? about(name, others, el.children.find((x) => words(x).includes(name))) : words(el));
const times = (said, what) => said.match(what)?.length ?? 0;
/** With the place that the game says they are at, on a day on which the page names Ruin Station, too. In this small world it is full, so the first shop of the card is Area 18. */
const agricard = () => { const it = service.card('commodity|agricium'); return withHere()({ ...it, sell: it.sell.toSorted((a, b) => b.price - a.price) }); };
const BOOT = { id: 'boot', kind: 'item', name: 'Old Boot', line: 'Footwear', illegal: false, sell: [], sells: 0, offers: [], usualSell: null, here: null, piece: null, buy: { price: 40, place: 'Area 18, ArcCorp', shop: 'Casaba', system: 'Stanton', updatedAt: Date.now() }, rent: null, profit: null, glance: [], stats: [], risks: [], notes: [] };

inAll('after the best price comes what this place pays, with its age and, once it is opened, its room, and that is said once', async (draw) => {
  await says(playing({ place: AREA18 }));
  const [closed, open] = [await draw(agricard()), await draw({ ...agricard(), ...CALLED })];
  for (const said of [closed, open]) {
    assert.deepEqual(said.match(/\b9,\d00\b/g), ['9,900', '9,500'], said);
    const here = said.slice(said.indexOf('9,900'));
    assert.match(here, /\bhere\b/i);
    assert.match(here, OLD);
  }
  assert.match(open, /room for 30 SCU/i);
});
inAll('at the best place it says that they are there, and its price only once', async (draw) => {
  await says(playing({ place: RUIN }));
  const best = agricard();
  for (const it of [best, { ...best, here: { ...best.here, stockCode: 2, demand: 80 }, sell: [{ ...best.sell[0], stockCode: 2, demand: 80 }, best.sell[1]] }]) {
    const [closed, open] = [await draw(it), await draw({ ...it, ...CALLED })];
    for (const said of [closed, open]) {
      assert.match(said, /\bhere\b/i, 'full or not');
      assert.equal(times(said, /9,900/g), 1, said);
    }
    assert.match(open, /9,500/, 'the next best place is still listed');
  }
});
inAll('nothing is said about the place they are at where nobody knows it', async (draw) => {
  for (const more of [{}, CALLED]) assert.doesNotMatch(await draw({ ...agricard(), ...more }), /\bhere\b/i);
});
inAll('its size is taken after everything was drawn, and goes back with the number of the card', async (draw) => {
  await says(playing({ place: AREA18 }));
  const sizes = [];
  for (const [turn, what] of [[3, { kind: 'note', name: 'Hover panel on' }], [4, agricard()], [5, { ...agricard(), ...CALLED }]]) {
    await draw(what, { turn });
    const { right, bottom } = card.getBoundingClientRect();
    assert.deepEqual(last('panelSize'), [turn, right, bottom, false]);
    sizes.push(bottom);
  }
  assert.ok(sizes[0] < sizes[1] && sizes[1] <= sizes[2], sizes.join(', '));
});

inAll('with its size goes whether the key for more can be read on it', async (draw) => {
  for (const [it, stands] of [[agricard(), true], [{ ...agricard(), ...CALLED }, false], [{ kind: 'note', name: 'Hover panel on' }, false]]) {
    await draw(it, { hint: KEY });
    assert.equal(last('panelSize')[3], stands, it.name);
  }
});

inAll('of several things at once each gets a line, with what counts about it', async (draw) => {
  const ship = { id: 'cutter', kind: 'ship', name: 'Cutter', line: 'Ship', sell: [], buy: { price: 641410, place: 'Lorville, Hurston', shop: 'New Deal', system: 'Stanton', updatedAt: Date.now() }, risks: [], notes: [] };
  const [unsold, work] = [{ ...ship, id: 'idris', name: 'Idris-M', buy: null }, { id: 'haul', kind: 'mission', name: 'Small cargo haul', line: 'Covalex, hauling', pay: '9,000 aUEC', can: 'yes', says: 'You can take it', miss: null, tips: [] }];
  const rows = [service.card('commodity|agricium'), BOOT, ship, unsold, work];
  const said = await draw({ kind: 'list', rows, more: 0 }, { turn: 9 });
  const row = (name) => about(name, rows.map((r) => r.name).filter((x) => x !== name));
  for (const what of [/9,500/, /per SCU/, /Area 18/, OLD]) assert.match(row('Agricium'), what); // as its page: the shop that would give 9,900 is full
  assert.match(row('Old Boot'), /No sell reports/i);
  for (const what of [/641,410/, /buy/i, /Lorville/, OLD]) assert.match(row('Cutter'), what);
  assert.match(row('Idris-M'), /No shop (is )?known/);
  for (const what of [/9,000/, /You can take it/]) assert.match(row('Small cargo haul'), what);
  assert.doesNotMatch(said, /\bmore\b|Not where you point/i);
  assert.equal(last('panelSize')[0], 9);
});
inAll('such a list says what is illegal, how much was left out, and that a single thing is not where the mouse is', async (draw) => {
  const drug = service.card(service.api.search('widow')[0].id);
  assert.equal(drug.illegal, true);
  const said = await draw({ kind: 'list', rows: [drug, service.card('commodity|agricium')], more: 2 });
  assert.match(about('WiDoW', ['Agricium']), /illegal.*5,000|5,000.*illegal/i);
  assert.doesNotMatch(about('Agricium', ['WiDoW']), /illegal/i);
  assert.match(said, /per SCU/);
  assert.match(said, /and 2 more/);
  assert.doesNotMatch(said, /Not where you point/i);
  assert.match(await draw({ kind: 'list', rows: [drug], more: 0 }), /Not where you point.*WiDoW/i);
});
inAll('what cargo costs is for one SCU too, and an item is just its price', async (draw) => {
  const cargo = await draw({ ...agricard(), ...CALLED });
  for (const what of [/buy/i, /8,000/, /per SCU/, /Samson & Son's/]) assert.match(cargo, what);
  const item = await draw({ ...service.card(service.api.search('LH86 Pistol')[0].id), ...CALLED });
  for (const what of [/410/, /buy/i, /700/]) assert.match(item, what);
  assert.doesNotMatch(item, /per SCU/);
});
inAll('what the game has to say is not a timer, so no time is up', async (draw) => {
  const said = await draw({ kind: 'timer', timers: [{ text: '10 minutes left for "Small cargo haul"', until: null, late: false }, { text: 'ROC claim', until: Date.now(), late: false }] });
  assert.match(said, /10 minutes left for "Small cargo haul".*ROC claim.*Time is up/);
  assert.equal(times(said, /Time (is|was) up/g), 1);
  assert.match(await draw({ kind: 'timer', timers: [{ text: 'ROC claim', until: Date.now() - 5 * MIN, late: true }] }), /ROC claim.*Time was up at \d/);
});
inAll('what has no room is counted, so that nobody takes the rest for all of it', async (draw) => {
  const names = [...'abcdefghijkl'].map((x) => x.toUpperCase() + x + x); // twelve of each
  const MANY = {
    'things on the screen': { kind: 'list', rows: names.slice(0, 7).map((name) => ({ ...BOOT, id: name, name })), more: 5 },
    timers: { kind: 'timer', timers: names.map((text) => ({ text, until: null, late: false })) },
    'lines of a page': { kind: 'page', ok: true, title: 'Ranks read', lines: names.map((name) => `${name}: Member`), unsure: [] },
    'names it is not sure about': { kind: 'page', ok: true, title: 'Ranks read', lines: ['Rank: Member'], unsure: names },
  };
  const there = (said) => names.filter((n) => said.includes(n)).length;
  for (const [what, it] of Object.entries(MANY)) {
    const usual = await draw(it);
    assert.equal(there(usual) + Number(/and (\d+) more/.exec(usual)?.[1] ?? 0), names.length, `${what}: ${usual}`);
    highOf = (el) => (el === card ? 100 + 70 * there(words(card)) : LINE); // four of them fit on it
    const tight = await draw(it);
    assert.ok(there(tight) > 0, `${what}: ${tight}`);
    assert.equal(there(tight) + Number(/and (\d+) more/.exec(tight)?.[1] ?? 0), names.length, `${what} on a full card: ${tight}`);
    highOf = () => LINE;
  }
});
inAll('a card that is too high whatever it leaves out still says what counts', async (draw) => {
  highOf = (el) => (el === card ? 1000 : LINE);
  const [thing, list] = [await draw({ ...agricard(), ...CALLED }), await draw({ kind: 'list', rows: [agricard(), BOOT], more: 0 })];
  for (const what of [/Agricium/, /9,900/, /Ruin Station/]) { assert.match(thing, what); assert.match(list, what); }
  assert.match(list, /Old Boot|and 1 more/);
});
inAll('a page that was read says what was written down, what to set by hand and how to take it back', async (draw) => {
  const said = await draw({ kind: 'page', ok: true, title: '2 ranks read', lines: ['Covalex, hauling: Member, was Junior', 'Bounty hunting: Trainee'], unsure: ['Deliveries'] });
  for (const what of [/2 ranks read/, /Covalex, hauling/, /Member/, /was Junior/, /Trainee/, /Not sure/i, /Deliveries/, /by hand/i, /Take it back/i, /Progress, About you/]) assert.match(said, what);
  const not = await draw({ kind: 'page', ok: false, title: "The game isn't open", lines: ['Start it first'], unsure: [] });
  assert.match(not, /The game isn't open.*Start it first/);
  assert.doesNotMatch(not, /Take it back|Not sure/i);
});
inAll('a card that comes by itself names the key for the rest, as long as there is a rest and the helper asks for it', async (draw) => {
  const named = /Ctrl\W+Alt\W+K/;
  const hint = { hint: KEY };
  assert.match(await draw(agricard(), hint), named);
  assert.doesNotMatch(await draw(agricard()), named);
  assert.doesNotMatch(await draw({ ...agricard(), ...CALLED }, hint), named, 'this is the rest');
  assert.doesNotMatch(await draw({ ...BOOT, line: 'Item', buy: null }, hint), named, 'the key shows the same');
  for (const it of [{ kind: 'note', name: 'Reading the page…' }, { kind: 'list', rows: [agricard(), BOOT], more: 0, ...CALLED }]) assert.doesNotMatch(await draw(it, hint), named);
});
inAll('for pictures and checks a card can be opened, stand still and be drawn at another time', async (draw, look) => {
  const { [look]: { draw: fill } } = (await ui('looks/index.mjs')).LOOKS;
  const it = { ...agricard(), id: 'a picture' };
  const open = await draw({ ...it, ...CALLED });
  const root = document.createElement('div');
  const day = 86400000;
  const now = Math.max(...it.sell.map((o) => o.updatedAt)) + 40 * day;
  assert.notEqual(words(fill(root, it, { still: true })), open);
  assert.equal(words(fill(root, it, { still: true, full: true })), open);
  assert.match(words(fill(root, it, { still: true, now })), /40 days ago/);
  moved = 0;
  fill(document.createElement('div'), { ...it, id: 'another' }, { still: true });
  assert.equal(moved, 0);
});

const HAUL = { id: 'haul', kind: 'mission', name: 'Freight for Levski', line: 'Covalex, hauling', illegal: false, pay: '96,000 aUEC', can: 'yes', says: 'You can take this job', miss: null, ...CALLED };
inAll('a job that can not be done says why at once, what to do and what else, and in a list that something is in the way', async (draw) => {
  const warn = { state: 'maybe', text: 'At least 3 trips: your Cutlass Black holds 46 SCU, this is 96', do: 'Or take a ship with more room.', also: ['Not known: your rank with Covalex', 'Too much for one player'] };
  const { stays, ...closed } = HAUL; const said = await draw({ ...closed, tips: [], warn });
  for (const what of [/At least 3 trips: your Cutlass Black holds 46 SCU, this is 96/, /Or take a ship with more room\./, /Also not known: your rank with Covalex, and 1 more/]) assert.match(said, what);
  assert.doesNotMatch(said, /You can take/); assert.equal(times(said, /3 trips/g), 1);
  const fine = await draw({ ...closed, tips: [], warn: { state: 'yes', text: 'You can take it, and it fits in your Cutlass Black', do: null, also: [] } }); assert.match(fine, /You can take it, and it fits in your Cutlass Black/); assert.doesNotMatch(fine, /Also|null/);
  const rows = await draw({ kind: 'list', rows: [{ ...closed, tips: [], warn }, BOOT], more: 0 }); assert.match(rows, /Something to check first/); assert.doesNotMatch(rows, /You can take/);
});
const BRINGS = 'Seems like this was a pretty big one, you\'ll need a ship that can transport 32 SCU cargo containers and a heavy-duty tractor beam to move it all.';
inAll('an opened job says what to bring, however long the sentence about it is', async (draw) => {
  const said = await draw({ ...HAUL, tips: ['Nobody has asked for these crates in years.', 'The last pilot who tried came back without them.', BRINGS] });
  for (const what of [/heavy-duty tractor beam/, /32 SCU/]) assert.match(said, what);
});
/** What a card can say about something at most, each as its words stand there today. */
const DAYS = 86400000;
const offer = (price, place, more = {}) => ({ price, place, shop: 'Admin', system: 'Stanton', terminalId: price, updatedAt: Date.now() - 2 * DAYS, old: false, stockCode: 3, demand: price % 100, stock: null, ...more });
const NONE = { illegal: false, sell: [], sells: 0, offers: [], usualSell: null, here: null, piece: null, buy: null, rent: null, profit: null, glance: [], stats: [], risks: [], notes: [], ...CALLED };
const FULL = [
  [{ ...NONE, id: 'cargo', kind: 'commodity', name: 'Quantainium', line: 'Cargo, mineral', illegal: true, sells: 9, usualSell: 6444, profit: 3556,
    sell: [offer(9111, 'Levski, Delamar', { system: 'Nyx' }), offer(8222, 'Area 18, ArcCorp', { shop: 'TDD' }), offer(7333, 'Lorville, Hurston', { old: true, updatedAt: Date.now() - 100 * DAYS })],
    here: offer(5444, 'Grim HEX, Yela', { demand: 66 }), buy: offer(5555, 'Port Olisar, Crusader', { stock: 77 }), risks: ['It blows up after a while.'], notes: ['Wikelo wants 5 SCU for a helmet', 'Crafting material for 3 blueprints', 'Keep it for the goal "Worm"'] },
  [/Quantainium/, /illegal/i, /9,111/, /per SCU/, /Levski/, /Delamar/, /Admin office/, /2 days ago/, /room for 11 SCU/i, /here/i, /5,444/, /66 SCU/, /8,222/, /Area 18/, /7,333/, /Lorville/, /3 months (old|ago)/, /6,444/, /5,555/, /Port Olisar/, /77 SCU/, /3,556/, /It blows up after a while/, /Wikelo wants 5 SCU for a helmet/, /Crafting material for 3 blueprints/, /Keep it for the goal "Worm"/]],
  [{ ...NONE, id: 'gun', kind: 'item', name: 'P4-AR', line: 'Personal weapon', sells: 1, sell: [offer(2126, 'Everus Harbor, Hurston', { shop: 'Armor' })], piece: { worth: 1333.4 }, buy: offer(4252, 'Orison, Crusader', { shop: 'Kel-To', stockCode: 1 }), glance: ['Damage 12 a shot, 810 a minute'], stats: [{ label: 'Range', value: 2004, unit: ' m' }, { label: 'Weight', value: null }], notes: ['A blueprint exists for this'] },
    [/P4-AR/, /Personal weapon/, /2,126/, /Everus Harbor/, /Armor/, /one/i, /bring about/i, /1,333/, /4,252/, /Orison/, /Kel-To/, /sold out/, /Damage/, /12/, /810/, /Range 2,004 m/, /blueprint/i, /exists/]],
  [{ ...NONE, id: 'vest', kind: 'item', name: 'Field Vest', line: 'Torso armor', sells: 2, sell: [offer(612, 'Area 18, ArcCorp', { shop: 'CenterMass', terminalId: 5 }), offer(508, 'Lorville, Hurston', { shop: 'Tammany and Sons' })], here: offer(612, 'Area 18, ArcCorp', { shop: 'CenterMass', terminalId: 5 }) },
    [/Field Vest/, /here/i, /612/, /CenterMass/, /508/, /Lorville/]], // the city is not enough: it has many shops
  [{ ...NONE, id: 'ship', kind: 'ship', name: 'Vulture', line: 'Ship, salvage', buy: offer(2513700, 'Lorville, Hurston', { shop: 'New Deal' }), rent: offer(69457, 'Levski, Delamar', { shop: "Teach's Rentals", system: 'Nyx' }), stats: [{ label: 'Cargo', value: 12, unit: ' SCU' }, { label: 'Crew', value: '1' }] },
    [/Vulture/, /Ship, salvage/, /buy/i, /2,513,700/, /Lorville/, /New Deal/, /rent/i, /69,457/, /a day/, /Levski/, /Teach's Rentals/, /Cargo 12 SCU/, /Crew 1/]],
  [{ id: 'job', kind: 'mission', name: 'Data heist', line: 'Hurston Dynamics, mercenary', illegal: true, pay: 'About 170,000 to 479,500 aUEC', can: 'no', says: "You can't take this job yet", miss: 'the rank Member with them', tips: ['You fight on foot here.', 'Can reward a blueprint.', 'Bring a friend, it is a long way down.'], ...CALLED },
    [/Data heist/, /illegal/i, /Hurston Dynamics, mercenary/, /about 170,000 to 479,500/i, /aUEC/, /You can't take (it|this job) yet/, /the rank Member with them/i, /on foot/, /blueprint/i, /Bring a friend, it is a long way down/]],
];
for (const look of LOOKS) {
  test(`The panel, ${look}: opened, it says everything that is known`, async () => {
    for (const [it, facts] of FULL) { const said = await panel(it, look); for (const what of facts) assert.match(said, what); }
  });
}
test('The panel, slim: of a long briefing it keeps two short sentences, and from the others what a player has to know before they take the job', async () => {
  const LONG = 'and it would be a real shame if anything went wrong along the way, because people are counting on every single crate of it out there this week.';
  const job = async (...tips) => { await panel({ ...HAUL, tips }); return { told: all('.told p', card).map(words), facts: all('.facts dl > div', card).map((x) => x.children.map(words)).slice(1) }; }; // the first is who gives it
  assert.deepEqual(await job('One.', `Two, ${LONG}`, 'Three.', 'Four.'), { told: ['One.', 'Three.'], facts: [] });
  for (const [text, ...facts] of [
    [BRINGS, ['Bring', 'heavy-duty tractor beam'], ['Containers', '32 SCU']],
    [`They got cargo (8 SCU or smaller) ready for you, ${LONG}`, ['Containers', 'up to 8 SCU']],
    [`Hold containers up to 16 SCU in size, ${LONG}`, ['Containers', 'up to 16 SCU']],
    [`Remove the parts by hand with a tractor beam and sell 100 SCU of it, ${LONG}`, ['Bring', 'tractor beam']],
    [`If you could bring a salvaging tool with enough canisters of RMC, ${LONG}`, ['Bring', 'salvaging tool and RMC']],
    [`Reminder, all the materials must be refined before delivery, ${LONG}`, ['Materials', 'must be refined']],
    [`There is a bonus of (varies) MG Scrip for the main contractor, ${LONG}`, ['Bonus', 'MG Scrip']],
  ]) assert.deepEqual(await job(text), { told: [], facts }, text);
  assert.deepEqual(await job(BRINGS, `Bring a heavy-duty tractor beam, ${LONG}`), { told: [], facts: [['Bring', 'heavy-duty tractor beam'], ['Containers', '32 SCU']] }, 'once is enough');
  assert.deepEqual(await job('Bring a handheld tractor beam.'), { told: ['Bring a handheld tractor beam.'], facts: [] }, 'a sentence that is there needs no fact');
  assert.deepEqual(await job('One.', 'Two.', 'You have something to protect here, not only enemies to kill.'), { told: ['One.', 'Two.'], facts: [['Goal', 'protect, not only kill']] }, 'this one is not in the game, the helper worked it out');
});
test('The panel, slim: a list that is too high loses its last lines, and a heading that lost all of its own goes too', async () => {
  const names = ['Aaa', 'Bbb', 'Ccc', 'Ddd', 'Eee', 'Fff', 'Ggg'];
  highOf = (el) => (el === card ? 100 + 70 * all('.found section', card).length : LINE); // the line that counts the others needs room too
  const said = await panel({ kind: 'list', rows: names.map((name) => ({ ...BOOT, id: name, name })), more: 2 });
  assert.deepEqual([names.filter((n) => said.includes(n)), /and \d+ more/.exec(said)?.[0]], [['Aaa', 'Bbb', 'Ccc'], 'and 6 more']);
  highOf = (el) => (el === card ? 1000 : LINE);
  await panel(FULL[1][0]);
  assert.ok(all('section', card).length > 0);
  for (const part of all('section', card)) assert.notEqual(words(part.children[1]), '', words(part));
});

// --- Three people have tried to break the looks. What they found, so that it stays cured ---
const old = (price, place, months, more = {}) => offer(price, place, { old: true, updatedAt: Date.now() - months * 31 * DAYS, ...more });
const RIFLE = { ...NONE, id: 'smg', kind: 'item', name: 'P8-SC SMG', line: 'Personal weapon', stays: null };
inAll('a job that has most likely left the game says so once, and what else is in its way does not look like the reason', async (draw) => {
  const job = (miss, can) => draw({ ...HAUL, stays: null, tips: [], can, says: 'You will probably not find this job any more', miss });
  for (const miss of ['probably no longer in the game', 'probably no longer in the game and 19 more things']) {
    const said = await job(miss, 'ask');
    assert.match(said, /probably (not find|gone)/i);
    assert.doesNotMatch(said, /no longer|more things/);
  }
  for (const [miss, rest] of [['takes a CrimeStat of 1 or more and 1 more thing', 'takes a CrimeStat of 1 or more$'], ['the rank Member with them and 2 more things', 'the rank Member with them and 1 more thing$'], ['after other jobs and 4 more things', 'after other jobs and 3 more things$']]) {
    const said = await job(miss, 'no');
    assert.match(said, new RegExp(`also:? ${rest}`, 'i'), 'one of these things is what the card is headed with');
    assert.doesNotMatch(said, /\bwhy\b/i);
  }
  assert.match(await draw({ ...HAUL, tips: [], can: 'no', says: "You can't take this job yet", miss: 'the rank Member with them and 1 more thing' }), /the rank Member with them and 1 more thing/i);
});
inAll('a place in another star system is never named without it, and once, however little room there is', async (draw) => {
  const near = offer(9999, 'Area 18, ArcCorp');
  for (const [place, system] of [['Ruin Station', 'Pyro'], ['Endgame, Pyro IV', 'Pyro'], ['Stanton Gateway (Pyro)', 'Pyro'], ['Levski, Delamar', 'Nyx'], ['ARC-L4 Faint Glen Station, ArcCorp', 'Nyx']]) {
    const far = offer(5555, place, { system });
    const it = { ...NONE, id: 'far', kind: 'commodity', name: 'Stims', line: 'Cargo', sells: 1 };
    for (const [what, thing] of Object.entries({ best: { ...it, sell: [far] }, next: { ...it, sell: [near, far] }, buy: { ...it, buy: far }, 'in a list': { kind: 'list', rows: [{ ...it, sell: [far] }], more: 0 }, 'to buy in a list': { kind: 'list', rows: [{ ...it, buy: far }], more: 0 } })) {
      for (const high of [LINE, 2 * LINE]) {
        highOf = (el) => (el === card ? LINE : high);
        const said = await draw(thing);
        assert.equal(times(said, new RegExp(system, 'g')), 1, `${what}, ${high / LINE} lines: ${said}`);
      }
    }
  }
});
inAll('with old reports only, nobody is sent away from a shop that pays as much', async (draw) => {
  const [best, here] = [old(1571, 'Stanton Gateway (Pyro)', 2, { system: 'Pyro' }), old(1572, 'ARC-L4 Faint Glen Station, ArcCorp', 2.2)];
  const first = async (best) => (await draw({ ...NONE, stays: null, id: 'ore', kind: 'commodity', name: 'Hephaestanite', line: 'Cargo', sells: 2, sell: [best, here], offers: [best, here], here })).match(/1,57\d/)[0];
  assert.equal(await first(best), '1,572');
  assert.equal(await first({ ...best, old: false, updatedAt: Date.now() }), '1,571', 'one new report counts more than any old one');
});
inAll('a place that pays more says why it is not the first one', async (draw) => {
  const said = await draw({ ...RIFLE, ...CALLED, sells: 3, sell: [offer(253, 'Area 18, ArcCorp'), old(987, 'Lorville, Hurston', 3), old(1512, 'Orison, Crusader', 4)] });
  for (const what of [/but 3 months old 987/, /but 4 months old 1,512/]) assert.match(said, what);
  assert.doesNotMatch(await draw({ ...RIFLE, ...CALLED, sells: 2, sell: [offer(253, 'Area 18, ArcCorp'), old(200, 'Lorville, Hurston', 3)] }), /\bbut\b/);
});
inAll('a shop that was full six days ago is not called full now', async (draw) => {
  const shut = offer(9000, 'Area 18, ArcCorp', { stockCode: 7, updatedAt: Date.now() - 6 * 24 * HOUR });
  const gold = { ...NONE, id: 'gold', kind: 'commodity', name: 'Gold', line: 'Cargo', sells: 1, sell: [shut] };
  for (const it of [gold, { ...gold, here: shut }, { ...gold, sell: [offer(9500, 'Orison, Crusader'), shut] }, { kind: 'list', rows: [gold, { ...gold, id: 'too' }], more: 0 }]) {
    for (const more of [{}, CALLED]) {
      const said = await draw({ ...it, ...more });
      assert.match(said, /full/i);
      assert.match(said, /\d days ago/);
      assert.doesNotMatch(said, /\bnow\b/);
    }
  }
});
inAll('of a page every value has its name, and only what was written down can be taken back', async (draw) => {
  const said = await draw({ kind: 'page', ok: true, title: 'Your money and your CrimeStat read', lines: ['214,500 aUEC', 'CrimeStat 4'], unsure: ['Covalex', 'Red Wind'] });
  for (const what of [/Money 214,500 aUEC/, /CrimeStat 4/, /Take it back in the helper's window, under Progress, About you/, /Set them by hand/]) assert.match(said, what);
  assert.match(await draw({ kind: 'page', ok: true, title: '1 rank read', lines: ['Covalex: Member'], unsure: ['Red Wind'] }), /Set it by hand/);
  const nothing = await draw({ kind: 'page', ok: true, title: 'Nothing new here', lines: ['Your money read, all as the helper had it'], unsure: [] });
  assert.match(nothing, /all as the helper had it/);
  assert.doesNotMatch(nothing, /Take it back/);
});
inAll('such a list also says what is risky, and how rough the pay of a job is', async (draw) => {
  const jobs = ['About 26,000 aUEC', 'About 44,000 to 925,500 aUEC'].map((pay, i) => ({ ...HAUL, id: i, name: `Job ${i}`, pay }));
  await draw({ kind: 'list', rows: [{ ...NONE, id: 'q', kind: 'commodity', name: 'Quantainium', line: 'Cargo', sells: 1, sell: [offer(9111, 'Area 18, ArcCorp')], risks: ['It blows up after a while.'] }, ...jobs], more: 0 });
  const row = (name) => about(name, ['Quantainium', 'Job 0', 'Job 1'].filter((x) => x !== name));
  assert.match(row('Quantainium'), /Risky/);
  assert.match(row('Job 0'), /about 26,000/i);
  for (const what of [/about 44,000/i, /to 925,500/]) assert.match(row('Job 1'), what);
});
inAll('a list without a single number names no unit and no best place', async (draw) => {
  const thing = (id) => ({ ...NONE, id, kind: 'item', name: id, line: 'Item' });
  assert.doesNotMatch(await draw({ kind: 'list', rows: [thing('One'), thing('Two')], more: 0 }), /aUEC|best/i);
  assert.doesNotMatch(await draw({ kind: 'list', rows: [thing('One')], more: 0 }), /aUEC|best/i);
  assert.match(await draw({ kind: 'list', rows: [thing('One'), { ...thing('Two'), buy: offer(4252, 'Orison, Crusader') }], more: 0 }), /aUEC/);
});
inAll('a number of money has its unit, and a gun is told in words', async (draw) => {
  assert.match(await draw({ ...NONE, id: 'gem', kind: 'commodity', name: 'Hadanite', line: 'Cargo', sells: 1, sell: [offer(9111, 'Area 18, ArcCorp')], piece: { worth: 1333.4 } }), /bring about 1,333 aUEC/i);
  const said = await draw({ ...RIFLE, ...CALLED, line: 'Ship gun', stats: [{ label: 'DPS', value: 535.9 }, { label: 'DPS over 60s', value: 111.9 }] });
  for (const what of [/Damage a second 536/, /Damage a second, over a minute 112/]) assert.match(said, what);
  assert.doesNotMatch(said, /DPS/);
  assert.match(await draw({ ...RIFLE, ...CALLED, glance: ['Damage 12 a shot, 810 a minute', '162 damage a second'] }), /Damage a second 162/);
});
inAll('what a job asks for is there, whatever else its sentence says', async (draw) => {
  for (const [text, ...asks] of [
    ["This route is a longer one so make sure you have enough fuel and don't forget a handheld tractor beam.", /enough fuel/, /handheld tractor beam/],
    ['We strongly advise you bring some backup with you and heavy-duty tractor beam to retrieve the client’s goods.', /backup/, /heavy-duty tractor beam/],
    ['We will need three fuses replaced and if you could bring a salvaging tool with enough canisters of RMC to fix around three pipes that should take care of the rest.', /three fuses/, /salvaging tool/, /RMC/],
    ['These will be your targets as they cannot be destroyed by energy weapons, you will need to bring ballistic or ordnance to be effective.', /ballistic or ordnance/],
    ['Our in-house combat analysts recommend bringing around three wingmen in combat-ready ships to confront any hostile forces you might encounter.', /three wingmen/],
  ]) { const said = await draw({ ...HAUL, tips: ['One.', 'Two.', text] }); for (const what of asks) assert.match(said, what); }
});
test('The panel, slim: "best of" counts only places with a new report, and an older one that pays more stands below it', async () => {
  const at = (...offers) => panel({ ...RIFLE, sells: offers.length, sell: offers.slice(0, 3), offers, here: offers[0] });
  const [here, second, third, older] = [offer(253, 'Area 18, ArcCorp'), offer(250, 'Lorville, Hurston'), offer(240, 'Area 18, ArcCorp', { shop: 'Casaba' }), old(1512, 'Orison, Crusader', 3)];
  assert.match(await at(here, second), /Best of 2 places/);
  assert.match(await at(here, second, third), /Best of 2 places/, 'two shops of one city are one place');
  assert.match(await at(here, second, third, older), /Best of 2 places.*NEXT Orison but 3 months old 1,512$/, 'also when it is not among the first three');
  assert.match(await at(here, older), /Only new report.*NEXT Orison but 3 months old 1,512$/);
  assert.match(await at(here, old(200, 'Orison, Crusader', 3)), /Only new report, Admin office, 2 days ago 253$/);
  assert.match(await at(here), /The only place known/);
  assert.match(await at(old(253, 'Area 18, ArcCorp', 3), old(250, 'Lorville, Hurston', 4)), /Only old reports/);
  assert.match(await at(old(253, 'Area 18, ArcCorp', 3)), /The only place known, Admin office, 3 months old/);
  assert.match(await panel({ ...RIFLE, ...CALLED, sells: 4, sell: [here, second, offer(249, 'Everus Harbor, Hurston')], offers: [here, second, older], here }), /NEXT Lorville 2 days ago 250 Orison but 3 months old 1,512/, 'opened, a new report comes first');
});
test('The panel, slim: the profit is that of one SCU, and the usual price does not count places that paid less', async () => {
  const said = await panel(FULL[0][0]);
  assert.match(said, /3,556 profit per SCU/);
  assert.match(said, /Usual price 6,444/);
});

// The page around the looks
const sizes = () => asked.filter(([name]) => name === 'panelSize').map(([, turn]) => turn);
test('The panel: of cards that come quickly one after the other only the newest is drawn, whatever they look like', async () => {
  const [first, second, third] = [agricard(), service.card(service.api.search('LH86 Pistol')[0].id), BOOT];
  await panel(first);
  asked.length = 0;
  for (const [turn, what, look] of [[20, second, 'price'], [21, first, 'slim'], [22, third, 'drawing']]) send('card', { turn, card: what, look, hint: null });
  await settled();
  assert.deepEqual(sizes(), [22]);
  assert.match(words(card), /Old Boot/);
  assert.equal(wears, 'looks/drawing.css');
  for (const [turn, what] of [[23, first], [24, second]]) send('card', { turn, card: what, look: 'drawing', hint: null });
  await settled();
  assert.deepEqual(sizes(), [22, 24]);
  assert.match(words(card), /LH86 Pistol/);
});
test('The panel: another look waits for its own stylesheet, and the old card is not seen in it', async () => {
  await panel(BOOT, 'slim');
  asked.length = 0;
  send('card', { turn: 30, card: BOOT, look: 'price', hint: null });
  assert.deepEqual([one('#look', document.body).href, wears, words(card), card.className, sizes()], ['looks/price.css', null, '', '', []]);
  await settled();
  assert.deepEqual([wears, sizes()], ['looks/price.css', [30]]);
  assert.match(words(card), /Old Boot/);
});
test('The panel: to another look and back before that one has come, and the card still waits for its own stylesheet', async () => {
  for (const there of [['price', 'slim'], ['drawing', 'price', 'slim', 'price']]) {
    await panel(BOOT, there.at(-1));
    measured.length = 0;
    there.forEach((look, i) => send('card', { turn: 40 + i, card: BOOT, look, hint: null }));
    await settled();
    assert.deepEqual(measured, [`looks/${there.at(-1)}.css`]);
  }
});
test('The panel: a stylesheet that can not be read just now is asked for again, and until it is there no card is drawn', async () => {
  const until = async (done) => { for (let i = 0; i < 100 && !done(); i++) await new Promise((r) => setTimeout(r, 10)); };
  await panel(BOOT, 'slim');
  [measured.length, asked.length, shut] = [0, 0, 2];
  send('card', { turn: 50, card: BOOT, look: 'price', hint: null });
  await until(() => measured.length);
  assert.deepEqual([measured, words(card).slice(0, 8)], [['looks/price.css'], 'Old Boot'], 'another program had it for a moment');
  shut = Infinity;
  send('card', { turn: 51, card: BOOT, look: 'drawing', hint: null });
  await until(() => measured.length > 1);
  assert.deepEqual([words(card), last('panelSize').slice(0, 3)], ['', [51, 0, 0]], 'black letters on nothing are worse than no card');
  shut = 0;
  await panel(BOOT, 'drawing', { turn: 52 });
  assert.deepEqual([wears, last('panelSize')[0]], ['looks/drawing.css', 52]);
  assert.match(words(card), /Old Boot/);
});
test('The panel: a look it does not know is the slim one', async () => {
  const slim = [await panel(agricard()), card.className];
  for (const look of ['neon', '', undefined, null, 'toString', '__proto__']) {
    await panel(BOOT, 'price');
    assert.deepEqual([await panel(agricard(), look), wears], [slim[0], 'looks/slim.css'], String(look));
    assert.ok(card.className.startsWith(slim[1].split(' ')[0]));
  }
});
test('The panel: it hears the first card while its letters are still on their way, and draws it when they are there or can not come', async () => {
  let come;
  letters = () => new Promise((yes, no) => { come = { yes, no }; });
  await panel(BOOT);
  assert.deepEqual(sizes(), [], 'measured in other letters it would be too large or too small');
  come.yes();
  await settled();
  assert.deepEqual(sizes(), [7]);
  await panel(agricard(), 'slim', { turn: 8 });
  come.no(new Error('this Windows has no such letters'));
  await settled();
  assert.deepEqual(sizes(), [7, 8]);
});

// --- All of them ---
inAll('how old a report is reads as in the window: whole days, and hours below that', async (draw, look) => {
  const [{ [look]: { draw: fill } }, { howOld }] = [(await ui('looks/index.mjs')).LOOKS, await ui('parts/say.mjs')];
  const now = new Date(2026, 11, 24, 8, 30).getTime();
  const it = agricard();
  for (const [hours, text] of [[0, 'just now'], [0.5, '30 min ago'], [5, '5 h ago'], [23.9, '23 h ago'], [25, '1 day ago'], [47, '1 day ago'], [49, '2 days ago'], [59 * 24, '59 days ago'], [70 * 24, '2 months ago']]) {
    const updatedAt = now - hours * HOUR;
    const said = words(fill(document.createElement('div'), { ...it, id: text, sell: [{ ...it.sell[0], updatedAt }], here: null, buy: null }, { still: true, now }));
    assert.ok(said.includes(hours ? text : 'now'), `${hours} h: ${said}`); // a shop that is full is "full now"
    assert.equal(howOld(updatedAt, 'ago', now), text, 'the window says the same');
  }
});
test('The panel, slim: a tool for the hands has the sign of what is held in both hands, not the one of any thing', async () => {
  const { slim: { draw } } = (await ui('looks/index.mjs')).LOOKS;
  const signOf = (line, name) => draw(document.createElement('div'), { ...RIFLE, id: name, name, line, sells: 1, sell: [offer(253, 'Area 18, ArcCorp')] }, { still: true }).querySelector('svg').getAttribute('class');
  assert.deepEqual([['Personal weapon', 'P4-AR Rifle'], ['Handheld tool', 'Cambio SRT'], ['Item', 'Ship in a Bottle']].map((x) => signOf(...x)), ['rifle', 'rifle', 'item']);
});
