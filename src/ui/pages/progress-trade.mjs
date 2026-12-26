// One trade with Wikelo: what to bring, how much of it one has and where the rest comes from, what he gives, what has to be done first, and where to hand it in.
import { a, amount, and, answer, block, buttons, card, conditions, crates, facts, few, fold, links, main, num, numberField, outlines, picture, plural, rows, sceneFor, short, steps, tag, thingShown, tiles, way as far, wayTo, where } from '../parts/index.mjs';
import { drawingOf, findTrades, given, isOver, lacks, luckOf, patchName, prizeOf, several, sourceOf, toTrade, wantsOf } from './shared-progress-2.mjs';

const SHIPS = 'Ships and vehicles';
export const title = ({ t }) => (t ? prizeOf(t) : 'Wikelo');
export async function load(view) {
  const { id } = view.params; const trades = await view.call('wikelo'); const t = trades.find((x) => x.uuid === id); if (!t) return { t: null, trades, missing: trades.length ? '' : view.missing('jobs') || 'coming' };
  const prize = t.group === SHIPS && given(t)[0]?.entryId;
  const [job, { own }, wants, { rows: stations }, boot, ship] = await Promise.all([view.call('mission', id), view.call('goals'), wantsOf(view, t.wants), view.call('places', { q: 'wikelo' }), view.call('boot'), prize ? view.call('ship', prize) : null]);
  const from = view.me.place?.place; const flown = await Promise.all(stations.map((p) => (from ? view.call('flight', from, p.name) : null))); const time = (p) => flown[stations.indexOf(p)]?.seconds ?? Infinity; const [near = null] = [...stations].sort((a, b) => time(a) - time(b));
  const goal = own.find((g) => g.from?.id === id && wants.every((w) => stepOf(g, w))) ?? null; // one from before a patch, with another list, is no help here
  return { t, trades, wants, job, goal, hull: ship?.length && ship.width ? { name: ship.name, length: ship.length, width: ship.width } : null, patch: patchName(boot.versions.game), stations: stations.map((p) => ({ name: p.name, system: p.system })), near: near && { place: near.name, short: near.name.replace(/^Wikelo Emporium /, ''), system: near.system, ...flown[stations.indexOf(near)], here: from === near.name }, more: details(view, t) };
}
const named = (stations) => and(stations.map((p) => p.name.replace(/^Wikelo Emporium (.*?)( Station)?$/, '$1')), { word: 'or' });
const stepOf = (goal, w) => goal.steps.find((s) => s.text === w.name && s.need != null);

// What only the web knows, the picture of the prize and for what he gives a blueprint, takes seconds: the page stands without it and is asked again once it is there.
const slow = new Map();
function details(view, t) {
  if (!slow.has(t.uuid)) {
    slow.set(t.uuid, null); const id = t.sets ? null : given(t)[0]?.entryId;
    Promise.all([id ? view.call('entryMore', id).catch(() => null) : null, view.call('missionMore', t.uuid).catch(() => null)]).then(([thing, job]) => {
      slow.set(t.uuid, { image: thing?.image ?? null, url: thing?.url ?? null, plans: Object.fromEntries((job?.pools ?? []).flatMap((p) => p.items).filter((i) => i.blueprintId).map((i) => [i.name, i.blueprintId])) }); if (view.params.id === t.uuid) view.again(); });
  }
  return slow.get(t.uuid);
}
export const find = findTrades;

