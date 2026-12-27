// Connect to the game: how the line is, in one large line, with the button that repairs it; what the game says now; the switches; and what happens with all of it. What is pasted into the field is given to the service at once and stands nowhere afterwards.
import { answer, button, buttons, card, fold, h, info, kept, main, num, picture, short, steps, sure, textField, texts, toggle } from '../parts/index.mjs';
import { ask, asker, beside, forgetKey, lineOf, same } from './shared-settings.mjs';

export { find } from './shared-settings.mjs';
export const title = 'Connect to the game';

/** What the page shows of the news: as proof, and to see what is read. */
const told = ({ now }) => now && { money: now.money, to: now.trip?.to ?? null, ship: now.ship?.name ?? null, job: now.job?.title ?? null };
export const load = async (view) => { const [d, game] = await Promise.all([ask(view), view.call('game')]); return { ...d, now: told(game) }; };
export const live = (game, view, d) => same(game, view, d) && JSON.stringify(told(game)) === JSON.stringify(d.now);

const NEW = 'Paste a new passphrase'; const FORGET = 'Forget the passphrase';
const OPTIONS = 'In the game open Options, then "Comms, FOIP, VR & Head Tracking", and go to its very end.';
const HAPPENS = (kept) => [
  { bold: 'What it reads.', words: 'Your money, your CrimeStat and the law you are under, the place you are in or on your way to, the ship you are in with its fuel, whether you fly it, sit, walk or float, the job you track, hunger and thirst, and when you take off, land, are knocked out or die. It leaves out your name and everything about other players.' },
  { bold: 'What it keeps.', words: "Money with the time, CrimeStat with the law it counts under, your ship and the guide steps that ticked themselves off go into the helper's own notes on this PC. So does what your last 30 sessions brought: how long you played, what you spent, and what your runs and each kind of job paid, with the company it was for, and the cargo in your ship, worked out from what you paid and sold, and your trade log. So does what it read in your storage at each place. The place you were last and the shops where you saw prices stay, too. The rest is forgotten when the helper closes." },
  { bold: 'Who gets it.', words: 'Nobody. It stays on this PC. Only when you open the page of a ship or a job yourself, or press "Look it up", is the wiki asked about that one thing.' },
  { bold: 'How to delete it.', words: 'Forget the passphrase here, then press Delete beside "What the game told". Guide steps stay ticked off.', link: { words: 'What is saved', go: ['settings', { tab: 'saved' }] } },
  { bold: 'How to get a new one.', words: 'Click "Regenerate" beside "New Game Telemetry Passphrase", then click "Game Telemetry Passphrase" to copy the new one, and paste it here. The old one stops working, so other programs that listen to your game need the new one too.' },
  { bold: 'On a test server.', words: 'The helper can\'t tell a test server (PTU) from the real game and would write its money down as yours. Switch "Listen to the game" off while you play there.' },
  { bold: 'Why "Local Only" matters.', words: 'Anything else would show the passphrase and your data to everybody on your network.' },
  kept && { bold: 'How the passphrase is kept.', words: 'Locked with your Windows account. The helper never shows it again.' },
].filter(Boolean);

