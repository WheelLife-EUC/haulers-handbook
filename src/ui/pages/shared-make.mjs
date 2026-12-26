// What the pages of making say in the same words: make it or buy it, what one part has over another, what goes in, how one comes by the blueprint.
// Every rule and every number comes from the service (data/blueprints.js there). Here nothing is worked out again, it only gets its words.
import { a, age, and, bars, besides, block, few, filled, h, howOld, note, num, oldest, OPEN_JOB, plural, rows, short, start, thingOf, UNKNOWN, way, wayTo, where, who } from '../parts/index.mjs';
import { at } from './shared-gear.mjs';
import { shipOf, SLOT_OF } from './shared-ships.mjs';

// --- What goes in ---
/** "0.5 SCU", "3 pieces": how much of one thing goes in. */
const amount = ({ scu, count }) => (scu != null ? `${num(scu)} SCU` : count != null ? plural(count, 'piece') : '');
const needs = ({ scu, count, name }) => [scu != null ? `${num(scu)} SCU` : num(count), name].filter(Boolean).join(' ');
/** "7,587 aUEC and 3 Dolivine": what one costs to make, with what no shop has. */
const costOf = ({ make, missing }) => and([(make > 0 || !missing.length) && `${num(make)} aUEC`, ...missing.map(needs)]);
/** "costs 7,587 aUEC and 3 Dolivine", "takes 0.02 SCU Ouratite" where nothing of it has a price. */
const takes = (m) => `${m.make > 0 ? 'costs' : 'takes'} ${costOf(m)}`;
/** "a quantum drive", "leg armor". */
export const kind = ({ what }) => { const w = what.toLowerCase(); return /armor|wear|cargo/.test(w) ? w : a(w); };
/** "Quantum drive 2": the kind with the size a slot asks for. */
export const sized = ({ what, size }) => [what, size].filter((x) => x != null && x !== '').join(' ');

