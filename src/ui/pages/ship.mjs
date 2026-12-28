// Is this ship for me, and how do I get it?
import { age, and, answer, bars, besides, block, buttons, card, empty, facts, fold, h, link, links, main, minutes, now, num, outlines, picture, plural, rough, rows, tag, texts, who } from '../parts/index.mjs';
import { doubt } from './shared-guide.mjs';
import { patchName } from './shared-home.mjs';
import { soon } from './shared-make.mjs';
import { ADVICE, bare, claiming, claimOf, clause, counted, counter, crew, earn, getting, guideOf, hours, kindName, kindOf, makeMine, onlyHere, otherShops, PADS, reach, reasoned, saving, shipOf, shopsThat, toShop, traded, whole, without } from './shared-ships.mjs';

export const lists = ['ships'];
export const title = ({ ship }) => (ship ? `Is the ${ship.name} for me?` : 'This ship is no longer in the data');
export const every = 30;
export async function load(view) {
  const { id } = view.params; const o = reach(view); const ship = await view.call('ship', id, o); if (!ship) return { ship: null };
  const [boot, middle, guide, timers, goals, trades, lent, web, pays] = await Promise.all([view.call('boot'), view.call('shipMiddle'), guideOf(view, id), view.call('timers'), view.call('goals'), ship.rentPick || ship.buyPick ? [] : view.call('wikelo'),
    Promise.all(ship.loaners.map(async (l) => (l.id && await view.call('ship', l.id)) || { name: l.name })), soon(view, `ship ${id}`, () => Promise.all([view.call('shipMore', id), view.call('shipPlan', id, { guided: false })])), ship.buyPick && id !== shipOf(view) && soon(view, `pays ${id} ${shipOf(view)} ${view.me.money}`, () => view.call('paysOff', { ship: id }))]);
  return { pays: pays?.rows?.[0]?.advice ? { ...pays.rows[0], by: pays } : null, ship, lent, usual: middle[ship.pad] ?? {}, guide, timer: timers.find((t) => t.text === claimOf(ship) && !t.over) ?? null, goal: goals.own.find((g) => g.from?.id === ship.id)?.id ?? null, trade: traded(trades).get(ship.id) ?? null, patch: patchName(boot.versions.game), waiting: !web, more: web?.[0] ?? null, plan: web?.[1] ?? null };
}

export function draw(view, data) {
  const { ship: s } = data; if (!s) return gone;
  const { how } = view.params; const way = (['rent', 'buy'].includes(how) && getting(s, how)) || getting(s); /* who comes from a list of prices to buy sees that one */ const mine = shipOf(view) === s.id; const wide = view.form === 'wide'; const besideIt = () => other(view, data, way, mine);
  return {
    scene: 'space', thing: { id: s.id, kind: 'ship', name: s.name },
    left: [...(mine ? flown : way ? take : nowhere)(view, data, way), () => links([{ words: 'Compare it', sign: 'table', go: ['ships', { list: 'all', tick: s.id, pick: s.id }] }, !mine && s.flying && { words: 'This is my ship', sign: 'check', key: 'mine', go: () => makeMine(view, s) }].filter(Boolean)),
      () => onlyHere(view, s.guided), () => !wide && besideIt(), () => view.need({ money: 'to know what you can pay', place: 'to see how far the shop is' }) ?? counted(view)],
    third: wide ? [() => able(data, wide), () => lost(view, data, wide)] : [],
    right: [() => !wide && facts(size(s, { drawn: !data.more?.image }), { across: true }), () => photo(data, 300), () => wide && besideIt(), () => paid(data), () => !wide && able(data, wide), () => !wide && lost(view, data, wide), () => deeper(view, data)],
  };
}
const gone = { scene: 'space', left: [() => empty({ at: 'column', words: 'This ship is no longer in the data', line: 'A newer list of ships does not have it any more.' }), () => main({ words: 'Back to ships', sign: 'ship', go: ['ships', {}] })] };
const maker = (s) => (s.fullName ?? '').replace(s.name, '').trim() || s.maker;
const top = (s) => who({ picture: outlines({ ships: [s], size: 'tile', high: 64 }), name: s.name, sub: [s.what, maker(s) && `by ${maker(s)}`].filter(Boolean).join(', '), tags: s.isNew ? [tag('new', { tone: 'good' })] : [] });

