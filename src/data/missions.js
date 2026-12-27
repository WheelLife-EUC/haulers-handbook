'use strict';
const { norm, isPlaceholder, realName } = require('./text');
const { wreckOf } = require('./steps');
const { wordsIn } = require('./search');
const TOKENS = [[/pickup/i, 'pickup'], [/drop/i, 'drop-off'], [/target/i, 'target'], [/location|destination|address/i, 'location'], [/ship/i, 'ship'], [/creature/i, 'creature']];
const HIDDEN_REP = 'Affinity'; // counted by the game but never shown, and no ranks are published for it

function cleanText(text) {
  return String(text ?? '')
    .replace(/<\/?EM\d*>/gi, '')
    .replace(/\[([^\]]+)\]/g, (_, t) => `(${(TOKENS.find(([re]) => re.test(t)) ?? [0, 'varies'])[1]})`)
    .replace(/~mission\(([^)]*)\)/gi, '(varies)')
    .replace(/[ \t]{2,}/g, ' ').replace(/ +\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const num = (n) => Math.round(n).toLocaleString('en-US');
const upTo = (a, b) => (a && a !== b ? `${num(a)} to ${num(b)}` : num(b));
const sentence = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const LEVELS = { VE: 'very easy', E: 'easy', M: 'medium', H: 'hard', VH: 'very hard', S: 'super', VeryEasy: 'very easy', Easy: 'easy', Medium: 'medium', Hard: 'hard', VeryHard: 'very hard', Super: 'super' };
const words = (text) => text.replace(/_/g, ' ').replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/\s+/g, ' ').trim();
const plain = (text) => { const list = words(text).split(' ').map((w) => (/^[A-Z]{2,}$/.test(w) ? w : w.toLowerCase())); return sentence(list.join(' ')); };

// How the guild's older bounties name the level that stands in a job's internal name.
const DANGER = { VeryEasy: 'Very Low-Risk Target', Easy: 'Low-Risk Target', Medium: 'Moderate-Risk Target', Hard: 'High-Risk Target', VeryHard: 'Very High-Risk Target', Super: 'Extreme-Risk Target' };
/** A title in readable form. A blank that could be anything is left out, together with the sign before it. */
function plainTitle(title, debug = null) {
  const level = /_(VeryEasy|Easy|Medium|Hard|VeryHard|Super)(?:_|$)/.exec(debug ?? '')?.[1];
  return cleanText(String(title ?? '').replace(/\[Danger\]/g, (blank) => DANGER[level] ?? blank)).replace(/\s*[-|#]*\s*\(varies\)/g, '').trim();
}

/** What is left of a text without the places and names the game fills in. */
const letters = (text) => text.replace(/\([a-z-]+\)/g, '').replace(/[^a-z]/gi, '');

const CODE = /^\s*\[([^\]|]*)(?:\|([^\]]*))?\]\s*$/;
/** Does the job have a name in the data, or only a blank that the game fills in? */
const hasName = (m) => !CODE.test(String(m.title ?? '')) && !!letters(plainTitle(m.title, m.debug));
const glued = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** Where the game fills in the whole name, the wiki makes one up from the job's code: "Bounty Nyx - Hard" is BountyHuntersGuild_Bounty_Nyx_Hard. */
const madeUp = (m) => glued(m.title).length > 5 && glued(m.debug).endsWith(glued(m.title));
/** These contracts of the guild all have the same name in the game's own texts. */
const isBounty = (m) => /^BountyHuntersGuild_Bounty_/.test(m.debug ?? '') && madeUp(m);
/** A few jobs are saved with only a code for a title. This turns the code into something readable. */
function makeTitle(m) {
  if (hasName(m)) return plainTitle(isBounty(m) ? 'Verified Bounty: [TargetName] | [Danger]' : m.title, m.debug);
  const code = CODE.exec(String(m.title ?? ''));
  const [, first = '', second = ''] = code ?? [];
  const part = /^title$/i.test(second) ? first.replace(/Description$/, '') : second;
  const level = /(?:Title)_?(VeryEasy|VeryHard|Easy|Medium|Hard|Super|VE|VH|E|M|H|S)$/.exec(part);
  const name = part.replace(/Title_?[A-Za-z]*$/, '');
  if (name) return `${plain(name)} job${level ? ` (${LEVELS[level[1]]})` : ''}`;
  const debug = String(m.debug ?? '').replace(/^PU_/, '');
  if (/invite/i.test(debug)) return `Invitation from ${m.giver || words(debug.split('_')[0])}`;
  const place = /_((?:Stanton|Pyro|Nyx)\d*[a-z]?)$/.exec(debug);
  const rest = place ? debug.slice(0, place.index) : debug;
  return rest ? `${plain(rest)}${place ? ` (${words(place[1])})` : ''}` : 'Untitled job';
}
const titles = new WeakMap(); // a job -> its title. Every list asks for the same few thousand again and again
const titleFor = (m) => titles.get(m) ?? titles.set(m, makeTitle(m)).get(m);