// --- One part beside another ---
/** What the better of two parts has over the other and what the worse one, by the name the service gives a number. {} is where the share goes: "is 7% faster". */
const HAS = {
  Speed: ['jumps {}faster', 'jumps {}slower'], 'Spool time': ['starts {}sooner', 'takes {}longer to start'], Cooldown: ['is ready again {}sooner', 'is ready again {}later'], 'Fuel use': ['needs {}less fuel', 'needs {}more fuel'],
  'Shield HP': ['is {}stronger', 'is {}weaker'], Regen: ['comes back {}faster', 'comes back {}slower'], 'Delay after damage': ['starts to come back {}sooner', 'starts to come back {}later'], Power: ['gives {}more power', 'gives {}less power'], Cooling: ['cools {}more', 'cools {}less'],
  'IR sensitivity': ['notices heat {}better', 'notices heat {}worse'], 'EM sensitivity': ['notices running ships {}better', 'notices running ships {}worse'], 'Aim assist from': ['helps to aim from {}farther away', 'helps to aim from {}less far away'],
  DPS: ['does {}more damage a second', 'does {}less damage a second'], 'DPS over 60s': ['does {}more damage in a minute', 'does {}less damage in a minute'], 'Damage per shot': ['does {}more damage a shot', 'does {}less damage a shot'], Range: ['reaches {}farther', 'reaches {}less far'], 'Shot speed': ['has {}faster shots', 'has {}slower shots'],
  Damage: ['does {}more damage', 'does {}less damage'], 'Lock time': ['locks on {}sooner', 'locks on {}later'], 'Lock range': ['locks on from {}farther away', 'locks on from {}less far away'], 'Max power': ['is {}stronger', 'is {}weaker'],
  Pull: ['pulls {}harder', 'pulls {}less'], 'Full strength to': ['keeps its force {}farther out', 'loses its force {}sooner'], 'Scraping speed': ['scrapes {}faster', 'scrapes {}slower'], 'Beam width': ['has a {}wider beam', 'has a {}narrower beam'], 'Material kept': ['keeps {}more of the material', 'keeps {}less of the material'],
  Missiles: ['holds {}more missiles', 'holds {}fewer missiles'], 'Missile size': ['takes {}larger missiles', 'takes {}smaller missiles'], 'Max angle': ['has a {}wider angle', 'has a {}narrower angle'], 'Best range': ['works from {}farther away', 'works from {}less far away'], Extraction: ['extracts {}faster', 'extracts {}slower'], 'Extraction power': ['extracts {}faster', 'extracts {}slower'], 'Mining laser power': ['gives {}more power', 'gives {}less power'],
  'Rock resistance': ['makes rocks {}easier to heat', 'makes rocks {}harder to heat'], Instability: ['keeps rocks {}calmer', 'makes rocks {}wilder'], 'Green zone size': ['has a {}wider green zone', 'has a {}smaller green zone'], 'Green zone charge speed': ['fills the green zone {}faster', 'fills the green zone {}slower'], 'Waste rock collected': ['brings {}less waste', 'brings {}more waste'], 'Module slots': ['takes {}more modules', 'takes {}fewer modules'],
};
/** The same without its share, "jumps faster", and what the best of three does, "jumps fastest". */
export const over = (label) => (HAS[label]?.[0] ?? `has the better ${label.toLowerCase()}`).replace('{}', '');
export const most = (does) => does.replace(/^has (?:an? )?(?=\w+er\b)/, 'has the ').replace(/\bmore\b/, 'the most').replace(/\bless\b(?= \w)/, 'the least').replace(/\bless\b/, 'least').replace(/\bbetter\b/, 'best').replace(/\b(calm|cheap|easi|farth|fast|hard|high|larg|quick|soon|strong|thick|wid)er\b/, '$1est');
const share = (gain) => { const n = Math.round(Math.abs(gain) * 100); return n ? `${num(n)}% ` : 'a little '; };
/** A pair of parts in words, out of numbers whose gain says how much better the other one is: { better: ['is 7% faster', 'starts up sooner'], worse: ['needs more fuel'] }. Only the first number, for which one buys such a part, has its share. */
export function pair(numbers = []) {
  const say = (side) => numbers.flatMap((n, i) => (Number.isFinite(n.gain) && (side ? n.gain < 0 : n.gain > 0) ? [(HAS[n.label]?.[side] ?? `has the ${side ? 'worse' : 'better'} ${n.label.toLowerCase()}`).replace('{}', i ? '' : share(n.gain))] : []));
  return { better: say(0), worse: say(1) };
}

