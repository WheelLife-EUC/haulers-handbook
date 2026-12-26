// Where one finds a wreck to strip, and what it pays: a job marks one, a claim buys one, or one searches for it. Only the job is said in aUEC: nobody knows what a search brings.
import { and, answer, bars, block, buttons, card, empty, fold, h, inline, link, links, main, minutes, num, OPEN_JOB, outlines, plural, rows, steps, system, tag, way as far, word } from '../parts/index.mjs';
import { chart, flown, leadTo, often, spotName } from './shared-mine-1.mjs';
import { claimNow, counted, flownWith, stands, stepsOf } from './shared-mine-2.mjs';
import { toShop } from './shared-ships.mjs';

export const title = 'Where do I find a wreck, and what does it pay?';
const RENT = 'rented-salvage-ship'; const CLAIM = 'salvage-claims'; const CLAIMS = ['mine', { tab: 'claims' }];
const FEW = 2; const NAMED = 5; // so many places stand in the column, and up to so many spots of one are in its name already

export async function load(view) {
  const { id } = view.params; const home = view.me.place?.system ?? null;
  const [open, rent, claim, all, spots, shown] = await Promise.all([view.call('missions', { type: 'Salvage', mine: 'can', by: 'payHour' }), view.call('coachWay', RENT), view.call('coachWay', CLAIM), view.call('salvage'), view.call('spots', 'ship', ''), view.call('followed')]);
  const orders = open.rows.filter((r) => !r.cost); const job = orders.find((r) => r.wreck) ?? orders[0] ?? null;
  const { own, ship } = await flownWith(view, rent);
  const go = new Map(spots.map((s) => [s.id, flown(s.go)])); const where = home ?? rent.need.system ?? all.areas[0]?.system ?? null;
  const how = (job ? job.wreck : view.missing('jobs')) ? { title: 'How it goes', steps: rent.short } : job ? { title: 'How it goes', steps: [...claim.short.slice(0, -1), rent.short.at(-1)] } : { title: claim.name, steps: claim.short }; // an order needs a wreck that one buys, and ends where the job ends
  const areas = all.areas.map((a) => ({ id: a.areaId, name: whole(spotName(a.area)), system: a.system, places: a.places, chance: a.chance, isNew: !!a.isNew, loose: a.loose && { share: a.loose.share, number: a.loose.signature, group: a.loose.cMax > 1 ? [a.loose.cMin, a.loose.cMax] : null }, wrecks: [...a.derelicts].sort((x, y) => y.share - x.share), go: go.get(a.areaId) ?? null }))
    .sort((x, y) => (y.chance ?? -1) - (x.chance ?? -1) || (x.go?.minutes ?? 1e9) - (y.go?.minutes ?? 1e9));
  const at = areas.find((a) => a.id === id) ?? null; const buy = claimNow(all.claims, where);
  return {
    where, own, areas, at, count: open.total, buy: buy?.cost ?? null, shown: shown?.kind === 'earn' && shown.id === RENT && !!view.settings.strip, danger: rent.riskWhy,
    job: job && { id: job.uuid, title: job.title, pay: `${job.rough ? '~' : ''}${num(job.net)}`, minutes: job.minutes, once: job.onceOnly, marks: job.wreck, own: job.own, system: job.systems[0] },
    ship, how: { ...how, steps: how.steps.filter((s) => !(own && s.done)) },
    map: at && at.go?.minutes == null ? await chart(view, at.system, at.places.map((p) => [p, null])) : null,
  };
}

