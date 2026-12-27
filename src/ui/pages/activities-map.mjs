// The way through an activity, drawn point by point: where one arrives, what one takes from there, where the job is accepted. One step at a time, with "Done" and "Back a step". Without an id it is the way of what is followed, and when nothing with a map is followed, all maps there are.
import { answer, block, buttons, card, facts, h, link, links, main, num, plural, routeMap, rows, small, steps, stones, texts, way } from '../parts/index.mjs';
import { backAStep, follow, ground } from './shared-earn.mjs';
import { looksOf } from './shared-progress-2.mjs';

export const title = (d) => (d?.route ? `Map: ${d.route.title}` : 'Maps');
export async function load(view) {
  const route = await view.call('route', { id: view.params.id }); if (route) return { route };
  return { route: null, maps: await view.call('maps') };
}
export const find = (text, view, { maps = [] }) => maps.filter((m) => m.title.toLowerCase().includes(text.toLowerCase())).map((m) => ({ name: m.title, sign: 'map', line: 'Its map', address: mapOf(m.id) }));

const mapOf = (id) => ['activities', { tab: 'map', id }];
const undo = (view) => () => view.call('stepDone', { undo: true });

/** What the drawing leaves out and who described the way, in a small window. */
const about = (r) => (e) => small({ at: e.currentTarget, title: 'About this map', wide: true, content: [
  h('p', 'Drawn from what players wrote, in our own words. The order and the turns are right. It is not to scale, and a dashed point may be somewhere near.'),
  r.unknown.length > 0 && block({ title: 'What nobody has written down', level: 3, parts: r.unknown.map((x) => h('p', `${x}.`)) }),
  block({ title: 'Who describes it', level: 3, parts: r.sources.map((s) => h('p', s.opens ? link({ words: s.title, out: true, go: s.url }) : s.title, h('small.quiet', ` ${s.patch ? `for ${s.patch}` : 'no game version named'}`))) }),
] });

function all(view, { maps }) {
  return {
    scene: 'gate', head: [() => answer({ words: 'Every way, drawn', rest: 'Pick one. Its map shows each point, from the flight there to the way out.' })],
    right: [() => card({ title: plural(maps.length, 'map'), key: 'maps', parts: rows({ about: 'All maps', key: 'maps', rows: maps.map((m) => ({ id: m.id, name: m.title, sign: 'map', line: `${plural(m.steps, 'step')}, ${plural(m.points, 'point')}`, go: mapOf(m.id) })) }) })],
  };
}

export function draw(view, d) {
  const { route: r } = d; if (!r) return all(view, d);
  const at = r.steps.findIndex((s) => s.id === r.at?.step); const picked = r.steps.findIndex((s) => s.id === view.params.step); const i = picked >= 0 ? picked : r.begun ? Math.max(0, at) : r.steps.findIndex((s) => s.points.length); /* whoever only looks sees a map at once */ const step = r.steps[i];
  const { points } = step; const here = r.begun && i === at; const n = points.findIndex((p) => p.state === 'now'); const now = here ? points[n] : null; const last = n === points.length - 1; // also where a step has no points at all
  const over = r.over && !now && picked < 0;
  const look = r.way ? ground({ kind: r.kind }) : looksOf({ id: r.goal }).scene; const show = (k) => view.set({ step: r.steps[k].id });
  const go = async () => { if (r.goal && !r.begun) await view.call('startGoal', r.goal, true); await follow(view, { kind: 'earn', id: r.id }); await view.set({ step: null }); };
  const done = async () => { await view.call('stepDone', now ? { point: n + 1 } : { n: step.n }); await view.set({ step: null }); view.toast(`Done: ${now ? now.at : step.title}.`, { undo: undo(view) }); };
  const beAt = async (k) => { await view.call('beAt', { id: r.id, step: r.goal && !r.way ? step.id : step.n, n: k }); await view.set({ step: null }); view.toast(`You are at: ${points[k].at}.`, { undo: undo(view) }); };
  const own = backAStep(view, r.back?.title, r.on ? null : r.goal); const goBack = own && { ...own, go: async () => { await own.go(); await view.set({ step: null }); } };
  const which = (is) => r.steps.flatMap((s, k) => (is(s) ? [k] : []));
  return {
    scene: look,
    head: [
      () => (over ? answer({ over: r.title, words: 'All of it is done' }) : now ? answer({ over: r.title, words: now.at, rest: now.do }) : answer({ over: r.title, words: step.title, rest: step.optional ? 'You can leave this step out.' : null })),
      () => stones({ done: which((s) => s.done), of: r.steps.length, now: i, optional: which((s) => s.optional), names: r.steps.map((s) => s.title), words: `Step ${num(i + 1)} of ${num(r.steps.length)}${now && points.length > 1 ? `, point ${num(n + 1)} of ${num(points.length)}` : ''}`, onpick: show }),
      () => points.length > 0 && routeMap({ points, ear: `The way: ${step.title}`, key: `map ${step.id}`, onpick: beAt }),
    ],
    left: [
      () => (r.on && here && !over ? main({ words: last ? 'Done, next step' : 'I am there, next point', sign: 'check', key: 'done', go: done }) : r.on && at >= 0 ? main({ words: 'Show where I am', sign: 'pin', go: () => view.set({ step: null }) }) : !over && main({ words: 'Guide me there', sign: 'over', key: 'guide', go })),
      () => buttons([goBack, i + 1 < r.steps.length && { words: 'See the next step', sign: 'right', key: 'peek', go: () => show(i + 1) }].filter(Boolean)),
      () => !r.on && r.start && facts([{ sign: 'route', words: `It begins at ${r.start.place}`, more: way(r.start.flight) }]),
      () => h('p.quiet', points.length > 0 && 'Somewhere else? Press the point where you are.'),
      () => links([{ sign: 'info', words: 'About this map', key: 'about', go: about(r) }, { sign: 'list', words: r.way ? 'About this way' : 'About this goal', go: r.way ? ['jobs', { tab: 'ways', way: r.way }] : ['progress', { tab: 'goal', id: r.goal }] }]),
    ],
    right: [() => !points.length && card({ title: 'No way to walk for this one', key: 'words', line: step.text, parts: texts(step.tips, { kind: 'dots' }) }), () => points.length > 0 && card({ title: now ? step.title : 'Point by point', key: 'points', parts: steps({ look: 'list', columns: 1, key: `points ${step.id}`, about: step.title, rows: points.map((p) => ({ title: p.do, state: p.state === 'done' ? 'done' : p.state === 'now' ? 'now' : null, unsure: p.sure === 'low' })) }) })],
  };
}
