// What the two pages about jobs have in common: the few words by which a list tells one job from the next, the list "Open to you", and one job with everything about it, drawn on the right side the same way wherever it is opened.
import { a, amount, and, answer, block, button, buttons, canDo, card, conditions, countedFrom, crates, empty, facts, few, fold, gauge, gauges, h, howOld, info, kept, left, link, links, main, minutes, note, now, num, pick, plural, rough, rows, sceneFor, OPEN_JOB, shortTitle, small, start, steps, system, tabs, tag, texts, thingOf, toggle, verdict } from '../parts/index.mjs';
import { follow, overGame } from './shared-earn.mjs';
import { footOf } from './shared-foot.mjs';
import { drawingOf, given, luckOf, needOf } from './shared-progress-2.mjs';

// --- Words ---
/** ~443,000 an hour: only the three digits that count, the rest would look as if somebody had measured it. */
export const hourly = (n) => (n == null ? '' : rough(n, 10 ** Math.max(0, String(Math.round(n)).length - 3)));
/** The kinds of work in the words of the mobiGlas. */
export const kind = (type) => (type === 'Bounty Hunter' ? 'Bounty hunting' : type);
/** Other star systems than the one the player is in stand at the job with their marks: those of the version whose pay stands there. */
export const elsewhere = (r) => (r.own ? [] : (r.systems ?? []).map((s) => system(s)));
export const sum = (r) => `${r.rough ? '~' : ''}${num(r.net)}`;
export const jobAt = (id) => ['jobs', { tab: 'job', id }];
/** Names inside a sentence stand in the same quotes everywhere. */
const quoted = (text) => text?.replace(/"([^"]*)"/g, '\u201c$1\u201d') ?? null;
/** The page of the mobiGlas a job stands on. */
const folder = (m) => (m.group === 'Bounty Hunter' ? 'Bounty Hunting' : m.group);
/** Where one asks for jobs of the same kind. */
const like = (m) => ({ sign: 'list', words: 'Show jobs like it', go: ['jobs', { tab: 'can', type: m.type }] });
/** The game names a ship that stands in no list. */
export const strange = (view) => !!view.me.ship && view.me.ship.id == null;
const byHand = (m) => /^needs a multi-tool/.test(m.why ?? ''); // no ship, one can carry it
/** What stands between a job and the ship of the player: { sure, words }, null when nothing does. */
function hold(view, m) {
  const { ship } = view.me; if (m.box && ship && m.unknownBox) return { sure: false, words: `Nobody knows whether it takes boxes of ${num(m.box)} SCU.` };
  return !m.why || byHand(m) ? null : { sure: !!ship, words: `It ${m.why}.` };
}
/** Where one finds a ship for a job the own one cannot do: by the size of its boxes, or by the work. */
export const shipFor = (why) => { const [, box] = /(\d+) SCU boxes/.exec(why ?? '') ?? []; const [, work] = /that can (salvage|refuel|mine)/.exec(why ?? '') ?? []; return ['ships', { list: 'rent', ...(box ? { box: Number(box) } : work ? { work: work === 'mine' ? 'mining' : work } : {}) }]; };

// --- One job: what it stands on ---
const asked = new Map(); // what only the web knows of a job: 'looking' while it is asked for, 'failed' when nothing came, 'done'
/** Asks the web for the rewards of one job. The page does not wait for it: when the answer is there, it is asked again. */
function lookUp(view, id) { asked.set(id, 'looking'); view.call('missionMore', id).then((x) => asked.set(id, x?.error ? 'failed' : 'done'), () => asked.set(id, 'failed')).then(() => view.again()); }
const slim = (m) => ({ uuid: m.uuid, title: m.title, from: m.from, net: m.net, rough: m.rough, minutes: m.minutes, perHour: m.perHour, own: m.own, systems: m.systems, can: m.check?.can ?? m.can });
const isOn = (job, m) => !!job && (job.id === m.uuid || (job.title === m.title && job.from === m.from)); // the versions of a job stand in the lists as one
const DECIDES = (c) => !['note', 'mind'].includes(c.state);
/** What the game says about the job one is on, small enough to compare. */
const nowOn = async (view, job) => { const next = await view.call('first'); const todo = [next, ...next.more].find((x) => x.kind === 'job')?.job.todo ?? null; return { step: job.step, done: job.done, total: job.total, endsAt: job.endsAt, todo, foot: todo?.left > 0 ? await view.call('footOf', todo) : null }; };

/** Everything the right side says about one job. ask: the player opened it himself, so what only the web knows of it is looked up as well. */
export async function jobOf(view, id, { ask = false } = {}) {
  const [found, more, shown, goals, game] = await Promise.all([view.call('mission', id), view.call('missionMore', id, true), view.call('followed'), view.call('goals'), view.call('game')]);
  if (!found) return { id, m: null };
  const m = { ...found, check: { ...found.check, checks: found.check.checks.map((c) => ({ ...c, text: quoted(c.text), mine: quoted(c.mine) })) } };
  if (ask && more?.unasked && !asked.has(id)) lookUp(view, id);
  const decide = m.check.checks.filter(DECIDES); const open = decide.filter((c) => c.state === 'no' || c.state === 'ask'); const one = (k) => (open.length === 1 && open[0].kind === k ? open[0] : null);
  const rank = one('rank')?.rank ? open[0] : null; const first = one('first'); const job = game?.now?.job;
  const [plan, tracks, before, trade, you, on] = await Promise.all([
    rank?.state === 'no' ? view.call('repPlan', rank.rank.id, { by: 'hour', legalOnly: !!view.settings.legalOnly }) : null, rank?.state === 'ask' ? view.call('repTracks') : null,
    first ? Promise.all(first.jobs.filter((x) => !x.done).map((x) => view.call('mission', x.uuid))) : [],
    m.isTrade ? view.call('wikelo') : null, m.did ? view.call('you') : null, isOn(job, m) ? nowOn(view, job) : null]);
  const [way] = plan?.jobs ?? []; const min = rank?.rank.min; const can = (x) => x.can === 'yes' || x.can === 'likely';
  return {
    id, m, decide, open, looks: asked.get(id) ?? null, more: more && { ...more, tips: undefined }, trade: trade?.find((t) => t.uuid === id) ?? null, on,
    shown: shown?.kind === 'job' && shown.id === id, goal: goals.own.find((g) => g.from?.screen === 'missions' && g.from.id === id)?.id ?? null, did: you?.did.find((d) => d.uuid === id)?.at ?? null,
    rep: plan?.rep ?? 0, quick: way ? { ...slim(way), gain: way.gain, runs: Math.ceil((min - (plan.rep ?? 0)) / way.gain) } : null, ranks: tracks?.find((t) => t.id === rank.rank.id)?.ranks.filter((r) => r.min < min) ?? null,
    before: before.filter(Boolean).map(slim).sort((a, b) => can(b) - can(a) || b.own - a.own || (b.perHour ?? 0) - (a.perHour ?? 0)),
    event: open.some((c) => c.kind === 'event') ? m.event : null,
  };
}

