// The painted pictures of the big window: which there are, what each shows, and which one belongs to a page, a place, a world or a job. All of them are our own work.
//   SCENES[sceneFor({ place: 'Lorville' })].wide is the address of the picture behind the top right of a page, .card that of the piece of it for the right side of a card.
//   BALLS[ballOf('Pyro IV')] is a planet or moon cut free. Whatever is asked, also nothing or a name nobody knows, the answer is a picture that is there.
// The files are AVIF: wide 2130 x 930 (it stands 1420 x 620 px large), card 1024 x 842, ball 480 x 480, large 1280 x 1280. Nothing in here needs a window. The line drawings are in draw.mjs.

const at = (name) => new URL(`./${name}.avif`, import.meta.url).href;
const scene = (name, focus, shows) => [name, { wide: at(`wide/${name}`), card: at(`card/${name}`), focus, shows }];
/** A world from space. All of them stand at the same spot, so one focus fits them. */
const world = (name, shows, focus = [35, 10]) => scene(`world-${name}`, focus, shows);

/** Every scene: its two files, the point that must stay in sight where a card is cut slimmer or lower (percent, for object-position), and what one sees. */
export const SCENES = Object.fromEntries([
  // cities, stations, space
  scene('home', [30, 20], 'A planet that is one city, seen from orbit by night, with glowing hubs and a wheel station before its bright edge.'),
  scene('platforms', [88, 40], 'City platforms over a sea of clouds, the sun behind the highest tower.'),
  scene('city-night', [68, 30], 'A city without end at night, seen from a round landing pad high above the streets, with streams of flying traffic.'),
  scene('city-works', [42, 27], 'One enormous factory tower with chimneys and a burning furnace over a dark, tired city, under an orange sky full of smoke.'),
  scene('city-snow', [44, 30], 'A rich city in the snow at dusk: a great glass dome full of warm houses by a frozen lake, slender towers, mountains behind.'),
  scene('endgame', [24, 14], 'A wheel station over a brown world, a pale green giant far behind.'),
  scene('station-rough', [62, 27], 'A station patched together from old parts, with scaffolding, a tarpaulin and dull red lamps, before a brown planet.'),
  scene('relay', [50, 36], 'A heavy relay station with three dishes above the night side of a planet, and a small service craft on its way to it.'),
  scene('gate', [58, 22], 'A huge ring in empty space holds a whirl of blue light open, and a small ship flies towards it.'),
  scene('space', [50, 50], 'A quiet blue star sky.'),
  scene('stars-pyro', [50, 50], 'A quiet dark star sky with ember-red dust, brightest around the place of the star.'),
  scene('stars-nyx', [50, 50], 'A quiet dark star sky with violet-grey dust, brightest around the place of the star.'),
  scene('pyrosky', [50, 50], 'A nearly black sky with a breath of rust and stars.'),
  // work and danger outside
  scene('outpost', [62, 4], 'A small base on a moon at night: huts on legs with an open lit door, a mast with a red lamp, a landing pad, a planet over the horizon.'),
  scene('bunker', [52, 20], 'A concrete gate in a cliff at night, its steel door half open on a lit corridor, with two floodlights and sandbags.'),
  scene('cave', [66, 25], 'Violet and green crystals on a ledge in the light of a helmet lamp, far behind somebody stands at blue water.'),
  scene('mine', [66, 8], 'A small mining ship beside a dark boulder heats it with a thin beam until its cracks glow.'),
  scene('rocks', [52, 22], 'A lit base with a dock, a mast and a landing pad, built into the largest rock of an asteroid belt.'),
  scene('wreck', [74, 35], 'The torn half of a large ship drifts in a cloud of debris while a small salvage ship burns a glowing track along its side.'),
  scene('convoy', [28, 36], 'A freighter full of green crates flies with two small escorts high above a blue planet.'),
  scene('fight', [68, 28], 'A fighter chases another through a turn, a freighter breaks apart far behind.'),
  scene('worm', [26, 4], 'An enormous ringed worm arches out of the dunes before a pale sun, and a small ship flies past.'),
  scene('crates', [12, 78], 'Crates of cargo drift before a rust-red cloud of dust.'),
  // inside
  scene('hangar', [48, 28], 'A sturdy ship stands in a hangar at night with its ramp down, and somebody in a suit walks towards it.'),
  scene('workshop', [71, 28], 'Two robot arms weld a rifle together in a lit chamber, and the part still to come is drawn in blue light.'),
  scene('freight', [50, 35], 'A freight platform with warm lamps carries stacked green crates and a worker with a cart, a planet and stars behind the open gate.'),
  scene('cockpit', [55, 28], 'From the pilot\'s seat one looks over glowing blue instruments at a sunrise behind a planet.'),
  scene('doors', [30, 45], 'Somebody stands before two doors: small lamps lead to a warm corridor, the other opens to the stars.'),
  scene('lights', [46, 12], 'Three green and two red signal lamps glow above a huge closed hangar gate, and somebody small waits at its foot.'),
  // Stanton
  world('hurston', 'A large ochre desert planet with dark seas and cliffs, two of its moons far behind.'),
  world('arial', 'A large rust-red moon with a dark shield of lava whose tongues run out over lighter ground, Hurston small behind it.'),
  world('aberdeen', 'A large sulphur-yellow moon with olive acid lakes, Hurston small behind it.'),
  world('magda', 'A large grey-brown moon with a great basin of rings and many craters, Hurston small behind it.'),
  world('ita', 'A large snow moon with dark ranges of bare rock breaking through, Hurston small behind it.'),
  world('crusader', 'A huge cream and rose gas giant with swirling bands, Daymar and Yela small behind it.'),
  world('cellin', 'A large pale moon with dark fields of lava, ash around them and a few vents, Crusader small behind it.'),
  world('daymar', 'A large sand moon with dunes and dark rock, Crusader small behind it.'),
  world('yela', 'An ice moon with a slanting ring of dust and ice, and great cracks with blue walls.'),
  world('arccorp', 'A large planet that is all city, districts and avenues by day and three hubs of light by night, Lyria and Wala small behind it.'),
  world('lyria', 'A large blue-grey ice moon with flat plates, fissures and geysers at its edge, ArcCorp small behind it.'),
  world('wala', 'A large grey airless moon with glittering fields of blue-green crystal, ArcCorp small behind it.'),
  world('microtech', 'A large snow planet with blue seas, mountains and clouds, two of its moons far behind.'),
  world('calliope', 'A large white snow moon with three brown bending ranges, microTech small behind it.'),
  world('clio', 'A large beige moon with teal seas, a snow cap and the sun in a bay, microTech small behind it.'),
  world('euterpe', 'A large ice moon with one great blue canyon and another that crosses it, microTech small behind it.'),
  // Pyro
  world('pyro-1', 'A large brown planet with a huge cyclone and a flicker of lightning in the night.'),
  world('monox', 'A large orange desert planet with cliffs and fields of dunes.'),
  world('bloom', 'A large mossy green planet with snow in the north and a bank of cloud.'),
  world('pyro-4', 'A large brown planet with a giant crater whose steep wall catches the low sun, Pyro V small behind it.'),
  world('pyro-5', 'A huge pale green gas giant with flowing bands, Ignis and Fairo small behind it.'),
  world('ignis', 'A large ash moon with glowing veins of lava, Pyro V small behind it.'),
  world('vatra', 'A large golden moon with one great branching canyon, Pyro V small behind it.'),
  world('adir', 'A large stone-grey moon torn by one huge dark rift, Pyro V small behind it.'),
  world('fairo', 'A large pale moon with a still rust-red sea that mirrors the sun, Pyro V small behind it.'),
  world('fuego', 'A large wine-red moon with a pale plain and a pair of fresh craters, Pyro V small behind it.'),
  world('vuur', 'A large moon half covered by dark lava, with bays and islands of pale ground, Pyro V small behind it.'),
  world('terminus', 'A large cold planet, white ice in the north and blue-grey land under haze below.'),
  // Nyx
  world('nyx-1', 'A large living planet with blue seas, green and sandy land and a wide band of ice.'),
  world('nyx-2', 'A huge violet gas planet with clear bands and one great whirl.'),
  world('nyx-3', 'A huge violet-blue ice giant with thin white clouds along its bands and one large dark storm.'),
  world('delamar', 'A huge uneven rock in hard light with small warm lamps in its shadow, a faint belt of ice and dust far behind.', [60, 50]),
]);

