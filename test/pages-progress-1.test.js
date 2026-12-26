'use strict';
// Progress: Next up, Ranks, One ladder and About you, each opened as the frame opens it, on the sample player of 24 December 2026.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip, words, DATA } = require('./page.cjs');

const HAULING = 'Covalex|Hauling';
/** Forgets the ranks the sample player has told, all or those that fit. */
const forget = async (api, fits = () => true) => { for (const t of api.repTracks()) if (t.rep != null && fits(t)) await api.setRep(t.id, null); };

// --- Next up ---
test('Next up answers with the closest rank and leads to the job that brings it', { skip }, async () => {
  const page = await open('progress', { game: 'playing' }); const [first, second] = page.api.nextRanks({ limit: 2 });
  assert.equal(page.big, 'One more job makes you Member with Covalex'); assert.match(page.text, /620 of 950 points in hauling\. This job gives 500\./);
  assert.equal(page.main, 'Open the job'); assert.match(page.part('Junior Rank'), /71,250 ?aUEC.*28 to 32 SCU, fits your Cutlass Black.*Only around Hurston.*Member opens 2 more jobs up to 108,500 aUEC/);
  assert.match(page.part('After that'), new RegExp(`^After that ${second.faction} 1 job in Nyx to Jr\\. Contractor opens 3 more jobs `)); assert.equal(page.root.querySelectorAll('.tile').length, 3); assert.match(page.region('left'), /The helper knows 5 of 33 ranks\. ?Read the rest$/);
  await page.press('Open the job'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'job', id: first.job.uuid });
  await page.press('Other jobs'); assert.deepEqual(page.went, { screen: 'progress', tab: 'rank', id: first.id });
});

test('a brand-new player gets the first goal and not a rank', { skip }, async () => {
  const page = await open('progress', { who: 'new' });
  assert.match(page.big, /^Start with "Learn the ropes"/); assert.equal(page.main, 'Show me the first step'); assert.match(page.part('Your first step'), /Do the three tutorial contracts/);
  assert.match(page.region('head'), /^Start with "Learn the ropes" ?From waking up in your room to your first jump to another place in space\. ?7 steps, alone$/); // in the same three lines as on Goals
  assert.match(page.part('Your first step'), /0 of 7 done/); assert.equal(page.root.querySelectorAll('.plate').length, 0); // the steps stand beside the picture, not on it
  assert.match(page.part('Do you have ranks already?'), /Press F1 in the game, then Rep.*Pick a company.*Press Ctrl \+ Alt \+ R/); assert.doesNotMatch(page.text, /Nothing is close|makes you/);
  await page.press('Show me the first step'); assert.deepEqual(page.went, { screen: 'progress', tab: 'goal', id: 'first-steps' });
});

test('"I have none yet" settles all ranks at once and can be taken back', { skip }, async () => {
  const page = await open('progress', { who: 'new' }); await page.press('I have none yet'); await page.news('book');
  assert.equal(page.said, 'All your ranks count as none.'); assert.equal(page.part('Do you have ranks already?'), null); assert.match(page.big, /^Start with/); assert.equal(page.root.querySelectorAll('.tile').length, 3);
  await page.note.undo(); await page.news('book'); assert.ok(page.part('Do you have ranks already?'));
});

test('whoever has told one rank is asked for the rest, with the way to read them', { skip }, async () => {
  const page = await open('progress', { who: 'new', before: (api) => api.setRep(HAULING, 620) }); assert.equal(page.big, 'One more job makes you Member with Covalex'); assert.equal(page.part('After that'), null);
  assert.match(page.part('The helper knows 1 of 33 ranks'), /It can read the rest off the game\. Show me how 1 Press F1 in the game, then Rep/); assert.match(page.part('Junior Rank'), /28 to 32 SCU\. Which ship do you fly\?/);
  await page.press('Show me how'); assert.deepEqual(page.went, { screen: 'progress', tab: 'you', read: true });
});

test('Done moves the goal on and leaves the keyboard where it was', { skip }, async () => {
  const page = await open('progress', { game: 'playing' }); assert.match(page.part('Your goal'), /Next: Get the code in Data Processing and print the card/); assert.match(page.part('Your goal'), /1 of 11 done/);
  page.reach('Done'); await page.press('Done'); await page.news('book');
  assert.equal(page.focus, 'Done'); assert.equal(page.said, 'Step ticked off.'); assert.match(page.part('Your goal'), /2 of 11 done/); assert.doesNotMatch(page.part('Your goal'), /Next: Get the code/);
  await page.note.undo(); await page.news('book'); assert.match(page.part('Your goal'), /Next: Get the code in Data Processing.*1 of 11 done/);
});

test('the last step of a goal is the end of it: the note says so, and the card leads on', { skip }, async () => {
  const page = await open('progress', { game: 'playing' }); const n = () => page.api.goals().builtIn.find((g) => g.id === 'worm').steps.filter((s) => s.done).length;
  for (let i = 0; i < 12 && page.presses.includes('Done'); i++) { assert.equal(page.part('Goal finished'), null); await page.press('Done'); await page.news('book'); }
  assert.equal(page.said, 'Goal finished: Kill the worm (Apex Valakkar)'); assert.equal(page.part('Your goal'), null); assert.match(page.part('Goal finished'), /Kill the worm \(Apex Valakkar\).*Open goals/); const all = n();
  await page.note.undo(); await page.news('book'); assert.equal(n(), all - 1); assert.equal(page.part('Goal finished'), null); assert.ok(page.part('Your goal'));
});

test('the same timer stored twice is one pin', { skip }, async () => {
  const page = await open('progress', { game: 'playing', before: async (api) => { const [first] = api.timers(); await api.addTimer(first.text, first.left / 60000); } });
  const [claim, ...others] = page.api.timers().filter((t) => t.text === 'Insurance claim: Vulture'); assert.equal(others.length, 1, 'stored twice'); assert.ok(Math.abs(claim.until - others[0].until) < 60000);
  assert.equal(page.text.split('Insurance claim: Vulture').length - 1, 1); assert.match(page.region('left'), /9 min.*Insurance claim: Vulture.*35 min.*Your job ends.*Refinery order at ARC-L1/);
});

test('a goal in hand leads where no rank is near, and the ranks are asked for beside it', { skip }, async () => {
  const page = await open('progress', { game: 'playing', before: (api) => forget(api) });
  assert.match(page.big, /^Get the code in Data Processing and print the card/); assert.equal(page.main, 'Open the goal'); assert.match(page.part('Your goal'), /Steal a specimen card/); assert.ok(page.part('Do you have ranks already?')); assert.equal(page.part('After that'), null);
});

