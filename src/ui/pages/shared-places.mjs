// What the pages of Places say in the same way: which place is meant, what it is, what it has, what sells there and what is worth buying. A place that is here and one that is far away have the same build, so a player learns it once.
import { a, age, amount, and, answer, bars, block, buttons, card, chooser, countedFrom, facts, few, fields, fold, h, howOld, link, links, main, note, now, num, numberField, oldest, onlyIn, plural, room, rows, sceneFor, services, short, signed, small, start, steps, stock, table, tabs, tag, UNKNOWN, way, where, withKeys } from '../parts/index.mjs';

const flat = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** "ARC-L4 Faint Glen Station, ArcCorp": how offers, trips and the way write it. */
export const inFull = (p) => [p.name, flat(p.around) !== flat(p.name) && p.around].filter(Boolean).join(', ');

// --- What it is, in words ---
const KIND = { UGF: 'underground facility', 'Underground Facility (UGF)': 'underground facility', FOB: 'forward operating base', 'Distribution Centre': 'distribution center', Multiple: 'point of interest' };
export const ONLY_MAP = 'Only on the star map';
export const kindOf = (p) => (p.kind === ONLY_MAP ? 'on the star map' : KIND[p.type] ?? String(p.type ?? p.kind).toLowerCase());
/** "on Lyria, a moon of ArcCorp", "at ArcCorp", or nothing for what flies free. */
export function lies(p) {
  const body = p.moon ?? p.planet; if (!body || flat(p.name) === flat(body)) return '';
  return `${/^(station|comm array)$/i.test(p.type) ? 'at' : 'on'} ${body}${p.moon ? `, a moon of ${p.planet}` : ''}`;
}
const SIZES = { S: 'small', M: 'medium', L: 'large', XL: 'extra large' };
/** "Pads for small and medium ships". */
export const padsOf = (p) => { const all = String(p.pads ?? '').split(',').filter(Boolean); return !all.length ? '' : all.length === 4 ? 'Pads for ships of every size' : `Pads for ${and(all.map((s) => SIZES[s] ?? s))} ships`; };

const LONG = 30 * 60000;
/** When the game named the own place last, if it has been silent for so long that nobody can say one is still there; else null. */
export const wasAt = (view) => { const at = view.me.place?.at; return at && now() - at >= LONG ? at : null; };
/** "you are here", and hours after the game was closed "you were here". */
export const youHere = (view) => (wasAt(view) ? 'you were here' : 'you are here');
const youThere = (view) => (wasAt(view) ? `You were there ${howOld(wasAt(view), 'ago')}.` : 'You are there.');

/** The picture that belongs to a place. */
export const sceneOf = (p) => sceneFor({ place: p });

const DOES = [['refinery', 'refine ore'], ['trade', 'trade'], ['shops', 'shop'], ['clinic', 'heal'], ['refuel', 'refuel'], ['repair', 'repair'], ['habs', 'sleep'], ['food', 'eat'], ['freight,cargo,loading', 'load cargo'], ['docking', 'dock a large ship']];
/** "Trade, shop, heal, refuel, repair, sleep and eat": what one goes there for. From eight on the list would only be long. */
export const forWhat = (has) => { const all = DOES.filter(([ids]) => ids.split(',').some((id) => has.includes(id))).map(([, does]) => does); return all.length === DOES.length ? 'Everything you need' : all.length > 7 ? 'Almost everything you need' : start(and(all)); };

// --- What the player has to sell, and has left somewhere ---
/** The list of "Sell what I have" as the settings keep it: "commodity|agricium:12,…". */
export const onSale = (settings) => String(settings.selling ?? '').split(',').filter(Boolean).map((x) => { const at = x.lastIndexOf(':'); return { id: x.slice(0, at), scu: Number(x.slice(at + 1)) }; });
/** Kinds of things as the shops have them: "helmets", "torso armor". The names of the things themselves go through amount() of the parts. */
const some = (name) => (/(s|wear|armor|food|ammo)$/i.test(name) ? name : /[^aeiou]y$/.test(name) ? `${name.slice(0, -1)}ies` : `${name}s`);
/** "12 SCU of Agricium", "2 P4-AR Rifles", "3 CR-60". */
export const much = ({ kind, amount: many, what, name = what }) => amount({ kind, amount: many, name });
/** Where the notes say that this load lies, when that is another place: "noted in Lorville", or "Agricium is noted in Lorville" when it is only a part of it. */
export function noted({ sold }) { const there = sold.filter((s) => s.noted); if (!there.length) return null; const spots = and([...new Set(there.map((s) => s.noted))]); return there.length === sold.length ? `noted in ${spots}` : `${and(there.map((s) => s.name))} ${there.length === 1 ? 'is' : 'are'} noted in ${spots}`; }
/** "your 12 SCU of Agricium", "your Agricium and Gold", "your Agricium and 2 more things". */
export const yours = ({ sold }) => (sold.length === 1 ? `your ${much(sold[0])}` : `your ${sold[0].name} and ${sold.length === 2 ? sold[1].name : plural(sold.length - 1, 'more thing')}`);

/** Do both places take the same things, and as many of them? Else two sums say nothing about each other. */
const alike = (a, b) => a.sold.length === b.sold.length && a.sold.every((x) => b.sold.some((y) => y.id === x.id && y.amount === x.amount));