const SHORTEST = 5; // words. Fewer is a name or a note that landed in the wrong field, not a briefing
/** The briefing in readable form, or null for the many jobs whose data holds a blank there. */
function briefingOf(m) {
  if (!realName(m.description)) return null;
  const text = cleanText(m.description);
  return text.split(/\s+/).length < SHORTEST || text === titleFor(m) || !letters(text) ? null : text;
}

/** What a job pays: the amount it lists or, for most jobs, what comes out when the game's own sum is done (pay.js). `rough` is a figure that can be far off. */
function payOf(m) {
  if (m.versions) return { pay: m.versions.pay, about: m.versions.payMin !== m.versions.payMax, rough: false }; // the middle of all its versions
  const listed = m.rewardMax || m.rewardMin || null;
  const about = !listed && !!m.payAbout;
  return { pay: listed ?? m.payAbout ?? null, about, rough: about && !!m.payRough };
}
/** What is left of it in aUEC once the job's own price is off. Prison merits are not money. */
function earnings(m) {
  const { pay, about, rough } = m.currency === 'MER' ? { pay: null, about: false, rough: false } : payOf(m);
  return { pay, about, rough, net: pay == null ? null : pay - (m.cost || 0) };
}
/** The least and the most a job can pay. */
function payRange(m) {
  if (m.versions) return [m.versions.payMin, m.versions.payMax];
  const { pay, about } = payOf(m);
  return about ? [pay, pay] : [m.rewardMin || m.rewardMax, m.rewardMax || m.rewardMin];
}
const payText = (m) => payAcross([m]);
/** What jobs pay that share a title. On the game's screen nobody can tell which of them it is, so the least and the most are named. */
function payAcross(jobs) {
  const paid = jobs.filter((m) => payOf(m).pay && m.currency === jobs[0].currency); // prison merits and money are not one scale
  if (!paid.length) return 'Pay not listed';
  const ranges = paid.map(payRange);
  return `${paid.some((m) => payOf(m).about && !m.versions) ? 'About ' : ''}${upTo(Math.min(...ranges.map(([a]) => a)), Math.max(...ranges.map(([, b]) => b)))} ${paid[0].currency === 'MER' ? 'prison merits' : 'aUEC'}`;
}

// The bounty tiers, as the wiki's Bounty hunting page explains them.
const RISK = { VLRT: 'very low-risk target', LRT: 'low-risk target', MRT: 'medium-risk target', HRT: 'high-risk target', VHRT: 'very high-risk target', ERT: 'extreme-risk target, the highest tier: a very large ship with a heavy escort' };

