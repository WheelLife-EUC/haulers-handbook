'use strict';
// Every page and every setting of the window, with the other names a player may type for it. A name leads to one door only.
const { norm } = require('./text');

/**
 * id | the menu entry it hangs under | its name | where it opens | what its card says | the names a player may type | what else the card is.
 * {fixes} and its like are numbers that api/find.js counts. A line that says how things stand right now is written there, too.
 */
const PAGES = [
  ['home', null, 'Home', ['home'], 'What comes next, what runs out and what pays best.', 'home|start page|overview|what now|what next|what do i do|what should i do'],
  ['notes', 'Home', 'Notes', ['home', { part: 'notes' }], 'What you want to remember for next time.', 'note|notes|notepad|notebook'],
  ['servers', 'Home', 'Game servers', ['home', { part: 'servers' }], 'Whether the game itself is up, from its own status page.', 'server|servers|game servers|server status|status|is the game down|is the game up|server down|servers down|down|offline|maintenance', { kind: 'fact' }],
  ['guide', null, 'Guide me', ['guide'], 'One step after the other, from your bed to your own trade.', 'guide|guide me|start|new|new player|beginner|beginners|noob|first steps|getting started|get started|learn|learn the game|tutorial|how to play|step|steps|next step'],
  ['guide-path', 'Guide me', 'Whole path', ['guide', { tab: 'path' }], 'How far you are, and where you can go on.', 'whole path|all steps'],
  ['guide-plan', 'Guide me', 'Plan', ['guide', { tab: 'plan' }], 'What you can do in the time you have.', 'plan|time plan|plan my time|plan my evening'],
  ['news', null, 'New in 5.0', ['news'], 'What the last update of the game brought.', 'whats new|what is new|patch|patch notes|news|new in 5 0|5 0|5 0 0|changes'],

  ['activities', null, 'Activities', ['activities'], 'Something fun you can start now, by your ship, your money and who comes along.', 'activity|activities|fun|something fun|bored|i am bored|im bored|what can i do|something to do|things to do|what to do for fun'],
  ['top-tier', 'Activities', 'Top tier', ['activities', { tab: 'top' }], 'The biggest things: Executive Hangars, the worm, the gold run, Siege of Orison.', 'top tier|endgame|end game|raid|raids|boss|big things|gold run|gold runs|gold heist|contested zones'],
  ['second-tier', 'Activities', 'Second tier', ['activities', { tab: 'second' }], 'A good evening out: Onyx Facility, Align & Mine, bunkers, group bounties.', 'second tier|bunker|bunkers|distribution center|distribution centers'],
  ['way-map', 'Activities', 'Map of the way', ['activities', { tab: 'map' }], 'The way through what you follow, drawn point by point, or the maps of all activities.', 'way map|route map|waypoint|waypoints|where do i go|where now|walkthrough|map of the way'],
  ['third-tier', 'Activities', 'Third tier', ['activities', { tab: 'third' }], 'Easy fun you can start alone, with little gear and little money.', 'third tier|easy fun|chill|relax|something easy'],

  ['sell-load', 'Sell and trade', 'Sell what I have', ['sell', { tab: 'have' }], 'Say what you have, and see which shop pays most for all of it.', 'sell|selling|sell my load|sell cargo|sell here|sell loot|sell gear|sell items|where to sell|what sells here|my load|sell everything|sell what i have|sell weapon|sell weapons|sell gun|sell guns|sell armor'],
  ['runs', 'Sell and trade', 'Trade runs', ['sell', { tab: 'routes' }], 'Buy here, sell there: every good run for your ship and your money, with profit and stock.', 'all trade runs|all routes|list of routes|trade|trades|trading|trade run|trade runs|trade route|trade routes|route|routes|run|runs|best run|best trade|best route|best trade route|cargo run|cargo runs|buy low sell high|profit|jobs on the way|jobs on my way|hauling on the way'],
  ['loops', 'Sell and trade', 'Trade loops', ['sell', { tab: 'loops' }], 'From shop to shop with cargo on every flight, round after round: what brings the most an hour.', 'loop|loops|trade loop|trade loops|trading loop|circuit|round trip|profit per hour|money per hour|per hour|steady money'],
  ['prices', 'Sell and trade', 'What is it worth', ['sell', { tab: 'worth' }], 'What a thing is worth, and where to sell or buy it.', 'price|prices|price list|all prices|cargo prices|market|what is it worth|worth'],
  ['cargo', 'Sell and trade', 'All cargo', ['sell', { tab: 'worth', list: 'cargo' }], 'Every kind of cargo you can trade, and what one SCU of it brings.', 'cargo|all cargo|cargo list|commodity|commodities|goods|trade goods'],
  ['loot', 'Sell and trade', 'All gear that shops buy', ['sell', { tab: 'worth', list: 'gear' }], 'Guns, armor and finds that a shop buys, and what it pays.', 'loot|looting|gear that shops buy|sellable gear|what loot sells|all gear that shops buy'],
  ['moved', 'Sell and trade', 'Prices over time', ['sell', { tab: 'time' }], 'Whether this is a good moment to sell.', 'prices over time|price history|price chart|chart|charts|what moved'],
  ['seen', 'Sell and trade', 'Prices you saw', ['sell', { tab: 'seen' }], 'What you saw at cargo kiosks and in shops for gear, for you and to send to UEX.', 'prices you saw|gear prices i saw|prices i saw|seen prices|report prices|report a price|send prices|kiosk prices'],
  ['log', 'Sell and trade', 'Your trade log', ['sell', { tab: 'log' }], 'What every purchase and sale of cargo brought you, and which run paid best.', 'trade log|my trades|trade history|trading history|profit so far|what did i earn trading|my profit|which run paid best|past trades'],
  ['stash', 'Sell and trade', 'Where I left things', ['sell', { tab: 'left' }], 'Where you left your things, as you wrote it down.', 'stash|storage|my things|left things|where i left things|where are my things|my stuff'],
  ['aboard', 'Sell and trade', 'Cargo in my ship', ['sell', { tab: 'left' }], 'What lies in your ship, worked out from what you paid, and where to sell it.', 'cargo in my ship|cargo aboard|what do i carry|what am i carrying|my hold|cargo hold'],

  ['jobs', null, 'Jobs', ['jobs', { tab: 'can' }], 'Jobs that are open to you, the best paid first.', 'job|jobs|best job|best jobs|mission|missions|best mission|contract|contracts|work|open jobs|open to you'],
  ['jobs-near', 'Jobs', 'One step away', ['jobs', { tab: 'near' }], 'Jobs that open with one more rank or one more thing.', 'one step away|almost open|nearly open|locked jobs'],
  ['jobs-ask', 'Jobs', 'Not known yet', ['jobs', { tab: 'ask' }], 'Jobs the helper can judge as soon as you tell it a little more.', 'not known yet|unknown jobs'],
  ['jobs-all', 'Jobs', 'All jobs', ['jobs', { tab: 'all' }], 'Every job, also those that are closed to you.', 'all jobs|every job|job list|all missions|all contracts'],
  ['bounties', 'Jobs', 'Only bounties', ['jobs', { tab: 'can', type: 'Bounty Hunter' }], 'Jobs to find and defeat a wanted person.', 'bounty|bounties|bounty hunting|bounty hunter|only bounties'],
  ['hauls', 'Jobs', 'Only hauling', ['jobs', { tab: 'can', type: 'Hauling' }], 'Jobs that carry boxes from one place to another.', 'hauling|haul|hauls|hauling jobs|delivery|deliveries|only hauling'],
  ['earn', 'Jobs', 'Ways to earn', ['jobs', { tab: 'ways' }], '{ways} ways to make money, the one that suits you best on top.', 'money|make money|making money|earn|earn money|earning|auec|cash|fast money|income|get rich|no money|i have no money|broke|ways to earn'],
  ['money', 'Jobs', 'Best money', ['jobs', { tab: 'money' }], 'What brings the most in the time you have: trade, mining, salvage and jobs side by side.', 'best money|most money|money now|best money now|best way to earn|what pays best|what pays most|money in an hour|30 minutes'],

  ['digging', 'Mining and salvage', 'Start', ['mine', { tab: 'start' }], 'Seven ways to earn with rocks and wrecks, and what each of them needs.', 'mining and salvage|how to mine|how to salvage'],
  ['scanner', 'Mining and salvage', 'Scanner', ['mine', { tab: 'scanner' }], 'Type the number your scanner shows and see what the rock is.', 'scanner|scanner number|scan number|signature|signatures|radar signature|rs|rock number|mining scanner'],
  ['ores', 'Mining and salvage', 'Ores', ['mine', { tab: 'ores' }], 'What each ore is worth and how rare it is.', 'mining|mine|ore|ores|best ore|rock|rocks|gems|what to mine'],
  ['spots', 'Mining and salvage', 'Places to mine', ['mine', { tab: 'places' }], 'Which moon or belt has the ore you want.', 'where to mine|mining spots|mining places|mining locations|deposits|places to mine'],
  ['digs', 'Mining and salvage', 'Mining and salvage loops', ['mine', { tab: 'loops' }], 'From the field to the refinery and the shop, round after round: what brings the most an hour.', 'mining loop|mining loops|salvage loop|salvage loops|mining route|mining per hour|salvage per hour|salvage route'],
  ['refining', 'Mining and salvage', 'Refine', ['mine', { tab: 'refine' }], 'Raw or refined: what brings more, and which refinery is best.', 'refine|refining|refinery|refineries|raw or refined|refining methods'],
  ['orders', 'Mining and salvage', 'Your refinery orders', ['mine', { tab: 'orders' }], 'What each order gave and cost, and what each refinery takes for 1 SCU.', 'refinery order|refinery orders|my refinery orders|refinery log|refinery fee|refinery cost|refining cost|past orders'],
  ['wrecks', 'Mining and salvage', 'Wrecks', ['mine', { tab: 'wrecks' }], 'What you strip off a wreck, and where it sells.', 'salvage|salvaging|wreck|wrecks|scrap|scraping|hull scraping|rmc'],
  ['claims', 'Mining and salvage', 'Claims', ['mine', { tab: 'claims' }], 'Wrecks you can buy, what they cost and what they can bring.', 'salvage claim|salvage claims|wreck claim|wreck claims|buy a wreck|salvage contracts'],
  ['mined', 'Mining and salvage', 'Sell', ['mine', { tab: 'sell' }], 'The place that pays most for all you mined or stripped.', 'sell ore|sell ores|sell what i mined|sell salvage|sell rocks|sell gems'],
  ['mining-gear', 'Mining and salvage', 'Gear for mining', ['mine', { tab: 'gear' }], 'The laser or module that helps with your rock.', 'mining gear|mining laser|mining lasers|mining module|mining modules|mining gadgets|mining equipment|gear for mining'],
  ['salvage-gear', 'Mining and salvage', 'Gear for salvage', ['mine', { tab: 'gear', for: 'salvage' }], 'The scrapers and modules a salvage ship takes.', 'salvage gear|scraper|scrapers|scraper module|scraper modules|salvage head|salvage heads|salvage equipment|gear for salvage'],

  ['my-ship', 'Ships and gear', 'My ship', ['myship'], 'What is built into your ship, and what fits better.', 'my ship|upgrade|upgrades|ship parts|parts|components|loadout|shield|shields|power plant|power plants|cooler|coolers|quantum drives|ship weapons|ship guns|cargo space|how much cargo space do i have'],
  ['ships', 'Ships and gear', 'Ships', ['ships'], 'Every ship with its price, its cargo space and what it is good for.', 'ship|ships|best ship|all ships|buy ship|ship prices|cheap ship|cheap ships|cheapest ship|fastest ship|biggest ship|compare ships|starter ship'],
  ['pays', 'Ships and gear', 'Which ship pays off', ['ships', { tab: 'pays' }], 'What each ship brings more an hour than yours, and how soon its price is back.', 'pays off|which ship pays|which ship should i buy|which ship pays for itself|pays for itself|payback|rent or buy|is it worth buying|best ship to buy'],
  ['rent', 'Ships and gear', 'Ships, for rent', ['ships', { list: 'rent' }], 'What a ship costs for a day, and where to get it.', 'rent|rental|rentals|renting|rent ship|ship rental|rent a ship|ships for rent'],
  ['gear', 'Ships and gear', 'Gear', ['gear'], 'Compare guns, armor and tools, and see where to buy them.', 'gun|guns|armor|armour|gear|weapon|weapons|rifle|rifles|pistol|pistols|best gun|best weapon|best weapons|best armor|compare guns|helmet|helmets|undersuit|kit|kits|loadouts'],
  ['guns', 'Ships and gear', 'Weapons', ['gear', { tab: 'weapons' }], 'Which gun to carry.', 'personal weapons|shotgun|shotguns|sniper rifle|sniper rifles|smg|smgs|lmg|lmgs'],
  ['suits', 'Ships and gear', 'Armor', ['gear', { tab: 'armor' }], 'Which armor to wear, and what keeps out heat and cold.', 'light armor|medium armor|heavy armor|backpack|backpacks'],
  ['meds', 'Ships and gear', 'Medicine and food', ['gear', { tab: 'meds' }], 'What helps you right now, and where to buy it.', 'medicine|meds|medicine and food|healing|food|drink|drinks|food and drink'],
  ['tools', 'Ships and gear', 'Tools', ['gear', { tab: 'tools' }], 'Which tool you need for what.', 'tool|tools|handheld tools|gadget|gadgets'],
  ['crafting', 'Ships and gear', 'Blueprints', ['blueprints'], 'What you can build yourself, and what you need for it.', 'craft|crafting|blueprint|blueprints|recipe|recipes|fabricator|materials'],

  ['next-up', 'Progress', 'Next up', ['progress'], 'What you are closest to: a rank, a goal, a timer.', 'progress|my progress|next up|closest rank'],
  ['ranks', 'Progress', 'Ranks', ['progress', { tab: 'ranks' }], 'How much each company trusts you, and what the next rank takes.', 'rank|ranks|rep|reputation|standing|faction|factions|level up|rank up|next rank|grind|grinding|grind rep|grind reputation|farm rep|get rep|more rep|fastest rep'],
  ['goals', 'Progress', 'Goals', ['progress', { tab: 'goals' }], 'Big things in small steps, such as the worm.', 'goal|goals|checklist|checklists|worm|to do'],
  ['wikelo', 'Activities', 'Wikelo', ['progress', { tab: 'wikelo' }], 'What Wikelo wants, and what he gives for it.', 'wikelo|wikelo trades|wikelo trade|wikelo ship|wikelo ships|banu|favor|favors|trader'],
  ['timers', 'Progress', 'Timers', ['progress', { tab: 'timers' }], 'What is ready next, and a new timer.', 'timer|timers|reminder|remind|remind me|set timer|new timer|alarm|countdown'],
  ['hangar', 'Activities', 'Executive Hangar', ['progress', { tab: 'timers', part: 'hangar' }], 'When the Executive Hangar opens, and how to get in.', 'exec|exec hangar|executive hangar|hangar lights|hangar timer|hangar clock|when does the hangar open|pyam|contested zone'],
  ['me', 'Progress', 'About you', ['progress', { tab: 'you' }], 'What the helper knows about you: ranks, finished jobs, money, ship.', 'me|about me|about you|my money|how much money do i have|balance|my rank|my cargo'],
  ['sessions', 'Progress', 'Last sessions', ['progress', { tab: 'you', part: 'sessions' }], 'What you earned and spent each time you played, and what paid best.', 'last session|session|sessions|my sessions|session summary|play time|playtime|what did i earn|earnings|income per hour'],
  ['split', 'Progress', 'Split the money', ['progress', { tab: 'split' }], 'Who gets how much after a run together, and who pays whom.', 'split|split money|split the money|split profit|share money|share the money|share profit|divide money|crew pay|pay my crew|payout'],
  ['read-ranks', 'Progress', 'Read my ranks', ['progress', { tab: 'you', read: true }], 'The key, and which page to open in the game.', 'read my ranks|read ranks|scan ranks|read my screen|tick off jobs'],
  ['crime', 'You', 'CrimeStat', ['progress', { tab: 'you' }], 'CrimeStat is your wanted level, from 1 to 5.', 'crimestat|crime stat|crime|wanted|wanted level|crime rating|criminal', { kind: 'fact' }],

  ['places', 'Places', 'Places', ['places'], 'What a station, city or outpost has, and what sells there.', 'place|places|location|locations|station|stations|clinic|clinics|hospital|shop|shops|where am i|outpost|outposts'],
  ['here', 'Places', 'Here', ['places', { tab: 'here' }], 'What you can do where you are.', 'here|what is here|what can i do here'],
  ['map', 'Places', 'Map', ['places', { tab: 'map' }], 'The nearest place that has what you need, on the map.', 'map|star map|starmap'],
  ['danger', 'Places', 'Places I marked', ['places', { tab: 'danger' }], 'Where you were attacked, and how long the helper warns of it.', 'danger|dangerous place|dangerous places|danger notes|marked places|places i marked|where i was attacked|mark a place|ambush|pirates camping'],
  ['place-list', 'Places', 'List', ['places', { tab: 'list' }], 'All places with what they have, the nearest first.', 'all places|list of places'],

  ['help', 'Help', 'Something went wrong', ['help'], '{fixes} fixes, each in a few steps.', 'help|problem|problems|stuck|bug|bugs|trouble|went wrong|something went wrong|broken|not working'],
  ['howto', 'Help', 'How do I ...?', ['help', { tab: 'list', part: 'howto' }], '{answers} answers, each in a few steps.', 'how to|how do i|question|questions|answers|faq|manual'],
  ['friends', 'Help', 'Playing with friends', ['help', { tab: 'list', part: 'friends' }], '{friends} answers on playing together.', 'friend|friends|party|play together|multiplayer|crew up|playing with friends'],
  ['mistakes', 'Help', 'Costly mistakes', ['help', { tab: 'list', part: 'mistake' }], '{mistakes} things that cost new players money.', 'mistake|mistakes|beginner mistakes|what not to do|costly mistakes'],
  ['know', 'Help', 'Worth knowing', ['help', { tab: 'list', part: 'know' }], '{facts} facts that save you trouble.', 'worth knowing|good to know|tip|tips|facts'],
  ['words', 'Help', 'What words mean', ['help', { tab: 'list', part: 'word' }], '{words} words of the game, each in one sentence.', 'glossary|dictionary|meaning|meanings|word list|jargon|abbreviation|abbreviations|words|what words mean'],
  ['dead', 'Help', 'My things are gone after I died', ['help', { tab: 'answer', id: 'lost-things-after-dying' }], null, 'died|dead|death|die|killed|respawn', { kind: 'fix' }],
  ['keys', 'Help', 'Keys', ['help', { tab: 'keys' }], "The game's keys, and those of this helper.", 'key|keys|keybind|keybinds|keybinding|keybindings|key binding|key bindings|control|controls|hotkey|hotkeys|keyboard|button|buttons'],
  ['law', 'Help', 'Law', ['help', { tab: 'law' }], 'What is a crime where, and what it costs.', 'law|laws|legal|illegal|fine|fines|penalty|penalties'],
  ['wiki', 'Help', 'Guides', ['help', { tab: 'guides' }], 'Longer pages of the wiki, to read in here.', 'wiki|wiki pages|guides|articles'],
  ['helper', 'Help', 'About the helper', ['help', { tab: 'helper' }], 'It looks and listens. It never touches your game.', 'about|about the helper|about this helper|how it works|how does it work|how does this helper work|is this allowed|allowed|ban|banned|cheat|cheating|privacy|spying|what does it read|credits'],

  ['settings', null, 'Settings', ['settings'], 'Everything you can switch on and off.', 'settings|setting|options|preferences|configure|config'],
  ['set-keys', 'Settings', 'Keys of the helper', ['settings', { tab: 'keys' }], 'The keys that work while you are in the game.', 'shortcut|shortcuts|helper keys|change key|change keys|keys of the helper'],
  ['set-auto', 'Settings', 'What updates by itself', ['settings', { tab: 'auto' }], 'What fills in by itself, from where, and when it last did.', 'what updates by itself|automatic|automatic updates|auto update|auto updates|updates by itself|does it update|last updated'],
  ['set-data', 'Settings', 'Where the data comes from', ['settings', { tab: 'data' }], 'How old each list is, and "Get everything again now".', 'data|update|updates|refresh|reload|sources|source|old prices|version|get everything again|where the data comes from'],
  ['set-share', 'Settings', 'Share prices with UEX', ['settings', { tab: 'share' }], 'Your codes for the price site, and what goes out with them.', 'share prices|share prices with uex|uex key|secret key|access token|uex token|my apps|datarunner|become a reporter'],
  ['set-saved', 'Settings', 'What is saved', ['settings', { tab: 'saved' }], 'What the helper keeps, with a button to delete each part.', 'saved|saved data|what is saved|my data|delete|delete my data|delete everything|erase|folder|backup|uninstall|remove'],
  // What has no switch, or one that needs its page around it
  ['set-look', 'Settings', 'How the panel looks', ['settings', { tab: 'panel' }], 'A slim strip, a card with prices, or a card with a drawing.', 'panel look|look of the panel|slim strip|price card|card with a drawing'],
  ['set-read', 'Settings', 'What it read last', ['settings', { tab: 'panel' }], 'What the panel recognized last, letter by letter.', 'read last|what did it read'],
  ['set-forget', 'Settings', 'Forget the passphrase', ['settings', { tab: 'game' }], 'Then the helper no longer connects to the game.', 'forget passphrase|delete passphrase|new passphrase'],
  ['set-reset', 'Settings', 'Set everything back to how it came', ['settings', { tab: 'saved' }], 'All settings as on the first day. Your notes stay.', 'reset|reset settings|reset everything|default settings|defaults|factory settings'],
  ['set-off', 'Settings', 'Take the helper off this PC', ['settings', { tab: 'saved' }], 'What to do so that nothing of it stays behind.', 'uninstall the helper|remove the helper|delete the helper'],
  ['set-thanks', 'Settings', 'Thanks to', ['settings', { tab: 'data' }], 'The sites and people the lists come from.', 'thanks|thanks to'],
  ...[
    ['scan', 'Show the panel now, for what you point at or look at', 'panel key|scan key'], ['hover', 'Turn the panel on or off', 'panel on off'], ['window', 'Bring this window to the front, or put it away again', 'window key|bring window to front'],
    ['page', 'Read ranks, finished jobs and money off the page open in the game', 'read page key'], ['step', 'Tick off the step of Guide me', 'tick off step|step done key'], ['back', 'Go one step back', 'step back|back a step|previous step|undo step'], ['strip', 'Show that step over the game, or hide it', 'hide the step|step key'], ['move', 'Move that step to another place', 'move the step|move the card|move the box|move overlay|drag'],
  ].map(([key, name, words]) => [`key-${key}`, 'Settings', name, ['settings', { tab: 'keys' }], 'One of the keys that work while you are in the game.', words]),
];