/** Guide me keeps to the own star system, until the player wants to look everywhere. */
export const guided = (view) => view.guided && !view.params.everywhere;
/** Everything a page of one place stands on. p: what place() gave. Of the long lists only what is shown now comes along. */
export async function read(view, p) {
  const { settings, params } = view; const { here } = p; const list = onSale(settings); const legalOnly = settings.legalOnly !== false;
  const counter = p.gearShops.find((s) => s.sells > 0 && s.shop === params.shop)?.shop ?? null; const whole = counter ? 'buy' : ['sell', 'buy'].find((x) => x === params.all) ?? null; // the whole list that is open, if one is. Another word in the address opens none
  const [stash, all] = await Promise.all([view.call('stash'), list.length ? view.call('sellAll', list, { legalOnly, limit: 500 }) : null]);
  const mine = all?.rows.find((r) => r.placeId === p.id) ?? null; const at = all?.rows.find((r) => r.here) ?? null;
  const best = here && mine ? (await view.call('sellAll', list.filter((x) => mine.sold.some((s) => s.id === x.id)), { legalOnly, system: guided(view) ? p.system : null, limit: 1 })).single : null;
  const own = new Map(list.map((x) => [x.id, x.scu])); const spot = (id) => stash.find((s) => s.entryId === id && s.placeId !== p.id)?.place ?? null;
  const sells = (r) => ({ id: r.id, kind: r.kind, name: r.name, what: r.what, price: r.offer.price, usual: r.usualSell ?? null, at: r.offer.updatedAt, room: r.kind === 'commodity' ? room(r.offer) : '', old: !!r.offer.old, illegal: r.illegal, fresh: r.isNew, own: own.get(r.id) ?? null, noted: own.has(r.id) ? spot(r.id) : null, shop: r.shop ?? '', else: r.kind !== 'commodity' && r.sell && !r.sell.old && r.sell.price > r.offer.price ? { price: r.sell.price, short: short(r.sell), at: r.sell.updatedAt } : null });
  const buys = (r) => ({ id: r.id, kind: r.kind, name: r.name, what: r.kind === 'ship' ? 'Ship' : r.what, price: r.offer.price, at: r.offer.updatedAt, stock: r.kind === 'commodity' ? stock(r.offer) : '', old: !!r.offer.old, illegal: r.illegal, fresh: r.isNew, gain: r.profit, best: r.best && r.profit ? { price: r.best.price, short: r.best.short, system: r.best.system, minutes: r.best.minutes, jumps: r.best.jumps, here: r.best.here, tight: r.best.tight, at: r.best.updatedAt } : null });
  const legal = (r) => !legalOnly || !r.illegal; const first = (a, b) => (b.own ? 1 : 0) - (a.own ? 1 : 0) || (b.usual ? b.price / b.usual : 0) - (a.usual ? a.price / a.usual : 0) || b.price - a.price;
  const cargoSell = p.cargoSell.filter(legal).map(sells).sort(first); const gearSell = p.gearSell.filter(legal).map(sells).sort((a, b) => (b.own ? 1 : 0) - (a.own ? 1 : 0) || b.price - a.price); const cargoBuy = p.cargoBuy.filter(legal).map(buys);
  const worth = (list) => list.filter((r) => r.gain > 0 && !r.best.tight && !r.old); const firsts = (list) => worth(list).slice(0, 3).map((r) => `${r.id} ${r.best.short}`).join();
  const good = cargoSell.filter((r) => r.own || (r.usual && !r.old && r.what !== 'Cargo, temporary' && r.room !== UNKNOWN.full));
  const only = p.guided && (whole === 'buy' || firsts(cargoBuy) !== firsts((await view.call('place', p.id)).cargoBuy.filter(legal).map(buys))) ? p.guided : null; // Guide me is named where another row would stand here without it
  return {
    here, whole, counter, place: { id: p.id, name: p.name, short: p.short, kind: p.kind, type: p.type, system: p.system, around: p.around, services: p.services, pads: p.pads, marker: p.marker, faction: p.faction, desks: p.desks ?? [], plan: p.plan ?? null, fuel: p.fuel, wiki: p.wiki, safe: p.safe, watched: p.watched, tight: p.tight, hidden: p.hidden, times: p.times, hot: p.hot, goals: p.goals, step: p.step },
    lies: lies(p), kind: kindOf(p),
    count: { cargoSell: cargoSell.length, gearSell: gearSell.length, cargoBuy: cargoBuy.length, gearBuy: p.gearBuy.length, banned: p.cargoSell.length + p.cargoBuy.length - cargoSell.length - cargoBuy.length },
    sell: whole === 'sell' ? { cargo: cargoSell, gear: gearSell } : { cargo: good.slice(0, 3), gear: gearSell.slice(0, 3) },
    buy: { cargo: whole === 'buy' ? cargoBuy : worth(cargoBuy).slice(0, 3), gains: cargoBuy.filter((r) => r.gain > 0).length, shops: p.gearShops.filter((s) => s.sells), things: counter ? p.gearBuy.filter((r) => r.shop === counter).map(buys) : [] },
    load: mine && { pay: mine.pay, at: mine.oldest, sold: mine.sold.map(({ id, name, kind, amount, pay }) => ({ id, name, kind, amount, pay, noted: spot(id) })), price: mine.sold.length === 1 ? mine.sold[0].at[0].offer.price : null },
    than: !p.here && mine && at && alike(mine, at) ? { more: mine.pay - at.pay, at: oldest([mine.oldest, at.oldest]) } : null,
    better: best && !best.here && !best.tight && best.pay > mine.pay ? { short: best.short, minutes: best.minutes, jumps: best.jumps, more: best.pay - mine.pay } : null,
    left: stash.filter((s) => s.placeId === p.id), only,
  };
}

// --- What is said while a list is not there that only a piece of a page stands on: never that nobody has reported it ---
const noGear = (view) => ({ coming: 'The gear prices are on their way.', never: 'The gear prices could not be loaded.' })[view.missing('gear')] ?? null;
export const noWay = (view, words) => ({ coming: 'The star map is still on its way.', never: 'The star map could not be loaded.' })[view.missing('map')] ?? words;

