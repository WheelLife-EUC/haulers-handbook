// Guide me, the answers: what the guide is fitted to. Eight questions, each opens in its place, in a low window beside the list, and an answer counts at once.
import { a, and, answer, block, card, chooser, fold, h, kept, link, main, minutes, num, numberField, pick, plural, rows } from '../parts/index.mjs';
import { CREWS, RISKS, TIMES, gone, guideScene, isCity, turned } from './shared-guide.mjs';

export const title = 'What is the guide fitted to?';
const LEVEL = { new: 'just started', flying: 'able to fly and land', earning: 'with some jobs done', settled: 'at home in the game' };
const CREW = { alone: 'playing alone', friends: 'playing with friends', either: 'alone or with friends' };
const named = (rows, value) => rows.find(([id]) => id === value)?.[1] ?? null;
const aUEC = (n) => `${num(n)} aUEC`;
const small = (words) => words[0].toLowerCase() + words.slice(1);

export async function load(view) {
  const [c, g] = await Promise.all([view.call('coach'), view.call('game')]); const now = g?.now;
  return { ...turned(c), of: c.of, me: c.me, levels: c.levels, homes: c.homes, kinds: c.kinds, tells: { ship: !!now?.ship?.pilot, money: now?.money != null } };
}

export function draw(view, d) {
  if (!d.of) return gone();
  const { me, tells } = d; const time = named(TIMES, me.minutes) ?? (me.minutes && minutes(me.minutes)); const likes = me.likes.map((id) => d.kinds.find((k) => k.id === id)?.name).filter(Boolean);
  const led = kept('led', false); if (!led.told) led.value = !(me.level || me.home || time || me.crew || likes.length || me.risk); // who has told nothing about himself: the first question stands open, and after each answer the next one
  const last = kept('answered last', null); const chosen = kept('question', null); const save = (key) => (value) => { last.value = key; if (led.value) chosen.value = null; return view.call('coachSet', { [key]: value }); };
  const one = (key, rows, more) => (about) => pick({ about, key, look: 'chips', free: true, rows: rows.map(([value, words]) => ({ value, words })), value: me[key], onpick: save(key), ...more });
  const known = [LEVEL[me.level], me.home && `living ${isCity(me.home) ? 'in' : 'at'} ${me.home}`, me.shipName && `flying ${a(me.shipName)}`, me.money != null && `with ${aUEC(me.money)}`, time && `playing ${small(time)}`, CREW[me.crew], likes.length > 0 && small(likes[0]), me.risk && `${small(named(RISKS, me.risk))} of danger`].filter(Boolean);
  const money = h('b', me.money != null && aUEC(me.money)); const amount = async (value) => { await save('money')(value); money.textContent = value == null ? '' : aUEC(value); }; // the page waits until nobody types in it, the row says at once what counts
  const ALL = [
    { key: 'level', sign: 'helmet', words: 'How well do you know the game?', now: d.levels.find((l) => l.id === me.level)?.name, ask: one('level', d.levels.map((l) => [l.id, l.name])) },
    { key: 'home', sign: 'home', words: 'Where do you start from?', now: me.home, hint: 'The home you chose in the game. None yet? Leave it open, a step helps you choose.', ask: one('home', d.homes.map((name) => [name, name])) },
    { key: 'shipId', sign: 'ship', words: 'Which ship do you fly?', now: me.shipName, told: tells.ship, hint: 'The one you use most, or the one that came with the game.', ask: ship(view, me, save('shipId')) },
    { key: 'money', sign: 'coin', words: 'How much money do you have?', now: me.money != null && money, told: tells.money, hint: 'aUEC is the money in the game.', ask: (ear) => numberField({ ear, unit: 'aUEC', money: true, value: me.money, hint: 'for example 12,500', key: 'money', onvalue: amount, onenter: () => view.again() }) },
    { key: 'minutes', sign: 'clock', words: 'How long do you usually play?', now: time, ask: one('minutes', TIMES) },
    { key: 'crew', sign: 'people', words: 'Alone or with friends?', now: named(CREWS, me.crew), ask: one('crew', CREWS) },
    { key: 'likes', sign: 'star', words: 'What sounds fun?', now: and(likes, { most: 2 }), hint: 'As many as you like.', ask: one('likes', d.kinds.map((k) => [k.id, k.name]), { many: true }) },
    { key: 'risk', sign: 'warn', words: 'How much danger is okay?', now: named(RISKS, me.risk), hint: !me.risk && 'As long as this is open, safer work comes first.', ask: one('risk', RISKS) },
  ];
  const next = led.value ? ALL.slice(ALL.findIndex((q) => q.key === last.value) + 1).find((q) => !q.now && !q.told && (me.level || q.key !== 'level')) : null; const goesOn = (q) => led.value && q.key === last.value && ['money', 'likes'].includes(q.key); // more digits or more kinds of fun may follow
  const press = !d.on && !(d.fresh && led.value) ? { words: 'Turn it on', sign: 'helmet', go: () => view.guide(true) } : led.value ? { words: 'Show me my first step', sign: 'arrow', go: async () => { await view.call('coachSet', { on: true, asked: true }); view.go(['guide', { first: true }]); } }
    : { words: 'Back to my step', sign: 'arrow', go: ['guide', {}] };
  const byGame = (q) => 'told' in q && !view.settings.game && !view.me.live && link({ words: 'Or let the game fill this in', sign: 'plug', key: `game ${q.key}`, go: ['settings', { tab: 'game' }] });
  // What the game tells is no question: it stands under the others and opens nothing
  const first = !me.level && ALL[0]; const asked = ALL.filter((q) => !q.told && q !== first); const open = ALL.filter((q) => !q.told && !q.now).length; const byItself = ALL.filter((q) => q.told); const inside = (q) => [q.hint && h('p.quiet', q.hint), q.ask(q.words), byGame(q)];
  const told = (level) => byItself.length > 0 && block({ title: 'The game tells it', level, parts: [rows({ about: 'The game tells it', key: 'told', rows: byItself.map((q) => ({ id: q.key, sign: q.sign, name: q.words, line: q.now })) })] });
  const wide = view.form === 'wide'; const at = wide && (asked.find((q) => q.key === chosen.value) ?? asked.find((q) => goesOn(q)) ?? next ?? asked.find((q) => !q.now) ?? asked[0]);
  const questions = () => card({ key: 'questions', parts: [wide ? rows({ about: 'The questions', key: 'ask', open: at.key, rows: asked.map((q) => ({ id: q.key, sign: q.sign, name: q.words, line: q.now || null, go: () => { chosen.value = q.key; view.redraw(); } })) })
    : h('div', asked.map((q) => fold({ look: 'row', set: 'answers', key: `ask ${q.key}`, sign: q.sign, words: q.words, open: (!first && q === next) || goesOn(q), gist: h('b', q.now || '') }, () => inside(q)))), !wide && told(3)].filter(Boolean) });
  return {
    scene: guideScene('guide-answers', me.home), low: true, sticky: true,
    left: [() => answer({ at: 'column', words: known.length ? `Fitted to: ${known.slice(0, 2).join(', ')}` : "The guide doesn't know you yet", rest: [open > 0 && `${plural(open, 'question')} open.`, known.length ? 'Change it at any time. The guide goes along with it.' : 'It works without answers. Each one makes it fit better.'].filter(Boolean).join(' ') }),
      () => first && block({ title: first.words, level: 2, parts: [pick({ about: first.words, key: 'level', look: view.form === 'narrow' ? 'chips' : 'tiles', free: true, rows: d.levels.map((l) => ({ value: l.id, words: l.name })), value: null, onpick: save('level') })] }), () => main(press)], // how well one knows the game counts most, so it is the first thing to press
    right: wide ? [] : [questions],
    cards: wide ? [questions, () => card({ key: 'question', title: at.words, parts: [...inside(at), told(3)].filter(Boolean) })] : [],
  };
}

/** One ship out of all that fly: those one often starts with first. */
const ship = (view, me, save) => (ear) => {
  const lacks = view.missing('cargo'); const none = { coming: 'The list of ships is on its way.', never: 'The list of ships could not be loaded.' }[lacks];
  return [none, chooser({
    ear, key: 'ship', value: me.shipName ?? '', onpick: (r) => save(r.id || null), empty: (text) => none ?? `No ship is called "${text}". Try one word of it.`,
    find: async (q) => {
      const rows = (await view.call('ships', { q })).rows.filter((s) => s.flying || s.id === me.shipId); const group = (is) => rows.filter((s) => s.roles.includes('starter') === is).map((s) => ({ id: s.id, name: s.name, sign: 'ship' }));
      return [me.shipId && !q && { rows: [{ id: '', name: 'Not picked', sign: 'close' }] }, { name: 'Often a first ship', rows: group(true) }, { name: 'All other ships', rows: group(false) }].filter(Boolean);
    },
  })];
};
