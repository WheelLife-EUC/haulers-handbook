// One answer: the first thing to do is the large line, the other steps follow with drawings, then what else helps. Why it happens, how to avoid it and where it comes from stand folded.
import { answer, block, button, buttons, card, empty, fold, h, keys, links, main, now, otherKeys, plural, rows, tag, tiles, withKeys } from '../parts/index.mjs';
import { ABOUT, begin, borderless, cardOf, complete, hears, largeOf, nearTo, pieces, sceneBy, signOf, sourcesOf, stepsOf, stillOf } from './shared-help.mjs';

export const title = (data) => data?.answer?.title ?? 'Help';
export async function load(view) {
  const { id } = view.params; if (!id) return { answer: null };
  const [answer, { rows: all }, lends] = await Promise.all([view.call('coachAnswer', id), view.call('coachHelp', {}), cardOf(view)]); if (!answer) return { answer: null };
  const a = complete(answer, all); nearTo(a.kind); return { lends, answer: a };
}
export const live = (game, view, data) => !data.answer || hears(game) === data.lends.up;

/** What stands behind the answer: where such a thing happens. */
export function draw(view, { answer: a, lends }) {
  if (!a) return { scene: sceneBy(), about: ABOUT, head: [() => empty({ words: 'This answer is no longer in the guide', line: 'Say what happened, in your own words.', main: main({ sign: 'search', words: 'Type it', go: () => view.search() }) })] };
  const p = pieces(a, now()); const others = otherKeys([a.short, ...a.steps, a.note], a.keys); const tall = view.form === 'tall'; const narrow = view.form === 'narrow'; const doing = p.steps.length > 0;
  const good = () => [p.good && h('p', withKeys(p.dot(p.good))), others.length > 0 && rows({ about: 'More keys', key: 'more keys', look: 'one', rows: others.map((k, i) => ({ id: i, name: k.action, age: keys(k.keys) })) })];
  const first = () => begin(view, a, p, lends); const on = () => doing && p.on.length > 0 && block({ title: 'Read on', parts: links(p.on) });
  const folds = () => block({ parts: [
    a.why && fold({ words: 'Why it happens', key: 'why', look: 'head' }, () => h('p', withKeys(p.dot(a.why)))),
    a.avoid && fold({ words: "So it doesn't happen again", key: 'avoid', look: 'head' }, () => h('p', withKeys(p.dot(a.avoid)))),
    a.sources.length > 0 && fold({ words: `From ${plural(a.sources.length, 'source')}`, key: 'from', look: 'head' }, () => sourcesOf(a)),
  ] });
  return {
    scene: sceneBy(a), about: ABOUT, thing: { id: a.id, kind: 'answer', name: p.over }, fill: tall,
    head: [() => answer({ over: p.over, by: p.doubt && [tag(p.doubt, { tone: 'care' })], words: largeOf(p), rest: p.also && withKeys(p.also) })],
    left: narrow ? [() => buttons([...first(), p.second].filter(Boolean)), () => borderless(view, a.id, lends)] : [first, () => p.second && button(p.second), on, folds],
    [tall ? 'cards' : 'right']: [
      () => doing && card({ title: p.first ? 'Then' : 'Step by step', key: 'steps', size: tall && p.steps.length > 4 ? 'fill' : null, parts: stepsOf(p, { drawn: tall }) }),
      () => p.lines.length > 0 && block({ title: "If that didn't help", parts: stillOf(p) }),
      () => (p.open ? block({ title: 'Good to know', parts: good() }) : (p.good || others.length > 0) && fold({ words: p.good ? 'Good to know' : 'More keys', key: 'good', look: 'head' }, good)),
      () => !doing && p.on.length > 0 && tiles(p.on.map((r) => ({ id: r.key, name: r.words, line: r.says, sign: signOf(r), go: r.go })), { about: 'Read on', across: 2, look: 'door' }),
    ],
    foot: narrow ? [on, folds] : [], // one column: first everything one does, then what one can read
  };
}
