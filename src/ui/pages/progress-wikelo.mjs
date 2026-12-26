// Wikelo's trades: what to bring him next, what he gives, sorted by kind, and how to come by his Favors.
import { age, amount, and, answer, block, button, buttons, card, empty, link, main, num, oldest, outlines, pick, picture, plural, rows, sceneFor, small, tag, tiles } from '../parts/index.mjs';
import { collected, drawingOf, findTrades, gateOf, given, having, lacking, luckOf, meant, needOf, patchName, prizeOf, several, toTrade, wanted } from './shared-progress-2.mjs';

export const title = 'Wikelo';
const FAVOR = 'Wikelo Favor'; const WHO = 'A trader who builds ships and gear out of things you find.';
export async function load(view) {
  const [trades, boot, { rows: ships }] = await Promise.all([view.call('wikelo'), view.call('boot'), view.call('ships')]); const prizes = new Set(trades.flatMap((t) => t.gives.map((g) => g.entryId)));
  return { hulls: Object.fromEntries(ships.filter((s) => prizes.has(s.id) && s.length && s.width).map((s) => [s.id, { name: s.name, length: s.length, width: s.width }])), kinds: [...new Set(trades.map((t) => t.group))], trades: trades.sort(nearer), missing: view.missing('jobs'), patch: patchName(boot.versions.game) };
}

const pieces = (t) => t.wants.reduce((n, w) => n + needOf(w), 0);
/** What one collects for comes first, then what the service calls the nearest. What waits for something stands behind it: what asks for the fewest things, then for the fewest pieces. */
const nearer = (a, b) => (b.goal != null) - (a.goal != null) || (a.order ?? Infinity) - (b.order ?? Infinity) || a.wants.length - b.wants.length || pieces(a) - pieces(b) || prizeOf(a).localeCompare(prizeOf(b));
export const find = findTrades;

export function draw(view, d) {
  const { kinds, trades, missing, patch, hulls } = d; const { params } = view; const set = (more) => () => view.set(more); const about = { about: 'Wikelo', title: 'Who is Wikelo?', lines: ["He swaps things you find for ships, armor and weapons you can't buy.", 'Search for something you have to see what it is good for.'], link: { words: 'About Wikelo', go: ['help', { tab: 'guide', id: 'Wikelo' }] } };
  const scene = sceneFor({ page: 'progress-wikelo' }); if (!trades.length) return { scene, about, head: [() => (missing === 'never' ? answer({ words: "Wikelo's trades could not be loaded", rest: WHO, lines: ['Check that this PC is online, then try again.'] }) : answer({ words: "Wikelo's trades are on their way", rest: WHO, lines: ['His trades come in by themselves, this page fills in then.'] }))], left: [() => missing === 'never' && main({ sign: 'undo', words: 'Try again', go: () => view.call('refresh') })] };
  const gate = gateOf(trades); const hits = params.q ? having(trades, params.q) : null; const open = (t) => ['yes', 'likely'].includes(t.can) && !t.did; const fresh = (t) => t.isNew || t.changed;
  const shown = (hits ?? trades).filter((t) => (!params.mine || open(t)) && (!params.fresh || fresh(t))); const of = (name) => shown.filter((t) => t.group === name);
  const kind = hits ? null : kinds.find((n) => n === params.kind) ?? kinds.find((n) => of(n).length) ?? kinds[0]; const list = kind ? of(kind) : shown; const lead = hits ? shown[0] : trades.find((t) => t.order === 1);
  const many = hits?.length > 1; const all = params.show === 'all' && list.length > 0; const heading = kind ?? `Trades with ${called(trades, hits, params.q)}`; const { form } = view;
  return {
    scene, about, fill: form === 'tall' || all,
    head: [() => (hits && !hits.length ? answer({ words: 'No trade has that in it', rest: 'Check the spelling, or try one word, such as Pearl or Pulse.' }) : many ? answer({ words: asked(trades, hits, params.q), rest: lead && `The nearest one takes ${wanted(lead)}.`, lines: gate && !hits.includes(gate) ? ['He wants his first trade done before all of them.'] : [] }) : lead ? first(lead, gate) : answer({ words: `${plural(trades.length, 'trade')} with Wikelo`, rest: WHO }))],
    left: [
      () => (lead ? main({ sign: 'swap', words: many ? 'See the nearest one' : 'See this trade', go: toTrade(lead) }) : hits && main({ sign: 'swap', words: 'See all trades', go: set({ q: null }) })),
      () => lead && (lead === gate || hits) && buttons([lead === gate && { sign: 'check', words: 'I have done it', key: 'done', go: () => done(view, lead) }, hits && { words: `See all ${num(trades.length)} trades`, key: 'all trades', go: set({ q: null, show: null }) }].filter(Boolean)),
      () => many && longer(trades, hits, params.q, view),
      () => !hits && block({ title: 'What he gives', parts: [
        pick({ about: 'What he gives', look: 'rows', key: 'kind', bars: false, value: kind, rows: kinds.map((n) => ({ value: n, words: n, count: of(n).length })), onpick: (n) => view.set({ kind: n, show: null }) }),
        pick({ about: 'Only', many: true, key: 'only', value: ['mine', 'fresh'].filter((k) => params[k]), rows: [{ value: 'mine', words: 'Open to me' }, { value: 'fresh', words: `${num(trades.filter(fresh).length)} new or changed in ${patch}` }], onpick: (on) => view.set({ mine: on.includes('mine') || null, fresh: on.includes('fresh') || null }) }),
      ] }),
    ],
    cards: [
      () => (list.length ? (all ? whole(list, { gate, patch, title: heading, close: set({ show: null }) }) : some(list, { hulls, patch, title: heading, most: form === 'wide' || view.guided ? 4 : 6, across: form === 'wide' ? 1 : 2, more: set({ show: 'all' }) })) : !hits && card({ title: kind, parts: empty({ at: 'card', level: 3, words: `Nothing in this group is ${params.mine ? 'open to you yet' : 'new'}.`, main: button({ words: `Show all ${num(trades.filter((t) => t.group === kind).length)}`, key: 'without', go: set({ mine: null, fresh: null, kind }) }) }) })),
      () => !hits && !all && favors(trades),
    ],
  };
}

