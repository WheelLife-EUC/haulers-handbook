// Which places have what I need, the nearest first? The same signs and the same answer as on the map, and all the places as a list that goes by the time of flight.
import { a, and, block, card, link, links, main, num, plural, rows, services, start, table, tabs, tag, tiles, UNKNOWN, way } from '../parts/index.mjs';
import { column, has, kindOf, KINDS, lacks, lies, nearest, one, ONLY_MAP, seek, several, SYSTEMS, toPlace, wanted, youHere } from './shared-places.mjs';

const flat = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const SMALL = 'pads too small'; const spot = ({ moon, planet }) => (moon ? `on ${moon}` : `at ${planet}`);

export const title = (d) => (d.find ? `Places for "${d.find}"` : d.at ? `Which places are ${spot(d.at)}?` : d.chosen?.length ? `Which places have what I need? ${start(one(d.chosen))}` : 'Which places are there?');
export const lists = ['places'];
/** What is typed into the search field: a name that fits exactly comes first, else what looks like it. */
export const find = async (text, view) => (await view.call('places', { q: text, limit: 8 })).rows.map((p) => ({ name: p.name, sign: 'pin', line: [start(kindOf(p)), p.system].join(', '), address: ['places', { tab: 'place', id: p.id }] }));

export async function load(view) {
  const { params } = view; const show = ['bare', 'map'].find((x) => x === params.show) ?? null; const at = !show && (params.moon || params.planet) ? { moon: params.moon ?? null, planet: params.planet ?? null, without: !!params.without } : null; // at: what a number on the map stands for
  const q = at ? null : params.q || null; const kind = !at && KINDS[params.kind] ? params.kind : null; const system = !at && SYSTEMS.includes(params.system) ? params.system : null; const chosen = show || (q && !params.services) ? [] : wanted(view);
  const [got, more, jumps] = await Promise.all([seek(view, chosen, { find: q, kind: show === 'map' ? ONLY_MAP : null, bare: show === 'bare', at }), view.call('places', { limit: 5000 }), view.call('jumps')]);
  const fits = got.rows.filter((r) => !kind || r.kind === kind); const rows = fits.filter((r) => !system || r.system === system); const best = got.best(rows);
  const exact = q ? rows.filter((r) => [r.name, r.short].some((n) => flat(n) === flat(q))) : [];
  return {
    chosen, at, find: q, close: got.close, only: exact.length === 1 ? exact[0].id : null, kind, system, show, ask: got.ask, all: got.rows.length, here: rows.length, total: fits.length, systems: SYSTEMS.map((name) => ({ name, count: fits.filter((r) => r.system === name).length })), own: chosen.length ? rows.find((r) => r.here)?.name ?? null : null,
    best, dull: !!kind && more.rows.some((p) => p.kind === kind && (!system || p.system === system)), bare: more.rows.filter((p) => !p.services.length).length, more: more.more, jumps: jumps.map((j) => [j.from, j.to].sort((a, b) => SYSTEMS.indexOf(a) - SYSTEMS.indexOf(b))).sort(([a, b], [c, e]) => SYSTEMS.indexOf(a) - SYSTEMS.indexOf(c) || SYSTEMS.indexOf(b) - SYSTEMS.indexOf(e)), rows,
  };
}

