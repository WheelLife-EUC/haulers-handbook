// Medicine and food: what helps right now. Who comes here is often in trouble, so the page asks for what is wrong and not for the name of a pen: six troubles stand as tiles, the pen for the pressed one is the answer. Below them stands what fills hunger and thirst; the steps to a healed injury and the list of all 147 things open in its place.
import { ages, answer, bars, block, button, card, empty, h, info, inline, kept, links, main, num, pick, sceneFor, start, tabs, tiles, where } from '../parts/index.mjs';
import { at, behind, cost, free, howTo, known, named, oneOf, onlyHere, paid, since, toShop, turnsUp, whereIs } from './shared-gear.mjs';

export const title = 'What helps me right now?';
export const lists = ['gear'];

/** How it feels, and what the pen for it does, in the words of somebody who is in trouble. */
const TROUBLE = {
  Coagulant: ['drop', 'Hurt, bleeding', 'Hurt or bleeding?', 'It restores health and gets a downed friend up.'],
  Oxygen: ['helmet', 'No air', 'No air left?', 'It refills the oxygen of your suit. You need an undersuit.'],
  Painkiller: ['injury', 'Cannot walk', 'Cannot walk or hold things?', 'It lets you walk again for a while.'],
  Adrenaline: ['target', 'Shaky aim', 'Aim shaky, moving slowly?', 'It eases a concussion and tired muscles.'],
  Steroids: ['person', 'Breathing trouble', 'Trouble breathing, weak, eyes inflamed?', 'It eases all three for a while.'],
  RadiationTreatment: ['waves', 'Radiation', 'Radiation?', 'It treats radiation sickness. Leave the place first.'],
  OverdoseRevival: ['warn', 'Overdose', 'Took too much?', 'It ends an overdose and brings your drug level down faster.'],
};
const FIRST = 'Coagulant';
const SHUT = { list: null, from: null, by: null, out: null };
/** "MedPen" for "MedPen (Hemozal)", "ReadyMeal" for "ReadyMeal (Beef Chunks)". */
const plain = (name) => name.replace(/ \(.*\)$/, '');
const pen = (r) => plain(r.name);
const an = (r) => `${/^[AEIO]/.test(r.name) ? 'an' : 'a'} ${pen(r)}`;

export async function load(view) {
  const { trouble = FIRST, steps: open, list } = view.params;
  const [cures, near, help, all] = await Promise.all([view.call('cures', free(view)), view.call('nearestWith', null, { limit: 1 }), open ? view.call('coachAnswer', 'heal-myself') : null, list ? view.call('gear', { tab: 'meds', ...free(view) }) : null]);
  const now = cures.rows.find((r) => r.cure === trouble) ?? cures.rows[0] ?? null; const [here] = near.rows; const bed = near.nearest?.clinic;
  // The next bed: here, when the place has a clinic. Without a place, or from one that has no position, nobody can say which one is near.
  return { ...cures, now, help, all, bed: near.ask ? null : here?.flight?.here && here.services.includes('clinic') ? here : bed?.flight || bed?.near ? bed : null };
}

export async function find(text, view) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return null;
  const { rows: all } = await view.call('gear', { tab: 'meds', ...free(view) });
  const said = (r) => `${r.name} ${r.what} ${r.does.join(' ')} ${TROUBLE[r.cure]?.[1] ?? ''}`.toLowerCase();
  return all.filter((r) => r.id && words.every((w) => said(r).includes(w))).map((r) => ({ name: r.name, sign: SIGN[r.kind], line: [r.does[0]?.replace(/\.$/, ''), r.sold ? `${num(r.pick.price)}, ${where(r.pick, { how: 'row' })}` : r.inShops ? 'in shops' : 'not sold'].filter(Boolean).join(', '), address: ['gear', { id: r.id }] }));
}

// --- What helps, and what else can be wrong ---
const HEALS = 'A medical bed heals the injury itself.';
function head({ now: r }) {
  const [, , asks, does] = TROUBLE[r.cure]; const find = r.get?.find;
  if (!r.offer) return answer({ at: 'column', by: asks, words: `No shop sells ${an(r)} right now`, lines: [find ? `It turns up in loot. ${turnsUp(find, []).words}` : 'Nobody has written down where it comes from.', r.cure !== 'Oxygen' && HEALS] });
  return answer({ at: 'column', by: asks, words: `Use ${an(r)} for`, number: num(r.offer.price), unit: 'aUEC', rest: at(r.offer, true), lines: [known(r.offer.updatedAt), does, r.cure === 'OverdoseRevival' ? 'So does a medical bed, which heals the injury itself too.' : r.cure !== 'Oxygen' && HEALS] });
}
/** The beds of the place one is at, or the way to the nearest ones. */
const bed = (view, { bed: b }) => (!b ? { sign: 'clinic', words: 'Where is a medical bed?', go: ['places', { tab: 'list', services: 'clinic' }] }
  : b.flight?.here ? { sign: 'clinic', words: `Medical beds are here in ${b.short}`, go: ['places', { tab: 'place', id: b.id }] } : { sign: 'clinic', words: ['Next medical bed: ', b.short], go: ['way', { place: b.name, system: b.system, placeId: b.id }] });
