// The cargo in the player's ship: one line or one question on Home, and the block under Where I left things. The helper works it out from the money, so everything can be put right by hand.
import { age, amount, card, chooser, fields, howOld, link, note, num, numberField, rows, short, h } from '../parts/index.mjs';
import { MOST } from './shared-sell-thing.mjs';

const said = (r) => amount({ kind: 'commodity', amount: r.scu, name: r.name }, 'row');
const about = (n) => num(n >= 10000 ? Math.round(n / 1000) * 1000 : n); // the prices are reports, so it is no more exact than that
const toSell = (list) => ['sell', { tab: 'have', have: list.map((r) => `${r.id}:${r.scu}`).join() }];
const LEFT = ['sell', { tab: 'left' }];

/** Presses go through here: the page is drawn anew, and a note says what happened, with "Undo". */
async function press(view, words, ...call) { await view.call(...call); view.again(); view.toast(words, { undo: async () => { await view.call('undoCargo'); view.again(); } }); }

/** What the money left open, once and only here. */
export function cargoAsk(view, { ask: q } = {}) {
  if (!q) return null;
  const at = q.from ? ` ${/^(?:Hurston|Crusader|ArcCorp|microTech)$/.test(q.from.place) ? 'on' : 'at'} ${q.from.short}` : ''; const answer = (what, words) => () => press(view, words, 'setCargoAnswer', what);
  const goods = q.goods.map((g) => ({ words: said(g), key: `cargo ${g.id}`, go: answer(g.id, q.kind === 'sold' ? `${said(g)} is out of your ship.` : `${said(g)} is written down, worked out from what you paid.`) }));
  const all = q.goods.length > 1 ? { words: 'All of it', key: 'cargo all', go: answer(true, 'All of it is out of your ship.') } : null; const not = (words, says) => ({ words, key: 'cargo not', go: answer(null, says) });
  const [words, list] = {
    bought: () => [`You paid ${num(q.sum)} aUEC${at}. What did you buy?`, [...goods.slice(0, 2), not('Something else', 'Nothing was written down.')]],
    sold: () => [`You got ${num(q.sum)} aUEC${at}. Did you sell your cargo?`, [...(goods.length > 1 ? [goods[0], all] : goods), not('Something else', 'Your cargo stays written down.')]],
    gone: () => [`You died in your ${q.ship?.name ?? 'ship'}. Is your cargo gone?`, [{ words: 'Yes, it is gone', key: 'cargo gone', go: answer(true, 'Your cargo is off the list.') }, not('No, I still have it', 'Your cargo stays written down.')]],
  }[q.kind]();
  return note({ sign: 'question', tone: 'ask', key: 'cargo ask', words, line: howOld(q.at, 'ago'), buttons: list });
}
/** A tracked job is gone and money came, but not what the job is known to pay: was that it? */
export function jobAsk(view, q) {
  if (!q) return null; const answer = (yes, says) => async () => { await view.call('setJobAnswer', yes); view.again(); view.toast(says, yes ? { undo: async () => { await view.call('setDid', q.id, false); view.again(); } } : {}); };
  return note({ sign: 'question', tone: 'ask', key: 'job ask', words: `You got ${num(q.sum)} aUEC. Did you finish "${q.title}"?`, line: howOld(q.at, 'ago'), buttons: [{ words: 'Yes, tick it', key: 'job done', go: answer(true, 'The job is ticked.') }, { words: 'No', key: 'job not done', go: answer(false, 'It stays open.') }] });
}
/** One line for Home. */
export function cargoLine(view, { rows: all = [], scu = 0, best = null } = {}) {
  const mine = all.filter((r) => r.mine); if (!mine.length) return null;
  const words = `You carry ${mine.length > 1 ? `${num(scu)} SCU of cargo` : said(mine[0])}.`;
  return note({ sign: 'crate', key: 'cargo', words, line: best ? [`Best place to sell: ${best.short}, about ${about(best.pay)} aUEC, `, age(best.updatedAt)] : 'No shop is known that takes it now.', buttons: [{ words: 'Show me', key: 'show cargo', go: best ? toSell(mine) : LEFT }] });
}

