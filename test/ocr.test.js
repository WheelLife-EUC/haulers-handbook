// Reads drawn pictures with the real reader and the real matcher, and runs the reader with a mouse and windows of our own. Needs Windows with English text recognition.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { promisify } = require('node:util');
const { execFile, spawn } = require('node:child_process');
const readline = require('node:readline');
const run = promisify(execFile);
const { createMatcher } = require('../src/hover/matcher');
const { toLines } = require('../src/hover/hover');

const ps = (file, ...args) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, file), ...args], { windowsHide: true, maxBuffer: 1 << 24 });
const NAMES = ['Omnisky III Cannon', 'Omnisky VI Cannon', 'Omnisky IX Cannon', 'Agricium', 'Agricium (Ore)', 'Quantainium', 'Quantainium (Raw)', 'Recycled Material Composite', 'Aluminum', 'Aluminum (Ore)',
  'Medical Supplies', 'P4-AR Rifle', 'P4-AR "Nightstalker" Rifle', 'Field Recon Suit Helmet', 'Field Recon Suit Core', 'MedPen (Hemozal)', 'OxyPen'];
const matcher = createMatcher(NAMES.map((name) => ({ id: name, name })));

test('names on drawn game screens are read and matched, gear and cargo alike', { skip: process.platform !== 'win32' }, async () => {
  const dir = require('./temp.cjs')();
  await ps('draw.ps1', '-Folder', dir);
  // [picture, screen height, mouse, what it should find]; mouse positions are for the 4K picture
  const cases = [
    ['tooltip-4k', 2160, 1, [[70, 90, 'Omnisky III Cannon'], [800, 330, 'Omnisky VI Cannon']]],
    ['cargo-4k', 2160, 1, [[100, 105, 'Agricium'], [840, 180, 'Quantainium (Raw)'], [600, 250, 'Recycled Material Composite'], [830, 320, 'Aluminum'], [90, 395, 'Medical Supplies']]],
    ['shop-4k', 2160, 1, [[200, 80, 'P4-AR "Nightstalker" Rifle'], [620, 110, 'Field Recon Suit Helmet'], [150, 270, 'MedPen (Hemozal)']]],
    ['tooltip-1080', 1080, 0.5, [[70, 90, 'Omnisky III Cannon'], [800, 330, 'Omnisky VI Cannon']]],
    ['cargo-1080', 1080, 0.5, [[100, 105, 'Agricium'], [840, 180, 'Quantainium (Raw)'], [830, 320, 'Aluminum']]],
    ['shop-1440', 1440, 0.667, [[200, 80, 'P4-AR "Nightstalker" Rifle'], [620, 110, 'Field Recon Suit Helmet'], [150, 270, 'MedPen (Hemozal)']]],
    ...[['4k', 2160, 1], ['1080', 1080, 0.5]].flatMap(([k, height, scale]) => [
      [`cards-${k}`, height, scale, [[90, 275, 'Field Recon Suit Helmet'], [220, 220, 'Field Recon Suit Helmet'], [80, 345, 'Field Recon Suit Helmet'], [560, 315, 'MedPen (Hemozal)'], [1000, 210, 'Omnisky IX Cannon']]],
      [`box-${k}`, height, scale, [[1040, 780, 'P4-AR Rifle'], [500, 610, 'P4-AR Rifle']]],
    ]),
  ];
  const wrong = [];
  await Promise.all(cases.map(async ([name, height, scale, spots]) => {
    const { stdout } = await ps('../src/hover/reader.ps1', '-Image', path.join(dir, `${name}.png`), '-ScreenHeight', String(height));
    const lines = toLines(JSON.parse(stdout).words);
    for (const [x, y, want] of spots) {
      const got = matcher.match(lines, { x: x * scale, y: y * scale })?.id ?? null;
      if (got !== want) wrong.push(`${name} at ${x},${y}: wanted ${want}, got ${got}. Lines: ${lines.map((l) => l.text).join(' | ')}`);
    }
  }));
  fs.rmSync(dir, { recursive: true, force: true });
  assert.deepEqual(wrong, []);
});

