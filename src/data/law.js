'use strict';
// What a crime costs and where it counts, from a dump of the game's own law file.
const { texts } = require('./keys');
const { norm } = require('./text');
const { findCrimes } = require('./search');

const source = { name: 'gameLaw', label: 'Crimes and fines', host: 'github', maxAgeHours: 168, shape: 3, file: 'law' };

// Each crime in short, after the legal text the game has for it.
const MEANS = {
  Murder: 'Killing someone on purpose.', TerroristAct: 'Damaging vital systems, such as comm arrays, fuel, power or life support.', EscapedConvict: 'Leaving prison before your time is up.', AttemptedEscape: 'Trying to break out of prison.',
  AttemptedHomicide: 'Hurting someone who is already down.', Manslaughter: 'Killing someone by being careless, for example with a vehicle.', AggravatedAssault: 'Hurting someone with a weapon, on purpose or not.', GrievousBodilyHarm: 'Hurting someone until they are out cold.',
  BatteryFirstDegree: 'Hurting someone until they are stunned.', BatterySecondDegree: 'Hitting someone.', AssaultingAnOfficerOfTheLaw: 'Attacking security.', ResistingArrest: 'Fighting back when security wants to arrest you.', EvadingArrest: 'Running when security wants to arrest you.',
  FailureToComply: 'Not doing what security tells you.', HarboringAFelon: 'Hiding someone who is wanted.', ArmisticeViolation: 'Violence in an armistice zone, where fighting isn\'t allowed.', BrandishingDeadlyWeapon: 'Threatening with a weapon in a safe zone.', DischargeDeadlyWeapon: 'Firing a weapon in a safe zone.',
  FelonyTrespassing: 'Staying somewhere that is off limits.', FelonyTrespassingDirect: 'Going somewhere that is off limits.', MisdemeanorTrespassing: 'Being on private property without permission.', MisdemeanorTrespassingDirect: 'Being on private property without permission.', RestrictedAreaTrespass: 'Being on private property without permission.',
  Hacking: 'Hacking a computer that is not yours.', InsuranceFraud: 'Making a false insurance claim.', PropertyTheft: 'Taking something that is not yours.', PropertyDestruction: 'Destroying something that is not yours.',
  VehicleTheft: 'Flying, driving or riding in a stolen vehicle.', VehicleDestruction: 'Destroying a vehicle that is not yours.', VehicleTowing: 'Towing a vehicle without the owner\'s permission.', VehicleCollision: 'Ramming another vehicle.',
  UnauthorizedInterdiction: 'Stopping someone from traveling, for example with a quantum snare.', PossessionOfStolenGoods: 'Carrying stolen goods.', PrisonSuicide: 'Losing prison equipment. You can put it right by bringing it back.',
  PadRamming: 'Flying or driving dangerously around a landing pad.', IllegalParking: 'Leaving your ship on a pad or in a hangar without permission.', TrespassImpound: 'Leaving your ship where it is not allowed.',
};
const CLASSES = ['ClassA', 'ClassB', 'ClassC']; // the order of the drug lists in the file
// What the game calls these goods, where the file only has a code for them.
const GOODS = {
  slam: 'SLAM', widow: 'WiDoW', dcsr2: 'DCSR2', maze: 'Maze', neon: 'Neon', altruciatoxin: 'Altruciatoxin', etam: 'E\'tam',
  lifecuremedsticks: 'LifeCure Medsticks', redfinenergymodulator: 'Redfin Energy Modulators', 'ck13-gidseedblend': 'CK13-GID Seed Blend', mobyglasspersonalcomputers: 'mobyGlass Personal Computers',
};
const MOST_TEXTS = 99;

const oneOf = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0]);
const apart = (word) => word.replace(/(?<=[a-z\d])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/g, ' ').replaceAll('_', ' ');

// The common law first, then the places under it, then the ones that go their own way.
const rank = (p) => (p.name === 'UEE' ? 0 : p.parent ? 1 : 2);
const under = (p, law) => p.respectsParentLaws && p.parent != null && p.parent === law.name.toLowerCase();
/** Where a law counts: in the places that have it, and in those that follow them, unless they have a law of their own about it. */
const spread = (places, having, own = having) => places.filter((p) => having.includes(p) || (!own.includes(p) && having.some((law) => under(p, law)))).map((p) => p.displayName);

