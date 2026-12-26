const test = require('node:test');
const assert = require('node:assert/strict');
const { createMatcher } = require('../src/hover/matcher');
const { placeCard } = require('../src/hover/place');

const NAMES = ['Omnisky III Cannon', 'Omnisky VI Cannon', 'Omnisky IX Cannon', 'LH86 Pistol', 'LH86 "Nightstalker" Pistol',
  'Agricium', 'Agricium (Ore)', 'Atlas', 'Eos', 'Gold', 'MedPen (Hemozal)', 'CF-337 Panther Repeater', 'CF-447 Rhino Repeater',
  'Recycled Material Composite', 'ADP-mk4 Core Woodland'];
const m = createMatcher(NAMES.map((name) => ({ id: name, name })));
const line = (text, x = 100, y = 100) => ({ text, x, y, w: 200, h: 20 });
const at = { x: 110, y: 110 };
const hit = (...lines) => m.match(lines.map((l) => (typeof l === 'string' ? line(l) : l)), at)?.id ?? null;

test('exact line', () => assert.equal(hit('Omnisky III Cannon'), 'Omnisky III Cannon'));
test('look-alike letters', () => {
  assert.equal(hit('0mnisky lll Cannon'), 'Omnisky III Cannon');
  assert.equal(hit('CF-337 Panther Repeate'), 'CF-337 Panther Repeater');
});
test('never the wrong size of the same family', () => {
  assert.equal(hit('Omnisky VI Cannon'), 'Omnisky VI Cannon');
  assert.equal(hit('Omnisky XII Cannon'), null);
  assert.equal(hit('CF-227 Panther Repeater'), null);
});
test('the longer variant wins over its base name', () => {
  assert.equal(hit('LH86 "Nightstalker" Pistol'), 'LH86 "Nightstalker" Pistol');
  assert.equal(hit('Agricium (Ore)'), 'Agricium (Ore)');
});
test('an unknown variant is not shown as the base item', () => {
  assert.equal(hit('LH86 "Moonrise" Pistol'), null);
});
test('a name split over two lines', () => {
  assert.equal(hit(line('ADP-mk4 Core', 100, 100), line('Woodland', 100, 124)), 'ADP-mk4 Core Woodland');
});
test('cargo with amounts, upper case', () => {
  assert.equal(hit('AGRICIUM (12 SCU)'), 'Agricium');
  assert.equal(hit('Recycled Material Composite x 4'), 'Recycled Material Composite');
  assert.equal(hit('GOLD 32 SCU'), 'Gold');
});
test('ordinary words are not items', () => {
  assert.equal(hit('Inventory', 'Personal Inventory', 'Sell', 'Total 1,200 aUEC'), null);
  assert.equal(hit('Head to the Atlas platform and wait for orders'), null);
  assert.equal(hit('Eon'), null);
  assert.equal(hit(), null);
  assert.equal(hit('', '   ', '***'), null);
});
test('every known name on the screen, the nearest to the mouse first, each once', () => {
  const all = (...lines) => m.all(lines, at).map((h) => h.id);
  assert.deepEqual(all(line('Gold', 100, 700), line('AGRICIUM 12 SCU', 100, 300), line('Omnisky III Cannon', 1300, 320), line('Total 1,200 aUEC', 100, 340), line('Gold', 100, 900)), ['Agricium', 'Gold', 'Omnisky III Cannon']);
  assert.deepEqual(all(line('LH86 "Nightstalker" Pistol')), ['LH86 "Nightstalker" Pistol'], 'the longer name, not the one inside it');
  assert.deepEqual(all(line('ADP-mk4 Core', 100, 100), line('Woodland', 100, 124)), ['ADP-mk4 Core Woodland']);
  assert.deepEqual(all(line('Omnisky XII Cannon'), line('Deliver the Gold to the Atlas platform', 100, 200), line('BUY', 100, 400)), []);
  assert.deepEqual(all(), []);
});
test('of two items, the one nearest the mouse', () => {
  assert.equal(hit(line('Gold', 100, 900), line('LH86 Pistol', 100, 105)), 'LH86 Pistol');
});
test('two items that read the same give nothing', () => {
  const t = createMatcher([{ id: 'a', name: 'Kill Unit' }, { id: 'b', name: 'KiII Unit' }]);
  assert.equal(t.match([line('Kill Unit')], at), null);
});
test('a plus sign tells two parts apart', () => {
  const m = createMatcher([{ id: 'a', name: 'Synergy' }, { id: 'b', name: 'Synergy+' }]);
  assert.equal(m.match([line('Synergy', 0, 0)], { x: 5, y: 5 })?.id, 'a');
  assert.equal(m.match([line('Synergy+', 0, 0)], { x: 5, y: 5 })?.id, 'b');
  assert.equal(m.match([line('SYNERGY*', 0, 0)], { x: 5, y: 5 })?.id, 'b', 'a plus is sometimes read as a star');
});
// A trade screen as the text reader gave it: names left, stock in the middle, price right.
const names = ['Agricium', 'Quantainium (Raw)', 'Recycled Material Composite', 'Aluminum', 'Medical Supplies'];
const table = names.flatMap((n, i) => [{ text: n, x: 66, y: 93 + i * 72, w: n.length * 15, h: 24 }, { text: `${i + 9} SCU`, x: 566, y: 92 + i * 72, w: 90, h: 22 }, { text: '9,900', x: 806, y: 92 + i * 72, w: 70, h: 24 }]);
const goods = createMatcher(names.map((name) => ({ id: name, name })));
test('in a table, the mouse on a price or an amount means that row', () => {
  for (const [i, n] of names.entries()) {
    assert.equal(goods.match(table, { x: 830, y: 104 + i * 72 })?.id, n);
    assert.equal(goods.match(table, { x: 600, y: 110 + i * 72 })?.id, n);
    assert.equal(goods.match(table, { x: 90, y: 104 + i * 72 })?.id, n);
  }
});
test('what a terminal says about a thing goes from its name to the amounts at the end of the row, and the panel leaves all of that in view', () => {
  for (const [i, n] of names.entries()) {
    const [name, , price] = table.slice(i * 3, i * 3 + 3);
    for (const x of [90, 600, 830]) {
      const { id, box } = goods.match(table, { x, y: 104 + i * 72 });
      assert.deepEqual([id, box.own, box.x, box.y, box.x + box.w], [n, true, name.x, name.y, price.x + price.w]);
      assert.ok(box.h > name.h * 2 && box.h <= 72, 'with the small print under it, but not the next row');
    }
  }
  assert.equal(goods.match([line('Gold bar', 0, 0), line('Agricium', 100, 100)], at)?.box.own, undefined, 'a name on its own is only that');
});
test('on a shop card the name under the picture wins over another one at mouse height', () => {
  const cards = [{ text: 'Agricium', x: 100, y: 400, w: 120, h: 24 }, { text: 'Aluminum', x: 400, y: 400, w: 120, h: 24 }, { text: 'Medical Supplies', x: 900, y: 290, w: 220, h: 26 }];
  assert.equal(goods.match(cards, { x: 160, y: 300 })?.id, 'Agricium');
  assert.equal(goods.match(cards, { x: 455, y: 300 })?.id, 'Aluminum');
});
const cell = (text, x, y, w = text.length * 14, h = 24) => ({ text, x, y, w, h });
test('on something it does not know, it shows nothing instead of the neighbour', () => {
  // two shop cards; only the first one is known
  const cards = [cell('Agricium', 100, 400), cell('9,900 aUEC', 100, 432), cell('Unknown Gizmo', 420, 400), cell('1,200 aUEC', 420, 432)];
  assert.equal(goods.match(cards, { x: 480, y: 410 }), null, 'mouse on the unknown name');
  assert.equal(goods.match(cards, { x: 470, y: 440 }), null, 'mouse on the unknown price');
  assert.equal(goods.match(cards, { x: 150, y: 440 })?.id, 'Agricium', 'the known card still works');
});
test('a name far from the mouse is not what the mouse is on', () => {
  assert.equal(goods.match([cell('Agricium', 100, 100)], { x: 800, y: 600 }), null);
  assert.equal(goods.match([cell('Agricium', 100, 100)], { x: 260, y: 190 })?.id, 'Agricium');
});
test('halfway between two names it stays quiet', () => {
  assert.equal(goods.match([cell('Agricium', 100, 100), cell('Aluminum', 100, 200)], { x: 150, y: 162 }), null);
});
test('the text under a bigger title belongs to that title', () => {
  const card = [cell('Medical Supplies', 100, 100, 330, 34), cell('Manufacturer: Unknown Company', 100, 148, 300, 20), cell('Keeps people alive for longer', 100, 180, 300, 20)];
  assert.equal(goods.match(card, { x: 200, y: 190 })?.id, 'Medical Supplies');
});
test('a badly read name does not borrow the one on the next line', () => {
  const list = [cell('Agxlcxvm Zq', 100, 100, 150, 22), cell('Medical Supplies', 100, 136, 220, 22)];
  assert.equal(goods.match(list, { x: 130, y: 112 }), null);
  assert.equal(goods.match(list, { x: 130, y: 146 })?.id, 'Medical Supplies');
});
test('when a price was not read, the row next to it is not used instead', () => {
  const rows = [cell('Agricium', 100, 100), cell('Aluminum', 100, 172), cell('1,302', 900, 172, 70)];
  assert.equal(goods.match(rows, { x: 930, y: 112 }), null);
  assert.equal(goods.match(rows, { x: 930, y: 184 })?.id, 'Aluminum');
});
const ships = createMatcher(['Aegis Retaliator', 'Aegis Retaliator 8xS5 Front Bomb Rack', 'Omnisky III Cannon', 'Omnisky VI Cannon'].map((name) => ({ id: name, name })));
test('a name with a word missing from it is not taken for the shorter name', () => {
  // The reader dropped "8XS5", which leaves a hole in the line.
  const row = [cell('AEGIS RETALIATOR', 40, 100, 230, 21), cell('FRONT BOMB RACK', 360, 100, 220, 21), cell('63,192', 1150, 100, 80, 21)];
  assert.equal(ships.match(row, { x: 120, y: 110 }), null);
  assert.equal(ships.match(row, { x: 1180, y: 110 }), null);
  assert.equal(ships.match(row, { x: 420, y: 110 }), null);
});
test('text further along the row, buttons and other known names do not count as missing words', () => {
  const at2 = { x: 120, y: 110 };
  assert.equal(ships.match([cell('Aegis Retaliator', 40, 100, 230, 21), cell('Bomber', 700, 100, 90, 21)], at2)?.id, 'Aegis Retaliator');
  assert.equal(ships.match([cell('Aegis Retaliator', 40, 100, 230, 21), cell('BUY', 320, 100, 50, 21)], at2)?.id, 'Aegis Retaliator');
  assert.equal(ships.match([cell('Omnisky III Cannon', 40, 100, 230, 21), cell('Omnisky VI Cannon', 320, 100, 230, 21)], at2)?.id, 'Omnisky III Cannon');
});
const wide = createMatcher(['Ship Ammunition', 'Ship Ammunition - Size 5', 'M5A Cannon', 'M5A Cannon Raider Camo', 'Kopion Horn', 'Agricium', 'Origin 85X Limited', '85X Limited',
  'Stor*All 1 SCU Self-Storage Container', 'Stor*All 2 SCU Self-Storage Container', 'Omnisky III Cannon', 'Medical Supplies', 'V880'].map((name) => ({ id: name, name })));
