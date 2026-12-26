// Ships, tools and armor as pictures: outlines on one scale, where the parts sit, things side by side, what a blueprint is made of. The drawings themselves are made in ships-draw.mjs. Owner: builder "ships".
import { h, s, press, some, heard, kept, set, sized, walk, form } from './base.mjs';
import { num, signed, and } from './say.mjs';
import { sign } from './signs.mjs';
import { thing } from './art.mjs';
import { age, tag, word } from './words.mjs';
import { button, main } from './press.mjs';
import { body, cargo, crystals, head, headOf, hull, reach, tool, PIECE_AT } from './ships-draw.mjs';

export { hull };
const list = (x) => (x == null || x === false ? [] : Array.isArray(x) ? x.filter((k) => k != null && k !== false && k !== '') : [x]);
const old = (a, how = 'row') => (a == null ? null : a instanceof Node ? a : age(a, { how }));
const hold = (x, low, high) => Math.max(low, Math.min(high, x));
const put = (el, name, value) => el.style.setProperty(name, value);
/** Lays something out for the width it has, now and whenever that changes. What it does to its own height is no news, so it looks away for a moment. */
function fits(box, lay) {
  let was = 0; const eye = new ResizeObserver(() => { const room = box.clientWidth; if (!room || room === was) return; was = room; eye.unobserve(box); lay(room); requestAnimationFrame(() => box.isConnected && eye.observe(box)); });
  eye.observe(box); return box;
}

