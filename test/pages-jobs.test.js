'use strict';
// The pages about jobs in the new window: open to you, one step away, not known yet, all of them with their filters, one job. The names are those of the plan.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs');
const { SAMPLE } = require('./ui/stage.cjs');
const dom = require('./dom.cjs');
const n = (x) => Math.round(x).toLocaleString('en-US');
/** ~443,000: three digits that count. */
const hour = (x) => { const p = 10 ** Math.max(0, String(Math.round(x)).length - 3); return `~${n(Math.round(x / p) * p)}`; };
const FRAME = 32; // so many words the frame shows around a page
const PLAY = { game: 'playing' };
const ID = { ling: '9d219d18-aeda-494c-bad6-30fb8d092949', wind: 'db9d9b2d-d850-4df1-ab0f-7fa2261e8f62', retake: 'b6aa9e70-a7cd-45b6-be8a-2e8bee8e0ecf', fleet: 'b7f13ef2-3122-4d78-9777-fdf36e7bd3dc', haul: 'f0a6adc6-ef64-4d4f-bf35-5368c870d7ad', done: '7c93c444-7bdf-42af-b4f5-ab8e8c926326', trade: 'eda899b9-c58b-48df-88d9-6b34368af2f2', prize: '2597ef18-f1d5-4d97-bba4-8b6f900ded50', hall: '18ada50b-fc77-4eec-a901-b4cc0fb11544', board: '8f55ec6b-8b65-4464-b1f1-28c43ca8aff0', evaluation: 'f2b7dbf6-3ff2-45cf-bf18-6765ef443c5e', firsts: 'bbb52b26-4a27-4afa-aac5-9299fde95dbf', oneOf: '878fe0c5-7061-427c-b574-79a884829ceb', orison: '9a92d449-f8d1-4766-bae1-462e1a2cab71', twice: '1b84720a-cfbe-4f79-910f-55c208566936', senior: 'd72da24d-c776-494b-9dda-dcaf1029b72a', chance: 'da4d1711-14cf-42bd-8c93-c08149209394', license: '50707b38-596f-4b2b-a440-f7d86fe04de0', intel: '4f735fe1-caec-4c9d-acba-606d8e096ba6', haulNow: '0466b429-89a3-4d4b-a298-d1870092d0e1', member: 'bdb0c983-e5a9-42e1-a172-ab216d66a6b7', master: 'e98d5f67-ab7b-4665-9551-7ca17c17394a', pafs: '50b65c1a-14ad-4e69-bba6-efac087a3735', asgard: '5bf19672-f057-4ccf-bdd4-d309edfeea15', favor: '1141c381-b38d-47af-b8eb-9b8a35985a8e' };
const at = (id, more = '') => `jobs?tab=job&id=${id}${more}`;
/** Goes from job to job on one page: a new page for each would start the service again. */
async function through(page, ids, look) { page.follows = true; for (const id of ids) { page.view.go(['jobs', { tab: 'job', id }]); await page.settled(); await look(id); } }
const left = (page) => page.region('left'); const right = (page) => page.region('right'); const cards = (page) => page.region('cards');
/** The words of a page as the frame counts them (frame/page.mjs): what stands further down in a list, a table or a row of bars does not count. */
const LATER = '.list li:nth-child(n + 5), tbody tr:nth-child(n + 5), .bars li:nth-child(n + 7), .ranges li:nth-child(n + 7), .unseen, [hidden], .hint, .toasts, svg';
const size = (el) => (el instanceof dom.Text ? el.data.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : el.matches(LATER) || !el.checkVisibility() ? 0 : el.childNodes.reduce((sum, x) => sum + size(x), 0));
/** The jobs open to the player, by name and giver. */
const names = async (api, o = {}) => new Set((await api.missions({ mine: 'can', limit: 5000, rest: true, ...o })).rows.map((r) => `${r.title}|${r.from}`));
/** One condition of a job of the list, for a job made up of such. */
const asks = async (api, id, kind) => (await api.mission(id)).check.checks.find((c) => c.kind === kind && !['ok', 'note', 'mind'].includes(c.state));
/** A page on which one job after the other stands that the sample data does not have: the real one with something else laid over it. */
async function madeUp(id, o = PLAY) {
  const answers = {}; const page = await open(at(id), { ...o, answers }); const real = await page.api.mission(id);
  return { page, real, async show(more) { answers.mission = async (x) => (x === id ? { ...structuredClone(real), ...more } : page.api.mission(x)); await page.again(); } };
}

