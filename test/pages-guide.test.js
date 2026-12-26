'use strict';
if (process.versions.electron) return inWindow(process.argv.at(-1));
// Guide me in the new window: the step, the whole path, the plan and the answers. The names are those of the plan (first.md, chapter 5.10); what has none there says what must hold.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { document } = require('./dom.cjs');
const { spawn } = require('node:child_process');
const { DATA, open, skip, words } = require('./page.cjs');

const file = (name) => path.join(__dirname, '..', 'src', 'ui', name); const ui = (name) => import(pathToFileURL(file(name)));
const FRAME = { tall: 38, wide: 38, narrow: 17 }; // so many words the frame shows around a page with Guide me on, one more while the game is not connected
const sample = { game: 'playing', guided: true }; const fresh = { who: 'new', guided: true };
const DONE = "Done, what's next?"; const SEATED = '"Climb in and take the pilot seat" is done, and the 3 steps before it.';
const count = (text) => text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length; const times = (text, part) => text.split(part).length - 1;
const bare = (text) => text.replace(/\s*\+\s*/g, '+').replace(/[^\p{L}\p{N}+]/gu, '').toLowerCase(); // keys stand as caps of their own, and some sentences go on in small letters
const flat = (api) => api.coachPath().flatMap((part) => part.steps);
const finish = (api) => { for (const { id } of flat(api)) api.coachStep(id, 'done'); };
/** Nothing that isn't there stands on a page as a word, and it can be read at one look: 200 words in one column, 250 in two. opened: so many of its words were unfolded on purpose. */
const sane = (text, form = 'tall', name = '', opened = 0) => { assert.doesNotMatch(text, /\b(undefined|null|NaN|Infinity)\b|\[object/, name); const n = count(text) + FRAME[form] - opened; assert.ok(n <= (form === 'narrow' ? 199 : 250), `${name} ${form}: ${n} words in view`); };
/** Presses a part of the path: its button also says to the ear how much of it is done. */
const openPart = (page, name) => page.press(page.presses.find((p) => p.startsWith(`${name}, `) || p.startsWith(`${name} left out, `)));
/** Draws the open page again, for another step, answer or form, without opening it anew: quick enough for all 50 steps. kept: what is open or picked on it. */
async function drawer(page) {
  const [{ drawn }, { here }] = [await ui('frame/page.mjs'), await ui('frame/nav.mjs')];
  return async (form = 'tall', { params = page.view.params, kept = {} } = {}) => {
    const view = { ...page.view, form, params }; const data = structuredClone(await page.module.load(view)); const { el } = drawn(page.module, view, data, { memory: new Map(Object.entries(kept)), hung: here().seat, again() {} }); document.body.append(el);
    try { return { data, text: words(el), big: words(el.querySelector('h1')), head: words(el.querySelector('.r-head')), left: words(el.querySelector('.r-left')), steps: words(el.querySelector('.way-of')), drawn: el.querySelectorAll('.way-of .drawing').length, mains: el.querySelectorAll('.main').filter((b) => b.checkVisibility()).map((b) => words(b)), fields: el.querySelectorAll('input, textarea, select').length, dots: el.querySelectorAll('.term').map((b) => words(b)) }; } finally { el.remove(); }
  };
}

// --- The step ---
test('the page of a step begins with the step and its first action, in the small window too', { skip, timeout: 170000 }, async (t) => {
  const file = (() => { try { const at = require('electron'); return fs.existsSync(at) ? at : null; } catch { return null; } })(); const dir = require('./temp.cjs')(); t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 }); } catch { /* Windows still holds a file; its own clean-up takes the rest */ } });
  if (!file) return t.skip('Electron is not installed'); const out = await new Promise((done) => { const env = { ...process.env, HELPER_SAMPLE: DATA }; delete env.ELECTRON_RUN_AS_NODE; const child = spawn(file, [__filename, dir], { env, windowsHide: true, timeout: 160000 }); let text = ''; child.stdout.on('data', (d) => { text += d; }); child.on('error', () => done('')); child.on('close', () => done(text)); });
  if (!out.trim()) return t.skip('Electron could not start here'); const [, json] = /^RESULTS (.*)$/m.exec(out) ?? []; assert.ok(json, out.trim()); const steps = JSON.parse(json); assert.equal(steps.length, 50);
  for (const s of steps) { assert.ok(s.main[0] > 0 && s.main[1] <= 620 && s.scrolled[1] <= 620, `${s.id}: the main button is in view, also after one has scrolled`); assert.ok(s.first[0] > 0 && s.first[1] <= s.floor, `${s.id}: its first stop ends at ${s.first[1]}, the bar begins at ${s.floor}`); if (!s.from) assert.ok(s.second[0] + 26 <= s.floor, `${s.id}: its second action begins at ${s.second[0]}`); }
});
test('every step has its name, its reason and one main button before its actions', { skip }, async () => {
  const page = await open('guide', { ...sample, form: 'narrow' }); const draw = await drawer(page); const { api } = page; assert.equal(flat(api).length, 50);
  for (const { id, title } of flat(api)) {
    api.coachJump(id); const { data: { step }, text, big, mains } = await draw('narrow'); assert.ok(big.startsWith(title), id); assert.deepEqual(mains, [DONE], id);
    const at = (words) => bare(text).indexOf(bare(words)); assert.ok(at(title) < at(step.way ?? step.how[0]), id); assert.ok(at(step.why) < at(step.way ?? step.how[0]) || step.why.length > 78 || step.ways || step.id === 'choose-home', `${id}: its reason stands under its name`);
  }
});
test('a step never hides an action, and stays under 250 words, in one column under 200', { skip }, async () => {
  const page = await open('guide', sample); const draw = await drawer(page); const { api } = page; const { homes } = api.coach(); assert.equal(homes.length, 12); let ways = 0;
  for (const form of ['tall', 'wide', 'narrow']) {
    await page.turn(form);
    for (const { id } of flat(api)) {
      api.coachJump(id); const places = api.coach().step.ways && form !== 'narrow' ? [null, ...homes] : ['Area 18'];
      for (const home of places) {
        api.coachSet({ home }); const { data: { step, fixes }, text, mains } = await draw(form); const name = `${id} from ${home}`; sane(text, form, name); assert.deepEqual(mains, [DONE], name); if (step.way) ways++;
        for (const line of [...step.how, step.done, step.way].filter(Boolean)) assert.ok(bare(text).includes(bare(line)), `${name}, ${form}: ${line}`); assert.ok(fixes.length > 0, `${id} has a fix`);
      }
    }
  }
  assert.ok(ways > 60, `${ways} directions looked at`);
});
test('what gives way to the actions waits under "Good to know", the reason and what comes next never do in two columns', { skip }, async () => {
  const page = await open('guide', { ...sample, form: 'narrow', before: (api) => api.coachJump('try-mining') }); const { step } = page.data; assert.ok(!page.text.includes(step.why)); await page.press('Good to know');
  const open_ = page.part('Good to know'); for (const words of [step.why, step.tip]) assert.ok(bare(open_).includes(bare(words)), words); assert.match(open_, /Where this is from/); assert.doesNotMatch(open_, /undefined|null/); const { sources } = page.api.coach().step; await page.press(sources[0].title); assert.deepEqual(page.opened, [sources[0].url]);
  const { api } = page; const draw = await drawer(page);
  for (const form of ['tall', 'wide']) { await page.turn(form); for (const { id } of flat(api)) for (const home of [null, 'Area 18']) for (const stuck of home === 'Area 18' ? [false, true] : [false]) { api.coachJump(id); api.coachSet({ home }); const { data, text, head, left } = await draw(form, { kept: { [`stuck ${id}`]: stuck } }); const name = `${id} from ${home}, ${form}${stuck ? ', stuck' : ''}`; assert.ok(bare(head).includes(bare(data.step.why)), name); assert.ok(left.startsWith(`${DONE} Skip this I'm stuck About `), `${name}: ${left}`); assert.match(left, /you are here/, name); if (data.next) assert.ok(left.includes(`Next: ${data.next}`), name); assert.ok(!head.includes(' is done'), name); } }
});
test('a step can be taken back however it was ticked off', { skip }, async () => {
  const at = (page) => page.api.coach().step.id; const stands = (page, words) => { assert.match(page.region('cards'), new RegExp(`^${words} Undo `)); assert.doesNotMatch(page.region('head'), /Undo/); };
  let page = await open('guide', { ...sample, before: (api) => api.coachJump('land') }); await page.press(DONE); await page.news('book'); assert.equal(page.big.startsWith('Refuel and repair after landing'), true); stands(page, '"Ask to land and touch down" is done\\.'); await page.press('Undo'); await page.news('book'); assert.equal(at(page), 'land'); assert.match(page.big, /^Ask to land and touch down/); assert.doesNotMatch(page.region('cards'), /Undo/);
  await page.press('Skip this'); await page.news('book'); stands(page, '"Ask to land and touch down" was skipped\\.'); await page.press('Undo'); await page.news('book'); assert.equal(at(page), 'land');
  page.api.stepDone(); await page.news('book'); assert.equal(at(page), 'refuel-repair', 'the key over the game'); stands(page, '"Ask to land and touch down" is done\\.'); await page.press('Undo'); await page.news('book'); assert.equal(at(page), 'land');
  await page.turn('narrow'); await page.press(DONE); await page.news('book'); assert.doesNotMatch(page.text, /is done/); await page.press('Undo the last step'); await page.news('book'); assert.equal(at(page), 'land', 'in the small window the line about it stands only on the button');
});
test('sitting in the pilot seat ticks off the way there, and says so once', { skip }, async (t) => {
  const { s, ticked, play } = await played(t); const seen = () => ticked.map((steps) => steps.join(' ')); const flies = { model: 'DRAK_Cutlass_Black', name: 'Cutlass Black', type: 'ship', fuel: 0.9, jumpFuel: 0.9, travel: null };
  const ground = { motion: 'seat', role: 'pilot', vehicle: { ...flies, landed: true } }; s.api.coachSet({ on: true, asked: true, level: 'new', home: 'Area 18' }); s.api.coachJump('walk-to-hangars'); play(3); assert.deepEqual(seen(), []);
  play(1, ground); assert.deepEqual(seen(), ['walk-to-hangars call-ship find-hangar board-ship']); const page = await open('guide', { ...fresh, answers: s.api }); assert.match(page.big, /^Start up and leave the hangar/); assert.ok(page.region('cards').startsWith(`${SEATED} Not yet`)); assert.equal(times(page.ear, 'Climb in and take the pilot seat'), 1); assert.match(page.text, /Ticks itself off when you take off\./);
  play(6, ground); assert.equal(ticked.length, 1); const next = async (what, large) => { play(6, what); await page.news('book'); assert.ok(page.big.startsWith(large), page.big); return page.region('cards'); };
  assert.match(await next({ ...ground, vehicle: { ...flies, landed: false } }, 'Climb away from the city'), /^"Start up and leave the hangar" is done\. Not yet/); assert.match(page.text, /Ticks itself off after your first jump\./);
  assert.match(await next({ ...ground, vehicle: { ...flies, landed: false, travel: { state: 'traveling', to: null, seconds: 60 } } }, 'Practice steering and braking'), /^"Jump to the nearest station" is done, and the step before it\. Not yet/);
  assert.match(await next(ground, 'Practice steering and braking'), /^"Ask to land and touch down" is done\. Not yet/); assert.deepEqual(seen().slice(1), ['take-off', 'climb-away first-jump', 'land']);
  await page.press('Not yet'); await page.news('book'); assert.match(page.big, /^Practice steering and braking/, 'it stands where it stood when that happened'); assert.doesNotMatch(page.region('cards'), /is done/); assert.equal(flat(s.api).find((x) => x.id === 'land').state, 'open');
});
test('one press takes back all that one moment ticked off', { skip }, async (t) => {
  const { s, ticked, play } = await played(t); const states = () => flat(s.api).filter((x) => ticked[0].includes(x.id)).map((x) => x.state); s.api.coachSet({ on: true, asked: true, level: 'new', home: 'Area 18' }); s.api.coachJump('call-ship'); play(3); // one step into the way there: what the seat proves counts from its first step on
  play(1, { motion: 'seat', role: 'pilot', vehicle: { model: 'DRAK_Cutlass_Black', name: 'Cutlass Black', type: 'ship', fuel: 0.9, jumpFuel: 0.9, travel: null, landed: true } }); assert.deepEqual(ticked, [['walk-to-hangars', 'call-ship', 'find-hangar', 'board-ship']]);
  const page = await open('guide', { ...fresh, answers: s.api }); assert.ok(page.region('cards').startsWith(`${SEATED} Not yet`)); await page.turn('narrow'); assert.ok(page.presses.includes('Not yet'), 'nobody pressed anything, so there is no step of theirs to undo'); await page.press('Not yet'); await page.news('book'); await page.turn('tall');
  assert.match(page.big, /^Call your ship/); assert.doesNotMatch(page.region('cards'), /is done/); assert.deepEqual(states(), ['open', 'now', 'open', 'open']);
});
test('a step says what ticks it off only where the game does, and only while it is connected', { skip }, async () => {
  const { SIGNS } = require('../src/data/coach'); const says = { seat: 'when you sit down in your ship', takeoff: 'when you take off', jump: 'after your first jump', landed: 'when you land' }; const all = Object.entries(SIGNS).flatMap(([sign, ids]) => ids.map((id) => [id, says[sign]])); assert.equal(all.length, 8);
  const page = await open('guide', sample); const draw = await drawer(page); const { api } = page; const good = (id) => ({ kept: { [`fold good ${id}`]: true } });
  for (const { id } of flat(api)) { api.coachJump(id); const { text } = await draw('tall', good(id)); const told = /Ticks itself off ([^.]+)\./.exec(text)?.[1] ?? null; assert.equal(told, Object.fromEntries(all)[id] ?? null, id); }
  const off = await open('guide', { guided: true }); assert.doesNotMatch(off.text, /Ticks itself off/); assert.match(off.text, /About 8 min /);
});
test('a skipped step stays away, a step that was jumped over comes at the end', { skip }, async () => {
  const page = await open('guide', sample); page.follows = true; const next = async (label) => { await page.press(label); await page.news('book'); }; await next('Skip this'); assert.match(page.region('cards'), /^"Start up and leave the hangar" was skipped\. Undo /); assert.match(page.big, /^Climb away from the city/);
  await page.press('Whole path'); assert.match(page.region('right'), /Start up and leave the hangar skipped 8 min 15 Climb away|Start up and leave the hangar skipped 8 min Climb away from the city you are here/); await openPart(page, 'Choose your trade'); await openPart(page, 'Set your own next goal'); await page.news('book'); assert.equal(page.said, 'You are at "Set your own next goal" now.'); assert.equal(page.note.button.words, 'Go back');
  await page.press('Go on with my step'); assert.match(page.big, /^Set your own next goal/); await next(DONE); assert.match(page.big, /^Set your graphics before you play/); const seen = [];
  for (let i = 0; page.main === DONE && i < 60; i++) { seen.push(page.data.step.id); await next(DONE); } assert.equal(new Set(seen).size, 44); assert.equal(seen.length, 44); assert.ok(!seen.includes('take-off')); assert.ok(seen.includes('climb-away')); assert.match(page.big, /^49 of 50 steps done\. From here on you get advice\./);
});
test('being stuck gives the tip and the fixes in place', { skip }, async () => {
  const page = await open('guide', sample); await page.press("I'm stuck"); const tip = 'If nobody answers, press F11, open Friends, pick the spaceport at the top and ask again; if the ship won\'t move, press I, which switches the engines on.'; assert.ok(page.text.includes(tip)); sane(page.text, 'tall', '', 60);
  const fixes = page.rows('fixes'); assert.equal(fixes[0], "The hangar doors won't open"); assert.ok(fixes.includes('How do I take off?') && fixes.length <= 3); const helps = new Map((await page.api.coachHelp({})).rows.map((r) => [r.id, r])); assert.ok(page.text.indexOf(tip) < page.text.indexOf('1 Press Right Alt')); assert.match(page.big, /The hangar doors only open after you ask for permission\.$/); assert.ok(page.presses.includes('Read it aloud'));
  await page.press('Good to know'); assert.equal(times(page.text, tip), 1);
  await page.press("The hangar doors won't open"); assert.deepEqual(page.went, { screen: 'help', tab: 'answer', id: 'hangar-doors-wont-open' }); await page.back(); assert.ok(page.text.includes(tip), 'it is still open after Back');
  await page.press('All fixes'); assert.deepEqual(page.went, { screen: 'help' }); await page.back(); await page.press("I'm stuck"); assert.ok(!page.text.split('Good to know')[0].includes(tip));
  const draw = await drawer(page); for (const form of ['tall', 'wide', 'narrow']) { await page.turn(form); for (const { id } of flat(page.api)) { page.api.coachJump(id); const { text, data } = await draw(form, { kept: { [`stuck ${id}`]: true } }); const names = data.fixes.map((f) => f.name); sane(text, form, `stuck at ${id}`, count([data.step.tip, ...names, 'All fixes'].join(' '))); assert.ok(bare(text).includes(bare(data.step.tip)), id); assert.ok(names.length > 0 && names.length <= 3, id); for (const f of data.fixes) { assert.ok(text.includes(f.name), f.name); assert.equal(helps.get(f.id)?.title, f.name, `${id}: ${f.id} is in Help`); } } }
  const none = await open('guide', { ...sample, answers: { coach: () => { const c = page.api.coach(); return { ...c, step: { ...c.step, fixes: [] } }; } } }); await none.press("I'm stuck"); assert.match(none.text, /No fix is written for this step\. All fixes/);
});
test('each question is asked where its answer is needed', { skip }, async () => {
  const asked = ['How well do you know the game?', 'Which ship do you fly?', 'How much money do you have?', 'How long do you usually play?', 'Alone or with friends?', 'What sounds fun?', 'How much danger is okay?']; const answers = await open('guide?tab=answers', fresh); for (const q of [...asked, 'Where do you start from?']) assert.ok(answers.text.includes(q), q);
  const page = await open('guide', { ...fresh, before: (api) => api.coachSet({ level: 'new' }) }); const draw = await drawer(page); const { api } = page; const homes = [];
  for (const { id } of flat(api)) { api.coachJump(id); const { text, fields } = await draw(); assert.equal(fields, 0, id); for (const q of asked) assert.ok(!text.includes(q), `${id}: ${q}`); if (/Where (?:do you start from|are you now)\?/.test(text)) homes.push(id); assert.equal(/Where are you now\?/.test(text), !!api.coach().step.ways && id !== 'choose-home', id); }
  assert.ok(homes.includes('choose-home') && homes.includes('walk-to-hangars'), homes.join(' ')); const plan = await open('guide?tab=plan', fresh); assert.match(plan.text, /How long do you have\? Half an hour An hour Two hours Longer/);
});
test('where one starts from is asked and changed right in the step', { skip }, async () => {
  const page = await open('guide', { ...fresh, before: (api) => { api.coachSet({ level: 'new' }); api.coachJump('walk-to-hangars'); } }); assert.match(page.text, /Where are you now\? Area 18 Lorville New Babbage/); await page.press('Lorville'); await page.news('book'); assert.deepEqual(page.calls('coachSet'), [[{ home: 'Lorville' }]]);
  const { way } = page.api.coach().step; assert.match(page.text, /From Lorville /); assert.ok(bare(page.text).includes(bare(way))); assert.doesNotMatch(page.text, /Where are you now\?/); await page.press('Where are you now?: Lorville'); assert.match(page.small, /^Where are you now\? Area 18 Lorville/); await page.press('Orison'); await page.news('book'); assert.match(page.text, /From Orison Turn right to the elevators/);
  const none = (id) => open('guide', { ...sample, before: (api) => api.coachJump(id), answers: { coach: () => { const c = page.api.coach(); return { ...c, step: { ...c.step, id, way: null }, me: { ...c.me, home: 'Levski' } }; } } });
  assert.match((await none('walk-to-hangars')).text, /There are no directions from Levski yet\. Follow the signs to the spaceport\./); const other = await none('climb-away'); assert.match(other.text, /There are no directions from Levski yet\. /); assert.doesNotMatch(other.text, /yet\. Follow the signs/);
});
test('a word of the game explains itself where one meets it first', { skip }, async () => {
  const page = await open('guide', { ...sample, before: (api) => api.coachJump('first-jump') }); await page.press('NAV'); assert.match(page.small, /^NAV and SCM \S+ \S+ \S+/); const draw = await drawer(page); const { api } = page; let n = 0;
  for (const { id } of flat(api)) { api.coachJump(id); const { dots, data } = await draw(); assert.equal(new Set(dots).size, dots.length, `${id}: ${dots}`); assert.ok(dots.length <= data.words.length && data.words.length <= 4, id); n += dots.length; } assert.ok(n > 50, `${n} words`);
  const { dotted, explained } = await ui('pages/shared-guide.mjs'); const { rows } = await api.coachHelp({ part: 'word' }); const met = (text) => [dotted(text, new Set(explained({ title: '', why: text, how: [], done: '' }, rows)))].flat().filter((x) => typeof x !== 'string').map((b) => words(b));
  assert.deepEqual(met('Buy a Pyro RYT Multi-Tool and a TruHold Tractor Beam Attachment.'), []); assert.deepEqual(met('Look for ENTRY LVL. COURIER NEEDED IN STANTON.'), []); assert.deepEqual(met('Open Wallet, then take the loaner MISC Fortune.'), ['Wallet', 'loaner']); // no part of a name
});
test('every picture of a step is there, and every drawing belongs to an action', { skip }, async () => {
  const [{ partScene, sceneOf, sketches }, { DOINGS, SCENES, THINGS }] = [await ui('pages/shared-guide.mjs'), await ui('parts/index.mjs')]; const page = await open('guide', sample); const { api } = page; const { homes, stages } = api.coach(); const all = flat(api); const none = [];
  for (const { id } of all) {
    api.coachJump(id); const { how, keys } = api.coach().step; for (const home of [null, ...homes]) assert.ok(SCENES.includes(sceneOf(id, home)), `${id} ${home}: ${sceneOf(id, home)}`); const drawn = sketches({ id, how }); if (!drawn.length) { none.push(id); continue; } assert.equal(drawn.length, how.length);
    drawn.forEach((x, i) => { if (!x.keys) return assert.ok(DOINGS.includes(x) || THINGS.includes(x), `${id}: ${x}`); const said = `${how[i]} ${keys.map((k) => k.keys).join(' ')}`.toLowerCase(); for (const part of x.keys.split(/ (?:[/+] )?/)) assert.ok(said.includes(part.toLowerCase()), `${id} ${i + 1}: ${x.keys} is a key of this step`); });
  }
  assert.deepEqual(none, ['graphics', 'first-keys', 'find-a-guide', 'choose-home', 'tutorial', 'skip-for-now', 'next-goal'], 'a drawing for every action or for none'); assert.deepEqual(sketches({ id: 'land', how: ['Land.'] }), []); for (const { id } of stages) assert.ok(SCENES.includes(partScene(id)), id);
});
test('every page a step leads to has a name and is there', { skip }, async () => {
  const [{ leads }, { renew, seat }] = [await ui('pages/shared-guide.mjs'), await ui('frame/doors.mjs')]; const page = await open('guide', sample); const { api } = page; let n = 0;
  for (const { id } of flat(api)) { api.coachJump(id); const { go } = api.coach().step; if (!go) continue; n++; assert.notEqual(leads(go), 'Open the page', id); const [screen, params] = renew(go.screen, go.params); const { page: name } = seat(screen, params); assert.notEqual(name, 'home', id); assert.ok(fs.existsSync(file(`pages/${name}.mjs`)), `${id}: ${name}`); }
  assert.ok(n > 30, `${n} links`); await page.api.coachJump('take-off'); await page.again(); await page.press('All keys'); assert.deepEqual(page.went, { screen: 'help', tab: 'keys' });
});
test('a step is read aloud as it stands, and shown over the game', { skip }, async () => {
  const page = await open('guide', { ...sample, before: (api) => api.coachJump('walk-to-hangars') }); const { step } = page.data; await page.press('Good to know'); await page.press('Read it aloud'); assert.deepEqual(page.spoken.map(bare), [step.title, step.why, step.way, ...step.how, `It worked when: ${step.done}`].map(bare));
  const mute = await open('guide', sample); mute.view.canSpeak = () => false; await mute.press('Read it aloud'); assert.ok(!mute.spoken?.length); assert.equal(mute.said, 'Windows has no English voice to read with. You can add one in its settings, under Speech.');
  const over = await open('guide', { ...sample, before: () => {} }); await over.press('Show it over the game'); assert.deepEqual(over.calls('follow'), [[{ kind: 'path' }]]); assert.match(over.said, /borderless window mode/); await over.news('settings'); assert.ok(over.presses.includes('Shown over the game')); await over.press('Good to know'); assert.match(over.part('Good to know'), /While you play, Ctrl \+ Alt \+ N ticks it off and Ctrl \+ Alt \+ G hides it\./);
  await over.press('Shown over the game'); await over.news('settings'); assert.deepEqual(over.calls('setSettings').at(-1), [{ strip: false }]); assert.ok(over.presses.includes('Show it over the game'));
});
test('what one followed before waits, and one press leads back to it', { skip }, async () => {
  const page = await open('guide', { ...sample, before: () => {}, answers: { follow: () => ({ waits: { kind: 'goal', id: 'worm', title: 'Kill the worm' } }) } }); await page.press('Show it over the game'); assert.equal(page.said, '"Kill the worm" waits.'); assert.equal(page.note.button.words, 'Go back to it'); await page.note.button.go(); assert.deepEqual(page.calls('follow').at(-1), [{ kind: 'goal', id: 'worm' }]);
});
test('the voice stops when its step is gone', { skip }, async () => {
  for (const [name, gone] of Object.entries({ done: (page) => page.press(DONE), skipped: (page) => page.press('Skip this'), 'ticked off by the game': (page) => page.api.coachStep('take-off', 'done'), 'every step done': (page) => finish(page.api) })) {
    const page = await open('guide', { ...sample, before: () => {} }); page.view.speak = (texts) => { page.spoken = texts; return new Promise(() => {}); }; await page.press('Read it aloud'); assert.ok(page.presses.includes('Stop reading')); await page.press("I'm stuck"); await page.news('book'); assert.ok(page.spoken, 'the same step is read to its end');
    await gone(page); await page.news('book'); assert.doesNotMatch(page.big, /Start up and leave/, name); assert.equal(page.spoken, null, name); assert.ok(!page.presses.includes('Stop reading'), name);
  }
});
test('somebody new is asked one thing, and lands on the first step of that level', { skip }, async () => {
  for (const guided of [true, null]) { // null: nobody was ever asked whether the guide should be on
    const page = await open('guide', { who: 'new', guided, before: () => {} }); assert.equal(page.big, 'How well do you know the game? Your first step depends on it.'); assert.equal(page.main, null); sane(page.text); await page.press('I can fly and land'); await page.news('book');
    assert.deepEqual(page.calls('coachSet'), [[{ on: true, asked: true, level: 'flying' }]]); assert.equal(page.api.coach().step.n, 21); assert.match(page.big, /^Buy a multi-tool and tractor beam/); assert.equal(page.view.guided, true);
  }
  const page = await open('guide', { ...fresh, before: () => {} }); await page.press("I've just started"); assert.deepEqual(page.went, { screen: 'hello', as: 'new' }); for (const form of ['wide', 'narrow']) { const small = await open('guide', { ...fresh, form }); for (const { name } of small.api.coach().levels) assert.ok(small.text.includes(name), `${form}: ${name}`); }
  const silent = await open('guide', { who: 'new', before: () => {} }); await silent.press('Go on without an answer'); await silent.news('book'); assert.match(silent.big, /^Set your graphics before you play/); assert.equal(silent.api.coach().asked, true); assert.deepEqual(silent.calls('coachSet'), [[{ on: true, asked: true, passed: true }]]);
  const passed = await open('guide', { ...fresh, answers: { coach: () => { const c = page.api.coach(); return { ...c, on: true, me: { ...c.me, level: null, passed: true } }; } } }); assert.match(passed.big, /^Set your graphics before you play/, 'whoever passed the question over is not asked again');
});
test('all steps done gives advice, the next goal, and no step', { skip }, async () => {
  const page = await open('guide', { ...sample, before: finish }); const { advice, nextMilestone } = page.api.coach(); assert.equal(page.big, `All 50 steps done. From here on you get advice. ${advice[0].text} ${advice[0].why}`); assert.equal(advice[0].text, 'Pick wild plants for Rayari'); sane(page.text);
  assert.equal(nextMilestone.name, 'Your first 500,000 aUEC'); assert.match(page.text, /Your next goal Your first 500,000 aUEC 285,500 aUEC to go My goals/); for (const a of advice.slice(1)) assert.ok(page.text.includes(a.text), a.text); await page.press('Show me how'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'ways', way: advice[0].way });
  await page.back(); await page.press('See what pays'); assert.deepEqual(page.went, { screen: 'jobs', tab: 'ways' }); for (const form of ['wide', 'narrow']) { await page.turn(form); sane(page.text, form); } const path_ = await open('guide?tab=path', { ...sample, before: finish }); assert.equal(path_.big, 'All 50 steps are done From here on you get advice.'); assert.equal(path_.main, 'Show me the advice');
});

