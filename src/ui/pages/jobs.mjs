// Jobs: what is open to the player, what is one step away, what the helper cannot judge yet, and all there are. The list stands at the left, the job opened in it at the right.
import { answer, bars, block, button, buttons, card, empty, fold, h, legend, link, links, main, note, minutes, num, onlyIn, pick, plural, rows, sign, start, table, tag, tabs, textField, toggle } from '../parts/index.mjs';
import { sceneFor } from '../parts/index.mjs';
import { movedNote, movedOf, patchName } from './shared-home.mjs';
import { bad, count, elsewhere, hourly, jobOf, jobSide, kind, leading, legal, meant, none, openOf, openSide, runs, seek, sum, tags } from './shared-jobs.mjs';

export const title = (d, view) => ({ near: 'What opens the most jobs?', ask: 'What must I tell the helper, so that it knows?', all: 'What is there at all?' })[view.params.tab] ?? 'Which job pays best for my time?';
export const lists = ['jobs'];
export const every = 30; // the time that is left for the job one is on

// --- What is asked for ---
const ORDER = { payHour: 'Best for your time', pay: 'Most pay', rep: 'Most points', repHour: 'Points for your time', opens: 'Opens the most jobs', name: 'Name' };
const TAKEN = { mobi: 'In the mobiGlas', guild: 'Guild Hall', local: 'Notice board', spot: 'On the spot' };
const FILTERS = ['q', 'by', 'type', 'minutes', 'system', 'solo', 'blueprintsOnly', 'events', 'at', 'show'];
let mine = {}; // the filters set by hand, and `table` where the list stands as one: what the settings keep, and what was pressed a moment ago. What a link brings counts for that visit only, and a word one searched for is not kept
const set = (all) => Object.fromEntries(FILTERS.filter((k) => all[k] != null && all[k] !== '' && all[k] !== false && !(k === 'by' && !ORDER[all[k]])).map((k) => [k, all[k]]));
const save = (view, patch) => { mine = { ...mine, ...patch }; return view.call('setSettings', { jobs: mine }); };
const brought = ({ params }) => !params.own && Object.keys(set(params)).length > 0;
const filters = (view) => (brought(view) ? set(view.params) : { ...set(mine), ...set({ q: view.params.q }) });
const plain = (view) => view.params.tab === 'all' || view.params.all || view.params.filters || brought(view);
async function change(view, patch) {
  const back = { id: null, rows: null }; if (brought(view)) return view.set({ ...patch, ...back });
  const { q, ...more } = patch; if (Object.keys(more).length) await save(view, more); return view.set({ ...back, ...('q' in patch && { q: q || null, own: q ? true : null }) });
}
const clear = async (view) => { const no = Object.fromEntries(FILTERS.map((k) => [k, null])); await save(view, no); view.set({ ...no, own: null, id: null, rows: null }); };
const shut = (view) => ({ filters: null, ...(view.params.tab !== 'all' && { all: true }) }); // what was chosen in the filters holds in the long list, whichever way one came to them
const STEP = 50; const OPEN = new Set(['yes', 'likely']); const few = (view) => (view.form === 'wide' ? 5 : 6);

