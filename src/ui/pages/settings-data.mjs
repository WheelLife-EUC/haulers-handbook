// Where the data comes from: how fresh is what I see, and who says so? Thirteen kinds of data under the four that deliver them, each as old as its oldest list, and the button that gets everything anew.
import { age, answer, block, card, day, empty, fold, h, howOld, link, num, oldest, tag, texts } from '../parts/index.mjs';
import { ask, beside, getter, here, named, patchOf, pricesOf, same, trouble } from './shared-settings.mjs';

export const title = 'Where the data comes from';
export const every = 60;
export const load = (view) => ask(view, true);
export const live = same;

/** Who delivers what. Every list of the service stands behind exactly one row; one that is on none yet gets a row of its own. */
const FROM = [
  ['uex', 'From players, by UEX', 'https://uexcorp.space/', [
    ['Cargo prices', 'uexCommodityPrices', 'uexCommodities'], ['Item prices', 'uexItemPrices', 'uexCategories'], ['Ship prices and rentals', 'uexVehicleBuy', 'uexVehicleRent', 'uexVehicles'],
    ['Raw ore prices and refineries', 'uexRawPrices', 'uexRefineryYields', 'uexRefineryCapacities', 'uexRefineryMethods'], ['Fuel prices', 'uexFuel'],
    ['Shops and places', 'uexTerminals', 'uexCities', 'uexStations', 'uexOutposts', 'uexPoi', 'uexJumpPoints'],
  ]],
  ['cstone', 'From CStone', 'https://finder.cstone.space/', [['Which shop sells which item', 'cstoneIndex']]],
  ['wiki', 'From the Star Citizen Wiki', 'https://api.star-citizen.wiki/', [
    ['Ships and ship parts', 'wikiVehicles', 'wikiComponents'], ['Blueprints', 'wikiBlueprints'], ['Jobs, ranks and Wikelo trades', 'wikiMissions', 'wikiFactions', 'wikiJobs'], ['Ores and where they are', 'wikiCommodities', 'wikiPlaces'],
  ]],
  ['github', "From the game's files", 'https://github.com/voidput/sc-gamedata-dumps', [
    ['Keys, crimes, gear, loot, flights', 'gameLoot', 'gameKeys', 'gameLaw', 'gameKit', 'gameMap'], ['What the newest patch changed', 'gameUpdate', 'uexVersion', 'wikiVersion'],
  ]],
];
const LISTED = new Set(FROM.flatMap(([, , , kinds]) => kinds.flatMap(([, ...names]) => names)));
const THANKS = [
  ['UEX', 'https://uexcorp.space/', 'prices, shops, places and refineries, reported by players.'], ['CStone', 'https://finder.cstone.space/', 'which shop sells which item.'],
  ['Star Citizen Wiki', 'https://api.star-citizen.wiki/', 'stats, blueprints, jobs, ranks and where ores lie.'], ['starcitizen.tools', 'https://starcitizen.tools/', 'guides, descriptions and pictures. Its texts are shared under CC BY-SA 4.0.'],
  ['voidput/sc-gamedata-dumps', 'https://github.com/voidput/sc-gamedata-dumps', 'the numbers in the newest game files and where loot is found. A non-commercial fan project.'], ['Azharran/sc-unpacked-data', 'https://github.com/Azharran/sc-unpacked-data', 'the words in the newest game files.'],
  ['RSI status page', 'https://status.robertsspaceindustries.com/', 'whether the servers are up.'],
];
/** The rows of one site: [{ name, at (null as long as one of its lists is missing), comes, failed, lists }]. Only what its own site didn't answer marks a row. */
function kindsOf(host, sources) {
  const listed = FROM.find(([id]) => id === host)[3]; const more = sources.filter((s) => s.host === host && !LISTED.has(s.name)).map((s) => [s.label, s.name]);
  return [...listed, ...more].map(([name, ...names]) => { const lists = sources.filter((s) => names.includes(s.name)); return { name, lists, at: lists.some((s) => s.savedAt == null) ? null : oldest(lists.map((s) => s.savedAt)), comes: lists.some((s) => s.savedAt == null && s.loading), failed: lists.some((s) => s.error && s.host === host) }; }).filter((k) => k.lists.length);
}
/** Which patch the numbers are from, the whole story. */
function patches({ game, wiki, update }) {
  const old = wiki?.split('-')[0];
  if (update?.newer) return `Numbers, jobs, ranks, blueprints and trades are from patch ${update.patch} (${update.channel === 'HOTFIX' ? 'hotfix of ' : ''}${day(update.date)}).${old ? ` The pay that some jobs list, enemy counts, tractor beams and long texts are still from ${old}, until the wiki catches up.` : ''}`;
  return old ? `Stats, blueprints and jobs are from patch ${old}, the newest the wiki has.${game && game !== old ? ` The game itself is on ${game}.` : ''}` : 'Nothing has been loaded from the wiki yet.';
}

