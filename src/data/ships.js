'use strict';
const { sells } = require('./worth');

const LABELS = {
  WeaponGun: 'Guns', Shield: 'Shields', PowerPlant: 'Power plants', Cooler: 'Coolers', QuantumDrive: 'Quantum drive',
  Radar: 'Radar', MissileLauncher: 'Missile racks', BombLauncher: 'Bomb racks', LifeSupportGenerator: 'Life support',
  WeaponMining: 'Mining lasers', MiningModifier: 'Mining modules', SalvageHead: 'Salvage heads', SalvageModifier: 'Scraper modules',
  TractorBeam: 'Tractor beams', EMP: 'EMP', QuantumInterdictionGenerator: 'Quantum enforcement',
};
const SOLD_ANYWAY = { SalvageModifier: 'The wiki marks this slot as fixed, but shops sell these modules.' };
const CREWED = /^(?:Manned|Remote)Turret$/;

/** Does a saved page hold the slots of a ship? With something else in it, it counts as missing. */
const isShipPage = (page) => Array.isArray(page?.slots) && page.slots.every((s) => typeof s?.id === 'string' && typeof s.type === 'string' && Array.isArray(s.tags));

/** Every slot a player can swap, with what the ship ships with. Guns sit inside their gimbal mounts: `outer` is the name of the mount, `crew` says that it hangs in a turret somebody else sits in. */
function getSlots(vehicle) {
  const out = [];
  const walk = (ports, path, tags, outer = null, crew = false) => {
    for (const [i, p] of (ports ?? []).entries()) {
      const id = `${path}${i}`;
      const own = [...tags, ...(p.port_tags ?? [])];
      // An empty slot has no type of its own, only a list of what goes in it.
      const type = LABELS[p.type] ? p.type : !p.type && (p.compatible_types ?? []).find((c) => LABELS[c.type])?.type;
      const fixed = !p.editable && SOLD_ANYWAY[type];
      if (type && (p.editable || fixed)) {
        const kinds = (p.compatible_types ?? []).find((c) => c.type === type);
        out.push({
          id, name: p.name, outer, crew, label: LABELS[type], type, min: p.sizes?.min ?? 0, max: p.sizes?.max ?? 0, note: fixed || null,
          subTypes: kinds?.sub_types ?? [], stockUuid: p.equipped_item?.uuid ?? null, stockName: p.equipped_item?.name ?? null, tags: [...own, ...(p.required_tags ?? [])],
        });
      }
      walk(p.ports, `${id}.`, own, p.name, crew || CREWED.test(p.sub_type ?? ''));
    }
  };
  walk(vehicle?.ports, '', vehicle?.port_tags ?? []);
  return sortSlots(out);
}

const ORDER = Object.keys(LABELS);
const sortSlots = (slots) => slots.sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type) || b.max - a.max);

const fits = (c, slot) => c && c.type === slot.type && c.size >= slot.min && c.size <= slot.max
  && (c.requiredTags ?? []).every((t) => slot.tags.includes(t))
  && (!slot.subTypes?.length || !c.subType || c.subType === 'UNDEFINED' || slot.subTypes.includes(c.subType));

const SIDE = /(?:^|_)(left|right|l|r)(?=_|$)/i;
/** Left or right, by the name of the slot or else of the mount around it. */
function sideOf({ name, outer }) {
  const [, word] = SIDE.exec(name ?? '') ?? SIDE.exec(outer ?? '') ?? [];
  return word ? (/^l/i.test(word) ? 'left' : 'right') : null;
}

function verdict(m, stock) {
  if (stock == null || m.value === stock) return 'same';
  return (m.value > stock) === (m.better === 'high') ? 'better' : 'worse';
}

const worth = (u, i) => { const m = u.metrics[i]; return m ? (m.better === 'high' ? m.value : -m.value) : -Infinity; };
const price = ({ entry: { buy } }) => { const open = buy.filter(sells); return open.length ? Math.min(...open.map((o) => o.price)) : buy.length ? Number.MAX_VALUE : Infinity; };
/** The first number decides, then what it costs, so that of equally strong parts the one to take stands on top. Then the other numbers. */
const byNumbers = (cost = price) => (a, b) => {
  if (worth(a, 0) !== worth(b, 0)) return worth(b, 0) - worth(a, 0);
  const [x, y] = [cost(a), cost(b)];
  if (x !== y) return x - y;
  for (let i = 1; i < Math.max(a.metrics.length, b.metrics.length); i++) if (worth(a, i) !== worth(b, i)) return worth(b, i) - worth(a, i);
  return a.entry.name.localeCompare(b.entry.name);
};

const stockOf = (slot, catalog) => catalog.byId.get(slot.stockUuid) ?? (slot.stockName ? catalog.find('item', slot.stockName) : null);
/**
 * Parts that fit a slot, best first, each number set against the part that is there: the one from the shipyard, or the one the player noted (`fitted`, its id).
 * `isStock` marks that part, `fromYard` the one the ship came with when another one is there now.
 */
