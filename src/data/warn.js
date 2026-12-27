'use strict';
// What stands in the way of a job, in one line for a card over the game, and what to do about it in a few words.
// The checklist (eligible.js) knows what the game asks for, fitOf() what the ship can do. This picks what counts first. What nobody knows is said to be unknown: a job is only called fine when everything it asks for is known.
const { fitOf } = require('./jobs');
const { kitOf } = require('./eligible');
const { goalOf } = require('./steps');
const { troubleOf } = require('./missions');

const num = (n) => Math.round(n).toLocaleString('en-US');
const span = ([a, b]) => (a > 0 && a !== b ? `${num(a)} to ${num(b)}` : a === b ? num(b) : `up to ${num(b)}`);
const low = (text) => text[0].toLowerCase() + text.slice(1);
const OTHER = 'Pick another job.';
const DUG = new Set(['mine', 'scan', 'gather', 'salvage', 'trade']); // ore and scrap go where the ship keeps them, and what Wikelo wants comes together bit by bit
const LIMIT = /\b(?:time limit|deadline)\b/i; // some briefings name one, none says how long it is
const LONG = 60; // letters. More names than that nobody reads over the game
const LASTS = ['off', 'once', 'rival', 'first', 'rank', 'crime', 'cost']; // what no work changes stands before what can be earned

const stop = (text, todo = null) => ({ state: 'no', text, do: todo });
const mind = (text, todo = null) => ({ state: 'maybe', text, do: todo });
const open = (what, todo = null) => ({ state: 'maybe', unknown: true, text: `Not known: ${what}`, do: todo });

// --- The ship ---
/** The least and the most SCU that jobs of one name move. Null when none of them says it, and from 0 on when one of them doesn't. */
function loadOf(all) {
  const loads = all.map(({ m, check }) => (DUG.has(goalOf(m)) ? null : check.checks.find((c) => c.kind === 'cargo')?.load ?? null));
  const known = loads.filter(Boolean);
  return known.length ? [known.length < loads.length ? 0 : Math.min(...known.map(([a]) => a)), Math.max(...known.map(([, b]) => b))] : null;
}
/**
 * What the ship can't do of a job. `all` are the jobs of one name as { m, check }: on its screen the game doesn't say which of them it is, so what only some of them need is not certain.
 * `ship` is { name, cargo, box, … }, where a `cargo` of null means that nobody knows it, and `asks` that nobody said which module is in it. `left` is what the game itself says is still to be moved, in SCU: that goes before the data.
 */
function shipFor(all, ship, { left = null } = {}) {
  const kits = all.map(({ m }) => kitOf(m)).filter((kit) => kit?.has);
  const load = left === null ? loadOf(all) : [left, left];
  const hauls = all.some(({ m }) => goalOf(m) === 'haul') || !!load;
  const boxes = all.map(({ m }) => fitOf(m, ship)).filter((f) => f.box);
  if (!ship) return kits.length || hauls || boxes.length ? [open('which ship you fly', "Pick it at the top of the helper's window.")] : [];
  const yours = `your ${ship.name}`;
  const module = () => open(`which module is in ${yours}`, "Say it once: press your ship at the top of the helper's window.");
  const out = [];
  if (kits.length) {
    const [{ has, text }] = kits;
    const work = text.replace(/^A ship that can /, '');
    if (ship[has] == null || (!ship[has] && kits.length < all.length)) out.push(open(`whether ${yours} can ${work}`));
    else if (!ship[has]) out.push(stop(`It takes a ship that can ${work}, ${yours} can't`, 'Take or rent one that can.'));
  }
  if (ship.cargo === 0 && (load?.[0] > 0 || (boxes.length && boxes.length === all.length))) return [...out, stop(`Your ${ship.name} has no cargo hold, this is ${load?.[0] > 0 ? `${span(load)} SCU` : 'a job with cargo boxes'}`, 'Take a ship with a hold.')];
  if (hauls && ship.cargo === null) return [...out, open(`how much ${yours} holds`)];
  const big = boxes.filter((f) => /^needs a ship for/.test(f.why ?? '')); // the words of fitOf() for a box that is too large
  const size = Math.min(...boxes.map((f) => f.box));
  if (ship.asks && boxes.some((f) => f.unknown || f.why)) return [...out, module()];
  if (big.length && big.length === all.length) return [...out, stop(`Its boxes can be ${size} SCU, ${yours} ${ship.box ? `takes up to ${ship.box}` : `holds only ${num(ship.cargo)}`}`, 'Take a ship for larger boxes.')];
  if (big.length) out.push(open('how large its boxes are', `Look before you take it: ${ship.box ? `${yours} takes up to ${ship.box} SCU` : `${yours} holds ${num(ship.cargo)} SCU`}.`));
  else if (boxes.some((f) => f.unknown)) {
    const takes = `takes boxes of ${Math.max(...boxes.map((f) => f.box))} SCU`;
    out.push(load?.[1] > ship.cargo ? open(`whether ${yours} ${takes}`) : { state: 'maybe', unknown: true, text: load?.[0] > 0 ? `It fits in ${yours}, if that ${takes}` : `You can take it, if ${yours} ${takes}`, do: null }); // of many ships nobody has noted it, and what is known is worth more than that
  }
  if (!load) return hauls ? [...out, open('how much cargo it is')] : out;
  if (!(ship.cargo > 0) || load[1] <= ship.cargo) return load[0] > 0 || left !== null ? out : [...out, open('how much cargo it is')];
  if (ship.asks) return [...out, module()];
  const says = `${yours} holds ${num(ship.cargo)} SCU, ${left === null ? `this is ${span(load)}` : `${num(left)} are left`}`;
  const more = all.some(({ m }) => LIMIT.test(m.description ?? '')) ? 'It has a time limit, so more room is safer.' : 'Or take a ship with more room.';
  return [...out, load[0] > ship.cargo ? { ...mind(`At least ${Math.ceil(load[0] / ship.cargo)} trips: ${says}`, more), trips: true } : { ...mind(`Maybe more than one trip: ${says}`, more), perhaps: true }];
}

