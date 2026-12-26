'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFrame, LIMIT } = require('../src/game/wire');
const { frame } = require('./game.cjs');

// --- Bytes put together by hand, for what the game never sends today ---
const varint = (n) => { const out = []; let left = BigInt.asUintN(64, BigInt(n)); do { out.push(Number(left & 0x7fn) | (left > 0x7fn ? 0x80 : 0)); left >>= 7n; } while (left); return Buffer.from(out); };
const tag = (no, type) => varint(no * 8 + type);
const num = (no, n) => Buffer.concat([tag(no, 0), varint(n)]);
const msg = (no, ...parts) => { const body = Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p) : p))); return Buffer.concat([tag(no, 2), varint(body.length), body]); };
const float = (no, x) => { const b = Buffer.alloc(4); b.writeFloatLE(x); return Buffer.concat([tag(no, 5), b]); };
const eight = (no) => Buffer.concat([tag(no, 1), Buffer.alloc(8, 0xff)]);
const group = (no, ...parts) => Buffer.concat([tag(no, 3), ...parts, tag(no, 4)]);
const read = (...parts) => readFrame(Buffer.concat(parts));
const actor = (...state) => read(msg(6, msg(2, ...state))).actor;
const vehicle = (...state) => read(msg(3, msg(2, ...state))).vehicle;

const FULL = {
  header: { sequence: 812, time: 1766512345678 },
  game: { state: 'playing', mode: 'SC_Default' },
  actor: {
    named: true, motion: 'seat', role: 'pilot', money: 214500, crime: 3, food: 0.82, water: 0.4,
    place: { path: [{ id: 'Stanton', name: 'Stanton' }, { id: 'Stanton3', name: 'ArcCorp' }, { id: 'Stanton3_Area18', name: 'Área 18, 第十八区' }], law: { id: 'ArcCorp', name: 'ArcCorp' } },
    job: { revision: 7, details: { id: '8f1c', title: 'Small cargo haul', from: 'Covalex', step: 'Deliver 3/5 SCU of Agricium', done: 2, total: 5, endsAt: 1766514445678 } },
  },
  vehicle: { name: 'Drake Cutlass Black', model: 'DRAK_Cutlass_Black', type: 'ship', landed: true, fuel: 0.9, jumpFuel: 0.4, travel: { state: 'traveling', to: { id: 'Stanton4', name: 'microTech' }, seconds: 95.5 } },
  events: ['spawn', 'dead', 'seat', 'unseat', 'respawn', 'down'],
};
const EMPTY = { header: { sequence: 0, time: 0 }, game: { state: '', mode: '' }, actor: null, vehicle: null, events: [] };

// --- What the game says ---
test('a frame with everything in it is read as it was sent', () => {
  assert.deepEqual(readFrame(frame(FULL)), FULL);
});
test('every word the game has for a state is read', () => {
  for (const state of ['menu', 'loading', 'playing']) assert.equal(readFrame(frame({ game: { state } })).game.state, state);
  for (const motion of ['foot', 'eva', 'seat']) assert.equal(readFrame(frame({ actor: { motion } })).actor.motion, motion);
  for (const role of ['pilot', 'gunner', 'crew']) assert.equal(readFrame(frame({ actor: { role } })).actor.role, role);
  for (const type of ['ship', 'ground', 'gravlev', 'boat']) assert.equal(readFrame(frame({ vehicle: { type } })).vehicle.type, type);
  for (const state of ['off', 'idle', 'aligning', 'traveling', 'cooldown']) assert.equal(readFrame(frame({ vehicle: { travel: { state } } })).vehicle.travel.state, state);
});
test('a word from a later game is no word, and an event nobody knows is left out', () => {
  const got = readFrame(frame({ game: { state: 9 }, actor: { motion: 9, role: 9 }, vehicle: { type: 9, travel: { state: 9 } }, events: ['down', 9, 'dead'] }));
  assert.deepEqual([got.game.state, got.actor.motion, got.actor.role, got.vehicle.type, got.vehicle.travel.state], ['', '', '', '', '']);
  assert.deepEqual(got.events, ['down', 'dead']);
  assert.equal(read(msg(9, num(1, -1))).game.state, '');
});