const read = (text) => wide.match([cell(text, 40, 100)], { x: 60, y: 110 })?.id ?? null;
test('words left over next to a name mean it is something else', () => {
  assert.equal(read('Ship Ammunition - Size'), null, 'the number was not read');
  assert.equal(read('Agricium Zulu'), null);
  assert.equal(read('Frozen Kopion Horn'), null);
  assert.equal(read('Ship Ammunition'), 'Ship Ammunition');
  assert.equal(read('Ship Ammunition - Size 5'), 'Ship Ammunition - Size 5');
});
test('prompts, amounts and a stray icon beside a name are fine', () => {
  for (const [text, want] of [['[F] Pick up Kopion Horn', 'Kopion Horn'], ['Equip Omnisky III Cannon', 'Omnisky III Cannon'], ['O Agricium', 'Agricium'], ['Agricium 12 SCIJ', 'Agricium'], ['Agricium 9,900 alJEC', 'Agricium'], ['Agricium x 4', 'Agricium']]) assert.equal(read(text), want, text);
});
test('names that hold numbers and units are read whole', () => {
  assert.equal(read('Origin 85X Limited'), 'Origin 85X Limited');
  assert.equal(read("Stor'All 1 SCU Self-Storage Container"), 'Stor*All 1 SCU Self-Storage Container');
  assert.equal(read("Stor'All 2 SCU Self-Storage Container"), 'Stor*All 2 SCU Self-Storage Container');
  assert.equal(read('Stor*AU 1 SCU Self-Storage Container'), 'Stor*All 1 SCU Self-Storage Container', 'two l may be read as a U');
});
test('a 5 read as an S still finds the right variant', () => assert.equal(read('MSA Cannon Raider Came'), 'M5A Cannon Raider Camo'));
test('a letter where the names have different digits that look like it says nothing', () => {
  const m = createMatcher(['M3A Cannon', 'M5A Cannon', 'M6A Cannon', 'VariPuck S3 Gimbal Mount', 'VariPuck S5 Gimbal Mount', 'CF-557 Repeater'].map((name) => ({ id: name, name })));
  const read = (text) => m.match([cell(text, 40, 100)], { x: 60, y: 110 })?.id ?? null;
  for (const text of ['MSA Cannon', 'VariPuck SS Gimbal Mount']) assert.equal(read(text), null, text);
  for (const text of ['M3A Cannon', 'M5A Cannon', 'M6A Cannon', 'VariPuck S5 Gimbal Mount']) assert.equal(read(text), text);
  assert.equal(read('CF-SS7 Repeater'), 'CF-557 Repeater', 'only one looks like that');
});
test('a name that is as near but for its number: neither of the two', () => {
  const m = createMatcher(['Arbor MH1 Mining Laser', 'Arbor MH2 Mining Laser', 'Arbor MHV Mining Laser'].map((name) => ({ id: name, name })));
  const read = (text) => m.match([cell(text, 40, 100)], { x: 60, y: 110 })?.id ?? null;
  for (const text of ['Arbor MHZ Mining Laser', "Arbor MH' Mining Laser"]) assert.equal(read(text), null, text);
  for (const text of ['Arbor MHV Mining Laser', 'Arbor MH2 Mining Laser']) assert.equal(read(text), text);
  assert.equal(read('Arbar MHV Mining Laser'), 'Arbor MHV Mining Laser');
});
test('in a long name too, no word may be another one', () => {
  const m = createMatcher(['Venture Arms Grey', 'Morozov-SH Legs Terracotta', 'Frost-Star SL', 'Cliffback T-Shirt', 'Cliffback T-Shirt Tan', 'Palatino Helmet Deadlock', 'Aurora Deck the Hull Livery', 'ForceFlex Undersuit', 'UEE Holographic Flag'].map((name) => ({ id: name, name })));
  const read = (...rows) => m.match(rows.map((text, i) => cell(text, 40, 100 + i * 26)), { x: 60, y: 110 })?.id ?? null;
  for (const text of ['Venture Arms Red', 'Morozov-SH Arms Terracotta', 'Frost-Star XL', 'Palatino Helmet Deadlift']) assert.equal(read(text), null, `${text}, which is not in the list`);
  assert.equal(read('Cliffback T-Shirt', 'Swap'), 'Cliffback T-Shirt', 'a prompt under it is not its last word');
  for (const text of ['Aurora Deck the Hutt Livery', 'Aurora Deck the Huu Livery']) assert.equal(read(text), 'Aurora Deck the Hull Livery', text);
  assert.equal(read('VEE Holographic Flag'), 'UEE Holographic Flag');
  assert.equal(read('Force Flex Undersuit'), 'ForceFlex Undersuit');
  assert.equal(read('Palatina Helmef Deadlock'), 'Palatino Helmet Deadlock');
});
test('a scrap of two letters before a name is part of another one', () => {
  const m = createMatcher(['STOP', 'AllStop', 'Safe', 'Ward', 'Stalwart'].map((name) => ({ id: name, name })));
  const read = (text) => m.match([cell(text, 40, 100)], { x: 60, y: 110 })?.id ?? null;
  for (const text of ['An Stop', 'A" Stop', 'Be Safe,', 'St ward', 'l Stop']) assert.equal(read(text), null, text);
  assert.equal(read('AllStop'), 'AllStop');
  assert.equal(read('O Safe'), 'Safe', 'an icon, for no longer name ends in these letters');
});
test('unreadable text nearer to the mouse than any name gives nothing', () => {
  const rows = [cell('voo', 20, 100, 28, 10), cell('67,823', 575, 100, 40, 10), cell('Agricium', 20, 137, 70, 10), cell('1,204', 575, 137, 40, 10)];
  assert.equal(wide.match(rows, { x: 60, y: 106 }), null);
  assert.equal(wide.match(rows, { x: 590, y: 106 }), null);
  assert.equal(wide.match(rows, { x: 60, y: 142 })?.id, 'Agricium');
});
test('in a wide row the mouse may be on the empty part or on a stock label', () => {
  const rows = ['Agricium', 'Medical Supplies'].flatMap((n, i) => [cell(n, 60, 100 + i * 72), cell('HIGH INVENTORY', 620, 100 + i * 72, 210), cell('9,900', 1100, 100 + i * 72, 70)]);
  for (const x of [400, 700, 950, 1120]) {
    assert.equal(wide.match(rows, { x, y: 112 })?.id, 'Agricium', `x ${x}`);
    assert.equal(wide.match(rows, { x, y: 184 })?.id, 'Medical Supplies', `x ${x}`);
  }
});
// An inventory: pictures with a count on them, and the item's own box beside the mouse.
const box = [cell('Omnisky III Cannon', 560, 480, 330, 34), cell('Item Type: Laser Cannon', 560, 530, 260, 20), cell('Volume', 560, 562, 80, 20), cell('43,000 uSCU', 780, 562, 130, 20)];
test('the mouse on a picture with a count finds the box that opened beside it', () => {
  assert.equal(wide.match([cell('3', 505, 520, 12, 18), cell('12', 380, 520, 20, 18), ...box], { x: 510, y: 528 })?.id, 'Omnisky III Cannon');
  assert.equal(wide.match(box, { x: 500, y: 470 })?.id, 'Omnisky III Cannon');
});
test('every line of that box belongs to its title, also the values on the right', () => {
  for (const c of [{ x: 600, y: 540 }, { x: 580, y: 570 }, { x: 800, y: 570 }]) assert.equal(wide.match(box, c)?.id, 'Omnisky III Cannon', JSON.stringify(c));
});
test('a price under an unknown name on a card is not given to the card beside it', () => {
  const cards = [cell('Omnisky III Cannon', 100, 400, 280, 30), cell('4,138 aUEC', 100, 440, 130, 22), cell('Unknown Gizmo', 440, 400, 220, 30), cell('1,200 aUEC', 440, 440, 130, 22)];
  assert.equal(wide.match(cards, { x: 480, y: 450 }), null);
  assert.equal(wide.match(cards, { x: 140, y: 450 })?.id, 'Omnisky III Cannon');
});
test('a centred name on two lines', () => {
  const two = createMatcher([{ id: 'helmet', name: 'Field Recon Suit Helmet' }, { id: 'core', name: 'Field Recon Suit Core' }]);
  assert.equal(two.match([cell('FIELD RECON SUIT', 100, 100, 260, 22), cell('HELMET', 175, 134, 110, 22)], { x: 200, y: 110 })?.id, 'helmet');
});
test('a row whose letters reach higher or lower is not a title for the row below', () => {
  // Same print, but "g", "p" and capitals make the box of the first line taller.
  const list = createMatcher([{ id: 'jacket', name: 'Tuvois Jacket Imperial Grey' }, { id: 'arms', name: 'Corbel Arms Patina' }]);
  const rows = [cell('Tuvois Jacket Imperial Grey', 40, 100, 380, 28), cell('PANTS TAN', 78, 174, 130, 20), cell('Corbel Arms Patina', 40, 248, 250, 21), cell('FRIDA', 40, 322, 80, 20), cell('one oar', 40, 396, 90, 14)];
  for (const y of [184, 332, 402]) assert.equal(list.match(rows, { x: 100, y }), null, `y ${y}`);
  assert.equal(list.match(rows, { x: 100, y: 112 })?.id, 'jacket');
});
test('a table row is never a title, however large its print was measured', () => {
  const list = createMatcher([{ id: 'ingot', name: 'UNE Silver Ingot' }]);
  const rows = [cell('UNE Silver Ingot', 20, 100, 110, 14), cell('9,120', 575, 100, 40, 10), cell('K? Pxnts Blxck', 20, 137, 100, 9), cell('55,252', 575, 137, 44, 10), cell('1,300', 575, 174, 40, 10)];
  assert.equal(list.match(rows, { x: 60, y: 141 }), null);
  assert.equal(list.match(rows, { x: 60, y: 178 }), null, 'a row whose name was not read at all');
  assert.equal(list.match(rows, { x: 60, y: 106 })?.id, 'ingot');
});
const details = (x, y) => ['Manufacturer: Unknown Works', 'Item Type: Light Armor', 'Volume: 12,000 uSCU', 'Made to last in rough places'].map((s, i) => cell(s, x, y + i * 36, 300, 20));
test('the box of an item may open above the mouse, so its small print is nearest', () => {
  const up = [cell('Omnisky III Cannon', 440, 517, 300, 30), ...details(440, 557)];
  assert.equal(wide.match(up, { x: 386, y: 774 })?.id, 'Omnisky III Cannon');
  assert.equal(wide.match([...up, cell('14', 392, 760, 22, 16)], { x: 386, y: 774 })?.id, 'Omnisky III Cannon', 'with a count under the mouse');
  assert.equal(wide.match(up, { x: 40, y: 1200 }), null, 'far away');
  assert.equal(wide.match([...up, cell('IO', 392, 760, 22, 16)], { x: 386, y: 774 })?.id, 'Omnisky III Cannon', 'the count 10 is often read as IO');
  assert.equal(wide.match(up, { x: 1080, y: 620 })?.id, 'Omnisky III Cannon', 'a wide box on the left side of the mouse');
});
test('a box about something unknown is not swapped for another box or name', () => {
  const unknown = [cell('Mystery Gadget', 440, 517, 260, 30), ...details(440, 557)];
  const known = [cell('Omnisky III Cannon', 900, 517, 300, 30), ...details(900, 557)];
  assert.equal(wide.match([...unknown, ...known], { x: 386, y: 774 }), null);
  assert.equal(wide.match([...unknown, ...known], { x: 860, y: 774 })?.id, 'Omnisky III Cannon');
});
test('shop cards in a row, one with a name on two lines', () => {
  const cards = createMatcher(['Mountaintop Jacket Multitone (01)', 'Anvil Gladiator', 'Agricium'].map((name) => ({ id: name, name })));
  const row = [cell('Mountaintop Jacket', 15, 131, 170, 13), cell('Multitone (01)', 15, 149, 100, 13), cell('9,659 aUEC', 15, 168, 70, 11), cell('ANVIL GLADIATOR', 233, 131, 120, 10), cell('15,192 at-JEC', 233, 150, 76, 11), cell('12 in stock', 233, 166, 60, 11)];
  assert.equal(cards.match(row, { x: 250, y: 155 })?.id, 'Anvil Gladiator');
  assert.equal(cards.match(row, { x: 250, y: 171 })?.id, 'Anvil Gladiator', 'the second amount below the name');
  assert.equal(cards.match(row, { x: 40, y: 173 })?.id, 'Mountaintop Jacket Multitone (01)');
  assert.equal(cards.match(row, { x: 60, y: 235 }), null, 'the picture of a card further down is not this card');
});
test('on a button or heading it stays quiet', () => {
  assert.equal(wide.match([cell('ARMOR', 40, 100), cell('Agricium', 40, 150)], { x: 60, y: 110 }), null);
});
test('the first row of a table, close under its column headings', () => {
  const t = [cell('COMMODITY', 40, 70, 130, 18), cell('PRICE / SCU', 800, 70, 130, 18), cell('IN STOCK', 500, 70, 100, 18), cell('Agricium', 40, 100, 110, 22), cell('12 SCU', 500, 100, 80, 22), cell('9,900', 800, 100, 70, 22)];
  for (const x of [60, 520, 820]) assert.equal(wide.match(t, { x, y: 110 })?.id, 'Agricium', `x ${x}`);
});
test('a box title in the same print as its facts is still its title', () => {
  const same = [cell('Omnisky III Cannon', 440, 517, 250, 20), ...details(440, 548)];
  assert.equal(wide.match(same, { x: 386, y: 774 })?.id, 'Omnisky III Cannon');
  assert.equal(wide.match(same, { x: 500, y: 630 })?.id, 'Omnisky III Cannon');
});
test('a plain list of names is not a box', () => {
  const list = [cell('Agricium', 40, 100, 110, 20), cell('Unknown Alpha', 40, 130, 170, 20), cell('Unknown Beta', 40, 160, 160, 20), cell('Unknown Gamma', 40, 190, 180, 20)];
  assert.equal(wide.match(list, { x: 60, y: 200 }), null);
  assert.equal(wide.match(list, { x: 60, y: 260 }), null);
});
test('a table is not a box, even when the first price in it was not read', () => {
  const rows = [cell('Omnisky III Cannon', 20, 100, 130, 15), ...['Pxb-I core Y S', 'Unknown Alpha', 'Unknown Beta', 'Unknown Delta'].flatMap((n, i) => [cell(n, 20, 137 + i * 37, 120, 11), cell('72,842', 578, 137 + i * 37, 41, 12)])];
  assert.equal(wide.match(rows, { x: 60, y: 143 }), null);
  assert.equal(wide.match(rows, { x: 590, y: 143 }), null);
});
test('a price further below its name is not given to a name on the next card', () => {
  const two = createMatcher(['Blade', 'Black Mountain Sujin Tea (Rich)'].map((name) => ({ id: name, name })));
  const cards = [cell('Something Long', 15, 131, 170, 13), cell('Blade', 15, 157, 50, 11), cell('Black Mountain Sujin Tea (Rich)', 233, 131, 220, 13), cell('24740 aUEC', 233, 157, 76, 11)];
  assert.equal(two.match(cards, { x: 250, y: 162 })?.id, 'Black Mountain Sujin Tea (Rich)');
});
test('column headings in unknown words do not get in the way of a table', () => {
  const t = [cell('SHOP PAYS YOU', 800, 60, 190, 22), ...['Agricium', 'Medical Supplies', 'Kopion Horn', 'Omnisky III Cannon'].flatMap((n, i) => [cell(n, 40, 100 + i * 40), cell('9,900', 800, 100 + i * 40, 70, 22)])];
  for (const [i, n] of ['Agricium', 'Medical Supplies', 'Kopion Horn', 'Omnisky III Cannon'].entries()) assert.equal(wide.match(t, { x: 820, y: 111 + i * 40 })?.id, n);
});
test('a second line that is only a number in brackets still counts', () => {
  const two = createMatcher(['ForceFlex Undersuit Black/Red', 'ForceFlex Undersuit Black/Red (02)'].map((name) => ({ id: name, name })));
  const card = [cell('ForceFlex Undersuit Black/Red', 15, 131, 190, 14), cell('(02)', 15, 149, 26, 13), cell('40,364 aUEC', 15, 168, 76, 11)];
  for (const y of [138, 155, 173]) assert.equal(two.match(card, { x: 30, y })?.id, 'ForceFlex Undersuit Black/Red (02)', `y ${y}`);
  assert.equal(two.match([card[0], card[2]], { x: 30, y: 138 })?.id, 'ForceFlex Undersuit Black/Red');
});

