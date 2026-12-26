// Line drawings of things and places: ship parts, goods, work, places, and what belongs to the player.
//
// Every function takes nothing and gives a new <svg class="step t-name"> with its own viewBox; the page gives it its size and
// its colors, by the same classes as the steps: .solid .shade .line .fine .glass .lamp. Drawn alike every time, without ids.
// The names begin with t- (t-map, t-ladder), as those of the steps do with s-, so that no rule of a page (.map, .ladder) meets them.
// Good from 192 x 120 down to 96 x 60. At 48 x 32 the page should leave out .fine and draw the lines 0.7 px wide.
import { s } from '../parts/base.mjs';
import { VIEW, add, block, cross, disc, dot, fine, flat, glass, lamp, less, light, line, path, picture as plain, round, seen, unit } from './draw-tools.mjs';
const { PI, cos, sin } = Math;

// --- Solids: what is round along any line, what has its corners anywhere, rings, balls, pipes. Each gives a list of elements, and what comes later covers what came before. ---
const r2 = (v) => +v.toFixed(2);
const spot = (p) => flat(p).map(r2).join(' ');
/** A shape with its line, one without a line, and a shade that lies over it. */
const shape = (d) => s('path.solid', { d });
const bare = (d) => s('path.solid', { d, style: { stroke: 'none' } });
const shade = (d, o) => s('path.shade', { d, opacity: +o.toFixed(3) });
/** Shades of the same strength in one element. Neighbours of nearly the same light melt together, so round things get bands and not a blur. */
const STEP = 0.022;
const bands = (list) => { const by = new Map(); for (const [d, o] of list) { const k = Math.round(o / STEP); by.set(k, (by.get(k) ?? '') + d); } return [...by].filter(([k]) => k > 0).map(([k, d]) => shade(d, k * STEP)); };
/** A circle anywhere: its middle, the direction it looks into, its radius. At the angles 0 and PI it is widest for us, at PI / 2 nearest to us. */
const circle = (c, n, r) => {
  let u = cross(n, VIEW); u = Math.hypot(...u) < 0.01 ? unit(cross(VIEW, [0, 0, 1])) : unit(u);
  let v = cross(n, u); if (dot(v, VIEW) < 0) v = v.map((x) => -x);
  const [ux, uy] = flat(u); const [vx, vy] = flat(v); const right = ux * vy - uy * vx > 0; const low = Math.abs(dot(n, VIEW)); const lean = r2(Math.atan2(uy, ux) * 180 / PI);
  const out = (t) => [0, 1, 2].map((i) => u[i] * Math.cos(t) + v[i] * Math.sin(t)); const at = (t) => add(c, out(t), r);
  const arc = (a, b) => (r < 0.01 ? '' : `A${r2(r)} ${r2(r * low)} ${lean} ${Math.abs(b - a) > PI + 1e-6 ? 1 : 0} ${right === b > a ? 1 : 0} ${spot(at(b))}`);
  return { c, n, r, at, out, arc, low, all: `M${spot(at(0))}${arc(0, PI)}${arc(PI, 2 * PI)}Z` };
};
/** Where between two angles it is lighter than k: a list of [from, to]. */
const above = (at, a, b, k, n) => {
  const out = []; let [p, was] = [a, at(a) > k]; let open = was ? a : null;
  for (let g = 1; g <= n; g++) { const q = a + (b - a) * g / n; const now = at(q) > k; if (now !== was) { let [x, y] = [p, q]; for (let i = 0; i < 10; i++) { const m = (x + y) / 2; if (at(m) > k === was) x = m; else y = m; } if (open === null) open = y; else { out.push([open, x]); open = null; } } [p, was] = [q, now]; }
  if (open !== null) out.push([open, b]); return out;
};
const peak = (at, a, b, n) => { let [best, most] = [a, -1]; for (let g = 0; g <= n; g++) { const q = a + (b - a) * g / n; const v = at(q); if (v > most) [best, most] = [q, v]; } return best; };
/**
 * The light on a strip between two circles k and l, each with its own range of angles and its own light. It comes in layers, one for
 * every step that it is lighter, so that the edges of the light run on from strip to strip. Gives for each layer the d of a path.
 */
const strip = (k, [ka, kb], kat, l, [la, lb], lat, n = 24, step = STEP) => {
  const out = []; const put = (p, q, u, v) => (q - p > PI * 0.99 || v - u > PI * 0.99 ? put(p, (p + q) / 2, u, (u + v) / 2) + put((p + q) / 2, q, (u + v) / 2, v) : `M${spot(k.at(p))}${k.arc(p, q)}L${spot(l.at(v))}${l.arc(v, u)}Z`);
  for (let i = 0; i < 20; i++) {
    const h = (i + 0.5) * step; let [x, y] = [above(kat, ka, kb, h, n), above(lat, la, lb, h, n)]; if (!x.length && !y.length) break;
    if (!x.length && y.length === 1) { const m = peak(kat, ka, kb, n); x = [[m, m]]; } else if (!y.length && x.length === 1) { const m = peak(lat, la, lb, n); y = [[m, m]]; } else if (x.length !== y.length) { const m = above((f) => (kat(ka + (kb - ka) * f) + lat(la + (lb - la) * f)) / 2, 0, 1, h, n); [x, y] = [[ka, kb], [la, lb]].map(([a, b]) => m.map((r) => r.map((f) => a + (b - a) * f))); }
    out.push(x.map(([p, q], j) => put(p, q, ...y[j])).join(''));
  }
  return out;
};
/** All strips of a body put together: one element for each layer, and for layers that cover the same only one. */
const layers = (strips, step = STEP) => { const d = []; for (const one of strips) one.forEach((v, i) => { d[i] = (d[i] ?? '') + v; }); const out = []; for (let i = 0; i < d.length; i++) { const from = i; while (d[i + 1] === d[from]) i++; out.push(shade(d[from], 1 - (1 - (i + 1) * step) / (1 - from * step))); } return out; };
/** The line of a circle: whole, or from one angle to another. bow is the half of it that is turned to us. */
const ring = (c, n, r, cls = 'fine') => s(`path.${cls}`, { d: circle(c, n, r).all });
const bow = (c, n, r, cls = 'fine', a = 0, b = PI) => { const k = circle(c, n, r); return s(`path.${cls}`, { d: `M${spot(k.at(a))}${k.arc(a, b)}` }); };
/** A round plate without thickness. */
const lid = (c, n, r, o = light(n)) => { const { all } = circle(c, n, r); return [shape(all), shade(all, o)]; };
/** A soft line through flat points; a piece much longer than its neighbours stays straight. Gives what follows the first point. */
const flow = (p, closed = false) => {
  const n = p.length; const at = (i) => p[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))]; const segs = closed ? n : n - 1; const far = (i) => Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]);
  const inside = (i) => closed || (i >= 0 && i < segs); const stiff = (i) => inside(i) && [i - 1, i + 1].some((x) => inside(x) && far(i) > 2.4 * far(x)); const way = (i) => { const l = far(i) || 1; return [(at(i + 1)[0] - at(i)[0]) / l, (at(i + 1)[1] - at(i)[1]) / l]; };
  const lean = (i) => { const [a, b] = [inside(i - 1), inside(i)]; if (!a || (b && stiff(i))) return way(i); if (!b || stiff(i - 1)) return way(i - 1); const [d, e] = [far(i - 1), far(i)]; const [u, v] = [way(i - 1), way(i)]; const x = u[0] * e + v[0] * d; const y = u[1] * e + v[1] * d; const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  return Array.from({ length: segs }, (_, i) => { const [a, b] = [at(i), at(i + 1)]; if (n < 3 || stiff(i)) return `L${b.map(r2).join(' ')}`; const [u, v, l] = [lean(i), lean(i + 1), far(i) / 3]; return `C${[a[0] + u[0] * l, a[1] + u[1] * l, b[0] - v[0] * l, b[1] - v[1] * l, ...b].map(r2).join(' ')}`; }).join('');
};
/**
 * A round body along a line. It starts at o and runs into the direction dir (length 1), and rings says [how far, how wide].
 * Two rings at the same place make a step. A third value in a ring (1) says that the body goes on round there, without an edge.
 * With light it is no body but a beam or a flame: only its outline, as a pane of glass.
 */
