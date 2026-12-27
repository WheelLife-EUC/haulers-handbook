// Draws everything the panel over the game can show, in its real window, hidden, and says what is wrong with it. By hand:
//   npx electron test/electron/panels.cjs --data=<the data folder or a copy> --look=slim --pictures=<folder>
// Without --look it checks all looks side by side. Several of these can run at the same time. With --pictures it also draws one of each kind over a dark and a white scene.
// The data is only read, nothing is connected to, and nothing is shown.
'use strict';
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const say = (text) => fs.writeSync(1, `${text}\n`);
let over = false;
/** Ends the whole check, once. */
function quit(code, text) {
  if (over) return;
  over = true;
  if (text) say(text);
  app.exit(code);
}
// Without these two, Electron shows a box on the screen and waits for a click. They come before the helper's own files, which may be the broken ones.
for (const event of ['uncaughtException', 'unhandledRejection']) process.on(event, (err) => quit(1, `THE CHECK ITSELF FAILED: ${err?.stack ?? err}`));
const own = require('../temp.cjs')(); // gone again when this is through
app.setPath('userData', path.join(own, 'electron'));
app.disableHardwareAcceleration();
app.on('window-all-closed', () => {});

const ROOT = path.join(__dirname, '..', '..');
const { createService } = require('../../src/service');
const { createPanel } = require('../../src/hover/panel');
const { buildCatalog } = require('../../src/data/catalog');
const { applyUpdate } = require('../../src/data/update');

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const DATA = path.resolve(arg('data') ?? path.join(ROOT, 'data'));
const OUT = arg('pictures');
const NAMES = { slim: 'Slim strip', price: 'Price card', drawing: 'Card with a drawing' };
const looks = arg('look') ? [arg('look')] : Object.keys(NAMES);
const MOST = 400; // pixels, both ways
const LEAST = 13; // pixels, letters
const SIDE = 2; // windows for each look, side by side
const BATCH = 150;
const GIVE_UP = 170000;
const KEY = 'Ctrl + Alt + K';
const CALLED = { stays: 12000 };
const DAY = 86400000;
const now = Date.now();

// --- What there is to draw ---
/** All that the panel can come up with: everything in the catalog, and every job. */
function everything() {
  if (!fs.existsSync(path.join(DATA, 'cache'))) throw new Error(`There is no data in ${DATA}. Say where it is: --data=<folder>`);
  fs.cpSync(path.join(DATA, 'cache'), path.join(own, 'cache'), { recursive: true });
  const down = async () => { throw new Error('site is down'); };
  const net = Object.fromEntries(['wikiDetail', 'fetchCstonePage', 'fetchGuide', 'fetchStatus', 'pricePast', 'refresh'].map((k) => [k, down]));
  const service = createService({ dir: own, net });
  const saved = Object.fromEntries(fs.readdirSync(path.join(own, 'cache')).map((name) => [path.parse(name).name, JSON.parse(fs.readFileSync(path.join(own, 'cache', name), 'utf8')).data]));
  const { list, missions, events, older } = buildCatalog(applyUpdate(saved, saved.gameUpdate), now);
  const ids = new Set([...list.map((e) => e.id), ...[...missions, ...events, ...older].map((m) => `mission:${m.uuid}`)]);
  return [...ids].map(service.card).filter(Boolean);
}