// --- What the pages of the game look like, as the reader sees them in a 4K picture ---
const shop = createMatcher(['A03 Sniper Rifle Magazine (15 Cap)', 'Arclight Pistol Battery (30 Cap)', 'Argus Helmet Yellow/Grey', 'Arlington Rifle Magazine (20 Cap)', 'Arrowhead Sniper Rifle', 'Arrowhead Sniper Rifle Battery (16 Cap)',
  'Atzkav Sniper Rifle', 'Atzkav Sniper Rifle Battery (8 Cap)', 'P4-AR Magazine (40 Cap)', 'P4-AR Rifle', 'TS-2', 'HeatSafe', 'M3A Cannon', 'M3A Cannon Defense Division', 'CQ7 Rifle', 'FBL-8a Legs SecondWind', 'Karna "Alpine Sunset" Rifle'].map((name) => ({ id: name, name, size: { 'TS-2': 3, HeatSafe: 1, 'M3A Cannon': 1, 'M3A Cannon Defense Division': 1 }[name] })));
/** Lines as "text @x,y,w,h", one below the other. */
const page = (text) => text.trim().split('\n').map((l) => { const [, t, x, y, w, h] = l.trim().match(/^(.*) @(\d+),(\d+),(\d+)x(\d+)$/); return { text: t, x: +x, y: +y, w: +w, h: +h }; });
const SHOP = page(`
  CHOOSE CATEGORY @134,377,300x21
  ALL CATEGORIES @150,422,268x27
  ARCLIGHT PISTOL BATTERY [30 CAPI @1847,351,701x38
  Item Type: Battery @1845,420,190x20
  Capacity: 30 @1846,443,126x20
  This plasma cell has enough capacity for the Klaus b Werner Arclight @1846,492,703x23
  A03 SNIPER RIFLE MAGAZINE @417,534,458x24
  ARCLIGHT PISTOL BATTERY 130 @1260,535,453x26
  CAPI @1261,568,66x25
  Volume: 610 pscu @417,600,225x27
  Volume: go pscu @1259,600,207x28
  Ä 273 @1273,685,124x34
  Ä 396 @432,686,137x35
  QUICK BUY @1039,780,148x25
  QUICK BUY @187,783,153x25
  ARLINGTON RIFLE MAGAZINE @1262,854,429x24
  ARGUS HELMET YELLOW/GREY @420,858,473x26
  (20 CAPI @1262,888,126x27
  Volume: @419,893,93x20
  pscu @617,893,66x26
  Volume: 480 pscu @1262,920,223x26
  Ä 248 @1275,1004,130x35
  1,472 @481,1012,113x40
  QUICK BUY @1040,1101,147x26
  QUICK BUY @188,1110,155x27
  ATZKAV SNIPER RIFLE @1263,1172,322x27
  ARROWHEAD SNIPER RIFLE @422,1183,421x29
  18 CAPI @1263,1208,105x26
  BATTERY 116 CAPI @422,1218,266x27
  Volume: 4BD pscu @1263,1239,222x25
  Volume: @422,1254,94x21
  Ä 471 @1276,1323,117x35
  Ä 520 @435,1338,140x36
  QUICK BUY @1042,1421,147x27`);
const buys = (x, y, lines = SHOP) => shop.match(lines, { x, y })?.id ?? null;

test('in a shop everything on a card belongs to the name on it: the picture, the price and the button', () => {
  for (const [x, y] of [[260, 640], [640, 545], [500, 704], [260, 792]]) assert.equal(buys(x, y), 'A03 Sniper Rifle Magazine (15 Cap)', `${x}, ${y}`);
  for (const [x, y] of [[1110, 630], [1480, 580], [1330, 700], [1110, 790]]) assert.equal(buys(x, y), 'Arclight Pistol Battery (30 Cap)', `${x}, ${y}`);
  for (const [x, y] of [[260, 960], [660, 872], [520, 1030], [260, 1120]]) assert.equal(buys(x, y), 'Argus Helmet Yellow/Grey', `${x}, ${y}`);
  for (const [x, y] of [[1110, 960], [1480, 880], [1300, 1010]]) assert.equal(buys(x, y), 'Arlington Rifle Magazine (20 Cap)', `${x}, ${y}`);
  for (const [x, y] of [[260, 1280], [600, 1195]]) assert.equal(buys(x, y), 'Arrowhead Sniper Rifle Battery (16 Cap)', `${x}, ${y}: its name goes on in the second line`);
});
test('in a shop the panel leaves the whole card in view: the name, the price and the button', () => {
  const area = { x: 0, y: 0, width: 2560, height: 1440 };
  const on = (left, top) => SHOP.filter((l) => l.x > left - 60 && l.x < left + 800 && l.y > top - 20 && l.y < top + 290);
  for (const [left, top] of [[187, 534], [1039, 535], [187, 858], [1040, 854]]) {
    const lines = on(left, top);
    assert.ok(lines.some((l) => l.text === 'QUICK BUY') && lines.some((l) => /\d$/.test(l.text)), 'the price and the button are among them');
    for (const at of [{ x: left + 60, y: top + 90 }, { x: left + 300, y: top + 10 }, { x: left + 280, y: top + 170 }, { x: left + 80, y: top + 255 }]) {
      const { box } = shop.match(SHOP, at);
      assert.equal(box.own, true);
      for (const size of [{ width: 356, height: 170 }, { width: 356, height: 420 }]) {
        const p = placeCard({ at, size, area, name: box });
        assert.ok(p.x >= 0 && p.x + size.width <= area.width && p.y >= 0 && p.y + size.height <= area.height);
        const hidden = lines.filter((l) => l.x < p.x + size.width && l.x + l.w > p.x && l.y < p.y + size.height && l.y + l.h > p.y);
        assert.deepEqual(hidden.map((l) => l.text), [], JSON.stringify({ at, p }));
      }
    }
  }
});
/** Everything that comes up at evenly spread places of a card, but its outermost edge. */
const over = (finder, lines, [left, top, right, bottom]) => {
  const got = new Set();
  for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) got.add(finder.match(lines, { x: left + (i + 0.5) * (right - left) / 12, y: top + (j + 0.5) * (bottom - top) / 8 })?.id ?? null);
  return [...got];
};
test('of two shop cards side by side, the one the mouse is on', () => {
  const lines = page(`
    Ä 248 @637,502,65x17
    Ä 1,472 @216,506,80x20
    QUICK BUY @520,550,74x12
    BUY @144,555,27x11
    ATZKAV SNIPER RIFLE BATTERY @632,585,229x15
    ARROWHEAD SNIPER RIFLE @210,591,211x13
    18 CAPI @631,604,52x13
    BATTERY 116 CAPI @211,609,133x14
    Volume @632,620,42x10
    pscu @711,620,32x12
    Volume: 480 pscu @210,626,117x13
    Ä 471 @638,662,58x18
    520 @242,669,46x18
    QUICK BUY @520,710,74x14
    BUY @145,719,27x11`);
  assert.deepEqual(over(shop, lines, [497, 584, 878, 696]), ['Atzkav Sniper Rifle Battery (8 Cap)']);
  assert.deepEqual(over(shop, lines, [70, 590, 467, 704]), ['Arrowhead Sniper Rifle Battery (16 Cap)']);
});

// The terminal for cargo: a card for each commodity, with its name at the top left and its price at the right.
const TERMINAL = page(`
  SHOP INVENTORY @1704,268,176x17
  BUY @1724,321,37x18
  LOCAL MARKET VALUE @1906,321,227x18
  o SCU @2150,405,64x19
  COMPBOARD @1796,406,115x19
  OUT OF STOCK @1796,437,123x13
  Ä27 , OOO/SCU @2098,438,117x16
  AVAILABLE CARGO SIZE cscuj @1984,476,237x15
  ,.unr, @1537,502,38x9
  e @1732,580,19x17
  PARTY FAVORS @1794,580,153x19
  100 SCU @2123,580,88x19
  INVENTORY @1867,610,91x15
  Ä5, OOO/SCU @2106,613,106x15
  AVAILABLE CARGO SIZE cscU) @1982,651,237x15
  MAROK GEM @1793,754,115x19
  o SCU @2146,754,63x19
  OUT OF STOCK @1793,784,122x13
  n 60, OOO/SCU @2093,786,117x16
  AVAILABLE CARGO SIZE @1980,824,182x13
  LARANITE @1793,926,99x19
  831 SCU @2118,927,88x19
  HIGH INVENTORY @1791,957,142x13
  SOO/SCU @2137,959,70x15
  AVAILABLE CARGO SIZE @1978,997,182x12
  amnnoaa @1897,1020,319x35`);