// --- What a word of the game means, in the helper's own words ---
/** Says it in a small window. more: what else belongs to it here, to: where it leads. An answer with steps leads to them. */
const means = (view, id, { more = null, to = null } = {}) => async (e) => { const at = e.currentTarget; const w = await view.call('coachAnswer', id); if (!w) return; const on = to || (w.steps.length > 0 && { words: 'Show all steps', go: ['help', { tab: 'answer', id }] }); small({ at, title: w.title, content: [h('p', w.short), w.note && h('p.quiet', w.note), more?.(), on && link(on)].filter(Boolean) }); };
/** "Hydrogen 773 aUEC, quantum 1,740 aUEC", with the older of both ages. */
const fuel = ({ fuel: f }) => f && facts([{ sign: 'refuel', words: ['hydrogen', 'quantum'].filter((k) => f[k]).map((k, i) => `${i ? k : start(k)} ${num(f[k].price)} aUEC`).join(', '), more: howOld(oldest([f.hydrogen, f.quantum])) }]);
const open = (view, more) => [view.screen, { ...view.params, all: null, shop: null, ...more }];
export const thing = (r) => (r.kind === 'commodity' ? ['sell', { tab: 'worth', id: r.id }] : ['gear', { id: r.id }]);

// --- The parts ---
/** What kind of place it is, and whether it is safe. That nobody said so never means that it is not. more: a row that only this page has. told: the large line has said already what it is. */
export const about = (view, d, { more = null, named = true, told = false } = {}) => facts([
  !told && (({ name, times, system }) => { const what = start([times > 1 && `${num(times)} of them`, [d.kind, d.lies].filter(Boolean).join(' '), system].filter(Boolean).join(', ')); return named && !d.here ? { sign: 'pin', words: name, more: what } : { sign: 'pin', words: what }; })(d.place), more,
  d.place.safe ? { sign: 'shield', tone: 'good', words: 'Safe zone', go: means(view, 'armistice-zone') } : { sign: 'shield', words: 'No safe zone reported', go: means(view, 'armistice-zone') },
  d.place.watched ? { sign: 'eye', words: 'Security reported', go: means(view, 'monitored-space') } : { sign: 'noeye', words: 'No security reported', go: means(view, 'monitored-space') },
  d.place.hot && { sign: 'flame', tone: 'care', words: 'Boiling hot outside' }, padsOf(d.place) && { sign: 'pad', tone: d.place.tight ? 'care' : null, words: padsOf(d.place), more: d.place.tight && d.here ? `too small for your ${view.me.ship?.name ?? 'ship'}` : null },
  d.place.marker === false && { sign: 'hand', words: 'No quantum marker, so you fly there by hand' },
], { key: 'about', across: view.form === 'narrow' });

/** Does nobody know the way to these places, as from a belt? Then none of them can be called the nearest. */
export const blind = (near) => Object.values(near ?? {}).some((o) => !o.known);
/** What is there and what is not. near: the nearest place for each that is not, else they stand there without one. Where only prices are reported there is nothing to say. flat: all in one row. */
export function signs(view, d, near = null, { title = null, flat = false } = {}) {
  const legal = view.settings.legalOnly !== false; const { place: p } = d; const spot = d.here ? 'here' : 'there'; const sale = (d.count.cargoSell > 0 || d.count.gearSell > 0) && { words: `See what sells ${spot}`, go: open(view, { all: 'sell' }) }; const eats = d.buy.shops.filter((s) => s.kinds.some((k) => /^(Food|Drink)$/.test(k.name))); const loads = means(view, 'buy-and-load-cargo');
  const go = { refinery: means(view, 'refinery', { to: { words: 'What to do with ore', go: ['mine', { tab: 'refine' }] } }), trade: means(view, 'trading-console', { to: sale }), shops: d.buy.shops.length > 0 ? () => { look(d, 'buy', 'gear'); view.go(open(view, { all: 'buy' })); } : means(view, 'buy-in-shop'), clinic: means(view, 'heal-myself'), refuel: means(view, 'repair-refuel-restock', { more: () => fuel(p) }), repair: means(view, 'repair-refuel-restock'), habs: means(view, 'hab'), food: means(view, 'hungry-or-thirsty', { more: () => links(eats.map((s) => ({ words: s.shop, sign: 'food', go: open(view, { shop: s.shop }) }))) }), freight: means(view, 'freight-elevator'), cargo: loads, loading: loads, docking: means(view, 'dock'), stolen: means(view, 'sell-cargo', { to: sale }) };
  const none = !d.count.cargoSell && !d.count.gearSell && !d.count.cargoBuy && !d.count.gearBuy; const empty = none && !p.services.length; const lack = none && noGear(view); const prices = lack ? 'cargo prices' : 'prices';
  const lines = none ? [empty ? `Nobody has reported shops or ${p.kind === ONLY_MAP ? 'landing pads' : prices} ${spot}.` : `Nobody has reported ${prices} ${spot}.`, lack, empty && p.hidden && 'The game files mark this place as hidden on the star map, so a job, a friend or a guide may have to lead you there.'] : []; if (blind(near)) lines.push(`These places have them. ${noWay(view, 'How long the flight takes isn\u2019t known.')}`); if (!p.services.length && !near && !none) return null;
  return card({ title: title ?? (none ? `What is ${spot}` : null), key: 'signs', line: lines.filter(Boolean), ear: `What is ${spot}`, parts: (!empty || near) && services({ have: p.services, near: near ?? false, look: 'here', flat, go, out: legal ? ['stolen'] : [] }) });
}

