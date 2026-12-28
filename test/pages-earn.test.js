'use strict';
// The three pages about earning in the new window: ways to earn, one way, reading the ranks off the screen. The names are those of the plan.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, skip } = require('./page.cjs'); const { SAMPLE } = require('./ui/stage.cjs'); // the moment of the sample data
const n = (x) => Math.round(x).toLocaleString('en-US');
const FRAME = 32; // so many words the frame shows around a page
/** Every row that is shown once all of a list are asked for. */
async function names(page) { if (page.presses.some((p) => /^Show \d+ more$/.test(p))) await page.press(page.presses.find((p) => /^Show \d+ more$/.test(p))); return page.region('right'); }
const inOrder = (text, list) => { let at = -1; for (const x of list) { const next = text.indexOf(x, at + 1); assert.ok(next > at, `"${x}" stands behind the one before it`); at = next; } };

// --- Ways to earn ---
test('every way to earn of today is still there', { skip }, async () => {
  for (const [who, open_, later] of [['sample', 20, 7], ['new', 3, 25]]) {
    const page = await open('jobs?tab=ways', { who, game: who === 'sample' ? 'playing' : 'off' }); const { rows, answer, openCount } = await page.api.coachWays({});
    assert.equal(rows.length, 28); assert.equal(openCount, open_); assert.match(page.tabs.join(), /^Open to you \d+,One step away \d+,Not known yet \d+,All \d+,Ways to earn,Best money$/, 'the tabs say here what they say on the others'); const best = rows.find((w) => w.id === answer); assert.ok(page.big.includes(best.name));
    assert.match(page.region('right'), new RegExp(`^${open_ - 1} more are open to you`)); const open1 = await names(page); inOrder(open1, rows.filter((w) => w.open && w !== best).map((w) => w.name));
    await page.press(`${later} need something first`); const rest = await names(page); for (const w of rows.filter((x) => !x.open)) assert.ok(rest.includes(w.over ? `You are past this one: ${w.name}` : w.name), w.name); assert.equal(rows.filter((w) => !w.open && !w.over).length, later);
    await page.press('Show what is open'); assert.match(page.region('right'), /more are open to you/);
  }
});
test('the order of the list is the one it names', { skip }, async () => {
  const page = await open('jobs?tab=ways', { game: 'playing' }); const { rows, answer } = await page.api.coachWays({}); const by = (list) => list.map((w) => w.name); const shown = () => page.root.querySelectorAll('.ranges .go .name b').map((x) => x.textContent); const others = rows.filter((w) => w.open && w.id !== answer);
  assert.match(page.region('right'), /open to you Best for you By the hour One round/); await names(page); assert.deepEqual(shown(), by(others)); assert.doesNotMatch(page.text, /Safer/); await page.press('About these ways'); assert.match(page.small, /What suits you best stands first/); assert.doesNotMatch(page.small, /white/); assert.match(page.small, /A bar runs from the least a way pays to the most/);
  await page.press('By the hour'); assert.equal(page.went.by, 'hour'); await page.settled(); assert.match(page.region('right'), /One hour/); const least = (w) => w.hour?.low ?? -1; /* with the rent and the waits in it, as the service counts an hour now */ const now = shown().map((x) => least(rows.find((w) => w.name === x))); assert.equal(now.length, others.length); assert.deepEqual(now, [...now].sort((x, y) => y - x));
  const [top] = page.root.querySelectorAll('.ranges .go'); assert.ok(top.textContent.includes(`~${n(Math.round(now[0] / 100) * 100)} to `), top.textContent);
  await page.press('7 need something first'); await page.press('Closest first'); const short = shown().map((x) => rows.find((w) => w.name === x).need).map((x) => (x.what === 'money' ? x.short : Infinity)); assert.equal(short.length, 7); assert.deepEqual(short, [...short].sort((x, y) => x - y));
  const one = await open('jobs?tab=ways&minutes=30', { who: 'new' }); assert.match(one.region('right'), /^1 more is open to you/);
});
test('a row says what the work is and where its pay comes from', { skip }, async () => {
  const page = await open('jobs?tab=ways', { game: 'playing' }); const { rows } = await page.api.coachWays({}); const says = (w) => page.root.querySelectorAll('.ranges .go').find((x) => x.textContent.startsWith(w.name))?.getAttribute('data-hint') ?? ''; await names(page);
  for (const w of rows.filter((x) => x.open && x.id !== 'plants-for-rayari')) { assert.ok(says(w).startsWith(w.what), w.name); assert.match(says(w), /From the game's files|Worked out from prices|Reported by players|official help page|Nobody has reported/, w.name); }
});
test('what is nearly open says what is missing, for what and where', { skip }, async () => {
  const page = await open('jobs?tab=ways', { game: 'playing' }); const { rows } = await page.api.coachWays({}); const [w] = rows.filter((x) => x.need.short).sort((x, y) => x.need.short - y.need.short); const [t] = w.need.things;
  const sold = (o) => `${o.shop.split(' - ')[0]}, ${o.place.split(',')[0]}`; // the shop and its place, so that one finds it there
  const short = w.need.short - (w.need.things.length === 1 ? w.need.total - t.price : 0); assert.equal(short, 8756, 'one thing alone has its own price, not the rounded sum');
  const card = page.part('Nearly open'); assert.ok(card.startsWith(`Nearly open ${n(short)} aUEC short ${w.name} Rent a ${t.name.replace('ARGO ', '')} at ${sold(t)}`) && card.includes(`${n(t.price)} a day, `), card); assert.match(card, /\d (?:day|hour)s? old See what it takes/); assert.doesNotMatch(page.region('right') + card, /aUEC more/);
  await page.press('7 need something first'); assert.match(page.region('right'), new RegExp(`One round .*?${w.name} ${n(short)} aUEC short`)); const own = await open(way(w.id), { game: 'playing' }); assert.ok(own.region('head').includes(`The ${t.name.replace('ARGO ', '')} rents for ${n(t.price)} aUEC a day at ${sold(t)}, ${n(short)} more than you have`), own.region('head')); assert.ok((await open(way('roc-mining'), { game: 'playing' })).region('head').includes('You have the 2,468 aUEC it takes to start')); assert.equal(page.root.querySelector('.ranges .go .name b').textContent, w.name, 'the card and the first row are the same way');
});
test('without the prices there is no verdict, and it says when they come', { skip }, async () => {
  for (const [lists, says] of [['coming', 'What it takes comes with the prices, in about half a minute'], ['lost', 'What it takes is not known, the prices could not be loaded']]) {
    const page = await open('jobs?tab=ways', { game: 'playing', lists }); assert.match(page.region('right'), /^Other ways to earn/, lists); assert.doesNotMatch(page.text, /\d+ (?:more (?:is|are) open|needs? something first)|Nothing is open yet/);
    const one = await open(way('trial-hauls-pyro'), { game: 'playing', lists }); assert.ok(one.region('head').includes(says), one.region('head')); assert.doesNotMatch(one.text, /Not open to you yet|No shop price is known|Which ships can do it/, lists); assert.notEqual(one.main, 'Which ships can do it');
  }
});
test('the way on top can be started now, and says why', { skip }, async () => {
  const page = await open('jobs?tab=ways', { game: 'playing' }); assert.equal(page.big, 'Best for you now Pick wild plants for Rayari ~86,250 to 103,500 aUEC for about 30 min'); assert.match(page.region('head'), /Needs no money Mostly safe Only once$/); assert.equal(page.main, 'Show me how');
  page.follows = true; await page.press('Show me how'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'ways', way: 'plants-for-rayari' }); await page.back(); assert.match(page.big, /Pick wild plants/);
  const fresh = await open('jobs?tab=ways', { who: 'new' }); assert.equal(fresh.big, 'Best for you now Finish the tutorial jobs 40,000 to 45,000 aUEC for about 40 min'); assert.match(fresh.region('head'), /Needs no money Very safe Only once$/); assert.match(fresh.region('left'), /Which ship do you fly\?/); await fresh.press('Pick your ship'); assert.deepEqual(fresh.asks, ['ship']);
  const none = await open('jobs?tab=ways&kind=rescue', { who: 'new' }); assert.match(none.big, /^Nothing is open yet, this is closest Rescue hurt players/); assert.equal(none.main, 'See what it takes'); assert.match(none.region('head'), /aUEC to start/);
});
test('a way without known pay says so and has no bar', { skip }, async () => {
  const page = await open('jobs?tab=ways', { game: 'playing' }); await names(page); const { rows } = await page.api.coachWays({}); const row = (w) => page.root.querySelectorAll('.ranges .go').find((x) => x.textContent.startsWith(w.name));
  for (const w of rows.filter((x) => x.open && x.id !== 'plants-for-rayari')) { const el = row(w); assert.equal(!!el.querySelector('.room.none'), !w.pays, w.name); assert.ok(w.pays ? el.textContent.includes(w.pays.low === w.pays.high ? n(w.pays.low) : `${n(w.pays.low)} to ${n(w.pays.high)}`) : el.textContent.includes('pay not known'), w.name); if (w.pays) assert.equal(el.textContent.includes('~'), !!w.pays.about, w.name); }
  assert.deepEqual(rows.filter((x) => x.open && !x.pays).map((x) => x.id), ['loot-and-sell', 'ship-mining-rented']);
});
test('the choices are those of today, and the answers count until one is touched', { skip }, async () => {
  const page = await open('jobs?tab=ways', { game: 'playing', before: (api) => api.coachSet({ crew: 'friends', risk: 2, on: false }) });
  assert.match(page.region('left'), /With friends A little danger/); assert.doesNotMatch(page.region('left'), /Clear all filters/); const told = await page.api.coachWays({}); assert.ok(page.big.includes(told.rows.find((w) => w.id === told.answer).name));
  await page.press('Kind of work: Any kind'); assert.match(page.small, /Hauling cargo Buying low, selling high Mining Taking wrecks apart Jobs on foot Fighting in a ship Looking for loot Rescuing people Building things$/); await page.press('Hauling cargo');
  assert.deepEqual(page.went, { screen: 'jobs', tab: 'ways', kind: 'hauling' }); assert.deepEqual(page.calls('coachWays').at(-1), [{ kind: 'hauling' }]);
  await page.press('Who comes along: With friends'); await page.press('Alone'); await page.press('Danger you accept: A little danger'); assert.match(page.small, /Least danger A little danger Some danger A lot of danger Any danger$/); await page.press('Any danger');
  assert.deepEqual(page.calls('coachWays').at(-1), [{ kind: 'hauling', crew: 'alone', risk: 5 }]); await page.press('Who comes along: Alone'); await page.press('With friends'); assert.equal(page.went.crew, undefined, 'their own answer needs no choice');
  await page.press('Time you have: Any time'); assert.match(page.small, /Any time 30 min 45 min 60 min 2 h 4 h$/); await page.press('30 min'); await page.press('Clear all filters'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'ways' }); assert.deepEqual(page.calls('coachWays').at(-1), [{}]);
  const none = await open('jobs?tab=ways&kind=trading&minutes=30&risk=2', { game: 'playing' }); assert.match(none.big, /^No way fits these choices/); await none.press('Clear all filters'); assert.match(none.big, /Pick wild plants/);
});
test('what is picked goes along to the page of a way, and Back brings it back', { skip }, async () => {
  const page = await open('jobs?tab=ways&kind=hauling&crew=friends', { game: 'playing' }); page.follows = true; const was = page.big; await page.press('Show me how'); assert.equal(page.went.crew, 'friends'); assert.equal(page.went.kind, 'hauling'); await page.back(); assert.equal(page.big, was);
  const all = await open('jobs?tab=ways', { game: 'playing' }); await all.press('Mine gems with a ROC'); assert.deepEqual(all.went, { screen: 'mine', tab: 'start', way: 'roc-mining' });
});
test('after a job it says what it earned', { skip }, async () => {
  const before = await open('jobs?tab=ways', { game: 'playing' }); await before.press('What you earned'); assert.match(before.region('left'), /After your next job you see here what it earned you\./);
  const page = await open('jobs?tab=ways', { game: 'playing', before: (api) => api.coachMoney(226800) }); assert.match(page.region('left'), /12,300 aUEC more since 12:02 AM All amounts so far$/); await page.press('All amounts so far'); assert.match(page.region('left'), /226,800 just now 214,500 just now$/);
  const later = await open('jobs?tab=ways', { game: 'playing', answers: { coach: () => ({ me: {}, kinds: [], log: { money: 1, gained: -4000, perHour: null, since: SAMPLE - 60000, list: [{ at: page.now(), money: 1 }] } }) } }); assert.match(later.region('left'), /4,000 aUEC less since 12:01 AM$/);
  const hour = await open('jobs?tab=ways', { game: 'playing', answers: { coach: () => ({ me: {}, kinds: [], log: { money: 1, gained: 12300, perHour: 5312, since: SAMPLE - 8400000, list: [{ at: page.now(), money: 1 }] } }) } }); assert.match(hour.region('left'), /12,300 aUEC more since 9:42 PM about 5,300 an hour$/);
  const off = await open('jobs?tab=ways&crew=either'); await off.press('What you earned'); assert.match(off.region('left'), /Type in your money after a job, and you see here what it earned you\. Tell me Read it off my screen$/); await off.press('Tell me'); assert.deepEqual(off.asks, ['money']); await off.press('Read it off my screen'); assert.equal(off.went.read, true);
});
test('ways to earn stays at about 200 words in two columns and under 200 in one, for every player', { skip }, async () => {
  for (const o of [{ game: 'playing' }, {}, { game: 'rough' }, { who: 'new' }, { who: 'new', guided: true }, { game: 'playing', guided: true }, { game: 'playing', lists: 'down' }, { game: 'playing', before: (api) => api.coachMoney(226800) }]) { const page = await open('jobs?tab=ways&crew=alone', o); for (const [form, most] of [['tall', 224], ['wide', 224], ['narrow', 206]]) { await page.turn(form); /* four of them are the numbers in the tabs, two the tab Best money */ assert.ok(page.count + FRAME < most, `${JSON.stringify(o)} ${form}: ${page.count + FRAME}`); } }
});

