// What Home shares with "New in 5.0" and with the first minute: the name of a patch, the question about a rank from before it, a job in few words, a ship or a place by the word somebody typed.
import { ASK, minutes, note, now, num, way } from '../parts/index.mjs';

/** A patch the way players say it: "5.0" for 5.0.0, "4.10.3" for 4.10.3-LIVE.13165946. */
export const patchName = (version) => String(version ?? '').split('-')[0].replace(/^(\d+\.\d+)\.0$/, '$1');
/** "the Mercenary Guild", but "Covalex". */
export const whom = (name) => (/\b(?:Guild|Club)$/.test(name) && !/^The /.test(name) ? `the ${name}` : name);

export const pay = (j) => `${j.about || j.rough ? '~' : ''}${num(j.net)}`;
export const length = (j) => minutes(j.minutes);
export const toJob = (j) => ['jobs', { tab: 'job', id: j.uuid }];
/** The star system one can take a job in: the own one where it has a version there. Null: not known. */
export const jobAt = (j, own = null) => (j.own && j.systems.length && own ? own : j.systems[0] ?? null);
/** Where a job is, how far that is, and how sure its pay. */
export const jobIn = (j, own = null) => { const there = jobAt(j, own); const far = own && there !== own; return [there && { sign: far ? 'jump' : 'pin', words: `In ${there}${way(j.way) ? `, ${way(j.way)}` : ''}` }, j.rough && { sign: 'about', words: 'Rough pay, can be half or double' }].filter(Boolean); };

const later = new Set(); // "Not now" holds until the helper starts again
/** The ranks an update gave new numbers after they were noted, each with the points its old name takes now. */
export async function movedOf(view, moved) {
  if (!moved?.length) return []; const all = await view.call('repTracks');
  return moved.map((m) => ({ ...m, min: all.find((t) => t.id === m.id)?.ranks.find((r) => r.name === m.was)?.min ?? null }));
}
/** What an update did to a rank one had: asked for one company after the other, before any news, until it is answered. Jobs close without a word as long as it is not. */
export function movedNote(view, { moved, patch }) {
  const left = moved.filter((m) => !later.has(m.id)); const [m] = left; if (!m) return null; const at = moved.length - left.length + 1;
  return note({ sign: 'question', tone: 'ask', key: 'moved', words: `${patchName(patch)} changed the ranks of ${whom(m.name)}.${m.min == null ? '' : ` Are you still ${m.was}?`}`, line: moved.length > 1 ? `${at} of ${moved.length}` : null, buttons: [
    m.min != null && { words: 'Yes', key: 'still', go: async () => { await view.call('setRep', m.id, m.min); view.toast(`Noted: ${m.was} with ${whom(m.name)}.`, { undo: () => view.call('undoRep', m.id) }); view.again(); } },
    { words: 'Choose', key: 'choose', go: ['progress', { tab: 'rank', id: m.id }] }, { words: 'Not now', key: 'later', go: () => { later.add(m.id); view.redraw(); } }].filter(Boolean) });
}

// --- A ship or a place by its name ---
const cut = (name) => name.split(', ')[0]; // "Area 18, ArcCorp"
const LISTED = {
  ship: async (view, q = '') => (await view.call('ships', { q })).rows.map((s) => ({ id: s.id, name: s.name, line: [s.what, s.cargo > 0 && `${num(s.cargo)} SCU`].filter(Boolean).join(', '), sign: 'ship' })),
  place: async (view, q = '') => (await view.call('starts', { any: true })).filter((s) => !s.around && s.name.toLowerCase().includes(q.toLowerCase())).map((s) => ({ id: s.name, name: s.name, line: s.system, system: s.system, sign: 'pin' })),
};
/** What fits a word, the closest first: what begins with it, then a word in it that does, then the rest. Without a word all of them. null: their list is not here yet. */
export async function fits(view, kind, word = '') {
  const rows = await LISTED[kind](view, word); if (!rows.length && (!word || !(await LISTED[kind](view)).length)) return null; if (!word) return rows;
  const t = word.toLowerCase(); const far = ({ name }) => { const n = name.toLowerCase(); return n === t || cut(n) === t ? 0 : n.startsWith(t) ? 1 : n.includes(` ${t}`) ? 2 : 3; }; return [0, 1, 2, 3].flatMap((n) => rows.filter((r) => far(r) === n));
}
export const nobody = (kind, word) => `No ${kind} is called "${word}".`;
export const shown = (kind, row) => (kind === 'place' ? cut(row.name) : row.name);
const SAVES = { ship: (view, row) => view.call('coachSet', { shipId: row?.id ?? null }), place: (view, row) => view.call('setSettings', { at: row && { place: row.name, name: cut(row.name), system: row.system, by: 'you', seen: now() } }) };
export const save = (view, kind, row) => SAVES[kind](view, row);

const waits = new Map(); // what somebody typed about themselves before the list was here, as in the first half minute of the first start: { word, had }, had: what was known then
const known = (view, kind) => (kind === 'ship' ? view.settings.shipId || null : view.settings.at?.place ?? null);
export const wait = (view, kind, word) => { if (word) waits.set(kind, { word, had: known(view, kind) }); else waits.delete(kind); };
/** Home asks for it each time it is loaded: as soon as the list is here the word finds its ship or place. One that finds none is said, or it would be lost without a word. */
export async function settle(view) {
  for (const [kind, { word, had }] of [...waits]) {
    if (known(view, kind) !== had) { waits.delete(kind); continue; } // told in another way meanwhile
    const rows = await fits(view, kind, word); if (!rows || !waits.delete(kind)) continue;
    if (rows.length) await save(view, kind, rows[0]); else view.toast(nobody(kind, word), { button: { words: ASK[kind].button, go: () => view.ask(kind) } });
  }
}
