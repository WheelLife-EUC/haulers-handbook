'use strict';
// Splitting the money: who gets what, who sends what to whom, and what is kept of it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { MOST, splitOf, read, chatOf } = require('../src/data/split');
const { createService } = require('../src/service');
const { NOW } = require('./fixture.cjs');
const { world } = require('./world.cjs');
const temp = require('./temp.cjs');

const person = (name, paid = 0, share = 1) => ({ name, paid, share });
const split = (came, people, more = {}) => ({ came, people, holder: people[0]?.name ?? null, cut: null, ...more });
const dues = (s) => Object.fromEntries(splitOf(s).people.map((p) => [p.name, p.due]));
const sends = (s) => splitOf(s).payments.map((p) => `${p.from} > ${p.to} ${p.sum}`);

test('everyone gets back what they paid, then the rest is shared', () => {
  const s = split(1000000, [person('Kai', 100000), person('Rhea', 40000), person('Ivo')]);
  const x = splitOf(s);
  assert.deepEqual([x.costs, x.rest], [140000, 860000]);
  assert.deepEqual(dues(s), { Kai: 386668, Rhea: 326666, Ivo: 286666 }); // two aUEC of rounding stay with Kai, who holds it
  assert.deepEqual(sends(s), ['Kai > Rhea 326666', 'Kai > Ivo 286666']);
});
test('by shares, and with a cut for the ship before the rest is shared', () => {
  assert.deepEqual(dues(split(600, [person('Kai', 0, 2), person('Rhea', 0, 1.5), person('Ivo', 0, 0.5)])), { Kai: 300, Rhea: 225, Ivo: 75 });
  assert.deepEqual(dues(split(1000, [person('Kai'), person('Rhea')], { cut: { who: 'Rhea', percent: 20 } })), { Kai: 400, Rhea: 600 });
});
test('when more was paid than came in, the loss is shared the same way', () => {
  const s = split(100, [person('Kai'), person('Rhea', 400), person('Ivo')]); const x = splitOf(s);
  assert.deepEqual([x.rest, dues(s)], [-300, { Kai: -100, Rhea: 300, Ivo: -100 }]);
  assert.deepEqual(sends(s).sort(), ['Ivo > Rhea 100', 'Kai > Rhea 200']); // Kai holds the 100 and gives them on with their own part
});
test('nobody sends anything when nothing is owed, and one alone or nobody has nothing to split', () => {
  assert.deepEqual(sends(split(0, [person('Kai', 50), person('Rhea', 50)])), []);
  assert.deepEqual([splitOf(split(500, [person('Kai')])).payments, splitOf(split(500, [])).people], [[], []]);
  assert.deepEqual(splitOf(split(null, [person('Kai'), person('Rhea')])).payments, []);
});
test('the holder who is not among the people is the first of them', () => {
  assert.equal(splitOf({ ...split(10, [person('Kai'), person('Rhea')]), holder: 'Nobody' }).holder, 'Kai');
});

/** Numbers that are the same on every run. */
const dice = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
test('whatever is typed in: the sums add up, everybody ends with exactly their due, and nobody can do it with fewer payments', () => {
  const roll = dice(7); const upTo = (n) => Math.floor(roll() * n);
  for (let round = 0; round < 1500; round++) {
    const many = 2 + upTo(round % 10 ? 5 : MOST - 1);
    const large = 10 ** (1 + upTo(11));
    const people = Array.from({ length: many }, (_, i) => person(`P${i}`, upTo(2) ? upTo(large) : 0, [1, 1, 0.5, 1.5, 2, 3.25][upTo(6)]));
    const s = { came: upTo(4) ? upTo(large * 2) : 0, people, holder: `P${upTo(many)}`, cut: upTo(3) ? null : { who: `P${upTo(many)}`, percent: upTo(101) } };
    const x = splitOf(s); const total = (list, of) => list.reduce((n, p) => n + of(p), 0);
    assert.equal(total(x.people, (p) => p.due), s.came);
    assert.equal(x.rest, s.came - total(people, (p) => p.paid));
    const has = new Map(people.map((p) => [p.name, p.name === s.holder ? s.came : 0]));
    for (const p of x.payments) { assert.ok(Number.isSafeInteger(p.sum) && p.sum > 0 && p.from !== p.to); has.set(p.from, has.get(p.from) - p.sum); has.set(p.to, has.get(p.to) + p.sum); }
    for (const p of x.people) { assert.equal(has.get(p.name), p.due); assert.ok(Number.isSafeInteger(p.due)); }
    // rounding: nobody but the holder is off by as much as one aUEC, and the holder never gets less than their part
    const weight = total(people, (p) => p.share); const cut = s.cut?.percent ?? 0;
    for (const p of x.people) { const exact = p.paid + (x.rest * ((100 - cut) * p.share / weight + (s.cut?.who === p.name ? cut : 0))) / 100; const off = p.due - exact; assert.ok(p.name === s.holder ? off > -0.01 && off < many : off > -1.01 && off < 0.01, `${p.name} ${off}`); }
    if (many <= 5) assert.equal(x.payments.length, fewest(x.people.map((p) => p.due - (p.name === s.holder ? s.came : 0))));
  }
});
/** By trying: the most groups that settle among themselves, each needs one payment less than it has people. */
function fewest(all) {
  const open = all.filter(Boolean);
  const groups = (rest) => { if (!rest.length) return 0; const [first, ...others] = rest; let best = -Infinity; for (let m = 0; m < 2 ** others.length; m++) { const mine = others.filter((_, i) => m & (1 << i)); if (first + mine.reduce((a, b) => a + b, 0) === 0) best = Math.max(best, 1 + groups(others.filter((_, i) => !(m & (1 << i))))); } return best; };
  return open.length - Math.max(0, groups(open));
}