const LOOSE = 'Mostly loose hull pieces lie there. Nobody knows what they bring.';
const HEADS = () => ({ bar: word('spots with wreckage', { says: 'The game\'s own tables say how many of the spots of a place hold something for a salvage ship, at most.' }) });
const WANTS = { RMC: 'RMC', UCM: 'UCM', Components: 'ship parts' };
/** What an order asks for, out of its name: "Salvager Needed (Small Supply of RMC / Components)". */
const wanted = (name) => and((/\(([^)]*)\)/.exec(name)?.[1] ?? '').split(/ of |\//).map((w) => WANTS[w.trim()]).filter(Boolean));
/** "MIC L4" stays on one line. */
const whole = (name) => name.replace(/ (?=L\d)/g, '\u00a0');
/** How many of the spots of a place hold something for a salvage ship. */
const chance = (a) => often(a.chance);

export function draw(view, d) {
  const { job, buy, at, areas, where, ship } = d; const { show } = view.params; const lost = view.missing('jobs'); const [open, first] = [at ? 'place' : show, areas[0]];
  const says = () => {
    if (lost) return empty({ at: 'column', words: lost === 'coming' ? 'Jobs and wreck places are on their way' : 'The jobs could not be loaded', line: lost === 'coming' ? 'They come in by themselves. How it goes stands here already.' : 'How it goes stands here all the same.', main: lost !== 'coming' && main({ sign: 'undo', words: 'Try again', go: () => view.call('refresh') }) });
    if (!job) return empty({ at: 'column', words: 'No salvage job is open to you right now', line: buy != null && `Buy a wreck instead: the first costs ${num(buy)} aUEC.`, main: buy != null ? main({ sign: 'coin', words: 'Show the claims', go: CLAIMS }) : main({ sign: 'job', words: 'Show the salvage jobs', go: ['jobs', { tab: 'all', type: 'Salvage' }] }) });
    const long = [minutes(job.minutes), job.once && 'only once'].filter(Boolean).join(', '); const wants = wanted(job.title);
    return answer({ at: 'column', over: job.marks ? 'One job marks a wreck for you' : wants ? `Bring ${wants} and get` : 'The best salvage job pays', number: job.pay, unit: 'aUEC', rest: job.title, lines: [job.own ? long : inline([system(job.system), long]), !job.marks && (job.marks === false ? 'It marks no wreck: buy a claim first.' : 'Its briefing names no wreck.')] });
  };
  const toClaims = { sign: 'coin', words: 'Show the claims', key: 'claims', go: CLAIMS };
  const press = () => job && [main({ ...OPEN_JOB, go: ['jobs', { tab: 'job', id: job.id }] }),
    buttons([!job.marks ? toClaims : d.shown ? { sign: 'over', words: 'Shown over the game', pressed: true, key: 'over', go: () => stands(view) } : { sign: 'over', words: 'Show it over the game', key: 'over', go: () => follow(view) }]), job.marks && d.shown && link({ sign: 'close', words: 'Stop this way', go: () => view.unfollow() })];
  const more = () => links([d.count > 1 && { sign: 'job', words: `${plural(d.count, 'salvage job')} open to you`, key: 'jobs', go: ['jobs', { tab: 'can', type: 'Salvage' }] }, job?.marks && buy != null && { sign: 'coin', words: `Buy a wreck from ${num(buy)} aUEC`, key: 'claims', go: CLAIMS }]);

  // --- Who searches: the places of the own star system that hold most, the nearest first, and what opens beside them ---
  const near = areas.filter((a) => a.system === where); const turn = (patch) => () => view.set({ id: null, show: null, ...patch });
  const bar = (a) => ({ id: a.id, name: a.name, words: far(a.go, 'row'), value: a.chance, number: chance(a), none: 'not known how often', here: a === at, go: turn(a === at ? {} : { id: a.id }) });
  const lists = [{ sign: 'list', words: `All ${plural(areas.length, 'place')}`, key: 'places' }, areas.some((a) => a.wrecks.length) && { sign: 'wreck', words: 'Whole wrecks', key: 'wrecks' }];
  const turns = () => links(lists.filter(Boolean).map((l) => ({ ...l, go: turn(open === l.key ? {} : { show: l.key }) })));
  const search = () => (open === 'places' ? turns() : areas.length > 0 && block({ title: `Or search in ${where}`, key: 'search', parts: [counted(view), near.length ? bars({ look: 'rows', about: `Where wreckage lies in ${where}`, key: 'near', heads: HEADS(), rows: near.slice(0, FEW).map(bar) }) : h('p', `No place to search is listed in ${where}.`), near.length > 0 && job?.marks && !(ship?.short > 0) && !counted(view) && h('p.quiet', LOOSE)], link: [turns()] }));

  const back = { sign: 'left', words: 'How it goes', key: 'close', go: turn({}) };
  const lead = (a) => { if (view.me.place && a.go?.minutes != null) return { sign: 'route', words: leadTo(a.go, a.name), go: ['way', { place: a.go.place, system: a.go.system, how: 'salvage' }] }; const seen = a.places.filter((p) => d.map?.seats[p]); return { sign: 'globe', words: seen.length ? 'Show it on the map' : `Show ${a.system} on the map`, go: ['places', { tab: 'map', system: a.system, ...(seen.length && { marks: seen, title: `Wreckage at ${a.name}` }) }] }; };
  const place = () => card({ key: 'place', title: at.name, tag: at.isNew && tag('new', { tone: 'good' }), says: at.chance == null ? 'Not known how often' : `Up to ${chance(at)}`, line: [at.chance != null && h('span', 'of the spots there ', word('hold wreckage', { says: `The game's own tables: up to ${num(at.chance)} of 100 spots there hold something for a salvage ship.` })), [at.system !== where && at.system, far(at.go)].filter(Boolean).join(', ')].filter(Boolean), link: [lead(at), back], sideTitle: 'What lies there', side: [
    rows({ about: `What lies at ${at.name}`, key: 'lies there', rows: [at.loose && { id: 'loose', name: 'Loose hull pieces', line: [at.loose.group && `groups of ${num(at.loose.group[0])} to ${num(at.loose.group[1])}`, `each shows ${num(at.loose.number)}`].filter(Boolean).join(', '), number: often(at.loose.share) }, ...at.wrecks.map((w) => ({ id: w.name, name: w.name, line: `a whole wreck, shows ${num(w.signature)}`, number: often(w.share) }))].filter(Boolean) }),
    at.places.length > NAMED && fold({ words: `The ${num(at.places.length)} spots`, key: 'spots' }, () => h('p.quiet', at.places.join(', ')))] });
  const systems = [...new Set([where, ...areas.map((a) => a.system)])].filter((s) => areas.some((a) => a.system === s));
  const places = () => card({ key: 'places', title: `All ${plural(areas.length, 'place')}`, line: [`Up to ${chance(first)} spots there hold something for a salvage ship.`, LOOSE], link: back, side: systems.map((s) => block({ title: s, level: 3, parts: [bars({ look: 'rows', about: `Where wreckage lies in ${s}`, key: `in ${s}`, max: first.chance, heads: HEADS(), rows: areas.filter((a) => a.system === s).map(bar) })] })) });
  const small = view.form === 'narrow'; // there what one needs comes before the places to search
  return {
    scene: 'wreck', low: true, fill: !open && view.form === 'tall', lists: open ? { open, back: { words: 'Back to wrecks', go: turn({}) } } : null,
    about: { about: 'searching', title: 'Without a job or a claim', lines: ['You can also fly to one of the places, scan around, and strip what you find. Nobody has to give you a job for it.', 'RMC is recycled material, UCM is unrefined construction material.'] },
    left: [says, press, more, !small && search], foot: [small && !open && search],
    cards: [({ place, places, wrecks: () => numbers(areas, where, turn, back) })[open] ?? (() => how(view, d))],
  };
}

/** The way of this job stands over the game from now on. What stood there before waits, and one press brings it back. */
async function follow(view) {
  await view.call('setSettings', { strip: true }); const waits = (await view.follow({ kind: 'earn', id: RENT }))?.waits;
  if (waits) view.toast(`"${waits.title}" waits.`, { button: { words: 'Go back to it', go: () => view.follow({ kind: waits.kind, id: waits.id }) } }); else view.toast('Run the game in borderless window mode, or Windows will not draw it there.');
}

/** What it takes and how it goes on one card. The ship falls away for whoever has one that can salvage. */
function how(view, { ship, own, danger, how: { title: name, steps: list } }) {
  const o = ship?.offer; const poor = ship?.short > 0; const { money } = view.me; const look = ship && outlines({ ships: [ship], size: 'tile', high: 176 });
  const rows = stepsOf(list).map((s, i) => (!i && !own ? { ...s, line: null, draw: 'terminal' } : /\bRMC\b/.test(s.title) ? { ...s, line: 'building material from the hull' } : s)); // where one rents it stands beside the steps already
  return card({
    key: 'how', size: 'fill', sideTitle: name, side: steps({ look: 'drawn', key: 'how', about: name, rows }),
    ...(own ? { title: own, line: danger, parts: [look] } : { title: 'You need a salvage ship', number: o && num(o.price), unit: 'aUEC a day', line: ship ? `for a ${ship.name}` : 'A shop rents one by the day.', age: o?.updatedAt,
      parts: [o && h('p', `Rent it ${o.here ? 'here in' : 'at'} ${o.short}.`), o && !poor && link(toShop(o, ship.id, { rent: true })), poor && h('p', `You have ${num(money)} aUEC, so save a little first.`), view.need({ money: 'to see if it is enough' }), poor && link({ sign: 'coin', words: 'Show what earns it', go: ['jobs', { tab: 'ways' }] }), look] }),
  });
}

/** The whole wrecks by the number a scanner shows, each with the place where one is most likely. */
function numbers(areas, where, turn, link) {
  const best = new Map(); for (const a of areas) for (const w of a.wrecks) { const odds = (a.chance ?? 0) * w.share; const was = best.get(w.name); if (!was || odds > was.odds || (odds === was.odds && a.system === where && was.at.system !== where)) best.set(w.name, { ...w, odds, at: a }); }
  const loose = [...new Set(areas.map((a) => a.loose?.number).filter(Boolean))];
  return card({ key: 'wrecks', title: 'Whole wrecks', line: ['Your scanner shows a number for each ship.', loose.length > 0 && `A loose hull piece shows ${and(loose.map(num), { word: 'or' })} too.`], link, side: rows({ about: 'Whole wrecks by their number on the scanner', key: 'whole', rows: [...best.values()].sort((x, y) => x.signature - y.signature).map((w) => ({ id: w.name, name: w.name, number: num(w.signature), line: `${often(w.share).replace(' in ', ' find in ')} at ${w.at.name}${w.at.system === where ? '' : `, ${w.at.system}`}`, go: turn({ id: w.at.id }) })) }) });
}