export function draw(view, d) {
  const { t, wants, job, goal, near, patch } = d; const all = ['progress', { tab: 'wikelo' }];
  const scene = sceneFor({ page: 'progress-trade' }); if (!t) return { scene, head: [() => (d.missing === 'coming' ? answer({ words: "Wikelo's trades are on their way", rest: 'They come in by themselves, this page fills in then.' }) : d.missing ? answer({ words: "Wikelo's trades could not be loaded", rest: 'Check that this PC is online, then try again.' }) : answer({ words: 'That trade is no longer in the data' }))], left: [() => (d.missing === 'never' ? main({ sign: 'undo', words: 'Try again', go: () => view.call('refresh') }) : !d.missing && main({ sign: 'swap', words: 'See all trades', go: all }))] };
  const have = (w) => (goal ? stepOf(goal, w).have : Math.min(w.have, w.need)); const open = wants.filter((w) => have(w) < w.need); const over = t.did || (goal && isOver(goal)); const none = !wants.length; const whole = !over && !none && !open.length; const { form } = view;
  const stop = whole && stops(d); const way = near && ['way', { place: near.place, system: near.system }]; const called = `The job is called "${t.title}"${t.rep ? ` and gives ${num(t.rep)} points.` : /[.?!]$/.test(t.title) ? '' : '.'}`; // so that one finds it in the mobiGlas
  const toJob = { sign: 'job', words: 'See the job', key: 'job', go: ['jobs', { tab: 'job', id: t.uuid }] }; const handed = { sign: 'check', words: 'I have traded it', key: 'traded', go: () => traded(view, d) };
  const lead = over ? { sign: 'swap', words: 'See all trades', go: all } : stop ? stop.main : whole ? (way ? { sign: 'route', words: wayTo(near), go: way } : handed) : none ? toJob : goal ? { sign: 'check', words: 'I have all of it', key: 'all of it', go: () => gather(view, d) } : { sign: 'goal', words: 'Add to goals', key: 'add', go: () => add(view, d) };
  const after = [
    () => !over && before(view, d),
    () => !over && !whole && near && block({ title: 'Hand it in', key: 'hand in', parts: [facts([{ sign: 'pin', words: far(near) ? `At ${where(near)}` : `At a Wikelo Emporium: ${named(d.stations)} in ${near.system}`, more: far(near) && d.stations.length > 1 && `${named(d.stations.filter((p) => p.name !== near.place))} Station will do, too.` }]), links([{ sign: 'route', words: 'Show the way', key: 'way', go: way }, { sign: 'book', words: 'About Wikelo', key: 'about him', go: ['help', { tab: 'guide', id: 'Wikelo' }] }])] }),
  ];
  return {
    scene, fill: form === 'tall', foot: form === 'narrow' ? after : [],
    head: [() => (over ? answer({ words: 'You have done this trade', rest: `He gave you ${prizes(t)}.` }) : whole ? answer({ words: stop ? `You have it all, but ${stop.words}` : `You have it all. Hand it in at ${near?.short ?? 'a Wikelo Emporium'}`, rest: `${gives(t)}.`, lines: [called] })
      : answer({ words: none ? 'What he wants is not known' : `Bring ${bring(open.map((w) => lacks(w, w.need - have(w))))}`, rest: `${gives(t)}.`, lines: [called, t.changed && `He asks for something else since ${patch}. This is the new list.`].filter(Boolean) }))],
    left: [
      () => main(lead),
      () => buttons([whole && lead !== handed && handed, (!none || over) && toJob, goal && { sign: 'goal', words: 'Open the goal', key: 'goal', go: ['progress', { tab: 'goal', id: goal.id }] }, t.onceOnly && !whole && { sign: t.did ? 'undo' : 'check', words: t.did ? 'I have not done it' : 'I have done it', key: 'did', go: () => did(view, t.uuid, !t.did) }, goal && over && !t.onceOnly && { sign: 'undo', words: 'Do it again', key: 'again', go: () => again(view, d) }].filter(Boolean)),
      ...(form === 'narrow' ? [] : after),
    ],
    cards: [
      () => !over && (wants.length > 4 ? card({ title: 'What he wants', key: 'wants', parts: rows({ about: 'What he wants', key: 'want', first: wants.length > 7 ? 6 : Infinity, rows: wants.map((w) => line(view, d, w, have(w))) }) }) : tiles(wants.map((w) => one(view, d, w, have(w))), { about: 'What he wants', across: wants.length > 1 && form !== 'wide' ? 2 : 1, key: 'wants' })),
      () => view.guided && job && !over && path(view, d, { some: wants.some((w) => have(w) > 0), whole }),
      () => reward(d, over ? 'You got' : 'You get'),
    ],
  };
}

// --- What he wants ---
/** What one reads at a glance: "2 Wikelo Favor and 15 ASD Secure Drives", "50 Wikelo Favor and 19 other things". */
const bring = (names) => (names.length < 4 && names.join('').length < 72 ? and(names) : `${names[0]} and ${plural(names.length - 1, 'other thing')}`);
const unit = (w) => `of ${num(w.need)}${w.scu ? ' SCU' : ''}`;
const field = (view, d, w, have, more) => numberField({ ear: `How many ${w.name}`, value: have, max: w.need, whole: !w.scu, unit: unit(w), key: `have ${w.name}`, onvalue: (n) => keep(view, d, w, n ?? 0), ...more });
/** Where one gets it, the surest way first. */
const from = (d, w, have) => sourceOf({ trades: d.trades, plans: d.more?.plans }, w, w.need - have);
/** What is written down of it somewhere: a number the player has told once is not asked for again. */
const lies = (w) => w.left.length > 0 && { sign: 'pin', words: `Written down: ${several(w.left.map((s) => `${num(s.amount)} in ${short(s.place)}`))}`, go: ['sell', { tab: 'left' }] };
const one = (view, d, w, have) => card({ title: w.name, key: `want ${w.name}`, go: w.entryId ? ['gear', { id: w.entryId }] : null, parts: [field(view, d, w, have, { words: 'I have' }), w.need <= 20 && crates({ have, of: w.need, unit: w.scu ? 'SCU' : w.name, look: 'squares', key: `drawn ${w.name}` }), facts([from(d, w, have), lies(w)].filter(Boolean))] });
const line = (view, d, w, have) => { const { sign, words, more, age: at, go } = from(d, w, have); return { id: w.name, name: w.name, line: [/^In /.test(words) && more ? `Found in ${more.replace(/^([^,]+), .*$/, '$1 and more')}` : words, sign === 'shop' && more, at].filter(Boolean), go: go ?? (w.entryId ? ['gear', { id: w.entryId }] : null), button: field(view, d, w, have, { look: 'inline' }) }; };

