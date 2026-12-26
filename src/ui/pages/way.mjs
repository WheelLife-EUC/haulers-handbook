// The way: what to press now to get there and do what one came for. Every "Show the way" of the window ends here, and the card over the game shows the same steps.
import { ages, answer, card, capped, clock, empty, facts, fields, flight, gauge, howOld, kept, link, main, note, num, numberField, picture, rows, services, short, small, start, steps } from '../parts/index.mjs';
import { goods, grounded, last, leg, sceneOf, stays, untick, whence } from './shared-sell-run.mjs';

export const title = (d) => (d.to ? `The way to ${short(d.to)}` : 'The way');

const ONE = ['place', 'system', 'placeId', 'sell', 'buy', 'rent', 'refine', 'job', 'how', 'load'];
const JUMP = 'fly-to-another-system';
export async function load(view) {
  const p = view.params; const hand = await view.call('followed'); const named = p.stops || p.place || p.run;
  const from = named ? p : hand?.kind === 'way' ? hand.go.params : {}; // without a place in the address it is the way one is on
  const stops = from.stops ?? (from.place ? [Object.fromEntries(ONE.filter((k) => from[k] != null).map((k) => [k, from[k]]))] : []);
  const way = await view.call('way', { stops, amounts: from.amounts ?? null, from: from.from ?? null, run: from.run ?? null });
  const mine = !!hand && hand.id != null && hand.id === way.follow?.id; const all = mine ? hand.steps : way.steps.map((s, i) => ({ ...s, n: i + 1, done: false }));
  const lit = all.find((s) => !s.done) ?? all.at(-1) ?? null; const at = lit && (all.find((s) => s.stop >= lit.stop && !(s.kind === 'load' && s.lines.length)) ?? lit).stop; const to = lit && way.stops[at];
  const deals = all.some((s) => s.lines.length || s.refine || s.kind === 'job'); const { job: jobId } = stops[at - (way.stops.length - stops.length)] ?? {}; // what is fetched first is a stop of its own
  const [help, spot, job, jump, was] = await Promise.all([lit?.help ? view.call('coachAnswer', lit.help) : null, to?.placeId && !deals ? view.call('place', to.placeId) : null, jobId ? view.call('mission', jobId) : null, way.stops.some((s, i) => i > at && s.flight?.jumps) ? view.call('coachAnswer', JUMP) : null, last(view)]);
  return { way, was, mine, steps: all, lit: lit?.n ?? null, at, to, title: mine ? hand.headline : way.title, sold: mine ? hand.sold : null, ask: mine && hand.ask, waits: mine && hand.waits?.kind !== 'path' ? hand.waits : null, help: help && { id: help.id, title: help.title }, job: jobId ? { id: jobId, title: job?.title ?? null } : null, jump: jump && { id: jump.id, title: jump.title }, has: spot?.services ?? null, over: mine ? null : p.over ?? null };
}

const DRAWN = { route: 'way', fly: 'fly', jump: 'way', land: 'land', sell: 'terminal', buy: 'terminal', rent: 'terminal', refine: 'terminal', be: 'find' };
const drawn = (s) => (s.kind === 'load' ? (s.help === 'use-tractor-beam' ? 'tractor' : 'lift') : DRAWN[s.kind] ?? s.sign?.split(' ')[0] ?? 'unknown');
const TICKS = { place: 'Ticks itself off when you arrive.', landed: 'Ticks itself off when you have landed.', jump: 'Ticks itself off when you are through.' };
const SAID = { sell: ['Sold', 'sold'], buy: ['I bought it', 'bought'], rent: ['I rented it', 'rented'], load: ['I have it', 'with you'] };

