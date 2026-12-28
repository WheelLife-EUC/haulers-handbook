// Which ship should I get next? One ship for each kind of work, and with `list` in the address the list of them all.
import { a, age, and, answer, besides, block, button, buttons, buyAt, card, empty, h, kept, late, links, main, more, num, numberField, outlines, pick, place, plural, rows, sceneFor, short, small, steps, table, tag, texts, tiles, toggle, tray, who } from '../parts/index.mjs';
import { patchName } from './shared-home.mjs';
import { carries, clause, counted, counter, crew, earn, getting, guideOf, hold, makeMine, onlyHere, PADS, reach, reasoned, saving, seen, shipOf, STARTERS, toShop, traded, unfolded, without } from './shared-ships.mjs';

/** The kinds of work as the service calls them: the word, its drawing, what the own ship does, and the role that the list of all ships has for it. The same words in the same order on all pages. */
const WORK = {
  mining: ['Mining', 'rock', 'mines', 'mining'], salvage: ['Salvage', 'wreck', 'salvages', 'salvage'], rescue: ['Rescue', 'pen', 'rescues', 'medical'], hauling: ['Hauling', 'crate', 'hauls', 'cargo'], 'ship combat': ['Fighting', 'gun', 'fights', 'military'], racing: ['Racing', 'ship', 'races', 'racing'],
  refuel: ['Refueling', 'fuel', 'refuels', 'refuel'], 'on foot': ['On foot', 'helmet', 'drives', 'ground'],
};
/** What stands behind the page for each of them, as sceneFor() calls it. */
const SHOWN = { mining: 'mining', salvage: 'salvage', rescue: 'rescue', hauling: 'hauling', 'ship combat': 'ship combat', racing: 'racing', refuel: 'refueling', 'on foot': 'on foot' };
/** Is the price one for a day? What one saves up for can be a rental, too. */
const daily = ({ kind, offer: o, ship }) => kind === 'rent' || (kind === 'save' && !!o && ship.rentPick?.price === o.price && ship.rentPick.terminalId === o.terminalId);

export const lists = ['ships'];
export const title = (data, view) => (view.params.list ? `${data.head}` : 'Which ship should I get next?');
export const load = (view) => (view.params.list ? loadList(view) : loadWork(view));
export const draw = (view, data) => (view.params.list ? drawList(view, data) : drawWork(view, data));

