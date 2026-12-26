// What fits here, and what is best for my money? For a slot of my ship, or for a whole kind of part from the door of Gear.
import { a, age, and, answer, bars, block, button, buttons, card, effect, empty, facts, h, howOld, info, kept, links, main, more, note, num, OPEN_JOB, pick, place, plural, rows, start, tag, tiles, toggle, who } from '../parts/index.mjs';
import { most } from './shared-make.mjs';
import { askShip, bare, counted, counter, earn, fit, fitting, kindOf, much, NUMBERS, onlyHere, otherShops, pictureOf, planOf, reach, reasoned, saving, seen, shipOf, SLOT_OF, stronger, topOf, toShop, unfolded, written } from './shared-ships.mjs';

const OFTEN = ['Ship gun', 'Shield', 'Power plant', 'Cooler', 'Quantum drive']; // the others stand behind "More"
/** What goes wrong at a rock, as the page Gear of Mining and salvage asks it. */
const TROUBLE = [['heat', 'Too hard to heat'], ['jumpy', 'Too jumpy'], ['zone', 'Green zone too small'], ['weak', 'Too weak'], ['waste', 'Too much waste']];
const BEAMS = { 0: 'roc', 1: 'small', 2: 'mole' };
/** What stands over the sheet, and behind the sign i what a size is. */
const titled = (words) => h('span', words, ' ', info({ about: 'size and grade', title: 'Size and grade', lines: ['A part only fits a slot of its own size. The grade says how good a part is, from A, the best, to D.'] }));
/** "Grade B, industrial". Guns and mining lasers are all grade A and of no class, so that says nothing. */
const graded = (u, mixed = false) => { const says = [mixed && u.size != null && `size ${num(u.size)}`, u.itemClass && u.grade && `grade ${u.grade}, ${u.itemClass.toLowerCase()}`].filter(Boolean).join(', '); return says ? start(says) : null; };
const FRESH_LIST = { size: null, group: null, part: null, by: null, order: null, need: null, all: null };

export const lists = ['gear'];
export const title = (d) => (d.group ? `What fits the ${kindOf(d.group.type, 1, d.group.label)} slot of my ${d.ship.name}?` : d.list ? `Which ${d.all.label.toLowerCase()} are the best?` : 'What fits here?');
export async function load(view) {
  const { ship: asked, slot = null, kind = OFTEN[0], size = null, fits = '1' } = view.params; const id = asked ?? shipOf(view);
  const [ship, plan] = id ? await Promise.all([view.call('ship', id), planOf(view, id)]) : [null, null];
  if (slot) { const group = plan?.groups.find((g) => g.slots.includes(slot)) ?? null; return { ship, plan, group, ...(group && await fill(view, ship, plan, group)) }; }
  const { kinds, sizes } = await view.call('partsList', { kind, ...reach(view) }); const { label = kind, fits: takes = null } = kinds.find((k) => k.kind === kind) ?? {}; const narrow = fits === '1';
  const own = (narrow && plan?.loaded && plan.groups.filter((g) => g.type === SLOT_OF[kind])) || []; const group = own.find((g) => g.slots[0] === view.params.group) ?? own.find((g) => plan.changes.some((c) => c.slots[0] === g.slots[0])) ?? own[0] ?? null;
  const all = { kinds, sizes, kind, label, takes, own, fits: narrow && !!ship && takes === true }; if (group) return { ship, plan, group, all, ...await fill(view, ship, plan, group) };
  const wanted = size === 'all' || !sizes.length ? null : size != null ? Number(size) : sizes.includes(1) ? 1 : sizes[0]; // most first ships take size 1
  return { ship, plan, group: null, all, size: wanted, list: await view.call('partsList', { kind, size: wanted, sort: view.params.order ?? view.params.by ?? 'best', fits: all.fits, ...reach(view) }) };
}
/** Everything that goes into one slot; for an empty one that takes modules also what each of them does. */
async function fill(view, ship, plan, group) {
  const beam = BEAMS[plan.groups.find((g) => g.type === 'WeaponMining')?.max] ?? 'small'; const { need } = view.params;
  const [ups, gear, help] = await Promise.all([view.call('upgrades', ship.id, group.slots[0], reach(view)), group.choice ? view.call('miningGear') : [], group.choice && need ? view.call('gearFor', beam, need, 'module') : null]);
  return { ups, gear, help };
}
/** Its rows for the search at the top. */
export function find(text, view, d) {
  const like = text.trim().toLowerCase(); const all = d.ups ?? d.list?.rows ?? [];
  return like && all.filter((u) => u.name.toLowerCase().includes(like)).map((u) => ({ name: u.name, sign: 'part', line: u.sold ? `${num(u.pick.price)}, ${u.pick.short}` : fromWhere(u.get), address: ['parts', { ...view.params, part: u.id }] }));
}