export function draw(shownTo, d) {
  const view = grounded(shownTo, d.was); const { way, to, mine } = d; if (!way.steps.length) return nowhere(view, d);
  if (d.over) return over(view, d);
  const tall = view.form === 'tall'; const narrow = view.form === 'narrow';
  const past = to.here && !view.me.live && /^You are (?=in |at )/; const [large, rest] = past && past.test(d.title) ? [d.title.replace(past, 'You were '), view.me.place?.at && howOld(view.me.place.at, 'ago')] : parts(d.title); // only the running game knows that somebody is there

  // --- What a press does ---
  /** From the first press on it is the way one follows. The address names it as it is kept then: what was fetched or sold leaves the player's lists, and the way stays the same. */
  async function begin() {
    if (mine) return; const hand = await view.follow(way.follow); const { stops, amounts = null, from = null } = hand.go.params;
    if (hand.kind === 'way') view.stay({ ...Object.fromEntries(ONE.map((k) => [k, null])), stops, amounts, from });
  }
  /** Ticks a step or one line of its receipt. With the last one the way is over, and then only this page still knows what it brought. */
  async function tick(s, line = null) {
    const last = s.n === d.steps.length && (line == null || s.lines.every((l, i) => l.done || i === line)); const l = line == null ? null : s.lines[line];
    await begin(); const undo = untick(view, { id: (await view.call('followed'))?.id, steps: d.steps, step: s, line, last }); if (last) view.stay({ over: d.steps.flatMap((x) => (x.kind === 'sell' ? x.lines : [])).reduce((n, x) => n + x.sum, 0) || true });
    await view.call('stepDone', { n: s.n, ...(line != null && { line }) }); view.again();
    view.toast(l ? `${goods(l)} ${SAID[l.kind][1]}${l.sum ? ` for ${num(l.sum)}` : ''}.` : `Done: ${s.title}.`, { undo });
  }
  const turn = (s) => async (yes) => { if (yes) return tick(s); await view.call('stepDone', { n: s.n, on: false }); view.again(); };
  async function stop() { const go = { ...way.follow }; await view.unfollow(); view.again(); view.toast('This way is off your Home page.', { undo: async () => { await view.follow(go); view.again(); } }); }
  const shown = mine && view.settings.strip;
  const show = async () => { if (!view.settings.strip) await view.call('setSettings', { strip: true }); await begin(); view.again(); };
  const stands = () => view.toast('Your next step stands over the game while it runs.'); // a second press of the same hand must not stop what the first one began

  // --- The steps ---
  /** What goes over the counter: every line can be ticked, the sums stand under each other, and what stays with the player stands below them. */
  const receipt = (s) => {
    const stop = way.stops[s.stop]; const left = s.kind === 'sell' ? stop.left : []; const sums = s.lines.filter((l) => l.sum);
    return { rows: s.lines.map((l, i) => ({ what: goods(l), place: l.kind === 'load' ? null : l.counter ?? short(stop), line: l.kind === 'load' ? l.at && `You wrote it down ${howOld(l.at, 'ago')}` : [l.kind === 'rent' && 'for a day', l.updatedAt && `price ${howOld(l.updatedAt)}`].filter(Boolean).join(', '),
      each: l.amount > 1 ? l.price : null, sum: l.sum || null, done: l.done, button: !l.done && { words: SAID[l.kind][0], ear: `${SAID[l.kind][0]}: ${goods(l)}`, go: () => tick(s, i) } })),
      total: sums.length > 1 ? sums.reduce((n, l) => n + l.sum, 0) : null, left: left.map((l) => ({ what: goods(l), why: stays(l, { took: s.lines.find((x) => x.id === l.id)?.amount ?? 0 }) })) };
  };
  const ahead = d.steps.filter((s) => s.stop <= d.at && !s.done); const many = ahead.length + (tall && view.me.live ? 0 : way.stops.length - 1 - d.at) > (tall ? 8 : 5) || (ahead.some((s) => s.kind === 'jump') && d.at < way.stops.length - 1); // then only the lit step says how, the others when one opens them
  const row = (s) => {
    const now = s.n === d.lit; const fetched = s.kind === 'load' && s.lines[0]?.at; const bill = !s.done && (now || !narrow) && s.lines.length > (fetched ? 1 : 0);
    const quiet = !now && (narrow || (many && s.kind !== 'job') || ahead.find((x) => x.kind === s.kind) !== s); // the second flight goes like the first
    const how = fetched ? [s.how[0], !bill && `You wrote it down ${howOld(s.lines[0].at, 'ago')}.`].filter(Boolean) : now ? s.how : s.done || quiet || bill ? [] : s.how;
    return { title: past && s.kind === 'be' ? 'You were there' : s.title, draw: drawn(s), state: s.done ? 'done' : now ? 'now' : 'next', line: how.length > 0 && capped(how.join(' '), { names: s.keys }), more: quiet && !s.done && !fetched && !bill && s.how.length > 0 && [capped(s.how.join(' '), { names: s.keys })], receipt: bill && receipt(s), note: now && shownTo.me.live && TICKS[s.doneBy], tick: { words: false, on: !!s.done, onturn: turn(s) },
      button: now ? [s.refine && { words: 'Add a timer', sign: 'clock', key: 'timer', go: timer(s) }, !bill && !unsold && { words: fetched ? SAID.load[0] : 'Done', sign: 'check', go: () => tick(s) }, s.copy && view.copy && { words: 'Copy the name', sign: 'copy', go: () => view.copy(s.copy) }, s.plan ? link({ words: 'See the floor plan', sign: 'map', key: 'plan', go: () => view.call('openLink', s.plan) }) : s.photo && link({ words: 'See a photo of the kiosk', sign: 'picture', key: 'photo', go: () => view.call('openLink', s.photo) }), d.help && link({ words: d.help.title, sign: 'question', go: ['help', { tab: 'answer', id: d.help.id }] })].filter(Boolean) : s.refine && { words: 'Add a timer', sign: 'clock', key: 'timer', go: timer(s) } };
  };
  const timer = (s) => (e) => {
    const [hours, minutes] = [kept('hours', null), kept('minutes', null)]; const name = `Refinery order at ${short(to)}`;
    const send = async () => { const list = await view.call('addTimer', name, (hours.value ?? 0) * 60 + (minutes.value ?? 0)); box.close(); view.toast(`The helper tells you over the game at ${clock(list.filter((x) => x.text === name).at(-1).until)}.`); };
    const box = small({ at: e.currentTarget, title: 'The terminal says how long:', content: fields({ rows: [numberField({ words: 'Hours', value: null, onvalue: (n) => { hours.value = n; } }), numberField({ words: 'Minutes', value: null, onvalue: (n) => { minutes.value = n; } })], yes: 'Tell me when it is ready', onsend: send, onclose: () => box.close() }) });
  };
  const later = way.stops.map((s, i) => [s, i]).filter(([, i]) => i > d.at).map(([s, i]) => ({ title: s.later.title, line: s.later.text, draw: 'fly', state: 'next', more: [...d.steps.filter((x) => x.stop === i).map((x) => [`${x.title}. `, capped(x.how.join(' '), { names: x.keys })].flat()), s.flight?.jumps > 0 && d.jump && link({ words: d.jump.title, sign: 'question', go: ['help', { tab: 'answer', id: d.jump.id }] })].filter(Boolean) }));
  const list = () => steps({ look: tall ? 'drawn' : 'list', columns: d.steps.some((s) => s.n === d.lit && SAID[s.kind] && s.kind !== 'load' && s.lines.length) ? 1 : null, rows: [...d.steps.filter((s) => s.stop <= d.at).map(row), ...later] });

  // --- Beside them ---
  const flown = way.stops.filter((_, i) => i <= d.at && ahead.some((s) => s.stop === i && (s.flight || s.kind === 'fly' || s.kind === 'jump'))).map((s) => s.flight); // what is flown already does not count
  const time = (list) => list.reduce((n, f) => n + (leg(f)?.minutes ?? NaN), 0); const whole = [...flown, ...way.stops.slice(d.at + 1).map((s) => s.flight)]; const all = flown.length > 1 && time(whole) > 0; // several flights are only named with all that come after them. Where nobody knows how long one of those takes, it is the time to this stop
  const min = time(all ? whole : flown); const jumps = (all ? whole : flown).reduce((n, f) => n + (f?.jumps ?? 0), 0);
  const priced = (s) => !s.done && s.lines.some((l) => l.updatedAt); const told = d.steps.some((s) => priced(s) && (s.n === d.lit || !narrow)); const care = 'Check the price before you confirm.';
  const old = () => way.oldest != null && (!told || d.steps.some((s) => priced(s) && s.n === d.lit)) && facts([{ sign: 'clock', words: told ? care : start(ages(d.steps.flatMap((s) => s.lines))), more: told ? null : care }]); // the receipt has the age of every price, so one is only reminded at the counter
  const star = () => d.has && ahead.some((s) => s.kind === 'fly') && note({ sign: 'route', words: 'Look at the route before you jump: in 5.0 it can lead through the star.' });
  const NOTES = { pads: ['pad', 'care'], security: ['eye', 'care'], module: ['gate', 'care'], news: ['clock', null], other: ['trading', null], gone: ['question', null], 'gone job': ['question', null] };
  const say = way.lines.filter((l) => NOTES[l.kind] && (l.stop == null || l.stop === d.at) && !(l.kind === 'module' && view.me.ship && !l.missing));
  const change = (l) => async () => { const s = d.steps.find((x) => x.kind === 'sell'); const go = { stops: [{ place: l.place, system: l.system, sell: s.lines.map((x) => ({ id: x.id, count: x.amount })) }] }; if (mine) { await view.unfollow(); await view.follow({ kind: 'way', ...go }); } view.go(['way', go]); };
  const unsold = nobody(d) ? to.left[0] : null;
  return {
    scene: sceneOf(to, 'way'), fill: tall && ahead.length + later.length > 4,
    head: [() => answer({ words: large, rest })],
    left: [
      () => facts([to.here ? view.me.live && { sign: 'pin', words: `You are ${to.kind === 'City' ? 'in' : 'at'} ${short(to)}` } : min > 0 && { sign: 'quantum', words: `${flight(min)} of quantum travel${all ? ' in all' : flown.length > 1 ? ` to ${short(to)}` : ''}${jumps ? ` and ${jumps > 1 ? `${jumps} jumps` : 'one jump'}` : ''}`, more: ahead.some((s) => s.kind === 'land') ? 'plus take-off and landing' : 'plus take-off' }].filter(Boolean)),
      () => d.job?.title && facts([{ sign: 'job', words: d.job.title, go: ['jobs', { tab: 'job', id: d.job.id }] }]),
      () => main(unsold ? { words: 'Look for another place', sign: 'search', go: ['sell', { tab: 'worth', id: unsold.id, places: 1 }] } : shown ? { words: 'Shown over the game', sign: 'over', pressed: true, go: stands } : { words: 'Show it over the game', sign: 'over', go: show }),
      () => mine && link({ words: 'Stop this way', sign: 'close', go: stop }),
      () => d.sold?.sum > 0 && gauge({ name: 'Sold so far', have: d.sold.sum, of: d.sold.of, words: `${num(d.sold.sum)} of ${num(d.sold.of)}` }),
      () => d.ask && note({ sign: 'question', words: `Still on your way to ${short(to)}?`, buttons: [{ words: 'Yes', go: async () => { await view.follow(way.follow); view.again(); } }, { words: 'Forget it', go: stop }] }),
      ...say.map((l) => () => note({ sign: NOTES[l.kind][0], tone: NOTES[l.kind][1], key: `${l.kind} ${l.stop}`, words: l.text, buttons: l.kind === 'other' ? [{ words: 'Change the way', go: change(l) }] : [] })),
      () => to.left.length > 0 && !d.steps.some((s) => s.kind === 'sell' && s.stop === d.at) && note({ sign: 'question', key: 'left', words: `${to.left.map((l) => `${goods(l)}: ${stays(l, { took: 0 })}`).join('. ')}.` }),
      () => !view.params.from && (min !== 0 || to.here) && whence(view, { place: 'then you see how far it is' }),
      () => !narrow && old(),
      () => !narrow && star(),
      () => d.waits && note({ sign: 'clock', words: `"${d.waits.title}" waits.`, buttons: [{ words: 'Go back to it', go: async () => { await view.call('follow', { kind: d.waits.kind, id: d.waits.id }); view.again(); } }] }),
    ],
    cards: [() => card({ size: tall ? 'fill' : null, parts: [list()] }), () => narrow && old(), () => narrow && star(), () => d.has?.length > 0 && card({ title: 'What you can do there', parts: [services({ look: 'filled', have: d.has })], link: { words: 'Open the place', go: ['places', { tab: 'place', id: to.placeId }] }, side: picture({ name: to.kind === 'Station' ? 'station' : sceneOf(to), slim: true }) })],
  };
}
/** "Fly to CRU-L1" and "and sell for 233,184 aUEC": the first is what one reads from afar. */
function parts(title) { const at = /^(Fly|Go) /.test(title) ? title.search(/ and (?=(?:sell|buy|rent|hand) )/) : -1; return at < 0 ? [title, null] : [title.slice(0, at), title.slice(at + 1)]; }

