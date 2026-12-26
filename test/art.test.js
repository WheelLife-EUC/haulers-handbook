// The painted pictures and the line drawings of the big window, without a window: what is promised lies there and is small enough, nothing else lies there, and whatever the helper talks about gets a picture that fits.
const { test } = require('node:test'); const assert = require('node:assert'); const { readFileSync, readdirSync } = require('node:fs'); const { join, relative } = require('node:path'); const { fileURLToPath } = require('node:url');
const { install, Text } = require('./dom.cjs'); const { world } = require('./world.cjs'); const { buildPlaces } = require('../src/data/places');
const ART = join(__dirname, '..', 'src', 'ui', 'art'); const art = () => import('../src/ui/art/index.mjs'); const draw = () => { install({ form: 'tall' }); return import('../src/ui/art/draw.mjs'); };

/** What each kind of file has to be: width, height, the most bytes it may have, and whether one looks through beside the ball. */
const KINDS = { wide: [2130, 930, 170e3, false], card: [1024, 842, 90e3, false], ball: [480, 480, 40e3, true], large: [1280, 1280, 170e3, true], crate: [510, 510, 40e3, true] };
const MOST = 14e6; // bytes for all of them together
/** Every file index.mjs names: [kind, name, path]. */
async function named() {
  const { SCENES, BALLS, LARGE, CRATE } = await art(); const all = (kind, list, of = (x) => x) => Object.entries(list).map(([name, x]) => [kind, name, fileURLToPath(of(x))]);
  return [...all('wide', SCENES, (x) => x.wide), ...all('card', SCENES, (x) => x.card), ...all('ball', BALLS), ...all('large', LARGE), ['crate', 'crate', fileURLToPath(CRATE)]];
}
/** The boxes an AVIF is made of, one after the other: { ftyp, meta, mdat }. A file that was cut off or is no AVIF throws. */
function boxes(data) {
  const found = {}; let i = 0;
  while (i < data.length) { const long = data.readUInt32BE(i); const kind = data.toString('latin1', i + 4, i + 8); assert.ok(/^[a-z]{4}$/.test(kind) && long >= 8 && i + long <= data.length, `no whole box at ${i}`); found[kind] = data.subarray(i + 8, i + long); i += long; }
  return found;
}

test('every picture that is named lies there: a whole AVIF of the promised size, small enough, and nothing beside the picture in it', async () => {
  let sum = 0;
  for (const [kind, name, path] of await named()) {
    const [w, h, most, through] = KINDS[kind]; const data = readFileSync(path); const { ftyp, meta, mdat } = boxes(data); const said = meta.toString('latin1'); const at = meta.indexOf('ispe'); sum += data.length;
    assert.equal(ftyp.toString('latin1', 0, 4), 'avif', `${kind} ${name}`); assert.ok(mdat.length > 1000, `${kind} ${name} is empty`); assert.deepEqual([meta.readUInt32BE(at + 8), meta.readUInt32BE(at + 12)], [w, h], `size of ${kind} ${name}`);
    assert.ok(data.length <= most, `${kind} ${name} has ${data.length} bytes, ${most} is the most`); assert.equal(said.includes('auxiliary:alpha'), through, `${kind} ${name}: ${through ? 'nothing to look through' : 'why can one look through?'}`);
    assert.doesNotMatch(said, /Exif|mime|colrprof|colrrICC/, `${kind} ${name} tells more than the picture`);
  }
  assert.ok(sum < MOST, `all together ${(sum / 1e6).toFixed(2)} MB`);
});
test('nothing lies there that is not named', async () => {
  const code = ['index.mjs', 'draw.mjs', 'draw-tools.mjs', 'draw-steps.mjs', 'draw-things.mjs']; const wanted = new Set([...code, ...(await named()).map(([, , path]) => relative(ART, path).replaceAll('\\', '/'))]);
  const there = readdirSync(ART, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(ART, join(f.parentPath, f.name)).replaceAll('\\', '/'));
  assert.deepEqual(there.filter((f) => !wanted.has(f)), []); assert.deepEqual([...wanted].filter((f) => !there.includes(f)), []);
});
test('every scene says what it shows and what must stay in sight', async () => {
  const { SCENES } = await art();
  for (const [name, x] of Object.entries(SCENES)) { assert.match(x.shows, /^[A-Z].{12,}\.$/, name); assert.equal(x.focus.length, 2, name); assert.ok(x.focus.every((v) => v >= 0 && v <= 100), name); }
  assert.equal(new Set(Object.values(SCENES).map((x) => x.shows)).size, Object.keys(SCENES).length);
});

