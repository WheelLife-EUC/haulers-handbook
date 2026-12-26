// The first minute, once: does one know the game (hello), where does the path begin (as=new), what shall every page count with (as=knows). Nothing here waits for a list from the web: both doors open while the prices are still coming, and without internet too.
import { answer, ball, block, button, buttons, card, chooser, h, kept, link, links, main, now, num, numberField, picture, pick, tag, tiles, way } from '../parts/index.mjs';
import { worlds } from './shared-sell-run.mjs';
import { fits, nobody, save, shown, wait } from './shared-home.mjs';

export const title = (d, view) => ({ new: 'Where are you now?', knows: 'Which ship, how much money, and where are you?' })[view.params.as] ?? 'Do you know the game?';

/** Where somebody new can be: its sign, its picture, and the step of the path that fits there. */
const WHERE = { out: ['Not in the game yet', 'power', 'graphics', 'home'], bed: ['In a bed or a room', 'habs', 'get-up', 'doors'], terminal: ['At a ship terminal', 'scanner', 'call-ship', 'hangar'], ship: ['In my ship', 'ship', 'take-off', 'cockpit'], lost: ['Lost', 'question', 'walk-to-hangars', 'city-works'] };
/** The four large cities and the planet each stands on. The other homes come from the path. */
const CITIES = { 'Area 18': 'ArcCorp', Lorville: 'Hurston', 'New Babbage': 'microTech', Orison: 'Crusader' }; const NO_IDEA = 'none';

export async function load(view) {
  if (view.params.as !== 'new') return {};
  const [coach, path, starts] = await Promise.all([view.call('coach'), view.call('coachPath'), view.call('starts', { any: true })]); const titles = Object.fromEntries(path.flatMap((s) => s.steps.map((x) => [x.id, x.title])));
  const lies = (home) => { const s = starts.find((p) => p.name.split(', ')[0] === home); return s ? { place: s.name, system: s.system } : CITIES[home] ? { place: `${home}, ${CITIES[home]}`, system: 'Stanton' } : null; }; // "Area 18, ArcCorp": only with its surroundings are the flights from there known
  const here = view.me.place?.short; // the game or the player has told it already
  return { here: coach.homes.includes(here) ? here : null, steps: Object.fromEntries(Object.entries(WHERE).map(([id, [, , step]]) => [id, titles[step] ?? null])), homes: coach.homes.map((name) => ({ name, at: lies(name) })) };
}
export const draw = (view, d) => ({ new: begin, knows: tell })[view.params.as]?.(view, d) ?? ask(view);

const HOME = ['home', {}];
/** "Look around first": nobody is asked a second time. */
const look = async (view, go = HOME) => { await view.guide(false); view.go(go); };

function ask(view) {
  const tall = view.form === 'tall'; const door = (words, line, picks, go) => card({ title: words, line, go, door: true, size: !tall ? 's' : view.size > 1 ? 'm' : 'l', side: picture({ name: picks }) });
  const doors = [door("I'm new", 'Show me every step, from my bed to my first money.', 'hangar', ['hello', { as: 'new' }]), door('I know it', 'Show me what pays best with my ship and my money.', 'convoy', view.me.live ? () => look(view) : ['hello', { as: 'knows' }])];
  const more = [() => links([{ words: 'Look around first', sign: 'right', key: 'look', go: () => look(view) }]), () => h('p.quiet', 'The helper only listens and looks. It never presses anything for you.')];
  const head = [() => answer({ words: 'Do you know the game?' })]; const page = { scene: 'city-night', cursor: "I'm new" };
  // A tall window has the room for both doors one over the other, as the cards of Home stand
  const choice = () => tiles(doors, { across: tall ? 1 : 2, about: 'Two ways to begin', key: 'doors' });
  return tall ? { ...page, head, left: more, right: [choice] } : { ...page, head: [...head, choice, ...more] };
}

