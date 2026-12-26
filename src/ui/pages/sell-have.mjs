// Sell what I have: the place, or the two places, that pay the most for everything the player carries. Cargo and gear stand in one list, because a hold and a backpack are emptied on the same trip.
import { a as a_, age, ages, and, answer, bars, besides, block, button, buttons, card, chooser, empty, facts, gauge, h, howOld, kept, link, links, main, note, num, numberField, place, plural, room, rough, rows, shop, short, start as startOf, table, tabs, tag, thingOf, way, wayTo, UNKNOWN } from '../parts/index.mjs';
import { MOST } from './shared-sell-thing.mjs';
import { driven, far, goods, grounded, guided, joined, last, nobody, nobodyIn, read, stayIn, stays, takes, wayMap, whence, why, written } from './shared-sell-run.mjs';

export const title = 'Where do I sell all of this?';

export async function load(view) {
  const { params, settings } = view; const brought = read(params.have); const held = joined(read(settings.selling), brought);
  if (brought.length) { view.stay({ have: null }); await view.call('setSettings', { selling: written(held) }); } // once: coming back to this page does not add it again
  const late = view.missing('cargo'); if (late) return { late, held: await named(view, held) }; // the list of the player does not go away with the prices
  const { systems } = await view.call('boot'); const mine = view.me.place?.system ?? systems[0]; const only = settings.system || (guided(view) ? mine : null); const ask = (system) => view.call('sellAll', held, { system, limit: 1000 });
  const [own, free, notes, was] = await Promise.all([ask(only), only && !settings.system ? ask(null) : null, view.call('stash'), last(view)]); const all = free?.single && !own.single ? free : own; // Guide me stays at home as long as somebody buys there
  const plan = all.pair ?? (params.two ? all.second : null) ?? (all.single && { ...all.single, stops: [all.single] });
  const picked = params.stop ? all.rows.find((r) => r.placeId === params.stop) ?? null : null; const first = picked ?? plan?.stops[0];
  // What was written down as lying somewhere and is not on the list yet, once for each thing.
  const lying = [...Map.groupBy(notes.filter((s) => s.entryId), (s) => s.entryId)].map(([id, at]) => ({ id, name: at[0].what, kind: at[0].kind, amount: at.reduce((n, s) => n + s.amount, 0), at })); const extra = lying.filter((x) => (held.find((y) => y.id === x.id)?.scu ?? 0) < x.amount);
  const fetches = (stops) => (stops && lying.some((x) => held.some((y) => y.id === x.id)) ? view.call('way', { stops: toWay(stops)[1].stops }).then(fetching) : null);
  const [fetch, onWay, map, worth, what] = await Promise.all([fetches(plan?.stops), picked && fetches([picked]), first ? view.call('starMap', first.system) : null, extra.length ? view.call('worthOf', extra.map(({ id, amount }) => ({ id, amount }))) : [], extra.length ? view.call('sellAll', extra.map(({ id, amount }) => ({ id, scu: amount })), { limit: 1 }) : null]);
  // A hold too small for the load: the ship that takes all of it at once, the cheapest to rent, else the smallest there is. Only those made for cargo: a small tractor has the room, but no drive to get there.
  const scu = held.filter((x) => x.id.startsWith('commodity|')).reduce((n, x) => n + x.scu, 0); const fit = view.me.ship?.scu > 0 && scu > view.me.ship.scu ? (await view.call('ships')).rows.filter((s) => s.flying && !s.edition && s.roles.includes('cargo') && s.cargo >= scu) : []; const rent = (s) => s.rentPick?.price ?? Infinity;
  const [larger = null] = fit.sort((x, y) => (rent(x) === rent(y) ? 0 : rent(x) - rent(y)) || x.cargo - y.cargo);
  return { held, was, larger: larger && { id: larger.id, name: larger.name }, all, plan, picked, fetch, onWay, lying, more: extra.flatMap((x) => { const w = worth.find((y) => y.id === x.id); return w?.sum ? [{ ...what.things.find((t) => t.id === x.id), ...x, sum: w.sum, updatedAt: w.updatedAt }] : []; }), changed: !!free && JSON.stringify([free.pair?.pay, free.single?.placeId]) !== JSON.stringify([all.pair?.pay, all.single?.placeId]), systems, mine, map };
}