// --- Make it or buy it ---
/** The part to buy in its place: the better one that My ship names, else the cheapest that is as good. Null when it is the thing itself. And what a shop asks for it, for one. */
export const rival = (m) => (m.answer === 'better' ? m.better : m.instead) ?? null;
const deal = (m) => (m.answer === 'better' ? m.better.offer : m.shop);
/** What the rival has over it and what it lacks. `than` may hold the numbers of the one My ship names while the answer is about a cheaper one. */
const beside = (m) => (m.than && m.than.id === rival(m)?.id ? pair(m.than.numbers) : { better: [], worse: [] });
/** "It jumps 7% faster and starts sooner, but needs more fuel." As good is only what is better in nothing. */
const against = (m, who = 'It') => { const { better, worse } = beside(m); return `${who} ${better.length ? and(better.slice(0, 2)) : 'is as good'}${worse.length ? `, but ${worse[0]}` : ''}.`; };
/** The same where the large line has said the first of it already. */
const also = (m) => { const { better: [one, two], worse } = beside(m); return !one ? against(m) : two ? `It also ${two}${worse.length ? `, but ${worse[0]}` : ''}.` : worse.length ? `But it ${worse[0]}.` : null; };
/** The part does not go into the own ship, or nobody has said yet which ship that is. */
const misfit = (m) => { const mine = m.ship && `your ${m.ship.name}`; if (m.fits === false && mine) return { large: `Too large for ${mine}.`, small: `Too small for ${mine}.`, none: `${start(mine)} has no place for it.` }[m.misfit] ?? `It does not fit ${mine}.`; return !m.ship && m.size != null && SLOT_OF[m.what] ? `Only for ships that take size ${num(m.size)}.` : null; };
/** What the player cannot pay yet: the shop where buying is the answer, else the materials with the machine. */
const lacks = (m, money) => { const cost = DEALS.includes(m.answer) ? deal(m)?.price : m.make > 0 ? m.make + (m.machine ?? 0) : null; return money != null && cost > money && `${num(cost - money)} aUEC are missing.`; };
const DEALS = ['buy', 'nojob', 'better', 'machine'];
/** "at ARC-L4, 3 min away", "at Cubby Blast, here in Area 18": as the pages of the gear say it. */
export const spot = (o) => at(o);
/** The way to a shop that has a thing, with the thing on the list there. */
const shopOf = (offer, id, count = 1) => ({ words: wayTo(offer, 'Show the shop'), sign: 'route', go: ['way', { place: offer.place, system: offer.system, buy: { id, count } }] });
const machineWords = (m) => (m.machine == null ? 'a fabricator' : m.machine ? `a fabricator, ${num(m.machine)} once` : '');
/** Do the boxes hold more than goes in? Then the price is for many, and that has to be said. */
const spare = (m) => m.lasts > 1;
const boxes = (m) => (spare(m) ? ` Shops sell materials only in whole boxes, these last for ${num(m.lasts)}.` : '');
/** What making would save, and what stands in its way as long as there is no fabricator. A price that is missing promises nothing. */
const gain = (m) => (m.saves == null ? `Making one ${takes(m)}, and you need ${machineWords(m)}.` : `Making saves ${num(m.saves)} each, but ${m.machine == null ? 'you need a fabricator first' : `a fabricator costs ${num(m.machine)} once`}.`);
/** "You dig the Hadanite yourself, no shop sells it." How much of it stands in the large line. */
const unsold = ({ missing }) => (missing.every((i) => i.ore) ? `You dig the ${and(missing.map((i) => i.name))} yourself, no shop sells ${missing.length > 1 ? 'them' : 'it'}.` : `No shop sells ${and(missing.map((i) => i.name))}.`);
/** Why it is better to buy, or what making saves: one or two short sentences. brief: less, for the place beside a list. sum: the bars below have the numbers. */
function why(m, brief, sum) {
  const other = rival(m); const cost = m.make == null ? null : costOf(m); const known = m.missing.length > 0 && m.make >= deal(m)?.price; // what is known of it costs more already
  if (m.answer === 'better') return [also(m), !brief && cost != null && `Making one costs ${cost}${m.machine === 0 ? '' : `, and you need ${machineWords(m)}`}.`];
  if (m.answer === 'nojob') return [other && against(m), brief || cost == null ? 'Nobody knows which job gives the blueprint.' : `Making one would cost ${cost}, but nobody knows which job gives the blueprint.`];
  if (m.answer === 'machine') return [other && against(m), gain(m)];
  if (m.answer === 'buy') return cost == null ? [other && against(m), !brief && 'No materials are listed for making one.'] : [other && against(m), known ? `Making one costs over ${num(m.make)}.` : m.missing.length ? `Making one ${takes(m)}, so it can't save much.` : m.saves > 0 && !brief ? `Making one costs ${cost}, so it saves only ${num(m.saves)}.` : `Making one costs ${cost}.${boxes(m)}`];
  const from = m.shop && (other ? against(m, `The ${other.name} from the shop`) : `A shop ${m.shop.here ? 'here ' : ''}asks ${num(m.shop.price)}.`);
  return [from, m.missing.length ? unsold(m) : sum || m.saves == null ? null : `You save ${num(m.saves)}${m.machine ? `, and still ${num(m.after)} after you have bought a fabricator` : ''}.`];
}
/** What stands between the player and the blueprint, over an answer that says to make it. */
const stands = ({ owned, first: f }) => (owned ? 'You have the blueprint' : f?.what !== 'blueprint' ? null : !f.job ? 'Nobody knows which job gives it' : { yes: 'You can get this one', likely: 'You can get this one', ask: /\brank\b/.test(f.job.miss ?? 'rank') ? 'Your rank is not known yet' : 'Check first if you can take the job', no: 'One thing is missing' }[f.job.can] ?? null);
/**
 * The one answer about making a thing: what the large line says, why, and what to press. m is what weigh() answers. `it` stands where the name is right above; with { name: true } the name is in the line. brief: one sentence of why instead of all. sum: the bars of sums() stand below, so what it saves is not said twice. money: what the player has.
 * { by, words, number, unit, rest, lines, notes: those of the lines that warn, main: { words, sign, go } | null }
 */