// --- What the game leaves out ---
test('a frame without anything is a frame that says nothing', () => {
  assert.deepEqual(readFrame(Buffer.alloc(0)), EMPTY);
  assert.deepEqual(read(msg(1), msg(3), msg(5), msg(6), msg(9)), EMPTY, 'parts that are there but empty');
});
test('a character the server has not sent yet has no name, and nothing that is left out looks like a full stomach or an empty one', () => {
  assert.deepEqual(actor(), { named: false, motion: '', role: '', money: 0, crime: 0, food: null, water: null, place: null, job: null });
  assert.equal(read(msg(6, msg(1, msg(3, float(1, 5), float(2, 100))))).actor, null, 'vital signs without a state');
});
test('food and water are a share of the most there can be', () => {
  const food = (...gauge) => read(msg(6, msg(1, msg(3, ...gauge)), msg(2))).actor.food;
  assert.equal(food(float(1, 50), float(2, 200)), 0.25);
  assert.equal(food(float(2, 100)), 0, 'nothing left');
  assert.equal(food(float(1, 50)), null, 'of how much?');
  assert.equal(food(float(1, 50), float(2, -100)), null);
  assert.deepEqual([food(float(1, 120), float(2, 100)), food(float(1, -1), float(2, 100))], [1, 0]);
  for (const x of [NaN, Infinity]) assert.deepEqual([food(float(1, x), float(2, 100)), food(float(1, 1), float(2, x))], [null, null]);
});
test('a ship says what it knows about its tanks and its landing gear, and no more', () => {
  assert.deepEqual(vehicle(), { name: '', model: '', type: '', landed: null, fuel: null, jumpFuel: null, travel: null });
  const flying = (...flight) => { const { landed, fuel, jumpFuel } = vehicle(msg(8, ...flight)); return [landed, fuel, jumpFuel]; };
  assert.deepEqual(flying(), [null, null, null]);
  assert.deepEqual(flying(msg(1), msg(3)), [false, 0, null], 'in the air, dry, and without a quantum drive');
  assert.deepEqual(flying(msg(3, float(3, 0))), [null, 0, 0], 'a quantum tank that is dry is another thing than none');
  assert.deepEqual(flying(msg(3, float(2, 7), float(3, -7))), [null, 1, 0]);
  assert.deepEqual(flying(msg(3, float(2, NaN), float(3, -Infinity))), [null, null, null]);
  assert.equal(read(msg(3)).vehicle, null);
});
test('quantum travel without a target or a time says so', () => {
  assert.deepEqual(vehicle(msg(13)).travel, { state: '', to: null, seconds: null });
  assert.deepEqual(vehicle(msg(13, msg(4), float(5, 0))).travel, { state: '', to: { id: '', name: '' }, seconds: 0 });
  assert.equal(vehicle(msg(13, float(5, NaN))).travel.seconds, null);
});
test('a job without a step or an end has none, and details that did not come are not empty details', () => {
  assert.deepEqual(actor(msg(7)).job, { revision: 0, details: null });
  assert.deepEqual(actor(msg(7, num(1, 4))).job, { revision: 4, details: null });
  assert.deepEqual(actor(msg(7, num(1, 4), msg(2))).job.details, { id: '', title: '', from: '', step: null, done: 0, total: 0, endsAt: null });
  assert.equal(actor(msg(7, msg(2, msg(4)))).job.details.step, null, 'a step without words');
});
test('a place without names or law is still a place', () => {
  assert.deepEqual(actor(msg(6)).place, { path: [], law: null });
});