/** How one gets it now: for a day, for good, or what is missing for the cheaper of the two. */
function take(view, { ship: s, guide: g }, { offer: o, kind, rent, short: missing }) {
  return [
    () => answer({ at: 'column', over: top(s), words: kind === 'save' ? 'Save up for it' : `${rent ? 'Rent' : 'Buy'} it for`, number: num(o.price), unit: rent ? 'aUEC a day' : 'aUEC', rest: counter(o, view), lines: [age(o, { look: 'full' })] }),
    ...reasoned(view, () => main(kind === 'save' ? earn(missing) : toShop(o, s.id, { rent })), () => kind === 'save' && saving(view, o.cost, missing),
      () => g && besides({ words: clause(g.opens), line: [g.carried ?? (s.roles.includes('ground') && kind !== 'buy' ? g.why : null), kind === 'buy' && g.rentFirst && s.rentPick && 'Rent it for a day first. If you like the work, buy it.'].filter(Boolean).join(' ') || null })),
  ];
}
const flown = (view, { ship: s, guide: g }) => [
  () => answer({ at: 'column', over: top(s), words: 'You fly this one', lines: [g?.opens] }), () => main({ words: 'See what to change first', sign: 'gear', go: ['myship', {}] }),
];
/** No dealer has it: who else gives it, or that the helper watches for one. */
function nowhere(view, { ship: s, trade, patch }) {
  const [, words, line] = without(s, trade, patch); return [() => answer({ at: 'column', over: top(s), words, lines: [line] }),
    () => main(trade ? { words: 'See the trade', sign: 'swap', go: ['progress', { tab: 'trade', id: trade }] } : { words: s.pinned ? 'Watching for a shop' : 'Tell me when a shop has it', sign: 'eye', pressed: s.pinned || null, go: watch(view, s) })];
}
const watch = (view, s) => async () => { await view.call('pin', s.id, !s.pinned); view.toast(s.pinned ? `${s.name} is no longer watched.` : 'It is on your Home page now.', s.pinned ? { undo: () => view.call('pin', s.id, true) } : {}); view.again(); };

/** The other way to it: for good instead of for a day, or a day before one buys. With what helps until one has the money. */
function other(view, { ship: s, goal, pays }, way, mine) {
  const { buyPick: buy, rentPick: rent } = s; const first = mine ? null : way?.offer; if (!buy && !rent) return null;
  const costs = (o, words, line = null) => besides({ number: num(o.price), words, age: age(o, { look: 'dot' }), line: [counter(o, view).replace(/^./, (x) => x.toUpperCase()), line].filter(Boolean).join('. ') });
  const parts = [buy && buy !== first && costs(buy, mine ? 'aUEC to buy' : 'aUEC'), buy && buy !== first && !mine && way?.kind !== 'save' && s.short > 0 && saving(view, buy.cost, s.short), rent && rent !== first && costs(rent, 'aUEC a day', !mine && way?.kind === 'buy' && s.deal.days ? `After ${plural(s.deal.days, 'day')} buying is cheaper` : null)].filter(Boolean);
  const all = (offers, verbs, what, daily) => offers?.length > 1 && { words: shopsThat(offers, verbs, what), sign: 'shop', key: daily ? 'renters' : 'sellers', go: (e) => otherShops(view, e.currentTarget, { id: s.id, name: s.name, rent: daily }) };
  return block({ title: mine ? 'To get another one' : !parts.length ? 'Keep an eye on it' : buy !== first ? 'To keep it' : 'Or rent it', parts: [...parts, links([
    goal ? { words: 'In your goals', sign: 'goal', key: 'goal', go: ['progress', { tab: 'goal', id: goal }] } : !mine && { words: !(s.short > 0) ? 'Add to goals' : pays?.afford > 0 ? `Save for it, about ${plural(Math.max(1, Math.round(pays.afford)), 'more hour')}` : 'Save for it', sign: 'goal', key: 'goal', go: async () => { await view.call('addGoalFrom', 'entry', s.id); view.toast('Added to your goals.', { button: { words: 'Open goals', go: ['progress', { tab: 'goals' }] } }); view.again(); } },
    { words: s.pinned ? 'Watching the price' : 'Watch the price', sign: s.pinned ? 'check' : 'eye', key: 'watch', go: watch(view, s) }, all(s.buy, ['sells', 'sell'], 'it', false), all(s.rent, ['rents', 'rent'], 'it out', true)].filter(Boolean))] });
}

