// What the pages about goals, Wikelo's trades and timers share: the pictures of a goal, with whom one does it, how a step of it reads, what is ticked, how a trade reads, how a timer is started, and what the lights of the Executive Hangar say.
import { age, amount, and, block, buttons, clock, few, h, lights, now, num, numberField, plural, set, short, small, span, stones, textField, ticks, way, when } from '../parts/index.mjs';

/** A goal of the helper: the ground behind its page, the picture in it, the drawing on its tile. One of the player's own is shown by where it came from. */
const LOOKS = {
  'first-steps': ['city-night', 'hangar', 'city'], 'first-trade': ['freight', 'crates', 'crate'], 'first-mining': ['rocks', 'mine', 'rock'], 'first-salvage': ['wreck', 'cockpit', 'wreck'], 'first-bounty': ['fight', 'cockpit', 'badge'], 'first-craft': ['workshop', 'crates', 'fabricator'], 'nyx-contracts': ['stars-nyx', 'outpost', 'job'],
  wikelo: ['station-rough', 'station', 'creature'], pelican: ['hangar', 'stars-nyx', 'ship'], 'align-mine': ['cave', 'outpost', 'gems'], 'rock-breaker': ['mine', 'rocks', 'station'], onyx: ['doors', 'bunker', 'cavehole'], 'recco-ships': ['mine', 'hangar', 'miner'], 'tech-smugglers': ['wreck', 'station-rough', 'module'], 'combat-gauntlet': ['cockpit', 'gate', 'gate'],
  'exec-hangar': ['lights', 'hangar', 'keycard'], worm: ['worm', 'bunker', 'creature'], 'strike-group': ['convoy', 'fight', 'missile'], 'siege-orison': ['platforms', 'fight', 'turret'], 'project-hyperion': ['relay', 'doors', 'relic'], 'vanduul-incursion': ['fight', 'stars-nyx', 'gun'], sights: ['gate', 'pyrosky', 'planet'], klescher: ['doors', 'cave', 'key'], 'gold-run': ['convoy', 'crates', 'crate'], 'distribution-centers': ['doors', 'bunker', 'rifle'],
};
const FROM = { blueprints: ['workshop', 'crates', 'page'], reputation: ['gate', 'convoy', 'ladder'], ships: ['hangar', 'space', 'ship'], search: ['freight', 'crates', 'tag'], missions: ['convoy', 'crates', 'job'], wikelo: ['station-rough', 'station', 'creature'] };
export const looksOf = (goal) => { const [scene, photo, drawing] = LOOKS[goal.id] ?? FROM[goal.from?.tab ?? goal.from?.screen] ?? ['space', 'station', 'note']; return { scene, photo, drawing }; };

/** A patch the way players say it: "5.0" for 5.0.0, "4.10.3" for 4.10.3-LIVE.13165946. */
export const patchName = (version) => String(version ?? '').split('-')[0].replace(/^(\d+\.\d+)\.0$/, '$1');

// --- Goals and their steps ---
/** Made by the player, not one of the helper's? */
export const isOwn = (goal) => !goal.level;
/** With whom, in the first words the goal has for it: "Alone", "Group", "2 to 4". */
export const withWhom = ({ crew }) => (crew ?? 'Solo').split('. ')[0].replace(/^Solo\b/, 'Alone');
const many = (who) => (/^(Small )?group$/i.test(who) ? `a ${who.toLowerCase()}` : /^\d+ to \d+$/.test(who) ? `${who} players` : null);
/** The same as a sentence under the large line, "You need a group.", and at the end of one, "12 steps, for a group". */
export const needs = (goal) => { const who = withWhom(goal); return who === 'Alone' ? 'You can do it alone.' : /group/i.test(many(who) ?? '') ? `You need ${many(who)}.` : many(who) ? `It takes ${many(who)}.` : `${who}.`; };
export const sizeOf = (goal) => { const who = withWhom(goal); return `${plural(goal.steps.length, 'step')}, ${many(who) ? `for ${many(who)}` : who[0].toLowerCase() + who.slice(1)}`; };