/** Each job is a card and how to draw it. What has to stand on it is worked out in the page. */
function jobsOf(cards) {
  const closedAndOpened = (card, i) => [{ card, how: { hint: i % 2 ? KEY : null } }, { card: { ...card, ...CALLED }, how: {} }];
  const sold = cards.filter((c) => c.sell?.length);
  /** The place they are at: the best one, or another that pays as much or less, and some of them are full. */
  // The service never names a place they are at that pays more than the one it sends them to
  const at = (card, i) => ({ ...card, here: { ...(i % 3 ? card.sell.at(-1) : card.sell[0]), ...(i % 3 && { price: Math.min(...card.sell.map((o) => o.price)) - (i % 2), terminalId: -1 }), stockCode: i % 5 ? 3 : 7 } });
  const alike = (c) => (c.kind === 'item' ? c.line.split(',')[0] : c.kind);
  const near = cards.toSorted((a, b) => alike(a).localeCompare(alike(b)) || a.name.localeCompare(b.name)); // what lies side by side in a shop or an inventory
  const mixed = cards.map((_, i) => cards[(i * 7919) % cards.length]);
  const lists = [near, mixed].flatMap((all) => Array.from({ length: Math.floor(all.length / 7) }, (_, i) => ({ card: { kind: 'list', rows: all.slice(i * 7, i * 7 + (i % 4 ? 7 : 2 + (i % 6))), more: i % 3 ? 0 : 1 + (i % 9), ...CALLED }, how: {} })));
  const single = mixed.filter((_, i) => i % 6 === 0).map((c, i) => ({ card: { kind: 'list', rows: [c], more: i % 4 ? 0 : 3, ...CALLED }, how: {} }));

  const long = cards.filter((c) => c.kind === 'mission').map((c) => c.name).sort((a, b) => b.length - a.length);
  const notes = ['Hover panel on', 'Hover panel on. Rest the mouse on an item, or look straight at one.', `Hover panel off. Ctrl + Alt + Shift + F11 still shows it.`, 'Reading the page…', 'The step no longer comes up in the game',
    'The screen reader stopped and is starting again. Press the key once more in a moment.', 'No item, cargo or job name found. Look straight at one, or rest the mouse on it, and press the key again.', 'The helper is still getting its data. Try again in a moment.',
    ...long.slice(0, 40).map((name) => `Nothing is known about "${name}"`), ...long.slice(-20).map((name) => `Done: ${name}`), "ENOSPC: no space left on device, write 'C:\\Users\\Somebody\\Documents\\Hauler\'s Handbook\\data\\settings.json-12345.tmp'"];
  const timers = Array.from({ length: 30 }, (_, n) => Array.from({ length: n + 1 }, (_, i) => ({ text: long[(n * 31 + i * 7) % long.length].slice(0, 80), until: i % 5 === 4 ? null : now - (i % 3) * 7 * 3600000, late: i % 5 !== 4 && i % 3 > 0 })));
  const firms = [...new Set(cards.filter((c) => c.kind === 'mission' && c.line).map((c) => c.line))];
  const RANKS = ['Neutral', 'Junior Contractor, was Neutral', 'Member', '1,200 reputation, was 900', 'Senior Security Contractor, was Member'];
  const pages = Array.from({ length: 30 }, (_, n) => ({ ok: true, title: `${n + 1} ranks read`, lines: Array.from({ length: n + 1 }, (_, i) => `${firms[(n * 13 + i) % firms.length]}: ${RANKS[(n + i) % RANKS.length]}`), unsure: firms.slice(n, n + (n % 6)) }));
  pages.push(...long.slice(0, 20).map((name, i) => ({ ok: true, title: '3 finished jobs read', lines: long.slice(i, i + 3).map((x) => `Done: ${x}`), unsure: i % 2 ? [name] : [] })),
    { ok: true, title: 'Money read', lines: ['214,500 aUEC'], unsure: [] }, { ok: true, title: 'CrimeStat read', lines: ['CrimeStat 2'], unsure: [] }, { ok: true, title: 'Nothing new here', lines: ['Ranks read, all as the helper had it'], unsure: [] },
    { ok: false, title: "The game isn't open", lines: [], unsure: [] }, { ok: false, title: 'Nothing on this page could be read for sure', lines: ['The page is cut off at the edge of the screen. Scroll until all of it is in view.', 'The text is too small to read. A larger window helps.'], unsure: firms.slice(0, 7) });
  return {
    'cards, closed and opened': cards.flatMap(closedAndOpened), 'cards of what they can sell where they are': sold.map(at).flatMap(closedAndOpened), lists, 'lists of one': single,
    'notes, timers and pages': [...notes.map((name) => ({ kind: 'note', name })), ...timers.map((all) => ({ kind: 'timer', timers: all })), ...pages.map((page) => ({ kind: 'page', ...page }))].map((card) => ({ card, how: {} })),
  };
}