// --- One job: what it pays ---
/** What could still stand against a job that is most likely open: first a rank one may be too high for. */
const unsure = (m) => { const all = m.check.checks.filter((c) => c.state === 'likely'); return all.find((c) => c.kind === 'rank') ?? all[0]; };
function unless(m, c) {
  if (c.rank?.most) return `Unless you rank above ${c.rank.most} with ${c.rank.faction === m.from ? 'them' : c.rank.faction}.`;
  if (c.kind === 'rival') return `Unless you have points with ${c.rank?.faction ?? /^No standing with (.+)$/.exec(c.text)?.[1] ?? 'the other side'}: then they turn you away.`;
  if (c.kind === 'first') return c.jobs.length === 1 ? `Unless you never did \u201c${c.jobs[0].title}\u201d: it comes first.` : 'Unless you never did one of the jobs that come first.';
  const [, after] = /^It is gone after (.+)$/.exec(c.text) ?? []; return !after ? 'Unless you did it before: it comes only once.' : /^one of these/.test(after) ? 'Unless you did a job like it before.' : /^another version/.test(after) ? 'Unless you did another version of it before.' : `Unless you did ${after} before.`;
}
const noted = (m, k) => m.check.checks.find((c) => c.kind === k && !DECIDES(c));
/** Where one takes it, when that is not simply the mobiGlas. */
function taken(m) {
  if (noted(m, 'spot')) return 'Not in the mobiGlas: it starts by itself at the shuttle platform.';
  const [board, place] = [noted(m, 'board'), noted(m, 'place')]; const on = m.way?.to ? ` on ${m.way.to}` : '';
  if (board) return /notice board/.test(board.text) ? `Not in the mobiGlas: it hangs on the notice board of every hub${on}.` : `Not in the mobiGlas: take it at a contract board in a Guild Hall${on}. Not every hub has it.`;
  return place ? `It shows in the mobiGlas only ${place.text.replace(/^On offer only around/, 'near')}.` : null;
}
const counted = (m) => m.start !== 'unknown' && m.way?.minutes > 0;
const NOT_IN = 'Take-off, the tunnel and the search for what you have to bring are not in it.';
/** The same for a list, at the head over its numbers. */
export const meant = (by) => info({ about: 'the numbers in the list', title: 'Where these numbers come from', lines: [by === 'payHour' && `An hour means the pay divided by the time the game gives for a job and the flight to its start. ${NOT_IN}`, 'Most pay is worked out from the job\u2019s time and difficulty, the way the game does it.'].filter(Boolean) });
/** What the pay is made of, one press away. */
const about = (view, m) => info({ about: 'these numbers', title: 'Where these numbers come from', lines: [
  m.about && 'The pay is worked out from the job\u2019s time and difficulty, the way the game does it. The contract in the game shows the exact sum.', m.rough && `Players saw half to double of this for ${kind(m.type).toLowerCase()} jobs.`,
  m.perHour && `An hour means the pay divided by the time the game gives for it and the flight to its start. ${NOT_IN}`, m.perHour && (counted(m) ? `${minutes(m.way.minutes)} to ${m.way.to} are counted.` : m.own === false && m.way?.minutes == null ? 'The flight to its start is not known, so a rough one is counted.' : m.start === 'unknown' && 'Start not known, so no flight is counted.'), m.perHour && counted(m) && countedFrom(view.me)].filter(Boolean) });
/** Pay, time and pay an hour as one sentence with its number in front. on: the job the player is on, its clock is in view. */
function pay(view, m, on) {
  const [, , digits, unit] = /^(About )?(.*?) (aUEC|prison merits)$/.exec(m.pay) ?? []; const long = m.minutes != null && `in ${minutes(m.minutes)}`; const hour = m.perHour != null && `${hourly(m.perHour)} an hour`; const once = m.check.checks.some((c) => c.text === 'It comes only once') && unsure(m)?.kind !== 'once';
  if (!digits) return { words: m.pay, rest: [m.cost && `${num(m.cost)} aUEC to take it`, long].filter(Boolean).join(', ') };
  const how = [m.cost && `After the ${num(m.cost)} you pay to take it`, m.rough ? 'Could be half or double' : m.about && !m.cost && 'Worked out by the helper'].filter(Boolean).join('. ');
  return { number: `${m.rough ? '~' : m.about ? 'About ' : ''}${m.cost ? num(m.net) : digits}`, unit, rest: [long, hour].filter(Boolean).join(', '),
    lines: [how ? [`${how}${counted(m) ? ', flight counted' : ''}. ${once ? 'It comes only once. ' : ''}`, about(view, m)] : once && 'It comes only once.', m.minutes == null && !on && 'The game gives no time for it.'] };
}
export const bad = (r) => r.illegal && tag('Illegal', { tone: 'bad' });
/** What is odd about a job, the first that are true. */
export const tags = (m, most = 2) => [bad(m), m.off && tag('Switched off right now', { tone: 'care' }), m.older && tag('Old job list', { tone: 'care' }), m.event && tag('Event job'), m.isNew && tag('New')].filter(Boolean).slice(0, most);
/** Everywhere it can be taken: the star systems of this version, then those of the others. */
const lies = (m) => [...m.systems, ...(m.also ?? [])].map((s, i) => system(s, { words: i === 0 && m.systems.length === 1 && !m.own && m.way?.jumps ? `${s}, ${m.way.jumps === 1 ? 'one jump' : `${few(m.way.jumps)} jumps`} away` : s }));
/** "5 ASD Secure Drives", and of one only its name. */
const named = (x) => (x.count > 1 ? amount({ count: x.count, name: x.name }) : x.name);
/** What Wikelo gives, as the end of a sentence: "the Anvil Asgard Wikelo War Special", "a Wikelo Favor", "5 pieces of armor", "the F55 LMG and 1 more". */
function prize(t) { const [first, ...more] = given(t); return t.group === 'Armor and clothes' && more.length > 1 ? `${num(more.length + 1)} pieces of armor` : `${first.count > 1 ? named(first) : t.group === 'Favors and parts' ? a(first.name) : `the ${first.name}`}${more.length ? ` and ${num(more.length)} more` : ''}`; }
/** What stands largest: what it is called, and under it what it brings. Wikelo pays with things. The kind is left away where the name of the giver says it: Ling Family Hauling. */
const head = (view, { m, trade, on }) => answer({ at: 'scene', over: m.title, by: [...lies(m), !m.from?.includes(kind(m.type)) && kind(m.type), m.from, ...tags(m)], ...(trade && !/aUEC$/.test(m.pay) ? { words: trade.sets ? `He draws ${luckOf(trade)} at random` : `He gives you ${prize(trade)}` } : pay(view, m, on)) });

// --- One job: can the player take it ---
/** The four reasons why a job can be missing in the mobiGlas. */
const MISSING = ['You are somewhere else: some jobs show only near the place they are about.', 'Somebody else has it right now.', 'You did it a short while ago.', 'You have ten contracts already.'];
/** followed: it is what the helper follows. It stands over the game only while the switch for that is on. */
const over = (view, m, followed, then = () => {}) => overGame(view, !!followed && !!view.settings.strip, async () => { await follow(view, { kind: 'job', id: m.uuid }); then(); }, 'over');
/** The way through the mobiGlas, at the button that asks for it. */
const how = (view, { m, shown }) => (e) => { const box = small({ at: e.currentTarget, title: 'How to take it', content: () => [
  steps({ look: 'short', key: 'how', rows: [{ title: 'Press [F1] and open Contracts' }, m.group && { title: `Open ${folder(m)}` }, { title: `Pick \u201c${m.title}\u201d and accept it` }].filter(Boolean) }),
  buttons([button(over(view, m, shown, () => box.close()))]), !taken(m) && fold({ words: 'It is not in my mobiGlas' }, () => texts(MISSING, { kind: 'dots' }))] }); };
/** The next thing to do for a job one can take: fly there, or take it in the mobiGlas when that comes first. */
function begin(view, j) {
  const { m } = j; const { way } = m;
  if (m.steps[0]?.draw !== 'fly' || !way || (way.minutes === 0 && !taken(m))) return { sign: 'job', words: 'Show me how to take it', go: how(view, j) };
  return way.minutes == null ? { sign: 'pin', words: 'Show it on the map', go: ['places', { tab: 'map', marks: way.to, title: m.title }] } : { sign: 'route', words: way.minutes === 0 ? 'Show the way there' : `Show the way to ${way.to}`, go: ['way', { place: way.to, system: way.system, job: m.uuid }] };
}

