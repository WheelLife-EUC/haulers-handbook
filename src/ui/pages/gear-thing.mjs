// One thing, the side "Get it": how one comes by it and whether it is any good. The large line is howToGet() of the service, the shops stand under it by price. At the right it stands beside the others of its kind, then the other ways to get it, and folded what nobody needs at first. The side "Sell it" belongs to Sell and trade.
import { a, and, answer, block, button, buttons, buyAt, buyWay, card, chooser, empty, facts, fold, gauges, h, howOld, info, link, links, liters, main, note, num, numberField, OPEN_JOB, picture, plural, rows, sceneFor, short, small, start, tabs, tag, where, who } from '../parts/index.mjs';
import { at, behind, chance, choose, counter, drawn, FIND, free, inYour, known, leads, listed, near, onlyHere, per, toShop, turnsUp, whereIs } from './shared-gear.mjs';
import { NUMBERS, SLOT_OF, written as ofPart } from './shared-ships.mjs';

export const title = (d) => (d?.e ? `Is the ${d.e.name} any good, and how do I get it?` : 'How do I get it?');
export const lists = ['gear'];

// --- What it is held against: the best and the typical one of its kind, or the part in the own ship ---
const TABS = { armor: ['helmet', 'torso', 'arms', 'legs', 'undersuit', 'backpack'], meds: ['medicine', 'food', 'drink'] };
const tabOf = (kind) => Object.keys(TABS).find((tab) => TABS[tab].includes(kind)) ?? 'weapons';
/** What one of them and many of them are called, and what the first number says about it: "Hits hardest of all rifles". */
const KINDS = { pistol: ['pistol', 'pistols'], smg: ['submachine gun', 'submachine guns'], rifle: ['rifle', 'rifles'], lmg: ['machine gun', 'machine guns'], sniper: ['sniper rifle', 'sniper rifles'], shotgun: ['shotgun', 'shotguns'], crossbow: ['crossbow', 'crossbows'], launcher: ['launcher', 'launchers'], torso: ['piece of torso armor', 'torso armor'], helmet: ['helmet', 'helmets'], arms: ['piece of arm armor', 'arm armor'], legs: ['piece of leg armor', 'leg armor'], undersuit: ['undersuit', 'undersuits'], backpack: ['backpack', 'backpacks'], food: ['meal', 'meals'], drink: ['drink', 'drinks'] };
const SAYS = { dps: ['Hits hardest of all', 'Hits harder than most', 'Hits as hard as most', 'Hits less hard than most'], less: ['Protects best of all', 'Protects better than most', 'Protects as well as most', 'Protects less than most'], store: ['Holds more than all other', 'Holds more than most', 'Holds as much as most', 'Holds less than most'], food: ['Fills you best of all', 'Fills you better than most', 'Fills you as well as most', 'Fills you less than most'], water: ['Quenches thirst best of all', 'Quenches thirst better than most', 'Quenches thirst as well as most', 'Quenches thirst less than most'], speed: ['The fastest of all', 'Faster than most', 'As fast as most', 'Slower than most'], hp: ['The strongest of all', 'Stronger than most', 'As strong as most', 'Weaker than most'], other: ['The best of all', 'Better than most', 'As good as most', 'Weaker than most'] };
/** Which numbers count, their plain names, and how each is written. Of a part the first three the service gives, with the names and units its own pages use. */
const NAMES = { dps: ['Damage a second'], full: ['Full damage up to', ' m'], mag: ['Shots'], less: ['Takes off a hit', '%'], cold: ['Cold down to', ' °C'], hot: ['Heat up to', ' °C'], store: ['Room', '', liters], food: ['Against hunger'], water: ['Against thirst'] };
const named = (m, part) => (part && m.key !== 'dps' ? NUMBERS[m.key]?.name : NAMES[m.key]?.[0]) ?? m.label;
/** Against the own part, where one number is bigger or smaller than the other. All others: "more cooling", "less cooling". */
const THAN = { hp: ['stronger', 'weaker'], speed: ['faster', 'slower'], force: ['stronger', 'weaker'], radius: ['wider', 'narrower'], ir: ['better at finding heat', 'worse at finding heat'], count: ['more missiles', 'fewer missiles'] };
const SHOWN = { weapons: ['dps', 'full', 'mag'], armor: ['less', 'cold', 'hot', 'store'], food: ['food', 'water'], drink: ['water', 'food'] };
const LOW = ['cold'];
const fine = (v) => (Math.abs(v) >= 100 ? num(Math.round(v)) : Math.abs(v) < 0.1 ? String(Number(v.toPrecision(2))) : num(Math.round(v * 10) / 10));
const written = (m, value = m.value, part = m.part) => (part ? ofPart({ ...m, value }) : `${(NAMES[m.key]?.[2] ?? fine)(value)}${NAMES[m.key]?.[1] ?? ''}`);
/** How long the bar is when the typical one reaches to the middle. A longer bar is always the better one: where less is better it is turned round. The best of all would be the wrong end, one rifle that reaches 4,800 m makes all others look bad. */
const against = (v, typical, low) => { const more = v > 0 && typical > 0 ? (low ? typical / v : v / typical) : v < 0 && typical < 0 ? (low ? v / typical : typical / v) : v === typical ? 1 : (v < typical) === low ? 2 : 0.1; return Math.min(more / 2, 1); };

