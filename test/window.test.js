'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { pickBounds, settle, least, fits, lettersOn, sizes, grown, overlay, SIZES } = require('../src/window');
const { createBackdrop } = require('../src/backdrop');
const { connect, UI } = require('../src/bridge');
const { okLink } = require('../src/links');
const main = { id: 1, workArea: { x: 0, y: 0, width: 2560, height: 1400 } };
const side = { id: 2, workArea: { x: -2560, y: 357, width: 2560, height: 1400 } };
const inside = (b, d) => b.x >= d.workArea.x && b.y >= d.workArea.y && b.x + b.width <= d.workArea.x + d.workArea.width && b.y + b.height <= d.workArea.y + d.workArea.height;

test('the first time, the window opens on the second screen so the game keeps the first', () => {
  assert.ok(inside(pickBounds(null, [main, side], 1), side));
});
test('with one screen it opens there, and never larger than the screen', () => {
  assert.ok(inside(pickBounds(null, [main], 1), main));
  const small = { id: 1, workArea: { x: 0, y: 0, width: 1100, height: 700 } };
  assert.ok(inside(pickBounds(null, [small], 1), small));
});
test('it comes back where it was', () => {
  const saved = { x: 100, y: 100, width: 1200, height: 800 };
  assert.deepEqual(pickBounds(saved, [main, side], 1), saved);
});
test('a place on a screen that is gone is forgotten', () => {
  assert.ok(inside(pickBounds({ x: -2400, y: 400, width: 1200, height: 800 }, [main], 1), main));
  assert.ok(inside(pickBounds({ x: 2550, y: 1390, width: 1200, height: 800 }, [main], 1), main), 'a sliver in the corner is as good as gone');
});
test('a window whose title bar is above every screen is forgotten, since nobody could take hold of it', () => {
  assert.ok(inside(pickBounds({ x: -3724, y: 400, width: 1292, height: 800 }, [main, side], 1), main) || inside(pickBounds({ x: -3724, y: 400, width: 1292, height: 800 }, [main, side], 1), side), 'only the buttons of Windows are left of it, and those move nothing');
  assert.ok(inside(pickBounds({ x: 300, y: -900, width: 1200, height: 1100 }, [main], 1), main));
});
test('the size stays the same start after start, though a scaled screen rounds it up', () => {
  /** Rounds the way Windows does: to whole pixels on the screen, always outward. */
  const windowAt = (scale) => {
    let px = null;
    const side = (from, size) => Math.ceil((from + size) * scale - 1e-9) - Math.floor(from * scale + 1e-9);
    const back = (size) => Math.ceil(size / scale - 1e-9);
    return { setBounds: (b) => { px = { x: b.x, y: b.y, w: side(b.x, b.width), h: side(b.y, b.height) }; }, getBounds: () => ({ x: px.x, y: px.y, width: back(px.w), height: back(px.h) }) };
  };
  for (const scale of [1, 1.1, 1.25, 1.5, 1.75, 2, 2.25, 3]) for (const [x, y, width, height] of [[-1990, 583, 1420, 940], [101, 103, 1201, 801], [-2401, 401, 1203, 807], [7, 0, 860, 561]]) {
    let saved = { x, y, width, height };
    for (let start = 0; start < 20; start++) { const win = windowAt(scale); settle(win, saved); saved = win.getBounds(); }
    assert.ok(Math.abs(saved.width - width) <= 1 && Math.abs(saved.height - height) <= 1, `${scale}: ${width}x${height} became ${saved.width}x${saved.height}`);
  }
});

/** A screen as Electron describes it: its size in units, and how much larger Windows makes everything on it. */
const seen = (width, height, scaleFactor) => ({ id: 1, scaleFactor, size: { width, height }, workArea: { x: 0, y: 0, width, height: height - 48 } });

