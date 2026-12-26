'use strict';
// Goes through every page of the window in every size that counts, in one hidden window with the real service on saved data, and says what is wrong: text cut off, on top of other text, too small or too pale, presses too low, a page wider than its window,
// the answer or the main button out of the first view, too many words, a part that broke. Nothing is fetched, no game is needed, no window is seen.
//   npx electron test/electron/pages.cjs "--data=<a data folder, it is never changed>" [--sizes=1292x1398,1292x1398@125,1420x940,900x620,1920x1040,2560x1400] [--only=jobs,help] [--pictures=<folder>] [--quick]
//   and the words of ui/stage.cjs: [--who=new] [--game=playing] [--lists=down] [--guided] [--settings={"look":"price"}]        --quick leaves out the colors
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { home, hidden, resize, serve, run, settled, shoot, pale } = require('../ui/measure.cjs');
const { PLACES } = require('../addresses.cjs');

const option = (name) => process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
const SIZES = (option('sizes') || '1292x1398,1292x1398@125,1420x940,900x620,1920x1040,2560x1400').split(',').map((text) => { const [, w, h, letters = '100'] = /^(\d+)x(\d+)(?:@(\d+))?$/.exec(text); return { text, w: +w, h: +h, letters: letters / 100 }; });
const only = option('only')?.split(','); const pictures = option('pictures'); const dir = home(); const began = Date.now();
const MOST = { two: 250, one: 200 }; // as in frame/page.mjs

/** What check.mjs does not look at, because it is a matter of the whole page. */
const whole = (most) => `(() => { const says = []; const page = document.querySelector('main.page'); const at = (css) => [...document.querySelectorAll('main.page ' + css)].find((el) => el.checkVisibility()); const low = (el) => Math.round(el.getBoundingClientRect().bottom - innerHeight);
  const big = at('h1'); if (big && low(big) > 0) says.push('the large line ends ' + low(big) + ' px below the window'); const main = at('.main'); if (main && low(main) > 0) says.push('the main button ends ' + low(main) + ' px below the window');
  const later = '.list li:nth-child(n + 5), tbody tr:nth-child(n + 5), :is(.bars, .ranges) li:nth-child(n + 7), .unseen, [hidden], .hint, .toasts, svg' + (getComputedStyle(document.documentElement).getPropertyValue('--form').trim() === 'narrow' ? ', .entry:not([aria-current]) > span' : ''); /* in one column the menu shows signs, and its words are only heard */ let n = 0; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (walk.nextNode()) { const el = walk.currentNode.parentElement; if (!el.closest(later) && el.checkVisibility()) n += walk.currentNode.data.split(/\\s+/).filter((w) => /[\\p{L}\\p{N}]/u.test(w)).length; }
  const most = ${JSON.stringify(most)}[getComputedStyle(document.documentElement).getPropertyValue('--form').trim() === 'narrow' ? 'one' : 'two']; if (n > most) says.push(n + ' words, more than ' + most);
  for (const p of document.querySelectorAll('main.page p, main.page li > span')) { if (!p.checkVisibility() || p.children.length > 3) continue; const text = p.textContent.trim(); if (text.length < 80) continue; const range = document.createRange(); range.selectNodeContents(p); const lines = new Set([...range.getClientRects()].map((b) => Math.round(b.top / 6))).size; if (text.length / lines > 82) says.push('lines of ' + Math.round(text.length / lines) + ' letters: "' + text.slice(0, 40) + '"'); }
  return { says, words: n, title: document.querySelector('h1')?.textContent ?? null }; })()`;

app.whenReady().then(async () => {
  const { service } = await require('../ui/stage.cjs').stage({ data: path.resolve(option('data')), dir: path.join(dir, 'data'), who: option('who'), game: option('game'), lists: option('lists'), guided: option('guided') === undefined ? undefined : option('guided') !== 'off', settings: JSON.parse(option('settings') || '{}') });
  const broke = []; const win = hidden({ width: SIZES[0].w, height: SIZES[0].h, live: true, broke }); await serve(win, service);
  await win.loadFile(path.join(__dirname, '../ui/real.html'), { query: { clock: String(require('../ui/stage.cjs').SAMPLE) } }); await settled(win);
  const found = new Map(); const slow = []; let count = 0; let last = null;
  const add = (page, size, what) => { const key = `${page.name}|${what.replace(/\d[\d,.]*/g, '#')}`; const got = found.get(key) ?? { page: page.name, what, sizes: [] }; got.sizes.push(size.text); found.set(key, got); };
  for (const size of SIZES) {
    resize(win, size.w, size.h); win.webContents.setZoomFactor(size.letters); await settled(win, 200);
    for (const page of PLACES.filter((p) => !only || only.some((o) => p.page.startsWith(o)))) {
      broke.length = 0; const t = Date.now(); if (JSON.stringify(last) === JSON.stringify(page.address)) await run(win, "open_at(['settings', {}])"); last = page.address;
      const never = await run(win, `open_at(${JSON.stringify(page.address)})`); const ms = Date.now() - t; if (never) { add(page, size, never); continue; } if (only) await win.webContents.capturePage(); await settled(win, 120); count++; // a hidden window gives no frame by itself, and what measures its own room waits for one
      const { says, words, title } = await run(win, whole(MOST)); if (ms > 1500) slow.push(`${page.name} ${ms} ms`);
      for (const what of [...broke, ...await run(win, 'window.check.wrong()'), ...says, ...(option('quick') === undefined ? await pale(win, size.letters) : [])]) add(page, size, what);
      if (pictures) { const image = await shoot(win); fs.mkdirSync(path.join(pictures, size.text), { recursive: true }); fs.writeFileSync(path.join(pictures, size.text, `${page.name.replace(/[^\w-]+/g, '-')}.png`), image.toPNG()); }
      if (option('list') !== undefined) console.log(`${size.text} ${page.name}: ${words} words, ${ms} ms, "${title}"`);
    }
  }
  const all = [...found.values()].sort((a, b) => b.sizes.length - a.sizes.length || a.page.localeCompare(b.page));
  for (const { page, what, sizes } of all) console.log(`${page} | ${sizes.length === SIZES.length ? 'every size' : sizes.join(' ')} | ${what}`);
  console.log(`${count} pages looked at in ${SIZES.length} sizes, ${all.length ? `${all.length} remarks` : 'nothing wrong'}, in ${Math.round((Date.now() - began) / 1000)} seconds.${slow.length ? ` Slow: ${slow.slice(0, 6).join(', ')}` : ''}`);
  app.exit(all.length ? 1 : 0);
}).catch((err) => { console.log(err); app.exit(2); });
