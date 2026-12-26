// What the pages of Help have in common: the kinds of trouble, an answer in the order one needs it, where it leads, and the words for trouble that the game reports.
import { DOINGS, fold, h, howOld, link, links, main, plural, steps, texts, thing, withKeys, word } from '../parts/index.mjs';

// --- Kinds ---
/** The kinds of the service in words: as an entry of the list, and as the question over its answers. */
const KINDS = {
  me: ['Me', 'What is wrong with you?'], 'my ship': ['My ship', 'What is wrong with your ship?'], travel: ['Travel', 'What went wrong on the way?'], law: ['Law', 'What is your trouble with the law?'],
  'money and shops': ['Money and shops', 'What is wrong with your money?'], jobs: ['Jobs', 'What is wrong with your job?'], 'the game itself': ['The game itself', 'What is wrong with the game?'],
};
const HOW = {
  'moving around': 'How do I get around?', 'my ship': 'How do I use my ship?', 'my character': 'How do I look after myself?', 'money and shops': 'How do I buy and sell?', cargo: 'How do I move cargo?', fighting: 'How do I fight?',
  'mining and salvage': 'How do I mine and salvage?', crafting: 'How do I craft?', 'with friends': 'How do I play with friends?',
};
export const kindName = (kind) => (kind ? KINDS[kind]?.[0] ?? `${kind[0].toUpperCase()}${kind.slice(1)}` : null);
export const kindAsks = (part, kind) => (part === 'howto' ? HOW[kind] : KINDS[kind]?.[1]) ?? null;
/** The six doors: what one finds behind them, in the order of the page. */
export const PARTS = [
  { part: 'trouble', name: 'All kinds of trouble', line: 'ship, travel, law, shops, jobs', sign: 'warn' }, { part: 'howto', name: 'How do I …?', line: 'land, refuel, sell cargo, mine', sign: 'question' },
  { part: 'friends', name: 'Playing with friends', line: 'make a party, share a job', sign: 'people' }, { part: 'mistake', name: 'Costly mistakes', line: 'what costs new players money', sign: 'coin' },
  { part: 'know', name: 'Worth knowing', line: 'insurance, crimes, waking up', sign: 'info' }, { part: 'word', name: 'What words mean', line: 'SCU, aUEC, armistice zone', sign: 'words' },
];
export const partName = (part) => PARTS.find((p) => p.part === part)?.name ?? null;
/** Our own sign for each of the eight troubles that happen most. */
export const SIGNS = { 'hurt-or-bleeding': 'drop', 'ship-gone': 'ship', 'quantum-wont-start': 'quantum', 'wanted-by-law': 'wanted', 'shop-wont-buy': 'trading', 'job-wont-finish': 'job', 'disconnected-30k': 'plug', 'injury-wont-heal': 'clinic' };
export const plain = (title) => String(title).replace(/\.$/, '');
export const answerAt = (id) => ['help', { tab: 'answer', id }];
/** What the search finds: a word, a mistake and what is worth knowing are read in their list, everything with steps on a page of its own. The sign says which kind it is. */
export const found = ({ id, part }) => (['word', 'mistake', 'know'].includes(part) ? ['help', { tab: 'list', part, id }] : answerAt(id));
export const signOf = ({ id, part }) => SIGNS[id] ?? PARTS.find((p) => p.part === part)?.sign ?? 'question';
/** What was typed, null when it is only blanks. */
export const typed = (q) => String(q ?? '').trim() || null;
/** The sign i at the end of the tabs, on the pages with answers. */
export const ABOUT = { about: 'these answers', title: 'Where the answers come from', lines: ["From the official help pages, the wiki, the game's own texts and players. Each answer names its sources and how old they are.", 'Once the game is connected, trouble it reports stands here by itself, with what to do first.'] };

/** What stands behind everything about the law: a way in and a way out. Not the five lamps, next to a CrimeStat they read like a gauge from 1 to 5. */
export const LAW = 'doors';