export async function load(view) { const [d, counts] = await Promise.all([gather(view), count(view)]); return { ...d, counts }; }
/** By the hour the service puts a job behind a jump tunnel a little lower than its pay. That picks the one answer; a long list goes by the number one sees. What it puts at the end stays there: off, out of an older list, of an event nobody asked for, without a number. */
const byNumber = (list, f) => { const late = (r) => (r.off ? 4 : 0) + (r.older ? 2 : 0) + (r.event && f.q && !f.events ? 1 : 0); return [...list].sort((a, b) => late(a) - late(b) || (b.value ?? -1) - (a.value ?? -1)); };
async function gather(view) {
  const { tab = 'can', id = null } = view.params; mine = view.settings.jobs ?? {}; const you = await view.call('you');
  if (tab === 'ask') { const [about, events] = await Promise.all([view.call('unknowns'), view.call('events')]); return { kind: 'ask', ...about, events, known: you.ranks.known, all: you.ranks.all }; }
  if (plain(view)) {
    const f = filters(view); const within = tab === 'can' || tab === 'near' ? tab : ''; const whole = !!mine.table && !id && !view.params.filters; const most = view.params.rows ?? 7; const by = f.by ?? 'payHour';
    const [list, boot] = await Promise.all([view.call('missions', { ...f, mine: within, by, rest: true, limit: whole || by === 'payHour' ? 5000 : most + 1 }), view.call('boot')]);
    const all = (by === 'payHour' ? byNumber(list.rows, f) : list.rows).slice(0, whole ? undefined : most + 1).map((r) => ({ uuid: r.uuid, title: r.title, from: r.from, type: r.type, can: r.did ? 'did' : (within === 'near' || r.near) && r.can !== 'yes' && r.can !== 'likely' ? 'near' : r.can, miss: r.miss, rank: r.missRank && { more: r.missRank.more, over: !!r.missRank.most && r.missRank.more === 0 }, why: r.why, value: r.value, net: r.net, rough: r.rough, minutes: r.minutes, perHour: r.perHour, gain: r.gain, opens: r.opens, own: r.own, systems: r.systems, also: r.also, illegal: r.illegal, off: r.off, older: r.older, event: r.event, isNew: r.isNew }));
    const fits = all.slice(0, view.params.rows ?? few(view)).filter((r) => !r.off && !shipless(view, r)); const free = fits.find((r) => OPEN.has(r.can)) ?? fits.find((r) => r.can === 'ask'); // the list goes by its number; beside it stands a job that can be taken, or one of which nobody knows that it cannot
    const top = whole || view.params.filters ? null : id ?? (free ?? all[0])?.uuid ?? null;
    return { kind: 'plain', f, whole, rows: all, total: list.total, counted: list.counted, hidden: list.hidden, kinds: list.kinds, patch: patchName(boot.versions.game), id: top, job: top && await jobOf(view, top, { ask: !!id }) };
  }
  if (tab === 'near') {
    const [all, ladders, list] = await Promise.all([view.call('openers'), view.call('nextRanks', { limit: 20 }), view.call('missions', { mine: 'near', limit: 1 })]); const [best] = all; const first = id ?? best?.uuid ?? null; const slim = ({ hard: _, ...r }) => r;
    return { kind: 'near', n: list.total, hidden: list.hidden, known: you.ranks.known, close: all.filter((r) => r === best || (r.own && r.paid)).map(slim), far: all.filter((r) => r !== best && !(r.own && r.paid) && r.asks > best.asks).map(slim), ladders: ladders.filter((r) => r.opens.count > 0).map(({ job: _, ranks: __, ...r }) => ({ ...r, best: r.opens.perHour ?? 0 })).sort((a, b) => b.opens.count - a.opens.count || b.best - a.best), id: first, job: first && await jobOf(view, first, { ask: !!id }) };
  }
  const d = await openOf(view); const first = id ?? d.rows[0]?.uuid ?? null;
  const [moved, about, boot] = await Promise.all([movedOf(view, you.ranks.moved), d.beginner && !you.ranks.all ? view.call('unknowns') : null, view.call('boot')]);
  return { kind: 'can', ...d, moved, patch: boot.versions.game, settles: about?.settles ?? 0, id: first, job: first && await jobOf(view, first, { ask: !!id }) };
}

export const draw = (view, d) => ({ ...({ ask: unknown, plain: d.whole ? asATable : listed, near: nearby, can: open }[d.kind])(view, d), counts: d.counts });

const BEHIND = sceneFor({ page: 'jobs' });
/** The list at the left, the job at the right, the way from one to the next where only one of them has room. */
function beside(view, d, { rows: list, left, under = [], scene = BEHIND, ...more }) {
  const id = view.params.id ?? (view.form === 'narrow' ? null : d.id); const side = d.job && jobSide(view, d.job, { under, from: d.kind === 'near' }); const at = list.findIndex((r) => r.uuid === id); const go = (r) => (r ? () => view.set({ id: r.uuid }) : null);
  return { scene: id ? side.scene : scene, fill: true, lists: { open: id, back: { words: 'Back to Jobs', go: () => view.set({ id: null }), previous: at > 0 ? go(list[at - 1]) : null, next: at < 0 ? null : go(list[at + 1]) } }, left: left(id, id ? side.scene : scene), right: side?.right, cards: side?.cards, ...(view.params.id && d.job?.m && { thing: { id: d.job.id, kind: 'job', name: d.job.m.title } }), ...more };
}