// --- Numbers ---
test('a number is exact or null', () => {
  const most = Number.MAX_SAFE_INTEGER;
  assert.deepEqual([actor(num(4, most)).money, actor(num(4, BigInt(most) + 1n)).money], [most, null]);
  for (const n of [-1, -214500, -(2n ** 63n), 2n ** 63n - 1n]) assert.equal(actor(num(4, n)).money, null, String(n));
  assert.equal(num(4, -1).length, 11, 'below zero it takes ten bytes');
  assert.deepEqual(read(msg(1, num(1, 2n ** 64n - 1n), num(2, -5))).header, { sequence: null, time: null });
  assert.equal(actor(msg(7, msg(2, num(7, -1)))).job.details.endsAt, null);
});
test('the digits a small number does not have are not made up', () => {
  for (const x of [0.9, 0.1, 0.82, 0.3333, 1]) assert.equal(vehicle(msg(8, msg(3, float(2, x)))).fuel, x);
  assert.equal(vehicle(msg(13, float(5, 1234.56))).travel.seconds, 1234.56);
});

// --- Text ---
test('text is cut at 300 characters and has no control characters', () => {
  const mode = (s) => read(msg(9, msg(3, s))).game.mode;
  assert.equal(mode('x'.repeat(5000)).length, 300);
  assert.equal(mode('第'.repeat(5000)), '第'.repeat(300));
  assert.equal(mode(`${'x'.repeat(299)}🚀`), 'x'.repeat(299), 'half a character is none');
  assert.equal(mode('Deliver\r\n3/5\tboxes\u0000\u0007\u001b[31m \u202eto\u200b Area\u009f18 '), 'Deliver 3/5 boxes[31m to Area18');
  assert.equal(mode(Buffer.from([0x41, 0xff, 0xc3, 0x42])), 'AB', 'a letter that is broken is left out');
  assert.equal(mode('Größe 第十八区 🚀'), 'Größe 第十八区 🚀');
});
test("the player's name is looked at, and never becomes text", (t) => {
  const made = [];
  const { decode } = TextDecoder.prototype;
  t.mock.method(TextDecoder.prototype, 'decode', function (...a) { const s = decode.apply(this, a); made.push(s); return s; });
  for (const name of ['toString', 'latin1Slice', 'utf8Slice', 'asciiSlice']) { const was = Buffer.prototype[name]; t.mock.method(Buffer.prototype, name, function (...a) { const s = was.apply(this, a); made.push(s); return s; }); }
  const bytes = frame({ ...FULL, player: 'Jackdaw_77' });
  const got = readFrame(bytes);
  assert.equal(got.actor.named, true);
  assert.ok(made.includes('SC_Default'), 'other text does come by here');
  assert.doesNotMatch(JSON.stringify([got, made]), /Jackdaw/);
  assert.equal(readFrame(frame({ actor: { named: false }, player: 'Jackdaw_77' })).actor.named, false);
  assert.equal(readFrame(frame({ actor: {}, player: '' })).actor.named, false);
});

