// What the pages about ranks share: what a company is called, how its ladder is drawn, what one has to know of a job in a few words, and Ranks itself: all companies at the left, one of them opened at the right.
import { and, answer, block, buttons, card, facts, few, fold, h, inline, kept, link, links, main, minutes, note, num, numberField, onlyIn, OPEN_JOB, ownKeys, pick, picture, plural, ranks, rows, sceneFor, small, start, steps, system, table, tabs } from '../parts/index.mjs';
import { movedNote, movedOf, patchName } from './shared-home.mjs';
import { sceneOf } from './shared-jobs.mjs';

// --- Companies and their ladders. t: a ladder of repTracks(), nextRanks() or repPlan(), all: every ladder there is ---
/** A company is named with the ladder that is meant only if it has several and the name does not say it already: "Covalex, hauling", but "Shubin Interstellar" and "Eckhart Security". */
export const named = (t, all) => (all.some((x) => x.faction === t.faction && x.id !== t.id) && !t.faction.toLowerCase().includes(t.label.toLowerCase()) ? `${t.faction}, ${t.label.toLowerCase()}` : t.faction);
/** The company inside a sentence: "with Covalex", "with the Mercenary Guild". */
export const whom = (t) => (/ (Guild|Club)$/.test(t.faction) ? `the ${t.faction}` : t.faction);
/** "in hauling", where the points count for one kind of work of a company that has several ladders. */
export const inWork = (t, all) => (named(t, all) === t.faction || t.label === 'Standing' ? '' : ` in ${t.label.toLowerCase()}`);
/** The large line of a rank that is so many jobs away: { words: 'One more job', rest: 'makes you Member with Covalex' }. */
export const jobsTo = (runs, rank, t = null) => ({ words: `${few(runs, true)} more ${runs === 1 ? 'job' : 'jobs'}`, rest: `${runs === 1 ? 'makes' : 'make'} you ${rank}${t ? ` with ${whom(t)}` : ''}` });
/** The star system a job has to name beside it: another one than the player is in, or its only one where nobody knows the place. */
export const elsewhere = ({ systems = [] }, home) => (systems.length && (home ? !systems.includes(home) : systems.length === 1) ? systems[0] : null);
/** How far a rank of nextRanks() is, as a row counts it: "1 job in Nyx". */
export const jobsAway = ({ runs, job }, view) => { const there = runs && elsewhere(job, view.me.place?.system); return runs ? { number: plural(runs, 'job'), unit: there && `in ${there}` } : { age: h('span.quiet', 'none open yet') }; };
/** What nextRanks() is asked with. With Guide me on it answers from the own star system, until somebody presses "Look everywhere". A row says in `guided` which system that is, where it changed the answer. */
export const anywhere = (view) => (view.params.everywhere ? { guided: false } : {});
export const onlyNote = (view, only) => only && note({ sign: 'helmet', words: onlyIn(only), buttons: [{ words: 'Look everywhere', go: () => view.set({ everywhere: true }) }] });
/** The ladder of a company as ranks() takes it. What nobody told is not known, and never zero. */
export const ladder = (t, all, more = {}) => ({ name: named(t, all), have: t.rep ?? null, steps: t.ranks.map((r) => ({ name: r.name, at: r.min })), ...more });

// --- Jobs ---
/** The dash of a title stays at the end of its line. */
export const whole = (title) => title.replace(/ - /g, '\u00a0- ');
/** The pay as a card takes it. */
export const pay = ({ net, rough }) => (net == null ? { says: 'Pay not listed' } : { number: `${rough ? '~' : ''}${num(net)}`, unit: 'aUEC' });
/** The picture in the card of a job: crates for a load, else what stands behind its own page. */
export const jobPicture = (job) => (/^(Hauling|Delivery|Collection)$/.test(job.type) ? 'crates' : sceneOf(job));
/** Two different pictures for one job: one behind the page, one in its card. In another star system the gate that leads there stands in the card. */
const pictures = (job, away) => { const behind = sceneOf(job); const own = jobPicture(job); return { behind, beside: away ? 'gate' : behind !== own ? own : own === 'cockpit' ? 'hangar' : 'cockpit' }; };
/** The load of a job against the hold of the ship one flies: "28 to 32 SCU, fits your Cutlass Black". */
function loadOf({ load: [least, most], hold, ship }, view) {
  const load = `${least === most ? num(most) : least ? `${num(least)} to ${num(most)}` : `up to ${num(most)}`} SCU`;
  return !ship ? { words: `${load}. Which ship do you fly?`, go: () => view.ask('ship') } : hold == null ? { words: load } : hold >= most ? { words: `${load}, fits your ${ship}` } : hold >= least && hold > 0 ? { words: `${load}, your ${ship} holds ${num(hold)}` } : { words: `${load}, more than your ${ship} holds`, tone: 'care' };
}
/** What one has to know of a job of mission() before one takes it, each in one short line: how long, the load, where it is on offer. home: the star system one is in. */
export function jobFacts({ check, minutes: long, systems, onceOnly }, view, home = null, most = 3) {
  const of = (kind) => check?.checks.find((c) => c.kind === kind); const [cargo, place] = [of('cargo'), of('place')]; const there = elsewhere({ systems: systems ?? [] }, home);
  return [
    long && { sign: 'clock', words: `About ${minutes(long)}` },
    cargo && { sign: 'crate', ...loadOf(cargo, view) },
    there && (home || !place) && { sign: 'jump', words: `In ${there}` },
    place && { sign: 'pin', words: start(place.text.replace(/^On offer /, '')) },
    onceOnly && { sign: 'once', words: 'Only once' },
  ].filter(Boolean).slice(0, most);
}
/** What the next rank opens, for the plate of a picture. */
export const opensPlate = (rank, { count = 0, pay: most = null } = {}) => (count > 0 ? { number: `${rank} opens ${plural(count, 'more job', 'more jobs')}`, words: most ? `up to ${num(most)} aUEC` : null } : null);

