// Where is the nearest place that has what I need? A sign is pressed, the map shows where it is, and the large line names the nearest one. Below the map what lies at one planet, because all places of one moon share its point.
import { a, and, atPoint, card, h, link, main, num, plural, sceneFor, short, start, starMap, tabs } from '../parts/index.mjs';
import { away, column, counted, has, nearest, numbered, one, seek, several, SYSTEMS, wanted, wasAt, youHere } from './shared-places.mjs';

const flat = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

export const title = (d) => (d.marks ? d.title ?? 'Places on the map' : d.chosen?.length ? `Where is the nearest ${one(d.chosen)}?` : 'Where is what I need?');
export const lists = ['places', 'map'];

/** What another page wants to see: places, moons and planets by their names, in whichever star system they are. */
function marked(names, maps) {
  const found = []; const lost = [];
  for (const name of names) {
    const [key, first] = [flat(name), flat(String(name).split(', ')[0])];
    const hit = maps.map((m) => { const p = m.points.find((x) => [x.name, x.short].some((n) => flat(n) === key)) ?? m.points.find((x) => flat(x.name) === first); const world = m.planets.find((x) => flat(x.name) === key || x.moons.some((o) => flat(o) === key)); return p ? { system: m.system, id: p.id, name: p.name, x: p.x, y: p.y } : world ? { system: m.system, id: name, name, x: world.x, y: world.y, world: world.name } : null; }).find(Boolean);
    if (hit) found.push(hit); else lost.push(name);
  }
  return { found, lost };
}

export async function load(view) {
  const { params, me } = view; const chosen = wanted(view);
  const [maps, got, { rows: all }] = await Promise.all([Promise.all(SYSTEMS.map((s) => view.call('starMap', s))), seek(view, chosen), view.call('places', { limit: 5000 })]); // all: a place without a point on the map counts too
  const marks = params.marks ? marked([params.marks].flat(), maps) : null; const count = (name) => (marks ? marks.found : got.rows).filter((r) => r.system === name).length; const own = me.place?.system ?? 'Stanton';
  const system = SYSTEMS.find((s) => s === params.system) ?? (marks ? SYSTEMS.find((s) => s === own && count(s)) ?? SYSTEMS.find(count) : chosen.length ? got.best(got.rows)?.system : null) ?? own;
  const map = maps.find((m) => m.system === system); const ids = new Map(got.rows.map((r, i) => [r.id, { ...r, i }])); const seen = map.points.filter((p) => ids.has(p.id)).sort((a, b) => ids.get(a.id).i - ids.get(b.id).i);
  const { here: you } = map; const mine = map.points.find((p) => got.time(p.id).here) ?? null; const onIt = (o) => !!you && Math.hypot(you.x - o.x, you.y - o.y) < 0.02; // you: where the player's point lies, also beside a moon. mine: the place itself
  const stands = (m) => (flat(m.name) === flat(m.world) ? onIt(m) : flat(m.name) === flat(mine?.moon ?? you?.name)); // on the planet, or on the moon, that is marked
  const gates = map.gates.map((g) => ({ ...g, ...got.time(g.id) })); const gate = gates.find((g) => g.to === params.gate) ?? null;
  const best = marks || gate || !chosen.length ? null : got.best(got.rows.filter((r) => r.system === system));
  const pressed = map.planets.find((p) => p.name === params.planet) ?? null; const at = pressed ?? (marks || gate ? null : map.planets.find((p) => p.name === (chosen.length ? map.points.find((x) => x.id === best?.id)?.planet : map.here?.planet))) ?? null; // the planet whose places stand below the map
  return {
    chosen, system, title: params.title ?? null, ask: got.ask, systems: SYSTEMS.map((name) => ({ name, count: count(name) })), here: count(system), all: got.rows.length, own: chosen.length ? got.rows.find((r) => r.here && r.system === system)?.name ?? null : null,
    planets: map.planets, you: you && { ...you, gate: gates.find(onIt)?.to ?? null }, gates, gate, marks: marks && { found: marks.found.filter((m) => m.system === system).map((m) => ({ ...m, ...(m.world ? { here: stands(m) } : got.time(m.id)) })), lost: marks.lost, from: me.place && maps.find((m) => m.system === own).gates.some((g) => g.to === system) ? own : null }, best, pressed: !!pressed,
    points: marks || gate ? [] : seen.map((p) => { const r = ids.get(p.id); const by = p.planet; return { id: p.id, name: p.name, short: p.short, x: p.x, y: p.y, planet: by, moon: p.moon, where: p.where, here: r.here, near: r.near, minutes: r.minutes, jumps: r.jumps }; }),
    at: at && { name: at.name, moons: at.moons.map((m) => ({ name: m, count: all.filter((p) => counted(p, { moon: m }, chosen)).length, here: flat(m) === flat(mine ? mine.moon : you?.name) })), others: all.filter((p) => counted(p, { planet: at.name, without: true }, chosen)).length, own: mine && !ids.has(mine.id) && mine.planet === at.name ? { id: mine.id, name: mine.name, where: mine.where } : null },
  };
}

