// The drawings of ships.mjs: a ship from above out of its length and width, a hand tool with its five heads, a body in five pieces, boxes of cargo with what is in them.
// All made here of a few points, none of them the true shape of a ship, a suit or a tool of the game. In .outline, .inked the classes solid, shade, fine, glass, line say how a face is painted.
import { s } from './base.mjs';

const hold = (x, low, high) => Math.max(low, Math.min(high, x)); const at = (n) => +n.toFixed(2);
const draw = (points, close = true) => `M${points.map(([x, y]) => `${at(x)} ${at(y)}`).join('L')}${close ? 'Z' : ''}`;
const other = (points) => points.map(([x, y]) => [-x, y]);
/** The right half of a shape, from its nose to its tail, and the same at the left. */
const whole = (half) => draw([...half, ...other(half).reverse()]);

// --- Ships from above ---
/**
 * The faces of a ship from above, made of nothing but its length and width, in meters, the middle at 0, 0, the nose up: [class, path, how dark, points of its right half].
 * Its cockpit, doors and lines have true sizes, so a large ship looks large. k: how many pixels a meter gets; what would stand closer than a few pixels is left away.
 */
function faces(length, width, k = 8) {
  const l = hold(Number(length) || 20, 1, 2000); const w = hold(Number(width) || l * 0.6, 0.5, 2000); const [L, W] = [l / 2, w / 2]; const r = w / l; const all = [];
  const solid = (half) => all.push(['solid', whole(half), null, [[0, half[0][1]], ...half, [0, half.at(-1)[1]]]]); const shade = (d, dark) => all.push(['shade', d, dark]); const fine = (d) => all.push(['fine', d]); const glass = (half) => all.push(['glass', whole(half)]);
  const twice = (points, dark = 0) => { all.push(['solid', draw(other(points))], ['solid', draw(points), null, points]); if (dark) shade(draw(points), dark); };
  const seen = (meters) => meters * k >= 5; // lines closer than this would run together
  const box = (x0, x1, y0, y1, cut = 0) => [[x0 + cut, y0], [x1 - cut, y0], [x1, y0 + cut], [x1, y1 - cut], [x1 - cut, y1], [x0 + cut, y1], [x0, y1 - cut], [x0, y0 + cut]];
  const across = (y, x) => `M${at(-x)} ${at(y)}H${at(x)}`; const both = (path) => fine(path(1) + path(-1)); const light = (half, end = half.at(-1)[1]) => shade(draw([[0, half[0][1]], ...half, [0, end]]), 0.1);
  const nozzle = (x, y, a, long) => twice([[x - a, y], [x + a, y], [x + a * 1.25, y + long], [x - a * 1.25, y + long]], 0.1);
  if (l < 9 && r < 0.45) { // a bike: a slim body, a skid at each side
    twice([[W * 0.62, -L * 0.62], [W, -L * 0.4], [W, L * 0.56], [W * 0.62, L * 0.74]], 0.06); fine(across(-L * 0.12, W * 0.7) + across(L * 0.34, W * 0.7));
    const body = [[W * 0.12, -L], [W * 0.34, -L * 0.74], [W * 0.42, -L * 0.16], [W * 0.3, L * 0.2], [W * 0.4, L * 0.62], [W * 0.24, L]]; solid(body); light(body);
    if (seen(1)) { glass([[W * 0.16, -L * 0.62], [W * 0.26, -L * 0.36], [W * 0.18, -L * 0.24]]); fine(across(L * 0.05, W * 0.3) + across(L * 0.72, W * 0.3)); }
  } else if (l < 9) { // something that drives: wheels, a cabin, a bed
    const wheels = l < 7.4 ? [-0.6, 0.6] : [-0.66, 0.1, 0.66]; for (const y of wheels) { const long = L * (wheels.length === 2 ? 0.24 : 0.2); twice(box(W * 0.7, W, y * L - long, y * L + long, W * 0.06), 0.14); if (seen(1.2)) for (const t of [-0.4, 0.4]) both((m) => `M${at(m * W * 0.7)} ${at(y * L + long * t)}H${at(m * W)}`); }
    const body = [[W * 0.44, -L], [W * 0.68, -L * 0.8], [W * 0.76, -L * 0.3], [W * 0.76, L * 0.86], [W * 0.62, L]]; solid(body); light(body);
    glass([[W * 0.34, -L * 0.72], [W * 0.52, -L * 0.42], [W * 0.46, -L * 0.24]]); if (seen(1.2)) fine(draw(box(-W * 0.52, W * 0.52, -L * 0.1, L * 0.82, W * 0.08))); if (seen(1.4)) for (const y of [0.13, 0.36, 0.59]) fine(across(L * y, W * 0.52));
  } else if (l < 30) { // a small ship: a slim body, wings as wide as it is, two engines
    const b = Math.min(l * 0.075 + 0.55, W * 0.56); const slim = r < 0.5; const e = b * 0.42; const ex = b * 0.95;
    const root = [-L * hold(0.34 - r * 0.22, 0.02, 0.24), L * 0.62]; const tip = slim ? [L * 0.02, L * 0.5] : [L * hold(0.5 - r * 0.32, 0.1, 0.42), L * hold(0.82 - r * 0.14, 0.62, 0.8)];
    twice([[b * 0.7, root[0]], [W * 0.94, tip[0]], [W, tip[0] + (tip[1] - tip[0]) * 0.3], [W, tip[1]], [W * 0.9, tip[1] + L * 0.03], [b * 0.7, root[1]]], 0.05);
    const on = (x, y0, y1) => y0 + (y1 - y0) * (x - b * 0.7) / (W - b * 0.7); if (seen((W - b) * 0.3)) for (const t of [0.42, 0.72]) { const x = b + (W - b) * t; both((m) => `M${at(m * x)} ${at(on(x, root[0], tip[0]))}L${at(m * x * 0.99)} ${at(on(x, root[1], tip[1]) - L * 0.12)}`); }
    if (seen(L * 0.12)) both((m) => `M${at(m * b * 0.9)} ${at(root[1] - L * 0.13)}L${at(m * W)} ${at(tip[1] - L * 0.1)}`);
    if (W * 0.5 > ex + e) twice([[ex, L * 0.6], [W * 0.5, L * 0.84], [W * 0.5, L * 0.98], [ex, L * 0.86]], 0.08);
    nozzle(ex, L * 0.9, e * 0.72, L * 0.1); twice(box(ex - e, ex + e, L * 0.08, L * 0.92, e * 0.4), 0.1); if (seen(L * 0.14)) for (const y of [0.34, 0.7]) both((m) => `M${at(m * (ex - e))} ${at(L * y)}H${at(m * (ex + e))}`);
    const body = [[b * 0.14, -L], [b * 0.46, -L * 0.8], [b * 0.82, -L * 0.42], [b, -L * 0.06], [b, L * 0.4], [b * 0.6, L * 0.86]]; solid(body); light(body);
    const [c, y] = [hold(1.5, 0, L * 0.28), -L * 0.5]; glass([[Math.min(0.32, b * 0.3), y - c], [Math.min(0.8, b * 0.6), y - c * 0.1], [Math.min(0.72, b * 0.54), y + c * 0.7], [Math.min(0.4, b * 0.34), y + c]]); if (seen(1)) fine(across(y + c * 0.1, Math.min(0.78, b * 0.58)));
    if (seen(L * 0.1)) fine(`M0 ${at(y + c)}V${at(L * 0.86)}${across(L * 0.02, b)}${across(L * 0.42, b * 0.98)}`);
  } else if (l < 72) { // a ship with a hold: a broad body, an engine at the end of each wing
    const b = Math.min(hold(W * 0.44, 2.2, 7.5), W); const n = Math.min(hold(W * 0.17, 0.9, 3.2), W * 0.4); const nx = W - n;
    if (nx - n > b + 0.4) { twice([[b * 0.8, -L * 0.22], [nx, L * 0.02], [nx, L * 0.5], [b * 0.8, L * 0.6]], 0.05); if (seen(L * 0.1)) both((m) => `M${at(m * b)} ${at(-L * 0.06)}L${at(m * nx)} ${at(L * 0.14)}M${at(m * b)} ${at(L * 0.44)}L${at(m * nx)} ${at(L * 0.38)}`); }
    nozzle(nx, L * 0.7, n * 0.72, L * 0.07); twice(box(nx - n, W, -L * 0.1, L * 0.72, n * 0.45), 0.11); if (seen(2)) for (const y of [0.06, 0.3, 0.54]) both((m) => `M${at(m * (nx - n))} ${at(L * y)}H${at(m * W)}`);
    nozzle(b * 0.5, L * 0.9, b * 0.26, L * 0.1); const body = [[b * 0.2, -L], [b * 0.5, -L * 0.9], [b * 0.7, -L * 0.56], [b * 0.74, -L * 0.36], [b, -L * 0.24], [b, L * 0.62], [b * 0.84, L * 0.92]]; solid(body); light(body);
    const y = -L * 0.76; glass([[Math.min(1, b * 0.24), y - 1.7], [Math.min(1.7, b * 0.42), y - 0.2], [Math.min(1.5, b * 0.38), y + 1.4]]); if (seen(1.4)) fine(across(y, Math.min(1.7, b * 0.42)));
    const top = whole([[b * 0.34, -L * 0.42], [b * 0.6, -L * 0.2], [b * 0.6, L * 0.34], [b * 0.44, L * 0.44]]); if (seen(b * 0.4)) { shade(top, 0.08); fine(top); }
    if (seen(3)) { fine(across(-L * 0.24, b) + across(L * 0.62, b)); for (let q = -L * 0.08; q < L * 0.3; q += 3) fine(across(q, b * 0.6)); fine(draw(box(-b * 0.44, b * 0.44, L * 0.66, L * 0.88, 0.3))); }
  } else { // a large ship: a long hull in steps, blocks at its sides, a tower, a row of engines
    const b = Math.min(hold(W * 0.5, l * 0.05, l * 0.13), W); const step = l > 220 ? 16 : 10;
    if (W > b * 1.25) { twice([[b * 0.8, -L * 0.18], [W * 0.82, -L * 0.04], [W, L * 0.1], [W, L * 0.5], [W * 0.84, L * 0.62], [b * 0.8, L * 0.66]], 0.05); if (seen(step)) { both((m) => `M${at(m * W * 0.82)} ${at(-L * 0.04)}V${at(L * 0.62)}`); for (let q = L * 0.1; q < L * 0.52; q += step) both((m) => `M${at(m * b)} ${at(q)}H${at(m * W)}`); } if (seen(6)) twice(box(W * 0.86, W * 0.96, L * 0.18, L * 0.42, 0.6), 0.14); }
    const jets = l > 200 ? 3 : 2; for (let i = 0; i < jets; i++) nozzle(b * 0.72 * (i + 0.5) / jets + b * 0.06, L * 0.93, b * 0.31 / jets, L * 0.07);
    const body = [[b * 0.34, -L], [b * 0.56, -L * 0.93], [b * 0.6, -L * 0.62], [b * 0.8, -L * 0.52], [b * 0.8, -L * 0.3], [b, -L * 0.2], [b, L * 0.7], [b * 0.8, L * 0.8], [b * 0.8, L * 0.94]]; solid(body); light(body);
    if (seen(step)) for (let q = -L * 0.86; q < L * 0.9; q += step) { const x = q < -L * 0.62 ? b * 0.58 : q < -L * 0.24 ? b * 0.8 : q < L * 0.7 ? b : b * 0.8; both((m) => `M${at(m * x)} ${at(q)}H${at(m * x * 0.62)}`); }
    const spine = whole([[b * 0.2, -L * 0.86], [b * 0.3, -L * 0.5], [b * 0.46, -L * 0.4], [b * 0.46, L * 0.5], [b * 0.3, L * 0.62]]); if (seen(b * 0.4)) { shade(spine, 0.09); fine(spine); }
    const [t, y] = [Math.min(hold(b * 0.36, 3, 9), b * 0.6), L * 0.22]; const tower = [[t * 0.6, y - 6], [t, y - 2], [t, y + 8], [t * 0.7, y + 12]]; solid(tower); shade(whole(tower), 0.16); if (seen(1.6)) glass([[t * 0.5, y - 5], [t * 0.84, y - 2], [t * 0.8, y - 0.4]]);
    if (seen(8)) for (const q of [-0.72, -0.1, 0.72]) fine(draw(box(-3.5, 3.5, L * q - 4, L * q + 4, 1)));
  }
  return all;
}
/** The outline of a ship as an element for a drawing in meters, the middle at 0, 0: hull(37.5, 26.5). k: pixels a meter, for how much of its inside is drawn. */
export const hull = (length, width, { k = 8 } = {}) => s('g.hull', faces(length, width, k).map(([kind, d, dark]) => s(`path.${kind}`, { d, opacity: dark })));
/** How far the hull reaches from its middle line at this height (-1 the nose, 1 the tail), as a share of its half width: so that a part never sits beside its ship. */
export function reach(length, width, y) {
  const l = Number(length) || 20; const w = Number(width) || l * 0.6; const line = hold(y, -0.995, 0.995) * l / 2; let far = 0;
  for (const [, , , points] of faces(l, w)) if (points) points.forEach(([x0, y0], i) => { const [x1, y1] = points[(i + 1) % points.length]; if ((y0 <= line && y1 >= line) || (y1 <= line && y0 >= line)) far = Math.max(far, y0 === y1 ? Math.max(x0, x1) : x0 + (x1 - x0) * (line - y0) / (y1 - y0)); });
  return hold(far / (w / 2), 0, 1);
}