// --- Ships to scale ---
const sizeOf = (x) => (x?.length > 0 ? [Number(x.width) > 0 ? Number(x.width) : x.length * 0.6, Number(x.length)] : null);
/** One outline at k pixels a meter; a dashed field for a ship whose size nobody has written down; a small dart where the ship would be only a few pixels long. */
function drawn(x, k, { lying = false, blank = 64 } = {}) {
  const size = sizeOf(x); if (!size) return s('svg.outline.blank', { viewBox: '0 0 10 14', width: blank * 0.7, height: blank, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('rect', { x: 0, y: 0, width: 10, height: 14, rx: 0.8 }));
  const [w, l] = size; if (l * k < 9) return s('svg.outline.tiny', { viewBox: '-1 -1 2 2', width: 8, height: 8, 'aria-hidden': 'true' }, s('path', { d: 'M0-1 .8 1 0 .5-.8 1Z', transform: lying ? 'rotate(90)' : null }));
  return s('svg.outline', { viewBox: lying ? `${-l / 2} ${-w / 2} ${l} ${w}` : `${-w / 2} ${-l / 2} ${w} ${l}`, width: +((lying ? l : w) * k).toFixed(1), height: +((lying ? w : l) * k).toFixed(1), 'aria-hidden': 'true' }, s('g', { transform: lying ? 'rotate(90)' : null }, hull(l, w, { k })));
}
/** The player, 1.8 m tall, standing: a figure of lines where there is room for them, a small white one else, with a ring around it where it would be overlooked. */
function person(k) {
  const tall = 1.8 * k;
  if (tall >= 52) return s('svg.outline.person', { viewBox: '-39 -95 78 189', width: tall * 0.413, height: tall, 'aria-hidden': 'true' }, body());
  const size = Math.max(tall, 3); const svg = s('svg.outline.person', { viewBox: '-.45 -.9 .9 1.8', width: size / 2, height: size, 'aria-hidden': 'true' }, s('circle', { cx: 0, cy: -0.7, r: 0.2 }), s('path', { d: 'M-.24-.46H.24Q.34-.46.34-.34V.16H.2V.9H.03V.24H-.03V.9H-.2V.16H-.34V-.34Q-.34-.46-.24-.46Z' }));
  return tall < 16 ? h('span.look-here', { style: { '--tall': `${size.toFixed(1)}px` } }, svg) : svg;
}
const meters = (n) => `${num(Math.round(n * 10) / 10)} m`;

/** One ship large, or lying as a strip, with lines that say how long and how wide it is. Drawn for the room it has, so its words are never scaled. */
function measured(x, { high, you, lying, about, key, only, not }) {
  const size = sizeOf(x); const says = size ? `${meters(size[1])} long, ${meters(size[0])} wide` : 'Its size is not known'; const ear = [some(x?.name) ? `${heard(x.name)}: ${size ? says : 'its size is not known'}` : `${about}: ${says}`, you && size && 'you beside it are 1.8 m tall'].filter(Boolean).join(', ');
  const box = h('div.measured', { class: lying ? 'as-lying' : '', role: 'img', ear, key, only, not, style: { height: `${high + (lying ? 30 : 0)}px` } });
  const at = (el, x0, y0) => { el.setAttribute('x', +x0.toFixed(1)); el.setAttribute('y', +y0.toFixed(1)); return el; };
  /** Words beside or, with `mid`, under a point; y is the middle of their line. */
  const words = (text, x, y, mid = false) => h('span.words-at', { class: mid ? 'mid' : '', style: { left: `${x.toFixed(1)}px`, top: `${(y - 12).toFixed(1)}px` } }, h('span', text));
  const me = (k, x0, floor) => { const tall = Math.max(1.8 * k, 5); const fig = s('svg', { viewBox: '-.45 -.9 .9 1.8', width: tall / 2, height: tall }, s('circle.small-you', { cx: 0, cy: -0.7, r: 0.2 }), s('path.small-you', { d: 'M-.24-.46H.24Q.34-.46.34-.34V.16H.2V.9H.03V.24H-.03V.9H-.2V.16H-.34V-.34Q-.34-.46-.24-.46Z' })); return [at(fig, x0 - tall / 4, floor - tall), tall < 16 && s('circle.look', { cx: x0, cy: floor - tall / 2, r: 11 })]; };
  const named = (k, x0, floor, gap) => { const tall = Math.max(1.8 * k, 5); return words('You', x0, floor + (tall < 16 ? 25 - tall / 2 : gap), true); }; // under the ring, where there is one
  return sized(box, (room, tall) => {
    const whole = (kids, ...said) => h('div', s('svg', { viewBox: `0 0 ${room} ${tall}`, width: room, height: tall, 'aria-hidden': 'true' }, kids), said);
    if (!size) return whole(s('rect.unknown', { x: room / 2 - 60, y: 8, width: 120, height: tall - 48, rx: 6 }), words('size not known', room / 2, tall - 17, true));
    const [w, l] = size; const left = you ? 56 : 2;
    if (lying) { const beside = room >= 480; const k = Math.min((tall - 30) / w, (room - left - (beside ? 210 : 8)) / l); const y = (tall - 30) / 2; const [a, b] = [left, left + l * k]; const ship = drawn(x, k, { lying: true }); const bottom = y + Number(ship.getAttribute('height')) / 2;
      return whole([you && me(k, 16, bottom), at(ship, a, y - Number(ship.getAttribute('height')) / 2), s('path.rule', { d: `M${a} ${bottom + 14}H${b}M${a} ${bottom + 9}V${bottom + 19}M${b} ${bottom + 9}V${bottom + 19}` })], you && named(k, 16, bottom, 18), beside ? words(says, b + 20, y) : words(says, (a + b) / 2, bottom + 32, true)); }
    const k = Math.min((tall - 44) / l, (room - 2 * (you ? 92 : 84)) / w); const [cx, y0] = [room / 2, (tall - 40 - l * k) / 2]; const [x0, x1, y1] = [cx - w * k / 2, cx + w * k / 2, y0 + l * k];
    return whole([you && me(k, x0 - 36, y1), at(drawn(x, k), x0, y0), s('path.rule', { d: `M${x1 + 20} ${y0}V${y1}M${x1 + 15} ${y0}H${x1 + 25}M${x1 + 15} ${y1}H${x1 + 25}M${x0} ${y1 + 16}H${x1}M${x0} ${y1 + 11}V${y1 + 21}M${x1} ${y1 + 11}V${y1 + 21}` })], you && named(k, x0 - 36, y1, 14), words(`${meters(l)} long`, x1 + 32, (y0 + y1) / 2), words(`${meters(w)} wide`, cx, y1 + 32, true));
  });
}

const GAP = 24;
/**
 * Ships drawn to one scale. ships: [{ id, name, length, width, price: words, age, line, state: 'yours' | 'dear', go }]. you: true puts a person of 1.8 m beside them.
 * size 'strip' (all on one ground line, to compare or to choose from; what does not fit goes into a second line of the same scale), 'head' (one with its measures, lying when it is less than 120 px high, or as `lying` says), 'tile' and 'row' (small, without words, for a list).
 * high: how high the longest one stands, in px. longest: the length in meters that `high` stands for, so several small ones share one scale. onpick(id) with `open`. note: small words at the foot, one or several.
 */
export function outlines({ ships, you = true, open = null, onpick = null, size = 'strip', note = 'Outlines, not true shapes', high = null, longest = null, lying = null, about = 'Ships to scale', key = 'outlines', only, not } = {}) {
  const all = list(ships); const tall = (high > 0 ? high : { strip: 176, head: 300, tile: 56, row: 44 }[size]) ?? 176; const reached = longest > 0 ? longest : 0; const lies = lying ?? (size === 'head' && tall < 120);
  const notes = list(note); const foot = notes.length > 0 && h('figcaption.quiet', notes.map((x) => h('span', x)));
  if (size === 'tile' || size === 'row') { const [w, l] = sizeOf(all[0]) ?? [12, 20]; return drawn(all[0], Math.min(tall / Math.max(reached, l), tall * 1.3 / (lies ? l : w)), { lying: lies, blank: tall }); }
  if (!all.length) return null;
  if (size === 'head') return h('figure.to-scale', { only, not }, measured(all[0], { high: tall, you, lying: lies, about, key }), foot);
  const sizes = all.map((x) => sizeOf(x)); const top = tall / Math.max(reached, 3, ...sizes.map((x) => x?.[1] ?? 0)); const blank = Math.min(tall * 0.6, 88);
  const words = (x) => h('span.text', h('b', x.id != null && x.id === open && onpick && sign('check', { size: 18 }), x.name), some(x.price) && h('span.cost', h('strong', x.price), x.age != null && [' ', old(x.age, 'line')]), !sizeOf(x) && h('small.quiet', 'size not known'), some(x.line) && h('small.quiet', x.line));
  const items = [you && h('span.you', h('span.stand'), h('span.text', h('b', 'You'), h('small.quiet', '1.8 m'))), ...all.map((x) => press('.ship', { go: x.go ?? (onpick ? () => onpick(x.id) : null), key: `${key} ${x.id ?? heard(x.name)}`, class: x.state, role: onpick ? 'radio' : null, 'aria-checked': onpick ? String(x.id != null && x.id === open) : null }, h('span.stand'), words(x)))].filter(Boolean);
  const wants = items.map((el, i) => { const x = sizes[you ? i - 1 : i]; return you && i === 0 ? [0.75, 1.8] : x; });
  const box = h('div.outlines', { role: onpick ? 'radiogroup' : 'group', ear: about, key }, items); if (onpick || all.some((x) => x.go)) walk(box, { items: '.ship', across: true });
  fits(box, (room) => {
    const text = items.map((el) => Math.ceil(el.lastElementChild.offsetWidth)); const broad = (k) => wants.map((x, i) => Math.max(text[i], x ? x[0] * k : blank * 0.7, 28));
    /** How the ships stand in lines of this width at this scale: the numbers of each line. */
    const lines = (k, wide = room) => { const out = [[]]; let sum = 0; broad(k).forEach((w, i) => { if (out.at(-1).length && sum + GAP + w > wide) { out.push([]); sum = 0; } sum += (out.at(-1).length ? GAP : 0) + w; out.at(-1).push(i); }); return out; };
    const between = (yes, no, fine) => { for (let i = 0; i < 14; i++) { const mid = (yes + no) / 2; if (fine(mid)) yes = mid; else no = mid; } return yes; };
    const cap = Math.min(top, ...wants.filter(Boolean).map(([w]) => room / w)); const largest = (n) => (lines(cap).length <= n ? cap : between(0, cap, (k) => lines(k).length <= n));
    let n = lines(0).length; let k = largest(n); while (n < items.length && k < cap * 0.62) k = largest(++n);
    const rows = lines(k, between(room, 0, (wide) => lines(k, wide).length <= n)); const widths = broad(k);
    for (const el of box.querySelectorAll(':scope > .new-line')) el.remove(); for (const el of items) put(el.firstElementChild, '--line', '0px');
    rows.forEach((row, r) => { const stands = Math.max(...row.map((i) => (wants[i] ? Math.max(wants[i][1] * k, 26) : blank))); if (r) items[row[0]].before(h('i.new-line', { 'aria-hidden': 'true' })); put(items[row[0]].firstElementChild, '--line', `${room + 16}px`); for (const i of row) { const el = items[i]; put(el, 'width', `${widths[i]}px`); put(el.firstElementChild, 'height', `${stands.toFixed(1)}px`); set(el.firstElementChild, you && i === 0 ? person(k) : drawn(all[you ? i - 1 : i], k, { blank })); } });
    box.classList.toggle('as-few', rows.length === 1 && widths.reduce((a, b) => a + b, 0) + GAP * widths.length < room * 0.6);
  });
  return h('figure.to-scale', { only, not }, box, foot);
}

// --- Where the parts sit ---
/** Labels of these heights as near as they can be to where they want to stand, in their order, without touching each other. */
function seats(wants, heights, gap, end) {
  let sum = 0; const off = heights.map((x) => { const at = sum + x / 2; sum += x + gap; return at; }); const blocks = [];
  wants.forEach((want, i) => { blocks.push({ base: want - off[i], n: 1 }); while (blocks.length > 1 && blocks.at(-1).base < blocks.at(-2).base) { const q = blocks.pop(); const p = blocks.at(-1); p.base = (p.base * p.n + q.base * q.n) / (p.n + q.n); p.n += q.n; } });
  const last = Math.max(0, end - (sum - gap)); return blocks.flatMap((b) => Array.from({ length: b.n }, () => hold(b.base, 0, last))).map((base, i) => base + off[i]);
}
const turn = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const cross = (a, b, c, d) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
const sideOf = (x, i, kind) => x.side ?? (kind === 'body' ? (['helmet', 'arms', 'legs'].includes([x.piece ?? x.id].flat()[0]) ? 'left' : 'right') : x.at && Math.abs(x.at[0]) > 0.02 ? (x.at[0] < 0 ? 'left' : 'right') : i % 2 ? 'right' : 'left');
const countOf = (x) => hold(Math.round(x.count ?? Number(/^(\d+) /.exec(heard(x.name))?.[1] ?? 1)) || 1, 1, 8);
/** The places of a part and its like, from -1 to 1: two of them sit at both sides of the ship, the first one at the side of its label. */
function placesOf(x, side) {
  const n = countOf(x); const [a, b] = [Number(x.at?.[0]) || 0, Number(x.at?.[1]) || 0]; if (n === 1) return [[a, b]]; const m = side === 'left' ? -1 : 1; const far = Math.max(Math.abs(a), 0.14); const out = [];
  for (let i = 0; i < Math.floor(n / 2); i++) out.push([m * far * (1 - 0.24 * i), b + 0.09 * i], [-m * far * (1 - 0.24 * i), b + 0.09 * i]); if (n % 2) out.push([0, b]); return out;
}
/** What stands in the middle: its size in its own units, the drawing, and where a place from -1 to 1 lies on it. */
function middleOf(kind, ship, items) {
  const lit = items.find((x) => x.lit);
  if (kind === 'tool') return { box: [172, 306], shift: [-26, -36], draw: () => tool(lit ? lit.head ?? headOf(heard([lit.name, lit.part])) : null), on: () => [[0, 4]] };
  if (kind === 'body') { const pieces = (x) => [x.piece ?? x.id].flat().filter((p) => PIECE_AT[p]); const worn = new Map(items.flatMap((x) => pieces(x).map((p) => [p, x.lit ? 'lit' : x.empty ? 'gone' : '']))); return { box: [78, 190], shift: [0, 0], draw: () => body((p) => worn.get(p) ?? (items.length ? 'off' : '')), on: (x, side) => { const [a, b] = x.at ?? PIECE_AT[pieces(x)[0]] ?? [0, 0]; return [[(side === 'left' ? -1 : 1) * Math.abs(a) * 39, b * 95]]; } }; }
  const size = sizeOf(ship); const [w, l] = size ?? [18, 30];
  return { box: [w, l], shift: [0, 0], unknown: !size, draw: (k) => (size ? hull(l, w, { k }) : s('g.hull', s('rect.unknown', { x: -w / 2, y: -l / 2, width: w, height: l, rx: 0.6 }))), on: (x, side) => placesOf(x, side).map(([a, b]) => { const y = hold(b, -0.97, 0.97); const far = size ? 0.92 * reach(l, w, y) : 0.92; return [hold(a, -far, far) * w / 2, y * l / 2]; }) };
}
/**
 * Where the parts sit: the thing in the middle, words at both sides with a thin line to their place. kind 'ship' (its outline out of ship: { length, width }), 'tool' (a hand tool, its heads around it) and 'body' (an armor in five pieces).
 * slots: [{ id, side: 'left' | 'right', at: [x, y] from -1 to 1 on the drawing, name: '2 coolers' (the number in front, or `count`, draws as many places), part: 'ColdSnap', gain: '+26%', price, lit, empty, go }].
 * tool: a slot is a head: name 'Move crates', part 'TruHold', and `head`: 'tractor', 'mine', 'strip', 'heal' or 'cut' where the words do not tell. The one that is lit sits on the tool. body: a slot is a piece: id (or `piece`, one or several) 'helmet', 'torso', 'arms', 'legs', 'undersuit'.
 * thing: { name, line } words under the middle. says: words or a note() in place of the labels while they are looked up or when nobody knows them. onpick(id) for slots without go.
 * look 'small': only the drawing with its places, the lit one ringed, `high` px high. The arrows go from label to label, left and right to the other side. Where there is less than 460 px it turns into a list without the drawing by itself.
 */
export function slots({ kind = 'ship', ship = {}, slots: all, thing: made = null, onpick = null, note = kind === 'ship' ? 'Rough positions' : null, says = null, look = 'full', high = null, about = 'Parts', key = 'slots', only, not } = {}) {
  const items = list(all); const mid = middleOf(kind, ship ?? {}, items); const [bw, bh] = mid.box; const foot = items.length > 0 && some(note) && h(look === 'small' ? 'figcaption.quiet' : 'p.note-of', note);
  const mark = (x, i, points) => s('g.to', { class: [x.lit ? 'lit' : '', x.empty ? 'none-in' : ''].join(' '), 'data-of': i }, points);
  if (look === 'small') {
    const tall = high ?? 220; const k = Math.min(tall / bh, 296 / bw); const order = [...items.keys()].sort((a, b) => !!items[a].lit - !!items[b].lit);
    return h('figure.slots.as-small', { role: 'img', key, only, not, ear: `${about}${items.some((x) => x.lit) ? `: ${heard(items.filter((x) => x.lit).map((x) => x.name))} is marked` : ''}` }, s('svg', { viewBox: [-bw * k / 2 - 14, -bh * k / 2 - 8, bw * k + 28, bh * k + 16].join(' '), width: bw * k + 28, height: bh * k + 16, 'aria-hidden': 'true' }, s('g', { transform: `scale(${k}) translate(${mid.shift.join(' ')})` }, mid.draw(k)), order.map((i) => mark(items[i], i, mid.on(items[i], sideOf(items[i], i, kind)).map(([x, y]) => dotAt(items[i], (x + mid.shift[0]) * k, (y + mid.shift[1]) * k))))), foot);
  }
  const labels = items.map((x, i) => { const side = sideOf(x, i, kind); const fig = kind === 'tool' && head(x.head ?? headOf(heard([x.name, x.part])), { width: 44, height: 52 });
    return { x, i, side, el: press('.slot', { go: x.go ?? (onpick ? () => onpick(x.id) : null), key: `${key} ${x.id ?? i}`, class: [side, x.lit ? 'lit' : '', x.empty ? 'none-in' : '', fig ? 'with-head' : ''].join(' '), 'aria-current': x.lit ? 'true' : null, ear: x.ear }, h('span.of', h('small', x.name), h('b', h('span', some(x.part) ? x.part : 'empty'), some(x.gain) && [' ', tag(x.gain, { tone: 'good' })]), some(x.price) && h('span.cost', x.price)), fig) }; });
  const canvas = s('svg', { 'aria-hidden': 'true' }); const under = (made || some(says)) && h('div.under-it', made && h('p', h('b', made.name), some(made.line) && h('span.quiet', made.line)), some(says) && (says instanceof Node ? says : h('p.soft', says)));
  const box = h('section.slots', { class: `as-${kind}`, key, only, not, ear: about }, canvas, labels.map((l) => l.el), under, foot);
  /** The labels in the order one reads them: down the left side, down the right side. */
  const sorted = (side) => labels.filter((l) => l.side === side).sort((a, b) => a.want - b.want || a.i - b.i);
  fits(box, (room) => {
    const listed = room < 460 && items.length > 0; box.classList.toggle('as-list', listed); if (listed) { put(box, 'height', 'auto'); return; }
    const lane = !items.length ? 0 : room < 640 ? 30 : 48; const least = !items.length ? 0 : room < 640 ? 146 : 168; const base = high ?? (room < 640 ? 380 : 420); const below = (under ? under.offsetHeight + 16 : 0) + (foot ? 28 : 0);
    const k = Math.min((base - 24) / bh, Math.max(60, room - 2 * (least + lane)) / bw); const half = bw * k / 2; const c = room / 2; const wide = Math.min(272, c - half - lane);
    for (const l of labels) { put(l.el, 'width', `${wide.toFixed(1)}px`); } for (const l of labels) { l.tall = l.el.offsetHeight; }
    const sides = ['left', 'right'].map((side) => { for (const l of labels) if (l.side === side) { l.spots = mid.on(l.x, side).map(([x, y]) => [(x + mid.shift[0]) * k, (y + mid.shift[1]) * k]); l.want = kind === 'tool' ? l.i : l.spots[0][1]; } return sorted(side); });
    const gap = Math.max(...sides.map((x) => x.length)) > 7 ? 10 : 18; const need = Math.max(0, ...sides.map((x) => x.reduce((sum, l) => sum + l.tall + gap, -gap))); const tall = Math.max(need, bh * k + 16 + below); const cy = Math.max((tall - below) / 2, bh * k / 2 + 8);
    const seen = []; for (const l of labels) { const [p] = l.spots; if (kind === 'ship') while (seen.some(([x, y]) => Math.hypot(x - p[0], y - p[1]) < 15) && p[1] < bh * k / 2 - 12) for (const q of l.spots) q[1] += 8; seen.push(p); }
    sides.forEach((row, n) => { const m = n ? 1 : -1; const from = c + m * (half + lane - 10); const stub = c + m * (half + Math.min(12, lane - 16));
      const heads = row.length > 1 && kind === 'tool' ? row.map((_, i) => tall * (i + 0.5) / row.length) : null;
      for (let again = 0; again <= row.length ** 2; again++) { const at = seats(heads ?? row.map((l) => cy + l.spots[0][1]), row.map((l) => l.tall), gap, tall); row.forEach((l, i) => { l.y = at[i]; }); let clear = true;
        if (kind !== 'tool') for (let i = 0; i < row.length && clear; i++) for (let j = i + 1; j < row.length; j++) if (cross([stub, row[i].y], [c + row[i].spots[0][0], cy + row[i].spots[0][1]], [stub, row[j].y], [c + row[j].spots[0][0], cy + row[j].spots[0][1]])) { [row[i], row[j]] = [row[j], row[i]]; clear = false; break; } if (clear) break; }
      for (const l of row) { put(l.el, 'top', `${(l.y - l.tall / 2).toFixed(1)}px`); put(l.el, 'left', `${(m < 0 ? c - half - lane - wide : c + half + lane).toFixed(1)}px`); l.from = [from, l.y]; l.stub = stub; } });
    const order = sides.flat(); const now = [...box.querySelectorAll('.slot')]; if (order.some((l, i) => l.el !== now[i])) { const at = document.activeElement; const last = under || foot || null; for (const l of order) box.insertBefore(l.el, last); if (box.contains(at)) at.focus({ preventScroll: true }); }
    put(box, 'height', `${Math.ceil(tall)}px`); if (under) put(under, 'top', `${(cy + bh * k / 2 + 12).toFixed(1)}px`);
    canvas.setAttribute('viewBox', `0 0 ${room} ${Math.ceil(tall)}`); canvas.setAttribute('width', room); canvas.setAttribute('height', Math.ceil(tall));
    const n = (...xy) => xy.map((v) => v.toFixed(1)).join(' ');
    /** The line of a label: straight away from it, then to its place. The heads of a tool all go to the one mount, so theirs run along the side of the tool, bent as the corners of the cards are. */
    const wire = (l) => {
      const [x, y] = [c + l.spots[0][0], cy + l.spots[0][1]]; const [a, b] = l.from;
      if (kind === 'tool') { const m = l.side === 'left' ? 1 : -1; const cut = Math.min(10, Math.abs(y - b) / 2, Math.abs(l.stub - a) - 1); const d = Math.sign(y - b); return `M${n(a, b)}H${n(l.stub - m * cut)}L${n(l.stub, b + d * cut)}V${n(y - d * cut)}L${n(l.stub + m * cut, y)}H${n(x)}`; }
      const far = Math.hypot(x - l.stub, y - b) || 1; const r = l.x.lit ? 11 : 6; return `M${n(a, b)}H${n(l.stub)}L${n(x - (x - l.stub) / far * r, y - (y - b) / far * r)}`;
    };
    const front = [...order].sort((a, b) => !!a.x.lit - !!b.x.lit); const toMount = kind === 'tool';
    set(canvas, toMount && s('g.wires', front.map((l) => s('path.hem', { d: wire(l) })), front.map((l) => s('path.wire', { class: l.x.lit ? 'lit' : '', 'data-of': l.i, d: wire(l) }))), s('g', { transform: `translate(${c} ${cy}) scale(${k}) translate(${mid.shift.join(' ')})` }, mid.draw(k)), !toMount && s('g.wires', front.map((l) => [s('path.hem', { d: wire(l) }), s('path.wire', { class: l.x.lit ? 'lit' : '', 'data-of': l.i, d: wire(l) })])), !toMount && front.map((l) => mark(l.x, l.i, l.spots.map(([x, y]) => dotAt(l.x, c + x, cy + y)))));
  });
  /** What a label is about lights up on the drawing while the pointer or the keyboard is on it. */
  const near = (l, on) => { for (const el of canvas.querySelectorAll(`[data-of="${l.i}"]`)) el.classList.toggle('near', on); };
  for (const l of labels) { l.el.addEventListener('pointerenter', () => near(l, true)); l.el.addEventListener('pointerleave', () => near(l, false)); l.el.addEventListener('focus', () => near(l, true)); l.el.addEventListener('blur', () => near(l, false)); }
  if (labels.some((l) => l.el.localName !== 'span')) { walk(box, { items: '.slot', picked: '.lit' });
    box.addEventListener('keydown', (e) => { const to = { ArrowLeft: 'left', ArrowRight: 'right' }[e.key]; const mine = to && labels.find((l) => l.el === document.activeElement); if (!mine || mine.side === to || e.altKey || e.ctrlKey) return; const next = labels.filter((l) => l.side === to).sort((a, b) => Math.abs(a.y - mine.y) - Math.abs(b.y - mine.y))[0]; if (!next) return; e.preventDefault(); e.stopPropagation(); for (const l of labels) l.el.tabIndex = l === next ? 0 : -1; next.el.focus(); }); }
  return box;
}
const dotAt = (x, cx, cy) => [s('circle.halo', { cx, cy, r: x.lit ? 13 : 7 }), s('circle', { cx, cy, r: x.lit ? 11 : 5 })];

// --- Side by side ---
const cellOf = (c) => (c == null ? {} : typeof c === 'number' ? { value: c } : typeof c === 'object' && !(c instanceof Node) && !Array.isArray(c) ? c : { words: c });
/**
 * Two or three things side by side, a card of its own: the names of the rows at the left, a column for each thing.
 * heads: [{ name, sub: 'yours', go, picture: element, or length and width: then the ships stand there to scale with a person beside them, button: { words, go, main: true for the one that wins } or an element, gone: true or words for one that is no longer in the data }].
 * rows: [{ name, unit, less: true when the smaller one is better, best: false when neither is, info: info(…), says: a sentence, then the name itself can be pressed, cells: [number, words, { value, words, age, best, wait } or null] }]: null is "not known", words without a value ("not for rent") have no bar, "none" is 0 without a bar.
 * The best of a row gets a sign and the word "best", found by itself where the cells have values; what is not known never wins and never loses. same: sentences for what is equal in all.
 * high: px the longest ship stands high, less in the wide window, so that the buttons are in its first view.
 */
export function compare({ heads, rows: all, same = [], you = true, high = form() === 'wide' ? 96 : 132, about = 'Side by side', key = 'compare', only, not } = {}) {
  const every = list(heads); if (!every.length) return null; const there = [...every.keys()].filter((i) => !every[i].gone); const who = there.map((i) => every[i]);
  const lines = [...every.filter((x) => x.gone).map((x) => (x.gone === true ? `The ${heard(x.name)} is no longer in the data.` : x.gone)), ...list(same)]; const toScale = who.some((x) => !x.picture && 'length' in x);
  const row = (r) => {
    const cells = there.map((i) => { const c = cellOf(list(r.cells).length ? r.cells[i] : null); return { ...c, value: Number.isFinite(c.value) ? c.value : null }; }); const worth = (c) => c.value ?? (c.words === 'none' ? 0 : null); const values = cells.map(worth).filter((v) => v != null); const most = Math.max(...values, 0);
    const win = r.best !== false && values.length > 1 && values.some((v) => v !== values[0]) ? (r.less ? Math.min(...values) : most) : null;
    return h('tr', { role: 'row' }, h('th', { scope: 'row', role: 'rowheader' }, h('span', some(r.says) ? word(heard(r.name), { says: r.says }) : r.name, some(r.unit) && [' ', h('small.quiet', r.unit)]), r.info),
      cells.map((c) => { const best = c.best ?? (win != null && worth(c) === win); const unknown = c.value == null && !some(c.words) && !c.wait;
        return h('td', { role: 'cell', class: best ? 'best' : null }, h('span.value-of', unknown ? h('span.quiet', 'not known') : c.wait ? h('span.quiet', 'looking it up') : c.value == null ? h('span.soft', c.words) : h('b', some(c.words) ? c.words : num(c.value)), best && h('span.wins', sign('check', { size: 16, tone: 'good' }), 'best'), c.age != null && [' ', old(c.age, 'line')]),
          cells.length < 2 ? null : c.value != null && most > 0 ? h('i.bar', { style: { '--share': Math.max(0, c.value / most).toFixed(4) } }) : unknown && h('i.bar.none')); }));
  };
  const stands = who.map((x) => (toScale || who.some((y) => y.picture) ? h('span.stand', x.picture) : null)); const me = h('span.stand'); const tops = who.map((x, i) => h('th', { scope: 'col', role: 'columnheader' }, stands[i], press('.of-it', { go: x.go, key: `${key} open ${x.id ?? i}` }, x.name), some(x.sub) && h('small.quiet', x.sub), toScale && !x.picture && !sizeOf(x) && h('small.quiet', 'size not known')));
  const corner = h('td', { role: 'cell' }, toScale && you && [me, h('span', 'You'), h('small.quiet', '1.8 m')]); const buttons = who.some((x) => x.button);
  const box = h('div.side-by-side', { key, only, not, style: { '--n': who.length } }, who.length > 0 && h('table', { role: 'table' }, h('caption.unseen', about), h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, corner, tops)), h('tbody', { role: 'rowgroup' }, list(all).map(row)),
    buttons && h('tfoot', { role: 'rowgroup' }, h('tr', { role: 'row' }, h('td', { role: 'cell' }), who.map((x, i) => h('td', { role: 'cell' }, x.button instanceof Node ? x.button : x.button && (x.button.main ? main({ key: `${key} do ${i}`, words: x.button.words, go: x.button.go, sign: x.button.sign }) : button({ key: `${key} do ${i}`, ...x.button }))))))),
    lines.length > 0 && h('div.equal', lines.map((x) => h('p.quiet', x))));
  if (toScale) fits(box, () => { const room = Math.max(40, tops[0].clientWidth - 32); const sizes = who.map(sizeOf); const k = Math.min(high / Math.max(3, ...sizes.map((x) => x?.[1] ?? 0)), room / Math.max(1, ...sizes.map((x) => x?.[0] ?? 0))); const tall = Math.max(24, ...sizes.map((x) => (x ? x[1] * k : 64)));
    who.forEach((x, i) => { put(stands[i], 'height', `${tall.toFixed(1)}px`); if (!x.picture) set(stands[i], drawn(x, k, { blank: 64 })); }); if (you) { put(me, 'height', `${tall.toFixed(1)}px`); set(me, person(k)); } });
  return box;
}
/** What is ticked to be held side by side, at the lower edge of a list: tray({ rows: [{ id, name }], onout(id), go }). Three at most; full: true says so to somebody who ticks a fourth. */
export const tray = ({ rows: all, onout, go, full = false, key = 'tray', only, not } = {}) => { const items = list(all); return items.length ? h('div.tray', { role: 'group', ear: 'To hold side by side', key, only, not }, items.map((r) => h('span.held-up', r.name, button({ kind: 'sign', sign: 'close', ear: `Take ${heard(r.name)} out`, key: `${key} ${r.id ?? heard(r.name)}`, go: () => onout?.(r.id) }))),
  h('span.do-it', full && h('span.quiet', { role: 'status' }, 'Three fit side by side. Take one out first.'), items.length < 2 ? h('span.quiet', 'Tick one more') : button({ words: `Compare ${num(items.length)} side by side`, key: `${key} go`, go }))) : null; };

