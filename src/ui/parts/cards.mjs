// The card of the launcher: words at the left, a hard edge, a picture or something drawn at the right. Owner: builder "words".
import { h, fitted, guarded, heard, press, set, some, uid } from './base.mjs';
import { sign } from './signs.mjs';
import { crate, photo, thing } from './art.mjs';
import { age, facts as factLines, sentence, tag as marked } from './words.mjs';
import { link, small } from './press.mjs';

const list = (x) => (x == null || x === false ? [] : Array.isArray(x) ? x.filter((k) => k != null && k !== false && k !== '') : [x]);
const drawn = (of) => (of === 'crate' ? crate(320) : typeof of === 'string' ? thing(of) : of);
/** Cards beside each other that have their side under their words: the words get one height, so that both sides begin on one line. Css can't do it, a card that asks for its own width takes no rows from outside. */
const evened = (el) => { let was = null;
  const even = () => { const row = [...el.parentElement?.children ?? []].filter((x) => x.matches('.card.as-laid') && Math.abs(x.offsetTop - el.offsetTop) < 2).map((x) => x.querySelector('.words')); for (const x of row) x.style.removeProperty('min-height'); if (row.length < 2 || row.some((x) => x.offsetWidth < x.parentElement.clientWidth)) return; const high = Math.max(...row.map((x) => x.offsetHeight)); for (const x of row) x.style.setProperty('min-height', `${high}px`); };
  new ResizeObserver(() => { const now = el.clientWidth; if (now && now !== was) { was = now; requestAnimationFrame(even); } }).observe(el); return el; }; // a frame later: by then the letters have found their size
/**
 * A card. Everything in it is optional and comes in this order: title, tag, number + unit (40 px, smaller where a long one finds no room) or says (28 px), line (the first of several stands in white, the others are quiet), facts, parts, link at the foot.
 * facts: rows of facts() ({ sign, words, tone, go }). side: what fills the right part: picture({…}), a map, a trip, a drawing (a name of THINGS, thing(…), doing(…)) in the middle of it, or a list of parts, which then get a ground and air; sideTitle its heading. Without a side it is one sheet.
 * size: 's' 284 (a short answer), 'm' 344, 'l' 444 (two to a page), 'fill' takes what is left of the column, null as high as what is in it. rise: a crate or a thing that stands out over the upper edge.
 * go makes the title lead on, with door: true the whole card is that one press, and its title 28 px. here: one of several places, and the player is at this one: its edge is lit and its tag says so.
 * key and ear name it (the key of a door belongs to its press, so `cursor` finds it), `age` stands at the end of the line.
 */
export function card({ title = null, tag = null, number = null, unit = null, says = null, line = null, age: old = null, facts = null, parts = [], link: to = null, side = null, sideTitle = null, size = null, rise = null, go = null, door = false, here = false, level = 2, key = null, ear = null, only, not } = {}) {
  const tags = here && !list(tag).length ? [marked('You are here', { sign: 'pin' })] : list(tag); const links = list(to).map((x) => (x instanceof Node ? x : link(x))); const behind = door && go && some(line) ? uid('line') : null; // a door is heard with what lies behind it
  const words = h('div.words',
    (some(title) || tags.length > 0) && h(`h${level}.t22`, go ? press('.title', { go, key: door ? key ?? heard(title) : null, 'aria-describedby': behind }, title) : title, tags.map((t) => [' ', t])),
    some(number) && h('p.big', fitted(h('b', number), [40, 28], 2), some(unit) && [' ', h('small', unit)]), some(says) && h('p.says', sentence(says)),
    list(line).filter((x) => some(x)).map((l, i, all) => (l instanceof HTMLElement && l.localName === 'p' ? l : i === all.length - 1 && old != null ? h('p.aged', { id: i ? null : behind }, h('span', sentence(l)), ' ', old instanceof Node ? old : age(old)) : h('p', { class: i ? 'quiet' : null, id: i ? null : behind }, sentence(l)))), !some(line) && old != null && h('p.aged', old instanceof Node ? old : age(old)),
    list(facts).length > 0 && (list(facts)[0] instanceof Node ? facts : factLines(facts)), parts, links.length > 0 && h('div.links', links));
  const right = typeof side === 'string' ? [drawn(side)] : list(side); if (right.length === 1 && !some(sideTitle) && right[0].matches?.('svg, .crate')) right[0] = h('span.drawn-side.fills', right[0]); // a drawing by itself never makes the card higher
  const filled = right.length === 1 && !!right[0].classList?.contains('fills');
  const made = h('article.card', { class: [size ? `size-${size}` : '', right.length ? (filled ? '' : 'as-laid') : 'plain', door && go ? 'as-door' : '', here ? 'here' : ''].join(' '), key: door && go ? null : key, ear, only, not },
    h('div.sheet', words, right.length > 0 && h('div.side', { class: filled ? 'filled' : 'laid' }, some(sideTitle) && h(`h${level}.t22`, sideTitle), right)),
    rise && (rise === 'crate' ? h('span.rise', crate(164)) : h('span.rise', rise)));
  return right.length && !filled ? evened(made) : made;
}
/**
 * A picture that fills the side of a card, or stands alone with a height of its own. name: one of art.PHOTOS, or url: a picture of the wiki; credit: { words: 'starcitizen.tools, CC BY-SA 4.0', go } is asked of every picture that is not ours.
 * plate: { number, words } or a list of them: a dark field at the lower left with what counts. dim: darker, when a card has a number of its own. at: which piece of it shows, '38% 50%', slim: which in a narrow card. larger: true opens it large.
 * url: a very long or upright one, a gun, a suit of armor, that would lose a third of itself is shown whole, and all of them stand a little darker, since some are cut out on white. A picture of the player himself (blob:) stays as it is.
 * dark: 85 lays the ground of the window over it with so many percent, as behind the pages. Without a picture there is nothing.
 * instead: an element, or a function that makes one (outlines(…), 'helmet'): what stands there when the picture does not come. Its credit and "Larger" go with it.
 */
