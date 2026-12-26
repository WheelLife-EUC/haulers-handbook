// Where everything stands on the star map: numbers only, no element, so that the rule can be tried with every place of the game (test/ui-map.test.js). Owner: builder "map".
// The rule: what lies on one point is one mark with a list, never a pile. No name lies over another name, a mark, a planet or the dotted way. The important ones choose their seat first; what finds none tells its name on hover and focus.

/** The page the player chose: 792 x 508, the middle of Stanton at 397.72, 263.65, the ring of its farthest planet 564.763 wide, seen from above at a slant. */
export const PAGE = { w: 792, h: 508 }; const [MX, MY, REACH, SLANT] = [397.72, 263.65, 564.763, 0.6];
/** How far the page goes on beside the map there, at the left and at the right: what lies further out is cut off. A name may stand out into it by so much, as that of New Babbage does. */
export const BESIDE = [64, 52]; const OUT = 40;
/** So near (million km) lie the ground and the moons of a planet: on the map that is the planet itself. */
const AT_HOME = 0.5;
/** The corner "Guide me" hangs into. */
const PENNANT = [104, 72];
/** The planets, as radii: the room each one keeps free, then its globe. */
const RADII = { crusader: [37, 29], arccorp: [33, 23], microtech: [30, 20.5], hurston: [28, 18.5], 'pyro i': [21, 14.5], monox: [27, 19], bloom: [29, 20.5], 'pyro iv': [21, 14.5], 'pyro v': [37, 29], terminus: [29, 20.5], 'nyx i': [28, 19.5], 'nyx ii': [34, 25], 'nyx iii': [30, 21] };

const radii = (name) => RADII[String(name).toLowerCase()] ?? [26, 18]; const spread4 = ([left, right], up, down) => [left, up, right, down];
const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
export const placed = (o) => o != null && Number.isFinite(o.x) && Number.isFinite(o.y);
/** Which mark of a point is its face: the important ones, then what has words, then the order given. */
const rank = ({ o, gate }, open) => (o.best ? 5 : o.here ? 4 : o.second ? 3 : o.id != null && o.id === open ? 2 : o.dim ? -1 : gate ? 1 : o.number != null || (o.words != null && String(o.words) !== String(o.name)) ? 0.5 : 0);

/** The largest scale at which everything is inside, with the star as near as can be to its seat on the chosen page. */
function fit(points, w, tall, k, start, [mx, my]) {
  for (let K = start; ; K *= 0.97) {
    const side = (n, most, want) => { const low = Math.max(...points.map((p) => p.room[n] - p.flat[n] * K)); const high = Math.min(...points.map((p) => most - p.room[n + 2] - p.flat[n] * K)); return [low <= high ? clamp(want, low, high) : null, high]; };
    const up = MY * tall / PAGE.h; const [x] = points.length ? side(0, w, MX * k - mx * K) : [MX * k]; let [y, low] = points.length ? side(1, tall, up - my * K) : [up, up];
    if (K < start / 40) return [K, x ?? MX * k, y ?? up]; if (x == null || y == null) continue;
    const hidden = points.filter((p) => x + p.flat[0] * K > w - PENNANT[0] - 8 && y + p.flat[1] * K < PENNANT[1]); if (!hidden.length) return [K, x, y];
    y += Math.max(...hidden.map((p) => PENNANT[1] - y - p.flat[1] * K)); if (y <= low) return [K, x, y];
  }
}

/**
 * The map for one width: where the star, the rings, the planets and the marks stand, which marks share one point and how the dotted way runs.
 * names: one chooses on this map, every mark says its name. In a crowd a plain mark that would touch the ball of a planet then belongs to that planet, else the planet finds no room for its own name.
 * beside: how far the page goes on at the left and at the right of the map. Every press and the ring of its focus stay inside of it.
 * Gives { w, tall, k, K, s, star: [x, y], rings: [radius], balls: [{ name, at, r, globe }], spots: [{ at, r, all: [{ o, gate }], face, world, gate, best, here, second, open }], ways: [[[x, y], [x, y]]] }.
 */
