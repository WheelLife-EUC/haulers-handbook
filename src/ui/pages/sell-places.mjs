// All places for one thing: who buys it, who sells it, where it turns up. The answer and its button stand where the page of the thing has them, and a row that is picked takes their place.
import { age, besides, card, counter, door, facts, fold, h, kept, late, link, main, note, num, numberField, pick, plural, reported, room, rows, sceneFor, shops, short, stock, system, tabs, tag, usually, way, where } from '../parts/index.mjs';
import { aged, at, basis, colorOf, details, enough, field as amount, find as spot, forget, gone, inGems, load as along, missing, MOST, much, narrowPads, near, reach, refuses, since, there, top, toShop, unloaded, wayOf } from './shared-sell-thing.mjs';
export { lists } from './shared-sell-thing.mjs';

const ASKS = { sell: 'Where can I sell', buy: 'Where can I buy', find: 'Where do I find' };
export const title = (d, view) => `${ASKS[view.params.places] ?? ASKS.sell} ${d?.e?.name ?? 'it'}?`;

/** So many of it one wants to buy: what was typed here, else as many as one has of it, else one. */
export async function load(view) {
  const base = await basis(view); if (!base.e) return base; const { id } = base.e; const want = Math.min(MOST, Number(view.params.want) || base.own || 1); const more = reach(view);
  const [sell, buy] = await Promise.all([view.call('offers', id, { side: 'sell', ...(base.n > 0 && { amount: base.n }), ...more }), view.call('offers', id, { side: 'buy', amount: want, ...more })]);
  return { ...base, want, sell: gone(view, sell), buy: gone(view, buy), got: base.e.more ? details(view, id) : { found: [], errors: [] } };
}

/** The search at the top finds the places of this list by their name. */
export function find(text, view, d) {
  if (!d.e || !d[view.params.places]) return null; const words = text.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return null;
  return d[view.params.places].rows.filter((o) => words.every((w) => `${o.place} ${o.shop} ${o.system}`.toLowerCase().includes(w))).map((o) => ({ name: short(o), sign: 'pin', line: `${num(o.price)} aUEC${counter(o) ? `, ${counter(o)}` : ''}`, address: at(d.e.id, { places: view.params.places, at: o.terminalId }) }));
}

/** Who is meant: the row that was picked, else the answer of the service. */
function meant(view, d, side) {
  const { rows: all, first: answer } = d[side]; const is = (o) => (x) => String(x.terminalId) === String(o); const first = answer ?? (side === 'sell' ? d.w.last : null);
  const best = first && (all.find((o) => is(first.terminalId)(o) && o.price === first.price) ?? first); const picked = view.params.at == null ? null : all.find(is(view.params.at)) ?? null;
  return { best, picked: picked && picked.terminalId === best?.terminalId ? null : picked };
}

