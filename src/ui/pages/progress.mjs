// Progress, Next up: what one is closest to. The next rank with the job that brings it over the line, the goal in hand, what is running, and the ranks after that.
import { answer, block, buttons, card, h, kept, link, main, note, num, OPEN_JOB, picture, plural, ranks, sceneFor, steps, stones, tiles, timeline } from '../parts/index.mjs';
import { anywhere, elsewhere, goalPicture, HOW_TO_READ, inWork, jobFacts, jobPicture, jobsAway, jobsTo, ladder, named, onlyNote, onTheWay, opensPlate, pay, whole } from './shared-progress-1.mjs';
import { sizeOf } from './shared-progress-2.mjs';

export const title = 'What am I closest to?';
export const every = 30; // the clocks of what is running
const CLOSE = 5; // jobs. A rank that takes more stands behind a goal in hand
const LATER = 3; // so many ranks stand under "After that"
const MINUTE = 60000;
const TIMERS = ['progress', { tab: 'timers' }]; const HANGAR = ['progress', { tab: 'timers', part: 'hangar' }]; const GOALS = ['progress', { tab: 'goals' }]; const READ = ['progress', { tab: 'you', read: true }];

export async function load(view) {
  const [next, tracks, you, goals, timers, game] = await Promise.all([view.call('nextRanks', { limit: LATER + 2, ...anywhere(view) }), view.call('repTracks'), view.call('you'), view.call('goals'), view.call('timers'), view.call('game')]);
  const last = (g) => g.touched ?? g.started ?? g.addedAt ?? 0; const [goal = null, ...others] = [...goals.own, ...goals.builtIn.filter((g) => g.begun)].filter((g) => g.next).sort((a, b) => last(b) - last(a));
  const near = next.filter((r) => r.job); const home = view.me.place?.system ?? null; const guide = view.guided && !view.params.everywhere ? home : null;
  const lead = !tracks.some((t) => t.rep > 0) && !goal ? 'first' : near[0]?.runs <= CLOSE ? 'rank' : goal ? 'goal' : near.length ? 'rank' : 'none';
  return { lead, near, only: lead !== 'rank' ? null : near[0].guided ?? (guide && near.some((r) => elsewhere(r.job, guide)) ? guide : null), tracks, known: you.ranks, goal, others: others.length, first: goals.builtIn[0], timers, hangar: goals.hangar?.clock ?? null, ends: game.now?.job?.endsAt ?? null, home, job: lead === 'rank' ? await view.call('mission', near[0].job.uuid) : null };
}

/** Everything that waits, on one line. The same timer set twice is one pin. */
function waiting({ timers, hangar, ends }) {
  const once = timers.filter((t, i) => !timers.slice(0, i).some((x) => x.text === t.text && Math.abs(x.until - t.until) < MINUTE));
  return [...once.map((t) => ({ id: t.id, at: t.until, words: t.text, sign: /claim/i.test(t.text) ? 'ship' : /refin/i.test(t.text) ? 'ore' : 'clock', go: TIMERS })),
    ends && { id: 'job', at: ends, words: 'Your job ends', sign: 'crate', go: ['jobs', { tab: 'job', byGame: true }] },
    hangar && { id: 'hangar', at: hangar.phase === 'open' ? hangar.closesAt : hangar.opensAt, words: `Executive Hangar ${hangar.phase === 'open' ? 'shuts' : 'opens'}`, sign: 'door', go: HANGAR }].filter(Boolean);
}

/** The steps of a goal under its words in the card: a small piece for each, and how many are done. */
function stepsOf({ steps: all, next }) {
  const at = (is) => all.flatMap((s, i) => (s[is] ? [i] : [])); const done = at('done');
  return h('div', stones({ done, of: all.length, now: all.indexOf(next), optional: at('optional'), small: true, words: 'Steps' }), h('p.quiet', `${num(done.length)} of ${num(all.length)} done`));
}

