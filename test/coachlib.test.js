'use strict';
// The small pieces of the "Guide me" screen that work without a window.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
let c;
before(async () => { c = await import(pathToFileURL(path.join(__dirname, '..', 'src', 'ui', 'lib', 'coach.mjs'))); });

const say = (text) => c.keyParts(text).map((p) => (p.key ? `[${p.key}]` : p.word)).join(' ');
test('keys are cut into caps and the words between them', () => {
  assert.equal(say('F'), '[F]');
  assert.equal(say('Left Alt + N'), '[Left Alt] + [N]');
  assert.equal(say('Hold Y'), 'Hold [Y]');
  assert.equal(say('W A S D'), '[W] [A] [S] [D]');
  assert.equal(say('W / S'), '[W] or [S]');
  assert.equal(say('F1 or F2'), '[F1] or [F2]');
  assert.equal(say('Hold F, then Left Mouse Button'), 'Hold [F] then [Left Mouse Button]');
  assert.equal(say('Left Alt + H (hold)'), '[Left Alt] + [H] hold');
  assert.equal(say('N (hold, then let go)'), '[N] hold, then let go');
  assert.equal(say('Mouse wheel'), '[Mouse wheel]');
  assert.equal(say('Hold and release Tab'), 'Hold and release [Tab]');
  assert.equal(say('Left Alt + mouse wheel'), '[Left Alt] + [mouse wheel]');
  assert.equal(say('['), '[[]');
  assert.equal(say('Double tap Left Shift'), 'Double tap [Left Shift]');
  assert.equal(say('Hold Tab, then release'), 'Hold [Tab] then release', 'nobody has a key called release');
  assert.equal(say(''), '');
  assert.equal(say(null), '');
});
test('keys inside a sentence', () => {
  const keys = (...all) => all.map((k) => ({ keys: k, action: '' }));
  const seen = (text, k) => c.findKeys(text, k).map((p) => p.keys ? `<${p.keys}>` : p.text).join('');
  assert.equal(seen('Press F1 to open it.', keys('F1')), 'Press <F1> to open it.');
  assert.equal(seen('Press F10 to open it.', keys('F1')), 'Press F10 to open it.');
  assert.equal(seen('Press Left Alt + N, then wait.', keys('Left Alt + N')), 'Press <Left Alt + N>, then wait.');
  assert.equal(seen('Hold Y until you stand. Y is slow.', keys('Hold Y')), 'Hold <Y> until you stand. Y is slow.');
  assert.equal(seen('A ship is what I need. Press A or I.', keys('A', 'I')), 'A ship is what I need. Press <A> or <I>.');
  assert.equal(seen('Walk with W, A, S and D.', keys('W A S D')), 'Walk with <W>, <A>, <S> and <D>.');
  assert.equal(seen('Fly to Area 18, A small moon.', keys('A')), 'Fly to Area 18, A small moon.');
  assert.equal(seen('Hold the left mouse button.', keys('Hold left mouse')), 'Hold the <left mouse> button.');
  assert.equal(seen('Press 2 to see 2 boxes.', keys('2')), 'Press <2> to see 2 boxes.');
  assert.equal(seen('Use [ and ] to turn. Press [ again.', keys('[')), 'Use <[> and ] to turn. Press <[> again.');
  assert.equal(seen('No keys', []), 'No keys');
  assert.deepEqual(c.otherKeys(['Press F1.'], keys('F1', 'F2')).map((k) => k.keys), ['F2']);
});
test('two keys are not listed again if a sentence names both', () => {
  const left = (texts, ...all) => c.otherKeys(texts, all.map((k) => ({ keys: k, action: '' }))).map((k) => k.keys);
  assert.deepEqual(left(['Slide left and right with A and D.', 'Roll with Q or E.'], 'A / D', 'Q / E', 'W / S'), ['W / S']);
  assert.deepEqual(left(['Press Space to rise and Left Ctrl to sink.'], 'Space / Left Ctrl'), []);
  assert.deepEqual(left(['Turn with A.', 'Brake with D.'], 'A / D'), ['A / D'], 'one here and one there does not say that they belong together');
  assert.deepEqual(left(['Hold Left Alt. Then press N.'], 'Left Alt + N'), ['Left Alt + N'], 'keys that are pressed together have to be named together');
  assert.deepEqual(left(['Press Left Alt + N.', 'Walk with W, A, S and D.'], 'Left Alt + N', 'W A S D'), []);
});
test('money the way players type it', () => {
  for (const [text, n] of [['12,500', 12500], ['12.500', 12500], ['12 500 aUEC', 12500], ['65k', 65000], ['1.2m', 1200000], ['1,2 M', 1200000], ['0', 0], ['1,234,567', 1234567], ['7', 7], ['12.5', 13]]) assert.equal(c.readMoney(text), n, text);
  for (const text of ['', ' ', 'much', '-5', '12-13', 'k', null]) assert.equal(c.readMoney(text), null, String(text));
});
test('pay in words', () => {
  const jobs = { low: 11250, high: 26000, per: 'round', from: 'jobs', about: true, rough: false, date: null };
  assert.deepEqual(c.payWords(jobs), { about: true, much: '11,250 to 26,000', per: 'for one job', from: "Worked out from the job's time and difficulty, the way the game does it. The contract in the game shows the exact sum." });
  assert.equal(c.payWords({ ...jobs, rough: true }).from, "Worked out from the job's time and difficulty, the way the game does it. For jobs of this kind players have seen from half to double of that. The contract in the game shows the exact sum.");
  assert.deepEqual(c.payWords({ ...jobs, about: false }), { about: false, much: '11,250 to 26,000', per: 'for one job', from: 'This is the pay these jobs list.' });
  assert.deepEqual(c.payWords({ low: 25000, high: 45000, per: 'hour', from: 'player reports', date: '2026-06-02' }), { about: false, much: '25,000 to 45,000', per: 'an hour', from: 'Players reported this in Jun 2026' });
  assert.deepEqual(c.payWords({ low: 9000, high: 9000, per: 'round', from: 'worked out from prices', date: null }), { about: false, much: '9,000', per: 'a round', from: 'Worked out from prices' });
  assert.equal(c.payWords(null), null);
  assert.equal(c.hourly({ minutes: 30, pays: { low: 10, high: 30, per: 'round' } }), 40);
  assert.equal(c.hourly({ minutes: 30, pays: null }), null);
});
test('a sentence goes on after other words', () => {
  assert.equal(c.goingOn('You see the hangar.'), 'you see the hangar.');
  assert.equal(c.goingOn("You're outside."), "you're outside.");
  assert.equal(c.goingOn('ASOP is lit.'), 'ASOP is lit.');
  assert.equal(c.goingOn('Area18 is below you.'), 'Area18 is below you.');
  assert.equal(c.sentences(['Needs no money', 'Fits.']), 'Needs no money. Fits.');
  assert.equal(c.sentences([]), '');
});
test('doubt has a reason', () => {
  const now = Date.parse('2026-12-23');
  assert.equal(c.doubt([{ date: '2026-12-01' }], 'high', now), null);
  assert.equal(c.doubt([{ date: '2025-01-01' }, { date: null }], 'low', now), 'This may be out of date.');
  assert.equal(c.doubt([{ date: '2026-12-01' }], 'low', now), 'Players disagree on this.');
});
test('words a text uses', () => {
  const rows = ['ASOP terminal', 'SCU', 'mobiGlas', 'Quantum travel', 'Hold', 'QT'].map((title) => ({ title }));
  const found = (text) => c.wordsIn(text, rows).map((r) => r.title);
  assert.deepEqual(found('Look for a row of terminals marked "ASOP".'), ['ASOP terminal']);
  assert.deepEqual(found('Open the mobiglas and take 8 SCU.'), ['SCU', 'mobiGlas']);
  assert.deepEqual(found('Nothing here'), []);
  assert.deepEqual(found('quantum travels'), ['Quantum travel']);
});
test('what is missing is cut to its first sentence, but not inside a name', () => {
  assert.equal(c.inShort('A ship with room for 4 SCU. The Cutter rents for 9,000 aUEC a day at Area 18'), 'A ship with room for 4 SCU');
  assert.equal(c.inShort('After "Med. Distance Covalex Delivery" and 2 more things'), 'After "Med. Distance Covalex Delivery" and 2 more things');
  assert.equal(c.inShort('430 more reputation with Foxwell'), '430 more reputation with Foxwell');
  assert.equal(c.inShort('After "6" pipe" and more. Then'), 'After "6" pipe" and more', 'a mark too many breaks nothing');
});