/** In which order they stand, as far as that is true. */
const order = (list) => (list.length < 2 ? null : list.some((r) => r.minutes != null) ? 'The nearest stands on top.' : list.every((r, i) => !i || list[i - 1].name.localeCompare(r.name) <= 0) ? 'In the order of the alphabet.' : null);
/** The places that a number on the map stands for: "7 places on Wala", "13 places at ArcCorp without a refinery". */
function those({ at, chosen, here, rows: list }) {
  const on = spot(at); const n = chosen.length; const many = n > 1 && here > 0;
  const words = !at.without ? (!here ? `Nobody has reported ${a(one(chosen))} ${on}` : n ? `${several(here, chosen)} ${on}` : `${plural(here, 'place')} ${on}`) : !here || n > 1 ? `${here ? plural(here, 'other place') : 'No other place'} ${on}` : `${plural(here, 'place')} ${on} without ${n ? has(chosen) : 'reported services'}`;
  return { words, lines: [[at.without && many && `${here === 1 ? 'It' : 'Each'} lacks ${lacks(chosen)}.`, order(list)].filter(Boolean).join(' ')].filter(Boolean) };
}
/** What the large line says when it is not about the nearest place: what a number on the map stands for, a name that was typed, a choice that leaves nothing, the places without a service. */
function first(view, d) {
  const back = (words = 'All places', patch = { q: null, show: null, kind: null, system: null, moon: null, planet: null, without: null }) => link({ sign: 'left', words, go: () => view.set(patch) }); const { find: q, here, kind, system, best } = d;
  const others = `${and(d.systems.filter((s) => s.count).map((s) => `${s.name} has ${num(s.count)}`))}.`;
  if (d.show === 'map') return { say: { words: `${plural(d.here, 'name')} only on the star map`, lines: [`The game's map has them, such as data centers and bunkers. Nobody has reported a shop there${d.rows.some((r) => time(view, r)) ? '' : ', or how far away they are'}.`] }, more: back() };
  if (d.show === 'bare') return { say: { words: `${plural(d.here, 'place')} without reported services`, lines: [['Nobody has said what is there.', order(d.rows)].filter(Boolean).join(' ')] }, more: back() };
  if (d.at) return { say: those(d), press: best && !d.ask && main({ sign: 'route', words: `Show the way to ${best.short}`, go: toPlace(best) }), more: back() };
  if (q && !here && d.total) return { say: { words: `No place in ${system} fits "${q}"`, lines: [others] }, more: back() };
  if (q && !here) return { say: { words: `No place fits "${q}"`, lines: [d.chosen.length ? 'Untick a sign or check the spelling.' : 'Check the spelling, or type only a part of the name.'] }, more: back() };
  if (q && d.close) return { say: { words: 'No place has exactly that name', lines: ['These come closest.'] }, more: back() };
  if (q) { const it = d.rows.find((r) => r.id === d.only); return { say: it ? { words: it.name, lines: [`${start([kindOf(it), lies(it)].filter(Boolean).join(' '))}, ${it.system}.`] } : { words: `${d.chosen.length ? several(here, d.chosen) : plural(here, 'place')} for "${q}"`, lines: [d.ask ? null : order(d.rows)] }, press: it && main({ sign: 'pin', words: `Open ${it.short}`, go: ['places', { tab: 'place', id: it.id }] }), more: back() }; }
  if (kind && !here) return { say: { words: d.chosen.length || d.dull ? `Nobody has reported ${a(one(d.chosen, kind))}${system ? ` in ${system}` : ''}` : `There is no ${KINDS[kind][0]} in ${system ?? 'any star system'}`, lines: [d.total > 0 && others] }, more: back('Every kind', { kind: null }) };
  if (d.chosen.length) return nearest(view, d);
  return d.ask ? { say: { words: `${kind ? `${num(here)} ${KINDS[kind][here === 1 ? 0 : 1]}` : plural(here, 'place')} ${here === 1 ? 'has' : 'have'} a shop, a clinic or another service`, lines: ['Pick where you are, and the nearest stands on top.'] }, press: main({ sign: 'pin', words: 'Pick a place', go: (e) => view.ask('place', e?.currentTarget) }) } : nearest(view, d);
}

