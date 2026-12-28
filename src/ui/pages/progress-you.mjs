// About you: what the helper knows of the player and where it has that from, the ranks and finished jobs it has noted, and what it is all good for: how many jobs are open. What it does not know is told here, one press each.
import { answer, ASK, block, card, fold, h, howOld, kept, link, links, main, note, num, pick, plural, ranks as rungs, rows, share, small, textField, tiles, toggle } from '../parts/index.mjs';
import { movedNote, movedOf, patchName } from './shared-home.mjs';
import { ladder, named, onTheWay } from './shared-progress-1.mjs';
import { sessionList } from './shared-sessions.mjs';

export const title = 'What does the helper know about me?';
const RANKS = 5; // so many stand here, all others on the page Ranks
const JOBS = 6; const FOUND = 12; // jobs to tick off at first, and jobs that were searched for
const LATELY = [2, 5]; const LINES = 4; // so many readings stand here at first and in all, and what they say beside their first line
const PLAYS = { alone: 'Alone', friends: 'With friends', either: 'Both' };
const READ = ['progress', { tab: 'you', read: true }]; const jobs = (tab) => ['jobs', { tab }];

export async function load(view) {
  const q = (view.params.q ?? '').trim();
  const [you, unknown, openers, all, { versions }, played, hits] = await Promise.all([view.call('you'), view.call('unknowns'), view.call('openers'), view.call('repTracks'), view.call('boot'), view.call('sessions'), q ? view.call('missions', { q, by: 'opens', limit: FOUND + 1 }) : null]);
  const typed = you.money != null && you.told.money == null ? (await view.call('coach')).log?.at ?? null : null;
  return { you, played: played.rows, settles: unknown.settles, openers: openers.sort((a, b) => b.asks - a.asks).map(({ uuid, title, asks }) => ({ uuid, title, asks })), all, typed, ship: view.me.ship, hits: hits?.rows.map(({ uuid, title, from, did }) => ({ uuid, title, from, did })) ?? null, moved: await movedOf(view, you.ranks.moved), patch: patchName(versions.update?.patch) };
}
/** The answer goes through every job, so it is only asked for again when the game says something else about what stands here. */
export const live = ({ now }, view, { you, ship }) => !!now === !!you.told.live && (!now || (now.money === you.money && (now.crime ?? you.crime) === you.crime && (!now.ship || now.ship.name === ship?.name)));