export function chart({ planets = [], marks = [], gates = [], trip = false, open = null, names = false, beside = BESIDE } = {}, w = PAGE.w, tall = w * PAGE.h / PAGE.w) {
  const k = w / PAGE.w; const s = clamp(k, 0.8, 1.25); const m = Math.min(1, k); const flat = (o) => [o.y, o.x * SLANT];
  /** The air a press of this radius needs at the left and at the right, with 6 px for the ring of the focus. */
  const rim = (r, left, right) => { const need = Math.max(18, r) + 6; return [Math.max(left, need - beside[0]), Math.max(right, need - beside[1])]; };
  const worlds = planets.filter(placed).map((p) => ({ name: p.name, x: p.x, y: p.y, flat: flat(p), room: spread4(rim(radii(p.name)[0] * k + 3, 11.9 * k, 8.4 * k), 34 * m, 40 * m) }));
  const size = (x) => (x.o.best ? 15 : x.o.here ? 14 : x.gate ? 10 : x.o.second ? 6 : 4.5) * s;
  // a gate is a place too: one that stands among the marks is that mark, and keeps its own words and its own press
  const own = new Set(marks.map((o) => o?.id).filter((id) => id != null)); const leads = new Map(gates.filter((g) => own.has(g?.id)).map((g) => [g.id, g]));
  const all = [...marks.map((o, i) => (leads.has(o?.id) ? { o: { ...leads.get(o.id), ...o }, i, gate: true } : { o, i })), ...gates.filter((g) => !own.has(g?.id)).map((o, i) => ({ o, i: marks.length + i, gate: true }))].filter(({ o }) => placed(o)).map((x) => ({ ...x, flat: flat(x.o), rank: rank(x, open), room: spread4(rim(size(x) + 2, 16, 16), 16, 28 * m) }));
  for (const x of all) { const far = (p) => Math.hypot(p.x - x.o.x, p.y - x.o.y); const near = worlds.reduce((a, p) => (!a || far(p) < far(a) ? p : a), null); if (near && far(near) <= AT_HOME) x.world = near; }
  const points = [...worlds, ...all.filter((x) => !x.world)]; const reach = Math.max(...(worlds.length ? worlds : all.map(({ o }) => o)).map((p) => Math.hypot(p.x, p.y)), 0);
  const middle = [0, 1].map((n) => (Math.min(0, ...worlds.map((p) => p.flat[n])) + Math.max(0, ...worlds.map((p) => p.flat[n]))) / 2);
  const [K, cx, cy] = fit(points, w, tall, k, Math.min(30, REACH / (reach || 1)) * k, middle); const on = ([a, b]) => [cx + a * K, cy + b * K];

  // the planets are not to scale: they get smaller with the map, but never so small that nobody knows them. Two that nearly touch stand side by side, the small one in front, in its true direction where it stays on the map there
  const b = clamp(Math.sqrt(K / (13 * k)), 0.62, 1); const balls = worlds.map((p) => { const [r, globe] = radii(p.name).map((x) => x * k * b); return { name: p.name, world: p, far: Math.hypot(p.x, p.y), at: on(p.flat), r, globe: Math.max(globe, Math.min(r - 1.5, 9)) }; }).sort((p, q) => q.r - p.r);
  for (const [i, p] of balls.entries()) for (const q of balls.slice(0, i)) {
    const d = between(p.at, q.at); const need = q.r + p.r * 0.5; if (d >= need) continue; const t = d > 0.01 ? turnOf(q.at, p.at) : 180; const seatsOf = [0, 20, -20, 40, -40, 60, -60, 80, -80, 100, -100, 120, -120, 150, -150, 180].map((by) => point(q.at, t + by, need));
    p.at = seatsOf.find(([x, y]) => x >= p.world.room[0] && x <= w - p.world.room[2] && y >= 34 * m && y <= tall - 40 * m && !balls.slice(0, i).some((o) => o !== q && between(o.at, [x, y]) < o.r + p.r * 0.5)) ?? seatsOf[0];
  }

  const spots = [];
  /** What the ball of a planet would hide stands at its edge, so far that its middle can be pressed, and free of the ring around the ball: two that read as two. Where one chooses any planet can get that ring, and nothing moves when it does. */
  const clear = (at, r) => {
    const need = (p) => Math.max(18.5, p.r + (names || all.some((y) => y.world === p.world && (y.o.here || y.o.best)) ? 4 : 0) + r + 3.5); const hidden = (a) => balls.find((p) => between(a, p.at) < need(p) - 0.01); const p = hidden(at); if (!p) return at;
    const t = between(p.at, at) > 0.01 ? turnOf(p.at, at) : 0; const free = [0, 20, -20, 40, -40, 60, -60, 80, -80, 100, -100, 130, -130, 160, -160, 180].map((by) => point(p.at, t + by, need(p))); const [low, high] = rim(r + 2, 0, 0); return free.find((a) => !hidden(a) && a[0] >= low && a[0] <= w - high) ?? free.find((a) => !hidden(a)) ?? free[0];
  };
  const group = (near) => {
    spots.length = 0;
    for (const x of [...all].sort((p, q) => q.rank - p.rank || p.i - q.i)) {
      const ball = x.world && balls.find((p) => p.world === x.world); const r = size(x); const at = ball ? ball.at : clear(on(x.flat), r);
      const home = spots.find((p) => (ball ? p.world === x.world : !p.world && Math.hypot(p.at[0] - at[0], p.at[1] - at[1]) < Math.max(near, p.r + r + 6)));
      if (home) home.all.push(x); else spots.push({ at, r: ball ? ball.r + 3 : r, world: x.world ?? null, ball: ball ?? null, all: [x] });
    }
  };
  group(18); if (spots.filter((p) => !p.ball).length > 16) { // a crowd: what is close together counts as one point sooner
    if (names) for (const x of all) if (!x.world && !x.gate && x.rank <= 0) { const [ax, ay] = on(x.flat); x.world = balls.find((p) => Math.hypot(p.at[0] - ax, p.at[1] - ay) < p.r + size(x) + 12)?.world; }
    group(26);
  }
  for (const p of spots) { const [first] = p.all; const has = (word) => p.all.some((x) => x.o[word]); Object.assign(p, { face: first.o, gate: p.all.find((x) => x.gate)?.o ?? null, best: has('best'), here: has('here'), second: has('second'), open: open != null && (p.world?.name === open || p.all.some((x) => x.o.id === open)) }); if (!p.world && p.all.length > 1 && first.rank < 2) { p.r = Math.max(p.r, 12, 11 * s); p.at = clear(p.at, p.r); } }
  const find = (id) => spots.find((p) => p.all.some((x) => (x.o.id ?? x.o.name) === id)); const stops = trip === true ? [spots.find((p) => p.here), spots.find((p) => p.best)] : Array.isArray(trip) ? trip.map(find) : trip ? [find(trip.from), find(trip.to)] : [];
  const ways = stops.slice(1).map((p, i) => [stops[i], p]).filter(([a, z]) => a && z && a !== z).map(([a, z]) => [a.at, z.at]);
  return { w, tall, k, K, s, b, star: [cx, cy], rings: [...balls].sort((p, q) => q.far - p.far).map((p) => p.far * K).filter((r, i, all) => !i || all[i - 1] - r > 4), balls, spots, ways };
}

