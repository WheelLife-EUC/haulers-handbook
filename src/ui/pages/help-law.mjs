// Am I wanted, and what does a crime cost me? The CrimeStat of the player first, then the nine crimes one meets most: what one did in plain words, under it the name on the terminal, and what it costs. All of them are one press away, and each has a page of its own.
import { answer, bars, block, card, facts, fold, h, howOld, kept, link, main, note, num, pick, picture, rows, span, table, word } from '../parts/index.mjs';
import { LAW, answerAt, borderless, cardOf, complete, dots, found, over, pieces, plain, stepsOf, stillOf, strange, typed } from './shared-help.mjs';

/** The nine in view, by their names in the law: a test looks each of them up. */
const NINE = {
  felony: { Sabotage: 'Damaging vital systems', Homicide: 'Killing someone on purpose' },
  misdemeanor: { 'Destruction of Vehicle': "Destroying someone else's vehicle", 'Aggravated Assault': 'Hurting someone with a weapon', 'Armistice Violation': 'Violence in an armistice zone', 'Unauthorized Computer Access': "Hacking someone else's computer", 'Property Theft': 'Taking something that is not yours' },
  impound: { 'Reckless Vehicle Operation': 'Flying dangerously around a landing pad', 'Parking Violation': 'Leaving your ship on a pad' },
};
const TROUBLE = ['in-prison', 'got-a-fine', 'guards-shoot-at-me']; // the other answers about the law, what belongs here most first; beside the field for the CrimeStat there is room for two
const WANTED = 'wanted-by-law'; // the answer with the way out
const KINDS = { felony: ['Prison', 'More that ends in prison'], misdemeanor: ['Fine', 'More that costs a fine'], impound: ['Ship taken away', 'More that costs you the ship'] };
const both = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join(''));

export const title = (data) => data?.best?.crime ?? 'Law';
export async function load(view) {
  const { id = null, show = null, kind = null, where = null } = view.params; const q = typed(view.params.q); const [all, game, you, { rows: help }] = await Promise.all([view.call('law'), view.call('game'), view.call('you'), view.call('coachHelp', {})]); const now = game.now?.crime ?? null;
  const crime = now != null ? { is: now, live: true, at: null } : { is: you.crime ?? null, live: false, at: you.crime == null ? null : you.told?.crime ?? null, law: you.told?.law ?? null }; const wanted = crime.is > 0;
  const hits = q && all.length ? await view.call('law', { q }) : []; const named = hits.filter((c) => c.crime === q && (!id || c.aka === id)); const best = named.find((c) => c.where.includes(where ?? 'UEE')) ?? named[0] ?? hits[0] ?? null; const others = hits.filter((c) => c !== best);
  const open = q ? null : (show === 'out' && wanted) || (show === 'all' && all.length) || ['costs', 'how'].includes(show) ? show : wanted ? 'out' : 'costs';
  return {
    crime, q, open, best, count: all.length, places: [...new Set(all.flatMap((c) => c.where))], kinds: Object.keys(KINDS).map((k) => [k, all.filter((c) => c.kind === k).length]),
    common: all.filter((c) => c.kind !== 'impound' && c.where.includes('UEE')).reduce((most, c) => (c.where.length > most.length ? c.where : most), []), way: open === 'out' ? complete(await view.call('coachAnswer', WANTED), help) : null, lends: open === 'out' ? await cardOf(view) : null, now: Date.now(), strange: best ? strange([best.note], help) : [], zone: help.find((r) => r.id === 'armistice-zone')?.short ?? null,
    nine: Object.fromEntries(Object.entries(NINE).map(([k, names]) => [k, Object.keys(names).map((name) => all.find((c) => c.kind === k && c.crime === name)).filter(Boolean)])), trouble: TROUBLE.slice(0, wanted ? 1 : crime.live ? 3 : 2).filter((x) => x !== 'in-prison' || best?.kind !== 'felony').flatMap((x) => help.filter((r) => r.id === x).map((r) => ({ id: r.id, title: r.title }))),
    list: open === 'all' ? all.filter((c) => (!kind || c.kind === kind) && (!where || c.where.includes(where))) : !best ? [] : others.length ? others : all.filter((c) => c.kind === best.kind && JSON.stringify(at(c)) !== JSON.stringify(at(best))), also: others.length > 0,
  };
}
export const live = (game, view, data) => (game.now?.crime ?? null) === (data.crime.live ? data.crime.is : null);

