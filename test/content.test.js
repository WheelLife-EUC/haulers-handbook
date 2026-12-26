'use strict';
// The texts of "Guide me" (src/data/coach/*.json): the right shape, links the app may open, and names of other entries that exist.
// Whether the ships, items, jobs and keys in them exist in the game is checked by test/live/content.cjs, which needs the data folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { okLink, VIDEOS } = require('../src/links');
const { LEVELS, helpRows, findHelp } = require('../src/data/coach');
const { GUIDES } = require('../src/data/guides');
const { BUILT_IN } = require('../src/data/goals-builtin');

const FOLDER = path.join(__dirname, '../src/data/coach');
const read = (file) => JSON.parse(fs.readFileSync(path.join(FOLDER, `${file}.json`), 'utf8'));

// --- What a value has to look like. Each check is called with the value, where it stands, and where to put complaints ---
/** A name as the game writes it, capitals and all: MOTH, ASOP, URGENT CONVOY REFUEL. */
const name = (v, at, say) => {
  if (typeof v !== 'string' || !v.trim()) return say(at, 'needs text');
  if (/[—·→←•]/.test(v)) say(at, 'leave out long dashes, middle dots and arrows');
  if (/\s{2,}|^\s|\s$/.test(v)) say(at, 'has spaces too many');
  if (v.length > 280) say(at, `is too long (${v.length} letters, at most 280)`);
};
/** Our own words, which never shout. */
const text = (v, at, say) => { name(v, at, say); if (/^[A-Z][A-Z ]{2,}$/.test(v)) say(at, 'is all capitals'); };
const number = (v, at, say) => { if (!Number.isFinite(v) || v < 0) say(at, 'needs a number'); };
const yesNo = (v, at, say) => { if (typeof v !== 'boolean') say(at, 'needs true or false'); };
const one = (...of) => (v, at, say) => { if (!of.includes(v)) say(at, `must be one of: ${of.join(', ')}`); };
const maybe = (f) => (v, at, say) => { if (v !== null) f(v, at, say); };
const list = (f, min = 0) => (v, at, say) => {
  if (!Array.isArray(v)) return say(at, 'needs a list');
  if (v.length < min) say(at, `needs at least ${min}`);
  v.forEach((x, i) => f(x, `${at}[${x?.id ?? i}]`, say));
};
/** An object with these fields and no others. Fields in `extra` may be left out. */
const shape = (fields, extra = {}) => (v, at, say) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return say(at, 'needs an object');
  for (const [k, f] of Object.entries(fields)) if (k in v) f(v[k], `${at}.${k}`, say); else say(`${at}.${k}`, 'is missing');
  for (const [k, f] of Object.entries(extra)) if (k in v) f(v[k], `${at}.${k}`, say);
  for (const k of Object.keys(v)) if (!(k in fields) && !(k in extra)) say(`${at}.${k}`, 'is not part of the shape');
};
const id = (v, at, say) => { if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v ?? '')) say(at, 'must be lower case words joined by dashes'); };
const date = (v, at, say) => { if (!/^\d{4}-\d\d-\d\d$/.test(v)) say(at, 'must look like 2026-12-23'); };
const link = (v, at, say) => { if (!okLink(v)) say(at, `the app does not open ${v}`); };
const named = (v, at, say) => {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !Object.keys(v).length) return say(at, 'needs named texts');
  for (const [k, x] of Object.entries(v)) text(x, `${at}.${k}`, say);
};

