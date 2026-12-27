'use strict';
// What there is to do for fun, in three tiers. One table that only points: the steps stand in the goals (goals-builtin.js), the ways to earn (coach/money.json) and the jobs of the game, and nowhere else.

/** The rule by which a thing gets its tier. Whoever adds one goes by it. */
const RULE = 'The more people, gear, time and danger something asks for, the higher its tier and its prize.';
const TIERS = [
  { id: 'top', name: 'Top tier', head: 'The biggest things there are', says: 'They ask the most of you, for the best prizes.' },
  { id: 'second', name: 'Second tier', head: 'A good evening out', says: 'Good gear, a friend or a few hours, for prizes that are worth it.' },
  { id: 'third', name: 'Third tier', head: 'Easy fun', says: 'You can start these alone, with little gear and little money.' },
];

/**
 * goal, way, jobs: where its steps are. With a goal and a way the steps are those of the goal, and pay, time, danger and what it takes come from the way.
 * jobs: which jobs of the game it is, asked with the job as the list has it. Beside a goal it is the job that begins it.
 * needsJob: without a job of the game there is nothing to do, so its goal alone is not enough.
 * does, gives: a few words for the list. alone: one player can do it. people: with whom, where neither goal nor way says it.
 * minutes: [least, most] as the goal says it, with the game files or a player guide behind it, null where nobody has said how long it takes. time: the words for it, where a number alone would be wrong. stop: one can stop whenever one likes.
 * risk: 1 to 5 like the ways to earn, by what the goal warns of. ship: the way to earn that needs the same kind of ship. only: when alone it can be done. fresh: only for who has just begun.
 */
const titled = (...titles) => (m) => titles.includes(m.title);
const HEIST = /_ShipHeist$/; // the tips Bit Zeros sell: a ship full of cargo, locked in the hangar of an asteroid base
const CENTER = /^EckhartSecurity_DC_|^PU_(?:Eliminate|MultiElim)\w*_DC_/; // the security jobs in the distribution centers of Stanton
const ACTIVITIES = [
  { id: 'exec-hangar', tier: 'top', goal: 'exec-hangar', does: 'Seven boards from the contested zones, where players fight.', gives: 'one of nine ships', alone: false, minutes: null, risk: 5 },
  { id: 'worm', tier: 'top', goal: 'worm', does: 'Take an egg and lure the giant worm out.', gives: 'fangs and pearls for Wikelo', alone: false, minutes: null, risk: 5 },
  { id: 'gold-run', tier: 'top', goal: 'gold-run', needsJob: true, jobs: (m) => m.giver === 'Bit Zeros' && HEIST.test(m.debug ?? ''), name: 'Rob a ship full of cargo (gold run)', does: 'Buy a tip and fight into an asteroid base.', gives: 'all of the cargo', alone: true, minutes: null, risk: 4 },
  { id: 'siege-orison', tier: 'top', goal: 'siege-orison', jobs: titled('Retake Platforms From Nine Tails'), does: 'Take three floating platforms back from a gang.', gives: 'a super heavy armor blueprint', alone: false, minutes: [45, 180], risk: 4 },
  { id: 'project-hyperion', tier: 'top', goal: 'project-hyperion', jobs: titled('Jorrit Dossier: Onyx Personnel Files'), does: 'Eight chapters in closed labs, up to the creature.', gives: 'blueprints for armor and rare guns', alone: true, minutes: [60, 180], time: '1 to 3 hours for the last chapter', risk: 4 },
  { id: 'strike-group', tier: 'top', goal: 'strike-group', jobs: titled('Tactical Strike Group Needed'), does: 'Rescue a pilot from a station, in a whole squadron.', gives: 'two blueprints and a share of the pay', alone: false, minutes: [320, 320], time: 'over 5 hours', risk: 5, ship: 'space-bounties' },
  { id: 'vanduul-incursion', tier: 'top', goal: 'vanduul-incursion', jobs: titled('New Defense Contract: [TargetName] Elimination'), does: 'From a first bounty up to a Vanduul destroyer.', gives: 'blueprints in Raider Camo', alone: true, minutes: [20, 195], time: '20 min to over 3 hours for one job', risk: 4, ship: 'space-bounties' },

  { id: 'onyx', tier: 'second', goal: 'onyx', jobs: titled('Jorrit Dossier: Onyx Personnel Files'), does: 'Explore an underground lab with a dangerous core.', gives: '5 ASD Secure Drives for Wikelo', alone: true, minutes: null, risk: 4 },
  { id: 'align-mine', tier: 'second', goal: 'align-mine', does: 'Open a sealed cave with a giant laser.', gives: 'Carinite and other rare gems', alone: false, minutes: [null, 120], time: 'the cave falls in after 2 hours', risk: 4 },
  { id: 'rock-breaker', tier: 'second', goal: 'rock-breaker', jobs: (m) => /^QV Breaker Station Mining Rights/.test(m.title), does: 'Restart a dead station and crack an asteroid.', gives: 'a rich core to mine, and a blueprint', alone: false, minutes: null, risk: 3 },
  { id: 'tech-smugglers', tier: 'second', goal: 'tech-smugglers', jobs: titled('Vanduul-Tech Smugglers'), does: 'Beat an ambush and crack the data of a gang.', gives: 'Testudo armor and 50 MG Scrip', alone: true, minutes: [60, 193], time: '1 to over 3 hours', risk: 4, ship: 'space-bounties' },
  { id: 'combat-gauntlet', tier: 'second', goal: 'combat-gauntlet', way: 'combat-gauntlet', does: 'Eight ship fights, each harder than the last.', gives: 'pay for each, and 81 MG Scrip in all', alone: true },
  { id: 'wikelo', tier: 'second', goal: 'wikelo', does: 'Swap rare finds with a Banu trader.', gives: 'special ships, guns and armor', alone: true, minutes: null, time: 'trade by trade', stop: true, risk: 2 },
  { id: 'pelican', tier: 'second', goal: 'pelican', does: 'Reach three ranks and bring back stolen tools.', gives: 'a small truck, the MISC Pelican', alone: true, minutes: null, time: 'job by job', stop: true, risk: 3 },
  { id: 'recco-ships', tier: 'second', goal: 'recco-ships', jobs: titled('Welcome to the System'), does: 'Mine for Recco Battaglia in Levski.', gives: 'a Golem, a Prospector and a MOLE', alone: true, minutes: null, time: 'job by job', stop: true, risk: 2 },
  { id: 'group-bounties', tier: 'second', way: 'group-bounties', does: 'Bring down a very large warship together.', gives: null, alone: false },
  { id: 'distribution-centers', tier: 'second', goal: 'distribution-centers', needsJob: true, jobs: (m) => CENTER.test(m.debug ?? ''), name: 'Clear a distribution center', does: 'Fight outlaws on foot in giant warehouses.', gives: null, alone: true, minutes: 'job', risk: 3 },
  { id: 'bunkers', tier: 'second', way: 'first-fights-on-foot', does: 'Bunker jobs: clear a site of armed outlaws.', gives: null, alone: true },

  { id: 'sights', tier: 'third', goal: 'sights', does: 'Fly to the places everybody talks about.', gives: 'the view', alone: true, minutes: null, time: 'as long as you like', stop: true, risk: 2 },
  { id: 'plants-for-rayari', tier: 'third', way: 'plants-for-rayari', does: 'Pick wild plants on foot.', gives: null, alone: true },
  { id: 'hand-mined-gems', tier: 'third', way: 'hand-mined-gems', does: 'Crack small rocks in caves with a hand tool.', gives: null, alone: true },
  { id: 'rescue-beacons', tier: 'third', way: 'rescue-beacons', does: 'Fly to hurt players and get them to a bed.', gives: null, alone: true },
  { id: 'nyx-contracts', tier: 'third', goal: 'nyx-contracts', way: 'nyx-local-jobs', does: 'Take a job from a board on a new planet.', gives: 'pay, points and sometimes a blueprint', alone: true },
  { id: 'first-trade', tier: 'third', goal: 'first-trade', way: 'small-trading', does: 'Buy cargo cheap, sell it for more.', gives: 'profit on every load', alone: true },
  { id: 'first-mining', tier: 'third', goal: 'first-mining', way: 'ship-mining-rented', does: 'Crack a rock with a rented ship.', gives: 'ore to sell or craft with', alone: true },
  { id: 'first-salvage', tier: 'third', goal: 'first-salvage', way: 'rented-salvage-ship', does: 'Scrape a wreck with a rented ship.', gives: 'material to sell', alone: true },
  { id: 'first-bounty', tier: 'third', goal: 'first-bounty', way: 'space-bounties', does: 'Hunt a wanted pilot.', gives: 'pay, and better targets each time', alone: true },
  { id: 'first-craft', tier: 'third', goal: 'first-craft', does: 'Use one of the blueprints everybody has.', gives: 'gear you made yourself', alone: true, minutes: null, risk: 1 },
  { id: 'first-steps', tier: 'third', goal: 'first-steps', way: 'tutorial-jobs', does: 'From your bed to your first jump.', gives: 'money to start with', alone: true, fresh: true },
  { id: 'klescher', tier: 'third', goal: 'klescher', does: 'Work your sentence off, or climb out.', gives: 'your freedom', alone: true, minutes: null, risk: 3, only: 'Only when you are locked up' },
];

