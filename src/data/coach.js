'use strict';
const { norm } = require('./text');
const { question } = require('./search');
const rule = require('./worth');
const { titleFor, earnings, canTake, comesOnce, CAN } = require('./missions');
const { counterOf } = require('./travel');

// The thinking behind "Guide me": where the player is, what pays, what to get next, what to do with an evening.
// The answers, the texts and the world are handed in and nothing here is changed or saved, so every part can be tried on its own.

const HOUR = 3600000;
const LEVELS = [{ id: 'new', name: "I've just started" }, { id: 'flying', name: 'I can fly and land' }, { id: 'earning', name: "I've done some jobs" }, { id: 'settled', name: 'I know my way around' }];
const KINDS = [
  { id: 'hauling', name: 'Hauling cargo' }, { id: 'trading', name: 'Buying low, selling high' }, { id: 'mining', name: 'Mining' }, { id: 'salvage', name: 'Taking wrecks apart' }, { id: 'on foot', name: 'Jobs on foot' },
  { id: 'ship combat', name: 'Fighting in a ship' }, { id: 'looting', name: 'Looking for loot' }, { id: 'rescue', name: 'Rescuing people' }, { id: 'crafting', name: 'Building things' },
];
const CREWS = ['alone', 'friends', 'either'];
const RISKS = ['Very safe', 'Mostly safe', 'Some risk', 'Dangerous', 'Very dangerous'];

const num = (n) => Math.round(n).toLocaleString('en-US');
const plural = (n, one) => `${num(n)} ${one}${Math.round(n) === 1 ? '' : 's'}`;
const sentence = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const fun = (kind) => (KINDS.find((k) => k.id === kind)?.name ?? kind).toLowerCase();

// --- What the player told us ---
const samePlace = (a, b) => norm(a).replace(/ /g, '') === norm(b).replace(/ /g, ''); // "Area18" and "Area 18"
/** A number as players write it, "45,000" included. */
const amount = (v) => { const n = typeof v === 'string' && /^[\d ,]*\d[\d ,]*$/.test(v) ? Number(v.replace(/[ ,]/g, '')) : v; return Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER ? Math.round(n) : undefined; };
const oneOf = (list) => (v) => (list.includes(v) ? v : undefined);
const A_DAY = 1440; // minutes

/** The answers in a patch that make sense. Null takes an answer back; anything else that doesn't fit is left out. */
function answersFrom(patch, { homes = [], hasShip = () => false } = {}) {
  const read = {
    on: oneOf([true, false]), asked: oneOf([true, false]), passed: oneOf([true]), level: oneOf(LEVELS.map((l) => l.id)), home: (v) => homes.find((h) => samePlace(h, v)), shipId: (v) => (v === '' ? null : hasShip(v) ? v : undefined), money: amount,
    minutes: (v) => { const n = amount(v); return n > 0 ? Math.min(n, A_DAY) : undefined; }, crew: oneOf(CREWS), risk: oneOf([1, 2, 3, 4, 5]),
    likes: (v) => { if (!Array.isArray(v)) return undefined; const known = v.filter((x) => KINDS.some((k) => k.id === x)); return known.length || !v.length ? [...new Set(known)] : undefined; },
  };
  const out = {};
  for (const [key, take] of Object.entries(read)) {
    const v = patch?.[key];
    const good = v === null && !['on', 'asked'].includes(key) ? (key === 'likes' ? [] : null) : take(v);
    if (good !== undefined) out[key] = good;
  }
  return out;
}

// --- Where they are on the path ---
const rankOf = (level) => LEVELS.findIndex((l) => l.id === level);
/** The first stage for somebody who knows this much. What comes before it counts as known. */
function startOf(stages, level) {
  if (rankOf(level) < 1 || !stages.some((s) => rankOf(s.level) >= 0)) return 0;
  const i = stages.findIndex((s) => rankOf(s.level) >= rankOf(level));
  return i < 0 ? stages.length : i;
}

/** The path with a mark on every step, the step to do now, and what comes after it. `at` is a step the player stands at; without it that is the first open one. Before `start`, the step they began with, everything counts as known. */
function followPath(stages, { level = null, done = [], skipped = [], at = null, start: began = null } = {}) {
  const start = startOf(stages, level);
  const all = stages.flatMap((stage) => stage.steps.map((step) => step.id));
  const steps = stages.flatMap((stage, i) => stage.steps.map((step) => ({ step, stage, known: i < start || all.indexOf(step.id) < all.indexOf(began), ticked: done.includes(step.id), open: !done.includes(step.id) && !skipped.includes(step.id) })));
  const waiting = steps.filter((x) => x.open && !x.known);
  const now = steps.find((x) => x.step.id === at) ?? waiting[0] ?? null;
  const i = steps.indexOf(now);
  // What was left out on the way comes at the end.
  const then = now ? [...steps.slice(i + 1).filter((x) => x.open), ...waiting.filter((x) => steps.indexOf(x) < i)] : [];
  for (const x of steps) x.state = x === now ? 'now' : x.ticked ? 'done' : x.known ? 'known' : x.open ? 'open' : 'skipped';
  const over = (x) => x.ticked || x.known;
  return {
    steps, now, then, n: i + 1, of: steps.length, done: steps.filter(over).length, finished: steps.length > 0 && !now,
    stages: stages.map((stage, s) => {
      const own = steps.filter((x) => x.stage === stage);
      const known = s < start || (own.length > 0 && own.every((x) => x.known));
      const left = own.filter((x) => x.open && (known || !x.known)).length;
      return { id: stage.id, name: stage.name, goal: stage.goal, done: own.filter(over).length, of: own.length, state: own.includes(now) ? 'now' : known || !left ? 'done' : 'later', known, left, ticked: own.some((x) => x.ticked) };
    }),
  };
}

/** What the game shows when a step is done, and the steps that end with it. */
const SIGNS = { seat: ['walk-to-hangars', 'call-ship', 'find-hangar', 'board-ship'], takeoff: ['take-off'], jump: ['climb-away', 'first-jump'], landed: ['land'] };
const signOf = (id) => Object.keys(SIGNS).find((sign) => SIGNS[sign].includes(id)) ?? null;

/** Every place the path gives directions from. */
const homesIn = (stages) => stages.flatMap((s) => s.steps.flatMap((x) => Object.keys(x.where ?? {}))).filter((name, i, all) => all.findIndex((x) => samePlace(x, name)) === i);

/** The step as the screen shows it, with the way from where this player starts. `goOf` says where its button leads for them. */
function stepNow({ now, n, of }, { home, homes, help, goOf = (s) => s.go }) {
  if (!now) return null;
  const { step: s, stage } = now;
  const ways = s.where ? Object.fromEntries(Object.entries(s.where).map(([name, text]) => [homes.find((h) => samePlace(h, name)) ?? name, text])) : null;
  return { id: s.id, stage: stage.id, stageName: stage.name, n, of, title: s.title, why: s.why, how: s.how, keys: s.keys, way: ways?.[home] ?? null, ways, from: ways ? home : null, done: s.done, minutes: s.minutes, tip: s.tip, fixes: titled(s.fixes ?? [], help), go: goOf(s), sign: signOf(s.id), sources: s.sources, sure: s.sure };
}

