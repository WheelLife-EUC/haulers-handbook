'use strict';
// A job in two to five drawn steps. Every word comes from a field that exists; what is not known is not said.

const num = (n) => Math.round(n).toLocaleString('en-US');
const span = (a, b) => (a && b && a !== b ? `${num(a)} to ${num(b)}` : b || a ? num(b || a) : null);

/** A flight in a row: "7 min, one jump". Null without a time. */
function wayWords(flight) {
  if (flight?.seconds == null) return null;
  if (!flight.seconds && !flight.jumps && flight.here !== undefined) return flight.here ? 'you are here' : 'same planet';
  const minutes = Math.round(flight.seconds / 60);
  return `${minutes < 1 ? 'under 1' : minutes} min${flight.jumps ? `, ${flight.jumps === 1 ? 'one jump' : `${flight.jumps} jumps`}` : ''}`;
}

const SIZE = '(?<![\\d.])(\\d+) ?SCU'; // whole numbers only. A package of .25 SCU goes under the arm
const BOX = new RegExp([
  `${SIZE} (?:cargo )?(?:containers?|box(?:es)?)\\b`, `containers?(?: that are)? up to ${SIZE}`, `${SIZE}(?: in size)? or smaller`, `(?:bigger|larger) than ${SIZE}`,
  `(?:largest|biggest) (?:cargo )?container\\b[^.\\n]{0,60}? ${SIZE}`, `containers will be (?:at most|as big as) ${SIZE}`,
].join('|'), 'gi'); // every company says it in its own words
/** A briefing without its tags. They are single words: Adagio writes its headings as "> About the job <", and what stands between two of those is text. */
const plain = (text) => String(text ?? '').replace(/<\/?\w+>/g, '');
/** The largest box a briefing speaks of, in SCU, or null. */
function boxOf(text) {
  const said = String(text ?? '');
  if (!said.includes('SCU')) return null; // most don't, and there are thousands
  return Math.max(0, ...[...plain(said).matchAll(BOX)].map((x) => Number(x.slice(1).find(Boolean)))) || null;
}
/** Where a briefing sends the goods: the line after DROP OFF, unless it still holds a blank such as [Location]. */
function dropOff(text) {
  const line = plain(text).match(/DROP[ -]?OFF(?: LOCATIONS?)?:?\s*\n+\s*([^\n]+)/i)?.[1].trim();
  if (!line || /[[\]~]|\(location\)|\(place\)/i.test(line)) return null;
  return line.replace(/^.*?\bat (?:the )?/i, '').replace(/\.$/, '');
}
const goodsOf = (m) => (m.hauling ?? []).filter((h) => h.name).map((h) => ({ name: h.name.replace(/ \((?:Raw|Ore|R|Pure)\)$/i, ''), n: span(h.min_amount, h.max_amount), unit: h.unit }));