/** Which picture shows this kind of goal; one of the player's own is shown by where it came from. */
const GOALS = { Basics: 'city-night', Money: 'freight', Mining: 'rocks', Salvage: 'wreck', Combat: 'fight', Crafting: 'workshop', Contracts: 'station', Trades: 'station', Ships: 'hangar', Story: 'bunker', Loot: 'lights', Boss: 'worm', Exploring: 'platforms', blueprints: 'workshop', reputation: 'station', ships: 'hangar', search: 'freight', missions: 'convoy' };
export const goalPicture = ({ kind, from }) => GOALS[kind ?? from?.screen] ?? 'convoy';

// --- What the helper does not know yet ---
/** How a rank gets from the game into the helper, in three steps. */
export const HOW_TO_READ = (view) => [{ title: 'Press [F1] in the game, then Rep' }, { title: 'Pick a company' }, { title: view.settings.keys?.page ? `Press ${ownKeys(view.settings.keys.page, { caps: true })}` : 'Press the key for reading' }];
/** Said in place of what stands on the list of companies while it is on its way. Lists that could not be loaded are said by the line of the frame, with the way to try again. */
export const onTheWay = (view, more = '') => (['ranks', 'jobs'].map(view.missing).find(Boolean) === 'coming' ? note({ sign: 'clock', words: 'Companies and their ranks are on their way.', line: `They come in by themselves, this page fills in then.${more}` }) : null);

// --- Ranks: every company there is, and one of them opened. The pages Ranks and One ladder are both made of this ---
const LISTED = 5; // so many companies stand at the left, all the others in the whole table
const WAYS = 2; const HIGH = 4; // other ways up beside the best one, in the tall window as many as its card has room for; all of them behind "Show all"
const FIRST = 4; // rows of a list of jobs before the whole table
const LOWEST = -100000; // whoever works against somebody drops below zero
const BEYOND = 10; // times the highest rank: more points than that are a slip of the finger
const RANKS = ['progress', { tab: 'ranks' }]; const readFirst = (id = null) => ['progress', { tab: 'you', read: true, ...(id && { first: id }) }]; const toJob = (uuid) => ['jobs', { tab: 'job', id: uuid }];
const NOTHING = { id: null, all: null, q: null, jobs: null, from: null }; // what is open is shut before something else is opened
const fits = (t, text) => { const all = [t.faction, t.label, ...(t.members ?? [])].join(' ').toLowerCase(); return text.toLowerCase().split(/\s+/).every((w) => all.includes(w)); };
const told = (t) => t.rep != null;

