// One goal: what one has to do now, how it is done, what to bring. A goal nobody has begun says first what it is.
import { findFold } from './shared-foot.mjs';
import { and, answer, block, button, buttons, buyAt, buyWay, card, door, empty, facts, h, kept, link, links, main, num, numberField, pick, picture, plural, rows, shop, small, steps, stones, textField, texts, tiles, way, wayTo } from '../parts/index.mjs';
import { backAStep, toMap } from './shared-earn.mjs';
import { drawn } from './shared-gear.mjs';
import { doneOf, goalBy, headOf, isOver, isOwn, looksOf, needs, nthOf, opening, pathOf, sizeOf, sourceOf, tickOff, tooLong, wantsOf } from './shared-progress-2.mjs';

export const title = ({ goal }) => goal?.title ?? 'That goal is gone';
export const every = 30; // the clock of the Executive Hangar
/** step: the one that is next, or the one that was picked from the list. The whole page is about it. */
export async function load(view) {
  const all = await view.call('goals'); const goal = goalBy(all, view.params.id); const step = goal?.steps.find((s) => s.id === view.params.step) ?? goal?.next ?? null;
  const [pack, tracks] = await Promise.all([goal?.kit?.length || goal?.pack ? view.call('packing', goal.id) : null, step?.ladder ? view.call('repTracks') : null]);
  const trades = goal?.from?.tab === 'wikelo' && step?.need != null ? await view.call('wikelo') : null; const want = trades?.find((t) => t.uuid === goal.from.id)?.wants.find((w) => w.name === step.text); // what he wants for a trade: where it comes from is said here, too
  const others = goal && isOver(goal) ? all.builtIn.filter((g) => !g.begun && !isOver(g)) : []; const near = others.filter((g) => g.level === goal.level);
  const { map, back } = goal ? await view.call('mapFor', { id: goal.id }) : {};
  return { map, back, goal, step, pack, others: [...near, ...others.filter((g) => !near.includes(g))].slice(0, 4), source: want ? sourceOf({ trades }, (await wantsOf(view, [want]))[0], step.need - step.have) : null, track: tracks?.find((t) => t.id === step.ladder) ?? null, hangar: goal?.clock ? all.hangar : undefined, missing: view.missing('gear') };
}

const ALL = ['progress', { tab: 'goals' }];
/** Where the helper has a page for a step, and what the button to it says. */
const OPENS = { search: ['search', 'Look it up'], missions: ['job', 'See the jobs'], trade: ['route', 'See the trade runs'], ships: ['ship', 'See the ships'], blueprints: ['blueprint', 'See the blueprints'], mining: ['ore', 'Open Mining'], salvage: ['wreck', 'Open Salvage'], places: ['pin', 'Show me the places'], guides: ['book', 'Read the guide'], wikelo: ['swap', 'See his trades'], deal: ['swap', 'See the trade'], ranks: ['ladder', 'See your ranks'] };
function helps({ go, ladder }) {
  if (ladder && (!go || go.screen === 'reputation')) return { sign: 'ladder', words: 'See this rank', go: ['progress', { tab: 'rank', id: ladder }] };
  if (!go) return null; const { screen, ...params } = go; const [sign, words] = OPENS[screen === 'progress' && params.tab === 'trade' ? 'deal' : OPENS[params.tab] && screen === 'progress' ? params.tab : screen] ?? ['right', 'Show me']; return { sign, words, go: [screen, params] };
}
/** Where a goal of the player came from. */
const CAME = { blueprints: 'See the blueprint', reputation: 'See the rank', ships: 'See the ship', search: 'See the thing', missions: 'See the job', wikelo: 'See the trade' };
const origin = ({ from }) => { if (!from) return null; const { screen, ...params } = from; return { sign: 'right', words: CAME[params.tab] ?? CAME[screen] ?? 'See where it came from', go: [screen, params] }; };

