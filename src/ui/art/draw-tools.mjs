// What the line drawings of the steps (draw-steps.mjs) and of the things (draw-things.mjs) both stand on: a room with simple solids in it, all seen from the same side.
//
// The room: x runs to the lower right, y to the lower left, z up. Every point is [x, y, z]. What is drawn later covers what was
// drawn before, so begin with what is far away: small x, small y, small z first. Nothing in here loads anything.
// The colors stand in the style of the page (.step .solid, .shade, .line, .fine, .glass, .lamp, .off in parts/art.css), not in here.
import { s } from '../parts/base.mjs';

/** Where a point of the room lies in the picture. */
export const flat = ([x, y, z]) => [0.7071 * (x - y), 0.35355 * (x + y) - 0.866 * z];
/** The d of a path through points of the room, closed unless told otherwise. */
export const path = (pts, close = true) => `M${pts.map((p) => flat(p).map((v) => +v.toFixed(1)).join(' ')).join('L')}${close ? 'Z' : ''}`;
/** The way from a thing to our eye. */
export const VIEW = [0.6124, 0.6124, 0.5];
/** Whether a side that looks into the direction n is turned to us. */
export const seen = (n) => n[0] * VIEW[0] + n[1] * VIEW[1] + n[2] * VIEW[2] > 0.02;
/** How light a side is: the top most, the side to the left less, the side to the right least. */
export const light = (n) => 0.05 + 0.15 * Math.max(0, n[2]) + 0.09 * Math.max(0, n[1]) + 0.01 * Math.max(0, n[0]);
/** A flat side through these points, looking into the direction n (length 1). It is left out if it looks away from us. */
export const face = (pts, n) => (seen(n) ? [s('path.solid', { d: path(pts) }), s('path.shade', { d: path(pts), opacity: light(n).toFixed(3) })] : []);
/** A box along the axes. */
export const block = (x0, x1, y0, y1, z0, z1) => [
  face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]),
  face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]),
  face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0])];
/** Lines on a thing: an edge, a fine one, a pane of glass, a small lamp. */
export const line = (...pts) => s('path.line', { d: path(pts, false) });
export const fine = (...pts) => s('path.fine', { d: path(pts, false) });
export const glass = (...pts) => s('path.glass', { d: path(pts) });
export const lamp = (p, r = 1.6) => { const [x, y] = flat(p); return s('circle.lamp', { cx: x.toFixed(1), cy: y.toFixed(1), r }); };
/** A round plate that lies flat: its radius, the height of its top, how thick it is, and where its middle stands. */
export const disc = (r, z, h, x = 0, y = 0) => {
  const [cx, cy] = flat([x, y, z]).map((v) => +v.toFixed(2)); const d = +(h * 0.866).toFixed(2);
  return [s('path.solid', { d: `M${cx - r} ${cy}A${r} ${r / 2} 0 0 1 ${cx + r} ${cy}v${d}A${r} ${r / 2} 0 0 1 ${cx - r} ${cy + d}Z` }),
    s('ellipse.solid', { cx, cy, rx: r, ry: r / 2 }), s('ellipse.shade', { cx, cy, rx: r, ry: r / 2, opacity: 0.12 })];
};
/** A circle that lies flat: round(20, 5) is a fine one, round(20, 5, 'line') an edge. */
export const round = (r, z, cls = 'fine', x = 0, y = 0) => { const [cx, cy] = flat([x, y, z]); return s(`ellipse.${cls}`, { cx: +cx.toFixed(1), cy: +cy.toFixed(1), rx: r, ry: r / 2 }); };
/** The whole drawing. box is the view box, cls its name in the style. */
export const picture = (box, cls, ...kids) => s('svg.step', { class: cls, viewBox: box, 'aria-hidden': 'true' }, kids);

// --- Ways and points ---
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** a and k times b together. */
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const less = (a, b) => add(a, b, -1);
/** The same direction with the length 1. */
export const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