const toWay = (list) => ['way', { stops: list.map((s) => ({ place: s.place, system: s.system, sell: s.sold.map((x) => ({ id: x.id, count: x.amount })) })) }];
/** What the way fetches before it sells: where that is, the sentences for it, and the minutes to the first shop with the detour. */
function fetching({ steps, stops }) {
  const loads = steps.filter((s) => s.stop === 0 && s.kind === 'load' && s.lines.length); if (!loads.length || stops.length < 2) return null; const flights = [stops[0], stops[1]].map((s) => s.flight);
  return { at: { ...stops[0], here: !!stops[0].flight?.here, fetches: and(loads.flatMap((s) => s.lines.map((l) => l.name))) }, says: loads.map((s) => s.title.replace(/^Fetch (it|them)/, `Fetch the ${and(s.lines.map((l) => l.name))}`)), way: flights.some((f) => f?.seconds == null) ? null : { minutes: flights.reduce((n, f) => n + f.seconds, 0) / 60, jumps: flights.reduce((n, f) => n + f.jumps, 0), here: false } };
}
/** The names of the load while its prices are missing: from the lists that are there, from the notes, and a cargo has its name in its id. */
async function named(view, held) {
  const notes = held.length ? await view.call('stash') : [];
  return Promise.all(held.map(async (x) => ({ ...x, name: (await view.call('worth', x.id))?.name ?? notes.find((s) => s.entryId === x.id)?.what ?? (x.id.startsWith('commodity|') ? x.id.slice(10).replace(/\b[a-z]/g, (c) => c.toUpperCase()) : null) })));
}

/** The search at the top looks through all places for this load and through the load itself. */
export function find(text, view, { all }) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean); const has = (name) => words.every((w) => name.toLowerCase().includes(w)); if (!words.length || !all) return null;
  return [...all.rows.filter((r) => has(`${r.place} ${r.system}`)).map((r) => ({ name: short(r), sign: 'pin', line: `${num(r.pay)} aUEC, ${takes(r)}`, address: ['sell', { tab: 'have', stop: r.placeId }] })), ...all.things.filter((t) => has(t.name)).map((t) => ({ name: t.name, sign: 'tag', line: 'On your list', address: ['sell', { tab: 'worth', id: t.id }] }))];
}

const cargo = (t) => t.kind === 'commodity';
/** One place for each sum: the best single one, the dearest of all, then what the own star system pays, and always the place where the player is, in a tall window in a row more. */
function few(all, plan, mine, most, extra) {
  const own = all.rows.filter((r) => r.system === mine); const here = all.rows.find((r) => r.here); const seen = new Set(); const out = [];
  const answer = plan?.stops.length === 1 ? all.single.placeId : null; if (answer) seen.add(all.single.pay); // the answer itself is no other place
  for (const r of [all.single, all.rows[0], ...own]) if (r && !seen.has(r.pay) && out.length < most) { seen.add(r.pay); out.push(r); }
  if (here && !seen.has(here.pay)) out.splice(extra ? most : most - 1, 1, here);
  return out.map((r) => (r.pay === here?.pay && here.placeId !== answer ? here : r));
}

