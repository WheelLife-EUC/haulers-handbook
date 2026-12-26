// The way on foot inside a station, a city or a depot: from the ship to the kiosk, the cargo area, the refinery and whatever else a job or a guide sends one to.
import { add, card, fold, h, inside as later, kept, link, pick, steps, withKeys } from '../parts/index.mjs';

const MAP = 'Lost? Press F2, then 1, for the map.'; const KEYS = ['F2', '1'];
const way = (name, how, more = []) => steps({ about: `The way to ${name}`, key: `walk ${name}`, names: KEYS, rows: [...how, ...more].map((title) => ({ title })) });
const plan = (view, url) => url && link({ words: 'Floor plan', ear: 'See the floor plan', sign: 'map', key: 'plan', go: () => view.call('openLink', url) });

/** Everything of a place one has to walk to. One spot stands there by itself, of several one picks: the first stands there at once. first: the spot the job on hand needs, so it stands above the others. */
export function inside(view, { name: place, kind, desks = [], spots = [], plan: url }, { first = null } = {}) {
  const led = /^(City|Station)$/.test(kind); const nameOf = (x) => [x.counter, x.inside].filter(Boolean).join(', ');
  const kiosks = desks.filter((x) => x.how || x.photo).slice(0, 4).map((x) => ({ key: `desk ${nameOf(x)}`, name: nameOf(x) || 'the trade kiosk', head: nameOf(x) || 'Trade kiosk', how: x.how, photo: x.photo }));
  const others = spots.map((s) => ({ key: `spot ${s.spot}`, spot: s.spot, name: s.name, head: s.name, how: s.how }));
  const all = [...others.filter((s) => s.spot === first), ...kiosks, ...others.filter((s) => s.spot !== first)]; if (!all.length) return null;
  const [one] = all; const alone = led && all.length === 1 && !!one.how; const several = spots.length > 0 && kiosks.length > 1;
  const about = (x) => [x.how && way(x.name, x.how, alone ? [MAP] : []), x.photo && link({ words: 'Photo', sign: 'picture', key: `photo ${x.name}`, ear: `See a photo of ${x.name}`, go: () => view.call('openLink', x.photo) })].filter(Boolean);
  const named = (x) => (several && x.key.startsWith('desk') ? `${x.head} kiosk` : spots.length && x.key.startsWith('desk') ? 'Trade kiosk' : x.head);
  return card({ title: spots.length ? (all.length === 1 ? `Where the ${one.name.toLowerCase()} is` : 'Where things are') : 'Where the trade kiosk is', key: 'desks', parts: [
    led && !alone && h('p.quiet', { key: 'map of it' }, withKeys('Map: press F2, then 1.', { names: KEYS })),
    ...(all.length === 1 ? about(one) : [chooser(all, named, about)]),
    plan(view, url),
  ].filter(Boolean) });
}

const FEW = 4; // chips at first: more of them at once is a wall of words
/** The spots as chips in a row, and below them the way to the one that is picked. Picking draws only this again, not the page. */
function chooser(all, named, about) {
  const at = kept('spot', all[0].key); const whole = kept('all spots', all.length <= FEW + 1); const box = h('div.spots');
  const draw = later('spots', () => { const now = all.find((x) => x.key === at.value) ?? all[0]; const shown = whole.value ? all : all.slice(0, FEW); return [pick({ about: 'What you look for', key: 'spot', value: now.key, rows: shown.map((x) => ({ value: x.key, words: named(x), sign: 'pin' })), onpick: (key) => { at.value = key; const held = box.contains(document.activeElement); paint(); if (held) box.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true }); } }), shown.length < all.length && link({ words: `Show ${all.length - FEW} more`, sign: 'list', key: 'all spots', go: () => { whole.value = true; paint(); box.querySelectorAll('.chip')[FEW]?.focus({ preventScroll: true }); } }), ...about(now)]; });
  const paint = () => { box.replaceChildren(); add(box, draw()); };
  paint(); return box;
}

/** For the job on hand: how one gets from the ship to where the goods go. foot: what footOf() of the service says. */
export const footOf = (view, foot) => foot && fold({ words: `${foot.name} at ${foot.place}`, key: `foot ${foot.place}`, sign: 'pin' }, () => [way(foot.name, foot.how, [MAP]), plan(view, foot.plan)].filter(Boolean));
/** For a step of a goal: where in the site the thing is. */
export const findFold = (f, step) => fold({ words: `Where to find it: ${f.name}`, look: 'head', set: 'finds', open: step.finds[0] === f, key: `find ${step.id} ${f.name}` }, () => way(f.name, f.how));