/** How a step reads that asks for a number of things: "Get 2 Wikelo Favor", "Get 0.04 SCU of Riccite". The others have their headline. */
export const headOf = (goal, step) => (step.rank && isOwn(goal) ? goal.title : isOwn(goal) && step.need != null ? `Get ${amount({ [step.unit === 'SCU' ? 'scu' : 'count']: step.need, name: step.head })}` : step.head);
/** A sentence out of the briefing of a job can have 300 letters: nobody reads that as a headline. */
export const tooLong = (goal, step) => headOf(goal, step).length > 90;
export const nthOf = (goal, step) => `Step ${num(goal.steps.indexOf(step) + 1)} of ${num(goal.steps.length)}`;
export const doneOf = (goal) => goal.steps.filter((s) => s.done).length;
/** Its steps as stones: which are done, which one counts now, which may be left out. A name stands under the pointer. words instead of "1 of 11 done". */
export const pathOf = (goal, step = null, words = null) => { const which = (is) => goal.steps.flatMap((s, i) => (is(s) ? [i] : [])); return stones({ done: which((s) => s.done), of: goal.steps.length, now: goal.steps.indexOf(step), optional: which((s) => s.optional), names: goal.steps.map((s) => headOf(goal, s)), words }); };
export const isOver = (goal) => goal.steps.length > 0 && doneOf(goal) === goal.steps.length;
/** Every goal, whoever made it, by its id. */
export const goalBy = ({ own, builtIn }, id) => [...own, ...builtIn].find((g) => g.id === id) ?? null;
/** What is in hand: begun and not over. The one something happened in last comes first. */
export const inHand = ({ own, builtIn }) => [...own, ...builtIn.filter((g) => g.begun)].filter((g) => !isOver(g)).sort((a, b) => (b.touched ?? b.started ?? 0) - (a.touched ?? a.started ?? 0));
/** Ticks a step or opens it again, and says so with Undo. One that asks for a rank notes it for the whole helper, one that counts gets its number back: Undo knows both. */
export async function tickOff(view, goal, step, on = true) {
  const own = isOwn(goal); const say = (to) => view.call(own ? 'check' : 'tick', goal.id, step.id, to); const noted = on && step.ladder && !step.more; const counted = own && step.need != null && !step.ladder;
  await say(on);
  view.toast(noted ? `Noted under Ranks: ${step.rank.name} with ${step.rank.who ?? step.ladder.split('|')[0]}.` : on ? 'Step ticked off.' : 'The step is open again.', { undo: async () => { await (counted ? view.call('count', goal.id, step.id, step.have) : say(!on)); if (noted) await view.call('setRep', step.ladder, step.follows ? step.have : null); } });
}