// What a link into the app may carry. The rest of the app ignores what it does not know, so a wrong word here would go unnoticed.
const ASKED = {
  // An empty search on the job list means all jobs, whatever was picked there before.
  search: { q: name, list: one('gear', 'stash') }, trade: {}, ships: {}, blueprints: {}, missions: { q: (v, at, say) => { if (v !== '') name(v, at, say); }, mine: one('can'), type: one('Delivery', 'Hauling'), solo: one(true) }, reputation: {}, goals: {}, places: { q: name }, keys: { q: name },
  mining: { tab: one('ores', 'areas', 'refinery', 'gear'), q: name }, salvage: { tab: one('areas', 'jobs', 'claims', 'goods', 'parts'), q: name }, guides: { id: one(...GUIDES.map((g) => g.title)) },
};
const go = maybe((v, at, say) => {
  shape({ screen: one(...Object.keys(ASKED)), params: () => {} })(v, at, say);
  if (ASKED[v?.screen]) shape({}, ASKED[v.screen])(v.params, `${at}.params`, say);
});
const sources = (v, at, say) => {
  list(shape({ title: text, url: link, date: maybe(date), patch: maybe(text) }), 1)(v, at, say);
  const urls = (Array.isArray(v) ? v : []).map((s) => s?.url);
  if (new Set(urls).size < urls.length) say(at, 'names the same page twice');
};
const base = { sources, sure: one('high', 'medium', 'low') };
const related = list(id); // answers in Help to read after this one, picked by hand
const keys = list(shape({ action: text, keys: name }));
const KINDS = ['jobs', 'hauling', 'trading', 'mining', 'salvage', 'on foot', 'ship combat', 'looting', 'rescue', 'crafting', 'other'];
const crew = one('alone', 'friends', 'either');
const jobs = list(shape({ title: name, from: name, system: maybe(one('Stanton', 'Pyro', 'Nyx')) }), 1);
const SHAPES = {
  path: shape({ stages: list(shape({ id, name: text, goal: text, level: one(...LEVELS.map((l) => l.id)), steps: list(shape({ id, title: text, why: text, how: list(text, 1), keys, where: maybe(named), done: text, minutes: number, tip: maybe(text), fixes: list(id, 1), go, ...base }, { jobs }), 1) }), 1) }),
  money: shape({ ways: list(shape({
    id, name: text, kind: one(...KINDS), what: text,
    needs: shape({ money: number, ship: one('none', 'any', 'cargo', 'mining', 'salvage', 'fighter', 'medical', 'special'), shipNames: list(name), rentable: maybe(yesNo), gear: list(name), rank: maybe(shape({ with: text, name: text })) }),
    crew, minutes: number, pays: maybe(shape({ low: number, high: number, per: one('hour', 'round'), from: one('player reports', 'worked out from prices', 'official help'), date: maybe(date), patch: maybe(text) })),
    risk: one(1, 2, 3, 4, 5), riskWhy: text, steps: list(text, 1), mistakes: list(text), next: maybe(text), opens: list(text), go, ...base }, { jobs, onOwn: one(true) }), 1) }),
  trouble: shape({ troubles: list(shape({ id, say: text, also: list(name), kind: one('me', 'my ship', 'travel', 'law', 'money and shops', 'jobs', 'the game itself'), now: list(text, 1), still: list(text), why: text, avoid: maybe(text), go, related, ...base }), 1) }),
  howto: shape({ answers: list(shape({ id, ask: text, also: list(name), kind: one('moving around', 'my ship', 'money and shops', 'fighting', 'mining and salvage', 'cargo', 'crafting', 'with friends', 'my character'), short: text, steps: list(text, 1), keys, note: maybe(text), go, related, ...base }), 1) }),
  kits: shape({
    kits: list(shape({ id, name: text, for: text, kinds: list(one(...KINDS), 1), items: list(shape({ name, count: number, why: text, must: yesNo, instead: list(name) }), 1), note: maybe(text), ...base }), 1),
    checks: list(shape({ id, text, why: text, when: one('always', 'on foot', 'fight on foot', 'fighting', 'mining', 'salvage', 'hauling', 'long trip', 'refinery', 'vehicle'), ...base }), 1),
    ships: list(shape({ id, name, opens: text, kinds: list(one(...KINDS), 1), why: text, rentFirst: yesNo, crew, after: list(text), ...base }), 1),
    mistakes: list(shape({ id, wrong: text, right: text, costs: text, related, ...base }), 1),
  }),
  words: shape({
    words: list(shape({ id, word: name, also: list(name), means: text, matters: maybe(text), related, ...base }), 1),
    friends: list(shape({ id, title: text, how: list(text, 1), related, ...base }), 1),
    know: list(shape({ id, title: text, text, related, ...base }), 1),
  }),
  inside: shape({ ways: list(shape({ id, places: list(name, 1), counter: maybe(name), how: list(text, 1), ...base }, { inside: name }), 1), spots: list(shape({ id, spot: id, places: list(name), how: list(text, 1), ...base }, { name, every: shape({ kind: name, service: id }) }), 1), plans: (v, at, say) => { for (const [place, map] of Object.entries(v ?? {})) { name(place, at, say); id(map, `${at}.${place}`, say); } } }),
  finds: shape({ finds: list(shape({ id, steps: list((v, at, say) => { const [g, s] = String(v).split('/'); if (!BUILT_IN.some((x) => x.id === g && x.steps.some((y) => y.id === s))) say(at, `there is no step ${v}`); }, 1), name, how: list(text, 1), ...base }), 1) }),
};
const complaints = (file, data) => { const bad = []; SHAPES[file](data, file, (at, what) => bad.push(`${at} ${what}`)); return bad; };
/** Every entry with an id, wherever it stands in the file. */
const entries = (o) => (o && typeof o === 'object' ? [...(typeof o.id === 'string' && o.sources ? [o] : []), ...Object.values(o).flatMap(entries)] : []);
/** Every text a player can see, with the entry it belongs to. */
function said(data) {
  const out = [];
  const walk = (o, at) => {
    if (typeof o === 'string') out.push([at, o]);
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!['id', 'url', 'go', 'opens', 'after', 'related', 'fixes', 'date', 'patch', 'sure', 'kind', 'level'].includes(k)) walk(v, o.id ?? at);
  };
  walk(data, null);
  return out;
}