/** Writes down what the player says and tells in a short note which jobs that opens, counted by name: what falls away with it does not hide them. */
async function tell(view, words, set, back) {
  const names = async () => new Set((await view.call('missions', { mine: 'can', limit: 5000 })).rows.map((r) => `${r.title}|${r.from}`)); const before = await names(); await set(); const more = [...await names()].filter((x) => !before.has(x)).length;
  view.toast(`${words}${more ? ` ${plural(more, 'more job is', 'more jobs are')} open to you now.` : ''}`, { undo: async () => { await back(); view.again(); } }); view.again();
}
const tick = (view, uuid, on = true) => tell(view, on ? 'Noted.' : 'Not done, then.', () => view.call('setDid', [uuid], on), () => view.call('setDid', [uuid], !on));
async function setRank(view, id, min) { const old = (await view.call('repTracks')).find((t) => t.id === id)?.rep ?? null; return tell(view, 'Noted.', () => view.call('setRep', id, min), () => view.call('setRep', id, old)); }
export const runs = (view, name, on = true) => tell(view, `${name} ${on ? 'runs' : 'does not run'}, then.`, () => view.call('setEvent', name, on), () => view.call('setEvent', name, !on));
const WANTED = ['help', { tab: 'answer', id: 'wanted-by-law' }];

/** One line for a condition with what settles it, for the list "What it asks for" and for a job where several things are missing. shut closes the small window it stands in. */
function condition(view, j, c, shut = () => {}) {
  const row = { state: { ok: 'yes', no: 'step', note: 'info', mind: 'info' }[c.state] ?? c.state, words: c.text, mine: c.mine };
  const press = (words, go, key) => ({ ...row, button: { words, key, go: (e) => { shut(); return typeof go === 'function' ? go(e) : view.go(go); } } });
  if (c.state === 'ok') return c.kind === 'crime' && view.me.crime == null ? press('Change it', () => view.ask('crime')) : row;
  if (c.rank && !c.rank.most) return press('I have it', () => setRank(view, c.rank.id, c.rank.min), `have ${c.rank.id}`);
  if (c.kind === 'first' && c.jobs.length > 1) return { ...row, words: `Do one of ${num(c.jobs.length)} other jobs first`, mine: null, button: { words: 'I have done one', key: `one ${c.jobs[0].uuid}`, go: (e) => { const at = e.currentTarget; shut(); whichOne(view, c.jobs, at); } } };
  if (c.kind === 'first' && c.jobs.length === 1) return { ...row, go: () => { shut(); view.go(jobAt(c.jobs[0].uuid)); }, tick: { words: 'Done', key: `did ${c.jobs[0].uuid}`, on: false, onturn: () => { shut(); return tick(view, c.jobs[0].uuid); } } };
  if (c.kind === 'crime' && !/or more/.test(c.text)) return press('How to lose it', WANTED);
  if (c.kind === 'cost' && view.me.money == null) return press('Say what you have', () => view.ask('money'));
  if (c.kind === 'cargo' && !view.me.ship) return press('Say which ship you fly', () => view.ask('ship'));
  if (c.kind === 'event' && c.state === 'ask' && j.event) return press('Yes, it runs', () => runs(view, j.event));
  return row;
}
/** Which of several jobs it was. */
function whichOne(view, list, at) { const same = list.every((x) => x.from === list[0].from); const box = small({ at, title: 'Which one have you done?', content: rows({ key: 'which', about: 'Jobs that come first', first: 6, more: `Show all ${num(list.length)}`, rows: list.map((x) => ({ id: x.uuid, name: x.title, line: same ? null : x.from, go: () => { box.close(); return tick(view, x.uuid); } })) }) }); }
/** What it asks for, counted, and all of it one press away: this is what the sentence above it stands on. */
function proof(view, j) {
  const { decide, open } = j; const ok = decide.filter((c) => c.state === 'ok').length; const n = decide.length; const all = j.m.check.checks; if (!all.length) return hold(view, j.m) ? null : 'It asks for nothing.';
  const ship = hold(view, j.m); const words = !n ? (ship ? 'No other conditions' : 'It asks for nothing') : open.length ? (ok ? `${plural(ok, 'condition')} met, ${few(open.length)} open` : plural(n, 'condition')) : ok === n ? (n === 1 ? '1 condition met' : n === 2 ? 'Both conditions met' : `All ${num(n)} conditions met`) : `${plural(n, 'condition')}, none against you`;
  return link({ sign: null, key: 'asks', words, go: (e) => { const box = small({ at: e.currentTarget, title: 'What it asks for', content: () => conditions([ship && !j.on && { state: ship.sure ? 'step' : 'ask', words: ship.words, mine: ship.sure && `Yours is a ${view.me.ship.name}` }, ...all.map((c) => condition(view, j, c, () => box.close()))].filter(Boolean)) }); } });
}

