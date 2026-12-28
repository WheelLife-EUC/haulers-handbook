'use strict';
// "Split the money", "Places I marked" and the warnings on the pages of runs, loops and places, over the real service.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');
const { faults, count } = require('./faults.cjs');

const SPLIT = 'progress?tab=split'; const DANGER = 'places?tab=danger'; const DAY = 86400000; const FORMS = ['wide', 'tall', 'narrow'];
const sound = (page, what, most = 225) => { assert.deepEqual(faults(page), [], what); assert.ok(count(page.root) <= most, `${what}: ${count(page.root)} words`); };
let turn = 0; const own = (o = {}) => ({ ...o, settings: { budget: 700000 + ++turn, ...o.settings } }); // each a service of its own
const CREW = { came: 1000000, holder: 'Kai', cut: null, people: [{ name: 'Kai', paid: 100000, share: 1 }, { name: 'Rhea', paid: 0, share: 1 }, { name: 'Tomo', paid: 0, share: 1 }] };
const split = (x, o = {}) => open(SPLIT, own({ ...o, before: async (api) => { await api.splitPut(x); } }));

test('nothing typed yet: what to do first', { skip }, async () => {
  for (const form of FORMS) { const page = await open(SPLIT, own({ form })); assert.match(page.big, /^Who gets how much\?/); assert.doesNotMatch(page.text, /Copy it|Start over/); sound(page, form); }
});
test('three people: who gets what and who sends it, and the text for the chat', { skip }, async () => {
  for (const form of FORMS) {
    const page = await split(CREW, { form }); assert.match(page.big, /^900,000 aUEC left over to share, after 100,000 you all paid/); assert.match(page.text, /Kai pays Rhea 300,000 aUEC/); assert.match(page.text, /Kai pays Tomo 300,000 aUEC/); sound(page, form);
    await page.press('Copy it for the chat'); assert.match(String(page.copied), /Kai pays Rhea 300,000/);
  }
});
test('a cut for the ship, shares, twelve people, a loss and a split that is even', { skip }, async () => {
  const page = await split(CREW); await page.press('A cut for the ship'); assert.match(page.text, /Whose ship was it\?/); sound(page, 'cut');
  await page.press('By shares'); assert.match(page.text, /Shares/); sound(page, 'shares');
  const loss = await split({ ...CREW, came: 10000 }); assert.match(loss.big, /^90,000 aUEC lost/); sound(loss, 'loss');
  const even = await split({ ...CREW, came: 0, people: CREW.people.map((p) => ({ ...p, paid: 0 })) }); sound(even, 'nothing came in');
  const many = await split({ ...CREW, holder: 'P1', people: Array.from({ length: 12 }, (_, i) => ({ name: `P${i + 1}`, paid: i * 1000, share: 1 })) }); assert.match(many.text, /More than 12 people do not fit/); sound(many, 'twelve', 330);
});
test('a name is added and taken off, a finished split goes to the list, is deleted and comes back', { skip }, async () => {
  const page = await split(CREW); await page.press('Take Tomo off the list'); assert.equal((await page.api.split()).people.length, 2); await page.note.undo(); assert.equal((await page.api.split()).people.length, 3);
  await page.press('It is paid'); assert.match(page.big, /^Who gets how much\?/); assert.match(page.text, /Split before Kai, Rhea, Tomo/); assert.equal((await page.api.split()).done.length, 1); sound(page, 'finished');
  await page.press('Rhea'); assert.equal((await page.api.split()).people[0].name, 'Rhea', 'the name is offered again');
});

