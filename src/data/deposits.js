'use strict';
const { norm, isPlaceholder } = require('./text');

const KINDS = {
  SpaceShip_Mineables: 'ship', GroundVehicle_Mineables: 'vehicle', FPS_Mineables: 'hand', Plants: 'plants',
  Harvestables: 'plants', Remains: 'remains', Fossils: 'fossils', 'Loot crates': 'loot',
};
const kindOf = (group) => KINDS[group] ?? (/^Salvage/.test(group) ? 'salvage' : 'other');
const ALIASES = { __proto__: null, quantanium: 'quantainium' }; // the spelling most players use. It inherits nothing, since a player can type any word
const UNUSUAL_COUNT = 30;

const NAMES = 5000; // the ores come first, and what a player types must not fill it for ever
const keys = new Map(); // name -> key. A list of ores looks up the same few hundred names thousands of times
/** One key per ore, whichever site named it: "Raw Ice", "Ice (Raw)" and "Ice (R)" are the same. */
function oreKey(name) {
  if (keys.has(name)) return keys.get(name);
  const base = norm(String(name ?? '').replace(/\((?:raw|ore|r)\)/gi, '').replace(/^\s*raw\s+/i, ''));
  const key = ALIASES[base] ?? base;
  if (keys.size < NAMES) keys.set(name, key);
  return key;
}

const low = (a, b) => (a == null ? b ?? null : b == null ? a : Math.min(a, b));
const high = (a, b) => (a == null ? b ?? null : b == null ? a : Math.max(a, b));

// How many rocks sit together, and how often, is the same for every ore of one rarity. The wiki's own label
// has Bexalite and Corundum the wrong way round, so the cluster decides and the label is only a fallback.
const RARITY = { '4-6-100': 'common', '3-5-100': 'uncommon', '2-4-100': 'rare', '2-3-40': 'epic', '2-2-25': 'legendary' };
const rarity = (r) => RARITY[[r.clustering?.min_size, r.clustering?.max_size, r.clustering?.probability_percent].join('-')] ?? r.tier ?? null;

function slimRock(r) {
  const parts = (r.materials ?? []).filter((m) => m.name);
  const own = parts.find((m) => m.is_current) ?? parts[0];
  const inside = [];
  for (const m of parts) {
    const same = inside.find((x) => x.name === m.name);
    if (same) { same.min = low(same.min, m.min_percentage); same.max = high(same.max, m.max_percentage); } else inside.push({ name: m.name, min: m.min_percentage, max: m.max_percentage });
  }
  return {
    name: /^Ship Debris/i.test(r.name) ? 'Ship Debris' : r.name, share: r.relative_probability_max_percent ?? null,
    signature: r.signature ?? null, tier: rarity(r), qMin: r.quality_min ?? null, qMax: r.quality_max ?? null,
    cMin: r.clustering?.min_size ?? null, cMax: r.clustering?.max_size ?? null, cChance: r.clustering?.probability_percent ?? null,
    instability: own?.instability ?? null, resistance: own?.resistance ?? null, inside,
  };
}

/** One place, trimmed. The same rock can sit in several spawn lists there; it is kept once. */
function slimPlace(d) {
  const groups = (d.resources ?? []).map((g) => {
    const items = [];
    for (const r of g.resources ?? []) {
      if (isPlaceholder(r.name)) continue;
      const one = slimRock(r);
      const same = items.find((x) => x.name === one.name);
      if (!same) { items.push(one); continue; }
      for (const k of ['share', 'qMax', 'cMax', 'cChance']) same[k] = high(same[k], one[k]);
      for (const k of ['qMin', 'cMin']) same[k] = low(same[k], one[k]);
    }
    return {
      kind: kindOf(g.group_name), chance: g.group_probability_max_percent ?? null, items,
      lists: [...new Set((g.resources ?? []).flatMap((r) => r.provider_names ?? []))].sort(),
    };
  });
  return {
    uuid: d.uuid, name: d.name, system: systemName(d),
    type: d.type?.name ?? null, parent: d.parent?.name ?? null, groups,
  };
}

const systemName = (d) => String(d.system?.name ?? d.system ?? '').replace(/ System$/, '');
const systemInList = (list) => /(Stanton|Pyro|Nyx)/.exec(list)?.[1] ?? null;

