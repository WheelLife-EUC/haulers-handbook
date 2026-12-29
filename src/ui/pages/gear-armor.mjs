// Armor: what to wear. The answer is a whole suit from one counter; its five pieces stand on the body, the three classes as bars under the answer, and on one scale how much cold and heat it bears beside the two suits for worlds where it is not enough. A pressed piece shows what could take its place, "All 411 pieces" everything there is.
import { a, ages, and, answer, bars, block, button, buyAt, buyWay, card, empty, h, info, inline, kept, link, liters, main, num, pick, price, ranges, rows, sceneFor, slots, small, start, where } from '../parts/index.mjs';
import { at, behind, cost, counter, dated, door, free, inYour, known, moreGear, named, near, oneOf, onlyHere, paid, since, toShop } from './shared-gear.mjs';

export const title = 'Which armor should I wear?';
export const lists = ['gear'];

const CLASSES = { light: 'Light', medium: 'Medium', heavy: 'Heavy' };
const WEIGHTS = { ...CLASSES, super: 'Super heavy', flight: 'Flight suits', none: 'Without a class' };
const KINDS = { helmet: ['Helmet', 'Helmets', 'helmet'], torso: ['Torso', 'Torso armor', 'torso'], arms: ['Arms', 'Arm armor', 'arm'], legs: ['Legs', 'Leg armor', 'legs'], undersuit: ['Undersuit', 'Undersuits', 'suit'], backpack: ['Backpack', 'Backpacks', 'pack'] };
const EXTREME = ['cold', 'hot'];
/** The class picked last stands there again at the next visit. */
let last = null;
const WORN = { ...CLASSES, super: 'Super heavy', cold: 'Cold', hot: 'Heat' };
const wear = (view) => oneOf(view.params.wear, WORN, last);
/** Another class: every way to one goes through here, else the one picked last would come back at once. */
const change = (view, w) => () => { if (!EXTREME.includes(w)) last = w === 'medium' ? null : w; view.set({ wear: w, swaps: null, piece: null, colors: null }); };

export async function load(view) {
  const o = free(view); const ask = (w, parts) => view.call('suit', w, { ...o, ...(parts && { parts }) }); const { swaps } = view.params;
  const names = [...Object.keys(CLASSES), ...EXTREME]; const [all, first, ...suits] = await Promise.all([view.call('gear', { tab: 'armor', ...o }), ask(wear(view)), ...names.map((w) => ask(w))]);
  // Pieces that were changed stay within the class that is worn, also when the suit then costs more than the money there is.
  const s = first && swaps && Object.keys(swaps).length ? { ...await ask(first.whole ? first.weight : null, swaps), whole: first.whole } : first;
  // A piece the player has costs nothing: one of the two of the first day, or one with a tick in a packing list. What only lies somewhere is told, but counts.
  return { suit: s && { ...s, start: !s.whole, parts: s.parts.map((p) => ({ ...p, own: p.have != null, lies: p.have?.place ?? p.stash[0]?.place ?? null })) }, of: Object.fromEntries(suits.map((x, k) => [names[k], x])), all };
}

const span = (x) => `${num(x.cold)} to ${num(x.hot)} °C`;
/** "Novikov" of the suit whose pieces are the Novikov Exploration Suit and the Novikov Helmet. */
const model = (s) => s.parts.find((p) => p.slot === 'undersuit').plain.replace(/ (Exploration )?Suit$/, '');
/** Where all of it is bought: one counter, or two of them with what each one has. */
function counters(s) {
  if (s.shops.length < 2) return at(s, true);
  const together = s.shops.every((x) => x.place === s.shops[0].place); const each = s.shops.map((x) => `${num(x.n)} at ${together ? counter(x) : buyAt(x, counter(x))}`);
  return together ? `${and(each)}, ${where(s.shops[0])}` : `${and(each)}, ${where(s.shops.find((x) => !x.here)).split(', ').slice(1).join(', ')}`;
}

