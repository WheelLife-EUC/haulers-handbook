// Shows one example page in the frame (gallery.html#home) or the samples of one parts file (gallery.html#parts-numbers, one sample alone: #parts-numbers/3, some: #parts-numbers/3,20-31). shot.sh takes the picture.
import { doors, h, hints, setNow, form, onForm } from '../../src/ui/parts/index.mjs';
import { bar } from '../../src/ui/frame/bar.mjs';
import { guide } from '../../src/ui/frame/guide.mjs';
import { me } from '../../src/ui/frame/me.mjs';
import { change, drawn, stays, viewOf } from '../../src/ui/frame/page.mjs';
import { search } from '../../src/ui/frame/search.mjs';
import { scene, shell } from '../../src/ui/frame/shell.mjs';
import { seat } from '../../src/ui/frame/doors.mjs';
import * as check from './check.mjs';
import { NOW, you } from './pages/data.mjs';

setNow(NOW); window.check = check; hints();
doors.explains = (word) => ({ SCU: 'Standard cargo unit. One SCU is a cube with sides of 1.25 meters.', aUEC: 'The money of the game while it is still in the making.' })[word] ?? null;
const name = location.hash.slice(1) || 'home'; const [file, part] = name.split('/');
const asked = (n) => !part || part.split(',').some((p) => { const [least, most = least] = p.split('-').map(Number); return n >= least && n <= most; });

if (file.startsWith('parts-') || file.startsWith('frame-')) {
  const { show } = await import(`./parts/${file.replace(/^parts-/, '')}.mjs`); const all = show(); if (!all.some((x, i) => asked(i + 1))) throw new Error(`${file} has ${all.length} samples, none of them is ${part}`);
  document.body.append(h('div.under', h('main.gallery', h('h1', file), all.map(([title, draw, width], i) => asked(i + 1) && h('section.sample-of', h('h2', `${i + 1}  ${title}`), h('div', { class: width ? `w${width}` : '' }, typeof draw === 'function' ? draw() : draw))))));
} else {
  const page = await import(`./pages/${file}.mjs`); const params = page.params ?? {}; const hung = { ...seat(page.screen ?? file, params), ...page.hung }; const { under, put } = shell(); const memory = new Map(); const known = { ship: you.ship, money: you.money, place: you.place, crime: you.crime, ...page.me };
  put('bar', bar({ area: hung.area, open: (id) => doors.go([id, {}]), brief: innerWidth < 1200, lamp: { tone: 'good', words: 'Connected to the game', short: 'Connected', press: () => {} }, win: { less() {}, full() {}, close() {} } }));
  put('search', search(page.typed ?? {})); put('me', me({ place: known.place, money: known.money == null ? null : { sum: known.money }, ship: known.ship, crime: known.crime, open: (fact) => doors.ask(fact) })); put('guide', guide({ on: !!page.guided, step: 14, of: 50, open: () => doors.go(['guide', {}]), turn() {} }));
  const data = await page.load?.({ params }); let first = true;
  const again = () => { const view = viewOf({ screen: file, params, me: known, settings: {}, guided: !!page.guided, frame: { ...doors, again, redraw: again, stay: (patch) => Object.assign(params, patch), set(patch) { Object.assign(params, patch); again(); } } }); const now = drawn(page, view, data, { memory, hung, again }); document.title = now.title; put('scene', scene(now.scene, { long: now.long })); change(under, now.el, { fresh: first }); first = false; };
  again(); onForm(again); stays(under);
}
document.documentElement.dataset.form = form();