// --- A tool that wears one of five heads, seen from its side, pointing up ---
const face = (points, dark = 0) => [s('path.solid', { d: draw(points) }), dark > 0 && s('path.shade', { d: draw(points), opacity: dark })];
const pair = (points, dark = 0) => [face(other(points)), face(points, dark)];
/** A shape that is the same at both sides, its right half a little lighter. */
const even = (half, dark = 0.1) => [s('path.solid', { d: whole(half) }), s('path.shade', { d: draw([[0, half[0][1]], ...half, [0, half.at(-1)[1]]]), opacity: dark })];
const HEADS = {
  tractor: () => [even([[22, 0], [20, -14], [30, -34]]), s('path.glass', { d: draw([[-9, -34], [9, -34], [6, -54], [-6, -54]]) }), pair([[14, -34], [30, -34], [35, -60], [25, -88], [18, -70], [21, -56]], 0.1), s('path.fine', { d: 'M-20 -14H20M-13 -72Q0 -80 13 -72M-13 -84Q0 -92 13 -84' })],
  mine: () => [even([[22, 0], [22, -14], [15, -42]]), even([[19, -42], [19, -52]]), even([[12, -52], [4, -84]]), s('path.glass', { d: draw([[0, -108], [6, -93], [0, -82], [-6, -93]]) }), s('path.fine', { d: 'M-22 -14H22M-10 -62H10M-7 -72H7M0 -14V-42' })],
  strip: () => [face([[22, -8], [38, -12], [40, -34], [32, -42], [22, -38]], 0.12), even([[22, 0], [22, -36], [46, -64], [46, -78]]), s('path.glass', { d: draw([[-39, -76], [39, -76], [36, -68], [-36, -68]]) }), s('path.fine', { d: 'M-22 -14H22M-22 -36H22M-12 -36L-22 -62M12 -36L22 -62M0 -36V-62M26 -16V-34M32 -16V-36' })],
  heal: () => [even([[7, -72], [5, -94]]), even([[22, 0], [22, -12], [30, -28], [28, -58], [15, -74]]), s('path.glass', { d: draw([[-4.5, -58], [4.5, -58], [4.5, -47.5], [15, -47.5], [15, -38.5], [4.5, -38.5], [4.5, -28], [-4.5, -28], [-4.5, -38.5], [-15, -38.5], [-15, -47.5], [-4.5, -47.5]]) }), s('path.fine', { d: 'M-22 -12H22M-6 -84H6' })],
  cut: () => [even([[5, -40], [4, -78]]), pair([[3, 0], [20, 0], [20, -40], [15, -49], [8, -49], [3, -40]], 0.1), s('path.glass', { d: draw([[0, -112], [7, -92], [4, -78], [-4, -78], [-7, -92]]) }), s('path.fine', { d: 'M-20 -10H-3M3 -10H20M-20 -34H-3M3 -34H20M-4 -60H4M0 -104L3 -90L0 -80' })],
};
const MEANS = [['tractor', /tractor|truhold|crate|beam/i], ['mine', /min(e|ing)|orebit|ore\b/i], ['strip', /salvag|cambio|strip|repair|scrap/i], ['heal', /heal|medic|lifeguard/i], ['cut', /cut|torch/i]];
/** Which head is meant by these words: 'Move crates', 'TruHold Tractor Beam Attachment'. */
export const headOf = (words) => MEANS.find(([, like]) => like.test(words))?.[0] ?? null;
/** One head by itself, as it stands beside its name. */
export const head = (name, props = {}) => (HEADS[name] ? s('svg.inked.head', { viewBox: '-50 -114 100 118', 'aria-hidden': 'true', ...props }, HEADS[name]()) : null);
/** The tool with a head on it, or with an empty mount. The mount is at 0, 0. */
export const tool = (name = null) => s('g.inked', s('path.line', { d: 'M30 66C50 60 64 74 61 92M42 70L39 86' }), face([[30, 88], [92, 110], [108, 122], [101, 154], [86, 160], [30, 130]], 0.14), s('path.fine', { d: 'M48 102L46 130M60 106L57 134M72 110L68 140M84 115L79 146' }),
  even([[20, 160], [18, 182], [14, 186]], 0.08), s('path.fine', { d: 'M-20 168H20M-19 176H19' }), face([[-30, 58], [24, 58], [31, 66], [31, 146], [22, 160], [-22, 160], [-35, 142], [-35, 68]], 0.05), face([[8, 58], [24, 58], [31, 66], [31, 146], [22, 160], [8, 160]], 0.09),
  s('path.glass', { d: draw([[-26, 74], [16, 74], [20, 78], [20, 102], [-26, 102]]) }), s('path.fine', { d: 'M-20 82H4M-20 88H12M-20 94H-4M-26 114H20M-26 122H20M-26 130H20M8 138V152' }), even([[17, 6], [21, 18], [21, 58]]), s('path.fine', { d: 'M-21 18H21M-21 30H21M-21 44H21' }), even([[25, 0], [25, 8]], 0.14), name && HEADS[name]?.());

