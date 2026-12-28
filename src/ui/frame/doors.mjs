// Every page of the window: which address opens it, which file draws it, where it hangs. One table, and nobody else keeps a list of pages.
// An address is a screen and its params: ['sell', { tab: 'worth', id: 'commodity|agricium' }]. data/doors.js holds the same addresses with the words one finds them by.

/** The bar, from left to right: id, name, sign and the tabs below it. Ctrl 1 to 9 open them. Settings has the gear at the right. */
export const AREAS = [
  { id: 'home', name: 'Home', sign: 'home', go: ['home', {}], tabs: [] },
  { id: 'activities', name: 'Activities', sign: 'star', tabs: [['Something for me now', ['activities', {}]], ['Top tier', ['activities', { tab: 'top' }]], ['Second tier', ['activities', { tab: 'second' }]], ['Third tier', ['activities', { tab: 'third' }]], ['Wikelo', ['progress', { tab: 'wikelo' }]]] },
  { id: 'sell', name: 'Sell and trade', sign: 'trade', tabs: [['What is it worth', ['sell', { tab: 'worth' }]], ['Sell what I have', ['sell', { tab: 'have' }]], ['Trade runs', ['sell', { tab: 'routes' }]], ['Loops', ['sell', { tab: 'loops' }]], ['Prices you saw', ['sell', { tab: 'seen' }]], ['Prices over time', ['sell', { tab: 'time' }]], ['Where I left things', ['sell', { tab: 'left' }]]] },
  { id: 'jobs', name: 'Jobs', sign: 'job', tabs: [['Open to you', ['jobs', { tab: 'can' }]], ['One step away', ['jobs', { tab: 'near' }]], ['Not known yet', ['jobs', { tab: 'ask' }]], ['All', ['jobs', { tab: 'all' }]], ['Ways to earn', ['jobs', { tab: 'ways' }]], ['Best money', ['jobs', { tab: 'money' }]]] },
  { id: 'mine', name: 'Mining and salvage', sign: 'ore', tabs: [['Start', ['mine', { tab: 'start' }]], ['Loops', ['mine', { tab: 'loops' }]], ['Scanner', ['mine', { tab: 'scanner' }]], ['Ores', ['mine', { tab: 'ores' }]], ['Places', ['mine', { tab: 'places' }]], ['Refine', ['mine', { tab: 'refine' }]], ['Wrecks', ['mine', { tab: 'wrecks' }]], ['Claims', ['mine', { tab: 'claims' }]], ['Sell', ['mine', { tab: 'sell' }]], ['Gear', ['mine', { tab: 'gear' }]]] },
  { id: 'ships', name: 'Ships and gear', sign: 'ship', tabs: [['My ship', ['myship', {}]], ['Ships', ['ships', {}]], ['Gear', ['gear', {}]], ['Blueprints', ['blueprints', {}]], ['Pays off', ['ships', { tab: 'pays' }]]] },
  { id: 'progress', name: 'Progress', sign: 'progress', tabs: [['Next up', ['progress', {}]], ['Ranks', ['progress', { tab: 'ranks' }]], ['Goals', ['progress', { tab: 'goals' }]], ['Timers', ['progress', { tab: 'timers' }]], ['About you', ['progress', { tab: 'you' }]]] },
  { id: 'places', name: 'Places', sign: 'pin', tabs: [['Here', ['places', { tab: 'here' }]], ['Map', ['places', { tab: 'map' }]], ['List', ['places', { tab: 'list' }]]] },
  { id: 'help', name: 'Help', sign: 'help', tabs: [['Something went wrong', ['help', {}]], ['Keys', ['help', { tab: 'keys' }]], ['Law', ['help', { tab: 'law' }]], ['Guides', ['help', { tab: 'guides' }]], ['About the helper', ['help', { tab: 'helper' }]]] },
];
/** The four pages of Guide me have tabs of their own, no entry in the bar: the flag leads there. */
export const GUIDE = [['Step', ['guide', {}]], ['Whole path', ['guide', { tab: 'path' }]], ['Plan', ['guide', { tab: 'plan' }]], ['Answers', ['guide', { tab: 'answers' }]]];

/**
 * All views. The first whose screen fits, whose tab fits (none given: the page stands without one), whose `has` are all in the address and of whose `any` one is there, is the one: so the page of one thing stands before the list it hangs from.
 * page: the file pages/<page>.mjs. under: the words of the tab that is lit. up: where the way back at the top left leads. came: it leads to where one came from instead, with the name of that page, and there only without one; up: true is the same with nowhere else to go.
 * Without `under` a page has no row of tabs; with `up` it has the way back instead of the row.
 */