// --- Fields nobody asked for ---
test('what the helper shows nowhere is not read: whether a menu is open, and whether they are in an armistice zone', () => {
  const more = { ...FULL, game: { ...FULL.game, menu: true }, actor: { ...FULL.actor, place: { ...FULL.actor.place, safe: true } } };
  assert.equal(frame(more).length, frame(FULL).length + 4, 'the game does say it');
  assert.deepEqual(readFrame(frame(more)), FULL);
});
test('fields of every kind that the helper does not know are skipped, wherever they are', () => {
  const more = [num(1000, -1), eight(1001), msg(1002, 'something new'), float(1003, 5), msg(1004, varint(3), varint(270), varint(-86942)), group(1005), group(1006, num(1, 1), eight(2), msg(3, 'x'), float(4, 1), group(7, group(7), num(8, 8)))];
  const all = Buffer.concat(more);
  const between = (...parts) => Buffer.concat([all, ...parts.flatMap((p) => [p, all])]);
  const place = (no, id, name) => msg(no, between(msg(1, id), msg(2, name)));
  const got = readFrame(between(
    msg(1, between(num(1, 812), num(2, 1766512345678))),
    msg(3, between(msg(2, between(msg(1, 'Gladius'), msg(2, 'AEGS_Gladius'), num(4, 1), msg(8, between(msg(1, between(num(1, 1))), msg(3, between(float(2, 0.5), float(3, 0.25))))), msg(13, between(num(1, 4), place(4, 'a', 'b'), float(5, 9))))))),
    msg(5, between(msg(1, between(num(1, 6))))),
    msg(6, between(msg(1, between(msg(3, between(float(1, 1), float(2, 2))), msg(4, between(float(2, 2))))), msg(2, between(num(1, 3), num(2, 1), num(4, 7), msg(6, between(place(1, 'c', 'd'), place(2, 'e', 'f'), num(3, 1))), msg(7, between(num(1, 2), msg(2, between(msg(1, 'g'), msg(2, 'h'), msg(3, 'i'), msg(4, between(msg(1, 'j'))), num(5, 1), num(6, 2), num(7, 3))))), num(8, 5), msg(9, 'k'))))),
    msg(9, between(num(1, 3), num(2, 1), msg(3, 'SC_Default'))),
  ));
  assert.deepEqual(got, {
    header: { sequence: 812, time: 1766512345678 }, game: { state: 'playing', mode: 'SC_Default' },
    actor: { named: true, motion: 'seat', role: 'pilot', money: 7, crime: 5, food: 0.5, water: 0, place: { path: [{ id: 'c', name: 'd' }], law: { id: 'e', name: 'f' } }, job: { revision: 2, details: { id: 'g', title: 'h', from: 'i', step: 'j', done: 1, total: 2, endsAt: 3 } } },
    vehicle: { name: 'Gladius', model: 'AEGS_Gladius', type: 'ship', landed: true, fuel: 0.5, jumpFuel: 0.25, travel: { state: 'traveling', to: { id: 'a', name: 'b' }, seconds: 9 } },
    events: ['down'],
  });
});
test('what is said twice counts as said last, and parts of the same thing are put together', () => {
  assert.deepEqual(read(msg(1, num(1, 5)), msg(1, num(2, 6)), msg(1, num(1, 7))).header, { sequence: 7, time: 6 });
  assert.deepEqual(read(msg(6, msg(2, num(4, 100), num(4, 200))), msg(6, msg(1, msg(3, float(2, 10)))), msg(6, msg(2, num(8, 2)), msg(1, msg(3, float(1, 5))))).actor, { ...actor(), money: 200, crime: 2, food: 0.5 });
  assert.deepEqual(actor(msg(6, msg(1, msg(2, 'Stanton'))), msg(6, num(3, 1)), msg(6, msg(1, msg(2, 'Hurston')), msg(2, msg(1, 'a'))), msg(6, msg(2, msg(2, 'b')))).place, { path: [{ id: '', name: 'Stanton' }, { id: '', name: 'Hurston' }], law: { id: 'a', name: 'b' } });
  assert.equal(read(msg(9, num(1, 3), num(1, 77))).game.state, '', 'the last word is one nobody knows');
  assert.equal(actor(msg(9, 'Somebody'), msg(9)).named, false);
  assert.equal(actor(num(4, 5), num(4, 0)).money, 0);
  assert.deepEqual(read(msg(5, msg(1, num(1, 1))), msg(5, msg(1, num(1, 2)), msg(1))).events, ['spawn', 'dead']);
});
test('no list grows without end', () => {
  const path = Array.from({ length: 5000 }, (_, i) => ({ id: `p${i}`, name: '' }));
  const got = readFrame(frame({ actor: { place: { path } }, events: Array(5000).fill('down') }));
  assert.deepEqual(got.actor.place.path.map((p) => p.id), path.slice(0, 12).map((p) => p.id), 'from the star system inwards');
  assert.equal(got.events.length, 64);
});

