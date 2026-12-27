// Where things are: the star map, the way between places, what lies on one point. Owner: builder "map".
import { h, s, press, sized, set, some, heard, walk, wide, form } from './base.mjs';
import { way, flight, howOld, fresh, and, num, plural } from './say.mjs';
import { sign } from './signs.mjs';
import { ball, hasBall, photo, world } from './art.mjs';
import { dot, system as mark } from './words.mjs';
import { rows } from './rows.mjs';
import { link, small } from './press.mjs';
import { chart, seats, edge, route, PAGE, BESIDE } from './seats.mjs';

const list = (x) => (x == null || x === false ? [] : Array.isArray(x) ? x.filter((k) => k != null && k !== false && k !== '') : [x]);
let ids = 0; const ROOM = new Map(); const PAST = new Map();

// --- The star map ---
const idOf = (o) => o.id ?? o.name;
/** A gate says which system it leads to; the one it stands in is the map: "Pyro Gateway" for "Pyro Gateway (Stanton)". */
const leads = (gate) => String(gate.to ?? /^(\w+) Gateway/.exec(heard(gate.name))?.[1] ?? '').toLowerCase();
const local = (words) => (typeof words === 'string' ? words.replace(/(Gateway) \([A-Z][a-z]+\)/g, '$1') : words);
/** What the words of a mark say beyond its name: "3 min" out of "ARC-L4, 3 min". */
const beyond = (o) => { const [words, name] = [local(heard(o.words)), local(heard(o.name))]; return !name || words === name ? '' : words.startsWith(`${name}, `) ? words.slice(name.length + 2) : words; };
const heardOf = (o) => { const more = beyond(o); const name = local(heard(o.name ?? o.words)); const tells = /\b(here|you)\b/.test(o.name == null ? name : more); /* a mark with words and no name is called by its words */ return o.ear ?? heard([!more || !more.includes(name) ? name : null, o.number, o.count != null && plural(o.count, 'place'), more || (tells ? null : way(o)), o.here && !tells && 'you are here', o.updatedAt != null && howOld(o.updatedAt)].filter(some).join(', ')); };
/** A long name in as few lines as fit into most px, cut where they come out alike. */
function folds(words, size, most, weight = 400) {
  const all = heard(words).split(' '); const fill = (room) => all.reduce((lines, word) => { const now = lines.length ? `${lines.at(-1)} ${word}` : word; if (lines.length && wide(now, size, weight) <= room) lines[lines.length - 1] = now; else lines.push(word); return lines; }, []);
  let best = fill(most); if (best.length > 1) for (let room = most - 4; room > 0; room -= 4) { const now = fill(room); if (now.length > best.length) break; best = now; } return best;
}
const small14 = (words) => ['small', words, 14, 20]; const places = (n) => small14(plural(n, 'place'));
/** What lies on a point: lit are the places there, self is the mark that is the planet itself, by its name, and no place of it. */
const there = (p) => { const self = p.world && p.all.find((x) => x.o.name === p.world.name); return { self, lit: p.all.filter((x) => !x.o.dim && x !== self) }; };
/** The lines beside a mark, in full and then shorter and shorter: [[kind, words, letters, high, weight], …]. None for a mark that tells its name on hover and focus only. */
function linesOf(p, { names, crowd }) {
  const { face: o, best, here, world: planet, gate } = p; const firm = best || here || p.second || p.open; if (crowd && !firm && !some(o.number)) return [];
  const { self, lit } = there(p); const own = self?.o === o; if (planet && !best && !here && !some(o.number) && !(some(o.words) && (own || lit.length === 1))) { const name = names ? ['strong', planet.name, 16, 24, 600] : ['em', planet.name, 14, 20]; return lit.length ? [[name, places(lit.length)], [name]] : [[name]]; }
  const wordsOf = (x) => local(x.o.words ?? (x.gate || some(x.o.number) || (names && !x.o.dim) ? x.o.name : null)); const words = wordsOf(p.all[0]); if (!some(o.number) && !some(words)) return [];
  const [size, high, most] = best ? [16, 24, 250] : [14, 20, 200]; const said = (x, wide14 = most) => (some(x) ? folds(x, size, wide14).map((line) => ['em', line, size, high]) : []); const number = some(o.number) && ['b', o.number, best ? 40 : 20, best ? 44 : 24, 600];
  const me = here && !o.here ? p.all.find((x) => x.o.here) : null; const rest = own ? 0 : lit.length - 1 - (me && me !== self ? 1 : 0); const more = rest > 0 && small14(`and ${num(rest)} more`);
  if (!firm && !number) { const two = rest === 1 && lit.map(wordsOf).filter(some); return [two?.length === 2 && two.flatMap((x) => said(x)), [...said(words), more].filter(Boolean), said(words, 90)].filter(Boolean); }
  const also = me && small14(me.o.words ?? 'you are here');
  // where that finds no room the age goes, then what follows the name gets a line of its own, then it goes too, and a long name takes more lines: the name itself always stands with its number, whose large letters get smaller for it, and at last without it
  const name = local(heard(o.name)); const tail = some(name) && heard(words).startsWith(`${name}, `) ? heard(words).slice(name.length + 2) : ''; const bare = tail ? name : heard(words);
  const all = [[number, ...said(words), o.updatedAt != null && !fresh(o.updatedAt) && small14(howOld(o.updatedAt, 'said')), also, more], [number, ...said(words), also], tail && [number, ...said(bare), small14(tail)], [number, ...said(bare)], [number, ...said(bare, 90)], ...(best && number ? [[28, 32], [20, 24]].map(([letters, line]) => [['b', o.number, letters, line, 600], ...said(bare, 160)]) : []), firm && number && some(bare) && said(bare)].filter(Boolean).map((x) => x.filter(Boolean));
  return all.filter((x, i) => !i || measure(o, x).join() !== measure(o, all[i - 1]).join());
}
/** A price says how old it is: where no line does, the dot beside its number, full for a new one, a ring for an older one. */
const dotted = (o, lines) => o.updatedAt != null && (fresh(o.updatedAt) || !lines.some(([, words]) => words === howOld(o.updatedAt)));
/** How much room these lines take, with the air around them: [wide, high]. */
const measure = (o, lines) => [25 + Math.ceil(Math.max(...lines.map(([kind, words, size, , weight = 400]) => wide(heard(words), size, weight) + (kind !== 'b' ? 0 : (dotted(o, lines) ? (size > 20 ? 20 : 18) : 0) + (o.count != null ? 8 + wide(plural(o.count, 'place'), 14) : 0))))), 14 + lines.reduce((sum, x) => sum + x[3], 0)];
const SEAT = { left: 'as-left', below: 'as-middle', above: 'as-middle' };
const circle = ([x, y], d) => ({ left: `${x - d / 2}px`, top: `${y - d / 2}px`, width: `${d}px`, height: `${d}px` });
/** The words of a mark on their seat; from: where the mark stands in the element they are put into. */
const says = (o, seat, lines, from) => h('span.spot-says', { class: SEAT[seat.side], style: { left: `${from[0] + seat.left}px`, top: `${from[1] + seat.top}px` } }, lines.map(([kind, words, size]) => h(kind, { class: kind !== 'b' || !o.best ? null : { 28: 'as-less', 20: 'as-least' }[size] }, words, kind === 'b' && [dotted(o, lines) && dot(o.updatedAt), o.count != null && [' ', h('small', plural(o.count, 'place'))]])));