// --- A body in five pieces, from the front ---
const UNDER = [[6, -68], [7, -62], [18, -59], [25, -53], [28, -34], [31, -14], [33, 6], [35, 16], [31, 23], [28, 16], [25, 4], [22, -14], [18.5, -33], [17, -37], [13.5, -13], [16, 2], [19, 18], [20, 46], [20, 62], [18, 82], [23, 93], [9, 93], [10, 82], [8, 48], [2, 13]];
const PIECES = {
  undersuit: () => [s('path.solid', { d: whole(UNDER) }), s('path.shade', { d: draw([[0, -68], ...UNDER, [0, 13]]), opacity: 0.07 }), s('path.fine', { d: 'M-14 -14H14M-15 -6H15M-16 1H16M-6 -65H6M21 -35L28 -37M22 -31L29 -32M-21 -35L-28 -37M-22 -31L-29 -32M0 -14V12' })],
  legs: () => [pair([[4.5, 7], [17.5, 1.5], [21, 18], [20, 37], [10, 39], [5, 22]], 0.12), pair([[10, 55], [19.5, 55], [22, 65], [19.5, 81], [12, 81], [10, 66]], 0.12), pair([[9, 41], [20, 40], [22, 47], [19, 54], [11, 54], [8.5, 47]], 0.18), pair([[12, 82], [19.5, 82], [24.5, 90], [24, 94], [9.5, 94], [10, 88]], 0.12), s('path.fine', { d: 'M8 12L18 8M8 30H20M-8 12L-18 8M-8 30H-20M14 58V78M-14 58V78M10 90H24M-10 90H-24' })],
  torso: () => [even([[8, -64], [17, -61], [20, -52], [18, -37], [14.5, -20], [9, -16]], 0.12), s('path.fine', { d: 'M-18.5 -40L-6 -35H6L18.5 -40M-16 -27H16M-6 -35L-9 -62M6 -35L9 -62M-12 -21H12' }), s('path.glass', { d: draw([[-3, -50], [3, -50], [4, -45], [0, -41], [-4, -45]]) })],
  arms: () => [pair([[23, -27], [31, -29], [35, -14], [36, 3], [29, 6], [25, -8]], 0.12), pair([[29, 8], [36, 5], [38, 15], [34, 24], [30, 19]], 0.12), pair([[18, -62], [26, -61], [32, -54], [32, -44], [26, -40], [20.5, -45], [20, -53]], 0.18), s('path.fine', { d: 'M21 -50L31 -49M-21 -50L-31 -49M26 -18L33 -20M-26 -18L-33 -20M29 -2L35 -4M-29 -2L-35 -4M31 14L37 12M-31 14L-37 12' })],
  helmet: () => [pair([[11, -86], [14.5, -85], [14.5, -75], [11, -73]], 0.1), even([[7, -94], [11.5, -89], [13, -80], [11.5, -71], [7, -66]], 0.12), s('path.glass', { d: whole([[7.5, -87], [10.5, -83], [9.5, -77.5], [5, -75]]) }), s('path.fine', { d: 'M-5 -71H5M-4 -68.5H4M-4 -94L-5 -87M4 -94L5 -87' })],
};
/** Where a line from the side touches each piece: [x, y] from -1 to 1, at the right. */
export const PIECE_AT = { helmet: [0.34, -0.85], torso: [0.3, -0.42], arms: [0.86, -0.12], legs: [0.52, 0.32], undersuit: [0.36, -0.06] };
export const PIECE_NAMES = Object.keys(PIECES);
/** The body: how(piece) says how a piece is worn: 'lit' (chosen), 'gone' (none there), '' or nothing. In units of a centimeter, 188 high, the middle at 0, 0. */
export const body = (how = () => '') => s('g.inked', PIECE_NAMES.map((name) => s('g.piece', { class: how(name) || '', 'data-piece': name }, PIECES[name]())));