export function draw(view, d) {
  if (view.params.slot && !d.group) return nowhere(view, d);
  return d.group ? (d.group.choice ? forTrouble(view, d) : forSlot(view, d)) : wholeKind(view, d);
}
/** The same place for every state: the kinds and the numbers at the top, one sheet below them. Filters need a calm ground, and stay where they are however long the list is. */
const page = (view, d, { left, numbers = null, sheet, thing = null }) => ({ scene: d.all ? 'space' : 'hangar', fill: view.form === 'narrow', low: !d.all, up: from(view, d), thing, left, right: [() => d.all && choices(view, d), () => numbers && numbers()], cards: [sheet] });
/** Which kind, which size, only what fits my ship. */
function choices(view, { all, ship, plan, size, group }) {
  const { kinds, kind, sizes, own } = all; const to = (patch) => view.set({ ...FRESH_LIST, ...patch }); const other = OFTEN.includes(kind) ? null : kinds.find((k) => k.kind === kind); const others = kinds.filter((k) => !OFTEN.slice(0, other ? -1 : undefined).includes(k.kind) && k !== other);
  return [
    buttons([pick({ about: 'Kind of part', key: 'kind', value: kind, rows: [...OFTEN.slice(0, other ? -1 : undefined).map((k) => kinds.find((x) => x.kind === k)).filter(Boolean), ...(other ? [other] : [])].map((k) => ({ value: k.kind, words: k.label })), onpick: (k) => to({ kind: k }) }), more({ rows: others.map((k) => ({ words: k.label, line: plural(k.count, 'part'), go: () => to({ kind: k.kind }) })) })]),
    buttons([
      group ? own.length > 1 && pick({ about: 'Which slots', key: 'group', value: group.slots[0], rows: own.map((g) => ({ value: g.slots[0], words: `${num(g.count)} ${kindOf(g.type, g.count, g.label)}, size ${sized(g)}` })), onpick: (slot) => view.set({ group: slot, part: null }) })
        : sizes.length > 1 && pick({ about: 'Size', key: 'size', value: size ?? 'all', rows: [...sizes.map((n) => ({ value: n, words: `Size ${n}` })), { value: 'all', words: 'All' }], onpick: (n) => view.set({ size: String(n), part: null }) }),
      ship && toggle({ words: `Fits my ${ship.name}`, key: 'fits', on: all.fits, off: all.takes ? null : plan.waits ? `Looking up what fits your ${ship.name}. That takes a few seconds.` : !plan.loaded ? `The slots of your ${ship.name} are not known.` : `Your ${ship.name} has no slot for it.`, onturn: (on) => to({ fits: on ? null : '0' }) }),
    ]),
  ];
}
const sized = (g) => (g.min === g.max ? num(g.max) : `${num(g.min)} to ${num(g.max)}`);
/** The label of the answer: which slot this is. */
const label = (view, { ship, group: g, all }, sub = null) => [
  who({ picture: pictureOf(g?.type ?? SLOT_OF[all.kind]), name: g ? `${g.count > 1 ? `${num(g.count)} ${kindOf(g.type, 2, g.label)}` : start(kindOf(g.type, 1, g.label))}, size ${sized(g)}` : all.label, sub: sub ?? (g ? `on ${mine(view, ship) ? 'your' : 'the'} ${ship.name}` : null) }),
];
const goHome = (view, { ship }) => ({ words: `Back to ${ship.name}`, sign: 'ship', key: 'home', go: mine(view, ship) ? ['myship'] : ['ships', { id: ship.id }] });
/** The page of any ship leads to its slots, so it need not be the one that is flown: "your STOP" or "its STOP". */
const mine = (view, ship) => ship.id === shipOf(view);
const whose = (view, ship) => (mine(view, ship) ? 'your' : 'its');
/** The way back over the page: to that other ship. */
const from = (view, { ship, all }) => (ship && !all && !mine(view, ship) ? [ship.name, ['ships', { id: ship.id }]] : undefined);

