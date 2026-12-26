// The one file that hands out pictures. Nothing else in the window knows where a picture lies or what its file is called.
import { h, s } from './base.mjs';
// --- where they lie ---
import { BALLS, bodyOf, CRATE, GLOBE, LARGE, SCENES as PAINTED } from '../art/index.mjs';
import { drawing, STEPS, THINGS as SOLID } from '../art/draw.mjs';
import { PICTURES as LYING } from './art-models.mjs';
import { PICTURES as UPRIGHT } from '../looks/pictures.mjs';
/** Names of before, and what shows them now. */
const ALSO = { station: 'endgame' };
/** The room each drawing really fills. Those that stand upright belong to the panel over the game too, and their first path is the ground they have there. */
const ROOM = {
  crate: '58 -38 238 244', part: '30 -14 274 200', gun: '22 4 276 154', rifle: '12 12 298 117', ship: '14 0 272 170', armor: '100 4 160 204', job: '110 8 231 192', page: '119 -18 168 228', list: '80 -34 248 278', timer: '14 3 77 90', note: '6 5 92 86',
  missile: '10 -3 99 162', pistol: '5 -3 110 155', knife: '16 -3 87 161', sight: '13 -3 95 134', magazine: '11 -3 99 148', helmet: '1 -3 118 152', torso: '-11 -3 143 155', arm: '32 -3 52 184', legs: '20 -3 80 178', suit: '9 -3 102 220', jacket: '-1 -3 122 149', shirt: '-7 -3 133 143', trousers: '19 -3 82 161', boots: '3 -3 114 148', glove: '18 -3 82 167', cap: '2 -3 116 79', pack: '4 -3 112 159', paint: '10 -3 101 158', food: '3 -3 116 155', pen: '20 -3 82 162', tag: '13 -3 94 153',
};
const paths = (name) => LYING[name]?.paths ?? UPRIGHT[name]?.paths.slice(1);

// --- what the parts and pages ask for ---
/** What a page may give as `scene`, and picture() and lead as their picture. For each the card and the ground behind a page are files of their own. sceneFor() says which one belongs to a place, a world, a job or a kind of work. */
export { sceneFor } from '../art/index.mjs';
export const SCENES = Object.keys(PAINTED);
export const PHOTOS = [...SCENES, ...Object.keys(ALSO)];
const scene = (name) => { if (!PHOTOS.includes(name)) console.warn(`There is no picture "${name}"`); return PAINTED[ALSO[name] ?? name] ?? PAINTED.space; };
/** The address of a picture for a card. wide: the ground behind a page instead, 1420 x 620 and dark at the left. A name nobody knows gives the empty space, and says so. */
export const photo = (name, { wide = false } = {}) => scene(name)[wide ? 'wide' : 'card'];
/** The point of it that must stay in sight where a card is cut slimmer or lower: '62% 27%', for object-position. */
export const focusOf = (name) => scene(name).focus.map((v) => `${v}%`).join(' ');
/** Is there a ball for this planet or moon? */
export const hasBall = (name) => bodyOf(name) != null;
const SIDE = 320; const edge = (body) => (body === 'yela' ? 0 : SIDE * (0.5 - GLOBE) - 3); // a hair of its air stays around the globe, and the whole ring
/** The ball of a planet or moon, by its name in the game: ball('Hurston'), ball('Pyro IV', 32). A plain disc for one that is not painted. */
export function ball(name, size = 48) {
  const body = bodyOf(name); const px = size ?? 48;
  if (body) { const off = edge(body); return s('svg.ball', { width: px, height: px, viewBox: `${off} ${off} ${SIDE - 2 * off} ${SIDE - 2 * off}`, 'aria-hidden': 'true' }, s('image', { href: BALLS[body], width: SIDE, height: SIDE })); }
  return s('svg.ball', { width: px, height: px, viewBox: '0 0 40 40', 'aria-hidden': 'true' }, s('circle', { cx: 20, cy: 20, r: 17, fill: '#0d3a4d', stroke: '#2f7fa3', 'stroke-width': 1.5 }));
}
/** The same worlds as a piece of a larger drawing: the globe stands at x, y with the radius r. */
export function world(name, x, y, r) {
  const body = bodyOf(name); if (!body) { const small = ball(name, r * 2); small.setAttribute('x', x - r); small.setAttribute('y', y - r); return small; }
  const w = r / GLOBE; return s('image', { href: (w > 480 && LARGE[body]) || BALLS[body], x: x - w / 2, y: y - w / 2, width: w, height: w });
}
/** A crate: crate(56) as it stands in a row, crate(56, false) as the dashed outline of one that is missing. */
const EDGES = 'M37 64L198 17M154 148L315 101M142 323L303 276M37 64L25 239M154 148L142 323M315 101L303 276M37 64L154 148M25 239L142 323M198 17L315 101'; // the same crate, its edges only
export const crate = (size = 56, there = true) => (there ? h('img.crate', { src: CRATE, width: size, height: size, alt: '' }) : s('svg.crate.gone', { viewBox: '0 0 340 340', width: size, height: size, 'aria-hidden': 'true' }, s('path', { d: EDGES })));