/** Each planet with its moons, as they are numbered: Pyro III is Bloom, Stanton 2c is Yela. */
const WORLDS = {
  stanton: [['hurston', 'arial', 'aberdeen', 'magda', 'ita'], ['crusader', 'cellin', 'daymar', 'yela'], ['arccorp', 'lyria', 'wala'], ['microtech', 'calliope', 'clio', 'euterpe']],
  pyro: [['pyro-1'], ['monox'], ['bloom'], ['pyro-4'], ['pyro-5', 'ignis', 'vatra', 'adir', 'fairo', 'fuego', 'vuur'], ['terminus']],
  nyx: [['nyx-1'], ['nyx-2'], ['nyx-3'], ['delamar']],
};
const all = Object.values(WORLDS).flat(2);
/** Every planet and moon cut free, for maps, rows and tiles. The globe stands in the middle with GLOBE as its radius; only the ring of Yela reaches further out. */
export const BALLS = Object.fromEntries(all.map((name) => [name, at(`ball/${name}`)]));
/** The radius of the globe in its picture, as a part of the picture's side. */
export const GLOBE = 130 / 320;
/** The five planets that may stand really large, behind one of their moons: the same pictures, only finer. */
export const LARGE = Object.fromEntries(['hurston', 'crusader', 'arccorp', 'microtech', 'pyro-5'].map((name) => [name, at(`large/${name}`)]));
/** One crate cut free, 510 x 510. */
export const CRATE = at('crate');

