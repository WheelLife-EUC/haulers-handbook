'use strict';
// A folder in the temp folder for one hidden page or picture. Its name says whose it is, because nobody can always tidy up behind himself: a run that is stopped can't, and Windows holds the folder of a window for a moment longer than the window lives.
// So whoever comes next takes away what belongs to nobody any more.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const START = 'ui-shot-'; const MOST = 30; // folders one start takes away, 13 ms each, so that nobody waits long for it
const runs = (pid) => { try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; } }; // only asks, sends nothing
let swept = false;
function sweep(temp) {
  if (swept) return; swept = true; let left = MOST;
  for (const name of fs.readdirSync(temp)) {
    const pid = Number(/^ui-shot-(\d+)-/.exec(name)?.[1]);
    if (pid && !runs(pid) && left-- > 0) try { fs.rmSync(path.join(temp, name), { recursive: true, force: true }); } catch { /* somebody else is at it, or still in it */ }
  }
}
module.exports = () => { const temp = os.tmpdir(); sweep(temp); return fs.mkdtempSync(path.join(temp, `${START}${process.pid}-`)); };

// --- Not too many at once ---
// Every process that plays the service holds the lists of the game and what is made from them, half a gigabyte and more. So at most twelve do at a time, over all test runs and hidden windows on this PC, and whoever comes later waits.
const SEATS = 12; const LONGEST = 120000; // nobody waits longer: whoever holds a seat may be waiting for this one
let seat = null;
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/** Takes a seat, once in each process, and gives it back when the process ends. A seat of somebody who is gone is free. */
module.exports.sit = () => {
  if (seat || process.versions.electron) return; const began = Date.now(); // pictures have seats of their own, in shot.sh
  for (;;) {
    for (let n = 1; n <= SEATS; n++) {
      const file = path.join(os.tmpdir(), `ui-stage-${n}`);
      try { fs.writeFileSync(file, String(process.pid), { flag: 'wx' }); seat = file; process.on('exit', () => { try { fs.unlinkSync(file); } catch { /* gone */ } }); return; } catch { /* taken */ }
      try { const [pid, age] = [Number(fs.readFileSync(file, 'utf8')), Date.now() - fs.statSync(file).mtimeMs]; if (pid ? !runs(pid) : age > 5000) fs.unlinkSync(file); } catch { /* just given back */ }
    }
    if (Date.now() - began > LONGEST) { seat = 'none'; return; }
    sleep(100 + Math.random() * 200);
  }
};
