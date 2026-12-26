// What is running: every timer on one line of time, a new one, and the clock of the Executive Hangar, which is set once by its five lights and counts on from there.
import { answer, block, button, buttons, card, facts, fields, h, kept, left, main, now, picture, rows, sceneFor, ticks, tiles, timeline, when } from '../parts/index.mjs';
import { putAway } from './shared-mine-2.mjs';
import { fiveOf, hangarNow, newTimer, NO, noTimer, START, timerFields } from './shared-progress-2.mjs';

export const title = 'Timers';
export const every = 30;
const MIN = 60000; const OPENS = 'The Executive Hangar opens'; const HOW = ['progress', { tab: 'goal', id: 'exec-hangar' }]; const SET = ['progress', { tab: 'timers', part: 'hangar', set: true }];
export async function load(view) {
  const [timers, hangar, beat, game] = await Promise.all([view.call('timers'), view.call('hangar'), view.call('hangarBeat'), view.call('game')]); const ends = game.now?.job?.endsAt ?? null; if (hangar) hangar.clock.changesIn = null;
  return { timers: timers.map(({ id, text, until, load: order }) => ({ id, text, until, ...(order && { load: order }) })), hangar, beat, ends, soon: Math.min(...[...timers.map((t) => t.until), ends, hangar?.clock.changesAt].filter((t) => t > now()), 8.64e15) };
}

const over = (t) => t.until <= now(); const SOON = 'a moment';
const signOf = (text) => (/claim/i.test(text) ? 'ship' : /refin/i.test(text) ? 'ore' : /hangar/i.test(text) ? 'door' : 'clock');
/** The ship one waits for, what stands behind Refine, or the quiet sky. */
const sceneOf = (text = '') => (/claim|hangar/i.test(text) ? 'hangar' : /refin/i.test(text) ? sceneFor({ page: 'mine-refine' }) : sceneFor({ page: 'progress-timers' }));
/** The same thing stored twice within a minute is one timer; it is also taken away as one. */
const once = (timers) => timers.map((t) => { const same = timers.filter((o) => o.text === t.text && Math.abs(o.until - t.until) < MIN); const load = same.find((o) => o.load)?.load; return { ...t, ...(load && { load }), ids: same.map((o) => o.id) }; }).filter((t) => t.ids[0] === t.id);
/** It comes back as it was: with its time, and one that ran out is not called out again. A refinery order that still runs takes its load out of what Sell counts, and brings it back. */
const remove = (view, t) => async () => {
  const { ids, ...row } = t; const back = await putAway(view, row); for (const id of ids) if (id !== row.id) await view.call('removeTimer', id);
  view.toast('The timer was removed.', { undo: async () => { await back(); view.again(); } }); view.again();
};

export function draw(view, { timers: all, hangar, beat, ends, soon }) {
  if (now() >= soon) setTimeout(() => view.again()); const { params } = view; if (params.set) return setting(view, hangar, beat);
  const timers = once(all); const gone = timers.filter(over); const lead = params.part === 'hangar' ? null : timers.find((t) => t.ids.includes(params.id)) ?? gone.at(-1) ?? timers[0] ?? null; const done = lead && over(lead); const told = timers.find((t) => t.text === OPENS && !over(t)); const c = hangarNow(hangar, view.again);
  const another = { words: 'Start a timer', sign: 'clock', key: 'start', go: (e) => newTimer(view, e.currentTarget) }; const tell = c && c.phase !== 'open' && !told && { words: 'Tell me when it opens', sign: 'speaker', key: 'tell', go: calls(view, hangar) };
  const marks = timers.filter((t) => !done || t !== lead).map((t) => ({ id: t.id, at: t.until, words: t.text, sign: signOf(t.text), over: `Time was up at ${when(t.until)}`, button: { words: 'Remove', ear: `Remove ${t.text}`, key: `remove ${t.id}`, go: remove(view, t) } }));
  if (ends > now()) marks.push({ id: 'job', at: ends, words: 'Your job ends', sign: 'crate', go: ['jobs', { tab: 'job', byGame: true }] }); // the clock of the game, not one of theirs: nothing to remove
  return {
    scene: params.part === 'hangar' ? 'hangar' : sceneOf(lead?.text), cursor: params.add && 'what for',
    head: [() => (params.part === 'hangar' ? ofHangar(view, hangar) : !lead ? answer({ words: marks.length ? 'No timer is running' : 'Nothing is running', rest: 'Start a timer, and the helper tells you over the game, with a sound.', lines: ['The game doesn\'t say when a refinery order or a claim is done.'] })
      : done ? answer({ words: `Time is up: ${lead.text}`, rest: `Since ${when(lead.until)}.` }) : answer({ words: [`${lead.text} in `, ticks(lead.until, { over: SOON, onover: view.again })], rest: `Done at ${when(lead.until)}.` }))],
    left: [
      () => (params.add ? standing(view) : params.part === 'hangar' ? main(!c ? { words: 'Set the clock', sign: 'clock', go: SET } : tell || { words: 'How to get in', sign: 'goal', go: HOW }) : main(done ? { words: 'Remove it', sign: 'bin', go: remove(view, lead) } : another)),
      () => !params.add && done && button(another),
      () => marks.length > 0 && block({ title: marks.some((m) => m.at <= now()) ? 'Your timers' : 'Running', key: 'running', parts: timeline({ seconds: true, scale: view.form === 'tall' ? 3.4 : 2.4, marks }), link: params.part === 'hangar' && !params.add && another }),
    ],
    cards: [() => lights(view, { hangar, c, told, tell, answered: params.part === 'hangar' }), () => c && card({ title: 'It opens again', key: 'next', parts: timeline({ look: 'flat', marks: hangar.next.filter((w) => w.from > c.opensAt).slice(0, 4).map((w) => ({ at: w.from, words: '' })) }) }), () => cycle(beat)],
  };
}