/** Does it pay for itself, against what they make now? */
function paid({ pays: r }) {
  if (!r || r.advice === 'no' && !(r.way.perHour > 0)) return null; const { full, by } = r; const more = r.gain > 0; const goods = full?.payback && `${hours(full.payback)} with ${rough(full.need)} aUEC for goods`;
  return block({ title: 'Does it pay for itself?', parts: [
    more ? besides({ number: hours(r.payback), words: 'of play until its price is back', line: `${rough(r.gain)} aUEC more an hour than now, with ${kindName(r.way.kind).toLowerCase()}${r.way.sure === 'guess' ? ', which is a guess' : ''}${goods ? `. ${goods}` : ''}` }) : besides({ words: full?.payback ? 'Not with your money yet' : 'It brings no more than you make now', line: full?.payback ? `It would be ${goods}` : `${rough(r.way.perHour)} aUEC an hour with ${kindName(r.way.kind).toLowerCase()}, and you make ${rough(by.now.perHour)}` }),
    links([{ words: `${ADVICE[r.advice][0]}: all ships side by side`, sign: 'table', key: 'pays', go: ['ships', { tab: 'pays' }] }]),
  ] });
}

/** The photo of the wiki. Without one the outline stands there, large, and says why. */
function photo({ ship: s, more, waiting }, high) {
  const drawn = (note) => outlines({ ships: [s], size: 'head', high: high - 80, note }); const failed = more?.error === 'offline' ? 'No internet, so the photo is missing' : 'Photo not loaded';
  return more?.image ? picture({ url: more.image, alt: s.name, credit: { words: 'Star Citizen Wiki', go: more.url }, larger: true, high, instead: () => drawn(failed) })
    : drawn(waiting ? 'Looking up the photo and the parts. That takes a few seconds.' : more?.error ? failed : more ? null : 'Nothing else is listed for it yet: no picture, no speeds and no parts.');
}