// --- One ship for each kind of work ---
async function loadWork(view) {
  const { work } = view.params; const own = shipOf(view); const o = reach(view);
  const [best, one, coach, { counts, rows: lent }, ship, { timerDays }] = await Promise.all([view.call('shipFor', o), WORK[work] ? view.call('shipFor', { work, ...o }) : null, view.call('coachShips'), view.call('ships', { pay: 'rent', ...o }), own ? view.call('ship', own) : null, view.call('boot')]);
  const starters = ship || !coach.beginner ? [] : (await view.call('ships', {})).rows; return { best, one, coach, counts, lent, ship, timerDays, starters: STARTERS.map((n) => starters.find((s) => s.name === n)).filter(Boolean) };
}
function drawWork(view, data) {
  const { best, one, coach, counts, ship } = data; const at = one ?? best; const chosen = [at, ...at.other].find((x) => x.offer && x.ship.id === view.params.pick) ?? at; const asked = !!one || chosen !== at;
  const say = !asked && coach.beginner ? (ship ? learn : begin) : !asked && best.kind === 'save' && best.first ? firstRental : chosen.offer ? take : chosen.ship ? keep : none;
  const open = kept('steps', view.guided); const showing = open.value && say === take && chosen.kind !== 'save';
  const named = say === take ? { mark: chosen.ship.id } : {}; /* its answer stays the marked one in the lists */ const has = (n, words, list) => n > 0 && { words: `${num(n)} ${words}`, sign: 'list', go: ['ships', { list, ...named }] }; const every = { words: `All ${num(counts.all)} ships`, sign: 'list', go: ['ships', { list: 'all', ...named }] }; const paid = view.me.money != null;
  return {
    scene: sceneFor({ page: 'ships', kind: [take, keep].includes(say) && SHOWN[at.work] }), low: view.form !== 'wide', // a wide window is low: there everything one can choose from has to be in sight
    left: [...say(view, data, { at, chosen, open, showing }), () => onlyHere(view, at.guided),
      () => (showing ? links([every], { at: 'foot' }) : block({ title: paid && counts.rent.within + counts.buy.within > 0 ? 'With your money' : 'Look through them all', at: 'foot', parts: [links([has(paid ? counts.rent.within : counts.rent.all, 'ships to rent', 'rent'), has(paid ? counts.buy.within : counts.buy.all, 'ships to buy', 'buy'), every, { words: 'Compare ships', sign: 'table', go: ['ships', { list: 'all', ticks: ticked }] }].filter(Boolean))] }))],
    right: [
      () => say !== none && (showing ? howTo(view, chosen, data.timerDays) : say === learn || say === firstRental ? block({ title: say === learn ? `Your ${ship.name}` : `The ${best.first.ship.name}`, parts: [outlines({ ships: [say === learn ? ship : best.first.ship], size: 'head', high: 240, note: null })] }) : say === begin ? data.starters.length > 0 && block({ title: 'Ships many players start with', parts: [outlines({ ships: data.starters, about: 'Ships many players start with', onpick: (id) => makeMine(view, data.starters.find((s) => s.id === id)) })] })
        : block({ title: `Ships for ${forIt(at.work)}, to scale`, parts: [strip(view, at, chosen)] })),
      () => best.tiles.length > 0 && block({ title: 'What do you want to do?', parts: [works(view, best, asked || say === take ? at : null)] }),
      () => view.need({ money: 'to know what you can pay', place: 'to see how far the shop is' }) ?? counted(view),
    ],
  };
}
/** The ship for this work: how to get it, what it costs and where. */
function take(view, { ship: own, best, lent }, { at, chosen, open, showing }) {
  const { kind, offer: o, ship, short: missing, opens, why, rides } = chosen; const [word, drawing, does] = WORK[at.work] ?? [at.work, 'ship']; const rent = daily(chosen);
  const roles = view.params.work ? [WORK[at.work]?.[3]] : best.tiles.filter((t) => !t.does).map((t) => WORK[t.work]?.[3]); const cheapest = rent && !lent.some((s) => s.rentPick.price < o.price && s.roles.some((r) => roles.includes(r)));
  const sub = at.does && own ? `Your ${own.name} ${does} already${at.work === 'hauling' && own.cargo ? `, ${num(own.cargo)} SCU` : ''}` : chosen !== at ? 'Another ship for it' : `${cheapest ? 'Cheapest' : 'A good'} way into ${view.params.work ? 'it' : 'new work'}`;
  const reason = () => besides({ words: clause(opens), line: rides ? carries(rides, own?.name, ship.name) : at.does ? null : why });
  return [
    () => answer({ at: 'column', over: who({ picture: drawing, name: word, sub }), words: kind === 'save' ? `Save up for ${a(ship.name)}` : `${rent ? 'Rent' : 'Buy'} ${a(ship.name)} for`, number: num(o.price), unit: rent ? 'aUEC a day' : 'aUEC', rest: counter(o, view), lines: [age(o, { look: 'full' })] }),
    ...reasoned(view, () => main(kind === 'save' ? earn(missing) : toShop(o, ship.id, { rent })), () => kind === 'save' && saving(view, o.cost, missing), reason),
    () => links([{ words: `Open the ${ship.name}`, sign: 'ship', key: 'open', go: ['ships', { id: ship.id, how: rent ? 'rent' : 'buy' }] }, kind !== 'save' && { words: showing ? 'Close the steps' : rent ? 'How renting works' : 'How buying works', sign: showing ? 'up' : 'list', key: 'steps', go: () => { open.value = !open.value; view.redraw(); if (open.value) unfolded('how to'); } }, !showing && allFor(at.work, ship.id)].filter(Boolean)),
  ];
}
const forIt = (work) => (work === 'on foot' ? 'work on foot' : (WORK[work]?.[0] ?? work).toLowerCase());
const allFor = (work, mark) => ({ words: `All ships for ${forIt(work)}`, sign: 'list', key: 'all of it', go: ['ships', { list: 'all', work, ...(mark && { mark }) }] });
/** The own ship does it, and nothing the guides name does it better. */
const keep = (view, { ship: own }, { at }) => { const [word, drawing] = WORK[at.work] ?? [at.work, 'ship']; return [
  () => answer({ at: 'column', over: who({ picture: drawing, name: word, sub: at.opens && clause(at.opens) }), words: `Keep your ${own?.name ?? at.ship.name}`, lines: ['It does this work, and no ship the guides name does it better.'] }),
  () => main({ words: 'What to change on it', sign: 'gear', go: ['myship', {}] }), () => links([allFor(at.work)]),
]; };
/** No shop in the lists has a ship for it. */
const none = (view, data, { at }) => [() => empty({ at: 'column', words: `No ship for ${forIt(at.work)} found`, line: 'No shop we know of sells one or rents one out.' }), () => main(allFor(at.work))];
/** Somebody who cannot take off yet needs no second ship. */
const learn = (view, { ship }) => [
  () => answer({ at: 'column', over: who({ picture: 'ship', name: ship.name, sub: 'Before another ship' }), words: 'First learn to fly the ship you have', lines: ['It is enough for your first jobs. Another one helps you once you can take off, jump and land.'] }),
  () => main({ words: 'Show me my next step', sign: 'arrow', go: ['guide', {}] }),
  () => links([{ words: `What to change on the ${ship.name}`, sign: 'gear', go: ['myship', {}] }]),
];
/** Nobody has said which ship it is, and hardly anything is done yet. */
const begin = (view, { coach, starters }) => { const first = starters.find((s) => s.name === STARTERS[1]) ?? starters[0]; const ask = (e) => view.ask('ship', e.currentTarget); if (!first) return [
  () => answer({ at: 'column', over: who({ picture: 'ship', name: 'Your first ship' }), words: 'Which ship do you have?', lines: ['Say it once, then all advice counts with it.'] }), () => main({ words: 'Pick your ship', sign: 'ship', go: ask }),
]; return [
  () => answer({ at: 'column', over: who({ picture: 'ship', name: 'Your first ship' }), words: `Start with ${a(first.name)}`, lines: [coach.rows.find((r) => r.id === first.id)?.why, 'If you have another one, choose it here.'] }),
  () => main({ words: 'This is my ship', sign: 'check', go: () => makeMine(view, first) }),
  () => buttons([{ words: 'I have another one', sign: 'ship', key: 'another', go: ask }]),
]; };
/** The money does not even rent the cheapest one. */
const firstRental = (view, { best: { first: { ship, offer: o, short: missing } } }) => [
  () => answer({ at: 'column', over: who({ picture: 'ship', name: ship.name, sub: 'Cheapest ship to rent' }), words: 'Save up for your first rental', number: num(o.price), unit: 'aUEC a day', rest: counter(o, view), lines: [age(o, { look: 'full' })] }),
  ...reasoned(view, () => main(earn(missing, 'Quick ways to earn that')), () => saving(view, o.cost, missing)), () => links([{ words: `Open the ${ship.name}`, sign: 'ship', go: ['ships', { id: ship.id }] }]),
];