/** Banned things by name: { name, at }. What isn't banned under the common law gets the places that ban it. */
function named(places, pick, nameOf) {
  const where = new Map();
  for (const p of places) for (const name of new Set(pick(p).map(nameOf).filter(Boolean))) where.set(name, [...(where.get(name) ?? []), p]);
  const goods = [...where].map(([name, at]) => ({ name, at: at.some((p) => p.name === 'UEE') ? null : at.map((p) => p.displayName) }));
  return goods.sort((a, b) => !!a.at - !!b.at);
}
const listed = (goods) => oneOf(goods.map(({ name, at }) => (at ? `${name} (${at.join(', ')})` : name)));
/** Where each of them costs the fine of a row that counts in `where`. */
const placed = (goods, where) => goods.map(({ name, at }) => ({ name, where: at ? where.filter((p) => at.includes(p)) : where })).filter((g) => g.where.length);

/** What the crime is about, in one or two sentences, with the goods it names and the SCU from which it counts. */
function explain(c, places, text) {
  const goods = (key) => text(`items_commodities_${key}`) ?? GOODS[key];
  const drug = CLASSES.findIndex((k) => c.name.endsWith(k));
  if (drug >= 0) {
    const lists = places.map((p) => p.controlledSubstanceClasses?.[drug]).filter(Boolean);
    const some = named(places, (p) => p.controlledSubstanceClasses?.[drug]?.commodities ?? [], (key) => goods(key) ?? (key.includes('_') ? null : key.charAt(0).toUpperCase() + key.slice(1))); // "slam_1" is SLAM again
    const over = /^Distribution/.test(c.name) ? lists[0]?.maxPossessionScu ?? null : null;
    return { says: `Carrying ${over == null ? '' : `more than ${over} SCU of `}${listed(some) ?? 'a drug of this class'}.`, over, goods: some };
  }
  if (c.name === 'DistributionOfStolenGoods') return { says: `Carrying more than ${places[0].maxStolenGoodsPossessionScu} SCU of stolen goods.`, over: places[0].maxStolenGoodsPossessionScu };
  if (c.name === 'PossessionOfProhibitedGoods') {
    const banned = named(places, (p) => (p.prohibitedGoods ?? []).map((key, i) => [key, p.prohibitedResources?.[i] ?? key]), ([key, plain]) => goods(key) ?? apart(plain));
    return { says: `Carrying goods that are banned: ${listed(banned)}.`, goods: banned };
  }
  if (MEANS[c.name]) return { says: MEANS[c.name] };
  for (let i = 1; i <= MOST_TEXTS; i++) {
    const at = String(i).padStart(3, '0');
    if (text(`Infractions_Name_${at}`) === c.displayName) return { says: text(`Infractions_Desc_${at}`) };
  }
  return { says: null };
}
/** The same out of the sentence, for a list that was saved before its rows had both. */
function goodsIn({ note, where }) {
  const [, over, list] = /^Carrying (?:more than ([\d.]+) SCU of |goods that are banned: )?(.*?)\.(?: |$)/.exec(note ?? '') ?? [];
  const names = !list || /^(?:stolen goods|a drug of this class)$/.test(list) ? [] : list.split(/(?:, | or )(?![^(]*\))/);
  const goods = names.map((name) => { const [, plain, at] = /^(.*?)(?: \((.*)\))?$/.exec(name); return { name: plain, at: at?.split(', ') ?? null }; });
  return { over: over ? Number(over) : null, goods: placed(goods, where) };
}

/** What one place asks for a crime. A new fine costs less for a while, but the file doesn't say how much. */
function price({ isFelony = false, felonyMerits, escalatedPaymentFineMultiplier: times = 0, gracePeriod, ignoreIfAgainstPartyMember }, base) {
  const rules = { seconds: gracePeriod ?? null, party: !!ignoreIfAgainstPartyMember };
  // Some misdemeanors still carry a number of merits from when they were felonies.
  return isFelony ? { kind: 'felony', fine: null, prison: felonyMerits ?? null, ...rules } : { kind: 'misdemeanor', fine: Math.round(base * times) || null, prison: null, ...rules };
}

/** The same crime at the same price in the same places is one row. A warning time only counts when every way of doing it has one. */
function merge(same, places, text) {
  const [{ c, kind, fine, prison, where, seconds }] = same;
  const { says, over = null, goods = [] } = explain(c, places, text);
  const parts = [says, same.every((x) => x.seconds) && `You get ${seconds} seconds to stop.`, same.every((x) => x.party) && 'Doesn\'t count against people in your party.'];
  return { crime: c.displayName, kind, fine, prison, where, note: parts.filter(Boolean).join(' ') || null, aka: same.map((x) => apart(x.c.name)).join(', '), over, goods: placed(goods, where) };
}

