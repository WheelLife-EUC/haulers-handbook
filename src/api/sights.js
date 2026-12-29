'use strict';
// The prices the player sees at a cargo kiosk, or in a shop for gear: noted, laid over the reports for their own runs, and sent to UEX when they press for it, or, if they switched that on, a moment after they named the shop or the screen gave it away.
//
// ctx.sights.lay()          puts what was seen over the lists of now. After every new copy of the data, and after every change
//           .beside(e, work) lets `work` change the shops of a thing as they were reported, below what was seen
//           .forgetGame()   the places the game told go, the prices stay
//           .files()        what stands on the disk: { seen: [...], key: [...] }
//           .clear(), .count(), .hasKey(), .lacksCode(), .hasPlace()   UEX wants two codes: is there any, is there only one. The last: is there a place in it that the game told?
const fs = require('node:fs');
const path = require('node:path');
const { readKiosk } = require('../hover/kiosk');
const { readShop } = require('../hover/shops');
const { createSights, shopsOf, countersOf, newestOf, lay, shopAmong, provenBy, missing, both, lacks, reportOf, keyOf, stamp } = require('../data/sights');
const { createVault } = require('../game/vault');
const { patiently } = require('../data/store');
const { norm } = require('../data/text');
const { options, DAY } = require('./shape');

const LATELY = 30 * 60000; // whoever typed in a place longer ago may be anywhere by now
const ENOUGH = 3; // shops that have a thing on the same side, before that side counts for a kiosk nobody knows
const FAR = 1.5; // shops for gear all ask nearly the same: of 23,000 prices 99 in 100 were nearer to the middle one than this. One further off was most likely misread, so the player is asked
const LEVELS = [null, 'empty', 'very low', 'low', 'medium', 'high', 'very high', 'full'];
const reports = new WeakMap(); // the lists -> the offers as they were reported, before anything was laid over them
const PICTURE = /^kiosk-(\d+)-(\d+)\.jpg$/; // the visit it belongs to, and when it was taken
const WAIT = 20000; // so long the player can stop what goes by itself
const USUAL = 3; // shops of their own that are offered
const LARGEST = 2e6; // letters of a picture in base64
const PICTURES = 12; // of so many visits. Whoever shares prices may go through several shops and send them all at once

const KEY_WORDS = {
  wrong: "This can't be the key: copy your secret key on your own page on UEX, then paste it here.",
  unsaved: 'The key for UEX could not be saved, so it counts until the helper closes.', unopened: 'The saved key for UEX could not be opened.',
  stuck: (file) => `The key is forgotten for now, but its file could not be deleted, so it would be back after the next start. Close the program that has it open, then try again: ${file}`,
};
const TOKEN_WORDS = {
  wrong: "This can't be the access token: copy it from your app on UEX, then paste it here.",
  unsaved: 'The access token for UEX could not be saved, so it counts until the helper closes.', unopened: 'The saved access token for UEX could not be opened.',
  stuck: (file) => `The access token is forgotten for now, but its file could not be deleted, so it would be back after the next start. Close the program that has it open, then try again: ${file}`,
};
const PAGE = 'https://uexcorp.space/';
/** What UEX answers, in plain words, and what to do about it. `keep`: it is about these prices, not about the player, so the next shop can still go. */
const NO_TOKEN = ["UEX doesn't know this access token.", 'Copy it again from your app on UEX and paste it in Settings.', 'key'];
const ANSWERS = {
  missing_secret_key: ["UEX didn't get your key.", 'Paste it again in Settings.', 'key'],
  invalid_secret_key: ["UEX doesn't know this key.", 'Copy it again on your UEX page and paste it in Settings.', 'key'],
  no_api_found: NO_TOKEN,
  access_denied: NO_TOKEN, // it stands in none of their lists: "Invalid bearer token."
  user_not_found: ['UEX finds no account for this key.', 'Copy it again on your UEX page and paste it in Settings.', 'key'],
  user_not_allowed: ["UEX doesn't take prices from you.", "Either it hasn't accepted you as a reporter yet, or it has stopped you for a time. Your UEX page says which.", 'page'],
  user_disabled: ['Your UEX account is switched off.', 'Ask UEX why.', 'page'],
  screenshot_required: ['UEX wants a picture with these prices.', 'It does so in your first 90 days. Open that kiosk or shop once more, then send again.', null, true],
  screenshot_length_exceeds_limit: ['The picture is too large for UEX.', 'Leave it out, or open the kiosk or shop once more.', null, true],
  image_upload_error: ["UEX couldn't take the picture.", 'Open that kiosk or shop once more, then send again.', null, true],
  duplicated_report: ['UEX had some of these prices already, so only part of this report may have arrived.', 'Look at your reports on UEX. Tick again only what is missing there, and not before 5 minutes have passed.', null, true],
  too_many_reports: ['UEX got too many reports from you.', 'Wait a while, then send again.'],
  limit: ['UEX got too many reports from you.', 'Wait a while, then send again.'],
  ptu_reports_not_allowed: ['UEX takes these prices for prices of a test version.', 'Only those of the live game can be sent.'],
  terminal_not_found: ["UEX doesn't know this shop any more.", 'Pick the shop again.', null, true],
  no_commodities_found: ["UEX doesn't know these goods.", 'Untick them, then send the rest.', null, true],
  no_items_found: ["UEX doesn't know these things.", 'Untick them, then send the rest.', null, true],
  invalid_id_item: ["UEX doesn't know one of these things.", 'Untick what is new in the game, then send the rest.', null, true],
  ...Object.fromEntries(['missing_id_category', 'id_item_or_name_not_provided', 'has_both_price_buy_and_price_sell'].map((code) => [code, ["UEX can't read this report.", "That is a fault of the helper, not yours. The prices stay in your list and still count for you.", null, true]])),
  invalid_game_version: ['UEX takes prices of the newest version of the game only.', 'Get the newest prices in the helper, then send again.'],
  max_rows_exceeded: ['These are too many prices for one report.', 'Untick some, then send the rest after that.', null, true],
  not_allowed_player_terminal: ['This shop belongs to a player.', "UEX takes no prices from those. Untick them, or pick another shop if it wasn't that one.", null, true],
  service_unavailable: ['UEX is taking no prices right now.', 'Try again later.'],
  busy: ['UEX has a problem of its own right now.', 'Try again later.'],
  offline: ["UEX can't be reached.", 'Is your internet on? Nothing was sent.'],
};
const answerFor = (code) => ANSWERS[code] ?? (/^invalid_status/.test(code) ? ["UEX doesn't take how full a shelf is said to be.", 'Put it right in the list, then send again.', null, true] : null);

