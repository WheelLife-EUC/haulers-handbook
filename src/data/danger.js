'use strict';
// The places where this player was attacked. Only what they marked themselves: nobody tells the helper what happens to others, and it guesses nothing from other data.

const FADES = 7; // days that a note warns, unless they keep it for good
const KEEP = 100; // notes
const WORDS = 120; // letters of their own
const DAY = 86400000;
const HOW = { attacked: 'You were attacked', killed: 'You were killed', camping: 'You saw pirates waiting' };

const textOf = (v, most) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, most).trim() : '');
/** One line of the notebook, or null when it makes no sense. `fromGame`: the game told the place, so the note goes with the rest of what it told. */
function read(x, now) {
  const place = textOf(x?.place, 200);
  if (!place || typeof x.id !== 'string' || !x.id || !(x.at > 0 && x.at <= now + 60000)) return null;
  return { id: x.id, place, system: textOf(x.system, 60) || null, placeId: textOf(x.placeId, 200) || null, at: x.at, how: Object.hasOwn(HOW, x.how) ? x.how : 'attacked', words: textOf(x.words, WORDS), keep: x.keep === true, ...(x.fromGame === true && { fromGame: true }) };
}
const until = (note) => (note.keep ? null : note.at + FADES * DAY);
const warns = (note, now) => note.keep || now < until(note);

/** How long ago, as the pages say it (howOld in ui/parts/say.mjs): never rounded up. */
function ago(at, now) {
  const m = Math.floor(Math.max(0, now - at) / 60000); const hours = Math.floor(m / 60); const days = Math.floor(hours / 24);
  if (m < 2) return 'just now';
  if (!days) return hours ? `${hours} h ago` : `${m} min ago`;
  return days < 60 ? `${days} ${days === 1 ? 'day' : 'days'} ago` : `${Math.floor(days / 30.4)} months ago`;
}
/** "You were attacked here 2 days ago", or with `where` "You were attacked at Ruin Station 2 days ago". */
const said = (note, now, where = null) => `${HOW[note.how]} ${where ? `at ${where}` : 'here'} ${ago(note.at, now)}`;

module.exports = { FADES, KEEP, WORDS, HOW, read, until, warns, ago, said };
