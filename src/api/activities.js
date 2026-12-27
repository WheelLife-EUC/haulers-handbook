'use strict';
// What there is to do for fun: the table of data/activities.js with everything the helper knows about each: whether the player can start it, what is missing, pay, time and danger, and one that suits them now.
const { ACTIVITIES, TIERS, RULE, suits, inTime } = require('../data/activities');
const { RISKS } = require('../data/coach');
const { titleFor } = require('../data/missions');
const { routeOf } = require('../data/routes');
const { options } = require('./shape');

const DAY = 86400000;
const CAN = ['yes', 'likely', 'ask', 'no'];
const num = (n) => Math.round(n).toLocaleString('en-US');
const SHIPS = { mining: 'a mining ship', salvage: 'a salvage ship', combat: 'a ship with guns' };
const isDone = (g) => g.steps.length > 0 && g.steps.every((s) => s.done || s.optional) && g.steps.some((s) => s.done);

module.exports = (ctx) => {
  /** The jobs of the game behind a thing, one for each title: the version the player can take most surely, then the best paid, then the cheapest to take. Null until the list of jobs is there. */
  function jobsOf(a) {
    const all = [...ctx.m.missions.values()];
    if (!all.length) return null;
    const rows = all.filter((m) => !m.off && !m.older && !m.illegal && a.jobs(m)).map((m) => ({ uuid: m.uuid, title: titleFor(m), cost: m.cost || null, minutes: m.minutes ?? null, pay: m.rewardMin ?? 0, check: ctx.you.check(m) }))
      .sort((x, y) => CAN.indexOf(x.check.can) - CAN.indexOf(y.check.can) || y.pay - x.pay || (x.cost ?? 0) - (y.cost ?? 0));
    return rows.filter((r, i) => rows.findIndex((o) => o.title === r.title) === i);
  }
  /** What a job wants that the player has not, in a few words: { no } what is missing, { ask } what nobody can say yet. */
  function wants({ check: { can, miss, missRank: r }, cost }, money) {
    if (cost && money != null && money < cost) return { no: `${num(cost - money)} aUEC short of the ${num(cost)} it costs` };
    if (can === 'no') return { no: r?.more ? `${num(r.more)} more points with ${r.faction}` : miss };
    return can === 'ask' ? { ask: r && r.have == null ? `your rank with ${r.faction}` : miss } : {};
  }
  /** The same of a way to earn. Company and what only the prices can say are not asked here. */
  function lacks(w) {
    const { what, short, total, rank } = w.need;
    if (w.open || w.over) return w.ask ? { ask: w.ask } : {};
    if (what === 'friend' || what === 'coming') return {};
    if (what === 'ship') return { no: SHIPS[w.kind === 'ship combat' ? 'combat' : w.kind] ?? 'another ship' };
    if (what === 'money') return short ? { no: `${num(short)} aUEC short of the ${num(total)} it takes` } : { ask: `the ${num(total)} aUEC it takes to start` };
    return rank ? { no: 'a higher rank' } : { no: w.missing[0] ?? null };
  }

  /** What a job pays, as a way to earn has it. */
  const paid = (uuid) => { const { net, about } = ctx.api.mission(uuid); return net > 0 ? { low: net, high: net, per: 'round', about } : null; };

  function rowsNow() {
    const me = ctx.coach.player();
    const goals = new Map(ctx.goals().builtIn.map((g) => [g.id, g]));
    const ways = new Map(ctx.api.coachWays({ crew: 'either', risk: RISKS.length }).rows.map((w) => [w.id, w]));
    return ACTIVITIES.map((a) => {
      const goal = goals.get(a.goal) ?? null;
      const way = ways.get(a.way) ?? null;
      const jobs = a.jobs ? jobsOf(a) : [];
      const [job = null] = jobs ?? [];
      const need = [way, ways.get(a.ship)].filter(Boolean).map((w, i) => { const x = lacks(w); return i || !way ? { no: /ship/.test(x.no ?? '') && !/aUEC/.test(x.no) ? x.no : undefined } : x; }).concat(job ? wants(job, me.money) : []);
      const group = !a.alone && !['friends', 'either'].includes(me.crew);
      const missing = [a.only && a.only[0].toLowerCase() + a.only.slice(1), group && (/^\d/.test(goal?.crew ?? '') ? 'friends to come along' : 'a group'), ...need.map((x) => x.no)].filter(Boolean);
      const asks = need.map((x) => x.ask).filter(Boolean);
      const lost = !!a.jobs && !job; // its jobs are not there: on their way, or the list has none
      const minutes = a.minutes === 'job' ? job?.minutes && [job.minutes, job.minutes] : a.minutes ?? (way?.minutes ? [way.minutes, way.minutes] : null);
      const risk = a.risk ?? way?.risk ?? 3;
      return {
        id: a.id, tier: a.tier, goal: goal?.id ?? null, way: way?.id ?? null, job: job?.uuid ?? null, name: a.name ?? goal?.title ?? way?.name ?? job?.title ?? null, does: a.does, gives: a.gives, only: a.only ?? null,
        alone: a.alone, people: goal?.crew ?? null, crew: way?.crew ?? null, minutes: minutes || null, time: a.time ?? null, stop: !!a.stop, fresh: !!a.fresh, risk, riskName: RISKS[risk - 1], pays: way?.pays ?? (a.minutes === 'job' && job ? paid(job.uuid) : null), kind: way?.kind ?? null,
        state: goal && isDone(goal) ? 'done' : ((!goal && !way) || a.needsJob) && lost ? (jobs ? 'gone' : 'coming') : missing.length ? 'no' : asks.length || (a.jobs && !jobs) ? 'ask' : 'yes', missing, asks, begun: !!goal?.begun, jobs: a.goal && !a.needsJob ? [] : (jobs ?? []).map(({ uuid, title, cost }) => ({ uuid, title, cost })),
        map: routeOf(goal?.id, way?.id) ? goal?.id ?? way.id : null,
        go: goal ? { screen: 'progress', params: { tab: 'goal', id: goal.id } } : way ? { screen: 'coach', params: { tab: 'money', id: way.id } } : job && { screen: 'jobs', params: { tab: 'job', id: job.uuid } },
        follow: goal || way ? { kind: 'earn', id: goal?.id ?? way.id } : job && { kind: 'job', id: job.uuid },
      };
    });
  }

  /** How many things of its packing list are not ticked yet. */
  const toPack = (row) => (row.goal ? ctx.api.packing(row.goal)?.things.filter((t) => !t.ticked).length ?? 0 : 0);
  /** Gold as goods: the best run with it for the ship and the money they have, from the prices of today. Null when there is none. */
  function goldRun() {
    const { best = null } = ctx.api.runs({ id: 'commodity|gold' }) ?? {};
    return best && { key: best.key, profit: best.profit, cost: best.cost, scu: best.scu, from: best.from, to: best.to, oldest: best.oldest };
  }

  /** All of them with their tiers. With a `tier` only that one, and with the top one the gold that one can trade in. */
  function activities(o) {
    const { tier = null } = options(o);
    const rows = rowsNow();
    const some = tier ? rows.filter((r) => r.tier === tier) : rows;
    return { rule: RULE, tiers: TIERS.map((t) => ({ ...t, count: rows.filter((r) => r.tier === t.id && r.state !== 'done').length })), rows: some.map((r) => ({ ...r, pack: r.state === 'done' ? 0 : toPack(r) })), gold: tier === 'top' ? goldRun() : null };
  }
  /**
   * One that suits the player now, and how many do. `n` goes on to the next one. What is not picked goes by what they told Guide me.
   * `near` is what lacks the least when nothing suits.
   */
  function activityNow(o) {
    const { n = 0, tier = null, ...picked } = options(o);
    const me = ctx.coach.player();
    const some = (name) => { const v = picked[name]; return v == null || v === '' ? me[name] ?? null : v; };
    const by = { tier, crew: some('crew'), minutes: Number(some('minutes')) || null, risk: Number(some('risk')) || null };
    const all = rowsNow().map((r) => { const crew = ['friends', 'either'].includes(by.crew); const missing = crew ? r.missing.filter((x) => !/^(?:a group|friends to come along)$/.test(x)) : r.missing; return { ...r, missing, state: r.state === 'no' && !missing.length ? (r.asks.length ? 'ask' : 'yes') : r.state }; });
    const rows = suits(all, { ...by, fresh: me.level === 'new' || (me.level == null && ctx.api.you().ranks.known === 0), day: Math.floor(ctx.now() / DAY) });
    const at = rows.length ? ((Number(n) || 0) % rows.length + rows.length) % rows.length : 0;
    const row = rows[at] ?? null;
    return { by, of: rows.length, row: row && { ...row, pack: toPack(row), fits: by.minutes != null && !row.stop && !!row.minutes && inTime(row, by.minutes) }, others: rows.filter((r) => r !== row).slice(0, 6), rule: RULE, tiers: TIERS };
  }
  ctx.fun = { now: activityNow };
  return { api: { activities, activityNow }, hover: {} };
};