// --- With and without the switch ---
test('with the switch off nothing speaks of steps', { skip }, async () => {
  const page = await open('guide', { game: 'playing' }); assert.equal(page.big, 'Guide me is off It shows nothing anywhere until you turn it on again. What you ticked off and typed in is kept.'); assert.equal(page.main, 'Turn it on'); assert.doesNotMatch(page.region('head'), /\bsteps?\b/i); const next = flat(page.api).slice(0, 3); assert.match(page.region('cards'), new RegExp(next.map((s, i) => `${s.title} .*Step ${i + 1} of 50 About ${s.minutes} min`).join(' '))); for (const form of ['wide', 'narrow', 'tall']) { await page.turn(form); sane(page.text, form); }
  await page.press('Turn it on'); assert.deepEqual(page.calls('coachSet'), [[{ on: true, asked: true }]]); await page.news('book'); assert.equal(page.main, null); assert.match(page.big, /^How well do you know the game\?/);
  for (const tab of ['path', 'plan', 'answers']) { const other = await open(`guide?tab=${tab}`, { game: 'playing' }); assert.equal(other.main, 'Turn it on', tab); sane(other.text, 'tall', tab); }
});
test('the switch changes the main button of these three pages, and nothing else', { skip }, async () => {
  for (const tab of ['path', 'plan', 'answers']) {
    const page = await open(`guide?tab=${tab}`, { ...sample, before: () => {} }); const [on, was, tabs] = [page.text, page.main, page.tabs]; page.api.coachSet({ on: false }); await page.again(); assert.equal(page.main, 'Turn it on', tab); assert.deepEqual(page.tabs, tabs);
    if (tab !== 'plan') assert.equal(page.text, on.replace(was, 'Turn it on'), tab); // the plan has the steps only while the guide is on
  }
});
test('without its texts the guide says where help is', { skip }, async () => {
  const coach = () => ({ on: true, asked: true, of: 0, done: 0, stages: [], step: null, then: [], me: { likes: [] }, levels: [], homes: [], kinds: [], advice: [], reached: [] }); const answers = { coach, coachPath: () => [], coachPlan: () => ({ minutes: 60, items: [], spare: 60 }) };
  for (const address of ['guide', 'guide?tab=path', 'guide?tab=plan', 'guide?tab=answers']) { const page = await open(address, { ...sample, answers }); assert.match(page.big, /^The steps are missing They belong to the helper/, address); assert.equal(page.main, 'Open Guides'); await page.press('Open Guides'); assert.deepEqual(page.went, { screen: 'help', tab: 'guides' }); }
});

