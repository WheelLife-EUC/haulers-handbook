// What the two pages about trade runs share, the list of all of them and the one that picks the best: the window with what counts, how long a run flies, and what to say when nobody named a ship or money.
import { answer, block, button, buttons, chooser, h, main, note, num, numberField, pick, sceneFor, set, short, small, start as startOf, toggle, way, ASK } from '../parts/index.mjs';
import { driven, leg } from './shared-sell-run.mjs';

const MOST = 1e9; // more than that is a slip, and the service does not count with it
export const number = (x) => (Number(x) > 0 && Number(x) <= MOST ? Number(x) : null);
/** What the address says. A start that lies outside the star system one stays in counts no more. */
export const asked = (view, d) => ({ ...view.params, start: d.told });
export const IDEA = 'Buy cargo where it is cheap, sell it where it costs more. That is a trade run.';

export const about = (pace) => ({ about: 'trade runs', title: 'What a trade run is', lines: ['Buy cargo where it is cheap, sell it where it costs more.', pace && `The minutes are quantum travel ${driven(pace)}.`, 'Take-off, landing, jumps, flights on one planet and loading by hand come on top. So use the minutes to compare runs.', 'A place one jump away is only named when it pays more than a tenth more.'].filter(Boolean), link: { words: 'How do I make money with trade runs?', sign: 'question', go: ['help', { tab: 'answer', id: 'buy-and-load-cargo' }] } });

/** The way there and on to the shop that buys, as one number. */
export const whole = ({ way: a, flight: b }) => { if (!b) return { words: null, value: null }; const jumps = (a?.jumps ?? 0) + (b.jumps ?? 0); if ([a && leg(a).minutes, leg(b).minutes].includes(null)) return { words: 'time not known', value: null }; const min = (leg(a)?.minutes ?? 0) + leg(b).minutes; return { words: way({ minutes: min, jumps }, 'row'), value: min + jumps * 1000 }; };

/** What belongs to runs alone and is seldom changed stands behind one press, and in words on it whatever is not as usual. */
export function pill(view, d) {
  const p = asked(view, d); const { with: means } = d.all; const lawless = !view.settings.legalOnly; const usual = p.by === 'hour' ? 'most profit per hour' : 'most profit';
  const told = [p.id && d.name && `only ${d.name}`, p.start && `${d.around ? 'around' : 'from'} ${short(p.start)}`, number(p.scu) && `with ${num(number(p.scu))} SCU`, number(p.money) && `with ${num(number(p.money))} aUEC`, p.pads && 'small pads too']; const own = told.some(Boolean) || p.by;
  const words = startOf([!p.id && !told.some(Boolean) && 'any cargo', ...told, (p.by || !told.some(Boolean)) && usual, lawless && 'illegal cargo too'].filter(Boolean).join(', '));
  return buttons([button({ words, sign: 'filter', key: 'what counts', kind: 'small', go: (e) => counts(view, d, e.currentTarget, means) }), own && button({ kind: 'sign', sign: 'close', ear: 'Take it all back', key: 'as usual', go: () => view.set({ id: null, start: null, scu: null, money: null, pads: null, by: null, side: null, all: null, sys: null }) })]);
}
/** The small window behind the pill. It stays as it is while the page behind it counts anew, so nothing one types is lost. A number stands first: a chooser that gets the focus lays its list over the rest. */
export function counts(view, d, at, means) {
  const it = { ...asked(view, d), legalOnly: view.settings.legalOnly, cargo: d.name, from: d.around ? `Around ${d.start}` : d.told }; const body = h('div'); const put = (patch) => { Object.assign(it, patch); paint(); view.set(patch); };
  const has = (name, text) => text.toLowerCase().split(/\s+/).every((w) => name.toLowerCase().includes(w));
  const cargos = async (text) => { const { rows: all } = text ? await view.call('runs', { guided: false }) : { rows: [] }; return [{ name: null, rows: [{ id: null, name: 'Any cargo' }, ...all.filter((r) => has(r.name, text)).slice(0, 8).map((r) => ({ id: r.id, name: r.name, sign: 'crate', line: `${num(r.profit)} profit at best` }))] }]; };
  const places = async (text) => { const all = (await view.call('starts')).filter((s) => !view.settings.system || s.system === view.settings.system).filter((s) => !text || has(`${s.name} ${s.system}`, text)); return [{ name: null, rows: [{ id: null, name: 'Where I am' }] }, ...[...Map.groupBy(all, (s) => s.system)].map(([name, group]) => ({ name, rows: group.slice(0, text ? 8 : 4).map((s) => ({ id: s.name, name: s.around ? `Around ${s.name}` : s.name })) }))]; };
  const paint = () => set(body, block({ parts: [
    numberField({ words: 'Use', key: 'count scu', value: number(it.scu) ?? number(means.scu), unit: 'SCU', min: 1, max: MOST, onvalue: (n) => { it.scu = n; view.set({ scu: n === view.me.ship?.scu ? null : n }); } }),
    numberField({ words: 'Use', ear: 'Use how much money', key: 'count money', value: number(it.money) ?? number(means.money), unit: 'aUEC', money: true, min: 1, max: MOST, onvalue: (n) => { it.money = n; view.set({ money: n === view.me.money ? null : n }); } }),
    number(it.money) && button({ words: 'Use all I have', kind: 'small', key: 'count all', go: () => put({ money: null }) }),
    chooser({ words: 'Start', key: 'count start', value: it.start ? it.from : 'Where I am', find: places, onpick: (r) => { it.from = r.name; put({ start: r.id, side: r.id ? 'here' : null, all: null }); } }),
    chooser({ words: 'Cargo', key: 'count cargo', value: it.id ? it.cargo ?? '' : 'Any cargo', find: cargos, empty: 'No run fits with a cargo of that name.', onpick: (r) => { it.cargo = r.name; put({ id: r.id, all: null }); } }),
    'by' in means && pick({ about: 'Order', key: 'count order', value: it.by ?? 'profit', rows: [{ value: 'profit', words: 'Most profit' }, { value: 'hour', words: 'Most profit per hour' }], onpick: (v) => put({ by: v === 'hour' ? v : null }) }),
    buttons([toggle({ words: 'Illegal cargo too', key: 'count illegal', on: !it.legalOnly, onturn: (yes) => { it.legalOnly = !yes; paint(); return view.call('setSettings', { legalOnly: !yes }); } }),
    means.ship && toggle({ words: 'Places with small pads too', key: 'count pads', on: !!it.pads, onturn: (yes) => put({ pads: yes || null }) })]),
  ] }));
  paint(); return small({ at, title: 'What counts', content: body });
}

/** Nobody said which ship they fly or how much money they have. No run with made-up numbers. */
export const asks = (view, { ask }) => ({ scene: sceneFor({ page: 'sell-runs' }), left: [
  () => answer({ at: 'column', words: ASK[ask].words, rest: ask === 'ship' ? 'Then you see the run that brings you the most.' : 'New players start with 20,000 aUEC.' }), () => main({ words: ASK[ask].button, sign: ask === 'ship' ? 'ship' : 'wallet', go: (e) => view.ask(ask, e.currentTarget) }), () => note({ sign: 'trade', key: 'idea', words: IDEA }),
] });
