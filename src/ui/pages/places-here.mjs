// What can I do here? The step of the tracked job first, then what the load brings, what was left here, and what the place is for.
import { and, answer, card, howOld, link, main, now, num, OPEN_JOB, reported, services, span, tiles, start, way } from '../parts/index.mjs';
import { about, blind, buying, desks, forWhat, guided, leftThere, much, pick, read, rest, sameAs, sceneOf, sells, SIGNS, signs, taken, wholeList, yours, inFull } from './shared-places.mjs';
import { aboutPlace, marker } from './shared-danger.mjs';

export const title = (d) => (d.place ? `What can I do in ${d.place.name}?` : 'What can I do here?');
export const lists = ['places', 'cargo'];
export const every = 30; // the time that is left for the job
const HALF = 30 * 60000; // the line at the top says how long ago a place was picked. After half an hour the player may be anywhere, and the page says it too

/** The nearest place for every sign that is not here, by the time of flight. How long it takes to one on the same planet nobody knows. From a belt no way is known at all: then only a place that has it. */
async function nearest(view, has = []) {
  const got = await view.call('nearestWith', null, { limit: 1 }); const { nearest: by = {} } = got; const same = sameAs(got);
  return Object.fromEntries(SIGNS.filter((id) => by[id] && !has.includes(id)).map((id) => { const o = by[id]; const min = o.flight?.seconds ? o.flight.seconds / 60 : null; const near = min ? null : same(o); return [id, { id: o.id, name: o.name, short: near ? `${o.short}, same ${near}` : o.short, near, known: !!near || !!o.flight, minutes: min, jumps: o.flight?.jumps ?? 0, go: ['places', { tab: 'place', id: o.id }] }]; }));
}
/** A step with nothing left says what was to be done, not how much of it. That stands with the job of first(). */
const finished = async (view) => { const next = await view.call('first'); const { verb, all, unit, what } = [next, ...next.more].find((x) => x.job?.todo)?.job.todo ?? {}; return all ? { verb, all, unit, what } : null; };

export async function load(view) {
  const game = await view.call('game'); const at = game?.now?.place ?? null; const told = view.settings.at ?? null;
  const p = at ? at.id && await view.call('place', at.id, { guided: guided(view) }) : told && await view.call('place', { place: told.place, system: told.system }, { guided: guided(view) });
  if (!p && (at || told)) return { lost: at?.name ?? told.name, near: at?.around ? at.at : null, by: await nearest(view) };
  if (!p) { const [{ rows: cities }, starts] = await Promise.all([view.call('places', { kind: 'City' }), view.call('starts')]); return { cities: cities.map(({ name, system, around }) => ({ name, system, around, place: starts.find((s) => s.name.split(',')[0] === name)?.name ?? name })).sort((a, b) => (b.system === 'Stanton') - (a.system === 'Stanton')) }; }
  const spot = { place: inFull(p), system: p.system, placeId: p.id, fromGame: !!at };
  const [by, d, done, mark] = await Promise.all([nearest(view, p.services), read(view, { ...p, here: true }), p.step?.left === 0 ? finished(view) : null, view.call('dangerAt', spot)]);
  return { ...d, spot, mark, by, done, told: at ? null : { by: told.by, seen: told.seen } };
}

/** Nobody knows where the player is. The five cities are where one wakes up. */
const nowhere = (view, d) => ({
  scene: 'city-night',
  head: [() => answer({ words: 'Where are you?', lines: ['Pick the place. Connected to the game, the helper knows it by itself.'] })],
  left: [() => pick(view), () => link({ words: 'Connect to the game', sign: 'plug', go: ['settings', { tab: 'game' }] })],
  right: [() => tiles(d.cities.map(({ place, name, around, system }) => ({ id: name, name, line: `on ${around}, ${system}`, go: () => view.call('setSettings', { at: { place, name, system, by: 'you', seen: Date.now() } }) })), { look: 'door', across: 2, about: 'Cities' })],
});
/** The game names a place that none of the lists has. */
const lost = (view, d) => ({
  scene: 'space',
  head: [() => answer({ over: 'The helper has no place called', words: d.lost, lines: [`${d.near ? `You are near ${d.near}. ` : ''}Pick the nearest place yourself, or look at the map.`] })],
  left: [() => main({ sign: 'map', words: 'Look at the map', go: ['places', { tab: 'map' }] }), () => pick(view, link)],
  right: [() => Object.keys(d.by).length > 0 && card({ title: blind(d.by) ? 'Where to find it' : 'Nearest to you', key: 'signs', parts: services({ have: [], near: d.by, look: 'here', out: ['stolen'] }) })],
});

