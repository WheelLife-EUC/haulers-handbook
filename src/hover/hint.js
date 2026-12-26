'use strict';
const PRESSES = 3; // whoever has used the key that often knows it
const CARDS = 30; // and whoever has read of it that often doesn't want it

/** Whether a card that comes up by itself still says which key shows more. What it counts goes past the window, which draws its page anew with every setting. */
module.exports = ({ settings }) => {
  const count = (name) => settings.set({ [name]: settings.get()[name] + 1 });
  const over = () => { const { scanPressed, scanTold } = settings.get(); return scanPressed >= PRESSES || scanTold >= CARDS; };
  let named = false; // on the card that came last
  return {
    hover: {
      /** `again`: that card is still up and only gets its slower facts. */
      nameKey(again) {
        if (!again) named = !over();
        return named;
      },
      /** A card on which the key can be read is up. Many have nothing more to show, and those don't count. */
      namedKey() { count('scanTold'); },
      usedKey() { if (!over()) count('scanPressed'); },
    },
  };
};