test('every planet and moon has its own world and its own ball, however its name is written', async () => {
  const { SCENES, BALLS, LARGE, sceneFor, ballOf, bodyOf } = await art();
  const STANTON = ['Hurston', 'Arial', 'Aberdeen', 'Magda', 'Ita', 'Crusader', 'Cellin', 'Daymar', 'Yela', 'ArcCorp', 'Lyria', 'Wala', 'microTech', 'Calliope', 'Clio', 'Euterpe']; const PYRO = ['Pyro I', 'Monox', 'Bloom', 'Pyro IV', 'Pyro V', 'Ignis', 'Vatra', 'Adir', 'Fairo', 'Fuego', 'Vuur', 'Terminus']; const NYX = ['Nyx I', 'Nyx II', 'Nyx III', 'Delamar'];
  const seen = new Set();
  for (const name of [...STANTON, ...PYRO, ...NYX]) {
    const ball = ballOf(name); seen.add(ball); assert.ok(BALLS[ball], name); assert.equal(bodyOf(name), ball);
    for (const as of [name, name.toLowerCase(), name.toUpperCase(), ` ${name} `, name.replace(' ', '-'), name.replace(' ', '_'), `${name} (Moon)`]) { assert.equal(ballOf(as), ball, as); for (const about of [{ body: as }, { place: as }, { place: { name: as, type: 'Moon' } }]) { const is = sceneFor(about); assert.equal(is, `world-${ball}`, JSON.stringify(about)); assert.ok(SCENES[is]); } }
  }
  assert.equal(seen.size, 32); assert.equal(Object.keys(BALLS).length, 32); assert.ok(Object.keys(LARGE).every((name) => BALLS[name]));
  for (const [as, ball] of [['Pyro II', 'monox'], ['Pyro 3', 'bloom'], ['pyro6', 'terminus'], ['Pyro VI', 'terminus'], ['Pyro 4', 'pyro-4'], ['Stanton 4', 'microtech'], ['Stanton 2c', 'yela'], ['Pyro 5a', 'ignis'], ['Nyx 2', 'nyx-2'], ['Yela, Crusader', 'yela']]) assert.equal(ballOf(as), ball, as);
  for (const nobody of ['Pyro VII', 'Pyro 1a', 'Stanton', 'Terra', '', null, undefined]) { assert.equal(bodyOf(nobody), null, String(nobody)); assert.ok(BALLS[ballOf(nobody)]); }
});
test('places stand where they belong', async () => {
  const { sceneFor } = await art();
  const WANT = {
    'city-night': ['Area 18', 'AREA18', 'area-18', 'Riker Memorial Spaceport'], 'city-works': ['Lorville', 'Teasa Spaceport'], 'city-snow': ['New Babbage', 'NewBabbage', 'New Babbage Interstellar Spaceport'], platforms: ['Orison', 'August Dunlow Spaceport'],
    rocks: ['Levski', 'Grim HEX', 'GrimHEX', { name: 'Glaciem Ring', type: 'Asteroid Belt', system: 'Nyx' }, { name: 'RAB-ALPHA', type: 'Asteroid Base', system: 'Pyro' }], 'station-rough': [{ name: 'Checkmate', type: 'Station', system: 'Pyro' }, { name: 'Anything', type: 'Station', system: 'Pyro' }, 'Ruin Station', 'Wikelo Emporium Dasi Station'],
    endgame: [{ name: 'Everus Harbor', type: 'Station', system: 'Stanton' }, { name: 'People\'s Service Station Alpha', type: 'Station', system: 'Nyx' }, 'Port Tressler', 'ARC-L1 Wide Forest Station'], gate: [{ name: 'Pyro Gateway (Stanton)', type: 'Station', system: 'Stanton' }, 'Nyx Gateway', 'Stanton-Pyro Jump Point'],
    outpost: [{ name: 'Shubin Mining Facility SCD-1', type: 'Outpost', system: 'Stanton', around: 'Daymar' }, 'Outpost 54', 'Aston Ridge Aid Shelter'], cave: [{ name: 'HDES-Dobbs', type: 'Cave' }], wreck: [{ name: 'Brio\'s Breaker Yard', type: null }, 'Stanton-Pyro Jump Point Wreck Site', { name: 'Old hull', type: 'Wreck' }], bunker: ['Security Post Lespin', { name: 'HDSF-Adlai', type: 'Underground Facility (UGF)' }],
    relay: ['Comm Array ST1-02'], doors: [{ name: 'Klescher Rehabilitation Facility', type: 'Prison' }], 'world-daymar': [{ name: 'Wailing Rock', type: null, around: 'Daymar' }], cockpit: [{ name: 'The Icebreaker', type: 'Racetrack' }],
  };
  for (const [scene, places] of Object.entries(WANT)) for (const place of places) assert.equal(sceneFor({ place }), scene, JSON.stringify(place));
  assert.equal(sceneFor({ place: 'Nowhere', body: 'Hurston' }), 'world-hurston'); assert.equal(sceneFor({ place: 'Nowhere', page: 'mine' }), 'mine'); assert.equal(sceneFor({ place: 'Nowhere', system: 'pyro' }), 'stars-pyro');
  for (const [system, sky] of [['Stanton', 'space'], ['Pyro', 'stars-pyro'], ['Nyx', 'stars-nyx']]) for (const about of [{ system }, { body: system }, { place: system }, { place: { name: system, type: 'Star', system } }, { page: 'places-map', system }]) assert.equal(sceneFor(about), sky, JSON.stringify(about));
});
test('every place and every body of the small world of the tests gets a picture', async () => {
  const { SCENES, BALLS, sceneFor, ballOf } = await art(); const raw = world(); const has = (field) => [...Map.groupBy(raw.uexTerminals.filter((t) => t[field]), (t) => t[field])].map(([name, [t]], i) => ({ id: i + 1, name, star_system_name: t.star_system_name, planet_name: t.planet_name, is_available_live: 1 }));
  const places = buildPlaces({ ...raw, uexCities: has('city_name'), uexStations: has('space_station_name'), uexOutposts: has('outpost_name') }); assert.equal(places.length, 3); // that world knows its places from the terminals that stand there
  for (const p of places) {
    for (const about of [{ place: p.name }, { place: p.name.toUpperCase(), system: p.system }, { place: { name: p.name } }]) assert.ok(SCENES[sceneFor(about)], JSON.stringify(about));
    for (const about of [{ place: p }, { kind: p.kind }, { kind: p.type, system: p.system }, { body: p.around }]) assert.ok(SCENES[sceneFor(about)] && sceneFor(about) !== 'space', JSON.stringify(about)); // whoever says what it is gets more than the sky
  }
  const by = (name) => sceneFor({ place: places.find((x) => x.name === name) }); assert.equal(by('Area 18'), 'city-night'); assert.equal(by('Ruin Station'), 'station-rough'); assert.equal(by('Samson & Son\'s'), 'outpost');
  for (const name of new Set([...raw.uexTerminals.map((t) => t.planet_name), ...raw.wikiPlaces.flatMap((b) => [b.name, b.parent])].filter(Boolean))) { assert.ok(BALLS[ballOf(name)]); assert.equal(sceneFor({ body: name }), `world-${ballOf(name)}`, name); assert.equal(sceneFor({ place: { name, system: 'Stanton' } }), `world-${ballOf(name)}`, name); }
});
test('every kind of job gets a picture of its own kind, not only the empty sky', async () => {
  const { SCENES, sceneFor } = await art(); const raw = world();
  const TYPES = ['Battaglia', 'Bounty Hunter', 'Collection', 'Delivery', 'Hauling', 'Investigation', 'Maintenance', 'Mercenary', 'Mining', 'Other', 'Priority', 'Refueling', 'Salvage', 'Search', 'Wikelo'];
  for (const job of [...TYPES, ...raw.wikiMissions.map((m) => m.type), 'Hauling - Stellar', 'Hauling - Interstellar', 'Hauling - Planetary', 'Bounty Hunter - PVP', 'Ship Mining', 'Assassination']) for (const as of [job, job.toLowerCase(), job.toUpperCase(), job.replaceAll(' ', '')]) { const is = sceneFor({ job: as }); assert.ok(SCENES[is], as); assert.notEqual(is, 'space', `nothing fits ${as}`); assert.equal(is, sceneFor({ job }), as); }
  assert.equal(sceneFor({ job: 'Salvage' }), 'wreck'); assert.equal(sceneFor({ job: 'Bounty Hunter' }), 'fight'); assert.equal(sceneFor({ job: 'Mining' }), 'mine'); assert.equal(sceneFor({ job: 'Salvage', place: 'Lorville' }), 'city-works', 'the place says more');
  assert.equal(sceneFor({ job: 'Nothing we know', page: 'jobs' }), sceneFor({ page: 'jobs' }));
});
test('every page of the window gets a picture', async () => {
  const { SCENES, sceneFor } = await art(); const { VIEWS } = await import('../src/ui/frame/doors.mjs'); const pages = [...new Set(VIEWS.map((v) => v.page))]; assert.ok(pages.length > 40);
  for (const page of pages) for (const system of [null, 'Stanton', 'Pyro', 'Nyx']) assert.ok(SCENES[sceneFor({ page, system })], page);
  assert.equal(sceneFor({ page: 'home' }), 'home'); assert.equal(sceneFor({ page: 'mine-nothing' }), 'mine', 'a new page takes the picture of its area');
});
test('whatever is asked, the answer is a picture that is there', async () => {
  const { SCENES, BALLS, sceneFor, ballOf } = await art();
  const ODD = [undefined, null, '', ' ', 0, 7, NaN, true, false, 'constructor', '__proto__', 'toString', 'hasOwnProperty', 'x'.repeat(5000), 'Größe 9', '星际公民', '- - -', '(', '[', '\\', {}, [], ['Lorville'], { name: null }, { name: {} }, { name: 'constructor', type: '__proto__', around: 'toString', system: 'valueOf' }, () => 1];
  for (const x of ODD) {
    assert.ok(Object.hasOwn(BALLS, ballOf(x)), `ball ${String(x)}`); assert.ok(Object.hasOwn(SCENES, sceneFor(x)), `scene ${String(x)}`);
    for (const key of ['page', 'place', 'kind', 'body', 'system', 'job']) assert.ok(Object.hasOwn(SCENES, sceneFor({ [key]: x })), `${key} ${String(x)}`);
    assert.ok(Object.hasOwn(SCENES, sceneFor({ page: x, place: x, kind: x, body: x, system: x, job: x })), `everything ${String(x)}`);
  }
  assert.equal(sceneFor(), 'space');
});

