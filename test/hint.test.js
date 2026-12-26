'use strict';
// The word on the panel that a key shows more: only until whoever plays knows it.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createSettings } = require('../src/settings');
const { make } = require('./world.cjs');
const temp = require('./temp.cjs');

const hint = (settings) => require('../src/hover/hint')({ settings }).hover;
const fresh = () => { const file = path.join(temp(), 'settings.json'); return { file, settings: createSettings(file) }; };

test('30 cards in all name the key. Those that have nothing more to show name none and don\'t count, and neither do the slower facts of one', () => {
  const { settings } = fresh();
  const { nameKey, namedKey } = hint(settings);
  for (let i = 0; i < 40; i++) assert.equal(nameKey(false), true); // on none of these it was to be read
  const named = Array.from({ length: 40 }, () => { const first = nameKey(false); if (first) namedKey(); return [first, nameKey(true), nameKey(true)]; });
  assert.deepEqual(named, Array.from({ length: 40 }, (_, i) => Array(3).fill(i < 30)));
  assert.equal(settings.get().scanTold, 30);
});
test('whoever pressed the key 3 times knows it', () => {
  const { nameKey, usedKey } = hint(fresh().settings);
  assert.deepEqual([1, 2, 3, 4].map(() => { const named = nameKey(false); usedKey(); return named; }), [true, true, true, false]);
  assert.equal(nameKey(true), false);
});
test('the helper that starts again goes on counting where it was', () => {
  const { file, settings } = fresh();
  for (let i = 0; i < 29; i++) hint(settings).namedKey();
  hint(settings).usedKey();
  const { scanTold, scanPressed } = createSettings(file).get();
  assert.deepEqual({ scanTold, scanPressed }, { scanTold: 29, scanPressed: 1 });
  const { nameKey, namedKey } = hint(createSettings(file));
  assert.deepEqual([nameKey(false), namedKey(), nameKey(false)], [true, undefined, false]);
});
test('once it is over nothing is written down any more, neither for a card nor for the key', (t) => {
  for (const over of [{ scanTold: 30 }, { scanPressed: 3 }]) {
    const { settings } = fresh();
    settings.set(over);
    const { nameKey, usedKey } = hint(settings);
    const saves = t.mock.method(fs, 'writeFileSync', () => {});
    for (let i = 0; i < 5; i++) { assert.equal(nameKey(false), false); nameKey(true); usedKey(); }
    assert.equal(saves.mock.callCount(), 0);
    t.mock.restoreAll();
  }
});
test('while it counts, the window does not hear of it: it would draw the whole page anew', () => {
  const { s } = make();
  let heard = 0;
  s.on('settings', () => heard++);
  assert.equal(s.nameKey(false), true);
  s.namedKey();
  s.usedKey();
  const { scanTold, scanPressed } = s.api.settings();
  assert.deepEqual([scanTold, scanPressed, heard], [1, 1, 0]);
});
