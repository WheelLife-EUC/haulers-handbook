'use strict';
// Where the passphrase of the game is kept. The ones here are made up, and they are only compared: a test that fails must not print one either.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createVault } = require('../src/game/vault');
const temp = require('./temp.cjs');

const FIRST = 'made-up comet lantern';
const SECOND = 'made-up harbor violin';
const fresh = () => path.join(temp(), 'game.key');
const holds = (vault, text) => assert.ok(vault.get() === text && vault.has === (text !== null), text === null ? 'there is no passphrase' : 'the right passphrase is there');
const beside = (file) => fs.readdirSync(path.dirname(file));

/** Stands in for Windows: what one account sealed, no other can open. */
function account(name = 'me', more = {}) {
  const mix = (bytes) => Buffer.from(bytes.map((b, i) => b ^ (131 + i % 97)));
  return {
    ready: async () => true,
    seal: async (text) => mix(Buffer.from(`${name}/${text}`)),
    open: async (sealed) => { const text = mix(sealed).toString(); if (!text.startsWith(`${name}/`)) throw new Error(`Not for ${name}: ${text}`); return { text: text.slice(name.length + 1), stale: false }; },
    ...more,
  };
}
/** What was said in the console. It is swallowed, and must never hold a passphrase. */
function listen(t) {
  const said = [];
  for (const how of ['log', 'warn', 'error']) t.mock.method(console, how, (...x) => said.push(x.map((y) => y?.stack ?? String(y)).join(' ')));
  return said;
}
const clean = (texts) => assert.ok(![texts].flat().some((x) => [FIRST, SECOND].some((p) => x.includes(p) || x.includes(Buffer.from(p).toString('base64')) || x.includes(Buffer.from(p).toString('hex')))), 'no passphrase stands in there');

test('a passphrase is there again after a restart, and only its sealed form is on the disk', async () => {
  const file = fresh();
  const vault = createVault({ file, lock: account() });
  await vault.load();
  holds(vault, null);
  await vault.set(FIRST);
  holds(vault, FIRST);
  assert.equal(vault.kept, true);
  assert.deepEqual(beside(file), ['game.key'], 'nothing else is left lying around');
  const raw = fs.readFileSync(file, 'latin1');
  clean(raw);
  assert.ok(Buffer.from(raw, 'base64').equals(await account().seal(FIRST)), 'it is what Windows gave back, nothing more');
  const again = createVault({ file, lock: account() });
  await again.load();
  holds(again, FIRST);
  assert.equal(again.kept, true);
});

test('a new one takes the place of the old one', async () => {
  const file = fresh();
  const vault = createVault({ file, lock: account() });
  await vault.set(FIRST);
  await vault.set(SECOND);
  holds(vault, SECOND);
  const again = createVault({ file, lock: account() });
  await again.load();
  holds(again, SECOND);
});

test('spaces and line ends around what was pasted do not count, those inside do', async () => {
  const vault = createVault({ file: fresh(), lock: account() });
  for (const pasted of [`  ${FIRST}\r\n`, `\t${FIRST}\u00a0`, `\ufeff${FIRST}`]) { await vault.set(pasted); holds(vault, FIRST); }
  await vault.set('~'.repeat(128));
  holds(vault, '~'.repeat(128));
});

