'use strict';
const AGAIN_MS = 4 * 3600000; // somebody who leaves the helper open for days gets news too

/**
 * New versions of the helper itself. They load by themselves, and are put in when the helper closes, never while somebody plays.
 * `updater` is the one of electron-updater, null where the helper runs from its folder and has none. It checks that what came is what the page of the project says.
 */
function createUpdates({ updater = null, version, onChange = () => {} }) {
  let state = updater ? 'none' : 'off';
  let next = null; // the version that is coming, or has come
  let done = false;
  const now = () => ({ version, state, next });
  const to = (is, v = next) => { if (is === state && v === next) return; [state, next] = [is, v]; onChange(now()); };
  if (updater) {
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = false; // finish() does it, because the helper ends itself before that would come
    updater.allowDowngrade = false;
    updater.on('update-available', (info) => to('loading', info.version));
    updater.on('update-not-available', () => { if (state !== 'ready') to('none', null); });
    updater.on('update-downloaded', (info) => to('ready', info.version));
    updater.on('error', () => { if (state !== 'ready') to('failed'); }); // no internet, mostly. The next look comes by itself
  }
  /** Is there something new? What has already come stays. */
  async function check() {
    if (!updater || state === 'loading' || state === 'ready') return now();
    try { await updater.checkForUpdates(); } catch { to('failed'); }
    return now();
  }
  let timer = null;
  return {
    now, check,
    start() { if (!updater || timer) return; check(); timer = setInterval(check, AGAIN_MS); timer.unref?.(); },
    /** The player wants it at once: the helper closes, and the new one opens. */
    install() { if (state !== 'ready' || done) return false; done = true; updater.quitAndInstall(true, true); return true; },
    /** The helper is closing. What has come is put in quietly, and nothing opens. */
    finish() { if (state !== 'ready' || done) return false; done = true; updater.quitAndInstall(true, false); return true; },
  };
}

module.exports = { createUpdates };
