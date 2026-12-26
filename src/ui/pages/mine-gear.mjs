// Which laser or module solves the problem at a rock, and which module goes on a salvage ship: one answer with its price, its shop and its drawback, the others for the same beside it, and every number of all of them behind one link.
import { answer, button, buttons, card, dot, empty, facts, h, inline, kept, link, links, main, num, pick, plural, price, rows, short, sign, small, table, tabs, thing, way, where } from '../parts/index.mjs';
import { choose, toShop } from './shared-gear.mjs';
import { counted, onMap } from './shared-mine-2.mjs';

const SHIPS = [['roc', 'ROC'], ['small', 'Prospector or Golem'], ['mole', 'MOLE'], ['salvage', 'Salvage ship']];
const PROBLEMS = [['heat', 'Too hard to heat'], ['jumpy', 'Too jumpy'], ['zone', 'Green zone too small'], ['weak', 'Too weak'], ['waste', 'Too much waste']];
const KINDS = { all: 'laser', modules: 'module' }; // the two halves of the full list, by the address
const has = (list, id) => list.some(([key]) => key === id);
/** What was picked last counts until the window closes. */
const picked = { for: null, problem: 'heat' };
/** Which of the four somebody flies. */
const flies = (s) => (!s ? null : /\bROC\b/.test(s.name) ? 'roc' : /Prospector|Golem/.test(s.name) ? 'small' : /\bMOLE\b/.test(s.name) ? 'mole' : s.roles.includes('salvage') ? 'salvage' : null);

export const title = (d) => (d?.ship === 'salvage' ? 'Which module do I put on my salvage ship?' : 'Which laser or module solves my problem?');
export const lists = ['gear', 'mining'];
export async function load(view) {
  const { params, me } = view; if (has(SHIPS, params.for)) picked.for = params.for; if (has(PROBLEMS, params.problem)) ({ problem: picked.problem } = params);
  const mine = me.ship ? await view.call('ship', me.ship.id) : null; const { problem } = picked; const ship = picked.for ?? flies(mine) ?? 'roc'; const own = !!mine;
  if (ship === 'salvage') { const [scrapers, { parts }] = await Promise.all([view.call('gearFor', 'salvage'), view.call('salvage')]); return { ship, problem, scrapers, parts, own }; }
  const [lasers, modules, all, gadgets] = await Promise.all([view.call('gearFor', ship, problem, 'laser'), view.call('gearFor', ship, problem, 'module'), view.call('miningGear'), view.call('partsList', { kind: 'Gadget' })]);
  const rest = ship === 'roc' ? (await Promise.all(PROBLEMS.filter(([id]) => id !== problem).map(async ([id, words]) => ({ id, words, one: (await view.call('gearFor', ship, id, 'laser')).find((g) => g.offer) })))).filter((x) => x.one) : []; // no module fits a ROC, so there is room for what else its lasers are good for
  return { ship, problem, lasers, modules, all, own, rest, gadgets: gadgets.kinds.find((k) => k.kind === 'Gadget')?.count ?? 0 };
}