// --- Open to you ---
function open(view, d) {
  return beside(view, d, { rows: d.rows, left: (id, behind) => openSide(view, d, { open: id, behind }), head: d.moved.length > 0 && [() => movedNote(view, d)], under: [
    d.only && (() => note({ sign: 'helmet', key: 'only', words: `${onlyIn(d.only)}.`, buttons: [{ words: 'Look everywhere', go: () => view.set({ everywhere: true, id: null }) }] }))].filter(Boolean) });
}

// --- One step away ---
function nearby(view, d) {
  if (!d.n) return { scene: BEHIND, left: [() => empty({ at: 'column', words: 'Nothing is one step away right now', main: main({ words: 'Show what is open to you', sign: 'job', go: ['jobs', { tab: 'can' }] }) })] };
  const [next] = d.ladders; const ranks = (o) => rows({ key: 'ladders', about: 'Ranks that come next', more: false, rows: d.ladders.map((r) => ({ id: r.id, go: ['progress', { tab: 'rank', id: r.id }], name: r.faction, number: `${num(r.need)} more`, line: `opens ${plural(r.opens.count, 'job')}${r.best ? `, ${r.opens.count > 1 ? 'the best ' : ''}${hourly(r.best)} an hour` : ''}`, bar: r.rep / r.next.min })), ...o });
  if (!d.close.length && !d.far.length) { // who has done every job that comes first gets on by points alone
    const all = { words: `Show all ${num(d.n)}`, sign: 'job', go: ['jobs', { tab: 'near', all: true }] }; if (!next) return { scene: BEHIND, left: [() => empty({ at: 'column', words: `${plural(d.n, 'job')} one step away`, main: main(all) }), () => legal(view, d.hidden)] };
    return { scene: BEHIND, low: true, head: [() => answer({ words: `${num(next.need)} more points with ${next.faction} open ${plural(next.opens.count, 'job')}`, rest: `${plural(d.n, 'job is', 'jobs are')} one step away, and no other job comes first any more.` })], left: [() => buttons([main({ words: 'Show this ladder', sign: 'ladder', go: ['progress', { tab: 'rank', id: next.id }] }), link(all)]), () => legal(view, d.hidden)], cards: [() => card({ title: 'Ranks that come next', side: ranks({ first: 6 }) })] };
  }
  const far = (r) => [r.net == null ? 'no pay listed' : `${sum(r)} in ${minutes(r.minutes)}`, ...elsewhere(r), bad(r)];
  const [best] = d.close; const why = best && [start([best.own && 'in your star system', best.onceOnly && 'comes only once'].filter(Boolean).join(', ')), best.now > 0 && `${best.now === best.asks ? 'All' : num(best.now)} ${best.now === 1 ? 'opens' : 'open'} right after it`].filter(Boolean).map((x) => `${x}.`).join(' ');
  const row = (large) => (r, i, all) => ({ id: r.uuid, go: () => view.set({ id: r.uuid }), name: r.title, number: num(r.asks), unit: large && !i ? 'jobs ask for it first' : null, line: large && i ? [minutes(r.minutes), ...elsewhere(r), bad(r)] : far(r), bar: r.asks / Math.max(...all.map((x) => x.asks)) });
  return beside(view, d, { rows: [...d.close, ...d.far], left: (id) => [
    () => answer({ at: 'column', words: `${plural(d.n, 'job')} one step away` }), view.form !== 'narrow' && (() => legal(view, d.hidden)),
    ...leading(view, { key: 'openers', about: 'Jobs that others ask for first', open: id, rows: d.close.map(row(true)), lead: { note: why }, first: view.form === 'wide' ? 3 : 4, more: false }), view.form === 'narrow' && (() => legal(view, d.hidden)),
    d.far.length > 0 && (() => fold({ words: 'More, far away or without pay', key: 'far', count: d.far.length }, () => rows({ key: 'far', about: 'Far away or without pay', open: id, rows: d.far.map(row(false)) }))),
    () => (d.ladders.length ? block({ title: 'Or earn points', key: 'ladders', parts: ranks({ first: 2 }) }) : !d.known && note({ sign: 'ladder', key: 'ladders', words: 'Which rank comes next shows here once the helper knows yours.', buttons: [{ words: 'Read my ranks', go: ['progress', { tab: 'you', read: true }] }] })),
    () => links([{ sign: 'filter', words: `Filter all ${num(d.n)}`, go: ['jobs', { tab: 'near', all: true }] }], { at: 'foot' }),
  ].filter(Boolean) });
}