// --- What goes into a thing ---
/** A crate of the size a shop sells, filled to what is needed: filled({ need: 0.5, of: 4 }). More than one box: "x 2" beside it. pieces: 3 draws crystals, for what is mined by hand. */
export function filled({ need = null, of = 1, pieces = null, unit = 'SCU', size = 48, ear = null } = {}) {
  if (pieces != null) return h('span.filled-crate', { role: 'img', ear: ear ?? `${num(pieces)} ${pieces === 1 ? 'piece' : 'pieces'}` }, crystals(pieces, size));
  const box = of > 0 ? of : 1; const known = Number.isFinite(need); const boxes = known ? Math.max(1, Math.ceil(need / box - 1e-9)) : 1;
  return h('span.filled-crate', { role: 'img', ear: ear ?? (known ? `${num(need)} of ${num(boxes * box)} ${unit}${boxes > 1 ? `, ${num(boxes)} boxes` : ''}` : `A box of ${num(box)} ${unit}`) }, cargo(box, known ? (boxes > 1 ? 1 : need / box) : null, size), boxes > 1 && h('small', `x ${num(boxes)}`));
}
/** What a quality does, in percent, between the points somebody has measured: [[0, -20], [1000, 20]]. */
function effectAt(points, q) {
  const all = list(points).filter((p) => Number.isFinite(p?.[0]) && Number.isFinite(p?.[1])).sort((a, b) => a[0] - b[0]); if (!all.length) return 0; const i = all.findIndex(([x]) => x >= q); if (i < 0) return all.at(-1)[1]; if (!i) return all[0][1];
  const [[a, x], [b, y]] = [all[i - 1], all[i]]; return b === a ? y : x + (y - x) * (q - a) / (b - a);
}
/**
 * What goes into a thing and what each material decides, as a tree from left to right: material, part, thing.
 * rows: [{ id, material, amount, from: words or parts, box: { need, of } draws a crate filled to a part, pieces: 3 draws crystals, picture, or: 'or 4 Valakkar Fang', least: 'quality 600 or better', go: where a press on the material leads, part, decides: ['volume', 'reach'], now: [{ words, tone }], effects: [{ name: 'volume', points: [[0, -20], [1000, 20]], better: 'high' | 'low' }] }].
 * thing: { name, line, picture: a name of THINGS or an element, go }. slider: what quality() takes, and it stands under the tree and moves the effects by itself; each: true lets a press on a part set the quality of its own material. onvalue(value, row or null).
 * Rows without a part make a tree of two steps. says: words or a note() under it. empty: what stands there without rows.
 */
