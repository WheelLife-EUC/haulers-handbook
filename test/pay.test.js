'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { workedPay } = require('../src/data/pay');

// What the jobs of October's RSI Discovery Month paid, as the wiki lists it (starcitizen.tools/RSI_Discovery_Month), next to
// the kind, the four ratings and the minutes that the game files give for the same jobs.
const PAID = [
  ['general', [3, 4, 5, 4], 11.2, 44750], ['general', [4, 4, 5, 4], 16, 70750], ['general', [5, 5, 6, 5], 32, 191750], ['general', [3, 3, 3, 3], 19.2, 58750],
  ['general', [4, 4, 4, 4], 25.6, 106000], ['general', [5, 5, 5, 5], 32, 179500], ['general', [4, 3, 3, 4], 9.6, 33750], ['general', [4, 4, 5, 4], 12.8, 56750],
  ['general', [5, 4, 5, 4], 24, 117750], ['general', [4, 4, 4, 3], 15, 60000], ['general', [4, 4, 4, 4], 15, 62000], ['general', [4, 4, 4, 4], 16, 66250],
  ['general', [2, 3, 2, 3], 20, 51500], ['general', [3, 3, 3, 3], 15, 46000], ['general', [4, 3, 4, 3], 15, 54250], ['general', [4, 4, 5, 4], 15, 66500],
  ['general', [2, 3, 2, 3], 5, 13000], ['general', [2, 3, 2, 3], 13, 33500], ['general', [2, 3, 2, 3], 12, 31000], ['general', [2, 3, 2, 3], 12, 31000],
  ['logistics', [2, 3, 2, 3], 30, 124000], ['logistics', [2, 3, 2, 2], 17, 66750], ['logistics', [2, 3, 2, 2], 20, 78500],
  ['discovery', [3, 3, 3, 3], 19.6, 85500], ['discovery', [3, 4, 4, 3], 32.1, 176500], ['discovery', [3, 4, 3, 4], 54.8, 317250],
  ['discovery', [3, 2, 2, 3], 8.77, 30250], ['discovery', [3, 2, 2, 3], 12.24, 42250], ['discovery', [3, 3, 3, 3], 23.31, 101750],
];
const rate = ([skill, focus, risk, know]) => ({ skill, focus, risk, know });

test('the sum gives what 29 jobs of one event paid, within one percent', () => {
  for (const [kind, ratings, minutes, paid] of PAID) {
    const got = workedPay(kind, rate(ratings), minutes);
    assert.ok(Math.abs(got / paid - 1) <= 0.01, `${kind} ${ratings} for ${minutes} minutes: ${got}, but it paid ${paid}`);
  }
});
test('it comes in steps of 250, like in the game', () => {
  for (const [kind, ratings, minutes] of PAID) assert.equal(workedPay(kind, rate(ratings), minutes) % 250, 0);
});
test('nothing is worked out from half the facts', () => {
  const all = rate([3, 3, 3, 3]);
  assert.equal(workedPay('event_difficultyprofile', all, 20), null, 'nobody knows how this kind counts');
  assert.equal(workedPay(undefined, all, 20), null);
  assert.equal(workedPay('general', null, 20), null);
  assert.equal(workedPay('general', { ...all, risk: null }, 20), null);
  for (const minutes of [0, -5, null, undefined, NaN, Infinity]) assert.equal(workedPay('general', all, minutes), null);
  assert.equal(workedPay('constructor', all, 20), null);
});
test('the kind that is named after its bonus gets it', () => {
  const plain = workedPay('general', rate([4, 4, 4, 4]), 25.6);
  assert.ok(Math.abs(workedPay('general_15pctboost', rate([4, 4, 4, 4]), 25.6) / (plain * 1.15) - 1) < 0.005);
});
