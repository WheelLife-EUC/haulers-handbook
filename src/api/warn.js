'use strict';
// The warning on the two cards over the game: before a job is taken, and while it runs in a ship that can't do it. The words are made in data/warn.js.
const { warnOf, warnNow } = require('../data/warn');
const { goalOf } = require('../data/steps');

const MOVES = /^(?:Deliver|Drop|Bring|Hand|Collect|Pick|Load)/i; // how the game begins a step whose number is cargo

module.exports = (ctx) => {
  /** The ship a job is held against, with what is known of its hold: null when nobody knows it, and `asks` as long as nobody said which module is in it. */
  function shipNow() {
    const { ship } = ctx.you.me();
    if (!ship) return null;
    const { modules, module } = ctx.coach.modulesOf(ship.id);
    return { ...ship, name: ship.name.replace(/ with .+ module$/, ''), cargo: ship.cargo > 0 ? ship.cargo : ship.cargo == null || ship.hold === null ? null : 0, asks: !!modules && !module };
  }
  const checked = (list) => list.map((m) => ({ m, check: ctx.you.check(m) }));
  const rankIn = (id, points) => ctx.m.tracks.find((t) => t.id === id)?.ranks.findLast((r) => r.min <= points)?.name ?? null;
  const readKey = () => ctx.settings.get().keys.page?.replace('Control', 'Ctrl').replaceAll('+', ' + ') || null;

  const byItself = () => { const { hover, readRanks } = ctx.settings.get(); return hover && readRanks; };
  ctx.warn = {
    /** For the jobs that share the title under the mouse, the one that speaks for them first. */
    before: (list) => warnOf(checked(list), ctx.you.me(), shipNow(), { rankIn, readKey: readKey(), byItself: byItself() }),
    /** For the job that the game tracks. `todo` is its step taken apart. Copies of a job share its name, so only what goes for all of them counts. */
    now(id, todo) {
      const list = id ? ctx.you.named(id) : [];
      const left = todo?.unit === 'SCU' && todo.left > 0 && MOVES.test(todo.verb) && !list.some((m) => ['mine', 'scan', 'gather', 'salvage'].includes(goalOf(m))) ? todo.left : null;
      return list.length || left ? warnNow(checked(list), shipNow(), { left }) : null;
    },
  };
  return { api: {}, hover: {} };
};