/** Parts of the settings whose switch stands right in the card: id | name | tab | then for each switch the key of settings(), its name, one sentence about it, and the names a player may type. */
const SWITCHES = [
  ['set-hover', 'Hover panel', 'panel', [
    ['hover', 'Show the panel by itself', 'Point at a thing in the game and see what it is worth.', 'panel|hover|hover panel|overlay|price panel|point at|scan screen|screen reader|turn off the panel|hide the panel'],
    ['hoverMissions', 'Recognize job names too', null, 'recognize jobs|panel for jobs'],
    ['readRanks', 'Read my ranks when I open Rep', 'By itself, as soon as the mouse rests on that page of the mobiGlas.', 'automatic ranks|ranks by itself|ranks by themselves|automatic rank reading'],
    ['readStore', 'Read my storage when I open the Freight Manager', 'By itself at a freight elevator, while the helper is connected to the game.', 'freight manager|freight elevator|read my storage|storage by itself|automatic storage'],
    ['notePrices', 'Note prices I see at a cargo kiosk or in a shop', 'They count for you alone until you share them.', 'note prices|read prices|kiosk|cargo kiosk|shop prices|gear prices'],
    ['readRefinery', 'Start a timer when I look at a refinery order', 'By itself, as soon as the mouse rests on the terminal.', 'automatic refinery timer|refinery timer by itself|read the refinery terminal|refinery terminal'],
    ['hoverFollow', 'Also open it in this window', null, 'open in window|window follows the panel'],
    ['panelLetters', 'Letters of the hover panel', null, 'letters of the panel|panel letters|panel size'],
    ['panelCorner', 'Where the hover panel stands', null, 'where the panel stands|panel corner'],
  ]],
  ['set-game', 'Connect to the game', 'game', [
    ['game', 'Connect to the game', 'Money, CrimeStat, place, ship and job fill in by themselves.', 'connect|connection|connected|telemetry|game telemetry|passphrase|game connection|link game|connect to the game|listen to the game|test server|ptu|disconnect|stop listening'],
    ['gameJob', 'Open the page of a job when I start to track it', null, 'open tracked job'],
    ['gameNotes', 'Tell me over the game when a job is about to run out', null, 'job runs out|notes over the game'],
    ['cargoLog', 'Keep track of the cargo in my ship', 'Worked out from what you pay and get where cargo is traded.', 'track my cargo|cargo tracking|cargo log|count my cargo'],
  ]],
  ['set-card', 'Step over the game', 'step', [
    ['strip', 'Show the step over the game', 'Shows the step of Guide me in a corner of the game.', 'step over the game|card|strip|step card'],
    ['jobCard', 'Show what to do in each job I track', 'By itself, as soon as you track one in the game.', 'job over the game|tracked job|tracked mission|mission overlay|contract over the game'],
    ['nowCard', 'Suggest what to do when I track no job', 'After a minute, with what pays and how to start.', 'suggestion|suggestions|suggest|idea|ideas|another idea'],
    ['speak', 'Read each new step aloud', null, 'read aloud|voice|reader'],
    ['showHelp', 'Show help over the game when I am down', 'The first two steps of help, when you are down or lost something.', 'help over the game|show help'],
    ['inStream', 'Show it in streams and recordings', 'The panel and the step. Share your whole screen, not only the window of the game.', 'stream|streaming|streams|recording|obs|discord|twitch|screen share|friends see it'],
    ['stripCorner', 'Corner for the step', 'Bottom left hides the least.', 'corner'],
  ]],
  ['set-window', 'This window', 'window', [
    ['letters', 'Letter size', 'Everything grows with it. The window gets larger if it has to.', 'letter|letters|letter size|text size|text small|text too small|letters too small|font|font size|bigger|bigger text|bigger letters|make the letters bigger|make the text bigger|zoom|scale|this window'],
    ['onTop', 'Keep this window on top of other windows', null, 'on top|always on top'],
    ['background', 'Your own picture behind the pages', 'It stays on this PC. The helper keeps a small, dark copy.', 'background|picture|own picture|wallpaper'],
  ]],
  ['set-send', 'Send prices to UEX by themselves', 'share', [
    ['autoSend', 'Send prices once I named the shop', 'You have 20 seconds to stop it. Works while your two codes for UEX are saved.', 'auto send|send automatically|automatic reports|send by itself|send prices by themselves'],
  ]],
  ['set-legal', 'Legal only', null, [
    ['legalOnly', 'Legal only', 'Leaves out outlaw jobs, banned goods and buyers of stolen cargo.', 'legal only|illegal jobs|illegal goods|outlaw|outlaws|outlaw jobs|contraband|smuggling|smuggler|black market'],
  ]],
  ['set-marked', 'Leave out places I marked', null, [
    ['avoidMarked', 'Leave out places I marked', 'Runs, loops and rounds that stop where you were attacked leave the lists. Off, they only warn.', 'leave out marked places|avoid marked places|avoid places|avoid danger'],
  ]],
];