const turned = (o, dir, rings, { cap = true, tone = 0, parts = 6, light: beam = false } = {}) => {
  if (dot(dir, VIEW) < 0) { const end = rings.at(-1)[0]; o = add(o, dir, end); dir = dir.map((v) => -v); rings = rings.map(([t, r, soft]) => [end - t, r, soft]).reverse(); }
  const near = Math.max(1e-4, dot(dir, VIEW)); const side = Math.sqrt(1 - near * near) || 1e-4; const out = []; const step = Math.max(...rings.map(([, r]) => r)) < 7 ? STEP * 2 : STEP;
  const k = rings.map(([t, r]) => circle(add(o, dir, t), dir, r)); const slope = (i) => (rings[i][1] - rings[i + 1][1]) / (rings[i + 1][0] - rings[i][0] || 1e-6);
  let i = 0;
  while (i < rings.length - 1) {
    if (rings[i + 1][0] - rings[i][0] < 1e-4) { i++; continue; }
    let j = i + 1; while (j < rings.length - 1 && rings[j][2] && rings[j + 1][0] - rings[j][0] > 1e-4) j++;
    // the outline of the round piece from ring i to ring j. how: 1 and more is turned away from us, -1 and less is seen all round
    const how = Array.from({ length: j - i + 1 }, (_, x) => { const m = i + x; const sl = m === i ? slope(i) : m === j ? slope(j - 1) : Math.tan((Math.atan(slope(m - 1)) + Math.atan(slope(m))) / 2); return -sl * near / side; });
    const lefts = []; const rights = []; let start = null; let end = null; const mix = (m, f, w) => { const [p, q] = [flat(k[m].at(w)), flat(k[m + 1].at(w))]; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]; }; const lean = (v) => Math.asin(Math.max(-1, Math.min(1, v)));
    for (let x = 0; x < how.length; x++) {
      if (Math.abs(how[x]) < 1) { const a = Math.asin(how[x]); lefts.push(flat(k[i + x].at(a))); rights.push(flat(k[i + x].at(PI - a))); }
      if (x + 1 === how.length) break; const f = (v) => (v - how[x]) / (how[x + 1] - how[x]); const [a, b] = [lean(how[x]), lean(how[x + 1])]; if (how[x] >= 1 && how[x + 1] < 1) start = mix(i + x, f(1), PI / 2);
      const s = Math.ceil(Math.abs(b - a) / 0.3); for (let g = 1; g < s; g++) { const w = a + (b - a) * g / s; const c = f(Math.sin(w)); lefts.push(mix(i + x, c, w)); rights.push(mix(i + x, c, PI - w)); }
      if (how[x] > -1 && how[x + 1] <= -1) { end = mix(i + x, f(-1), -PI / 2); break; }
    }
    const say = (p) => p.map(r2).join(' '); const [first, last] = [how[0], how.at(-1)].map((v) => Math.asin(Math.max(-1, Math.min(1, v)))); const back = [...lefts].reverse();
    if (lefts.length || (start && end)) {
      let d;
      if (start && end) d = `M${say(start)}${flow([start, ...rights, end, ...back], true)}Z`;
      else if (start) d = `M${say(rights.at(-1))}${k[j].arc(PI - last, last)}${flow([...back, start, ...rights])}Z`;
      else if (end) d = `M${say(lefts[0])}${k[i].arc(first, PI - first)}${flow([...rights, end, ...back])}Z`;
      else d = `M${say(lefts[0])}${k[i].arc(first, PI - first)}${flow(rights)}${k[j].arc(PI - last, last)}${flow(back)}Z`;
      if (beam) { out.push(s('path.glass', { d })); i = j; continue; }
      out.push(shape(d));
    } else if (how[0] <= -1) out.push(shape(k[i].all)); // a cone that is open to us: all of it is seen
    const tones = []; const range = (m) => { const a = lean(how[m - i]); return [a, PI - a]; }; const lit = (m) => { const sl = -how[m - i] * side / near; const l = Math.hypot(1, sl); return (w) => light(k[m].out(w).map((v, x) => (v + dir[x] * sl) / l)) + tone; };
    for (let m = i; m < j; m++) if (how[m - i] < 1 || how[m - i + 1] < 1) tones.push(strip(k[m], range(m), lit(m), k[m + 1], range(m + 1), lit(m + 1), parts * 4, step));
    out.push(layers(tones, step));
    const next = rings[j + 1]; if ((cap || j < rings.length - 1) && rings[j][1] > 0.01 && (!next || next[0] - rings[j][0] < 1e-4)) out.push(lid(k[j].c, dir, rings[j][1], light(dir) + tone));
    i = j;
  }
  return out;
};
/** A round bar or a piece of a cone from a to b. */
const tube = (a, b, ra, rb = ra, more) => { const d = less(b, a); return turned(a, unit(d), [[0, ra], [Math.hypot(...d), rb]], more); };
/** How a body is rounded off from the radius r to nothing over the length l: rings for turned, from t on. Backwards with back. */
const nose = (t, r, l, { back = false, n = Math.max(9, Math.round(r / 2.5)), to = 0, soft = 1 } = {}) => { const list = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * PI / 2 * (1 - to); return [r2(t + l * Math.sin(a) / Math.sin(PI / 2 * (1 - to))), r2(r * Math.cos(a)), 1]; }); if (back) return list.map(([x, w]) => [r2(2 * t + l - x), w, 1]).reverse().map(([x, w], i, all) => (i === all.length - 1 ? [x, w, soft] : [x, w, 1])); list[0][2] = soft; return list; };
const SUN = unit([0.057, 0.514, 0.856]);
/** What of the ball is lighter: the cap round the sun that reaches down to k (1 is nothing, 0 is half the ball). */
const cap = (c, r, k, sun = SUN) => {
  const small = circle(add(c, sun, r * k), sun, r * Math.sqrt(1 - k * k)); const v = small.out(PI / 2); const low = -k * dot(sun, VIEW) / (Math.sqrt(1 - k * k) * dot(v, VIEW));
  if (low <= -1) return small.all; const a = Math.asin(Math.min(1, low)); const [x, y] = [small.at(a), small.at(PI - a)];
  const [p, q, m] = [flat(x), flat(y), flat(c)]; const [sx, sy] = flat(sun); const turn = (q[0] - p[0]) * sy - (q[1] - p[1]) * sx; const mid = ((p[0] + q[0]) / 2 - m[0]) * sx + ((p[1] + q[1]) / 2 - m[1]) * sy;
  return `M${spot(x)}${small.arc(a, PI - a)}A${r} ${r} 0 ${mid < 0 ? 1 : 0} ${turn < 0 ? 1 : 0} ${spot(x)}Z`;
};
/** A ball with its light in steps. */
const ball = (c, r, { tone = 0.05, steps = [[0.12, 0.04], [0.5, 0.045], [0.8, 0.045]] } = {}) => { const [x, y] = flat(c).map(r2); return [s('circle.solid', { cx: x, cy: y, r }), s('circle.shade', { cx: x, cy: y, r, opacity: tone }), steps.map(([k, o]) => shade(cap(c, r, k), o))]; };
/** A band round a ball, between two heights over its middle line (in degrees), with the pole n: what we see of it. */
const band = (c, r, n, a, b) => {
  const near = dot(n, VIEW); const side = Math.sqrt(1 - near * near); const edge = (deg) => { const w = deg * PI / 180; const k = circle(add(c, n, r * Math.sin(w)), n, r * Math.cos(w)); const q = -Math.tan(w) * near / side; const from = Math.asin(Math.max(-1, Math.min(1, q))); return { k, from, none: q >= 1 }; };
  const [p, q] = [edge(a), edge(b)]; if (p.none || q.none) return ''; const around = (u, v) => { const [x, y] = [flat(u), flat(v)]; const m = flat(c); return `A${r} ${r} 0 0 ${(x[0] - m[0]) * (y[1] - m[1]) - (x[1] - m[1]) * (y[0] - m[0]) > 0 ? 1 : 0} ${spot(v)}`; };
  return `M${spot(p.k.at(p.from))}${p.k.arc(p.from, PI - p.from)}${around(p.k.at(PI - p.from), q.k.at(PI - q.from))}${q.k.arc(PI - q.from, q.from)}${around(q.k.at(q.from), p.k.at(p.from))}Z`;
};
/** A round roof over the circle at c. */
const dome = (c, r, h = r, { n = 8, tone = 0 } = {}) => turned(c, [0, 0, 1], [[0, r], ...nose(0, r, h, { n }).slice(1)], { tone });
/** A hole in a level top: dark inside, and its far wall lit. */
const hole = (c, r, deep, o = 0.2) => { const Z = [0, 0, 1]; const [a, b] = [circle(c, Z, r), circle(add(c, Z, -deep), Z, r)]; const f = Math.asin(Math.min(1, deep * 0.866 / r)); return [shape(a.all), shade(`M${spot(a.at(PI - f))}${a.arc(PI - f, 2 * PI + f)}${f < PI / 2 - 0.01 ? b.arc(2 * PI - f, PI + f) : ''}Z`, o)]; };
/** Which corners make the sides of a solid without dents, each with the direction it looks into. */
const sides = (pts) => {
  const mid = pts.reduce((a, p) => add(a, p, 1 / pts.length), [0, 0, 0]); const found = [];
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) for (let k = j + 1; k < pts.length; k++) {
    let n = cross(less(pts[j], pts[i]), less(pts[k], pts[i])); const l = Math.hypot(...n); if (l < 1e-6) continue; n = n.map((v) => v / l); if (dot(n, less(pts[i], mid)) < 0) n = n.map((v) => -v);
    const d = dot(n, pts[i]); if (pts.some((p) => dot(n, p) > d + 1e-3) || found.some((f) => dot(f.n, n) > 0.99995 && Math.abs(f.d - d) < 1e-2)) continue;
    const on = pts.map((p, x) => [x, p]).filter(([, p]) => dot(n, p) > d - 1e-3); const c = on.reduce((a, [, p]) => add(a, p, 1 / on.length), [0, 0, 0]); const u = unit(less(on[0][1], c)); const v = cross(n, u);
    found.push({ n, d, on: on.map(([x, p]) => [Math.atan2(dot(less(p, c), v), dot(less(p, c), u)), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x) });
  }
  return found;
};
const outline = (pts) => { // the corners that lie outermost in the picture, in their order
  const p = pts.map(flat).sort((a, b) => a[0] - b[0] || a[1] - b[1]); const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && turn(h.at(-2), h.at(-1), q) <= 1e-6) h.pop(); h.push(q); } h.pop(); return h; };
  return `M${[...half(p), ...half([...p].reverse())].map((q) => q.map(r2).join(' ')).join('L')}Z`;
};
/** A solid without dents through these corners, whatever their order: a cut gem, a boulder, a cabin. edge says how its inner edges are drawn (line, fine, or nothing). */
const cut = (pts, { edge = 'line', tone = 0 } = {}) => {
  const f = sides(pts).filter(({ n }) => seen(n)); const times = new Map(); for (const { on } of f) on.forEach((a, i) => { const b = on[(i + 1) % on.length]; const key = a < b ? `${a} ${b}` : `${b} ${a}`; times.set(key, (times.get(key) ?? 0) + 1); });
  const inner = [...times].filter(([, n]) => n > 1).map(([key]) => { const [a, b] = key.split(' ').map((x) => spot(pts[x])); return `M${a}L${b}`; }).join('');
  return [shape(outline(pts)), f.map(({ n, on }) => shade(path(on.map((x) => pts[x])), Math.max(0.01, light(n) + tone))), edge && inner && s(`path.${edge}`, { d: inner })];
};
/** A bent plate of armor between two rows of corners, as many in the back as in front, in the same order. Its upper sides are a little lighter than usual. all is its outline alone, skin the plate. */
const shell = (back, front, { tone = 0, edge = 'fine' } = {}) => {
  const n = back.length; const mid = [...back, ...front].reduce((a, p) => add(a, p, 1 / (2 * n)), [0, 0, 0]); const all = outline([...back, ...front]); const lit = []; const on = [];
  for (let i = 0; i < n - 1; i++) { const q = [back[i], back[i + 1], front[i + 1], front[i]]; let m = unit(cross(less(q[2], q[0]), less(q[3], q[1]))); const c = q.reduce((a, p) => add(a, p, 0.25), [0, 0, 0]); if (dot(m, less(c, mid)) < 0) m = m.map((v) => -v); on.push(seen(m)); if (on[i]) lit.push(shade(path(q), light(m) + tone + (m[2] > 0.8 ? 0.035 : m[0] > 0.5 ? -0.02 : 0))); }
  return { all, skin: [shape(all), lit, s(`path.${edge}`, { d: on.map((v, i) => (i && v && on[i - 1] ? path([back[i], front[i]], false) : '')).join('') })] };
};
/** What can be seen of a side through an opening: the d of the part of pts that lies within win in the picture. The opening must have no dents. */
const within = (win, pts) => {
  const w = win.map(flat); const turn = Math.sign(w.reduce((m, p, i) => { const q = w[(i + 1) % w.length]; return m + p[0] * q[1] - q[0] * p[1]; }, 0)); let list = pts.map(flat);
  w.forEach((a, i) => { const b = w[(i + 1) % w.length]; const far = (p) => turn * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])); list = list.flatMap((p, j) => { const q = list[(j + 1) % list.length]; const [m, n] = [far(p), far(q)]; const cross = m * n < 0 ? [[p[0] + (q[0] - p[0]) * m / (m - n), p[1] + (q[1] - p[1]) * m / (m - n)]] : []; return m >= 0 ? [p, ...cross] : cross; }); });
  return list.length > 2 ? `M${list.map((p) => p.map(r2).join(' ')).join('L')}Z` : '';
};
/** Numbers from 0 to 1 that look like chance and are the same every time. */
const chance = (seed) => { let a = seed * 7919 + 13; return () => { a = (a + 0x6D2B79F5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
/** An edge that is not even: a circle of the radius r round the middle of the picture, with waves on it, each [how many go round, how high]. With gusts they are higher here and lower there. */
const uneven = (r, waves, seed, { gusts = 0, n = 120 } = {}) => { const f = chance(seed); const w = waves.map(([k, h]) => [k, h, f() * 2 * PI]); const g = [2, 3].map((k) => [k, f() * 2 * PI]); return `M${Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI; const q = r + (1 - gusts / 2 + gusts * g.reduce((m, [k, p]) => m + Math.sin(k * a + p), 0) / 1.4) * w.reduce((m, [k, h, p]) => m + h * Math.sin(k * a + p), 0); return [q * Math.cos(a), q * Math.sin(a)].map(r2).join(' '); }).join('L')}Z`; };
/** The corners of a stone: a ball of the half widths r round c that was cut flat from many sides. Another seed is another stone. flats are sides that it shall have: [direction, how far from its middle], where 1 is its half width. */
const stone = (seed, c, r, { n: many = 15, rough = 0.16, flats: more = [] } = {}) => {
  const f = chance(seed); const flats = Array.from({ length: many }, (_, i) => { const z = 1 - 2 * (i + 0.5) / many; const a = i * 2.39996 + f() * 0.7; const w = Math.sqrt(1 - z * z); return { n: unit([w * Math.cos(a) + (f() - 0.5) * 0.35, w * Math.sin(a) + (f() - 0.5) * 0.35, z + (f() - 0.5) * 0.35]), d: 1 - f() * rough }; }); for (const [m, d] of more) flats.push({ n: unit(m), d }); const n = flats.length; const out = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) { const [A, B, C] = [flats[i], flats[j], flats[k]]; const bc = cross(B.n, C.n); const det = dot(A.n, bc); if (Math.abs(det) < 1e-4) continue; const p = [0, 1, 2].map((x) => (A.d * bc[x] + B.d * cross(C.n, A.n)[x] + C.d * cross(A.n, B.n)[x]) / det); if (Math.hypot(...p) < 1.7 && flats.every((g) => dot(g.n, p) < g.d + 1e-6)) out.push(p.map((v, x) => c[x] + v * r[x])); }
  return out;
};
/**
 * What a flat outline becomes when it is drawn out along x, y or z, from a to b. The outline may have dents. Its corners are
 * [y, z] along x, [x, z] along y, [x, y] along z; a third value (1) says that it is round at this corner, so that there is no edge.
 * Instead of the letter a frame can be given, { o, u, v, n }: where it stands, the ways of the two values, and the way it is drawn out.
 */
const drawn = (axis, a, b, corners, { tone = 0, front = true } = {}) => {
  const { o: O = [0, 0, 0], u: U, v: V, n: N } = { x: { u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] }, y: { u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] }, z: { u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] } }[axis] ?? axis;
  const way = ([p, q]) => add(add([0, 0, 0], U, p), V, q); const put = (d) => (c) => add(add(O, way(c)), N, d); const area = corners.reduce((m, [p, q], i) => { const [p2, q2] = corners[(i + 1) % corners.length]; return m + p * q2 - p2 * q; }, 0);
  const list = area < 0 ? [...corners].reverse() : corners; const n = list.length;
  const wall = list.map(([p, q], i) => { const [p2, q2] = list[(i + 1) % n]; const l = Math.hypot(p2 - p, q2 - q) || 1; const o = way([(q2 - q) / l, -(p2 - p) / l]); return { i, o, on: seen(o), deep: dot(VIEW, put(b)([(p + p2) / 2, (q + q2) / 2])) }; });
  // neighbours that are round belong together and are drawn as one piece
  const runs = []; const free = new Set(wall.filter((w) => w.on).map((w) => w.i));
  while (free.size) { let i = [...free][0]; for (let g = 0; g < n && list[i][2] && free.has((i + n - 1) % n); g++) i = (i + n - 1) % n; const run = [i]; free.delete(i); while (list[(run.at(-1) + 1) % n][2] && free.has((run.at(-1) + 1) % n)) { run.push((run.at(-1) + 1) % n); free.delete(run.at(-1)); } runs.push(run); }
  runs.sort((p, q) => Math.max(...p.map((x) => wall[x].deep)) - Math.max(...q.map((x) => wall[x].deep)));
  const [A, B] = [put(a), put(b)]; const out = runs.map((run) => { const ends = [...run, (run.at(-1) + 1) % n].map((x) => list[x]); return [shape(path([...ends.map(A), ...ends.map(B).reverse()])), bands(run.map((x) => { const [p, q] = [list[x], list[(x + 1) % n]]; return [path([A(p), A(q), B(q), B(p)]), light(wall[x].o) + tone]; }))]; });
  const face = path(list.map(B)); return [out, front && [shape(face), shade(face, light(N) + tone)]];
};
/** A frame for things that stand before us and turn a little to the right, like the page and the tag: o is its middle, lean says how far it leans back. on(frame)(a, b, d) is a point of it. */
const upright = (o = [0, 0, 0], { turn = 25, lean = 0 } = {}) => { const [c, d] = [Math.cos(turn * PI / 180), Math.sin(turn * PI / 180)]; const [f, g] = [Math.cos(lean * PI / 180), Math.sin(lean * PI / 180)]; const m = [c, d, 0]; const u = [d, -c, 0]; return { o, u, v: [-m[0] * g, -m[1] * g, f], n: [m[0] * f, m[1] * f, g] }; };
const on = ({ o, u, v, n }) => (a, b, d = 0) => add(add(add(o, u, a), v, b), n, d);
/** Corners of an arc for drawn: middle, radius, from and to in degrees. */
const arcs = (x, y, r, a, b, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * PI / 180; return [r2(x + r * Math.cos(t)), r2(y + r * Math.sin(t)), i > 0 && i < n ? 1 : 0]; });
/** A flat ring: middle, direction, outer and inner radius, how deep it is. part ('back' or 'front') gives one half, so that something can stand in it. */
const hoop = (c, n, R, r, h, { part, tone = 0, parts = 8 } = {}) => {
  if (dot(n, VIEW) < 0) n = n.map((v) => -v);
  const near = add(c, n, h / 2); const far = add(c, n, -h / 2); const [NO, NI, FO, FI] = [circle(near, n, R), circle(near, n, r), circle(far, n, R), circle(far, n, r)];
  const shift = h * Math.sqrt(1 - NO.low ** 2) / (2 * r * NO.low); const f = Math.asin(Math.min(1, shift)); const out = [];
  const wall = (a, b, one, two, sign) => { const lit = (w) => light(one.out(w).map((v) => v * sign)) + tone; return layers([strip(one, [a, b], lit, two, [a, b], lit, parts * 4)]); };
  if (part !== 'front') { // the inner side that we see through the hole
    if (shift >= 1) out.push(shape(NI.all)); else { const e = part ? 0 : f; out.push(bare(`M${spot(NI.at(PI - e))}${NI.arc(PI - e, 2 * PI + e)}L${spot(FI.at(2 * PI - e))}${FI.arc(2 * PI - e, PI + e)}Z`), wall(PI + f, 2 * PI - f, NI, FI, -1), s('path.line', { d: `M${spot(FI.at(PI + f))}${FI.arc(PI + f, 2 * PI - f)}` })); }
  }
  if (part !== 'back') out.push(shape(`M${spot(NO.at(0))}${NO.arc(0, PI)}L${spot(FO.at(PI))}${FO.arc(PI, 0)}Z`), wall(0, PI, NO, FO, 1));
  const face = part ? ((a, b) => `M${spot(NO.at(a))}${NO.arc(a, b)}L${spot(NI.at(b))}${NI.arc(b, a)}Z`)(...(part === 'back' ? [PI, 2 * PI] : [0, PI])) : NO.all + NI.all;
  const flatly = s('path.solid', { d: face, 'fill-rule': 'evenodd', style: { stroke: 'none' } }); out.push(flatly, s('path.shade', { d: face, 'fill-rule': 'evenodd', opacity: +(light(n) + tone).toFixed(3) }));
  const [a, b] = part === 'back' ? [PI, 2 * PI] : part === 'front' ? [0, PI] : [0, 0]; out.push(part ? [bow(near, n, R, 'line', a, b), bow(near, n, r, 'line', a, b)] : [ring(near, n, R, 'line'), ring(near, n, r, 'line')]);
  return out;
};
/** A soft line through points of the room. A fourth value goes along with them: for pipe it is how wide the pipe is there. */
const soft = (pts, n = 9) => pts.flatMap((p, i) => { if (i === pts.length - 1) return [p]; const [a, b, c, d] = [pts[i - 1] ?? p, p, pts[i + 1], pts[i + 2] ?? pts[i + 1]]; return Array.from({ length: n }, (_, k) => { const t = k / n; return p.map((_, x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t * t * t)); }); });
/** A pipe or a cable along a line through the room, as thick as r, or from r[0] to r[1], or as the fourth value of its points says. Its light is on the upper side. ends: round (true), cut off (false), or for each end how round it is: 0.5 is a pipe that stands upright on a floor. */
const pipe = (pts, r, { tone = 0.09, ends = true } = {}) => {
  const p = pts.map(flat); const wide = (i) => (r == null ? pts[i][3] : Array.isArray(r) ? r[0] + (r[1] - r[0]) * i / (p.length - 1) : r); const dir = p.map((_, i) => { const [a, b] = [p[Math.max(0, i - 1)], p[Math.min(p.length - 1, i + 1)]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
  const off = (k) => p.map(([x, y], i) => [x - dir[i][1] * wide(i) * k, y + dir[i][0] * wide(i) * k]); const say = (q) => q.map(r2).join(' '); const [a, b] = [off(1), off(-1)]; const how = Array.isArray(ends) ? ends : [+ends, +ends]; const end = (i, q) => { const k = how[i ? 1 : 0]; return k ? `A${r2(wide(i))} ${r2(wide(i) * k)} ${k === 1 ? 0 : r2(Math.atan2(dir[i][0], -dir[i][1]) * 180 / PI)} 0 0 ${say(q)}` : `L${say(q)}`; };
  const up = dir.reduce((m, [x]) => m + x, 0) < 0 ? 1 : -1; const mid = off(0.15 * up); const upper = up > 0 ? a : b; const all = `M${say(a[0])}${flow(a)}${end(p.length - 1, b.at(-1))}${flow([...b].reverse())}${end(0, a[0])}Z`;
  return [shape(all), shade(all, tone), shade(`M${say(upper[0])}${flow(upper)}L${say(mid.at(-1))}${flow([...mid].reverse())}Z`, 0.07)];
};
/** A sign of light along a line through the room, w wide: a pulse, a way, an arrow. It grows and shrinks with the drawing, unlike a line. */
const trace = (pts, w) => {
  const p = pts.map(flat); const n = p.length; const way = (i) => { const l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) || 1; return [(p[i + 1][0] - p[i][0]) / l, (p[i + 1][1] - p[i][1]) / l]; };
  const off = p.map(([x, y], i) => { const [u, v] = [way(Math.max(0, i - 1)), way(Math.min(n - 2, i))]; const [a, b] = [-(u[1] + v[1]), u[0] + v[0]]; const k = w / Math.max(0.5, (a * a + b * b) / 2); return [[x + a * k / 2, y + b * k / 2], [x - a * k / 2, y - b * k / 2]]; });
  return s('path.lamp', { d: `M${[...off.map(([a]) => a), ...off.map(([, b]) => b).reverse()].map((q) => q.map(r2).join(' ')).join('L')}Z` });
};
/** The hollow side of a dish: its rim lies round c and looks into the direction n, r wide and deep in the middle. */
const bowl = (c, n, r, deep, { rings = Math.max(5, Math.round(r / 4)) } = {}) => {
  const k = Array.from({ length: rings + 1 }, (_, i) => { const w = 1 - i / rings; return circle(add(c, n, -deep * (1 - w * w)), n, Math.max(0.01, r * w)); }); const lit = (i) => (t) => light(unit(add(n, k[i].out(t), -2 * deep / r * (1 - i / rings))));
  const dark = peak((t) => 1 - lit(0)(t), 0, 2 * PI, 120); const all = [dark, dark + 2 * PI];
  return [shape(k[0].all), layers(k.slice(1).map((_, i) => strip(k[i], all, lit(i), k[i + 1], all, lit(i + 1), 48)))];
};
/** The same bodies with a heavier outline round all of them together, so that one thing stands out in a crowd: their lines once more below them, stronger. */
const bold = (...parts) => { const all = parts.flat(Infinity).filter(Boolean); return [all.filter((e) => e.classList.contains('solid')).map((e) => { const c = e.cloneNode(); c.style.strokeWidth = '2.6px'; c.style.strokeOpacity = '1'; return c; }), all]; };
/** A leaf along a line through the room, w wide in its middle and folded along it. sharp says where it is widest (0.5 is its middle). */
const leaf = (pts, w, { fold = 0.35, sharp = 0.42 } = {}) => {
  const c = soft(pts, 5); const n = c.length - 1; const run = less(c[n], c[0]); const across = unit([-run[1], run[0], 0]); const wide = (i) => { const t = i / n; return w * Math.sin(PI * t ** (Math.log(0.5) / Math.log(sharp))) ** 0.8; };
  const rim = (k) => c.map((p, i) => add(add(p, across, k * wide(i)), [0, 0, 1], fold * wide(i))); const [a, b] = [rim(1), rim(-1)]; const mid = c.map((p) => flat(p)); const say = (q) => q.map(r2).join(' ');
  const half = (e, k) => { const m = Math.round(n * 0.4); let o = cross(less(c[m + 1], c[m]), less(e[m], c[m])); o = unit(o[2] < 0 ? o.map((v) => -v) : o); return shade(`M${say(mid[0])}${flow(mid)}${flow([...e.map(flat)].reverse())}Z`, light(o) + (k > 0 ? 0.03 : -0.02)); };
  return [shape(`M${say(mid[0])}${flow(a.map(flat))}${flow([...b.map(flat)].reverse())}Z`), half(a, 1), half(b, -1), s('path.fine', { d: `M${say(mid[0])}${flow(mid.slice(0, -1))}` })];
};
/** Points on a side of a box: on the left one (y stands still), the right one (x), the top (z). left(20)([0, 5], [9, 5]) are two points of the room. */
const left = (y) => (...list) => list.map(([x, z]) => [x, y, z]);
const right = (x) => (...list) => list.map(([y, z]) => [x, y, z]);
const top = (z) => (...list) => list.map(([x, y]) => [x, y, z]);

// --- The drawings ---
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const picture = (box, name, ...kids) => plain(box, `t-${name}`, kids);
/** A flat piece through points of the room, as light as o. */
const plate = (o, ...pts) => { const d = path(pts); return [shape(d), shade(d, o)]; };
/** A flat shape straight on the picture, for signs: glows like a lamp. */
const sign = (d) => s('path.lamp', { d });
const drop = (d) => s('path.glass', { d });
/** A shield generator: the machine and, before it, what it makes. */
export function shield() {
  const [e, n] = [[0.9063, -0.4226, 0], [0.4226, 0.9063, 0]]; const H = 100; const W = 40; const C = [-15.5, 58, 1];
  const at = (a, z, back = 0) => add(add(add(C, e, a), n, 9 * (1 - (a / W) ** 2) - back), [0, 0, 1], z);
  const wide = (z) => (z > 0.52 * H ? W : W * (1 - (1 - z / (0.52 * H)) ** 2.3)); const zs = times(12, (i) => 0.52 * H * i / 11);
  const edge = (k, back) => { const m = 0.5 * H; const p = (a, z) => at(a * k, m + (z - m) * k, back); return path([...times(13, (i) => p(-W + 2 * W * i / 12, H - 6 * (1 - Math.abs(i - 6) / 6))), ...[...zs].reverse().map((z) => p(wide(z), z)), ...zs.slice(1).map((z) => p(-wide(z), z))]); };
  return picture('-92 -83 184 118', 'shield', block(-56, 62, -66, 30, 0, 8), block(-48, 54, -58, 22, 8, 42), times(9, (i) => fine(...right(54)([-50 + i * 8, 15], [-50 + i * 8, 35]))), turned([14, -20, 42], [0, 0, 1], [[0, 26], [5, 26], [5, 19], [12, 19], [12, 10], [18, 10]]), lamp([62, 20, 4]), lamp([62, 10, 4]),
    shape(edge(1, 5)), shade(edge(1, 5), 0.2), shape(edge(1, 0)), shade(edge(1, 0), 0.1), s('path.glass', { d: edge(0.76, 0) }));
}
/** A power plant: a bolt that stands in glass between two drums. */
export function power() {
  const post = (x, y) => [tube([x, y, 7], [x, y, 84], 6), tube([x, y, 30], [x, y, 36], 8), tube([x, y, 60], [x, y, 66], 8)];
  const [x, y] = flat([0, 0, 0]); const bolt = [[5, -16], [-10, 2], [-2, 2], [-5, 17], [10, -4], [2, -4]].map(([a, b]) => `${x + a} ${y + b - 32}`).join('L');
  return picture('-78 -108 155 148', 'power', block(-52, 52, -52, 52, 0, 7), post(34, -34), post(-34, 34), turned([0, 0, 7], [0, 0, 1], [[0, 41], [16, 41], [20, 34]]), tube([0, 0, 27], [0, 0, 78], 28), s('path.glass', { d: circleWall(28, 27, 78) }), sign(`M${bolt}Z`), turned([0, 0, 78], [0, 0, 1], [[0, 34], [4, 41], [18, 41], [23, 32]]), turned([0, 0, 101], [0, 0, 1], [[0, 14], [6, 14]]), lamp([52, 40, 3.5]), lamp([52, 28, 3.5]));
}
const circleWall = (r, z0, z1) => { const [a, b] = [circle([0, 0, z0], [0, 0, 1], r), circle([0, 0, z1], [0, 0, 1], r)]; return `M${flat(a.at(0)).join(' ')}${a.arc(0, PI)}L${flat(b.at(PI)).join(' ')}${b.arc(PI, 0)}Z`; };
/** A cooler: thin plates on pipes and a fan before them. */
export function cooler() {
  const Y = [0, 1, 0]; const blade = (i) => { const p = (r, t) => [r * cos(i / 7 * 2 * PI + t), 50, 36 + r * sin(i / 7 * 2 * PI + t)]; return fine(p(8, 0), p(14, 0.25), p(21, 0.4), p(28, 0.45)); };
  return picture('-66 -96 134 133', 'cooler', block(-30, 30, -48, 30, 0, 6), block(-32, 32, -46, 32, 6, 66), times(6, (i) => block(-38, 38, -52, 38, 11 + i * 11, 15 + i * 11)), [-32, 4].flatMap((y) => [-19, 19].map((x) => turned([x, y, 70], [0, 0, 1], [[0, 7], [6, 7], ...nose(6, 7, 5).slice(1)]))),
    block(-38, 38, 38, 50, -2, 74), lid([0, 50, 36], Y, 32, 0.03), ring([0, 50, 36], Y, 28), times(7, blade), lid([0, 50, 36], Y, 8, 0.2), [[-32, 4], [32, 4], [-32, 68], [32, 68]].map(([x, z]) => lamp([x, 50, z], 1.4)));
}
/** A quantum drive: rings in a row round a core of light. */
export function quantum() {
  const Y = [0, 1, 0]; const wheel = (y, R, r) => [hoop([0, y, 0], Y, R, r, 9), times(3, (i) => { const a = i / 3 * 2 * PI + 0.5; const p = (k) => [k * cos(a), y + 4, k * sin(a)]; return line(p(13), p(r)); })];
  const core = (y0, y1) => [turned([0, y0, 0], Y, [[0, 12], [y1 - y0, 12]], { cap: false }), turned([0, y0, 0], Y, [[0, 12], [y1 - y0, 12]], { light: true })];
  return picture('-66 -46 134 126', 'quantum', block(-22, 22, -62, 66, -54, -46), block(-14, 14, -46, -38, -46, -28), turned([0, -92, 0], Y, [...nose(0, 13, 34, { back: true }), [42, 13]]), wheel(-42, 30, 24), core(-41, 0), wheel(0, 37, 30), core(1, 42), wheel(42, 44, 36), turned([0, 43, 0], Y, [[0, 13], [14, 13], [14, 18], [23, 18], [23, 11], [30, 9]]));
}
/** A jump drive: a ball of light that turns in two rings. */
export function jump() {
  const [a, b] = [unit([0.35, 1, 0.1]), unit([-0.5, 0.25, 1])]; const O = [0, 0, 0]; const [x, y] = flat(O);
  return picture('-55 -56 110 142', 'jump', disc(48, -57, 9), round(39, -57), times(5, (i) => { const t = PI * (0.1 + 0.2 * i); return lamp([44 * cos(t - PI / 4), 44 * sin(t - PI / 4), -57], 1.4); }), turned([0, 0, -57], [0, 0, 1], [[0, 15], [6, 9]]), hoop(O, a, 53, 45, 10, { part: 'back' }), hoop(O, b, 40, 34, 8, { part: 'back' }), ball(O, 21), s('circle.glass', { cx: x, cy: y, r: 21 }), hoop(O, b, 40, 34, 8, { part: 'front' }), hoop(O, a, 53, 45, 10, { part: 'front' }));
}
/** A radar: a dish that looks up to the left. */
export function radar() {
  const n = unit([-0.62, 0.62, 0.72]); const C = [-10, 10, 72]; const f = add(C, n, 36); const k = circle(C, n, 48); const hub = add(C, n, -31);
  return picture('-53 -104 106 132', 'radar', block(-36, 36, -36, 36, 0, 8), turned([0, 0, 8], [0, 0, 1], [[0, 26], [7, 26], [7, 13], [36, 8]]), turned(add(C, n, -34), n, [[0, 11], [18, 11], [18, 14], [20, 22, 1], [24, 34, 1], [29, 43, 1], [34, 48]], { cap: false }), ball(hub, 11), bowl(C, n, 48, 15), ring(add(C, n, -9.6), n, 29), [0.3, 2.4, 4.5].map((a) => line(k.at(a), f)), tube(add(f, n, -5), add(f, n, 5), 5.5), lamp([36, 24, 4]), lamp([36, 14, 4]));
}
/** A turret: a ball with two barrels between two cheeks, on a ring that turns. */
export function turret() {
  const a = unit([0, -1, 0.3]); const gun = (x) => turned([x, -8, 42], a, [[0, 8], [40, 8], [40, 5.5], [96, 5.5], [96, 7.5], [108, 7.5]]);
  const cheek = (x) => drawn('x', x, x + 9, [[-32, 14], [32, 14], ...arcs(0, 40, 22, 18.6, 161.4)]);
  return picture('-54 -115 148 143', 'turret', disc(52, 8, 8), turned([0, 0, 8], [0, 0, 1], [[0, 44], [6, 44]]), cheek(-37), gun(-11), gun(11), ball([0, 0, 40], 27), cheek(28), ring([37, 0, 40], [1, 0, 0], 10, 'line'), ring([37, 0, 40], [1, 0, 0], 4), [0.15, 0.4, 0.65, 0.9].map((k) => { const t = PI * k - PI / 4; return lamp([48 * cos(t), 48 * sin(t), 8], 1.4); }));
}
/** A missile that points up to the right, its tail at y. */
const missile = (x, y, z, l = 88, r = 9) => {
  const fin = (u, v, n) => { const f = path([[x + u * r * 0.7, y - 4, z + v * r * 0.7], [x + u * r * 2.3, y, z + v * r * 2.3], [x + u * r * 2.3, y - 12, z + v * r * 2.3], [x + u * r * 0.7, y - 30, z + v * r * 0.7]]); return [shape(f), shade(f, n)]; };
  return [fin(0, -1, 0.04), fin(-1, 0, 0.18), turned([x, y, z], [0, -1, 0], [[0, r * 0.6], [4, r], [l, r], ...nose(l, r, 26).slice(1)]), bow([x, y - l + 6, z], [0, 1, 0], r), bow([x, y - 34, z], [0, 1, 0], r), fin(0, 1, 0.08), fin(1, 0, 0.18)];
};
/** A rack with three missiles. */
export function rack() {
  return picture('-87 -48 154 92', 'rack', block(-56, 58, -34, -22, -10, 2), block(-56, 58, 16, 28, -10, 2), [-37, 0, 37].map((x) => missile(x, 62, 13)));
}
/** A bomb that falls, nose first. */
export function bomb() {
  const d = unit([0, 1, -0.34]); const o = [0, -66, 26]; const X = [1, 0, 0]; const U = unit([0, 0.34, 1]); const c = add(o, d, 10);
  const fin = (u) => { const p = (k, t) => add(add(o, u, k), d, t); const f = path([p(8, 34), p(28, 18), p(28, 0), p(8, 0)]); return [shape(f), shade(f, 0.05 + 0.1 * Math.max(0, u[2]))]; };
  return picture('-47 -72 119 115', 'bomb', hoop(c, d, 32, 29, 18, { part: 'back' }), fin(U.map((v) => -v)), fin([-1, 0, 0]), turned(o, d, [[0, 8], [10, 9, 1], [26, 15, 1], [42, 23, 1], [58, 28.5, 1], [74, 30], [88, 30, 1], ...nose(88, 30, 36).slice(1, -1), [124, 7], [130, 5]]), fin(U), fin(X), hoop(c, d, 32, 29, 18, { part: 'front' }), bow(add(o, d, 66), d, 29.5), bow(add(o, d, 96), d, 29.2));
}
/** The head of a mining laser over a rock that bursts. */
export function miner() {
  const d = unit([-0.3, 1, -0.22]); const o = [34, -84, 46]; const at = (t) => add(o, d, t); const u = unit([1, 0.3, 0]); const v = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]];
  const claw = (a) => { const p = (t, r, w = 0) => add(add(at(t), u, r * cos(a) - w * sin(a)), v, r * sin(a) + w * cos(a)); return cut([p(46, 27, -6), p(46, 27, 6), p(46, 18, -6), p(46, 18, 6), p(68, 28, -5), p(68, 28, 5), p(70, 20, -5), p(70, 20, 5), p(88, 11, -1.5), p(88, 11, 1.5)]); };
  const R = [-6, 62, -8]; const hit = at(126); const bit = (seed, p, r) => cut(stone(seed, p, [r, r, r * 0.8], { n: 9 }), { edge: 'fine' });
  return picture('-97 -76 189 145', 'miner', bit(3, add(R, [-52, -2, 2]), 7), cut(stone(8, R, [46, 42, 34], { n: 17 }), { edge: 'fine' }), claw(-2.6), claw(1.7), turned(at(60), d, [[0, 6], [66, 2.5]], { light: true }), turned(o, d, [[0, 13], [4, 20], [30, 20], [30, 15], [38, 15], [38, 25], [50, 25], [56, 16]]), lid(at(56), d, 12, 0.35), claw(-0.450), lamp(hit, 3.5), bit(5, add(hit, [16, -10, 20]), 5), bit(6, add(hit, [-18, 4, 22]), 4));
}
/** A salvage head: its flat beam takes the skin off a hull, down to the ribs, and draws the crumbs in. */
export function scraper() {
  const [A, S, T] = [62, 11, 14]; // half the plate, the top of the ribs, the top of the skin
  const u = [1, 0, 0]; const o = [0, -64, 80]; const hit = [0, 4, T]; const d = unit(less(hit, o)); const v = [0, -d[2], d[1]]; const slit = 40; const far = Math.hypot(...less(hit, o));
  const at = (t, x, w) => add(add(add(o, d, t), u, x), v, w); const box = (t0, x0, w0, t1, x1, w1, more) => cut([[t0, x0, w0], [t1, x1, w1]].flatMap(([t, x, w]) => [at(t, x, w), at(t, -x, w), at(t, x, -w), at(t, -x, -w)]), more);
  const f = chance(5); const torn = times(15, (i) => [-A + i * 2 * A / 14, 4 + (i % 2 ? 3.5 : -2) + (f() - 0.5) * 4]);
  const skin = path([[-A, -A], [A, -A], ...[...torn].reverse()].map(([x, y]) => [x, y, T]));
  const beam = (k, light1) => shade(path([at(slit, -25 * k, 0), at(slit, 25 * k, 0), [50 * k, 4, T], [-50 * k, 4, T]]), light1);
  const crumb = (k, q, w, r, seed) => pebble(seed, at(far + (slit - far) * k, q * (50 - 25 * k), w), r, { edge: null, tone: 0.1 });
  return picture('-90 -101 180 149', 'scraper',
    block(-A, A, -A, A, -3, 2), times(5, (i) => { const x = -48 + i * 24; return block(x - 3.5, x + 3.5, 0, A - 5, 2, S); }), block(A - 5, A, 0, A - 5, 2, S), block(-A, A, A - 5, A, 2, S),
    torn.slice(0, -1).map((p, i) => plate(0.13, [...p, T], [...torn[i + 1], T], [...torn[i + 1], 2], [...p, 2])), plate(0.06, [A, -A, 2], [A, torn.at(-1)[1], 2], [A, torn.at(-1)[1], T], [A, -A, T]),
    shape(skin), shade(skin, 0.2), fine(...top(T)([-A, -30], [A, -30])), [-22, 22].map((x) => fine(...top(T)([x, -A], [x, 0]))),
    beam(1, 0.17), beam(0.62, 0.13), trace([[-50, 4.5, T], [50, 4.5, T]], 2.2),
    [[0.08, 0.6, 5, 3.4, 8], [0.12, -0.66, 5, 3, 9], [0.16, 0.12, 4, 3.6, 3], [0.26, -0.3, 5, 3, 2], [0.34, 0.45, 4, 2.8, 4], [0.46, -0.05, 4, 2.4, 5], [0.58, 0.42, 4, 2, 6], [0.66, -0.4, 4, 1.9, 7], [0.8, 0.1, 3, 1.6, 5]].map((q) => crumb(...q)),
    pipe(soft([at(3, -9, -11), at(-3, -20, -15), at(12, -25, -13), at(27, -17, -8)]), 2.4), box(2, 11, 11, 15, 11, 11), box(13, 17, 14, 26, 17, 14), box(26, 15, 11, slit, 27, 4), trace([at(slit + 0.4, -25, 0), at(slit + 0.4, 25, 0)], 1.4), lamp(at(20, 17, 4), 1.5), lamp(at(20, 17, -4), 1.5));
}
/** A tractor beam that holds a crate. */
export function tractor() {
  const d = unit([-1, 0.45, 0.24]); const o = [66, -30, 0]; const at = (t) => add(o, d, t); const r = (t) => 10 + (t - 24) * 0.3;
  const e = unit([0.3, 1, 0.12]); const f = unit([1, -0.3, 0.5]); const g = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const crate = [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => add(add(add(at(112), e, a * 17), f, b * 17), g, c * 17))));
  return picture('-72 -76 183 144', 'tractor', disc(20, -40, 6, 84, -38), tube([84, -38, -40], [84, -38, -16], 8), turned(at(24), d, [[0, 10], [108, 42.4]], { light: true }), cut(crate), [52, 82].map((t) => ring(at(t), d, r(t), 'line')), turned(o, d, [[-40, 12], [-34, 18], [-6, 18], [-6, 13], [4, 13], [4, 21], [16, 25], [24, 25]], {}), hoop(at(24), d, 25, 17, 4));
}
/** The multi-tool: a case with a grip and a trigger, and at its nose the ring that takes the heads. */
export function tool() {
  const slab = (pts, y, more) => cut(pts.flatMap(([x, z]) => [[x, -y, z], [x, y, z]]), more); const X = [1, 0, 0]; const L = left(12.2); const T = top(31);
  return picture('-66 -62 134 104', 'tool',
    slab([[-40, 2], [-15, 2], [-24, -48], [-49, -44]], 7.5), times(4, (i) => fine([-43 - i * 1.6, 7.7, -8 - i * 9], [-22 - i * 1.6, 7.7, -11 - i * 9])),
    slab([[-19, 1], [-15, 1], [4, -21], [0, -23]], 1.6), slab([[1, -23], [4, -20], [12, 1], [8, 1]], 1.6), slab([[-16, 1], [-11, 1], [-9, -12], [-12, -13]], 2.4),
    slab([[12, -9], [31, -9], [34, 0], [9, 0]], 7), slab([[-62, 6], [-46, 3], [-46, 27], [-57, 25], [-62, 19]], 9), slab([[-47, 0], [36, 0], [36, 23], [27, 31], [-40, 31], [-47, 25]], 12),
    glass(...T([-33, -7], [-5, -7], [-5, 7], [-33, 7])), times(3, (i) => fine(...T([4 + i * 6, -7], [4 + i * 6, 7]))), glass(...L([-38, 9], [-8, 9], [-8, 21], [-38, 21])), line(...L([0, 6], [28, 6], [28, 18], [22, 24], [0, 24], [0, 6])), times(3, (i) => fine(...L([6, 11 + i * 4], [21, 11 + i * 4]))),
    turned([36, 0, 14], X, [[0, 11], [5, 11], [5, 16], [17, 16], [20, 13], [20, 8], [29, 8]]), ring([65, 0, 14], X, 5), lamp([-43, 12.2, 15]));
}
/** A module: a cartridge with contacts. */
export function module() {
  const T = top(22); const F = left(34);
  return picture('-66 -53 132 88', 'module', cut([[-54, -34], [54, -34], [-54, 34], [54, 34]].flatMap(([x, y]) => [[x, y, 0], [x, y, 18], [x * 0.92, y * 0.88, 24]])), block(-34, 34, 34, 50, 5, 13), times(8, (i) => glass([-30 + i * 8, 40, 13], [-26 + i * 8, 40, 13], [-26 + i * 8, 50, 13], [-30 + i * 8, 50, 13])), glass(...top(24)([-38, -18], [2, -18], [2, 16], [-38, 16])), times(4, (i) => fine(...top(24)([14, -16 + i * 10], [40, -16 + i * 10]))));
}
/** Life support: bottles of air on hoses, and a grille that lets it out. */
export function lifesupport() {
  const Z = [0, 0, 1]; const L = left(28); const bottle = (x, y) => [turned([x, y, 6], Z, [[0, 14], [46, 14], ...nose(46, 14, 9, { to: 0.35 }).slice(1, -1), [55, 5], [60, 5]]), turned([x, y, 66], Z, [[0, 7], [6, 7], [6, 4.5], [9, 4.5]])];
  const port = (x, y) => turned([x, y, 70], Z, [[0, 8], [3, 8], [3, 6], [9, 6], [9, 4], [11, 4]]);
  const hose = (x, y, x1, y1) => { const four = [[x, y, 79], [x, y, 112], [x1, y1, 112], [x1, y1, 74]]; return pipe(times(25, (i) => { const q = i / 24; const k = [(1 - q) ** 3, 3 * q * (1 - q) ** 2, 3 * q * q * (1 - q), q ** 3]; return [0, 1, 2].map((w) => four.reduce((m, p, j) => m + p[w] * k[j], 0)); }), 3, { ends: [0.5, 0.5] }); };
  const c = [-13, 40]; const r = 21; const mouth = times(40, (i) => [c[0] + r * cos(i / 20 * PI), 28, c[1] + r * sin(i / 20 * PI)]); // the opening of the grille, and in it the slats that let the air out downwards
  const slat = (z) => { const upper = within(mouth, [[-40, 28, z], [14, 28, z], [14, 31, z - 5], [-40, 31, z - 5]]); return upper && [shape(upper), shade(upper, 0.2)]; };
  return picture('-66 -92 134 128', 'lifesupport', block(-54, 60, -34, 36, 0, 6), bottle(42, -14), block(-46, 20, -28, 28, 6, 70), port(4, -12), hose(4, -12, 42, -14), bottle(42, 16), port(4, 12), hose(4, 12, 42, 16),
    s('path.solid', { d: circle([c[0], 28, c[1]], [0, 1, 0], r).all }), [58, 50, 42, 34, 26].map(slat), hoop([c[0], 29, c[1]], [0, 1, 0], r + 3.5, r, 2), times(3, (i) => lamp([-38 + i * 7, 28, 12], 1.5)));
}
/** Fuel: a tank and the scoop that fills it. */
export function fuel() {
  const X = [1, 0, 0]; const [x, y] = flat([18, 24, 2]); const mouth = left(66);
  return picture('-87 -46 148 99', 'fuel', block(-40, -28, -20, 20, -34, -16), block(28, 40, -20, 20, -34, -16), turned([-70, 0, 0], X, [...nose(0, 27, 20, { back: true }), [120, 27, 1], ...nose(120, 27, 20).slice(1)]), bow([-24, 0, 0], X, 27, 'line'), bow([44, 0, 0], X, 27, 'line'), drop(`M${x} ${y - 15}C${x + 4} ${y - 8} ${x + 9} ${y - 2} ${x + 9} ${y + 4}A9 9 0 0 1 ${x - 9} ${y + 4}C${x - 9} ${y - 2} ${x - 4} ${y - 8} ${x} ${y - 15}Z`),
    cut([[-34, 20, -10], [-10, 20, -10], [-34, 20, 10], [-10, 20, 10], [-54, 66, -22], [10, 66, -22], [-54, 66, 22], [10, 66, 22]]), s('path.solid', { d: path(mouth([-49, -17], [5, -17], [5, 17], [-49, 17])) }), times(3, (i) => line(...mouth([-49, -8.5 + i * 8.5], [5, -8.5 + i * 8.5]))));
}
/** A thruster that burns. */
export function thruster() {
  const d = [0, 1, 0]; const at = (y) => [0, y - 70, 0]; const flame = (y, r, l) => turned(at(y), d, times(15, (i) => { const q = i / 14; return [l * q, Math.max(0.05, r * (1 + 0.5 * q) * (1 - q) ** 0.9), 1]; }), { light: true })[0].getAttribute('d'); const cone = (y, r, l, o) => { const p = flame(y, r, l); return [shade(p, o), s('path.fine', { d: p })]; };
  return picture('-95 -73 178 122', 'thruster', cut([-34, 34].flatMap((x) => [-34, 34].flatMap((z) => [[x, -80, z], [x, -70, z]]))), [[-26, 26], [26, 26], [26, -26]].map(([x, z]) => lamp([x, -70, z], 1.4)), turned(at(0), d, [[0, 24], [14, 24], [14, 17], [24, 14], [34, 16, 1], [46, 24, 1], [60, 32, 1], [76, 38]], { cap: false }), bow(at(46), d, 24, 'fine', 0.5, PI - 0.5), bow(at(60), d, 32, 'fine', 0.38, PI - 0.38), bowl(at(76), d, 38, 30), hoop(at(75), d, 40, 36, 4),
    cone(68, 25, 134, 0.18), cone(62, 15.5, 102, 0.24), s('path.lamp', { d: flame(57, 7.5, 72) }));
}
/** A jagged band of ore along flat points, thickest in its middle. */
const vein = (pts, w) => { const n = pts.length - 1; const up = pts.map(([x, y], i) => [x, y - w * sin(PI * (0.08 + 0.84 * i / n))]); const lo = pts.map(([x, y], i) => [x + 1, y + w * sin(PI * (0.08 + 0.84 * i / n))]).reverse(); return s('path.glass', { d: `M${[...up, ...lo].map((p) => p.map((v) => +v.toFixed(1)).join(' ')).join('L')}Z` }); };
/** A crystal: six sides and a slanted point. */
const crystal = (p, dir, r, h, turn = 0) => { const d = unit(dir); const u = unit([d[1], -d[0], 0.001]); const v = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]]; const ringed = (t, k) => times(6, (i) => { const a = i / 3 * PI + turn; return add(add(add(p, d, t), u, k * cos(a)), v, k * sin(a)); }); return cut([...ringed(0, r * 0.9), ...ringed(h * 0.7, r), add(add(p, d, h), u, r * 0.25)], { tone: 0.1 }); };
const pebble = (seed, p, r, more) => cut(stone(seed, p, [r, r, r * 0.8], { n: 9 }), { edge: 'fine', ...more });
/** A boulder with veins of ore. */
export function rock() {
  return picture('-73 -65 150 143', 'rock', cut(stone(21, [0, 0, 0], [66, 58, 46], { n: 19 }), { edge: 'fine' }), vein([[-68, 6], [-50, -2], [-34, 2], [-20, -10], [-2, -4], [12, -18], [30, -14], [38, -28], [46, -32]], 4), vein([[-6, -6], [2, 8], [-2, 20], [12, 32], [15, 51]], 3), vein([[-34, 0], [-38, -16], [-30, -30], [-34, -42]], 2.5), pebble(2, [70, 8, -34], 11), pebble(9, [20, 82, -36], 8));
}
/** A small cluster of gems. */
export function gems() {
  return picture('-58 -82 113 130', 'gems', crystal([-14, -10, -4], [-0.2, -0.25, 1], 13, 72), crystal([14, -16, -4], [0.35, -0.4, 1], 11, 56, 0.4), crystal([-20, 12, -4], [-0.55, 0.4, 1], 11, 52, 0.2), cut(stone(12, [0, 4, -16], [46, 42, 14], { n: 15 }), { edge: 'fine' }), crystal([8, 10, -10], [0.15, 0.25, 1], 14, 62, 0.15), crystal([30, 14, -10], [0.6, 0.15, 1], 8, 34), crystal([-2, 34, -12], [-0.1, 0.65, 1], 8, 32, 0.3));
}
/** A small mining buggy: four wheels, a cabin, a bin and one long arm. */
export function roc() {
  const Y = [0, 1, 0]; const wheel = (x, y) => [turned([x, y - 7, 17], Y, [[0, 15], [2, 17], [12, 17], [14, 15]]), lid([x, y + 7, 17], Y, 9, 0.05), ring([x, y + 7, 17], Y, 3.5)]; const side = left(24);
  const arm = [[-14, 0, 52], [22, 0, 102], [88, 0, 80]];
  return picture('-64 -90 140 120', 'roc', wheel(-38, -30), wheel(40, -30), drawn('y', -24, 24, [[-62, 16], [56, 16], [62, 26], [54, 32], [-62, 32]]), cut([[-60, -20], [-60, 20], [-22, -20], [-22, 20]].flatMap(([x, y]) => [[x, y, 32], [x * 1.06 + 1, y * 1.2, 56]])), pebble(4, [-50, 4, 58], 11), pebble(7, [-34, -8, 58], 10), pebble(3, [-34, 12, 57], 9),
    disc(13, 40, 8, -14, 0), tube(arm[0], arm[1], 6, 5), cut([[2, 32], [48, 32], [2, 50], [40, 58], [12, 58], [52, 40]].flatMap(([x, z]) => [-18, 18].map((y) => [x, y, z]))), glass(...left(18)([10, 38], [46, 38], [48, 42], [38, 54], [13, 54])), glass([52.5, -14, 41], [52.5, 14, 41], [41, 14, 56], [41, -14, 56]),
    ball(arm[1], 8), tube(arm[1], arm[2], 5, 4), ball(arm[2], 6.5), turned([88, 0, 76], unit([0.12, 0, -1]), [[0, 5], [6, 5], [6, 10], [20, 10], [28, 5], [34, 3]]), wheel(-38, 28), wheel(40, 28), lamp([60, 16, 27], 2), lamp([60, -14, 27], 2));
}
const near = (q) => q.map((v) => +v.toFixed(1)).join(' ');
/** The d of a line through points of the room, or of flat ones. */
const say = (pts) => `M${pts.map((p) => near(p.length === 3 ? flat(p) : p)).join('L')}`;
/** A broken piece of a hull: skin, ribs, a deck, and what flew off. */
export function wreck() {
  const X = [1, 0, 0]; const R = 42; const at = (x, a, r = R) => circle([x, 0, 0], X, r).at(a * PI);
  const tear = [[0, 4], [0.07, -5], [0.13, 16], [0.2, 20], [0.25, -2], [0.34, -10], [0.4, 3], [0.45, 24], [0.52, 19], [0.56, 0], [0.64, -14], [0.72, -9], [0.77, 14], [0.86, 18], [0.92, 0], [1, 6], [1.09, -6], [1.2, 5], [1.31, -4], [1.42, 8], [1.55, -3], [1.68, 7], [1.8, -4], [1.9, 6]].map(([a, x]) => at(10 + x, a)); const far = circle([-64, 0, 0], X, 33);
  const rib = (x, a, b, r = R - 1) => { const k = circle([x, 0, 0], X, r); const m = circle([x, 0, 0], X, r - 6); const d = `M${near(flat(k.at(a * PI)))}${k.arc(a * PI, b * PI)}L${near(flat(m.at(b * PI)))}${m.arc(b * PI, a * PI)}Z`; return [shape(d), shade(d, 0.18)]; };
  const over = tear.slice(0, 16).reverse().map((p) => `L${near(flat(p))}`); const skin = `M${near(flat(far.at(0)))}${far.arc(0, PI)}${over.join('')}Z`; const deck = path([[-30, -36, -18], [40, -36, -18], [28, -22, -18], [46, -10, -18], [36, 0, -18], [52, 14, -18], [34, 22, -18], [40, 34, -18], [-30, 36, -18]]);
  const bar = (a, x0, x1) => { const d = path([at(x0, a - 0.012), at(x1, a - 0.012), at(x1, a + 0.012), at(x0, a + 0.012)]); return [shape(d), shade(d, 0.18)]; }; const flake = (pts) => { const d = path(pts); return [shape(d), shade(d, 0.17)]; };
  return picture('-71 -55 160 120', 'wreck', shape(`${say(tear)}Z`), shade(`${say(tear)}Z`, 0.03), [-14, 2].map((x) => bow([x, 0, 0], X, 38, 'fine', 1.12 * PI, 1.88 * PI)), shape(deck), shade(deck, 0.15), fine([4, -34, -18], [4, 34, -18]), fine([20, -34, -18], [20, 34, -18]),
    shape(skin), shade(skin, 0.09), shade(`M${near(flat(at(-64, 0.45, 33)))}${far.arc(0.45 * PI, PI)}${over.slice(0, 9).join('')}Z`, 0.06), [-42, -20].map((x, i) => bow([x, 0, 0], X, 35.6 + i * 2.7, 'fine', 0.05 * PI, 0.95 * PI)), [[-54, -48], [-36, -30], [-14, -8]].map(([a, b], i) => glass(at(a, 0.62, 35 + 2.6 * i), at(b, 0.62, 35.5 + 2.6 * i), at(b, 0.72, 35.5 + 2.6 * i), at(a, 0.72, 35 + 2.6 * i))),
    bar(0.3, 8, 54), bar(0.66, 2, 40), pipe(soft([at(6, 0.7, 34), at(28, 0.74, 34), at(42, 0.8, 38), at(52, 0.86, 48)]), 1.8), rib(32, 0.17, 0.85), rib(50, 0.2, 0.5), flake([[72, 4, 34], [84, -10, 40], [92, 4, 30], [78, 14, 26]]), flake([[62, -44, 52], [72, -52, 58], [80, -42, 50]]), flake([[74, 44, -10], [84, 34, -4], [92, 46, -14], [80, 54, -18]]));
}
/** A refinery: ore goes in above, bars come out below. */
export function refinery() {
  const L = left(34); const arch = (k) => [...arcs(-6, 22, 15 * k, 0, 180).map(([x, z]) => [x, z]), [-6 - 15 * k, 8], [-6 + 15 * k, 8]]; const bar = (y, z) => cut([-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [[-6 + i * 11, y + j * 5, z], [-6 + i * 9, y + j * 3, z + 6]])), { tone: 0.08 });
  return picture('-77 -104 136 139', 'refinery', turned([34, -26, 0], [0, 0, 1], [[0, 12], [96, 10], [96, 12.5], [102, 12.5]]), ring([34, -26, 102], [0, 0, 1], 7), block(-44, 46, -34, 34, 0, 56), times(5, (i) => fine(...right(46)([-26 + i * 6, 12], [-26 + i * 6, 42]))), glass(...right(46)([8, 30], [26, 30], [26, 42], [8, 42])),
    cut([-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [[-10 + i * 14, 0 + j * 14, 56], [-10 + i * 30, 0 + j * 30, 84]]))), s('path.solid', { d: path(top(84)([-36, -26], [16, -26], [16, 26], [-36, 26])) }), pebble(4, [-24, -8, 86], 13), pebble(7, [2, -10, 86], 12), pebble(3, [-12, 8, 87], 13), pebble(5, [6, 10, 84], 9), line(...top(84)([16, -26], [16, 26], [-36, 26])),
    s('path.solid', { d: path(L(...arch(1.3))) }), s('path.glass', { d: path(L(...arch(1))) }), block(-24, 12, 34, 82, 0, 8), bar(48, 8), bar(68, 8), lamp([32, 34, 46]), lamp([24, 34, 46]));
}
/** A fabricator: a head under a portal builds a part, layer by layer. */
export function fabricator() {
  const Z = [0, 0, 1]; const gear = (r, k = 1) => times(40, (i) => { const a = (i + 0.5) / 20 * PI; const w = i % 4 < 2 ? r : r * 0.78; return [w * cos(a) * k, w * sin(a) * k]; }); const post = (x) => block(x - 5, x + 5, -7, 7, 24, 92);
  const top = path(gear(27).map(([x, y]) => [x, y, 47])); const low = path(gear(27).map(([x, y]) => [x, y, 58]));
  return picture('-73 -115 145 152', 'fabricator', block(-60, 60, -40, 40, 0, 24), block(-44, 44, -34, 34, 24, 27), post(-52), drawn('z', 29, 47, gear(27)), shade(top, 0.14), s('path.glass', { d: low }), hoop([0, 0, 59], Z, 11, 7, 1), block(-60, 60, -9, 9, 92, 102), block(-14, 14, -13, 13, 86, 106), turned([0, 0, 86], [0, 0, -1], [[0, 9], [6, 9], [14, 3]]), turned([0, 0, 72], [0, 0, -1], [[0, 1.5], [14, 6]], { light: true }), post(52),
    glass(...left(40)([-50, 7], [-16, 7], [-16, 18], [-50, 18])), times(3, (i) => lamp([4 + i * 10, 40, 13], 2)), times(6, (i) => fine(...right(60)([-28 + i * 7, 7], [-28 + i * 7, 18]))));
}
/** A cargo box with its frame. */
const box = (x, y, z, a, { n = 1 } = {}) => { const b = a * 0.105; const m = b * 0.25; const [X, Y, Z] = [x + a, y + a, z + a]; const caps = [[0, 0, 1], [1, 0, 1], [0, 1, 1], [0, 1, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1]].map(([i, j, k]) => [x + i * a, y + j * a, z + k * a].flatMap((v, q) => ([i, j, k][q] ? [v - b, v + m] : [v - m, v + b])));
  const faces = [[left(Y), x, z], [right(X), y, z], [top(Z), x, y]]; const inset = faces.map(([f, u, v]) => [line(...f([u + b * 0.8, v + b * 0.8], [u + a - b * 0.8, v + b * 0.8], [u + a - b * 0.8, v + a - b * 0.8], [u + b * 0.8, v + a - b * 0.8], [u + b * 0.8, v + b * 0.8])), times(n, (i) => { const w = u + a * (i + 0.5) / n; const h = a * 0.08 / Math.sqrt(n); return s('path.glass', { d: path(f([w - h, v + b * 0.8], [w + h, v + b * 0.8], [w + h, v + a - b * 0.8], [w - h, v + a - b * 0.8])) }); }), times(n, (i) => [0.24, 0.76].map((k) => fine(...f([u + a * (i + k) / n, v + b * 1.2], [u + a * (i + k) / n, v + a - b * 1.2]))))]);
  return [block(x, X, y, Y, z, Z), inset, caps.map((c) => block(...c))]; };