export const VIEWS = [
  { page: 'home', screen: 'home', area: 'home' },
  { page: 'hello', screen: 'hello', area: null },
  { page: 'news', screen: 'news', area: null },
  { page: 'results', screen: 'search', area: null },
  { page: 'way', screen: 'way', area: 'sell', up: true },

  { page: 'guide-path', screen: 'guide', tab: 'path', area: null, under: 'Whole path' },
  { page: 'guide-plan', screen: 'guide', tab: 'plan', area: null, under: 'Plan' },
  { page: 'guide-answers', screen: 'guide', tab: 'answers', area: null, under: 'Answers' },
  { page: 'guide-step', screen: 'guide', area: null, under: 'Step' },

  { page: 'activities-map', screen: 'activities', tab: 'map', area: 'activities', up: ['Activities', ['activities', {}]], came: true },
  { page: 'activities', screen: 'activities', tab: ['top', 'second', 'third'], area: 'activities', under: (p) => ({ second: 'Second tier', third: 'Third tier' })[p.tab] ?? 'Top tier' },
  { page: 'activities-now', screen: 'activities', area: 'activities', under: 'Something for me now' },

  { page: 'sell-places', screen: 'sell', tab: 'worth', has: ['id', 'places'], area: 'sell', under: 'What is it worth', up: ['The answer', (p) => ['sell', { tab: 'worth', id: p.id }]] },
  { page: 'sell-item', screen: 'sell', tab: 'worth', has: ['id'], area: 'sell', under: 'What is it worth', up: ['What is it worth', ['sell', { tab: 'worth' }]] },
  { page: 'sell-list', screen: 'sell', tab: 'worth', has: ['list'], area: 'sell', under: 'What is it worth', up: ['What is it worth', ['sell', { tab: 'worth' }]] },
  { page: 'sell-worth', screen: 'sell', tab: ['worth', undefined], area: 'sell', under: 'What is it worth' },
  { page: 'sell-have', screen: 'sell', tab: 'have', area: 'sell', under: 'Sell what I have' },
  { page: 'sell-along', screen: 'sell', tab: 'runs', has: ['run', 'along'], area: 'sell', under: 'Trade runs', up: ['The run', (p) => ['sell', { tab: 'runs', run: p.run }]] },
  { page: 'sell-along', screen: 'sell', tab: 'loops', has: ['loop', 'along'], area: 'sell', under: 'Loops', up: ['The loop', (p) => ['sell', { tab: 'loops', loop: p.loop }]] },
  { page: 'sell-run', screen: 'sell', tab: 'runs', has: ['run'], area: 'sell', under: 'Trade runs', up: ['Trade runs', ['sell', { tab: 'routes' }]] },
  { page: 'sell-loop', screen: 'sell', tab: 'loops', has: ['loop'], area: 'sell', under: 'Loops', up: ['Loops', ['sell', { tab: 'loops' }]] },
  { page: 'sell-loops', screen: 'sell', tab: 'loops', area: 'sell', under: 'Loops' },
  { page: 'sell-routes', screen: 'sell', tab: 'routes', area: 'sell', under: 'Trade runs' },
  { page: 'sell-runs', screen: 'sell', tab: 'runs', area: 'sell', under: 'Trade runs' },
  { page: 'sell-time', screen: 'sell', tab: 'time', area: 'sell', under: 'Prices over time' },
  { page: 'sell-seen', screen: 'sell', tab: 'seen', area: 'sell', under: 'Prices you saw' },
  { page: 'sell-log', screen: 'sell', tab: 'log', area: 'sell', under: 'Trade runs', up: ['Trade runs', ['sell', { tab: 'routes' }]] },
  { page: 'sell-left', screen: 'sell', tab: 'left', area: 'sell', under: 'Where I left things' },

  { page: 'jobs-job', screen: 'jobs', tab: 'job', area: 'jobs', up: ['Jobs', ['jobs', {}]] },
  { page: 'jobs-way', screen: 'jobs', tab: 'ways', has: ['way'], area: 'jobs', under: 'Ways to earn', up: ['Ways to earn', ['jobs', { tab: 'ways' }]] },
  { page: 'jobs-ways', screen: 'jobs', tab: 'ways', area: 'jobs', under: 'Ways to earn' },
  { page: 'jobs-money', screen: 'jobs', tab: 'money', area: 'jobs', under: 'Best money' },
  { page: 'jobs', screen: 'jobs', tab: ['can', 'near', 'ask', 'all', undefined], area: 'jobs', under: (p) => ({ near: 'One step away', ask: 'Not known yet', all: 'All' })[p.tab] ?? 'Open to you' },

  { page: 'mine-loop', screen: 'mine', tab: 'loops', has: ['dig'], area: 'mine', under: 'Loops', up: ['Loops', ['mine', { tab: 'loops' }]] },
  { page: 'mine-loops', screen: 'mine', tab: 'loops', area: 'mine', under: 'Loops' },
  { page: 'mine-scanner', screen: 'mine', tab: 'scanner', area: 'mine', under: 'Scanner' },
  { page: 'mine-ore', screen: 'mine', tab: 'ore', area: 'mine', under: 'Ores', up: ['Ores', ['mine', { tab: 'ores' }]] },
  { page: 'mine-ores', screen: 'mine', tab: 'ores', area: 'mine', under: 'Ores' },
  { page: 'mine-places', screen: 'mine', tab: 'places', area: 'mine', under: 'Places' },
  { page: 'mine-refine', screen: 'mine', tab: 'refine', area: 'mine', under: 'Refine' },
  { page: 'mine-orders', screen: 'mine', tab: 'orders', area: 'mine', under: 'Refine', up: ['Refine', ['mine', { tab: 'refine' }]] },
  { page: 'mine-wrecks', screen: 'mine', tab: 'wrecks', area: 'mine', under: 'Wrecks' },
  { page: 'mine-claims', screen: 'mine', tab: 'claims', area: 'mine', under: 'Claims' },
  { page: 'mine-sell', screen: 'mine', tab: 'sell', area: 'mine', under: 'Sell' },
  { page: 'mine-gear', screen: 'mine', tab: 'gear', area: 'mine', under: 'Gear' },
  { page: 'mine-start', screen: 'mine', has: ['way'], area: 'mine', under: 'Start', up: ['Start', ['mine', { tab: 'start' }]] },
  { page: 'mine-start', screen: 'mine', area: 'mine', under: 'Start' },

  { page: 'myship', screen: 'myship', area: 'ships', under: 'My ship' },
  { page: 'parts', screen: 'parts', has: ['kind'], area: 'ships', under: 'Gear', up: ['Gear', ['gear', {}]] },
  { page: 'parts', screen: 'parts', area: 'ships', under: 'My ship', up: ['My ship', ['myship', {}]] },
  { page: 'ships-pays', screen: 'ships', tab: 'pays', area: 'ships', under: 'Pays off' },
  { page: 'compare', screen: 'ships', has: ['compare'], area: 'ships', under: 'Ships', up: ['Ships', ['ships', {}]] },
  { page: 'ship', screen: 'ships', has: ['id'], area: 'ships', under: 'Ships', up: ['Ships', ['ships', {}]] },
  { page: 'ships', screen: 'ships', area: 'ships', under: 'Ships' },
  { page: 'compare', screen: 'gear', has: ['compare'], area: 'ships', under: 'Gear', up: ['Gear', ['gear', {}]] },
  { page: 'gear-thing', screen: 'gear', has: ['id'], area: 'ships', under: 'Gear', up: ['Gear', ['gear', {}]] },
  { page: 'gear-weapons', screen: 'gear', tab: 'weapons', area: 'ships', under: 'Gear', up: ['Gear', ['gear', {}]] },
  { page: 'gear-armor', screen: 'gear', tab: 'armor', area: 'ships', under: 'Gear', up: ['Gear', ['gear', {}]] },
  { page: 'gear-meds', screen: 'gear', tab: 'meds', area: 'ships', under: 'Gear', up: ['Gear', ['gear', {}]] },
  { page: 'gear-tools', screen: 'gear', tab: 'tools', area: 'ships', under: 'Gear', up: ['Gear', ['gear', {}]] },
  { page: 'gear', screen: 'gear', area: 'ships', under: 'Gear' },
  { page: 'blueprint', screen: 'blueprints', has: ['id'], area: 'ships', under: 'Blueprints', up: ['Blueprints', ['blueprints', {}]] },
  { page: 'blueprints', screen: 'blueprints', any: ['show', 'q', 'type', 'material', 'sort'], area: 'ships', under: 'Blueprints', up: ['Blueprints', ['blueprints', {}]] },
  { page: 'blueprints', screen: 'blueprints', area: 'ships', under: 'Blueprints' },

  { page: 'progress-rank', screen: 'progress', tab: 'rank', area: 'progress', under: 'Ranks', up: ['Ranks', ['progress', { tab: 'ranks' }]] },
  { page: 'progress-ranks', screen: 'progress', tab: 'ranks', area: 'progress', under: 'Ranks' },
  { page: 'progress-goal', screen: 'progress', tab: 'goal', area: 'progress', under: 'Goals', up: ['Goals', ['progress', { tab: 'goals' }]], came: true },
  { page: 'progress-goals', screen: 'progress', tab: 'goals', area: 'progress', under: 'Goals' },
  { page: 'progress-trade', screen: 'progress', tab: 'trade', area: 'activities', under: 'Wikelo', up: ['Wikelo', ['progress', { tab: 'wikelo' }]] },
  { page: 'progress-wikelo', screen: 'progress', tab: 'wikelo', area: 'activities', under: 'Wikelo' },
  { page: 'progress-timers', screen: 'progress', tab: 'timers', has: ['part'], area: 'activities', under: 'Top tier', up: ['Top tier', ['activities', { tab: 'top' }]], came: true },
  { page: 'progress-timers', screen: 'progress', tab: 'timers', area: 'progress', under: 'Timers' },
  { page: 'split', screen: 'progress', tab: 'split', area: 'progress', under: 'About you', up: ['About you', ['progress', { tab: 'you' }]], came: true },
  { page: 'progress-read', screen: 'progress', tab: 'you', has: ['read'], area: 'progress', under: 'About you', up: ['About you', ['progress', { tab: 'you' }]] },
  { page: 'progress-you', screen: 'progress', tab: 'you', area: 'progress', under: 'About you' },
  { page: 'progress', screen: 'progress', area: 'progress', under: 'Next up' },

  { page: 'places-place', screen: 'places', tab: 'place', area: 'places', up: ['Places', ['places', {}]], came: true },
  { page: 'places-danger', screen: 'places', tab: 'danger', area: 'places', under: 'List', up: ['Places', ['places', { tab: 'list' }]], came: true },
  { page: 'places-map', screen: 'places', tab: 'map', area: 'places', under: 'Map' },
  { page: 'places-list', screen: 'places', tab: 'list', area: 'places', under: 'List' },
  { page: 'places-here', screen: 'places', area: 'places', under: 'Here' },

  { page: 'help-list', screen: 'help', tab: 'list', area: 'help', under: 'Something went wrong', up: ['Help', ['help', {}]] },
  { page: 'help-answer', screen: 'help', tab: 'answer', area: 'help', under: 'Something went wrong', up: ['Help', ['help', {}]] },
  { page: 'help-keys', screen: 'help', tab: 'keys', area: 'help', under: 'Keys' },
  { page: 'help-law', screen: 'help', tab: 'law', area: 'help', under: 'Law' },
  { page: 'help-guide', screen: 'help', tab: 'guide', area: 'help', under: 'Guides', up: ['Guides', ['help', { tab: 'guides' }]] },
  { page: 'help-guides', screen: 'help', tab: 'guides', area: 'help', under: 'Guides' },
  { page: 'help-helper', screen: 'help', tab: 'helper', area: 'help', under: 'About the helper' },
  { page: 'help', screen: 'help', area: 'help', under: 'Something went wrong' },

  ...['panel', 'step', 'game', 'keys', 'window', 'auto', 'data', 'share', 'saved'].map((name) => ({ page: `settings-${name}`, screen: 'settings', tab: name, area: 'settings', up: ['All settings', ['settings', {}]] })),
  { page: 'settings', screen: 'settings', area: 'settings' },
];

