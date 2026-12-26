// What should I change on my ship first?
import { a, age, answer, bars, block, buttons, card, facts, gauges, kept, links, main, minutes, num, outlines, picture, place, rows, short, slots, tag, toggle, who } from '../parts/index.mjs';
import { stranger } from './shared-make.mjs';
import { askShip, bare, better, claiming, claimOf, counted, counter, earn, fit, fitting, kindOf, makeMine, much, NUMBERS, onlyHere, otherShops, pieces, planOf, reasoned, saving, seen, shipOf, STARTERS, unfolded, whole as wholly, written } from './shared-ships.mjs';

/** Where parts sit on most ships, seen from above with the nose up, from -1 to 1. Nobody has written it down for each ship, so the drawing calls it rough. Inside the hull, at the right: */
const INSIDE = { Radar: [0.1, -0.86], LifeSupportGenerator: [0.15, -0.55], Shield: [0.3, -0.12], QuantumDrive: [0.12, 0.12], PowerPlant: [0.1, 0.4], Cooler: [0.4, 0.55] };
/** Outside of it, weapons and tools, at the left: */
const OUTSIDE = { WeaponMining: [-0.1, -0.85], SalvageHead: [-0.3, -0.8], MiningModifier: [-0.18, -0.68], SalvageModifier: [-0.35, -0.62], WeaponGun: [-0.3, -0.5], MissileLauncher: [-0.62, 0.25], BombLauncher: [-0.3, 0.3], EMP: [-0.4, 0.5], QuantumInterdictionGenerator: [-0.2, 0.55], TractorBeam: [-0.15, 0.72] };

export const lists = ['gear'];
export const title = ({ ship }) => (ship ? `What should I change on my ${ship.name} first?` : 'Which ship do you fly?');
export const every = 30;
export async function load(view) {
  const id = shipOf(view); const ship = id && await view.call('ship', id);
  if (!ship) { const all = (await view.call('ships', {})).rows; return { ship: null, start: STARTERS.map((n) => all.find((s) => s.name === n)).filter(Boolean).map(({ id: key, name, cargo, length, width }) => ({ id: key, name, cargo, length, width })) }; }
  const [plan, timers] = await Promise.all([planOf(view, id), view.call('timers')]);
  return { ship, plan, timer: timers.find((t) => t.text === claimOf(ship) && !t.over) ?? null };
}

export function draw(view, data) {
  if (!data.ship) return nobody(view, data);
  const { ship, plan } = data; const open = kept('steps', view.guided); const { rented } = plan; const hole = plan.groups.find((g) => g.choice); const changes = [...plan.changes, ...plan.also]; // also: the same in the first number, better in another. A small thing, so it stands in the list and is never the answer by itself: with those the page would never come to an end
  const change = rented ? null : changes.find((c) => c.slots[0] === view.params.slot) ?? (hole ? null : plan.changes[0]) ?? null; const showing = !!change && open.value; const others = rented ? [] : changes.filter((c) => c !== change);
  const wide = view.form === 'wide'; const which = () => links([toggle({ words: 'I rent it', on: rented, key: 'rent', onturn: (on) => view.call('setRented', ship.id, on) }), { words: 'Change ship', sign: 'swap', go: (e) => view.ask('ship', e.currentTarget) }], { at: wide ? 'foot' : null });
  const say = rented ? keep : plan.waits ? early : !plan.loaded || !plan.groups.length ? unlisted : change ? first : hole ? choose : plan.next ? saveUp : nothing;
  return {
    scene: 'space', fill: !wide, thing: { id: ship.id, kind: 'ship', name: ship.name },
    left: [...say(view, data, { change, open, hole }), () => wide && which()],
    third: [
      () => others.length > 0 && !showing && block({ title: say === nothing ? 'Small things left' : 'Also worth it', parts: [rows({ about: 'Also worth it', first: 2, more: `All ${changes.length} changes`, rows: others.map((c) => ({ id: c.slots[0], name: pieces(c), marks: c.gain && !plan.also.includes(c) ? [tag(`+${much(c.gain)}`, { tone: 'good' })] : [], line: [plan.also.includes(c) && `${lower(NUMBERS[c.metric.key]?.plus ?? 'Better')}, `, place(c.offer, { how: 'row' })], number: num(c.offer.cost), age: seen(c.offer), go: () => view.set({ slot: c.slots[0] }) })) })] }),
      () => !wide && which(),
    ],
    right: [() => !(view.form !== 'tall' && showing) && plate(data, change, showing)], // only the high window has room for the drawing above the steps
    cards: showing ? [() => fitting(view, ship, change, () => fitted(view, data, change, open))] : [() => whole(data, change, wide), () => lost(view, data, wide)],
  };
}
const lower = (words) => String(words ?? '').replace(/^./, (c) => c.toLowerCase());
const top = (ship, sub = 'Best change for your money') => who({ picture: 'ship', name: ship.name, sub });
const comes = () => ({ words: 'Which ship comes next?', sign: 'ship', go: ['ships'] });
/** What the player has to know or to tell below an answer, one thing at a time. */
const below = (view, plan) => [() => onlyHere(view, plan.guided), () => stranger(view), () => view.need({ money: 'to know what you can pay', place: 'to see how far the shop is' }) ?? counted(view)];