// --- One slot of my ship ---
function forSlot(view, d) {
  const { ship, plan, group: g, ups } = d; const { params } = view; const tall = view.form === 'tall'; const kind = kindOf(g.type, 1, g.label); const its = whose(view, ship);
  const [open, out, rest, catches, whole] = [kept('steps', view.guided), kept('out', false), kept('rest', false), kept('catches', false), kept('whole', false)]; const turn = (what) => () => { what.value = !what.value; view.redraw(); };
  const yours = ups.find((u) => u.is === 'yours') ?? null; const measured = (yours ?? ups.find((u) => u.metrics.length))?.metrics ?? [];
  const cheaper = (p, q) => (p.pick?.cost ?? Infinity) - (q.pick?.cost ?? Infinity); const best = ups.find((u) => u.best || plan.also.some((c) => c.id === u.id && c.slots[0] === g.slots[0])) ?? ups.filter((u) => u.sold && u.is === 'better').sort(params.order === 'cheap' ? cheaper : () => 0)[0] ?? null;
  const taste = !best && ups.some((u) => u.sold && u.is === 'trade'); const ahead = taste && (!!params.by || g.type !== 'WeaponMining'); // one number decides: the one the player has said matters, else the first that a shop has a better part for. For a laser that is the wrong question, so there the trouble with the rock decides
  const by = measured.find((m) => m.key === params.by) ?? (ahead ? measured.find((m) => ups.some((u) => u.sold && u.metrics.some((x) => x.key === m.key && x.verdict === 'better'))) : null) ?? measured.find((m) => ups.some((u) => u.metrics.some((x) => x.key === m.key && x.value !== m.value))) ?? measured[0] ?? null; // a number that is the same in all of them compares nothing
  const metric = (u) => u?.metrics.find((m) => m.key === by?.key); const beside = (p, q) => order(metric(p), metric(q), by); const sorted = params.order ? inOrder(ups, params.order) : by && by !== measured[0] ? [...ups].sort(beside) : ups;
  const trades = sorted.filter((u) => u.sold && u.is === 'trade');
  const strong = sorted.filter((u) => u !== yours && (ahead ? metric(u)?.verdict === 'better' : ['better', 'trade'].includes(u.is))); const weaker = sorted.filter((u) => u !== yours && !strong.includes(u)); const lost = strong.filter((u) => !u.sold); const bought = strong.filter((u) => u.sold);
  const first = ahead ? [...bought].sort((p, q) => beside(p, q) || cheaper(p, q)) : []; const pay = first.find((u) => !dear(view, u)); const one = plan.rented ? null : ups.find((u) => u.id === params.part) ?? best ?? pay ?? first[0] ?? null;
  const leads = ahead && one && one === (pay ?? first[0]) ? `${start(most((NUMBERS[by.key]?.plus ?? `best ${by.label}`).replace(/^./, (c) => c.toLowerCase())).replace(/^the /, ''))} ${pay && view.me.money != null ? 'for your money' : 'in shops'}` : null; const part = one && { ...one, type: g.type, label: g.label, slots: g.slots, count: g.count, offer: one.pick };
  const proof = best || taste ? [] : weaker.filter((u) => u.sold).slice(0, 5); // where nothing is stronger the next ones show it
  const good = bought.filter((u) => taste || u.is === 'better' || catches.value); const beyond = whole.value ? 0 : Math.max(0, good.length - (taste ? 3 : tall && (!one || one.sold) ? 6 : 4)); // with what each of them does worse a row has many words; and one that no shop sells comes on top
  const shown = sorted.filter((u) => u === yours || u === one || (weaker.includes(u) ? rest.value || proof.includes(u) : u.sold ? good.indexOf(u) > -1 && good.indexOf(u) < good.length - beyond : out.value));
  const showing = !!one?.sold && one !== yours && !dear(view, one) && open.value; const base = one ?? yours;
  const matters = () => pick({ about: 'What matters to you?', key: 'matters', value: ahead ? by.key : null, rows: apart(measured).map((m) => ({ value: m.key, words: NUMBERS[m.key]?.plus ?? m.label })), onpick: (key) => view.set({ by: key, order: null, part: null }) });
  const left = one ? takes(view, d, { one, yours, part, open, by: ahead ? by.key : null, leads }).concat(taste && !showing ? () => block({ title: 'What matters to you?', parts: [matters()] }) : []) : [
    () => answer({ at: 'column', over: label(view, d), ...(plan.rented ? { words: 'Rented ships keep the parts they came with', lines: ['So leave it as it is.'] }
      : ahead ? { words: `No shop beats ${its} ${bare(yours.name, g.type)} in that`, lines: ['What else matters to you?'] }
      : taste ? { words: trades.length > 1 ? `Every ${stronger(g.type)} ${kind} gives one thing and takes another` : `The only ${stronger(g.type)} ${kind} gives one thing and takes another`, lines: ['What matters to you?'] }
        : !ups.some((u) => u.sold && u !== yours) ? { words: ups.some(unpriced) ? 'Nobody has reported a price for this slot' : 'No shop sells anything for this slot', lines: [ups.some((u) => u !== yours) ? untold(ups.filter((u) => u !== yours), ['fits', 'fit']) : 'Nothing else is known to fit it.'] }
          : { words: `No shop sells a ${stronger(g.type)} ${kind} than ${its} ${bare(yours?.name ?? 'part', g.type)}`, lines: [`${plural(ups.length - 1, 'other')} ${ups.length === 2 ? 'fits' : 'fit'}.`] }) }),
    () => taste && !plan.rented && matters(),
    () => (taste && g.type === 'WeaponMining' ? main({ words: 'Help me choose', sign: 'arrow', go: ['mine', { tab: 'gear', for: BEAMS[g.max] ?? 'small' }] }) : !taste && main(goHome(view, d))),
  ];
  return page(view, d, {
    thing: one && { id: one.id, kind: 'item', name: one.name }, left: [...left, () => g.note && note({ words: g.note }), () => onlyHere(view, plan.guided), () => view.need({ money: 'to know what you can pay', place: 'to see how far the shop is' }) ?? counted(view)],
    numbers: () => !(showing && view.form === 'narrow') && numbers(view, base, { by: taste && !ahead ? null : by?.key, own: base === yours, empty: g.empty, title: !base ? null : base === yours ? `${start(its)} ${bare(yours.name, g.type)}` : yours ? `Instead of ${its} ${bare(yours.name, g.type)}` : bare(one.name, g.type) }),
    sheet: () => (showing ? fitting(view, ship, part, () => { open.forget(); view.stay({ part: null }); return fit(view, ship, part, yours && !yours.isStock ? yours.id : null); }) : card({ key: 'all that fits', parts: [
      block({ title: titled(`${start(kindOf(g.type, 2, g.label))} that fit`), end: shown.length > 2 && sorting(view, measured.length > 0), parts: [compared(view, { all: shown, by, one, yours, own: its === 'your', taste: taste && params.order !== 'near', press: (u) => (u === one ? ['gear', { id: u.id }] : () => view.set({ part: u.id })), type: g.type, count: g.count })] }),
      buttons([beyond > 0 && button({ kind: 'small', key: 'whole', words: `${num(beyond)} more`, go: turn(whole) }), best && trades.length > 0 && button({ kind: 'small', key: 'catches', pressed: catches.value, words: `${num(trades.length)} more with a drawback`, go: turn(catches) }),
        weaker.length > proof.length && button({ kind: 'small', key: 'rest', pressed: rest.value, words: `${num(weaker.length - proof.length)} more, none ${ahead ? 'better' : stronger(g.type)}`, go: turn(rest) }), lost.length > 0 && button({ kind: 'small', key: 'out', pressed: out.value, words: `${num(lost.length)} ${ahead ? 'better' : stronger(g.type)}, ${lost.some(unpriced) ? 'without a price' : 'not in shops'}`, go: turn(out) })]),
    ] })),
  });
}
/** The order of the sheet; a number at the top of the page sets it too. */
const sorting = (view, measured) => pick({ look: 'menu', about: 'Order', key: 'order', value: view.params.order ?? 'best', rows: [{ value: 'best', words: measured ? 'Best first' : 'By price' }, { value: 'cheap', words: 'Cheapest' }, { value: 'near', words: 'Nearest' }], onpick: (v) => view.set({ order: v === 'best' ? null : v }) });
const inOrder = (ups, how) => { const last = (u) => (u.sold ? 0 : 1); const cost = (u) => u.pick?.cost ?? Infinity; const far = (o) => (o?.here ? -1 : (o?.jumps ?? 0) * 1000 + (o?.minutes ?? 999)); return [...ups].sort((p, q) => last(p) - last(q) || (how === 'cheap' ? cost(p) - cost(q) : far(p.pick) - far(q.pick) || cost(p) - cost(q))); };
const order = (p, q, { better: to }) => { const [x, y] = [p?.value, q?.value]; return x == null || y == null ? (x == null) - (y == null) : to === 'low' ? x - y : y - x; };
const dear = (view, u) => (view.me.money != null && u.pick && u.pick.cost > view.me.money ? u.pick.cost - view.me.money : 0);
/** The part that is marked, or the one to take. */
function takes(view, d, { one, yours, part, open, by, leads = null }) {
  const { ship, group: g } = d; const name = bare(one.name, g.type); const { count } = g; const o = one.pick; const missing = one.sold ? dear(view, one) : 0; const old = yours && `${whose(view, ship)} ${bare(yours.name, g.type)}`;
  const [[plus], minus] = ['better', 'worse'].map((is) => one.metrics.filter((m) => m.verdict === is).sort((p, q) => (q.key === by) - (p.key === by)).map((m) => NUMBERS[m.key]?.[is === 'better' ? 'plus' : 'minus'] ?? `${m.label} is ${is}`));
  const says = one === yours ? null : facts([{ more: graded(one), ...(g.empty || !old ? { sign: 'check', tone: 'good', words: 'It fits the empty slot' } : !plus ? { sign: 'info', words: `Not better than ${old} in anything` } : { sign: minus.length ? 'info' : 'check', tone: minus.length ? null : 'good', words: `${plus} than ${old}, ${minus.length ? `but ${and(minus)}` : 'nothing worse'}` }) }]);
  const links_ = links([one.sold && { words: 'Other shops', sign: 'shop', key: 'shops', go: (e) => otherShops(view, e.currentTarget, part) }, { words: `Open the ${name}`, sign: 'arrow', key: 'open', go: ['gear', { id: one.id }] }].filter(Boolean));
  if (one === yours) return [() => answer({ at: 'column', over: label(view, d), words: `${start(whose(view, ship))} ${name} is in ${count > 1 ? 'these slots' : 'this slot'}`, lines: [one.sold ? `A new one costs ${num(o.price)} aUEC in ${o.short}.` : 'No shop sells it.', graded(one)] }), () => main(goHome(view, d)), () => links_];
  if (!one.sold) return [() => answer({ at: 'column', over: label(view, d), ...unsold(one, name) }), ...reasoned(view, () => main(elsewhere(one, name)), () => says), () => links([orMake(one), goHome(view, d)].filter(Boolean))];
  return [
    () => answer({ at: 'column', over: label(view, d, leads), words: missing ? `Save up for ${count > 1 ? `${num(count)} ${name}` : `the ${name}`}` : `Take ${count > 1 ? `${num(count)} ${name}` : `the ${name}`} for`, ...(missing ? {} : { number: num(o.cost), unit: 'aUEC' }), rest: missing ? `${num(o.cost)} aUEC ${counter(o, view)}` : counter(o, view), lines: [age(o, { look: 'full' })] }),
    ...reasoned(view, () => main(missing ? earn(missing) : { words: open.value ? 'Close the steps' : 'Show me the steps', sign: open.value ? 'up' : 'list', key: 'steps', go: () => { open.value = !open.value; view.redraw(); if (open.value) unfolded('how to'); } }), () => says, () => missing > 0 && saving(view, o.cost, missing)), () => links_,
  ];
}
/** Where a part comes from that no shop has a price for: the first true way, in the words of its own page (gear-thing.mjs). What lies around somewhere can often be made as well. */
const makes = (g) => g?.blueprint?.jobs > 0;
const fromWhere = (g) => ({ find: `found as loot${makes(g) ? ', or make it yourself' : ''}`, make: 'make it yourself', job: 'a job gives it', trade: 'Wikelo trades it', chance: 'Wikelo draws it as a prize', listed: 'in shops, price not known', soldout: 'sold out everywhere', old: `last seen ${howOld(g?.offer?.updatedAt, 'ago')}` })[g?.how] ?? (g?.blueprint ? 'has a blueprint, but no known job' : 'nobody knows where from');
function unsold({ get: g }, name) {
  switch (g?.how) {
    case 'find': return { words: `The ${name} is found, not sold`, rest: g.find?.where, lines: [!g.find ? 'Nobody has written down where it turns up.' : g.find.chance == null ? g.find.how : `${g.find.how}, ${num(g.find.chance)}% of the time`] };
    case 'make': return { words: `Make the ${name} yourself`, lines: [`No shop sells it. ${plural(g.blueprint.jobs, 'job')} ${g.blueprint.jobs === 1 ? 'gives' : 'give'} the blueprint.`] };
    case 'job': return { words: `A job gives the ${name}`, lines: [g.job.title ? `${g.job.from} gives it for the job "${g.job.title}".` : `${g.job.from} gives it for one of its jobs.`] };
    case 'old': return { words: `The ${name} was last seen in ${g.offer.short ?? g.offer.place}`, rest: `for ${num(g.offer.price)} aUEC`, lines: [age(g.offer, { look: 'full' })] };
    case 'listed': return { words: `The ${name} is in shops, price not known`, lines: ['CStone lists it. No player has reported a price.'] };
    default: return { words: { trade: `Wikelo trades the ${name}`, chance: `Wikelo draws the ${name} as a prize`, soldout: `The ${name} is sold out everywhere` }[g?.how] ?? `Nobody knows where the ${name} comes from`, lines: [g?.how === 'nobody' && g.blueprint && 'It has a blueprint, but nobody knows which job gives it.'] };
  }
}
const unpriced = (u) => u.get?.how === 'listed';
const blueprint = (g, words) => ({ words, sign: 'blueprint', go: ['blueprints', { id: g.blueprint.uuid }] });
const elsewhere = ({ id, get: g }, name) => (g?.how === 'make' ? blueprint(g, 'Open the blueprint') : g?.how === 'job' ? { ...OPEN_JOB, ...(g.job.uuid ? { go: ['jobs', { tab: 'job', id: g.job.uuid }] } : { words: `See jobs of ${g.job.from}`, go: ['jobs', { tab: 'all', q: g.job.from }] }) }
  : { words: g?.how === 'find' && g.find ? 'Show where to find it' : `Open the ${name}`, sign: 'arrow', go: ['gear', { id }] });
