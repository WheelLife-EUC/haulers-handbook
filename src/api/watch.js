'use strict';
// The loop they follow, while they follow it: does it still bring what it did when they began, and is there one by now that brings clearly more? One sentence for the card, and one press that changes over.
const { say } = require('../data/travel');

const LESS = 0.75; // of what it brought when they began: then it is worth a word
const MORE = 1.25; // an hour of another loop has to bring so much more before they change over
const HOUR = 3600;
const LOOK = 180000; // so often all loops are worked out anew while they are at one, or at once when a price of this flight changes
const PASSED = 3600000; // what they flew past isn't offered again so soon, unless their own loop is dead

module.exports = (ctx) => {
  const last = { key: null, at: 0, news: null };
  const offered = new Map(); // key of a loop -> { round, at }: the round in which it was first offered
  /** Of the next hour there, so much is left after the flight to where it begins. */
  const reach = (to) => { const f = ctx.shop.flight(to); return !f ? 1 : f.here ? 1 : f.jumps ? 0 : Math.max(0, 1 - (f.seconds ?? 0) / HOUR); };
  const around = (l) => (l.stops.length < 3 ? `${l.stops[0].short} to ${l.stops[1].short} and back` : l.stops.map((x) => x.short).join(', '));

  const safe = (o) => !o || !ctx.danger?.at(o); // nobody is sent to a place they marked themself
  /** A trade loop: { now, low, others }, each of them { key, name, perHour, oldest, at }. */
  function trades(key) {
    const { loop } = ctx.api.loop(key);
    const { rows } = ctx.api.loops({});
    const set = (k) => k.split('-').sort().join();
    return { now: loop?.perHour ?? 0, low: !!loop && loop.laps <= 1 && !loop.more, others: rows.filter((l) => set(l.key) !== set(key) && l.stops.every(safe)).map((l) => ({ kind: 'run', key: l.key, name: around(l), perHour: l.perHour, oldest: l.oldest, at: l.stops[0] })) };
  }
  /** One of mining or salvage, with the same ship. */
  function digging(id) {
    const [what, ship, area] = id.split('|');
    const { rows } = ctx.api.digs({ what, ship });
    const here = rows.find((r) => r.area.id === area);
    return { now: here?.perHour ?? 0, low: false, others: rows.filter((r) => r.area.id !== area && [r.area, r.station, r.shop].every(safe)).map((r) => ({ kind: 'dig', key: r.id, name: r.area.spot, perHour: r.perHour, oldest: r.oldest, at: { place: r.area.place, system: r.area.system } })) };
  }
  const busy = (f) => (f.kind === 'dig' ? f.step.key !== 'go' : f.steps.some((s) => s.kind === 'buy' && s.lines?.some((l) => l.done))); // with goods aboard they sell those first
  function look(f) {
    const { key, was = null } = f.way.loop;
    const { now, low, others } = f.kind === 'dig' ? digging(f.id) : trades(key);
    const dead = now <= 0;
    const best = others.map((l) => ({ ...l, worth: l.perHour * reach(l.at) })).sort((a, b) => b.worth - a.worth)[0] ?? null;
    const to = best && best.worth > 0 && best.worth >= (low ? 1 : MORE) * now ? best : null;
    const why = dead ? 'gone' : was && now < LESS * was ? 'less' : low ? 'low' : null;
    return dead || to ? { why, now, was, to } : null;
  }
  /** What there is to say about the loop in hand, or null: { why: gone | less | low | null, now, was, to: { kind, key, name, perHour, oldest } or null }. f: as next.js has it. */
  function news(f) {
    if (!f?.way?.loop || busy(f)) return null;
    const { key, n, lap } = f.way.loop;
    const [id, a, b] = f.id.split(':');
    const entry = f.kind === 'run' ? ctx.m.catalog.byId.get(id) : null;
    const price = (list, t) => { const o = (list ?? []).find((x) => String(x.terminalId) === t); return o && [o.price, o.stock, o.demand, o.stockCode]; };
    const now = JSON.stringify([key, n, lap, price(entry?.buy, a), price(entry?.sell, b), ctx.settings.get().shipId, ctx.settings.get().scu]);
    if (now !== last.key || Math.abs(ctx.now() - last.at) >= LOOK) Object.assign(last, { key: now, at: ctx.now(), news: look(f) });
    const got = last.news;
    if (!got?.to) return got;
    const round = `${key}|${n}|${lap}`;
    const old = offered.get(got.to.key);
    if (!old || ctx.now() - old.at >= PASSED) offered.set(got.to.key, { round, at: ctx.now() });
    else if (old.round !== round && got.why !== 'gone') return null; // they have flown on without it
    return got;
  }
  const near = (n) => say(n < 10000 ? Math.round(n / 100) * 100 : Math.round(n / 1000) * 1000);
  /** The sentence for the card, or null. `aged`: how old a price is, in the words of the card. */
  function words(f, aged) {
    const got = news(f);
    if (!got) return null;
    const { why, now, was, to } = got;
    const lead = { gone: 'This loop no longer pays.', less: `This loop brings about ${near(now)} aUEC an hour now, it was ${near(was)} when you began.`, low: 'The shops of this loop run low.' }[why] ?? 'Another loop brings more now.';
    if (!to) return `${lead} No other loop fits now.`;
    return `${lead} Better: ${to.name}, about ${near(to.perHour)} aUEC an hour${aged(to.oldest)}.`;
  }
  /** Changes over to the better loop. Gives back what is followed then, or null when there is none to change to. */
  function swapLoop() {
    const f = ctx.next.hand();
    const to = news(f)?.to;
    if (!to) return null;
    const got = ctx.api.follow(to.kind === 'dig' ? { kind: 'dig', id: to.key } : { kind: 'run', loop: to.key });
    return got?.loop?.key === to.key ? { ...got, name: to.name } : null;
  }
  ctx.watch = { words, better: (f) => !!news(f)?.to };
  return { api: { loopNews: () => news(ctx.next.hand()), swapLoop }, hover: {} };
};