export function recipe({ rows: all, thing: made = null, slider = null, says = null, empty = 'No materials are listed for it.', level = 2, title, key = 'recipe', only, not } = {}) {
  const items = list(all); const parts = items.some((r) => some(r.part)); const heading = title === undefined ? (parts ? 'What goes in, and what it decides' : 'What goes in') : title; const shared = kept(`${key} quality`, slider?.value ?? 500); const own = kept(`${key} each`, null); const at = (i) => own.value?.[i] ?? shared.value;
  const now = items.map(() => h('span.now', { 'aria-live': 'off' }));
  const tell = (i) => { const r = items[i]; const moved = list(r.effects).map((e) => ({ name: e.name, by: Math.round(effectAt(e.points, at(i))), low: e.better === 'low' })); const all_ = list(r.effects).length ? moved.filter((e) => e.by).map((e) => ({ name: e.name, words: `${e.name}\u00a0${signed(e.by)}%`, tone: (e.by > 0) !== e.low ? 'good' : 'bad', sign: e.by > 0 ? 'arrowup' : 'arrowdown' })) : list(r.now); const names = list(r.decides).length ? list(r.decides) : moved.map((e) => e.name);
    set(now[i], all_.length < Math.max(1, moved.length) && names.length > 0 && h('small.quiet', and(names.filter((n) => !all_.some((x) => (x.name ?? heard(x.words).replace(/\s*[+−-]?[\d.,]+\s*%?$/, '')) === n)))), all_.map((x) => h('small', { class: x.tone }, x.sign && sign(x.sign, { size: 16 }), x.words))); };
  const pick = (i) => { own.value = { ...own.value, [i]: at(i) }; chosen.value = i; tune(); };
  const chosen = kept(`${key} chosen`, null); const under = h('div.tuned');
  const leaves = items.map((r, i) => h('li', press('.goes', { go: r.go, key: `${key} ${r.id ?? i}` }, r.box ? filled(r.box) : r.pieces != null ? filled({ pieces: r.pieces }) : r.picture ? h('span.filled-crate', typeof r.picture === 'string' ? thing(r.picture) : r.picture) : null, h('span', h('b', r.material), some(r.amount) && h('span.amount-of', r.amount), some(r.from) && h('small', r.from), some(r.or) && h('small.quiet', r.or), some(r.least) && h('small.quiet', r.least))),
    parts && press('.part-of', { go: slider?.each && list(r.effects).length ? () => pick(i) : null, key: `${key} part ${i}`, 'aria-pressed': slider?.each && list(r.effects).length ? 'false' : null }, h('b', some(r.part) ? r.part : 'part not known'), now[i])));
  const end = made && press('.made', { go: made.go, key: `${key} made` }, made.picture && h('span.portrait', typeof made.picture === 'string' ? thing(made.picture) : made.picture), h('span', h('b', made.name), some(made.line) && h('small.quiet', made.line)));
  const canvas = s('svg.branches', { 'aria-hidden': 'true' }); const tree = h('div.tree', canvas, h('ol', { ear: heard(heading) || 'Materials' }, leaves), end);
  const tune = () => { const i = chosen.value; items.forEach((_, n) => { tell(n); leaves[n].querySelector('.part-of')?.setAttribute('aria-pressed', String(i === n)); });
    if (slider) set(under, i == null ? quality({ ...slider, value: shared.value, key: `${key} slider`, onvalue: (v) => { shared.value = v; items.forEach((_, n) => tell(n)); slider.onvalue?.(v, null); } })
      : [quality({ ...slider, words: `Quality of ${heard(items[i].material)}`, least: items[i].lowest ?? slider.least ?? 0, says: null, value: at(i), key: `${key} slider ${i}`, onvalue: (v) => { own.value = { ...own.value, [i]: v }; tell(i); slider.onvalue?.(v, items[i]); } }), button({ kind: 'small', words: 'All the same again', key: `${key} all`, go: () => { own.value = null; chosen.value = null; tune(); slider.onvalue?.(shared.value, null); } })]); };
  tune();
  /** The branches: from each material to its part, from the parts together to the thing. */
  if (items.length) fits(tree, (room) => { const o = tree.getBoundingClientRect(); const spot = (el) => { const b = el.getBoundingClientRect(); return { l: b.left - o.left, r: b.right - o.left, y: (b.top + b.bottom) / 2 - o.top }; }; const tip = (x, y) => `M${x - 6} ${y - 5}L${x} ${y}L${x - 6} ${y + 5}`; const goal = end && spot(end); const lines = []; const last = leaves.map((li) => spot(li.lastElementChild)); const beside = goal && goal.y < Math.max(...last.map((p) => p.y)) + 12; const same = beside && last.find((p) => Math.abs(p.y - goal.y) < 12); if (same) goal.y = same.y; const n = (x) => x.toFixed(1);
    if (parts) leaves.forEach((li) => { const [a, b] = [spot(li.firstElementChild), spot(li.lastElementChild)]; lines.push(`M${n(a.r + 8)} ${n(b.y)}H${n(b.l - 10)}${tip(b.l - 10, b.y)}`); });
    if (goal && beside) { const x = goal.l - 34; for (const p of last) { const d = Math.sign(goal.y - p.y); const c = Math.min(10, Math.abs(goal.y - p.y)); lines.push(`M${n(p.r + 8)} ${n(p.y)}H${n(x - c)}L${n(x)} ${n(p.y + d * c)}V${n(goal.y)}`); } lines.push(`M${n(x)} ${n(goal.y)}H${n(goal.l - 10)}${tip(goal.l - 10, goal.y)}`); }
    else if (goal) { const x = room - 6; for (const p of last) lines.push(`M${n(p.r + 6)} ${n(p.y)}H${n(x - 8)}L${n(x)} ${n(p.y + 8)}V${n(goal.y - 8)}`); lines.push(`M${n(x)} ${n(goal.y - 8)}L${n(x - 8)} ${n(goal.y)}H${n(goal.r + 12)}M${n(goal.r + 18)} ${n(goal.y - 5)}L${n(goal.r + 12)} ${n(goal.y)}L${n(goal.r + 18)} ${n(goal.y + 5)}`); }
    canvas.setAttribute('viewBox', `0 0 ${room} ${tree.clientHeight}`); canvas.setAttribute('width', room); canvas.setAttribute('height', tree.clientHeight); set(canvas, s('path', { d: lines.join('') })); });
  return h('section.recipe', { key, only, not }, some(heading) && h(`h${level}.t22`, heading), items.length ? tree : h('p.quiet', empty), some(says) && (says instanceof Node ? says : h('p.soft', says)), items.length > 0 && slider && under);
}
/**
 * Quality of materials from 0 to 1,000, 500 is what shops sell: quality({ value, least, onvalue, words: 'Quality of all materials' }). Arrows move by 10, Page keys by 100, Home and End to the ends; it never goes below `least`, the stretch under it is hatched.
 * ends: the three words under it. says: what comes of it, words or a function of the value, then it follows the hand. off: why there is nothing to set, then only these words stand there.
 */