export async function loadRanks(view) {
  const { params } = view; const legalOnly = !!view.settings.legalOnly && !params.outlaws; const home = view.me.place?.system ?? null;
  const [all, next, you, goals, { versions }] = await Promise.all([view.call('repTracks'), view.call('nextRanks', { legalOnly, ...anywhere(view) }), view.call('you'), view.call('goals'), view.call('boot')]);
  const seen = all.filter((t) => !legalOnly || t.lawful !== false); const hits = params.q ? seen.filter((t) => fits(t, params.q)) : seen; const exact = hits.filter((t) => t.faction.toLowerCase() === params.q?.toLowerCase()); const [one, ...more] = exact.length ? exact : hits;
  // An address of before names a company by its name: the one that is meant is opened, several are shown as a table. Without a name it is the closest one.
  const closest = view.form === 'narrow' ? null : next.find((r) => r.job) ?? next[0] ?? seen.find(told);
  const id = params.all ? null : params.id ?? (params.q ? (more.length ? null : one?.id) : closest?.id) ?? null;
  const t = all.find((x) => x.id === id) ?? null; const lawful = legalOnly && t?.lawful !== false; const of = { legalOnly: lawful }; // an outlaw company that was opened on purpose is shown with its jobs
  const [plan, opened, mine] = t ? await Promise.all([view.call('repPlan', id, { by: params.by ?? 'runs', ...of }), view.call('opens', id, of), lawful === legalOnly ? next : view.call('nextRanks', { ...of, ...anywhere(view) })]) : [];
  const own = id ? mine?.find((r) => r.id === id) : next[0]; const best = id ? own?.job ?? null : null;
  // With Guide me on the ways up are those of the own star system as well, unless the best one is somewhere else or there is none.
  const guide = view.guided && !params.everywhere ? home : null; const near = guide && !(best && elsewhere(best, guide)) ? plan?.jobs.filter((j) => !elsewhere(j, guide)) : null; const jobs = near?.length ? near : plan?.jobs ?? [];
  const only = next[0]?.guided ?? own?.guided ?? (jobs.length < (plan?.jobs.length ?? 0) || (guide && next.some((r) => r.job && elsewhere(r.job, guide))) ? guide : null);
  const first = !plan?.next || !told(t) || t.rep < 0 || best ? null : plan.first; // where no open job is enough, one begins with the job that most others wait for
  const work = best ?? first ?? jobs[0]; // where nothing can be planned yet, the first job that raises it shows what one does for them
  return { all, seen, hits, next, only, known: you.ranks, moved: await movedOf(view, you.ranks.moved), patch: patchName(versions.update?.patch), newer: !!versions.update?.newer, id, t, plan: plan && { ...plan, jobs }, opened, best, first, job: work ? await view.call('mission', work.uuid) : null, home,
    whole: !!params.all || (!!params.q && !id), goal: t && (goals.own.find((g) => g.from?.id === id && g.steps.some((s) => s.rank?.name === plan.next?.name))?.id ?? null) };
}

/** What the list says of a company: which rank comes next. How far one is stands in the ladder under it. */
const standing = (t) => (!told(t) ? `${plural(t.jobs, 'job')}, rank not known` : t.rep < 0 ? 'Hostile, below zero' : t.next ? `to ${t.next.name}` : `${t.rank?.name ?? 'No rank'}, the highest rank`);
/** Every rank nobody told counts as none. */
export const noneOf = (view, words) => async () => { await view.call('setRepAll', true); view.toast(words, { undo: () => view.call('setRepAll', false) }); };

/** What "Legal only" leaves out here, with the way to it and back. */
function outlaws(view, { all, seen, t }) {
  const hidden = all.filter((x) => !seen.includes(x) && x !== t).length;
  return hidden ? { sign: 'noeye', words: `${plural(hidden, 'outlaw company', 'outlaw companies')} hidden`, key: 'outlaws', hint: 'Show them', go: () => view.set({ ...NOTHING, all: true, outlaws: true }) }
    : view.params.outlaws && view.settings.legalOnly && { sign: 'noeye', words: 'Hide outlaw companies', key: 'outlaws', go: () => view.set({ outlaws: null }) };
}

/** The list at the left: what is closest first, then what the helper does not know, the companies with the most jobs before the others. Its order stays while the page is open, whatever is noted meanwhile. */
function companies(view, { all, seen, next, known, t: open, id, whole: table_ }) {
  const nth = (t) => next.findIndex((r) => r.id === t.id) >>> 0; const order = kept(`order ${!!view.params.outlaws}`, null);
  order.value ??= [...seen].sort((a, b) => told(b) - told(a) || nth(a) - nth(b) || (told(a) ? 0 : b.jobs - a.jobs) || a.faction.localeCompare(b.faction)).map((t) => t.id);
  const list = order.value.map((x) => seen.find((t) => t.id === x)).filter(Boolean); const first = list.slice(0, LISTED); if (open && !first.includes(open)) first.unshift(open); const rest = list.filter((t) => !first.includes(t)).length;
  const row = (t) => { const r = next.find((x) => x.id === t.id); return { id: t.id, go: () => view.set({ ...NOTHING, id: t.id }), name: named(t, all), line: standing(t), ...(r && jobsAway(r, view)), drawn: t.ranks.length > 0 && ranks(ladder(t, all, { size: 'small', gain: r?.job?.gain, lost: t.rep < 0, key: `ladder ${t.id}` })) }; };
  return [
    () => { const box = rows({ about: 'Companies', key: 'companies', open: id, rows: first.map(row) }); return view.form === 'narrow' && !seen.some(told) ? block({ title: plural(seen.length, 'company', 'companies'), parts: box }) : box; }, // somebody new sees the question first there
    () => rest > 0 && !table_ && buttons([{ kind: 'small', words: plural(rest, 'more company', 'more companies'), key: 'all', go: () => view.set({ ...NOTHING, all: true }) }]),
    () => links([seen.some(told) && !known.all && known.known < known.of && { sign: 'eye', words: 'Read my ranks', go: readFirst() },
      (table_ || view.params.outlaws) && outlaws(view, { all, seen, t: open })].filter(Boolean), { at: 'foot' }), // counted where one looks at all of them
  ];
}