/**
 * A star system from above at a slant, true to scale (the planets are not), the star in the middle, its left edge fading into the column of the answer. It is drawn for the room it has: as large as on the chosen page while everything lies inside, else so much smaller that every mark does.
 * planets: [{ name, x, y }] and marks with x and y in the same unit, as the service gives them (starMap(system)).
 * A mark: { id, name, x, y, number: '12,000', words: 'ARC-L4, 3 min', updatedAt, minutes, jumps, best, here, second, dim, count, seat, go, off, ear }. best is large with a ring, here gets the ring of the player, second a filled dot, dim is gray and says nothing by itself;
 * a number without words stands with the name; a mark with neither, or without a free place for them, is a small ring that tells its name on hover and focus. seat: 'right', 'below', 'under', 'left', 'above' is tried first; without it the map finds a free place by itself.
 * What lies on one point, or on one planet with its moons, is one mark with its count: a press opens the list.
 * trip: true draws the dotted way from here to the best one, { from, to } between two ids, or a list of ids in the order one flies, the first way blue. others: [{ system, words, go }] what is in other star systems. gates: [{ id, name, x, y, to, words, number, go }], as the service gives them; one with the id of a mark is that mark.
 * legend: { mark: 'ring', words } or words. open: the id of the mark, or the name of the planet, that is opened. onpick(id) for marks without go; then every mark says its name.
 * high: how many px it is high at 792 px of width, in the tall form only, where nothing stands below it.
 * Narrower than 600 px, with more than eight marks and none to choose, a mark without a number, that is not the best, the second, the opened or the player's own, tells its words on hover and focus only.
 */