// --- Boxes [left, top, wide, high], circles and lines ---
export const meet = (a, b, air = 0) => a[0] < b[0] + b[2] + air && b[0] < a[0] + a[2] + air && a[1] < b[1] + b[3] + air && b[1] < a[1] + a[3] + air;
/** How far a box is from a point: 0 for one inside of it. */
export const off = ([x, y, w, h], [cx, cy]) => Math.hypot(cx - clamp(cx, x, x + w), cy - clamp(cy, y, y + h));
/** Does the line from p to q go through this box? */
export function cuts([x, y, w, h], p, q, air = 0) {
  let [from, to] = [0, 1]; const d = [q[0] - p[0], q[1] - p[1]];
  for (const [n, low, high] of [[0, x - air, x + w + air], [1, y - air, y + h + air]]) { if (!d[n]) { if (p[n] < low || p[n] > high) return false; continue; } const [a, b] = [(low - p[n]) / d[n], (high - p[n]) / d[n]]; from = Math.max(from, Math.min(a, b)); to = Math.min(to, Math.max(a, b)); if (from > to) return false; }
  return true;
}
/** How many rings run through this box: a ring is a circle once the slant is taken out. */
export function crossed([x, y, w, h], [cx, cy], rings) {
  const [a, c, b, d] = [x - cx, x + w - cx, (y - cy) / SLANT, (y + h - cy) / SLANT]; const near = Math.hypot(clamp(0, a, c), clamp(0, b, d)); const far = Math.hypot(Math.max(-a, c), Math.max(-b, d));
  return rings.filter((r) => r > near && r < far).length;
}
/** The air around the words of a name, where its soft ground runs out: left, above, right, below. */
export const AIR = [12, 6, 12, 8]; const ink = ([x, y, w, h]) => [x + AIR[0], y + AIR[1], w - AIR[0] - AIR[2], h - AIR[1] - AIR[3]];