function troubles(view, { rows: all, now }) {
  const six = all.filter((r) => TROUBLE[r.cure] && r.cure !== 'OverdoseRevival');
  return block({ title: 'What is wrong?', key: 'troubles', parts: [
    tiles(six.map((r) => ({ id: r.cure, sign: TROUBLE[r.cure][0], name: TROUBLE[r.cure][1], line: `${pen(r)} ${r.offer ? num(r.offer.price) : 'not sold'}`, pressed: r === now, go: () => view.set({ trouble: r.cure === FIRST ? null : r.cure }) })), { across: view.form === 'tall' ? 2 : 3, look: 'door', about: 'What is wrong?', key: 'trouble' }),
    h('p.quiet', start(ages(six.map((r) => r.offer))))] });
}
/** How much of the drug one pen brings into the blood, held against what one bears. Pens that bring the same stand in one row, by name: of others nobody knows it. */
function level(view, { rows: all, now, limit }) {
  const known = all.filter((r) => r.drug && r.sold); const amounts = [...new Set(known.map((r) => r.drug))].sort((x, y) => y - x); const cure = all.find((r) => r.cure === 'OverdoseRevival'); if (!known.length || !limit) return null;
  const row = (n) => { const those = known.filter((r) => r.drug === n); return { id: n, name: those.length === 1 ? pen(those[0]) : those.map((r) => pen(r).replace(/Pen$/, '')).join(', '), value: n, tone: those.includes(now) ? 'best' : 'plain' }; };
  return block({ title: 'Drug level in your blood', key: 'level', parts: [bars({ look: 'rows', about: `What one pen brings, stay under ${num(limit)}`, key: 'level', max: FULL, line: { value: limit, words: `stay under ${num(limit)}` }, rows: amounts.map(row) }), now.drug == null && now.kind !== 'food' && h('p.quiet', `Not known for the ${pen(now)}.`)],
    link: cure && cure !== now && { sign: 'warn', words: `Too much? ${pen(cure)}`, key: 'too much', go: () => view.set({ trouble: cure.cure }) } });
}

// --- Hungry or thirsty? ---
const FULL = 100;
function meals(view, { meals: some }) {
  const what = (key, name) => { const list = some.filter((m) => m[key]).sort((x, y) => y[key] - x[key]); return list.length > 0 && bars({ look: 'rows', about: `Against ${name.toLowerCase()}`, key, max: FULL, heads: { name, bar: '', number: '', more: since(some.map((m) => m.offer)) }, rows: list.map((m) => ({ id: m.id, name: plain(m.name), value: m[key], number: num(Math.round(m[key])), more: cost(m.offer), go: ['gear', { id: m.id }] })) }); };
  return card({ key: 'meals', title: 'Hungry or thirsty?', line: ['Take your helmet off to eat or drink.', !some.length && 'No shop near you has reported food in the last 60 days.'].filter(Boolean),
    link: { sign: 'list', words: 'All medicine, food and drinks', key: 'all meds', go: () => view.set({ list: 'food', steps: null }) }, side: some.length > 0 && [what('food', 'Hunger'), what('water', 'Thirst')].filter(Boolean) });
}