test('letters: they start as Windows makes them, a little larger where Windows makes nothing larger on a wide screen', () => {
  assert.equal(lettersOn(0, seen(2560, 1440, 1.5)), 1, 'a 4K screen at 150 %');
  assert.equal(lettersOn(0, seen(1920, 1080, 1)), 1);
  assert.equal(lettersOn(0, seen(2560, 1440, 1)), 1.25, 'nobody told Windows to make it larger, and the letters are very small');
  assert.equal(lettersOn(0, seen(3840, 2160, 1)), 1.25);
});
test('letters: what the player chose counts, as long as the smallest window still has room on the screen', () => {
  for (const size of SIZES) assert.equal(lettersOn(size, seen(2560, 1440, 1.5)), size);
  assert.equal(lettersOn(1, seen(2560, 1440, 1)), 1, 'also where it would start larger');
  const small = seen(1280, 720, 1.5); // 1280 x 672 are free
  assert.deepEqual(SIZES.map((s) => fits(s, small)), [true, false, false]);
  for (const size of SIZES) assert.equal(lettersOn(size, small), 1);
  assert.equal(lettersOn(1.5, seen(1366, 768, 1)), 1.25);
  assert.deepEqual(sizes(seen(2560, 1440, 1.5)), SIZES.map((size) => ({ size, off: null }))); assert.deepEqual(sizes(small).map((x) => x.off), [null, 'Needs a window 700 high', 'Needs a window 1290 wide'], 'what this screen cannot hold says what it needs');
  assert.equal(lettersOn(1.5, seen(800, 600, 1)), 1, 'never smaller than 100 %, whatever the screen is');
});
test('letters: the window grows with them where it stands and never leaves its screen', () => {
  const screen = seen(2560, 1440, 1.5);
  const small = { x: 1500, y: 700, width: 900, height: 600 };
  assert.equal(grown(small, 1, screen), small, 'nothing to do, so nothing moves');
  for (const size of [1.25, 1.5]) {
    const next = grown(small, size, screen);
    assert.ok(next.width >= least(size).width && next.height >= least(size).height && inside(next, screen), JSON.stringify(next));
  }
  const corner = grown({ x: 1700, y: 832, width: 860, height: 560 }, 1.5, screen);
  assert.deepEqual([corner.x + corner.width, corner.y + corner.height], [2560, 1392], 'from the corner it grows to the left and up');
  const large = { x: 40, y: 40, width: 2000, height: 1200 };
  assert.equal(grown(large, 1.5, screen), large, 'a window that is large enough stays as it is');
});
test('the three buttons of Windows are as high as the bar, at every size of the letters', () => {
  const css = fs.readFileSync(path.join(UI, 'theme.css'), 'utf8');
  const [, high] = css.match(/--top: (\d+)px/); const [, low] = css.match(/@media \(height < 700px\) \{ :root \{ --top: (\d+)px/);
  for (const size of SIZES) {
    assert.equal(overlay(size, 940 * size).height, high * size, String(size));
    assert.equal(overlay(size, 620 * size).height, low * size, String(size));
  }
  const { color, symbolColor } = overlay(1, 900);
  assert.ok(css.includes(`--bar: ${color};`) && css.includes(`--blue: ${symbolColor};`), 'in the colors of the bar');
});

/** A folder of data with a stand-in for the pictures of Electron. What a "photo" holds is its own text, so that one sees which it is. */
function gallery(t, { choose = [], size = { width: 4000, height: 2000 } } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'helper-backdrop-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const from = path.join(dir, 'from'); fs.mkdirSync(from); const world = { dir, name: '', asked: 0, now: 1798099373644, made: [] };
  const picture = (text, wide) => ({ isEmpty: () => !text.startsWith('photo'), getSize: () => ({ ...size, width: wide }), resize: ({ width }) => { world.made.push(width); return picture(text, width); }, toJPEG: () => Buffer.from(text) });
  world.photo = (name, text) => { const file = path.join(from, name); fs.writeFileSync(file, text); return file; };
  world.start = (more = {}) => createBackdrop({ ...more, dir, choose: async () => { world.asked++; return choose.shift() ?? null; }, read: (file) => picture(fs.readFileSync(file, 'utf8'), size.width), get: () => world.name, set: (name) => { world.name = name; }, now: () => world.now++ });
  world.files = () => fs.readdirSync(dir).filter((f) => f !== 'from').sort();
  return Object.assign(world, { choose });
}
test('own picture: one copy of it stands in the data folder, no wider than a screen, and its name tells it', async (t) => {
  const w = gallery(t); const backdrop = w.start();
  assert.equal(await backdrop(), null, 'none at first');
  w.choose.push(w.photo('Meine Flotte (2) \u00e4.png', 'photo one'));
  const { name, bytes } = await backdrop({ pick: true });
  assert.deepEqual([name, bytes.toString(), w.made], ['Meine Flotte 2 a', 'photo one', [2560]]);
  assert.deepEqual(w.files(), [w.name]);
  assert.match(w.name, /^backdrop_[0-9a-z]+_Meine-Flotte-2-a\.jpg$/);
  assert.equal((await w.start()()).name, 'Meine Flotte 2 a', 'and it is there after the next start');
});
test('own picture: another one takes its place, and only that one stays', async (t) => {
  const w = gallery(t, { size: { width: 1200, height: 800 } }); const backdrop = w.start();
  w.choose.push(w.photo('a.png', 'photo a'), w.photo('b.jpg', 'photo b'));
  await backdrop({ pick: true }); const { name } = await backdrop({ pick: true });
  assert.deepEqual([name, w.files().length, w.made], ['b', 1, []], 'a small picture is not made larger');
  assert.equal((await backdrop({ pick: true }))?.name ?? null, null, 'nothing was chosen');
  assert.equal((await backdrop()).name, 'b', 'so nothing changes');
});
test('own picture: removed it can come back until the program ends', async (t) => {
  const w = gallery(t); const backdrop = w.start(); w.choose.push(w.photo('a.png', 'photo a')); await backdrop({ pick: true });
  assert.equal(await backdrop({ remove: true }), null); assert.equal(w.name, '');
  assert.equal(await backdrop({ remove: true }), null, 'twice does no harm');
  assert.equal((await backdrop({ undo: true })).name, 'a');
  await backdrop({ remove: true }); w.start(); // the next start clears what nobody wants any more
  for (let i = 0; i < 40 && w.files().length; i++) await new Promise((r) => setTimeout(r, 25));
  assert.deepEqual(w.files(), []);
});
test('own picture: at a start that cannot tell what is wanted no picture is deleted', async (t) => {
  const w = gallery(t); const backdrop = w.start(); w.choose.push(w.photo('a.png', 'photo a')); await backdrop({ pick: true }); const mine = w.name; const file = path.join(w.dir, 'settings.json'); const later = () => new Promise((r) => setTimeout(r, 200)); w.name = ''; // the defaults
  fs.mkdirSync(file); w.start(); await later(); assert.deepEqual(w.files(), [mine, 'settings.json'], 'the settings are there and cannot be read'); fs.rmdirSync(file);
  fs.writeFileSync(file, JSON.stringify({ background: mine })); w.start(); await later(); assert.ok(w.files().includes(mine), 'another program held them at the start and lets them go now'); fs.rmSync(file);
  w.start({ sure: false }); await later(); assert.deepEqual(w.files(), [mine], 'they were damaged');
  fs.mkdirSync(path.join(w.dir, 'deleted')); const old = path.join(w.dir, 'deleted', 'settings-1798099373644.json'); fs.writeFileSync(old, JSON.stringify({ background: mine })); w.start(); await later(); assert.ok(w.files().includes(mine), 'deleted settings can be put back, and the picture with them');
  fs.rmSync(old); w.start(); for (let i = 0; i < 40 && w.files().includes(mine); i++) await later(); assert.ok(!w.files().includes(mine), 'and once nobody can want it any more it goes');
});
test('own picture: what is no picture, too large or gone changes nothing, and other files are left alone', async (t) => {
  const w = gallery(t); fs.writeFileSync(path.join(w.dir, 'book.json'), '{}'); const backdrop = w.start();
  w.choose.push(w.photo('a.png', 'photo a')); await backdrop({ pick: true }); const before = w.name;
  w.choose.push(w.photo('notes.png', 'only text'), path.join(w.dir, 'nowhere.png'));
  await assert.rejects(backdrop({ pick: true }), /can't be read as a picture/); await assert.rejects(backdrop({ pick: true }), /can't be read as a picture/);
  assert.deepEqual([w.name, (await backdrop()).name], [before, 'a']);
  fs.rmSync(path.join(w.dir, before)); assert.equal(await backdrop(), null, 'somebody took it out of the folder');
  w.name = 'book.json'; await backdrop({ remove: true }); w.choose.push(w.photo('c.png', 'photo c')); await backdrop({ pick: true });
  assert.ok(w.files().includes('book.json'), 'a wrong name in the settings deletes nothing of the player');
});

test('the bridge answers our own pages and nobody else', async () => {
  let handler;
  connect({ handle: (_, fn) => { handler = fn; } }, { twice: (n) => n * 2 });
  const from = (url) => handler({ senderFrame: url == null ? null : { url } }, 'twice', [4]);
  const page = pathToFileURL(path.join(UI, 'index.html')).href;
  assert.equal(await from(page), 8);
  assert.equal(await from(`${page}?a=1#b`), 8);
  assert.equal(await from(page.replace(/^file:\/\/\/(\w)/, (_, d) => `file:///${d.toLowerCase()}`)), 8, 'the browser and Windows may write the drive letter differently');
  for (const url of [pathToFileURL(path.join(UI, '..', 'main.js')).href, `${pathToFileURL(UI).href}-other/index.html`, `${pathToFileURL(UI).href}/%2e%2e/%2e%2e/evil.html`, 'https://starcitizen.tools/', 'data:text/html,hi', 'about:blank', '', null]) await assert.rejects(from(url), /own pages/, String(url));
});
test('the bridge calls only the functions it was given', async () => {
  let handler;
  connect({ handle: (_, fn) => { handler = fn; } }, { twice: (n) => n * 2 });
  const event = { senderFrame: { url: pathToFileURL(path.join(UI, 'index.html')).href } };
  for (const name of ['nothing', 'constructor', '__proto__', 'toString', null]) await assert.rejects(handler(event, name, []), /no function/, String(name));
  assert.ok(Number.isNaN(await handler(event, 'twice', 'not a list')));
});

test('only https links to the sites the helper uses may open', () => {
  for (const url of ['https://starcitizen.tools/Area_18', 'https://finder.cstone.space/Search/abc', 'https://api.star-citizen.wiki/items/x', 'https://uexcorp.space/', 'https://uexcorp.space/data/signup', 'https://uexcorp.space/account/home/tab/account_main#panel-secret-key', 'https://support.robertsspaceindustries.com/hc/en-us', 'https://star-compendium.com/']) assert.equal(okLink(url), true, url);
  for (const url of ['http://starcitizen.tools/Area_18', 'https://starcitizen.tools.example.com/', 'file:///C:/Windows/System32/calc.exe', 'https://user:pw@starcitizen.tools/', 'javascript:alert(1)', 'ms-settings:', '', null, 'starcitizen.tools']) assert.equal(okLink(url), false, String(url));
});
test('on GitHub only the two projects whose data is used may open', () => {
  for (const url of ['https://github.com/voidput/sc-gamedata-dumps', 'https://github.com/Azharran/sc-unpacked-data/blob/main/README.md']) assert.equal(okLink(url), true, url);
  for (const url of ['https://github.com/', 'https://github.com/voidput', 'https://github.com/voidput/sc-gamedata-dumps-new', 'https://github.com/voidput/sc-gamedata-dumps/../../somebody/else', 'https://gist.github.com/voidput/sc-gamedata-dumps']) assert.equal(okLink(url), false, url);
});
test('every link written in the code may open', () => {
  const { BUILT_IN } = require('../src/data/goals-builtin');
  const asked = /^https:\/\/(?:api\.uexcorp\.space|api\.uexcorp\.uk|api\.github\.com|raw\.githubusercontent\.com)\//; // the app reads these itself
  const home = 'http://${HOME}:${port}'; // the game, on this computer. It is no page, and that it can be nowhere else is a test of its own
  const svg = 'http://www.w3.org/2000/svg'; // only the name that drawings have in a page. Nobody goes there
  const files = fs.readdirSync(path.join(UI, '..'), { recursive: true }).filter((f) => /\.m?js$/.test(f)).map((f) => fs.readFileSync(path.join(UI, '..', f), 'utf8'));
  const links = [...BUILT_IN.flatMap((g) => g.sources.map((s) => s.url)), ...files.flatMap((text) => text.match(/https?:\/\/[^\s'"`<>)\\]+/g) ?? [])];
  assert.ok(links.length > 20);
  assert.deepEqual([...new Set(links)].filter((u) => u !== svg && !asked.test(u) && !okLink(u)), [home]);
});