// --- Words for what a thing changes ---
const NAMES = { resistance: 'resistance', instability: 'instability', window: 'green zone', rate: 'green zone speed', power: 'power', powerMax: 'full power', inert: 'waste', extraction: 'extraction', overcharge: 'overcharge speed', shatter: 'damage when it breaks' };
const by = (n) => `${num(Math.abs(n))}%`;
/** What helps, after its number: "less resistance", "larger green zone". */
const gain = ({ key, n }) => (key === 'window' ? `${n > 0 ? 'larger' : 'smaller'} green zone` : key === 'rate' ? `${n > 0 ? 'faster' : 'slower'} green zone` : `${n > 0 ? 'more' : 'less'} ${NAMES[key] ?? key}`);
/** What it costs one: "instability goes up by 35%". */
const loss = ({ key, n }) => (key === 'window' ? `the green zone ${n > 0 ? 'grows' : 'shrinks'} by ${by(n)}` : `${NAMES[key] ?? key} goes ${n > 0 ? 'up' : 'down'} by ${by(n)}`);
/** What it gives besides: "instability goes down by 20%". */
const also = (e) => `And ${loss(e)}`;
/** The same in a row, as an arrow: a drawback in the colour of a warning. */
const arrow = (e) => [sign(e.n > 0 ? 'arrowup' : 'arrowdown', { size: 16, tone: e.good ? null : 'care', ear: e.n > 0 ? 'more' : 'less' }), `${NAMES[e.key] ?? e.key} ${by(e.n)}`];
const uses = (g) => (g.active ? `${num(g.charges)} uses of ${num(g.seconds)} s` : 'always on');
/** "Klein-S1" for "Klein-S1 Mining Laser", "Rime" for "Rime Module". */
const plain = (name) => name.replace(/ (Mining Laser|Scraper Module|Tractor Module|Tractor Beam|Salvage Head|Module)$/, '');
/** What must not break stays on one line. */
const whole = (words) => words.replace(/ /g, '\u00a0');
/** How far it is, and which place it is as long as nobody knows where one stands. */
const far = (o) => { const go = way(o, 'row'); return `${go ? whole(go) : short(o)}\u00a0`; };
const costs = (o) => (o ? [`${num(o.price)},\u00a0`, far(o), dot(o.updatedAt)] : 'No shop sells it');
const MOST = 2; // changes named in a row, more only when all of them are drawbacks
const FEW = 2; // so many of a kind stand there, the others come with one press
/** The first of a list, and the link that opens or shuts the rest. */
function some(view, key, list, words) {
  const open = kept(key, false); const rest = list.length - FEW; const turn = () => { open.value = !open.value; view.redraw(); };
  return { rows: open.value ? list : list.slice(0, FEW), link: rest > 0 && { sign: open.value ? 'up' : 'plus', words: open.value ? `Fewer ${words}s` : plural(rest, `more ${words}`), key: `more ${key}`, go: turn } };
}
const NAME = (about) => ({ id: 'name', words: h('span.unseen', about), sort: false });

/** Its rows for the search at the top. */
export function find(text, view, d) {
  const said = text.trim().toLowerCase(); if (!said || !d) return null; const line = (o) => (o ? `${num(o.price)}, ${where(o, { how: 'row' })}` : 'no shop sells it');
  return (d.all ?? d.parts).filter((g) => g.name.toLowerCase().includes(said) && (g.entryId ?? g.id)).map((g) => ({ name: g.name, sign: 'part', line: line(g.offer), address: ['gear', { id: g.entryId ?? g.id }] }));
}

export function draw(view, d) {
  const turn = (patch) => { Object.assign(picked, patch); view.set({ ...patch, show: null }); };
  if (d.all && KINDS[view.params.show]) return every(view, d, () => turn({}));
  const chips = (about, key, value, all) => pick({ about, key, value, rows: all.map(([v, w]) => ({ value: v, words: w })), onpick: (v) => turn({ [key]: v }) });
  // In a small window the choice hangs on a button each, so that the answer and its main button are seen at once. In the tall one only the ship does: it hardly ever changes, the problem does with every rock, and so both stand in one line.
  const hung = (about, key, value, all) => button({ kind: 'small', sign: 'chevron', words: all.find(([v]) => v === value)[1], key, go: (e) => { const box = small({ at: e.currentTarget, title: about, content: pick({ about, look: 'rows', value, rows: all.map(([v, w]) => ({ value: v, words: w })), onpick: (v) => { box.close(); turn({ [key]: v }); } }) }); } });
  const asked = [['For', 'What do you fly?', 'for', d.ship, SHIPS], d.ship !== 'salvage' && ['Problem', 'What goes wrong at the rock?', 'problem', d.problem, PROBLEMS]].filter(Boolean); const row = (all, look) => buttons(all.flatMap(([words, ...x]) => [h('span.quiet', words), look(...x)]));
  const page = (d.ship === 'salvage' ? forSalvage : forRocks)(view, d); const head = { narrow: () => [() => row(asked, hung)], wide: () => asked.map((x) => () => row([x], chips)), tall: () => [() => buttons([h('span.quiet', 'For'), hung(...asked[0].slice(1)), asked[1] && chips(...asked[1].slice(1))].filter(Boolean))] };
  return { ...page, head: head[view.form]() };
}
/** Price, shop and the button for the one thing that is the answer. */
function take(view, { offer: o, entryId }, { drawbacks = [], plus = null, what, calm = null }) {
  const { money } = view.me; const poor = money != null && o.price > money; const low = view.form === 'narrow'; const save = () => poor && h('p', `You have ${num(money)} aUEC, so save a little first.`);
  return [
    () => facts([{ sign: 'coin', words: price(o, { look: 'words' }) }, { sign: 'pin', words: where(o) }, plus && !low && !poor && !counted(view) && { sign: plus.n > 0 ? 'arrowup' : 'arrowdown', words: also(plus) }, ...drawbacks.map((e, i) => ({ sign: e.n > 0 ? 'arrowup' : 'arrowdown', tone: 'care', words: `${i ? 'And' : 'But'} ${loss(e)}` }))], { across: low }),
    !low && save,
    () => [poor ? main({ sign: 'coin', words: 'Show what earns it', go: ['jobs', { tab: 'ways' }] }) : o.minutes == null ? main(onMap(o)) : toShop(o, entryId), links([{ sign: 'arrow', words: `Open the ${what}`, key: 'open', go: ['gear', { id: entryId }] }])],
    low && save, () => calm && h('p.quiet', calm), () => counted(view), // in a small window the button has to be seen too
  ].filter(Boolean);
}