/** The real reader, but what the mouse, the windows and the screen do comes from here: "mouse 10 20", "pointer hidden", "front 2", "program Notepad", "window 0 0 800 600", and a black screen. */
function standIn(picture = '$g.Clear([System.Drawing.Color]::Black)', more = []) {
  const swaps = [
    ...more,
    ['{ POINT p; GetCursorPos(out p); return p; }', '{ return mouse; }'],
    ['return GetForegroundWindow().ToInt64();', 'return front;'],
    ['return !GetCursorInfo(ref i) || (i.Flags & 1) != 0;', 'return pointer;'],
    ['{ return PlaceOf(GetForegroundWindow()); }', '{ return window; }'],
    ['public static string FrontProgram() {', `static POINT mouse; static bool pointer = true; static long front = 1; static string program = "StarCitizen"; static RECT window = new RECT { Right = 1000, Bottom = 800 };
  static bool Ours(string[] w) { if (w[0] == "mouse") { mouse.X = int.Parse(w[1]); mouse.Y = int.Parse(w[2]); } else if (w[0] == "pointer") pointer = w[1] == "shown"; else if (w[0] == "front") front = long.Parse(w[1]); else if (w[0] == "program") program = w[1];
    else if (w[0] == "window") window = new RECT { Left = int.Parse(w[1]), Top = int.Parse(w[2]), Right = int.Parse(w[3]), Bottom = int.Parse(w[4]) }; else return false; return true; }
  public static string FrontProgram() { if (program != "") return program;`],
    ['commands.Enqueue(line.Trim());', "if (!Ours(line.Trim().Split(' '))) commands.Enqueue(line.Trim());"],
    ['$g.CopyFromScreen($x, $y, 0, 0, $picture.Size)', picture],
  ];
  let script = fs.readFileSync(path.join(__dirname, '../src/hover/reader.ps1'), 'utf8');
  for (const [real, ours] of swaps) { assert.equal(script.split(real).length, 2, `the reader has "${real}" once`); script = script.replace(real, () => ours); }
  return script;
}

