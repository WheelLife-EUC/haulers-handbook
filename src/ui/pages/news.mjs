// "New in 5.0" (no menu entry; the note on Home, the search and Settings lead here): what the last patch brought this player. It compares the files of the game with the lists of the wiki, so as soon as those have caught up there is nothing left to say.
import { and, answer, ball, block, card, day, doing, empty, facts, main, num, plural, rows, sceneFor } from '../parts/index.mjs';
import { jobAt, length, movedNote, movedOf, patchName, pay, toJob } from './shared-home.mjs';
import { hourly } from './shared-jobs.mjs';

export const title = (d) => (d?.patch ? `New in ${d.patch}` : 'New in the patch');
const JOBS = ['jobs', { tab: 'can' }]; const NEW = ['jobs', { tab: 'can', show: 'new' }];

export async function load(view) {
  const lacks = view.missing('patch'); if (lacks) return { lacks, all: view.missing('jobs') === 'never' }; // without any list the line of the frame says already that nothing could be loaded, with its button
  const { news, versions } = await view.call('home'); const patch = patchName(news?.patch ?? versions.update?.patch ?? versions.game); if (!news) return { patch };
  const [you, open, off, areas, fleet] = await Promise.all([view.call('you'), news.jobs ? view.call('missions', { show: 'new', mine: 'can', by: 'payHour', limit: 40 }) : null, news.off ? view.call('missions', { show: 'off', limit: 1 }) : null, news.areas.length ? view.call('areas', {}) : [], news.ships.length ? view.call('ships', { isNew: true }) : { rows: [] }]);
  const best = open?.rows.filter((j) => !j.why) ?? []; const others = fleet.rows.filter((s) => !news.ships.some((o) => o.id === s.id)); // why: what one's ship cannot do. others: the list behind the card holds them too, versions of older ships
  return {
    patch, date: versions.update?.date ?? null, wiki: patchName(versions.wiki), told: you.ranks.known > 0, moved: await movedOf(view, you.ranks.moved), jobs: news.jobs, open: open?.total ?? 0, blueprints: news.blueprints, trades: news.trades, ships: news.ships.map((s) => s.name), versions: others.length > 0 && plural(others.length, others.every((s) => /Wikelo/.test(s.name)) ? 'Wikelo version' : 'special version'), ranks: news.ranks,
    best: (best.length ? best : open?.rows ?? []).slice(0, 3).map((j) => ({ uuid: j.uuid, title: j.title, line: [`${pay(j)} in ${length(j)}`, jobAt(j, view.me.place?.system), j.why].filter(Boolean).join(', '), worth: j.perHour })), off: off && { n: off.total, legal: off.total < news.off }, // "Legal only" hides some of them, and this number has to be that of the list behind it
    areas: news.areas.map((a) => { const at = areas.find((x) => x.id === a.id); return { ...a, type: at?.type?.toLowerCase() ?? null, system: at?.system ?? null }; }),
  };
}

/** "a new planet" for one of them, "3 new planets" for more. */
const newAreas = (areas, more = '') => { const [a] = areas; const kind = areas.every((x) => x.type === a?.type) && /^(planet|moon)$/.test(a?.type) ? a.type : 'place'; return !a ? null : areas.length > 1 ? `${plural(areas.length, `new ${kind}`)}${more}` : `a new ${kind}${more}`; };

