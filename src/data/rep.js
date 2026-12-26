'use strict';
const { isPlaceholder, realName } = require('./text');
const { gainsOf, titleFor, needsOf, asksFor, marksOf, earnings, canTake, comesOnce, CAN } = require('./missions');

const HIDDEN = 'Affinity'; // the game keeps this one to itself: no ranks are published for it
const GENERAL = 'FactionReputation'; // the ladder every faction has
const GUILD = 'Guild'; // raised by working for any company of the guild
const LABELS = {
  FactionReputation: 'Standing', Hauling: 'Hauling', Courier: 'Courier', Security: 'Security', Security_MercenaryGuild: 'Security', BountyHunter: 'Bounty hunting',
  BountyHunter_BountyHuntersGuild: 'Bounty hunting', Assassination: 'Assassination', HiredMuscle: 'Hired muscle', Emergency: 'Emergency', Technician: 'Technician',
  Wikelo: 'Trades', HoverTimeTrial: 'Racing', RacingShip: 'Racing', MissionProviderReputation_Battaglia: 'Standing', Guild: 'Guild rank', ShipCombat_HeadHunters: 'Ship combat', NPC_Reliability: 'Reliability',
};
const labelFor = (scope) => LABELS[scope] ?? scope.replace(/_.*$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');

const slimFaction = (f) => ({
  uuid: f.uuid, name: f.name, description: f.description ?? null, hq: f.headquarters ?? null, area: f.area ?? null, focus: f.focus ?? null,
  lawful: f.lawful ?? null, scope: f.reputation_ladder?.scope_name ?? null,
  ranks: (f.reputation_ladder?.standings ?? []).map((s) => ({ name: s.display_name, min: s.min_reputation })),
});

const PLACE = 70; // letters. A longer "headquarters" is a description that landed in the wrong field
const homeOf = (hq) => (hq && hq.length <= PLACE ? realName(hq) : null);

/** What the game calls a standing below zero, and how long it takes to climb back by itself from the bottom, if it does. */
const lowest = (ranks) => { const r = ranks.find((x) => x.min < 0 && x.name && !isPlaceholder(x.name)); return r ? { name: r.name, back: r.back ?? null } : null; };
const tidy = (ranks) => ranks.filter((r) => r.min >= 0 && r.name && !isPlaceholder(r.name)).sort((a, b) => a.min - b.min);

/** Ranks that job requirements mention, per rep track, leaving out those of the general ladder. The most used name wins when two share a number. */
function ranksFromJobs(missions, general) {
  const isGeneral = (m) => general.some((r) => r.name === m.standing && r.min === m.minRep);
  const seen = new Map(); // scope -> min -> name -> how often
  for (const m of missions) {
    if (m.minRep == null || !m.standing || isPlaceholder(m.standing)) continue;
    const scopes = [...new Set(m.reputation.filter((r) => r.amount > 0 && r.scope !== HIDDEN).map((r) => r.scope))];
    if (scopes[0] !== GENERAL && isGeneral(m)) continue;
    if (scopes.length !== 1) continue; // two tracks at once: no telling which one the rank belongs to
    const byMin = seen.get(scopes[0]) ?? seen.set(scopes[0], new Map()).get(scopes[0]);
    const names = byMin.get(m.minRep) ?? byMin.set(m.minRep, new Map()).get(m.minRep);
    names.set(m.standing, (names.get(m.standing) ?? 0) + 1);
  }
  return new Map([...seen].map(([scope, byMin]) => [scope, tidy([...byMin].map(([min, names]) => ({ min, name: [...names].sort((a, b) => b[1] - a[1])[0][0] })))]));
}

/** Every faction and rep track you can raise, with its ranks. `ladders` are the full ones from the game files. */
function buildTracks(factions, missions, ladders = {}) {
  const known = new Map(Object.entries(ladders).map(([scope, ranks]) => [scope, tidy(ranks)]));
  const low = new Map(Object.entries(ladders).map(([scope, ranks]) => [scope, lowest(ranks)]));
  const titles = new Map(); // of a ladder, for its number of jobs: one job in three sizes is one
  for (const f of factions) if (f.scope && f.ranks.length && !known.has(f.scope) && !isPlaceholder(f.name)) { known.set(f.scope, tidy(f.ranks)); low.set(f.scope, lowest(f.ranks)); }
  const seen = ranksFromJobs(missions, known.get(GENERAL) ?? []);
  const info = new Map(factions.map((f) => [f.name, f]));
  const tracks = new Map();
  const touch = (faction, scope) => {
    if (!faction || isPlaceholder(faction) || !scope || scope === HIDDEN) return null;
    const id = `${faction}|${scope}`;
    if (!tracks.has(id)) {
      const listed = known.get(scope) ?? [];
      const guessed = seen.get(scope) ?? [];
      const published = listed.length > 0;
      const f = info.get(faction);
      tracks.set(id, { id, faction, scope, label: labelFor(scope), published, ranks: published ? listed : guessed, below: low.get(scope) ?? null, jobs: 0, members: scope === GUILD ? [] : null, lawful: f?.lawful ?? null, description: f?.description ?? null, hq: homeOf(f?.hq) });
    }
    return tracks.get(id);
  };
  for (const f of factions) if (f.scope) touch(f.name, f.scope);
  for (const m of missions) {
    for (const { faction, scope } of gainsOf(m)) {
      const t = touch(faction, scope);
      if (!t) continue;
      titles.set(t, (titles.get(t) ?? new Set()).add(m.title));
      if (t.members && m.faction && m.faction !== t.faction && !t.members.includes(m.faction)) t.members.push(m.faction);
    }
  }
  for (const [t, own] of titles) t.jobs = own.size;
  for (const t of tracks.values()) t.members?.sort((a, b) => a.localeCompare(b));
  return [...tracks.values()].filter((t) => t.jobs > 0).sort((a, b) => a.faction.localeCompare(b.faction) || b.jobs - a.jobs);
}

/** A rank on another ladder than the one being planned. */
const rankWith = (n, track) => (n.faction && n.faction !== track.faction ? `${n.name} with ${n.faction}` : n.scope && n.scope !== track.scope ? `${n.name} in ${labelFor(n.scope).toLowerCase()}` : n.name);

/** From where you are to the next rank: which open jobs get you there, and in how many runs. `look` checks a job for the player. */
function repPlan(track, missions, { rep = 0, by = 'runs', legalOnly = false, system = null, look = () => ({ can: null, miss: null }) } = {}) {
  const have = Number.isFinite(Number(rep)) ? Number(rep) : 0;
  const rank = track.ranks.filter((r) => r.min <= have).at(-1) ?? null;
  const next = track.ranks.find((r) => r.min > have) ?? null;
  const need = next ? next.min - have : 0;
  const own = new Set(track.ranks.map((r) => r.name));
  const jobs = new Map();
  const locked = new Map();
  const once = new Map(); // what each job that comes only once can still bring
  let again = false; // whether one of them can be done again and again
  for (const m of missions) {
    const gain = gainsOf(m).find((r) => r.faction === track.faction && r.scope === track.scope)?.amount ?? 0;
    if (!gain || (legalOnly && m.illegal) || (system && m.systems.length && !m.systems.includes(system))) continue;
    const needs = needsOf(m);
    const mine = needs.find((n) => (n.scope ? n.scope === track.scope && n.faction === track.faction : own.has(n.name))) ?? null;
    if (mine?.max != null && rank && rank.min > mine.max) continue;
    const title = titleFor(m);
    const shut = mine != null && mine.min > have;
    const also = needs.filter((n) => n !== mine && n.name && asksFor(n)).map((n) => rankWith(n, track)).join(' and ') || null;
    const { net, rough } = earnings(m);
    const key = [title, gain, net, m.minutes, mine?.name, also, m.illegal, m.board].join('|');
    const list = shut ? locked : jobs;
    const old = list.get(key);
    const { can, miss, checks = [] } = look(m);
    const single = comesOnce(m);
    if (!shut && !single) again = true;
    if (!shut && single && !checks.some((c) => c.kind === 'once' && c.state === 'no')) once.set(key, gain);
    if (old) {
      old.variants++;
      old.systems = [...new Set([...old.systems, ...m.systems])];
      if (CAN.indexOf(can) < CAN.indexOf(old.can)) Object.assign(old, { uuid: m.uuid, can, miss });
      continue;
    }
    list.set(key, {
      uuid: m.uuid, title, can, miss, gain, runs: next && !(single && gain < need) ? Math.ceil(need / gain) : null, minutes: m.minutes ?? null, perHour: m.minutes > 0 ? Math.round((gain / m.minutes) * 60) : null,
      pay: net, rough, cost: m.cost || null, illegal: !!m.illegal, onceOnly: single, systems: [...m.systems], variants: 1,
      needs: shut ? mine.name : null, opensAt: shut ? mine.min : null, alsoNeeds: also, afterOthers: !!(m.before?.length || m.hasPrerequisites), ...marksOf(m),
    });
  }
  // What can be done again and again comes first, then what comes only once and is not enough, then what is closed for now.
  const later = (j) => (j.can === 'no' || (j.afterOthers && !canTake(j)) ? 2 : next && j.runs == null ? 1 : 0);
  const biggest = (a, b) => b.gain - a.gain || (a.minutes ?? Infinity) - (b.minutes ?? Infinity) || a.title.localeCompare(b.title);
  const quickest = (a, b) => (b.perHour ?? -1) - (a.perHour ?? -1) || biggest(a, b);
  const short = !!next && jobs.size > 0 && !again && [...once.values()].reduce((sum, gain) => sum + gain, 0) < need;
  return { rep: have, rank, next, need, short, jobs: [...jobs.values()].sort((a, b) => later(a) - later(b) || (by === 'hour' ? quickest : biggest)(a, b)), locked: [...locked.values()].sort((a, b) => a.opensAt - b.opensAt || biggest(a, b)) };
}

/** From a plan: the jobs that lead up to the next rank, open to the player, with nothing to pay and on offer now. One that comes only once counts as a single run if it is enough alone. The fewest runs first, then what is open for sure, at home, short and well paid. */
function waysUp({ jobs, need }, home = null) {
  const sure = (j) => (j.can === 'yes' ? 0 : 1);
  const near = (j) => (j.systems.includes(home) ? 0 : 1);
  return jobs.filter((j) => canTake(j) && !j.cost && !j.off && !j.older).map((j) => ({ ...j, runs: j.runs ?? (j.onceOnly && j.gain >= need ? 1 : null) })).filter((j) => j.runs)
    .sort((a, b) => a.runs - b.runs || sure(a) - sure(b) || near(a) - near(b) || (a.minutes ?? Infinity) - (b.minutes ?? Infinity) || (b.pay ?? 0) - (a.pay ?? 0));
}

module.exports = { slimFaction, buildTracks, repPlan, waysUp, labelFor, HIDDEN };