/** One change, what it costs and where. */
function first(view, { ship, plan }, { change: c, open }) {
  const o = c.offer; const filled = c.gain == null; const m = c.metric; const other = plan.also.includes(c); const word = other ? '' : `${lower(NUMBERS[m?.key]?.name ?? m?.label)} `; const says = (value) => (other ? written({ ...m, value }) : num(value));
  return [
    () => answer({ at: 'column', over: top(ship, filled ? 'A slot is empty' : other ? 'A small change' : c === plan.changes[0] ? undefined : 'Another change for your money'), words: filled ? `Fill the empty ${kindOf(c.type, 1, c.label)} slot for` : `Fit ${better(c)} for`, number: num(o.cost), unit: 'aUEC', rest: `${c.count > 1 ? `${c.count} ` : ''}${bare(c.name, c.type)}, ${counter(o, view)}`, lines: [age(o, { look: 'full' })] }),
    () => main({ words: open.value ? 'Close the steps' : 'Show me the steps', sign: open.value ? 'up' : 'list', key: 'steps', go: () => { open.value = !open.value; view.redraw(); if (open.value) unfolded('how to'); } }),
    () => links([!open.value && { words: 'I have fitted it', sign: 'check', key: 'fitted', go: () => fitted(view, { ship, plan }, c, open) }, { words: 'Other shops', sign: 'shop', key: 'shops', go: (e) => otherShops(view, e.currentTarget, c) }].filter(Boolean)),
    () => !filled && bars({ about: `${NUMBERS[m.key]?.name ?? m.label} before and after`, rows: [{ value: m.stock, number: says(m.stock), words: `${word}now`, tone: 'third' }, { value: m.value, number: says(m.value), words: 'with the new one', tone: 'best' }] }),
    ...below(view, plan),
  ];
}
function fitted(view, { ship, plan }, c, open) { const had = plan.groups.find((g) => g.slots.includes(c.slots[0])); open.forget(); view.stay({ slot: null }); return fit(view, ship, c, had?.fitted ? had.part.id : null); }
/** An empty slot where every part gives one thing and takes another: that is a question of taste, not of strength. */
const choose = (view, { ship, plan }, { hole: g }) => [
  () => answer({ at: 'column', over: top(ship, 'A slot is empty'), words: `Put ${a(kindOf(g.type, 1, g.label))} into the empty slot`, lines: [`${num(g.sold)} in shops fit. Every one gives one thing and takes another.`] }),
  () => main({ words: 'Choose what matters', sign: 'arrow', go: ['parts', { ship: ship.id, slot: g.slots[0] }] }), ...below(view, plan),
];
/** Something is better, but the money is not enough yet. */
function saveUp(view, { ship, plan }) {
  const c = plan.next; const { cost } = c.offer; const missing = cost - (view.me.money ?? 0);
  return [
    () => answer({ at: 'column', over: top(ship, 'Your next change'), words: `Save up for ${better(c)}`, rest: `${bare(c.name, c.type)}, ${num(cost)} aUEC ${counter(c.offer, view)}`, lines: [age(c.offer, { look: 'full' })] }),
    ...reasoned(view, () => main(earn(missing)), () => saving(view, cost, missing)), () => links([comes()]), ...below(view, plan),
  ];
}
const nothing = (view, { ship, plan }) => [
  () => answer({ at: 'column', over: top(ship, 'Your ship'), words: plan.also.length ? 'It has the best parts for your money' : 'It needs nothing from the shops', lines: [`${plan.also.length ? 'Only small things are left to improve.' : 'No part you can pay is better in one thing and worse in none.'}${plan.trade ? ' Some parts trade one thing for another.' : ''}`] }),
  () => main(plan.trade ? { words: 'See the trades', sign: 'swap', go: ['parts', { ship: ship.id, slot: plan.trade.slots[0] }] } : comes()), () => plan.trade && links([comes()]), ...below(view, plan),
];
const keep = (view, { ship }) => { const o = ship.buyPick; return [
  () => answer({ at: 'column', over: top(ship, 'You rent it'), words: 'Rented ships keep the parts they came with', lines: [`So leave it as it is. To change parts you need a ship of your own${o?.price ? `: ${num(o.price)} aUEC in ${short(o)}` : ''}.`] }), () => main(comes()), () => stranger(view),
]; };
const early = (view, { ship }) => [() => answer({ at: 'column', over: top(ship, 'Your ship'), words: `Looking up what your ${ship.name} is fitted with`, lines: ['That takes a few seconds.'] }), () => stranger(view)];
const unlisted = (view, { ship, plan }) => [
  () => (plan.loaded || !plan.error
    ? answer({ at: 'column', over: top(ship, 'Your ship'), words: 'Nobody has listed its parts yet', lines: ['As soon as somebody does, this page says what to change.'] })
    : answer({ at: 'column', over: top(ship, 'Your ship'), words: plan.error === 'offline' ? 'No internet' : 'Its parts could not be looked up', lines: [plan.error === 'offline' ? 'The parts of this ship were never looked up before, so they are not saved here.' : 'The wiki does not answer, and this ship was never looked up before.'] })),
  () => main(plan.loaded || !plan.error ? comes() : { words: 'Try again', sign: 'again', go: () => view.again() }), () => stranger(view),
];