const shown = { sell: 'cargo', buy: 'cargo' }; const pressed = { sell: null, buy: null }; // cargo or gear, and at which place that was pressed
const look = (d, list, kind) => { shown[list] = kind; pressed[list] = d.place.id; };
const COUNTS = { sell: { cargo: 'cargoSell', gear: 'gearSell' }, buy: { cargo: 'cargoBuy', gear: 'gearBuy' } };
/** What was looked at last counts for the next place too, unless there is none of it and some of the other: then the place would look empty. */
const looked = (d, list) => { const last = shown[list]; const other = last === 'gear' ? 'cargo' : 'gear'; const n = COUNTS[list]; return pressed[list] !== d.place.id && !d.count[n[last]] && d.count[n[other]] ? other : last; };
const turn = (view, d, list) => tabs({ about: list === 'sell' ? 'What they buy' : 'What they sell', key: `${list} of`, open: d.counter ? 'gear' : looked(d, list), onpick: (id) => { look(d, list, id); if (d.counter) view.go(open(view, { all: 'buy' })); else view.redraw(); }, rows: [{ id: 'cargo', words: 'Cargo', count: d.count[COUNTS[list].cargo] }, { id: 'gear', words: 'Gear', count: noGear(view) ? null : d.count[COUNTS[list].gear] }] });
const showAll = (view, count, list) => link({ words: `Show all ${num(count)}`, sign: 'list', go: open(view, { all: list }) });
/** How far above the usual price: "+19%", nothing when it is as always. */
const above = (r) => (r.usual ? Math.round((r.price / r.usual - 1) * 100) : 0); const over = (r) => { const by = above(r); return by ? `${signed(by)}%` : null; };
/** A shop as a row: "315 things", and the kinds it has most of. One that has a single kind says that: "68 ships". */
const shopRow = (view, s) => { const [one, two] = s.kinds; const only = one && !two && one.name !== 'Item'; const names = s.kinds.filter((k) => k.name !== 'Item').map((k) => some(k.name).toLowerCase()); return { id: s.shop, name: s.shop, line: only ? null : names.join(', '), number: num(s.sells), unit: only ? (s.sells === 1 ? one.name.toLowerCase() : names[0]) : s.sells === 1 ? 'thing' : 'things', age: s.updatedAt, go: open(view, { shop: s.shop }) }; };

/** What they take off your hands: the player's own load first, then what beats its usual price most. The words have the first of them, the list goes on with the next two. Bars against the usual price, because 31,000 for Gold and 10,000 for Agricium cannot be held against each other. said: the large line of the page names the load already. */
export function sells(view, d, { said = false } = {}) {
  const gear = looked(d, 'sell') === 'gear'; const spot = d.here ? 'here' : 'there'; const title = `Sell ${spot}`; const list = d.sell[gear ? 'gear' : 'cargo']; const all = d.count[gear ? 'gearSell' : 'cargoSell']; const own = !said && d.load && (!gear || d.load.sold.some((s) => s.kind !== 'commodity'));
  if (!d.count.cargoSell && !d.count.gearSell) return d.count.cargoBuy || d.count.gearBuy ? card({ title, key: 'sell', line: `Nobody has reported that they buy cargo ${spot}.` }) : null; // without any price the card of the signs says so
  const told = d.load?.sold.length === 1 && (own || said); // the age of the own price stands with the load already
  const top = own ? null : list.find((r) => !(said && r.own)) ?? list[0]; const rest = list.filter((r) => r !== top).slice(0, gear ? 1 : 2); const by = top && !gear ? above(top) : 0;
  const words = own ? { number: num(d.load.pay), unit: 'aUEC', line: [`for ${yours(d.load)}`, age(d.load.at), noted(d.load)] }
    : top ? { number: num(top.price), unit: 'aUEC', line: [[gear ? 'for ' : 'for 1 SCU of ', link({ words: top.name, sign: null, key: 'best sale', go: thing(top) })], gear ? top.shop && `at ${top.shop}` : by && `${num(Math.abs(by))}% ${by > 0 ? 'over' : 'under'} the usual price`, age(top.at)] }
      : { line: (gear && noGear(view)) || (all ? 'All their prices are old.' : `Nobody has reported that they buy ${gear ? 'gear' : 'cargo'} ${spot}.`) };
  const more = all > rest.length + (top ? 1 : 0) && showAll(view, all, 'sell');
  return card({ title, key: 'sell', size: 's', ...words, link: more,
    side: [turn(view, d, 'sell'), rest.length > 0 && bars({ key: 'sells', about: title, look: 'rows', heads: gear ? null : { [view.form === 'wide' ? 'bar' : 'number']: 'for 1 SCU' }, line: gear ? null : { value: 1, words: 'usual' }, rows: rest.map((r) => ({ id: r.id, name: r.name, go: thing(r), age: r.own && told ? null : r.at, ...(gear ? { words: r.shop, value: r.price, more: r.else && `${num(r.else.price)} at ${r.else.short}` } : { words: r.own && !own ? (d.here && r.noted ? `yours, noted in ${r.noted}` : 'yours') : null, value: r.usual ? r.price / r.usual : null, number: num(r.price), more: over(r), tone: r.own ? 'best' : 'plain' }) })) })].filter(Boolean) });
}

/** What is worth taking along: the gain on 1 SCU at the best place where this ship can land. The words have the best of it, the list goes on with the next. Two prices have one age, the older one. */
export function buying(view, d) {
  const gear = looked(d, 'buy') === 'gear'; const spot = d.here ? 'here' : 'there'; const title = `Worth buying ${spot}`; const list = gear ? d.buy.shops.slice(0, 2) : d.buy.cargo; const [top, ...others] = list; const rest = gear ? list : others;
  if (!d.count.cargoBuy && !d.count.gearBuy) return null;
  const words = gear && noGear(view) ? { line: noGear(view) } : gear ? { number: num(d.count.gearBuy), unit: d.count.gearBuy === 1 ? 'thing' : 'things', line: top ? `in ${plural(d.buy.shops.length, 'shop')}` : null }
    : top ? { number: signed(top.gain), unit: 'for 1 SCU', line: [[link({ words: top.name, sign: null, key: 'best buy', go: thing(top) }), [` to ${top.best.short}`, way(top.best, d.here ? 'line' : 'row')].filter(Boolean).join(', ')], d.here ? `${num(top.price)} here, ${num(top.best.price)} there` : `buy at ${num(top.price)}, sell at ${num(top.best.price)}`, age(oldest([top.at, top.best.at]))] }
      : { line: d.buy.gains ? 'What brings more elsewhere has an old price, or pads too small for your ship.' : d.count.cargoBuy ? `Nothing from ${spot} sells for more elsewhere.` : `Nobody has reported cargo for sale ${spot}.` };
  const more = gear ? top && link({ words: d.buy.shops.length === 1 ? 'Show the shop' : `Show all ${num(d.buy.shops.length)} shops`, sign: 'list', go: open(view, d.buy.shops.length === 1 ? { shop: top.shop } : { all: 'buy' }) }) : d.count.cargoBuy > list.length && showAll(view, d.count.cargoBuy, 'buy');
  return card({ title, key: 'buy', size: 's', ...words, link: more,
    side: [turn(view, d, 'buy'), !gear && d.buy.gains === 1 && top && h('p.quiet', `Nothing else from ${spot} sells for more elsewhere.`), rest.length > 0 && rows({ key: 'buys', about: title, look: 'two', rows: rest.map((r) => (gear ? shopRow(view, r) : { id: r.id, name: r.name, line: `${num(r.price)} ${spot}, ${num(r.best.price)} at ${r.best.short}`, number: signed(r.gain), age: oldest([r.at, r.best.at]), bar: r.gain / top.gain, go: thing(r) })) }), !gear && d.only && onlyHere(view, d.only)].filter(Boolean) });
}
/** Stands under an answer that would be another one without Guide me. */
export const onlyHere = (view, system) => note({ sign: 'helmet', key: 'only here', words: onlyIn(system), buttons: [{ words: 'Look everywhere', go: () => view.set({ everywhere: true }) }] });