const full = (gate, system) => `${gate} (${system})`;
/** What the large line says when it is not about the nearest place: what another page has marked, a gate, or the planet that was pressed. */
function first(view, d) {
  const { system, at, chosen, best, gate } = d; const all = link({ sign: 'left', words: `Back to ${system}`, go: () => view.set({ planet: null, gate: null, marks: null, title: null }) });
  if (d.marks) {
    const { found, lost, from } = d.marks; const [only] = found; const n = found.length; const name = n === 1 ? short(only.name) : null; const there = n === 1 && only.here;
    if (!n) { // the lists have the place, the star map has no point for it
      const whole = { sign: 'map', words: 'Show the whole map', go: () => view.set({ marks: null, title: null }) }; const many = lost.length > 1;
      return { say: { words: d.title ? short(d.title) : many ? 'These places' : short(lost[0]), lines: [`Where in ${system} ${many ? 'they lie' : 'it lies'} isn\u2019t known.`, many && `${and(lost, { most: 3 })}.`] }, press: main(from ? { sign: 'route', words: `Show the way to ${system}`, go: () => view.set({ system: from, gate: system, marks: null, title: null, planet: null }) } : whole), more: from && link(whole) };
    }
    return { say: { words: d.title ? short(d.title) : name ?? 'These places', lines: [`${n === 1 ? `${there ? `${wasAt(view) ? 'You were' : 'You are'} there. ` : away(only) ? `${start(away(only))}. ` : ''}${flat(d.title) === flat(only.name) ? 'It is' : `${name} is`} marked` : `${num(n)} places are marked`} on the map of ${system}.`, lost.length > 0 && `Not on the map: ${and(lost, { most: 3 })}.`] },
      press: there ? main({ sign: 'pin', words: 'What you can do here', go: ['places', {}] }) : n === 1 && main({ sign: 'route', words: 'Show the way', go: ['way', { place: only.name, system }] }), more: n === 1 && !there && !only.world && link({ sign: 'pin', words: `Open ${name}`, go: ['places', { tab: 'place', id: only.id }] }) };
  }
  if (gate) return { say: { words: `${system} to ${gate.to}`, lines: [`${gate.here ? `${wasAt(view) ? 'You were' : 'You are'} there. ` : away(gate) ? `${start(away(gate))}. ` : ''}Fly into ${gate.name} in ${system}, and you come out at ${system} Gateway in ${gate.to}.`] }, press: main(gate.here ? { sign: 'map', words: `Look at ${gate.to}`, go: () => view.set({ system: gate.to, gate: null, planet: null }) } : { sign: 'route', words: 'Show the way there', go: ['way', { place: full(gate.name, system), system }] }), more: all };
  if (!d.pressed) return nearest(view, d);
  const mine = d.points.filter((p) => p.planet === at.name); const near = mine.find((p) => !p.here && (p.minutes != null || p.near)); const goal = near ?? (chosen.length ? best : null);
  return { say: { words: mine.length ? `${at.name} has ${several(mine.length, chosen)}` : `Nobody has reported ${a(one(chosen))} at ${at.name}`, lines: goal && [`${goal.short} is the nearest${near && mine.length > 1 ? ' of them' : ''}, ${away(goal)}.`] }, press: goal && main({ sign: 'route', words: `Show the way to ${goal.short}`, go: ['way', { place: goal.name, system }] }), more: all };
}

