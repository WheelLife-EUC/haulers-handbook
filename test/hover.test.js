const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { createPages } = require('../src/hover/pages');
const { createHover, toLines } = require('../src/hover/hover');

/** Stands in for the PowerShell reader. */
function fakeReader() {
  const made = [];
  const spawnReader = (options) => {
    const p = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stdin: new PassThrough(), options, sent: [], killed: false });
    p.stdin.on('data', (d) => p.sent.push(...String(d).trim().split('\n')));
    p.kill = () => { p.killed = true; };
    p.say = async (...lines) => { for (const l of lines) p.stdout.write(`${typeof l === 'string' ? l : JSON.stringify(l)}\n`); await new Promise(setImmediate); await new Promise(setImmediate); };
    made.push(p);
    return p;
  };
  return { made, spawnReader };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const setup = (extra = {}) => {
  const { made, spawnReader } = fakeReader();
  const reads = []; const moves = []; const states = [];
  const h = createHover({ spawnReader, retryMs: 5, onRead: (r) => reads.push(r), onMoved: () => moves.push(1), onStatus: (s) => states.push(s), ...extra });
  return { h, made, reads, moves, states };
};

test('words become lines, and a wide gap starts a new one', () => {
  const lines = toLines([[['Agricium', 60, 90, 120, 24], ['1,204', 566, 92, 60, 24], ['SCU', 632, 92, 40, 22]], []]);
  assert.deepEqual(lines, [{ text: 'Agricium', x: 60, y: 90, w: 120, h: 24 }, { text: '1,204 SCU', x: 566, y: 92, w: 106, h: 24 }]);
});
test('reads and moves are passed on, junk lines are ignored', async () => {
  const { h, made, reads, moves, states } = setup();
  h.start();
  await made[0].say({ type: 'ready' }, 'WARNING: something', '{broken', { type: 'read', why: 'rest', ms: 80, cursor: { x: 5, y: 6 }, words: [[['Agricium', 1, 2, 3, 4]]] }, { type: 'moved' });
  assert.equal(states.at(-1).state, 'watching');
  assert.deepEqual(reads, [{ why: 'rest', ms: 80, cursor: { x: 5, y: 6 }, lines: [{ text: 'Agricium', x: 1, y: 2, w: 3, h: 4 }] }]);
  assert.equal(moves.length, 1);
  h.stop();
});
test('hover on, hover off and read now go to the reader', async () => {
  const { h, made } = setup({ auto: false });
  h.start();
  assert.equal(made[0].options.auto, false);
  await made[0].say({ type: 'ready' });
  h.setAuto(true); h.scanNow(); h.again(900); h.again(0, true); h.setAuto(false);
  await wait(5);
  assert.deepEqual(made[0].sent, ['auto on', 'scan', 'again 900', 'again 0 box', 'auto off']);
  h.stop();
});
test('with the panel off, only a press of the key still brings a reading', async () => {
  const { h, made, reads } = setup();
  const say = () => made[0].say(...['rest', 'again', 'key'].map((why) => ({ type: 'read', why, ms: 1, cursor: { x: 1, y: 1 }, words: [] })));
  h.start();
  h.setAuto(false);
  await say(); // the first two were on their way when the panel went off
  assert.deepEqual(reads.map((r) => r.why), ['key']);
  h.setAuto(true);
  await say();
  assert.deepEqual(reads.map((r) => r.why), ['key', 'rest', 'again', 'key']);
  h.stop();
});
test('what the key brought up is looked at again with the panel off too, until the mouse moves', async () => {
  const { h, made, reads } = setup({ auto: false });
  const say = () => made[0].say({ type: 'read', why: 'again', box: true, ms: 1, cursor: { x: 1, y: 1 }, words: [] });
  h.start();
  h.scanNow();
  await say();
  assert.deepEqual(reads, [{ why: 'again', ms: 1, box: true, cursor: { x: 1, y: 1 }, lines: [] }]);
  await made[0].say({ type: 'moved' });
  await say();
  h.scanNow();
  h.setAuto(false);
  await say();
  assert.equal(reads.length, 1);
  h.stop();
});
test('the key keeps its second look, although word comes meanwhile that the mouse has left the last thing', async () => {
  const { h, made, reads } = setup({ auto: false });
  const say = (why) => made[0].say({ type: 'read', why, ms: 1, cursor: { x: 1, y: 1 }, words: [] });
  h.start();
  h.scanNow();
  await made[0].say({ type: 'moved' }); // it was on its way when the key was pressed
  await say('key');
  await say('again');
  assert.deepEqual(reads.map((r) => r.why), ['key', 'again']);
  h.stop();
});
test('a reader that dies is started again with the current choice, and the screens are told', async () => {
  const { h, made, states } = setup();
  h.start();
  await made[0].say({ type: 'ready' });
  h.setAuto(false);
  made[0].emit('exit', 1);
  assert.equal(states.at(-1).state, 'restarting');
  await wait(30);
  assert.equal(made.length, 2);
  assert.equal(made[1].options.auto, false);
  h.stop();
});
test('it gives up after several quick failures and says why', async () => {
  const { h, made, states } = setup();
  h.start();
  for (let i = 0; i < 5; i++) { await made.at(-1).say({ type: 'error', message: 'No text recognition language.' }); made.at(-1).emit('exit', 2); await wait(60); }
  assert.equal(states.at(-1).state, 'stopped');
  assert.match(states.at(-1).message, /No text recognition language/);
  assert.ok(made.length <= 5);
});
test('when the reader dies, what it read last no longer counts', async () => {
  const { h, made, moves } = setup();
  h.start();
  await made[0].say({ type: 'ready' });
  made[0].emit('exit', 1);
  assert.equal(moves.length, 1);
  h.stop();
});
test('it tells when the game comes to the front or leaves it, and knows nothing once the reader is gone', async () => {
  const fronts = [];
  const { h, made } = setup({ onFront: (game) => fronts.push(game) });
  h.start();
  await made[0].say({ type: 'ready' }, { type: 'front', game: true, aims: false, x: 1920, y: 1080 }, { type: 'front', game: true, aims: false, x: 1920, y: 1080 }, { type: 'front', game: true, aims: true, x: 1920, y: 1080 }, { type: 'front', game: false });
  assert.deepEqual(fronts, [{ game: true, aims: false, at: { x: 1920, y: 1080 } }, { game: true, aims: true, at: { x: 1920, y: 1080 } }, { game: false, aims: false, at: null }], 'the same news twice is no news');
  await made[0].say({ type: 'front', game: true, x: -1920, y: 'junk' });
  assert.deepEqual(fronts.at(-1), { game: true, aims: false, at: null });
  made[0].emit('exit', 1);
  h.stop();
  assert.equal(fronts.length, 5);
  assert.equal(fronts.at(-1), null);
});
test('stopping closes the reader and does not start it again', async () => {
  const { h, made, moves } = setup();
  h.start();
  await made[0].say({ type: 'ready' });
  h.stop();
  assert.equal(moves.length, 1, 'and the panel has nothing left to show');
  await wait(5);
  assert.ok(made[0].sent.includes('quit'));
  made[0].emit('exit', 0);
  await wait(30);
  assert.equal(made.length, 1);
});
test('text at the left or right edge of what was read may be cut off there', () => {
  const lines = toLines([[['ATZKAV', 100, 100, 90, 24], ['SNIPER', 200, 100, 95, 24]], [['BUY', 200, 160, 50, 24]], [['Gold', 310, 200, 60, 24]]], [96, 50, 280, 300]);
  assert.deepEqual(lines.map((l) => [l.text, l.cut === true]), [['ATZKAV SNIPER', true], ['BUY', false], ['Gold', true]]);
});
test('above the first line of what was read there may be more', () => {
  const lines = toLines([[['BLADE', 200, 58, 50, 24]], [['Volume:', 200, 100, 60, 24]]], [96, 50, 280, 300]);
  assert.deepEqual(lines.map((l) => [l.text, l.edge === true, l.cut === true]), [['BLADE', true, false], ['Volume:', false, false]]);
  assert.equal(toLines([[['BLADE', 200, 58, 50, 24]]]).some((l) => l.edge), false, 'the whole screen was read');
});
test('a part of a picture that was read as huge letters is not joined to the small line beside it', () => {
  const words = [[['Ill', 1482, 1591, 180, 143]], [['AVENGER', 1730, 1596, 200, 33], ['STALKER', 1945, 1596, 190, 33]], [['BLADE', 1731, 1634, 132, 33]]];
  assert.deepEqual(toLines(words).map((l) => l.text).sort(), ['AVENGER STALKER', 'BLADE', 'Ill']);
  const near = [[['"', 100, 98, 6, 9]], [['Nightstalker', 110, 100, 120, 20]]]; // a small mark beside a word is still a part of its line
  assert.deepEqual(toLines(near).map((l) => l.text), ['" Nightstalker']);
});
test('a name the reader cut at a hyphen is put together again', () => {
  // The reader gave "Cloud City T" and "-Shirt Black" as two lines of the same height.
  const lines = toLines([[['-Shirt', 262, 101, 60, 20], ['Black', 330, 100, 60, 21]], [['Cloud', 100, 100, 60, 20], ['City', 168, 100, 44, 26], ['T', 220, 101, 36, 19]], [['4,138', 700, 100, 60, 20]]]);
  assert.deepEqual(lines.map((l) => l.text).sort(), ['4,138', 'Cloud City T -Shirt Black']);
  const row = lines.find((l) => l.text.startsWith('Cloud'));
  assert.deepEqual([row.x, row.y, row.w, row.h], [100, 100, 290, 26]);
});

