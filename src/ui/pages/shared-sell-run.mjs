// What the pages about selling and trading share: the load of the player, the one switch for the star system, what a shop leaves over, the map with the way on it.
import { MOST } from './shared-sell-thing.mjs';
import { UNKNOWN, amount as much, and, button, buttons, countedFrom, h, hasBall, howOld, eyed, note, now, num, onlyIn, pick, plural, rough, sceneFor, short, small, starMap, toggle, trip, way } from '../parts/index.mjs';

/** "id:3,id:12.5", the way the settings and a link carry the load. An id alone counts as one, and more than a field takes nobody has. */
export const read = (text) => String(text ?? '').split(',').map((part) => { const [id, amount = '1', ...more] = part.trim().split(':'); return { id, scu: more.length ? NaN : Math.min(MOST, Number(amount)) }; }).filter((x) => x.id && x.scu >= 0);
export const written = (list) => list.map(({ id, scu }) => `${id}:${scu}`).join();
/** Adds things to a load. What is in it already keeps the larger amount. */
export const joined = (list, more) => { const all = new Map(list.map((x) => [x.id, x.scu])); for (const { id, scu } of more) all.set(id, Math.max(all.get(id) ?? 0, scu)); return [...all].map(([id, scu]) => ({ id, scu })); };

/** Cargo in SCU, gear in pieces: "12 SCU Agricium", "3 P4-AR Rifles". */
export const goods = ({ name, amount, kind = null, cargo = kind === 'commodity' }) => much({ name, amount, kind: cargo ? 'commodity' : kind }, 'row');
/** What a place takes of a load, in a few words behind its way: "takes everything", "but no CR-60", "Agricium only", "room for 434 of 600 SCU"; alone in a cell "everything", "all but CR-60". */
export function takes({ sold, left }, cell = false) {
  if (!left.length) return cell ? 'everything' : sold.length > 1 ? 'takes everything' : 'takes all of it';
  const part = left.filter((l) => sold.some((s) => s.id === l.id)); const none = left.filter((l) => !part.includes(l));
  if (part.length) { const [p] = part; const some = sold.find((s) => s.id === p.id).amount; return `room for ${num(some)} of ${num(some + p.amount)}${p.kind === 'commodity' ? ' SCU' : ''}`; }
  return none.length > 1 && sold.length === 1 ? `${sold[0].name} only` : `${cell ? 'all but' : 'but no'} ${and(none.map((l) => l.name), { most: 2 })}`;
}
/** Why something stays with the player, as a sentence. */
export const stays = (l, o = {}) => ({ no: 'Nobody there buys it', full: 'The report says full', old: 'Only old reports', room: `Room for ${num(o.took)} of your ${num(o.took + l.amount)}${l.kind === 'commodity' ? ' SCU' : ''}`, boxes: `They only take boxes of ${num(l.least)} SCU or larger` })[l.why] ?? 'Nobody there buys it';

/** Why no place at all takes a thing, as a sentence and short for its row. It is one of nowhere[] of the service. */
export const nobody = ({ name, why: reason, offer: o, least }) => ({ full: `Every place that buys ${name} was reported full.`, room: `No place that buys ${name} has room for one box.`, boxes: o && `${short(o)} buys ${name}, but only in boxes of ${num(least)} SCU or larger.`,
  old: o && `For the ${name} there are only reports older than 60 days: ${num(o.price)} at ${short(o)}, ${howOld(o.updatedAt)}.` })[reason] || `Nobody has reported a place that buys ${name}.`;
export const nobodyIn = ({ why: reason, least } = {}, where = null) => ({ full: where ? `reported full in all of ${where}` : 'reported full everywhere', old: `only old reports${where ? ` in ${where}` : ''}`, boxes: `only in boxes of ${num(least)} SCU or larger${where ? ` in ${where}` : ''}`, room: `no room${where ? ` in ${where}` : ' for one box'}` })[reason] ?? (where ? `nobody in ${where} buys it` : UNKNOWN.sell);

