'use strict';
const { reason } = require('./sources');

const PATIENCE = 3000; // so long a site is waited for by whoever can be shown the last copy

/**
 * The pages of the sites that are fetched only when somebody asks for them, and then kept. If the site is down, the last copy still counts.
 * `whole` says of a saved page whether it can be shown, by the first word of its name. `isOffline` is what the last refresh found, and `tell` hears of a page that came after its last copy had been the answer.
 */
function createOnDemand({ store, now, whole = {}, isOffline = () => false, tell = () => {}, patience = PATIENCE }) {
  const asked = new Map(); // file → the question that is out
  const shown = new Set(); // files whose last copy was the answer meanwhile
  const unsaved = new Map(); // file → what came, but could not be written
  const tired = new Set(); // files whose site failed behind the last copy

  const answer = (copy, error = null) => ({ data: copy?.data ?? null, savedAt: copy?.savedAt ?? null, error });
  const why = (err) => (err.cut || (err.silent && isOffline()) ? 'offline' : reason(err));
  async function fetched(file, name, tag, load, last) {
    try {
      const data = await load();
      const copy = { savedAt: now(), tag, data };
      try { store.write(file, data, tag); unsaved.delete(file); } catch (err) { console.error(err); unsaved.set(file, copy); } // what can't be saved can still be shown
      asked.delete(file); // who hears of it asks again at once
      if (shown.has(file) && JSON.stringify(data) !== JSON.stringify(last?.data)) tell(name);
      return copy;
    } finally { asked.delete(file); shown.delete(file); }
  }

  /**
   * One page: { data, savedAt, error }. It is fresh when it has this tag and is younger than `maxAge`, and then nobody is asked.
   * With `old` the last copy will do whatever its tag and its age: it is the answer at once, and the site is asked behind it.
   * With `saved` nobody is asked at all.
   */
  async function get(name, { maxAge, tag, saved = false, old = false }, load) {
    const file = name.replace(/[^\w.-]+/g, '_');
    const got = unsaved.get(file) ?? store.read(file);
    const last = got && (whole[name.split('-')[0]]?.(got.data) ?? true) ? got : null;
    const age = now() - (last?.savedAt ?? 0); // below zero after the clock of this PC was wrong
    if (last && last.tag === tag && age >= 0 && age < maxAge) return answer(last);
    if (saved) return answer(old ? last : null);
    if (last && old && tired.has(file)) return answer(last);
    if (!asked.has(file)) asked.set(file, fetched(file, name, tag, load, last));
    const work = asked.get(file);
    if (last && old) {
      shown.add(file);
      work.catch(() => tired.add(file));
      return answer(last);
    }
    let timer;
    const late = new Promise((done) => { if (last) timer = setTimeout(done, patience, null); });
    try {
      const copy = await Promise.race([work, late]);
      if (copy) return answer(copy);
      shown.add(file);
      work.catch(() => {});
      return answer(last, 'no answer yet');
    } catch (err) { return answer(last, why(err)); } finally { clearTimeout(timer); }
  }

  /** The sites that failed behind an old copy may be asked again. */
  return { get, again: () => tired.clear() };
}

module.exports = { createOnDemand };