// --- Open to you ---
test('the best job fits the hold', { skip }, async () => {
  const page = await open('jobs?tab=can', PLAY); assert.match(right(page), /^Cargo Hauling Opportunity with Ling Hauling /); assert.ok(page.data.rows.every((r) => !(r.box > 16)), 'a Cutlass Black takes boxes of up to 16 SCU');
  assert.match(left(page), /3 better ones need another ship/); await page.press('3 better ones need another ship');
  assert.match(page.small, /Retrieve Cargo Haul Needs a ship for 32 SCU boxes ~749,000/); assert.equal(page.small.match(/Needs a ship for 32 SCU boxes/g).length, 3); await page.press('Which ship can do it?'); assert.deepEqual(page.went, { screen: 'ships', list: 'rent', box: 32 });
  const { rows: [big] } = await page.api.ships({ q: 'C2 Hercules' }); const large = await open('jobs?tab=can', { settings: { shipId: big.id } }); assert.match(right(large), /^Red Level Contract: Retrieve Cargo Haul .* You can take this job/); assert.doesNotMatch(left(large), /another ship/);
});
test('the way to the start counts', { skip }, async () => {
  const page = await open('jobs?tab=can', PLAY); assert.match(left(page), /Red Wind Seeking New Haulers ~302,250 in 35 min Pyro ~435,000/); assert.doesNotMatch(left(page), /518,000/); assert.match(left(page), /Retake Platforms From Nine Tails 973,750 in 3 h for a group ~318,000/);
  await page.press('Red Wind Seeking New Haulers'); assert.match(right(page), /~435,000 an hour Could be half or double, flight counted\./);
  const there = await open('jobs?tab=can', { before: (api) => api.setSettings({ at: { place: 'Checkmate', name: 'Checkmate', system: 'Pyro', by: 'you', seen: SAMPLE } }) }); assert.match(right(there), /^Red Wind Seeking New Haulers .*~498,000 an hour/); assert.match(left(there), /Counted from Checkmate\. Somewhere else\?/); assert.doesNotMatch(right(there), /Counted from/, 'said once');
  const later = await open('jobs?tab=can', { game: 'later' }); assert.doesNotMatch(right(later), /Counted from/, 'no flight is in view'); await later.press('Red Wind Seeking New Haulers'); assert.match(left(later), /Counted from Area 18, where you were 10 h ago\. Somewhere else\?/); assert.doesNotMatch(right(later), /Counted from/, 'said once'); await later.press('Somewhere else?'); assert.deepEqual(later.asks, ['place']);
  assert.match(right(await open(at(ID.retake), { game: 'later' })), /Counted from Area 18, where you were 10 h ago\./); assert.doesNotMatch(right(await open(at(ID.retake), PLAY)), /Counted from/);
});
test('another star system has to bring a tenth more', { skip }, async () => {
  const page = await open('jobs?tab=can', PLAY); const [a, b] = page.data.rows; assert.equal(a.own, true); assert.equal(b.own, false); assert.ok(b.perHour * 1.1 > a.perHour); await page.press(b.title);
  assert.doesNotMatch(left(page), /needs a jump/); const levski = await open('jobs?tab=can', { answers: { bestJobs: async () => { const best = await page.api.bestJobs(); return { ...best, rows: best.rows.map((r, i) => (i === 1 ? { ...r, perHour: Math.round(best.rows[0].perHour * 1.05) } : r)) }; } } }); assert.match(left(levski), /What pays more needs a jump\./, 'the answer stands first, and why it is not the largest number'); const under = levski.data.rows.slice(1).map((r) => r.perHour); assert.deepEqual(under, [...under].sort((x, y) => y - x));
  page.follows = true; page.view.go(['jobs', { tab: 'all' }]); await page.settled(); const seen = page.data.rows.map((r) => r.perHour); assert.ok(page.data.rows.some((r) => !r.own)); assert.deepEqual(seen, [...seen].sort((x, y) => y - x), 'a list by the hour goes down from the top');
  const free = await open('jobs?tab=can', { ...PLAY, settings: { legalOnly: false } }); const order = free.data.rows.map((r) => r.title); assert.ok(order.indexOf('DEAD SAINTS - Trial Cargo Haul') < order.indexOf(a.title)); assert.match(left(free), /DEAD SAINTS - Trial Cargo Haul ~318,750 in 35 min Pyro Illegal ~518,000/);
  await free.press('DEAD SAINTS - Trial Cargo Haul'); assert.match(right(free), /^DEAD SAINTS - Trial Cargo Haul Pyro, one jump away/);
});
test('a start that nobody knows is said', { skip }, async () => {
  const page = await open('jobs?tab=can', PLAY); assert.doesNotMatch(right(page), /flight counted/); await page.press('About these numbers'); assert.match(page.small, /Start not known, so no flight is counted\./);
  await page.key('Escape'); await page.press('Red Wind Seeking New Haulers'); await page.press('About these numbers'); assert.match(page.small, /7 min to Monox are counted\./);
  const fresh = await open(at(ID.wind), { who: 'new' }); assert.match(right(fresh), /in 35 min, ~363,000 an hour/); await fresh.press('About these numbers'); assert.match(fresh.small, /The flight to its start is not known, so a rough one is counted\./, 'the 15 minutes the service counts for a way nobody knows');
});
test('a rank from before an update is asked for', { skip }, async () => {
  let api; const moved = [{ id: 'Foxwell Enforcement|FactionReputation', name: 'Foxwell Enforcement', was: 'Contractor' }]; const you = async () => { const all = await api.you(); return { ...all, ranks: { ...all.ranks, moved } }; };
  const page = await open('jobs?tab=can', { ...PLAY, before: (x) => { api = x; }, answers: { you } }); assert.match(page.region('head'), /^5\.0 changed the ranks of Foxwell Enforcement\. Are you still Contractor\? Yes Choose Not now$/);
  await page.press('Yes'); assert.equal(page.calls('setRep').length, 1); assert.equal(page.said, 'Noted: Contractor with Foxwell Enforcement.'); moved.length = 0; await page.news('book'); assert.equal(page.region('head'), '');
});
test('the best job respects legal only', { skip }, async () => {
  const page = await open('jobs?tab=can', PLAY); assert.match(page.big, /^175 jobs open to you$/); assert.ok(page.data.rows.every((r) => !r.illegal)); assert.equal(page.root.querySelector('[data-key="legal"]').dataset.hint, '19 illegal jobs are hidden.');
  await page.press('Legal only'); assert.deepEqual(page.calls('setSettings'), [[{ legalOnly: false }]]); await page.news('settings'); assert.equal(page.big, '194 jobs open to you'); assert.equal((await page.api.boot()).settings.legalOnly, false); assert.match(right(page), /^Cargo Retrieval Stanton Hauling Headhunters Illegal/);
  const near = await open('jobs?tab=near', { settings: { legalOnly: false } }); assert.equal(near.big, '139 jobs one step away'); await near.press('Legal only'); await near.news('settings'); assert.equal(near.big, '131 jobs one step away');
});
test('jobs for ships that mine, salvage or refuel are not offered without one', { skip }, async () => {
  const page = await open('jobs?tab=can', PLAY); assert.ok(page.data.rows.every((r) => !r.why || /^needs a (multi-tool|mining vehicle)/.test(r.why)), 'what one can carry is no reason'); page.view.go(['jobs', { tab: 'can', type: 'Salvage' }]); await page.settled(); assert.match(right(page), /Not with your Cutlass Black It needs a ship that can salvage\./); assert.equal(page.main, 'Which ship can do it?'); await page.press('Which ship can do it?'); assert.deepEqual(page.went, { screen: 'ships', list: 'rent', work: 'salvage' });
  const { rows: [vulture] } = await page.api.ships({ q: 'Vulture' }); const own = await open('jobs?tab=can&type=Salvage', { settings: { shipId: vulture.id } }); assert.match(right(own), /You can (most likely )?take this job/);
});
test('a new player gets an easy first job', { skip }, async () => {
  const page = await open('jobs?tab=can', { who: 'new' }); const { m } = page.data.job; assert.equal(m.title, 'ENTRY LVL. COURIER NEEDED IN STANTON'); const level = (name) => m.hard.find((x) => x.name === name).level;
  assert.ok(['Fighting', 'Danger', 'Know-how'].every((x) => level(x) <= 3)); assert.ok(level('Focus') < 6); assert.equal(m.box, null); assert.deepEqual(m.systems, ['Stanton']); assert.match(left(page), /Chosen for a first job: easy, in Stanton, alone, in any ship\./);
  assert.match(left(page), /I have no points with anybody yet Settles 401 jobs at once\./); assert.doesNotMatch(left(page), /Which ship/, 'one question at a time');
  await page.press('I have no points with anybody yet'); assert.deepEqual(page.calls('setRepAll'), [[true]]); assert.match(left(page), /Which ship do you fly\? 5 jobs with boxes would pay more\. Pick your ship/); await page.press('Pick your ship'); assert.deepEqual(page.asks, ['ship']);
  await page.note.undo(); await page.settled(); assert.match(left(page), /I have no points with anybody yet/);
});
test('an hour is always rough, and the same everywhere', { skip }, async () => {
  const page = await open('jobs?tab=can', PLAY); const some = page.data.rows.slice(0, 6); for (const r of some) assert.ok(left(page).includes(hour(r.perHour)), r.title); assert.ok(page.text.match(/\S+ an hour/g).every((x) => /^~\d/.test(x)), page.text.match(/\S+ an hour/g).join());
  await through(page, some.map((r) => r.uuid), async (id) => { const r = some.find((x) => x.uuid === id); assert.ok(right(page).includes(`${hour(r.perHour)} an hour`), r.title); assert.equal(/^~/.test(right(page).slice(right(page).indexOf(n(r.net)) - 1)), r.rough, `${r.title}: "~" only where the pay itself can be far off`); });
  await through(page, [ID.license], async (id) => { const m = await page.api.mission(id); assert.ok(m.cost > 0); assert.ok(right(page).includes(`About ${n(m.net)} aUEC in ${m.minutes} min, ${hour(m.perHour)} an hour After the ${n(m.cost)} you pay to take it. `), right(page)); });
  page.view.go(['jobs', { tab: 'can', all: true }]); await page.settled(); for (const r of some.slice(0, 2)) assert.ok(left(page).includes(hour(r.perHour)), r.title);
  const home = await open('home', PLAY); assert.ok(home.text.includes(`~${n(some[0].net)} for ${some[0].minutes} min ${some[0].title}`), 'the same job stands on Home');
});
test('one name and giver, one row', { skip }, async () => {
  for (const o of [PLAY, { who: 'new' }]) { const page = await open('jobs?tab=can', o); const names = page.data.rows.map((r) => `${r.title}|${r.from}`); assert.equal(new Set(names).size, names.length); }
  const page = await open('jobs?tab=can', PLAY); assert.equal(left(page).match(/Ling Hauling/g).length, 1);
});
test('a short name stays unique', { skip }, async () => {
  for (const address of ['jobs?tab=can', 'jobs?tab=can&by=all']) for (const o of [PLAY, { ...PLAY, settings: { legalOnly: false } }, { who: 'new' }]) { const page = await open(address, o); const names = page.root.querySelectorAll('.r-left .row b').map((b) => b.childNodes[0].textContent); assert.ok(names.length > 4); assert.equal(new Set(names).size, names.length, names.join(' | ')); }
});
test('the jump is said', { skip }, async () => {
  const page = await open('jobs?tab=can', PLAY); for (const r of page.data.rows.slice(0, 6)) { const row = page.rows().find((x) => x.startsWith(r.title.replace(/^.*: /, ''))) ?? page.rows()[0]; assert.equal(/ Pyro| Nyx/.test(row), !r.own, row); }
  await page.press('Red Wind Seeking New Haulers'); assert.match(cards(page), /1 Fly to Monox 7 min, one jump/); assert.equal(page.main, 'Show the way to Monox'); await page.press('Show the way to Monox'); assert.deepEqual(page.went, { screen: 'way', place: 'Monox', system: 'Pyro', job: ID.wind });
  const gate = await open(at(ID.senior), PLAY); assert.match(right(gate), /^Senior Hauler Needed for Large Shipment Pyro, one jump away/);
});
test('what a job opens is counted twice', { skip }, async () => {
  const page = await open('jobs?tab=near', PLAY); const { api } = page; assert.equal(page.big, '131 jobs one step away'); assert.match(left(page), /Security Contractor Evaluation 22 jobs ask for it first/); assert.equal(page.data.id, ID.evaluation);
  const m = await api.mission(ID.evaluation); assert.equal(m.opens.asks, 22); assert.equal(m.opens.now, 3); assert.equal(m.opens.rows.length, 22, 'one that waits for a job that is switched off is not counted and has no row'); await page.press('You get'); assert.match(cards(page), /22 jobs ask for it first, 3 open right away/);
  const before = await names(api); await page.press('I have done it'); assert.equal(page.said, 'Noted. 3 more jobs are open to you now.'); const after = await names(api); assert.equal([...after].filter((x) => !before.has(x)).length, 3);
  await page.note.undo(); await page.settled(); assert.deepEqual(await names(api), before);
});
test('jobs that open the same ones stand once', { skip }, async () => {
  const page = await open('jobs?tab=near', PLAY); assert.doesNotMatch(left(page), /Ambush Strike/); const all = page.rows('openers'); assert.equal(all.length, 4); assert.equal(new Set(all).size, 4); await page.press('More, far away or without pay'); assert.match(left(page), /Seeking Experienced Combat Pilots/); assert.match(left(page), /Wikelo Arrive to System/); assert.doesNotMatch(left(page), /Ambush Strike/);
});
test('the numbers in the tabs are those of the lists', { skip }, async () => {
  const can = await open('jobs?tab=can', PLAY); const { api } = can; const rows = async (o) => (await api.missions({ limit: 5000, rest: true, ...o })).rows; const [mine, near, all, about] = [await rows({ mine: 'can' }), await rows({ mine: 'near' }), await rows({}), await api.unknowns()];
  assert.equal(can.big, `${mine.length} jobs open to you`); assert.match(left(can), new RegExp(`Filter all ${mine.length}`));
  assert.equal((await open('jobs?tab=near', PLAY)).big, `${near.length} jobs one step away`); assert.match((await open('jobs?tab=ask', PLAY)).big, new RegExp(`of these ${about.unread} jobs`)); const list = await open('jobs?tab=all', PLAY); assert.equal(list.big, `${all.length} legal jobs in all`);
  const tabs = [`Open to you ${mine.length}`, `One step away ${near.length}`, `Not known yet ${about.unread}`, `All ${all.length}`, 'Ways to earn', 'Best money']; for (const address of ['jobs?tab=can', 'jobs?tab=near', 'jobs?tab=ask', 'jobs?tab=all', 'jobs?tab=all&system=Pyro', 'jobs?tab=can&filters=true']) assert.deepEqual((await open(address, PLAY)).tabs, tabs, `${address}: the filters change nothing about the tabs`);
  const reach = new Set(near.map((r) => r.uuid)); const shut = all.filter((r) => r.can === 'no' && !reach.has(r.uuid)); assert.equal(mine.length + near.length + about.unread + about.blind + shut.length, all.length, 'open + one step + not known + not open = all');
});
test('under 200 words', { skip }, async () => {
  for (const o of [PLAY, { who: 'new' }]) for (const address of ['jobs?tab=can', 'jobs?tab=near', 'jobs?tab=ask', 'jobs?tab=all', 'jobs?tab=can&filters=true', at(ID.ling), at(ID.fleet), at(ID.twice), at(ID.firsts)]) {
    const page = await open(address, o); const much = size(page.root) + FRAME; assert.ok(much <= 250, `${address} has ${much} words in two columns`); assert.ok(!page.presses.includes('Show the rest'));
    if (address.includes('id=')) { await page.turn('narrow'); const one = size(page.root) - size(page.root.querySelector('.r-left')) + FRAME; assert.ok(one <= 200, `${address} has ${one} words in one column`); }
  }
});
test('the filters of today are all there', { skip }, async () => {
  const page = await open('jobs?tab=all&filters=true', PLAY); const { api } = page; const block = (key) => page.root.querySelector(`[data-key="${key}"]`); const count = async (f) => (await api.missions({ mine: '', by: 'payHour', rest: true, limit: 1, ...f })).total; const kinds = page.data.kinds.map((k) => k.name); assert.ok(kinds.length > 8);
  const lists = { system: { Stanton: 'Stanton', Pyro: 'Pyro', Nyx: 'Nyx' }, minutes: { 'Up to 15 min': 15, '30 min': 30, '1 hour': 60 }, at: { 'In the mobiGlas': 'mobi', 'Guild Hall': 'guild', 'Notice board': 'local', 'On the spot': 'spot' }, by: { 'Most pay': 'pay', 'Most points': 'rep', 'Points for your time': 'repHour', 'Opens the most jobs': 'opens', Name: 'name' }, type: Object.fromEntries(kinds.map((k) => [k === 'Bounty Hunter' ? 'Bounty hunting' : k, k])) };
  const main = (total) => `Show ${n(total)} job${total === 1 ? '' : 's'}`; assert.equal(page.main, main(await count({}))); assert.match(right(page), /^What should the job be like\?/);
  for (const [k, options] of Object.entries(lists)) for (const [words, value] of Object.entries(options)) {
    const far = k === 'type' && !block(k).textContent.includes(words); if (far && !page.presses.some((x) => x.startsWith(words))) await page.press(`${kinds.length - 7} more kinds`); await page.press(words, { inside: far ? null : block(k) });
    assert.deepEqual(page.data.f, { [k]: value }); assert.equal(page.main, main(await count({ [k]: value })), words); await page.press('Clear all');
  }
  for (const [words, k, value] of [['Doable alone', 'solo', true], ['Can give a blueprint', 'blueprintsOnly', true], ['New in 5.0', 'show', 'new'], ['Event jobs too', 'events', true], ['Switched off right now', 'show', 'off']]) { await page.press(words); assert.deepEqual(page.data.f, { [k]: value }); assert.equal(page.main, main(await count({ [k]: value })), words); await page.press(words); assert.deepEqual(page.data.f, {}); }
  await page.type('A job, a company or a kind', 'red wind', { enter: false }); assert.equal(page.data.f.q, 'red wind'); assert.equal(page.main, main(await count({ q: 'red wind' }))); await page.press('Clear all');
  await page.press('Pyro'); await page.press('Doable alone'); assert.match(right(page), /^\d+ jobs fit /); await page.press(page.main); const total = await count({ system: 'Pyro', solo: true }); assert.equal(page.big, `${total} jobs fit`); assert.match(left(page), /Pyro Doable alone/);
  const { jobs } = (await api.boot()).settings; assert.deepEqual(jobs, { system: 'Pyro', solo: true }); const later = { ...PLAY, settings: { jobs } };
  const again = await open('jobs?tab=can&all=true', later); assert.deepEqual(again.data.f, { system: 'Pyro', solo: true }, 'what is set by hand is still there after a restart'); const linked = await open('jobs?tab=can&type=Salvage', later); assert.deepEqual(linked.data.f, { type: 'Salvage' }, 'a link brings its own');
  const by = await open('jobs?tab=can&filters=true', PLAY); await by.press('Pyro', { inside: by.root.querySelector('[data-key="system"]') }); const some = by.main; assert.match(some, /^Show \d+ jobs$/); await by.press(some); assert.equal(by.big, `${/\d+/.exec(some)[0]} jobs open to you`, 'the filters hold in the long list, whichever way one came to them'); assert.equal(by.root.querySelector('[data-key="set system"]').textContent.trim(), 'Pyro');
  const back = await open('jobs?tab=all', later); assert.deepEqual(back.data.f, { system: 'Pyro', solo: true }); await back.press('Take away Pyro'); assert.deepEqual(back.data.f, { solo: true }); await back.press('Filters'); await back.press('Clear all'); assert.deepEqual(back.data.f, {}); assert.deepEqual((await back.api.boot()).settings.jobs, {});
});

