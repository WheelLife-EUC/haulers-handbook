'use strict';
// What the card over the game suggests: the same as Home, in words and keys, and when an idea no longer fits.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { make, mission, world } = require('./world.cjs');
const data = process.env.HELPER_SAMPLE || path.join(__dirname, '..', 'data');
const { stage } = require('./ui/stage.cjs');
const temp = require('./temp.cjs');
const states = require('./gamestates.cjs')();
const skip = require('node:fs').existsSync(path.join(data, 'cache')) ? false : 'needs lists that were fetched';

const JOB = 'j1';
/** The helper in a small world of its own. `is` is what the game tells. */
function small({ jobs = [mission(JOB, 'Clear the yard', { giver: 'Headhunters', systems: ['Stanton'], rewardMin: 30000, rewardMax: 30000, minutes: 20, group: 'Mercenary' })], says = {}, run = null } = {}) {
  const lists = world(); lists.wikiMissions.push(...jobs); const { s } = make({ data: lists }); const { api } = s;
  const is = { money: 100000, crime: 0, low: [], happened: null, job: null, ...says }; const game = { ...states.playing, get now() { return { ...states.playing.now, ...is }; } }; api.game = () => game;
  api.coachSet({ on: false, asked: true, money: 100000 }); api.runs = () => ({ best: run });
  return { api, is, first: () => api.ideas()[0], texts: (x) => [x.step.title, x.step.why, ...x.step.how, x.step.then].join('\n') };
}
const RUN = { key: 'r', id: 'commodity|agricium', name: 'Agricium', scu: 46, cost: 80000, profit: 24600, oldest: Date.UTC(2020, 0), warnings: [{ kind: 'byHand', ends: ['to'] }, { kind: 'unsafe', ends: ['from'] }], way: { seconds: 400, jumps: 1, here: false }, from: { place: 'Shubin, Daymar', system: 'Pyro' }, to: { place: 'Area 18, ArcCorp', system: 'Stanton' } };