/** The whole way under Guide me: his first trade before it while that is open, and which step counts now, going by what is written down. */
function path(view, { t, trades, job }, { some, whole }) {
  const first = job.check.checks.find((c) => c.kind === 'first' && c.state !== 'ok')?.jobs?.[0]; const gate = first && trades.find((x) => x.uuid === first.uuid); const at = whole ? job.steps.length - 1 : some ? 1 : 0;
  const all = job.steps.map((s, i) => ({ title: s.big, line: s.small?.replace(/^F1,/, '[F1]'), draw: s.way ?? s.draw, state: gate || i > at ? 'next' : i < at ? 'done' : 'now' }));
  return card({ title: 'How it goes', key: 'how', parts: steps({ look: 'drawn', key: 'how it goes', rows: gate ? [{ title: 'Do his first trade', line: `"${gate.title}"`, draw: 'talk', state: 'now', go: toTrade(gate) }, ...all] : all }) });
}

// --- What he gives ---
const prizes = (t) => { const all = given(t); const say = (g) => (g.count > 1 ? amount(g) : t.group === 'Favors and parts' ? a(g.name) : `the ${g.name}`); return t.sets ? luckOf(t) : all.length < 3 ? and(all.map(say)) : t.group === 'Armor and clothes' ? `${num(all.length)} pieces of armor` : `${say(all[0])} and ${num(all.length - 1)} more`; };
const gives = (t) => `Then Wikelo ${t.sets ? `draws ${luckOf(t)} at random` : `gives you ${prizes(t)}`}`;
function reward({ t, more, hull }, title) {
  const ship = t.group === SHIPS; const [first, ...rest] = given(t); const page = (g) => (g.entryId ? [ship && g === first ? 'ships' : 'gear', { id: g.entryId }] : null);
  const once = t.onceOnly && 'This trade works only once.'; const rare = t.sets?.filter((s) => s.rare).length ?? 0;
  const shape = () => (hull ? outlines({ ships: [hull], size: 'head', high: 260, note: null }) : thingShown({ picture: drawingOf(t) })); // never the photo of another ship beside its name
  if (t.sets) return card({ title, key: 'prize', size: 'l', says: 'A random prize', line: [`He draws ${luckOf(t)}.`, rare > 0 && `${few(rare, true)} more almost never ${rare === 1 ? 'comes' : 'come'}.`, once].filter(Boolean), parts: fold({ words: 'What he can draw', count: t.sets.length, key: 'sets' }, () => rows({ about: 'What he can draw', key: 'set', look: 'one', first: 8, rows: t.sets.map(({ rare, items: [a, ...b] }, i) => ({ id: i, name: amount(a.count > 1 ? a : { name: a.name }), marks: rare ? [tag('very rare')] : [], line: b.length ? `with ${several(b.map((x) => amount(x)))}` : null, go: page(a) })) })), side: picture({ name: 'crates' }) });
  return card({ title, key: 'prize', size: more?.image ? 'l' : 'm', says: first.count > 1 ? amount(first) : first.name, line: once || null, parts: rest.length > 0 && rows({ about: title, key: 'prizes', look: 'one', first: 5, rows: rest.map((g) => ({ id: g.name, name: g.count > 1 ? amount(g) : g.name, go: page(g) })) }),
    link: page(first) && { sign: ship ? 'ship' : 'gear', words: ship ? 'See the ship' : 'See what it is', key: 'see', go: page(first) }, side: more?.image ? picture({ url: more.image, alt: first.name, credit: { words: 'Star Citizen Wiki', go: more.url }, larger: true, instead: shape }) : shape() });
}