export function quality({ value = 500, least = 0, words = 'Quality of all materials', ends = ['weaker', 'like from a shop', 'stronger'], says = null, off = null, onvalue, key = heard(words), only, not } = {}) {
  if (some(off)) return h('p.quiet', { only, not }, off); const low = hold(Number(least) || 0, 0, 1000); const right = (v) => hold(Math.round((Number.isFinite(Number(v)) && v != null && v !== '' ? Number(v) : 500) / 10) * 10, Math.ceil(low / 10) * 10, 1000); let now = right(value);
  const out = h('b'); const told = h('p.soft', { 'aria-live': 'polite' }); const input = h('input', { type: 'range', min: 0, max: 1000, step: 10, value: now, key, ear: heard(words), oninput: () => { move(right(input.value)); }, onkeydown: (e) => { const to = { PageUp: now + 100, PageDown: now - 100, Home: low, End: 1000 }[e.key]; if (to == null) return; e.preventDefault(); move(right(to)); } });
  const box = h('div.quality', { only, not }, h('p.line', h('span', words), out), h('div.scale-of', low > 0 && h('i.lowest', { style: { width: `${low / 10}%` } }), h('i.shop-like'), input), list(ends).length > 0 && h('p.ends', { 'aria-hidden': 'true' }, list(ends).map((w) => h('small', w))), low > 0 && h('small.quiet', `Below ${num(low)} it does not work.`), some(typeof says === 'function' ? 'x' : says) && told);
  const show = () => { input.value = now; out.textContent = num(now); put(box, '--at', now / 1000); const text = typeof says === 'function' ? says(now) : says; if (heard(told.textContent) !== heard(text)) told.replaceChildren(...[text].flat().map((x) => (x instanceof Node ? x : String(x ?? '')))); input.setAttribute('aria-valuetext', [num(now), heard(text)].filter(Boolean).join(', ')); };
  const move = (to) => { if (to === now) { input.value = now; return; } now = to; show(); onvalue?.(now); };
  show(); return box;
}
/** +39% out of two values, for the labels of slots and rows. */
export const gain = (from, to) => (from && Number.isFinite(to / from) ? `${signed(Math.round((to / from - 1) * 100))}%` : '');