// --- One job ---
test('in a low window the button stands before the small print', { skip }, async () => {
  const page = await open(at('3a4b1d0e-1679-429a-ad2c-cd9463167018'), PLAY); const order = () => { const text = right(page); return [text.indexOf(page.main), text.indexOf('contract board')]; };
  let [button, print] = order(); assert.ok(print > 0 && print < button, right(page)); await page.turn('narrow'); [button, print] = order(); assert.ok(button > 0 && print > button, right(page));
});
test('the picture over the best job is not the one behind the page', { skip }, async () => {
  for (const o of [PLAY, { who: 'new' }]) { const page = await open('jobs?tab=can', o); const { api } = page; const list = (await api.missions({ mine: 'can', limit: 12, rest: true })).rows; await through(page, list.map((r) => r.uuid), (id) => { const over = /([\w-]+)\.avif$/.exec(page.root.querySelector('.r-left .banner img').getAttribute('src'))[1]; assert.ok(page.scene); assert.notEqual(over, page.scene, id); }); }
});
test('the large line is the first condition that decides', { skip }, async () => {
  const { page, real, show } = await madeUp(ID.wind); const { api } = page; const first = (...jobs) => ({ kind: 'first', state: 'ask', text: `Do one of these first: ${jobs.map((x) => `"${x.title}"`).join(' or ')}`, mine: 'Tick the one you have done', jobs });
  const job = async (id) => { const m = await api.mission(id); return { uuid: id, title: m.title, from: m.from, done: false }; }; const one = { ...first(await job(ID.chance)), text: 'Do "An Unprecedented Opportunity" first', mine: null }; const rankAsk = await asks(api, ID.senior, 'rank'); const rankNo = await asks(api, ID.fleet, 'rank'); const crimeOk = { kind: 'crime', state: 'ok', text: 'CrimeStat of 2 or lower', mine: 'Yours is 0', jobs: [], go: null };
  const rows = [
    [[crimeOk], 'yes', /You can take this job 1 condition met/, 'Show the way to Monox', 'Add to goals', 'I have done it'],
    [[{ kind: 'once', state: 'likely', text: 'It comes only once', mine: null, jobs: [] }], 'likely', /You can most likely take this job Unless you did it before: it comes only once\. 1 condition, none against you/, 'Show the way to Monox', 'I have done it'],
    [[rankAsk, crimeOk], 'ask', /Do you have Senior with Red Wind Linehaul\? It asks for 7,400 points in hauling\. 1 condition met, one open/, 'Yes, I have it', 'No', 'Read my ranks'],
    [[rankAsk, one], 'ask', /Two things to check first Senior with Red Wind Linehaul in hauling, 7,400 points.* Do \u201cAn Unprecedented Opportunity\u201d first/, 'Read my ranks', 'I have it', 'Done'],
    [[rankNo], 'no', /You need Sr\. Contractor with Foxwell Enforcement 750 more points\. The quickest way: /, 'Open that job', 'I have that rank', 'Add to goals'],
    [[one], 'ask', /Do \u201cAn Unprecedented Opportunity\u201d first It takes 5 min and pays 11,750 aUEC\./, 'Open that job', 'I have done it'],
    [[first(await job(ID.chance), await job(ID.evaluation))], 'ask', /Do one of these two jobs first .*Security Contractor Evaluation.*An Unprecedented Opportunity|Do one of these two jobs first .*An Unprecedented Opportunity.*Security Contractor Evaluation/, 'Open the best one', 'Done'],
    [[rankNo, one], 'no', /You can\u2019t take this job yet Sr\. Contractor with Foxwell Enforcement, 1,650 points.* Do \u201cAn Unprecedented Opportunity\u201d first/, 'Show this ladder', 'I have it', 'Done'],
    [[{ kind: 'cost', state: 'no', text: '850,000 aUEC to take it', mine: 'You have 214,500, so 635,500 more', jobs: [] }], 'no', /It costs 850,000 aUEC to take You have 214,500\./, 'Show what earns the rest', 'Add to goals'],
    [[{ kind: 'rival', state: 'no', text: 'It is gone after "ENTRY LVL. COURIER NEEDED IN NYX"', mine: null, jobs: [] }], 'no', /You can\u2019t take this job any more It is gone after \u201cENTRY LVL\. COURIER NEEDED IN NYX\u201d\./, 'Show jobs like it'],
    [[{ kind: 'off', state: 'no', text: 'It is switched off right now', mine: null, jobs: [] }], 'no', /Nobody can take this job right now It is switched off in the game\./, 'Show jobs like it'],
    [[{ kind: 'older', state: 'no', text: 'It stands only in an older list', mine: null, jobs: [] }], 'no', /You will probably not find this job any more It stands only in an older list\./, 'Show jobs like it'],
    [[{ kind: 'prison', state: 'ask', text: 'Only in prison', mine: null, jobs: [] }], 'ask', /Only in prison Merits, not aUEC\./, 'What to do in prison'],
  ];
  for (const [checks, can, says, main, ...others] of rows) { await show({ cost: checks[0].kind === 'cost' ? 850000 : null, check: { ...real.check, can, blind: false, checks } }); const text = right(page).replace(/^.*?flight counted\. /, ''); assert.match(right(page), says); assert.equal(page.main, main, text); for (const words of others) assert.ok(page.presses.some((x) => x.startsWith(words)), `${words} beside ${main}`); }
  await show({ check: { ...real.check, can: 'ask', blind: true, checks: [{ kind: 'first', state: 'ask', text: 'Do 10 other jobs first', mine: "The game's data doesn't say which ones", jobs: [] }] } }); assert.match(right(page), /The game\u2019s data does not say who can take this Do 10 other jobs first\. The game's data doesn't say which ones\. Look in the mobiGlas under Contracts, Hauling\./); assert.equal(page.main, 'Show me how to take it');
  await through(page, [ID.done], () => { assert.match(right(page), /You have done this job, and it comes only once You ticked it 8 h ago\./); assert.equal(page.main, 'Show jobs like it'); assert.ok(page.presses.includes('I have not done it')); });
  const only = await open(at(ID.fleet), { before: (x) => x.setCrime(3) }); only.follows = true; assert.match(right(only), /You can\u2019t take this job yet .*CrimeStat of 2 or lower ?Yours is 3 How to lose it/); await through(only, [ID.evaluation], () => {}); assert.match(right(only), /Get rid of your CrimeStat first This job takes 2 at most, yours is 3\./); assert.equal(only.main, 'How to lose it'); await only.press('How to lose it'); assert.deepEqual(only.went, { screen: 'help', tab: 'answer', id: 'wanted-by-law' });
});
test('every event job asks for the right event', { skip }, async () => {
  const page = await open(at(ID.orison), PLAY); const { api } = page; const events = await api.events(); const all = (await api.missions({ limit: 5000, rest: true, events: true })).rows.filter((r) => r.event); assert.equal(all.length, 92); page.follows = true; const seen = new Set();
  for (const r of all) { page.view.go(['jobs', { tab: 'job', id: r.uuid }]); await page.settled(); const [, name] = /Is (.+?) running right now\?/.exec(right(page)) ?? []; if (!name) continue; assert.ok(events.some((e) => e.name === name), r.title); if (seen.has(name)) continue; seen.add(name);
    await page.press('Yes, it runs'); assert.deepEqual(page.calls('setEvent').at(-1), [name, true]); assert.match(page.said, new RegExp(`^${name} runs, then\\.`)); assert.doesNotMatch(right(page), /running right now/); assert.equal((await api.mission(r.uuid)).check.checks.find((c) => c.kind === 'event').state, 'ok'); await page.note.undo(); await page.settled(); assert.match(right(page), /running right now/); }
  assert.deepEqual([...seen].sort(), events.map((e) => e.name).sort());
});
test('every job gets its steps', { skip }, async () => {
  const page = await open(at(ID.ling), PLAY); const { api } = page; const { rows } = await api.missions({ limit: 5000, rest: true, legalOnly: false, events: true }); assert.ok(rows.length > 800);
  for (const r of rows) { const { steps } = await api.mission(r.uuid); assert.ok(steps.length >= 2 && steps.length <= 5, `${r.title}: ${steps.length} steps`); for (const x of steps) for (const words of [x.big, x.small]) assert.doesNotMatch(words ?? '-', /^\s*$|null|undefined|\[/, r.title); }
  await through(page, rows.filter((_, i) => i % 60 === 0).map((r) => r.uuid), async (id) => { const { steps } = await api.mission(id); if (!/^1 /.test(cards(page).split('Briefing ')[1] ?? '')) await page.press('Steps'); steps.forEach((x, i) => assert.ok(cards(page).includes(`${i + 1} ${x.big}`), `${id}: ${x.big} in ${cards(page)}`)); });
});
test('a job that is not in the mobiGlas never says F1', { skip }, async () => {
  const page = await open(at(ID.ling), PLAY); const { api } = page; const { rows } = await api.missions({ limit: 5000, rest: true, legalOnly: false, events: true }); const other = rows.filter((r) => r.at !== 'mobi'); assert.ok(other.length > 30);
  for (const r of other) for (const x of (await api.mission(r.uuid)).steps) assert.doesNotMatch(`${x.big} ${x.small}`, /F1/, r.title);
  await through(page, [ID.retake, ID.hall, ID.board], () => { assert.match(right(page), /Not in the mobiGlas: /); assert.doesNotMatch(page.text, /F1/); assert.match(page.main, /^Show the way to /); });
  await through(page, [ID.retake], async () => { assert.match(right(page), /Not in the mobiGlas: it starts by itself at the shuttle platform\./); await page.press('Show the way to Orison'); assert.deepEqual(page.went, { screen: 'way', place: 'Orison', system: 'Stanton', job: ID.retake }); });
});
test('the quickest way up is the quickest', { skip }, async () => {
  const page = await open(at(ID.fleet), PLAY); const plan = await page.api.repPlan('Foxwell Enforcement|FactionReputation', { by: 'hour', legalOnly: true }); const [best] = plan.jobs; assert.ok(plan.jobs.every((j) => j.perHour <= best.perHour));
  const [, name, runs] = /The quickest way: \u201c(.+?)\u201d, (\d+) times, about 50 min\./.exec(right(page)); assert.ok(best.title.endsWith(name)); assert.ok(runs * best.gain >= plan.need && (runs - 1) * best.gain < plan.need); assert.match(right(page), /Foxwell Enforcement 900 of 1,650 points/);
  await page.press('Open that job'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'job', id: best.uuid });
});
test('the blueprints of a pool are all there', { skip }, async () => {
  const page = await open(at(ID.fleet), PLAY); const { pools: [pool] } = await page.api.missionMore(ID.fleet, true); assert.match(cards(page), /One of these 6 blueprints, every time/); assert.deepEqual(page.rows('pool 0'), pool.items.map((x) => x.name)); assert.equal(pool.items.length, 6);
  await page.api.setOwned(pool.items[1].blueprintId, true); await page.news('book'); assert.deepEqual(page.rows('pool 0').filter((x) => /you have it$/.test(x)), [`${pool.items[1].name} you have it`]); await page.press(pool.items[0].name); assert.deepEqual(page.went, { screen: 'blueprints', id: pool.items[0].blueprintId });
  // beside the steps it is one short line
  await through(page, [ID.ling, ID.retake], async (id) => { const { pools: [p] } = await page.api.missionMore(id, true); assert.equal(p.chance, 100); assert.ok(cards(page).includes(`1 of ${p.items.length} blueprints every time`), cards(page)); });
});
test('nothing is asked of the web before the press', { skip }, async () => {
  // the window remembers what the web said of a job, so these are jobs no other test opens
  let there = false; const real = await (await open(at(ID.ling, '&byGame=true'), PLAY)).api.mission(ID.ling); const asked = (page) => page.calls('missionMore').filter(([, saved]) => !saved); const more = { gives: [{ name: 'Helmet of thanks', count: 1 }], pools: [{ chance: 20, items: [{ name: 'Parallax Rifle', blueprintId: 'x', owned: false }, { name: 'Antium Core', blueprintId: 'y', owned: false }] }] };
  const answers = { missionMore: async (id, saved) => { if (!saved) there = true; return there ? more : { unasked: true, pools: [] }; }, mission: async (id) => ({ ...structuredClone(real), uuid: id, tips: [{ from: 'data', text: 'Can reward a blueprint.' }] }) };
  const page = await open(at('made-1', '&byGame=true'), { ...PLAY, answers }); assert.match(cards(page), /A blueprint, sometimes Look it up/); assert.ok(!page.presses.includes('Tips'), 'what the card says already is no tip'); await page.press('You get'); assert.match(cards(page), /Look up what else you get/); await page.press('Steps'); await page.news('game', page.states.playing); assert.equal(asked(page).length, 0);
  await page.press('A blueprint, sometimes'); assert.equal(asked(page).length, 1); assert.match(cards(page), /One of 2 blueprints in about 1 of 5 times/); await page.press('You get'); assert.match(cards(page), /One of these 2 blueprints, in about 1 of 5 times Parallax Rifle Antium Core Helmet of thanks/); assert.doesNotMatch(cards(page), /Look up/);
  there = false; const own = await open(at('made-2'), { ...PLAY, answers }); assert.equal(asked(own).length, 1, 'who opens a job himself wants to know all of it'); there = false; const listed = await open('jobs?tab=near', { ...PLAY, answers }); assert.equal(asked(listed).length, 0, 'the one that is only first in its list is not looked up');
  const failed = await open(at('made-3'), { ...PLAY, answers: { ...answers, missionMore: async (id, saved) => (saved ? { unasked: true, pools: [] } : { error: 'site is down' }) } }); assert.match(cards(failed), /A blueprint, sometimes It could not be looked up\. Try again/); await failed.press('A blueprint, sometimes'); assert.equal(asked(failed).length, 2);
});
test('done and undone', { skip }, async () => {
  const page = await open('jobs?tab=can', PLAY); const before = page.big; assert.equal(before, '175 jobs open to you'); const had = await names(page.api); await page.press('I have done it'); assert.deepEqual(page.calls('setDid'), [[[ID.ling], true]]); assert.equal(page.said, 'Noted. 1 more job is open to you now.'); const has = await names(page.api); assert.deepEqual([...had].filter((x) => !has.has(x)), ['Cargo Hauling Opportunity with Ling Hauling|Ling Family Hauling']); assert.equal(page.big, `${has.size} jobs open to you`); assert.notEqual(page.data.id, ID.ling, 'the best job is another one now');
  page.follows = true; page.view.go(['jobs', { tab: 'job', id: ID.ling }]); await page.settled(); assert.match(right(page), /You have done this job, and it comes only once You ticked it just now\./); await page.press('I have not done it'); assert.match(right(page), /You can most likely take this job/); page.view.go(['jobs', { tab: 'can' }]); await page.settled(); assert.equal(page.big, before); assert.equal(page.data.id, ID.ling);
  await through(page, [ID.wind], async () => { await page.press('I have done it'); assert.match(right(page), /Done\. It comes again in \d+ min\.|Done\./); if (page.presses.includes('Tell me then')) { await page.press('Tell me then'); assert.equal(page.calls('addTimer').length, 1); } await page.press('I have not done it'); assert.doesNotMatch(right(page), /Done\./); });
});
test('the gauges are read out', { skip }, async () => {
  const page = await open(at(ID.ling), PLAY); for (const words of ['Fighting 3 of 7', 'Focus 3 of 7', 'Danger 5 of 7, You might die and your ship could blow up', 'Know-how 4 of 7']) assert.ok(page.root.querySelectorAll('.gauge').some((g) => g.getAttribute('aria-label').startsWith(words)), words); assert.match(cards(page), /Danger you might die/);
});
test('several things are missing, and each has its own answer', { skip }, async () => {
  const page = await open(at(ID.intel), PLAY); assert.match(right(page), /You can\u2019t take this job yet Jr\. Contractor with InterSec Defense Solutions, 350 points ?You have 300, so 50 more I have it Do \u201cVanduul-Tech Smugglers\u201d first Done CrimeStat of 2 or lower ?Yours is 0/);
  await page.press('Done'); assert.equal(page.calls('setDid').length, 1); assert.match(right(page), /You need Jr\. Contractor with InterSec Defense Solutions 50 more points\./); await page.press('I have that rank'); assert.deepEqual(page.calls('setRep'), [['InterSec Defense Solutions|FactionReputation', 350]]); assert.match(right(page), /You can take this job|You can most likely take this job/);
  await page.note.undo(); await page.settled(); assert.match(right(page), /You need Jr\. Contractor/); await page.press('2 conditions met, one open'); assert.match(page.small, /^What it asks for .*You have 300, so 50 more I have it/);
  const which = await open(at(ID.firsts), PLAY); assert.match(right(which), /Eight things to check first/); await which.press('Show all 8'); assert.equal(which.presses.filter((x) => x === 'Done').length, 8);
});
test('the rank one has instead settles it as well', { skip }, async () => {
  const page = await open(at(ID.member), PLAY); await page.press('No'); assert.match(page.small, /^What are you with Red Wind Linehaul\? No points with them yet /); await page.press('Rookie'); assert.deepEqual(page.calls('setRep').map(([, min]) => min), [200]); assert.match(right(page), /You need Member with Red Wind Linehaul/); await page.note.undo(); await page.settled(); assert.match(right(page), /Do you have Member with Red Wind Linehaul\?/);
});
test('the job one is on says what the game says', { skip }, async () => {
  const page = await open('jobs?tab=can', PLAY); assert.match(left(page), /Your job: Small cargo haul to Area 18, 3 of 5 delivered/); await page.press('Your job: Small cargo haul to Area 18, 3 of 5 delivered'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'job', id: ID.haulNow, byGame: true });
  const mine = await open('jobs?tab=job', PLAY); assert.match(right(mine), /^Junior Rank - Direct Small Cargo Haul .*You are on this job Deliver 2 more SCU of Agricium to Area 18\. 3 of 5 delivered 35 min left/); assert.equal(mine.main, 'Show it over the game', 'one stands in Area 18 already'); assert.match(cards(mine), /^Steps You get/, 'nobody rated it, so how it goes takes the whole card'); assert.doesNotMatch(cards(mine), /not rated|Can you do it/); await mine.press('Show it over the game'); assert.deepEqual(mine.calls('follow'), [[{ kind: 'job', id: ID.haulNow }]]); assert.match(mine.said, /^Run the game in borderless window mode/); await mine.again(); assert.equal(mine.main, 'Shown over the game'); assert.equal(mine.root.querySelector('.main').getAttribute('aria-pressed'), 'true'); await mine.press('Shown over the game'); assert.equal(mine.calls('follow').length, 1); assert.equal(mine.calls('unfollow').length, 0, 'a second press stops nothing'); await mine.press('Stop this way'); await mine.again(); assert.equal(mine.main, 'Show it over the game');
  const done = (page) => page.root.querySelectorAll('.r-cards .steps li.done b').map((b) => b.textContent); assert.deepEqual(done(mine), ['Take the job', 'Load the boxes'], 'some of it is handed over already'); assert.match(mine.root.querySelector('.r-cards .steps li.now').textContent, /Hand it over/); assert.doesNotMatch(right(mine), /gives no time/, 'its clock is in view'); assert.equal(mine.module.draw(mine.view, mine.data).scene, 'city-night', 'the city the step leads to');
  const other = await open(at(ID.haul), PLAY); assert.deepEqual(done(other), []); assert.equal(other.module.draw(other.view, other.data).scene, 'freight');
  const odd = await open('jobs?tab=job', { game: 'rough' }); assert.match(right(odd), /^A job nobody has written down You are on this job .*It is in no list, so its pay and what it needs are not known\./); assert.equal(odd.main, 'Show the jobs open to you');
});
test('a job that left the data says so', { skip }, async () => {
  const page = await open(at('00000000-0000-0000-0000-000000000000'), PLAY); assert.match(right(page), /^This job is no longer in the game\u2019s data It may have been taken out with the last patch\./); assert.equal(page.main, 'Show the jobs open to you'); assert.match(left(page), /175 jobs open to you/);
});
test('nothing found says why, and what brings something back', { skip }, async () => {
  const word = await open('jobs?tab=all&q=zzzz', PLAY); assert.match(left(word), /^No job has \u201czzzz\u201d in its name Try one word of it\./); await word.press('Clear the search'); assert.equal(word.big, '699 legal jobs in all');
  const both = await open('jobs?tab=all&type=Investigation&system=Pyro&minutes=15', PLAY); assert.match(left(both), /^No job fits all of these filters/); assert.equal(both.main, 'Clear the filters'); await both.press('Clear the filters'); assert.equal(both.big, '699 legal jobs in all');
  const saints = await open('jobs?tab=all&q=dead saints', PLAY); assert.match(left(saints), /^\d+ jobs fit, but they are illegal/); await saints.press('Show them'); assert.deepEqual(saints.calls('setSettings'), [[{ legalOnly: false }]]); await saints.news('settings'); assert.match(saints.big, /^\d+ jobs fit$/);
});
test('hardly anything in the lists, and there is still an answer', { skip }, async () => {
  let api; const page = await open('jobs?tab=can', { ...PLAY, before: (x) => { api = x; }, answers: { bestJobs: async (...a) => ({ ...await api.bestJobs(...a), rows: [], other: [], better: 0 }) } });
  assert.match(left(page), /^175 jobs open to you Their pay or time is not known, so none can be called the best\. Show all 175 Your job: Small cargo haul to Area 18, 3 of 5 delivered Legal only$/); assert.equal(right(page), ''); await page.press('Show all 175'); assert.equal(page.went.all, true); assert.equal(page.data.total, 175);
  const old = await open('jobs?tab=near', { ...PLAY, before: async (x) => { for (let all = await x.openers(); all.length; all = await x.openers()) await x.setDid(all.map((r) => r.uuid), true); } }); const [next] = (await old.api.nextRanks({ limit: 20 })).sort((a, b) => b.opens.count - a.opens.count);
  assert.equal(old.big, `${n(next.need)} more points with ${next.faction} open ${next.opens.count} jobs 17 jobs are one step away, and no other job comes first any more.`); assert.equal(old.main, 'Show this ladder'); await old.press('Show this ladder'); assert.deepEqual(old.went, { screen: 'progress', tab: 'rank', id: next.id });
});
test('what a link asks for stands open at once', { skip }, async () => {
  const page = await open('jobs?tab=can&q=red wind seeking', PLAY); assert.equal(page.big, '2 jobs open to you'); assert.match(left(page), /\u201cred wind seeking\u201d/); assert.match(right(page), /^Red Wind Seeking New Haulers /); const one = await open('jobs?tab=all&q=Red Wind Seeking New Couriers', PLAY); assert.equal(one.big, '1 job fits'); assert.match(right(one), /^Red Wind Seeking New Couriers /); const near = await open('jobs?tab=can', PLAY); assert.deepEqual(near.find('seeking new').map((r) => [r.name, r.line, r.address[1].id]), [['Red Wind Seeking New Haulers', '~302,250 in 35 min', ID.wind]]); assert.equal(near.find('red wind').length, 2, 'by the company as well'); assert.equal(near.find(' '), null);
});
test('the same jobs as a table', { skip }, async () => {
  const page = await open('jobs?tab=can&all=true', PLAY); await page.press('As a table'); assert.equal(page.table.length, 20); assert.deepEqual((await page.api.boot()).settings.jobs, { table: true }, 'kept over a restart'); page.follows = true; const ling = page.table.find((r) => /^Cargo Hauling Opportunity with Ling Hauling Most likely open$/.test(r[0])); assert.deepEqual(ling.slice(1, 6), ['~479,500', '~443,000', '+100', '65 min', '11']); assert.match(page.table[0][0], /Retrieve Cargo Haul Open to you, needs a ship for 32 SCU boxes$/); await page.press('Pays'); const pays = page.table.map((r) => Number(r[1].replace(/[^\d]/g, ''))); assert.deepEqual(pays, [...pays].sort((a, b) => b - a));
  await page.press('Retake Platforms From Nine Tails'); assert.equal(page.went.id, ID.retake); assert.match(right(page), /^Retake Platforms From Nine Tails/); await page.back(); assert.ok(page.table, 'Back brings the table'); await page.press('As a list'); assert.equal(page.table, null); assert.ok(page.rows('jobs').length);
});
test('once the ranks are settled nothing is asked any more', { skip }, async () => {
  const page = await open('jobs?tab=ask', { who: 'new' }); assert.match(page.big, /^One answer settles 401 of these 426 jobs Is your character new\?$/); assert.equal(page.main, 'Yes, I have no points with anybody yet'); await page.press(page.main); assert.deepEqual(page.calls('setRepAll'), [[true]]);
  assert.match(left(page), /^Nothing left to ask about your ranks 25 jobs still hang on what you did before\./); assert.equal(page.main, 'Show what is open to you'); await page.press(page.main); assert.deepEqual(page.went, { screen: 'jobs', tab: 'can' });
  const known = await open('jobs?tab=ask', PLAY); assert.match(known.big, /^One answer settles 256 of these 290 jobs Have you done jobs for anyone else than the 5 whose rank is known\?$/); await known.press('Citizens For Prosperity'); assert.equal(known.went.tab, 'you'); assert.match(known.went.first, /^Citizens For Prosperity\|/);
});
test('a trade says what he wants and how much of it is there', { skip }, async () => {
  const page = await open(at(ID.prize), PLAY); assert.match(right(page), /^Very Hungry Wikelo Emporium He draws one of 16 prizes at random Do \u201cWikelo Arrive to System\u201d first/); assert.match(cards(page), /You still need 2 things Berry Blend Smoothie 0 of 1 Ermer Family Farms Fat Free Ice Cream 0 of 1 See the trade/);
  await page.press('You get'); assert.match(cards(page), /One of these 16, drawn at random/); assert.match(cards(page), /The game files also list .* with a chance close to zero\./); await page.press('See the trade'); assert.deepEqual(page.went, { screen: 'progress', tab: 'trade', id: ID.prize });
  const { thing } = await import('../src/ui/parts/index.mjs'); const lines = (el) => el.querySelectorAll('path').map((p) => p.getAttribute('d')).join(); const drawn = () => page.root.querySelectorAll('[data-key="gives"] .portrait').map(lines); page.view.go(['jobs', { tab: 'job', id: ID.trade }]); page.follows = true; await page.settled(); assert.match(right(page), /He gives you 4 pieces of armor Do/); await page.press('You get'); assert.deepEqual(drawn(), ['arm', 'legs', 'torso', 'helmet'].map((x) => lines(thing(x))));
  await through(page, [ID.asgard], () => assert.match(right(page), /He gives you the Anvil Asgard Wikelo War Special/)); await page.press('You get'); assert.deepEqual(drawn(), [lines(thing('ship'))]); await through(page, [ID.favor], () => assert.match(right(page), /He gives you a Wikelo Favor/));
});
test('the keys alone lead through the page', { skip }, async () => {
  const page = await open('jobs?tab=can', PLAY); const all = page.root.querySelectorAll('h1, h2, .main'); assert.ok(all.indexOf(page.root.querySelector('h1')) < all.indexOf(page.root.querySelector('.main')), 'the large line, then the main button'); const list = page.root.querySelectorAll('[data-key="jobs open to you"] button, .r-left .list button'); assert.equal(list.filter((b) => b.getAttribute('tabindex') !== '-1').length, 1, 'a list is one stop');
  page.reach('Cargo Hauling Opportunity'); await page.key('ArrowDown'); assert.match(page.focus, /^Red Wind Seeking New Haulers/); await page.key('ArrowDown'); assert.match(page.focus, /^Destroy Outlaw Threat/); await page.key('Enter'); assert.match(right(page), /^Orange Level Contract: Destroy Outlaw Threat/); assert.equal(page.went.tab, 'can');
  page.reach('Steps'); await page.key('ArrowRight'); assert.match(cards(page), /points with/);
});
test('news leave the reader where he is', { skip }, async () => {
  const page = await open('jobs?tab=can', PLAY); await page.press('Red Wind Seeking New Haulers'); await page.press('You get'); page.reach('Destroy Outlaw Threat'); await page.news('book'); assert.match(page.focus, /^Destroy Outlaw Threat/); assert.match(right(page), /^Red Wind Seeking New Haulers/); assert.match(cards(page), /points with Red Wind Linehaul/);
  await page.press('1 condition met'); const small = page.small; assert.match(small, /^What it asks for CrimeStat of 2 or lower/); await page.news('game', page.states.playing); assert.equal(page.small, small, 'a small window stays open');
});
test('the first of several with one name is not called the only one', { skip }, async () => {
  const id = '8419c7de-5b76-4e15-af19-6e1e54f13989'; const page = await open(at(id), { ...PLAY, before: (api) => api.setDid([id], true) }); assert.match(right(page), /You have done the first one, others of the same name come after it/); assert.doesNotMatch(right(page), /comes only once/);
});
test('Back brings everything back', { skip }, async () => {
  const page = await open('jobs?tab=can', PLAY); page.follows = true; await page.press('In all'); assert.match(left(page), /973,750 aUEC in 3 h/); await page.press('Red Wind Seeking New Haulers'); await page.press('You get'); const all = () => [page.big, left(page), right(page), cards(page)]; const before = all(); assert.match(before[3], /\+250 points/); await page.press('Show the way to Monox'); assert.equal(page.went.screen, 'way'); await page.back(); assert.deepEqual(all(), before);
  page.view.go(['jobs', { tab: 'all' }]); await page.settled(); await page.press('Show 50 more'); assert.equal(page.rows('jobs').length, 56); const row = page.root.querySelectorAll('[data-key="jobs"] .row')[20]; const name = row.querySelector('b').childNodes[0].textContent.trim(); await page.press(name, { inside: row }); assert.ok(right(page).startsWith(name)); assert.equal(page.rows('jobs').length, 56); await page.press('Briefing'); await page.press(page.main); const went = page.went.screen !== 'jobs' || page.went.tab !== 'all'; if (went) await page.back(); assert.ok(right(page).startsWith(name)); assert.equal(page.rows('jobs').length, 56);
});
test('the lists that are not there are said by the frame', { skip }, async () => {
  for (const lists of ['coming', 'lost']) for (const address of ['jobs?tab=can', 'jobs?tab=ask', at(ID.ling)]) assert.equal((await open(address, { who: 'new', lists })).waits, true, `${address} ${lists}`); const down = await open('jobs?tab=can', { lists: 'down' }); assert.equal(down.waits, false); assert.match(down.big, /jobs open to you$/);
});