const [ON, OFF] = ['\u0001', '\u0002'];
/** The game highlights what matters in a briefing. The whole sentence around a highlight makes the tip. */
function briefingTips(description) {
  const marked = cleanText(String(description ?? '').replace(/<EM\d*>/gi, ON).replace(/<\/EM\d*>/gi, OFF));
  const tips = [];
  let on = false;
  for (const line of marked.split('\n')) {
    for (const part of line.split(/(?<!(?<![A-Za-z])(?:Dr|Mr|Ms|Mrs|St|Lt|Sgt|Capt|Col|No|vs|approx)\.)(?<=[.!?][\u0002"'”)]*)\s+(?=[\u0001"'“(]*[A-Z0-9])/)) {
      let lit = '';
      for (const ch of part) { if (ch === ON) on = true; else if (ch === OFF) on = false; else if (on) lit += ch; }
      const text = part.replace(/[\u0001\u0002]/g, '').replace(/\s+/g, ' ').replace(/^[\s·•*-]+/, '').trim();
      if (letters(lit).length < 4 || text.split(' ').length < 5) continue;
      tips.push(sentence(text.length > 300 ? `${text.slice(0, 297).replace(/\s+\S*$/, '')}…` : text));
    }
  }
  return tips.slice(0, 8);
}

/** Every rank a job asks for. The wiki names one, without its ladder; the game files name them all. */
const needsOf = (m) => m.needs ?? (m.standing && !isPlaceholder(m.standing) ? [{ faction: null, scope: null, name: m.standing, min: m.minRep ?? null, max: m.maxRep ?? null }] : []);
const asksFor = (n) => n.min == null || n.min > 0; // everyone starts on the lowest rank

// The game rates its jobs in four ways, from 1 to 7. These are its own descriptions, in plain words.
const RATINGS = [
  { key: 'skill', name: 'Fighting', says: ['No fighting and little to do', 'No fighting to expect', 'Easy fights', 'Normal fights against computer enemies', 'Hard fights, or easy ones against players', 'For a group, or an expert in a fight', 'A battle between large groups'] },
  { key: 'focus', name: 'Focus', says: ['Runs by itself', 'Needs hardly any thought', 'Routine', 'A few moments need your full attention', 'Many things to watch at once', 'Very hard to manage alone', 'Too much for one person'] },
  { key: 'risk', name: 'Danger', says: ['Safe', 'You should get through without a scratch', 'Little danger', 'Your ship may be damaged or your cargo lost', 'You might die and your ship could blow up', 'Expect to die and lose the ship', 'Without help you and your ship are lost'] },
  { key: 'know', name: 'Know-how', says: ['For your first hour in the game', 'You can walk, shoot and use the mobiGlas', 'You can fly, dock and travel between planets', 'You know your way around the game', 'For experts', 'You know the best tactics', 'You know the game inside out'] },
];
const hardText = (hard) => (hard ? RATINGS.flatMap((r) => (hard[r.key] ? [{ name: r.name, level: hard[r.key], text: r.says[hard[r.key] - 1] }] : [])) : null);
/** Can one player do it, going by the game's own rating? Without a rating the answer is no, since nobody knows. */
const isSolo = (m) => !!m.hard && (m.hard.focus ?? 0) < 6 && (m.hard.skill ?? 0) < 6 && (m.hard.risk ?? 0) < 7;

// The wiki counts the enemies of a job, but not of what kind: on foot it counts groups of people. The job's own code name tells them apart.
// Held against the wiki's details for one job of each of 380 families in December 2026.
const FOOT = /Elim(?:inate)?(?:All|Spec|Boss)|_Mercenary|_FPS|Rockcracker|ShipHeist|BoardShip|Delving|_DC_|Sabotage|_Defend(?:_|$)|^SOO2$/;
/** How a job is fought: 'foot', 'ships' or 'both', and null if there is no telling. */
function fightOf(m) {
  const name = m.debug ?? '';
  const most = m.enemyMax || m.enemyMin || 0;
  if (/RecoverEncryptedData/.test(name)) return 'both';
  if (FOOT.test(name) && (most || /Elim/.test(name))) return 'foot';
  return !most || (most === 1 && /Salvage|RecoverCargo/.test(name)) ? null : 'ships'; // a single ship there is the wreck
}

/** Jobs that somebody could not finish, by the name the game has for them inside. With the day, because a patch can mend it. */
const TROUBLE = { __proto__: null, HH_OLP_AtoB_WTP_MedicalSupplies: "A player couldn't hand this in at Grim HEX on December 26, 2026. It may be broken." };
const troubleOf = (m) => TROUBLE[m.debug] ?? null;

/** Tips come only from the mission's own briefing and data. Nothing here is guessed strategy. What a job asks for is not among them: eligible.js says that. */
function missionTips(m, detail = null) {
  const tips = [];
  const say = (from, text) => { if (!tips.some((t) => t.text === text)) tips.push({ from, text }); };
  for (const text of briefingTips(m.description)) say('briefing', text);
  const risk = /\((VLRT|LRT|MRT|HRT|VHRT|ERT)\)/.exec(m.title ?? '');
  if (risk) say('data', `${risk[1]} means ${RISK[risk[1]]}.`);
  if (!hasName(m) || (madeUp(m) && !isBounty(m))) say('data', 'The game fills in the name of this job, so it is called something else in your mobiGlas.');
  const fight = fightOf(m);
  if (fight === 'ships') {
    const [a, b] = [m.enemyMin || m.enemyMax, m.enemyMax || m.enemyMin];
    say('data', b === 1 ? 'Expect one ship to appear.' : `Expect ${a === b ? a : `${a} to ${b}`} ships to appear, counting any you protect.`);
  } else if (fight) say('data', `You fight ${fight === 'both' ? 'in a ship and ' : ''}on foot here.`);
  if (m.defend) say('data', 'You have something to protect here, not only enemies to kill.');
  if (m.illegal) say('data', 'This job is marked illegal.');
  if (m.failIfCriminal) say('data', 'You fail if you become a criminal during it.');
  if (m.shareable) say('data', 'You can share it with your party. Friends can usually join even without the rank, and pay and points are split.');
  if (m.shareable === false) say('data', "You can't share it with a party.");
  if (m.versions) {
    const { count, payMin, payMax, scuMin, scuMax } = m.versions;
    say('data', `The game has ${num(count)} hauls like this one, with other goods and places. ${payMin === payMax ? 'Each pays' : 'They pay'} ${upTo(payMin, payMax)} aUEC for ${upTo(scuMin, scuMax)} SCU.`);
  }
  for (const h of m.hauling) {
    if (isPlaceholder(h.name)) continue;
    const top = h.max_amount ?? h.min_amount;
    if (h.unit && top) { say('data', `You move ${upTo(h.min_amount, top)} ${h.unit} of ${h.name}.`); continue; }
    say('data', top ? `Bring or move ${h.min_amount && h.min_amount !== top ? `${h.min_amount} to ${top}` : `up to ${top}`} × ${h.name}.` : `Involves ${h.name}.`);
  }
  const before = m.before ? [] : (detail?.prerequisite_groups ?? []).flatMap((g) => g.missions ?? []).map((x) => cleanText(x.title)); // only the wiki knows these, and only by name
  if (before.length) say('data', `Unlocks after: ${[...new Set(before)].slice(0, 4).join(', ')}${before.length > 4 ? ' and others' : ''}.`);
  const pools = detail?.blueprints ?? [];
  for (const p of pools) {
    const items = (p.items ?? []).map((i) => i.name).filter((n) => !isPlaceholder(n));
    if (items.length) say('data', `${p.drop_chance_percent ?? '?'}% chance of a blueprint from: ${items.slice(0, 8).join(', ')}${items.length > 8 ? ` and ${items.length - 8} more` : ''}.`);
  }
  if (!pools.length && m.hasBlueprints) say('data', 'Can reward a blueprint.');
  if (m.cooldown && (/hour|day/.test(m.cooldown) || Number(/(\d+) minutes/.exec(m.cooldown)?.[1]) >= 5)) say('data', `After you finish it, about ${m.cooldown} go by before it comes up again.`);
  return tips;
}

const read = new WeakMap(); // a job -> its title as a key, and the words the job is found by. Making these takes longer than all the rest of a list
function namesOf(m) {
  if (!read.has(m)) { const key = norm(titleFor(m)); read.set(m, { key, hay: `${key} ${norm([m.giver, m.faction, m.type, m.group].join(' '))}` }); }
  return read.get(m);
}
/** For the player all versions of a job with one title from one company are the same job. */
const nameOf = (m) => `${namesOf(m).key}|${m.faction ?? m.giver ?? ''}`;
const isMet = (n, needs) => !asksFor(n) || needs.some((k) => k.faction === n.faction && k.scope === n.scope && k.name === n.name && k.min >= n.min);
/** Is this version on offer again and again as soon as `m` is done: in the same star system, and with nothing to do or to reach that `m` does not bring along? */
const goesOnWith = (x, m) => !x.onceOnly && !x.illegal === !m.illegal && (x.board ?? null) === (m.board ?? null) && !!x.hasPrerequisites === (x.before?.length > 0) && x.systems.some((s) => m.systems.includes(s))
  && (x.before ?? []).every((g) => (g.count === 1 && g.any.includes(m.uuid)) || (m.before ?? []).some((had) => had.count === g.count && `${had.any}` === `${g.any}`)) && !(x.cost > (m.cost || 0)) && needsOf(x).every((n) => isMet(n, needsOf(m)));
/** Some companies hand out their first job once and then others under the very same name. For the player that job comes again and again, so the first one is marked with `repeats`. */
function withRepeats(missions) {
  const again = new Set([...Map.groupBy(missions, nameOf).values()].filter((list) => list.length > 1).flatMap((list) => list.filter((m) => m.onceOnly && list.some((x) => goesOnWith(x, m)))));
  return again.size ? missions.map((m) => (again.has(m) ? { ...m, repeats: true } : m)) : missions;
}
/** Is a job gone for good once it is done, and no other takes its place under its name? */
const comesOnce = (m) => !!m.onceOnly && !m.repeats;
function searchMissions(missions, query, { system = null, blueprintsOnly = false, legalOnly = false, solo = false, limit = 100 } = {}) {
  const words = wordsIn(query);
  const hits = [];
  for (const m of missions) {
    if (!(m.released || m.off) || (system && !m.systems.includes(system)) || (blueprintsOnly && !m.hasBlueprints) || (legalOnly && m.illegal) || (solo && !isSolo(m))) continue;
    const { key, hay } = namesOf(m);
    if (!words.every((w) => hay.includes(w))) continue;
    hits.push([words.length && words.every((w) => key.includes(w)) ? 0 : 1, m]);
  }
  return hits.sort((a, b) => a[0] - b[0] || a[1].title.localeCompare(b[1].title)).slice(0, limit).map((h) => h[1]);
}

/** What kind of work it is: the group the game puts it in. It lumps mining, salvage and some bounties together with other work, so those keep their own name. */
const OWN_NAME = new Set(['Mining', 'Salvage', 'Bounty Hunter']);
const kindOf = (m) => (m.group && !OWN_NAME.has(m.type) ? m.group.split(' - ')[0] : m.type ?? null);
/** What a row says about a job besides its numbers. */
const marksOf = (m) => ({ isNew: !!m.isNew, off: !!m.off, event: !!m.event, older: !!m.older, board: m.board ?? null, hard: m.hard ?? null, fight: fightOf(m), wreck: wreckOf(m) });
/** What the player has to come up with. A hauler is given the goods. */
const bringOf = (m) => (m.type === 'Hauling' ? [] : m.hauling.filter((h) => !isPlaceholder(h.name) && (h.max_amount ?? h.min_amount) > 0).map((h) => `${num(h.max_amount ?? h.min_amount)} ${h.unit ?? '×'} ${h.name}`));

/** What a job adds to each ladder. Some hand out two amounts for the same one, and both count. Points with nobody are on none. */
const gainsOf = (m) => [...Map.groupBy(m.reputation.filter((r) => r.amount > 0 && r.faction && r.scope && r.scope !== HIDDEN_REP), (r) => `${r.faction}|${r.scope}`).values()].map((list) => ({ ...list[0], amount: list.reduce((sum, r) => sum + r.amount, 0) }));
const repOf = (m) => Math.max(0, ...gainsOf(m).map((r) => r.amount));
const perHour = (value, minutes) => (value > 0 && minutes > 0 ? Math.round((value / minutes) * 60) : null);

const CAN = ['yes', 'likely', 'ask', 'no']; // from open to shut
const canTake = (x) => x.can === 'yes' || x.can === 'likely';
/** Which jobs a player wants to see: all, what they can take, what is one step away, or what hangs on something they could tell. It inherits nothing, or "constructor" would be one of them. */
const isNear = (x) => !canTake(x) && x.near;
const MINE = { __proto__: null, can: canTake, near: isNear, ask: (x) => x.can === 'ask' && !x.blind && !x.near };
/** How far a job is from the player: they can take it, one step away, hanging on something they could tell, on something nobody can tell, or shut. */
const reach = (x) => (canTake(x) ? 0 : x.near ? 1 : x.can !== 'ask' ? 4 : x.blind ? 3 : 2);
// An order by a number, those without one last. Neither says anything about two that both have none.
const least = (a, b) => (a ?? Infinity) - (b ?? Infinity);
const most = (a, b) => (b ?? -Infinity) - (a ?? -Infinity);
/** What an hour of a job brings as long as nobody knows the way to its start. */
const payHour = (m) => ({ perHour: perHour(earnings(m).net, m.minutes), counted: null, guessed: false, start: null, own: null, way: null });

/**
 * Jobs ranked by one number. Jobs that don't list that number are left out and counted, so the
 * list never pretends to cover everything. `look` checks a job for the player, `opens` counts the jobs that wait for one, `fit` says what it wants of a ship: { box, why, unknown },
 * and `hour` what an hour of it brings, the way to its start counted in: { perHour, start, own, way, rank }. By the hour the list goes by `rank`.
 * Many jobs come in several versions under one name. In the counts each is one job, by the version that is most open to the player. With `byName` each has one row, too, by its best version, first of those that the ship can do: `systems`
 * are those of that one and `also` those of the others. `missRank` has the pieces of `miss` where that is a rank. `apart` is what keeps versions of a name apart. Without `byName` only those with the same numbers share a row.
 * `whole` keeps the jobs without the number, after the others. `kinds` says for each kind how many names the list has of it, whichever `type` is picked, and `hidden` how many `legalOnly` leaves out.
 */
function rankJobs(missions, {
  by = 'pay', system = null, type = null, legalOnly = false, solo = false, minutes = null, query = '', limit = 100, mine = '', whole = false, eventsLast = false, byName = false, apart = () => null,
  look = () => ({ can: null, miss: null, near: false, blind: false }), opens = () => null, isDone = () => false, hour = payHour, fit = () => ({ box: null, why: null, unknown: false }),
} = {}) {
  const jobsIn = (list) => new Set(list.map((x) => x.job));
  const ofType = (list) => (type ? list.filter((x) => kindOf(x.m) === type) : list);
  /** What the player wants to see of a list. A job with an open version is not one step away, and one with an open or a near one has nothing to tell first. */
  function wanted(list) {
    if (!MINE[mine]) return list;
    const open = mine === 'can' ? null : jobsIn(list.filter((x) => canTake(x.you) || (mine === 'ask' && x.you.near)));
    return list.filter((x) => MINE[mine](x.you) && !open?.has(x.job));
  }
  const all = searchMissions(missions, query, { system, solo, limit: Infinity }).filter((m) => !minutes || (m.minutes > 0 && m.minutes <= minutes))
    .map((m) => ({ m, title: titleFor(m), you: look(m), job: nameOf(m) }));
  const allowed = legalOnly ? all.filter((x) => !x.m.illegal) : all;
  const tab = wanted(allowed);
  const kept = ofType(tab);
  const names = jobsIn(kept);

  const live = kept.some((x) => !x.m.off); // what is switched off is no part of the numbers, unless the list holds nothing else
  const counts = (x) => (x.value != null || by === 'name') && !(live && x.m.off);
  const late = (a, b) => !!a.m.off - !!b.m.off || !!a.m.older - !!b.m.older || (eventsLast && !!a.m.event - !!b.m.event);
  const nearer = (a, b) => !!b.time.own - !!a.time.own || least(a.time.way?.jumps, b.time.way?.jumps) || least(a.time.way?.minutes, b.time.way?.minutes);
  /** Which of two versions stands for both. */
  const first = (a, b) => late(a, b) || reach(a.you) - reach(b.you) || !!a.fit.why - !!b.fit.why || a.fit.unknown - b.fit.unknown || most(a.order, b.order) || CAN.indexOf(a.you.can) - CAN.indexOf(b.you.can) || most(a.rank, b.rank) || nearer(a, b) || least(a.m.minutes, b.m.minutes) || (a.m.cost || 0) - (b.m.cost || 0);
  // Without `byName` the numbers keep versions apart. What a job opens is the same for every version of it.
  const key = ({ m, title, job, value }) => (byName ? [job, apart(m)] : by === 'opens' ? [title, m.faction ?? m.giver, m.off] : [title, m.faction ?? m.giver, value, m.minutes, m.illegal, m.off, !!m.older, m.board]).join('|');
  const rated = kept.map((x) => {
    const money = earnings(x.m);
    const gain = repOf(x.m) || null;
    const { rank = null, ...time } = hour(x.m);
    const value = { __proto__: null, pay: money.net, payHour: time.perHour, rep: gain, repHour: perHour(gain, x.m.minutes), opens: opens(x.m.uuid) || null }[by] ?? null;
    return { ...x, money, gain, time, fit: fit(x.m), value, rank: rank ?? time.perHour, order: by === 'payHour' ? rank ?? value : value };
  });
  const best = (versions) => versions.reduce((one, x) => (first(x, one) < 0 ? x : one));
  /** In a list that leaves out what lacks the number, a version that has it speaks for the name, or the name would be gone with the one that is open. */
  const rows = [...Map.groupBy(rated, key).values()].map((versions) => { const some = query || whole ? [] : versions.filter(counts); return { ...best(some.length ? some : versions), versions }; });
  const counted = jobsIn(rows.filter(counts)).size;
  const listed = rows.filter((x) => counts(x) || query || whole || !counted); // someone looking for a job by name wants to find it anyway, and so does someone whose list would be empty

  const open = jobsIn(allowed.filter((x) => canTake(x.you)));
  const settled = jobsIn(allowed.filter((x) => canTake(x.you) || x.you.near));
  const said = (MINE[mine] ? ofType(allowed) : listed).filter((x) => x.you.can === 'ask');
  const asks = jobsIn(said.filter((x) => !x.you.blind)).difference(settled); // it takes something the player hasn't told the helper yet
  const blind = jobsIn(said.filter((x) => x.you.blind)).difference(settled).difference(asks); // nobody can tell from here
  listed.sort((a, b) => late(a, b) || most(a.order, b.order) || (by === 'name' ? 0 : a.value != null ? least(a.m.minutes, b.m.minutes) : counted ? 0 : (b.gain ?? 0) - (a.gain ?? 0)) || a.title.localeCompare(b.title));
  const row = ({ m, title, job, you, money: { pay, about, rough, net }, gain, time, fit: { box, why, unknown, unknownKit = null }, value, versions }) => {
    const systems = [...new Set(versions.flatMap((x) => x.m.systems))];
    return {
      uuid: m.uuid, title, can: you.can, near: isNear(you) && !open.has(job), miss: you.miss, missRank: you.missRank ?? null, opens: opens(m.uuid), did: isDone(m.uuid), value, pay, about, rough, cost: m.cost || null, net, gain, minutes: m.minutes ?? null,
      ...time, box, why, unknownBox: unknown, unknownKit, from: m.faction ?? m.giver ?? null, type: kindOf(m), illegal: !!m.illegal, onceOnly: comesOnce(m), hasBlueprints: !!m.hasBlueprints, standing: needsOf(m).find(asksFor)?.name ?? null, bring: bringOf(m),
      systems: byName ? [...m.systems] : systems, also: byName ? systems.filter((s) => !m.systems.includes(s)) : [], variants: versions.length, ...marksOf(m),
    };
  };
  return {
    rows: listed.slice(0, limit).map(row), counted, total: names.size, unread: asks.size, blind: blind.size, hidden: legalOnly ? jobsIn(ofType(wanted(all))).difference(names).size : 0,
    kinds: [...Map.groupBy(tab, (x) => kindOf(x.m))].filter(([name]) => name).map(([name, list]) => ({ name, count: jobsIn(list).size })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}

const LADDER = ['Intro', 'Very easy', 'Easy', 'Medium', 'Hard'];
const STARS = ['Stanton', 'Pyro', 'Nyx'];
/** A wreck that is for sale says in its name how hard it is to strip and in which star system it lies: "Pyro Region A Lawful Salvage - Very Easy". Null for both when it has another name. */
function claimOf(title) {
  const [, where = null, level = null] = /^(Stanton|Pyro|Nyx).* Lawful Salvage - (Intro|Very Easy|Easy|Medium|Hard)$/.exec(title ?? '') ?? [];
  return { level: level && sentence(level.toLowerCase()), where };
}
/** Rows of claims as a board: one level opens the next, each in three star systems. Those with another name come after them, the cheapest first. `next` marks the one to buy now: the cheapest that is open in `home`, else anywhere. */
function claimBoard(rows, home) {
  const list = rows.map((r) => ({ ...r, ...claimOf(r.title) }));
  const cheap = (a, b) => a.cost - b.cost || CAN.indexOf(a.can) - CAN.indexOf(b.can);
  const open = list.filter(canTake).sort(cheap);
  const next = open.find((r) => r.systems.includes(home)) ?? open[0];
  return list.map((r) => ({ ...r, next: r === next })).sort((a, b) => !a.level - !b.level || LADDER.indexOf(a.level) - LADDER.indexOf(b.level) || STARS.indexOf(a.where) - STARS.indexOf(b.where) || cheap(a, b) || a.title.localeCompare(b.title));
}

const LASTS = { d: 1440, h: 60, m: 1, s: 1 / 60 }; // minutes
/** How many minutes go by before a job comes up again for whoever finished it. Null if nothing says so. */
function waitOf({ cooldown }) {
  const parts = [...String(cooldown ?? '').matchAll(/(\d+(?:\.\d+)?) ?([dhms])/g)];
  return parts.reduce((n, [, much, unit]) => n + much * LASTS[unit], 0) || null;
}

module.exports = { troubleOf, comesOnce, withRepeats, waitOf, cleanText, titleFor, briefingOf, payOf, payText, payAcross, earnings, missionTips, nameOf, searchMissions, rankJobs, claimOf, claimBoard, gainsOf, needsOf, asksFor, hardText, isSolo, kindOf, marksOf, canTake, CAN };