/** Everything about a goal that is no step, in a small window: what it is, with whom, where, what one gets, what to know, who says so. */
const about = (goal) => (e) => small({ at: e.currentTarget, title: goal.title, wide: true, content: [
  h('p', goal.summary), facts([{ sign: 'people', words: goal.crew.replace(/^Solo\b/, 'Alone') }, { sign: 'pin', words: goal.where }, { sign: 'goal', words: `${goal.level}, ${goal.kind.toLowerCase()}` }]),
  block({ title: 'What you get', level: 3, parts: texts(goal.rewards, { kind: 'dots' }) }), goal.bring.length > 0 && block({ title: 'Bring', level: 3, parts: texts(goal.bring, { kind: 'dots' }) }),
  goal.warnings.length > 0 && block({ title: 'Good to know', level: 3, parts: facts(warned(goal.warnings)) }),
  goal.sources.length > 0 && block({ title: 'Who says so', level: 3, parts: goal.sources.map((s) => h('p', link({ words: s.label, out: true, go: s.url }), s.note && h('small.quiet', ` ${s.note}`))) }),
] });

/** All steps, each with its own tick. A press makes the page about that step, in one column on a stop of its own. */
function everyStep(view, goal, step) {
  const follows = (s) => s.done && s.follows && !s.more; const said = (s) => view.toast('Your rank says so. You can change it under Ranks.', { button: { words: 'See this rank', go: ['progress', { tab: 'rank', id: s.ladder }] } }); const open = (s) => (view.form === 'narrow' ? ['progress', { tab: 'goal', id: goal.id, step: s.id }] : () => view.set({ step: s.id }));
  return card({ title: `All ${plural(goal.steps.length, 'step')}`, key: 'steps', parts: rows({ about: 'All steps', key: 'all steps', look: 'one', open: step?.id, rows: goal.steps.map((s, i) => ({ id: s.id, name: `${num(i + 1)}. ${headOf(goal, s)}`, line: s.optional && 'optional', go: open(s), tick: { on: s.done, onturn: (on) => (follows(s) ? said(s) : tickOff(view, goal, s, on)) } })) }), link: [{ sign: 'left', words: 'Close the list', key: 'show all', go: () => view.set({ show: null }) }, goal.begun && doneOf(goal) > 0 && startOver(view, goal)].filter(Boolean) });
}
const showAll = (view, goal) => ({ sign: 'list', words: `Show all ${num(goal.steps.length)}`, key: 'show all', go: () => view.set({ show: 'all' }) });

/** What can kill or cost all of it stands at the step in hand, whatever else is to know before the start. */
const DEADLY = /\bkills?\b|\bdies?\b|\bdestroyed\b|\bexplode\b|lose your ship/i;
const warned = (all) => all.map((words) => ({ sign: 'warn', tone: 'care', words }));
/** A warning that belongs to one step stands there and at no other; what belongs to none stands at all of them. */
const dangers = (goal, step) => step.warnings ?? goal.warnings?.filter((w) => DEADLY.test(w) && !goal.steps.some((s) => s.warnings?.includes(w))) ?? [];
/** How a step is done: its whole text without the words that are the headline, and its hints. A rank shows its ladder instead. */
function how(view, goal, step, track, title = null) {
  const more = step.text.startsWith(step.head) ? step.text.slice(step.head.length).replace(/^[\s.,:;]+/, '') : step.text; const says = more ? more[0].toUpperCase() + more.slice(1) : null; const hints = step.tips ?? []; const finds = step.finds ?? []; const danger = goal.begun ? dangers(goal, step) : [];
  if (track) { const have = track.rep ?? null; const at = have == null ? null : track.ranks.findLast((r) => have >= r.min)?.min ?? null; return card({ title: title ?? 'How far you are', size: 'l', number: have == null ? null : num(have), unit: have == null ? null : `of ${num(step.need)} points`, says: have == null ? 'Not known yet' : null, line: have == null ? 'This ticks itself off once the helper knows your rank.' : have < step.need ? `${num(step.need - have)} points to go` : 'Your rank says so. You can change it under Ranks.', parts: texts(hints, { kind: 'dots' }),
    sideTitle: have == null ? 'Press the rank you have' : 'Your rank', side: pick({ about: `Your rank with ${track.faction}`, look: 'rows', value: at, rows: track.ranks.map((r) => ({ value: r.min, words: r.name, count: r.min })), onpick: (min) => view.call('setRep', track.id, min) }) }); }
  if (!says && !hints.length && !finds.length && !danger.length && !title) return null;
  return card({ title: title ?? 'How to do it', size: 'l', line: says, parts: [texts(hints, { kind: 'dots' }), ...finds.map((f) => findFold(f, step)), danger.length > 0 && (step.warnings ? facts(warned(danger)) : block({ title: 'In this goal', level: 3, parts: facts(warned(danger)) }))], side: picture({ name: looksOf(goal).photo, dim: true }) });
}
const gets = (goal, { size = 'l', title = 'What you get' } = {}) => goal.rewards?.length > 0 && card({ title, size, parts: texts(goal.rewards, { kind: 'dots' }), side: picture({ name: looksOf(goal).photo, dim: true }) });

