'use strict';
// "Prices you saw" and "Share prices with UEX", over the real service: what the player reads there, what a press does, and that nothing goes out without one, unless the switch for it is on and the shop was named. UEX is a stand-in in this file and the key is made up.
const test = require('node:test');
const assert = require('node:assert/strict');
const stage = require('./ui/stage.cjs');
const raise = stage.stage; let up = null; const sent = []; let answer = null;
const share = { user: async (key) => { sent.push(['user', key]); return answer; }, submit: async (key, token, body) => { sent.push(['submit', key, body]); return answer ?? { ok: true, data: { ids_reports: body.prices.map((_, i) => String(i + 1)) } }; } };
stage.stage = async (o) => { up = await raise({ ...o, share }); return up; };
const { open: begin, skip } = require('./page.cjs');

const KEY = 'made-up-kettle-of-soup'; const TOKEN = 'made-up-lamp-of-tin'; // no real ones
const SEEN = 'sell?tab=seen'; const SHARE = 'settings?tab=share';
const FACTS = [['commodity|party favors', 'Party Favors', 5000, 100, 3], ['commodity|laranite', 'Laranite', 8500, 831, null], ['commodity|marok gem', 'Marok Gem', 60000, 0, 1]].map(([id, name, price, scu, status]) => ({ id, name, side: 'sell', price, scu, status, about: false, sizes: null }));
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]).toString('base64');
let turn = 0;
/** A page after the player looked at a kiosk. */
async function open(address, { key = false, app = key, facts = FACTS, picture = false, lines = [], ...o } = {}) {
  sent.length = 0; answer = null;
  const page = await begin(address, { ...o, settings: { ...o.settings, budget: 100000 + ++turn }, async before(api) { if (key) await api.setShareKey(KEY); if (app) await api.setShareToken(TOKEN); if (key && o.settings?.autoSend) api.setSettings({ autoSend: true }); if (facts.length) { const id = up.service.takeKiosk(facts, { began: up.now(), lines: lines.map((text) => ({ text })) }); if (picture) assert.ok(up.service.kioskPicture(id, JPG)); } } });
  page.follows = true; return page;
}

// A piece of a real page of the terminal, as Windows read it.
const LINES = `
  SHOP INVENTORY @1704,268,176x17
  BUY @1724,321,37x18
  LOCAL MARKET VALUE @1906,321,227x18
  o SCU @2150,405,64x19
  COMPBOARD @1796,406,115x19
  OUT OF STOCK @1796,437,123x13
  Ä27 , OOO/SCU @2098,438,117x16
  AVAILABLE CARGO SIZE cscuj @1984,476,237x15
  PARTY FAVORS @1794,580,153x19
  100 SCU @2123,580,88x19
  INVENTORY @1867,610,91x15
  Ä5, OOO/SCU @2106,613,106x15
  AVAILABLE CARGO SIZE cscU) @1982,651,237x15`.trim().split('\n').map((row) => { const [, text, at] = /^\s*(.*) @([\d,x]+)$/.exec(row); const [x, y, size] = at.split(','); const [w, h] = size.split('x').map(Number); return { text, x: +x, y: +y, w, h }; });
test('from the picture to the runs: two looks at a kiosk, one entry, no picture without a key, and no word of it over the game', { skip }, async () => {
  const { createKioskReader } = require('../src/hover/kiosk'); const page = await open(SEEN, { facts: [], game: 'playing' }); const { service } = up; const ids = []; let looks = 0;
  const reader = createKioskReader({ read: async () => { looks++; return service.seeKiosk({ lines: LINES }); }, usual: service.kioskUsual, may: () => true, sure: 1, next: 1, enough: 2, now: up.now, take: async (facts, more) => { ids.push(service.takeKiosk(facts, more)); assert.ok(more.area); assert.equal(service.wantsPicture(), false); assert.equal(service.kioskPicture(ids.at(-1), JPG), false); } });
  reader.saw(LINES); for (let i = 0; i < 400 && reader.open(); i++) await new Promise((r) => { setTimeout(r, 5); });
  assert.ok(looks >= 2); assert.equal(new Set(ids).size, 1); await page.again();
  assert.deepEqual(page.data.visits[0].rows.map((r) => [r.name, r.side, r.price, r.scu, r.status]), [['Compboard', 'sell', 27000, 0, 1], ['Party Favors', 'sell', 5000, 100, null]]); assert.equal(sent.length, 0);
});

