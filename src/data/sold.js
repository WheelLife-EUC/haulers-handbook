'use strict';
// What is sold goes off two lists at once: the one of "Sell what I have", kept the way a link carries it ("commodity|agricium:12,…"), and the notes on where things lie.
// Nothing is written here. Both functions answer with the new lists, and take() also with what it took, so that Undo puts back just that and leaves alone what was written down since.

const round = (n) => Math.round(n * 1000) / 1000;
const partsOf = (selling) => String(selling ?? '').split(',').filter(Boolean).map((text) => { const [id, many = 1] = text.split(':'); return { text, id: id.trim(), many: Number(many) || 0 }; });
const written = (parts) => parts.map((p) => p.text).join(',');
const holds = (id, many) => ({ text: `${id}:${round(many)}`, id, many: round(many) });

/** Takes `amount` of the thing `id` off both, as far as it stands there. Of the notes only those in `notes` lose something, the first one first. */
function take({ selling, stash }, { id, amount, notes }) {
  let rest = amount;
  const off = (many) => { const n = Math.min(rest, many); rest = round(rest - n); return n; };
  const parts = partsOf(selling).flatMap((p) => { const left = p.id === id ? round(p.many - off(p.many)) : null; return left === null ? [p] : left > 0 ? [holds(id, left)] : []; });
  const listed = round(amount - rest);
  rest = amount;
  const took = notes.flatMap((own) => { const note = stash.find((s) => s.id === own); const n = note ? off(note.amount) : 0; return n > 0 ? [{ note, amount: n }] : []; });
  const less = new Map(took.map((t) => [t.note.id, round(t.note.amount - t.amount)]));
  return { selling: written(parts), stash: took.length ? stash.flatMap((s) => { const left = less.get(s.id) ?? s.amount; return left > 0 ? [{ ...s, amount: left }] : []; }) : stash, took: { id, listed, notes: took } };
}
/** Puts that back. */
function give({ selling, stash }, { id, listed, notes }) {
  const parts = partsOf(selling);
  const i = parts.findIndex((p) => p.id === id);
  if (listed) parts.splice(i < 0 ? parts.length : i, 1, holds(id, listed + (parts[i]?.many ?? 0)));
  const more = new Map(notes.map((t) => [t.note.id, t.amount]));
  return { selling: written(parts), stash: [...stash.map((s) => (more.has(s.id) ? { ...s, amount: round(s.amount + more.get(s.id)) } : s)), ...notes.filter((t) => !stash.some((s) => s.id === t.note.id)).map((t) => ({ ...t.note, amount: t.amount }))] };
}

module.exports = { take, give };