// --- One way ---
const { ways } = require('../src/data/coach/money.json');
const onPage = ways.map((w) => w.id); // digging has a page of its own, but an old address or a goal can still lead here
const way = (id) => ['jobs', { tab: 'ways', way: id }];
/** The page of one way after the other with the same service, so that 28 of them take a moment. */
async function through(options, look, before = null) {
  const page = await open(way('nothing'), options); page.follows = true;
  for (const id of onPage) { await before?.(page, id); page.view.go(way(id)); await page.settled(); await look(page, id, page.data.way); }
}
test('what comes only once says so, and goes when it is done', { skip }, async () => {
  const page = await open(way('plants-for-rayari'), { game: 'playing', before: (api) => api.setSettings({ strip: true }) }); const { api } = page; assert.match(page.region('head'), /Only once$/); assert.equal((await api.coachWays({})).answer, 'plants-for-rayari');
  await page.press('Show it over the game'); await page.again(); assert.match(page.big, /^Step 1 of 7 Pick wild plants/); assert.equal(page.main, "Done, what's next?"); assert.ok(page.presses.includes('Shown over the game'));
  for (let i = 1; i < 7; i++) { await page.press("Done, what's next?"); await page.again(); assert.match(page.big, new RegExp(`^Step ${i + 1} of 7`)); assert.equal(page.said, `Step ${i} is done.`); }
  await page.note.undo(); await page.again(); assert.match(page.big, /^Step 6 of 7/); await page.press("Done, what's next?"); await page.again();
  await page.press("Done, what's next?"); await page.again(); assert.match(page.big, /^Pick wild plants for Rayari That was all of it On Nyx I/); assert.equal(page.main, 'What pays next'); assert.match(page.region('left'), /Marked as done, because it comes only once\. Not yet$/); assert.equal(await api.followed(), null);
  const next = await api.coachWays({}); assert.notEqual(next.answer, 'plants-for-rayari'); assert.equal(next.rows.find((w) => w.id === 'plants-for-rayari').over, true); assert.ok((await api.coachWay('plants-for-rayari', {})).jobs.every((j) => j.did));
  await page.press('Not yet'); await page.again(); assert.match(page.big, /^Step 7 of 7 Pick wild plants/); assert.equal((await api.coachWays({})).answer, 'plants-for-rayari'); assert.equal((await api.you()).did.length, 1);
  await page.press('Stop this way'); await page.again(); assert.equal(page.said, '"Pick wild plants for Rayari" is stopped.'); assert.equal(page.note.button.words, 'Go back to it'); assert.match(page.big, /^Best for you now Pick wild plants/); assert.ok(page.presses.includes('In your goals'), 'the ticks stay');
  await api.setDid(page.data.way.jobs.map((j) => j.uuid), true); await page.again(); assert.match(page.big, /^You are past this one/); assert.match(page.region('head'), /You did this already, and it comes only once/); assert.equal(page.main, 'What pays next');
});
test('a way that can be done again offers it, and Undo opens its last step again', { skip }, async () => {
  const page = await open(way('group-bounties'), { game: 'playing', before: (api) => api.follow({ kind: 'earn', id: 'group-bounties' }) }); const { of } = page.data.on;
  for (let i = 0; i < of; i++) { await page.press("Done, what's next?"); await page.again(); } assert.match(page.big, /That was all of it/); assert.doesNotMatch(page.text, /Marked as done/);
  await page.press('Undo'); await page.again(); assert.match(page.big, new RegExp(`^Step ${of} of ${of}`)); await page.press("Done, what's next?"); await page.again(); await page.press('Do it once more'); await page.again(); assert.match(page.big, /^Step 1 of/);
});
test('nobody is told to rent a ship when their own can do it', { skip }, async () => {
  const page = await open(way('trial-hauls-pyro'), { game: 'playing' }); assert.match(page.region('cards'), /^Your Cutlass Black can do it Rent a Nomad\. 2 With full tanks/); assert.match(page.region('head'), /Your Cutlass Black can do it You have the 863 aUEC it takes to start/);
  await page.press('Show it over the game'); await page.again(); assert.match(page.big, /^Step 2 of 8/);
  const fresh = await open(way('trial-hauls-pyro'), { who: 'new' }); assert.match(fresh.region('cards'), /^1 Rent a Nomad/); assert.doesNotMatch(fresh.text, /you have|Your .* can do it/i); assert.match(fresh.region('left'), /Which ship do you fly\?/); await fresh.press('Pick your ship'); assert.deepEqual(fresh.asks, ['ship']);
});
test('one way stays under 250 words in two columns and under 200 in one, and folds no step away while there is room', { skip }, async () => {
  const under = (page, id, frame = FRAME, most = 250) => assert.ok(page.count + frame < most, `${id}: ${page.count + frame}`); const all = (page, id, w, at = 'cards', frame = FRAME) => { const off = w.steps.filter((text) => !page.region(at).toLowerCase().includes(text.toLowerCase())); assert.ok(!off.length || page.count + frame + off.join(' ').split(' ').length - 3 >= 245, `${id}: ${off} had room`); };
  await through({ game: 'playing' }, async (page, id, w) => { under(page, id); all(page, id, w); await page.turn('wide'); under(page, id); all(page, id, w, 'right'); await page.turn('narrow'); under(page, id, FRAME, 200); assert.ok(w.steps.filter((text) => page.region('right').toLowerCase().includes(text.toLowerCase())).length >= 5, id); await page.turn('tall'); });
  await through({ who: 'new' }, (page, id, w) => { under(page, id, 35); all(page, id, w, 'cards', 35); });
  await through({ game: 'playing', settings: { strip: true } }, (page, id, w) => { assert.ok(page.data.on, id); under(page, id); all(page, id, w); }, (page, id) => page.api.follow({ kind: 'earn', id }));
  await through({ game: 'playing', guided: true }, (page, id, w) => { under(page, id, 36); all(page, id, w, 'cards', 36); });
});
test('the facts of a way end where the picture begins, or stand one below another', { skip }, async () => {
  const { wide } = await import('../src/ui/parts/index.mjs'); let [across, down] = [0, 0];
  await through({ game: 'playing' }, (page, id) => { const list = page.root.querySelector('.r-head .facts'); const long = list.querySelectorAll('li').reduce((x, li) => x + 32 + wide(li.textContent, 16), 24 * (list.children.length - 1)); if (list.classList.contains('across')) { across++; assert.ok(long <= 600, `${id}: ${long}`); } else { down++; assert.ok(long > 600, `${id}: ${long}`); } }); assert.ok(across > 8 && down > 8, `${across} and ${down}`);
});
test('every price in what is missing has its age', { skip }, async () => {
  await through({ who: 'new' }, (page, id, w) => { for (const text of w.missing.flatMap((x) => x.split(/(?<=\.) /))) if (/ rents? for | costs? /.test(text)) { assert.ok(w.need.updatedAt, id); assert.match(page.region('head'), new RegExp(`${text.replace(/\.$/, '').replace(/[()]/g, '\\$&')}, (?:\\d+ (?:hour|day)s?,? old|just now)`), id); } });
  const page = await open(way('trading-250k'), { game: 'playing' }); assert.equal(page.region('head'), 'Not open to you yet Trade with a bigger hold 101,900 to 133,800 aUEC for about 45 min A ship with room for 64 SCU The MISC Hull A rents for 32,319 aUEC a day at Traveler Rentals, Pyro Gateway (Stanton), 1 day old In all you need 270,000 aUEC to start, 55,500 more than you have Some risk'); assert.equal(page.main, 'Show what earns it');
});
test('the main button is where the first step happens', { skip }, async () => {
  const nothing = await open(way('nothing'), { game: 'playing' }); assert.equal(nothing.big, 'This way is no longer in the guide'); assert.equal(nothing.main, 'All ways'); const plain = (title) => title.replace(/ ?\([^)]*\).*$/, '').toLowerCase(); const seen = {};
  for (const o of [{ game: 'playing' }, { who: 'new' }]) await through(o, async (page, id, w) => {
    page.follows = false; const own = w.yours?.steps ?? []; const step = w.steps.find((_, i) => !own.includes(i + 1)); const { need, jobs } = w; const ship = need.things.find((t) => w.ships.some((s) => s.id === t.id)); const named = jobs.filter((j) => step.toLowerCase().includes(plain(j.title))); const titles = new Set(jobs.map((j) => j.title)).size;
    const is = w.over ? 'over' : need.what === 'money' ? 'money' : need.what === 'ship' ? 'ships' : need.rank ? 'rank' : ship ? 'ship' : /^(Rent|Buy) /.test(step) && need.things.length ? 'things' : named.length ? 'named' : /Trade runs/.test(step) ? 'runs' : titles === 1 ? 'one' : titles ? 'jobs' : w.go?.screen === 'missions' ? 'found' : w.gear.length ? 'gear' : 'none'; seen[is] = (seen[is] ?? 0) + 1; const { main } = page; const says = `${id}: ${main}`;
    const press = async (words = page.main) => { await page.press(words); return page.went; }; const leads = (went, to) => { for (const [k, v] of Object.entries(to)) assert.deepEqual(went[k], v, `${says}, ${k}`); }; const there = async (t) => { assert.match(page.main, /^Show the way/, says); leads(await press(), { screen: 'way', place: t.place, system: t.system }); };
    /** The version that is meant: not done, one can take it, where the player is if there is one. */
    const right = (went, list) => { const j = list.find((x) => x.uuid === went.id); assert.ok(went.tab === 'job' && j, says); const free = list.filter((x) => !x.did && x.can !== 'no'); assert.ok(!free.length || free.includes(j), says); const here = free.filter((x) => x.systems.includes('Stanton')); if (o.game && here.length) { assert.ok(here.includes(j), `${says} is in ${j.systems}`); const sure = here.filter((x) => ['yes', 'likely'].includes(x.can)); if (sure.length) assert.ok(sure.includes(j), says); } };
    if (is === 'over') { assert.equal(main, 'What pays next'); leads(await press(), { screen: 'jobs', tab: 'ways', way: undefined }); } else if (is === 'money') { assert.equal(main, 'Show what earns it'); leads(await press(), { screen: 'jobs', tab: 'ways', way: undefined }); }
    else if (is === 'ships') { assert.equal(main, 'Which ships can do it'); await press(); assert.match(page.region('cards'), /^Ships that can do it/); } else if (is === 'rank') { assert.match(main, /^(Read my ranks|Show me that rank)$/); leads(await press(), { screen: 'progress' }); }
    else if (is === 'ship') await there(ship); else if (is === 'things') { assert.equal(main, 'Show me what to buy'); await press(); assert.match(page.region('cards'), /^What to bring/); const at = (x) => w.gear.find((g) => g.name === x.name)?.offer; const t = need.things.find((x) => at(x)?.here) ?? need.things[0]; await there(at(t)?.here ? at(t) : t); }
    else if (is === 'named' || is === 'one') { assert.equal(main, 'Open the job'); assert.ok(page.root.querySelector('.main svg'), `${says}: with the crate, as on every other page`); right(await press(), is === 'named' ? named : jobs); } else if (is === 'runs') { assert.equal(main, 'Open Trade runs'); leads(await press(), { screen: 'sell', tab: 'runs' }); }
    else if (is === 'jobs') { assert.equal(main, 'Jobs for this'); await press(); assert.match(page.region('cards'), /^Jobs for this/); } else if (is === 'found') { assert.equal(main, 'Show these jobs'); leads(await press(), { screen: 'jobs', tab: 'all', q: w.go.params.q }); } else if (is === 'gear') { assert.equal(main, 'What to bring'); await press(); assert.match(page.region('cards'), /^What to bring/); } else assert.equal(main, 'Show it over the game');
  }); for (const kind of ['over', 'money', 'rank', 'ship', 'things', 'named', 'runs', 'jobs', 'found', 'gear', 'none']) assert.ok(seen[kind], `${kind} was never seen: ${JSON.stringify(seen)}`);
});
test('everything of a way is still there, each on the same card, and its links lead where the service says', { skip }, async () => {
  let views = 0; const led = new Map(); const { renew } = await import('../src/ui/frame/doors.mjs');
  await through({ game: 'playing' }, async (page, id, w) => {
    page.follows = false; const show = async (name) => { await page.press(name); views++; return page.region('cards'); };
    const has = async (name, list) => { const text = await show(name); for (const x of list) assert.ok(text.includes(x), `${id}, ${name}: ${x}`); }; const more = async (words, list) => { await page.press(words); for (const x of list) assert.ok(page.region('cards').includes(x), `${id}, ${words}: ${x}`); };
    await has('What can go wrong', w.mistakes); const few = w.checks.length > 6; await has('Before you go', w.checks.slice(0, few ? 5 : 6).map((c) => c.text)); if (few) { assert.ok(!page.region('cards').includes(w.checks[5].text), id); await more(`Show ${w.checks.length - 5} more`, w.checks.map((c) => c.text)); assert.ok(!page.presses.some((x) => /^Show \d+ more$/.test(x)), id); } await more('Say why, too', w.checks.map((c) => c.why));
    const box = () => page.root.querySelector('.card [role="checkbox"]'); for (const is of ['true', 'false']) { box().click(); await page.settled(); assert.equal(box().getAttribute('aria-checked'), is, `${id}: the tick is ${is} at once`); }
    if (w.gear.length) await has('What to bring', w.gear.map((g) => g.name)); if (w.ships.length) await has('Ships', w.ships.flatMap((x) => [x.name, x.mine ? 'yours' : x.rent ? `${n(x.rent.price)} a day` : x.buy ? n(x.buy.price) : 'not sold']));
    if (w.live.length) { await has('Right now', w.live.map((x) => x.text)); const doors = w.live.filter((x) => x.go); assert.equal(page.root.querySelectorAll('[data-key="live"] .link').length, doors.length, id);
      for (const [i, x] of doors.entries()) { page.root.querySelectorAll('[data-key="live"] .link')[i].click(); await page.settled(); const [screen, params] = renew(x.go.screen, x.go.params); assert.deepEqual(page.went, { screen, ...params }, `${id}: ${x.text}`); led.set(JSON.stringify(page.went), [screen, params]); await page.back(); } }
    if (w.next || w.opens.length) { await has('Where it leads', [w.next, ...w.opens.map((x) => x.name)].filter(Boolean)); for (const x of w.opens) { await page.press(x.name); const dig = ['mining', 'salvage'].includes(ways.find((y) => y.id === x.id).kind); assert.deepEqual(page.went, dig ? { screen: 'mine', tab: 'start', way: x.id } : { screen: 'jobs', tab: 'ways', way: x.id }, `${id} -> ${x.id}`); await page.back(); } }
    await has('About this way', [w.what, w.riskWhy]); await more('Where this is from', w.sources.map((x) => x.title));
    if (w.jobs.length + w.jobsMore > 1) { await has('Jobs', w.jobs.flatMap((j) => [j.title, n(j.pay), ...j.systems])); if (w.jobsMore) assert.ok(page.region('cards').includes(`And ${n(w.jobsMore)} more`)); } else assert.ok(!page.presses.some((x) => /^Jobs/.test(x)), id);
    await page.press('Steps'); assert.ok(page.region('cards').includes(w.steps[1]));
  }); assert.ok(views > 150, `${views} cards seen`); assert.ok(led.size > 5, `${led.size} pages under Right now`);
  for (const [screen, params] of led.values()) { const to = await open([screen, params], { game: 'playing' }); assert.ok(to.big && !/no longer|not in the|does not exist/.test(to.big), `${screen} ${JSON.stringify(params)}: ${to.big}`); }
});
test('things are bought where the player stands, if they are sold there', { skip }, async () => {
  const page = await open(way('first-fights-on-foot'), { game: 'playing' }); const { way: w } = page.data; const here = w.gear.filter((g) => g.offer?.here); assert.ok(here.length >= 2); await page.press('Show me what to buy'); const rows = page.rows('gear of it'); assert.equal(rows.length, w.gear.length);
  for (const g of here) { const row = rows.find((x) => x.startsWith(g.name)); assert.match(row, / at [^,]+, here /, row); assert.ok(row.includes(n(g.offer.price)), row); assert.doesNotMatch(row, /HUR-L2/, row); }
  const { api } = page; const own = await open(way('first-fights-on-foot'), { game: 'playing', answers: { coachWay: async (...a) => { const x = await api.coachWay(...a); return { ...x, gear: x.gear.map((g, i) => ({ ...g, have: i ? 0 : 3 })) }; } } }); await own.press('What to bring'); const [first, ...others] = own.rows('gear of it'); assert.match(first, /you have 3/); for (const x of others) assert.doesNotMatch(x, /you have/);
});
test('a way goes on the goals and off again', { skip }, async () => {
  const page = await open(way('loot-and-sell'), { game: 'playing', before: () => {} }); await page.press('Add to goals'); assert.equal(page.said, 'Added to your goals.'); await page.again(); await page.press('In your goals'); assert.equal(page.went.tab, 'goal'); const [g] = (await page.api.goals()).own.filter((x) => x.title === 'Sell what you find'); assert.equal(page.went.id, g.id); assert.equal(g.steps.length, 7); assert.equal(g.next.text, g.steps[0].text);
  await page.note.undo(); assert.equal((await page.api.goals()).own.some((x) => x.id === g.id), false);
  const hauls = await open(way('trial-hauls-pyro'), { game: 'playing', before: () => {} }); const { way: w } = hauls.data; assert.deepEqual(w.yours.steps, [1]); const link = hauls.reach('Add to goals'); link.click(); link.click(); await hauls.settled(); await hauls.again(); const made = (await hauls.api.goals()).own.filter((x) => x.title === w.name); assert.equal(made.length, 1, 'two quick presses are one goal');
  assert.deepEqual(made[0].steps.map((x) => !!x.done), w.steps.map((_, i) => i === 0), 'what the own ship settles is done'); assert.equal(made[0].next.text, w.steps[1]); await hauls.note.undo(); await hauls.again(); await hauls.press('Add to goals'); assert.equal((await hauls.api.goals()).own.filter((x) => x.title === w.name).length, 1, 'and it goes there again');
});
test('what is stopped says so, and what goes on in its place', { skip }, async () => {
  const page = await open(way('small-trading'), { game: 'playing', before: async (api) => { await api.follow({ kind: 'earn', id: 'trial-hauls-pyro' }); await api.setSettings({ strip: true }); } }); await page.press('Show it over the game'); assert.match(page.said, /^".+" waits\.$/); await page.again(); assert.match(page.big, /^Step 1 of 8 Trade with a small ship/);
  await page.press('Stop this way'); assert.equal(page.said, '"Trade with a small ship" is stopped. "Do the one-time trial hauls in Pyro" goes on.'); assert.equal((await page.api.followed()).id, 'trial-hauls-pyro'); await page.note.button.go(); assert.equal((await page.api.followed()).id, 'small-trading');
});

