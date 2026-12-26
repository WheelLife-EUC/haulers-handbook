// All goals: the one in hand with its next step, a field for one's own, and what one could start next, sorted by how far along a player is.
import { answer, block, card, empty, kept, main, num, pick, picture, rows, textField, tiles } from '../parts/index.mjs';
import { doneOf, headOf, inHand, isOver, looksOf, nthOf, pathOf, sizeOf, tooLong } from './shared-progress-2.mjs';

export const title = 'Goals';
export async function load(view) {
  const { own, builtIn } = await view.call('goals'); const hand = inHand({ own, builtIn }); const over = [...own, ...builtIn].filter(isOver); const taken = new Set([...hand, ...over].map((g) => g.id));
  const stages = [...new Set(builtIn.map((g) => g.level))].map((name) => ({ name, goals: builtIn.filter((g) => g.level === name && !taken.has(g.id)) }));
  return { hand, over, stages, first: stages.flatMap((s) => s.goals)[0] ?? null };
}

const LONGEST = 80; // it is the large line of its page
const to = (goal) => ['progress', { tab: 'goal', id: goal.id }];
/** What comes next in a goal, for the line under its name. */
const next = (goal) => (!goal.next ? 'No steps yet' : tooLong(goal, goal.next) ? `Next: ${nthOf(goal, goal.next).toLowerCase()}` : `Next: ${headOf(goal, goal.next)}`);
const flat = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** For the search at the top: goals by any of their words. What none is called can be written down as one's own. */
export function find(text, view, { hand, over, stages }) {
  const words = flat(text).split(' ').filter(Boolean); if (!words.length) return null; const has = (g) => { const all = flat([g.title, g.kind, g.level, g.summary, ...g.steps.map((s) => s.text)].filter(Boolean).join(' ')); return words.every((w) => all.includes(w)); };
  const hits = [...hand, ...stages.flatMap((s) => s.goals), ...over].filter(has).map((g) => ({ name: g.title, sign: 'goal', line: hand.includes(g) ? next(g) : sizeOf(g), address: to(g) }));
  return hits.length ? hits : [{ name: `Add "${text.trim()}"`, sign: 'plus', line: 'No goal is called that. You can write it down as your own.', address: ['progress', { tab: 'goals', add: text.trim() }] }];
}

/** Nothing in hand: the first one that is not done yet. Not even that: only the field for one's own. */
export function draw(view, { hand, over, stages, first }) {
  const [goal = null, ...others] = hand; const { params } = view; const lead = goal ?? first; const all = stages.map((s) => ({ ...s, goals: s.goals.filter((g) => g !== lead) })).concat(over.length ? { name: 'Finished', goals: over } : []);
  const open = all.find((s) => s.name === (params.stage ?? lead?.level)) ?? all[0]; const [one, ...rest] = open.goals; const low = view.form === 'narrow';
  const typed = kept('own goal', params.add ?? ''); // half typed it stays through news and through Back
  const add = async (text) => { typed.value = text; if (!text.trim()) throw new Error('Write down what you want to do first.'); if (text.trim().length > LONGEST) throw new Error(`Keep it under ${LONGEST} letters. The rest can be its first step.`); const { id } = await view.call('addGoal', { title: text.trim() }); typed.value = ''; view.go(['progress', { tab: 'goal', id }]); };
  const how = (g) => { const have = doneOf(g); return isOver(g) ? 'Done' : have ? `${num(have)} of ${num(g.steps.length)} done` : sizeOf(g); };
  const own = () => block({ title: 'Your own goal', parts: textField({ hint: 'What do you want to do?', value: typed.value, key: 'own goal', onvalue: (text) => { typed.value = text; }, button: { words: 'Add', key: 'add goal', go: add } }) });
  return {
    scene: lead ? looksOf(lead).scene : 'gate', cursor: params.add && 'own goal',
    about: { about: 'goals', title: 'Anything can become a goal', lines: ['Press "Add to goals" on any item, blueprint, job, rank or trade.'] },
    head: [
      () => (goal ? answer({ words: goal.title, rest: next(goal) }) : first ? answer({ words: first.title, rest: first.summary, lines: [sizeOf(first)] }) : answer({ words: 'Every goal here is done', rest: 'Write down what you want to do next.' })),
      () => goal && goal.steps.length > 0 && pathOf(goal, goal.next),
    ],
    left: [
      () => lead && main({ sign: 'goal', words: !goal ? 'Start here' : goal.steps.length ? 'Carry on' : 'Write down the first step', go: to(lead) }),
      () => others.length > 0 && block({ title: 'Also in hand', parts: rows({ about: 'Also in hand', key: 'in hand', look: 'one', first: 3, rows: others.map((g) => ({ id: g.id, name: g.title, line: next(g), ...(g.steps.length ? { number: num(doneOf(g)), unit: `of ${num(g.steps.length)}` } : {}), go: to(g) })) }) }),
      () => block({ title: goal ? 'Start another one' : 'Or something else', parts: pick({ about: 'How far along you are', look: 'rows', bars: false, key: 'stage', value: open.name, onpick: (stage) => view.set({ stage }), rows: all.map((s) => ({ value: s.name, words: s.name, count: s.goals.length })) }) }),
      () => !low && own(),
    ],
    cards: [
      () => one && card({ title: one.title, size: 'l', key: 'first', go: to(one), line: one.summary ?? (isOver(one) ? null : next(one)), facts: [{ sign: 'list', words: how(one) }], link: { sign: 'goal', words: isOver(one) ? 'Look at it again' : 'See this goal', key: 'first link', go: to(one) }, side: picture({ name: looksOf(one).photo, dim: true }) }),
      () => rest.length > 0 && tiles(rest.map((g) => ({ id: g.id, go: to(g), over: g.kind, name: g.title, picture: looksOf(g).drawing, line: how(g) })), { about: open.name, across: view.form === 'wide' ? 1 : 2, key: 'goal' }),
      () => !one && card({ title: open.name, parts: empty({ at: 'card', level: 3, words: 'Everything here is done' }) }),
    ],
    foot: [() => low && own()],
  };
}