/**
 * One wiki record as one or more places. A record can carry rocks whose own list names another star system
 * (Terminus holds Yela's belt); those become a place of their own, to be named once every place is known.
 */
function slimPlaces(d) {
  const system = systemName(d);
  const away = new Map(); // list name -> groups
  const own = (d.resources ?? []).flatMap((g) => {
    const rocks = g.resources ?? [];
    const foreign = (r) => { const lists = r.provider_names ?? []; return lists.length > 0 && lists.every((n) => systemInList(n) && systemInList(n) !== system) ? lists[0] : null; };
    const here = rocks.filter((r) => !foreign(r));
    const there = Map.groupBy(rocks.filter(foreign), foreign);
    if (!there.size) return [g];
    // One spawn chance was given for both together, so it belongs to neither.
    const chance = here.length || there.size > 1 ? null : g.group_probability_max_percent;
    for (const [list, items] of there) (away.get(list) ?? away.set(list, []).get(list)).push({ ...g, resources: items, group_probability_max_percent: chance });
    return here.length ? [{ ...g, resources: here, group_probability_max_percent: null }] : [];
  });
  return [
    slimPlace({ ...d, resources: own }),
    ...[...away].map(([list, resources]) => ({ ...slimPlace({ uuid: `${d.uuid}:${list}`, name: list, system: systemInList(list), type: { name: 'Belt' }, resources }), strayFrom: d.name, list })),
  ];
}

/** "HPP_Stanton2c_Belt" is the belt of whichever place uses the list "HPP_Stanton2c". */
function nameStray(p, places) {
  const host = places.find((x) => !x.strayFrom && x.groups.some((g) => g.lists.includes(p.list.replace(/_Belt$/i, ''))));
  return {
    ...p, name: host ? `${host.name} belt` : spaced(p.list), parent: host?.name ?? null,
    note: `The wiki files these under ${p.strayFrom}. Their own label (${p.list}) says ${host ? `${host.name}'s belt` : p.system}, so they are shown here.`,
  };
}

const spaced = (list) => list.replace(/^HPP_/, '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();

/** "ARC L1, ARC L2, HUR L2" reads as "ARC L1, L2 and HUR L2". */
function shortList(names) {
  const by = new Map();
  for (const n of [...names].sort()) {
    const m = /^(.*\S)\s+(L\d+)$/.exec(n);
    const [head, tail] = m ? [m[1], m[2]] : [n, null];
    (by.get(head) ?? by.set(head, []).get(head)).push(tail);
  }
  const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]);
  const run = (tails) => (tails.length > 2 && tails.every((t, i) => Number(t.slice(1)) === Number(tails[0].slice(1)) + i) ? `${tails[0]} to ${tails.at(-1)}` : by.size > 1 ? tails.join(', ') : and(tails));
  return and([...by].map(([head, tails]) => (tails[0] ? `${head} ${run(tails)}` : head)));
}

/** Places with the very same deposits become one area, so 52 rock bases read as one belt. */
function buildAreas(list) {
  const named = (p) => (p.groups.every((g) => g.items.every((i) => i.name)) ? p : { ...p, groups: p.groups.map((g) => ({ ...g, items: g.items.filter((i) => i.name) })) }); // the files of the game can hold one without a name
  const places = list.map((p) => named(p.strayFrom ? nameStray(p, list) : p));
  const sameName = Map.groupBy(places, (p) => p.name);
  const label = (p) => (sameName.get(p.name).length > 1 && p.parent ? `${p.name} (${p.parent})` : p.name);
  const table = (p) => JSON.stringify([p.system, p.groups.map((g) => [g.kind, g.chance, g.lists, g.items.map((i) => [i.name, i.share])])]);
  const areas = [];
  for (const group of Map.groupBy(places.filter((p) => p.groups.length), table).values()) {
    const [first] = group;
    const caves = first.groups.some((g) => g.lists.some((l) => /cave/i.test(l)));
    const names = group.map(label);
    const main = names.length === 1 ? names[0] : names.length <= 10 ? shortList(names) : spaced(first.groups[0].lists[0] ?? names[0]);
    areas.push({
      id: first.uuid, name: caves ? `${main}, caves` : main, system: first.system, type: first.type,
      parent: group.length === 1 ? first.parent : null, places: names, groups: first.groups, note: first.note ?? null, ...(group.every((p) => p.isNew) ? { isNew: true } : {}),
    });
  }
  return areas.sort((a, b) => a.system.localeCompare(b.system) || a.name.localeCompare(b.name));
}

