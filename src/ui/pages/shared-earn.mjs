// What the pages about earning money share: pay, danger and what speaks for a way in words, the ground behind a kind of work, where a way opens, and what nobody can say yet.
import { day, heard, howOld, minutes, num, sceneFor, wide } from '../parts/index.mjs';
import { sketchOf } from './shared-guide.mjs';

/** The ground behind a kind of work. */
export const ground = (w) => (w ? sceneFor({ kind: w.kind }) : 'space');

/** What the player picked on the page, out of the address, as the service takes it. What they did not touch goes by their answers to Guide me. */
export const picked = ({ kind, minutes: time, crew, risk }) => ({ ...(kind && { kind }), ...(+time && { minutes: +time }), ...(crew && { crew }), ...(+risk && { risk: +risk }) });
/** Where a way opens: digging and salvaging have a page of their own with drawings, all others the page of one way. What was picked goes along, so that both pages answer for the same. Of a way without its kind the frame knows where it belongs. */
export const wayGo = (w, params = {}) => (!w.kind ? ['coach', { tab: 'money', id: w.id }] : ['mining', 'salvage'].includes(w.kind) ? ['mine', { tab: 'start', way: w.id }] : ['jobs', { tab: 'ways', way: w.id, ...picked(params) }]);

/** A way or a job stands over the game from now on. What stood there before waits, and one press brings it back. */
export async function follow(view, what) {
  await view.call('setSettings', { strip: true }); const waits = (await view.follow(what))?.waits;
  if (waits) view.toast(`"${waits.title}" waits.`, { button: { words: 'Go back to it', go: () => view.follow({ kind: waits.kind, id: waits.id }) } }); else view.toast('Run the game in borderless window mode, or Windows will not draw it there.');
}
/** The button for it, and once it stands there the same button says so. A second press of the same hand must not stop what the first one began. */
export const overGame = (view, shown, go, key = 'over the game') => ({ sign: 'over', key, words: shown ? 'Shown over the game' : 'Show it over the game', pressed: shown, go: shown ? () => view.toast('Your next step stands over the game while it runs.') : go });

/** The way through it, drawn point by point: the button to its map, where there is one. */
export const toMap = (id, { small = false, name = null } = {}) => id && { sign: 'map', key: `map ${id}`, words: 'Map', ear: `Map of the way${name ? `: ${name}` : ''}`, ...(small && { kind: 'small' }), go: ['activities', { tab: 'map', id }] };
/** One step back, for whoever pressed Done too early. `title` is what it opens again, `goal` names one that is not followed. */
export const backAStep = (view, title, goal = null) => title && { sign: 'undo', key: 'back a step', words: 'Back a step', hint: `Back to: ${title}`, go: async () => { const to = await view.call('stepBack', goal ? { goal } : {}); view.toast(to ? `Back at: ${to.title}.` : 'This is where it begins.'); } };

/** "~86,250 to 103,500", with the sign for what the helper worked out. */
export const pay = (p) => `${p.about ? '~' : ''}${p.low === p.high ? num(p.low) : `${num(p.low)} to ${num(p.high)}`}`;
/** What it pays, for how long. */
export const forTime = (p, time) => (p.per === 'round' ? `for about ${minutes(time)}` : 'an hour');
/** What an hour of it brings when one round follows the other, with the rent and the waits in it: a guide only, so it has the sign for that. */
export const hourly = ({ pays: p, hour }) => { const near = (x) => Math.round(x / 100) * 100; return p && hour && { about: p.about || p.per === 'round', low: near(hour.low), high: near(hour.high) }; };
const UNPAID = { coming: 'the pay comes with the jobs, in about half a minute', never: 'pay not known, the jobs could not be loaded' }; // the pay of most ways is that of their jobs
/** The line under a way: what it pays and how long it takes, or why nobody can say what it pays. */
export const worth = (w, view) => (w.pays ? `${pay(w.pays)} aUEC ${forTime(w.pays, w.minutes)}` : `about ${minutes(w.minutes)}, ${UNPAID[view.missing('jobs')] ?? 'pay not known'}`);
const patch = (text) => /^\d+\.\d+/.exec(text ?? '')?.[0];
const FROM = {
  jobs: (p) => `From the game's files${patch(p.patch) ? `, ${patch(p.patch)}` : ''}.`, 'worked out from prices': (p) => `Worked out from prices${p.date ? ` of ${day(p.date)}` : ''}.`,
  'player reports': (p) => `Reported by players${p.date ? ` on ${day(p.date)}` : ''}.`, 'official help': (p) => `Named on the official help page${p.date ? ` on ${day(p.date)}` : ''}.`,
};
/** Who says what it pays, and how sure that is. */
export const source = (p) => (p ? [FROM[p.from]?.(p), p.rough && 'Rough pay, can be half or double.'].filter(Boolean).join(' ') : 'Nobody has reported what it pays.');