test('what can be no passphrase is refused in one plain sentence that does not repeat it, and the old one stays', async () => {
  const file = fresh();
  const vault = createVault({ file, lock: account() });
  await vault.set(FIRST);
  for (const bad of ['', '   ', '\n', 'x'.repeat(129), 'schl\u00fcssel-geheim', 'made-up\u200bcomet', 'line one\nline two', 'made-up\u0007', null, undefined, 5, {}, ['a'], true]) {
    await assert.rejects(async () => vault.set(bad), (err) => {
      assert.match(err.message, /^This can't be the passphrase[^.]*\.$/);
      assert.ok(typeof bad !== 'string' || bad.trim().length < 2 || !err.message.includes(bad.trim()), 'it is not repeated');
      return true;
    });
    holds(vault, FIRST);
  }
  const again = createVault({ file, lock: account() });
  await again.load();
  holds(again, FIRST);
});

test('without a lock it counts until the helper closes, and nothing is written', async (t) => {
  const said = listen(t);
  const never = async () => { throw new Error(`refused: ${FIRST}`); };
  for (const lock of [null, undefined, account('me', { ready: async () => false }), account('me', { ready: never }), account('me', { seal: never })]) {
    const file = fresh();
    const vault = createVault({ file, lock });
    await vault.load();
    assert.equal(vault.kept, true, 'as long as there is none, nothing is missing');
    await vault.set(FIRST);
    holds(vault, FIRST);
    assert.equal(vault.kept, false);
    assert.deepEqual(beside(file), []);
    await vault.forget();
    holds(vault, null);
    assert.equal(vault.kept, true);
  }
  clean(said);
});

test('a file of another account or a damaged one counts as none, and stays until there is a new one', async (t) => {
  const said = listen(t);
  const file = fresh();
  await createVault({ file, lock: account('somebody else') }).set(SECOND);
  const theirs = fs.readFileSync(file, 'utf8');
  for (const text of [theirs, theirs.slice(0, 9), '', '\0\0\0', '{"key":5}']) {
    fs.writeFileSync(file, text);
    const vault = createVault({ file, lock: account() });
    await vault.load();
    holds(vault, null);
    assert.equal(fs.readFileSync(file, 'utf8'), text, 'whoever can open it still finds it');
  }
  const vault = createVault({ file, lock: account() });
  await vault.load();
  await vault.set(FIRST);
  const again = createVault({ file, lock: account() });
  await again.load();
  holds(again, FIRST);
  clean(said);
});

test('when Windows opens it as something else, that is no passphrase', async () => {
  for (const text of ['', 'a\u0000b', 'x'.repeat(200), null, 7]) {
    const file = fresh();
    await createVault({ file, lock: account() }).set(FIRST);
    const vault = createVault({ file, lock: account('me', { open: async () => ({ text, stale: false }) }) });
    await vault.load();
    holds(vault, null);
  }
});

test('forgetting takes a write-protected file off the disk too', async (t) => {
  const file = fresh();
  const vault = createVault({ file, lock: account() });
  await vault.set(FIRST);
  fs.writeFileSync(`${file}.tmp`, 'left by a crash');
  for (const f of [file, `${file}.tmp`]) fs.chmodSync(f, 0o444);
  const { rmSync } = fs;
  t.mock.method(fs, 'rmSync', (f, how) => { if (fs.existsSync(f) && !(fs.statSync(f).mode & 0o200)) throw Object.assign(new Error('EPERM: operation not permitted, rm'), { code: 'EPERM' }); rmSync(f, how); }); // as the Node inside Electron does. The one that runs this test deletes them without a word
  await vault.forget();
  assert.deepEqual(beside(file), []);
});
test('what a crash may have left goes even if the file itself has to stay', async (t) => {
  const file = fresh();
  const vault = createVault({ file, lock: account() });
  await vault.set(FIRST);
  fs.writeFileSync(`${file}.tmp`, 'left by a crash');
  const { rmSync } = fs;
  t.mock.method(fs, 'rmSync', (f, how) => { if (f === file) throw Object.assign(new Error('EBUSY: resource busy or locked, rm'), { code: 'EBUSY' }); rmSync(f, how); });
  await assert.rejects(async () => vault.forget(), /could not be deleted/);
  assert.deepEqual(beside(file), ['game.key']);
});
test('forgetting takes it off the disk as well, with what a crash may have left', async () => {
  const file = fresh();
  const vault = createVault({ file, lock: account() });
  await vault.set(FIRST);
  fs.writeFileSync(`${file}.tmp`, 'half of it');
  await vault.forget();
  holds(vault, null);
  assert.deepEqual(beside(file), []);
  await vault.forget(); // there is none any more, and that is fine
  const again = createVault({ file, lock: account() });
  await again.load();
  holds(again, null);
});

test('a file that can not be deleted is not called deleted', async (t) => {
  const file = fresh();
  const vault = createVault({ file, lock: account() });
  await vault.set(FIRST);
  t.mock.method(fs, 'rmSync', () => { throw Object.assign(new Error('EPERM: operation not permitted, unlink'), { code: 'EPERM' }); });
  await assert.rejects(async () => vault.forget(), (err) => { clean(err.message); return err.message.includes(file) && /could not be deleted/.test(err.message); });
  holds(vault, null);
  t.mock.restoreAll();
  await vault.forget();
  assert.deepEqual(beside(file), []);
});

test('one that Windows wants to seal anew is sealed anew', async () => {
  const file = fresh();
  await createVault({ file, lock: account('old key') }).set(FIRST);
  const both = account('me', { open: async (sealed) => { try { return await account().open(sealed); } catch { return { ...await account('old key').open(sealed), stale: true }; } } });
  const vault = createVault({ file, lock: both });
  await vault.load();
  holds(vault, FIRST);
  const later = createVault({ file, lock: account() });
  await later.load();
  holds(later, FIRST);
});

test('with a full disk it counts until the helper closes, and the player is told that it is not kept', async (t) => {
  const said = listen(t);
  const file = fresh();
  const vault = createVault({ file, lock: account() });
  t.mock.method(fs, 'writeFileSync', () => { throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' }); });
  await vault.set(FIRST);
  holds(vault, FIRST);
  assert.equal(vault.kept, false);
  t.mock.restoreAll();
  clean(said);
});

test('whoever types or forgets one while Windows is still at work has the last word', async () => {
  const file = fresh();
  await createVault({ file, lock: account() }).set(FIRST);
  let go;
  const slow = (what) => account('me', { [what]: async (x) => { await new Promise((resolve) => { go = resolve; }); return account()[what](x); } });

  const typed = createVault({ file, lock: slow('open') });
  const loading = typed.load();
  await new Promise(setImmediate);
  await typed.set(SECOND);
  go();
  await loading;
  holds(typed, SECOND);

  const gone = createVault({ file, lock: slow('seal') });
  const setting = gone.set(FIRST);
  await new Promise(setImmediate);
  await gone.forget();
  go();
  await setting;
  holds(gone, null);
  assert.deepEqual(beside(file), [], 'nothing comes back after it was forgotten');
});

test('nothing but get() shows it', async () => {
  const vault = createVault({ file: fresh(), lock: account() });
  await vault.set(FIRST);
  clean([JSON.stringify(vault), require('node:util').inspect(vault, { depth: 9, showHidden: true, getters: true }), String(vault), String(await vault.set(SECOND)), String(await vault.load())]);
});