/** Plays with such a reader. `told` makes a word of each of its lines, or null of one that doesn't matter. */
async function played(script, told, play, delay = 150) {
  const dir = require('./temp.cjs')();
  fs.writeFileSync(path.join(dir, 'reader.ps1'), script);
  const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(dir, 'reader.ps1'), '-AutoOff', '-Delay', String(delay)], { windowsHide: true });
  const news = [];
  readline.createInterface({ input: p.stdout }).on('line', (line) => { const word = told(JSON.parse(line)); if (word !== null) news.push(word); });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /** Says something to the reader and waits for what it answers, or makes sure that it stays silent. */
  const say = async (text, ...want) => {
    news.length = 0;
    p.stdin.write(text.split(', ').map((t) => `${t}\n`).join(''));
    for (const end = Date.now() + 5000; news.length < want.length && Date.now() < end;) await wait(10);
    if (!want.length) await wait(400);
    assert.deepEqual(news, want, text);
  };
  try {
    await play(say, p);
    p.stdin.end();
    assert.equal(await new Promise((r) => { p.on('exit', r); }), 0);
  } finally {
    p.kill();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
const spots = (m) => (m.type === 'front' ? null : m.type === 'read' ? `${m.why}${m.aims ? ', aiming' : ''} at ${m.cursor.x}` : m.message ?? (m.near ? 'near' : m.type));

test('a reading counts until the mouse moves on or another window comes to the front', { skip: process.platform !== 'win32' }, async () => {
  await played(standIn(), spots, async (say) => {
    await say('mouse 500 500', 'ready');
    await say('scan', 'key at 500');
    await say('again 50', 'again at 500');
    await say('mouse 508 500, again 50', 'again at 500'); // a hand is never quite still
    await say('mouse 600 500', 'near');
    await say('again 50'); // there is nothing to look at again
    await say('scan', 'key at 600');
    await say('front 2', 'moved');
    await say('auto on', 'rest at 600');
    await say('mouse 700 500', 'near', 'rest at 700');
    await say('mouse 800 500', 'near', 'rest at 800');
    await say('program Notepad, mouse 900 500', 'moved');
    await say('mouse 950 500'); // not in the game
    await say('program StarCitizen, auto off, mouse 990 500');
  });
});

test('while the game hides the mouse, the middle of its window counts, where the player looks', { skip: process.platform !== 'win32' }, async () => {
  await played(standIn(), spots, async (say) => {
    await say('mouse 100 100, auto on', 'ready');
    await say('scan', 'key at 100'); // by now it is listening
    await say('pointer hidden', 'moved', 'rest, aiming at 500'); // they have closed their inventory, say
    await say('mouse 130 120, again 50', 'again, aiming at 500'); // nobody holds their head quite still
    await say('mouse 900 700', 'near', 'rest, aiming at 500'); // it wanders about where nobody sees it
    await say('scan', 'key, aiming at 500');
    await say('window 1000 0 2000 800, mouse 990 700', 'near', 'rest, aiming at 1500');
    await say('window 0 0 1000 800, pointer shown', 'moved', 'rest at 990'); // a page of the game is open
    await say('pointer hidden', 'moved', 'rest, aiming at 500');
    await say('program Notepad', 'moved');
    await say('mouse 300 300, scan', 'key at 300'); // in another program the mouse counts, even if that hides it while somebody types
  });
});

test('while the mouse goes on it looks where that is by then, once for each wish, and says so when it has left the game', { skip: process.platform !== 'win32' }, async () => {
  await played(standIn(), spots, async (say) => {
    await say('mouse 500 500', 'ready');
    await say('auto on', 'rest at 500');
    await say('mouse 520 500', 'near');
    await say('follow 10', 'follow at 520', 'rest at 520');
    await say('follow 0 box', 'follow at 520');
    await say('mouse 560 500', 'near');
    await say('follow 900', 'rest at 560'); // the look at rest is the better one, and does for both
    await say('mouse 562 500');
    await say('mouse 600 500', 'near');
    await say('follow 900, front 2', 'moved', 'rest at 600');
    await say('pointer hidden', 'moved', 'rest, aiming at 500');
    await say('mouse 900 500', 'near');
    await say('follow 10', 'follow, aiming at 500', 'rest, aiming at 500');
    await say('pointer shown, mouse 700 500', 'moved', 'rest at 700');
    await say('mouse 720 500', 'near');
    await say('follow 50, mouse 1400 500', 'moved'); // on another screen
    await say('auto off, mouse 700 500, follow 10');
  }, 600);
});

test('what another screen shows is none of its business, although the game is still in front', { skip: process.platform !== 'win32' }, async () => {
  await played(standIn(), spots, async (say) => {
    await say('mouse 500 500, auto on', 'ready');
    await say('scan', 'key at 500');
    await say('mouse 700 500', 'near', 'rest at 700');
    await say('mouse 1400 500', 'moved');
    await say('mouse 1500 300');
    await say('scan', 'key at 1500'); // unless the player asks for it
    await say('mouse 700 300', 'near', 'rest at 700');
  });
});

test('of the game it reads only what is inside its window, as large as that says', { skip: process.platform !== 'win32' }, async () => {
  const part = `$g.Clear([System.Drawing.Color]::Black); [Console]::Out.WriteLine('{"type":"part","at":[' + $x + ',' + $y + ',' + $picture.Width + ',' + $picture.Height + ']}')`;
  await played(standIn(part), (m) => (m.type === 'part' ? m.at.join(' ') : null), async (say) => {
    await say('window 100 50 1100 850, mouse 600 400, auto on, scan', '200 240 800 320'); // as wide as it is high, and 0.4 of that
    await say('mouse 120 60', '100 50 800 320');
    await say('mouse 1090 840', '300 530 800 320');
    await say('window 100 50 400 350, mouse 200 200', '100 140 300 120'); // a very small one
    await say('window 100 50 1100 850, mouse 900 100, pointer hidden', '200 290 800 320');
  });
});

test('the key can have the whole window of the game read, and nothing of another program', { skip: process.platform !== 'win32' }, async () => {
  const part = `$g.Clear([System.Drawing.Color]::Black); [Console]::Out.WriteLine('{"type":"part","at":[' + $x + ',' + $y + ',' + $picture.Width + ',' + $picture.Height + ']}')`;
  const told = (m) => (m.type === 'part' ? m.at.join(' ') : m.type === 'read' ? `${m.why}${m.black ? ', black' : ''} at ${m.cursor.x}` : null);
  await played(standIn(part), told, async (say) => {
    await say('window 100 50 1100 850, mouse 600 400, whole', '100 50 1000 800', 'whole, black at 600');
    await say('pointer hidden, mouse 610 400'); // that alone looks at nothing while it is switched off
    await say('whole', '100 50 1000 800', 'whole, black at 600');
    await say('program Notepad');
    await say('whole', 'whole at 610');
  });
});

test('it looks at the mouse, or where the inventory opens the box of an item, and says what part of the screen that was', { skip: process.platform !== 'win32' }, async () => {
  const told = (m) => (m.type === 'read' ? `${m.why}${m.box ? ' box' : ''} at ${m.cursor.x}: ${m.area.join(' ')}` : m.type === 'moved' ? 'moved' : null);
  await played(standIn(), told, async (say) => {
    await say('window 100 50 2020 1130, mouse 1700 700, scan', 'key at 1700: 940 484 1080 432');
    await say('again 0 box', 'again box at 1700: 488 136 1145 410');
    await say('again 0', 'again at 1700: 940 484 1080 432');
    await say('mouse 120 60, again 0 box', 'moved');
  });
});

test('each further look is taken in another size, since the same misreading hardly comes back then', { skip: process.platform !== 'win32' }, async () => {
  const size = ['try { $words = Read-Picture $picture $zoom $x $y } finally', `try { [Console]::Out.WriteLine('{"type":"size","is":"' + $picture.Width + '"}'); $words = '[]' } finally`];
  const told = (m) => (m.type === 'size' ? m.is : null);
  await played(standIn(undefined, [size]), told, async (say) => {
    await say('window 0 0 3840 2160, mouse 1900 1000, scan', '2160');
    await say('again 0 box', '2290'); // the other place of the same look
    await say('again 20', '1728');
    await say('again 0 box', '1832');
    await say('again 20', '2160');
    await say('again 20, scan', '2160');
    await say('whole', '3072');
    await say('window 0 0 1920 1080, scan', '2160'); // small print is enlarged
    await say('again 20', '1728');
  });
});

test("the helper's own windows are black in its picture as long as others can see them, and only those", { skip: process.platform !== 'win32' }, async () => {
  const line = (name, more = '') => `[DllImport("user32.dll")] static extern bool ${name}(IntPtr window${more});`;
  const swaps = [
    [line('IsWindowVisible'), 'static bool IsWindowVisible(IntPtr w) { return w.ToInt64() != 2; }'], // 2 is hidden, and pictures leave out 3
    [line('GetWindowDisplayAffinity', ', out uint affinity'), 'static bool GetWindowDisplayAffinity(IntPtr w, out uint a) { a = w.ToInt64() == 3 ? 17u : 0u; return true; }'],
    ['all.Add(PlaceOf(w))', 'all.Add(new RECT { Left = 100 * (int)w.ToInt64(), Top = 400, Right = 100 * (int)w.ToInt64() + 50, Bottom = 450 })'],
    ['  $black = $whole -and', `  [Console]::Out.WriteLine('{"type":"seen","at":"' + (@(110, 160, 210, 310, 410 | ForEach-Object { if ($picture.GetPixel($_ - $x, 420 - $y).R -gt 0) { 'o' } else { 'x' } }) -join '') + '"}')\n  $black = $whole -and`],
  ];
  await played(standIn('$g.Clear([System.Drawing.Color]::White)', swaps), (m) => (m.type === 'seen' ? m.at : null), async (say) => {
    await say('mouse 500 400, scan', 'ooooo');
    await say('own 1 2 3 4, scan', 'xooox');
    await say('whole', 'xooox');
    await say('own 4, scan', 'oooox');
    await say('own, scan', 'ooooo');
  });
});

test('a key pressed while it is still reading counts for where the mouse is by then', { skip: process.platform !== 'win32' }, async () => {
  await played(standIn('Start-Sleep -Milliseconds 600; $g.Clear([System.Drawing.Color]::Black)'), spots, async (say) => {
    await say('mouse 300 500', 'ready');
    await say('whole'); // takes a while
    await say('mouse 700 500, scan', 'whole at 300', 'key at 700');
    await say('again 0', 'again at 700');
  });
});

test('switched on, it looks at what the mouse is on already', { skip: process.platform !== 'win32' }, async () => {
  await played(standIn(), spots, async (say) => {
    await say('mouse 500 500', 'ready');
    await say('scan', 'key at 500');
    await say('auto on', 'rest at 500');
    await say('auto off, program Notepad'); // what is in front is looked up once per round, so give it one
    await say('auto on');
  });
});

test('a part of the page that was read last is handed out once, and only while it is kept', { skip: process.platform !== 'win32' }, async () => {
  const swaps = [ // no window and no screen of this PC is looked at
    ['$window = [Screenside]::WindowOf($ProcessName)', '$window = [IntPtr]1'], ['[Screenside]::Minimized($window)', '$false'], ['$m = [Screenside]::ScreenOf($window)', '$m = [Screenside]::FrontPlace()'], ['$place = [Screenside]::PlaceOf($window)', '$place = [Screenside]::FrontPlace()'],
    ['$g.CopyFromScreen($m.Left, $m.Top, 0, 0, $picture.Size)', "$g.Clear([System.Drawing.Color]::Black); $g.DrawString('LARANITE', (New-Object System.Drawing.Font 'Arial', 40), [System.Drawing.Brushes]::White, 200, 200)"],
  ];
  /** The size that stands in a JPG. */
  const size = (jpg) => { const b = Buffer.from(jpg, 'base64'); for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) if (b[i] === 0xff && b[i + 1] === 0xc0) return `${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`; return 'none'; };
  const told = (m) => (m.type === 'page' ? m.words?.[0]?.[0]?.[0] ?? m.problem : m.type === 'crop' ? size(m.jpg) : null);
  await played(standIn(undefined, swaps), told, async (say) => {
    await say('window 100 50 1380 770, page game keep, crop 250 200 400 200', 'LARANITE', '400x200');
    await say('crop 250 200 400 200', 'none');
    await say('page game keep small, crop 0 0 5000 5000', 'LARANITE', '1280x720');
    await say('page game small, crop 250 200 400 200', 'LARANITE', 'none');
    await say('page game keep', 'LARANITE');
    await say('program Notepad');
    await say('crop 250 200 400 200', 'none');
  });
});
