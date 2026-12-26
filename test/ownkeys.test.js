const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { codeOf, createEars } = require('../src/hover/keys');
const { createHover } = require('../src/hover/hover');
const { DEFAULTS } = require('../src/settings');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('keys as Electron writes them get the numbers of Windows', () => {
  for (const [combo, held, key] of [['Control+Alt+K', 3, 75], ['F9', 0, 120], ['Control+Alt+Shift+F24', 7, 135], ['Alt+num5', 2, 101], ['Control+numadd', 1, 107], ['Control+Alt+=', 3, 187], ['Alt+Shift+PageUp', 6, 33], ['Control+7', 1, 55]]) assert.deepEqual(codeOf(combo), { held, key }, combo);
  for (const combo of ['', null, 'Not+A+Key', 'Control+', 'Control+F25', 'Super+K', 'constructor']) assert.equal(codeOf(combo), null, String(combo));
  if (DEFAULTS?.keys) for (const combo of Object.values(DEFAULTS.keys)) assert.ok(codeOf(combo), combo);
});
test('a press that both ways hear counts once, whichever is first, and each way alone counts always', () => {
  let t = 1000; const isNew = createEars({ now: () => t });
  assert.equal(isNew('scan', 'windows'), true); t += 20; assert.equal(isNew('scan', 'reader'), false);
  t += 900; assert.equal(isNew('scan', 'reader'), true); t += 5; assert.equal(isNew('scan', 'windows'), false);
  t += 900; assert.equal(isNew('scan', 'reader'), true); t += 200; assert.equal(isNew('scan', 'reader'), true);
  assert.equal(isNew('hover', 'windows'), true, 'another key is another press');
});
test('the reader is told the keys, also one that starts later, and only those come back', async () => {
  const made = []; const heard = [];
  const spawnReader = () => { const p = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stdin: new PassThrough(), sent: [] }); p.stdin.on('data', (d) => p.sent.push(...String(d).trim().split('\n'))); made.push(p); return p; };
  const h = createHover({ spawnReader, retryMs: 5, onRead: () => {}, onKey: (name) => heard.push(name) });
  h.setKeys({ scan: { held: 3, key: 75 }, page: { held: 3, key: 82 } });
  h.start(); await wait(5);
  assert.deepEqual(made[0].sent, ['keys scan:3:75 page:3:82']);
  made[0].stdout.write('{"type":"key","name":"scan"}\n{"type":"key","name":"step"}\n{"type":"key","name":"constructor"}\n'); await wait(5);
  assert.deepEqual(heard, ['scan']);
  made[0].emit('exit'); await wait(40);
  assert.deepEqual(made[1].sent, ['keys scan:3:75 page:3:82']);
  h.setKeys({}); await wait(5);
  assert.equal(made[1].sent.at(-1), 'keys');
  h.stop();
});
/** The real reader. It believes the game is in front, and which keys are down is written in a file, so nobody's keyboard is needed or looked at. */
test('the real reader tells one press once, and only with exactly the right keys held', { skip: process.platform !== 'win32' }, async () => {
  const dir = require('./temp.cjs')(); const down = path.join(dir, 'down'); const file = path.join(dir, 'reader.ps1');
  let script = fs.readFileSync(path.join(__dirname, '../src/hover/reader.ps1'), 'utf8');
  for (const [a, b] of [['public static string FrontProgram() {', 'public static string FrontProgram() { if (lastPid == 0) return "StarCitizen";'],
    ['static bool IsDown(int key) { return GetAsyncKeyState(key) < 0; }', `static bool IsDown(int key) { try { return (" " + System.IO.File.ReadAllText(@"${down}") + " ").Contains(" " + key + " "); } catch { return false; } }`]]) {
    assert.equal(script.split(a).length, 2, a); script = script.replace(a, () => b);
  }
  fs.writeFileSync(file, script); fs.writeFileSync(down, '');
  const heard = []; let ready;
  const isReady = new Promise((r) => { ready = r; });
  const h = createHover({ auto: false, onRead: () => {}, onKey: (name) => heard.push(name), onStatus: (s) => { if (s.state === 'watching') ready(); }, spawnReader: () => spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file, '-AutoOff'], { windowsHide: true }) });
  const keys = async (list, ms = 400) => { fs.writeFileSync(`${down}.new`, list); fs.renameSync(`${down}.new`, down); await wait(ms); };
  try {
    h.setKeys({ scan: { held: 3, key: 75 } });
    h.start(); await isReady; await wait(600);
    await keys('17 18'); await keys('17 18 75', 900);
    assert.deepEqual(heard, ['scan'], 'held down it is still one press');
    await keys(''); await keys('75'); await keys(''); await keys('17 75'); await keys(''); await keys('17 18 16 75'); await keys('');
    assert.deepEqual(heard, ['scan'], 'fewer or more keys are another combination');
    await keys('17 18 75'); await keys('');
    assert.deepEqual(heard, ['scan', 'scan']);
  } finally { h.stop(); await wait(200); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});