test('a step, the plan and the advice lead to the pages of this window by their own names', { skip }, async () => {
  const { leadsTo } = await ui('pages/shared-guide.mjs'); const { renew } = await ui('frame/doors.mjs'); const page = await open('guide', sample); const { api } = page; let seen = 0;
  const goes = flat(api).map(({ id }) => { api.coachJump(id); return api.coach().step.go; }).filter(Boolean); goes.push(...api.coach().advice.map((a) => a.go), { screen: 'mining', params: { id: 'gold' } }, { screen: 'missions', params: { id: 'x' } }, { screen: 'search', params: { id: 'x' } });
  const same = ([screen, params]) => [screen, Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined).sort())];
  for (const go of goes) { const to = leadsTo(go); assert.deepEqual(same(renew(...to)), same(to), `${JSON.stringify(go)} is an address of today`); assert.deepEqual(same(to), same(renew(go.screen, go.params)), JSON.stringify(go)); seen++; } assert.ok(seen > 25);
  assert.deepEqual(leadsTo({ screen: 'coach', params: { tab: 'money', id: 'roc-mining' } }, 'mining'), ['mine', { tab: 'start', way: 'roc-mining' }]);
});

// --- The whole path ---
test('the whole path says where one is, and every part shows its steps', { skip }, async () => {
  const page = await open('guide?tab=path', sample); assert.equal(page.big, 'You are at step 14 of 50, in part 4 of 8 7 steps to go in this part.'); assert.equal(page.main, 'Go on with my step'); const { stages, reached, nextMilestone } = page.api.coach(); const parts = page.api.coachPath(); const draw = await drawer(page);
  assert.match(page.region('right'), /^Fly and land 50 min Take off, jump to a station, land there and put your ship away\. Start up and leave the hangar you are here 8 min 15 Climb away from the city 6 min/); assert.match(page.region('right'), /Reached so far Your first 100,000 aUEC Finished "Reach your ship" Next: 500,000 aUEC 285,500 to go All 3/); assert.match(page.region('left'), /Get ready and practice left out .*Pick a home and wake up left out .*Reach your ship (?!left)/); assert.equal(times(page.region('left'), 'left out'), 2); assert.equal(nextMilestone.left, '285,500 aUEC'); for (const r of reached.slice(-2)) assert.ok(page.text.includes(r.name), r.name);
  await page.press('All 3'); assert.match(page.small, /^Reached so far Your first 100,000 aUEC (just now|\d+ min ago) Finished "Reach your ship" .+ Your first higher rank \d+ h ago Next: 500,000 aUEC 285,500 to go$/); assert.equal(reached.length, 3);
  for (const [i, p] of parts.entries()) {
    const { text } = await draw('tall', { params: { ...page.view.params, stage: p.id } }); for (const s of p.steps) assert.ok(text.includes(s.title), s.title); assert.ok(text.includes(`${stages[i].done} of ${stages[i].of}`), p.id); assert.equal((text.match(/\d+ of \d+/g) ?? []).length, 3, 'only the open part has its count in words'); // the other two are in the answer
    const left = p.steps.filter((s) => ['now', 'open'].includes(s.state)); if (!left.length) assert.ok(text.includes(`${p.name} Nothing left to do`), p.id);
  }
  await openPart(page, 'Reach your ship'); assert.equal(page.went.stage, 'reach-ship'); assert.match(page.region('right'), /Nothing left to do .* Walk from your bed to the spaceport done 12 min/); assert.equal(page.focus, 'Reach your ship, 4 of 4');
  await openPart(page, 'Fly and land'); await openPart(page, 'Start up and leave the hangar'); assert.deepEqual(page.went, { screen: 'guide' }); assert.deepEqual(page.calls('coachJump'), []);
});
test('no part of the path has more than 250 words around it, in one column 200', { skip }, async () => {
  const jumped = async (api) => { for (const id of ['take-off', 'land', 'try-mining', 'try-salvage']) api.coachStep(id, 'skip'); api.coachStep('climb-away', 'done'); api.coachJump('try-hauling'); };
  for (const [name, options] of Object.entries({ sample, new: fresh, off: { game: 'playing' }, settled: { ...fresh, before: (api) => api.coachSet({ level: 'settled' }) }, jumped: { ...sample, before: jumped }, finished: { ...sample, before: finish } })) {
    const page = await open('guide?tab=path', options); const draw = await drawer(page); for (const form of ['tall', 'wide', 'narrow']) { await page.turn(form); for (const { id } of page.api.coachPath()) { const { text, mains } = await draw(form, { params: { ...page.view.params, stage: id } }); sane(text, form, `${name}, ${id}`); assert.equal(mains.length, 1); } }
  }
  const page = await open('guide?tab=path', { ...sample, before: jumped }); await openPart(page, 'Fly and land'); assert.match(page.region('right'), /Start up and leave the hangar skipped 8 min Climb away from the city done 6 min/); const known = await open('guide?tab=path', { ...fresh, before: (api) => api.coachSet({ level: 'flying' }) }); await openPart(known, 'Reach your ship'); assert.match(known.region('right'), /Walk from your bed to the spaceport you know it 12 min/);
});
test('one can go to any step and back again', { skip }, async () => {
  const page = await open('guide?tab=path', { ...sample, before: () => {} }); await openPart(page, 'Refuel and repair after landing'); await page.news('book'); assert.equal(page.said, 'You are at "Refuel and repair after landing" now.'); assert.match(page.big, /^You are at step 19 of 50/); await page.note.button.go(); await page.news('book'); assert.match(page.big, /^You are at step 14 of 50/); assert.equal(page.said, 'You are at "Start up and leave the hangar" now.'); assert.equal(page.note.button, undefined);
});