// --- A laser or a module against one problem ---
function forRocks(view, { ship, lasers, modules, all, own, rest: elsewhere, gadgets }) {
  const of = new Map(all.map((g) => [g.entryId, g])); const isLaser = (g) => of.get(g.entryId).kind === 'laser'; const one = [...lasers, ...modules].find((g) => g.offer) ?? null;
  const effects = (g) => of.get(g.entryId).effects; const helps = (g) => effects(g).find((e) => e.key === g.key) ?? null; const others = (g) => effects(g).filter((e) => e.key !== g.key);
  /** By how much a laser is stronger than the next one of its size, in percent: its full power alone says nothing. */
  const ahead = (g) => { const { size, powerMax } = of.get(g.entryId); const next = Math.max(...all.filter((x) => x.kind === 'laser' && x.size === size && x.entryId !== g.entryId).map((x) => x.powerMax)); return Math.round((powerMax / next - 1) * 100); };
  const [more, mods] = [lasers, modules].map((list) => list.filter((g) => g !== one)); const what = one && (isLaser(one) ? 'laser' : 'module');
  const strong = (list) => [...list].sort((a, b) => Math.abs(b.n) - Math.abs(a.n));
  /** What else a thing changes: every drawback, then the largest gains as long as there is room. A gain that the answer has just as much tells nobody anything. */
  const besides = (g) => { const bad = strong(others(g).filter((e) => !e.good)); const good = strong(others(g).filter((e) => e.good && !(isLaser(g) && one && effects(one).some((x) => x.key === e.key && x.n === e.n)))); return [!isLaser(g) && uses(of.get(g.entryId)), ...[...bad, ...good.slice(0, Math.max(0, MOST - bad.length))].map(arrow)].filter(Boolean); };
  const compare = (key, about, list) => { const [{ key: at }] = list; const most = (k) => Math.max(...[...list, one].filter((g) => g?.key === k).map((g) => g.strong));
    return table({ about, key, heads: [NAME(about), { id: 'does', words: NAMES[at], side: 'right', sort: false }, { id: 'also', words: 'also changes', sort: false }],
      rows: list.map((g) => ({ id: g.entryId, go: ['gear', { id: g.entryId }], cells: { name: { words: whole(plain(g.name)), line: costs(g.offer) }, does: { words: g.value, line: g.key === at ? null : NAMES[g.key], bar: g.strong / most(g.key) }, also: { words: inline(besides(g)) } } })) }); };
  const [first] = more; const [beside, tried] = [some(view, 'lasers', more, 'laser'), some(view, 'modules', mods, 'module')]; const rest = () => compare('lasers', 'Other lasers', beside.rows); const words = 'Resistance: how slowly a rock heats up. Instability: how much the bar jumps.';
  const lists = [{ words: `All ${num(all.length)} with every number`, sign: 'list', key: 'all', go: ['mine', { tab: 'gear', for: ship, problem: view.params.problem ?? picked.problem, show: 'all' }] }, gadgets > 0 && { words: `${num(gadgets)} gadgets`, sign: 'gear', key: 'gadgets', go: ['gear', { tab: 'tools', list: 'mining' }] }];
  return {
    scene: 'mine', low: true, fill: true, about: { about: 'lasers and modules', title: 'Lasers and modules', lines: ['Arrows down on resistance and instability make a rock easier. Less waste means a purer load.'] },
    left: [
      () => { const name = one && `${plain(one.name)} ${what}`; const e = one && helps(one); const [number, rest] = one ? [e ? by(e.n) : one.value, e ? gain(e) : NAMES[one.key]] : []; const next = one && !e && !first && Math.max(...all.filter((g) => g.kind === 'laser' && g.size === of.get(one.entryId).size && g.entryId !== one.entryId).map((g) => g.powerMax)); // a number alone says nothing
        return one ? answer({ at: 'column', ...(view.form === 'narrow' ? { words: name, rest: `${number} ${rest}` } : { over: name, number, rest }), lines: [next && `The next best has ${num(next)}.`] }) // in a small window the button has to be seen too
          : empty({ at: 'column', words: 'Nothing that is sold helps with this', line: more.length + mods.length ? 'These would, but no shop has them.' : `Nothing that fits a ${SHIPS.find(([id]) => id === ship)[1]} changes it at all.`, main: main({ ...lists[0], words: 'Show every laser' }) }); },
      ...(one ? take(view, one, { what, plus: strong(others(one).filter((e) => e.good))[0] ?? null, drawbacks: strong(others(one).filter((e) => !e.good)), calm: !own && ship === 'roc' && 'You do not need it for your first gems: a rented ROC comes with a laser.' }) : [() => counted(view)]),
      () => links(one ? lists : lists.slice(1)),
    ],
    cards: [() => first && card({ key: 'lasers', title: one ? 'Other lasers' : 'Lasers that would help', line: one && words, parts: [view.form !== 'narrow' && thing('miner')], link: beside.link, side: rest() }),
      () => mods.length > 0 && card({ key: 'modules', title: !one ? 'Modules that would help' : mods.slice(0, FEW).every((g) => of.get(g.entryId).active) ? 'Or a module, for a few rocks' : 'Or a module', line: one && !first && words, link: tried.link, side: compare('modules', 'Modules', tried.rows) }),
      () => view.form !== 'narrow' && elsewhere.length > 0 && card({ key: 'rest', title: 'If something else goes wrong', parts: [!first && thing('miner')], side: rows({ about: 'The best laser for the other problems', key: 'rest', rows: elsewhere.map(({ id, words: name, one: g }) => { const e = helps(g); const more = e ? 0 : ahead(g); return { id, name, line: h('span', `${plain(g.name)}, `, costs(g.offer)), number: e ? by(e.n) : more > 0 ? `${num(more)}%` : null, unit: e ? gain(e) : more > 0 ? 'more power than the others' : null, go: ['mine', { tab: 'gear', for: ship, problem: id }] }; }) }) })],
  };
}

