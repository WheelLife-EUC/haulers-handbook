'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWatch } = require('../src/hover/watch');
const line = (text) => ({ text, x: 0, y: 0, w: 10, h: 10 });
const at = { x: 5, y: 5 };
function make({ more = null, wait = null, whole = undefined, inGame = true, clock = { now: 42 }, lacking = undefined, glance = undefined, titles = () => null } = {}) {
  const log = [];
  const looks = []; // every further look that was asked for
  let other = null; // a look has two places, and this one is still to come: the box of an item (true) or the spot (false)
  const places = []; // those that were asked for
  const again = (ms, box = false) => { if (ms) looks.push(box ? `${ms} box` : ms); else { other = inGame ? box : null; places.push(box); } return inGame; };
  const service = {
    identify: (lines) => (['Ship', 'Job'].includes(lines[0]?.text) ? { id: lines[0].text, score: 1, box: null } : lines[0]?.text === 'Gun' ? { id: 'gun', score: 0.9, box: { x: 0, y: 0, w: 10, h: 10 } } : lines[0]?.text === 'Ore' ? { id: 'ore', score: 1, box: null } : null),
    card: (id) => ({ id, kind: { Ship: 'ship', Job: 'mission' }[id] ?? 'item', name: id, stats: [], more: id === 'gun' && !!more, glance }),
    identifyBox: (lines) => { // "box Gun" is an item's own box, with that name
      const title = lines.find((l) => l.text.startsWith('box '))?.text.slice(4);
      return title ? { id: title === 'Gun' ? 'gun' : titles(title), title, score: 1, box: { x: 50, y: 50, w: 10, h: 10 } } : null;
    },
    identifyAll: (lines) => lines.filter((l) => ['Gun', 'Ore', 'Ship'].includes(l.text)).map((l) => ({ id: l.text, score: 1, box: l })),
    entryMore: async () => { await wait; if (more === 'down') throw new Error('site is down'); return more; },
  };
  const spots = []; // where each of them went
  const names = []; // and off which text
  const cards = []; // and all that was on it
  const panel = { show: async (card, cursor, name) => { names.push(name); cards.push(card); log.push(card.kind === 'list' ? ['list', ...card.rows.map((r) => r.name)] : ['show', card.name, card.stats?.length ?? null]); spots.push(cursor); }, hide: (now) => log.push(now ? ['hide', now] : ['hide']) };
  const watch = createWatch({ service, panel, again, whole, lacking, now: () => clock.now });
  /** One look as the reader takes it: first at one place, then at the other if the watch wants that. `inBox` is what stands there. */
  const read = async ({ inBox = [], ...first }) => {
    if (first.why === 'key') watch.press();
    await watch.read({ ...first, lines: first.box ? inBox.map(line) : first.lines });
    const box = other;
    other = null;
    if (box !== null) await watch.read({ ...first, why: 'again', box, lines: box ? inBox.map(line) : first.lines });
  };
  return { watch: { ...watch, read, late: (r) => { const { press } = watch; watch.press = () => {}; return read(r).finally(() => { watch.press = press; }); } }, log, looks, spots, names, places, cards };
}
const reads = (watch) => (why, ...text) => watch.read({ why, ms: 1, cursor: at, lines: text.map(line) });
test('a known name shows its card, then the slower facts when they arrive', async () => {
  const { watch, log } = make({ more: { stats: [1, 2, 3, 4, 5] } });
  await watch.read({ why: 'rest', ms: 1, cursor: at, lines: [line('Gun')] });
  assert.deepEqual(log, [['show', 'gun', 0], ['show', 'gun', 4]]);
});
test('facts that arrive after the mouse has moved on are dropped', async () => {
  let go; const wait = new Promise((r) => { go = r; });
  const { watch, log } = make({ more: { stats: [1] }, wait });
  const reading = watch.read({ why: 'rest', ms: 1, cursor: at, lines: [line('Gun')] });
  await new Promise(setImmediate);
  watch.moved(); go(); await reading;
  assert.deepEqual(log, [['show', 'gun', 0], ['hide']]);
});
test('a site that is down leaves the first card in place', async () => {
  const { watch, log } = make({ more: 'down' });
  await watch.read({ why: 'rest', ms: 1, cursor: at, lines: [line('Gun')] });
  assert.deepEqual(log, [['show', 'gun', 0]]);
});
test('nothing known: quiet when hovering, a short note when the key was pressed', async () => {
  const { watch, log } = make();
  await watch.read({ why: 'rest', ms: 1, cursor: at, lines: [line('chat text')] });
  await watch.read({ why: 'key', ms: 1, cursor: at, lines: [line('chat text')] });
  await watch.read({ why: 'key', ms: 1, cursor: at, lines: [] });
  assert.equal(log[0][0], 'hide');
  assert.match(log[1][1], /No item/);
  assert.match(log[2][1], /No text/);
  assert.deepEqual(watch.seen(), []);
});
test('remembers the last read, and the things seen lately without repeats', async () => {
  const { watch } = make();
  for (const t of ['Gun', 'Ore', 'Gun']) await watch.read({ why: 'rest', ms: 7, cursor: at, lines: [line(t)] });
  assert.deepEqual(watch.seen().map((s) => s.id), ['gun', 'ore']);
  assert.deepEqual(watch.last(), { at: 42, why: 'rest', ms: 7, aims: false, lines: ['Gun'], name: 'gun', score: 0.9 });
});
test('who looks at a thing in the world gets its card beside the middle, and a little more time to walk up to it', async () => {
  const { watch, log, looks, spots } = make();
  const look = (why, ...text) => watch.read({ why, ms: 1, aims: true, cursor: at, lines: text.map(line) });
  await look('rest', '...');
  await look('again', '...');
  await look('again', '...');
  await look('again', 'Gun');
  assert.deepEqual([log.at(-1), spots, watch.last().aims], [['show', 'gun', 0], [{ ...at, aims: true }], true]);
  watch.moved();
  looks.length = 0;
  await look('rest', '...');
  for (let i = 0; i < 9; i++) await look('again', '...');
  assert.equal(looks.length, 3, 'then it waits for the next move');
  assert.ok(looks[0] < looks[1] && looks[1] < looks[2], String(looks));
});
test('the key always brings something up: what is at hand, else everything known on the screen, else a word on what to do', async () => {
  let asked = 0;
  const clock = { now: 42 };
  const { watch, log } = make({ whole: () => { asked++; return true; }, clock });
  const read = reads(watch);
  await read('key', 'Gun');
  assert.deepEqual([log, asked], [[['show', 'gun', 0]], 0]);
  clock.now += 1001;
  await read('key', '...'); // away with it
  log.length = 0;
  await read('key', '...');
  assert.deepEqual([log, asked], [[], 1], 'it looks at the whole window of the game first');
  await read('whole', '...', 'Ore', 'Gun');
  assert.deepEqual(log, [['list', 'Ore', 'Gun']]);
  assert.equal(watch.last().name, 'Ore and 1 more');
  clock.now += 1001;
  await read('key', '...');
  assert.deepEqual([log.at(-1), asked], [['hide', true], 1], 'pressed once more it goes away');
  await read('key', '...');
  await read('whole', '...', 'Ship');
  assert.deepEqual(log.at(-1), ['list', 'Ship'], 'a single one too: nobody pointed at it');
  clock.now += 1001;
  await read('key', '...'); // away with it
  await read('key', '...');
  await read('whole', '...');
  assert.match(log.at(-1)[1], /^No item, cargo or job name found\. Rest the mouse on one/);
  await read('key', '...');
  await watch.read({ why: 'whole', ms: 1, cursor: at, lines: [], black: true });
  assert.match(log.at(-1)[1], /borderless/);
});
test('an impatient second press does not take away what the first one brings up', async () => {
  const { watch, log } = make({ whole: () => true });
  await watch.read({ why: 'key', ms: 1, cursor: at, lines: [line('...')] });
  watch.press(); // while the whole screen is still being read
  await watch.read({ why: 'whole', ms: 1, cursor: at, lines: [line('...'), line('Ore'), line('Gun')] });
  const shown = [['list', 'Ore', 'Gun']];
  assert.deepEqual(log, shown);
  const { press, ...rest } = watch; // the press was before
  assert.equal(typeof press, 'function');
  await rest.late({ why: 'key', ms: 1, cursor: at, lines: [line('...')] });
  await watch.read({ why: 'whole', ms: 1, cursor: at, lines: [line('...'), line('Ore'), line('Gun')] });
  assert.deepEqual(log.filter(([what]) => what === 'hide'), []);
});
test('when the screen cannot be read, the key says so', async () => {
  const { watch, log } = make();
  await watch.failed('The screen could not be read.');
  assert.deepEqual(log, [], 'nobody asked');
  watch.press();
  await watch.failed('The screen could not be read.');
  await watch.failed('The screen could not be read.');
  assert.deepEqual(log, [['show', 'The screen could not be read.', null]]);
});
test('an answer about the whole screen that nobody waits for any more brings nothing up', async () => {
  const { watch, log } = make({ whole: () => true });
  const read = reads(watch);
  await read('key', '...');
  await read('rest', 'Gun'); // meanwhile the mouse has found something
  await read('whole', 'Ore', 'Gun');
  assert.deepEqual(log, [['show', 'gun', 0]]);
});
test('outside the game the key looks at nothing but the spot', async () => {
  const { watch, log } = make({ whole: () => false, inGame: false });
  await reads(watch)('key', '...');
  assert.match(log.at(-1)[1], /No item/);
});
test('with no name at the mouse it looks at once for the box that the inventory opens for an item', async () => {
  const { watch, log, looks, names } = make();
  const look = (why, inBox, box = false) => watch.read({ why, ms: 1, box, cursor: at, lines: [line('40 / 40')], inBox });
  await look('rest', ['box Gun']);
  assert.deepEqual([log, names, looks], [[['show', 'gun', 0]], [{ x: 50, y: 50, w: 10, h: 10, own: true }], ['350 box']], 'the panel stands beside that box, and the check begins there');
  await look('again', ['box Gun'], true);
  assert.deepEqual([log.length, looks.length], [1, 2]);
  await look('again', [], true);
  assert.deepEqual([log.length, looks.at(-1)], [1, 500], 'gone from both places: one more look');
  await look('again', []);
  assert.deepEqual(log.at(-1), ['hide']);
  watch.moved();
  log.length = looks.length = 0;
  await look('rest', ['box Something new']);
  await look('again', ['box Something new']);
  assert.deepEqual([[...new Set(log.map(([what]) => what))], looks], [['hide'], [220, 500]], 'what is not known brings nothing up by itself');
});
test('a mouse that has just come to rest gets two quick looks more, since the game may still be fading the name in', async () => {
  const { watch, log, looks } = make(); const look = reads(watch);
  await look('rest', '40 / 40'); assert.deepEqual(looks, [220]);
  await look('again', 'Gun'); assert.deepEqual([log.at(-1), looks], [['show', 'gun', 0], [220, 1000]]);
  await look('again', '...'); assert.deepEqual([log.at(-1), looks.at(-1)], [['show', 'gun', 0], 500], 'once the panel is up one bad look is not taken for more than that');
  const second = make(); const other = reads(second.watch);
  for (const why of ['rest', 'again', 'again', 'again']) await other(why, '40 / 40');
  assert.deepEqual(second.looks, [220, 500], 'and then it leaves the spot alone');
});
test('the inventory may still show the box of the item before, so a mouse that has just come to rest is checked on early', async () => {
  const { watch, log, looks } = make({ titles: (t) => (t === 'Next' ? 'next' : null) });
  const look = (why, inBox, box = false) => watch.read({ why, ms: 1, box, cursor: at, lines: [], inBox });
  await look('rest', ['box Gun']); assert.deepEqual([log.at(-1)[1], looks.at(-1)], ['gun', '350 box']);
  await look('again', ['box Gun'], true); assert.equal(looks.at(-1), '1000 box', 'it is still the same: now and then is enough');
  await look('rest', ['box Gun']); assert.equal(looks.at(-1), '350 box', 'the mouse rests on the next one, and the old box is still open');
  await look('again', ['box Next'], true); assert.deepEqual([log.at(-1)[1], looks.at(-1)], ['next', '1000 box']);
});
test('the key says so when nothing is known about the thing in that box, and names nothing else then', async () => {
  let asked = 0;
  const { watch, log } = make({ whole: () => { asked++; return true; } });
  const key = (...inBox) => watch.read({ why: 'key', ms: 1, cursor: at, lines: [], inBox });
  await key('box Gun');
  assert.deepEqual([log, asked], [[['show', 'gun', 0]], 0]);
  await key('box Something new');
  assert.deepEqual([log.length, asked], [1, 1], 'the look at everything is a second try at that name too');
  await watch.read({ why: 'whole', ms: 1, cursor: at, lines: [line('box Something new'), line('Ore')] });
  assert.equal(log.at(-1)[1], 'Nothing is known about "Something new"');
  await key('box Something n');
  await watch.read({ why: 'whole', ms: 1, cursor: at, lines: [line('...')] });
  assert.equal(log.at(-1)[1], 'Nothing is known about "Something n"', 'although the second try did not find the box');
  await key('...');
  await watch.read({ why: 'whole', ms: 1, cursor: at, lines: [line('box Gun'), line('Ore')] });
  assert.deepEqual(log.at(-1), ['show', 'gun', 0]);
});
test('the look at everything still prefers what the mouse is on', async () => {
  const { watch, log } = make({ whole: () => true });
  await reads(watch)('key', '...');
  await reads(watch)('whole', 'Ship', 'Ore', 'Gun');
  assert.deepEqual(log, [['show', 'Ship', 0]]);
});
test('nobody has their inventory open while the game hides the mouse, so that box is not looked for', async () => {
  const { watch, places } = make();
  for (const why of ['rest', 'again', 'key']) await watch.read({ why, ms: 1, aims: true, cursor: at, lines: [line('...')] });
  assert.deepEqual(places, []);
});
test('a page in the middle of the view brings nothing up by itself: nobody knows which of its names is meant', async () => {
  const { watch, log } = make();
  const look = (why) => watch.read({ why, ms: 1, aims: true, cursor: at, lines: ['Gun', 'Ore', 'Ship'].map(line) });
  await look('rest');
  await look('again');
  assert.deepEqual([...new Set(log.map(([what]) => what))], ['hide']);
  await look('key');
  assert.deepEqual(log.at(-1), ['show', 'gun', 0]);
});
test('names of ships and jobs that fly through the middle of the view bring no panel, unless the key asks for them', async () => {
  for (const text of ['Ship', 'Job']) {
    const { watch, log } = make();
    const look = (why, name) => watch.read({ why, ms: 1, aims: true, cursor: at, lines: [line(name)] });
    await look('rest', text);
    await look('again', text);
    assert.deepEqual([...new Set(log.map(([what]) => what))], ['hide'], text);
    assert.equal(watch.last().name, null);
    await look('key', text);
    await look('again', text);
    assert.deepEqual(log.slice(log.findIndex(([what]) => what === 'show')), [['show', text, 0]], 'and then it stays');
  }
  const { watch, log } = make();
  await reads(watch)('rest', 'Ship');
  assert.deepEqual(log.at(-1), ['show', 'Ship', 0], 'under the mouse it was meant');
});
test('a name that fades in late gets two further looks, not an endless string of them', async () => {
  const { watch, log, looks } = make();
  const read = reads(watch);
  await read('rest', '...');
  for (let i = 0; i < 4; i++) await read('again', '...');
  assert.equal(looks.length, 2);
  watch.moved();
  await read('rest', '...');
  assert.equal(looks.length, 3);
  await read('again', 'Gun');
  assert.deepEqual(log.at(-1), ['show', 'gun', 0]);
  watch.moved();
  await read('key', '...');
  assert.equal(looks.length, 4, 'the key asks once and gets one answer');
});
test('while the panel is up it keeps checking that the name is still there, without drawing it again', async () => {
  const { watch, log, looks } = make();
  const read = reads(watch);
  await read('rest', 'Gun');
  for (let i = 0; i < 3; i++) await read('again', 'Gun');
  assert.deepEqual(log, [['show', 'gun', 0]]);
  assert.equal(looks.length, 4);
  assert.ok(looks.every((ms) => ms >= 800), 'reading is work for the PC, so not too often');
});
test('the panel goes away when the text goes away, but not over a single misread', async () => {
  const { watch, log, looks } = make();
  const read = reads(watch);
  await read('rest', 'Gun');
  await read('again', '...');
  await read('again', 'Gun');
  assert.deepEqual(log, [['show', 'gun', 0]], 'one misread changes nothing');
  await read('again', '...');
  await read('again');
  assert.deepEqual(log.at(-1), ['hide']);
  assert.equal(looks.length, 4, 'and then it stops looking');
});
test('what the key brought up stays for a while, wherever the mouse goes, and the key takes it away again', async () => {
  const clock = { now: 42 };
  const { watch, log, looks } = make({ clock });
  const read = reads(watch);
  await read('key', 'Gun');
  watch.moved();
  await read('rest', 'Gun');
  await read('rest', '...');
  assert.deepEqual([log.filter(([what]) => what === 'show'), looks.includes(1000)], [[['show', 'gun', 0]], false], 'it is there already, and nobody has to check on it');
  clock.now += 1001;
  await read('key', 'Gun');
  assert.deepEqual(log.at(-1), ['hide', true]);
  await read('key', 'Gun');
  await read('rest', 'Ore');
  assert.deepEqual(log.at(-1), ['show', 'gun', 0], 'not when the mouse only passes over it');
  await read('again', 'Ore');
  assert.deepEqual(log.slice(-2), [['show', 'gun', 0], ['show', 'ore', 0]], 'another thing takes its place');
  await read('key', 'Gun');
  clock.now += 12001;
  await read('key', 'Gun');
  assert.deepEqual(log.slice(-2), [['show', 'gun', 0], ['show', 'gun', 0]], 'by then it had gone by itself');
});
test('when something else took its place, the key brings it up again', async () => {
  const { watch, log } = make();
  const read = reads(watch);
  await read('key', 'Gun');
  watch.over(); // a timer ran out, say
  await read('key', 'Gun');
  assert.deepEqual(log, [['show', 'gun', 0], ['show', 'gun', 0]]);
});
test('slower facts still come to what the key brought up after the mouse has moved', async () => {
  let go; const wait = new Promise((r) => { go = r; });
  const { watch, log } = make({ more: { stats: [1] }, wait });
  const reading = watch.read({ why: 'key', ms: 1, cursor: at, lines: [line('Gun')] });
  await new Promise(setImmediate);
  watch.moved(); go(); await reading;
  assert.deepEqual(log, [['show', 'gun', 0], ['show', 'gun', 1]]);
});
test('the key answers although the mouse moves on while it is still looking', async () => {
  let asked = 0;
  const service = { identify: () => null, identifyBox: () => null, identifyAll: () => [], card: () => null };
  const log = [];
  const watch = createWatch({ service, panel: { show: async (card) => { log.push(card.name); }, hide() {} }, whole: () => { asked++; return true; }, now: () => 42 });
  watch.press();
  await watch.read({ why: 'key', ms: 1, cursor: at, lines: [] });
  assert.equal(asked, 0, 'it looks at the second place');
  watch.moved();
  assert.equal(asked, 1);
  watch.moved();
  assert.equal(asked, 1);
  await watch.read({ why: 'whole', ms: 1, cursor: at, lines: [] });
  assert.match(log[0], /^No item/);
});
test('another name under a still mouse takes the place of the first', async () => {
  const { watch, log } = make();
  const read = reads(watch);
  await read('rest', 'Gun');
  await read('again', 'Ore');
  assert.deepEqual(log, [['show', 'gun', 0], ['show', 'ore', 0]]);
});
test('when they come to another place while the panel is up, it says what that one pays', async () => {
  let here = null;
  const log = [];
  const service = { identify: () => ({ id: 'ore', score: 1, box: null }), card: (id) => ({ id, kind: 'commodity', name: id, stats: [], here: here && { ...here } }), entryMore: async () => null };
  const news = [];
  const watch = createWatch({ service, panel: { show: async (card) => { log.push(card.here?.price ?? null); }, hide() {} }, now: () => 42, onSeen: () => news.push(1) });
  const read = reads(watch);
  const looks = async (place) => { here = place; for (let i = 0; i < 2; i++) await read('again', 'Ore'); };
  await read('rest', 'Ore');
  await looks({ terminalId: 12, price: 9500 });
  await looks({ terminalId: 12, price: 9600 }); // only the price is new
  await looks({ terminalId: 90, price: 9900 });
  await looks(null);
  assert.deepEqual(log, [null, 9500, 9900, null]);
  assert.deepEqual([news.length, watch.seen().length], [1, 1], 'it is still the same thing, so the window is not sent back to it');
});
test('a look asked for before the mouse moved brings nothing back', async () => {
  const { watch, log } = make();
  const read = reads(watch);
  await read('rest', 'Gun');
  watch.moved();
  await read('again', 'Gun');
  assert.deepEqual(log, [['show', 'gun', 0], ['hide']]);
});
test('checking on a name does not stop its slower facts from arriving', async () => {
  let go; const wait = new Promise((r) => { go = r; });
  const { watch, log } = make({ more: { stats: [1] }, wait });
  const reading = reads(watch)('rest', 'Gun');
  await new Promise(setImmediate);
  const checking = reads(watch)('again', 'Gun');
  await new Promise(setImmediate);
  go(); await Promise.all([reading, checking]);
  assert.deepEqual(log, [['show', 'gun', 0], ['show', 'gun', 1]]);
});
test('a card that a timer keeps from the panel comes with the next look, while the mouse still rests there', async () => {
  const log = [];
  let taken = true; // a timer has the panel for itself
  const looks = [];
  const service = { identify: () => ({ id: 'ore', score: 1, box: null }), card: (id) => ({ id, kind: 'item', name: id, stats: [] }), entryMore: async () => null };
  const panel = { show: async (card) => { if (taken) return false; log.push(card.name); return undefined; }, hide() {} };
  const read = reads(createWatch({ service, panel, again: (ms) => looks.push(ms), now: () => 42 }));
  await read('rest', 'Ore');
  assert.deepEqual([log, looks.length], [[], 1], 'it looks again');
  taken = false;
  await read('again', 'Ore');
  await read('again', 'Ore');
  assert.deepEqual(log, ['ore'], 'once, and not with every look');
});
test('a card that could not be drawn is not up: the next press of the key does not put it away, but shows it', async () => {
  const log = [];
  let [fails, now] = [true, 42]; // the stylesheet of the panel is not to be had
  const service = { identify: () => ({ id: 'ore', score: 1, box: null }), card: (id) => ({ id, kind: 'item', name: id, stats: [] }), entryMore: async () => null };
  const panel = { show: async (card) => { if (fails) return false; log.push(card.name); return undefined; }, hide: () => log.push('hide') };
  const watch = createWatch({ service, panel, now: () => now });
  const press = async () => { now += 3000; watch.press(); await reads(watch)('key', 'Ore'); };
  await press();
  fails = false;
  await press();
  assert.deepEqual(log, ['ore']);
  await press();
  assert.deepEqual(log, ['ore', 'hide']);
});
test('a key that is held down a little too long, or tapped twice, still leaves the card up', async () => {
  const clock = { now: 42 };
  const { watch, log } = make({ clock });
  const read = reads(watch);
  await read('key', 'Gun');
  for (const later of [300, 200, 500]) { clock.now += later; await read('key', 'Gun'); } // Windows repeats a key after a second at most
  await read('key', '...');
  assert.deepEqual(log, [['show', 'gun', 0]]);
  await watch.failed('The screen could not be read.');
  assert.deepEqual(log, [['show', 'gun', 0]], 'and those presses have their answer: it is up');
  clock.now += 1;
  await read('key', 'Gun');
  assert.deepEqual(log.at(-1), ['hide', true], 'a second later it is a press of its own');
});
test('the key at another thing within a second never leaves the first one up as the answer', async () => {
  const clock = { now: 42 };
  let asked = 0;
  const { watch, log } = make({ whole: () => { asked++; return true; }, clock });
  const read = reads(watch);
  await read('key', 'Gun');
  clock.now += 600;
  watch.moved();
  await read('key', '...');
  assert.equal(asked, 1, 'nothing was read there, so it looks at the whole window');
  await read('whole', '...', 'Ore', 'Ship');
  assert.deepEqual(log, [['show', 'gun', 0], ['list', 'Ore', 'Ship']]);
  clock.now += 600;
  watch.moved();
  await read('key', '...');
  assert.equal(asked, 2, 'the same goes for a list');
});
test('a second press at the same thing keeps its card, although the mouse leaves before that look is over', async () => {
  const clock = { now: 42 };
  let asked = 0;
  const service = { identify: (lines) => (lines[0]?.text === 'Gun' ? { id: 'gun', score: 1, box: null } : null), identifyBox: () => null, identifyAll: () => [], card: (id) => ({ id, kind: 'item', name: id, stats: [] }) };
  const log = [];
  const watch = createWatch({ service, panel: { show: async (card) => { log.push(card.name); }, hide() {} }, whole: () => { asked++; return true; }, now: () => clock.now });
  const look = (why, box, ...text) => watch.read({ why, ms: 1, box, cursor: at, lines: text.map(line) });
  watch.press();
  await look('key', false, 'Gun');
  clock.now += 250;
  watch.press();
  await look('key', false, '...'); // missed at the first place, and the second one is still to come
  await watch.moved();
  assert.deepEqual([log, asked], [['gun'], 0]);
});
test('a key held down while the mouse goes on is no new question', async () => {
  const clock = { now: 42 };
  let asked = 0;
  const { watch, log } = make({ whole: () => { asked++; return true; }, clock });
  await reads(watch)('key', 'Gun');
  watch.moved();
  clock.now += 500;
  watch.press(); // Windows repeats the key,
  clock.now += 30;
  watch.holding(); // and again at once
  await watch.late({ why: 'key', ms: 1, cursor: at, lines: [line('...')] });
  assert.deepEqual([log, asked], [[['show', 'gun', 0]], 0]);
  clock.now += 5000;
  watch.holding();
  watch.press();
  await watch.late({ why: 'key', ms: 1, cursor: at, lines: [line('...')] });
  assert.deepEqual(log.at(-1), ['hide', true], 'one from before does not count for the next press');
});
test('the key at a thing whose card came by itself looks once more before it says something else', async () => {
  let asked = 0;
  const { watch, log, looks } = make({ whole: () => { asked++; return true; } });
  const read = reads(watch);
  await read('rest', 'Gun');
  await read('key', '...'); // this look missed the name
  assert.deepEqual([log, asked, looks.at(-1)], [[['show', 'gun', 0]], 0, 1]);
  await read('again', 'Gun');
  assert.deepEqual([log, asked], [[['show', 'gun', 0], ['show', 'gun', 0]], 0], 'now it stays, for the key asked for it');
  const other = make({ whole: () => { asked++; return true; } });
  await reads(other.watch)('rest', 'Gun');
  await reads(other.watch)('key', '...');
  await reads(other.watch)('again', '...');
  assert.equal(asked, 1, 'missed twice: the whole window');
});
test('when the time of what the key brought up is over, the thing the mouse still rests on comes back by itself', async () => {
  const clock = { now: 42 };
  const { watch, log, places } = make({ clock });
  const read = reads(watch);
  await read('key', 'Gun');
  clock.now += 12000;
  watch.gone(true);
  assert.deepEqual(places, [false], 'it looks at once');
  await read('again', 'Gun');
  assert.deepEqual(log, [['show', 'gun', 0], ['show', 'gun', 0]]);
  const off = make({ clock }); // the panel is switched off
  await reads(off.watch)('key', 'Gun');
  clock.now += 12000;
  off.watch.gone(false);
  assert.deepEqual(off.places, []);
});
test('what the key brought up stays 12 seconds in all, however late the slower facts come', async () => {
  let go; const wait = new Promise((r) => { go = r; });
  const clock = { now: 42 };
  const { watch, cards } = make({ more: { stats: [1] }, wait, clock });
  const reading = watch.read({ why: 'key', ms: 1, cursor: at, lines: [line('Gun')] });
  await new Promise(setImmediate);
  clock.now += 1500;
  go(); await reading;
  assert.deepEqual(cards.map((c) => c.stays), [12000, 10500]);
});
test('a card whose title only the look at everything can read goes away with a second press too', async () => {
  const clock = { now: 42 };
  const { watch, log } = make({ whole: () => true, clock });
  const press = async () => {
    await watch.read({ why: 'key', ms: 1, cursor: at, lines: [], inBox: ['box Gnu'] });
    await watch.read({ why: 'whole', ms: 1, cursor: at, lines: [line('box Gun')] });
  };
  await press();
  assert.deepEqual(log.at(-1), ['show', 'gun', 0]);
  clock.now += 3000;
  await press();
  assert.deepEqual(log.at(-1), ['hide', true]);
  await press();
  assert.deepEqual(log.at(-1), ['show', 'gun', 0]);
});
test('while the game hides the mouse a single name on the screen is the one that was meant, and the panel is told where it stands', async () => {
  const { watch, log, names } = make({ whole: () => true });
  const look = (why, ...text) => watch.read({ why, ms: 1, aims: true, cursor: at, lines: text.map((t, i) => ({ text: t, x: 90, y: 40 * i, w: 70, h: 12 })) });
  await look('key', '...');
  await look('whole', '...', 'Gun');
  assert.deepEqual(log, [['show', 'Gun', 0]]);
  const { x, y, w, h } = names[0];
  assert.deepEqual([x, y, w, h], [90, 40, 70, 12]);
});
test('numbers that already stand in the lines under the name are not listed once more', async () => {
  for (const [glance, stats] of [[['162 damage a second'], 0], [[], 4], [undefined, 4]]) {
    const { watch, log } = make({ more: { stats: [1, 2, 3, 4, 5] }, glance });
    await reads(watch)('rest', 'Gun');
    assert.deepEqual(log, [['show', 'gun', 0], ['show', 'gun', stats]], JSON.stringify(glance));
  }
});
test('when the panel has gone by itself, the thing the mouse still rests on comes back', async () => {
  const { watch, log } = make();
  const read = reads(watch);
  await read('rest', 'Gun');
  watch.over(); // a timer takes the panel, and its time is up
  watch.gone();
  await read('again', 'Gun');
  await read('again', 'Gun');
  assert.deepEqual(log, [['show', 'gun', 0], ['show', 'gun', 0]], 'once');
});
test('as long as names are missing the key does not claim that there is none', async () => {
  let why = 'The helper is still getting its data. Try again in a moment.';
  const clock = { now: 42 };
  const { watch, log } = make({ whole: () => true, lacking: () => why, clock });
  const everywhere = (...text) => watch.read({ why: 'whole', ms: 1, cursor: at, lines: text.map(line) });
  await reads(watch)('key', '...');
  await everywhere('...');
  assert.equal(log.at(-1)[1], why);
  await reads(watch)('key', '...');
  await everywhere('box Something new');
  assert.equal(log.at(-1)[1], why, 'nor that nothing is known about it');
  await reads(watch)('key', '...');
  await everywhere('...', 'Ore', 'Gun');
  assert.deepEqual(log.at(-1), ['list', 'Ore', 'Gun'], 'what is known by then is shown');
  clock.now += 12001;
  await reads(watch)('key', '...');
  await watch.read({ why: 'whole', ms: 1, cursor: at, lines: [], black: true });
  assert.match(log.at(-1)[1], /borderless/, 'a black picture is a reason of its own');
  why = null;
  await reads(watch)('key', '...');
  await everywhere('...');
  assert.match(log.at(-1)[1], /^No item/);
  const outside = make({ whole: () => false, inGame: false, lacking: () => 'No data yet.' });
  await reads(outside.watch)('key', '...');
  assert.equal(outside.log.at(-1)[1], 'No data yet.');
});
test('a list says how many it left out', async () => {
  let now = 42;
  const names = Array.from({ length: 9 }, (_, i) => `Thing ${i}`);
  const cards = [];
  const service = { identify: () => null, identifyBox: () => null, identifyAll: () => names.map((id, y) => ({ id, score: 1, box: { x: 0, y, w: 1, h: 1 } })), card: (id) => ({ id, kind: 'item', name: id }) };
  const watch = createWatch({ service, panel: { show: async (card) => { cards.push(card); }, hide() {} }, whole: () => true, now: () => now });
  const press = async () => { now += 12001; watch.press(); await watch.read({ why: 'key', ms: 1, aims: true, cursor: at, lines: [] }); await watch.read({ why: 'whole', ms: 1, aims: true, cursor: at, lines: [] }); };
  await press();
  assert.deepEqual([cards[0].rows.length, cards[0].more, watch.last().name], [7, 2, 'Thing 0 and 8 more']);
  names.length = 7;
  await press();
  assert.equal(cards[1].more, 0);
});