// --- The money log ---
const SESSION = 3 * HOUR; // after this long without a number typed in a new session starts
const ENOUGH = HOUR / 3; // a shorter session says nothing about pay per hour

/**
 * What the amounts say about this session: the difference to its start, and that per hour. The first amount the game told after connecting starts one, and as long as it tells, no news means that nothing changed.
 * So its last amount is as true at `until`, when the game was last heard, as when it came, and the time up to there counts for the pay per hour.
 */
function moneyLog(list, until = 0) {
  const last = list.at(-1);
  if (!last) return null;
  let i = list.length - 1;
  while (i > 0 && !list[i].start && (list[i].told || list[i].at - list[i - 1].at < SESSION)) i--;
  const since = list[i].at;
  const at = last.told ? Math.max(last.at, until) : last.at;
  const gained = i < list.length - 1 ? last.money - list[i].money : null;
  return { money: last.money, at, gained, perHour: gained > 0 && at - since >= ENOUGH ? Math.round((gained / (at - since)) * HOUR) : null, since, list: list.map((x) => ({ ...x })) };
}
/** The most the player ever had. One amount from the game stands for all that came minutes before it. */
const mostOf = (log) => Math.max(0, ...log.map((x) => Math.max(x.money, Number(x.most) || 0)));

// --- Milestones ---
const SUMS = [100000, 500000, 1000000, 5000000, 10000000];

/** Everything worth remembering, and how far along each is: `have` of `of`, null as long as there is nothing to count. `next` is its name while it still lies ahead. A sum counts as reached by the list of amounts alone: that has the times. */
function milestones({ stages, log, owned, goals, ranks, money = log.at(-1)?.money ?? 0 }) {
  const most = mostOf(log);
  const nearest = (list, share) => list.reduce((a, b) => (!a || share(b) > share(a) ? b : a), null);
  const goal = nearest(goals, (g) => g.done / g.total);
  const rank = nearest(ranks, (r) => r.have / r.need);
  const far = (have, of) => ({ have, of, share: have / of });
  return [
    ...stages.map((s) => ({ id: `stage-${s.id}`, name: `Finished "${s.name}"`, next: `Finish "${s.name}"`, reached: !s.known && !s.left && s.ticked, ...far(s.of - s.left, s.of), ...(s.known && { share: 1 }), left: plural(s.left, 'step') })),
    ...SUMS.map((n) => ({ id: `money-${n}`, name: `Your first ${num(n)} aUEC`, reached: most >= n, ...far(money, n), left: `${num(n - money)} aUEC` })),
    ...[[1, 'Your first blueprint'], [10, 'Ten blueprints']].map(([n, name]) => ({ id: `blueprint-${n}`, name, reached: owned >= n, ...far(owned, n), left: plural(n - owned, 'blueprint') })),
    { id: 'goal', name: 'Your first finished goal', reached: !!goal && goal.done === goal.total, ...(goal ? far(goal.done, goal.total) : { have: null, of: null, share: 0 }), left: goal ? plural(goal.total - goal.done, 'step') : '1 goal' },
    ...(rank ? [{ id: 'rank', name: 'Your first higher rank', reached: rank.have >= rank.need, ...far(rank.have, rank.need), left: plural(rank.need - rank.have, 'point') }] : []),
  ];
}
/** The one that is closest. If nothing has begun yet, the first in line. */
function nextMilestone(list, reached) {
  const open = list.filter((m) => !m.reached && !reached[m.id] && m.share < 1); // a stage that was skipped or known is over too
  const next = open.reduce((a, b) => (!a || b.share > a.share ? b : a), null);
  return next && { id: next.id, name: next.next ?? next.name, left: next.left, have: next.have, of: next.of };
}

// --- The jobs a way is made of ---
const giverOf = (m) => m.faction ?? m.giver ?? null;

/** What one of these jobs brings, from the least to the most. Null if none of them says. */
function payOfJobs(jobs, patch = null) {
  const known = jobs.map(earnings).filter((e) => e.net > 0);
  if (!known.length) return null;
  const sums = known.map((e) => e.net);
  return { low: Math.min(...sums), high: Math.max(...sums), per: 'round', from: 'jobs', about: known.some((e) => e.about), rough: known.some((e) => e.rough), date: null, patch };
}

/** What is in the way of a job, fit for a sentence. The check puts it for lists, where the name of the job and `who` gives it stand beside it, and where a `rank` that is missing is named by its name alone. */
const inWords = (miss, who = null, rank = null) => (who ? miss.replace(/^your rank (?=not known)/, `your rank with ${who} `) : miss)
  .replace(/^(?=after |only )/, 'it comes ').replace(/^(?=takes )/, 'it ').replace(/^/, rank?.name && miss.startsWith(rank.name) ? 'you need ' : '');
/** The least that is missing for one of these jobs: the fewest things, and of those the shortest to say. `rank` is the ladder, if it is a rank that is in the way. */
function leastMissing(jobs) {
  const things = (j) => j.checks.filter((c) => c.state === 'no' || c.state === 'ask');
  const [j] = jobs.filter((x) => x.miss).sort((a, b) => things(a).length - things(b).length || a.miss.length - b.miss.length);
  return j ? { text: inWords(j.miss, giverOf(j.m), j.missRank), rank: things(j)[0]?.rank?.id ?? null } : null;
}
/**
 * How the player stands with some jobs. One they can take is enough. If nobody knows, `ask` is what to check first, and if all are shut, `miss` is what is missing.
 * A job that is over for good says nothing about the others. If all are, `miss` is null when the player did them. `jobs` carry what the check says about each.
 * `over` is true if something is in the way of every one of them that will stay there, such as a rank that is too high. The check then leaves out its "yet". `rank` is the ladder that decides, if one does.
 */
function standOf(jobs) {
  const asks = jobs.filter((j) => j.can === 'ask');
  const over = (j) => j.checks.some((c) => c.kind === 'once' && c.state === 'no');
  const free = jobs.some(canTake);
  const least = free ? null : leastMissing(asks) ?? leastMissing(jobs.filter((j) => !over(j))) ?? (jobs.some((j) => j.did) ? null : leastMissing(jobs));
  const [text, rank] = [least?.text ?? null, least?.rank ?? null];
  if (free || asks.length) return { open: true, ask: text, miss: null, rank, over: false };
  return { open: false, ask: null, miss: text, rank, over: jobs.every((j) => !j.says.endsWith(' yet')) };
}