/** The same fields in the page itself, for whoever came for nothing else. */
const standing = (view) => { const close = () => view.set({ add: null }); const { rows: all, send } = timerFields(view, kept('new timer', noTimer()).value, close); return fields({ title: 'New timer', key: 'new timer', rows: all, yes: START, onsend: send, no: NO, onclose: close }); };

// --- The Executive Hangar ---
const WHAT = 'A hangar in Pyro where a group can win a ship.'; const MATCH = 'It opens by the clock. Match its five lights once, and the helper counts down from there.';
const calls = (view, hangar) => async () => {
  const { from } = hangar.next.find((w) => w.from > now()); const mine = (await view.call('addTimer', OPENS, (from - now()) / MIN, true)).find((t) => t.text === OPENS);
  view.toast(`The helper tells you over the game at ${when(from)}.`, { undo: async () => { await view.call('removeTimer', mine.id); view.again(); } }); view.again();
};
/** Who came for the hangar gets it as the answer. */
function ofHangar(view, hangar) {
  if (!hangar) return answer({ words: 'When does the Executive Hangar open?', rest: MATCH }); const { phase, opensAt, rest } = hangarNow(hangar, view.again);
  return answer({ words: phase === 'charging' ? ['The Executive Hangar opens in ', ticks(opensAt, { over: SOON, onover: view.again })] : `The Executive Hangar is ${phase === 'open' ? 'open' : 'shut'}`, rest: phase === 'dark' ? ['All lights are out. ', ...rest] : rest });
}
/** How its lights look now, so that one sees at once whether the clock is right. */
function lights(view, { hangar, c, told, tell, answered }) {
  const how = { sign: 'goal', words: 'How to get in', key: 'how', go: HOW }; const match = { sign: 'clock', words: 'Set the clock', key: 'set', go: SET };
  const flat = view.form === 'wide'; // the narrow side of a card there would cut off three of the five lamps
  if (!c) return card({ title: 'Executive Hangar', size: 'l', key: 'hangar', line: answered ? WHAT : [WHAT, MATCH], parts: [!answered && buttons([match]), flat && picture({ name: 'lights', at: '40% 0%', high: 230 })], link: how, side: !flat && picture({ name: 'lights', at: '40% 20%' }) });
  const { drawn, says } = fiveOf(c.five); const main = answered && !tell; // then the way in is the main button already
  return card({ title: answered ? 'Its lights now' : 'Executive Hangar', size: 'm', key: 'hangar', says: answered ? null : c.words, line: answered ? WHAT : [c.rest, WHAT],
    parts: [told ? facts([{ sign: 'check', tone: 'good', words: 'The helper tells you when it opens' }]) : !answered && tell && button(tell)], link: [!main && how, { ...match, words: 'Set it again' }].filter(Boolean), side: [drawn, h('p', says)] });
}

/** What the lights say, for whoever stands before them the first time. */
const cycle = ({ charge, drain }) => card({ title: 'What its lights say', key: 'cycle', parts: tiles([
  ['green green red red red', 'Shut', `One more turns green every ${charge / MIN} minutes.`], ['green green green green green', 'Open', `One goes out every ${drain / MIN} minutes.`], ['dark dark dark dark dark', 'Shut again', 'Soon they all turn red.'],
].map(([five, name, line]) => block({ title: name, level: 3, parts: [fiveOf(five.split(' ')).drawn, h('p.quiet', line)] })), { across: 3, key: 'cycle rows' }) });

/** How the lights can look right after one of them changed, and how to tell that to the clock. */
const LOOKS = [['Shut', [0, 1, 2, 3, 4].map((green) => ({ green, red: 5 - green, tell: green ? ['turnedGreen', green] : ['allRed'] }))], ['Open', [5, 4, 3, 2, 1].map((green) => ({ green, red: 0, tell: green === 5 ? ['turnedGreen', 5] : ['wentOff', green] }))], ['Shut again', [{ green: 0, red: 0, tell: ['wentOff', 0] }]]];
function setting(view, hangar, beat) {
  const know = (...what) => async () => { await view.call('hangarSeen', ...what); view.set({ set: null }); };
  const clear = async () => { await view.call('hangarSeen', 'forget'); view.toast('The clock was cleared.', { undo: async () => { await view.call('hangarSeen', 'at', hangar.start); view.again(); } }); view.set({ set: null }); };
  const look = ({ green, red, tell }) => { const { drawn, says } = fiveOf([...Array(green).fill('green'), ...Array(red).fill('red'), ...Array(5 - green - red).fill('dark')]); return { id: says, name: green + red ? says : 'all dark', drawn, go: know(...tell) }; };
  return {
    scene: 'hangar', head: [() => answer({ words: 'Set the clock of the Executive Hangar', rest: 'Stand by the five lights and wait for one to change. Then press the picture that matches.' })],
    left: [() => h('p.quiet', `One changes every ${beat.charge / MIN} minutes while the hangar is shut, every ${beat.drain / MIN} while it is open.`), () => buttons([{ words: NO, go: view.back }, hangar && { words: 'Clear the clock', key: 'clear', go: clear }].filter(Boolean))],
    cards: [() => card({ key: 'looks', parts: tiles(LOOKS.map(([name, looks]) => block({ title: name, level: 2, parts: rows({ about: name, key: name, rows: looks.map(look) }) })), { across: 3, key: 'looks' }) })],
  };
}