function getUpgrades(slot, catalog, fitted = null) {
  const yard = stockOf(slot, catalog);
  const stock = catalog.byId.get(fitted) ?? yard;
  const base = new Map((stock?.stats ?? []).map((m) => [m.key, m.value]));
  const list = catalog.list.filter((e) => fits(e.component, slot)).map((entry) => ({
    entry, isStock: entry === stock, ...(entry === yard && yard !== stock && { fromYard: true }),
    metrics: entry.stats.map((m) => ({ ...m, stock: base.get(m.key) ?? null, verdict: verdict(m, base.get(m.key)) })),
  }));
  return list.sort(byNumbers());
}

// --- What to change on a ship ---

/** Slots of the same kind and size with the same part in them are one group: one answer is for all of them. `fitted` is what the player noted, { slotId: partId }. */
function groupSlots(slots, fitted = {}) {
  const partIn = (s) => fitted[s.id] ?? s.stockUuid ?? s.stockName ?? null;
  return [...Map.groupBy(slots, (s) => [s.type, s.min, s.max, partIn(s)].join('|')).values()].map((list) => {
    const [first] = list;
    const sides = new Set(list.map(sideOf));
    return { label: first.label, type: first.type, min: first.min, max: first.max, note: first.note ?? null, side: sides.size === 1 ? [...sides][0] : null, slots: list.map((s) => s.id), count: list.length, partId: partIn(first), fitted: list.some((s) => s.id in fitted) };
  });
}

/** How much better a number is than the one that is there, as a share of it. Null where there is none to set it against. */
const gainOf = (m) => (m?.stock ? (m.better === 'low' ? m.stock - m.value : m.value - m.stock) / Math.abs(m.stock) : null);
/** The numbers of one thing beside those of another one, and how much better the other one is in each. */
const beside = (stats, others) => stats.filter((m) => m.better).flatMap(({ key, label, unit, value, better }) => { const other = others.find((m) => m.key === key)?.value; return Number.isFinite(other) && Number.isFinite(value) ? [{ key, label, unit, value, other, gain: gainOf({ value: other, stock: value, better }) }] : []; });
const rate = (c) => (c.gain == null ? Infinity : c.gain / c.offer.total);
/** The most gain for its price first. What goes into an empty slot has nothing to be measured against and comes before all others. */
const forTheMoney = (a, b) => (rate(a) === rate(b) ? 0 : rate(b) - rate(a)) || a.offer.total - b.offer.total || a.name.localeCompare(b.name);

/**
 * One of getUpgrades() held against the part that is there. `is`: better (in its first number, and worse in none), trade (better in the first, but it takes something for it) or less. `by` is the number that speaks for it.
 * What is the same in the first number, better in another and worse in none is `less` too, because a stronger one comes before it, and there `by` is that other number. In an empty slot everything is better that gives something.
 */
function against(u, g, takes) {
  const [first = null] = u.metrics;
  const more = !!first && (g.empty || first.verdict === 'better');
  const clean = !u.metrics.some((m) => m.verdict === 'worse') && !takes(u.entry, g);
  return { is: !more ? 'less' : clean ? 'better' : 'trade', by: more ? first : (clean && u.metrics.find((m) => m.verdict === 'better')) || null };
}
/** One group: which of the parts that fit are better, and the one to take. */
function weigh({ ups, partId, ...g }, { pick, money, takes }) {
  const others = ups.filter((u) => !u.isStock).map((u) => {
    const offer = pick(u.entry.buy, { count: g.count });
    const { is, by } = against(u, g, takes);
    const m = by ?? u.metrics[0];
    const { key, label, value, stock, unit } = m ?? {};
    return {
      sold: !!offer && sells(offer), is, by,
      change: { id: u.entry.id, name: u.entry.name, label: g.label, type: g.type, slots: g.slots, count: g.count, metric: m ? { key, label, value, stock, unit } : null, gain: g.empty ? null : gainOf(m), offer },
    };
  });
  const sold = others.filter((x) => x.sold);
  const [good, equal] = [sold.filter((x) => x.is === 'better'), sold.filter((x) => x.is === 'less' && x.by)].map((list) => list.map((x) => x.change).sort(forTheMoney));
  const paid = (c) => money == null || c.offer.cost <= money;
  const best = good.find(paid) ?? null;
  return {
    group: { ...g, fit: ups.length, sold: sold.length, better: good.length, soldNotBetter: sold.length - good.length, notSold: others.length - sold.length, own: ups.length - others.length, choice: g.empty && !good.length && sold.length > 0, best },
    next: best || !good.length ? null : { ...good[0], short: good[0].offer.cost - money }, also: good.length ? null : equal.find(paid) ?? null,
    trades: sold.filter((x) => x.is === 'trade' && !g.empty && paid(x.change)).map((x) => x.change),
  };
}
/**
 * What to change first: for each group the part that is better in its first number, worse in none, and gains the most for its price.
 * A group is one of groupSlots() with its `part`, `empty` and the `ups` of getUpgrades(). `pick` is the one rule for shops, no `money` means nobody told it,
 * `takes(part, group)` says that a part takes something away which its numbers here leave out.
 * `next` is the best one to save up for, `trade` the one that gains the most but takes something for it. `also` are those for the groups where nothing on sale is better in the first number: the same in that, better in another (`metric`) and worse in none.
 */
