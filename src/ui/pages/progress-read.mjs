// How do I tell the helper my ranks? A small guided task: open the page of the ranks in the game, press the key, and see here what was read and what that settles. Then which one comes next, and by hand for whoever would rather do that.
import { answer, bars, block, buttons, card, facts, fold, gauge, h, howOld, inline, kept, link, main, note, num, pick, plural, rows, sceneFor, sign, small, steps, textField, texts, toggle, withKeys } from '../parts/index.mjs';
import { caps } from './shared-guide.mjs';
import { movedNote, movedOf } from './shared-home.mjs';
import { named, whom } from './shared-progress-1.mjs';

export const title = 'How do I tell the helper my ranks?';
export const lists = ['ranks', 'jobs'];
export const live = () => true; // what the game says by itself is no part of this page
export const every = 60; // "just now" does not stay true
/** What the key in the game read, or could not, is told here in place of a short note. */
export const read = (got, view, d) => { d?.hear?.(got); return !!d?.hear; };
const [FEW, FOUND, LATELY, LINES] = [8, 12, 5, 6]; // jobs to tick off: those that open the most others, and of those that were searched for; readings that can be taken back, and what each of them says

export async function load(view) {
  const q = (view.params.q ?? '').trim();
  const [you, unknown, tracks, status, openers, { versions }, hits] = await Promise.all([view.call('you'), view.call('unknowns'), view.call('repTracks'), view.call('hoverStatus'), view.call('openers'), view.call('boot'), q ? view.call('missions', { q, by: 'opens', limit: FOUND + 1 }) : null]);
  const job = ({ uuid, title: name, from, did, asks }) => ({ uuid, title: name, from, did, asks: asks ?? 0 });
  return { you, unknown, tracks, works: status.keys?.page !== false, openers: openers.map(job).sort((a, b) => b.asks - a.asks).slice(0, FEW), hits: hits?.rows.map(job) ?? null, patch: versions?.game, moved: await movedOf(view, you.ranks.moved) };
}

/** "66 jobs are settled, 6 more are open to you." What a press did to the jobs, from what stood there before and now. Nothing when it did nothing. */
function effect(was, is) {
  const [settled, more] = [was.ask - is.ask, is.can - was.can];
  const says = [settled > 0 && `${plural(settled, 'job is', 'jobs are')} settled`, settled < 0 && `${plural(-settled, 'job waits', 'jobs wait')} for your ranks again`, more !== 0 && `${num(Math.abs(more))} ${more > 0 ? 'more' : 'fewer'} ${Math.abs(more) === 1 ? 'is' : 'are'} open to you`].filter(Boolean).join(', ');
  return says && `${says}.`;
}
/** The same after a reading. Money settles no rank, and of a CrimeStat only one thing counts for the jobs. */
const brought = (r, was, is) => (/\b(?:rank|job)s?\b/.test(r.title ?? 'rank') ? effect(was, is) : r.lines.some((x) => /^CrimeStat [1-5]/.test(x)) ? 'Some jobs are closed to you as long as you have it.' : null);
const marked = (name, tone, words) => inline([sign(name, { tone }), words]);
/** What was read, some lines of it and how many more there are. */
const some = (lines, most = LINES) => [...lines.slice(0, most), lines.length > most && `and ${num(lines.length - most)} more`].filter(Boolean);
const same = (a, b) => a.lines.join() === b.lines.join();
/** What could not be read for sure, each with what to do about it. As long as the reasons come without their names, only the one that holds for all of them can stand behind them. */
function doubtsOf({ ok, lines = [], unsure = [], doubts = null } = {}) {
  if (doubts?.length) return some(doubts.map(({ text, why }) => (why ? `${text}: ${why}` : `Not sure about ${text}.`)), 3); if (!unsure.length) return [];
  const names = some(unsure, 3).join(', '); return ok ? [`Not sure about ${names}.`] : lines.length === 1 || unsure.length === 1 ? [`${names}: ${lines[0]}`] : [`Not sure about ${names}.`, ...lines];
}

