'use strict';
// A tracked job that went away together with its pay is done. Where job and pay fit the data it is ticked by itself, with the way back under "Read so far"; where they only roughly fit, the player is asked once. sessions.js sees both.
const { DAY } = require('./shape');

const NEARLY = 0.15; // of what the job is known to pay

module.exports = (ctx) => {
  const { book, now } = ctx;
  let ask = null; // { id, title, sum, at }. Not in the notebook: whoever closes the helper is not asked for it again
  const has = (id) => ctx.you.copiesOf(id).some((c) => c in book.get().did);
  const tick = (id, title, at) => {
    ctx.you.typed.setDid([id], true);
    book.once(() => { book.addRead({ at, page: 'game', title: 'Finished job', lines: [`Done: ${title}`], was: { did: [id] } }); });
  };
  /** The job, as the helper's data has it, ended and this sum came with it. */
  function paid({ id, title, pay, sure }, sum) {
    if (!id || !ctx.you.copiesOf(id).length || has(id)) return;
    const at = now();
    if (pay && sure && Math.abs(sum - pay) <= NEARLY * pay) {
      ask = ask?.id === id ? null : ask;
      tick(id, title, at);
      if (ctx.settings.get().gameNotes) ctx.emit('note', `Done and ticked: "${title}"`);
    } else ask = { id, title, sum, at };
    ctx.emit('book', null);
  }
  /** The question that is open, or null. */
  const jobAsk = () => (ask && now() - ask.at < DAY && !has(ask.id) ? { ...ask } : null);
  function setJobAnswer(yes) {
    const q = jobAsk(); ask = null;
    if (q && yes === true) tick(q.id, q.title, now());
    ctx.emit('book', null);
    return q;
  }
  ctx.finished = { paid, forget() { ask = null; } };
  return { api: { jobAsk, setJobAnswer }, hover: {} };
};