export function draw(view, d) {
  // A rank that only counts as none was never told, so it stands in no list.
  const { ranks, crime, money, crew, told, did, alsoDid, reads, open } = d.you; const known = d.all.filter((t) => (ranks.all ? t.rep : t.rep != null)); const settled = ranks.of > 0 && (ranks.all || ranks.known === ranks.of);
  const waits = onTheWay(view, ' Money, ship and CrimeStat you can fill in now.'); const toRanks = (words) => ({ sign: 'ladder', words, key: 'press in', go: ['progress', { tab: 'ranks' }] });

  // What the game tells right now beats what was typed, so it has no press. Only the ship can still be picked, to plan with another one.
  const from = (at, own) => (at == null ? own : told.live ? 'from the game' : `from the game, ${howOld(at, 'ago')}`); const ask = (fact, at = null) => (at != null && told.live ? null : (e) => view.ask(fact, e.currentTarget));
  const play = (e) => { const box = small({ at: e.currentTarget, title: 'You play', content: pick({ about: 'You play', look: 'rows', value: crew, rows: [...Object.entries(PLAYS).map(([value, words]) => ({ value, words })), { value: null, words: 'Not said' }], onpick: (v) => { box.close(); return view.call('coachSet', { crew: v }); } }) }); };
  const facts = () => tiles([
    { id: 'crime', over: 'CrimeStat', picture: 'warrant', name: crime == null ? 'Not said' : crime ? num(crime) : 'None', line: crime == null ? 'counts as none' : [from(told.crime, 'you said so'), crime > 0 && told.law && `, under the law of ${told.law}`].filter(Boolean).join(''), go: ask('crime', told.crime) },
    { id: 'money', over: 'Money', picture: 'wallet', name: money == null ? 'Not said' : `${num(money)} aUEC`, line: money == null ? ASK.money.button : from(told.money, d.typed ? `typed ${howOld(d.typed, 'ago')}` : 'you typed it'), go: ask('money', told.money) },
    { id: 'ship', over: 'Ship', picture: 'ship', name: d.ship ? `${d.ship.name}${d.ship.scu ? `, ${num(d.ship.scu)} SCU` : ''}` : 'Not said', line: !d.ship ? ASK.ship.button : d.ship.id ? from(told.ship, 'you picked it') : 'from the game', go: ask('ship') },
    { id: 'crew', over: 'You play', picture: 'helmet', name: PLAYS[crew] ?? 'Not said', line: crew ? 'you said so' : 'Alone or with friends?', go: play },
  ], { about: 'What the helper knows about you', key: 'facts' });

  // What is left of the bar is hatched: the jobs that wait for a rank, and the few nobody can judge.
  const rest = open.of - open.can - open.near - open.ask - open.blind;
  const bar = () => open.of > 0 && block({ title: `Of ${plural(open.of, 'job')}`, parts: share({ about: `Of ${plural(open.of, 'job')}`, key: 'jobs', total: open.of, rows: [{ words: 'Open to you', number: num(open.can), share: open.can, go: jobs('can') }, { words: 'One step away', number: num(open.near), share: open.near, go: jobs('near') }, { words: 'Further away', number: num(rest), share: rest }, { words: 'Not known yet', number: num(open.ask), share: null, go: jobs('ask') }] }) });

  const noted = () => known.length > 0 && block({ title: 'Your ranks', end: ranks.at && h('span.quiet', `noted ${howOld(ranks.at, 'ago')}`),
    parts: rows({ about: 'Your ranks', key: 'ranks', first: RANKS, more: false, rows: known.map((t) => ({ t, at: t.ranks.findLastIndex((r) => r.min <= t.rep) })).sort((a, b) => b.at - a.at || b.t.rep - a.t.rep).map(({ t }) => ({ id: t.id, go: ['progress', { tab: 'rank', id: t.id }], name: named(t, d.all), line: t.rep < 0 ? 'Hostile' : t.rank?.name ?? 'No rank yet', drawn: t.ranks.length > 0 && rungs(ladder(t, d.all, { size: 'small', lost: t.rep < 0, key: `ladder ${t.id}` })) })) }) });

  // Jobs to tick off stay where they are while one ticks. Those that were ticked before stand in the fold under them.
  const list = kept('jobs to tick', []); if (!list.value.length) list.value = d.openers;
  const shown = d.hits ?? [...list.value, ...d.openers.filter((x) => !list.value.some((j) => j.uuid === x.uuid))];
  const ticked = [...did, ...alsoDid]; const without = (these, those) => these.filter((x) => !those.some((y) => y.uuid === x.uuid)); // what was said, and the jobs none of these can be done without
  const tick = ({ uuid }) => async (yes) => { // a job takes those along that come before it, and off again those that rest on it
    const now = await view.call('setDid', uuid, yes); const then = [...now.did, ...now.alsoDid]; const { length } = yes ? without(then, ticked) : without(ticked, then); const said = (yes ? without(now.did, did) : without(did, now.did)).map((x) => x.uuid);
    view.toast(length > 1 ? `${plural(length, 'job')} are ${yes ? "ticked off, it can't be done without the others" : "not ticked any more, they can't be done without it"}.` : yes ? 'Ticked off.' : 'Not ticked any more.', { undo: () => view.call('setDid', said, !yes) }); };
  const row = (j) => ({ id: j.uuid, go: ['jobs', { tab: 'job', id: j.uuid }], name: j.title, line: d.hits && j.from, number: j.asks && num(j.asks), tick: { on: j.did || ticked.some((x) => x.uuid === j.uuid || x.copies?.includes(j.uuid)), onturn: tick(j), words: `Finished: ${j.title}` } });
  const done = () => (shown.length > 0 || d.hits) && card({ key: 'done', title: 'Jobs you have finished', number: ticked.length ? num(ticked.length) : null, unit: 'ticked off', line: `Some jobs open only after others.${ticked.length ? '' : ' Tick what you have done.'}`,
    parts: textField({ hint: 'Which job?', value: view.params.q ?? '', key: 'which job', onvalue: (q) => view.set({ q: q || null }) }),
    side: [rows({ about: 'Jobs you have finished', ...(d.hits ? { key: 'found', empty: h('p', { role: 'status' }, 'No job has that in its name. Try one word of it.') } : { key: 'tick', look: 'one', first: JOBS, heads: { name: '', number: 'Jobs that ask for it' } }),
      rows: shown.slice(0, d.hits ? FOUND : undefined).map(row) }),
      d.hits?.length > FOUND && h('p.quiet', `These are the first ${FOUND}. Add a word if yours is missing.`),
      !d.hits && ticked.length > 0 && fold({ words: 'Ticked so far', key: 'ticked' }, () => rows({ about: 'Ticked so far', key: 'ticked off', look: 'one', rows: ticked.map(row) }))] });

  // A reading that got something wrong is taken back here. Its line stays and says so.
  const read = () => reads.length > 0 && block({ title: 'Read so far', parts: rows({ about: 'Read so far', key: 'reads', first: LATELY[0], rows: reads.slice(0, LATELY[1]).map((r) => { const ago = howOld(r.at, 'ago'); const [first, ...more] = r.lines;
    return { id: r.at, name: first, line: r.undone ? 'taken back' : [...more.slice(0, LINES), more.length > LINES && `${num(more.length - LINES)} more`].filter(Boolean).join(', ') || null, age: h('span.quiet', ago), button: r.undone ? null : { words: 'Undo', ear: `Undo what was read ${ago}: ${first}`, go: () => view.call('undoRead', r.at) } }; }) }) });
  const sessions = () => sessionList(view, d.played, view.params.part === 'sessions');
  const early = () => waits ?? (!ranks.of && h('p.quiet', 'You can already say what stands here. Your ranks and jobs follow as soon as their lists are there.')); // why they are not there says the line of the frame
  const connect = () => !view.settings.game && note({ sign: 'plug', words: [crime, money, d.ship].every((x) => x != null) ? 'Not connected to the game.' : 'Connect the game, and money, CrimeStat and ship fill in by themselves.', buttons: [{ words: 'Connect it', key: 'connect', go: ['settings', { tab: 'game' }] }] });
  return {
    scene: 'space', fill: true,
    about: { about: 'what the helper knows', title: 'About you', lines: ['CrimeStat is your wanted level, from 1 to 5. Until you say otherwise, it counts as none.', 'No points with anybody else: then the helper counts the ranks it does not know as none, instead of leaving the question open. Right for a new character.', open.blind > 0 && `For ${plural(open.blind, 'more job', 'more jobs')} the game's data doesn't say enough.`].filter(Boolean) },
    head: [() => movedNote(view, d), () => answer({ words: !ranks.of ? 'Tell the helper who you are' : settled ? 'The helper knows all your ranks' : ranks.known ? `The helper knows ${num(ranks.known)} of your ${num(ranks.of)} ranks` : 'The helper knows none of your ranks yet' })],
    left: [early, () => ranks.of > 0 && (settled ? main({ sign: 'job', words: 'See the open jobs', go: jobs('can') }) : main({ sign: 'eye', words: 'Read my ranks', go: READ })),
      () => ranks.old && note({ sign: 'clock', tone: 'care', words: `Ranks from ${howOld(ranks.at, 'ago')}.`, line: 'Read them again when you can.' }),
      () => ranks.known < ranks.of && toggle({ words: `I have no points with anybody ${ranks.known ? 'else' : 'yet'}`, line: ranks.all ? 'Those ranks count as none.' : `Settles ${plural(d.settles, 'job')} at once.`, key: 'none', on: ranks.all, onturn: (yes) => view.call('setRepAll', yes) }),
      connect, noted,
      () => links([ranks.of > 0 && toRanks(settled ? 'All ranks' : known.length ? 'Add the others' : 'Add them by hand'), open.of > 0 && { sign: 'blueprint', words: 'Blueprints I can get', go: ['blueprints', { show: 'open' }] }].filter(Boolean))],
    right: view.params.part === 'sessions' ? [sessions, bar] : [bar, sessions], cards: [facts, done, read],
  };
}