export function draw(view, d) {
  const { game, now } = d; const s = view.settings; const line = lineOf(game); const { is } = line; const needs = ['never', 'key', 'wrong', 'unset'].includes(is);
  const again = kept('paste a new one', false); const all = kept('all four steps', false); const asks = kept('forget it', false); const typed = kept('half typed', ''); const wrong = kept('what was wrong', null); const cursor = kept('cursor', false); const back = kept('back to', null);
  const forgets = () => { typed.value = ''; wrong.value = null; };
  const open = (thing, on, into = false) => () => { thing.value = on; cursor.value = into; view.redraw(); };
  const opener = (words, thing, into) => asker(back, words, button({ words, go: () => { back.value = null; open(thing, true, into)(); } })); const shut = (words, thing) => () => { forgets(); back.value = words; open(thing, false)(); };

  // The four steps, or only the last two for somebody who has been through them. The field is empty again after every try.
  let box = null; let sent = false; const field = (more = { words: 'Passphrase' }) => { box = textField({ ...more, key: 'passphrase', secret: true, value: typed.value, wrong: wrong.value, onvalue: (text) => { typed.value = text; }, onenter: () => connect() }); if (!needs) box.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); shut(NEW, again)(); }); if (cursor.value) queueMicrotask(() => { cursor.value = false; box.querySelector('input').focus(); }); return box; };
  async function connect() {
    const input = box.querySelector('input'); const text = input.value; if (!text && sent) return; input.value = ''; forgets(); sent = true; // Enter held down goes off again, with the field empty by then
    try { await view.call('gameKey', text); again.value = false; await view.call('setSettings', { game: true, gameAsked: true }); } catch (err) { wrong.value = err.message; }
    view.redraw();
  }
  const four = [
    { title: OPTIONS },
    is === 'unset' ? { title: 'Set "Game Telemetry" to No and back to Yes. That makes a passphrase.' } : { title: 'Set "Game Telemetry" to Yes and keep "Local Services Access" on Local Only.', line: view.form === 'narrow' ? null : 'Leave "Game Telemetry Actions" and "Game Telemetry Debug Info" as they are.' },
    { title: 'Click "Game Telemetry Passphrase". That copies it.' },
    { title: 'Paste it here with [Ctrl] + [V].', lines: () => (needs && view.form === 'narrow' ? [field({ ear: 'Passphrase', button: { words: 'Connect', sign: 'plug', go: () => connect(), bright: true } })] // beside the field, so that a small window has all four steps in view
      : [field(), needs ? main({ words: 'Connect', sign: 'plug', go: connect }) : buttons([{ words: 'Connect', sign: 'plug', go: connect }, { words: 'Never mind', go: shut(NEW, again) }])]) },
  ];
  const how = () => { const from = is === 'never' || is === 'unset' || all.value ? 0 : 2; return card({ parts: [steps({ about: 'How to connect', start: from + 1, rows: four.slice(from).map((r) => ({ ...r, lines: r.lines?.() })) }), from > 0 && buttons([{ kind: 'small', words: 'Show the first two steps', go: open(all, true, true) }])] }); };

  const forget = () => { asks.value = false; return forgetKey(view); };
  // CrimeStat and place in the words of the line above every page: two answers to one question would be one too many.
  const { crime, place } = view.me;
  const says = () => card({ title: 'The game says now', size: 'm', number: now.money == null ? null : num(now.money), unit: now.money == null ? null : 'aUEC', facts: [
    crime != null && { sign: 'star', words: crime ? `CrimeStat ${crime}` : 'No CrimeStat' },
    now.to ? { sign: 'route', words: `on your way to ${short(now.to)}` } : place && { sign: 'pin', words: `${place.near ? 'Near ' : ''}${place.short}` }, now.ship && { sign: 'ship', words: now.ship }].filter(Boolean),
  side: picture({ name: 'cockpit', dim: true, plate: now.job && { number: now.job, words: 'the job you track' } }) });
  const turn = (name) => (on) => view.call('setSettings', { [name]: on });
  const switches = () => card({ title: 'What it may do', parts: [
    toggle({ words: 'Listen to the game', on: game.on, state: line.turned.length > 3 && line.turned, line: 'Switch it off while you play on a test server (PTU), or its money is written down as yours.', onturn: turn('game') }),
    toggle({ words: 'Open the page of a job when I start to track it', on: s.gameJob, onturn: turn('gameJob') }),
    toggle({ words: 'Tell me over the game when the job I track is about to run out', on: s.gameNotes, onturn: turn('gameNotes') }),
    toggle({ words: 'Keep track of the cargo in my ship', on: s.cargoLog, line: 'Worked out from what you pay and get where cargo is traded.', onturn: turn('cargoLog') })] });

  const first = is === 'never' ? (view.form === 'narrow' ? null : 'You do it once. Money, place, ship and job then fill in by themselves.') : // in a small window the field and its button have to be in view
    is === 'off' ? 'Money, place and job stay as they were last.' : is === 'unset' ? null : is === 'calling' ? 'It takes a few seconds.' : line.line;
  const cure = { off: { words: 'Listen to the game', sign: 'plug', go: () => view.call('setSettings', { game: true }) }, away: { words: 'Try again', sign: 'again', go: () => view.call('gameRetry') } }; cure.asleep = cure.odd = cure.away;
  return {
    ...beside(view, d, 'game'), fill: true, // the steps need the whole width, and the picture beside the news its half
    right: [
      () => answer({ at: 'scene', level: 1, words: line.words, lines: [first, ['away', 'asleep'].includes(is) && `${OPTIONS} "Game Telemetry" has to be on Yes there.`, game.key && !game.kept && 'Windows could not lock the passphrase, so the helper forgets it when it closes. Paste it again next time.'] }),
      () => cure[is] && main(cure[is]),
    ],
    cards: [
      (needs || again.value) && how,
      now && says,
      is !== 'never' && switches,
      game.key && (() => (asks.value ? sure({ words: 'Forget it? The helper then stops listening until you paste one again.', yes: 'Forget it', go: forget, close: shut(FORGET, asks) }) : buttons([!needs && !again.value && opener(NEW, again, true), opener(FORGET, asks)].filter(Boolean)))),
      () => h('p.quiet', 'It only listens and never sends anything into the game. ', info({ about: 'the port', title: "Changed the port in the game's options?", lines: ['Close the helper and put the same number as gamePort into data/settings.json.'] })),
      () => fold({ words: 'What happens with it' }, () => texts(HAPPENS(game.kept), { kind: 'long' })), // last, so that it opens downwards and moves nothing
    ],
  };
}