export function answerOf(m, { name = false, sum = false, brief = sum, money = null } = {}) {
  const other = rival(m); const it = name ? a(m.name) : 'it'; const shop = deal(m); const crime = m.first?.job?.illegal && !m.owned && 'The job that gives the blueprint is illegal.'; const all = (...says) => [...says, crime].flat().filter(Boolean);
  if (m.answer === 'fitted') return { words: m.fitted.id === m.entryId ? `Your ${m.ship?.name ?? 'ship'} has one already` : `Buy nothing, the ${m.fitted.name} in your ship is as good`, lines: all(m.make > 0 && !m.missing.length && `Making one costs ${costOf(m)}.${boxes(m)}`), main: { words: 'See my ship', sign: 'ship', go: ['myship', {}] } };
  if (DEALS.includes(m.answer)) { const [one] = m.answer === 'better' ? beside(m).better : [];
    return { words: one ? `Buy ${a(other.name)}, it ${one}, for` : `Buy ${other ? `${a(other.name)} instead` : it} for`, number: num(shop.price), unit: 'aUEC', rest: spot(shop), notes: all(lacks(m, money)), lines: all(age(shop, { look: 'full' }), lacks(m, money), !other && misfit(m), why(m, brief, sum)), main: shopOf(shop, other?.id ?? m.entryId) }; }
  if (m.answer === 'get') { const got = comeBy(m.get, m); return { ...got, lines: [...got.lines, m.get?.how === 'nobody' ? null : 'Nobody knows which job gives the blueprint.'].filter(Boolean) }; }
  if (m.answer === 'now') return { words: `Make ${it} now`, lines: [`It takes ${span(m)} at your fabricator.`, m.shop ? h('span', `A shop asks ${num(m.shop.price)}, `, age(m.shop), '.') : 'No shop sells it.'], main: null };
  const less = m.missing.map(needs); const bench = m.machine === 0 ? null : m.machine == null ? 'plus a fabricator' : `plus ${num(m.machine)} once for a fabricator`;
  const made = m.make == null ? { words: `Make ${it} yourself` } : m.make > 0 ? { words: `Make ${it} for`, number: num(m.make), unit: 'aUEC', rest: [less.length > 0 && `${less.length > 1 ? 'plus' : 'and'} ${and(less)}`, bench, m.answer === 'make' && m.shop && `instead of ${num(m.shop.price)}`].filter(Boolean).join(', ') || null } : { words: `Make ${it} from ${and(less.length ? less : ['what you have'])}`, rest: bench };
  const old = oldest([m.old, m.answer === 'only' ? null : m.shop, m.machine ? m.fabricator?.offer : null]);
  return { by: stands(m), ...made, notes: all(old && age(old, { look: 'full' }), lacks(m, money), misfit(m)), lines: all(old && age(old, { look: 'full' }), lacks(m, money), misfit(m), m.answer === 'only' ? [noShop(m), m.missing.length > 0 && (m.missing.every((i) => i.ore) ? `You dig the ${and(m.missing.map((i) => i.name))} yourself.` : `${and(m.missing.map((i) => i.name))} ${m.missing.length > 1 ? 'are' : 'is'} in no shop either.`)] : why(m, brief, sum)), main: first(m) };
}
/** No shop has one with a price that counts: which reason, and what else there is. */
function noShop({ get, make }) {
  const how = { old: () => `The only report from a shop is ${howOld(get.offer.updatedAt).replace(/, old$/, ' old')}: ${num(get.offer.price)} at ${short(get.offer)}.`, listed: () => 'Shops have it, but nobody has reported a price.', soldout: () => 'The shops that had it are sold out.', find: () => 'No shop sells it. You can also find one as loot.', job: () => `No shop sells it. ${get.job?.from ?? 'A job'} also gives one for a job.`, trade: () => 'No shop sells it. Wikelo also trades one.' }[get?.how];
  return [how ? how() : 'No shop sells it.', make == null && 'No materials are listed for it.'].filter(Boolean).join(' ');
}
/** What is missing first, as a press: the job that gives the blueprint, the material that lies nearest, the fabricator. Null when all of it is there. */
export function first({ first: f }) {
  if (!f) return null;
  if (f.what === 'blueprint') return f.job ? { words: `See the ${trade(f.job) ? 'trade' : 'job'} that gives it`, sign: trade(f.job) ? 'swap' : 'job', go: jobPage(f.job) } : null;
  if (f.what === 'fabricator') return f.offer ? { ...shopOf(f.offer, f.id), words: f.offer.here ? 'Show the shop' : `Buy a fabricator at ${short(f.offer)}` } : null;
  return f.offer ? shopOf(f.offer, f.entryId, f.load ?? f.count) : mine(f);
}
/** A material that no shop has: where it is mined, else its page. */
export const mine = ({ name, ore, entryId }) => (ore ? { words: `See where to mine ${name}`, sign: 'ore', go: ['mine', { tab: 'ore', id: ore.key }] } : entryId ? { words: `See how to get ${name}`, sign: 'loot', go: ['gear', { id: entryId }] } : null);

