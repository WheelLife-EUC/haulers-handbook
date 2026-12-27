// The way through one step of an activity, drawn: its waypoints in the order one comes to them, the areas they lie in, and what takes one from each to the next. It is a sketch and no floor plan: only the order and the turns are right, for nobody has measured these places.
import { h, s, press, sized, walk } from './base.mjs';
import { sign } from './signs.mjs';

/** How one gets to a point from the one before: its sign and its word. */
const BY = { quantum: ['quantum', 'quantum'], fly: ['ship', 'fly'], jump: ['jump', 'jump point'], walk: ['person', 'walk'], elevator: ['lift', 'elevator'], shuttle: ['route', 'shuttle'], stairs: ['ladder', 'stairs'], climb: ['ladder', 'climb'], door: ['door', 'door'], eva: ['helmet', 'float'], drive: ['drive', 'drive'] };
const TURN = { left: 'left', right: 'right', up: 'arrowup', down: 'arrowdown', back: 'undo', ahead: 'arrow' };
/** What waits at a point. */
const WAITS = { fight: ['gun', 'a fight'], danger: ['warn', 'danger'], goal: ['flag', 'the goal of this step'], take: ['hand', 'something to take'], wait: ['clock', 'a wait'], exit: ['door', 'the way out'] };
const [CELL, WIDEST, HIGH, DOT, LEVEL] = [138, 210, 214, 44, 12];

/** Where everything goes in this width: rows that run to and fro, so the line never breaks. */
function laid(points, w) {
  const lead = points[0].by === 'here' ? 0 : 76; const across = Math.max(1, Math.min(points.length, Math.floor((w - lead) / CELL))); const cell = Math.min(WIDEST, (w - lead) / across);
  let level = 0; const at = points.map((p, i) => {
    const row = Math.floor(i / across); const col = i % across; if (!col) level = 0; const up = p.turn === 'up' || (p.by === 'climb' && p.turn !== 'down'); level = Math.max(-1, Math.min(1, level + (up ? -1 : p.turn === 'down' ? 1 : 0)));
    return { x: lead + ((row % 2 ? across - 1 - col : col) + 0.5) * cell, y: row * HIGH + 88 + level * LEVEL, row };
  });
  const areas = []; points.forEach((p, i) => { const last = areas.at(-1); if (last && last.name === p.area && at[last.to].row === at[i].row) last.to = i; else areas.push({ name: p.area, from: i, to: i, again: last?.name === p.area }); });
  return { at, areas, cell, lead, right: lead + across * cell, tall: (at.at(-1).row + 1) * HIGH };
}
/** The line from one point to the next: straight in a row, round the edge into the row below. Gives its path and the middle of it, where the sign of the way stands. */
function leg(a, b, { cell, right, lead }) {
  const r = DOT / 2 + 5;
  if (a.row === b.row) { const by = b.x > a.x ? 1 : -1; return { d: `M${a.x + by * r} ${a.y}L${b.x - by * r} ${b.y}`, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  const by = a.row % 2 ? -1 : 1; const edge = by > 0 ? Math.max(a.x + 40, right - Math.min(18, cell / 8)) : Math.min(a.x - 40, lead + Math.min(18, cell / 8));
  return { d: `M${a.x + by * r} ${a.y}H${edge - by * 14}Q${edge} ${a.y} ${edge} ${a.y + 14}V${b.y - 14}Q${edge} ${b.y} ${edge - by * 14} ${b.y}H${b.x + by * r}`, x: edge, y: (a.y + b.y) / 2, turn: true };
}

/**
 * points: as the service gives them (api/routes.js). onpick(i): "I am here", then every point can be pressed.
 * now: the one to go to. ear: the name of the drawing.
 */
export function routeMap({ points = [], onpick = null, ear = 'The way', key = 'route', only, not } = {}) {
  if (!points.length) return null;
  const sky = h('div.trail');
  const draw = (w, tall) => {
    const plan = laid(points, w); if (plan.tall !== tall) sky.style.setProperty('--tall', `${plan.tall}px`); const { at, areas, cell } = plan; const px = (n) => `${Math.round(n)}px`;
    const from = points[0].by === 'here' ? null : { d: `M4 ${at[0].y}H${at[0].x - DOT / 2 - 5}`, x: (at[0].x - DOT / 2) / 2, y: at[0].y };
    const legs = points.map((p, i) => (i ? leg(at[i - 1], at[i], plan) : from)); const went = (i) => points[i].state === 'done' || points[i].state === 'now';
    const how = (p, i) => { const l = legs[i]; const [face, word] = BY[p.by] ?? []; if (!l || !face) return null; const turn = TURN[p.turn]; return h('span.by', { class: l.turn ? 'as-round' : null, style: { left: px(l.x), top: px(l.y) }, 'aria-hidden': 'true' }, h('i', sign(turn ?? face, { size: 18 })), h('small', p.turn ?? word)); };
    const point = (p, i) => {
      const waits = p.job ? ['job', 'a job to accept'] : WAITS[p.is]; const now = p.state === 'now'; const name = `${i + 1}. ${p.at}${p.state === 'done' ? ', done' : now ? ', go here now' : ''}`;
      return h('li', { style: { left: px(at[i].x - cell / 2), top: px(at[i].y - DOT / 2), width: px(cell) }, class: [p.state, p.sure === 'low' && 'unsure'].filter(Boolean).join(' ') },
        press('.stop', { go: onpick && (() => onpick(i)), key: `${key} ${i}`, ear: onpick ? `I am here: ${name}` : null, hint: onpick ? 'Press where you are' : null, 'aria-current': now ? 'step' : null }, p.state === 'done' ? sign('check') : String(i + 1)),
        h('b', waits && sign(waits[0], { size: 16, tone: ['fight', 'danger'].includes(p.is) ? 'care' : null, ear: waits[1] }), p.at), now && h('small', 'Go here now'));
    };
    return h('div.plan', areas.map(({ name, from: a, to: b, again }) => { const [x0, x1] = [at[a].x, at[b].x].sort((m, n) => m - n); return h('span.area', { style: { left: px(x0 - cell / 2 + 4), width: px(x1 - x0 + cell - 8), top: px(at[a].row * HIGH) } }, !again && name); }),
      s('svg', { viewBox: `0 0 ${w} ${plan.tall}`, width: w, height: plan.tall, 'aria-hidden': 'true' }, legs.map((l, i) => l && s('path', { d: l.d, class: went(i) ? 'went' : '' }))), points.map(how), h('ol', { ear }, points.map(point)));
  };
  sized(sky, draw); const box = h('section.route-map', { key, only, not }, sky);
  if (onpick) for (const across of [true, false]) walk(sky, { items: '.stop', across, picked: '[aria-current="step"]' });
  return box;
}