export function starMap({ about, planets, marks = [], trip: line = false, others = [], gates = [], legend = null, open = null, onpick = null, high = null, key = 'map', only, not } = {}) {
  const id = `m${++ids}`; const [worlds, all, ways, far] = [list(planets), list(marks), list(gates), list(others)]; const names = !!onpick; if (!worlds.length && !all.length) return null;
  const sky = h('div.sky', { style: high > PAGE.h ? { '--high': Number(high) } : null }); const foot = h('div.map-foot', { hidden: true }); const box = h('section.map', { key, only, not, ear: about }, sky, foot); let was = '';
  const size = (w) => [w, (w * (high > PAGE.h && form() === 'tall' ? Number(high) : PAGE.h)) / PAGE.w];
  /** How far the page, or the card it stands in, goes on beside the map: there it is cut off. */
  const past = () => { const on = sky.isConnected && sky.closest('.card, main'); if (!on) return PAST.get(key) ?? [...BESIDE, 22]; const [a, b] = [sky.getBoundingClientRect(), on.getBoundingClientRect()]; const now = [a.left - b.left, b.right - a.right].map((x) => Math.max(0, Math.round(x))); now.push(form() === 'wide' && sky.closest('.columns.three') ? 42 : 22); // in the wide form the cards stand further below it (map.css), as on the chosen page
    PAST.set(key, now); return now; };
  const goOf = (o) => o.go ?? (onpick ? () => onpick(idOf(o)) : null);

  /** What lies on one point, as a list. */
  const opened = (p) => (e) => {
    const title = p.world?.name ?? `${plural(p.all.length, 'place')} close together`;
    const pop = small({ at: e.currentTarget, title, content: () => rows({ about: title, key: `${key} at ${title}`, first: 8, rows: p.all.map(({ o }) => { const go = goOf(o); return { id: idOf(o), name: local(heard(o.name ?? o.words)), line: beyond(o) || (o.here ? 'you are here' : null), number: some(o.number) ? o.number : o.here ? null : flight(o), age: o.updatedAt, here: o.here, off: o.off, go: typeof go === 'function' ? () => { pop.close(); return go(); } : go }; }) }) });
  };
  const spot = (p, seat, lines) => {
    const { face: o } = p; const many = p.all.length > 1; const { lit } = there(p); const name = p.world?.name ?? local(heard(o.name ?? o.words)); const d = Math.max(36, p.ball ? p.ball.r * 2 : p.r * 2 + 4);
    const ear = many ? [p.world ? name : null, lit.length > 0 && plural(lit.length, 'place'), p.here && !lit.some((x) => x.o.here) && 'you are here', and(lit.map((x) => heardOf(x.o)), { most: 3 })].filter(some).join(', ') : heardOf(o);
    const hint = seat && !seat.level ? null : many ? [name, lit.length > 0 && plural(lit.length, 'place')].filter(Boolean).join(', ') : ear; const go = many ? (p.all.some((x) => goOf(x.o)) ? opened(p) : null) : goOf(o); const off = many ? null : o.off;
    return press('.spot', { go, off, key: `${key} ${idOf(o)}`, class: [p.best && 'as-best', p.here && 'as-you', p.all.every((x) => x.o.dim) && 'as-dim'].filter(Boolean).join(' '), style: circle(p.at, d), 'aria-current': p.open ? 'true' : null, role: go || off ? null : 'img', ear, ...(hint && !off && { hint }) }, seat && says(o, seat, lines[seat.level], [d / 2, d / 2]));
  };

  const paint = (w) => {
    const beside = past(); was = `${size(w)} ${beside}`; const map = chart({ beside, planets: worlds, marks: all, gates: ways, trip: line, open, names }, ...size(w)); const { tall, balls, spots } = map;
    const ranks = (p) => (p.best ? 5 : p.here ? 4 : p.second ? 3 : p.open ? 2 : p.world ? 1 : p.gate ? 0.5 : 0); const loud = (p) => ranks(p) > 1 || p.gate || p.all.some(({ o }) => some(o.number) || some(o.words));
    const said = spots.map((p) => ({ p, lines: linesOf(p, { names, crowd: !names && w < 600 && spots.length > 8 }), spare: !names && !loud(p) })).filter((x) => x.lines.length).sort((a, b) => ranks(b.p) - ranks(a.p) || 0);
    // a planet without a mark says its name where one chooses, or where nothing else has words, else on hover: the words of a map are few
    const bare = balls.filter((q) => !spots.some((p) => p.ball === q)); const named = names || !said.length; const quiet = named ? bare.map((q) => ({ p: { at: q.at, r: q.r + 3, ball: q, face: {} }, lines: [[['strong', q.name, 16, 24, 600]]], spare: true })) : [];
    const every = [...said, ...quiet]; const asked = every.map(({ p, lines, spare }) => ({ at: p.at, r: p.r, big: p.best, here: p.here, ball: p.ball, number: some(p.face.number), seat: p.face.seat, firm: ranks(p) > 1, bare: ranks(p) > 1 && lines.length > 1 && lines.at(-1).length === 1 && lines.at(-1)[0][0] === 'b', spare, sizes: lines.map((x) => measure(p.face, x)) }));

    const told = some(legend) && (legend.words ? legend : { mark: null, words: legend }); const low = form() === 'wide' ? -6 : 10;
    /** The legend and the other star systems stand in the first corner that is free, else under the map. away: at once under it, because the place one looks for would find no room for its words. */
    const laid = (away) => {
      const [taken, under] = [[], []]; const corner = (el, size, seatsOf) => { const at = away ? null : edge(map, size, seatsOf(...size), taken); if (!at) { under.push(el); return null; } taken.push([...at, ...size]); if (!at[0]) el.classList.add('as-start'); el.style.setProperty('left', `${at[0]}px`); el.style.setProperty('top', `${at[1]}px`); return el; };
      const corners = [told && corner(h('p.legend', told.mark !== null && h('i.sample', { class: !told.mark || told.mark === 'ring' ? 'circle' : told.mark }), h('span', told.words)), [Math.min(w, (told.mark === null ? 0 : 18) + wide(heard(told.words), 14) + 2), 20], (a, b) => [[0, low], [0, tall - b - 8], [w - a, tall - b - 8], [0, 40]]),
        far.length > 0 && corner(h('p.others', far.map((o) => press('.other', { go: o.go, key: `${key} in ${o.system}` }, mark(o.system), some(o.words) && h('span.quiet', o.words)))), [Math.max(...far.map((o) => 18 + wide(o.system, 16) + (some(o.words) ? 8 + wide(heard(o.words), 16) : 0))), far.length * 36], (a, b) => [[w - a, tall - b], [0, tall - b], [w - a, 92], [0, 40], [0, 92]])];
      const found = seats(map, asked, { taken, side: [Math.max(12, 28 * map.k - 16), Math.max(0, Math.min(40, beside[1] - 12))], foot: under.length ? 0 : beside[2] }); return { taken, under, corners, found, lost: asked.reduce((sum, n, i) => sum + (n.firm ? (found[i] ? (n.bare && found[i].level === n.sizes.length - 1 ? 1 : 0) : 3) : 0), 0) };
    };
    let now = laid(false); if (now.lost && now.taken.length) { const other = laid(true); if (other.lost < now.lost) now = other; }
    const seated = new Map(every.map((x, i) => [x.p, [now.found[i], x.lines]])); const hushed = [...now.taken, ...now.found.filter(Boolean).map((x) => x.box)];

    const after = (p) => { const m = p.all.map(({ o }) => o.minutes).filter((x) => x != null); return p.here ? -1 : m.length ? Math.min(...m) : Infinity; }; const order = new Map(spots.map((p) => [p, after(p)]));
    set(sky, drawn(map, hushed, id, beside), quiet.map(({ p, lines }) => { const [seat] = seated.get(p); if (!seat) return null; const el = says({}, seat, lines[0], p.at); el.classList.add('as-quiet'); el.setAttribute('aria-hidden', 'true'); return el; }), !named && bare.map((q) => h('span.spot', { hint: q.name, 'aria-hidden': 'true', style: circle(q.at, q.r * 2) })),
      [...spots].sort((a, b) => (order.get(a) === order.get(b) ? 0 : order.get(a) - order.get(b))).map((p) => spot(p, ...(seated.get(p) ?? [null, []]))), now.corners);
    set(foot, now.under); foot.hidden = !now.under.length;
    const on = [...sky.querySelectorAll('a.spot, button.spot')]; const first = on.find((x) => x.getAttribute('aria-current') === 'true') ?? on.find((x) => x.matches('.as-best')) ?? on[0]; for (const x of on) x.tabIndex = x === first ? 0 : -1;
  };
  paint(ROOM.get(key) ?? PAGE.w); // at once for the room it had the last time
  let page = null; const eye = new ResizeObserver(() => { const w = Math.round(sky.clientWidth); if (!w) return; if (!page && (page = sky.closest('.card, main'))) setTimeout(() => page.isConnected && eye.observe(page)); /* the page can get narrower while the map does not */ ROOM.set(key, w); if (`${size(w)} ${past()}` !== was) paint(w); }); eye.observe(sky);
  for (const across of [true, false]) walk(sky, { items: 'a.spot, button.spot', across, picked: '[tabindex="0"]' });
  return box;
}
const GLOW = [[0, '#ffeccb', 1], [0.1, '#ffe2ae', 1], [0.16, '#ffcf8a', 0.32], [0.45, '#ffc477', 0.07], [1, '#ffc477', 0]];
/** The drawing under the words: rings, the soft ground that hides them behind words, star, ways, dots, planets, gates. Rings fade out at the left into the column of the answer, at the right before the page ends (beside: how far it goes on there), above into the line "Me" and under the map before anything stands there. */
function drawn({ w, tall, k, s: by, b, star: [cx, cy], rings, balls, spots, ways }, hushed, id, [left, right]) {
  const shade = (name, across, from, to) => s('linearGradient', { id: `${id}${name}`, x2: across ? 1 : 0, y2: across ? 0 : 1 }, s('stop', { offset: 0, 'stop-color': '#000', 'stop-opacity': from }), s('stop', { offset: 1, 'stop-color': '#000', 'stop-opacity': to })); const cover = (x, y, wide, high, fill = '#000') => s('rect', { x, y, width: wide, height: high, fill });
  const from = -Math.min(56 * k, left);
  /** From edge to edge of what stands at both ends; two that nearly touch need no way between them. */
  const leg = ([a, z], i) => { const d = Math.hypot(z[0] - a[0], z[1] - a[1]); const room = (at) => { const p = spots.find((x) => x.at === at); return p.ball ? p.ball.r + (p.here || p.best ? 4 : 1) : p.r + (p.best || p.here ? 1 : 3); }; const [from, to] = [room(a) / d, 1 - room(z) / d]; const on = (t) => `${(a[0] + (z[0] - a[0]) * t).toFixed(1)} ${(a[1] + (z[1] - a[1]) * t).toFixed(1)}`; return (to - from) * d > 12 && s('path.fly', { d: `M${on(from)}L${on(to)}`, class: i ? 'as-next' : '' }); };
  const point = (p) => { const [x, y] = p.at; if (p.all.length > 1 && !p.best && !p.here && !p.second) return [s('circle.spot-dot', { cx: x, cy: y, r: p.r, class: p.face.dim ? 'as-dim' : '' }), s('text.spot-count', { x, y: y + 5, 'text-anchor': 'middle' }, num(p.all.length))]; return s('circle.spot-dot', { cx: x, cy: y, r: (p.best ? 8 : p.second ? 6 : 4.5) * by, class: [(p.best || p.second) && 'as-more', p.here && !p.best && 'as-you', p.face.dim && 'as-dim', (p.face.updatedAt == null ? p.best || p.second : fresh(p.face.updatedAt)) && 'as-new'].filter(Boolean).join(' ') }); };
  return s('svg', { viewBox: `0 0 ${w} ${tall}`, 'aria-hidden': 'true' },
    s('defs', shade('a', true, 1, 0), shade('b', false, 1, 0), shade('c', false, 0, 1), shade('d', true, 0, 1), s('mask', { id: `${id}m`, maskUnits: 'userSpaceOnUse', x: -500, y: -500, width: w + 1000, height: tall + 1000 }, cover(-500, -500, w + 1000, tall + 1000, '#fff'), cover(-500, -500, 500 + from, tall + 1000), cover(from, -500, 54 * k - from, tall + 1000, `url(#${id}a)`), cover(w + right - 64, -500, 65, tall + 1000, `url(#${id}d)`), cover(w + right, -500, 500, tall + 1000), cover(-500, -500, w + 488, 427), cover(-500, -73, w + 488, 81, `url(#${id}b)`), cover(-500, tall - 34, w + 1000, 42, `url(#${id}c)`), cover(-500, tall + 7, w + 1000, 500)),
      s('radialGradient', { id: `${id}s` }, GLOW.map(([offset, color, o]) => s('stop', { offset, 'stop-color': color, 'stop-opacity': o })))),
    s('g', { mask: `url(#${id}m)` }, rings.map((r) => s('ellipse.orbit', { cx, cy, rx: r, ry: r * 0.6 }))), hushed.map(([x, y, wide, high]) => s('rect.hush', { x, y, width: wide, height: high, rx: 12 })), s('circle', { cx, cy, r: 78 * k * b, fill: `url(#${id}s)` }), ways.map(leg), spots.filter((p) => !p.ball && !p.gate).map(point),
    balls.map((p) => { const el = ball(p.name, p.globe * 2); el.setAttribute('x', p.at[0] - p.globe); el.setAttribute('y', p.at[1] - p.globe); return el; }),
    spots.filter((p) => p.gate).map((p) => { const r = 10 * by; return s('path.gate', { class: leads(p.gate) ? `as-${leads(p.gate)}` : '', d: `M${p.at[0]} ${p.at[1] - r}l${r} ${r}-${r} ${r}-${r}-${r}Z` }); }),
    spots.filter((p) => p.best || p.here || p.open).map((p) => s('circle.around', { cx: p.at[0], cy: p.at[1], r: p.best || p.here || p.ball ? p.r : p.r + 6, class: p.open && !p.best && !p.here ? 'as-open' : '' })));
}