/** Does nobody buy there what was brought? Then the way itself is the mistake. */
const nobody = (d) => { const sell = d.steps.find((s) => s.kind === 'sell' && s.stop === d.at); return !!sell && !sell.lines.length && d.to.left.length > 0 && d.way.stops.length === 1; };

/** The last step is done. */
function over(view, d) {
  const sold = typeof d.over === 'number'; const lines = d.steps.flatMap((s) => s.lines.filter((l) => (sold ? l.kind === 'sell' : l.kind !== 'load')).map((l) => ({ ...l, stop: d.way.stops[s.stop] })));
  return { scene: sceneOf(d.way.stops.at(-1), 'way'), head: [() => answer(sold ? { words: 'All sold', rest: `for ${num(d.over)} aUEC` } : { words: 'You are done here' })], left: [() => main(sold ? { words: 'Find the next run', sign: 'trade', go: ['sell', { tab: 'runs' }] } : { words: 'What is here?', sign: 'pin', go: ['places', {}] })],
    cards: [() => lines.length > 0 && card({ title: sold ? 'What you sold' : 'What you got', parts: [rows({ about: 'What it was', key: 'was', rows: lines.map((l, i) => ({ id: i, name: goods(l), line: `at ${short(l.stop)}`, number: num(l.sum) })) })] })] };
}
/** Neither the lists nor the map of the game know the place. */
function nowhere(view, { way }) {
  const gone = way.lines.some((l) => l.kind === 'gone'); const p = view.params; const [s] = p.stops ?? [p]; const thing = [s?.sell ?? s?.buy ?? s?.rent].flat()[0]; const id = typeof thing === 'string' ? thing : thing?.id;
  return { scene: 'space', left: [() => empty({ at: 'column', words: gone ? 'This place is no longer in the data' : 'Where do you want to go?', line: gone ? 'It may have a new name, or the game has taken it out.' : 'Look for a place, then the way there stands here.', main: main({ words: gone && id ? 'Look for another one' : 'Look for a place', sign: 'search', go: id ? ['sell', { tab: 'worth', id }] : ['places', { tab: 'list' }] }) })] };
}
