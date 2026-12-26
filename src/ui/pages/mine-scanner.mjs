// The scanner: a number goes in, what the rock is comes out. It is read in the middle of a flight, so the field, the answer and how hard the rock is stand first, before what one can learn at leisure.
import { age, answer, block, board, buttons, card, few, gauges, inline, kept, main, note, num, numberField, numberLine, ordinal, pick, rocks, rows, small, start, tiles, withKeys } from '../parts/index.mjs';
import { MEANS, SCU, found, noPrice, oreName, temper } from './shared-mine-1.mjs';

export const title = 'What is this rock?';
export const lists = ['mining'];
const MOST = 999999; // far more than any scanner shows
const LAST = 5; // so many of the numbers typed before stay in reach
/** A scanner number is always whole: a comma, a space or a dot before three digits only parts the thousands. */
const typed = (text) => { const n = Number(String(text ?? '').trim().replace(/[,.\s](?=\d{3}(?!\d))/g, '').replace(/[,\s]/g, '')); return n > 0 && Number.isInteger(n) ? n : null; };

/** What one thing of each kind shows, out of all places: the number most of them agree on, how many rocks of an ore stand together, and the ores that show another number somewhere. */
function numbers(areas, ores) {
  const by = {}; const group = {}; const own = new Map();
  for (const a of areas) for (const g of a.groups) for (const i of g.items) {
    if (!i.signature) continue; const o = g.kind === 'ship' && ores.find((x) => x.name === i.name);
    if (o) { group[o.key] = Math.max(group[o.key] ?? 1, i.cMax ?? 1); if (i.signature !== o.signature) own.set(o.key, { key: o.key, name: oreName(o), number: i.signature, area: a.name }); } else if (g.kind !== 'ship') { const seen = by[g.kind] ??= {}; seen[i.signature] = (seen[i.signature] ?? 0) + 1; }
  }
  return { group, own: [...own.values()].sort((x, y) => x.number - y.number), kinds: Object.fromEntries(Object.entries(by).map(([kind, seen]) => [kind, Number(Object.entries(seen).sort((x, y) => y[1] - x[1])[0][0])])) };
}
/** The five groups of ship ores. `falls`: the cheapest of each group is worth more than the next group on average, so the rule of thumb may be said. */
function groups(ores) {
  const all = [...Map.groupBy(ores.filter((o) => o.signature), (o) => o.tier).values()].map((g) => { const by = [...g].sort((x, y) => x.signature - y.signature); const pay = g.map((o) => o.refinedPrice); const known = pay.every((p) => p != null); return { from: by[0].signature, to: by.at(-1).signature, names: by.map(oreName), least: known ? Math.min(...pay) : null, middle: known ? pay.reduce((x, y) => x + y, 0) / pay.length : null }; }).sort((x, y) => x.from - y.from);
  return { tiers: all, falls: all.every((g, i) => g.least != null && (!i || all[i - 1].least > g.middle)) };
}

/** Of the things that show this number only those one can meet where the player is, as long as there are any. */
const near = (hit, areas, system) => { const there = new Set(areas.filter((a) => a.system === system).flatMap((a) => a.groups.filter((g) => g.kind === hit.kind).flatMap((g) => g.items.filter((i) => i.signature === hit.each).map((i) => i.name)))); const names = hit.names.filter((x) => there.has(x)); return names.length ? { ...hit, names } : hit; };

export async function load(view) {
  const n = typed(view.params.n); const system = view.me.place?.system ?? null;
  const [ores, areas, keys, all] = await Promise.all([view.call('ores', { method: 'Ship' }), view.call('areas'), view.call('keys'), n ? view.call('signature', n) : []]); const hits = all.map((h) => near(h, areas, system));
  const usual = hits.filter((h) => h.usual); const one = usual.length === 1 ? usual[0] : hits.length === 1 ? hits[0] : null; const o = one?.kind === 'ship' ? ores.find((x) => x.name === one.names[0]) : null; let ore = null;
  if (o) {
    const here = await view.call('ore', o.key, system ? { system } : {}); const best = here.best?.price != null || !system ? here.best : (await view.call('ore', o.key)).best;
    const at = areas.filter((a) => a.groups.some((g) => g.kind === 'ship' && g.items.some((i) => i.name === o.name && i.signature === one.each)));
    ore = { key: o.key, name: oreName(o), number: o.signature, only: one.each !== o.signature && at.length ? { area: at[0].name, system: at[0].system, more: at.length > 1 } : null, near: !!system && areas.some((a) => a.system === system && a.groups.some((g) => g.kind === 'ship' && g.items.some((i) => i.name === o.name && i.signature === o.signature))), price: best?.price ?? null, updatedAt: best?.updatedAt ?? null, nth: o.refinedPrice == null ? null : ores.indexOf(o) + 1, of: ores.length, instability: here.instability, resistance: here.resistance };
  }
  const fits = n && !hits.length ? await Promise.all((await view.call('nearNumbers', n)).map(async (x) => ({ number: x.number, hit: near((await view.call('signature', x.number))[0], areas, system) }))) : [];
  return { n, one, ore, fits, system, usual, others: hits.filter((h) => !h.usual && h !== one && (!system || h.systems.includes(system))), ...numbers(areas, ores), ...groups(ores), sheet: ores.filter((x) => x.signature).map((x) => ({ key: x.key, name: oreName(x), number: x.signature })), pulse: keys.find((k) => k.group === 'Scanning' && k.action === 'Radar ping' && !k.device)?.keys[0] ?? null };
}