/** The ship from above with all its slots, equal ones as one tile. While the steps are open only the slot they are about. */
function plate({ ship, plan }, change, alone = false) {
  const seen = {};
  const tiles = plan.groups.map((g) => {
    const [x, y] = INSIDE[g.type] ?? OUTSIDE[g.type] ?? [0.3, 0.2]; const nth = seen[g.type] = (seen[g.type] ?? 0) + 1; const one = kindOf(g.type, 1, g.label);
    return { id: g.slots[0], side: OUTSIDE[g.type] ? 'left' : 'right', at: [x * (nth > 1 ? 0.45 : 1), Math.min(0.92, y + (nth - 1) * 0.28)], name: g.count > 1 ? `${num(g.count)} ${kindOf(g.type, g.count, g.label)}` : one[0].toUpperCase() + one.slice(1), part: g.part && bare(g.part.name, g.type), empty: g.empty, gain: !plan.rented && g.best?.gain ? `+${much(g.best.gain)}` : null, lit: change?.slots[0] === g.slots[0], go: ['parts', { ship: ship.id, slot: g.slots[0] }] };
  }).filter((x) => !alone || x.lit).sort((p, q) => p.at[1] - q.at[1]);
  return tiles.length ? slots({ ship: { length: ship.length, width: ship.width }, slots: tiles, about: `The parts of your ${ship.name}` }) : outlines({ ships: [{ id: ship.id, name: ship.name, length: ship.length, width: ship.width }], size: 'head' });
}
const OVER = ' damage a second over a minute'; // the rests of a hot gun counted in, as "over a minute" on the page of the parts
/** What the ship can do with the parts it has now, and what the change adds. */
function whole({ ship, plan }, change, wide) {
  const now = plan.sums; const then = change?.sums ?? now; const most = (...keys) => Math.max(...keys.map((k) => then[k] ?? 0), ...keys.map((k) => now[k] ?? 0));
  const row = (key, name, of, unit = '', long = null) => now[key] != null && { name, have: now[key], of, words: `${num(now[key])}${unit}${then[key] > now[key] ? `, +${num(then[key] - now[key])} with the new one` : ''}`, long: long && `${name}: ${num(now[key])} ${long}`, gain: then[key] > now[key] ? then[key] - now[key] : null };
  const all = [row('guns', 'Guns', most('guns', 'turrets'), OVER, OVER.trim()), row('turrets', 'Turret', most('guns', 'turrets'), OVER, OVER.trim()), row('shield', 'Shield', most('shield'), '', 'damage it soaks up before the hull is hit')].filter(Boolean); if (!all.length && now.missiles == null) return null;
  return card({ title: 'With these parts', size: wide ? 's' : 'm', parts: gauges(all), link: { words: 'All facts', go: ['ships', { id: ship.id, facts: 'all' }] }, side: picture({ name: 'cockpit', plate: now.missiles ? { number: num(now.missiles), words: now.missiles === 1 ? 'missile on board' : 'missiles on board' } : null }) });
}
/** What happens when the ship is lost. */
function lost(view, { ship, plan, timer }, wide) {
  const c = plan.claim ?? ship.facts?.claim; if (!c?.minutes) return null;
  return card({ title: 'If you lose it', size: wide ? 's' : 'fill', number: wholly(c.minutes), unit: 'free',
    parts: timer ? facts([{ sign: 'clock', words: `Ready in ${minutes(timer.left / 60000)}`, go: ['progress', { tab: 'timers' }] }]) : buttons([{ words: 'Start the timer', sign: 'clock', go: () => claiming(view, ship, c) }]),
    link: { words: 'Buy or rent another', go: ['ships', { id: ship.id }] }, side: picture({ name: 'wreck', plate: c.fastMinutes ? { number: wholly(c.fastMinutes), words: `for ${num(c.fastCost)} aUEC` } : null }) });
}
/** Nobody has said which ship it is. */
const nobody = (view, { start }) => ({
  scene: 'hangar', low: true,
  left: askShip(view, 'Say it once. Then this page shows its parts, what to improve and what that costs.'),
  right: [() => start.length > 0 && block({ title: 'Ships many players start with', parts: [outlines({ ships: start, about: 'Ships many players start with', open: null, onpick: (id) => makeMine(view, start.find((s) => s.id === id)) })] })],
});
