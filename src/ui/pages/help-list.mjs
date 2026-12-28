// All answers of one kind: at the left what one can pick, at the right the picked one with its steps. A word is explained at once, and stands under its letter.
import { answer, block, buttons, card, fold, h, kept, links, main, note, now, num, pick, plural, rows, tag, tiles, withKeys } from '../parts/index.mjs';
import { ABOUT, PARTS, SIGNS, answerAt, begin, borderless, cardOf, complete, hears, kindAsks, kindName, largeOf, nearTo, partName, pieces, plain, sceneBy, signOf, sourcesOf, stepsOf, stillOf, typed } from './shared-help.mjs';

const FIRST = 'scu'; // the word that is explained when none was asked for: it stands on nearly every page
const letter = (title) => (/^[a-z]/i.test(title) ? title[0].toUpperCase() : title[0]);
const byName = (a, b) => a.title.localeCompare(b.title, 'en', { numeric: true, sensitivity: 'base' });

export const title = (data) => (data?.own && data.shown ? plain(data.shown.title) : data?.heading ?? 'Help');
export async function load(view) {
  const { id = null } = view.params; const q = typed(view.params.q);
  const [{ rows: all, common }, hits, game, lends] = await Promise.all([view.call('coachHelp', {}), q ? view.call('coachHelp', { q }) : null, view.call('game'), cardOf(view)]);
  const asked = all.find((r) => r.id === id); const own = !!asked && (!hits || hits.rows.some((r) => r.id === id)); // what was open before a word was typed goes when the word is about something else
  const part = asked?.part ?? PARTS.find((p) => p.part === view.params.part)?.part ?? 'trouble'; const often = common.map((c) => c.id); const first = (r) => (often.includes(r.id) ? often.indexOf(r.id) : often.length);
  const of = all.filter((r) => r.part === part); const kinds = [...new Set(of.map((r) => r.kind).filter(Boolean))].map((kind) => ({ kind, count: of.filter((r) => r.kind === kind).length }));
  const words = part === 'word' && !q; const start = game.now?.ship?.pilot && kinds.some((k) => k.kind === 'my ship') ? 'my ship' : kinds[0]?.kind ?? null; // who sits in a pilot's seat has trouble with the ship, everybody else with themselves
  const kind = asked?.kind ?? (kinds.some((k) => k.kind === view.params.kind) ? view.params.kind : start);
  const letters = words ? [...new Set([...of].sort(byName).map((r) => letter(r.title)))] : null; const chosen = letters?.includes(view.params.letter) ? view.params.letter : null;
  const at = words ? (asked ? letter(asked.title) : chosen ?? letter((of.find((r) => r.id === FIRST) ?? of[0]).title)) : null;
  const list = hits ? hits.rows : words ? of.filter((r) => letter(r.title) === at).sort(byName) : of.filter((r) => r.kind === kind || !kind).sort((a, b) => first(a) - first(b));
  const open = own ? asked.id : (words && !chosen ? FIRST : list[0]?.id) ?? null; const shown = open && await view.call('coachAnswer', open); nearTo(kind);
  return {
    q, part, kind, kinds, lends, letters, letter: at, own, gone: !!id && !asked, heading: hits ? `${plural(hits.rows.length, 'answer')} for "${q}"` : kindAsks(part, kind) ?? partName(part),
    list: list.map(({ id, title, part }) => ({ id, title, part })), common: hits?.rows.length === 0 ? common.map((c) => ({ id: c.id, title: c.title })) : null,
    shown: shown && complete(shown, all),
  };
}
export const live = (game, view, data) => hears(game) === data.lends.up; // what one reads does not change because one sits down in the ship

/** "How do I refuel, repair and reload my ship?" under the heading "How do I use my ship?": "Refuel, repair and reload my ship". */
const inList = (r) => { const does = /^How do I (.+)\?$/.exec(r.title)?.[1]; return does ? does[0].toUpperCase() + does.slice(1) : plain(r.title); };

/** How many rows stand there at once: as many as one reads at a look, by their words. */
const fitting = (all, room) => { let left = room; const n = all.findIndex((r) => (left -= inList(r).split(' ').length) < 0); return n < 0 ? Infinity : n; };