// --- Read my ranks ---
const service = require('../src/service'); const { createService } = service; const made = new WeakMap(); service.createService = (...a) => { const s = createService(...a); made.set(s.api.you, s); return s; }; // to read a screen that is made up
const READ = 'progress?tab=you&read=true'; const CFP = 'Citizens For Prosperity|FactionReputation'; const HUNT = 'Headhunters|FactionReputation'; const [JR, NEVER] = [350, 'Or rest the mouse on that page for a moment, then it reads by itself.'];
/** The page. screen: what stands on the screen when it is read, one for each press of the button. byKey(): the same by the key in the game. own: with a notebook of its own, for what is not taken back. answers: gets a function that gives the api. */
async function reader({ at = READ, screen = [], own = false, answers = () => ({}), ...o } = {}) {
  await open('settings?tab=keys', o); let api = null; let page = null; const take = (x) => made.get(page.api.you).takePage({ page: 'reputation', ranks: [], jobs: [], money: null, crime: null, unsure: [], ...x });
  page = await open(at, { ...o, ...(own && { before: (x) => { api = x; } }), answers: { readPage: () => take(screen.shift()), ...answers(() => api) } });
  page.byKey = async (x) => { const got = take(x); if (got.ok) await page.news('book'); await page.news('page', got); await page.again(); }; page.read = async () => { await page.press('Read my screen now'); await page.again(); }; return page;
}
const rank = (id, min = JR) => ({ ranks: [{ id, min, rep: null }] }); const bars = (page) => page.root.querySelectorAll('.bars .go').map((x) => x.getAttribute('aria-label') ?? x.textContent);
/** Everything the helper has noted about the player that a reading can change. */
const noted = async (api) => { const { ranks, reads, ...you } = await api.you(); const { at, ...rest } = ranks; return structuredClone({ ...you, ranks: rest, tracks: await api.repTracks() }); };