// --- What the game asks for before it hands the job out ---
const company = ({ faction, label }) => `${faction ? ` with ${faction}` : ''}${label ? ` in ${label}` : ''}`;
function rank(c, { rankIn, readKey, byItself = false }) {
  const r = c.rank;
  const read = byItself ? `Press F1, open Rep, pick ${r?.faction ?? 'the company'} and rest the mouse there. The helper reads it by itself.` : `Press F1, open Rep, pick ${r?.faction ?? 'the company'}${readKey ? ` and press ${readKey}` : ' and let the helper read it'}.`;
  if (c.state !== 'no') return r && r.have == null ? open(`your rank${company(r)}`, read) : open(`whether you have the rank ${c.text}`);
  if (!r) return stop(`Needs the rank ${c.text}`, `${c.mine}.`);
  if (r.have < 0) return stop(`${r.faction ?? 'The company'} is hostile to you`, c.mine.replace(/^They are hostile to you$|^You are below zero there\. /, '').replace(/([^.])$/, '$1.') || OTHER);
  if (r.most) return stop(`Your rank${company(r)} is too high, it goes up to ${r.most}`, OTHER);
  const mine = rankIn(r.id, r.have);
  return stop(`Needs ${r.name ? `rank ${r.name}` : `${num(r.min)} points`}${company(r)}, you ${r.name && mine && mine !== r.name ? `are ${mine}` : `have ${num(r.have)} points`}`, `Get ${num(r.more)} more points there first. Progress in the helper shows how.`);
}
function before(c) {
  if (c.state === 'no') return stop(c.text, `${c.mine}.`);
  const said = /^Do (?:one of these first: )?(.+?)(?: first)?$/.exec(c.text)?.[1];
  if (!c.jobs?.length && / first$/.test(c.text)) return open('which other job comes before it');
  if (new Set(c.jobs?.map((j) => j.title)).size > 1 && said?.length > LONG) return open('whether you did one of the jobs that open it', 'If you did, tick it off in the helper.');
  return open(said ? `whether you did ${said}` : `whether you did enough for it: ${low(c.text)}`, c.jobs?.length ? 'If you did, tick it off in the helper.' : null);
}
function crime(c, m, me) {
  const [min, max] = [m.crimeMin ?? 0, m.crimeMax ?? 5];
  const takes = min > 0 ? c.text.replace(/^CrimeStat of /, '') : max > 0 ? `${max} or lower` : 'none';
  if (me.crime == null) return open(`your CrimeStat, this needs ${takes}`, 'Set it under Progress, About you, or connect the game.');
  if (c.state !== 'no') return null;
  return me.crime > max ? stop(`You have CrimeStat ${me.crime}, this needs ${takes}`, 'Pay your fines first, at a Fines and Citations terminal.') : stop(`Needs a CrimeStat of ${takes}, you have ${me.crime || 'none'}`, OTHER);
}
/** One line of the checklist as a warning. Null when it is fine, and when it stops nobody. */
function decided(c, m, me, tools) {
  if (c.kind === 'older') return open('whether the game still hands it out, it is from the old job list');
  if (c.kind === 'prison') return open('whether you are in prison now, it is only on offer there');
  if (c.kind === 'crime') return crime(c, m, me);
  if (c.state === 'ok' || !LASTS.includes(c.kind)) return null; // an event runs when its job is on the screen
  if (c.kind === 'rank') return rank(c, tools);
  if (c.kind === 'first') return before(c);
  if (c.kind === 'cost') return c.state === 'no' ? stop(`Costs ${num(m.cost)} aUEC to take, you have ${num(me.money)}`, `Earn ${num(m.cost - me.money)} more first.`) : open(`your money, it costs ${num(m.cost)} aUEC to take`, "Type it in at the top of the helper's window.");
  if (c.kind === 'off') return stop('Switched off in the game, nobody can take it', OTHER);
  if (c.state === 'no') return stop(`${c.kind === 'rival' ? `Needs ${low(c.text)}` : c.text}: ${low(c.mine)}`, OTHER);
  if (c.kind === 'rival') return /^You have none/.test(c.mine ?? '') ? null : open(`your standing with ${c.text.replace(/^.*? with /, '')}, they turn away whoever has any`, 'Read your ranks: F1, Rep.');
  return /^It is gone after/.test(c.text) ? open('whether another job has closed it for you') : open('whether you did it before, it comes only once');
}

