// Jobs as the player chose it (look/window-a/jobs.png), out of nothing but the parts: the list at the left, one job opened at the right.
import { answer, canDo, card, links, main, num, rough, rows, span, start, steps, system, tabs, toggle, verdict } from '../../../src/ui/parts/index.mjs';
import { jobs, you } from './data.mjs';

export const hung = { tabs: null };
export const title = 'What pays best for my time?';
export const params = { id: jobs.job.uuid };
export const typed = { words: 'Search anything' };
export const load = () => jobs;
const WORD = { 'For a group, or an expert in a fight': 'for a group', 'Very hard to manage alone': 'very hard alone', 'Little danger': 'little', 'You can walk, shoot and use the mobiGlas': 'the basics' };

export function draw(view, d) {
  const hourly = (j) => j.net / j.minutes * 60; const most = hourly(d.rows[0]); const away = (j) => !j.systems.includes(you.place.system) && j.systems[0]; const pay = (n, j) => `${j.rough ? '~' : ''}${num(Math.round(n / 1000) * 1000)}`;
  const row = (j) => ({ id: j.uuid, go: () => view.set({ id: j.uuid }), name: start(j.title.split(': ').at(-1)), line: [`${j.rough ? '~' : ''}${num(j.net)} in ${span(j.minutes * 60000)}`, away(j) && system(away(j))], number: pay(hourly(j), j), bar: hourly(j) / most });
  const { job } = d;
  return {
    scene: 'platforms', fill: true, lists: { open: view.params.id, back: { words: 'Back to Jobs', go: () => view.set({ id: null }) } },
    left: [
      () => answer({ at: 'column', words: `${num(d.open)} jobs open to you` }),
      () => tabs({ about: 'Order', open: view.params.by ?? 'hour', onpick: (by) => view.set({ by }), rows: [{ id: 'hour', words: 'By the hour' }, { id: 'all', words: 'In all' }], end: toggle({ words: 'Legal only', on: true, onturn() {} }) }),
      () => rows({ about: 'Jobs open to you', open: view.params.id, rows: d.rows.map((j, i) => (i ? row(j) : { ...row(j), unit: 'an hour' })), lead: { picture: 'crates', note: d.rows[0].rough && '~ rough: can be half or double' }, first: view.form === 'wide' ? 5 : 8, more: false }),
      () => links([{ sign: 'ship', words: `${num(d.better)} better ones need another ship`, go: ['jobs', { tab: 'near' }] }, { sign: 'plus', words: `${num(d.near)} more are one step away`, go: ['jobs', { tab: 'near' }] }], { at: 'foot' }),
    ],
    right: [
      () => answer({ at: 'scene', over: job.title, by: [system(job.systems[0]), job.from], number: num(job.net), unit: 'aUEC', rest: `for about ${num(job.minutes / 60)} hours, ${num(Math.round(hourly(job) / 1000) * 1000)} an hour` }),
      () => verdict({ state: 'yes', words: 'You can take this job', lines: ['Not in the mobiGlas: it starts by itself at the shuttle platform in Orison.'] }),
      () => main({ sign: 'route', words: 'Show the way to Orison', go: ['way', { place: 'Orison', job: job.uuid }] }),
    ],
    cards: [
      () => card({ ...canDo({ says: 'Yes, with friends', line: 'The pay is split.', levels: job.hard.map((x) => ({ name: x.name, level: x.level, words: WORD[x.text], long: x.text })), get: { draw: 'blueprint', words: job.gives }, link: { sign: 'list', words: 'Read the briefing', go: ['jobs', { tab: 'job', id: job.uuid }] } }), size: 'fill', sideTitle: 'How it goes',
        side: steps({ look: 'drawn', rows: [{ title: 'Fly to Orison', line: `${num(job.orison)} min of flight`, draw: 'fly' }, { title: 'Take the shuttle', line: 'at Inspiration Station', draw: 'shuttle' }, { title: 'Turn off three inverters', line: 'on foot, against Nine Tails', draw: ['inverter', 3] }, { title: 'Crusader Security takes over', draw: 'wing' }] }) }),
    ],
  };
}