export function draw(view, d) {
  const { sources, versions } = d; const undone = trouble(sources); const old = pricesOf(sources); const all = sources.length; const first = here(sources) < all && sources.some((s) => s.loading); const patch = patchOf(versions);
  const state = (at, comes, failed) => (failed ? tag(`${at == null ? 'not yet' : howOld(at, 'row')}, the last try failed`, { sign: 'warn', tone: 'care' }) : comes ? 'on its way' : at == null ? 'not yet' : first ? 'here' : age(at, { look: 'full', how: 'row' }));
  const kind = (site) => (k) => fold({ words: k.name, look: 'head', gist: state(k.at, k.comes, k.failed && !undone?.all) }, () => [
    texts(k.lists.map((s) => [s.label, ', ', s.savedAt == null ? 'not yet' : howOld(s.savedAt), s.error && !undone?.all ? ', the last try failed' : ''])), link({ words: `See it at ${site.replace(/^https:\/\/([^/]+).*$/, '$1')}`, sign: null, out: true, go: site }),
  ]);
  const from = (host) => { const [, words, site] = FROM.find(([id]) => id === host); return { title: words, parts: kindsOf(host, sources).map(kind(site)) }; };
  const wide = view.form === 'wide'; const from5 = patch && (() => block({ title: `Game data from ${patch}${versions.update?.newer ? `, ${day(versions.update.date)}` : ''}`, parts: versions.update?.newer && link({ words: 'What is new', go: ['news', {}] }) })); // it stands over all cards, also where they stand two and two
  const two = (one, other) => () => card({ ...from(one), parts: [h('div', from(one).parts), block({ ...from(other), parts: [h('div', from(other).parts)] })] });
  return {
    ...beside(view, d, 'data'),
    right: [
      () => (first ? empty({ at: 'scene', words: `Getting your data: ${num(here(sources))} of ${num(all)} lists are here`, line: 'The first time takes about half a minute.', done: here(sources), of: all })
        : answer({ at: 'scene', level: 1, words: undone ? undone.words : old ? `Your prices are ${old}` : 'There are no prices yet', lines: [undone ? undone.line : 'New ones come by themselves, cargo prices every two hours.'] })),
      !first && (() => getter(view, sources, undone ? 'Try now' : 'Get everything again')),
      wide && from5,
    ],
    cards: [
      !wide && from5, two('uex', 'cstone'), two('wiki', 'github'),
      patch && (() => fold({ words: 'Which numbers are older than the patch?' }, () => h('p', patches(versions)))),
      () => h('p', link({ words: 'What updates by itself', sign: 'again', go: ['settings', { tab: 'auto' }] })),
      () => fold({ words: 'Thanks to' }, () => texts([...THANKS.map(([name, go, what]) => [link({ words: name, sign: null, out: true, go }), ': ', what]), h('span.quiet', 'Unofficial fan tool, neither endorsed nor supported by Roberts Space Industries or Cloud Imperium Games.')])),
    ],
  };
}

/** The kinds of data by their names and by those of the lists behind them, then everything else in Settings. */
export function find(text, view, data) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean); const kinds = data ? FROM.flatMap(([host, who]) => kindsOf(host, data.sources).map((k) => ({ ...k, who }))) : [];
  const found = [...kinds.filter((k) => words.every((w) => [k.name, k.who, ...k.lists.map((s) => s.label)].join(' ').toLowerCase().includes(w))).map((k) => ({ name: k.name, sign: 'globe', line: `${k.who}, ${k.at == null ? 'not here yet' : howOld(k.at)}`, address: ['settings', { tab: 'data' }] })), ...named(text)];
  return found.length ? found : { rows: [], none: 'No kind of data is called that.' };
}