/** The seats around a mark, the nicest first: [name, left, top, what it costs]. For the best one, the player's own and a planet as the chosen page has them. */
function around({ at: [x], r, big, here, ball, number, w, h }, k, [least, most]) {
  const level = big ? 1 - h / 2 : ball ? 1 - h / 2 : 1 - Math.min(h / 2, 29); const over = (d) => clamp(d - w / 2, least - 12 - x, most + 12 - x - w); const list = [];
  const gap = big ? Math.max(20, r - 3) : ball ? clamp((r - 3) / Math.min(1, k) + 2, 16, Math.max(34, r - 8)) : number ? Math.max(16, r - 4) : Math.max(4, r - 4); const aslant = ball ? 0.12 : 0.05; const beside = (far, more) => { for (const d of [0, -10, 10, -20, 20, -32, 32]) list.push(['right', far, level + d, more + Math.abs(d) * aslant], ['left', -w - far, level + d, more + 2.5 + Math.abs(d) * aslant]); };
  beside(gap, 0); if (gap > r) beside(Math.max(2, r - 4), 1.2);
  for (const d of [0, -w / 4, w / 4, -w / 2 + 14, w / 2 - 14]) list.push(['below', over(d), r + 1, 2 + Math.abs(d) / w], ['above', over(d), -r - h + 1, 3 + Math.abs(d) / w]);
  list.push(['under', 2 - r, r + 4, here ? -1 : 2.2]); beside(gap + 14, 4);
  return list;
}

/** Seats farther away, all around. */
function about({ r, w, h }) { const list = []; for (const far of [16, 32, 52, 76, 104]) for (let turn = 0; turn < 16; turn++) { const [c, d] = [Math.cos(turn * Math.PI / 8), Math.sin(turn * Math.PI / 8)]; list.push([c < -0.5 ? 'left' : c > 0.5 ? 'right' : d < 0 ? 'above' : 'below', c * (r + far + w / 2 - 12) - w / 2, d * (r + far + h / 2 - 7) - h / 2, 8 + far / 8]); } return list; }

/**
 * Free seats for the names. names: [{ at, r, big, here, ball, number, seat, firm, bare, spare, sizes: [[w, h], …] }], the important ones first; sizes is the name in full and then shorter and shorter. firm: it is cut only for itself, not because others are; bare: its last size is a number without a name, and it rather stands a little farther away than says so little. spare: a name that is nice to have, never at the cost of another one.
 * taken: boxes nothing may lie in, side: how far a name may stand out to the left and one above or below its mark to the right, foot: how far below. Gives for each name { side, left, top, level, box } or null where none is free.
 */