function begin(view, d) {
  const where = kept('where', null); const home = kept('home', d.here); const others = kept('others', false); const put = (o) => (v) => { o.value = v; view.redraw(); };
  const told = view.me.live && !!view.me.place; const out = where.value === 'out'; const city = d.homes.find((p) => p.name === home.value); const more = d.homes.filter((p) => !CITIES[p.name]); // told: the game says where one is, so one is in it, and only the first question is left
  const lost = where.value === 'lost' && !city; // without a city there are no directions, only the help for that
  const start = async () => {
    await view.call('coachSet', { on: true, asked: true, level: 'new', ...(city && { home: city.name }) }); if (!out) await view.call('coachJump', WHERE[where.value][2], { start: true });
    if (!out && city?.at) await view.call('setSettings', { at: { ...city.at, name: city.name, by: 'you', seen: now() } }); // who isn't in the game yet is nowhere
    view.go(lost ? ['help', { tab: 'answer', id: 'lost-in-city' }] : ['guide', {}]);
  };
  const low = view.form === 'narrow'; const goes = !where.value ? 'Choose where you are.' : lost ? "I'm lost in the city" : d.steps[where.value]; // what the button opens, or what it waits for
  const rest = [{ value: NO_IDEA, words: "I don't know" }, ...(others.value || more.some((p) => p === city) ? more.map(({ name }) => ({ value: name, words: name })) : [])]; const another = !others.value && more.length > 0 && link({ words: 'Another place', sign: 'chevron', key: 'others', go: () => put(others)(true) });
  // One question at a time: the city is asked as soon as the first one has its answer, under it, and never when the game has told it
  const all = Object.entries(WHERE).filter(([id]) => id !== 'out' || !told); const choose = (id) => () => { put(where)(where.value === id ? null : id); requestAnimationFrame(() => document.querySelector('[data-key="city"]')?.scrollIntoView({ block: low ? 'center' : 'nearest' })); }; // the next question comes into view
  const tall = view.form === 'tall' && innerWidth >= 1200; const line = (id) => (id === 'lost' ? 'Find my way again' : d.steps[id]);
  const places = () => tiles(all.map(([id, [name, sign, , picks]]) => (!tall ? { id, name, sign, line: low ? null : line(id), pressed: where.value === id, go: choose(id) } // pictures would push the last answers and the city out of view, with large letters too
    : card({ title: name, line: [h('span', { style: { display: 'block', 'min-height': '48px' } }, where.value === id ? h('span', { 'aria-hidden': 'true' }, tag('Chosen', { sign: 'check' })) : line(id))], /* two lines for all, so that pictures and titles stand at one height; what the chosen one leads to stands at the left */ key: `where ${id}`, door: true, size: 's', here: where.value === id, go: choose(id), tag: where.value === id && h('span.unseen', 'Chosen'), side: picture({ name: picks }) }))), { look: tall || low ? 'tile' : 'door', across: tall && told ? 2 : tall || low ? 3 : 2, about: 'Where you are', key: 'where' });
  const press = () => main({ words: 'Show me my next step', sign: 'helmet', off: where.value ? null : 'Choose where you are', go: start });
  const cities = () => block({ title: out ? 'Which city do you want to start in?' : 'Which city is it?', key: 'city', end: low && another, parts: [
    pick({ about: 'The city', key: 'city', look: low ? 'chips' : 'tiles', free: true, value: home.value, onpick: put(home), rows: [...d.homes.filter((p) => CITIES[p.name]).map(({ name }) => ({ value: name, words: name, picture: ball(CITIES[name], 40) })), ...(low ? rest : [])] }),
    out && h('p', 'Area 18 is the easiest start: one elevator, a short walk and one train ride bring you to your ship.'), !low && pick({ about: 'Another place', key: 'place', free: true, value: home.value, onpick: put(home), rows: rest }), !low && another].filter(Boolean) });
  return {
    scene: 'city-night', docked: true, whole: true,
    head: [() => answer({ words: 'Where are you now?', rest: 'Then the helper starts at the step that fits.' })],
    left: low ? [() => buttons([press(), h('span.quiet', goes)])] : [press, () => h('p.quiet', goes)],
    right: [places, () => where.value && !(told && city) && cities()], // the button stands before them in the order of Tab: whoever comes back has chosen already
  };
}

const LISTS = { ship: 'ships', place: 'places' };
/**
 * A ship or a place, picked or typed. What was typed and left counts too: by its name, else as the row that stood marked for it. A word nobody is called by stays there and says so, one that was typed before the list is here is kept, and an emptied field takes out what was told.
 * All of it changes in place: the press that leaves the field is often the one on the main button, and a page drawn anew under it would lose that press.
 */
function asks(view, kind, { words, hint, had, offers, changed }) {
  const it = kept(kind, had); const text = () => (it.value ? it.value.word ?? shown(kind, it.value) : ''); let since = 0; let input = null;
  const says = (word, none) => (none ? `${nobody(kind, word)} Try one word of it.` : `The list of ${kind}s ${view.missing(LISTS[kind]) === 'never' ? 'could not be loaded' : 'is on its way'}. Your word is kept.`); let here = true;
  const line = h('p', { role: 'status', hidden: true }); const say = () => { const { word, none } = it.value ?? {}; line.hidden = !word; line.className = none ? 'wrong' : 'quiet'; line.textContent = word ? says(word, none) : ''; }; say();
  const take = async (word) => {
    const rows = word ? await fits(view, kind, word) : null; it.value = word ? rows?.[0] ?? { word, none: !!rows } : null;
    input.value = text(); since = it.value?.none ? performance.now() : 0; say(); changed();
  };
  const find = async (q) => { if (q) line.hidden = true; const rows = await fits(view, kind, q); here = !!rows; return !rows ? [] : q ? [{ rows: rows.slice(0, 12) }] : offers(rows); };
  if (it.value?.word && !it.value.none && !view.missing(LISTS[kind])) queueMicrotask(() => take(it.value.word)); // its list has come while the page was open
  return { line: () => line, get told() { return it.told; }, get value() { return it.value; },
    field: () => { const box = chooser({ words, key: kind, own: true, value: text(), hint, find, empty: (q) => says(q, here), onpick: (r) => { if (r.own) return take(r.name); it.value = r; say(); changed(); } }); input = box.querySelector('input'); return box; },
    /** What stands in the field now. true: it fits nothing, and that was said so short a time ago that nobody can have read it. */
    left: async () => { const now = input.value.trim(); if (now !== text()) await take(now); if (!it.value?.none || performance.now() - since > 1000) return false; input.focus(); return true; } };
}