const CARGO = [['Compboard', [1700, 392, 2236, 550]], ['Party Favors', [1700, 566, 2236, 724]], ['Marok Gem', [1700, 740, 2236, 896]], ['Laranite', [1700, 912, 2232, 1068]]];
const cargo = (...without) => createMatcher([...CARGO.map(([name]) => name), 'Laranite (Raw)', 'Compboard Crate', 'Gem', 'Party'].filter((name) => !without.includes(name)).map((name) => ({ id: name, name })));

test('at the terminal for cargo the whole card belongs to its commodity: the sign, the price and the sizes of the boxes', () => {
  for (const [name, card] of CARGO) assert.deepEqual(over(cargo(), TERMINAL, card), [name]);
  assert.deepEqual(cargo().all(TERMINAL, { x: 1300, y: 700 }).map((h) => h.id).sort(), CARGO.map(([name]) => name).sort());
});
test('a commodity there that nobody knows is not swapped for the one above or below', () => {
  for (const [name, card] of CARGO) assert.deepEqual(over(cargo(name, 'Gem', 'Party'), TERMINAL, card), [null], name);
});
test('and the panel leaves that card in view', () => {
  for (const [, [left, top, right, bottom]] of CARGO) {
    for (const at of [{ x: left + 90, y: top + 30 }, { x: right - 60, y: bottom - 30 }]) {
      const { box } = cargo().match(TERMINAL, at);
      const p = placeCard({ at, size: { width: 400, height: 300 }, area: { x: 0, y: 0, width: 2560, height: 1440 }, name: box });
      assert.ok(p.x + 400 <= left || p.x >= right || p.y + 300 <= top || p.y >= bottom, JSON.stringify({ at, p }));
    }
  }
});

test('at that terminal the small print may be misread', () => {
  const as = (text) => TERMINAL.map((l) => (/^AVAILABLE/.test(l.text) ? { ...l, text } : l));
  for (const text of ['AVAItA8Lt CARCO SIZE (Stu)', 'AVAIUett CARCO SIZE (SW)', 'AVAILAUE CARGO SIZE tscu)', 'AVAItAett CARCO SIZE (SCU)']) {
    const lines = as(text).map((l) => (l.text === text ? { ...l, w: 237 } : l));
    for (const [name, card] of CARGO) assert.deepEqual(over(cargo(), lines, card), [name], text);
  }
  const part = (text, x, w) => TERMINAL.map((l) => (/^AVAILABLE/.test(l.text) ? { ...l, text, x: l.x + x, w } : l));
  for (const lines of [part('AVAILABLE unco', 0, 137), part('CARCO SIZE (SW)', 91, 146)]) {
    for (const [name, card] of CARGO) assert.deepEqual(over(cargo(), lines, card), [name], JSON.stringify(lines[7]));
  }
  for (const [name, card] of CARGO) assert.deepEqual(over(cargo(), part('AVAILABLE', 0, 82), card).filter((id) => id && id !== name), [], 'that word alone may stand on any page');
});
// The same page at 720 pixels, where hardly a word is read right.
const SMALL = page(`
  SHOP INVENTORY @852,134,88x8
  BUY @862,160,18x9
  LOCAL MRKET VALUE @953,160,114x10
  o SCU @1075,202,33x10
  CONPBOARO @898,203,58x10
  OUT OF STOCK @898,218,61x7
  ooozscu @1072,219,36x8
  CARCO @1038,238,23x7
  PARTY FAVORS @898,290,76x10
  100 SCU @1062,290,44x10
  NEOIun INVENTORY @897,305,83x8
  as. ooozscu @1053,306,53x8
  tscu) @1088,325,22x8
  CARCO @1036,326,24x6
  NAROK GEN @896,376,58x11
  our OF STOCK @896,392,61x7
  560. ooozscu @1046,393,59x8
  CARCO @1036,412,23x6
  LARANITE @896,463,50x10
  831 SCU @1059,463,44x10
  HIGH INVENTORY @896,478,71x7`);
test('a commodity there whose name was not made out does not get the price of the next one, however small the print', () => {
  for (const y of [240, 250, 260, 270]) assert.equal(cargo().match(SMALL, { x: 861, y }), null, `Compboard at ${y}`);
  for (const y of [415, 430, 443]) assert.equal(cargo().match(SMALL, { x: 861, y }), null, `Marok Gem at ${y}`);
  assert.equal(cargo().match(SMALL, { x: 920, y: 296 })?.id, 'Party Favors');
  assert.equal(cargo().match(SMALL, { x: 920, y: 468 })?.id, 'Laranite');
});

// The list of parts for a slot of the ship, beside the list of its slots.
const LOADOUT = page(`
  Liveries @508,386,116x24
  Systems @722,388,125x30
  Cooler 2 @276,512,124x24
  Fortitude @1074,514,130x25
  Hydrocel @278,546,118x27
  Cooler @282,652,100x24
  Available: I @1076,660,170x24
  In Ike: @1078,698,84x20
  Roughneck @1082,790,154x28
  EOUPPED @1120,882,125x22
  Quantum Drive @296,932,218x26
  Available: O @1084,932,172x26
  X UNEOUIP @1333,954,144x24
  Eos @298,964,49x22
  1 @1238,968,16x22
  use: @1114,970,54x20
  Shield Generator 1 @304,1068,277x24
  Bulwark @304,1102,110x21`);
const parts = createMatcher(['Fortitude', 'Roughneck', 'Hydrocel', 'Eos', 'Bulwark'].map((name) => ({ id: name, name })));
test('in the loadout of a ship the whole card belongs to the part on it: the sign of its maker, the numbers and the button', () => {
  assert.deepEqual(over(parts, LOADOUT, [816, 494, 1500, 742]), ['Fortitude']);
  assert.deepEqual(over(parts, LOADOUT, [816, 766, 1504, 1016]), ['Roughneck']);
  const read = LOADOUT.map((l) => ({ ...l, text: l.text.replace('In Ike:', 'In Use: 0') }));
  assert.equal(parts.own(read), null, 'such a card is not the box of the inventory');
  assert.deepEqual(over(parts, read, [816, 766, 1504, 1016]), ['Roughneck']);
});
test('a number on such a card belongs to nothing in the list beside it, also when the card was not made out', () => {
  assert.equal(parts.match(LOADOUT, { x: 340, y: 974 })?.id, 'Eos');
  const poor = LOADOUT.filter((l) => !/^Available/.test(l.text));
  for (const x of [830, 902, 1000, 1180]) for (const y of [960, 972, 985]) assert.notEqual(parts.match(poor, { x, y })?.id, 'Eos', `${x}, ${y}`);
  // The foot of a card of which only the last line was read, as at 1080p.
  const foot = page(`
    In Use: @538,348,44x10
    Roughneck @540,394,78x14
    EOUPPED @560,440,63x12
  `);
  assert.equal(parts.match(foot, { x: 674, y: 363 }), null);
  assert.equal(parts.match(foot.slice(1), { x: 600, y: 380 })?.id, 'Roughneck', 'with nothing above it is the nearest');
});
test('on such a card too the small print may be misread', () => {
  for (const [free, used] of [['Awil•bh: O', 'In the:'], ['Awmh: O', 'In Lhe:'], ['Av•kble: 1', 'h the:'], ['Avübh: O', 'In I.ke:']]) {
    const lines = LOADOUT.map((l) => (/^Available/.test(l.text) ? { ...l, text: free } : /^In Ike/.test(l.text) ? { ...l, text: used } : l));
    assert.deepEqual(over(parts, lines, [816, 494, 1500, 742]), ['Fortitude'], free);
    assert.deepEqual(over(parts, lines, [816, 766, 1504, 1016]), ['Roughneck'], free);
  }
});
test('the number in use on a card is not one of the slot at the same height in the list beside it', () => {
  const lines = page(`
    Cooler @140,325,50x12
    Hydrocel @142,343,59x14
    In Ike: @539,348,43x11
    Roughneck @540,395,77x14
    EOUPPED @560,440,62x11
    X UNEOUIP @666,477,73x12
    Eos @149,482,25x11
    I @619,484,8x12
    h the: @542,485,43x10
    Bulwark @152,550,55x11`);
  for (const [x, y] of [[623, 502], [623, 490], [640, 495]]) assert.notEqual(parts.match(lines, { x, y })?.id, 'Eos', `${x}, ${y}`);
});
test('in the list of slots beside them the whole slot belongs to the part in it', () => {
  const slots = [['Hydrocel', [268, 492, 768, 608]], ['Eos', [280, 902, 772, 1016]], ['Bulwark', [284, 1040, 772, 1156]]];
  for (const [name, slot] of slots) assert.deepEqual(over(parts, LOADOUT, slot), [name]);
  assert.deepEqual(over(parts, LOADOUT, [268, 628, 768, 744]), [null], 'the part in "Cooler" was not read');
  assert.deepEqual(over(parts, LOADOUT, [272, 768, 768, 876]), [null], 'nothing of this slot was read');
  for (const [a, b] of [['Cooler 2', 'Cwler 2'], ['Quantum Drive', "Q'.æntl.un Drive"], ['Quantum Drive', 'Owntun DrWe'], ['Shield Generator 1', '%ield aenerator 1'], ['Shield Generator 1', 'eti•td G•nerator 1']]) {
    const lines = LOADOUT.map((l) => (l.text === a ? { ...l, text: b } : l));
    for (const [name, slot] of slots) assert.deepEqual(over(parts, lines, slot), [name], b);
  }
  const plant = [...LOADOUT.filter((l) => l.text !== 'Hydrocel'), ...page(`
    Pomr Plant 1 @290,793,209x25
    Roughneck @294,826,144x27`)];
  assert.deepEqual(over(parts, plant, [272, 768, 768, 876]), ['Roughneck']);
  assert.deepEqual(over(parts, plant, [268, 492, 768, 608]), [null]);
});
test('a slot that was missed does not get the part of the next one, of which only the name was read', () => {
  const lines = page(`
    Cooler 2 @183,341,84x16
    Hydrocel @185,363,79x19
    Cooler 1 @187,434,85x18
    Drive @291,621,51x15
    Eos @198,642,33x15
    Shield Generator 1 @202,711,185x17
    Bulwark @203,734,73x14`);
  for (const y of [530, 560, 571, 581]) assert.equal(parts.match(lines, { x: 195, y }), null, `${y}`);
  assert.equal(parts.match(lines, { x: 205, y: 648 })?.id, 'Eos');
});
test('nor in a small window, where half of that list is missing or misread', () => {
  const above = page(`
    Cooler 2 @114,213,53x10
    Cooler 1 @117,272,53x10
    Rougtmeck @450,328,64x12
    X UNEOUIP @555,397,60x11
    Eos @124,402,20x10
    Shield Generator 1 @126,444,116x10
    Bulwark @126,459,46x9`);
  assert.equal(parts.match(above, { x: 142, y: 348 }), null, 'on the slot of the Roughneck, of which nothing was read');
  assert.equal(parts.match(above, { x: 133, y: 407 })?.id, 'Eos');
  assert.equal(parts.match(above.filter((l) => !/^(?:Shield|Bulwark)/.test(l.text)), { x: 142, y: 348 }), null, 'no part was read where it should be');
  const under = page(`
    Coder 2 @114,213,53x11
    Cooler I @118,271,52x12
    Po—• Plant 1 @121,329,87x11
    Roughneck @121,344,61x12
    Drive @182,388,32x9
    Eog @124,402,21x9
    Shield @126,445,38x10`);
  for (const lines of [under, under.filter((l) => !/Plant/.test(l.text))]) {
    assert.equal(parts.match(lines, { x: 133, y: 407 }), null, 'on the slot of the Eos, which was misread');
    assert.equal(parts.match(lines, { x: 133, y: 350 })?.id, 'Roughneck');
  }
});
test('a list of kinds of things is not a list of slots', () => {
  const kinds = page(`
    Cooler @90,520,70x26
    Power Plant @90,570,150x26
    Quantum Drive @90,620,180x26
    Shield Generator @90,670,220x26`);
  for (const [x, y] of [[260, 640], [240, 560], [640, 545], [500, 704], [260, 792]]) assert.equal(buys(x, y, [...SHOP, ...kinds]), 'A03 Sniper Rifle Magazine (15 Cap)', `${x}, ${y}`);
});
// Where things are made: a card for each material that goes into it, and beside them the thing itself in large letters.
const MAKING = page(`
  v FRAME @1048,333,121x23
  ALUMINUM @1178,383,98x16
  1000 Avg. Q @1476,383,118x21
  1 SCU @855,480,60x17
  v STOCK @1050,541,118x22
  2/ 2 SCU @1690,589,82x17
  HEPHAESTANITE @1180,590,152x17
  1000 Avg. Q @1477,590,117x20
  BARREL @1083,748,106x22
  2/2 SCU @1692,794,81x17
  1000 Avg. Q @1479,795,117x21
  IRON @1183,798,43x17
  P4-AR RIFLE @1869,823,214x30
  STATISTICS @1868,932,149x23`);
