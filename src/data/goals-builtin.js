'use strict';
// Checklists for the bigger things to do. Every step comes from a named guide or from the game data,
// put in our own words. Where guides disagree, the step says so. `go` opens a screen of this app.
// `kit` are the things to buy for it, the least one needs, by the names shops use: the app looks up what they cost today. `pack` is the id of a packing list instead (coach/kits.json).
// `gives` are the things of its loot that nothing else in the lists leads to: no shop, no job, no crate and no rock. A name stands for all that begin with it.
// `head` is a headline for a step whose text is too long to be one up to its first full stop.
// A step with a rank follows the player's standing: it ticks itself off once they are there. If the step asks for more than the rank, it only shows how far along they are.
const TOOLS = 'https://starcitizen.tools/';
/** A wiki page, with the month of the version our text comes from. */
const wiki = (page, month, label = page.replace(/^Guide:/, '')) => ({ label: `Star Citizen Wiki: ${label}`, url: TOOLS + encodeURIComponent(page.replace(/ /g, '_')).replace(/%3A/g, ':'), note: `version from ${month}, CC BY-SA 4.0` });
const RSI = 'https://robertsspaceindustries.com/';
const PATCH_50 = { label: 'Official patch notes for 5.0', url: `${RSI}en/comm-link/Patch-Notes/21486-Star-Citizen-Alpha-50`, note: '18 December 2026' };
const QA_50 = { label: 'Official questions and answers about 5.0', url: `${RSI}en/comm-link/engineering/21483-Q-A-Alpha-50-New-Features-Content`, note: 'December 2026' };
const TEST_50 = { label: 'Official test server notes for 5.0', url: `${RSI}spectrum/community/SC/forum/190048/thread/all-waves-star-citizen-alpha-5-0-ptu-patch-notes`, note: '14 December 2026' };
const GAME_DATA = { label: 'Star Citizen Wiki game data', url: 'https://api.star-citizen.wiki' };
const UEX = { label: 'UEX prices', url: 'https://uexcorp.space' };
const step = (id, text, extra = {}) => ({ id, text, tips: [], ...extra });
/** The rank a step asks for, and where it starts in 5.0. The app takes the number from today's ranks if it has them. */
const rank = (who, name, need) => ({ need, unit: 'points', rank: { who, name } });
const [HUNTERS, RECCO, INTERSEC] = ['Bounty Hunters Guild', 'Recco Battaglia', 'InterSec Defense Solutions'];
const find = (q) => ({ screen: 'search', q });

// Warnings that stand with the step they are about, too.
const [SLAM, CAVE, DOORS] = ['The ground slam kills instantly up close.', 'The cave collapses 2 hours after opening and kills anyone inside.', 'When the hangar doors shut, every ship still inside is destroyed and every player still inside dies.'];

