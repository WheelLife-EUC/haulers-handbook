// Where I left things: every city, station and ship has a store of its own, and the game does not say what lies in which. This list does, as far as somebody wrote it down or the helper read it off a Freight Manager.
import { age, amount, answer, block, card, chooser, fields, h, howOld, kept, link, main, note, num, numberField, plural, rows, short, start, thingOf, way } from '../parts/index.mjs';
import { MOST } from './shared-sell-thing.mjs';
import { joined, read, sceneOf, whence, written } from './shared-sell-run.mjs';
import { cargoAsk, cargoCard, cargoFind, cargoForm, cargoSaid, cargoToSell, newCargo } from './shared-hold.mjs';

export const title = 'Where did I leave it?';

const flat = (name) => String(name).replace(/\s+/g, '').toLowerCase();
export async function load(view) {
  const { place, ship } = view.me; const at = place && { ...place, short: short({ place: place.place }) }; // the game writes "Area18"
  const hold = await view.call('cargoAboard'); const left = (await view.call('stash')).map((s) => ({ ...s, name: s.what })); const known = left.filter((s) => s.entryId); const mine = ship && `my ${ship.name}`;
  const [sums, { things: kinds }] = known.length && !view.missing('cargo') ? await Promise.all([view.call('worthOf', known.map((s) => ({ id: s.entryId, amount: s.amount }))), view.call('sellAll', known.map((s) => ({ id: s.entryId, scu: s.amount })), { limit: 1 })]) : [[], { things: [] }];
  const spots = await Promise.all([...Map.groupBy(left, (s) => s.place)].map(async ([name, things]) => {
    const [{ placeId }] = things; const [there, flight] = placeId ? await Promise.all([view.call('place', placeId), at ? view.call('flight', at.short, name) : null]) : [];
    return { name, placeId, here: !!there?.here || flat(name) === flat(at?.short), ship: name === mine, way: flight && { minutes: flight.minutes, jumps: flight.jumps ?? 0 }, things: things.map((s) => { const w = sums[known.indexOf(s)]; return { ...s, look: s.entryId ? thingOf(kinds.find((k) => k.id === s.entryId) ?? s) : 'crate', worth: w?.sum ? { sum: w.sum, place: w.place, short: w.short, updatedAt: w.updatedAt } : null }; }) };
  }));
  const far = (o) => (o.name === view.params.at ? -3 : o.here ? -2 : o.ship ? -1 : o.way ? o.way.minutes + o.way.jumps * 1000 : Infinity);
  return { left, spots: spots.sort((a, b) => (far(a) === far(b) ? 0 : far(a) - far(b))), at, mine, hold };
}
/** The search at the top finds a thing or a place in this list. */
export const find = (text, view, { left, hold }) => { const words = text.toLowerCase().split(/\s+/).filter(Boolean); return [...cargoFind(words, hold), ...left.filter((s) => words.every((w) => `${s.what} ${s.place}`.toLowerCase().includes(w))).map((s) => ({ name: s.what, sign: 'box', line: `in ${s.place}`, address: ['sell', { tab: 'left', at: s.place }] }))]; };

