// Tools: which one for this task. One tool takes five heads, so it stands in the middle with all of them around it; the pressed one is the answer, with what the tool, its head and one filling cost together. Below stand the tools that do one single job and the three lists of small things that no other page has.
import { ages, and, answer, block, button, buyAt, buyWay, card, empty, few, h, info, late, link, links, main, num, rows, slots, start, tabs, toggle, where } from '../parts/index.mjs';
import { at, counter, door, free, howTo, known, moreGear, named, near, onlyHere, since, toShop, turnsUp } from './shared-gear.mjs';

export const title = 'Which tool do I need?';
export const lists = ['gear'];

/** The five tasks of the tool with many heads: how a task reads over the answer, its head in a sentence, by itself and in the drawing, and what fills it. */
const TASK = {
  'Move crates': ['To move crates', 'a tractor beam', 'tractor beam head', 'tractor'],
  'Mine by hand': ['To mine by hand', 'a mining head', 'mining head', 'mine', null, 'You need a backpack too: the gems need room.'],
  'Strip and repair hulls': ['To strip and repair hulls', 'a scraper', 'scraper', 'strip', 'canister'],
  'Heal others': ['To heal others', 'a medical head', 'medical head', 'heal', 'refill'],
  Cut: ['To cut', 'a cutter', 'OxyTorch', 'cut'],
};
const ALONE = { 'Big, heavy crates': 'crateup', 'Put out a fire': 'flame', 'Heal others': 'injury', 'Measure distances': 'reach' };
/** The three lists, by the first kind that is in them, and what stands on the tab of each kind. */
const HEAPS = { Knife: ['small', 'loot'], Magazine: ['guns', 'magazine'], Gadget: ['mining', 'chip'] };
const KINDS = { Knife: 'Knives', Grenade: 'Grenades', Flare: 'Flares', Magazine: 'Magazines', Sight: 'Sights', Barrel: 'Barrels', Light: 'Lights and lasers', Gadget: 'Gadgets' };
const heap = (l) => HEAPS[l.kinds[0]]?.[0] ?? l.label;
const SHUT = { list: null, kind: null, out: null, more: null };
/** "TruHold" for "TruHold Tractor Beam Attachment": the word one looks for on the shelf. */
const plain = (name) => name.split(' ')[0];
const piece = (r, role) => r.pieces.find((p) => p.role === role);

export async function load(view) {
  const { task = null, steps, list } = view.params; const t = await view.call('tools', free(view));
  const heads = t.rows.filter((r) => r.head); const now = heads.find((r) => r.task === (task ?? t.first)) ?? heads[0]; const open = t.lists.find((l) => heap(l) === list);
  const [help, kinds] = await Promise.all([steps && now.help ? view.call('coachAnswer', now.help) : null, open ? Promise.all(open.kinds.map(async (kind) => ({ kind, rows: (await view.call('partsList', { kind, ...free(view) })).rows }))) : null]);
  return { ...t, heads, now, alone: t.rows.filter((r) => !r.head), help, open: open && { ...open, kinds } };
}

const from = (r) => (r.sold ? `${num(r.pick.price)}, ${buyWay(r.pick, 'row')}` : r.inShops ? 'in shops' : r.lootable ? 'only as loot' : 'not in shops');
export async function find(text, view) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return null;
  const { lists: all, rows: tools } = await view.call('tools', free(view)); const kinds = all.flatMap((l) => l.kinds); const has = (said) => words.every((w) => said.toLowerCase().includes(w));
  const found = (await Promise.all(kinds.map(async (kind) => (await view.call('partsList', { kind, ...free(view) })).rows.filter((r) => has(`${r.name} ${KINDS[kind]}`)).map((r) => ({ name: r.name, sign: 'part', line: from(r), address: ['gear', { id: r.id }] }))))).flat();
  const own = tools.flatMap((r) => r.pieces.map((p) => ({ ...p, task: r.task }))).filter((p, i, list) => p.id && has(`${p.name} ${p.task}`) && list.findIndex((x) => x.id === p.id) === i);
  return [...own.map((p) => ({ name: p.name, sign: 'tool', line: [p.role === 'tool' && p.name.includes('Multi-Tool') ? 'takes five heads' : p.task, p.price != null && num(p.price)].filter(Boolean).join(', '), address: ['gear', { id: p.id }] })), ...found];
}