export function draw(view, d) {
  const { you: { ranks, reads, open, did, alsoDid }, unknown, tracks } = d; const narrow = view.form === 'narrow'; const wide = view.form === 'wide';
  const [last, result, told, busy, reader, at] = [kept('last', null), kept('result', null), kept('told', null), kept('reading', false), kept('has some', false), kept('shown', 'how')];

  // What came in since this page was drawn the last time, by the button here or by the key in the game.
  const newest = reads[0]?.undone ? null : reads[0]; const was = last.value;
  if (was && newest && newest.at > was.at) { result.value = { at: newest.at, says: brought(newest, was.open, open) }; at.value = 'how'; if (told.value && !same(told.value, newest)) told.value = null; }
  if (result.value?.before && ranks.all) result.value = { none: true, says: `${plural(result.value.before.ask - open.ask, 'job is', 'jobs are')} settled. ${plural(open.can, 'job is', 'jobs are')} open to you.` };
  last.value = { at: Math.max(was?.at ?? 0, reads[0]?.at ?? 0), open };
  const found = result.value?.at && reads.find((r) => r.at === result.value.at && !r.undone); const fresh = found && (!told.value || same(told.value, found)) ? found : null; const none = result.value?.none && ranks.all;

  const combo = view.settings.keys?.page; const key = combo && d.works ? caps(combo) : null; const first = !ranks.known && !ranks.all && !reads.length && !reader.value;
  const by = (id) => tracks.find((t) => t.id === id); const asked = by(view.params.first); // the rank one came for
  const ladders = [...unknown.ladders].sort((a, b) => (b.id === asked?.id) - (a.id === asked?.id));

  // --- What is pressed ---
  d.hear = (got) => { told.value = got; if (got.ok) view.again(); else view.redraw(); };
  const readScreen = async () => { busy.value = true; view.redraw(); const got = await view.call('readPage'); busy.value = false; d.hear(got); };
  const undo = (r) => () => { told.value = null; return view.call('undoRead', r.at); };
  /** Writes something down and says what it settled. */
  const write = async (does, back, words = '') => { told.value = null; await does(); view.toast([words, effect(open, (await view.call('you')).open)].filter(Boolean).join(' ') || 'Noted.', { undo: back }); };
  const rest = (on) => write(() => view.call('setRepAll', on), () => view.call('setRepAll', !on));
  const setRank = (t) => (min) => min !== (t.rank?.min ?? null) && write(() => view.call('setRep', t.id, min), () => view.call('setRep', t.id, t.rep ?? null), min == null ? `Your rank with ${whom(t)} is not known any more.` : `Noted: ${t.ranks.find((r) => r.min === min).name} with ${whom(t)}.`);
  const choice = (t) => ({ about: `Your rank with ${whom(t)}`, value: t.rank?.min ?? null, rows: [...t.ranks.map((r) => ({ value: r.min, words: r.name })), { value: null, words: t.rep == null ? 'Not known' : "I don't know it" }], onpick: setRank(t) });
  const unfold = (t) => (e) => { const { onpick, ...more } = choice(t); const box = small({ at: e.currentTarget, title: more.about, content: pick({ ...more, look: 'rows', onpick: (min) => { box.close(); return onpick(min); } }) }); };
  /** Where one sets by hand what could not be read: the rank itself when it is only one, money and CrimeStat in their small window, else the list it stands in. */
  const byHand = (names) => (e) => {
    const own = tracks.filter((t) => names.some((x) => x === t.faction || x.startsWith(`${t.faction}, ${t.label.toLowerCase()}`))); const [one, ...others] = names;
    if (!others.length && own.length === 1) return unfold(own[0])(e); if (!others.length && /^Your /.test(one)) return view.ask(one === 'Your money' ? 'money' : 'crime', e.currentTarget);
    at.value = own.length || names.some((x) => /^The organization/.test(x)) ? 'hand' : 'jobs'; view.redraw();
  };
  const readNow = { words: busy.value ? 'Reading …' : 'Read my screen now', sign: 'eye', key: 'read', go: readScreen };

  // --- What stands at the right ---
  const how = () => card({ key: 'how it goes', ...(wide && { title: 'How it goes', size: 's' }), parts: steps({ look: narrow ? 'short' : 'drawn', across: true, about: 'How it goes', key: 'how', rows: [
    { title: 'Press [F1] in the game', line: 'then Rep, at the bottom', draw: 'take' }, { title: `Pick ${asked && asked.rep == null ? asked.faction : 'an organization'}`, line: 'on the left, so that its ranks show', draw: 'badge' }, { title: key ? `Press ${key}` : 'Press the key for reading', line: 'then pick the next one', draw: 'read' }] }) });
  const best = () => ladders.length > 0 && card({ key: 'first', title: `Read these ${fresh ? 'next' : 'first'}, they settle the most jobs`, side: bars({ look: 'rows', about: 'Jobs that wait for a rank', key: 'ladders', rows: ladders.slice(0, view.form === 'tall' ? 6 : 4).map((r) => ({ id: r.id, name: named(r, tracks), value: r.jobs, go: unfold(by(r.id)) })) }) });
  const lately = () => rows({ about: 'Read so far', key: 'reads', rows: reads.slice(0, LATELY).map((r) => { const ago = howOld(r.at, 'ago'); return { id: r.at, name: r.lines[0], line: [ago, ...(r.undone ? ['taken back'] : some(r.lines.slice(1), LINES - 1))].join(', '), button: r.undone ? null : { words: 'Undo', ear: `Undo what was read ${ago}: ${r.lines[0]}`, go: undo(r) } }; }) });
  const settles = new Map(unknown.ladders.map((r) => [r.id, r.jobs])); // first those one has points with, then what else is known, then those that settle the most, then by name
  const hand = () => rows({ about: 'Your ranks', key: 'by hand', look: 'one', first: view.form === 'tall' ? 18 : 12, rows: [...tracks].sort((a, b) => (b.rep > 0) - (a.rep > 0) || (b.rep != null) - (a.rep != null) || (settles.get(b.id) ?? 0) - (settles.get(a.id) ?? 0) || a.faction.localeCompare(b.faction)).map((t) => ({ id: t.id, name: named(t, tracks), go: ['progress', { tab: 'rank', id: t.id }], button: pick({ ...choice(t), look: 'menu', key: `rank ${t.id}` }) })) });
  const more = [ // what it is called here, its name, how many, what is in it, and whether it needs the whole side for itself
    ['hand', 'Set ranks by hand', tracks.length, hand, true],
    ['jobs', 'Jobs you have finished', did.length + alsoDid.length, () => finished(view, d), true],
    reads.length > 0 && !(fresh && reads.length > 1) && ['reads', 'Read so far', reads.length, lately],
    ['more', 'What else it reads', null, () => texts([{ bold: 'Contracts, History:', words: 'the jobs you finished. Do that before you quit the game: it empties this page when it closes.' }, view.me.live ? 'Your money and your CrimeStat come from the game by themselves.' : { bold: 'Any page of the mobiGlas:', words: 'your money and your CrimeStat.' }])],
    ['trouble', 'It does not read', null, () => [texts(['The page must be open and fully in view.', 'If an organization has a second ladder, scroll down on the right and press again.', 'The game names your rank but no number. The helper counts with the lowest one for that rank.'], { kind: 'dots' }), link({ words: 'Choose another key', go: ['settings', { tab: 'keys' }] })]],
  ].filter(Boolean);
  const seen = more.find(([id]) => id === at.value);
  const beside = seen ? [() => card({ key: seen[0], title: seen[1], parts: [seen[3]()].flat(), link: narrow && { words: 'Back to reading', sign: 'left', key: 'how again', go: () => { at.value = 'how'; view.redraw(); } } }), !seen[4] && how] : fresh ? [best, reads.length > 1 ? () => card({ key: 'so far', title: 'Read so far', parts: lately() }) : how] : [how, best];

  // --- The answer, and the press that comes next ---
  const press = ['Open Rep in the game and press ', key && withKeys(key, { size: 40 })];
  const says = () => {
    const { ok, title: got = fresh?.title, lines } = told.value ?? {}; const doubts = doubtsOf(told.value ?? {});
    if (fresh) { const several = fresh.lines.length > 1; const ago = howOld(fresh.at, 'ago'); return answer({ live: true, by: [marked('check', 'good', several ? `Read ${ago}` : ago === 'just now' ? got : `${got} ${ago}`)], words: several ? got : fresh.lines[0], rest: result.value.says, lines: [...(several ? some(fresh.lines) : some(fresh.lines.slice(1), LINES - 1)), ...doubts] }); }
    if (none) return answer({ live: true, by: [marked('check', 'good', 'Noted')], words: 'You have no points with anybody yet', rest: result.value.says });
    if (first) return answer({ words: 'Is your character new?', rest: `Then the helper counts every rank as none${unknown.settles > 0 ? `, and ${num(unknown.settles)} of the ${num(unknown.unread)} open questions are settled` : ''}.` });
    if (!key) return answer({ words: 'Choose a key for reading first', rest: combo ? ['Another program uses ', withKeys(caps(combo)), '.'] : null });
    if (!told.value || busy.value) return answer({ words: press, rest: view.settings.hover && view.settings.readRanks ? 'Or rest the mouse on that page for a moment, then it reads by itself.' : 'It looks at your screen once for each press and never touches the game.' });
    return answer({ live: true, by: [ok ? marked('check', 'good', got) : marked('warn', 'care', got)], words: press, rest: ok ? `${lines[0]}.` : doubts.length ? null : 'Pick an organization on the left, so that its ranks show, then press again.', lines: doubts });
  };
  const names = busy.value ? [] : (told.value?.doubts ?? []).map((x) => x.text).concat(told.value?.doubts ? [] : told.value?.unsure ?? []);
  const toJobs = { words: 'Show what is open to me', sign: 'job', go: ['jobs', { tab: 'can' }] };
  const [lead, others] = fresh ? [toJobs, [{ words: 'Undo', sign: 'undo', go: undo(fresh) }, readNow]]
    : none ? [toJobs, [{ words: 'Undo', sign: 'undo', go: () => { result.value = null; return view.call('setRepAll', false); } }]]
      : first ? [{ words: 'I have no points with anybody yet', sign: 'check', key: 'none', go: () => { result.value = { before: open }; return view.call('setRepAll', true); } }, [{ words: 'I have some, read them', sign: 'eye', go: () => { reader.value = true; view.redraw(); } }]]
        : key ? [{ ...readNow, busy: busy.value ? {} : null }, []] : [{ words: 'Choose a key', sign: 'key', go: ['settings', { tab: 'keys' }] }, [readNow]];

  const state = [
    () => !(ranks.all && !ranks.known) && gauge({ key: 'known', name: ranks.known ? `${num(ranks.known)} of ${num(ranks.of)} ranks known` : 'No rank is known yet', right: ranks.at && `newest ${howOld(ranks.at, 'ago')}`, have: ranks.known, of: ranks.of }),
    () => ranks.old && h('p.quiet', 'That was a while ago. Read them again if you have done a lot of jobs since.'),
    () => !first && !none && ranks.known < ranks.of && toggle({ words: `I have no points with anybody ${ranks.known ? 'else' : 'yet'}`, line: ranks.all ? 'Those ranks count as none.' : unknown.settles > 0 ? `Settles ${plural(unknown.settles, 'job')} at once.` : null, on: ranks.all, key: 'rest', onturn: rest }),
    () => !fresh && !view.settings.game && !view.settings.gameAsked && note({ sign: 'plug', words: 'Connect the game, and money and CrimeStat fill in by themselves. Ranks still need this key.', buttons: [{ words: 'Connect to the game', go: ['settings', { tab: 'game' }] }] }),
  ];
  return {
    scene: sceneFor({ page: 'progress-read' }), sticky: true,
    head: [says, () => names.length > 0 && link({ words: `Or set ${names.length > 1 ? 'them' : 'it'} by hand`, key: 'by hand', go: byHand(names) }), () => movedNote(view, d), () => fresh && key && ladders.length > 0 && facts([{ sign: 'eye', words: withKeys(`Next: pick ${ladders[0].faction} and press ${key}`) }])],
    left: [() => (lead.key === 'read' ? block({ parts: [main(lead), h('p.quiet', 'Only if the game runs on another screen.')] }) : main(lead)), () => others.length > 0 && buttons(others), ...(narrow ? [] : state),
      () => !narrow && rows({ about: 'What is shown', look: 'one', key: 'views', open: seen?.[0] ?? 'how', rows: [['how', fresh ? 'What to read next' : 'How it goes'], ...more].map(([id, name, n]) => ({ id, name, number: n ? num(n) : null, go: () => { at.value = id; view.redraw(); } })) })],
    [view.form === 'tall' ? 'cards' : 'right']: beside,
    foot: narrow ? [...state, () => more.filter((x) => x !== seen).map(([id, words, n, content]) => fold({ words, count: n || null, key: id, look: 'head' }, content))] : [],
  };
}