const SIGNS = [[/^Needs no money/, 'coin'], [/ rents? for /, 'ship'], [/^Your .*(can do it|has the room|carries the)/, 'ship'], [/^You have the .* aUEC/, 'wallet'], [/^You have the rank/, 'ladder'], [/^You like/, 'star'], [/^Fits into the time/, 'clock']];
const RENT = / rents? for | costs? /; // a sentence with a price in it has its age behind it
/** What it takes to start. The service rounds a sum up; one thing alone has its own price, the same as on its own page. */
export const costs = ({ things: [t, ...more], total }) => (t && !more.length && total >= t.price && total - t.price <= 100 ? t.price : total);
/** How much of that the player does not have yet. */
export const shortOf = (need) => (need.short > 0 ? Math.max(1, need.short - (need.total - costs(need))) : need.short);
const exact = (text, { need }) => text.replace(`${num(need.total)} aUEC`, `${num(costs(need))} aUEC`).replace(`${num(need.short ?? 0)} more than`, `${num(shortOf(need) ?? 0)} more than`);
const aged = (text, w) => `${exact(text, w).replace(/\.$/, '')}${RENT.test(text) && w.need.oldest ? `, ${howOld(w.need.oldest)}` : ''}`;
/** What speaks for a way, in the service's own words, each with its sign. */
export const speaks = (w) => w.fits.map((text) => ({ sign: SIGNS.find(([is]) => is.test(text))?.[1] ?? 'check', words: aged(text, w) }));
/** How dangerous it is, from "Dangerous" on in the color of care. */
export const danger = (w) => ({ sign: 'shield', words: w.riskName, tone: w.risk > 3 ? 'care' : null });
export const once = (w) => w.once && { sign: 'once', words: 'Only once' };
/** How many words stand in these texts, counted as test/ui/check.mjs does. */
export const count = (...texts) => texts.flat(Infinity).filter(Boolean).join(' ').split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;
/** Side by side, as long as the line ends where the painting begins; what is longer stands one below another. The dark half of a scene is 600 wide. */
export const inLine = (list) => list.reduce((x, f) => x + 32 + wide(heard(f.words), 16), 24 * (list.length - 1)) <= 600;
/** What nobody knows yet and has to be looked at first. */
export const check = (w) => w.ask && { sign: 'question', words: `Check first: ${w.ask}` };
/** What a way that is not open lacks, sentence by sentence. */
const LACK = [[RENT, 'ship'], [/aUEC .*(?:to start|than you have)/, 'wallet'], [/friend/, 'people'], [/^Your rank/, 'ladder'], [/^You need .* with /, 'ladder']];
export const lacking = (w) => w.missing.flatMap((text) => text.split(/(?<=\.) /)).map((text) => ({ sign: LACK.find(([is]) => is.test(text))?.[1] ?? 'lock', words: aged(text, w) }));

/** Before the prices of the ships are there nobody can say what a way with a ship takes: no verdict then, only when it comes. */
export const unsaid = (w, view) => !w.open && !w.over && (w.need.what === 'coming' || (w.need.what === 'ship' && !!view.missing('ships')));
export const untold = (view) => ({ sign: 'clock', words: view.missing('ships') === 'never' ? 'What it takes is not known, the prices could not be loaded' : 'What it takes comes with the prices, in about half a minute' });

/** What each step of a way shows, one after the other, written as in shared-guide.mjs: a name of DOINGS or THINGS, or with "=" the key one presses there. Every step has a drawing or none, for one gap in a row of drawings looks as if something were missing. */
const DRAWN = {
  'tutorial-jobs': 'city list way terminal fly',
  'join-a-crew': '=F12 talk way =[ list take =F1 wing',
  'small-deliveries-stanton': 'take up down job tractor =I read lift down',
  'plants-for-rayari': 'take read map land plant pack down',
  'hand-mined-gems': 'tool =I take read map land =5 beam lift',
  'covalex-hauls-stanton': 'ship tractor =I take lift =5 fly wait badge',
  'nyx-local-jobs': 'refuel gate station land read take down job',
  'first-fights-on-foot': 'armor rifle pen take land foot heal pistol target',
  'loot-and-sell': 'foot crate part up locker list terminal',
  'small-trading': 'terminal list fly up way land terminal wallet',
  'rescue-beacons': 'pen take way fly heal pen ship land',
  'ship-mining-rented': 'ship fly find miner beam gems corerock refinery terminal',
  'space-bounties': 'take wallet target way find ships escape repair',
  'combat-gauntlet': 'take read fly ships find repair job',
  'rented-salvage-ship': 'ship timer take wreck =M scraper scrap lift',
  'trial-hauls-pyro': 'ship gate planet take map up lift job',
  'nyx-guild-hauling': 'refuel land crate lift fly wait job read',
  'red-wind-first-ranks': 'take lift fly gate job list down badge planet',
  'roc-mining': 'roc up fly find land beam gems terminal',
  'craft-focus-lenses': 'gems badge station foot locker beam fabricator lift',
  'salvage-claims': 'take wallet wreck tractor scraper job scrap part',
  'red-wind-to-master': 'badge ship tractor take list crate way down',
  'trading-250k': 'ship terminal list crate up fly wallet',
  'crew-mining': 'miner ship wing corerock find beam gems refinery',
  'crew-salvage': 'ship take crate scraper wreck scrap refinery wallet',
  'refuel-ships': 'ship terminal refuel take fly =Right_Alt_+_N list fuel',
  'group-bounties': 'badge wing take talk fly ships wait repair',
  'bulk-trading': 'wallet ship terminal list up guard crate',
};
/** The drawings of a way for sketch(), as many as it has steps, or none: with more or fewer steps than here each would stand beside the wrong one. */
export const sketches = ({ id, steps }) => { const all = DRAWN[id]?.split(' ').map(sketchOf) ?? []; return all.length === steps.length ? all : []; };