export function seats(map, names, { taken = [], side = [12, OUT], foot = 22 } = {}) {
  const { w, tall, k, star, rings, balls, spots, ways } = map; const bounds = [-side[0], w + side[1]]; const boxes = [...taken.map(spread), [w - PENNANT[0], -60, PENNANT[0] + 60, PENNANT[1] + 56]]; const fixed = boxes.length;
  const rounds = [...balls.map((p) => [p.at, p.r]), ...spots.map((p) => [p.at, p.r + 2]), [star, 15 * k]];
  const blocked = (q) => q[0] < bounds[0] || q[0] + q[2] > bounds[1] || q[1] < -4 || q[1] + q[3] > tall + foot || boxes.some((t) => meet(q, t)) || rounds.some(([at, r]) => off(q, at) < r + 2) || ways.some(([a, z]) => cuts(q, a, z, 5));
  /** A name reads as the name of what is nearest to it, and of a mark right beside it on its line. A plain name right beside the star would be that of the star. 0: it is clear whose name this is, 1: it could be taken for that of another one, 2: it is. */
  const misread = (n, q) => {
    const own = off(q, n.at) - n.r; const level = ([, y]) => y > q[1] - 4 && y < q[1] + q[3] + 4; const before = ([x]) => x < q[0]; const mine = level(n.at);
    return Math.max(own > 36 ? 2 : own > 24 ? 1 : 0, ...rounds.map(([at, r]) => { if (at === n.at) return 0; const d = off(q, at) - r; if (at === star) return !n.firm && !n.number && level(at) && d < 10 ? 1 : 0; if (d < own - 6) return 2; if (d < own) return 1; return level(at) && (mine && before(n.at) ? d < 8 : mine ? before(at) && d < own + 14 : d < 40) ? 1 : 0; }));
  };
  /** Words that lie over the press of another mark, 36 px across, take a part of it: rather not. */
  const covers = (n, q) => spots.reduce((sum, p) => sum + (p.at === n.at ? 0 : clamp((18 - off(q, p.at)) / 6, 0, 1.5)), 0);
  const free = (n, level, { sure = false, wider = false } = {}) => {
    const [wide, high] = n.sizes[level]; const [x, y] = n.at; let best = null;
    for (const [name, left, top, cost] of (wider ? about : around)({ ...n, w: wide, h: high }, k, bounds)) {
      const box = [x + left, y + top, wide, high]; const q = ink(box); if (/right|left/.test(name) && q[0] + q[2] > w) continue; const wish = n.seat === name ? -20 : 0; if ((best && cost + wish >= best.cost) || blocked(q)) continue;
      const wrong = misread(n, q); if (wrong > (sure ? 0 : n.firm ? 2 : 1)) continue; const sum = cost + wish + crossed(q, star, rings) + covers(n, q) + wrong * 3;
      if (!best || sum < best.cost) best = { side: name, left, top, level, box, cost: sum };
    }
    return best;
  };
  const sit = (n, from) => {
    const levels = n.sizes.map((_, i) => i).slice(Math.min(from, n.sizes.length - 1)); let hit = null; const look = (o, those = levels) => { for (const i of those) if (!hit) hit = free(n, i, o); };
    if (!n.firm) look({ sure: true }); if (n.firm || n.ball || n.number) { if (n.bare) for (const wider of [false, true]) look({ wider }, levels.slice(0, -1)); look({}); if (n.firm || (n.ball && !n.spare)) look({ wider: true }); } // what the page is about, and a planet, has its words in any case, and be it a little farther away
    if (hit) boxes.push(spread(ink(hit.box))); return hit;
  };
  // all plain names are cut in the same way, so that they look alike: the first way in which every one of them finds a seat, else the one with the most of them
  const must = names.filter((n) => !n.spare); const most = Math.max(0, ...must.map((n) => n.sizes.length - 1)); let kept = null;
  for (let level = 0; level <= most; level++) { boxes.length = fixed; const got = must.map((n) => sit(n, n.firm ? 0 : level)); const count = got.filter(Boolean).length; if (!kept || count > kept.count) kept = { got, count, boxes: boxes.slice() }; if (count === must.length) break; }
  boxes.length = 0; boxes.push(...(kept?.boxes ?? [])); const found = new Map(must.map((n, i) => [n, kept.got[i]])); for (const n of names) if (n.spare) found.set(n, sit(n, 0));
  return names.map((n) => found.get(n));
}
/** Between two names stay 14 px sideways and 6 px up and down, else they read as one. */
const spread = ([x, y, w, h]) => [x - 14, y - 6, w + 28, h + 12];