/** How to come by a thing that nobody makes and no shop has for a price: the words of howToGet(). */
function comeBy(get, { name, entryId }) {
  const open = { words: `Open the ${name}`, sign: 'right', go: ['gear', { id: entryId }] }; const { how, offer, job, find, trade } = get ?? {};
  if (how === 'old') return { words: 'Buy it for about', number: num(offer.price), unit: 'aUEC', rest: spot(offer), lines: [`The report is ${howOld(offer.updatedAt).replace(/, old$/, ' old')}, so expect a different price.`], main: shopOf(offer, entryId) };
  if (how === 'soldout') return { words: 'Sold out everywhere', lines: [`${short(offer)} had it for ${num(offer.price)}.`], main: shopOf(offer, entryId) };
  if (how === 'listed') return { words: UNKNOWN.price, lines: ['Shops have it, but nobody has reported what it costs.'], main: open };
  if (how === 'trade') return { words: 'Trade it with Wikelo', lines: [`He gives it for the trade "${trade.title}".`], main: { words: 'See the trade', sign: 'swap', go: ['progress', { tab: 'trade', id: trade.uuid }] } };
  if (how === 'chance') return { words: 'Trade for a chance at it', lines: [`Wikelo draws 1 of ${num(trade.gives)} things for the trade "${trade.title}".`], main: { words: 'See the trade', sign: 'swap', go: ['progress', { tab: 'trade', id: trade.uuid }] } };
  if (how === 'job') return { words: 'A job gives it', lines: [job.title ? `${job.from} gives it for the job "${job.title}".` : `${job.from} gives it for one of its jobs. Nobody has written down which one.`], main: job.uuid ? { ...OPEN_JOB, go: ['jobs', { tab: 'job', id: job.uuid }] } : open };
  if (how === 'find') return { words: { 'Loot crates': 'Find it in loot crates', 'Weapon racks': 'Find it on weapon racks', 'Lying around': 'Find it lying around', 'Carried by guards': 'Guards carry it', 'Carried by enemies': 'Take it from enemies' }[find.how] ?? 'Find it as loot', lines: [`${find.chance ? `${num(find.chance)}% at best: ` : ''}${/^Carried/.test(find.how) ? `Look for ${find.where.replace(/^Outlaws/, 'outlaws')}` : find.where}.`], main: open };
  return { words: 'Nobody knows how to get this', lines: ['No job is listed for the blueprint, and no shop sells the thing. Check in the game before you go looking.'], main: open };
}

