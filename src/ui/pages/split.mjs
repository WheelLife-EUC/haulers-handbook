// Split the money: what came in, who came along and what each of them paid, and who sends what to whom. The sums are worked out in data/split.js; the names stay on this PC.
import { answer, block, button, buttons, card, h, howOld, kept, link, main, note, num, numberField, pick, rows, sceneFor, small, textField } from '../parts/index.mjs';
import { crowd } from './shared-split.mjs';

export const title = 'Split the money';
export const load = async (view) => ({ s: await view.call('split') });

const MOST = 12; const LARGEST = 1e12; const SHARES = 100; const CUT = 20; // percent for the ship to begin with
const FROM = { loop: () => 'Your loop, goods already taken off', run: () => 'Sold on your run so far', session: () => 'Last session', log: (k) => `Last sale, ${k.name}` };
const HOW = [{ value: 'equal', words: 'Equally' }, { value: 'shares', words: 'By shares' }, { value: 'cut', words: 'A cut for the ship' }];

export function draw(view, { s }) {
  const { came, people, holder, cut } = s; const full = people.length >= MOST; const typed = kept('new name', ''); const some = people.some((p) => p.share !== 1);
  const mode = kept('how to share', null); const how = cut ? 'cut' : mode.value === 'shares' || some ? 'shares' : 'equal';
  const put = async (patch) => { const was = await view.call('splitPut', { came, people, holder, cut, ...patch }); view.again(); return was; };
  const undo = (was) => ({ undo: async () => { await view.call('splitPut', was); view.again(); } });
  const change = (name, patch) => put({ people: people.map((p) => (p.name === name ? { ...p, ...patch } : p)) });
  const copy = async (text) => { await view.call('copy', text); view.toast('Copied. Paste it into the chat.'); };
  const drop = async (p) => { const was = await put({ people: people.filter((x) => x !== p) }); view.toast(`${p.name} is off the list.`, undo(was)); };

  const says = !people.length && came == null ? { words: 'Who gets how much?', rest: 'Say what came in and who came along. Everyone first gets back what they paid, then the rest is shared.' }
    : !s.ready ? { words: people.length < 2 ? 'Who came along?' : 'What came in?', rest: people.length < 2 ? 'Put in everyone who gets a part, you too.' : 'Type in all the money you made together.' }
      : s.rest === 0 ? { words: 'Nothing is left to share', rest: s.costs ? 'What came in just covers what you paid.' : 'Nothing came in and nobody paid anything.' }
      : s.rest < 0 ? { number: num(-s.rest), unit: 'aUEC', rest: 'lost: more was paid than came in. It is shared the same way.' } : { number: num(s.rest), unit: 'aUEC', rest: s.costs ? `left over to share, after ${num(s.costs)} you all paid` : 'to share, all together' };

  const sum = () => numberField({ words: 'Came in', key: 'came in', value: came, unit: 'aUEC', money: true, max: LARGEST, hint: 'for example 65k', onvalue: (n) => put({ came: n }) });
  const known = () => came == null && s.known.length > 0 && buttons(s.known.map((k) => ({ kind: 'small', key: `take ${k.key}`, words: `${FROM[k.key](k)}: ${num(k.sum)}`, go: () => put({ came: k.sum }) })));
  const add = async (name) => {
    const own = name.trim(); if (!own) throw new Error('Type a name first.'); if (people.some((p) => p.name.toLowerCase() === own.toLowerCase())) throw new Error(`${own} is in already.`);
    typed.value = ''; const input = field?.querySelector('input'); if (input) input.value = ''; await put({ people: [...people, { name: own, paid: 0, share: 1 }] });
  };
  let field = null; const adding = () => (field = textField({ words: 'Who came along?', key: 'new name', hint: people.length ? 'Another name' : 'Your own name first', value: typed.value, onvalue: (text) => { typed.value = text; }, button: { words: 'Add', key: 'add name', go: add } }));
  const again = () => s.names.length > 0 && !full && buttons(s.names.slice(0, MOST - people.length).map((name) => ({ kind: 'small', sign: 'plus', words: name, key: `add ${name}`, go: () => add(name) })));

  const person = (p) => ({
    id: p.name, name: p.name, line: p.name === holder ? 'Holds the money' : null, ...(s.ready && (p.due ? { number: num(p.due), unit: 'aUEC' } : { number: 'nothing' })),
    drawn: h('div.buttons', numberField({ look: 'inline', words: 'Paid', key: `paid ${p.name}`, ear: `What ${p.name} paid, in aUEC`, value: p.paid || null, hint: '0', money: true, max: LARGEST, onvalue: (n) => change(p.name, { paid: n ?? 0 }) }),
      how === 'shares' && numberField({ look: 'inline', words: 'Shares', key: `share ${p.name}`, ear: `Shares of ${p.name}`, value: p.share, min: 0.5, max: SHARES, step: 0.5, onvalue: (n) => n && change(p.name, { share: n }) })),
    button: button({ kind: 'sign', sign: 'close', ear: `Take ${p.name} off the list`, key: `remove ${p.name}`, go: () => drop(p) }),
  });
  const names = people.map((p) => ({ value: p.name, words: p.name }));
  const share = (value) => { mode.value = value; const even = people.map((p) => ({ ...p, share: 1 })); return put(value === 'cut' ? { people: even, cut: { who: holder, percent: CUT } } : { cut: null, ...(value === 'equal' && { people: even }) }); };
  const crew = () => people.length > 0 && card({ key: 'crew', title: s.ready ? 'What each one gets' : 'Who came along', line: 'Paid: goods, fuel, repairs, rent or bail, all together.', parts: [
    rows({ about: 'Who came along', key: 'crew', rows: people.map(person) }),
    people.length > 1 && pick({ about: 'How the rest is shared', key: 'how to share', value: how, rows: HOW, onpick: share }),
    cut && people.length > 1 && [h('p.quiet', 'Whose ship was it? The cut comes off before the rest is shared.'), pick({ about: 'Whose ship was it?', key: 'whose ship', value: cut.who, rows: names, onpick: (who) => put({ cut: { ...cut, who } }) }), numberField({ words: 'For the ship first', key: 'cut', value: cut.percent, unit: '%', min: 1, max: 100, whole: true, step: 5, onvalue: (percent) => percent && put({ cut: { ...cut, percent } }) })],
  ] });
  const holds = () => people.length > 1 && block({ key: 'holder', title: 'Who holds the money?', level: 3, parts: pick({ about: 'Who holds the money', key: 'holder', value: holder, rows: names, onpick: (name) => put({ holder: name }) }) });
  const pay = (p) => ({ id: `${p.from} ${p.to}`, name: `${p.from} pays ${p.to}`, number: num(p.sum), unit: 'aUEC' });
  const sends = () => s.ready && card({ key: 'sends', title: 'Who pays whom', parts: [
    rows({ about: 'Who pays whom', key: 'sends', look: 'one', rows: s.payments.map(pay), empty: 'Nobody owes anything: all are even.' }),
    s.payments.length > 0 && h('p.quiet', 'The game adds a small service fee when you send money. It is not counted here.'),
  ], link: s.payments.length > 0 && { words: 'How to send money', sign: 'help', go: ['help', { tab: 'answer', id: 'send-money' }] } });

  const finish = async () => { await view.call('addSplit'); mode.value = null; view.again(); view.toast('Done. It stands under "Split before".'); };
  const clear = async () => { const was = await put({ came: null, people: [], holder: null, cut: null }); mode.value = null; view.toast('Everything is empty again.', undo(was)); };
  const before = () => s.done.length > 0 && card({ key: 'before', title: 'Split before', parts: rows({ about: 'Split before', key: 'before', first: 3, rows: s.done.map((x) => ({ id: x.id, name: crowd(x.people), line: howOld(x.at, 'ago'), number: num(x.came), unit: 'aUEC', go: (e) => whole(x, e.currentTarget) })) }) });
  /** One that is finished: its text, and what else to do with it. */
  const whole = (x, at) => { const box = small({ at, title: crowd(x.people), content: () => [h('p', x.text), buttons([
    { words: 'Copy it', kind: 'small', sign: 'copy', key: 'copy old', go: () => { box.close(); return copy(x.text); } },
    { words: 'The same people again', kind: 'small', key: 'same people', go: async () => { box.close(); const was = await view.call('splitAgain', x.id); view.again(); view.toast('The same people stand there again.', undo(was)); } },
    { words: 'Delete', kind: 'small', key: 'delete split', go: async () => { box.close(); const line = await view.call('splitDrop', x.id); view.again(); view.toast('Deleted.', { undo: async () => { await view.call('splitBack', line); view.again(); } }); } },
  ])] }); };

  return {
    scene: sceneFor({ page: 'progress-you' }), about: { about: 'splitting the money', title: 'How it is counted', lines: ['Everyone first gets back what they paid. What is left over is shared, and a loss is shared the same way.', 'All sums are whole aUEC. What the rounding leaves goes to the one who holds the money.', 'The names stay on this PC. Nothing is sent: you copy the text yourself.'] },
    left: [
      () => answer({ at: 'column', ...says }), () => s.ready && main({ words: 'Copy it for the chat', sign: 'copy', key: 'copy', go: () => copy(s.text) }),
      sum, known, () => !full && adding(), () => full && note({ sign: 'people', key: 'full', words: `More than ${num(MOST)} people do not fit.` }), again, holds,
      () => (came != null || people.length > 0) && buttons([s.ready && { words: 'It is paid', kind: 'small', sign: 'check', key: 'finish', go: finish }, { words: 'Start over', kind: 'small', key: 'clear', go: clear }].filter(Boolean)),
    ],
    cards: [sends, crew, before],
  };
}