// --- Not known yet ---
function unknown(view, d) {
  const fresh = !d.known; const most = d.ladders.slice(0, view.form === 'tall' ? 8 : 5); const read = { sign: 'scanner', go: ['progress', { tab: 'you', read: true }] }; const all = { sign: 'check', go: () => none(view) };
  const events = () => card({ title: 'Does the game show an event right now?', line: 'The game\u2019s data does not say which one runs.', key: 'events', side: [pick({ about: 'Events', many: true, value: d.events.filter((e) => e.on).map((e) => e.name), rows: d.events.map((e) => ({ value: e.name, words: e.name, count: e.names })), onpick: (now) => { const e = d.events.find((x) => x.on !== now.includes(x.name)); return e && runs(view, e.name, !e.on); } }), d.events.some((e) => e.on) && link({ words: 'Show its jobs', sign: 'job', go: ['jobs', { tab: 'can', events: true }] })].filter(Boolean) });
  // the ranks are settled: what is left hangs on jobs done before, and those are ticked where they are asked for
  if (!d.settles) return { scene: 'gate', low: true, left: [() => empty({ at: 'column', words: d.unread ? 'Nothing left to ask about your ranks' : 'The helper can judge every job', line: d.unread ? `${plural(d.unread, 'job still hangs', 'jobs still hang')} on what you did before. You can tick that on the page of each job.` : d.blind > 0 && `Only for ${num(d.blind)} the game\u2019s data itself does not say enough.`, main: main({ words: 'Show what is open to you', sign: 'job', go: ['jobs', { tab: 'can' }] }) })], cards: [events] };
  return { scene: 'doors', low: true, head: [() => answer({ words: `One answer settles ${num(d.settles)} of these ${num(d.unread)} jobs`, rest: fresh ? 'Is your character new?' : `Have you done jobs for anyone else than the ${num(d.known)} whose rank is known?` })],
    left: [() => main(fresh ? { ...all, words: 'Yes, I have no points with anybody yet' } : { ...read, words: 'Yes, read my ranks' }), () => buttons([fresh ? { ...read, words: 'No, read my ranks' } : { ...all, words: 'No, for nobody else' }]), () => legal(view), d.blind > 0 && (() => h('p.quiet', `For ${plural(d.blind, 'job')} the game\u2019s data itself does not say enough.`))].filter(Boolean),
    cards: [most.length > 0 && (() => card({ title: 'Or begin with the rank that settles the most', side: bars({ look: 'rows', about: 'Jobs that wait for a rank', rows: most.map((r) => ({ id: r.id, name: `${r.faction}${/^(Standing|Guild rank)$/.test(r.label) || r.faction.includes(r.label) ? '' : `, ${r.label.toLowerCase()}`}`, value: r.jobs, number: num(r.jobs), go: ['progress', { tab: 'you', read: true, first: r.id }] })) }) })),
      events].filter(Boolean) };
}