/** What to bring, and what it costs at the one place that has most of it: the list, the place and the sum are those under Gear. Opened, it is the list itself. */
const NONE = { '': 'No shop has it', coming: 'Prices are on their way', never: 'The prices could not be loaded' };
function packs(view, goal, pack, missing) {
  const { top, things } = pack; const open = view.params.show === 'pack'; const sum = (t) => (t.price ?? t.offer?.price ?? 0) * t.count;
  const row = (t) => ({ id: t.entryId ?? t.name, go: t.id && ['gear', { id: t.id }], name: t.count > 1 ? `${num(t.count)} ${t.plain}` : t.plain, line: !t.ticked && !t.shop && (t.offer ? buyWay(t.offer, 'row') : !missing && 'No shop known'), number: sum(t) ? num(sum(t)) : null, age: t.updatedAt ?? t.offer?.updatedAt, tick: t.entryId && { on: t.ticked, words: `I have it: ${t.plain}`, onturn: (on) => view.call('setHave', t.entryId, on) } });
  const doors = top?.shops?.length < 3 ? and(top.shops.map((s) => door({ ...top, shop: s.shop }))) : ''; // more of them stand in the opened list
  const open1 = things.filter((t) => !t.ticked); const from = (name, some) => some.length > 0 && block({ title: name, level: 3, parts: rows({ about: name, look: 'one', key: `pack ${name}`, rows: some.map(row) }) });
  const list = () => [...(top?.shops ?? []).map((s) => from(`At ${shop({ shop: s.shop, place: top.place, short: top.short })}`, open1.filter((t) => t.shop === s.shop))), from(top ? 'Not sold there' : 'What to bring', open1.filter((t) => !t.shop)), from('You have it', things.filter((t) => t.ticked))];
  const dearest = () => tiles([...(open1.length ? open1 : things)].sort((a, b) => sum(b) - sum(a)).slice(0, 3).map((t) => ({ id: t.id ?? t.name, picture: drawn(t), number: sum(t) ? num(sum(t)) : null, name: t.plain })), { look: 'counts', across: 3 });
  const apart = top ? open1.filter((t) => !t.shop) : []; const [one] = apart; // what the sum leaves out is said beside it
  const elsewhere = open || !one ? [] : [apart.length > 1 ? { sign: 'shop', words: `${num(apart.length)} more things are not sold there` } : { sign: 'shop', words: one.offer ? `${one.plain}: ${num(sum(one))} at ${buyAt(one.offer)}` : `No shop sells the ${one.plain}`, more: one.offer && way(one.offer, 'row') }];
  return card({
    title: 'Pack for it', size: open ? 'fill' : 's', key: 'pack', side: open ? list() : dearest(), parts: [facts(elsewhere), open && texts(goal.bring, { kind: 'dots' })],
    ...(top ? { number: num(top.cost), unit: 'aUEC', line: top.here ? `${plural(top.n, 'thing')}${doors ? ` at ${doors},` : ''} here in ${top.short}` : [`${plural(top.n, 'thing')} at ${doors ? `${doors}, ` : ''}${top.short}`, way(top)], age: top.oldest } : { says: open1.length ? NONE[missing] : 'You have all of it' }),
    link: [
      top && !top.here && { sign: 'route', words: wayTo(top), go: ['way', { place: top.place, system: top.system, buy: top.got.map((x) => ({ id: x.entryId, count: x.count })) }] },
      missing === 'never' && open1.length > 0 && { sign: 'undo', words: 'Try again', key: 'prices again', go: () => view.call('refresh') },
      { sign: open ? 'left' : 'list', words: open ? 'Close the list' : top ? 'See every price' : 'See the list', key: 'pack open', go: () => view.set({ show: open ? null : 'pack' }) },
    ].filter(Boolean),
  });
}