/** What the service knows about its kind, cut down to what the page shows. own: the part of this kind in the own ship, when this one fits there. */
async function measured(view, e, line) {
  if (!line && !e.stats.length) return null;
  const [got, typical] = await Promise.all([line ? view.call('gear', { tab: tabOf(line.kind), kind: line.kind, ...free(view) }) : view.call('partsList', { kind: e.what, size: e.size, ...free(view) }), view.call('middleOf', line?.kind ?? e.what, e.size)]);
  const value = (r, key) => (line ? r[key] : r.metrics.find((m) => m.key === key)?.value) ?? null; const me = got.rows.find((r) => (line ? r.key === line.key : r.id === e.id)); if (!me) return null;
  const mine = !line && me.fits && got.rows.find((r) => r.yours); const own = mine && mine.id !== me.id ? mine : null;
  const numbers = (line ? SHOWN[line.kind] ?? SHOWN[tabOf(line.kind)] ?? [] : me.metrics.slice(0, 3).map((m) => m.key)).map((key) => { const all = got.rows.map((r) => value(r, key)).filter((v) => v != null); const v = value(me, key); const beside = own ? value(own, key) : typical?.numbers.find((m) => m.key === key)?.value ?? null; const { better, label, unit } = line ? {} : me.metrics.find((m) => m.key === key); const low = line ? LOW.includes(key) : better === 'low';
    return { key, label, unit, part: !line, low, value: v, beside, bar: v == null ? null : beside == null ? 0.5 : against(v, beside, low), lower: all.filter((x) => (low ? x > v : x < v)).length, equal: all.filter((x) => x === v).length, all: all.length }; }).filter((m) => m.value != null || (m.key === 'dps' && m.all > 0));
  const [first] = numbers; const pen = line?.kind === 'medicine'; const others = got.rows.filter((r) => r !== me && (pen || (first && value(r, first.key) != null))).sort((x, y) => (pen ? (y.cure === me.cure) - (x.cure === me.cure) || y.sold - x.sold : value(y, first.key) - value(x, first.key)));
  const rivals = others.slice(0, 8).map((r) => ({ key: line ? r.key : r.id, name: r.name, does: pen ? r.does[0] : null, number: pen ? null : written(first, value(r, first.key)) }));
  return { numbers, rivals, own: own ? { id: own.id, name: own.name } : null, yours: !line && !!me.yours, count: got.rows.length, sizes: sizes(line, got.rows) };
}

/** Nobody sees from a backpack's name or picture how big it is: its class as the title, and the most that the two others hold. */
function sizes(line, rows) {
  if (line?.kind !== 'backpack') return null; const most = (w) => Math.max(0, ...rows.filter((r) => r.weight === w).map((r) => r.store ?? 0));
  const others = ['light', 'medium', 'heavy'].filter((w) => w !== line.weight && most(w)).map((w, i) => `${i ? w : start(w)} ones ${i ? '' : 'hold '}up to ${liters(most(w))}`);
  return { title: `${start(line.weight)} backpack`, others: others.join(', ') || null };
}

// --- What only the web knows (where it turns up, its text and picture) takes seconds: the page stands without it and is asked again once it is there ---
const slow = new Map(); const AGAIN = 60000; // id -> null while it is on its way, then the answer. What a site did not tell is asked for again after a minute
function details(view, id) {
  const known = slow.get(id); if (known?.errors.length && Date.now() - known.at > AGAIN) slow.delete(id);
  if (!slow.has(id)) { slow.set(id, null); view.call('entryMore', id).then((got) => got ?? { found: [], errors: [] }, () => ({ found: [], errors: ['the wiki'] })).then((got) => { slow.set(id, { ...got, at: Date.now() }); if (view.params.id === id) view.again(); }); }
  return slow.get(id);
}
export async function load(view) {
  const { id } = view.params; const e = await view.call('entry', id); if (!e) return { e: null }; const own = free(view);
  const [how, offers, side, stash, goals] = await Promise.all([view.call('howToGet', id, own), view.call('offers', id, { side: 'buy' }), view.call('gearCompare', [id], own), view.call('stash'), view.call('goals')]);
  const line = side.things[0] ?? null; const [looks, kind] = await Promise.all([line ? view.call('gearLooks', id, own) : [], measured(view, e, line)]);
  const name = e.name.toLowerCase();
  return { e, how, offers: offers.rows, line, looks, kind, shop: chosen(e, line, how), own: stash.filter((s) => s.entryId === id || s.what.toLowerCase() === name),
    goal: goals.own.find((g) => g.from?.id === id || g.steps.some((s) => !s.done && s.text.toLowerCase() === name)) ?? null, more: details(view, id) };
}

