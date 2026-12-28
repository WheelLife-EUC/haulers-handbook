// What the running game and the notebook bring while the window is open and what is worth a short note: a job one began to track, an accident, steps that ticked themselves off. Owner: builder "frame".
import { clock, now, num } from '../parts/say.mjs';
import { call } from './nav.mjs';

const SETTLE = 10000; // the job from the last time comes a moment after the character does. Nobody picks a new one that fast
/** Goes through the answers of game() one by one: watch()(g) gives { job, happened }, each only when it is new. began: what happened before that is no news. */
export function watch(began = now()) {
  let up = null; let job = null; let last = began;
  return (g) => {
    const live = g?.now; if (!live) { up = null; return {}; } up ??= now();
    const [is, sad] = [live.job, live.happened]; const name = is ? is.id ?? is.title : null; const fresh = name != null && name !== job; if (fresh) job = name; const later = sad?.at > last; if (later) last = sad.at;
    return { job: fresh && is.id && now() - up > SETTLE ? is : null, happened: later ? sad : null };
  };
}
/** "You died at 11:58 PM, near Daymar." here: the place of game() at that moment, which has its name as it is spelled on every page; the game itself says "Area18". */
export const accident = ({ what, at, path, near = null }, here = null) => { const spelled = near ?? (here?.path === path && !here?.around ? here?.at : null) ?? path; return `You ${what === 'dead' ? 'died' : 'were knocked out'} at ${clock(at)}${spelled ? `, near ${spelled.split(', ')[0]}` : ''}.`; };
/** The button beside "What to do" that marks the place, see api/danger.js. Only where the game told an exact place: "near" a moon says nothing about a spot on it. */
export const attacked = ({ what, at, near = null, system = null }, call, toast) => (near && system ? { words: `Somebody ${what === 'dead' ? 'killed' : 'attacked'} me`, go: async () => { const got = await call('addDanger', { place: near, system, how: what === 'dead' ? 'killed' : 'attacked', at, fromGame: true }); toast(`${got.short} is marked. Runs that stop there warn you for ${got.days ?? 7} days.`, { undo: () => call('dropDanger', got.id) }); } } : null);
/** '"Start up and leave the hangar" is done, and the 4 steps before it.' */
export const ticked = (steps) => { if (steps.at(-1).says) return steps.at(-1).says; const before = steps.length - 1; return `"${steps.at(-1).title}" is done${before ? `, and the ${before > 1 ? `${num(before)} steps` : 'step'} before it` : ''}.`; };
/** "Not yet": what the helper ticked off by itself is open again. The guide goes back to each of its steps, so the first one comes last; if it stood even before that one, it stays there. A way or a job knows only its last step. */
export async function takeBack(steps) {
  const ours = steps.filter((s) => s.id != null); if (!ours.length) return call('stepDone', { undo: true });
  const [{ step }, stages] = await Promise.all([call('coach'), call('coachPath')]); const path = stages.flatMap((stage) => stage.steps.map((s) => s.id));
  for (const { id } of [...ours].reverse()) await call('coachStep', id, 'undo');
  if (step && path.indexOf(step.id) < path.indexOf(ours[0].id)) await call('coachJump', step.id);
}
/** What the panel over the game read last, for "Also open it in this window": the address of its page, or null when it read nothing new. was and is: hoverStatus() before and now. */
export function pointed(was, is) {
  const newest = is?.seen?.[0]; if (!newest || newest.at === was?.seen?.[0]?.at || newest.name !== is.last?.name) return null;
  return newest.kind === 'mission' ? ['jobs', { tab: 'job', id: newest.id.replace(/^mission:/, '') }] : newest.kind === 'ship' ? ['ships', { id: newest.id }] : ['search', { id: newest.id }];
}