/** A large cargo box beside a small one. */
export function box8() { return picture('-98 -105 150 140', 'box8', box(-76, -20, 0, 76, { n: 2 }), box(22, -8, 0, 38)); }
/** A tank for liquids in its frame. */
export function liquid() {
  const X = [1, 0, 0]; const w = 3; const bar = (a, b) => block(...[0, 1, 2].flatMap((i) => [Math.min(a[i], b[i]) - w, Math.max(a[i], b[i]) + w])); const [A, B, C] = [68, 30, 62];
  return picture('-76 -95 151 136', 'liquid', bar([-A, -B, 0], [A, -B, 0]), bar([-A, -B, 0], [-A, B, 0]), bar([-A, -B, 0], [-A, -B, C]), bar([A, -B, 0], [A, B, 0]), bar([A, -B, 0], [A, -B, C]), bar([-A, -B, C], [A, -B, C]), bar([-A, -B, C], [-A, B, C]), turned([-64, 0, 31], X, [...nose(0, 27, 10, { back: true }), [118, 27, 1], ...nose(118, 27, 10).slice(1)]), [-34, 0, 34].map((x) => bow([x, 0, 31], X, 27)), turned([0, 0, 57], [0, 0, 1], [[0, 9], [5, 9], [5, 11], [8, 11]]), bar([-A, B, 0], [A, B, 0]), bar([-A, B, 0], [-A, B, C]), bar([A, B, 0], [A, B, C]), bar([-A, B, C], [A, B, C]), bar([A, -B, C], [A, B, C]));
}
/** Scrap: metal pressed to cubes. Each is made of bent layers with gaps between them, some with a corner pressed in, and out of them stick pipes, a wheel and strips. */
export function scrap() {
  const bale = ([x, y, z], a, seed, cuts, low, parts) => {
    const g = chance(seed); const j = (k) => (g() - 0.5) * 2 * k; const c = [x + a / 2, y + a / 2]; const n = cuts.length;
    // an edge that stands upright: every layer has its own way to stick out and a dent, and between two layers the gap goes in
    const post = ([ex, ey]) => { const at = (k, h) => [ex + (c[0] - ex) * k, ey + (c[1] - ey) * k, z + h * a]; const h = [0, ...cuts.map((k) => k + j(0.04)), 1 + j(0.02)]; const o = times(n + 1, () => 0.16 * g()); const list = times(n + 1, (i) => { const [lo, hi] = [h[i] + (i && 0.028), h[i + 1] - (i < n && 0.028)]; return { lo: at(o[i], lo), de: at(o[i] + 0.02 + 0.09 * g(), lo + (hi - lo) * (0.35 + 0.3 * g())), hi: at(o[i] + j(0.02), hi) }; }); return { list, all: list.flatMap((q, i) => [q.lo, q.de, q.hi, ...(i < n ? [at(Math.max(o[i], o[i + 1]) + 0.09, h[i + 1])] : [])]) }; };
    const [l, f, r] = [[x, y + a], [x + a, y + a], [x + a, y]].map(post); const mix = (p, q, k, down = 0) => { const m = add(p, less(q, p), k); m[2] -= down * a; return m; }; const head = (e) => e.list[n].hi;
    const back = [x + a * 0.05, y + a * 0.05, z + a]; const [u, v] = [mix(head(l), head(f), 0.4 + j(0.1), low ? 0.01 : 0.05), mix(head(f), head(r), 0.55 + j(0.1), low ? 0.01 : 0.04)]; if (low) { const { lo, de, hi } = f.list[n]; hi[2] -= low * a; de[2] = (lo[2] + hi[2]) / 2; } // its corner before us may be pressed in
    const side = (p, q, m, o) => [shape(path([...p.all, m, ...[...q.all].reverse()])), p.list.map((d, i) => { const e = q.list[i]; const [s0, s1] = [0.25 + 0.5 * g(), 0.25 + 0.5 * g()]; const [b0, b1] = [mix(d.lo, e.lo, s0, i && j(0.018)), i === n ? m : mix(d.hi, e.hi, s1, j(0.018))]; const t0 = o + [0.03, -0.01, 0.035][i % 3]; const k = 0.022 * (g() < 0.5 ? -1 : 1); return [shade(path([d.lo, b0, b1, d.hi, d.de]), Math.max(0.015, t0 + k)), shade(path([b0, e.lo, e.de, e.hi, b1]), Math.max(0.015, t0 - k)), i > 0 && fine(d.lo, b0, e.lo), i < n && fine(d.hi, b1, e.hi), g() < 0.6 && fine(b0, b1)]; })];
    const at = (p, q, r1, t) => (h, i, out = 0) => { const m = unit(cross(less(t, p), less(q, p))); return add([0, 1, 2].map((w) => (p[w] * (1 - h) + q[w] * h) * (1 - i) + (t[w] * (1 - h) + r1[w] * h) * i), m, out); };
    const [L, R, U] = [at(l.list[0].lo, f.list[0].lo, head(f), head(l)), at(f.list[0].lo, r.list[0].lo, head(r), head(f)), at(head(l), head(f), head(r), back)]; const roof = path([back, head(r), v, head(f), u, head(l)]);
    return [shape(roof), shade(roof, 0.165), shade(path(low ? [back, head(r), v, u, head(l)] : [back, U(0.5, 1), u, head(l)]), 0.055), low ? fine(u, v) : fine(u, U(0.5, 1)), side(l, f, u, 0.115), side(f, r, v, 0.05), parts({ L, R })];
  };
  const strip = (at, [h0, i0], [h1, i1], w, o = 0.26, out = 0.4) => { const l = Math.hypot(h1 - h0, i1 - i0); const [p, q] = [-(i1 - i0) / l * w, (h1 - h0) / l * w]; return plate(o, at(h0 + p, i0 + q, out), at(h1 + p, i1 + q, out), at(h1 - p, i1 - q, out), at(h0 - p, i0 - q, out)); };
  const hoops = (at, h, i, r, cls) => s(`path.${cls}`, { d: path(times(28, (k) => at(h + r * cos(k / 14 * PI), i + r * sin(k / 14 * PI)))) });
  const end = (at, h, i, r, out) => [tube(at(h, i, -1), at(h, i, out), r), s('path.solid', { d: circle(at(h, i, out), unit(less(at(h, i, 1), at(h, i))), r * 0.62).all })];
  return picture('-71 -94 141 134', 'scrap',
    bale([-46, 2, 0], 46, 8, [0.36, 0.7], 0, ({ L }) => [strip(L, [-0.07, 0.28], [0.5, 0.92], 0.07), [0.14, 0.38, 0.62, 0.86].map((k) => hoops(L, -0.07 + 0.57 * k, 0.28 + 0.64 * k, 0.034, 'solid')), end(L, 0.66, 0.24, 5, 9)]),
    bale([4, -46, 0], 46, 12, [0.42], 0.15, ({ R }) => [strip(R, [0.12, 0.05], [1.04, 0.4], 0.06, 0.15), end(R, 0.72, 0.72, 4.5, 8)]),
    bale([-24, -22, 46], 43, 21, [0.32, 0.64], 0, ({ L }) => [hoops(L, 0.47, 0.5, 0.34, 'solid'), hoops(L, 0.47, 0.5, 0.34, 'glass'), hoops(L, 0.47, 0.5, 0.25, 'line'), hoops(L, 0.47, 0.5, 0.09, 'solid'), times(5, (k) => { const w = k / 5 * 2 * PI + 0.3; return line(L(0.47 + 0.09 * cos(w), 0.5 + 0.09 * sin(w)), L(0.47 + 0.25 * cos(w), 0.5 + 0.25 * sin(w))); })]),
    bale([6, 8, 0], 48, 31, [0.34, 0.66], 0.17, ({ R }) => [end(R, 0.42, 0.5, 5.5, 9)]));
}
/** A plant with a fruit that glows. */
export function plant() {
  const l = (a, r, h, w, more) => { const p = (k, z) => [r * k * cos(a), r * k * sin(a), z]; return leaf([p(0.06, 6), p(0.35, h), p(0.75, h * 1.02), p(1.05, h * 0.55)], w, more); };
  const [x, y] = flat([0, 0, 78]);
  return picture('-71 -84 146 117', 'plant', cut(stone(14, [0, 0, -8], [40, 40, 16], { n: 17 }), { edge: 'fine' }), l(-2.5, 66, 52, 12), l(-1.5, 62, 40, 11), l(3.3, 64, 38, 11), l(-0.7, 70, 34, 12), pipe(soft([[0, 0, 2], [3, -2, 30], [-2, 2, 54], [0, 0, 66]]), [3.5, 2.5]), l(2.5, 66, 30, 12), l(0.050, 66, 28, 12), ball([0, 0, 78], 14), s('circle.glass', { cx: x, cy: y, r: 14 }), leaf([[0, 0, 64], [12, 0, 70], [16, 0, 84]], 5), leaf([[0, 0, 64], [0, 12, 70], [0, 16, 84]], 5), l(1.6, 60, 22, 11), l(0.8, 56, 20, 11));
}
/** An animal that crouches: five plates of armor on six jointed legs, no beast of any world we know. */
export function creature() {
  const sec = (y, w, h, b, k = 0) => [[-w, y - k, b], [-w * 0.84, y - k * 0.4, b + (h - b) * 0.64], [-w * 0.42, y, h], [w * 0.42, y, h], [w * 0.84, y - k * 0.4, b + (h - b) * 0.64], [w, y - k, b]];
  const plates = [[-88, 5, 11, 6, 0, -46, 21, 29, 15], [-50, 30, 34, 13, 5, -18, 24, 31, 18], [-24, 37, 41, 13, 6, 8, 30, 37, 19], [0, 40, 44, 13, 7, 34, 29, 36, 19], [26, 36, 40, 14, 7, 54, 19, 28, 18]].map(([y0, w0, h0, b0, k, y1, w1, h1, b1]) => ({ s: shell(sec(y0, w0, h0, b0, k), sec(y1, w1, h1, b1)), y0, w0, h0, b0, k, y1, w1, h1, b1 }));
  const rim = ({ y0, w0, h0, b0, k, y1, w1, h1, b1 }, f = 0.12) => { const [a, b] = [sec(y0, w0, h0, b0, k), sec(y1, w1, h1, b1)]; return fine(...a.slice(2).map((p, i) => add(p, less(b[i + 2], p), f))); };
  const bar = (a, b, [sa, ta], [sb, tb], more) => { const d = unit(less(b, a)); const w = unit(cross(d, [0, 0, 1])); const u = cross(w, d); const at = (p, x, y) => add(add(p, w, x), u, y); return cut([[a, sa, ta], [b, sb, tb]].flatMap(([p, x, y]) => [at(p, x, y), at(p, -x, y), at(p, x, -y), at(p, -x, -y)]), { edge: 'fine', ...more }); };
  const leg = (hip, knee, foot) => [bar(hip, knee, [4.2, 5], [3.4, 4.2]), bar(add(knee, less(knee, foot), 0.15), foot, [4.4, 5.8], [0.6, 0.8])];
  const belly = cut([[-20, -56, 9], [20, -56, 9], [-15, 50, 5], [15, 50, 5], [-24, -56, 20], [24, -56, 20], [-16, 50, 20], [16, 50, 20]], { edge: null, tone: -0.2 });
  const top = (x, y) => { const f = (y - 50) / 40; return [x, y, 30 - 16 * f]; };
  const head = [cut([[-13, 46, 5], [13, 46, 5], [-13, 46, 13], [13, 46, 13], [-5, 82, 1], [5, 82, 1], [-4, 83, 4.5], [4, 83, 4.5]], { edge: 'fine', tone: -0.03 }), cut([[-17, 46, 17], [17, 46, 17], [-14, 50, 30], [14, 50, 30], [-7, 91, 8], [7, 91, 8], [-5, 91, 13], [5, 91, 13]], { edge: 'fine' })];
  const eye = (i) => s('path.lamp', { d: path([top(i * 10, 62), top(i * 7.6, 74), top(i * 4.8, 74.5), top(i * 7, 64)]) });
  const shadow = (p) => s('path.solid', { d: p.s.all, transform: 'translate(3.5 -1.7)', style: { stroke: 'none', 'fill-opacity': 0.55 } });
  return picture('-96.6 -68.5 192 120', 'creature',
    leg([-28, -30, 12], [-54, -26, 32], [-80, -22, 0]), leg([-30, 4, 12], [-58, 12, 34], [-82, 20, 0]), leg([-28, 36, 12], [-50, 50, 32], [-66, 68, 0]),
    belly, plates.map((p, i) => [i > 0 && shadow(p), p.s.skin, i > 0 && rim(p)]), head, eye(-1), eye(1),
    leg([28, -32, 12], [54, -44, 32], [74, -58, 0]), leg([30, 4, 12], [58, 2, 34], [82, 2, 0]), leg([28, 36, 12], [54, 44, 32], [78, 58, 0]));
}
/** A core of rock, still in the crown that cut it out: three layers of ore run through it aslant. */
export function corerock() {
  const X = [1, 0, 0]; const R = 25; const [x0, x1] = [-46, 74]; const f = chance(6); const k0 = circle([0, 0, 0], X, R); const on = (t, x) => add(k0.at(t), X, x);
  // the break: corners at uneven angles, and flat pieces between them
  const n = 24; const bits = [0, 26, 61, 98, 139, 180, 214, 247, 288, 325].map((d, i) => { const w = d * PI / 180; return [w, add(add([0, 0, 0], k0.at(w), i > 5 ? 0.88 + 0.1 * f() : 1), X, x1 + (f() - 0.5) * 12 + 4 * cos(w - 1))]; }); const tips = bits.map(([, p]) => p); const low = tips.slice(0, 6);
  const skin = path([...times(n + 1, (i) => on(i / n * PI, x0)), ...[...low].reverse()]); const strips = low.slice(1).flatMap((q, i) => { const [w0, w1] = [bits[i][0], bits[i + 1][0]]; return times(5, (j) => { const [g, k] = [j / 5, (j + 1) / 5]; const w = (v) => w0 + (w1 - w0) * v; const end = (v) => add(low[i], less(q, low[i]), v); return [path([on(w(g), x0), on(w(k), x0), end(k), end(g)]), light(k0.out(w((g + k) / 2)))]; }); });
  const lay = (x, w) => { const row = (q) => times(n + 1, (i) => { const p = k0.at(i / n * PI); return [q + 0.55 * p[2], p[1], p[2]]; }); return s('path.glass', { d: path([...row(x), ...row(x + w).reverse()]) }); };
  const tooth = (a) => drawn('x', -52, -43, [...arcs(0, 0, 36, a - 12, a + 12, 4), ...arcs(0, 0, 29, a + 12, a - 12, 4)]); const mouth = circle([-52, 0, 0], X, 29);
  const m = [x1 - 5, 4, 3]; const crack = tips.map((p, i) => shade(path([p, tips[(i + 1) % tips.length], m]), [0.05, 0.02, 0.1, 0.06, 0.13, 0.08, 0.16, 0.1, 0.05, 0.09][i]));
  return picture('-81 -62 155 127', 'corerock', turned([-86, 0, 0], X, [[0, 18], [6, 18], [6, 31], [10, 36], [34, 36]]), shape(mouth.all), times(9, (i) => tooth(i * 40 + 10)),
    shape(skin), bands(strips), lay(-28, 6), lay(-6, 24), lay(42, 3.5), shape(path(tips)), crack, fine(tips[2], m, tips[6]), fine(tips[8], m, tips[4]), pebble(4, [80, 34, -20], 5.5), pebble(6, [62, 46, -20], 3.5));
}
/** Wrapped bricks of something that nobody may carry. */
export function drug() {
  const brick = (x, y, z, a, b, h) => { const q = 3; const pts = [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].flatMap((k) => [[x + i * (a - q), y + j * (b - q), z + h / 2 + k * h / 2], [x + i * a, y + j * (b - q), z + h / 2 + k * (h / 2 - q)], [x + i * (a - q), y + j * b, z + h / 2 + k * (h / 2 - q)]]))); return cut(pts, { edge: 'fine' }); };
  const w = 6;
  return picture('-69 -80 138 115', 'drug', brick(0, 0, 0, 62, 36, 26), fine(...right(62)([-33, 3], [-14, 13], [-33, 23])), fine(...right(62)([33, 3], [14, 13], [33, 23])), fine(...right(62)([-14, 13], [14, 13])), brick(-6, -4, 27, 34, 54, 26), glass(...top(53)([-6 - w, -55], [-6 + w, -55], [-6 + w, 47], [-6 - w, 47])), glass(...left(50)([-6 - w, 30], [-6 + w, 30], [-6 + w, 50], [-6 - w, 50])), glass(...top(53)([-37, -4 - w], [25, -4 - w], [25, -4 + w], [-37, -4 + w])), glass(...right(28)([-4 - w, 30], [-4 + w, 30], [-4 + w, 50], [-4 - w, 50])));
}
/** A small ship of ours: a long nose, swept wings, and with pods an engine on each side. o is its middle, f its way, u its up, k its size. */
const dart = (o, f, u, k = 1, pods = false) => { const r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]; const p = (a, b, c) => add(add(add(o, f, a * k), r, b * k), u, c * k); const far = 0.6124 * r[0] + 0.6124 * r[1] + 0.5 * r[2] > 0 ? -1 : 1;
  const wing = (i) => { const d = path([p(12, 4 * i, 0), p(-8, 26 * i, 0), p(-19, 26 * i, 0), p(-14, 4 * i, 0)]); return [shape(d), shade(d, 0.13)]; }; const pod = (i) => cut([[8, 0, 1], [1, -2.5, 3.5], [1, 2.5, 3.5], [1, -2.5, -1], [1, 2.5, -1], [-20, -2.5, 3.5], [-20, 2.5, 3.5], [-20, -2.5, -1], [-20, 2.5, -1]].map(([a, q, c]) => p(a, 11.5 * i + q, c)));
  return [wing(far), pods && pod(far), wing(-far), pods && pod(-far), cut([p(32, 0, 0), p(2, 5, 0), p(2, -5, 0), p(2, 0, 7), p(-17, 5, 0), p(-17, -5, 0), p(-17, 0, 6), p(0, 0, -3)])]; };
