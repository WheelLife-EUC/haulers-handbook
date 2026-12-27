'use strict';
// How one does what a job asks for right now: which answer of Help says it, and which of its sentences belong on a small card over the game.

/** What the game's own sentence is about, by its first words. The order counts: "Return to" is a flight, "Return the box" is not. */
const SAID = [
  ['fly', /^(?:(?:go|fly|travel|head|get|return|proceed) (?:back )?to|reach|enter|arrive|land|meet|approach)\b/i],
  ['down', /^(?:deliver|drop|bring|return|hand)\b/i],
  ['scan', /^scan\b/i], ['mine', /^(?:mine|extract)\b/i], ['strip', /^(?:salvage|scrape|strip)\b/i],
  ['fight', /^(?:eliminate|kill|destroy|neutrali[sz]e|defeat|clear|defend|protect|attack|fight|assassinate|take out)\b|\b(?:hostiles?|enem(?:y|ies))\b/i],
  ['up', /^(?:collect|pick up|load|retrieve|recover|gather|take|acquire)\b/i],
  ['find', /^(?:find|locate|search|look|investigate)\b/i],
];
const saidOf = (text) => SAID.find(([, is]) => is.test(text ?? ''))?.[0] ?? null;
/** The same for a drawn step of the helper. Null for what no answer explains. */
function drawnOf({ draw, way, big = '' }) {
  if (draw === 'fly') return 'fly';
  if (draw === 'ships' || draw === 'foot') return 'fight';
  if (draw === 'crate') return way === 'down' ? 'down' : 'up';
  if (draw === 'beam') return /strip/i.test(big) ? 'strip' : 'mine';
  return draw === 'find' ? (/^scan/i.test(big) ? 'scan' : 'find') : null;
}

/** kind -> the answer of Help and the places of its sentences, from 0 on, or a sentence of its own where one of Help leans on the one before it. 'fetch' is 'up' where a freight elevator brings the goods. In a ship and on foot some things go another way. */
const ANSWERS = {
  fly: ['quantum-travel', [2, 4, 6, 7]], down: ['use-freight-elevator', [0, 3, 4, 5]], up: ['use-tractor-beam', ['Take your tractor beam in your hand and point at the box.', 2, 3, 5]], fetch: ['use-freight-elevator', [0, 1, 2], 'use-tractor-beam', ['Lift each box with your tractor beam: hold left mouse to grab it.', 5]], scan: ['scan', [2, 3, 4]], find: ['scan', [0, 1]], strip: ['scrape-hull', [2, 3, 4]],
  ships: ['fight-with-ship', [0, 1, 3, 7]], foot: ['fight-on-foot', [2, 3, 4, 5]], mineShip: ['mine-with-ship', [2, 3, 4, 5, 6]], mineHand: ['mine-by-hand', [3, 4, 5, 6]],
};
/** { how, keys } for this kind, out of `answer(id)`. `drawn` is the step of the helper that belongs to it, `flies` whether they sit at the stick now. */
function showHow(kind, { answer, drawn = null, flies = false }) {
  const mixed = !drawn || drawn.draw !== 'foot' && !/ship/.test(`${drawn.big} ${drawn.small ?? ''}`) || /on foot/.test(drawn.small ?? '');
  const name = kind === 'fight' ? ((mixed ? flies : drawn.draw === 'ships') ? 'ships' : 'foot') : kind === 'mine' ? (flies ? 'mineShip' : 'mineHand') : kind;
  const parts = ANSWERS[name] ?? [];
  const got = { how: [], keys: [] };
  for (let i = 0; i < parts.length; i += 2) {
    const a = answer(parts[i]);
    if (a) { got.how.push(...parts[i + 1].map((x) => (typeof x === 'string' ? x : a.steps[x])).filter(Boolean)); got.keys.push(...a.keys); }
  }
  return got;
}

module.exports = { saidOf, drawnOf, showHow, ANSWERS };