// --- The plan ---
test('the plan holds what the service gives, piece by piece', { skip }, async () => {
  const LARGE = { 30: 'Half an hour is enough for 4 steps', 60: 'An hour is enough for 7 steps', 120: 'Two hours are enough for 10 steps', 240: 'Four hours are enough for 18 steps' };
  for (const [minutes, large] of Object.entries(LARGE)) {
    const page = await open(`guide?tab=plan&minutes=${minutes}`, sample); const plan = page.api.coachPlan(Number(minutes)); assert.equal(page.big, `${large} ${plan.spare ? `${plan.spare} min are left over.` : 'Nothing is left over.'}`); assert.equal(page.main, 'Start with the first'); sane(page.text);
    const more = plan.items.length - 8; if (more > 0) { assert.ok(!page.text.includes(plan.items[8].title)); await page.press(`Show ${more} more`); } let at = page.text.indexOf('now '); let starts = 0;
    for (const x of plan.items) { const i = page.text.indexOf(`${x.title} ${x.minutes} min`, at); assert.ok(i > at, x.title); at = i; assert.ok(page.presses.some((p) => p.startsWith(`${x.title}, ${x.minutes} min, starts ${starts ? 'in ' : 'now'}`)), x.title); starts += x.minutes; }
    const [also, ...others] = page.api.coach().advice; const rank = also.text.replace('One more job makes you ', ''); assert.ok(page.text.includes(rank)); assert.ok(rank === also.text || page.text.includes('One more job')); await page.press('2 more'); assert.equal(page.small, ['Also worth your time', ...others.map((a) => `${a.text} ${a.why}`)].join(' '));
  }
});
test('a time too short for the next step says so', { skip }, async () => {
  const page = await open('guide?tab=plan&minutes=30', { ...sample, before: (api) => api.coachJump('tutorial') }); assert.equal(page.big, 'Half an hour is too short for your next step "Take the tutorial when it is offered" needs about 40 min.'); assert.equal(page.main, 'Show me the step anyway'); assert.ok(!page.presses.some((p) => /starts now/.test(p))); assert.match(page.text, /Also worth your time/);
  await page.press('Show me the step anyway'); assert.deepEqual(page.went, { screen: 'guide' }); await page.back(); await page.press('Two hours'); await page.news('book'); assert.deepEqual(page.calls('coachSet'), [[{ minutes: 120 }]]); assert.match(page.big, /^Two hours are enough for \d+ steps/); assert.deepEqual(page.went, { screen: 'guide', tab: 'plan' });
  const done = await open('guide?tab=plan&minutes=10', { ...sample, before: finish }); assert.match(done.big, /^10 min is too short for what is open to you/); assert.equal(done.main, 'See what pays');
});
test('the plan stays under 250 words from every step and with every time', { skip }, async () => {
  const page = await open('guide?tab=plan', sample); const draw = await drawer(page); const { api } = page; for (const form of ['tall', 'wide']) { await page.turn(form); for (const { id } of flat(api)) { api.coachJump(id); for (const minutes of form === 'tall' ? [30, 60, 120, 240] : [240]) { const { text, mains } = await draw(form, { params: { ...page.view.params, minutes } }); sane(text, form, `${id}, ${minutes} min`); assert.equal(mains.length, 1); } } }
});
test('every piece of the plan opens what it is', { skip }, async () => {
  const page = await open('guide?tab=plan', { ...sample, before: () => {} }); await page.press('Climb away from the city'); await page.news('book'); assert.deepEqual(page.calls('coachJump'), [['climb-away']]); assert.deepEqual(page.went, { screen: 'guide' }); assert.equal(page.said, 'You are at "Climb away from the city" now.'); await page.note.button.go(); assert.equal(page.api.coach().step.id, 'take-off');
  const done = await open('guide?tab=plan&minutes=120', { ...sample, before: finish }); const { items } = done.api.coachPlan(120); const way = items.find((x) => x.way); assert.ok(way); await done.press(way.title); assert.deepEqual(done.went, { screen: 'jobs', tab: 'ways', way: way.way }); await done.back(); await done.press('See this rank'); assert.equal(done.went.screen, 'progress'); assert.equal(done.went.tab, 'rank');
  const digs = await open('guide?tab=plan&minutes=240', { ...sample, before: (api) => { finish(api); api.coachSet({ likes: ['mining'], risk: 3 }); } }); const dig = digs.api.coachPlan(240).items.find((x) => x.way === 'roc-mining'); assert.ok(dig); await digs.press(dig.title); assert.deepEqual(digs.went, { screen: 'mine', tab: 'start', way: 'roc-mining' }, 'what one digs stands under Mining');
  const off = await open('guide?tab=plan', { game: 'playing' }); assert.equal(off.big, 'An hour is enough for 4 things 5 min are left over.'); assert.ok(!off.presses.some((p) => p.startsWith('Set your graphics')), 'the steps are off, so none can be opened');
});