test('a goal made of a rank says what is left of it once, and has no Done', { skip }, async () => {
  const page = await open('progress', { game: 'playing', before: async (api) => { await api.startGoal('worm', false); await api.addGoalFrom('rank', HAULING); } }); const goal = page.part('Your goal');
  assert.match(goal, /Reach Member with Covalex/); assert.match(goal, /330 points to go/); assert.doesNotMatch(goal, /Next:|Done/);
});

test('with Guide me on the closest rank is the one with work in the own star system, and the page says so', { skip }, async () => {
  const before = (api) => forget(api, (t) => t.id === HAULING); const page = await open('progress', { game: 'playing', guided: true, before });
  assert.match(page.big, /^Five more jobs make you Sr\. Contractor with Foxwell Enforcement/); assert.match(page.text, /Only Stanton, because Guide me is on/);
  await page.press('Look everywhere'); assert.match(page.big, /^One more job makes you Jr\. Contractor with InterSec Defense Solutions/); assert.doesNotMatch(page.text, /because Guide me is on/);
  const free = await open('progress', { game: 'playing', before }); assert.match(free.big, /InterSec Defense Solutions/);
});

test('while the lists are on their way Next up starts with what is there', { skip }, async () => {
  const page = await open('progress', { who: 'new', lists: 'coming' });
  assert.match(page.big, /^Start with "Learn the ropes"/); assert.match(page.text, /Companies and their ranks are on their way\. ?They come in by themselves, this page fills in then\./); assert.equal(page.part('Do you have ranks already?'), null);
});

// --- Ranks and One ladder ---
const BOUNTY = 'Bounty Hunters Guild|BountyHunter_BountyHuntersGuild'; const FOXWELL = 'Foxwell Enforcement|FactionReputation';
/** How far each piece of the large ladder is filled, in percent. */
const filled = (page) => page.root.querySelectorAll('.ranks.large .piece').map((p) => Math.round(parseFloat(p.querySelector('i').style.getPropertyValue('width'))));

test('Ranks opens the closest company beside the list, and all numbers are those of the service', { skip }, async () => {
  const page = await open('progress?tab=ranks', { game: 'playing' }); const [first] = page.api.nextRanks({ legalOnly: true }); const best = first.job; const ways = page.api.repPlan(first.id, { legalOnly: true }).jobs;
  assert.equal(page.big, 'Two ranks are one job away'); assert.equal(page.main, 'Open the job'); assert.equal(first.id, HAULING);
  assert.deepEqual(page.rows('companies'), ['Covalex, hauling to Member 1 job', 'InterSec Defense Solutions to Jr. Contractor 1 job in Nyx', 'Foxwell Enforcement to Sr. Contractor 5 jobs', 'Mercenary Guild to Contractor 6 jobs in Nyx', 'Bounty Hunters Guild to Guild Member none open yet']);
  assert.match(page.region('right'), /^Covalex, hauling Junior 620 of 950 points One more job makes you Member/); assert.match(page.part('Junior Rank'), /71,250 ?aUEC \+500 points 28 to 32 SCU, fits your Cutlass Black Only around Hurston/);
  assert.equal(best.gain, 500); assert.equal(best.pay, 71250); assert.ok(ways.some((j) => j.title === 'Large Supply Delivery to Planet' && j.runs === 1 && j.pay === 103500)); assert.match(page.part('Other ways'), /Other ways, 1 job each Fewest jobs Most an hour Junior Rank - Small Cargo Haul \+500 points 65,250 aUEC/); assert.match(page.root.querySelector('.ranks.large').textContent, /Member950.*opens 2 jobs/);
  await page.press('Open the job'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'job', id: best.uuid });
});

test('every ladder shows as many notches as it has ranks', { skip }, async () => {
  const page = await open('progress?tab=ranks', { game: 'playing' }); const tracks = page.api.repTracks(); assert.equal(tracks.length, 33); const count = {};
  for (const t of tracks) { page.view.set({ id: t.id }); await page.settled(); const steps = page.root.querySelectorAll('.ranks.large li').map((li) => li.querySelector('b').textContent); assert.deepEqual(steps, t.ranks.map((r) => r.name), t.id); count[steps.length] = (count[steps.length] ?? 0) + 1; }
  assert.deepEqual(count, { 3: 1, 6: 1, 7: 31 }); assert.equal(tracks.find((t) => t.faction === 'Recco Battaglia').ranks.length, 6); assert.equal(tracks.find((t) => t.faction === 'Wikelo Emporium').ranks.length, 3);
});

test('a rank nobody told is hollow and says so, it is never zero', { skip }, async () => {
  const page = await open('progress?tab=rank&id=Shubin Interstellar|FactionReputation', { game: 'playing' });
  assert.equal(page.big, 'Shubin Interstellar Which rank do you have?'); assert.equal(page.main, 'Read it off the game'); assert.ok(page.root.querySelector('.r-cards .ranks.hollow')); assert.match(page.rows('companies')[0], /^Shubin Interstellar 24 jobs, rank not known$/);
  assert.equal(page.root.querySelector('.r-cards .ranks').getAttribute('aria-label'), 'Shubin Interstellar: rank not known yet'); assert.doesNotMatch(page.text, /\b0 of\b|No rank yet|to go/); assert.deepEqual(filled(page), Array(7).fill(0));
  await page.press('Read it off the game'); assert.deepEqual(page.went, { screen: 'progress', tab: 'you', read: true, first: 'Shubin Interstellar|FactionReputation' });
});

test('pressing a notch notes the rank and can be taken back, and one that is known is not changed by a press on the ladder', { skip }, async () => {
  const page = await open(['progress', { tab: 'rank', id: HAULING }], { game: 'playing' }); const rep = () => page.api.repTracks().find((t) => t.id === HAULING).rep; assert.equal(rep(), 620);
  assert.equal(page.root.querySelectorAll('.ranks.large button b').length, 0); await page.press('Wrong rank?'); await page.press('Junior 500'); await page.news('book'); assert.equal(page.small, null); assert.equal(rep(), 620, 'the own rank changes nothing'); assert.equal(page.calls('setRep').length, 0);
  await page.press('Wrong rank?'); await page.press('Member 950'); await page.news('book'); assert.equal(rep(), 950); assert.equal(page.said, 'Noted: Member with Covalex in hauling.'); assert.match(page.big, /^Covalex, hauling Member 950 of 2,650 points .* more jobs make you Experienced$/);
  await page.note.undo(); await page.news('book'); assert.equal(rep(), 620); assert.match(page.big, /One more job makes you Member$/);
});