// --- The plain list, wherever a search, a filter or another order is set ---
const SAYS = { yes: ['check', 'Open to you'], likely: ['half', 'Most likely open'], near: ['step', 'One step away'], ask: ['question', 'Not known yet'], no: ['lock', 'Not open'], did: ['check', 'You have done it'] };
const NUMBER = { payHour: 'an hour', pay: 'aUEC', rep: 'points', repHour: 'points an hour', opens: 'jobs ask for it', name: 'aUEC' };
/** What is missing, in as few words as it takes. all: also how many things more. */
function lacks(r, all = false) {
  const [, box] = /for (\d+ SCU boxes)$/.exec(r.why ?? '') ?? []; const [, work] = /that can (salvage|refuel|mine)/.exec(r.why ?? '') ?? []; const [, first, rest = ''] = /^(.*?)( and \d+ more things?)?$/.exec(r.miss ?? '') ?? [];
  const ship = !r.why ? null : box ? `needs a ship for ${box}` : work ? `needs a ${{ salvage: 'salvage', refuel: 'refueling', mine: 'mining' }[work]} ship` : r.why;
  return r.can === 'did' ? 'you have done it' : r.miss ? (!r.rank ? first : `${r.rank.over ? 'your rank is too high' : r.rank.more == null ? 'rank not known' : `${num(r.rank.more)} more points`}`) + (all ? rest : '') + (all && ship ? `, ${ship}` : '') : ship;
}
const shipless = (view, r) => r.can !== 'did' && !!r.why && !!view.me.ship && !/multi-tool/.test(r.why);
/** What stands against a job, in a line of its own under its name, so that all rows are built alike: the ship before a rank, because no answer changes it. As a chip while it is short; what is longer has to wrap. */
function against(view, r) {
  const ship = shipless(view, r) && 'needs another ship';
  const words = ship || lacks(r); return !words ? null : h('span.inline', words.length > 22 ? words : tag(words));
}
const shows = (r, by) => (by === 'name' ? r.net != null && sum(r) : r.value == null ? null : by === 'payHour' ? hourly(r.value) : by === 'pay' ? sum(r) : by === 'repHour' ? hourly(r.value) : num(r.value));
/** What is set, each with a cross to take it away. */
const said = (f, d) => FILTERS.filter((k) => f[k] != null).map((k) => ({ value: k, words: { q: `\u201c${f.q}\u201d`, by: ORDER[f.by], type: kind(f.type), minutes: `Up to ${minutes(f.minutes)}`, system: f.system, solo: 'Doable alone', blueprintsOnly: 'Can give a blueprint', events: 'Event jobs too', at: TAKEN[f.at], show: f.show === 'new' ? `New in ${d.patch}` : 'Switched off right now' }[k] }));
const chips = (view, d) => pick({ look: 'set', about: 'What is set', key: 'set', rows: said(d.f, d), onpick: (k) => change(view, { [k]: null }) });
const whole = (view, d) => { const { tab } = view.params; const some = Object.keys(d.f).some((k) => k !== 'by'); return tab === 'near' ? `${plural(d.total, 'job')} one step away` : tab === 'all' ? (some ? plural(d.total, 'job fits', 'jobs fit') : view.settings.legalOnly ? plural(d.total, 'legal job in all', 'legal jobs in all') : plural(d.total, 'job in the game', 'jobs in the game')) : `${plural(d.total, 'job')} open to you`; };
const order = (view, d) => tabs({ about: 'Order', open: { payHour: 'payHour', pay: 'pay' }[d.f.by ?? 'payHour'] ?? null, onpick: (by) => change(view, { by: by === 'payHour' ? null : by }), rows: [{ id: 'payHour', words: 'By the hour' }, { id: 'pay', words: 'In all' }], end: legal(view, d.hidden) });
const filterButton = (view) => { const on = !!view.params.filters; return button({ kind: 'small', sign: 'filter', words: 'Filters', key: 'filters', pressed: on, go: () => view.set(on ? shut(view) : { filters: true, id: null }) }); };
const tableButton = (view) => button({ kind: 'small', sign: 'table', words: 'As a table', key: 'as a table', go: async () => { await save(view, { table: true }); view.set({ id: null, ...shut(view) }); } });

