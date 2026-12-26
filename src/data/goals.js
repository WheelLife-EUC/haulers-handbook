'use strict';
const { norm } = require('./text');
const { short } = require('./worth');
const { counterOf } = require('./travel');

const num = (n) => Math.round(n).toLocaleString('en-US');
const MIN = 60000;

// Executive Hangar clock, from the wiki's Executive Hangars guide: five lights turn from red to green
// 24 minutes apart, then go out 12 minutes apart, then everything is dark for 5 minutes.
const LIGHTS = 5;
const CHARGE = 24 * MIN;
const DRAIN = 12 * MIN;
const DARK = 5 * MIN;
const OPENS = LIGHTS * CHARGE;
const CLOSES = OPENS + LIGHTS * DRAIN;
const CYCLE = CLOSES + DARK;
const isTime = (t) => Number.isFinite(t) && Math.abs(t) <= 8.64e15; // no date is further away. A damaged notebook may say otherwise

/** Where the hangar is in its cycle. `start` is a moment when all five lights had just turned red. */
function hangarClock(start, now = Date.now()) {
  if (!isTime(start)) return null;
  const t = (((now - start) % CYCLE) + CYCLE) % CYCLE;
  const base = { cycleStart: now - t, opensAt: now - t + OPENS + (t >= CLOSES ? CYCLE : 0), closesAt: now - t + CLOSES + (t >= CLOSES ? CYCLE : 0) };
  if (t < OPENS) { const green = Math.floor(t / CHARGE); return { ...base, phase: 'charging', green, red: LIGHTS - green, changesIn: OPENS - t }; }
  if (t < CLOSES) return { ...base, phase: 'open', green: LIGHTS - Math.floor((t - OPENS) / DRAIN), red: 0, changesIn: CLOSES - t };
  return { ...base, phase: 'dark', green: 0, red: 0, changesIn: CYCLE - t };
}

/** The next times it is open, the one that has not shut yet first. */
function nextHangarWindows(start, now = Date.now(), count = 5) {
  if (!isTime(start)) return [];
  const first = Math.floor((now - start - CLOSES) / CYCLE) + 1;
  return Array.from({ length: count }, (_, i) => { const from = start + (first + i) * CYCLE + OPENS; return { from, to: from + CLOSES - OPENS }; });
}

/** Work out the cycle start from what a player just saw the lights do. */
function hangarSync(event, green, now = Date.now()) {
  if (event === 'allRed') return now;
  if (!Number.isInteger(green) || green < 0 || green > LIGHTS) return null;
  if (event === 'turnedGreen') return now - green * CHARGE;
  if (event === 'wentOff') return now - OPENS - (LIGHTS - green) * DRAIN;
  return null;
}

/** Where to go, then which counter: "Orbituary, Bloom, Pyro (Guns)". */
function whereOf(o) {
  const { shop, place, system } = o;
  if (!place) return String(shop ?? '').split(/\s*-\s+/).map((s) => s.trim()).filter(Boolean).join(', ') || 'a shop';
  const { counter, inside } = counterOf(o);
  const at = [short(place), ...place.split(', ').slice(1)].join(', ');
  const counters = [counter, inside].filter(Boolean).join(', ');
  return `${at}${system && !norm(place).includes(norm(system)) ? `, ${system}` : ''}${counters ? ` (${counters})` : ''}`;
}
/** The ways to a thing besides buying it. */
const waysTo = (x) => [
  x.ore && 'mine it. Where it is found stands under Mining and salvage, Ores.',
  x.blueprint && `craft it. You ${x.blueprint.isDefault ? 'have the blueprint from the start' : 'need the blueprint first'}, and its page lists the parts.`,
  x.prizeFor?.length > 0 && `get it from Wikelo for ${x.prizeFor.slice(0, 2).map((t) => `"${t.title}"`).join(' or ')}.`,
].filter(Boolean);
const amount = (x) => (x.scu ? { need: x.scu, unit: 'SCU' } : { need: x.count ?? 1, unit: '' });