const held = (c) => Number(/held for (\d+) minutes/.exec(c.note)?.[1] ?? 0) || null;
const cost = (c) => (c.kind === 'felony' ? span(c.prison * 1000) : c.kind === 'impound' && held(c) ? `${held(c)} min and ${num(c.fine)}` : num(c.fine));
/** What a crime is, and what else to know about it. How long the ship is held stands beside the fine; where each of its goods is banned, and a long list of them, in the card of the goods. */
function says(c) {
  let all = (c.note ?? '').replace(/ ?Your ship is held for \d+ minutes\./, ''); if (c.goods.length) all = all.replace(/ \([^)]*\)/g, ''); if (c.goods.length > 4) all = all.replace(/: [^:]*\.$/, '.');
  const what = /^.*?\.(?= |$)/.exec(all.replace(/\d\.\d/g, (n) => n.replace('.', '\u0001')))?.[0].length ?? all.length; return [all.slice(0, what), all.slice(what).trim()];
}
/** Where it counts, only where that is not everywhere under the common law. */
function placed(c, common) { const less = common.filter((p) => !c.where.includes(p)); return !c.where.includes('UEE') ? `Only in ${both(c.where)}.` : less.length ? `Not in ${both(less)}.` : null; }
/** One name can stand for two crimes, and one crime can cost more in one place: the address says which. */
const at = (c) => ['help', { tab: 'law', q: c.crime, id: c.aka, where: c.where.includes('UEE') ? null : c.where[0] }];

export function draw(view, d) {
  const { form, params } = view; const { crime, open, best } = d; const narrow = form === 'narrow'; const wanted = crime.is > 0; const known = crime.is != null;
  const large = best ? { over: best.crime, number: best.kind === 'felony' ? span(best.prison * 1000) : num(best.fine), unit: { felony: 'in prison', misdemeanor: 'aUEC fine', impound: `aUEC, and your ship is held${held(best) ? ` for ${held(best)} min` : ''}` }[best.kind], rest: dots(d.strange)(says(best)[0]) }
    : d.q ? { words: `No crime fits "${d.q}"`, rest: 'Try one word, such as theft, murder or SLAM.' }
      : open === 'all' ? { words: `All ${num(d.count)} crimes`, rest: 'Prison means a felony, a fine means a misdemeanor.' }
        : open === 'how' ? { words: 'How fines and prison work', rest: 'A new fine is cheaper for a short time, so pay it soon.' }
          : !known ? { words: 'Are you wanted?', rest: 'Your visor shows your CrimeStat, your wanted level from 1 to 5.' }
            : wanted ? { words: crime.at ? `You were wanted ${howOld(crime.at, 'ago')}: CrimeStat ${crime.is}` : `You are wanted: CrimeStat ${crime.is}`, rest: 'Guards turn on you, and some jobs are closed.' }
              : { words: crime.at ? `You had no CrimeStat ${howOld(crime.at, 'ago')}` : 'You have no CrimeStat', rest: 'It is your wanted level, from 1 to 5.' };
  const noted = kept('noted', null); const words = (n) => (n ? `Noted: CrimeStat ${n}.` : 'Noted: no CrimeStat.');
  const tell = async (n) => { const undo = () => view.call('setCrime', crime.is, { at: crime.at, law: crime.law }); noted.value = { is: n, undo }; await view.call('setCrime', n); if (!narrow) view.toast(words(n), { undo }); };
  const said = () => narrow && noted.value?.is === crime.is && note({ sign: 'check', key: 'noted', words: words(crime.is), buttons: [{ words: 'Undo', go: noted.value.undo }] }); // in a small window the note of the frame would lie on what comes next
  const numbers = pick({ about: 'Your CrimeStat', key: 'crime', look: 'numbers', value: crime.is, rows: [0, 1, 2, 3, 4, 5].map((n) => ({ value: n, words: String(n) })), onpick: (n) => (n === crime.is ? null : tell(n)) });
  const counts = { words: 'What counts as a crime', go: found({ id: 'what-is-a-crime', part: 'know' }) }; const pay = { words: 'How do I pay a fine?', sign: 'coin', go: answerAt('pay-fine') };
  const doors = [wanted && ['out', 'What to do now', 'wanted'], ['costs', 'What a crime costs', 'coin'], d.count > 0 && ['all', `All ${num(d.count)} crimes`, 'list'], ['how', 'How fines and prison work', 'question']].filter(Boolean);
  const show = (id) => view.set({ show: id, q: null, id: null, kind: null, where: null });
  return {
    scene: LAW, about: { about: 'the law', title: 'How the law works', lines: ['A felony means prison once you are caught, a misdemeanor costs a fine. UEE law is the common law of the United Empire of Earth.', 'Fines are in aUEC and worked out from the game files, so the game itself may ask for something else.', "How much a crime adds to your CrimeStat, your wanted level from 1 to 5, isn't in the files.", d.zone && [h('b', 'Armistice zone: '), d.zone]].filter(Boolean).map((l) => h('p', l)) },
    head: [() => answer(large)],
    left: [
      () => (best ? main(best.kind === 'felony' ? { words: "I'm in prison", sign: 'lock', go: answerAt('in-prison') } : pay) : open === 'all' || d.q ? main({ words: 'Find a crime', sign: 'search', go: () => view.search('') }) : open === 'out' ? [over(view, WANTED, d.lends), borderless(view, WANTED, d.lends)] : open === 'how' ? main(pay) : known && main({ ...counts, sign: 'question' })),
      () => (open === 'costs' || open === 'out') && !crime.live && [known ? block({ title: 'Has it changed?', key: 'changed', parts: numbers }) : [numbers, link(counts)], said()],
      () => (narrow ? pick({ about: 'Law', key: 'show', value: open, rows: doors.map(([value, words]) => ({ value, words })), onpick: show }) : rows({ about: 'Law', key: 'show', look: 'one', open, rows: doors.map(([id, name, sign]) => ({ id, name, sign, go: () => show(id) })) })),
      () => open === 'all' && block({ title: 'Only some of them?', key: 'only', parts: [
        pick({ about: 'What it costs you', key: 'kind', free: true, value: params.kind ?? null, rows: d.kinds.map(([value, count]) => ({ value, words: KINDS[value][0], count })), onpick: (kind) => view.set({ kind }) }),
        pick({ about: 'Where', key: 'where', look: 'menu', free: true, value: params.where ?? null, rows: d.places.map((p) => ({ value: p, words: p === 'UEE' ? 'UEE, the common law' : p })), onpick: (where) => view.set({ where }) }),
      ] }),
      () => !narrow && open !== 'all' && trouble(d),
      () => !narrow && unsure(open, d),
    ],
    cards: { all: listed, how, costs, out }[open]?.(view, d) ?? (best ? alone(view, d) : []),
    foot: narrow ? [() => trouble(d), () => unsure(open, d)] : [],
  };
}
const unsure = (open, d) => open === 'costs' && d.count > 0 && block({ at: 'foot', parts: note({ sign: 'info', line: 'The game itself may ask for something else.' }) });
const trouble = (d) => d.trouble.length > 0 && block({ title: 'In trouble?', key: 'trouble', parts: rows({ about: 'Trouble with the law', key: 'trouble', look: 'one', rows: d.trouble.map((r) => ({ id: r.id, name: plain(r.title), go: answerAt(r.id) })) }) });

