// How do I earn money now, with what I have? The way that suits best in one sentence, all others with their pay on one scale, as they suit one or by the hour, and the next one that is nearly open.
import { a, answer, ASK, besides, block, buttons, buyAt, card, clock, empty, facts, fold, h, howOld, kept, link, main, minutes, num, pick, picture, ranges, short, tabs, texts, UNKNOWN } from '../parts/index.mjs';
import { count } from './shared-jobs.mjs';
import { check, costs, shortOf, danger, forTime, ground, hourly, inLine, once, pay, picked, source, speaks, unsaid, untold, wayGo, worth } from './shared-earn.mjs';

export const title = 'How do I earn money?';
export async function load(view) {
  const [ways, coach, game] = await Promise.all([view.call('coachWays', picked(view.params)), view.call('coach'), view.call('game')]);
  return { ways, counts: view.missing('jobs') ? null : await count(view), me: coach.me, log: coach.log, kinds: coach.kinds, tells: game.on && !['off', 'asleep', 'odd', 'key', 'wrong', 'unset'].includes(game.state) };
}
export const find = (text, view, { ways }) => ways.rows.filter((w) => w.name.toLowerCase().includes(text.toLowerCase())).map((w) => ({ name: w.name, sign: 'coin', line: w.pays ? `${pay(w.pays)} aUEC` : '', address: wayGo(w, view.params) }));

const TIMES = [30, 45, 60, 120, 240];
const DANGERS = ['Least danger', 'A little danger', 'Some danger', 'A lot of danger'];
const CREWS = [['alone', 'Alone'], ['friends', 'With friends'], ['either', 'Alone or with friends']];
/** The four things one can pick. What the player told Guide me counts until they touch it here, and one press takes all of it back. */
function choices(view, { me, kinds }, plain = false) {
  const own = { kind: null, minutes: null, crew: me.crew ?? 'alone', risk: me.risk ?? null }; const touched = picked(view.params); const now = { ...own, ...touched };
  const one = (name, about, rows) => pick({ about, look: 'menu', key: name, value: now[name], rows: rows.map(([value, words]) => ({ value, words })), onpick: (v) => view.set({ [name]: v === own[name] ? null : v }) });
  return block({ title: 'What fits you?', key: 'choices', parts: [buttons([
    one('kind', 'Kind of work', [[null, 'Any kind'], ...kinds.map((k) => [k.id, k.name])]), one('minutes', 'Time you have', [[null, 'Any time'], ...TIMES.map((m) => [m, minutes(m)])]),
    one('crew', 'Who comes along', CREWS), one('risk', 'Danger you accept', [...DANGERS.map((words, i) => [i + 1, words]), [me.risk == null ? null : 5, 'Any danger']]),
  ]), !plain && Object.keys(touched).length > 0 && link({ words: 'Clear all filters', sign: 'close', key: 'untouched', go: () => untouched(view) })] });
}
const untouched = (view) => view.set({ kind: null, minutes: null, crew: null, risk: null });

/** What a way that is not open yet lacks, in a few words. The whole sentence, with place and age, stands on its own page. */
const lacks = ({ need, missing }) => (need.what === 'money' && need.short ? `${num(shortOf(need))} aUEC short` : need.what === 'money' && need.total ? `${num(costs(need))} aUEC to start` : missing[0]);
const gap = (w) => (w.need.what === 'money' ? w.need.short ?? w.need.total : Infinity);
/** What the money is for: the first thing one has to get, where, and what it costs. */
const buys = ({ things: [t] }) => (t ? [{ sign: /^item\|/.test(t.id) ? 'shop' : 'ship', words: `${t.how === 'rent' ? 'Rent' : 'Buy'} ${a(t.name)} at ${buyAt(t)}` }, { sign: 'wallet', words: `${num(t.price)} ${t.how === 'rent' ? 'a day' : 'aUEC'}, ${howOld(t.updatedAt)}` }] : null);
const few = (n, one, more) => `${num(n)} ${n === 1 ? one : more}`;
const ENDS = { from: 5000, to: 5000000, scale: 'tens', marks: [10000, 100000, 1000000] }; // one round pays between 8,600 and more than three million

/** What came in since the helper knows the money. Not a word before two amounts are known. */
function earned(view, log, tells) {
  const all = log?.list.length > 1 && fold({ words: 'All amounts so far', key: 'amounts' }, () => texts(log.list.slice(-10).reverse().map((x) => ({ bold: num(x.money), words: howOld(x.at, 'ago') }))));
  if (log?.gained) return [besides({ number: num(Math.abs(log.gained)), words: `aUEC ${log.gained > 0 ? 'more' : 'less'} since ${clock(log.since)}`, line: log.perHour > 0 ? `about ${num(Math.round(log.perHour / 100) * 100)} an hour` : null }), all];
  const told = view.me.live || tells ? [h('p.quiet', 'After your next job you see here what it earned you.')] : [h('p.quiet', 'Type in your money after a job, and you see here what it earned you.'), buttons([{ kind: 'small', words: ASK.money.button, go: (e) => view.ask('money', e?.currentTarget) }, link({ words: 'Read it off my screen', sign: 'eye', go: ['progress', { tab: 'you', read: true }] })])];
  return fold({ words: 'What you earned', key: 'earned' }, () => [...told, all]);
}