test('the text for the chat is one line of plain sentences', () => {
  const s = split(1000000, [person('Kai', 100000), person('Rhea'), person('Ivo')]);
  assert.equal(chatOf(s), '1,000,000 aUEC came in, 100,000 were costs, 900,000 are shared. Kai pays Rhea 300,000. Kai pays Ivo 300,000. Kai keeps 400,000.');
  assert.equal(chatOf(split(100, [person('Kai'), person('Rhea', 400)])), '100 aUEC came in, 400 were costs, so 300 are lost and shared. Kai pays Rhea 250.');
  assert.equal(chatOf(split(900, [person('Kai'), person('Rhea')])), '900 aUEC came in and are shared. Kai pays Rhea 450. Kai keeps 450.');
});
test('what is saved is put right: names once, no more people than fit, sums that are sums', () => {
  const x = read({ came: 12.4, people: [{ name: ' Kai ', paid: '5', share: 0 }, { name: 'kai' }, { name: '' }, { name: 'x'.repeat(99), paid: -3 }, ...Array.from({ length: 20 }, (_, i) => ({ name: `P${i}` }))], holder: 'gone', cut: { who: 'P0', percent: 120 } });
  assert.deepEqual([x.came, x.people.length, x.people[0], x.people[1].name.length, x.people[1].paid], [12, MOST, { name: 'Kai', paid: 0, share: 1 }, 30, 0]);
  assert.deepEqual([x.holder, x.cut], ['Kai', null]);
  assert.deepEqual([read(null), read([]), read({ came: -1, people: 'no' })], [null, null, { came: null, people: [], holder: null, cut: null }]);
});

// --- In the helper ---
const start = (dir) => createService({ dir, now: () => NOW, net: { refresh: async () => [], pricePast: async () => null }, data: world() });
test('the split in hand and the finished ones survive a restart, and what was deleted can be put back', () => {
  const dir = temp(); let { api } = start(dir);
  assert.deepEqual([api.split().people, api.split().done, api.split().names], [[], [], []]);
  api.splitPut(split(1000, [person('Kai'), person('Rhea', 100)]));
  ({ api } = start(dir));
  const x = api.split();
  assert.deepEqual([x.came, x.people.map((p) => p.due), x.payments, x.ready], [1000, [450, 550], [{ from: 'Kai', to: 'Rhea', sum: 550 }], true]);
  const { id } = api.addSplit();
  assert.deepEqual([api.split().people, api.split().came, api.split().names, api.split().done.length], [[], null, ['Kai', 'Rhea'], 1]);
  const { text, at, people } = api.split().done[0];
  assert.deepEqual([text, at, people.map((p) => p.name)], ['1,000 aUEC came in, 100 were costs, 900 are shared. Kai pays Rhea 550. Kai keeps 450.', NOW, ['Kai', 'Rhea']]);
  const line = api.splitDrop(id);
  assert.deepEqual([api.split().done, api.split().names], [[], []]);
  api.splitBack(line);
  assert.equal(api.split().done.length, 1);
  api.splitAgain(id);
  assert.deepEqual([api.split().came, api.split().people], [null, [{ name: 'Kai', paid: 0, share: 1, part: 0, due: 0 }, { name: 'Rhea', paid: 0, share: 1, part: 0, due: 0 }]]);
});
test('a split without money or with one person alone cannot be finished', () => {
  const { api } = start(temp());
  api.splitPut(split(1000, [person('Kai')]));
  assert.throws(() => api.addSplit(), /two people/);
  api.splitPut(split(null, [person('Kai'), person('Rhea')]));
  assert.throws(() => api.addSplit(), /came in/);
});
test('the last twenty finished ones are kept', () => {
  const { api } = start(temp());
  for (let i = 1; i <= 23; i++) { api.splitPut(split(i, [person('Kai'), person('Rhea')])); api.addSplit(); }
  assert.deepEqual([api.split().done.length, api.split().done[0].came], [20, 23]);
});