/** Can the player take it? The first thing that decides stands there as one sentence, and the button settles it: { state, words, lines, parts: what stands between them, main, beside: links beside the button }. */
function judge(view, j) {
  const { m, open, decide } = j; const same = { main: like(m) }; const has = (k) => open.some((c) => c.kind === k);
  if (j.on) return onIt(view, j);
  if (m.did && decide.some((x) => x.kind === 'once' && x.state === 'no')) return { state: 'done', words: open.some((x) => x.kind === 'once' && /^The first one/.test(x.text)) ? 'You have done the first one, others of the same name come after it' : 'You have done this job, and it comes only once', lines: [j.did && `You ticked it ${howOld(j.did, 'ago')}.`], ...same, beside: [{ sign: 'undo', words: 'I have not done it', key: 'did', go: () => tick(view, m.uuid, false) }] };
  if (has('off')) return { state: 'gone', words: 'Nobody can take this job right now', lines: ['It is switched off in the game.'], ...same };
  if (has('older')) return { state: 'gone', words: 'You will probably not find this job any more', lines: ['It stands only in an older list.'], ...same };
  const shut = open.find((x) => x.kind === 'first' && x.state === 'no' && /switched off/.test(x.mine ?? '')); const never = open.find((x) => x.state === 'no' && (x.kind === 'once' || x.kind === 'rival' || x.rank?.most));
  if (shut) return { state: 'gone', words: shut.text, lines: [`${shut.mine}.`], ...same, beside: [{ sign: 'check', words: 'I have done it', go: () => tick(view, shut.jobs[0].uuid) }] };
  if (never) return { state: 'gone', words: 'You can\u2019t take this job any more', lines: [`${never.text}.`, never.mine && `${never.mine}.`], ...same };
  if (has('prison')) return { state: 'step', words: 'Only in prison', lines: ['Merits, not aUEC.'], main: { sign: 'help', words: 'What to do in prison', go: ['help', { tab: 'answer', id: 'in-prison' }] } };
  const ship = hold(view, m); const other = { sign: 'ship', words: 'Which ship can do it?', go: shipFor(m.why ?? `${m.box} SCU boxes`) };
  if (ship?.sure) { // said before anything else: nobody shall earn a rank for a job the ship cannot do. What else is open is one press away, each with its own button
    const rank = open.find((x) => x.rank && !x.rank.most); const ladder = rank && (rank.state === 'ask' ? { sign: 'scanner', words: 'Read my ranks', go: ['progress', { tab: 'you', read: true, first: rank.rank.id }] } : { sign: 'ladder', words: 'Show this ladder', go: ['progress', { tab: 'rank', id: rank.rank.id }] });
    return { state: 'step', words: `Not with your ${view.me.ship.name}`, lines: [ship.words, rank && open.length === 1 && `And ${rank.rank.name} with ${rank.rank.faction}.`, proof(view, j)], main: other, beside: [goalLink(view, j), ladder] };
  }
  const said = judged(view, j, ship, other); return ship && said.state !== 'gone' && !said.lines?.includes(ship.words) ? { ...said, lines: [ship.words, ...(said.lines ?? [])] } : said;
}
function judged(view, j, ship, other) {
  const { m, open, decide } = j; const [c] = open;
  const event = j.event && open.find((x) => x.kind === 'event' && x.state === 'ask'); if (event) return { state: 'ask', ...asks(view, j, event), ...settle(view, j, event) };
  if (m.check.blind) return { state: 'ask', words: 'The game\u2019s data does not say who can take this', lines: [`${c?.text ?? 'One condition is not in it'}${c?.mine ? `. ${c.mine}` : ''}.`, `Look in the mobiGlas under Contracts${m.group ? `, ${folder(m)}` : ''}.`], main: { sign: 'job', words: 'Show me how to take it', go: how(view, j) } };
  if (open.length > 1) return { state: open.some((x) => x.state === 'no') ? 'step' : 'ask', words: open.some((x) => x.state === 'no') ? 'You can\u2019t take this job yet' : `${few(open.length, true)} things to check first`, rows: [...open, ...decide.filter((x) => !open.includes(x))].map((x) => condition(view, j, x)), ...several(view, j) };
  if (c) return { state: c.state === 'ask' ? 'ask' : 'step', ...asks(view, j, c), ...settle(view, j, c) };
  const tool = byHand(m);
  if (ship) return { state: 'ask', words: view.me.ship ? `Can your ${view.me.ship.name} do this?` : 'Which ship do you fly?', lines: [ship.words, proof(view, j)], main: view.me.ship ? begin(view, j) : { sign: 'ship', words: 'Pick your ship', go: () => view.ask('ship') }, beside: [view.me.ship && m.why && other, goalLink(view, j)] };
  return { state: m.check.can === 'yes' ? 'yes' : 'likely', words: m.check.can === 'yes' ? 'You can take this job' : 'You can most likely take this job', lines: [m.check.can !== 'yes' && unsure(m) && unless(m, unsure(m)), taken(m), tool && `It ${m.why}.`, proof(view, j)], main: begin(view, j), beside: [goalLink(view, j), { sign: m.did ? 'undo' : 'check', words: m.did ? 'I have not done it' : 'I have done it', key: 'did', go: () => tick(view, m.uuid, !m.did) }], ...(m.did && { under: [again(view, m)] }) };
}
/** Several things are missing: each has its own answer in its line, so the main button does what helps with the first of them. */
function several(view, j) {
  const { open } = j; const goal = goalLink(view, j); const [c] = open; const rank = open.find((x) => x.rank && x.state === 'ask');
  if (rank) return { main: { sign: 'scanner', words: 'Read my ranks', go: ['progress', { tab: 'you', read: true, first: rank.rank.id }] }, beside: [goal] };
  if (c.rank) return { main: { sign: 'ladder', words: 'Show this ladder', go: ['progress', { tab: 'rank', id: c.rank.id }] }, beside: [goal] };
  if (c.kind === 'first' && c.jobs.length) return { main: { ...OPEN_JOB, words: 'Open the first of them', go: jobAt(c.jobs[0].uuid) }, beside: [goal] };
  return settle(view, j, c);
}
/** Done, and it comes again. */
const again = (view, m) => () => note({ sign: 'check', tone: 'good', key: 'again', words: m.again ? `Done. It comes again in ${minutes(m.again)}.` : 'Done.', buttons: m.again ? [{ words: 'Tell me then', go: async () => { await view.call('addTimer', `${m.title} again`, m.again, true); view.toast('The helper tells you then.'); } }] : [] });
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${num(n)} times`);
/** Several runs together, rounded to ten minutes. */
const together = (min) => minutes(min < 15 ? Math.max(1, Math.round(min)) : Math.round(min / 10) * 10);
/** One thing is missing: how that reads. */
function asks(view, j, c) {
  const { m, quick: q } = j; const rest = j.decide.length > 1 && proof(view, j);
  if (c.rank) {
    const r = c.rank; const of = (n) => `${plural(n, 'point')}${r.label ? ` in ${r.label}` : ''}`;
    if (c.state === 'ask') return { words: `Do you have ${r.name} with ${r.faction}?`, lines: [`It asks for ${of(r.min)}.`, rest] };
    return { words: `You need ${r.name} with ${r.faction}`, lines: [`${of(r.min - j.rep).replace(' ', ' more ')}.${q ? ` The quickest way: \u201c${shortTitle(q.title)}\u201d, ${times(q.runs)}${q.minutes ? `, about ${together(q.runs * q.minutes)}` : ''}.` : ''}`, rest], parts: [() => gauge({ key: 'ladder', name: r.faction, have: j.rep, of: r.min, words: `${num(j.rep)} of ${plural(r.min, 'point')}` })] };
  }
  if (c.kind === 'first') {
    if (j.before.length > 1) return { words: `Do one of these ${few(j.before.length)} jobs first`, lines: [rest], rows: j.before.map((x) => ({ state: 'step', words: x.title, mine: [x.minutes != null && minutes(x.minutes), x.net != null && `${sum(x)} aUEC`, !x.own && x.systems.length && `in ${and(x.systems)}`].filter(Boolean).join(', '), go: jobAt(x.uuid), tick: { words: 'Done', key: `did ${x.uuid}`, on: false, onturn: () => tick(view, x.uuid) } })) };
    const [x] = j.before; return { words: c.text, lines: [x ? takes(x) : c.mine && `${c.mine}.`, rest] };
  }
  if (c.kind === 'crime') { const [, n, or] = /CrimeStat of (\d) or (lower|more)/.exec(c.text) ?? []; const mine = num(view.me.crime ?? 0); return or === 'more' ? { words: `Only with a CrimeStat of ${n} or more`, lines: [`Yours is ${mine}.`, rest] } : { words: 'Get rid of your CrimeStat first', lines: [`This job takes ${n} at most, yours is ${mine}.`, rest] }; }
  if (c.kind === 'cost') return { words: `It costs ${num(m.cost)} aUEC to take`, lines: [view.me.money == null ? 'The helper does not know how much you have.' : `You have ${num(view.me.money)}.`, rest] };
  if (c.kind === 'event') return { words: `Is ${j.event ?? 'its event'} running right now?`, lines: ['The game\u2019s data does not say which event runs.', rest] };
  if (c.kind === 'once') return { words: 'Have you done this job before?', lines: [`${c.text}.`, c.mine && `${c.mine}.`, rest] };
  return { words: c.text, lines: [c.mine && `${c.mine}.`, rest] };
}
const takes = (x) => (x.minutes != null && x.net != null ? `It takes ${minutes(x.minutes)} and pays ${sum(x)} aUEC.` : x.minutes != null ? `It takes ${minutes(x.minutes)}. What it pays is not listed.` : x.net != null ? `It pays ${sum(x)} aUEC.` : null);
/** The step that settles it: the main button, and what stands beside it. */
function settle(view, j, c) {
  const { m } = j; const goal = goalLink(view, j); const take = { sign: 'job', words: 'Show me how to take it', go: how(view, j) };
  if (c.rank) {
    const r = c.rank;
    if (c.state === 'ask') return { main: { sign: 'check', words: 'Yes, I have it', go: () => setRank(view, r.id, r.min) }, beside: [{ sign: 'close', words: 'No', go: (e) => lower(view, j, r, e.currentTarget) }, { sign: 'scanner', words: 'Read my ranks', go: ['progress', { tab: 'you', read: true, first: r.id }] }] };
    return { main: j.quick ? { ...OPEN_JOB, words: 'Open that job', go: jobAt(j.quick.uuid) } : { sign: 'ladder', words: 'Show this ladder', go: ['progress', { tab: 'rank', id: r.id }] }, beside: [{ sign: 'check', words: 'I have that rank', go: () => setRank(view, r.id, r.min) }, goal] };
  }
  if (c.kind === 'first') { const all = c.jobs.filter((x) => !x.done); return { main: all.length ? { ...OPEN_JOB, words: all.length > 1 ? 'Open the best one' : 'Open that job', go: jobAt((j.before[0] ?? all[0]).uuid) } : take, beside: [all.length === 1 && { sign: 'check', words: 'I have done it', go: () => tick(view, all[0].uuid) }, goal] }; }
  if (c.kind === 'crime') return { main: /or more/.test(c.text) ? like(m) : { sign: 'wanted', words: 'How to lose it', go: WANTED }, beside: [goal] };
  if (c.kind === 'cost') return { main: view.me.money == null ? { sign: 'wallet', words: 'Say what you have', go: () => view.ask('money') } : { sign: 'coin', words: 'Show what earns the rest', go: ['jobs', { tab: 'can', by: 'all' }] }, beside: [goal] };
  if (c.kind === 'event') return { main: j.event ? { sign: 'check', words: 'Yes, it runs', go: () => runs(view, j.event) } : take, beside: [{ ...like(m), sign: 'close', words: 'No' }, goal] };
  if (c.kind === 'once') return { main: take, beside: [{ sign: 'check', words: 'Yes, I have done it', go: () => tick(view, m.uuid) }, goal] };
  return { main: take, beside: [goal] };
}
/** "No" to a rank: which one it is instead, the lower ones to choose from. */
function lower(view, j, r, at) {
  const box = small({ at, title: `What are you with ${r.faction}?`, content: pick({ about: `Your rank with ${r.faction}`, look: 'rows', rows: [{ value: 0, words: 'No points with them yet' }, ...(j.ranks ?? []).filter((x) => x.min > 0).map((x) => ({ value: x.min, words: x.name, line: `${num(x.min)} points` }))], onpick: (min) => { box.close(); return setRank(view, r.id, min); } }) });
}
const goalLink = (view, j) => (j.goal ? { sign: 'goal', words: 'In your goals', key: 'goal', go: ['progress', { tab: 'goal', id: j.goal }] } : { sign: 'goal', words: 'Add to goals', key: 'goal', go: async () => { await view.call('addGoalFrom', 'mission', j.id); view.toast('Added to your goals.'); view.again(); } });

const DONE = { Deliver: 'delivered', Collect: 'collected', Load: 'loaded', Unload: 'unloaded', Mine: 'mined' };
/** So much of the step is done: "3 of 5 delivered". */
const part = ({ verb, have, all }) => `${num(have)} of ${num(all)} ${DONE[verb] ?? 'done'}`;
/** The job the player is on: what the game says of it, and the way to where its step happens. m is null for one that stands in no list. */
export function onIt(view, { m, on, shown }) {
  const { todo } = on; const here = view.me.place?.place.split(',')[0]; const step = todo ? `${todo.verb} ${num(todo.left)} more ${todo.unit ? `${todo.unit} of ` : ''}${todo.what}${todo.place ? ` ${todo.how} ${todo.place}` : ''}` : on.step; const time = on.endsAt && (on.endsAt > now() ? `${left(on.endsAt - now())} left` : 'Its time is up.');
  return { state: 'yes', words: 'You are on this job', lines: [step && `${step}.`, !todo && time], parts: [todo ? () => crates({ have: todo.have, of: todo.all, unit: todo.unit || 'pieces', lines: [part(todo), time].filter(Boolean) }) : on.total > 0 && (() => gauge({ key: 'done', name: 'So far', have: on.done, of: on.total, words: `${num(on.done)} of ${num(on.total)} done` })), on.foot && (() => footOf(view, on.foot))].filter(Boolean),
    main: todo?.place && todo.place !== here ? { sign: 'route', words: `Show the way to ${todo.place}`, go: ['way', { place: todo.place, job: m?.uuid }] } : m && over(view, m, shown) };
}

// --- One job: the card ---
/** Which drawing shows a step: the service names its kind, its words say which of several it is. */
function drawing(s) {
  const is = (words) => words.test(s.big);
  if (s.draw === 'crate') return s.way ?? 'up'; if (s.ring) return 'target'; if (is(/^Protect/)) return 'guard';
  if (s.draw === 'switch') return is(/three inverters/) ? ['inverter', 3] : is(/^Download/) ? 'download' : is(/^Upload/) ? 'upload' : is(/^Refuel/) ? 'refuel' : is(/^Repair/) ? 'repair' : is(/ off\b/) ? 'switchoff' : 'switchon';
  if (s.draw === 'take') return is(/shuttle/) ? 'shuttle' : is(/Guild Hall|notice board/) ? 'terminal' : 'take';
  if (s.draw === 'find') return is(/^Scan/) ? 'scan' : is(/^Follow/) ? 'follow' : is(/briefing/) ? 'read' : 'find';
  return s.draw;
}
const TOOLS = { 'with a handheld tractor beam': ['gear', { tab: 'tools', what: 'tractor' }], 'with a heavy-duty tractor beam': ['gear', { tab: 'tools', what: 'tractor' }], 'with a refueling ship': ['ships', { list: 'rent', work: 'refuel' }] };
/** The small words of a step lead on where they name something one may not have, or a gate one flies through. taken: the last step that is done, for a job the player is on, at: the one he is at. */
function step(view, m, s, i, taken, at = -1) {
  const go = TOOLS[s.small] ?? (s.small === 'one jump away' && m.start === 'gate' ? ['way', { place: m.way.to, system: m.way.system, job: m.uuid }] : null);
  return { title: s.big, draw: drawing(s), state: i <= taken ? 'done' : i === at || (view.guided && i === 0) ? 'now' : null, line: i <= taken ? null : go ? link({ sign: null, words: s.small, go }) : s.small?.replace(/^F1,/, '[F1]') };
}

const MAYBE = /^Can reward a blueprint/; // the game's data says that there is one, but not which
/** Without what stands on the page already: the blueprint, that it is illegal, what one has to bring. */
const tipsOf = (m) => m.tips.map((t) => t.text).filter((t) => !/^[\d.?]+% chance of a blueprint|^This job is marked illegal/.test(t) && !MAYBE.test(t));
const often = (chance) => (chance === 100 ? 'every time' : chance ? `in about 1 of ${num(Math.round(100 / chance))} times` : 'how often is not known');
/** The blueprints a job can give, as one reads them: "One of these 7 blueprints, every time". Things that come one by one with the same chance stand together. */
function pools(more) {
  const all = []; for (const p of more?.pools ?? []) { const same = p.items.length === 1 && all.find((x) => x.sure && x.chance === p.chance); if (same) same.items.push(...p.items); else all.push({ chance: p.chance, items: [...p.items], sure: p.items.length === 1 }); }
  return all.map((p) => ({ ...p, words: `${p.sure ? (p.items.length === 1 ? 'This blueprint' : `These ${num(p.items.length)} blueprints`) : `One of these ${num(p.items.length)} blueprints`}, ${often(p.chance)}`, short: `${p.sure ? (p.items.length === 1 ? 'A blueprint' : `${few(p.items.length, true)} blueprints`) : `${p.chance === 100 ? '1' : 'One'} of ${num(p.items.length)} blueprints`} ${often(p.chance)}` })); // the digit keeps it in one line; "1 of 9 blueprints in about 1 of 4 times" would be a riddle
}
const asksNow = ({ asks: n, now: right }) => (right === n ? `${plural(n, 'job opens', 'jobs open')} right after it` : `${plural(n, 'job asks', 'jobs ask')} for it first${right ? `, ${num(right)} ${right === 1 ? 'opens' : 'open'} right away` : ''}`);
/** What only the name of a thing says: "Corbel Arms Crush" is worn on the arms. */
const CALLED = [[/\bArms\b/, 'Arm'], [/\bLegs\b/, 'Leg'], [/\b(Core|Armor|Ammo Carrier)\b/, 'Torso'], [/\b(Rifle|Shotgun|[SLH]MG|Crossbow|Launcher)\b/, 'Personal weapon'], [/\b(Cannon|Repeater|Gatling)\b/, 'Ship gun'], [/\bMining Laser\b/, 'Mining laser'], [/\b(Compensator|Suppressor|Stabilizer|Flashlight)|\(\d+x /, 'Weapon attachment']];
const looksOf = (x, t) => { const own = thingOf({ kind: x.scu ? 'commodity' : 'item', what: CALLED.find(([is]) => is.test(x.name))?.[1], name: x.name }); return own === 'tag' && t ? drawingOf(t) : own; };
/** Things in a row, each with its drawing. t: the trade they are given for: its first thing is what it is about, a ship for one. */
const things = (list, key, about_, t = null) => rows({ look: 'tall', key, about: about_, first: 6, rows: list.map((x, i) => ({ id: x.uuid ?? x.entryId ?? x.name, name: named(x), line: x.have > 0 ? `you have ${num(x.have)}` : x.scu ? `${num(x.scu)} SCU` : null, picture: looksOf(x, i ? null : t), go: x.entryId ? ['sell', { tab: 'worth', id: x.entryId }] : null })) });

/** What stands at the right of the card, one tab each. */
const PANELS = {
  bring: { words: 'You bring', has: (j) => wants(j).length > (j.trade ? AT_ONCE : 0), draw: (view, j) => things(wants(j), 'wants', 'What you have to bring') },
  steps: { words: 'Steps', has: () => true, draw: (view, { m, on }) => { const taken = on ? m.steps.findIndex((s) => s.draw === 'take' && /^Take (the job|it)/.test(s.big)) : -1; const handing = on?.todo?.verb === 'Deliver' && on.todo.have > 0 ? m.steps.findLastIndex((s) => s.draw === 'crate' && s.way === 'down') : -1; return steps({ look: 'drawn', key: 'steps', rows: m.steps.map((s, i) => step(view, m, s, i, handing < 0 ? taken : handing - 1, handing)) }); } },
  gets: { words: 'You get', has: ({ m, more, trade }) => !!(more?.pools?.length || sets({ more, trade }).length || gives({ more, trade }).length || m.rep.length || m.opens.asks || more?.unasked), draw: (view, j) => [
    ...pools(j.more).map((p, i) => block({ level: 3, title: p.words, key: `pool ${i}`, parts: rows({ look: 'tall', key: `pool ${i}`, about: p.words, first: 6, rows: p.items.map((x) => ({ id: x.blueprintId ?? x.name, name: x.name, line: x.owned ? 'you have it' : null, picture: looksOf(x), go: x.blueprintId ? ['blueprints', { id: x.blueprintId }] : null })) }) })),
    sets(j).length ? drawnOnes(sets(j)) : gives(j).length > 0 && things(j.trade ? given(j.trade) : gives(j), 'gives', 'What you get for it', j.trade),
    j.m.rep.length > 0 && facts(j.m.rep.map((r) => ({ sign: 'ladder', words: `+${num(r.amount)} points`, more: `with ${r.faction}`, go: ['progress', { tab: 'rank', id: r.track }] }))),
    j.m.opens.asks > 0 && block({ level: 3, title: asksNow(j.m.opens), key: 'opens', parts: rows({ key: 'opens', about: 'Jobs that ask for this one first', first: 4, more: 'Show all of them', heads: j.m.opens.rows.some((x) => x.pay != null) ? { name: null, number: 'aUEC' } : null, rows: j.m.opens.rows.map((x) => ({ id: x.uuid, name: x.title, line: x.from === j.m.from ? null : x.from, number: x.pay == null ? null : `${x.rough ? '~' : ''}${num(x.pay)}`, go: jobAt(x.uuid) })) }) }),
    late(view, j)] },
  tips: { words: 'Tips', has: ({ m }) => tipsOf(m).length > 0, draw: (view, { m }) => texts(tipsOf(m), { kind: 'dots' }) },
  briefing: { words: 'Briefing', has: ({ m }) => !!(m.description || m.url), draw: (view, { m, more }) => [!m.hard && !m.isTrade && h('p.quiet', 'The game has not rated how hard this job is.'), texts((m.description ?? 'The game has no text for this job.').split(/\n+/), { kind: 'long' }), /\((?:pickup|drop-off|target|location|ship|creature|varies)\)/.test(m.description ?? '') && h('p.quiet', 'The game fills in the words in brackets when you take the job.'),
    more?.places?.length > 0 && h('p.quiet', `It runs at ${and(more.places.map((p) => p.name ?? p), { most: 30 })}.`), m.variants > 1 && h('p.quiet', `This is one of ${num(m.variants)} versions of the job.`), m.url && link({ words: 'Page on the wiki', out: true, go: m.url })] },
};
const AT_ONCE = 5; // so many things a trade wants show at the left of the card how much of them is there. Of a longer list the first four
const wants = (j) => j.trade?.wants ?? j.more?.wants ?? []; const gives = (j) => j.trade?.gives ?? j.more?.gives ?? [];
const sets = (j) => j.trade?.sets ?? j.more?.sets ?? [];
/** One of several, drawn at random. What comes together stands together. */
function drawnOnes(all) {
  const together = (s) => s.items.map(named).join(' with '); const often = all.filter((s) => !s.rare); const seldom = all.filter((s) => s.rare);
  return block({ level: 3, title: `One of these ${num(often.length)}, drawn at random`, key: 'sets', parts: [rows({ key: 'sets', about: 'What Wikelo draws from', first: 6, more: `Show all ${num(often.length)}`, rows: often.map((s, i) => ({ id: `${i}`, name: together(s), go: s.items.length === 1 && s.items[0].entryId ? ['sell', { tab: 'worth', id: s.items[0].entryId }] : null })) }),
    seldom.length > 0 && h('p.quiet', `The game files also list ${and(seldom.map(together))}, with a chance close to zero.`)].filter(Boolean) });
}
/** What the web still has to say, or could not. Who came by a list or by the game asks for it himself. */
const late = (view, j) => (!j.looks && j.more?.unasked ? link({ words: 'Look up what else you get', sign: 'search', key: 'look it up', go: () => { lookUp(view, j.id); view.again(); } }) : j.looks === 'looking' ? h('p.quiet', 'Looking up what else you get \u2026') : j.looks === 'failed' ? note({ sign: 'warn', words: j.more?.pools?.length || gives(j).length || sets(j).length ? 'What else you get could not be looked up.' : 'The rewards could not be looked up.', buttons: [{ words: 'Try again', go: () => { lookUp(view, j.id); view.again(); } }] }) : null);

/** A trade is as hard as what he wants: how much of that is there. */
function brings({ wants: all }, rest, can) {
  const open = all.filter((w) => w.have < needOf(w)); const show = [...open, ...all.filter((w) => !open.includes(w))].slice(0, all.length > AT_ONCE ? 4 : AT_ONCE); const more = all.length - show.length;
  return { title: can ? 'Can you do it?' : 'What he wants', says: open.length ? `You still need ${plural(open.length, 'thing')}` : can ? 'Yes, you have it all' : 'You have it all', parts: [gauges(show.map((w) => ({ name: w.name, have: w.have, of: needOf(w), words: `${num(w.have)} of ${num(needOf(w))}${w.scu ? ' SCU' : ''}`, go: w.entryId ? ['sell', { tab: 'worth', id: w.entryId }] : null }))), more > 0 && link({ words: `${num(more)} more things`, sign: 'chevron', key: 'more wants', go: rest })] };
}
/** How hard it is for one, and the best of what one gets: the left of the card. can: the check above it says that he can take it, only then it says "Yes"; two answers to one question must not differ. How it goes stands at the right, and with its tabs whatever else there is to know. */
function inside(view, j, can) {
  const { m, more, trade } = j; const group = !!noted(m, 'group'); const [prize] = pools(more); const maybe = m.tips.some((t) => MAYBE.test(t.text)); const rated = m.hard?.some((x) => x.level >= 1);
  const bare = !trade && !rated && (!maybe || PANELS.gets.has(j)); // nothing to say at the left: how it goes takes the whole card
  const low = view.form === 'wide' || bare; // no room there below the gauges, so the tab says what one gets
  const there = Object.entries(PANELS).filter(([, p]) => p.has(j)).map(([id, p]) => ({ id, words: low && id === 'gets' && prize?.chance === 100 ? 'You get a blueprint' : low && id === 'gets' && (prize || maybe) ? 'Maybe a blueprint' : p.words }));
  const seen = kept(`side ${m.uuid}`, j.open.length && pools(more).length === 1 ? 'gets' : 'steps'); const open = there.some((t) => t.id === seen.value) ? seen.value : 'steps'; const turn = (to) => () => { seen.value = to; view.redraw(); };
  const plus = [m.rep[0] && `+${num(m.rep[0].amount)} points`, m.opens.now > 0 && `opens ${plural(m.opens.now, 'job')}`].filter(Boolean);
  const again = () => { lookUp(view, j.id); view.again(); };
  const get = open === 'gets' || low ? null : prize ? { draw: 'blueprint', words: prize.short, line: start(plus.join(', ')), go: turn('gets') } : maybe ? { draw: 'blueprint', words: 'A blueprint, sometimes', line: j.looks === 'looking' ? 'Looking it up \u2026' : j.looks === 'failed' ? 'It could not be looked up. Try again' : more?.unasked ? 'Look it up' : start(plus.join(', ')), go: j.looks !== 'looking' && (j.looks || more?.unasked) ? again : null } : null;
  const c = trade ? brings(trade, turn('bring'), can) : canDo({ title: can ? 'Can you do it?' : 'How hard is it?', says: m.hard && (can ? (group ? 'Yes, with friends' : 'Yes, alone') : group ? 'For a group' : 'Doable alone'), line: can && group ? 'Too much for one person.' : null, levels: m.hard?.map((x) => ({ name: x.name, level: x.level, long: `${x.name} ${x.level} of 7, ${x.text}` })) ?? [], get });
  const gets = !get && !low && open !== 'gets' && facts([m.rep[0] && { sign: 'ladder', words: `+${num(m.rep[0].amount)} points`, go: turn('gets') }, m.opens.asks > 0 && view.params.tab !== 'near' && { sign: 'door', words: plural(m.opens.asks, 'job asks for it first', 'jobs ask for it first'), go: turn('gets') }]);
  const offer = m.isTrade && link({ words: 'See the trade', sign: 'trade', go: ['progress', { tab: 'trade', id: m.uuid }] }); const side = [tabs({ about: 'About this job', key: 'about', open, onpick: (id) => turn(id)(), rows: there }), PANELS[open].draw(view, j)].flat(3).filter(Boolean);
  return card(bare ? { parts: [...side, offer], size: 'fill', key: 'job card' } : { ...c, parts: [...c.parts, gets, offer], size: 'fill', key: 'job card', side });
}

/** Where it happens stands behind the name. What one fights against says more than the kind of the job, and the place where the next step happens says most. */
const sky = (m) => sceneFor({ system: m.systems[0] });
export const sceneOf = (m, place) => (place ? sceneFor({ place, job: m.type, system: m.systems[0] }) : m.check && noted(m, 'spot') ? 'platforms' : m.fight === 'foot' || m.fight === 'both' ? 'bunker' : m.fight === 'ships' ? 'fight' : sceneFor({ job: m.type, system: m.systems[0] }));

/** While the game says nothing the way to a job is counted from where the player was last. Said where such a way is in view. */
const asOf = (view) => { const words = countedFrom(view.me); return words && (() => note({ sign: 'pin', key: 'from', near: true, words, buttons: [{ words: 'Somewhere else?', key: 'where', go: (e) => view.ask('place', e.currentTarget) }] })); };

/** The right side for one job: { scene, right, cards } to put into what draw() gives. under: what the page has to say right below the button. from: false where the list beside it says already from where the flights are counted. A job the game tracks and no list knows has only what the game says of it: { title, from, on }. */
export function jobSide(view, j, { under = [], from = true } = {}) {
  if (!j.m && j.on) { const says = onIt(view, j); return { scene: 'space', right: [() => answer({ at: 'scene', over: j.title, by: [j.from].filter(Boolean) }), () => verdict({ state: says.state, words: says.words, lines: [...says.lines.filter(Boolean), 'It is in no list, so its pay and what it needs are not known.'] }), ...says.parts, () => main(says.main ?? { sign: 'list', words: 'Show the jobs open to you', go: ['jobs', { tab: 'can' }] })], cards: [] }; }
  const go = () => main({ sign: 'list', words: 'Show the jobs open to you', go: ['jobs', { tab: 'can' }] });
  if (j.none) { const there = !['off', 'away', 'calling', 'asleep'].includes(j.none); return { scene: 'space', right: [() => answer({ at: 'scene', words: there ? 'You are on no job right now' : 'The game is not connected', lines: [there ? 'Take one in the mobiGlas, and it shows here.' : 'The job you are on shows here while the game runs.'] }), go], cards: [] }; }
  if (!j.m) return { scene: 'space', right: [() => answer({ at: 'scene', words: 'This job is no longer in the game\u2019s data', lines: ['It may have been taken out with the last patch.'] }), go], cards: [] };
  const says = judge(view, j); const lines = (says.lines ?? []).filter(Boolean); const shut = view.form === 'narrow' && !says.rows; const upper = shut ? lines.slice(0, 1).filter((x) => typeof x === 'string' && x.length < 60) : lines; // in a low window the button comes before the small print, or it is not in view
  const beside = [...(says.beside ?? []), j.shown && { sign: 'close', words: 'Stop this way', key: 'stop', go: () => view.unfollow() }].filter(Boolean);
  return { scene: says.rows ? sky(j.m) : sceneOf(j.m, j.on?.todo?.place), right: [ // several conditions with their buttons run over the whole picture, so they get a quiet one
    () => head(view, j), () => verdict({ state: says.state, words: says.words, lines: upper, rows: says.rows, most: 3 }), j.m.trouble && (() => note({ sign: 'warn', key: 'trouble', words: j.m.trouble })), ...(says.parts ?? []), () => buttons([says.main && main(says.main), ...beside.map((x) => link(x))]), ...lines.filter((x) => !upper.includes(x)).map((x) => () => h('p', x)), ...(says.under ?? []), (from || view.form === 'narrow') && j.m.way?.minutes != null && asOf(view), ...under].filter(Boolean), cards: [() => inside(view, j, says.state === 'yes' || says.state === 'likely')] };
}

/** The numbers in the tabs of the area, counted as the large line of each tab counts them. */
export const count = async (view) => { const [can, near, all] = await Promise.all([{ mine: 'can' }, { mine: 'near' }, {}].map((o) => view.call('missions', { ...o, limit: 1 }))); return { can: can.total, near: near.total, ask: can.unread, all: all.total }; };

// --- The list "Open to you" ---
/** The picture over the best job, another one than what stands behind the page. */
const banner = (r, behind) => [/^(Hauling|Delivery|Collection)$/.test(r.type) ? 'crates' : sceneOf(r), 'convoy'].find((x) => x !== behind);
/** What pays best for the ship and from the place of the player, best first. by 'all': the most money, however long it takes. */
export async function openOf(view) {
  const [best, you, game, list] = await Promise.all([view.call('bestJobs', view.params.everywhere ? { guided: false } : {}), view.call('you'), view.call('game'), view.call('missions', { mine: 'can', limit: 1 })]);
  const [top, ...rest] = best.rows.slice(0, 18); // by the hour a job behind a jump tunnel is the answer only when it brings clearly more. What stands below the answer goes by the number one sees
  const all = view.params.by === 'all' ? [...best.rows].sort((a, b) => (b.net ?? 0) - (a.net ?? 0)) : top ? [top, ...rest.sort((a, b) => b.perHour - a.perHour)] : []; const job = game?.now?.job ?? null; const on = job && await nowOn(view, job);
  return { rows: all.slice(0, 18).map(({ steps: _, ...r }) => r), better: best.better, others: best.other.slice(0, best.better).map(({ steps: _, ...r }) => r), beginner: best.first, asks: best.ask, only: best.beyond && best.guided, total: list.total, hidden: list.hidden, ranks: { known: you.ranks.known, all: you.ranks.all, moved: you.ranks.moved ?? [] },
    on: job && { id: job.id, title: job.title, from: job.from, now: on, words: on.todo ? part(on.todo) : job.total > 0 ? `${num(job.done)} of ${num(job.total)} done` : null }, state: game?.state ?? 'off' };
}
/** Only legal jobs, or all of them: the one switch of the whole helper. */
export const legal = (view, hidden = 0) => { const el = toggle({ words: 'Legal only', key: 'legal', on: !!view.settings.legalOnly, onturn: (on) => view.call('setSettings', { legalOnly: on }) }); if (hidden && view.settings.legalOnly) el.dataset.hint = `${plural(hidden, 'illegal job is', 'illegal jobs are')} hidden.`; return el; };
const yours = (d) => d.on && facts([{ sign: 'job', words: `Your job: ${[shortTitle(d.on.title), d.on.words].filter(Boolean).join(', ')}`, go: ['jobs', { tab: 'job', id: d.on.id, byGame: true }] }]);
/** What is open has no known pay and time, so nothing of it can be called the best; or nothing is open at all. beside: a job with a button of its own stands at the right. */
function bare(view, d, beside) {
  const go = d.total ? { words: d.total === 1 ? 'Show it' : `Show all ${num(d.total)}`, sign: 'job', go: ['jobs', { tab: 'can', all: true }] } : { words: 'Show what is one step away', sign: 'job', go: ['jobs', { tab: 'near' }] };
  return [() => empty({ at: 'column', words: d.total ? `${plural(d.total, 'job')} open to you` : 'No job is open to you right now', line: d.total === 1 ? 'Its pay or time is not known.' : d.total > 0 && 'Their pay or time is not known, so none can be called the best.', main: beside ? buttons([go]) : main(go) }), () => yours(d), () => legal(view, d.hidden)];
}
/** A list whose first row is the answer of the page. In one column nothing stands beside it, so the way on is a button of its own, right below the first. */
export function leading(view, o) {
  if (view.form !== 'narrow' || !o.rows.length) return o.rows.length ? [() => rows(o)] : [];
  const [{ bar: _, ...best }, ...rest] = o.rows; return [() => rows({ ...o, rows: [best], key: `${o.key ?? 'rows'} best`, about: 'The best one' }), () => main({ ...OPEN_JOB, key: 'open the best', go: best.go }), rest.length > 0 && (() => rows({ ...o, rows: rest, lead: null, first: o.first - 1 }))].filter(Boolean);
}
/** The left column with that list. behind: the scene of the page; open: the job that stands beside it; keep: that one is what the page is about, so the list is only there to go on from. */
export function openSide(view, d, { open, keep = false, behind = null }) {
  if (!d.rows.length) return bare(view, d, !!open || keep);
  const all = view.params.by === 'all'; const of = (r) => (all ? r.net : r.perHour); const titles = d.rows.map((r) => r.title); const boxes = d.others.filter((r) => r.box).length;
  const more = all ? [] : d.rows.filter((r) => r.perHour > d.rows[0].perHour); const jump = d.rows[0].own && more.length > 0 && more.every((r) => !r.own) && 'What pays more needs a jump.';
  const row = (r, i) => ({ id: r.uuid, go: () => view.set({ id: r.uuid, byGame: null }), name: i ? shortTitle(r.title, titles) : r.title, marks: r.can === 'likely' ? h('span.unseen', 'most likely open') : [],
    line: [all ? `in ${minutes(r.minutes)}` : `${sum(r)} in ${minutes(r.minutes)}`, ...elsewhere(r), bad(r), i > 0 && r.group && 'for a group', !i && slender && r.rough && 'could be half or double', r.unknownBox && 'may not fit'], number: all ? sum(r) : hourly(r.perHour), unit: i ? null : all ? 'aUEC' : 'an hour', bar: of(r) / most });
  // one question at a time: whose ranks nobody knows says first whether there are any, then which ship it is
  const ask = d.settles > 0 ? () => toggle({ look: 'tick', key: 'none', words: 'I have no points with anybody yet', line: `Settles ${num(d.settles)} jobs at once.`, onturn: () => none(view) }) : d.asks === 'ship' && boxes > 0 ? () => view.need({ ship: `${plural(boxes, 'job')} with boxes would pay more` }) : null;
  const from = !keep && countedFrom(view.me);
  const first = (view.form === 'wide' ? 5 : 7) - !!d.on - !!from - !!strange(view) - !!ask; const most = Math.max(...d.rows.filter((r, i) => i < first || r.uuid === open).map((r) => of(r) ?? 0));
  const about = [() => yours(d), from && (() => facts([{ sign: 'pin', words: [from, ' ', link({ sign: null, words: 'Somewhere else?', key: 'where', go: (e) => view.ask('place', e.currentTarget) })] }]))]; const slender = view.form === 'narrow'; // there the best job and its button come first, or they are not in view
  return [
    () => answer({ at: 'column', words: `${plural(d.total, 'job')} open to you` }),
    ...(slender ? [] : about),
    !keep && (() => tabs({ about: 'Order', open: all ? 'all' : 'hour', onpick: (to) => view.set({ by: to === 'hour' ? null : to, id: null }), rows: [{ id: 'hour', words: 'By the hour' }, { id: 'all', words: 'In all' }], end: legal(view, d.hidden) })),
    ...leading(view, { about: 'Jobs open to you', open, rows: d.rows.map(row), lead: { picture: view.form !== 'narrow' && banner(d.rows[0], behind), note: d.beginner && !all ? 'Chosen for a first job: easy, in Stanton, alone, in any ship.' : jump || null }, first, more: false }),
    ...(slender ? about : []),
    ask,
    () => links([!keep && d.better > 0 && view.me.ship && !strange(view) && { sign: 'ship', words: `${num(d.better)} better ${d.better === 1 ? 'one needs' : 'ones need'} another ship`, key: 'better', go: (e) => bigger(view, d, e.currentTarget) }, { sign: 'filter', words: `Filter all ${num(d.total)}`, go: ['jobs', { tab: 'can', all: true }] }], { at: 'foot' }),
  ].filter(Boolean);
}
/** Whose rank nobody knows has none: that settles every job which asks for one. */
export async function none(view) { await view.call('setRepAll', true); view.toast('Unknown ranks count as none now.', { undo: async () => { await view.call('setRepAll', false); view.again(); } }); view.again(); }
/** What the search row finds in a list before it looks everywhere. */
export function seek(text, list) {
  const word = text.trim().toLowerCase(); return !word ? null : list.filter((r) => `${r.title} ${r.from ?? ''}`.toLowerCase().includes(word)).slice(0, 6).map((r) => ({ name: r.title, sign: 'job', line: [r.net != null && sum(r), r.minutes != null && minutes(r.minutes)].filter(Boolean).join(' in '), address: jobAt(r.uuid) }));
}
/** What would pay more with another ship, and which one that is. */
function bigger(view, d, at) {
  const box = small({ at, title: `${num(d.better)} better ${d.better === 1 ? 'one needs' : 'ones need'} another ship`, content: () => [rows({ key: 'better', about: 'Better paid with another ship', heads: { name: null, number: 'an hour' }, rows: d.others.map((r) => ({ id: r.uuid, name: r.title, line: [start(r.why), bad(r)], number: hourly(r.perHour), go: () => { box.close(); view.set({ id: r.uuid }); } })) }), buttons([{ words: 'Which ship can do it?', sign: 'ship', go: () => { box.close(); view.go(shipFor(d.others[0].why)); } }])] });
}