test('all companies, opened beside one ladder: the table has the heading of the page, and nothing offers it again', { skip }, async () => {
  const page = await open('progress?tab=rank&all=true', { game: 'playing' }); assert.equal(page.root.querySelectorAll('h1').length, 1); assert.match(page.root.querySelector('h1').textContent, /^28 companies/); assert.ok(!page.presses.some((x) => /more compan/.test(x)));
  const ranks = await open('progress?tab=ranks&all=true', { game: 'playing' }); assert.equal(ranks.root.querySelectorAll('h1').length, 1);
});

test('behind "Wrong rank?" every rank stands by its name, and what is typed moves the mark', { skip }, async () => {
  const page = await open(['progress', { tab: 'rank', id: HAULING }], { game: 'playing' }); const t = () => page.api.repTracks().find((x) => x.id === HAULING); const marked = () => page.root.ownerDocument.querySelectorAll('.pop [aria-checked="true"]').map((x) => words(x));
  await page.press('Wrong rank?'); for (const r of t().ranks) assert.ok(page.small.includes(`${r.name} ${r.min.toLocaleString('en-US')}`), `${r.name} is missing in: ${page.small}`); assert.deepEqual(marked(), ['Junior 500']);
  for (const n of [27, 270, 2700]) await page.type('Your points', n, { enter: false }); assert.equal(t().rep, 620, 'nothing is noted while one types'); assert.deepEqual(marked(), ['Experienced 2,650']); await page.key('Enter'); await page.news('book'); assert.equal(page.small, null); assert.equal(t().rep, 2700); assert.equal(page.calls('setRep').length, 1); assert.equal(page.said, 'Noted: 2,700 points with Covalex in hauling.');
  await page.press('Wrong rank?'); await page.type('Your points', 3.7); assert.match(page.small, /That is no number/); assert.equal(t().rep, 2700);
  await page.type('Your points', 999999999999); assert.match(page.small, /At most 166,000/); assert.equal(t().rep, 2700); await page.type('Your points', 4000); await page.news('book'); assert.equal(t().rep, 4000);
  await page.press('Wrong rank?'); await page.type('Your points', 5000, { enter: false }); await page.key('Escape'); page.root.ownerDocument.querySelector('.pop')?.hidePopover(); await page.settled(); assert.equal(t().rep, 4000, 'Escape leaves it'); await page.press('Wrong rank?');
  await page.press('Senior 7,400'); await page.news('book'); assert.equal(page.small, null); assert.equal(t().rep, 7400); assert.equal(page.said, 'Noted: Senior with Covalex in hauling.');
  const shubin = await open(['progress', { tab: 'rank', id: 'Shubin Interstellar|FactionReputation' }], { game: 'playing' }); await shubin.press('Pick or type it'); assert.deepEqual(shubin.root.ownerDocument.querySelectorAll('.pop [aria-checked="true"]').length, 0); await shubin.press('Contractor 750'); await shubin.news('book'); assert.match(shubin.big, /^Shubin Interstellar Contractor 750 of 1,650 points/);
});

test('the number typed and the notch pressed say the same', { skip }, async () => {
  const page = await open(['progress', { tab: 'rank', id: HAULING }], { who: 'new' });
  await page.press('Junior'); await page.news('book'); assert.deepEqual(filled(page), [100, 100, 0, 0, 0, 0, 0]);
  await page.press('Wrong rank?'); assert.match(page.small, /^Your rank with Covalex in hauling/); await page.type('Your points', 620, { enter: false }); assert.ok(page.small, 'it stays open while one types'); await page.key('Enter'); await page.news('book'); assert.deepEqual(filled(page), [100, 100, 27, 0, 0, 0, 0]); assert.match(page.big, /Junior 620 of 950 points/);
  await page.press('Wrong rank?'); await page.press("I don't know it"); await page.news('book'); assert.equal(page.small, null); assert.match(page.big, /Which rank do you have\?$/); assert.equal(page.api.repTracks().find((t) => t.id === HAULING).rep, null);
});

test('outlaw companies are counted before they are hidden', { skip }, async () => {
  const page = await open('progress?tab=ranks', { game: 'playing' }); const tracks = page.api.repTracks(); const outlaw = tracks.filter((t) => t.lawful === false).length; const left = page.region('left');
  assert.equal(page.rows('companies').length, 5); assert.match(left, /23 more companies/); assert.equal(5 + 23 + outlaw, tracks.length); assert.doesNotMatch(page.text, /Headhunters|Vaughn/); await page.press('23 more companies'); assert.equal(page.table.length, 28); assert.match(page.region('left'), /5 outlaw companies hidden/);
  await page.press('5 outlaw companies hidden'); assert.equal(page.table.length, 33); assert.ok(page.table.some(([name]) => /^Headhunters Standing, outlaw$/.test(name)));
  assert.equal(page.presses.filter((p) => p === 'Hide outlaw companies').length, 1); await page.press('Hide outlaw companies'); assert.equal(page.table.length, 28); assert.match(page.region('left'), /5 outlaw companies hidden/);
  const small = await open('progress?tab=ranks&all=1', { game: 'playing', form: 'narrow' }); assert.equal(small.table.length, 28); assert.match(small.region('right'), /5 outlaw companies hidden/); await small.press('5 outlaw companies hidden'); assert.equal(small.table.length, 33);
});

test('a job in another star system says so beside the number of jobs', { skip }, async () => {
  const page = await open('progress?tab=ranks&all=1', { game: 'playing' }); const next = page.api.nextRanks({ legalOnly: true }); const inter = next.find((r) => /^InterSec/.test(r.id)); assert.deepEqual(inter.job.systems, ['Nyx']); assert.equal(page.view.me.place.system, 'Stanton');
  assert.ok(page.rows('companies').some((w) => /^InterSec .* 1 job in Nyx$/.test(w))); assert.ok(page.table.some((cells) => /^InterSec/.test(cells[0]) && cells[3] === '1 job in Nyx')); assert.ok(page.table.some((cells) => /^Covalex Hauling/.test(cells[0]) && cells[3] === '1 job'));
  const off = await open('progress?tab=ranks'); assert.ok(off.rows('companies').some((w) => /^InterSec .* 1 job in Nyx$/.test(w)), 'nobody knows where one is, so every single star system is named'); assert.ok(off.rows('companies').some((w) => /^Covalex.* 1 job in Stanton$/.test(w)));
  const plan = page.api.repPlan(HAULING, { legalOnly: true }).jobs; const sys = new Map(plan.map((j) => [j.title, j.systems])); const best = await open(['progress', { tab: 'rank', id: HAULING }], { game: 'playing' }); const ways = best.rows('ways'); assert.equal(ways.length, 4); const known = [...sys].filter(([x]) => ways.some((w) => w.startsWith(x))); const own = ways.map((w) => known.find(([x]) => w.startsWith(x))[1].includes('Stanton')); assert.deepEqual(own, [true, true, true, false], 'the own star system comes first'); assert.match(ways[3], /Nyx/);
  await best.press('Most an hour'); assert.match(best.rows('ways')[0], /^Large Supply Delivery to Planet .*Nyx/, 'one that is far away says so'); await best.press('Show all 28'); assert.equal(best.table.length, 28);
});

