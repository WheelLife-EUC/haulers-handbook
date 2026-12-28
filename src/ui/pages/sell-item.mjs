// One thing, whatever it is: what to do with it, where that brings the most, and what else it is good for. The head with its one answer comes from shared-sell-thing.mjs; here stands what belongs to it.
import { a, age, and, bars, besides, block, button, buttons, buyAt, card, chooser, door, facts, flight, fold, gauges, h, howOld, info, link, links, more, note, now, num, numberField, picture, plural, rough, rows, sceneFor, shop, shops, short, small, starMap, steps, stock, thingShown, tiles, toggle, where } from '../parts/index.mjs';
import { against, at, basis, buying, colorOf, details, drawn, field, find, fitting, forget, gone, have, inGems, jump, load as along, missing, near, plainly, rare, reach, refit, since, there, top, toShop, unloaded, wayOf } from './shared-sell-thing.mjs';
export { lists } from './shared-sell-thing.mjs';

export const title = (d) => (d?.e ? `What is ${d.e.name} worth?` : 'What is it worth?');

const lean = ({ price, place, short: name, system, placeId, terminalId, shop: s, counter: c, updatedAt, stock: has, stockCode, demand, boxes, minutes, jumps, here, was, tight, there: spot }) => ({ price, place, short: name, system, placeId, terminalId, shop: s, counter: c, updatedAt, stock: has, stockCode, demand, boxes, minutes, jumps, here, was, tight, watched: !!spot?.monitored, kind: spot?.kind ?? null });
/** The places that buy it, with their seat on the map of the star system the answer lies in: those above the usual price, and the towns. */
async function mapOf(view, w, open) {
  if (w.verdict === 'refine') return w.refine.station && refineries(view, w.refine);
  const { best } = w; if (!best || best.here || w.verdict === 'fits' || (w.band === 'leave' && !w.fly)) return null;
  const m = await view.call('starMap', best.system); const spots = new Map(m.points.map((p) => [p.id, p])); const marks = new Map(); const from = w.usualSell != null && best.price > w.usualSell ? w.usualSell : 0;
  for (const o of open) if (o.system === m.system && spots.has(o.placeId) && !marks.has(o.placeId) && (o.price > from || o.placeId === best.placeId || o.here || o.was)) { const { x, y } = spots.get(o.placeId); marks.set(o.placeId, { ...o, x, y }); }
  if (!marks.has(best.placeId) || (!w.cargo && marks.size < 2)) return null;
  return { ...ground(view, m), marks: [...marks.values()] };
}
/** The map itself, with the gate one comes out of when it shows another star system than the one the player is in. */
function ground(view, m) { const home = view.me.place?.system; return { system: m.system, planets: m.planets.map(({ name, x, y }) => ({ name, x, y })), here: m.here, gate: home && home !== m.system ? m.gates.find((g) => g.to === home) ?? null : null }; }
/** Raw ore: the refinery to fly to, and the place that buys what comes out. */
async function refineries(view, { station: s, sell }) {
  const m = await view.call('starMap', s.system); const spot = m.points.find((p) => p.name === s.station); const buyer = sell && sell.system === m.system && m.points.find((p) => p.id === sell.placeId); if (!spot) return null;
  return { ...ground(view, m), refinery: { id: spot.id, short: s.short, x: spot.x, y: spot.y, minutes: s.flight?.minutes ?? null, here: !!s.flight?.here }, buyer: buyer ? { id: buyer.id, short: sell.short, price: sell.price, updatedAt: sell.updatedAt, x: buyer.x, y: buyer.y } : null, marks: [] };
}
const KINDS = [['armor piece', 'armor', /armor|Helmet|Backpack|Undersuit/i], ['ship gun', 'gun', /^Ship gun|^Turret/], ['weapon', 'rifle', /^Personal weapon/], ['part or tool', 'part', /./]];
const MANY = { 'part or tool': 'parts and tools' };
/** What the blueprints make that use it, summed up into the largest three kinds. */
function kindsOf(list) {
  const n = new Map(); for (const { what, count } of list) { const k = KINDS.find(([, , is]) => is.test(what ?? '')); n.set(k, (n.get(k) ?? 0) + count); }
  return [...n].map(([[name, draw], count]) => ({ name: count === 1 ? name : MANY[name] ?? `${name}s`, picture: draw, count })).sort((x, y) => y.count - x.count).slice(0, 3);
}