/** The planets with how many places there have the signs, the stations between them, the gates, the player, and the nearest one lit: the numbers together are the one in the tab. The arrow keys go through them by the time of flight. */
function map(view, d) {
  const { best, you, marks, gate } = d; const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y); // in million km: a moon is within 0.3 of its planet, a station at a Lagrange point 1 and more away
  const home = you && d.planets.find((p) => p.name === you.planet && apart(p, you) < 0.5); const spot = home && (apart(home, you) < 0.02 ? youHere(view) : `you ${wasAt(view) ? 'were' : 'are'} at ${short(you.name)}`); const on = (p) => d.points.filter((x) => x.planet === p.name).length; const first = (p) => { const all = d.points.filter((x) => x.planet === p.name && x.minutes != null).map((x) => x.minutes); return all.length ? Math.min(...all) : null; }; const lit = best && d.points.find((p) => p.id === best.id); const looks = !marks && !gate && d.chosen.length > 0; const low = (p) => d.planets.some((x) => x.name === p.planet && apart(x, p) < 0.1); // a station right above its planet is one point with it, and counted there
  const alone = (name, p) => [name, p.here ? youHere(view) : null, several(1, d.chosen), p.minutes != null && !p.here && away(p)].filter(Boolean).join(', '); // a bare "1" says nothing to the ear
  const open = (id) => ['places', { tab: 'place', id }]; const step = (name) => () => view.set({ planet: name, marks: null, title: null, gate: null }); const time = (r) => (r.minutes == null ? null : away(r).replace(/^about | away$| and .*$/g, ''));
  const spots = marks ? marks.found.map((m) => ({ id: m.id, name: short(m.name), x: m.x, y: m.y, words: short(m.name), number: marks.found.length === 1 ? time(m) : null, second: true, best: marks.found.length === 1, go: m.world ? step(m.world) : open(m.id) })) : [
    ...(lit ? [{ id: lit.id, name: lit.short, x: lit.x, y: lit.y, best: true, minutes: lit.minutes, jumps: lit.jumps, number: lit.minutes != null ? time(lit) : null, words: lit.short, go: open(lit.id), ear: [lit.short, 'the nearest', away(lit)].filter(Boolean).join(', ') }] : []),
    ...(looks ? d.points.filter((p) => p.id !== lit?.id && !p.here && (!p.planet || (p.where === 'orbit' && !low(p)))).map((p) => ({ id: p.id, name: p.short, x: p.x, y: p.y, minutes: p.minutes, jumps: p.jumps, number: p.planet ? null : '1', words: p.planet ? null : p.short, go: open(p.id), ...(!p.planet && { ear: alone(p.short, p) }) })) : [])];
  const worlds = d.planets.filter((p) => p === home || !marks || !spots.some((m) => apart(m, p) < 0.5)).map((p) => ({ id: p.name, name: p.name, x: p.x, y: p.y, second: true, here: p === home, minutes: first(p), number: looks ? num(on(p)) : null, words: p === home ? `${p.name}, ${spot}` : p.name, go: step(p.name), ear: [p.name, p === home && spot, looks && several(on(p), d.chosen)].filter(Boolean).join(', ') }));
  const from = view.me.place?.system; const gates = d.gates.map((g) => { const flown = g.to === gate?.to; return { id: g.id, name: g.name, x: g.x, y: g.y, minutes: g.minutes, jumps: g.jumps, best: flown, number: flown ? time(gate) : looks && d.points.some((p) => p.id === g.id) ? '1' : null, words: flown && !g.here ? `${g.name}, fly in here` : from && from !== d.system && g.to === from ? `${g.name}, you come out here` : g.name, go: () => view.set({ system: g.to, planet: null, gate: null }), ...(!flown && looks && d.points.some((p) => p.id === g.id) && { ear: alone(g.name, g) }) }; });
  const doors = new Set(d.gates.map((g) => g.id)); const out = from !== d.system && gates.find((g) => g.name === `${from} Gateway`);
  const me = you?.gate ? d.gates.find((g) => g.to === you.gate).id : 'you'; const own = looks && d.points.some((p) => p.here && !p.planet); // who stands at a gate has one mark with it
  return starMap({ about: `Map of ${d.system}`, planets: d.planets, gates, open: d.pressed ? d.at.name : null, trip: gate && you ? !gate.here && { from: home?.name ?? me, to: gate.id } : you && (lit || (marks?.found.length === 1 && !marks.found[0].here)) ? true : out && lit ? { from: out.id, to: lit.id } : false, legend: { mark: null, words: looks ? `The numbers count ${numbered(d.chosen)}.` : 'Distances are true to scale, planets are not.' }, ...(view.form === 'tall' && !d.at && { high: 700 }),
    marks: [...spots.filter((m) => !doors.has(m.id) || m.best), ...(you && !home ? [{ id: me, name: you.name, x: you.x, y: you.y, here: true, number: own ? '1' : null, words: `${short(you.name)}, ${youHere(view)}` }] : []), ...worlds] });
}