function planOf(groups, { pick, money = null, takes = () => false }) {
  const all = groups.map((g) => weigh(g, { pick, money, takes }));
  return {
    groups: all.map((x) => x.group), changes: all.map((x) => x.group.best).filter(Boolean).sort(forTheMoney), next: all.map((x) => x.next).filter(Boolean).sort(forTheMoney)[0] ?? null,
    trade: all.flatMap((x) => x.trades).sort((a, b) => (b.gain ?? 0) - (a.gain ?? 0))[0] ?? null, also: all.map((x) => x.also).filter(Boolean).sort(forTheMoney),
  };
}

const numberOf = (part, key) => part?.stats?.find((m) => m.key === key)?.value ?? NaN;
const known = (n, digits = 0) => (Number.isFinite(n) ? Number(n.toFixed(digits)) : null);
/** Which guns hang in a turret. Ships that were saved earlier do not say it. There a mount with several guns is one, if those guns do together what the turrets of the ship do. */
function crewOf(guns, turrets) {
  if (guns.every((s) => s.crew != null)) return (s) => s.crew;
  if (!turrets) return () => false;
  const mounts = Map.groupBy(guns, (s) => s.id.split('.')[0]);
  const several = (s) => mounts.get(s.id.split('.')[0]).length > 1;
  return Math.abs(guns.filter(several).reduce((n, s) => n + numberOf(s.stock, 'sustained'), 0) - turrets) < 1 ? several : () => null;
}
/** What the ship can do as a whole: the `facts` as they came, and what the parts that were changed since add or take. A slot is { id, type, crew, stock, part }. */
function sumsOf(slots, { guns = null, turrets = null, shield = null, missiles = null }) {
  const of = (type) => slots.filter((s) => s.type === type);
  const more = (list, key) => list.filter((s) => s.part?.id !== s.stock?.id).reduce((n, s) => n + numberOf(s.part, key) - numberOf(s.stock, key), 0);
  const crew = crewOf(of('WeaponGun'), turrets);
  const change = (inTurret) => { const d = more(of('WeaponGun').filter((s) => crew(s) !== !inTurret), 'sustained'); return of('WeaponGun').some((s) => crew(s) == null) && d ? NaN : d; };
  const shields = of('Shield');
  const strength = (which) => shields.reduce((n, s) => n + numberOf(s[which], 'hp'), 0);
  const same = !shields.some((s) => s.part?.id !== s.stock?.id);
  return {
    guns: guns && known(guns + change(false), 1), turrets: turrets && known(turrets + change(true), 1),
    shield: shield && (same ? shield : known(shield * strength('part') / strength('stock'))), missiles: missiles == null ? null : known(missiles + more(of('MissileLauncher'), 'count')),
  };
}

// --- Versions of a ship, and an average one ---

/** They differ from the plain ship in paint and fittings, and hardly any shop has one. */
const EDITION = /( Wikelo( \w+)? Special| \d{4} BIS| \d{4} Best In Show Edition| Best In Show Edition| PYAM Exec| Executive Edition| Carbon Edition| Talus Edition| Solstice Edition| Pirate| Alliance| Emerald| Akuma| Rad| Cool Metal Color| Snowland Color| Orange Line| Kue| Star Kitten| Yellowjacket| Dunestalker| Snowblind| Renegade| Valiant)$/;
const editionOf = (name) => { const m = EDITION.exec(name); return m && { plain: name.slice(0, m.index), mark: m[1].trim() }; };

const ENOUGH = 5; // numbers, from which on a middle one says something
/** The middle one of all numbers that are known, of an even count the lower one. */
function middle(values) {
  const list = values.filter(Number.isFinite).sort((a, b) => a - b);
  return list.length < ENOUGH ? null : list[Math.floor((list.length - 1) / 2)];
}

/** Which ships carry a vehicle. No source lists it, so only what a guide says stands here. */
const RIDES = { ROC: ['Nomad', 'Cutlass Black', 'MISC Freelancer MAX'] }; // as the ships are called in the lists, and the same as in the way "roc-mining" of money.json
/** Who carries a vehicle, or null if nobody has written it down. `own`: a guide says that this ship does. `room`: it holds as much cargo as the smallest of those, but nobody says whether the vehicle can drive into it. `cargoOf(name)` is what a ship holds. */
function ridesOf(vehicle, ship, cargoOf) {
  const by = RIDES[vehicle];
  if (!by) return null;
  const own = !!ship && by.includes(ship.name);
  return { own, room: !own && ship?.cargo > 0 && ship.cargo >= Math.min(...by.map((name) => cargoOf(name) ?? Infinity)), by };
}

module.exports = { getSlots, isShipPage, getUpgrades, sortSlots, fits, stockOf, sideOf, groupSlots, gainOf, beside, against, planOf, sumsOf, editionOf, middle, byNumbers, LABELS, RIDES, ridesOf };