const countOf = (rows) => { const n = (group) => rows.filter((o) => o.group === group).length; return { open: n('open'), shut: n('shut'), old: n('old') }; };
export async function load(view) {
  const base = await basis(view); if (!base.e) return base; const { e, w } = base; const { id } = e;
  const [{ systems: realms }, sell, buy, run, ore] = await Promise.all([view.call('boot'), view.call('offers', id, { side: 'sell', ...(base.n > 0 && { amount: base.n }), ...reach(view) }).then((x) => gone(view, x)), !w.cargo && w.buy ? view.call('offers', id, { side: 'buy', ...reach(view) }) : null, w.cargo && w.placesBuy ? view.call('runs', { id, ...reach(view) }) : null, w.gem && e.ore && !w.buy ? view.call('ore', e.ore) : null]);
  const open = sell.rows.filter((o) => o.group === 'open').map(lean); const best = run?.best;
  return { ...base, realms, open, ore: ore && { methods: ore.methods, spot: ore.spot }, counts: countOf(sell.rows), sellers: buy && countOf(buy.rows), systems: sell.systems, map: await mapOf(view, w, open), kinds: kindsOf(e.usedIn?.kinds ?? []), run: best?.profit > 0 ? { scu: best.scu, profit: best.profit, from: best.from.short, at: best.from.placeId, to: best.to.short } : null, details: e.more ? details(view, id) : { found: [], errors: [] }, slots: w.unasked ? { ship: w.unasked, is: fitting(view, w.unasked, id) } : null };
}

// --- Under the button: watching it, and all that is asked for more seldom ---
const watch = (view, { e, w }) => link({ sign: e.pinned ? 'check' : 'star', key: 'watch', words: e.pinned ? 'Watching' : w.best || w.last ? 'Watch the price' : 'Tell me when a shop buys it', go: async () => { await view.call('pin', e.id, !e.pinned); if (!e.pinned) view.toast('It is on your Home page now.'); view.again(); } });
/** Writes down where it is left: how much, and the place by its name. */
function writeDown(view, { e, w, own }, at) {
  const now = { place: view.me.place?.short ?? '', amount: own || 1 };
  const send = async () => { await view.call('addStash', e.name, now.place, now.amount, e.id); box.close(); view.toast(`${now.place} is written down.`, { button: { words: 'What I left somewhere', go: ['sell', { tab: 'left' }] } }); view.again(); };
  const places = async (text) => [{ name: null, rows: (await view.call('places', { q: text, limit: 6 })).rows.map((p) => ({ id: p.id, name: p.name, line: p.around })) }];
  const box = small({ at, title: 'Where do you leave it?', content: [chooser({ words: 'Place', value: now.place, find: places, onpick: (p) => { now.place = p.name; } }), numberField({ words: 'How many', value: now.amount, unit: w.cargo ? 'SCU' : null, whole: !w.cargo, onvalue: (n) => { now.amount = n || 1; } }), button({ words: 'Write it down', sign: 'write', go: send })] });
}
function others(view, d) {
  const { e, w } = d; const goal = async () => { const made = await view.call('addGoalFrom', 'entry', e.id); view.toast('It is on your goals.', { button: { words: 'Open it', go: ['progress', { tab: 'goal', id: made?.id ?? null }] } }); view.again(); };
  return [{ sign: 'pin', words: 'Write down where I leave it', go: (ev) => writeDown(view, d, ev.currentTarget) }, w.verdict !== 'goal' && (e.goal ? { sign: 'goal', words: 'Open the goal', go: ['progress', { tab: 'goal', id: e.goal.id ?? e.goal }] } : { sign: 'goal', words: 'Add to goals', go: goal }),
    e.blueprint && { sign: 'blueprint', words: 'How to craft it', go: ['blueprints', { id: e.blueprint.uuid }] }, e.ore && { sign: 'ore', words: 'Where to mine it', go: ['mine', { tab: 'ore', id: e.ore }] }, w.cargo && (w.best || w.last) && { sign: 'progress', words: 'How the price changed', go: ['sell', { tab: 'time', id: e.id }] },
    w.cargo ? e.cstone && { words: 'CStone page', out: true, go: e.cstone } : { sign: 'info', words: 'All numbers and the description', go: ['gear', { id: e.id }] }].filter(Boolean);
}
const quiet = (view, d) => { const both = [watch(view, d), more({ look: 'link', rows: others(view, d) })]; return d.w.best || d.w.last || d.e.pinned ? buttons(both) : links(both); };