// --- What can't be read ---
test('a frame that is cut off is no frame, at whatever byte', () => {
  const parts = [frame({ header: FULL.header }), frame({ vehicle: FULL.vehicle }), frame({ events: FULL.events }), frame({ actor: FULL.actor }), frame({ game: FULL.game })];
  const ends = new Set(parts.map((_, i) => parts.slice(0, i).reduce((sum, p) => sum + p.length, 0))); // between two parts it is a shorter frame
  const bytes = frame(FULL);
  assert.deepEqual(Buffer.concat(parts), bytes);
  for (let n = 0; n < bytes.length; n++) {
    if (ends.has(n)) readFrame(bytes.subarray(0, n)); else assert.throws(() => readFrame(bytes.subarray(0, n)), Error, `after ${n} bytes`);
  }
});
test('input that cannot be is turned down', () => {
  const nines = (n, last) => Buffer.from([...Array(n).fill(0xff), last]);
  const nested = (n) => [...Array(n).fill(tag(20, 3)), ...Array(n).fill(tag(20, 4))];
  const bad = {
    'field 0': [num(0, 1)], 'an unknown kind': [tag(5, 6), varint(1)], 'another unknown kind': [tag(5, 7), varint(1)], 'a field number beyond the last': [varint(2n ** 32n), varint(1)],
    'an end without a start': [tag(20, 4)], 'a group with the end of another': [tag(20, 3), tag(21, 4)], 'a group without an end': [tag(20, 3), num(1, 1)], 'a group that ends outside its message': [msg(9, tag(20, 3)), tag(20, 4)],
    'groups in groups in groups': nested(101), 'far too many of them': nested(50000),
    'a length beyond the end': [tag(20, 2), varint(5), Buffer.alloc(4)], 'a huge length': [tag(20, 2), varint(2n ** 63n)], 'a part longer than what it is in': [tag(6, 2), varint(4), msg(2, 'abcdefgh')], 'a number longer than what it is in': [msg(6, tag(2, 2), varint(2), tag(4, 0), varint(150))],
    'a number without an end': [tag(20, 0), nines(20, 0)], 'a number of eleven bytes': [tag(20, 0), nines(10, 1)], 'a number of 65 bits': [tag(20, 0), nines(9, 2)],
    'half a number': [tag(20, 0), Buffer.from([0x80])], 'half a float': [tag(20, 5), Buffer.alloc(3)], 'half of eight bytes': [tag(20, 1), Buffer.alloc(7)],
    'money as text': [msg(6, msg(2, msg(4, '5')))], 'a name as a number': [msg(9, num(3, 5))], 'fuel as a whole number': [msg(3, msg(2, msg(8, msg(3, num(2, 1)))))], 'a place as a number': [msg(6, msg(2, num(6, 1)))],
  };
  for (const [name, parts] of Object.entries(bad)) assert.throws(() => read(...parts), (err) => err.constructor === Error, name); // turned down, not fallen over
  for (const parts of [nested(100), [tag(20, 0), nines(9, 1)]]) assert.equal(read(...parts).actor, null, 'as deep and as large as it may be');
});
test('nothing is read past the end, even when the bytes there would fit', () => {
  const bytes = frame(FULL);
  const roomy = new Uint8Array(bytes.length + 200).fill(0x08);
  roomy.set(bytes, 100);
  assert.deepEqual(readFrame(roomy.subarray(100, 100 + bytes.length)), FULL, 'and it need not be a Buffer');
  assert.throws(() => readFrame(roomy.subarray(100, 100 + bytes.length - 1)));
});
test('a frame may be large, but not without end', () => {
  const large = Buffer.concat([frame(FULL), msg(4, Buffer.alloc(LIMIT - frame(FULL).length - 4))]);
  assert.equal(large.length, LIMIT);
  assert.deepEqual(readFrame(large), FULL);
  assert.throws(() => readFrame(Buffer.concat([large, num(1000, 1)])));
  assert.equal(LIMIT, 1048576);
});
test('a frame made to keep the helper busy is through in a moment', () => {
  const many = (one) => Buffer.concat(Array(Math.floor(LIMIT / one.length)).fill(one));
  const start = performance.now();
  for (const one of [num(20, 1), msg(5, msg(1)), msg(6, msg(2, msg(6, msg(1)))), msg(9, msg(3, 'x'.repeat(2000))), group(20, group(20))]) readFrame(many(one));
  assert.ok(performance.now() - start < 5000, `took ${Math.round(performance.now() - start)} ms`);
});