/** The one trade that counts now, said as what to bring. */
function first(t, gate) {
  const still = lacking(t); const words = still.length ? `${t === gate ? 'First bring' : 'Bring'} Wikelo ${several(still)}` : `You have all that Wikelo wants${t === gate ? ' first' : ''}`;
  if (t === gate) return answer({ words, rest: WHO, lines: [`${plural(t.opens, 'more trade')} wait for this.`] });
  return answer({ words, rest: t.sets ? `He draws ${luckOf(t)} at random.` : `Then he gives you the ${prizeOf(t)}.`, lines: t.sum == null ? [] : [[`${num(t.sum)} aUEC in the shops, by prices `, age(oldest(t.wants.map((w) => w.offer)))]] });
}
/** What was searched for, as the trades write it when they all mean one thing: Carinite, else "pearl". */
function called(trades, hits, q) { const has = meant(trades, q); const names = [...new Set(hits.flatMap((t) => [...t.wants, ...t.gives]).filter((x) => has(x.name)).map((x) => x.name))]; return names.length === 1 ? names[0] : `"${q}"`; }
/** "9 of his trades ask for Carinite". */
function asked(trades, hits, q) {
  const has = meant(trades, q); const named = (list) => list.filter((x) => has(x.name)); const [want, give] = [hits.filter((t) => named(t.wants).length), hits.filter((t) => named(t.gives).length)];
  const what = called(trades, hits, q); const n = num(hits.length);
  return want.length === hits.length ? `${n} of his trades ask for ${what}` : give.length === hits.length ? `${n} of his trades give ${what}` : `${n} of his trades have ${what} in them`;
}
/** "10 more ask for Carinite (Pure)": one that is only called alike, one press away. */
function longer(trades, hits, q, view) {
  const names = [...new Set(trades.flatMap((t) => t.wants).map((w) => w.name))].filter((n) => n.toLowerCase().startsWith(`${q.trim().toLowerCase()} (`)); const [name] = names; const n = trades.filter((t) => !hits.includes(t) && t.wants.some((w) => w.name === name)).length;
  return names.length === 1 && n > 0 && link({ words: `${num(n)} more ${n === 1 ? 'asks' : 'ask'} for ${name}`, key: 'longer', go: () => view.set({ q: name }) });
}
const marks = (t, patch) => [t.goal && 'in your goals', t.isNew && `new in ${patch}`, t.changed && `changed in ${patch}`, t.onceOnly && 'once only', t.did && 'done'].filter(Boolean);
/** What to bring for a trade, or what of it is still missing. */
const brings = (t, most) => (!collected(t) ? wanted(t, most) : several(lacking(t), most) || 'You have all of it');
/** A ship is drawn as long and wide as it is, whatever else by its kind. */
const drawn = (t, hulls) => { const hull = hulls[given(t)[0]?.entryId]; return hull ? outlines({ ships: [hull], size: 'row' }) : drawingOf(t); };
/** The nearest ones as tiles. The same prize for different things is one tile, which shows its ways when pressed. */
function some(list, { hulls, patch, title, most, across, more }) {
  const ways = Map.groupBy(list, (t) => (t.gives.length === 1 ? prizeOf(t) : t.uuid)); const shown = [...ways.values()].slice(0, most);
  return block({ title, key: 'prizes', parts: tiles(shown.map((same) => { const [t] = same; const n = same.length; return { id: t.uuid, picture: drawn(t, hulls), over: n > 1 ? null : marks(t, patch).join(', '), name: n > 1 ? `${prizeOf(t)}, ${num(n)} ways` : prizeOf(t), line: n > 1 ? and(same.map((x) => amount(x.wants[0])), { word: 'or' }) : brings(t, 2), done: n > 1 ? null : collected(t), go: n > 1 ? waysTo(same) : toTrade(t) }; }), { about: title, across, key: 'prize' }), link: ways.size > shown.length && { sign: 'list', words: `Show all ${num(list.length)}`, key: 'show all', go: more } });
}
const ways = (same) => rows({ about: 'Ways to get it', key: 'ways', look: 'one', rows: same.map((t) => ({ id: t.uuid, name: wanted(t), go: toTrade(t) })) });
const waysTo = (same) => (e) => small({ at: e.currentTarget, title: `${prizeOf(same[0])} for`, content: ways(same) });
/** All of a kind, with what each one still asks of the player. While the first trade is open the large line says it for all of them. */
function whole(list, { gate, patch, title, close }) {
  const waits = (t) => (gate || t.did || !t.miss ? null : t.needs ? `Needs the rank ${t.needs} with him` : `${t.miss[0].toUpperCase()}${t.miss.slice(1)}`);
  return card({ title, key: 'whole', size: 'fill', parts: [link({ sign: 'left', words: 'Close the list', key: 'show all', go: close }), rows({ about: title, key: 'trades', heads: { name: 'He gives', number: 'Points with him' }, rows: list.map((t) => ({ id: t.uuid, name: prizeOf(t), marks: marks(t, patch).map((m) => tag(m)), line: [brings(t, 4), waits(t), `"${t.title}"`].filter(Boolean), number: t.rep ? num(t.rep) : null, go: toTrade(t) })) })] });
}
/** His own money. Most trades ask for it, and nobody sells it. */
function favors(trades) {
  const same = trades.filter((t) => t.gives.length === 1 && t.gives[0].name === FAVOR); const asks = trades.filter((t) => t.wants.some((w) => w.name === FAVOR)).length;
  return same.length > 0 && card({ title: `${FAVOR}s`, key: 'favors', size: 'fill', line: [`${num(asks)} of ${num(trades.length)} trades ask for them.`, 'He gives you one for any of these:'], parts: ways(same), side: picture({ name: 'station' }) });
}
async function done(view, t) { await view.call('setDid', t.uuid, true); view.toast('Noted.', { undo: () => view.call('setDid', t.uuid, false) }); }