// --- Yours: how many, where some of it lies, what of it a job needs ---
function lying(view, { e, w }, brief = false) {
  const take = async (s) => { const n = Math.max(w.owned, s.amount); await have(view, e, n); if (w.best) view.go(wayOf(w.best, [{ id: e.id, count: n }])); };
  const taken = async (s) => { await view.call('removeStash', s.id); view.again(); view.toast(`${e.name} is off the list.`, { undo: async () => { await view.call('restoreStash', s); view.again(); } }); };
  const open = (s) => (ev) => { const box = small({ at: ev.currentTarget, title: `${e.name} in ${s.short}`, content: [h('p', `Written down ${howOld(s.at, 'ago')}.`), buttons([{ words: s.amount > 1 || w.cargo ? 'Take them along' : 'Take it along', go: () => { box.close(); return take(s); } }, { words: 'Taken', sign: 'check', go: () => { box.close(); return taken(s); } }])] }); };
  return w.left.length > 0 && (brief ? link({ sign: 'box', key: `left ${w.left[0].id}`, words: `${num(w.left[0].amount)} in ${w.left[0].short}`, hint: `${num(w.left[0].amount)} SCU lie in ${w.left[0].short}`, go: open(w.left[0]) }) : links(w.left.map((s) => ({ sign: 'box', key: `left ${s.id}`, words: w.cargo ? `${num(s.amount)} SCU lie in ${s.short}` : `You left ${num(s.amount)} in ${s.short}`, go: open(s) }))));
}
const share = (view, { owed }, brief = false) => owed > 0 && toggle({ words: `${num(owed)}${brief ? '' : owed === 1 ? ' is' : ' are'} for my job`, on: !!view.params.job, onturn: (on) => view.set({ job: on || null }) });
/** The bars: what it brings here, there and as a rule. Without an amount they stand for one. */
function sums(view, d) {
  const { e, w, n } = d; const { best } = w; const many = n || 1; const one = !n && w.cargo && h('p.quiet', w.gem ? `For 1 SCU, ${num(Math.round(1 / w.piece))} gems ` : 'For 1 SCU', w.gem && info({ about: 'how many gems', title: 'How many gems are 1 SCU?', lines: ['Worked out from the size of one in the game files. Nobody has confirmed it.'] }));
  if (w.verdict === 'fits') return null;
  if (w.verdict === 'refine') return best && [one, bars({ about: 'Refined or raw', rows: [{ value: w.refine.sum, number: rough(w.refine.sum), words: 'refined', tone: 'best' }, { value: best.price * many, words: 'raw', age: best.updatedAt }] })];
  if (w.cargo) {
    if (!best) return null;
    const all = (o) => (n ? o.sum : o.price); const full = (o) => (n && o.sold < n ? `, room for ${num(o.sold)}` : ''); if (all(best) == null) return null;
    const some = [{ value: all(best), usual: best.usual && best.price > best.usual * 1.03 ? best.usual * (n ? best.sold : 1) : null, words: `at ${best.short}${full(best)}`, tone: 'best' },
      w.here && !best.here && !best.was && all(w.here) != null && { value: all(w.here), words: `${w.here.was ? 'where you were' : 'here'}${full(w.here)}` }, w.usualSell && w.usualSell !== best.price && { value: w.usualSell * many, words: ['at the ', plainly(view, 'usual price', 'The middle one of all prices that shops pay now.')], tone: 'third' }].filter(Boolean);
    return some.length > 1 || n ? [one, bars({ about: 'What it brings', rows: some })] : null; // one bar alone says what the answer says
  }
  const from = best ?? w.last; const fresh = w.buy?.pick; if (!from || !fresh) return null;
  return [bars({ about: 'What it brings and what a new one costs', rows: [
    { value: from.price * many, words: `${best ? 'a shop pays you' : 'a shop paid'}${best?.here ? ' here' : ''}`, tone: 'best', hollow: !best }, best && w.usualSell && best.price !== w.usualSell && w.placesSell > 2 && { value: w.usualSell * many, words: 'is usual', tone: 'third' },
    { value: fresh.price * many, words: `${many > 1 ? 'new ones cost' : 'a new one costs'}${fresh.here ? ' here' : ''}` }].filter(Boolean) }),
  w.times && w.band !== 'leave' && h('p.quiet', `A new one costs ${num(w.times)} times as much, so keep it if you would ${/armor|Helmet|Backpack|Undersuit|Shirt|Jacket|Legwear|Footwear|Gloves|Hat|Glasses/i.test(e.what) ? 'wear' : 'use'} it.`)];
}
/** The three trades that need the fewest, one for each count, with the name of the prize up to "Wikelo". */
function trades(view, { e, w, own }) {
  const prize = (t) => { const name = String(t.prize ?? t.title).split(/ Wikelo/)[0]; return `for ${a(name)}`; };
  const some = [...Map.groupBy([...e.wanted].sort((x, y) => x.count - y.count), (t) => t.count).values()].map(([t]) => t).slice(0, 3);
  return some.length > 0 && gauges(some.map((t) => ({ name: `${num(Math.min(own, t.count))} of ${num(t.count)}`, words: prize(t), have: Math.min(own, t.count), of: t.count, go: ['progress', { tab: 'trade', id: t.uuid }] })), { key: 'trades' });
}

