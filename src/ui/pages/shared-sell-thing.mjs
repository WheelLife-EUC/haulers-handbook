// What the pages about one thing have in common: what they ask the service for, the list "What I have", and the head with its one answer and one button, which stands on both of them in the same place.
import { age, and, answer, besides, clock, counter, dot, empty, facts, flight, h, howOld, kept, late, main, note, now, num, numberField, onlyIn, plural, room, rough, short, system, tabs, tag, thingOf, toggle, usually, wayTo, where, who, word } from '../parts/index.mjs';

/** Where a page about one thing lies. */
export const at = (id, more) => ['sell', { tab: 'worth', id, ...more }];
export const isCargo = (id) => String(id).startsWith('commodity|');
/** The list a page of one thing stands on: the frame says so while it is not there. */
export const lists = ({ id }) => [isCargo(id) ? 'cargo' : 'gear'];

// --- What I have: the settings hold it as "id:3,id:12.5" ---
const read = (text) => new Map(String(text ?? '').split(',').map((x) => { const i = x.lastIndexOf(':'); return i < 0 ? [x.trim(), 1] : [x.slice(0, i).trim(), Number(x.slice(i + 1))]; }).filter(([id, n]) => id && n > 0));
export const held = (view) => [...read(view.settings.selling)].map(([id, amount]) => ({ id, amount }));
/** Puts so many of a thing on the list and says so when it comes on or goes off it. The page is asked again at once, also while the player types. */
export async function have(view, { id, name }, amount) {
  const was = read((await view.call('settings')).selling).get(id) ?? 0;
  const write = async (n) => { const now = read((await view.call('settings')).selling); if (n > 0) now.set(id, n); else now.delete(id); await view.call('setSettings', { selling: [...now].map(([k, v]) => `${k}:${v}`).join() }); if (view.params.amount == null) view.again(); else view.set({ amount: null }); };
  if (was === (amount ?? 0)) return; await write(amount);
  if (!was) view.toast(`${name} is on your list.`, { button: { words: 'Open the list', go: ['sell', { tab: 'have' }] } });
  else if (!(amount > 0)) view.toast(`${name} is off the list.`, { undo: () => write(was) });
}

/** More than this nobody has: the field says so, and the service would not count it. */
export const MOST = 100000;
/** Gems of the hand are counted one by one, unless one asks for SCU. Asked once in a drawing, and handed on in what is drawn as `gems`. */
export const inGems = ({ w }) => { const on = kept('in gems', true); return { on, each: w?.piece && w.gem && on.value ? w.piece : null }; };
/** "3 gems", "12 SCU", "2": so much of it in the unit it is counted in here. */
export const much = ({ w, gems }, n) => (gems?.each ? plural(Math.round(n / gems.each), 'gem') : `${num(n)}${w.cargo ? ' SCU' : ''}`);
/** The page is drawn anew with what counts, so it says itself why the number is another one now. */
export const enough = (n) => n >= MOST && h('p.quiet', `More than ${num(MOST)} is not counted`);
export function field(view, { e, w, own, gems: { on, each } }, words = 'I have', key = 'have') {
  return [numberField({ words, key, value: each ? Math.round(own / each) : own, unit: each ? 'gems' : w.cargo ? 'SCU' : null, max: MOST, whole: !!each || !w.cargo, onvalue: (n) => have(view, e, (n ?? 0) * (each ?? 1)) }), enough(each ? Math.round(own / each) : own),
    w.piece && w.gem && toggle({ words: 'Count in SCU', on: !on.value, onturn: (yes) => { on.value = !yes; view.redraw(); } })];
}