// --- What was left there ---
const take = (view, all) => async () => { for (const s of all) await view.call('removeStash', s.id); view.toast(`${all.length === 1 ? much(all[0]) : plural(all.length, 'thing')} ${all.length === 1 && all[0].amount === 1 ? 'is' : 'are'} off the list.`, { undo: async () => { for (const s of all) await view.call('restoreStash', s); } }); };
/** What, how many, and it is written down. While one types, the things of that name stand there; what the helper does not know is kept as it was typed. */
const writeDown = (view, d) => (e) => {
  let what = ''; let entry = null; let many = 1;
  const find = async (text) => { if (!text) return []; [what, entry] = [text, null]; const found = await view.call('search', text, { limit: 6 }); return [{ rows: [...found.map((r) => ({ id: r.id, name: r.name, line: r.what })), !found.some((r) => flat(r.name) === flat(text)) && { id: 'typed', name: text, line: 'as you typed it' }].filter(Boolean) }]; };
  const count = numberField({ words: 'How many', value: 1, onvalue: (n) => { many = n; } });
  const send = async () => {
    if (many == null || count.querySelector('[aria-invalid="true"]')) throw new Error('How many? Put in a number above 0.'); // what is no number tells the field, but not the page
    if (entry && entry.kind !== 'commodity' && !Number.isInteger(many)) throw new Error('How many? Put in a whole number.');
    const had = new Map(d.left.map((s) => [s.id, s.amount])); const now = await view.call('addStash', entry?.name ?? what, d.place.name, many, entry?.id ?? null); box.close();
    view.toast(`${much({ ...(now.find((s) => s.placeId === d.place.id && s.amount !== had.get(s.id)) ?? { what }), amount: many })} in ${d.place.name}. Written down.`); // as the service has kept it: "agricium" is cargo and goes by SCU
  };
  const box = small({ at: e.currentTarget, title: d.here ? 'What do you leave here?' : `What do you have in ${d.place.name}?`, content: fields({ key: 'write down', rows: [chooser({ words: 'What', hint: 'Type its name', find, own: true, onpick: (r) => { entry = r.id && r.id !== 'typed' ? r : null; what = r.name; } }), count], yes: 'Write it down', onsend: send, onclose: () => box.close() }) });
};
export const taken = (view, d) => ({ sign: 'check', words: 'Taken', go: take(view, d.left) });
/** "You left 2 P4-AR Rifles here", or the way to write down something. named: the large line says what lies here. */
export function leftThere(view, d, { named = false } = {}) {
  const here = d.here ? 'here' : 'there'; const [one] = d.left; const write = { words: one ? 'Add more' : `Write down what I leave ${here}`, go: writeDown(view, d) };
  if (!one || named) return link({ ...write, sign: 'plus', key: 'write down' });
  return block({ title: d.left.length === 1 ? `You left ${much(one)} ${here}` : `You left ${plural(d.left.length, 'thing')} ${here}`, parts: [d.left.length > 1 && rows({ key: 'left', look: 'one', first: 4, rows: d.left.map((s) => ({ id: s.id, name: much(s), button: { words: 'Taken', go: take(view, [s]) } })) }), buttons([d.left.length === 1 && { ...taken(view, d), kind: 'small' }, { ...write, kind: 'small' }].filter(Boolean))] });
}

/** Where the trade kiosks stand, and how one walks there. What nobody described has the photo, or nothing at all: at an outpost with a single kiosk there is not much to say. */
export function desks(view, d) {
  const all = d.place.desks.filter((x) => x.how || x.photo); if (!all.length) return null; const { plan } = d.place; const led = /^(City|Station)$/.test(d.place.kind); const alone = led && all.length === 1 && !!all[0].how; const MAP = 'Lost? Press F2, then 1, for the map.'; const nameOf = (x) => [x.counter, x.inside].filter(Boolean).join(', ');
  const photo = (x) => x.photo && link({ words: 'See a photo', sign: 'picture', key: `photo ${nameOf(x)}`, ear: `See a photo of ${nameOf(x) || 'the trade kiosk'}`, go: () => view.call('openLink', x.photo) });
  const about = (x) => [x.how && steps({ about: `The way to ${nameOf(x)}`, key: `walk ${nameOf(x)}`, names: ['F2', '1'], rows: [...x.how, alone && MAP].filter(Boolean).map((title) => ({ title })) }), photo(x)];
  return card({ title: 'Where the trade kiosk is', key: 'desks', parts: [
    led && !alone && h('p.quiet', { key: 'map of it' }, withKeys(MAP, { names: ['F2', '1'] })),
    ...(all.length === 1 ? about(all[0]) : all.slice(0, 4).map((x) => fold({ words: nameOf(x) || 'Trade kiosk', look: 'head', set: 'desks', key: `desk ${nameOf(x)}` }, () => about(x).filter(Boolean)))),
    plan && link({ words: 'See the floor plan', sign: 'map', key: 'plan', go: () => view.call('openLink', plan) }),
  ].filter(Boolean) });
}

