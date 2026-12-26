// One guide of the wiki, read like a book: the name of the part is the large line, one page of at most 77 words stands beside the contents, and the next page is one press away. Where one stopped is written down.
import { answer, block, card, day, h, howOld, link, main, note, num, reader, tag } from '../parts/index.mjs';
import { GUIDES, leadOf, near } from './shared-help.mjs';

const WAIT = 400; // ms. What takes longer comes from the wiki, and is said
const START = 'Introduction'; // what stands before the first heading
const nameOf = (p) => p.heading ?? START;
let late = null; // { id, going, got }: the page that is on its way. It is asked for once, and what comes in after the waiting is shown and not asked for again: a wiki that doesn't answer would be asked without end
/** The page, or null as long as it is on its way; then the view asks again by itself. */
async function fetched(view, id) {
  if (late?.id === id && late.got) { const { got } = late; late = null; return got; }
  const mine = late?.id === id ? late : { id, going: view.call('guide', id).catch(() => null), got: null }; let clock = null;
  const got = await Promise.race([mine.going.then((g) => g ?? { parts: [] }), new Promise((done) => { clock = setTimeout(done, WAIT); })]); clearTimeout(clock);
  if (got) { if (late === mine) late = null; return got; }
  if (late !== mine) { late = mine; mine.going.then((g) => { mine.got = g ?? { parts: [] }; if (late === mine) view.again(); }); }
  return null;
}

export const title = (data) => data?.name ?? 'Guide';
export async function load(view) {
  const { on = null, all: whole = null } = view.params; const [all, last, sources] = await Promise.all([view.call('guides'), view.call('reading'), view.call('sources')]); const id = view.params.id ?? view.params.title ?? last?.title ?? null;
  const known = all.find((g) => g.title === id || g.title === `Guide:${id}`); if (!known) return { gone: true, count: all.length };
  const { title: is, name, state, group } = known; near.group = group; const g = await fetched(view, is);
  if (!g) return { id: is, name, group, coming: true };
  if (!g.parts.length) return { id: is, name, group, url: g.url ?? null, failed: true, offline: sources.some((s) => s.offline) };
  const mine = last?.title === is ? last : null; const at = on && mine ? g.parts.findIndex((p) => p.heading === mine.heading) : -1; const [part, piece] = [Number(view.params.part ?? Math.max(0, at)), Number(view.params.piece ?? (at >= 0 ? mine.piece : 0))]; const open = g.parts[part] ? part : 0;
  if (!mine) await view.call('setReading', { title: is, heading: g.parts[0].heading, piece: 0 }); // opened from its card a second time it keeps the place until a page is turned
  return { id: is, name, state, group, url: g.url, edited: g.edited ?? null, outdated: !!g.outdated, saved: g.error ? g.savedAt : null, credit: g.credit, licence: g.licence, parts: g.parts, part: open, piece: g.parts[open].pieces[piece] == null ? 0 : piece, whole: !!whole };
}
export const live = () => true;