// --- The answer: what it takes for the task, and where all of it is ---
function head({ now: r }) {
  const [label, withIt, word, , filling, tip] = TASK[r.task] ?? [r.task, `the ${plain(r.head)}`, plain(r.head)]; const called = { tool: 'Multi-Tool', head: word, refill: filling ?? 'refill' }; const wanted = r.pieces.filter((p) => !p.ticked); const gone = wanted.find((p) => p.get);
  if (!wanted.length) return answer({ at: 'column', by: label, words: `You have a Multi-Tool with ${withIt}`, lines: ['Ticks stay until you change them.', tip] });
  if (gone) return answer({ at: 'column', by: label, words: gone.get.how === 'nobody' ? `No shop sells the ${called[gone.role]}` : `No shop has the ${called[gone.role]} right now`, lines: [gone.get.find ? `It turns up in loot. ${turnsUp(gone.get.find, []).words}` : gone.get.how === 'nobody' && 'Nobody has written down where it comes from.'] });
  const { top } = r; const n = wanted.length; const own = piece(r, 'tool').ticked; if (!top) return answer({ at: 'column', by: label, words: own ? `Take the ${word}` : `Take a Multi-Tool with ${withIt}`, lines: [`No shop is known that sells ${n > 1 ? 'them' : 'it'}.`, tip] }); const counters = top.shops; const those = (s) => and(wanted.filter((p) => p.shop === s.shop).map((p) => called[p.role]));
  return answer({ at: 'column', by: label, words: own ? `Take the ${word} for` : `Take a Multi-Tool with ${withIt} for`, number: num(r.cost), unit: 'aUEC',
    rest: counters.length > 1 ? `at ${and(counters.map((s) => door({ ...top, shop: s.shop })))}, ${where(top)}` : `${n === 2 ? 'both ' : n > 2 ? `all ${few(n)} ` : ''}${at({ ...top, shop: counters[0].shop })}`,
    lines: [known(top.oldest), counters.length > 1 ? `${start([...counters].reverse().map((s) => `${those(s)} at ${counter({ ...top, shop: s.shop })}`).join(', '))}.` : n > 2 && `${start(and(wanted.map((p) => called[p.role])))}.`, tip] });
}
/** What leads on: to the counter, to the page of what no shop has, and to the steps when everything is there. */
function next(view, { now: r }) {
  const wanted = r.pieces.filter((p) => !p.ticked); const gone = wanted.find((p) => p.get); const buy = !gone && wanted.length > 0 && !!r.top; const use = r.help && !view.params.steps && { sign: 'help', words: 'How do I use it?', key: 'use', go: () => view.set({ steps: true, ...SHUT }) };
  return [() => (gone ? main({ sign: 'search', words: gone.get.find ? 'Where it turns up' : 'More about it', go: ['gear', { id: gone.id }] }) : buy ? toShop({ ...r.top, shop: r.top.shops[0].shop }, wanted.map((p) => ({ id: p.id, count: 1, shop: p.shop })), r.top.shops.length) : use ? main(use) : !view.params.steps && moreGear()),
    () => links([(gone || buy) && use, r.task === 'Mine by hand' && { sign: 'box', words: 'Find a backpack', go: ['gear', { tab: 'armor', list: 'all', kind: 'backpack' }] }].filter(Boolean))];
}
function heads(view, { heads: all, now, multi, first }) {
  const cost = (p) => (p.ticked ? 'yours' : p.price != null ? num(p.price) : p.id ? 'not sold' : 'no shop known');
  return block({ title: `One tool, ${few(all.length)} heads`, key: 'heads', parts: [
    slots({ kind: 'tool', key: 'head', high: view.form === 'wide' ? 340 : null, about: `What the ${few(all.length)} heads do`, slots: all.map((r) => ({ id: r.task, head: TASK[r.task]?.[3], name: r.task, part: plain(r.head), price: cost(piece(r, 'head')), lit: r === now, go: () => view.set({ task: r.task === first ? null : r.task, steps: null }) })), thing: { name: multi.name, line: cost({ ...piece(now, 'tool'), price: piece(now, 'tool').price ?? multi.offer?.price }) } }),
    h('p.quiet', start(ages(all.flatMap((r) => r.pieces).filter((p) => p.price != null))))] });
}

// --- Tools for one job, and the doors to the small things ---
function alone(view, { alone: all }) {
  return card({ key: 'alone', title: 'Made for one thing', line: ['They need no head.', start(ages(all.map((r) => r.top && { updatedAt: r.top.oldest })))], side: rows({ look: 'tall', about: 'Tools for one job', key: 'alone', rows: all.map((r) => { const [p] = r.pieces; return { id: r.tool, sign: ALONE[r.task] ?? 'tool', name: r.task, line: [r.tool, !p.ticked && !r.sold && (p.id ? 'not sold' : 'no shop known')].filter(Boolean).join(', '), number: p.ticked ? 'yours' : r.sold ? num(r.cost) : null, unit: r.sold && !p.ticked && !r.top.here ? buyAt({ ...r.top, shop: r.top.shops?.[0]?.shop }, counter({ ...r.top, shop: r.top.shops?.[0]?.shop })) : null, go: p.id ? ['gear', { id: p.id }] : null }; }) }) });
}
const doors = (view, { lists }) => { const all = lists.filter((l) => l.count); return all.length > 0 && card({ key: 'doors', title: 'Small things and parts', side: rows({ look: 'tall', about: 'Small things and parts', key: 'doors', rows: all.map((l) => ({ id: heap(l), sign: HEAPS[l.kinds[0]]?.[1] ?? 'part', name: l.label, number: num(l.count), unit: 'kinds' /* the numbers above them are prices */, go: () => view.set({ list: heap(l), steps: null }) })) }) }); };