// --- The answer ---
const the = (parts) => and(parts.map((p) => `the ${KINDS[p.slot][0].toLowerCase()}`));
function head(view, { suit: s, of }) {
  if (!s) { const w = wear(view); const what = { super: 'super heavy suit', cold: 'suit for the cold', hot: 'suit for the heat' }[w] ?? `${w ?? 'medium'} suit`; return empty({ at: 'column', words: `No counter has a whole ${what}`, main: main({ sign: 'list', words: 'Show the pieces', go: () => view.set({ list: 'all', weight: WEIGHTS[w] ? w : null }) }) }); }
  const mine = s.parts.filter((p) => p.have === 'start'); const cheap = of.light ?? of.medium; const tick = 'Ticks stay until you change them.';
  if (s.start && !s.cost) return answer({ at: 'column', by: 'Your money buys no whole suit yet', words: 'Keep what you started with', lines: ['Your undersuit and helmet are enough to go out into space.', `${CLASSES[cheap.weight]} armor costs ${num(cheap.cost)} aUEC, ${num(cheap.lacks)} more than you have.`] });
  const extreme = EXTREME.includes(s.weight); const name = extreme ? a(`${model(s)} suit`) : `${s.weight} armor`; if (!s.cost) return answer({ at: 'column', by: 'You have all of it', words: `Wear your ${extreme ? `${model(s)} suit` : name}`, lines: [tick] });
  const dear = !wear(view) && s.weight === 'light' && of.medium;
  const ticked = s.parts.filter((p) => p.own && p.have !== 'start' && !p.lies);
  return answer({ at: 'column', by: s.shops.length > 1 ? 'Your suit, from two counters' : 'Whole suit from one counter', words: s.start ? 'Start with an undersuit and a helmet for' : `Wear ${name} for`, number: num(s.cost), unit: 'aUEC', rest: counters(s),
    lines: [known(s.oldest), s.start && 'With both you can go out into space. The undersuit alone takes 5% off a hit.', extreme && 'Two pieces cover the whole body. Your suit shows the temperature outside.', mine.length > 0 && `${start(the(mine))} ${mine.length > 1 ? 'are' : 'is'} yours from the start, look in your room.`,
      dear && `Medium armor costs ${num(dear.cost)} aUEC, more than you have.`, ticked.length > 0 && `You have ${the(ticked)} already.`, ...s.parts.filter((p) => p.lies).map((p) => `You have ${the([p])} ${inYour(p.lies)} already.`), s.lacks > 0 && `${num(s.lacks)} aUEC are missing.`] });
}
const ABOUT = { hit: ['What it takes off a hit', ['Armor protects the part of the body it covers. The undersuit under it takes 5% off.', 'With a helmet it lets you go out into space.']], heat: ['Cold and heat', [`The weakest piece counts here. The undersuit alone stands ${num(-30)} to 60 °C.`]], room: ['Room', ['What all pockets hold together, worked out from the game files. A backpack comes on top.']] };
const about = (what) => info({ about: ABOUT[what][0], title: ABOUT[what][0], lines: ABOUT[what][1] });
const room = (s) => s.liters > 0 && inline([h('span.quiet', `Its pockets hold ${num(Math.round(s.liters))} liters `, about('room'))]);
function classes(view, { suit, of }) {
  return block({ title: h('span', 'What it takes off a hit ', about('hit')), key: 'classes', parts: [bars({ look: 'rows', about: 'What each class takes off a hit, and what it costs', key: 'class', max: 50, rows: Object.keys(CLASSES).filter((w) => of[w]).map((w) => ({ id: w, value: of[w].less, name: CLASSES[w], number: `${num(of[w].less)}%`, more: of[w].cost ? num(of[w].cost) : 'yours', here: suit?.weight === w, tone: suit?.weight === w ? 'best' : 'plain', go: change(view, w) })) }), dated(Object.keys(CLASSES).filter((w) => of[w]?.cost).map((w) => ({ updatedAt: of[w].oldest })))] });
}