/** The jobs in lines: what the player can take first, the best paid of it on top. Versions that pay the same are one line, and the one that is open to the player stands for them. */
function jobRows(jobs) {
  const rows = new Map();
  for (const { m, can, miss, did } of jobs) {
    const { net, about, rough } = earnings(m);
    const row = { uuid: m.uuid, title: titleFor(m), from: giverOf(m), pay: net, about, rough, can, miss, did, systems: m.systems, illegal: !!m.illegal, onceOnly: comesOnce(m) };
    const key = [row.title, row.from, net].join('|');
    const old = rows.get(key);
    const best = old && CAN.indexOf(old.can) <= CAN.indexOf(can) ? old : row;
    rows.set(key, { ...best, systems: [...new Set([...(old?.systems ?? []), ...m.systems])] });
  }
  const turn = (r) => (canTake(r) ? 0 : CAN.indexOf(r.can));
  return [...rows.values()].sort((a, b) => turn(a) - turn(b) || (b.pay ?? -1) - (a.pay ?? -1) || a.title.localeCompare(b.title));
}

// --- Ways to earn ---
const SHIPS = { cargo: 'A ship with room for cargo', mining: 'A mining ship', salvage: 'A salvage ship', fighter: 'A ship built for fighting', medical: 'A medical ship', special: 'A ship made for this work' };
const BIGGER = { mining: 'A bigger mining ship', salvage: 'A bigger salvage ship' }; // for somebody who has a small one
const SIZE = { cargo: 'cargo', mining: 'ore', salvage: 'cargo' }; // for these it is also a matter of how much goes in
const SURE = { high: 1, medium: 0.9, low: 0.6 };
const ACCEPTS = 2; // how much risk to count on for somebody who hasn't said
const PLAYS = 60; // and how many minutes a day
const COMING = 'coming'; // as long as there is no list of ships nobody can say what a ship takes
const ONCE = /\b(?:do|done|only) once\b|\bone-time\b/i; // how the texts put it
const OVER = 'You did this already, and it comes only once';

const at = (o) => rule.short(o.place || o.shop);
/** Where to buy or rent it, with the shop: "CenterMass, Area 18". */
const bought = (o) => [o.place && counterOf(o).counter, at(o)].filter(Boolean).join(', ');
const oldNote = (o) => (o.old ? ', an old price' : '');
const rentText = (s) => `The ${s.name} rents for ${num(s.rent.price)} aUEC a day at ${bought(s.rent)}${oldNote(s.rent)}`;
const cheapest = (ships, by) => ships.filter((s) => s[by]).sort((a, b) => a[by].old - b[by].old || a[by].price - b[by].price)[0] ?? null;
const leastOf = (ships, size) => { const sizes = ships.map((s) => s[size]).filter((n) => n > 0); return sizes.length ? Math.min(...sizes) : 0; };

/** Can this ship do the work? Its name settles it. Otherwise what is known about it has to match the ships that are named. */
function suits(need, ship, named = []) {
  if (need === 'none' || need === 'any') return true;
  if (!ship || ship.concept) return false; // nobody can fly a concept
  if (named.some((n) => n.id === ship.id)) return true;
  // A special edition has the name of its ship with something behind it, and often no numbers of its own. For cargo the hold has to do, since some have a smaller one, and a Golem OX doesn't mine.
  const edition = named.some((n) => n.model && ship.model?.startsWith(`${n.model} `));
  if (edition && need !== 'cargo' && (need !== 'mining' || ship.mining)) return true;
  if (need === 'special' || (named.length ? !named.some((n) => n.ground === ship.ground) : ship.ground)) return false;
  const able = { cargo: ship.cargo > 0, mining: ship.ore > 0, fighter: !!(ship.fighter || ship.armed) }[need] ?? !!ship[need];
  return able && (!SIZE[need] || ship[SIZE[need]] >= leastOf(named, SIZE[need]));
}

/** Which ship is missing, how to get at one today, and what that takes together with everything else the work needs. */
function shipText(needs, { named, rent, buy, price, cost }, { money, ship }) {
  const least = leastOf(named, SIZE[needs.ship]);
  const kind = needs.ship === 'mining' && named.length && named.every((s) => s.ground) ? 'A mining vehicle' : (suits(needs.ship, ship) && BIGGER[needs.ship]) || SHIPS[needs.ship];
  const what = needs.ship === 'cargo' && least ? `A ship with room for ${num(least)} SCU` : kind;
  const gap = money != null && cost > money ? `, ${num(cost - money)} more than you have` : '';
  const all = cost > price && !(money >= cost) ? `. In all you need ${num(cost)} aUEC to start${gap}` : '';
  if (rent) return `${what}. ${rentText(rent)}${all || gap}`;
  if (buy) return `${what}. The ${buy.name} costs ${num(price)} aUEC at ${bought(buy.buy)}${oldNote(buy.buy)}${money >= price ? ', and you have that' : all ? '' : gap}. ${needs.rentable === false ? 'Nobody rents it out' : 'No place to rent it is known'}${all}`;
  return `${what}${needs.shipNames.length ? `. No shop price is known for the ${needs.shipNames.join(' or the ')}` : ''}${all}`;
}

const sumOf = (list, by) => list.reduce((n, x) => n + x[by], 0);
const ten = (n) => Math.ceil(n / 10) * 10;
/** One thing to get for some work, and where. */
const thingOf = ({ id, name }, how, { price, place, shop, system, updatedAt, old = false, flight = null }) => ({ id, name, how, price, place: place || shop, shop, system, updatedAt, old, flight });

/**
 * What the ship and the start of some work take. The money in the texts is all of it: the load, the gear, and a ship for a day, or its price where they know of no place to rent one.
 * Whoever has such a ship needs only the `rest`. A vehicle named beside ships is what they carry, and is rented as well. If the gear costs more in the shops the player goes to than the texts have left for it, that counts.
 * A ship comes with the shops the player goes to for it, and with the lowest prices there are anywhere as its `least`: those are what the texts count with. `gearOf` finds the shops for the gear.
 * `ships` and `gear` are what to get, in this order.
 */