const orMake = ({ get: g }) => g?.how !== 'make' && makes(g) && blueprint(g, 'Or make it yourself');
/** "5 parts fit it, and nobody has written down where they come from.", where no shop sells any of them. */
function untold(list, [is, are]) {
  const n = list.length; const known = list.filter((u) => (u.get?.how ?? 'nobody') !== 'nobody').length; const says = `${plural(n, 'part')} ${n === 1 ? is : are}`;
  return n === 1 && (known || list[0].get?.blueprint) ? `${says}: ${fromWhere(list[0].get)}.` : known ? `${says}. For ${num(known)} of them it is written down how to get ${known === 1 ? 'it' : 'them'}.` : `${says}, and nobody has written down where ${n === 1 ? 'it comes' : 'they come'} from.`;
}

/** The damage over a minute is the same thing counted longer: it stands in the tile of the damage, not in one of its own. */
const apart = (all) => (all.some((m) => m.key === 'dps') ? all.filter((m) => m.key !== 'sustained') : all);
/** Its numbers, large, before and after. A press sorts the sheet below by one of them. */
function numbers(view, u, { by, title: words, own = false, empty: hole = false }) {
  const every = u?.metrics ?? []; const all = apart(every); const longer = all.length < every.length ? every.find((m) => m.key === 'sustained') : null; const some = all.length > 5 && !own ? all.filter((m) => m.verdict !== 'same').slice(0, 6) : all.slice(0, 6); if (!some.length) return null;
  const gap = (m) => (m.verdict === 'same' || m.stock == null || !m.stock ? null : NUMBERS[m.key]?.unit === '%' ? null : `${(m.value - m.stock) / Math.abs(m.stock) > 0 ? '+' : '−'}${much(Math.abs((m.value - m.stock) / m.stock))}`);
  const explained = [...some, longer].filter(Boolean).filter((m) => NUMBERS[m.key]?.what);
  return block({ title: explained.length ? h('span', words, ' ', info({ about: 'these numbers', title: 'What the numbers say', lines: explained.map((m) => `${NUMBERS[m.key].over ?? NUMBERS[m.key].name}: ${NUMBERS[m.key].what}`) })) : words, parts: [tiles(some.map((m) => ({ id: m.key, over: NUMBERS[m.key]?.over ?? NUMBERS[m.key]?.name ?? m.label, number: written(m), unit: NUMBERS[m.key]?.unit === 'a second' ? 'a second' : null, line: [own || hole || m.stock == null ? null : m.verdict === 'same' ? 'same as now' : [`now ${written({ ...m, value: m.stock })} `, gap(m) && tag(gap(m), { tone: m.verdict === 'better' ? 'good' : 'bad' })], m.key === 'dps' && longer?.value != null && [!own && !hole && m.stock != null && h('br'), `${written(longer)} over a minute${own || hole || longer.stock == null || longer.verdict === 'same' ? '' : `, now ${written({ ...longer, value: longer.stock })}`}`]].filter(Boolean), pressed: some.length > 1 ? m.key === by || (m.key === 'dps' && by === 'sustained') : null, go: some.length > 1 ? () => view.set({ by: m.key, order: null }) : null })), { across: some.length === 4 ? 2 : 3, about: `The numbers of the ${u.name}`, key: 'numbers' })] });
}
/** Everything side by side: bars where a number can be a length, else a list. */
function compared(view, { all, by, one, yours = null, own = true, press, type, count = 1, taste = false, mixed = new Set(all.map((u) => u.size)).size > 1 }) {
  const metric = (u) => u.metrics.find((m) => m.key === by?.key); const base = yours && metric(yours); const drawn = by && all.every((u) => (metric(u)?.value ?? 0) >= 0); const catches = (u) => { const worse = u.metrics.filter((m) => m.verdict === 'worse'); return worse.filter((m) => m.key !== 'sustained' || !worse.some((x) => x.key === 'dps')).map((m) => (NUMBERS[m.key]?.name ?? m.label).replace(/^./, (c) => c.toLowerCase())); }; // less damage a second is less over a minute, too
  const says = (u) => (u === yours ? null : taste && catches(u).length ? `worse: ${catches(u).join(', ')}` : u.sold ? place(u.pick, { home: view.me.place?.system, how: 'row' }) : fromWhere(u.get));
  const line = (u) => (mixed && u.size != null ? [`size ${num(u.size)}${says(u) ? ', ' : ''}`, says(u)] : says(u));
  const name = (u) => [bare(u.name, type), u.best && [' ', tag('best for you', { tone: 'good' })], u.isNew && [' ', tag('new', { tone: 'good' })]]; const cost = (u) => (u === yours ? (own ? 'yours' : 'in it now') : u.sold ? num(u.pick.cost ?? u.pick.price) : unpriced(u) ? 'no price' : 'not sold');
  if (!drawn) return rows({ about: 'What fits', key: 'fits', open: one?.id, rows: all.map((u) => ({ id: u.id, name: name(u), line: line(u), number: [by && written(metric(u)), cost(u)].filter(Boolean).join(', '), age: u.sold && u !== yours ? seen(u.pick) : null, go: press(u) })) });
  return bars({ look: view.form === 'tall' && all.length <= 8 ? 'wide' : 'rows', about: 'What fits', key: 'fits', heads: { name: '', bar: [NUMBERS[by.key]?.name ?? by.label, by.better === 'low' && ', less is better'].filter(Boolean).join(''), number: '', more: count > 1 ? `Price for ${num(count)}` : 'Price' }, line: base ? { value: base.value, words: `${own ? 'Yours' : 'Now'} ${written(base)}` } : null,
    rows: all.map((u) => ({ id: u.id, name: name(u), words: line(u), value: metric(u)?.value ?? null, number: written(metric(u)) ?? undefined, tone: u === one ? 'best' : u === yours ? 'third' : 'plain', here: u === one, more: cost(u), age: u.sold && u !== yours ? seen(u.pick) : null, go: press(u) })) });
}