/** What one looks up once: fuel prices, who runs it, the goals that lead there, the wiki. */
export const rest = (view, d) => fold({ words: `More about ${d.place.short}`, key: 'more about' }, () => { const { place: p } = d; return [
  fuel(p), p.fuel && h('p.quiet.t14', 'Nobody says how much fuel you get for that price, so use it only to compare stations.'),
  facts([p.faction && { sign: 'people', words: `Run by ${p.faction}` }, !padsOf(p) && { sign: 'pad', words: UNKNOWN.pads }, p.marker && { sign: 'target', words: 'Has a quantum marker' }]),
  p.goals.length > 0 && links(p.goals.map((g) => ({ words: g.title, sign: 'goal', go: ['progress', { tab: 'goal', id: g.id }] }))),
  links([{ words: 'On the map', sign: 'map', go: ['places', { tab: 'map', marks: [p.name], title: p.name, system: p.system }] }, p.wiki && { words: 'Wiki page', out: true, go: p.wiki }].filter(Boolean)),
]; });

// --- The whole list, on the same page ---
const REPORTED = { id: 'age', words: 'Reported', side: 'right', sort: 'down' }; const when = (at) => ({ words: age(at, { how: 'row' }), value: at });
/** The name in a table, with a mark for what the update brought and for what is against the law. */
const named = (r, line) => ({ words: [r.name, r.fresh && [' ', tag('new', { tone: 'good' })], r.illegal && [' ', tag('illegal', { tone: 'care' })]].filter(Boolean), value: r.name, line });
const LISTS = {
  sell: {
    cargo: (d) => ({ heads: [{ id: 'name', words: 'Cargo' }, { id: 'price', words: 'For 1 SCU', side: 'right' }, { id: 'over', words: 'Against usual', side: 'right' }, { id: 'room', words: 'Room', side: 'right', sort: false, not: 'narrow' }, REPORTED], sort: ['over', 'down'],
      rows: d.sell.cargo.map((r) => ({ id: r.id, go: thing(r), here: !!r.own, cells: { name: named(r, r.own ? `your ${num(r.own)} SCU${r.noted ? `, noted in ${r.noted}` : ''}` : null), price: r.price, over: { words: over(r) ?? (r.usual ? 'as usual' : null), value: r.usual ? r.price / r.usual : null, line: r.usual ? num(r.usual) : null, none: 'not known' }, room: r.room, age: when(r.at) } })) }),
    gear: (d) => ({ heads: [{ id: 'name', words: 'Gear' }, { id: 'price', words: 'Price', side: 'right' }, { id: 'else', words: 'Better elsewhere', side: 'right' }, REPORTED], sort: ['price', 'down'],
      rows: d.sell.gear.map((r) => ({ id: r.id, go: thing(r), here: !!r.own, cells: { name: named(r, [r.what, r.shop].filter(Boolean).join(', ')), price: r.price, else: { words: r.else && num(r.else.price), value: r.else?.price ?? null, line: r.else && `${r.else.short}, ${howOld(r.else.at, 'row')}`, none: 'none' }, age: when(r.at) } })) }),
  },
  buy: {
    cargo: (d) => ({ heads: [{ id: 'name', words: 'Cargo' }, { id: 'price', words: 'For 1 SCU', side: 'right' }, { id: 'best', words: 'Sells for', side: 'right' }, { id: 'gain', words: 'Gain', side: 'right' }, REPORTED], sort: ['gain', 'down'],
      rows: d.buy.cargo.map((r) => ({ id: r.id, go: thing(r), cells: { name: named(r, r.stock), price: r.price, best: { words: r.best && num(r.best.price), value: r.best?.price ?? null, line: r.best && where(r.best, { how: 'row' }), none: 'nobody pays more' }, gain: { words: r.gain ? signed(r.gain) : null, value: r.gain ?? null }, age: when(r.best ? oldest([r.at, r.best.at]) : r.at) } })) }),
    things: (d) => ({ heads: [{ id: 'name', words: 'Thing' }, { id: 'what', words: 'Kind', not: 'narrow' }, { id: 'price', words: 'Price', side: 'right' }, REPORTED], sort: ['price', 'up'],
      rows: d.buy.things.map((r) => ({ id: r.id, go: thing(r), cells: { name: named(r), what: r.what, price: r.price, age: when(r.at) } })) }),
  },
};
/** The regions of the page while one of its whole lists is open. */
export function wholeList(view, d) {
  const { place: p, whole, counter } = d; const gear = counter || looked(d, whole) === 'gear'; const shops = whole === 'buy' && gear && !counter; const what = counter ? 'things' : gear ? 'gear' : 'cargo'; const { cargoSell, gearSell, cargoBuy } = d.count; const nobody = `Nobody has reported ${whole === 'sell' ? `that they buy ${what}` : `${what} for sale`} ${d.here ? 'here' : 'there'}`;
  const lacks = gear && !counter && noGear(view); const says = lacks || (!d.count[COUNTS[whole][gear ? 'gear' : 'cargo']] ? nobody : counter ? `${counter} sells ${plural(d.buy.things.length, 'thing')}` : shops ? `${p.short} has ${plural(d.buy.shops.length, 'shop')}` : whole === 'sell' ? (gear ? `${p.short} buys ${plural(gearSell, 'thing')}` : `${p.short} buys ${plural(cargoSell, 'kind')} of cargo`) : `${p.short} sells ${plural(cargoBuy, 'kind')} of cargo`);
  const list = shops ? null : LISTS[whole][what](d);
  return {
    left: [
      () => answer({ at: 'column', words: says, lines: [!gear && d.count.banned > 0 && `${plural(d.count.banned, 'illegal one')} left out, because Legal only is on.`].filter(Boolean) }),
      () => links([counter && d.buy.shops.length > 1 && { words: `All ${plural(d.buy.shops.length, 'shop')}`, sign: 'left', go: () => { look(d, 'buy', 'gear'); view.go(open(view, { all: 'buy' })); } }, { words: `Back to ${p.short}`, sign: 'left', go: open(view, {}) }].filter(Boolean)),
      () => whole === 'buy' && !gear && d.only && onlyHere(view, d.only),
    ],
    cards: [() => card({ size: 'fill', key: 'whole', parts: [turn(view, d, whole),
      !lacks && (shops ? rows({ key: 'shops', first: 10, rows: d.buy.shops.map((s) => shopRow(view, s)) })
        : table({ key: `${whole} ${what} ${counter ?? ''}`, about: says, empty: `${nobody}.`, ...list }))] })],
  };
}

