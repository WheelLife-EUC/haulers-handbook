// Guide me, the step: what to do next, and how. One step at a time, for somebody who plays for the first time.
import { answer, block, button, buttons, card, facts, fold, gauge, h, kept, keys, link, links, main, minutes, note, now, otherKeys, path, pick, picture, rows, steps, texts, tiles, withKeys } from '../parts/index.mjs';
import { adviceGo, advicePicture, capital, caps, count, dotted, doubt, explained, goingOn, gone, leads, leadsTo, month, off, sceneOf, sentences, sketch, sketches, stageOf, stops, turned, walked, withKind } from './shared-guide.mjs';

export const title = 'What is my next step, and how do I do it?';
const TICKS = { seat: 'when you sit down in your ship', takeoff: 'when you take off', jump: 'after your first jump', landed: 'when you land' };
const KNOWS = { new: ['hangar', 'home', 'Show me everything, from the very first start.'], flying: ['cockpit', 'ship', 'Begin with my first safe jobs.'], earning: ['freight', 'coin', 'Begin with what earns me more.'], settled: ['gate', 'map', 'Let me try each kind of work once.'] }; // the picture and the sign of the four levels, and what the path begins with there
const UNDO = 'Undo the last step'; const PLACE = 'Pick the place';
const INSTEAD = { homes: PLACE, last: 'Not yet' }; // what stands there when a long step has no room for the whole
const ROOM = { two: 207, one: 177 }; // words of the page itself, so that no more than 250 are in view in two columns and fewer than 200 in one: the frame has 38 with Guide me on, 17 in the small window, its tabs 5

export async function load(view) {
  const c = await view.call('coach'); const { step, me } = c;
  const all = { ...turned(c), of: c.of, done: c.done, level: me.level, passed: !!me.passed, levels: c.levels, home: me.home ?? c.step?.from ?? null, homes: c.homes };
  if (c.of && c.asked && !c.on) { // turned off: the three steps it would go on with
    const steps = (await view.call('coachPath')).flatMap((p) => p.steps).map((s, i) => ({ id: s.id, title: s.title, minutes: s.minutes, n: i + 1, of: c.of })); const first = steps.findIndex((s) => s.id === step?.id);
    return { ...all, soon: first < 0 ? [] : steps.slice(first, first + 3).map((s, i) => (i ? s : { ...s, why: step.why })) };
  }
  if (!c.of || !all.on) return all;
  if (!step) return { ...all, advice: await withKind(view, c.advice), goal: c.nextMilestone };
  const [words, follows, panel] = await Promise.all([view.call('coachHelp', { part: 'word' }), view.followed(), view.call('hoverStatus').catch(() => null)]);
  return { ...all, step, stages: c.stages, last: c.last && { id: c.last.id, title: c.last.title, what: c.last.what, before: c.last.before }, next: c.then[0]?.title ?? null, words: explained(step, words.rows), over: !!view.settings.strip && follows?.kind === 'path', keys: ['step', 'strip'].map((name) => (panel?.keys?.[name] === false ? null : view.settings.keys?.[name] ?? null)),
    fixes: step.fixes.map(({ id, title: name }) => ({ id, name })) };
}

export function draw(view, d) {
  const reads = kept('reads', null); if (reads.value && (!d.on || reads.value !== d.step?.id)) { reads.value = null; view.quiet(); } // the step that is read aloud is done, skipped, or the game ticked it off
  if (!d.of) return gone();
  if (!d.on) return d.fresh ? first(view, d) : off(view, d);
  if (!d.step) return all(d);
  return d.level == null && !d.passed && !d.done && d.step.n === 1 && !view.params.first ? first(view, d) : step(view, d, reads);
}

