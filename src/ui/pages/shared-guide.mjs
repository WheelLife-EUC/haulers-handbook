// What the four pages of Guide me have in common: the texts of the steps cut to size, their pictures, the answers one can give, and what stands there when the guide is off or its texts are gone.
import { DOINGS, answer, card, keys, main, h, minutes, ownKeys, picture, sceneFor, thing, word } from '../parts/index.mjs';

const safe = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A sentence that goes on after other words: "It worked when: you're outside". */
export const goingOn = (text) => String(text ?? '').replace(/^(?:You(?:'re|'ve|r)?|The|An?|It|There|Nothing|Nobody|Both|All|Every|One|No|At|In|On|This|That)\b/, (w) => w.toLowerCase());
/** A text of several sentences, one by one, a question together with its answer. "LVL. COURIER" is no end of a sentence, "5.0. Go" is one. */
export const sentences = (text) => String(text ?? '').split(/(?<=[.!])\s+(?="?[A-Z][a-z'’]|[AI] )/);
/** How many words stand in these texts, counted as test/ui/check.mjs does. */
export const count = (...texts) => texts.flat(Infinity).filter((x) => x || x === 0).join(' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const LONG = 270 * 86400000; // after that a text nobody vouches for is rather old than doubtful
/** What stands beside a step nobody is sure of. Null for all others. */
export const doubt = (step, now) => (step.sure !== 'low' ? null : now - Math.max(0, ...step.sources.map((x) => (x.date ? Date.parse(x.date) : 0))) > LONG ? 'This may be out of date.' : 'Players disagree on this.');
/** Keys of the helper as the settings write them, "Control+Alt+N", for withKeys(). */
export const caps = (combo) => ownKeys(combo, { caps: true });
/** A key of one letter that does something by itself, "M calls for help", in brackets for withKeys(): it only finds those one presses or holds. keys: those of the step. */
export const capital = (text, keys) => text.replace(/(^|[:,] )([A-Z])(?= [a-z]+s )/g, (all, before, key) => (keys.some((k) => k.keys.split(' ').at(-1) === key) ? `${before}[${key}]` : all));
/** "Nov 2026" out of the day a source was read. */
export const month = (date) => (date ? new Date(`${date}T12:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : null);

const USUAL = new Set(['aUEC', 'mobiGlas', 'Stanton', 'Pyro', 'Nyx', 'Contract', 'MedPen']); // most steps say these: they give way to what only this one says
const says = (word) => new RegExp(`(?<![\\w-])${safe(word)}s?(?![\\w-])`, word === word.toUpperCase() ? '' : 'i');
/** The words of a step that the game never explains, four at most. all: the rows of coachHelp({ part: 'word' }). */
export function explained(step, all) {
  const text = [step.title, step.why, ...step.how, step.done, step.way, step.tip].join(' ').replaceAll('Pyro RYT', 'RYT'); // a tool, not the star system
  const rows = all.map(({ id, title: name, short }) => ({ id, name, short, forms: [name, ...(name.match(/\b[A-Z]{3,}\b/g) ?? [])] })).filter((r) => r.forms.some((w) => says(w).test(text)));
  return rows.toSorted((a, b) => USUAL.has(a.name) - USUAL.has(b.name)).slice(0, 4);
}
/** A sentence of a step in which the explained words answer when one presses them, each only where one meets it first and never as a part of a name. left: a Set of those one hasn't met yet on this page. */
export function dotted(text, left) {
  for (const w of left) for (const form of w.forms) {
    const at = says(form).exec(text); if (!at) continue; const before = text.slice(0, at.index); const after = text.slice(at.index + at[0].length);
    if (/^[A-Z]/.test(at[0]) && (/^ [A-Z]/.test(after) || /[^.!?:]\s[A-Z]\S* $/.test(before))) continue; // TruHold Tractor Beam Attachment
    left.delete(w); return [dotted(before, left), word(at[0], { of: w.name, says: w.short }), dotted(after, left)].flat();
  }
  return text;
}

// --- What a step looks like. The service knows no pictures ---
const CITY = { 'Area 18': 'city-night', Lorville: 'city-works', 'New Babbage': 'city-snow', Orison: 'platforms', Levski: 'rocks' };
/** Behind the plan and the answers: where one lives, and until that is told what belongs to the page. */
export const guideScene = (page, home) => (home ? homeScene(home) : sceneFor({ page }));
export const isCity = (home) => home in CITY; // one lives in a city, and at a station
/** The picture of the place one starts from, or that of Home for somebody who hasn't told it. */
export const homeScene = (home) => (home ? CITY[home] ?? 'station-rough' : 'home');
const AT_HOME = new Set(['choose-home', 'tutorial', 'get-up', 'eat-drink', 'suit-up', 'walk-to-hangars', 'climb-away', 'first-tools', 'wake-up-place', 'heal-injuries', 'after-dying', 'sell-finds', 'buy-backpack']);
const SCENE = {
  graphics: 'platforms', 'first-keys': 'cockpit', 'free-flight': 'cockpit', 'find-a-guide': 'home', 'call-ship': 'hangar', 'find-hangar': 'hangar', 'board-ship': 'hangar', 'take-off': 'hangar', 'steer-and-brake': 'cockpit', 'first-jump': 'home', land: 'home', 'refuel-repair': 'hangar', 'store-and-quit': 'hangar',
  'read-contract': 'freight', 'first-delivery': 'outpost', 'more-deliveries': 'outpost', 'haul-crates': 'freight', 'watch-reputation': 'relay', 'skip-for-now': 'space', 'carry-medpens': 'bunker', 'when-down': 'bunker', 'claim-ship': 'hangar', 'pay-fines': 'relay',
  'store-gear': 'hangar', 'try-loaners': 'hangar', 'rent-ship': 'hangar', 'save-for-ship': 'hangar', 'try-mining': 'cave', 'try-salvage': 'wreck', 'try-hauling': 'freight', 'try-trading': 'freight', 'try-ground-combat': 'bunker', 'try-ship-combat': 'fight', 'try-rescue': 'outpost', 'try-exploring': 'cave', 'guild-hall': 'gate', 'next-goal': 'space',
};
export const sceneOf = (id, home) => (AT_HOME.has(id) ? homeScene(home) : SCENE[id] ?? 'home');
const PART = { 'get-ready': 'cockpit', 'wake-up': 'home', 'reach-ship': 'hangar', 'fly-and-land': 'platforms', 'first-jobs': 'freight', 'stay-alive': 'bunker', 'earn-and-spend': 'workshop', 'choose-trade': 'mine' };
/** The world of a part of the path, behind its steps. */
export const partScene = (id) => PART[id] ?? 'home';
/**
 * What each action of a step shows, one after the other: a name of DOINGS or THINGS, or with "=" the key one presses there, drawn large (a space in it is written "_").
 * A step has a drawing for every action or for none: one gap in a row of drawings looks as if something were missing. What is done in the launcher or only decided has none.
 */
const DRAWN = {
  'free-flight': 'list list ship =W_A_S_D =Space_/_Left_Ctrl =X ships',
  'get-up': '=Y =W_A_S_D =F1 list wallet =F1 door',
  'eat-drink': 'read terminal list helmet food =Left_mouse helmet',
  'suit-up': 'locker shirt suit torso helmet list =F4',
  'walk-to-hangars': 'door =F way shuttle door terminal',
  'call-ship': '=F ship wait terminal read',
  'find-hangar': 'door =F =F list wait land',
  'board-ship': '=F up door way =F =Z',
  'take-off': '=Right_Alt_+_R =Left_Alt_+_N wait =Space =N fly',
  'climb-away': 'fly way city escape =Left_Shift planet',
  'steer-and-brake': '=B thruster =Left_Alt_+_mouse_wheel =A_/_D =Space_/_Left_Ctrl =Q_/_E ship',
  'first-jump': 'map way fuel quantum =Middle_mouse wait =Left_mouse',
  land: '=B station =Left_Alt_+_N way =N =X land',
  'refuel-repair': 'ship door =F1 wait refuel wallet wait',
  'store-and-quit': '=U =Y terminal ship locker =Esc',
  'first-tools': 'terminal tool locker =I legs =5 crate',
  'read-contract': '=F1 list way crate wallet warrant',
  'first-delivery': 'take =F2 land =F down fly locker',
  'more-deliveries': 'job way take fly locker badge',
  'haul-crates': 'take =F lift tractor up down lift',
  'watch-reputation': '=F1 find badge list job',
  'carry-medpens': 'pen =I =4 =Left_mouse =Right_mouse heal',
  'wake-up-place': 'way heal list read city',
  'heal-injuries': 'read station door terminal heal list',
  'when-down': 'timer =M wallet =Enter wait =Backspace',
  'after-dying': '=I suit food way =I take escape',
  'claim-ship': 'terminal ship wreck list wait door',
  'pay-fines': 'warrant station terminal list wallet read',
  'sell-finds': 'find land terminal rifle list wallet',
  'buy-backpack': 'torso pack locker armor pack food',
  'store-gear': 'locker down pack map =F1',
  'try-loaners': 'ship terminal list find crate miner scraper',
  'rent-ship': 'terminal ship timer wallet terminal take',
  'save-for-ship': 'job ships find list wallet ship',
  'try-mining': 'tool cavehole scan beam =Left_Alt_+_mouse_wheel gems wallet',
  'try-salvage': 'ship take wreck =Left_mouse beam scrap lift',
  'try-hauling': 'up take crate lift read ladder',
  'try-trading': 'list land terminal ship wait fly wallet',
  'try-ground-combat': 'rifle pen take heal foot =Left_mouse =Q_/_E',
  'try-ship-combat': 'ship take =B =T target thruster escape',
  'try-rescue': 'pen take map find =Right_mouse heal',
  'try-exploring': 'refuel food moon station way find helmet',
  'guild-hall': 'station refuel planet land =Left_Alt_+_N way read',
};
/** One of these names as sketch() takes it. */
export const sketchOf = (x) => (x[0] === '=' ? { keys: x.slice(1).replaceAll('_', ' ') } : x);
/** The drawings of a step, as many as it has actions, or none: a text of the service that has more or fewer actions than here gets none, for each would stand beside the wrong one. */
export const sketches = ({ id, how }) => { const all = DRAWN[id]?.split(' ').map(sketchOf) ?? []; return all.length === how.length ? all : []; };
export const sketch = (x) => (!x ? null : x.keys ? keys(x.keys, { size: / [+/] |^\S( \S)+$/.test(x.keys) ? 56 : 96 }) : DOINGS.includes(x) ? x : thing(x));
/** Steps with a picture each, on a page that has the hangar behind it already: none stands there twice. */
const pictured = (steps, home) => { const seen = new Set(['hangar']); return steps.map((s) => { const scene = [sceneOf(s.id, home), 'fight', 'lights', 'doors', 'space'].find((name) => !seen.has(name)); seen.add(scene); return { ...s, scene }; }); };
/** What the page a step leads to is called on its link. go: { screen, params } as the service writes it. */
const LEADS = { keys: 'All keys', guides: 'Read the guide', missions: 'See the jobs', reputation: 'See my ranks', goals: 'My goals', ships: 'All ships', mining: 'Where to mine', trade: 'Trade runs' };
const ONE = { reputation: 'See this rank', goals: 'See this goal', ships: 'See this ship' }; // the page of one thing
export const leads = ({ screen, params }) => (screen === 'search' ? (params?.q ? `See ${params.q}` : 'What is it worth?') : screen === 'places' ? 'See the place' : (params?.id && ONE[screen]) || (LEADS[screen] ?? 'Open the page'));

/** Advice together with the kind of work it is, for its picture. */
export const withKind = (view, advice) => Promise.all(advice.map(async (a) => { const { kind = null, pays = null } = (a.way && await view.call('coachWay', a.way)) || {}; return { ...a, kind, pays }; }));
const has = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null));
/** The address a step, a piece of the plan or a piece of advice leads to. The service still names the pages of before: { screen, params }. kind: that of the way to earn, for some of them stand under Mining and salvage. */
export function leadsTo({ screen, params }, kind = null) {
  const { id = null, tab = null, ...rest } = params ?? {};
  switch (screen) {
    case 'coach': return tab !== 'money' ? ['guide', {}] : ['mining', 'salvage'].includes(kind) ? ['mine', has({ tab: 'start', way: id })] : ['jobs', has({ tab: 'ways', way: id })];
    case 'guides': return ['help', id ? { tab: 'guide', id } : { tab: 'guides' }];
    case 'keys': return ['help', { tab: 'keys' }];
    case 'missions': { const { mine, ...more } = rest; return ['jobs', id ? { tab: 'job', id } : { tab: mine ?? 'all', ...more }]; }
    case 'reputation': return ['progress', id ? { tab: 'rank', id } : { tab: 'ranks' }];
    case 'goals': return ['progress', id ? { tab: 'goal', id } : { tab: 'goals' }];
    case 'mining': return ['mine', id && tab !== 'areas' ? { tab: 'ore', id } : has({ tab: tab === 'areas' ? 'places' : 'ores', id })];
    case 'trade': return ['sell', { tab: 'runs', ...rest }];
    case 'search': return rest.q ? ['search', rest] : ['sell', has({ tab: 'worth', id })];
    case 'places': return ['places', id ? { tab: 'place', id, ...rest } : rest.q ? { tab: 'list', ...rest } : rest];
    default: return [screen, params ?? {}];
  }
}
/** What a piece of advice opens, and the picture of its world. kind: that of the way, when it is one; a way to earn has the same ground as on the pages of Jobs. */
export const adviceGo = (a) => leadsTo(a.go, a.kind);
const WORLD = { reputation: 'relay', goals: 'gate', ships: 'hangar', jobs: 'city-works', 'on foot': 'outpost', mining: 'mine', hauling: 'freight', looting: 'bunker', trading: 'station-rough', rescue: 'lights', 'ship combat': 'fight', salvage: 'wreck', crafting: 'workshop' };
export const advicePicture = (a) => WORLD[a.kind] ?? WORLD[a.go?.screen] ?? 'freight';

/** The part of the path one is in, and the parts as path() wants them. */
export const stageOf = (stages) => stages.find((s) => s.state === 'now') ?? stages.at(-1);
export const stops = (stages, go = (p) => ['guide', { tab: 'path', stage: p.id }]) => stages.map((p) => ({ id: p.id, name: p.name, goal: p.goal, done: p.done, of: p.of, state: { now: 'here', done: 'done' }[p.state] ?? 'next', go: go(p) }));

/** How much of the path is done when nothing is left of it: what was skipped is not, and what somebody knew before is not either. */
export const walked = ({ done, of }) => (done === of ? `All ${of} steps` : `${done} of ${of} steps`);
/** Goes to another step, and offers the way back to the one before. Nothing is lost by it: what was jumped over comes at the end. */
export const jump = (view, { id, title: name }, back = null) => async () => { await view.call('coachJump', id); view.toast(`You are at "${name}" now.`, back ? { button: { words: 'Go back', go: jump(view, back) } } : {}); };

// --- The answers one can give ---
export const TIMES = [[30, 'Half an hour'], [60, 'An hour'], [120, 'Two hours'], [240, 'Longer']];
export const CREWS = [['alone', 'Alone'], ['friends', 'With friends'], ['either', 'Both']];
export const RISKS = [[1, 'As little as possible'], [2, 'A little'], [3, 'Some'], [4, 'A lot'], [5, 'Any']];

// --- Where there is no path to walk ---
/** Whether the guide is on. fresh: nobody was ever asked, so it is only on offer. */
export const turned = (coach) => ({ on: coach.on && coach.asked, fresh: !coach.asked });
/** The guide is off: what it says, the one press that brings it back, and under it the steps it would go on with, so that one sees what it is. soon: [{ id, title, why, n, of, minutes }]. */
export const off = (view, { soon = [], home = null } = {}) => ({ scene: sceneFor({ page: 'guide' }), fill: view.form === 'tall', left: [() => main({ words: 'Turn it on', sign: 'helmet', go: () => view.guide(true) }), () => soon.length > 0 && h('p.quiet', 'It goes on with these steps.')], cards: pictured(soon, home).map((s, i) => () => card({ key: `soon ${s.id}`, title: s.title, line: i ? null : s.why, size: view.form === 'tall' ? 'fill' : 's', facts: [{ sign: 'helmet', words: `Step ${s.n} of ${s.of}` }, { sign: 'clock', words: `About ${minutes(s.minutes)}` }], side: picture({ name: s.scene, dim: true }) })), head: [() => answer({ words: 'Guide me is off', rest: 'It shows nothing anywhere until you turn it on again. What you ticked off and typed in is kept.' })] });
/** The folder of the helper lacks the texts of the steps. */
export const gone = () => ({ scene: sceneFor({ page: 'guide' }), head: [() => answer({ words: 'The steps are missing', rest: "They belong to the helper, but its folder doesn't hold them. The guides from the wiki help with the first steps too." }), () => main({ words: 'Open Guides', sign: 'book', go: ['help', { tab: 'guides' }] })] });