/** A free place for a block at the edge, the legend or the other star systems: the first of these places [left, top] that covers nothing, or null. */
export function edge({ balls, spots, ways, star, k }, [w, h], places, taken = []) {
  return places.find(([x, y]) => { const q = [x, y, w, h]; return !taken.some((t) => meet(q, t, 8)) && !balls.some((p) => off(q, p.at) < p.r + 12) && !spots.some((p) => off(q, p.at) < p.r + 10) && off(q, star) > 20 * k && !ways.some(([a, z]) => cuts(q, a, z, 8)); }) ?? null;
}
// --- The way as a picture: worlds, stations and gates, the ways between them, plates with names ---
const between = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]); const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; const RAD = Math.PI / 180;
const point = ([x, y], turn, far) => [x + Math.cos(turn * RAD) * far, y + Math.sin(turn * RAD) * far]; const turnOf = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
/** How a way bends, in degrees beside the straight line from world to world: where it leaves, how far from the edge, where it arrives, how far, whereto its start and its end point, how strongly. Out and home; those between two worlds are the ones of the chosen page. */
const BENDS = { lying: [[-29.4, 17.8, 40.6, 22.8, -31.8, 34.8, 0.385], [-58.4, 12, 42.9, 26, -51.4, 24.6, 0.4]], upright: [[-26.7, 14.7, 37.1, 15.5, -20.3, 35.3, 0.38], [-58.4, 11.6, 37.7, 15, -28.1, 25.3, 0.38]], more: [[-12, 13, 12, 17, -12, 12, 0.35], [-34, 12, 34, 20, -30, 30, 0.38]] };
/** The curve from one world to another: four points, start, two that pull, end. near: how much closer to the worlds it keeps where there is little room. */
function bend(a, b, [leave, off1, arrive, off2, first, last, pull], near = 1) { const t = turnOf(a.at, b.at); const [from, to] = [point(a.at, t + leave, a.r + off1 * near), point(b.at, t + 180 + arrive, b.r + off2 * near)]; const far = between(from, to) * pull; return [from, point(from, t + first, far), point(to, t + last, -far), to]; }
const on = ([a, b, c, d], t) => [0, 1].map((n) => (1 - t) ** 3 * a[n] + 3 * (1 - t) ** 2 * t * b[n] + 3 * (1 - t) * t * t * c[n] + t ** 3 * d[n]);
/** The two parts of a curve that is cut at t. */
function halves([a, b, c, d], t) { const [e, f, g] = [mix(a, b, t), mix(b, c, t), mix(c, d, t)]; const [m, o] = [mix(e, f, t), mix(f, g, t)]; const cut = mix(m, o, t); return [[a, e, m, cut], [cut, o, g, d]]; }
const FINE = Array.from({ length: 101 }, (_, i) => i / 100);
/** The points of a curve, at most 12 px from one to the next, so that no plate finds a gap between them. */
const along = (c) => { const n = clamp(Math.ceil((between(c[0], c[1]) + between(c[1], c[2]) + between(c[2], c[3])) / 12), 24, 200); return Array.from({ length: n + 1 }, (_, i) => on(c, i / n)); };

/**
 * Where everything stands in the picture of a way, for a room of any size: lying (from the lower left to the upper right), upright in a slim room, a strip in a low one. With two worlds it is the chosen page.
 * nodes: [{ gate, sizes: [[w, h, cost], …], words: [[w, h], …] }] from the start to the end: sizes of the plate with its name, the full one first, then those that say less or in smaller letters, with what that costs, and of the words on the way to it. back: the sizes of the plate on the way back, true for a way back without words.
 * Gives { shape, cost, nodes: [{ at, r, plate }], ways: [{ lines: [curve], end: curve, tip, plate }], home, behind: [x, y, r], wall: [[x, y], …] }; a plate is { x, y, level } (left, top) or null where there is no room, tip the length of the arrow's arms, wall the part of the picture that lies behind the first gate. Of all it could do it takes what costs least: a name lost 100, words on a way 12, the way back 6, only its words 3.
 */