const SCREEN = { x: -1920, y: 0, w: 1920, h: 1080 };
const page = (name, extra = {}) => ({ type: 'page', ms: 120, screen: SCREEN, words: [[[name, 470, 132, 112, 20]]], bars: [[512, 254, 136, 135, -1]], again: [[[['104,807', 413, 974, 74, 20]]], []], ...extra });
const said = (promise) => promise.then((seen) => seen.lines[0].text, (err) => err.message);
const NOT_RUNNING = "The screen reader isn't running. You can start it again in Settings.";

test('the whole screen is read when asked, and who asks meanwhile gets the same answer', async () => {
  const { h, made, reads } = setup();
  h.start();
  await made[0].say({ type: 'ready' });
  const first = h.readPage();
  assert.equal(h.readPage(), first);
  await made[0].say({ type: 'read', why: 'rest', ms: 80, cursor: { x: 5, y: 6 }, words: [] }, page('COVALEX'));
  assert.deepEqual(await first, { ms: 120, screen: SCREEN, words: [[['COVALEX', 470, 132, 112, 20]]], lines: [{ text: 'COVALEX', x: 470, y: 132, w: 112, h: 20 }], bars: [[512, 254, 136, 135, -1]], again: [[[['104,807', 413, 974, 74, 20]]], []] });
  assert.equal(reads.length, 1, 'the reading at the mouse goes its own way');
  assert.deepEqual(made[0].sent, ['page']);
  const second = said(h.readPage());
  await made[0].say(page('SHUBIN', { bars: undefined }), page('nobody asked for this one'));
  assert.equal(await second, 'SHUBIN');
  h.stop();
});
test('a page nobody pressed for is read only off the window of the game', async () => {
  const { h, made } = setup();
  h.start();
  await made[0].say({ type: 'ready' });
  const quiet = said(h.readPage({ quiet: true }));
  assert.deepEqual(made[0].sent, ['page game']);
  await made[0].say(page('COVALEX'));
  assert.equal(await quiet, 'COVALEX');
  h.stop();
});
test('a part of the page read last comes as a picture only when somebody asked for that page to be kept', async () => {
  const { h, made } = setup({ pageMs: 40 });
  assert.equal(await h.crop({ x: 1, y: 2, w: 3, h: 4 }), null, 'there is no reader');
  h.start();
  await made[0].say({ type: 'ready' });
  const kept = said(h.readPage({ quiet: true, keep: true, small: true }));
  await made[0].say(page('LARANITE'));
  assert.equal(await kept, 'LARANITE');
  const crop = h.crop({ x: 10.4, y: -20, w: 300, h: 200 });
  await made[0].say({ type: 'crop', jpg: '/9j/4AAQ' });
  assert.equal(await crop, '/9j/4AAQ');
  const none = h.crop({ x: 1, y: 2, w: 3, h: 4 });
  await made[0].say({ type: 'crop', jpg: '' });
  assert.equal(await none, null);
  assert.deepEqual(made[0].sent, ['page game keep small', 'crop 10 -20 300 200', 'crop 1 2 3 4']);
  assert.equal(await h.crop({ x: 1, y: 2, w: 3, h: 4 }), null, 'it never answers');
  const [first, second] = [h.crop({ x: 1, y: 2, w: 3, h: 4 }), h.crop({ x: 5, y: 6, w: 7, h: 8 })];
  assert.equal(await second, null, 'nobody gets the picture that somebody else asked for');
  await made[0].say({ type: 'crop', jpg: '/9j/late' });
  await made[0].say({ type: 'crop', jpg: '/9j/mine' });
  assert.equal(await first, '/9j/mine', 'and an answer that comes too late is thrown away');
  h.stop();
});
test('what goes wrong with a page is told in a sentence for the player', async () => {
  const { h, made } = setup();
  h.start();
  await made[0].say({ type: 'ready' });
  for (const [problem, sentence] of [
    ['closed', "The game isn't open."],
    ['minimized', 'The game is minimized. Go back to it and press the key again.'],
    ['black', "The game's picture came out black. Set it to borderless window in its graphics settings."],
    ['failed', 'The screen could not be read. Try again.'],
    ['something new', 'The screen could not be read. Try again.'],
    [undefined, 'The screen could not be read. Try again.'],
  ]) {
    const answer = said(h.readPage());
    await made[0].say({ type: 'page', problem });
    assert.equal(await answer, sentence);
  }
  h.stop();
});
test('a page that takes too long is given up, and its late answer is not taken for the next one', async () => {
  const { h, made } = setup({ pageMs: 40 });
  h.start();
  await made[0].say({ type: 'ready' });
  assert.equal(await said(h.readPage()), 'Reading took too long. Try again.');
  const next = said(h.readPage());
  await made[0].say(page('the late one'), page('the right one'));
  assert.equal(await next, 'the right one');
  h.stop();
});
test('without a reader no page is read, and nobody is left waiting', async () => {
  const { h, made } = setup({ pageMs: 40 });
  assert.equal(await said(h.readPage()), NOT_RUNNING);
  h.start();
  await made[0].say({ type: 'ready' });
  assert.equal(await said(h.readPage()), 'Reading took too long. Try again.');
  const cut = said(h.readPage());
  made[0].emit('exit', 1);
  assert.equal(await cut, 'The screen could not be read. Try again.');
  assert.equal(await said(h.readPage()), 'The screen could not be read. Try again.', 'it is being started again');
  await wait(30);
  const fresh = said(h.readPage());
  await made[1].say({ type: 'ready' }, page('COVALEX'));
  assert.equal(await fresh, 'COVALEX', 'a new reader owes no old answers');
  const stopped = said(h.readPage());
  h.stop();
  assert.equal(await stopped, NOT_RUNNING);
  assert.equal(await said(h.readPage()), NOT_RUNNING);
});
const REAL = path.join(__dirname, '../src/hover/reader.ps1');
const PICTURE = '$g.CopyFromScreen($m.Left, $m.Top, 0, 0, $picture.Size)';
/** The real reader, but it believes that the game is in front, and what it sees on the screen is drawn by `changes`. */
function standIn(dir, changes) {
  let script = fs.readFileSync(REAL, 'utf8');
  for (const [a, b] of [['public static string FrontProgram() {', 'public static string FrontProgram() { if (lastPid == 0) return "StarCitizen";'], ...changes]) {
    assert.equal(script.split(a).length, 2, `the reader has "${a}" once`);
    script = script.replace(a, () => b);
  }
  const file = path.join(dir, 'reader.ps1');
  fs.writeFileSync(file, script);
  return file;
}
const PATIENCE = 60000; // what it answers is asked here, not how soon: a computer that is busy with other tests takes long to start it
const start = (file, name) => spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file, '-AutoOff', '-ProcessName', name], { windowsHide: true });
test('the real reader answers every page, also when there is no game or its picture is black', { skip: process.platform !== 'win32' }, async () => {
  const dir = require('./temp.cjs')();
  const black = standIn(dir, [[PICTURE, '$g.Clear([System.Drawing.Color]::Black)']]);
  try {
    for (const [file, name, want] of [[REAL, 'NoSuchGame', "The game isn't open."], [black, 'StarCitizen', "The game's picture came out black. Set it to borderless window in its graphics settings."]]) {
      const { h } = setup({ spawnReader: () => start(file, name), pageMs: PATIENCE });
      try {
        h.start();
        assert.equal(await said(h.readPage()), want);
        assert.equal(await said(h.readPage()), want);
      } finally { h.stop(); }
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
test('the real reader looks at the corner with the money again, in three other sizes', { skip: process.platform !== 'win32' }, async () => {
  const dir = require('./temp.cjs')();
  // The bar at the bottom of every page on a screen of 2560x1440: the buttons in the middle, the balance at its left end.
  const bar = `$g.Clear([System.Drawing.Color]::FromArgb(9, 22, 33)); $g.TextRenderingHint = 'AntiAlias'; $plain = [System.Drawing.StringFormat]::GenericTypographic
      $write = { param($text, $size, $middle, $x, $wide)
        $font = New-Object System.Drawing.Font 'Bahnschrift', ([single]$size), 0, 2; $is = $g.MeasureString($text, $font, [System.Drawing.PointF]::Empty, $plain)
        if ($wide) { $g.TranslateTransform($x, $middle - $is.Height / 2); $g.ScaleTransform($wide / $is.Width, 1) } else { $g.TranslateTransform($x - $is.Width / 2, $middle - $is.Height / 2) }
        $g.DrawString($text, $font, [System.Drawing.Brushes]::White, 0, 0, $plain); $g.ResetTransform() }
      $i = 0; foreach ($name in 'HOME', 'HEALTH', 'COMMS', 'CONTRACTS', 'MAPS', 'JOURNAL', 'ASSETS', 'REP', 'WALLET') { & $write $name 21 1339 (855 + 133.1 * $i++) }
      & $write '1,022,000' 27 1313 530 122.5`;
  const file = standIn(dir, [[PICTURE, bar], ['$m = [Screenside]::ScreenOf($window)', '$m = New-Object Screenside+RECT; $m.Right = 2560; $m.Bottom = 1440'], ['$place = [Screenside]::PlaceOf($window)', '$place = $m']]);
  const { h } = setup({ spawnReader: () => start(file, 'StarCitizen'), pageMs: PATIENCE });
  try {
    h.start();
    const seen = await h.readPage();
    assert.equal(seen.again.length, 3);
    assert.equal(createPages({ tracks: [], missions: new Map() }).read(seen).money, 1022000);
    for (const reading of seen.again) for (const [text, x, y] of reading.flat()) if (/^1.022.000$/.test(text)) assert.ok(Math.abs(x - 530) < 6 && Math.abs(y - 1303) < 10, `it stands where it was drawn, not at ${x}, ${y}`);
  } finally {
    h.stop();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
test('the real reader takes a page nobody pressed for only off the window of the game, and not while another one is in front', { skip: process.platform !== 'win32' }, async () => {
  const dir = require('./temp.cjs')();
  const whole = ['$m = [Screenside]::ScreenOf($window)', '$m = New-Object Screenside+RECT; $m.Right = 2560; $m.Bottom = 1440'];
  const place = '$view = if ($inFront) { [Screenside]::FrontPlace() } else { $null }';
  const drawn = [PICTURE, '$g.Clear([System.Drawing.Color]::FromArgb(9, 22, 33))'];
  fs.mkdirSync(path.join(dir, 'b'));
  const [front, back] = [standIn(dir, [drawn, whole, [place, '$view = New-Object Screenside+RECT; $view.Left = -8; $view.Top = 100; $view.Right = 1500; $view.Bottom = 900']]), standIn(path.join(dir, 'b'), [drawn, whole, [place, '$view = $null']])];
  const [a, b] = [front, back].map((file) => setup({ spawnReader: () => start(file, 'StarCitizen'), pageMs: PATIENCE }).h);
  try {
    a.start(); b.start();
    const [mine, all, none] = await Promise.all([a.readPage({ quiet: true }), a.readPage({ quiet: true }).then(() => a.readPage()), said(b.readPage({ quiet: true }))]);
    assert.deepEqual([mine.screen, all.screen, none], [{ x: 0, y: 100, w: 1500, h: 800 }, { x: 0, y: 0, w: 2560, h: 1440 }, 'The screen could not be read. Try again.']);
  } finally {
    a.stop(); b.stop();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
test("a reader that is started again hears of the helper's own windows too", async () => {
  const { h, made } = setup(); h.start(); h.setOwn([12, 34]); await wait(5); assert.ok(made[0].sent.includes('own 12 34'));
  made[0].emit('exit'); await wait(30); assert.ok(made[1].sent.includes('own 12 34')); h.stop();
});

test('word that only the mouse went on is told apart from a reading that counts no more, and a look there can be asked for', async () => {
  const near = [];
  const { h, made, reads } = setup({ onMoved: (n) => near.push(n) });
  const say = () => made[0].say({ type: 'read', why: 'follow', ms: 1, cursor: { x: 1, y: 1 }, words: [] });
  h.start();
  await made[0].say({ type: 'moved', near: true }, { type: 'moved' });
  assert.deepEqual(near, [true, false]);
  h.follow(100); h.follow(1, true);
  await say();
  assert.deepEqual([made[0].sent, reads.map((r) => r.why)], [['follow 100', 'follow 1 box'], ['follow']]);
  h.setAuto(false);
  await say(); // it was on its way when the panel went off
  assert.equal(reads.length, 1);
  h.stop();
});
