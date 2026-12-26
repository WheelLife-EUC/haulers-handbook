'use strict';
// The way on foot from the hangar to a counter. What nobody described stays away: there the map of the game has to do.
const { ways, plans, spots } = require('./coach/inside.json');
const { finds } = require('./coach/finds.json');
const { norm } = require('./text');

const begins = (place, name) => ` ${norm(place)} `.startsWith(` ${norm(name)} `);
/** Of an offer with its counter (counterOf in travel.js): { how, sure }, or null. */
function wayInside({ place, counter, inside = null }) {
  if (!place) return null;
  return ways.find((w) => w.counter === (counter ?? null) && (!w.inside || w.inside === inside) && w.places.some((p) => begins(place, p))) ?? null;
}

/** What else one walks to, in the order a player needs it. The keys are the words of inside.json. */
const SPOTS = {
  cargo: 'Cargo area', center: 'Cargo Center', delivery: 'Package pickup and drop-off', entrance: 'The way in', access: 'Is it safe there?', ships: 'Ship terminals', refinery: 'Refinery', clinic: 'Clinic', shops: 'Shops', dealer: 'Ship dealer', parts: 'Ship parts',
  rental: 'Ship rental', food: 'Food', habs: 'Your room', fines: 'Paying fines', quest: 'The spot itself',
};
const order = Object.keys(SPOTS);
/** Is a way told for this place? By its name, or because it is told for every place of a kind that has something: `every` { kind, service }. */
const told = (w, { name, kind = null, services = [] }) => w.places.some((p) => begins(name, p)) || (!!w.every && w.every.kind === kind && services.includes(w.every.service));
/** Every spot of a place whose way somebody described: [{ spot, name, how }]. `place` is its name, or the place itself: only then what holds for its whole kind counts too. */
function spotsOf(place) {
  const at = typeof place === 'string' ? { name: place } : place;
  if (!at?.name) return [];
  const own = spots.filter((w) => told(w, at));
  return own.filter((w) => !w.every || !own.some((x) => !x.every && x.spot === w.spot)).map(({ spot, name = null, how }) => ({ spot, name: name ?? SPOTS[spot], how })).sort((a, b) => order.indexOf(a.spot) - order.indexOf(b.spot));
}
const waySpot = (place, spot) => spotsOf(place).find((w) => w.spot === spot) ?? null;
/** Where a job hands over or picks up: whole SCU on the freight elevator, single boxes and pieces where packages go. */
const wayOfJob = ({ place, unit }) => waySpot(place, unit === 'SCU' ? 'cargo' : 'delivery');

/** Where in a quest site the thing of a step is: [{ name, how }], for a step of the goals that come with the helper. */
const findsOf = (goal, step) => finds.filter((f) => f.steps.includes(`${goal}/${step}`)).map(({ name, how }) => ({ name, how }));

/** The page of UEX with the photo that a player took of the terminal. The photo itself is theirs, so the helper only links to it. */
const photoOf = ({ name, screenshot }) => (name && screenshot ? `https://uexcorp.space/terminals/info?name=${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}` : null);

/** The floor plan of a place that a player's site draws. It is theirs as well: a link and no copy. */
function planOf(place) {
  const of = Object.keys(plans).find((p) => begins(place, p));
  return of ? `https://quattrobaje3na-png.github.io/Star-Citizen-Location-Finder/interiors/index.html?z=${plans[of]}` : null;
}

module.exports = { findsOf, SPOTS, spotsOf, waySpot, wayOfJob, wayInside, photoOf, planOf };