test('a company with two ladders is named with the one that is meant', { skip }, async () => {
  const page = await open('progress?tab=ranks', { game: 'playing' }); assert.match(page.rows('companies')[0], /^Covalex, hauling /); assert.match(page.rows('companies')[1], /^InterSec Defense Solutions to/);
  const other = await open('progress?tab=rank&id=Covalex|FactionReputation', { game: 'playing' }); assert.match(other.big, /^Covalex, standing Which rank do you have\?$/); assert.equal(other.root.querySelector('.r-cards .ranks').getAttribute('aria-label'), 'Covalex, standing: rank not known yet');
});

test('below zero says so and offers no quickest way', { skip }, async () => {
  const page = await open(['progress', { tab: 'rank', id: HAULING }], { game: 'playing', before: (api) => api.setRep(HAULING, -500) });
  assert.equal(page.big, 'Covalex, hauling You are below zero so they give you no work'); assert.match(page.region('right'), /Your standing climbs back by itself\. From the very bottom that takes about 5 hours\./); assert.equal(page.main, null); assert.doesNotMatch(page.region('right'), /more job|makes you/); assert.equal(page.part('Other ways'), null);
  const hostile = await open(['progress', { tab: 'rank', id: FOXWELL }], { game: 'playing', before: (api) => api.setRep(FOXWELL, -500) }); assert.match(hostile.region('right'), /It does not get better by itself\. That is what the game files say\./); assert.doesNotMatch(hostile.text, /Jobs that raise it|come only once|already done/, 'they give no work, so none is listed');
});

test('below zero, but some jobs are given to anybody: then they lead back up', { skip }, async () => {
  const id = 'Mercenary Guild|Guild'; const page = await open(['progress', { tab: 'rank', id }], { game: 'playing', before: (api) => api.setRep(id, -500) }); const open_ = page.api.repPlan(id, { legalOnly: true }).jobs.filter((j) => ['yes', 'likely'].includes(j.can)); const { size } = new Set(open_.map((j) => j.title)); assert.ok(size > 5, String(size));
  assert.equal(page.big, `Mercenary Guild You are below zero but ${size} jobs still bring points`); assert.equal(page.main, 'Open the first job'); assert.equal(page.rows('jobs').length, 3); assert.doesNotMatch(page.region('right'), /no work|by itself|more job|makes you/);
  await page.press('Open the first job'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'job', id: open_[0].uuid });
});

test('the tall window shows four other ways, a lower one two, and the page of one company begins with its large line', { skip }, async () => {
  for (const [form, n] of [['tall', 4], ['wide', 2], ['narrow', 2]]) { const page = await open(['progress', { tab: 'rank', id: HAULING }], { game: 'playing', form }); assert.equal(page.rows('ways').length, n, form); assert.equal(page.root.querySelectorAll('h1, h2').find((x) => x.checkVisibility()).localName, 'h1', form); }
  for (const more of ['', `&id=${encodeURIComponent(HAULING)}`, '&all=1', '&id=nobody']) { const page = await open(`progress?tab=ranks${more}`, { who: 'new' }); assert.equal(page.root.querySelectorAll('h1').length, 1, more); assert.equal(page.root.querySelectorAll('h1, h2').find((x) => x.checkVisibility()).localName, 'h1', more); }
  const large = await open(['progress', { tab: 'rank', id: HAULING }], { game: 'playing', settings: { letters: 1.25 } }); assert.equal(large.rows('ways').length, 2);
});
test('a time an hour is never shown without the minutes it was worked out from', { skip }, async () => {
  const page = await open(['progress', { tab: 'rank', id: HAULING }], { game: 'playing' }); await page.press('Most an hour'); const ways = page.rows('ways');
  assert.equal(ways.length, 4); for (const w of ways) assert.match(w, /\d+ jobs? \d+ min( each)? .*[\d,]+ points an hour$/); assert.match(ways[0], /^Large Supply Delivery to Planet 1 job 35 min 103,500 aUEC Nyx 686 points an hour/);
  await page.press('Show all 28'); const hour = page.table.map((cells) => cells[3]); assert.ok(hour.some((c) => /^686 35 min each$/.test(c))); for (const c of hour) assert.match(c, /^[\d,]+ .*min each$|^[\d,]+ .*h.* each$|^time not known$/);
});

test("Show all 28 has every column of today's table", { skip }, async () => {
  const page = await open(['progress', { tab: 'rank', id: HAULING }], { game: 'playing' }); await page.press('Show all 28'); const plan = page.api.repPlan(HAULING, { legalOnly: true });
  assert.deepEqual(page.root.querySelectorAll('thead th').map((t) => t.textContent.trim()), ['Job', 'Gives', 'Jobs', 'Points an hour', 'Pays', 'System']); assert.equal(page.table.length, 28); assert.equal(plan.jobs.length, 28);
  const hauls = page.table.filter(([n]) => n.startsWith('Junior Rank - Medium Cargo Haul')); assert.deepEqual(hauls.map((r) => r.slice(1)), [['+500', '1 job', 'time not known', '66,750', 'Stanton'], ['+500', '1 job', 'time not known', '71,250', 'Stanton']]); assert.ok(page.table.some(([n]) => /rank|points|asks for more|once|new/.test(n)));
  await page.press('Show fewer'); assert.equal(page.table, null);
});

test('what a rank further up opens stands in place, and is shut again', { skip }, async () => {
  const page = await open(['progress', { tab: 'rank', id: HAULING }], { game: 'playing' }); const later = page.api.repPlan(HAULING, { legalOnly: true }).locked.filter((j) => j.opensAt === 2650); assert.equal(new Set(later.map((j) => j.title)).size, 5); assert.equal(Math.max(...later.map((j) => j.pay)), 263750);
  page.reach('Experienced opens 5 jobs'); await page.press('Experienced opens 5 jobs'); assert.match(page.part('Experienced opens'), /^Experienced opens 5 jobs, up to 263,750 aUEC/); assert.equal(page.table.length, 5); assert.match(page.big, /620 of 950 points/, 'the rank is not changed by it');
  page.reach('Shut'); await page.press('Shut'); assert.equal(page.part('Experienced opens'), null); assert.match(page.focus, /opens 5 jobs/, 'the keyboard goes on where it was opened');
});

