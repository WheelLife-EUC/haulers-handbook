// Which key does that? The few one needs for what one is doing right now, drawn as caps. A key that was searched for stands alone and large, with what else it does.
import { answer, block, card, few, keys, link, main, note, num, ownKeys, pick, rows, sceneFor, table } from '../parts/index.mjs';
import { typed } from './shared-help.mjs';

/** What one needs, by the names of the service, in the order one meets it: two short lists, each [title, [group, action, action …], …]. A test looks every one of them up. */
const [HANDS, PILOT] = ['Interacting and inventory', 'Cockpit and power'];
const NEED = {
  foot: { name: 'On foot', sign: 'person', says: 'on foot', all: ['All keys on foot', 'On foot'], sets: [
    ['Hands and helmet', [HANDS, 'Use what you look at', 'Open or close the inventory', 'Pick a consumable'], ['On foot', 'Put your helmet on or take it off', 'Flashlight on or off']],
    ['Menus and rescue', ['mobiGlas and menus', 'Open or close the mobiGlas'], ['Map', 'Open or close the map'], ['Healing and respawning', 'Call for rescue while you are down']]] },
  fight: { name: 'Fighting', sign: 'gun', says: 'to fight on foot', all: ['All keys for fighting on foot', 'Fighting on foot'], other: ['Fighting in your ship', 'dogfight'], sets: [
    ['Shoot', ['Fighting on foot', 'Fire', 'Aim down the sight', 'Reload']],
    ['Weapons and cover', ['Fighting on foot', 'Take out the primary weapon', 'Take out the sidearm', 'Put the weapon away'], ['On foot', 'Crouch'], [HANDS, 'Pick a consumable']]] },
  dogfight: { row: 'fight', says: 'to fight in your ship', all: ['All keys for targets, guns and missiles', 'Targeting'], other: ['Fighting on foot', 'fight'], sets: [
    ['Aim and fire', ['Ship weapons', 'Fire'], ['Targeting', 'Lock what you aim at, or the next in view', 'Lock the closest or next attacker']],
    ['Get away', ['Countermeasures', 'Launch decoys', 'Launch noise'], [PILOT, 'Shields on or off'], ['Flying', 'Boost', 'Switch between combat (SCM) and travel (NAV) mode']]] },
  fly: { name: 'Flying', sign: 'ship', says: 'in your ship', all: ['All keys for flying, landing and quantum travel', 'Flying'], sets: [
    ['Take off and land', [PILOT, 'Switch the ship on (flight ready)'], ['Landing and docking', 'Ask for permission to land or take off', 'Landing gear down or up', 'Land or take off automatically']],
    ['On the way', ['Flying', 'Switch between combat (SCM) and travel (NAV) mode'], ['Map', 'Open or close the map'], ['Quantum travel', 'Start quantum travel'], ['Flying', 'Boost', 'Space brake'], [PILOT, 'Leave the seat']]] },
  mine: { name: 'Mining', sign: 'ore', says: 'for mining', all: ['All keys for mining and salvage', 'Mining'], sets: [
    ['Find a rock', [PILOT, 'Next industrial mode, such as mining or salvage'], ['Scanning', 'Radar ping', 'Scanning mode on or off']],
    ['Break it', ['Mining', 'Fire the mining laser', 'More or less laser power', 'Use a mining module', 'Throw out cargo (jettison)']]] },
};
const HELPER = { scan: 'Show the panel now, for what you point at or look at', hover: 'Turn the panel on or off', window: 'Bring this window to the front', page: 'Read your ranks, finished jobs and money off the game', step: 'Tick off the step you are at', back: 'Go one step back', strip: 'Show that step over the game, or hide it', move: 'Move that step to another place', swap: 'Take the better loop' };
const HERE = [['Search', { keys: ['Ctrl', 'F'], also: [['/']] }], ['Pages in the menu', { keys: ['Ctrl', '1'], also: [2, 3, 4, 5, 6, 7, 8, 9].map((n) => ['Ctrl', String(n)]) }], ['Settings', { keys: ['Ctrl', ','] }], ['Back and forward', { keys: ['Alt', 'Left'], also: [['Alt', 'Right']] }], ['Letter size', { keys: ['Ctrl', '+'], also: [['Ctrl', '−']] }], ['This list', { keys: ['F1'] }], ['Close what is open', { keys: ['Esc'] }]];
const EVERY = 'Everything';
const ABOUT = { about: 'these keys', title: 'Which keys these are', lines: ['Those the game starts out with, named as on a US keyboard.', "If you changed keys in the game's options, they are different for you, and this list can't know."] };
const START = 'These are the keys the game starts out with, named as on a US keyboard.';