export function draw(view, { ways, counts, me, log, kinds, tells }) {
  const go = (w) => wayGo(w, view.params); const best = ways.rows.find((w) => w.id === ways.answer); const narrow = view.form === 'narrow';
  if (!best) return { scene: 'space', ...(counts && { counts }), head: [() => empty({ at: 'page', words: 'No way fits these choices', line: 'Allow more danger or more time.', main: main({ words: 'Clear all filters', go: () => untouched(view) }) })], left: [() => choices(view, { me, kinds }, true)] };
  const others = ways.rows.filter((w) => w !== best); const waits = others.filter((w) => unsaid(w, view)); // nobody knows yet whether these are open
  const open = others.filter((w) => w.open || waits.includes(w)); const past = others.filter((w) => w.over); const later = others.filter((w) => !w.open && !w.over && !waits.includes(w)).sort((x, y) => gap(x) - gap(y));
  const other = kept('those that need something', false); const now = later.length && (other.value || !open.length) ? later : open; const [next] = now === open ? later.filter((w) => gap(w) < Infinity) : [];
  const byHour = view.params.by === 'hour'; const sum = (w) => (byHour ? hourly(w) : w.pays); const least = (w) => hourly(w)?.low ?? -1; const list = byHour ? [...now].sort((x, y) => least(y) - least(x)) : now; // the least is what one can count on, the service goes by it, too
  const most = view.form === 'tall' ? 8 : narrow ? 4 : 5; const whole = kept(now === later ? 'all that wait' : 'all that are open', false); const shown = whole.value || list.length <= most ? list : list.slice(0, narrow ? 4 : next ? 5 : most); // so many rows have room, beside the card below them five, and in one column four
  const turn = (thing, value) => () => { thing.value = value; view.redraw(); }; const need = (n) => (waits.length ? 'What needs something first' : few(n, 'needs something first', 'need something first')); // no count as long as it can change
  const says = [...(best.open ? speaks(best) : [unsaid(best, view) ? untold(view) : { sign: 'lock', words: lacks(best) }]), check(best), danger(best), once(best)].filter(Boolean);
  return {
    scene: ground(best), ...(counts && { counts }),
    about: { about: 'these ways', title: 'How to read this', lines: ['What suits you best stands first: your money and your ship, what you like and the danger you accept, then good pay for the time.', 'A bar runs from the least a way pays to the most. From one number over the bars to the next it is ten times as much.', 'One round is one job, or one trip from the start to the sale. By the hour counts one round right after the other, and first stands what pays most even when it goes badly.', 'Where ~ stands, the helper worked the pay out the way the game does: a rough guide.'] },
    head: [
      () => answer({ by: best.open ? ['Best for you now'] : unsaid(best, view) ? null : ['Nothing is open yet, this is closest'], words: best.name, rest: worth(best, view) }),
      () => facts(says, { across: inLine(says) }),
    ],
    left: [
      () => main({ words: best.open ? 'Show me how' : 'See what it takes', sign: 'coin', go: go(best) }),
      () => view.need({ ship: 'then more ways fit', money: true }),
      () => choices(view, { me, kinds }),
      () => !narrow && earned(view, log, tells),
    ],
    right: [
      () => now.length > 0 && card({ title: now === later ? need(later.length) : waits.length ? 'Other ways to earn' : few(open.length, 'more is open to you', 'more are open to you'), key: 'ways', parts: [
        now.length > 1 && tabs({ about: 'Order', key: 'by', open: byHour ? 'hour' : 'best', onpick: (by) => view.set({ by: by === 'hour' ? by : null }), rows: [{ id: 'best', words: now === later ? 'Closest first' : 'Best for you' }, { id: 'hour', words: 'By the hour' }] }),
        ranges({ ...ENDS, key: now === later ? 'later' : 'open', about: 'Other ways to earn', heads: [null, null, byHour ? 'One hour' : 'One round'], rows: shown.map((w) => ({
          id: w.id, name: w.name, go: go(w), hint: `${w.what} ${source(w.pays)}`, line: now === later ? lacks(w) : [minutes(w.minutes), w.riskName.toLowerCase(), w.once && 'only once', w.ask && 'check first', waits.includes(w) && (view.missing('ships') === 'never' ? 'prices not known' : 'prices on their way')].filter(Boolean).join(', '),
          low: sum(w)?.low, high: sum(w)?.high, words: sum(w) && pay(sum(w)), none: view.missing('jobs') === 'coming' ? UNKNOWN.coming : 'pay not known',
        })) }),
        (now === later || !later.length) && texts(past.map((w) => ({ words: 'You are past this one:', link: { words: w.name, go: go(w) } }))),
        buttons([
          list.length > most && { kind: 'small', key: 'all ways', words: whole.value ? 'Show fewer' : `Show ${num(list.length - shown.length)} more`, go: turn(whole, !whole.value) },
          now === later ? open.length > 0 && { kind: 'small', key: 'other', words: 'Show what is open', go: turn(other, false) } : later.length > 0 && { kind: 'small', key: 'other', words: need(later.length), go: turn(other, true) },
        ]),
      ] }),
    ],
    cards: [
      () => next && card({ size: 's', title: next.need.short ? 'Nearly open' : 'With some money', number: num(next.need.short ? shortOf(next.need) : costs(next.need)), unit: next.need.short ? 'aUEC short' : 'aUEC to start', line: next.name, facts: buys(next.need),
        link: { words: 'See what it takes', go: go(next) }, side: picture({ name: ground(next), dim: true, plate: !narrow && next.pays && { number: pay(next.pays), words: forTime(next.pays, next.minutes) } }) }),
    ],
    foot: [() => narrow && earned(view, log, tells)],
  };
}
