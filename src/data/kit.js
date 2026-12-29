'use strict';
// Handheld weapons, armor, med pens, food and drink, read from the files of the newest build and slimmed to what a player can use.
// A number stays out where the files, the wiki and the game's own texts don't agree on it, or where nobody says what it means.
const { isPlaceholder } = require('./text');
const { R, sells } = require('./worth');

const source = { name: 'gameKit', label: 'Weapons, armor and medicine', host: 'github', maxAgeHours: 168, shape: 1, files: ['weapons', 'armor', 'consumables'] };

const KINDS = {
  pistol: 'Pistol', smg: 'Submachine gun', rifle: 'Rifle', lmg: 'Machine gun', sniper: 'Sniper rifle', shotgun: 'Shotgun', crossbow: 'Crossbow', launcher: 'Launcher or railgun',
  torso: 'Torso armor', helmet: 'Helmet', arms: 'Arm armor', legs: 'Leg armor', undersuit: 'Undersuit', backpack: 'Backpack',
  medicine: 'Medicine', food: 'Food', drink: 'Drink',
};
const WEIGHTS = { light: 'light', medium: 'medium', heavy: 'heavy', super: 'super heavy', flight: 'flight suit' };
/** What a line is called. Nothing in a backpack's name says how big it is, so its class does. */
const called = ({ kind, weight }) => (kind === 'backpack' ? `${start(WEIGHTS[weight])} backpack` : KINDS[kind]);
/** The game's texts say which torso armor carries a backpack. It follows from the backpack's class. */
const CARRIED = { light: 'any torso armor', medium: 'medium and heavy torso armor', heavy: 'heavy torso armor only' };

/** By what is in the pen, in the words of the game's own first aid guide. */
const CURES = {
  Coagulant: 'Restores health and stops bleeding. Gets a downed player back up.',
  Adrenaline: 'Relieves a concussion and tired muscles, for steady aim and normal speed.',
  AdrenalineT2: 'Relieves a concussion and tired muscles, for steady aim and normal speed.',
  Painkiller: 'Relieves impaired mobility and partial paralysis, so you can walk and hold things.',
  Steroids: 'Relieves breathing trouble, weak muscles and inflamed eyes.',
  SteroidsT2: 'Relieves breathing trouble, weak muscles and inflamed eyes.',
  GoPill: 'Does the work of AdrenaPen, OpioPen and CorticoPen in one.',
  GoPillT2: 'Does the work of AdrenaPen, OpioPen and CorticoPen in one.',
  OverdoseRevival: 'Ends an overdose and brings the blood drug level down faster.',
  RadiationTreatment: 'Treats radiation sickness.',
  RadiationTreatmentT2: 'Treats radiation sickness and restores health.',
  TPN: 'Fills hunger and thirst, and brings the blood drug level down faster.',
  Sedative: 'Knocks the target out for a short time.',
  Oxygen: 'Refills the oxygen of your suit. Needs an undersuit.',
};
/** What is wrong, in the words somebody looks for, and the plain medicine against it. */
const TROUBLES = [
  ['Coagulant', 'Hurt, bleeding'], ['Oxygen', 'No air'], ['Painkiller', 'Cannot walk'], ['Adrenaline', 'Shaky aim'], ['Steroids', 'Breathing trouble'], ['RadiationTreatment', 'Radiation'], ['OverdoseRevival', 'Overdose'],
  ['GoPill', 'Three at once'], ['TPN', 'Hunger and thirst'], ['Sedative', 'Puts others to sleep'],
];
const DRUG_LIMIT = 50; // percent in the blood. Above it a player gets ill, says the game's own first aid guide
/** What the game's nutrition guide says about each word, and whether it helps. */
const EFFECTS = {
  Hydrating: ['thirsty later', true], Dehydrating: ['thirsty sooner', false], HypoMetabolic: ['hungry later', true], HyperMetabolic: ['hungry sooner', false],
  Energizing: ['more energy', true], Fatiguing: ['less energy', false], Hypertrophic: ['stronger muscles', true], Atrophic: ['weaker muscles', false],
  CognitiveBoost: ['better focus', true], CognitiveImpair: ['worse focus', false],
};