function costOf(needs, me, shipOf, gearOf = () => [], ownsOf = () => []) {
  const known = needs.shipNames.map(shipOf).filter(Boolean);
  const flying = known.filter((s) => !s.ground);
  const named = flying.length ? flying : known;
  const carried = (flying.length && known.find((s) => s.ground)) || null;
  const own = suits(needs.ship, me.ship, named);
  const free = ['none', 'any'].includes(needs.ship);
  const [rent, buy] = free ? [null, null] : [needs.rentable === false ? null : cheapest(named, 'rent'), cheapest(named, 'buy')];
  const least = (s, by) => s?.least?.[by] ?? s?.[by]?.price;
  const has = ownsOf(needs.gear); // the texts count with it, whoever has it pays nothing for it
  const wanted = needs.gear.filter((name) => !has.some((x) => x.name === name));
  const left = needs.money - sumOf(has, 'least') - ((needs.rentable ? least(rent, 'rent') : least(buy, 'buy')) ?? least(rent, 'rent') ?? least(buy, 'buy') ?? 0) - (least(carried, 'rent') ?? 0);
  const load = me.ship?.id !== carried?.id ? carried?.rent : null;
  const texts = !free && left < 100 && ((own && !load) || !wanted.length) ? 0 : Math.max(0, left); // the texts round up, so for somebody who has it all, or has only a ship to get, a few aUEC are nothing
  const ships = [load && thingOf(carried, 'rent', load), !own && (rent ? thingOf(rent, 'rent', rent.rent) : buy && thingOf(buy, 'buy', buy.buy))].filter(Boolean);
  const gear = texts && wanted.length ? gearOf(wanted, ships.at(-1) ?? null) : [];
  const price = (rent?.rent ?? buy?.buy)?.price ?? 0;
  const listed = sumOf(gear, 'price');
  const beside = texts - listed >= (listed ? 100 : 1); // what the texts count beyond the gear. A few aUEC are only their rounding
  const rest = (load?.price ?? 0) + (beside ? texts : listed);
  const all = own ? rest : price + rest;
  return { named, carried, own, rent, buy, price, rest, cost: beside ? ten(all) : all, ships, gear }; // prices of shops are a sum to the last aUEC, what the texts add to them is not
}
/** The same in numbers for a page. The price is that of the first ship to get, or else of all the gear together. `what` is missing: money, ship, rank, job, friend, over, ask if the player can tell, or null. */
function needOf({ ships, gear, cost }, { what = null, rank = null }, short) {
  if (what === COMING) return { what, rank: null, ship: null, how: null, price: null, place: null, system: null, updatedAt: null, flight: null, total: null, short: null, oldest: null, things: [] };
  const things = [...ships, ...gear];
  const [first = null] = things;
  const [ship = null] = ships;
  const oldest = (list) => (list.length ? Math.min(...list.map((x) => x.updatedAt)) : null);
  return {
    what, rank, ship: ship?.name ?? null, how: first?.how ?? null, price: ship ? ship.price : gear.length ? sumOf(gear, 'price') : null, place: first?.place ?? null, system: first?.system ?? null, updatedAt: ship ? ship.updatedAt : oldest(gear), flight: first?.flight ?? null,
    total: cost, short, oldest: oldest(things), things,
  };
}

/** The least and the most to count on. Of a rough sum players have seen from half to double. */
const spanOf = (p) => (p?.rough ? { low: p.low / 2, high: p.high * 2 } : { low: p?.low ?? 0, high: p?.high ?? 0 });
/** How many rounds fit into the time. With a `pause` there is none for that long after some of them: the jobs need a while to come up again. */
function roundsIn(minutes, w, pause) {
  const long = Math.max(w.minutes, 1);
  const left = pause && minutes - pause.after * long;
  return left > 0 ? pause.after + Math.floor(left / (long + pause.minutes)) : minutes / long;
}
/** What an hour brings, at least and at most. A rented ship costs the same for an hour as for a day, so what they play in a day has to pay for it. */
function hourly(w, rent, minutes, pause) {
  if (!w.pays) return { low: 0, high: 0 };
  const { low, high } = spanOf(w.pays);
  const hours = Math.max(minutes ?? PLAYS, w.minutes) / 60;
  const rounds = w.pays.per === 'round' ? roundsIn(hours * 60, w, pause) / hours : 1;
  const net = (n) => Math.max(0, n * rounds - rent / hours);
  return { low: net(low), high: net(high) };
}

function ownText(ship, { named, carried }) {
  if (!carried || ship.id === carried.id) return `Your ${ship.name} can do it`;
  return named.some((n) => n.id === ship.id) ? `Your ${ship.name} carries the ${carried.name}` : `Your ${ship.name} has the room, if the ${carried.name} can drive into it`; // nothing says how wide its door is
}

