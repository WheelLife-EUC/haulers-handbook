'use strict';
// The way on foot from the hangar to a counter. What nobody described stays away: there the map of the game has to do.
const { ways, plans } = require('./coach/inside.json');
const { norm } = require('./text');

const begins = (place, name) => ` ${norm(place)} `.startsWith(` ${norm(name)} `);
/** Of an offer with its counter (counterOf in travel.js): { how, sure }, or null. */
function wayInside({ place, counter, inside = null }) {
  if (!place) return null;
  return ways.find((w) => w.counter === (counter ?? null) && (!w.inside || w.inside === inside) && w.places.some((p) => begins(place, p))) ?? null;
}

/** The page of UEX with the photo that a player took of the terminal. The photo itself is theirs, so the helper only links to it. */
const photoOf = ({ name, screenshot }) => (name && screenshot ? `https://uexcorp.space/terminals/info?name=${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}` : null);

/** The floor plan of a place that a player's site draws. It is theirs as well: a link and no copy. */
function planOf(place) {
  const of = Object.keys(plans).find((p) => begins(place, p));
  return of ? `https://quattrobaje3na-png.github.io/Star-Citizen-Location-Finder/interiors/index.html?z=${plans[of]}` : null;
}

module.exports = { wayInside, photoOf, planOf };