export function draw(view, d) {
  const { goal, job, lead, known } = d; const [r] = d.near; const after = d.near.filter((x) => lead !== 'rank' || x !== r).slice(0, LATER);
  const toRank = (x) => ['progress', { tab: 'rank', id: x.id }]; const toGoal = (g) => ['progress', { tab: 'goal', id: g.id }]; const toJob = ['jobs', { tab: 'job', id: r?.job.uuid }];
  const step = goal?.next; const next = step && (step.head ?? step.text); const many = goal?.steps.length > 1; const waits = onTheWay(view);
  const over = kept('goal finished', null); // the last step was ticked while this page is open
  const tick = async () => {
    const say = (on) => view.call(goal.level ? 'tick' : 'check', goal.id, step.id, on); await say(true); const { own, builtIn } = await view.call('goals'); const now = [...own, ...builtIn].find((g) => g.id === goal.id);
    const last = now && !now.next; over.value = last ? now : null; view.toast(last ? `Goal finished: ${goal.title}` : 'Step ticked off.', { undo: async () => { over.value = null; await say(false); }, ...(last && { button: { words: 'Open goals', go: GOALS } }) }); view.redraw();
  };
  const done = () => step.rank && step.have != null ? null : buttons([{ words: 'Done', sign: 'check', key: 'done', go: tick }]); // a rank ticks its step by itself
  const beside = view.form === 'tall' && goal && lead !== 'goal' && !(step.rank && step.have != null); // the tall window holds the whole page only when both presses stand in one line
  const near = goal && !goal.level && step.rank ? null : `Next: ${next}`; // an own goal made of a rank says it in its title
  const amount = step?.need ? (step.rank ? step.have != null && `${plural(Math.max(0, step.need - step.have), 'point')} to go` : `${num(step.have ?? 0)} of ${num(step.need)} ${step.unit ?? ''}`.trim()) : null;

  const LEAD = {
    rank: { head: [() => answer({ ...jobsTo(r.runs, r.next.name, r), lines: [`${num(r.rep)} of ${plural(r.next.min, 'point')}${inWork(r, d.tracks)}. This job gives ${num(r.job.gain)}.`] }), () => ranks(ladder(r, d.tracks, { size: 'middle', gain: r.job.gain }))],
      left: [() => main({ ...OPEN_JOB, go: toJob }), () => link({ words: 'Other jobs', sign: 'list', go: toRank(r) }), () => onlyNote(view, d.only)] },
    goal: { head: [() => answer({ words: near ? next : goal.title, rest: near && goal.title, lines: [amount] })],
      left: [() => main({ sign: 'goal', words: 'Open the goal', go: toGoal(goal) }), done] },
    first: { head: [() => answer({ words: `Start with "${d.first.title}"`, rest: d.first.summary, lines: [sizeOf(d.first)] })],
      left: [() => main({ sign: 'goal', words: 'Show me the first step', go: toGoal(d.first) })] },
    none: { head: [() => answer({ words: 'Nothing is close right now', lines: ['No job that is open to you raises one of your ranks. A goal takes you further.'] })],
      left: [() => main({ sign: 'goal', words: 'Pick a goal', go: GOALS })] },
  }[lead];
  const marks = waiting(d);
  const running = () => (marks.length ? block({ title: 'Coming up', parts: timeline({ marks }) }) : note({ sign: 'clock', words: 'Nothing is running.', buttons: [{ words: 'Start a timer', go: TIMERS }] }));
  const none = async () => { await view.call('setRepAll', true); view.toast('All your ranks count as none.', { undo: () => view.call('setRepAll', false) }); };

  const more = () => after.length > 0 && !waits && (known.all || known.known === known.of ? link({ sign: 'ladder', words: 'All ranks', go: ['progress', { tab: 'ranks' }] }) : [h('p.quiet', `The helper knows ${num(known.known)} of ${num(known.of)} ranks.`), link({ sign: 'eye', words: 'Read the rest', go: READ })]);

  return {
    scene: sceneFor({ page: 'progress' }), head: LEAD.head,
    left: [...LEAD.left, () => waits, ...(view.form === 'narrow' ? [] : [running, more])], foot: view.form === 'narrow' ? [running, more] : [], // in one column the job comes before what is running
    cards: [
      () => lead === 'rank' && card({ title: whole(job.title), ...pay(job), size: 's', go: toJob, facts: jobFacts(job, view, d.home), side: picture({ name: jobPicture(job), dim: true, slim: '12% 50%', plate: opensPlate(r.next.name, r.opens) }) }),
      () => lead === 'first' && card({ title: 'Your first step', says: d.first.next.head, size: 'l', parts: stepsOf(d.first), side: picture({ name: goalPicture(d.first), dim: true }) }),
      () => !goal && over.value && card({ title: 'Goal finished', says: over.value.title, size: 's', parts: [over.value.steps.length > 1 && stepsOf(over.value), buttons([{ words: 'Open goals', sign: 'goal', key: 'done', go: GOALS }])], side: picture({ name: goalPicture(over.value), dim: true }) }),
      () => goal && card({ title: 'Your goal', says: goal.title, ...(lead === 'goal' ? { line: goal.summary, size: 'm', parts: many && stepsOf(goal) } : { line: [near, amount], size: 's', parts: [many && stepsOf(goal), beside ? buttons([{ words: 'Done', sign: 'check', key: 'done', go: tick }, { words: 'Open it', ear: `Open it: ${goal.title}`, key: 'open goal', go: toGoal(goal) }]) : done()] }), side: picture({ name: goalPicture(goal), dim: true }),
        link: [lead !== 'goal' && !beside && { sign: 'goal', words: 'Open the goal', go: toGoal(goal) }, d.others > 0 && { sign: 'list', words: `${plural(d.others, 'more goal')} in hand`, go: GOALS }].filter(Boolean) }),
      () => (lead !== 'rank' || !after.length) && !waits && !known.all && known.known < known.of && card({ ...(known.known ? { title: `The helper knows ${num(known.known)} of ${num(known.of)} ranks`, line: 'It can read the rest off the game.' } : { title: 'Do you have ranks already?', line: 'The helper can read them off the game.' }), size: 'm',
        parts: buttons([{ words: 'Show me how', go: READ }, !known.known && { words: 'I have none yet', key: 'none', go: none }]), side: [steps({ rows: HOW_TO_READ(view), about: 'How to read ranks' })] }),
      () => after.length > 0 && block({ title: 'After that', parts: tiles(after.map((x) => { const { number, unit } = jobsAway(x, view); const from = x.rank?.min ?? 0; return { id: x.id, go: toRank(x), over: named(x, d.tracks), number, unit, name: `to ${x.next.name}`, line: x.opens.count ? `opens ${plural(x.opens.count, 'more job', 'more jobs')}` : null, done: { have: x.rep - from, of: x.next.min - from } }; }), { across: 3, about: 'After that', key: 'after' }) }),
    ],
  };
}