// --- An empty slot where every module gives one thing and takes another ---
function forTrouble(view, d) {
  const { ship, plan, group: g, ups, gear, help } = d; const { need = null, part = null } = view.params; const more_ = kept('modules', false); const name = (x) => bare(x.name, g.type); const of = new Map(gear.map((x) => [x.entryId, x]));
  const does = (x) => of.get(x.entryId ?? x.id)?.effects ?? []; const good = (list, is) => list.filter((e) => e.good === is).map(said); const gives = (x) => [and(good(does(x), true)), and(good(does(x), false))];
  const sold = ups.filter((u) => u.sold).sort((p, q) => p.pick.total - q.pick.total); const listed = help ? help.map((x) => ups.find((u) => u.id === x.entryId)).filter((u) => u?.sold) : sold; const one = listed.find((u) => u.id === part) ?? (need ? listed[0] : null); const most = 5; const shown = listed.slice(0, more_.value ? undefined : most);
  const uses = one && of.get(one.id); const [plus, minus] = one ? gives(one) : [];
  return page(view, d, {
    thing: one && { id: one.id, kind: 'item', name: one.name },
    left: [
      () => (one ? answer({ at: 'column', over: label(view, d, 'The slot is empty'), words: `Take the ${name(one)} for`, number: num(one.pick.cost), unit: 'aUEC', rest: counter(one.pick, view), lines: [`${start([plus, minus].filter(Boolean).join(', but '))}.${uses?.active ? ` ${num(uses.charges)} uses of ${num(uses.seconds)} seconds.` : ''}`, age(one.pick, { look: 'full' })] })
        : answer({ at: 'column', over: label(view, d, 'The slot is empty'), words: 'What gives you the most trouble?', lines: [`${num(sold.length)} in shops fit. Every one gives one thing and takes another.`] })),
      () => one && main(toShop(one.pick, one.id)), () => pick({ about: 'What gives you the most trouble?', key: 'trouble', look: 'chips', value: need, rows: TROUBLE.map(([value, words]) => ({ value, words })), onpick: (value) => view.set({ need: value, part: null }) }),
      () => one && links([{ words: 'I have fitted it', sign: 'check', key: 'fitted', go: () => fit(view, ship, { ...one, type: g.type, label: g.label, slots: g.slots, count: g.count }) }, { words: 'Other shops', sign: 'shop', key: 'shops', go: (e) => otherShops(view, e.currentTarget, one) }]),
      () => onlyHere(view, plan.guided), () => view.need({ place: 'to see how far the shop is' }) ?? counted(view),
    ],
    sheet: () => card({ key: 'modules', parts: [
      block({ title: titled(need ? `${plural(listed.length, 'module')} ${listed.length === 1 ? 'helps' : 'help'}` : 'Modules in shops'), parts: [rows({ about: 'Modules', key: 'modules', open: one?.id, rows: shown.map((u) => { const all = does(u); return { id: u.id, name: name(u), marks: [...good(all, true).map((w) => tag(w, { tone: 'good' })), ...good(all, false).map((w) => tag(w, { tone: 'bad' }))], line: place(u.pick, { home: view.me.place?.system, how: 'row' }), number: num(u.pick.cost), age: seen(u.pick), go: u === one ? ['gear', { id: u.id }] : () => view.set({ part: u.id }) }; }) })] }),
      buttons([listed.length > most && button({ kind: 'small', key: 'more modules', words: more_.value ? 'Show fewer' : `${num(listed.length - most)} more`, go: () => { more_.value = !more_.value; view.redraw(); } })]),
    ] }),
  });
}
const SAYS = { resistance: 'rock resistance', instability: 'instability', window: 'green zone', power: 'laser power', extraction: 'extraction', inert: 'waste', shatter: 'damage when it shatters' };
/** "25% less rock resistance", "60% faster overcharge" */
const said = ({ key, label: words, n }) => (key === 'overcharge' || key === 'rate' ? `${num(Math.abs(n))}% ${n > 0 ? 'faster' : 'slower'} ${key === 'rate' ? 'green zone' : 'overcharge'}` : /speed/i.test(words) ? `${num(Math.abs(n))}% ${n > 0 ? 'faster' : 'slower'} ${words.toLowerCase().replace(' speed', '')}` : effect(n / 100, SAYS[key] ?? words.toLowerCase()));