// --- Looking for something: the signs that the map and the list share ---
export const SIGNS = ['refinery', 'trade', 'shops', 'clinic', 'refuel', 'repair', 'habs', 'food', 'freight', 'cargo', 'loading', 'docking'];
/** Each as the one that is looked for, as several of them, and as what a place has. */
const SOUGHT = {
  refinery: ['refinery', 'refineries', 'a refinery'], trade: ['place that trades cargo', 'places that trade cargo', 'cargo trading'], shops: ['place with shops', 'places with shops', 'shops'], clinic: ['clinic', 'clinics', 'a clinic'], refuel: ['place to refuel', 'places to refuel', 'fuel'], repair: ['place to repair', 'places to repair', 'repairs'], habs: ['place with habs', 'places with habs', 'habs'],
  food: ['place with food', 'places with food', 'food'], freight: ['freight elevator', 'freight elevators', 'a freight elevator'], cargo: ['cargo center', 'cargo centers', 'a cargo center'], loading: ['loading dock', 'loading docks', 'a loading dock'], docking: ['docking port', 'docking ports', 'a docking port'], stolen: ['place that buys stolen cargo', 'places that buy stolen cargo', 'a buyer of stolen cargo'],
};
/** The kinds of places one can ask for alone, as one and as several of them. */
export const KINDS = { City: ['city', 'cities'], Station: ['station', 'stations'], Outpost: ['outpost', 'outposts'], 'Point of interest': ['point of interest', 'points of interest'] };
/** "a refinery and a clinic", from four signs on "all four things". */
export const has = (ids) => (ids.length > 3 ? `all ${few(ids.length)} things` : and(ids.map((id) => SOUGHT[id][2])));
/** What none of them has: "a refinery or a clinic". */
export const lacks = (ids) => (ids.length > 3 ? 'at least one of them' : and(ids.map((id) => SOUGHT[id][2]), { word: 'or' }));
const having = (ids) => (ids.length ? `with ${has(ids)}` : 'with a service');
/** "refinery", "place with a refinery and a clinic", and of one kind alone "city with a refinery": a city is no refinery. */
export const one = (ids, kind = null) => (ids.length === 1 && !kind ? SOUGHT[ids[0]][0] : `${kind ? KINDS[kind][0] : 'place'} ${having(ids)}`);
/** "22 refineries", "4 cities with a refinery". */
export const several = (n, ids, kind = null) => (n === 1 ? `1 ${one(ids, kind)}` : `${num(n)} ${ids.length === 1 && !kind ? SOUGHT[ids[0]][1] : `${kind ? KINDS[kind][1] : 'places'} ${having(ids)}`}`);
/** What the numbers of the map count: "refineries", "places with both". */
export const numbered = (ids) => (ids.length === 1 ? SOUGHT[ids[0]][1] : `places with ${ids.length === 2 ? 'both' : `all ${few(ids.length)} things`}`);

let sought = []; // the signs that were chosen last: map and list keep the same ones, whatever address leads there
export function wanted(view) {
  const own = view.params.services; if (own != null) sought = String(own).split(',').filter((id) => SOUGHT[id]);
  return view.settings.legalOnly !== false ? sought.filter((id) => id !== 'stolen') : sought;
}
export const picks = (view, chosen) => services({ look: 'pick', chosen, out: view.settings.legalOnly !== false ? ['stolen'] : [], onpick: (ids) => { sought = ids; view.set({ services: ids.join(','), marks: null, title: null, planet: null, moon: null, without: null, gate: null, show: null }); } });

const offers = (p, chosen) => (chosen.length ? chosen.every((id) => p.services.includes(id)) : p.services.some((id) => id !== 'stolen'));
/** Is this one of the places that a number under the map stands for? The list asks the same, so a press on a number shows as many. moon or planet: where, a moon's places are not those of its planet. without: the ones that lack something of what was chosen. */
export const counted = (p, { planet = null, moon = null, without = false }, chosen) => (moon ? p.moon === moon : p.planet === planet && !p.moon) && offers(p, chosen) === !without;

/** Nobody knows how long the flight takes on the own planet. This says whether it is even the own moon: 'moon', 'planet', or null for elsewhere. got: what nearestWith() answers for every place, the own one first. */
export const sameAs = ({ rows: [own], from }) => { const moon = own?.flight?.here ? own.moon : String(from?.place ?? '').split(', ')[0]; return (r) => (!r?.near ? null : r.moon && r.moon === moon ? 'moon' : 'planet'); };

/** The places that have every chosen sign, or any at all, the nearest first: { rows, best(rows), ask, close, time(id) }. find: only those with that name or around that world, kind: only that kind, bare: the ones nobody has reported a service for, at: the ones a number of the map stands for, see counted().
 * best: of these rows the nearest one that the settings allow and where the ship can land, null when no way is known. A place on the same planet has no time, only `near`. close: no place has that very name, these only look like it. */