// --- What the pages stand on ---
const LONG = 1800000;
/** Where the game was closed, or has not named a place for long, nobody is "here" any more: such an offer says with `was` when one was there, and no page calls it here. */
export function gone(view, x) {
  const { at } = view.me.place ?? {}; if (!at || now() - at < LONG) return x;
  const turn = (v) => (Array.isArray(v) ? v.map(turn) : v && typeof v === 'object' ? { ...Object.fromEntries(Object.entries(v).map(([k, o]) => [k, turn(o)])), ...(v.here === true && { here: false, was: at, minutes: null }) } : v);
  return turn(x);
}
/** Things that differ only in their color are one thing, and the shop may sell another one: "Nightstalker" of `Arclight "Nightstalker" Pistol`, as the side "Get it" says it. */
export const colorOf = (as) => /["'](.+)["']/.exec(as)?.[1] ?? as;
/** With Guide me on the service stays in the own star system, until "Look everywhere" is pressed. */
export const reach = (view) => (view.params.everywhere ? { guided: false } : {});
export const onlyHere = (view, system) => system && note({ sign: 'helmet', key: 'only here', words: onlyIn(system), buttons: [{ words: 'Look everywhere', go: () => view.set({ everywhere: true }) }] });
/** With Guide me on a list holds what is done in the own star system, as the line beside it says: { rows, own }, own null when nothing was left out. `ends`: the places a row needs. */
export function homely(list, ends) { const own = list.find((x) => x.guided)?.guided ?? null; return { rows: own ? list.filter((x) => ends(x).every((o) => !o || o.system === own)) : list, own }; }
/** Everything the answer needs: the thing, what it is worth, and for the refined cargo what its raw ore brings. null instead of the thing when it is not in the data. */
export async function basis(view) {
  const { id, amount = null, job = null } = view.params; const more = reach(view);
  const [e, first, side] = await Promise.all([view.call('entry', id), view.call('worth', id, amount == null ? more : { ...more, amount }), isCargo(id) ? null : view.call('gearCompare', [id], more)]); const line = side?.things[0] ?? null;
  if (!e || !first) return { e: null, w: null };
  const own = amount ?? first.owned ?? 0; const step = isCargo(id) && own > 0 ? (await view.call('game'))?.now?.job?.step ?? '' : ''; const next = step.includes(e.name) ? await view.call('first') : null;
  const todo = next && [next, ...next.more].find((x) => x.job?.todo)?.job.todo; const owed = todo?.unit === 'SCU' && todo.what === e.name ? Math.min(todo.left, own) : 0;
  const n = owed && job ? own - owed : own; const got = n === (amount ?? 0) ? first : await view.call('worth', id, { ...more, amount: n }); // without an amount it counts one of it, whatever the list says
  const w = gone(view, got); const raw = w.kind === 'refined' && w.twin ? (await view.call('worth', w.twin, more))?.best ?? null : null;
  return { e, w, own, owed, n, raw, line };
}

// --- The head: which thing this is ---
const LOOKS = [['tractor', /Tractor|Multi-Tool/], ['miner', /Mining (Attachment|Laser)|OreBit/], ['scraper', /SRT(?!.*Canister)|Scraper/], ['fuel', /^External fuel/i], ['pen', /Pen\b|LifeGuard Medical|ParaMed Medical|Injector|MedGel/], ['magazine', /Magazine|Canister|Refill|Battery/], ['fabricator', /Fabricator/], ['keycard', /Keycard|Key Card/i], ['torso', /\bCore\b/], ['arm', /\bArms\b/], ['legs', /\bLegs\b/], ['module', /Module|Sabir|Surge/], ['sight', /Flashlight|Scope|Rangefinder/], ['food', /CRUZ|Water|Meal|Bar\b/], ['part', /Fuse/]];
const PARTS = { 'Quantum drive': 'quantum', Shield: 'shield', Cooler: 'cooler', 'Power plant': 'power', Radar: 'radar', 'Jump drive': 'jump', 'Missile rack': 'rack', Missile: 'missile', Bomb: 'bomb', Turret: 'turret', 'Mining laser': 'miner', 'Mining module': 'module', Gadget: 'module', 'Salvage head': 'scraper', 'Tractor beam': 'tractor' };
/** Which drawing shows it: of a ship part the very part, of ore the rock, of everything else what its kind and its name say. */
export function drawn({ kind, what = '', name }, of = null) {
  if (of === 'gem') return 'gems'; if (of === 'raw') return 'rock'; if (PARTS[what]) return PARTS[what];
  const by = thingOf({ kind, what, name }); return ['tag', 'rifle', 'part'].includes(by) ? LOOKS.find(([, words]) => words.test(`${what} ${name}`))?.[0] ?? (by === 'tag' ? 'crate' : by) : by;
}
export const stat = (e, key) => e.stats?.find((s) => s.key === key)?.value ?? null;
/** "Cargo, metal", "Quantum drive, size 2, grade A", "Helmet, heavy". */
export const kindOf = (e, of = null) => [of === 'raw' ? e.what.replace(/^Cargo/, 'Raw ore') : e.what, e.size != null && `size ${e.size}`, e.grade && `grade ${e.grade}`, stat(e, 'weight')].filter(Boolean).join(', ');
const marks = (e) => [e.illegal && tag('illegal', { sign: 'forbidden', tone: 'bad' }), e.isNew && tag('new in 5.0')].filter(Boolean);
/** Raw ore says so under its name and in the switch below it, so the name goes without its bracket. */
export const head = ({ e, w, line }, end = null) => who({ end, picture: drawn(e, w.kind), name: w.kind === 'raw' ? e.name.replace(/ \((Raw|Ore)\)$/, '') : e.name, sub: line?.what ?? kindOf(e, w.kind), tags: marks(e) });
/** The two sides of a thing. Gear: how to get it and what it brings; ore: as it comes out of the rock and after the refinery. The amount goes along, and refined it is what comes back. */
export function sides(view, { e, w, n }) {
  const [raw, fine] = { raw: [e.id, w.twin], refined: [w.twin, e.id] }[w.kind] ?? [];
  if (raw && fine) return tabs({ about: 'Raw or refined', key: 'sides', open: w.kind, rows: [{ id: 'raw', words: 'Raw ore', go: at(raw) }, { id: 'refined', words: 'Refined', go: at(fine, n && w.refine?.back ? { amount: w.refine.back } : null) }] });
  return w.cargo ? null : tabs({ about: 'Two sides of it', key: 'sides', open: 'sell', rows: [{ id: 'get', words: 'Get it', go: ['gear', { id: e.id }] }, { id: 'sell', words: 'Sell it', go: at(e.id) }] });
}

// --- The answer ---
/** The age of a price that stands beside others: a dot while that says enough, in words once the report is old. */
export const since = (o) => (late(o.updatedAt) ? age(o, { look: 'full' }) : dot(o.updatedAt));
/** The age, and what follows it: behind an old report that has a line of its own, so that only the age is in the color of care. */
export const aged = (o, more = null) => (more && late(o.updatedAt) ? [age(o, { look: 'full' }), more] : [age(o, { look: 'full', more })]);
export const wasHere = (o) => `where you were at ${clock(o.was)}`;
/** "at ARC-L4, 3 min away", "right here in Area 18, at CenterMass". */
export const there = (o, home = null) => (o.here ? `right ${where(o)}${counter(o) ? `, at ${counter(o)}` : ''}` : o.was ? `at ${short(o)}, ${wasHere(o)}` : `at ${where(o, { home })}`);
/** "3 months old": as part of a sentence, where ", old" would be said twice. */
export const old = (at) => howOld(at).replace(', old', ' old').replace('old old', 'old');
/** The way there with what is taken along. */
export const wayOf = (o, things, what = 'sell') => ['way', { place: o.place, system: o.system, placeId: o.placeId, [what]: things }];
export const load = ({ e, n }, count = n) => [count > 0 ? { id: e.id, count } : { id: e.id }];
/** The button names its goal, also a gate with its long name: it has two rows for it. */
export const toShop = (o) => (!o.here && /Gateway/.test(short(o)) ? `Show the way to ${short(o)}` : wayTo(o, counter(o) ? `Show the way to ${counter(o)}` : 'Show the way there'));
const lead = (d, o) => main({ sign: o.here ? 'pin' : 'route', words: toShop(o), go: wayOf(o, load(d)) });
/** That few pay so much, and what the others pay: whoever sells at the next counter loses most of it. */
export const rare = ({ places, others }) => `Only ${places.length > 2 ? `${num(places.length)} places` : and(places)} ${places.length > 1 ? 'pay' : 'pays'} this much${others > 0 ? `, others ${num(others)} or less` : ''}`;
/**
 * What one has to know before one flies. `loud`: may cost money or the ship, each with its sign, at most one, for dangerous and forbidden goods two. `quiet`: one plain line under the age.
 */
export function care(view, d) {
  const { e, w } = d; const { best } = w; if (!best || ['goal', 'fits'].includes(w.verdict)) return { loud: [], quiet: null };
  const far = (o, words) => `${words}: ${num(o.price)} at ${short(o)}`; const danger = e.risks?.length ? [{ sign: 'warn', tone: 'care', words: e.risks.join(' ') }] : [];
  if (w.safer) danger.push({ sign: 'eye', tone: 'care', words: `Security is reported at ${short(best)}. ${num(w.safer.price)} ${there(w.safer)}, where none is reported.` });
  if (best.tight) danger.push(narrowPads(view)); const cramped = tooSmall(d);
  const lone = w.lone && !d.beside && { sign: 'warn', tone: 'care', words: rare(w.lone) };
  const shut = d.n > 0 && best.sum === null && { sign: 'box', tone: 'care', words: refuses(best) };
  const loud = shut ? [shut, ...danger].slice(0, 2) : danger.length ? danger.slice(0, 2) : lone ? [lone] : []; if (loud.length || w.verdict === 'refine') return { loud, quiet: null };
  if (cramped) return { loud, quiet: `${num(cramped.price)} at ${short(cramped)}, but its pads are too small for your ${view.me.ship?.name ?? 'ship'}` };
  const high = view.form === 'tall' && w.cargo && (d.beside || d.n > 0) && best.price > best.usual; // the chart or the hatched bar shows it, and the page fits into the window
  if (d.beside) return { loud, quiet: high ? null : usually(best) }; // the list beside it shows what others pay, and how few pay this much
  if (w.dearer) return { loud, quiet: w.dearer.sold > 0 ? `${num(w.dearer.price)} at ${short(w.dearer)}, but only room for ${num(w.dearer.sold)} SCU` : `${num(w.dearer.price)} at ${short(w.dearer)}. ${refuses(w.dearer)}` };
  if (w.without) return { loud, quiet: far(w.without, view.me.place ? 'Without a jump' : `In ${w.without.system}`) };
  if (w.older) return { loud, quiet: `Maybe more: ${num(w.older.price)} at ${short(w.older)}, reported ${howOld(w.older.updatedAt, 'ago')}` };
  if (usually(best) && !high) return { loud, quiet: usually(best) };
  return { loud, quiet: w.beyond ? far(w.beyond, w.beyond.jumps ? `More, but ${jump(w.beyond)}` : `More in ${w.beyond.system}`) : null }; // without a place the jumps are not known
}
export const narrowPads = (view) => ({ sign: 'pad', tone: 'care', words: `The pads there are reported too small for your ${view.me.ship?.name ?? 'ship'}` });
/** The place that pays more than the answer and is not it, because the ship finds no pad there. */
const tooSmall = ({ w, open, sell }) => (open ?? sell?.rows.filter((o) => o.group === 'open') ?? []).filter((o) => o.tight && o.price > w.best.price && (!w.guided || o.system === w.guided)).sort((x, y) => y.price - x.price)[0] ?? null;
/** The jump and nothing else: minutes to another star system say less than that one has to go through the gate. */
export const jump = (o) => (o.jumps === 1 ? 'one jump away' : `${num(o.jumps)} jumps away`);
/** Why a place takes nothing of what one has. */
/** "1 place buys it", "4 shops buy it". */
export const buying = (n, what = 'place') => `${plural(n, what)} ${n === 1 ? 'buys' : 'buy'} it`;
export const refuses = (o) => (o.why === 'boxes' && o.least ? `They only take boxes of ${num(o.least)} SCU or more there` : 'There is no room for it there right now');
const NEXT = { sign: 'search', words: 'Look up the next thing' };
export const BAND = { keep: 'Worth taking along', slot: 'Worth a slot', leave: 'Leave it' };
/** The words of the trade explain themselves to somebody who has told nothing yet: a dotted line, one sentence behind it. */
export const plainly = (view, words, says = null) => (view.me.ship || view.me.place ? words : word(words, { says }));
const unitOf = (view, w) => (w.cargo ? [plainly(view, 'aUEC'), ' for 1 ', plainly(view, 'SCU')] : plainly(view, 'aUEC'));
/** "flies 37% faster than your Odyssey", by what counts for that kind of part. */
const BETTER = { speed: ['flies', 'faster', 'slower'], hp: ['holds', 'more', 'less'], health: ['holds', 'more', 'less'], dps: ['does', 'more damage', 'less damage'], cooling: ['cools', 'more', 'less'], power: ['gives', 'more power', 'less power'] };
export const against = (f) => { const [does, up, down] = BETTER[f.metric?.key] ?? ['is', 'better', 'weaker']; return `${does} ${Math.round(Math.abs(f.gain) * 100)}% ${f.gain > 0 ? up : down} than your ${f.stock.name}`; };

/** What to do with it: the words of answer() and the main button. The first of these that is true decides, the service says which one it is (verdict). */
function advice(view, d) { // d.beside: a list stands beside the answer and says how much room there is
  const { e, w, n } = d; const { best } = w; const home = view.me.place?.system ?? null; const { quiet } = care(view, d);
  const priced = (o, more = null) => [...aged(o, more), quiet]; const next = () => main({ ...NEXT, go: () => view.search() }); const only = w.placesSell === 1 ? 'the only shop that buys it' : null;
  const watch = async () => { await view.call('pin', e.id, !e.pinned); if (!e.pinned) view.toast('It is on your Home page now.'); view.again(); };
  switch (w.verdict) {
    case 'goal': return { words: 'Keep it', rest: 'for your goal', lines: [w.goal.title], button: main({ sign: 'goal', words: 'Open the goal', go: ['progress', { tab: 'goal', id: w.goal.id }] }) };
    case 'fits': return { words: 'Keep it', rest: `It fits your ${w.fits.ship.name} and ${against(w.fits)}`, button: main({ sign: 'swap', words: `Compare with your ${w.fits.stock.name}`, go: ['gear', { compare: [e.id, w.fits.stock.id] }] }) };
    case 'refine': { const { refine: r } = w; const { station: t } = r; const s = t && { place: t.station, short: t.short, here: t.flight?.here };
      return { words: 'Refine it first', number: rough(r.sum), unit: n ? null : unitOf(view, w), rest: n ? `aUEC for your ${num(n)} SCU` : null, lines: [n && best ? `${rough(r.more)} more than selling it raw, minus the refinery's fee` : [best ? `Sold raw it brings ${num(best.price)}` : r.ore.rawPrice ? `Raw it brought ${num(r.ore.rawPrice)}, ${howOld(r.ore.rawAt, 'ago')}` : 'Nobody has reported a price for it raw', '. The ', plainly(view, 'refinery'), ' takes a fee.'], !t && 'No refinery that takes it has been reported.'].filter(Boolean),
        button: t ? main({ sign: s.here ? 'refinery' : 'route', words: s.here ? 'Show me the steps' : toShop(s), go: ['way', { place: t.station, system: t.system, refine: { key: r.ore.key, scu: n || 1, method: r.methods?.[0]?.name } }] }) : main({ sign: 'refinery', words: 'Show all refineries', go: ['places', { tab: 'map', services: 'refinery' }] }) }; }
    case 'sell': {
      if (w.gem && !n) return { number: rough(w.gem), unit: 'aUEC for one gem', rest: there(best, home), lines: priced(best, `${num(best.price)} for 1 SCU`), button: lead(d, best) };
      if (w.cargo) return { words: w.refine ? 'Sell it raw' : null, number: num(best.price), unit: unitOf(view, w), rest: there(best, home), lines: priced(best, d.beside ? null : room(best, n)), button: lead(d, best) };
      if (w.band === 'leave' && !w.fly) return { words: BAND.leave, rest: `Shops pay ${num(best.price)}`, lines: ['Carry something that brings more, unless you want to use it'], button: next() };
      return n > 1 ? { over: w.band === 'keep' ? BAND.keep : null, number: num(best.sum ?? best.price * n), unit: `aUEC for ${num(n)}`, rest: there(best, home), lines: priced(best, only), button: lead(d, best) } : { over: BAND[w.band], number: num(best.price), unit: 'aUEC', rest: there(best, home), lines: priced(best, only), button: lead(d, best) };
    }
    case 'wikelo': return { words: 'Keep it', rest: 'for Wikelo', lines: [`No sell reports, but ${w.wanted === 1 ? 'one of his trades asks' : `${num(w.wanted)} of his trades ask`} for it`], button: main({ sign: 'swap', words: w.wanted === 1 ? 'See the trade' : `See the ${num(w.wanted)} trades`, go: w.wanted === 1 ? ['progress', { tab: 'trade', id: e.wanted[0].uuid }] : ['progress', { tab: 'wikelo', q: e.name }] }) };
    case 'craft': return { words: 'Keep it', rest: 'for crafting', lines: [`No sell reports, but ${plural(w.uses.count, 'blueprint')} ${w.uses.count === 1 ? 'asks' : 'ask'} for it`], button: main({ sign: 'blueprint', words: w.uses.count === 1 ? 'See the blueprint' : `See the ${num(w.uses.count)} blueprints`, go: ['blueprints', { material: w.uses.keys[0] }] }) };
    case 'buy': return { words: 'No sell reports', lines: [`Nobody has reported ${w.cargo ? 'a place' : 'a shop'} that buys it. ${w.cargo ? '1 SCU of it' : 'A new one'} costs ${num(w.buy.pick.price)}.`], button: main({ sign: 'shop', words: w.cargo ? 'Show who sells it' : 'Show where to buy one', go: w.cargo ? at(e.id, { places: 'buy' }) : ['gear', { id: e.id }] }) };
    case 'old': {
      if (w.why === 'full') return { words: 'Full everywhere', lines: [`${w.placesSell === 1 ? 'The only place that buys it was' : `All ${num(w.placesSell)} places that buy it were`} reported full, the last one ${howOld(w.last?.updatedAt, 'ago')}.`], button: main({ sign: 'pin', words: e.pinned ? 'You will be told' : 'Tell me when that changes', pressed: !!e.pinned, go: watch }) };
      return { words: `${num(w.last.price)} aUEC, ${old(w.last.updatedAt)}`, rest: there(w.last, home), lines: ['Nobody has reported since, so expect another price'], button: lead(d, w.last) };
    }
    default: return { words: 'No sell reports', lines: [w.plain || /Paint|Livery/i.test(e.what) ? 'Nobody has reported a price for it.' : `No shop, no trade and no goal we know of asks for it.${/armor|Helmet|Backpack|Undersuit|Shirt|Jacket|Legwear|Footwear|Gloves|Hat|Glasses/i.test(e.what) ? ' Leave it, unless you want to wear it.' : w.cargo ? '' : ' Leave it, unless you want to use it.'}`], button: next() };
  }
}

/** What it brings where the player stands, and what the way is worth. `far` false: without the flight, where a list of minutes stands beside it. */
export function near(view, d, { far = true } = {}) {
  const { w, n } = d; const { best, here } = w; if (!best || !here || best.here || best.was || !['sell', 'fits'].includes(w.verdict) || w.band === 'leave') return null;
  const gem = !n && w.gem ? w.piece : null; const more = n ? w.more ?? 0 : best.price - here.price; const shut = n > 0 && here.sum === null; 
  return [besides({ number: gem ? rough(here.price * gem) : num(here.price), words: here.was ? `in ${here.short}, ${wasHere(here)}` : `here in ${here.short}`, age: since(here), line: shut ? refuses(here) : null }),
    w.cargo && more > 0 && besides({ words: gem ? `${rough(more * gem)} more for one gem` : n ? `${num(more)} more for ${view.params.job ? '' : 'your '}${much(d, n)}` : `${num(more)} more for 1 SCU`, line: far && best.minutes != null ? `${flight(best)} of flight, plus take-off and landing` : null })];
}
/**
 * The head, the answer, what one has to know, and the main button: the same on the page of the thing and on the page of its places. What stands between them (`first`) and the button itself come apart.
 * The page of the places has other tabs there (`two`), and with a row picked another answer (`say`, `loud`). `only` stands below the button, so that the button comes first behind the answer.
 */
export function top(view, d, { two = sides(view, d), say: own = advice(view, d), loud = care(view, d).loud, before = null } = {}) {
  const { button, ...say } = own; const only = d.w.guided;
  const flat = view.form === 'narrow'; const warned = loud.length > 0 && (() => facts(loud, { key: 'care' })); // one column has room for the two sides beside the name, and the warnings stand under the button there: so both are in sight in the smallest window
  return { first: [two && (() => head(d, flat ? two : null)), two && !flat && (() => two), before, () => answer({ at: 'column', over: two ? null : head(d), ...say }), !flat && warned], button: () => (flat && warned ? [button, warned()] : button), only: () => onlyHere(view, only) };
}
/** What stands there when the thing of the address is not in the data. */
export const missing = (view) => ({ scene: 'crates', left: [() => empty({ at: 'column', words: 'This one is no longer in the data', main: main({ sign: 'search', words: 'Look up something else', go: () => view.search() }) })] });

// --- What loot is worth ---
/** All gear a shop buys, as homely() gives it: each with the price that counts, its place and the advice for one piece, the dearest first. What has only old reports has no price and stands last. */
export async function finds(view) {
  const rows = await view.call('sellable', reach(view)) ?? []; const bands = await view.call('worthOf', rows.map(({ id }) => ({ id, amount: 1 })), reach(view));
  return homely(rows.map(({ id, kind, name, what, illegal, lootable, best, sell, guided, usualSell, found }, i) => ({ id, kind, name, what, illegal, lootable, guided, found, usual: usualSell, price: best?.price ?? null, short: best?.short ?? null, system: best?.system ?? null, updatedAt: best?.updatedAt ?? null, band: bands[i].band, last: best ? null : sell })), (x) => [x.last ?? x]);
}
/** The star system that needs no sign in a list: the own one, or where nobody knows the place the only one that is in it. */
export const plainSystem = (view, systems) => { const all = [...new Set(systems.filter(Boolean))]; return view.me.place?.system ?? (all.length === 1 ? all[0] : null); };
/** What resting on the row of a find adds: what shops usually pay for it, and where it turns up. */
export const tells = (x) => [x.usual && x.usual !== x.price && `Usually ${num(x.usual)}.`, x.found && `Where it turns up: ${x.found}.`].filter(Boolean).join(' ') || null;
/** A find as a row of a list: what it is and where it brings that, the bar against the dearest one. */
export const findRow = (view, x, max, home = view.me.place?.system) => ({ id: x.id, go: at(x.id), picture: drawn(x), name: x.name, marks: x.illegal ? tag('illegal', { sign: 'forbidden', tone: 'bad' }) : null, line: [`${x.what}, ${x.short}`, x.system && x.system !== home && system(x.system)].filter(Boolean), number: num(x.price), age: x.updatedAt, bar: x.price / max, hint: tells(x) });

// --- Where it turns up ---
/** What only the web knows of a thing (where it turns up, its text and picture) takes seconds: the page stands without it and is asked again once it is there. */
const slow = new Map(); // id -> null while it is on its way, then the answer, with the time. One that failed is asked for again after five minutes, and stands until then
export function details(view, id) {
  const known = slow.get(id); const keep = (got) => slow.set(id, { ...got, at: Date.now() });
  if (!slow.has(id) || (known?.errors.length && Date.now() - known.at > 300000)) {
    if (known) keep(known); else slow.set(id, null);
    view.call('entryMore', id).then((got) => keep(got ?? { found: [], errors: [] }), () => keep({ found: [], errors: ['wiki'] })).then(() => { if (view.params.id === id) view.again(); });
  }
  return slow.get(id);
}
export const forget = (id) => slow.delete(id);
/** Whether a part fits the own ship is known once somebody looked up its slots. For a ship nobody did, that is done now, once: 'looking' until it is there, then the page is asked again; 'failed' when the site did not answer, 'offline' when there is no internet. */
const slots = new Map(); // ship -> one of these, or 'known'
export function fitting(view, ship, part) {
  const said = (word) => slots.set(ship.id, word);
  if (!slots.has(ship.id)) { said('looking'); view.call('shipPlan', ship.id).then((plan) => said(plan?.loaded ? 'known' : plan?.error === 'offline' ? 'offline' : 'failed'), () => said('failed')).then(() => { if (view.params.id === part) view.again(); }); }
  return slots.get(ship.id);
}
export const refit = (ship) => slots.delete(ship.id);
/** Without internet no site is to blame. */
export const unloaded = (offline) => (offline ? 'No internet, so some details are missing.' : 'Some details could not be loaded: Star Citizen Wiki.');
const SPOT = { 'Loot crates': ['per crate', 'crate'], 'Weapon racks': ['per rack', 'rifle'] };
/** How it is found, in words: { how, per: 'per crate', draw, chance: '~17%', where }. */
export const find = (f) => { const [per, draw] = SPOT[f.how] ?? ['per spot', /^Carried/.test(f.how) ? 'helmet' : 'crate']; return { how: f.how, per, draw, chance: f.chance == null ? null : `up to ${f.chance < 1 ? String(Math.round(f.chance * 10) / 10) : num(Math.round(f.chance))}%`, where: f.where }; };