// --- A whole kind of part ---
function wholeKind(view, d) {
  const { all, size, list, ship } = d; const { params } = view; const type = SLOT_OF[all.kind]; const open = kept('all rows', false); const lone = list.rows.length === 1 && !list.rows[0].sold ? list.rows[0] : null; const every = params.all === '1' || !!lone; const name = (u) => bare(u.name, type); // the only one there is stands there at once, sold or not
  const filtered = size != null && all.sizes.length > 1; const mixed = size == null && all.sizes.length > 1; // of all sizes together, each one says its own
  const rows_ = list.rows.filter((u) => every || u.sold); const measured = list.rows.find((u) => u.metrics.length)?.metrics ?? []; const by = measured.find((m) => m.key === params.by) ?? measured[0] ?? null;
  const top = list.rows.find((u) => u.id === list.best) ?? rows_.find((u) => u.sold) ?? lone; const one = list.rows.find((u) => u.id === params.part) ?? top; const most = Math.max(5, (view.form === 'tall' ? 8 : 6) - (measured.length > 3 ? 2 : 0) - (mixed ? 2 : 0)); const first = rows_.length === most + 1 ? most + 1 : most; const shown = rows_.slice(0, open.value ? undefined : first); if (one && one === list.rows.find((u) => u.id === params.part) && !shown.includes(one)) shown.push(one);
  const press = (u) => (u === one ? ['gear', { id: u.id }] : () => view.set({ part: u.id })); const o = one?.pick; const which = `${size != null ? `size ${num(size)} ` : ''}${kindOf(type, 1, all.label.replace(/s$/, ''))}`;
  return page(view, d, {
    thing: one && { id: one.id, kind: 'item', name: one.name },
    left: [
      () => (!one ? (list.rows.length ? empty({ at: 'column', words: list.rows.some(unpriced) ? 'Nobody has reported a price' : 'No shop sells one', line: untold(list.rows, ['is known', 'are known']) }) : empty({ at: 'column', words: 'No part fits all of this', line: 'Take away a filter.' }))
        : one.sold ? answer({ at: 'column', over: label(view, d, one === top && measured.length ? `${start(topOf(type))}${size != null ? ` of size ${num(size)}` : ''} in shops` : one === top ? 'The cheapest one' : start(which)), words: `${name(one)} for`, number: num(o.price), unit: 'aUEC', rest: counter(o, view), lines: [age(o, { look: 'full' }), graded(one, mixed)] })
          : answer({ at: 'column', over: label(view, d, start(which)), ...unsold(one, name(one)) })),
      () => (one ? main(one.sold ? toShop(o, one.id) : elsewhere(one, name(one))) : main(list.rows.length && !every ? { words: 'Show them all the same', sign: 'list', go: () => view.set({ all: '1' }) } : list.rows.length && filtered ? { words: 'Show all sizes', sign: 'list', go: () => view.set({ ...FRESH_LIST, size: 'all' }) } : !filtered ? { words: 'Back to Gear', sign: 'helmet', go: ['gear', {}] } : { words: 'Clear all filters', sign: 'close', go: () => view.set({ ...FRESH_LIST, size: 'all', fits: '0' }) })),
      () => one && (one.sold || orMake(one)) && links(one.sold ? [{ words: 'Other shops', sign: 'shop', key: 'shops', go: (e) => otherShops(view, e.currentTarget, one) }, { words: `Open the ${name(one)}`, sign: 'arrow', key: 'open', go: ['gear', { id: one.id }] }] : [orMake(one)]),
      () => (ship ? view.need({ place: 'to see how far the shop is' }) ?? counted(view) : view.need({ ship: 'to see only what fits' })),
    ],
    numbers: () => one && numbers(view, one, { by: by?.key, own: true, title: name(one) }),
    sheet: () => shown.length > 0 && card({ key: 'the whole kind', parts: [
      block({ title: titled(`${num(rows_.length)} ${every ? plural(rows_.length, 'part').replace(/^\S+ /, '') : 'in shops'}`), end: buttons([!lone && toggle({ words: 'Only what shops sell', key: 'sold', on: !every, onturn: (on) => view.set({ all: on ? null : '1' }) }), !lone && sorting(view, measured.length > 0)]),
        parts: [!measured.length && note({ words: 'Nobody has measured these parts, so they stand in the order of their price.' }), compared(view, { all: shown, by, one, press, type, mixed })] }),
      buttons([rows_.length > first && button({ kind: 'small', key: 'more rows', words: open.value ? 'Show fewer' : `${num(rows_.length - first)} more`, go: () => { open.value = !open.value; view.redraw(); } })]),
    ] }),
  });
}