const round = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : undefined);
const codeOf = (x) => String(x.recordName ?? '').split('.').pop();
/** "rrs_specialist_heavy_core_01" out of "rrs_specialist_heavy_core_01_05_01": one model in all its looks. */
const familyOf = (code) => /^.*?_\d\d(?=_|$)/.exec(code)?.[0] ?? code;
const tidy = (name) => String(name ?? '').replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim();
const usable = (x) => !x.isTemplate && !isPlaceholder(x.name) && !/^\[?PH\b|TEST STRING/.test(x.name);
/** P4-AR "Nightstalker" Rifle is a P4-AR Rifle. */
const unquoted = (name) => tidy(name.replace(/["“”][^"“”]*["“”]|(?<=\s)'[^']+'(?=\s)/g, ' '));
const slim = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

function mostCommon(words) {
  const count = new Map();
  for (const w of words) if (w) count.set(w, (count.get(w) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0]?.[0] ?? null;
}

/** Looks of the same thing with the same numbers become one line. The plain look leads, or else the one with the shortest name that fits. */
function fold(rows) {
  const plain = (r) => (r.name === r.base ? 1 : 0);
  const lines = [...Map.groupBy(rows, (r) => `${r.base}|${JSON.stringify(r.facts)}`).values()].map((all) => {
    const [lead] = [...all].sort((a, b) => plain(b) - plain(a) || !!a.odd - !!b.odd || a.name.length - b.name.length || a.code.length - b.code.length);
    return { base: lead.base, plain: plain(lead), all: [lead, ...all.filter((r) => r !== lead).sort((a, b) => plain(b) - plain(a) || a.name.localeCompare(b.name))] };
  });
  // Where one name has several sets of numbers, only one line carries it. The others go by a look of their own.
  const owners = new Set([...Map.groupBy(lines, (l) => l.base).values()].map((same) => [...same].sort((a, b) => b.plain - a.plain || b.all.length - a.all.length)[0]));
  const nameOf = (l) => (l.all.length > 1 && owners.has(l) ? l.base : (l.all.find((r) => r.name !== l.base) ?? l.all[0]).name);
  return lines.map((l) => ({ name: nameOf(l), ...l.all[0].facts, looks: l.all.map((r) => [r.id, r.name]) }));
}

// --- Weapons ---
const GUNS = [[/_pistol_/, 'pistol'], [/_smg_/, 'smg'], [/_rifle_/, 'rifle'], [/_[lh]mg_/, 'lmg'], [/_sniper_/, 'sniper'], [/_shotgun_/, 'shotgun'], [/_crossbow_/, 'crossbow'], [/_glauncher_|_special_/, 'launcher']];
const NOT_CARRIED = /_toy_|_test_|_template|_reference/;
const gunKind = (code) => (NOT_CARRIED.test(code) ? null : GUNS.find(([pattern]) => pattern.test(code))?.[1] ?? null);
/** The way of firing that counts, when a weapon has several. Those that fire in a set pattern come late: every source gives them another rate. */
const FIRE = ['rapid', 'single', 'burst', 'beam', 'charged', 'sequence', 'other'];
const STEADY = new Set(['rapid', 'single', 'burst']);
/** Ballistic or energy, where the name of the file and the damage in it say the same. For three guns they don't. */
function ammoType(code, damage = {}) {
  const says = /_(ballistic|energy)_/.exec(code)?.[1];
  const does = damage.physical ? 'ballistic' : damage.energy ? 'energy' : undefined;
  return !says || says === does ? does : undefined;
}

/** The rounds in the game's own name for a magazine, where the files put another number into it. */
const NAMED_CAP = { asad_rifle_energy_01: 40 };
const magOf = (w) => { const named = NAMED_CAP[familyOf(codeOf(w))]; return named && named !== w.ammoCapacity ? undefined : w.ammoCapacity; };

/** Damage of a charged shot. One weapon multiplies by 300 and one by a quarter, and the sources disagree on both. */
const charged = (m) => (m.chargedDamageMultiplier >= 1 && m.chargedDamageMultiplier <= 10 ? round(m.alpha * m.chargedDamageMultiplier) : undefined);

function shotOf(m, w, kind) {
  if (m.kind === 'charged') return charged(m);
  if (m.kind === 'beam') return undefined;
  if (m.kind === 'other') return kind === 'shotgun' ? undefined : round(w.ammo?.damagePerShot); // for a shotgun that is one pellet
  return m.alpha > 1 ? round(m.alpha) : undefined; // a 1 fills a gap in the files
}

function gunFacts(w, kind) {
  const m = FIRE.map((k) => (w.modes ?? []).find((x) => x.kind === k)).find(Boolean) ?? {};
  const steady = STEADY.has(m.kind) && !(w.ammoCapacity <= 1); // with one round in it, a rate means nothing
  const shot = shotOf(m, w, kind);
  const drops = Object.entries(w.ammo?.falloff ?? {});
  const onlyOne = drops.length === 1 && Object.keys(w.ammo.damage ?? {}).length === 1 && m.kind !== 'charged' && m.kind !== 'other';
  const second = m.kind === 'charged' ? null : (w.modes ?? []).find((x) => x.kind === 'charged');
  return slim({
    kind, size: w.size, type: kind === 'launcher' ? undefined : ammoType(codeOf(w), w.ammo?.damage),
    shot, pellets: m.pellets > 1 ? m.pellets : undefined,
    rate: steady ? round(m.kind === 'burst' ? m.sustainedFireRate : m.fireRate) : undefined,
    dps: (steady && shot) || m.kind === 'beam' ? round(m.dps) : undefined,
    fire: STEADY.has(m.kind) || m.kind === 'beam' || m.kind === 'charged' ? m.kind : undefined,
    charge: m.kind === 'charged' && shot ? m.chargeTime : undefined,
    plus: second && charged(second) ? { shot: charged(second), charge: second.chargeTime } : undefined,
    mag: magOf(w),
    // Up to here a shot does all its damage. Without a drop in the files, that is as far as it flies.
    full: round(m.kind === 'beam' ? m.fullDamageRange : drops.length ? Math.min(...drops.map(([, d]) => d.minDistance)) : w.ammo?.range),
    far: !drops.length ? shot : onlyOne ? round(drops[0][1].floor * (m.pellets ?? 1)) : undefined,
    gone: m.kind === 'beam' ? m.zeroDamageRange : undefined,
    room: w.volume,
  });
}

function readGuns(list) {
  const mine = list.filter((w) => w.type === 'WeaponPersonal' && w.subType !== 'Gadget' && usable(w)).map((w) => ({ w, code: codeOf(w), name: tidy(w.name) })).filter((x) => gunKind(x.code));
  const called = new Map([...Map.groupBy(mine, (x) => familyOf(x.code))].map(([f, all]) => [f, mostCommon(all.map((x) => unquoted(x.name)))]));
  return fold(mine.map(({ w, code, name }) => ({ id: w.id, code, name, base: called.get(familyOf(code)), facts: gunFacts(w, gunKind(code)) })));
}

// --- Armor ---
const SLOTS = {
  Helmet: ['helmet', /\b(?:Helmet|Helm)\b/], Core: ['torso', /\b(?:Core|Armor)\b/], Arms: ['arms', /\bArms\b/], Legs: ['legs', /\b(?:Legs|Pants)\b/],
  Undersuit: ['undersuit', /\b(?:Undersuit|Suit|Worksuit|Armor)\b/], Backpack: ['backpack', /\b(?:Backpack|Workpack|Ammo Carrier)\b/],
};
const CLASSES = [[/^SuperHeavy/, 'super'], [/^Heavy/, 'heavy'], [/^Medium/, 'medium'], [/^Light/, 'light'], [/^CombatFlight/, 'flight']];
/** Everything up to the word for the piece: "Morozov-SH Core Redshift" is a Morozov-SH Core. Null where the game named it after another piece. */
const pieceName = (name, word) => { const n = unquoted(name); const m = word.exec(n); return m ? n.slice(0, m.index + m[0].length) : null; };
const packClass = (code) => (/_superheavy_/.test(code) ? 'medium' : /_(light|medium|heavy)(?=_)/.exec(code)?.[1] ?? 'light');

function suitFacts(x, code) {
  const [kind] = SLOTS[x.slot];
  const store = x.storageMicroScu || undefined;
  if (kind === 'backpack') return slim({ kind, weight: packClass(code), store }); // its other numbers are new in 5.0, and nobody says what they do
  const part = x.resistances?.physical?.multiplier; // the same for every kind of damage but stun
  return slim({
    kind, weight: CLASSES.find(([pattern]) => pattern.test(x.resistanceProfile ?? ''))?.[1], less: part == null ? undefined : round((1 - part) * 100),
    cold: x.temperatureMin, hot: x.temperatureMax, rads: x.radiationCapacity, scrub: x.radiationDissipationRate, store, g: x.gForceResistance ? round(x.gForceResistance * 100) : undefined,
  });
}

function readSuits(list) {
  const worn = list.filter((x) => SLOTS[x.slot] && usable(x) && !/ai_exclusive/.test(x.resistanceProfile ?? '')).map((x) => ({ x, code: codeOf(x), name: tidy(x.name) }));
  const own = ({ x, name }) => pieceName(name, SLOTS[x.slot][1]);
  const called = new Map([...Map.groupBy(worn, (w) => familyOf(w.code))].map(([f, all]) => [f, mostCommon(all.map(own))]));
  return fold(worn.map((w) => ({ id: w.x.id, code: w.code, name: w.name, odd: !own(w), base: own(w) ?? called.get(familyOf(w.code)) ?? w.name, facts: suitFacts(w.x, w.code) })));
}

// --- Med pens, food and drink ---
const PENS = new Set(['Medical', 'MedPack', 'OxygenCap']);
function biteKind(x) {
  if (x.name === 'Cup') return null; // from a tap, and the game doesn't say what is in it
  if (x.itemType === 'FPS_Consumable') return PENS.has(x.subType) && !x.contents?.some((c) => c.type === 'SQ42_Medical' || c.subtype === 'RadiationBlocker') ? 'medicine' : null; // those are for the single-player game, or nowhere to be had
  if (x.itemType === 'Drink' || x.itemType === 'Food') return x.itemType.toLowerCase();
  return x.stats?.Hunger ? 'food' : x.stats?.Thirst ? 'drink' : null;
}
function biteFacts(x, kind) {
  const s = x.stats ?? {};
  const filled = (n) => (n > 0 ? Math.round(n * 10) / 10 : undefined);
  const effects = (x.buffs ?? []).filter((b) => EFFECTS[b.buff]).map((b) => (b.duration >= 60 ? [b.buff, Math.round(b.duration / 60)] : [b.buff]));
  return slim({ kind, cure: kind === 'medicine' ? [x.contents?.[0]?.subtype].find((c) => CURES[c]) : undefined, effects: effects.length ? effects : undefined, food: filled(s.Hunger), water: filled(s.Thirst), drug: filled(s.BloodDrugLevel) });
}
function readMeds(list) {
  const rows = list.filter(usable).map((x) => { const [name, kind] = [tidy(x.name), biteKind(x)]; return kind && { id: x.id, code: codeOf(x), name, base: kind === 'medicine' ? name : unquoted(name.replace(/ \([^)]*\)$/, '')), facts: biteFacts(x, kind) }; });
  return fold(rows.filter((r) => r && Object.keys(r.facts).length > 1)); // an empty cup has only its kind
}

/** The three lists, one line for each real thing: { name, its numbers, looks: [[id, name], …] }. */
const readKit = (files) => ({ guns: readGuns(files.weapons?.fpsWeapons ?? []), suits: readSuits(files.armor?.armor ?? []), meds: readMeds(files.consumables?.consumables ?? []) });

// --- In words ---
const say = (n) => n.toLocaleString('en-US', { maximumFractionDigits: n < 100 ? 2 : 0 });
const minus = (n) => say(n).replace('-', '−');
const signed = (n) => (n > 0 ? `+${say(n)}` : minus(n));
const and = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]);
const start = (text) => text.replace(/^./, (c) => c.toUpperCase());

/** "Stronger muscles and hungry later for 40 min, thirsty sooner for 10 min". */
function effectText(effects) {
  const byTime = Map.groupBy(effects ?? [], ([, minutes]) => minutes ?? 0);
  return start([...byTime].map(([minutes, all]) => and(all.map(([word]) => EFFECTS[word][0])) + (minutes ? ` for ${minutes} min` : '')).join(', '));
}

function gunLines({ shot, pellets, rate, dps, mag, fire }) {
  const hit = shot && `Damage ${say(shot)} a shot${pellets ? ` with all ${pellets} pellets` : ''}${fire === 'charged' ? ' when fully charged' : ''}`;
  return [[hit, rate && `${say(rate)} a minute`], [dps && `${say(dps)} damage a second`, mag && `${say(mag)} in the magazine`]];
}
function suitLines({ kind, weight, less, cold, hot, store }) {
  const holds = store && `Stores ${say(store)} µSCU`;
  if (kind === 'backpack') return [[holds], [`Fits ${CARRIED[weight]}`]];
  return [[less != null && `Takes away ${say(less)}% of the damage`, cold != null && hot != null && `${minus(cold)} to ${minus(hot)} °C`], [holds]];
}
function medLines({ cure, effects, food, water, drug }) {
  const fills = [food && `hunger by ${say(food)}`, water && `thirst by ${say(water)}`].filter(Boolean).join(', ');
  const felt = effects && effectText(effects);
  const dose = drug && `raises the blood drug level by ${say(drug)}`;
  return cure ? [[CURES[cure]], [felt, dose]] : [[fills && `Fills ${fills}`], [felt, dose]];
}

/** One number as a row. Its value is null where nothing is known. The item page gives some of these labels to lines of the game's text, and shows each label once. */
const put = (key, label, n, unit = '', note = null) => ({ key, label, value: n == null ? null : `${typeof n === 'number' ? minus(n) : n}${unit}${note ? ` (${note})` : ''}` });
const ROWS = {
  guns({ shot, pellets, rate, dps, fire, charge, plus, mag, full, far, gone, room }) {
    const held = plus ?? (charge ? { shot, charge } : {}); // with the trigger held
    return [
      put('shot', 'Damage a shot', fire === 'beam' ? 'no single shots' : shot, '', fire === 'charged' ? 'fully charged' : pellets && `all ${pellets} pellets`), put('rate', 'Shots a minute', fire === 'beam' ? 'a steady beam' : rate, '', fire === 'burst' && 'in bursts'),
      put('dps', 'Damage a second', dps && Math.round(dps)), put('held', 'Damage when charged', held.shot, '', `after ${held.charge} seconds`), put('mag', 'Magazine', mag),
      put('full', 'Full damage to', full, ' m'), put('far', 'Damage far away', gone ? `none from ${gone} m on` : far), put('room', 'Room it takes', room, ' µSCU'),
    ];
  },
  suits({ kind, weight, less, cold, hot, rads, scrub, store, g }) {
    const pack = kind === 'backpack';
    return [
      put('weight', 'Weight class', WEIGHTS[weight]), put('fits', 'Fits torso armor', pack ? CARRIED[weight].replace(' torso armor', '') : null), put('less', 'Damage taken away', less, '%'), put('cold', 'Cold down to', cold, ' °C'), put('hot', 'Heat up to', hot, ' °C'),
      put('rads', 'Radiation it holds off', rads, ' REM'), put('scrub', 'Radiation it clears', scrub, ' REM a second'), put('g', 'G-force tolerance', g ? `${signed(g)}%` : pack ? null : 'no change'), put('store', 'Holds', store, ' µSCU'),
    ];
  },
  meds: ({ food, water, drug }) => [put('food', 'Fills hunger', food), put('water', 'Fills thirst', water), put('drug', 'Blood drug level', drug && signed(drug))],
};
/** Every number of a line, also those that nobody knows. */
const rowsOf = ({ part, line }) => ROWS[part](line);

const indexes = new WeakMap();
/** The line a thing belongs to, by the id of any of its looks. */
function lineOf(kit, id) {
  if (!kit) return null;
  if (!indexes.has(kit)) indexes.set(kit, new Map(['guns', 'suits', 'meds'].flatMap((part) => kit[part].flatMap((line) => line.looks.map(([look]) => [look, { part, line }])))));
  return indexes.get(kit).get(id) ?? null;
}

/** At most two short lines that say what a thing is good for. Nothing for what is not in the lists. */
function glance(kit, id) {
  const hit = lineOf(kit, id);
  if (!hit) return [];
  const words = { guns: gunLines, suits: suitLines, meds: medLines }[hit.part];
  return words(hit.line).map((parts) => start(parts.filter(Boolean).join(', '))).filter(Boolean);
}

/** The known numbers of a thing for its page: [{ key, label, value }]. Null for what is not in the lists. */
function stats(kit, id) {
  const hit = lineOf(kit, id);
  return hit && rowsOf(hit).filter((r) => r.value != null);
}

// --- Several things at once ---
// `pick` is the one rule for shops (worth.js) with everything filled in. `home` is a star system that answers alone as long as it has something: that of the player while nobody knows where they are, or while the guide is on.

const add = (list, of) => list.reduce((n, x) => n + of(x), 0);
const spotOf = (o) => o.placeId ?? `${o.system}|${o.place}`;
/** A purchase of several things in one place, judged like that of one: by the sum, the way there and the age of the oldest price in it. */
function atOnce({ place, system, placeId = null }, got, pick) {
  const dates = got.map((g) => g.updatedAt);
  const cost = add(got, (g) => g.price * g.count);
  const p = pick([{ price: cost, place, system, placeId, updatedAt: dates.some((d) => d == null) ? null : Math.min(...dates), old: false }]);
  return { place, system, placeId, short: p.short, cost, oldest: p.updatedAt, days: p.days, minutes: p.minutes, jumps: p.jumps, here: p.here, tight: p.tight, total: p.total };
}
/** As long as one place of the `home` system has something, no other system is asked. A place where the ship finds no pad comes last. */
const nearHome = (rows, home) => { const near = home ? rows.filter((r) => r.system === home) : []; return near.length ? near : rows; };
const lands = (a, b) => a.tight - b.tight;
const least = (offers) => offers.reduce((a, b) => (b.price < a.price ? b : a));
const bought = (o, t) => ({ key: t.key, id: o.id, name: o.name, price: o.price, count: t.count, shop: o.shop, updatedAt: o.updatedAt });

/** What of these things can be bought where: { at, has: Map of thing to offers } for each place, or whatever else `keyOf` an offer tells apart. */
function sites(things, keyOf) {
  const all = new Map();
  for (const t of things) for (const o of t.offers) {
    if (!sells(o)) continue;
    const { has } = all.get(keyOf(o)) ?? all.set(keyOf(o), { at: o, has: new Map() }).get(keyOf(o));
    (has.get(t) ?? has.set(t, []).get(t)).push(o);
  }
  return [...all.values()];
}
const shopsOf = (got) => [...Map.groupBy(got, (g) => g.shop)].map(([shop, list]) => ({ shop, n: list.length })).sort((a, b) => b.n - a.n);
/** Which counters of one place to go to, the one with the most things first, and each thing at the cheapest of them. */
function counters(has) {
  const shops = [];
  let left = [...has.keys()];
  while (left.length) {
    const n = new Map();
    for (const t of left) for (const shop of new Set(has.get(t).map((o) => o.shop))) n.set(shop, (n.get(shop) ?? 0) + 1);
    const [shop] = [...n].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0];
    shops.push(shop);
    left = left.filter((t) => !has.get(t).some((o) => o.shop === shop));
  }
  const got = [...has].map(([t, offers]) => { const all = shops.flatMap((shop) => offers.filter((o) => o.shop === shop)); const own = all.filter((o) => o.own); return bought(least(own.length ? own : all), t); });
  return { shops: shops.map((shop) => ({ shop, n: got.filter((g) => g.shop === shop).length })), got };
}

/**
 * One place for a whole packing list: the most needed things, then the most things, then the lowest sum, where the way, the age and each further counter count too.
 * A thing is { key, name, count, must, ticked, offers }, an offer carries the `id` and `name` of its look, and `own` where that is the one of the list. What is `ticked` lies at home already.
 */
function packing(things, pick, { home = null } = {}) {
  const price = new Map(things.map((t) => { const open = t.offers.filter(sells); return [t, open.length ? least(open).price * t.count : 0]; }));
  const all = add([...price.values()], (n) => n);
  const wanted = things.filter((t) => !t.ticked);
  const apart = wanted.filter((t) => !t.must && price.get(t) > all - price.get(t)); // one dear extra would hide what the trip costs
  const counted = wanted.filter((t) => !apart.includes(t));
  const rows = nearHome(sites(counted, spotOf).map(({ at, has }) => {
    const { shops, got } = counters(has);
    const sum = atOnce(at, got, pick);
    return { ...sum, n: has.size, must: [...has.keys()].filter((t) => t.must).length, shops, got, total: sum.total + (shops.length - 1) * R.COUNTER };
  }), home).sort((a, b) => lands(a, b) || b.must - a.must || b.n - a.n || a.total - b.total);
  const [top = null, ...others] = rows;
  const row = ({ key, name, must, count, offers }) => ({ key, name, must, count, offer: pick(offers, { count }) });
  return { of: counted.length, top, rest: counted.filter((t) => !top?.got.some((g) => g.key === t.key)).map(row), apart: apart.map(row), others: others.slice(0, 3).map(({ got, shops, ...o }) => o) };
}

/** The best of the sites that have all of these things, or null. `choose` says which offer of a thing counts there. */
function whole(things, keyOf, choose, pick, home) {
  return nearHome(sites(things, keyOf).filter(({ has }) => has.size === things.length).map(({ at, has }) => {
    const got = things.map((t) => bought(choose(has, t), { count: 1, ...t }));
    return { shop: at.shop, ...atOnce(at, got, pick), shops: shopsOf(got), got };
  }), home).sort((a, b) => lands(a, b) || a.total - b.total)[0] ?? null;
}
/** Every counter that has all of them, the best one, or null. */
const oneShop = (things, pick, { home = null } = {}) => whole(things, (o) => `${spotOf(o)}|${o.shop}`, (has, t) => least(has.get(t)), pick, home);
/** The place that has all of them, for a few things: each at its cheapest counter there. Where two ask the same, the one with more of the list, then the one seen last. */
function onePlace(things, pick, { home = null } = {}) {
  const low = (offers) => { const { price } = least(offers); return offers.filter((o) => o.price === price); };
  const one = whole(things, spotOf, (has, t) => {
    const n = (o) => things.filter((x) => low(has.get(x)).some((y) => y.shop === o.shop)).length;
    return low(has.get(t)).sort((a, b) => n(b) - n(a) || (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0];
  }, pick, home);
  return one && { ...one, shop: one.shops[0].shop };
}

/** What only works with one thing: another gun takes other magazines, and the suits for cold and heat have a helmet of their own. */
const BELONGS = /\b(Magazine|Canister|Refill)\b|^(Novikov|Pembroke)\b/;
const model = (name) => name.split(' ')[0];
/** A packing list with what the player takes in the place of its things: `swaps` is { id of the thing: id of the other one }. What belongs to a thing goes along with it. Then `of` names the first one, and that one stands among those that do the same. */
function swapped(items, swaps) {
  const chosen = new Map(items.map((i) => [i, i.instead.find((x) => x.entryId && x.entryId === swaps[i.entryId])]));
  const others = [...chosen.values()].filter(Boolean);
  return items.map((i) => {
    const other = chosen.get(i) ?? (BELONGS.test(i.name) ? i.instead.find((x) => others.some((o) => model(o.name) === model(x.name))) : null);
    return other ? { ...i, ...other, instead: [{ entryId: i.entryId, name: i.name }, ...i.instead.filter((x) => x !== other)], of: { entryId: i.entryId, name: i.name } } : { ...i, of: null };
  });
}
/** What a look is called beyond the name of the thing: "ORC-mkV Core Purple" is a Purple one. */
function colorOf(name, plain) {
  const words = new Set(plain.split(' '));
  return name.split(' ').filter((w) => !words.has(w)).join(' ').replace(/"/g, '') || null;
}

const SUIT = ['helmet', 'torso', 'arms', 'legs', 'undersuit'];
const LITER = 1000 / 1.953; // µSCU
const EXTREME = { cold: (l) => -(l.cold ?? 0), hot: (l) => l.hot ?? 0 };
const offersOf = (pieces) => pieces.flatMap(({ line, offers }) => offers.map((x) => ({ ...x, line })));
/** What a suit is made of, each piece with everything that could be it. Against cold and heat it is a suit with the helmet of its own name, the one that stands the most first. */
function suitsFor(pieces, weight, slots) {
  if (!Object.hasOwn(EXTREME, weight)) return [slots.map((kind) => ({ key: kind, of: pieces.filter(({ line }) => line.kind === kind && (kind === 'undersuit' || line.weight === weight)) }))];
  const helmets = (line) => pieces.filter((p) => p.line.kind === 'helmet' && model(p.line.name) === model(line.name));
  return pieces.filter(({ line }) => line.kind === 'undersuit' && helmets(line).length).sort((a, b) => EXTREME[weight](b.line) - EXTREME[weight](a.line))
    .map((p) => [{ key: 'undersuit', of: [p] }, { key: 'helmet', of: helmets(p.line) }]);
}
const NOWHERE = { shop: null, place: null, system: null, placeId: null, short: null, oldest: null, days: null, minutes: null, jumps: null, here: false, tight: false, total: 0, got: [] }; // there is nothing to buy
/**
 * A whole suit of one weight class from one counter, each piece in its cheapest color, under it any undersuit. `cold` and `hot` are two more classes, for worlds a normal suit does not stand.
 * `mine` are the pieces the player has, [{ line, ids of its looks, id, name, have }]: one that fits is worn as it is. It costs nothing, and the counter need not have one.
 * `parts` changes pieces, { helmet: id of a look }: from the same counter if it has that one, else from the best other one, and then `shops` names both. How the game mixes the pieces nobody knows, so the weakest outer one counts.
 * Each piece has the `colors` in which its counter sells it, and `key` is its line in the list of armor.
 */
function suitOf(pieces, weight, pick, { home = null, parts = {}, slots = SUIT, mine = [] } = {}) {
  const known = offersOf(pieces);
  const counter = ({ shop, place, short, minutes, jumps, here }) => ({ shop, place, short, minutes, jumps, here });
  const own = (key) => mine.find((m) => m.line.kind === key && m.ids.includes(parts[key]));
  const other = (key) => (own(key) ? [] : known.filter((x) => x.id === parts[key] && x.line.kind === key));
  const fits = ({ line }, { key, of }) => of.some((p) => p.line === line) && (key !== 'undersuit' || !line.weight || Object.hasOwn(EXTREME, weight)); // a flight suit goes under no armor
  let [one, things] = [null, []];
  for (const all of suitsFor(pieces, weight, slots)) {
    things = all.map((t) => ({ key: t.key, offers: offersOf(t.of), own: own(t.key) ?? mine.find((m) => fits(m, t)) }));
    const open = things.filter((t) => !t.own);
    const o = open.length ? null : pick(things.map((t) => other(t.key)).find((x) => x.length) ?? []);
    one = open.length ? oneShop(open, pick, { home }) : o ? { shop: o.shop, ...atOnce(o, [{ ...o, count: 1 }], pick), got: [] } : NOWHERE;
    if (one) break;
  }
  if (!one) return null;
  const { got, shops: _, ...sum } = one;
  const main = counter(sum);
  const worn = things.map((t) => {
    const all = other(t.key);
    if (!all.length && t.own) return { ...t.own, slot: t.key, price: null, from: null };
    const g = got.find((x) => x.key === t.key);
    if (!all.length) return { ...g, slot: t.key, from: main, line: known.find((x) => x.id === g.id && x.line.kind === t.key).line, have: null };
    const same = all.filter((x) => x.shop === sum.shop && spotOf(x) === spotOf(sum) && sells(x));
    const o = same.length ? least(same) : pick(all);
    return { ...o, slot: t.key, from: same.length ? main : counter(o), have: null };
  });
  const paid = worn.filter((w) => w.from);
  const shops = [...Map.groupBy(paid, ({ from }) => `${from.shop}|${from.place}`).values()].map((all) => ({ ...all[0].from, n: all.length })).sort((a, b) => b.n - a.n);
  const outer = (key) => worn.filter((w) => w.line.kind !== 'undersuit' || Object.hasOwn(EXTREME, weight)).map((w) => w.line[key]).filter((n) => n != null);
  const [cold, hot, less] = [outer('cold'), outer('hot'), outer('less')];
  const dates = paid.map((w) => w.updatedAt);
  const colorsOf = ({ line, from }) => known.filter((x) => x.line === line && x.shop === from?.shop && x.place === from.place && sells(x)).sort((a, b) => a.price - b.price || a.name.localeCompare(b.name))
    .filter((x, i, all) => all.findIndex((y) => y.id === x.id) === i).map(({ id, name, price }) => ({ id, name, color: colorOf(name, line.name), price }));
  return {
    ...sum, cost: add(paid, (w) => w.price), oldest: !dates.length || dates.some((d) => d == null) ? null : Math.min(...dates), weight, shops,
    parts: worn.map((w) => ({ slot: w.slot, id: w.id, name: w.name, label: labelOf(w.name), plain: w.line.name, color: colorOf(w.name, w.line.name), key: w.line.looks?.[0][0] ?? null, price: w.price, shop: w.from?.shop ?? null, place: w.from?.place ?? null, have: w.have, colors: colorsOf(w) })),
    cold: cold.length ? Math.max(...cold) : null, hot: hot.length ? Math.min(...hot) : null, less: less.length ? Math.min(...less) : null, liters: litersOf(add(worn, (w) => w.line.store ?? 0)),
  };
}
/** "ORC-mkX Helmet Arctic" beside the word "Helmet". */
const labelOf = (name) => name.replace(/ (Helmet|Core|Arms|Legs|Undersuit|Backpack)\b/i, '');
const litersOf = (store) => Math.round((store / LITER) * 10) / 10;

/** One tool that takes a head for each task, and four made for one thing. No source says what is for what, so this list is made by hand. `kinds` are ways to earn that need it, `help` a text of the coach. */
const MULTI = 'Pyro RYT Multi-Tool';
const TOOLS = [
  { task: 'Move crates', tool: MULTI, head: 'TruHold Tractor Beam Attachment', refill: null, help: 'use-tractor-beam', kinds: ['hauling', 'trading', 'jobs'] },
  { task: 'Mine by hand', tool: MULTI, head: 'OreBit Mining Attachment', refill: null, help: 'mine-by-hand', kinds: ['mining'] },
  { task: 'Strip and repair hulls', tool: MULTI, head: 'Cambio-Lite SRT Attachment', refill: 'Cambio-Lite SRT Canister', help: 'scrape-hull', kinds: ['salvage'] },
  { task: 'Heal others', tool: MULTI, head: 'LifeGuard Medical Attachment', refill: 'LifeGuard Refill', help: null, kinds: ['rescue'] },
  { task: 'Cut', tool: MULTI, head: 'OxyTorch Cutter Attachment', refill: null, help: null, kinds: [] },
  { task: 'Big, heavy crates', tool: 'MaxLift Tractor Beam', head: null, refill: null, help: 'use-tractor-beam', kinds: ['hauling'] },
  { task: 'Put out a fire', tool: 'APX Fire Extinguisher', head: null, refill: null, help: null, kinds: [] },
  { task: 'Heal others', tool: 'ParaMed Medical Device', head: null, refill: null, help: null, kinds: ['rescue'] },
  { task: 'Measure distances', tool: 'XDL Monocular Rangefinder', head: null, refill: null, help: null, kinds: [] },
];

/** Small things the price site keeps in one heap. What each of them is for stands in its name only. */
const SMALL = [['Sight', /\(\d+(\.\d+)?x /], ['Barrel', /Compensator|Flash Hider|Stabilizer|Suppressor/], ['Light', /Flashlight|Laser Pointer/], ['Magazine', /Cap\)|Battery|Magazine|Rocket|Round|Missile$/]];
const CARRY = [['Grenade', /Grenade$/], ['Flare', /QuikFlare|Light Stick|Rescue Light/], ['Knife', /Knife$|\bBlade$|^Shiv$/]];
const FOR_TOOLS = new Set([...TOOLS.flatMap((t) => [t.head, t.refill]), 'ParaMed Refill', 'Cambio SRT Canister']);
/** What a small thing is, where the `kind` the lists give it holds several: a sight, a barrel, a light or a magazine for a gun, a head or refill of a tool, a knife, a grenade or a flare. */
function smallKind(name, kind) {
  const of = (list) => list.find(([, words]) => words.test(name))?.[0] ?? kind;
  if (kind === 'Magazine') return 'Refill'; // what the lists file under this word are fillings for tools
  if (kind === 'Weapon attachment') return FOR_TOOLS.has(name) ? 'Tool head' : of(SMALL);
  return ['Personal weapon', 'Knife', 'Grenade or flare'].includes(kind) ? of(CARRY) : kind;
}

/** The one thing to know for each packing list of the coach, whose own note is longer. Under "Mining with a vehicle" the page's own ship is named. */
const TIPS = {
  'kit-first-hours': 'You own an undersuit and a helmet already. Look in your room first', 'kit-hauling': 'The Multi-Tool lifts nothing without the TruHold', 'kit-bunkers': 'Another gun needs its own magazines',
  'kit-hand-mining': 'Leave with an almost empty backpack, gems need the room', 'kit-vehicle-mining': 'Rent the ROC before you buy one. It fits into {ship}', 'kit-ship-mining': 'The laser head is for a Prospector. A Golem keeps its own',
  'kit-salvage': 'Canisters come empty. The money is in the boxes your ship makes', 'kit-bounties': 'Fill up on missiles before you start', 'kit-rescue': 'The ParaMed lets you choose the medicine, the LifeGuard does not',
  'kit-cold-and-hot': 'Stay off Aberdeen by day, it gets even hotter', 'kit-contested-zones': 'Other players hunt here. Bring only what you can buy again', 'kit-worm': 'Carry the egg in your hands, never with a tractor beam',
};
/** The reasons of the packing lists in at most five words, for one row of a list. What is not here is short already. */
const REASONS = {
  'Seals your body, everything else goes on top': 'Seals your body', 'Gives you air where there is none': 'Air where there is none', 'Slots for pens and a tool, plus pockets': 'Pockets for pens and tools',
  'Stops bleeding and brings health back': 'Stops bleeding, brings health back', 'One tool that takes different heads': 'One tool, many heads', 'Head for the multi-tool, it moves crates': 'Tool head that moves crates',
  'Helps against thirst and hunger at once': 'Thirst and hunger', 'Lifts crates and sets them down': 'Lifts crates', 'At outposts you load outdoors': 'Outposts load outdoors',
  'Goes on first, under the armor': 'Goes on under the armor', 'Medium helmet that also gives you air': 'Medium helmet, gives you air', 'Medium armor for your legs, with a tool slot': 'Legs with a tool slot',
  'Many shops sell it, and its magazines too': 'Many shops sell it', 'Room for spare magazines and loot': 'Room for magazines and loot', 'For the moment your rifle is empty': 'When your rifle is empty',
  'Lamp under the rifle for dark rooms': 'Lamp for dark rooms', 'The mining laser for the multi-tool': 'Mining laser for the multi-tool', 'Gives you air, and has lamps for the dark': 'Gives air and light',
  'Light chest armor that holds the backpack': 'Holds the backpack', 'Has the slot for the multi-tool': 'Slot for the multi-tool', 'For falls and rocks that burst': 'Falls, and rocks that burst',
  'Some caves have packs of wild animals': 'Some caves have wild animals', 'Small mining car for one person': 'Mining car for one person', 'You step out now and then': 'When you step out',
  'Gives you air when you step out': 'Air when you step out', 'In case a rock blows up': 'If a rock blows up', 'For the small rocks in between': 'For small rocks in between',
  'In case you have to leave the ship': 'If you leave the ship', 'Makes the green zone, where rocks break safely, wider': 'Makes the green zone wider',
  'Prospector only: wider green zone than its own laser head': 'Prospector only, wider green zone', 'Gadget you stick on stubborn rocks, but not while floating': 'Goes on stubborn rocks',
  'Moves boxes and parts into your ship': 'Moves boxes into your ship', 'You often work outside the ship': 'You often work outside', 'For accidents far from a clinic': 'Clinics are far away',
  'Head that patches holes in your hull': 'Patches holes in your hull', 'Comes empty, scraping a hull fills it': 'Comes empty, scraping fills it', 'You may have to leave a broken ship': 'If you leave your ship',
  'Gives you air if you have to get out': 'Air if you get out', 'For you and anyone flying with you': 'For you and your crew', 'Fixes a broken part so you can fly home': 'Fixes a broken part',
  'Look for the filled kind, plain ones are empty': 'Take the filled kind', 'Replaces a blown one when systems go dark': 'Replaces a blown one', 'For targets you have to catch on foot': 'For targets on foot',
  'For when the device runs empty': 'When the device runs empty', 'Gets a downed player back up': 'Gets downed players up', 'Patients often lie where people shoot': 'People shoot near patients',
  'Holds two pens and covers your legs': 'Holds two pens', 'Clears medicine out of the blood': 'Clears medicine from the blood', 'Some calls for help are traps': 'Some calls are traps',
  'Refills the bed in your ship, but is expensive': "Refills your ship's medical bed", 'For cold worlds. Take the Pembroke for hot ones': 'For cold, Pembroke for heat',
  'Take the helmet that belongs to your suit': 'Belongs to the suit', 'Big backpack that belongs to the suit': 'Belongs to the suit', 'Help is far away out there': 'Help is far away',
  'Good in rooms, and easy to replace': 'Good in rooms', 'You will need more than one': 'One will not be enough', 'Room for key cards and loot': 'Room for cards and loot', "Turns a fuse that won't go in": 'Turns a stuck fuse',
  'Holds off radiation, the egg room demands it': 'Holds off radiation', 'Protects you only together with the suit': 'Works only with the suit', 'Big backpack made for this suit': 'Belongs to the suit',
  'Guards and worms both hurt you': 'Guards and worms hurt', 'Many shots before you have to reload': 'Many shots before reloading', 'Carries the tractor beam or the mining head': 'Carries the tool heads',
};
const reasonOf = (why) => (Object.hasOwn(REASONS, why) ? REASONS[why] : why);
/** What everybody finds in the storage of their room on the first day. */
const FROM_THE_START = ['TCS-4 Undersuit', 'Horizon Helmet'];

module.exports = { source, readKit, glance, stats, lineOf, rowsOf, effectText, packing, oneShop, onePlace, swapped, colorOf, reasonOf, suitOf, labelOf, litersOf, smallKind, called, KINDS, WEIGHTS, CARRIED, CURES, TROUBLES, DRUG_LIMIT, EFFECTS, TOOLS, TIPS, FROM_THE_START };