// --- The states ---
export function draw(view, data) {
  const { goal } = data; if (!goal) return { scene: 'space', head: [() => empty({ words: 'That goal is gone', line: 'It was deleted, here or on another page.', main: main({ sign: 'goal', words: 'See all goals', go: ALL }) })] };
  if (!goal.steps.length) return unwritten(view, goal); if (isOver(goal) && !view.params.step) return over(view, data); return goal.begun ? inHand(view, data) : before(view, data);
}

/** Not begun: what it is, with whom, and the button that takes it in hand. */
function before(view, { goal, step, pack, track, missing, hangar, map }) {
  const start = async () => { await view.call('startGoal', goal.id, true); await view.set({ show: null, step: null }); view.toast('It is in hand now.', { undo: () => view.call('startGoal', goal.id, false) }); };
  const all = view.params.show === 'all'; const who = goal.crew.split('. ').slice(1).join('. '); const low = view.form === 'narrow';
  const quiet = [
    () => opening(view, hangar),
    () => !all && block({ title: 'First steps', parts: steps({ rows: goal.steps.slice(0, 2).map((s) => ({ title: s.head, state: s.done ? 'done' : 'next' })) }), link: showAll(view, goal) }),
    () => links([{ sign: 'info', words: 'About this goal', key: 'about', go: about(goal) }], { at: 'foot' }),
  ];
  return { scene: looksOf(goal).scene,
    head: [() => answer({ words: goal.title, rest: `${sizeOf(goal)[0].toUpperCase()}${sizeOf(goal).slice(1)}` })],
    left: [() => main({ sign: 'goal', words: 'Start this goal', go: start }), () => map && buttons([toMap(map)]), ...(low ? [] : quiet)], foot: low ? quiet : [],
    steady: !low, cards: all ? [() => how(view, goal, step, track, headOf(goal, step)), () => everyStep(view, goal, step)] : pack && view.params.show === 'pack' ? [() => packs(view, goal, pack, missing)] : [
      () => card({ title: 'What it is', size: 'l', line: goal.summary, facts: [who && { sign: 'people', words: who }, { sign: 'pin', words: goal.where }].filter(Boolean), parts: block({ title: 'What you get', level: 3, parts: texts(goal.rewards, { kind: 'dots' }) }), side: picture({ name: looksOf(goal).photo, dim: true }) }),
      () => goal.warnings.length > 0 && card({ title: 'Know this first', key: 'warnings', parts: facts(warned(goal.warnings)) }), // never folded away: a press on Start comes after it
      () => pack && packs(view, goal, pack, missing),
    ] };
}

/** All ticked off. */
function over(view, { goal, others }) {
  const all = view.params.show === 'all';
  return { scene: looksOf(goal).scene, steady: view.form !== 'narrow', head: [() => answer({ words: `Done: ${goal.title}` }), () => pathOf(goal)],
    left: [() => main({ sign: 'goal', words: 'Pick the next goal', go: ALL }), () => links([...(all ? [] : [!isOwn(goal) && showAll(view, goal), startOver(view, goal)]), ...ends(view, goal)].filter(Boolean))], cards: isOwn(goal) ? [() => mine(view, goal, null)] : [() => gets(goal, { size: all ? 'm' : 'l', title: 'You got' }), () => all && everyStep(view, goal, null), () => !all && others.length > 0 && block({ title: 'What could come next', parts: tiles(others.map((g) => ({ id: g.id, go: ['progress', { tab: 'goal', id: g.id }], over: g.kind, name: g.title, picture: looksOf(g).drawing, line: sizeOf(g) })), { about: 'What could come next', across: view.form === 'wide' ? 1 : 2, key: 'next goal' }) })] };
}