/** One setting for all of Sell and trade and for Home. The other star systems stand behind the arrow beside the switch. */
export function stayIn(view, { mine, systems }) {
  const on = view.settings.system ?? ''; const turn = (system) => view.call('setSettings', { system });
  const all = (e) => { const box = small({ at: e.currentTarget, title: 'Star system', content: pick({ about: 'Star system', look: 'rows', value: on, rows: [{ value: '', words: 'All star systems' }, ...systems.map((s) => ({ value: s, words: s }))], onpick: (v) => { box.close(); turn(v); } }) }); };
  return buttons([toggle({ words: on && on !== mine ? `Only ${on}` : `Stay in ${mine}`, key: 'stay in', on: !!on, onturn: (yes) => turn(yes ? mine : '') }), button({ kind: 'sign', sign: 'chevron', ear: 'Other star systems', key: 'other systems', go: all })]);
}
/** While Guide me is on the answers come from the own star system, unless the player said "Look everywhere" on this page or chose one by the switch. */
export const guided = (view) => view.guided && !view.params.everywhere;
/** The one line that says so. It only stands where Guide me changed the answer. */
export const why = (view, mine, more = '') => note({ sign: 'helmet', key: 'guided', words: onlyIn(mine, more), buttons: [{ words: 'Look everywhere', go: () => view.set({ everywhere: true }) }] });

/** From where the minutes count: the question when nobody knows, and while the game is off the place one was at last, with a press that puts it right. */
export function whence(view, needs) {
  const words = countedFrom(view.me);
  return view.need(needs) ?? (words ? note({ sign: 'pin', key: 'counted', words, buttons: [{ words: 'Somewhere else?', key: 'where', go: (e) => view.ask('place', e.currentTarget) }] }) : null);
}
/** How far, as way() says it. Only the running game knows that somebody is here. */
export const far = (view, o, how) => (o.here && !view.me.live ? 'where you were' : way(o, how));

/** A flight with its minutes out of the seconds: only so half a minute reads "under 1 min". No second at all between two places means that both are at one planet, and how long one flies there nobody knows. */
export const leg = (f) => f && { ...f, minutes: f.seconds === 0 && !f.jumps && !f.here ? null : f.seconds == null ? f.minutes : f.seconds / 60 };
/**
 * Where the game names a place that no list knows ("Hidden Den"), or has named none for long, the service goes on counting from the last one it knew. Then nobody is "here": the page sees the player as it does with the game closed, and says from where it counts.
 * grounded(view, await last(view)): the view of a page that says where the player stands.
 */
export async function last(view) {
  const { live, place } = view.me; if (!live) return null; if (place?.at) return now() - place.at < 1800000 ? null : place;
  const known = (await view.call('game'))?.now?.place; if (!known || known.at) return null;
  const { at } = await view.call('settings'); return at?.place ? { place: at.place, short: short({ place: at.place }), system: at.system, at: at.seen ?? null } : null;
}
export const grounded = (view, place) => (place ? Object.create(view, { me: { value: { ...view.me, live: false, place } } }) : view);
/** The flight between the two places of a run, as a row says it. */
export const between = (f) => { const x = leg(f); return x && x.minutes === null && !x.jumps ? 'same planet, time not known' : way(x, 'row'); };
/** Which drive the minutes count with, for the words behind them. it: { drive, own, ship } as the service gives it with a flight or a load. */
export const driven = ({ drive, own, ship }) => `with the ${drive} drive${own ? ` that the ${ship} comes with` : `, the most common one in cargo ships${ship ? `, because the one of the ${ship} is not known` : ''}`}`;

/**
 * The way on the map of a star system. to: the stop one flies to first, then: the one after it, from: where the player is (null when nobody knows), live: the game says so. via: where something is fetched before, fetches: what that is. pay, words: what stands at the first one; go(n): what a press on a stop opens.
 * null when the map does not know the place.
 */