// --- The pieces ---
const put = (view, slot, id) => view.set({ swaps: { ...view.params.swaps, [slot]: id } });
function pieces(view, { suit: s }) {
  const extreme = EXTREME.includes(s.weight); const { piece } = view.params;
  return slots({ kind: 'body', key: 'piece', high: view.form === 'wide' ? 330 : null, about: 'The pieces of the suit', slots: s.parts.map((p) => ({ id: p.slot, piece: extreme && p.slot === 'undersuit' ? ['torso', 'arms', 'legs', 'undersuit'] : p.slot, name: extreme && p.slot === 'undersuit' ? 'Suit' : KINDS[p.slot][0], part: extreme ? p.plain : p.label, price: p.own ? 'yours' : num(p.price), lit: piece === p.slot, go: extreme ? ['gear', { id: p.id }] : () => view.set({ piece: piece === p.slot ? null : p.slot, colors: null }) })) });
}
/** The colors in which the counter has each piece. The numbers of a piece are the same in all of them, only the price can differ. */
function colors(view, { suit: s }) {
  const least = (p) => Math.min(...p.colors.map((c) => c.price));
  const row = (p) => ({ id: p.slot, name: KINDS[p.slot][0], picture: KINDS[p.slot][2], line: p.plain, number: p.own ? 'yours' : num(p.price),
    button: !p.own && p.colors.length > 1 && pick({ look: 'menu', about: `Color of the ${KINDS[p.slot][0].toLowerCase()}`, key: `color ${p.slot}`, value: p.id, rows: p.colors.map((c) => ({ value: c.id, words: c.color ?? 'Plain', line: c.price > least(p) ? `${num(c.price - least(p))} aUEC more` : null })), onpick: (id) => put(view, p.slot, id) }) });
  return card({ key: 'colors', title: `Colors at ${door(s)}`, line: ['Only the price can change with the color.', s.oldest && start(ages([{ updatedAt: s.oldest }]))].filter(Boolean), parts: [rows({ about: 'The colors of each piece', key: 'colors', rows: s.parts.map(row) })], link: { sign: 'close', words: 'Close', key: 'close colors', go: () => view.set({ colors: null }) } });
}
/** The tick that says the player has a thing is the one of the packing lists. */
async function lost(view, p) { await view.call('setHave', p.id, false); view.toast(`${p.plain} is on the shopping list again.`, { undo: () => view.call('setHave', p.id, true) }); }
async function got(view, p) { await view.call('setHave', p.id, true); view.toast(`${p.plain} is off the shopping list.`, { undo: () => view.call('setHave', p.id, false) }); }
/** What could take the place of a piece: the same class, held against each other by the cold and heat they bear. */
function instead(view, { suit: s, all }) {
  const { piece } = view.params; const now = s.parts.find((p) => p.slot === piece); const fits = all.rows.filter((r) => r.kind === piece && (piece === 'undersuit' ? !r.weight : r.weight === s.weight)); const sold = fits.filter((r) => r.sold).sort((x, y) => x.pick.total - y.pick.total);
  const row = (r) => { const worn = r.key === now.key || r.looks > 1 && now.plain === r.name; return { id: r.key, name: r.name, line: r.key === now.key && now.own ? (now.have === 'start' ? 'yours from the start' : 'yours') : cost(worn ? now : r.pick, near(r.pick)), low: r.cold, high: r.hot, words: span(r).replace(' °C', ''), here: worn, tone: worn ? 'best' : 'plain', go: worn ? ['gear', { id: now.id }] : () => put(view, piece, r.pick.id ?? r.id) }; };
  const more = kept('more pieces', false); const shown = more.value ? sold : sold.slice(0, 6);
  return card({ key: 'instead', title: `${piece === 'undersuit' ? '' : `${CLASSES[s.weight] ?? ''} `}${KINDS[piece][1].toLowerCase()} in shops`.trim().replace(/^./, (c) => c.toUpperCase()), line: ['Press one to put it into your suit. The bars show the cold and heat it bears.', start(since(shown.map((r) => r.pick)))],
    parts: [ranges({ about: 'What could take its place', key: 'instead', from: -100, to: 125, marks: [-100, 0, 100], unit: ' °C', rows: shown.map(row) })],
    link: [sold.length > 6 && { sign: more.value ? 'up' : 'plus', words: more.value ? 'Fewer' : `${num(sold.length - 6)} more`, key: 'more pieces', go: () => { more.value = !more.value; view.redraw(); } }, fits.length > sold.length && { words: `${num(fits.length - sold.length)} not in shops`, go: () => view.set({ list: 'all', kind: piece, weight: piece === 'undersuit' ? 'none' : s.weight, from: null, out: true }) }, now.own ? { sign: 'noeye', words: 'I lost it', key: 'lost', go: () => lost(view, now) } : { sign: 'check', words: 'I have it', key: 'have', go: () => got(view, now) }, { sign: 'close', words: 'Close', key: 'close piece', go: () => view.set({ piece: null }) }] });
}