// --- Ways ---
const SKY = { Stanton: 'space', Pyro: 'pyrosky', Nyx: 'stars-nyx' }; const xy = (p) => p.map((v) => +v.toFixed(1)).join(' '); const curve = ([a, b, c, d]) => `M${xy(a)}C${xy(b)} ${xy(c)} ${xy(d)}`;
/** A station is no world, whatever planet it is near: what says so, and the ones between the planets, ARC-L1 to PYR-L5. */
const afloat = (o) => o.sign === 'dock' || /^[A-Z]{3}-L\d\b/.test(heard(o.name));
/** The two strokes at the end of an arrow. */
const tip = ({ end: [, , c, d], tip: long }) => { const t = Math.atan2(d[1] - c[1], d[0] - c[0]); const arm = (by, far = long) => [d[0] + Math.cos(t + by) * far, d[1] + Math.sin(t + by) * far]; return `M${xy(arm(2.4))}L${xy(arm(0, 1))}L${xy(arm(-2.4))}`; };
/** A dark field with a name and a line under it: { size: [w, h], lines: [[words, letters, plain], …] }. */
const face = (name, line, [big, low], most, cost = 0) => { const lines = [...(some(name) ? folds(name, big, most, 600).map((x) => [x, big, false]) : []), ...(low && some(line) ? folds(line, low, most).map((x) => [x, low, true]) : [])]; return lines.length ? { size: [Math.ceil(Math.max(...lines.map(([x, size, plain]) => wide(x, size, plain ? 400 : 600)))) + 26, 9 + 22 * lines.length, cost], lines } : null; };
const plate = ({ x, y }, { size: [w, high], lines }) => s('g.name', s('rect', { x, y, width: w, height: high, rx: 4 }), lines.map(([words, size, plain], i) => s('text', { class: `${plain ? 'low' : ''} as-${size}`, x: x + w / 2, y: y + (lines.length === 1 && plain ? 21 : 23) + 22 * i, 'text-anchor': 'middle' }, words)));
/** A station and a gate, painted like the worlds beside them and lit from the same side. */
const AFLOAT = Object.fromEntries(['station', 'gate'].map((name) => [name, new URL(`./afloat/${name}.avif`, import.meta.url).href]));
/** One of them in the room a ball of the radius r would have. */
const afloatAt = (name, [x, y], r) => { const w = r * 2.3; return s(`image.afloat.t-${name}`, { href: AFLOAT[name], x: x - w / 2, y: y - w / 2, width: w, height: w }); };