export function wayMap(map, { from, via = null, to, then = null, about, go = null, live = true }) {
  const at = (o) => map?.points.find((p) => p.id === o.placeId); const end = at(to); if (!end) return null;
  const inside = from && from.system === map.system; const gate = (system) => map.gates.find((g) => g.to === system); const start = inside && !to.here && (map.here ?? at(from)); const came = from && !inside && gate(from.system);
  const fetch = via && !via.here && via.system === map.system && at(via); const leaves = then && then.system !== map.system && gate(then.system);
  const next = then && then.system === map.system && at(then); const spot = (o, p, i, more) => ({ id: `stop ${i}`, x: p.x, y: p.y, number: num(o.pay), words: `${short(o)}, ${way(o, 'row')}`.replace(/, $/, ''), updatedAt: o.oldest, go: go && (() => go(i)), ...more });
  const line = [start ? 'here' : came?.id, fetch && 'fetch', 'stop 1', next ? 'stop 2' : leaves?.id].filter(Boolean);
  return starMap({ about, planets: map.planets, trip: line.length > 1 && line,
    marks: [start && { id: 'here', x: start.x, y: start.y, here: live, words: live ? `${short(from)}, you are here` : short(from) }, fetch && { id: 'fetch', x: fetch.x, y: fetch.y, words: short(via), ear: via.fetches ? `Fetch the ${via.fetches} here, ${short(via)}` : null }, spot(to, end, 1, { best: true }), next && spot(then, next, 2, { second: true })],
    gates: [came && { ...came, words: `from ${from.system}` }, leaves && { ...leaves, words: `to ${then.system}` }].filter(Boolean), others: then && then.system !== map.system ? [{ system: then.system, words: `${num(then.pay)} at ${short(then)}, ${way(then, 'row')}`, go: go && (() => go(2)) }] : [] });
}

/**
 * Takes one tick back, whatever was ticked since: each note names its own step and line. What came after it opens again with it, as the ring of a step does it, and what a tick took along before it ("Done" at the third step) opens, too.
 * id: the thing in hand, steps: as they stood before the tick, last: with it the thing is over and no longer in hand, so that tick has to go first.
 */
let ended = null;
export function untick(view, { id, steps, step, line = null, last = false, loop = false }) {
  ended = last ? id : null;
  const first = steps.find((s) => !s.done) ?? step; const some = first.lines?.some((l) => l.done);
  const open = first.n === step.n && line != null ? [{ n: step.n, line }] : some ? first.lines.flatMap((l, i) => (l.done ? [] : [{ n: first.n, line: i }])) : [{ n: first.n }];
  return async () => {
    if (ended === id) await view.call('stepDone', { undo: true }); ended = null;
    if ((await view.call('followed'))?.id === id) for (const o of open) await view.call('stepDone', { ...o, on: false });
    view.stay({ over: null, won: null, ...(loop && last && { run: id }) }); view.again();
  };
}

/** The picture of a place, by all that the service says about it, or the one of the page where that is nothing. */
export const sceneOf = (o, page) => sceneFor({ page, place: o && { ...o, name: short(o) }, system: o?.system });

// --- Trade runs ---
/** "from Chawla's Beach to Ashland, both in Pyro". home: the star system that needs no name. */
export function fromTo({ from: a, to: b }, home) { const other = (o) => (o.system === home ? '' : ` in ${o.system}`); return a.system === b.system ? `from ${short(a)} to ${short(b)}${a.system === home ? '' : `, both in ${a.system}`}` : `from ${short(a)}${other(a)} to ${short(b)}${other(b)}`; }
const ball = (place) => place.split(', ').at(-1); const opens = (o) => (o.placeId ? ['places', { tab: 'place', id: o.placeId }] : null);
const world = (o) => ({ name: short(o), system: o.system, ball: ball(o.place), sign: o.there?.kind === 'Station' ? 'dock' : null });
/** The two places of a run as two worlds, the way Home draws them. The planet a moon belongs to stands large behind it. */
export const worlds = (run) => trip({ look: 'worlds', key: 'worlds', about: `Buy at ${short(run.from)}, sell at ${short(run.to)}`, stops: [{ ...world(run.from), line: `buy at ${num(run.from.price)}` }, { ...world(run.to), line: `sell at ${num(run.to.price)}`, behind: hasBall(run.to.around) ? run.to.around : null, minutes: leg(run.flight)?.minutes, jumps: run.flight?.jumps }], back: run.back && { words: `+${num(run.back.profit)} back` } });
/** The same as a line of stops, from where the player is. The two prices stand in the picture beside it, here is how old each of them is. */
export const stops = (run, me, live = true, ages = true) => [run.way && !run.way.here && me ? { name: short(me), line: live ? 'you are here' : 'where you were', here: live } : null, { name: short(run.from), line: ages && eyed(run.from.updatedAt) ? howOld(run.from.updatedAt, 'said') : `price ${howOld(run.from.updatedAt)}`, here: live && !!run.way?.here, minutes: leg(run.way)?.minutes, jumps: run.way?.jumps, go: opens(run.from) }, { name: short(run.to), line: ages && eyed(run.to.updatedAt) ? howOld(run.to.updatedAt, 'said') : `price ${howOld(run.to.updatedAt)}`, minutes: leg(run.flight)?.minutes, jumps: run.flight?.jumps, go: opens(run.to) }].filter(Boolean);