/** The rows of a list in the order of a day: each day another one of them stands first. */
const turned = (rows, day) => rows.map((_, i) => rows[(i + day) % rows.length]);
/** Fits it into the time? Null when nobody knows. */
const inTime = (row, minutes) => (minutes == null || row.stop ? true : row.minutes ? (row.minutes[0] ?? row.minutes[1]) <= minutes : null);
const ORDER = ['yes', 'ask'];
/**
 * What suits somebody now, the best first: what they have begun, then what they can start at once, the higher tier before the lower, and within a tier another one each day.
 * Who has just begun (`fresh`) gets the easy tier first.
 * Left out is what is done, what lacks something, what takes a group when nobody comes along, what is more dangerous than they like and what surely takes longer than they have.
 */
function suits(rows, { crew = null, minutes = null, risk = null, tier = null, day = 0, fresh = false } = {}) {
  const fit = rows.filter((r) => ORDER.includes(r.state) && !r.only && (fresh || !r.fresh) && (!tier || r.tier === tier) && (r.alone || ['friends', 'either'].includes(crew)) && (risk == null || r.risk <= risk) && inTime(r, minutes) !== false);
  const sorts = (r) => [r.begun ? 0 : 1, ORDER.indexOf(r.state), TIERS.findIndex((t) => t.id === r.tier) * (fresh ? -1 : 1) + 2, inTime(r, minutes) ? 0 : 1].join('');
  const groups = Map.groupBy(fit, sorts);
  return [...groups.keys()].sort().flatMap((k) => turned(groups.get(k), day));
}

module.exports = { ACTIVITIES, TIERS, RULE, suits, inTime };