export function draw(view, d) {
  const { form } = view;
  if (d.common) return { scene: sceneBy(), about: ABOUT, head: [() => answer({ words: `Nothing fits "${d.q}"`, rest: 'Try a single word, or one of these:' })], left: [() => main({ sign: 'search', words: 'Type something else', go: () => view.search(d.q) })], right: [() => tiles(d.common.map((c) => ({ id: c.id, name: plain(c.title), sign: SIGNS[c.id] ?? 'question', go: answerAt(c.id) })), { about: 'What happens most', look: 'door' })] };
  const { own, shown: a } = d; const open = form === 'narrow' && !own ? null : a?.id ?? null; const go = (r) => (r ? () => view.set({ id: r.id }) : null);
  const rest = d.q ? [] : d.kinds.filter((k) => k.kind !== d.kind); const most = d.letters ? 13 : fitting(d.list, rest.length ? 60 : 90);
  const top = kept('first of the list', null); const place = (id) => d.list.findIndex((r) => r.id === id); if (top.value == null) top.value = own && place(a.id) >= most ? a.id : ''; // who came here for one far down in the list has it at the top, and there it stays
  const from = Math.max(0, place(top.value)); const list = [...d.list.slice(from), ...d.list.slice(0, from)]; const at = list.findIndex((r) => r.id === open); const first = list.length > most + 2 ? Math.max(most, at + 1) : Infinity; // a button for one or two more would be as high as they are
  return {
    scene: sceneBy(d.q ? {} : d), about: ABOUT, thing: own && a && { id: a.id, kind: 'answer', name: plain(a.title) },
    lists: { open, back: { words: 'Back to the list', go: () => view.set({ id: null, part: d.part, kind: d.kind, letter: d.letter }), previous: go(list[at - 1]), next: at < 0 ? null : go(list[at + 1]) } },
    head: [() => d.gone && note({ sign: 'question', words: 'This answer is no longer in the guide.', line: 'Here are the others.' })],
    left: [
      () => answer({ at: 'column', level: own ? 2 : 1, words: d.heading }),
      () => form === 'narrow' && !own && main({ sign: 'search', words: d.q ? 'Type something else' : 'Type it', go: () => view.search(d.q ?? '') }), // in the others the button of the picked answer stands beside the list
      () => d.letters && pick({ look: 'numbers', about: 'First letter', key: 'letter', value: d.letter, rows: d.letters.map((l) => ({ value: l, words: l })), onpick: (l) => view.set({ id: null, letter: l }) }),
      () => rows({ about: d.heading, key: 'answers', look: 'one', open, first, rows: list.map((r) => ({ id: r.id, sign: d.q ? signOf(r) : null, name: d.q ? plain(r.title) : inList(r), go: go(r) })) }),
      () => d.part === 'friends' && !d.q && links([{ words: 'Split the money', sign: 'coin', go: ['progress', { tab: 'split' }] }]),
      () => rest.length > 0 && block({ title: 'Something else?', parts: rows({ about: 'Other kinds', key: 'kinds', look: 'one', rows: rest.map((k) => ({ id: k.kind, name: kindName(k.kind), number: num(k.count), go: ['help', { tab: 'list', part: d.part, kind: k.kind }] })) }) }), // a page of its own: these stand low, and what they bring stands at the top
    ],
    ...(a ? picked(view, a, own ? 1 : 2, d.lends) : {}),
  };
}

/** The picked answer: the same pieces as on its own page, but fewer in view, because the list stands beside it. */
function picked(view, a, level, lends) {
  const p = pieces(a, now(), { most: 54, least: 3 }); const doing = p.steps.length > 0; const word = a.part === 'word'; const long = !doing && !word && p.large.length > 84;
  const from = () => a.sources.length > 0 && fold({ words: `From ${plural(a.sources.length, 'source')}`, key: 'from', look: 'head' }, () => sourcesOf(a));
  return {
    right: [
      () => (word ? answer({ at: 'scene', level, words: a.title, rest: withKeys(a.short), lines: [a.note && withKeys(a.note)] })
        : answer({ at: 'scene', level, over: p.over, by: p.doubt && [tag(p.doubt, { tone: 'care' })], words: long ? null : largeOf(p), rest: long ? withKeys(p.large) : null, lines: [p.also && withKeys(p.also)] })),
      () => [buttons([...begin(view, a, p, lends), p.second].filter(Boolean)), borderless(view, a.id, lends)],
      () => !doing && p.on.length > 0 && tiles(p.on.slice(0, 2).map((r) => ({ id: r.key, name: r.words, line: r.says, sign: signOf(r), go: r.go })), { about: 'Read on', look: 'door' }),
      () => !doing && block({ parts: from() }),
    ],
    cards: doing ? [ // in a wide window the folds stand beside the steps, high up on the picture: there they need a ground of their own
      () => card({ title: p.first ? 'Then' : 'Step by step', key: 'steps', parts: stepsOf(p, { drawn: view.form === 'tall' }) }),
      () => (view.form === 'wide' ? card : block)({ key: 'more', parts: [
        a.still.length > 0 && fold({ words: "If that didn't help:", count: `${plural(a.still.length, 'more thing')} to try`, key: 'help', look: 'head' }, () => stillOf({ ...p, lines: a.still, more: [] })),
        a.note && fold({ words: 'Good to know', key: 'good', look: 'head' }, () => h('p', withKeys(p.dot(a.note)))),
        a.why && fold({ words: 'Why it happens', key: 'why', look: 'head' }, () => h('p', withKeys(p.dot(a.why)))),
        a.avoid && fold({ words: "So it doesn't happen again", key: 'avoid', look: 'head' }, () => h('p', withKeys(p.dot(a.avoid)))),
        p.on.length > 0 && fold({ words: 'Read on', key: 'on', look: 'head' }, () => links(p.on)),
        from(),
      ] }),
    ] : null,
  };
}

export const find = async (text, view) => (await view.call('coachHelp', { q: text })).rows.map((r) => ({ name: plain(r.title), line: r.short, sign: signOf(r), address: ['help', { tab: 'list', part: r.part, id: r.id }] }));
