'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual: same } = require('node:util');
const { createStore, readFile, saveFile, patiently, BUSY } = require('./data/store');
const { SOURCES, UNREADABLE, pricePast, refresh, fit, wikiDetail } = require('./data/sources');
const { createOnDemand } = require('./data/ondemand');
const { buildCatalog } = require('./data/catalog');
const { buildAreas } = require('./data/deposits');
const { buildOres } = require('./data/mining');
const { buildTracks } = require('./data/rep');
const { buildUses, isBlueprintPage } = require('./data/blueprints');
const { isPast } = require('./data/past');
const { isShipPage } = require('./data/ships');
const { wikeloTrades } = require('./data/wikelo');
const { buildPlaces, mapOnly } = require('./data/places');
const { titleFor } = require('./data/missions');
const { applyUpdate } = require('./data/update');
const { fetchCstonePage } = require('./data/cstone');
const { fetchGuide } = require('./data/guides');
const { fetchStatus } = require('./data/status');
const { createUex } = require('./data/uex');
const { createBook, beganAt, placeless } = require('./data/book');
const { createSpell } = require('./data/spell');
const { createLink } = require('./game/link');
const { createVault } = require('./game/vault');
const { createSettings, DEFAULTS, MARKS } = require('./settings');

const PARTS = [require('./api/you'), require('./api/warn'), require('./api/items'), require('./api/gear'), require('./api/ships'), require('./api/crafting'), require('./api/work'), require('./api/world'), require('./api/player'), require('./api/travel'), require('./api/timers'), require('./api/stash'), require('./api/hold'), require('./api/trades'), require('./api/split'), require('./api/danger'), require('./api/freight'), require('./api/refined'), require('./api/orders'), require('./api/coach'), require('./data/keys').part, require('./data/law').part, require('./api/shop'), require('./api/trade'), require('./api/loops'), require('./api/along'), require('./api/digs'), require('./api/watch'), require('./api/outfit'), require('./api/next'), require('./api/money'), require('./api/payback'), require('./api/routes'), require('./api/cards'), require('./api/activities'), require('./api/now'), require('./api/find'), require('./api/around'), require('./api/sessions'), require('./api/game'), require('./hover/hint'), require('./api/sights'), require('./api/auto'), require('./api/better'), require('./api/finished')];
const STARTERS = new Set(['uexCommodityPrices', 'wikiMissions']); // the first screen waits for prices or jobs. From a list of names alone it would say that nothing is sold anywhere
const AGES = 43200000; // the pages are made anew after half a day: which reports are too old to count stands in them, and somebody without internet gets no new lists
const isShopPage = (page) => Array.isArray(page?.rows) && page.rows.every((r) => typeof r?.location === 'string');
/** What a page saved on its own must have to be shown. One with something else in it counts as missing. */
const WHOLE = { past: isPast, cstone: isShopPage, ship: isShipPage, blueprint: isBlueprintPage };
const only = (all, names) => Object.fromEntries(names.map((name) => [name, all[name]]));

// --- What is saved about the player ---
const WEEK = 7 * 86400000; // so long what was deleted by mistake can be put back
const OURS = /\.json(?:\.tmp)?$/; // what the helper writes into its folders
const DAMAGED = /^book-damaged-(\d+)\.json$/;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const objectIn = (text) => { try { const got = JSON.parse(text); return isObject(got) ? got : null; } catch { return null; } };
const without = (map, gone) => Object.fromEntries(Object.entries(isObject(map) ? map : {}).filter(([key, value]) => !gone(key, value)));

/** Something that lives in a file. The parts hold on to `it`, which always asks the one that was opened last: the file can be put away, changed or brought back meanwhile. */
function reopenable(open) {
  let now = open();
  const it = {};
  for (const key of Object.keys(now)) if (typeof now[key] === 'function') it[key] = (...args) => now[key](...args); else Object.defineProperty(it, key, { get: () => now[key], enumerable: true });
  return { it, again() { now = open(); } };
}

