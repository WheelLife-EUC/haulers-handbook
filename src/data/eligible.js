'use strict';
// Can this player take this job? Every condition the game's own job data holds, against what the player told the helper.
const { titleFor, nameOf, needsOf, earnings, isSolo, canTake } = require('./missions');
const { labelFor, HIDDEN } = require('./rep');

const DECIDES = new Set(['rank', 'rival', 'first', 'once', 'crime', 'cost', 'event', 'prison', 'older', 'off']); // everything else is only good to know
const WORST_CRIME = 5;
const NAMED = 3; // jobs to name before the rest is only counted
const OWN_LADDER = new Set(['FactionReputation', 'Guild']);

const num = (n) => Math.round(n).toLocaleString('en-US');
const points = (n, more = '') => `${num(n)} ${more}point${n === 1 ? '' : 's'}`;
const quoted = (title) => (title.startsWith('"') ? title : `"${title}"`);
const others = (n) => `${n} other${n === 1 ? '' : 's'}`;
/** "X, Y or Z", and "X, Y, Z or 5 others" for a long list. */
const anyOf = (list) => { const said = list.length > NAMED ? [...list.slice(0, NAMED), others(list.length - NAMED)] : list; return said.length > 1 ? `${said.slice(0, -1).join(', ')} or ${said.at(-1)}` : said[0]; };

const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]);
const span = ([a, b]) => (a > 0 && a !== b ? `${num(a)} to ${num(b)}` : num(b));

/** Kit a job can't be done without, going by its kind. A mining job's own name says how the ore has to be dug. */
const SHIPS = [
  { fits: (m) => m.type === 'Salvage', has: 'salvage', text: 'A ship that can salvage' },
  { fits: (m) => /_SMine/.test(m.debug ?? ''), has: 'ore', text: 'A ship that can mine' },
  { fits: (m) => /_FPSMine/.test(m.debug ?? ''), text: 'A multi-tool with a mining attachment' },
  { fits: (m) => /_GVMine/.test(m.debug ?? ''), text: 'A mining vehicle such as the ROC, and a ship that carries it' },
  { fits: (m) => /^(?:\w+_)?Refueling_/.test(m.debug ?? ''), has: 'refuel', text: 'A ship that can refuel others' },
];
const TOOLS = ['heavy-duty tractor beam', 'handheld tractor beam'];
const SYSTEMS = new Set(['Stanton', 'Pyro', 'Nyx']);
const PLACES = 4; // to name before the rest is only counted
const REACH = { all: 'Every hub on Nyx I should have it', some: "Not every hub has it. If yours doesn't, try another one" };
const BOARDS = { guild: 'You take it from a career contract board in a Guild Hall, not in the mobiGlas', local: 'You take it from the notice board of a hub on Nyx I, not in the mobiGlas' };

/** The events of the game, by how the names of their jobs begin in its files. Which of them runs right now, no source says. */
const EVENTS = { CleanAir: 'Alliance Aid', Iasi: 'RSI Discovery Month', ORS: 'Orison Relief', RoX: 'XenoThreat', Luminalia: 'Luminalia' };
function eventOf(m) {
  const debug = String(m.debug ?? '').toLowerCase();
  const prefix = Object.keys(EVENTS).find((x) => debug.startsWith(x.toLowerCase())) ?? null;
  return { prefix, name: prefix ? EVENTS[prefix] : 'Another event' };
}

/** Jobs that start by themselves at one spot. */
const ON_THE_SPOT = [
  { debug: 'SOO2', at: 'Orison', text: 'You get it on the spot, not in the mobiGlas: take the shuttle at Inspiration Station in Orison', mine: 'It starts by itself when you reach the shuttle platform' },
];
const spotOf = (m) => ON_THE_SPOT.find((x) => x.debug === m.debug) ?? null;
const kitOf = (m) => SHIPS.find((s) => s.fits(m)) ?? null;

/**
 * `me` is what is known about the player: { rep: { trackId: number }, all, crime, money, crew: 'alone' | 'friends' | 'either', ship, did: Set of job ids, events: Set of the names of those that run }.
 * A standing that isn't written down is not known, unless `all` says there are no others.
 */