const LINE = 4; // so many ships find room on one line
/** The ships for this work beside a person, on one ground line, the best way into it first. */
function strip(view, at, chosen) {
  const all = [at, ...at.other].filter((x) => x.offer); if (!all.length) return outlines({ ships: [at.ship], size: 'head', high: 240, note: null });
  const some = all.filter((x, i) => i < LINE - (all.indexOf(chosen) >= LINE ? 1 : 0) || x === chosen); const rented = some.filter(daily).length; const mixed = rented && rented < some.length;
  return outlines({ about: 'Ships for this work, to scale', high: view.form === 'wide' ? 120 : null, open: chosen.ship.id, onpick: (id) => view.set({ pick: id === at.ship.id ? null : id }), note: ['Outlines, not true shapes', rented ? 'Prices in aUEC for one day' : 'Prices in aUEC to buy'],
    ships: some.map((x) => ({ id: x.ship.id, name: x.ship.name, length: x.ship.length, width: x.ship.width, price: num(x.offer.price), age: seen(x.offer), state: x.short ? 'dear' : null, line: [at.work === 'hauling' && `${num(x.ship.cargo)} SCU`, mixed && !daily(x) && 'to buy', x.short && `${num(x.short)} short`].filter(Boolean).join(', ') })) });
}
/** What one can do for a living, each with the ship for it and what that costs. Only an old price says its age. */
const works = (view, best, at) => tiles(best.tiles.map((t) => { const [word, drawing] = WORK[t.work] ?? [t.work, 'ship']; const o = t.offer; return { id: t.work, picture: drawing, name: word, tag: t.liked && tag('fits what you like', { tone: 'good' }), pressed: !!at && t.work === at.work, go: () => view.set({ work: t.work, pick: null }),
  line: o ? [t.ship.name, h('br'), `${num(o.price)} aUEC ${daily(t) ? 'a day' : 'to\u00a0buy'}`, late(o.updatedAt) && [', ', age(o, { how: 'row' })]] : `your ${t.ship.name} does it` }; }), { across: 3, about: 'What do you want to do?', key: 'works' });