// --- Wikelo's trades. Each is one of his jobs: { uuid, title, group, wants, gives, sets, order, opens, … } ---
/** What he wants for a trade, as the end of a sentence: "2 Wikelo Favor and 15 ASD Secure Drives". Nobody reads "and 1 more": then the last one is named, too. */
export const several = (names, most = 3) => and(names, { most: names.length === most + 1 ? most + 1 : most });
export const wanted = (trade, most) => several(trade.wants.map((w) => amount(w)), most);
/** How many of a thing he wants, in pieces or in SCU. */
export const needOf = (w) => w.scu ?? w.count ?? 1;
/** n of it that still have to come: "15 ASD Secure Drives", "12 more ASD Secure Drives", "20 more SCU of Quantainium". */
export const lacks = (w, n) => (n === needOf(w) ? amount(w) : w.scu ? `${num(n)} more SCU of ${w.name}` : amount({ count: n, name: `more ${w.name}` }));
/** What still has to come for a trade, as far as the player has written down what is there. */
export const lacking = (trade) => trade.wants.filter((w) => w.have < needOf(w)).map((w) => lacks(w, needOf(w) - w.have));
/** How much of it is there: { have, of } in pieces, null while there is nothing. */
export const collected = (trade) => { const sum = (of) => trade.wants.reduce((n, w) => n + of(w), 0); const have = sum((w) => Math.min(w.have, needOf(w))); return have > 0 && !trade.did ? { have, of: sum(needOf) } : null; };
/** The special thing first, whatever comes with it after. */
export const given = (trade) => [...trade.gives].sort((a, b) => /wikelo/i.test(b.name) - /wikelo/i.test(a.name));
/** What a trade is called on the pages: by its prize. His own name for it, "Golem Rocks", says nothing to a player. */
export const prizeOf = (trade) => { if (trade.sets) return 'A random prize'; const [first, ...more] = given(trade); return first ? `${first.name}${more.length ? ` and ${num(more.length)} more` : ''}` : trade.title; };
/** What he draws at random, counted without the prizes that nearly never come: "one of 16 prizes". */
export const luckOf = (trade) => `one of ${num(trade.sets.filter((s) => !s.rare).length)} prizes`;
const DRAWN = { 'Ships and vehicles': 'ship', 'Armor and clothes': 'armor', Weapons: 'rifle', 'Favors and parts': 'badge' };
export const drawingOf = (trade) => (/pistol/i.test(given(trade)[0]?.name) ? 'pistol' : DRAWN[trade.group] ?? 'crate');
export const toTrade = (trade) => ['progress', { tab: 'trade', id: trade.uuid }];
/** The things he wants, with what the service knows of the way to each: { need, how, ore, left: what of it is written down somewhere }. */
export async function wantsOf(view, wants) {
  const [stash, ores, how] = await Promise.all([view.call('stash'), view.call('ores'), Promise.all(wants.map((w) => w.entryId && view.call('howToGet', w.entryId, { guided: view.guided })))]);
  return wants.map((w, i) => ({ ...w, need: needOf(w), how: how[i], ore: how[i]?.ore ?? ((w.entryId && ores.find((o) => [o.entryId, o.rawId, o.refinedId].includes(w.entryId))?.key) || null), left: stash.filter((s) => s.entryId && s.entryId === w.entryId) }));
}
const FOUND = { 'Loot crates': 'In loot crates', 'Weapon racks': 'In weapon racks', Mining: 'Where to mine it' };
/** Where one gets such a thing, the surest way first: a row of facts(). lack: how much of it still has to come. plans: the blueprints he gives, by their names. */
export function sourceOf({ trades, plans = null }, w, lack) {
  const { how: g, name, entryId } = w; const page = entryId && ['gear', { id: entryId }]; const plan = plans?.[name]; if (plan) return { sign: 'blueprint', words: 'He gives you the blueprint for it', go: ['blueprints', { id: plan }] };
  if (g?.how === 'buy' || g?.how === 'old') { // the offer of the trade is the one for as much as he wants. A shop may still have less
    const o = w.offer ?? g.offer; const less = w.scu && o.stock != null && o.stock < lack; const [first, ...rest] = [o.jumps > 0 && way(o, 'row'), less && `only ${num(o.stock)} SCU in stock`].filter(Boolean);
    return { sign: 'shop', words: `${num(o.price)} aUEC ${w.scu ? 'for 1 SCU ' : ''}in ${short(o)}`, more: first && `${[first[0].toUpperCase() + first.slice(1), ...rest].join(', ')}.`, age: age(o), go: ['way', { place: o.place, system: o.system, buy: [{ id: entryId, count: Math.max(1, Math.ceil(lack)) }] }] };
  }
  const more = 'No shop sells it.'; const giving = trades.filter((t) => !t.sets && t.gives.some((x) => x.name === name));
  if (giving.length) return { sign: 'swap', words: `${few(giving.length, true)} of his trades ${giving.length === 1 ? 'gives' : 'give'} one`, more, go: giving.length === 1 ? toTrade(giving[0]) : ['progress', { tab: 'wikelo', kind: giving[0].group }] };
  if (w.ore) return { sign: 'ore', words: 'Where to mine it', more, go: ['mine', { tab: 'ore', id: w.ore }] };
  if (g?.source?.words) return { sign: 'target', words: g.source.words, more, go: g.source.go ?? page };
  if (g?.goal) return { sign: 'goal', words: `For it: ${g.goal.title.replace(/ \(.*\)$/, '')}`, more, go: ['progress', { tab: 'goal', id: g.goal.id }] };
  switch (g?.how) {
    case 'job': return { sign: 'job', words: `Jobs from ${g.job.from} give it`, more, go: g.job.uuid ? ['jobs', { tab: 'job', id: g.job.uuid }] : ['jobs', { tab: 'all', q: g.job.from }] };
    case 'make': return { sign: 'blueprint', words: 'You craft it from a blueprint', more, go: ['blueprints', { id: g.blueprint.uuid }] };
    case 'soldout': return { sign: 'shop', words: 'Sold out right now', go: page }; case 'listed': return { sign: 'shop', words: 'In shops, price not known', go: page };
    case 'find': return { sign: 'loot', words: FOUND[g.find?.how] ?? g.find?.how ?? 'Found as loot', more: g.find?.where, go: page };
    default: return { sign: 'question', words: 'Nobody knows yet where it comes from.' };
  }
}
const flat = (text) => String(text).toLowerCase().replace(/[^a-z0-9#]+/g, ' ').trim();
/** Whether a name is meant by a text: the thing that is called exactly so if there is one ("Carinite", not "Carinite (Pure)"), else every name that has all of its words. */
export function meant(trades, text) {
  const own = trades.flatMap((t) => [...t.wants, ...t.gives]).find((x) => flat(x.name) === flat(text))?.name; const words = flat(text).split(' ').filter(Boolean);
  return own ? (name) => name === own : (name) => words.length > 0 && words.every((w) => flat(name).includes(w));
}
/** The trades that have a text in a prize, in a thing he asks for, or in his own name for them. */
export const having = (trades, text) => { const is = meant(trades, text); return trades.filter((t) => { const names = [t.title, ...t.gives.map((g) => g.name), ...t.wants.map((w) => w.name)]; return names.some(is) || is(names.join(' ')); }); };
/** For the search at the top, on his pages. */
export const findTrades = (text, view, { trades }) => { const hits = having(trades, text); return hits.length ? hits.map((t) => ({ name: prizeOf(t), sign: 'swap', line: `For ${wanted(t)}`, address: toTrade(t) })) : null; };
/** The first trade that nearly all the others wait for, until it is done. */
export const gateOf = (trades) => trades.find((t) => t.opens > 0 && !t.did) ?? null;

// --- A new timer, the same on every page that starts one ---
const MIN = 60000; const NAME = 'Refinery order'; const OFTEN = ['Insurance claim', NAME];
export const START = 'Start'; export const NO = 'Never mind'; export const noTimer = () => ({ text: '', hours: null, minutes: null });
/** What for, and how long. Enter in each field starts it, `close` is called when it runs. `it` holds what is typed. */
export function timerFields(view, it, close) {
  const wrong = h('p.wrong', { role: 'alert', hidden: true });
  const send = async () => {
    const long = (it.hours ?? 0) * 60 + (it.minutes ?? 0); wrong.hidden = true;
    try { await view.call('addTimer', it.text.trim() || NAME, long); } catch (err) { set(wrong, err.message); wrong.hidden = false; return; } // no time given, more than 30 days, 30 timers already
    Object.assign(it, noTimer()); view.toast(`The helper tells you over the game at ${when(now() + long * MIN)}.`); close();
  };
  const what = textField({ words: 'What for?', key: 'what for', value: it.text, hint: NAME, onvalue: (v) => { it.text = v; }, onenter: (v) => { it.text = v; return send(); } });
  const often = buttons(OFTEN.map((words) => ({ words, kind: 'small', key: `for ${words}`, go: () => { it.text = words; what.querySelector('input').value = words; } })));
  const number = (words, name, step) => numberField({ words, key: words, value: it[name], hint: '0', step, onvalue: (n) => { it[name] = n; }, onenter: (n) => { it[name] = n; return send(); } });
  return { send, rows: [what, often, number('Hours', 'hours', 1), number('Minutes', 'minutes', 5), wrong, h('p.quiet', 'The helper tells you over the game, with a sound, when the time is up.')] };
}
/** The small window for it, at the button that was pressed: newTimer(view, e.currentTarget). */
export function newTimer(view, at) {
  const low = view.form === 'narrow'; const name = 'New timer'; // without its title Start is in sight there, and the button says what the window is
  const box = small({ at, title: low ? null : name, ear: name, content: () => {
    const { rows, send } = timerFields(view, noTimer(), () => { box.close(); view.again(); }); const start = buttons([{ words: START, sign: 'clock', key: 'start it', go: send }]); return low ? [...rows.slice(0, -1), start, rows.at(-1)] : [...rows, start];
  } }); return box;
}

// --- The Executive Hangar. Its clock is five lights: they turn green one after the other, go out one after the other, then all are dark ---
/** What the clock says now, as pieces of a text: the time in them counts by itself. brief is all of it in one line. again() is asked for what comes after it. null while nobody has set the clock. */
export function hangarNow(hangar, again = null) {
  if (!hangar) return null; const { phase, green, red, opensAt, closesAt, changesAt } = hangar.clock; const five = [...Array(green).fill('green'), ...Array(red).fill('red'), ...Array(5 - green - red).fill('dark')]; const to = (at) => ticks(at, { over: 'a moment', onover: again });
  const brief = [`The hangar ${phase === 'open' ? 'is open for' : 'opens in'} `, to(phase === 'open' ? closesAt : opensAt)];
  if (phase === 'open') return { phase, five, opensAt, brief, words: 'Open now', rest: ['It shuts in ', to(closesAt), `, at ${clock(closesAt)}.`] };
  if (phase === 'dark') return { phase, five, opensAt, brief, words: 'Shut, all lights out', rest: ['They turn red in ', to(changesAt), `, and it opens at ${clock(opensAt)}.`] };
  return { phase, five, opensAt, brief, words: ['Opens in ', to(opensAt)], rest: `At ${clock(opensAt)}, for ${span(closesAt - opensAt)}.` };
}
/** The five lights as the lamps they are, with their words: nobody has to tell the colors apart. */
export const fiveOf = (five) => { const says = ['green', 'red', 'dark'].map((c) => [five.filter((x) => x === c).length, c]).filter(([n]) => n).map(([n, c]) => `${n} ${c}`).join(', '); return { drawn: lights(five, { words: says, look: 'lamps' }), says }; };
/** The lights of the Executive Hangar in short, wherever something leads to it: at its goal, under Top tier and under Timers. */
export function opening(view, hangar) {
  if (hangar === undefined) return null; const clock = hangarNow(hangar, view.again);
  return block({ title: clock?.brief ?? 'When does the hangar open?', parts: clock && fiveOf(clock.five).drawn, link: { sign: 'clock', words: clock ? 'When it opens again' : 'Set the clock', go: ['progress', { tab: 'timers', part: 'hangar' }] } });
}
