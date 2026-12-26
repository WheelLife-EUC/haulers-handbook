// Reads text aloud with the voices Windows has. Voices that work over the internet are never used, so no text leaves this computer.
const PATIENCE = 5000; // for the first voice to turn up
const synth = globalThis.speechSynthesis;
let turn = 0;
let reading = false; // this window, that is
let kept = null; // a text that nobody holds on to can be thrown away while it is read, and then never says that it ended
let listed = !synth;

/** Windows hands out its voices a moment after the first question. Where it has none, an answer may never come. */
const list = new Promise((resolve) => {
  if (!synth) return resolve();
  const known = () => { clearTimeout(waiting); listed = true; resolve(); };
  const waiting = setTimeout(known, PATIENCE);
  const look = () => { if (synth.getVoices().length) known(); };
  synth.addEventListener('voiceschanged', look);
  look();
});

/** An English voice on this computer, first of all the one the player chose in Windows. */
function voice() {
  const fit = (synth?.getVoices() ?? []).filter((v) => v.localService && /^en\b/i.test(v.lang));
  return fit.find((v) => v.default) ?? fit[0] ?? null;
}

/** The Windows voices say "Lorvaly", and "N, Y, X", so these are spelled the way they sound. */
const SOUNDS = { Lorville: 'Lorvill', Nyx: 'Nix' };
/** As a sentence of its own. */
const sentence = (text) => String(text ?? '').trim().replace(/[^.!?:,;]$/, '$&.').replace(/Lorville|Nyx/g, (name) => SOUNDS[name]);

/** False once it is known that there is no English voice. */
export const canSpeak = () => !!synth && (!listed || !!voice());

/** Stops what this window reads. The strip over the game goes on: it may have just begun with the next step. */
export function quiet() {
  turn++;
  if (reading) synth.cancel();
  reading = false;
}

/**
 * Reads a text, or a list of texts as one sentence after the other. A new text stops the old one, in every window of the helper.
 * Gives true when it was read to the end, false when it was stopped or could not be read.
 */
export async function speak(text, { volume = 1 } = {}) {
  const mine = ++turn;
  synth?.cancel();
  const words = [text].flat().map(sentence).filter(Boolean).join(' ');
  await list;
  const by = voice();
  if (!words || !by || mine !== turn) return false;
  const u = new SpeechSynthesisUtterance(words);
  Object.assign(u, { voice: by, lang: by.lang, rate: 1, volume });
  kept = u;
  reading = true;
  return new Promise((resolve) => {
    const end = (whole) => { if (kept === u) { kept = null; reading = false; } resolve(whole); };
    u.onend = () => end(true);
    u.onerror = () => end(false);
    synth.speak(u);
  });
}