/** "Nightstalker" of 'P4-AR "Nightstalker" Rifle'. */
const color = (name) => /["'](.+)["']/.exec(name)?.[1] ?? name;
/** The shop to go to. Things that differ only in their color are one thing, unless one asks for a color that is sold: then `as` is the one the shop has. `only` names the own star system where Guide me changed the answer. */
function chosen(e, line, how) {
  if (line?.sold && line.id === e.id) return { o: line.pick, id: line.pick.id, as: line.pickAs === e.name ? null : line.pickAs, only: line.guided };
  return { o: how.how === 'buy' ? how.offer : null, id: e.id, as: null, only: how.guided };
}

// --- The answer: exactly one line for each case of howToGet() ---
const plainTitle = (goal) => goal.title.replace(/ \(.*\)$/, '');
const watch = (view, e) => async () => { await view.call('pin', e.id, !e.pinned); if (!e.pinned) view.toast('It is on your Home page now.'); view.again(); };
const tell = (view, e, words) => main({ sign: e.pinned ? 'check' : 'star', words: e.pinned ? 'Watching' : words, pressed: e.pinned, go: watch(view, e) });
function advice(view, d) {
  const { e, how: g, offers } = d; const { o, id, as } = d.shop; const unit = e.kind === 'commodity' ? 'aUEC for 1 SCU' : 'aUEC'; const trade = (t) => main({ words: 'See the trade', sign: 'swap', go: ['progress', { tab: 'trade', id: t.uuid }] });
  if (o) return { words: 'Buy it for', number: num(o.price), unit, rest: at(o), lines: [known(o.updatedAt), as && `Sold there as ${color(as)}, only the color differs.`, view.me.money != null && o.price > view.me.money && `${num(o.price - view.me.money)} aUEC are missing.`], button: toShop(o, id) };
  switch (g.how) {
    case 'soldout': { const last = offers.find((x) => x.group === 'shut'); return { words: 'Sold out everywhere', lines: [last && `${start(buyAt(last))} had it last, for ${num(last.price)} aUEC. That is ${howOld(last.updatedAt)}.`], button: tell(view, e, 'Tell me when a shop has it') }; }
    case 'listed': return { words: 'In shops, price not known', lines: ['CStone lists it. No player has reported a price.'], button: tell(view, e, 'Tell me when that changes') };
    case 'old': { const last = g.offer; return { words: 'Buy it for about', number: num(last.price), unit, rest: at(last), lines: [`The report is ${howOld(last.updatedAt).replace(', old', ' old')}, so expect a different price.`], button: toShop(last, e.id) }; }
    case 'trade': return { words: 'Trade it with Wikelo', lines: [`He gives ${g.trade.gives > 1 ? `all ${num(g.trade.gives)} pieces` : 'it'} for the trade "${g.trade.title}".`], button: trade(g.trade) };
    case 'job': return { words: 'A job gives it', lines: [g.job.title ? `${g.job.from} gives it for the job "${g.job.title}".` : `${g.job.from} gives it for one of its jobs. Nobody has written down which one.`], button: main({ sign: 'job', ...(g.job.uuid ? { ...OPEN_JOB, go: ['jobs', { tab: 'job', id: g.job.uuid }] } : { words: `See jobs of ${g.job.from}`, go: ['jobs', { tab: 'all', q: g.job.from }] }) }) };
    case 'find': { const f = g.find; if (!f) return { words: 'Find it as loot', lines: ['No shop sells it, and nobody has written down where it turns up.'], button: tell(view, e, 'Tell me when a shop has it') };
      const to = whereIs(f.where); return { words: FIND[f.how]?.[0] ?? 'Find it as loot', lines: [turnsUp(f, d.more?.found ?? []).words, 'No shop sells it.'], button: to ? main({ sign: 'question', ...to }) : tell(view, e, 'Tell me when a shop has it') }; }
    case 'make': return { words: 'Make it yourself', lines: [`No shop sells it, and nobody has found one. ${plural(g.blueprint.jobs, 'job')} ${g.blueprint.jobs === 1 ? 'gives' : 'give'} the blueprint.`], button: main({ words: 'Open the blueprint', sign: 'blueprint', go: ['blueprints', { id: g.blueprint.uuid }] }) };
    case 'chance': { const luck = e.prizeFor.find((p) => p.uuid === g.trade.uuid)?.luck; return { words: 'Trade for a chance at it', lines: [`Wikelo draws 1 of ${num(luck?.of ?? g.trade.sets)} things for the trade "${g.trade.title}".`, luck?.rare && 'This one almost never comes.'], button: trade(g.trade) }; }
    // A goal of the helper brings it: "Kill the worm", "Fire the orbital laser".
    default: if (g.goal) return { words: plainTitle(g.goal), lines: ['That is how you come by it. No shop sells it.'], button: main({ sign: 'goal', words: 'Open the goal', go: ['progress', { tab: 'goal', id: g.goal.id }] }) };
      return { words: 'Nobody knows how to get this', lines: [g.blueprint ? 'It has a blueprint, but nobody knows which job gives it.' : 'No shop, no find and no job are written down.'], button: tell(view, e, 'Tell me when that changes') };
  }
}

// --- The left column ---
const sizeOf = (e, line) => line?.what ?? [e.what, e.size != null && `size ${e.size}`, e.grade && `grade ${e.grade}`].filter(Boolean).join(', ');
const head = (view, { e, line }) => who({ end: view.form === 'narrow' ? sides({ e }) : null, picture: drawn({ ...e, kind: line?.kind ?? e.kind }), name: e.name, sub: sizeOf(e, line), tags: [e.illegal && tag('illegal', { sign: 'forbidden', tone: 'bad' }), e.isNew && tag('new in 5.0')].filter(Boolean) });
const sides = ({ e }) => tabs({ about: 'Two sides of it', key: 'sides', open: 'get', rows: [{ id: 'get', words: 'Get it', go: ['gear', { id: e.id }] }, { id: 'sell', words: 'Sell it', go: ['sell', { tab: 'worth', id: e.id }] }] });

/** The service takes no more than this in one line of the notebook. */
const MOST = 1e9;
/** Writes down where it is left. The place comes by its name. */
function writeDown(view, { e }, el) {
  const now = { place: short(view.me.place?.place), amount: 1 };
  const count = numberField({ words: 'How many', value: 1, min: 0, max: MOST, whole: true, onvalue: (n) => { now.amount = n ?? 0; } });
  const send = async () => { if (count.querySelector('[aria-invalid="true"]')) return; /* the field says why */ await view.call('addStash', e.name, now.place, now.amount, e.id); box.close(); view.toast(`${now.place} is written down.`, { button: { words: 'What I left somewhere', go: ['sell', { tab: 'left' }] } }); view.again(); };
  const places = async (q) => [{ name: null, rows: (await view.call('places', { q, limit: 6 })).rows.map((p) => ({ id: p.id, name: p.name, line: p.around })) }];
  const box = small({ at: el, title: 'Where do you leave it?', content: [chooser({ words: 'Place', value: now.place, find: places, onpick: (p) => { now.place = p.name; } }), count, button({ words: 'Write it down', sign: 'write', go: send })] });
}
/** What one has already, each place with its "Taken". */
function mine(view, { e, own }) {
  const count = own.reduce((n, s) => n + s.amount, 0);
  const taken = async (s, box) => { box.close(); await view.call('removeStash', s.id); view.again(); view.toast(`${e.name} is off the list.`, { undo: async () => { await view.call('restoreStash', s); view.again(); } }); };
  const open = (ev) => { const box = small({ at: ev.currentTarget, title: `You have ${num(count)}`, content: rows({ about: 'Where they lie', key: 'own', rows: own.map((s) => ({ id: s.id, name: `${num(s.amount)} ${inYour(s.place)}`, line: `Written down ${howOld(s.at, 'ago')}`, button: { words: 'Taken', go: () => taken(s, box) } })) }) }); };
  return { sign: 'box', words: own.length === 1 ? `You have ${num(count)} ${inYour(own[0].place)}` : `You have ${num(count)}: ${and(own.map((s) => `${num(s.amount)} ${inYour(s.place)}`))}`, go: open };
}
/** What one should know before one buys: what is there already, who wants it, that it is forbidden. */
function notes(view, d) {
  const { e, line, goal, own, kind } = d; const [w] = e.wanted; const g = goal ?? (e.goal?.id === d.how.goal?.id ? null : e.goal);
  return facts([own.length > 0 && mine(view, d), line?.ammo && { sign: 'magazine', words: `A magazine ${line.ammo.pick ? `costs ${num(line.ammo.pick.price)}, ${buyWay(line.ammo.pick, 'row')}, ${howOld(line.ammo.pick.updatedAt)}` : 'is not sold'}`, go: ['gear', { id: line.ammo.id }] }, kind?.yours && { sign: 'ship', words: `It is in your ${view.me.ship?.name ?? 'ship'}` }, g && { sign: 'goal', words: `You need it for ${goal ? 'your' : 'the'} goal: ${g.title}`, go: ['progress', { tab: 'goal', id: g.id }] },
    w && { sign: 'swap', words: `Wikelo wants ${w.scu ? `${num(w.scu)} SCU` : num(w.count ?? 1)} for ${w.prize === 'a random prize' || !w.prize ? w.prize ?? `the trade "${w.title}"` : a(w.prize)}`, go: ['progress', { tab: 'trade', id: w.uuid }] },
    e.illegal && { sign: 'forbidden', tone: 'care', words: h('span', 'Guards fine you for it. ', e.risks.length > 0 && info({ about: 'the fines', title: 'Guards fine you for it', lines: e.risks })) },
    e.usedIn.count > 0 && good(view, d) && { sign: 'blueprint', words: `${plural(e.usedIn.count, 'blueprint')} ${e.usedIn.count === 1 ? 'uses' : 'use'} it`, go: ['blueprints', { material: e.usedIn.key }] }].filter(Boolean), { key: 'know' });
}
function others(view, d, el) {
  const { e, more, goal } = d; const add = async () => { await view.call('addGoalFrom', 'entry', e.id); view.toast('Added to your goals.', { button: { words: 'Open goals', go: ['progress', { tab: 'goals' }] } }); view.again(); };
  const box = small({ at: el, title: 'More', content: links([{ sign: 'pin', words: 'Write down where I leave it', go: () => { box.close(); writeDown(view, d, el); } }, goal?.from?.id === e.id ? { sign: 'goal', words: 'Open the goal', go: ['progress', { tab: 'goal', id: goal.id }] } : { sign: 'goal', words: 'Add to goals', go: () => { box.close(); return add(); } },
    more?.url && { words: 'Wiki page', out: true, go: more.url }, e.cstone && { words: 'CStone page', out: true, go: e.cstone }].filter(Boolean)) });
}
function quiet(view, d) {
  const { e } = d; const bought = d.shop.o || d.how.how === 'old';
  return buttons([bought && link({ sign: e.pinned ? 'check' : 'star', words: e.pinned ? 'Watching' : 'Watch the price', key: 'watch', go: watch(view, e) }), link({ sign: 'dots', words: 'More', key: 'more', go: (ev) => others(view, d, ev.currentTarget) })].filter(Boolean));
}

// --- The shops ---
const go = (o, id) => leads(o, id).go;
const shopRow = (o, id) => ({ id: o.terminalId, name: short(o), line: [counter(o), where(o, { how: 'row' }).split(', ').slice(1).join(', ')].filter(Boolean).join(', '), number: num(o.price), age: o.updatedAt, here: o.here, go: go(o, id) });
function ladder(view, d) {
  const { e, offers } = d; const it = d.shop.as ? 'the plain one' : 'it'; const open = offers.filter((o) => o.group === 'open'); const old = offers.filter((o) => o.group === 'old').length; if (offers.length < 2) return null; const all = { words: `${open.length === 2 ? 'Both' : `All ${num(open.length)}`} shops${old ? `, ${plural(old, 'old report')}` : ''}`, key: 'all shops', go: () => view.set({ shops: 'best' }) };
  if (open.length < 2) return links([{ ...all, words: open.length ? `${plural(offers.length - 1, 'old report')}` : `All ${plural(offers.length, 'old report')}` }]);
  // each with the name over its door: whoever flies there has to find the shop as well
  const steps = () => block({ title: view.form === 'narrow' ? null : `${plural(open.length, 'shop')} sell ${it}`, key: 'ladder', parts: [rows({ about: 'Shops that sell it', key: 'ladder', rows: [...open].sort(ORDERS.cheap[1]).slice(0, 4).map((o) => shopRow(o, e.id)) })], link: all });
  return view.form === 'narrow' ? fold({ words: `${plural(open.length, 'shop')} sell ${it}`, key: 'ladder' }, steps) : steps();
}
const ORDERS = { best: ['Best for you', () => 0], cheap: ['Cheapest', (x, y) => x.price - y.price || x.total - y.total], near: ['Nearest', (x, y) => (x.jumps ?? 9) - (y.jumps ?? 9) || (x.minutes ?? 999) - (y.minutes ?? 999) || x.price - y.price] };
/** All shops in three orders. Reports of over 60 days ago stand at the end, folded. */
function shopList(view, { e, offers }) {
  const by = ORDERS[view.params.shops] ? view.params.shops : 'best'; const row = (o) => shopRow(o, e.id);
  const open = offers.filter((o) => o.group === 'open').sort(ORDERS[by][1]); const shut = offers.filter((o) => o.group === 'shut'); const old = offers.filter((o) => o.group === 'old');
  const part = (list, key, about) => rows({ about, key, rows: list.map(row), first: view.form === 'tall' ? 10 : 6 });
  return card({ key: 'shops', parts: [block({ title: open.length ? `${plural(open.length, 'shop')} ${open.length === 1 ? 'sells' : 'sell'} it` : 'Only old reports', end: button({ kind: 'sign', sign: 'close', ear: 'Close', key: 'close shops', go: () => view.set({ shops: null }) }) }),
    open.length > 1 && tabs({ about: 'In which order', key: 'order', open: by, rows: Object.entries(ORDERS).map(([id, [words]]) => ({ id, words })), onpick: (id) => view.set({ shops: id }) }),
    open.length > 0 && part(open, 'open shops', 'Shops that sell it'), shut.length > 0 && fold({ words: 'Sold out', count: shut.length, key: 'shut' }, () => part(shut, 'shut shops', 'Sold out')),
    old.length > 0 && (open.length ? fold({ words: 'Older than 60 days', count: old.length, key: 'old' }, () => part(old, 'old shops', 'Older than 60 days')) : part(old, 'old shops', 'Older than 60 days'))].filter(Boolean) });
}

// --- At the right ---
/** In one column a card is a line that opens: the answer first, the rest for whoever wants it. */
const aside = (view, gist, { title, ...rest }) => (view.form === 'narrow' ? fold({ words: title, gist, key: rest.key }, () => card(rest)) : card({ title, ...rest }));
const photo = ({ e, line, more }) => { const it = drawn({ ...e, kind: line?.kind ?? e.kind }); return more?.image ? picture({ url: more.image, alt: e.name, credit: { words: 'Star Citizen Wiki', go: more.url }, larger: true, instead: it }) : it; };
/** Two of a kind side by side: which one, is asked in a small window. */
const beside = ({ line, kind }, over = null) => line && kind?.rivals.length > 0 && { sign: 'swap', words: 'Compare it', key: 'compare', go: (ev) => choose(ev.currentTarget, { title: `Compare the ${line.name} with`, over, rows: kind.rivals.map((r) => ({ id: r.key, name: r.name, line: r.does, number: r.number, go: ['gear', { compare: [line.key, r.key] }] })) }) };
/** Is it any good? One sentence, and the numbers of its kind, each with a mark for the typical one. */
function good(view, d) {
  const { e, line, kind, more } = d; if (line?.cure || line?.kind === 'medicine') return cures(view, d);
  if (!kind?.numbers.length) { const says = prose(more?.description)?.split('\n')[0]; return says || more?.image ? aside(view, null, { title: 'About it', key: 'good', size: 's', line: [says ? h('span.quiet', says) : 'Nobody has measured this one.'], side: photo(d) }) : null; }
  const { own, numbers } = kind; const [one, many] = KINDS[line?.kind] ?? [`${e.what.toLowerCase()} of size ${e.size}`, `${plural(2, e.what.toLowerCase()).replace(/^\S+ /, '')} of size ${e.size}`]; const [first] = numbers; const rank = first.value == null ? null : first.lower + first.equal === first.all && first.equal < first.all / 3 ? 0 : first.lower > first.all * 0.6 ? 1 : first.lower + first.equal >= first.all * 0.4 ? 2 : 3;
  const word = named(first, first.part); const sized = first.unit?.trim() !== '%' && first.value > 0 && first.beside > 0; const ahead = own && sized ? Math.round((first.value / first.beside - 1) * 100) : 0; // a share of a share, or of nothing, says nothing
  const than = () => (first.beside == null ? 'Nobody has measured yours' : ahead ? `${num(Math.abs(ahead))}% ${(THAN[first.key] ?? [`more ${word.toLowerCase()}`, `less ${word.toLowerCase()}`])[ahead > 0 ? 0 : 1]} than yours` : sized || first.value === first.beside ? 'As good as yours' : (first.value > first.beside) !== first.low ? 'Better than yours' : 'Weaker than yours');
  // Fewer than five of a kind have no typical one: no "most" then, no bar, only its numbers, and the best of them all if it is the one.
  const all = SAYS[first.key] ?? SAYS.other; const best = () => (first.all > 1 && first.all === kind.count && first.equal === 1 && first.lower === first.all - 1 ? all[0].replace(/ of all$/, ` of the ${num(first.all)}`) + ` ${many}` : null);
  const says = rank == null ? 'Nobody has measured how hard it hits' : own ? than() : first.beside == null ? best() : line ? `${all[rank]} ${many}` : `${all[rank].replace(/ of all$/, '')} of its size`; const name = own ? own.name : one;
  return aside(view, says, { title: kind.sizes?.title ?? (own ? `Against your ${own.name}` : numbers.every((m) => m.beside == null) ? 'What it can do' : `Against a typical ${one}`), key: 'good', size: numbers.length > 3 ? 'l' : 'm', line: [says, kind.sizes?.others, numbers.some((m) => m.beside != null) && h('span', `The mark is ${own ? 'yours' : 'a typical one'} `, info({ about: 'the bars', title: own ? 'The mark in the middle is the one in your ship' : 'The mark in the middle is a typical one', lines: [own ? null : 'Half of its kind have more, half have less.', 'A longer bar is always the better one.'].filter(Boolean) }))].filter(Boolean),
    parts: gauges(numbers.map((m) => ({ name: named(m, m.part), have: m.bar, of: m.beside == null ? null : 1, middle: m.beside == null ? null : 0.5, none: 'not known', right: m.value == null ? null : h('b', written(m)), long: m.value == null ? null : `${named(m, m.part)} ${written(m)}${m.beside != null ? `, ${own ? `your ${name}` : `a typical ${name}`} ${written(m, m.beside)}` : ''}` }))),
    link: [beside(d, word),
      !line && { words: `All ${many}`, go: ['parts', { kind: e.what, size: e.size }] }].filter(Boolean), side: photo(d) });
}
/** A pen: what it helps against, and how much of the drug one may take. */
function cures(view, d) {
  const { line } = d; const limit = 50; const [says, ...rest] = line.does;
  return aside(view, null, { title: 'What it does', key: 'good', size: 'm', line: [says, ...rest], parts: line.drug > 0 ? gauges([{ name: 'Drug level', have: line.drug, of: 100, limit, right: h('span', h('b', `+${num(line.drug)}`), `, stay under ${limit}`), long: `One raises your drug level by ${line.drug}. Above ${limit} you take an overdose.` }]) : null, link: [beside(d), { words: 'All medicine', go: ['gear', { tab: 'meds', list: 'medicine' }] }].filter(Boolean), side: photo(d) });
}
/** Of a thing that only goes into something else: what it is for. */
const purpose = (view, d) => (d.e.usedIn.count > 0 ? aside(view, null, { title: 'What it is for', key: 'for', size: 's', number: num(d.e.usedIn.count), unit: d.e.usedIn.count === 1 ? 'blueprint' : 'blueprints', line: `${d.e.usedIn.count === 1 ? 'uses' : 'use'} ${d.e.name}`, link: { words: d.e.usedIn.count === 1 ? 'See the blueprint' : 'See all blueprints', go: ['blueprints', { material: d.e.usedIn.key }] }, side: photo(d) }) : null);
/** Every way the large line has not named yet: where it turns up (the best place of each kind), who gives it, what makes it. */
function ways(view, d) {
  const { e, how: g, more } = d; const { o } = d.shop; const all = (more?.found ?? []).filter((f) => f.how !== 'Reward from jobs'); const said = !o && g.how === 'find' && g.find ? turnsUp(g.find, all).said.map((f) => `${f.how} ${f.where}`) : [];
  const found = all.filter((f) => !said.includes(`${f.how} ${f.where}`)); const best = [...Map.groupBy(found, (f) => f.how).values()].map(([f]) => f).slice(0, 3); const told = !o && ['trade', 'chance'].includes(g.how) ? g.trade.uuid : null; const jobs = g.blueprint?.jobs ?? 0;
  const list = [
    ...best.map((f) => ({ id: f.how, picture: FIND[f.how]?.[2] ?? 'crate', name: FIND[f.how]?.[0] ?? 'Find it as loot', line: listed(f.where), number: chance(f), unit: f.chance == null ? null : per(f), go: whereIs(f.where)?.go })),
    ...e.prizeFor.filter((p) => p.uuid !== told).map((p) => ({ id: p.uuid, picture: 'crate', name: p.luck ? 'Trade for a chance at it' : 'Trade it with Wikelo', line: `${p.luck ? 'He draws it at random for' : 'He gives it for'} the trade "${p.title}"`, number: p.luck ? `1 of ${num(p.luck.of)}` : null, go: ['progress', { tab: 'trade', id: p.uuid }] })),
    // A blueprint that no known job gives is no way to get anything: it stands under "More about it".
    g.blueprint && (o || g.how !== 'make') && (jobs > 0 || e.blueprint?.isDefault) && { id: 'make', picture: 'fabricator', name: 'Make it yourself', line: e.blueprint?.isDefault ? 'You have the blueprint from the start' : `${plural(jobs, 'job')} ${jobs === 1 ? 'gives' : 'give'} the blueprint`, go: ['blueprints', { id: g.blueprint.uuid }] }].filter(Boolean);
  if (!list.length && more) return null;
  return aside(view, null, { title: h('span', 'Other ways to get it ', best.length > 0 && info({ about: 'where it turns up', title: 'Where it turns up', lines: ['Worked out from the game files. Other places are possible.'] })), key: 'ways',
    parts: [list.length > 0 && rows({ about: 'Ways to get it', key: 'ways', rows: list }), !more && h('p.quiet', { role: 'status' }, 'Looking up the details. That takes a few seconds.')].filter(Boolean), link: found.length > best.length ? { words: `${plural(found.length - best.length, 'more place')}`, go: ['sell', { tab: 'worth', id: e.id, places: 'find' }] } : null });
}

// --- What nobody needs at first ---
const HEAD = /^(?=Manufacturer:|Item Type:)(?:(?:[A-Z][\w.-]*(?: [A-Z][\w.-]*)*: ?[^\n]*\n)+\s*\n)+/;
const EXTRA = { 'Carrying Capacity': 'Holds', 'Carry Capacity': 'Holds', Backpacks: 'Backpacks that fit', 'Backpack Compatibility': 'Backpacks that fit', 'Core Compatibility': 'Fits torso armor', 'G-Force Tolerance': 'G-force tolerance', 'Effective Range': 'Range', Attachments: 'Attachments' };
/** The game's own texts start with lines like "Item Type: Pistol", which the page says already. Those that no other number tells stand with the numbers. */
const prose = (words) => words?.replace(HEAD, '');
const alsoSaid = (words) => (HEAD.exec(words ?? '')?.[0] ?? '').split('\n').map((l) => l.split(/: ?/)).filter(([k, v]) => EXTRA[k] && (EXTRA[k] !== 'Holds' || /\dk/i.test(v))).map(([k, v]) => ({ label: EXTRA[k], value: EXTRA[k] === 'Holds' ? `${num(parseFloat(v) * 1000)} µSCU` : v.replace(/(?<=\d)m$/, ' m') }));
/** The lists write units as the game does. Room in liters says something, µSCU does not. */
const plain = (v) => v.replace(/([\d,.]+) µSCU/g, (_, n) => liters(Number(n.replace(/,/g, '')))).replace(/(?<=\d)\/s$/, ' a second').replace(/(?<=\d)s$/, ' s');
const FIRES = { burst: 'in bursts', charged: 'charged first', single: 'one shot at a time', rapid: 'as long as you hold the trigger' };
const PLAIN = { 'Damage taken away': 'Takes off every hit', 'Blood drug level': 'Drug level', DPS: 'Damage a second', 'Damage per shot': 'A shot', 'Full damage to': 'Full damage up to' };
function numbers({ e, line, more }) {
  const given = line ? line.rows.filter((r) => r.value != null) : e.stats.length ? e.stats : more?.stats ?? []; const own = line?.fire && line.fire !== 'beam' ? [{ label: 'How it fires', value: [line.pellets && `all ${num(line.pellets)} pellets at once`, FIRES[line.fire]].filter(Boolean).join(', ') }] : [];
  const all = [...given, ...own, ...alsoSaid(more?.description).filter((x) => !given.some((k) => k.label === x.label)), e.size != null && { label: 'Size', value: e.size }, e.grade && { label: 'Grade', value: e.grade }, e.itemClass && { label: 'Class', value: e.itemClass }, e.maker && { label: 'Maker', value: e.maker }].filter(Boolean);
  return all.filter((s) => s.unit?.trim() !== '%' || s.value !== 0).map((s) => (s.key && !line ? { words: h('b', ofPart(s)), more: named(s, true) } : { words: h('b', plain(`${typeof s.value === 'number' ? fine(s.value) : s.value}${s.unit ?? ''}`)), more: PLAIN[s.label] ?? s.label }));
}
function folds(view, d) {
  const { e, line, looks, more, kind } = d; const all = numbers(d); const said = prose(more?.description); const first = kind?.numbers.length || line?.kind === 'medicine' ? null : said?.split('\n')[0]; const rest = first ? said.slice(first.length).trim() : said;
  const at = (l) => (l.sold ? { number: num(l.pick.price), unit: near(l.pick), age: l.pick.updatedAt } : { line: l.inShops ? 'in shops, price not known' : l.loot ? 'found as loot' : l.blueprintId ? 'only crafted' : 'nobody knows where' });
  return block({ key: 'rest', parts: [
    looks.length > 1 && fold({ words: plural(looks.length, 'color'), key: 'colors' }, () => [h('p.quiet', line.kind === 'food' || line.kind === 'drink' ? 'The same values under other names.' : 'The same numbers, only the colors differ.'), rows({ look: 'one', about: 'Colors', key: 'colors', first: 8, rows: looks.map((l) => ({ id: l.name, name: l.color ?? 'Plain', ...at(l), here: l.id === e.id, go: l.id && l.id !== e.id ? ['gear', { id: l.id }] : null })) })]),
    all.length > 0 && fold({ words: 'All numbers', key: 'numbers' }, () => facts(all, { across: true })),
    (rest || more?.url || e.cstone || d.how.blueprint) && fold({ words: 'More about it', key: 'about' }, () => [rest && h('div.texts', rest.split(/\n+/).map((p) => h('p', p))), links([d.how.blueprint && { words: 'The blueprint', sign: 'blueprint', go: ['blueprints', { id: d.how.blueprint.uuid }] }, more?.url && { words: 'Wiki page', out: true, go: more.url }, e.cstone && { words: 'CStone page', out: true, go: e.cstone }].filter(Boolean))])].filter(Boolean) });
}
/** The wiki did not answer, or there is no internet and no site is to blame: what is known without it stands there all the same. */
const lost = (view, { e, more }) => more?.errors.length > 0 && note({ sign: 'globe', key: 'details', words: more.errors.includes('offline') ? 'No internet, so some details are missing.' : 'Some details could not be loaded: Star Citizen Wiki.', buttons: [{ words: 'Try again', go: () => { slow.delete(e.id); view.again(); } }] });

/** Where its kind is used, so that it is another picture than on the list one comes from and on the way to the shop. */
const home = ({ e, line }) => (e.kind === 'commodity' ? 'crates' : line ? { weapons: 'bunker', armor: 'outpost', meds: 'outpost' }[tabOf(line.kind)] : /^Mining/.test(e.what) ? 'mine' : /^(Salvage|Scraper)/.test(e.what) ? 'wreck' : SLOT_OF[e.what] ? 'hangar' : sceneFor({ page: 'gear-thing' }));

export function draw(view, d) {
  if (!d.e) return { scene: 'crates', left: [() => empty({ at: 'column', words: 'This one is no longer in the data', main: main({ sign: 'search', words: 'Look up something else', go: () => view.search() }) })] };
  const { e } = d; const { button: press, ...say } = advice(view, d); const all = !!view.params.shops && d.offers.length > 0; const wide = view.form === 'wide'; const rungs = wide && !all && ladder(view, d);
  return {
    scene: behind(view, home(d), all), low: !all, thing: { id: e.id, kind: e.kind, name: e.name }, lists: all ? { open: true, back: { words: `Back to the ${e.name}`, go: () => view.set({ shops: null }) } } : null,
    left: [() => head(view, d), () => view.form !== 'narrow' && sides(d), () => answer({ at: 'column', ...say }), () => press, () => quiet(view, d), () => onlyHere(view, d.shop.only), () => notes(view, d), () => view.need({ place: 'Then you see how far each shop is.' })],
    // The wide window has two columns from top to bottom, so the shops are a card among the others; elsewhere they stand under the answer.
    third: all || wide ? null : [() => ladder(view, d)],
    right: [() => (all ? shopList(view, d) : good(view, d) ?? purpose(view, d) ?? ways(view, d))],
    cards: all ? [] : [() => rungs && card({ key: 'ladder', parts: [rungs] }), () => (good(view, d) ?? purpose(view, d)) && ways(view, d), () => folds(view, d)],
    foot: [() => lost(view, d)],
  };
}