/** How large it is, who flies it and where it can land. short: with the first two on one line. drawn: its measures stand at the outline already. */
function size(s, { short = false, drawn = false } = {}) {
  const box = String(s.boxes ?? '').split(',').filter(Boolean).at(-1); const pad = PADS[s.pad]?.[0]; const people = crew(s);
  const long = !drawn && s.length > 0 && `${num(Math.round(s.length))} m long`; const one = short && long && people;
  return [long && { sign: 'ship', words: one ? `${long}, crew ${people}` : long }, people && !one && { sign: 'people', words: `Crew ${people}` }, pad && { sign: 'pad', words: `${pad[0].toUpperCase()}${pad.slice(1)} landing pad` }, box && { sign: 'crate', words: `Boxes up to ${num(box)} SCU` }].filter(Boolean);
}
/** A number that is not there: is there none, or has nobody written it down? A vehicle has no drive to jump and no combat speed, and some small ships cannot jump. Every hull holds something, so a zero there is not measured. */
const lacks = { shield: (s) => s.facts?.shield === 0 || (!!s.facts && s.roles.includes('ground')), health: () => false, scm: (s) => s.roles.includes('ground'), quantumRange: (s) => s.roles.includes('ground') || s.quantum === false };
/** What it can do, against what is usual for ships that need the same pad: one line through all bars. A full bar is twice as much or more. */
function able({ ship: s, usual, more }, wide) {
  const f = s.facts ?? {}; const guns = f.guns && Math.round(f.guns);
  const all = [['Cargo', s.cargo, usual.cargo, ' SCU', 'box'], ['Shield', f.shield || null, usual.shield, '', 'shield', lacks.shield(s)], ['Hull', f.health || null, usual.hull, '', 'ship', lacks.health(s)], ['Combat speed', f.scm || null, usual.scm, ' m/s', 'progress', lacks.scm(s)], ['Jump range', (f.quantumRange && Math.round(f.quantumRange)) || null, usual.range, ' million km', 'quantum', lacks.quantumRange(s)]].map(([name, have, of, unit, sign, none]) => ({ name, have: have ?? (none ? 0 : null), of, words: have == null ? null : `${num(have)}${unit}`, sign }));
  const known = all.filter((x) => x.of && x.have).length > 1; /* one bar among empty ones compares nothing */ const compared = known && bars({ look: 'rows', about: 'What it can do', key: 'able', max: 2, line: { value: 1, words: 'Usual for its size' }, rows: all.filter((x) => x.of).map((x) => ({ id: x.name, name: x.name, value: x.have == null ? null : Math.min(x.have / x.of, 2), number: x.have ? x.words : x.have === 0 ? 'none' : null, none: 'not known', tone: x.have >= x.of ? 'best' : 'plain' })) });
  const rest = [...(known ? [] : all.filter((x) => x.have).map((x) => ({ sign: x.sign, words: x.words, more: x.name.toLowerCase() }))), f.ore && { sign: 'rock', words: `${num(f.ore)} SCU of ore` }, f.medical && { sign: 'injury', words: `Medical bed ${f.medical}` },
    guns && { sign: 'gun', words: `Guns, ${num(guns)} damage a second over a minute` }, ...(wide ? size(s, { short: true, drawn: !more?.image }) : [])].filter(Boolean); if (!compared && !rest.length) return null;
  return wide ? block({ title: 'What it can do', parts: [compared, facts(rest)].filter(Boolean) }) : compared ? card({ title: 'What it can do', parts: [facts(rest)].filter(Boolean), side: [compared] }) : card({ title: 'What it can do', parts: [facts(rest, { across: true })] });
}
/** When it is lost: how soon the insurance has a new one, and what one flies until then. */
function lost(view, { ship: s, lent, timer }, wide) {
  const c = s.facts?.claim; if (!c?.minutes) return null; const until = (list) => list.length > 0 && facts(list.map((l) => ({ sign: 'ship', words: l.name, more: 'your loaner until then', go: l.id && ['ships', { id: l.id }] }))); const drawn = lent.filter((l) => l.length > 0);
  const parts = [timer ? facts([{ sign: 'clock', words: `Ready in ${minutes(timer.left / 60000)}`, go: ['progress', { tab: 'timers' }] }]) : buttons([{ words: 'Start the timer', sign: 'clock', key: 'claim', go: () => claiming(view, s, c) }])]; const fast = c.fastMinutes && `or ${whole(c.fastMinutes)} for ${num(c.fastCost)} aUEC`;
  return wide ? block({ title: 'If you lose it', parts: [besides({ number: whole(c.minutes), words: 'free', line: fast || null }), ...parts, until(lent)].filter(Boolean) })
    : card({ title: 'If you lose it', size: 's', number: whole(c.minutes), unit: 'free', line: fast || null, parts, side: [outlines({ about: 'Your ship and what you fly until it is back', high: 132, note: null, ships: [{ id: s.id, name: s.name, length: s.length, width: s.width }, ...drawn.map((l) => ({ id: l.id, name: l.name, length: l.length, width: l.width, line: 'your loaner until then', go: ['ships', { id: l.id }] }))] }), until(lent.filter((l) => !drawn.includes(l)))].filter(Boolean) });
}