export function draw(view, d) {
  if (d.lacks === 'coming') return { scene: 'space', head: [() => empty({ words: 'The list of what is new is on its way' })] };
  if (d.lacks) return { scene: 'space', head: [() => empty({ words: 'What the patch changed isn\'t loaded yet', ...(!d.all && { line: 'The helper tries again every half hour.', main: main({ words: 'Try again', sign: 'again', go: () => view.call('refresh') }) }) })] };
  const toJobs = { words: 'Open jobs', sign: 'job', go: JOBS };
  if (d.jobs == null) return { scene: 'space', head: [() => empty({ words: `The lists have caught up with ${d.patch}`, line: 'So nothing is left to compare.', main: main(toJobs) })] };
  const ships = d.ships.length > 0 && plural(d.ships.length, 'new ship'); const areas = newAreas(d.areas); const all = [d.jobs > 0 && plural(d.jobs, 'new job'), ships, areas, d.blueprints > 0 && plural(d.blueprints, 'new blueprint'), d.trades > 0 && `${plural(d.trades, 'new trade')} with Wikelo`].filter(Boolean);
  const patch = `Patch ${[d.patch, day(d.date, true)].filter(Boolean).join(', ')}`; const { less, more } = d.ranks;
  const changed = [less > 0 && `${plural(less, 'rank needs', 'ranks need')} fewer points`, more > 0 && (less > 0 ? `${num(more)} ${more === 1 ? 'needs' : 'need'} more` : `${plural(more, 'rank needs', 'ranks need')} more points`)].filter(Boolean).join(', ');
  const lines = [changed && { sign: 'progress', words: changed }, d.off?.n > 0 && { sign: 'forbidden', words: `${plural(d.off.n, d.off.legal ? 'legal job is' : 'job is', d.off.legal ? 'legal jobs are' : 'jobs are')} switched off`, go: ['jobs', { tab: 'all', show: 'off' }] }, d.wiki !== d.patch && { sign: 'clock', words: `Not updated yet: texts, enemy counts and some pay are from ${d.wiki}` }].filter(Boolean);
  const asked = () => movedNote(view, d);
  if (!all.length) return { scene: 'space', head: [asked, () => empty({ words: `Patch ${d.patch} brought nothing new that the data knows of`, main: main(toJobs) })], foot: [() => lines.length > 0 && facts(lines, { across: true })] };
  const size = view.form === 'tall' ? 'fill' : null; const top = Math.max(...d.best.map((j) => j.worth), 1);
  return {
    scene: sceneFor({ place: d.areas[0]?.name, system: d.areas[0]?.system }), fill: view.form === 'tall',
    head: [asked, () => (d.jobs > 0 && d.told ? answer({ words: `${plural(d.jobs, 'new job')}, ${d.open ? num(d.open) : 'none'} of them open to you`, rest: patch }) : answer({ words: and(all.slice(0, 3)), rest: d.jobs > 0 ? 'Tell the helper your ranks and it shows which of the jobs are open to you.' : patch }))],
    left: [() => main(d.jobs > 0 && !d.told ? { words: 'Type in my ranks', sign: 'progress', go: ['progress', { tab: 'you' }] } : d.open > 0 ? { words: d.open === 1 ? 'Show the job' : `Show the ${num(d.open)} jobs`, sign: 'job', go: NEW } : toJobs),
      () => d.best.length > 0 && block({ title: 'Best paid for their time', key: 'best', parts: [rows({ about: 'New jobs, best paid for their time', key: 'best', rows: d.best.map((j) => ({ id: j.uuid, go: toJob(j), name: j.title, line: j.line, number: hourly(j.worth), unit: 'an hour', bar: j.worth / top })) })] }),
      () => lines.length > 0 && block({ at: 'foot', key: 'changed', parts: [facts(lines)] })],
    cards: [
      () => ships && card({ title: ships, line: d.versions ? and([...d.ships.slice(0, 5), d.ships.length > 5 && `${num(d.ships.length - 5)} more`, d.versions].filter(Boolean), { most: 9 }) : d.ships.length > 6 ? and(d.ships, { most: 5 }) : d.ships.join(', '), size, side: 'ship', link: { words: 'All new ships', go: ['ships', { list: 'all', isNew: true }] } }),
      () => d.areas.length > 0 && card({ title: d.areas.length > 1 ? newAreas(d.areas, ' to mine on') : `${d.areas[0].name}, ${newAreas(d.areas, ' to mine on')}`, line: d.areas.length > 1 ? and(d.areas.map((a) => a.name), { most: 5 }) : d.areas[0].system && !d.areas[0].name.includes(d.areas[0].system) && `In ${d.areas[0].system}`, size, side: ball(d.areas[0].name, 150), link: { words: 'What to mine there', go: ['mine', { tab: 'places', ...(d.areas.length === 1 && { id: d.areas[0].id }) }] } }),
      () => d.blueprints > 0 && card({ title: plural(d.blueprints, 'new blueprint'), size, side: doing('blueprint'), link: { words: 'All new blueprints', go: ['blueprints', { show: 'new' }] } }), () => d.trades > 0 && card({ title: `${plural(d.trades, 'new trade')} with Wikelo`, size, side: 'crate', link: { words: 'All new trades', go: ['progress', { tab: 'wikelo', show: 'new' }] } })],
  };
}
