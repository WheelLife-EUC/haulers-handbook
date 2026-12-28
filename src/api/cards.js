'use strict';
// The card over the game for what the player follows: the step of a way to earn, a trade run or a way in full, as somebody needs it who never did it. Where it is done, how one gets there, what to press, and what comes next.
// The pages keep their short steps: only the card asks here. Where nobody can say where the player is, it says less.
const { DOING, ROUNDS, TRADE, GROUND, BEAM, readOut } = require('../data/doing');
const { waySpot, wayInside } = require('../data/inside');
const { counterOf, goSteps, landStep, say, LED } = require('../data/travel');
const { wayWords } = require('../data/steps');
const { pointsOf } = require('../data/routes');
const { DAY } = require('./shape');

const MOST = 8; // sentences on a card, as on the one for the tracked job
const WAIT = 'When you are there, this card shows how it goes on.';
const NEARLY = 0.1; // a price moves a little between the report and the counter
const LITTLE = 0.1; // of what 1 SCU brings. Less than that was something else
const FLIES = ['route', 'jump', 'fly', 'land'];

module.exports = (ctx) => {
  const answer = (id) => ctx.api.coachAnswer(id);
  const unique = (list, by = (x) => x) => [...new Map(list.map((x) => [by(x), x])).values()];
  const keyed = (keys) => unique(keys, (k) => k.keys.toLowerCase()).map((k) => ({ ...k }));
  const daysOf = (at) => (at ? Math.max(0, Math.floor((ctx.now() - at) / DAY)) : null);
  /** ", reported 2 days ago", or ", you saw it today" for a price the player saw at a kiosk themselves. Every price keeps its age. */
  const aged = (at) => { const d = daysOf(at); return d === null ? '' : at % 1 ? `, you saw it ${d ? `${d === 1 ? '1 day' : `${d} days`} ago` : 'today'}` : d ? `, reported ${d === 1 ? '1 day' : `${d} days`} ago` : ', reported today'; };
  const full = ({ place, system }) => { const p = ctx.shop.place({ place, system }); return p?.name ? [p.name, p.around].filter((x) => typeof x === 'string' && x).join(', ') : place; };

  // --- Where a way to earn leads: worked out once, when somebody begins to follow it, and kept in the notebook. What is best changes with every flight, and the card must not send them back and forth ---
  const stopOf = (offer, how, key) => ({ place: offer.place, system: offer.system, placeId: offer.placeId ?? null, short: offer.shop ?? null, how, key, top: offer.price ?? null, at: offer.updatedAt ?? null });
  /** The rocks that pay most for the time in the star system they are in, the refinery for them and who buys it. Nothing as long as nobody told a place: then what the way itself says stays. What explodes in the hold is no ore to begin with. */
  function rocksFor(how, things) {
    const from = ctx.shop.from();
    const row = from?.system ? ctx.api.rockWorth(how, from.system).find((r) => r.go && r.best && r.share && !r.volatility) : null;
    if (!row) return [];
    const { place, system, areaId } = row.go;
    const rocks = { place, system, how: 'rocks', key: row.key, area: areaId, count: row.go.share };
    if (how !== 'ship') return [rocks, stopOf(row.best, 'buyer', row.name)];
    const { shipId } = ctx.coach.player();
    const hold = [shipId, things[0]?.id].map((id) => (id && ctx.coach.ship(id)?.ore) || 0).find(Boolean) ?? 1;
    const { station = null, methods = [], sell = null } = ctx.api.refine(row.key, hold, null, { from: { place, system } }) ?? {};
    return [rocks, station && { place: full({ place: station.station, system: station.system }), system: station.system, how: 'refinery', key: row.key, method: methods[0]?.name ?? null }, sell && stopOf(sell, 'buyer', row.name)].filter(Boolean);
  }
  /** The note for a way to earn as its follower keeps it, or null for one that has no such card. */
  function plan(id) {
    const d = DOING[id];
    if (!d) return null;
    const goods = d.goods && ctx.m.catalog.find('commodity', d.goods);
    const offer = goods && ctx.shop.answers(goods, ['best'])[0][0]?.offer;
    return { kind: 'earn', stops: d.ore ? rocksFor(d.ore, ctx.api.coachWay(id)?.need.things ?? []) : offer ? [stopOf(offer, 'buyer', goods.name)] : [], amounts: null, run: null, done: [], since: ctx.now() };
  }
  const bodyOf = ({ place, system }) => (ctx.m.raw.gameMap?.places ?? []).some((p) => p.body && p.system === system && p.name === place);
  const stopFor = (f, how) => f.way?.stops.find((s) => s.how === how) ?? null;
  /** The step that flies to the rocks, with the place that is best for them instead of the one that the way names for everybody. Nothing for any other step. */
  function moved(id, i, way) {
    const to = DOING[id]?.steps[i]?.go && way?.stops?.find((s) => s.how === 'rocks');
    return to ? { title: `Fly to ${ctx.shop.short(to.place)}`, small: wayWords(ctx.shop.flight(to)), how: finds(to), go: { screen: 'way', params: { place: to.place, system: to.system } } } : {};
  }
  /** What is in the rocks there. */
  const finds = (s) => { const ore = ctx.api.ore(s.key); return ore ? [`About ${say(Math.max(1, Math.round(s.count)))} of 100 rocks there have ${ore.refinedName ?? ore.name}.`] : []; };
  /** What stands before the step that is next, as the key of its tick: what was refined is fetched before it is sold. Null when there is nothing, or when it is done. */
  function part(f) {
    const key = f?.kind === 'earn' && DOING[f.id]?.steps[f.step.n - 1]?.first ? `first:${f.step.n}` : null;
    return key && !f.way?.done.includes(key) ? key : null;
  }
  const rowOf = (f) => { if (f.kind === 'dig') return ROUNDS[ctx.digs.what(f.id)]?.[f.step.key] ?? null; const row = DOING[f.id]?.steps[f.step.n - 1]; return part(f) ? row.first : row ?? null; };
  const thingsOf = (f) => (f.kind === 'dig' ? [] : null) ?? ctx.api.coachWay(f.id)?.need.things ?? [];
  /** The place of a step as { place, system }, or null when nobody knows it. */
  function targetOf(f, row) {
    if (row.at !== 'get') { const s = row.at && stopFor(f, row.at); return s ? { ...s, place: s.place, system: s.system } : (row.go || row.at === 'buyer') && f.step.go?.screen === 'way' ? { place: f.step.go.params.place, system: f.step.go.params.system } : null; }
    const [thing] = thingsOf(f);
    return thing?.place ? { place: thing.place, system: thing.system } : null;
  }
  /** Are they there? Null when nobody can say. */
  function nearTo(to) {
    const here = ctx.game?.here?.();
    if (here?.live && here.system) return ctx.next.isAt(to, here);
    return ctx.shop.flight(to)?.here ? true : null;
  }

  // --- What the card says ---
  const unit = (thing) => (thing.how === 'rent' ? ' a day' : '');
  function facts(f, row) {
    if (row.at === 'get') {
      const things = thingsOf(f).filter((t) => t.price != null);
      const at = (t) => [counterOf(t).counter, ctx.shop.short(t.place)].filter(Boolean).join(', '); // the shop as well: a city has many
      const one = things.every((t) => at(t) === at(things[0]));
      return things.length ? [one && counterOf(things[0]).counter && `Shop: ${at(things[0])}.`, `${things.map((t) => `${t.name}: ${say(t.price)} aUEC${unit(t)}${one ? '' : ` at ${at(t)}`}`).join('. ')}${aged(Math.min(...things.map((t) => t.updatedAt ?? ctx.now())))}.`].filter(Boolean) : [];
    }
    if (row.at === 'rocks') {
      const s = stopFor(f, 'rocks');
      const ore = s && ctx.api.ore(s.key);
      if (!ore) return [];
      const seen = ctx.m.areas.find((a) => a.id === s.area)?.groups.flatMap((g) => g.items).find((i) => i.name === ore.name && i.signature)?.signature ?? ore.signature;
      return [...finds(s), !row.go && seen && `One such rock shows ${say(seen)} on your scanner.`].filter(Boolean);
    }
    const s = row.at && stopFor(f, row.at);
    if (row.at === 'buyer' && s?.top) return [`${s.key} brings ${say(s.top)} aUEC per SCU there${aged(s.at)}.`];
    return [];
  }
  /** The way on foot to where a step is done. The map of the game leads on from there. */
  function walkTo(row, to) {
    const own = row.walk ? waySpot(ctx.shop.place(to) ?? to.place, row.walk) : to.short ? wayInside({ ...counterOf({ shop: to.short, place: to.place }), place: to.place }) : null;
    return own && { how: [...own.how, LED.words], keys: LED.keys };
  }
  /** The flight there, into the next star system first. In space the last place that was written down stays, so whoever flies near it needs the way back to it as well: `away` says that the game sees them elsewhere. */
  function flightTo(to, row, away) {
    const { steps = [] } = ctx.api.way({ stops: [{ place: to.place, system: to.system }] }) ?? {};
    const told = steps.filter((s) => FLIES.includes(s.kind));
    const short = ctx.shop.short(to.place);
    const flown = told.length || !away ? told : [...goSteps([{ system: to.system, call: short.replace(` (${to.system})`, ''), name: short, to: { place: to.place, system: to.system } }]), ...(row.go ? [] : [landStep(ctx.shop.place(to)?.kind)])];
    const trip = [...flown, ...(row.lands ? [landStep(null, { open: true })] : [])];
    const jump = trip.findIndex((s) => s.kind === 'jump');
    return jump < 0 ? trip : trip.slice(0, jump + 1);
  }
  const wayTo = (to, near) => [ctx.shop.short(to.place), near ? 'you are here' : near === false && ctx.shop.flight(to)?.here ? null : wayWords(ctx.shop.flight(to))].filter(Boolean).join(': '); // the game knows better than the place that was written down last
  /** The step that comes after this one. */
  const nextOf = (f) => f.steps.slice(f.steps.indexOf(f.step) + 1).find((s) => !s.done && !s.optional)?.title ?? null;

  // --- Waypoints: an activity whose way somebody has described is told from one to the next ---
  const KEYS = { F: 'Use it', F1: 'Open the mobiGlas', F2: 'Open the map', M: 'Open the map', I: 'Open your inventory', C: 'Crouch', 'Left Alt + N': 'Ask for a landing spot', N: 'Landing gear', 'Hold N': 'Land by itself', 'Hold I': 'Search the body', 'Hold F': 'Choose', 'Hold B': 'Travel mode', T: 'Light' };
  const all = (name) => ctx.shop.place({ place: name });
  /** The place that a waypoint flies to, as { place, system }. Null when the lists have none of that name. */
  function flownTo({ points, n, route }) {
    const { at, by } = points[n];
    if (!['quantum', 'fly'].includes(by)) return null;
    const p = [at, at.replace(/, .*/, '')].map(all).find((x) => x?.system && x.name);
    const own = p && [p.name, p.around].filter((x) => typeof x === 'string' && x).join(', ');
    return p ? { place: own, system: p.system } : n === 0 && by === 'quantum' && route.start && route.steps[Object.keys(route.steps)[0]] === points && all(route.start.place) ? route.start : null;
  }
  /** The waypoints around the one that is next: the one before, this one and the next two, also those of the steps after it. */
  function trailOf(f, { points, n, route }) {
    const after = f.steps.slice(f.steps.indexOf(f.step) + 1).filter((s) => !s.done && !s.optional).flatMap((s) => { const own = pointsOf(route, s.id, s.n); return own.length ? own.map((p) => p.at) : [s.title]; });
    return [...(n ? [{ at: points[n - 1].at, state: 'done' }] : []), { at: points[n].at, state: 'now' }, ...[...points.slice(n + 1).map((p) => p.at), ...after].slice(0, 2).map((at) => ({ at, state: 'next' }))];
  }
  function pointed(f, p) {
    const point = p.points[p.n];
    const last = p.n === p.points.length - 1;
    const to = flownTo(p);
    const near = to && nearTo(to);
    const trip = to && near !== true && point.by === 'quantum' ? flightTo(to, { go: true }, near === false) : [];
    const more = !last ? null : rowOf(f) ? earns(f, true) : f.step; // what the step itself has to say comes with its last waypoint
    const job = ctx.api.game?.().now?.job;
    return {
      title: point.at, how: [point.do, ...trip.flatMap((s) => s.how), ...(point.sure === 'low' ? ['No guide says exactly where this is. Look around here.'] : []), ...(more?.how ?? [])],
      keys: [...(point.key ? [{ keys: point.key, action: KEYS[point.key] ?? 'For this' }] : []), ...trip.flatMap((s) => s.keys), ...(more?.keys ?? [])],
      about: f.step.title, point: { n: p.n + 1, of: p.points.length }, trail: trailOf(f, p), job: job?.step ?? null,
      way: to ? wayTo(to, near) : point.area === point.at ? null : point.area, then: trailOf(f, p).find((x) => x.state === 'next')?.at ?? null, doneBy: null, sign: null, phase: `point ${p.n + 1}${trip.length ? ' away' : ''}`,
    };
  }

  function earns(f, bare = false) {
    const p = bare ? null : ctx.next.points(f);
    if (p && !part(f)) return pointed(f, p);
    const row = rowOf(f);
    if (!row) return { then: nextOf(f) };
    const first = !!part(f);
    const to = targetOf(f, row);
    const near = to && nearTo(to);
    const own = [...f.step.how];
    const read = readOut(row.how ?? [], { answer, own });
    if (row.at === 'refinery' && !first && stopFor(f, 'refinery')?.method) { const slow = answer('refine-ore')?.steps[3]; read.how = read.how.map((x) => (x === slow ? `Pick the method ${stopFor(f, 'refinery').method}: no other gives more back.` : x)); }
    const told = facts(f, row);
    const known = to && stopFor(f, row.at);
    const act = row.go ? { how: [...told, ...(known ? [] : own)], keys: [] } : { how: [...told, ...(known || !['refinery', 'buyer'].includes(row.at) || first ? [] : own), ...read.how], keys: [...f.step.keys, ...read.keys] };
    const trip = to && near !== true ? flightTo(to, row, near === false) : [];
    const [ways, keys] = [trip.flatMap((s) => s.how), trip.flatMap((s) => s.keys)];
    const goes = trip.length > 0 && (near === false || (row.go && !near)); // the flight is all there is to do now
    const walk = to && near && walkTo(row, to);
    const whole = ways.length + act.how.length <= MOST; // when nobody can say whether they are there already, the flight and the step share the card. Half a flight would help nobody: then only where it goes
    const how = goes && !row.near ? [...told, ...ways] : near ? [...(walk ? walk.how : []), ...act.how] : [...(whole ? ways : ways.slice(0, 1)), ...act.how];
    const lands = near && row.lands ? flightTo(to, row).filter((s) => s.kind === 'land') : [];
    const title = first ? row.title : f.step.title;
    return {
      title, how: [...how, ...lands.flatMap((s) => s.how)], keys: [...(goes ? keys : near ? [] : whole ? keys : trip.slice(0, 1).flatMap((s) => s.keys)), ...(walk ? walk.keys : []), ...(goes && !row.near ? [] : act.keys), ...lands.flatMap((s) => s.keys)],
      way: to ? wayTo(to, near) : null, then: goes && !row.go ? WAIT : first ? f.step.title : nextOf(f), doneBy: row.go && near !== true && to && bodyOf(to) ? (row.lands ? 'landed' : 'place') : near && row.lands ? 'landed' : null, phase: [first && 'first', goes ? 'away' : 'there'].filter(Boolean).join(' '),
    };
  }

  /** The step of a run or a way: what the page says, and what somebody has to know who buys, loads or sells for the first time. */
  function trades(f) {
    const s = f.step;
    const now = ctx.api.game?.().now;
    const read = (...names) => readOut(names.map((n) => TRADE[n]), { answer });
    const more = (how, ...lists) => ({ how: [...how, ...lists.flatMap((x) => x.how)], keys: [...s.keys, ...lists.flatMap((x) => x.keys)] });
    const plain = s.how;
    const cargo = s.lines?.length > 0 && s.lines.every((l) => l.cargo);
    const [line, other] = s.lines ?? [];
    const goods = ['buy', 'sell', 'rent'].includes(s.kind) && s.lines?.length && s.way; // the page has them where the card has the place
    const verb = { buy: 'Buy', sell: 'Sell', rent: 'Rent' }[s.kind];
    const price = cargo && !other ? [`${verb} ${say(line.amount)} SCU of ${line.name}${line.price ? ` at ${say(line.price)} aUEC per SCU, ${say(line.sum)} in all${aged(line.updatedAt)}` : ''}.`] : goods ? [/: /.test(goods) ? `${goods}.` : `${verb} ${goods}.`] : [];
    const stop = f.stops[s.stop];
    const isPort = (kind) => kind === 'Station' || kind === 'City';
    const port = isPort(stop?.kind);
    const begins = () => (s.stop ? f.stops[s.stop - 1] : ctx.shop.from() && ctx.shop.place(ctx.shop.from()))?.kind; // on a pad nobody opens a hangar
    const got = {
      buy: () => (cargo ? more([...price, ...plain], read('buy')) : { how: [...price, ...plain], keys: s.keys }),
      rent: () => ({ how: [...price, ...plain], keys: s.keys }),
      sell: () => !cargo ? { how: [...price, ...plain], keys: s.keys } : more([...price, ...plain.filter((x) => !/choose your ship as the source/.test(x))], read('sell')),
      load: () => (s.loading ? more(plain, read('wait', ...(port ? ['call'] : []))) : s.lines?.length ? null : port ? more(plain.filter((x) => !/freight elevator and load/.test(x)), read('raise'), { how: [BEAM], keys: [] }, read('lift')) : more([...plain, BEAM], read('lift'))),
      fly: () => { // from the ground up, unless they fly already or have just come through a jump tunnel
        const up = isPort(begins()) ? 'up' : 'rise';
        const jumped = f.steps.slice(0, f.steps.indexOf(s)).some((x) => x.stop === s.stop && x.kind === 'jump');
        return jumped || (now?.ship && ctx.game.landed() !== true) ? null : { how: [...read(up).how, ...plain], keys: [...read(up).keys, ...s.keys] };
      },
      land: () => (port ? more(plain, read('store')) : stop?.kind === 'Outpost' ? more(plain, read('down')) : null),
      refine: () => { const [a, b] = [read('refine'), read('confirm')]; const at = plain.findIndex((x) => /^(?:At the refinery choose|Fee and time)/.test(x)); return { how: [...plain.slice(0, at), ...a.how, plain[at], ...b.how, ...plain.slice(at + 1)], keys: [...s.keys, ...a.keys] }; },
      be: () => GROUND[s.help] && more(plain, readOut([[s.help, GROUND[s.help]]], { answer })),
    }[s.kind]?.() || { how: plain, keys: s.keys };
    const place = !stop ? null : FLIES.includes(s.kind) ? [stop.short, wayWords(stop.flight)].filter(Boolean).join(': ') : stop.place && nearTo(stop) ? `${stop.short}: you are here` : stop.short;
    return { ...got, way: (goods ? null : s.way) ?? place, then: nextOf(f) };
  }

  /** What is followed as the card shows it: its step with everything one needs for it. Null for the path of the guide, which has a card of its own, and when nothing is followed. */
  function card() {
    const f = ctx.next.hand();
    if (!f || f.kind === 'path') return null;
    const { key, optional, ...step } = f.step;
    const more = f.kind === 'earn' || f.kind === 'dig' ? earns(f) : f.kind === 'job' ? { then: nextOf(f) } : trades(f);
    const how = unique([ctx.watch.words(f, aged) ?? ctx.better(f, aged), ctx.danger?.warn(f), ...(more.how ?? step.how)].filter(Boolean)).slice(0, MOST); // a run that no longer pays is said before anything else
    if (f.kind === 'dig') { more.way = [`Round ${f.way.loop.lap}`, more.way].filter(Boolean).join('. '); more.then ??= 'The next round'; } else if (f.way?.loop) { const { n, lap, key } = f.way.loop; const of = key.split('-').length; more.way = [`Loop, round ${lap}, flight ${n + 1} of ${of}`, more.way].filter(Boolean).join('. '); more.then ??= 'The next flight of the loop'; }
    return { ...step, ...more, ...(ctx.watch.better(f) && { swap: true }), how, keys: keyed(more.keys ?? step.keys), id: [f.kind, f.id, step.n, more.phase].filter((x) => x != null && x !== '').join(':') };
  }

  // --- What the game shows to be done ---
  /** They have come to where a step of a way to earn only wanted them to be. */
  function arrived(f, here) {
    const row = rowOf(f);
    const to = row?.go && targetOf(f, row);
    return !!to && (!row.lands || here.landed !== false) && ctx.next.isAt(to, here);
  }
  /** Money went, or came: `sum` is what is gone. Standing where the ship is for rent and paying about its price, they have it. Paid by the place that buys the goods, they have sold, unless a job is tracked that could have paid them. */
  function paid(f, sum) {
    const row = rowOf(f);
    const to = row && ['get', 'buyer'].includes(row.at) ? targetOf(f, row) : null;
    const here = ctx.game?.here?.();
    if (!to || !here?.live || !ctx.next.isAt(to, here)) return false;
    if (row.at === 'buyer') return -sum >= LITTLE * (to.top ?? Infinity) && !ctx.api.game().now?.job;
    const rents = thingsOf(f).filter((t) => t.how === 'rent');
    return rents.length === 1 && Math.abs(sum - rents[0].price) <= NEARLY * rents[0].price; // two ships, or a few tools, are paid one after the other: then only they know when they have it all
  }

  ctx.cards = { plan, moved, part, arrived, paid, card };
  return { api: { stepCard: card }, hover: {} };
};