/** Which view an address opens: { page, area, tabs, lit, up }. Without one it is Home. */
export function seat(screen, params = {}) {
  const at = params.tab ?? undefined; const given = (k) => params[k] != null && params[k] !== '';
  const v = VIEWS.find((x) => x.screen === screen && (x.tab === undefined ? !tabbed(screen, at) : [x.tab].flat().includes(at)) && (x.has ?? []).every(given) && (!x.any || x.any.some(given))) ?? VIEWS.find((x) => x.screen === screen && x.tab === undefined) ?? VIEWS[0];
  const lit = typeof v.under === 'function' ? v.under(params) : v.under ?? null;
  const up = Array.isArray(v.up) ? { words: v.up[0], go: typeof v.up[1] === 'function' ? v.up[1](params) : v.up[1], ...(v.came && { came: true }) } : v.up ? { words: 'Back', go: null, came: true } : null;
  const tabs = up || !lit ? null : screen === 'guide' ? GUIDE : AREAS.find((a) => a.id === v.area)?.tabs ?? null;
  return { page: v.page, area: v.area, tabs, lit, up };
}
/** Has this screen a view that asks for just this tab? Then one without a tab does not answer for it. */
const tabbed = (screen, at) => at !== undefined && VIEWS.some((x) => x.screen === screen && x.tab !== undefined && [x.tab].flat().includes(at));