// --- Where: the map and all places ---
/** "All 6 shops, 4 old reports": together the number that stands in the switch of the page behind it. */
const every = ({ open, shut, old }, what, none) => [open > 0 && (open === 2 ? `Both ${what}s` : open === 1 ? plural(1, what) : `All ${plural(open, what)}`), shut > 0 && `${num(shut)} ${none}`, old > 0 && plural(old, 'old report')].filter(Boolean).join(', ');
const all = (d) => ({ words: every(d.counts, d.w.cargo ? 'place' : 'shop', 'full'), go: at(d.e.id, { places: 'sell' }) });
function ladder(view, d) {
  const { w } = d; const open = w.guided ? d.open.filter((o) => o.system === w.guided) : d.open; if (open.length < 2 || ['refine', 'fits'].includes(w.verdict) || w.illegal || (w.band === 'leave' && !w.fly)) return null;
  const better = new Set(open.filter((o) => o.price >= (w.here?.price ?? w.usualSell ?? 0)).map((o) => o.price)).size; // in the tall window it goes down to what is paid here, what lies below that is no place to fly to
  const steps = () => shops({ offers: open, usual: w.cargo ? w.usualSell : null, most: view.form === 'tall' && w.cargo ? Math.min(6, Math.max(3, better)) : 6, home: view.me.place?.system ?? null, word: w.cargo ? null : `${plural(open.length, 'shop')} buy it`, best: w.best?.terminalId, go: ([o]) => at(d.e.id, { places: 'sell', at: o.terminalId }), all: all(d) });
  return view.form === 'narrow' ? fold({ words: `${plural(open.length, w.cargo ? 'place' : 'shop')} buy it`, gist: open[0].price === open.at(-1).price ? num(open[0].price) : `${num(open.at(-1).price)} to ${num(open[0].price)}`, key: 'ladder' }, steps) : steps();
}
/** Forbidden goods: at the same price the place without reported security is the better one, so that stands in front. */
function unseen(view, d) {
  const { w, open } = d; if (!w.illegal || !open.length) return null; const home = view.me.place?.system ?? null; const same = open.every((o) => o.price === open[0].price);
  const list = same ? [...open].sort((x, y) => x.watched - y.watched || (x.minutes ?? 99) - (y.minutes ?? 99)) : open;
  return block({ title: same && open.length > 1 ? `All ${num(open.length)} pay the same, so go where no security is reported` : buying(open.length), link: all(d),
    parts: rows({ look: 'one', about: 'Places that buy it', key: 'unseen', rows: list.slice(0, 5).map((o) => ({ id: o.terminalId, go: at(d.e.id, { places: 'sell', at: o.terminalId }), sign: o.watched ? 'eye' : 'noeye', name: o.short, number: same ? null : num(o.price), age: h('span.age', [same && where(o, { how: 'row', home }).split(', ').slice(1).join(', '), howOld(o.updatedAt, 'row')].filter(Boolean).join(', ')), here: o.here, ear: `${where(o)}, ${o.watched ? 'security reported' : 'no security reported'}` })) }) });
}
/** What is not worth a flight can still be sold on the way: the row with its small button. */
function byTheWay(view, d) {
  const { w } = d; const { best } = w; if (w.verdict !== 'sell' || w.band !== 'leave' || w.fly) return null;
  return [block({ title: 'Sell it when you are there anyway', key: 'by the way', parts: besides({ number: num(best.price), words: best.here ? `here in ${short(best)}` : `at ${where(best, { how: 'row', home: view.me.place?.system ?? null })}`, age: since(best) }) }), buttons([{ kind: 'small', sign: best.here ? 'pin' : 'route', words: 'Show the way', key: 'the way', go: wayOf(best, along(d)) }, d.open.length > 1 && link(all(d))])];
}
function map(view, d) {
  const { e, w, map: m, systems } = d; if (!m) return null; if (m.refinery) return toRefinery(view, d); const { best } = w; const [[most]] = [...Map.groupBy(m.marks, (o) => o.price)].sort(([, x], [, y]) => y.length - x.length); const here = w.here?.price ?? most; // what one knows without flying there: the price here, else the one that most of them pay
  // a planet is known by its town, so that one always says what it pays
  const loud = (o) => o.placeId === best.placeId || o.here || o.was || o.kind === 'City' || (o.price < best.price && (o.price > here || m.marks.length < 5)); const quiet = m.marks.filter((o) => !loud(o)); const prices = quiet.map((o) => o.price); const [low, high] = [Math.min(...prices), Math.max(...prices)];
  const days = quiet.map((o) => Math.floor((now() - o.updatedAt) / 864e5)); const span = [Math.max(1, Math.min(...days)), Math.max(1, ...days)];
  const marks = m.marks.map((o) => ({ id: o.placeId, name: o.short, x: o.x, y: o.y, updatedAt: o.updatedAt, go: at(e.id, { places: 'sell', at: o.terminalId }), ...(loud(o) && { number: num(o.price), words: o.here ? `${o.short}, you are here` : o.was ? `${o.short}, where you were` : o.placeId === best.placeId ? where(o, { how: 'row' }) : w.illegal && o.watched ? `${o.short}, security` : o.short }), ...(o.placeId === best.placeId && { best: true }), ...((o.here || o.was) && { here: true, seat: 'under' }), second: !o.here && !o.was && o.price > here }));
  if (m.here && !marks.some((x) => x.here)) marks.push({ id: 'here', name: 'here', x: m.here.x, y: m.here.y, here: true, words: still(view) });
  return starMap({ about: `Map of ${m.system} with the places that buy ${e.name}`, planets: m.planets, marks, trip: best.here || best.was ? false : m.here ? true : m.gate ? { from: m.gate.id, to: best.placeId } : false, gates: m.gate ? [{ id: m.gate.id, name: m.gate.name, x: m.gate.x, y: m.gate.y, words: 'you come out here' }] : [],
    legend: quiet.length ? { mark: 'ring', words: low === high ? `also ${num(low)}, ${span[0] === span[1] ? plural(span[0], 'day') : `${span[0]} to ${plural(span[1], 'day')}`} old` : `${num(quiet.length)} more, ${num(low)} to ${num(high)}` } : null,
    others: systems.map((s) => ({ system: s.system, top: Math.max(0, ...d.open.filter((o) => o.system === s.system && !o.tight).map((o) => o.price)) })).filter((s) => s.system !== m.system && s.top > 0 && (s.top > here || !view.me.place)).map((s) => ({ system: s.system, words: `up to ${num(s.top)}`, go: at(e.id, { places: 'sell', system: s.system }) })) });
}