export function draw(shownTo, d) {
  const view = grounded(shownTo, d.was); if (d.late) return waiting(view, d);
  const { all, plan, held } = d; const adding = kept('adding', false); const typed = kept('the keyboard goes to', null); const only = kept('star system of the list', '');
  const save = async (list) => { await view.call('setSettings', { selling: written(list) }); view.again(); };
  const add = async (r) => { typed.value = r.id; adding.value = true; await save(joined(held, [{ id: r.id, scu: 1 }])); };
  const search = async (text) => [{ name: null, rows: text ? (await view.call('search', text, { limit: 8, sell: true })).map((r) => ({ id: r.id, name: r.name, sign: cargo(r) ? 'crate' : null, line: r.sell ? `${r.what}, best price ${num(r.sell.price)}, ${howOld(r.sell.updatedAt)}` : UNKNOWN.sell })) : [] }];
  /** The keyboard goes on where the next thing is typed: from the new thing into its amount, from there back to the field. After the key that led there, and after the frame has put the focus where it was. */
  const goesTo = (el, key) => { if (typed.value === key) { typed.value = null; setTimeout(() => (el.matches('button') ? el : el.querySelector('input'))?.focus()); } return el; };
  const shut = () => { adding.value = false; typed.value = 'add something'; view.redraw(); };
  const field = () => { const el = goesTo(chooser({ key: 'add', hint: 'Type a name', find: search, onpick: add, empty: 'Nothing is called so. Try one word of its name.' }), 'add'); el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && adding.value) { e.preventDefault(); e.stopPropagation(); shut(); } }); return el; };
  const all_ = async () => { await save(joined(held, d.lying.filter((x) => d.more.some((m) => m.id === x.id) || held.some((y) => y.id === x.id)).map((x) => ({ id: x.id, scu: x.amount })))); view.toast('What you wrote down is on your list.', { undo: () => save(held) }); };

  const gone = held.filter((x) => !all.things.some((t) => t.id === x.id)); const lost = () => gone.length > 0 && note({ sign: 'question', key: 'gone', words: `${plural(gone.length, 'thing')} on your list ${gone.length > 1 ? 'are' : 'is'} no longer in the game.`, buttons: [{ words: gone.length > 1 ? 'Take them off' : 'Take it off', go: () => save(held.filter((x) => !gone.includes(x))) }] });

  if (gone.length === held.length) return start(view, d, { field, add, search, lost, take: all_ });
  const stops = plan?.stops ?? []; const [a, b] = stops; const two = !!b; const open = d.picked ? 'one' : view.params.part && stops[view.params.part - 1] ? 'part' : view.params.all ? 'all' : null; const narrow = view.form === 'narrow'; const wide = view.form === 'wide'; const unsold = held.some((x) => x.scu);
  const shown = d.picked ?? (open === 'part' ? stops[view.params.part - 1] : null);
  const at_ = (o) => (o.here && view.me.live ? `here in ${short(o)}` : [`at ${short(o)}`, !o.here && way(o)].filter(Boolean).join(', '));
  const last = two && `then ${short(b)}${b.system !== a.system ? ` in ${b.system}` : ''}`; const says = d.fetch?.says ?? []; const order = two ? (says.length ? [`${says.join(', ')},`, `then ${short(a)}, ${last}`] : [`${short(a)} first,`, last]) : says.map((x) => `${x} first`);
  const hold = view.me.ship?.scu ?? null; const scu = all.things.filter(cargo).reduce((n, t) => n + held.find((x) => x.id === t.id).scu, 0);
  const system = view.settings.system || d.mine; const beyond = all.nowhere.filter((x) => x.elsewhere); const each = (x, n) => (cargo(x) ? ' for 1 SCU' : n > 1 ? ' each' : '');
  const at = Map.groupBy(stops.flatMap((s) => s.sold.map((x) => ({ ...x, stop: s }))), (x) => x.id); const nowhere = new Map(all.nowhere.map((x) => [x.id, x]));

  const picture = () => wayMap(d.map, { live: view.me.live, from: all.from, via: (d.picked ? d.onWay : d.fetch)?.at, to: d.picked ? { ...d.picked, ...d.onWay?.way } : { ...a, ...d.fetch?.way }, then: d.picked ? null : b, about: d.picked ? `The way to ${short(d.picked)}` : `The way with ${two ? 'two stops' : 'one stop'}`, go: (n) => (d.picked ? null : view.set({ part: n, all: null })) });
  // Gear is counted in things: nobody knows how much room it takes.
  const load_ = stops.flatMap((s) => s.sold).filter(cargo).reduce((m, x) => m + x.amount, 0) || scu; const trips = hold > 0 ? Math.ceil(load_ / hold) : 1; const [size, full] = !scu ? [num(held.length), held.length === 1 ? 'thing' : 'things'] : [num(scu), hold ? `of ${num(hold)} SCU${trips > 1 ? `, ${num(trips)} trips` : ''}` : 'SCU']; const bar = () => hold > 0 && scu > 0 && gauge({ have: scu, of: hold, words: null }); const things = () => { const box = rows({ look: 'tall', about: 'My load', key: 'load', rows: all.things.map((t) => line(t)) }); box.addEventListener('keydown', (e) => { if (e.key === 'Delete' && !e.target.matches('input')) e.target.closest('li')?.querySelector('[data-key^="off "]').click(); }); return box; };
  const change = () => [!adding.value && goesTo(link({ sign: 'plus', words: 'Add something', key: 'add something', go: () => { adding.value = true; typed.value = 'add'; view.redraw(); } }), 'add something'), held.length > 1 && { sign: 'bin', words: 'Empty the list', go: async () => { await save([]); view.toast('The list is empty.', { undo: () => save(held) }); } }];
  const load = () => (view.form === 'wide' ? block({ title: 'My load', end: h('span.quiet', `${size} ${full}`), parts: [bar(), things(), adding.value && field(), links(change())] }) : card({ title: 'My load', size: 'm', number: size, unit: full, parts: [bar(), adding.value && field()], link: change(), side: things() }));
  /** What no stop of the answer buys: where it goes instead, and how old that is. */
  const instead = (t, n) => {
    const none = nowhere.get(t.id); const [b] = none ? [] : all.rows.flatMap((r) => r.sold.filter((x) => x.id === t.id).map((x) => ({ ...x, stop: r }))).sort((x, y) => y.pay - x.pay); const o = none?.elsewhere;
    if (b) return [['stays with you', `${num(b.pay)} at ${short(b.stop)}`], Math.min(...b.at.map((z) => z.offer.updatedAt))];
    if (o) return [[nobodyIn(none, system), `${short(o)} in ${o.system} pays ${num(o.price)}${each(t, n)}`], o.updatedAt];
    return [[nobodyIn(none)], null];
  };
  const line = (t) => {
    const { scu: n } = held.find((x) => x.id === t.id); const x = at.get(t.id) ?? []; const sold = x.reduce((m, y) => m + y.amount, 0); const [other, seen] = n && !sold ? instead(t, n) : [[], null]; const lies = d.lying.find((y) => y.id === t.id)?.at.find((s) => s.placeId && s.placeId !== all.from?.placeId);
    const whole = (m) => (cargo(t) ? m : Math.round(m)); const put = (m) => save(held.map((y) => (y.id === t.id ? { ...y, scu: whole(m ?? 0) } : y))); const out = async () => { await save(held.filter((y) => y.id !== t.id)); view.toast(`${t.name} is off the list.`, { undo: () => save(held) }); };
    const amount = numberField({ look: 'inline', key: `have ${t.id}`, ear: `How much ${t.name}${wide && cargo(t) ? ' in SCU' : ''}`, value: n || null, hint: '0', max: MOST, unit: cargo(t) && !wide ? 'SCU' : null, whole: !cargo(t), onvalue: put }); // nobody has half a rifle
    amount.addEventListener('keydown', (e) => { if (e.key === 'Enter' && adding.value) { typed.value = 'add'; view.redraw(); } });
    return { id: t.id, picture: !wide && thingOf(t), name: link({ words: t.name, sign: null, key: `open ${t.id}`, go: ['sell', { tab: 'worth', id: t.id }] }), marks: t.illegal && tag('illegal', { sign: 'forbidden', tone: 'care' }), number: !n ? 'How many?' : sold ? num(x.reduce((m, y) => m + y.pay, 0)) : null,
      line: [wide && cargo(t) && 'in SCU', /* beside the field the unit would reach under the number in this column */ x.length > 1 ? x.map((y) => `${num(y.amount)} at ${short(y.stop)}`).join(', ') : sold > 0 && `at ${short(x[0].stop)}`, sold > 0 && sold < n && `room for ${num(sold)} of ${num(n)}`, ...other, lies && !says.some((w) => w.includes(t.name)) && `lies in ${short(lies)}`], age: sold > 0 ? age(Math.min(...x.flatMap((y) => y.at.map((z) => z.offer.updatedAt))), { look: 'dot' }) : seen, drawn: goesTo(amount, t.id), button: button({ kind: 'sign', sign: 'close', ear: `Take ${t.name} off the list`, key: `off ${t.id}`, go: out }) };
  };
  const turn = () => (view.settings.system || !guided(view)) && stayIn(view, d); // while Guide me holds the page in the own star system, the note under the button says so
  const receipt = (r) => {
    const took = (l) => r.sold.find((s) => s.id === l.id)?.amount ?? 0;
    return card({ title: `Sell at ${short(r)}`, size: 'm', number: num(r.pay), unit: 'aUEC', line: [far(view, r) || UNKNOWN.way, r.tight && `The pads there are reported too small for your ${view.me.ship?.name ?? 'ship'}`, r.boxes && `Takes boxes up to ${num(r.boxes)} SCU only`],
      parts: open === 'one' && buttons([{ sign: 'route', words: 'Show the way', go: toWay([r]) }]), link: [{ words: 'Open the place', go: ['places', { tab: 'place', id: r.placeId }] }, { sign: 'close', words: 'Close', not: 'narrow', go: () => view.set({ stop: null, part: null }) }],
      side: [rows({ about: `What ${short(r)} takes`, key: 'receipt', rows: r.sold.flatMap((x) => x.at.map(({ amount, offer }) => ({ id: `${x.id} ${offer.terminalId}`, name: goods({ ...x, amount }), line: [`${shop(offer)}, ${num(offer.price)} ${cargo(x) ? 'for 1 SCU' : 'each'}`, cargo(x) && room(offer, amount)], number: num(Math.round(amount * offer.price)), age: offer.updatedAt }))) }),
        open === 'one' && r.left.length > 0 && block({ title: 'Stays with you', level: 3, parts: rows({ about: 'Stays with you', key: 'stays', rows: r.left.map((l) => ({ id: l.id, name: goods(l), line: stays(l, { took: took(l) }) })) }) })] });
  };
  const list = () => {
    const by = [...Map.groupBy(all.rows, (r) => r.system)]; const mine = all.rows.filter((r) => !only.value || r.system === only.value); const top = Math.max(...all.rows.map((r) => r.pay));
    return block({ title: `${plural(all.total, 'place')} for your load`, end: turn(), parts: [links([{ sign: 'left', words: 'Back to my load', key: 'back to my load', not: 'narrow', go: () => view.set({ all: null, stop: null, part: null }) }]), by.length > 1 && tabs({ about: 'Star systems', open: only.value, rows: [{ id: '', words: 'All', count: all.total }, ...by.sort(([x, m], [y, n]) => (y === d.mine) - (x === d.mine) || n.length - m.length).map(([s, x]) => ({ id: s, words: s, count: x.length }))], onpick: (s) => { only.value = s; view.redraw(); } }), straight(),
      table({ about: 'Places for your load', key: 'all places', sort: 'pay', heads: [{ id: 'place', words: 'Place' }, { id: 'pay', words: 'You get', side: 'right', sort: 'down' }, { id: 'way', words: 'Way', sort: 'up' }, { id: 'takes', words: 'What it takes', sort: 'up', not: 'narrow' }, { id: 'age', words: 'Reported', side: 'right', sort: 'down' }],
        rows: mine.map((r) => ({ id: r.placeId, here: r.here, go: () => view.set({ stop: r.placeId }), cells: { place: { words: place(r, { home: d.mine }), value: short(r) }, pay: { words: num(r.pay), value: r.pay, bar: r.pay / top }, way: { words: far(view, r, 'row') || UNKNOWN.way, value: r.minutes == null ? null : r.minutes + r.jumps * 1000, line: r.tight && tag('pads too small', { sign: 'pad', tone: 'care' }) }, takes: { words: takes(r, true), value: r.left.length }, age: { words: howOld(r.oldest, 'row'), value: r.oldest } } })) })] });
  };
  /** The answer counts the detour to what lies elsewhere, the rows do not. */
  const straight = () => all.from && d.fetch && !d.fetch.at.here && h('p.quiet', { key: 'straight' }, `Minutes straight there, without ${short(d.fetch.at)}`);
  const others = () => { const some = few(all, plan, d.mine, view.form === 'tall' ? (view.me.live ? 5 : 3) : view.me.live ? 3 : 2, view.form === 'tall'); const made = { title: two ? 'Or one stop only' : 'Other places', link: all.total > some.length && { words: `All ${plural(all.total, 'place')}`, go: () => view.set({ all: true, stop: null, part: null }) } }; const lines = () => bars({ look: 'rows', key: 'places', about: 'What one stop brings', max: Math.max(plan && !two ? plan.pay : 0, ...some.map((r) => r.pay)), rows: some.map((r) => ({ id: r.placeId, name: short(r), number: num(r.pay), value: r.pay, words: [`${far(view, r, 'row') || r.system}, ${takes(r)}`, r.tight && ', pads too small'], age: r.oldest, tone: r.placeId === all.single?.placeId ? 'best' : 'plain', here: r.placeId === d.picked?.placeId, go: () => view.set({ stop: r.placeId, part: null, all: null }) })) }); return block({ ...made, parts: [turn(), lines(), straight()] }); };
  const places = () => all.rows.length > (two || !plan ? 0 : 1) && others();
  // From three things on, here or lying somewhere, a card would push the page out of the tall window: there one line says it.
  const left = () => (view.form === 'tall' && (held.length > 2 || d.more.length > 2) ? note({ sign: 'pin', key: 'left things', words: `You left ${and(d.more.map((x) => goods(x)), { most: 2 })} somewhere: ${num(d.more.reduce((n, x) => n + x.sum, 0))} aUEC more.`, line: `Not on your list yet, ${ages(d.more).replace(', old', ' old')}`, buttons: [{ words: 'Take them all', sign: 'plus', key: 'take', go: all_ }] }) : card({ title: 'Where I left things', number: num(d.more.reduce((n, x) => n + x.sum, 0)), unit: 'aUEC', line: 'Not on your list yet', link: { sign: 'plus', words: 'Take them all', key: 'take', go: all_ },
    side: rows({ about: 'What you wrote down', key: 'lying', rows: d.more.map((x) => ({ id: x.id, picture: thingOf(x), name: goods(x), line: `in ${and(x.at.map((s) => short(s)))}`, number: num(x.sum), age: x.updatedAt })) }) }));

  return {
    scene: 'space', about: about(all),
    left: [
      () => (plan ? answer({ at: 'column', number: num(plan.pay), unit: 'aUEC', rest: trips > 1 ? `in ${num(trips)} trips${two ? '' : `, ${at_({ ...a, ...d.fetch?.way })}`}` : two ? `in ${plan.stops.length === 3 ? 'three' : 'two'} stops` : at_({ ...a, ...d.fetch?.way }), lines: [!two && startOf(takes(a)), ...(narrow && two ? [order.join(' ')] : order), age(plan.oldest, { look: 'full' })].filter(Boolean) }) : !unsold ? answer({ at: 'column', words: 'How much do you have?', lines: ['Type the amounts, then the place stands here.'] }) : beyond.length ? answer({ at: 'column', words: `Nobody in ${system} buys this${beyond.every((x) => x.why === 'full') ? ' now' : ''}`, lines: beyond.length > 1 ? ['Shops in other star systems do.'] : [`${short(beyond[0].elsewhere)} in ${beyond[0].elsewhere.system} pays ${num(beyond[0].elsewhere.price)}${each(beyond[0], beyond[0].amount)}`, age(beyond[0].elsewhere.updatedAt, { look: 'full' })] })
        : all.nowhere.some((x) => x.why !== 'no') ? answer({ at: 'column', words: 'No shop takes this now' }) : answer({ at: 'column', words: 'No shop is known to buy this', lines: ['A shop may still take it: try the counter that sells it.'] })),
      () => two && besides({ number: num(plan.extra), words: 'more than one stop' }),
      () => (plan ? main({ sign: 'route', words: wayTo(d.fetch && !d.fetch.at.here ? d.fetch.at : a, 'Show the shop'), go: toWay(stops) }) : unsold && (beyond.length ? main({ sign: 'swap', words: 'Look everywhere', go: async () => { await view.call('setSettings', { system: '' }); view.again(); } }) : main({ sign: 'question', words: 'What else is it good for?', go: ['sell', { tab: 'worth', id: held[0].id }] }))),
      () => narrow && scu > 0 && facts([{ sign: 'crate', words: `Your load: ${size} ${full}` }]),
      () => hold === 0 && scu > 0 && note({ sign: 'crate', tone: 'care', key: 'no hold', words: `Your ${view.me.ship.name} has no room for cargo.` }),
      () => trips > 1 && d.larger && note({ sign: 'ship', key: 'larger', words: `${startOf(a_(d.larger.name))} has room for all ${num(load_)} SCU at once.`, buttons: [{ words: 'Show it', key: 'larger ship', go: ['ships', { id: d.larger.id }] }] }),
      () => d.changed && why(view, d.mine),
      ...all.watched.map((w) => () => note({ sign: 'eye', tone: 'care', key: `watched ${w.id}`, words: `Security reported at ${w.short}: ${w.name} can cost ${rough(w.fine)} aUEC` })),
      () => all.safer && note({ sign: 'check', words: `Safer: sell the ${all.watched[0].name} first, ${num(all.safer.stops[0].pay)} ${at_(all.safer.stops[0])}.`, buttons: [{ words: 'Do it that way', go: toWay(all.safer.stops) }] }),
      () => all.watched.length > 0 && !all.safer && note({ sign: 'info', words: 'Every place nearby that buys it has security reported.' }),
      () => !two && all.second && note({ sign: 'plus', words: `A second stop would bring ${num(all.second.extra)} more.`, buttons: [{ words: 'Show it', go: () => view.set({ two: true }) }] }),
      ...all.nowhere.filter((x) => !x.elsewhere).map((x) => () => note({ sign: 'question', key: `nowhere ${x.id}`, words: nobody(x), buttons: [(plan || held.length > 1) && { words: 'What else is it good for?', go: ['sell', { tab: 'worth', id: x.id }] }].filter(Boolean) })),
      lost, () => view.missing('gear') === 'coming' && note({ sign: 'clock', words: 'Gear prices are still on their way, so a better place may turn up in a moment.' }),
      () => whence(view, { ship: 'to know which pads and boxes fit', place: 'then you see how far each place is' }),
      () => wide && open !== 'all' && places(),
    ],
    // The load stands beside the map where there is room for three columns, else in the first card below it. In one column it comes right after the answer.
    third: open === 'all' ? null : [wide ? load : places],
    right: open === 'all' ? [list] : narrow ? [shown ? () => receipt(shown) : load] : [() => plan && picture()],
    cards: open === 'all' ? null : [() => !narrow && shown && receipt(shown), () => !wide && !narrow && load(), () => !shown && d.more.length > 0 && left()],
    lists: open ? { open: view.params.stop ?? open, back: { words: view.params.all && open === 'one' ? `All ${plural(all.total, 'place')}` : 'Sell what I have', go: () => view.set(view.params.all && open === 'one' ? { stop: null } : { stop: null, part: null, all: null }) } } : null,
  };
}
const about = (all) => ({ about: 'how this is worked out', title: 'How this is worked out', lines: ['Two stops are only named when they bring at least a tenth more than one, and a tenth more again when a jump lies between them.', "The helper doesn't know your boxes. At a counter you sell whole boxes only.", 'Where nobody has reported how much room there is, the whole amount counts as sold.', all.pace && `Flights are quantum travel ${driven(all.pace)}. Take-off, landing and jumps come on top.`] });