// --- In the page ---
/** Draws all of `jobs` and looks at each. Hands back how many were drawn, how large they were and what is wrong with them. */
async function lookAt({ look, jobs, MOST, LEAST, now }) {
  const [{ LOOKS }, { num, when }, { howOld }] = await Promise.all([import('./looks/index.mjs'), import('./lib/format.mjs'), import('./parts/say.mjs')]);
  const root = document.getElementById('card');
  const seen = { drawn: 0, wide: 0, high: 0, letters: 99, faults: [] };
  const shape = (el, part) => { const s = getComputedStyle(el, part); return s.getPropertyValue('corner-bottom-right-shape') === 'bevel' ? parseFloat(s.borderBottomRightRadius) || 0 : 0; };
  const flat = (text) => text.replace(/\s+/g, ' ').trim();
  const NUMBER = /\d[\d,]*(?:\.\d+)?/g;
  /** Every number that a card gives, the way the program writes it, and those that come from its dates. */
  function given(card) {
    const all = new Set();
    const put = (text) => { for (const n of String(text).match(NUMBER) ?? []) all.add(n.replace(/,$/, '')); };
    const walk = (x, key) => {
      if (typeof x === 'number') for (const n of [x, Math.abs(x), Math.round(x)]) put(num(n));
      if (typeof x === 'number' && /At$|until/.test(key)) for (const text of [howOld(x, 'ago', now), when(x, now)]) put(text);
      if (typeof x === 'string') put(x);
      if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, k);
    };
    walk(card);
    if (card.offers) put(new Set(card.offers.filter((o) => !o.old).map((o) => o.place ?? o.shop)).size); // "Best of 4 places"
    return all;
  }
  /** What to look for on the map: "ARC-L4" of "ARC-L4 Faint Glen Station, ArcCorp", because the rest of a long name may go. Where no place is known it is the shop. */
  const spotOf = (o) => { const [name] = flat(o.place ?? String(o.shop ?? '').split(/\s*-\s+/)[0]).split(', '); return /^[A-Z]{3}-L\d/.exec(name)?.[0] ?? name.replace(/ (Station|Research Outpost)$/, ''); };
  /** Another star system. A flight there is long, and the color of its mark says nothing to most. */
  const farOf = (o) => o.system !== 'Stanton' && o.system;
  /** What a briefing asks the player to bring. Whoever takes the job without it stands there with crates they can not lift. */
  const toBring = (tips) => tips.flatMap((text) => [/(handheld|heavy-duty) tractor beam/.test(text) && /tractor beam/i, /(\d+ SCU)(?: \w+)? container/.exec(text)?.[1]]);
  /** What has to stand on a card of one thing, whatever it looks like. */
  function needs(card, opened) {
    const all = [card.name, card.illegal && /illegal/i];
    if (card.kind === 'mission') return [...all, ...(card.pay?.match(NUMBER) ?? []), ...(opened ? toBring(card.tips) : [])];
    const best = card.kind === 'ship' ? card.buy : card.sell[0];
    if (best) all.push(num(best.price), 'aUEC', ...(card.here?.terminalId === best.terminalId || card.here?.price >= best.price ? [/here/i] : [spotOf(best), farOf(best)]), card.kind === 'commodity' && /per SCU/);
    else all.push(card.kind === 'ship' ? /No shop/ : /No sell reports/i);
    if (card.here) all.push(/here/i, num(card.here.price));
    if (opened) all.push(card.buy && num(card.buy.price), card.rent && num(card.rent.price), ...(card.risks ?? []).slice(0, 1));
    return all;
  }
  for (const { card, how } of jobs) {
    const fault = (what, more = '') => seen.faults.push([what, `${card.kind} ${card.name ?? card.title ?? (card.rows ?? card.timers).map((x) => x.name ?? x.text).join(' / ').slice(0, 90)}${card.stays && card.id ? ', opened' : ''}${more && `: ${String(more).slice(0, 160)}`}`]);
    try { LOOKS[look].draw(root, card, { ...how, now, still: true }); } catch (err) { fault('it can not be drawn', err.stack.split('\n').slice(0, 2).join(' ')); continue; }
    seen.drawn++;
    const box = root.getBoundingClientRect();
    seen.wide = Math.max(seen.wide, box.right);
    seen.high = Math.max(seen.high, box.bottom);
    if (Math.max(box.right, box.bottom) > MOST + 0.01) fault('it is too large', `${box.right.toFixed(1)} x ${box.bottom.toFixed(1)}`);
    if (box.right < 60 || box.bottom < 20) fault('nothing is there', `${box.right.toFixed(1)} x ${box.bottom.toFixed(1)}`);

    // Where every piece of text stands. \`ink\` is where its letters are: a line is higher than they are.
    const corner = Math.max(shape(root), shape(root, '::before'));
    const [all, spots] = [[], []];
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const { data, parentElement: el } = walk.currentNode;
      if (!data.trim() || el.closest('svg')) continue;
      const range = document.createRange();
      range.selectNodeContents(walk.currentNode);
      const lines = [...range.getClientRects()].filter((r) => r.width > 0.5);
      if (!lines.length) continue;
      all.push(data);
      const size = parseFloat(getComputedStyle(el).fontSize);
      seen.letters = Math.min(seen.letters, size);
      if (size < LEAST - 0.01) fault('letters are too small', `${size} px in "${data}"`);
      for (const r of lines) {
        const ink = { left: r.left, right: r.right, top: r.top + r.height * 0.24, bottom: r.bottom - r.height * 0.2, data, el };
        spots.push(ink);
        if (ink.left < box.left || ink.right > box.right || ink.top < box.top || ink.bottom > box.bottom) fault('text runs out of the card', data);
        else if (ink.right + ink.bottom > box.right + box.bottom - corner) fault('text lies in the cut corner', data);
        for (let p = el; p !== root; p = p.parentElement) {
          const { overflowX, overflowY } = getComputedStyle(p);
          if (overflowX === 'visible' && overflowY === 'visible') continue;
          const part = p.getBoundingClientRect();
          if (ink.right > part.right + 0.5 || ink.left < part.left - 0.5 || ink.bottom > part.bottom + 0.5) { fault('text is cut off', data); break; }
        }
      }
    }
    for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1)) if (a.el !== b.el && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.5) fault('text lies over other text', `"${a.data}" and "${b.data}"`);

    const text = flat(all.join(' '));
    const [strange] = text.match(/\bundefined\b|\bNaN\b|\bnull\b|\[object |\bInfinity\b|Invalid Date/) ?? [];
    if (strange && !JSON.stringify(card.name ?? card.rows ?? card.title ?? card.timers).includes(strange)) fault('it says something strange', `${strange} in "${text}"`);
    const known = given(card);
    const count = Number(/\band (\d+) more\b/.exec(text)?.[1] ?? 0);
    const about = (what) => (typeof what === 'string' ? text.includes(flat(what)) : what.test(text));
    if (card.rows) {
      const left = card.rows.filter((c) => !text.includes(flat(c.name)));
      const twins = card.rows.filter((c) => card.rows.some((x) => x !== c && flat(x.name).includes(flat(c.name)))).length; // jobs often share a title, and then nobody can tell which of them was left out
      if (count < left.length + card.more || count > left.length + card.more + twins) fault('it does not count what it left out', `${left.length} and ${card.more} are not there, and it says ${count}`);
      if (card.rows.length === 1 && !/not where you point/i.test(text)) fault('it does not say that this is not what the mouse is on', text);
      for (const c of card.rows.filter((c) => !left.includes(c) && c.kind !== 'mission')) {
        const best = c.sell?.[0] ?? c.buy;
        const lost = [best && num(best.price), best && spotOf(best), best && farOf(best), !c.sell?.length && c.kind !== 'ship' && /No sell reports/i].filter((what) => what && !about(what));
        if (lost.length) fault('a row lacks what counts', `${c.name}: ${lost.join(', ')}`);
      }
    } else if (card.timers) {
      const left = card.timers.filter((t) => !text.includes(flat(t.text))).length;
      if (count < left) fault('it does not count what it left out', `${left} are not there, and it says ${count}`);
    } else if (card.kind === 'note' || card.kind === 'page') {
      const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
      const lost = (card.name ?? card.title).toLowerCase().match(/[\p{L}\p{N}]+/gu).filter((word) => !words.includes(word));
      if (lost.length) fault('words are missing', lost.join(' '));
      const left = (card.lines ?? []).filter((line) => !line.toLowerCase().split(': ').every((part) => text.toLowerCase().includes(flat(part))));
      if (count < left.length) fault('it does not count what it left out', `it says ${count}, and these are not there: ${left.join(' / ')}`);
    } else {
      const lost = needs(card, !!card.stays).filter((what) => what && !about(what));
      if (lost.length) fault('it lacks what counts', `${lost.join(', ')} in "${text}"`);
    }
    for (const n of text.replace(/\band \d+ more\b/g, '').match(NUMBER) ?? []) if (!known.has(n.replace(/,$/, '')) && !(how.hint && how.hint.includes(n))) fault('a number comes from nowhere', `${n} in "${text}"`);
  }
  root.replaceChildren();
  return seen;
}

