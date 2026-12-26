'use strict';
const HOLDS = { Control: 1, Alt: 2, Shift: 4 };
const NAMED = {
  Backspace: 8, Tab: 9, Enter: 13, Space: 32, PageUp: 33, PageDown: 34, End: 35, Home: 36, Left: 37, Up: 38, Right: 39, Down: 40, PrintScreen: 44, Insert: 45, Delete: 46,
  nummult: 106, numadd: 107, numsub: 109, numdec: 110, numdiv: 111, ';': 186, '=': 187, ',': 188, '-': 189, '.': 190, '/': 191, '`': 192, '[': 219, '\\': 220, ']': 221, "'": 222,
};
const SAME = 300; // the two ways hear one press at most this far apart

/** A combination as Electron writes it, as Windows numbers it: what is held (1 Ctrl, 2 Alt, 4 Shift) and the key. Null if there is no such key. */
function codeOf(combo) {
  const parts = String(combo ?? '').split(/\+(?=.)/);
  const last = parts.pop();
  if (!parts.every((p) => HOLDS[p])) return null;
  const [, f] = /^F([1-9]|1\d|2[0-4])$/.exec(last) ?? [];
  const [, num] = /^num(\d)$/.exec(last) ?? [];
  const key = /^[A-Z0-9]$/.test(last) ? last.charCodeAt(0) : f ? 111 + Number(f) : num ? 96 + Number(num) : Object.hasOwn(NAMED, last) ? NAMED[last] : null;
  return key && { held: parts.reduce((all, p) => all | HOLDS[p], 0), key };
}

/** A game can keep Windows from handing out keys while it is in front, so the reader looks out for them there too. This tells whether what one of the two heard is a press that the other has not told already. */
function createEars({ now = Date.now } = {}) {
  const last = {};
  return (name, way) => {
    const before = last[name];
    last[name] = { way, at: now() };
    return !(before && before.way !== way && last[name].at - before.at < SAME);
  };
}

module.exports = { codeOf, createEars };
