'use strict';
// What a player wears, carries and swallows: one line for each real thing, its numbers from the game files, and what the shops, the loot lists and the blueprints know about it.
const { KINDS, called, WEIGHTS, CARRIED, CURES, glance, stats, lineOf, rowsOf, effectText, colorOf } = require('../data/kit');
const { norm } = require('../data/text');
const { wordsIn } = require('../data/search');
const { R } = require('../data/worth');
const { options, toBuy, bestOf, SIDE } = require('./shape');

const PARTS = { weapons: 'guns', armor: 'suits', meds: 'meds' };
const ORDER = Object.keys(KINDS);
/** Which way a number is better. What stands in neither list is only told, not judged. */
const HIGH = ['shot', 'rate', 'dps', 'mag', 'full', 'far', 'less', 'hot', 'rads', 'scrub', 'store', 'g', 'food', 'water'];
const LOW = ['cold', 'room', 'drug', 'price'];
/** How far a gun does its full damage, in meters: up close below the first number, at middle distance below the second. */
const BANDS = { close: 30, middle: 120, far: Infinity };
const bandOf = (line) => (line.full == null ? null : Object.keys(BANDS).find((band) => line.full < BANDS[band]));
const FURTHER = 5; // minutes of way. A gun that lies more than that behind another one has to be this many times as strong
const STRONGER = 1.25;

const UNITS = { full: ' m', less: '%', cold: ' °C', hot: ' °C', rads: ' REM', scrub: ' REM a second', g: '%', store: ' µSCU', room: ' µSCU' };

const what = (line) => [called(line), line.size && `size ${line.size}`, line.type, line.kind === 'backpack' ? `fits ${CARRIED[line.weight]}` : WEIGHTS[line.weight]].filter(Boolean).join(', ');
/** The name of the look an offer is for, where that is not the name of the line. */
const asOf = (line, offer) => (norm(offer.name) === norm(line.name) ? null : offer.name);
/** What it does beyond its numbers, in words. */
const does = (line) => [CURES[line.cure], line.effects && effectText(line.effects)].filter(Boolean);