/** Writes down cargo that the helper did not see. `form` holds what is typed. */
export function cargoForm(view, form, typed) {
  const f = form.value; const close = () => { form.value = null; typed.value = 'write cargo'; view.redraw(); };
  const wrong = (name) => (f.wrong?.[0] === name ? f.wrong[1] : null);
  const things = async (text) => { if (text) Object.assign(f, { what: text, id: null }); return [{ rows: (text ? await view.call('search', text, { limit: 8 }) : []).filter((r) => r.kind === 'commodity').map((r) => ({ id: r.id, name: r.name, line: r.what, sign: 'crate' })) }]; };
  const send = async () => {
    try { await view.call('addCargo', f.id ?? f.what, f.scu); } catch (err) { f.wrong = [/^(?:What|No cargo)/.test(err.message) ? 'what' : 'scu', err.message]; view.redraw(); return; }
    form.value = null; view.redraw(); view.again(); view.toast(`${said({ scu: f.scu, name: f.what })} is written down.`, { undo: async () => { await view.call('undoCargo'); view.again(); } });
  };
  return fields({ key: 'write cargo down', rows: [
    chooser({ words: 'Cargo', key: 'cargo what', wrong: wrong('what'), value: f.what, hint: 'Type its name', find: things, onpick: (r) => { Object.assign(f, { id: r.id, what: r.name, wrong: null }); view.redraw(); } }),
    numberField({ words: 'How much', above: true, key: 'cargo scu', value: f.scu, min: 1, max: MOST, unit: 'SCU', onvalue: (n) => { f.scu = n; f.wrong = null; } }), wrong('scu') && note({ sign: 'warn', tone: 'care', key: 'wrong scu', words: wrong('scu') }),
  ], yes: 'Write it down', onsend: send, onclose: close });
}
/** What lies in the ship, above what lies elsewhere. */
export function cargoCard(view, { rows: all, ship }) {
  const put = async (r, n) => { if (n === 0) return off(r); if (n == null || n === r.scu) return; await press(view, `Now it is ${said({ ...r, scu: n })}.`, 'setCargo', r.key, n); };
  const off = (r) => press(view, `${said(r)} is off the list.`, 'removeCargo', r.key);
  const how = (r) => [r.cost ? `${num(r.cost)} paid` : null, `${r.by === 'you' ? 'written down' : 'loaded'} ${howOld(r.at, 'ago')}`, r.from && `from ${short(r.from)}`, !r.mine && r.ship && `in your ${r.ship.name}`].filter(Boolean).join(', ');
  const row = (r) => ({ id: r.key, picture: 'crate', name: r.name, drawn: numberField({ look: 'inline', key: `cargo ${r.key}`, ear: `How much ${r.name} in your ship`, value: r.scu, min: 0, max: MOST, unit: 'SCU', onvalue: (n) => put(r, n) }),
    line: [how(r), link({ words: ['Where to sell it', h('span.unseen', `, ${r.name}`)], sign: null, key: `sell cargo ${r.key}`, go: toSell([r]) })], button: { words: 'Gone', ear: `Gone, ${r.name} in your ship`, go: () => off(r) } });
  return card({ key: 'in your ship', title: 'In your ship', line: all.some((r) => r.by !== 'you') ? 'Worked out from what you paid. Put it right if it is off.' : ship?.name ?? null, side: rows({ about: 'What lies in your ship', key: 'in your ship', look: 'tall', rows: all.map(row) }) });
}
/** The search at the top finds it too. */
export const cargoFind = (words, { rows: all }) => all.filter((r) => words.every((w) => `${r.name} my ship cargo`.toLowerCase().includes(w))).map((r) => ({ name: r.name, sign: 'crate', line: 'in your ship', address: LEFT }));
export const newCargo = () => ({ id: null, what: '', scu: 1, wrong: null });
export { said as cargoSaid, toSell as cargoToSell };