/** A city: towers close together on one plate. */
export function city() {
  const house = (x, y, a, b, h, up = 0) => { const [X, Y] = [x + a, y + b]; const floors = Math.floor((h - 6) / 7); const d = times(floors, (i) => `${path(left(Y)([x - a + 2.5, 7 + i * 7], [X - 2.5, 7 + i * 7]), false)}${path(right(X)([y - b + 2.5, 7 + i * 7], [Y - 2.5, 7 + i * 7]), false)}`).join('');
    return [block(x - a, X, y - b, Y, 0, h), s('path.fine', { d }), up > 0 && [block(x - a * 0.6, x + a * 0.6, y - b * 0.6, y + b * 0.6, h, h + up), line([x, y, h + up], [x, y, h + up * 1.9]), lamp([x, y, h + up * 1.9], 1.4)]]; };
  return picture('-84 -119 168 166', 'city', disc(82, 0, 5), house(-34, -44, 10, 10, 40), house(-6, -48, 11, 10, 62, 8), house(-56, -14, 10, 11, 50, 7), house(26, -42, 11, 11, 44), house(-26, -14, 12, 12, 80, 12), house(8, -14, 13, 13, 104, 14), house(50, -20, 9, 11, 30), house(-52, 20, 10, 10, 30), house(38, 8, 11, 11, 56, 8), house(-20, 18, 11, 11, 46), house(10, 20, 9, 9, 30), dome([-14, 50, 0], 14, 13), house(44, 38, 9, 9, 20), house(18, 48, 10, 9, 26));
}
/** A station in space: a wheel that turns round a hub, with wings that drink light. */
export function station() {
  const n = unit([0.2, -0.38, 1]); const O = [0, 0, 0]; const at = (t) => add(O, n, t); const k = circle(O, n, 1); const spoke = (a) => tube(add(O, k.out(a), 12), add(O, k.out(a), 52), 3.5); const e = unit([0.7071, -0.62, 0]);
  const wing = (i) => { const p = (a, b) => add(add(at(56), e, i * a), [0, 0.25, 1], b); return [line(at(56), add(at(56), e, i * 16)), glass(p(16, -11), p(62, -11), p(62, 11), p(16, 11)), line(p(39, -11), p(39, 11)), fine(p(16, 0), p(62, 0))]; };
  return picture('-66 -70 153 113', 'station', turned(at(-44), n, [[0, 4], [10, 11], [30, 11], [30, 15], [40, 15]]), hoop(O, n, 66, 53, 14, { part: 'back' }), spoke(-PI * 0.25), spoke(-PI * 0.75), turned(at(-8), n, [[0, 17], [16, 17], [22, 11], [34, 11], [34, 7], [60, 5]]), spoke(PI * 0.25), spoke(PI * 0.75), hoop(O, n, 66, 53, 14, { part: 'front' }), times(9, (i) => { const a = PI * (0.06 + 0.11 * i); return glass(...[[a, 3], [a + 0.18, 3], [a + 0.18, -3], [a, -3]].map(([t, w]) => add(circle(O, n, 66).at(t), n, w))); }), wing(-1), wing(1), turned(at(52), n, [[0, 7], [10, 7], [10, 3], [24, 1.5]]), lamp(at(78), 1.8));
}
/** A place to land and rest between the worlds: a tower with two pads. */
export function reststop() {
  const pad = (x, y) => [turned([x, y, -16], [0, 0, 1], [[0, 10], [12, 26]], { cap: false }), disc(34, 0, 5, x, y), round(27, 0, 'fine', x, y), round(13, 0, 'line', x, y), times(8, (i) => { const a = (i + 0.5) / 4 * PI; return lamp([x + 30.5 * cos(a), y + 30.5 * sin(a), 0], 1.3); })];
  return picture('-90 -84 180 124', 'reststop', turned([-14, -14, -34], [0, 0, 1], [[0, 5], [18, 20], [34, 26], [34, 30], [44, 30], [44, 26], [70, 26], [78, 18], [78, 12], [90, 12]]), s('path.glass', { d: wall([-14, -14], 26, 16, 24) }), tube([-14, -14, 56], [-14, -14, 80], 1.5), lamp([-14, -14, 81], 1.8), tube([-24, -24, 56], [-24, -24, 68], 1.2), block(-20, -8, 12, 40, -8, -1), block(12, 40, -20, -8, -8, -1), pad(-14, 62), pad(62, -14), dart([60, -12, 3], unit([0.15, 1, 0]), [0, 0, 1], 0.8, true));
}
const wall = ([x, y], r, z0, z1) => { const [a, b] = [circle([x, y, z0], [0, 0, 1], r), circle([x, y, z1], [0, 0, 1], r)]; return `M${near(flat(a.at(0)))}${a.arc(0, PI)}L${near(flat(b.at(PI)))}${b.arc(PI, 0)}Z`; };
/** An outpost: two round halls and a mast on bare ground. */
export function outpost() {
  const hall = (r) => [[-r, 0], [r, 0], ...arcs(0, 0, r, 0, 180)];
  return picture('-101 -72 188 131', 'outpost', cut(stone(17, [0, 0, -8], [92, 84, 8], { n: 23, flats: [[[0, 0, 1], 0.9]] }), { edge: 'fine' }), turned([46, -46, 0], [0, 0, 1], [[0, 9], [3, 9], [3, 4], [44, 2.5]]), dish([44, -44, 58], [-0.62, 0.62, 0.72], 24, 8), drawn('x', -62, 22, hall(27).map(([y, z, w]) => [y - 28, z, w])), [-40, -12].map((x) => fine(...arcs(-28, 0, 27, 0, 129).map(([y, z]) => [x, y, z]))), glass(...right(22)([-37, 0], [-19, 0], [-19, 17], [-37, 17])), block(-24, -6, -6, 16, 0, 13),
    drawn('y', 10, 60, hall(22).map(([x, z, w]) => [x - 15, z, w])), fine(...arcs(-15, 0, 22, 0, 129).map(([x, z]) => [x, 36, z])), glass(...left(60)([-23, 0], [-7, 0], [-7, 14], [-23, 14])), lamp([-15, 60, 18], 1.8), lamp([22, -28, 21], 1.8), block(40, 54, 10, 24, 0, 12), block(56, 64, 14, 22, 0, 8));
}
/** A base inside of a rock that drifts: a lit gate, a deck before it, masts on its back. */
export function base() {
  const P = [[-36, -24], [32, -24], [32, 12], [22, 22], [-26, 22], [-36, 12]]; const gate = left(44)(...P); const see = (o, ...pts) => shade(within(gate, pts), o); const post = (x) => fine([x, 5, -24], [x, 5, 22]);
  return picture('-88 -86 175 154', 'base', tube([-14, -20, 40], [-14, -20, 80], 1.8), tube([4, -30, 36], [4, -30, 64], 1.2), lamp([-14, -20, 81], 1.8), cut(stone(31, [0, 0, 0], [78, 62, 52], { n: 20, rough: 0.2, flats: [[[0, 1, 0], 0.71]] }), { edge: 'fine' }), s('path.solid', { d: path(gate) }), see(0.3, [-36, 44, -24], [32, 44, -24], [32, 4, -24], [-36, 4, -24]), see(0.12, [-36, 44, -24], [-36, 44, 12], [-36, 4, 12], [-36, 4, -24]), s('path.glass', { d: within(gate, left(4)(...P)) }), s('path.line', { d: path(gate) }),
    block(-36, 32, 44, 78, -31, -24), line(...top(-24)([-27, 78], [-27, 44], [23, 44], [23, 78])), times(4, (i) => [lamp([-32, 49 + i * 8, -24], 1.3), lamp([28, 49 + i * 8, -24], 1.3)]), dart([-2, 56, -18], [0, 1, 0], [0, 0, 1], 0.8), pebble(2, [80, -30, 34], 7), pebble(5, [-72, 40, -34], 6));
}
/** The mouth of a cave: rock all round, dark inside, teeth of stone. */
export function cavehole() {
  const at = on(upright([0, 0, 0], { turn: 45 })); const p = (list, d = 0) => list.map(([a, b]) => at(a, b, d)); const f = chance(12);
  const out = [[-98, 0], [-90, 24], [-70, 40], [-60, 68], [-30, 80], [-6, 102], [30, 94], [54, 72], [80, 56], [88, 22], [104, 0]]; const rim = [[-50, 0], [-54, 20], [-47, 40], [-34, 54], [-14, 64], [8, 66], [28, 58], [42, 44], [50, 26], [52, 10], [48, 0]]; const mid = out.map(([a, b], i) => [(a * 0.5 + rim[i][0] * 0.5) + (f() - 0.5) * 9, (b * 0.52 + rim[i][1] * 0.48) + (i && i < 10 ? (f() - 0.5) * 9 : 0)]);
  const strip = (x, y, o) => times(10, (i) => { const [q, r, u, v] = [x[i], x[i + 1], y[i + 1], y[i]]; const lit = 0.05 + 0.13 * Math.max(0, (q[1] + r[1]) / 180); return [shade(path(p([q, r, u])), lit + o * f()), shade(path(p([q, u, v])), lit + o * f())]; }); const deep = rim.map(([a, b]) => [a * 0.68 + 6, b * 0.74]); const far = rim.map(([a, b]) => [a * 0.4 + 10, b * 0.5]);
  const tooth = (a, w, h, b) => { const d = path(p([[a - w * 1.3, b + 9], [a + w * 1.3, b + 9], [a + w * 0.2, b - h]])); return [shape(d), shade(d, 0.16)]; }; const rock = (seed, a, b, d, r, n) => cut(stone(seed, at(a, b, d), r, { n }), { edge: 'fine' });
  return picture('-100 -90 206 123', 'cavehole', s('path.solid', { d: path(p(rim)) }), shade(path(p(rim)), 0.07), s('path.solid', { d: path(p(deep)) }), shade(path(p(deep)), 0.03), s('path.solid', { d: path(p(far)), style: { 'stroke-opacity': 0.45 } }), tooth(-30, 6, 20, 55), tooth(-14, 5, 14, 62), tooth(4, 7, 28, 64), tooth(20, 5, 15, 60), tooth(33, 4, 11, 53),
    shape(path(p([...out, ...[...rim].reverse()]))), strip(out, mid, 0.05), strip(mid, rim, 0.09), s('path.fine', { d: mid.map((q, i) => `${say(p([out[i], q, rim[i]]))}${i < 10 ? say(p([q, mid[i + 1]])) : ''}`).join('') }), line(at(-37, 0, 4), at(-37, 24, 4)), lamp(at(-37, 25, 4), 2.6), rock(6, -58, 6, 26, [19, 17, 13], 12), rock(9, 52, 6, 30, [24, 20, 16], 13), rock(4, 22, 2, 34, [9, 9, 6], 9));
}
/** A belt of rocks round a star. */
export function belt() {
  const f = chance(77); const rocks = times(19, (i) => { const a = (i + 0.7 * f()) / 19 * 2 * PI; const r = 84 + (f() - 0.5) * 26; const y = (cos(a) + sin(a)); return { p: [r * cos(a), r * sin(a), (f() - 0.5) * 10], r: 4 + 7 * f() ** 1.5 + (y > 0.6 ? 2 : 0), y }; }).sort((a, b) => a.y - b.y); const [x, y] = [0, 0]; const show = (list) => list.map(({ p, r }, i) => cut(stone(40 + i, p, [r, r, r * 0.85], { n: 11 }), { edge: r > 7 ? 'fine' : null }));
  return picture('-104 -62 208 116', 'belt', round(66, 0), round(102, 0), show(rocks.filter((o) => o.y < 0)), ball([0, 0, 0], 19), s('circle.glass', { cx: x, cy: y, r: 19 }), show(rocks.filter((o) => o.y >= 0)));
}
/** A moon with its craters. */
export function moon() {
  const R = 54; const hole = (a, b, w) => { const n = [cos(b) * cos(a), cos(b) * sin(a), sin(b)]; const k = circle(n.map((v) => v * R * cos(w)), n, R * sin(w)); const m = circle(n.map((v) => v * R * (cos(w) - 0.035)), n, R * sin(w) * 0.74); return [shape(k.all), shade(k.all, 0.13), s('path.solid', { d: m.all, style: { stroke: 'none' } }), shade(m.all, 0.05), s('path.fine', { d: m.all })]; };
  return picture('-63 -63 126 126', 'moon', ball([0, 0, 0], R, { tone: 0.06, steps: [[0.04, 0.05], [0.4, 0.05], [0.72, 0.05]] }), hole(1.6, 0.55, 0.3), hole(0.3, 0.75, 0.2), hole(0.62, 0.02, 0.24), hole(1.850, -0.22, 0.17), hole(0.95, 1.150, 0.12), hole(0.05, 0.12, 0.14), hole(1.150, -0.42, 0.13), hole(1.250, 0.12, 0.09), hole(2.250, 0.35, 0.1), hole(-0.35, 0.55, 0.1));
}
/** A planet with bands of cloud, a ring and a small moon. */
export function planet() {
  const O = [0, 0, 0]; const n = unit([0.34, -0.3, 1]); const R = 44;
  return picture('-79 -55 179 111', 'planet', hoop(O, n, 84, 62, 1, { part: 'back' }), ball(O, R), [[48, 62, 0.08], [26, 36, 0.1], [4, 18, 0.07], [-16, -8, 0.1], [-40, -28, 0.08]].map(([a, b, o]) => shade(band(O, R, n, a, b), o)), [26, 4, -16].map((a) => s('path.fine', { d: band(O, R, n, a, a + 0.01) })), hoop(O, n, 84, 62, 1, { part: 'front' }), bow(O, n, 73), ball([70, -58, 44], 8));
}
/** A gate from star to star: a ring with clamps round a whirl of light, and a ship on its way in. */
export function gate() {
  const n = unit([0.5, 1, 0.1]); const O = [0, 0, 0]; const k = circle(O, n, 1); const F = { o: O, u: k.out(0), v: k.out(PI / 2), n }; const clamp = (a) => drawn(F, -11, 11, [...arcs(0, 0, 79, a - 15, a + 15, 6), ...arcs(0, 0, 63, a + 19, a - 19, 6)]);
  const arm = (a0) => { const at = (r, a) => add(add(O, k.out(a), r), n, -10 * (1 - r / 58)); const side = (w) => times(25, (i) => { const q = i / 24; return at(56 * (1 - q) ** 0.8 + 3, a0 + 3.3 * q + w * (1 - 0.4 * q)); }); return shade(path([...side(0), ...side(0.62).reverse()]), 0.3); };
  const ways = times(6, (i) => i * 60 + 30).sort((p, q) => dot3(k.out(p * PI / 180)) - dot3(k.out(q * PI / 180))); const f = unit([-0.25, -1, -0.1]); const u = unit(add([0.55, 0.3, 0.8], f, -dot(f, [0.55, 0.3, 0.8])));
  return picture('-99 -79 180 158', 'gate', ways.slice(0, 3).map(clamp), hoop(O, n, 70, 58, 14, { part: 'back' }), s('path.glass', { d: circle(O, n, 58).all, style: { 'fill-opacity': 0.16 } }), times(4, (i) => arm(i * PI / 2)), s('path.glass', { d: circle(add(O, n, -9), n, 11).all, style: { stroke: 'none', 'fill-opacity': 0.6 } }), lamp(add(O, n, -9), 5), hoop(O, n, 70, 58, 14, { part: 'front' }), ways.slice(3).map(clamp), dart([18, 104, 14], f, u, 1.3, true));
}
const dot3 = (v) => 0.6124 * v[0] + 0.6124 * v[1] + 0.5 * v[2];
/** A piece of a ship's body with torn ends: sections [how far, half width, height above, height below]; near says how its end to us is torn. */
const trunk = (P, list, near) => { const cross = ([l, w, h, g], tear) => [[w, 0], [w * 0.62, h], [-w * 0.62, h], [-w, 0], [-w * 0.6, -g], [w * 0.6, -g]].map(([a, c], i) => P(l + (tear?.[i] ?? 0), a, c)); const rows = list.map((q, i) => cross(q, i === list.length - 1 && near)); const mid = rows.flat().reduce((m, q) => add(m, q, 1 / rows.flat().length), [0, 0, 0]); const out = [];
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < 6; i++) { const [a, b2, c, d] = [rows[r][i], rows[r][(i + 1) % 6], rows[r + 1][(i + 1) % 6], rows[r + 1][i]]; const [u, v] = [add(b2, a, -1), add(rows[r + 1][i], a, -1)]; let m = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]); if (dot(m, add(a, mid, -1)) < 0) m = m.map((x) => -x); if (dot3(m) < 0.02) continue;
    const jag = near && r === rows.length - 2 ? [add(add(d, c, 1).map((x) => x / 2), add(d, a, -1), 0.28)] : []; const q = path([a, b2, c, ...jag, d]); out.push([dot3(add(a, c)), [shape(q), shade(q, 0.04 + 0.15 * Math.max(0, m[2]) + 0.09 * Math.max(0, m[1]))]]); }
  const end = path(rows.at(-1)); return [near && [shape(end), shade(end, 0.02)], out.sort((x, y) => x[0] - y[0]).map(([, e]) => e), !near && dot3(add(P(1, 0, 0), P(0, 0, 0), -1)) > 0 && [shape(end), shade(end, 0.05)]]; };