export const title = (data) => (data?.best ? data.best.action : 'Keys');
export async function load(view) {
  const [all, game] = await Promise.all([view.call('keys'), view.call('game')]); const { group = null, now: asked = null, own = null } = view.params; const q = typed(view.params.q); const seat = game.now?.ship?.pilot ? game.now.ship : null;
  const sets = (id) => NEED[id].sets.map(([title, ...groups]) => ({ title, rows: groups.flatMap(([group, ...actions]) => actions.map((action) => all.find((r) => r.group === group && r.action === action)).filter(Boolean)) }));
  const auto = seat ? 'fly' : 'foot'; const now = !all.length ? 'helper' : q ? null : asked === 'fight' && seat && !own ? 'dogfight' : Object.hasOwn(NEED, asked ?? '') || asked === 'helper' || asked === 'all' ? asked : auto;
  const hits = q && all.length ? await view.call('keys', { q }) : []; const best = hits.find((r) => r.action.toLowerCase() === q.toLowerCase() && (!group || r.group === group)) ?? hits[0] ?? null; const others = hits.filter((r) => r !== best);
  const groups = now === 'all' ? [...new Set(all.map((r) => r.group))].map((name) => ({ name, count: all.filter((r) => r.group === name).length })) : null; const open = groups?.some((g) => g.name === group) ? group : null;
  return { count: all.length, pilot: !!seat, ship: seat?.name ?? null, auto, now, q, best, groups, open,
    sets: groups ? [{ title: open ?? EVERY, rows: open ? all.filter((r) => r.group === open) : all }] : !best ? (now === 'helper' ? [] : sets(now ?? auto)) : others.length ? [{ title: 'Also fits', rows: others }] : [{ title: 'The same key', rows: all.filter((r) => (r.group !== best.group || r.action !== best.action) && String(r.keys) === String(best.keys)) }] };
}
export const live = (game, view, data) => !!game.now?.ship?.pilot === data.pilot && (!data.pilot || (game.now.ship.name ?? null) === data.ship);

const line = (r) => [r.note, r.device && `No key is set for this, only a ${r.device} button.`].filter(Boolean).join(' ') || null;
/** How many keys of a long list stand there at once: as many as one reads at a look, by their words. */
const fitting = (all, whole) => { let words = 0; const n = all.findIndex((r) => { words += `${r.action} ${r.how} ${[r.keys, ...r.also].flat().join(' ')} ${whole ? r.group : ''} ${line(r) ?? ''}`.split(/ +/).filter(Boolean).length; return words > 72; }); return Math.min(n < 0 ? Infinity : n, all.length > 10 ? 8 : Infinity); };
/** The opened list has every column there is, and each sorts by a press on its head. When one needs a key stands in it only while all groups are in view. */
const opened = ({ open, sets: [{ title, rows: all }] }) => card({ title: open, key: 'every', parts: table({ about: title, key: `keys ${title}`, first: fitting(all, !open), heads: [{ id: 'name', words: 'What it does' }, !open && { id: 'when', words: 'When' }, { id: 'how', words: 'How' }, { id: 'key', words: 'Key', side: 'right', sort: 'up' }].filter(Boolean),
  rows: all.map((r) => ({ id: `${r.group} ${r.action}`, cells: { name: { words: r.action, value: r.action, line: line(r) }, when: r.group, how: `${r.how[0].toUpperCase()}${r.how.slice(1)}`, key: { words: keys({ ...r, how: null }), value: [r.keys.at(-1), ...r.keys].join(' ') } } })) }) });
const needs = (id, n) => `The ${few(n)} keys you need ${NEED[id].says}`;
const caps = (row, size = 40) => keys(typeof row === 'string' ? ownKeys(row) : row, { size });
/** The keys one looked for: "Hold [Tab], then let go". The caps are what one came for, so they are the largest thing there. */
function said({ how, ...row }, size) { const [first, then] = (how ?? '').split(', '); return [first && `${first[0].toUpperCase()}${first.slice(1)} `, caps(row, size), then && `, ${then}`]; }