for (const file of Object.keys(SHAPES)) test(`the texts of the guide: ${file}.json has the right shape and only links the app may open`, () => {
  assert.deepEqual(complaints(file, read(file)), []);
});

test('the shape check does find mistakes', () => {
  const step = { id: 'a', title: 'T', why: 'W', how: ['Go.'], keys: [], where: null, done: 'D', minutes: 1, tip: null, fixes: ['land'], go: null, sources: [{ title: 'S', url: 'https://starcitizen.tools/Area_18', date: null, patch: null }], sure: 'high' };
  const stage = (more, extra = {}) => ({ stages: [{ id: 's', name: 'N', goal: 'G', level: 'new', ...extra, steps: [{ ...step, ...more }] }] });
  assert.deepEqual(complaints('path', stage({})), []);
  const page = (url) => ({ sources: [{ title: 'S', url, date: null, patch: null }] });
  for (const [what, more, extra] of [
    ['a stage without a level', {}, { level: undefined }], ['a level nobody can choose', {}, { level: 'expert' }], ['a long dash', { why: 'Fuel — you need it.' }], ['a title that shouts', { title: 'FIRST FLIGHT' }], ['a field nobody knows', { hint: 'x' }], ['a step without a fix', { fixes: [] }],
    ['raw files', page('https://raw.githubusercontent.com/voidput/sc-gamedata-dumps/main/data/game-keybinds.json')], ['somebody else on GitHub', page('https://github.com/somebody/else')], ['a page that is not allowed', page('https://example.com/')],
    ['the same page twice', { sources: [...step.sources, ...step.sources] }], ['a screen that does not exist', { go: { screen: 'home', params: {} } }], ['a tab that does not exist', { go: { screen: 'mining', params: { tab: 'rocks' } } }], ['a guide the app does not have', { go: { screen: 'guides', params: { id: 'Nothing' } } }],
  ]) assert.notDeepEqual(complaints('path', stage(more, extra)), [], what);
  const way = { ...read('money').ways[0] };
  assert.deepEqual(complaints('money', { ways: [{ ...way, jobs: [{ title: 'A job', from: 'Somebody', system: null }] }] }), []);
  for (const jobs of [[], [{ title: '', from: 'Somebody', system: null }], [{ title: 'A job', from: 'Somebody', system: 'Terra' }], [{ title: 'A job', from: 'Somebody' }]]) assert.notDeepEqual(complaints('money', { ways: [{ ...way, jobs }] }), [], JSON.stringify(jobs));
});