// --- One of the three lists. Nobody has measured these things, so what counts is the price and the way ---
const FEW = 8;
function everything(view, { open: { label, kinds } }) {
  const { kind = kinds[0].kind, out = null, more = null } = view.params; const all = (kinds.find((k) => k.kind === kind) ?? kinds[0]).rows; const turn = (patch) => () => view.set({ more: null, ...patch });
  const byName = (x, y) => x.name.localeCompare(y.name, 'en', { numeric: true }); const sold = all.filter((r) => r.inShops).sort((x, y) => y.sold - x.sold || (kind === 'Magazine' || !x.sold ? 0 : x.pick.price - y.pick.price) || byName(x, y)); const others = all.filter((r) => !r.inShops).sort(byName); const rest = out || !sold.length; const list = rest ? others : sold; const shown = more ? list : list.slice(0, FEW);
  const why = (r) => (r.lootable ? (r.blueprintId ? 'loot or crafted' : 'only as loot') : r.blueprintId ? 'only crafted' : 'nobody knows where');
  const row = (r) => ({ id: r.id, name: named(r), line: rest ? why(r) : r.pick ? null : 'price not known', number: r.pick ? num(r.pick.price) : null, unit: r.pick ? near(r.pick) : null, age: r.pick && late(r.pick.updatedAt) ? r.pick.updatedAt : null, go: ['gear', { id: r.id }] });
  return card({ key: 'all', parts: [
    block({ title: h('span', label, ' ', info({ about: 'this list', title: label, lines: ['Nobody has measured these things, so there are no numbers to hold against each other.', kinds.some((k) => k.kind === 'Magazine') && 'A magazine has the name of the gun it belongs to.'].filter(Boolean) })), end: button({ kind: 'sign', sign: 'close', ear: 'Close the list', key: 'close list', go: turn(SHUT) }) }),
    kinds.length > 1 && tabs({ about: 'What to list', key: 'kinds', open: kind, rows: kinds.map((k) => ({ id: k.kind, words: KINDS[k.kind] ?? k.kind, count: k.rows.length })), onpick: (id) => turn({ kind: id === kinds[0].kind ? null : id, out: null })() }),
    rows({ look: 'one', about: KINDS[kind] ?? label, key: 'all', heads: { name: rest ? 'Not in shops' : ['In shops', since(shown.map((r) => r.pick))].filter(Boolean).join(', '), number: '' }, rows: shown.map(row) })].filter(Boolean),
  link: [list.length > FEW && { sign: more ? 'up' : 'plus', words: more ? 'Fewer' : `${num(list.length - FEW)} more`, key: 'more', go: () => view.set({ more: more ? null : true }) },
    rest ? sold.length > 0 && { sign: 'left', words: 'What shops sell', key: 'in or out', go: turn({ out: null }) } : others.length > 0 && { words: `${num(others.length)} not in shops`, key: 'in or out', go: turn({ out: true }) }] });
}

export function draw(view, d) {
  const { now, multi, help, open } = d; if (!now) return { scene: 'space', left: [() => empty({ at: 'column', words: 'The list of tools is not in yet', line: 'It appears here by itself.' })] };
  const more = help ? () => howTo(view, { help, id: now.help, title: help.title, about: 'How to use it' }) : open ? () => everything(view, d) : null; const slim = more && view.form === 'narrow'; const [go, others] = next(view, d);
  return {
    scene: 'space', // the drawing with its names and prices lies on it in every form: no crate and no wreck may stand behind them
    lists: more ? { open: help ? 'steps' : 'all', back: { words: 'Back to the tools', go: () => view.set({ steps: null, ...SHUT }) } } : null,
    left: [() => head(d), go, others, () => multi.id && toggle({ words: 'I have a Multi-Tool', key: 'have it', on: multi.ticked, onturn: (on) => view.call('setHave', multi.id, on) }), () => onlyHere(view, d.guided), () => (now.top && !multi.ticked || !multi.offer ? view.need({ place: 'Then you see how far each shop is.' }) : null)],
    right: slim ? [more] : [() => heads(view, d)],
    cards: slim ? null : more ? [more] : [() => alone(view, d), () => doors(view, d)],
  };
}