const making = createMatcher(['Aluminum', 'Hephaestanite', 'Iron', 'P4-AR Rifle'].map((name) => ({ id: name, name })));
test('where things are made, the whole card belongs to its material', () => {
  assert.deepEqual(over(making, MAKING, [1042, 331, 1787, 511]), ['Aluminum']);
  assert.deepEqual(over(making, MAKING, [1043, 537, 1788, 719]), ['Hephaestanite']);
  assert.deepEqual(over(making, MAKING, [1047, 743, 1790, 926]), ['Iron']);
  assert.equal(making.match(MAKING, { x: 1900, y: 840 })?.id, 'P4-AR Rifle');
  const less = MAKING.map((l) => (l.text === '1000 Avg. Q' ? { ...l, text: '85 Avg. Q', x: l.x + 10, w: l.w - 21 } : l));
  assert.deepEqual(over(making, less, [1043, 537, 1788, 719]), ['Hephaestanite'], 'poorer material, so a shorter number');
});
test('in a list the space under a name is not given to the next name', () => {
  const lines = MAKING.filter((l) => !/Avg/.test(l.text));
  for (const x of [1089, 1151, 1182, 1259, 1300]) for (const y of [490, 504, 512, 540, 560]) assert.notEqual(making.match(lines, { x, y })?.id, 'Hephaestanite', `${x}, ${y}`);
  assert.equal(making.match(lines, { x: 1250, y: 580 })?.id, 'Hephaestanite');
  assert.equal(making.match(lines, { x: 1250, y: 430 })?.id, 'Aluminum');
});
test('a name on a card that was only half read is not taken for the shorter one', () => {
  assert.equal(buys(1110, 1280), null, '"ATZKAV SNIPER RIFLE" and "18 CAPI", where BATTERY was missed');
  const missed = SHOP.filter((l) => l.text !== 'BATTERY 116 CAPI');
  assert.equal(buys(260, 1280, missed), null, 'there is room for a line under the name');
  assert.equal(buys(640, 545), 'A03 Sniper Rifle Magazine (15 Cap)', 'here a line is missing too, but only one name starts like this');
});
test('a card counts from its own name on, although the one above was only read in part', () => {
  const lower = page(`
    (15 CAPI @417,567,121x27
    Volume: 610 pscu @417,600,225x27
    Ä 396 @432,686,137x35
    QUICK BUY @187,783,153x25
    ARGUS HELMET YELLOW/GREY @419,858,474x26
    Volume: @419,894,93x20
    Ä 1,472 @433,1013,161x39`);
  assert.equal(buys(660, 872, lower), 'Argus Helmet Yellow/Grey');
  assert.equal(buys(260, 700, lower), null);
});
test('the words and numbers on a card may be misread', () => {
  const card = page(`
    ATZKAV SNIPER RIFLE BATTERY @1263,1171,460x28
    1B CAPI @1263,1208,104x26
    Volurne• "BC) pscu @1263,1239,223x25`);
  assert.equal(buys(1110, 1280, card), 'Atzkav Sniper Rifle Battery (8 Cap)');
  for (const text of ['Voiurne•', 'Vo\\urne 480 pscu', 'Volume_', 'Volumæ', 'Vo{urne•', 'Volutne', 'voturne• iZLJLIU PhLU', 'Volurnp- 480 uSCLJ', 'Volurneu 480', 'V01ume• iZLJULJ', 'Volu,ne', 'VoEurnev', 'vo ume• b IU', 'Volurn€*']) assert.equal(buys(1110, 1280, card.map((l) => (/^Vol/.test(l.text) ? { ...l, text } : l))), 'Atzkav Sniper Rifle Battery (8 Cap)', text);
});
test('a shop card that was not made out does not get the price of the one on its left', () => {
  const lines = SHOP.filter((l) => l.y > 840 && l.text !== 'Volume: 480 pscu');
  for (const x of [1000, 1016, 1040]) for (const y of [960, 1000, 1080]) assert.notEqual(buys(x, y, lines), 'Argus Helmet Yellow/Grey', `${x}, ${y}`);
});
test('what the shop shows of the chosen thing counts only under the mouse', () => {
  assert.equal(buys(2200, 368), 'Arclight Pistol Battery (30 Cap)');
  assert.equal(shop.own(SHOP), null);
  assert.equal(buys(1700, 1500), null);
});
test('all names of a shop, each in full', () => {
  assert.deepEqual(shop.all(SHOP, { x: 0, y: 0 }).map((h) => h.id).sort(), ['A03 Sniper Rifle Magazine (15 Cap)', 'Arclight Pistol Battery (30 Cap)', 'Argus Helmet Yellow/Grey', 'Arlington Rifle Magazine (20 Cap)', 'Arrowhead Sniper Rifle Battery (16 Cap)']);
});

// --- Readings of edges, pictures and small windows that named a neighbour ---
test('at the terminal for cargo a card begins well above its name, and there the one above it has ended', () => {
  const low = page(`
    COMPBOARD @1347,304,86x14
    o SCU @1613,304,47x14
    OUT OF STOCK @1346,327,93x10
    AVAILABLE CARGO SIZE @1488,357,136x11
    PARTY FAVORS @1346,435,114x14
    100 SCU @1592,435,66x14
    INVENTORY @1400,458,68x11
    AVAILABLE CARGO SIZE (SCU) @1486,488,178x11
    MAROK GEM @1345,566,85x14
    OUT OF STOCK @1344,588,92x10
    AVAILABLE CARGO SIZE @1484,618,138x10`);
  for (const x of [1290, 1416, 1640]) for (const y of [422, 424, 427]) assert.equal(cargo().match(low, { x, y })?.id, 'Party Favors', `${x}, ${y}`);
  for (const y of [406, 414]) assert.equal(cargo().match(low, { x: 1416, y })?.id, 'Compboard', `${y} is still the card above`);
});
test('a name there that goes on in a second line, which was read together with the picture, is not taken for the first line alone', () => {
  const scrap = createMatcher(['Construction Materials', 'Construction Material Salvage', 'Laranite'].map((name) => ({ id: name, name })));
  const lines = (...second) => [...TERMINAL.filter((l) => l.y < 740 || l.y > 900), ...page(`
    CONSTRUCTION MATERIAL @1793,742,240x19
    o SCU @2146,754,63x19
    OUT OF STOCK @1793,798,122x13
    AVAILABLE CARGO SIZE @1980,824,182x13`), ...second];
  for (const y of [752, 800, 860]) {
    assert.equal(scrap.match(lines({ text: 'LAX SALVAGE', x: 1718, y: 766, w: 172, h: 26 }), { x: 1740, y }), null, `${y}`);
    assert.equal(scrap.match(lines(), { x: 1740, y }), null, `nothing of the second line was read, but what stands under a name is a line lower: ${y}`);
    assert.equal(scrap.match(lines({ text: 'SALVAGE', x: 1794, y: 770, w: 90, h: 19 }), { x: 1740, y })?.id, 'Construction Material Salvage');
  }
});
test('in a shop a card ends where the name on the next one begins, also when that one was not made out', () => {
  const lines = page(`
    ARCLIGHT PISTOL BATTERY 130 @862,366,310x18
    CAPI @862,389,45x17
    Volume: go pscu @861,410,141x18
    Ä 273 @870,468,86x23
    QUICK BUY @710,533,102x17
    ARLINGTON RIFLE MAGAZINE @863,584,293x17
    (20 CAPI @862,608,87x18
    pscu @972,630,44x18
    Ä 248 @872,687,90x24
    QUICK BUY @711,753,101x18`);
  for (const x of [731, 900, 1100]) for (const y of [585, 590]) assert.notEqual(buys(x, y, lines), 'Arclight Pistol Battery (30 Cap)', `${x}, ${y}`);
  for (const y of [536, 545]) assert.equal(buys(760, y, lines), 'Arclight Pistol Battery (30 Cap)', 'the button is still a part of the card above');
});
test('in a shop "Volume:" is often read without its beginning, and still there is a card', () => {
  const lines = page(`
    ARLINGTON RIFLE MAGAZINE @1262,854,429x24
    (20 CAPI @1262,888,126x27
    Volume: 480 pscu @1262,920,223x26
    Ä 248 @1275,1004,130x35
    QUICK BUY @1040,1101,147x26
    ATZKAV SNIPER RIFLE BATTERY @1263,1172,460x27
    18 CAPI @1263,1208,105x26
    480 pscu @1370,1239,115x25
    Ä 471 @1276,1323,117x35
    QUICK BUY @1042,1421,147x27`);
  for (const [x, y] of [[1110, 1290], [1480, 1190], [1330, 1340], [1110, 1430]]) assert.equal(buys(x, y, lines), 'Atzkav Sniper Rifle Battery (8 Cap)', `${x}, ${y}`);
  assert.equal(buys(1900, 1200, lines), null, 'what stands on a card is not the name of anything beside it');
  assert.equal(buys(1110, 960, SHOP), 'Arlington Rifle Magazine (20 Cap)');
});
test('in a shop a card goes on to where the next column begins, and beside the last one stands nothing of it', () => {
  const lines = page(`
    A03 SNIPER RIFLE MAGAZINE @381,487,417x21
    ARCLIGHT PISTOL BATTERY 130 @1149,489,414x23
    CAPI @1150,519,60x23
    Volume: 610 pscu @381,547,204x24
    Volume: go pscu @1148,547,189x25
    Ä 273 @1161,625,113x31
    Ä 396 @393,626,125x31
    QUICK BUY @947,711,135x23
    QUICK BUY @170,715,140x22`);
  for (const x of [820, 835, 850]) assert.equal(buys(x, 496, lines), 'A03 Sniper Rifle Magazine (15 Cap)', `${x}`);
  assert.equal(buys(930, 520, lines), 'Arclight Pistol Battery (30 Cap)');
});
test('in a shop a name whose second line was missed is not taken for the shorter one', () => {
  const legs = createMatcher(['TrueDef-Pro Legs', 'TrueDef-Pro Legs Gold/Grey/Black'].map((name) => ({ id: name, name })));
  const lines = (volume) => [...page(`
    TRUEDEF-PRO LEGS @862,798,205x18
    Ä 471 @873,906,80x24
    QUICK BUY @712,972,102x19`), { text: 'Volume:', x: 864, y: volume, w: 60, h: 14 }, { text: 'pscu', x: 973, y: volume - 2, w: 43, h: 17 }];
  assert.equal(legs.match(lines(850), { x: 1193, y: 875 }), null, 'there is room for a line between the name and the volume');
  assert.equal(legs.match(lines(824), { x: 1100, y: 875 })?.id, 'TrueDef-Pro Legs');
});
test('in a shop the last line of a longer name is no thing of its own, when the line above it was read with the picture or lies outside of what was read', () => {
  const blades = createMatcher(['Drake Corsair PHB Flight Blade', 'Blade', 'Laranite'].map((name) => ({ id: name, name })));
  const card = page(`
    BLADE @1731,1634,132x33
    Volume: 480 pscu @1731,1672,300x34
    Ä 471 @1745,1790,150x44
    QUICK BUY @1400,1900,190x34`);
  const above = (text, x, w, h) => ({ text, x, y: 1591, w, h });
  const at = { x: 1900, y: 1700 };
  assert.equal(blades.match(card, at)?.id, 'Blade');
  assert.equal(blades.match([above('Ill DRAKE CORSAIR PHB FLIGHT', 1482, 893, 143), ...card], at), null, 'a part of the picture was read as huge letters');
  assert.equal(blades.match([above('DRAKE CORSAIR PHB FLIGHT', 1731, 640, 33), ...card], at)?.id, 'Drake Corsair PHB Flight Blade');
  assert.equal(blades.match(card.map((l) => (l.text === 'BLADE' ? { ...l, edge: true } : l)), at), null, 'nothing above it was read');
  assert.equal(blades.match(card.map((l) => (l.text === 'BLADE' ? { ...l, text: 'LARANITE', edge: true } : l)), at)?.id, 'Laranite', 'no longer name ends like that');
});
test('where things are made, the X at the end of a row that takes the material out belongs to that material', () => {
  for (const [name, y] of [['Hephaestanite', 700], ['Iron', 748], ['Iron', 760], ['Iron', 805], ['Iron', 900]]) for (const x of [1796, 1812]) assert.equal(making.match(MAKING, { x, y })?.id, name, `${x}, ${y}`);
  assert.equal(making.match(MAKING, { x: 1900, y: 840 })?.id, 'P4-AR Rifle');
});
test('places in a ship for other kinds of parts are places too', () => {
  const kinds = createMatcher(['C8R Pisces Standard Flight Blade', 'Fabian', 'Chernykh', 'Vesta', 'REP-8 EMP Generator', 'SureGrip PR-S1 Tractor Beam', 'SureGrip HV-S2 Tractor Beam', 'Tractor Beam', 'Missile Rack', 'Bulldog', 'Talon', 'Eos'].map((name) => ({ id: name, name })));
  const at = (lines, x, y) => kinds.match(lines, { x, y })?.id ?? null;
  const radar = page(`
    Flight Blade 2 @159,652,103x14
    C8R Pisces Standard Flight @159,669,179x13
    Blade @159,684,36x11
    Radar 1 @162,721,58x12
    Fabian @162,739,42x11
    Radar 2 @166,790,56x12
    Chernykh @166,807,61x14`);
  assert.equal(at(radar, 319, 734), 'Fabian');
  assert.equal(at(radar, 200, 672), 'C8R Pisces Standard Flight Blade', 'its second line is no title of a place');
  assert.equal(at(radar.filter((l) => l.text !== 'Fabian'), 319, 734), null, 'the part in it was not read, and the one above is another');
  const paint = page(`
    Quantum Drive 2 @159,672,123x12
    Vesta @158,689,36x11
    Paint @162,741,36x12
    EMP 1 @166,810,44x12
    REP-8 EMP Generator @166,828,146x10`);
  assert.equal(at(paint, 203, 745), null, 'nothing is in it');
  assert.equal(at(paint, 203, 832), 'REP-8 EMP Generator');
  const beams = page(`
    Tractor Beam i @275,512,231x24
    SureGrip PR-SI Tractor Beam @278,548,389x26
    Tractor Beam 2 @281,651,229x24
    SureGrip HV-S2 Tractor Beam @284,685,395x28`);
  assert.equal(at(beams, 317, 682), 'SureGrip HV-S2 Tractor Beam', 'what the place is called is no thing in it');
  // How the game calls these places is not known for all of them.
  const other = page(`
    Hardpoint 1 @162,641,90x12
    Bulldog @162,659,58x11
    Nose Left @162,710,76x12
    Talon @166,779,42x12`);
  assert.equal(at(other, 190, 716), null, 'here nothing says that this is another place, but its line stands well under the part above');
  assert.equal(at(other, 190, 664), 'Bulldog');
});
test('"Stock" in the name of a part is not what a terminal says about a thing', () => {
  const rack = createMatcher(['Freelancer Stock Missile Rack', 'Roughneck', 'Hydrocel'].map((name) => ({ id: name, name })));
  const lines = page(`
    Cooler 2 @138,256,62x12
    Freelancer Stock Missile @537,256,176x12
    Hydrocel @138,272,59x14
    Rack @537,272,29x12
    Available: 1 @538,330,86x12
    In Use: @538,348,44x10
    Roughneck @540,394,66x14
    Available: O @542,466,86x14`);
  assert.equal(rack.match(lines, { x: 678, y: 301 })?.id, 'Freelancer Stock Missile Rack');
});

