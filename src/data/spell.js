'use strict';
// The game writes "Area18", the lists "Area 18". On screen every place has the name the lists give it.
const { alsoCalled } = require('./text');
const { short } = require('./worth');

const WORD = /[\p{L}\p{N}]+/gu;
const BETWEEN = /^[\s\-&'’#(]*$/u; // what may stand between two words of one name. After a comma another thing begins
const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); // letters and digits only
const LEAST = 4; // letters. Anything shorter may be a word or the code of something else

/** Makes the function that writes every known place in a text the way the list of places does, stations also by their short name: "ARC L1" is ARC-L1. */
function createSpell(places = []) {
  const names = new Map();
  for (const { name } of places) for (const said of name ? [name, short(name)] : []) if (plain(said).length >= LEAST && !names.has(plain(said))) names.set(plain(said), said);
  for (const name of new Set(names.values())) for (const said of alsoCalled(name)) if (!names.has(plain(said))) names.set(plain(said), name);
  const most = Math.max(0, ...[...names.values()].flatMap((name) => [name, ...alsoCalled(name)]).map((name) => name.match(WORD).length));
  return (text) => {
    const from = String(text ?? '');
    const words = [...from.matchAll(WORD)].map((w) => ({ at: w.index, end: w.index + w[0].length }));
    let [out, done] = ['', 0];
    for (let i = 0; i < words.length; i++) {
      let [run, hit] = ['', null]; // the longest name that begins here
      for (let j = i; j < Math.min(i + most, words.length) && (j === i || BETWEEN.test(from.slice(words[j - 1].end, words[j].at))); j++) {
        run += from.slice(words[j].at, words[j].end).toLowerCase();
        if (names.has(run)) hit = { name: names.get(run), last: j };
      }
      if (!hit) continue;
      const [{ at }, { end }] = [words[i], words[hit.last]];
      if ((hit.last === i || /^[\p{L}\p{N}]+$/u.test(hit.name)) && !/\p{Lu}/u.test(from.slice(at, end))) continue; // in small letters it may be an ordinary word: "an orison", "a launch pad"
      const [closing] = /[^\p{L}\p{N}]*$/u.exec(hit.name); // the bracket of "Pyro Gateway (Stanton)"
      out += from.slice(done, at) + hit.name;
      done = from.startsWith(closing, end) ? end + closing.length : end;
      i = hit.last;
    }
    return out + from.slice(done);
  };
}

module.exports = { createSpell };
