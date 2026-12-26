// Reads made-up pages of the mobiGlas off the real screens. By hand: npm run check:page
// For about three seconds each screen is covered by a window of this check, so that nothing else is in the picture. It takes neither focus nor mouse, and it
// prints only what it drew itself and how long the reading took. The game and the helper have to be closed: the reader finds a window by its program's name.
//   npx electron test/live/page.cjs --pictures=<folder>        shows nothing, only saves the pages as pictures in four sizes
'use strict';
const { app, BrowserWindow, screen } = require('electron');
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHover } = require('../../src/hover/hover');
const { createPages } = require('../../src/hover/pages');

const PICTURES = process.argv.find((a) => a.startsWith('--pictures='))?.slice(11);
const START = path.join(os.tmpdir(), 'helper-page-');
const remove = (dir) => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may still hold a file */ } };
// Windows holds Electron's own files until this program has ended, so each run removes what the one before had to leave.
for (const name of fs.readdirSync(os.tmpdir())) if (name.startsWith(path.basename(START))) remove(path.join(os.tmpdir(), name));
app.setPath('userData', fs.mkdtempSync(START));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let hover = null;
const finish = (code) => { hover?.stop(); for (const w of BrowserWindow.getAllWindows()) w.destroy(); setTimeout(() => app.exit(code), 300); };
for (const kind of ['uncaughtException', 'unhandledRejection']) process.on(kind, (err) => { console.log(`stopped: ${err?.message ?? err}`); finish(1); }); // instead of Electron's box
setTimeout(() => { console.log('gave up after 60 seconds'); app.exit(1); }, 60000);

// --- What the helper knows in this check. A rank begins at its place in the ladder times 100 ---

const STANDING = ['Applicant', 'Jr. Contractor', 'Contractor', 'Sr. Contractor', 'Veteran Contractor', 'Head Contractor', 'Elite Contractor'];
const HAULING = ['Trainee', 'Rookie', 'Junior', 'Member', 'Experienced', 'Senior', 'Master'];
const track = (faction, scope, label, names) => ({ id: `${faction}|${scope}`, faction, scope, label, ranks: names.map((name, i) => ({ name, min: i * 100 })), members: null });
const OTHERS = ['Bit Zeros', 'Bounty Hunters Guild', 'Citizens For Prosperity', 'Civilian Defense Force'];
const TRACKS = [...['Adagio Holdings', 'Covalex', ...OTHERS].map((name) => track(name, 'FactionReputation', 'Standing', STANDING)), track('Covalex', 'Hauling', 'Hauling', HAULING)];
const job = (uuid, title, giver) => ({ uuid, title, giver, faction: giver, debug: null });
const JOBS = [job('ambush', 'CDF ALERT: Xenothreat Ambush - Support Needed', 'Civilian Defense Force'), job('trial', 'DEAD SAINTS - Trial Cargo Haul', 'Dead Saints'), job('salvage', 'Out of Salvage', 'Bit Zeros')];

// --- The pages, in the look and the measures of real pictures. Across and down in percent of a 16:9 screen: the game keeps the page in the middle ---

const at = (x, y) => `left:calc(50vw + ${((x - 50) * 16) / 9}vh);top:${y}vh`;
const text = (t, x, y, size, more = '') => `<i class="t" style="${at(x, y)};font-size:${size}vh;${more}">${t}</i>`;
const block = (x, y, w, h, color, more = '') => `<i style="${at(x, y)};width:${w}vh;height:${h}vh;background:${color};${more}"></i>`;
const [FULL, EMPTY, GROUND, LINE] = ['rgb(155,252,216)', 'rgb(82,98,119)', 'rgb(54,73,80)', 'rgb(111,162,153)'];
const vh = (percent) => (percent * 16) / 9;
/** A level bar: `x` is its left end, `y` its middle. */
const bar = (x, y, len, part) => block(x, y - 0.14, len, 0.28, EMPTY) + (part ? block(x, y - 0.25, len * part, 0.5, FULL) : '');
const DOCK = ['Home', 'Health', 'Comms', 'Contracts', 'Maps', 'Journal', 'Assets', 'Rep', 'Wallet', 'Landing', 'Vehicles'];
const dock = (money) => DOCK.map((name, i) => text(name.toUpperCase(), 33.4 + i * 5.2, 93, 1.5, 'translate:-50% 0')).join('') + text(money, 33.4 - 2.44 * 5.2, 91.2, 1.87, `--wide:${(money.replace(/\D/g, '').length * 0.12 + money.replace(/\d/g, '').length * 0.04) * vh(5.2)}`);
const reputation = (name, stance, body) => text('SEARCH', 11, 10.5, 1.9) + ['Adagio Holdings', ...OTHERS, 'Covalex'].sort().map((n, i) => block(6, 16 + i * 10.5, vh(24), 9.6, GROUND) + text(n.toUpperCase(), 13.5, 20.8 + i * 10.5, 1.9)).join('')
  + text('CAREER', 36.6, 10.5, 1.9) + text('DOSSIER', 43.3, 10.5, 1.9) + text(name.toUpperCase(), 36.8, 19.5, 3.9) + text(stance, 36.6, 23, 1.75) + body + dock('4,360,276');