export function draw(view, d) {
  if (!d.e) return missing(view); d.gems = inGems(d); const { e, w, n, want, got } = d; const { cargo } = w; const side = view.params.places === 'find' ? 'find' : view.params.places === 'buy' ? 'buy' : 'sell'; const gift = e.prizeFor?.[0]; const found = got?.found ?? [];
  const count = { sell: d.sell.rows.length, buy: d.buy.rows.length, find: found.length + (gift ? 1 : 0) };
  const two = tabs({ about: 'Sell it, buy it or find it', key: 'side', open: side, rows: [['sell', 'Sell'], ['buy', 'Buy'], ['find', 'Find']].filter(([id]) => count[id] || id !== 'find' || side === 'find').map(([id, words]) => ({ id, words, count: count[id], go: at(e.id, { places: id }) })) });
  if (side === 'find') return turnsUp(view, d, { two, found, gift });
  const narrow = view.form === 'narrow'; const selling = side === 'sell'; const { best, picked } = meant(view, d, side); const o = picked ?? best; const { rows: all } = d[side]; const open = all.filter((x) => x.group === 'open'); const few = open.length <= 8 && !w.guided; const home = view.me.place?.system ?? null; const many = selling ? n : want; const known = open.some((x) => x.minutes != null);
  if (!all.length) return none(view, d, { two, side, found });

  // --- The answer: that of the thing itself while nothing is picked, else what this counter pays or asks ---
  const less = o && best && o !== best ? Math.abs(best.price - o.price) : 0; const own = !selling || picked || !['sell', 'old'].includes(w.verdict);
  const lack = !selling && cargo && o?.stock > 0 && o.stock < many ? o.stock : null; // more than lies there nobody can buy
  const raw = selling && w.verdict === 'refine'; const compared = less > 0 && `${num(less)} ${selling === best.price > o.price ? (selling ? 'less' : 'more') : selling ? 'more' : 'less'} than at ${short(best)}${late(best.updatedAt) ? `, reported ${howOld(best.updatedAt, 'ago')}` : ''}`;
  const say = own ? { words: raw && !narrow ? 'Sold raw' : null, number: num(o.price), unit: cargo ? 'aUEC for 1 SCU' : 'aUEC', rest: selling || o.here ? there(o, home) : `at ${[door(o), where(o, { home })].filter(Boolean).join(', ')}`, lines: [...aged(o, narrow && cargo && !lack ? (selling ? room(o, n) : stock(o, want)) : null), compared || (selling ? usually(o) : dearer(o, d.buy.cheapest))], button: main({ sign: o.here ? 'pin' : 'route', words: toShop(o), go: selling ? wayOf(o, along(d)) : wayOf(o, along(d, lack ?? want), 'buy') }) } : undefined;
  const loud = own ? [lack && { sign: 'box', tone: 'care', words: `Only ${num(lack)} SCU in stock there${richest(open, o)}` }, ...warnings(view, o, selling && many > 0)].filter(Boolean) : undefined; const { first, button: press, only } = top(view, { ...d, beside: !narrow }, { two, say, loud, before: raw && (() => facts([{ sign: 'refinery', words: 'Refine it first, that brings more', go: at(e.id) }], { key: 'refine' })) });
  const all_ = selling ? o.sum : lack ? o.price * lack : o.cost ?? o.price * many; const part = selling && o.sold < many; const whole = !selling && o.load > many ? o.load : null; // a place may have room for a part of it only, and it sells whole boxes
  const sum = own && (many > 1 || whole) && all_ != null && besides({ number: num(all_), words: part ? `for ${d.gems.each ? num(Math.round(o.sold / d.gems.each)) : num(o.sold)} of your ${much(d, many)}` : lack ? `for ${num(lack)} of the ${num(many)} SCU` : `for ${selling ? `your ${much(d, many)}` : `${num(whole ?? many)}${cargo ? ' SCU' : ''}`}`, line: whole && !lack ? `The smallest box there has ${num(Math.min(...o.boxes))} SCU` : null });
  const field = () => (selling ? amount(view, d, 'I have', 'sell') : [numberField({ words: 'I want', key: side, value: want, unit: cargo ? 'SCU' : null, max: MOST, whole: !cargo, onvalue: (x) => view.set({ want: x || null }) }), enough(want)]);

  // --- The list: one group for each star system, then those that are full, then those nobody has been to for long ---
  // With an amount the place stands first that pays the most for exactly that much, as in the answer.
  const order = kept('order', 'price'); const mins = (x) => (x.was ? 0 : x.minutes ?? 999); const dear = (x, y) => (selling ? (y.sum ?? 0) - (x.sum ?? 0) || y.price - x.price : x.price - y.price); const sorts = { price: dear, near: (x, y) => (x.jumps ?? 9) - (y.jumps ?? 9) || mins(x) - mins(y) || dear(x, y) };
  const max = Math.max(...all.map((x) => x.price)); const inList = kept('picked in the list', false); const go = (x, list = false) => () => { inList.value = list; view.set({ at: x.terminalId === best?.terminalId ? null : x.terminalId }); };
  const holds = (x) => (selling ? (many > 0 && x.sum === null && x.least ? `only boxes of ${num(x.least)} SCU or more` : room(x, n)) : x.load > many ? `only boxes of ${num(Math.min(...x.boxes))} SCU or more` : stock(x, want));
  const line = (x) => ({ id: x.terminalId, go: go(x, true), name: short(x), marks: [x.here ? tag('you are here') : x.was && tag('you were here'), x.tight && tag('pads too small', { sign: 'pad', tone: 'care' })].filter(Boolean), line: [[!x.here && way(x, 'row'), cargo ? holds(x) : counter(x)].filter(Boolean).join(', '), few && x.system !== home && system(x.system)].filter(Boolean), number: num(x.price), age: x.updatedAt, bar: x.price / max });
  // The answer and what is picked are always in sight: what has its place further down stands on top. Only a row one has pressed stays where it is.
  const list = (some, key, most) => { const sorted = [...some].sort(sorts[order.value]); const first = sorted.length === most + 1 ? most + 1 : most; const deep = [best, !inList.value && picked].filter((k) => k && sorted.findIndex((x) => x.terminalId === k.terminalId) >= first); for (const k of deep) sorted.unshift(...sorted.splice(sorted.findIndex((x) => x.terminalId === k.terminalId), 1)); return rows({ key, about: `Places in ${key}`, open: o?.terminalId, first, more: `${num(sorted.length - first)} more`, rows: sorted.map(line) }); };
  const systems = d[side].systems.map((s) => s.system); const lead = [view.params.system, o?.group === 'open' ? o.system : null, systems[0]].find((s) => systems.includes(s));
  const groups = [...(few ? [{ name: 'Everywhere', rows: open }] : [lead, ...systems.filter((s) => s !== lead)].filter(Boolean).map((s) => ({ name: s, sign: system(s), rows: open.filter((x) => x.system === s) }))), { name: selling ? 'Full right now' : 'Sold out right now', rows: all.filter((x) => x.group === 'shut') }, { name: 'Only old reports', rows: all.filter((x) => x.group === 'old') }].filter((g) => g.rows.length);
  const gist = (some) => { const [x] = [...some].sort((x, y) => x.tight - y.tight || (selling ? y.price - x.price : x.price - y.price)); return h('span', `${some.length > 1 ? (selling ? 'up to ' : 'from ') : ''}${num(x.price)}, `, age(x, { how: 'row' })); };
  const [large, ...others] = groups; const verb = (k) => (selling ? (k === 1 ? 'buys' : 'buy') : k === 1 ? 'sells' : 'sell'); const choose = known && large?.rows.length > 2 && (() => pick({ about: 'Order', key: 'order', value: order.value, rows: [{ value: 'price', words: 'Best price' }, { value: 'near', words: 'Nearest' }], onpick: (x) => { order.value = x; inList.value = false; view.redraw(); } }));
  const first1 = () => card({ title: large.name, key: 'first group', number: num(large.rows.length), unit: `${cargo ? (large.rows.length === 1 ? 'place' : 'places') : large.rows.length === 1 ? 'shop' : 'shops'} ${verb(large.rows.length)} it`, parts: [choose && choose()], side: list(large.rows, large.name, 5) });
  const folds = others.map((g) => () => fold({ words: g.sign ?? g.name, count: g.rows.length, gist: gist(g.rows), key: g.name, open: g.rows.some((x) => x.terminalId === o?.terminalId) }, () => list(g.rows, g.name, 6)));
  const ours = view.guided && !view.params.everywhere ? open.filter((x) => x.system === home) : open; // with Guide me on it stays in the own star system
  const chart = () => known && ours.length > 2 && shops({ look: 'minutes', high: view.form === 'tall' ? 384 : null, offers: ours, dear: selling, usual: selling ? w.usualSell : null, home, open: picked?.terminalId, best: best?.terminalId, go: ([x]) => go(x) });
  const color = () => !selling && w.buy?.as && facts([{ sign: 'shop', words: `As ${colorOf(w.buy.as)} it costs ${num(w.buy.pick.price)} ${where(w.buy.pick, { how: 'row' }).replace(/^(?!here)/, 'at ')}`, age: since(w.buy.pick), go: ['gear', { id: e.id }] }], { key: 'color' }); // it differs only in its color, and the side "Get it" names it
  const about = () => facts(counterOf(w, o, own, selling), { key: 'counter' }); const place = () => o.placeId && link({ sign: 'pin', words: 'Open the place', key: 'place', go: ['places', { tab: 'place', id: o.placeId }] });

  const brings = () => (own ? sum : (n > 0 || narrow) && near(view, d, { far: false })); const said = [...first, !narrow && brings, press, only, narrow && brings, about, color, place, field, () => !known && view.need({ place: 'to see how far each place is' })];
  const scene = sceneFor({ system: best?.system }); // the sky stays while rows are picked
  if (narrow && picked) return { scene, thing: { id: e.id, kind: e.kind, name: e.name }, lists: { open: picked.terminalId, back: { words: `All ${plural(all.length, 'place')}`, go: () => view.set({ at: null }) } }, right: said };
  return { scene, sticky: !narrow, thing: { id: e.id, kind: e.kind, name: e.name }, left: narrow ? [...first, press, only] : said, right: [!narrow && chart, first1, ...folds] };
}