const BOX = page(`
  TOUCH TO START @2036,386,132x18
  TS-2 @2056,556,54x20
  Volume: 756000 pscu @2056,586,262x24
  Item Type: Quantum Drive @2056,648,302x24
  Manufacturer: Wei-Tek @2056,678,272x24
  Size: 3 @2056,712,78x20
  Grade: A @2056,742,92x20
  Class: Military @2056,772,166x26
  Advanced protective plating provides the TS-2 @2056,830,552x24
  with superior durability and protection against the @2056,864,602x24`);
const owned = (lines) => shop.own(lines)?.id ?? null;
const called = (name, rest = BOX) => rest.map((l) => (l.text === 'TS-2' ? { ...l, text: name, w: name.length * 13 } : l));

test("the box of an item, which the inventory opens far from the mouse", () => {
  assert.deepEqual(shop.own(BOX), { id: 'TS-2', score: 1, title: 'TS-2', box: { x: 2056, y: 556, w: 602, h: 332 } });
  assert.equal(shop.match(BOX, { x: 3164, y: 1264 }), null, 'the mouse is nowhere near it');
  assert.equal(owned(called('Mil/3/A TS-2')), 'TS-2', 'some players have a language pack that says class, size and grade first');
  assert.equal(owned(called('Sth/l/C HeatSafe')), 'HeatSafe');
  assert.equal(owned(called('M3A Cannon Defense Division')), 'M3A Cannon Defense Division');
  assert.equal(owned(called('Karna "Alpine Sunset"').flatMap((l) => (l.text.startsWith('Karna') ? [{ ...l, y: 526 }, { ...l, text: 'Rifle', w: 60 }] : l))), 'Karna "Alpine Sunset" Rifle', 'over two lines');
});
test('a letter that was misread in the name of a box, when the text below it has the name right', () => {
  const about = (name, thing) => called(name).map((l) => ({ ...l, text: l.text.replace('TS-2 with', `${thing} with`).replace('the TS-2', `the ${thing}`) }));
  assert.equal(owned(called('Mil/3/A S-2')), 'TS-2');
  assert.equal(owned(about('S-2', 'drive')), null, 'nothing else says so');
  assert.equal(owned(called('Sth/i/C "eatsafe').map((l) => (l.text.startsWith('Sth') ? { ...l, h: 38 } : l.text === 'Size: 3' ? { ...l, text: 'Size: 1' } : l))), 'HeatSafe', 'the misread mark makes the line taller, but not wider');
  assert.equal(owned(about('M3A Cannon Winter Camo', 'M3A Cannon')), null, 'that is more than a letter');
  assert.equal(owned(about('CQ8 Rifle', 'CQ7 Rifle')), null, 'another number is another thing');
});
const guns = createMatcher([['M3A Cannon', 1], ['M5A Cannon', 3], ['M6A Cannon', 4], ['M7A Cannon', 5], ['M8A Cannon', 6], ['VariPuck S1 Gimbal Mount', 1], ['VariPuck S4 Gimbal Mount', 4], ['VariPuck S5 Gimbal Mount', 5], ['VariPuck S6 Gimbal Mount', 6], ['VariPuck S7 Gimbal Mount', 7],
  ['MSD-212 Missile Rack', 2], ['MSD-313 Missile Rack', 3], ['MSD-515 Missile Rack', 5], ['MSD-524 Missile Rack', 5], ['Lightstrike IV Cannon', 4], ['Lightstrike V Cannon', 5], ['MVSA Cannon', 2], ['AD5B Ballistic Gatling', 5], ['SunFlare', 1], ['Observer', 2], ['Observer-Max', 3], ['Fullspec', 2], ['DynaFlex']].map(([name, size]) => ({ id: name, name, size })));
const sized = (name, line) => guns.own(called(name).flatMap((l) => (l.text !== 'Size: 3' ? l : line ? { ...l, text: line } : [])))?.id ?? null;
test('a number that was misread in the name of a box, when the box says the size', () => {
  for (const [name, size, want] of [['MSA Cannon', 3, 'M5A Cannon'], ['MSA Cannon', 4, 'M6A Cannon'], ['MBA Cannon', 6, 'M8A Cannon'], ['MIA Cannon', 5, 'M7A Cannon'], ['VariPuck Sl Gimbal Mount', 1, 'VariPuck S1 Gimbal Mount'],
    ['VariPuck SL Gimbal Mount', 4, 'VariPuck S4 Gimbal Mount'], ['VariPuck SS Gimbal Mount', 5, 'VariPuck S5 Gimbal Mount'], ['VariPuck SS Gimbal Mount', 6, 'VariPuck S6 Gimbal Mount'], ["VariPuck S' Gimbal Mount", 7, 'VariPuck S7 Gimbal Mount'],
    ['MSD.SIS Missile Rack', 5, 'MSD-515 Missile Rack'], ['MSO-S24 Missile Rack', 5, 'MSD-524 Missile Rack']]) for (const line of [`Size: ${size}`, `Size. ${size}`]) assert.equal(sized(name, line), want, `${name}, ${line}`);
  for (const line of [null, 'Size: S', 'Size: 8']) assert.equal(sized('MSA Cannon', line), null, `${line}: it may be any of them`);
  assert.equal(sized('MSA Cannon', 'Size: 2'), 'MVSA Cannon', 'no other of that size is called nearly like that');
});
test('the size may be read as a letter', () => {
  for (const [name, line, want] of [['VariPuck SS Gimbal Mount', 'Size: S', 'VariPuck S5 Gimbal Mount'], ['ADSB Ballistic Gatling', 'Size: S', 'AD5B Ballistic Gatling'], ['MSO-SIS Missile Rack', 'Size: S', 'MSD-515 Missile Rack'],
    ['VariPuck Sl Gimbal Mount', 'Size: I', 'VariPuck S1 Gimbal Mount'], ['VariPuck SI Gimbal Mount', 'Size: |', 'VariPuck S1 Gimbal Mount']]) assert.equal(sized(name, line), want, `${name}, ${line}`);
  for (const line of ['Site: 3', 'Sire: 3']) assert.equal(sized('MSA Cannon', line), null, 'where the word was misread too, the print is so small that the number may be wrong');
});
test('0 is a size too: a name that lost its last word is not another part', () => {
  const coolers = createMatcher([['Winter-Star', 1], ['Winter-Star SL', 0], ['Broadspec', 2], ['Broadspec-Go', 0]].map(([name, size]) => ({ id: name, name, size })));
  const says = (name, line) => coolers.own(called(name).map((l) => (l.text === 'Size: 3' ? { ...l, text: line } : l)))?.id ?? null;
  for (const line of ['Size: 0', 'Size: O', 'Size: o']) {
    assert.deepEqual([says('Winter-Star', line), says('Broadspec-', line)], [null, null], line);
    assert.deepEqual([says('Winter-Star SL', line), says('Broadspec-Go', line)], ['Winter-Star SL', 'Broadspec-Go'], line);
  }
  assert.equal(says('Winter-Star', 'Size: 1'), 'Winter-Star');
});
const kin = createMatcher([['Greycat ROC Ore Pod'], ['Greycat ROC-DS Ore Pod'], ['Seeker IX Torpedo', 9], ['Seeker IX-G Torpedo', 9], ['TaskForce I Missile', 1], ['TaskForce I-G Missile', 1], ['Colossus', 1], ['Colossus Bomb'], ['Burke QD', 1], ['DR Model-XJ3 Repeater', 3], ['DR Model-XJ2 Repeater', 2],
  ['Flood', 1], ['DynaFlux', 1], ['Veil', 1], ['Observer-Max', 3], ['TS-2', 3]].map(([name, size]) => ({ id: name, name, size })));