/**
 * The first line of the card of a job that is on offer: { state: 'yes', 'maybe' or 'no', text, do, also }. `do` says what to do about it, or is null, and `also` has the other lines, the most important first.
 * `all` as in shipFor(), and the first of them speaks for them all, as in the lists. `me` is what the helper knows of the player, `rankIn(ladder, points)` the name of a rank and `readKey` the key that reads a page.
 */
function warnOf(all, me, ship, { rankIn = () => null, readKey = null } = {}) {
  const [{ m, check }] = all;
  const asks = (x) => x.check.checks.toSorted((a, b) => LASTS.indexOf(a.kind) - LASTS.indexOf(b.kind)).map((c) => decided(c, x.m, me, { rankIn, readKey })).filter(Boolean);
  const others = all.slice(1).map((x) => new Set(asks(x).map((w) => w.text)));
  const asked = asks({ m, check }).map((w) => (others.every((has) => has.has(w.text)) ? w : { ...w, do: [`${all.length} jobs have this name, and this goes for one of them.`, w.do].filter(Boolean).join(' ') }));
  const broken = all.map((x) => troubleOf(x.m)).find(Boolean);
  const group = me.crew !== 'friends' && all.every((x) => x.check.checks.some((c) => c.kind === 'group'));
  const found = [...asked, ...shipFor(all, ship), broken && mind('This one may be broken', broken), group && mind('Too much for one player, as the game rates it', 'Take a friend along, or pick another job.')].filter(Boolean);
  const place = (x) => (x.state === 'no' ? 0 : x.perhaps ? 3 : x.unknown ? 2 : 1);
  const [first, ...rest] = found.sort((a, b) => place(a) - place(b));
  if (first) return { state: first.state, text: first.text, do: first.do, also: [...new Set(rest.map((x) => x.text))] };
  const bring = check.checks.find((c) => c.kind === 'tool' || (c.kind === 'ship' && c.mine === null));
  const load = loadOf(all);
  return { state: 'yes', text: load ? `You can take it, and it fits in your ${ship.name}` : 'You can take it', do: bring ? `Bring ${low(bring.text)}.` : null, also: [] };
}
/** For a job that is taken: what the ship they are in can't do of it, as one line. Only what is certain, and null when there is nothing. */
function warnNow(all, ship, o) {
  const first = ship && shipFor(all, ship, o).find((x) => x.state === 'no' || x.trips);
  return first ? [`${first.text}.`, first.do].filter(Boolean).join(' ') : null;
}

module.exports = { warnOf, warnNow };
