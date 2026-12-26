'use strict';
// The stage on which the tests of the pages play must stay light: many test files run side by side on one PC.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { open, skip } = require('./page.cjs');
require('./ui/shelf.cjs');
const { createStore } = require('../src/data/store');

const mine = () => fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith(`ui-shot-${process.pid}-`) && fs.existsSync(path.join(os.tmpdir(), name, 'cache')));

test('a list is read once in each process, also where Windows gave no second name for it and it had to be copied', (t) => {
  const dirs = ['a', 'b', 'c'].map(() => fs.mkdtempSync(path.join(os.tmpdir(), 'ui-shelf-'))); t.after(() => { for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true }); });
  const [first, linked, copied] = dirs.map((dir) => createStore(dir)); const file = (dir) => path.join(dir, 'list.json');
  first.write('list', [1, 2, 3]); fs.linkSync(file(dirs[0]), file(dirs[1])); fs.copyFileSync(file(dirs[0]), file(dirs[2]));
  assert.deepEqual(first.read('list').data, [1, 2, 3]); assert.equal(linked.read('list'), first.read('list')); assert.equal(copied.read('list'), first.read('list'), 'the copy is the same list');
  copied.write('list', [1, 2, 4]); assert.deepEqual([copied.read('list').data, first.read('list').data], [[1, 2, 4], [1, 2, 3]], 'what somebody writes is a new one');
});
test('a service that nobody needs any more gives its lists back at once: Windows allows a file only 1,023 names', { skip }, async () => {
  for (let i = 0; i < 7; i++) await open('help?tab=keys', { settings: { budget: 1000 + i } });
  assert.ok(mine().length <= 4, `${mine().length} folders with lists`);
});
