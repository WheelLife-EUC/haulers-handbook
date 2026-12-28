// Share prices with UEX: how one gets the two codes there, the field for each, whether they work, the switch that sends by itself, and what goes out. A code is given to the service at once and stands nowhere afterwards.
import { answer, button, buttons, card, fold, howOld, kept, link, main, steps, sure, textField, texts, toggle } from '../parts/index.mjs';
import { ask, asker, beside, same, tell } from './shared-settings.mjs';

export { find } from './shared-settings.mjs';
export const title = 'Share prices with UEX';
export const load = async (view) => { const [d, { share, visits, auto }] = await Promise.all([ask(view), view.call('seen')]); return { ...d, share, seen: visits.length, auto: auto.on }; };
export const live = same;

const SITE = 'https://uexcorp.space/'; const JOIN = `${SITE}data/signup`; const KEY = `${SITE}account/home/tab/account_main#panel-secret-key`; const APPS = `${SITE}api/apps`; const FORGET = 'Forget my codes'; const NEW = 'Paste a new key'; const OTHER = 'Paste a new token';
const HAPPENS = [
  { bold: 'What goes out.', words: 'The cargo or gear with its price and time, the stock of cargo, the version of the game, the shop you picked, and the picture of the kiosk or shop unless you leave it out. When you press "Send to UEX", or by itself if you turn that on.' },
  { bold: 'What never does.', words: 'What the game tells the helper, such as the place you are in. That is why you pick the shop yourself.' },
  { bold: 'Who sees it.', words: 'Everybody who uses UEX. Your reports stand under your name there, and UEX may use your pictures.' },
  { bold: 'What UEX asks of you.', words: 'Send only what you saw, in the shop you name. Odd reports are declined, and somebody who sends many is locked out. Never send prices of a test server (PTU): the helper can\'t tell it from the real game.' },
  { bold: 'The picture.', words: 'UEX wants one in your first 90 days. The helper keeps one for each kiosk or shop until you send its prices, for a day at most, and none while no key is saved.' },
  { bold: 'How your two codes are kept.', words: 'Locked with your Windows account. They are never shown again and go to UEX alone.' },
];