/** Is this what `readFrame` promises, whatever came in? */
function sound(f) {
  const kind = (x, ...kinds) => kinds.includes(x === null ? 'null' : typeof x);
  const count = (x) => x === null || (Number.isSafeInteger(x) && x >= 0);
  const share = (x) => x === null || (x >= 0 && x <= 1);
  const text = (x) => typeof x === 'string' && x.length <= 300 && !/[\p{Cc}\uFFFD]/u.test(x) && x.isWellFormed();
  const place = (x) => text(x.id) && text(x.name);
  const { header: h, game: g, actor: a, vehicle: v } = f;
  return count(h.sequence) && count(h.time) && ['', 'menu', 'loading', 'playing'].includes(g.state) && text(g.mode)
    && (a === null || (kind(a.named, 'boolean') && ['', 'foot', 'eva', 'seat'].includes(a.motion) && ['', 'pilot', 'gunner', 'crew'].includes(a.role) && count(a.money) && count(a.crime) && share(a.food) && share(a.water)
      && (a.place === null || (a.place.path.length <= 12 && a.place.path.every(place) && (a.place.law === null || place(a.place.law))))
      && (a.job === null || (count(a.job.revision) && (a.job.details === null || (({ id, title, from, step, done, total, endsAt }) => [id, title, from].every(text) && (step === null || text(step)) && [done, total, endsAt].every(count))(a.job.details))))))
    && (v === null || (text(v.name) && text(v.model) && ['', 'ship', 'ground', 'gravlev', 'boat'].includes(v.type) && kind(v.landed, 'boolean', 'null') && share(v.fuel) && share(v.jumpFuel)
      && (v.travel === null || (['', 'off', 'idle', 'aligning', 'traveling', 'cooldown'].includes(v.travel.state) && (v.travel.to === null || place(v.travel.to)) && (v.travel.seconds === null || Number.isFinite(v.travel.seconds))))))
    && f.events.length <= 64 && f.events.every((e) => ['spawn', 'dead', 'seat', 'unseat', 'respawn', 'down'].includes(e));
}
test('ten thousand frames that are damaged or made of nothing are read or turned down, and never come out as something else', () => {
  let seed = 20261223;
  const any = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 2 ** 32) * n); };
  const good = [frame(FULL), frame({ actor: FULL.actor }), frame({ vehicle: FULL.vehicle, events: FULL.events }), Buffer.concat([frame(FULL), group(40, num(1, 5)), frame(FULL)])];
  const ways = [
    (b) => { for (let i = any(4); i >= 0; i--) b[any(b.length)] = any(256); return b; }, // some bytes are others
    (b) => { b[any(b.length)] ^= 1 << any(8); return b; }, // one bit
    (b) => b.subarray(0, any(b.length)), // cut off
    (b) => { const at = any(b.length); return Buffer.concat([b.subarray(0, at), b.subarray(at + 1 + any(9))]); }, // a piece is missing
    (b) => { const at = any(b.length); return Buffer.concat([b.subarray(0, at), Buffer.from(Array.from({ length: any(12) }, () => any(256))), b.subarray(at)]); }, // a piece too many
    (b) => { const at = any(b.length); return Buffer.concat([b.subarray(at), b.subarray(0, at)]); }, // back to front
    () => Buffer.from(Array.from({ length: any(200) }, () => any(256))), // nothing but noise
    () => Buffer.concat(Array.from({ length: 1 + any(8) }, () => msg(1 + any(12), Buffer.from(Array.from({ length: any(20) }, () => any(256)))))), // noise in the right place
  ];
  let [read_, turned] = [0, 0];
  for (let i = 0; i < 10000; i++) {
    const bytes = ways[i % ways.length](Buffer.from(good[any(good.length)]));
    let got;
    try { got = readFrame(bytes); } catch (err) { assert.equal(err.constructor, Error, `${err.stack}\n${bytes.toString('hex')}`); turned++; continue; }
    assert.ok(sound(got), `${JSON.stringify(got)}\n${bytes.toString('hex')}`);
    read_++;
  }
  assert.ok(read_ > 1000 && turned > 1000, `${read_} read and ${turned} turned down, so both ways were tried`);
});
