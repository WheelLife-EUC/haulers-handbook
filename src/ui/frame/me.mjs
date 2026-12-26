// The line about the player: where, how much money, which ship, wanted or not. Four buttons, each opens its small window (ask.mjs). Draws what known.mjs gives it and keeps nothing. Owner: builder "frame".
import { h, heard, press, wide } from '../parts/base.mjs';
import { howOld, now, num, span } from '../parts/say.mjs';
import { sign } from '../parts/signs.mjs';

/**
 * me({ place: { short: 'Area 18', near, to or away: true (on the way, nobody knows where to), arrives, at, hint }, money: { sum, at, hint }, ship: { name, scu, free, asks: nobody has said its module, at, hint } or { none: true } or { waits: true }, crime: { level: 0 to 5, at, hint } or the number, open(fact, el) }).
 * What is null is asked for in its place: "Where are you?", "Your money?", "Pick your ship", "CrimeStat not known"; none: they said they have no ship yet. waits: they have one, but its name is not there yet, so nothing stands there.
 * at: when the game said it, for what it no longer says: "Area 18, 10 h ago", or once at the end when all of it is equally old: "from 10 h ago". hint: where it comes from.
 */
export function me({ place = null, money = null, ship: own = null, crime = null, open }) {
  const ship = own?.none || own?.waits ? null : own; const wanted = typeof crime === 'number' ? { level: crime } : crime; const left = place?.arrives == null ? 0 : place.arrives - now();
  const all = [place, money, ship, wanted].filter(Boolean); const ages = new Set(all.map((x) => (x.at == null ? null : howOld(x.at, 'ago')))); const [one] = ages; const together = all.length > 1 && ages.size === 1 ? one : null;
  const name = (text) => h('span.name-of', { 'data-whole': text }, text);
  /** words: what is always said. more: what goes when there is no room for it, the hint says it then. */
  const item = (fact, what, { sign: mark = null, words, more = null, asks = false, tone = null }) => { const age = !together && what?.at != null ? h('small.quiet', `, ${howOld(what.at, 'ago')}`) : null; const hint = what?.hint ?? null;
    return press('.fact', { go: (e) => open(fact, e.currentTarget), key: `me ${fact}`, class: [tone, asks && 'asks'].filter(Boolean).join(' '), hint, 'data-short': hint, 'data-long': [heard([words, more]).replace(' ,', ','), hint].filter(Boolean).join('. '), 'aria-haspopup': 'dialog' }, mark && sign(mark), h('span', words, more && h('span.less', more), age)); };
  return paired(h('div.me', { role: 'group', ear: 'About you' },
    h('span.pair',
      item('place', place, !place ? { sign: 'pin', words: 'Where are you?', asks: true } : place.to || place.away ? { sign: 'pin', words: place.to ? ['To ', name(place.to)] : 'On the way', more: left > 0 ? `, ${span(left)}` : null } : { sign: 'pin', words: [place.near && 'Near ', name(place.short)] }),
      item('money', money, money ? { words: [h('b', num(money.sum)), ' ', h('span.of-money', 'aUEC')] } : { words: 'Your money?', asks: true })),
    h('span.pair',
      !own?.waits && item('ship', ship, ship ? { sign: 'ship', words: name(ship.name), asks: ship.asks, more: ship.asks ? ', which module?' : ship.free != null ? `, ${num(ship.free)} SCU free` : ship.scu ? `, ${num(ship.scu)} SCU` : ship.scu === 0 ? ', no cargo space' : ', cargo space not known' } : own ? { words: 'Pick your ship', tone: 'none' } : { sign: 'ship', words: 'Pick your ship', asks: true }),
      item('crime', wanted, wanted == null ? { sign: 'question', words: 'CrimeStat not known', asks: true } : wanted.level ? { sign: 'warn', words: `CrimeStat ${wanted.level}`, tone: 'care' } : { sign: 'check', words: 'No CrimeStat', tone: 'good' })),
    together && h('small.since.quiet', together === 'just now' ? together : `from ${together}`)));
}
/** One row where all fit beside the flag, else two rows of two, then without what the hint can say, at last with shorter names. */
function paired(el) {
  let was = null; const names = [...el.querySelectorAll('.name-of')]; const facts = [...el.querySelectorAll('.fact')]; const parts = [...facts, ...el.querySelectorAll('.since')];
  const shorter = ({ dataset: { whole } }, room) => { let text = whole; while (text.includes(' ') && wide(`${text}\u2026`, 16) > room) text = text.slice(0, text.lastIndexOf(' ')); return text === whole ? whole : `${text}\u2026`; };
  const eye = new ResizeObserver(() => {
    const room = el.clientWidth - parseFloat(getComputedStyle(el).paddingRight); if (room <= 0 || room === was) return; was = room; eye.unobserve(el); // its own new height is no news
    for (const look of ['', 'two', 'two brief', 'two brief cut']) {
      el.className = `me ${look}`; for (const x of names) x.textContent = look.endsWith('cut') ? shorter(x, room / 2 - 40) : x.dataset.whole;
      const end = el.getBoundingClientRect().left + room + 1; if (parts.every((x) => x.getBoundingClientRect().right <= end)) break;
    }
    el.style.setProperty('--end', `${Math.ceil(Math.max(...parts.map((x) => x.getBoundingClientRect().right)) - el.getBoundingClientRect().left)}px`); // the ground under them ends there too
    for (const x of facts) { const hint = el.classList.contains('brief') ? x.dataset.long : x.dataset.short; if (hint) x.dataset.hint = hint; }
    requestAnimationFrame(() => el.isConnected && eye.observe(el));
  });
  eye.observe(el); return el;
}
