// Every picture art.mjs hands out, by the name a page asks for it.
import { ball, crate, doing, DOINGS, focusOf, h, photo, PHOTOS, s, sceneFor, thing, THINGS, world } from '../../../src/ui/parts/index.mjs';

const wall = (across, list) => h('div', { style: { display: 'grid', 'grid-template-columns': `repeat(${across}, minmax(0, 1fr))`, gap: '20px 12px' } }, list); const one = (name, el) => h('span', { style: { display: 'grid', 'justify-items': 'center', gap: '4px' } }, el, h('small.quiet', name));
const fits = (el, width, height) => { el.setAttribute('width', width); el.setAttribute('height', height); return el; };
const BODIES = ['Hurston', 'Arial', 'Aberdeen', 'Magda', 'Ita', 'Crusader', 'Cellin', 'Daymar', 'Yela', 'ArcCorp', 'Lyria', 'Wala', 'microTech', 'Calliope', 'Clio', 'Euterpe', 'Pyro I', 'Pyro II', 'Pyro III', 'Pyro IV', 'Pyro V', 'Pyro VI', 'Ignis', 'Monox', 'Bloom', 'Levski', 'nobody knows it'];
export const show = () => [
  ['scenes and photos', () => wall(4, PHOTOS.map((name) => one(name, h('img', { src: photo(name), alt: '', style: { width: '100%', height: '150px', 'object-fit': 'cover', 'object-position': focusOf(name) } }))))],
  ['the same, wide', () => wall(4, PHOTOS.map((name) => one(name, h('img', { src: photo(name, { wide: true }), alt: '', style: { width: '100%' } }))))],
  ['balls', () => wall(9, BODIES.map((name) => one(name, ball(name, 56))))],
  ['world: a ball inside a drawing', () => s('svg', { viewBox: '0 0 792 200', width: 792, height: 200 }, world('Pyro IV', 120, 100, 60), world('Pyro V', 420, 100, 90), world('Hurston', 680, 100, 50))],
  ['crate', () => h('div.buttons', crate(56), crate(56, false), crate(40), crate(164))],
  ['things', () => wall(8, THINGS.map((name) => one(name, fits(thing(name), 96, 72))))],
  ['things in a small seat', () => wall(12, THINGS.map((name) => one(name, h('span.portrait', { style: { display: 'block', width: '56px', height: '48px' } }, fits(thing(name), 56, 48)))))],
  ['doings', () => wall(6, DOINGS.map((name) => one(name, fits(doing(name), 144, 90))))],
  ['which scene belongs to it', () => wall(4, [{ place: 'Lorville' }, { place: 'Area18' }, { place: 'Pyro Gateway' }, { kind: 'Outpost' }, { job: 'Salvage' }, { system: 'Pyro' }, { body: 'Daymar' }, null].map((about) => one(`${JSON.stringify(about)}: ${sceneFor(about)}`, h('img', { src: photo(sceneFor(about)), alt: '', style: { width: '100%' } }))))],
];