// --- All medicine, food and drinks ---
const SIGN = { medicine: 'clinic', food: 'food', drink: 'drop' };
const PARTS = { food: ['Food', 'food', 'Hunger'], drink: ['Drinks', 'water', 'Thirst'], medicine: ['Medicine', 'drug', 'Drug level'] };
const FROM = { all: ['Everything', () => true], shops: ['Only what shops sell', (r) => r.inShops], loot: ['Found as loot', (r) => r.loot], craft: ['Can be crafted', (r) => r.blueprintId] };
const BY = { most: 'Fills most', price: 'Cheapest', near: 'Nearest' };
function everything(view, { all: { rows: all }, limit }) {
  const { out = null } = view.params; const from = oneOf(view.params.from, FROM); const asked = oneOf(view.params.by, BY); const kind = PARTS[view.params.list] ? view.params.list : 'food'; const med = kind === 'medicine'; const [, key, says] = PARTS[kind]; const by = med && asked === 'most' ? null : asked ?? (med ? null : 'most'); const more = kept('more meds', false);
  const value = { most: (r) => -(r[key] ?? 0), price: (r) => r.pick?.price ?? Infinity, near: (r) => r.pick?.jumps * 1000 + r.pick?.minutes || (r.pick ? 0 : Infinity) }[by] ?? ((r) => { const i = Object.keys(TROUBLE).indexOf(r.cure); return i < 0 ? 99 : i; });
  const of = (k) => all.filter((r) => r.kind === k); const fits = of(kind).filter((r) => !from || FROM[from][1](r)).sort((x, y) => y.sold - x.sold || value(x) - value(y) || (x.pick?.total ?? 0) - (y.pick?.total ?? 0) || x.name.localeCompare(y.name));
  const sold = fits.filter((r) => r.inShops); const others = fits.filter((r) => !r.inShops); const rest = !from && (out || !sold.length); const list = from ? fits : rest ? others : sold; const first = med ? (rest ? 5 : 7) : 6; const shown = more.value ? list : list.slice(0, first);
  /** What else it fills, what it does, and where it comes from when no shop has it. */
  const line = (r) => [kind === 'drink' && r.food && `hunger ${num(Math.round(r.food))}`, kind === 'food' && r.water && `thirst ${num(Math.round(r.water))}`, r.does.join('. ').replace(/\.\./g, '.').replace(/\.$/, '').replace(/^[A-Z](?=[a-z])/, (c) => (med ? c : c.toLowerCase())), !r.inShops && (r.loot ? 'only as loot' : r.blueprintId ? 'only crafted' : 'nobody knows where')].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase());
  const row = (r) => ({ id: r.key, name: named(r), words: line(r), value: r[key] ?? null, none: ' ', number: r[key] == null ? null : num(Math.round(r[key])), more: paid(r), go: r.id ? ['gear', { id: r.id }] : null });
  const menu = (words, name, now, options) => pick({ look: 'menu', about: words, key: name, value: now, rows: options, onpick: (v) => { more.forget(); view.set({ [name]: v || null, out: null }); } });
  const turn = (patch) => () => { more.forget(); view.set(patch); };
  return card({ key: 'all', parts: [
    block({ title: h('span', 'All medicine, food and drinks ', info({ about: 'this list', title: 'All medicine, food and drinks', lines: [`Hunger, thirst and the drug level count up to ${FULL}.`, 'Dishes and drinks without values in the game files are left out.'] })), end: button({ kind: 'sign', sign: 'close', ear: 'Close the list', key: 'close list', go: turn(SHUT) }) }),
    tabs({ about: 'What to list', key: 'kinds', open: kind, rows: Object.entries(PARTS).map(([id, [words]]) => ({ id, words, count: of(id).length })), onpick: (id) => turn({ list: id, out: null, by: null })() }),
    inline([menu('Where from', 'from', from ?? '', [{ value: '', words: 'From anywhere' }, ...Object.entries(FROM).map(([v, [words]]) => ({ value: v, words }))]), !med && menu('Sorted by', 'by', by, Object.entries(BY).map(([v, words]) => ({ value: v, words })))]),
    !list.length && empty({ at: 'card', words: 'Nothing fits all of this', line: 'Take away a filter or check the spelling.', more: [button({ words: 'Clear the filter', go: turn({ from: null, out: null }) })] }),
    list.length > 0 && bars({ look: 'wide', key: 'all', about: says, max: FULL, line: med && limit ? { value: limit, words: `stay under ${num(limit)}` } : null, heads: { name: '', bar: rest ? `${says}, not in shops` : says, number: '', more: since(shown.map((r) => r.pick)) }, rows: shown.map(row) })].filter(Boolean),
  link: [list.length > first && { sign: more.value ? 'up' : 'plus', words: more.value ? 'Fewer' : `${num(list.length - shown.length)} more`, key: 'more meds', go: () => { more.value = !more.value; view.redraw(); } },
    !from && (rest ? sold.length > 0 && { sign: 'left', words: 'What shops sell', key: 'in or out', go: turn({ out: null }) } : others.length > 0 && { words: `${num(others.length)} not in shops`, key: 'in or out', go: turn({ out: true }) })] });
}

export function draw(view, d) {
  const { now } = d; const { steps: open, list } = view.params;
  if (!now) return { scene: 'space', left: [() => empty({ at: 'column', words: 'The list of medicine is not in yet', line: 'It appears here by itself. When you are hurt, a medical bed heals you.', main: main(bed(view, d)) }), () => view.need({ place: 'Then you see how far each bed is.' })] };
  const more = open && d.help ? () => howTo(view, { help: d.help, id: 'heal-myself', title: 'How do I heal an injury?', about: 'How an injury heals' }) : list && d.all ? () => everything(view, d) : null; const shut = () => view.set({ steps: null, ...SHUT }); const column = view.form === 'narrow'; const alone = more && column; /* in one column the question comes right after the answer */ const spot = now.offer ? null : whereIs(now.get?.find?.where);
  return {
    // the place where the pen is sold: no clinic is painted, and lamps in red and green look like a word about one's health
    scene: behind(view, sceneFor({ place: now.offer?.place }), !!more || view.form === 'wide' /* there the troubles lie on it */), low: view.form === 'tall', lists: more ? { open: open ? 'steps' : 'all', back: { words: 'Back to what helps', go: shut } } : null,
    left: [() => head(d), () => (now.offer ? toShop(now.offer, now.id) : main(spot ? { sign: 'question', ...spot } : bed(view, d))), () => column && !more && troubles(view, d), () => links([(now.offer || spot) && bed(view, d), !open && { sign: 'help', words: 'How do I heal an injury?', key: 'heal', go: () => view.set({ steps: true, list: null }) }].filter(Boolean)),
      () => onlyHere(view, now.guided ?? d.guided), () => view.need({ place: 'Then you see how far each shop is.' }), () => level(view, d)],
    right: alone ? [more] : column ? null : [() => troubles(view, d)],
    cards: alone ? null : [more ?? (() => meals(view, d))],
  };
}