const WIDTHS = ['75%', '87.5%', '100%']; // that Bahnschrift has
/** How wide a few of its letters come out at each of these. */
async function letters(WIDTHS) {
  const root = document.getElementById('card');
  const probe = document.createElement('span');
  probe.textContent = 'Shubin Mining Facility 9,900';
  Object.assign(probe.style, { position: 'absolute', whiteSpace: 'nowrap', fontFamily: getComputedStyle(root).fontFamily, fontSize: '40px' });
  root.append(probe);
  const widths = WIDTHS.map((stretch) => { probe.style.fontStretch = stretch; return Math.round(probe.getBoundingClientRect().width); });
  probe.remove();
  return widths;
}

// --- One look ---
/** A window of the panel as the program makes it, only that it is never shown. */
async function open(look, errors, hint = null) {
  const panel = createPanel({ preload: path.join(ROOT, 'src', 'preload.js'), quiet: true, look: () => look, hint: () => hint });
  const loaded = panel.open();
  const win = panel.window();
  win.webContents.on('console-message', (e) => { if (e.level === 'error') errors.add(e.message); });
  win.webContents.session.webRequest.onBeforeRequest(({ url }, answer) => answer({ cancel: !url.startsWith('file:') && !url.startsWith('devtools:') }));
  await loaded;
  return { panel, win, ask: (fn, given) => win.webContents.executeJavaScript(`(${fn})(${JSON.stringify(given ?? null)})`) };
}

