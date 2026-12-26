// The new window with the real service behind it: shot.sh real <out.png> 1292 1398 --data=<copy> "--go=sell?tab=worth".
import * as check from './check.mjs';

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const main = () => document.querySelector('main'); const busy = () => !main() || /One moment/.test(main().querySelector('h1')?.textContent ?? '');
const started = Promise.all([import('../../src/ui/frame/nav.mjs'), import('../../src/ui/frame/app.mjs')]).then(([nav]) => { window.nav = nav; return nav; }); // the start asks the service first
/** Opens an address and waits until its page stands there, or says that it never came. */
async function open(to) {
  const nav = await started; for (let i = 0; i < 600 && (!nav.here() || busy()); i++) await wait(30);
  const was = main(); nav.go(to);
  for (let i = 0; i < 400 && (main() === was || busy()); i++) await wait(30);
  return main() === was ? `${to[0]} never came` : '';
}
Object.assign(window, { check, open_at: open });
