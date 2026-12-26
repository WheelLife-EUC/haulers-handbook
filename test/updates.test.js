const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createUpdates } = require('../src/update');
const make = (looks = async () => {}) => { const calls = []; const updater = Object.assign(new EventEmitter(), { checkForUpdates: () => { calls.push('look'); return looks(updater); }, quitAndInstall: (...how) => calls.push(how) }); const news = []; return { calls, news, updater, u: createUpdates({ updater, version: '1.0.0', onChange: (n) => news.push(n.state) }) }; };

test('a helper that runs from its folder has no updates and asks nobody', async () => {
  const u = createUpdates({ version: '1.0.0' }); u.start();
  assert.deepEqual(await u.check(), { version: '1.0.0', state: 'off', next: null }); assert.equal(u.install(), false); assert.equal(u.finish(), false);
});
test('a new version loads by itself and goes in when the helper closes, once', async () => {
  const { u, calls, news } = make(async (up) => { up.emit('update-available', { version: '1.1.0' }); up.emit('update-downloaded', { version: '1.1.0' }); });
  assert.deepEqual(await u.check(), { version: '1.0.0', state: 'ready', next: '1.1.0' }); assert.deepEqual(news, ['loading', 'ready']);
  await u.check(); assert.deepEqual(calls, ['look'], 'what has come is not asked for again');
  assert.equal(u.finish(), true); assert.equal(u.finish(), false); assert.equal(u.install(), false); assert.deepEqual(calls, ['look', [true, false]]);
});
test('pressed, it restarts at once, and closing then does nothing more', async () => {
  const { u, calls } = make(async (up) => up.emit('update-downloaded', { version: '2.0.0' })); await u.check();
  assert.equal(u.install(), true); assert.equal(u.finish(), false); assert.deepEqual(calls, ['look', [true, true]]);
});
test('without internet nothing breaks, nothing is put in, and the next look can work', async () => {
  let up = false; const { u, updater } = make(async (x) => { if (!up) { x.emit('error', new Error('net')); throw new Error('net'); } x.emit('update-not-available', {}); });
  assert.equal((await u.check()).state, 'failed'); assert.equal(u.finish(), false); up = true; assert.equal((await u.check()).state, 'none');
  assert.equal(updater.autoInstallOnAppQuit, false);
});
test('the page about the helper leads to the makers only where there is a page of theirs', { skip: require('./page.cjs').skip }, async () => {
  const { open } = require('./page.cjs'); const { okLink, OWN } = require('../src/links');
  let page = await open('help?tab=helper&show=wrong'); assert.ok(!/Something else is wrong/.test(page.text ?? document.body.textContent));
  page = await open('help?tab=helper&show=wrong', { answers: { update: () => ({ version: '1.2.3', state: 'none', next: null, home: OWN }) } });
  assert.match(document.body.textContent, /Something else is wrong/); assert.match(document.body.textContent, /version 1\.2\.3/);
  await page.press('Something else is wrong'); assert.deepEqual(page.opened, [`${OWN}/issues`]); assert.ok(okLink(page.opened[0])); assert.ok(!okLink('https://github.com/somebody/else')); assert.ok(!okLink(`${OWN}-other/x`));
});