/** The address names a slot that is not there, or one that could not be looked up. */
const nowhere = (view, { ship, plan }) => ({ scene: 'hangar', up: from(view, { ship }), left: !ship && !view.params.ship && !shipOf(view) ? [...askShip(view, 'Say it once. Then this page shows what fits it.'), () => links([{ words: 'All ship parts', sign: 'list', go: ['parts', { kind: 'Shield' }] }])] : [
  () => (!ship ? empty({ at: 'column', words: 'This ship is no longer in the data' }) : plan.waits ? empty({ at: 'column', words: 'Looking up what fits here', line: `That takes a few seconds, because nobody has opened the ${ship.name} yet.` }) : !plan.loaded && plan.error ? empty({ at: 'column', words: plan.error === 'offline' ? 'No internet' : `The slots of the ${ship.name} could not be looked up`, line: plan.error === 'offline' ? 'The slots of this ship were never looked up before, so they are not saved here.' : 'The wiki does not answer, and this ship was never looked up before.' }) : empty({ at: 'column', words: `${start(mine(view, ship) ? 'your' : 'the')} ${ship.name} has no such slot`, line: 'Its parts were listed anew since you were here.' })),
  () => !plan?.waits && main(ship && !plan.loaded && plan.error ? { words: 'Try again', sign: 'again', go: () => view.again() } : ship && !mine(view, ship) ? goHome(view, { ship }) : { words: 'Back to my ship', sign: 'ship', go: ['myship'] }), () => links([{ words: 'All ship parts', sign: 'list', go: ['parts', { kind: 'Shield' }] }]),
] });