/** `jobs` says how the player stands with the jobs a way names, or null if it names none. What those ask for is what counts then, and not the rank in the text. `done`: they ticked its whole list. `over`: they did all jobs its link finds that come only once. */
function rateWay(w, me, { shipOf, gearOf, ownsOf, coming = false, rankOf: standing, jobs = () => null, onceOnly = () => false, teaches = () => false, over = () => false, done = () => false, learned = () => false, roundsLeft = () => ({ rounds: Infinity, then: null }), pauseOf = () => null }) {
  const { needs } = w;
  const start = costOf(needs, me, shipOf, gearOf, ownsOf);
  const waits = coming && !['none', 'any'].includes(needs.ship);
  const { own, price, cost } = start;
  const short = !waits && cost > (me.money ?? 0);
  const rank = needs.rank && standing(needs.rank);
  const work = jobs(w);
  const alone = !!w.onOwn && !!work && !work.open; // its jobs are closed to them, but it brings something without one
  const paid = alone ? { ...w, pays: w.ownPays ?? null } : w;
  const liked = me.likes.includes(w.kind);
  const accepts = me.risk ?? ACCEPTS;
  const once = () => ONCE.test(`${w.name} ${w.what}`) || onceOnly(w); // takes a search, so only where it matters

  const lacks = []; // each with what it is, for the page to say what to do about it
  const lack = (what, text, id = null) => lacks.push({ what, text, rank: id });
  if (!waits && !own && (!start.rent || short)) lack(start.rent || (start.buy && short) ? 'money' : 'ship', shipText(needs, start, me));
  if (own && short) lack('money', me.money == null ? `${num(cost)} aUEC to start with` : `${num(cost - me.money)} aUEC more to start with`);
  if (work && !work.open && !alone) lack(work.rank ? 'rank' : 'job', work.miss ? sentence(work.miss) : OVER, work.rank);
  if (!work && needs.rank && !rank?.reached) lack(rank && !rank.known ? 'ask' : 'rank', `You need ${needs.rank.name} with ${needs.rank.with}${!rank ? '' : rank.known ? `, ${plural(rank.left, 'more point')}` : `, ${plural(rank.min, 'point')}. Your standing there isn't known yet`}`, rank?.id);
  if (w.crew === 'friends' && (me.crew ?? 'alone') === 'alone') lack('friend', 'A friend to come along');
  const past = (done(w) || (!work && over(w))) && once();
  if (past && !lacks.some((x) => x.text === OVER)) lack('over', OVER);
  const open = !lacks.length && !waits;
  const ask = open ? work?.ask ?? null : null;
  const ended = !open && (past || (!alone && !!work?.over));

  const rent = open && !own && start.rent ? rentText(start.rent) : null;
  const most = open && cost > me.money / 2; // of what they have
  const check = ask ? ` Something to check first: ${ask}.` : '';
  const first = rent ? ` ${rent}${cost > price ? `, and in all it takes ${num(cost)} aUEC to start` : ''}.` : most ? ` It takes ${num(cost)} aUEC to start.` : '';
  const fits = [
    rent, own && !['none', 'any'].includes(needs.ship) && ownText(me.ship, start), liked && `You like ${fun(w.kind)}`, open && !cost && 'Needs no money', open && cost > (rent ? price : 0) && `You have the ${num(cost)} aUEC it takes to start`,
    alone && 'Goes without a job too: you sell what you get', me.minutes >= w.minutes && 'Fits into the time you have', needs.rank && rank?.reached && !rank.lowest && `You have the rank ${needs.rank.name}`,
  ].filter(Boolean);
  const lesson = open && once() && (!paid.pays || teaches(w)); // what comes once and pays nothing is there to learn from
  // Whoever has never flown is told only what takes no flying, and nobody else is sent to the lessons.
  const advised = open && (me.beginner ? needs.ship === 'none' && !(lesson && learned(w)) : !lesson);
  const dayRent = own ? 0 : start.rent?.rent.price ?? 0;
  const pause = alone ? null : pauseOf(w);
  const pay = hourly(paid, dayRent, me.minutes, pause);
  // Good pay counts for less when it is more dangerous than they like, takes longer than they have or most of their money, leaves friends out, may not be open to them, or nobody is sure of it.
  const less = [0.5 ** Math.max(0, w.risk - accepts), me.minutes && w.minutes > me.minutes ? 0.5 : 1, most ? 0.5 : 1, me.crew === 'friends' && w.crew === 'alone' ? 0.5 : 1, ask ? 0.5 : 1, SURE[w.sure] ?? 1];
  const hour = (n) => Math.round(n / 100) * 100;
  const theirs = start.carried ? me.ship?.id === start.carried.id : own && !['none', 'any'].includes(needs.ship);
  return {
    way: paid, mine: theirs ? me.ship.name : null, carries: own && start.carried && !theirs ? me.ship.name : null, hour: paid.pays && !waits ? { low: hour(pay.low), high: hour(pay.high) } : null, id: w.id, name: w.name, kind: w.kind, minutes: w.minutes, safer: me.risk == null && w.risk <= accepts, open, over: ended, advised, lesson, liked, calm: w.risk <= accepts, free: !cost, dayRent, rentId: rent && start.rent.id, first: `${check}${first}${most ? ' That is most of what you have.' : ''}`,
    fits, missing: waits ? [] : lacks.map((x) => x.text), ask, need: needOf(start, ended ? { what: 'over' } : waits ? { what: COMING } : lacks[0] ?? (ask ? { what: 'ask', rank: work.rank } : {}), short ? (me.money == null ? null : cost - me.money) : 0), pay, pause, worth: less.reduce((n, x) => n * x, pay.low), get once() { return once(); }, get times() { return once() ? 1 : alone ? Infinity : Math.min(roundsLeft(w).rounds, pause?.after ?? Infinity); }, get then() { return once() || alone ? null : roundsLeft(w).then; },
  };
}

/** Every way with what speaks for it and what is missing, the most useful first. */
function rateWays(ways, me, world) {
  return ways.map((w) => rateWay(w, me, world)).sort((a, b) => b.open - a.open || a.over - b.over || b.advised - a.advised || b.liked - a.liked || b.calm - a.calm || b.worth - a.worth || a.way.risk - b.way.risk || a.minutes - b.minutes || a.name.localeCompare(b.name));
}

const wayRow = ({ way: w, open, over, fits, missing, ask, need, once, hour }, best = false) => ({ id: w.id, name: w.name, kind: w.kind, what: w.what, crew: w.crew, minutes: w.minutes, risk: w.risk, riskName: RISKS[w.risk - 1] ?? '', pays: w.pays, hour, open, over, best, fits, missing, ask, need, once, sure: w.sure });
/** The work that is no more dangerous than they accept. As little danger as possible is a wish: if nothing that safe is worth advising, the least dangerous work is let through. */
function within(rated, risk) {
  const safe = rated.filter((r) => !risk || r.way.risk <= risk);
  if (risk !== 1 || safe.some((r) => r.advised)) return safe;
  const least = Math.min(...rated.filter((r) => r.advised).map((r) => r.way.risk));
  return least < Infinity ? rated.filter((r) => r.way.risk <= least) : safe;
}
/** The ways that pass the filters, the best one to start now marked. `kind` is one or a list. `answer` is the way to put on top: the best one, or with nothing open the one that takes the least money. */
function pickWays(rated, { kind = null, minutes = null, risk = null, openOnly = false } = {}) {
  const fit = within(rated.filter(({ way: w }) => (!kind || [kind].flat().includes(w.kind)) && (!minutes || w.minutes <= minutes)), risk);
  const open = fit.filter((r) => r.open);
  const best = open.find((r) => r.advised);
  const near = (r) => (r.need.what === 'money' ? 0 : r.need.what === COMING ? 2 : 1);
  const [least] = fit.filter((r) => !r.open && !r.over).sort((a, b) => near(a) - near(b) || a.need.total - b.need.total);
  return { rows: (openOnly ? open : fit).map((r) => wayRow(r, r === best)), total: rated.length, openCount: open.length, answer: (best ?? open[0] ?? least)?.id ?? null };
}

// --- The short steps ---
const SAID = { 'Left Mouse': ['left mouse button', 'left button'], 'Right Mouse': ['right mouse button', 'right button'], 'Mouse Wheel': ['mouse wheel', 'mouse wheel'] }; // in a sentence, and in a few words
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * The steps of a way in a few words, each with a drawing and the sentences of the long text that stand behind it. `way` is its entry in coach/steps.json and `names` the keys that file knows, `bound(action)` the keys
 * the game has for something, `get` the first thing to get with `at` as the way there in words, `own` their ship that needs no renting, and `trip(place)` a flight in words.
 */
function shortSteps(way, sentences, { names, bound, get = null, at = null, own = null, trip }) {
  const keysOf = (k) => bound(names[k].action) ?? names[k].keys;
  const inText = (keys) => keys.map((k) => SAID[k]?.[0] ?? k).join(' + ');
  /** The keys in a text of one step. The left mouse button is what they hold anyway, and what is held for two things in a row is said once. */
  function filled(text) {
    let last = [];
    return text.replace(/\{(\w+)\}/g, (_, k) => {
      const keys = keysOf(k).length > 1 ? keysOf(k).filter((x) => x !== 'Left Mouse') : keysOf(k);
      const again = keys.length > 1 && String(keys.slice(0, -1)) === String(last.slice(0, -1));
      last = keys;
      return (again ? keys.slice(-1) : keys).map((x) => SAID[x]?.[1] ?? x).join(' and ');
    });
  }
  /** Sentences name the keys the game starts out with. */
  function renamed(text, keys) {
    const now = new Map(keys.map((k) => [inText(names[k].keys), inText(keysOf(k))]).filter(([a, b]) => a !== b));
    return now.size ? text.replace(new RegExp(`(?<!\\+ )\\b(?:${[...now.keys()].sort((a, b) => b.length - a.length).map(escaped).join('|')})\\b(?! \\+)`, 'g'), (x) => now.get(x)) : text;
  }
  return way.steps.map(({ draw, way: up = null, big, small = null, to = null, tab = null, keys = [], of, also = [], instead = {}, get: gets = false }) => ({
    draw, way: up, big, small: gets ? (own ? `Your ${own} can do it` : at) : small ? filled(small) : to && trip(to), how: [...of.map((n) => instead[n] ?? sentences[n - 1]), ...also].map((x) => renamed(x, keys)), keys: keys.map((k) => ({ action: names[k].action, keys: keysOf(k).join(' + ') })),
    go: tab ? { screen: 'mine', params: { tab } } : gets ? (get && !own ? { screen: 'way', params: get } : null) : to && { screen: 'way', params: to }, done: gets && !!own,
  }));
}

// --- Advice ---
const POOR = 10000; // aUEC. Less than this neither rents a ship nor stocks one.
const NEAR = 0.6; // this far along, a rank is worth a word
const FEW = 5; // and so is one that takes no more jobs than these
const NEEDS = { hauling: 'cargo', trading: 'cargo', mining: 'mining', salvage: 'salvage', 'ship combat': 'fighter', rescue: 'medical' };
const toWay = (id) => ({ screen: 'coach', params: { tab: 'money', id } });
const toShip = (id) => ({ screen: 'ships', params: { id } });
const onlyOnce = (r) => (r.once ? ' You can do it only once.' : '');
/** Why a plan goes on with something else after some rounds. */
function endsBecause(r, rounds) {
  if (r.once) return '';
  return rounds === r.pause?.after ? ` After that about ${plural(r.pause.minutes, 'minute')} go by before the job comes up again.` : ' After that your rank is too high for these jobs.';
}
/** What to know about the jobs after some rounds: a higher rank can close those in one system and leave the others. */
function laterOn({ then }, rounds) {
  if (!then || rounds <= then.after) return '';
  const where = then.systems.join(' and ');
  return then.after ? ` After ${plural(then.after, 'round')} your rank is too high for all but the ones in ${where}.` : ` With your rank only the ones in ${where} are left.`;
}
/** How long it takes to earn that, from the best to the least the work pays. */
function hoursFor(need, { low, high }) {
  const [least, most] = [Math.round(need / high), Math.round(need / low)];
  if (low && need / low < 1) return 'less than an hour';
  if (!low) return `at least ${plural(Math.max(1, least), 'hour')}`;
  return least < 1 ? `up to ${plural(most, 'hour')}` : `about ${least < most ? `${num(least)} to ` : ''}${plural(most, 'hour')}`;
}

function payText({ pays: p, minutes }) {
  if (!p) return '';
  const much = p.low === p.high ? num(p.low) : `${num(p.low)} to ${num(p.high)}`;
  if (p.from === 'jobs') return ` The game pays ${p.about ? 'about ' : ''}${much} aUEC for one job${p.rough ? ', but players have seen from half to double of that' : ''}.`;
  return ` ${{ 'player reports': 'Players reported', 'official help': 'The official help page names' }[p.from] ?? 'Going by prices it brings'} ${much} aUEC ${p.per === 'round' ? `for a round of about ${plural(minutes, 'minute')}` : 'an hour'}.`;
}

const nearly = (s) => ({ ...s, cargo: s.cargo / 1.5, ore: s.ore / 1.5 }); // two thirds of the room is as good
/** The ships with these keys and all that lead up to them. */
function upTo(keys, ships) {
  const byKey = new Map(ships.map((s) => [s.key, s]));
  const passed = new Set(keys);
  for (const key of passed) for (const before of byKey.get(key)?.after ?? []) passed.add(before); // a set also visits what is added on the way
  return passed;
}
/**
 * Marks the ships that come next. The texts say which one each of them follows: `next` follows the player's own ship, `ready` any ship up to there. Without a ship of theirs in the list it goes from the first ones, which everybody starts with.
 * `uses` is what they would take it for: of the work that needs a ship, the kinds they like, or all of them if they have no favorite. `better` is a step up for that: it is `fresh`, so it does something their own can't, or it comes next and is worth more.
 */
function climb(ships, me) {
  const theirs = ships.filter((s) => s.mine);
  const mine = theirs.map((s) => s.key);
  const own = mine.length ? mine : ships.filter((s) => !s.after.length).map((s) => s.key);
  const passed = upTo(own, ships);
  const built = me.ship && { ...me.ship, armed: false }; // a freighter with good guns can hunt, but a ship built for it is still something new
  const follows = (s, keys) => s.after.some((key) => keys.includes(key));
  return ships.map((s) => {
    const next = (!me.ship || me.ship.starter || mine.length > 0) && follows(s, own);
    const uses = s.kinds.filter((k) => NEEDS[k] && (!me.likes.length || me.likes.includes(k)));
    const fresh = !!s.ship && uses.some((k) => !suits(NEEDS[k], built, [nearly(s.ship)]));
    return { ...s, next, ready: follows(s, [...passed]), uses, fresh, better: fresh || (uses.length > 0 && next && mine.length > 0 && s.buy?.price > (theirs[0].buy?.price ?? 0)) };
  });
}

/** The ship to look at first, of those that can be rented: a step up for what they like, and rather one they are ready for. If there is none, or they have no favorite, it is the one that can do the most. */
function firstShip(ships, me) {
  const up = (likes) => climb(ships, { ...me, likes }).filter((s) => !s.mine && s.rent && s.better);
  const liked = me.likes.length ? up(me.likes) : [];
  const ready = (liked.length ? liked : up([])).filter((s) => s.ready);
  const most = (s) => (liked.length ? 0 : s.kinds.length);
  return (ready.length ? ready : liked).sort((a, b) => most(b) - most(a) || b.canRent - a.canRent || (a.canRent && a.rent.old - b.rent.old) || a.rent.price - b.rent.price)[0] ?? null;
}

/** At most three things worth doing, the most useful first. `ways` are rated, `ships` carry what is known about them and what they follow, `goal` and `rank` are the ones closest to being done. */
function advise({ me, ways, ships, goal, rank }) {
  const out = [];
  const say = (weight, text, why, go, way = null) => out.push({ weight, text, why, go, way });
  const sayWay = (weight, r, why) => say(weight, r.name, `${why}${onlyOnce(r)}${r.first}${payText(r.way)}`, toWay(r.id), r.id);

  const good = ways.filter((r) => r.advised);
  const [best] = good;
  const free = (me.money ?? 0) < POOR ? good.find((r) => r.free) : null;
  if (free) sayWay(100, free, `It needs no money${free.liked ? `, and you like ${fun(free.kind)}` : free.way.needs.ship === 'none' ? ' and no ship' : ' to start with'}.`);
  if (best && best !== free) sayWay(90, best, best.liked ? `You like ${fun(best.kind)}${best.ask ? '' : ', and you can start now'}.` : best.ask ? 'This may suit you best.' : `Of ${best.safer ? 'the safer' : 'all the'} work open to you now, this suits you best.`); // as long as nobody said how much danger is okay, the rest comes after it

  const others = me.beginner ? [] : climb(ships, me).filter((s) => !s.mine && s.ship && s.ready); // first they learn to fly the one they have
  const trial = others.filter((s) => me.likes.length && s.canRent && s.fresh && s.ship.id !== best?.rentId).sort((a, b) => a.rent.old - b.rent.old || a.rent.price - b.rent.price)[0];
  if (trial) {
    const most = trial.rent.price > me.money / 2;
    say(most ? 60 : 80, `Rent the ${trial.name} for a day`, `You like ${fun(trial.uses[0])}. It costs ${num(trial.rent.price)} aUEC a day at ${bought(trial.rent)}${oldNote(trial.rent)}, ${most ? 'which is most of what you have' : 'and you have that'}.`, toShip(trial.id));
  }
  // Without a favorite the one to save up for is the one that can do the most.
  const next = others.filter((s) => s.need > 0 && s !== trial && (s.next || me.likes.length) && s.better).sort((a, b) => b.next - a.next || b.kinds.length - a.kinds.length || a.need - b.need)[0];
  if (next) {
    const lasts = (r) => !r.once && (r.times === Infinity || (r.times * r.minutes / 60) * r.pay.low >= next.need);
    const steady = good.find((r) => r.pay.high > 0 && lasts(r)); // what comes once, or ends before, doesn't pay for a ship
    const pays = steady ? ` At what ${steady === best ? 'your best work' : `"${steady.name}"`} pays, that is ${hoursFor(next.need, steady.pay)}.` : '';
    say(45, `Save up for the ${next.name}`, `It costs ${num(next.buy.price)} aUEC at ${bought(next.buy)}${oldNote(next.buy)}${me.money > 0 ? `, and you are ${num(next.need)} aUEC short` : ''}.${pays}`, toShip(next.id));
  }

  if (goal) say(goal.done / goal.total >= 0.5 ? 70 : 50, `Go on with "${goal.title}"`, `${goal.done} of ${plural(goal.total, 'step')} done. Next: ${goal.next}`, { screen: 'goals', params: { id: goal.id } });
  if (rank && (rank.runs ? rank.runs <= FEW : rank.share >= NEAR)) {
    const what = rank.runs === 1 ? 'One more job makes' : rank.runs ? `${num(rank.runs)} more jobs make` : rank.left === 1 ? 'One more point makes' : `${num(rank.left)} more points make`;
    say(rank.runs === 1 || rank.share >= 0.9 ? 75 : 55, `${what} you ${rank.next} with ${rank.faction}`, `You have ${num(rank.have)} of ${num(rank.need)} points.${rank.job ? ` "${rank.job.title}" gives ${num(rank.job.gain)}.${rank.job.can === 'ask' ? ` Something to check first: ${inWords(rank.job.miss)}.` : ''}` : ''}`, { screen: 'reputation', params: { id: rank.id } });
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, 3).map(({ weight, ...a }) => a);
}

// --- A plan for the time there is ---
const WRAP_UP = 5; // minutes to sell and store

/** The next steps for a third of the time, then whole rounds of the best work that fits, then a moment to sell. Work that ends gets the rounds it has left, and the next best work the rest. What is too short for another round goes to more steps and to other safe work. The steps are the lessons here. `steps` come in order, `ways` rated. */
function planFor(minutes, { steps = [], ways = [] }) {
  const items = [];
  let left = minutes;
  const put = (title, time, why, more = {}) => { left -= time; items.push({ title, minutes: time, why, step: null, way: null, go: null, ...more }); };
  const waiting = [...steps];
  const time = (s) => Math.max(1, s.minutes || 0);
  /** Steps in their order, as long as this many minutes stay free. */
  const learn = (free) => { while (waiting.length && time(waiting[0]) <= left - free) { const s = waiting.shift(); put(s.title, time(s), s.why, { step: s.id, go: s.go }); } };
  learn(minutes - Math.floor(minutes / 3));
  const work = [];
  let gap = false; // the best work goes on for as long as there is time, so what follows only fills the rest
  const roundsOf = (r) => Math.min(r.times, Math.floor((left - WRAP_UP) / r.minutes));
  const paysRent = (r) => !r.dayRent || spanOf(r.way.pays).low * roundsOf(r) * (r.way.pays?.per === 'round' ? 1 : r.minutes / 60) > r.dayRent;
  const best = () => ways.find((r) => r.advised && !r.lesson && !work.includes(r) && r.minutes > 0 && r.minutes + WRAP_UP <= left && (gap ? r.calm && !r.dayRent : paysRent(r)));
  for (let r = best(); r; r = best()) {
    const rounds = roundsOf(r);
    const ended = rounds === r.times;
    const why = gap ? 'It fits into the time that is left.' : !work.length ? (r.ask ? 'The best work, if its jobs are open to you.' : `The best ${r.safer ? 'of the safer ' : ''}work open to you now.`) : r.once || r.pause ? 'The next best work.' : 'The best work you can repeat.';
    work.push(r);
    put(`${r.name}${rounds > 1 ? `, ${rounds} times` : ''}`, rounds * r.minutes, `${why}${onlyOnce(r)}${ended ? endsBecause(r, rounds) : laterOn(r, rounds)}${r.first}${payText(r.way)}`, { way: r.id, go: toWay(r.id) });
    if (!ended) { gap = true; learn(WRAP_UP); }
  }
  if (!work.length) { learn(0); return items; }
  learn(WRAP_UP);
  const flown = work.some((r) => r.way.needs.ship !== 'none');
  put(flown ? 'Sell what you have and put your ship away' : 'Sell what you have and put your things away', WRAP_UP, 'So you can start right away next time.', { go: { screen: 'search', params: {} } });
  return items;
}

// --- Help ---
/** Where each part of the help comes from, and what it calls its title, its short answer and the rest. */
const HELP = [
  { part: 'trouble', from: (c) => c.trouble?.troubles, read: (x) => ({ title: x.say, short: x.now[0], steps: x.now, still: x.still, why: x.why, avoid: x.avoid }) },
  { part: 'howto', from: (c) => c.howto?.answers, read: (x) => ({ title: x.ask, short: x.short, steps: x.steps, keys: x.keys, note: x.note }) },
  { part: 'word', from: (c) => c.words?.words, read: (x) => ({ title: x.word, short: x.means, note: x.matters }) },
  { part: 'friends', from: (c) => c.words?.friends, read: (x) => ({ title: x.title, short: x.how[0], steps: x.how }) },
  { part: 'know', from: (c) => c.words?.know, read: (x) => ({ title: x.title, short: x.text }) },
  { part: 'mistake', from: (c) => c.kits?.mistakes, read: (x) => ({ title: x.wrong, short: x.right, note: x.costs }) },
];
const PARTS = HELP.map((h) => h.part);
const FILLER = new Set('1 a an the i im ive my me you your it its is are am be was do does did dont doesnt didnt how what where when why which who can cant could will wont would should not no to of in on at for from with and or but have has had get got go there this that so if then want need like please help tell show explain mean means won doesn isn don t s'.split(' ')); // "I" reads as 1, see norm
const WEIGHTS = [8, 5, 2, 1]; // title, other names, short answer, steps
const COMMON = 8; // troubles to offer before anybody has asked
const SOME = 10; // answers for a question nothing fits completely
const MANY = 20; // words of a question to look at. Whoever says more has said by then what it is about.

const wordsOf = (texts) => [...new Set(norm([texts].flat(2).join(' ')).split(' ').filter(Boolean))];
/** "Selling" and "sell", "ships" and "ship" are the same to somebody who needs help. */
const stem = (w) => w.replace(/(?<=\w{3})(?:ings?|ers?|ed|es|s|e)$/, '').replace(/(.)\1$/, '$1');
const withStems = (words) => words.map((w) => ({ w, stem: stem(w) }));
/** The words that say what a question is about, or all of them if there are no such words. */
const telling = (words) => { const some = words.filter((w) => !FILLER.has(w)); return withStems(some.length ? some : words); };
/** One letter wrong, missing, too many or swapped with the next, two in a long word. The first letter is hardly ever the wrong one. */
function slip(a, b) {
  const most = a.length < 4 ? 0 : a.length < 8 ? 1 : 2;
  if (!most || a[0] !== b[0] || Math.abs(a.length - b.length) > most) return false;
  const d = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    d.push([i]);
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length] <= most;
}
const like = (word, text, loose) => (text.w === word.w ? 3 : text.w.startsWith(word.w) ? 2 : text.stem === word.stem || (loose && slip(word.w, text.w)) ? 1 : 0);