/** Why the answer is not the cheapest seller: the way counts too. */
const dearer = (o, c) => (c && c.terminalId !== o.terminalId && c.price < o.price && o.minutes != null && c.minutes != null ? late(c.updatedAt) ? `${num(o.price - c.price)} less at ${short(c)}, but ${reported(c.updatedAt)}` : `${num(o.price - c.price)} more than at ${short(c)}${o.here ? '' : `, but ${(o.jumps ?? 0) < (c.jumps ?? 0) ? 'without a jump' : o.minutes < c.minutes ? 'nearer' : 'reported later'}`}` : null); // "right here" stands over it
/** Who has the most of it, when that is another one. */
const richest = (open, o) => { const [m] = open.filter((x) => x.stock > 0).sort((x, y) => y.stock - x.stock); return m && m.terminalId !== o.terminalId && m.stock > o.stock ? `. ${short(m)} has the most, ${num(m.stock)}.` : ''; };
/** What may cost the ship or the load at this very counter. */
function warnings(view, o, all) { return [all && o?.sum === null && { sign: 'box', tone: 'care', words: refuses(o) }, o?.tight && narrowPads(view)].filter(Boolean); }
/** What one finds there: the counter by the name over its door, the boxes it takes, and whether it asks where things come from. */
function counterOf(w, o, own, selling) {
  if (!o) return []; const box = Math.max(0, ...(o.boxes ?? [])); const name = !o.here && counter(o); // where one stands the answer names it
  return [(name || o.inside) && { sign: 'shop', words: name ? (o.inside ? `${name}, in ${o.inside}` : name) : `In ${o.inside}` }, w.cargo && (o.upTo ? { sign: 'box', tone: 'care', words: `${selling ? 'Takes' : 'Sells'} boxes up to ${num(o.upTo)} SCU only` } : box > 0 && { sign: 'box', words: `Boxes up to ${num(box)} SCU` }), own && w.illegal && { sign: o.there?.monitored ? 'eye' : 'noeye', tone: o.there?.monitored ? 'care' : null, words: o.there?.monitored ? 'Security reported' : 'No security reported' }, o.stolen && { sign: 'stolen', words: 'Takes stolen goods' }].filter(Boolean);
}