test('the bars settle what they say', { skip }, async () => {
  for (const o of [{ game: 'playing' }, { who: 'new' }]) {
    const page = await reader(o); const { ladders } = await page.api.unknowns(); const { open: was } = await page.api.you(); const shown = bars(page); assert.equal(shown.length, 6);
    for (const [i, r] of ladders.slice(0, 6).entries()) {
      assert.ok(shown[i].startsWith(r.faction) && shown[i].endsWith(String(r.jobs)), `${shown[i]} is ${r.faction} ${r.jobs}`);
      const track = (await page.api.repTracks()).find((t) => t.id === r.id); await page.press(page.presses.find((x) => x.startsWith(r.faction) && x.endsWith(` ${r.jobs}`))); for (const x of track.ranks) assert.ok(page.small.includes(x.name)); assert.match(page.small, /Not known$/);
      await page.press(track.ranks[1].name); assert.deepEqual(page.calls('setRep').at(-1), [r.id, track.ranks[1].min]); const { open: is } = await page.api.you(); assert.ok(was.ask - is.ask >= r.jobs, `${r.faction}: ${was.ask - is.ask} settled, ${r.jobs} said`);
      assert.ok(page.said.startsWith(`Noted: ${track.ranks[1].name} with `) && page.said.includes(` ${was.ask - is.ask} jobs are settled`), page.said); await page.note.undo(); assert.deepEqual((await page.api.you()).open, was);
    }
  }
});
test('the tick settles what it says', { skip }, async () => {
  const page = await reader({ game: 'playing' }); const ask = async (p) => (await p.api.you()).open.ask; assert.equal(await ask(page), 290); assert.match(page.region('left'), /I have no points with anybody else ?Settles 256 jobs at once\./);
  await page.press('I have no points with anybody else'); assert.equal(await ask(page), 34); assert.equal(page.said, '256 jobs are settled.'); await page.news('book'); assert.match(page.region('left'), /Those ranks count as none\./); await page.note.undo(); assert.equal(await ask(page), 290);
  const fresh = await reader({ who: 'new' }); assert.equal(await ask(fresh), 426); assert.equal(fresh.big, 'Is your character new? Then the helper counts every rank as none, and 401 of the 426 open questions are settled.'); assert.equal(fresh.main, 'I have no points with anybody yet');
  await fresh.press('I have no points with anybody yet'); await fresh.news('book'); assert.equal(await ask(fresh), 25); assert.equal(fresh.big, 'Noted You have no points with anybody yet 401 jobs are settled. 144 jobs are open to you.'); assert.equal(fresh.main, 'Show what is open to me');
  await fresh.press('Undo'); await fresh.news('book'); assert.equal(await ask(fresh), 426); assert.match(fresh.big, /^Is your character new\?/); await fresh.press('I have some, read them'); assert.equal(fresh.big, `Open Rep in the game and press Ctrl + Alt + R ${NEVER}`); assert.equal(fresh.main, 'Read my screen now');
});
test('the page is there once', { skip }, async () => {
  for (const [at, words, o] of [['progress?tab=you', 'Read my ranks', { game: 'playing' }], ['progress?tab=you', 'Read my ranks', { who: 'new' }], ['jobs?tab=ask', 'Yes, read my ranks', { game: 'playing' }], ['jobs?tab=ask', 'No, read my ranks', { who: 'new' }], [way('craft-focus-lenses'), 'Read my ranks', { game: 'playing' }]]) {
    const page = await open(at, o); page.follows = true; await page.press(words); const { first, ...went } = page.went; assert.deepEqual(went, { screen: 'progress', tab: 'you', read: true }, at); assert.match(page.big, /^(Open Rep in the game and press Ctrl \+ Alt \+ R|Is your character new\?)/);
  }
  const fs = require('node:fs'); const dir = `${__dirname}/../src/ui/pages/`; const others = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs') && f !== 'progress-read.mjs').map((f) => [f, fs.readFileSync(dir + f, 'utf8')]);
  let ways = 0; for (const [f, text] of others) { assert.doesNotMatch(text, /readPage/, `${f} reads by itself`); for (const [address] of text.matchAll(/\[[^[\]]*\bread: true/g)) { ways++; assert.match(address, /^\['progress', \{ tab: 'you', read: true/, f); } } assert.ok(ways >= 8, `${ways} ways lead here`); assert.match(fs.readFileSync(`${dir}home.mjs`, 'utf8'), /words: 'Read my ranks'[^}]*read: true/);
});
test('a reading shows its effect', { skip }, async () => {
  const page = await reader({ game: 'playing', own: true, screen: [rank(CFP), rank(HUNT)] }); const { open: was } = await page.api.you(); assert.deepEqual([was.can, was.ask], [175, 290]); await page.read();
  assert.equal(page.big, '1 rank read Citizens For Prosperity: Jr. Contractor 66 jobs are settled, 6 more are open to you.'); const { open: is } = await page.api.you(); assert.deepEqual([is.can, is.ask], [181, 224]);
  assert.match(page.region('head'), /Next: pick Headhunters and press Ctrl \+ Alt \+ R$/); assert.match(page.region('left'), /6 of 33 ranks known newest just now/); assert.match(bars(page)[0], /^Headhunters ?19$/); assert.equal(page.main, 'Show what is open to me');
  await page.read(); assert.match(page.big, /^1 rank read Headhunters: Jr\. Contractor/); assert.match(page.part('Read so far'), /Headhunters: Jr\. Contractor just now Undo Citizens For Prosperity: Jr\. Contractor just now Undo$/);
  await page.press('Show what is open to me'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'can' }); await page.back(); assert.match(page.big, /^1 rank read Headhunters/, 'Back brings the result back');
  const game = await reader({ game: 'playing', own: true }); await game.byKey(rank(CFP)); assert.equal(game.big, '1 rank read Citizens For Prosperity: Jr. Contractor 66 jobs are settled, 6 more are open to you.', 'the key in the game answers here, too');
});
test('each press gets its answer, whatever stands on the screen', { skip }, async () => {
  const lost = { text: 'Headhunters', why: 'The rank you have is not on the screen. Scroll a little and press the key again.' }; const press = 'Open Rep in the game and press Ctrl + Alt + R'; const screen = [{ page: null }, { unsure: [lost] }, rank(CFP), rank(CFP), { page: null }];
  const page = await reader({ game: 'playing', own: true, screen }); const done = (await page.api.openers()).slice(0, 9).map((j) => j.uuid);
  await page.read(); assert.equal(page.big, `Nothing to read here ${press} Pick an organization on the left, so that its ranks show, then press again.`); assert.equal(page.main, 'Read my screen now');
  await page.read(); assert.equal(page.big, `Nothing on this page could be read for sure ${press}`); assert.match(page.region('head'), /Headhunters: The rank you have is not on the screen\. Scroll a little and press the key again\. Or set it by hand$/); await page.press('Or set it by hand'); assert.match(page.small, /^Your rank with (?:the )?Headhunters/); assert.match(page.small, /Not known$/);
  await page.read(); assert.match(page.big, /^1 rank read Citizens For Prosperity/); await page.read(); assert.equal(page.big, `Nothing new here ${press} 1 rank read, all as the helper had it.`); await page.read(); assert.match(page.big, /^Nothing to read here/);
  await page.byKey(rank(HUNT)); assert.match(page.big, /^1 rank read Headhunters/); await page.byKey(rank(HUNT)); assert.match(page.big, /^Nothing new here/); await page.byKey({ page: null }); assert.match(page.big, /^Nothing to read here/); assert.equal(page.said, null); await page.byKey({ page: 'history', jobs: done.slice(0, 1) }); assert.match(page.big, /^1 finished job read Done: /);
  screen.push({ page: 'history', ...rank('Shubin Interstellar|FactionReputation'), jobs: done.slice(1), unsure: [lost] }); await page.read(); assert.match(page.big, /^Read just now 1 rank and 8 finished jobs read \d+ jobs are settled/); assert.match(page.region('head'), /and 3 more Headhunters: The rank you have is not on the screen\. Scroll a little and press the key again\. Or set it by hand/);
  let answer; const slow = await reader({ game: 'playing', answers: () => ({ readPage: () => new Promise((then) => { answer = then; }) }) }); const pressed = slow.press('Read my screen now'); await new Promise(setImmediate); assert.equal(slow.main, 'Reading …'); answer({ ok: false, title: 'No text reader is there', lines: [] }); await pressed; assert.match(slow.big, /^No text reader is there/); assert.equal(slow.main, 'Read my screen now');
});
test('undo takes all back', { skip }, async () => {
  for (const o of [{ game: 'playing' }, { who: 'new' }]) {
    const page = await reader({ ...o, own: true, screen: [{ page: 'history', ...rank(CFP), money: 5000, crime: 2 }, rank(HUNT, 0)] }); if (o.who) await page.press('I have some, read them'); const was = await noted(page.api);
    await page.read(); assert.notDeepEqual(await noted(page.api), was); const first = await noted(page.api); await page.read(); assert.match(page.big, /^1 rank read Headhunters/); await page.press('Undo'); await page.news('book'); assert.deepEqual(await noted(page.api), first); assert.match(page.big, /^Open Rep in the game/);
    await page.press('Read so far'); assert.match(page.region('cards'), /Headhunters: \S+ just now, taken back Citizens For Prosperity: Jr\. Contractor just now.* Undo/); await page.press(page.presses.find((x) => /^Undo what was read just now: Citizens For Prosperity/.test(x))); await page.news('book'); assert.deepEqual(await noted(page.api), was); assert.equal((await page.api.you()).reads.every((r) => r.undone), true);
  }
});
test('nothing here sends anything into the game', { skip }, async () => {
  const page = await reader({ game: 'playing', own: true, screen: [rank(CFP), rank(CFP), { page: null }] }); await page.read(); await page.read(); await page.read();
  await page.press('Set ranks by hand'); await page.press('Your rank with Headhunters: Not known'); await page.press('Jr. Contractor'); await page.news('book'); await page.press('I have no points with anybody else'); await page.news('book'); await page.press('Jobs you have finished'); await page.press(page.presses.find((x) => x.startsWith('Finished: ')));
  const asks = ['you', 'unknowns', 'repTracks', 'hoverStatus', 'openers', 'boot', 'missions']; const writes = ['readPage', 'setRep', 'setRepAll', 'setDid', 'undoRead']; for (const name of writes.slice(0, 4)) assert.ok(page.calls(name).length, name);
  const code = require('node:fs').readFileSync(`${__dirname}/../src/ui/pages/progress-read.mjs`, 'utf8'); const calls = [...code.matchAll(/\bcall\(([^,)]+)/g)].map(([, x]) => x); assert.ok(calls.length > 12); for (const x of calls) assert.ok([...asks, ...writes].includes(x.replaceAll("'", '')), x);
});
test('everything of "About you" is still reachable', { skip }, async () => {
  const page = await reader({ game: 'playing' }); await page.press('Set ranks by hand'); const tracks = await page.api.repTracks(); await page.press(`Show ${tracks.length - 18} more`); assert.equal(page.rows('by hand').length, tracks.length); await page.press('Your rank with the Bounty Hunters Guild: Junior Guild Member'); assert.match(page.small, /I don't know it$/); await page.press("I don't know it"); assert.deepEqual(page.calls('setRep').at(-1), [tracks.find((t) => t.faction === 'Bounty Hunters Guild').id, null]); assert.match(page.said, /^Your rank with the Bounty Hunters Guild is not known any more\./); await page.note.undo(); await page.news('book');
  await page.press('Jobs you have finished'); assert.equal(page.rows('to tick').length, 8); const [name] = page.presses.filter((x) => x.startsWith('Finished: ')); const [job] = (await page.api.openers()).filter((j) => name === `Finished: ${j.title}`); assert.match(page.rows('to tick')[0], new RegExp(`${job.asks}$`));
  const before = await page.api.you(); await page.press(name); assert.match(page.said, /^Ticked off\./); await page.news('book'); assert.ok((await page.api.you()).did.some((x) => x.uuid === job.uuid)); assert.match(page.region('cards'), new RegExp(`Ticked so far ${before.did.length + 1}`)); await page.press('Ticked so far'); assert.equal(page.rows('ticked off').length, before.did.length + 1); await page.note.undo(); assert.deepEqual((await page.api.you()).did, before.did); await page.news('book');
  await page.type('Another job', 'Jorrit Dossier'); const files = 'Finished: Jorrit Dossier: Access Research Files'; await page.press(files); assert.match(page.said, /^3 jobs are ticked off, it can't be done without the others\./); await page.news('book'); assert.deepEqual(page.calls('setDid').at(-1).at(1), true); assert.match(page.region('cards'), new RegExp(`Ticked so far ${before.did.length + 3}`)); await page.press('Finished: Jorrit Dossier: Access Engineering Files'); assert.match(page.said, /^3 jobs are not ticked any more, they can't be done without it\./); await page.news('book');
  await page.note.undo(); assert.equal((await page.api.you()).alsoDid.length, 2); await page.api.setDid((await page.api.you()).did.filter((x) => !before.did.some((y) => y.uuid === x.uuid)).map((x) => x.uuid), false); assert.deepEqual((await page.api.you()).did.map((x) => x.uuid), before.did.map((x) => x.uuid)); await page.news('book');
  await page.type('Another job', 'hauling'); assert.equal(page.went.q, 'hauling'); assert.equal(page.rows('found').length, 12); assert.match(page.region('cards'), /These are the first 12\. Add a word if yours is missing\./); await page.type('Another job', 'xyzzy'); assert.match(page.region('cards'), /No job has that in its name\. Try one word of it\./); await page.type('Another job', ''); assert.equal(page.rows('to tick').length, 8); await page.press(name.replace('Finished: ', '')); assert.deepEqual([page.went.tab, page.went.id], ['job', job.uuid]);
  const more = await reader({ game: 'playing' }); await more.press('What else it reads'); assert.match(more.region('cards'), /Contracts, History: the jobs you finished.*Your money and your CrimeStat come from the game by themselves/); await more.press('It does not read'); assert.match(more.region('cards'), /fully in view.*second ladder.*the lowest one for that rank/); await more.press('Choose another key'); assert.deepEqual(more.went, { screen: 'settings', tab: 'keys' });
  const off = await reader(); await off.press('What else it reads'); assert.match(off.region('cards'), /Any page of the mobiGlas: your money and your CrimeStat/);
  const you = await open('progress?tab=you', { who: 'new' }); for (const what of ['CrimeStat', 'Money', 'Ship', 'You play', 'Open to you', 'One step away', 'Blueprints I can get']) assert.ok(you.text.includes(what), what);
});
test('each state of Read my ranks has its own answer', { skip }, async () => {
  const off = await reader(); assert.match(off.big, /^Open Rep in the game/); const never = await reader({ who: 'new' }); assert.match(never.region('left'), /No rank is known yet Connect the game, and money and CrimeStat fill in by themselves\. Ranks still need this key\. Connect to the game/); await never.press('Connect to the game'); assert.deepEqual(never.went, { screen: 'settings', tab: 'game' });
  const status = async () => ({ state: 'watching', message: '', on: true, keys: { window: true, hover: true, scan: false, page: false }, seen: [] }); const shut = await reader({ game: 'playing', answers: () => ({ hoverStatus: status }) }); assert.equal(shut.big, 'Choose a key for reading first Another program uses Ctrl + Alt + R.'); assert.equal(shut.main, 'Choose a key'); assert.ok(shut.presses.includes('Read my screen now')); await shut.press('Choose a key'); assert.deepEqual(shut.went, { screen: 'settings', tab: 'keys' });
  const FOX = 'Foxwell Enforcement|FactionReputation'; const moved = await reader({ game: 'playing', own: true, answers: (api) => ({ you: async () => { const all = await api().you(); return { ...all, ranks: { ...all.ranks, old: true, moved: [{ id: FOX, name: 'Foxwell Enforcement', was: 'Contractor' }] } }; } }) });
  assert.match(moved.region('head'), /5\.0 changed the ranks of Foxwell Enforcement\. Are you still Contractor\? Yes Choose Not now$/); assert.match(moved.region('left'), /That was a while ago\. Read them again if you have done a lot of jobs since\./); await moved.press('Yes'); assert.equal(moved.calls('setRep').at(-1)[0], FOX);
  const asked = await reader({ game: 'playing', at: `${READ}&first=${HUNT}` }); assert.match(asked.region('cards'), /2 Pick Headhunters on the left.*Read these first, they settle the most jobs Headhunters 31 Citizens For Prosperity 39/);
  for (const lists of ['coming', 'lost']) assert.equal((await open(READ, { who: 'new', lists })).waits, true); assert.match((await reader({ lists: 'down' })).big, /^Open Rep in the game/);
});
test('Read my ranks stays under 200 words for every player', { skip }, async () => {
  const fits = (page, o, when) => assert.ok(page.count + (o.who ? 38 : o.guided ? 36 : FRAME) < 200, `${JSON.stringify(o)} ${when}: ${page.count}`); const [playing, fresh] = [{ game: 'playing' }, { who: 'new' }];
  for (const o of [{}, { game: 'rough' }, { game: 'playing', guided: true }, { who: 'new', guided: true }, fresh, playing]) { const page = await reader(o); fits(page, o, 'tall'); for (const form of ['wide', 'narrow']) { await page.turn(form); fits(page, o, form); } }
  const views = await reader(playing); for (const view of ['Set ranks by hand', 'Jobs you have finished', 'What else it reads', 'It does not read']) { await views.press(view); fits(views, playing, view); }
  for (const o of [playing, fresh]) { const page = await reader({ ...o, own: true, screen: [rank(CFP), rank(HUNT)] }); if (o.who) { await page.press('I have some, read them'); fits(page, o, 'who has some'); } await page.read(); fits(page, o, 'after a reading'); await page.read(); fits(page, o, 'after two'); await page.turn('narrow'); fits(page, o, 'after two, narrow'); }
});
test('the list to tick begins with what settles most, and a search says the same number', { skip }, async () => {
  const page = await reader({ game: 'playing' }); await page.press('Jobs you have finished'); const rows = page.rows('to tick'); const most = rows.map((x) => +/(\d+)$/.exec(x)[1]); assert.deepEqual(most, [...most].sort((a, b) => b - a)); assert.match(rows[0], /^Wikelo Arrive to System.*75$/);
  await page.type('Another job', 'Wikelo Arrive'); assert.match(page.rows('found').find((x) => x.startsWith('Wikelo Arrive to System')), /75$/);
});
test('money and a CrimeStat that were read promise nothing about jobs', { skip }, async () => {
  const page = await reader({ own: true, screen: [{ page: 'home', money: 5000 }, { page: 'home', crime: 2 }] }); await page.read(); assert.match(page.big, /read/); assert.doesNotMatch(page.big, /settled|open to you/); await page.read(); assert.match(page.big, /Some jobs are closed to you as long as you have it\.$/);
});
test('every step of every way has its own drawing', async () => {
  const { sketches } = await import('../src/ui/pages/shared-earn.mjs'); const { sketch } = await import('../src/ui/pages/shared-guide.mjs'); const { DOINGS, THINGS } = await import('../src/ui/parts/index.mjs'); const { ways } = require('../src/data/coach/money.json');
  for (const w of ways) { const all = sketches(w); assert.equal(all.length, w.steps.length, w.id); for (const x of all) { if (x.keys) assert.ok(w.steps[all.indexOf(x)].includes(x.keys), `${w.id}: ${x.keys}`); else assert.ok(x === 'crate' || DOINGS.includes(x) || THINGS.includes(x), `${w.id}: ${x}`); } }
  assert.deepEqual(sketches({ id: ways[0].id, steps: ways[0].steps.slice(1) }), [], 'a step more or less, and none stands beside the wrong one'); assert.equal(typeof sketch, 'function');
});