/** The nine, side by side by what they cost. */
function costs(view, d) {
  if (!d.count) return [() => note(view.missing('law') === 'never' ? { sign: 'warn', words: 'The list of crimes could not be loaded.', line: 'Check that this PC is online, then try again.', buttons: [{ words: 'Try again', sign: 'again', go: () => view.call('refresh') }] } : { sign: 'clock', words: 'The list of crimes is on its way.', line: 'It comes in by itself, this page fills in then.' })];
  const wide = view.form === 'wide'; const [prison, fines, ship] = ['Ends in prison', 'Costs a fine, in aUEC', 'Costs you the ship for a while'];
  const compared = (about, kind) => bars({ look: 'wide', about, key: kind, rows: d.nine[kind].map((c) => ({ id: c.crime, name: NINE[kind][c.crime], words: c.crime, value: c.prison ?? (kind === 'impound' ? held(c) : c.fine), number: cost(c), go: at(c) })) });
  return [
    () => card({ title: prison, key: 'prison', parts: [compared(prison, 'felony'), wide && block({ title: ship, parts: compared(ship, 'impound') })], side: view.form === 'tall' && picture({ name: 'bunker' }) }),
    () => card({ title: fines, key: 'fines', parts: compared(fines, 'misdemeanor') }),
    () => !wide && card({ title: ship, key: 'ship', parts: compared(ship, 'impound') }),
  ];
}

/** The way out, as in the answer "I'm wanted by the law". */
function out(view, { way: a, now }) {
  const p = { ...pieces(a, now), steps: a.steps, start: 1, shown: a.steps.length };
  return [
    () => card({ title: 'Step by step', key: 'steps', parts: [stepsOf(p, { drawn: view.form === 'tall', warning: a.avoid })] }),
    () => block({ title: "If that didn't help", parts: stillOf(p) }),
  ];
}