/** Every laser and every module with all numbers the game lists. */
function every(view, { all }, back) {
  const { show } = view.params; const kind = KINDS[show]; const list = all.filter((g) => g.kind === kind); const cost = ({ offer: o }) => (o ? { value: o.price, words: num(o.price), line: [where(o, { how: 'row' }), '\u00a0', dot(o.updatedAt)] } : { value: null, words: null });
  const changes = (g) => ({ words: g.effects.length ? inline(g.effects.map(arrow)) : h('span.quiet', 'the game lists no effects') }); const PRICE = { id: 'price', words: 'price', side: 'right', sort: 'up', none: 'No shop sells it' };
  const lasers = () => ({ heads: [{ id: 'name', words: 'laser' }, { id: 'power', words: 'power', side: 'right' }, { id: 'extraction', words: 'extraction', side: 'right' }, { id: 'range', words: 'range', side: 'right' }, { id: 'does', words: 'what it changes', sort: false }, PRICE],
    cells: (g) => ({ power: { value: g.powerMax, words: whole(`${num(g.powerMin)} to ${num(g.powerMax)}`) }, extraction: g.extraction, range: { value: g.range, words: `${num(g.range)} m`, line: whole(`at most ${num(g.maxRange)} m`) } }), line: (g) => whole(`size ${num(g.size)}, ${g.slots ? plural(g.slots, 'module slot') : 'no module slot'}`) });
  const { heads, cells, line } = kind === 'laser' ? lasers() : { heads: [{ id: 'name', words: 'module' }, { id: 'does', words: 'what it changes', sort: false }, PRICE], cells: () => ({}), line: uses };
  return {
    scene: 'mine',
    head: [() => link({ sign: 'left', words: 'Back to the answer', key: 'back', go: back }), () => answer({ at: 'page', words: 'Every laser and module', lines: view.form !== 'narrow' && ['Arrows down on resistance and instability make a rock easier. Less waste means a purer load.'] }),
      () => tabs({ about: 'Lasers or modules', key: 'kind', open: show, rows: Object.entries(KINDS).map(([id, k]) => ({ id, words: k === 'laser' ? 'Lasers' : 'Modules', count: all.filter((g) => g.kind === k).length })), onpick: (id) => view.set({ show: id }) })],
    foot: [() => card({ key: 'every', parts: [table({ about: kind === 'laser' ? 'All lasers' : 'All modules', key: show, first: list.length, heads, rows: list.map((g) => ({ id: g.entryId ?? g.uuid, go: g.entryId && ['gear', { id: g.entryId }], cells: { name: { words: plain(g.name), value: g.name, line: line(g) }, does: changes(g), price: cost(g), ...cells(g) } })) })] })],
  };
}

