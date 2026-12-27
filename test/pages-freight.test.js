'use strict';
// What the pages say about cargo that the helper read off the Freight Manager, on the sample data.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');
const { stage } = require('./ui/stage.cjs');

const G = { game: 'playing' };
const HOUR = 3600000;
const line = (more) => ({ id: 'x1', what: 'Elespo', entryId: 'commodity|elespo', kind: 'commodity', place: 'Area 18', placeId: 'id_city:1', system: 'Stanton', amount: 34, readAt: null, least: false, ...more });

test('a reading in the place where they are stands in the list with its age', { skip }, async () => {
  const st = await stage({ data: process.env.HELPER_SAMPLE, dir: require('./ui/room.cjs')(), ...G });
  try {
    assert.equal(st.service.storeKnown(), true);
    assert.deepEqual(st.service.takeStore({ here: true, refused: null, store: { sure: true, empty: false, left: [], goods: [{ id: 'commodity|elespo', scu: 34 }] } }), { ok: true, title: 'In storage at Area 18', lines: ['34 SCU Elespo'], unsure: [] });
    const [row] = st.api.stash(); assert.deepEqual([row.what, row.amount, row.place, row.placeId, row.readAt > 0], ['Elespo', 34, 'Area 18', 'id_city:1', true]);
  } finally { st.close(); }
});
test('the list says what came off the screen and what was written by hand', { skip }, async () => {
  const at = 1798099373644;
  const page = await open('sell?tab=left', { ...G, answers: { stash: () => [line({ at: at - HOUR, readAt: at - HOUR }), line({ id: 'x2', what: 'Agricium', entryId: 'commodity|agricium', at: at - 5 * HOUR, readAt: at - 5 * HOUR, least: true }), line({ id: 'x3', what: 'Helmet', entryId: null, kind: null, amount: 1, at: at - 9 * HOUR })] } });
  assert.match(page.region('left'), /Read from the screen 1 h ago/); assert.doesNotMatch(page.region('left'), /You wrote/);
  const row = (name) => page.rows().find((r) => r.includes(name));
  assert.doesNotMatch(row('Elespo'), /written down|read from/, 'the newest is as old as the page says'); assert.match(row('Agricium'), /read from the screen 5 h ago/); assert.match(row('Agricium'), /at least so much, the list went on/); assert.match(row('Helmet'), /written down 9 h ago/);
  const away = await open('sell?tab=left', { answers: { stash: () => [line({ at: at - HOUR, readAt: at - HOUR })] } }); assert.match(away.region('cards'), /Read from the screen 1 h ago/);
});
test('the page says how the list fills in by itself, and why it does not now', { skip }, async () => {
  const on = await open('sell?tab=left', G); assert.match(on.region('left'), /The helper can read this at a freight elevator\. Open the Freight Manager and rest the mouse on its title\./);
  const off = await open('sell?tab=left'); assert.match(off.region('left'), /Now the list does not fill in by itself\. The helper reads the Freight Manager only while it is connected to the game\. Else it does not know where you are\./);
  await off.press('Connect to the game'); assert.deepEqual(off.went, { screen: 'settings', tab: 'game' });
  for (const settings of [{ readStore: false }, { hover: false }]) assert.doesNotMatch((await open('sell?tab=left', { ...G, settings })).text, /Freight Manager/);
  for (const page of [on, off]) assert.ok(page.count <= 225, `${page.count} words`);
});
test('it has its own switch, and the search leads there', { skip }, async () => {
  const page = await open('settings?tab=panel', G); await page.press('Read my storage when I open the Freight Manager'); assert.deepEqual(page.calls('setSettings').at(-1), [{ readStore: false }]);
  const off = await open('settings?tab=panel'); assert.match(off.text, /Read my storage when I open the Freight Manager Works while the helper is connected to the game\./);
  assert.equal(require('../src/settings').DEFAULTS.readStore, true);
});