// --- What belongs to what ---
/** A name without its spelling: "Area 18", "area18" and "AREA-18" are the same. */
const bare = (x) => String(x ?? '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '');
const look = (list, name) => (Object.hasOwn(list, name) ? list[name] : null);

const BODIES = Object.fromEntries(all.map((name) => [bare(name), name]));
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };
/** Which planet or moon this name means, as it is called in BALLS, or null: 'microTech', 'Pyro IV', 'Pyro 4', 'Pyro II' (Monox), 'Stanton 2c', 'Yela, Crusader'. */
export function bodyOf(name) {
  const said = bare(String(name ?? '').split(/[,(]/)[0]); const [, system, number, moon] = /^(stanton|pyro|nyx)(iv|vi?|i{1,3}|[1-6])([a-f])?$/.exec(said) ?? [];
  return look(BODIES, said) ?? WORLDS[system]?.[(ROMAN[number] ?? number) - 1]?.[moon ? 'abcdef'.indexOf(moon) + 1 : 0] ?? null;
}
/** The ball for a planet or moon, as it is called in BALLS. A plain grey moon stands for one that nobody knows. */
export const ballOf = (name) => bodyOf(name) ?? 'magda';

/** The landing zones, by how their names and those of their spaceports begin, and what else has a look of its own. */
const NAMED = Object.entries({ area18: 'city-night', riker: 'city-night', lorville: 'city-works', teasa: 'city-works', newbabbage: 'city-snow', orison: 'platforms', augustdunlow: 'platforms', levski: 'rocks', grimhex: 'rocks', wikelo: 'station-rough' });
/** The city of a planet, for a spaceport that says no more than where it stands. */
const CITIES = { arccorp: 'city-night', hurston: 'city-works', microtech: 'city-snow', crusader: 'platforms', delamar: 'rocks' };
/** Places by what they are. "station" and "city" are looked at once more: it depends on where they are. */
const TYPES = {
  city: 'city', landingzone: 'city', spaceport: 'city', skyscraper: 'city-night', station: 'station', spacestation: 'station', reststop: 'station', gateway: 'gate', jumpgate: 'gate', jumppoint: 'gate', commarray: 'relay', satellite: 'relay',
  outpost: 'outpost', settlement: 'outpost', cave: 'cave', prison: 'doors', racetrack: 'cockpit', ugf: 'bunker', undergroundfacility: 'bunker', undergroundfacilityugf: 'bunker', bunker: 'bunker', fob: 'bunker', distributioncenter: 'freight', distributioncentre: 'freight',
  asteroid: 'rocks', asteroidvalidqt: 'rocks', asteroidfield: 'rocks', asteroidbelt: 'rocks', asteroidcluster: 'rocks', asteroidbase: 'rocks', belt: 'rocks', wreck: 'wreck', wrecksite: 'wreck', derelict: 'wreck',
};
/** Places whose name is all one knows of them. The first that fits counts. */
const SAYS = [
  [/\bbreaker|wreck|crash site|derelict ship/i, 'wreck'], [/gateway|jump ?(point|gate|tunnel)/i, 'gate'], [/exhang|executive hangar/i, 'lights'], [/comm(s|unications?)? array/i, 'relay'], [/\bcaves?\b/i, 'cave'],
  [/asteroid|\bbase\b|\bbelt\b|\bhalo\b|\bring\b|cluster|glaciem|keeger|^R[AM]B\b/i, 'rocks'], [/security ?(post|center|depot)|bunker|data ?center|processing center|underground|onyx|contested|lazarus/i, 'bunker'], [/distribution|logistics|shipping hub/i, 'freight'],
  [/outpost|shelter|settlement|mining (area|compound|facility)|hydroponics|\bfarms?\b/i, 'outpost'], [/^(checkmate|dudley|endgame|gaslight|megumi|orbituary|patch city|pyam|rat'?s nest|rod'?s fuel|ruin|starlight)/i, 'station-rough'], [/station|^(everus|baijini|seraphim|INS jericho|port (tressler|olisar))/i, 'station'],
];
/** The scene of a place: of its row in the data ({ name, kind, type, system, around }) or of its name alone. Null if it says nothing. */
function ofPlace(place, system) {
  const { name = null, kind, type, around, ...more } = typeof place === 'object' && place ? place : { name: place }; const near = bodyOf(around); const known = bodyOf(name);
  const found = NAMED.find(([start]) => bare(name).startsWith(start))?.[1] ?? (/gateway/i.test(name) ? 'gate' : null) ?? (known && `world-${known}`) ?? look(TYPES, bare(type)) ?? look(TYPES, bare(kind)) ?? SAYS.find(([words]) => words.test(name))?.[1] ?? (near && `world-${near}`);
  if (found === 'city') return look(CITIES, near) ?? 'city-night';
  return found === 'station' ? (bare(more.system ?? system) === 'pyro' ? 'station-rough' : 'endgame') : found;
}

/** Jobs by the groups of the game's own list, and by the kinds the wiki sorts them into. */
const JOBS = {
  battaglia: 'rocks', bountyhunter: 'fight', collection: 'freight', delivery: 'crates', hauling: 'freight', haulingstellar: 'convoy', haulinginterstellar: 'convoy', investigation: 'doors', maintenance: 'relay', mercenary: 'bunker', mining: 'mine', shipmining: 'mine',
  other: 'cockpit', priority: 'hangar', refueling: 'convoy', salvage: 'wreck', search: 'cave', wikelo: 'station-rough', assassination: 'bunker', security: 'bunker', recovery: 'crates', racing: 'cockpit',
};
/** Ways to earn money, by their kind. */
const WORK = {
  trading: 'station-rough', onfoot: 'outpost', foot: 'bunker', shipcombat: 'fight', ships: 'fight', combat: 'fight', looting: 'bunker', rescue: 'lights', crafting: 'workshop', jobs: 'city-works', exploring: 'cave', exploration: 'cave', piracy: 'convoy', bounty: 'fight',
};
/** What stands behind a page as long as nothing on it is named. Those with the quiet sky take the sky of the system they talk about. */
const PAGES = {
  home: 'home', hello: 'city-night', news: 'world-nyx-1', way: 'cockpit', guide: 'hangar', guidepath: 'gate', guideplan: 'gate', guideanswers: 'gate',
  sellworth: 'crates', sellhave: 'freight', sellrun: 'freight', sellruns: 'convoy', selltime: 'freight', sellleft: 'freight', jobs: 'freight', jobsway: 'city-works', jobsways: 'city-works',
  mine: 'mine', minescanner: 'rocks', mineplaces: 'rocks', minerefine: 'station-rough', minesell: 'freight', minewrecks: 'wreck', mineclaims: 'wreck',
  ships: 'city-night', ship: 'hangar', myship: 'hangar', parts: 'workshop', compare: 'workshop', gear: 'city-night', gearthing: 'workshop', gearweapons: 'workshop', geararmor: 'doors', gearmeds: 'space', geartools: 'workshop', blueprint: 'workshop', blueprints: 'workshop',
  progress: 'gate', progressrank: 'relay', progressranks: 'relay', progresstrade: 'station-rough', progresswikelo: 'station-rough', progresstimers: 'space', progressread: 'space', helpkeys: 'cockpit', helplaw: 'doors',
};
const SKIES = { pyro: 'stars-pyro', nyx: 'stars-nyx' };

/**
 * The scene that belongs to something, as it is called in SCENES. Say what you know; what is most exact counts: the place (its row, or only its name), the planet or moon, the kind of job, the kind of work or place, the page, the star system.
 * sceneFor({ place: 'Lorville' }) is 'city-works', sceneFor({ page: 'jobs', job: 'Salvage' }) is 'wreck', sceneFor({ page: 'places-map', system: 'Pyro' }) is 'stars-pyro', sceneFor() is 'space'.
 */
export function sceneFor(about) {
  const { page, place, kind, body, system, job } = about ?? {}; const known = bodyOf(body); const [area] = String(page ?? '').split('-'); const [group] = String(job ?? '').split(/ ?- ?/);
  const own = ofPlace(place, system) ?? (known && `world-${known}`) ?? look(JOBS, bare(job)) ?? look(JOBS, bare(group)) ?? look(WORK, bare(kind)) ?? look(JOBS, bare(kind)) ?? ofPlace({ kind }, system);
  const behind = own ?? look(PAGES, bare(page)) ?? look(PAGES, bare(area)) ?? 'space';
  return behind === 'space' ? [system, place?.system, place?.name ?? place, body].map((x) => look(SKIES, bare(x))).find(Boolean) ?? 'space' : behind;
}