test('without a ship it says how to get into one, and without ranks how to show them', () => {
  const { api, texts } = small(); const all = api.ideas(); const of = (kind) => all.find((x) => x.kind === kind);
  assert.match(texts(of('ship')), /Fleet Manager terminal[^]*Retrieve[^]*Sit down in the pilot's seat/); assert.match(texts(of('ranks')), /Press F1 and open Rep[^]*Pick an organization on the left[^]*Rest the mouse there[^]*press Ctrl \+ Alt \+ R/);
  assert.equal(all.length, new Set(all.map((x) => x.key)).size); assert.ok(all.every((x) => x.step.id === `now:${x.key}` && x.step.n === null && x.step.how.length && x.step.keys));
});
test('a CrimeStat goes first, then a tank that is low, with the steps of Help', () => {
  const { api, is, first } = small({ says: { crime: 2, low: [{ what: 'jump fuel', share: 0.1, help: 'refuel-repair-restock' }] } }); const [one, two] = api.ideas();
  assert.deepEqual([one.kind, one.step.title, one.step.why], ['wanted', 'Clear your name', 'You are wanted: CrimeStat 2.']); assert.deepEqual(one.step.how, api.coachAnswer('wanted-by-law').steps);
  assert.deepEqual([two.step.title, two.step.why], ['Refuel your ship', 'Your quantum fuel is low: 10% left.']); is.crime = 0; assert.equal(api.ideaFits(one), false); assert.equal(first().kind, 'low'); is.low = []; assert.equal(api.ideaFits(two), false);
});
test('a run names what it brings, what speaks against it, and how the card leads through it', () => {
  const { api, is, texts } = small({ run: RUN }); api.first = () => ({ kind: 'run', run: RUN, rest: [], more: [] }); const [x] = api.ideas(); const said = texts(x);
  assert.equal(x.step.title, 'Buy 46 SCU of Agricium and sell it at Area 18'); assert.match(x.step.why, /^Brings 24,600 aUEC, worked out from prices up to \d+ days old\. In Pyro nobody protects you\.$/);
  assert.match(said, /Press Ctrl \+ Alt \+ H[^]*"Show it over the game"[^]*Fly to Shubin in Pyro, 7 min, one jump\.\nBuy 46 SCU of Agricium there for 80,000 aUEC: press F[^]*Fly to Area 18 in Stanton and sell it there\./);
  const fits = () => api.ideaFits({ ...x, at: { ...x.at, money: 100000 } }); const has = (money) => api.coachSet({ money });
  assert.equal(fits(), true); has(99000); assert.equal(fits(), true, 'a drink changes nothing'); has(60000); assert.equal(fits(), false, 'too little by now'); has(21000); assert.equal(fits(), true, 'the cargo is bought'); is.crime = 1; assert.equal(fits(), false);
});
test('a run that brings next to nothing is no idea', () => { const { api } = small({ run: { ...RUN, profit: 1300 } }); assert.ok(!api.ideas().some((x) => x.kind === 'run')); });

test('cargo aboard is sold before anything new begins, until it is gone', () => {
  const { api, is, texts } = small({ run: RUN }); const row = { id: 'commodity|gold', name: 'Gold', scu: 34, mine: true }; let aboard = { on: true, rows: [row], scu: 34, best: { short: 'Area 18', system: 'Stanton', pay: 204300, updatedAt: Date.now() - 3 * 86400000, here: false }, ask: null };
  api.cargoAboard = () => aboard; const [x] = api.ideas(); assert.deepEqual([x.kind, x.step.title], ['cargo', 'Sell your 34 SCU of Gold at Area 18']); assert.match(texts(x), /Brings about 204,000 aUEC, worked out from prices up to .+\.\nFly to Area 18 in Stanton\.\nPress F at the trade kiosk/); assert.equal(api.ideaFits(x), true);
  is.crime = 1; assert.equal(api.ideas()[0].kind, 'wanted', 'trouble goes first'); is.crime = 0;
  for (const next of [{ ...aboard, rows: [{ ...row, scu: 4 }] }, { ...aboard, rows: [{ ...row, mine: false }] }, { ...aboard, rows: [], best: null }]) { aboard = next; assert.equal(api.ideaFits(x), false); }
  aboard = { ...aboard, rows: [row], best: null }; assert.ok(!api.ideas().some((y) => y.kind === 'cargo'), 'nobody is known to buy it');
});

// --- With the lists that were fetched ---
const open = async (t, more = {}) => { const st = await stage({ data, dir: temp(), game: 'playing', ...more }); t.after(() => st.close?.()); return st.api; };
/** What Home names first, once nothing is tracked and nothing followed. */
const homes = (api) => { const x = api.first(); return [x, ...x.more].find((o) => ['run', 'work', 'earn', 'ask'].includes(o.kind)); };
test('the first idea is what Home says', { skip }, async (t) => {
  const api = await open(t); const best = homes(api); assert.equal(best.kind, 'run'); assert.equal(api.ideas()[0].key, `run:${best.run.key}`);
  api.runs = () => ({ best: null }); const job = homes(api); assert.equal(job.kind, 'work'); const [x] = api.ideas(); assert.equal(x.key, `job:${job.work.uuid}`);
  const title = api.mission(job.work.uuid).title; assert.match(x.step.title, new RegExp(`^Take the job "${title}"$`)); assert.match(x.step.why, /^Pays (about )?[\d,]+ aUEC\. That is about [\d,]+ an hour, worked out\./);
  assert.match(x.step.how.join(' '), /Press F1 and open Contracts, then Hauling\. Pick ".+" and press Accept Offer\..* Open the Accepted tab there and track the job\.$/); assert.equal(x.step.then, 'Track it, and this card goes on with it.');
  api.bestJobs = () => ({ rows: [] }); api.first = () => ({ kind: 'earn', way: { id: 'plants-for-rayari' }, more: [] }); assert.equal(api.ideas()[0].key, 'earn:plants-for-rayari');
});
test('whoever has named no rank shows them before a job that may not be on offer', { skip }, async (t) => {
  const api = await open(t, { who: 'new' }); assert.equal(api.you().ranks.known, 0); const { key } = api.ideas()[1]; assert.equal(key, 'ranks', 'right behind a run, which needs none');
  api.runs = () => ({ best: null }); const top = api.mission(homes(api).work.uuid); assert.equal(api.ideas()[0].key, top.check.can === 'yes' ? `job:${top.uuid}` : 'ranks');
});
test('the step of Guide me goes first while it stands nowhere else, and its advice after the last one', { skip }, async (t) => {
  const api = await open(t, { guided: true }); const [x] = api.ideas(); assert.deepEqual([x.kind, x.step.title], ['guide', api.coach().step.title]); assert.equal(api.ideaFits(x), true); api.stepDone(); assert.equal(api.ideaFits(x), false);
  const { coach } = api; api.coach = () => ({ ...coach(), step: null }); const idea = api.ideas().find((o) => o.kind !== 'guide'); const [advice] = coach().advice; assert.equal(idea.step.title, advice.text); assert.equal(idea.step.why, advice.why);
});
test('numbers that move a little leave an idea as it is, another star system or ship and a job that is done do not', { skip }, async (t) => {
  const api = await open(t); const all = api.ideas(); assert.ok(all.length >= 5); assert.ok(all.every(api.ideaFits)); const run = all.find((x) => x.kind === 'run'); const once = all.find((x) => x.kind === 'work' && /You can do it once\./.test(x.step.why));
  api.coachSet({ money: 260000 }); assert.ok(all.every(api.ideaFits), 'more money'); const from = (x, at, leads = x.leads) => api.ideaFits({ ...x, at: { ...x.at, ...at }, leads });
  assert.equal(from(run, { system: 'Nyx' }, ['Stanton']), true, 'they are on its way'); assert.equal(from(run, { system: 'Nyx' }, ['Pyro']), false); assert.equal(from(once, { ship: 'another' }), false);
  api.setDid([once.job], true); assert.equal(api.ideaFits(once), false);
});