const SCENE = {
  me: 'bunker', 'my character': 'doors', 'my ship': 'hangar', travel: 'cockpit', law: LAW, 'money and shops': 'crates', cargo: 'freight', jobs: 'city-works', 'the game itself': 'gate',
  'moving around': 'city-night', fighting: 'fight', 'mining and salvage': 'mine', crafting: 'workshop', 'with friends': 'convoy', friends: 'convoy', mistake: 'outpost', know: 'platforms', word: 'station-rough',
};
/** The picture behind an answer and behind a list of them: that of its kind, else of its part. Without either it is the relay that takes calls for help, as on the first page. */
export const sceneBy = ({ kind = null, part = null } = {}) => SCENE[kind] ?? SCENE[part] ?? 'relay';

// --- Where an answer leads ---
const THINGS = { MedPen: 'the MedPen', OxyPen: 'the OxyPen', OpioPen: 'the OpioPen', Novikov: 'the Novikov suit', 'Jump module': 'jump modules', magazine: 'magazines', 'tractor beam': 'tractor beams', gateway: 'the gateways', spaceport: 'the spaceports' };
const OPENS = {
  search: ({ q, list }) => (q ? ['search', `Look up ${THINGS[q] ?? q}`] : list === 'stash' ? ['box', 'Where I left things'] : ['search', 'Look up an item']),
  places: ({ q }) => (q ? ['pin', `Look up ${THINGS[q] ?? q}`] : ['globe', 'Open the map']), guides: ({ id }) => ['book', `The guide ${String(id).replace(/^Guide:/, '')}`],
  keys: () => ['key', 'All keys'], ships: () => ['ship', 'Ships'], myship: () => ['ship', 'My ship'], trade: () => ['trade', 'Trade runs'], missions: () => ['job', 'Jobs'], reputation: () => ['progress', 'My ranks'], blueprints: () => ['blueprint', 'Blueprints'],
  mining: ({ tab }) => ({ areas: ['pin', 'Places to mine'], refinery: ['refinery', 'Where to refine'] }[tab] ?? ['ore', 'Look up an ore']), salvage: () => ['job', 'Salvage jobs'],
};
const NOT_MINE = new Set(['rent-ship', 'buy-ship']); // these two are about a ship one hasn't got yet, all others that lead to the ships about one's own
/** The page an answer sends one to, as a button: { sign, words, go }. */
export function leads(to, id = null) { if (!to) return null; const at = to.screen === 'ships' && !NOT_MINE.has(id) ? 'myship' : to.screen; const [sign, words] = OPENS[at]?.(to.params ?? {}) ?? ['right', 'Open it']; return { sign, words, go: [at, to.params ?? {}] }; }

// --- Words that explain themselves ---
/** What the answers say and nobody new can know, by the ids of the helper's own list of words, the strangest first. A test looks each of them up. */
export const STRANGE = [
  'armistice-zone', 'freight-elevator', 'nav-scm', 'medical-bed', 'imprint', 'local-storage', 'quantum-drive', 'guild-hall', 'contract-board', 'tractor-beam', 'jump-point', 'quantum-fuel', 'impounded', 'monitored-space', 'crimestat', 'undersuit', 'multi-tool', 'fabricator', 'refinery', 'ping', 'rmc', 'roc', 'loaner',
  'no-fly-zone', 'asop', 'oxypen', 'blueprint', 'klescher', 'issue-council', 'spectrum', 'commlink', 'guild', 'cig-rsi', 'scu', 'medpen', 'mobiglas', 'auec',
];
const FEW = 3; // more dotted lines in one answer would be a pattern
const says = (form) => new RegExp(`(?<![\\w-])${form}(?:'?s)?(?![\\w'-])`, form === form.toUpperCase() ? '' : 'i');
/** Which of them these sentences say: [{ id, name, short, forms }]. all: the rows of coachHelp(); own: the id of the word that is explained there anyway. */
export function strange(sentences, all, own = null) {
  const text = sentences.flat().filter(Boolean).join(' '); const rows = STRANGE.filter((id) => id !== own).map((id) => all.find((r) => r.id === id)).filter(Boolean);
  return rows.map(({ id, title: name, short }) => ({ id, name, short, forms: [...name.split(' and '), ...(name.match(/\b[A-Z]{3,}\b/g) ?? [])] })).filter((w) => w.forms.some((form) => says(form).test(text))).slice(0, FEW);
}
/** A function for sentences: the words answer in them when one presses them, each only where one meets it first, and never as a part of a name such as "TruHold Tractor Beam Attachment". */
export function dots(words) {
  const left = new Set(words);
  const dot = (text) => {
    if (typeof text !== 'string') return text;
    for (const w of left) for (const form of w.forms) {
      const at = says(form).exec(text); if (!at) continue; const [before, after] = [text.slice(0, at.index), text.slice(at.index + at[0].length)];
      if (/^[A-Z]/.test(at[0]) && (/^ [A-Z]/.test(after) || /[^.!?:]\s[A-Z]\S* $/.test(before))) continue;
      left.delete(w); return [dot(before), word(at[0], { of: w.name, says: w.short }), dot(after)].flat().filter((x) => x !== '');
    }
    return text;
  };
  return dot;
}

