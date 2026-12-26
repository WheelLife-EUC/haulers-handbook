// Samples of the line about the player: known, asked for, on the way, wanted, old, and the longest names in the least room.
import { h, setNow } from '../../../src/ui/parts/index.mjs';
import { me } from '../../../src/ui/frame/me.mjs';

const MIN = 60000; const HOUR = 60 * MIN; const T = 1798099373644; const open = () => {};
/** What app.mjs hands over, by what it is an example of. */
export const LINES = [
  ['all known, the game says it', { place: { short: 'Area 18' }, money: { sum: 214500 }, ship: { name: 'Cutlass Black', scu: 46 }, crime: { level: 0 } }],
  ['nothing known', {}],
  ['on the way, with cargo, wanted', { place: { to: 'Port Tressler', arrives: T + 2.4 * MIN }, money: { sum: 950 }, ship: { name: 'Cutlass Black', free: 30, scu: 46 }, crime: { level: 2 } }],
  ['near a moon, a ship without cargo space', { place: { near: true, short: 'Daymar' }, money: { sum: 1234567 }, ship: { name: 'Gladius', scu: 0 }, crime: { level: 0 } }],
  ['a ship nobody has measured', { place: { short: 'Orison' }, money: { sum: 0 }, ship: { name: 'Prototype X' }, crime: { level: 5 } }],
  ['a ship whose module nobody has said', { place: { short: 'Area 18' }, money: { sum: 214500 }, ship: { name: 'Galaxy', scu: 64, asks: true }, crime: { level: 0 } }],
  ['no ship yet', { place: { short: 'Lorville' }, money: { sum: 20000 }, ship: { none: true }, crime: { level: 0 } }],
  ['the game is gone, all of it equally old', { place: { short: 'Area 18', at: T - 10 * HOUR }, money: { sum: 214500, at: T - 10 * HOUR }, ship: { name: 'Cutlass Black', scu: 46, at: T - 10 * HOUR }, crime: { level: 0, at: T - 10 * HOUR } }],
  ['the game is gone, the ages differ', { place: { short: 'Area 18', at: T - 10 * HOUR }, money: { sum: 214500 }, ship: { name: 'Cutlass Black', scu: 46 }, crime: { level: 1, at: T - 3 * 24 * HOUR } }],
  ['the longest names', { place: { near: true, short: 'ArcCorp Mining Area 141' }, money: { sum: 1234567890 }, ship: { name: 'Constellation Phoenix Emerald', free: 1234 }, crime: { level: 3 } }],
  ['the longest names, old', { place: { to: "People's Service Station Alpha", arrives: T + 83 * MIN, at: T - 26 * HOUR }, money: { sum: 987654321, at: T - 40 * 24 * HOUR }, ship: { name: 'Mercury Star Runner Best In Show', scu: 114 }, crime: { level: 4, at: T - 26 * HOUR } }],
];
export const show = () => { setNow(T); return LINES.flatMap(([title, what]) => [[title, () => h('div', { style: { position: 'relative', 'z-index': 0 } }, me({ ...what, open })), 792], [`${title}: 502 px`, () => h('div', { style: { position: 'relative', 'z-index': 0, width: '502px' } }, me({ ...what, open }))]]); };