export async function seek(view, chosen, { find = null, kind = null, bare = false, at = null } = {}) {
  const [{ rows: found }, all, first] = await Promise.all([view.call('places', { q: find ?? '', kind: kind ?? '', services: at ? [] : chosen, limit: 5000 }), view.call('nearestWith', null, { limit: 5000 }), chosen.length ? view.call('nearestWith', chosen) : null]);
  const by = new Map(all.rows.map((r, i) => [r.id, { ...r, i }])); const allowed = first && new Set(first.rows.map((r) => r.id)); const same = sameAs(all);
  const rows = found.filter((p) => (at ? counted(p, at, chosen) : bare ? !p.services.length : find || kind || chosen.length || offers(p, chosen))).map((p) => { const r = by.get(p.id); const seconds = r?.flight?.seconds ?? null; return { i: r?.i ?? Infinity, id: p.id, name: p.name, short: p.short, kind: p.kind, type: p.type, system: p.system, around: p.around, planet: p.planet, moon: p.moon, services: p.services, times: p.times ?? 1, here: !!r?.flight?.here, near: same(r), tight: !!r?.tight, safe: p.armistice || null, minutes: seconds ? seconds / 60 : null, jumps: r?.flight?.jumps ?? 0 }; });
  rows.sort((a, b) => (a.i === b.i ? SYSTEMS.indexOf(a.system) - SYSTEMS.indexOf(b.system) || a.name.localeCompare(b.name) : a.i - b.i)); for (const r of rows) delete r.i;
  const best = (list) => { const fits = list.filter((r) => !r.here && (r.minutes != null || r.near) && (!allowed || allowed.has(r.id))); return fits.find((r) => !r.tight) ?? fits[0] ?? null; };
  return { rows, best, ask: !!all.ask, close: !!found[0]?.near, time: (id) => { const r = by.get(id); return { minutes: r?.flight?.seconds ? r.flight.seconds / 60 : null, jumps: r?.flight?.jumps ?? 0, near: same(r), here: !!r?.flight?.here }; } };
}
export const SYSTEMS = ['Stanton', 'Pyro', 'Nyx'];
/** "about 1 min away", "about 9 min and one jump away", "on the same moon", "under 1 min away". */
export const away = (r) => { if (r.minutes == null) return r.near ? `on the same ${r.near}` : null; const w = way(r); return /^under/.test(w) ? w : `about ${w}`; };
export const toPlace = (r) => ['way', { place: inFull(r), system: r.system }];
export const pick = (view, kind = main) => kind({ sign: 'pin', words: 'Pick a place', go: (e) => view.ask('place', e?.currentTarget) });

/** The large line over the signs, the line under it and what is pressed next: the nearest place that has them. d: { chosen, kind, best, own, ask, all, here: how many where one looks, system: the star system one looks at or null for all, systems: [{ name, count }] }. */
export function nearest(view, d) {
  const { best, chosen, system, here, kind = null } = d; const spot = system ? ` in ${system}` : ''; const far = best && away(best);
  if (!chosen.length) return { say: { words: 'What do you need?', lines: [view.params.tab === 'map' ? 'Press a sign, and the map shows where it is.' : 'Press a sign, and the nearest place that has it stands on top.'] } };
  if (!d.all) return { say: chosen.length > 1 ? { words: 'No place has all of that', lines: ['Press one of the lit signs again to take it away.'] } : { words: `Nobody has reported ${a(one(chosen))}`, lines: ['Press the lit sign again to take it away.'] } };
  if (!here) { const other = d.systems.filter((s) => s.count).sort((a, b) => b.count - a.count)[0]; return { say: { words: `Nobody has reported ${a(one(chosen, kind))}${spot}`, lines: [`${other.name} has ${num(other.count)}.`] }, press: main({ sign: 'map', words: other.count === 1 ? 'Show it' : 'Show them', go: () => view.set({ system: other.name, planet: null }) }) }; }
  const all = `There ${here === 1 ? 'is' : 'are'} ${several(here, chosen, kind)}${spot}`; const name = kind ? KINDS[kind][0] : null;
  if (d.ask) return { say: { words: all, lines: ['Pick where you are, and the nearest one stands out.'] }, press: pick(view) };
  if (d.own && best) return { say: { words: `${d.own} has ${has(chosen)}`, lines: [`${youThere(view)} The next ${name ?? 'one'} is ${best.short}, ${far}.`] }, press: main({ sign: 'pin', words: wasAt(view) ? 'What you can do there' : 'What you can do here', go: ['places', {}] }), more: link({ sign: 'route', words: `Show the way to ${best.short}`, go: toPlace(best) }) };
  if (!best) return { say: { words: d.own ? `${d.own} has ${has(chosen)}` : all, lines: [!d.own ? noWay(view, 'The way there isn\u2019t known.') : here > 1 ? `${youThere(view)} ${noWay(view, 'The way to the others isn\u2019t known.')}` : `${youThere(view)} No other ${name ?? 'place'}${spot} has it.`] } };
  const more = d.systems.find((s) => s.name === best.system).count - 1; const rest = best.name.startsWith(best.short) ? best.name.slice(best.short.length).trim() : ''; const what = start([rest || kindOf(best), lies(best)].filter(Boolean).join(' '));
  const said = system && view.me.place.system !== system ? spot : ''; return { say: { words: `${said ? best.short.replace(` (${system})`, '') : best.short} is the nearest ${one(chosen, kind)}${said}, ${far}`, lines: [[`${what}.`, best.safe && 'Safe zone.', more > 0 && `${chosen.length === 1 && !kind ? several(more, chosen).replace(/^([\d,]+)/, '$1 more') : `${num(more)} more`} in ${best.system}.`].filter(Boolean).join(' '), wasAt(view) && countedFrom(view.me)] }, press: main({ sign: 'route', words: 'Show the way', go: toPlace(best) }) };
}
/** The left column of the map and the list: what is nearest, and the signs to choose from. */
export const column = (view, d, it) => [() => answer({ at: 'column', ...it.say }), it.press && (() => it.press), it.more && (() => it.more), () => picks(view, d.chosen),
  d.ask && !it.press && (() => note({ sign: 'pin', key: 'where', words: 'Where are you?', line: 'Then the nearest one stands out.', buttons: [{ words: 'Pick a place', go: (e) => view.ask('place', e?.currentTarget) }] }))].filter(Boolean);