// --- The blueprint and the job that gives it ---
/** "1 of 6", "always this one", "1 run in 4", "chance not known": what a job gives, without a promise. */
export const gives = ({ chance, of }) => (chance == null || of == null ? 'chance not known' : of > 1 ? `1 of ${num(of)}` : chance >= 100 ? 'always this one' : `1 run in ${num(Math.max(2, Math.round(100 / chance)))}`);
/** Wikelo gives some of them for a trade, which has a page of its own. */
export const trade = ({ from }) => /^Wikelo/.test(from ?? '');
export const jobPage = (job) => (trade(job) ? ['progress', { tab: 'trade', id: job.uuid }] : ['jobs', job.uuid ? { tab: 'job', id: job.uuid } : { tab: 'all', q: job.title }]);
/** How many times one takes the job until this blueprint came, on average. */
export const runs = ({ chance, of }) => (chance > 0 && of ? Math.max(1, Math.round((of * 100) / chance)) : null);
/** What to do when the job gave another one. "Only once" belongs to a version of a job: of its `copies` so many come `again`, and where none does there are as many tries as versions. Null where it always gives this one and comes again. */
export function again(job) {
  const n = runs(job); const { once, copies = 1, again: back = once ? 0 : copies } = job;
  if (!once) return n > 1 ? `Another one came? Take the job again, about ${few(n)} times on average.` : null;
  if (!(n > 1)) return copies > 1 ? null : 'You can do this job only once.';
  return back > 0 || n <= copies ? `Another one came? Take the next of its ${num(copies)} versions, about ${few(n)} runs on average.` : copies > 1 ? `Its ${num(copies)} versions come only once each, so you have ${few(copies)} tries.` : 'You can do this job only once, so you have one try.';
}
/** The same as a line of a card. */
export function another(job) { const [, words, line] = /^(Another one came\?) (.+)$/.exec(again(job) ?? '') ?? [null, again(job), null]; return words ? note({ sign: 'again', key: 'another', words, line }) : null; }
/** "you can take it", "most likely open", "your rank with … not known yet", "You still need …": what stands between the player and a job. needs: what mission() says is missing, each by its name, where the page has asked for it. */
export const open = ({ can, miss, needs: wants }) => ({ yes: 'you can take it', likely: 'most likely open', ask: wants?.length ? and(wants) : miss?.replace(/ and \d+ more things?$/, '') ?? 'not known yet if you can take it', no: wants?.length ? `You still need ${and(wants)}` : miss ? `You still need ${miss}` : 'not open to you' })[can] ?? 'not known yet if you can take it';
/** What a job still wants, out of the checks of mission(), each by its name: "Sr. Contractor with InterSec Defense Solutions, 1,350 points to go", "the job "New Defense Contract" first", "your rank with Covalex not known yet". */
export const wanted = (check) => (check?.checks ?? []).filter((c) => c.state === (check.can === 'no' ? 'no' : 'ask')).map((c) => (c.state === 'ask' ? (c.rank ? `your rank with ${c.rank.faction} is not known yet` : null) : c.rank ? `${c.rank.name} with ${c.rank.faction}${c.rank.more ? `, ${num(c.rank.more)} points to go` : ''}` : null) ?? (c.jobs?.length ? `the job "${c.jobs[0].title}" first` : c.text)).slice(0, 2);
/** "19 minutes 30 seconds", as the service writes it. */
export const span = ({ time }) => time ?? UNKNOWN.time;

