'use strict';
// electron shot.cjs <page.html[#name]> <out.png> <width> <height> [--letters=125] [--press=<css>] [--hover=<css>] [--focus=<css>] [--scroll=600] [--cut=x,y,w,h] [--plain] [--js=<file>]
//   and for real.html, the real service without internet and without the game: --data=<a data folder, it is never changed> [--go=sell?tab=worth&id=…]
//   [--game=playing] [--who=new] [--lists=down] [--guided] [--settings={"letters":1.25}], the words of stage.cjs.
// Takes the picture of a page without showing a window, true to size even where the screen is smaller, and tells what is wrong with it: text too small,
// too pale or cut off, presses too low, a page wider than its window. See check.mjs. Width and height are those of the window, --letters is the letter size.
const { app, nativeImage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { home: room, hidden, serve, run: ask, settled, shoot, pale, wait } = require('./measure.cjs');

const words = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const option = (name) => process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
const [page, out, w = '1292', h = '1398'] = words;
const [file, hash] = page.split('#');
const letters = Number(option('letters') ?? 100) / 100; const live = !!option('data');
const home = room(); const end = (code) => { app.exit(code); };

app.whenReady().then(async () => {
  const broke = []; // a page that throws is wrong, however good it looks
  const win = hidden({ width: +w, height: +h, live, broke, says: (text) => console.log(text) }); const run = (js) => ask(win, js); const settle = () => settled(win);
  // the real service on the stage of stage.cjs: nothing is fetched, the game is played, and what the page writes goes into a folder that is thrown away
  if (live) await serve(win, (await require('./stage.cjs').stage({ data: path.resolve(option('data')), dir: path.join(home, 'data'), who: option('who'), game: option('game'), lists: option('lists'), guided: option('guided') === undefined ? undefined : option('guided') !== 'off', settings: JSON.parse(option('settings') || '{}') })).service);
  await win.loadFile(path.resolve(file), { ...(hash && { hash }), ...(live && { query: { clock: String(require('./stage.cjs').SAMPLE) } }) });
  win.webContents.setZoomFactor(letters);
  await settle();
  if (live) {
    const [screen, rest] = (option('go') ?? 'home').split('?');
    const says = await run(`open_at([${JSON.stringify(screen)}, ${JSON.stringify(Object.fromEntries(new URLSearchParams(rest)))}])`); if (says) console.log(says); await settle();
  }
  // "=Forget the passphrase" is what can be pressed under this name, anything else a selector
  const to = (css, what) => run(`(() => { const css = ${JSON.stringify(css)}; const el = css[0] === '=' ? [...document.querySelectorAll('a, button, input, summary, [role=switch], [role=radio]')].filter((x) => x.checkVisibility()).find((x) => (x.getAttribute('aria-label') ?? '').includes(css.slice(1)) || x.textContent.includes(css.slice(1))) : document.querySelector(css); if (!el) return 'nothing fits ' + css; ${what} return ''; })()`).then((says) => says && console.log(says));
  if (option('scroll')) await run(`(document.querySelector('.under') ?? document.scrollingElement).scrollTop = ${Number(option('scroll'))}`);
  if (option('focus')) { win.webContents.focus(); await to(option('focus'), 'el.focus({ focusVisible: true });'); }
  if (option('press')) for (const css of option('press').split(' >> ')) { await to(css, 'el.click();'); await wait(200); }
  if (option('hover')) {
    const at = await run(`(() => { const b = document.querySelector(${JSON.stringify(option('hover'))})?.getBoundingClientRect(); return b && [Math.round((b.left + b.width / 2) * ${letters}), Math.round((b.top + b.height / 2) * ${letters})]; })()`);
    if (at) { win.webContents.sendInputEvent({ type: 'mouseMove', x: at[0], y: at[1] }); await wait(500); }
  }
  if (option('js')) console.log(await run(fs.readFileSync(path.resolve(option('js')), 'utf8')));
  await settle();
  const size = await run('[innerWidth, innerHeight, document.documentElement.scrollWidth, document.documentElement.scrollHeight, getComputedStyle(document.documentElement).getPropertyValue("--form")]');
  console.log(`window ${size[0]} x ${size[1]}, page ${size[2]} x ${size[3]}, form ${size[4]}`);
  const image = await shoot(win); if (!image) { console.log('no picture'); return end(1); }
  if (option('plain') === undefined) {
    const faint = await pale(win, letters); const says = await run('window.check?.facts() ?? ""'); if (says) console.log(says);
    const wrong = [...broke, ...await run('window.check?.wrong() ?? []'), ...faint]; console.log(wrong.length ? `WRONG\n  ${wrong.join('\n  ')}` : 'nothing wrong');
  }
  const cut = option('cut')?.split(',').map(Number);
  const scale = image.getSize().width / win.getContentSize()[0];
  const picture = cut ? nativeImage.createFromBuffer(image.toPNG()).crop({ x: Math.round(cut[0] * scale), y: Math.round(cut[1] * scale), width: Math.round(cut[2] * scale), height: Math.round(cut[3] * scale) }) : image;
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, picture.toPNG());
  console.log('saved', out);
  end(0);
}).catch((err) => { console.log(err); end(1); });
setTimeout(() => { console.log('gave up after 50 seconds'); end(1); }, 50000);