/** The own place on a map, where nothing else is said of it. */
const still = (view) => (view.me.place?.at && gone(view, { here: true }).was ? 'where you were' : 'you are here');
function toRefinery(view, { e, map: { refinery: r, buyer: b, here, gate, planets, system } }) {
  const marks = [{ id: r.id, name: r.short, x: r.x, y: r.y, best: true, here: r.here, number: r.short, words: r.here ? 'refinery, you are here' : `refinery${r.minutes ? `, ${num(r.minutes)} min` : ''}` }, b && { id: b.id, name: b.short, x: b.x, y: b.y, second: true, updatedAt: b.updatedAt, number: num(b.price), words: `refined, at ${b.short}` }, here && !r.here && { id: 'here', name: 'here', x: here.x, y: here.y, here: true, words: still(view) }].filter(Boolean);
  return starMap({ about: `Map of ${system}: the refinery for ${e.name}, and who buys what comes out`, planets, marks, trip: here && !r.here ? true : gate ? { from: gate.id, to: r.id } : false, gates: gate ? [{ id: gate.id, name: gate.name, x: gate.x, y: gate.y, words: 'you come out here' }] : [] });
}

/** What stands beside the answer. In one column it is a line below it that opens: the answer first, the rest for whoever wants it. */
const aside = (view, { title, gist, ...rest }) => (view.form === 'narrow' ? fold({ words: title, gist, key: rest.key }, () => card(rest)) : card({ title, ...rest }));

// --- What it can do: one drawing with its numbers ---
const CAN = {
  less: (v) => ({ number: v, words: 'off the damage' }), dps: (v) => ({ number: num(Math.round(v)), words: 'damage a second' }), mag: (v) => ({ number: v, words: 'in the magazine' }), range: (v) => ({ number: `${num(v)} m`, words: 'reach' }), speed: (v, u) => ({ number: `${num(Math.round(v))}${u ?? ''}`, words: 'top speed' }),
  hp: (v) => ({ number: num(v), words: 'shield strength' }), regen: (v) => ({ number: num(Math.round(v)), words: 'back each second' }), cooling: (v) => ({ number: num(v), words: 'cooling' }), power: (v) => ({ number: num(v), words: 'power' }), store: (v) => ({ number: v, words: 'fit into it' }), damage: (v) => ({ number: num(Math.round(v)), words: 'damage' }), food: (v) => ({ number: num(v), words: 'against hunger' }), water: (v) => ({ number: num(v), words: 'against thirst' }), efficiency: (v) => ({ number: v, words: 'of the material kept' }),
};
const COMPARE = [[/^Personal weapon/, 'Compare with other guns', 'weapons'], [/Helmet|armor|Undersuit|Backpack/i, 'Compare with other armor', 'armor']];
/** Its two numbers: those that decide whether one wants it. */
function numbers(e) {
  const get = (key) => e.stats.find((s) => s.key === key); const [cold, hot] = [get('cold'), get('hot')];
  const list = Object.keys(CAN).map((key) => [key, get(key)]).filter(([, s]) => s && s.value !== 0 && s.value !== '0%').map(([key, s]) => CAN[key](s.value, s.unit)); if (cold && hot) list.splice(1, 0, { number: `${String(cold.value).replace(' °C', '')} to ${hot.value}`, words: 'safe to wear in' });
  return list.slice(0, 2);
}
function shown(view, d) {
  const { e, w } = d; if (w.cargo) return null; const can = numbers(e); const to = COMPARE.find(([is]) => is.test(e.what)); const f = w.fits; const what = facts(fits(view, d));
  const versus = f?.better && bars({ about: f.metric.label, rows: [{ value: f.mine, number: `${num(Math.round(f.mine))}${f.metric.unit ?? ''}`, words: `with the ${e.name}`, tone: 'best' }, { value: f.own, number: `${num(Math.round(f.own))}${f.metric.unit ?? ''}`, words: `with your ${f.stock.name}` }] });
  const link = [f && !f.ok && { words: `${f.label} that fit your ship`, go: ['parts', { ship: f.ship.id, slot: f.slot }] }, to && { words: to[1], go: ['gear', { tab: to[2] }] }].filter(Boolean); const [first, second] = can;
  if (view.form === 'narrow') return versus ? fold({ words: `${e.name} against your ${f.stock.name}`, gist: against(f), key: 'can' }, () => versus) : first ? aside(view, { title: 'What it can do', gist: [first.number, first.words].join(' '), key: 'can', number: first.number, unit: first.words, line: second && [second.number, second.words].filter(Boolean).join(' '), parts: what, link }) : null;
  return thingShown({ picture: drawn(e, w.kind), numbers: versus ? [] : can, parts: [versus, versus && h('p.quiet', 'The one your ship comes with. Changed it? Then compare with that one.'), what], link });
}
/** Does it fit the own ship, and is it any good there? */
function fits(view, { e, w }) {
  const f = w.fits; if (!f) return [];
  if (!f.ok) return [{ sign: 'warn', words: `Size ${e.size} does not fit: your ${f.ship.name} takes ${f.label.toLowerCase()} of size ${f.size}.` }];
  return f.better === false && f.stock ? [{ sign: 'ship', words: `Fits your ${f.ship.name}, but ${against(f)}.` }] : [];
}