/** The squares of 5.0: four in a row, the names in two rows, a line around the current one. */
function squares(names, heading, now, part) {
  const len = 12;
  return text(heading, 36.4, 29.8, 2.1) + names.map((name, i) => {
    const [x, y] = [38.6 + (i % 4) * (len * 1.87 * 9) / 16, 45 + Math.floor(i / 4) * len * 1.9];
    const left = x - (len * 0.33 * 9) / 16;
    const cut = name.length > 11 ? name.lastIndexOf(' ') : -1;
    return block(left, y - len * 1.05, len * 1.66, len * 1.74, GROUND, `border-radius:1vh;box-sizing:border-box;${i === now ? `border:0.2vh solid ${LINE}` : ''}`)
      + block(x + 1.9, y - 8.6, 5, 5.6, i < now ? FULL : 'rgb(70,92,106)', 'clip-path:polygon(50% 0,100% 20%,85% 85%,50% 100%,15% 85%,0 20%)') + bar(x, y, len, i < now ? 1 : i === now ? part : 0)
      + [name.slice(0, Math.max(cut, 0)), name.slice(cut + 1)].filter(Boolean).map((t, n) => text(t.toUpperCase(), x, y + 1.7 + n * 1.6, 1.7)).join('');
  }).join('');
}
/** The column of earlier versions: one card below the other, with a marker where the filling ends. */
const column = (names, heading, x, now, part) => text(heading, x - 3.3, 30.5, 2.1) + names.map((name, i) => {
  const [y, len] = [35.3 + i * 9.4, 19];
  return block(x - 3.1, y - 2.5, 25.5, 8.6, GROUND, `border-radius:0.8vh;box-sizing:border-box;${i === now ? `border:0.2vh solid ${LINE}` : ''}`) + bar(x, y, len, i < now ? 1 : i === now ? part : 0)
    + (i === now ? block(x, y - 1.3, 0.9, 0.7, FULL, `margin-left:${len * part - 0.45}vh;clip-path:polygon(0 0,100% 0,50% 100%)`) : '') + text(name.toUpperCase(), x, y + 1.6, 1.35);
}).join('');
const history = () => {
  const card = (y, status, giver, ...title) => block(6, y - 1.8, vh(24.5), 8.2, GROUND) + title.map((t, i) => text(t.toUpperCase(), 15.1, y + i * 1.5, 1.4)).join('') + text(giver.toUpperCase(), 15.1, y + title.length * 1.5 + 0.4, 1.1) + text(status, 25.2, y + (title.length * 1.5 + 0.4) / 2, 1.25); // the word is at half the height of its rows
  return text('OFFERS', 35, 10.7, 1.9) + text('ACCEPTED', 41.6, 10.7, 1.9) + text('HISTORY', 49.4, 10.7, 1.9) + block(34, 15, vh(56), 70, 'rgb(20,34,42)')
    + card(18.6, 'COMPLETED', 'Civilian Defense Force', 'CDF alert:', 'Xenothreat ambush', '- Support needed') + card(27.6, 'ABANDONED', 'Dead Saints', 'Dead Saints -', 'Trial cargo haul') + card(36.6, 'COMPLETED', 'Bit Zeros', 'Out of Salvage')
    + text('CDF ALERT: Xenothreat Ambush - Support', 35.6, 20, 3.2) + text('Needed', 35.6, 23.4, 3.2) + block(74.8, 18.5, 14.5, 5.4, 'rgb(38,58,68)') + text('COMPLETED', 76.1, 21.7, 2.2)
    + text('DETAILS', 35.7, 30, 2.2) + text('PRIMARY OBJECTIVES', 63.8, 30, 2.2) + text('Upon completion the pilots have to be back at the station.', 35.7, 34, 1.8) + dock('874,678');
};
const sorted = (list) => [...list].sort();
// Windows' text recognition sometimes leaves out a number that stands alone, and it takes a 7 of this font for a 1 or a 6. Then the money is missing. That may
// happen here, but not on all pages of a 4K screen, and another sum may never come out.
const PAGES = [
  { name: 'squares', html: reputation('Adagio Holdings', 'NEUTRAL', squares(STANDING, 'STANDING', 3, 0.3)), page: 'reputation', ranks: ['Adagio Holdings|FactionReputation 300'], jobs: [], money: 4360276 },
  { name: 'two columns', html: reputation('Covalex', 'NEUTRAL', column(HAULING.slice(1, 5), 'HAULING', 40, 2, 0.07) + column(['Neutral', ...STANDING.slice(1, 4)], 'STANDING', 58.3, 0, 0.37)), page: 'reputation', ranks: ['Covalex|FactionReputation 0', 'Covalex|Hauling 300'], jobs: [], money: 4360276 },
  { name: 'history', html: history(), page: 'history', ranks: [], jobs: ['ambush', 'salvage'], money: 874678 },
];
const LINES = [[4, 8, 70, 12], [30, 62, 90, -4], [55, 95, 60, -28], [2, 78, 50, 3]].map(([x, y, w, turn]) => `<i style="left:${x}vw;top:${y}vh;width:${w}vh;height:0.2vh;background:rgba(150,170,180,.35);rotate:${turn}deg"></i>`).join('');
const document = (html) => `<!doctype html><meta charset="utf-8"><style>
html{height:100%}body{margin:0;height:100%;overflow:hidden;background:radial-gradient(circle at 80% 20%,#24404c,transparent 45%),linear-gradient(35deg,#091621,#1d2c36);font:600 2vh Bahnschrift,"Segoe UI",sans-serif}
i{position:absolute;font-style:normal}.t{color:#e8f1f4;white-space:nowrap;line-height:1;transform:translateY(-50%);letter-spacing:.05em}
#p{position:absolute;inset:0;transform:perspective(250vh) rotateY(-3deg)}</style><body>${LINES}<div id="p">${html}</div>
<script>for (const e of document.querySelectorAll('[style*="--wide"]')) { const want = parseFloat(e.style.getPropertyValue('--wide')) * innerHeight / 100; e.style.letterSpacing = 0; e.style.transformOrigin = '0 50%'; e.style.transform = 'translateY(-50%) scaleX(' + want / e.offsetWidth + ')'; }</script></body>`;