export function route(nodes, w, tall, { back = null } = {}) {
  const n = nodes.length; const shape = w < 300 ? 'upright' : tall < 250 ? 'strip' : 'lying'; const [slim, low] = [shape === 'upright', shape === 'strip']; const two = n === 2 && !low; const k = slim ? clamp(Math.min(w / 186, tall / 512), 0.6, 1.3) : clamp(Math.min(w / 512, tall / 444), 0.5, 1.3);
  const sizes = nodes.map((o) => o.sizes ?? []); const most = Math.max(0, ...sizes.map((x) => x.length - 1)); let best = null;
  for (const both of back ? [true, false] : [false]) for (let level = 0; level <= most && !(best && best.cost <= level); level++) { const now = lay(level, both); if (back && !both) now.cost += 6; if (!best || now.cost < best.cost) best = now; } return best;

  function lay(level, both) {
    const plate = (i) => sizes[i][Math.min(level, sizes[i].length - 1)] ?? [0, 0]; const highest = Math.max(0, ...nodes.map((_, i) => plate(i)[1])); const [first, last] = [0, n - 1]; let at; let gap; let cost = 0;
    let r = nodes.map((o, i) => (low ? clamp((tall - 41 - highest) / 2, 16, i === 0 ? 54 : o.gate ? 40 : 42) : k * (i === 0 ? (two ? (slim ? 60 : 78) : slim ? 44 : 60) : i === last ? (slim ? 34 : 42) : o.gate ? (slim ? 32 : 42) : slim ? 28 : 40)));
    /** The first and the last where their plates have room, the others between them, the same air between all. */
    const set = () => {
      const x = (i, share) => { const side = Math.max(r[i] + 10, slim ? 0 : Math.min(plate(i)[0], w - 20) / 2 + 10); return clamp(share * w, Math.min(side, w / 2), Math.max(w - side, w / 2)); };
      const line = low ? Math.max(14, (tall - Math.max(...r) * 2 - 13 - highest) / 2) + Math.max(...r) : 0; const rim = slim ? clamp(44 + (tall - 512) * 0.25, 14, two ? 60 : 20) : clamp(22 + (tall - 444) * 0.1, 14, 40); const top = slim ? (two ? clamp(73 + (tall - 512) * 0.4, 14, 90) : 18) : two ? clamp(55 + (tall - 444) * 0.35, 14, 90) : clamp(28 + (tall - 444) * 0.2, 14, 60);
      const a = [x(first, slim ? 0.4516 : two ? 0.3125 : 0.5 / n), low ? line : tall - rim - plate(first)[1] - (slim ? 7 : 13) - r[first]]; const z = [x(last, slim ? 0.559 : two ? 0.6875 : 1 - 0.5 / n), low ? line : top + plate(last)[1] + (slim ? 8 : 10) + r[last]];
      if (n < 2) { at = [low ? a : [w / 2, (a[1] + z[1]) / 2]]; gap = Infinity; return; }
      const far = between(a, z); gap = (far - r[first] - r[last] - r.slice(1, -1).reduce((sum, v) => sum + 2 * v, 0)) / (n - 1); let done = r[first] + gap; at = nodes.map((_, i) => { if (i === first) return a; if (i === last) return z; const p = mix(a, z, (done + r[i]) / (far || 1)); done += 2 * r[i] + gap; return slim ? [12 + r[i], p[1]] : p; });
    };
    set(); for (let turn = 0; turn < 4 && gap < (slim ? 44 : 56) - 0.5; turn++) { const [want, all] = [(slim ? 44 : 56) * (n - 1), r[first] + r[last] + r.slice(1, -1).reduce((sum, v) => sum + 2 * v, 0)]; const f = clamp((gap * (n - 1) + all - want) / all, 0.3, 1); r = r.map((v) => Math.max(slim ? 17 : 20, v * f)); set(); }

    if (!low && n > 1 && at[first][1] - at[last][1] < 70) cost += 4; // the goal stands higher than the start
    const spots = nodes.map((_, i) => ({ at: at[i], r: r[i] })); const near = two ? 1 : clamp(gap / 62, 0.45, 1); const ways = spots.slice(1).map((b, i) => bend(spots[i], b, two ? BENDS[shape][0] : BENDS.more[0], near)); const home = both && n > 1 ? bend(spots[last], spots[first], two ? BENDS[shape][1] : BENDS.more[1]) : null;
    const lines = [...ways, home].filter(Boolean).map(along); const taken = [];
    const free = (box, own, air) => { const [x, y, a, b] = box; return x >= 8 && x + a <= w - 8 && y >= 8 && y + b <= tall - 8 && !taken.some((t) => meet(box, t, 7)) && !spots.some((p) => off(box, p.at) < p.r + 4) && !lines.some((l) => l !== own && l.some((p) => off(box, p) < air)); };
    /** The first of these places where nothing else is. */
    const seat = (places, [a, b], own = null, air = 6) => { const hit = places.map(([x, y]) => [x, y, a, b]).find((box) => free(box, own, air)); if (hit) taken.push(hit); return hit ? { x: hit[0], y: hit[1] } : null; };
    /** A name stands under its world, the last one over it, else beside it; where it finds no room it says less. */
    const named = (i) => {
      const { at: [x, y], r: ri } = spots[i]; const mid = slim && (i === first || i === last) ? w / 2 : x;
      for (let l = Math.min(level, sizes[i].length - 1); l >= 0 && l < sizes[i].length; l++) {
        const [a, b, less = l] = sizes[i][l]; const row = (y0) => [0, 16, -16, 32, -32, 52, -52, 76, -76].map((d) => [clamp(mid - a / 2 + d, 10, Math.max(10, w - 10 - a)), y0]); const [under, over] = [row(y + ri + (slim ? 7 : 13)), row(y - ri - (slim ? 8 : 10) - b)]; const beside = [0, 14, -14, 28, -28, 44, -44].flatMap((d) => [[x + ri + 10, y - b / 2 + d], [x - ri - 10 - a, y - b / 2 + d]]);
        const got = seat(i === last && i > 0 && !low ? [...over, ...beside, ...under] : [...under, ...beside, ...over], [a, b]); if (got) { cost += less; return { ...got, level: l }; }
      }
      if (sizes[i].length) cost += 100; return null;
    };
    const names = []; for (const i of new Set([first, last, ...nodes.keys()])) if (i >= 0) names[i] = named(i);
    /** Words on a way: beside it, on the side it bends to; in the middle of a long one, which then opens for them; else on its other side. */
    const spoken = (c, line, words, lost, before = []) => {
      const [x, y] = on(c, 0.5); const long = line.slice(1).reduce((sum, p, i) => sum + between(line[i], p), 0); const turn = turnOf(c[0], c[3]) * RAD;
      for (const [level, size] of words.entries()) {
        const [a, b] = size; const beside = (side) => [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8].map((t) => { const [p, q] = [on(c, t - 0.02), on(c, t + 0.02)]; const d = between(p, q) || 1; const [nx, ny] = [(q[1] - p[1]) / d * side, (p[0] - q[0]) / d * side]; const far = 9 + Math.abs(nx) * a / 2 + Math.abs(ny) * b / 2; const [mx, my] = on(c, t); return [mx + nx * far - a / 2, my + ny * far - b / 2]; });
        let got = seat(before.map(([dx, dy]) => [x + dx, y + dy - b / 2]), size, null, 3) ?? seat(beside(1), size); /* the place of the chosen page lies a little closer to its way */ let open = false;
        if (!got && long >= Math.abs(Math.cos(turn)) * a + Math.abs(Math.sin(turn)) * b + 110) { got = seat([[x - a / 2, y - b / 2]], size, line); open = !!got; }
        got ??= seat(beside(-1), size); if (!got) continue; cost += level; if (!open) return { plate: { ...got, level }, lines: [c] };
        const clear = (t) => off([x - a / 2, y - b / 2, a, b], on(c, t)) > 6; return { plate: { ...got, level }, lines: [halves(c, FINE.findLast((t) => t < 0.5 && clear(t)))[0], halves(c, FINE.find((t) => t > 0.5 && clear(t)))[1]] };
      }
      if (words.length) cost += lost; return { plate: null, lines: [c] };
    };
    const told = ways.map((c, i) => ({ ...spoken(c, lines[i], nodes[i + 1].words ?? [], 12), end: c, tip: 14.8 * clamp(near * 1.15, 0.6, 1) })); const way = home && { ...spoken(home, lines.at(-1), Array.isArray(back) ? back : [], 3, [[10, 21.7]]), end: home, tip: 14.8 };

    // the first gate parts two star systems: the wall through it stands across the way, and what is large behind the last world stays on its side
    const g = nodes.findIndex((o, i) => o.gate && i > 0 && i < last); const [a, z, m] = [at[g - 1], at[g + 1], at[g]]; const side = ([x, y]) => (x - m[0]) * (z[0] - a[0]) + (y - m[1]) * (z[1] - a[1]); const corners = [[0, 0], [w, 0], [w, tall], [0, tall]];
    const wall = g < 0 ? null : corners.flatMap((p, i) => { const q = corners[(i + 1) % 4]; const [s, t] = [side(p), side(q)]; return [...(s >= 0 ? [p] : []), ...(s * t < 0 ? [mix(p, q, s / (s - t))] : [])]; });
    const big = low ? 0.62 : clamp(tall / (slim ? 512 : 444), 0.6, 1.3); const giant = slim ? [w + 28 * big, 40 * big, 196 * big] : [w - 34 * big, -34 * big, 316 * big]; if (g > 0) giant[2] = Math.max(giant[2] * 0.5, Math.min(giant[2], between(giant, m) - r[g] - 18));
    return { shape, cost, nodes: spots.map((p, i) => ({ ...p, plate: names[i] ?? null })), ways: told, home: way, behind: giant, wall };
  }
}