/** The panel is up by itself, and the mouse goes about. `follows`: the looks at the mouse that were asked for. `on` and `off`: what such a look reads there. */
function moving(options = {}) {
  const follows = []; const kept = [];
  const service = {
    identify: (lines, spot) => { if (lines.some((x) => x.text === 'hole')) return null; const l = lines.find((x) => Math.abs(x.x + 5 - spot.x) < 50 && ['Gun', 'Ore'].includes(x.text)); return l ? { id: l.text, score: 1, box: l } : null; },
    identifyBox: (lines) => { const l = lines.find((x) => x.text.startsWith('box ')); return l ? { id: l.text === 'box Gun' ? 'Gun' : null, title: l.text.slice(4), score: 1, box: l } : null; },
    identifyAll: (lines) => lines.filter((l) => ['Gun', 'Ore'].includes(l.text)).map((l) => ({ id: l.text, score: 1, box: l })),
    card: (id) => ({ id, kind: 'item', name: id, stats: [], more: false }), entryMore: async () => null,
  };
  const log = []; const looks = [];
  const panel = { show: async (card) => { log.push(`show ${card.name}`); }, hide: () => { log.push('hide'); }, keep: (cursor) => { kept.push(cursor.x); } };
  const watch = createWatch({ service, panel, again: (ms, box = false) => { looks.push(`${ms}${box ? ' box' : ''}`); }, follow: (ms, box = false) => { follows.push(`${ms}${box ? ' box' : ''}`); }, whole: () => false, now: () => 42, ...options });
  const words = (...text) => text.map((t) => (typeof t === 'string' ? line(t) : { ...line(t[0]), x: t[1] }));
  const look = (why, x, ...text) => watch.read({ why, ms: 1, cursor: { x, y: 5 }, lines: words(...text) });
  const boxed = (why, ...text) => watch.read({ why, ms: 1, box: true, cursor: { x: 900, y: 5 }, lines: words(...text) });
  return { watch, log, looks, follows, kept, look, boxed };
}
test('the panel stays as long as the mouse moves about on the thing, and is not drawn again', async () => {
  const { watch, log, looks, follows, kept, look } = moving();
  await look('rest', 5, 'Gun');
  for (const x of [20, 35, 50, 30]) { watch.moved(true); await look('follow', x, 'Gun'); }
  await look('rest', 30, 'Gun'); // then it rests somewhere on it
  assert.deepEqual(log, ['show Gun']);
  assert.equal(follows.length, 4);
  assert.deepEqual(kept, [20, 35, 50, 30, 30], 'the panel hears where the mouse is, so that it can make room');
  assert.equal(looks.at(-1), '1000', 'and it goes on checking');
});
test('off the thing the panel goes: at once where something else is, after a second look where nothing is, however much the mouse moves', async () => {
  const one = moving();
  await one.look('rest', 5, 'Gun');
  one.watch.moved(true);
  await one.look('follow', 200, 'Gun', ['Ore', 200]);
  assert.deepEqual(one.log, ['show Gun', 'hide'], 'what the mouse only passes brings nothing up');
  await one.look('rest', 200, 'Gun', ['Ore', 200]);
  assert.deepEqual(one.log, ['show Gun', 'hide', 'show Ore']);
  const none = moving();
  await none.look('rest', 5, 'Gun');
  none.watch.moved(true);
  await none.look('follow', 300, 'Gun');
  assert.deepEqual(none.log, ['show Gun'], 'one look can misread');
  none.watch.moved(true);
  await none.look('follow', 400, 'Gun');
  assert.deepEqual(none.log, ['show Gun', 'hide']);
  none.watch.moved(true);
  assert.equal(none.follows.length, 3, 'with nothing up there is nothing to follow');
});
test('a single misread while the mouse moves is forgotten once the thing is read again', async () => {
  const { watch, log, look, boxed } = moving();
  await look('rest', 5, 'Gun');
  for (const text of ['...', 'Gun', '...', 'Gun']) { watch.moved(true); await look('follow', 20, text); }
  assert.deepEqual(log, ['show Gun']);
  const both = async (why) => { await look(why, 20, '...'); await boxed('again'); }; // each look at rest is at the mouse and at that box
  await both('rest');
  assert.deepEqual(log, ['show Gun'], 'the look at rest may misread as well');
  await both('again');
  assert.deepEqual(log, ['show Gun', 'hide']);
});
test('a spot between two where the thing was read is still on it, as long as its name stands where it stood', async () => {
  const { watch, log, look } = moving();
  await look('rest', 5, 'Gun');
  watch.moved(true);
  await look('follow', 54, 'Gun');
  for (let i = 0; i < 4; i++) { watch.moved(true); await look('follow', 30, 'Gun', 'hole'); }
  await look('rest', 30, 'Gun', 'hole');
  await look('again', 30, 'Gun', 'hole');
  assert.deepEqual(log, ['show Gun']);
  for (let i = 0; i < 2; i++) { watch.moved(true); await look('follow', 30, ['Gun', 80], 'hole'); } // the list was scrolled
  assert.deepEqual(log, ['show Gun', 'hide']);
});
test('in the inventory it looks at the box of the item while the mouse moves, since its name is only there', async () => {
  const { watch, log, follows, boxed } = moving();
  await boxed('key', 'box Gun');
  await watch.over(); // no longer because of the key
  await boxed('rest', 'box Gun');
  log.length = 0;
  for (let i = 0; i < 3; i++) { watch.moved(true); await boxed('follow', 'box Gun'); }
  assert.deepEqual([log, follows], [[], ['100 box', '100 box', '100 box']]);
  watch.moved(true);
  await boxed('follow');
  await boxed('follow');
  assert.deepEqual(log, ['hide']);
});
test('it goes at once when the game leaves the front or a page is closed, and a look from before brings nothing back', async () => {
  const { watch, log, look } = moving();
  await look('rest', 5, 'Gun');
  watch.moved(true);
  watch.moved();
  await look('follow', 5, 'Gun');
  assert.deepEqual(log, ['show Gun', 'hide']);
  const away = moving({ follow: () => false }); // outside the game nobody can look
  await away.look('rest', 5, 'Gun');
  away.watch.moved(true);
  assert.deepEqual(away.log, ['show Gun', 'hide']);
});