/** The stops as worlds, stations and gates, right in the picture. It is drawn for the room it has, so its words are never scaled, and again when the room changes. */
function worlds(all, { leg, how, back, scene, high, says, key, only, not }) {
  const jumps = (i) => { const [a, b, l] = [all[i - 1], all[i], leg(i - 1)]; return a.sign !== 'gate' && b.sign !== 'gate' && (l?.jumps > 0 || (some(a.system) && some(b.system) && a.system !== b.system)); };
  const nodes = all.flatMap((o, i) => { const through = i > 0 && jumps(i); const said = i > 0 ? [...new Set([how(leg(i - 1)), flight(leg(i - 1))])].filter(some) : []; return [...(through ? [{ gate: true, line: said, words: [] }] : []), { ...o, o, gate: o.sign === 'gate', words: through ? [] : said }]; });
  const last = all.at(-1); const sky = scene === false || (high && scene == null) ? null : scene ?? SKY[last.system] ?? SKY[all[0].system] ?? 'pyrosky'; const far = nodes.findIndex((o) => o.gate); const before = sky && scene == null && far > 0 && SKY[all[0].system] && SKY[all[0].system] !== sky ? SKY[all[0].system] : null;
  const draw = (w, tall) => {
    const [most, mid, less] = w < 300 ? [w - 46, w / 2 + 8, w / 3 + 6] : [Math.min(260, w - 46), 134, 92];
    const plates = nodes.map((o) => (o.o ? [[18, 16, most], [18, 16, mid], [16, 14, most], [16, 14, mid], [16, 14, less], [14, 0, most], [14, 0, less]].map(([big, low, room], i) => face(o.name, o.line, [big, low], room, [0, 1, 2, 3, 5, 8, 9][i])) : o.line.flatMap((x, i) => [face(null, x, [18, 16], most, i * 2), face(null, x, [18, 16], less, i * 2 + 1)])).filter((x, i, list) => x && !(i && list[i - 1]?.size.slice(0, 2).join() === x.size.slice(0, 2).join())));
    const words = nodes.map((o) => o.words.map((x) => face(null, x, [18, 16], 260)));
    const backs = back && [face(back.words, back.line, [18, 16], 260), face(back.words, back.line, [16, 14], 96), face(back.words, null, [18, 16], 260)].filter(Boolean);
    const plan = route(nodes.map((o, i) => ({ gate: o.gate, sizes: plates[i].map((p) => p.size), words: words[i].map((p) => p.size) })), w, tall, { back: back ? backs.map((p) => p.size) : null }); const wall = before && plan.wall; const gate = plan.nodes[far];
    const edges = wall ? wall.filter(([x, y]) => !((x === 0 || x === w) && (y === 0 || y === tall))).map((p) => { const d = Math.hypot(p[0] - gate.at[0], p[1] - gate.at[1]) || 1; return [p, gate.at.map((v, i) => v + (p[i] - v) / d * (gate.r + 8))]; }) : [];
    const giant = sky && last.behind && hasBall(last.behind) && world(last.behind, ...plan.behind); const full = { viewBox: `0 0 ${w} ${tall}`, 'aria-hidden': 'true' }; const shown = (o, { at, r }) => (o.gate ? afloatAt('gate', at, r) : !afloat(o) && (o.ball || hasBall(o.name)) ? world(o.ball || o.name, ...at, r) : afloatAt('station', at, r));
    return h('div.drawn', wall && h('div.beyond', { style: { 'clip-path': `polygon(${wall.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(', ')})` } }, h('img', { src: photo(sky), alt: '' }), giant && s('svg', full, giant)),
      s('svg', full, !wall && giant, edges.map(([a, b]) => s('path.wall', { d: `M${xy(a)}L${xy(b)}` })), plan.home && [plan.home.lines.map((c) => s('path.way.home', { d: curve(c) })), s('path.tip', { d: tip(plan.home) })], plan.ways.map((x) => [x.lines.map((c) => s('path.way', { d: curve(c) })), s('path.tip', { d: tip(x) })]),
        nodes.map((o, i) => [shown(o, plan.nodes[i]), o.here && s('circle.around', { cx: plan.nodes[i].at[0], cy: plan.nodes[i].at[1], r: plan.nodes[i].r + 5 })]),
        plan.nodes.map(({ plate: p }, i) => p && plate(p, plates[i][p.level])), plan.ways.map(({ plate: p }, i) => p && plate(p, words[i + 1][p.level])), plan.home?.plate && plate(plan.home.plate, backs[plan.home.plate.level])),
      nodes.map((o, i) => { if (!o.go && !o.off) return null; const { at: [x, y], r, plate: p } = plan.nodes[i]; const [a, b] = p ? plates[i][p.level].size : [0, 0]; const [x0, y0, x1, y1] = [Math.max(3, Math.min(x - r, p?.x ?? x) - 6), Math.max(3, Math.min(y - r, p?.y ?? y) - 6), Math.min(w - 3, Math.max(x + r, p ? p.x + a : x) + 6), Math.min(tall - 3, Math.max(y + r, p ? p.y + b : y) + 6)]; return press('.stop', { go: o.go, off: o.off, key: `${key} ${heard(o.name)}`, ear: [o.name, o.line].filter(some).map(heard).join(', '), style: { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` } }); }));
  };
  return sized(h('figure.worlds.fills', { key, only, not, class: high ? 'as-alone' : '', style: typeof high === 'number' ? { height: `${high}px` } : null, role: all.some((o) => o.go || o.off) ? 'group' : 'img', ear: says }, (before ?? sky) && h('img', { src: photo(before ?? sky), alt: '' })), draw);
}

/**
 * The way over a few places.
 * stops: [{ name, line, ball: 'Pyro IV', behind: 'Pyro V', sign, system, here, go }], sign: 'dock' for a station, 'gate' for a jump gate, 'pin' …; ball, the planet or moon it is on, is shown instead, but never for a station or a gate. legs: [{ minutes, jumps, words }] what lies between them, or minutes and jumps of the stop itself, counted from the one before. minutes: null says that nobody knows. back: { words: '+180,000', line: 'on the way back' }, the dotted way home.
 * look 'line': one under the other with the way between them; 'text': all in one line with arrows, for cards and lists;
 * 'worlds': a picture for the side of a card, which it fills, or with high (px, or true for as high as the scene of a page) by itself. It arranges itself for every room, upright in a slim one. Where a way jumps it goes through a gate, and behind the gate lies the sky of the other star system.
 * scene: the sky of the picture, without it that of the star system. false leaves it out, and so does high without a scene: then the worlds stand right on the scene of the page, and nothing large hangs behind the last one.
 */
export function trip({ stops, legs = [], back = null, look = 'line', about = null, scene = null, high = null, key = 'trip', only, not } = {}) {
  const all = list(stops).filter((o) => typeof o === 'object'); if (!all.length) return null;
  const leg = (i) => list(legs)[i] ?? { minutes: all[i + 1]?.minutes, jumps: all[i + 1]?.jumps }; const how = (l) => (l?.words != null ? heard(l.words) : l?.minutes == null && !l?.jumps ? '' : way(l, 'row')); const lost = (l) => l?.words == null && l?.minutes === null && !l?.jumps;
  const says = about ?? and(all.map((o, i) => [heard(o.name), i > 0 && how(leg(i - 1))].filter(some).join(', ')), { most: 9 });
  if (look === 'worlds') return worlds(all, { leg, how, back, scene, high, says, key, only, not });
  const other = (o, i) => some(o.system) && (i ? all[i - 1].system !== o.system : false);
  if (look === 'text') return h('p.trip.as-text', { key, only, not }, all.map((o, i) => h('span', i > 0 && h('span.leg.quiet', sign('arrow', { size: 16 }), how(leg(i - 1))), h('span', some(o.system) && [mark(o.system, { word: false }), ' '], o.name))));
  return h('ol.trip', { key, only, not, ear: says }, all.map((o, i) => h('li', { class: [o.here && 'here', i < all.length - 1 && lost(leg(i)) && 'unknown'].filter(Boolean).join(' ') }, i > 0 && (some(how(leg(i - 1))) || lost(leg(i - 1))) && h('p.leg.quiet', how(leg(i - 1)) || 'time not known'),
    press('.go', { go: o.go, off: o.off, key: `${key} ${heard(o.name)}` }, h('i.ring', o.ball && hasBall(o.ball) && !afloat(o) && o.sign !== 'gate' ? ball(o.ball, 28) : sign(o.here ? 'pin' : o.sign ?? 'port')), h('span', h('span', h('b', o.name), other(o, i) && mark(o.system)), some(o.line) && h('small.quiet', o.line))))));
}

/**
 * What lies on one point of the map, as lists under each other. groups: [{ name: 'On its moons', rows: [{ id, name, minutes, words, here, tone, off, go }], none: 'nothing reported' }]: words stand instead of the flight ('5' places on a moon). first: so many rows of a group stand there at once, the rest opens under them.
 * back: { words: 'Back to Stanton', go } leads back to the whole map.
 */
export function atPoint({ title, line = null, groups, back = null, first = 6, level = 2, key = 'point', only, not } = {}) {
  const all = list(groups); const none = all.length > 0 && all.every((g) => !list(g.rows).length);
  return h('section.point', { key, only, not }, (back || some(title) || some(line)) && h('header', back && link({ sign: 'left', ...back }), some(title) && h(`h${level}.t22`, title), some(line) && h('p.quiet', line)), none ? h('p.quiet', all.length === 1 && some(all[0].none) ? all[0].none : 'Nothing is reported here.')
    : all.map((g) => h('div', some(g.name) && h(`h${level + 1}.t14.quiet`, g.name), rows({ look: 'one', key: `${key} ${heard(g.name)}`, about: heard(g.name) || null, first: g.first ?? first, empty: g.none ?? 'nothing reported', rows: list(g.rows).map((r) => ({ number: r.words ?? (r.here ? 'here' : flight(r)), ...r })) }))));
}