test('no job that is enough: what is missing is said, and one begins with what is open', { skip }, async () => {
  const page = await open(['progress', { tab: 'rank', id: BOUNTY }], { game: 'playing' }); assert.equal(page.big, 'Bounty Hunters Guild Junior Guild Member 1,100 of 2,100 points No job open to you leads to Guild Member yet');
  assert.match(page.region('right'), /You need 1,000 more points\. ?Begin with "Tracker Training Permit Certification": 17 jobs wait for it\./); assert.match(page.rows('jobs')[0], /^Tracker Training Permit Certification 17 jobs wait for it/);
  const { uuid } = page.api.repPlan(BOUNTY, { legalOnly: true }).jobs.find((j) => /^Tracker Training/.test(j.title)); assert.equal(page.main, 'Open the job'); await page.press('Open the job'); assert.equal(page.went.id, uuid);
  await page.api.setDid(uuid, true); await page.news('book'); const after = await open(['progress', { tab: 'rank', id: BOUNTY }], { game: 'playing', before: (api) => api.setDid(uuid, true) }); assert.match(after.big, /Two more jobs make you Guild Member$/, 'it really opens the way');
});

test('jobs that come only once and are not enough are named as that', { skip }, async () => {
  let api; const page = await open(['progress', { tab: 'rank', id: BOUNTY }], { game: 'playing', before: async (a) => { api = a; }, answers: { repPlan: (...args) => ({ ...api.repPlan(...args), short: true }) } }); assert.match(page.text, /These come only once and don't add up to Guild Member\. ?The helper knows of no other job that raises this rank\./);
});

test('at the top of a ladder nothing is left to do, and a company that is gone leads to all of them', { skip }, async () => {
  const page = await open(['progress', { tab: 'rank', id: HAULING }], { game: 'playing', before: (api) => api.setRep(HAULING, 17000) }); assert.equal(page.big, 'Covalex, hauling Master 17,000 points You have the highest rank'); assert.equal(page.main, null); assert.ok(page.rows('companies').includes('Covalex, hauling Master, the highest rank'));
  const gone = await open('progress?tab=rank&id=Nobody|Hauling', { game: 'playing' }); assert.equal(gone.big, 'That company is no longer in the data'); assert.equal(gone.main, 'Look at all companies'); await gone.press('Look at all companies'); assert.equal(gone.table.length, 28);
});

test('an old address with a name opens that company, or shows those that fit', { skip }, async () => {
  const one = await open('progress?tab=ranks&q=Hockrow Agency', { game: 'playing' }); assert.match(one.region('right'), /^Hockrow Agency Which rank do you have\?/);
  const more = await open('progress?tab=ranks&q=hauling', { game: 'playing' }); assert.match(more.region('right'), /^5 companies fit "hauling"/); assert.equal(more.table.length, 5); assert.ok(more.table.some(([n]) => /^Interstellar Transport Guild/.test(n)), 'a guild by those whose jobs raise it');
  const none = await open('progress?tab=ranks&q=zzz', { game: 'playing' }); assert.match(none.region('right'), /^No company is called that/); assert.equal(none.main, 'Look at all companies');
});

test('5.0 changed the ranks: asked once for each, answered with the new number, put away or chosen', { skip }, async () => {
  let api; const moved = [{ id: FOXWELL, name: 'Foxwell Enforcement', was: 'Contractor' }, { id: HAULING, name: 'Covalex, hauling', was: 'Handyman' }]; const you = () => { const all = api.you(); return { ...all, ranks: { ...all.ranks, moved } }; };
  const page = await open('progress?tab=ranks', { game: 'playing', before: async (a) => { api = a; }, answers: { you } }); assert.match(page.region('head'), /^5\.0 changed the ranks of Foxwell Enforcement\. Are you still Contractor\? ?1 of 2 Yes Choose Not now$/);
  await page.press('Yes'); assert.deepEqual(page.calls('setRep'), [[FOXWELL, 750]]); assert.equal(page.said, 'Noted: Contractor with Foxwell Enforcement.'); moved.shift(); await page.news('book');
  assert.match(page.region('head'), /^5\.0 changed the ranks of Covalex, hauling\. Choose Not now$/, 'the old name is gone, so there is nothing to say yes to');
  await page.press('Not now'); assert.equal(page.region('head'), '');
});

test('a rank becomes a goal and is found there again', { skip }, async () => {
  const page = await open(['progress', { tab: 'rank', id: HAULING }], { game: 'playing' }); await page.press('Add to goals'); await page.news('book'); assert.equal(page.said, 'Added to your goals.'); const own = page.api.goals().own.find((g) => g.from?.id === HAULING); assert.ok(own);
  await page.press('In your goals'); assert.deepEqual(page.went, { screen: 'progress', tab: 'goal', id: own.id });
});

test('with Guide me on Ranks opens the same company as Next up, and says why', { skip }, async () => {
  const before = (api) => api.setRep(HAULING, null); const page = await open('progress?tab=ranks', { game: 'playing', guided: true, before }); const next = await open('progress', { game: 'playing', guided: true, before });
  assert.match(next.big, /Sr\. Contractor with Foxwell Enforcement$/); const again = await open('progress?tab=ranks', { game: 'playing', guided: true, before }); assert.equal(again.big, 'Foxwell Enforcement is 5 jobs from the next rank'); assert.match(again.region('right'), /^Foxwell Enforcement Contractor 900 of 1,650 points Five more jobs make you Sr\. Contractor/); assert.match(again.region('left'), /Only Stanton, because Guide me is on/);
  await again.press('Look everywhere'); assert.equal(again.big, 'One rank is one job away'); assert.match(again.region('right'), /^InterSec Defense Solutions/); assert.ok(page);
});

test('with Guide me on the other ways stay in the own star system too, and the line says so where only they changed', { skip }, async () => {
  const page = await open('progress?tab=ranks', { game: 'playing', guided: true }); assert.equal(page.big, 'One rank is one job away'); assert.match(page.region('left'), /Only Stanton, because Guide me is on/); const { length } = page.api.repPlan(HAULING, { legalOnly: true, system: 'Stanton' }).jobs; assert.equal(length, 10);
  await page.press('Show all 10'); assert.ok(page.table.every((cells) => /Stanton/.test(cells.at(-1)))); await page.press('Show fewer'); await page.press('Look everywhere'); assert.equal(page.big, 'Two ranks are one job away'); assert.ok(page.presses.includes('Show all 28'));
});

test('the table of all companies sorts by every column, both ways', { skip }, async () => {
  const page = await open('progress?tab=ranks&all=1', { game: 'playing' }); const col = (i) => page.table.map((cells) => cells[i]);
  await page.press('Company'); const names = page.table.map(([n]) => n); assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))); await page.press('Company'); assert.deepEqual(page.table.map(([n]) => n), [...names].reverse());
  for (const [i, head] of ['Company', 'Your rank', 'Next rank', 'To get there', 'Jobs'].entries()) { await page.press(head); const one = col(i).join('|'); await page.press(head); assert.notEqual(col(i).join('|'), one, head); }
  const jobs = col(4).map((x) => Number(x.replace(',', ''))); assert.ok(jobs.every((n, i) => !i || n <= jobs[i - 1]) || jobs.every((n, i) => !i || n >= jobs[i - 1]));
});