/** What stands quietly at the lower end: about the goal, or where it came from and how it goes away. */
const startOver = (view, goal) => ({ sign: 'undo', words: 'Start over', key: 'start over', go: async () => { const were = goal.steps.filter((s) => s.done && !(s.follows && !s.more)); const all = async (on) => { for (const s of were) await view.call(isOwn(goal) ? 'check' : 'tick', goal.id, s.id, on); }; await all(false); view.set({ step: null }); view.toast('All steps are open again.', { undo: () => all(true) }); } });
const ends = (view, goal, came = true) => (isOwn(goal) ? [came && origin(goal), { sign: 'bin', words: 'Delete this goal', key: 'delete', go: async () => { await view.call('removeGoal', goal.id); view.go(ALL); view.toast(`"${goal.title}" was deleted.`, { undo: () => view.call('addGoal', goal) }); } }] : [{ sign: 'info', words: 'About this goal', key: 'about', go: about(goal) }]).filter(Boolean);

/** In hand: the step that is next, how it is done, what comes after it. */
function inHand(view, { goal, step, pack, track, hangar, missing, source, map, back }) {
  const own = isOwn(goal); const at = goal.steps.indexOf(step); const { show } = view.params; const later = goal.steps.slice(at + 1).filter((s) => !s.done);
  const counts = own && step.need != null; const pieces = counts && !step.unit; const door = counts && !track ? null : helps(step); const set = async (n) => { await view.call('count', goal.id, step.id, n); if (n >= step.need) { view.set({ step: null }); view.toast('Step ticked off.', { undo: () => view.call('count', goal.id, step.id, step.have) }); } };
  const tick = async () => { await tickOff(view, goal, step); if (view.params.step) view.set({ step: null }); };
  const press = track && !step.more ? { words: 'I have this rank', go: tick } : pieces && step.have < step.need - 1 ? { sign: 'plus', words: 'I have one more', go: () => set(step.have + 1) } : counts ? { words: pieces && step.need > 1 ? 'I have the last one' : 'I have it', go: () => set(step.need) } : { words: door ? 'Done' : doneOf(goal) < goal.steps.length - 1 ? 'Done, show the next step' : 'Done, that was the last one', go: tick };
  const nth = nthOf(goal, step); const long = tooLong(goal, step); const counted = pieces && step.need <= 16 && (() => stones({ done: step.have, of: step.need, words: `${num(step.have)} of ${num(step.need)}` }));
  const skipped = goal.steps.slice(0, at).find((s) => s.optional && !s.done); const only = step.id !== goal.next?.id;
  const aside = { sign: 'left', words: 'Lay it aside', key: 'aside', go: async () => { await view.call('startGoal', goal.id, false); view.toast('Laid aside. Its ticks stay.', { undo: () => view.call('startGoal', goal.id, true) }); } };
  const low = view.form === 'narrow'; const quiet = [
    () => !own && show !== 'all' && later.length > 0 && block({ title: 'After that', parts: steps({ rows: later.slice(0, 1).map((s) => ({ title: s.head, state: s.optional ? 'optional' : 'next' })), start: goal.steps.indexOf(later[0]) + 1 }), link: showAll(view, goal) }),
    () => links(own ? ends(view, goal, false) : [...ends(view, goal), aside], { at: 'foot' }),
  ];
  return {
    scene: looksOf(goal).scene, foot: low ? quiet : [],
    head: [
      () => (long ? answer({ words: goal.title, rest: `${step.head}.` }) : answer({ over: goal.title, words: headOf(goal, step), rest: [counted && `${nth}.`, step.done ? 'This step is done.' : step.optional ? 'You can leave it out.' : !own && needs(goal)].filter(Boolean).join(' ') || null })),
      counted || (() => pathOf(goal, step, nth)),
    ],
    left: [
      () => (step.done ? main({ ...(goal.next ? { sign: 'arrow', words: `Go on with step ${num(goal.steps.indexOf(goal.next) + 1)}` } : { sign: 'left', words: 'Back to the goal' }), key: 'done', go: () => view.set({ step: null }) }) : door ? main(door) : main({ sign: 'check', key: 'done', ...press })),
      () => (step.done ? !(step.follows && !step.more) && buttons([{ sign: 'undo', words: 'Open it again', go: () => tickOff(view, goal, step, false) }]) : door && buttons([{ sign: 'check', key: 'done', ...press }])),
      () => buttons([toMap(map), !step.done && backAStep(view, back, goal.id)].filter(Boolean)),
      () => own && origin(goal) && buttons([origin(goal)]),
      () => counts && numberField({ words: 'I have', value: step.have, unit: `of ${num(step.need)}${step.unit ? ` ${step.unit}` : ''}`, max: step.need, whole: step.unit !== 'SCU', step: step.unit === 'SCU' ? 0.01 : 1, key: 'have', onvalue: set }),
      () => skipped && link({ sign: 'half', words: `Step ${num(goal.steps.indexOf(skipped) + 1)} is optional`, key: 'optional', go: () => view.set({ step: skipped.id }) }),
      () => only && !step.done && link({ sign: 'left', words: `Back to step ${num(goal.steps.indexOf(goal.next) + 1)}`, key: 'optional', go: () => view.set({ step: null }) }),
      () => opening(view, hangar),
      ...(low ? [] : quiet),
    ],
    cards: own ? [() => (track ? how(view, goal, step, track) : source && card({ title: 'How to get it', key: 'source', size: 's', parts: facts([source]), side: picture({ name: looksOf(goal).photo, dim: true }) })), () => mine(view, goal, step)] : pack && show === 'pack' ? [() => packs(view, goal, pack, missing)] : [() => how(view, goal, step, track) ?? gets(goal), () => (show === 'all' ? everyStep(view, goal, step) : pack && packs(view, goal, pack, missing))],
  };
}