const says = (name, line = null) => kin.own(called(name).flatMap((l) => (l.text !== 'Size: 3' ? l : line ? { ...l, text: line } : [])))?.id ?? null;
test('a short word in the middle of a name that was misread, or read as a part of the next one, is not left out', () => {
  for (const name of ['Greycat ROCEOre Pod', 'Greycat ROC- Sore Pod', 'Greycat ROG ore Pod']) assert.equal(says(name), null, name);
  for (const [name, line] of [['Seeker IX•O Torpedo', 'Size: 9'], ['Seeker IX-O Torpedo', 'Size:'], ['Seeker IX-O Torpedo', null], ['TaskForce I-CMissile', 'Size: 1']]) assert.equal(says(name, line), null, `${name}, ${line}`);
  assert.deepEqual([says('Greycat ROC Ore Pod'), says('Greycat ROC-DS Ore Pod'), says('Greycat R0C 0re Pod')], ['Greycat ROC Ore Pod', 'Greycat ROC-DS Ore Pod', 'Greycat ROC Ore Pod']);
  assert.deepEqual([says('Seeker IX Torpedo', 'Size: 9'), says('Seeker IX-G Torpedo', 'Size: 9')], ['Seeker IX Torpedo', 'Seeker IX-G Torpedo']);
});
test('the box of a part always says its size: without one, a name that a longer one begins with may be only its beginning', () => {
  assert.equal(says('Colossus'), null, 'it may be the bomb');
  assert.equal(says('Colossus', 'Size: 1'), 'Colossus');
  assert.equal(says('Colossus', 'Size:'), 'Colossus', 'its number was not made out, but it has one');
  assert.equal(says('Colossus Bomb'), 'Colossus Bomb');
  assert.equal(says('Veil'), 'Veil', 'no longer name begins like that');
});
test('words of two letters are misread too', () => {
  assert.equal(says('Burke OD', 'Size: 1'), 'Burke QD');
  assert.equal(says('Greycat ROC-OS Ore Pod'), 'Greycat ROC-DS Ore Pod');
  assert.equal(says('OR Modet-XJ3 Repeater', 'Size: 3'), 'DR Model-XJ3 Repeater');
});
test('what a language pack writes before a name may be misread, and stands in lists as well', () => {
  for (const [name, line, want] of [['civmo Flood', 'Size: 1', 'Flood'], ['Mit/VB DynaFtux', 'Size: 1', 'DynaFlux'], ['Ind/3/O Observer-Max', 'Size: 3', 'Observer-Max']]) assert.equal(says(name, line), want, name);
  assert.equal(says('Civil Flood', 'Size: 1'), null, 'that is a word of a name');
  const list = page(`
    Mil/3/A TS-2 @100,100,160x20
    Ind/3/D Observer-Max @100,140,260x20`);
  assert.deepEqual([110, 150].map((y) => kin.match(list, { x: 120, y })?.id), ['TS-2', 'Observer-Max']);
});
test('the size in the lower box, of what the player carries, does not count for the upper one', () => {
  const lower = called('M6A Cannon').filter((l) => l.y > 500).map((l) => ({ ...l, y: l.y + 400, text: l.text === 'Size: 3' ? 'Size: 4' : l.text }));
  const both = (line) => guns.own([...called('MSA Cannon').flatMap((l) => (l.text !== 'Size: 3' ? l : line ? { ...l, text: line } : [])), ...lower])?.id ?? null;
  assert.equal(both('Size: 3'), 'M5A Cannon');
  for (const line of [null, 'Size:', 'Size: S']) assert.equal(both(line), null, `${line}: its own was not read`);
  const worn = lower.map((l) => ({ ...l, text: l.text.replace('M6A', 'M5A').replace('Size: 4', 'Size: 3') }));
  for (const line of [null, 'Size:']) assert.equal(guns.own([...called('MSA Cannon').flatMap((l) => (l.text !== 'Size: 3' ? l : line ? { ...l, text: line } : [])), ...worn])?.id ?? null, null, `${line}: nor does the name of what is carried`);
});
test('the size in a box never makes another thing of a name that was read well', () => {
  assert.equal(sized('Lightstrike V Cannon', 'Size: 5'), 'Lightstrike V Cannon');
  assert.equal(sized('Lightstrike V Cannon', 'Size: 9'), 'Lightstrike V Cannon', 'none of them has that size');
  assert.equal(sized('Lightstrike V Cannon', 'Size: 4'), null, 'one of the two was misread');
  for (const [name, size] of [['M2A Cannon', 1], ['M9A Cannon', 6], ['MSD-211 Missile Rack', 2], ['MSD-525 Missile Rack', 5]]) assert.equal(sized(name, `Size: ${size}`), null, `${name} is not in the list`);
  assert.equal(sized('MSA Cannon Winter Camo', 'Size: 3'), null, 'nor is that one');
});
test('a part that is not in the list yet does not get the price of one that is called nearly the same', () => {
  // The size says that it is another one.
  for (const [name, size] of [['SunFire', 2], ['ADSB Ballistic Gatling', 6], ['MBA Cannon', 3], ['DynaFlux', 1]]) assert.equal(sized(name, `Size: ${size}`), null, name);
  assert.equal(sized('SunFlara', 'Size: 1'), 'SunFlare');
  assert.equal(sized('ADSB Ballistic Gatling', 'Size: 5'), 'AD5B Ballistic Gatling');
  assert.equal(sized('SunFlare', 'Size: 3'), 'SunFlare', 'read to the letter, so it is the list that is wrong');
  // A word more is another thing too, also one that stands beside prices elsewhere.
  for (const line of [null, 'Size: 3', 'Size: 2']) assert.equal(sized('Fullspec-Max', line), null);
  assert.equal(sized('Observer', 'Size: 2'), 'Observer');
  assert.equal(sized('Observer', 'Size: 3'), null, 'its last word may have been missed');
  assert.equal(sized('Observer-Max', 'Size: 3'), 'Observer-Max');
});
test('a hole in the name of a box: what is left of it is no name', () => {
  const holed = (a, b, far = 60) => [...called(a), { text: b, x: 2056 + a.length * 13 + far, y: 555, w: b.length * 13, h: 22 }];
  const got = shop.own(holed('M3A Cannon', 'Division'));
  assert.deepEqual([got.id, got.title], [null, 'M3A Cannon … Division']);
  assert.equal(owned(called('M3A Cannon')), 'M3A Cannon');
  assert.equal(owned([...called('M3A Cannon'), { text: 'Primary', x: 2806, y: 555, w: 90, h: 22 }]), 'M3A Cannon', 'that stands beside the box');
  // A long word was missed: the hole is wide, but what stands behind it is still in the box.
  assert.equal(owned(holed('M3A Cannon', 'Camo', 170)), null, 'there are longer names that start like this');
  assert.equal(owned(holed('TS-2', 'Camo', 170)), 'TS-2', 'and none that starts like that');
});
test('a number at the end of the name of a box belongs to the name', () => {
  assert.equal(owned(called('CQ7 Rifle 90')), null);
  assert.equal(owned(called('CQ7 Rifle (91)')), null);
  assert.equal(owned(called('A03 Sniper Rifle Magazine 115 CAPI')), 'A03 Sniper Rifle Magazine (15 Cap)', 'but for how much a magazine holds, which is often misread');
});
test('"Capacity" is a fact, also when the sign behind it was misread', () => {
  const pack = createMatcher([{ id: 'CSP-68M Backpack', name: 'CSP-68M Backpack' }]);
  const lines = page(`
    CSP-68M Backpack @2056,556,220x20
    Capacity. 2500 uSCU @2056,586,262x24
    Item Type: Backpack @2056,618,302x24
    Manufacturer: Clark Defense Systems @2056,648,372x24`);
  assert.deepEqual([pack.own(lines)?.id, pack.own(lines)?.title], ['CSP-68M Backpack', 'CSP-68M Backpack']);
});
test('a box that is not known, or not read in full, says so and names nothing else', () => {
  const odd = shop.own(called('M3A Cannon Winter Camo'));
  assert.deepEqual([odd.id, odd.title], [null, 'M3A Cannon Winter Camo']);
  const noVolume = (name) => called(name).filter((l) => !/^Volume/.test(l.text));
  assert.equal(owned(noVolume('M3A Cannon Defense Division')), 'M3A Cannon Defense Division');
  assert.equal(owned(noVolume('M3A Cannon')), null, 'its second line may be missing: there are longer names that start like this');
  assert.equal(owned(BOX.filter((l) => l.text !== 'TS-2')), null);
  assert.equal(owned(BOX.slice(0, 3)), null, 'too little under it');
});
test('of two boxes the upper one, for the lower one is about what the player wears', () => {
  const worn = page(`
    FBL-8a Legs SecondWind @2059,1279,290x20
    Capacity: 2500 pscu @2059,1340,240x24
    Volume: 36000 pscu @2059,1371,240x24
    Contents Remaining: 0/2500 @2059,1402,330x24
    Item Type: Legs @2059,1433,200x24`);
  assert.equal(owned([...BOX, ...worn]), 'TS-2');
  assert.equal(owned([...BOX.filter((l) => !/^Volume/.test(l.text)), ...worn]), 'TS-2', 'its volume was not read');
  assert.equal(owned([...called('M3A Cannon Winter Camo'), ...worn]), null);
  assert.equal(owned(worn), 'FBL-8a Legs SecondWind');
  // Gems, horns, plushies: no lines such as "Item Type: ...", only the volume and a longer text.
  const plain = page(`
    HeatSafe @2059,556,100x20
    Volume: 10644 pscu @2059,586,240x24
    Found deep in the caves of the system and @2059,648,560x24
    prized by collectors, this rare piece is said @2059,680,560x24
    to bring luck to whoever carries it. Many a @2059,712,560x24
    miner has spent a lifetime looking for one, and @2059,744,560x24
    few have ever sold theirs. Handle it with care, @2059,776,560x24
    since it breaks more easily than it looks. @2059,808,560x24`);
  for (const down of [-360, -300]) {
    const both = [...plain, ...worn.map((l) => ({ ...l, y: l.y + down }))];
    assert.equal(owned(both), 'HeatSafe');
    assert.equal(owned(both.map((l) => (l.text === 'HeatSafe' ? { ...l, text: 'Unknown Horn' } : l))), null);
    assert.equal(owned(both.filter((l) => !/^(?:HeatSafe|Volume: 10644)/.test(l.text))), null, 'its name and volume were not read, but the text that is left shows that there is another box above');
  }
  // And that is all there is if the lower box is out of view, or the player wears nothing there.
  for (const lines of [plain, plain.slice(0, 3), [...plain.slice(0, 2), { text: 'Quality: 812', x: 2059, y: 648, w: 150, h: 24 }, ...plain.slice(3)]]) assert.equal(owned(lines), 'HeatSafe', `${lines.length} lines`);
  const odd = shop.own(plain.map((l) => (l.text === 'HeatSafe' ? { ...l, text: 'Unknown Horn' } : l)));
  assert.deepEqual([odd.id, odd.title], [null, 'Unknown Horn']);
  assert.equal(owned(plain.slice(0, 2)), null, 'a name and a volume are on every card of a shop');
});