/** From the counter to the pad. */
function howTo(view, { kind, offer: o, ship }, longest) {
  const at = o.here ? counter(o, view) : `at ${buyAt(o)}`; const rent = kind === 'rent';
  return card({ title: `How to ${rent ? 'rent' : 'buy'} it`, key: 'how to', parts: [
    steps({ key: 'how', about: `How to ${kind} the ${ship.name}`, warning: rent ? 'Your ship is missing there? In 5.0, restarting the router helped some players.' : 'There are no refunds, so rent the ship first if you can.', rows: rent
      ? [{ title: `Go to the rental screen ${at}`, state: 'now' }, { title: `Choose the ${ship.name}` }, { title: 'Choose the number of days', line: 'More days cost less per day. The clock runs while you are offline.' }, { title: 'Confirm and pay' }, { title: 'Call it at a Fleet Manager terminal' }]
      : [{ title: `Go to the shop ${at}`, state: 'now' }, { title: `Press [F] at the screen of the shop and choose the ${ship.name}` }, { title: 'Press Purchase Ship, then Confirm Purchase' }, { title: 'Call it at a Fleet Manager terminal' }] }),
    rent && buttons([{ words: 'Rented, start the clock', sign: 'clock', key: 'rented', go: (e) => clock(view, ship, e.currentTarget, longest) }]),
  ] });
}
/** The rental is written down as a timer, so that it does not end unnoticed. longest: so many days a timer of the helper runs. */
function clock(view, ship, at, longest) {
  const wrong = h('p.wrong', { role: 'alert', hidden: true }, `Put in whole days, 1 to ${longest}.`); const field = numberField({ words: 'Days', value: 1, min: 1, max: longest, whole: true, key: 'days', onvalue: () => { wrong.hidden = true; }, onenter: () => run() }); const input = field.querySelector('input');
  const run = async () => { if ('over' in input.dataset) { delete input.dataset.over; input.focus(); return; } /* what was just cut to the longest is looked at first */ const days = Number(input.value.trim() || NaN); if (!Number.isInteger(days) || days < 1 || days > longest) { wrong.hidden = input.getAttribute('aria-invalid') === 'true'; input.focus(); return; } await view.call('addTimer', `${ship.name} rental ends`, days * 1440, true); box.close(); view.toast(`The clock runs for ${plural(days, 'day')}.`, { button: { words: 'Open timers', go: ['progress', { tab: 'timers' }] } }); };
  const box = small({ at, title: 'How many days?', content: [h('p.quiet', `The clock can run for up to ${longest} days.`), field, wrong, button({ words: 'Start the clock', sign: 'clock', key: 'run', go: run })] });
}

// --- The list ---
const BOXES = [1, 2, 4, 8, 16, 24, 32];
const ORDERS = [['cheap', 'Cheapest first'], ['cargo', 'Most cargo'], ['crew', 'Smallest crew'], ['name', 'By name'], ['near', 'Nearest shop']];
const NONE = 'No ship fits all of this'; const CLEAR = { work: null, box: null, isNew: null, q: null, pick: null, mark: null };
let ticked = []; // the ships to lay side by side stay ticked until the helper is closed
const workOf = (role) => Object.keys(WORK).find((w) => WORK[w][3] === role) ?? role;