export const THINGS = [...Object.keys(LYING), ...Object.keys(UPRIGHT).filter((name) => !LYING[name]), ...SOLID];
/** A line drawing of a thing: thing('gun'). It fills the room it is given. One that nobody has drawn shows the crate. */
export function thing(name) {
  if (SOLID.includes(name)) { const el = drawing(name); el.classList.add('drawing'); return el; }
  const as = paths(name) ? name : 'crate'; return s('svg.drawing.shaded', { viewBox: ROOM[as], 'aria-hidden': 'true' }, paths(as).map((d) => s('path', { d })));
}
/** Which drawing shows an entry of the catalog, by its kind and name. The first that fits counts. */
const LOOKS = [
  ['food', /^(Food|Drink)|^Item .*(Bottle|Ration)/], ['turret', /^Turret/], ['miner', /^Mining laser/], ['scraper', /^Salvage head/], ['tool', /Multi-Tool$/], ['tractor', /^Tractor beam|^(Handheld|Hacking) tool|^Gadget/], ['gun', /^Ship gun/], ['bomb', /^Bomb(?! Rack)|Bomb$/], ['rack', /^(Missile|Bomb) rack|Bomb Rack/i], ['missile', /^Missile|Missile$|Torpedo(?! Burrito)/],
  ['power', /^Power plant/], ['cooler', /^Cooler/], ['shield', /^Shield/], ['radar', /^Radar/], ['jump', /^Jump/], ['quantum', /^Quantum/], ['lifesupport', /^Life support/], ['fuel', /^(Fuel|Hydrogen|External fuel)/], ['module', /^Mining module|^Module/], ['part', /^(EMP|Docking|External)|Flight blade|module/i],
  ['ship', /^Ship /], ['pen', /MedGel/], ['magazine', /Magazine|Battery|Canister/], ['crate', /^Cargo|Container|Crate/], ['helmet', /Helmet/], ['pack', /Backpack/], ['suit', /Undersuit|Jumpsuit|Coverall|Flight Suit|Exploration Suit|Hazard Suit/], ['jacket', /Jacket|Coat/], ['torso', /^Torso|Vest|Shirt/], ['glove', /Gloves/], ['arm', /^Arm /], ['boots', /^Footwear|Boots|Shoes/], ['trousers', /^Legwear|Pants/], ['legs', /^Leg /],
  ['pistol', /Pistol/], ['knife', /Knife|Tigersclaw/], ['pen', /^(Consumable|Medical item)|Medical Device/], ['sight', /^Weapon attachment/], ['rifle', /^Personal weapon/],
];
export const thingOf = ({ kind, line = '', what = '', name = '' }) => ({ commodity: 'crate', ship: 'ship', job: 'job', mission: 'job' })[kind] ?? LOOKS.find(([, words]) => words.test(`${line || what} ${name}`))?.[0] ?? 'tag';

/** A drawing of something to do, for numbered steps: doing('fly'), doing('inverter', 3) three times side by side. DOINGS says which there are; an empty ring stands for one nobody knows. */
export const doing = (name, times = 1) => (times > 1 ? Array.from({ length: times }, () => doing(name)) : drawing(DOINGS.includes(name) ? name : null));
export const DOINGS = STEPS;