function step(view, d, reads) {
  const s = d.step; const tall = view.form === 'tall'; const narrow = view.form === 'narrow'; const spoken = !!view.speak;
  const stuck = kept(`stuck ${s.id}`, false);
  const tick = (what, id = s.id) => async () => { await view.call('coachStep', id, what); view.go([view.screen, view.params]); };
  const before = d.last?.before ? `, and the ${d.last.before > 1 ? `${d.last.before} steps` : 'step'} before it` : ''; // ticked off in the same moment, and one press takes all of them back
  const was = d.last && { words: `"${d.last.title}" ${d.last.what === 'skip' ? 'was skipped' : 'is done'}${before}.`, back: d.last.what === 'auto' ? 'Not yet' : 'Undo' }; // auto: the game showed it, nobody pressed anything
  const left = new Set(d.words); const met = (text) => dotted(text, left); const said = (text) => withKeys(met(text), { names: s.keys }); const homes = (rest = {}) => pick({ about: 'Where are you now?', rows: d.homes.map((name) => ({ value: name, words: name })), value: d.home, key: 'from', onpick: (home) => view.call('coachSet', { home }), ...rest });
  const way = s.ways && d.home && (s.way ?? `There are no directions from ${d.home} yet.${s.id === 'walk-to-hangars' ? ' Follow the signs to the spaceport.' : ''}`);
  const asks = s.id === 'choose-home' ? 'Where do you start from?' : s.ways && !d.home ? 'Where are you now?' : null; const done = capital(goingOn(s.done), s.keys); const worked = `It worked when: ${goingOn(s.done)}`;
  const hidden = otherKeys([...s.how, s.why, s.done, s.way, s.tip].filter(Boolean), s.keys);

  // What gives way when a step is long, in this order. The homes give way to something shorter, the rest stays under "Good to know". What the player opened on purpose does not count, and the reason, the route and what comes next always stay: so the left column looks the same at every step
  const extra = {
    homes: asks && d.homes, keys: hidden.length > 4 && !s.ways && s.keys.map((k) => [k.action, k.keys]), // a step with many keys is about them: they stand under the actions
    tools: `Show it over the game ${spoken ? 'Read it aloud' : ''}`, ticks: view.me.live && TICKS[s.sign] && `Ticks itself off ${TICKS[s.sign]}.`, last: !narrow && was && Object.values(was), why: narrow && s.why, next: narrow && d.next && `Next: ${d.next}`,
  };
  const unsure = doubt(s, now()); const here = stageOf(d.stages); const drawn = sketches(s); let much = count(drawn.map((x) => x.keys), Object.values(extra), s.title, unsure, !narrow && [s.why, d.next && `Next: ${d.next}`], here.name, 'you are here', !tall && `, ${here.done} of ${here.of}`, d.stages.map((_, i) => i + 1), s.how.map((x, i) => [x, i + 1]), worked, asks, way && ['From', d.home, way], s.go && leads(s.go), "Done, what's next? Skip this I'm stuck", `About ${minutes(s.minutes)}`, 'Good to know');
  const early = narrow ? { why: !!asks || !!way || s.why.length > 78, homes: !!d.home } : {}; // in the small window a long reason, and the homes one didn't pick, give way so that the first actions are in view
  const folded = Object.keys(extra).filter((name) => { if (!extra[name] || (much <= ROOM[narrow ? 'one' : 'two'] && !early[name])) return false; much -= count(extra[name]) - count(INSTEAD[name]); return true; }); const shows = (name) => (extra[name] && !folded.includes(name) ? extra[name] : null);

  const about = () => h('p.quiet', [`About ${minutes(s.minutes)}`, shows('ticks')].filter(Boolean).join('. ')); const next = () => d.next && !folded.includes('next') && h('p.quiet', `Next: ${d.next}`);
  const route = () => path({ look: tall ? 'strip' : 'flat', stages: stops(d.stages) });
  const tools = () => buttons([
    { words: d.over ? 'Shown over the game' : 'Show it over the game', sign: 'over', pressed: d.over, key: 'over the game', go: () => overGame(view, d.over) },
    spoken && { words: reads.value ? 'Stop reading' : 'Read it aloud', sign: reads.value ? 'stop' : 'speaker', pressed: !!reads.value, key: 'read aloud', go: () => aloud(view, reads, s.id, [s.title, s.why, way, ...s.how, worked]) },
  ]);
  const taken = () => tick('undo', d.last.id)(); const undo = () => was && button({ words: d.last.what === 'auto' ? 'Not yet' : UNDO, sign: 'undo', key: 'last', hint: was.words, go: taken });
  const press = [() => main({ words: "Done, what's next?", sign: 'check', go: tick('done'), hint: d.keys[0] && `In the game: ${caps(d.keys[0])}` }), () => buttons([{ words: 'Skip this', go: tick('skip') }, { words: "I'm stuck", pressed: stuck.value, go: () => { stuck.value = !stuck.value; view.redraw(); } }])];

  // The way there, the actions and how one sees that it worked stand on one line, in this order
  const from = asks ? { title: asks, lines: [homes(shows('homes') ? {} : { look: 'menu', about: PLACE })] } : way ? { title: ['From ', homes({ look: 'menu' })], lines: sentences(way).map(met) } : null;
  const how = () => steps({ look: tall && !shows('keys') ? 'drawn' : 'list', size: tall && !shows('keys') ? null : 18, about: 'How to do it', key: `how ${s.id}`, names: s.keys, from, end: { title: 'It worked when', line: met(done) }, rows: s.how.map((words, i) => ({ title: met(words), draw: sketch(drawn[i]) })) });
  const caption = (list, i) => rows({ look: 'one', about: 'The keys of this step', key: `keys ${i}`, rows: list.map((k) => ({ id: k.action, name: k.action, number: keys(k.keys) })) }); const half = Math.ceil(s.keys.length / 2);
  const story = [
    () => stuck.value && card({ key: 'stuck', parts: [texts([said(s.tip)], { kind: 'long' }), d.fixes.length ? rows({ look: 'one', about: 'What can be wrong', key: 'fixes', rows: d.fixes.map((f) => ({ id: f.id, name: f.name, sign: 'right', go: ['help', { tab: 'answer', id: f.id }] })) }) : h('p', 'No fix is written for this step.')], link: { words: 'All fixes', go: ['help', {}] } }),
    () => card({ key: 'story', size: tall ? 'fill' : null, link: s.go && { words: leads(s.go), go: leadsTo(s.go) }, parts: [how(), shows('keys') && tiles([s.keys.slice(0, half), s.keys.slice(half)].map(caption), { about: 'The keys of this step' })].filter(Boolean) }),
    () => fold({ words: 'Good to know', key: `good ${s.id}` }, () => [
      texts([folded.includes('why') && s.why, !stuck.value && s.tip].filter(Boolean).map(said), { kind: 'long' }),
      d.words.length > 0 && texts(d.words.map((w) => ({ bold: w.name, words: w.short, link: { words: 'More', go: ['help', { tab: 'answer', id: w.id }] } }))),
      hidden.length > 0 && !shows('keys') && facts(hidden.map((k) => ({ words: keys(k.keys), more: k.action }))),
      ['next', 'ticks'].filter((name) => folded.includes(name)).map((name) => h('p.quiet', extra[name])), folded.includes('tools') && tools(),
      d.over && h('p.quiet', withKeys(`The step waits while this window covers its corner of the game.${d.keys[0] ? ` While you play, ${caps(d.keys[0])} ticks it off${d.keys[1] ? ` and ${caps(d.keys[1])} hides it` : ''}.` : ''} Run the game in borderless window mode, or Windows will not draw it there.`)),
      block({ title: 'Where this is from', level: 3, parts: [links(s.sources.map((x) => ({ words: [x.title, x.date && `, ${month(x.date)}`], out: true, go: x.url })))] }),
    ]),
  ];
  const told = () => was && (folded.includes('last') ? buttons([undo()]) : note({ near: true, key: 'last', sign: d.last.what === 'skip' ? 'skipped' : 'check', words: was.words, buttons: [{ words: was.back, go: taken }] })); // it stands over the actions, so that the main button keeps its place whether it is there or not
  const column = [about, route, next, () => shows('tools') && tools()];
  return {
    scene: sceneOf(s.id, d.home), sticky: true, steady: true, docked: true, fill: tall, whole: stuck.value,
    head: [() => answer({ words: s.title, rest: !folded.includes('why') && s.why, lines: [unsure] })],
    left: narrow ? [() => buttons([...press, undo].map((one) => one()))] : [...press, ...column],
    [tall ? 'cards' : 'right']: narrow ? [...story, ...column] : [told, ...story],
  };
}