module.exports = (ctx) => {
  const kit = () => ctx.m.raw.gameKit;
  /** The entry of a look, by its name where the shops number it differently. It counts only for the line that its own page shows: things of two lines can share a name. */
  function entryOf([id, name], line) {
    const e = ctx.m.catalog.byId.get(id) ?? ctx.m.catalog.find('item', name);
    return e && lineOf(kit(), idOf(e))?.line === line ? e : undefined;
  }
  const inShops = (e) => e.buy.length > 0 || !!e.cstoneSold;
  const cheaper = (a, b) => { const [x, y] = [toBuy(a.e), toBuy(b.e)]; return x.old - y.old || x.price - y.price; };

  /** Every look with its entry in the catalog. Looks of one name are one thing to a player. */
  const looksOf = (line) => [...new Map(line.looks.map((look) => [norm(look[1]), { name: look[1], e: entryOf(look, line) }]).reverse()).values()].reverse();

  /** A line of the list. The price is that of the plain look; if no shop has that one, of the cheapest other look. */
  function row(line) {
    const looks = looksOf(line);
    const known = looks.filter((l) => l.e);
    const shop = looks[0].e?.buy.length ? looks[0] : known.filter((l) => l.e.buy.length).sort(cheaper)[0];
    const lead = shop ?? known[0];
    return {
      ...line, key: line.looks[0][0], id: lead?.e.id ?? null, what: what(line), does: does(line), looks: looks.length,
      buy: shop ? toBuy(shop.e) : null, soldAs: shop && shop !== looks[0] ? shop.name : null, inShops: known.some((l) => inShops(l.e)),
      loot: known.some((l) => l.e.lootable), blueprintId: known.find((l) => l.e.blueprintId)?.e.blueprintId ?? null, isNew: known.length > 0 && known.every((l) => l.e.isNew),
    };
  }

  const FROM = { shop: (r) => r.inShops, loot: (r) => r.loot, blueprint: (r) => r.blueprintId };
  const first = { guns: (a, b) => (b.dps ?? -1) - (a.dps ?? -1), suits: (a, b) => (b.less ?? -1) - (a.less ?? -1), meds: () => 0 };

  /**
   * Which gun to carry up close, at middle distance and far away: the strongest one the money pays. Far away one shot counts and not the damage a second (`by`), and there only sniper rifles and rifles.
   * `stronger` are the keys of those that are passed over because of the way, `nearer` is the best one with clearly less way than the answer, `belt` a pistol beside it, and `rapid` who would rather have the damage a second far away.
   * Where the money buys none, `from` is what they start at and `instead` a gun for another distance.
   */
  function carry(only) {
    const have = ctx.coach.player().money;
    const [at, home] = [ctx.shop.from(), ctx.shop.home()];
    const tunnel = R.TUNNEL / R.MINUTE;
    const way = ({ pick: o }) => (o.flight ? (o.minutes ?? R.LOST.minutes) + o.jumps * tunnel : at ? R.LOST.minutes + (o.system === at.system ? 0 : tunnel) : o.system === home ? 0 : Infinity);
    const guns = pieces('guns').map(({ line, offers }) => ({ line, band: bandOf(line), pick: ctx.hangar.pick(offers, { only }) })).map((g) => ({ ...g, sold: !!g.pick && ctx.shop.sells(g.pick) }));
    const held = guns.filter((g) => g.sold && g.line.kind !== 'launcher');
    const paid = held.filter((g) => have == null || g.pick.cost <= have);
    const told = ({ line, band, pick }, by) => ({
      key: line.looks[0][0], id: pick.id, name: line.name, soldAs: asOf(line, pick), kind: line.kind, what: what(line), band, value: line[by] ?? null,
      shot: line.shot ?? null, dps: line.dps ?? null, full: line.full ?? null, mag: line.mag ?? null, pick,
    });
    function best(list, by) {
      const all = list.filter((g) => g.line[by] > 0).sort((a, b) => b.line[by] - a.line[by] || a.pick.total - b.pick.total || a.line.name.localeCompare(b.line.name));
      const own = only ? all.filter((g) => g.pick.system === only) : [];
      const from = own.length ? own : all;
      const top = from.find((g) => !from.some((x) => way(g) - way(x) > FURTHER && g.line[by] < x.line[by] * STRONGER));
      return { top: top ?? null, stronger: from.slice(0, from.indexOf(top)), nearer: (at && from.find((x) => way(top) - way(x) > FURTHER)) || null };
    }
    const fits = { far: (g) => ['sniper', 'rifle'].includes(g.line.kind) };
    const bands = Object.keys(BANDS).map((band) => {
      const by = band === 'far' ? 'shot' : 'dps';
      const mine = (g) => g.band === band && (fits[band]?.(g) ?? true);
      const { top, stronger, nearer } = best(paid.filter(mine), by);
      const belt = top && top.line.kind !== 'pistol' ? best(paid.filter((g) => g.band === 'close' && g.line.kind === 'pistol'), 'dps').top : null;
      const rapid = band === 'far' ? best(paid.filter((g) => g.band === band && !mine(g)), 'dps').top : null;
      const costs = held.filter(mine).map((g) => g.pick.cost);
      return [band, {
        by, count: guns.filter((g) => g.band === band).length, sold: guns.filter((g) => g.band === band && g.sold).length, old: guns.filter((g) => g.band === band && g.pick && !g.sold).length, gun: top && { ...told(top, by), ammo: top.line.mag !== 1 ? ammoOf(top.line, only) : null },
        stronger: stronger.map((g) => g.line.looks[0][0]), nearer: nearer && told(nearer, by), belt: belt && told(belt, 'dps'), rapid: rapid && told(rapid, 'dps'), from: costs.length ? Math.min(...costs) : null,
      }];
    });
    const any = bands.find(([, x]) => x.gun)?.[1].gun ?? null;
    const [cheapest] = [...held].sort((a, b) => a.pick.cost - b.pick.cost);
    return { at: Object.fromEntries(bands.map(([band, x]) => [band, { ...x, instead: x.gun ? null : any }])), cheapest: cheapest ? told(cheapest, 'dps') : null };
  }
  /** The same, and for each distance whether the guide decided: it keeps to the own star system. */
  function carried(only) {
    const got = carry(only);
    const free = only && carry(null);
    for (const [band, x] of Object.entries(got.at)) x.guided = free && free.at[band].gun?.key !== x.gun?.key ? only : null;
    return got;
  }

  /** Where to buy a line, in whichever look. */
  function bought(line, offers, only) {
    const pick = ctx.hangar.pick(offers, { only });
    return { pick, pickAs: pick && asOf(line, pick), sold: !!pick && ctx.shop.sells(pick) };
  }

  /** The list of one tab. A search also finds a line by one of its looks, which is then named in `hit`. `pick` is where to buy it, in whichever look, and `carry` says for the weapons which one to take. */
  function gear(o) {
    const { tab, q, kind, size, weight, from, guided } = options(o);
    const only = ctx.hangar.nearby(guided);
    const part = Object.hasOwn(PARTS, tab ?? '') ? PARTS[tab] : 'guns';
    const gives = Object.hasOwn(FROM, from ?? '') ? FROM[from] : () => true;
    const all = kit()?.[part] ?? [];
    const offers = new Map(pieces(part).map((p) => [p.line, p.offers]));
    const words = wordsIn(q);
    const has = (text) => { const hay = norm(text); return words.every((w) => hay.includes(w)); };
    const hit = (line) => (has(line.name) ? null : line.looks.find(([, name]) => has(name))?.[1] ?? null);
    const rows = all.filter((l) => (!kind || l.kind === kind) && (!size || String(l.size) === String(size)) && (!weight || (l.weight ?? 'none') === weight)
      && (!words.length || has(`${l.name} ${what(l)} ${does(l).join(' ')}`) || hit(l)))
      .map((l) => ({ ...row(l), ...bought(l, offers.get(l), only), ...(part === 'guns' && { band: bandOf(l) }), hit: words.length ? hit(l) : null })).filter(gives)
      .sort((a, b) => first[part](a, b) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.name.localeCompare(b.name));
    const has1 = (key, value) => all.some((l) => l[key] === value);
    return {
      loaded: !!kit(), total: all.length, shops: rows.filter((r) => r.inShops).length, rows, carry: part === 'guns' ? carried(only) : null, kinds: ORDER.filter((k) => has1('kind', k)).map((key) => ({ key, label: KINDS[key] })),
      weights: Object.keys(WEIGHTS).filter((k) => has1('weight', k)).map((key) => ({ key, label: WEIGHTS[key] })), sizes: [...new Set(all.map((l) => l.size).filter(Boolean))].sort((a, b) => a - b),
    };
  }

  let named = { of: null };
  /** The id in the lists of what is known by its entry in the catalog. A few things the shops and the game files number differently, there only the name is left. */
  function idOf(e) {
    const id = [e.uuid, e.cstoneId, e.id].find((x) => lineOf(kit(), x));
    if (id || e.kind !== 'item' || !kit()) return id;
    if (named.of !== kit()) named = { of: kit(), ids: new Map(Object.values(PARTS).flatMap((part) => (kit()[part] ?? []).flatMap((line) => line.looks.map(([look, name]) => [norm(name), look])))) };
    return named.ids.get(e.key);
  }
  /** A line by its key in the list, or by the entry of any of its looks. */
  function hitOf(key) {
    const e = ctx.m.catalog.byId.get(key);
    return lineOf(kit(), key) ?? (e ? lineOf(kit(), idOf(e)) : null);
  }

  /** The looks of a line, each with its own price and the shop to go to for it. */
  function gearLooks(key, o) {
    const line = hitOf(key)?.line;
    const only = ctx.hangar.nearby(options(o).guided);
    return line ? looksOf(line).map(({ name, e }) => {
      const { pick, sold } = bought(line, e?.buy ?? [], only);
      return { name, color: colorOf(name, line.name), id: e?.id ?? null, buy: e ? toBuy(e) : null, pick, sold, inShops: !!e && inShops(e), loot: !!e?.lootable, blueprintId: e?.blueprintId ?? null };
    }) : [];
  }

  /** The magazine of a gun, by its name and how many rounds it holds: "P4-AR Magazine (40 cap)". Where the rounds aren't known, any of its own. */
  function ammoOf(line, only) {
    const [model] = norm(line.name).split(/ (?:rifle|pistol|smg|lmg|hmg|sniper|shotgun|crossbow|laser|energy|grenade|railgun|missile|frag|twin)\b/);
    const end = line.mag ? ` ${line.mag} cap` : ' cap';
    const e = ctx.m.catalog.list.find((x) => x.kind === 'item' && x.key.startsWith(`${model} `) && x.key.endsWith(end));
    return e ? { id: e.id, name: e.name, buy: toBuy(e), pick: ctx.hangar.pick(e, { only }) } : null;
  }

  /** What a shop pays for a line, as worth() has it for its page: for the plain look, or when no shop wants that one for the look that brings most. A price nobody confirmed lately only where there is no other. */
  function sells(looks, only) {
    const wanted = looks.filter((l) => l.e?.sell.length);
    const paid = (wanted[0] === looks[0] ? wanted.slice(0, 1) : wanted).map(({ name, e }) => { const { best, last } = ctx.api.worth(e.id, { guided: !!only }); return { name, sell: best ?? last }; });
    const [top] = paid.filter((x) => x.sell).sort((a, b) => !!a.sell.old - !!b.sell.old || b.sell.price - a.sell.price);
    return { sell: top?.sell ?? null, sellAs: top && top.name !== looks[0].name ? top.name : null };
  }

  /** Up to three things in full, each with the shop to go to, and for each number which of them have the best one. `guided` names the own star system where the guide keeps the player there and another shop would have stood here, that of a thing only where it is the shop that sells it. */
  function gearCompare(keys, o) {
    const lines = [...new Map([keys].flat().map(hitOf).filter(Boolean).map((hit) => [hit.line, hit])).values()].slice(0, SIDE);
    return ctx.hangar.guide(o, (only) => beside(lines, only), ({ things }) => things.map((x) => [x.pick, x.sell, x.ammo?.pick].map((p) => p && [p.place, p.shop])));
  }
  function beside(lines, only) {
    const things = lines.map(({ part, line }) => {
      const [mine, looks] = [row(line), looksOf(line)];
      const plain = looks[0].name;
      const loot = ctx.m.raw.gameLoot ?? {};
      const find = line.looks.find(([id]) => loot[id]?.length);
      const offers = pieces(part).find((p) => p.line === line)?.offers ?? [];
      const shop = ctx.hangar.guide({ guided: !!only }, (own) => bought(line, offers, own), ({ pick }) => pick && [pick.place, pick.shop]);
      return {
        ...mine, ...shop, ...(shop.pick && { buy: shop.pick, soldAs: shop.pickAs }), rows: rowsOf({ part, line }), price: shop.sold ? shop.pick.price : null, ...sells(looks, only),
        found: find ? loot[find[0]] : [], foundAs: find && find[1] !== plain ? find[1] : null, ammo: part === 'guns' && line.mag !== 1 ? ammoOf(line, only) : null,
      };
    });
    const refills = things.map(({ ammo }) => ({ ammo: ammo?.pick && ctx.shop.sells(ammo.pick) ? ammo.pick.price : null }));
    return { things, best: { ...bestOf(things, { high: HIGH, low: LOW }), ...bestOf(refills, { low: ['ammo'] }) } };
  }

  /** The numbers of every line of one kind, by its key or its word, as those of a part: [{ key, label, value, better, unit }]. Null for a kind that is not in the lists. */
  function lines(kind) {
    const key = ORDER.find((k) => k === kind || KINDS[k] === kind);
    const part = key && Object.values(PARTS).find((p) => kit()?.[p].some((l) => l.kind === key));
    return part ? kit()[part].filter((l) => l.kind === key).map((line) => rowsOf({ part, line }).filter((r) => typeof line[r.key] === 'number')
      .map(({ key: k, label }) => ({ key: k, label, value: line[k], better: HIGH.includes(k) ? 'high' : LOW.includes(k) ? 'low' : null, unit: UNITS[k] ?? '' }))) : null;
  }
  /** Every look of a thing that has an entry, the `name` they share and their `line`. A thing that is in no list has only itself. */
  function looks(e) {
    const line = lineOf(kit(), idOf(e))?.line;
    const others = line ? looksOf(line).map((l) => l.e).filter((x) => x && x.id !== e.id && norm(x.name) !== norm(e.name)) : [];
    return { name: line?.name ?? e.name, all: [e, ...others], line: line ?? null };
  }
  let known = { of: null };
  /** Every line of one tab with the offers of all its looks, each with the `id` and the `name` of its look. */
  function pieces(part) {
    if (known.of !== ctx.m) known = { of: ctx.m };
    return (known[part] ??= (kit()?.[part] ?? []).map((line) => ({ line, offers: looksOf(line).flatMap(({ e }) => (e?.buy ?? []).map((o) => ({ ...o, id: e.id, name: e.name }))) })));
  }
  const packOf = (e) => { const line = lineOf(kit(), idOf(e))?.line; return line?.kind === 'backpack' ? called(line) : null; };
  ctx.kit = { lines, packOf, looks, pieces, entryOf: (line) => looksOf(line).find((l) => l.e)?.e ?? null, glance: (e) => glance(kit(), idOf(e)), stats: (e) => stats(kit(), idOf(e)) };

  return { api: { gear, gearLooks, gearCompare } };
};
