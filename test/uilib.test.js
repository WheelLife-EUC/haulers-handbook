'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const lib = (name) => import(pathToFileURL(path.join(__dirname, '..', 'src', 'ui', 'lib', name)));
let f; let p;
before(async () => { f = await lib('format.mjs'); p = await lib('price.mjs'); });
const MIN = 60000; const HOUR = 60 * MIN; const DAY = 24 * HOUR;

test('numbers read easily', () => {
  assert.equal(f.num(14845), '14,845');
  assert.equal(f.num(0.354), '0.35');
  assert.equal(f.num(1234.56), '1,235');
  assert.equal(f.num(null), '');
  assert.equal(f.num('not a number'), '');
  assert.equal(f.signed(12), '+12');
  assert.equal(f.signed(-3), '-3');
  assert.equal(f.percent(0.18), '18%');
});
test('ages are short and never in the future', () => {
  const now = 1e12;
  assert.equal(f.ago(null, now), 'no date');
  assert.equal(f.ago(now + HOUR, now), 'just now');
  assert.equal(f.ago(now + 30 * DAY, now), 'at an unknown time', 'saved while the clock of the PC was wrong');
  assert.equal(f.ago(now - 5 * MIN, now), '5 min ago');
  assert.equal(f.ago(now - HOUR, now), '1 hour ago');
  assert.equal(f.ago(now - 59 * DAY, now), '59 days ago');
  assert.equal(f.ago(now - 60 * DAY, now), '2 months ago');
  assert.equal(f.ago(now - 100 * DAY, now), '3 months ago');
  assert.equal(f.ago(now - 800 * DAY, now), '2 years ago');
});
test('days are counted by the calendar, as the panel does, so both say the same about one report', () => {
  const now = new Date(2026, 11, 24, 8, 30).getTime();
  const at = (days, hour) => f.ago(new Date(2026, 11, 24 - days, hour).getTime(), now);
  assert.deepEqual([at(0, 1), at(1, 23), at(1, 1), at(2, 23), at(2, 1), at(5, 20), at(59, 23)], ['7 hours ago', '9 hours ago', '1 day ago', '2 days ago', '2 days ago', '5 days ago', '59 days ago']);
  for (let day = 0; day < 365; day++) for (const h of [24, 24.6, 25]) { const then = new Date(2026, 0, 1 + day, 23, 50).getTime(); assert.match(f.ago(then - h * HOUR, then), /^1 day ago$/, `${h} hours before the end of day ${day}, when the clocks change too`); }
});
test('how often something turns up is short, and never reads as never or always when it is not', () => {
  assert.equal(f.share(29.7), '30%');
  assert.equal(f.share(2), '2%');
  assert.equal(f.share(0.14), '0.1%');
  assert.equal(f.share(99.86), '99%');
  assert.equal(f.share(100), '100%');
  assert.equal(f.share(null), '');
});
test('names are listed the way people say them', () => {
  assert.equal(f.and([]), '');
  assert.equal(f.and(['ice']), 'ice');
  assert.equal(f.and(['ice', 'granite', 'basalt']), 'ice, granite and basalt');
});
test('a bare date is that day in every time zone', () => assert.equal(f.day('2026-12-23'), 'December 23, 2026'));
test('where the numbers are from is said in words, with or without news from the game files', () => {
  const update = { patch: '5.0.0', channel: 'HOTFIX', build: '5.0.205.51942', date: '2026-12-23', newer: true };
  const ahead = f.patchWords({ game: '5.0.0', wiki: '4.10.3-LIVE.13165946', update });
  assert.equal(ahead.short, 'Data from patch 5.0.0');
  assert.match(ahead.long, /from patch 5\.0\.0 \(hotfix of December 23, 2026\)\. .* still from 4\.10\.3, until the wiki catches up\.$/);
  for (const old of [null, { ...update, newer: false }]) assert.equal(f.patchWords({ game: '4.10.3', wiki: '4.10.3-LIVE.1', update: old }).long, 'Stats, blueprints and jobs are from patch 4.10.3, the newest the wiki has.');
  assert.match(f.patchWords({ game: '5.0.0', wiki: '4.10.3-LIVE.1', update: null }).long, /The game itself is on 5\.0\.0\.$/);
  assert.equal(f.patchWords({ game: null, wiki: null }).short, '');
});
test('stretches of time', () => {
  assert.equal(f.span(0), '0 min');
  assert.equal(f.span(4 * MIN + 1), '5 min');
  assert.equal(f.span(HOUR), '1 h');
  assert.equal(f.span(72 * MIN), '1 h 12 min');
  assert.equal(f.minutes(null), '');
});
const o = (price, old = false) => ({ price, shop: `Shop ${price}`, old });
test('the price line groups shops with nearly the same price and knows which are old', () => {
  const line = p.dotsFor([o(100), o(101), o(200), o(150, true)]);
  assert.equal(line.low, 100);
  assert.equal(line.high, 200);
  assert.deepEqual(line.dots.map((d) => d.offers.length).sort(), [1, 1, 2]);
  assert.deepEqual(line.dots.filter((d) => d.old).map((d) => d.at), [50]);
});
test('the price line copes with one price, no price and nothing at all', () => {
  assert.equal(p.dotsFor([]), null);
  assert.equal(p.dotsFor([{ price: 0 }]), null);
  assert.equal(p.dotsFor([{ price: 5 }, { price: 5 }]).dots.length, 1);
});
test('the best offer is marked even when an old report was higher', () => {
  const line = p.dotsFor([o(1932), o(1931), o(2672, true), o(2500, true)]);
  assert.deepEqual(line.dots.map((d) => [Math.round(d.at), d.best, d.old]), [[0, true, false], [77, false, true], [100, false, true]]);
});
test('dots keep far enough apart not to cover each other, and the ends stay at the ends', () => {
  const line = p.dotsFor(Array.from({ length: 101 }, (_, i) => o(200 - i)));
  const at = line.dots.map((d) => d.at);
  assert.equal(at[0], 0);
  assert.equal(at.at(-1), 100);
  assert.ok(at.every((x, i) => !i || x - at[i - 1] >= 3.2), at.join());
  assert.equal(line.dots.flatMap((d) => d.offers).length, 101);
});
test('what is written under the line', () => {
  const says = (list) => p.lineWords(p.dotsFor(list));
  assert.deepEqual(says([o(5)]), { middle: 'the only price reported', at: 50 });
  assert.deepEqual(says([o(5), o(5)]), { middle: 'both places pay the same', at: 50 });
  assert.deepEqual(says([o(5), o(5), o(5)]), { middle: 'all 3 places pay the same', at: 50 });
  assert.deepEqual(says([o(12000), o(7200)]), { left: '7,200', right: 'best 12,000', best: 'right' });
  assert.deepEqual(says([o(1932), o(2672, true)]), { left: 'best 1,932', right: '2,672, but old', best: 'left' });
  assert.deepEqual(says([o(150), o(100), o(200, true)]), { left: '100', middle: 'best 150', at: 50, right: '200, but old', best: 'middle' });
  assert.deepEqual(says([o(6600, true), o(1148, true)]), { left: '1,148', right: 'newest 6,600', best: 'right' });
});
test('words that would run into each other are left out', () => {
  assert.equal(p.lineWords(p.dotsFor([o(190), o(100), o(200, true)])).right, undefined);
  assert.equal(p.lineWords(p.dotsFor([o(110), o(100), o(200, true)])).left, undefined);
});
test('stock and room are said in words', () => {
  assert.equal(p.room({ stockCode: 7, demand: 5 }), 'full, buys nothing now');
  assert.equal(p.room({ stockCode: 2, demand: 434 }), 'room for 434 SCU');
  assert.equal(p.room({ demand: null }), null);
  assert.equal(p.stock({ stockCode: 1, stock: 0 }), 'sold out');
  assert.equal(p.stock({ stock: 265 }), '265 SCU in stock');
  assert.equal(p.stock({}), null);
});
test('a shop is told as the place to fly to, then the counter, without saying anything twice', () => {
  const at = (shop, place) => { const s = p.spot({ shop, place }); return s.counter ? `${s.place} | ${s.counter}` : s.place; };
  assert.equal(at('Admin - ARC-L4', 'ARC-L4 Faint Glen Station, ArcCorp'), 'ARC-L4 Faint Glen Station, ArcCorp | Admin office');
  assert.equal(at('Armor - Everus Harbor', 'Everus Harbor, Hurston'), 'Everus Harbor, Hurston | Armor');
  assert.equal(at('TDD - Trade and Development Division - Cloudview Center - Orison', 'Orison, Crusader'), 'Orison, Crusader | TDD, Cloudview Center');
  assert.equal(at('Devlin Scrap and Salvage', 'Devlin Scrap & Salvage, Euterpe'), 'Devlin Scrap & Salvage, Euterpe');
  assert.equal(at('Fallow Field', 'Fallow Field, Pyro IV'), 'Fallow Field, Pyro IV');
  assert.equal(at('Live Fire Weapons- Nyx Gateway (Pyro)', 'Nyx Gateway (Pyro)'), 'Nyx Gateway (Pyro) | Live Fire Weapons');
  assert.equal(at('Cargo Services - Checkmate', 'Checkmate Station, Monox'), 'Checkmate Station, Monox | Cargo Services');
  assert.equal(at('Admin - GrimHEX', 'Green Imperial Housing Exchange, Yela'), 'Green Imperial Housing Exchange, Yela | Admin office, GrimHEX');
  assert.equal(at('Traveler Rentals - Cargo Center - Nyx Gateway (Stanton)', 'Nyx Gateway (Stanton)'), 'Nyx Gateway (Stanton) | Traveler Rentals, Cargo Center');
  assert.equal(at('Shubin Mining Facility SM0-13', 'Shubin Mining Facility SM0-13, MicroTech'), 'Shubin Mining Facility SM0-13, MicroTech');
  assert.equal(at('Dumper\'s Depot', null), "Dumper's Depot");
  assert.equal(at(null, null), 'Place not listed');
});
test('the settings take every look of the panel and no other, and each brings its own stylesheet', async () => {
  const { LOOKS } = await lib('../looks/index.mjs');
  const { createSettings, DEFAULTS } = require('../src/settings');
  const ui = path.join(__dirname, '..', 'src', 'ui');
  const settings = createSettings(path.join(require('./temp.cjs')(), 'settings.json'));
  const names = Object.keys(LOOKS);
  assert.deepEqual(names, ['slim', 'price', 'drawing']);
  assert.deepEqual(names.map((look) => [settings.set({ look }).look, typeof LOOKS[look].draw]), names.map((look) => [look, 'function']));
  assert.deepEqual(fs.readdirSync(path.join(ui, 'looks')).filter((name) => name.endsWith('.css')).sort(), names.map((name) => `${name}.css`).sort());
  const page = fs.readFileSync(path.join(ui, 'panel.html'), 'utf8');
  assert.ok(page.includes(`<link id="look" rel="stylesheet" href="looks/${DEFAULTS.look}.css">`), 'the page comes with the first one, so that the first card need not wait');
  assert.ok(page.includes(`content="default-src 'none'; script-src 'self'; style-src 'self'"`), 'nothing from anywhere else');
});
test('no look has a style in its markup, or puts data in as markup', () => {
  const ui = path.join(__dirname, '..', 'src', 'ui');
  const files = ['panel.html', 'panel.mjs', ...fs.readdirSync(path.join(ui, 'looks')).map((name) => path.join('looks', name))];
  for (const name of files) assert.doesNotMatch(fs.readFileSync(path.join(ui, name), 'utf8'), /innerHTML|insertAdjacentHTML|outerHTML|<style|\sstyle="|setAttribute\('style|https?:\/\/(?!www\.w3\.org\/)/, name);
});