export function draw(view, d) {
  const { form, settings } = view; const need = NEED[d.now]; const go = (now, more = {}) => () => view.set({ now, q: null, group: null, own: null, ...more }); const far = (now, more = {}) => ['help', { tab: 'keys', now, ...more }]; const n = d.sets.reduce((sum, s) => sum + s.rows.length, 0); const helper = d.now === 'helper'; const lost = !d.count && view.missing('keys') === 'never';
  const large = lost ? { words: 'The keys could not be loaded', rest: 'Check that this PC is online, then try again. The keys of this helper are here already.' }
    : !d.count ? { words: 'The keys are on their way', rest: 'They come in by themselves, this page fills in then. The keys of this helper are here already.' }
    : helper ? { words: [caps(settings.keys.scan), ' shows what you point at'] }
      : d.best ? { over: said(d.best, 96), words: d.best.action, lines: [line(d.best) ?? d.best.group] }
        : d.q ? { words: `Nothing fits "${d.q}"`, rest: 'Try one word, such as gear or map, or a key, such as N or F4.' }
          : { words: need ? needs(d.now, n) : `All ${num(d.count)} keys`, rest: d.pilot && d.now === 'fly' ? (d.ship ? `You sit in the pilot seat of your ${d.ship}.` : 'You sit in a pilot seat.') : START };
  const some = d.groups && [{ name: EVERY, count: d.count }, ...d.groups]; const only = (name) => go('all', { group: name === EVERY ? null : name });
  const places = [...Object.entries(NEED).filter(([, x]) => x.name && d.count).map(([id, x]) => ({ id, name: x.name, sign: x.sign })), { id: 'helper', name: 'This helper', sign: 'crate' }, ...(d.count ? [{ id: 'all', name: `All ${num(d.count)}`, sign: 'keyboard' }] : [])];
  const changed = () => !helper && note({ sign: 'info', words: "Changed keys in the game's options?", line: "Then yours are different, and this list can't know." });
  const last = form === 'wide' && d.sets[0]?.rows.length < d.sets.at(-1)?.rows.length ? 0 : d.sets.length - 1; // side by side the link stands where there is room for it
  const list = ({ title, rows: all }, i) => all.length > 0 && card({ title: d.q && !d.best && i === 0 ? needs(d.auto, n) : title, key: `set ${i}`, parts: rows({ look: 'tall', about: title, key: `keys ${i}`, first: all.length > 10 ? 8 : Infinity, rows: all.map((r) => ({ id: `${r.group} ${r.action}`, name: r.action, line: d.best && r.group, number: caps(r) })) }),
    link: need && i === last ? [link({ words: need.all[0], go: far('all', { group: need.all[1] }) }), need.other && link({ words: need.other[0], go: far(need.other[1], { own: 1 }) })].filter(Boolean) : null }); // under the keys, so what they bring begins at the top
  return {
    scene: sceneFor({ page: 'help-keys' }), about: ABOUT,
    head: [() => answer(large)],
    left: [
      () => lost && main({ words: 'Try again', sign: 'again', go: () => view.call('refresh') }),
      () => d.count > 0 && (helper ? main({ sign: 'keyboard', words: 'Pick other keys', go: ['settings', { tab: 'keys' }] }) : main({ sign: 'search', words: 'Find another key', go: () => view.search('') })),
      () => (d.groups && form !== 'narrow' ? rows({ about: 'When', key: 'groups', look: 'one', open: d.open ?? EVERY, first: 13, rows: some.map((g) => ({ id: g.name, name: g.name, number: num(g.count), go: only(g.name) })) })
        : form === 'narrow' ? pick({ about: 'What for', key: 'now', value: need?.row ?? d.now, rows: places.map((p) => ({ value: p.id, words: p.name })), onpick: (id) => go(id)() })
          : rows({ about: 'What for', key: 'now', look: 'one', open: need?.row ?? d.now, rows: places.map((p) => ({ id: p.id, name: p.name, sign: p.sign, go: go(p.id) })) })),
      () => d.groups && form === 'narrow' && block({ key: 'when', parts: pick({ about: 'When', key: 'group', look: 'menu', value: d.open ?? EVERY, rows: some.map((g) => ({ value: g.name, words: g.name, count: g.count })), onpick: (name) => only(name)() }) }), // as a list they would stand before the keys
      () => form !== 'narrow' && block({ at: 'foot', parts: changed() }),
    ],
    cards: helper ? [
      () => card({ title: 'While you are in the game', key: 'game', parts: rows({ look: 'tall', about: 'Keys of this helper', key: 'helper', rows: Object.entries(HELPER).map(([k, words]) => ({ id: k, name: words, number: caps(settings.keys[k]) })) }) }),
      () => card({ title: 'In this window', key: 'window', parts: rows({ look: 'tall', about: 'Keys in this window', key: 'here', rows: HERE.map(([words, row]) => ({ id: words, name: words, number: caps(row) })) }) }),
    ] : d.groups ? [() => opened(d)] : d.sets.map((s, i) => () => list(s, i)),
    foot: [() => form === 'narrow' && changed()],
  };
}

export const find = (text, view) => view.call('keys', { q: text }).then((all) => all.map((r) => ({ name: r.action, sign: 'key', line: `${r.keys.join(' + ')}, ${r.group}`, address: ['help', { tab: 'keys', q: r.action, group: r.group }] })));