test('somebody new is asked for the ranks once, and "none yet" answers all of them', { skip }, async () => {
  const page = await open('progress?tab=ranks', { who: 'new' }); assert.equal(page.big, 'Which ranks do you have?'); assert.equal(page.main, 'Read them off the game'); assert.match(page.region('left'), /^28 companies Pick one and press the rank you have\./); assert.match(page.part('How to read them'), /Press F1 in the game, then Rep.*Pick a company.*Press Ctrl \+ Alt \+ R/);
  await page.press('I have none yet'); await page.news('book'); assert.equal(page.said, 'All your ranks count as none.'); assert.equal(page.big, 'Four ranks are one job away'); await page.note.undo(); await page.news('book'); assert.equal(page.big, 'Which ranks do you have?');
});

test('in a narrow window the list comes first, one company over it, and the way back leads to the list', { skip }, async () => {
  const page = await open('progress?tab=ranks', { game: 'playing', form: 'narrow' }); assert.equal(page.big, 'Two ranks are one job away'); assert.equal(page.main, 'Show me the quickest'); assert.match(page.text, /Member with Covalex and Jr\. Contractor with InterSec Defense Solutions\./);
  await page.press('Foxwell Enforcement'); assert.equal(page.went.id, FOXWELL); assert.match(page.region('right'), /^Foxwell Enforcement Contractor 900 of 1,650 points/); assert.ok(page.root.querySelector('.columns.opened')); await page.press('Back to Ranks'); assert.equal(page.went.id, undefined); assert.ok(page.root.querySelector('.columns.closed'));
});

test('the search finds a company on this page by name, by work and by those whose jobs raise it', { skip }, async () => {
  const page = await open('progress?tab=ranks', { game: 'playing' }); assert.deepEqual(page.find('covalex').map((r) => r.name), ['Covalex, hauling', 'Covalex, standing', 'Interstellar Transport Guild']); assert.equal(page.find('covalex')[0].line, 'Junior, 330 to go to Member'); assert.deepEqual(page.find('covalex')[0].address, ['progress', { tab: 'rank', id: HAULING }]);
  assert.ok(page.find('ling family').some((r) => r.name === 'Interstellar Transport Guild' && r.line === 'Jobs from Ling Family Hauling raise it')); assert.deepEqual(page.find('no such name'), []);
});

// --- About you ---
const EXCITING = 'Exciting New Opportunities with Foxwell Enforcement'; const SECURITY = 'Security Contractor Evaluation';
/** The pieces of the bar: { 'Open to you': 175, … }, and how wide each of them is, in percent of all jobs. */
const pieces = (page) => Object.fromEntries(page.root.querySelectorAll('.share li').map((li) => [words(li.querySelector('.go') ?? li).replace(/ [\d,]+$/, ''), Number(words(li.querySelector('b')).replace(',', ''))]));
const widths = (page) => page.root.querySelectorAll('.share .cut i').map((i) => parseFloat(i.style.getPropertyValue('width')));
/** A service of its own that has read pages of the game, one a minute, so that there is something to take back. The page asks it in place of the one it would have. */
async function reading(t, ...seen) {
  const dir = require('./ui/room.cjs')(); const st = await require('./ui/stage.cjs').stage({ data: DATA, dir, who: 'sample', game: 'playing' }); t.after(() => { st.close(); require('node:fs').rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); });
  for (const x of seen) { st.service.takePage({ page: 'reputation', ranks: [], jobs: [], money: null, crime: null, unsure: [], ...x }); await new Promise((r) => { setTimeout(r, 5); }); } return st.api;
}

test('About you says how much the helper knows, where it has that from and what it is good for', { skip }, async () => {
  const page = await open('progress?tab=you', { game: 'playing' }); const you = page.api.you(); const { open: jobs } = you;
  assert.equal(page.big, 'The helper knows 5 of your 33 ranks'); assert.equal(page.main, 'Read my ranks'); assert.equal(page.tab, 'About you'); assert.ok(page.count < 170, `${page.count} words`);
  assert.deepEqual(pieces(page), { 'Open to you': jobs.can, 'One step away': jobs.near, 'Further away': jobs.of - jobs.can - jobs.near - jobs.ask - jobs.blind, 'Not known yet': jobs.ask }); assert.match(page.region('right'), /^Of 699 jobs/);
  assert.match(page.region('cards'), /^CrimeStat None from the game Money 214,500 aUEC from the game Ship Cutlass Black, 46 SCU from the game You play Not said Alone or with friends\? Jobs you have finished 1 ticked off/);
  const known = page.api.repTracks().filter((t) => t.rep != null); assert.deepEqual(page.rows('ranks').map((r) => known.find((t) => r.startsWith(t.faction) && r.endsWith(t.rank.name))?.id).sort(), known.map((t) => t.id).sort()); assert.match(page.region('left'), /Your ranks noted 8 h ago/);
  assert.doesNotMatch(page.text, /Read so far|Connect it/);
  for (const [press, to] of [['Open to you', { screen: 'jobs', tab: 'can' }], ['One step away', { screen: 'jobs', tab: 'near' }], ['Not known yet', { screen: 'jobs', tab: 'ask' }], ['Blueprints I can get', { screen: 'blueprints', show: 'open' }], ['Add the others', { screen: 'progress', tab: 'ranks' }], ['Covalex, hauling', { screen: 'progress', tab: 'rank', id: HAULING }], [SECURITY, { screen: 'jobs', tab: 'job', id: page.api.openers().find((j) => j.title === SECURITY).uuid }]]) { await page.press(press); assert.deepEqual(page.went, to); }
  // What the game tells right now beats what was typed, so there is no field for it. Another ship can be picked, to plan with.
  assert.deepEqual(page.presses.filter((x) => /^(CrimeStat|Money|Ship)/.test(x)), ['Ship Cutlass Black, 46 SCU from the game']); await page.press('Ship'); assert.deepEqual(page.asks, ['ship']);
  await page.press('About what the helper knows'); assert.match(page.small, /CrimeStat is your wanted level, from 1 to 5\. Until you say otherwise, it counts as none\..*For 4 more jobs the game's data doesn't say enough\./);
});