export function picture({ name = null, url = null, alt = '', credit = null, plate = null, dim = false, dark = null, at = null, slim = null, larger = false, high = null, instead = null, only, not } = {}) {
  const other = () => { const it = typeof instead === 'function' ? guarded(instead) : drawn(instead); return some(it) ? h('span.drawn-side', it) : null; }; const plates = list(plate).map((p) => h('p.plate', some(p.number) && [h('b', p.number), ' '], p.words));
  const src = url ?? (name ? photo(name) : null); const web = !!url && !String(url).startsWith('blob:'); const frame = (behind, front) => h('figure.photo.fills', { class: [dim ? 'dim' : '', web ? 'far' : ''].join(' '), only, not, style: high ? { height: `${high}px` } : null }, behind, plates, front);
  if (!src) return some(instead) ? frame(other()) : null; const img = h('img', { src, alt, loading: 'lazy', style: { '--at': at, '--slim': slim } });
  const el = frame([img, dark > 0 && h('i.cover', { style: { opacity: Math.min(100, dark) / 100 } })], [
    credit && h('figcaption', 'Picture: ', credit.go ? link({ words: credit.words, sign: null, out: true, go: credit.go }) : credit.words ?? credit),
    larger && h('button.sign-button.larger', { type: 'button', ear: 'Larger', onclick: (e) => small({ at: e.currentTarget, ear: alt || 'Picture', wide: true, content: h('img.whole', { src, alt }) }) }, sign('full'))]);
  if (web) { const fit = () => { const [box, pic] = [el.clientWidth / el.clientHeight, img.naturalWidth / img.naturalHeight]; if (box > 0 && pic > 0) el.classList.toggle('all', (pic > 2.5 || pic < 0.9) && Math.min(box / pic, pic / box) < 2 / 3); }; img.addEventListener('load', fit); new ResizeObserver(fit).observe(el); } // a photo of a place is never so long or so tall, and may be cut
  img.addEventListener('error', () => { el.classList.remove('far', 'all'); set(el, other() ?? h('span.gone.quiet', 'No picture here.'), plates); });
  return el;
}
/**
 * One thing by itself, large, right on the scene in the room of the map: its line drawing and beside it two or three numbers, whatever else belongs to it (parts) and links. Without any of these the drawing stands in the middle. Not there in the narrow form.
 * picture: a name of THINGS or an element. numbers: [{ number: '40%', words: 'less damage' }].
 */
export function thingShown({ picture: of, numbers = [], parts = [], link: to = null, ear = null, only, not } = {}) {
  const beside = [list(numbers).filter((n) => some([n.number, n.words])).map((n) => h('p', some(n.number) && h('b', n.number, ' '), some(n.words) && h('span.quiet', n.words))), list(parts), list(to).length > 0 && h('div.links', list(to).map((x) => (x instanceof Node ? x : link(x))))].flat();
  return h('figure.thing-shown', { ear, only, not, class: beside.some(Boolean) ? '' : 'alone' }, h('span.seat', drawn(of)), beside.some(Boolean) && h('div.beside', beside));
}