// --- One answer ---
/** An answer with what the pages show beside it: its kind, what the answers are to which it leads, and the words in it that explain themselves. all: the rows of coachHelp(). */
export function complete(a, all) {
  const of = (x) => all.find((r) => r.id === x.id) ?? {};
  return { ...a, kind: of(a).kind ?? null, strange: strange([a.steps, a.still, a.note, a.why, a.avoid], all, a.id), related: a.related.map((r) => { const { part = null, short = null } = of(r); return { ...r, part, says: part === 'word' ? short : part === 'mistake' ? 'A costly mistake' : null }; }) };
}
const LONG = 270 * 86400000; // after that a text nobody vouches for is rather old than doubtful
const doubt = (a, now) => (a.sure !== 'low' ? null : now - Math.max(0, ...a.sources.map((s) => (s.date ? Date.parse(s.date) : 0))) > LONG ? 'This may be out of date.' : 'Players disagree on this.');
const count = (text) => String(text ?? '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const ON = 18; // words that are kept for "Read on"
/**
 * An answer in the order one needs it. over: what it is about; large: the first thing to do, or the one sentence that answers; first: its number when it is step one; steps: the others, counted from `start`; later: how many of them stand behind "2 more steps";
 * also: the rest of an answer without steps; lines and more: what else helps, in view and folded; good: what is good to know, open: whether there is room for it; lead: the main button where it is not "Show it over the game"; second: the page an answer with steps sends one to, beside that; on: what one reads next; doubt: a sentence when the helper is not sure.
 * dot: its sentences with the words that explain themselves. most: so many words of it may be in view (on a page of its own 137: with the frame and the names of its pieces that stays under 200); least: so many steps always stand there.
 */
export function pieces(a, now, { most = 137, least = 6 } = {}) {
  const [one, ...others] = a.steps; const same = one != null && a.short === one; const split = /^(.+?[.?!]) (.+)$/.exec(a.short);
  const know = a.part === 'know' && split; const large = know ? split[1] : a.short; const list = same ? others : a.steps; const also = know ? split[2] : a.part === 'mistake' ? a.note : null;
  let left = most - count(a.title) - count(large) - count(also) - (a.steps.length ? 5 : 0); let shown = 0;
  for (const t of list) { if (shown >= least && count(t) > left) break; left -= count(t); shown++; }
  if (list.length - shown === 1) { if (count(list.at(-1)) <= left + 10) { left -= count(list.at(-1)); shown++; } else if (shown > least) left += count(list[--shown]); } // a button for one more step would be as long as the step
  const lines = []; const more = []; for (const t of a.still) if (!more.length && (!lines.length || count(t) <= left - ON)) { lines.push(t); left -= count(t); } else more.push(t);
  const good = a.part === 'mistake' ? null : a.note; const open = !!good && count(good) <= left - ON; if (open) left -= count(good);
  const { lead, second, rest } = goesOn(a); const on = []; for (const r of rest) if (count(r.words) <= left) { on.push(r); left -= count(r.words); }
  return { over: plain(a.title), large, first: same ? 1 : null, steps: list, start: same ? 2 : 1, shown, also, lines, more, good, open, lead, second, on, doubt: doubt(a, now), dot: dots(a.strange ?? []) };
}
const SERVERS = { host: 'status.robertsspaceindustries.com', button: { words: 'Open the status page', sign: 'out', out: true, go: 'https://status.robertsspaceindustries.com/' } };
/** Trouble in which there is no game to stand over: it threw one out, closed itself, or never opened. Its main button is the page that tells more. A test looks each of them up. */
export const NO_GAME = new Set(['disconnected-30k', 'login-error', 'long-queue', 'frozen-loading', 'game-crashes']);
const LATER = { mistake: 1, word: 2 }; // what one does stands before what others did wrong, and that before the next word
/** Where it goes on. Steps can stand over the game, so the page they lead to is the second button; without steps it is the main one, else the first answer that goes on from here. Three more follow under "Read on". */
function goesOn(a) {
  const to = leads(a.go, a.id); const all = a.related.map((r) => ({ words: plain(r.title), go: found(r), key: `on ${r.id}`, sign: 'right', id: r.id, part: r.part, says: r.says }));
  if (a.steps.length) { const servers = NO_GAME.has(a.id) && a.steps.some((t) => t.includes(SERVERS.host)) ? SERVERS.button : null; const lead = NO_GAME.has(a.id) ? servers ?? to : null; return { lead, second: lead === to ? null : to, rest: all.slice(0, 3) }; }
  const next = all.toSorted((x, y) => (LATER[x.part] ?? 0) - (LATER[y.part] ?? 0))[0]; const lead = to ?? (next?.part === 'mistake' ? { ...next, words: 'What goes wrong there' } : next) ?? null;
  return { lead, second: null, rest: all.filter((r) => to || r !== next).slice(0, 3) };
}
/** The large words of an answer. Step one stands without its number: a bare "1" before "Hold [4]" reads like a second key. The card below goes on with "Then" and a 2. */
export const largeOf = (p) => withKeys(p.large, { size: 40 });
/** "No MedPen on the wheel? Press [I] and look …": the question is what one looks for, so it stands out: [question, rest]. */
const asked = (text) => /^(.{3,80}?\?) (.+)$/.exec(text)?.slice(1) ?? [];
const line = (text, dot) => { const [q, rest] = asked(text); return q ? { bold: withKeys(dot(q)), words: withKeys(dot(rest)) } : withKeys(dot(text)); };
/** What else helps, line by line; what is too much for one look stands behind a fold that says how much it holds. */
export const stillOf = (p) => { const more = p.more.map((t) => line(t, p.dot)); return [texts(p.lines.map((t) => line(t, p.dot))), more.length > 0 && fold({ words: `${plural(more.length, 'more thing')} to try`, key: 'still', look: 'head' }, () => texts(more))]; };
/** What a step is about, by its words: a drawing only where it shows what the sentence says. The first that fits, and each one once in an answer. */
const SHOWS = [
  ['pen', /\bMedPens? |OxyPen|inject|MedPen\./], ['heal', /medical bed|lie down on the bed|^Go to a (?:hospital|clinic)|Go to a clinic/], ['lift', /freight elevator|Raise Elevator/], ['refuel', /both fuels|Refueling|or refuel/], ['repair', /Choose Repair/], ['tractor', /tractor beam|MaxLift/], ['rifle', /^Take a weapon|to draw a weapon/],
  ['magazine', /magazines? /], ['pack', /\bbackpack(?! things)/], ['helmet', /\bhelmet (?:off|back)/], ['suit', /undersuit/], ['armor', /armor, a helmet/], ['food', /\bfood\b/], ['turret', /\bturret/], ['missile', /a missile,/], ['escape', /straight away from|and get away until/], ['thruster', /thrusters/], ['jump', /jump module/], ['part', /^Buy a part/],
  ['land', /^Land |there and land|let the ship land/], ['locker', /storage kiosk|into local storage|Storage Access/], ['terminal', /terminals? |terminals?\.|terminal,|trade kiosk|shop screen|shop's screen|rental screen|at its screen|check-in screen/], ['wait', /^Wait|\bwait (?:until|for)|Wait until/], ['wallet', /[Pp]ay (?:All )?Fines?\b|and pay with|open Wallet|Wallet app/],
  ['quantum', /quantum drive|jump starts/], ['gate', /jump point|through the rings/], ['door', /hangar doors/], ['shuttle', /train or shuttle|spaceport train/], ['fly', /^(?:Fly|Climb|Travel)|lift off|to rise\.|fly out/], ['way', /[Ff]ollow (?:the (?:marker|signs|marked)|signs)|set (?:a|the) route/], ['map', /\bmap\b|open Maps/i],
  ['take', /[Tt]ake (?:such )?a (?:job|contract)|Accept Contract|Accept a job|[Oo]pen Contracts|open the Contracts app|salvage job/], ['radar', /\bping\b|let go, to see|release Tab/], ['scan', /\bscan(?:ning)?\b/], ['beam', /the laser|start the beam/], ['wreck', /wreck/], ['gems', /\bgems\b|crystals/], ['rock', /\brocks?\b/], ['moon', /\bmoon\b/],
  ['fabricator', /fabricator/], ['blueprint', /[Bb]lueprint/], ['refinery', /refinery/], ['crate', /\bcrates\b|\bboxes\b/], ['badge', /\branks?\b/], ['key', /new key/], ['talk', /\bchat\b|microphone|[Aa]sk (?:them|your|every|the player|there)|call the landing service/], ['read', /^Read|(?:,| and) read\b/],
];
export function sketches(list) { const seen = new Set(); return list.map((t) => { const name = SHOWS.find(([x, words]) => !seen.has(x) && words.test(t))?.[0] ?? null; seen.add(name); return !name || DOINGS.includes(name) ? name : thing(name); }); }
/** The steps as numbered lines; more goes to steps(). drawn: each with a drawing of what it is about, where at least every second one has one. */
export const stepsOf = (p, { drawn = false, ...more } = {}) => { const all = drawn ? sketches(p.steps) : []; const draw = all.filter(Boolean).length * 2 >= p.steps.length ? all : []; return steps({ look: draw.length ? 'drawn' : 'short', rows: p.steps.map((t, i) => { const [q, rest] = asked(t); return { title: p.dot(q ?? t), line: rest && p.dot(rest), draw: draw[i] }; }), start: p.start, later: p.shown, about: 'What to do', key: 'steps', ...more }); };
/** Where an answer comes from, each a page in the browser: "Official help: Healing and Medical Treatment", and the month it is from. */
export const sourcesOf = (a) => links(a.sources.map((s, i) => ({ words: [s.title.replace(/^Guide:/, ''), s.date && h('span.quiet', ` ${month(s.date)}`)], sign: null, out: true, go: s.url, key: `source ${i}` })));
const month = (date) => new Date(`${date}T12:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

// --- Guides ---
/** The sign i at the end of the tabs, where one reads. */
export const GUIDES = { about: 'the guides', title: 'Where the guides come from', lines: ['They are pages from the Star Citizen Wiki, which players write.', 'A page is saved once you open it, so it still works when the wiki is down.'] };
/** The groups of guides: the one to begin with, and the picture that stands for the group, on its card and behind its guides. */
const LEADS = {
  'Getting started': ['Guide:New Player Guide', 'home'], Travel: ['Guide:Quantum Travel', 'gate'], 'Making money': ['Trading', 'freight'], 'Fighting and ranks': ['Bounty hunting', 'fight'],
  'Big activities': ['Contested Zones', 'station-rough'], 'Other ways to play': ['Arena Commander', 'cockpit'], 'When something breaks': ['Guide:Connection Troubleshooting', 'relay'],
};
/** The group that stands open on Guides next: that of the guide one looked at last, or the one that helps with the answer one came from. */
export const near = { group: null };
export const nearTo = (kind) => { near.group = kind === 'the game itself' ? 'When something breaks' : null; };
/** [title of the guide to begin with, name of the picture], or [] for a group nobody has picked for yet. */
export const leadOf = (group) => LEADS[group] ?? [];

// --- On the card over the game ---
/** Whether the game is there and tells: only then stands something over it now. */
export const hears = (game) => ['playing', 'menu', 'loading', 'soon', 'other'].includes(game?.state);
/** Whether the line to the game still has to be set up: it is off or has no passphrase, or nothing ever came over it. A game that told something before is only closed. */
export const unconnected = (game, you) => ['off', 'key', 'wrong', 'unset'].includes(game.state) || (!hears(game) && game.state !== 'calling' && ['money', 'crime', 'ship'].every((x) => you.told?.[x] == null));
/** What the button needs to know: { lent: the id of the answer that stands on the card, or null, up: whether the game is there }. */
export const cardOf = async (view) => { const [lent, game] = await Promise.all([view.call('lent'), view.call('game')]); return { lent: lent?.id ?? null, up: hears(game) }; };
const BORDERLESS = 'Run the game in borderless window mode, or Windows will not draw it there.'; let told = false; // once is enough
/** It lends an answer the small card over the game, and once it stands there, the way to give the card back stands under it. What one follows goes on meanwhile. */
export function over(view, id, { lent, up }) {
  const stop = () => view.call('unfollow', { kind: 'answer' }); const show = async () => { await view.call('follow', { kind: 'answer', id }); if (!told && view.form !== 'narrow') { told = true; view.toast(BORDERLESS); } };
  return lent !== id ? [main({ words: 'Show it over the game', sign: 'over', go: show })] : [main({ words: up ? 'Shown over the game' : 'Comes up in the game', sign: 'over', pressed: true, go: stop }), link({ words: 'Stop this way', sign: 'close', key: 'stop', go: stop })];
}
/** In a small window that note would lie on the steps. There it is a line under the button, as long as the answer stands on the card. */
export const borderless = (view, id, { lent }) => view.form === 'narrow' && lent === id && h('p.quiet', BORDERLESS);
/** The main button of an answer and what belongs under it: the card over the game, or the page it leads to. */
export const begin = (view, a, p, card) => (p.lead ? [main(p.lead.out ? { ...p.lead, hint: 'Opens in your browser', go: () => view.call('openLink', p.lead.go) } : p.lead)] : p.steps.length ? over(view, a.id, card) : []);

// --- Trouble that the game reports ---
const NAMES = { 'jump fuel': 'Quantum fuel' };
const upper = (t) => `${t[0].toUpperCase()}${t.slice(1)}`;
/** One line of first() as Home says it: { words, button }. */
export function trouble(x, now) {
  if (x.kind === 'down') return { words: `You were knocked out ${howOld(x.at, 'ago')}`, button: 'Get back up' };
  if (x.kind === 'dead') return { words: `You died ${howOld(x.at, 'ago')}${x.path ? ` near ${x.path.split(', ')[0]}` : ''}`, button: 'Get my things back' };
  if (x.kind === 'wanted') return { words: `You are wanted: CrimeStat ${x.crime}`, button: 'Clear my name' };
  return { words: `${NAMES[x.what] ?? upper(x.what)} is down to ${Math.round(x.share * 100)}%`, button: 'What to do' };
}
export const TROUBLE = new Set(['down', 'dead', 'wanted', 'low']);

/** How often what is fetched anew: [what, how often, the lists]. A test holds the hours against those of the lists. */
export const OFTEN = [
  ['Cargo prices', 'every 2 hours', 2, ['uexCommodityPrices']], ['Item and raw ore prices', 'every 6 hours', 6, ['uexItemPrices', 'uexRawPrices']], ['Ship and fuel prices', 'once a day', 24, ['uexVehicleBuy', 'uexVehicleRent', 'uexFuel']],
  ['Shops and places', 'every 2 to 3 days', 72, ['uexTerminals', 'uexCities', 'uexStations', 'uexOutposts', 'uexPoi', 'cstoneIndex']], ['Jobs, blueprints and ship parts', 'once a week', 168, ['wikiMissions', 'wikiBlueprints', 'wikiComponents', 'wikiVehicles']],
  ["Gear, keys and crimes, from the game's files", 'once a week', 168, ['gameKit', 'gameKeys', 'gameLaw', 'gameLoot', 'gameMap']], ['Places to mine, and ranks', 'once a month', 720, ['wikiPlaces', 'wikiFactions']],
];
