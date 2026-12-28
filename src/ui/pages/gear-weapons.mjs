// Weapons: which gun to carry. Three distances stand side by side, each with its answer from the service (carry); the one picked is told at the left, and below it stand the guns one could take instead, as bars. A filter leaves the distances and goes through all of them.
import { a, answer, bars, block, button, buttons, buyWay, card, empty, facts, h, info, inline, kept, main, num, pick, rows, sceneFor, tiles, where } from '../parts/index.mjs';
import { at, behind, choose, dated, free, known, named, near, oneOf, onlyHere, paid, since, toShop } from './shared-gear.mjs';

export const title = 'Which gun should I carry?';
export const lists = ['gear'];
export async function load(view) {
  const [got, side] = await Promise.all([view.call('gear', { tab: 'weapons', ...free(view) }), view.params.gun ? view.call('gearCompare', [view.params.gun], free(view)) : null]);
  return { ...got, ammo: side?.things[0]?.ammo ?? null };
}

const BANDS = { close: ['Close', 'up close', 'close distance', 'under 30 m'], middle: ['Middle', 'at middle distance', 'middle distance', '30 to 120 m'], far: ['Far', 'from far away', 'long distance', 'over 120 m'] };
const BY = { dps: 'Damage a second', shot: 'Damage with one shot', rate: 'Shots a minute', mag: 'Shots in the magazine', full: 'Full damage up to', price: 'Price' };
const KINDS = { pistol: 'Pistols', smg: 'Submachine guns', rifle: 'Rifles', lmg: 'Machine guns', sniper: 'Sniper rifles', shotgun: 'Shotguns', crossbow: 'Crossbow', launcher: 'Launchers and railguns' };
const FROM = { all: ['Everything', () => true], shops: ['Only what shops sell', (r) => r.inShops], loot: ['Found as loot', (r) => r.loot], craft: ['Can be crafted', (r) => r.blueprintId] };
const value = (r, by) => (by === 'price' ? (r.sold ? r.pick.price : null) : r[by] ?? null);
const look = (r) => (r.kind === 'pistol' ? 'pistol' : 'rifle');
/** "Nightstalker" of 'P4-AR "Nightstalker" Rifle': where only one of the colors is sold. */
const color = (name) => /["'](.+)["']/.exec(name)?.[1] ?? name;

export function find(text, view, { rows: all }) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return words.length ? all.filter((r) => words.every((w) => r.name.toLowerCase().includes(w))).map((r) => ({ name: r.name, sign: 'gun', line: [r.what, r.sold && `${num(r.pick.price)}, ${buyWay(r.pick, 'row')}`].filter(Boolean).join(', '), address: ['gear', { id: r.id }] })) : null;
}