// --- Where a normal suit is not enough, and what one carries on the back ---
function worlds(view, { suit: s, of }) {
  const row = (w) => of[w] && { id: w, name: model(of[w]), line: of[w].cost ? cost({ price: of[w].cost, updatedAt: of[w].oldest }, near(of[w])) : 'yours', low: of[w].cold, high: of[w].hot, here: s?.weight === w, tone: s?.weight === w ? 'best' : 'plain', go: change(view, w) };
  const normal = s && !EXTREME.includes(s.weight) ? s : of.medium; const extreme = EXTREME.map(row).filter(Boolean); if (!normal && !extreme.length) return null;
  return card({ key: 'worlds', title: h('span', 'Very cold or hot worlds ', about('heat')), parts: [ranges({ about: 'What each suit bears', key: 'worlds', from: -225, to: 225, marks: [-225, 0, 225], unit: ' °C', rows: [normal && { id: 'own', name: s === normal ? 'This suit' : 'Medium armor', low: normal.cold, high: normal.hot, here: s === normal, tone: s === normal ? 'best' : 'plain', go: s === normal ? null : change(view, 'medium') }, ...extreme] }), dated(EXTREME.filter((w) => of[w]?.cost).map((w) => ({ updatedAt: of[w].oldest })))] });
}
function backpack(view, { suit: s, all }) {
  const p = s?.pack; const count = all.rows.filter((r) => r.kind === 'backpack').length; if (!p) return null;
  return card({ key: 'pack', size: 's', title: `A ${s.weight} backpack`, number: num(Math.round(p.liters)), unit: 'liters more', line: [p.name, p.have ? 'You have it.' : inline([price(p.offer), buyWay(p.offer)])], link: [!p.have && { sign: 'search', words: 'How to get it', go: ['gear', { id: p.id }] }, { sign: 'list', words: `All ${num(count)} backpacks`, key: 'all packs', go: () => view.set({ list: 'all', kind: 'backpack', weight: null, from: null, by: null, out: null }) }], side: 'pack' });
}

// --- All 411 pieces ---
const BY = { price: 'Price', less: 'Takes off a hit', store: 'Room', cold: 'Cold down to', hot: 'Heat up to' };
const FROM = { all: ['Everything', () => true], shops: ['Only what shops sell', (r) => r.inShops], loot: ['Found as loot', (r) => r.loot], craft: ['Can be crafted', (r) => r.blueprintId] };
const VALUE = { less: (r) => r.less, store: (r) => r.store, cold: (r) => (r.cold == null ? null : -r.cold), hot: (r) => r.hot, price: (r) => (r.sold ? r.pick.price : null) };
const WRITTEN = { less: (r) => `${num(r.less)}%`, store: (r) => liters(r.store), cold: (r) => `${num(r.cold)} °C`, hot: (r) => `${num(r.hot)} °C` };
const unknown = (r, el) => small({ at: el, title: r.name, content: h('p', 'The shop and wiki lists know nothing about this one yet.') });
export function find(text, view, { all }) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return words.length ? all.rows.filter((r) => r.id && words.every((w) => r.name.toLowerCase().includes(w))).map((r) => ({ name: r.name, sign: 'helmet', line: [r.what, r.sold && `${num(r.pick.price)}, ${buyWay(r.pick, 'row')}`].filter(Boolean).join(', '), address: ['gear', { id: r.id }] })) : null;
}
function everything(view, { all }) {
  const { out = null } = view.params; const kind = oneOf(view.params.kind, KINDS); const weight = oneOf(view.params.weight, WEIGHTS); const from = oneOf(view.params.from, FROM); const by = oneOf(view.params.by, BY) ?? (kind === 'backpack' ? 'store' : 'price'); const bar = by === 'price' ? (kind === 'backpack' ? 'store' : 'less') : by; const more = kept('more armor', false); const value = VALUE[by];
  const order = (x, y) => { const [m, n] = [value(x), value(y)]; return y.sold - x.sold || (m == null || n == null ? (m == null) - (n == null) : by === 'price' ? m - n : n - m) || (x.pick?.total ?? Infinity) - (y.pick?.total ?? Infinity) || x.name.localeCompare(y.name); };
  const fits = all.rows.filter((r) => (!kind || r.kind === kind) && (!weight || (r.weight ?? 'none') === weight) && (!from || FROM[from][1](r))).sort(order); const inShops = fits.filter((r) => from || r.inShops); const others = fits.filter((r) => !from && !r.inShops); const rest = out || !inShops.length; const list = rest ? others : inShops; const shown = more.value ? list : list.slice(0, 8);
  const line = (r) => [!weight && r.weight && WEIGHTS[r.weight].toLowerCase(), r.cold != null && !['cold', 'hot'].includes(bar) && span(r), bar !== 'store' && r.store && liters(r.store), !r.inShops && !r.blueprintId && (r.loot ? 'only as loot' : 'nobody knows where'), !r.inShops && r.blueprintId && (r.loot ? 'loot or crafted' : 'only crafted')].filter(Boolean).join(', ');
  const row = (r) => ({ id: r.key, name: named(r), words: line(r), value: VALUE[bar](r), none: ' ', number: VALUE[bar](r) == null ? null : WRITTEN[bar](r), more: paid(r), go: r.id ? ['gear', { id: r.id }] : (e) => unknown(r, e.currentTarget) });
  const menu = (words, name, now, options, none) => pick({ look: 'menu', about: words, key: name, value: now ?? '', rows: [...(none ? [{ value: '', words: none }] : []), ...options], onpick: (v) => { more.forget(); view.set({ [name]: v || null, out: null }); } });
  const count = (key, v) => all.rows.filter((r) => (r[key] ?? 'none') === v).length; const clear = () => view.set({ kind: null, weight: null, from: null, by: null, out: null });
  return card({ key: 'all', parts: [
    block({ title: rest ? 'Not in shops' : 'In shops', count: list.length, end: button({ kind: 'sign', sign: 'close', ear: 'Close the list', key: 'close list', go: () => view.set({ list: null, kind: null, weight: null, from: null, by: null, out: null }) }) }),
    inline([menu('Piece', 'kind', kind, Object.entries(KINDS).map(([k, [, words]]) => ({ value: k, words, count: count('kind', k) })), 'All pieces'), menu('Class', 'weight', weight, Object.entries(WEIGHTS).map(([w, words]) => ({ value: w, words, count: count('weight', w) })), 'Any class'), menu('Where from', 'from', from, Object.entries(FROM).map(([v, [words]]) => ({ value: v, words })), 'From anywhere'), menu('Sorted by', 'by', by, Object.entries(BY).map(([v, words]) => ({ value: v, words })))]),
    !list.length && empty({ at: 'card', words: 'No piece fits all of this', line: 'Take away a filter.', more: [button({ words: 'Clear all filters', go: clear })] }),
    list.length > 0 && bars({ look: 'wide', key: 'all', about: BY[bar], heads: { name: '', bar: BY[bar], number: '', more: since(shown.map((r) => r.pick)) }, max: bar === 'less' ? Math.max(50, ...shown.map((r) => r.less ?? 0)) : null, rows: shown.map(row) })].filter(Boolean),
  link: [list.length > 8 && { sign: more.value ? 'up' : 'plus', words: more.value ? 'Fewer' : `${num(list.length - 8)} more`, key: 'more armor', go: () => { more.value = !more.value; view.redraw(); } }, rest ? inShops.length > 0 && { sign: 'left', words: 'What shops sell', key: 'in or out', go: () => { more.forget(); view.set({ out: null }); } } : others.length > 0 && { words: `${num(others.length)} not in shops`, key: 'in or out', go: () => { more.forget(); view.set({ out: true }); } }] });
}

