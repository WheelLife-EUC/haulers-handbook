// The new window without a window: no name stands in two parts files, every address leads to a page, no color or size is invented outside theme.css.
const { test } = require('node:test'); const assert = require('node:assert'); const { readFileSync, readdirSync } = require('node:fs'); const { join } = require('node:path');
const UI = join(__dirname, '..', 'src', 'ui'); const PARTS = join(UI, 'parts'); const read = (...p) => readFileSync(join(...p), 'utf8');

test('a name of the parts stands in one file only', () => {
  const seen = new Map();
  for (const file of readdirSync(PARTS).filter((f) => f.endsWith('.mjs') && f !== 'index.mjs')) for (const [, name] of read(PARTS, file).matchAll(/^export (?:async )?(?:const|let|function|class) \*?([\w$]+)/gm)) { assert.ok(!seen.has(name), `${name} stands in ${seen.get(name)} and in ${file}`); seen.set(name, file); }
});
test('every address of the search leads to its own page, and old ones to a new one', async () => {
  const { seat, renew, VIEWS } = await import('../src/ui/frame/doors.mjs'); const { DOORS } = require('../src/data/doors.js');
  for (const d of DOORS) { const { screen, params } = d.go ?? d[3] ?? d; const [s, p] = renew(screen, params); assert.deepEqual([s, p], [screen, params], `${JSON.stringify([screen, params])} is new already`); assert.ok(VIEWS.some((v) => v.screen === screen), `no page for ${screen}`); assert.ok(seat(s, p).page, JSON.stringify([s, p])); }
  const OLD = [['missions', { id: 1 }, 'jobs-job'], ['missions', { mine: 'can' }, 'jobs'], ['missions', { q: 'x' }, 'jobs'], ['coach', { tab: 'money', id: 'red-wind' }, 'jobs-way'], ['coach', {}, 'guide-step'], ['coach', { tab: 'help', id: 'x' }, 'help-answer'], ['mining', {}, 'mine-ores'], ['mining', { tab: 'areas', id: 2 }, 'mine-places'], ['salvage', {}, 'mine-wrecks'], ['salvage', { tab: 'parts', id: 'x' }, 'gear-thing'], ['trade', {}, 'sell-runs'], ['trade', { tab: 'sell', have: 'a:1' }, 'sell-have'], ['reputation', { id: 3 }, 'progress-rank'], ['reputation', { tab: 'wikelo', id: 3 }, 'progress-trade'], ['goals', { id: 3 }, 'progress-goal'], ['goals', {}, 'progress-goals'], ['keys', { tab: 'law' }, 'help-law'], ['guides', { id: 'x' }, 'help-guide'], ['search', { id: 'x' }, 'sell-item'], ['search', { q: 'x' }, 'results'], ['search', { list: 'stash' }, 'sell-left'], ['ships', { id: 1, slot: 2 }, 'parts'], ['places', { id: 1 }, 'places-place'], ['places', { services: 'refinery' }, 'places-map'], ['settings', { show: 'game' }, 'settings-game'], ['nothing', {}, 'home']];
  for (const [screen, params, page] of OLD) assert.equal(seat(...renew(screen, params)).page, page, JSON.stringify([screen, params]));
  assert.equal(seat('sell', { tab: 'worth' }).lit, 'What is it worth'); assert.equal(seat('jobs', { tab: 'near' }).lit, 'One step away'); assert.equal(seat('sell', { tab: 'worth', id: 'x' }).up.words, 'What is it worth'); assert.equal(seat('sell', { tab: 'worth', id: 'x' }).tabs, null);
});
test('every view has its page, and every page says what the frame asks of it', async () => {
  const { VIEWS } = await import('../src/ui/frame/doors.mjs'); const names = new Set(VIEWS.map((v) => v.page)); const files = readdirSync(join(UI, 'pages')).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4));
  for (const name of names) assert.ok(files.includes(name), `pages/${name}.mjs is not there`);
  for (const name of files.filter((f) => names.has(f))) { const page = await import(`../src/ui/pages/${name}.mjs`); assert.equal(typeof page.draw, 'function', `${name} draws`); assert.ok(page.title, `${name} has a title`); for (const key of Object.keys(page)) assert.ok(['title', 'lists', 'load', 'draw', 'find', 'live', 'read', 'every'].includes(key), `${name}: the frame does not know "${key}"`); assert.doesNotMatch(read(UI, 'pages', `${name}.mjs`), /window\.helper|innerHTML|\.style\b|from '\.\.\/(?:frame|lib|screens)/, `${name} goes past the frame`); }
});
test('colors and sizes come from theme.css', () => {
  const SIZES = new Set([14, 16, 17, 18, 20, 22, 28, 32, 40, 56]);
  for (const dir of ['parts', 'frame']) for (const file of readdirSync(join(UI, dir)).filter((f) => f.endsWith('.css'))) { const css = read(UI, dir, file).replace(/\/\*[\s\S]*?\*\//g, ''); for (const [, px] of css.matchAll(/font-size:\s*(\d+)px/g)) assert.ok(SIZES.has(+px), `${file}: letters of ${px} px`); assert.ok(!/\bfont:(?!\s*inherit)/.test(css), `${file}: "font:" takes the even digits away, write font-size, line-height and weight`); }
});
/** Every selector of a css file, ":is(a, b) c" written out as "a c" and "b c". ".map:is(.card *)" only says where the map stands, and is ".map". */
const split = (text, at) => { const out = []; let depth = 0; let now = ''; for (const c of text) { if ('(['.includes(c)) depth++; if (')]'.includes(c)) depth--; if (at.includes(c) && !depth) { out.push(now); now = ''; } else now += c; } return [...out, now].map((x) => x.trim()).filter(Boolean); };
const open = (one) => { const is = one.match(/:is\(((?:[^()]|\([^()]*\))*)\)/); return is ? split(is[1], ',').flatMap((x) => open(one.replace(is[0], / \*$/.test(x) ? '' : x))) : [one]; };
const FILES = ['parts', 'frame'].flatMap((dir) => readdirSync(join(UI, dir)).filter((f) => f.endsWith('.css') && f !== 'all.css').map((f) => [dir, f]));
const selectors = ([dir, file]) => [...read(UI, dir, file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import[^;]*;/g, '').matchAll(/([^{};]+)\{/g)].map((m) => m[1].trim()).filter((t) => !/^(@|from|to|\d+%)/.test(t)).flatMap((t) => split(t, ',').flatMap(open));
const classes = (compound) => [...compound.replace(/:not\([^)]*\)|:has\((?:[^()]|\([^()]*\))*\)/g, '').matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
test('every rule begins with a class of its own file, and no look is named like the class of another part', () => {
  const owner = new Map(); const looks = [];
  for (const file of FILES) for (const one of selectors(file)) { const parts = split(one, ' >+~'); const [first] = classes(parts[0]); if (first) { const mine = owner.get(first); assert.ok(!mine || mine === file[1] || file[1] === 'page.css', `.${first} belongs to ${mine}, ${file[1]} writes "${one}"`); if (!mine) owner.set(first, file[1]); } for (const p of parts) { const all = classes(p); if (file[1] !== 'page.css') for (const look of all.slice(1)) looks.push([look, one, file[1]]); } }
  for (const [look, one, file] of looks) assert.ok(!owner.has(look) || owner.get(look) === file, `"${one}" of ${file}: .${look} is a part of ${owner.get(look)}, call the look as-${look}`);
});
test('a press that fails says why in a short note, whether at once or later, and what works gives its answer', async () => {
  const { tried, doors } = await import('../src/ui/parts/base.mjs'); const said = []; const [toast, error] = [doors.toast, console.error]; doors.toast = (text) => { said.push(text); }; console.error = () => {};
  try {
    assert.equal(tried(() => { throw new Error('At once.'); }), undefined); assert.equal(await tried(async () => { throw new Error('Later.'); }), undefined); assert.deepEqual(said, ['At once.', 'Later.']);
    assert.equal(tried((a, b) => a + b, 1, 2), 3); assert.equal(await tried(async (a) => a, 4), 4); assert.equal(tried(null), undefined); assert.equal(said.length, 2);
  } finally { doors.toast = toast; console.error = error; }
});