const list = (words) => words.split('|');
const DOORS = [
  ...PAGES.map(([id, menu, name, [screen, params = {}], line, words, more = {}]) => ({ id, kind: 'page', menu, name, line, words: list(words), switches: [], go: { screen, params }, ...more })),
  ...SWITCHES.map(([id, name, tab, all]) => {
    const switches = all.map(([key, label, line, words]) => ({ key, name: label, line, words: list(words) }));
    return { id, kind: 'setting', menu: 'Settings', name, line: switches[0].line, words: switches.flatMap((s) => s.words), switches, go: { screen: 'settings', params: tab ? { tab } : {} } };
  }),
];

// --- What a sentence is about ---
/** Words that say nothing about it. They have to go before norm(): it reads "I" as a roman one. */
const FILLER = new Set('a an the i im ive my me do does did can cant could should how to what whats is are where when which who why for of in into on at with it this that there and need want find get show please now go dont much nearest closest rid'.split(' '));
/** "The best way to earn money" asks how to earn money. */
const WAY = /^(?:(?:what|which)(?:['’]?s| is| are)? )?(?:(?:the|a|an) )?(?:(?:best|good|fast|fastest|quick|quickest|easy|easiest|safest|cheapest) )?ways? (?:to|of|for) /i;
const letters = (w) => w.toLowerCase().replace(/[^a-z0-9]/g, '');
/** What was typed without the words that say nothing. Nothing is left of "how do I". */
const told = (typed, but = null) => norm(typed.replace(WAY, '').split(/\s+/).filter((w) => letters(w) === but || !FILLER.has(letters(w))).join(' '));
const anyOrder = (text) => norm(text).split(' ').sort().join(' ');
/** "Where can I mine?" and "where to mine" ask the same. Null for whatever is no question, or says nothing but that it is one. */
function askedFor(typed) {
  const [, word] = /^(how|where|what|when|why|who|which)(?:['’]?s)?\b/i.exec(typed) ?? [];
  const rest = word && told(typed, 'now');
  return rest ? `${word.toLowerCase()} ${anyOrder(rest)}` : null;
}
// The name on the page itself is one as well, unless a word of another door is spelled the same: "Start" is Guide me, not mining
const byName = new Map([
  ...DOORS.flatMap((door) => [...door.switches.map((set) => [anyOrder(set.name), { door, set }]), [anyOrder(door.name), { door, set: null }]]),
  ...DOORS.flatMap((door) => [...door.words.map((word) => [anyOrder(word), { door, set: null }]), ...door.switches.flatMap((set) => set.words.map((word) => [anyOrder(word), { door, set }]))]),
]);
/** The door with exactly this name, its words in any order, and which of its switches is meant. Null when nothing is called so. */
const doorTo = (text) => byName.get(anyOrder(text)) ?? null;
/** The names again as somebody asks for them. One that would lead to two doors leads to none. */
function inShort(of) {
  const all = new Map();
  for (const door of DOORS) for (const word of door.words) {
    const key = of(word);
    if (key) all.set(key, all.has(key) && all.get(key)?.door !== door ? null : { door, set: door.switches.find((s) => s.words.includes(word)) ?? null, name: word });
  }
  return all;
}
const [asQuestion, asWords] = [inShort(askedFor), inShort((word) => { const short = told(word); return short && !doorTo(short) ? anyOrder(short) : null; })];
/** The door that a whole sentence asks for: "where can I mine", "where is my money", "how do I connect to the game", and the name of it that is meant. `asked` when its name asks the very same. */
function doorAsked(typed) {
  const about = told(typed); const [, own] = /\bmy\s+(.+?)[\s?!.]*$/i.exec(typed) ?? [];
  const asked = asQuestion.get(askedFor(typed));
  if (asked) return { ...asked, asked: true };
  for (const name of [own && told(own) === about ? `my ${own}` : '', about]) { const so = doorTo(name); if (so) return { ...so, name }; }
  return asWords.get(anyOrder(about)) ?? null;
}

const SHORT = 3; // with so few letters nearly everything begins like that
/** Doors that somebody may mean who types on: those with a name that begins so, or that is the first word of it. */
function doorsLike(text) {
  const q = norm(text);
  const [first] = q.split(' ');
  return q.length > SHORT ? DOORS.filter((d) => d.words.some((w) => w.startsWith(q) || w === first)) : [];
}

/** How a word sounds, roughly: two words that sound alike give the same letters. For names somebody has only heard: "arclite", "lorvile". */
const sound = (word) => word.replace(/ght/g, 't').replace(/ph/g, 'f').replace(/ck|c(?![eiyh])|qu?/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/x/g, 'ks').replace(/z/g, 's').replace(/(.)\1+/g, '$1').replace(/(?!^)[aeiouyhw]/g, '');

module.exports = { DOORS, doorTo, doorAsked, doorsLike, sound, told };
