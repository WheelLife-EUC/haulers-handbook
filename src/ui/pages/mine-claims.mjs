// Which wreck one can buy: what the first claim costs and how one takes it, what it can bring, the claims of the big company as a board of levels and star systems, and those of the others.
import { age, answer, bars, block, board, buttons, card, day, empty, fold, h, inline, kept, main, num, rows, sign, steps, thing } from '../parts/index.mjs';
import { follow, overGame } from './shared-earn.mjs';
import { claimNow, flownWith } from './shared-mine-2.mjs';

export const title = 'Which wreck can I buy?';
export const lists = ['jobs'];
const WAY = 'salvage-claims'; const OPEN = ['yes', 'likely']; const jobAt = (c) => ['jobs', { tab: 'job', id: c.uuid }];

export async function load(view) {
  const [{ claims }, way, rent, on] = await Promise.all([view.call('salvage'), view.call('coachWay', WAY), view.call('coachWay', 'rented-salvage-ship'), view.call('followed')]); const { own, ship } = await flownWith(view, rent); const where = view.me.place?.system ?? way.need.system;
  const next = claimNow(claims, where); const of = (c) => ({ uuid: c.uuid, title: c.title, from: c.from, level: c.level, where: c.where ?? c.systems[0] ?? null, cost: c.cost, can: c.can, did: c.did, once: c.onceOnly, to: c.way?.to ?? null, guild: c.board === 'guild' || !c.systems.length, next: c === next });
  const all = claims.map(of); const stars = [...new Set(all.filter((c) => c.level).map((c) => c.where))]; const levels = [...new Set(all.filter((c) => c.level).map((c) => c.level))];
  const fields = levels.map((level) => ({ level, cells: stars.map((star) => all.find((c) => c.level === level && c.where === star) ?? null) })); const seated = new Set(fields.flatMap((f) => f.cells)); const rest = all.filter((c) => !seated.has(c));
  return { on: on?.kind === 'earn' && on.id === WAY, next: next && of(next), stars, fields, rest: rest.filter((c) => !c.guild), guild: rest.filter((c) => c.guild), first: !all.some((c) => c.level && c.did), pays: way.pays, round: way.round, own, ship, take: way.short.find((s) => s.draw === 'take')?.small ?? null };
}

/** Whether one can take a claim, for the eye and for the ear. */
const SAYS = { yes: ['check', 'open to you'], likely: ['half', 'most likely open'], near: ['step', 'one step away'], no: ['lock', 'not open'], ask: ['question', 'not known yet'] };
const seal = (can, size) => sign(SAYS[can][0], { size, ear: SAYS[can][1] });
/** What opens a level. The first one asks for nothing. */
const opens = (cells, i, before) => (cells.every((c) => c.did) ? 'done' : cells.some((c) => OPEN.includes(c.can)) ? `open to you${cells[0].once ? ', once' : ''}` : i ? `after ${before === 'Intro' ? 'an Intro' : before}` : 'open to all, once');
const near = (c) => (c.to ? `near ${c.to}, ${c.where}` : c.where ? `in ${c.where}` : 'Nobody has listed where');

