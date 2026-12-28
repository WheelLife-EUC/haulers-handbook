'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { norm } = require('../data/text');
const { shipKey } = require('../data/catalog');
const { repPlan } = require('../data/rep');
const { gainsOf, searchMissions, titleFor, canTake, needsOf, kindOf, waitOf, comesOnce, CAN } = require('../data/missions');
const {
  LEVELS, KINDS, samePlace, answersFrom, followPath, homesIn, stepNow, moneyLog, mostOf, milestones, nextMilestone, payOfJobs, standOf, jobRows, giverOf, costOf, rateWays, wayRow, within, pickWays, shortSteps, thingOf, upTo, firstShip, advise, planFor, helpRows, findHelp, commonIn, answerFrom, num, at, bought,
} = require('../data/coach');
const { wayWords } = require('../data/steps');
const { DEFAULTS } = require('../settings');
const { options } = require('./shape');

const FOLDER = path.join(__dirname, '../data/coach');
const FILES = ['path', 'money', 'steps', 'trouble', 'howto', 'kits', 'words'];
/** The texts of the guide. A file that is missing counts as empty. */
const readTexts = () => Object.fromEntries(FILES.map((name) => { try { return [name, JSON.parse(fs.readFileSync(path.join(FOLDER, `${name}.json`), 'utf8'))]; } catch { return [name, {}]; } }));
let texts = null; // read once, they come with the app

const AN_HOUR = 60; // minutes to plan for when nobody said
const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const TWICE = 60000; // the same amount again within a minute is one answer, not two
const SAFE = 'Stanton'; // the texts keep trade inside it: in the other systems nobody protects a load
const FIGHTS = /fighter|interceptor|gun ?ship|interdiction|corvette|frigate|destroyer/i; // roles, as the wiki words them
const ARMED = { guns: 2000, turn: 25 }; // damage a second and degrees a second. A Gladius does 2,300, a Constellation turns 25
const SCRAP = 'Recycled Material Composite'; // what comes off a hull
const CHECKS = { hauling: ['hauling', 'long trip'], trading: ['hauling', 'long trip'], mining: ['mining'], salvage: ['salvage'], 'on foot': ['on foot', 'fight on foot'], 'ship combat': ['fighting'], looting: ['on foot', 'fight on foot'], rescue: ['on foot', 'fight on foot'] };
const CALM = 2; // "Mostly safe". Up to there nobody shoots at them
const JOBS = { hauling: 'Hauling', salvage: 'Salvage', 'ship combat': 'Bounty Hunter' }; // the type the game gives such jobs
const TEACHER = 'How to Play Guide'; // gives the jobs of the tutorial
const LESSONS = /\btutorial\b/i; // what the texts call them
const RENTAL = 'check-rental'; // the check for a ship that is rented
const MOST = 8; // jobs to list for a way

