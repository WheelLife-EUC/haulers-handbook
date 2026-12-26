// The line drawings of the big window: what there is to do, for numbered steps, and things and places. All of them are our own.
//   drawing('fly') gives a new <svg class="step …">, the same every time; the ear passes over it (aria-hidden). A name that nobody knows gives an empty frame, so that a row keeps its room.
// Their colors stand in parts/art.css under .step. A step is 192 x 120 px large as long as the style says nothing else, a thing fills the room it is given.
// Good from 192 x 120 down to 96 x 60. Smaller than that, leave out .fine and draw the other lines 0.7 px wide.
import { s } from '../parts/base.mjs';
import * as steps from './draw-steps.mjs';
import * as things from './draw-things.mjs';

/** Something to do: take, fly, land, lift, … */
export const STEPS = Object.keys(steps);
/** Things and places: shield, rock, refinery, gate, … No name stands in both lists. */
export const THINGS = Object.keys(things);
const ALL = { ...steps, ...things };
/** Two rings that lie flat, and nothing on them. */
const empty = () => s('svg.step', { viewBox: '-60 -40 120 80', width: 150, height: 100, 'aria-hidden': 'true' }, s('ellipse.line', { cx: 0, cy: 0, rx: 44, ry: 22 }), s('ellipse.fine', { cx: 0, cy: 0, rx: 28, ry: 14 }));
export const drawing = (name) => (Object.hasOwn(ALL, name) ? ALL[name] : empty)();