test('what the player wears or carries is described far from the mouse, and is never what the mouse is on', () => {
  const worn = page(`
    FBL-8a Legs SecondWind @2059,1279,248x20
    Capacity: 2500 pscu @2059,1340,237x23
    Volume: 36000 pscu @2059,1371,205x21
    Item Type: Light Armor @2059,1433,226x22
    Registered To You @2059,1480,190x20
    2: CQ7 Rifle @2059,1530,130x18`);
  for (const at of [{ x: 2600, y: 1290 }, { x: 2420, y: 1540 }, { x: 1800, y: 1300 }]) assert.equal(shop.match(worn, at), null, JSON.stringify(at));
  const list = [...worn, { text: 'HeatSafe', x: 2620, y: 1300, w: 100, h: 20 }];
  assert.equal(shop.match(list, { x: 2600, y: 1290 })?.id, 'HeatSafe', 'other names there still count');
  assert.deepEqual(shop.all(list, { x: 3000, y: 1290 }).map((h) => h.id), ['HeatSafe'], 'nor is it worth telling');
  const job = page(`
    M3A Cannon @2059,1279,200x20
    Reward: 45,000 aUEC @2059,1340,237x23
    Contracted By: Someone @2059,1371,205x21
    Deadline: 2h @2059,1433,226x22`);
  assert.deepEqual(shop.all(job, { x: 600, y: 1290 }).map((h) => h.id), ['M3A Cannon'], 'what a contract says about itself is');
});
test('a large heading further up is not the name of such a box', () => {
  const lines = page(`
    Station storage (LOCAL) @838,96,315x26
    Volume: 10644 pscu @857,244,101x11
    Manufacturer: Thermyte Concern @857,269,165x11
    Item Type: Mining Module (Active) @857,282,164x12
    Mining Laser Power: 150% @857,309,131x11
    Resistance: -15% @857,322,87x9
    Duration: IS seconds @857,374,105x9
    Instantly inject energy into a deposit with the @857,412,222x11
    Surge. It uses a special configuration of lenses to @857,425,247x12
    FBL-8a Legs SecondWind @857,532,124x10
    Capacity: 2s00 pscu @857,557,101x11
    Volume: 36000 @856,571,73x8
    Item Type: Light roor @857,609,113x10
    Radiation PritectiOn: 26000 REM @857,647,162x12
    armortontinue$with the FBL-8a. This @857,712,188x11
    light armor will teep you fast on your feet @857,725,206x13`);
  assert.deepEqual(shop.all(lines, { x: 1308, y: 699 }), [], 'only the lower box has a name here, and that is what the player wears');
  assert.equal(shop.own(lines)?.id ?? null, null);
});
test('a box in the same small print counts where it opens at the mouse', () => {
  const tip = page(`
    HeatSafe @926,522,100x20
    Volume: 4000 pscu @926,552,205x22
    Item Type: Cooler @926,580,190x22
    Manufacturer: Tyler Design & Tech @926,608,350x22`);
  assert.equal(shop.match(tip, { x: 900, y: 500 })?.id, 'HeatSafe');
  assert.equal(shop.match(tip, { x: 1000, y: 590 })?.id, 'HeatSafe', 'or with the mouse on it');
});
test('the small box at the mouse counts, although the number on the tile is nearer', () => {
  const loot = page(`
    MAGAZINE @1137,127,201x33
    40 / 40 @1131,341,111x25
    P4-AR Magazine (40 cap) @1307,366,284x25
    Swap @1364,413,61x24
    L-Shift @1315,463,76x20
    Store @1439,463,63x20`);
  assert.equal(shop.match(loot, { x: 1250, y: 330 })?.id, 'P4-AR Magazine (40 Cap)');
  const small = page(`
    • n nan' n @536,306,688x108
    HeatSafe @870,438,137x10
    Capacity: e.ooscu @870,458,82x10`);
  assert.equal(shop.match(small, { x: 862, y: 412 })?.id, 'HeatSafe', 'a picture that was taken for huge letters');
  const list = page(`
    Something nobody knows @300,300,260x24
    HeatSafe @300,372,120x24`);
  assert.equal(shop.match(list, { x: 250, y: 310 }), null, 'in a list the name below is not what the mouse is on');
});
test('a name at the edge of what was read may go on outside of it', () => {
  const cut = (text) => shop.match([{ text, x: 100, y: 100, w: 300, h: 24, cut: true }], { x: 200, y: 110 });
  assert.equal(cut('ATZKAV SNIPER RIFLE'), null);
  assert.equal(cut('HeatSafe'), null);
});

// --- A list that is scrolled: its frame cuts the cards in the first and in the last row ---
const suits = createMatcher(['Argus Helmet', 'Argus Helmet Black/Aqua/Silver', 'TrueDef-Pro Arms', 'TrueDef-Pro Arms Black/Grey', 'TrueDef-Pro Arms Black/Grey/Red', 'Matiese Shoes', 'Livia Shirt', 'Rockridge Boots Cloudcover', 'Arclight Pistol Battery (30 Cap)'].map((name) => ({ id: name, name })));
const lastRow = (text) => page(`
  MATIESE SHOES @1262,854,250x24
  Volume: 480 pscu @1262,890,223x26
  Ä 830 @1275,980,130x35
  QUICK BUY @1040,1101,147x26
  ${text}`);
test('in the last row of a scrolled shop the frame may hide how a name goes on, so its first line alone says nothing', () => {
  for (const text of ['ARGUS HELMET @1263,1172,240x27', 'u ARGUS HELMET @1227,1172,276x27', 'TRUEDEF-PRO ARMS @1262,1172,279x22\nBLACK/GREY @1264,1200,171x26']) {
    for (const [x, y] of [[1300, 1185], [1110, 1190], [1420, 1210]]) assert.equal(suits.match(lastRow(text), { x, y }), null, `${text}, ${x}, ${y}`);
    assert.deepEqual(suits.all(lastRow(text), { x: 0, y: 0 }).map((h) => h.id), ['Matiese Shoes'], text);
  }
  assert.equal(suits.match(lastRow('LIVIA SHIRT @1263,1172,200x27'), { x: 1300, y: 1185 })?.id, 'Livia Shirt', 'no other name begins like this one');
  assert.equal(suits.match(page('ARGUS HELMET @1263,1172,240x27'), { x: 1300, y: 1185 })?.id, 'Argus Helmet', 'this is no list of a shop');
});
test('nor does the half of a name on a card at the terminal for cargo that found no name of its own', () => {
  const scrap = createMatcher(['Construction Materials', 'Construction Material Pebbles', 'Riccite'].map((name) => ({ id: name, name })));
  const lines = page(`
    A CONSTRUCTION MATERIAL @2588,1510,496x36
    393 SCU @3174,1518,132x28
    PEBBLES @2688,1556,129x28
    OUT OF STOCK @2686,1601,184x21
    AVAILABLE CARGO SIZE csctJJ @2965,1621,354x21
    o SCU @3226,1775,95x30
    RICCITE @2696,1778,129x28`);
  assert.deepEqual(scrap.all(lines, { x: 0, y: 0 }).map((h) => h.id), ['Riccite']);
});
test('on a card whose name the upper frame of that list hides, the chosen thing beside it is not meant', () => {
  const lines = page(`
    CHOOSE SUB-DESTINATION @1343,384,555x31
    ALL OPTIONS @1364,445,273x35
    ARCLIGHT PISTOL BATTERY [30 CAP] @2528,481,900x45
    SEARCH @1343,518,159x28
    Item Type: Battery @2527,575,258x29
    ITEM NAME @1365,580,238x34
    Capacity: 30 @2527,608,173x27
    This plasma cell has enough capacity for the Klaus b Werner An @2527,673,891x30
    Ä 273 @1743,699,170x46
    pistol to fire 30 rounds before needing a recharge. @2527,707,718x30
    QUICK BUY @1423,828,201x34
    ROCKRIDGE BOOTS @1730,927,378x35
    CLOUDCOVER @1729,973,271x33
    Volume: 480 pscu @1730,1021,302x35`);
  for (const [x, y] of [[2338, 734], [2300, 700], [2200, 760]]) assert.equal(suits.match(lines, { x, y }), null, `${x}, ${y}`);
  assert.equal(suits.match(lines, { x: 2700, y: 500 })?.id, 'Arclight Pistol Battery (30 Cap)', 'with the mouse on it, it is');
  assert.equal(suits.match(lines, { x: 2000, y: 950 })?.id, 'Rockridge Boots Cloudcover');
});
test('a slot of a ship ends where a card beside it begins, also when its caption is in wide letters', () => {
  const racks = createMatcher(['Winter-Star XL', 'Fridan', 'Aegis Eclipse 20xS3 Bomb Rack', 'REP-8 EMP Generator'].map((name) => ({ id: name, name })));
  const lines = page(`
    Winter-Star XL @1081,788,220x22
    Bomb Rack @291,789,165x24
    Aegis Eclipse 20xS3 Bomb @291,824,348x26
    Rack @291,853,62x21
    EQUIPPED @1129,882,120x20
    Available: 3 @1084,929,170x28
    1 @1236,966,19x26
    In Use: @1085,968,85x22
    Fridan @1090,1059,90x22
    EMP 2 @305,1067,89x24
    REP-8 EMP Generator @306,1102,290x21
    Available: 3 @1090,1202,170x26`);
  for (const x of [824, 830, 838, 846]) assert.deepEqual([racks.match(lines, { x, y: 860 })?.id, racks.match(lines, { x: x + 4, y: 1130 })?.id], ['Winter-Star XL', 'Fridan'], `${x}`);
  assert.deepEqual([racks.match(lines, { x: 760, y: 860 })?.id, racks.match(lines, { x: 760, y: 1130 })?.id], ['Aegis Eclipse 20xS3 Bomb Rack', 'REP-8 EMP Generator'], 'on the slots themselves');
});
test('the text of a contract is not the box of an item', () => {
  const text = page(`
    MISSION SPECS @900,260,99x13
    Area of Operation: Nyx System @900,279,220x13
    Hostile Forces: Pirates @900,298,175x13
    Risk Assessment: High @900,317,160x13
    Equipment Specs: Ship with quantum drive @900,336,304x13
    We are looking for somebody who keeps the way open for our haulers. @900,374,509x13`);
  assert.equal(shop.own(text), null);
  const list = page(`
    Bounty: Sable Kern @260,200,144x14
    Delivery: Six crates to Levski @260,270,240x14
    Escort: Two haulers to Pyro @260,340,216x14
    Bounty: Jon Arclight @260,410,160x14`);
  assert.equal(shop.own(list), null, 'nor is a list of them');
  const radar = createMatcher([{ id: 'SNS-R6X', name: 'SNS-R6X', size: 2 }]);
  const poor = page(`
    SNS.R6X @900,260,99x20
    votum.: 84000 gscu @900,290,175x20
    Uanufacture: Nav-E' Oagets @900,318,250x20
    Site: 2 @900,346,60x20
    Class: Competition @900,374,170x20
    Advanced protective plating provides the core @900,430,400x20`);
  assert.equal(radar.own(poor)?.id, 'SNS-R6X', 'an item, also when its volume, its type and its maker were misread');
});
test('a card of the loadout reaches as far to the left when the number behind "Available:" was not made out', () => {
  const guns = createMatcher(['CF-227 Badger Repeater', 'Exodus', 'Excelsior', 'Fortitude'].map((name) => ({ id: name, name })));
  const lines = page(`
    CF-227 Badger Repeater @544,530,180x14
    Jump Module 1 @154,602,113x14
    Available: @544,602,62x12
    Exodus @156,620,47x10
    In Use: @546,620,42x11
    Jump Module 2 @158,672,112x15
    Excelsior @160,689,60x10
    Fortitude @1010,750,70x14`);
  for (const x of [414, 420, 430]) assert.equal(guns.match(lines, { x, y: 624 })?.id, 'CF-227 Badger Repeater', `${x}`);
  assert.equal(guns.match(lines, { x: 390, y: 624 })?.id, 'Exodus', 'on the slot itself');
});