async function loadList(view) {
  const { list, work = null, q = '', box = null, isNew = null, dear = null, pick: id = null, mark = null, sort } = view.params; const side = list === 'all' ? null : list; const order = sort ?? (side || work ? 'cheap' : 'name'); const paid = view.me.money != null; const o = reach(view); // who asks for one kind of work wants the cheapest way into it, who asks for all looks for a name
  const all = (within) => view.call('ships', { q, role: (WORK[work]?.[3] ?? work) || '', sort: order, pay: side, within, box, isNew: !!isNew, ...o });
  const [boot, trades, next, mine] = await Promise.all([view.call('boot'), view.call('wikelo'), !id && (work || (side && shipOf(view))) ? view.call('shipFor', { ...(work && { work }), ...o }) : null, all(!!side && paid && !dear)]); const found = side && paid && !dear && !mine.rows.length ? await all(false) : mine; const poor = found !== mine && found.rows.length > 0; // the money reaches none of them: then the cheapest one says what to save up
  const room = view.form !== 'tall' ? 0 : view.size > 1 ? 2 : 6; const first = room + (poor ? 6 : side ? 8 : 7); // so many rows stand there before "32 more": where each of them also says what is missing, or why it has no price, fewer, and in a high window more
  const top = found.rows.filter((s) => !s.foldInto).slice(0, first); const named = poor || box ? null : found.rows.find((s) => s.id === (mark ?? next?.ship?.id)); /* the page Ships and its lists name the same ship */ const one = found.rows.find((s) => s.id === id) ?? named ?? top.find((s) => s.id === found.best) ?? (side ? null : [...top].filter((s) => s.rentPick).sort((p, q) => p.rentPick.price - q.rentPick.price)[0]) ?? top.find((s) => s.rentPick || s.buyPick) ?? found.rows[0]; // one in sight that can be had
  ticked = [...new Set([view.params.ticks ?? ticked, view.params.tick ?? []].flat().filter(Boolean))].slice(0, 3);
  const [ship, guide, ...held] = await Promise.all([one ? view.call('ship', one.id, o) : null, one ? guideOf(view, one.id) : null, ...ticked.map((x) => found.rows.find((s) => s.id === x) ?? view.call('ship', x))]);
  const n = found.rows.length ? num(found.rows.length) : 'No'; const can = paid && !dear && !poor ? ' with your money' : '';
  if (one && one === named && !id && !sort && !top.includes(one)) found.rows = [one, ...found.rows.filter((s) => s !== one)]; // nobody looks for the marked row behind "32 more"
  return { ...found, side, order, poor, first, ship, one, held: held.filter(Boolean), trades: traded(trades), patch: patchName(boot.versions.game), guide, fresh: !!next && next.does === false && next.ship?.id === one?.id && !work, head: `${side ? `${n} ships to ${side}${can}` : n !== 'No' && ![work, q, isNew, box].some(Boolean) ? `All ${n} ships` : `${n} ships`}${box ? ` carry boxes of ${box} SCU` : ''}` };
}

