// What the pages under Activities share: with whom, how long, how dangerous, whether one is ready, and the two presses each of them has: to its page with every step, and over the game.
import { and, h, minutes, num, sceneFor } from '../parts/index.mjs';
import { ground, overGame, pay } from './shared-earn.mjs';
import { looksOf, withWhom } from './shared-progress-2.mjs';

const WITH = { alone: 'Alone', friends: 'With friends', either: 'Alone or with friends' };
/** With whom one does it: as the goal has it, else as the way to earn has it. A job that says nothing else is for one. */
export const people = (a) => { if (!a.people) return WITH[a.crew] ?? 'Alone'; const who = withWhom({ crew: a.people }).split(', ')[0]; return /^(?:Small )?group$/i.test(who) ? `A ${who.toLowerCase()}` : /^\d+ to \d+$/.test(who) ? `${who} players` : who === 'Alone for one to six' ? 'Alone for the first six' : who; };
/** How long it takes, null where nobody has said it. */
export const howLong = (a) => { if (a.time) return a.time; const [from, to] = a.minutes ?? []; return !to ? null : from === to ? `about ${minutes(to)}` : `${minutes(from)} to ${minutes(to)}`; };
/** What it gives. Of what pays the pay stands there, the sum of the way to earn. */
export const gives = (a) => (a.gives ? `Gives ${a.gives}.` : a.pays ? `Pays ${pay(a.pays)} aUEC${a.pays.per === 'round' ? '' : ' an hour'}.` : null);
const COMPANY = /^(?:a group|friends to come along)$/;
/** Is the player ready? One mark and a few words, with the first thing that is missing. */
export function ready(a, view) {
  const no = and(a.missing); const [ask] = a.asks;
  if (a.state === 'done') return { sign: 'check', words: 'Done' }; if (a.state === 'gone') return { sign: 'question', words: 'Not in the job list now' };
  if (a.state === 'coming' || (a.state === 'ask' && !ask)) return { sign: 'clock', words: view.missing('jobs') === 'never' ? 'The jobs could not be loaded' : 'The jobs are on their way' };
  if (a.state === 'no' && a.missing.length === 1 && COMPANY.test(no)) return { sign: 'people', words: `Ready with ${no === 'a group' ? no : 'friends'}` };
  if (a.only) return { sign: 'lock', words: a.only }; if (a.state === 'no') return { sign: 'lock', words: `Missing: ${no}`, tone: 'care' };
  return a.state === 'ask' ? { sign: 'question', words: `Check first: ${ask}` } : { sign: 'check', words: a.pack ? `Ready, pack ${num(a.pack)} ${a.pack === 1 ? 'thing' : 'things'} first` : 'Ready', tone: 'good' };
}
export const toPage = (a) => a.go && [a.go.screen, a.go.params];
const DRAWN = { 'gold-run': ['convoy', 'crates', 'crate'], 'distribution-centers': ['doors', 'bunker', 'rifle'] };
/** The ground behind it, the photo and the drawing. */
export const looks = (a) => { if (a.goal) return looksOf({ id: a.goal }); const [scene, photo, drawing] = DRAWN[a.id] ?? []; return scene ? { scene, photo, drawing } : { scene: a.kind ? ground(a) : sceneFor({ page: 'progress' }), photo: null, drawing: null }; };
/** Is it this one that is followed? A way to earn counts as well when the goal that was made of it is followed. */
export const isOn = (a, on) => !!on && !!a.follow && on.kind === a.follow.kind && on.id === a.follow.id;
/** The button that puts its next step over the game. A goal is in hand from then on, so that it stands under Goals too. */
export const over = (view, a, on, follow) => overGame(view, isOn(a, on) && !!view.settings.strip, async () => { if (a.goal && !a.begun) await view.call('startGoal', a.goal, true); await follow(view, a.follow); }, `over ${a.id}`);
export const quiet = (words) => h('p.quiet', words);
