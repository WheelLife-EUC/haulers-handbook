import * as slim from './slim.mjs';
import * as price from './price.mjs';
import * as drawing from './drawing.mjs';

/** What the panel over the game can look like. Each has a draw(root, card, { hint }) and a stylesheet of the same name. */
export const LOOKS = { slim, price, drawing };