// --- What somebody with fresh eyes found ---
test('nobody reads "Yes" about a job the check says no to', { skip }, async () => {
  const page = await open(at(ID.pafs), PLAY); assert.match(right(page), /Not with your Cutlass Black It needs a ship for 32 SCU boxes\. No other conditions/); assert.match(cards(page), /^How hard is it\? Doable alone/); await through(page, [ID.fleet], () => assert.match(cards(page), /^How hard is it\? For a group/)); await through(page, [ID.retake], () => assert.match(cards(page), /^Can you do it\? Yes, with friends/));
  const { rows } = await page.api.missions({ limit: 5000, rest: true, legalOnly: false }); const some = [...rows.filter((r) => r.why).filter((_, i) => i % 4 === 0), ...rows.filter((r) => r.can === 'no').filter((_, i) => i % 6 === 0), ...rows.filter((_, i) => i % 25 === 0)]; assert.ok(some.length > 60);
  await through(page, some.map((r) => r.uuid), (id) => { const sure = /You can (most likely )?take this job/.test(right(page)) || /You are on this job/.test(right(page)); if (!sure) assert.doesNotMatch(cards(page), /^Can you do it\? Yes/, id); });
});
test('a job the ship cannot do says so before it asks for a rank', { skip }, async () => {
  const list = await open('jobs?tab=all', PLAY); assert.match(list.rows('jobs')[0], /^Master Hauler Needed for Large Shipment .*needs another ship/); const all = await open(`jobs?tab=all&id=${list.data.rows[0].uuid}`, PLAY); assert.match(right(all), /Not with your Cutlass Black It needs a ship for 32 SCU boxes\. And Master with Red Wind Linehaul\. 1 condition met, one open/); assert.equal(all.main, 'Which ship can do it?');
  await all.press('1 condition met, one open'); assert.match(all.small, /^What it asks for It needs a ship for 32 SCU boxes\. ?Yours is a Cutlass Black .*Master with Red Wind Linehaul.*I have it/); await all.press('I have it'); assert.equal(all.calls('setRep').length, 1); assert.match(right(all), /Not with your Cutlass Black It needs a ship for 32 SCU boxes\. 2 conditions|Not with your Cutlass Black It needs a ship for 32 SCU boxes\. Both conditions met/);
  const page = await open(at(ID.master), PLAY); const gone = /Nobody can take|will probably not find|any more|comes only once|Only in prison|It comes after a job|You are on this job/; const { rows } = await page.api.missions({ limit: 5000, rest: true, legalOnly: false }); const ships = rows.filter((r) => /^needs a ship/.test(r.why ?? '')); assert.ok(ships.length > 50);
  await through(page, ships.map((r) => r.uuid), (id) => { if (!gone.test(right(page))) assert.match(right(page), /Not with your Cutlass Black/, id); });
});
test('an illegal job is marked wherever it stands', { skip }, async () => {
  const o = { ...PLAY, settings: { legalOnly: false } }; const page = await open('jobs?tab=can', o); const bad = page.data.rows.filter((r) => r.illegal); assert.ok(bad.length >= 4); page.data.rows.slice(0, 6).forEach((r, i) => assert.equal(/Illegal/.test(page.root.querySelectorAll('.r-left .rows .row')[i].textContent), r.illegal, r.title));
  const near = await open('jobs?tab=near', o); assert.match(near.rows('openers')[0], /^Setting a Trap .*Illegal/); assert.doesNotMatch(near.rows('openers')[1], /Illegal/); const table = await open('jobs?tab=can&all=true', o); await table.press('As a table'); assert.match(table.root.querySelector('tbody').textContent, /illegal/);
});
test('without a job the page says so, or that the game is silent', { skip }, async () => {
  const idle = await open('jobs?tab=job', { game: 'menu' }); assert.match(right(idle), /^You are on no job right now Take one in the mobiGlas, and it shows here\./); assert.equal(idle.main, 'Show the jobs open to you');
  for (const game of ['later', 'off']) assert.match(right(await open('jobs?tab=job', { game })), /^The game is not connected The job you are on shows here while the game runs\./); assert.match(right(await open(at('00000000-0000-0000-0000-000000000000'), { game: 'menu' })), /^This job is no longer in the game/);
});
test('not connected, the list says where the flights are counted from', { skip }, async () => {
  const page = await open('jobs?tab=can', { game: 'later' }); assert.match(left(page), /Counted from Area 18, where you were 10 h ago\. Somewhere else\?/); assert.doesNotMatch(left(await open('jobs?tab=can', PLAY)), /Counted from/);
});
test('the first step says why it is the first, and the ranks stand by what they open', { skip }, async () => {
  const page = await open('jobs?tab=near', PLAY); assert.match(left(page), /22 jobs ask for it first 15,750 in 5 min In your star system, comes only once\. 3 open right after it\./); const { ladders } = page.data; assert.deepEqual(ladders.map((r) => r.opens.count), ladders.map((r) => r.opens.count).sort((a, b) => b - a));
  assert.match(left(page), /Foxwell Enforcement opens 7 jobs, the best ~397,000 an hour 750 more InterSec Defense Solutions opens 3 jobs, the best ~409,000 an hour 50 more/);
});
test('in one column the best job has its button', { skip }, async () => {
  for (const [address, id] of [['jobs?tab=can', ID.ling], ['jobs?tab=near', ID.evaluation]]) { const page = await open(address, { ...PLAY, form: 'narrow' }); assert.equal(page.main, 'Open the job'); assert.ok(left(page).indexOf('Open the job') < left(page).search(/Legal only(?!.*Legal only)|Red Wind/) || address.endsWith('can')); await page.press('Open the job'); assert.equal(page.view.params.id, id); }
  assert.ok(!(await open('jobs?tab=can', PLAY)).presses.includes('Open the job'));
});
test('a ship the data does not know is judged by nobody', { skip }, async () => {
  const page = await open(at(ID.pafs), { game: 'rough' }); assert.match(right(page), /Can your Prototype X do this\? Nobody knows whether it takes boxes of 32 SCU\./); assert.doesNotMatch(right(page), /Not with your/); assert.match(cards(page), /^How hard is it\?/);
  const list = await open('jobs?tab=can', { game: 'rough' }); assert.doesNotMatch(left(list), /need another ship/); assert.match(left(list), /may not fit/); assert.equal(list.data.rows[0].unknownBox, false, 'a job whose boxes nobody can judge is never the first');
  const { page: known, show } = await madeUp(ID.ling); await show({ unknownBox: true, box: 32, why: null }); assert.match(right(known), /Can your Cutlass Black do this\? Nobody knows whether it takes boxes of 32 SCU\./); // as soon as the service says it
});
test('one thing has one name, and one is one', { skip }, async () => {
  const page = await open('jobs?tab=all&filters=true', PLAY); assert.doesNotMatch(left(page), /By the hour/); assert.match(left(page), /Legal only/); const button = page.root.querySelectorAll('button').find((x) => /^Filters$/.test(x.textContent.trim())); assert.equal(button.getAttribute('aria-pressed'), 'true'); await page.press('Filters'); assert.match(left(page), /By the hour/);
  const { page: one, real, show } = await madeUp(ID.member); const checks = structuredClone(real.check.checks); checks.find((c) => c.rank).rank.min = 1; await show({ check: { ...real.check, checks } }); assert.match(right(one), /It asks for 1 point in/);
});
test('the list lights the first job that can be taken, not one that cannot', { skip }, async () => {
  const met = new Set(); for (const o of [PLAY, { who: 'new' }]) for (const more of ['', '&system=Pyro', '&system=Stanton', '&type=Hauling', '&type=Delivery']) {
    const page = await open(`jobs?tab=all${more}`, o); const shown = page.data.rows.slice(0, 6); const fits = shown.filter((r) => !r.off && !(o === PLAY && r.why)); const free = fits.find((r) => ['yes', 'likely'].includes(r.can)); const lit = shown.find((r) => r.uuid === page.data.id);
    assert.equal(lit, free ?? fits.find((r) => r.can === 'ask') ?? shown[0], more); met.add(free ? (free === shown[0] ? 'first' : 'later') : 'none');
  }
  assert.ok(met.has('later') && met.has('none'), [...met].join()); const first = (await open('jobs?tab=all', PLAY)).data.rows[0].uuid; assert.equal((await open(`jobs?tab=all&id=${first}`, PLAY)).data.id, first, 'one that was picked stays');
});
test('the job one is on leads from the ship to the cargo area of the place it names', { skip }, async () => {
  const page = await open('jobs?tab=job', PLAY); assert.match(page.text, /Cargo area at Area 18/); assert.doesNotMatch(page.text, /big platform with a screen/, 'folded until somebody wants it');
  await page.press('Cargo area at Area 18'); assert.match(page.text, /inside the hangar you land in.*big platform with a screen beside it/);
});
test('a job that a player could not hand in says so on its page, and no other job does', { skip }, async () => {
  const words = /A player couldn't hand this in at Grim HEX on December 26, 2026/;
  const page = await open(at('f56b2ee1-1729-4374-a2d5-f6a5607f3a5d'), PLAY); assert.match(page.text, words);
  assert.doesNotMatch((await open(at(ID.haul), PLAY)).text, words);
});