export const find = (text, view, d) => { const like = text.trim().toLowerCase(); return d.sheet.filter((o) => o.name.toLowerCase().includes(like)).map((o) => ({ name: o.name, sign: 'scanner', line: `one rock shows ${num(o.number)}`, address: ['mine', { tab: 'scanner', n: o.number }] })); };

/** Where one goes with a find that is no ore for ships. */
const WORTH = { hand: ['Which gem is worth it?', 'hand'], vehicle: ['Which gem is worth it?', 'roc'], plants: ['Which plant is worth it?', 'plants'] };
const strip = ['mine', { tab: 'start', way: 'rented-salvage-ship' }];

export function draw(view, d) {
  const lately = kept('typed before', []); const whole = kept('all numbers', false); const { one, ore } = d; const flat = view.form === 'narrow';
  const put = (n) => { if (d.n && d.n !== n && (one || d.usual.length)) lately.value = [d.n, ...lately.value.filter((x) => x !== d.n)].slice(0, LAST); view.set({ n }); };
  const turn = (on) => { whole.value = on; view.redraw(); };
  const hit = (x) => { const f = found(x); return { id: `${x.kind} ${x.each}`, name: f.words, line: [f.names, x.count > 1 ? `${num(x.each)} each` : f.names && num(x.each)].filter(Boolean).join(', '), sign: f.sign, go: x.kind === 'ship' ? () => put(x.each * x.count) : WORTH[x.kind] ? ['mine', { tab: 'ores', how: WORTH[x.kind][1] }] : x.kind === 'salvage' ? strip : null }; };
  const can = (often, about) => (often.length || d.others.length) && rows({ about, rows: [...often, ...d.others].map(hit), first: often.length || (one ? 0 : Infinity), more: `${few(d.others.length, true)} more, but rare` });

  const empty = () => [
    () => answer({ at: 'column', words: 'Type the number, and you see what the rock is', lines: [d.pulse && withKeys(`Hold [${d.pulse}] in the game and let go: a pulse shows numbers around you.`)] }),
    () => lately.value.length > 0 && pick({ about: 'Numbers you typed before', rows: lately.value.map((n) => ({ value: n, words: num(n) })), onpick: put }),
  ];
  const nothing = () => [
    () => answer({ at: 'column', live: true, words: `No rock shows ${num(d.n)}`, lines: ['Look at your scanner once more. It also counts rocks that stand close together.'] }),
    () => d.fits.length > 0 && block({ title: 'The nearest that do fit', parts: rows({ look: 'one', about: 'The nearest numbers that do fit', rows: d.fits.map((x) => ({ id: x.number, name: num(x.number), line: found(x.hit).words, go: () => put(x.number) })) }) }),
  ];
  const many = () => [
    () => answer({ at: 'column', live: true, words: `${num(d.n)} can be one of ${few((d.usual.length ? d.usual : d.others).length)}`, lines: [!d.usual.length && 'Each of them is rare. Look at your scanner once more.'] }),
    () => can(d.usual, 'What it can be'),
  ];
  const single = () => {
    const what = found(one); const to = WORTH[one.kind]; const place = ore?.only && !ore.only.more ? `${ore.only.area}` : null; const only = !place && one.systems.length === 1 ? `, only in ${one.systems[0]}` : '';
    const nth = ore?.nth && `${ordinal(ore.nth)} of ${num(ore.of)} ores by price${only}`; const old = ore?.price != null && age(ore.updatedAt, { look: 'full' });
    const away = d.system && !one.systems.includes(d.system); const doubt = away && place && ore.near ? `This number shows only on ${place}.` : away ? `That is not found in ${d.system}.` : !one.usual ? 'So many hardly ever stand together.' : null; // the ore may lie here all the same, only with another number
    const again = away && place && ore.near ? `In ${d.system} one rock of ${ore.name} shows ${num(ore.number)}.` : 'Look at your scanner once more.'; const care = () => doubt && !flat && note({ tone: 'care', words: doubt, line: again });
    const says = () => answer({ at: 'column', live: true, words: what.words, rest: ore?.price != null && [`${num(ore.price)} aUEC for 1 `, SCU()], lines: [
      ...(flat && old && nth ? [inline(['refined', old, nth])] : [ore?.price != null ? inline(['refined', old]) : old, ore && ore.price == null && start(noPrice(view)), nth]), place && !doubt && `This number shows only on ${place}.`, flat && ore && inline(temper(ore).map((t) => `${t.name} ${t.words}`)),
      !ore && (what.names ?? (one.kind === 'salvage' && one.names.every((n) => /^Debris \(/.test(n)) ? 'Nobody publishes what is still in it.' : null)), flat && doubt && note({ tone: 'care', words: `${doubt} ${again}` })] });
    const press = () => (ore ? main({ sign: 'refinery', words: `Refine or sell ${ore.name}`, go: ['mine', { tab: 'refine', key: ore.key }] }) : one.kind === 'salvage' ? main({ sign: 'wreck', words: 'How to strip a wreck', go: strip }) : to && main({ sign: 'coin', words: to[0], go: ['mine', { tab: 'ores', how: to[1] }] }));
    const more = () => ore && buttons([{ sign: 'pin', words: 'Where to find more', go: ['mine', { tab: 'ore', id: ore.key }] }]);
    return [says, care, press, more, () => ore && !flat && gauges(temper(ore)), () => can([], 'What else it can be')]; // in the small window the words of the gauges stand with the answer: all that counts in the cockpit is in view, and the main button too
  };

  const also = [['plants', 'plants and loose hull pieces', 'plant'], ['hand', 'gems for your hands', 'gems'], ['vehicle', 'gems for a ROC', 'roc']].filter(([kind]) => d.kinds[kind]).map(([kind, words, picture]) => ({ id: kind, picture, words, number: d.kinds[kind], go: () => put(d.kinds[kind]) }));
  const elsewhere = d.own.length > 0 && { words: `Other numbers on ${d.own[0].area}`, sign: 'list', go: (e) => small({ at: e.currentTarget, title: `One rock on ${d.own[0].area} shows`, content: () => rows({ look: 'one', about: `Numbers on ${d.own[0].area}`, key: 'own', rows: d.own.map((x) => ({ id: x.key, name: x.name, number: num(x.number), go: ['mine', { tab: 'scanner', n: x.number }] })) }) }) };
  const most = Math.min(6, Math.max(1, ...Object.values(d.group))); const upTo = `All numbers for 1 to ${num(most)} rocks`; const each = Array.from({ length: most }, (_, i) => i + 1);
  const lesson = () => card({ title: d.falls ? 'The lower the group, the more it is worth' : 'What one rock shows', link: { words: upTo, sign: 'list', go: () => turn(true) }, side: numberLine({ groups: d.tiers, lit: ore?.number, here: ore?.name, onpick: (name) => put(d.sheet.find((x) => x.name === name).number) }) });
  const sheet = () => card({ title: upTo, line: 'The most valuable first. A row ends where the usual group ends.', link: { words: 'Show only the groups', sign: 'left', go: () => turn(false) }, parts: board({ about: upTo, columns: each.map((i) => (i === 1 ? '1 rock' : `${num(i)} rocks`)), rows: d.sheet.map((x) => ({ name: x.name, cells: each.map((i) => (i > d.group[x.key] ? null : { words: num(x.number * i), on: d.n === x.number * i, go: () => put(x.number * i) })) })) }) });
  return {
    scene: one ? 'space' : 'rocks', low: !one, cursor: 'scanner number',
    left: [() => numberField({ words: 'Your scanner shows', look: 'large', whole: true, max: MOST, key: 'scanner number', value: d.n, onvalue: put }), ...(!d.n ? empty() : one ? single() : d.usual.length || d.others.length ? many() : nothing())],
    third: view.form === 'wide' ? [() => block({ title: 'Also on your scanner', parts: rows({ look: 'one', about: 'Also on your scanner', key: 'also', rows: also.map((x) => ({ id: x.id, name: num(x.number), line: x.words, go: x.go })) }), link: elsewhere || null })] : [],
    right: [() => one && rocks({ each: one.each, count: one.count, kind: found(one).draw, words: ore && one.count > 1 ? `One rock of ${ore.name} shows ${num(one.each)}, several show the sum` : null })],
    cards: [() => (whole.value ? sheet() : lesson()), () => view.form !== 'wide' && also.length > 0 && card({ size: 's', title: 'Also on your scanner', link: elsewhere || null, side: tiles(also.map((x) => ({ id: x.id, picture: x.picture, number: num(x.number), name: x.words, go: x.go })), { look: 'counts', across: also.length, about: 'Other numbers' }) })],
    about: { about: 'the numbers of the scanner', title: 'How the scanner counts', lines: ['A group of rocks shows one number: what a single rock shows, times how many there are. So the number tells you what it is before you fly over.', `Instability: ${MEANS.instability}`, `Resistance: ${MEANS.resistance}`, `Green zone: ${MEANS['green zone']}`] },
  };
}
