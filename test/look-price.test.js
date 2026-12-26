'use strict';
// The looks on the real page of the panel, most of all the "Price card", because only a real page knows what fits on a card. What every look has to say is tested in gamepages.test.js.
// This file starts itself once more, in Electron. There it draws in a window that is never shown. Nothing is ever connected to.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

if (process.versions.electron) return inWindow(process.argv.at(-1));

test('in the window of the panel', { timeout: 70000 }, async (t) => {
  let file = null;
  try { file = require('electron'); } catch { /* never downloaded */ }
  if (!file || !fs.existsSync(file)) return t.skip('Electron is not installed');
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE; // some editors set it, and then Electron is only Node
  const out = await new Promise((resolve) => {
    const child = require('node:child_process').spawn(file, [__filename, require('./temp.cjs')()], { env, windowsHide: true, timeout: 60000 });
    let text = '';
    child.stdout.on('data', (d) => { text += d; });
    child.on('error', () => resolve(''));
    child.on('close', () => resolve(text));
  });
  if (!out.trim()) return t.skip('Electron could not start here');
  for (const [, scene] of out.matchAll(/^SCENE (.*)$/gm)) { const { name, wrong } = JSON.parse(scene); await t.test(name, () => assert.equal(wrong, null, wrong)); }
  assert.match(out, /^THROUGH$/m, out);
});