/** Fixes, answers, words and tips in one list, each with the words it is found by. */
function helpRows(content) {
  const taken = new Set();
  return HELP.flatMap(({ part, from, read }) => (from(content) ?? []).map((x) => {
    const id = taken.has(x.id) ? `${part}-${x.id}` : x.id; // the files are written apart, so two of them may use the same id
    taken.add(id);
    const r = { id, part, kind: x.kind ?? null, steps: [], still: [], keys: [], why: null, avoid: null, note: null, go: x.go ?? null, related: x.related ?? [], sources: x.sources, sure: x.sure, ...read(x) };
    const said = [r.title, ...(x.also ?? [])].map(wordsOf);
    return { ...r, said, names: said.map(telling), found: [r.title, x.also ?? [], r.short, [r.steps, r.still]].map((words) => withStems(wordsOf(words))) };
  }));
}

/** How well a row answers: how many of the words it has, how many of them in its title, and how much of that title they are. Another name is as good as the title if the question says all of it. `same` is how much of the whole question a name has, small words included. */
function match(row, words, asked, loose) {
  const best = (w, list) => Math.max(0, ...list.map((x) => like(w, x, loose)));
  const scores = words.map((w) => Math.max(...row.found.map((list, i) => WEIGHTS[i] * best(w, list))));
  const names = row.names.map((list, i) => { const n = words.filter((w) => best(w, list)).length; return i && n < list.length ? { n: 0, part: 0 } : { n, part: n / Math.max(n, list.length) }; });
  const name = names.reduce((a, b) => (b.n > a.n || (b.n === a.n && b.part > a.part) ? b : a));
  const title = words.filter((w) => best(w, row.found[0])).length;
  const same = Math.max(...row.said.map((list) => asked.filter((w) => list.includes(w)).length / Math.max(asked.length, list.length)));
  const named = row.found.slice(0, 2).some((list) => words.some((w) => best(w, list)));
  return { row, hits: scores.filter(Boolean).length, ...name, title, same, named, score: scores.reduce((a, b) => a + b, 0) };
}