// --- Jobs that raise a rank ---
const isOpen = (j) => j.can === 'yes' || j.can === 'likely';
const CAN = { yes: 'check', likely: 'half', ask: 'question', no: 'close' };
const BOARD = { guild: 'on a Guild Hall board', local: 'on a notice board' };
const misses = (j) => (j.can === 'likely' ? 'most likely open' : isOpen(j) ? null : j.miss);
const paid = (j) => (j.pay == null ? null : `${j.rough ? '~' : ''}${num(j.pay)}`);
/** Every title once: three sizes of one job are one job. by: which of them stands for all of them, else it is the first. */
const once = (jobs, by = null) => [...Map.groupBy(jobs, (j) => j.title).values()].map((same) => (by ? [...same].sort(by) : same)[0]);
const better = (a, b) => (b.pay ?? 0) - (a.pay ?? 0);
/** What comes first for this player: what is in the own star system, then what is open for sure, then what pays best. */
const nearest = (home) => (a, b) => !!elsewhere(a, home) - !!elsewhere(b, home) || (b.can === 'yes') - (a.can === 'yes') || better(a, b);
const waits = ({ asks }) => `${plural(asks, 'job waits', 'jobs wait')} for it`;
/** The first jobs of a rank that cannot be planned for yet: what each gives, and what it asks for. */
const jobRows = (jobs, most, { home, first }) => rows({ about: 'Jobs that raise it', key: 'jobs', rows: once(jobs, nearest(home)).sort((a, b) => (b.title === first?.title) - (a.title === first?.title)).slice(0, most).map((j) => { const there = elsewhere(j, home); return { id: j.uuid, go: toJob(j.uuid), sign: CAN[j.can], name: whole(j.title), line: [j.title === first?.title && waits(first), misses(j) ?? (paid(j) ? `${paid(j)} aUEC` : 'pay not listed'), j.onceOnly && 'only once', there && system(there)].filter(Boolean), number: `+${num(j.gain)}` }; }) });
/** All of them with everything one compares them by. later: they are the jobs of one rank ahead, so what they miss is said above them. */
const jobTable = (jobs, { about, key, first, next = null, later = false }) => table({ about, key, first,
  heads: [{ id: 'job', words: 'Job' }, { id: 'gives', words: 'Gives', side: 'right' }, next && { id: 'runs', words: 'Jobs', side: 'right', sort: 'up' }, jobs.some((j) => j.perHour) && { id: 'hour', words: 'Points an hour', side: 'right' }, { id: 'pay', words: 'Pays', side: 'right' }, { id: 'system', words: 'System', not: 'narrow' }].filter(Boolean),
  rows: jobs.map((j) => ({ id: j.uuid, go: toJob(j.uuid), sign: later ? null : CAN[j.can], cells: {
    job: { words: whole(j.title), value: j.title, line: [!later && misses(j), j.alsoNeeds && 'asks for more', j.cost && `costs ${num(j.cost)} to start`, BOARD[j.board], j.isNew && 'new', j.onceOnly && 'only once', j.variants > 1 && `${j.variants} versions`, j.event && 'event job', j.off && 'switched off right now', j.older && 'old job list', j.illegal && 'against the law'].filter(Boolean).join(', ') },
    gives: { words: `+${num(j.gain)}`, value: j.gain }, runs: { words: j.runs && plural(j.runs, 'job'), value: j.runs, none: j.onceOnly ? 'only once' : '' }, hour: { words: j.perHour && num(j.perHour), value: j.perHour, line: j.perHour && `${minutes(j.minutes)} each`, none: 'time not known' },
    pay: { words: paid(j), value: j.pay, none: 'not listed' }, system: { words: j.systems.length ? inline(j.systems.map((s) => system(s))) : null, value: j.systems.join(' '), none: 'not known' } } })) });

