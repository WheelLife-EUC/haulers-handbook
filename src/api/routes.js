'use strict';
// The drawn way through an activity: its steps with their waypoints, what is behind the player, and how far it is to the place where it begins.
const { routes, routeOf, pointsOf } = require('../data/routes');
const { headOf } = require('../data/goals');
const { okLink } = require('../links');
const { options } = require('./shape');

module.exports = (ctx) => {
  const bare = (id) => id.replace(/^way:/, '');
  /** What the route belongs to: a goal, with its ticks, or a way to earn that nobody has made a goal of yet. */
  function thingOf(route) {
    const id = bare(route.id);
    const goal = ctx.next.goalOf(id);
    if (goal) return { id, goal, title: goal.title, kind: ctx.coach.way(id)?.kind ?? null, steps: goal.steps.map((s) => ({ id: s.id, title: s.head ?? headOf(s.text), text: s.text, tips: s.tips ?? [], done: s.done, optional: !!s.optional })) };
    const way = ctx.api.coachWay(id);
    return way && { id, goal: null, title: way.name, kind: way.kind, steps: way.steps.map((text, i) => ({ id: String(i + 1), title: headOf(text), text, tips: [], done: false, optional: false })) };
  }
  const isOn = (f, route) => f?.kind === 'earn' && routeOf(f.goal, f.id) === route;

  /** All that have a map, for the list: { id, title, steps, points, on }. */
  function maps() {
    const f = ctx.api.followed();
    return routes.map((r) => [r, thingOf(r)]).filter(([, t]) => t).map(([r, t]) => ({ id: bare(r.id), title: t.title, kind: t.kind, goal: !r.id.startsWith('way:'), steps: t.steps.length, points: Object.values(r.steps).flat().length, on: isOn(f, r) }));
  }

  /**
   * One map: route({ id }) with the id of a goal or of a way to earn, without one that of what is followed. Null when there is none.
   * `at` is where the player is, { step, n }: the step that is next and how many of its points are behind them; null once all of it is done.
   * steps: [{ id, n, title, done, optional, points: [{ at, area, by, do, is, turn, key, job, sure, state: 'done' | 'now' | null }] }]
   */
  function route(o) {
    const { id = null } = options(o);
    const f = ctx.api.followed();
    const r = typeof id === 'string' ? routeOf(id, id) : f?.kind === 'earn' ? routeOf(f.goal, f.id) : null;
    const t = r && thingOf(r);
    if (!t) return null;
    const on = isOn(f, r);
    const at = ctx.next.whereIn(t.goal, t.id);
    const begun = on || !!t.goal?.begun || t.steps.some((s) => s.done);
    const steps = t.steps.map((s, i) => {
      const now = begun && at?.step === s.id;
      const points = pointsOf(r, s.id, i + 1);
      return { ...s, n: i + 1, points: points.map((p, n) => ({ ...p, state: s.done || (now && n < at.n) ? 'done' : now && n === at.n ? 'now' : null })) };
    });
    const start = r.start && { ...r.start, flight: ctx.shop.flight(r.start) };
    return {
      id: t.id, goal: t.goal?.id ?? null, way: r.id.startsWith('way:') ? t.id : null, title: t.title, kind: t.kind, on, begun, over: t.steps.every((s) => s.done || s.optional), at, steps, start,
      unknown: r.unknown ?? [], sources: r.sources.map((s) => ({ ...s, opens: okLink(s.url) })), back: t.goal ? ctx.api.backTo({ goal: t.goal.id }) : null,
    };
  }
  /** Is there a map for it, and what would one step back open? For the pages that lead there: { map: id or null, back: title or null }. */
  function mapFor(o) {
    const { id = null } = options(o);
    const r = typeof id === 'string' ? routeOf(id, id) : null;
    const goal = typeof id === 'string' ? ctx.next.goalOf(id) : null;
    return { map: r ? bare(r.id) : null, back: goal ? ctx.api.backTo({ goal: goal.id })?.title ?? null : null };
  }
  return { api: { route, maps, mapFor }, hover: {} };
};