test('what can be done only once says so, and the pay says how old it is', { skip }, async () => {
  for (const form of ['tall', 'wide', 'narrow']) { const page = await open('guide?tab=plan', { ...sample, form }); const [also] = page.api.coach().advice; assert.match(also.why, /You can do it only once\./); assert.match(page.text, /You can do it only once\. (Reported by players on|From the game's files)/, form); }
  const done = await open('guide?tab=plan&minutes=120', { ...sample, before: finish }); for (const x of done.api.coachPlan(120).items) if (/only once/.test(x.why)) assert.ok(new RegExp(`${x.title}.{0,120}You can do it only once`).test(done.text), x.title);
});

// --- The answers ---
test('an answer counts at once, and pressing it again takes it back', { skip }, async () => {
  const page = await open('guide?tab=answers', { ...sample, before: () => {} }); assert.equal(page.big, 'Fitted to: just started, living in Area 18 4 questions open. Change it at any time. The guide goes along with it.'); assert.equal(page.main, 'Back to my step'); sane(page.text); assert.doesNotMatch(page.text, /Half an hour|As little as possible/, 'only the question one opens shows its answers');
  await page.press('How long do you usually play?'); await page.press('Two hours'); await page.news('book'); assert.match(page.text, /How long do you usually play\? Two hours Half an hour An hour Two hours Longer/); await page.press('Two hours'); await page.news('book'); assert.doesNotMatch(page.text, /play\? Two hours/); assert.doesNotMatch(page.text, /Not told/); assert.deepEqual(page.calls('coachSet'), [[{ minutes: 120 }], [{ minutes: null }]]);
  await page.press('What sounds fun?'); assert.doesNotMatch(page.text, /Two hours/, 'one question at a time'); for (const kind of ['Mining', 'Jobs on foot', 'Rescuing people']) { await page.press(kind); await page.news('book'); } assert.match(page.text, /What sounds fun\? Mining, Jobs on foot and 1 more/); assert.equal(page.api.coach().me.likes.length, 3); await page.press('Back to my step'); assert.deepEqual(page.went, { screen: 'guide' });
});
test('the answers are word for word those of the program', { skip }, async () => {
  const page = await open('guide?tab=answers', { ...sample, game: 'off' }); const { homes, kinds, levels } = page.api.coach(); const shows = async (question, answers) => { await page.press(question); const all = page.part(question); for (const a of answers) assert.ok(all.includes(a), `${question} ${a}`); };
  assert.deepEqual(levels.map((l) => l.name), ["I've just started", 'I can fly and land', "I've done some jobs", 'I know my way around']); await shows('How well do you know the game?', levels.map((l) => l.name)); await shows('Where do you start from?', homes); await shows('How long do you usually play?', ['Half an hour', 'An hour', 'Two hours', 'Longer']); await shows('Alone or with friends?', ['Alone', 'With friends', 'Both']);
  await shows('What sounds fun?', kinds.map((k) => k.name)); assert.equal(kinds.length, 9); await shows('How much danger is okay?', ['As long as this is open, safer work comes first.', 'As little as possible', 'A little', 'Some', 'A lot', 'Any']);
});
test('what the game tells is never typed', { skip }, async () => {
  for (const form of ['tall', 'wide', 'narrow']) { const page = await open('guide?tab=answers', { ...sample, form }); assert.match(page.text, /The game tells it Which ship do you fly\? Cutlass Black How much money do you have\? 214,500 aUEC/, form); assert.ok(!page.presses.some((p) => /Which ship|How much money/.test(p)), form); assert.equal(page.root.querySelectorAll('input').filter((b) => b.checkVisibility()).length, 0); assert.doesNotMatch(page.text, /let the game/); }
  const typed = await open('guide?tab=answers', { guided: true, before: () => {} }); await typed.press('How much money do you have?'); assert.match(typed.part('How much money do you have?'), /aUEC is the money in the game\./); await typed.press('Or let the game fill this in'); assert.deepEqual(typed.went, { screen: 'settings', tab: 'game' }); await typed.back(); await typed.type('How much money do you have?', '65k'); await typed.news('book'); assert.equal(typed.api.coach().me.money, 65000); assert.match(typed.text, /How much money do you have\? 65,000 aUEC/); await typed.type('How much money do you have?', '70k'); assert.match(typed.text, /How much money do you have\? 70,000 aUEC/, 'before the page is asked again'); await typed.type('How much money do you have?', '65k'); await typed.type('How much money do you have?', 'lots'); assert.match(typed.text, /That is no amount\. Type it like 12,500 or 65k\./); assert.equal(typed.api.coach().me.money, 65000);
});
test('somebody new is led from question to question', { skip }, async () => {
  const page = await open('guide?tab=answers', { ...fresh, before: () => {} }); const open_ = () => page.root.querySelectorAll('.fold.open, details[open]').map((f) => words(f.querySelector('.head, summary'))); assert.equal(page.big, "The guide doesn't know you yet 8 questions open. It works without answers. Each one makes it fit better."); assert.equal(page.main, 'Show me my first step'); sane(page.text);
  assert.match(page.text, /How well do you know the game\? I've just started/); await page.press('I can fly and land'); await page.news('book'); assert.match(page.text, /Where do you start from\? The home you chose in the game\./); await page.press('Lorville'); await page.news('book'); assert.match(page.text, /Which ship do you fly\? The one you use most/); assert.match(page.big, /^Fitted to: able to fly and land, living in Lorville/); assert.ok(open_().length <= 1, open_().join(', '));
  await page.type('Which ship do you fly?', 'aurora mk ii'); await page.press('Aurora Mk II'); await page.news('book'); assert.equal(page.api.coach().me.shipName, 'Aurora Mk II'); assert.match(page.text, /How much money do you have\?/); await page.press('Show me my first step'); assert.deepEqual(page.went, { screen: 'guide', first: 'true' in page.went ? 'true' : true }); assert.equal(page.api.coach().asked, true); assert.equal(page.api.coach().step.n, 21);
});
test('the list of ships may still be on its way, or not come at all', { skip }, async () => {
  for (const [lists, says] of [['coming', 'The list of ships is on its way.'], ['lost', 'The list of ships could not be loaded.']]) { const page = await open('guide?tab=answers', { ...fresh, lists }); await page.press('Which ship do you fly?'); assert.ok(page.text.includes(says), lists); assert.equal(page.main, 'Show me my first step'); }
  for (const lists of ['coming', 'lost']) for (const [address, large] of [['guide?first=true', 'Set your graphics before you play'], ['guide?tab=path', 'You are at step 1 of 50'], ['guide?tab=plan', 'An hour is enough for 5 steps Nothing is left over.']]) { const page = await open(address, { ...fresh, lists }); assert.equal(page.waits, false); assert.ok(page.big.startsWith(large), `${address} ${lists}`); }
});
test('in a low window the question one picks opens beside the others', { skip }, async () => {
  const page = await open('guide?tab=answers', { ...sample, form: 'wide', before: () => {} }); assert.match(page.region('cards'), /How long do you usually play\? .*How long do you usually play\? Half an hour An hour/); await page.press('Alone or with friends?'); assert.match(page.region('cards'), /Alone or with friends\? Alone With friends Both/); assert.doesNotMatch(page.text, /Half an hour/);
  await page.press('With friends'); await page.news('book'); assert.match(page.region('cards'), /Alone or with friends\? With friends What sounds fun\?/); assert.match(page.region('cards'), /Alone or with friends\? Alone With friends Both/, 'it stays open'); assert.deepEqual(page.calls('coachSet'), [[{ crew: 'friends' }]]);
});

/** A helper whose game this test plays: no lists, a clock that only the frames move. play(seconds, what): ten frames a second, on foot in Area 18 if nothing else is said. */
async function played(t) {
  const { createService } = require('../src/service'); const clock = { now: Date.UTC(2026, 11, 24, 8) }; const line = { state: 'off' }; const say = (name) => { line.state = name; line.given.onState(name); }; const ticked = []; let sequence = 0;
  const lock = { ready: async () => true, seal: async (text) => Buffer.from([...text].reverse().join('')), open: async (sealed) => ({ text: [...sealed.toString()].reverse().join(''), stale: false }) }; const dial = (given) => { line.given = given; return { start: () => say('calling'), retry() {}, hurry() {}, stop: () => say('off'), state: () => line.state }; };
  const s = createService({ dir: require('./temp.cjs')(), now: () => clock.now, net: {}, lock, dial }); t.after(() => s.game.stop()); s.on('ticked', (steps) => ticked.push(steps.map((x) => x.id))); await s.api.gameKey('made-up comet lantern'); s.api.setSettings({ game: true }); await s.game.start(); say('open');
  const place = { path: ['Stanton', 'ArcCorp', 'Area18'].map((name) => ({ id: `Record_${name}`, name })), law: { id: 'l', name: 'ArcCorp' } };
  const play = (seconds, { vehicle = null, ...actor } = {}) => { for (let i = 0; i < seconds * 10; i++) { clock.now += 100; line.given.onFrame({ header: { sequence: ++sequence, time: clock.now }, game: { state: 'playing', mode: 'SC_Default' }, actor: { named: true, motion: 'foot', role: '', money: 214500, crime: 0, food: 0.8, water: 0.8, place, job: null, ...actor }, vehicle, events: [] }); } };
  return { s, ticked, play };
}
/** In Electron: all 50 steps in a hidden window of 900 x 620. Where their main button and their first two actions stand. */
function inWindow(dir) {
  const { app } = require('electron'); const path = require('node:path'); const fs = require('node:fs'); const quit = (err) => { fs.writeSync(1, `THE CHECK ITSELF FAILED: ${err?.stack ?? err}\n`); app.exit(1); }; process.on('uncaughtException', quit); process.on('unhandledRejection', quit);
  const { hidden, run, serve, settled } = require('./ui/measure.cjs'); const { SAMPLE, stage } = require('./ui/stage.cjs'); app.setPath('userData', path.join(dir, 'electron')); app.on('window-all-closed', () => {});
  app.whenReady().then(async () => {
    const { service, api } = await stage({ data: process.env.HELPER_SAMPLE, dir: path.join(dir, 'data'), game: 'playing', guided: true }); const win = hidden({ width: 900, height: 620, live: true }); await serve(win, service); await win.loadFile(path.join(__dirname, 'ui', 'real.html'), { query: { clock: String(SAMPLE) } }); await settled(win); const all = [];
    for (const { id } of api.coachPath().flatMap((p) => p.steps)) {
      api.coachJump(id); await run(win, "open_at(['settings', {}])"); await run(win, "open_at(['guide', {}])"); await settled(win, 100);
      all.push({ id, ...await run(win, `(() => { const at = (el) => { const b = el.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)]; }; const under = document.querySelector('.under'); const main = document.querySelector('.main'); const stops = [...document.querySelectorAll('ol.steps > li')]; const from = stops[0].matches('.stop'); const [first, second] = stops.map((x) => x.querySelector(from ? '.what' : '.text')); const is = { from, main: at(main), floor: at(main.closest('.r-left'))[0], first: at(first), second: at(second) }; under.scrollTop = 400; is.scrolled = at(main); under.scrollTop = 0; return is; })()`) });
    }
    fs.writeSync(1, `RESULTS ${JSON.stringify(all)}\n`); app.exit(0);
  });
}
test('somebody who starts in Nyx is led to the job that comes first', { skip }, async () => {
  const before = async (api) => { await api.coachSet({ on: true, asked: true, level: 'new', home: 'Levski' }); await api.coachJump('try-hauling'); }; const page = await open('guide?tab=step', { who: 'new', guided: true, before });
  const { id } = (await page.api.coach()).step.go.params; const job = await page.api.mission(id); assert.equal(job.title, 'Opportunity for Independent Cargo Hauler'); assert.ok(['yes', 'likely'].includes(job.check.can), job.check.can);
  await page.api.setDid([id], true); const then = (await page.api.coach()).step.go.params.id; assert.notEqual(then, id); assert.equal((await page.api.mission(then)).title, 'Small Multi-Delivery Supply Run');
});