/**
 * Rows that have every word of the question, those with the words in the title first, and where that is even what to do about a problem before how something is done and what a word means. Slips count only when nothing fits without them.
 * If none of them has a word in its title, those that have some of the words follow: two of a whole sentence, or one of two if the title or another name has it.
 */
function findHelp(rows, { q = '', part = '' } = {}) {
  const all = PARTS.includes(part) ? rows.filter((r) => r.part === part) : rows;
  const asked = wordsOf(question(q));
  const words = telling(asked).slice(0, MANY);
  if (!words.length) return all;
  const rank = (loose) => all.map((r) => match(r, words, asked.slice(0, MANY), loose)).filter((m) => m.hits).sort((a, b) => b.hits - a.hits || b.n - a.n || b.part - a.part || b.same - a.same || b.title - a.title || PARTS.indexOf(a.row.part) - PARTS.indexOf(b.row.part) || b.score - a.score);
  const whole = (list) => list.filter((m) => m.hits === words.length);
  const rowsOf = (list) => list.map((m) => m.row);
  const exact = whole(rank(false));
  if (exact.some((m) => m.n)) return rowsOf(exact);
  const near = rank(true);
  const full = exact.length ? exact : whole(near);
  if (full.some((m) => m.n)) return rowsOf(full);
  const some = near.filter((m) => m.hits < words.length && (m.hits > 1 || (words.length === 2 && m.named)));
  return rowsOf([...full, ...some.slice(0, SOME)]);
}