const DONE = { Deliver: 'delivered', Collect: 'collected', Load: 'loaded', Unload: 'unloaded', Mine: 'mined' };
/** The step in the words of the service, the thing in the quieter line: "Collect 3 more SCU / of Waste here". What names only a place stays whole. */
function toDo({ text, left, what }, done) {
  if (done) return { words: `All ${num(done.all)} ${done.unit} ${DONE[done.verb] ?? 'done'}`, rest: `of ${done.what} here` };
  const at = left ? text.indexOf(` of ${what}`) : -1; return at > 0 ? { words: text.slice(0, at), rest: text.slice(at + 1) } : { words: text };
}
/** The first that applies: a step of the tracked job, the load, something left behind, what the place is for, nothing. */
function first(view, d) {
  const { step } = d.place; const { load, left, count } = d; const has = d.place.services; const buy = count.cargoBuy + count.gearBuy > 0; const sell = count.cargoSell + count.gearSell > 0;
  if (step) return { say: { ...toDo(step, d.done), lines: [`For "${step.title}".${step.endsAt ? ` ${step.endsAt > now() ? start(span(step.endsAt - now())) : 'No time'} left.` : ''}`] }, press: { ...OPEN_JOB, go: ['jobs', { tab: 'job', id: step.id }] } };
  if (load) return { is: 'load', say: { over: `${start(yours(load))} would bring`, number: num(load.pay), unit: 'aUEC here', lines: [`${load.price ? `${num(load.price)} for 1 SCU, ${reported(load.at)}` : start(reported(load.at))}.${d.better ? ` ${d.better.short} pays ${num(d.better.more)} more, about ${way(d.better)}.` : ''}`] }, press: { sign: 'coin', words: 'Sell my load', go: ['sell', { tab: 'have', stop: d.place.id }] } };
  if (left.length) return { is: 'left', say: left.length === 1 ? { words: `Take the ${much(left[0])}`, rest: 'you left here' } : { words: 'Take what you left here', rest: and(left.map((s) => much(s)), { most: 3 }) }, press: taken(view, d) };
  if (has.length || sell || buy) return { say: { words: forWhat(has) || 'Buy and sell', rest: `${/you need$/.test(forWhat(has)) ? 'is ' : ''}in ${d.place.short}` }, press: sell || buy ? { sign: 'list', words: sell ? 'See what sells here' : 'See what they sell', go: [view.screen, { all: sell ? 'sell' : 'buy' }] } : { sign: 'map', words: 'Look at the map', go: ['places', { tab: 'map' }] } };
  const { shops, clinic } = d.by; const far = shops && way({ ...shops, here: false });
  return { say: { over: 'Nothing is reported at', words: d.place.name, lines: [shops && `${shops.name} has shops${clinic?.id === shops.id ? ' and a clinic' : ''}${far ? ` and is ${far}` : shops.near ? ` and is on the same ${shops.near}` : ''}.`] }, press: shops ? { sign: 'route', words: `Show the way to ${shops.short.split(',')[0]}`, go: ['way', { place: shops.name, system: d.place.system }] } : { sign: 'map', words: 'Look at the map', go: ['places', { tab: 'map' }] } };
}

export function draw(view, d) {
  if (d.lost) return lost(view, d); if (!d.place) return nowhere(view, d);
  if (d.whole) return wholeList(view, d);
  const it = first(view, d); const { told } = d; const wide = view.form === 'wide'; const has = () => signs(view, d, d.by, { flat: wide }); const trade = [() => sells(view, d, { said: it.is === 'load' }), () => buying(view, d)];
  const press = [() => main(it.press), () => about(view, d, { more: told && now() - told.seen > HALF && { sign: 'clock', words: `${told.by === 'you' ? 'You picked it' : 'You were here'} ${howOld(told.seen, 'ago')}` } })];
  const change = [() => told && link({ words: 'Change the place', sign: 'pin', go: (e) => view.ask('place', e?.currentTarget) }), () => leftThere(view, d, { named: it.is === 'left' }), () => d.mark && aboutPlace(view, d.mark)]; const more = () => rest(view, d, () => !d.mark && marker(view, [d.spot], 'Attacked here? Mark it')); const kiosk = () => desks(view, d);
  return {
    scene: sceneOf(d.place), low: true, about: { about: 'What stands here', lines: ['Prices are what players reported, for 1 SCU.', 'The nearest places are counted by flight time from here.'] },
    head: [() => answer(it.say)],
    ...(view.form === 'narrow' ? { left: press, right: [has], third: change, cards: [kiosk, ...trade], foot: [more] } // what is here comes first where only the first of it is in view
      : wide ? { left: [...press, ...change, more], right: [has], cards: [kiosk, ...trade] } // the signs run over both cards
        : { left: [...press, ...change, more], cards: [has, kiosk, ...trade] }),
  };
}