const mark = (api, stop, more = {}) => api.addDanger({ place: stop.place, system: stop.system, how: 'attacked', ...more });
test('no place marked, and three marks in every state', { skip }, async () => {
  for (const form of FORMS) {
    const none = await open(DANGER, own({ form })); assert.match(none.big, /^No place marked yet/); sound(none, form);
    const page = await open(DANGER, own({ form, before: async (api) => { const { best } = await api.runs({}); await mark(api, best.from, { how: 'killed', words: 'two Cutlasses'}); await mark(api, best.to, { keep: true }); } }));
    assert.match(page.big, /^2 places to watch out for Only what you marked yourself/); assert.match(page.text, /two Cutlasses/); assert.match(page.text, /warns for good/); sound(page, `${form}, marked`);
  }
});
test('a mark is deleted and comes back, is kept for good, and the switch turns', { skip }, async () => {
  let short; const page = await open(DANGER, own({ before: async (api) => { const { best } = await api.runs({}); ({ short } = await mark(api, best.from)); } }));
  await page.press(`Keep for good: ${short}`); assert.equal((await page.api.dangers()).rows[0].keep, true);
  await page.press(`Delete the mark on ${short}`); assert.equal((await page.api.dangers()).rows.length, 0); await page.note.undo(); assert.equal((await page.api.dangers()).rows.length, 1);
  await page.press('Leave out places I marked'); assert.equal((await page.api.settings()).avoidMarked, true);
});
for (const [name, address, list] of [['trade runs', 'sell?tab=runs', 'runs'], ['all runs', 'sell?tab=routes', 'allRuns'], ['loops', 'sell?tab=loops', 'loops'], ['rounds', 'mine?tab=loops', 'digs']]) test(`${name}: a marked stop says so, and the switch leaves it out`, { skip }, async () => {
  const first = async (api) => { const d = await api[list]({}); const x = d.best ?? d.rows[0]; return x.from ?? x.stops?.[0] ?? x.shop ?? x.area; };
  for (const form of FORMS) { let stop; const page = await open(address, own({ form, before: async (api) => { stop = await first(api); await mark(api, stop); } })); assert.match(page.text, /[Yy]ou were attacked (here|at)/, `${form}: ${page.text.slice(0, 900)}`); sound(page, form, 385); assert.ok(page.root.querySelectorAll('.note').filter((n) => /You were attacked/.test(n.textContent)).length <= 1, 'said once'); }
  let stop; const page = await open(address, own({ before: async (api) => { stop = await first(api); await mark(api, stop); await api.setSettings({ avoidMarked: true }); } })); assert.doesNotMatch(page.text, /[Yy]ou were attacked/); assert.match(page.text, /Leave out one place I marked|Leave out 1 place I marked/); sound(page, 'left out', 385);
});
test('the page of a place: mark it, see it, take it back', { skip }, async () => {
  let id; const page = await open('places?tab=place&id=Area 18', own()); await page.press('More about Area 18'); await page.press('Attacked there? Mark it'); await page.press('Mark it');
  assert.equal((await page.api.dangers()).rows.length, 1); assert.match(page.text, /You were attacked here/); const again = await open('places?tab=place&id=Area 18', own({ before: async (api) => { await api.addDanger({ place: 'Area 18, ArcCorp', system: 'Stanton', how: 'attacked' }); } })); assert.match(again.text, /You were attacked here/); sound(again, 'marked');
  await again.press('Delete the mark on Area 18'); assert.equal((await again.api.dangers()).rows.length, 0);
});
test('a stop is marked from the page of a run, and taken back', { skip }, async () => {
  const run = await open('sell?tab=runs', own()); const { best } = await run.api.runs({}); const page = await open(['sell', { tab: 'runs', run: best.key }], own()); assert.match(page.text, /Attacked there\? Mark it/); await page.press('Attacked there? Mark it'); await page.press('Mark it');
  assert.equal((await page.api.dangers()).rows.length, 1); assert.match(page.note.words, /is marked\.$/); await page.note.undo(); assert.equal((await page.api.dangers()).rows.length, 0);
});
test('the message after an accident marks the place, only where the game told an exact one', async () => {
  const { attacked } = await import('../src/ui/frame/news.mjs'); const calls = []; const said = [];
  const call = async (...a) => { calls.push(a); return { id: 'x1', short: 'Area 18' }; }; const toast = (words, more) => said.push([words, more]);
  assert.equal(attacked({ what: 'dead', at: 5, near: null, system: 'Stanton' }, call, toast), null);
  const does = attacked({ what: 'dead', at: 5, near: 'Area 18, ArcCorp', system: 'Stanton' }, call, toast); assert.equal(does.words, 'Somebody killed me'); await does.go();
  assert.deepEqual(calls[0], ['addDanger', { place: 'Area 18, ArcCorp', system: 'Stanton', how: 'killed', at: 5, fromGame: true }]); assert.match(said[0][0], /^Area 18 is marked\. Runs that stop there warn you for 7 days\.$/); await said[0][1].undo(); assert.deepEqual(calls[1], ['dropDanger', 'x1']);
  assert.equal(attacked({ what: 'down', at: 5, near: 'Area 18, ArcCorp', system: 'Stanton' }, call, toast).words, 'Somebody attacked me');
});
