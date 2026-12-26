'use strict';
/**
 * What a job pays when the game works that out by itself, which it does for most of them. The game files say only that it
 * does so, not how. The rule was found from payments that are known: so much per minute, times a factor for every step up
 * on the game's own scale of difficulty. Which of the four ratings weighs most depends on the kind of work. It gives all
 * 29 payments the wiki lists for the RSI Discovery Month jobs within one percent (see test/pay.test.js).
 */
const PER_MINUTE = 1234;
const STEP = 250;
const RATINGS = ['skill', 'focus', 'risk', 'know'];
const KINDS = new Map([
  ['general', { factor: 1.353, weights: [3, 3, 2, 1] }], ['general_15pctboost', { factor: 1.353, weights: [3, 3, 2, 1], bonus: 1.15 }],
  ['logistics', { factor: 1.6053, weights: [1, 4, 3, 1], rough: true }], ['discovery', { factor: 1.5234, weights: [1, 3, 2, 3] }],
]);
/** Of these only three payments are known, and players have reported from half to double of what comes out. */
const isRough = (kind) => !!KINDS.get(kind)?.rough;

function workedPay(kind, hard, minutes) {
  const rule = KINDS.get(kind);
  if (!rule || !hard || !(minutes > 0 && Number.isFinite(minutes)) || RATINGS.some((r) => !(hard[r] > 0))) return null;
  const level = RATINGS.reduce((sum, r, i) => sum + hard[r] * rule.weights[i], 0) / rule.weights.reduce((a, b) => a + b);
  return Math.round((PER_MINUTE * minutes * rule.factor ** level * (rule.bonus ?? 1)) / STEP) * STEP;
}

module.exports = { workedPay, isRough };