/** What this file is in Electron: the scenes, and the program that runs them and says how each went. */
async function inWindow(dir) {
  const DAY = 86400000;
  const KEY = 'Ctrl + Alt + K';
  const OPEN = { stays: 12000 }; // the key asked for it
  const offer = (price, place, more) => ({ price, place, shop: 'Admin', system: 'Stanton', terminalId: price, updatedAt: Date.now() - 2 * DAY, old: false, stockCode: 3, demand: null, stock: null, ...more });
  const [FULL, OUT] = [{ stockCode: 7 }, { stockCode: 1 }];
  const THING = { id: 'boot', kind: 'item', name: 'Old Boot', line: 'Footwear', illegal: false, sell: [], sells: 0, offers: [], usualSell: null, here: null, piece: null, buy: null, rent: null, profit: null, glance: [], stats: [], risks: [], notes: [] };
  const [BEST, NEXT, LAST] = [offer(12000, 'ARC-L4 Faint Glen Station, ArcCorp', { demand: 434 }), offer(11000, 'ARC-L3 Modern Express Station, ArcCorp'), offer(9000, 'Area 18, ArcCorp', { shop: 'TDD' })];
  const CARGO = { ...THING, id: 'cargo', kind: 'commodity', name: 'Agricium', line: 'Cargo, metal', sells: 3, usualSell: 9400, sell: [BEST, NEXT, LAST], buy: offer(6840, 'Endgame, Pyro IV', { system: 'Pyro', stock: 35 }), profit: 5160 };
  const HERE = offer(10000, 'Everus Harbor, Hurston', { demand: 66 });
  const GUN = { ...THING, id: 'gun', name: 'P4-AR Rifle', line: 'Personal weapon', buy: offer(4138, 'Orbituary, Bloom', { shop: 'Guns', system: 'Pyro' }) };
  const SHIP = { ...THING, id: 'ship', kind: 'ship', name: 'Vulture', line: 'Light salvage' };
  const JOB = { id: 'job', kind: 'mission', name: 'Freight for Levski', line: 'Covalex, hauling', illegal: false, pay: '9,000 aUEC', can: 'yes', says: 'You can take this job', miss: null, tips: [] };
  const LONG = 'Cargo Hauling Opportunity with the Ling Family for Somebody Who Knows the Way to Levski'; // never one line, however narrow its letters
  const named = (names, more) => names.map((name) => ({ ...THING, ...more, id: name, name }));

  // --- What the scenes ask the page for ---
  /** The card as it stands there: all its words, its parts from top to bottom, and the rows of a list. */
  function seen() {
    const root = document.getElementById('card');
    const words = (el) => [...el.childNodes].map((n) => (n.nodeType === 3 ? n.data : words(n))).join(' ').replace(/\s+/g, ' ').replace(/ (?=[,.:])/g, '').trim();
    const box = root.getBoundingClientRect();
    const part = (el) => {
      const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const [spots, sizes] = [[], []];
      while (texts.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(texts.currentNode);
        for (const r of range.getClientRects()) if (r.width) { spots.push(r); sizes.push(parseFloat(getComputedStyle(texts.currentNode.parentElement).fontSize)); }
      }
      const middles = spots.map((r) => (r.top + r.bottom) / 2).sort((a, b) => a - b);
      return { words: words(el), lines: middles.filter((y, i) => !i || y - middles[i - 1] > 8).length, letters: Math.max(...sizes), top: Math.min(...spots.map((r) => r.top)), bottom: Math.max(...spots.map((r) => r.bottom)), right: Math.max(...spots.map((r) => r.right)) };
    };
    const all = (what) => [...root.querySelectorAll(what)].map(part);
    return { text: words(root), width: box.width, height: box.height, parts: [...root.children].map(part), rows: all('.rows li').map((r) => r.words), names: all('.rows p'), facts: all('dl > div').map((r) => r.words), notes: all('.notes li').map((r) => r.words), here: all('.here')[0] ?? null };
  }
  /** Of each of these elements all words, every one with the line it stands in, and "torn" if it stands in two. */
  const wordsOf = (at, what) => at.ask(new Function(`return [...document.querySelectorAll(${JSON.stringify(what)})].map((el) => { const it = document.createRange(); const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const all = []; while (texts.nextNode()) for (const word of texts.currentNode.data.matchAll(/\\S+/g)) { it.setStart(texts.currentNode, word.index); it.setEnd(texts.currentNode, word.index + word[0].length); const lines = new Set([...it.getClientRects()].map((r) => Math.round(r.bottom))); all.push([word[0], lines.size > 1 ? 'torn' : [...lines][0]]); } return all; })`));
  const part = ({ parts }, start) => parts.find((p) => p.words.startsWith(start)) ?? null;
  const facts = async (at, ...glance) => (await at.draw({ ...THING, glance, ...OPEN })).facts;
  const briefing = (at, ...tips) => at.draw({ ...JOB, tips, ...OPEN });
  /** Words and look of the card, without the word that lets a card of the slim strip appear softly, and without an empty style, which does nothing. */
  const everything = (at) => at.ask(() => { const root = document.getElementById('card'); const s = getComputedStyle(root); return [root.outerHTML.replace(' fresh', '').replace(/^(<main[^>]*) style=""/, '$1'), ...['width', 'height', 'padding', 'border', 'borderRadius', 'background', 'font', 'color', 'display'].map((x) => s[x])]; });

  const scenes = {
    // --- The key that shows more ---
    async 'a closed card ends with the key that shows more, in one small line, whatever the key is called'(at) {
      const plain = await at.draw(CARGO);
      for (const [hint, words] of [[KEY, 'Ctrl Alt K shows more'], ['Ctrl + Alt + Shift + PrintScreen', 'Ctrl Alt Shift PrintScreen shows more'], ['F9', 'F9 shows more']]) {
        const card = await at.draw(CARGO, { hint });
        const [last, before] = [card.parts.at(-1), card.parts.at(-2)];
        assert.deepEqual([last.words, last.lines, last.letters], [words, 1, 13]);
        assert.ok(last.top > before.bottom && last.bottom < card.height && last.right < card.width - 40, 'it has its own line, clear of the cut corner');
        assert.equal(card.text, `${plain.text} ${words}`, 'nothing else changes');
        assert.ok(card.height > plain.height && card.height < plain.height + 34, `${plain.height} px became ${card.height}`);
      }
    },
    async 'what the key would not add to is not told of it'(at) {
      for (const it of [{ ...CARGO, ...OPEN }, { ...THING, line: 'Item' }, JOB, { kind: 'note', name: 'Hover panel on' }, { kind: 'list', rows: [CARGO], more: 0, ...OPEN }]) assert.doesNotMatch((await at.draw(it, { hint: KEY })).text, /shows more/, it.name ?? it.kind);
      assert.match((await at.draw({ ...JOB, tips: ['You fight on foot here.'] }, { hint: KEY })).text, /shows more/);
    },

    // --- Several things at once ---
    async 'seven things and the number of the others fit on a card, one below the other'(at) {
      for (const [what, it] of Object.entries({ sold: { sell: [BEST] }, 'only to buy': { buy: GUN.buy }, jobs: { ...JOB, pay: 'About 973,750 aUEC' } })) {
        const card = await at.draw({ kind: 'list', rows: named([...'ABCDEFG'].map((x) => `${x} Boot`), it), more: 5 });
        assert.equal(card.rows.length, 7, what);
        assert.ok(card.height <= 400, `${card.height} px`);
        assert.match(card.text, /^On your screen (Best places, in aUEC|Pay in aUEC) A Boot/);
        assert.match(card.text, /and 5 more$/);
      }
      assert.doesNotMatch((await at.draw({ kind: 'list', rows: [CARGO, GUN], more: 0 })).text, /more/);
    },
    async 'what finds no room in a list is counted with the others, and no name is cut'(at) {
      const names = Array.from({ length: 7 }, (_, i) => `${i + 1} ${LONG}`);
      const card = await at.draw({ kind: 'list', rows: named(names, { ...JOB, pay: 'About 170,000 to 479,500 aUEC' }), more: 5 });
      assert.ok(card.rows.length > 2 && card.rows.length < 7, `${card.rows.length} rows`);
      assert.ok(card.height <= 400, `${card.height} px`);
      assert.match(card.text, new RegExp(`and ${12 - card.rows.length} more$`));
      for (const [i, name] of card.names.entries()) assert.ok(name.words === names[i] && name.lines > 1, `${name.words}, ${name.lines} lines`);
    },
    async 'a single thing is headed as one that the mouse is not on'(at) {
      const { text, parts } = await at.draw({ kind: 'list', rows: [CARGO], more: 0 });
      assert.match(text, /^Not where you point, but on the screen: Best place to sell, aUEC per SCU Agricium 12,000/);
      assert.equal(parts[0].lines, 2, 'one line for that, and one for what the number is');
      assert.match((await at.draw({ kind: 'list', rows: [GUN], more: 3 })).text, /^Not where you point, but on the screen: Best place, in aUEC P4-AR Rifle .* and 3 more$/);
    },
    async 'each row says what its number is and how old, and what nobody is known to buy says that too'(at) {
      const { rows } = await at.draw({ kind: 'list', more: 0, rows: [CARGO, GUN, { ...SHIP, buy: offer(2513700, 'Lorville, Hurston') }, { ...SHIP, id: 'idris', name: 'Idris-M' }, THING, { ...GUN, buy: { ...GUN.buy, ...OUT } }, { ...CARGO, sell: [{ ...BEST, ...FULL }] }] });
      assert.deepEqual(rows, ['Agricium 12,000 ARC-L4 Faint Glen per SCU, 2 days ago', 'P4-AR Rifle to buy 4,138 Orbituary, Pyro, 2 days ago no sell reports', 'Vulture to buy 2,513,700 Lorville 2 days ago', 'Idris-M No shop is known to sell this', 'Old Boot No sell reports',
        'P4-AR Rifle to buy 4,138 Orbituary, Pyro, sold out, 2 days ago no sell reports', 'Agricium 12,000 ARC-L4 Faint Glen per SCU, full 2 days ago']);
    },
    async 'the pay of a job stays as rough in a list as it is'(at) {
      const pays = ['9,000 aUEC', 'About 973,750 aUEC', 'About 170,000 to 479,500 aUEC', '2,000 to 7,500 prison merits', 'Pay not listed'];
      const { text, rows } = await at.draw({ kind: 'list', more: 0, rows: pays.map((pay, i) => ({ ...JOB, id: i, name: `Job ${i}`, pay })) });
      assert.match(text, /^On your screen Pay in aUEC Job 0/);
      assert.deepEqual(rows, ['9,000', 'about 973,750', 'about 170,000 to 479,500', '2,000 to 7,500', null].map((sum, i) => `Job ${i} ${sum ? `${sum} ` : ''}You can take this job ${['pay', 'pay', 'pay', 'prison merits', 'Pay not listed'][i]}`));
    },

    // --- Where the player stands, and where else to go ---
    async 'opened, the place they are at says its room too, in its one line'(at) {
      const here = async (more, open) => (await at.draw({ ...CARGO, here: { ...HERE, ...more }, ...open })).here;
      assert.equal((await here({})).words, 'Right here 2 days ago 10,000');
      for (const [more, words] of [[{}, 'Right here room for 66 SCU, 2 days ago 10,000'], [{ demand: 12345, old: true, updatedAt: Date.now() - 153 * DAY }, 'Right here room for 12,345 SCU, 5 months old 10,000'], [FULL, 'Right here full 2 days ago 10,000'], [{ ...FULL, updatedAt: Date.now() }, 'Right here full now 10,000'], [{ ...FULL, old: true, updatedAt: Date.now() - 153 * DAY }, 'Right here full 5 months ago 10,000']]) {
        const it = await here(more, OPEN);
        assert.deepEqual([it.words, it.lines], [words, 1]);
      }
    },
    async 'whoever stands in a shop hears of others that pay more, and opened of all of them'(at) {
      const next = async (more) => part(await at.draw({ ...CARGO, ...more }), 'Next best')?.words ?? null;
      assert.equal(await next({}), 'Next best 2 days ago ARC-L3 Modern Express ArcCorp 11,000');
      assert.equal(await next({ here: HERE }), null, 'there is one offer to go for and one to stay for');
      assert.equal(await next({ here: HERE, ...OPEN }), 'Next best 2 days ago ARC-L3 Modern Express ArcCorp 11,000', 'the third pays less than this place');
      assert.equal(await next({ here: { ...HERE, price: 8000 }, ...OPEN }), 'Next best ARC-L3 Modern Express 2 days ago 11,000 Area 18 ArcCorp 2 days ago 9,000', 'what is too long for its line loses what it is near');
    },
    async 'where nobody takes it now, the next one that does is named at once'(at) {
      const next = async (more) => part(await at.draw({ ...CARGO, ...more }), 'Next best')?.words ?? null;
      const full = [{ ...BEST, ...FULL }, { ...NEXT, ...FULL }, LAST];
      assert.equal(await next({ sell: full }), 'Next best 2 days ago Area 18 ArcCorp 9,000', 'a place that is full is no way out');
      assert.equal(await next({ sell: full, here: { ...HERE, ...FULL } }), 'Next best 2 days ago Area 18 ArcCorp 9,000', 'less than here, but they take it');
      assert.equal(await next({ sell: full, here: full[0] }), 'Next best 2 days ago Area 18 ArcCorp 9,000');
      assert.equal(await next({ sell: full, notes: ['Keep it for the goal "Worm"'] }), 'Next best 2 days ago Area 18 ArcCorp 9,000');
      assert.equal(await next({ sell: full, ...OPEN }), 'Next best Area 18 ArcCorp 2 days ago 9,000 ARC-L3 Modern Express full 2 days ago 11,000');
    },
    async 'nobody is sent away from a place that pays as much as the best'(at) {
      const same = { ...HERE, price: 12000 };
      const closed = await at.draw({ ...CARGO, here: same });
      assert.match(closed.text, /^Agricium Cargo, metal Sell right here 2 days ago 12,000 aUEC per SCU Everus Harbor Hurston, Admin office$/);
      const open = await at.draw({ ...CARGO, here: same, ...OPEN });
      assert.match(open.text, /Admin office, room for 66 SCU Next best ARC-L4 Faint Glen ArcCorp 2 days ago 12,000 ARC-L3 Modern Express 2 days ago 11,000 Buy/);
      for (const here of [{ ...same, old: true }, { ...same, ...FULL }]) assert.match((await at.draw({ ...CARGO, here })).text, /Sell 2 days ago 12,000 .*ARC-L4.*Right here/, 'an old price has often changed, and a full shop buys nothing');
    },

    async 'nobody is told to sell in a shop that is full, even if it pays best'(at) {
      const { text } = await at.draw({ ...CARGO, sell: [{ ...BEST, ...FULL }, NEXT], here: { ...BEST, ...FULL } });
      assert.match(text, /^Agricium Cargo, metal You are here 2 days ago 12,000 aUEC per SCU ARC-L4 Faint Glen Station ArcCorp, Admin office, full, buys nothing Next best/);
      assert.equal(await at.ask(() => document.querySelectorAll('.is-here').length), 0, 'and the box is not the bright one');
      assert.match((await at.draw({ ...CARGO, here: BEST })).text, /Sell right here 2 days ago 12,000/);
      assert.equal(await at.ask(() => document.querySelectorAll('.is-here').length), 1);
    },
    async 'a full shop far away keeps its star system'(at) {
      const far = offer(11000, "Dudley & Daughters, Pyro VI", { system: 'Pyro', ...FULL });
      assert.match((await at.draw({ ...CARGO, sell: [BEST, far], ...OPEN })).text, /Next best full 2 days ago Dudley & Daughters Pyro VI 11,000/);
      assert.match((await at.draw({ ...CARGO, sell: [BEST, NEXT, far], ...OPEN })).text, /Dudley & Daughters Pyro VI full 2 days ago 11,000/);
    },

    // --- What the helper says in sentences ---
    async 'numbers become facts, and what medicine does stays one sentence'(at) {
      assert.deepEqual(await facts(at, 'Damage 12 a shot, 810 a minute', 'Fits heavy torso armor only'), ['Damage a shot 12', 'Shots a minute 810', 'Fits torso armor heavy only']);
      assert.deepEqual(await facts(at, 'Relieves breathing trouble, weak muscles and inflamed eyes.', 'Raises the blood drug level by 4'), ['Relieves breathing trouble, weak muscles and inflamed eyes.', 'Blood drug level +4']);
      assert.deepEqual(await facts(at, 'Stronger muscles, hungry later and better focus for 8 min'), ['Stronger muscles, hungry later and better focus for 8 min'], 'all three last 8 minutes');
      assert.deepEqual(await facts(at, 'Stronger muscles, hungry later for 8 min, raises the blood drug level by 4'), ['Stronger muscles, hungry later for 8 min', 'Blood drug level +4']);
    },
    async 'what to bring stands first among the facts of a job'(at) {
      const asks = async (...tips) => (await briefing(at, 'You fight on foot here.', ...tips)).facts;
      assert.deepEqual(await asks('Bring a handheld tractor beam and a ship that can hold 24 SCU cargo containers.'), ['Bring handheld tractor beam', 'Containers 24 SCU', 'Fights on foot']);
      for (const [text, size] of [['It takes a ship big enough to handle a 16 SCU box, please.', '16 SCU'], ['They have a pile of cargo, 8 SCU or smaller, ready for you.', 'up to 8 SCU'], ['Your ship can hold containers up to 32 SCU in size, I hope.', 'up to 32 SCU']]) assert.deepEqual(await asks(text), [`Containers ${size}`, 'Fights on foot'], text);
      assert.deepEqual(await asks('Remove the parts with a tractor beam and sell 100 SCU of it.'), ['Bring tractor beam', 'Fights on foot'], 'that is no size');
    },
    async 'of two things to bring both are there, and what is said twice is there once'(at) {
      const two = ['Bring or move up to 10 × Carinite.', 'Bring or move up to 15 × Saldynium (Ore).'];
      assert.deepEqual((await briefing(at, ...two)).facts, ['Bring or move up to 10 × Carinite', 'Bring or move up to 15 × Saldynium (Ore)']);
      assert.deepEqual((await briefing(at, "Don't forget a handheld tractor beam.", ...two, 'A handheld tractor beam is a must.')).facts, ['Bring handheld tractor beam', 'Bring or move up to 10 × Carinite', 'Bring or move up to 15 × Saldynium (Ore)']);
    },
    async 'of a briefing the sentences stay that say more than the facts do, what to look out for first'(at) {
      const [beam, place, help, fluff, must] = ["Don't forget a handheld tractor beam.", 'They got cargo (8 SCU or smaller) ready at Ruin Station.', 'Bring a heavy-duty tractor beam and some backup.', 'Nobody has asked for these crates in years.', 'All of it must be refined before delivery.'];
      assert.deepEqual((await briefing(at, beam, fluff, must)).notes, [must, fluff]);
      assert.deepEqual((await briefing(at, 'One of our high priority clients was hit hard.', 'These attackers are dangerous.')).notes, ['These attackers are dangerous.', 'One of our high priority clients was hit hard.']);
      assert.deepEqual((await briefing(at, beam, place)).notes, [place], 'where to go is no fact yet');
      for (const text of [help, 'Get a ship that can carry 16 SCU, and grab your handheld tractor beam.', 'We need a pilot with a heavy-duty tractor beam and a combat ready ship.', 'We are seeking contractors to help source Recycled Material Composite (RMC), taken off by hand with a tractor beam.']) assert.deepEqual((await briefing(at, text)).notes, [text]);
    },

    async 'no word is torn, and none stands alone in the last line'(at) {
      const lines = async (what) => (await wordsOf(at, what)).map((all) => all.map(([, line]) => line));
      for (const title of ['Help defend Remote Outpost near (location) from Headhunters', 'Orange Lvl. Contract: Protect Fuel Tanks and Escort Employees']) {
        await at.draw({ kind: 'page', ok: true, title: '1 finished job read', lines: [`Done: ${title}`], unsure: [] });
        assert.deepEqual((await lines('dt')).flat().includes('torn'), false, title);
        const rows = (await lines('dd'))[0];
        assert.ok(rows.at(-1) === rows.at(-2), `"${title}" ends with a word on a line of its own`);
      }
      await at.draw({ ...GUN, sell: [offer(612, 'Cloudview Center, Orison', { shop: 'Providence Surplus - Crusader Showroom Hall B - Admin' })], sells: 1 });
      const rows = (await lines('.at small'))[0];
      assert.ok(new Set(rows).size > 1 && rows.at(-1) === rows.at(-2), rows.join(', '));
    },

    // --- Too much for one card ---
    async 'before anything goes, everything moves a little closer'(at) {
      const tips = ['You’ll need to bring a strong team of skilled pilots with you to deal with the outlaws that killed the previous contractor and a heavy-duty tractor beam to retrieve the client’s cargo.', 'Expect 10 ships to appear, counting any you protect.', 'You fail if you become a criminal during it.', 'You can share it with your party. Friends can usually join even without the rank, and pay and reputation are split.'];
      const card = await at.draw({ ...JOB, name: 'Red Wind Special Cargo Recovery', line: 'Red Wind Linehaul, mercenary', pay: 'About 93,500 aUEC', can: 'ask', says: '2 things to check first', miss: 'your rank not known yet and 1 more thing', tips, ...OPEN });
      assert.deepEqual([card.facts.length, card.notes], [4, [tips[0]]]);
      assert.ok(card.height <= 400, `${card.height} px`);
    },
    async 'a card that knows too much keeps what counts and stays below its height'(at) {
      const all = { ...CARGO, illegal: true, piece: { scu: 0.1, worth: 1200 }, here: HERE, risks: ['It becomes unstable with time.', 'It can explode in your hold.'], notes: ['Keep it for the goal "Worm"', 'Wikelo wants 12 SCU for a helmet, and in 3 more trades', 'Crafting material for 197 blueprints'], stats: Array.from({ length: 12 }, (_, i) => ({ label: `Fact number ${i}`, value: i * 1000 })), ...OPEN };
      const card = await at.draw(all);
      assert.ok(card.height > 340 && card.height <= 400, `${card.height} px`);
      for (const what of ['Illegal', 'Risky', '12,000', 'ARC-L4', 'Right here', '10,000', 'should bring about 1,200', 'Keep it for the goal "Worm"', 'It becomes unstable with time.']) assert.ok(card.text.includes(what), `${what} is gone from: ${card.text}`);
      assert.doesNotMatch(card.text, /(Facts|Next best|Buy|Wikelo wants [^"]* for)$/, 'no heading is left without what it is for');
      const text = Array(9).fill('Bring everybody you know, because this one is going to be a long and heavy fight, and nobody will come to help you out there.').map((t, i) => `${i} ${t}`);
      const job = await briefing(at, ...text, 'Bring a handheld tractor beam.');
      assert.ok(job.height > 340 && job.height <= 400, `${job.height} px`);
      assert.ok(job.notes.length > 1 && job.notes.length < 9 && job.notes.every((t, i) => t === text[i]), 'sentences go from the end, and whole');
      assert.deepEqual(job.facts, ['Bring handheld tractor beam']);
    },
    async 'facts that have no room in a table stand in one small line'(at) {
      const it = { ...GUN, name: 'R97 Shotgun', sells: 2, sell: [offer(2300, 'Orison, Crusader', { shop: 'Kel-To - Cloudview Center - Orison' }), offer(2205, 'Dunboro, MicroTech')], glance: ['Damage 48 a shot with all 12 pellets, 150 a minute', '120 damage a second, 18 in the magazine'], notes: ['A blueprint exists for this'], ...OPEN };
      assert.deepEqual((await at.draw(it)).facts, ['Damage a shot 48 with all 12 pellets', 'Shots a minute 150', 'Damage a second 120', 'Magazine 18', 'Blueprint exists']);
      const { text, height, facts } = await at.draw({ ...it, notes: ['Wikelo wants 1 for R97 "Crimson Camo" Shotgun', ...it.notes] });
      assert.match(text, /Damage a shot 48 with all 12 pellets, Shots a minute 150, Damage a second 120, Magazine 18, Blueprint exists$/, `${height} px`);
      assert.ok(height <= 400 && !facts.length, `${height} px`);
      const pen = await at.draw({ ...it, glance: ['Gets a downed player back up., raises the blood drug level by 30', it.glance[1]], notes: ['Wikelo wants 1 for R97 "Crimson Camo" Shotgun', ...it.notes] });
      assert.match(pen.text, /Gets a downed player back up, Blood drug level \+30/, `a full stop has no comma after it: ${pen.text}`);
    },
    async 'of many timers and lines of a page the first ones are there, and the others are counted'(at) {
      const names = Array.from({ length: 12 }, (_, i) => `${i + 1} ${LONG}`);
      const timers = await at.draw({ kind: 'timer', timers: names.map((text) => ({ text, until: Date.now(), late: false })) });
      const page = await at.draw({ kind: 'page', ok: true, title: '12 finished jobs read', lines: names.map((text) => `Done: ${text}`), unsure: ['Covalex'] });
      for (const card of [timers, page]) {
        const there = names.filter((name) => card.text.includes(name)).length;
        assert.ok(there > 1 && card.height <= 400, `${there} of them, ${card.height} px`);
        assert.match(card.text, new RegExp(`and ${12 - there} more`));
      }
      assert.match(page.text, /Not sure Set it by hand Covalex Wrong\? Take it back in the helper's window, under Progress, About you\.$/);
    },

    // --- Beside the other looks ---
    async 'it leaves nothing behind for the next look, and takes nothing from the one before'(at) {
      const looks = ['price', 'slim', 'drawing'];
      const alone = {};
      for (const look of looks) { await at.load(); await at.draw(CARGO, { look }); await at.draw(CARGO, { look }); alone[look] = await everything(at); }
      for (const look of ['slim', 'price', 'drawing', 'price', 'slim']) {
        await at.draw({ kind: 'note', name: 'Reading the page…' }, { look: at.look });
        await at.draw(GUN, { look }); // so that the next one is new here
        await at.draw(CARGO, { look });
        assert.deepEqual(await everything(at), alone[look], look);
      }
    },
    async 'only something new appears softly, and everything new does'(at) {
      for (const look of ['price', 'slim', 'drawing']) {
        const appears = () => at.ask(() => document.getAnimations().filter((x) => x.effect.target.id === 'card').length);
        await at.draw(THING, { look });
        for (const [it, n] of [[CARGO, 1], [{ ...CARGO, ...OPEN }, 0], [GUN, 1], [SHIP, 1], [{ ...SHIP, rent: BEST }, 0], [JOB, 1]]) {
          await at.ask(() => { for (const x of document.getAnimations()) x.finish(); });
          await at.draw(it, { look });
          assert.equal(await appears(), n, `${look}: ${n ? it.name : 'the same one with more to say'}`);
        }
      }
    },
    // --- The slim strip ---
    async 'in the slim strip an age is not torn, and the small lines of a list and of a place to buy stay one line'(at) {
      await at.draw({ ...GUN, name: 'P8-SC SMG', sells: 2, sell: [offer(253, "People's Service Station Alpha", { system: 'Nyx', shop: 'Weapons and Armor' })], offers: [offer(253, "People's Service Station Alpha", { system: 'Nyx' }), offer(987, 'Everus Harbor, Hurston', { old: true })], here: offer(253, "People's Service Station Alpha", { system: 'Nyx', shop: 'Weapons and Armor' }) }, { look: 'slim' });
      const [age] = (await wordsOf(at, '.main small'));
      assert.deepEqual(new Set(age.slice(-3).map(([, line]) => line)).size, 1, JSON.stringify(age));
      const shop = { system: 'Stanton', shop: 'Platinum Bay' };
      await at.draw({ ...GUN, sells: 2, sell: [offer(253, 'Hemera', shop)], offers: [offer(253, 'Hemera', shop), offer(250, 'Lorville, Hurston')], here: offer(253, 'Hemera', shop) }, { look: 'slim' });
      const [below] = await wordsOf(at, '.main small');
      assert.equal(new Set(below.map(([, line]) => line)).size, 1, JSON.stringify(below));
      assert.match(below.map(([word]) => word).join(' ').replaceAll(' ,', ','), /^Best of 2 places, (Platinum Bay, )?2 days ago$/);
      const one = async (what) => { for (const all of await wordsOf(at, what)) assert.equal(new Set(all.map(([, line]) => line)).size, 1, JSON.stringify(all)); };
      await at.draw({ ...CARGO, ...OPEN }, { look: 'slim' });
      await one('section:last-of-type small, .offer small');
      assert.match((await at.draw({ ...CARGO, ...OPEN }, { look: 'slim' })).text, /BUY Endgame Pyro IV 6,840 35 SCU in stock, 2 days ago 5,160 profit per SCU/);
      const job = (name, can, says, pay) => ({ ...JOB, id: name, name, can, says, pay });
      await at.draw({ kind: 'list', more: 0, rows: [job('Junior Hauler Needed for Small Shipment', 'ask', 'One thing to check first', 'About 172,750 to 259,000 aUEC'), job('Senior Hauler Needed for Large Shipment', 'likely', 'You can most likely take this job', 'About 1,267,000 to 1,689,500 aUEC')] }, { look: 'slim' });
      await one('.found small');
    },
    async 'in the slim strip what was taken away comes back as long as there is room for it'(at) {
      const it = { ...CARGO, name: 'Compboard', line: 'Cargo, scrap', sells: 44, usualSell: 30000, piece: { worth: 22.2 }, profit: 10540, here: { ...HERE, price: 27000 }, buy: offer(26460, 'Rayari Kaltag Research Outpost, Calliope', { stock: 5 }),
        sell: [offer(37000, 'HDMS-Perlman, Magda', { demand: 90 }), offer(36900, 'Shubin Mining Facility SM0-22, MicroTech'), offer(36800, 'Shubin Mining Facility SM0-13, MicroTech')], ...OPEN };
      const { text, height } = await at.draw(it, { look: 'slim' });
      assert.match(text, /Room for 90 SCU/, `it is only ${height} px high`);
      assert.ok(height <= 392, `${height} px`);
    },

    async 'a name breaks between two words, and not at a hyphen or before its number'(at) {
      const names = { drawing: ['Cliffback T-Shirt Dark Green', 'Morozov-SH-I Arms Galvanic', 'Constellation Mk IV Andromeda'], price: ['CF-337 Panther "Hazard-Zone" Repeater', 'Sakura Fun Green ORC-mkX Armor Bobblehead'], slim: ['Red Level Contract: High-Risk Security Patrol', 'Sakura Fun White ORC-mkX Armor Bobblehead'] };
      const all = Object.entries(names).flatMap(([look, some]) => some.map((name) => [look, { ...THING, name }]));
      for (const [look, card] of [...all, ['drawing', { kind: 'timer', timers: [{ text: 'Refinery order at MIC-L1 Shallow Frontier', until: null }] }]]) {
        await at.draw(card, { look });
        const [name] = await wordsOf(at, 'h1');
        assert.ok(new Set(name.map(([, line]) => line)).size > 1, 'this one has two lines');
        assert.ok(name.every(([word, line], i) => line !== 'torn' && (word !== 'Mk' || line === name[i + 1][1])), JSON.stringify(name));
      }
    },
    // --- The card with a drawing ---
    async 'a pay in the millions has its unit in the line of its heading, and air below it'(at) {
      const { text } = await at.draw({ ...JOB, pay: 'About 1,204,000 to 2,500,000 aUEC' }, { look: 'drawing' });
      assert.match(text, /PAYS ABOUT 1,204,000 to 2,500,000 aUEC You can take this job/);
      const [words] = await wordsOf(at, '.words');
      const line = (word) => words.find(([w]) => w === word)[1];
      assert.deepEqual([line('aUEC') === line('PAYS'), line('1,204,000') === line('2,500,000')], [true, true], JSON.stringify(words));
      assert.ok(await at.ask(() => document.querySelector('.range b').getBoundingClientRect().right <= document.querySelector('.range .unit').getBoundingClientRect().left), 'the heading on the left, the unit on the right');
      for (const pay of ['About 1,204,000 to 2,500,000 aUEC', '25,000 aUEC']) {
        await at.draw({ ...JOB, pay }, { look: 'drawing' });
        const air = await at.ask(() => document.querySelector('.can').getBoundingClientRect().top - document.querySelector('.price').getBoundingClientRect().bottom);
        assert.ok(air >= 4, `${pay}: ${air} px`);
      }
    },
    async 'the four numbers of a gun stand side by side, or two and two, but not one below the other'(at) {
      const big = [['DPS', 595], ['DPS over 60s', 316], ['Damage per shot', 238], ['Range', 2004]].map(([label, value]) => ({ label, value }));
      for (const [glance, stats] of [[['Damage 12 a shot, 810 a minute', '162 damage a second, 40 in the magazine'], []], [['Damage 48 a shot with all 12 pellets, 150 a minute', '120 damage a second, 18 in the magazine'], []], [[], big]]) {
        await at.draw({ ...GUN, glance, stats, ...OPEN }, { look: 'drawing' });
        const lines = await at.ask(() => [...document.querySelectorAll('dl')[0].children].map((el) => Math.round(el.getBoundingClientRect().top)));
        assert.ok(lines.length === 4 && new Set(lines).size <= 2, `${glance[0] ?? 'ship gun'}: ${lines}`);
      }
    },
    async 'in the card with a drawing what was taken away comes back as long as there is room for it'(at) {
      const it = { ...CARGO, name: 'Copper', sells: 20, usualSell: 3700, profit: 1640, notes: ['Wikelo wants 8 SCU for ATLS Orange Line', 'Crafting material for 143 blueprints'], here: offer(3700, 'Area 18, ArcCorp', { shop: 'TDD' }), buy: offer(2660, 'Megumi Refueling, Terminus', { system: 'Pyro', stock: 493 }),
        sell: [offer(4300, "Rod's Fuel 'N Supplies, Pyro V", { system: 'Pyro', demand: 1148 }), offer(4200, "Rat's Nest, Pyro V", { system: 'Pyro' }), offer(3900, 'Stanton Gateway (Pyro)', { system: 'Pyro', demand: 1348 })], ...OPEN };
      const { text, height } = await at.draw(it, { look: 'drawing' });
      assert.match(text, /493 SCU in stock/, `it is only ${height} px high`);
      assert.ok(height <= 400, `${height} px`);
    },
    async 'and opened it does not lose a place that the closed one has, nor how much the seller has, to a word about blueprints'(at) {
      const it = { ...CARGO, name: 'Corundum', sells: 19, usualSell: 3500, profit: 1892, notes: ['Wikelo wants 8 SCU for ATLS Orange Line', 'Crafting material for 96 blueprints'], here: offer(3700, 'Area 18, ArcCorp', { shop: 'TDD', demand: 4204 }), buy: offer(2508, 'Shubin Mining Facility SAL-5, Lyria', { stock: 230 }),
        sell: [offer(4400, 'Orbituary, Bloom', { system: 'Pyro' }), offer(4400, "Rod's Fuel 'N Supplies, Pyro V", { system: 'Pyro' }), offer(4100, 'Everus Harbor, Hurston', { demand: 2840 })] };
      for (const more of [{}, OPEN]) assert.match((await at.draw({ ...it, ...more }, { look: 'drawing' })).text, /Rod's Fuel 'N Supplies .*Everus Harbor /);
      assert.match((await at.draw({ ...it, ...OPEN }, { look: 'drawing' })).text, /230 SCU in stock/);
    },
  };

  const { app, ipcMain } = require('electron');
  const say = (text) => fs.writeSync(1, `${text}\n`);
  // Without these two, Electron shows a box on the screen and waits for a click.
  for (const event of ['uncaughtException', 'unhandledRejection']) process.on(event, (err) => { say(`THE CHECK ITSELF FAILED: ${err?.stack ?? err}`); app.exit(1); });
  app.setPath('userData', path.join(dir, 'electron'));
  app.disableHardwareAcceleration();
  app.on('window-all-closed', () => {});
  await app.whenReady();
  const panel = require('../src/hover/panel').createPanel({ preload: path.join(__dirname, '..', 'src', 'preload.js'), quiet: true });
  await panel.open();
  const { webContents } = panel.window();
  const errors = [];
  webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
  let turn = 0;
  const at = {
    look: 'price',
    ask: (fn) => webContents.executeJavaScript(`(${fn})()`),
    load: () => new Promise((done) => { webContents.once('did-finish-load', done); webContents.reload(); }),
    /** Has the page draw a card as the program does, and says what can be seen then. */
    async draw(card, { look = 'price', hint = null } = {}) {
      at.look = look;
      await new Promise((drawn) => { ipcMain.once('panel-size', drawn); webContents.send('news', 'card', { turn: ++turn, card, look, hint }); });
      return at.ask(seen);
    },
  };
  for (const [name, scene] of Object.entries(scenes)) {
    errors.length = 0;
    let wrong = null;
    try { await scene(at); } catch (err) { wrong = err.message; }
    say(`SCENE ${JSON.stringify({ name, wrong: wrong ?? errors[0] ?? null })}`);
  }
  say('THROUGH');
  app.exit(0);
}
