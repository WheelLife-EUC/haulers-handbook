const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

/** 14,845. Small numbers keep up to two decimals: 0.35. */
export function num(n) {
  if (n == null || !Number.isFinite(Number(n))) return '';
  const x = Number(n);
  return x.toLocaleString('en-US', { maximumFractionDigits: Math.abs(x) < 100 ? 2 : 0 });
}

const midnight = (at) => new Date(at).setHours(0, 0, 0, 0);
/** How long ago, in words short enough for a table. Days are those of the calendar, as in the panel. */
export function ago(at, now = Date.now()) {
  if (at == null) return 'no date';
  if (at > now + DAY) return 'at an unknown time'; // this PC's clock was wrong then, or is now
  const t = Math.max(0, now - at);
  if (t < 2 * MIN) return 'just now';
  if (t < HOUR) return `${Math.floor(t / MIN)} min ago`;
  if (t < DAY) return plural(Math.floor(t / HOUR), 'hour') + ' ago';
  if (t < 60 * DAY) return plural(Math.max(1, Math.round((midnight(now) - midnight(at)) / DAY)), 'day') + ' ago';
  if (t < 730 * DAY) return `${Math.round(t / (30.4 * DAY))} months ago`;
  return `${Math.floor(t / (365 * DAY))} years ago`;
}

/** A stretch of time: "1 h 12 min", "4 min". */
export function span(ms) {
  const m = Math.max(0, Math.ceil(ms / MIN));
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}
export const minutes = (n) => (n == null ? '' : span(n * MIN));
export const clock = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
/** "18:20", "18:20 on Thursday" if that isn't today, and "18:20 on December 31" if it is too far off for a weekday. */
export function when(at, now = Date.now()) {
  if (new Date(at).toDateString() === new Date(now).toDateString()) return clock(at);
  return `${clock(at)} on ${new Date(at).toLocaleDateString('en-US', Math.abs(at - now) < 6 * DAY ? { weekday: 'long' } : { month: 'long', day: 'numeric' })}`;
}
/** "ice, granite and basalt". */
export const and = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? '');
/** How often something turns up. Whole numbers, except for rare things: 0.14 must not read as never, nor 99.8 as always. */
export const share = (n) => (n == null ? '' : `${num(n >= 10 ? Math.min(Math.round(n), n < 100 ? 99 : 100) : Math.round(n * 10) / 10)}%`);
/** Which patch the numbers are from: a few words for the menu, and the whole story. */
export function patchWords({ game, wiki, update }) {
  const old = wiki?.split('-')[0];
  if (update?.newer) return { short: `Data from patch ${update.patch}`, long: `Numbers, jobs, ranks, blueprints and trades are from patch ${update.patch} (${update.channel === 'HOTFIX' ? 'hotfix of ' : ''}${day(update.date)}). The pay that some jobs list, enemy counts, tractor beams and long texts are still from ${old}, until the wiki catches up.` };
  if (!old) return { short: '', long: 'Nothing has been loaded from the wiki yet.' };
  return { short: `Data from patch ${old}`, long: `Stats, blueprints and jobs are from patch ${old}, the newest the wiki has.${game && game !== old ? ` The game itself is on ${game}.` : ''}` };
}
/** "June 6, 2026". A bare "2026-12-23" is that day everywhere, not the evening before in America. */
export const day = (at) => new Date(at).toLocaleDateString('en-US', { dateStyle: 'long', ...(typeof at === 'string' && { timeZone: 'UTC' }) });
export const percent = (x) => `${num(Math.round(x * 1000) / 10)}%`;
export const signed = (n) => (n > 0 ? `+${num(n)}` : num(n));
