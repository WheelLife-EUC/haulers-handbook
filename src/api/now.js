'use strict';
// What to do now, for the card over the game, when the player tracks no job and follows nothing. It thinks nothing out by itself: the first idea is what Home says, the others are the next best of the same lists.
const { canTake, comesOnce } = require('../data/missions');
const { wayWords } = require('../data/steps');
const { LEAST } = require('../data/first');

const PAYS = new Set(['run', 'work', 'earn', 'ask']); // after the whole path of Guide me its advice stands in their place, as on Home
const JOBS = 3; // so many jobs one can go through
const MOST = 4; // things to do. What has more leads on into the window
const SPENT = 0.1; // the cargo costs a little more or less than was reported
const MAY = 'Track it, and this card goes on with it.';
const NAMES = { food: 'Eat something', water: 'Drink something', fuel: 'Refuel your ship', 'jump fuel': 'Refuel your ship' };
const LOW = { food: 'You are getting hungry', water: 'You are getting thirsty', fuel: 'Your fuel is low', 'jump fuel': 'Your quantum fuel is low' };
const num = (n) => Math.round(n).toLocaleString('en-US');
const about = (n) => num(n >= 10000 ? Math.round(n / 1000) * 1000 : n); // what is worked out is no more exact than that
const short = (offer) => offer.place.split(', ')[0];
/** The weightiest thing that speaks against a run, in the words of Home. */
const WARNS = {
  marked: (w) => `${w.words}.`,
  banned: (w) => `Illegal around ${w.lands.join(' and ')}.`, pads: (w, run) => `The pads at ${short(run[w.ends[0]])} are reported too small for your ship.`, money: () => 'It takes nearly all your money.',
  unsafe: (w, run) => { const [o] = w.ends.map((end) => run[end]); return o.system !== 'Stanton' ? `In ${o.system} nobody protects you.` : `No safe zone is reported at ${short(o)}.`; },
};