module.exports = (ctx, content = (texts ??= readTexts())) => {
  const stages = content.path?.stages ?? [];
  const ways = content.money?.ways ?? [];
  const { keys: names = {}, ship: aboutShip = {}, carried: aboutCargo = {}, ways: inShort = {} } = content.steps ?? {};
  const { kits = [], checks = [], ships = [] } = content.kits ?? {};
  const help = helpRows(content);
  const saved = () => ctx.book.get().coach;

  // --- What the data knows about ships and things ---
  let from = null; // the catalog the maps below belong to
  let uex = new Map(); // entry id -> what UEX knows about the ship
  let found = new Map(); // name in the texts -> entry
  let named = new Map(); // id of a way -> the jobs its text names
  let traits = new Map(); // id of a way -> what its jobs say about it
  let titled = null; // title -> the jobs that have it
  let priced = null; // the ways with today's pay
  let fleet = null; // the ships, each with its names as shipNamed() compares them
  function current() {
    if (from === ctx.m.catalog) return;
    from = ctx.m.catalog;
    [uex, found, named, traits, titled, priced, fleet] = [new Map(), new Map(), new Map(), new Map(), null, null, null];
    for (const v of ctx.m.raw.uexVehicles ?? []) { const e = from.byId.get(v.uuid) ?? from.find('ship', v.name); if (e && !uex.has(e.id)) uex.set(e.id, v); }
  }
  const shipBy = (id) => { const e = typeof id === 'string' ? ctx.m.catalog.byId.get(id) : null; return e?.kind === 'ship' ? e : null; };
  /** The texts say "Constellation Taurus" where the data has a mark in between, or a maker in front. Of several that fit, the plainest name is meant. */
  function shipNamed(name) {
    current();
    if (found.has(name)) return found.get(name);
    fleet ??= from.list.filter((e) => e.kind === 'ship').map((e) => ({ e, full: norm(e.fullName), key: shipKey(e.name), words: e.key.split(' ') }));
    const [full, key] = [norm(name), shipKey(name)];
    const words = full.split(' ');
    const e = from.find('ship', name) ?? fleet.find((x) => x.full === full)?.e ?? fleet.find((x) => x.key === key)?.e
      ?? fleet.filter((x) => words.every((w) => x.words.includes(w))).map((x) => x.e).sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name))[0] ?? null;
    found.set(name, e);
    return e;
  }
  /** A special edition often has no numbers of its own. Then those of the ship it was made from count. Not for the hold: some have a smaller one. */
  const plain = (e) => e.ship ?? from.list.filter((x) => x.ship && norm(e.name).startsWith(`${norm(x.name)} `)).sort((a, b) => b.name.length - a.name.length)[0]?.ship ?? null;
  /** What decides which work a ship can do. `name` is what the texts call it. */
  function factsOf(e, name = e.name) {
    current();
    const u = uex.get(e.id) ?? uex.get(e.moduleOf) ?? {};
    const like = plain(e);
    const role = like?.role ?? '';
    const ground = !!u.is_ground_vehicle;
    const mining = !!u.is_mining || e.ship?.ore > 0;
    const hold = (mining ? e.ship?.cargo : e.cargo ?? e.ship?.cargo) ?? null; // UEX counts the room for ore as a hold
    return {
      id: e.id, name, model: norm(e.name), concept: !e.isNew && (uex.has(bare(e).id) ? !!u.is_concept : e.ship?.status === 'in-concept'), ground, starter: !!u.is_starter || /starter/i.test(role),
      cargo: hold ?? 0, hold, ore: e.ship?.ore ?? 0, mining,
      salvage: !!u.is_salvage || /salvage/i.test(role), medical: bare(e).modules ? !!e.ship.medical : !!u.is_medical || /medical/i.test(role), refuel: uex.has(e.id) ? !!u.is_refuel : null, box: e.box ?? null, fighter: !ground && (role ? FIGHTS.test(role) : !!u.is_military), armed: !ground && like?.guns >= ARMED.guns && like.turn >= ARMED.turn,
    };
  }
  /** Where to go for a thing: the shop of the one rule, the one the pages about ships and gear name. */
  const shopOf = (e, o) => ctx.hangar.pick(e, o);
  /** A ship of the texts with the shops to rent and to buy it at, and with the lowest prices anywhere, which are what the texts count with. */
  const shipOf = (name) => { const e = shipNamed(name); return e && { ...factsOf(e, name), rent: shopOf(e, { rent: true }), buy: shopOf(e), least: { rent: e.rent[0]?.price ?? null, buy: e.buy[0]?.price ?? null } }; };
  const itemNamed = (name) => ctx.m.catalog.find('item', name) ?? ctx.m.catalog.find('commodity', name) ?? shipNamed(name); // a vehicle can be part of a kit
  let stalls = { of: null };
  /** The lists name the same things again and again, so the shops of each are looked up once, until the prices, the hour, the place, the ship or the guide change. */
  function stallsNow() {
    const key = JSON.stringify([Math.floor(ctx.now() / HOUR), ctx.shop.from(), ctx.shop.home(), ctx.settings.get().shipId, ctx.shop.nearby()]);
    if (stalls.of !== ctx.m || stalls.key !== key) stalls = { of: ctx.m, key, by: new Map() };
    return stalls.by;
  }
  const lists = (e) => (e ? `${e.id} ${e.buy.length} ${e.rent.length}` : ''); // the page of a thing can bring shops to its lists later
  /** A thing of the texts with the shops to buy and to rent it at, for as many as they take of it. */
  function thing(name, count = 1, known = stallsNow()) {
    const e = itemNamed(name);
    if (!e) return { name, entryId: null, offer: null, rent: null };
    const key = `${count} ${lists(e)}`;
    if (!known.has(key)) known.set(key, { offer: shopOf(e, { count }), rent: shopOf(e, { rent: true, count }) });
    return { name, entryId: e.id, ...known.get(key) };
  }
  const looksOf = (e) => (e.kind === 'item' && ctx.kit?.looks(e).all) || [e];
  /** All shops of a thing in any color, as the page of the thing has them: the name of the color stands in each. */
  const inAnyColor = (e) => looksOf(e).flatMap((x) => x.buy.map((o) => ({ ...o, id: x.id, name: x.name })));
  /** How many the player has of a thing, in any color: what the notebook says where, or one with only a tick. */
  function haveOf(e) {
    const { stash = [], have } = ctx.book.get();
    const ids = looksOf(e).map((x) => x.id);
    return stash.filter((s) => ids.includes(s.entryId)).reduce((n, s) => n + s.amount, 0) || (ids.some((id) => have?.includes(id)) ? 1 : 0);
  }
  /** What a way asks for, with where to get it and how many the player has. */
  function gearRow(name) {
    const e = itemNamed(name);
    return { ...thing(name), ...(e?.kind === 'item' && { offer: shopOf(inAnyColor(e)) }), have: e ? haveOf(e) : 0 };
  }
  const ownsOf = (list) => list.flatMap((name) => { const e = itemNamed(name); return e && haveOf(e) ? [{ name, least: e.buy[0]?.price ?? 0 }] : []; });
  /** The same for whole answers of `ask` about one name or several, from a place or not. `find` is how it reads the names. */
  const once = (known, find, ask) => (names, at = null) => {
    const key = JSON.stringify([ask.name, names, at && [at.system, at.place], [names].flat().map((name) => lists(find(name)))]);
    if (!known.has(key)) known.set(key, ask(names, at));
    return known.get(key);
  };

  ctx.thing = (name, count) => thing(name, count);

  // --- What the player told us, here or elsewhere in the app ---
  const cities = () => ctx.m.places.filter((p) => p.kind === 'City').map((p) => p.name).sort();
  const starts = homesIn(stages); // the texts stay the same while the app runs
  const homes = () => (starts.length ? starts : cities());
  /** The city whose way a step describes: the one they picked. Whoever left that question open gets the way in the city that the game sees them in. */
  const cityNow = (home) => { if (home) return home; const { at } = ctx.settings.get(); const [name] = at?.by === 'game' ? at.place.split(', ') : []; return (name && homes().find((h) => samePlace(h, name))) || null; };
  const answers = (patch) => answersFrom(patch, { homes: homes(), hasShip: (id) => !!shipBy(id) });
  function player() {
    const { level = null, home = null, shipId, money, minutes = null, crew = null, likes = [], risk = null, passed = null } = answers(saved()); // the file may have been edited, or come from another version
    const { budget, shipId: flown } = ctx.settings.get();
    const e = shipBy(shipId ?? flown);
    return { level, home, shipId: e?.id ?? null, shipName: e?.name ?? null, money: money ?? (budget === DEFAULTS.budget ? null : budget), minutes, crew, likes, risk, passed: level == null ? passed : null }; // what the app starts with is no answer
  }
  /** The player with everything else the thinking needs to know: their ship, and whether they have ever flown one. */
  function flying(me = player()) {
    const e = shipBy(me.shipId);
    const fresh = me.level === 'new' || (me.level == null && me.money == null);
    return { ...me, ship: e && factsOf(e), beginner: fresh && where().now?.stage.level === 'new' };
  }
  const repOf = (track) => ctx.you.standing(track.id) ?? 0;
  /** How far the player is from a rank the texts ask for, or null if the data doesn't know that rank. */
  function rankOf({ with: faction, name }) {
    for (const t of ctx.m.tracks) {
      const r = norm(t.faction) === norm(faction) && t.ranks.find((x) => norm(x.name) === norm(name));
      if (r) return { id: t.id, reached: repOf(t) >= r.min, left: Math.max(0, r.min - repOf(t)), min: r.min, known: ctx.you.standing(t.id) != null, lowest: r.min <= t.ranks[0].min };
    }
    return null;
  }
  /** The jobs a link finds, of all there are or of some. */
  const jobsAt = ({ q = '', type = '' } = {}, some = ctx.m.catalog.missions) => searchMissions(some, q, { limit: Infinity }).filter((m) => !type || kindOf(m) === type);
  /** All versions of the jobs a text names. Several can share a title, so it may also say who gives them and in which system. */
  function jobsOf(w) {
    current();
    titled ??= Map.groupBy(from.missions, titleFor);
    if (!named.has(w.id)) named.set(w.id, [...new Set((w.jobs ?? []).flatMap((j) => (titled.get(j.title) ?? []).filter((m) => (!j.from || giverOf(m) === j.from) && (!j.system || m.systems.includes(j.system)))))]);
    return named.get(w.id);
  }
  const systemOf = (home) => ctx.m.places.find((p) => p.name === home)?.system ?? SAFE;
  /** Where the button of a step leads: to the job its text names, in the star system the player starts from and in the version that is the most open to them, or to a list of what is open there. Without such a job it stays the search. */
  function goOf(step, home = player().home) {
    if (step.go?.screen !== 'missions') return step.go;
    const system = systemOf(home);
    const reach = (m) => CAN.indexOf(ctx.you.check(m).can);
    const [best] = jobsOf(step).filter((m) => m.systems.includes(system)).map((m) => ({ m, far: reach(m) })).sort((a, b) => a.far - b.far);
    return best ? { screen: 'missions', params: { id: best.m.uuid } } : step.go.params.mine ? { screen: 'missions', params: { ...step.go.params, system } } : step.go;
  }
  /** The jobs that go with some work: those its text names, or else those it points to. */
  const jobsBehind = (w) => { const own = jobsOf(w); return own.length ? own : w.go?.screen === 'missions' ? jobsAt(w.go.params) : []; };
  /** Do all jobs behind some work come only once, and are they the lessons of the game itself? As long as the data has none of them, its name has to say so. */
  function jobTraits(w) {
    current();
    if (!traits.has(w.id)) { const jobs = jobsBehind(w); const all = (is) => (jobs.length ? jobs.every(is) : LESSONS.test(w.name)); traits.set(w.id, { once: all(comesOnce), teaches: all((m) => giverOf(m) === TEACHER) }); }
    return traits.get(w.id);
  }
  /** The rank that takes a job away, and how many rounds of the job lead there. Null if it stays. */
  function endOf(m) {
    const ends = needsOf(m).flatMap((n) => {
      const t = n.max == null ? null : ctx.m.tracks.find((x) => (n.scope ? x.id === `${n.faction}|${n.scope}` : x.faction === m.faction && x.ranks.some((r) => r.name === n.name && r.min === n.min)));
      const next = t?.ranks.find((r) => r.min > n.max);
      const gain = next ? gainsOf(m).find((r) => r.faction === t.faction && r.scope === t.scope)?.amount : 0;
      return gain > 0 ? [{ track: t.id, rounds: Math.max(0, Math.ceil((next.min - repOf(t)) / gain)) }] : [];
    });
    return ends.sort((a, b) => a.rounds - b.rounds)[0] ?? null;
  }
  /** How many rounds of some work are left: jobs for the lowest ranks bring the player past those ranks. If that leaves jobs in only some of the systems, `then` says after how many rounds, and in which. */
  function roundsLeft(w) {
    const { ending = [], staying = [] } = Object.groupBy(jobsBehind(w).filter((m) => !m.onceOnly).map((m) => ({ m, end: endOf(m) })), ({ end }) => (end ? 'ending' : 'staying'));
    const after = [...Map.groupBy(ending, ({ end }) => end.track).values()].reduce((n, same) => n + Math.max(...same.map(({ end }) => end.rounds)), 0);
    if (ending.length && !staying.length) return { rounds: after, then: null };
    const places = (list) => new Set(list.flatMap(({ m }) => m.systems));
    const systems = places(staying);
    return { rounds: Infinity, then: systems.size && places(ending).difference(systems).size ? { after, systems: [...systems].sort() } : null };
  }
  /** Jobs that take longer to come up again than to do: after how many of them there is none, and for how long. Null if there is always one. The same job in another star system is no way out, nobody flies there for one round, so those count only if there are none at home. */
  function pauseOf(w, me, see) {
    const all = jobsOf(w).map(see).filter((j) => j.can !== 'no').map(({ m }) => m);
    const system = systemOf(me.home);
    const near = all.filter((m) => m.systems.includes(system));
    const jobs = near.some((m) => !m.onceOnly) ? near : all;
    const again = jobs.filter((m) => !m.onceOnly).map((m) => waitOf(m) ?? 0);
    const minutes = Math.min(...again);
    return again.length && minutes > w.minutes ? { after: new Set(jobs.map((m) => [titleFor(m), giverOf(m), !!m.onceOnly].join('|'))).size, minutes } : null;
  }
  /** The ways as they are today: where a text names its jobs, the pay is what those bring. */
  function waysNow() {
    current();
    const { update, wiki } = from.versions;
    return (priced ??= ways.map((w) => ({ ...w, ownPays: w.pays, pays: payOfJobs(jobsOf(w), update?.patch ?? wiki?.split('-')[0]) ?? w.pays })));
  }
  /** What the check says about one job after the other, for the player as they are now. */
  function eyes() {
    const { did } = ctx.you.me();
    const look = ctx.you.looker();
    const seen = new Map(); // a way asks for the same job more than once
    return (m) => { if (!seen.has(m)) seen.set(m, { m, ...look(m), did: did.has(m.uuid) }); return seen.get(m); };
  }
  /** Has the player marked this job as done? One entry stands for all copies of a job. */
  function hasDone({ uuid }) {
    const did = ctx.book.get().did ?? {};
    return Object.keys(did).length > 0 && ctx.you.copiesOf(uuid).some((id) => id in did);
  }
  /** Tells which work is over, because all jobs it points to that come only once are marked as done. */
  function overNow() {
    const single = ctx.m.catalog.missions.filter(comesOnce);
    if (!single.some(hasDone)) return () => false;
    return (w) => { const jobs = w.go?.screen === 'missions' ? jobsAt(w.go.params, single) : []; return jobs.length > 0 && jobs.every(hasDone); };
  }
  /** Tells which ways they have done from the first step to the last. */
  function doneNow() {
    const whole = new Set(ctx.book.get().goals.filter((g) => g.steps.length && g.steps.every((s) => s.done || s.optional)).flatMap((g) => [g.from?.way, g.from?.id]));
    return (w) => whole.has(w.id);
  }
  /** Has the step of the guide that is about these lessons been ticked off? */
  const learned = (w) => { const about = norm(w.go?.params?.q); return !!about && where().steps.some((x) => x.ticked && norm(x.step.title).includes(about)); };
  /** Where to get some things, from the place where the ship is rented: the place that has all of them for the least, the way there counted in, or else one shop after the other. What nobody sells is left out. The guide keeps to the own star system here, too. */
  function gearOf(names, ship) {
    const known = names.map(itemNamed).filter(Boolean).map((e) => ({ e, offers: e.kind === 'item' ? inAnyColor(e) : e.buy })).filter((x) => x.offers.length);
    const from = ctx.shop.from() && ship; // as long as nobody knows where the player is, nothing is near
    const key = (o) => `${o.system}|${o.place}`;
    const keep = ctx.shop.nearby();
    const lists = known.map(({ offers }) => ctx.shop.ranked(offers, { from, keep }));
    const sets = [...new Set(lists[0]?.map(key))].map((k) => lists.map((list) => list.find((o) => key(o) === k))).filter((set) => set.every(Boolean));
    const cost = (set) => set.reduce((n, o) => n + o.cost, 0) + Math.max(...set.map((o) => o.total - o.cost));
    const [one] = sets.sort((a, b) => cost(a) - cost(b));
    let at = from;
    return known.map(({ e, offers }, i) => { const o = one?.[i] ?? shopOf(offers, { from: at }); if (at) at = o; return thingOf(e, 'buy', o); });
  }
  function rated(me, see = eyes(), list = waysNow()) {
    const jobs = (w) => { const own = jobsOf(w); return own.length ? standOf(own.map(see)) : null; };
    const known = stallsNow();
    return rateWays(list, me, { ownsOf, coming: !from.list.some((e) => e.kind === 'ship'), shipOf: once(known, shipNamed, shipOf), gearOf: once(known, itemNamed, gearOf), rankOf, jobs, onceOnly: (w) => jobTraits(w).once, teaches: (w) => jobTraits(w).teaches, over: overNow(), done: doneNow(), learned, roundsLeft, pauseOf: (w) => pauseOf(w, me, see) });
  }

  const changed = () => { ctx.emit('book', null); return coach(); };
  /** The rest of the app works with the same ship and money. */
  const share = (patch) => { if (Object.keys(patch).length) ctx.emit('settings', ctx.settings.set(patch)); };
  /** The ship without its module. */
  const bare = (e) => shipBy(e?.moduleOf) ?? e;
  /** The game names a ship that takes modules mostly without the one it has. Then it is the one the player said last. */
  const asSaid = (e) => (e?.modules ? shipBy(ctx.book.get().modules[e.id]) ?? e : e);
  const withHold = (e) => { const { hold: scu } = factsOf(e); return { shipId: e.id, ...(scu > 0 && { scu }) }; }; // runs() knows by itself when a ship has none
  /** The same for a ship by its id. With none the cargo space goes that came with the one before: what they typed themselves stays. */
  function withShip(shipId) {
    const e = shipBy(shipId);
    return e ? withHold(e) : { shipId, ...(!shipId && ctx.settings.get().scu === ctx.book.get().told.scu && { scu: DEFAULTS.scu }) };
  }
  /** Another ship is theirs. `scu`: the cargo space that came with it, so that both can go together. */
  function noteShip(shipId, scu) {
    ctx.you.typed.ship(shipId);
    const e = shipBy(shipId);
    if (e?.moduleOf) ctx.book.setModule(e.moduleOf, e.id);
    ctx.book.setCoach({ shipId });
    if (shipId && scu !== undefined) ctx.book.setTold({ scu });
  }
  /** What was reached, with another time for the sums of money: `when(sum, at)`. Those without one go. */
  const reachedWith = (when) => Object.fromEntries(Object.entries(saved().reached).map(([id, at]) => { const sum = Number(/^money-(\d+)$/.exec(id)?.[1]); return [id, sum ? when(sum, at) : at]; }).filter(([, at]) => at != null));
  /** Whoever empties the field wants nothing of what the game told about it kept. What they typed themselves stays. */
  function noMoney() {
    const log = saved().log.filter((x) => !x.told);
    return { money: null, log, reached: reachedWith((sum) => log.find((x) => x.money >= sum)?.at) };
  }
  function noteMoney(money) {
    const last = saved().log.at(-1);
    if (last?.money === money && ctx.now() - last.at < TWICE) ctx.book.setCoach({ money }); else ctx.book.coachMoney(money, ctx.now());
  }

  function coachSet(patch) {
    const { money, ...others } = answers(patch);
    const before = { ...saved() };
    const { budget } = ctx.settings.get();
    const both = {}; // for the settings
    if (others.shipId !== undefined) Object.assign(both, withShip(others.shipId ?? ''));
    if (money != null) both.budget = money; else if (money === null && [null, budget].includes(before.money)) both.budget = DEFAULTS.budget; // it was the same amount
    if (others.level != null) others.passed = null; // the question they went on without has its answer
    if (others.level !== undefined && others.level !== before.level) others.at = null; // a new level starts at its own stage
    if (others.level !== undefined) others.start = null; // they begin anew
    if (money === undefined && !Object.keys(others).length) return coach();
    ctx.book.once(() => { // saved at the very end, so that the settings change even if the notebook can't be saved
      ctx.book.setCoach(money === null ? { ...others, ...noMoney() } : others);
      if (money === null) ctx.book.forgetSessions();
      if (money !== undefined) ctx.you.typed.money();
      if (others.shipId !== undefined) noteShip(others.shipId, both.scu);
      if (money != null && money !== before.money) noteMoney(money);
      share(both);
    });
    return changed();
  }
  function coachMoney(amount) {
    const { money } = answersFrom({ money: amount });
    if (money == null) return coach();
    ctx.book.once(() => { // saved at the very end, so that on a full disk it counts all the same
      ctx.you.typed.money();
      noteMoney(money);
      share({ budget: money });
    });
    return changed();
  }
  /** An amount the game told. `first`: since the line is up. What to spend under Trade goes along, unless the player chose another amount there. */
  function toldMoney(money, at, first) {
    const { budget } = ctx.settings.get();
    const follows = budget === (saved().money ?? DEFAULTS.budget) && budget !== money;
    ctx.you.told.money(at);
    ctx.book.coachTold(money, at, first);
    if (follows) share({ budget: money });
  }
  /** The ship the game saw them fly. */
  function toldShip(shipId, at) {
    const e = shipBy(shipId);
    if (!e) return;
    const both = withHold(e);
    ctx.you.told.ship(e.id, at, both.scu);
    ctx.book.setCoach({ shipId: e.id });
    share(both);
  }

  /** Which module is in the ship: the id of the ship with it, or of the plain one for none. It counts at once if they fly that ship or plan with it. */
  function setModule(id) {
    const e = shipBy(id);
    const base = bare(e);
    if (!base?.modules) return coach();
    const is = (other) => bare(shipBy(other))?.id === base.id;
    const { told } = ctx.book.get();
    const both = withHold(e);
    ctx.book.once(() => {
      ctx.book.setModule(base.id, e.id);
      if (is(told.shipId)) ctx.you.told.ship(e.id, told.ship, both.scu);
      if (!is(ctx.settings.get().shipId)) return;
      ctx.book.setCoach({ shipId: e.id });
      share(both);
    });
    return changed();
  }

  // --- The path ---
  const where = () => followPath(stages, saved());
  const standsAt = (p) => p.now?.step.id ?? null;
  /**
   * Ticks or skips a step. The guide goes on to the next one only if it stood at this one.
   * It is noted as the last step, so that any page can offer to take it back: `how` is "auto" where the game showed it, `others` were ticked at the same moment, and `from` is where the guide stood before.
   */
  function mark(id, what, p, { how = what, others = [], from = standsAt(p) } = {}) {
    ctx.book.once(() => {
      ctx.book.coachStep(id, what, (standsAt(p) === id ? p.then[0] : p.now)?.step.id ?? null);
      ctx.book.setCoach({ last: { id, what: how, at: ctx.now(), others, from } });
    });
  }
  /** The step ticked or skipped last, for as long as somebody would still take it back. */
  function lastStep(p) {
    const { id, what, at, others, from } = options(saved().last);
    const since = ctx.now() - at;
    const over = (step) => p.steps.find((x) => x.step.id === step && !x.open);
    const x = since >= 0 && since < HOUR && ['done', 'skip', 'auto'].includes(what) && over(id);
    return x ? { id, title: x.step.title, what, at, others: (Array.isArray(others) ? others : []).filter((y) => y !== id && over(y)), from } : null;
  }
  /** Opens a step again that was ticked or skipped, and the guide goes there. The last one takes along what was ticked at the same moment, and the guide goes back to where it stood; if that moment did not move it, it stays where it is. */
  function reopen(id, p) {
    if (p.steps.find((x) => x.step.id === id)?.open) return;
    const last = lastStep(p);
    const mine = last?.id === id;
    const all = mine ? [...last.others, id] : [id];
    const at = !mine || last.from === undefined ? id : all.includes(last.from) ? last.from : standsAt(p);
    ctx.book.once(() => {
      for (const x of all) ctx.book.coachStep(x, 'undo', at);
      if (mine) ctx.book.setCoach({ last: null });
    });
  }
  const setStep = (id, what, p = where()) => (what === 'undo' ? reopen(id, p) : mark(id, what, p));
  function coachStep(id, what) {
    const p = where();
    if (!p.steps.some((x) => x.step.id === id)) return null;
    if (!['done', 'skip', 'undo'].includes(what)) return coach();
    setStep(id, what, p);
    return changed();
  }
  const guides = () => { const { on, asked } = saved(); return on && asked; };
  /** Ticks the steps that the game saw happen, as far as they are still open on the player's way, and says which those were. Null while the guide isn't in use. */
  function see(ids) {
    if (!guides()) return null;
    const from = standsAt(where());
    const seen = [];
    for (const id of ids) {
      const p = where();
      const x = [p.now, ...p.then].find((y) => y?.open && y.step.id === id);
      if (!x) continue;
      mark(id, 'done', p, { how: 'auto', others: seen.map((s) => s.id), from });
      seen.push({ id, title: x.step.title });
    }
    return seen;
  }
  /** Goes to a step. What was jumped over comes at the end of the path, unless they say that they `start` there: then it is behind them. */
  function coachJump(id, how) {
    if (!where().steps.some((x) => x.step.id === id)) return null;
    ctx.book.setCoach({ at: id, ...(options(how).start === true && { start: id }) });
    return changed();
  }
  const coachPath = () => { const { steps } = where(); return stages.map((s) => ({ id: s.id, name: s.name, goal: s.goal, steps: steps.filter((x) => x.stage === s).map(({ step, state }) => ({ id: step.id, title: step.title, minutes: step.minutes, state })) })); };

  // --- Goals and ranks on the way ---
  function goalsNow() {
    const { own, builtIn } = ctx.goals();
    return [...own, ...builtIn.filter((g) => g.begun)].filter((g) => g.steps.length).map((g) => ({ id: g.id, title: g.title, done: g.steps.filter((s) => s.done).length, total: g.steps.length, next: g.next?.text ?? null }));
  }
  const firstRanks = () => ctx.m.tracks.flatMap((t) => { const r = t.ranks.find((x) => x.min > t.ranks[0].min); return r ? [{ have: repOf(t), need: r.min }] : []; });
  /** The next rank that is closest: the first one on the page with the ranks. If no job for it is open to them, one that may be. */
  function closeRank() {
    const [r] = ctx.api.nextRanks({ limit: 1 });
    if (!r) return null;
    const start = r.rank?.min ?? 0;
    const maybe = () => repPlan(ctx.m.tracks.find((t) => t.id === r.id), ctx.m.catalog.missions, { rep: r.rep, look: ctx.you.looker() }).jobs.find((j) => j.can === 'ask') ?? null;
    return { id: r.id, faction: r.faction, next: r.next.name, have: r.rep, need: r.next.min, left: r.need, share: (r.rep - start) / (r.next.min - start), runs: r.runs, job: r.job ?? maybe() };
  }

  /** What was reached is written down the moment it is first seen. */
  function reachedSoFar(p, { money }) {
    const c = saved();
    const list = milestones({ stages: p.stages, log: c.log, owned: ctx.book.get().owned.length, goals: goalsNow(), ranks: firstRanks(), money: money ?? 0 });
    const news = list.filter((m) => m.reached && !c.reached[m.id]).map((m) => m.id);
    if (news.length) ctx.book.coachReached(news, ctx.now());
    const reached = list.filter((m) => c.reached[m.id]).map((m) => ({ id: m.id, name: m.name, at: c.reached[m.id] })).sort((a, b) => a.at - b.at);
    return { reached, nextMilestone: nextMilestone(list, c.reached) };
  }

  function advice(me) {
    const goal = goalsNow().filter((g) => g.next).sort((a, b) => b.done / b.total - a.done / a.total)[0] ?? null;
    return advise({ me, ways: within(rated(me), me.risk), ships: shipRows(me), goal, rank: closeRank() });
  }

  function coach() {
    const { on, asked, log } = saved();
    const me = player();
    const p = where();
    const last = lastStep(p);
    return {
      on, asked, me, levels: LEVELS, homes: homes(), kinds: KINDS,
      stages: p.stages.map(({ id, name, goal, done, of, state }) => ({ id, name, goal, done, of, state })),
      step: stepNow(p, { home: cityNow(me.home), homes: homes(), help, goOf }), then: p.then.slice(0, 3).map(({ step }) => ({ id: step.id, title: step.title })), last: last && { id: last.id, title: last.title, what: last.what, at: last.at, before: last.others.length }, done: p.done, of: p.of, finished: p.finished,
      advice: advice(flying(me)), log: moneyLog(log, Math.max(ctx.book.get().told.money ?? 0, ctx.game?.moneyAt() ?? 0)), ...reachedSoFar(p, me),
    };
  }
  /** For the start page. Until the questions were answered or declined the guide is only on offer, so it doesn't count as on there. */
  function summary() {
    const { asked } = saved();
    const { now, n, of } = where();
    return { on: guides(), asked, step: now && { id: now.step.id, title: now.step.title, why: now.step.why, stage: now.stage.name, n, of } };
  }
  ctx.coach = {
    player: () => flying(),
    /** What a ship can do and carry, or null if there is none with this id. */
    ship: (id) => { const e = shipBy(id); return e && factsOf(e); },
    money: () => ({ money: saved().money, budget: ctx.settings.get().budget }),
    setMoney(money) { noteMoney(money); share({ budget: money }); },
    /** Takes back an amount that was read at this time. What is not given stays as it is: somebody has said it since. */
    undoMoney(when, { money, budget }) {
      const log = saved().log.filter((x) => x.told || x.at !== when);
      const most = mostOf(log);
      ctx.book.setCoach({ log, reached: reachedWith((sum, at) => (at < when || sum <= most ? at : null)), ...(money !== undefined && { money }) }); // a sum that was misread was never reached
      if (budget !== undefined) share({ budget });
    },
    told: { money: (money, at, first) => ctx.book.once(() => toldMoney(money, at, first)), ship: (shipId, at) => ctx.book.once(() => toldShip(shipId, at)) },
    guides, aged, see: (ids) => ctx.book.once(() => see(ids)),
    /** The step the player is at, as `coach()` has it. Null while the guide isn't in use, and after its last one. */
    step: () => (guides() ? stepNow(where(), { home: cityNow(player().home), homes: homes(), help, goOf }) : null),
    /** `what` is done, skip or undo. Whoever calls this tells the others. */
    mark: (id, what) => setStep(id, what),
    /** The step that one step back opens again, { id, title }: the one ticked last, or the last one that stands before this one. */
    before() {
      const p = where();
      const at = p.steps.findIndex((x) => x.step.id === standsAt(p));
      const x = p.steps.slice(0, at < 0 ? p.steps.length : at).findLast((y) => !y.open)?.step;
      return lastStep(p) ?? (x ? { id: x.id, title: x.title } : null);
    },
    /** The things of a packing list, as its text has them. */
    pack: (id) => kits.find((k) => k.id === id)?.items ?? [],
    /** A way to earn by its id: what it is called, of which kind it is, and its steps. */
    way: (id) => ways.find((w) => w.id === id) ?? null,
    /** The same as a list to tick off: its short steps with the sentences behind them, or the sentences alone. What their own ship spares them is done. */
    list(id) {
      const [r] = rated(flying(), eyes(), waysNow().filter((w) => w.id === id));
      const { steps } = r ? shortOf(r) : {};
      return steps?.map((s) => ({ ...s, text: s.big, tips: s.how })) ?? (r ? stepsOf(r).map((text, i) => ({ text, done: !!yoursOf(r)?.steps.includes(i + 1) })) : []);
    },
    /** The jobs that are done for good with the last step of a way that comes only once. */
    onceJobs(id) {
      const [r] = rated(flying(), eyes(), waysNow().filter((w) => w.id === id));
      return r?.once ? jobsOf(r.way).filter((m) => m.onceOnly && !hasDone(m)).map((m) => m.uuid) : [];
    },
    /** SCU, null when no list says it. */
    holdOf: (e) => factsOf(e).hold,
    withShip, noteShip, asSaid,
    /** The modules a ship takes, as { id, name, cargo }, and the id of the one that is in it. Both null for a ship that takes none, and `module` until somebody says it. */
    modulesOf(id) { const e = shipBy(id); const base = bare(e); return { modules: base?.modules ?? null, module: e?.moduleOf ? e.id : (base?.modules && ctx.book.get().modules[base.id]) || null }; },
    summary,
  };

  // --- Ways to earn ---
  const slimCheck = ({ id, text, why }) => ({ id, text, why });
  /** The player, all ways and those to list. What was picked on the screen stands in for their answers. */
  function asPicked(o, see) {
    const { kind, openOnly } = options(o);
    const picked = Object.fromEntries(Object.entries(answersFrom(o)).filter(([k, v]) => v !== null && ['money', 'minutes', 'crew', 'risk'].includes(k)));
    const me = flying({ ...player(), ...picked });
    const all = rated(me, see);
    // How long they usually play only moves long work down. Picked as a filter it leaves it out.
    const kinds = [kind].flat().filter((k) => typeof k === 'string' && k);
    return { me, all, list: pickWays(all, { kind: kinds.length ? kinds : null, minutes: picked.minutes, risk: me.risk, openOnly: openOnly === true }) };
  }
  const flownTo = (to) => wayWords(ctx.shop.flight(to));
  const whereIs = (o) => (o.flight?.here ? `${bought(o).split(', ').slice(0, -1).map((x) => `${x}, `).join('')}here in ${at(o)}` : [bought(o), wayWords(o.flight)].filter(Boolean).join(', '));
  /** The sentences of a way that are about getting a ship, if they have one that can do it, and what to say instead. */
  const yoursOf = ({ way: w, mine }) => (mine && aboutShip[w.id]?.length ? { steps: aboutShip[w.id], text: `Your ${mine} can do it` } : null);
  /** The sentences of a way. Whoever has a ship that carries the vehicle reads about that one and not of another to rent. */
  const stepsOf = ({ way: w, carries }) => (carries && aboutCargo[w.id] ? w.steps.map((text, i) => aboutCargo[w.id][i + 1]?.replace('{ship}', carries) ?? text) : w.steps);
  /** Where each step sends the player, if it names a place that the lists know. */
  function placesIn(steps) {
    const all = [...ctx.m.places].sort((a, b) => b.name.length - a.name.length);
    const find = (text) => all.map((p) => ({ p, at: text.search(new RegExp(`(?<![\\w-])${p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`)) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at)[0]?.p; // the first one that is named, of two at one spot the longer name
    return steps.map((text) => { const p = find(text); return p ? { place: p.name, system: p.system } : null; });
  }
  /** The jobs of a way, and those its steps send to by their title: they have no say in what the way pays. */
  function jobsNamed(w) {
    const own = jobsOf(w);
    const from1 = new Set(own.map(giverOf));
    const said = w.steps.flatMap((text) => [...text.matchAll(/"([^"]+)"/g)].flatMap(([, title]) => titled.get(title) ?? []));
    return [...new Set([...own, ...(own.length ? said.filter((m) => from1.has(giverOf(m))) : [])])];
  }
  /** The short form of a way, for those that have one: its steps, what one round is, and the word nobody can guess. */
  function shortOf({ way: w, need, mine, carries }) {
    const way = inShort[w.id];
    if (!way) return { steps: null, line: null, round: null };
    const [get] = need.things;
    const bound = (action) => (ctx.m.raw.gameKeys ?? []).find((k) => k.action === action && !k.device)?.keys ?? null;
    const steps = shortSteps(way, stepsOf({ way: w, carries }), {
      names, bound, own: mine, trip: flownTo, at: get ? whereIs(get) : null, get: get && { place: get.place, system: get.system, buy: { id: get.id, ...(get.how === 'rent' ? { rent: true } : { count: 1 }) } },
    });
    const have = ctx.book.get().have ?? []; // null as long as nobody ticked anything
    if (get?.how === 'buy' && need.things.every((t) => have.includes(t.id))) steps[0].done = true; // all of it is ticked in a packing list
    return { steps, line: way.line, round: way.round };
  }
  function coachWays(o) {
    const { all, list } = asPicked(o);
    return { ...list, rows: list.rows.map((r) => ({ ...r, ...shortOf(all.find((x) => x.id === r.id)) })) };
  }
  function coachWay(id, o) {
    const see = eyes();
    const { me, all, list } = asPicked(o, see);
    const r = all.find((x) => x.id === id);
    if (!r) return null;
    const { way: w } = r;
    const digs = [w.needs.ship === 'mining' && 'refinery', w.needs.shipNames.some((name) => shipOf(name)?.ground) && 'vehicle']; // gems are sold as they are
    const steps = stepsOf(r);
    const when = ['always', ...(CHECKS[w.kind] ?? []), ...digs].filter((x) => x !== 'fight on foot' || w.risk > CALM);
    const rows = jobRows(jobsNamed(w).map(see));
    const { steps: short, ...more } = shortOf(r);
    return {
      ...wayRow(r, list.rows.some((x) => x.id === id && x.best)), ...more, short, riskWhy: w.riskWhy, steps, places: placesIn(steps), yours: yoursOf(r), mistakes: w.mistakes, next: w.next,
      opens: w.opens.flatMap((x) => { const other = ways.find((y) => y.id === x); return other ? [{ id: other.id, name: other.name, kind: other.kind }] : []; }), gear: w.needs.gear.map(gearRow),
      ships: w.needs.shipNames.map((name) => { const s = shipOf(name); return { name, id: s?.id ?? null, rent: s?.rent ?? null, buy: s?.buy ?? null, mine: !!s && s.id === me.shipId }; }),
      jobs: rows.slice(0, MOST), jobsMore: Math.max(0, rows.length - MOST),
      checks: checks.filter((c) => when.includes(c.when) && (c.id !== RENTAL || r.dayRent > 0)).map(slimCheck), live: [tradeNow(w, me), oreNow(w), scrapNow(w), jobsNow(w, see)].filter(Boolean), go: w.go, sources: w.sources,
    };
  }

  // --- What today's data says about a way. Nothing if it doesn't have it. ---
  /** The age of a report, never rounded up, as the pages write it in a sentence. What is over 60 days old gives no answer, so there are no months here. */
  function aged(time) {
    const t = Math.max(MIN, ctx.now() - time);
    const [n, unit] = t < HOUR ? [Math.floor(t / MIN), 'min'] : t < DAY ? [Math.floor(t / HOUR), 'hour'] : [Math.floor(t / DAY), 'day'];
    return `${n} ${unit}${n === 1 || unit === 'min' ? '' : 's'} old`;
  }
  /** Where to sell, by the one rule, and as the guide has it while it is on. */
  const soldAt = (e) => ctx.shop.answers(e, ['best'])[0][0]?.offer ?? null;
  /** The run that the page about trade runs names for this ship and this money. If it isn't enough yet, what the texts count on stands in for it. */
  function tradeNow(w, me) {
    if (w.kind !== 'trading') return null;
    const { own, rent, buy, named, price, rest } = costOf(w.needs, me, shipOf, gearOf, ownsOf);
    const ship = own ? me.ship : rent ?? buy ?? named.find((x) => x.cargo > 0);
    const left = (me.money ?? 0) - (own ? 0 : price);
    const { best: r, with: by } = ctx.runs({ shipId: ship?.id, money: left > 0 && (own || left >= rest) ? left : rest, system: ctx.settings.get().system || SAFE });
    return r && { text: `The best run inside ${by.system} right now with ${num(by.scu)} SCU and ${num(by.spend)} aUEC: buy ${r.name} at ${at(r.from)}, sell it at ${at(r.to)}, and keep ${num(r.profit)} aUEC. The older of the two prices is ${aged(r.oldest)}.`, go: { screen: 'trade', params: {} } };
  }
  function oreNow(w) {
    if (w.kind !== 'mining') return null;
    const diggers = w.needs.shipNames.map(shipOf).filter((s) => s?.ore > 0); // a ship that only carries the vehicle has no room for ore
    const [method, how] = !diggers.length ? ['By hand', 'by hand'] : diggers.every((s) => s.ground) ? ['ROC or vehicle', 'with a vehicle'] : ['Ship', 'with a ship'];
    const list = ctx.m.ores.filter((o) => o.methods.includes(method)).map((o) => ({ o, to: soldAt(ctx.m.catalog.byId.get(o.entryId)) })).filter((x) => x.to);
    const [top] = list.sort((a, b) => b.to.price - a.to.price || a.o.name.localeCompare(b.o.name)); // the order of the page about ores
    if (!top) return null;
    const { o, to } = top;
    return { text: `${o.refinedName ?? o.name} pays best of what you can mine ${how}: ${num(to.price)} aUEC for 1 SCU at ${at(to)}${o.refinedId ? ' once it is refined' : ''}, ${aged(to.updatedAt)}.`, go: { screen: 'mining', params: { tab: 'ores', id: o.key } } };
  }
  function scrapNow(w) {
    const e = w.kind === 'salvage' ? ctx.m.catalog.find('commodity', SCRAP) : null;
    const to = e && soldAt(e);
    return to && { text: `What you scrape off a hull, ${SCRAP}, sells best at ${at(to)}: ${num(to.price)} aUEC for 1 SCU, ${aged(to.updatedAt)}.`, go: { screen: 'search', params: { id: e.id } } };
  }
  /** What some jobs pay, as far as it is known. Each of them comes with its versions. */
  function payOfAll(jobs) {
    const pay = payOfJobs(jobs.flat());
    if (!pay) return '';
    const known = jobs.filter((versions) => payOfJobs(versions)).length;
    const who = known < jobs.length ? `The pay is known for ${known === 1 ? 'one' : num(known)} of them:` : jobs.length === 1 ? 'It pays' : 'They pay';
    return `${who} ${pay.about ? 'about ' : ''}${pay.low === pay.high ? num(pay.low) : `${num(pay.low)} to ${num(pay.high)}`} aUEC.`;
  }
  /**
   * How many of the jobs the text points to are open. Without a link it is the ones of the people whose rank it takes, or of the type that goes with such work.
   * Jobs that a text names are listed one by one instead. Versions of a job count once.
   */
  function jobsNow(w, see) {
    if (jobsOf(w).length) return null;
    const link = w.go?.screen === 'missions' ? w.go.params : w.needs.rank ? { q: w.needs.rank.with } : JOBS[w.kind] ? { type: JOBS[w.kind] } : null;
    if (!link) return null;
    const { q = '', type = '' } = link;
    const all = [...Map.groupBy(jobsAt(link).map(see), ({ m }) => [titleFor(m), giverOf(m)].join('|')).values()];
    if (!all.length) return null;
    const open = all.map((versions) => versions.filter(canTake).map(({ m }) => m)).filter((versions) => versions.length);
    const asks = all.filter((versions) => !versions.some(canTake) && versions.some((j) => j.can === 'ask')).length;
    const { ask, miss } = standOf(all.flat());
    if (!open.length && !ask && !miss) return null; // the player did them all
    const one = all.length === 1;
    const them = `${type ? `${type.toLowerCase()} ` : ''}job${one ? '' : 's'}${q ? ` that fit${one ? 's' : ''} "${q}"` : ''}`;
    const some = (n) => (n < all.length ? `${num(n)} of ${num(all.length)}` : one ? 'The one' : n === 2 ? 'Both' : `All ${num(n)}`);
    const text = open.length ? [`${some(open.length)} ${them} ${open.length === 1 ? 'is' : 'are'} open to you now.`, payOfAll(open), asks > 0 && `For ${asks === 1 ? 'one' : num(asks)} more there is something to check first.`]
      : ask ? [`${some(asks)} ${them} ${asks === 1 ? 'has' : 'have'} something to check first: ${ask}.`]
        : [`${one ? `The one ${them} is not` : `None of the ${num(all.length)} ${them} is`} open to you now: ${miss}.`];
    return { text: text.filter(Boolean).join(' '), go: { screen: 'missions', params: link } };
  }

  // --- What to get next ---
  /** Ships that open new work, those for what they like first, then the cheapest. The ones that led up to their own ship are behind them, so they come last. `ship`, `key` and `after` are for the advice only. */
  function shipRows(me) {
    const rows = ships.map((s) => {
      const ship = shipOf(s.name);
      const [rent, buy] = [ship?.rent ?? null, ship?.buy ?? null];
      return {
        id: ship?.id ?? s.id, name: s.name, opens: s.opens, why: s.why, kinds: s.kinds, crew: s.crew, rentFirst: s.rentFirst, rent, buy, need: me.money != null && buy && buy.price > me.money ? buy.price - me.money : null,
        canRent: me.money != null && !!rent && rent.price <= me.money, mine: !!ship && ship.id === me.shipId, liked: s.kinds.some((k) => me.likes.includes(k)), sure: s.sure, sources: s.sources, ship, key: s.id, after: s.after,
      };
    });
    const passed = upTo(rows.filter((s) => s.mine).map((s) => s.key), rows);
    return rows.sort((a, b) => a.mine - b.mine || passed.has(a.key) - passed.has(b.key) || b.liked - a.liked || (a.buy?.price ?? Infinity) - (b.buy?.price ?? Infinity) || a.name.localeCompare(b.name));
  }
  /** `first` is the one to look at first, `rental` what to check on a ship that is rented. */
  function coachShips() {
    const me = flying();
    const rows = shipRows(me);
    const rental = checks.find((c) => c.id === RENTAL);
    return { money: me.money, beginner: me.beginner, first: firstShip(rows, me)?.id ?? null, rental: rental ? slimCheck(rental) : null, rows: rows.map(({ ship, key, after, ...row }) => row) };
  }

  /** The first counter of the place that packing() sends them to, if it has more than one thing of the kit. */
  function oneShop(id) {
    const { top = null } = ctx.api.packing(id) ?? {};
    const [first] = top?.shops ?? [];
    return first?.n > 1 ? { shop: first.shop, place: top.place, system: top.system, covers: first.n } : null;
  }
  /**
   * The packing lists of the texts. What can be rented counts with the rent of a day. `bought` is what the kit costs with those things bought instead, if shops sell them.
   * `oneShop` is worked out only when somebody reads it: packing() takes its lists from here.
   */
  function coachKits() {
    const { likes } = saved();
    const liked = (k) => k.kinds.some((x) => likes.includes(x));
    const known = stallsNow();
    return kits.map((k) => {
      const items = k.items.map((i) => ({ ...thing(i.name, i.count, known), count: i.count, why: i.why, must: i.must, instead: i.instead.map((name) => thing(name, i.count, known)) }));
      const must = items.filter((i) => i.must);
      const rented = must.filter((i) => i.rent);
      const sum = (offerOf) => must.reduce((n, i) => n + (offerOf(i)?.price ?? 0) * i.count, 0);
      return {
        id: k.id, name: k.name, for: k.for, kinds: k.kinds, items, total: sum((i) => i.rent ?? i.offer), bought: rented.length && rented.every((i) => i.offer) ? sum((i) => i.offer) : null, rented: rented.map((i) => i.name),
        unpriced: must.filter((i) => !i.offer && !i.rent).map((i) => i.name),
        get oneShop() { return oneShop(k.id); }, note: k.note, sure: k.sure, sources: k.sources,
      };
    }).sort((a, b) => liked(b) - liked(a));
  }

  // --- Help, and a plan ---
  const common = commonIn(help);
  function coachHelp(o) {
    const rows = findHelp(help, options(o)).map(({ id, part, title, short, kind }) => ({ id, part, title, short, kind }));
    return { rows, total: rows.length, common };
  }
  const coachAnswer = (id) => { const row = help.find((r) => r.id === id); return row ? answerFrom(row, help) : null; };
  function coachPlan(time) {
    const me = flying();
    const minutes = answersFrom({ minutes: time }).minutes ?? me.minutes ?? AN_HOUR;
    const { now, then } = where();
    const items = planFor(minutes, { steps: now ? [now, ...then].map((x) => x.step) : [], ways: within(rated({ ...me, minutes }), me.risk) });
    return { minutes, items, spare: minutes - items.reduce((sum, i) => sum + i.minutes, 0) };
  }

  return { api: { coach, coachSet, setModule, coachStep, coachJump, coachMoney, coachPath, coachWays, coachWay, coachShips, coachKits, coachHelp, coachAnswer, coachPlan } };
};
