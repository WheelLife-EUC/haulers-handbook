// Guide me, the plan: what fits into the time one has. Every piece stands on one line of time, so the evening can be seen.
import { answer, block, card, h, main, minutes, note, pick, picture, plan, plural, rows, small } from '../parts/index.mjs';
import { TIMES, adviceGo, advicePicture, count, gone, jump, leads, sentences, turned, withKind } from './shared-guide.mjs';
import { source } from './shared-earn.mjs';

export const title = 'What can I do in the time I have?';
const ROOM = { two: 206, one: 156 }; // words of the page itself, so that fewer than 250 are in view in two columns and fewer than 200 in one
const ONCE = /only once/; // that one cannot do it again always stands beside what it pays
const HOW_LONG = { 30: 'Half an hour is', 60: 'An hour is', 120: 'Two hours are', 240: 'Four hours are' };

export async function load(view) {
  const c = await view.call('coach'); const p = await view.call('coachPlan', Number(view.params.minutes) || c.me.minutes || 60);
  const items = await withKind(view, p.items); const advice = c.advice.filter((a) => !a.way || !p.items.some((x) => x.way === a.way)); const [also = null, ...others] = await withKind(view, advice);
  return { ...turned(c), of: c.of, home: c.me.home, minutes: p.minutes, spare: p.spare, items, step: c.step && { id: c.step.id, title: c.step.title, minutes: c.step.minutes }, also, others };
}

export function draw(view, d) {
  if (!d.of) return gone();
  const room = ROOM[view.form === 'narrow' ? 'one' : 'two'];
  const [first] = d.items; const long = HOW_LONG[d.minutes] ?? `${minutes(d.minutes)} is`; const step = ['guide', {}]; const work = (x) => (x.way ? adviceGo(x) : null);
  const [words, rest, press] = first ? [`${long} enough for ${plural(d.items.length, d.items.every((x) => x.step) ? 'step' : 'thing')}`, d.spare > 0 ? `${minutes(d.spare)} ${d.spare === 1 ? 'is' : 'are'} left over.` : 'Nothing is left over.', { words: 'Start with the first', sign: 'arrow', go: work(first) ?? step }]
    : d.step ? [`${long} too short for your next step`, `"${d.step.title}" needs about ${minutes(d.step.minutes)}.`, { words: 'Show me the step anyway', go: step }]
      : [`${long} too short for what is open to you`, 'With more time there is more to do.', { words: 'See what pays', go: ['jobs', { tab: 'ways' }] }];
  const steps = (x) => (x.step === d.step?.id ? step : async () => { await jump(view, { id: x.step, title: x.title }, d.step)(); view.go(step); });
  const off = !d.on && (first ? first.step : d.step); // the first press would lead to a step, and the steps are off

  const times = () => block({ title: 'How long do you have?', level: 2, parts: [pick({ about: 'How long do you have?', look: view.form === 'narrow' ? 'chips' : 'tiles', key: 'time', rows: TIMES.map(([value, name]) => ({ value, words: name })), value: d.minutes, onpick: async (value) => { await view.call('coachSet', { minutes: value }); if (view.params.minutes) view.set({ minutes: null }); } })] });
  const pieces = () => first && card({ key: 'plan', parts: [plan({ minutes: d.minutes, items: d.items.map((x) => ({ title: x.title, minutes: x.minutes, why: why(x), go: work(x) ?? (x.step ? d.on && steps(x) : x.go && (x.go.screen === 'search' && !x.go.params?.q && !x.go.params?.id ? ['sell', { tab: 'have' }] : adviceGo(x))) })) })] });
  // Beside a long plan the advice says only what it brings, the reason stands on its own page
  const told = sentences(d.also?.why); const once = (list) => list.find((x) => ONCE.test(x)); const reasons = [...new Set(d.also?.way ? [[told.at(-1), once(told)].filter(Boolean).join(' '), d.also.pays && source(d.also.pays), told[0]].filter(Boolean) : told)]; const show = d.also && (d.also.way ? 'Show me how' : leads(d.also.go)); const why = (x) => { const all = sentences(x.why); return x.way && [...new Set([all[0], once(all)])].filter(Boolean).join(' '); }; // the last sentence about a way is what it brings, and in how long
  const much = count(words, rest, press.words, 'How long do you have?', TIMES.map(([, name]) => name), d.minutes > 60 ? 'now 1 h 2 h 3 h 4 h' : 'now 15 30 45 60 min', d.items.slice(0, 8).map((x) => [x.title, minutes(x.minutes), why(x)]), d.items.length > 8 && 'Show 9 more', 'Also worth your time', d.also?.text, show, d.others.length > 0 && '2 more'); const lines = [3, 2, 1].map((n) => reasons.slice(0, n)).find((some, i) => i === 2 || much + count(some) <= room);
  const others = d.others.length > 0 && { words: much + count(lines) <= room ? `${d.others.length} more` : 'More', key: 'more advice', go: (e) => small({ at: e.currentTarget, title: 'Also worth your time', content: rows({ about: 'Also worth your time', key: 'others', rows: d.others.map((a) => ({ id: a.text, name: a.text, line: a.why, go: adviceGo(a) })) }) }) };
  const also = () => (d.also ? card({ key: 'also', size: 's', title: 'Also worth your time', says: name, line: says, link: [{ words: show, go: adviceGo(d.also) }, others].filter(Boolean), side: view.size > 1 ? null : picture({ name: haul ? 'crates' : advicePicture(d.also) }) })
    : view.missing('jobs') === 'coming' && note({ sign: 'clock', words: 'What else pays well comes with the jobs, in about half a minute.' }));
  const rank = /^One more job makes you (.+)$/.exec(d.also?.text ?? '')?.[1]; const name = rank ?? d.also?.text; const says = rank ? [h('b', 'One more job'), ...lines] : lines; const haul = /cargo|haul|courier|deliver/i.test(`${d.also?.text} ${d.also?.why}`); // the rank is what one gets, so it stands large, and the picture shows the work for it
  const beside = view.form === 'wide' && first && d.also; // a low window has no room under the plan
  return {
    scene: 'outpost', low: true, sticky: true,
    head: [() => answer({ words, rest })],
    left: [() => main(off ? { words: 'Turn it on', sign: 'helmet', go: () => view.guide(true) } : press), times,
      () => beside && block({ title: 'Also worth your time', level: 2, parts: [rows({ about: 'Also worth your time', key: 'also', rows: [{ id: 'also', name, line: says.slice(0, 2), go: adviceGo(d.also) }] })], link: others || null })],
    right: [pieces, !beside && also],
  };
}