/** The best run with what stands in the fields now, or what it still waits for. It fills in while one types: its place is there from the start, so nothing jumps. */
function best(view, run, { ship, money }) {
  const none = (line) => card({ title: 'Your best trade run', line, size: 'm', side: picture({ name: 'convoy', dim: true }) }); const lacks = view.missing('cargo');
  if (lacks) return none(lacks === 'coming' ? 'It stands here as soon as the cargo prices have come.' : 'The cargo prices could not be loaded.');
  if (!ship || money == null) return none(`It stands here as soon as you tell your ${[!ship && 'ship', money == null && 'money'].filter(Boolean).join(' and your ')}.`);
  if (!run) return none('No run fits this ship and this money. There are jobs that need neither.');
  return card({ title: 'Your best trade run', number: num(run.profit), unit: 'profit', line: `${num(run.scu)} SCU of ${run.name}`, age: run.oldest, size: 'm', side: worlds(run), facts: [{ sign: 'wallet', words: `Costs ${num(run.cost)} of your ${num(money)}` }, run.way && { sign: 'clock', words: run.way.here ? 'Starts right here' : `${way(run.way)[0].toUpperCase()}${way(run.way).slice(1)}` }].filter(Boolean) });
}

function tell(view) {
  const { me } = view; const money = kept('money', me.money); const city = ({ name }) => name.split(', ')[0] in CITIES;
  const shows = h('div.seat-of-run'); let turn = 0;
  const changed = async () => { // only this card is drawn anew: see asks()
    const mine = ++turn; const [s, p] = [ship.value, place.value].map((v) => (v?.word ? null : v)); const sum = money.value ?? null; const ready = s?.id && sum != null && !view.missing('cargo');
    const { best: run = null } = ready ? await view.call('runs', { shipId: s.id, money: sum, ...(p && { from: { place: p.name, system: p.system } }) }) : {}; if (mine === turn) shows.replaceChildren(best(view, run, { ship: s, money: sum }));
  };
  const ship = asks(view, 'ship', { changed, words: 'Ship', hint: 'Type a name', had: me.ship, offers: (rows) => [{ rows }] });
  const place = asks(view, 'place', { changed, words: 'Place', hint: 'Type a station or city', had: me.place && { name: me.place.place, system: me.place.system }, // with nothing typed the cities first, then all others by their star system
    offers: (all) => { const rows = all.map(({ line, ...r }) => r); return [{ name: 'Cities', rows: rows.filter(city) }, ...[...new Set(rows.map((r) => r.system))].map((system) => ({ name: system, rows: rows.filter((r) => r.system === system && !city(r)) }))]; } });
  const show = async () => { // told: only what was typed here, not what the game has filled in meanwhile
    if (await ship.left() || await place.left()) return; const [s, p] = [ship.value, place.value]; const sum = money.told && (money.value ?? null) !== (me.money ?? null) && !(money.value >= 1e15);
    await view.call('coachSet', { on: false, asked: true, ...(ship.told && !s?.word && (s?.id ?? '') !== (view.settings.shipId || '') && { shipId: s?.id ?? null }), ...(sum && { money: money.value }) }); if (place.told && !p?.word) await save(view, 'place', p);
    for (const [kind, v] of [['ship', s], ['place', p]]) wait(view, kind, v?.word && !v.none ? v.word : null); view.go(HOME);
  };
  const sum = () => numberField({ words: 'Money', key: 'money', value: money.value, unit: 'aUEC', money: true, above: true, hint: 'for example 12,500', onvalue: (n) => { money.value = n; changed(); } });
  shows.append(best(view, null, { ship: null, money: null })); changed();
  return {
    scene: 'city-night', cursor: 'ship', low: view.form === 'tall',
    head: [() => answer({ words: 'Which ship, how much money, and where are you?', rest: 'Leave open what you like. Every page counts with it.' })],
    left: [...(view.form === 'narrow' ? [() => tiles([ship.field(), sum(), place.field()], { across: 3, about: 'What every page counts with', key: 'told' }), ship.line, place.line] : [ship.field, ship.line, sum, place.field, place.line]), // three in one row where the window is low, so that the main button stays in view
      () => main({ words: 'Show what pays best', sign: 'coin', go: show }), () => view.missing('cargo') === 'never' && h('p.quiet', 'Runs and jobs need the data. They come as soon as this PC is online.'), () => link({ words: 'Skip this', sign: 'right', key: 'skip', go: () => look(view) })],
    cards: [() => shows, () => !me.live && !view.settings.game && card({ title: 'Or let the game fill this in', line: 'Since patch 5.0 the game can tell programs on this PC your money, your ship and your place. You switch it on once in its options.', size: 's', parts: [button({ words: 'Connect to the game', sign: 'plug', go: () => look(view, ['settings', { tab: 'game' }]) })], side: picture({ name: 'cockpit' }) })],
  };
}