/** What a job is about, by its kind, its group in the mobiGlas and its own name in the game files. The order counts: many names hold more than one of these words. */
function goalOf(m) {
  const name = m.debug ?? '';
  const has = (re) => re.test(name);
  const is = (...kinds) => kinds.includes(m.type) || kinds.includes(m.group);
  if (name === 'SOO2') return 'platforms';
  if (has(/^(?:\w+_)?Refueling_/) || m.group === 'Refueling') return 'refuel';
  if (is('Salvage') || has(/Salvage/)) return 'salvage';
  if (has(/ScanMineRocks/)) return 'scan';
  if ((m.type === 'Mining' || has(/_(?:SMine|FPSMine|GVMine|GroundMine)|Mining_/i)) && !has(/Haul|Deliver|Courier/i)) return 'mine';
  if (has(/Harvest|Plants|Gather/i)) return 'gather';
  if (has(/BlackBox/i)) return 'blackbox';
  if (has(/MissingPerson/i)) return 'person';
  if (has(/PowerOn|Sprinkler|Relay/i)) return 'power';
  if (has(/Handyman|Repair/i) || m.group === 'Maintenance') return 'repair';
  if (has(/Upload/i)) return 'upload';
  if (has(/Download|Uplink|Data_|RecoverEncryptedData/i)) return 'data';
  if (m.group === 'Wikelo') return 'trade';
  if ((is('Hauling') || has(/HaulCargo|_Haul|Courier/i)) && !has(/RecoverCargo/i)) return 'haul';
  if (has(/Recover|Retriev/i) || m.type === 'Recovery') return 'recover';
  if (is('Investigation', 'Search')) return 'look';
  if (is('Delivery')) return 'haul';
  if (has(/Patrol/i)) return 'patrol';
  if (m.defend || has(/Defend|Escort|Protect/i)) return 'defend';
  if (is('Assassination', 'Bounty Hunter', 'Security', 'Mercenary')) return 'fight';
  return null;
}
/** Whether a salvage job comes with its wreck: true for a claim, which is the right to one, and where the briefing says that it lies somewhere, false where it sends the player searching. Null where it says neither, for a heap of scrap, and for every other job. */
function wreckOf(m) {
  if (goalOf(m) !== 'salvage') return null;
  const said = plain(m.description);
  if (/\bsearching for wreck|\bfind some wrecks\b/i.test(said)) return false;
  return m.cost > 0 || (!/\bsome scrap\b/i.test(said) && /\[location\b|\b(?:abandoned|derelict) ship\b/i.test(said)) || null; // the game fills the blank [Location] with the spot
}
const SPOT = new Set(['fight', 'defend', 'patrol', 'data', 'upload', 'power', 'repair', 'person']); // the game marks where these are once the job is taken
const SYSTEMS = ['Stanton', 'Pyro', 'Nyx'];
const NEAREST = 4; // a job that starts in more places than that is on offer nearly everywhere

/** The fight that lies in the way of the work, or that is the work. */
function fightStep(m, fight, big = null) {
  const n = span(m.enemyMin, m.enemyMax);
  if (fight === 'foot') return { draw: 'foot', big: big ?? 'Beat them on foot', small: n && `${n} ${n === '1' ? 'enemy' : 'enemies'}` };
  if (fight === 'both') return { draw: 'ships', big: big ?? 'Fight your way in', small: 'in a ship and on foot' };
  if (fight === 'ships') return { draw: 'ships', big: big ?? 'Beat them in your ship', small: n && `${n} ${n === '1' ? 'ship' : 'ships'}` };
  return { draw: 'ships', ring: true, big: big ?? 'Take out the target', small: null }; // an empty ring: nobody knows what waits there
}

/** How to get the job: where it is on offer, and where that is seen. */
function takeSteps(m, { fly, mine, away }) {
  const there = m.systems?.length === 1 ? m.systems[0] : null;
  const group = m.group === 'Bounty Hunter' ? 'Bounty Hunting' : m.group;
  const take = { draw: 'take', big: 'Take the job', small: `F1, Contracts${group ? `, ${group}` : ''}` };
  const go = (big, place, system) => ({ draw: 'fly', big, small: fly(place, system)?.words });
  if (m.debug === 'SOO2') return [go('Fly to Orison', 'Orison, Crusader', 'Stanton'), { draw: 'take', big: 'Take the shuttle', small: 'at Inspiration Station' }];
  if (m.board === 'guild') return [go('Fly to a hub on Nyx I', 'Nyx I', 'Nyx'), { draw: 'take', big: 'Take it in the Guild Hall', small: 'from the contract board' }];
  if (m.board === 'local') return [go('Fly to a hub on Nyx I', 'Nyx I', 'Nyx'), { draw: 'take', big: 'Take it from the notice board', small: 'not in the mobiGlas' }];
  const places = m.places ?? [];
  if (places.length && places.length <= NEAREST && places.some((p) => !SYSTEMS.includes(p))) {
    const far = (p) => fly(p, there)?.seconds ?? Infinity;
    const [near] = [...places].sort((a, b) => far(a) - far(b) || 0);
    return [go(`Fly to ${near}`, near, there), { ...take, big: 'Take the job there' }];
  }
  return there && there !== mine ? [take, { draw: 'fly', big: `Fly to ${there}`, small: away(there) }] : [take];
}

/**
 * `fight` is how the job is fought (marksOf in missions.js), `tool` the text of the check on a tractor beam. `fly(place, system)` gives { words: '7 min, one jump', seconds }
 * or null, `mine` is the star system the player is in, and `away(system)` says how far another one is. `way` of a crate is up for loading, down for handing over.
 */
function stepsOf(m, { fight = null, tool = null, fly = () => null, mine = null, away = () => null } = {}) {
  const goal = goalOf(m);
  const there = m.systems?.length === 1 ? m.systems[0] : null;
  const goods = goodsOf(m);
  const [one] = goods.length === 1 ? goods : [];
  const what = one?.name ?? (goods.length ? `${goods.length} kinds of goods` : null);
  const amount = one?.n ? `${one.n}${one.unit === 'SCU' ? ' SCU of' : ''} ${one.name}` : null;
  const lift = tool?.replace(/^A /, 'with a ') ?? null;
  const box = boxOf(m.description);
  const over = { draw: 'crate', way: 'down', big: 'Hand it over', small: dropOff(m.description) ?? 'where the contract says' };
  const load = (big, small) => ({ draw: 'crate', way: 'up', big, small });
  const step = (draw, big, small = null) => ({ draw, big, small });
  const first = fight ? [fightStep(m, fight)] : []; // a fight nobody knows more about is no step
  const work = {
    haul: () => [load(box ? `Load boxes of ${box} SCU` : 'Load the boxes', lift ?? what), ...first, over],
    recover: () => [...first, load(one ? 'Find and take it' : 'Pick up the goods', what ?? lift), over],
    blackbox: () => [...first, step('find', 'Find the wreck', 'its black box is inside'), { ...over, big: 'Bring the black box back' }],
    person: () => [...first, step('find', 'Look for the missing')],
    power: () => [step('switch', 'Switch the power on', 'where the contract says')],
    repair: () => [...first, step('switch', 'Repair what it marks')],
    platforms: () => [step('switch', 'Turn off three inverters', 'on foot, against Nine Tails')],
    upload: () => [...first, step('switch', 'Upload the data', 'at the terminal it marks')],
    data: () => [...first, step('switch', 'Download the data', 'at the terminal it marks')],
    refuel: () => [step('fly', 'Meet the stranded ship'), ...first, step('switch', 'Refuel it', 'with a refueling ship')],
    mine: () => [step('find', 'Find the rocks', what), step('beam', 'Mine them', amount), over],
    scan: () => [step('find', 'Scan the rocks'), step('beam', 'Mine them')],
    gather: () => [step('find', 'Look for them', what), load('Collect them', amount), over],
    salvage: () => [...first, wreckOf(m) === false ? step('beam', 'Strip a wreck', 'search for one, or buy a claim') : step('beam', 'Strip the wreck'), m.cost ? load('Keep everything', 'and sell it') : { ...over, small: what ?? over.small }],
    look: () => [...first, step('find', 'Follow the markers', 'the briefing says what to do')],
    patrol: () => [{ ...fightStep(m, 'ships', 'Clear each stop') }],
    defend: () => [fightStep(m, fight, 'Protect them')],
    fight: () => [fightStep(m, fight)],
    trade: () => [load('Get what he wants', goods.length ? `${goods.length} ${goods.length > 1 ? 'things' : 'thing'}` : null), { ...over, small: 'to Wikelo' }],
  }[goal]?.() ?? (first.length ? first : [step('find', 'Do what the briefing says')]);
  const steps = [...takeSteps(m, { fly, mine, away }), ...work];
  if (SPOT.has(goal) && !steps.some((s) => s.draw === 'fly')) steps.splice(1, 0, step('fly', 'Fly to the spot it marks', there && `in ${there}`));
  return { goal, steps: steps.map((s) => ({ ...s, small: s.small ?? null })) };
}

module.exports = { goalOf, stepsOf, boxOf, dropOff, wreckOf, wayWords };