/** Ships taken away. These amounts stand in the file as they are. */
function impounded(places) {
  const all = places.flatMap((p) => (p.impounding ?? []).map((i) => ({ ...i, p })));
  return [...Map.groupBy(all, (i) => [i.trigger, i.fine, i.seconds].join('|')).values()].map((same) => {
    const [{ name, trigger, fine, seconds }] = same;
    return { crime: name, kind: 'impound', fine, prison: null, where: spread(places, same.map((i) => i.p)), note: [MEANS[trigger], `Your ship is held for ${seconds / 60} minutes.`].filter(Boolean).join(' '), aka: apart(trigger), over: null, goods: [] };
  });
}

/**
 * Every crime that some place has on its list: { crime, kind, fine, prison, where, note, aka, over, goods }. fine is in aUEC once it is late: the place's base fine
 * times the crime's own factor. prison is in merits. CrimeStat isn't in the file. aka is the file's own name, so "murder" finds "Homicide".
 * goods: [{ name, where }] are the things one may not carry, over the SCU from which that costs this fine.
 */
function readLaw(json, label) {
  const text = texts(label);
  const places = [...(json?.jurisdictions ?? [])].sort((a, b) => rank(a) - rank(b));
  const charges = (json?.crimes ?? []).flatMap((c) => {
    const lists = places.flatMap((p) => p.crimes.filter((x) => x.crime === c.name).map((x) => ({ p, ...price({ ...c.parameters, ...x.overrides }, p.baseFine) })));
    const own = lists.map((x) => x.p);
    return [...Map.groupBy(lists, (x) => `${x.fine}|${x.prison}`).values()].map((same) => ({ c, ...same[0], where: spread(places, same.map((x) => x.p), own) }));
  }).filter((x) => x.fine || x.prison); // being in prison is on the list too, but costs nothing more
  const rows = [...Map.groupBy(charges, (x) => [x.c.displayName, x.fine, x.prison, x.where].join('|')).values()].map((same) => merge(same, places, text));
  const order = ['felony', 'misdemeanor', 'impound'];
  return [...rows, ...impounded(places)].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || b.prison - a.prison || b.fine - a.fine || a.crime.localeCompare(b.crime));
}

// Around a planet its own law counts, on its moons too.
const LANDS = { ArcCorp: ['ArcCorp', 'Lyria', 'Wala'], 'Crusader Industries': ['Crusader', 'Cellin', 'Daymar', 'Yela'], 'Hurston Dynamics': ['Hurston', 'Aberdeen', 'Arial', 'Ita', 'Magda'], microTech: ['microTech', 'Calliope', 'Clio', 'Euterpe'] };
/** Whose law counts at a place, which can be a row of the list of places, { place, system } as an offer has it, or a name. In Stanton the common law is left, in Pyro and Nyx none. */
function landOf(place) {
  const text = typeof place === 'string' ? place : [place?.name, place?.place, place?.around].filter(Boolean).join(', ');
  const words = text.split(', ').map(norm);
  const own = Object.keys(LANDS).find((land) => LANDS[land].some((body) => words.includes(norm(body))));
  return own ?? (typeof place === 'string' ? place || null : place?.system === 'Stanton' ? 'UEE' : null);
}
/** What it costs to be caught there with that much of a thing: { crime, fine, over }, the dearest that counts. Null when no law names it. */
function fineFor(rows, name, scu, land) {
  const [thing, at] = [norm(name), landOf(land)];
  const hits = thing && at ? (rows ?? []).filter((r) => r.fine > 0 && r.goods?.some((g) => norm(g.name) === thing && g.where.includes(at)) && (r.over == null || scu > r.over)) : [];
  const [worst] = hits.sort((a, b) => b.fine - a.fine);
  return worst ? { crime: worst.crime, fine: worst.fine, over: worst.over } : null;
}

const whole = new WeakMap(); // list as it was saved -> with the goods of every row
const complete = (list) => { if (!whole.has(list)) whole.set(list, list.map((r) => (r.goods ? r : { ...r, ...goodsIn(r) }))); return whole.get(list); };
/** What the screens can ask for, and the other parts. With `q` it is what the search at the top finds. */
const part = (ctx) => {
  const law = (o) => { const all = complete(ctx.m.raw.gameLaw ?? []); return typeof o?.q === 'string' ? findCrimes(all, o.q) : all; };
  ctx.law = { fineFor: (name, scu, land) => fineFor(law(), name, scu, land), landOf };
  return { api: { law } };
};

module.exports = { source, readLaw, fineFor, landOf, part };