/** Bahnschrift comes with Windows. Whether the page may use it, and in all its widths, only the page can tell. */
async function fontsOf({ win, ask }) {
  const cdp = win.webContents.debugger;
  cdp.attach('1.3');
  for (const domain of ['DOM', 'CSS']) await cdp.sendCommand(`${domain}.enable`);
  const { root } = await cdp.sendCommand('DOM.getDocument', { depth: 0 });
  const { nodeIds } = await cdp.sendCommand('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '#card *' });
  const used = {};
  for (const nodeId of nodeIds) for (const { familyName, glyphCount } of (await cdp.sendCommand('CSS.getPlatformFontsForNode', { nodeId })).fonts) used[familyName] = (used[familyName] ?? 0) + glyphCount;
  cdp.detach();
  return { used, widths: await ask(letters, WIDTHS) };
}

const CONTRAST = 4.5; // letters against what is behind them, whatever the game shows
/** Draws a card over one color, with letters that can not be seen, and says where they stand and what color they have. */
async function bare({ look, card, scene, hint }) {
  document.documentElement.style.background = scene;
  const root = document.getElementById('card');
  (await import('./looks/index.mjs')).LOOKS[look].draw(root, card, { hint, still: true });
  for (const moving of document.getAnimations()) moving.finish(); // the card before this one may still be coming up
  const paint = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const spots = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const { data, parentElement: el } = walk.currentNode;
    if (!data.trim() || el.closest('svg')) continue;
    paint.clearRect(0, 0, 1, 1);
    paint.fillStyle = getComputedStyle(el).color;
    paint.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data;
    let solid = a / 255;
    for (let p = el; p; p = p.parentElement) solid *= Number(getComputedStyle(p).opacity);
    const range = document.createRange();
    range.selectNodeContents(walk.currentNode);
    for (const box of range.getClientRects()) if (box.width > 0.5) spots.push({ data, color: [r, g, b], solid, left: box.left, right: box.right, top: box.top + box.height * 0.24, bottom: box.bottom - box.height * 0.2 });
  }
  for (const el of root.querySelectorAll('*')) el.style.webkitTextFillColor = 'transparent';
  root.style.webkitTextFillColor = 'transparent';
  const { right, bottom } = root.getBoundingClientRect();
  return { spots, width: Math.ceil(right), height: Math.ceil(bottom) };
}
/** How well the letters stand out from what is behind them, over the brightest and the darkest scene there can be. Hands back the weakest and complains about all below the limit. */
async function contrast(look, { win, ask }, samples, add) {
  const light = (c) => { const [r, g, b] = c.map((x) => (x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  let least = 99;
  for (const [name, card] of Object.entries(samples)) for (const scene of ['white', 'black']) {
    const { spots, ...size } = await ask(bare, { look, card, scene, hint: KEY });
    win.setBounds({ x: 0, y: 0, ...size });
    await new Promise((r) => setTimeout(r, 80));
    const picture = await win.webContents.capturePage();
    const [bits, { width, height }] = [picture.toBitmap(), picture.getSize()];
    const scale = width / size.width;
    for (const { data, color, solid, left, right, top, bottom } of spots) {
      const all = [];
      for (let y = Math.floor(top * scale); y < Math.min(height, bottom * scale); y++) for (let x = Math.floor(left * scale); x < Math.min(width, right * scale); x += 2) {
        const i = (y * width + x) * 4;
        const ground = [bits[i + 2], bits[i + 1], bits[i]];
        const [a, b] = [light(color.map((c, k) => c * solid + ground[k] * (1 - solid))), light(ground)];
        all.push((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
      }
      const found = all.sort((a, b) => a - b)[Math.floor(all.length / 10)] ?? 99; // a line that crosses the letters is not their ground
      least = Math.min(least, found);
      if (found < CONTRAST) add('letters are hard to read', `${name} over ${scene}: "${data}" has ${found.toFixed(1)} to 1`);
    }
  }
  return least;
}

async function check(look, kinds, samples) {
  const errors = new Set();
  const start = Date.now();
  const wrong = new Map();
  const add = (what, example) => { if (!wrong.has(what)) wrong.set(what, []); wrong.get(what).push(example); };

  // As the program does it: the cards arrive in the page, and the window gets the size it answers.
  const real = await open(look, errors, KEY);
  const seats = [];
  for (const [name, card] of Object.entries(samples)) {
    await real.panel.show(card, { x: 300, y: 300 }, null, { corner: 'top-left', display: null, step: null, ...(card.stays ? {} : { stays: 1000 }) });
    const { width, height } = real.win.getBounds();
    const box = await real.ask(() => { const { right, bottom } = document.getElementById('card').getBoundingClientRect(); return [Math.ceil(right), Math.ceil(bottom), document.getElementById('look').sheet?.href.split('/').at(-1), window.innerWidth, window.innerHeight]; });
    if (Math.abs(width - box[0]) > 1 || Math.abs(height - box[1]) > 1) add('the window is not as large as the card', `${name}: ${width} x ${height} for ${box[0]} x ${box[1]}`);
    if (box[2] !== `${look}.css`) add('it wears another look', `${name}: ${box[2]}`);
    seats.push(`${width} x ${height}`);
    if (name === 'cargo opened') {
      const { used, widths } = await fontsOf(real);
      const wide = `the same words are ${widths.join(', ')} px wide at ${WIDTHS.join(', ')}`;
      say(`${NAMES[look]}: letters ${Object.entries(used).map(([font, n]) => `${font} (${n})`).join(', ')}, ${wide}`);
      if (Object.keys(used).some((font) => font !== 'Bahnschrift')) add('other letters than Bahnschrift', JSON.stringify(used));
      const css = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'looks', `${look}.css`), 'utf8');
      for (const [i, width] of WIDTHS.slice(0, 2).entries()) if (new RegExp(`font-stretch: *${width.replace('.', '\\.')} *[;}]`).test(css) && widths[i] > widths[i + 1] * 0.97) add('it asks for narrow letters and does not get them', `${width}: ${wide}`);
    }
  }
  const least = await contrast(look, real, samples, add);
  if (OUT) await pictures(look, real, samples);

  const said = [];
  const total = { drawn: 0, wide: 0, high: 0, letters: 99 };
  const pages = [await open(look, errors), ...await Promise.all(Array.from({ length: SIDE - 1 }, () => open(look, errors)))];
  for (const page of pages) await page.panel.show(samples['cargo closed'], { x: 300, y: 300 }); // puts on the look, and waits for it
  for (const [name, jobs] of Object.entries(kinds)) {
    const work = Array.from({ length: Math.ceil(jobs.length / BATCH) }, (_, i) => jobs.slice(i * BATCH, (i + 1) * BATCH));
    let drawn = 0;
    await Promise.all(pages.map(async ({ ask }) => {
      while (work.length) {
        const got = await ask(lookAt, { look, jobs: work.shift(), MOST, LEAST, now });
        drawn += got.drawn;
        for (const [what, example] of got.faults) add(what, example);
        Object.assign(total, { wide: Math.max(total.wide, got.wide), high: Math.max(total.high, got.high), letters: Math.min(total.letters, got.letters) });
      }
    }));
    total.drawn += drawn;
    said.push(`${drawn.toLocaleString('en-US')} drawings of ${name}`);
  }
  for (const message of errors) add('the page complains', message);
  for (const { win } of [real, ...pages]) win.destroy();
  say(`\n${NAMES[look]}: ${total.drawn.toLocaleString('en-US')} drawn in ${Math.round((Date.now() - start) / 1000)} s\n  ${said.join('\n  ')}\n  widest ${total.wide} px, highest ${total.high} px, smallest letters ${total.letters} px, weakest contrast ${least.toFixed(1)} to 1. As windows: ${[...new Set(seats)].join(', ')}`);
  if (!wrong.size) say('  Nothing is wrong.');
  for (const [what, all] of wrong) {
    const different = [...new Set(all)];
    say(`  WRONG, ${what}: ${different.length}`);
    for (const example of different.slice(0, 8)) say(`    ${example}`);
  }
  return !wrong.size;
}

/** One of each kind that the data has, and the kinds that no data is needed for. */
function samplesOf(cards) {
  const [cargo, gear, ships, work] = ['commodity', 'item', 'ship', 'mission'].map((kind) => cards.filter((c) => c.kind === kind));
  const agricium = cargo.find((c) => c.name === 'Agricium' && c.sell.length) ?? cargo.find((c) => c.sell.length);
  const known = cards.filter((c) => c.sell?.length || c.buy);
  const some = {
    'cargo closed': agricium, 'cargo opened': { ...agricium, ...CALLED }, 'cargo right here': { ...agricium, here: agricium.sell[0] }, 'cargo that pays less here': { ...agricium, here: { ...agricium.sell.at(-1), terminalId: -1 }, ...CALLED },
    'illegal cargo': cargo.find((c) => c.illegal && c.sell.length), 'gear somebody buys': gear.find((c) => c.sell.length), 'gear nobody buys': { ...gear.find((c) => !c.sell.length && c.buy), ...CALLED }, 'a ship': { ...ships.find((c) => c.rent), ...CALLED }, 'a ship no shop sells': ships.find((c) => !c.buy),
    'a job': { ...work.find((c) => c.can === 'yes'), ...CALLED }, 'a job for later': { ...work.find((c) => c.can === 'no'), ...CALLED }, 'an illegal job': work.find((c) => c.illegal),
    'a list': { kind: 'list', rows: known.filter((_, i) => i % Math.ceil(known.length / 7) === 0).slice(0, 7), more: 4, ...CALLED }, 'a list of one': { kind: 'list', rows: [agricium], more: 0, ...CALLED },
    'a note': { kind: 'note', name: 'Hover panel on. Rest the mouse on an item, or look straight at one.' }, 'a timer': { kind: 'timer', timers: [{ text: 'Refinery order', until: now, late: false }, { text: 'Ship claim', until: now - DAY / 8, late: true }] },
    'a page': { kind: 'page', ok: true, title: '2 ranks read', lines: ['Covalex, hauling: Member, was Junior', 'Red Wind, hauling: 1,200 reputation, was 900'], unsure: ['Ling Family'] },
  };
  return Object.fromEntries(Object.entries(some).filter(([, card]) => card?.kind));
}
async function pictures(look, { win, ask }, samples) {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [ground, color] of [['dark', '#0a0f14'], ['white', '#fff']]) for (const [name, card] of Object.entries(samples)) {
    const size = await ask(async ({ look, card, color, hint }) => {
      document.documentElement.style.background = color;
      const root = document.getElementById('card');
      root.removeAttribute('style'); // its letters can not be seen since the contrast was measured
      (await import('./looks/index.mjs')).LOOKS[look].draw(root, card, { hint, still: true });
      const { right, bottom } = root.getBoundingClientRect();
      return { width: Math.ceil(right), height: Math.ceil(bottom) };
    }, { look, card, color, hint: KEY });
    win.setBounds({ x: 0, y: 0, ...size });
    await new Promise((r) => setTimeout(r, 120));
    fs.writeFileSync(path.join(OUT, `${look} ${ground} ${name}.png`), (await win.webContents.capturePage()).toPNG());
  }
}

app.whenReady().then(async () => {
  const unknown = looks.find((name) => !NAMES[name]);
  if (unknown) return quit(1, `NO LOOK IS CALLED ${unknown}. There are: ${Object.keys(NAMES).join(', ')}`);
  const cards = everything();
  const [kinds, samples] = [jobsOf(cards), samplesOf(cards)];
  const fine = await Promise.all(looks.map((look) => check(look, kinds, samples)));
  quit(fine.every(Boolean) ? 0 : 1);
});
setTimeout(() => quit(1, `GAVE UP after ${GIVE_UP / 1000} seconds`), GIVE_UP);
