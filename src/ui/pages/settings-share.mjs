// Share prices with UEX: how one gets a key there, the field for it, whether it works, and what goes out with it. The key is given to the service at once and stands nowhere afterwards.
import { answer, button, buttons, card, fold, howOld, kept, link, main, steps, sure, textField, texts } from '../parts/index.mjs';
import { ask, asker, beside, same, tell } from './shared-settings.mjs';

export { find } from './shared-settings.mjs';
export const title = 'Share prices with UEX';
export const load = async (view) => { const [d, { share, visits }] = await Promise.all([ask(view), view.call('seen')]); return { ...d, share, seen: visits.length }; };
export const live = same;

const SITE = 'https://uexcorp.space/'; const JOIN = `${SITE}data/signup`; const KEY = `${SITE}account/home/tab/account_main#panel-secret-key`; const FORGET = 'Forget it'; const NEW = 'Paste a new key';
const HAPPENS = [
  { bold: 'What goes out.', words: 'The cargo or gear with its price and time, the stock of cargo, the version of the game, the shop you picked, and the picture of the kiosk or shop unless you leave it out. Only when you press "Send to UEX".' },
  { bold: 'What never does.', words: 'What the game tells the helper, such as the place you are in. That is why you pick the shop yourself.' },
  { bold: 'Who sees it.', words: 'Everybody who uses UEX. Your reports stand under your name there, and UEX may use your pictures.' },
  { bold: 'What UEX asks of you.', words: 'Send only what you saw, in the shop you name. Odd reports are declined, and somebody who sends many is locked out. Never send prices of a test server (PTU): the helper can\'t tell it from the real game.' },
  { bold: 'The picture.', words: 'UEX wants one in your first 90 days. The helper keeps one for each kiosk or shop until you send its prices, for a day at most, and none while no key is saved.' },
  { bold: 'How the key is kept.', words: 'Locked with your Windows account. It is never shown again and goes to UEX alone.' },
];

export function draw(view, d) {
  const { share } = d; const { who } = share; const typed = kept('half typed key', ''); const wrong = kept('what was wrong with the key', null); const again = kept('another key', false); const asks = kept('forget the key', false); const back = kept('back to key', null); const checks = kept('checking', false);
  const open = (thing, on) => () => { thing.value = on; typed.value = ''; wrong.value = null; view.redraw(); };
  let box = null; const field = (more = { words: 'Your secret key' }) => { box = textField({ ...more, key: 'uex key', secret: true, value: typed.value, wrong: wrong.value, onvalue: (text) => { typed.value = text; }, onenter: () => save() }); return box; };
  async function save() {
    const input = box.querySelector('input'); const text = input.value; input.value = ''; typed.value = ''; wrong.value = null;
    try { await view.call('setShareKey', text); again.value = false; } catch (err) { wrong.value = err.message; view.redraw(); return; }
    await check();
  }
  async function check() { if (checks.value) return; checks.value = true; view.again(); try { await view.call('checkShare'); } finally { checks.value = false; view.again(); } }
  const forget = async () => { asks.value = false; back.value = FORGET; await view.call('forgetShare'); view.again(); tell(view, 'share', 'The key is forgotten. Your prices stay here.'); };
  const paste = { title: 'Paste it here with [Ctrl] + [V].', lines: !share.set && view.form === 'narrow' ? [field({ ear: 'Your secret key', button: { words: 'Save the key', sign: 'key', go: () => save(), bright: true } })] : [field(), share.set ? buttons([{ words: 'Save the key', sign: 'key', go: save }, { words: 'Never mind', go: open(again, false) }]) : main({ words: 'Save the key', sign: 'key', go: save })] };
  const how = () => card({ parts: [steps({ about: 'How to get a key', rows: [
    { title: 'Make an account on UEX, the price site.', line: 'You have to be 18 or older.', lines: [link({ words: 'Sign up at UEX', out: true, key: 'join uex', go: JOIN })] },
    { title: 'Ask there to become a reporter.', line: 'They call it "datarunner". If you find no way to ask, link your Discord on that site and ask in theirs.' },
    { title: 'Copy your secret key from your own page there.', lines: [link({ words: 'Open your key at UEX', out: true, key: 'key at uex', go: KEY })] }, paste] })] });
  const [words, ...lines] = !share.set ? ['Send the prices you see to UEX', 'All prices here come from players who do that. You set it up once, and then it takes one press.'] : who ? [who.words, who.line, `Asked ${howOld(who.at, 'ago')}${who.name ? `, for ${who.name}` : ''}.`] : ['Your key is saved', 'Check it, so you know whether UEX takes your prices.'];
  return {
    ...beside(view, d, 'share'), fill: true,
    right: [
      () => answer({ at: 'scene', level: 1, words, lines: [...lines, share.set && !share.kept && 'Windows could not lock the key, so the helper forgets it when it closes.'].filter(Boolean) }),
      () => share.set && (who?.state === 'yes' ? main({ words: 'Prices you saw', sign: 'coin', go: ['sell', { tab: 'seen' }] }) : main({ words: checks.value ? 'Asking UEX…' : 'Check my key', sign: 'check', busy: checks.value ? {} : null, go: check })),
    ],
    cards: [
      !share.set && how, share.set && again.value && (() => card({ parts: [steps({ about: 'A new key', rows: [paste] })] })),
      share.set && (() => (asks.value ? sure({ words: 'Forget the key? The helper then sends nothing until you paste one again.', yes: FORGET, go: forget, close: () => { back.value = FORGET; open(asks, false)(); } })
        : buttons([who?.state === 'yes' && { words: 'Check my key', go: check }, who?.to === 'page' && link({ words: 'Open UEX', out: true, go: SITE }), !again.value && { words: NEW, go: open(again, true) }, asker(back, FORGET, button({ words: FORGET, go: open(asks, true) }))].filter(Boolean)))),
      () => fold({ words: 'What goes out, and who sees it' }, () => texts(HAPPENS, { kind: 'long' })),
    ],
  };
}