// --- Cards ---
const placePicture = (o) => sceneFor({ place: { name: o.place, kind: o.there?.kind ?? o.kind, system: o.system } });
function buyIt(view, d) {
  const { e, w, run } = d; if (!w.buy) return w.cargo && w.kind !== 'raw' ? unsold(view, d) : null; const home = view.me.place?.system ?? null; const { pick, cheapest, nearest } = w.buy; const same = (x, y) => x.terminalId === y.terminalId;
  const [o, two] = w.cargo ? [cheapest, nearest] : [pick, cheapest]; const has = w.cargo ? stock(o, view.me.ship?.scu ?? 0) : null; const more = !same(o, two) && (w.cargo || two.price < o.price) && two;
  return aside(view, { title: !w.cargo ? 'Buy it' : view.me.place && !w.buy.guided ? 'Cheapest to buy' : `Cheapest in ${o.system}`, gist: `${num(o.price)} at ${buyAt(o)}`, key: 'buy', size: view.form === 'tall' ? 's' : 'm', number: num(o.price), unit: 'aUEC', line: [o.jumps ? `at ${buyAt(o)}, ${jump(o)}` : o.here ? there(o, home) : `at ${[door(o), where(o, { home })].filter(Boolean).join(', ')}`, h('span', age(o), has && `, ${has}`), !w.cargo && w.buy.as && `Sold there as ${colorOf(w.buy.as)}, only the color differs`].filter(Boolean),
    parts: more && besides({ number: num(more.price), words: `at ${buyAt(more)}${more.jumps === 0 && o.jumps ? ', no jump' : more.jumps ? `, ${jump(more)}` : ''}`, age: since(more) }),
    link: [(w.cargo ? w.placesBuy > 1 : d.sellers.open + d.sellers.shut + d.sellers.old > 1) && { words: w.cargo ? 'See all sellers' : every(d.sellers, 'shop', 'sold out'), go: at(e.id, { places: 'buy' }) }, e.blueprint && { words: 'Craft it yourself', go: ['blueprints', { id: e.blueprint.uuid }] }].filter(Boolean),
    side: picture({ name: placePicture(o), slim: '38% 50%', plate: run?.at === o.placeId ? { number: `${num(run.profit)} profit`, words: `${num(run.scu)} SCU from ${run.from} to ${run.to}` } : null }) });
}
/** Cargo that nobody sells: how one comes by it, and how large its boxes are. */
function unsold(view, { e, w, open, ore, details: got }) {
  const box = Math.max(0, ...open.flatMap((o) => o.boxes ?? [])); const says = got && !got.errors.length ? 'No shop sells it' : 'No shop is known to sell it';
  return aside(view, { title: 'Buy it', gist: says, key: 'buy', size: 's', says, line: [w.gem && ore ? `${/hand/i.test(ore.methods.join()) ? 'You mine it by hand' : 'You mine it with a vehicle'}. The nearest is at ${ore.spot?.area ?? 'a cave'}.` : e.ore ? 'It comes out of a refinery, and the ore out of a rock.' : e.lootable ? 'It turns up as loot.' : null, box > 0 ? `Boxes up to ${num(box)} SCU.` : null].filter(Boolean), link: e.ore ? { words: 'Where to mine it', go: ['mine', { tab: 'ore', id: e.ore }] } : null, side: picture({ name: e.ore ? 'mine' : 'crates' }) });
}
/** Where it lies around or is carried, and who gives it: the best chance first. */
function turnsUp(view, d) {
  const { e, w, details: got } = d; if (w.cargo && !got?.found.length) return null; const base = { title: 'Where it turns up', key: 'found', size: 's' };
  if (!got) return aside(view, { ...base, gist: 'Looking up the details', line: 'Looking up the details' });
  const [f] = got.found.map(find); const gift = e.prizeFor?.[0]; 
  if (gift && !f) return aside(view, { ...base, title: 'Wikelo gives it', gist: 'for one of his trades', says: 'for one of his trades', line: [gift.luck?.of > 1 ? `He draws one of ${num(gift.luck.of)} prizes at random${gift.luck.rare ? ', and this one has a chance close to zero' : ''}.` : null].filter(Boolean), link: { words: gift.title, go: ['progress', { tab: 'trade', id: gift.uuid }] }, side: drawn(e) });
  if (!f) return null;
  const rest = got.found.length - 1;
  return aside(view, { ...base, gist: [f.how, f.chance && `${f.chance} ${f.per}`].filter(Boolean).join(', '), ...(f.chance ? { number: f.chance, unit: f.per, line: [f.how, f.where].filter(Boolean) } : { says: f.how, line: f.where }), link: rest > 0 ? { words: `${plural(rest, 'more way')}`, go: at(e.id, { places: 'find' }) } : null, side: f.draw });
}
/** The wiki did not answer, or there is no internet: what is known without it stands there all the same. */
function lost(view, { e, w, details: got, slots: s }) {
  const bare = got?.errors?.length > 0 && !got.found.length; const ship = ['failed', 'offline'].includes(s?.is) ? s.ship : null; const offline = s?.is === 'offline' || got?.errors.includes('offline'); if (w.cargo || (!bare && !ship)) return null;
  return note({ sign: 'globe', key: 'details', words: unloaded(offline), line: ship && `Whether it fits your ${ship.name} is not known without them.`, buttons: [{ words: 'Try again', go: () => { if (bare) forget(e.id); if (ship) refit(ship); view.again(); } }] });
}
function usedFor(view, d) {
  const { e, w, kinds } = d; const { count } = w.uses; if (['wikelo', 'craft'].includes(w.verdict) || (!count && !w.wanted)) return null;
  const to = [count > 0 && { words: count === 1 ? 'See the blueprint' : 'See all blueprints', go: ['blueprints', { material: w.uses.keys[0] }] }, w.wanted > 0 && { words: `${plural(w.wanted, 'trade')} with Wikelo`, go: ['progress', { tab: 'wikelo', q: e.name }] }].filter(Boolean);
  return aside(view, { title: 'What it is for', gist: count ? plural(count, 'blueprint') : plural(w.wanted, 'trade'), key: 'use', size: 's', number: num(count || w.wanted), unit: count ? (count === 1 ? 'blueprint' : 'blueprints') : w.wanted === 1 ? 'trade' : 'trades', line: count ? null : 'with Wikelo', link: to, side: kinds.length ? tiles(kinds.map((k) => ({ picture: k.picture, number: k.count, name: k.name })), { look: 'counts', across: kinds.length }) : null });
}
const safe = (view, d) => ['wikelo', 'craft', 'goal'].includes(d.w.verdict) && aside(view, { title: 'Keep it safe', gist: 'in a city or a station', key: 'safe', size: 's', line: 'Leave it in a city or a station, and write down where.', link: { sign: 'pin', words: 'Write down where I leave it', key: 'write', go: (ev) => writeDown(view, d, ev.currentTarget) }, side: picture({ name: 'city-night' }) });
/** Raw ore: the three steps, and what it brings as it is. */
function refining(view, d) {
  const { w, n } = d; const r = w.refine; if (!r) return null; const [m] = r.methods; const s = r.station; const scu = num(Math.round(r.back * 100) / 100); const pays = w.verdict === 'refine'; const share = `~${Math.round((r.back / r.scu) * 100)}%`;
  return card({ title: pays ? 'Refine it first' : 'Or refine it', key: 'refine', size: 'l', says: pays ? 'Three steps' : `Brings ${w.best ? 'less: ' : ''}${rough(r.sum)}`, line: [!pays && (n ? `aUEC for your ${num(n)} SCU` : 'aUEC for 1 SCU'), 'The terminal there shows the fee and the time.'].filter(Boolean),
    link: [{ words: `All ${num(r.methods.length)} methods`, go: ['mine', { tab: 'refine', key: r.ore.key, scu: n || null }] }, { sign: 'question', words: 'How is this worked out?', key: 'how', go: (ev) => { small({ at: ev.currentTarget, title: 'How is this worked out?', content: [h('p', `${m.name} gives back ${share} of the ore${s?.bonus ? `, with the ${num(Math.abs(s.bonus))}% ${s.bonus > 0 ? 'more' : 'less'} of the refinery at ${s.short} counted in` : ''}. What comes back is counted with the best price for ${r.ore.refinedName ?? 'the refined cargo'}.`), h('p.quiet', 'The fee is not taken off, because nobody publishes it.')] }); } }],
    side: steps({ look: 'drawn', key: 'refine it', rows: [s ? { title: s.flight?.here ? `The refinery here at ${s.short}` : `Fly to ${s.short}`, line: s.flight && !s.flight.here ? flight(s.flight) : null, draw: 'fly' } : { title: 'Fly to a refinery', line: pays ? null : 'None that takes it has been reported.', draw: 'fly' }, { title: `Choose ${m.name}`, line: n ? `${num(n)} SCU become ${scu} SCU` : `${share} of it comes back`, draw: 'refinery' }, r.sell && { title: `Sell it at ${short(r.sell)}`, line: h('span', `${num(r.sell.price)} for 1 SCU, `, age(r.sell)), draw: 'terminal' }].filter(Boolean) }) });
}
function raw(view, d) {
  const { w } = d; const o = w.best; if (w.verdict !== 'refine' || !o) return null; const s = w.refine.station;
  return aside(view, { title: 'Sell it raw', gist: `${num(o.price)} aUEC for 1 SCU`, key: 'raw', size: 's', number: num(o.price), unit: 'aUEC for 1 SCU', line: [s && `at ${s.short} too`, 'Raw ore brings the same at every refinery.', h('span', `Reported at ${short(o)}, `, age(o))].filter(Boolean), side: picture({ name: placePicture(s ? { place: s.station, kind: 'station', system: s.system } : o) }) });
}
/** A part that is better than the own one can still be sold. */
function orSell(view, d) {
  const { w } = d; const { best } = w; if (w.verdict !== 'fits' || !best) return null; const home = view.me.place?.system ?? null;
  return [block({ title: 'Or sell it', key: 'or sell', parts: besides({ number: num(best.price), words: `at ${where(best, { home, how: 'row' })}`, age: since(best) }) }), w.lone && facts([{ sign: 'warn', tone: 'care', words: rare(w.lone) }]), buttons([{ sign: 'route', words: toShop(best), go: wayOf(best, along(d)) }, d.open.length > 1 && link(all(d))])];
}