// --- Pieces that stand on more than one page ---
const SOON = 300; // so long a page waits for a site on the web before it stands without it
const came = new Map(); const out = new Set(); // what came later, the next drawing takes from here; what is still on its way is not asked for again. A page with two slow questions would never come to rest without both
/** What a site has to be asked for: at once where it is saved, else null, and the page is asked again once it is there. key: what it is about, one for each thing. */
export async function soon(view, key, ask) {
  if (came.has(key)) { if (!out.size) setTimeout(() => came.delete(key), SOON); return came.get(key); } // two answers at once draw twice, so both have to find it
  if (out.has(key)) return null;
  const at = JSON.stringify(view.params); const asked = ask(); out.add(key); const back = () => out.delete(key);
  const got = await Promise.race([asked, new Promise((done) => { setTimeout(done, SOON); })]).catch((err) => { back(); throw err; });
  if (got) back(); else asked.then((late) => { back(); if (JSON.stringify(view.params) === at) { came.set(key, late); view.again(); } }, back);
  return got ?? null;
}
/** Asks for an answer that depends on the own ship. While nobody has looked up its slots, that is done now and the answer asked for again: the page stands with the first one until then, and `waits` has the ship. */
export async function fitted(view, ask) {
  const first = await ask(); const ship = first?.unasked; if (!ship) return first;
  return (await soon(view, `slots ${ship.id}`, () => view.call('shipPlan', ship.id))) ? ask() : { ...first, waits: ship };
}
/** Everything about making one thing, held against the own ship too: what My ship says comes before every other answer. */
export const weigh = (view, id) => fitted(view, () => view.call('makeOrBuy', id, free(view)));
/** The game names a ship the lists do not have. */
export const stranger = (view) => (view.me.ship && !view.me.ship.id ? note({ words: `You fly a ${view.me.ship.name} now. It is not in the lists, so this is your last ship.` }) : null);
export const looking = (ship) => (ship ? h('p.quiet', { role: 'status' }, `Looking up what fits your ${ship.name}. That takes a few seconds.`) : null);
/** While Guide me is on the answers come from the own star system. What every call is given once "Look everywhere" was pressed, and the line that says so. */
export const free = (view) => (view.params.everywhere ? { guided: false } : {});
export const onlyHere = (view, system) => (system ? note({ sign: 'helmet', key: 'only here', words: `Only ${system}, because Guide me is on`, buttons: [{ words: 'Look everywhere', go: () => view.set({ everywhere: true }) }] }) : null);
/** Which thing it is: its drawing, its name, its kind with its size. */
export const about = (m, { sub = null, tags = [] } = {}) => who({ picture: thingOf({ what: m.what, name: m.name }), name: m.name, tags, sub: sub ?? sized(m) });
/** Making and buying on one scale, the fabricator as a piece of its own as long as there is none, and what lies between the two. Null where one of the two has no price. why: false where the answer above has already said what the other part does better. */
export function sums(m, { why: tell = true } = {}) {
  if (!m?.shop || !(m.make > 0) || m.missing.length || m.answer === 'fitted') return null;
  const other = rival(m); const shop = deal(m); const machine = m.machine ?? 0; const makes = m.make + machine; const gap = Math.abs(makes - shop.price); const [one] = beside(m).better; const make = ['make', 'now'].includes(m.answer); const counted = machine ? `A fabricator, ${num(machine)} once, is counted in.` : null; const old = (x) => ['\u00a0\u2060', age(x, { look: 'dot', how: 'row' })];
  return [
    bars({ about: 'Make it or buy it', rows: [
      { id: 'make', value: makes, words: [`make ${a(m.name)}`, ...old(oldest([m.old, machine ? m.fabricator?.offer : null]))], tone: make ? 'best' : 'plain', go: tell ? ['blueprints', { id: m.uuid }] : null, pieces: machine ? [{ value: m.make, words: 'materials' }, { value: machine, words: 'a fabricator, once' }] : null },
      { id: 'buy', value: shop.price, words: [`buy ${a(other?.name ?? m.name)}${tell ? `, ${shop.here ? 'here' : `${short(shop)}${way(shop, 'row') ? `, ${way(shop, 'row')}` : ''}`}` : ''}`, ...old(shop)], tone: make ? 'plain' : 'best', go: (other?.id ?? m.entryId) ? ['gear', { id: other?.id ?? m.entryId }] : null },
    ] }),
    makes > shop.price ? besides({ words: `The shop asks ${num(gap)} less`, line: machine ? `A fabricator costs ${num(machine)} once.` : null })
      : DEALS.includes(m.answer) ? besides({ words: `The ${other?.name ?? m.name} costs ${num(gap)} more`, line: [m.answer === 'better' && `It is ${one ? 'better' : 'as good'}.`, counted].filter(Boolean).join(' ') || null }) // the answer says to buy, so what is said here is not what making saves
        : besides({ words: `Making saves ${num(gap)}`, line: !counted && tell && one ? `The ${other?.name} ${one}.` : null }), // the large line has named the fabricator
  ];
}
/**
 * Every material with where it comes from: { name, box: { need, of } or pieces, amount, number, line, age, from, far, go }. `number` and `line` stand in a row, `from` is the same in one line. What no shop has leads to where it is mined.
 */