test('with legal only, outlaw jobs are in none of the numbers', { skip }, async () => {
  const page = await open('progress?tab=you', { game: 'playing' }); assert.deepEqual([...Object.values(pieces(page)), page.api.you().open.of], [175, 131, 99, 290, 699]);
  const all = await open('progress?tab=you', { game: 'playing', settings: { legalOnly: false } }); assert.deepEqual([...Object.values(pieces(all)), all.api.you().open.of], [194, 139, 99, 394, 830]); assert.match(all.region('right'), /^Of 830 jobs/);
});

test('open jobs and jobs nobody can judge never share a piece of the bar', { skip }, async () => {
  const page = await open('progress?tab=you', { game: 'playing' }); const { of, can, near, ask, blind } = page.api.you().open; const bits = page.root.querySelectorAll('.share .cut i');
  assert.equal(bits.length, 4); assert.equal(new Set(bits.map((i) => i.className)).size, 4); assert.deepEqual(widths(page).map((w) => Math.round((w * of) / 100)), [can, near, of - can - near - ask - blind, ask + blind]);
  assert.deepEqual(bits.map((i) => i.matches('.none')), [false, false, false, true]); assert.ok(page.root.querySelectorAll('.share li').at(-1).querySelector('i').matches('.none')); // only what waits for a rank, and the four behind the "i", is hollow
});

test('a value from the game never overwrites what is being typed', { skip }, async () => {
  const page = await open('progress?tab=you', { game: 'playing' }); const field = () => page.root.querySelectorAll('input').find((i) => i.placeholder === 'Which job?'); const asked = () => page.calls('you').length;
  field().focus(); field().value = 'secur'; const before = asked(); await page.news('game', page.states.playing); assert.equal(asked(), before, 'the same values are no reason to ask again');
  await page.news('game', page.states.rough); assert.equal(asked(), before + 1); assert.equal(field().value, 'secur'); assert.equal(page.document?.activeElement ?? globalThis.document.activeElement, field());
});

test('every reading can be taken back, and the line stays', { skip }, async (t) => {
  const api = await reading(t, { ranks: [{ id: HAULING, min: 950, rep: null }] }, { page: 'contracts', jobs: ['f2b7dbf6-3ff2-45cf-bf18-6765ef443c5e'] }); const page = await open('progress?tab=you', { game: 'playing', answers: api });
  assert.deepEqual(page.rows('reads').map((r) => r.replace(/ \d+ s ago| just now| \d+ min ago/, '')), [`Done: ${SECURITY} Undo`, 'Covalex, hauling: Member, was Junior Undo']); assert.match(page.region('left'), /Covalex, hauling Member/); assert.match(page.region('cards'), /finished 2 ticked off/);
  await page.press('Undo', { nth: 1 }); await page.news('book'); assert.equal(page.calls('undoRead').length, 1); assert.match(page.region('left'), /Covalex, hauling Junior/); assert.match(page.rows('reads')[1], /^Covalex, hauling: Member, was Junior taken back/); assert.doesNotMatch(page.rows('reads')[1], /Undo/); assert.match(page.rows('reads')[0], /Undo$/);
  await page.press('Undo'); await page.news('book'); assert.equal(page.rows('reads').length, 2); assert.match(page.region('cards'), /finished 1 ticked off/); assert.ok(!page.presses.some((x) => /Undo/.test(x)));
});

test('reading is explained in one place', { skip }, async () => {
  const to = { screen: 'progress', tab: 'you', read: true }; const you = await open('progress?tab=you', { who: 'new' }); await you.press('Read my ranks'); assert.deepEqual(you.went, to); assert.doesNotMatch(you.text, /F1/);
  const next = await open('progress', { who: 'new' }); await next.press('Show me how'); assert.deepEqual(next.went, to); const jobs = await open('jobs', { who: 'new' }); const word = jobs.presses.find((x) => /^Read my ranks/.test(x)); if (word) { await jobs.press(word); assert.deepEqual(jobs.went, to); }
});

test('a brand-new player is told that nothing said counts as none, and fills in what the game would say', { skip }, async () => {
  const page = await open('progress?tab=you', { who: 'new' }); const { open: jobs } = page.api.you(); assert.equal(page.big, 'The helper knows none of your ranks yet'); assert.equal(page.main, 'Read my ranks'); assert.deepEqual(Object.values(pieces(page)), [jobs.can, jobs.near, jobs.of - jobs.can - jobs.near - jobs.ask - jobs.blind, jobs.ask]);
  assert.match(page.region('left'), /I have no points with anybody yet Settles 401 jobs at once\. Connect the game, and money, CrimeStat and ship fill in by themselves\. Connect it Add them by hand/); assert.doesNotMatch(page.text, /Your ranks/);
  assert.match(page.region('cards'), /^CrimeStat Not said counts as none Money Not said Tell me Ship Not said Pick your ship You play Not said Alone or with friends\? Jobs you have finished Some jobs open only after others\. Tick what you have done\./); assert.doesNotMatch(page.text, /\b0\b/);
  for (const [press, fact] of [['CrimeStat', 'crime'], ['Money', 'money'], ['Ship', 'ship']]) { await page.press(press); assert.equal(page.asks.at(-1), fact); } await page.press('Connect it'); assert.deepEqual(page.went, { screen: 'settings', tab: 'game' });
});

test('not connected: the same values, and when they were typed', { skip }, async () => {
  const page = await open('progress?tab=you', { before: (api) => api.coachMoney(5000) }); assert.match(page.region('cards'), /^CrimeStat None you said so Money 5,000 aUEC typed (just now|\d+ s ago) Ship Cutlass Black, 46 SCU you picked it/); assert.match(page.region('left'), /Not connected to the game\. Connect it/); assert.doesNotMatch(page.text, /fill in by themselves|from the game/);
  await page.press('Money'); await page.press('CrimeStat'); assert.deepEqual(page.asks, ['money', 'crime']);
  const wanted = await open('progress?tab=you', { before: (api) => api.setCrime(3) }); assert.match(wanted.region('cards'), /^CrimeStat 3 you said so/);
});