test('of YouTube only the videos the texts name may open, and no more than those', () => {
  const urls = Object.keys(SHAPES).flatMap((file) => entries(read(file)).flatMap((e) => e.sources.map((s) => s.url)));
  const named = new Set(urls.filter((u) => new URL(u).hostname.endsWith('youtube.com')).map((u) => new URL(u).searchParams.get('v')));
  assert.deepEqual([...VIDEOS].sort(), [...named].sort());
  const [video] = VIDEOS;
  assert.equal(okLink(`https://www.youtube.com/watch?v=${video}`), true);
  for (const url of ['https://www.youtube.com/', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', `https://www.youtube.com/embed/${video}`, `https://www.youtube.com/redirect?v=${video}&q=https://example.com`, `https://youtube.com.example.com/watch?v=${video}`]) assert.equal(okLink(url), false, url);
});

test('no two entries of a file share an id, and every id that is pointed to exists', () => {
  for (const file of Object.keys(SHAPES)) {
    const ids = entries(read(file)).map((e) => e.id);
    assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), [], file);
  }
  const help = ['trouble', 'howto', 'words'].flatMap((file) => entries(read(file)).map((e) => `${file}:${e.id}`));
  assert.equal(new Set(help).size, help.length);
  const [{ ways }, { ships }] = [read('money'), read('kits')];
  const has = (rows) => new Set(rows.map((r) => r.id));
  const [w, s] = [has(ways), has(ships)];
  assert.deepEqual(ways.flatMap((x) => x.opens.filter((o) => !w.has(o) || o === x.id).map((o) => `${x.id} > ${o}`)), []);
  assert.deepEqual(ships.flatMap((x) => x.after.filter((o) => !s.has(o) || o === x.id).map((o) => `${x.id} > ${o}`)), []);
  const answers = helpRows(Object.fromEntries(['trouble', 'howto', 'words', 'kits'].map((file) => [file, read(file)])));
  const a = has(answers); const wrong = (from, list, most) => (list.length > most ? [`${from} has ${list.length}`] : list.filter((o, i) => !a.has(o) || o === from || list.indexOf(o) !== i).map((o) => `${from} > ${o}`));
  assert.deepEqual(answers.flatMap((x) => wrong(x.id, x.related, 4)), []);
  assert.deepEqual(read('path').stages.flatMap((x) => x.steps).flatMap((x) => wrong(`step ${x.id}`, x.fixes ?? [], 3)), []);
});

test('the path begins with the first things and gets to somebody who knows their way around', () => {
  const order = LEVELS.map((l) => l.id);
  const levels = read('path').stages.map((s) => order.indexOf(s.level));
  assert.deepEqual(levels, [...levels].sort((a, b) => a - b), 'no stage comes too early');
  assert.deepEqual([...new Set(levels)], [0, 1, 2, 3], 'every level has a place to begin');
});

test('who knows no key yet finds the first ones in Help', () => {
  const rows = helpRows({ trouble: read('trouble'), howto: read('howto'), words: read('words') });
  const wrong = [];
  for (const [key, ...asks] of [
    ['Y', 'get up', 'how do I get up?', 'how do i get out of bed', 'get out of bed', 'stand up'], ['W', 'how do i walk', 'move'], ['Left Shift', 'how do I run', 'run'], ['C', 'crouch'], ['F', 'how do I open a door', 'use something', 'sit down'],
    ['Hold Y', 'leave my seat', 'how do i get out of my seat'], ['Right Alt + H', 'take off my helmet', 'how do i take my helmet off'],
  ]) for (const q of asks) {
    const [top] = findHelp(rows, { q });
    if (!top?.keys.some((k) => k.keys.startsWith(key))) wrong.push(`${q}: ${top?.title}`);
  }
  assert.deepEqual(wrong, []);
});