function listed(view, d) {
  if (!d.total && !view.params.filters) return nothing(view, d);
  const by = d.f.by ?? 'payHour'; const shown = view.params.rows ?? few(view); const here = d.rows.slice(0, shown); const next = d.rows[shown]; const without = d.total - d.counted; const some = d.counted > 0; const states = Object.keys(SAYS).filter((k) => here.some((r) => r.can === k)); const riddles = states.filter((k) => !here.some((r) => r.can === k && !shipless(view, r) && lacks(r))); // a sign whose reason stands beside it in words needs no key
  const left = (id) => [
    () => answer({ at: 'column', words: whole(view, d) }), () => (view.params.filters ? legal(view, d.hidden) : order(view, d)), () => buttons([filterButton(view), tableButton(view), chips(view, d)]),
    () => rows({ key: 'jobs', about: 'Jobs', open: id, heads: { name: null, number: [/^(pay|name)/.test(by) && [meant(by), ' '], NUMBER[by]] }, rows: here.map((r) => ({ id: r.uuid, go: () => view.set({ id: r.uuid, ...(view.params.filters && shut(view)) }), name: r.title, sign: SAYS[r.can][0], marks: [h('span.unseen', SAYS[r.can][1]), ...tags(r)], line: [...elsewhere(r), r.minutes != null && minutes(r.minutes)].filter(Boolean), drawn: against(view, r), number: shows(r, by) || null })) }),
    next && (() => buttons([{ kind: 'small', words: `Show ${num(Math.min(STEP, d.total - shown))} more`, key: `jobs ${next.uuid}`, go: () => view.set({ rows: shown + STEP }) }])), // its place is taken by the first new row, and with it the focus
    states.length > 1 && riddles.length > 0 && (() => legend(riddles.map((k) => ({ mark: sign(SAYS[k][0], { size: 18 }), words: SAYS[k][1] })))),
    without > 0 && by !== 'name' && shown > d.counted && (() => h('p.quiet', some ? `${num(without)} of the ${num(d.total)} have no known ${by === 'opens' ? 'number' : /rep/.test(by) ? 'points or time' : by === 'pay' ? 'pay' : 'pay or time'}, so they stand at the end.` : `None of these jobs says ${/rep/.test(by) ? 'how many points it gives' : 'what it pays'}.`)),
  ].filter(Boolean);
  return view.params.filters ? { scene: 'space', fill: true, lists: { open: 'filters', back: { words: 'Back to the list', go: () => view.set(shut(view)) } }, left: left(null), ...choices(view, d) } : beside(view, d, { rows: here, left, scene: 'space' });
}
/** Nothing fits: why, and what brings something back. */
function nothing(view, d) {
  const word = d.f.q && Object.keys(d.f).length === 1; const [words, line, first] = d.hidden > 0 ? [`${plural(d.hidden, 'job fits', 'jobs fit')}, but ${d.hidden === 1 ? 'it is' : 'they are'} illegal`, null, { words: d.hidden === 1 ? 'Show it' : 'Show them', sign: 'job', go: () => view.call('setSettings', { legalOnly: false }) }]
    : word ? [`No job has \u201c${d.f.q}\u201d in its name`, 'Try one word of it.', { words: 'Clear the search', sign: 'close', go: () => clear(view) }] : ['No job fits all of these filters', null, { words: 'Clear the filters', sign: 'close', go: () => clear(view) }];
  return { scene: 'space', left: [() => empty({ at: 'column', words, line, main: main(first) }), () => (word ? null : chips(view, d)), () => buttons([filterButton(view)])] };
}
/** Every filter there is, beside the list that changes with it. */
function choices(view, d) {
  const { f } = d; const all = d.kinds.length > 8 ? 7 : 8; const hinted = (el, hint) => { if (hint) el.dataset.hint = hint; return el; };
  const line = (words, k, first, options, hint = null) => block({ level: 3, title: words, key: k, parts: hinted(pick({ about: words, key: k, value: f[k] ?? null, rows: [{ value: null, words: first }, ...options], onpick: (v) => change(view, { [k]: v }) }), hint) });
  const only = (words, k, on, hint = null) => hinted(toggle({ words, key: k, on: f[k] === on, onturn: (yes) => change(view, { [k]: yes ? on : null }) }), hint);
  const kinds = d.kinds.map((k) => ({ value: k.name, words: kind(k.name), count: k.count })); const big = kinds.slice(0, all); const small = kinds.slice(all); const show = small.some((k) => k.value === f.type);
  return {
    right: [() => answer({ at: 'scene', words: Object.keys(f).some((k) => k !== 'by') ? plural(d.total, 'job fits', 'jobs fit') : 'What should the job be like?', level: 2 }), () => buttons([main({ words: `Show ${plural(d.total, 'job')}`, sign: 'job', off: d.total ? null : 'No job fits all of these filters', go: () => view.set(shut(view)) }), Object.keys(f).length > 0 && link({ words: 'Clear all', sign: 'close', go: () => clear(view) })])],
    cards: [() => card({ title: 'Only', size: 'fill', key: 'all filters', parts: [only('Doable alone', 'solo', true, 'Jobs the game has not rated are left out.'), only('Can give a blueprint', 'blueprintsOnly', true), d.patch && only(`New in ${d.patch}`, 'show', 'new'), only('Event jobs too', 'events', true), only('Switched off right now', 'show', 'off')].filter(Boolean), side: [
      textField({ hint: 'A job, a company or a kind', key: 'q', value: f.q ?? '', onvalue: (q) => change(view, { q }), onenter: async (q) => { await change(view, { q }); view.set(shut(view)); } }),
      line('Where', 'system', 'Anywhere', ['Stanton', 'Pyro', 'Nyx'].map((x) => ({ value: x, words: x }))), line('Takes', 'minutes', 'Any time', [[15, 'Up to 15 min'], [30, '30 min'], [60, '1 hour']].map(([value, words]) => ({ value, words })), 'Jobs without a known time are left out.'),
      line('Kind', 'type', 'All', [...big, ...(show ? small : [])]), !show && small.length > 0 && fold({ words: `${num(small.length)} more kinds`, key: 'kinds' }, () => pick({ about: 'More kinds', value: null, rows: small, onpick: (v) => change(view, { type: v }) })),
      line('You take it', 'at', 'Anywhere', Object.entries(TAKEN).map(([value, words]) => ({ value, words }))), line('Order', 'by', ORDER.payHour, Object.entries(ORDER).slice(1).map(([value, words]) => ({ value, words })))].filter(Boolean) })],
  };
}
/** The same jobs as a table over both columns. A column nothing stands in is left away. */
function asATable(view, d) {
  if (!d.total) return nothing(view, d);
  const number = (value, words) => ({ value, words: value == null ? null : words ?? num(value) }); const go = (r) => () => view.go([view.screen, { ...view.params, id: r.uuid }]);
  const heads = [{ id: 'job', words: 'Job' }, { id: 'pay', words: 'Pays', side: 'right' }, { id: 'hour', words: 'An hour', side: 'right' }, { id: 'points', words: 'Points', side: 'right', not: 'narrow' }, { id: 'time', words: 'Time', side: 'right', sort: 'up' }, { id: 'opens', words: 'Opens', side: 'right', not: 'narrow' }, { id: 'system', words: 'System', not: 'narrow' }];
  const list = d.rows.map((r) => ({ id: r.uuid, go: go(r), sign: SAYS[r.can][0], cells: { job: { words: r.title, value: r.title, line: r.can === 'ask' && r.rank ? [start(lacks(r, true)), r.illegal && 'illegal'].filter(Boolean).join(', ') : [SAYS[r.can][1], r.can !== 'did' && lacks(r, true), r.illegal && 'illegal'].filter(Boolean).join(', ') }, pay: number(r.net, r.net != null && sum(r)), hour: number(r.perHour, hourly(r.perHour)), points: number(r.gain || null, r.gain && `+${num(r.gain)}`), time: number(r.minutes, r.minutes != null && minutes(r.minutes)), opens: number(r.opens || null), system: [...r.systems, ...r.also].join(', ') || null } }));
  const by = { pay: ['pay', 'down'], payHour: ['hour', 'down'], rep: ['points', 'down'], opens: ['opens', 'down'], name: ['job', 'up'] }[d.f.by ?? 'payHour'] ?? null;
  return { scene: 'space', head: [() => answer({ at: 'column', words: whole(view, d) }), () => buttons([filterButton(view), button({ kind: 'small', sign: 'list', words: 'As a list', key: 'as a list', go: async () => { await save(view, { table: null }); view.again(); } }), legal(view, d.hidden), chips(view, d)]),
    () => table({ about: 'Jobs', key: 'job table', heads: heads.filter((c) => list.some((r) => { const x = r.cells[c.id]; return typeof x === 'string' ? x : x?.value != null; })), rows: list, sort: by, first: 20, step: 50 }), () => h('p.quiet', 'Most pay is worked out from the job\u2019s time and difficulty, the way the game does it.')] };
}

/** What the search row finds on this page before it looks everywhere. */
export const find = (text, view, d) => (d.kind === 'ask' ? null : seek(text, d.kind === 'near' ? [...d.close, ...d.far] : d.rows));
