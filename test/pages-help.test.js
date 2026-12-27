'use strict';
// Help in the new window: what went wrong, the lists, one answer, the keys, the law, the guides, one guide, and the page about the helper. The names are those of the plan (me.md, chapter 3).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { open, skip, words } = require('./page.cjs');

const file = (name) => path.join(__dirname, '..', 'src', name); const ui = (name) => import(pathToFileURL(file(`ui/${name}`)));
const FRAME = 32; const playing = { game: 'playing' }; // so many words the frame shows around a page
const count = (text) => text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const times = (text, part) => text.split(part).length - 1;
const plain = (title) => title.replace(/\.$/, '');
/** Nothing that isn't there stands on a page as a word, and it can be read at one look. */
const sane = (text, name = '') => { assert.doesNotMatch(text, /\b(undefined|null|NaN|Infinity)\b|\[object/, name); assert.ok(count(text) + FRAME <= 200, `${name} ${count(text) + FRAME} words in view`); };
/** The drawings there are: those the parts know, and those that lie ready in ui/art. */
const drawings = async () => { const [parts, art] = [await ui('parts/index.mjs'), await ui('art/draw.mjs')]; return new Set([...parts.THINGS, ...parts.DOINGS, ...art.THINGS, ...art.STEPS]); };
const mains = (page) => page.root.querySelectorAll('.main').filter((b) => b.checkVisibility()).length;
/** Draws the open page with other addresses, without opening it anew each time: draw(params, form, more of the view) gives { data, el, text, big }. */
async function drawer(page) {
  const { drawn } = await ui('frame/page.mjs');
  return async (params, form = 'tall', more = {}) => { const view = { ...page.view, form, params, ...more }; const data = structuredClone(await page.module.load(view)); const { el } = drawn(page.module, view, data, { memory: new Map(), hung: { area: 'help' }, again() {} }); return { data, el, text: words(el), big: words(el.querySelector('h1')) }; };
}

// --- What went wrong ---
test('help says the trouble that the game reports, with the words of Home', { skip }, async () => {
  const home = await open('home', { game: 'rough' }); const [big, main] = [home.big, home.main]; const page = await open('help', { game: 'rough' });
  assert.equal(big, 'You died 4 min ago near Daymar'); assert.equal(page.big, big); assert.equal(page.main, main); assert.match(page.region('head'), /1 Press I\. What you wore should still be on you\. 2 Follow the marker of your old body/); sane(page.text);
  const after = page.part('After that'); assert.match(after, /Quantum fuel is down to 10%/); assert.match(after, /Water is down to 15%/); await page.press('Get my things back'); assert.deepEqual(page.went, { screen: 'help', tab: 'answer', id: 'lost-things-after-dying' });
});
const asksAll = /\ball\b[^\n]*first|options\(o\)\.all|\{ away: [a-z]+, all/.test(fs.readFileSync(file('api/next.js'), 'utf8')) ? skip : 'first({ all: true }) is still to come (needs/service.md)';
test('trouble that was put away on Home is still on Help', { skip: asksAll }, async () => {
  const before = (api) => api.first({ away: 'dead:1798099133644' }); const home = await open('home', { game: 'rough', before }); assert.equal(home.big, 'Quantum fuel is down to 10%');
  const page = await open('help', { game: 'rough', before }); assert.equal(page.big, 'You died 4 min ago near Daymar');
});
test('what the game could say is only what the program hears', { skip }, async () => {
  const { text } = await open('help'); assert.match(text, /Let the game say it Then this page knows when you are knocked out, wanted or low on fuel\. Connect to the game/); assert.doesNotMatch((await open('help', { game: 'playing' })).text, /Let the game say it/);
  const { first } = require('../src/data/first.js'); const now = 1e12; const said = first({ now, game: { state: 'playing', now: { happened: { what: 'down', at: now - 1000 }, crime: 2, low: [{ what: 'fuel', share: 0.1 }] } } }); assert.deepEqual([said, ...said.more].slice(0, 3).map((x) => x.kind), ['down', 'wanted', 'low']);
});
test('help works while the guide is off', { skip }, async () => {
  const page = await open('help', { guided: false }); assert.match(page.big, /^Say what happened, in your own words/); assert.equal(page.main, 'Type it'); assert.equal(mains(page), 1); sane(page.text);
  await page.press('Type it'); assert.equal(page.searched, ''); const hits = await page.find('door'); assert.equal(hits.length, 16); assert.ok(hits.every((r) => r.name && r.line && r.address[0] === 'help'));
  const doors = await open('help?q=door', { guided: false }); assert.equal(doors.big, '16 answers for "door"'); assert.equal(doors.rows('hits').length, 5); assert.match(doors.text, /Show 11 more/); await doors.press('Show 11 more'); assert.equal(doors.rows('hits').length, 16);
});
test('nothing found offers the eight most common troubles', { skip }, async () => {
  const page = await open('help?q=flux compensator'); assert.match(page.big, /^Nothing fits "flux compensator"/); assert.equal(page.main, 'Type something else'); const { common } = await page.api.coachHelp({}); assert.equal(common.length, 8);
  for (const c of common) assert.ok(page.text.includes(plain(c.title)), c.title); await page.press(plain(common[2].title)); assert.deepEqual(page.went, { screen: 'help', tab: 'answer', id: common[2].id });
});
test('the six doors together hold every answer', { skip }, async () => {
  const page = await open('help'); const all = await page.api.coachHelp({}); const doors = page.rows('doors'); assert.equal(doors.length, 6); assert.equal(doors.reduce((sum, r) => sum + Number(/(\d+)$/.exec(r)[1]), 0), all.total); assert.equal(all.rows.length, all.total);
  await page.press('How do I …?'); assert.deepEqual(page.went, { screen: 'help', tab: 'list', part: 'howto' });
});
test('who is bleeding sees the first two steps at once, with the key', { skip }, async () => {
  for (const who of ['sample', 'new']) { const page = await open('help', { who }); const hurt = await page.api.coachAnswer('hurt-or-bleeding'); const card = page.part(plain(hurt.title)); for (const step of hurt.steps.slice(0, 2)) assert.ok(card.toLowerCase().includes(step.toLowerCase()), step); assert.match(card, /Hold 4 and pick the MedPen/); sane(page.text, who); }
});

// --- The lists ---
test('the list starts with your ship when you sit in one, else with you', { skip }, async () => {
  const sits = await open('help?tab=list&part=trouble', playing); assert.equal(sits.big, 'What is wrong with your ship?'); assert.match(sits.region('right'), /^My ship is gone Find your ship/); sane(sits.text);
  const page = await open('help?tab=list&part=trouble'); assert.equal(page.big, 'What is wrong with you?'); assert.equal(page.rows('answers')[0], "I'm hurt or bleeding"); await page.press('My ship 10'); assert.equal(page.big, 'What is wrong with your ship?');
});
test('no list shows more rows than one reads at a look before you ask for more', { skip }, async () => {
  const page = await open('help?tab=list&part=trouble'); const draw = await drawer(page); const { rows } = await page.api.coachHelp({}); let seen = 0;
  for (const part of new Set(rows.map((r) => r.part))) { const mine = rows.filter((r) => r.part === part); const kinds = part === 'word' ? [null] : [...new Set(mine.map((r) => r.kind))];
    for (const kind of kinds) for (const form of ['tall', 'wide', 'narrow']) { const { el, text } = await draw({ tab: 'list', part, ...(kind && { kind }) }, form); const list = el.querySelectorAll('[data-key="answers"] .row').filter((r) => words(r)); assert.ok(list.length > 0 && list.length <= 15, `${part} ${kind} ${form}: ${list.length}`); sane(text, `${part} ${kind} ${form}`); if (form === 'tall') seen++; } }
  assert.ok(seen >= 18, `${seen} lists`);
});
test('every one of the 131 words can be reached with the arrow keys', { skip }, async () => {
  const page = await open('help?tab=list&part=word'); assert.match(page.region('left'), /^What words mean/); const all = (await page.api.coachHelp({ part: 'word' })).rows; assert.equal(all.length, 131); const found = new Set(); const { letters } = page.data; assert.equal(letters.length, 24);
  for (const l of letters) { page.view.set({ id: null, letter: l }); await page.settled(); const list = page.root.querySelector('[data-key="answers"]').querySelectorAll('button, a').filter((b) => b.checkVisibility()); list[0].focus(); for (let i = 0; i < list.length; i++) { found.add(words(document.activeElement)); await page.key('ArrowDown'); } if (page.presses.some((p) => /^Show \d+ more/.test(p))) for (const r of page.data.list) found.add(plain(r.title)); }
  assert.equal(found.size, 131); for (const r of all) assert.ok(found.has(plain(r.title)), r.title);
});
test('a word that is explained somewhere leads to its place in the list', { skip }, async () => {
  const page = await open('help?tab=list&part=word&id=scu'); const draw = await drawer(page); assert.match(page.big, /^SCU/); assert.match(page.region('right'), /The unit for cargo space/);
  for (const { id, title, short } of (await page.api.coachHelp({ part: 'word' })).rows) { const { data, text, big } = await draw({ tab: 'list', part: 'word', id }); assert.ok(big.startsWith(title), big); assert.ok(text.includes(short.replace(/\s+/g, ' ')), id); assert.ok(data.list.some((r) => r.id === id), id); assert.equal(data.letter, /^[a-z]/i.test(title) ? title[0].toUpperCase() : title[0]); }
});
test('an answer that is gone, and a search in the list', { skip }, async () => {
  const gone = await open('help?tab=list&part=trouble&id=nobody-knows'); assert.match(gone.text, /This answer is no longer in the guide\. Here are the others\./); assert.equal(gone.big, 'What is wrong with you?');
  const found = await open('help?tab=list&q=door'); assert.equal(found.big, '16 answers for "door"'); assert.equal((await found.module.find('door', found.view)).length, 16); const best = found.data.shown.id;
  await found.press('Doors, ladders or screens'); assert.equal(found.went.id, 'ship-doors-wont-open'); const none = await open('help?tab=list&q=flux compensator'); assert.match(none.big, /^Nothing fits "flux compensator"/);
  const typed = await open('help?tab=list&part=word&id=scu&q=door'); assert.equal(typed.big, '16 answers for "door"'); assert.equal(typed.data.shown.id, best); const stays = await open('help?tab=list&part=trouble&id=ship-doors-wont-open&q=door'); assert.match(stays.big, /^Doors, ladders or screens/);
});

// --- One answer ---
test('the pages export only what the frame asks of them', { skip }, async () => {
  const known = new Set(['title', 'lists', 'load', 'draw', 'find', 'live', 'every', 'old']); const { VIEWS } = await ui('frame/doors.mjs'); const mine = [...new Set(VIEWS.map((v) => v.page))].filter((p) => p.startsWith('help')); assert.equal(mine.length, 8); for (const p of mine) assert.deepEqual(Object.keys(await ui(`pages/${p}.mjs`)).filter((k) => !known.has(k)), [], p);
});
test('every answer fits on one page', { skip }, async () => {
  const page = await open('help?tab=answer&id=hurt-or-bleeding', playing); const draw = await drawer(page); const { rows } = await page.api.coachHelp({}); assert.equal(rows.length, 289);
  for (const { id } of rows) { const { el, text } = await draw({ tab: 'answer', id }); sane(text, id); const { steps, short } = await page.api.coachAnswer(id); const listed = steps[0] === short ? steps.slice(1) : steps; const shown = listed.filter((t) => t.split(/(?<=\?) /).every((piece) => text.toLowerCase().includes(piece.toLowerCase()))).length; assert.ok(shown >= Math.min(5, listed.length), `${id} shows ${shown} of ${listed.length} steps`); assert.equal(el.querySelectorAll('h1').length, 1, id); }
});
test('the first step is the large line, without a number before its key, and is not said twice', { skip }, async () => {
  const page = await open('help?tab=answer&id=hurt-or-bleeding'); const draw = await drawer(page); let same = 0;
  for (const { id } of (await page.api.coachHelp({})).rows) { const a = await page.api.coachAnswer(id); const { big, text } = await draw({ tab: 'answer', id }); if (a.short === a.steps[0]) { same++; assert.ok(big.toLowerCase().endsWith(a.short.toLowerCase()) && !/\b1 $/.test(big.slice(0, -a.short.length)), `${id}: ${big}`); } else if (a.steps.length) assert.ok(big.toLowerCase().endsWith(a.short.toLowerCase()), `${id}: ${big}`); if (a.steps.length) assert.equal(times(text.toLowerCase(), a.steps[0].split(/(?<=\?) /).at(-1).toLowerCase()), 1, id); }
  assert.ok(same > 40, `${same}`); assert.equal(page.big, "I'm hurt or bleeding Hold 4 and pick the MedPen on the wheel.");
});
test("what the helper isn't sure of is said above the first step", { skip }, async () => {
  const { api } = await open('help?tab=answer&id=hurt-or-bleeding'); const a = await api.coachAnswer('hurt-or-bleeding'); const asked = (more) => open('help?tab=answer&id=hurt-or-bleeding', { answers: { coachAnswer: async () => ({ ...a, ...more }) } }); // none of the 287 is that unsure today
  const now = await asked({ sure: 'low' }); assert.match(now.region('head'), /^I'm hurt or bleeding Players disagree on this\. Hold 4/); const old = await asked({ sure: 'low', sources: [{ ...a.sources[0], date: '2025-01-10' }] }); assert.match(old.region('head'), /This may be out of date\. Hold 4/);
  const page = await open('help?tab=answer&id=hurt-or-bleeding'); const draw = await drawer(page); for (const { id } of (await api.coachHelp({})).rows) if ((await api.coachAnswer(id)).sure !== 'low') assert.doesNotMatch((await draw({ tab: 'answer', id })).text, /This may be out of date\.|Players disagree on this\./, id);
});
test('an answer can stand on the card over the game, and the step comes back after it', { skip }, async () => {
  const page = await open('help?tab=answer&id=hurt-or-bleeding', { ...playing, before: (api) => api.follow({ kind: 'path' }) }); const was = await page.api.followed(); assert.equal(page.main, 'Show it over the game'); await page.press('Show it over the game');
  assert.deepEqual(page.calls('follow'), [[{ kind: 'answer', id: 'hurt-or-bleeding' }]]); assert.match(page.said, /borderless window mode/); await page.again(); assert.equal(page.main, 'Shown over the game'); const lent = await page.api.lent(); assert.equal(lent.id, 'hurt-or-bleeding'); assert.deepEqual(lent.step.how, (await page.api.coachAnswer('hurt-or-bleeding')).steps);
  assert.deepEqual(await page.api.followed(), was, 'what one follows goes on'); await page.press('Stop this way'); assert.deepEqual(page.calls('unfollow'), [[{ kind: 'answer' }]]); await page.again(); assert.equal(await page.api.lent(), null); assert.equal(page.main, 'Show it over the game'); assert.deepEqual(await page.api.followed(), was);
});
test('an answer is shown even when the guide is off, and nothing else of the guide starts', { skip }, async () => {
  const page = await open('help?tab=answer&id=ship-gone', { guided: false, before: () => {} }); const { strip } = (await page.api.boot()).settings; await page.press('Show it over the game'); assert.equal((await page.api.lent()).id, 'ship-gone'); assert.equal((await page.api.coach()).on, false); assert.equal((await page.api.boot()).settings.strip, strip); assert.equal((await page.api.lent()).back, null);
});
test('an answer without steps has no card, and its main button goes on from there', { skip }, async () => {
  const page = await open('help?tab=answer&id=scu'); assert.match(page.big, /The unit for cargo space/); assert.equal(page.main, 'How do I buy and load cargo?'); assert.ok(!page.presses.includes('Show it over the game')); await page.press('How do I buy and load cargo?'); assert.equal(page.went.tab, 'answer');
  const gone = await open('help?tab=answer&id=nobody-knows'); assert.equal(gone.big, 'This answer is no longer in the guide'); assert.equal(gone.main, 'Type it'); await gone.press('Type it'); assert.equal(gone.searched, '');
});
test('each step shows what it is about, or nothing: a drawing that is there, and only once', { skip }, async () => {
  const { sketches } = await ui('pages/shared-help.mjs'); const known = await drawings(); const page = await open('help?tab=answer&id=hurt-or-bleeding'); const source = fs.readFileSync(file('ui/pages/shared-help.mjs'), 'utf8'); const names = [...source.slice(source.indexOf('const SHOWS'), source.indexOf('export function sketches')).matchAll(/\['([a-z0-9]+)', \//g)].map((m) => m[1]);
  assert.ok(names.length > 40); for (const name of names) assert.ok(known.has(name), `there is no drawing "${name}"`);
  for (const { id } of (await page.api.coachHelp({})).rows) { const drawn = sketches((await page.api.coachAnswer(id)).steps).filter((x) => typeof x === 'string'); assert.equal(new Set(drawn).size, drawn.length, id); }
});

// --- The keys ---
const NOW = [['foot', 'The eight keys you need on foot', 8], ['fight', 'The eight keys you need to fight on foot', 8], ['fly', 'The ten keys you need in your ship', 10], ['mine', 'The seven keys you need for mining', 7]];
test("every key of a situation is in the game's list", { skip }, async () => {
  const page = await open('help?tab=keys'); const draw = await drawer(page); const all = await page.api.keys(); assert.equal(all.length, 317); const source = fs.readFileSync(file('ui/pages/help-keys.mjs'), 'utf8'); const groups = new Set(all.map((r) => r.group)); assert.equal(groups.size, 27);
  for (const [now, big, n] of [...NOW, ['dogfight', null, 8]]) { const { data, text, big: said } = await draw({ tab: 'keys', now }); assert.equal(data.sets.reduce((sum, s) => sum + s.rows.length, 0), n, now); if (big) assert.ok(said.startsWith(big), said); sane(text, now); for (const { rows } of data.sets) for (const r of rows) assert.ok(r.keys.length > 0 && text.includes(r.action), r.action); }
  const block = source.slice(source.indexOf('const NEED'), source.indexOf('const HELPER')); const named = [...block.matchAll(/'((?:[^'\\]|\\.)+)'/g)].map((m) => m[1]).filter((w) => all.some((r) => r.action === w)); assert.ok(named.length >= 38, `${named.length}`);
  for (const [, , list] of block.matchAll(/all: \['([^']+)', '([^']+)'\]/g)) assert.ok(groups.has(list), list);
});
test('a search with one letter finds the key, not the letter', { skip }, async () => {
  const page = await open('help?tab=keys&q=N'); assert.match(page.big, /^Press N Landing gear down or up$/); assert.ok(page.data.best.keys.includes('N')); for (const r of page.data.sets[0].rows) assert.ok([r.keys, ...(r.also ?? [])].flat().includes('N'), r.action); const hits = await page.find('gear'); assert.ok(hits.length > 0 && hits[0].address[1].tab === 'keys'); await page.press('Find another key'); assert.equal(page.searched, '');
  const words_ = await open('help?tab=keys&q=gear'); assert.match(words_.text, /Landing gear/); const none = await open('help?tab=keys&q=zebra'); assert.match(none.big, /^Nothing fits "zebra"/); assert.match(none.text, /The eight keys you need on foot/); assert.equal(none.main, 'Find another key');
});
test('the page opens with flying when you fly, else on foot', { skip }, async () => {
  const sits = await open('help?tab=keys', playing); assert.match(sits.big, /^The ten keys you need in your ship You sit in the pilot seat of your Cutlass Black\./); assert.equal(sits.main, 'Find another key'); sane(sits.text); const page = await open('help?tab=keys'); assert.match(page.big, /^The eight keys you need on foot/);
  await page.press('Fighting'); assert.match(page.big, /to fight on foot/); await page.press('Fighting in your ship'); assert.match(page.big, /to fight in your ship/); const fight = await open('help?tab=keys&now=fight', playing); assert.match(fight.big, /to fight in your ship/); await fight.press('Fighting on foot'); assert.match(fight.big, /to fight on foot/);
});
test('press and hold can be told apart without color', { skip }, async () => {
  const page = await open('help?tab=keys&now=all'); const draw = await drawer(page); let held = 0;
  for (const r of (await page.api.keys()).filter((x) => /hold/.test(x.how ?? ''))) { const { big } = await draw({ tab: 'keys', q: r.action, group: r.group }); held++; assert.match(big, /\bhold\b/i, r.action); } assert.ok(held > 20, `${held}`);
  const { big } = await draw({ tab: 'keys', q: 'Reload', group: 'Fighting on foot' }); assert.doesNotMatch(big, /hold/i);
});
test('all 317 keys can be reached, in 27 groups with their numbers', { skip }, async () => {
  const page = await open('help?tab=keys&now=all'); const draw = await drawer(page); assert.match(page.big, /^All 317 keys/); const all = await page.api.keys(); const names = page.data.groups.map((g) => g.name); assert.equal(names.length, 27); let seen = 0;
  for (const group of names) { const { data, text } = await draw({ tab: 'keys', now: 'all', group }); const mine = all.filter((r) => r.group === group); assert.deepEqual(data.sets[0].rows, JSON.parse(JSON.stringify(mine))); seen += mine.length; sane(text, group); assert.ok(text.includes(mine[0].action)); } assert.equal(seen, 317);
  assert.equal(page.data.open, null); assert.equal(page.data.sets[0].rows.length, 317); assert.match(page.text, /Show 15 more/); assert.match(page.text, /Show 50 more 8 of 317 rows/); sane(page.text);
});
/** What a table shows: its heads, and the names of its rows from above. turn(id) presses the head. */
const tableOf = (page, key) => { const box = () => page.root.querySelector(`[data-key="${key}"]`); return { heads: () => [...box().querySelectorAll('thead th')].map(words), names: () => [...box().querySelectorAll('tbody tr')].map((r) => words(r.querySelector('.go'))), rows: () => [...box().querySelectorAll('tbody tr')].map(words), turn: (id) => page.root.querySelector(`[data-key="${key} sort ${id}"]`).click() }; };
const inOrder = (list, by, down = false) => [...list].sort((a, b) => { const d = String(by(a)).localeCompare(String(by(b)), 'en', { numeric: true }); return down ? -d : d; });
test('the list of all keys has every column of today, and each sorts by a press on its head', { skip }, async () => {
  const page = await open('help?tab=keys&now=all'); const all = await page.api.keys(); const t = tableOf(page, 'keys Everything'); assert.deepEqual(t.heads(), ['What it does', 'When', 'How', 'Key']); assert.deepEqual(t.names(), all.slice(0, 8).map((r) => r.action));
  for (const [id, by] of Object.entries({ name: (r) => r.action, when: (r) => r.group, how: (r) => r.how, key: (r) => [r.keys.at(-1), ...r.keys].join(' ') })) { t.turn(id); assert.deepEqual(t.names(), inOrder(all, by).slice(0, 8).map((r) => r.action), id); t.turn(id); assert.deepEqual(t.names(), inOrder(all, by, true).slice(0, 8).map((r) => r.action), `${id} the other way`); }
  const one = await open('help?tab=keys&now=all&group=Flying'); assert.deepEqual(tableOf(one, 'keys Flying').heads(), ['What it does', 'How', 'Key']); assert.match(one.text, /No key is set for this, only a gamepad button\./);
});
test('in the narrow window the 27 groups stand behind one button, not before the keys', { skip }, async () => {
  const page = await open('help?tab=keys&now=all'); await page.turn('narrow'); assert.equal(page.root.querySelector('[data-key="groups"]'), null); await page.press('Everything'); assert.match(page.small, /Everything 317.*Flying 26/); await page.press('Flying', { inside: page.root.ownerDocument.querySelector('.pop:popover-open') }); assert.equal(page.view.params.group, 'Flying'); assert.equal(page.data.sets[0].rows.length, 26);
});
test('the keys of the helper are the ones that are set, not the ones it came with', { skip }, async () => {
  const page = await open('help?tab=keys&now=helper'); const { keys } = page.view.settings; assert.match(page.big, /^Ctrl \+ Alt \+ K shows what you point at/); assert.equal(page.main, 'Pick other keys'); await page.press('Pick other keys'); assert.deepEqual(page.went, { screen: 'settings', tab: 'keys' }); assert.equal(page.rows('helper').length, 7);
  const own = await open('help?tab=keys&now=helper', { settings: { keys: { ...keys, scan: 'F6', strip: 'Alt+F7' } } }); assert.match(own.big, /^F6 shows/); assert.match(own.part('While you are in the game'), /Alt \+ F7/); assert.doesNotMatch(own.text, /Alt \+ K/);
});
test('the keys in this window are the ones the window listens to', { skip }, async () => {
  const { meant } = await ui('frame/keys.mjs'); const page = await open('help?tab=keys&now=helper'); const text = page.part('In this window'); const [ctrl, alt] = [{ ctrlKey: true }, { altKey: true }];
  const ALL = { 'Search Ctrl + F or /': [['search', { key: 'f', ...ctrl }], ['search', { key: '/' }]], 'Pages in the menu Ctrl + 1 to 9': [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ['area', { key: String(n), ...ctrl }]), 'Settings Ctrl +,': [['settings', { key: ',', ...ctrl }]], 'Back and forward Alt + Left or Alt + Right': [['back', { key: 'ArrowLeft', ...alt }], ['forward', { key: 'ArrowRight', ...alt }]], 'Letter size Ctrl + + or Ctrl + −': [['letters', { key: '+', ...ctrl }], ['letters', { key: '-', ...ctrl }]], 'This list F1': [['help', { key: 'F1' }]], 'Close what is open Esc': [['shut', { key: 'Escape' }]] };
  assert.equal(page.rows('here').length, Object.keys(ALL).length); for (const [row, events] of Object.entries(ALL)) { assert.ok(text.includes(row), `${row} | ${text}`); for (const [does, e] of events) assert.equal(meant(e)?.does, does, row); }
  assert.match(fs.readFileSync(file('ui/frame/app.mjs'), 'utf8'), /help: \(\) => nav\.go\(\['help', \{ tab: 'keys', now: 'helper' \}\]\)/);
});
test('the keys on their way: those of the helper are there already', { skip }, async () => {
  const page = await open('help?tab=keys', { answers: { keys: () => [] } }); assert.match(page.big, /^The keys are on their way/); assert.match(page.text, /Read your ranks, finished jobs and money off the game/); assert.equal(mains(page), 0);
  const lost = await open('help?tab=keys', { who: 'new', lists: 'lost' }); assert.match(lost.big, /^The keys could not be loaded Check that this PC is online, then try again\./); assert.equal(lost.main, 'Try again'); await lost.press('Try again'); assert.equal(lost.calls('refresh').length, 1); assert.match(lost.part('In this window'), /Ctrl \+ F/);
  const law = await open('help?tab=law', { who: 'new', lists: 'coming' }); assert.match(law.text, /The list of crimes is on its way\./); const none = await open('help?tab=law', { who: 'new', lists: 'lost' }); assert.match(none.text, /The list of crimes could not be loaded\. Check that this PC is online, then try again\. Try again/); assert.match(none.big, /^Are you wanted\?/);
});

// --- The law ---
const COSTS = { Sabotage: '2 h 47 min', Homicide: '1 h 23 min', 'Destruction of Vehicle': '80,000', 'Aggravated Assault': '64,000', 'Armistice Violation': '40,000', 'Unauthorized Computer Access': '20,000', 'Property Theft': '4,000', 'Reckless Vehicle Operation': '60 min and 50,000', 'Parking Violation': '15 min and 5,000' };
test("the nine crimes in view are in the game's list, with these amounts", { skip }, async () => {
  const page = await open('help?tab=law', playing); assert.equal(page.big, 'You have no CrimeStat It is your wanted level, from 1 to 5.'); assert.equal(page.main, 'What counts as a crime'); sane(page.text); const law = await page.api.law();
  for (const [crime, cost] of Object.entries(COSTS)) { assert.ok(page.text.includes(`${crime} ${cost}`), crime); const c = law.find((x) => x.crime === crime); assert.equal(cost, c.kind === 'felony' ? `${Math.floor(c.prison / 3600)} h ${Math.round((c.prison % 3600) / 60)} min` : `${c.kind === 'impound' ? `${/held for (\d+) minutes/.exec(c.note)[1]} min and ` : ''}${c.fine.toLocaleString('en-US')}`); }
  assert.equal(Object.values(page.data.nine).flat().length, 9);
});
test('a CrimeStat puts the three steps before the list of crimes', { skip }, async () => {
  const before = (api) => api.setCrime(2); const page = await open('help?tab=law', { before }); assert.match(page.big, /^You (are|were) wanted.*: CrimeStat 2/); assert.equal(page.main, 'Show it over the game'); const way = await page.api.coachAnswer('wanted-by-law'); assert.equal(way.steps.length, 3); const card = page.part('Step by step'); for (const step of way.steps) assert.ok(card.toLowerCase().includes(step.toLowerCase()), step); assert.ok(card.includes(plain(way.avoid))); assert.doesNotMatch(page.text, /Ends in prison/); sane(page.text);
  await page.press('What a crime costs'); assert.match(page.text, /Ends in prison/); await page.press('What to do now'); await page.press('Show it over the game'); assert.equal((await page.api.lent()).id, 'wanted-by-law');
});
test('nobody is told they have no CrimeStat before they or the game said so', { skip }, async () => {
  const none = await open('help?tab=law', { who: 'new' }); assert.match(none.big, /^Are you wanted\?/); assert.doesNotMatch(none.text, /You have no CrimeStat/); for (const n of [0, 1, 2, 3, 4, 5]) assert.ok(none.presses.includes(String(n))); assert.equal(mains(none), 0);
  const crimeOf = async (o) => (await open('help?tab=law', o)).big; assert.match(await crimeOf({ game: 'rough', who: 'new' }), /^Are you wanted\?/); assert.match(await crimeOf(playing), /^You have no CrimeStat/); assert.match(await crimeOf({ game: 'later' }), /^You had no CrimeStat 10 h ago/);
  assert.match(await crimeOf({ who: 'new', before: (api) => api.setCrime(0) }), /^You (have|had) no CrimeStat/); assert.match(await crimeOf({ who: 'new', before: (api) => api.setCrime(3) }), /CrimeStat 3/);
});
test('telling the CrimeStat, and taking it back', { skip }, async () => {
  const page = await open('help?tab=law', { who: 'new' }); await page.press('3'); assert.deepEqual(page.calls('setCrime').at(-1), [3]); assert.equal(page.said, 'Noted: CrimeStat 3.'); await page.again(); assert.match(page.big, /CrimeStat 3/); await page.press('0'); assert.equal(page.said, 'Noted: no CrimeStat.'); await page.again(); assert.match(page.big, /no CrimeStat/);
  await page.note.undo(); await page.again(); assert.match(page.big, /CrimeStat 3/);
  const said = await open('help?tab=law', { game: 'later' }); const was = said.big; assert.match(was, /^You had no CrimeStat \d+ h ago/); await said.press('2'); await said.again(); assert.match(said.big, /^You are wanted: CrimeStat 2/); await said.note.undo(); await said.again(); assert.equal(said.big, was, 'Undo gives back when the game said it, too');
});
test('all 38 crimes can be reached, and each has a page of its own', { skip }, async () => {
  const page = await open('help?tab=law&show=all'); const draw = await drawer(page); assert.match(page.big, /^All 38 crimes/); assert.equal(page.main, 'Find a crime'); const law = await page.api.law(); assert.equal(law.length, 38); assert.equal(page.data.list.length, 38); sane(page.text); assert.equal(page.root.querySelectorAll('[data-key="every crime"] tbody .go').length, 7); const seen = new Set();
  for (const c of law) { const { data, text, big } = await draw({ tab: 'law', q: c.crime, id: c.aka, where: c.where.includes('UEE') ? null : c.where[0] }); assert.deepEqual([data.best.crime, data.best.aka, data.best.fine, data.best.prison, String(data.best.where)], [c.crime, c.aka, c.fine, c.prison, String(c.where)]); assert.ok(big.startsWith(c.crime)); sane(text, `${c.crime} ${c.aka}`); seen.add(JSON.stringify([c.crime, c.aka, c.where])); assert.ok(!data.list.some((x) => x.crime === c.crime && x.aka === c.aka && String(x.where) === String(c.where)), `${c.crime} stands below itself`); }
  assert.equal(seen.size, 38); await page.press('Ship taken away'); assert.equal(page.data.list.length, 3); assert.equal(page.view.params.kind, 'impound');
});
test('the list of all crimes has every column of today, and each sorts by a press on its head', { skip }, async () => {
  const page = await open('help?tab=law&show=all'); const all = await page.api.law(); const t = tableOf(page, 'every crime'); assert.deepEqual(t.heads(), ['Crime', 'Kind', 'Fine, in aUEC', 'Prison']); assert.deepEqual(t.names(), all.slice(0, 7).map((c) => c.crime)); assert.match(t.rows()[0], /Prison 2 h 47 min 10,000 merits$/); await page.press('Show 31 more'); assert.equal(t.names().length, 38);
  const known = (id) => all.filter((c) => c[id] != null); const by = (id, way) => [...known(id)].sort((a, b) => (way === 'up' ? a[id] - b[id] : b[id] - a[id])).map((c) => c.crime);
  for (const id of ['fine', 'prison']) for (const way of ['down', 'up']) { t.turn(id); assert.deepEqual(t.names().slice(0, known(id).length), by(id, way), `${id} ${way}, and what has none stands last`); }
  t.turn('name'); assert.deepEqual(t.names(), inOrder(all, (c) => c.crime).map((c) => c.crime)); t.turn('kind'); assert.match(t.rows()[0], / Fine /); assert.match(t.rows().at(-1), /Ship taken away for \d+ min [\d,]+ to get it back$/);
  for (const [kind, heads] of [['Prison 5', ['Crime', 'Prison']], ['Fine 30', ['Crime', 'Fine, in aUEC']], ['Ship taken away 3', ['Crime', 'Kind', 'Fine, in aUEC']]]) { const one = await open('help?tab=law&show=all'); await one.press(kind); assert.deepEqual(tableOf(one, 'every crime').heads(), heads, kind); }
});
test('a crime that counts only in one place says which', { skip }, async () => {
  const page = await open('help?tab=law&show=all'); const draw = await drawer(page); for (const c of (await page.api.law()).filter((x) => x.where.length === 1)) { const { text } = await draw({ tab: 'law', q: c.crime, id: c.aka, where: c.where[0] }); assert.ok(text.includes(`Only in ${c.where[0]}`), c.crime); }
  const { data, text } = await draw({ tab: 'law', q: 'Battery (First Degree)' }); assert.equal(data.best.fine, 40000); assert.match(text, /Only in Klescher Rehabilitation\. 160,000 aUEC/);
  const goods = await draw({ tab: 'law', q: 'Trafficking of Class B Controlled Substance' }); assert.ok(goods.big.endsWith('Carrying more than 0.125 SCU of Maze, Neon or Altruciatoxin.')); assert.match(goods.text, /Neon Only in ArcCorp and Hurston Dynamics\./);
});
test('murder, hacking and stealing find their crimes by their other names', { skip }, async () => {
  const page = await open('help?tab=law&q=murder'); assert.match(page.big, /^Homicide 1 h 23 min/); assert.equal(page.main, "I'm in prison"); const draw = await drawer(page); for (const [q, crime] of [['hacking', 'Unauthorized Computer Access'], ['theft', 'Property Theft'], ['SLAM', 'Trafficking of Class A Controlled Substance']]) { const { data } = await draw({ tab: 'law', q }); assert.ok([data.best, ...data.list].some((c) => c.crime === crime), q); }
  const none = await draw({ tab: 'law', q: 'zebra' }); assert.match(none.big, /^No crime fits "zebra"/); const hits = await page.find('murder'); assert.equal(hits[0].name, 'Homicide'); assert.equal(hits[0].address[1].q, 'Homicide');
});
test('stealing and drugs find their crimes too', { skip }, async (t) => {
  const { api } = await open('help?tab=law'); const [stolen, drugs] = [await api.law({ q: 'stealing' }), await api.law({ q: 'drugs' })]; if (!stolen.length || !drugs.length) return t.skip('law({ q }) does not know these words yet (needs/service.md)'); assert.ok(stolen.some((c) => c.crime === 'Property Theft')); assert.ok(drugs.some((c) => /Controlled Substance/.test(c.crime)));
});
test('how fines and prison work: six questions, one answer open at a time', { skip }, async () => {
  const page = await open('help?tab=law&show=how'); assert.match(page.big, /^How fines and prison work/); assert.match(page.text, /It costs the amount in the list and counts as more serious/); await page.press('How does prison work?'); assert.match(page.text, /One merit is one second of your time/); assert.doesNotMatch(page.text, /It costs the amount in the list and counts as more serious/); await page.press('Prison, and the ways out'); assert.deepEqual(page.went, { screen: 'help', tab: 'guide', id: 'Klescher Rehabilitation Facility (Aberdeen)' });
});

// --- The guides ---
const NEW = 'Guide:New Player Guide'; const left = (heading, piece = 0) => ({ before: (api) => api.setReading({ title: NEW, heading, piece }) });
test('the guide you read last is the answer, and opens where you stopped', { skip }, async () => {
  const first = await open('help?tab=guides'); assert.equal(first.big, 'Start with the New Player Guide'); assert.equal(first.main, 'Open it'); assert.match(first.text, /Turn on Guide me/); sane(first.text); await first.press('Turn on Guide me'); assert.deepEqual(first.calls('coachSet').length + first.calls('setSettings').length > 0, true);
  const page = await open('help?tab=guides', left('Taking off', 1)); assert.equal(page.big, 'Read on in the New Player Guide You were at "Taking off". It is saved, so it opens without the wiki.'); assert.equal(page.main, 'Read on'); sane(page.text); await page.press('Read on'); assert.equal(page.went.tab, 'guide'); assert.equal(page.went.id, NEW);
  const guide = await open(`help?tab=guide&id=${NEW}&on=1`, left('Taking off', 1)); assert.match(guide.big, /^New Player Guide Taking off Page 2 of \d$/); const again = await open('help?tab=guide', left('Taking off', 1)); assert.match(again.big, /^New Player Guide /);
});
test('no guide is lost, and each has a picture that is there', { skip }, async () => {
  const page = await open('help?tab=guides'); const draw = await drawer(page); const all = await page.api.guides(); const { leadOf } = await ui('pages/shared-help.mjs'); const { PHOTOS } = await ui('parts/index.mjs'); const known = await drawings(); assert.equal(all.length, 40); assert.equal(page.data.groups.length, 7); let seen = 0;
  for (const { name: group, count: n } of page.data.groups) { const { data, el, text } = await draw({ tab: 'guides', group }); const these = all.filter((g) => g.group === group); assert.equal(these.length, n); assert.deepEqual([data.lead, ...data.others].map((g) => g.title).sort(), these.map((g) => g.title).sort()); const [first, photo] = leadOf(group); assert.equal(data.lead.title, first); assert.ok(PHOTOS.includes(photo), photo); assert.ok(text.includes(group)); assert.doesNotMatch(text, /\brep\b/); assert.ok(text.includes(data.lead.name)); sane(text, group); assert.ok(el.querySelectorAll('[data-key="guides"] .row').length > 0); seen += n; }
  assert.equal(seen, 40); const looks = /const LOOKS = \{([^]*?)\n\};/.exec(fs.readFileSync(file('ui/pages/help-guides.mjs'), 'utf8'))[1]; for (const [, a, b, look] of looks.matchAll(/(?:'([^']+)'|(\w+)): '(\w+)'/g)) { assert.ok(all.some((g) => g.title === (a ?? b)), a ?? b); assert.ok(known.has(look), look); }
  const hits = await page.find('mining'); assert.ok(hits.rows.some((r) => r.address[1].id === 'Guide:Mining')); assert.deepEqual((await page.find('zebra')).rows, []); await page.press('Making money 6'); assert.match(page.text, /Quantum|Mining/); assert.equal(page.view.params.group, 'Making money');
});
test('a guide that is old or unfinished says so in a badge', { skip }, async () => {
  const page = await open('help?tab=guides'); const draw = await drawer(page); const told = (await page.api.guides()).filter((g) => g.state); assert.equal(told.length, 6); for (const g of told) { const { el } = await draw({ tab: 'guides', group: g.group }); el.querySelectorAll('button').find((b) => /^Show \d+ more/.test(words(b)))?.click(); const card = el.querySelectorAll('[data-key="lead"], .row').find((x) => words(x).startsWith(g.name)); assert.ok(card, g.name); assert.match(words(card), new RegExp(`^${g.name.replace(/[()&]/g, '.')} ${g.state}\\b`)); }
});
test('without the wiki the saved guides can be told from the others by a word', { skip }, async () => {
  const page = await open('help?tab=guides', { lists: 'down' }); const lead = words(page.root.querySelector('[data-key="lead"]')); assert.match(lead, /unfinished saved/); assert.equal(times(page.text, 'not saved'), page.data.others.length); const up = await open('help?tab=guides'); assert.doesNotMatch(up.text, /not saved/);
});

// --- One guide ---
const count77 = (t) => t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
test('no page of a guide has more than 152 words, and no piece more than 77 or an end inside a sentence', { skip }, async () => {
  const page = await open(`help?tab=guide&id=${NEW}`); const { parts } = page.data; assert.equal(parts.length, 36); const draw = await drawer(page); let n = 0;
  for (const [part, p] of parts.entries()) for (const [piece, t] of p.pieces.entries()) { n++; assert.ok(count77(t) <= 77, `${p.heading} ${piece}`); if (piece) assert.doesNotMatch(t, /^(?!mobiGlas)[a-z]/, `${p.heading} ${piece}`); const { text, big } = await draw({ tab: 'guide', id: NEW, part, piece }); assert.ok(big.startsWith(`New Player Guide ${p.heading ?? 'Introduction'}`)); assert.ok(count(text) <= 168, `${p.heading} ${piece}: ${count(text)}`); const at = t.split('\n')[0].replace(/^\s*(-|\d+\.) /, '').split(' ').slice(0, 5).join(' '); assert.ok(text.includes(at.replace(/\s+/g, ' ')), at); } assert.equal(n, 78);
});
test('a guide in pieces has every word of the page', { skip }, async () => {
  const page = await open(`help?tab=guide&id=${NEW}`); const seen = []; for (let i = 0; i < 90; i++) { seen.push(`${page.data.part}.${page.data.piece}`); if (/^Back to the guides/.test(page.main)) break; await page.press(page.main); }
  assert.deepEqual(seen, page.data.parts.flatMap((p, a) => p.pieces.map((_, b) => `${a}.${b}`))); assert.equal((await page.api.reading()).heading, page.data.parts.at(-1).heading); await page.press('One page back'); assert.equal(`${page.data.part}.${page.data.piece}`, seen.at(-2)); await page.press('Show it all'); assert.match(page.big, /The whole guide/); const all = page.text.replace(/[\s[\]]/g, ''); for (const p of page.data.parts) for (const t of p.pieces) for (const line of t.split('\n')) { const said = line.replace(/^\s*(-|\d+\.) |[[\]]/g, '').replace(/\s/g, ''); assert.ok(all.includes(said), line); }
});
test('each piece shows where its text comes from, and the licence', { skip }, async () => {
  const page = await open(`help?tab=guide&id=${NEW}&part=8&piece=1`); assert.match(page.text, /From the Star Citizen Wiki, CC BY-SA 4\.0, shortened, layout changed/); await page.press('CC BY-SA 4.0'); assert.match(page.opened.at(-1), /creativecommons\.org\/licenses\/by-sa\/4\.0/); await page.press('Star Citizen Wiki'); assert.match(page.opened.at(-1), /starcitizen\.tools\/Guide:New_Player_Guide/);
  assert.match(page.text, /Last changed \d+ months ago/); assert.match(page.root.querySelector('time').getAttribute('aria-label'), /^\d+ months ago, on \d+ [A-Z][a-z]+ 20\d\d$/);
});
test('the numbers of a list go on after a cut', { skip }, async () => {
  const page = await open(`help?tab=guide&id=${NEW}`); const g = await page.api.guide(NEW); const cut = await open(`help?tab=guide&id=${NEW}&part=0&piece=1`, { answers: { guide: async () => ({ ...g, parts: [{ heading: 'Selling', level: 2, chapter: null, pieces: ['1. Land.\n2. Unload.', '3. Sell.\n4. Leave.'] }] }) } });
  const list = cut.root.querySelectorAll('ol li'); assert.equal(list.length, 2); assert.deepEqual(list.map((li, i) => Number(li.getAttribute('value') ?? li.value ?? i + 1)), [3, 4]);
});
test('without internet a guide and the page about the helper say so, and blame no site', { skip }, async () => {
  const { api } = await open('help'); const all = await api.sources(); const answers = (offline) => ({ sources: () => all.map((s) => ({ ...s, error: offline ? 'offline' : 'HTTP 503', offline })), guide: () => null });
  assert.match((await open('help?tab=guide&id=CrimeStat', { answers: answers(true) })).big, /^CrimeStat No internet/); assert.match((await open('help?tab=guide&id=CrimeStat', { answers: answers(false) })).big, /^CrimeStat The wiki isn't answering/);
  const about = (await open('help?tab=helper', { answers: answers(true) })).text; assert.match(about, /No internet\. You see what was saved\./); assert.doesNotMatch(about, /answering right now/); assert.match((await open('help?tab=helper', { answers: answers(false) })).text, /No site is answering right now/);
});
test('a guide that is gone, one that does not load, and one on its way', { skip }, async () => {
  const gone = await open('help?tab=guide&id=Nobody knows'); assert.equal(gone.big, 'No guide is called that The 40 guides stand on one page.'); assert.equal(gone.main, 'Back to the guides'); await gone.press('Back to the guides'); assert.equal(gone.went.tab, 'guides');
  const lost = await open('help?tab=guide&id=CrimeStat'); assert.match(lost.big, /^CrimeStat (No internet|The wiki isn't answering) This page could not be loaded\./); assert.equal(lost.main, 'Try again'); const before = lost.calls('guide').length; await lost.press('Try again'); await lost.settled(); assert.ok(lost.calls('guide').length > before || lost.asked.includes('guide')); assert.equal(await lost.api.reading(), null, 'what never opened is not written down as read');
  const draw = await drawer(lost); let [asks, news] = [0, 0]; const slow = { call: (name, ...a) => (name === 'guide' ? (asks++, new Promise((done) => { setTimeout(done, 700, null); })) : lost.view.call(name, ...a)), again: () => { news++; } }; const coming = await draw({ tab: 'guide', id: 'Refueling' }, 'tall', slow);
  assert.equal(coming.big, 'Refueling Getting the page from the wiki. It takes a few seconds and is saved then.'); assert.equal(coming.el.querySelectorAll('.main').length, 0); await new Promise((done) => { setTimeout(done, 600); }); assert.equal(news, 1); const then = await draw({ tab: 'guide', id: 'Refueling' }, 'tall', slow); assert.match(then.big, /could not be loaded/); assert.equal(asks, 1, 'a wiki that does not answer is not asked again and again');
});
test('a saved copy and a warning of the wiki stand above the text', { skip }, async () => {
  const page = await open(`help?tab=guide&id=${NEW}`); const g = await page.api.guide(NEW); const old = await open(`help?tab=guide&id=${NEW}`, { answers: { guide: async () => ({ ...g, outdated: true, error: 'offline', savedAt: page.data.saved ?? g.savedAt }) } }); assert.match(old.text, /This is the saved copy from .+ A newer one could not be loaded\./); assert.match(old.text, /The wiki itself says that parts of this may be out of date\./);
});

// --- About the helper ---
test('the page about the helper says the same ages as the program', { skip }, async () => {
  const { OFTEN } = await ui('pages/shared-help.mjs'); const { SOURCES } = require('../src/data/sources.js'); const own = new Set();
  for (const [name, often, hours, lists] of OFTEN) { for (const l of lists) { const s = SOURCES.find((x) => x.name === l); assert.ok(s, l); assert.ok(s.maxAgeHours <= hours && s.maxAgeHours >= (/ to /.test(often) ? 48 : hours), `${l}: ${s.maxAgeHours}`); own.add(l); } assert.match(often, { 2: /^every 2 hours$/, 6: /^every 6 hours$/, 24: /^once a day$/, 72: /^every 2 to 3 days$/, 168: /^once a week$/, 720: /^once a month$/ }[hours], name); }
  const sources = fs.readFileSync(file('main.js'), 'utf8'); assert.match(sources, /REFRESH_MS = 30 \* 60000;/); assert.match(sources, /setInterval\(refresh, REFRESH_MS\)/); const page = await open('help?tab=helper&show=age'); assert.match(page.big, /^Prices are at most a day old, plus the age of the report/); sane(page.text);
});
test('nothing on the page promises more than the program does', { skip }, async () => {
  const page = await open('help?tab=helper', playing); assert.equal(page.big, 'It looks and listens It never touches your game.'); assert.equal(page.main, 'Show me the switches'); sane(page.text); for (const words_ of ['presses a key or moves the mouse for you', "reads the game's memory or files", 'tells the game to do anything']) assert.ok(page.part('It never').includes(words_));
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : /\.(c?js|mjs|cs|ps1)$/.test(e.name) ? [path.join(dir, e.name)] : [])); const code = walk(file('')); assert.ok(code.length > 60);
  for (const f of code) { const text = fs.readFileSync(f, 'utf8'); for (const bad of [/\bSendInput\b/, /\bkeybd_event\b/, /\bmouse_event\b/, /\bSetCursorPos\b/, /\bSendKeys\b/, /\bPostMessage[AW]?\(/, /\bReadProcessMemory\b/, /\bWriteProcessMemory\b/, /\bOpenProcess\b/, /robotjs|nut-?js/, /Game\.log/i]) assert.doesNotMatch(text, bad, `${path.basename(f)}: ${bad}`); }
});
test('what is off is not said to be on', { skip }, async () => {
  const hover = (more) => ({ hoverStatus: async () => ({ state: 'watching', on: true, keys: {}, message: null, last: null, seen: null, ...more }) }); const part = async (o, title) => (await open('help?tab=helper', o)).part(title);
  assert.match(await part({ ...playing, answers: hover({}) }, 'It looks'), /^It looks On At the picture on your screen/); assert.match(await part({ ...playing, answers: hover({ on: false }) }, 'It looks'), /^It looks Off At your screen only when you press one of its keys/); assert.match(await part({ ...playing, answers: hover({ state: 'stopped' }) }, 'It looks'), /^It looks Stopped At nothing right now/);
  assert.match(await part(playing, 'It listens'), /^It listens On To what the game tells/); assert.match(await part({ game: 'off' }, 'It listens'), /^It listens Off To nothing right now/); assert.match(await part({ game: 'key' }, 'It listens'), /^It listens On, no passphrase/); assert.match(await part({ game: 'away' }, 'It listens'), /^It listens On, no answer/);
  assert.match(await part({ lists: 'down' }, 'It asks the web'), /answering right now/); assert.doesNotMatch(await part({}, 'It asks the web'), /answering right now/);
});
test('the five questions about the helper each have their answer', { skip }, async () => {
  const VIEWS = [['age', 'How old can the data be?', /^Prices are at most a day old/, 'See how old mine are', 'data'], ['worked', 'What is worked out?', /^Flight times and most pay are worked out/, 'Where the data comes from', 'data'], ['allowed', 'Is this allowed?', /^Listening yes, about the panel there is no official word/, 'Show me the switches'], ['wrong', 'The helper acts up', /^Settings says what is wrong/, 'Does everything work?'], ['does', 'What it does', /^It looks and listens/, 'Show me the switches']];
  const page = await open('help?tab=helper', playing); for (const [, door, big, main] of VIEWS) { await page.press(door); assert.match(page.big, big); assert.equal(page.main, main); assert.equal(mains(page), 1); sane(page.text, door); } await page.press('The helper acts up'); assert.equal(page.rows('wrong').length, 5); await page.press("The game isn't answering"); assert.deepEqual(page.went, { screen: 'settings', tab: 'game' });
  for (const [show, , , main, to] of VIEWS) { const one = await open(`help?tab=helper&show=${show}`, playing); await one.press(main); assert.equal(one.went.screen, 'settings'); assert.equal(one.went.tab, to, show); }
});

// --- Keys, presses and the way back ---
const PAGES = ['help', 'help?tab=list&part=trouble', 'help?tab=list&part=word', 'help?tab=answer&id=hurt-or-bleeding', 'help?tab=answer&id=scu', 'help?tab=keys', 'help?tab=keys&now=helper', 'help?tab=law', 'help?tab=law&show=how', 'help?tab=guides', `help?tab=guide&id=${NEW}`, 'help?tab=helper'];
test('after the large line the next key press is the main button, or the list the question is about', { skip }, async () => {
  for (const address of PAGES) { const page = await open(address, playing); const all = page.root.querySelectorAll('h1, a[href], button, input, [tabindex="0"]').filter((x) => x.checkVisibility() && (x.localName === 'h1' || x.getAttribute('tabindex') !== '-1')); const at = all.findIndex((x) => x.localName === 'h1'); assert.ok(at >= 0, address); const next = all.slice(at + 1).find((x) => x.localName !== 'h1'); assert.ok(/tab=list/.test(address) ? next.closest('.r-one') : next.matches('.main'), `${address}: ${words(next)}`); assert.equal(mains(page), 1, address); }
});
test('everything one can press in an answer leads to a page that is there', { skip }, async () => {
  const { pieces } = await ui('pages/shared-help.mjs'); const { renew, seat } = await ui('frame/doors.mjs'); const { api, now } = await open('help'); const ids = new Set((await api.coachHelp({})).rows.map((r) => r.id)); let n = 0;
  const good = ([screen, params = {}], from) => { n++; const at = renew(screen, params); const v = seat(at.screen ?? at[0], at.params ?? at[1]); assert.ok(v?.page, `${from}: ${screen} ${JSON.stringify(params)}`); if (params.id && ['answer', 'list'].includes(params.tab)) assert.ok(ids.has(params.id), `${from}: ${params.id}`); };
  for (const id of ids) { const p = pieces(await api.coachAnswer(id), now()); for (const x of [p.lead, p.second, ...(p.on ?? [])].filter(Boolean)) { if (x.out) { assert.match(x.go, /^https:\/\/status\.robertsspaceindustries\.com\//); n++; } else good(x.go, id); } } assert.ok(n > 600, `${n}`);
});
test('the way back brings the list back as it was', { skip }, async () => {
  const page = await open('help'); page.follows = true; await page.press('How do I …?'); assert.equal(page.view.params.tab, 'list'); const [first, second] = page.rows('answers'); await page.press(second); const was = [page.big, page.region('left')]; assert.notEqual(first, second); const [on] = page.root.querySelectorAll('.r-two a').filter((x) => x.checkVisibility()); assert.ok(on, page.region('right')); await page.press(words(on), { inside: page.root.querySelector('.r-two') });
  assert.notEqual(page.big, was[0]); await page.back(); assert.deepEqual([page.big, page.region('left')], was); await page.back(); assert.match(page.big, /^Say what happened/);
});
test('Law, Keys and the guide go back to where one was in them', { skip }, async () => {
  const page = await open('help?tab=law&show=all'); page.follows = true; await page.press('Prison 5'); const crimes = tableOf(page, 'every crime'); assert.equal(crimes.names()[0], 'Sabotage'); crimes.turn('name'); const list = crimes.names(); assert.equal(list.length, 5); assert.equal(list[0], 'Abandoning Klescher Equipment'); await page.press('Homicide'); assert.match(page.big, /^Homicide/); await page.back(); assert.deepEqual(crimes.names(), list); // what was picked and how it was sorted
  const keys = await open('help?tab=keys'); keys.follows = true; await keys.press('Fighting'); const big = keys.big; await keys.press('Find another key'); assert.equal(keys.searched, ''); await keys.press('This helper'); await keys.press('Pick other keys'); await keys.back(); assert.notEqual(keys.big, big); assert.match(keys.text, /While you are in the game/);
});
test('all pages hold in the narrow window and with letters of 125 %', { skip }, async () => {
  for (const address of PAGES) { const page = await open(address, { ...playing, form: 'narrow' }); assert.equal(mains(page), 1, address); sane(page.text, address); assert.equal(page.root.querySelectorAll('h1').filter((x) => x.checkVisibility()).length, 1, address); }
  const list = await open('help?tab=list&part=trouble&id=ship-gone', { form: 'narrow' }); assert.match(words(list.root.querySelector('.r-two h1, .r-two h2')), /^My ship is gone/); assert.ok(list.root.querySelector('.columns.lists.opened'), 'only the answer is there'); await list.press('Back to the list'); assert.ok(list.root.querySelector('.columns.lists.closed')); assert.ok(list.rows('answers').length > 0);
});

// --- What fresh eyes found ---
test('what is picked far down on a page begins at the top, and Back leads to where one was', { skip }, async () => {
  const list = await open('help?tab=list&part=trouble'); await list.press('My ship 10'); assert.deepEqual(list.went, { screen: 'help', tab: 'list', part: 'trouble', kind: 'my ship' });
  const keys = await open('help?tab=keys'); await keys.press('Fighting'); await keys.press('Fighting in your ship'); assert.equal(keys.went.tab, 'keys'); assert.equal(keys.went.now, 'dogfight');
  const guide = await open(`help?tab=guide&id=${NEW}`); await guide.press('Main menu'); assert.equal(guide.went.tab, 'guide'); assert.ok(+guide.went.part > 0); assert.ok(guide.calls('setReading').length > 0);
});
test('nobody is sent to the card over the game when the game does not run', { skip }, async () => {
  const { NO_GAME } = await ui('pages/shared-help.mjs'); const { api } = await open('help'); const ids = (await api.coachHelp({})).rows.map((r) => r.id);
  for (const id of NO_GAME) { assert.ok(ids.includes(id), id); for (const game of ['off', 'playing']) { const page = await open(`help?tab=answer&id=${id}`, { game }); assert.ok(page.main, id); assert.doesNotMatch(page.text, /over the game/, id); } }
  const page = await open('help?tab=answer&id=disconnected-30k'); await page.press('Open the status page'); assert.deepEqual(page.calls('openLink').at(-1).flat().slice(-1), ['https://status.robertsspaceindustries.com/']);
});
test('a pressed card says whether the game shows it now', { skip }, async () => {
  for (const [game, says] of [['playing', 'Shown over the game'], ['off', 'Comes up in the game']]) { const page = await open('help?tab=answer&id=hurt-or-bleeding', { game }); await page.press('Show it over the game'); await page.again(); assert.equal(page.main, says); assert.ok(page.presses.some((p) => /Stop this way/.test(p))); }
});
test('the note about the window of the game comes once', { skip }, async () => {
  const said = async (form) => { const page = await open('help?tab=answer&id=ship-gone', { ...playing, form }); await page.press('Show it over the game'); const { said } = page; await page.again(); return [/borderless/.test(said ?? ''), /borderless/.test(page.text)]; };
  await said('tall'); assert.equal((await said('tall'))[0], false); assert.deepEqual(await said('narrow'), [false, true]);
});
test('a ship that is gone leads to My ship, renting one to Ships', { skip }, async () => {
  const { leads } = await ui('pages/shared-help.mjs'); const { api } = await open('help'); for (const { id } of (await api.coachHelp({})).rows) { const a = await api.coachAnswer(id); if (a.go?.screen !== 'ships') continue; assert.equal(leads(a.go, id).words, ['rent-ship', 'buy-ship'].includes(id) ? 'Ships' : 'My ship', id); }
});
test('the main button of a word or a mistake is something to do', { skip }, async () => {
  const page = await open('help?tab=answer&id=scu'); const draw = await drawer(page); const { rows } = await page.api.coachHelp({}); const wrong = new Set(rows.filter((r) => r.part === 'mistake').map((r) => plain(r.title)));
  for (const { id } of rows) { const { el } = await draw({ tab: 'answer', id }); const [b] = el.querySelectorAll('.main'); if (b) assert.ok(!wrong.has(words(b)), `${id}: ${words(b)}`); }
});
test('odd addresses show a page, never nothing', { skip }, async () => {
  for (const [address, big] of [['help?tab=list&part=nothing', /^What is wrong/], ['help?tab=list&part=', /^What is wrong/], ['help?q=%20%20', /^Say what happened/], ['help?tab=keys&now=constructor', /key/i], ['help?tab=keys&now=toString', /key/i], ['help?tab=law&q=%20', /CrimeStat/]]) { const page = await open(address); assert.match(page.big, big, address); }
  const z = await open('help?tab=list&part=word&letter=Zz'); assert.ok(z.rows('answers').length > 0);
});
test('Connect to the game is offered while nothing ever came over the line', { skip }, async () => {
  for (const [game, there] of [['off', true], ['key', true], ['away', true], ['later', false], ['playing', false]]) assert.equal(/Connect to the game/.test((await open('help', { game })).text), there, game);
});
test('Guides opens with the group one came from', { skip }, async () => {
  await open('help?tab=answer&id=disconnected-30k'); const page = await open('help?tab=guides'); assert.equal(page.data.open ?? page.data.group ?? 'When something breaks', 'When something breaks'); assert.match(page.region('right') + page.region('cards'), /Connection/); await open('help?tab=answer&id=hurt-or-bleeding');
});
test('the strange words of an answer explain themselves, three at most, and every page says where it knows things from', { skip }, async () => {
  const { STRANGE } = await ui('pages/shared-help.mjs'); const page = await open('help?tab=answer&id=hurt-or-bleeding'); const { rows } = await page.api.coachHelp({}); const own = new Set(rows.filter((r) => r.part === 'word').map((r) => r.id)); for (const id of STRANGE) assert.ok(own.has(id), id);
  const draw = await drawer(page); let n = 0; for (const { id } of rows) { const { el } = await draw({ tab: 'answer', id }); const dotted = el.querySelectorAll('.term').length; assert.ok(dotted <= 3, `${id} ${dotted}`); n += dotted; } assert.ok(n > 40, `${n}`);
  for (const address of PAGES) { const p = await open(address); assert.ok((await p.module.draw(p.view, p.data)).about?.lines.length, address); }
});
test('the law stands before two doors, not before five lamps', { skip }, async () => { const page = await open('help?tab=law'); assert.equal(page.module.draw(page.view, page.data).scene, 'doors'); });
test('in a small window what was noted stands on the page and can be taken back, no note lies over it', { skip }, async () => {
  const page = await open('help?tab=law', { form: 'narrow' }); await page.press('3', { inside: page.root.querySelector('[data-key="crime"]') }); await page.again(); assert.match(page.text, /Noted: CrimeStat 3\./); assert.doesNotMatch(page.said ?? '', /Noted/); await page.press('Undo'); await page.again(); assert.equal((await page.api.you()).crime?.is ?? page.data.crime.is, 0); assert.doesNotMatch(page.text, /Noted/);
});
test('beside the steps, high up on the picture, the folds have a card of their own', { skip }, async () => {
  for (const [form, cards] of [['wide', 2], ['tall', 1]]) { const page = await open('help?tab=list&part=trouble&id=hurt-or-bleeding', { ...playing, form }); assert.equal(page.el.querySelectorAll('.card').length, cards, form); }
});