test('the questions of a first evening find the answer they mean first', () => {
  const rows = helpRows({ trouble: read('trouble'), howto: read('howto'), words: read('words'), kits: read('kits') });
  const wanted = { 'how do I land': 'land', 'how do I get out of bed': 'get-up-and-walk', 'what is SCU': 'scu', 'what is aUEC': 'auec', 'where is my ship': 'ship-gone', "why can't I sell": 'shop-wont-buy', 'where do I buy food': 'hungry-or-thirsty', 'how do I heal': 'heal-myself', "I'm bleeding out": 'hurt-or-bleeding' };
  assert.deepEqual(Object.fromEntries(Object.keys(wanted).map((q) => [q, findHelp(rows, { q })[0]?.id])), wanted);
});
test('nothing in the texts leans on a site that forbids reading it, or claims more than we know', () => {
  for (const file of Object.keys(SHAPES)) {
    const rows = said(read(file));
    const about = (re) => rows.filter(([, t]) => re.test(t)).map(([at, t]) => `${file} ${at}: ${t}`);
    assert.deepEqual(about(/subliminal|timesaver|expcarry|rentry/i), [], 'sites we do not send anybody to');
    assert.deepEqual(about(/\bwe (?:tried|tested|flew|played|found out)\b|\bin our (?:tests?|own runs?)\b/i), [], 'nobody here tried anything in the game');
    assert.deepEqual(about(/\b(?:helper|app)\b[^.]*\b(?:can't|cannot|does ?n[o']t|has no way to)\b[^.]*\b(?:know|see|read)\b/i), [], 'the helper can read ranks, jobs and money off the screen');
  }
});
/** What the helper says itself, from where on: without the words one may type to find an entry, and the names of the sources. */
const shown = (file) => { const not = new Set(entries(read(file)).flatMap((e) => [...(e.also ?? []), ...e.sources.map((x) => x.title)])); return said(read(file)).filter(([, t]) => !not.has(t)).map(([at, t]) => [`${file} ${at}`, t]); };
const saying = (rows, re) => rows.filter(([, t]) => re.test(t)).map((r) => r.join(': '));
test('the texts name the pages of the window as they are called there', async () => {
  const { AREAS } = await import('../src/ui/frame/doors.mjs');
  const all = [...Object.keys(SHAPES).flatMap(shown), ...said(BUILT_IN).map(([at, t]) => [`goals ${at}`, t])];
  assert.deepEqual(saying(all, /\bthis app\b|\b(?:goals|blueprints?|reputation|missions) (?:screen|page)\b|\bpage called\b/i), [], 'names from before');
  const named = all.flatMap(([, t]) => [...t.matchAll(/\b(Sell and trade|Mining and salvage|Ships and gear|Progress)(?:, ([A-Z]\w*(?: [a-z]+)*?))?(?=[,.:]| too\b|$| and\b)/g)].map((m) => [m[1], m[2] ?? null, t]));
  assert.ok(named.length >= 6, 'they do name some');
  assert.deepEqual(named.filter(([area, tab]) => { const a = AREAS.find((x) => x.name === area); return tab && !a.tabs.some(([name]) => name === tab); }), []);
});
test('one word for one thing: points, and a price for 1 SCU', () => { // critic 31
  const all = Object.keys(SHAPES).flatMap(shown).filter(([at]) => at !== 'words reputation'); // the game's own word is explained there
  assert.deepEqual(saying(all, /\breputation\b|\brep\b(?! app)|\bper SCU\b|\bfor each SCU\b/i), []);
});
test('the wheel with the pens comes when 4 is held, in every sentence and beside it', () => { // critic 45: who is bleeding and only taps gets no wheel
  for (const file of Object.keys(SHAPES)) {
    assert.deepEqual(saying(shown(file), /\bpress 4\b/i), []);
    assert.deepEqual(entries(read(file)).filter((e) => e.keys?.some((k) => k.keys === '4')).map((e) => e.id), []);
  }
});
test('no step of the path is longer than its page can hold', () => { // first.md 5.1: under 200 words with everything around it
  const count = (...texts) => texts.join(' ').split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;
  const long = read('path').stages.flatMap((s) => s.steps).flatMap((s) => Object.entries(s.where ?? { '': '' }).map(([home, way]) => [count(s.title, ...s.how, way, s.done), s.id, home]));
  assert.deepEqual(long.filter(([n]) => n > 124), []);
  const hall = read('path').stages.flatMap((s) => s.steps).find((s) => s.id === 'guild-hall');
  assert.match(hall.tip, /Your ship needs a jump drive: the Aurora Mk II has one, most Aurora Mk I models don't\.$/, 'what left the directions is not lost');
});
test('what is worth knowing in December is among the words', () => {
  const { words } = require('../src/data/coach/words.json');
  const w = words.find((x) => x.word === 'Luminalia');
  assert.match(w.means, /gifts/);
  assert.match(w.matters, /worked out, not confirmed/);
});
test('words that people type find an answer that deals with them', () => {
  const rows = helpRows({ trouble: read('trouble'), howto: read('howto'), words: read('words') });
  const first = Object.fromEntries(['camera', 'third person', 'see my ship from outside', 'mute', 'dizzy', 'lawful'].map((q) => [q, findHelp(rows, { q })[0]?.id.split(':').at(-1)]));
  assert.deepEqual(first, { camera: 'change-camera', 'third person': 'change-camera', 'see my ship from outside': 'change-camera', mute: 'report-bug-or-player', dizzy: 'heal-myself', lawful: 'verified' });
});
