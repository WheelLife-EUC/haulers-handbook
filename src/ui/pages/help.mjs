// Help, Something went wrong: what the game reports stands first, else the player says it in the search field. Below that the eight troubles that happen most, and six doors to all answers.
import { answer, block, capped, card, fold, h, keys, main, note, now, plural, rows, sceneFor, steps, thing, tiles, withKeys } from '../parts/index.mjs';
import { ABOUT, LAW, PARTS, SIGNS, TROUBLE, answerAt, found, plain, sceneBy, signOf, trouble, typed, unconnected } from './shared-help.mjs';

export const title = 'What went wrong?';
const HURT = 'hurt-or-bleeding'; // the one trouble in which seconds count: its first steps stand here at once

export async function load(view) {
  const q = typed(view.params.q);
  const [help, hits, first, game, you, hurt, ...parts] = await Promise.all([view.call('coachHelp', {}), q ? view.call('coachHelp', { q }) : null, view.call('first', { all: true }), view.call('game'), view.call('you'), view.call('coachAnswer', HURT), ...PARTS.map(({ part }) => view.call('coachHelp', { part }))]);
  const wrong = [first, ...(first?.more ?? [])].filter((x) => TROUBLE.has(x?.kind)).map(({ kind, at, path, crime, what, share, help: id }) => ({ kind, at, path, crime, what, share, id }));
  const fixes = await Promise.all(wrong.map((x) => view.call('coachAnswer', x.id)));
  return {
    q, common: help.common, counts: parts.map((p) => p.total), hits: hits?.rows.map(({ id, part, title, short }) => ({ id, part, title, short })) ?? null, unconnected: unconnected(game, you),
    hurt: hurt && { id: hurt.id, title: hurt.title, why: hurt.why, steps: hurt.steps.slice(0, 2) }, wrong: wrong.map((x, i) => ({ ...x, steps: fixes[i]?.steps.slice(0, 2) ?? [] })),
  };
}

/** The key a step begins with, for the large cap beside it: "Press 4 and pick …" → '4'. */
const keyOf = (step) => /^\w+ \[([^\]]+)\]/.exec(capped(step))?.[1] ?? null;

export function draw(view, { q, common, counts, hits, hurt, wrong, unconnected }) {
  const wide = view.form === 'wide'; const narrow = view.form === 'narrow'; const type = () => view.search(q ?? ''); const fresh = !view.guided && view.me.ship == null;
  const [worst, ...others] = q ? [] : wrong.map((x) => ({ ...x, ...trouble(x, now()) })); const cap = hurt && keyOf(hurt.steps[0]);
  const often = (all) => tiles([...all.map((c) => ({ id: c.id, name: plain(c.title), sign: SIGNS[c.id] ?? 'question', go: answerAt(c.id) })), all.length % 2 && { id: 'other', name: 'Something else', sign: 'question', go: ['help', { tab: 'list', part: 'trouble' }] }].filter(Boolean), { about: 'What happens most', key: 'common', ...(wide ? { across: 4 } : { across: 2, look: 'door' }) });
  const all = () => rows({ about: 'Look something up', key: 'doors', look: 'one', rows: PARTS.map((p, i) => ({ id: p.part, name: p.name, number: counts[i], go: ['help', { tab: 'list', part: p.part }] })) });
  const large = () => {
    if (worst) return answer({ words: worst.words });
    if (!q) return answer({ words: 'Say what happened, in your own words', rest: "For example: bleeding, door won't open, ship gone, wanted." });
    return hits.length ? answer({ words: `${plural(hits.length, 'answer')} for "${q}"` }) : answer({ words: `Nothing fits "${q}"`, rest: 'Try a single word, or one of these:' });
  };
  const newcomer = () => fresh && !worst && block({ title: 'New to the game?', key: 'new', parts: h('p', 'Guide me takes you through it step by step.'), link: { sign: 'helmet', words: 'Turn on Guide me', go: async () => { await view.guide(true); view.go(['guide', {}]); } } });
  const doors = [
    () => (worst ? fold({ words: 'Look something up', key: 'doors', look: 'head' }, all) : block({ title: 'Look something up', parts: all() })),
    () => (!fresh && unconnected && block({ at: 'foot', title: 'Let the game say it', parts: h('p', 'Then this page knows when you are knocked out, wanted or low on fuel.'), link: { sign: 'plug', words: 'Connect to the game', go: ['settings', { tab: 'game' }] } })),
  ];
  return {
    scene: worst?.path ? sceneFor({ place: worst.path.split(', ')[0], system: worst.path.split(', ').at(-1) }) : worst?.kind === 'wanted' ? LAW : sceneBy(), about: ABOUT,
    head: [large, () => worst?.steps.length > 0 && steps({ rows: worst.steps.map((t) => ({ title: t })), look: 'short', about: 'What to do first' })],
    left: [
      () => (worst ? main({ sign: 'right', words: worst.button, go: answerAt(worst.id) }) : main({ sign: 'search', words: q ? 'Type something else' : 'Type it', go: type })),
      () => worst && note({ sign: 'search', words: 'Something else?', buttons: [{ words: 'Type it', go: type }] }),
      newcomer,
      ...(narrow ? [] : doors),
    ],
    right: [
      () => hits?.length > 0 && rows({ about: `Answers for ${q}`, key: 'hits', first: 5, rows: hits.map((x) => ({ id: x.id, name: plain(x.title), line: [withKeys(x.short)], sign: signOf(x), go: found(x) })) }),
      () => others.length > 0 && card({ title: 'After that', parts: rows({ about: 'What else is wrong', key: 'others', rows: others.map((x) => ({ id: x.id, name: x.words, line: [withKeys(x.steps[0])], button: { words: x.button, go: answerAt(x.id) } })) }) }),
      () => !worst && !q && hurt && card({ title: plain(hurt.title), size: 'm', line: hurt.why, link: { sign: 'list', words: 'All steps', go: answerAt(hurt.id) }, side: steps({ look: 'drawn', key: 'hurt', about: plain(hurt.title), rows: hurt.steps.map((t, i) => ({ title: t, draw: i || !cap ? thing('pen') : keys(cap, { size: 96 }) })) }) }),
      () => !hits?.length && often(worst || q ? common : common.filter((c) => c.id !== HURT)),
    ],
    foot: narrow ? doors : [], // one column: first the troubles, then what one can look up
  };
}

export const find = async (text, view) => (await view.call('coachHelp', { q: text })).rows.map((r) => ({ name: plain(r.title), line: r.short, sign: signOf(r), address: found(r) }));