test('nothing seen yet: the page says how it begins', { skip }, async () => {
  const page = await open(SEEN, { facts: [] });
  assert.match(page.big, /^You saw no prices yet Open a cargo kiosk in the game/); assert.ok(page.presses.includes('Share prices with UEX'));
  const off = await open(SEEN, { facts: [], settings: { notePrices: false } }); assert.match(off.text, /Noting prices is switched off/); await off.press('Open the switch'); assert.equal(off.went.tab, 'panel'); assert.match(off.text, /Note prices I see at a cargo kiosk or in a shop/);
});
test('without the game the page asks which shop it was, and then the price is the newest one there', { skip }, async () => {
  const page = await open(SEEN, { facts: [{ ...FACTS[0], price: 5300 }, ...FACTS.slice(1)] });
  assert.match(page.big, /^3 prices you saw One kiosk has no shop yet/); assert.match(page.text, /Laranite shop buys it, 831 SCU, level not read/);
  await page.type('Which shop was it?', 'HUR-L2'); await page.press('Admin - HUR-L2');
  assert.match(page.text, /They count for your runs until a newer report comes/); assert.match(page.text, /Admin - HUR-L2/); assert.equal(sent.length, 0);
  await page.view.go('sell', { tab: 'worth', id: 'commodity|party favors', places: 'sell' }); await page.settled(); assert.match(page.ear, /HUR-L2.{0,80}(seen|you saw it) just now/);
});
test('a run, the panel and the first page say "you saw it" beside a price of their own', { skip }, async () => {
  const page = await open(SEEN, { facts: [{ id: 'commodity|elespo', name: 'Elespo', side: 'sell', price: 12000, scu: 100, status: 2, about: false, sizes: null }] });
  await page.api.setSeenShop(page.data.visits[0].id, 507); const { best } = await page.api.runs({ id: 'commodity|elespo', all: true, guided: false }); assert.equal(best.to.price, 12000);
  await page.view.go('sell', { tab: 'runs', run: best.key }); await page.settled(); assert.match(page.ear, /selling price you saw it just now|you saw it just now/); assert.doesNotMatch(page.text, /undefined|NaN/);
  await page.view.go('sell', { tab: 'worth', id: 'commodity|elespo' }); await page.settled(); assert.match(page.ear, /12,000 .*you saw it just now/);
  const { aged, since } = await import('../src/ui/looks/words.mjs'); const offer = up.service.card('commodity|elespo').sell[0]; const later = up.now() + 5 * 60000;
  assert.deepEqual([aged(offer, later), since('full', offer, later), aged({ ...offer, updatedAt: Math.floor(offer.updatedAt) }, later)], ['you saw it 5 min ago', 'full, you saw it 5 min ago', '5 min ago']);
});
test('the runs page says where the prices come from, and asks for the shop nobody knows', { skip }, async () => {
  const page = await open('sell?tab=runs'); assert.match(page.text, /Players report prices on UEX\. The helper works out the runs from them\./); assert.match(page.text, /In which shop did you see prices\?/);
  await page.press('Say which'); assert.equal(page.went.tab, 'seen');
});
test('with a key: tick marks, the one button, what came of it, and never the same one twice', { skip }, async () => {
  const page = await open(SEEN, { key: true, game: 'playing' });
  assert.equal(page.main, 'Send to UEX'); assert.equal(sent.length, 0);
  await page.type('Which shop was it?', 'HUR-L2'); await page.press('Admin - HUR-L2'); assert.match(page.text, /2 ticked prices go out when you press it, never before/); assert.match(page.text, /Say how full it is to send it/); assert.equal(sent.length, 0);
  await page.press('Send Marok Gem'); assert.match(page.text, /1 ticked price goes out/);
  await page.press('Send to UEX'); assert.equal(sent.length, 1); const [[, key, body]] = sent; assert.ok(key === KEY); assert.deepEqual([body.id_terminal, body.prices.map((p) => p.price_sell)], [45, [5000]]);
  assert.equal(page.said, '1 price from HUR-L2 sent to UEX.'); assert.match(page.text, /Party Favors .*sent just now/);
  await page.press('Send to UEX').catch(() => {}); assert.equal(sent.length, 1);
});
test('an answer that says no stands there in plain words', { skip }, async () => {
  const page = await open(SEEN, { key: true }); await page.type('Which shop was it?', 'HUR-L2'); await page.press('Admin - HUR-L2');
  answer = { ok: false, code: 'screenshot_required', reached: true }; await page.press('Send to UEX');
  assert.match(page.text, /UEX wants a picture with these prices\. It does so in your first 90 days\. Open that kiosk or shop once more, then send again\./); assert.doesNotMatch(page.text, /screenshot_required/);
});
test('a row can be put right and taken away, with a way back', { skip }, async () => {
  const page = await open(SEEN, { key: true }); await page.press('Fix Laranite'); await page.press('How full'); await page.press('High').catch(() => page.press('Full'));
  const at = () => page.data.visits[0].rows.find((r) => r.name === 'Laranite'); assert.ok(at().status >= 5);
  await page.press('Remove it'); assert.equal(at(), undefined); assert.equal(page.said, 'Laranite is off the list.'); await page.note.undo(); await page.settled(); assert.equal(at().price, 8500);
});
test('the picture is seen before it goes, and can be left out', { skip }, async () => {
  const page = await open(SEEN, { key: true, picture: true }); assert.match(page.text, /This picture goes along/); assert.ok(page.root.querySelectorAll('img, image').length || page.data.url);
  await page.press('Leave it out'); assert.doesNotMatch(page.text, /This picture goes along/); await page.type('Which shop was it?', 'HUR-L2'); await page.press('Admin - HUR-L2'); await page.press('Send to UEX'); assert.equal('screenshot' in sent[0][2], false);
});
test('two shops, two pictures: each stands with its own prices and is left out by itself', { skip }, async () => {
  const page = await open(SEEN, { key: true, picture: true }); const [first] = page.data.visits;
  const id = up.service.takeShop([{ id: 'none', name: 'Something', side: 'buy', price: 5, unsure: false }], { began: up.now() + 1 }); assert.ok(up.service.kioskPicture(id, JPG)); await page.again();
  assert.equal(Object.keys(page.data.urls).length, 2); assert.notEqual(page.data.urls[id], page.data.urls[first.id]); assert.equal(page.text.match(/This picture goes along/g).length, 2); assert.equal(page.text.match(/UEX may decline your prices without one/g).length, 1);
  await page.press('Leave it out'); assert.equal(page.data.visits.filter((v) => v.picture).length, 1); assert.equal(page.text.match(/This picture goes along/g).length, 1);
});
test('settings: the key goes in, is checked, is nowhere to be seen, and is forgotten after a question', { skip }, async () => {
  const page = await open(SHARE, { facts: [] }); assert.match(page.text, /You have to be 18 or older/); assert.match(page.text, /datarunner/); assert.equal(page.main, 'Save the key');
  answer = { ok: true, data: { username: 'somebody', is_datarunner: 0 } }; const field = page.root.querySelector('input'); assert.equal(field.type ?? field.getAttribute('type'), 'password'); field.value = KEY; await page.press('Save the key');
  assert.deepEqual(sent.map(([what]) => what), ['user']); assert.match(page.big, /^UEX wants a second code/); assert.match(page.text, /My Apps/); assert.match(page.text, /nor is your secret key/); assert.equal(page.main, 'Save the token'); assert.match(page.text, /Share prices with UEX one code is missing/); assert.doesNotMatch(page.text, /You can send prices/);
  const second = page.root.querySelector('input'); assert.equal(second.type ?? second.getAttribute('type'), 'password'); second.value = TOKEN; await page.press('Save the token'); assert.match(page.big, /^UEX hasn't accepted you as a reporter yet/); assert.equal(page.main, 'Check my codes');
  answer = { ok: true, data: { username: 'somebody', is_datarunner: 1 } }; await page.press('Check my codes'); assert.match(page.big, /^You can send prices/); assert.equal(page.main, 'Prices you saw');
  const all = `${page.ear} ${JSON.stringify(page.data)} ${page.root.querySelectorAll('*').map((x) => `${x.value ?? ''} ${JSON.stringify([...(x.attributes ?? [])])} ${JSON.stringify(x.dataset ?? {})}`).join(' ')}`; assert.ok(!all.includes(KEY) && !all.includes(TOKEN));
  await page.press('Forget my codes'); assert.match(page.text, /Forget your codes\?/); assert.equal((await page.api.seen()).share.set, true); await page.press('Forget my codes'); assert.deepEqual([(await page.api.seen()).share.set, (await page.api.seen()).share.app], [false, false]); assert.match(page.big, /^Send the prices you see/);
});
test('with the key alone the page asks for the second code instead of letting a press fail', { skip }, async () => {
  const page = await open(SEEN, { key: true, app: false }); await page.type('Which shop was it?', 'HUR-L2'); await page.press('Admin - HUR-L2');
  assert.equal(page.main, 'Add the second code for UEX'); assert.match(page.text, /UEX takes no prices without it/); await page.press('Add the second code for UEX'); assert.equal(page.went.tab, 'share'); assert.match(page.big, /^UEX wants a second code/); assert.equal(sent.length, 0);
});
test('a token UEX does not know is found out as soon as it is saved, and the field for another one stands right there', { skip }, async () => {
  const page = await open(SHARE, { key: true, app: false, facts: [] }); const put = async (text, said) => { answer = said; page.root.querySelector('input').value = text; await page.press('Save the token'); };
  await put('not-this-one', { ok: false, code: 'access_denied', reached: false }); assert.match(page.big, /^UEX doesn't know this access token/); assert.equal(page.main, 'Save the token'); assert.match(page.text, /My Apps/); assert.doesNotMatch(page.text, /You can send prices|Check my codes/);
  await put(TOKEN, { ok: true, data: { username: 'somebody', is_datarunner: 1 } }); assert.match(page.big, /^You can send prices/); assert.match(page.text, /UEX knows both codes/); answer = null;
});
test('the switch: off at first, and once it is on a named shop says that its prices go in a moment, with a way to stop them', { skip }, async () => {
  const set = await open(SHARE, { key: true, facts: [] }); assert.match(set.text, /Send prices once I named the shop/); assert.equal((await set.api.seen()).auto.on, false); await set.press('Send prices once I named the shop'); assert.equal((await set.api.seen()).auto.on, true); assert.match(set.text, /20 seconds later/);
  const page = await open(SEEN, { key: true, picture: true, settings: { autoSend: true }, facts: [['commodity|party favors', 'Party Favors', 5000, 100, 3]].map(([id, name, price, scu, status]) => ({ id, name, side: 'sell', price, scu, status, about: false, sizes: null })) });
  await page.type('Which shop was it?', 'HUR-L2'); await page.press('Admin - HUR-L2'); const goes = () => page.data.visits[0].goes; assert.equal(goes(), 1, JSON.stringify(page.data.visits[0].rows)); assert.match(page.text, /1 price goes to UEX in a moment\./); assert.equal(sent.length, 0);
  await page.press('Fix Party Favors'); assert.equal(goes(), null, 'not while they look at it'); await page.press('Done'); assert.equal(goes(), 1);
  await page.press('Stop'); assert.equal(goes(), null); assert.match(page.text, /1 ticked price waits for your press/); assert.doesNotMatch(page.text, /in a moment/);
  await page.press('Send to UEX'); assert.equal(sent.length, 1); assert.deepEqual([sent[0][2].id_terminal, sent[0][2].screenshot], [45, JPG]);
});
test('one press names the shop: those on the screen and those named lately stand as buttons, and a shop the screen gave away says so', { skip }, async () => {
  const page = await open(SEEN, { key: true }); const [v] = page.data.visits; const row = { ...page.api.removeSeen(v.id) };
  page.api.restoreSeen({ ...row, id: 7, shop: 45, filled: false, reads: [] }); page.api.restoreSeen({ ...row, id: 8, shop: null, filled: null, reads: [] }); page.view.again(); await page.settled?.();
  assert.match(page.text, /Which shop was it\?/); await page.press('Admin - HUR-L2'); const named = (id) => page.data.visits.find((x) => x.id === id); assert.deepEqual([named(8).shop.id, named(8).filled], [45, false]); assert.doesNotMatch(page.text, /off the screen/);
  page.api.restoreSeen({ ...row, id: 9, shop: 45, filled: true, reads: [45] }); page.view.again(); await page.settled?.(); assert.match(page.text, /The helper read the shop off the screen/);
});
// --- Gear ---
const armed = (page) => page.api.search('Omnisky III Cannon').then?.((r) => r[0]) ?? page.api.search('Omnisky III Cannon')[0];
/** The page after the player looked at the screen of a shop for gear. `cost` makes the price from the one others report. */
async function gearPage({ key = false, cost = (n) => n, ...o } = {}) {
  let thing; const page = await begin(SEEN, { ...o, settings: { ...o.settings, budget: 200000 + ++turn }, async before(api) { sent.length = 0; if (key) { await api.setShareKey(KEY); await api.setShareToken(TOKEN); } thing = await armed({ api }); const usual = up.service.shopUsual({ id: thing.id, side: 'buy' }); up.service.takeShop([{ id: thing.id, name: thing.name, side: 'buy', price: cost(usual), unsure: false }], { began: up.now() }); } });
  page.follows = true; return { page, thing };
}
test('gear: the page asks for the shop, the price is the newest one there, and the picture and the press are those of a kiosk', { skip }, async () => {
  const { page, thing } = await gearPage({ key: true, cost: (n) => n + 1 });
  assert.match(page.big, /^1 price you saw One place has no shop yet/); assert.match(page.text, /shop sells it/); assert.doesNotMatch(page.text, /SCU|level not read/);
  assert.ok(up.service.kioskPicture(page.data.visits[0].id, JPG)); await page.again(); assert.match(page.text, /This picture goes along/); assert.equal(sent.length, 0);
  await page.type('Which shop was it?', 'CenterMass'); await page.press(page.presses.find((w) => /CenterMass/.test(w))); assert.match(page.big, /They count for you until a newer report comes/);
  const card = await page.api.entry(thing.id); assert.ok(card.buy.some((x) => x.sight)); assert.equal(sent.length, 0);
  assert.match(page.text, /1 ticked price goes out when you press it, never before/); await page.press('Send to UEX'); assert.equal(sent.length, 1); assert.deepEqual([sent[0][2].type, sent[0][2].screenshot === JPG, Object.keys(sent[0][2].prices[0])], ['item', true, ['id_item', 'price_buy']]);
});
test('gear: a price far from the others waits for a word of the player', { skip }, async () => {
  const { page } = await gearPage({ cost: (n) => n * 10 }); assert.match(page.text, /Others say [\d,]+\. Is it right\? It doesn't count until you say so\./);
  await page.press('Check Omnisky III Cannon'); await page.press('It is right'); assert.equal(page.data.visits[0].rows[0].doubt, false); assert.doesNotMatch(page.text, /Is it right/); assert.ok(page.presses.includes('Fix Omnisky III Cannon'));
  for (const form of ['wide', 'tall', 'narrow']) { const { page: other } = await gearPage({ key: true, form, cost: (n) => n * 10 }); assert.ok(other.count <= 225, `${form}: ${other.count} words`); assert.doesNotMatch(other.text, /undefined|NaN|\[object|null/); }
});
test('both pages fit: few words, in every form of the window', { skip }, async () => {
  for (const form of ['wide', 'tall', 'narrow']) for (const [address, o] of [[SEEN, { key: true, picture: true }], [SHARE, { facts: [] }], [SHARE, { key: true, facts: [] }], [SHARE, { key: true, app: false, facts: [] }], [SHARE, { key: true, facts: [], settings: { autoSend: true } }], [SEEN, { key: true, app: false }], [SEEN, { key: true, picture: true, settings: { autoSend: true } }]]) { const page = await open(address, { ...o, form }); assert.ok(page.count <= 225, `${address} ${form}: ${page.count} words`); assert.doesNotMatch(page.text, /undefined|NaN|\[object|null/); }
});