const time = (view, r) => (r.here ? youHere(view) : r.minutes == null ? (r.near ? `same ${r.near}` : null) : way(r, 'row'));
const where = (r) => (r.kind === ONLY_MAP ? [r.times > 1 && `${num(r.times)} of them`, r.around || 'out in space'] : [start(kindOf(r)), lies(r)]).filter(Boolean).join(' ').replace(/ of them (?=\S)/, ' of them, ');
/** All of them with everything the list knows, and every head sorts. What nobody knows of any of them has no column: the large line says it once. */
const whole = (view, d) => table({ key: 'all places', about: 'Places', sort: null, first: 20, heads: [{ id: 'name', words: 'Place' }, { id: 'system', words: 'System', not: 'narrow' }, d.rows.some((r) => r.services.length) && { id: 'has', words: 'What is there', sort: 'down' }, d.rows.some((r) => time(view, r)) && { id: 'time', words: 'Flight', side: 'right', sort: 'up' }].filter(Boolean),
  rows: d.rows.map((r) => ({ id: r.id, here: r.here, go: ['places', { tab: 'place', id: r.id }], cells: { name: { words: r.tight ? [r.name, ' ', tag(SMALL, { sign: 'pad', tone: 'care' })] : r.name, value: r.name, line: where(r) }, system: r.system, has: { words: r.services.length ? services({ look: 'signs', have: r.services, chosen: d.chosen }) : null, value: r.services.length || null, none: 'nothing reported' }, time: { words: time(view, r), value: r.here ? -1 : r.minutes == null ? (r.near ? 0 : null) : r.jumps * 10000 + r.minutes, none: view.missing('map') === 'coming' ? UNKNOWN.coming : 'not known' } } })) });
/** The nearest ones, their times as bars. Less than two minutes never fills a bar: it is near, whatever else stands there. */
function few(view, d) {
  const list = d.rows.slice(0, 6); const most = list.length > 1 && Math.max(2, ...list.map((r) => r.minutes ?? 0)); const lit = d.best && !d.ask && d.chosen.length > 0 ? d.best.id : null;
  return rows({ key: 'places', about: 'Places, the nearest first', open: lit, rows: list.map((r) => ({ id: r.id, name: r.name, marks: [r.tight && tag(SMALL, { sign: 'pad', tone: 'care' })].filter(Boolean), here: r.here, go: ['places', { tab: 'place', id: r.id }], line: where(r).replace(/, a moon of .*$/, ''), number: time(view, r), bar: most && r.minutes != null ? r.minutes / most : null, drawn: r.services.length > 0 && services({ look: 'signs', have: r.services, chosen: d.chosen, only: 'wide' }) })) });
}

export function draw(view, d) {
  const all = view.params.all || d.here <= 7 ? null : { words: `Show all ${num(d.here)}`, sign: 'list', go: () => view.set({ all: 1 }) }; const filter = !d.show && !d.find && !d.at;
  return {
    scene: 'platforms', left: column(view, d, first(view, d)),
    right: [() => card({ key: 'list', size: 'fill', parts: [
      !d.at && tabs({ about: 'Star systems', key: 'system', open: d.system ?? 'all', onpick: (id) => view.set({ system: id === 'all' ? null : id }), rows: [{ id: 'all', words: 'All', count: d.total }, ...d.systems.map((s) => ({ id: s.name, words: s.name, count: s.count }))] }),
      filter && tabs({ about: 'Kinds of places', key: 'kind', kind: 'small', open: d.kind ?? 'all', onpick: (id) => view.set({ kind: id === 'all' ? null : id }), rows: [{ id: 'all', words: 'Every kind' }, ...Object.keys(KINDS).map((k) => ({ id: k, words: k }))] }),
      view.params.all ? whole(view, d) : few(view, d), all && link(all)].filter(Boolean) })],
    cards: d.show || d.find || d.at ? [] : [() => block({ title: 'Jump points', key: 'jumps', parts: tiles(d.jumps.map(([from, to]) => ({ id: `${from} ${to}`, sign: 'gate', name: `${from} to ${to}`, line: `${to} Gateway`, go: ['places', { tab: 'map', system: from, gate: to }] })), { across: 3, about: 'Jump points', key: 'jump' }) }),
      () => links([{ sign: 'warn', words: 'Places I marked', go: ['places', { tab: 'danger' }] }, d.bare > 0 && { sign: 'list', words: `${plural(d.bare, 'place')} without reported services`, go: ['places', { tab: 'list', show: 'bare' }] }, d.more > 0 && { sign: 'map', words: `${num(d.more)} more only on the star map`, go: ['places', { tab: 'list', show: 'map' }] }].filter(Boolean))],
  };
}