const BUILT_IN = [
  {
    id: 'first-steps', level: 'Starting out', kind: 'Basics', title: 'Learn the ropes',
    summary: 'From waking up in your room to your first jump to another place in space.', where: 'Your home city or station', crew: 'Solo',
    rewards: ['40,000 aUEC for the flight tutorial, going by the game data'], bring: [], warnings: ['The wiki guide is partly old. If a key does nothing, look it up in the game\'s own controls menu.'],
    steps: [
      step('tutorials', 'Do the three tutorial contracts: Your First Steps, Your First Outing and Your First Flight.', { tips: ['The How to Play Guide gives them, once each.', 'Got stuck in them before? Try again. Patch 5.0 repaired them.'], go: { screen: 'missions', q: 'tutorial' } }),
      step('interact', 'Get used to the one control everything uses: hold F, move the pointer onto a button, left-click.'),
      step('ship', 'Call up your ship at a fleet terminal. Choose Deliver the first time, Retrieve after that.', { tips: ['Note the hangar number it gives you, then take the lift to it.'] }),
      step('takeoff', 'Ask traffic control to open the hangar doors before you lift off.', { tips: ['Usual key: Left Alt and N. Or press F11, open Friends and hail the traffic control contact.', 'On a planet, follow the marked path out of the no-fly zone.'] }),
      step('fuel', 'Check your quantum fuel before a long trip.', { tips: ['Landed at a pad, refuel from Vehicle Maintenance Services on your mobiGlas.'], go: { screen: 'places', services: ['refuel'] } }),
      step('jump', 'Set a route on the map, switch your ship to travel mode, point at the marker and jump.', { tips: ['Usual keys: F2 for the map, hold B for travel mode (NAV), click the middle mouse button until your display says QT, then hold the left mouse button to jump.', 'Nothing solid may be in the way.', 'Since 5.0, keys that switch mode, such as quantum and scanning, act when you let go of them.'] }),
      step('claim', 'Know what a claim costs you: a lost ship comes back after a wait, but everything inside it is gone.', { tips: ['You can pay to shorten the wait. The page of each ship shows both.'] }),
    ],
    sources: [wiki('Guide:New Player Guide', 'June 2026'), wiki('Guide:Quantum Travel', 'September 2026'), PATCH_50, GAME_DATA],
  },
  {
    id: 'first-trade', level: 'Starting out', kind: 'Money', title: 'Make your first trade run',
    summary: 'Buy cargo in one place, sell it for more in another.', where: 'Any system', crew: 'Solo, or with an escort for big loads',
    rewards: ['Profit on every load'], bring: ['A ship with cargo space', 'Money you can afford to lose'], warnings: ['If the ship goes down, the cargo is gone. Loaded ships on busy routes draw pirates.'],
    steps: [
      step('route', 'Pick a run for your cargo space and your money.', { go: { screen: 'trade' } }),
      step('age', 'Check how old both prices are. A run with fresh prices beats a slightly richer one with old prices.', { tips: ['Prices move every few minutes, so treat the numbers as a guide.'] }),
      step('buy', 'Buy where stock is high.', { tips: ['Overstocked goods are cheapest. Start with a part load.'] }),
      step('sell', 'Sell where demand is still open, and have a second buyer in mind.', { tips: ['Look up the good in the helper to see everybody who buys it.'] }),
      step('safe', 'For bigger loads, take someone to man the guns or fly escort.'),
    ],
    sources: [wiki('Trading', 'September 2026'), UEX],
  },
  {
    id: 'first-mining', level: 'Starting out', kind: 'Mining', title: 'Mine your first load',
    summary: 'Find a rock worth breaking, crack it, and get the most for it.', where: 'Moons, belts and Lagrange points', crew: 'Solo',
    rewards: ['Ore to sell, refine or craft with'], kit: ['Pyro RYT Multi-Tool', 'OreBit Mining Attachment', 'CSP-68H Backpack'], bring: ['By hand: a multi-tool with the OreBit mining attachment and a big backpack', 'By ship: rent or buy one with a mining laser'], warnings: ['Too much laser power makes a rock explode.', 'Rented ships can\'t have parts swapped.', 'The wiki\'s mining guide was written for an old patch. The steps still hold, the keys may not.'],
    steps: [
      step('choose', 'Choose an ore and the area with the best share of it.', { tips: ['On Nyx I, new in 5.0, look on bare rock and in rock fields, away from trees and industrial sites.'], go: { screen: 'mining' } }),
      step('order', 'Mining by hand? Take Small Purchase Order: Hand Mined Materials from Shubin Interstellar and your first gems are already sold.', { optional: true, tips: ['Since 5.0 it completes again when you send the gems down the freight elevator.'], go: { screen: 'missions', q: 'small purchase order: hand mined' } }),
      step('scan', 'Scan for rocks by pinging the area.', { tips: ['Usual keys: V for scanning. To ping, hold Tab, then let go.', 'A stronger ping also makes you easier to spot.'] }),
      step('number', 'Type the number over the signal into the scanner lookup to see what it is before you fly there.', { head: 'Look up the number over the signal before you fly there', go: { screen: 'mining', tab: 'scanner' } }),
      step('crack', 'Bring the energy into the green zone and hold it there until the rock breaks.', { tips: ['If the bar in the red zone fills up, the rock explodes.', 'High resistance needs more power. High instability makes the energy jump around.'] }),
      step('collect', 'Switch to the extraction beam and pull in the pieces outlined in purple.', { tips: ['Never use a ship laser on the small gems you pick by hand. They blow up at once.'] }),
      step('refine', 'Decide: sell it raw or refine it.', { tips: ['A high-yield method gives back about 45% of the ore. The calculator compares both.'], go: { screen: 'mining', tab: 'refinery' } }),
    ],
    sources: [wiki('Guide:Mining', 'May 2026'), wiki('Refining', 'December 2026'), PATCH_50, GAME_DATA],
  },
  {
    id: 'first-salvage', level: 'Starting out', kind: 'Salvage', title: 'Strip your first wreck',
    summary: 'Turn dead ships into material you can sell.', where: 'Lagrange points, belts, or a wreck you buy the rights to', crew: 'Solo',
    rewards: ['Recycled material (RMC)', 'Construction materials', 'Ship parts, guns and leftover cargo'], kit: ['Cambio SRT', 'Cambio SRT Canister', 'MaxLift Tractor Beam'], bring: ['A salvage ship (Salvation, Fortune, Vulture or Hyun work solo), or a Cambio tool with canisters', 'A tractor beam to stack the boxes'], warnings: ['Some salvage jobs are illegal. The list of jobs marks them.'],
    steps: [
      step('where', 'Go where wrecks and debris are common, or take a salvage job that marks one for you.', { go: { screen: 'salvage' } }),
      step('loot', 'Take parts, guns and cargo off the wreck first.', { tips: ['Rest the mouse on them, or look straight at them, to see what they sell for.'] }),
      step('scrape', 'Switch to salvage mode (usually M) and scrape the hull.', { tips: ['Blue outline is plenty of material, yellow is some, red is nearly nothing.'] }),
      step('box', 'Move each full box off the filling station to your cargo grid, or scraping stops.'),
      step('break', 'With a ship that can, break up what is left for construction materials.'),
      step('sell', 'Sell RMC at trade offices or scrapyards and construction materials at admin offices.', { go: find('Recycled Material Composite') }),
    ],
    sources: [wiki('Guide:Salvaging', 'November 2026'), GAME_DATA],
  },
  {
    id: 'first-bounty', level: 'Starting out', kind: 'Combat', title: 'Become a bounty hunter',
    summary: 'Get licensed, then work up from very low-risk to extreme-risk targets.', where: 'Stanton, Pyro or Nyx', crew: 'Solo at first, a group at the top',
    rewards: ['Pay and points that grow with each license'], bring: ['A ship that can fight. Energy guns are worth fitting again since 5.0'], warnings: ['Since 5.0 ship guns and missiles hit about twice as hard. Small ships go down sooner, yours too, and very large ones take far longer.', 'Failing contracts costs you points.', 'Going by the game files you get only one try at each license test, so go in with a ship in good shape.', 'Extreme-risk targets fly very large ships with a heavy escort.'],
    steps: [
      step('permit', 'Pass the first license test: Tracker Training Permit Certification.', { tips: ['It opens very low-risk targets.', 'Taking a test costs money: 500 aUEC for this one, up to 25,000 for the last. Each pays more than it costs.'], go: { screen: 'missions', q: 'tracker training permit' } }),
      step('junior', 'Hunt very low-risk targets until you are a Junior Guild Member.', { ...rank(HUNTERS, 'Junior Guild Member', 1050), tips: ['In Stanton and Pyro each gives 500 points, so two are enough after the test. From the boards on Nyx I each gives only 50.', 'Since 5.0 the target is marked from the start again, so you can set a route to it.'], go: { screen: 'missions', q: 'very low-risk target' } }),
      step('beginner', 'Pass the second test: Tracker Beginner\'s Permit Certification.', { tips: ['It opens low-risk targets, which give 1,000 points in Stanton and Pyro.'], go: { screen: 'missions', q: 'tracker beginner' } }),
      step('member', 'Get to Guild Member.', { ...rank(HUNTERS, 'Guild Member', 2100), tips: ['One or two low-risk targets are enough.'], go: { screen: 'reputation', q: HUNTERS } }),
      step('license', 'Pass the third test: Tracker License Certification.', { tips: ['It opens moderate-risk targets, which give 2,000 points in Stanton and Pyro.'], go: { screen: 'missions', q: 'tracker license certification' } }),
      step('climb', 'Go on the same way: at each new rank take the next test, then hunt the next kind of target.', { tips: [
        'Senior Guild Member: Journeyman license, high-risk targets.', 'Veteran Guild Member: Advanced license, very high-risk targets.', 'Guild Steward: Master license, extreme-risk targets.',
        'Going by the 5.0 game files these three ranks take about 8, 9 and 10 bounties in Stanton or Pyro.', 'This guild also has contracts in the Guild Halls on Nyx I. Those raise your Mercenary Guild rank too.',
      ], go: { screen: 'progress', tab: 'ranks' } }),
    ],
    sources: [wiki('Bounty hunting', 'October 2026'), wiki('Extreme-Risk Targets (ERT)', 'September 2026'), PATCH_50, GAME_DATA],
  },
  {
    id: 'first-craft', level: 'Starting out', kind: 'Crafting', title: 'Craft your first item',
    summary: 'Everyone starts with a few blueprints. Use one, then go after better ones.', where: 'Anywhere with a fabricator', crew: 'Solo',
    rewards: ['Gear you make yourself'], kit: ['RediMake Item Fabricator'], bring: ['An item fabricator (refinery deck shops sell them)', 'Small amounts of refined material'], warnings: [],
    steps: [
      step('pick', 'Choose a blueprint you already have: the S-38 pistol, the P4-AR rifle, their magazines, or the Field Recon Suit.', { go: { screen: 'blueprints', owned: 'default' } }),
      step('materials', 'Get the materials. These need only a few hundredths of an SCU each.', { tips: ['Each blueprint lists what it needs. Click a material to see where to buy or mine it.', 'Since 5.0, People\'s Service Stations sell refined materials.'] }),
      step('craft', 'Make it at the fabricator.', { tips: ['Since 5.0 you can move a fabricator with a tractor beam.'] }),
      step('unlock', 'Pick a blueprint you want and see which jobs can give it.', { tips: ['A blueprint you earn is yours for good.'], go: { screen: 'blueprints' } }),
    ],
    sources: [wiki('Blueprint', 'October 2026'), wiki('Crafting', 'March 2026'), wiki('Refinery Deck', 'November 2026'), PATCH_50, GAME_DATA],
  },
  {
    id: 'nyx-contracts', level: 'Starting out', kind: 'Contracts', title: 'Take your first job on Nyx I',
    summary: 'Nyx I came with 5.0. The boards in its hubs are full of work, and one job raises two ranks at once.', where: 'Nyx I, the first planet of Nyx', crew: 'Solo',
    rewards: ['Pay, points for your rank and sometimes a blueprint. The board shows them before you accept'], kit: ['Pyro RYT Multi-Tool', 'TruHold Tractor Beam Attachment'], bring: ['A ship with room for a few boxes', 'A tractor beam', 'A gun and armor', 'A ground vehicle, if you go to hostile places'],
    warnings: ['Nyx I has no law. Only the hubs have guards and a safe zone.', 'Hostile places shoot at ships from the ground. Land well away and drive in.', 'You can\'t refuel, repair or set your respawn on the planet.'],
    steps: [
      step('home', 'Set your home at People\'s Service Station Delta, at NYX1 L1, and fill up there.', { tips: ['It has every service. The medical rooms on the planet only treat you.'] }),
      step('hub', 'Find a hub with a Guild Hall on the Starmap, set a route and land there.'),
      step('guild', 'Inside, go to the screens of the guild whose work you like.', { tips: [
        'Interstellar Transport Guild: Covalex Shipping, FTL Courier, Ling Family Hauling, Red Wind Linehaul.',
        'Mercenary Guild: Bounty Hunters Guild, Eckhart Security, Hockrow Agency, Northrock Service Group.',
        'United Resource Workers: Adagio Holdings, Cornerstone Developments, Shubin Interstellar.',
        'The game files also have screens for a fourth guild, the Academy of Science, with Rayari. The official answers name only these three.',
      ] }),
      step('take', 'Under Local, take a contract that needs no rank.', { tips: ['Two easy ones: Return Missing Box from Red Wind Linehaul, and Quick Antenna Fuse Change from Cornerstone Developments.', 'Contracts above your guild rank stay locked.', 'What is on offer differs from hub to hub.'], go: { screen: 'missions', q: 'return missing box' } }),
      step('personal', 'Look at the hub\'s notice board as well. Its Personal Contracts are odd jobs for the people there.', { optional: true, tips: ['Going by the game files they give no points.'] }),
      step('watch', 'Keep an eye on the objectives. Some contracts change halfway.', { tips: ['Blow up a supply depot, for example, and enemies come for you as you leave.'] }),
      step('hand', 'Can\'t finish? Hand in what you have. If a contract can be done in parts, you get points for your share.'),
      step('ranks', 'Check both ranks in the Rep app: the guild\'s and the faction\'s.', { tips: ['A guild makes you Jr. Contractor at 650 points and Contractor at 1,550. For most factions it is 350 and 750.'], go: { screen: 'progress', tab: 'ranks' } }),
    ],
    sources: [PATCH_50, QA_50, wiki('Nyx I', 'December 2026')],
  },
  {
    id: 'wikelo', level: 'Getting ahead', kind: 'Trades', title: 'Get in with Wikelo',
    summary: 'A Banu trader who swaps rare finds for gear and special ships you can\'t buy.', where: 'His stations: Dasi (Hurston), Selo (Crusader), Kinga (microTech)', crew: 'Solo',
    rewards: ['Special editions of armor, guns and ships'], bring: [], warnings: ['You take his trades in person and hand things in at the freight elevator there.'],
    steps: [
      step('arrive', 'Do his first job, Wikelo Arrive to System: 1 Vestal Water and 3 Tundra Kopion Horns.', { tips: ['All his other trades stay locked until this is done.', 'The horns come from Tundra Kopions on microTech, which appear there again since 5.0.', 'Since 5.0 this job shows in your contracts app again.'], go: { screen: 'progress', tab: 'trade', id: '028d7a46-bd97-4e32-a5bf-0b1775f05e1c' } }),
      step('favor', 'Learn how to earn Wikelo Favors, his own currency. Most big trades need them.', { tips: ['One Favor costs 50 Carinite, 50 MG Scrip, 50 Council Scrip or 12 Irradiated Valakkar Pearls (Grade AA).'], go: { screen: 'reputation', tab: 'wikelo' } }),
      step('choose', 'Choose what you want from him and track it as a goal.', { tips: ['New in 5.0: his own Tiburon, Pitbull, Ironclad, Ironclad Assault and Starlite. They cost no Favors. He gives you a blueprint, and you craft the Metamaterial Tests he wants.'], go: { screen: 'reputation', tab: 'wikelo' } }),
      step('rank', 'Raise your standing with trades that give points.', { tips: ['Ranks: New Customer, Very Good Customer at 340, Very Best Customer at 999.', 'Going by the game files only two trades ask for a rank: his L-21 Wolf wants 340 and his Idris-P wants 999.'] }),
      step('collect', 'Pick up your reward from the local inventory of the station where you handed in.'),
    ],
    sources: [wiki('Wikelo', 'December 2026'), PATCH_50, GAME_DATA],
  },
  {
    id: 'pelican', level: 'Getting ahead', kind: 'Ships', title: 'Earn the MISC Pelican',
    summary: 'A small one-seat truck, new in 5.0. Reach three ranks, then bring a mechanic his stolen tools.', where: 'Guild Halls on Nyx I, then Levski', crew: 'Solo',
    rewards: ['MISC Pelican, with a bed for 2 SCU'], kit: ['MedPen (Hemozal)', 'ParaMed Medical Device'], bring: ['A ship with room for a few boxes', 'For the last job: guns, armor and healing'],
    warnings: ['Going by the game files you get one try. Drop or fail the last contract and it doesn\'t come back.', 'The last contract pays no money and no points, only the truck.', 'No source says where the tools are or who guards them.', 'The points and the number of jobs come from the 5.0 game files. A later patch can change them.'],
    steps: [
      step('hockrow', 'Get to Veteran Contractor with Hockrow Agency.', { ...rank('Hockrow Agency', 'Veteran Contractor', 4800), tips: ['Its contracts are on the Mercenary Guild\'s screens and raise both ranks, so the next step fills up along the way.', '25 contracts are enough for both: 11 of Stolen Item Recovery, 11 of Retrieve Ransomed Goods, then 3 of Shadow Server Virus Upload.'], go: { screen: 'reputation', q: 'Hockrow Agency' } }),
      step('mercenary', 'Get to Head Contractor with the Mercenary Guild.', { ...rank('Mercenary Guild', 'Head Contractor', 5050), go: { screen: 'reputation', q: 'Mercenary Guild' } }),
      step('transport', 'Get to Head Contractor with the Interstellar Transport Guild.', { ...rank('Interstellar Transport Guild', 'Head Contractor', 5050), tips: ['In a small ship: 11 of Return Missing Box, then 17 of Lost Shipment Recovery, both from Red Wind Linehaul. Take the Regional ones. They give more than the Local ones.', 'In a big cargo ship: 13 of Large Supply Delivery to Planet, then 10 of Large Multi-Pickup Construction Run, both from Covalex Shipping.'], go: { screen: 'reputation', q: 'Interstellar Transport Guild' } }),
      step('take', 'Take Tools Stolen from Teach\'s from Hockrow Agency at a Guild Hall.', { tips: ['Look under Intra-System on the Mercenary Guild\'s screens. It isn\'t in your mobiGlas, and you can\'t share it.', 'The patch notes call it Deliver tool set to Levski.'], go: { screen: 'missions', q: 'tools stolen' } }),
      step('tools', 'Go to the marked place and get the tool set.', { tips: ['One player guide says to expect enemies, and that the set takes both hands. Clear the place first.'] }),
      step('locker', 'Put it in the delivery locker at Teach\'s Ship Shop in Levski.'),
      step('collect', 'Pick up your Pelican.', { tips: ['One player guide (citizen-starter-guide.com, 22 December 2026) says it goes to your home location, not to Levski. The patch notes don\'t say.'] }),
    ],
    sources: [PATCH_50, TEST_50, wiki('PELICAN', 'December 2026', 'Pelican'), wiki('Teach\'s Ship Shop', 'October 2026')],
  },
  {
    id: 'align-mine', level: 'Getting ahead', kind: 'Mining', title: 'Fire the orbital laser (Align & Mine)',
    summary: 'Point a giant laser at a sealed cave, then mine the rare gems inside before it collapses.', where: 'Attritus and Lamina on Daymar, Ruptura and Vivere on Aberdeen', crew: 'Small group',
    rewards: ['Carinite and Carinite (Pure)', 'Saldynium, Jaclium, Aphorite, Dolivine, Hadanite, Janalite'], gives: ['Carinite', 'Saldynium (Ore)', 'Jaclium (Ore)'], kit: ['Pyro RYT Multi-Tool', 'OreBit Mining Attachment', 'CSP-68H Backpack'], bring: ['Guns and ammo for young Valakkar and rivals', 'Mining tool and a big backpack'], warnings: [CAVE, 'Other players may be after the same cave.'],
    steps: [
      step('card', 'At an alignment facility, print a security keycard from the red printer.', { tips: ['A blue maintenance card comes first: it opens the garage with the red printer.', 'Each site has three facilities. This step and the next two are done at each one.'], go: { screen: 'places', q: 'paf' } }),
      step('blades', 'Collect three Alignment Blades and put them in one at a time. Let the dish stop turning before the next.', { tips: ['Young Valakkar show up each time.'] }),
      step('battery', 'Take the GP-XP battery from the garage.', { need: 3, unit: 'batteries' }),
      step('platform', 'At the laser platform, fit all three batteries, press the priming button and print the Laser Activation Keycard.', { head: 'Prime the laser and print the activation keycard', go: { screen: 'places', q: 'olp' } }),
      step('fire', 'Take the keycard to the activation bunker, insert it and press the button.'),
      step('mine', 'When the firing stops, go in and mine.', { warnings: [CAVE], tips: ['Wikelo gives a Favor for 50 Carinite.'], go: find('Carinite') }),
    ],
    sources: [wiki('Align & Mine', 'August 2026')],
  },
  {
    id: 'rock-breaker', level: 'Getting ahead', kind: 'Mining', title: 'Crack an asteroid (Operation Rock Breaker)',
    summary: 'Buy your way onto a dead breaker station, restart it, and mine the core it opens.', where: 'QV Breaker Stations, Nyx', crew: 'Group',
    rewards: ['Access to the asteroid\'s rich core', 'A blueprint: the R97 "Kismet" or "Righteous" Shotgun, or Monde armor in Delta or Hemlock Camo'], kit: ['Pyro RYT Multi-Tool', 'OreBit Mining Attachment', 'MedPen (Hemozal)'], bring: ['Guns, ammo and healing for a fight on foot', 'Mining gear'], warnings: ['The wiki page is short, so the steps inside the station are not spelled out here.'],
    steps: [
      step('rights', 'Buy mining rights from Shubin Interstellar: 175,000 aUEC shared, or 850,000 aUEC for a station to yourself.', { tips: ['Shared is cheaper, but others can be there and fight you for it.', 'Shubin sells shared rights from Jr. Contractor and a station to yourself from Contractor.'], go: { screen: 'missions', q: 'breaker station mining rights' } }),
      step('fight', 'Fight through the guards and creatures inside.', { go: { screen: 'places', q: 'qv breaker station' } }),
      step('restart', 'Solve the puzzles and get past the hazards to restart the station.'),
      step('mine', 'Mine the core once the asteroid is open.'),
    ],
    sources: [wiki('Operation Rock Breaker', 'April 2026'), GAME_DATA],
  },
  {
    id: 'onyx', level: 'Getting ahead', kind: 'Story', title: 'Uncover the Onyx Facility',
    summary: 'An abandoned underground lab with a dangerous power core and a story to dig up.', where: 'The moons of Stanton. The first contract leads you there', crew: 'Solo or small group',
    rewards: ['The first three of eight chapters of the Jorrit Dossier for Hockrow Agency', '5 ASD Secure Drives for Wikelo after chapter three'], kit: ['MedPen (Hemozal)', 'ParaMed Medical Device'], bring: ['Guns for the escaped Kopions on the lower research levels', 'Healing'], warnings: ['The power core sends out radiation every 30 seconds.'],
    steps: [
      step('contract', 'Take Onyx Personnel Files from Hockrow Agency. Each chapter opens the next.', { tips: ['There is no quantum marker the first time. Jump to something close by and fly the last part yourself.', 'Bring a ship that fits a large hangar. There is no other size.'], go: { screen: 'missions', q: 'onyx personnel files' } }),
      step('lobby', 'From the lobby, left of the broken elevator is Engineering and right is Research. Three top-grade med beds are behind it.', { tips: ['Since 5.0 the passcode for maintenance access works. Before, it showed as 0000 and the room stayed shut.'], go: { screen: 'places', q: 'onyx facility' } }),
      step('engineering', 'In Engineering, time your moves between the power core\'s pulses.'),
      step('research', 'In Research, reach the lower labs. The way out is the lift at the very bottom.', { tips: ['Two levels are sealed, so you drop down open shafts to get between floors.'] }),
    ],
    sources: [wiki('Onyx Facility (ASD)', 'September 2026', 'Onyx Facility'), PATCH_50, GAME_DATA],
  },
  {
    id: 'exec-hangar', level: 'Endgame', kind: 'Loot', title: 'Win a ship from an Executive Hangar',
    summary: 'Collect seven circuit boards (compboards) from the contested zones, places in Pyro where players fight each other. Then trade them in while the hangar is powered up.', where: 'Pyro: Checkmate, Orbituary, Ruin Station, then PYAM-EXHANG-0-1', crew: 'Group. Other players will fight you',
    rewards: ['One of nine ships: F7A Hornet Mk II, F8C, Corsair, Cutlass Black, Syulen or Meteor in Executive trim, a Wikelo special of the Guardian MX or the Scorpius, or the Origin M80, new in 5.0', 'Rare guns and top-grade ship parts'], gives: ['DCHS-0'], kit: ['Fuse', 'Pyro RYT Multi-Tool', 'TruHold Tractor Beam Attachment', 'MedPen (Hemozal)'], bring: ['Combat gear you can lose', 'Fuses', 'A tractor beam', 'A cargo ship for the extra loot'], warnings: ['Everyone there can attack you, and you them.', DOORS],
    clock: true,
    steps: [
      step('fuses', 'Stock up on fuses. Many doors need one.', { tips: ['They sit in red sparking boxes on the walls, some outposts sell them, and salvage ships can make them.', 'If Insert Fuse doesn\'t show, place it with the tractor beam.', 'The door stays open for under a minute. Shut it behind you.', 'Since 5.0 the fuse box near Contested Access 02 at Checkmate holds a fuse again, the one for the first powered door on that way in.'] }),
      step('red', 'Get red keycards at PYAM-SUPVISR-3-4 or 3-5, near PYR3 L4 and L5.', { tips: ['Find them by moving the map. Search doesn\'t list them.', 'The way up is over boxes and through a gap in the ceiling.', 'A red card printer needs 30 minutes between cards. By the maps, a blue one and those at Ruin Station need 15.', 'Since 5.0 you can\'t attach cards to your suit. Leave room for them in your backpack.'] }),
      step('blue', 'Get blue keycards. Checkmate is easiest: four printers behind two fuse doors.', { tips: ['Orbituary has two more behind a red door.'] }),
      step('b1', 'Board 1, Checkmate: one fuse, one red card.', { tips: ['Since 5.0 the private clinic rooms at Checkmate have a gear store and an item bank.'] }),
      step('b23', 'Boards 2 and 3, Checkmate hangar: fuse, red card, blue card. Or two fuses and two blue cards.'),
      step('b4', 'Board 4, Orbituary: fuse, red card, fuse.'),
      step('b7', 'Board 7, Orbituary hangar: fuse, red card, fuse, two blue cards.'),
      step('ruin', 'At Ruin Station, get the Crypt card in the Ghost Arena (one fuse), then wait for the Vault.', { tips: ['The Vault opens for 1 minute, then stays shut for 20. Blue lights come on 30 seconds before.'] }),
      step('b56', 'Boards 5 and 6, Ruin Vault: 6 is in the second room, above the entry floor. 5 is behind the Crypt door.'),
      step('go', 'Fly to PYAM-EXHANG-0-1, close to the star, while the hangar is open. Only one of its three bases is live at a time.', { tips: ['Use the clock on this page to time it.'], go: { screen: 'places', q: 'pyam-exhang' } }),
      step('insert', 'With at least one green light and no red, put all seven boards in the slots along the pipes.', { warnings: [DOORS], head: 'Put all seven boards in the slots along the pipes', tips: ['That door then stays open for 30 minutes.'] }),
      step('claim', 'Claim the ship, call it up at the terminal, load the loot and leave.', { warnings: [DOORS], tips: ['Only one player gets the ship.', 'Players report that the M80 always comes as a stealth build. The patch notes don\'t say, but the only special M80 in the game files is a stealth one, the Wikelo Sneak Special.', 'The wiki has the Scorpius as a War Special. The game files only know it as a Sneak Special.', 'The hangar door closes 10 minutes after you call up the ship and won\'t open again.'] }),
    ],
    sources: [wiki('Guide:Executive Hangars', 'November 2026'), wiki('PYAM-EXHANG-0-1', 'September 2026'), PATCH_50],
  },
  {
    id: 'worm', level: 'Endgame', kind: 'Boss', title: 'Kill the worm (Apex Valakkar)',
    summary: 'Steal a specimen card, use it to take an egg, and lure the giant worm out of the storm.', where: 'Pyro IV, then the Lazarus Complex on Pyro I', crew: 'Group. Someone has to keep the small worms off you',
    rewards: ['6 Irradiated Valakkar Fangs (Apex)', 'Irradiated Valakkar Pearls', 'Trades with Wikelo: ATLS IKTI, ATLS GEO IKTI, RAFT and more'], gives: ['Irradiated Valakkar Fang (Apex)', 'Irradiated Valakkar Pearl'],
    pack: 'kit-worm', bring: ['Stirling Exploration Suit and helmet, for the radiation. Armor shops at the gateway stations sell both', 'Multi-tool with tractor beam and OreBit mining attachments', 'Heavy armor and a heavy backpack', 'MedPens and DeconPens', 'Far more ammo than you think'],
    warnings: ['This is pieced together from three player guides. None says it was checked in 5.0, and they disagree in places, so expect surprises.', SLAM],
    steps: [
      step('data', 'Pyro IV: go to one of the ten Farro Data Centers. Four turrets guard each one.', { tips: ['Stay behind cover or clear the turrets. One guide lands on the roof instead.', 'Since 5.0 ship guns hit about twice as hard and ground turrets stayed as they were, so clearing them from a ship should be easier.'], go: { screen: 'places', q: 'farro data center' } }),
      step('maint', 'If you have a Maintenance Access card, choose where to spend it: the maintenance room here (a Stirling suit and the Data Processing Access card), or the rear garage at the Lazarus Complex.', { optional: true, tips: ['The cards turn up in small aid shelters, about one every 2 hours.', 'The Lazarus garage holds the battery for a radiation-proof ATLS IKTI RAD to fight in. You need a MaxLift tractor beam and a second person, and you do it before you release the egg.', 'Without one, go through the lab-coat doors: scan someone in a lab coat. The safe\'s code is on a computer nearby.'] }),
      step('card', 'On the second floor, in Data Processing, read the 5-digit code off the computer by the balcony and enter it at the printer on pillar 01.', { head: 'Get the code in Data Processing and print the card', tips: ['Guards come in waves while it prints. Halfway it stops until someone presses Continue.', 'Leave with the Specimen Cache Access card through the door farthest from the balcony.'] }),
      step('shuttle', 'Pyro I: land at a Lazarus Transport Hub (Phoenix I to III or Tithonus I to III) and take the shuttle to the Lazarus Complex.', { head: 'Land at a Lazarus Transport Hub and take the shuttle', tips: ['Don\'t fly into the storm.'], go: { screen: 'places', q: 'lazarus transport hub' } }),
      step('respawn', 'Set your respawn at an infirmary on the outside of the complex.', { tips: ['The beds in the main medical bay don\'t set it.'] }),
      step('suit', 'Put on the Stirling suit and helmet, then go down to the Specimen Cache on the lowest floor.', { head: 'Put on the suit and go down to the Specimen Cache', tips: ['Since 5.0 environment suits fit in a medium combat backpack, so you can wear armor until here.', 'No suit? One guide finds one in the medical room on the second level. The door code is the atomic numbers of the two highlighted elements, in one order or the other.'] }),
      step('egg', 'Use the card on the egg container and hold off the guards. Press Continue when asked.'),
      step('carry', 'Carry the egg by hand to the foot of the Calling Tower, on the shuttle side.', { tips: ['Never move it with a tractor beam.', 'Since 5.0 an egg goes bad after an hour. Before, it took only minutes.'] }),
      step('fight', 'Shoot the green glowing spots, or into the open mouth.', { warnings: [SLAM], tips: ['Keep your distance. One guide says 150 to 750 m.', 'One guide warns of lightning each time it loses about a fifth of its health.', 'Give someone the job of killing smaller Valakkar, Kopions and guards.'] }),
      step('loot', 'Pull the six fangs from the mouth with a tractor beam and cut out the pearls with the OreBit.', { head: 'Pull the six fangs and cut out the pearls', tips: ['Keep each kind in its own box, then send them out by freight elevator.'], go: find('Irradiated Valakkar') }),
      step('trade', 'Trade fangs and pearls with Wikelo.', { go: { screen: 'reputation', tab: 'wikelo', q: 'valakkar' } }),
    ],
    sources: [
      { label: 'Salt\'s Command: Pyro Storm Breaker', url: 'https://saltscommand.com/pyro-storm-breaker.html', note: 'written for patch 4.2' },
      { label: 'SC Quick Guides: Lazarus', url: 'https://scquickguides.com/guides/activities/lazarus/', note: 'no date given' },
      { label: 'scanz.space: Storm Breaker', url: 'https://scanz.space/news/guides/complete-guide-to-storm-breaker-apex-valakkar', note: 'September 2026' },
      PATCH_50, UEX,
    ],
  },
  {
    id: 'strike-group', level: 'Endgame', kind: 'Combat', title: 'Fly in a Tactical Strike Group',
    summary: 'A squadron-size rescue of a People\'s Alliance pilot from a station everyone thought was empty.', where: 'Nyx, a QV Extraction station', crew: '7 or more ships of different sizes',
    rewards: ['300 points with InterSec Defense Solutions', 'Two blueprints: one for gear such as a Novian crossbow, one for ship parts such as an Omnisky cannon', 'About 2.9 million aUEC for the whole group, worked out from the job\'s time and difficulty'], bring: ['Energy weapons and ballistic weapons across the group', 'Troops and a way to land them'], warnings: ['Since 5.0 very large ships take far longer to bring down, and small ones go down sooner.', 'It fails if the Tranquility or the pilot\'s ship is destroyed.', 'The phases come from the official notes for 4.8 and the objectives in the 5.0 game files.', 'The game data estimates over 5 hours.'],
    steps: [
      step('group', 'Gather at least seven ships of different sizes, with both kinds of weapons and people to go aboard.', { head: 'Gather at least seven ships of different sizes' }),
      step('accept', 'Take Tactical Strike Group Needed from InterSec Defense Solutions.', { tips: ['Going by the game files you need the rank Sr. Contractor with InterSec, and its first bounty, New Defense Contract, done.'], go: { screen: 'missions', q: 'tactical strike group' } }),
      step('escort', 'Phase 1: escort the Idris Tranquility into position and defend it.', { tips: ['It refuels, rearms and repairs every ship that fits in its hangar.'] }),
      step('relays', 'Phase 2: destroy the power relays along the arms of the station.', { tips: ['From here on the steps give the story away.', 'Energy weapons do nothing to the relays. Use ballistic ones.'] }),
      step('cooling', 'Phase 3: fly small ships into the arms and destroy the cooling units.', { tips: ['Energy weapons work on these.', 'Distortion damage builds up while you are inside, so be quick.'] }),
      step('core', 'Phase 4: destroy the core while the big ships defend the Tranquility.', { tips: ['Distortion and radiation get far worse in the core chamber.'] }),
      step('rescue', 'Phase 5: go aboard on foot, find the security terminal and free the pilot, Gabe Windell.', { tips: ['The terminal controls the hangar doors.'] }),
      step('gabe', 'Phase 6: escort his ship until it is clear of the fight.'),
    ],
    sources: [wiki('Tactical Strike Group', 'November 2026'), wiki('Star Citizen Alpha 4.8.0', 'December 2026', 'patch notes for 4.8'), PATCH_50, GAME_DATA],
  },
  {
    id: 'sights', level: 'Any time', kind: 'Exploring', title: 'See the big sights',
    summary: 'The places people fly out of their way for.', where: 'Stanton, Pyro and Nyx', crew: 'Solo',
    rewards: ['The view'], kit: ['OxyPen', 'Pembroke Exploration Suit', 'Pembroke Helmet', 'Novikov Exploration Suit', 'Novikov Helmet', 'Stirling Exploration Suit', 'Stirling Exploration Helmet'], bring: ['Food, drink and OxyPens', 'An undersuit and helmet', 'A Pembroke suit for hot places, a Novikov for cold, a Stirling for radiation'], warnings: ['Pyro and Nyx have little or no law. Go armed.'],
    steps: [
      step('orison', 'Orison, Crusader: the floating city. Ride a Discovery Tours shuttle to see the Stormwals.'),
      step('discovery', 'Crusader Discovery Center, Orison: watch Hercules ships come off the line at Providence platform.'),
      step('area18', 'Area 18, ArcCorp: the floating gear sculpture, on a planet that is all city.'),
      step('lorville', 'Lorville, Hurston: the 2.5 km tall headquarters and its memorial hall of ship guns.'),
      step('babbage', 'New Babbage, microTech: the Factory Line store, with the very first mobiGlas on show.'),
      step('wala', 'Wala, a moon of ArcCorp: fields of blue-green crystal. There is no air.'),
      step('flyssa', 'The Javelin wreck on Daymar: UEES Flyssa, down since 2862. It has no marker.'),
      step('henge', 'Benny Henge, in the rings of Yela: an old secret with no marker. You have to work out where it is.'),
      step('jump', 'The nebula around the Stanton to Pyro jump point.'),
      step('pyro1', 'Pyro I: a storm that never ends, seen from orbit over the north.', { tips: ['The surface is over 300 °C and the air is poison.'] }),
      step('arches', 'Pyro IV: giant stone arches around Fallow Field, and the crater that knocked the planet off its orbit.', { head: 'Pyro IV: the giant stone arches around Fallow Field' }),
      step('adir', 'Adir, a moon of Pyro V: a huge black crack near Prophet\'s Peak.'),
      step('fairo', 'Fairo, a moon of Pyro V: a blood-red ocean around the equator.'),
      step('glaciem', 'Glaciem Ring, Nyx: ice and dust that glitters as you fly through.'),
      step('nyx1', 'Nyx I, new in 5.0: plains, forests, foggy swamps, beaches, deserts and a wide band of ice.', { tips: ['Kopions, Maroks and Quasi Grazers live all over it.'] }),
      step('levski', 'Levski, Nyx: the memorial to Anthony Tanaka, where the city\'s revolt began.'),
    ],
    sources: [wiki('Sightseeing and Travel Guide', 'June 2026'), PATCH_50],
  },
  // Above each goal from here on: how sure it is, and what comes from where. "Files" are the 5.0 game files (contracts, blueprints, reputation, texts).

  // 1. SIEGE OF ORISON. Very sure of the start, the order, the rewards. Platforms two and three come only from the game's objectives and radio lines.
  // - https://starcitizen.tools/Siege_of_Orison (15 October 2026): start, shuttle, first platform, fuse boxes, medical room.
  // - https://starcitizen.tools/Star_Citizen_Alpha_4.10.0 (official 4.10 notes): closed instance, up to four, checkpoints, rewards, Vendetta and backpack.
  // - https://beacon-mag.com/en/forum/star-citizen-activites/activite-star-citizen-siege-orison/ (1 November 2026, for 4.10): crew, time, kit, can be replayed.
  // - 5.0 notes, "Siege of Orison V2": Mendo Ren, airlock and shuttle fixes.
  // - Files: SOO2 and SOO2_Intro (CrimeStat 0-2, 180 minutes, pool BP_MISSIONREWARD_SuperHeavy), texts SOO2_MainObjective_*, items "Solanki Inverter Code" and "Hartmoore Inverter Code",
  //   radio lines PU_DUBUISSON_NOR_F_MC_* and PU_IKTICAPTAIN_* (codes on the bosses, weapons cache, anti-air weapons, snipers, kopions). Their keys end in ",P", but the wiki quotes four of them, nearly word for word, from the live mission.
  // - Repeating it: the 4.10 notes say the contract starts by itself every time you arrive, Beacon says it can be replayed at will. The files don't settle it: the contract shuts out players who hold its own mark.
  {
    id: 'siege-orison', level: 'Endgame', kind: 'Combat', title: 'Free Orison (Siege of Orison)',
    summary: 'Take three floating platforms back from the Nine Tails, in a private copy of the place that only your party can enter.', where: 'Orison, Crusader. It starts on the roof of the Crusader Industries Showroom', crew: '2 to 4. Four is best and also the most that fit',
    rewards: ['One blueprint of the super heavy set each time: BUL-H4 Armor, BUL-H4 Helmet or H4-PBF Ammo Carrier', 'Pay and a weapon skin', 'More loot in containers on the way'], kit: ['MedPen (Hemozal)', 'ParaMed Medical Device', 'MK-4 Frag Grenade'], bring: ['Medium or heavy armor', 'One gun for long range, one for close up', 'Lots of ammo and grenades', 'MedPens, and a healing tool for whoever plays the medic'],
    warnings: ['Plan enough time. A player guide says 45 to 90 minutes, the game files say 3 hours.', 'It is all on foot and in the open. Expect snipers and trained kopions, and mind the edge.', 'You can\'t take it with a CrimeStat over 2.', 'If all of you go down at once, it starts over, one guide says.', 'The wiki describes only the first platform. The steps after that come from the objectives and radio lines in the 5.0 game files.'],
    steps: [
      step('party', 'Get your party together first. Only its members get into your copy.', { tips: ['Agree on someone who heals the others.'] }),
      step('roof', 'In Orison, take the shuttle at Inspiration Station, on the roof of the Crusader Industries Showroom.', { head: 'Take the shuttle on the roof of the Crusader showroom', tips: ['Orison Platforms Under Attack from Northrock Service Group shows you the way. You can skip it.'], go: { screen: 'missions', q: 'orison platforms' } }),
      step('brief', 'Take the elevator to the shuttle platform and listen to the briefing.', { tips: ['The real contract, Retake Platforms From Nine Tails, starts by itself when you get there.'], go: { screen: 'missions', q: 'retake platforms' } }),
      step('land', 'Solanki Platform: clear the mortars first, then the barricades.', { tips: ['One enemy there wears heavy armor and takes far more hits than the rest.', 'If you die, you wake up in a medical bed at the last checkpoint. It is free and there is no limit.'] }),
      step('nodes', 'Reset the security nodes to unlock the elevator. Two on the lower part, two more after it.', { tips: ['The wiki calls them fuse boxes.', 'Halfway is a medical room with four beds and red boxes full of supplies.', 'One of the last two stands behind a tall fence. A catwalk leads over it.'] }),
      step('kettle', 'On the roof, eliminate Remy Kettle. Take the inverter code from his body and switch off the Solanki inverter.', { tips: ['There is no way to switch it off without the code. The other two inverters work the same way.', 'A shuttle nearby takes you to the next platform.'] }),
      step('ironclad', 'Hartmoore Platform: fight your way to the Nine Tails\' Ironclad and eliminate the elite there.', { head: 'Fight your way to the Ironclad and eliminate the elite there', tips: ['Search the elite too. That code opens a weapons cache nearby.', 'Captain Reynolds of Crusader Security is pinned down here with an ATLS team. You may use the ATLS suits, but only on this platform.'] }),
      step('kelvin', 'Reset the nodes, survive the ambush, then draw out Art Kelvin on the roof. Use his code on the Hartmoore inverter.', { tips: ['Dropships and air support come first. There should be anti-air weapons stored nearby.'] }),
      step('barge', 'Take the shuttle to the Admin Center, clear the docking collar and find the way into the Command Center.', { head: 'Take the shuttle to the Admin Center and get inside', tips: ['The door to Mendo Ren needs a key.', 'Empty the containers before the last fight.'] }),
      step('ren', 'Eliminate Mendo Ren, take the last code and switch off the last inverter.', { tips: ['He leaves and comes back during the fight. Before 5.0 he could stay dead halfway and block the ending.', 'A ship then takes you back to the shuttle platform.'] }),
      step('again', 'Do it again for the parts you still miss.', { optional: true, tips: ['The contract starts by itself when you arrive. One guide says you can repeat it as often as you like.', 'The set is made for the Vendetta HMG. The ammo carrier holds nothing but its magazines, and a friend can load new ones into it.', 'Wikelo trades the set in snow camo, and a matching look for the gun.'], go: find('BUL-H4') }),
    ],
    sources: [wiki('Siege of Orison', 'October 2026'), wiki('Star Citizen Alpha 4.10.0', 'September 2026', 'patch notes for 4.10'), { label: 'Beacon Magazine: Siege of Orison guide', url: 'https://beacon-mag.com/en/forum/star-citizen-activites/activite-star-citizen-siege-orison/', note: 'for 4.10, 1 November 2026' }, PATCH_50, GAME_DATA],
  },

  // 2. RECCO'S THREE SHIPS. Very sure: wiki, official notes and files say the same. One conflict: test server notes for 4.10 let the stories open without a rank, the 5.0 files ask for one.
  // - https://starcitizen.tools/Recco_Battaglia (22 December 2026): the three ships, their contracts and ranks, changed parts.
  // - https://starcitizen.tools/Star_Citizen_Alpha_4.9.0 (official): ships are delivered to your home location. .../Star_Citizen_Alpha_4.10.0 (official): she is in Levski in person, three stories.
  // - 5.0 notes: "Battaglia's opening contract now appears, Battaglia will talk to the player to progress".
  // - Files: BattagliaStory1-3 (800 rep each), Battaglia_ScanMineRocks_* (200 to 600 rep), _Golem, _Prosp, _MoleyBoy (once, no sharing, 800 rep, one ship each), ranks 0 / 2,400 / 6,000 / 10,800 / 30,000 / 69,600.
  // - Sums: 11,600 after the Golem job, 18,400 to go = 31 x 600. 30,800 after the Prospector job, 38,800 to go = 65 x 600.
  {
    id: 'recco-ships', level: 'Getting ahead', kind: 'Ships', title: 'Earn three mining ships from Recco',
    summary: 'Recco Battaglia hands out mining work in Levski. Her best people get a Golem, then a Prospector, then a MOLE.', where: 'Nyx. You find her in the Employment Center in Levski', crew: 'Solo. Her mining jobs can\'t be shared',
    rewards: ['Drake Golem, MISC Prospector and Argo MOLE in Alliance colors, each with other parts than the standard ship', 'Blueprints for mining modules, mining lasers and ore pods', 'You keep the ore you mine for her'], bring: ['A ship that can mine. A rented one will do', 'For the story jobs: guns, armor and healing'],
    warnings: ['It gets long. After the Golem you need about 31 of her best paid jobs for the Prospector, then about 65 more for the MOLE.', 'The points, the ranks and those counts come from the 5.0 game files. A later patch can change them.', 'Test server notes for 4.10 let her story jobs open without a rank. The 5.0 files ask for one.'],
    steps: [
      step('welcome', 'Take Welcome to the System, then go and see Recco in person.', { tips: ['You mine something for her first, then help the ship Blinding Hope against the Moraine gang.', 'It gives 800 points and the Clearcut Module blueprint, and opens her other jobs.', 'Since 5.0 she talks to you again. Before, the story could not start.', 'No mining ship? Her contract says she lends you one for the first job. Bring it back.'], go: { screen: 'missions', q: 'welcome to the system' } }),
      step('associate', 'Get to Associate with Recco.', { ...rank(RECCO, 'Associate', 2400), tips: ['After the first job, 8 of Need Some Ore Mined are enough. Or 6 of Ship In Distress, where you board a ship and protect her crew.'], go: { screen: 'reputation', q: 'Recco Battaglia' } }),
      step('hope', 'Do Emergency: Blinding Hope in Trouble.', { tips: ['Find the ship, then get the data drive out of the Moraine\'s asteroid base and bring it to Recco.', 'It gives 800 points and the blueprints for the Overrun and Deluge Modules.', 'Known fault: the data drive of this job can\'t be put into the server box. A fix is being tested (23 December 2026).'], go: { screen: 'missions', q: 'blinding hope' } }),
      step('trusted', 'Get to Trusted Associate.', { ...rank(RECCO, 'Trusted Associate', 6000), tips: ['Ore Needs Gathering gives the most at this rank: 380 points.'], go: { screen: 'missions', q: 'ore needs gathering' } }),
      step('isaac', 'Do Idea for Isaac.', { tips: ['She explains it in person. It takes you to Isaac Kepler and back into Moraine territory, so go armed.', 'It gives 800 points and two ore pod blueprints, and opens her salvage jobs.'], go: { screen: 'missions', q: 'idea for isaac' } }),
      step('golem', 'Get to Prestige 1 and take Extra Special Job. It pays with the Golem.', { ...rank(RECCO, 'Prestige 1', 10800), more: true, tips: ['From now on, Mining and Data Collection and Salvage Job: Large give the most: 600 points each.', 'She names an ore. Find it, scan it and send her the numbers. The mining journal in your mobiGlas helps you look.', 'The ship goes to your home location.'], go: { screen: 'missions', q: 'extra special job' } }),
      step('prospector', 'Get to Prestige 2 and take Scan with a Prospector Payout.', { ...rank(RECCO, 'Prestige 2', 30000), more: true, go: { screen: 'missions', q: 'prospector payout' } }),
      step('mole', 'Get to Prestige 3 and take Mining and MOLE.', { ...rank(RECCO, 'Prestige 3', 69600), more: true, go: { screen: 'missions', q: 'mining and mole' } }),
    ],
    sources: [wiki('Recco Battaglia', 'December 2026'), wiki('Star Citizen Alpha 4.9.0', 'September 2026', 'patch notes for 4.9'), wiki('Star Citizen Alpha 4.10.0', 'September 2026', 'patch notes for 4.10'), PATCH_50, GAME_DATA],
  },

  // 3. PROJECT HYPERION. Very sure of the order, the texts and the rewards (files). The way through chapter eight and the Yormandi come from one player guide plus the game's objectives.
  // - Files: Hockrow_FacilityDelve_P1M1 to P3MM_Repeat (order through completedTags, drives as items, blueprint pools ASD2A-D, ASD3, ASD3Vgear), Hockrow_ASD_ResourceGathering, briefings Hockrow_FacilityDelve_*_desc.
  // - https://beacon-mag.com/en/forum/star-citizen-activites/activite-star-citizen-onyx-hyperion/ (1 November 2026, for 4.3): route, crew, time, kit, Yormandi.
  // - https://starcitizen.tools/Onyx_Facility_(ASD) (September 2026, already used by `onyx`): core pulse every 30 seconds.
  // - https://starcitizen.tools/Star_Citizen_Alpha_4.9.0 (official): "second Yormandi would not spawn at the Onyx Facility" fixed.
  {
    id: 'project-hyperion', level: 'Endgame', kind: 'Story', title: 'Finish the Jorrit Dossier (Project Hyperion)',
    summary: 'Eight chapters in ASD\'s closed labs, up to a secret experiment and the creature behind it. After that every run gives blueprints.', where: 'The Onyx Facilities on the moons of Stanton', crew: 'Solo or small group. Bring friends for the last chapter',
    rewards: ['Blueprints from every repeat: Geist or Corbel armor, the Zenith Laser Sniper Rifle, the Fresnel Energy LMG', 'ASD Secure Drives for Wikelo: 5 after chapter three, 10 after chapter seven, 1 with each repeated data job', 'Geist armor and rare guns as loot'], gives: ['Yormandi Eye', 'Yormandi Tongue'], kit: ['Pyro RYT Multi-Tool', 'TruHold Tractor Beam Attachment', 'Cambio SRT', 'Cambio SRT Canister', 'MedPen (Hemozal)'], bring: ['A ship that fits a large hangar. The facilities have no other size', 'Armor, two guns, ammo and healing', 'A multi-tool with a tractor beam, and a Cambio SRT for broken pipes'],
    warnings: ['The power core sends out radiation every 30 seconds. A reactor cell that goes in during a pulse is lost.', 'The last chapter is hard, and easier in a group. The game files give it 1 hour 45 minutes, a player guide says 1 to 3 hours.', 'The route inside comes from a player guide written for 4.3 and updated in November 2026.'],
    steps: [
      step('personnel', 'Chapter 1, Onyx Personnel Files: land in the hangar and open the personnel files.', { tips: ['No quantum marker this time. Jump to something close by and fly the last part yourself.', 'The goal Uncover the Onyx Facility tells you which wing is where.'], go: { screen: 'missions', q: 'onyx personnel files' } }),
      step('engineering', 'Chapter 2, Access Engineering Files: open Jorrit\'s files in the Engineering wing.', { tips: ['From now on you can jump straight to the site.'] }),
      step('research', 'Chapter 3, Access Research Files: open his files in the Research wing.', { tips: ['Hockrow sends five ASD Secure Drives to your home location.'] }),
      step('energy', 'Chapter 4, Retrieve Energy Anomaly Data: copy it in Engineering and deliver it.'),
      step('security', 'Chapter 5, Retrieve Security Data: get a blank memory drive in Research, copy the data onto it and deliver it.'),
      step('seismic', 'Chapter 6, Retrieve Seismic Data: put the server blade from the Energy Lab\'s test chamber into the server, then deliver the data.'),
      step('power', 'Chapter 7, Power Usage Data: replace the server blade at the core terminal in Engineering and upload the data.', { tips: ['If the upload fails, take the data out of the terminal and deliver it yourself.', 'Ten more ASD Secure Drives go to your home location.'] }),
      step('codes', 'Chapter 8, Project Hyperion: get one Reagent code in Engineering and one Catalyst code in Research.', { tips: ['Engineering: repair the pipes, feed the fuel reactor plasma and swap the core\'s cell between two pulses.', 'Research: finish one experiment. The biomass processor, the test chamber and the regeneration analysis each give a code.'], go: { screen: 'missions', q: 'project hyperion' } }),
      step('experiment', 'Take both codes down to the Site-B lab, run the experiment and upload the results.', { tips: ['ASD security may be there.'] }),
      step('yormandi', 'Beat the Yormandi and get out of Site-B.', { tips: ['Wait for everyone before you pull the lever. The airlock shuts behind you.', 'Aim at the orange weak spots and stay out of deep water.', 'Wikelo wants its eyes and tongue for ships, guns and armor.'] }),
      step('repeat', 'Come back for the blueprints.', { optional: true, tips: ['The four data jobs come back as Updated ones, 20 minutes apart.', 'Project Hyperion comes back too and gives two: one for gear, one for a ship part.', 'Lab Sample opens after chapter 1 and can be repeated: find the sample in Research and hand it in.', 'Eckhart Security pays for destroying servers in these labs. That opens after chapter 1 and its Security Contractor Evaluation.'], go: { screen: 'missions', q: 'jorrit' } }),
    ],
    sources: [{ label: 'Beacon Magazine: Onyx and Project Hyperion guide', url: 'https://beacon-mag.com/en/forum/star-citizen-activites/activite-star-citizen-onyx-hyperion/', note: 'for 4.3, updated 1 November 2026' }, wiki('Onyx Facility (ASD)', 'September 2026', 'Onyx Facility'), wiki('Star Citizen Alpha 4.9.0', 'September 2026', 'patch notes for 4.9'), GAME_DATA],
  },

  // 4. VANDUUL INCURSION. Sure of the jobs, ranks, rep and blueprints (files and official 4.10.3 notes). No good player guide for the live version yet, so few tactics.
  // - https://starcitizen.tools/Star_Citizen_Alpha_4.10.3 (official notes, page of 3 December 2026): job kinds and ranks, enemies, Mauler deadlier with less health.
  // - Files: InterSec_Bounty_Nyx_Intro, Intersec_EliminateSpecific_Rank1, InterSec_BoardShip, InterSec_Nyx_TSG_Solo_BombingRun, Intersec_ShipWaveAttack_Nyx_*_Van, Intersec_3Way_Nyx_*_Van, Intersec_DrawOutBoss_Nyx_*_Van, their briefings, ranks 350 / 750 / 1,650 / 4,800 / 10,250 / 21,150.
  {
    id: 'vanduul-incursion', level: 'Endgame', kind: 'Combat', title: 'Push the Vanduul out of Nyx',
    summary: 'Climb the ranks of InterSec Defense Solutions, from your first bounty to hunting a Mauler, the Vanduul destroyer.', where: 'Nyx', crew: 'Solo or with a wingman at first. A group from Veteran Contractor on',
    rewards: ['Blueprints in Raider Camo: Skarnov rifle, Corbel and Palatino armor, Tailwind flight suit, M3A, M4A and M5A Cannons', 'Up to 300 points for a job', 'The way to the Tactical Strike Group'], bring: ['A fighter you know well', 'For the raids and boarding jobs: armor, guns and healing', 'For the Maulers: as many experienced pilots as you can find'],
    warnings: ['Vanduul ships carry more ammo since 4.10.3 and don\'t let go.', 'The Mauler jobs are long: over 2 hours for one and over 3 for the other, going by the game files.', 'These jobs are from November 2026 and guides for them are still thin. The ranks and rewards come from the 5.0 game files.'],
    steps: [
      step('bounty', 'Do New Defense Contract for InterSec. It opens many of its other jobs.', { tips: ['100 points. The contract itself tells you to bring a wingman.'], go: { screen: 'missions', q: 'new defense contract' } }),
      step('raid', 'Get to Jr. Contractor and raid a base on foot: Target Shattered Blade.', { ...rank(INTERSEC, 'Jr. Contractor', 350), more: true, tips: ['150 points and two blueprints: the Skarnov rifle and its battery.', 'Vanduul-Tech Smugglers opens at this rank too. It has its own goal.'], go: { screen: 'missions', q: 'target shattered blade' } }),
      step('retake', 'Get to Contractor and take back a hijacked ship: Retake Boarded Vessel.', { ...rank(INTERSEC, 'Contractor', 750), more: true, tips: ['300 points, and about 10 minutes going by the game files. Nothing gives points faster at this rank.'], go: { screen: 'missions', q: 'retake boarded' } }),
      step('bomb', 'Get to Sr. Contractor and try Strategic Bombing.', { ...rank(INTERSEC, 'Sr. Contractor', 1650), more: true, tips: ['Destroy two power relays on a station. Energy weapons do nothing to them, so bring ballistic guns, bombs or torpedoes.', '200 points and two blueprints.'], go: { screen: 'missions', q: 'strategic bombing' } }),
      step('waves', 'Get to Veteran Contractor and hold out against waves of Vanduul.', { ...rank(INTERSEC, 'Veteran Contractor', 4800), more: true, tips: ['From easy to hard: Vanduul Strike Group Detected, Counterstrike Against Vanduul Raiders, Intercept Vanduul Fleet.', 'The last two give blueprints for Corbel armor in Raider Camo.'], go: { screen: 'missions', q: 'vanduul' } }),
      step('threeway', 'Same rank: join a three-way fight between the Vanduul and the Shattered Blade.', { tips: ['Both sides shoot at you as well.', 'From easy to hard: Engage Shattered Blade and Vanduul, Neutralize Vanduul and Shattered Blade Threat, Stop Vanduul and Shattered Blade Hostilities. The last two give blueprints for Palatino armor.'], go: { screen: 'missions', q: 'shattered blade' } }),
      step('stingers', 'Get to Head Contractor: Seek and Destroy Super Stingers.', { ...rank(INTERSEC, 'Head Contractor', 10250), more: true, go: { screen: 'missions', q: 'super stingers' } }),
      step('mauler', 'Get to Elite Contractor and draw out a Mauler: Interdict Vanduul Maulers.', { ...rank(INTERSEC, 'Elite Contractor', 21150), more: true, tips: ['It stays away until you shoot down the fighters around it.', 'Since 4.10.3 its guns hit much harder, but it goes down sooner.', 'It gives the Tailwind blueprints.'], go: { screen: 'missions', q: 'interdict vanduul' } }),
      step('draw', 'Finish with Draw Out Maulers. The game files give it the top score for difficulty.', { tips: ['It gives the three Raider Camo cannon blueprints.'], go: { screen: 'missions', q: 'draw out maulers' } }),
    ],
    sources: [wiki('Star Citizen Alpha 4.10.3', 'December 2026', 'patch notes for 4.10.3'), GAME_DATA],
  },

  // 5. VANDUUL-TECH SMUGGLERS. Sure: files, the game's objectives and two player guides agree on the order. The mission has a history of getting stuck.
  // - https://beacon-mag.com/en/forum/star-citizen-activites/activite-star-citizen-vanduul-tech-smugglers/ (1 November 2026, for 4.4): order, crew, time, loot, keys.
  // - https://starcitizen.tools/Star_Citizen_Alpha_4.4.0 (official): what it is. .../Star_Citizen_Alpha_4.10.0 (official): one hour wait after dropping it.
  // - Files: IDS_RecoverEncryptedData_Intro (once, 50 MG Scrip), IDS_RecoverEncryptedData (60 minutes, 30 MG Scrip, two pools), IDS_ResourceGathering_*, texts Kaboos_*.
  // - Read as a check, not on the app's list of sites, so not in `sources`: theimpound.com guide "Tech Smugglers" (3 November 2026), thexboxhub.com guide (12 December 2025). Three things come only from the first: "take the card even if the door is open", "the code differs each time" and the trouble with lost keys.
  {
    id: 'tech-smugglers', level: 'Getting ahead', kind: 'Story', title: 'Raid the Vanduul-tech smugglers',
    summary: 'A gang sells stolen Vanduul parts from an old station. Beat the ambush, crack its data and leave with Testudo armor.', where: 'Nyx, the closed QV Logistics Station', crew: '1 to 4. The fighters and ambushes are far easier with two or three',
    rewards: ['50 MG Scrip the first time, the price of one Wikelo Favor', 'Testudo armor, the Boomtube Rocket Launcher, Vanduul Plating and Vanduul Metal as loot', 'Repeat runs with two blueprints and 30 MG Scrip each'], gives: ['Boomtube Rocket Launcher', 'Vanduul Plating', 'Vanduul Metal'], kit: ['Cambio SRT', 'Cambio SRT Canister', 'MedPen (Hemozal)'], bring: ['An armed ship', 'Medium or heavy armor, a gun for corridors and one for long range', 'Lots of ammo and healing', 'A Cambio SRT to repair pipes'],
    warnings: ['Plan enough time. A player guide says 1 to 2.5 hours, the game files say over 3.', 'Every trip outside can bring new Vanduul fighters, and ambushes can go off again on your way back.', 'Players have had trouble with lost keys and steps that don\'t count. Do them in order and don\'t skip a download.', 'You can\'t take it with a CrimeStat over 2.'],
    steps: [
      step('rank', 'Get to Jr. Contractor with InterSec Defense Solutions.', { ...rank(INTERSEC, 'Jr. Contractor', 350), tips: ['New Defense Contract first. Then two rounds of Defend InterSec Operative or Terrorist to be Neutralized and one Patrol Dangerous Sector are more than enough.'], go: { screen: 'reputation', q: 'InterSec' } }),
      step('take', 'Take Vanduul-Tech Smugglers.', { tips: ['Drop it and you wait an hour before you can take it again.'], go: { screen: 'missions', q: 'vanduul-tech' } }),
      step('fighters', 'At the station, shoot down the Vanduul fighters and land in the hangar.', { tips: ['Expect four. Use the station and the asteroids as cover.', 'They are after the Polaris parked outside. Protect it.'], go: { screen: 'places', q: 'qv logistics station' } }),
      step('lockdown', 'In the maintenance room, pull the lever to lift the lockdown.', { tips: ['An ambush waits in the big hall after it.'] }),
      step('leader', 'In the security room, kill the ambush leader, take his data and his key, and use them at the terminal.', { head: 'Kill the ambush leader and use his data and key at the terminal', tips: ['A key works once. Each data packet needs its own.'] }),
      step('decks', 'Get the data and the keys from cargo decks A and B.', { tips: ['Watch out for the turrets. Taking the data can set off another ambush.', 'The freight elevators here go to your hangar. Handy for loot.'] }),
      step('polaris', 'Board the Polaris and get the data and the key from its bridge.', { tips: ['It is tight in there. Six crates on board can hold Testudo parts.'] }),
      step('card', 'Search the three derelicts for the QV Airlock Access Card.', { tips: ['It is on a body. Fighters show up at each wreck.', 'Take the card even if the door it opens is already open.'] }),
      step('aux', 'Use the card at the auxiliary station and get the last data and key.', { tips: ['Repair the broken pipes before you walk past them. They kill.', 'A laptop has the code for the locked room. It differs each time.'] }),
      step('upload', 'Back at the security room, put in the keys and upload everything.', { tips: ['Check that the contract is really done before you leave.'] }),
      step('warehouse', 'Open the locked warehouse.', { optional: true, tips: ['Put a Passcode Disk into the server racks in the security room, the Polaris and the auxiliary station. Then it fits the warehouse door.', 'Players find this part unreliable.'] }),
      step('again', 'Come back for the repeat run, Retrieve Additional Smuggler Intel.', { optional: true, tips: ['You wait an hour between runs.', 'Recover Vanduul Corpses and Recover Vanduul Tech open now as well. For the corpses, bring a cargo ship and a heavy-duty tractor beam.', 'Found a cryopod with blue trim? Living Vanduul Sample asks for it.'], go: { screen: 'missions', q: 'smuggler intel' } }),
    ],
    sources: [{ label: 'Beacon Magazine: Vanduul-Tech Smugglers guide', url: 'https://beacon-mag.com/en/forum/star-citizen-activites/activite-star-citizen-vanduul-tech-smugglers/', note: 'for 4.4, updated 1 November 2026' }, wiki('Star Citizen Alpha 4.4.0', 'September 2026', 'patch notes for 4.4'), wiki('Star Citizen Alpha 4.10.0', 'September 2026', 'patch notes for 4.10'), GAME_DATA],
  },

  // 6. COMBAT GAUNTLET. Sure: everything comes from the eight contracts in the files and their briefings. No outside guide found.
  // - Files: GillysPilotSchool_Mission01 to 08 (each opens the next, CrimeStat 0-2, wait 5 minutes, 60 for the last two; 7, 11, 17, 20, 29, 35, 38, 39 minutes; MG Scrip 1, 3, 5, 10, 12, 14, 16, 20).
  {
    id: 'combat-gauntlet', level: 'Getting ahead', kind: 'Combat', title: 'Pass the Combat Gauntlet',
    summary: 'Eight real fights set up by Gilly\'s Flight School. Each one teaches a trick and opens the next.', where: 'Stanton', crew: 'Solo for one to six. Friends for seven and eight',
    rewards: ['81 MG Scrip for the whole course. 50 make one Wikelo Favor', 'Pay for every fight', 'You learn what your ship can handle'], bring: ['A combat ship', 'A full stock of decoys and noise'],
    warnings: ['The enemies shoot for real. You can lose your ship.', 'Only the one who took the contract gets the scrip.', 'You can\'t take it with a CrimeStat over 2.'],
    steps: [
      step('s1', 'Scenario 1: one enemy.', { tips: ['About 7 minutes, going by the game files. They get longer, up to about 40.'], go: { screen: 'missions', q: 'combat gauntlet' } }),
      step('s2', 'Scenario 2: several at once.', { tips: ['Finish one before you turn to the next. Every ship less means less fire on you.'] }),
      step('s3', 'Scenario 3: different kinds of ships.', { tips: ['Take the most dangerous one first.', 'Taking a beating? Boost away and let your shields come back.'] }),
      step('s4', 'Scenario 4: stealth ships.', { tips: ['Watch your radar and ping. That can show ships that hide.'] }),
      step('s5', 'Scenario 5: missiles.', { tips: ['Don\'t run with the afterburner. It makes you easier to hit.', 'Use decoys, or get so close that they can\'t lock on.'] }),
      step('s6', 'Scenario 6: big ships with a crew.', { tips: ['Stay away from the front, where most guns are.', 'Keep hitting the same side of the shield.'] }),
      step('s7', 'Scenario 7: a corvette with escorts.', { tips: ['Split up: some take the corvette, the others the escorts.'] }),
      step('s8', 'Scenario 8: a capital ship with escorts.', { tips: ['Be patient. A ship that size takes a long time to go down.', 'You can fly all eight again. The last two need an hour in between, the others 5 minutes.'] }),
    ],
    sources: [GAME_DATA],
  },

  // 7. KLESCHER. Sure of the mine, the merits and the fan (wiki, 5.0 notes, files). The climb itself is one wiki description; the wiki has a map.
  // - https://starcitizen.tools/Klescher_Rehabilitation_Facility_(Aberdeen) (26 September 2026): how you get in, mining, merits, route, rover, clearing the CrimeStat.
  // - 5.0 notes: surrendering takes you to Klescher again, no second fan, keypad numbers fixed.
  // - Files: RepairO2Kiosk (CrimeStat 3-5, 3,000 merits).
  {
    id: 'klescher', level: 'Any time', kind: 'Exploring', title: 'Get out of Klescher prison',
    summary: 'Locked up? Work your sentence off in the mine, or find the way out.', where: 'Klescher Rehabilitation Facility on Aberdeen, a moon of Hurston', crew: 'Solo. After an escape, a friend with a ship helps',
    rewards: ['A shorter sentence', 'Your own gear back once your CrimeStat is clear'], bring: ['Nothing. You get a prison suit and mining gear'],
    warnings: ['The caves have no air and are not a safe zone. Other inmates can attack you.', 'Escaping is a crime. You stay wanted until you clear your CrimeStat yourself.', 'The climb is long, with jumps over deep drops. The wiki page has a map.', 'The wiki\'s merit values are from 4.7.'],
    steps: [
      step('why', 'Look at your sentence and choose: work or climb.', { tips: ['You end up here if you are killed with a CrimeStat of 3 or higher, or if you surrender at a fines terminal. Since 5.0 surrendering really brings you here.'] }),
      step('mine', 'Work: mine gems in the caves.', { tips: ['Hadanite is worth the most by far, then Dolivine, then Aphorite.', 'Refill your oxygen at the dispensers in the caves.'] }),
      step('fix', 'Take Inmate Maintenance Opportunity when an oxygen dispenser breaks.', { optional: true, tips: ['3,000 merits for resetting it.'], go: { screen: 'missions', q: 'inmate maintenance' } }),
      step('deposit', 'Drop the gems at the mineral deposit in the main building. Merits shorten your sentence.', { tips: ['Merits also buy MedPens, OxyPens, food and a multi-tool.', 'Another terminal takes loot from bodies and hidden boxes.'] }),
      step('code', 'Or climb: on the way to the mine, read the passcode off the monitor behind the window.', { optional: true, tips: ['Past the plastic curtain, on the right. Zoom in to read it.'] }),
      step('fan', 'Type it in at the broken fan near block 1 in the cafeteria, then follow the tunnels.', { optional: true, tips: ['Blue plants mark the way, yellow paint marks ledges you can climb.', 'Since 5.0 there is no second fan in the way.'] }),
      step('rover', 'Near the end, read the two codes behind the office window. They open containers outside. One holds an Ursa rover.', { optional: true, tips: ['Drive to a safe place such as Barton Flats Aid Shelter and have a friend pick you up.'] }),
      step('clear', 'After an escape, fly to Security Post Kareah and clear your CrimeStat with a cryptokey.', { optional: true, tips: ['The smaller security outposts are out of date by a guide for 4.10.', 'You get your own things back after that.'] }),
    ],
    sources: [wiki('Klescher Rehabilitation Facility (Aberdeen)', 'September 2026', 'Klescher Rehabilitation Facility'), PATCH_50, GAME_DATA],
  },

  // GOLD RUN. Sure of the ranks, the prices of the tips, the ship and the console: 5.0 files. The way through the base, the turrets and that the cargo is gold come from guides from before 5.0.
  {
    id: 'gold-run', level: 'Endgame', kind: 'Combat', title: 'Rob a ship full of cargo (gold run)',
    summary: 'Buy a tip from Bit Zeros, fight your way into an asteroid base and take a locked-up ship with all of its cargo.', where: 'An asteroid base in Pyro. The tip gives you the place', crew: 'Solo or small group',
    rewards: ['The whole cargo of the ship. By player guides it is gold in Goods for the Getting', 'The ship itself to fly it out, a MISC Freelancer in the 5.0 game data'], bring: ['Armor, two guns, ammo and healing for a fight on foot', 'A suit and helmet that hold air. You float to the entrance', 'A tractor beam, if you want to move the cargo into your own ship', 'Money for the tip: 13,500, 33,000 or 43,000 aUEC'],
    warnings: ['The tip pays nothing by itself. You only earn what you carry out and sell.', 'The base has turrets, and enemy fighters may wait around it.', 'The way through the base and the terminal that opens the hangar come from guides from before 5.0 or without a version. The game\'s own job text says the same in short: up by elevator, then a console in the hangar.', 'In 4.1 the stolen ship could vanish during a quantum jump, with all of its cargo. No source says whether that still happens in 5.0.', 'That the cargo is gold comes from guides from before 5.0 or without a version. The 5.0 game data does not name the cargo.', 'Pyro has no police, so other players can attack you on the way out.'],
    steps: [
      step('rank', 'Get to Jr. Contractor with Citizens For Prosperity or the Headhunters. The tips ask for that.', { tips: ['Going by the 5.0 game data, Easy Pickings needs Jr. Contractor, Goods for the Getting Sr. Contractor and XenoThreat = GoodLoot Head Contractor.', 'One of the two factions is enough. Each has its own copy of every tip.'] }),
      step('tip', 'Buy a tip from Bit Zeros in the Contracts app: Easy Pickings, Goods for the Getting or XenoThreat = GoodLoot.', { tips: ['They cost 13,500, 33,000 and 43,000 aUEC.', 'Easy Pickings is the cheapest and asks for the lowest rank. Start with it.', 'Sources disagree on whether the tip can be shared. Try Share before a friend buys their own.', 'Going by the game data you can take the same one again after giving it up, but not after failing it.'] }),
      step('base', 'Fly to the asteroid base and park nearby, out of reach of its turrets.', { tips: ['Shoot down enemy fighters first if there are any.', 'Note where you left your ship. You may need it to move the cargo.'] }),
      step('inside', 'Float to the main entrance and fight your way through the base.', { tips: ['The 5.0 game data gives 13 as the number of enemies, but lists more groups than that. A sniper and a Juggernaut, an enemy in very heavy armor, are among them.', 'Search the bodies for ammo and MedPens.'] }),
      step('hangar', 'Take the elevator to the locked hangar and lift the lockdown at the console.', { tips: ['The hangar can only be reached by elevator, not from outside.', 'An older guide says it is the ship terminal near the hangar\'s elevators.'] }),
      step('leave', 'Get the cargo out: fly the ship away, or move the boxes into your own.', { tips: ['Moving the boxes takes longer, but it is safer if the old fault with the vanishing ship is still there.', 'Leave soon. Other players may come by.'] }),
      step('sell', 'Sell the cargo where stolen goods are taken.', { tips: ['One guide sells the gold at Rat\'s Nest in Pyro, and bigger loads in the big cities of Stanton.', 'Each shop takes only a limited amount at a time.', 'If a shop won\'t take it, look for one marked No Questions Asked.'] }),
    ],
    sources: [{ label: 'Star Citizen Wiki game data: Easy Pickings', url: 'https://api.star-citizen.wiki/missions/easy-pickings-5', note: 'for patch 5.0' }, { label: 'Star Citizen Wiki game data: Goods for the Getting', url: 'https://api.star-citizen.wiki/missions/goods-for-the-getting-2', note: 'for patch 5.0' }, { label: 'Star Citizen Wiki game data: XenoThreat = GoodLoot', url: 'https://api.star-citizen.wiki/missions/xenothreat-goodloot-5', note: 'for patch 5.0' }, { label: 'Star Citizen Wiki: Bit Zeros, seen only as an excerpt in search results', url: 'https://starcitizen.tools/Bit_Zeros', note: 'for patch 4.1' }],
  },
  // DISTRIBUTION CENTERS. The jobs, their parts of the building and how long they take: 5.0 files. No source describes the way from the lobby to each part.
  {
    id: 'distribution-centers', level: 'Getting ahead', kind: 'Combat', title: 'Clear a distribution center',
    summary: 'Outlaws have broken into a giant warehouse. Eckhart Security pays you to clear the part they hold.', where: 'Stanton: big warehouses on Hurston and microTech', crew: '1 to 4. The first jobs work alone, bring friends for the bounty with support forces',
    rewards: ['The pay of the job, more for the harder ones', 'Points with Eckhart Security', 'What you take from the bodies'], bring: ['Armor and a helmet', 'Two guns, or one with lots of ammo', 'MedPens'],
    warnings: ['Do not hurt the security guards. That makes you wanted.', 'These buildings are giant, and nobody has described the way from the lobby to each part. Follow the marker of the job.'],
    steps: [
      step('take', 'Take Expel Outlaws or a bounty from Eckhart Security.', { tips: ['Expel Outlaws is the simplest: clear one part of the building. Some of these jobs are open to a Security Trainee, the first rank.', 'The job names the place and the part: Lobby, Storehouse, Inventory Center, Security Compound or Exterior Zone 2.', 'Take the job before you fly near. Most of these centers keep strangers out.'] }),
      step('land', 'Fly to the center and land there.', { tips: ['The job normally calls off the guards and turrets. Some players were shot at all the same.', 'If turrets shoot at you, turn away and land farther off, behind a hill.'] }),
      step('lobby', 'Go inside to the lobby. The ways to the other parts start there.', { tips: ['In a Lobby job the enemies are right here. Have your gun ready before the door.', 'Is your job in Exterior Zone 2 or the Security Compound? Follow its marker. It may not lead through the lobby.'] }),
      step('area', 'Follow the marker to the part of the building your job names.', { tips: ['Don\'t clear the whole building. Only the part in your job counts.', 'It is easy to get lost in here. Remember the way back to the lobby.'] }),
      step('clear', 'Beat the outlaws there until the job is done.', { tips: ['In a High-Risk Bounty the target sends others first. Beat them and he comes out.', 'Security guards are not your enemies. Hurting one makes you wanted.', 'Going by the game files a job takes about 12 to 20 minutes.'] }),
      step('leave', 'Take your loot, go back to your ship and leave.', { tips: ['You are paid when the job is done. You don\'t hand anything in.'] }),
    ],
    sources: [{ label: 'Star Citizen Wiki: Distribution center', url: 'https://starcitizen.tools/Distribution_center', note: 'no date' }, { label: 'Player reports on the official forum', url: 'https://robertsspaceindustries.com/spectrum/community/SC/forum/3/thread/distribution-center-i-don-t-know-what-i-m-doing', note: 'no date' }, { label: 'Star Citizen Wiki, game data for contracts', url: 'https://api.star-citizen.wiki', note: 'no date' }],
  },
];

/** The goal that gives a thing, by the name of the thing in the lists: { id, title }, or null. */
function goalGiving(name) {
  const g = BUILT_IN.find((x) => x.gives?.some((is) => name?.startsWith(is)));
  return g ? { id: g.id, title: g.title } : null;
}

module.exports = { BUILT_IN, goalGiving };
