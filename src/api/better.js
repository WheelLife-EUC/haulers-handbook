'use strict';
// The run they follow, after they saw a price or a stock of it with their own eyes: does it still pay? One sentence for the card when another run, or another shop that buys, is clearly better by now.
const { say } = require('../data/travel');
const { isSight } = require('../data/sights');

const LATELY = 2 * 3600000; // as long as an empty shop stays out of their runs
const RUN = 1.25; // a run has to bring so much more before they fly elsewhere for it, and with the load aboard a shop so much
const SHOP = 1.1;
const FULL = 7; // a shop that takes no more, as UEX counts
const NEAR = 0.8; // a run from here that brings so much of the best one is the better one

module.exports = (ctx) => {
  const last = { key: null, words: null }; // the card is asked for with every news, and all runs are worked out for this
  const total = (offer, scu) => (offer.stockCode === FULL ? 0 : offer.price * Math.min(scu, offer.demand ?? scu));
  /** Before they buy: is there another run by now? */
  function other(f, amount, aged) {
    const now = ctx.api.run(f.id, { amount }); const name = now?.name; if (!name) return null;
    const { best, near } = ctx.api.runs({}); const profit = now.gone ? 0 : now.run?.profit ?? 0;
    const to = [near, best].find((r) => r && r.key !== f.id && r.profit >= NEAR * (best?.profit ?? 0)) ?? null; const offer = now.gone?.offer;
    const why = { price: `This run no longer pays: 1 SCU of ${name} costs ${say(now.from?.price)} aUEC and sells for ${say(now.to?.price)}.`, empty: `${now.from?.short} has no ${name} now.`, full: `${now.to?.short} takes no ${name} now.` }[now.gone?.why];
    if (now.gone ? !why || !offer : !to || to.profit < RUN * profit) return null;
    const lead = why ?? `This run brings only ${say(profit)} aUEC now.`;
    return to && to.profit > profit ? `${lead} Better: ${say(to.scu)} SCU of ${to.name} from ${to.from.short} to ${to.to.short}, about ${say(to.profit)} aUEC profit${aged(to.oldest)}.` : why ? `${lead} No other run fits now.` : null;
  }
  /** With the load aboard: does another shop pay clearly more for it? */
  function shop(id, amount, to, aged) {
    const { single } = ctx.sellAll([{ id, scu: amount }], { limit: 1 }); const pays = total(to, amount); const { name } = ctx.m.catalog.byId.get(id);
    if (!single || (single.place === to.place && single.system === to.system) || single.pay < SHOP * pays || single.pay <= 0) return null;
    const at = ctx.shop.short(to.place);
    return `${pays > 0 ? `${at} pays only ${say(Math.round(pays))} aUEC for your ${name} now` : `${at} takes no ${name} now`}. Better: ${single.short}, about ${say(single.pay)} aUEC${aged(single.oldest)}.`;
  }
  /** The sentence, or null. f: what is followed, as next.js has it. aged: how old a price is, in the words of the card. */
  function better(f, aged) {
    if (f?.kind !== 'run') return null;
    const [id, from, to] = f.id.split(':'); const entry = ctx.m.catalog.byId.get(id); const at = (list, terminal) => (list ?? []).find((o) => String(o.terminalId) === terminal);
    const [a, b] = [at(entry?.buy, from), at(entry?.sell, to)]; const has = f.steps.some((s) => s.kind === 'buy' && s.done); const sold = f.steps.some((s) => s.kind === 'sell' && s.done);
    const fresh = (o) => !!o && isSight(o.updatedAt) && ctx.now() - o.updatedAt < LATELY; const amount = f.go?.params?.amount ?? null;
    if (sold || !b || !(has ? fresh(b) && amount > 0 : a && (fresh(a) || fresh(b)))) return null;
    const key = JSON.stringify([f.id, has, amount, a, b, ctx.shop.from(), ctx.coach.player().money, ctx.settings.get(), Math.floor(ctx.now() / 600000)]);
    if (key !== last.key) Object.assign(last, { key, words: has ? shop(id, amount, b, aged) : other(f, amount, aged) });
    return last.words;
  }
  ctx.better = better;
  return { api: {}, hover: {} };
};
