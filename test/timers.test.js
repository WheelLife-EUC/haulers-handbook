'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createBook } = require('../src/data/book');
const part = require('../src/api/timers');
const { waitOf } = require('../src/data/missions');
const temp = require('./temp.cjs');

const MIN = 60000;
const START = Date.parse('2026-12-23T12:00:00Z');
/** The timers with a notebook of their own and a clock that only moves when told to. */
function make(saved = null) {
  const file = path.join(temp(), 'book.json');
  if (saved) fs.writeFileSync(file, JSON.stringify(saved));
  const clock = { now: START, news: [] };
  const book = createBook(file);
  const { api, hover } = part({ book, now: () => clock.now, emit: (event) => clock.news.push(event) });
  return { ...api, ...hover, clock, later: (minutes) => { clock.now += minutes * MIN; }, book, file };
}
const brief = (rows) => rows.map((t) => [t.text, Math.round(t.left / MIN), t.over]);

test('a timer counts down and stays until it is taken away', () => {
  const t = make();
  assert.deepEqual(t.timers(), []);
  const [order] = t.addTimer('  Refinery order at HUR-L2 ', 180);
  assert.deepEqual([order.text, order.until, order.left, order.over], ['Refinery order at HUR-L2', START + 180 * MIN, 180 * MIN, false]);
  t.addTimer('Claim', 4.5);
  assert.deepEqual(brief(t.timers()), [['Claim', 5, false], ['Refinery order at HUR-L2', 180, false]], 'the next one first');
  t.later(200);
  assert.deepEqual(brief(t.timers()), [['Claim', 0, true], ['Refinery order at HUR-L2', 0, true]]);
  assert.deepEqual(brief(t.removeTimer(order.id)), [['Claim', 0, true]]);
  assert.deepEqual(brief(t.removeTimer('nobody')), [['Claim', 0, true]]);
  t.ring();
  assert.deepEqual(t.clock.news, [], 'no page is drawn again for it, or what somebody is typing there would be gone. The list looks for itself');
});

test('what is timed with one press starts over when it is pressed again', () => {
  const t = make();
  t.addTimer('ROC claim', 4, true);
  t.addTimer('Refinery order', 60);
  t.later(1);
  assert.deepEqual(brief(t.addTimer(' ROC claim ', 4, true)), [['ROC claim', 4, false], ['Refinery order', 59, false]]);
  assert.equal(t.addTimer('Refinery order', 90).length, 3, 'two orders with one name are two orders');
  t.later(5);
  t.ring();
  assert.deepEqual(brief(t.addTimer('ROC claim', 4, true)).filter(([name]) => name === 'ROC claim'), [['ROC claim', 4, false]], 'also when the first one is over');
});

test('each timer is called out once, also when the helper was closed at the time', () => {
  const t = make();
  t.addTimer('Claim', 5);
  t.addTimer('Order', 60);
  assert.deepEqual(t.ring(), []);
  t.later(5);
  assert.deepEqual(t.ring(), [{ text: 'Claim', until: START + 5 * MIN, late: false }]);
  assert.deepEqual(t.ring(), [], 'not a second time');
  const reopened = make(JSON.parse(fs.readFileSync(t.file, 'utf8')));
  reopened.later(300);
  assert.deepEqual(reopened.ring(), [{ text: 'Order', until: START + 60 * MIN, late: true }], 'the one that ran out in the meantime');
  assert.equal(reopened.timers().length, 2, 'both stay in the list');
});

test('timers that end seconds apart stand on one card, because the second card covers the first', () => {
  const t = make();
  const card = () => t.ring().map((x) => x.text);
  t.addTimer('First order', 5);
  t.later(0.1);
  t.addTimer('Second order', 5);
  t.addTimer('Third order', 6);
  t.later(4.9);
  assert.deepEqual(card(), ['First order']);
  assert.deepEqual(card(), [], 'nothing new, so the card stays as it is');
  t.later(0.1);
  assert.deepEqual(card(), ['Second order', 'First order'], 'what is new comes first, because a card has room for only so many');
  t.later(1);
  assert.deepEqual(card(), ['Third order'], 'the card before is gone by now');
});

test('what the game has to say goes on the same card, and neither of the two covers the other', () => {
  const t = make();
  const said = '10 minutes left for "Small cargo haul"';
  t.addTimer('ROC claim', 5);
  t.later(5);
  assert.deepEqual(t.ring().map((x) => x.text), ['ROC claim']);
  t.later(0.1);
  assert.deepEqual(t.ring([said]), [{ text: said, until: null, late: false }, { text: 'ROC claim', until: START + 5 * MIN, late: false }], 'the timer was not read yet');
  t.addTimer('Refinery order', 0.05);
  t.later(0.06);
  assert.deepEqual(t.ring().map((x) => x.text), ['Refinery order', said, 'ROC claim'], 'and the other way round');
  assert.deepEqual(t.ring(), [], 'what the game says is said once');
  t.later(5);
  assert.deepEqual(t.ring([said]).map((x) => x.text), [said]);
  assert.equal(t.timers().length, 2, 'and is no timer');
});