/** What the game told: money, CrimeStat, ship, place, what each session brought, the cargo worked out from that, and what was read in the stores of these places. What was typed or read off the screen in its place goes with it, and so does what taking back a reading would bring. */
const GAME = {
  book({ coach, reads, refined, ...book }) {
    return {
      ...without(book, (key) => key === 'money'), ...placeless(book), crime: null, told: {}, sessions: [], hold: [], holdAsk: null, trades: [], stores: {}, refined: (Array.isArray(refined) ? refined : []).filter(isObject).map((r) => ({ ...r, place: null })), // the rest of an order was read off the terminal
      danger: (Array.isArray(book.danger) ? book.danger : []).filter((x) => !x?.fromGame),
      stash: (Array.isArray(book.stash) ? book.stash : []).filter((s) => !s?.readAt || s.own).map((s) => (s?.readAt ? without(s, (key) => ['readAt', 'readScu', 'least', 'own'].includes(key)) : s)),
      reads: (Array.isArray(reads) ? reads : []).filter(isObject).map((r) => ({ ...r, lines: [r.lines ?? []].flat().filter((x) => !/^(?:[\d,]+ aUEC|CrimeStat \d)$/.test(x)), was: without(r.was, (key) => ['money', 'moneyAt', 'crime'].includes(key)) })),
      coach: { ...(isObject(coach) && coach), money: null, shipId: null, log: [], reached: without(coach?.reached, (key) => /^money-\d+$/.test(key)) },
    };
  },
  settings: (all) => ({ ...all, at: null, shipId: '', budget: DEFAULTS.budget, scu: DEFAULTS.scu }), // the cargo space came with the ship
  /** A damaged file is only text. There every value with one of these names goes, however much of it is left. */
  text: (text) => text.replace(/"sessions"\s*:\s*\[(?:[^[\]"]|"(?:[^"\\]|\\.)*"?|\[(?:[^[\]"]|"(?:[^"\\]|\\.)*"?)*\]?)*\]?/g, '"sessions": []').replace(/"hold"\s*:\s*\[(?:[^[\]"]|"(?:[^"\\]|\\.)*"?)*\]?/g, '"hold": []').replace(/"trades"\s*:\s*\[(?:[^[\]"]|"(?:[^"\\]|\\.)*"?)*\]?/g, '"trades": []').replace(/"refined"\s*:\s*\[(?:[^[\]"]|"(?:[^"\\]|\\.)*"?|\[(?:[^[\]"]|"(?:[^"\\]|\\.)*"?)*\]?)*\]?/g, '"refined": []').replace(/"holdAsk"\s*:\s*\{(?:[^[\]{}"]|"(?:[^"\\]|\\.)*"?|[[{](?:[^[\]{}"]|"(?:[^"\\]|\\.)*"?|\{[^{}]*\}?)*[\]}]?)*\}?/g, '"holdAsk": null').replace(/"stores"\s*:\s*\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\}?)*\}?)*\}?/g, '"stores": {}').replace(/\{[^{}]*"fromGame"[^{}]*\}?/g, 'null').replace(/\{[^{}]*"readAt"[^{}]*\}?/g, (line) => (/"own"\s*:\s*true/.test(line) ? line.replace(/"read(?:At|Scu)"\s*:\s*[\d.]+/g, (x) => x.replace(/[\d.]+$/, 'null')) : 'null')).replace(/"key"\s*:\s*"(?:job|earn)\|[^"]*"?/g, '"key": null').replace(/"log"\s*:\s*\[[^\]]*\]?/g, '"log": []').replace(/"(money|moneyAt|most|budget|crime|law|ship|shipId|scu|began|ended|played|spent|got|cost|left|work|trade|idle|before)"\s*:\s*(?:"(?:[^"\\]|\\.)*"?|[^\s",{[\]}]+)/g, '"$1": null')
    .replace(/"money-\d+"\s*:\s*[^\s,}]+/g, '"money": null').replace(/"(?:[\d,]+ aUEC|CrimeStat \d)"?/g, '""').replace(/"at"\s*:\s*\{[^}]*\}?/g, '"at": null')
    .replace(/"from"\s*:\s*\{[^{}]*"place"[^{}]*\}?/g, '"from": null'), // where a way began. Where a goal came from is a page
};

/** What was deleted, with what was noted since. What still stands as it came was not noted by anybody. In a few lists the newest comes first. */
function together(old, since, empty, newestFirst = false) {
  if (since === undefined || same(since, empty)) return old === undefined ? since : old;
  if (Array.isArray(old) && Array.isArray(since)) { const own = since.filter((x) => !old.some((y) => same(x, y))); return newestFirst ? [...own, ...old] : [...old, ...own]; }
  if (empty === null || !isObject(old) || !isObject(since)) return since; // of what there is only one, like the way in hand, the later one stays
  return Object.fromEntries(Object.keys({ ...old, ...since }).map((key) => [key, together(old[key], since[key], empty?.[key], ['goals', 'reads', 'splits', 'danger'].includes(key))]));
}
function bothBooks(old, since, empty) {
  const { money, shipId } = since.coach ?? {};
  const said = { money, crime: since.crime, law: since.crime, ship: shipId, shipId, scu: shipId }; // since then by the player or by the game, so the older mark no longer says from whom
  const book = together({ ...old, told: without(old.told, (key) => said[key] != null) }, since, empty);
  return old.notes && since.notes && old.notes !== since.notes ? { ...book, notes: `${old.notes}\n${since.notes}` } : book;
}

const entries = (all, none) => Object.entries(all).reduce((n, [key, v]) => n + (Array.isArray(v) || (isObject(v) && none[key] !== null) ? Object.keys(v).length : v != null && v !== none[key] ? 1 : 0), 0);
/** How many things somebody has noted. What the game told is counted for itself, and a mark that belongs to a thing, like the time of a rank, counts with it. */
function noted({ coach, told, sessions, hold, holdAsk, trades, stores, crime, repAt, repIn, watched, started, touched, ...book }, none) {
  const { on, asked, at, money, log, shipId, reached, ...answers } = coach;
  const begun = Object.keys(started).filter((id) => !book.ticks[id] && !book.goals.some((g) => g.id === id));
  return entries({ ...book, stash: book.stash.filter((s) => !s.readAt || s.own) }, none) + begun.length + entries(answers, none.coach);
}

/**
 * Everything the screens and the hover panel can ask for. Knows nothing about windows, so it can be tested alone.
 * `api` holds the functions the screens may call by name; the hover functions sit beside it, and `game`, which starts and stops the line to the game.
 * `lock` seals the passphrase for that line, and `dial` makes it.
 */
function createService({ dir, now = Date.now, net = {}, lock = null, dial = createLink }) {
  const web = { wikiDetail, pricePast, fetchCstonePage, fetchGuide, fetchStatus, refresh, share: createUex(), ...net };
  const cache = createStore(path.join(dir, 'cache'));
  const details = createStore(path.join(dir, 'details'), now);
  const listeners = new Map();
  /** Everybody hears it, also behind one who fails at it. Whoever made the change has saved it by now, so for them it is none. */
  const emit = (event, data) => { for (const fn of listeners.get(event) ?? []) try { fn(data); } catch (err) { console.error(`Somebody could not take the news of "${event}":`, err); } };
  const on = (event, fn) => { (listeners.get(event) ?? listeners.set(event, new Set()).get(event)).add(fn); };
  let failed = new Map(); // source name -> why the last try failed
  let broken = []; // names of the lists that could not be used
  let models;
  let builtAt = -Infinity;
  let laid = () => {}; // puts what the player saw themselves over the lists, api/sights.js

  /** Everything the pages are made from. */
  function modelsOf(lists) {
    const savedAt = Object.fromEntries(SOURCES.map((s) => [s.name, lists[s.name]?.savedAt ?? null]));
    let raw = Object.fromEntries(SOURCES.map((s) => [s.name, lists[s.name]?.data]));
    raw = { ...applyUpdate(raw, raw.gameUpdate), cstonePages: lists.cstonePages?.data ?? {} };
    const catalog = buildCatalog(raw, now());
    const areas = buildAreas(raw.wikiPlaces ?? []);
    const blueprints = [...catalog.blueprints.values()].sort((a, b) => a.name.localeCompare(b.name));
    const places = buildPlaces(raw);
    const byTitle = new Map();
    for (const m of [...catalog.missions, ...catalog.events, ...catalog.older]) { const t = titleFor(m); if (!byTitle.has(t)) byTitle.set(t, m); }
    return {
      raw, savedAt, catalog, areas, blueprints, byTitle, update: raw.applied ?? null, missions: new Map([...catalog.missions, ...catalog.events, ...catalog.older, ...catalog.off].map((m) => [m.uuid, m])),
      ores: buildOres(raw, catalog, areas), uses: buildUses(blueprints), tracks: buildTracks(raw.wikiFactions ?? [], catalog.missions, raw.ladders),
      trades: wikeloTrades(catalog.missions, raw.wikiJobs ?? {}, catalog), places, spots: mapOnly(raw.gameMap, places), spell: createSpell(places),
    };
  }

  /** Puts everything together again from what is saved. A list that can't be used must not keep the window shut: it is left out, and fetched again. */
  function build() {
    builtAt = now();
    const lists = {};
    for (const s of SOURCES) { const got = cache.read(s.name); const data = fit(s, got?.data); if (data != null) lists[s.name] = { ...got, data }; }
    lists.cstonePages = { data: Object.fromEntries(details.names('cstone-').map((n) => [n.slice(7), details.read(n)?.data]).filter(([, page]) => isShopPage(page))) };
    broken = [];
    const good = [];
    /** Of lists that don't work together, each half is tried on its own, down to the one that is to blame. */
    const add = (names) => {
      try { models = modelsOf(only(lists, [...good, ...names])); good.push(...names); } catch (err) {
        if (names.length > 1) { const half = names.length >> 1; add(names.slice(0, half)); add(names.slice(half)); } else { broken.push(names[0]); console.error(`Left out, because it could not be used: ${names[0]}.`, err); }
      }
    };
    add(Object.keys(lists));
    models ??= modelsOf({});
    laid();
  }

  let busy = null;
  let loading = false;
  let through = new Set(); // names of the lists whose turn is over while they are fetched, whatever came of it
  let offline = false; // at the last try the internet itself was away, so no site is to blame
  let soon = false; // at the last try nobody answered, so the next one should not wait half an hour. The window goes by it, so every "data" has to say it
  /** Nothing came, and no site so much as answered. A site that was asked alone may just be down, unless not even its name could be looked up. */
  function isCut(results) {
    const lost = results.filter((r) => !r.ok);
    return lost.length > 0 && !results.some((r) => r.fetched) && lost.every((r) => r.silent) && (lost.some((r) => r.cut) || new Set(lost.map((r) => SOURCES.find((s) => s.name === r.name)?.host)).size > 1);
  }
  const sources = () => SOURCES.map((s) => ({ name: s.name, label: s.label, host: s.host, savedAt: models.savedAt[s.name], error: failed.get(s.name) ?? null, loading, ...(loading && { done: through.has(s.name) }), offline }));
  const news = () => emit('data', { sources: sources(), offline: soon });
  const onDemand = createOnDemand({ store: details, now, whole: WHOLE, isOffline: () => offline, tell: news });

  function refreshAll({ force = false } = {}) {
    if (busy) return busy;
    onDemand.again();
    const first = !models.catalog.list.length; // nothing to show yet, so each site is shown as soon as it is in. Later the pages change once
    const take = (results) => {
      failed = new Map(results.filter((r) => !r.ok).map((r) => [r.name, r.error]));
      offline = isCut(results);
      if (results.some((r) => r.fetched)) { build(); greet(); }
      for (const r of results) if (r.fetched && broken.includes(r.name)) failed.set(r.name, UNREADABLE);
      soon = results.some((r) => r.silent) && !results.some((r) => r.fetched);
      news();
    };
    loading = true;
    through = new Set();
    busy = web.refresh(cache, {
      force: force === true, again: broken, onProgress: (label, results = []) => { through = new Set(results.map((r) => r.name)); emit('progress', { label, done: through.size, of: SOURCES.length }); },
      onHost: (results) => { if (first && results.some((r) => r.ok && STARTERS.has(r.name))) take(results); },
    }).finally(() => { loading = false; }).then((results) => { take(results); return sources(); }).finally(() => { busy = null; });
    return busy;
  }

  build();
  const OPEN = { book: () => createBook(path.join(dir, 'book.json'), { now, onFail: () => queueMicrotask(() => emit('book', null)) }), settings: () => createSettings(path.join(dir, 'settings.json')) };
  const files = { book: reopenable(OPEN.book), settings: reopenable(OPEN.settings) };
  const api = {};
  const context = {
    /** The parts ask each other through this, at the time of the call: while they are made, those further down the list are not in it yet. */
    api,
    get m() { return models; },
    dir, now, web, onDemand: onDemand.get, emit, on, sources, refresh: refreshAll,
    /** Details from the wiki change only with the game, so they carry its version. */
    wikiTag: (layout = 1) => `${models.raw.wikiVersion ?? '?'} / layout ${layout}`,
    book: files.book.it, settings: files.settings.it,
    /** The prices in the lists were changed: another copy, so that nobody goes on with what they worked out before. */
    renew() { models = { ...models, ores: buildOres(models.raw, models.catalog, models.areas) }; },
    dial, lock, vault: createVault({ file: path.join(dir, 'game.key'), lock }),
  };
  const hover = {};
  const add = (to, more = {}) => { for (const name of Object.keys(more)) { if (name in to) throw new Error(`Two parts of the helper answer to "${name}"`); to[name] = more[name]; } }; // the later one would silently take the place of the first
  for (const part of PARTS) { const got = part(context); add(api, got.api); add(hover, got.hover); }

  laid = context.sights.lay;
  laid();

  let isNew = context.settings.fresh || !models.catalog.list.length; // they start for the first time, or never got a list yet
  /** To somebody new everything is new, so nobody tells them what the last patch brought. That is settled when the list that knows it is here. */
  function greet() {
    if (!isNew || models.savedAt.gameUpdate === null) return;
    isNew = false;
    if (models.update?.newer) context.settings.set({ newsSeen: models.update.patch });
  }
  greet();

  // --- What is saved, for the settings page. Only files with the names the helper gives them are ever touched: somebody may have put others beside them ---
  const inside = (folder, name) => { try { return fs.readdirSync(path.join(dir, folder), { withFileTypes: true }).filter((f) => f.isFile() && name.test(f.name)).map((f) => path.join(dir, folder, f.name)); } catch { return []; } };
  const remove = (list) => { for (const file of list) { try { fs.chmodSync(file, 0o666); } catch { /* there is none */ } patiently(() => fs.rmSync(file, { force: true })); } }; // a write-protected one can't be deleted
  const damaged = () => inside('', DAMAGED);
  /** What was deleted and can still be put back, the newest first. */
  const deleted = (name) => inside('deleted', new RegExp(`^${name}-\\d+\\.json$`)).map((file) => ({ file, at: Number(/(\d+)\.json$/.exec(file)[1]) })).sort((a, b) => b.at - a.at);
  function tidy() {
    for (const { file, at } of Object.keys(files).flatMap(deleted)) if (Math.abs(now() - at) >= WEEK) try { remove([file]); } catch (err) { console.error('What was deleted a week ago is still there:', err.message); }
  }
  const weigh = (list) => list.reduce((sum, file) => { try { const { size, mtimeMs } = fs.statSync(file); return { bytes: sum.bytes + size, at: Math.max(sum.at, Math.round(mtimeMs)) }; } catch { return sum; } }, { bytes: 0, at: null });

  const nothing = () => createBook(path.join(dir, 'deleted', 'none')).get(); // no such file, so this is a notebook nobody has written in
  /** What another program kept shut when the helper started. Once it can be opened, what was noted since goes into it. */
  function unlock(name) {
    const old = OPEN[name]();
    if (old.shut) return;
    const since = files[name].it.get();
    saveFile(path.join(dir, `${name}.json`), JSON.stringify(name === 'book' ? bothBooks(old.get(), since, nothing()) : together(old.get(), since, { ...DEFAULTS, hover: false }), null, 1)); // the panel was off only because nobody knew
    files[name].again();
    changedAll[name]();
  }
  /** How many things of the player's are in the one that is in use. */
  const COUNT = {
    book: () => noted(context.book.get(), nothing()),
    settings() { const set = context.settings.get(); return Object.keys(DEFAULTS).filter((key) => !MARKS.includes(key) && !same(set[key], DEFAULTS[key])).length; },
  };
  /** Why the notes or the settings can't be saved, null when they can. Asked for, it is tried once more. */
  function stuck(name) {
    if (files[name].it.shut) try { unlock(name); } catch (err) { console.error(`${name}.json still can't be opened:`, err.message); }
    return files[name].it.stuck();
  }

  /** Each kind of thing that is saved: how many bytes, how many things, from when, and until when it can be put back once it was deleted. For notes and settings `stuck` says why they can't be saved. */
  function saved() {
    tidy();
    const why = { book: stuck('book'), settings: stuck('settings') };
    const [book, set] = [context.book.get(), context.settings.get()];
    const { money, shipId, log } = book.coach;
    const told = Object.entries({ money: money ?? (set.budget === DEFAULTS.budget ? null : set.budget), crime: book.crime, ship: shipId ?? (set.shipId || null), place: set.at ?? beganAt(book) ?? (context.sights.hasPlace() || null), sessions: book.sessions.length || null, cargo: book.hold.length || (book.holdAsk && 1), trades: book.trades.length || null, stores: Object.keys(book.stores).length || book.stash.some((s) => s.readAt) || null }).filter(([, v]) => v !== null).map(([what]) => what);
    const times = [book.told.money, book.told.crime, book.told.ship, log.at(-1)?.at, book.sessions.at(-1)?.ended, set.at?.seen, ...book.hold.map((x) => x.at), book.trades.at(-1)?.at].filter(Number.isFinite);
    const row = (kind, list, more) => ({ kind, ...weigh(list), count: list.filter((file) => file.endsWith('.json')).length, restorable: null, ...more });
    const back = (name) => { const [last] = deleted(name); return { restorable: last ? last.at + WEEK : null }; };
    const [copies, key, lists, own] = [damaged(), inside('', /^game\.key$/), inside('cache', OURS), context.sights.files()];
    return [
      row('notes', inside('', /^book\.json$/), { count: COUNT.book(), ...back('book'), stuck: why.book }),
      { kind: 'told', bytes: null, count: told.length, at: told.length && times.length ? Math.max(...times) : null, restorable: null, what: told },
      row('key', key, { count: key.length || context.vault.has ? 1 : 0 }),
      row('seen', own.seen, { count: context.sights.count() }), row('share', own.key, { count: own.key.length || context.sights.hasKey() ? 1 : 0, ...(context.sights.lacksCode() && { half: true }) }),
      row('settings', inside('', /^settings\.json$/), { count: COUNT.settings(), ...back('settings'), stuck: why.settings }),
      row('lists', lists, { count: SOURCES.filter((s) => lists.includes(path.join(dir, 'cache', `${s.name}.json`))).length, of: SOURCES.length }), row('pages', inside('details', OURS)), row('prices', inside('history', OURS)),
      ...(copies.length ? [row('damaged', copies, { at: Math.max(...copies.map((file) => Number(DAMAGED.exec(path.basename(file))[1]))) })] : []),
    ];
  }

  /** The file goes into another folder, with the time in its name, and the helper starts a new one. One with nothing in it does not go on top of what was deleted before: somebody may have pressed twice. */
  function putAway(name) {
    files[name].it.keep();
    const file = path.join(dir, `${name}.json`);
    if (!COUNT[name]() && deleted(name).length) { remove([file, `${file}.tmp`]); files[name].again(); return; }
    const to = (at) => path.join(dir, 'deleted', `${name}-${at}.json`);
    let at = now();
    while (fs.existsSync(to(at))) at++;
    fs.mkdirSync(path.join(dir, 'deleted'), { recursive: true });
    if (fs.existsSync(file)) patiently(() => fs.renameSync(file, to(at)));
    remove([`${file}.tmp`]);
    files[name].again();
  }
  /** Every file is written anew without it, the one in use first. */
  function hush(name, copies) {
    files[name].it.keep();
    const file = path.join(dir, `${name}.json`);
    const clean = (f) => { const text = readFile(f); if (text === null) return; const got = objectIn(text); saveFile(f, got ? JSON.stringify(GAME[name](got), null, 1) : GAME.text(text)); };
    clean(file);
    files[name].again();
    copies.forEach(clean);
    remove([file, ...copies].map((f) => `${f}.tmp`));
  }
  /** One that is running may have gone past a list before it was deleted. */
  const fetchAll = () => (busy ? busy.catch(() => {}) : Promise.resolve()).then(() => refreshAll({ force: true })).catch((err) => console.error('The lists did not come back:', err.message));
  const share = () => emit('settings', context.settings.get());
  const changedAll = { book() { context.next.forget(); emit('book', null); }, settings: share }; // another file is in use now
  const DELETE = {
    notes() { putAway('book'); changedAll.book(); },
    settings() { const { newsSeen } = context.settings.get(); putAway('settings'); if (newsSeen) context.settings.set({ newsSeen }); share(); }, // what was read stays read
    told() {
      try {
        hush('book', [...damaged(), ...deleted('book').map((x) => x.file)]);
        context.next.forget();
        context.finished.forget();
        hush('settings', deleted('settings').map((x) => x.file));
        context.game.forget();
        context.sights.forgetGame();
        context.sights.lay();
      } finally { emit('book', null); share(); }
    },
    key: () => api.gameForget(),
    seen() { remove(context.sights.files().seen); context.sights.clear(); emit('book', null); },
    share: () => api.forgetShare(),
    lists() { try { remove(inside('cache', OURS)); } finally { build(); fetchAll(); emit('data', { sources: sources(), offline: false }); } },
    pages() { remove(inside('details', OURS)); if (Object.keys(models.raw.cstonePages).length) { build(); news(); } },
    prices() { remove(inside('history', OURS)); emit('history', null); },
    damaged() { remove(damaged()); },
  };
  async function forget(kind) {
    if (typeof kind === 'string' && Object.hasOwn(DELETE, kind)) {
      try { await DELETE[kind](); } catch (err) { throw err.code ? new Error(`This could not be deleted. ${BUSY.includes(err.code) ? `Is a file in this folder write-protected, or open in another program? ${dir}` : 'Is the disk full?'}`) : err; }
    }
    return saved();
  }
  /** Puts back what was deleted last, and what was noted since stays. */
  function restore(kind) {
    const name = kind === 'notes' ? 'book' : kind === 'settings' ? kind : null;
    const [last] = name ? deleted(name) : [];
    if (!last || Math.abs(now() - last.at) >= WEEK) return saved();
    files[name].it.keep();
    const file = path.join(dir, `${name}.json`);
    const [old, since] = [last.file, file].map((f) => objectIn(readFile(f) ?? ''));
    if (!old) throw new Error(`This could not be put back, because its file is damaged: ${last.file}`);
    const [join, none] = name === 'book' ? [bothBooks, nothing()] : [together, DEFAULTS];
    saveFile(file, JSON.stringify(join(old, since ?? {}, none), null, 1));
    files[name].again();
    remove([last.file]);
    changedAll[name]();
    return saved();
  }
  Object.assign(api, { saved, forget, restore });
  let depth = 0; // the parts ask each other, and within one question the lists stay the same
  for (const [name, ask] of Object.entries(api)) {
    api[name] = (...args) => {
      if (!depth && Math.abs(now() - builtAt) >= AGES) build();
      depth++;
      try { return ask(...args); } finally { depth--; }
    };
  }
  tidy();

  /** The helper closes: one more try for what could not be saved. */
  const keep = () => { context.book.keep(); context.settings.keep(); };
  return { api, ...hover, on, keep, lost: !!context.settings.damaged };
}

module.exports = { createService };