/** Turn something on screen into a checklist: a blueprint, a trade, an item, a ship, a job or a rank. The `offer` of a thing is the shop that its own page sends them to. */
function goalFrom(kind, x) {
  if (kind === 'blueprint') {
    const steps = [];
    if (!x.isDefault) steps.push({ text: x.missionCount ? `Unlock the blueprint: ${x.missionCount} job${x.missionCount === 1 ? '' : 's'} can give it` : 'Unlock the blueprint (no job is listed for it)' });
    steps.push(...x.ingredients.map((i) => ({ text: i.name, ...amount(i) })), { text: `Craft it${x.time ? ` (${x.time})` : ''}` });
    return { title: `Craft ${x.name}`, steps, from: { screen: 'blueprints', id: x.uuid } };
  }
  if (kind === 'wikelo') {
    const prize = x.sets ? 'a random prize' : x.gives[0]?.name;
    return {
      title: prize ? `Get ${prize} from Wikelo` : x.title,
      steps: [...x.wants.map((w) => ({ text: w.name, ...amount(w) })), { text: `Hand it all in at a Wikelo Emporium (${x.title})` }],
      from: { screen: 'reputation', tab: 'wikelo', id: x.uuid },
    };
  }
  if (kind === 'entry') {
    const o = x.offer === undefined ? x.buy?.[0] : x.offer;
    const price = o && `${o.old ? 'about ' : ''}${num(o.price)} aUEC`;
    const ways = waysTo(x);
    const [first] = o ? [`Buy it for ${price} in ${whereOf(o)}`] : ways.length ? [ways.shift().replace(/^./, (c) => c.toUpperCase())] : [`${x.lootable ? 'Find it as loot' : 'Find out where to get it'}. No shop is listed.`];
    const tips = [...ways, (o || waysTo(x).length > 0) && x.lootable && 'find it as loot.'].filter(Boolean).map((t) => `Or ${t}`);
    const steps = [o && { text: `Save up ${price}` }, { text: first, ...(tips.length && { tips }) }].filter(Boolean);
    return { title: `Get ${x.name}`, steps, from: { screen: x.kind === 'ship' ? 'ships' : 'search', id: x.id } };
  }
  if (kind === 'mission') {
    const from = x.faction ?? x.giver;
    return { title: x.title, steps: [...(x.first ?? []).map((text) => ({ text })), { text: from ? `Accept it from ${from}` : 'Accept it in your contracts app' }, ...(x.tips ?? []).map((text) => ({ text })), { text: 'Finish the job' }], from: { screen: 'missions', id: x.uuid } };
  }
  if (kind === 'rank') {
    const open = x.jobs.filter((j) => ['yes', 'likely', null, undefined].includes(j.can));
    const ways = open.length ? open : x.jobs.filter((j) => j.can !== 'no');
    const tips = [...new Set(ways.map((j) => `${j.title}: ${num(j.gain)} points, ${j.runs == null ? 'but it comes only once' : j.runs === 1 ? 'about 1 job' : `about ${num(j.runs)} jobs if you only do this`}`))].slice(0, 4); // jobs of one title can differ in what they pay
    return { title: `Reach ${x.next.name} with ${x.faction}`, steps: [{ text: `${x.label} points`, need: x.next.min, have: x.rep, unit: 'points', tips, ...(x.id && { rank: { id: x.id, name: x.next.name } }) }], from: { screen: 'reputation', ...(x.id ? { id: x.id } : { q: x.faction }) } };
  }
  throw new Error(`No goal can be made from "${kind}"`);
}

const WORDS = 4; // in fewer than that nobody can say what to do
/** The text of a step as a headline: up to its first full stop or colon after at least four words. */
function headOf(text) {
  const whole = String(text ?? '').trim();
  const bare = whole.replace(/"[^"]*"|“[^”]*”/g, (name) => name.replace(/[.:]/g, '-')); // jobs have names such as "New Defense Contract: (target) Elimination"
  const end = [...bare.matchAll(/[.:](?=\s|$)/g)].find((m) => bare.slice(0, m.index).split(/\s+/).length >= WORDS);
  return (end ? whole.slice(0, end.index) : whole).replace(/\.$/, '');
}

/** A step for a rank in the words of today. What an older helper kept in the notebook says "rep" and "run". */
const inPoints = (text) => text.replace(/ rep(?=,|$)/, ' points').replace(/ about 1 run if you only do this$/, ' about 1 job').replace(/ runs(?= if you only do this$)/, ' jobs');
const inWords = (s) => (s.unit === 'rep' ? { ...s, unit: 'points', text: inPoints(s.text), ...(s.tips && { tips: s.tips.map(inPoints) }) } : s);
/**
 * How far along a goal is: each step with `done` and `head`, `next` as the one to do now, and whether the player has begun it. `ticks` are those of a built-in goal; their own keep `done` in the step.
 * `started` is when they said they would do it and `touched` when something last happened in it. Started at 0 is put back: that counts until something happens again.
 * A step that asks for a rank follows the player's standing. `ladder(rank)` gives { id, need, have }: where that rank starts today, and what they have, or null
 * if nobody knows. Then the tick counts. A step with `more` asks for more than the rank, so it shows how far they are and is ticked by hand.
 */
function standOf(goal, { ticks = null, ladder = () => null, started = null, touched = null } = {}) {
  const steps = goal.steps.map(inWords).map(({ head, ...rest }) => {
    const s = { ...rest, head: head ?? headOf(rest.text) };
    const done = ticks ? ticks.includes(s.id) : !!s.done;
    const l = s.rank ? ladder(s.rank) : null;
    if (!l) return { ...s, done };
    if (l.have == null) return { ...s, need: l.need, ladder: l.id, done };
    return { ...s, need: l.need, ladder: l.id, have: Math.min(Math.max(l.have, 0), l.need), follows: true, done: s.more ? done : l.have >= l.need };
  });
  const open = steps.filter((s) => !s.done);
  const back = started === 0 && !touched;
  return { ...goal, steps, next: open.find((s) => !s.optional) ?? open[0] ?? null, begun: !ticks || started > 0 || (!back && goal.steps.some((s) => ticks.includes(s.id))), started: started || null, touched: touched || null };
}

module.exports = { goalFrom, headOf, standOf, hangarClock, nextHangarWindows, hangarSync };