/** One company: what brings the next rank, its whole ladder, the best job and the other ways, who they are. level: 1 where this is the page, 2 where it is what is open in the list. */
function company(view, d, level) {
  const { t, plan, best, first, job, opened, all, home } = d; const { next, rep } = plan; const known = told(t); const lost = rep < 0; const { by = 'runs' } = view.params; const from = Number(view.params.from ?? NaN);
  const where = `with ${whom(t)}${inWork(t, all)}`; const before = d.known.all && !rep ? null : t.rep; // a rank that only counts as none was never told
  const say = async (value, words) => { view.stay({ id: t.id }); await view.call('setRep', t.id, value); view.toast(words, { undo: () => view.call('setRep', t.id, before) }); };
  const large = (words, rest = null, lines = []) => () => answer({ at: 'scene', level, over: named(t, all), by: [t.lawful === false && 'Outlaw company', ...(known && !lost && t.ranks.length ? [t.rank?.name, next ? `${num(rep)} of ${plural(next.min, 'point')}` : plural(rep, 'point')] : [])].filter(Boolean), words, rest, lines });
  const start_ = first ?? plan.jobs.find(isOpen); const begin = start_ && (() => main({ ...OPEN_JOB, ...(!first && { words: 'Open the first job' }), go: toJob(start_.uuid) })); // where no job is enough, one still begins with what is open
  const back = lost ? once(plan.jobs.filter(isOpen)).length : 0; // some jobs are given to anybody, also to somebody below zero
  const goal = () => buttons([d.goal ? { sign: 'goal', words: 'In your goals', key: 'goal', go: ['progress', { tab: 'goal', id: d.goal }] } : { sign: 'goal', words: 'Add to goals', key: 'goal', go: async () => { view.stay({ id: t.id }); await view.call('addGoalFrom', 'rank', t.id); view.toast('Added to your goals.', { button: { words: 'Open goals', go: ['progress', { tab: 'goals' }] } }); } }]);
  const right = !t.ranks.length ? [large('No ranks are known for this one', null, ['So there is no telling how much is enough.'])]
    : !known ? [large('Which rank do you have?', null, ['Press it below.']), () => main({ sign: 'eye', words: 'Read it off the game', go: readFirst(t.id) }), () => buttons([{ words: 'I have none', key: 'zero', go: () => say(0, `Noted: no rank yet ${where}.`) }])]
    : lost ? [large('You are below zero', back ? `but ${plural(back, 'job')} still ${back === 1 ? 'brings' : 'bring'} points` : 'so they give you no work', t.below?.back ? ['Your standing climbs back by itself.', `From the very bottom that takes about ${t.below.back}.`] : back ? [] : ['It does not get better by itself.', 'That is what the game files say.']), begin].filter(Boolean)
    : !next ? [large('You have the highest rank')]
    : best ? [large(...Object.values(jobsTo(best.runs, next.name))), () => main({ ...OPEN_JOB, go: toJob(best.uuid) }), goal]
    : [large('No job open to you', `leads to ${next.name} yet`, [`You need ${plural(plan.need, 'more point', 'more points')}.`, first && `Begin with "${first.title}": ${waits(first)}.`].filter(Boolean)), begin, goal].filter(Boolean);

  // What each rank ahead opens. For the next one every job was checked, for those after it they are the jobs that ask for this rank; they may ask for more.
  const later = Map.groupBy(plan.locked, (j) => j.opensAt); const opens = (r) => (!known || lost || r.min <= rep ? null : r.min === next.min ? opened : { count: once(later.get(r.min) ?? []).length, pay: Math.max(0, ...(later.get(r.min) ?? []).map((j) => j.pay ?? 0)) });
  const rank = (r) => say(r.min, `Noted: ${r.name} ${where}.`);
  // Every rank by its name, also where the ladder has no room for all of them. What is typed or turned moves the mark, and is noted once, as the window closes; Escape leaves everything as it was.
  const type = (e) => {
    const mine = (points) => (points == null ? null : t.ranks.findLast((r) => points >= r.min)?.min); let note_ = null; let end = null;
    const names = (points) => pick({ about: 'Your rank', key: 'rank', value: mine(points), rows: t.ranks.map((r) => ({ value: r.min, words: r.name, line: num(r.min) })), onpick: (min) => close(min === mine(t.rep) ? null : () => rank(t.ranks.find((r) => r.min === min))) });
    let shown = names(t.rep); const close = (say_) => { note_ = say_; box.close(); };
    const turned = (n) => { const points = n ?? t.rep; const now = names(points); shown.replaceWith(now); shown = now; note_ = points === t.rep ? null : () => say(points, `Noted: ${plural(points, 'point')} ${where}.`); if (end === 'noted') note_?.(); }; // a number typed right before the window closed comes a moment after it
    const box = small({ at: e.currentTarget, title: `Your rank ${where}`, onclose: () => { end ??= 'noted'; if (end === 'noted') return note_?.(); }, content: [shown, h('p.quiet', 'Or type the points the game shows.'), numberField({ hint: 'Your points', key: 'points', value: t.rep, min: LOWEST, max: BEYOND * t.ranks.at(-1).min, step: 10, whole: true, onvalue: (n) => end !== 'left' && turned(n), onenter: () => box.close() }), known && buttons([{ kind: 'small', words: "I don't know it", key: 'unknown', go: () => close(() => say(null, `Your rank ${where} is not known any more.`)) }])] });
    box.el.addEventListener('keydown', (x) => { if (x.key === 'Escape') end = 'left'; });
  };
  const nth = (r) => `ranks opens ${t.ranks.indexOf(r)}`; const turn = (r) => view.set({ from: from === r.min ? null : r.min });
  const whole_ = () => t.ranks.length > 0 && card({ parts: [
    ranks({ ...ladder(t, all), gain: best?.gain ?? null, lost, onpick: known ? null : (i) => rank(t.ranks[i]), steps: t.ranks.map((r) => { const { count = 0, pay: most = null } = opens(r) ?? {}; return { name: r.name, at: r.min, words: count ? [h('span.unseen', `${r.name} `), h('span', { hint: most ? `up to ${num(most)} aUEC` : null }, `opens ${plural(count, 'job')}`)] : null, go: () => turn(r) }; }) }),
    !t.published && h('p.quiet', 'These ranks were read from what jobs ask for, so there may be others.'),
  ].filter(Boolean), link: { sign: 'write', words: known ? 'Wrong rank?' : 'Pick or type it', key: 'type', go: type } });
  const at = later.get(from) && t.ranks.find((r) => r.min === from); const inView = kept('jobs of a rank in view', null);
  const ahead = () => { // it opens under the ladder, which can be out of sight in a small window
    if (!at) { inView.value = null; return null; }
    const el = block({ title: `${at.name} opens ${plural(opens(at).count, 'job')}${opens(at).pay ? `, up to ${num(opens(at).pay)} aUEC` : ''}`, end: link({ sign: 'close', words: 'Shut', key: nth(at), go: () => turn(at) }), parts: jobTable(once(later.get(from), better), { about: `Jobs from ${at.name}`, key: `from ${from}`, first: 8, later: true }) });
    if (inView.value !== from) { inView.value = from; queueMicrotask(() => el.isConnected && el.scrollIntoView?.({ block: 'nearest' })); } return el;
  };

  // The other ways up: the fewest jobs first and of those the ones in the own star system, or what brings the most in an hour. Like the best one, none of them costs money to start, is switched off or stands only in an old list.
  const open_ = plan.jobs.filter((j) => isOpen(j) && j.runs != null && j.title !== best?.title && !j.cost && !j.off && !j.older); const hour = by === 'hour';
  const ways = once([...open_].sort((a, b) => a.runs - b.runs || nearest(home)(a, b))); const others = (hour ? once(open_.filter((j) => j.perHour).sort((a, b) => b.perHour - a.perHour)) : ways).slice(0, view.form === 'tall' && view.size === 1 ? HIGH : WAYS); const even = !hour && others.every((j) => j.runs === others[0]?.runs); // as many jobs each: then a bar would say nothing
  const most = Math.max(...others.map((j) => (hour ? j.perHour : j.runs))); const way = (j) => { const there = elsewhere(j, home); const each = j.runs > 1 ? ' each' : '';
    return { id: j.uuid, go: toJob(j.uuid), name: whole(j.title), line: [hour ? plural(j.runs, 'job') : `+${plural(j.gain, 'point')}`, j.minutes && `${minutes(j.minutes)}${each}`, !even && (paid(j) ? `${paid(j)} aUEC` : 'pay not listed'), there && system(there)].filter(Boolean), ...(even ? { number: paid(j) ?? '', unit: paid(j) ? 'aUEC' : 'pay not listed' } : { number: hour ? num(j.perHour) : num(j.runs), unit: hour ? 'points an hour' : j.runs === 1 ? 'job' : 'jobs', bar: (hour ? j.perHour : j.runs) / most }) }; };
  const showAll = plan.jobs.length > FIRST && { sign: 'list', words: `Show all ${num(plan.jobs.length)}`, key: 'every job', go: () => view.set({ jobs: 'all' }) };
  const { behind, beside } = job ? pictures(job, elsewhere(job, home)) : { behind: sceneFor({ page: 'progress-rank' }) };
  const jobs = () => (view.params.jobs ? block({ title: `${plural(plan.jobs.length, 'job')} that raise it`, end: link({ sign: 'close', words: 'Show fewer', key: 'every job', go: () => view.set({ jobs: null }) }), parts: jobTable(plan.jobs, { about: 'Jobs that raise it', key: 'every', first: 50, next: known && next }) })
    : best ? card({ title: whole(job.title), ...pay(job), line: `+${plural(best.gain, 'point')}`, facts: jobFacts(job, view, home), size: 'fill', go: toJob(best.uuid), sideTitle: ways.length ? `Other ways${even ? `, ${plural(others[0].runs, 'job')} each` : ''}` : null, side: ways.length ? [
      tabs({ about: 'Order', open: by, onpick: (x) => view.set({ by: x }), rows: [{ id: 'runs', words: 'Fewest jobs' }, { id: 'hour', words: 'Most an hour' }] }),
      others.length ? rows({ about: 'Other ways', key: 'ways', rows: others.map(way) }) : h('p.quiet', 'Nobody knows how long these take.'),
      showAll && link(showAll)] : picture({ name: beside, dim: true, plate: opensPlate(next.name, opened) }), link: !ways.length && showAll ? showAll : null })
    : plan.jobs.length && !(lost && plan.jobs.every((j) => j.can === 'no')) ? block({ title: 'Jobs that raise it', parts: [jobRows(plan.jobs, !known || !next ? FIRST : lost && !back ? 2 : 3, d), showAll && links([showAll])] }) : !t.jobs && h('p.quiet', 'No job is listed for it.'));
  return { right, scene: behind, cards: [whole_, ahead,
    () => plan.short && !(lost && !back) && note({ sign: 'warn', tone: 'care', words: `These come only once and don't add up to ${next.name}.`, line: 'The helper knows of no other job that raises this rank.' }), jobs,
    () => (t.description || t.hq || t.members?.length > 0) && fold({ words: `About ${whom(t)}`, key: 'who' }, () => [t.description?.split(/\n+/).map((x) => h('p', x)), facts([t.hq && { sign: 'pin', words: `Headquarters: ${t.hq}` }, t.lawful === false && { sign: 'wanted', words: 'Outlaw' }, t.members?.length > 0 && { sign: 'people', words: `Jobs from ${and(t.members)} raise it.`, more: 'Each one also raises your standing with the company itself.' }].filter(Boolean))]),
  ] };
}