/** The prices are not there yet, or never came: the list stays in sight, only its sums are missing. */
function waiting(view, { late, held }) {
  const coming = late === 'coming';
  return { scene: 'space', left: [() => empty({ at: 'column', words: coming ? 'The cargo prices are on their way' : 'The cargo prices could not be loaded', line: coming ? 'They come in by themselves, then the best place for your load stands here.' : 'Check that this PC is online, then try again. Your list stays as it is.', more: [] }), () => !coming && main({ words: 'Try again', sign: 'undo', go: () => view.call('refresh') })],
    right: held.length ? [() => card({ title: 'My load', size: 'm', number: num(held.length), unit: held.length === 1 ? 'thing' : 'things', side: rows({ about: 'My load', key: 'load', rows: held.map((x) => ({ id: x.id, name: x.name ?? 'Name not loaded yet', number: x.scu ? `${num(x.scu)}${x.id.startsWith('commodity|') ? ' SCU' : ''}` : 'How many?' })) }) })] : null };
}

/** Nothing on the list yet. */
function start(view, d, { field, search, add, take, lost }) {
  const things = d.more.map((x) => goods(x)); const { me } = view; const looked = (view.lately?.() ?? []).filter((x) => ['commodity', 'item'].includes(x.kind)).slice(0, 5);
  return { scene: 'freight', left: [
    () => empty({ at: 'column', words: 'What do you want to sell?', line: 'Cargo and gear together. The helper finds the place that pays most for all of it.', more: [] }),
    field, () => main({ sign: 'plus', words: 'Add it', go: async () => { const box = document.querySelector('[data-key="add"]'); const [group] = await search(box.value.trim()); if (group.rows.length) await add(group.rows[0]); else box.focus(); } }),
    lost, () => things.length > 0 && note({ sign: 'pin', words: `Things you wrote down: ${and(things, { most: 2 })}.`, buttons: [{ words: 'Take them all', go: take }] }),
    () => looked.length > 0 && block({ title: 'You looked at lately', level: 3, parts: buttons(looked.map((x) => ({ kind: 'small', sign: 'plus', words: x.name, ear: `Add ${x.name}`, go: () => add(x) }))) }),
    () => !me.ship && me.money == null && note({ sign: 'info', words: 'Cargo is counted in SCU, the size of a box, gear in pieces.' }),
  ] };
}