export function draw(view, d) {
  const { suit: s, all } = d; const { piece, list, colors: colored } = view.params; if (!all.loaded) return { scene: sceneFor({ page: 'gear-armor' }), left: [() => empty({ at: 'column', words: 'The numbers for armor are not in yet', line: 'They appear here by themselves.' })] };
  const shut = list ? { back: 'Back to the suit', go: () => view.set({ list: null, kind: null, weight: null, from: null, by: null, out: null }) } : null;
  return {
    scene: behind(view, sceneFor({ page: 'gear-armor' }), !!list), lists: shut ? { open: 'all', back: { words: shut.back, go: shut.go } } : null,
    left: [() => head(view, d), () => s && (s.lacks || s.start && !s.cost ? main({ sign: 'wallet', words: 'Quick ways to earn that', go: ['jobs', { tab: 'ways' }] }) : !s.cost ? moreGear() : toShop(s, s.parts.filter((p) => !p.own).map((p) => ({ id: p.id, count: 1, shop: p.shop })), s.shops.length)),
      () => s && !s.start && room(s), () => s && onlyHere(view, s.guided), () => view.need({ place: 'Then you see how far each shop is.' }),
      () => classes(view, d), () => !list && link({ sign: 'list', words: `All ${num(all.rows.length)} pieces`, key: 'all pieces', go: () => view.set({ list: 'all', piece: null, colors: null }) })],
    right: list ? [() => everything(view, d)] : [() => s && pieces(view, d), () => s && !colored && s.parts.some((p) => !p.own && p.colors.length > 1) && link({ sign: 'swap', words: 'Change the colors', key: 'colors', go: () => view.set({ colors: true, piece: null }) })],
    cards: list ? null : colored && s ? [() => colors(view, d)] : piece && s?.parts.some((p) => p.slot === piece) ? [() => instead(view, d)] : [() => worlds(view, d), () => backpack(view, d)],
  };
}
