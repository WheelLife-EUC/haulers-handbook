'use strict';
// What updates by itself: one line for each thing, where it comes from, when it last came, and what the player has to open or switch on for it.
// Whoever makes the helper learn another thing by itself adds one line to TABLE, and the page has it.
const { MAX_AGE } = require('../data/due');

const newest = (list) => { const at = list.filter(Number.isFinite); return at.length ? Math.max(...at) : null; };
const GAME = ['settings', { tab: 'game' }];
/**
 * [where it stands on the page, id, name, how, now(x)]. how: what the player does for it, or null when nothing; a list of names of sources.js instead says how often those are fetched.
 * now(x) gives { at: when it last came, live: it comes this very moment, off: the setting that keeps it from coming, go: the page it stands on }. x: { ctx, s: the settings, book, game: what the game says now or null, told, read(page): when that page was read last }.
 */
const TABLE = [
  ['game', 'money', 'Money', null, ({ game, told }) => ({ at: told.money, live: game?.money != null })],
  ['game', 'crime', 'CrimeStat', null, ({ game, told }) => ({ at: told.crime, live: game?.crime != null, go: ['help', { tab: 'law' }] })],
  ['game', 'place', 'Where you are', null, ({ game, s }) => ({ at: s.at?.by === 'game' ? s.at.seen : null, live: !!game?.place, go: ['places', { tab: 'here' }] })],
  ['game', 'ship', 'The ship you fly', null, ({ game, told }) => ({ at: told.ship, live: !!game?.ship?.pilot, go: ['myship', {}] })],
  ['game', 'job', 'The job you track', null, ({ game }) => ({ live: !!game?.job, go: ['jobs', {}] })],
  ['game', 'cargo', 'Cargo in your ship', 'Worked out from your money', ({ book, s }) => ({ at: newest(book.hold.map((h) => h.at)), off: !s.cargoLog && 'cargoLog', go: ['sell', { tab: 'left' }] })],
  ['game', 'trades', 'Your trade log', 'Worked out from your money', ({ book, s }) => ({ at: newest(book.trades.map((t) => t.at)), off: !s.cargoLog && 'cargoLog', go: ['sell', { tab: 'log' }] })],
  ['screens', 'ranks', 'Your ranks', 'Open Rep in the mobiGlas', ({ s, read }) => ({ at: read('reputation'), off: (!s.hover && 'hover') || (!s.readRanks && 'readRanks'), go: ['progress', { tab: 'ranks' }] })],
  ['screens', 'did', 'Finished jobs', 'Open Contracts, History, then press the key for reading', ({ read }) => ({ at: newest([read('history'), read('contracts')]), key: 'page', go: ['progress', { tab: 'you' }] })],
  ['screens', 'stores', 'What lies in a store', 'Open the Freight Manager there', ({ book, s }) => ({ at: newest(Object.values(book.stores).map((x) => x.at)), off: (!s.hover && 'hover') || (!s.readStore && 'readStore') || (!s.game && 'game'), go: ['sell', { tab: 'left' }] })],
  ['screens', 'kiosk', 'Prices at kiosks and in shops', 'Rest the mouse on a price there', ({ ctx, s }) => ({ at: newest(ctx.api.seen().visits.map((v) => Math.floor(v.updatedAt))), off: (!s.hover && 'hover') || (!s.notePrices && 'notePrices'), go: ['sell', { tab: 'seen' }] })],
  ['screens', 'orders', 'Refinery orders', 'Look at your order on the refinery terminal', ({ ctx, s }) => ({ at: ctx.ordersSeen(), off: (!s.hover && 'hover') || (!s.readRefinery && 'readRefinery'), go: ['mine', { tab: 'refine' }] })],
  ['sites', 'cargo-prices', 'Cargo prices', ['uexCommodityPrices']],
  ['sites', 'item-prices', 'Item prices', ['uexItemPrices']],
  ['sites', 'ship-prices', 'Ship prices', ['uexVehicleBuy', 'uexVehicleRent']],
  ['sites', 'jobs', 'Jobs and blueprints', ['wikiMissions', 'wikiBlueprints'], () => ({ patch: true })],
  ['sites', 'patch', 'What the newest patch changed', ['gameUpdate'], () => ({ go: ['news', {}] })],
  ['sites', 'servers', 'Game servers', 'Every time you open Home', ({ ctx }) => ({ at: ctx.serversSeen(), go: ['home', {}] })],
];

module.exports = (ctx) => {
  /** { on: they let the helper listen, live: the game talks now, rows: [{ id, group, name, how, hours: a list is fetched that often, patch: and with every new version, at, live, off, key, failed, go }] } */
  function auto() {
    const s = ctx.settings.get(); const book = ctx.book.get(); const game = ctx.api.game().now; const sources = new Map(ctx.sources().map((x) => [x.name, x]));
    const x = { ctx, s, book, game, told: book.told, read: (page) => book.reads.find((r) => r.page === page && !r.undone)?.at ?? null };
    return { on: s.game, live: !!game, rows: TABLE.map(([group, id, name, how, now = () => ({})]) => {
      const lists = Array.isArray(how) ? how.map((n) => sources.get(n)).filter(Boolean) : null; const { at = null, live = false, off = null, go = null, ...more } = now(x);
      const from = lists && { how: null, hours: Math.min(...how.map((n) => MAX_AGE.get(n) / 3600000)), at: lists.some((l) => l.savedAt == null) ? null : Math.min(...lists.map((l) => l.savedAt)), failed: lists.some((l) => l.error), go: go ?? ['settings', { tab: 'data' }] };
      return { id, group, name, how, at: at ?? null, live, off: off || (group === 'game' && !s.game ? 'game' : null), failed: false, go: go ?? GAME, ...more, ...from };
    }) };
  }
  return { api: { auto }, hover: {} };
};
module.exports.TABLE = TABLE;