/** What only some want to know: its parts, every number, the text about it. */
function deeper(view, { ship: s, more, plan, guide: g }) {
  const all = numbers(s, more); const parts = plan?.groups ?? []; const n = parts.reduce((sum, p) => sum + p.count, 0);
  const folds = [
    n > 0 && fold({ words: 'Parts to change', count: num(n), look: 'head', key: 'parts', set: 'more' }, () => rows({ about: `Parts of the ${s.name}`, look: 'one', rows: parts.map((p) => ({ id: p.slots[0], name: `${p.count > 1 ? `${num(p.count)} ` : ''}${kindOf(p.type, p.count, p.label)}`.replace(/^./, (x) => x.toUpperCase()), line: p.part ? bare(p.part.name, p.type) : 'empty', number: p.max ? `size ${p.max}` : null, go: ['parts', { ship: s.id, slot: p.slots[0] }] })) })),
    all.length > 0 && fold({ words: 'All facts', look: 'head', key: 'facts', set: 'more', open: view.params.facts === 'all' }, () => [rows({ about: `All facts of the ${s.name}`, look: 'one', rows: all }), s.facts?.armor ? h('p.quiet', 'Armor keeps shots from reaching the hull and the parts inside. The more of it is shot away, the more gets through.') : null].filter(Boolean)),
    (g || more?.description) && fold({ words: 'About it', look: 'head', key: 'about', set: 'more' }, () => [
      g && texts([{ bold: 'Good for:', words: `${g.opens.replace(/^./, (x) => x.toLowerCase())} ${g.why}` }, { alone: 'You alone.', friends: 'You and friends.', either: 'Alone or with friends.' }[g.crew], doubt(g, now())].filter(Boolean)),
      g?.sources?.length > 0 && h('p.quiet', 'From ', g.sources.map((x, i) => [i ? ', ' : '', link({ words: x.title, sign: null, out: true, go: x.url })])), more?.description && texts([more.description], { kind: 'long' }), more?.url && link({ words: 'Wiki page', sign: 'out', out: true, go: more.url })].filter(Boolean)),
  ].filter(Boolean); return folds.length > 0 && block({ parts: folds });
}
/** Every number that stands nowhere above. What the wiki has no number for is "none known", as long as it could be asked. */
function numbers(s, more) {
  if (!s.facts && !more) return []; const f = s.facts ?? {}; const x = more?.extras ?? {}; const asked = more && !more.error; const m = (n) => num(Math.round(n * 10) / 10); const say = (name, value, none = null) => (value || none) && { id: name, name: name.replace(/^./, (c) => c.toUpperCase()), number: value || none };
  return [say('armor', f.armor && num(f.armor), 'not known'), say('top speed', f.max && `${num(f.max)} m/s`), say('turns', x.turn && `${num(x.turn)}° a second`), say('jump speed', f.quantumSpeed && `${num(Math.round(f.quantumSpeed))} km/s`, 'none'), say('length, width, height', s.length && `${m(s.length)} × ${m(s.width)} × ${m(s.height)} m`, 'not known'),
    say('turrets', x.turrets && `${num(Math.round(x.turrets))} damage a second over a minute`, asked && 'none known'), say('missiles', x.missiles && num(x.missiles), asked && 'none known'), say('ore hold', f.ore && `${num(f.ore)} SCU`, 'none'), say('medical beds', f.medical, 'none'), say('bed on board', x.bed && 'yes', asked && 'none known'),
    say('extra seats', x.seats && num(x.seats), asked && 'none known'), say('rifle racks', x.rifles && num(x.rifles), asked && 'none known'), say('personal storage', x.storage && `${num(x.storage)} SCU`, asked && 'not known'), say('for real money', x.dollars && `$${num(x.dollars)}`)].filter(Boolean);
}