const line = (c, d) => [says(c)[0], placed(c, d.common)].filter(Boolean).join(' ');
const crimes = (all, d, first) => rows({ look: 'tall', about: 'Crimes', key: 'crimes', first, empty: 'No crime fits.', rows: all.map((c) => ({ id: `${c.crime} ${c.aka}`, name: c.crime, line: line(c, d), number: cost(c), unit: c.kind === 'felony' ? null : 'aUEC', go: at(c) })) });
const whole = (words) => words.replace(/ /g, '\u00a0'); // a time never breaks inside a narrow column
/** The opened list: what each costs in columns of their own, and each sorts by a press on its head. A column that would be empty, or say the same in every row, stays away. */
function listed(view, d) {
  const all = d.list; const kinds = new Set(all.map((c) => c.kind)); const heads = [{ id: 'name', words: 'Crime' }, (kinds.size > 1 || kinds.has('impound')) && { id: 'kind', words: 'Kind' }, all.some((c) => c.fine != null) && { id: 'fine', words: 'Fine, in aUEC', side: 'right' }, kinds.has('felony') && { id: 'prison', words: 'Prison', side: 'right' }].filter(Boolean);
  return [() => card({ key: 'crimes', parts: table({ about: 'Crimes', key: 'every crime', first: kinds.size > 1 ? 7 : 8, heads, empty: 'No crime fits.', rows: all.map((c) => ({ id: `${c.crime} ${c.aka}`, go: at(c), cells: {
    name: { words: c.crime, value: c.crime, line: line(c, d) }, kind: { words: KINDS[c.kind][0], value: KINDS[c.kind][0], line: held(c) && `for ${held(c)} min` }, fine: { words: c.fine, value: c.fine, line: c.kind === 'impound' && 'to get it back' },
    prison: { words: c.prison && whole(span(c.prison * 1000)), value: c.prison, line: c.prison && whole(`${num(c.prison)} merits`) } } })) }) })];
}

/** One crime by itself: which goods it is about, where it counts, and what else fits. */
function alone(view, d) {
  const c = d.best; const common = d.common.filter((p) => p !== 'UEE'); const more = c.where.filter((p) => p !== 'UEE'); const where = !c.where.includes('UEE') ? { words: `Only in ${both(c.where)}` } : { words: 'Under UEE law, the common law', more: common.every((p) => c.where.includes(p)) ? null : `and in ${both(more)}` };
  return [
    () => card({ title: 'Good to know', key: 'known', facts: [
      { sign: 'pin', ...where }, ...says(c)[1].split(/(?<=\.) /).filter(Boolean).map((words) => ({ sign: 'info', words })),
      c.kind === 'felony' ? { sign: 'clock', words: `${num(c.prison)} merits`, more: ', and one merit is one second' } : c.kind === 'misdemeanor' && { sign: 'clock', words: 'A new fine is cheaper for a short time, so pay it soon' }, { sign: 'question', words: 'The game itself may ask for something else' },
    ].filter(Boolean) }),
    () => c.goods.length > 0 && card({ title: `${num(c.goods.length)} kinds of goods`, key: 'goods', parts: facts(c.goods.map((g) => ({ words: g.name, more: c.where.every((p) => g.where.includes(p)) ? null : placed(g, c.where) })), { most: 6, key: 'goods' }) }),
    () => d.list.length > 0 && card({ title: d.also ? 'Also fits' : KINDS[c.kind][1], key: 'more', parts: crimes(d.list, d, c.goods.length ? 3 : 5) }),
  ];
}

/** What everybody asks once: a question each, and one answer open at a time. */
function how(view, d) {
  const areas = d.common.filter((p) => p !== 'UEE'); const guide = (words, id) => link({ words, go: ['help', { tab: 'guide', id }] });
  return [() => card({ key: 'how', parts: [
    ['What if I pay late?', 'It costs the amount in the list and counts as more serious. Late fines add up to a CrimeStat, heavy ones faster. Paying them or serving your time in prison takes it away again.', guide('More about CrimeStat', 'CrimeStat')],
    ['What raises my CrimeStat?', ['A crime in ', word('monitored space', { of: 'Monitored space and comm array' }), ". How much it adds isn't in the game's files."]],
    ['My ship was taken away', ['You get it back by paying the fine at a ship terminal (', word('ASOP'), ').']],
    ['My ship was stolen', 'Report it at a ship terminal. Until then its crimes can count as yours.'],
    ['Whose law counts?', `UEE law is the common law of the United Empire of Earth.${areas.length ? ` It also applies in areas run by ${both(areas)}.` : ''} Places that are named nowhere here have no crimes on file.`],
    ['How does prison work?', 'One merit is one second of your time, says the Star Citizen Wiki. You get out sooner by mining and by repairing things there. Violence and trying to escape add time.', guide('Prison, and the ways out', 'Klescher Rehabilitation Facility (Aberdeen)')],
  ].map(([words, text, to], i) => fold({ words, key: words, look: 'head', set: 'how', open: i === 0 }, () => [h('p', text), to])) })];
}

export const find = (text, view) => view.call('law', { q: text }).then((all) => all.map((c) => ({ name: c.crime, sign: 'wanted', line: [says(c)[0], placed(c, [])].filter(Boolean).join(' '), address: at(c) })));