module.exports = (ctx) => {
  const combo = (name) => ctx.settings.get().keys[name]?.replace('Control', 'Ctrl').replaceAll('+', ' + ') ?? '';
  const F1 = { action: 'mobiGlas', keys: 'F1' };
  const pressed = (name, action) => (combo(name) ? [{ action, keys: combo(name) }] : []);
  const opens = () => (combo('window') ? `Press ${combo('window')} for the helper's window` : "Open the helper's window");
  const step = (key, x) => ({ n: null, of: null, way: null, keys: [], ...x, id: `now:${key}` });

  // --- One idea of each kind ---
  /** `why` stands in for what an hour pays, when the job is worth taking for something else. */
  function work(uuid, { perHour = null, why = null } = {}) {
    const m = ctx.api.mission(uuid);
    const raw = ctx.m.missions.get(uuid);
    if (!m || !raw) return null;
    const words = (s) => `${s.big}${s.small ? `, ${s.small}` : ''}.`;
    const [first, then] = m.steps;
    const there = first?.draw === 'fly' && then?.draw === 'take' && !/, you are here\.$/.test(words(first)) ? [words(first)] : []; // it is on offer only there
    const board = !!raw.board || raw.debug === 'SOO2';
    const folder = m.group === 'Bounty Hunter' ? 'Bounty Hunting' : m.group;
    const named = !m.tips.some((t) => t.text.startsWith('The game fills in the name'));
    const list = `Press F1 and open Contracts${folder ? `, then ${folder}` : ''}.`;
    const sure = m.check.can === 'yes' ? '' : ' Not in the list? Then take another idea.';
    const how = board ? [...m.steps.slice(0, 2).map(words), 'Take the job there and track it.']
      : [...there, list, named ? `Pick "${m.title}" and press Accept Offer.${sure}` : `Pick one like "${m.title}" and press Accept Offer. The game gives it another name.`, 'Open the Accepted tab there and track the job.'];
    const pay = m.net == null ? null : `Pays ${m.about || m.rough ? 'about ' : ''}${num(m.net)} aUEC`;
    const hour = pay && perHour ? `${pay}. That is about ${about(perHour)} an hour, worked out.` : pay && `${pay}.`;
    return {
      key: `job:${uuid}`, kind: 'work', job: uuid, leads: m.systems,
      step: { title: `Take ${named || board ? 'the job' : 'a job like'} "${m.title}"`, why: [why ?? hour, m.rough && !why && 'It can be half or double.', comesOnce(raw) && 'You can do it once.', m.illegal && 'It is against the law.', m.trouble].filter(Boolean).join(' '), how, keys: board ? [] : [F1], then: ctx.settings.get().jobCard ? MAY : 'Do what the job says. Its page in the window has every step.' },
    };
  }
  function trade(run) {
    const { from, to } = run;
    const fly = wayWords(run.way)?.replace(/^same/, 'on the same');
    const here = run.way?.here;
    const risk = Object.keys(WARNS).map((kind) => run.warnings.find((w) => w.kind === kind)).find(Boolean);
    return {
      key: `run:${run.key}`, kind: 'run', cost: run.cost, leads: [from.system, to.system],
      step: {
        title: `Buy ${num(run.scu)} SCU of ${run.name} and sell it at ${short(to)}`, why: [`Brings ${num(run.profit)} aUEC, worked out from prices up to ${ctx.coach.aged(run.oldest)}.`, risk && WARNS[risk.kind](risk, run)].filter(Boolean).join(' '),
        how: [`${opens()}. On Home, open the best trade run and press "Show it over the game".`, here ? `You are at ${short(from)} already.` : `Fly to ${short(from)} in ${from.system}${fly ? `, ${fly}` : ''}.`, `Buy ${num(run.scu)} SCU of ${run.name} there for ${num(run.cost)} aUEC: press F at the trade kiosk.`, `Fly to ${short(to)}${to.system === from.system ? '' : ` in ${to.system}`} and sell it there.`],
        keys: [{ action: 'Use the kiosk', keys: 'F' }, ...pressed('window', "The helper's window")], then: 'With that press, this card leads you through it one step at a time.',
      },
    };
  }
  const carried = () => ctx.api.cargoAboard().rows.filter((r) => r.mine).map((r) => `${r.id}:${r.scu}`).join();
  /** What is aboard already pays before anything new does. */
  function sellCargo() {
    const { rows, scu, best } = ctx.api.cargoAboard();
    const mine = rows.filter((r) => r.mine);
    if (!mine.length || !best) return null;
    const what = mine.length > 1 ? 'your cargo' : `your ${num(scu)} SCU of ${mine[0].name}`;
    return {
      key: `cargo:${carried()}`, kind: 'cargo', leads: [best.system], held: carried(),
      step: { title: `Sell ${what} at ${best.short}`, why: `Brings about ${about(best.pay)} aUEC, worked out from prices up to ${ctx.coach.aged(best.updatedAt)}.`, how: [best.here ? `You are at ${best.short} already.` : `Fly to ${best.short} in ${best.system}.`, 'Press F at the trade kiosk there and sell it.'], keys: [{ action: 'Use the kiosk', keys: 'F' }], then: null },
    };
  }
  const SURE = { false: 'for a round', true: 'for the job' };
  function earn(id, why = null) {
    const w = ctx.api.coachWay(id);
    if (!w) return null;
    const { low = null, high = null, per } = w.pays ?? {};
    const pay = high ? `Pays ${low && low !== high ? `about ${num(low)} to ${num(high)}` : `about ${num(high)}`} aUEC ${per === 'hour' ? 'an hour' : SURE[w.pays.from === 'jobs']}.` : null;
    const all = w.steps.length <= MOST;
    return {
      key: `earn:${id}`, kind: 'earn', cost: w.need?.total || 0,
      step: {
        title: w.name, why: why ?? [pay, `${w.riskName}.`, w.once && 'You can do it once.'].filter(Boolean).join(' '), how: all ? w.steps : w.steps.slice(0, MOST - 1).concat(`${opens()} to see all ${w.steps.length} steps under Jobs, Ways to earn.`),
        keys: [...(w.steps.some((s) => /\bF1\b/.test(s)) ? [F1] : []), ...(all ? [] : pressed('window', "The helper's window"))], then: '"Show it over the game" on that page leads you through it.',
      },
    };
  }
  const advised = (a) => (a.way ? earn(a.way, a.why) : { key: `advice:${a.go.screen}:${JSON.stringify(a.go.params)}`, kind: 'advice', step: { title: a.text, why: a.why, how: [`${opens()}. Home shows you how.`], keys: pressed('window', "The helper's window"), then: null } });
  /** Their steps are those of Help. */
  function trouble(x) {
    const a = ctx.api.coachAnswer(x.help);
    if (!a) return null;
    const [title, why] = x.kind === 'wanted' ? ['Clear your name', `You are wanted: CrimeStat ${x.crime}.`] : [NAMES[x.what] ?? a.title, `${LOW[x.what] ?? 'Something is low'}: ${Math.round(x.share * 100)}% left.`];
    return { key: `${x.kind}:${x.what ?? x.crime}`, kind: x.kind, step: { title, why, how: a.steps ?? [], keys: a.keys ?? [], then: null } };
  }
  const byItself = () => { const { hover, readRanks: on } = ctx.settings.get(); return hover && on; };
  const readRanks = () => ({
    key: 'ranks', kind: 'ranks',
    step: {
      title: 'Show the helper your ranks', why: 'Then it knows which jobs you can take, and picks the best one for you.',
      how: ['Press F1 and open Rep at the bottom.', 'Pick an organization on the left, so that its ranks show.', combo('page') ? `${byItself() ? 'Rest the mouse there for a moment, and the helper reads them by itself. If nothing comes up, press' : 'Press'} ${combo('page')}.${byItself() ? '' : ' The helper reads what is on the screen.'}` : 'Open the helper\'s window and press "Read my ranks".', 'Pick the next organization and do it again.'],
      keys: [F1, ...pressed('page', 'Read this page')], then: 'This card names a job that you can take.',
    },
  });
  const sitDown = () => ({
    key: 'ship', kind: 'ship',
    step: {
      title: 'Get into your ship', why: 'Then the helper sees which one it is, and picks work that fits it.',
      how: ['Find a Fleet Manager terminal in a station, spaceport or hangar.', 'Press F to use it, find your ship in the list and press Retrieve.', 'Take the elevator to the hangar it shows you.', "Sit down in the pilot's seat."],
      keys: [{ action: 'Use the terminal', keys: 'F' }], then: 'This card says what pays best with it.',
    },
  });
  /** The step of Guide me, when it doesn't stand on the card by itself. */
  const guided = (s) => ({ key: `guide:${s.id}`, kind: 'guide', guide: s.id, step: { ...s, then: s.then ?? null } });

  const EVERYWHERE = ['Stanton', 'Pyro', 'Nyx']; // a big thing can lead through all of them
  /** Something for the fun of it, as Activities picks it, in the words of its own page. The next one when that is one of the others already. */
  function fun(others) {
    const row = [0, 1, 2].map((n) => ctx.fun.now({ n }).row).find((r) => r && !others.some((x) => [`earn:${r.way}`, `job:${r.job}`].includes(x.key)));
    if (!row) return null;
    const idea = row.goal ? null : row.way ? earn(row.way) : work(row.job);
    if (!row.goal) return idea && { ...idea, kind: 'fun', leads: EVERYWHERE };
    const { steps } = ctx.goals().builtIn.find((g) => g.id === row.goal);
    return {
      key: `fun:${row.id}`, kind: 'fun', leads: EVERYWHERE,
      step: { title: row.name, why: [row.does, row.gives && `Gives ${row.gives}.`, `${row.riskName}.`].filter(Boolean).join(' '), how: [...steps.filter((s) => !s.done && !s.optional).slice(0, 2).map((s) => `${s.head}.`), `${opens()} to see all ${num(steps.length)} steps under Activities.`], keys: pressed('window', "The helper's window"), then: '"Show it over the game" on that page leads you through it.' },
    };
  }

  // --- All of them ---
  const lowNow = (now) => (now?.low ?? []).map((x) => x.what).sort().join();
  const around = () => { const { now } = ctx.api.game(); return { ship: ctx.coach.player().shipId, system: ctx.game.here()?.system ?? null, crime: now?.crime ?? ctx.book.get().crime ?? 0, low: lowNow(now), money: ctx.coach.player().money }; };
  /** What pays, as Home has it. */
  function paying(x) {
    if (x.kind === 'run') return trade(x.run);
    if (x.kind === 'work') return work(x.work.uuid, x.work);
    if (x.kind === 'earn') return earn(x.way.id);
    return x.kind === 'ask' && x.ask === 'ship' ? sitDown() : null;
  }
  /**
   * What the player could do now, the best first: [{ key, kind, step, at, … }], `step` as the card wants it and `at` what it was picked for. Trouble goes first, as on Home, then what Home says.
   * Who has named no rank gets no job first that may not be on offer to them: they show their ranks before that.
   */
  function ideas() {
    const says = ctx.api.first();
    const lines = says ? [says, ...says.more] : [];
    const { rows } = ctx.api.bestJobs();
    const known = ctx.api.you().ranks.known > 0;
    const alone = ctx.coach.player().crew === 'alone';
    const guide = ctx.coach.step();
    const coach = ctx.api.coach();
    const advice = coach.on && coach.asked && coach.of > 0 && !coach.step ? coach.advice : [];
    const pays = lines.find((x) => PAYS.has(x.kind));
    const home = advice.length ? advised(advice[0]) : pays && paying(pays);
    const guess = home?.kind === 'work' && !known && ctx.api.mission(home.job).check.can !== 'yes';
    const { best } = ctx.api.runs();
    const [opener] = ctx.api.openers();
    const [rank] = ctx.api.nextRanks({ limit: 1 });
    const { answer } = ctx.api.coachWays();
    const all = [
      ...lines.filter((x) => x.kind === 'wanted' || x.kind === 'low').map(trouble),
      sellCargo(),
      guide && guided(guide),
      (guess || !home) && !known && readRanks(), home, !known && readRanks(),
      pays?.kind !== 'ask' && best?.profit >= LEAST && trade(best),
      ...rows.filter((r) => !r.unknownBox && !r.unknownKit && !(r.group && alone)).slice(0, JOBS).map((r) => work(r.uuid, r)),
      answer && earn(answer),
      opener && work(opener.uuid, { why: `It opens the way to ${num(opener.asks)} other ${opener.asks === 1 ? 'job' : 'jobs'}.` }),
      rank?.job && canTake(rank.job) && work(rank.job.uuid, { why: `${rank.runs === 1 ? 'One of these makes' : `${num(rank.runs)} of these make`} you ${rank.next.name} with ${rank.faction}.` }),
    ].filter(Boolean);
    all.push(...[fun(all)].filter(Boolean));
    const at = around();
    return all.filter((x, i) => all.findIndex((y) => y.key === x.key) === i).map((x) => ({ ...x, at, step: step(x.key, x.step) }));
  }
  /**
   * Is it still a good idea? Another ship, star system or CrimeStat, a tank that runs low or is full again, less money than it takes: then no longer. What is not known at the moment counts as unchanged.
   * Whoever does what the card says is not stopped by that: the star systems it leads to are fine, and so is the money that its cargo has cost.
   */
  function ideaFits(idea) {
    const { kind, at, cost = 0, leads = [], job = null, guide = null } = idea ?? {};
    if (!at) return false;
    const is = around();
    if ((is.ship != null && is.ship !== at.ship) || (is.system != null && is.system !== at.system && !leads.includes(is.system)) || is.crime !== at.crime || is.low !== at.low) return false;
    if (is.money != null && is.money < cost && !(kind === 'run' && Math.abs(at.money - is.money - cost) <= cost * SPENT)) return false;
    if (guide) return ctx.coach.step()?.id === guide;
    if (kind === 'cargo') return carried() === idea.held;
    if (kind === 'ranks') return ctx.api.you().ranks.known === 0;
    return !job || (canTake(ctx.you.looked().get(job) ?? {}) && !(ctx.you.me().did.has(job) && comesOnce(ctx.m.missions.get(job) ?? {})));
  }
  return { api: { ideas, ideaFits }, hover: {} };
};
