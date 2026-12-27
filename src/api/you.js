'use strict';
// What the helper knows about the player: ranks, finished jobs, CrimeStat, money. And the check of a job against it.
const { createCheck, eventOf } = require('../data/eligible');
const { titleFor } = require('../data/missions');
const { norm } = require('../data/text');

const num = (n) => Math.round(n).toLocaleString('en-US');
const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const ORDER = ['yes', 'likely', 'ask', 'no'];
const MONTH = 30; // days. What was read longer ago than that is worth reading again
const RUNS = 14 * 86400000; // so long an event is taken to go on after the player said that it runs
const fine = (can) => can === 'yes' || can === 'likely';
/** A number that can be true, or null. */
const within = (v, low, high) => (Number.isFinite(v) && v >= low && v <= high ? Math.round(v) : null);

module.exports = (ctx) => {
  const { book } = ctx;
  let made = null;
  /** What the checks need from the data, made once for each set of it. */
  function world() {
    const { missions, tracks } = ctx.m;
    if (made?.missions !== missions) made = { missions, ...createCheck({ missions, tracks }) };
    return made;
  }

  // --- Standings, and the ranks they are in ---
  const trackBy = (id) => ctx.m.tracks.find((t) => t.id === id) ?? null;
  const rankAt = (t, rep) => { const r = t?.ranks.filter((x) => x.min <= rep).at(-1); return r ? { name: r.name, min: r.min } : null; };
  const rankIn = (t, rep) => (rep == null ? null : rep < 0 ? 'hostile' : rankAt(t, rep)?.name ?? null);
  /** A company with several ladders is named together with the one that is meant. */
  const called = (t) => (ctx.m.tracks.some((x) => x !== t && x.faction === t.faction) && !norm(t.faction).split(' ').includes(norm(t.label)) ? `${t.faction}, ${t.label.toLowerCase()}` : t.faction);
  /** Has a patch given the ranks other numbers since this one was noted? Then nobody knows what became of it. One that only got a new name has not moved. */
  function isMoved(t) {
    const { rep, repIn } = book.get();
    const was = repIn[t.id];
    const is = was && rep[t.id] > 0 ? rankAt(t, rep[t.id]) : null;
    return !!is && is.name !== was.name && (is.min !== was.min || t.ranks.some((r) => r.name === was.name));
  }
  /** What is known of a standing: a number, or null. */
  function standing(id) {
    const { rep, repAll } = book.get();
    const t = trackBy(id);
    return t && isMoved(t) ? null : rep[id] ?? (repAll ? 0 : null);
  }
  /** Those that are written down, with null where a patch came in between. */
  const standings = () => ({ ...book.get().rep, ...Object.fromEntries(ctx.m.tracks.filter(isMoved).map((t) => [t.id, null])) });
  /** The rank is written down with the number, or a patch could not be told later. */
  const setRep = (id, value, at) => book.setRep(id, value, at, value === null ? null : rankAt(trackBy(id), Number(value)));
  const bare = ctx.m.tracks.flatMap((t) => { const { rep, repIn } = book.get(); const r = rep[t.id] > 0 && !repIn[t.id] ? rankAt(t, rep[t.id]) : null; return r ? [[t.id, r]] : []; });
  if (bare.length) book.setRepIn(Object.fromEntries(bare)); // noted before the helper kept the rank: it was the one in the data it still has

  /** The events that run, going by what the player said, each with the time until which that counts. No source tells it. */
  const running = () => new Map(Object.entries(book.get().events ?? {}).flatMap(([name, at]) => (ctx.now() >= at && ctx.now() < at + RUNS ? [[name, at + RUNS]] : [])));
  let flown = null; // the ship they sit in as its pilot, as long as the game says so
  ctx.on('game', ({ now }) => { flown = now?.ship?.pilot ? now.ship : null; });
  /** The ship a job is held against, the same that the top of the window names: the one they plan with, or the one they sit in when the helper doesn't know that one or its hold. */
  function shipNow(planned) {
    if (!flown || (flown.id != null && planned && flown.id !== planned.id)) return planned;
    const { id, name, cargo } = flown;
    const known = id == null ? null : planned ?? ctx.coach?.ship?.(id);
    return known ? { ...known, cargo } : { id: null, name, cargo };
  }
  /** What the checks go by. `planned` is for the lists, which plan with that ship: another one makes new checks, so whatever is kept with them is made anew. */
  function me() {
    const { repAll, crime, did } = book.get();
    const { money = null, crew = null, ship = null } = ctx.coach?.player() ?? {};
    return { rep: standings(), all: repAll, crime, money, crew, ship: shipNow(ship), planned: ship, did: world().doneBy(Object.keys(did)), events: new Set(running().keys()) };
  }
  let kept = null;
  const keyFor = (now) => JSON.stringify(now, (_, v) => (v instanceof Set ? [...v] : v));
  /** A function that checks one job after the other for the player as they are now. It takes the answers that `looked()` has kept, as long as they hold, and never makes it check them all. */
  function looker() {
    const { missions, check } = world();
    const now = me();
    const all = kept?.missions === missions && kept.key === keyFor(now) ? kept.all : null;
    return (m) => all?.get(m.uuid) ?? check(m, now);
  }
  /** Every job with its check, by its id. Going through all of them takes a tenth of a second, so it is done once for each set of data and each change of what is known about the player. All who ask share one answer: nobody may change it. */
  function looked() {
    const { missions, check } = world();
    const now = me();
    const key = keyFor(now);
    if (kept?.missions !== missions || kept.key !== key) kept = { missions, key, all: new Map([...missions].map(([id, m]) => [id, check(m, now)])) };
    return kept.all;
  }
  /** A function that gives the kept check of one job after the other. `looked()` goes over all that is known about the player to see whether it still holds, so it is asked once and not for each job. */
  const today = () => { const all = looked(); return (m) => all.get(m.uuid); };

  let titles = null;
  /**
   * The game's screen shows only the title of a job, and several jobs can share one. The one that is most open to the player speaks for them all, as it does
   * in the lists. `like` are those that are just as open, since it can be any of them.
   */
  function byTitle(m) {
    const { catalog, missions } = ctx.m;
    if (titles?.missions !== missions) titles = { missions, of: Map.groupBy([...catalog.missions, ...catalog.events, ...catalog.older], (x) => norm(titleFor(x))) };
    const all = titles.of.get(norm(titleFor(m))) ?? [m];
    const live = all.filter((x) => !x.older);
    const look = looker();
    const rated = Map.groupBy(live.length ? live : all, (x) => look(x).can);
    const like = rated.get(ORDER.find((can) => rated.has(can)));
    return { m: like[0], like };
  }

  /**
   * How many jobs there are, how many of them the player can take and how many one step would open. Of the others: for how many the player could tell
   * the helper what it lacks (`ask`), and for how many the game's data leaves it open (`blind`). Copies of a job count once, by the best of them.
   */
  function open({ legalOnly = ctx.shop.legalOnly(), look = today() } = {}) {
    const { nameOf } = world();
    const best = new Map();
    const { missions, events } = ctx.m.catalog;
    const now = running(); // the lists have the jobs of an event as long as it runs
    for (const m of now.size ? [...missions, ...events.filter((x) => now.has(eventOf(x).name))] : missions) {
      if (legalOnly && m.illegal) continue;
      const { can, near, blind } = look(m);
      const job = best.get(nameOf(m.uuid)) ?? best.set(nameOf(m.uuid), new Set()).get(nameOf(m.uuid));
      job.add(fine(can) ? 'can' : near ? 'near' : can === 'ask' ? (blind ? 'blind' : 'ask') : 'no');
    }
    const all = [...best.values()].map((job) => ['can', 'near', 'ask', 'blind', 'no'].find((x) => job.has(x)));
    const count = (x) => all.filter((y) => y === x).length;
    return { can: count('can'), near: count('near'), ask: count('ask'), blind: count('blind'), of: all.length };
  }
  /** When the game itself told what stands here. What the player typed, picked or read since then has no time. */
  function heard() {
    const { money = null, crime = null, law = null, ship = null } = book.get().told;
    return { money, crime, law, ship, live: ctx.game?.live() ?? false };
  }
  function you() {
    const { repAll, repAt, crime, did, reads } = book.get();
    const rep = standings();
    const { money = null, crew = null } = ctx.coach?.player() ?? {};
    const { ship = null } = me();
    const { tracks, missions } = ctx.m;
    const known = tracks.filter((t) => rep[t.id] != null);
    const times = known.map((t) => repAt[t.id]).filter(Boolean);
    const at = times.length ? Math.max(...times) : null;
    const gone = tracks.filter(isMoved);
    const ladders = gone.length ? ctx.api.unknowns?.().ladders ?? [] : [];
    const moved = gone.map((t) => ({ id: t.id, name: called(t), was: book.get().repIn[t.id]?.name ?? null, jobs: ladders.find((x) => x.id === t.id)?.jobs ?? 0 }));
    return {
      ranks: { known: known.length, of: tracks.length, at, all: repAll, old: at != null && ctx.now() - at > MONTH * 86400000, ...(moved.length && { moved }) }, crime, money, crew, ship: ship && { id: ship.id ?? null, name: ship.name, ...ctx.coach.modulesOf(ship.id) }, told: heard(),
      did: Object.entries(did).filter(([id]) => missions.has(id)).map(([uuid, when]) => { const m = missions.get(uuid); return { uuid, title: titleFor(m), from: m.faction ?? m.giver ?? null, at: when }; }).sort((a, b) => b.at - a.at || a.title.localeCompare(b.title)),
      alsoDid: alsoDid(Object.keys(did)), reads: reads.map(({ at: when, page, title, undone, lines }) => ({ at: when, page, title: typeof title === 'string' ? title : null, undone: !!undone, lines })), open: open(),
    };
  }
  /** The jobs that count as done because one of `ids` can't be done without them. Nobody said so, so they aren't written down, and are gone again with the one they belong to. `copies` are all versions of each. */
  function alsoDid(ids) {
    const { doneBy, keyOf } = world();
    const said = new Set(ids.map(keyOf));
    return [...Map.groupBy(doneBy(ids), keyOf)].filter(([key]) => !said.has(key)).map(([, copies]) => { const m = ctx.m.missions.get(copies[0]); return { uuid: m.uuid, title: titleFor(m), from: m.faction ?? m.giver ?? null, copies }; })
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  /** Marks jobs as done, or takes that back, together with those that can't have been done without them. One entry stands for all copies of a job. */
  function setDid(uuids, on) {
    const { copiesOf, restingOn } = world();
    const list = [uuids].flat().filter((id) => typeof id === 'string' && copiesOf(id).length);
    const have = book.get().did;
    if (on) book.setDid(list.filter((id, i) => !copiesOf(id).some((c) => c in have || list.indexOf(c) !== -1 && list.indexOf(c) < i)), true, ctx.now());
    else book.setDid([...list.flatMap(copiesOf), ...restingOn(list, Object.keys(have))], false);
  }

  // --- What the player says themselves, and what the game says. An older reading that is taken back must not undo it ---
  const lasting = (forget, change) => (...args) => book.once(() => { book.typed((was) => forget(was, ...args)); return change?.(...args); });
  const noMoney = (was) => { delete was.money; };
  const noCrime = (was) => { delete was.crime; };
  const undone = new Map(); // ladder -> what stood there before the player said their rank last
  const typed = {
    setRep: lasting((was, id) => { delete was.rep?.[id]; }, (id, value) => { const { rep, repAt, repIn } = book.get(); undone.set(id, { of: rep, rep: rep[id] ?? null, repAt: repAt[id] ?? null, repIn: repIn[id] ?? null }); return setRep(id, value); }),
    /** Puts back what stood there before setRep() was asked last. False when there is nothing to take back. */
    undoRep(id) { const was = undone.get(id); if (!was || was.of !== book.get().rep) return false; undone.delete(id); book.setRep(id, was.rep, was.repAt, was.repIn); return true; },
    /** With `was`, the `{ crime, law }` of `you().told` from before as `{ at, law }`, it is an Undo: the game said this value, and then. */
    setCrime: lasting(noCrime, (value, was) => {
      const said = value != null && Number.isFinite(was?.at) && was.at > 0 && was.at <= ctx.now();
      book.setTold({ crime: said ? was.at : null, law: said && typeof was.law === 'string' ? was.law : null });
      book.setCrime(value);
    }),
    setDid: lasting((was, uuids) => { const { keyOf } = world(); const keys = new Set([uuids].flat().map(keyOf)); if (was.did) was.did = was.did.filter((id) => !keys.has(keyOf(id))); }, setDid),
    money: lasting(noMoney, () => book.setTold({ money: null })),
    budget: lasting((was) => { delete was.money?.budget; }),
    ship: (shipId) => book.setTold({ ship: null, ...(shipId === null && { shipId: null, scu: null }) }), // when they pick another one, the one the game named last stays: that one is no news
  };
  const told = {
    money: lasting(noMoney, (at) => book.setTold({ money: at })),
    crime: lasting(noCrime, (value, law, at) => { book.setCrime(value); book.setTold({ crime: at, law }); }),
    ship: (shipId, at, scu) => book.setTold({ ship: at, shipId, ...(scu !== undefined && { scu }) }),
  };

  // --- What was read off the screen ---
  /** The game shows the ranks of one organization at a time, and only those. */
  function howTo() {
    const { page } = ctx.settings.get().keys;
    return `Press F1 in the game, open Rep at the bottom and pick an organization on the left, so that its ranks show. Then ${page ? `press ${page.replace('Control', 'Ctrl').replaceAll('+', ' + ')}` : 'let the helper read again'}. Finished jobs are on the History page of your contracts. Do that before you quit the game: 5.0 empties the page when it closes.`;
  }
  const joined = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]);
  /** A page without what the game itself has told since they play. A digit that was misread would stand there until the game has another number to tell. */
  function theRest({ unsure = [], ...page }) {
    const told = [['money', 'Your money', ctx.game?.moneyAt()], ['crime', 'Your CrimeStat', ctx.game?.crimeAt()]].filter(([, , at]) => at != null);
    return { ...page, ...Object.fromEntries(told.map(([what]) => [what, null])), unsure: unsure.filter((x) => !told.some(([, text]) => text === x.text)), known: told.filter(([what]) => page[what] != null).map(([, text]) => text) };
  }
  /**
   * Writes down what a page showed. `all` comes from pages.js: { page, ranks: [{ id, min, rep }], jobs: [uuid], money, crime, unsure: [{ text, why }] }.
   * `auto`: nobody pressed for it, so the answer names each rank also when nothing is new.
   * A rank without its number only moves the number if that isn't within the rank already.
   */
  function takePage(all) {
    const found = theRest(all);
    const { rep, repAt, repIn, did, crime } = book.get();
    const lines = [];
    const was = {}; // what stood there before
    const now = ctx.now();
    const read = [];
    const [cash, stars] = [within(found.money, 0, Infinity), within(found.crime, 0, 5)];
    const ranks = [...new Map((found.ranks ?? []).filter((r) => trackBy(r.id) && Number.isFinite(r.min)).map((r) => [r.id, { ...r, t: trackBy(r.id) }])).values()]; // one for each ladder
    if (ranks.length) read.push(plural(ranks.length, 'rank'));
    for (const { t, min, rep: exact } of ranks) {
      const old = rep[t.id] ?? null;
      const moved = isMoved(t);
      const same = (n) => Number.isFinite(n) && rankIn(t, n) === rankIn(t, min);
      const next = same(exact) ? Math.round(exact) : same(old) ? old : min;
      if (next === old && !moved) { book.seeRep(t.id, now); continue; }
      for (const [k, v] of Object.entries({ rep: old, repAt: repAt[t.id], repIn: repIn[t.id] })) (was[k] ??= {})[t.id] = v ?? null;
      const [before, after] = [moved ? null : rankIn(t, old), rankIn(t, next)];
      lines.push(before === after ? `${called(t)}: ${num(next)} points, was ${num(old)}` : `${called(t)}: ${after}${before ? `, was ${before}` : ''}`);
      setRep(t.id, next, now);
    }
    const { copiesOf, keyOf } = world();
    const jobs = [...Map.groupBy((found.jobs ?? []).filter((id) => copiesOf(id).length), keyOf).values()].map(([id]) => id); // copies of a job are one job
    if (jobs.length) read.push(plural(jobs.length, 'finished job'));
    const fresh = jobs.filter((id) => !copiesOf(id).some((c) => c in did));
    if (fresh.length) { was.did = fresh; book.setDid(fresh, true, now); lines.push(...fresh.map((id) => `Done: ${titleFor(ctx.m.missions.get(id))}`)); }
    if (cash != null) {
      read.push('your money');
      const { money = null } = ctx.coach?.player() ?? {};
      if (money !== cash && ctx.coach) {
        const last = () => book.get().coach.log.at(-1);
        const before = last();
        was.money = ctx.coach.money();
        ctx.coach.setMoney(cash);
        if (last() !== before) was.moneyAt = last().at;
        lines.push(`${num(cash)} aUEC`);
      }
      book.setTold({ money: null });
    }
    if (stars != null) {
      read.push('your CrimeStat');
      if (crime !== stars) { was.crime = crime; book.setCrime(stars); lines.push(`CrimeStat ${stars}`); }
      book.setTold({ crime: null, law: null });
    }
    const doubts = (found.unsure ?? []).map(({ text, why = null }) => ({ text, why }));
    const unsure = doubts.map((x) => x.text);
    const reasons = [...new Set((found.unsure ?? []).map((x) => x.why).filter(Boolean))].slice(0, 2); // what to do about it, too
    const what = joined(read)?.replace(/^./, (c) => c.toUpperCase());
    if (!read.length && !unsure.length && found.known.length) return { ok: true, title: 'Nothing new here', lines: [`${joined(found.known).replace(/ and Your/, ' and your')}, the game tells ${found.known.length > 1 ? 'them' : 'it'} by itself`], unsure, doubts };
    if (!read.length) return { ok: false, title: unsure.length ? 'Nothing on this page could be read for sure' : 'Nothing to read here', lines: unsure.length ? reasons : [howTo()], unsure, doubts };
    if (!lines.length) { ctx.emit('book', null); return { ok: true, title: 'Nothing new here', lines: all.auto ? ranks.map(({ t, min }) => `${called(t)}: ${rankIn(t, min)}`) : [`${what} read, all as the helper had it`], unsure, doubts }; }
    const title = `${what} read`;
    book.addRead({ at: now, page: found.page ?? null, title, lines, was });
    ctx.emit('book', null);
    return { ok: true, title, lines, unsure, doubts };
  }
  /** `seen` is what the text reader found on the whole screen: { lines, words, screen }. */
  function pages() {
    const w = world();
    return w.pages ??= require('../hover/pages').createPages({ missions: w.missions, tracks: ctx.m.tracks });
  }
  /** Takes a reading back. What a later one has read since then stays, and that one gives back what stood before both. */
  function undoRead(at) {
    const { reads } = book.get(); // the newest first
    const read = reads.find((r) => r.at === at && !r.undone);
    if (!read) return;
    const { was } = read;
    const later = (has) => reads.slice(0, reads.indexOf(read)).findLast((r) => !r.undone && has(r.was))?.was;
    for (const [id, rep] of Object.entries(was.rep ?? {})) {
      const old = { rep, repAt: was.repAt?.[id] ?? null, repIn: was.repIn?.[id] ?? null };
      const next = later((w) => w.rep && Object.hasOwn(w.rep, id));
      if (next) for (const [k, v] of Object.entries(old)) (next[k] ??= {})[id] = v; else book.setRep(id, rep, old.repAt, old.repIn);
    }
    const { rank, ...others } = book.get().coach.reached;
    if (was.rep && rank >= at && !ctx.m.tracks.some((t) => t.ranks.some((r) => r.min > t.ranks[0].min && r.min <= standing(t.id)))) book.setCoach({ reached: others }); // a first higher rank that was misread was never reached
    if (was.did) book.setDid(was.did, false);
    if (was.crime !== undefined) { const next = later((w) => w.crime !== undefined); if (next) next.crime = was.crime; else book.setCrime(was.crime); }
    if (was.money || was.moneyAt) {
      const next = was.money && later((w) => w.money);
      if (next) Object.assign(next.money, was.money);
      ctx.coach?.undoMoney(was.moneyAt, next ? {} : was.money ?? {});
    }
    book.undone(at);
    ctx.emit('book', null);
  }

  ctx.you = { me, looker, looked, standing, typed, told, byTitle, check: (m) => world().check(m, me()), opens: (id) => world().opens(id), copiesOf: (id) => world().copiesOf(id), fine, ORDER,
    nameOf: (id) => world().nameOf(id), named: (id) => world().named(id), running, open,
    /** A function that checks one job after the other for the player with something changed: `{ all: true }` as if they had no points with anybody else. */
    as: (change) => { const { check } = world(); const then = { ...me(), ...change }; return (m) => check(m, then); },
    /** How many jobs name this one and can be reached, and how many are open as soon as it is done. */
    askedBy: (id, o) => world().askedBy(id, me(), { today: today(), ...o }),
  };
  const saving = (fn) => (...args) => { fn(...args); ctx.emit('book', null); return you(); };
  return {
    api: { you, setCrime: saving(typed.setCrime), setRepAll: saving(book.setRepAll), setDid: saving(typed.setDid), undoRead: (at) => { book.once(() => undoRead(at)); return you(); } },
    hover: { takePage: (found) => book.once(() => takePage(found)), seePage: (seen) => pages().read(seen), pageSigns: (lines) => pages().signs(lines) },
  };
};