/** What one has finished, to tick: the jobs that open the most others, or what is searched for, and below them what is ticked so far. */
function finished(view, { you: { did, alsoDid, open }, openers, hits }) {
  const list = kept('to tick', openers); const all = [...did, ...alsoDid]; const has = (j) => j.did || all.some((x) => x.uuid === j.uuid || x.copies?.includes(j.uuid)); const shown = hits ?? list.value; // they stay where they are while one ticks them off
  const without = (these, those) => these.filter((x) => !those.some((y) => y.uuid === x.uuid));
  const tick = (j) => async (on) => { // a job takes those along that come before it, and off again those that rest on it
    const now = await view.call('setDid', j.uuid, on); const then = [...now.did, ...now.alsoDid]; const many = (on ? without(then, all) : without(all, then)).length; const said = (on ? without(now.did, did) : without(did, now.did)).map((x) => x.uuid);
    view.toast([many > 1 ? `${plural(many, 'job')} are ${on ? "ticked off, it can't be done without the others" : "not ticked any more, they can't be done without it"}.` : on ? 'Ticked off.' : 'Not ticked any more.', effect(open, now.open)].filter(Boolean).join(' '), { undo: () => view.call('setDid', said, !on) });
  };
  const row = (j, line) => ({ id: j.uuid, name: j.title, line, number: j.asks ? num(j.asks) : null, go: ['jobs', { tab: 'job', id: j.uuid }], tick: { on: has(j), onturn: tick(j), words: `Finished: ${j.title}` } });
  return [
    h('p', 'Some jobs open only after others. Tick what you have finished.'),
    textField({ words: 'Another job', value: view.params.q ?? '', hint: 'a word of its name', key: 'which job', onvalue: (q) => view.set({ q: q || null }) }),
    rows({ about: 'Jobs you have finished', look: 'one', ...(hits ? { key: 'found', empty: 'No job has that in its name. Try one word of it.' } : { key: 'to tick' }), heads: { name: '', number: 'Jobs that ask for it' }, rows: shown.slice(0, FOUND).map((j) => row(j, hits && j.from)) }),
    shown.length > FOUND && h('p.quiet', `These are the first ${FOUND}. Add a word if yours is missing.`),
    all.length > 0 && fold({ words: 'Ticked so far', count: all.length, key: 'ticked' }, () => rows({ about: 'Ticked so far', look: 'one', key: 'ticked off', rows: all.map((j) => row(j, j.from)) })),
  ].filter(Boolean);
}