/** What stands straight under the button: the fine for forbidden goods, the trap with the raw ore, who Wikelo is, a part that does not fit. */
function under(view, d) {
  const { e, w, raw: ore } = d; const law = w.law ?? []; const lines = []; const whole = law.find((l) => d.realms.includes(l.land))?.land;
  if (w.illegal && !law.length) lines.push({ sign: 'forbidden', tone: 'care', words: 'Marked as illegal by players. No fine is known.' });
  if (law.length) { const first = law.find((l) => l.here) ?? law[0]; const others = law.filter((l) => l !== first).map((l) => l.land); const go = ['help', { tab: 'law' }];
    if (w.illegal) lines.push({ sign: 'warn', tone: 'care', words: `Carrying it around ${first.land} costs ${rough(first.fine)} aUEC when security finds it`, go }, others.length > 0 && { sign: 'warn', tone: 'care', words: whole ? `Also illegal everywhere else in ${whole}` : `Also illegal around ${and(others)}` });
    else lines.push({ sign: 'info', words: `Illegal ${whole ? `in ${whole}` : `around ${and(law.map((l) => l.land))}`}, allowed elsewhere`, go }); }
  if (w.kind === 'refined' && ore && w.twin) lines.push({ sign: 'question', words: `Straight from the rock? Then it brings ${num(ore.price)}.`, age: since(ore), go: at(w.twin) });
  if (w.verdict === 'wikelo') lines.push({ sign: 'question', words: "Wikelo swaps things you find for ships, armor and weapons you can't buy." });
  if (w.plain?.price ?? w.plain?.best) lines.push({ sign: 'info', words: `The plain one sells for ${num(w.plain.price ?? w.plain.best.price)}. Nobody has reported the painted one.`, go: at(w.plain.id) });
  return lines.length > 0 && facts(lines, { key: 'know' });
}