const cargo = (s) => s?.kind === 'commodity'; const one = (list) => list.length === 1 && list[0].amount === 1;
export function draw(view, d) {
  const { left, spots, at, mine, hold } = d; const aboard = hold.rows.filter((r) => r.mine); const cargoTyped = kept('writing cargo down', null); const form = kept('writing it down', null); const typed = kept('the keyboard goes to', null); const here = spots.find((o) => o.here)?.things ?? []; const away = spots.length === 1 && spots[0]; const { live } = view.me;

  // --- What a press does ---
  const back = async (list) => { for (const s of list) await view.call('restoreStash', s); view.again(); };
  const off = async (list) => { for (const s of list) await view.call('removeStash', s.id); view.again(); view.toast(`${list.length > 1 ? plural(list.length, 'thing') : amount(list[0], 'row')} ${one(list) || (list.length === 1 && cargo(list[0])) ? 'is' : 'are'} off the list.`, { undo: () => back(list) }); };
  const put = async (s, n) => { if (n === 0) return off([s]); if (n == null || n === s.amount) return; await view.call('setStash', s.id, n); view.again(); };
  const sell = async (s) => { await view.call('setSettings', { selling: written(joined(read(view.settings.selling), [{ id: s.entryId, scu: s.amount }])) }); view.go(['sell', { tab: 'have' }]); };

  // --- Writing down ---
  /** The keyboard goes on where the next thing is typed. After the key that led there: Tab moves on by itself first. */
  const goesTo = (el, key) => { if (typed.value === key) { typed.value = null; setTimeout(() => (el.matches('button') ? el : el.querySelector('input'))?.focus()); } return el; };
  const open = () => { form.value = { what: '', entry: null, where: at?.short ?? '', many: 1, wrong: null }; typed.value = 'left what'; view.redraw(); }; const close = () => { form.value = null; typed.value = 'write'; view.redraw(); };
  const write = (words = 'Write down where I leave something') => goesTo(link({ words, sign: 'plus', key: 'write', go: open }), 'write');
  const own = (text) => (text ? [{ id: null, own: true, name: text, line: 'as you typed it' }] : []);
  const things = async (text) => { if (text) Object.assign(form.value, { what: text, entry: null }); return [{ rows: [...(text ? await view.call('search', text, { limit: 6 }) : []).map((r) => ({ id: r.id, name: r.name, line: r.what, kind: r.kind })), ...own(text)] }]; };
  const places = async (text) => { if (text) form.value.where = text; const { rows: found } = text ? await view.call('places', { q: text, limit: 6 }) : { rows: [] };
    return [{ rows: [...(text ? [] : [mine && { id: 'ship', name: mine, sign: 'ship' }, at && { id: 'here', name: at.short, line: live ? 'you are here' : 'where you were', sign: 'pin' }, ...spots.filter((o) => !o.here && !o.ship).slice(0, 6).map((o) => ({ id: o.name, name: o.name }))].filter(Boolean)), ...found.map((r) => ({ id: r.id, name: r.name, line: [r.around, r.system].filter(Boolean).join(', '), sign: 'pin' })), ...own(text)] }]; };
  const send = async () => {
    const f = form.value; const what = f.entry?.name ?? f.what.trim(); let list;
    try { list = await view.call('addStash', what, f.where, f.many ?? 0, f.entry?.id ?? null); } catch (err) { const lacks = !what ? 'what' : !f.where.trim() ? 'where' : f.many > 0 ? null : 'many'; if (!lacks) throw err; f.wrong = [lacks, err.message]; typed.value = `left ${lacks}`; view.redraw(); return; }
    const [{ id, amount: now }] = list; form.value = null; typed.value = 'write'; view.redraw(); view.again(); view.toast(`${amount({ kind: f.entry?.kind, amount: f.many, name: what }, 'row')} in ${f.where}. Written down.`, { undo: async () => { await view.call('setStash', id, now - f.many); view.again(); } });
  };
  const writing = () => {
    const f = form.value; const wrong = (name) => (f.wrong?.[0] === name ? f.wrong[1] : null); const is = (key, value) => { f.wrong = null; f[key] = value; }; const box = cargo(f.entry);
    /** Whoever only leaves the field with words of their own in it is somewhere else already: the keyboard stays there. */
    const thing = (r) => { is('entry', r.own ? null : { id: r.id, kind: r.kind, name: r.name }); f.what = r.name; if (r.line) typed.value = 'left many'; if (r.line || cargo(f.entry) !== box) view.redraw(); };
    return fields({ key: 'write it down', rows: [
      goesTo(chooser({ words: 'What', key: 'left what', own: true, wrong: wrong('what'), value: f.entry?.name ?? f.what, hint: 'Type its name', find: things, onpick: thing }), 'left what'),
      goesTo(numberField({ words: box ? 'How much' : 'How many', above: true, key: 'left many', value: f.many, min: 1, max: MOST, unit: box ? 'SCU' : null, whole: !box, onvalue: (n) => is('many', n) }), 'left many'), wrong('many') && note({ sign: 'warn', tone: 'care', key: 'wrong many', words: wrong('many') }),
      goesTo(chooser({ words: 'Where', key: 'left where', own: true, wrong: wrong('where'), value: f.where, hint: 'A place or your ship', find: places, onpick: (r) => is('where', r.name) }), 'left where'),
    ], yes: 'Write it down', onsend: send, onclose: close });
  };

  // --- The list ---
  const how = (s) => (s.readAt ? 'read from the screen' : 'written down'); const newest = (list) => list.reduce((a, b) => (b.at > a.at ? b : a));
  const row = (s, last, where) => ({ id: s.id, picture: s.look, name: s.entryId ? link({ words: s.name, sign: null, key: `open ${s.id}`, go: ['sell', { tab: 'worth', id: s.entryId }] }) : s.name,
    drawn: numberField({ look: 'inline', key: `left ${s.id}`, ear: `How ${cargo(s) ? 'much' : 'many'} ${s.name} in ${where}`, value: s.amount, min: 0, max: MOST, unit: cargo(s) ? 'SCU' : null, whole: !cargo(s), onvalue: (n) => put(s, n) }),
    line: [...(s.worth ? [`${num(s.worth.sum)} at ${short(s.worth)}`, age(s.worth.updatedAt, { how: 'row' }), link({ words: ['Sell it', h('span.unseen', `, ${s.name} in ${where}`)], sign: null, key: `sell ${s.id}`, go: () => sell(s) })] : []), (howOld(s.at) !== howOld(last.at) || how(s) !== how(last)) && `${how(s)} ${howOld(s.at, 'ago')}`, s.least && 'at least so much, the list went on'].filter(Boolean), button: { words: 'Taken', ear: `Taken, ${s.name} in ${where}`, go: () => off([s]) } });
  const store = (o) => () => { const last = newest(o.things); return card({ key: `store ${o.name}`, title: start(o.name), here: o.here && live, go: o.ship ? ['myship'] : o.placeId && ['places', { tab: 'place', id: o.placeId }], line: o.here && live ? null : [o.ship ? 'Goes where you go' : o.here ? null : way(o.way), start(`${how(last)} ${howOld(last.at, 'ago')}`)].filter(Boolean), side: rows({ about: `What lies in ${o.name}`, key: `in ${o.name}`, look: 'tall', rows: o.things.map((s) => row(s, last, o.name)) }) }); };

  const stores = () => note({ sign: 'info', key: 'stores', words: 'Every city, station and ship has its own store.', line: "The game's own list does not always load." });
  /** What fills this list without a word from the player, and what that lacks now. */
  const itself = () => view.settings.hover && view.settings.readStore && (live ? note({ sign: 'eye', key: 'itself', words: 'The helper can read this at a freight elevator.', line: 'Open the Freight Manager and rest the mouse on its title.' })
    : note({ sign: 'eye', key: 'itself', words: 'Now the list does not fill in by itself.', line: 'The helper reads the Freight Manager only while it is connected to the game. Else it does not know where you are.', buttons: view.settings.game ? [] : [{ words: 'Connect to the game', go: ['settings', { tab: 'game' }] }] }));
  const wrote = here.length ? newest(here) : null; const nothing = !here.length && !form.value;
  const only = !left.length && aboard.length > 0; const [large, rest, line, more] = only ? [aboard.length > 1 ? `${num(hold.scu)} SCU of cargo` : cargoSaid(aboard[0]), 'in your ship', null, null] : !left.length ? ['Nothing is written down yet', null, 'Every city, station and ship has its own store.', 'Write down what you put away, and you find it again.'] : here.length ? [here.length > 1 ? plural(here.length, 'thing') : amount(here[0]), `${one(here) ? 'lies' : 'lie'} ${live ? 'here ' : ''}in ${short(spots.find((o) => o.here).things[0])}`, wrote.readAt ? `Read from the screen ${howOld(wrote.at, 'ago')}` : `You wrote ${here.length > 1 || !one(here) ? 'them' : 'it'} down ${howOld(wrote.at, 'ago')}`]
    : [plural(left.length, 'thing'), away ? `${left.length === 1 ? 'lies' : 'lie'} in ${away.name}` : `lie in ${plural(spots.length, 'place')}`, null];
  return {
    scene: at || left.length ? sceneOf(at, 'sell-left') : 'city-night', low: view.form === 'tall',
    head: [() => answer({ words: large, rest })],
    left: [
      () => line && note({ sign: left.length ? 'clock' : 'info', key: 'when', words: line, line: more }),
      () => cargoAsk(view, hold),
      () => (only && !form.value ? main({ words: 'Where to sell it', sign: 'coin', go: cargoToSell(aboard) }) : nothing ? main({ words: 'Write something down', sign: 'plus', go: open }) : here.length > 0 && main({ words: one(here) ? 'I took it' : 'I took them', sign: 'check', go: () => off(here) })),
      () => (form.value ? writing() : (!nothing || only) && write()),
      () => (cargoTyped.value ? cargoForm(view, cargoTyped, typed) : goesTo(link({ words: 'Write down cargo in my ship', sign: 'plus', key: 'write cargo', go: () => { cargoTyped.value = newCargo(); view.redraw(); } }), 'write cargo')),
      itself,
      () => left.length > 0 && whence(view, {}),
      () => view.form !== 'narrow' && left.length > 0 && block({ at: 'foot', key: 'stores', parts: [stores()] }),
    ],
    cards: [hold.rows.length > 0 && (() => cargoCard(view, hold)), ...spots.map(store)].filter(Boolean), foot: [() => view.form === 'narrow' && left.length > 0 && stores()], // in one column the list comes first
  };
}
