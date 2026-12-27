// What the pages about refining, salvage and their gear say in the same way.
import { countedFrom, note, now, short } from '../parts/index.mjs';

/** Ways are counted from where the player was last. Nothing is said while the game tells it, or when nobody knows. */
export function counted(view) {
  const { place, live } = view.me; if (live || !place) return null;
  return note({ sign: 'pin', key: 'counted', words: countedFrom(view.me), buttons: [{ words: 'Somewhere else?', key: 'where', go: (e) => view.ask('place', e.currentTarget) }] });
}

/** On the map of another star system than the one where the player stands: the gate they come out of, else null. */
export const cameBy = (view, map) => { const from = view.me.place?.system; return (from && from !== map.system && map.gates.find((g) => g.to === from)) || null; };

/** What comes off a wreck, each under the name the pages call it. The first one is what a scraper brings. */
export const RMC = 'commodity|recycled material composite';
export const GOODS = [[RMC, 'RMC'], ['commodity|construction materials', 'Construction Materials'], ['commodity|scrap', 'Scrap']];
export const goodName = (id, name = null) => GOODS.find(([x]) => x === id)?.[1] ?? name;

/** The ship whose hold gives the example: the player's own when it can salvage, else the one that the first job is flown with. { name, scu, own } or null. */
export async function salvager(view) {
  const [mine, way] = await Promise.all([view.me.ship ? view.call('ship', view.me.ship.id) : null, view.call('coachWay', 'rented-salvage-ship')]);
  if (mine?.roles.includes('salvage')) return { id: mine.id, name: mine.name, scu: mine.cargo, own: true };
  const rented = way?.ships.length ? await view.call('ship', way.ships[0].id) : null; return rented && { id: rented.id, name: rented.name, scu: rented.cargo, own: false };
}

/** The short steps of a way of the guide as steps() takes them. A box is drawn on its way up into the ship or down out of it, a beam on a hull with the scraper: the other one breaks a rock. A single letter in front is a key. */
export const stepsOf = (list) => list.map(({ draw, way, big, small }) => ({ title: big, line: small?.replace(/^([A-Z])(?=, )/, '[$1]'), draw: draw === 'crate' ? way ?? 'up' : draw === 'beam' && /\bhull\b/i.test(big) ? 'scraper' : draw }));

/** The main button to a place while nobody knows where the player is: no way can be shown then. */
export const onMap = (o) => ({ words: 'Show it on the map', sign: 'globe', go: ['places', { tab: 'map', marks: [o.place], title: short(o), system: o.system }] });

// --- Orders at a refinery: their timer keeps what comes back, { id, scu }, and says in its name where ---
export const isOrder = (t) => /refin/i.test(t.text);
export const orderName = (at, load) => `Refinery order${load ? ` of ${load.scu} SCU ${load.name}` : ''}${at ? ` at ${at}` : ''}`;
export const orderAt = (t) => / at (.+)$/.exec(t.text)?.[1] ?? null;
/** A load with so much more, or less, of one thing. What is gone leaves no row behind. */
export function plus(load, id, scu) { const n = Math.round(((load?.[id] ?? 0) + scu) * 100) / 100; const { [id]: _, ...rest } = load ?? {}; return n > 0 ? { ...rest, [id]: n } : rest; }
/** All that comes out of one order, the most of it first: [{ id, scu }]. */
export const outOf = (load) => (load ? [{ id: load.id, scu: load.scu }, ...(load.more ?? [])] : []);
/** Takes a timer away and answers how to bring it back as it was. An order that still runs takes its load out of the tab Sell. One that is ready has been fetched: the load stays. */
export async function putAway(view, t) {
  const all = t.until > now() ? outOf(t.load) : []; const had = async () => (await view.call('settings')).stripped; const has = all.length ? await had() : null; const gone = all.map(({ id, scu }) => ({ id, scu: Math.min(scu, has?.[id] ?? 0) })).filter((x) => x.scu > 0);
  const keep = async (by) => { const left = gone.reduce((load, x) => plus(load, x.id, by * x.scu), await had()); await view.call('setSettings', { stripped: Object.keys(left).length ? left : null }); };
  await view.call('removeTimer', t.id); if (gone.length) await keep(-1);
  return async () => { await view.call('restoreTimer', t); if (gone.length) await keep(1); };
}
export const MOST = 100000; // SCU a field takes, far more than any ship holds

/** What a way that strips wrecks is flown with: `own` is what the service says of a ship one has ("Your Vulture can do it"), else `offer` is where one rents, and `short` how much money is missing for it. */
export async function flownWith(view, way) {
  const mine = view.me.ship ? await view.call('ship', view.me.ship.id) : null; const own = way.yours?.text ?? (mine?.roles.includes('salvage') ? `Your ${mine.name} can do it` : null);
  const one = [...way.ships, view.me.ship].find((s) => s?.id && (own ? own.includes(s.name) : s.name === way.need.ship)); const s = one ? await view.call('ship', one.id) : null;
  return { own, ship: s && { id: s.id, name: s.name, length: s.length, width: s.width, offer: s.rentPick, short: way.need.short } };
}

/** A second press on "Shown over the game" must not stop what the first one began. */
export const stands = (view) => view.toast('Your next step stands over the game while it runs.');

/** The claim to buy now: the one the service marks, else the lowest level in this star system that is not done yet, whether one can pay it or not. */
export const claimNow = (claims, where) => claims.find((c) => c.next) ?? claims.find((c) => c.level && c.where === where && !c.did) ?? claims.find((c) => c.level && !c.did) ?? claims[0] ?? null;