function createCheck({ missions, tracks }) {
  const titleOf = (id) => (missions.has(id) ? titleFor(missions.get(id)) : null);
  const from = (m) => m.faction ?? m.giver ?? null;
  // Many jobs exist in several versions under one name. For the player they are one job.
  // Unless others wait for the one or for the other: then they are two jobs that happen to share a name.
  const names = new Map([...missions.values()].map((m) => [m.uuid, nameOf(m)])); // lists and counts show each name once
  const mates = new Map(); // job -> all that count for the same conditions
  const join = (ids) => { for (const id of ids) mates.set(id, (mates.get(id) ?? new Set()).union(new Set(ids))); };
  for (const m of missions.values()) { for (const g of m.before ?? []) if (!g.older) join(g.any); join(m.ends ?? []); }
  const keys = new Map();
  const byName = Map.groupBy(missions.values(), (m) => names.get(m.uuid));
  for (const [name, list] of byName) {
    const parts = [];
    const partOf = (id) => parts.findIndex((p) => !p.isDisjointFrom(mates.get(id)));
    for (const m of list) if (mates.has(m.uuid) && partOf(m.uuid) < 0) parts.push(mates.get(m.uuid));
    for (const m of list) keys.set(m.uuid, parts.length > 1 ? `${name}|${mates.has(m.uuid) ? partOf(m.uuid) : 0}` : name);
  }
  const versions = Map.groupBy(missions.keys(), (id) => keys.get(id));
  const copiesOf = (id) => versions.get(keys.get(id)) ?? [];
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const ladders = Map.groupBy(tracks, (t) => t.faction);
  const known = (me, id) => (Object.hasOwn(me.rep, id) ? me.rep[id] : me.all ? 0 : null); // null: noted once, but not known any more
  const visible = (m) => (m.reputation ?? []).filter((r) => r.amount > 0 && r.faction && r.scope !== HIDDEN).map((r) => ({ id: `${r.faction}|${r.scope}`, faction: r.faction }));
  let raisers = null; // track -> the jobs that raise it, switched off ones too: they may have done so before
  const raising = (id) => {
    if (!raisers) { raisers = new Map(); for (const m of missions.values()) for (const r of visible(m)) (raisers.get(r.id) ?? raisers.set(r.id, []).get(r.id)).push(m); }
    return raisers.get(id) ?? [];
  };

  /** Would one of these jobs have left a trace that isn't there? Gives the faction that shows it. */
  function neverDone(ids, me) {
    const shown = ids.map((id) => (missions.has(id) ? visible(missions.get(id)).find((r) => known(me, r.id) === 0) : null));
    return ids.length && shown.every(Boolean) ? shown[0].faction : null;
  }
  const gates = new Map();
  /** Is one of these jobs the only way to raise that standing? */
  function isGate(ids, track) {
    const key = `${ids}|${track}`;
    if (!gates.has(key)) { const set = new Set(ids); gates.set(key, raising(track).every((m) => set.has(m.uuid) || (m.before ?? []).some((g) => g.any.length && g.any.every((id) => set.has(id))))); }
    return gates.get(key);
  }
  const mostLikelyDone = (ids, me) => tracks.find((t) => me.rep[t.id] > 0 && raising(t.id).length && isGate(ids, t.id))?.faction ?? null;

  // --- What was done before ---
  const walls = new Map();
  /** The jobs (by key) nobody gets around who does the one with this key. What only some of its versions ask for doesn't count. */
  function behind(key) {
    if (!walls.has(key)) {
      walls.set(key, new Set()); // two that wait for each other end here
      const each = (versions.get(key) ?? []).map((id) => {
        const all = new Set();
        for (const g of missions.get(id).before ?? []) {
          const ways = new Set(g.any.map((x) => keys.get(x)).filter((k) => k !== key));
          const [only] = ways;
          if (g.points || ways.size !== 1 || !only) continue;
          all.add(only);
          for (const k of behind(only)) all.add(k);
        }
        return all;
      });
      walls.set(key, new Set([...(each[0] ?? [])].filter((k) => k !== key && each.every((set) => set.has(k)))));
    }
    return walls.get(key);
  }
  /** Every job somebody has done who says they did `ids`: all versions of each, and what had to be done before it. */
  const doneBy = (ids) => new Set(ids.filter((id) => keys.has(id)).flatMap((id) => [keys.get(id), ...behind(keys.get(id))]).flatMap((key) => versions.get(key) ?? []));
  const passes = new WeakMap(); // set of done jobs -> the conditions that were met for them
  function passed(did) {
    if (!passes.has(did)) passes.set(did, [...Map.groupBy(did, (id) => keys.get(id)).values()].flatMap((ids) => { const [first, ...rest] = ids.map((id) => missions.get(id)?.before ?? []); return (first ?? []).filter((g) => g.count === 1 && g.any.length && rest.every((list) => list.some((x) => `${x.any}` === `${g.any}`))).map((g) => g.any); }));
    return passes.get(did);
  }
  /** Was one of these done for sure, whichever it was? */
  const surely = (ids, me) => { const set = new Set(ids); return passed(me.did).some((any) => any.every((id) => set.has(id))); };
  /** Those of `done` that can't have been done without one of `ids`. */
  const restingOn = (ids, done) => { const gone = new Set(ids.map((id) => keys.get(id))); return done.filter((id) => [...behind(keys.get(id))].some((key) => gone.has(key))); };

  // --- What the game asks for ---
  function trackFor(n, m) {
    const who = n.faction ?? m.faction;
    if (n.scope) return byId.get(`${who}|${n.scope}`) ?? null;
    return ladders.get(who)?.find((t) => t.ranks.some((r) => r.name === n.name && r.min === n.min)) ?? null; // the wiki doesn't say which ladder it means
  }
  /** Which ladder of a company is meant, as a sentence names it. Null where it has only one, and for the one that is its own. */
  const ladderOf = (who, scope) => (scope && !OWN_LADDER.has(scope) && ladders.get(who)?.length > 1 ? labelFor(scope).toLowerCase() : null);
  const withWhom = (who, scope) => { const ladder = ladderOf(who, scope); return who ? ` with ${who}${ladder ? ` in ${ladder}` : ''}` : ''; };
  function rank(n, m, me) {
    const who = n.faction ?? m.faction ?? null;
    const track = trackFor(n, m);
    const id = track?.id ?? (n.scope ? `${who}|${n.scope}` : null);
    const have = track || me.rep[id] != null ? known(me, id) : null; // "no others" says nothing about a ladder the helper doesn't have
    const place = withWhom(who, n.scope);
    /** What the sentences say, in its pieces. `most` is the highest rank that still gets the job, on the line that says so. */
    const pieces = track && n.min != null ? { id: track.id, min: n.min, name: n.name ?? null, faction: who, label: ladderOf(who, n.scope), have, more: have == null ? null : Math.max(0, n.min - have), most: null } : null;
    const line = (state, text, mine, miss, more) => ({ kind: 'rank', state, text: `${text}${place}`, mine, miss, go: track ? { screen: 'reputation', params: { id: track.id } } : ladders.has(who) ? { screen: 'reputation', params: { q: who } } : null, rank: pieces, ...more });
    const unknown = track ? `Your standing there isn't known yet` : "The helper doesn't have this ladder";
    if (n.min == null) return [line('ask', n.name, "How many points that takes isn't known", `takes the rank ${n.name}`, { blind: true })];
    const ranks = track?.ranks ?? [];
    const amount = n.min > 0 ? `, ${points(n.min)}` : '';
    const asks = (state, mine, miss, more) => { const l = line(state, n.name ?? points(n.min), mine, miss, more); return { ...l, text: `${l.text}${n.name ? amount : ''}` }; };
    const lacks = (some) => (n.name ? `${n.name}${place}, ${points(some, 'more ')}` : `${points(some, 'more ')}${place}`); // which rank first: for somebody new the points are one number for everything
    if (n.max != null && n.max < n.min) {
      const most = ranks.find((r) => r.min === n.max)?.name ?? points(n.max);
      const l = line('ask', n.name ?? points(n.min), "The game's data contradicts itself here", "the game's data contradicts itself", { blind: true, rank: pieces && { ...pieces, most } });
      return [{ ...l, text: `${l.text}, but no higher than ${most}` }];
    }
    if (have != null && have < 0) {
      const back = track?.below?.back;
      return [back ? asks('no', `You are below zero there. It climbs back by itself, from the very bottom in about ${back}`, `you are below zero${place}`, { far: true }) : asks('no', 'They are hostile to you', `${who ?? 'the company'} is hostile to you`, { far: true })];
    }
    const next = ranks.find((r) => r.min > (have ?? 0)); // only the next rank up is one step away
    const out = [];
    if (n.min > 0) out.push(have == null ? asks('ask', unknown, `your rank${who === from(m) ? '' : place} not known yet`, { blind: !track }) : have >= n.min ? asks('ok', `You have ${num(have)}`, null) : asks('no', `You have ${num(have)}, so ${num(n.min - have)} more`, lacks(n.min - have), { far: !!next && next.min < n.min }));
    const top = n.max != null && n.max < (ranks.at(-1)?.min ?? 0) ? ranks.find((r) => r.min === n.max) : null;
    if (top && have != null && ranks.filter((r) => r.min <= have).at(-1)?.min > top.min) out.push(line('no', `No higher than ${top.name}`, `You have ${num(have)}, which is past it`, `your rank${place} is too high`, { fix: false, rank: { ...pieces, most: top.name } }));
    else if (top && have == null && !(n.min > 0)) out.push(line('likely', `No higher than ${top.name}`, unknown, null, { rank: { ...pieces, most: top.name } }));
    return out;
  }
  /** Standing inside a certain range shuts the player out. Whether none at all counts as inside is not proven; if it did, nobody could take these jobs. */
  function rival(r, me) {
    const id = `${r.faction}|${r.scope}`;
    const have = known(me, id);
    const start = r.min ?? 0;
    const end = r.max == null ? null : byId.get(id)?.ranks.find((x) => x.min > r.max)?.min ?? null; // a rank goes on until the next one starts
    const inside = have != null && have >= start && (end == null || have < end);
    const state = have == null || (inside && have === 0) ? 'likely' : inside ? 'no' : 'ok';
    const mine = { likely: have == null ? "Your standing there isn't known yet" : 'You have none, so it should be fine', no: `You have ${num(have)}, so they turn you away`, ok: have > 0 ? `You have ${num(have)}` : 'You have none' }[state];
    return { kind: 'rival', state, text: start > 0 ? `Less than ${points(start)} with ${r.faction}` : `No standing with ${r.faction}`, mine, miss: start > 0 ? `too many points with ${r.faction}` : `you have standing with ${r.faction}`, go: { screen: 'reputation', params: byId.has(id) ? { id } : { q: r.faction } }, fix: false };
  }

  /** Jobs to tick off, one for each title. */
  const choices = (ids, me) => [...Map.groupBy(ids.filter((id) => titleOf(id)), (id) => `${titleOf(id)}|${from(missions.get(id))}`).values()].map(([id, ...same]) => ({ uuid: id, title: titleOf(id), from: from(missions.get(id)), done: [id, ...same].some((x) => me.did.has(x)) }));
  const open = (id) => ({ screen: 'missions', params: { id } });
  function first(g, m, me) {
    const line = (state, text, mine, miss, more) => ({ kind: 'first', state, text, mine, miss, go: null, ...more });
    const same = (x) => `${x.any}` === `${g.any}` && x.count === g.count;
    if (me.did.has(m.uuid) && copiesOf(m.uuid).every((id) => (missions.get(id).before ?? []).some(same))) return line('ok', 'What comes before it', 'Done, since you did this job already', null); // not if another version asks for something else: nobody knows which one it was
    if (g.gone) {
      const name = quoted(titleOf(g.any[0]) ?? g.gone);
      const jobs = choices(g.any, me);
      return jobs.some((j) => j.done) ? line('ok', `Do ${name} first`, 'Done', null, { jobs })
        : line('no', `Do ${name} first`, 'That one is switched off in the game, so only those who did it before can take this job', `after ${name}, which is switched off`, { jobs, fix: false });
    }
    if (!g.any.some(titleOf)) {
      const several = g.count > 1;
      return line('ask', several ? `Do ${num(g.count)} other jobs first` : 'Do another job first', `The game's data doesn't say which one${several ? 's' : ''}`, several ? `after ${num(g.count)} other jobs` : 'after another job', { blind: true });
    }
    const own = titleOf(m.uuid) ?? titleFor(m);
    const named = g.any.filter(titleOf);
    const waysIn = g.count > 1 ? [] : named.filter((id) => id !== m.uuid && !(missions.get(id).before ?? []).some(same)); // the others wait for the same thing themselves
    const elsewhere = named.filter((id) => titleOf(id) !== own);
    const jobs = choices(waysIn.length ? waysIn : elsewhere.length ? elsewhere : named, me);
    const twin = 'another version of this job';
    const names = [...new Set(jobs.map((j) => (j.title === own ? twin : j.title)))].sort((a, b) => (b === twin) - (a === twin));
    const single = names.length === 1 ? (names[0] === twin ? twin : quoted(names[0])) : null;
    const go = names.length === 1 && jobs[0] ? open(jobs[0].uuid) : null;
    if (g.count > 1) {
      const text = g.points ? `Collect ${points(g.count)} from ${anyOf(names)}` : `Do ${single ?? anyOf(names)} ${num(g.count)} times`;
      return line('ask', text, `The helper can't count your ${g.points ? 'points' : 'runs'}`, g.points ? `after ${points(g.count)} from other jobs` : `after ${num(g.count)} runs of ${single ?? 'other jobs'}`, { go, blind: true });
    }
    const text = single ? `Do ${single} first` : `Do one of these first: ${anyOf(names)}`;
    const miss = single ? `after ${single}` : `after one of ${names.length} jobs`;
    if (g.any.some((id) => me.did.has(id))) return line('ok', text, 'Done', null, { jobs, go });
    if (surely(g.any, me)) return line('ok', text, 'Done, since another job you did asks for the same', null, { jobs, go });
    const never = neverDone(g.any, me);
    if (never) return line('no', text, `Not yet, since you have no standing with ${never}`, miss, { jobs, go });
    const likely = mostLikelyDone(g.any, me);
    if (likely) return line('likely', text, `You most likely did, since you have standing with ${likely}`, null, { jobs, go });
    return line('ask', text, single ? null : 'Tick the one you have done', miss, { jobs, go });
  }
  function once(m, me) {
    const line = (state, text, mine, miss, jobs) => ({ kind: 'once', state, text, mine, miss, go: null, jobs, fix: false });
    const out = [];
    if (m.onceOnly || m.ends?.includes(m.uuid)) {
      const jobs = [{ uuid: m.uuid, title: titleFor(m), from: from(m), done: me.did.has(m.uuid) }];
      const never = neverDone([m.uuid], me);
      const likely = never ? null : mostLikelyDone([...copiesOf(m.uuid), ...(m.ends ?? [])], me);
      out.push(me.did.has(m.uuid) ? line('no', m.repeats ? 'The first one comes only once' : 'It comes only once', 'You have done it', 'already done', jobs)
        : never ? line('ok', 'It comes only once', `You have not done it, since you have no standing with ${never}`, null, jobs)
          : likely ? line('ask', 'It comes only once', `You most likely did it already, since you have standing with ${likely}`, 'only if you never did it', jobs) : line('likely', 'It comes only once', null, null, jobs));
    }
    const jobs = choices((m.ends ?? []).filter((id) => id !== m.uuid), me);
    if (m.repeats && !me.did.has(m.uuid) && !jobs.some((j) => j.done)) return [line('ok', 'The first one comes only once', 'After it the company has others of the same name for you, again and again', null, [])]; // whether or not they did it: one of that name is on offer
    if (!me.did.has(m.uuid) && m.ends?.length && surely(m.ends, me)) return [line('no', 'It comes only once', 'It is gone: a job you did comes only after it', 'gone since another job', jobs)];
    if (jobs.length) {
      const names = [...new Set(jobs.map((j) => j.title))];
      const text = `It is gone after ${names.length > 1 ? `one of these: ${anyOf(names)}` : names[0] === titleFor(m) ? 'another version of this job' : quoted(names[0])}`;
      out.push(jobs.some((j) => j.done) ? line('no', text, 'You have done that', 'gone since another job', jobs) : neverDone(jobs.map((j) => j.uuid), me) ? line('ok', text, 'You have not done that', null, jobs) : line('likely', text, null, null, jobs));
    }
    return out;
  }
  function crime(m, me) {
    const [min, max] = [m.crimeMin ?? 0, m.crimeMax ?? WORST_CRIME];
    if (min <= 0 && max >= WORST_CRIME) return [];
    const mine = me.crime ?? 0;
    const text = min > 0 ? `CrimeStat of ${min}${max >= WORST_CRIME && min < max ? ' or more' : max > min ? ` to ${max}` : ''}` : max > 0 ? `CrimeStat of ${max} or lower` : 'No CrimeStat';
    return [{ kind: 'crime', state: mine < min || mine > max ? 'no' : 'ok', text, mine: me.crime == null ? 'Counted as 0 until you say otherwise' : `Yours is ${mine}`, miss: mine > max ? 'your CrimeStat is too high' : `takes a CrimeStat of ${min} or more`, go: mine > max ? { screen: 'coach', params: { tab: 'help', id: 'wanted-by-law' } } : null }];
  }
  function cost(m, me) {
    if (!(m.cost > 0)) return [];
    const less = me.money == null ? null : m.cost - me.money;
    return [{
      kind: 'cost', state: less == null ? 'ask' : less > 0 ? 'no' : 'ok', text: `${num(m.cost)} aUEC to take it`, go: null,
      mine: less == null ? "Your money isn't known yet" : `You have ${num(me.money)}${less > 0 ? `, so ${num(less)} more` : ''}`, miss: less == null ? `takes ${num(m.cost)} aUEC` : `${num(less)} aUEC more`,
    }];
  }

  // --- Good to know: none of this stops the player ---
  /** The rank that takes this job away again, or null. */
  function capOf(m) {
    for (const n of needsOf(m)) {
      const ranks = trackFor(n, m)?.ranks ?? [];
      const next = n.max == null ? null : ranks.find((r) => r.min > n.max);
      if (next) return { who: n.faction ?? from(m), id: trackFor(n, m).id, at: next.min };
    }
    return null;
  }
  /** Some jobs for beginners open others and are gone once the player has moved up. This comes from the data alone. */
  function door(m, me) {
    const cap = me.did.has(m.uuid) ? null : capOf(m);
    if (!cap || known(me, cap.id) >= cap.at) return null;
    const stuck = waitersOf(m.uuid).filter((w) => w.before.some((g) => g.any.includes(m.uuid) && g.any.every((id) => missions.has(id) && capOf(missions.get(id))))).length;
    return stuck ? { text: `Do it before you reach ${points(cap.at)} with ${cap.who}`, mine: `After that it should be gone, and ${stuck === 1 ? '1 other job waits' : `${num(stuck)} other jobs wait`} for it` } : null;
  }
  function whereText(places) {
    const near = places.filter((p) => !SYSTEMS.has(p));
    if (!near.length) return null; // the system is said elsewhere
    const said = near.length > PLACES + 1 ? [...near.slice(0, PLACES), `${near.length - PLACES} more places`] : near;
    return `On offer only ${and([`around ${and(said)}`, places.length > near.length && `in ${and(places.filter((p) => SYSTEMS.has(p)))}`].filter(Boolean))}`;
  }
  /** The least and the most SCU to move. */
  function loadOf(m) {
    if (m.versions) return [m.versions.scuMin, m.versions.scuMax];
    return (m.hauling ?? []).filter((h) => h.unit === 'SCU').reduce(([a, b], h) => [a + (h.min_amount ?? 0), b + (h.max_amount ?? h.min_amount ?? 0)], [0, 0]);
  }
  function advice(m, me) {
    const note = (kind, text, mine = null, wrong = false) => ({ kind, state: wrong ? 'mind' : 'note', text, mine, miss: null, go: null });
    const kit = kitOf(m);
    const can = kit?.has && me.ship ? me.ship[kit.has] : null;
    const tool = TOOLS.find((t) => (m.description ?? '').toLowerCase().includes(t));
    const load = loadOf(m);
    const hold = me.ship?.cargo ?? null;
    const place = !m.board && m.places ? whereText(m.places) : null;
    const spot = spotOf(m);
    const gate = door(m, me);
    return [
      spot && note('spot', spot.text, spot.mine),
      place && note('place', place, 'Go there and open your contracts again'),
      m.board && note('board', BOARDS[m.board], REACH[m.reach] ?? null),
      m.hard && !isSolo(m) && note('group', 'The game rates it as too much for one person', me.crew === 'alone' ? 'You said you play alone' : null, me.crew === 'alone'),
      kit && note('ship', kit.text, can == null ? null : `Your ${me.ship.name} ${can ? 'can' : "can't"}`, can != null && !can),
      tool && note('tool', `A ${tool}`, 'The briefing asks for it'),
      load[1] > 0 && { ...note('cargo', `Room for ${span(load)} SCU, or more than one trip`, hold == null ? null : hold > 0 ? `Your ${me.ship.name} holds ${num(hold)}` : `Your ${me.ship.name} has no cargo hold`, hold != null && hold < load[0]), load, hold, ship: me.ship?.name ?? null },
      gate && note('door', gate.text, gate.mine),
      m.oneTry && !me.did.has(m.uuid) && note('try', 'Finish it once you have taken it', "The game's data names no second try"),
    ].filter(Boolean);
  }

  function heading(can, deciding) {
    const no = deciding.filter((c) => c.state === 'no');
    if (no.some((c) => c.kind === 'off')) return 'Nobody can take this job right now';
    if (deciding.some((c) => c.kind === 'older')) return 'You will probably not find this job any more';
    if (no.some((c) => c.kind === 'once' && c.miss === 'already done')) return 'You have done this job, and it comes only once';
    if (no.length) return no.some((c) => c.fix === false) ? "You can't take this job" : "You can't take this job yet";
    const asks = deciding.filter((c) => c.state === 'ask').length;
    if (asks) return asks > 1 ? `${asks} things to check first` : 'One thing to check first';
    return can === 'likely' ? 'You can most likely take this job' : 'You can take this job';
  }

  function event(m, me) {
    const line = { kind: 'event', text: 'Its event has to be running', go: null, fix: false };
    return me.events?.has(eventOf(m).name) ? { ...line, state: 'ok', mine: 'You said it is', miss: null } : { ...line, state: 'ask', mine: "The data doesn't say whether it is", miss: 'only during its event', blind: true };
  }
  function look(m, me) {
    const checks = m.off ? [{ kind: 'off', state: 'no', text: 'It is switched off in the game', mine: null, miss: 'switched off in the game', go: null, fix: false }] : [
      ...(m.older ? [{ kind: 'older', state: 'ask', text: 'The game still has to hand it out', mine: 'It comes from the old job list. Since Alpha 4.0 the game takes its jobs from a new one', miss: 'probably no longer in the game', go: null, fix: false, blind: true }] : []),
      ...(m.event && !m.older ? [event(m, me)] : []),
      ...(m.prison ? [{ kind: 'prison', state: 'ask', text: 'You are serving time in prison', mine: 'It is only offered inside Klescher', miss: 'only in prison', go: null, fix: false, blind: true }] : []),
      ...needsOf(m).flatMap((n) => rank(n, m, me)), ...(m.rivals ?? []).map((r) => rival(r, me)),
      ...(m.before ? m.before.map((g) => first(g, m, me)) : m.hasPrerequisites ? [{ kind: 'first', state: 'ask', text: 'Do other jobs first', mine: "The data doesn't say which ones", miss: 'after other jobs', go: null, blind: true }] : []),
      ...once(m, me), ...crime(m, me), ...cost(m, me), ...advice(m, me),
    ];
    const deciding = checks.filter((c) => DECIDES.has(c.kind));
    const [can] = ['no', 'ask', 'likely'].filter((s) => deciding.some((c) => c.state === s)).concat('yes');
    // What closes a job for good is named first. Otherwise somebody works for a rank that opens nothing.
    const lasting = (c) => (c.miss === 'already done' ? 0 : c.fix === false ? 1 : 2);
    const no = deciding.filter((c) => c.state === 'no').sort((a, b) => lasting(a) - lasting(b));
    return { checks, deciding, can, inTheWay: [...no, ...deciding.filter((c) => c.state === 'ask')] };
  }
  const looked = new WeakMap(); // player -> which jobs are open to them
  function isOpen(id, me) {
    const seen = looked.get(me) ?? looked.set(me, new Map()).get(me);
    if (!seen.has(id)) seen.set(id, ['yes', 'likely'].includes(look(missions.get(id), me).can));
    return seen.get(id);
  }
  /**
   * What `m` takes and what of it the player has. `can` is yes, likely, ask or no; `miss` says in a few words what is in the way, and `missRank` has the pieces of that if it is a rank.
   * `near`: one step is missing. `blind`: it hangs on something that neither the data nor the player can tell the helper.
   */
  function check(m, me) {
    const { checks, deciding, can, inTheWay } = look(m, me);
    const [one, ...rest] = inTheWay;
    const near = !rest.length && !!one && one.fix !== false && !one.far && (one.kind === 'first' ? !!one.jobs?.some((j) => copiesOf(j.uuid).some((id) => isOpen(id, me))) : one.state === 'no');
    return { can, says: heading(can, deciding), near, blind: can === 'ask' && inTheWay.some((c) => c.blind), miss: one ? `${one.miss}${rest.length ? ` and ${rest.length} more thing${rest.length === 1 ? '' : 's'}` : ''}` : null, missRank: one?.rank ?? null, checks: checks.map(({ miss, fix, far, blind, ...c }) => ({ jobs: [], ...c })) };
  }

  let waiting = null; // job -> the jobs that wait for it, all versions of each under its title
  function waitingFor(uuid) {
    if (!waiting) {
      waiting = new Map();
      for (const m of missions.values()) if (!m.off && !m.older) for (const id of new Set((m.before ?? []).flatMap((g) => g.any))) { const mine = waiting.get(id) ?? waiting.set(id, new Map()).get(id); const key = `${titleOf(m.uuid)}|${from(m)}`; (mine.get(key) ?? mine.set(key, []).get(key)).push(m); }
    }
    return waiting.get(uuid) ?? new Map();
  }
  const waitersOf = (uuid) => [...waitingFor(uuid).values()].map(([m]) => m);
  /**
   * How much hangs on a job: `asks` counts the jobs that name it and can still be reached, `now` those of them that are open to the player as soon as it is done, and today in none of their versions. `best` is the most that one of them pays.
   * `today(m)` is the check of a job for the player as they are. Whoever has kept those hands them in.
   */
  function askedBy(uuid, me, { legalOnly = false, today = (m) => check(m, me) } = {}) {
    const after = { ...me, did: doneBy([...me.did, uuid]) };
    const lost = ({ deciding }) => deciding.some((c) => c.state === 'no' && c.fix === false); // nothing the player does brings it back
    const seen = (m) => !legalOnly || !m.illegal;
    const isNew = (name) => !byName.get(name).some((m) => seen(m) && canTake(today(m))); // also not in a version that waits for nothing
    const rows = [...waitingFor(uuid).values()].flatMap((versions) => {
      const then = versions.filter(seen).map((m) => ({ m, then: look(m, after) })).filter((x) => !lost(x.then));
      if (!then.length) return [];
      const pays = then.map(({ m }) => earnings(m).net).filter((n) => n != null);
      const name = names.get(then[0].m.uuid);
      const { m } = then.sort((a, b) => canTake(b.then) - canTake(a.then) || (earnings(b.m).net ?? -1) - (earnings(a.m).net ?? -1))[0]; // the version somebody would take
      return [{ name, pay: pays.length ? Math.max(...pays) : null, now: then.some((x) => canTake(x.then)) && isNew(name), m }];
    });
    const paid = rows.filter((r) => r.pay != null);
    const jobs = () => rows.map(({ m, now }) => { const { net, rough } = earnings(m); return { uuid: m.uuid, title: titleOf(m.uuid), from: from(m), pay: net, rough, now }; }).sort((a, b) => b.now - a.now || (b.pay ?? -1) - (a.pay ?? -1) || a.title.localeCompare(b.title));
    return { asks: rows.length, now: rows.filter((r) => r.now).length, jobs, best: paid.length ? Math.max(...paid.map((r) => r.pay)) : null, paid: paid.length > 0, names: rows.map((r) => r.name).sort() };
  }
  function opens(uuid) {
    const rows = waitersOf(uuid).map((m) => { const { net, rough } = earnings(m); return { uuid: m.uuid, title: titleOf(m.uuid), from: from(m), pay: net, rough }; });
    return { count: rows.length, rows: rows.sort((a, b) => (b.pay ?? -1) - (a.pay ?? -1) || a.title.localeCompare(b.title)) };
  }

  return { check, opens, askedBy, keyOf: (id) => keys.get(id), nameOf: (id) => names.get(id), named: (id) => byName.get(names.get(id)) ?? [], copiesOf, doneBy, restingOn };
}

module.exports = { createCheck, eventOf, spotOf, kitOf, EVENTS };