/** Where a ship came down: it broke in two, its nose in the sand, one wing beside it. */
export function wreckplace() {
  const way = (o, f, up) => { const F = unit(f); const U = unit(add(up, F, -dot(up, F))); const R = [F[1] * U[2] - F[2] * U[1], F[2] * U[0] - F[0] * U[2], F[0] * U[1] - F[1] * U[0]]; return (l, a, c) => add(add(add(o, F, l), R, a), U, c); };
  const S = way([-22, -10, 13], [1, 0.12, -0.13], [0.1, 0.3, 1]); const B = way([50, 10, 8], [1, 0.36, -0.2], [0.2, 0.15, 1]); const X = unit(add(S(1, 0, 0), S(0, 0, 0), -1)); const engine = (a) => turned(S(-56, a, 3), X, [[0, 10], [6, 8], [48, 8.5], ...nose(48, 8.5, 13).slice(1)]);
  const wing = () => { const at = way([-40, 62, 5], [1, -0.16, 0.05], [0.12, 0.55, 1]); const [n0, n1, t0, t1] = [[0, 15], [42, 11], [46, -4], [2, -14]]; const torn = [[-3, 8], [5, 3], [-2, -3], [6, -8]]; const put = (list, d) => list.map(([l, a]) => at(l, a, d));
    return [plate(0.1, ...put([n0, n1], 0), ...put([n1, n0], 3)), plate(0.04, ...put([n1, t0], 0), ...put([t0, n1], 3)), plate(0.19, ...put([n0, n1, t0, t1, ...[...torn].reverse()], 3)), fine(...put([[12, 14], [14, -11]], 3))]; };
  return picture('-96 -88 188 150', 'wreckplace', cut(stone(23, [2, 2, -12], [92, 80, 12], { n: 25, flats: [[[0, 0, 1], 0.9]] }), { edge: null }),
    bold(plate(0.12, S(-4, -13, 0), S(-30, -70, 0), S(-50, -70, 0), S(-46, -13, 0)), engine(-21), plate(0.12, S(-4, 13, 0), S(-13, 38, 0), S(-22, 35, 0), S(-26, 46, 0), S(-35, 39, 0), S(-48, 44, 0), S(-46, 13, 0)), engine(21),
      trunk(S, [[-54, 11, 14, 6], [-32, 14, 17, 8], [22, 13, 16, 8]], [7, 14, -7, 5, 0, 9]), plate(0.18, S(-28, 0, 17), S(-50, 0, 15), S(-65, 0, 44), S(-52, 0, 46))),
    bold(trunk(B, [[-24, 12, 14, 7], [4, 11, 14, 7], [24, 8, 9, 5], [50, 2, 2, 1]])), glass(B(-6, -6, 14), B(-6, 6, 14), B(4, 6, 14), B(19, 4.5, 10), B(19, -4.5, 10), B(4, -6, 14)),
    cut(stone(8, [94, 28, -3], [18, 17, 10], { n: 10 }), { edge: null }), cut(stone(11, [72, 48, -3], [20, 15, 10], { n: 10 }), { edge: null }), wing(), pebble(5, [-56, 44, 1], 6, { edge: null }), pebble(3, [10, 78, 0], 4, { edge: null }));
}
/** A prison: a gate with bars in a heavy wall. */
export function prison() {
  const see = left(16); const A = 40; const Z = 70; const hole = see([-A, 0], [A, 0], [A, Z], [-A, Z]); const rod = (x) => tube([x, 10, 0], [x, 10, Z], 3.2); const rail = (z) => [[[-A, 9, z + 6], [A, 9, z + 6], [A, 13, z + 6], [-A, 13, z + 6]], [[-A, 13, z], [A, 13, z], [A, 13, z + 6], [-A, 13, z + 6]]].map((side, i) => { const d = within(hole, side); return [shape(d), shade(d, i ? 0.14 : 0.2)]; }); const pillar = (x) => [block(x - 13, x + 13, -22, 22, 0, 104), block(x - 16, x + 16, -25, 25, 104, 111), lamp([x, 22, 92], 2.2)]; const over = path(see([-A, Z], [A, Z], [A, 92], [-A, 92])); const spikes = times(12, (i) => { const x = -52 + i * 9.5; return say([[x, 0, 92], [x + 2, 0, 103], [x + 4, 0, 92]]); }).join('');
  return picture('-82 -138 164 178', 'prison', pillar(-72), block(-59, 59, -16, 16, 0, 92), s('path.line', { d: spikes }), s('path.solid', { d: path(hole) }), shade(within(hole, [[-A, 16, 0], [A, 16, 0], [A, -16, 0], [-A, -16, 0]]), 0.16), shade(within(hole, [[-A, 16, 0], [-A, 16, Z], [-A, -16, Z], [-A, -16, 0]]), 0.07), times(5, (i) => rod(-33 + i * 15.5)), rail(14), rail(44), block(-6, 12, 9, 16, 24, 40), lamp([3, 16, 32], 2),
    s('path.solid', { d: over, style: { stroke: 'none' } }), shade(over, 0.14), line(...see([-A, 0], [-A, Z], [A, Z], [A, 0])), block(-10, 10, 16, 25, 79, 87), lamp([0, 25, 83], 2.6), pillar(72));
}
/** A hall with a counter where one asks and pays. */
export function hall() {
  const W = left(-46); const V = right(-58); const screen = (x, y) => [line([x, y, 26], [x, y, 32]), glass([x - 9, y + 2, 31], [x + 9, y + 2, 31], [x + 9, y - 2, 45], [x - 9, y - 2, 45])];
  return picture('-87 -107 171 156', 'hall', block(-64, 64, -52, 56, -5, 0), fine([-58, 5, 0], [64, 5, 0]), fine([-58, 30, 0], [64, 30, 0]), fine([-20, -46, 0], [-20, 56, 0]), fine([22, -46, 0], [22, 56, 0]), block(-64, -58, -52, 56, 0, 74), block(-58, 64, -52, -46, 0, 74), glass(...W([-34, 34], [46, 34], [46, 64], [-34, 64])), times(3, (i) => fine(...W([-28, 41 + i * 8], [10 + 8 * (i % 2), 41 + i * 8]))), times(3, (i) => lamp([36, -46, 41 + i * 8], 1.8)), glass(...V([-8, 0], [26, 0], [26, 44], [-8, 44])), line(...V([9, 0], [9, 44])),
    drawn('z', 0, 21, [[-20, -14], [44, -14], [44, 26], [30, 26], [30, 2], [-20, 2]]), drawn('z', 21, 25, [[-23, -17], [47, -17], [47, 29], [27, 29], [27, 5], [-23, 5]]), screen(-4, -6), screen(22, -6), times(5, (i) => lamp([-14 + i * 10, 5, 23], 1.1)), [[-26, 42], [0, 42]].map(([x, y]) => [disc(6, 1.5, 1.5, x, y), tube([x, y, 1], [x, y, 20], 1.2)]), line([-26, 42, 18], [-13, 42, 13], [0, 42, 18]));
}
/** A laboratory: a tank with something in it, flasks, and a glass to look through. */
export function lab() {
  const Z = [0, 0, 1]; const T = 40; const flask = (x, y, k, fill) => { const r = [[0, 13 * k], [3 * k, 14 * k], [20 * k, 4.5 * k], [32 * k, 4.5 * k], [32 * k, 6 * k], [35 * k, 6 * k]]; const w = (h) => 14 * k + (4.5 - 14) * k * (h - 3 * k) / (17 * k); return [turned([x, y, T], Z, r.slice(0, 3).concat([[32 * k, 4.5 * k]]), { light: true }), turned([x, y, T], Z, [[0, 13 * k], [3 * k, 14 * k], [fill * k, w(fill * k)]], { light: true }), turned([x, y, T + 31 * k], Z, [[0, 6 * k], [3 * k, 6 * k]])]; };
  return picture('-73 -121 145 150', 'lab', block(-66, -58, -26, -18, 0, 34), block(58, 66, -26, -18, 0, 34), block(-66, -58, 18, 26, 0, 34), block(24, 60, -26, 24, 4, 34), block(-70, 70, -30, 30, 34, T), line(...left(24)([30, 14], [54, 14])), fine(...left(24)([24, 19], [60, 19])),
    turned([-42, -4, T], Z, [[0, 21], [7, 21]]), leaf([[-42, -4, T + 7], [-50, -4, T + 24], [-54, -2, T + 36]], 5), leaf([[-42, -4, T + 7], [-34, -4, T + 26], [-32, -6, T + 40]], 5), leaf([[-42, -4, T + 7], [-43, -2, T + 24], [-41, -3, T + 46]], 5), s('path.glass', { d: wall([-42, -4], 18, T + 7, T + 60), style: { 'fill-opacity': 0.16 } }), turned([-42, -4, T + 60], Z, [[0, 21], [7, 21], [10, 14]]), lamp([-38, 16, T + 3.5], 1.5),
    flask(-4, 2, 0.95, 11), flask(18, 14, 0.7, 13), block(34, 62, -12, 14, T, T + 5), cut([[52, -4, T + 5], [60, -4, T + 5], [52, 4, T + 5], [60, 4, T + 5], [54, -4, T + 38], [60, -4, T + 38], [54, 4, T + 38], [60, 4, T + 38]]), block(34, 48, -5, 7, T + 14, T + 17), tube([41, 0, T + 22], [41, 0, T + 34], 3, 5), cut([[36, -5, T + 34], [60, -5, T + 34], [36, 5, T + 34], [60, 5, T + 34], [36, -5, T + 42], [58, -5, T + 42], [36, 5, T + 42], [58, 5, T + 42]]), tube([42, 0, T + 40], [32, 0, T + 58], 4.5), lamp([41, 0, T + 18], 1.6));
}
/** A camp: two tents, a box, a lamp. */
export function camp() {
  const tent = (x, y0, y1, a, h) => { const F = left(y1); return [cut([[x - a, y0, 0], [x + a, y0, 0], [x, y0, h], [x - a, y1, 0], [x + a, y1, 0], [x, y1, h]]), s('path.solid', { d: path(F([x - a * 0.42, 0], [x + a * 0.42, 0], [x, h * 0.72])) }), shade(path(F([x - a * 0.42, 0], [x - a * 0.12, 0], [x, h * 0.72])), 0.24), fine([x + a * 0.5, y0, h * 0.5], [x + a * 0.5, y1, h * 0.5]), line([x, y1 + 0.5, h], [x, y1 + 3, h + 4])]; };
  return picture('-103 -118 201 172', 'camp', cut(stone(26, [0, 4, -8], [94, 86, 8], { n: 25, flats: [[[0, 0, 1], 0.9]] }), { edge: 'fine' }), tube([-58, -46, 0], [-58, -46, 78], 1.8), block(-64, -52, -52, -40, 78, 86), glass([-52, -50, 79.5], [-52, -42, 79.5], [-52, -42, 84.5], [-52, -50, 84.5]), glass([-62, -40, 79.5], [-54, -40, 79.5], [-54, -40, 84.5], [-62, -40, 84.5]), tent(34, -52, 8, 32, 50), tent(-32, -26, 38, 34, 54), box(34, 22, 0, 20), block(18, 32, 46, 60, 0, 9), times(6, (i) => pebble(i + 2, [-6 + 11 * cos(i / 3 * PI), 66 + 11 * sin(i / 3 * PI), 1], 4)), turned([-6, 66, 1], [0, 0, 1], [[0, 5], [5, 6, 1], [12, 3.5, 1], [20, 0.1]], { light: true }));
}
/** A reactor: a ball of light that hangs between two heavy rings, and four pipes that lead down to a foot with six sides. */
export function reactor() {
  const Z = [0, 0, 1]; const at = (a, r, z = 0) => [r * cos(a - PI / 4), r * sin(a - PI / 4), z]; const deg = PI / 180;
  const six = (r, z0, z1) => cut(times(6, (i) => at(i * PI / 3, r, z0)).concat(times(6, (i) => at(i * PI / 3, r, z1))));
  const row = (r, z, n) => times(3, (i) => times(n, (k) => { const [p, q] = [at(i * PI / 3, r, z), at((i + 1) * PI / 3, r, z)]; return lamp(add(p, add(q, p, -1), (k + 0.5) / n), 1.5); }));
  const heavy = (z, r, h, hr) => [turned([0, 0, z], Z, [[0, r - 4], [3, r], [h - 3, r], [h, r - 4]]), hole([0, 0, z + h], hr, 14, 0.36)];
  const clamps = (z, r, h, angles) => angles.map((a) => drawn('z', z, z + h, [...arcs(0, 0, r + 6, a - 45 - 11, a - 45 + 11, 4), ...arcs(0, 0, r - 7, a - 45 + 11, a - 45 - 11, 4)]));
  // one of the four pipes: out of the upper ring, round a bend, through a joint, down into the foot
  const down = (a, r, R, z = 95) => { const p = (q, h) => at(a * deg, q, h); const b = 17; const bend = times(8, (i) => p(r - b + b * sin(i * PI / 14), z - b + b * cos(i * PI / 14)));
    return [tube(p(R - 3, z), p(R + 5, z), 10.5), turned(p(r, 16), Z, [[0, 12.5], [4, 12.5], [4, 10], [8, 10]]), tube(p(r, 24), p(r, 47), 7.5, 7.5, { cap: false }), turned(p(r, 44), Z, [[0, 9.5], [6, 9.5]]), pipe([p(R + 5, z), p((R + 5 + r - b) / 2, z), ...bend, p(r, 50)], 7.5, { ends: [0, 0.5] })]; };
  const [x, y] = flat([0, 0, 52]); const halo = (r, o) => s('circle.shade', { cx: x, cy: y, r, opacity: o });
  return picture('-95 -107 190 150', 'reactor', six(92, 0, 9), row(92, 4.5, 5), six(80, 9, 16),
    down(-15, 70, 34), down(195, 70, 34), heavy(16, 42, 17, 26), clamps(19, 42, 11, [12, 51, 90, 129, 168]),
    halo(26, 0.1), halo(21, 0.12), ball([0, 0, 52], 16, { tone: 0.2 }), s('circle.glass', { cx: x, cy: y, r: 16 }), s('circle.lamp', { cx: x, cy: y, r: 8.5 }),
    heavy(86, 34, 17, 18), clamps(89, 34, 11, [56, 124]), down(23, 60, 34), down(157, 60, 34));
}
/** A flat star with five points round a, b: its corners, one far, one near. */
const points = (a, b, R, r = R * 0.45, n = 5) => times(2 * n, (i) => { const w = PI / 2 + i * PI / n; const q = i % 2 ? r : R; return [a + q * cos(w), b + q * sin(w)]; });
/** A rank: a plate with three stripes and a star. */
export function badge() {
  const F = upright(); const P = on(F); const six = (r) => times(6, (i) => { const a = PI / 2 + i * PI / 3; return [r * cos(a) * 1.020, r * sin(a)]; }); const put = (list, d) => path(list.map(([a, b]) => P(a, b, d)));
  const stripe = (b) => s('path.glass', { d: put([[-26, b - 10], [0, b + 6], [26, b - 10], [26, b - 18.5], [0, b - 2.5], [-26, b - 18.5]], 5), style: { 'fill-opacity': 0.45 } });
  return picture('-60 -64 118 124', 'badge', drawn(F, -8, 0, six(60)), drawn(F, 0, 5, six(51), { tone: 0.03 }), stripe(12), stripe(-0.5), stripe(-13), sign(put(points(0, 31, 13), 5)));
}
/** Steps that lead up to a flag. */
export function ladder() {
  const n = 5; const [D, H] = [26, 13]; const step = (i) => { const [y, z] = [60 - i * D, (i + 1) * H]; return [block(-28, 28, y - D, y, 0, z), lamp([28, y - D / 2, z - 6], 1.6)]; }; const e = 60 - n * D;
  return picture('-64 -146 154 180', 'ladder', block(-28, 28, e - D, e, 0, (n + 1) * H), tube([0, e - 13, 78], [0, e - 13, 128], 1.8), s('path.glass', { d: path([[0, e - 14, 126], [0, e - 52, 117], [0, e - 14, 102]]), style: { 'fill-opacity': 0.45 } }), times(n, (i) => step(n - 1 - i)));
}
/** A wallet with cards in it, and coins before it. */
export function wallet() {
  const F = upright([0, 0, 0], { lean: 14 }); const P = on(F); const rounded = (a0, a1, b0, b1, r) => [...arcs(a1 - r, b1 - r, r, 0, 90, 5), ...arcs(a0 + r, b1 - r, r, 90, 180, 5), ...arcs(a0 + r, b0 + r, r, 180, 270, 5), ...arcs(a1 - r, b0 + r, r, 270, 360, 5)].map(([a, b]) => [a, b, 1]); const put = (list, d) => path(list.map(([a, b]) => P(a, b, d)));
  const card = (a, b, d, w = 74) => [drawn({ ...F, o: P(0, 0, d) }, 0, 1, rounded(a, a + w, b, b + 40, 5))]; const coin = (x, y, z) => [turned([x, y, z], [0, 0, 1], [[0, 13], [4, 13]]), round(9, z + 4, 'fine', x, y)];
  return picture('-63 -53 131 132', 'wallet', drawn(F, -7, -3, rounded(-58, 58, -40, 36, 9)), card(-40, 6, -3, 70), glass(P(-36, 38, -1.9), P(26, 38, -1.9), P(26, 32, -1.9), P(-36, 32, -1.9)), card(-48, -3, -1), lamp(P(-38, 30, 0.1), 2), fine(P(-30, 30, 0.1), P(-6, 30, 0.1)), drawn(F, 0, 7, rounded(-58, 58, -40, 24, 9)), s('path.fine', { d: put(rounded(-53, 53, -35, 19, 6), 7), 'stroke-dasharray': '3 3' }), drawn({ ...F, o: P(0, 0, 7) }, 0, 3, rounded(26, 64, -16, 6, 9)), lamp(P(40, -5, 10), 3.5), coin(66, 26, -38), coin(66, 26, -33), coin(48, 48, -40));
}
/** A map with folds, a way on it and a pin where it ends. */
export function map() {
  const F = upright([0, 0, 0], { lean: 52 }); const P = on(F); const f = [-84, -42, 0, 42, 84]; const deep = (a) => { const i = Math.min(3, Math.max(0, Math.floor((a + 84) / 42))); const q = (a - f[i]) / 42; return i % 2 ? 9 * (1 - q) - 4.5 : 9 * q - 4.5; }; const M = (a, b, up = 0) => P(a, b, deep(a) + up); const N = F.n;
  const page = (i) => { const d = path([M(f[i], -50), M(f[i + 1], -50), M(f[i + 1], 50), M(f[i], 50)]); return [shape(d), shade(d, i % 2 ? 0.08 : 0.17)]; }; const land = (list) => { const d = path(soft([...list, list[0]].map(([a, b]) => [a, b]), 4).slice(0, -1).map(([a, b]) => M(a, b))); return [shade(d, 0.12), s('path.fine', { d })]; };
  const way = soft([[-66, -30], [-46, -12], [-26, -16], [-6, 4], [16, 2], [34, 22], [50, 20]], 6).map(([a, b]) => [a, b]); const dash = times(Math.floor(way.length / 3), (i) => trace(way.slice(i * 3, i * 3 + 3).map(([a, b]) => M(a, b)), 2.4)); const tip = M(56, 22); const up = (z) => add(tip, [0, 0, 1], z);
  return picture('-95 -80 189 144', 'map', times(4, page), land([[-76, 10], [-60, 34], [-30, 40], [-14, 26], [-34, 14], [-54, 2]]), land([[8, -42], [30, -24], [62, -20], [74, -36], [50, -46]]), land([[24, 44], [44, 36], [70, 44], [60, 48]]), fine(M(-84, 0), M(-42, 0), M(0, 0), M(42, 0), M(84, 0)), dash, s('path.line', { d: circle(M(-66, -30), N, 5).all }), s('path.line', { d: circle(tip, N, 8).all }), turned(tip, [0, 0, 1], [[0, 0.1], [30, 13]], { cap: false }), ball(up(38), 15.5), s('circle.glass', { cx: flat(up(38))[0], cy: flat(up(38))[1], r: 6.5 }));
}
/** A key of a keyboard: nothing stands on it. */
export function key() {
  const sq = (r, q, z) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([i, j], c) => times(5, (k) => { const a = (c * 90 + k * 22.5) * PI / 180; return [i * (r - q) + q * cos(a), j * (r - q) + q * sin(a), z]; }));
  const T = path(sq(43, 11, 27)); const dish = path(sq(35, 10, 27)); const edge = (r, q, z) => s('path.line', { d: path(sq(r, q, z).slice(17).concat(sq(r, q, z).slice(0, 8)), false) });
  return picture('-98 -54 196 116', 'key', block(-68, 68, -68, 68, -14, -6), cut([...sq(57, 9, -6), ...sq(57, 9, -3)], { edge: null, tone: -0.06 }), edge(57, 9, -3), cut([...sq(53, 10, 0), ...sq(53, 10, 5), ...sq(43, 11, 27)], { edge: null }), shape(T), shade(T, 0.2), s('path.glass', { d: dish, style: { 'fill-opacity': 0.2, 'stroke-opacity': 0.45 } }));
}
/** A warrant: a page with a head that has no face, and a target ring over it. */
export function warrant() {
  const F = upright(); const P = on(F); const put = (list, d) => path(list.map(([a, b]) => P(a, b, d))); const n = F.n; const c = P(0, 19, 10); const k = circle(c, n, 1);
  const head = [...arcs(0, 29, 10.5, -52, 232, 30), [-6.2, 18.5], [-7.5, 16], [-10, 14.2], ...arcs(-13, 5, 8, 100, 170, 8), [-21.5, 0], [21.5, 0], ...arcs(13, 5, 8, 10, 80, 8), [10, 14.2], [7.5, 16], [6.2, 18.5]]; const tick = (a) => { const at = (r) => add(add(c, F.u, r * cos(a)), F.v, r * sin(a)); return trace([at(28), at(44)], 2.2); };
  return picture('-46 -64 96 126', 'warrant', drawn(F, -4, 0, [[-42, -58], [42, -58], [42, 58], [-42, 58]]), times(4, (i) => fine(P(-30, -26 - i * 8, 0), P([30, 18, 26, 2][i], -26 - i * 8, 0))), shape(put(head, 0)), shade(put(head, 0), 0.2), s('path.glass', { d: circle(c, n, 33).all, style: { stroke: 'none', 'fill-opacity': 0.13 } }), hoop(c, n, 38, 33, 3), times(4, (i) => tick(i * PI / 2)));
}
/** A satellite with two wings. */
export function satellite() {
  const wing = (x0, x1) => { const p = (x, a) => [x, a * 0.9, -a * 0.45]; return [cut([p(x0, -22), p(x1, -22), p(x0, 22), p(x1, 22)].flatMap((q) => [q, add(q, [0, 0.45, 0.9], -2)]), { edge: 'fine' }), s('path.glass', { d: path([p(x0 + 2, -20), p(x1 - 2, -20), p(x1 - 2, 20), p(x0 + 2, 20)]) }), fine(p(x0 + 2, 0), p(x1 - 2, 0)), times(3, (i) => fine(p(x0 + (x1 - x0) * (i + 1) / 4, -20), p(x0 + (x1 - x0) * (i + 1) / 4, 20)))]; };
  return picture('-82 -51 166 103', 'satellite', wing(-94, -32), tube([-32, 0, 0], [-16, 0, 0], 2.5), block(-17, 17, -17, 17, -24, 24), line([17, -17, 8], [17, 17, 8], [-17, 17, 8]), line([17, -17, -8], [17, 17, -8], [-17, 17, -8]), tube([0, 0, 24], [0, 0, 46], 1.5), lamp([0, 0, 47], 1.8), tube([0, 17, 0], [0, 30, 0], 3), dish([-3, 40, 1], [-0.25, 1, 0.12], 24, 9), tube([17, 0, 0], [32, 0, 0], 2.5), wing(32, 94), lamp([17, 6, 16], 1.6));
}
/** A dish that listens towards n: the bowl, three thin rods, and what they hold. */
const dish = (c, n, r, deep) => { const d = unit(n); const f = add(c, d, r * 0.75); const k = circle(c, d, r); return [turned(add(c, d, -deep * 1.6), d, [[0, r * 0.2], [deep * 0.45, r * 0.24], [deep * 0.7, r * 0.55, 1], [deep * 1.15, r * 0.82, 1], [deep * 1.6, r]], { cap: false }), bowl(c, d, r, deep), [0.3, 2.4, 4.5].map((a) => line(k.at(a), f)), tube(add(f, d, -r * 0.1), add(f, d, r * 0.1), r * 0.11)]; };
/** A server: a cupboard full of slots with small lamps. */
export function server() {
  const L = left(28); const slot = (i) => { const z = 9 + i * 16.5; return [glass(...L([-30, z], [30, z], [30, z + 11], [-30, z + 11])), lamp([-25, 28, z + 5.5], 1.5), lamp([-19, 28, z + 5.5], 1.5), s('path.fine', { d: times(3, (k) => say(L([-10, z + 3 + k * 2.7], [i % 2 ? 26 : 14, z + 3 + k * 2.7]))).join('') })]; };
  return picture('-53 -126 107 155', 'server', block(-38, 38, -30, 28, 0, 4), block(-36, 36, -28, 28, 4, 112), times(6, slot).map(([g, ...rest]) => [g, rest]), times(7, (i) => fine(...right(36)([-20 + i * 6.5, 16], [-20 + i * 6.5, 60]))), line(...top(112)([-24, -18], [24, -18], [24, 18], [-24, 18], [-24, -18])), times(5, (i) => fine(...top(112)([-24, -12 + i * 6], [24, -12 + i * 6]))));
}
/** A key card: a slot to hang it up, a chip, and the sign of a key. */
export function keycard() {
  const F = upright([0, 0, 0], { lean: 30 }); const P = on(F); const [A, B, r] = [62, 39, 8]; const round4 = (a0, a1, b0, b1, q, cutoff) => [...(cutoff ? [[a1, b1 - 17], [a1 - 17, b1]] : arcs(a1 - q, b1 - q, q, 0, 90, 5).map(([a, b]) => [a, b, 1])), ...[[a0 + q, b1 - q, 90], [a0 + q, b0 + q, 180], [a1 - q, b0 + q, 270]].flatMap(([a, b, w]) => arcs(a, b, q, w, w + 90, 5).map(([x, y]) => [x, y, 1]))]; const put = (list) => path(list.map(([a, b]) => P(a, b, 0)));
  const bow8 = (q) => arcs(6, 2, q, 0, 360, 24).slice(0, -1); const keySign = `${put(bow8(13))}${put(bow8(6.5).reverse())}`; const shaft = put([[18.5, 4.5], [50, 4.5], [50, -9], [45, -9], [45, -1], [40, -1], [40, -6.5], [35, -6.5], [35, -1], [18.5, -1]]);
  return picture('-70 -51 138 104', 'keycard', drawn(F, -4, 0, round4(-A, A, -B, B, r, true)), s('path.solid', { d: put(round4(-55, -49, -14, 14, 3)) }), s('path.glass', { d: put([[-40, -10], [-17, -10], [-17, 12], [-40, 12]]) }), line(P(-40, 1), P(-17, 1)), line(P(-28.5, -10), P(-28.5, 12)), s('path.lamp', { d: keySign, 'fill-rule': 'evenodd' }), sign(shaft), s('path.glass', { d: put([[-40, -29], [50, -29], [50, -24], [-40, -24]]), style: { 'fill-opacity': 0.4 } }), fine(P(-40, 25), P(20, 25)));
}
/** A relic: a slender stone of nobody we know, on a stand. Light shines in its lines, a hole goes through it, and one corner broke off. */
export function relic() {
  const [Z0, Z1] = [12, 116]; const k = (z) => (z - Z0) / (Z1 - Z0); const wide = (z) => 26 - 9 * k(z); const deep = (z) => 9 - 3.5 * k(z); const C = 5;
  const F = (x, z) => [x, deep(z), z]; const E = (z) => [wide(z), deep(z) - C, z]; const G = (x, z) => [x, -deep(z), z]; const R = (z) => [wide(z), -deep(z), z]; const B = (z) => [wide(z) - C, deep(z), z];
  // the break: the points on its rim, and two inside of it
  const front = [F(-5, Z1), F(-1, 109.5), F(4, 110.5), F(8, 101)]; const side = [E(95), [wide(100), -1, 100], R(103)]; const back = [G(9, 113), G(3, Z1)];
  const rim = [...front, B(98), ...side, ...back]; const [m, n] = [[4, -1, 111], [11, 0, 103]];
  const flakes = [[0, 1, m, 0.3], [1, 2, m, 0.2], [2, 3, m, 0.34], [3, 4, n, 0.2], [4, 5, n, 0.32], [5, 6, n, 0.14], [6, 7, n, 0.24]];
  const c = [-1.5, 74]; const r = 14.5; const round48 = (y) => times(48, (i) => { const a = i / 24 * PI; return [c[0] + r * cos(a), y, c[1] + r * sin(a)]; }); const [near, far] = [round48(deep(c[1])), round48(-deep(c[1]))];
  const lit = (x, z0, z1) => trace([F(x * wide(z0) / 26, z0), F(x * wide(z1) / 26, z1)], 1.7);
  return picture('-62 -111 124 156', 'relic', block(-40, 40, -40, 40, -16, -6), block(-30, 30, -30, 30, -6, 12), fine(...left(30)([-22, 3], [22, 3])), lamp([30, 0, 3], 1.8),
    plate(0.06, E(Z0), R(Z0), R(103), side[1], E(95)), plate(0.12, B(Z0), E(Z0), E(95), B(98)), plate(0.2, F(-wide(Z1), Z1), front[0], back[1], G(-wide(Z1), Z1)),
    plate(0.14, F(-wide(Z0), Z0), B(Z0), B(98), ...[...front].reverse(), F(-wide(Z1), Z1)),
    shape(path(rim)), flakes.map(([a, b, q, o]) => shade(path([rim[a], rim[b], q]), o)), shade(path([rim[3], n, rim[7], rim[8], m]), 0.26), shade(path([rim[8], rim[9], m]), 0.2), shade(path([rim[9], rim[0], m]), 0.32), fine(rim[0], m, rim[8]), fine(rim[2], m, n, rim[7]), fine(rim[4], n, rim[6]),
    fine(front[1], F(-5, 101), F(-3, 96), F(-7, 90)),
    s('path.solid', { d: path(near) }), s('path.glass', { d: path(near) }), s('path.solid', { d: within(near, far) }),
    lit(-14, 59, 30), lit(-5, 55.5, 22), lit(4, 56, 36), lit(13, 62, 46), pebble(4, [16, 24, 15.5], 6.5), pebble(7, [4, 26, 13.5], 3));
}
/** A star with five points, as one gets it for good work. */
export function star() {
  const F = upright([0, 0, 0], { lean: 6 }); const P = on(F); const c = points(0, 0, 58, 25); const heart = P(0, 0, 13); const sun = [0.057, 0.514, 0.856];
  const side = (i) => { const [p, q] = [c[i], c[(i + 1) % 10]].map(([a, b]) => P(a, b, 0)); const [u, v] = [add(q, p, -1), add(heart, p, -1)]; const m = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]); const g = m[0] * F.n[0] + m[1] * F.n[1] + m[2] * F.n[2] < 0 ? -1 : 1; return shade(path([p, q, heart]), 0.1 + 0.42 * Math.max(0, g * (m[0] * sun[0] + m[1] * sun[1] + m[2] * sun[2]))); };
  return picture('-64 -64 123 121', 'star', drawn(F, -9, 0, c), shape(path(c.map(([a, b]) => P(a, b, 0)))), times(10, side), s('path.line', { d: times(5, (i) => say([heart, P(...c[2 * i], 0)])).join('') }), s('path.fine', { d: times(5, (i) => say([heart, P(...c[2 * i + 1], 0)])).join('') }));
}
/** A sun: the middle of a star system, brightest in its heart. Its edge boils, arcs of flame leap up and fall back on it, and it has spots. */
export function sun() {
  const R = 43; const at = (deg, r) => { const a = deg * PI / 180; return [r * cos(a), r * sin(a)]; }; const warm = (d, o) => s('path.lamp', { d, opacity: o });
  const zone = (r, k, seed) => uneven(r, [2, 3, 5, 7, 11].map((n) => [n, r * k / n ** 0.6]), seed); const edge = uneven(R, [[9, 0.3], [14, 0.4], [22, 0.45], [31, 0.4], [44, 0.35], [61, 0.25]], 3, { gusts: 0.45, n: 300 });
  // an arc of flame is light, so it has no outline: from p to q, h high, thin at both ends and w wide shortly after its start
  const arc = (p, q, h, w, o) => { const n = 30; const way = times(n + 1, (i) => at(p + (q - p) * i / n, R - 1 + 2.5 * i / n + h * sin(i / n * PI) ** 0.62));
    const side = (k) => way.map(([x, y], i) => { const [a, b] = [way[Math.max(0, i - 1)], way[Math.min(n, i + 1)]]; const [u, v] = [b[0] - a[0], b[1] - a[1]]; const m = k * w / 2 * sin(PI * (i / n) ** 0.6) ** 0.8 / Math.hypot(u, v); return [x - v * m, y + u * m]; }); return warm(`${say([...side(1), ...side(-1).reverse()])}Z`, o); };
  const spot = (a, r, w) => { const [cx, cy] = at(a, r).map((v) => +v.toFixed(1)); const k = Math.sqrt(1 - (r / R) ** 2); const oval = (cls, q, more) => s(`ellipse.${cls}`, { cx, cy, rx: +(w * k * q).toFixed(1), ry: +(w * q).toFixed(1), transform: `rotate(${a} ${cx} ${cy})`, ...more }); return [oval('solid', 1, { style: { stroke: 'none', 'fill-opacity': 0.75 } }), oval('fine', 1.7)]; };
  return picture('-63 -63 126 126', 'sun', s('circle.shade', { cx: 0, cy: 0, r: 60, opacity: 0.1 }), arc(-88, -30, 14, 4.4, 0.8), arc(-76, -44, 7.5, 2.2, 0.55), arc(200, 150, 11, 3.6, 0.7), arc(50, 88, 8.5, 3, 0.7), shape(edge), shade(edge, 0.35),
    warm(zone(37, 0.03, 2), 0.15), warm(zone(30, 0.05, 5), 0.22), warm(zone(22, 0.07, 8), 0.32), warm(zone(13, 0.09, 11), 0.6), spot(140, 27, 2.6), spot(118, 30, 1.5));
}