test('one switch settles every rank nobody told, and settles nothing for good', { skip }, async () => {
  const page = await open('progress?tab=you', { game: 'playing' }); const was = pieces(page)['Not known yet']; await page.press('I have no points with anybody else'); await page.news('book');
  assert.deepEqual(page.calls('setRepAll'), [[true]]); assert.equal(page.big, 'The helper knows all your ranks'); assert.equal(page.main, 'See the open jobs'); assert.match(page.region('left'), /Those ranks count as none\./); assert.equal(pieces(page)['Not known yet'], was - 256); assert.match(page.region('left'), /All ranks/); assert.deepEqual(page.rows('ranks').length, 5); assert.match(page.rows('ranks').at(-1), /^InterSec Defense Solutions/);
  await page.press('I have no points with anybody else'); await page.news('book'); assert.deepEqual(page.calls('setRepAll').at(-1), [false]); assert.equal(page.main, 'Read my ranks'); assert.equal(pieces(page)['Not known yet'], was);
  await page.press('I have no points with anybody else'); await page.news('book'); await page.press('See the open jobs'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'can' });
});

test('a finished job is ticked off where it stands, found by a word, and comes back with one press', { skip }, async () => {
  const page = await open('progress?tab=you', { game: 'playing' }); const order = page.rows('tick').map((r) => r.replace(/ \d+$/, '')); assert.deepEqual(page.rows('tick'), page.api.openers().sort((a, b) => b.asks - a.asks).slice(0, 6).map((j) => `${j.title} ${j.asks}`));
  await page.press(`Finished: ${SECURITY}`); await page.news('book'); assert.equal(page.said, 'Ticked off.'); assert.match(page.part('Jobs you have finished'), /2 ticked off/); assert.deepEqual(page.rows('tick').map((r) => r.replace(/ \d+$/, '')), order, 'the list stays as it is'); assert.equal(pieces(page)['Open to you'], 176);
  await page.note.undo(); await page.news('book'); assert.match(page.part('Jobs you have finished'), /1 ticked off/); assert.equal(pieces(page)['Open to you'], 175);
  await page.type('Which job?', 'foxwell'); assert.equal(page.rows('found').length, 12); assert.match(page.text, /These are the first 12\. Add a word if yours is missing\./); assert.ok(page.rows('found').every((r) => /Foxwell/.test(r)));
  await page.type('Which job?', 'zzz'); assert.deepEqual(page.rows('found'), []); assert.match(page.text, /No job has that in its name\. Try one word of it\./); await page.type('Which job?', ''); assert.equal(page.rows('tick').length, 6);
  await page.press('Ticked so far'); assert.deepEqual(page.rows('ticked off'), [EXCITING]); await page.press(`Finished: ${EXCITING}`); await page.news('book'); assert.equal(page.said, 'Not ticked any more.'); assert.doesNotMatch(page.text, /ticked off|Ticked so far/); assert.match(page.text, /Tick what you have done\./);
});

test('a ticked job takes those along that it can not be done without, and those that rest on it off again', { skip }, async () => {
  const [FIRST, MIDDLE, LAST] = ['Onyx Personnel Files', 'Access Engineering Files', 'Access Research Files'].map((x) => `Jorrit Dossier: ${x}`); const page = await open('progress?tab=you&q=jorrit dossier', { game: 'playing' }); const counted = () => { const { did, alsoDid } = page.api.you(); return [did.length, alsoDid.map((x) => x.title)]; };
  const on = () => page.root.querySelectorAll('[aria-checked="true"]').map((x) => words(x, true)).filter((x) => /Jorrit/.test(x)).sort(); assert.deepEqual(on(), []); assert.deepEqual(counted(), [1, []]);
  await page.press(`Finished: ${LAST}`); await page.news('book'); assert.equal(page.said, "3 jobs are ticked off, it can't be done without the others."); assert.deepEqual(counted(), [2, [MIDDLE, FIRST]]); assert.deepEqual(on(), [LAST, MIDDLE, FIRST].map((x) => `Finished: ${x}`).sort());
  await page.note.undo(); await page.news('book'); assert.deepEqual(counted(), [1, []]); assert.deepEqual(on(), []);
  await page.press(`Finished: ${LAST}`); await page.news('book'); await page.type('Which job?', ''); assert.match(page.part('Jobs you have finished'), /4 ticked off/); await page.press('Ticked so far'); assert.equal(page.rows('ticked off').length, 4);
  const box = page.root.querySelector('[data-key="ticked off"]'); await page.press(`Finished: ${FIRST}`, { inside: box }); await page.news('book'); assert.equal(page.said, "3 jobs are not ticked any more, they can't be done without it."); assert.deepEqual(counted(), [1, []]); await page.note.undo(); await page.news('book'); assert.deepEqual(counted(), [2, [MIDDLE, FIRST]]);
});

test('who one plays with is said in one small window, and can be taken back', { skip }, async () => {
  const page = await open('progress?tab=you', { game: 'playing' }); await page.press('You play'); assert.match(page.small, /You play .*Alone With friends Both Not said/); await page.press('With friends'); await page.news('book'); assert.deepEqual(page.calls('coachSet'), [[{ crew: 'friends' }]]); assert.equal(page.small, null); assert.match(page.region('cards'), /You play With friends you said so/);
  await page.press('You play'); await page.press('Not said'); await page.news('book'); assert.match(page.region('cards'), /You play Not said Alone or with friends\?/);
});

test('5.0 changed the ranks: About you asks the same question, and old ranks say so', { skip }, async () => {
  let api; const you = () => { const all = api.you(); return { ...all, ranks: { ...all.ranks, moved: [{ id: FOXWELL, name: 'Foxwell Enforcement', was: 'Contractor' }] } }; };
  const page = await open('progress?tab=you', { game: 'playing', before: (x) => { api = x; }, answers: { you } }); assert.match(page.region('head'), /^5\.0 changed the ranks of Foxwell Enforcement\. Are you still Contractor\? Yes Choose Not now The helper knows 5 of your 33 ranks$/);
  const old = await open('progress?tab=you', { game: 'playing', before: (x) => { api = x; }, answers: { you: () => { const all = api.you(); return { ...all, ranks: { ...all.ranks, old: true, at: page.now() - 45 * 86400000 - 60000 } }; } } }); assert.match(old.region('left'), /Ranks from 45 days ago\. Read them again when you can\./);
});

test('before the lists are there, money, ship and CrimeStat can be told already', { skip }, async () => {
  await open('progress', { who: 'new', lists: 'coming' }); const page = await open('progress?tab=you', { who: 'new', lists: 'coming' }); assert.equal(page.waits, false); // the same address twice in a row is one stop, with what was open there assert.equal(page.big, 'Tell the helper who you are'); assert.match(page.region('left'), /are on their way\. They come in by themselves, this page fills in then\. Money, ship and CrimeStat you can fill in now\./);
  assert.equal(page.main, null); assert.match(page.region('cards'), /^CrimeStat Not said counts as none Money Not said Tell me Ship Not said/); assert.doesNotMatch(page.text, /Of 0 jobs|Jobs you have finished|33 ranks|Settles/);
});