// --- Goals of one's own ---
/** The field for the next step. Half typed it stays through news and through Back; what was handed over leaves it at once, or the frame would take it for something half typed and not draw the new step. */
function adding(view, goal) {
  const typed = kept(`step of ${goal.id}`, ''); const say = (text) => { typed.value = text; el.querySelector('input').value = text; };
  const el = textField({ hint: 'Add a step', key: 'add', value: typed.value, onvalue: (text) => { typed.value = text; }, button: { words: 'Add', key: 'add step', go: async (text) => {
    if (!text.trim()) throw new Error('Write down what has to be done first.'); say(''); try { await view.call('addStep', goal.id, text); } catch (err) { say(text); throw err; }
  } } });
  return el;
}
const unwritten = (view, goal) => ({ scene: looksOf(goal).scene, cursor: 'add', head: [() => answer({ over: goal.title, words: 'What has to happen first?', rest: 'Write it down as the first step.' })], left: [() => adding(view, goal), () => links(ends(view, goal), { at: 'foot' })] });
/** Its steps, to tick, to open, to take away, and a field for the next one. */
function mine(view, goal, step) {
  const remove = async (s) => { const at = goal.steps.indexOf(s); await view.call('removeStep', goal.id, s.id); view.toast('The step was removed.', { undo: () => view.call('addStep', goal.id, s.text, { ...s, at }) }); };
  const have = (s) => (s.need == null ? {} : { number: num(s.have), unit: `of ${num(s.need)}${s.unit ? ` ${s.unit}` : ''}` });
  return card({ title: `Your ${plural(goal.steps.length, 'step')}`, parts: [rows({ about: 'Your steps', key: 'your steps', look: 'one', open: step?.id, rows: goal.steps.map((s) => ({ id: s.id, name: s.rank ? goal.title : s.text, line: s.tips?.[0], ...have(s), go: () => view.set({ step: s.id }), tick: { on: s.done, onturn: (on) => tickOff(view, goal, s, on) }, button: button({ kind: 'sign', sign: 'close', ear: `Remove this step: ${s.text}`, key: `remove ${s.id}`, go: () => remove(s) }) })) }), adding(view, goal)] });
}
