// All results: everything that has the typed words in its name. At the left how much that is and what is not a thing, at the right the sure answer and a list of the things. In one column the sure answer goes first. Owner: builder "search".
import { answer, block, buttons, card, h, keys, main, num, rows, start, tabs, thingOf } from '../parts/index.mjs';
import { at, batch, hit, kindOf, lacking, lost, marked, nothing, quoted, rest, sure, widened, yet } from './shared-find.mjs';

const KINDS = [['', 'All', 'thing', 'things'], ['cargo', 'Cargo', 'kind of cargo', 'kinds of cargo'], ['gear', 'Gear and parts', 'piece of gear', 'pieces of gear'], ['ships', 'Ships', 'ship', 'ships']];
const ONE = { cargo: 'cargo', gear: 'gear', ships: 'ship' }; // "No ship is called ..."
const tabOf = (r) => ({ commodity: 'cargo', ship: 'ships' })[r.kind] ?? 'gear';

export const title = (d) => (d?.q ? `All results for ${quoted(d.q)}` : 'All results');
export async function load(view) {
  const q = String(view.params.q ?? '').trim(); if (!q) return { q }; const { kind, everywhere: far } = view.params;
  const [found, sources] = await Promise.all([view.call('find', q, { all: true, ...(ONE[kind] && { kind }), ...(far && { guided: false }) }), view.call('sources')]);
  return { q, card: null, total: 0, groups: [], ...(far ? widened(found) : found), late: lacking(sources) };
}