export function draw(view, { rows: all, loaded, carry, kinds, sizes, ammo }) {
  if (!loaded) return { scene: sceneFor({ page: 'gear-weapons' }), left: [() => empty({ at: 'column', words: 'The list of guns is not in yet', line: 'It appears here by itself.' })] };
  const { gun: mine = null, size: asked = null } = view.params; const band = oneOf(view.params.band, BANDS, 'middle'); const kind = kinds.find((k) => k.key === view.params.kind)?.key ?? null; const from = oneOf(view.params.from, FROM); const size = sizes.some((s) => String(s) === String(asked)) ? asked : null; const best = carry.at[band]; const filtered = !!(kind || size || from);
  const sorted = oneOf(view.params.by, BY); const by = sorted ?? (kind === 'launcher' ? 'mag' : filtered ? 'dps' : best.by); const chosen = all.find((r) => r.key === mine && r.key !== best.gun?.key); const gun = chosen ? { ...chosen, soldAs: chosen.pickAs, ammo } : best.gun;
  const more = kept('more guns', false); const filters = kept('filters', false);

  // Which guns the bars show. A shop that has not reported for 60 days is no place to go to: its guns stand below the others.
  const order = (x, y) => { const [m, n] = [value(x, by), value(y, by)]; return y.sold - x.sold || (m == null || n == null ? (m == null) - (n == null) : by === 'price' ? m - n : n - m); };
  const fits = all.filter((r) => (filtered ? (!kind || r.kind === kind) && (!size || String(r.size) === String(size)) && (!from || FROM[from][1](r)) : r.band === band && r.kind !== 'launcher')).sort(order);
  const steady = (r) => filtered || band !== 'far' || ['sniper', 'rifle'].includes(r.kind); const inShops = (r) => !!from || r.inShops;
  const top = fits.filter((r) => steady(r) && inShops(r)); const rapid = fits.filter((r) => !steady(r) && r.sold).sort((x, y) => (y.dps ?? 0) - (x.dps ?? 0)); const others = fits.filter((r) => !inShops(r));
  const out = view.params.out || (filtered && !top.length && others.length > 0); const shown = out ? others : top; const most = !view.me.place ? 4 : 5; /* where the page asks for the place, fewer are enough to read */ const first = more.value ? shown : shown.slice(0, rapid.length && !out ? most - 2 : most); const second = out ? [] : more.value ? rapid : rapid.slice(0, 1); const hidden = shown.length - first.length + (out ? 0 : rapid.length - second.length);
  /** Why a stronger one that shops sell is not the answer. */
  const passed = (r) => !filtered && best.gun && (best.stronger.includes(r.key) ? 'stronger, but far away' : r.sold && view.me.money != null && r.pick.cost > view.me.money && value(r, best.by) > value(best.gun, best.by) && 'too dear for now');
  const row = (r, by) => ({
    id: r.key, name: named(r), value: value(r, by), number: value(r, by) == null ? null : by === 'full' ? `${num(r.full)} m` : num(value(r, by)), tone: r.key === gun?.key ? 'best' : 'plain', here: r.key === gun?.key,
    words: [passed(r), !filtered && best.nearer?.key === r.key && 'nearer', by !== 'full' && r.full && `up to ${num(r.full)} m`, r.pickAs && `sold as ${color(r.pickAs)}`, !r.inShops && !r.blueprintId && (r.loot ? 'only as loot' : 'nobody knows where'), !r.inShops && !r.loot && r.blueprintId && 'only crafted'].filter(Boolean).join(', '),
    more: paid(r), go: r.key === gun?.key ? ['gear', { id: r.id }] : () => view.set({ gun: r.key }),
  });
  const list = (guns, key, about, by) => guns.length > 0 && bars({ look: 'wide', key, about, heads: { name: '', bar: '', number: '', more: since(guns.map((r) => r.pick)) }, rows: guns.map((r) => row(r, by)) });
  const menu = (about, name, value, options, none) => pick({ look: 'menu', about, key: name, value: value ?? '', rows: [...(none ? [{ value: '', words: none }] : []), ...options], onpick: (v) => view.set({ [name]: v || null }) });

  const clear = (kind = 'plain') => (filtered || sorted) && button({ kind, sign: kind === 'sign' ? 'close' : null, words: kind === 'sign' ? null : 'Clear all filters', ear: 'Clear all filters', key: `clear ${kind}`, go: () => view.set({ kind: null, size: null, from: null, by: null, out: null }) });

  /** The question comes right after the answer in one column, before what goes with the gun. */
  const column = view.form === 'narrow';
  const far = () => block({ title: 'How far away do you fight?', key: 'far', parts: [tiles(Object.entries(BANDS).map(([id, [name, , , over]]) => { const { gun: one, from: start } = carry.at[id]; return { id, over, name, line: one ? `${one.name}, ${num(one.pick.price)}` : `Too dear for now${start ? `, from ${num(start)}` : ''}`, picture: one ? (one.kind === 'sniper' ? 'sight' : look(one)) : null /* a sniper rifle is drawn like every rifle, so its scope tells them apart */, pressed: id === band && !filtered, go: () => view.set({ band: id, gun: null, by: null, kind: null, size: null, from: null, out: null }) }; }), { across: 3, about: 'How far away you fight', key: 'band' }), dated(Object.keys(BANDS).map((id) => carry.at[id].gun?.pick))] });
  const poor = !gun && best.instead; const take = gun ?? poor;
  return {
    scene: behind(view, sceneFor({ page: 'gear-weapons' })), low: true,
    left: [
      () => (!take ? answer({ at: 'column', words: 'Your money buys no gun yet', lines: [carry.cheapest && `The cheapest costs ${num(carry.cheapest.pick.price)} aUEC.`] })
        : answer({ at: 'column', by: chosen ? gun.what : `Hits hardest ${BANDS[take.band][1]}`, words: `${poor ? 'Take' : 'Carry'} ${a(take.name)}${take.pick ? ' for' : ''}`, ...(take.pick ? { number: num(take.pick.price), unit: 'aUEC', rest: at(take.pick) } : { rest: 'No shop sells it' }),
          lines: [take.pick && known(take.pick.updatedAt), take.soldAs && `Sold there as ${take.soldAs}`, poor && `Guns for ${BANDS[band][2]} start at ${num(best.from)} aUEC.`] })),
      () => take && facts([value(take, best.by) != null && { words: h('b', num(value(take, best.by))), more: best.by === 'dps' ? 'damage a second' : 'damage a shot' }, take.full && { words: h('b', `to ${num(take.full)} m`), more: 'in full' }, take.mag && { words: h('b', num(take.mag)), more: take.mag === 1 ? 'shot' : 'shots' }], { across: true }),
      () => (!take ? main({ sign: 'wallet', words: 'Quick ways to earn that', go: ['jobs', { tab: 'ways' }] }) : take.pick ? toShop(take.pick, take.pick.id ?? take.id) : main({ sign: 'search', words: 'How to get it', go: ['gear', { id: take.id }] })),
      () => column && far(),
      () => gun && buttons([{ sign: 'swap', words: 'Compare it', go: (e) => choose(e.currentTarget, { title: `Compare the ${gun.name} with`, over: BY[best.by], rows: top.concat(rapid).filter((r) => r.key !== gun.key).slice(0, 8).map((r) => ({ id: r.key, name: r.name, picture: look(r), number: value(r, best.by) == null ? null : num(value(r, best.by)), go: ['gear', { compare: [gun.key, r.key] }] })) }) }]),
      () => onlyHere(view, best.guided), () => view.need({ place: 'Then you see how far each shop is.' }),
      () => gun && (best.belt || gun.ammo) && block({ title: 'Take with it', parts: [rows({ about: 'What goes with it', key: 'with', rows: [
        best.belt && gun.kind !== 'pistol' && { id: 'belt', name: best.belt.name, line: `for the belt, ${near(best.belt.pick)}`, number: num(best.belt.pick.price), age: best.belt.pick.updatedAt, go: ['gear', { id: best.belt.id }] },
        gun.ammo && { id: 'ammo', name: gun.ammo.name, line: gun.ammo.pick ? near(gun.ammo.pick) : 'not sold', number: gun.ammo.pick && num(gun.ammo.pick.price), age: gun.ammo.pick?.updatedAt, go: ['gear', { id: gun.ammo.id }] }] })] }),
    ],
    right: column ? null : [far],
    cards: [() => card({ key: 'guns', parts: [
      block({ title: h('span', out ? 'Not in shops' : BY[by], ' ', info({ about: 'these numbers', title: BY[by], lines: ['Counted before armor, up to the distance where the gun still does full damage. Where nobody has measured a gun, it says not known.'] })),
        end: inline([menu('Kind', 'kind', kind, kinds.map((k) => ({ value: k.key, words: KINDS[k.key] ?? k.label, count: all.filter((r) => r.kind === k.key).length })), 'All kinds'), button({ kind: 'sign', sign: 'filter', ear: 'More filters', pressed: filters.value, go: () => { filters.value = !filters.value; view.redraw(); } })]) }),
      (filters.value || size || from || sorted) && inline([menu('Where from', 'from', from, Object.entries(FROM).map(([v, [words]]) => ({ value: v, words })), 'From anywhere'), menu('Size', 'size', size, sizes.map((s) => ({ value: String(s), words: `Size ${s}` })), 'Any size'), menu('Sorted by', 'by', by, Object.entries(BY).map(([v, words]) => ({ value: v, words }))), clear('sign')]),
      out && first.length > 0 && h('p.quiet', `${BY[by]}. They are found as loot or crafted.`),
      first.length + second.length === 0 && empty({ at: 'card', words: 'No gun fits all of this', line: 'Take away a filter.', more: [clear()] }),
      list(first, 'guns', out ? 'Not in shops' : BY[by], by),
      second.length > 0 && block({ title: 'More damage a second, if you hit', level: 3, parts: [rows({ about: 'More damage a second', key: 'rapid', rows: second.map((r) => ({ id: r.key, name: r.name, line: [r.dps && `${num(r.dps)} a second`, `up to ${num(r.full)} m`, r.pickAs && `sold as ${color(r.pickAs)}`].filter(Boolean).join(', '), number: num(r.pick.price), unit: near(r.pick), age: r.pick.updatedAt, here: r.key === gun?.key, go: () => view.set({ gun: r.key }) })) })] })].filter(Boolean),
    link: [(hidden > 0 || more.value) && { sign: more.value ? 'up' : 'plus', words: more.value ? 'Fewer' : `${num(hidden)} more`, key: 'more guns', go: () => { more.value = !more.value; view.redraw(); } },
      out ? top.length > 0 && { sign: 'left', words: 'What shops sell', key: 'in or out', go: () => { more.forget(); view.set({ out: null }); } } : others.length > 0 && { words: `${num(others.length)} not in shops`, key: 'in or out', go: () => { more.forget(); view.set({ out: true }); } }] })],
  };
}
