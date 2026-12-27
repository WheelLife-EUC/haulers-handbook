'use strict';
// The way through an activity, waypoint by waypoint: where one arrives, what one takes from there and where a job is accepted. coach/routes.json has them, out of player guides and the 5.0 files, in our own words.
// A point: `area`, the part of the place it lies in, `at`, its name, `by`, how one gets there from the one before, `do`, one sentence, `is`, what waits there, `turn`, only where a guide names the direction, `key`, `job`, the contract that is accepted there, and how `sure` it is.
const { routes } = require('./coach/routes.json');
const { norm } = require('./text');

const all = new Map(routes.map((r) => [r.id, r]));
/** The route of a goal, or of the way to earn that goal was made from. Null when there is none. */
const routeOf = (goalId, wayId = null) => all.get(goalId) ?? (wayId ? all.get(`way:${wayId}`) : null) ?? null;
/** The points of one step. A way to earn has no ids for its steps, only their numbers, from 1 on. */
const pointsOf = (route, stepId, n) => (route && ((Object.hasOwn(route.steps, stepId) && route.steps[stepId]) || (route.id.startsWith('way:') && route.steps[n]))) || [];

const GETS_THERE = new Set(['place', 'exit']); // there is nothing to do but to be there
const bare = (name) => norm(name).replace(/[^a-z0-9]/g, '').replace(/(?!^)station$/, '');
const same = (a, b) => bare(a) === bare(b);
/**
 * How many of these points are behind somebody who stands at `here`, of the `n` that were already: { path } as the game names the place, from the star system down to the hall, and `landed`.
 * Only points that ask for nothing but to be there count, one after the other. A thing to press or a fight is never left out.
 */
function reached(points, n, here) {
  const names = String(here?.path ?? '').split(', ').filter(Boolean);
  let to = n;
  for (let i = n; i < points.length && GETS_THERE.has(points[i].is); i++) {
    const { at, area, by } = points[i];
    const there = names.some((name) => same(name, at) || (by === 'fly' ? same(name, area.split(', ')[0]) : by !== 'quantum' && same(name, area) && points[i - 1]?.area !== area)); // whoever has landed at Checkmate is in one of its hangars
    if (there && (by !== 'fly' || here.landed !== false)) to = i + 1;
  }
  return to;
}

/** Where a contract is accepted: { route, step, n } for each route that has it. */
const acceptedAt = (title) => (title ? routes.flatMap((route) => Object.entries(route.steps).flatMap(([step, points]) => points.flatMap((p, n) => (p.job && same(p.job, title) ? [{ route, step, n }] : [])))) : []);

module.exports = { routes, routeOf, pointsOf, reached, acceptedAt };
