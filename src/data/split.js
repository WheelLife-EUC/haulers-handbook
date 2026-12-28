'use strict';
// Splitting what came in among those who came along: first everybody gets back what they paid, then the rest is shared, and a loss is shared the same way.
// All sums are whole aUEC. What the rounding leaves over goes to the one who holds the money, so the parts always add up to what came in.

const MOST = 12; // people
const KEEP = 20; // finished ones
const NAME = 30; // letters
const LARGEST = 1e12; // aUEC, so that no sum of them is too large to be exact
const SHARES = 100; // the most one person can have

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const total = (list, of) => list.reduce((n, x) => n + of(x), 0);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const sumOf = (v) => (Number.isFinite(v) && v >= 0 ? Math.min(LARGEST, Math.round(v)) : null);
const said = (n) => Math.abs(n).toLocaleString('en-US');

/** One that was saved or typed in, put right. Each name stands once: it is how the others know who is meant. Null if it is none at all. */
function read(x) {
  if (!isObject(x)) return null;
  const people = [];
  for (const p of Array.isArray(x.people) ? x.people : []) {
    const name = typeof p?.name === 'string' ? p.name.trim().replace(/\s+/g, ' ').slice(0, NAME).trim() : '';
    if (name && people.length < MOST && !people.some((o) => same(o.name, name))) people.push({ name, paid: sumOf(p.paid) ?? 0, share: Number.isFinite(p.share) && p.share >= 0.01 ? Math.min(SHARES, Math.round(p.share * 100) / 100) : 1 });
  }
  const who = (name) => (typeof name === 'string' && people.find((p) => same(p.name, name))?.name) || null;
  const owner = who(x.cut?.who); const percent = Math.round(x.cut?.percent);
  return { came: sumOf(x.came), people, holder: who(x.holder) ?? people[0]?.name ?? null, cut: owner && percent > 0 && percent <= 100 ? { who: owner, percent } : null };
}
/** A finished one, with when that was. */
function readDone(x, now) {
  const it = read(x);
  return it && it.came !== null && it.people.length > 1 && typeof x.id === 'string' && x.id && x.at > 0 && x.at <= now + 60000 ? { id: x.id, at: x.at, ...it } : null;
}

/** The part of `rest` for so much of the whole, rounded down also below nothing. In whole numbers all the way: such products are too large for others. */
function partOf(rest, weight, whole) { const [a, b] = [BigInt(rest) * BigInt(weight), BigInt(whole)]; const n = a / b; return Number(a % b < 0n ? n - 1n : n); }

/** The fewest payments after which everybody has their own: `open` is [{ name, owed }], what each still gets (or gives, below nothing), together 0. People who come out even among themselves settle there, and each such group saves one. */
function settle(open) {
  const list = open.filter((x) => x.owed !== 0); const all = 2 ** list.length;
  const sums = new Array(all).fill(0); const groups = new Int8Array(all); const last = new Int8Array(all);
  for (let set = 1; set < all; set++) {
    const low = 31 - Math.clz32(set & -set); sums[set] = sums[set & (set - 1)] + list[low].owed;
    groups[set] = -1;
    for (let i = 0; i < list.length; i++) if (set & (1 << i) && groups[set ^ (1 << i)] > groups[set]) { groups[set] = groups[set ^ (1 << i)]; last[set] = i; }
    if (sums[set] === 0) groups[set]++;
  }
  const payments = []; let group = [];
  const close = () => {
    const [givers, takers] = [group.filter((x) => x.owed < 0), group.filter((x) => x.owed > 0)].map((some) => some.map((x) => ({ name: x.name, left: Math.abs(x.owed) })).sort((a, b) => b.left - a.left));
    while (givers.length && takers.length) {
      const [from, to] = [givers[0], takers[0]]; const sum = Math.min(from.left, to.left);
      payments.push({ from: from.name, to: to.name, sum }); from.left -= sum; to.left -= sum;
      if (!from.left) givers.shift(); if (!to.left) takers.shift();
    }
    group = [];
  };
  for (let set = all - 1; set > 0; set ^= 1 << last[set]) { if (sums[set] === 0) close(); group.push(list[last[set]]); }
  close();
  return payments;
}

/** Who gets what: { came, costs, rest, holder, people: [{ …, part, due }], payments: [{ from, to, sum }] }. `part` is somebody's part of the rest, `due` that with what they paid. As long as nobody said what came in, all of it is 0. */
function splitOf(x) {
  const it = read(x); const { people, cut, holder } = it;
  const costs = total(people, (p) => p.paid);
  if (it.came === null || !people.length) return { ...it, costs, rest: 0, people: people.map((p) => ({ ...p, part: 0, due: 0 })), payments: [] };
  const rest = it.came - costs; const shares = total(people, (p) => Math.round(p.share * 100)); const percent = cut?.percent ?? 0;
  const parts = people.map((p) => (p.name === holder ? 0 : partOf(rest, (100 - percent) * Math.round(p.share * 100) + (p.name === cut?.who ? percent * shares : 0), 100 * shares)));
  const left = rest - total(parts, (n) => n);
  const got = people.map((p, i) => { const part = p.name === holder ? left : parts[i]; return { ...p, part, due: p.paid + part }; });
  const order = [...got].sort((a, b) => (b.name === holder) - (a.name === holder));
  const payments = settle(order.map((p) => ({ name: p.name, owed: p.due - (p.name === holder ? it.came : 0) }))).sort((a, b) => got.findIndex((p) => p.name === a.to) - got.findIndex((p) => p.name === b.to));
  return { ...it, costs, rest, people: got, payments };
}

/** The same as a line for the chat. One line: a chat takes no second one. */
function chatOf(x) {
  const { came, costs, rest, holder, people, payments } = splitOf(x); const keeps = people.find((p) => p.name === holder)?.due ?? 0;
  if (came === null || people.length < 2) return '';
  const what = !costs ? `${said(came)} aUEC came in and are shared.` : rest < 0 ? `${said(came)} aUEC came in, ${said(costs)} were costs, so ${said(rest)} are lost and shared.` : `${said(came)} aUEC came in, ${said(costs)} were costs, ${rest ? `${said(rest)} are shared` : 'nothing is left to share'}.`;
  return [what, ...payments.map((p) => `${p.from} pays ${p.to} ${said(p.sum)}.`), keeps > 0 && `${holder} keeps ${said(keeps)}.`].filter(Boolean).join(' ');
}

module.exports = { MOST, KEEP, NAME, LARGEST, read, readDone, splitOf, chatOf };