/** Every company with every column, over the right side: all, or those that fit what was asked for. */
function wholeTable(view, d, level) {
  const { hits, next, known } = d; const { q } = view.params; const { length } = hits; const everyone = () => view.set({ ...NOTHING, all: true });
  return [() => (length ? answer({ at: 'scene', level, words: q ? `${plural(length, 'company fits', 'companies fit')} "${q}"` : plural(length, 'company', 'companies') }) : answer({ at: 'scene', level, words: 'No company is called that', lines: ['Check the spelling, or try a kind of work like hauling.'] })),
    () => (length ? links([q && { sign: 'list', words: 'All companies', key: 'everyone', go: everyone }, !q && !known.all && known.known > 0 && known.known < known.of && { sign: 'check', words: 'I have no rank with the others', key: 'none', go: noneOf(view, 'All other ranks count as none.') }].filter(Boolean)) : main({ sign: 'list', words: 'Look at all companies', go: everyone })),
    () => { const more = view.form === 'narrow' && outlaws(view, d); return more && link(more); }, // else it stands at the foot of the left column
    () => length > 0 && table({ about: 'Companies and your ranks', key: 'whole', first: 40, heads: [{ id: 'name', words: 'Company' }, { id: 'mine', words: 'Your rank' }, { id: 'next', words: 'Next rank', sort: 'up' }, { id: 'runs', words: 'To get there', side: 'right', sort: 'up', not: 'narrow' }, { id: 'jobs', words: 'Jobs', side: 'right' }],
      rows: [...hits].sort((a, b) => told(b) - told(a) || b.jobs - a.jobs).map((t) => ({ t, r: next.find((x) => x.id === t.id && x.runs) })).map(({ t, r }) => ({ id: t.id, go: () => view.set({ ...NOTHING, id: t.id }), cells: {
        name: { words: t.faction, value: `${t.faction} ${t.label}`, line: [t.label, t.lawful === false && 'outlaw'].filter(Boolean).join(', ') },
        mine: { words: !told(t) ? null : t.rep < 0 ? 'Hostile' : t.rank?.name ?? 'No rank yet', value: t.rep, line: told(t) && plural(t.rep, 'point'), none: t.ranks.length ? 'not known yet' : 'no ranks known' },
        next: { words: t.next?.name, value: t.next && t.next.min - (t.rep ?? 0), line: t.next && (told(t) ? `${num(t.next.min - t.rep)} to go` : `at ${plural(t.next.min, 'point')}`), bar: t.next && t.rep > 0 ? (t.rep - (t.rank?.min ?? 0)) / (t.next.min - (t.rank?.min ?? 0)) : null, none: t.ranks.length ? 'highest rank' : '' },
        runs: { words: r && jobsAway(r, view).number, line: r && jobsAway(r, view).unit, value: r?.runs ?? null, none: told(t) && t.rep >= 0 && t.next ? 'none open yet' : '' }, jobs: { words: num(t.jobs), value: t.jobs } } })) })];
}