function drawList(view, data) {
  const { params, form } = view; const { side, ship, held } = data; const full = !!ship && (params.as ?? (form === 'wide' ? 'table' : 'list')) === 'table'; const slim = form === 'narrow'; const comparing = params.ticks != null || held.length > 0;
  const set = (patch) => view.set({ pick: null, mark: null, ...patch });
  const tick = (id, on) => { const ids = held.map((s) => s.id); if (on && ids.length >= 3) { view.toast('Three fit side by side. Take one out first.'); view.redraw(); return; } ticked = on ? [...ids, id] : ids.filter((x) => x !== id); view.set({ ticks: ticked, tick: null }); };
  const answered = marked(view, data, { tick, comparing });
  const filters = [
    () => block({ title: data.head, level: slim && !full && !params.pick && ship ? 1 : 2, end: ship && button({ kind: 'small', words: full ? 'As a list' : 'As a table', sign: full ? 'list' : 'table', key: 'as', go: () => view.set({ as: full ? 'list' : 'table' }) }), parts: chips(view, data, set, full) }),
  ];
  const all = [() => ship && (full ? sheet(view, data, form) : listed(view, data, { tick, comparing })), () => data.unknown > 0 && texts([`The box size of ${num(data.unknown)} more is not known.`]),
    () => tray({ rows: held.map((s) => ({ id: s.id, name: s.name })), onout: (id) => tick(id, false), go: ['ships', { compare: held.map((s) => s.id) }] })];
  const base = { scene: 'space', thing: ship && { id: ship.id, kind: 'ship', name: ship.name } };
  if (slim && !ship) return { ...base, left: [...answered, ...filters, ...all] }; // nothing fits: first the way out, then the filters
  if (slim && !full) return { ...base, lists: { open: params.pick, back: { words: 'Back to the list', go: () => view.set({ pick: null, mark: ship.id }) } }, left: [...filters, ...all], right: params.pick ? answered : [] };
  if (full && form !== 'wide') return { ...base, head: [...oneLine(view, data), ...filters, ...all] };
  return { ...base, sticky: true, left: [...answered, () => links([{ words: 'Close the list', sign: 'close', key: 'close', go: () => view.set({ ...CLEAR, work: params.work, pick: params.pick, list: null, mark: null, sort: null, dear: null, ticks: null, tick: null, as: null }) }], { at: 'foot' })], right: [...filters, ...all] };
}
/** What to show: rent, buy or all; which kind; in which order; and what is set besides, with a cross to take it away. */
function chips(view, { side, order, poor, counts, roles, patch }, set, full) {
  const { params } = view; const role = WORK[params.work]?.[3] ?? params.work ?? ''; const all = roles.map((r) => ({ value: r.key, words: r.label })); const often = view.form === 'wide' ? 7 : view.form === 'tall' && view.size > 1 ? 3 : 6; const other = all.slice(often).find((r) => r.value === role); // the others stand behind "More"
  const seen = [...all.slice(0, other ? often - 1 : often), ...(other ? [other] : [])];
  const now = [params.box && { value: 'box', words: `${params.box} SCU boxes` }, params.isNew && { value: 'isNew', words: `New in ${patch}` }, params.q && { value: 'q', words: `"${params.q}"` }].filter(Boolean);
  return [
    buttons([pick({ about: 'Rent or buy', key: 'side', value: params.list, rows: [{ value: 'rent', words: 'Rent' }, { value: 'buy', words: 'Buy' }, { value: 'all', words: counts.all ? `All ${num(counts.all)}` : 'All' }], onpick: (list) => set({ list, sort: null }) }),
      !full && pick({ look: 'menu', about: 'Order', key: 'sort', value: order, rows: ORDERS.filter(([value]) => value !== 'near' || view.me.place).map(([value, words]) => ({ value, words })), onpick: (sort) => set({ sort }) }),
      side && view.me.money != null && toggle({ words: 'Only what I can pay', on: !params.dear && !poor, off: poor ? `Your ${num(view.me.money)} aUEC ${side} none of them yet.` : null, key: 'dear', onturn: (on) => set({ dear: on ? null : 1 }) })].filter(Boolean)),
    buttons([pick({ about: 'Kind of ship', key: 'work', value: role, rows: [{ value: '', words: 'Any work' }, ...seen], onpick: (r) => set({ work: r ? workOf(r) : null }) }),
      more({ key: 'more kinds', rows: [...all.filter((r) => !seen.includes(r)).map((r) => ({ words: r.words, go: () => set({ work: workOf(r.value) }) })), { words: `New in ${patch}`, sign: 'star', go: () => set({ isNew: 1 }) }, ...BOXES.map((n) => ({ words: `Carries boxes of ${n} SCU`, sign: 'box', go: () => set({ box: n }) }))] })]),
    now.length > 0 && pick({ look: 'set', about: 'Filters that are on', key: 'now', rows: now, onpick: (key) => set({ [key]: null }) }),
    side && view.need({ money: 'to show only what you can pay' }),
  ];
}
/** What it costs, or why there is no price. */
function priced(s, side, { trades, patch }) {
  const o = side === 'rent' ? s.rentPick : side === 'buy' ? s.buyPick : s.buyPick ?? s.rentPick; const missing = side === 'rent' ? s.rentShort : side === 'buy' ? s.short : null;
  if (o) return { offer: o, number: num(o.price), unit: !side && !s.buyPick ? 'a day' : null, age: seen(o), missing };
  return { offer: null, number: null, unit: null, age: null, words: side && (s.buyPick || s.rentPick) ? (side === 'rent' ? 'not for rent' : 'not sold') : without(s, trades.get(s.id), patch)[0] };
}
/** Editions of a ship stand under it, and come up with it. */
function folded({ rows: all, one }) {
  const under = new Map(); for (const s of all) if (s.foldInto) under.set(s.foldInto, [...(under.get(s.foldInto) ?? []), s]); const open = one?.foldInto ?? one?.id;
  return all.filter((s) => !s.foldInto).flatMap((s) => [{ ...s, under: under.get(s.id) ?? [] }, ...(s.id === open ? under.get(s.id) ?? [] : [])]);
}
/** The page of a ship opens on what the list goes by: who looks through what one can buy sees the price to buy. */
const opened = (s, side) => ['ships', { id: s.id, ...(side && { how: side }) }];
function listed(view, data, { tick, comparing }) {
  const { side, order: sort, one, held, first } = data; const { params } = view; const all = folded(data);
  return rows({ about: data.head, look: 'tall', key: 'ships', open: one?.id, first, more: all.length > first ? `${num(all.length - first)} more` : null, empty: NONE,
    rows: all.map((s) => { const p = priced(s, side, data); const sold = (s.under ?? []).filter((e) => e.buyPick || e.rentPick); const more = !s.under?.length ? null : sold.length ? `also as ${and(sold.map((e) => `${e.edition} for ${num((e.buyPick ?? e.rentPick).price)}`))}` : s.under.every((e) => / module$/.test(e.edition)) ? `with ${s.under.map((e) => e.edition).join(' or ')} too` : `and ${plural(s.under.length, 'edition')}`;
      return { id: s.id, name: s.name, picture: outlines({ ships: [s], size: 'row' }), marks: s.isNew ? [tag('new', { tone: 'good' })] : [], number: p.number, unit: p.unit, age: p.age, tone: p.missing ? 'third' : null,
        line: [sort === 'crew' ? (crew(s) ? `crew ${crew(s)}` : 'crew not known') : (s.cargo > 0 || sort === 'cargo' || params.box) && hold(s), p.offer ? place(p.offer, { home: view.me.place?.system, how: 'row' }) : p.words, p.offer?.stock === 0 && 'sold out', p.missing && `${num(p.missing)} short`, more].filter(Boolean),
        tick: comparing ? { on: held.some((x) => x.id === s.id), words: `Compare the ${s.name}`, onturn: (on) => tick(s.id, on) } : null, go: () => (s.id === one?.id && params.pick === s.id ? view.go(opened(s, side)) : view.set({ pick: s.id })) }; }) });
}
/** Every column that a list of ships can have, each sorted by a press on its head. */
function sheet(view, data) {
  const { one, held } = data; const { params } = view; const cell = (o, none) => (o ? { value: o.price, words: [num(o.price), ' ', seen(o)] } : { value: null, none });
  return table({ about: data.head, key: `table ${params.list}`, first: data.first, sort: { cargo: ['cargo', 'down'], crew: ['crew', 'up'], name: ['name', 'up'] }[params.sort] ?? (data.side || data.order === 'cheap' ? [data.side ?? 'buy', 'up'] : ['name', 'up']),
    empty: NONE,
    heads: [{ id: 'name', words: 'Ship' }, { id: 'cargo', words: 'Cargo', side: 'right', none: 'not known' }, { id: 'crew', words: 'Crew', side: 'right', sort: 'up', none: 'not known' }, { id: 'pad', words: 'Pad', side: 'right', sort: 'up', none: 'not known' }, { id: 'rent', words: 'Rent a day', side: 'right', sort: 'up' }, { id: 'buy', words: 'Buy', side: 'right', sort: 'up' }],
    rows: data.rows.map((s) => ({ id: s.id, here: s.id === one?.id, sign: held.some((x) => x.id === s.id) ? 'check' : null, go: () => (s.id === one?.id && params.pick === s.id ? view.go(opened(s, data.side)) : view.set({ pick: s.id })),
      cells: { name: s.isNew ? { value: s.name, words: [s.name, ' ', tag('new', { tone: 'good' })] } : s.name, cargo: { value: s.cargo, words: s.cargo == null ? null : hold(s) }, crew: { value: s.crewMin ?? s.crew, words: crew(s) }, pad: { value: PADS[s.pad]?.[1] ?? null, words: s.pad }, rent: cell(s.rentPick, 'not for rent'), buy: cell(s.buyPick, priced(s, 'buy', data).words) } })) });
}
/** The marked ship: how to get it. */
function marked(view, data, { tick, comparing }) {
  const { ship: s, side, guide: g, held, trades, patch } = data; const { params } = view;
  if (!s) return [() => empty({ at: 'column', words: NONE, line: 'Take away a filter or check the spelling.' }), () => main({ words: 'Clear all filters', sign: 'close', go: () => view.set({ ...CLEAR }) })];
  const way = getting(s, side) ?? getting(s); const o = way?.offer; const price = (r) => (way.rent ? r.rentPick : r.buyPick); const dearer = !!o && !params.pick && data.rows.some((r) => price(r) && !price(r).old && price(r).price < o.price); // the marked one is not the cheapest: then a line says why
  const none = without(s, trades.get(s.id), patch); const has = held.some((x) => x.id === s.id); const over = who({ picture: outlines({ ships: [s], size: 'tile', high: 64 }), name: s.name, sub: s.what });
  return [
    () => (o ? answer({ at: 'column', over, words: way.kind === 'save' ? 'Save up for it' : `${way.rent ? 'Rent' : 'Buy'} it for`, number: num(o.price), unit: way.rent ? 'aUEC a day' : 'aUEC', rest: counter(o, view), lines: [age(o, { look: 'full' }), !side && way.rent && s.buyPick && `Or buy it for ${num(s.buyPick.price)} aUEC`] }) : answer({ at: 'column', over, words: none[1], lines: [none[2]] })),
    ...reasoned(view, () => main(way ? (way.kind === 'save' ? earn(way.short) : toShop(o, s.id, { rent: way.rent })) : { words: `Open the ${s.name}`, sign: 'ship', go: opened(s, side) }), () => way?.kind === 'save' && saving(view, o.cost, way.short), () => (g ? besides({ words: clause(g.opens), line: [g.carried, dearer && (data.fresh ? 'It is new work for you.' : g.why)].filter(Boolean).join(' ') || null }) : dearer && s.id === data.best && view.me.place && texts(['Cheaper ones are farther away.']))),
    () => links([way && { words: `Open the ${s.name}`, sign: 'ship', key: 'open', go: opened(s, side) }, { words: has ? 'Take it out again' : 'Compare it', sign: has ? 'close' : 'table', key: 'compare it', go: () => tick(s.id, !has) }].filter(Boolean)),
    () => (params.tick && !held.some((x) => x.id === params.tick) ? texts(['Three fit side by side. Take one out first.']) : comparing && !held.length && texts(['Tick two or three ships.'])), () => onlyHere(view, s.guided), () => counted(view),
  ];
}
/** The same in one line, over a table that needs the whole width. */
const oneLine = (view, { ship: s, side, trades, patch }) => { const way = s && (getting(s, side) ?? getting(s)); const o = way?.offer; return !s ? [] : [
  () => answer({ at: 'page', words: !o ? s.name : way.kind === 'save' ? `Save up ${num(o.price)} aUEC for ${a(s.name)}` : `${way.rent ? 'Rent' : 'Buy'} ${a(s.name)} for ${num(o.price)} aUEC${way.rent ? ' a day' : ''}`, rest: o ? counter(o, view) : without(s, trades.get(s.id), patch)[1], lines: [o && age(o, { look: 'full' })] }),
  () => buttons([main(!way ? { words: `Open the ${s.name}`, sign: 'ship', go: opened(s, side) } : way.kind === 'save' ? earn(way.short) : toShop(o, s.id, { rent: way.rent })), { words: `Open the ${s.name}`, sign: 'ship', key: 'open', go: opened(s, side) }]),
]; };

/** The search finds every ship by its name or its maker. "Show all 12 here" opens the list with them. */
export const find = async (text, view) => (await view.call('ships', { q: text })).rows.map((s) => ({ name: s.name, sign: 'ship', line: s.what, address: ['ships', { id: s.id }] }));