/** The troubles to offer at first: of every kind one, then the second, so that they are not all about one thing. */
function commonIn(rows) {
  const kinds = new Map();
  const turn = (r) => { const n = kinds.get(r.kind) ?? 0; kinds.set(r.kind, n + 1); return n; };
  return rows.filter((r) => r.part === 'trouble').map((r) => ({ r, turn: turn(r) })).sort((a, b) => a.turn - b.turn).slice(0, COMMON).map(({ r }) => ({ id: r.id, title: r.title }));
}

/** Answers by their ids, as the texts name them: `related` of an answer, `fixes` of a step. One that is not there any more is left out. */
const titled = (ids, rows) => ids.flatMap((id) => rows.filter((r) => r.id === id).map(({ title }) => ({ id, title })));
/** `related` is picked by hand: what two titles share, such as "job" or "open", does not say that one helps after the other. */
function answerFrom(row, rows) {
  const { id, part, title, short, steps, still, keys, why, avoid, note, go, sources, sure } = row;
  return { id, part, title, short, steps, still, keys, why, avoid, note, go, sources, sure, related: titled(row.related, rows.filter((r) => r !== row)) };
}

module.exports = {
  LEVELS, KINDS, RISKS, SIGNS, samePlace, answersFrom, followPath, homesIn, stepNow, moneyLog, mostOf, milestones, nextMilestone, payOfJobs, standOf, jobRows, giverOf, suits, thingOf, costOf, rateWays, wayRow, within, pickWays, shortSteps, upTo, firstShip, advise, planFor, helpRows, findHelp, commonIn, answerFrom, num, at, bought,
};
