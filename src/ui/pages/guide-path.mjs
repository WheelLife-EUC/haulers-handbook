// Guide me, the whole path: how far one is, and where one can go on. Eight parts at the left, the steps of the open one at the right, under them what one has reached.
import { answer, card, facts, fold, h, howOld, main, minutes, path, plural, small, tiles } from '../parts/index.mjs';
import { count, gone, jump, partScene, stageOf, stops, turned, walked } from './shared-guide.mjs';

export const title = 'How far am I, and where can I go on?';
const STATE = { done: 'done', known: 'known', now: 'here', skipped: 'skipped' }; const SAID = { done: 'done', known: 'you know it', now: 'you are here', skipped: 'skipped' }; // a step as path() wants it, and what stands beside it
const MEDAL = { money: 'wallet', rank: 'badge', goal: 'ladder', stage: 'map', blueprint: 'page' };
const medal = (r) => MEDAL[r.id.split('-')[0]] ?? 'badge';
const ROOM = { two: 206, one: 156 }; // words of the page itself, so that fewer than 250 are in view in two columns and fewer than 200 in one

export async function load(view) {
  const [c, parts] = await Promise.all([view.call('coach'), view.call('coachPath')]);
  return { ...turned(c), of: c.of, done: c.done, step: c.step && { id: c.step.id, title: c.step.title, n: c.step.n }, stages: c.stages, parts, reached: c.reached.toReversed().map(({ id, name, at }) => ({ id, name, at })), next: c.nextMilestone };
}

export function draw(view, d) {
  if (!d.of) return gone();
  const room = ROOM[view.form === 'narrow' ? 'one' : 'two'];
  const here = stageOf(d.stages); const shown = d.stages.find((p) => p.id === view.params.stage) ?? here; const stepsOf = (part) => d.parts.find((p) => p.id === part.id).steps; const all = stepsOf(shown); const narrow = view.form === 'narrow';
  const toDo = (list) => list.filter((s) => s.state === 'now' || s.state === 'open'); const time = toDo(all).reduce((sum, s) => sum + s.minutes, 0); // what was skipped does not come again
  const large = d.step ? `You are at step ${d.step.n} of ${d.of}, in part ${d.stages.indexOf(here) + 1} of ${d.stages.length}` : `${walked(d)} are done`; const rest = d.step ? `${plural(toDo(stepsOf(here)).length, 'step')} to go in this part.` : 'From here on you get advice.';
  const press = d.on ? { words: d.step ? 'Go on with my step' : 'Show me the advice', sign: d.step && 'arrow', go: ['guide', {}] } : { words: 'Turn it on', sign: 'helmet', go: () => view.guide(true) };

  const leftOut = (p) => d.step && !p.done && d.stages.findIndex((x) => x.id === p.id) < d.stages.indexOf(here); // jumped over: its steps come at the end
  const list = () => path({ look: 'rows', open: shown.id, stages: stops(d.stages, (p) => () => view.set({ stage: p.id })).map((p) => (leftOut(p) ? { ...p, name: [p.name, ' ', h('small.quiet', 'left out')] } : p)) });
  const before = d.stages.slice(0, d.stages.indexOf(shown)).reduce((sum, p) => sum + p.of, 0); // steps of the parts before this one
  const says = time ? minutes(time) : 'Nothing left to do';
  // What one has reached, the two newest and what comes next, the others at a press. Beside a long part it waits under its name, and if that is not enough the goal of the part is only said by its row
  const coming = d.next?.name.replace(/^Your first (?=\d)/, ''); const next = d.next && { sign: 'flag', words: `Next: ${coming[0].toLowerCase()}${coming.slice(1)}`, more: d.next.left && `${d.next.left.replace(/ aUEC$/, '')} to go` }; const reached = d.reached.slice(0, 2);
  const every = () => facts([...d.reached.map((r) => ({ sign: 'check', words: r.name, more: howOld(r.at, 'ago') })), !d.reached.length && { words: 'Nothing yet' }, next]);
  const more = d.reached.length > reached.length && { words: `All ${d.reached.length}`, key: 'all reached', go: (e) => small({ at: e.currentTarget, title: 'Reached so far', content: every() }) };
  const words = count(large, rest, press.words, d.stages.map((p, i) => [p.name, p.state !== 'done' && i + 1, leftOut(p) && 'left out']), shown.done, 'of', shown.of, shown.name, says, all.map((s) => [s.title, s.minutes, 'min', SAID[s.state]]), 'Reached so far');
  const goal = words + count(shown.goal) <= room; const fits = goal && words + count(shown.goal, reached.length ? reached.map((r) => r.name) : 'Nothing yet', next && [next.words, next.more], more && more.words) <= room;
  const steps = () => card({
    title: shown.name, says, line: [goal && shown.goal, narrow && `${shown.done} of ${shown.of} done`], key: `part ${shown.id}`,
    side: path({ look: 'steps', key: 'step', about: `The steps of "${shown.name}"`, stages: all.map((s, i) => ({ id: s.id, name: s.title, n: before + i + 1, minutes: s.minutes, state: STATE[s.state] ?? 'next', go: s.state === 'now' ? ['guide', {}] : jump(view, s, d.step) })) }),
  });
  const lines = () => facts([...reached.map((r) => ({ sign: 'check', words: r.name })), !reached.length && { words: 'Nothing yet' }, next], narrow ? {} : { across: 3 });
  const medals = () => (!fits ? fold({ words: 'Reached so far', key: 'reached' }, every) : view.form !== 'tall' || !reached.length ? card({ key: 'reached', title: 'Reached so far', parts: [lines()], link: more })
    : card({ key: 'reached', title: 'Reached so far', link: more, parts: [tiles([...reached.map((r) => ({ id: r.id, picture: medal(r), name: r.name })), next && { id: 'next', picture: medal(d.next), name: next.words, line: next.more }].filter(Boolean), { look: 'counts', across: 3 })] }));

  return {
    scene: partScene(shown.id), low: true, sticky: true,
    left: [() => answer({ at: 'column', words: large, rest }), () => main(press), !narrow && list],
    right: [steps, !narrow && medals],
    foot: narrow ? [list, medals] : [],
  };
}