const OURS = new Set(VIEWS.map((v) => v.screen));
/** The seven ways to earn that belong to Mining and salvage: their page is there and not under Jobs. The builder of those pages keeps this list. */
export const DIG = new Set(['hand-mined-gems', 'roc-mining', 'ship-mining-rented', 'crew-mining', 'rented-salvage-ship', 'salvage-claims', 'crew-salvage']);
/** Addresses of before: goals of the player, the path, the texts of the ways, the panel over the game and links hold them. Whatever is asked for goes through here first; what is new already comes out as it was. */
export function renew(screen, params = {}) {
  const p = params ?? {}; const { tab: t, ...rest } = p; const to = (name, more = {}) => [name, Object.fromEntries(Object.entries(more).filter(([, v]) => v != null))];
  switch (screen) {
    case 'missions': if (p.id) return to('jobs', { tab: 'job', id: p.id, byGame: p.byGame }); { const { mine, ...more } = p; return to('jobs', { tab: mine === 'can' || mine === 'near' ? mine : Object.keys(more).length ? 'all' : undefined, ...more }); }
    case 'coach': if (t === 'money') return p.id ? DIG.has(p.id) ? to('mine', { tab: 'start', way: p.id }) : to('jobs', { tab: 'ways', way: p.id }) : to('jobs', { tab: 'ways' }); if (t === 'get') return to('ships'); if (t === 'answers') return to('guide', { tab: 'answers' }); if (t === 'help') return p.id ? to('help', { tab: 'answer', id: p.id }) : p.part || p.q ? to('help', { tab: 'list', part: p.part, q: p.q }) : to('help'); return to('guide');
    case 'mining': if (t === 'areas') return to('mine', { tab: 'places', id: p.id }); if (t === 'scanner') return to('mine', { tab: 'scanner', n: p.n ?? p.q }); if (t === 'refinery') return to('mine', { tab: 'refine', key: p.id, q: p.q }); if (t === 'gear') return to('mine', { tab: 'gear', ...rest }); return p.id ? to('mine', { tab: 'ore', id: p.id }) : p.q ? to('search', { q: p.q }) : to('mine', { tab: 'ores' });
    case 'salvage': if (t === 'jobs') return p.id ? to('jobs', { tab: 'job', id: p.id }) : to('jobs', { tab: 'can', type: 'Salvage' }); if (t === 'claims') return p.id ? to('jobs', { tab: 'job', id: p.id }) : to('mine', { tab: 'claims' }); if (t === 'goods') return to('mine', { tab: 'sell' }); if (t === 'parts') return p.id ? to('gear', { id: p.id }) : to('mine', { tab: 'gear', for: 'salvage' }); return to('mine', { tab: 'wrecks', id: p.id });
    case 'trade': if (t === 'sell' || p.have) return to('sell', { tab: 'have', have: p.have }); return to('sell', { tab: 'runs', ...rest });
    case 'reputation': if (t === 'wikelo') return p.id ? to('progress', { tab: 'trade', id: p.id }) : to('progress', { ...rest, tab: 'wikelo' }); if (t === 'you') return to('progress', { tab: 'you' }); return p.id ? to('progress', { tab: 'rank', id: p.id }) : to('progress', { ...rest, tab: 'ranks' });
    case 'goals': return p.id ? to('progress', { tab: 'goal', id: p.id }) : to('progress', { tab: 'goals' });
    case 'keys': return to('help', { tab: t === 'law' ? 'law' : 'keys', q: p.q });
    case 'guides': return p.id ? to('help', { tab: 'guide', id: p.id }) : to('help', { tab: 'guides' });
    case 'search': if (p.q) return to('search', p); if (p.id) return to('sell', { tab: 'worth', id: p.id }); return to('sell', p.tab === 'stash' || p.list === 'stash' ? { tab: 'left' } : { tab: 'worth', list: p.list === 'gear' ? 'gear' : undefined });
    case 'blueprints': { const { owned, ...more } = p; return to('blueprints', { show: owned, ...more }); }
    case 'ships': return p.id && p.slot ? to('parts', { ship: p.id, slot: p.slot }) : to('ships', p);
    case 'places': return p.id && !t ? to('places', { tab: 'place', ...rest }) : p.services && !t ? to('places', { tab: 'map', ...rest }) : p.q && !t ? to('places', { tab: 'list', ...rest }) : to('places', p);
    case 'settings': return p.show || p.part ? to('settings', { tab: p.show ?? p.part }) : to('settings', p);
    default: return OURS.has(screen) ? [screen, p] : ['home', {}];
  }
}
