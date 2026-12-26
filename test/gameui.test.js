'use strict';
// What the game reports as trouble leads to a page of help. The words, the links and what counts as new belong to the window: ui-frame.test.js, pages-home.test.js, live-you.test.js.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const states = require('./gamestates.cjs');

test('the help it leads to is really there', () => {
  const troubles = [...require('../src/data/coach/trouble.json').troubles, ...require('../src/data/coach/howto.json').answers]; // with 10% left one refuels, that is no trouble yet
  for (const id of ['wanted-by-law', 'unconscious', ...states().rough.now.low.map((x) => x.help), states().rough.now.happened.help]) assert.ok(troubles.some((t) => t.id === id), id);
});