// --- Boxes of cargo and what is in them ---
const flat = ([x, y, z]) => [0.7071 * (x - y), 0.35355 * (x + y) - 0.866 * z]; const lay = (points, close = true) => draw(points.map(flat), close);
const SIZES = { 1: [1, 1, 1], 2: [2, 1, 1], 4: [2, 2, 1], 8: [2, 2, 2], 16: [4, 2, 2], 24: [6, 2, 2], 32: [8, 2, 2] };
const cube = ([a, b, c], z = 0) => [[[0, 0, c], [a, 0, c], [a, b, c], [0, b, c]], [[0, b, z], [a, b, z], [a, b, c], [0, b, c]], [[a, 0, z], [a, b, z], [a, b, c], [a, 0, c]]];
/**
 * A box of so many SCU in its true shape, filled from below to the share that is needed. size is the side of the square it is drawn into; small boxes are drawn smaller than large ones.
 * share null: how much is needed is not known, the box is dashed and empty.
 */
export function cargo(of, share, size = 56) {
  const known = Object.keys(SIZES).map(Number); const dim = SIZES[known.findLast((n) => n <= of) ?? 1]; const [a, b, c] = dim; const wide = 0.7071 * (a + b); const tall = 0.35355 * (a + b) + 0.866 * c; const room = Math.max(wide, tall, 2.1);
  const [x, y] = [-0.7071 * b - (room - wide) / 2, -0.866 * c - (room - tall)]; const level = share == null ? 0 : hold(share, 0.05, 1) * c;
  const [t2, l2, r2] = cube([a, b, level]);
  return s('svg.inked.cargo', { class: share == null ? 'gone' : '', viewBox: [x - 0.06, y - 0.06, room + 0.12, room + 0.12].map(at).join(' '), width: size, height: size, 'aria-hidden': 'true' },
    s('path.solid', { d: lay([[0, b, 0], [a, b, 0], [a, 0, 0], [a, 0, c], [0, 0, c], [0, b, c]]) }), share != null && s('path.fine', { d: `${lay([[0, 0, c], [0, 0, 0], [a, 0, 0]], false)}${lay([[0, 0, 0], [0, b, 0]], false)}` }),
    level > 0 && [s('path.stuff', { d: lay(l2), opacity: 0.75 }), s('path.stuff', { d: lay(r2), opacity: 0.5 }), s('path.stuff', { d: lay(t2) })],
    s('path.line', { d: `${lay([[a, 0, 0], [a, 0, c], [0, 0, c], [0, b, c], [0, b, 0], [a, b, 0]])}${lay([[0, b, c], [a, b, c], [a, 0, c]], false)}${lay([[a, b, c], [a, b, 0]], false)}` }));
}
/** So many crystals, for a material that is mined by hand and counted in pieces: at most five are drawn. */
export function crystals(count, size = 56) {
  const n = hold(Math.round(count) || 1, 1, 5); const PLACES = [[0, 0, 1], [-15, 5, 0.8], [15, 6, 0.74], [-26, 12, 0.56], [26, 13, 0.54]].slice(0, n).reverse(); const wide = [36, 50, 62, 76, 86][n - 1];
  return s('svg.inked.crystals', { viewBox: `${-wide / 2} ${-32 - (wide - 58) / 2} ${wide} ${Math.max(58, wide)}`, width: size, height: size, 'aria-hidden': 'true' }, PLACES.map(([x, y, k]) => { const on = (points) => points.map(([p, q]) => [x + p * k, y + q * k]);
    return [s('path.solid', { d: draw(on([[0, -28], [9, -14], [9, 12], [0, 20], [-9, 12], [-9, -14]])) }), s('path.shade', { d: draw(on([[0, -28], [9, -14], [9, 12], [0, 20], [3, 10], [3, -12]])), opacity: 0.34 }), s('path.shade', { d: draw(on([[0, -28], [3, -12], [3, 10], [0, 20], [-9, 12], [-9, -14]])), opacity: 0.12 }), s('path.fine', { d: draw(on([[0, -28], [3, -12], [3, 10], [0, 20]]), false) })]; }));
}