export function draw(view, d) {
  const { form } = view; const c = d.card; const word = c?.slip ? c.name : d.about ?? d.q; const groups = d.groups ?? []; const kind = ONE[view.params.kind] ? view.params.kind : '';
  if (!d.q) return { scene: 'space', left: [() => answer({ at: 'column', words: 'What are you looking for?', lines: ['A name, the number on your scanner, or what you want to do.'] }), () => main({ sign: 'search', words: 'Type it', go: () => view.search('') })] };
  const late = d.late?.which ? d.late : null; const every = () => view.set({ kind: null });
  if (!c && !d.total && !kind) return { scene: 'space', left: [() => h('section.block', lost({ typed: d.q, fresh: !view.me.ship && !view.settings.shipId, late, level: 1, first: main })), () => late && !late.blind && yet(late)] };

  const all = groups.find((g) => g.group === 'Things') ?? { rows: [], total: 0 }; const cut = all.total > all.rows.length; const things = kind ? all.rows.filter((r) => tabOf(r) === kind) : all.rows;
  const known = !kind || !cut || d.kind === kind; // only so many things come. Those of a tab are all there are only when the service has looked for this kind
  const count = !kind ? d.total : d.kind === kind ? all.total : things.length; const others = kind ? [] : groups.filter((g) => g !== all);
  /** The large line: how much there is, and of what. */
  const says = () => {
    const [, , one, many] = KINDS.find(([id]) => id === kind); const its = quoted(word); const own = kind && kindOf(c) === kind; // the sure answer is one of them, but it is in none of the rows
    if (!count) return late?.blind ? nothing(word, late) : !kind ? `Nothing else has ${its} in it` : !known ? `No ${ONE[kind]} among the first ${num(all.rows.length)}` : own ? `No other ${ONE[kind]} has ${its} in its name` : `No ${ONE[kind]} is called ${its}`;
    if (c && !kind) return all.total > 0 ? `${num(all.total)} ${kindOf(c) ? 'more ' : ''}${all.total === 1 ? `thing has ${its} in its name` : `things have ${its} in their name`}` : `Everything else with ${its} in it`;
    if (others.length) return `${num(count)} ${count === 1 ? 'result' : 'results'} for ${its}`;
    if (!known) return `${many[0].toUpperCase()}${many.slice(1)} with ${its} in their name`;
    return `${num(count)} ${own ? 'more ' : ''}${count === 1 ? `${one} has ${its} in its name` : `${many} have ${its} in their name`}`;
  };

  /** What one gets for it stands large, and where nobody buys it the price of a new one quieter. */
  const line = (r) => { const { marks, what } = marked(r); const sells = r.sells?.price != null; const o = sells ? r.sells : r.costs?.price != null ? r.costs : null; const of = tabOf(r);
    return { id: r.id, go: r.go, picture: of === 'cargo' ? 'crate' : thingOf({ kind: of === 'ships' ? 'ship' : 'item', line: r.sub ?? '', name: r.name }), name: r.name, marks, line: start([what, o ? at(o, view.me.place?.system) : r.costs?.label].filter(Boolean).map((x, i) => (i ? x[0].toLowerCase() + x.slice(1) : x)).join(', ')) || null,
      ...(o && { number: [h('small.quiet', sells ? 'sells for ' : 'costs '), h(sells ? 'span' : 'span.quiet', num(o.price))], unit: o.per && `for 1 ${o.per}`, age: o }) }; };
  const most = 8; // a button for one or two more would be as high as they are
  const sells = things.some((r) => r.sells?.price != null); const asked = things.some((r) => r.sells); // nobody buys ships back, so a list of ships says nothing about it
  const rank = (r) => (r.sub === 'your ship' ? 0 : r.sells?.price != null ? 1 : r.costs?.price != null ? 2 : 3); const price = (r) => r.sells?.price ?? r.costs?.price ?? 0;
  const ordered = [...things].sort((a, b) => rank(a) - rank(b) || price(b) - price(a)); // the own ship, what sells, what only costs something, each from the dearest down, and last what no shop has
  const list = () => things.length > 0 && card({ title: 'Things', parts: [
    h('div.found-things', rows({ about: 'Things', key: `things ${kind}`, first: things.length > most + 2 ? most : Infinity, rows: ordered.map(line) })),
    (cut || (!sells && asked)) && h('div.quiet', cut && h('p', `${known ? `The first ${num(all.rows.length)} are shown.` : 'There may be more.'} Add a word to narrow it down.`), !sells && asked && h('p', 'No sell reports for any of them'))] });
  const all_of = (g) => { const more = g.total > g.rows.length ? g.more ?? (g.group === 'Help' ? ['help', { tab: 'list', q: word }] : null) : null; return more && { words: `See all ${num(g.total)}`, go: more }; };
  const beside = things.length > 0 && form !== 'narrow'; // what is no thing stands at the left of the table, and without one, or in one column, in a box of its own
  const blocks = beside ? others.map((g) => () => block({ title: g.group, key: `group ${g.group}`, link: all_of(g), parts: [rows({ about: g.group, key: g.group, look: 'one', rows: g.rows.map((r) => ({ id: r.id ?? r.name, name: r.name, go: r.go, marks: marked(r).marks, line: [r.keys?.length > 0 && keys(r.keys.join(' + ')), marked(r).what].filter(Boolean) })) })] })) : [];
  const box = () => !beside && others.length > 0 && h('section.finds', others.map((g) => batch(g.group, [...g.rows.map((r) => hit(r)), all_of(g) && rest(all_of(g).words, all_of(g).go)], { level: 2 })));
  const change = async (name, ...more) => { await (name === 'letters' ? view.letters(...more) : view.call(name, ...more)); view.again(); };
  const certain = () => c && sure(c, { level: 1, home: view.me.place?.system, call: change, size: view.size, first: main, everywhere: () => view.set({ everywhere: true }) }); // it stays under every tab: they sort what else there is
  const top = !!c && form === 'narrow'; const empty = !things.length && kind;
  return {
    scene: 'space', first: c && !top ? 'right' : null,
    head: top ? [certain] : [],
    left: [
      () => answer({ at: top ? 'card' : 'column', level: c ? 2 : 1, words: says(), lines: empty && !known ? ['Add a word to narrow it down.'] : [] }),
      () => (kind || all.rows.length > 0) && tabs({ about: 'Kinds of things', open: kind, onpick: (id) => view.set({ kind: id || null }), rows: KINDS.map(([id, words]) => ({ id, words })) }),
      () => empty && (c ? buttons([{ words: 'Show all kinds', go: every }]) : main({ words: 'Show all kinds', go: every })),
      ...blocks, () => late && yet(late, !count && late.blind),
    ],
    cards: [() => !top && certain(), list, box], fill: true,
  };
}