// --- A salvage ship ---
function forSalvage(view, { scrapers, parts, own }) {
  const one = scrapers.find((g) => g.offer) ?? null;
  const stat = (g, key) => g.stats.find((x) => x.key === key)?.value ?? null; const heads = parts.filter((g) => g.isHead && !g.pulls); const cost = (g) => g.offer?.price ?? Infinity;
  const beams = [...parts.filter((g) => g.pulls && !g.isHead), ...parts.filter((g) => g.pulls && g.isHead).sort((p, q) => cost(p) - cost(q) || stat(q, 'force') - stat(p, 'force'))]; const pulls = some(view, 'beams', beams, 'beam');
  const most = (key) => Math.max(...scrapers.map((g) => g[key])); const cell = (g, key, words) => ({ value: g[key], words, bar: g[key] / most(key) });
  const pull = (g) => ({ id: g.id, name: plain(g.name), line: [g.isHead ? `a beam, pulls ${num(stat(g, 'force'))} kN, reaches ${num(stat(g, 'range'))} m` : 'a module', !g.offer && 'no shop sells it'].filter(Boolean).join(', '), number: g.offer && num(g.offer.price), unit: g.offer && [far(g.offer), dot(g.offer.updatedAt)], go: ['gear', { id: g.id }] });
  const scraping = () => card({ key: 'scrapers', title: 'Scraper', line: ['1× is the beam without a module.', 'Nobody has published which one brings the most in an hour.'], parts: [view.form !== 'narrow' && thing('scraper')], side: table({ about: 'Scraper modules', key: 'scrapers', heads: [NAME('Module'), ...['speed', 'width', 'keeps'].map((id) => ({ id, words: id, side: 'right', sort: false }))],
    rows: scrapers.map((g) => ({ id: g.entryId, here: g === one, go: ['gear', { id: g.entryId }], cells: { name: { words: plain(g.name), line: costs(g.offer) }, speed: cell(g, 'speed', `${num(g.speed)}×`), width: cell(g, 'width', `${num(g.width)}×`), keeps: cell(g, 'strong', `${num(g.strong)}%`) } })) }) });
  return {
    scene: 'wreck', low: true, fill: true, about: { about: 'scraper modules', title: 'Scraper modules', lines: ['Modules go into the salvage head. Fast ones strip a hull sooner, careful ones waste less of it.'] },
    left: [
      () => (one ? answer({ at: 'column', words: `${plain(one.name)} module`, rest: one.strong === 100 ? 'nothing of the hull is lost' : `keeps ${num(one.strong)}% of the hull` }) : empty({ at: 'column', words: 'No shop sells a scraper module right now' })),
      ...(one ? take(view, one, { what: 'module', calm: own ? null : 'You do not need it for your first wreck: a rented salvage ship comes ready.' }) : [() => counted(view)]),
      () => links([{ sign: 'ship', words: 'What fits my ship?', key: 'fits', go: ['myship'] }, heads.length > 0 && { sign: 'part', words: 'Salvage heads', key: 'heads', go: (e) => choose(e.currentTarget, { title: 'Salvage heads', rows: heads.map((g) => ({ id: g.id, name: plain(g.name), line: [`size ${num(g.size)}`, g.maker, g.offer ? `${num(g.offer.price)} aUEC, ${where(g.offer)}` : 'no shop sells it'].filter(Boolean).join(', '), go: ['gear', { id: g.id }] })) }) }]),
    ],
    cards: [
      scraping,
      () => beams.length > 0 && card({ key: 'beams', title: 'To pull boxes and parts out', link: pulls.link, side: rows({ about: 'To pull boxes and parts out', key: 'beams', rows: pulls.rows.map(pull) }) }),
    ].filter(Boolean),
  };
}