test('what is no length of time starts nothing, and says what is missing', () => {
  const t = make();
  for (const bad of [0, -5, null, undefined, 'soon', NaN, '']) assert.throws(() => t.addTimer('x', bad), /How long does it take\?/);
  assert.throws(() => t.addTimer('x', 31 * 1440), /30 days/);
  for (const odd of [{}, NaN, Infinity, []]) assert.deepEqual(t.addTimer(odd, 5), [], 'what is no name is none, and nothing is written down');
  assert.deepEqual(t.timers(), []);
  assert.equal(t.addTimer('Rented Prospector', 30 * 1440)[0].left, 30 * 1440 * MIN, 'so long a dealer rents out');
  t.removeTimer(t.timers()[0].id);
  assert.equal(t.addTimer('', '90')[0].text, 'Timer', 'a name is not needed');
  assert.equal(t.addTimer('y'.repeat(500), 1)[0].text.length, 80);
});

test('a timer that was just removed comes back as it was, with what it is about', () => {
  const t = make();
  const load = { id: 'commodity|gold', scu: 15.4, more: [{ id: 'commodity|tin', scu: 2 }] };
  t.addTimer('Order', 60, false, load);
  t.addTimer('Claim', 5, false, { id: 5, scu: 'x' });
  assert.deepEqual(t.timers().map((x) => x.load), [undefined, load]);
  t.later(5);
  t.ring();
  const before = t.timers();
  for (const row of before) t.removeTimer(row.id);
  assert.deepEqual(t.timers(), []);
  for (const row of before) t.restoreTimer(row);
  assert.deepEqual(t.restoreTimer(before[0]), before, 'pressed twice it is there once');
  assert.deepEqual(t.ring(), [], 'one whose time was up is not called out again');
  assert.deepEqual(make(JSON.parse(fs.readFileSync(t.file, 'utf8'))).timers().map((x) => x.load), [undefined, load], 'after the next start too');
  for (const odd of [null, {}, { text: 'x' }, { until: NaN }, { until: -1 }, { until: '5' }, { until: START + 99 * 1440 * MIN }]) assert.equal(t.restoreTimer(odd).length, 2);
});

test('the list has an end, and what is over makes room', () => {
  const t = make();
  for (let i = 0; i < 30; i++) t.addTimer(`Old ${i}`, 1 + i / 100);
  t.later(2);
  assert.throws(() => t.addTimer('New', 10), /30 timers/, 'nobody has been told about them yet');
  t.ring();
  t.addTimer('New', 10);
  const names = t.timers().map((x) => x.text);
  assert.deepEqual([names.length, names[0], names.at(-1)], [30, 'Old 1', 'New'], 'the one that has been over longest goes');
  const full = make();
  for (let i = 0; i < 30; i++) full.addTimer(`T ${i}`, 10);
  assert.throws(() => full.addTimer('One more', 10), /30 timers/);
});

test('timers in the file are put right like everything else', (t) => {
  t.mock.method(console, 'error', () => {});
  const w = make({ timers: [{ id: 'a', text: 'Good', at: 1, until: START + MIN }, { text: 'No end' }, 5, { text: 'Text number', until: `${START + 2 * MIN}` }, { until: START + 3 * MIN, told: 'yes' }] });
  assert.deepEqual(brief(w.timers()), [['Good', 1, false], ['Text number', 2, false], ['Timer', 3, false]]);
  assert.ok(w.timers().every((x) => x.id));
  assert.match(w.book.trouble, /left out/);
});

test('the time a job takes to come up again, in minutes', () => {
  assert.deepEqual(['45 minutes', '1 hour', '2 hours', '1 h 30 min', '1 day', '90 seconds', null, undefined, 'a while'].map((cooldown) => waitOf({ cooldown })), [45, 60, 120, 90, 1440, 1.5, null, null, null]);
});

test('a time that is not today says its day, in the list and on the card over the game', async () => {
  const { when, clock } = await import('../src/ui/lib/format.mjs');
  const now = new Date(2026, 11, 23, 18, 0).getTime(); // a Wednesday
  const at = (days, hour) => new Date(2026, 11, 23 + days, hour, 15).getTime();
  assert.equal(when(at(0, 22), now), clock(at(0, 22)));
  assert.equal(when(at(-1, 22), now), `${clock(at(-1, 22))} on Tuesday`, 'and not a time that is still to come today');
  assert.equal(when(at(1, 9), now), `${clock(at(1, 9))} on Thursday`);
  assert.equal(when(at(8, 9), now), `${clock(at(8, 9))} on December 31`, 'Thursday would be tomorrow');
});
