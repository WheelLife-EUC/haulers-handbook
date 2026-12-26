// What is it worth: nothing is named yet. The field at the top asks for the name; below stands what one wants without typing: the own things, and the few finds that are worth a slot.
import { and, answer, bars, block, button, buttons, card, empty, fold, h, link, main, note, num, rows, ownKeys, sceneFor, UNKNOWN, withKeys } from '../parts/index.mjs';
import { at, findRow, finds, held, homely, onlyHere, plainSystem, reach } from './shared-sell-thing.mjs';
import { goods } from './shared-sell-run.mjs';

export const title = 'What is it worth?';

export async function load(view) {
  const list = held(view); const [{ rows: all, own }, cargo, sums, things] = await Promise.all([finds(view), view.call('cargo', reach(view)), view.call('worthOf', list, reach(view)), Promise.all(list.map(({ id }) => view.call('entry', id)))]);
  const loot = all.filter((x) => x.lootable && x.band);
  return { gear: all.filter((x) => x.band).length, cargo: homely(cargo ?? [], (x) => [x.sell, x.buy]).rows.length, loot: loot.length, bands: ['keep', 'slot', 'leave'].map((band) => [band, loot.filter((x) => x.band === band).length]), best: loot.slice(0, 5), only: own ?? sums.find((x) => x.guided)?.guided ?? null,
    mine: list.map((x, i) => things[i] && { ...x, name: things[i].name, kind: things[i].kind, what: things[i].what, sum: sums[i].sum, why: sums[i].why, least: sums[i].least, updatedAt: sums[i].updatedAt }).filter(Boolean).sort((a, b) => (b.sum ?? -1) - (a.sum ?? -1)), keys: view.settings.keys?.scan ?? null, late: view.missing('gear') || view.missing('cargo') };
}

const BAND = { keep: 'for 10,000 or more', slot: 'for 1,000 or more', leave: 'for less' };
const list = (band) => ['sell', { tab: 'worth', list: 'gear', ...(band && { band }) }];

/** Why a thing on the list brings nothing now. */
const WHY = { full: () => UNKNOWN.full, old: () => 'Only old reports', room: () => 'No place has room for it now', boxes: ({ least }) => `Sells only in boxes of ${num(least)} SCU or more` };
/** What lies in the own hold and backpack, the dearest first. */
function mine(view, { mine: all }) {
  if (!all.length) return null; const most = view.form === 'tall' ? 5 : 3; const go = ['sell', { tab: 'have' }];
  const what = () => [rows({ about: 'What I have', key: 'mine', rows: all.slice(0, most).map((x) => ({ id: x.id, go: at(x.id), name: goods(x), number: x.sum == null ? null : num(x.sum), line: x.sum == null ? WHY[x.why]?.(x) ?? UNKNOWN.sell : null, age: x.sum == null ? null : x.updatedAt })) }), buttons([{ words: all.length > 1 ? 'Sell all of it' : 'Sell it', sign: 'trade', go }, all.length > most && link({ words: `${num(all.length - most)} more`, go })])];
  return view.form === 'narrow' ? fold({ words: 'What I have', count: all.length, gist: and(all.map((x) => x.name), { most: 2 }), key: 'mine' }, what) : block({ title: 'What I have', key: 'what I have', parts: what() });
}
/** The answer for whoever stands before a full backpack: how many kinds are worth a slot, and which those are. */
function loot(view, { late, loot: count, bands, best, gear, cargo }) {
  if (!count) return late && empty({ at: 'card', level: 2, words: late === 'coming' ? 'The prices are on their way' : 'The prices could not be loaded', line: late === 'coming' ? 'They come in by themselves, this page fills in then.' : 'Check that this PC is online, then try again.', main: late === 'never' && button({ words: 'Try again', sign: 'again', go: () => view.call('refresh') }) });
  return card({ title: 'Backpack full?', key: 'loot', size: 'l', go: list(), line: `${num(count)} kinds of loot sell at shops`, parts: [bars({ about: 'What the kinds of loot bring', key: 'bands', rows: bands.map(([band, n]) => ({ id: band, value: n, number: num(n), words: BAND[band], tone: band === 'keep' ? 'best' : band === 'leave' ? 'third' : 'plain', go: list(band) })) })],
    link: [{ words: 'All gear that shops buy', count: gear, go: list() }, { words: 'All cargo', count: cargo, go: ['sell', { tab: 'worth', list: 'cargo' }] }], sideTitle: 'Loot worth the room', side: rows({ about: 'Loot worth the room', key: 'best', rows: best.map((x) => findRow(view, x, best[0].price, plainSystem(view, best.map((b) => b.system)))) }) });
}

const THINGS = ['commodity', 'item', 'gear']; // of what was looked at last, a ship or a job has no worth
export function draw(view, d) {
  const stranger = !view.me.ship && view.me.money == null && !d.mine.length; const looked = view.lately().filter((x) => THINGS.includes(x.kind)).slice(0, 5);
  return {
    scene: sceneFor({ page: 'sell-worth' }), low: true, typing: 'search', // the page asks for a name: whoever just types writes it into the field at the top
    head: [() => answer({ words: 'What do you have there?', rest: 'Type its name at the top, part of it is enough.' })],
    left: [
      () => main({ sign: 'search', words: 'Look it up', go: () => view.search('') }),
      () => d.keys && h('p', withKeys(`In the game, point at it and press ${ownKeys(d.keys, { caps: true })}.`)),
      () => stranger && note({ sign: 'info', key: 'money', words: 'aUEC is the money in the game.', line: 'SCU is the size of a cargo box: 1 SCU is about 1.25 meters wide, deep and high.' }),
      () => looked.length > 0 && block({ title: 'Looked at last', parts: buttons(looked.map((x) => ({ kind: 'small', words: x.name, go: at(x.id) }))) }),
      () => mine(view, d),
    ],
    right: [() => loot(view, d), () => onlyHere(view, d.only)],
  };
}
