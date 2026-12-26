'use strict';
// Where a thing turns up as loot: at which places, in what, and how likely. The public dump of the game files works
// out the odds; here its codes become plain words. It lists only the 12 best areas and wearers, so no list is complete.

const FAR_WORSE = 3; // a place with this many times lower odds than the best one is not worth the trip
const NAMES_A_LINE = 3;

// First match wins, and what matches nothing is left out: the dump has set-ups that belong to no known place.
// A line names places in this order, so the best known ones stay when it gets too long.
const PLACES = [
  [/exec_hangar/, 'Executive Hangar'],
  [/contestedzone|ghostarena/, 'contested zones'],
  [/asddelving/, 'Onyx Facilities'],
  [/orbitalplatform/, 'orbital laser platforms'],
  [/orbageddon|^orb_/, 'Hathor sites'],
  [/stormbreaker|^storm_/, 'Storm Breaker sites'],
  [/distributioncent|dcdelving/, 'distribution centers'],
  [/rockcracker/, 'QV Breaker Stations'],
  [/kaboos/, 'QV Logistics Station'],
  [/_tsg/, 'QV Extraction Station'],
  [/battaglia/, 'Recco Battaglia\'s job sites'],
  [/_soo/, 'Siege of Orison'],
  [/kareah/, 'Security Post Kareah'],
  [/covalex/, 'Covalex Hub Gundo'],
  [/jumptown/, 'Jumptown'],
  [/prison/, 'Klescher Rehabilitation Facility'],
  [/asteroidbase/, 'asteroid bases'],
  [/ugf/, 'bunkers'],
  [/derelictoutpost/, 'derelict outposts'],
  [/outpost_outlaw/, 'outlaw outposts'],
  [/outpost/, 'outposts'],
  [/derelict/, 'derelicts'],
  [/station/, 'stations'],
  [/cave.*pyro/, 'caves in Pyro'],
  [/cave.*stanton/, 'caves in Stanton'],
  [/cave/, 'caves'],
  [/shippingcontainer/, 'shipping containers'],
];

const GANGS = [
  [/ninetails/, 'Nine Tails'],
  [/xenothreat/, 'XenoThreat'],
  [/firstlegion/, 'First Legion'],
  [/headhunter/, 'Headhunters'],
  [/roughandready/, 'Rough & Ready'],
  [/shatteredblade/, 'Shattered Blade'],
  [/salamanders/, 'Claw Salamanders'],
  [/moraine/, 'Moraine'],
  [/dusters/, 'Dusters'],
  [/frontierfighters/, 'Frontier Fighters'],
  [/npc_asd/, 'ASD guards'],
  [/contestedzone/, 'fighters in contested zones'],
  [/distributioncent/, 'fighters at distribution centers'],
  [/outlaw|criminal|pirate|unlawful/, 'outlaws'],
];
const GUARDS = [
  [/citizensforprosperity/, 'Citizens for Prosperity'],
  [/peoples?alliance/, 'People\'s Alliance'],
  [/crusader/, 'Crusader Security'],
  [/hurston|lorville/, 'Hurston Security'],
  [/microtech/, 'microTech Protection Services'],
  [/blacjac/, 'BlacJac Security'],
  [/advocacy/, 'Advocacy'],
  [/guard|security|lawful/, 'security guards'],
];
// The dump also lists what shopkeepers and passers-by wear. Those are not named, and neither are guards at shows.
const FIGHTS = /combat|guard|pilot|gunner|grunt|gangster|pirate|boss|frontierfighters|distributioncentre/;
const NO_TARGET = /civilian|fleetweek|defencecon|template|debug|[-_]test/;

const GIVERS = [
  [/^thecollector/, 'Wikelo'],
  [/^battaglia/, 'Recco Battaglia'],
  [/^headhunters/, 'Headhunters'],
  [/^cfp/, 'Citizens for Prosperity'],
  [/^eckhart/, 'Eckhart Security'],
  [/^foxwell/, 'Foxwell Enforcement'],
  [/^intersec/, 'InterSec Defense Solutions'],
  [/^asdfacilitydelving/, 'Hockrow Agency'],
  [/gillys/, 'Gilly\'s Flight School'],
];

const CRATES = 'Loot crates';
const wayOf = (kind, entity) => {
  if (kind === 'loot') return CRATES;
  if (entity.startsWith('weapon_rack')) return 'Weapon racks';
  return entity.startsWith('harvestable') ? 'Harvested' : 'Lying around';
};