export function draw(view, d) {
  if (!d.e) return missing(view); d.gems = inGems(d); const { e, w, n } = d; const narrow = view.form === 'narrow'; const { first, button: press, only } = top(view, d); const asks = w.verdict === 'refine' && !n; const nothing = ['none', 'buy'].includes(w.verdict);
  const part = !w.fits && w.kind === 'part' && !view.me.ship;
  return { // the map, the drawing and in the wide window the list of the shops stand right on the scene, so that is the sky of the star system the answer lies in
    scene: sceneFor({ system: d.map?.system ?? (w.best ?? w.last)?.system }), low: w.cargo && !d.map, thing: { id: e.id, kind: e.kind, name: e.name },
    left: [...first, !narrow && (() => near(view, d)), asks && !narrow && (() => h('p', 'How many SCU do you have?')), asks && !narrow && (() => field(view, d)), press, () => quiet(view, d), narrow && (() => near(view, d)), only, () => under(view, d), () => view.need({ place: 'to see how far each place is' }), () => (part ? view.need({ ship: 'to see whether it fits' }) : d.slots?.is === 'looking' && h('p.quiet', { role: 'status' }, `Looking up whether it fits your ${d.slots.ship.name}`)),
      () => orSell(view, d), (narrow || !asks) && !nothing && (() => field(view, d, asks ? 'How many do you have?' : undefined)), () => (d.owed > 0 && d.w.cargo && d.w.left.length === 1 ? buttons([lying(view, d, true), share(view, d, true)]) : [lying(view, d), share(view, d)])/* both are said of the field above, so they share a line */, () => (w.verdict === 'wikelo' ? [trades(view, d), h('p.quiet', 'Each trade asks for other things too.')] : w.illegal ? null : sums(view, d))],
    third: [() => ladder(view, d), () => unseen(view, d), () => byTheWay(view, d)],
    right: [() => (narrow ? null : map(view, d)) ?? shown(view, d)],
    cards: [() => refining(view, d), () => raw(view, d), () => buyIt(view, d), () => turnsUp(view, d), () => usedFor(view, d), () => safe(view, d)],
    foot: [() => lost(view, d)],
  };
}
