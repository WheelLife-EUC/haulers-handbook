'use strict';
// When to look for new lists again: as soon as the next one is old enough for its site to be asked, so that prices are never older than they have to be. How long that takes for each list stands in sources.js, and nothing here asks any sooner.
const { SOURCES } = require('./sources');

const HOUR = 3600000;
const LEAST = 60000; // between two looks. Lists that came one after the other are old one after the other too, and so go together
const MAX_AGE = new Map(SOURCES.map((s) => [s.name, s.maxAgeHours * HOUR]));

/** Milliseconds until then, null when the usual look comes first. A list that did not come, or is too old already, is left to that one: nobody knocks at a silent site any faster. */
function dueIn(sources, now, usual) {
  const left = sources.filter((s) => s.savedAt != null && !s.error && MAX_AGE.has(s.name)).map((s) => s.savedAt + MAX_AGE.get(s.name) - now).filter((ms) => ms > 0);
  const wait = Math.min(...left) + LEAST;
  return wait < usual ? wait : null;
}

module.exports = { dueIn, MAX_AGE };