test('every line drawing is a whole one, says nothing to the ear and has no letters in it', async () => {
  const { thingOf } = await import('../src/ui/parts/art.mjs'); assert.deepEqual(['Pyro RYT Multi-Tool', 'TruHold Tractor Beam Attachment'].map((name) => thingOf({ kind: 'item', line: 'Handheld tool', name })), ['tool', 'tractor'], 'the multi-tool does not look like one of its heads');
  const { STEPS, THINGS, drawing } = await draw(); const names = [...STEPS, ...THINGS]; assert.equal(new Set(names).size, names.length, 'no name stands in both lists'); assert.ok(STEPS.length > 30 && THINGS.length > 50);
  const marks = (el) => [...el.attributes].map(([k, v]) => `${k}=${v}`).join(' '); const inks = new Set(['solid', 'shade', 'line', 'fine', 'grid', 'glass', 'lamp', 'off']);
  for (const name of names) {
    const el = drawing(name); const box = el.getAttribute('viewBox').split(' ').map(Number); assert.equal(el.localName, 'svg', name); assert.ok(el.classList.contains('step') && [name, `s-${name}`, `t-${name}`].some((c) => el.classList.contains(c)), `${name} is ${el.getAttribute('class')}`); assert.equal(el.getAttribute('aria-hidden'), 'true', name); assert.ok(box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0, `${name} ${box}`);
    const parts = el.every; assert.ok(parts.length > 3, `${name} has ${parts.length} parts`); assert.ok(!parts.some((x) => ['text', 'image', 'use', 'foreignObject', 'script'].includes(x.localName)), `${name} is lines and faces only`); assert.ok(![el, ...parts].some((x) => x.childNodes.some((n) => n instanceof Text)), `${name} has no words`);
    for (const x of parts) { assert.doesNotMatch(marks(x), /NaN|undefined|null|Infinity/, name); if (['path', 'circle', 'ellipse', 'line', 'polygon', 'polyline', 'rect'].includes(x.localName) && x.parentNode.localName !== 'clipPath') assert.ok(x.closest('.solid, .shade, .line, .fine, .grid, .glass, .lamp, .off'), `${name}: ${marks(x).slice(0, 90)} has no color`); }
    assert.ok([...new Set(parts.flatMap((x) => [...x.classList]))].some((c) => inks.has(c)), name); assert.notEqual(drawing(name), el, `${name} is new each time`);
  }
  const ids = names.flatMap((name) => [drawing(name), drawing(name)]).flatMap((el) => el.every.map((x) => x.getAttribute('id')).filter(Boolean)); assert.equal(new Set(ids).size, ids.length, 'two drawings on one page do not share an id');
});
test('a drawing nobody knows is an empty frame', async () => {
  const { drawing } = await draw();
  for (const name of ['no such thing', '', null, undefined, 'constructor', '__proto__', 7]) { const el = drawing(name); assert.equal(el.localName, 'svg'); assert.equal(el.getAttribute('aria-hidden'), 'true'); assert.equal(el.getAttribute('viewBox'), '-60 -40 120 80'); assert.equal(el.every.length, 2); }
});