export function draw(view, d) {
  const { share } = d; const { who } = share; const typed = kept('half typed key', ''); const wrong = kept('what was wrong with the key', null); const again = kept('another code', null); const asks = kept('forget the key', false); const back = kept('back to key', null); const checks = kept('checking', false);
  const open = (thing, on) => () => { thing.value = on; typed.value = ''; wrong.value = null; view.redraw(); };
  const KINDS = { key: { name: 'Your secret key', save: 'Save the key', call: 'setShareKey' }, app: { name: 'Your access token', save: 'Save the token', call: 'setShareToken' } }; const kind = KINDS[again.value ?? (share.set ? 'app' : 'key')];
  let box = null; const field = (more = { words: kind.name }) => { box = textField({ ...more, key: `uex ${kind.call}`, secret: true, value: typed.value, wrong: wrong.value, onvalue: (text) => { typed.value = text; }, onenter: () => save() }); return box; };
  async function save() {
    const input = box.querySelector('input'); const text = input.value; input.value = ''; typed.value = ''; wrong.value = null;
    try { await view.call(kind.call, text); again.value = null; } catch (err) { wrong.value = err.message; view.redraw(); return; }
    await check();
  }
  async function check() { if (checks.value) return; checks.value = true; view.again(); try { await view.call('checkShare'); } finally { checks.value = false; view.again(); } }
  const forget = async () => { asks.value = false; back.value = FORGET; await view.call('forgetShare'); view.again(); tell(view, 'share', 'Your codes are forgotten. Your prices stay here.'); };
  const paste = { title: 'Paste it here with [Ctrl] + [V].', lines: !again.value && view.form === 'narrow' ? [field({ ear: kind.name, button: { words: kind.save, sign: 'key', go: () => save(), bright: true } })] : [field(), again.value ? buttons([{ words: kind.save, sign: 'key', go: save }, { words: 'Never mind', go: open(again, null) }]) : main({ words: kind.save, sign: 'key', go: save })] };
  const how = () => card({ parts: [steps({ about: 'How to get a key', rows: [
    { title: 'Make an account on UEX, the price site.', line: 'You have to be 18 or older.', lines: [link({ words: 'Sign up at UEX', out: true, key: 'join uex', go: JOIN })] },
    { title: 'Ask there to become a reporter.', line: 'They call it "datarunner". If you find no way to ask, link your Discord on that site and ask in theirs.' },
    { title: 'Copy your secret key from your own page there.', lines: [link({ words: 'Open your key at UEX', out: true, key: 'key at uex', go: KEY })] }, paste] })] });
  const second = () => card({ parts: [steps({ about: 'How to get the access token', rows: [
    { title: 'Open "My Apps" on UEX and make an app.', line: 'Give it a name you like. It is only there so that UEX gives you the code.', lines: [link({ words: 'Open My Apps at UEX', out: true, key: 'apps at uex', go: APPS })] },
    { title: 'Copy its access token.', line: 'All of it. The name or number of the app is not it, nor is your secret key.' }, paste] })] });
  const [words, ...lines] = share.set && !share.app ? ['UEX wants a second code', 'Your key is saved. To take prices, UEX also wants an access token. You get it there for free.'] : !share.set ? ['Send the prices you see to UEX', 'All prices here come from players who do that. You set it up once, with two codes from UEX.'] : who ? [who.words, who.line, `Asked ${howOld(who.at, 'ago')}${who.name ? `, for ${who.name}` : ''}.`] : ['Both codes are saved', 'Check them, so you know whether UEX takes your prices.'];
  return {
    ...beside(view, d, 'share'), fill: true,
    right: [
      () => answer({ at: 'scene', level: 1, words, lines: [...lines, share.set && !share.kept && 'Windows could not lock a code, so the helper forgets it when it closes.'].filter(Boolean) }),
      () => share.set && share.app && who?.state !== 'token' && (who?.state === 'yes' ? main({ words: 'Prices you saw', sign: 'coin', go: ['sell', { tab: 'seen' }] }) : main({ words: checks.value ? 'Asking UEX…' : 'Check my codes', sign: 'check', busy: checks.value ? {} : null, go: check })),
    ],
    cards: [
      !share.set && how, share.set && (!share.app || who?.state === 'token') && !again.value && second, share.set && again.value && (() => card({ parts: [steps({ about: again.value === 'key' ? 'A new key' : 'A new token', rows: [paste] })] })),
      share.set && share.app && who?.state !== 'token' && (() => card({ parts: [toggle({ words: 'Send prices once I named the shop', on: d.auto, onturn: async (autoSend) => { await view.call('setSettings', { autoSend }); view.again(); } }),
        texts([{ words: d.auto ? 'Name the shop under "Prices you saw". 20 seconds later its prices and the picture go to UEX, unless you stop them. If the helper reads the shop off the screen, or more prices there later, it tells you over the game first. A price far from all others waits for your press.' : 'Then you need no press: the prices and the picture go to UEX 20 seconds after you named the shop.' }, { words: 'Leave it off on a test server (PTU).' }])] })),
      share.set && (() => (asks.value ? sure({ words: 'Forget your codes? The helper then sends nothing until you paste them again.', yes: FORGET, go: forget, close: () => { back.value = FORGET; open(asks, false)(); } })
        : buttons([who?.state === 'yes' && { words: 'Check my codes', go: check }, who?.to === 'page' && link({ words: 'Open UEX', out: true, go: SITE }), !again.value && { words: NEW, go: open(again, 'key') }, !again.value && share.app && who?.state !== 'token' && { words: OTHER, go: open(again, 'app') }, asker(back, FORGET, button({ words: FORGET, go: open(asks, true) }))].filter(Boolean)))),
      () => fold({ words: 'What goes out, and who sees it' }, () => texts(HAPPENS, { kind: 'long' })),
    ],
  };
}