/** "On this page" in the search: companies by name, by their kind of work, and a guild by those whose jobs raise it. The known ones first. */
export const findRanks = (text, view, { all, seen }) => seen.filter((t) => fits(t, text)).map((t) => ({ t, by: fits({ ...t, members: [] }, text) ? null : t.members?.find((m) => fits({ faction: m, label: '' }, text)) ?? null })).sort((a, b) => !!a.by - !!b.by || told(b.t) - told(a.t) || b.t.jobs - a.t.jobs)
  .map(({ t, by }) => ({ name: named(t, all), sign: 'ladder', line: by ? `Jobs from ${by} raise it` : told(t) && t.next && t.rep >= 0 ? `${t.rank?.name ?? 'No rank yet'}, ${num(t.next.min - t.rep)} to go to ${t.next.name}` : standing(t), address: ['progress', { tab: 'rank', id: t.id }] }));

const ABOUT = ({ newer, patch }) => ({ about: 'ranks', title: 'About ranks', lines: [`Pick a company, say where you stand, and see which jobs take you up fastest.${newer ? ` Some ranks need less since ${patch}, a few need more. These are the new amounts.` : ''}`, "Times are the game's own estimates, and most pay is worked out from them. Where the pay has a ~, players have seen from half to double of that."] });

/** Both pages. one: it is the page of one company, which then holds the heading of the first order. */
export function drawRanks(view, d, { one = false } = {}) {
  const { t, id, seen, next, whole: table_ } = d; const narrow = view.form === 'narrow'; const known = seen.filter(told); const quick = next.filter((r) => r.runs === 1 && !(d.only && elsewhere(r.job, d.only))); const best = next.find((r) => r.runs); const level = one ? 2 : 1; const top = one || !known.length; /* then the large line of the page stands at the right: nobody who has told no rank gets an answer over the list */
  const ask = (at, first) => [() => answer({ at, level: first, words: 'Which ranks do you have?', lines: ['The helper can read them off the game.', 'Or pick a company and press yours.', 'New to the game? Then you have none.'] }), () => main({ sign: 'eye', words: 'Read them off the game', go: readFirst() }), () => buttons([{ words: 'I have none yet', key: 'none', go: noneOf(view, 'All your ranks count as none.') }])];
  const says = quick.length ? [`${few(quick.length, true)} ${quick.length === 1 ? 'rank is' : 'ranks are'} one job away`, narrow && `${and(quick.slice(0, 2).map((r) => `${r.next.name} with ${whom(r)}`))}${quick.length > 2 ? `, and ${num(quick.length - 2)} more` : ''}.`]
    : best ? [`${start(whom(best))} is ${plural(best.runs, 'job')} from the next rank`] : known.every((x) => !x.next) ? ['You have the highest rank everywhere the helper knows you', 'Press more ranks below, and it finds the next one for you.'] : ['No job open to you leads to a next rank yet'];
  const shown = t && company(view, d, top ? 1 : 2);
  const gone = [() => answer({ at: 'scene', level: top ? 1 : 2, words: 'That company is no longer in the data', lines: ['It may have another name now.'] }), () => main({ sign: 'list', words: 'Look at all companies', go: () => view.set({ ...NOTHING, all: true }) })];
  return {
    scene: shown?.scene ?? (table_ || id ? 'space' : sceneFor({ page: 'progress-ranks' })), fill: true, about: ABOUT(d), thing: view.params.id && t && { id: `company ${t.id}`, kind: 'company', name: named(t, d.all) }, head: [() => movedNote(view, d)], first: top ? 'right' : null,
    lists: { open: table_ ? 'all' : id, back: { words: 'Back to Ranks', go: one ? RANKS : () => view.set(NOTHING) } },
    left: [...(known.length ? [() => answer({ at: 'column', level, words: says[0], lines: [says[1]].filter(Boolean) }), () => onlyNote(view, d.only), narrow && best && (() => main({ sign: 'ladder', words: 'Show me the quickest', go: () => view.set({ ...NOTHING, id: best.id }) }))] : narrow ? ask('column', level) : [() => answer({ at: 'column', level: 2, words: plural(seen.length, 'company', 'companies'), lines: ['Pick one and press the rank you have.'] })]), ...companies(view, d)].filter(Boolean),
    right: table_ ? wholeTable(view, d, top ? 1 : 2) : shown ? [...shown.right, narrow && (() => onlyNote(view, d.only))].filter(Boolean) : id ? gone : known.length ? [] : ask('scene', 1),
    cards: shown?.cards ?? (table_ || id || known.length ? [] : [() => card({ title: 'How to read them', line: 'Once for every company you have worked for.', size: 's', side: [steps({ rows: HOW_TO_READ(view), about: 'How to read ranks' })] })]),
  };
}
