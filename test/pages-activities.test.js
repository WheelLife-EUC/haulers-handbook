'use strict';
// Activities: the pick for now and the three tiers, each opened as the frame opens it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip, words } = require('./page.cjs');
const NAMES = { top: 7, second: 11, third: 12 };

test('each tier lists all of its things, with danger, what they give and whether one is ready', { skip }, async () => {
  for (const [tab, n] of Object.entries(NAMES)) {
    const page = await open(`activities?tab=${tab}`, { game: 'playing' }); assert.deepEqual(page.tabs, ['Something for me now', 'Top tier', 'Second tier', 'Third tier', 'Wikelo']); const rows = page.rows(`tier ${tab}`); assert.equal(rows.length, n, tab);
    for (const r of rows) { assert.match(r, /safe|risk|danger/i, r); assert.match(r, /Gives |Pays /, r); assert.match(r, /Ready|Missing|Check first|Only when|Done/, r); } assert.equal(page.main, 'Pick one for me');
  }
});

test('a press on a row opens the page that has every step, and Back leads home again', { skip }, async () => {
  const page = await open('activities?tab=top', { game: 'playing' }); await page.press('Kill the worm'); assert.deepEqual(page.went, { screen: 'progress', tab: 'goal', id: 'worm' }); await page.back(); assert.equal(page.went.screen, 'activities');
  await page.press('Goods for the Getting'); assert.equal(page.went.screen, 'jobs'); assert.equal(page.went.tab, 'job');
});

test('Map leads to its drawn way, and from there it goes over the game and the goal is started', { skip }, async () => {
  const row = await open('activities?tab=top', { game: 'playing' }); await row.press('Map of the way: Free Orison (Siege of Orison)'); assert.equal(row.went.tab, 'map'); const page = await open(row.went, { game: 'playing' }); await page.press('Guide me there');
  assert.deepEqual(page.calls('startGoal'), [['siege-orison', true]]); assert.equal(page.api.followed().id, 'siege-orison');
});

test('the gold says what the list says, and gold as goods keeps the age of its prices', { skip }, async () => {
  const page = await open('activities?tab=top', { game: 'playing' }); const gold = page.part('Gold runs'); assert.match(gold, /Players reported gold here before 5\.0\. The job list only says cargo\./); assert.match(gold, /33,000/); if (/Trading in Gold/.test(gold)) assert.match(gold, /Prices .+ old|Prices from/);
  await page.press('Set the clock'); assert.deepEqual(page.went, { screen: 'progress', tab: 'timers', part: 'hangar' });
});

test('once the clock is set, the top tier shows the five lights and counts down', { skip }, async () => {
  const page = await open('activities?tab=top', { game: 'playing', before: (api) => api.hangarSeen('turnedGreen', 3) }); assert.ok(page.root.querySelector('.r-left .lights'), page.region('left')); assert.match(page.region('left'), /The hangar opens in 48 min/); assert.ok(page.presses.includes('When it opens again'));
});

test('something for me now shows one, another, and listens to the choices', { skip }, async () => {
  const page = await open('activities', { game: 'playing' }); assert.equal(page.tab, 'Something for me now'); const one = words(page.root.querySelector('h1')); await page.press('Show me another'); assert.notEqual(words(page.root.querySelector('h1')), one);
  assert.equal(page.main, 'Show me every step'); assert.ok(page.presses.includes('Show it over the game')); assert.match(page.region('foot'), /The more people, gear, time and danger/);
  const none = await open('activities?tier=top&risk=1', { game: 'playing' }); assert.match(none.big, /Nothing fits these choices/); await none.press('Clear all filters'); assert.doesNotMatch(none.big, /Nothing fits/);
});

test('Home leads there with one short line', { skip }, async () => { const page = await open('home', { game: 'playing' }); await page.press('Something fun'); assert.equal(page.went.screen, 'activities'); });
