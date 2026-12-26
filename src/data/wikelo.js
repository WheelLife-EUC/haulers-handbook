'use strict';
const { isPlaceholder } = require('./text');
const { needsOf, asksFor, titleFor, canTake } = require('./missions');
const NAME = 'Wikelo Emporium';

/** With several sets of prizes the game draws one of them. A few have a chance the data rounds to zero. */
const drawn = (sets) => sets.filter((s) => s.items.length).sort((a, b) => a.rare - b.rare);

/** The parts of one job's details that say what to bring, what you get, and what wrecks can be there. */
function slimJob(d) {
  const list = (rows, pick) => (rows ?? []).filter((r) => r?.name && !isPlaceholder(r.name)).map(pick);
  const prize = (r) => ({ name: r.name, uuid: r.uuid ?? null, count: r.amount ?? 1 });
  const wreckShips = (d.combat?.spawns ?? []).filter((s) => /salvag/i.test(s.group_name ?? '')).flatMap((s) => s.ships ?? []).map((s) => s.name).filter(Boolean);
  return {
    uuid: d.uuid,
    wants: list(d.hauling_orders, (h) => ({ name: h.name, uuid: h.uuid ?? null, count: h.max_amount ?? h.min_amount ?? null, scu: h.max_scu ?? h.min_scu ?? null })),
    gives: list(d.reward_items, prize),
    ...(d.reward_groups?.length > 1 && { sets: drawn(d.reward_groups.map((g) => ({ rare: !(g.weight > 0), items: list(g.items, prize) }))) }),
    wrecks: [...new Set(wreckShips)].sort(),
    after: [...new Set((d.prerequisite_groups ?? []).flatMap((g) => g.missions ?? []).map((m) => m.title).filter((t) => t && !isPlaceholder(t)))],
  };
}

const ORDER = ['Ships and vehicles', 'Armor and clothes', 'Weapons', 'Favors and parts', 'Other', 'Random prize'];
function groupFor({ gives, sets }) {
  if (sets) return ORDER[5];
  const names = gives.map((g) => g.name).join(' | ');
  if (/wikelo (?:\w+ )?special|mk wikelo|\batls\b|zeus mk|idris|polaris wikelo/i.test(names)) return ORDER[0];
  if (/favor|polaris bit/i.test(names)) return ORDER[3];
  if (/helmet|\bcore\b|\barms\b|\blegs\b|armor|flight suit|backpack/i.test(names)) return ORDER[1];
  if (/rifle|pistol|\blmg\b|\bhmg\b|\bsmg\b|shotgun|launcher|sniper/i.test(names)) return ORDER[2];
  return ORDER[4];
}

/** What a job asks for or hands out, each thing with the id of its own page. */
function linkThings(job, catalog) {
  const link = (x) => ({ ...x, entryId: (x.uuid && catalog.byId.get(x.uuid)?.id) || catalog.find('commodity', x.name)?.id || catalog.find('item', x.name)?.id || catalog.find('ship', x.name)?.id || null });
  return { wants: (job?.wants ?? []).map(link), gives: (job?.gives ?? []).map(link), sets: job?.sets?.map((s) => ({ ...s, items: s.items.map(link) })) ?? null };
}

function wikeloTrades(missions, jobs, catalog) {
  const byId = new Map(missions.map((m) => [m.uuid, m]));
  const firstOf = (m) => [...new Set(m.before.flatMap((g) => g.any).filter((id) => byId.has(id)).map((id) => titleFor(byId.get(id))))];
  return missions.flatMap((m) => {
    const j = jobs?.[m.uuid];
    if (m.faction !== NAME || !j || (!j.wants.length && !j.gives.length)) return [];
    return [{
      uuid: m.uuid, title: m.title, group: groupFor(j), ...linkThings(j, catalog), after: m.before ? firstOf(m) : j.after, onceOnly: m.onceOnly,
      rep: Math.max(0, ...m.reputation.filter((r) => r.scope === 'Wikelo').map((r) => r.amount)), needs: needsOf(m).find(asksFor)?.name ?? null, isNew: !!m.isNew, changed: !!j.changed,
    }];
  }).sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group) || a.title.localeCompare(b.title));
}

const amountOf = (w) => w.count ?? w.scu ?? 1; // a load is asked for by the SCU
/** How much of a trade the player has together, by the thing that is the furthest from being enough. */
const shareOf = (wants) => (wants.length ? Math.min(...wants.map((w) => Math.min(1, w.have / amountOf(w)))) : 0);
/**
 * Gives each trade its `order`, 1 for the nearest: what the player has the most of, then what shops sell all of, the lowest `sum` first, then what asks for the fewest things, then for the fewest pieces.
 * What they can't trade yet or have traded already has none.
 */
function inOrder(trades) {
  const pieces = (t) => t.wants.reduce((n, w) => n + amountOf(w), 0);
  const nearest = trades.filter((t) => canTake(t) && !t.did && t.wants.length)
    .sort((a, b) => b.share - a.share || (a.sum ?? Infinity) - (b.sum ?? Infinity) || a.wants.length - b.wants.length || pieces(a) - pieces(b) || a.title.localeCompare(b.title));
  return trades.map((t) => ({ ...t, order: nearest.indexOf(t) + 1 || null }));
}

module.exports = { slimJob, linkThings, wikeloTrades, shareOf, inOrder, WIKELO: NAME };