export function draw(view, d) {
  const { next, fields, stars, ship, own } = d; const how = kept('how', false); const { money } = view.me; const poor = money != null && next && next.cost > money;
  if (!next) return { scene: 'wreck', left: [() => empty({ at: 'column', words: 'No company sells a wreck right now', main: main({ sign: 'job', words: 'Show the salvage jobs', go: ['jobs', { tab: 'all', type: 'Salvage' }] }) })] };
  const up = next.did && fields.flatMap((f) => f.cells).find((c) => c && c.where === next.where && !c.did && OPEN.includes(c.can)); // the one done already can be bought again, and stays the cheapest
  const says = () => answer({ at: 'column', over: next.did ? 'A claim costs' : d.first ? 'The first claim costs' : 'The next claim costs', number: num(next.cost), unit: next.where ? `aUEC in ${next.where}` : 'aUEC', lines: [poor ? `You have ${num(money)} aUEC, so save a little first.` : up ? `${up.level} is open to you too, for ${num(up.cost)} aUEC.` : 'A claim is the right to strip one wreck and keep everything on it.'] });
  const press = () => [poor ? main({ sign: 'coin', words: 'Show what earns it', go: ['jobs', { tab: 'ways' }] }) : main({ sign: 'help', words: 'Show me how to take it', pressed: how.value, go: () => { how.value = !how.value; view.redraw(); } }), buttons([!poor && overGame(view, d.on && !!view.settings.strip, () => follow(view, { kind: 'earn', id: WAY })), !next.did && { sign: 'check', words: 'I have done it', key: 'did', go: () => did(view, next) }])];
  const brings = () => d.pays?.high && block({ title: 'What it can bring', key: 'brings', parts: [bars({ look: 'sums', key: 'brings', about: 'What the material of one wreck brings against its claim', rows: [{ id: 'rmc', value: d.pays.high, usual: d.pays.low, number: `${num(d.pays.low)} to ${num(d.pays.high)}`, words: 'aUEC', tone: 'best' }, { id: 'claim', value: next.cost, words: 'the claim', tone: 'third' }] }), h('p.quiet', `${d.round.replace(/^for /, '')}, prices of ${day(d.pays.date)}`)] });
  const o = ship?.offer; const saves = ship?.short > 0;
  const needs = () => !own && block({ title: 'You need a salvage ship', key: 'ship', parts: [o && inline([`${num(o.price)} aUEC a day${saves && !poor ? `, you have ${num(money)}` : ''}`, age(o.updatedAt)])],
    link: saves && !poor ? { sign: 'coin', words: 'Show what earns it', go: ['jobs', { tab: 'ways' }] } : o ? { sign: 'ship', words: `Rent one ${o.here ? 'here in' : 'at'} ${o.short}`, go: ['ships', { id: ship.id }] } : { sign: 'ship', words: 'Show salvage ships', go: ['ships', { list: 'rent', work: 'salvage' }] } });

  // --- The way to it, every claim of the company, and what others sell ---
  const take = () => how.value && !poor && card({ key: 'take', title: 'How to take it', line: 'The game fills in the names of most claims, so look for the company and the price.', side: steps({ look: 'drawn', across: true, about: 'How to take it', key: 'take', rows: [{ title: 'Open your contracts', line: d.take, draw: 'take' }, { title: `Look for ${next.from}`, draw: 'read' }, { title: `Take the one for ${num(next.cost)} aUEC`, draw: 'wallet' }] }) });
  const open = (i) => fields[i - 1].cells.some((c) => c && (c.did || OPEN.includes(c.can)));
  const state = (c, i) => (c.can !== 'ask' ? c.can : i === 0 ? 'likely' : open(i) ? 'near' : 'no');
  const all = () => fields.length > 0 && card({ key: 'all', title: `${fields[0].cells.find(Boolean).from}, level by level`, parts: [thing('wreck')], side: board({ about: 'Claims by level and star system', key: 'claims', columns: stars, rows: fields.map((f, i) => ({ name: f.level, line: opens(f.cells.filter(Boolean), i, fields[i - 1]?.level), cells: f.cells.map((c) => c && { words: num(c.cost), drawn: !c.did && seal(state(c, i), 18), line: c.did && 'done', on: c.next, sign: false, ear: `${f.level} claim${c.where ? ` in ${c.where}` : ''}, ${num(c.cost)} aUEC, ${c.did ? 'done' : SAYS[state(c, i)][1]}`, go: jobAt(c) }) })) }) });
  const row = (c) => ({ id: c.uuid, name: c.title, sign: c.did ? 'check' : SAYS[c.can][0], marks: h('span.unseen', c.did ? 'done' : SAYS[c.can][1]), line: near(c), number: num(c.cost), unit: 'aUEC', go: jobAt(c) });
  const span = d.guild.length > 0 && `${num(Math.min(...d.guild.map((c) => c.cost)))} to ${num(Math.max(...d.guild.map((c) => c.cost)))}`; const [hall, lost] = [d.guild.filter((c) => c.to), d.guild.filter((c) => !c.to && !c.where)];
  const where = [hall.length > 0 && `${num(hall.length)} in a Guild Hall`, lost.length > 0 && `${num(lost.length)} without a known place`, d.guild.length > hall.length + lost.length && `${num(d.guild.length - hall.length - lost.length)} elsewhere`].filter(Boolean).join(', ');
  const more = () => [d.rest.length > 0 && rows({ about: 'Other claims', key: 'others', rows: d.rest.map(row) }), d.guild.length > 0 && fold({ words: where, gist: span, key: 'guild' }, () => rows({ about: 'More claims', key: 'guild', rows: d.guild.map(row), first: Infinity }))];
  const others = () => d.rest.length + d.guild.length > 0 && card({ key: 'others', title: 'Other claims', side: more() });
  return {
    scene: 'wreck', low: !how.value, fill: true, // one under the other, side by side the board would have no room
    about: { about: 'claims', title: 'Claims in your mobiGlas', lines: ['The game fills in the names of most claims. So in your mobiGlas look for the company and the price.', 'Take cargo and ship parts out of a wreck first, then scrape the hull.'] },
    left: [says, press, brings, needs], right: [take], cards: [all, others],
  };
}

/** Ticks the claim off: the answer and the board move on to the next level. */
async function did(view, c) {
  await view.call('setDid', [c.uuid], true); view.toast('Noted.', { undo: async () => { await view.call('setDid', [c.uuid], false); view.again(); } }); view.again();
}