export const materials = ({ buy, own, missing }) => [
  ...own.map((i) => ({ ...held(i, CRATES.find((n) => n >= i.scu) ?? 1), number: 'yours', line: `${amount(i)} from ${i.at[0]?.place}`, from: `yours, in ${i.at[0]?.place}`, go: ['sell', { tab: 'left' }] })),
  ...buy.map((i) => ({ ...held(i, i.box ?? 1), number: num(i.cost), age: i.offer, amount: `${amount(i)}${i.scu != null ? `, ${crateOf(i).replace(/^a /, '')}` : ''}`, line: [i.scu != null ? `${num(i.scu)} SCU, ${crateOf(i).replace(/^a /, '')}` : amount(i), i.offer.here ? where(i.offer) : [short(i.offer), flight(i.offer)].filter(Boolean).join(', ')], from: i.offer.here ? `${num(i.cost)} here` : `${num(i.cost)} at ${short(i.offer)}`, far: i.offer.here ? null : flight(i.offer), go: i.entryId && ['sell', { tab: 'worth', id: i.entryId, places: 'buy' }] })),
  ...missing.map((i) => ({ ...held(i, 1), number: amount(i), line: `no shop, ${dig(i)}`, from: `no shop, ${dig(i)}`, go: i.ore ? ['mine', { tab: 'ore', id: i.ore.key }] : i.entryId ? ['gear', { id: i.entryId }] : null })),
];
/** "a box of 4", "2 boxes of 8": what one has to buy for it. */
export const crateOf = ({ load, box }) => (load > box ? `${num(load / box)} boxes of ${num(box)}` : `a box of ${num(box ?? load)}`);
const CRATES = [1, 2, 4, 8, 16, 24, 32];
const held = (i, of) => ({ name: i.name, amount: amount(i), ...(i.scu == null ? { pieces: i.count ?? 1 } : { box: { need: i.scu, of } }) });
/** "9 min, one jump"; what is under a minute away is not worth a word in a row. */
const flight = (o) => (o.jumps || o.minutes >= 1 ? way(o, 'row') : null);
const TOOL = { Ship: 'mine it by ship', 'ROC or vehicle': 'mine it with a ROC', 'By hand': 'mine it by hand', 'Pick by hand': 'pick it by hand' };
/** "mine it by hand, Lyria": how one comes by a material no shop has. */
const dig = ({ ore, get }) => (ore ? [TOOL[ore.methods[0]] ?? 'mine it', ore.go?.place].filter(Boolean).join(', ') : { find: 'find it as loot', job: 'a job gives it', trade: 'trade it', chance: 'trade it' }[get?.how] ?? 'nobody knows where it is');
/** The materials as rows: a box filled as far as it is used up, what it costs and where it comes from. */
export const goesIn = (m) => block({ title: `What goes into ${a(m.name)}`, parts: rows({ about: 'Materials', key: 'goes in', rows: materials(m).map((i) => ({ id: i.name, picture: filled({ ...i.box, pieces: i.pieces, size: 44 }), name: i.name, line: i.line, number: i.number, age: i.age, go: i.go })) }) });
