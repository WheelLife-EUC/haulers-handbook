'use strict';
// The last sessions of play as the player sees them: one line on Home, the list under About you, and what one of them holds.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');

const MIN = 60000; const HOUR = 60 * MIN; const NOW = 1798099373644; // the time of the sample data
const act = (key, work, got, played, perHour, before = 0) => ({ key, work, got, played, before, perHour });
const LAST = {
  began: NOW - 4 * HOUR, ended: NOW - 110 * MIN, played: 130 * MIN, earned: 184000, spent: 12500, cargo: 60000, best: { work: 'Hauling for Covalex', perHour: 95000, of: 2 },
  acts: [act('job|Hauling|Covalex', 'Hauling for Covalex', 140000, 88 * MIN, 95000), act('run', 'Trade runs', 40000, 30 * MIN, 48000, 20 * MIN), act('other', 'other', 4000, 0, null)],
};
const older = (i, more) => ({ ...LAST, began: LAST.began - i * 24 * HOUR, ended: LAST.ended - i * 24 * HOUR, spent: 0, best: null, ...more });
const answers = (last, rows = [LAST]) => ({ sessions: () => ({ last, rows, soon: null }) });

test('Home says what the last session brought, leads to the list, and puts it away', { skip }, async () => {
  const page = await open('home', { answers: answers(LAST) });
  assert.match(page.text, /Your last session: 2 h 10 min, 184,000 aUEC earned\.? Best: hauling for Covalex, about 95,000 an hour/);
  await page.press('Show me'); assert.deepEqual(page.went, { screen: 'progress', tab: 'you', part: 'sessions' });
  let away = null; const other = await open('home', { answers: { ...answers(LAST), setSessionAway: (began) => { away = began; return null; } } });
  await other.press('Got it'); assert.equal(away, LAST.began);
});
test('it says no more than is known: no best of one, nothing earned, and nothing without a session', { skip }, async () => {
  const text = async (last) => (await open('home', { answers: answers(last) })).text;
  assert.match(await text({ ...LAST, best: { ...LAST.best, of: 1 } }), /184,000 aUEC earned\.? Hauling for Covalex, about 95,000 an hour/);
  const none = await text({ ...LAST, earned: 0, best: null }); assert.match(none, /2 h 10 min, nothing earned/); assert.doesNotMatch(none, /an hour Show me|Best:/);
  assert.match(await text({ ...LAST, earned: -9000, best: null }), /9,000 aUEC lost/);
  assert.doesNotMatch(await text(null), /last session/);
});
test('Home stays short with it, in every form of the window', { skip }, async () => {
  for (const form of ['wide', 'tall', 'narrow']) { const page = await open('home', { form, answers: answers(LAST) }); assert.match(page.text, /Your last session/, form); assert.ok(page.count <= 225, `${form}: ${page.count}`); }
});
test('About you has the last three, the others one press further, and each opens', { skip }, async () => {
  const page = await open('progress?tab=you', { answers: answers(null, [LAST, ...[1, 2, 3, 4].map((i) => older(i))]) });
  assert.equal(page.rows('sessions').length, 3); assert.match(page.rows('sessions')[0], /2 h 10 min Best: hauling for Covalex, about 95,000 an hour; 12,500 spent 184,000 aUEC/);
  assert.match(page.part('Your last sessions'), /Show 2 more/);
  const at = page.root.querySelectorAll('.go').find((b) => /2 h 10 min/.test(b.textContent)); at.click(); await page.again?.();
  assert.match(globalThis.document.querySelector('.pop')?.textContent ?? '', /Hauling for Covalex.*1 h 28 min, about 95,000 an hour.*140,000.*Trade runs.*30 min and 20 min the time before, about 48,000 an hour.*Other.*What fits no work you followed.*4,000.*Spent.*12,500.*Cargo not sold yet.*60,000.*Worked out from your money/s);
});
test('without a session About you is silent, and only who came for the list reads why', { skip }, async () => {
  assert.doesNotMatch((await open('progress?tab=you', { answers: answers(null, []) })).text, /last sessions/);
  assert.match((await open('progress?tab=you&part=sessions', { answers: answers(null, []) })).text, /Your last sessions None yet\. One stands here after/);
});
test('Settings says that the sessions are kept, and deletes them with what the game told', { skip }, async () => {
  const page = await open('settings?tab=saved', { answers: { saved: () => [{ kind: 'told', bytes: null, count: 2, at: NOW, restorable: null, what: ['money', 'sessions'] }] } });
  assert.match(page.text, /What the game told money and last sessions/); await page.press('Delete: What the game told'); assert.match(page.text, /Delete money and last sessions, and all noted amounts\?/);
});