export function draw(view, d) {
  const back = { words: 'Back to the guides', sign: 'book', go: ['help', { tab: 'guides', group: d.group }] }; const wiki = () => d.url && link({ words: 'Open on the wiki', out: true, go: d.url }); const scene = leadOf(d.group ?? '')[1] ?? 'endgame';
  if (d.gone) return { scene, about: GUIDES, head: [() => answer({ words: 'No guide is called that', rest: `The ${num(d.count)} guides stand on one page.` })], left: [() => main(back)] };
  if (d.coming) return { scene, about: GUIDES, head: [() => answer({ words: d.name, rest: 'Getting the page from the wiki. It takes a few seconds and is saved then.', live: true })], left: [() => link(back)], cards: [() => card({ parts: reader({ show: 'text', chapters: [], title: false, turns: false }) })] };
  if (d.failed) return { scene, about: GUIDES, head: [() => answer({ over: d.name, words: d.offline ? 'No internet' : "The wiki isn't answering", rest: 'This page could not be loaded. One that you have opened once stays saved.' })], left: [() => main({ words: 'Try again', sign: 'again', go: () => view.again() }), wiki, () => link(back)] };

  const open = d.parts[d.part]; const pages = d.parts.flatMap((p, part) => p.pieces.map((_, piece) => ({ id: `${part}.${piece}`, name: nameOf(p), part, piece }))); const i = pages.findIndex((x) => x.part === d.part && x.piece === d.piece); const [before, next] = [pages[i - 1], pages[i + 1]];
  const read = ({ part, piece = 0 }) => view.call('setReading', { title: d.id, heading: d.parts[part].heading, piece }); const turn = (to) => { read(to); return view.set({ part: to.part, piece: to.piece ?? 0, all: null, on: null }); };
  const jump = (part) => { read({ part }); return view.go(['help', { tab: 'guide', id: d.id, part }]); }; // the contents can stand far below the text: what one picks there begins at the top, and Back leads to where one was
  const chapters = []; for (const [n, p] of d.parts.entries()) { if (!chapters.length || (p.chapter !== chapters.at(-1).id && p.chapter != null && chapters.at(-1).id != null)) chapters.push({ id: p.chapter, name: p.chapter, parts: [] }); const c = chapters.at(-1); c.id ??= p.chapter; c.name ??= p.chapter; c.parts.push({ id: n, name: nameOf(p) }); }
  const credit = ['From the ', link({ words: 'Star Citizen Wiki', out: true, sign: null, go: d.url }), ', ', link({ words: d.licence.name, out: true, sign: null, go: d.licence.url }), ', shortened, layout changed'];
  const text = () => card({ key: 'text', parts: [
    d.saved && note({ sign: 'clock', words: `This is the saved copy from ${howOld(d.saved, 'ago')}.`, line: 'A newer one could not be loaded.' }), d.outdated && note({ sign: 'warn', words: 'The wiki itself says that parts of this may be out of date.' }),
    reader({ show: 'text', key: 'text', title: false, turns: false, all: d.whole, at: `${d.part}.${d.piece}`, chapters: [{ id: 0, name: d.name, parts: pages.map(({ id, name }) => ({ id, name })) }], onpart: (id) => turn(pages.find((x) => x.id === id)), credit, text: d.whole ? d.parts.map((p) => ({ title: p.heading, text: p.pieces })) : open.pieces[d.piece] }),
  ] });
  const changed = () => [d.edited && ['Last changed ', h('time', { hint: day(d.edited, true), ear: `${howOld(d.edited, 'ago')}, on ${day(d.edited, true)}` }, howOld(d.edited, 'ago')), ' '], d.state && tag(d.state)];
  const turns = () => (d.whole ? main({ words: 'One page at a time', sign: 'book', go: () => view.set({ all: null }) }) : next ? main({ words: next.part === d.part ? 'Next page' : `Next: ${next.name}`, sign: 'right', go: () => turn(next) }) : main(back));
  const rest = d.whole ? [] : [() => [before && link({ words: 'One page back', sign: 'left', go: () => turn(before) }), link({ words: 'Show it all', sign: 'list', go: () => view.set({ all: 1 }) })], () => block({ parts: h('p.quiet', changed()) })];
  const contents = d.whole ? [] : [() => reader({ show: 'contents', chapters, at: d.part, onpart: jump })]; const narrow = view.form === 'narrow'; // one column: the text comes before everything that is only about it
  return {
    scene, about: GUIDES, thing: { id: d.id, kind: 'guide', name: d.name },
    head: [() => answer({ over: d.name, words: d.whole ? 'The whole guide' : nameOf(open), rest: d.whole ? changed() : open.pieces.length > 1 && `Page ${num(d.piece + 1)} of ${num(open.pieces.length)}` })],
    left: narrow ? [turns] : [turns, ...rest], third: narrow ? [] : contents,
    [view.form === 'wide' ? 'right' : 'cards']: [text], foot: narrow ? [...contents, ...rest] : [],
  };
}