function findOre(areas, name, { system = null, kind = null } = {}) {
  const key = oreKey(name);
  const rows = [];
  if (!key) return rows;
  for (const a of areas) {
    if (system && a.system !== system) continue;
    for (const g of a.groups) {
      if (kind && g.kind !== kind) continue;
      for (const i of g.items) {
        if (oreKey(i.name) !== key) continue;
        rows.push({ area: a.name, areaId: a.id, system: a.system, type: a.type, parent: a.parent, places: a.places, kind: g.kind, chance: g.chance, ...i });
      }
    }
  }
  return rows.sort((a, b) => (b.share ?? 0) - (a.share ?? 0) || (b.chance ?? 0) - (a.chance ?? 0) || a.area.localeCompare(b.area));
}

/** Every number that one rock can show on the scanner, with what shows it and how many of them sit together at most. */
function numbersIn(areas) {
  const kinds = new Map(); // `${kind}|${signature}` -> rocks sharing that number
  for (const a of areas) {
    for (const g of a.groups) {
      for (const i of g.items) {
        if (!i.signature) continue;
        const key = `${g.kind}|${i.signature}`;
        const one = kinds.get(key) ?? kinds.set(key, { kind: g.kind, each: i.signature, names: new Set(), systems: new Set(), top: 1, tier: i.tier }).get(key);
        one.names.add(i.name);
        one.systems.add(a.system);
        one.top = Math.max(one.top, i.cMax ?? 1);
      }
    }
  }
  return [...kinds.values()];
}
/** What a number on the scanner can be: one rock's number times how many rocks sit together. */
function adding(kinds, number) {
  const hits = [];
  for (const k of kinds) {
    const count = number / k.each;
    if (!Number.isInteger(count) || count > UNUSUAL_COUNT) continue;
    hits.push({ kind: k.kind, each: k.each, count, names: [...k.names].sort(), systems: [...k.systems].sort(), tier: k.tier, usual: count <= k.top });
  }
  return hits.sort((a, b) => b.usual - a.usual || a.count - b.count);
}
const typed = (input) => Number(String(input ?? '').replace(/[,\s]/g, ''));
function lookupSignature(areas, input) {
  const number = typed(input);
  return number > 0 ? adding(numbersIn(areas), number) : [];
}
const [NEAREST, FARTHEST] = [3, 1500];
/** For a number that adds up to nothing: the nearest ones that do, since a digit is easily misread. */
function nearNumbers(areas, input) {
  const number = Math.round(typed(input));
  const kinds = number > 0 ? numbersIn(areas) : [];
  const out = [];
  for (let d = 1; d < FARTHEST && kinds.length; d++) {
    for (const near of [number - d, number + d]) {
      const hit = near > 0 ? adding(kinds, near).find((x) => x.usual) : null;
      if (hit) out.push({ number: near, count: hit.count, names: hit.names });
      if (out.length === NEAREST) return out;
    }
  }
  return out;
}

function wrecks(areas, { system = null } = {}) {
  const rows = [];
  for (const a of areas) {
    if (system && a.system !== system) continue;
    for (const g of a.groups) {
      if (g.kind !== 'salvage') continue;
      const derelicts = g.items.flatMap((i) => { const m = /^Debris \((.+)\)$/.exec(i.name); return m ? [{ name: m[1], share: i.share, signature: i.signature }] : []; });
      const loose = g.items.find((i) => !/^Debris \(|^Ship Debris/.test(i.name)) ?? null;
      rows.push({ area: a.name, areaId: a.id, system: a.system, places: a.places, chance: g.chance, derelicts, loose });
    }
  }
  return rows.sort((a, b) => (b.chance ?? 0) - (a.chance ?? 0) || b.derelicts.length - a.derelicts.length || a.area.localeCompare(b.area));
}

module.exports = { slimPlace, slimPlaces, buildAreas, findOre, lookupSignature, nearNumbers, wrecks, oreKey };