/** Nobody buys it, or nobody sells it: what is left to do. */
function none(view, d, { two, side, found }) {
  const { e } = d; const other = side === 'sell' ? 'buy' : 'sell'; const show = (id, words, sign) => main({ sign, words, go: at(e.id, { places: id }) });
  const button = side === 'buy' && found.length ? show('find', 'Show where it turns up', 'box') : side === 'buy' && e.ore ? main({ sign: 'ore', words: 'Where to mine it', go: ['mine', { tab: 'ore', id: e.ore }] }) : side === 'sell' && d.w.verdict === 'refine' ? main({ sign: 'refinery', words: 'Refine it first', go: at(e.id) }) : d[other].rows.length ? show(other, side === 'sell' ? 'Show who sells it' : 'Show who buys it', 'shop') : main({ sign: 'search', words: 'Look up the next thing', go: () => view.search() });
  const say = side === 'sell' ? { words: 'No sell reports', lines: ['Nobody has reported a shop that buys it.'] } : { words: 'No shop is known to sell it', lines: [found.length ? 'It turns up as loot.' : e.ore ? 'It comes out of a rock.' : null] };
  const { first, button: press } = top(view, d, { two, say: { ...say, button }, loud: [] }); return { scene: side === 'buy' && e.ore ? 'mine' : 'workshop', thing: { id: e.id, kind: e.kind, name: e.name }, left: [...first, press] };
}

/** Where it lies around, who carries it, and who gives it. */
function turnsUp(view, d, { two, found, gift }) {
  const { e, got } = d; const list = found.map(spot); const [f] = list; const max = Math.max(...found.map((x) => x.chance ?? 0), 0); const get = main({ sign: 'hand', words: 'Show how to get one', go: ['gear', { id: e.id }] });
  const say = !got ? { words: 'Looking up the details', button: get } : f ? { ...(f.chance ? { number: f.chance, unit: f.per, rest: f.how } : { words: f.how }), lines: [f.where], button: get } : gift ? { words: 'Wikelo gives it', lines: ['for one of his trades'], button: main({ sign: 'swap', words: 'See the trade', go: ['progress', { tab: 'trade', id: gift.uuid }] }) } : { words: 'Nobody knows where it lies', button: get };
  const { first, button } = top(view, d, { two, say, loud: [] });
  const all = [...list.map((x, i) => ({ id: i, name: x.how, line: x.where, number: x.chance, unit: x.chance ? x.per : null, bar: max && found[i].chance ? found[i].chance / max : null })), gift && { id: 'gift', name: 'Wikelo gives it', line: gift.title, sign: 'swap', go: ['progress', { tab: 'trade', id: gift.uuid }] }].filter(Boolean);
  return { scene: sceneFor({ kind: 'looting' }), low: true, thing: { id: e.id, kind: e.kind, name: e.name }, left: [...first, button, () => got?.errors?.length > 0 && !found.length && note({ sign: 'globe', key: 'details', words: unloaded(got.errors.includes('offline')), buttons: [{ words: 'Try again', go: () => { forget(e.id); details(view, e.id); view.again(); } }] })],
    right: [() => all.length > 0 && card({ title: 'Where it turns up', key: 'found', line: ['Worked out from the game files.', 'Other places are possible.'], side: rows({ key: 'found', about: 'Where it turns up', rows: all }) })] };
}