/** What lies at one planet, in the three groups one looks for it: the stations around it, the places on the ground, the moons with how many they have. The own place stands there too, gray when it has not what one looks for. A number leads to the list of just those places. */
function planet(view, d) {
  const { at, chosen } = d; const list = (where) => ['places', { tab: 'list', ...where, services: chosen.join(',') }]; const none = chosen.length ? `no ${one(chosen)}` : 'nothing reported';
  const row = (p) => ({ id: p.id, name: p.name, here: p.here, minutes: p.minutes, jumps: p.jumps, words: p.here ? youHere(view) : p.minutes == null ? (p.near ? `same ${p.near}` : 'time not known') : null, go: ['places', { tab: 'place', id: p.id }] });
  const group = (name, where) => ({ name, none, first: 4, rows: [at.own?.where === where && { ...row({ ...at.own, here: true }), here: false, tone: 'quiet' }, ...d.points.filter((p) => p.planet === at.name && p.where === where).map(row)].filter(Boolean) });
  return card({ key: 'planet', size: 'fill', parts: [atPoint({ title: at.name, groups: [group('Around it', 'orbit'), group('On the ground', 'ground'), at.moons.length > 0 && { name: 'On its moons', rows: at.moons.map((m) => ({ id: m.name, name: m.name, line: m.here ? youHere(view) : null, words: num(m.count), tone: m.count ? '' : 'quiet', go: m.count ? list({ moon: m.name }) : null })) }] }),
    chosen.length > 0 && at.others > 0 && link({ words: chosen.length === 1 ? `${plural(at.others, 'place')} without ${has(chosen)}` : plural(at.others, 'other place'), go: list({ planet: at.name, without: 1 }) })].filter(Boolean) });
}

export function draw(view, d) {
  const { ship } = view.me; const below = d.at ? [() => planet(view, d)] : [];
  return {
    scene: sceneFor({ system: d.system }), about: { about: 'How to read the map', lines: ['A number says how many places have what you chose. Beside the nearest place stands its flight time.', 'Distances are true to scale, planets are not.'] },
    left: column(view, d, first(view, d)),
    right: [() => tabs({ about: 'Star systems', key: 'system', open: d.system, onpick: (id) => view.set({ system: id, planet: null, gate: null }), rows: d.systems.map((s) => ({ id: s.name, words: s.name, count: d.gate || (d.marks && !d.marks.found.length) ? null : s.count })) }), () => map(view, d),
      () => ((d.best ?? d.gate ?? d.marks?.found[0])?.minutes != null || (d.at && d.points.some((p) => p.planet === d.at.name && p.minutes != null))) && h('p.quiet.t14', `Flight only, with ${ship?.id ? `your ${ship.name}` : 'a common quantum drive'}.`, h('br'), 'Take-off, landing and jumps come on top.')],
    ...(view.form === 'wide' ? { third: below } : { cards: below }),
  };
}