// --- What has to be done first ---
const STATE = { ok: 'yes', no: 'step' }; const WANTED = ['help', { tab: 'answer', id: 'wanted-by-law' }];
function before(view, { t, job, trades }) {
  const rows = (job?.check.checks ?? []).filter((c) => c.kind !== 'once' && (view.form !== 'wide' || c.state !== 'ok')).map((c) => { // the low wide window has no room for what is settled anyway
    const [first, more] = c.jobs ?? []; const only = c.kind === 'first' && first && !more; const trade = only && trades.find((x) => x.uuid === first.uuid); const open = c.state !== 'ok';
    return { state: STATE[c.state] ?? c.state, words: c.text, mine: c.mine, go: trade ? toTrade(trade) : c.rank ? ['progress', { tab: 'rank', id: c.rank.id }] : null, tick: open && only && { words: 'I have done it', key: `did ${first.uuid}`, on: false, onturn: () => did(view, first.uuid, true) },
      button: open && c.rank ? { words: 'I have it', key: `have ${c.rank.id}`, go: () => ranked(view, c.rank) } : open && c.kind === 'crime' ? { words: 'How to lose it', key: 'lose it', go: WANTED } : null };
  });
  return rows.length > 0 && block({ title: 'Before that', key: 'before', parts: conditions(rows, { about: 'Before that', key: `before ${t.uuid}` }) });
}
/** All of it is there, but he doesn't trade yet: his first trade is open, the rank too low, or one is wanted. What to do about it. */
function stops({ trades, job }) {
  const open = (job?.check.checks ?? []).filter((c) => c.state !== 'ok'); const first = trades.find((x) => x.uuid === open.find((c) => c.kind === 'first')?.jobs[0]?.uuid); if (first) return { words: `he wants "${first.title}" done first`, main: { sign: 'swap', words: 'See his first trade', go: toTrade(first) } };
  const no = open.find((c) => c.state === 'no'); return !no ? null : no.rank ? { words: `you need the rank ${no.rank.name} first`, main: { sign: 'ladder', words: 'Show this ladder', go: ['progress', { tab: 'rank', id: no.rank.id }] } } : no.kind === 'crime' ? { words: 'get rid of your CrimeStat first', main: { sign: 'wanted', words: 'How to lose it', go: WANTED } } : null;
}
async function ranked(view, { id, min, have }) { const say = async (n) => { await view.call('setRep', id, n); view.again(); }; await say(min); view.toast('Noted.', { undo: () => say(have ?? null) }); }
async function did(view, uuid, on) { await view.call('setDid', uuid, on); view.toast('Noted.', { undo: async () => { await view.call('setDid', uuid, !on); view.again(); } }); view.again(); }

// --- The goal that keeps the numbers. The helper has no other place for "I have 3 of 15" ---
/** The goal of this trade, made now if there is none. What is written down somewhere goes along. Two numbers typed one after the other make one goal. */
const goalOf = (view, d) => (d.goal ? Promise.resolve(d.goal) : d.making ??= (async () => { const g = await view.call('addGoalFrom', 'wikelo', d.t.uuid); for (const w of d.wants) if (w.have > 0) await view.call('count', g.id, stepOf(g, w).id, Math.min(w.have, w.need)); return (d.goal = g); })());
const opens = { button: { words: 'Open goals', go: ['progress', { tab: 'goals' }] } };
async function add(view, d) { await goalOf(view, d); view.toast('Added to your goals.', opens); view.again(); }
async function keep(view, d, w, typed) { const n = w.scu ? typed : Math.floor(typed); const made = !d.goal; if (made && !(n > 0)) return; const goal = await goalOf(view, d); // nothing brought is no reason for a goal
  await view.call('count', goal.id, stepOf(goal, w).id, n); if (made) view.toast('Added to your goals.', opens); view.again(); }
const counted = async (view, d, to) => { for (const w of d.wants) await view.call('count', d.goal.id, stepOf(d.goal, w).id, to(w)); view.again(); };
async function gather(view, d) { const was = new Map(d.wants.map((w) => [w, stepOf(d.goal, w).have])); await counted(view, d, (w) => w.need); view.toast('Noted: you have all of it.', { undo: () => counted(view, d, (w) => was.get(w)) }); }
/** Handed in: the last step is done, and with it the goal. */
async function traded(view, d) {
  const goal = await goalOf(view, d); const last = goal.steps.at(-1); const say = async (on) => { await view.call('check', goal.id, last.id, on); if (d.t.onceOnly) await view.call('setDid', d.t.uuid, on); view.again(); };
  await say(true); view.toast('Noted. Have fun with it!', { undo: () => say(false) });
}
/** The same trade once more: nothing brought yet, nothing handed in. */
async function again(view, d) {
  const was = new Map(d.wants.map((w) => [w, stepOf(d.goal, w).have])); const last = d.goal.steps.at(-1); const say = async (on, to) => { await view.call('check', d.goal.id, last.id, on); await counted(view, d, to); };
  await say(false, () => 0); view.toast('It starts from nothing again.', { undo: () => say(true, (w) => was.get(w)) });
}