/** The step stands in a corner of the game: that needs its setting, and that the path is what one follows. */
async function overGame(view, on) {
  if (on) return view.call('setSettings', { strip: false });
  const waits = (await view.follow({ kind: 'path' }))?.waits;
  if (waits) view.toast(`"${waits.title}" waits.`, { button: { words: 'Go back to it', go: () => view.follow({ kind: waits.kind, id: waits.id }) } }); else view.toast('Run the game in borderless window mode, or Windows will not draw it there.');
}
async function aloud(view, reads, id, words) {
  if (reads.value) { reads.value = null; view.quiet(); view.redraw(); return; }
  if (view.canSpeak?.() === false) { view.toast('Windows has no English voice to read with. You can add one in its settings, under Speech.'); return; }
  reads.value = id; view.redraw(); await view.speak(words.filter(Boolean)); if (reads.value === id) { reads.value = null; view.redraw(); }
}

/** Nobody has told anything yet, or nobody was ever asked: the answer turns the guide on and leads to its first step. One press is enough, it can be changed under Answers. */
function first(view, d) {
  const start = (told, to) => async () => { await view.call('coachSet', { on: true, asked: true, ...told }); view.go(to); };
  const doors = d.levels.map(({ id, name }) => ({ id, name, picks: KNOWS[id], go: start({ level: id }, id === 'new' ? ['hello', { as: 'new' }] : ['guide', {}]) })); const about = 'How well do you know the game?';
  const choice = () => (view.form === 'narrow' ? tiles(doors.map(({ id, name, picks, go }) => ({ id, name, sign: picks[1], line: picks[2], go })), { across: 2, about, key: 'level' }) // pictures would push two of the four out of view
    : tiles(doors.map(({ id, name, picks, go }) => card({ title: name, line: picks[2], key: id, door: true, size: view.form === 'tall' ? 'l' : null, go, side: picture({ name: picks[0] }) })), { across: 2, about, key: 'level' }));
  return {
    scene: 'doors',
    head: [() => answer({ words: 'How well do you know the game?', rest: 'Your first step depends on it.' }), choice, () => link({ words: 'Go on without an answer', go: start({ passed: true }, ['guide', { first: true }]) })],
  };
}

/** All steps are done: what pays best now, the next goal, and the other pieces of advice. */
function all(d) {
  const [best, ...more] = d.advice;
  return {
    scene: 'space', low: true,
    head: [() => answer({ over: `${walked(d)} done. From here on you get advice.`, words: best ? best.text : 'You know your way around now', rest: best?.why })],
    left: [
      () => main(best ? { words: 'Show me how', go: adviceGo(best) } : { words: 'See what pays', go: ['jobs', { tab: 'ways' }] }),
      () => best && link({ words: 'See what pays', go: ['jobs', { tab: 'ways' }] }),
    ],
    cards: [
      () => d.goal && card({ size: 's', title: 'Your next goal', says: d.goal.name, parts: [d.goal.of ? gauge({ have: d.goal.have, of: d.goal.of, words: d.goal.left && `${d.goal.left} to go` }) : d.goal.left && h('p', `${d.goal.left} to go`)], link: { words: 'My goals', go: ['progress', { tab: 'goals' }] }, side: picture({ name: 'lights' }) }),
      ...more.map((a) => () => card({ size: 's', title: a.text, line: a.why, go: adviceGo(a), side: picture({ name: advicePicture(a) }) })),
    ],
  };
}