const names = (html) => [...html.matchAll(/<i class="t"[^>]*>([^<]*)</g)].map((m) => m[1]);
const plain = (t) => t.toUpperCase().replace(/[^A-Z0-9]/g, '');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function save() {
  for (const [w, h, scale] of [[1280, 720, 1], [1920, 1080, 1], [2560, 1072, 1], [1920, 1080, 2]]) for (const p of PAGES) {
    const win = new BrowserWindow({ width: w, height: h, useContentSize: true, enableLargerThanScreen: true, show: false, frame: false, webPreferences: { offscreen: { deviceScaleFactor: scale } } });
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(document(p.html))}`);
    await wait(400);
    const picture = await win.webContents.capturePage();
    fs.writeFileSync(path.join(PICTURES, `${p.name.replace(' ', '-')}-${w * scale}x${h * scale}.png`), picture.toPNG());
    win.destroy();
  }
}

/** Is the game, or another program made with Electron, open? */
function busy() {
  const ask = (program, args) => execFileSync(program, args, { encoding: 'utf8', windowsHide: true, timeout: 15000 });
  if (/starcitizen/i.test(ask('tasklist', ['/FI', 'IMAGENAME eq StarCitizen.exe', '/NH']))) return 'The game is running. Close it first.';
  const list = ask('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Get-CimInstance Win32_Process -Filter "Name='${PROGRAM}.exe'" | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId)" }`]);
  const others = list.split('\n').map((l) => l.trim().split(' ').map(Number)).filter((ids) => ids.length === 2 && !ids.includes(process.pid));
  return others.length ? 'Another program made with Electron is open, maybe the helper itself. Close it first.' : '';
}
const PROGRAM = path.basename(process.execPath, '.exe');
const spawnReader = () => spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, '..', '..', 'src', 'hover', 'reader.ps1'), '-AutoOff', '-ProcessName', PROGRAM], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });

async function live() {
  const why = busy();
  if (why) { console.log(why); return 1; }
  const pages = createPages({ tracks: TRACKS, missions: new Map(JOBS.map((j) => [j.uuid, j])) });
  hover = createHover({ auto: false, onRead: () => {}, spawnReader });
  hover.start();
  for (const end = Date.now() + 15000; hover.status().state !== 'watching'; await wait(50)) if (Date.now() > end) { console.log('the reader did not start'); return 1; }
  const said = await hover.readPage().then(() => 'a page', (err) => err.message);
  let wrong = said === "The game isn't open." ? 0 : 1;
  console.log(`without a window: ${wrong ? 'WRONG, ' : ''}${said === 'a page' ? 'a page was read' : said}`);
  let win = null;
  for (const d of screen.getAllDisplays()) {
    const full = screen.dipToScreenRect(null, d.bounds);
    console.log(`screen ${full.width}x${full.height} at ${d.scaleFactor * 100}%`);
    win?.destroy();
    win = new BrowserWindow({ ...d.bounds, show: false, frame: false, focusable: false, resizable: false, alwaysOnTop: true, skipTaskbar: true, enableLargerThanScreen: true, backgroundColor: '#091621' });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setIgnoreMouseEvents(true);
    let paid = 0;
    for (const p of PAGES) {
      await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(document(p.html))}`);
      win.showInactive();
      win.setBounds(d.bounds);
      await wait(250);
      const seen = await hover.readPage();
      const read = pages.read(seen);
      const texts = new Set(seen.lines.flatMap((l) => [plain(l.text)]));
      const drawn = names(p.html);
      const found = drawn.filter((t) => texts.has(plain(t))).length;
      const here = [[seen.screen.x, full.x], [seen.screen.y, full.y], [seen.screen.w, full.width], [seen.screen.h, full.height]].every(([a, b]) => Math.abs(a - b) < 5); // at 150% Electron is off by a pixel or two
      const faults = [
        !here && 'another screen was read', read.page !== p.page && `taken for ${read.page}`, !same(sorted(read.ranks.map((r) => `${r.id} ${r.min}`)), sorted(p.ranks)) && `ranks ${JSON.stringify(read.ranks.map((r) => `${r.id} ${r.min}`))}`,
        !same(sorted(read.jobs), sorted(p.jobs)) && `jobs ${JSON.stringify(read.jobs)}`, read.money !== p.money && read.money != null && `money ${read.money}`,
      ].filter(Boolean);
      if (faults.length) wrong++;
      if (read.money === p.money) paid++;
      console.log(`  ${p.name}: ${faults.length ? `WRONG, ${here ? faults.join(', ') : faults[0] /* what stands there is nobody's business */}` : `all right (${p.ranks.length} ranks, ${p.jobs.length} jobs, ${read.money == null ? 'the money was not read' : 'the money'})`}, ${found} of ${drawn.length} texts letter by letter, ${seen.ms} ms`);
    }
    if (!paid && full.height > 2000) { wrong++; console.log('  WRONG, the money was read on none of the pages'); }
  }
  win.minimize();
  await wait(400);
  const small = await hover.readPage().then(() => 'a page was read', (err) => err.message);
  const ok = small.startsWith('The game is minimized.');
  if (!ok) wrong++;
  console.log(`minimized: ${ok ? '' : 'WRONG, '}${small}`);
  console.log(`took the focus: ${BrowserWindow.getFocusedWindow() ? 'yes' : 'no'}`);
  return wrong ? 1 : 0;
}

app.on('window-all-closed', () => {}); // the next page may still come
app.whenReady().then(async () => finish(PICTURES ? (await save(), 0) : await live()));