export const LOSS = (cost) => `Cargo is not insured: lose the ship, and ${num(cost)} is gone.`;
const HELP = (id) => ['help', { tab: 'answer', id }];
/** What speaks against a run, in the order of its weight; only a report of a week and more goes before all of it. Three stand there, the rest is one press away. A press on a dotted one says more. */
export function thinks(run, ship = null, { cost = null } = {}) {
  const at = (w) => (w.ends.length > 1 ? 'either place' : short(run[w.ends[0]])); const quick = 'somebody may be quicker';
  const SAYS = {
    banned: (w) => ({ sign: 'forbidden', tone: 'care', words: `Illegal around ${and(w.lands)}`, says: w.fine ? `When security scans your ship there, it can cost you ${rough(w.fine)} aUEC and the cargo.` : 'When security scans your ship there, the cargo is gone.' }),
    pads: (w) => ({ sign: 'pad', tone: 'care', words: `The pads at ${at(w)} are reported too small for your ${ship ?? 'ship'}` }),
    money: () => (cost ? { sign: 'warn', tone: 'care', words: LOSS(cost) } : { sign: 'warn', tone: 'care', words: 'Nearly all your money, and cargo is not insured', says: 'Lose the ship, and the cargo is gone. The ship itself comes back.' }),
    unsafe: (w) => ({ sign: 'warn', tone: 'care', words: `No safe zone reported at ${at(w)}`, says: 'Players have reported no safe zone there, so weapons may work, and nobody protects you.' }),
    high: (w) => ({ sign: 'clock', words: `${short(run.to)} usually pays ~${num(Math.round(w.usual / 100) * 100 || Math.round(w.usual))}, that makes ${rough(w.profit, 100)}` }),
    stock: (w) => ({ sign: 'crate', words: `${num(w.scu)} of ${num(w.stock)} in stock: ${quick}` }),
    age: (w) => ({ sign: 'clock', tone: w.red ? 'bad' : null, words: `A report is ${plural(w.days, 'day')} old` }),
    byHand: (w) => ({ sign: 'hand', words: `${plural(w.boxes, 'box', 'boxes')} to move by hand`, go: HELP('use-tractor-beam') }),
    room: (w) => ({ sign: 'crate', words: `Room for ${num(w.room)} in ${short(run.to)}, you bring ${num(w.scu)}: ${quick}` }),
    marked: (w) => ({ sign: 'warn', tone: 'bad', words: `${w.words}${w.own ? ` (${w.own})` : ''}`, go: ['places', { tab: 'danger' }] }), // the player's own mark, see shared-danger.mjs
    jump: () => ({ sign: 'gate', tone: 'care', words: `Your ${ship ?? 'ship'} has no jump module, and this way needs one`, go: HELP('fly-to-another-system') }),
    unknown: (w) => ({ sign: 'question', words: `Nobody has reported ${and(w.ends.map((end) => (end === 'from' ? 'how much is in stock' : 'how much room there is')))}` }),
  };
  const known = run.warnings.filter((w) => SAYS[w.kind]); const old = (w) => w.kind === 'age' && w.red;
  return [...known.filter(old), ...known.filter((w) => !old(w))].map((w) => { const { says, words, ...row } = SAYS[w.kind](w); return { kind: w.kind, words, ...(says && { go: (e) => small({ at: e.currentTarget, title: words, content: h('p', says) }) }), ...row }; });
}
/** The address of one run, counted with what this page was told to count with. */
export const toRun = (run, { scu = null, money = null, everywhere = null } = {}) => ['sell', { tab: 'runs', run: run.key, ...(scu && { scu }), ...(money && { money }), ...(everywhere && { everywhere }) }];