/** Rough on purpose: the dump takes every item of a crate's pool as equally likely, so finer steps would promise too much. */
const percent = (odds) => (odds >= 0.01 ? Math.round(odds * 100) : Number((odds * 100).toPrecision(1)));
const oneLine = (names, more = false) => `${names.slice(0, NAMES_A_LINE).join(', ')}${more || names.length > NAMES_A_LINE ? ' and more' : ''}`
  .replace(/^[a-z]+\b/, (word) => word[0].toUpperCase() + word.slice(1));

/** The plain names of these codes, each once, in the order of the table. */
function namesOf(table, codes) {
  const hit = new Set(codes.map((code) => table.find(([pattern]) => pattern.test(code))));
  return table.filter((row) => hit.has(row)).map(([, name]) => name);
}

/** Each place once per way of finding it there, with its best odds: the dump puts its best rows first. */
function bestSpots(rows, spawns) {
  const spots = new Map();
  for (const [indexes, kind, odds] of rows) {
    for (const { area, entity } of indexes.map((i) => spawns[i])) {
      const how = wayOf(kind, entity);
      const [name] = namesOf(PLACES, [area]);
      if (name && !spots.has(`${how}|${name}`)) spots.set(`${how}|${name}`, { how, area, odds });
    }
  }
  return [...spots.values()];
}

function placeLines({ loot = [], areasTotal }, spawns) {
  const lineOf = (how, odds) => `${how}|${percent(odds)}`;
  const listed = new Set(loot.flatMap(([indexes]) => indexes.map((i) => spawns[i].area)));
  const [indexes, kind, odds] = areasTotal > listed.size ? loot.at(-1) : [];
  const cutLine = indexes && lineOf(wayOf(kind, spawns[indexes[0]].entity), odds); // the dump stops in the middle of the places with these odds
  const best = {}; // odds of the first spot for each way of finding it, which is its best
  const worth = bestSpots(loot, spawns).filter((s) => s.odds * FAR_WORSE >= (best[s.how] ??= s.odds));
  return [...Map.groupBy(worth, (s) => lineOf(s.how, s.odds))].map(([line, spots]) => {
    const [{ how, odds: first }] = spots;
    const where = oneLine(namesOf(PLACES, spots.map((s) => s.area)), line === cutLine);
    // A spot made for one thing always counts as 100%, which says nothing about how often there is such a spot.
    return { where, how, chance: first === 1 && how !== CRATES ? null : percent(first) };
  });
}

/** Who carries it. The dump's odds are for one exact kind of fighter, so they can't stand next to those of a crate. */
function wearerLines({ wornBy = [] }, actors) {
  const fighters = wornBy.flatMap(([indexes]) => indexes.map((i) => actors[i].toLowerCase())).filter((code) => FIGHTS.test(code) && !NO_TARGET.test(code));
  const gangs = namesOf(GANGS, fighters);
  if (gangs.length) return [{ where: oneLine(gangs), how: 'Carried by enemies', chance: null }];
  const guards = namesOf(GUARDS, fighters);
  return guards.length ? [{ where: oneLine(guards), how: 'Carried by guards', chance: null }] : [];
}

function jobLines({ contractAwards = [] }) {
  const givers = namesOf(GIVERS, contractAwards.map((a) => a.generator.toLowerCase()));
  if (!givers.length) return [];
  const [title, another] = new Set(contractAwards.map((a) => a.title));
  const named = title && another === undefined && !title.includes('~'); // the game fills in what follows a ~
  return [{ where: named ? `${givers[0]}, "${title}"` : oneLine(givers), how: 'Reward from jobs', chance: null }];
}

const isThing = (tag) => !tag.nameStatus && !/^lootable/i.test(tag.className); // a status means the name is missing; the lootable ones are the crates

/**
 * For each item id, the best places to find it as loot: [{ where, how, chance }]. The chance is a percentage for one crate, rack
 * or loose spot of the best kind there, or null where the dump gives nothing to compare. It is not a chance per visit.
 */
function readLoot(files) {
  const { items, spawns, actors } = files['item-obtain'];
  const found = {};
  for (const tag of files['item-tags'].items.filter(isThing)) {
    const item = items[tag.className];
    const lines = item ? [...placeLines(item, spawns), ...wearerLines(item, actors), ...jobLines(item)] : [];
    if (lines.length) found[tag.id] = lines;
  }
  return found;
}

const source = { name: 'gameLoot', label: 'Where loot is found', host: 'github', maxAgeHours: 168, shape: 1, files: ['item-obtain', 'item-tags'] };

module.exports = { readLoot, source };