module.exports = (ctx) => {
  const sights = createSights({ file: path.join(ctx.dir, 'seen.json'), now: ctx.now });
  const vault = createVault({ file: path.join(ctx.dir, 'uex.key'), lock: ctx.lock, words: KEY_WORDS });
  const token = createVault({ file: path.join(ctx.dir, 'uex-app.key'), lock: ctx.lock, words: TOKEN_WORDS, longest: 4096 });
  Promise.allSettled([vault.load(), token.load()]).then(() => { loaded = true; tidyPictures(); });
  const entry = (id) => ctx.m.catalog.byId.get(id) ?? null;

  // --- Over the lists ---
  function known() {
    const { catalog } = ctx.m;
    if (!reports.has(catalog)) reports.set(catalog, { base: new Map(), shops: shopsOf(catalog.list.filter((e) => e.kind === 'commodity')), counters: countersOf(catalog.list.filter((e) => e.kind === 'item')), names: {}, twins: null, numbers: null });
    return reports.get(catalog);
  }
  function layAll() {
    const { base, shops, counters } = known();
    const was = base.size;
    const touched = lay(newestOf(sights.get(), sights.at), { byId: ctx.m.catalog.byId, shops, counters, base, now: ctx.now() });
    if (was || touched.size) ctx.renew();
  }
  const changed = () => { layAll(); tidyPictures(); ctx.emit('book', null); };
  const reported = (id, side) => { const e = entry(id); return e ? (known().base.get(e) ?? e)[side].filter((o) => (e.kind === 'commodity' ? o.stockCode != null || o.raw : o.terminalId != null)) : []; };
  const shopsFor = (kind) => (kind === 'gear' ? known().counters : known().shops);
  function beside(e, work) {
    if (!known().base.has(e)) return work();
    lay([], { byId: ctx.m.catalog.byId, shops: new Map(), base: known().base, now: ctx.now() });
    try { return work(); } finally { layAll(); }
  }

  // --- Where it was ---
  const placeOf = (o) => ctx.shop.place(o)?.id ?? null;
  /** The shops for cargo, or those for gear, at the place where the game sees the player, or that they typed in a short time ago. This decides about their own runs only. */
  function nearby(kind = 'cargo') {
    const seen = ctx.game?.here();
    const said = ctx.settings.get().at;
    const at = seen?.live && seen.at && !seen.around ? { place: seen.at, system: seen.system, by: 'game' } : !seen?.live && said?.by === 'you' && Math.abs(ctx.now() - said.seen) < LATELY ? { place: said.place, system: said.system, by: 'you' } : null;
    const id = at && placeOf(at);
    return { by: at?.by ?? null, there: id ? [...shopsFor(kind).values()].filter((s) => placeOf(s) === id) : [] };
  }
  /** The shops whose name is on the screen, as it is written there. The name of a place stands for all of its shops. Of two names those count that have both. */
  function named(lines, kind = 'cargo') {
    const { names } = known();
    const shops = shopsFor(kind);
    if (!names[kind]) {
      const all = names[kind] = new Map();
      for (const t of ctx.m.raw.uexTerminals ?? []) if (shops.has(t.id)) for (const name of new Set([t.name, t.fullname, t.nickname, t.displayname].filter((x) => typeof x === 'string').map(norm))) if (name.length > 3) all.set(name, [...(all.get(name) ?? []), t.id]);
    }
    return lines.map((l) => names[kind].get(norm(l.text))).filter(Boolean).reduce((all, x) => (all.length ? both(all, x) : [...new Set(x)]), []);
  }
  /** On which side alone shops have it: here where the player is, or else anywhere. */
  function sideOf(id) {
    const { there } = nearby();
    const [buy, sell] = [reported(id, 'buy'), reported(id, 'sell')];
    const here = ['buy', 'sell'].filter((side) => there.some((s) => s[side].has(id)));
    if (here.length === 1) return here[0];
    return here.length ? null : buy.length >= ENOUGH && !sell.length ? 'buy' : sell.length >= ENOUGH && !buy.length ? 'sell' : null;
  }

  // --- The kiosk ---
  /** What is on the page that was read. `identify` finds the name at a spot. */
  const seeKiosk = (page) => ({ ...readKiosk(page.lines, { identify: (lines, at) => { const hit = ctx.identify(lines, at); const e = hit && entry(hit.id); return e?.kind === 'commodity' ? { ...hit, raw: e.sell.some((o) => o.raw) } : null; }, sideOf }), lines: page.lines });
  /** The reported price a card is held against: that of the shop, if it is known, else the middle of all. */
  function kioskUsual({ id, side }) {
    const { there } = nearby();
    const all = reported(id, side).filter((o) => !o.old);
    const own = all.filter((o) => there.some((s) => s.terminalId === o.terminalId));
    const list = (own.length ? own : all).map((o) => o.price).sort((a, b) => a - b);
    return list[list.length >> 1] ?? null;
  }
  /** Notes what two looks agreed on. → the visit it belongs to. */
  function takeKiosk(facts, { began, lines = [] }) {
    const { by, there } = nearby();
    const reads = named(lines);
    const before = sights.get().find((v) => v.kind === 'cargo' && v.last >= began)?.rows ?? [];
    const one = shopAmong(there, [...before, ...facts], reads);
    const id = sights.note(facts.map((f) => ({ ...f, name: entry(f.id)?.name ?? f.name })), { began, where: one && { terminalId: one.terminalId, by }, reads });
    fillIn(id);
    changed();
    return id;
  }

  // --- A shop for gear ---
  /** Is there something else of the same name, a ship or a part in another size? The page doesn't say which one it means. */
  function isTwin(e) {
    const k = known();
    k.twins ??= new Set([...Map.groupBy(ctx.m.catalog.list, (x) => x.key)].filter(([, list]) => list.length > 1).map(([key]) => key));
    return k.twins.has(e.key);
  }
  const seeShop = (page) => ({ ...readShop(page.lines, { identify: (lines, at) => { const hit = ctx.identify(lines, at); const e = hit && entry(hit.id); return e?.kind === 'item' && !isTwin(e) ? hit : null; } }), lines: page.lines });
  /** The reported price a card is held against: that of the shop, if it is known, else the middle of all, also of old ones where there are no others. */
  function shopUsual({ id, side }) {
    const { there } = nearby('gear');
    const all = reported(id, side);
    const fresh = all.filter((o) => !o.old);
    const own = fresh.filter((o) => there.some((s) => s.terminalId === o.terminalId));
    const list = [own, fresh, all].find((x) => x.length)?.map((o) => o.price).sort((a, b) => a - b) ?? [];
    return list[list.length >> 1] ?? null;
  }
  const isFar = (f, usual) => !!usual && (f.price > usual * FAR || f.price * FAR < usual);
  /** Has the player said before that this price is right? */
  const isSaid = (f) => sights.get().some((v) => v.rows.some((r) => keyOf(r) === keyOf(f) && r.price === f.price && !r.doubt));
  function takeShop(facts, { began, lines = [] }) {
    const { by, there } = nearby('gear');
    const reads = named(lines, 'gear');
    const before = sights.get().find((v) => v.kind === 'gear' && v.last >= began)?.rows ?? [];
    const one = shopAmong(there, [...before, ...facts], reads);
    const id = sights.note(facts.map(({ id, side, price, name }) => ({ id, side, price, name: entry(id)?.name ?? name, doubt: isFar({ price }, shopUsual({ id, side })) && !isSaid({ id, side, price }) })), { began, where: one && { terminalId: one.terminalId, by }, reads, kind: 'gear' });
    fillIn(id);
    changed();
    return id;
  }

  // --- The picture that goes with a report ---
  const pictures = () => { try { return fs.readdirSync(ctx.dir).flatMap((name) => { const [, visit, at] = PICTURE.exec(name.replace(/\.tmp$/, '')) ?? []; return visit ? [{ file: path.join(ctx.dir, name), visit: Number(visit), at: Number(at), half: name.endsWith('.tmp') }] : []; }); } catch { return []; } };
  function dropPicture(which = () => true) { for (const p of pictures().filter(which)) try { patiently(() => fs.rmSync(p.file, { force: true })); } catch (err) { console.error('The picture of the kiosk could not be deleted:', err.code); } }
  let end = null; // a day after the oldest one
  /** Throws away what nobody needs any more. → the pictures that are left, one for a visit, the newest first. */
  function tidyPictures() {
    const all = pictures().sort((a, b) => b.at - a.at);
    const newest = new Map(); // visit → its picture
    for (const p of all) if (!p.half && !newest.has(p.visit) && Math.abs(ctx.now() - p.at) < DAY && sights.visit(p.visit) && (vault.has || !loaded)) newest.set(p.visit, p);
    const left = [...newest.values()].slice(0, PICTURES);
    const files = new Set(left.map((p) => p.file));
    if (all.some((p) => !files.has(p.file))) dropPicture((p) => !files.has(p.file));
    clearTimeout(end);
    if (left.length) { end = setTimeout(tidyPictures, Math.max(1000, left.at(-1).at + DAY - ctx.now())); end.unref?.(); }
    return left;
  }
  let loaded = !ctx.lock; // until the key was looked up, nobody knows whether sharing is set up
  const wantsPicture = () => vault.has;
  /** One for each visit, the last that was taken, and none while sharing isn't set up. */
  function kioskPicture(visit, jpg) {
    if (!vault.has || !sights.visit(visit) || sights.visit(visit).rows.every((r) => r.sent || r.maybe) || typeof jpg !== 'string' || jpg.length > LARGEST || !/^\/9j\/[A-Za-z0-9+/]+=*$/.test(jpg)) return false;
    const file = path.join(ctx.dir, `kiosk-${visit}-${ctx.now()}.jpg`);
    fs.writeFileSync(`${file}.tmp`, Buffer.from(jpg, 'base64'));
    patiently(() => fs.renameSync(`${file}.tmp`, file));
    dropPicture((p) => p.visit === visit && p.file !== file);
    tidyPictures();
    const v = sights.visit(visit);
    if (v.shop !== null) plan(visit, { later: !v.filled });
    ctx.emit('book', null);
    return true;
  }
  const pictureFor = (visit) => tidyPictures().find((p) => p.visit === visit) ?? null;
  function pictureOf(p) { try { return fs.readFileSync(p.file).toString('base64'); } catch { return null; } }

  // --- By itself, once the shop has a name ---
  const waits = new Map(); // visit → { shop, rows: key → price, timer }. Only what stood there when they named it: a price that comes later was never under their eyes with that name
  const held = new Set(); // visits the player stopped: further looks don't start them again
  const vouched = new Set(); // prices the player typed in or said are right
  const voucher = (id, r) => `${id}|${keyOf(r)}|${r.price}`;
  let heard = null; // what came of the last one
  const isAuto = () => ctx.settings.get().autoSend && vault.has && token.has;
  const usualAt = ({ id, side }, terminalId) => { const all = reported(id, side).filter((o) => !o.old); const own = all.filter((o) => o.terminalId === terminalId); const list = (own.length ? own : all).map((o) => o.price).sort((a, b) => a - b); return list[list.length >> 1] ?? null; };
  /** Most likely misread, or nobody can tell: that one waits for a press. */
  const isUnsure = (v, r) => { if (vouched.has(voucher(v.id, r))) return false; const usual = usualAt(r, v.shop); return !usual || isFar(r, usual); };
  const lackOf = (r, terminalId, kind) => (shopBy(terminalId)?.raw ? 'raw' : lacks(r, ctx.now(), kind) ?? (numberOf(r.id) === null ? 'number' : null)); // UEX has no kind of report for a counter that buys ore as it is
  function stop(id) { clearTimeout(waits.get(id)?.timer); return waits.delete(id); }
  const stopAll = () => { for (const id of [...waits.keys()]) stop(id); };
  /** One that was filled in, or that got more prices after the player named the shop (`later`), goes in two steps: when nothing new was seen for a while, a word over the game, and then the whole wait once more. */
  function plan(id, { told = false, later = false } = {}) {
    stop(id);
    const v = sights.visit(id);
    if (held.has(id) || !isAuto() || !v || v.shop === null || !pictureFor(id)) return;
    const rows = new Map(v.rows.filter((r) => !r.off && !lackOf(r, v.shop, v.kind) && !isUnsure(v, r)).map((r) => [keyOf(r), r.price]));
    if (!rows.size) return;
    const timer = setTimeout(() => {
      if ((v.filled || later) && !told) { if (plan(id, { told: true })) ctx.emit('note', `${rows.size} ${rows.size > 1 ? 'prices go' : 'price goes'} to UEX in ${WAIT / 1000} seconds, from ${whole(shopLine(shopBy(v.shop, v.kind)))}. "Prices you saw" stops it.`); return; }
      goOut(id).catch((err) => console.error('The prices could not be sent by themselves:', err.message));
    }, WAIT);
    timer.unref?.();
    waits.set(id, { shop: v.shop, rows, timer });
    return true;
  }
  /** What the names and the goods on the screen say about the shop. Where the game sees the player plays no part. */
  function fillIn(id) {
    const v = sights.visit(id);
    if (!v) return;
    if (v.filled === false) { if (v.shop !== null) plan(id, { later: true }); return; } // the player said which shop: what is read there later goes along
    sights.shop(id, provenBy(v, shopsFor(v.kind)), { filled: true });
    if (sights.visit(id)?.filled) plan(id); else stop(id);
  }
  async function goOut(id) {
    while (sends) await sends; // from here to the next `await` nothing comes between
    const w = waits.get(id);
    waits.delete(id);
    if (!w || !isAuto() || sights.visit(id)?.shop !== w.shop || !pictureFor(id)) { ctx.emit('book', null); return; }
    const { over, ...said } = await sendOut((v, r) => v.id === id && w.rows.get(keyOf(r)) === r.price);
    heard = said;
    if (over) stopAll();
    ctx.emit('book', null);
    if (!said.ok) ctx.emit('note', 'UEX did not take your prices. The helper says why under "Prices you saw".');
  }

  // --- For the pages ---
  const shopLine = (s) => s && { id: s.terminalId, name: s.shop, short: ctx.shop.short(s.place || s.shop), place: s.place, system: s.system };
  const bare = (x) => norm(x).replaceAll(' ', '');
  const whole = (s) => (bare(s.name).includes(bare(s.short)) ? s.name : `${s.name}, ${s.short}`);
  const shopBy = (id, kind = 'cargo') => shopsFor(kind).get(id) ?? null;
  const row = (r, terminalId, kind) => {
    const lack = lackOf(r, terminalId, kind);
    const was = terminalId === null ? null : reported(r.id, r.side).find((o) => o.terminalId === terminalId);
    return { key: keyOf(r), id: r.id, name: entry(r.id)?.name ?? r.name, side: r.side, price: r.price, about: r.about, scu: r.scu, status: r.status, level: LEVELS[r.status ?? 0], updatedAt: stamp(r.at), on: !r.off, sent: r.sent, maybe: r.maybe, lack, doubt: r.doubt, usual: r.doubt ? shopUsual(r) : null, was: was && was.price !== r.price ? { price: was.price, updatedAt: was.updatedAt } : null };
  };
  /** The shops the player named themselves in the last week that have such things, the last one first. */
  function usualFor(v, all) {
    const named = all.filter((x) => x.shop !== null && !x.filled && x.kind === v.kind && x.id !== v.id).map((x) => shopBy(x.shop, x.kind)).filter(Boolean);
    return [...new Set(named)].filter((s) => missing(v, s) * 2 <= v.rows.length && missing(v, s) < v.rows.length && !v.reads.includes(s.terminalId)).slice(0, USUAL).map(shopLine);
  }
  /** The prices the player saw, by shop. `shop` is what they picked themselves, or, with `filled`, what the screen gave away. `own` is what their own runs go by, and whether that came from the game or from what they typed. */
  function seen() {
    const shown = new Map(tidyPictures().map((p) => [p.visit, p.at]));
    const all = sights.get();
    const visits = all.map((v) => {
      const own = v.shop === null && v.where ? shopBy(v.where.terminalId, v.kind) : null;
      const rows = v.rows.map((r) => ({ ...row(r, sights.at(v), v.kind), far: isAuto() && v.shop !== null && !r.sent && !r.doubt && isUnsure(v, r) })).sort((a, b) => a.name.localeCompare(b.name));
      return {
        id: v.id, kind: v.kind, updatedAt: stamp(v.last), shop: shopLine(shopBy(v.shop, v.kind)), filled: v.filled === true, usual: usualFor(v, all), own: own && { ...shopLine(own), by: v.where.by }, reads: v.shop === null ? v.reads.map((x) => shopBy(x, v.kind)).filter(Boolean).sort((a, b) => missing(v, a) - missing(v, b)).map(shopLine) : [], rows,
        ready: rows.filter((r) => r.on && !r.lack).length, picture: shown.has(v.id), pictureAt: shown.get(v.id) ?? null, goes: isAuto() ? waits.get(v.id)?.rows.size ?? null : null,
      };
    });
    const set = ctx.settings.get();
    return { on: set.notePrices, panel: set.hover, visits, ready: visits.filter((v) => v.shop).reduce((n, v) => n + v.ready, 0), share: share(), auto: { on: isAuto(), said: heard } };
  }
  /** The shops one of which it was: those that trade the most of these goods first, whatever the place is called. Where the game sees the player plays no part. */
  function seenShops(id, text) {
    const v = sights.visit(id);
    const words = norm(String(text ?? '')).split(' ').filter(Boolean);
    if (!v) return [];
    return [...shopsFor(v.kind).values()].map((s) => ({ s, n: v.rows.filter((r) => s[r.side].has(r.id)).length, all: norm(`${s.shop} ${s.place} ${s.system}`) }))
      .filter(({ n, all }) => (words.length ? words.every((w) => all.includes(w)) : n * 2 >= v.rows.length)).sort((a, b) => b.n - a.n || a.s.place.localeCompare(b.s.place) || a.s.shop.localeCompare(b.s.shop)).slice(0, 40).map(({ s }) => shopLine(s));
  }
  const after = (done) => { if (done) changed(); return seen(); };
  const number = (x, most) => (Number.isInteger(x) && x >= 0 && x <= most ? x : null);
  function setSeen(id, key, patch) {
    const { price, scu, status, on, sure } = options(patch);
    const next = {};
    if (sure === true) next.sure = true;
    if (price !== undefined && number(price, 1e9)) next.price = price;
    if (scu !== undefined && number(scu, 1e7) !== null) next.scu = scu;
    if (status !== undefined && number(status, 7)) next.status = status;
    if (typeof on === 'boolean') next.off = !on;
    const done = Object.keys(next).length > 0 && sights.row(id, key, next);
    const now = done && ('price' in next || next.sure) && sights.visit(id).rows.find((r) => keyOf(r) === key);
    if (now) vouched.add(voucher(id, now));
    if (done && waits.has(id)) plan(id);
    return after(done);
  }
  /** Takes one price away, or a whole shop. → what brings it back. */
  function removeSeen(id, key = null) { const was = sights.visit(id); if (was && sights.remove(id, typeof key === 'string' ? key : null)) { if (waits.has(id)) plan(id); changed(); } return was; }

  // --- UEX ---
  let who = null; // what the last check said, for as long as the helper runs
  const there = (one, name) => one.has || fs.existsSync(path.join(ctx.dir, name)); // right after the start they are saved, but not opened yet
  const share = () => ({ set: vault.has, app: token.has, kept: vault.kept && token.kept, who }); // `app`: the access token is there too
  const problem = ({ code, reached }) => {
    const [words, line, to = null, keep = false] = answerFor(code) ?? (reached ? ["UEX gave no clear answer, so nobody knows whether it arrived.", 'Look at your reports on UEX before you send again.', 'page'] : ['UEX turned this down.', `It said "${code}".`]);
    return { words, line, to, keep, maybe: code === 'duplicated_report' || (reached && !answerFor(code)) };
  };
  const isToken = ({ code }) => token.has && ['no_api_found', 'access_denied'].includes(code);
  const noToken = () => ({ state: 'token', name: null, at: ctx.now(), words: NO_TOKEN[0], line: 'Copy the access token of your app there once more, all of it, and paste it here.', to: null });
  const askAnew = () => { if (ctx.settings.get().autoSend) ctx.emit('settings', ctx.settings.set({ autoSend: false })); }; // another key is another account
  /** The second code. Whoever copies the word before it, or the first code once more, is helped. */
  async function setShareToken(text) {
    const bare = typeof text === 'string' ? text.trim().replace(/^Bearer\s+/i, '') : text;
    if (vault.has && bare === vault.get()) throw new Error('This is your secret key. The access token is another code, from your app on UEX.');
    who = null;
    await token.set(bare);
    ctx.emit('book', null);
    return share();
  }
  async function setShareKey(text) {
    const first = !vault.has;
    await vault.set(text);
    if (first) askAnew();
    who = null;
    ctx.emit('book', null);
    return share();
  }
  async function forgetShare() {
    who = null;
    stopAll();
    askAnew();
    dropPicture();
    try { const left = (await Promise.allSettled([vault.forget(), token.forget()])).find((x) => x.reason); if (left) throw left.reason; } finally { ctx.emit('book', null); }
    return share();
  }
  let asks = null;
  /** Asks UEX whose key it is, and whether that account may report. */
  function checkShare() {
    if (!vault.has) return Promise.resolve(share());
    asks ??= ctx.web.share.user(vault.get(), token.get()).then((got) => {
      const { is_datarunner: runs, is_datarunner_banned: banned, username } = got.data ?? {};
      const name = typeof username === 'string' && /^[\w .-]{1,40}$/.test(username) ? username : null;
      const is = (x) => Number(x) === 1;
      const say = (state, words, line, to = null) => ({ state, name, at: ctx.now(), words, line, to });
      who = !got.ok ? isToken(got) ? noToken() : { ...say('no'), ...problem({ ...got, code: got.code === 'no_api_found' ? 'invalid_secret_key' : got.code, reached: false }), state: got.code === 'offline' ? 'away' : 'no' }
        : banned != null && is(banned) ? say('no', 'UEX has stopped taking prices from you', 'Your UEX page says why, and for how long.', 'page')
          : runs == null ? say('odd', 'UEX knows this key', "It didn't say whether you may report prices. Sending will show it.")
            : is(runs) ? say('yes', 'You can send prices', token.has ? 'UEX knows both codes and has accepted you as a reporter.' : 'UEX knows this key and has accepted you as a reporter.') : say('wait', "UEX hasn't accepted you as a reporter yet", 'The key is right. Ask to become a "datarunner" on UEX, then check again.', 'page');
      if (['timeout', 'odd'].includes(got.code)) who = { ...who, state: 'away', words: got.code === 'odd' ? 'UEX said something the helper does not understand' : 'UEX gave no answer', line: 'Try again later.', to: null };
      return share();
    }).finally(() => { asks = null; });
    return asks;
  }

  /** The number UEX itself has for a piece of gear. Null when it lists none by that name, or two. */
  function gearNumber(e) {
    const k = known();
    if (!k.numbers) {
      k.numbers = new Map();
      for (const { item_name: name, id_item: id } of ctx.m.raw.uexItemPrices ?? []) if (name && Number.isInteger(id)) { const key = norm(name); k.numbers.set(key, k.numbers.has(key) && k.numbers.get(key) !== id ? null : id); }
    }
    return k.numbers.get(e.key) ?? null;
  }
  const numberOf = (id) => { if (entry(id)?.kind === 'item') return gearNumber(entry(id)); const name = entry(id)?.name; const c = name && (ctx.m.raw.uexCommodities ?? []).find((x) => norm(x.name) === norm(name)); return Number.isInteger(c?.id) ? c.id : null; };
  let sends = null; // what is on its way
  let press = null;
  /** Sends every ticked price of every shop the player has picked. Only the button calls this. → { ok, sent, shops, words, line, to } */
  function sendSeen() {
    press ??= (async () => {
      stopAll(); // they go along with this one
      while (sends) await sends;
      heard = null;
      const { over, ...said } = await sendOut();
      return said;
    })().finally(() => { press = null; });
    return press;
  }
  /** Sends the ticked prices of the shops the player has picked, or only those that `may(visit, row)` lets go. → what sendSeen() says, and `over`: it is about the player, so the next shop needn't try. */
  function sendOut(may = () => true) {
    sends = (async () => {
      if (!vault.has) return { ok: false, sent: 0, shops: [], words: 'Set up sharing first.', line: null, to: 'key', over: true };
      if (!token.has) return { ok: false, sent: 0, shops: [], words: 'UEX wants a second code first, the access token.', line: 'Settings say how to get it.', to: 'key', over: true };
      let [sent, shops, trouble] = [0, [], null];
      for (const { id } of sights.get()) {
        const all = sights.visit(id);
        const v = all && { ...all, rows: all.rows.filter((r) => may(all, r)) };
        const mine = pictureFor(id);
        const how = { numberOf, version: ctx.m.catalog.versions.game, now: ctx.now() };
        const report = v && reportOf(v, { ...how, picture: mine && pictureOf(mine) });
        if (!report || !shopBy(v.shop, v.kind) || shopBy(v.shop, v.kind).raw) continue;
        const got = await ctx.web.share.submit(vault.get(), token.get(), report.body);
        if (got.ok) {
          const ids = Array.isArray(got.data?.ids_reports) ? got.data.ids_reports : null; // in the order of the prices. One that has none was not taken
          const through = report.keys.filter((_, i) => !ids || (ids[i] != null && !['', '0', 'null'].includes(String(ids[i]))));
          sights.sent(id, through);
          if (through.length) { sent += through.length; shops.push(ctx.shop.short(shopBy(v.shop, v.kind).place || shopBy(v.shop, v.kind).shop)); if (!reportOf(sights.visit(id), how)) dropPicture((x) => x.visit === id); } // what is left to send needs it once more
          if (through.length < report.keys.length) trouble ??= { words: `UEX left out ${report.keys.length - through.length} of these prices.`, line: 'They are still in the list. Look at them again before you send them.', to: null };
          continue;
        }
        trouble = problem(got);
        if (isToken(got)) who = noToken();
        if (trouble.maybe) sights.sent(id, report.keys, { maybe: true });
        if (!trouble.keep) break;
      }
      changed();
      const { words = null, line = null, to = null } = trouble ?? {};
      return { ok: !trouble && sent > 0, sent, shops, words: words ?? (sent ? null : 'There is nothing to send.'), line, to, over: !!trouble && !trouble.keep };
    })().finally(() => { sends = null; });
    return sends;
  }

  ctx.sights = {
    lay: layAll, beside, count: sights.count, forgetGame: () => sights.forgetGame(), hasPlace: () => sights.get().some((v) => v.where?.by === 'game'), hasKey: () => vault.has || token.has, lacksCode: () => there(vault, 'uex.key') !== there(token, 'uex-app.key'),
    files: () => ({ seen: [path.join(ctx.dir, 'seen.json'), ...pictures().map((p) => p.file)].filter((f) => fs.existsSync(f)), key: ['uex.key', 'uex-app.key'].map((name) => path.join(ctx.dir, name)).filter((f) => fs.existsSync(f)) }),
    clear() { stopAll(); heard = null; sights.clear(); layAll(); },
  };
  return {
    api: {
      seen, seenShops, setSeen, removeSeen, sendSeen, checkShare, forgetShare, setShareKey, setShareToken,
      setSeenShop(id, terminalId) { const done = (terminalId === null || shopsFor(sights.visit(id)?.kind).has(terminalId)) && sights.shop(id, terminalId); if (done) { heard = null; held.delete(id); plan(id); } return after(done); },
      /** Holds back what is about to go by itself, or, with true, lets it go after the wait. */
      waitSeen(id, on) { if (on === true) { held.delete(id); plan(id); } else { held.add(id); stop(id); } return after(true); },
      restoreSeen: (was) => { sights.restore(was); return after(true); },
      seenPicture(id) { const p = pictureFor(id); const jpg = p && pictureOf(p); return jpg ? { id: p.visit, at: p.at, jpg } : null; },
      removeSeenPicture(id) { held.add(id); stop(id); dropPicture((p) => p.visit === id); ctx.emit('book', null); return seen(); },
    },
    hover: { seeShop, takeShop, shopUsual, seeKiosk, takeKiosk, kioskUsual, kioskPicture, wantsPicture },
  };
};
module.exports.PAGE = PAGE;
