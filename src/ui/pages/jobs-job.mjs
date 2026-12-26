// One job, opened from anywhere in the helper: drawn as in the list of Jobs, with the jobs open to the player beside it. Without an id it is the job the game tracks.
import { jobOf, jobSide, openOf, openSide, seek } from './shared-jobs.mjs';

export const title = (d) => d.job.m?.title ?? d.job.title ?? (d.job.none ? 'Your job' : 'A job');
export const lists = ['jobs'];
export const every = 30; // the time that is left for the job one is on

export async function load(view) {
  const { id: asked, byGame } = view.params; const d = await openOf(view); const id = asked ?? d.on?.id ?? null;
  return { ...d, job: id ? await jobOf(view, id, { ask: !byGame }) : { id: null, m: null, none: !d.on && d.state, ...(d.on && { title: d.on.title, from: d.on.from, on: d.on.now }) } };
}

export function draw(view, d) {
  const { job } = d; const side = jobSide(view, job); const at = d.rows.findIndex((r) => r.uuid === job.id); const go = (r) => (r ? () => view.set({ id: r.uuid, byGame: null }) : null);
  return {
    scene: side.scene, fill: true, left: openSide(view, d, { open: job.id, keep: true, behind: side.scene }), right: side.right, cards: side.cards, ...(job.m && { thing: { id: job.id, kind: 'job', name: job.m.title } }),
    lists: { open: job.id ?? 'tracked', back: { words: 'Jobs', go: () => view.back(), previous: at > 0 ? go(d.rows[at - 1]) : null, next: at < 0 ? null : go(d.rows[at + 1]) } },
  };
}
export const find = (text, view, d) => seek(text, d.rows);
