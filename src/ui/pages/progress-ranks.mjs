// Progress, Ranks: which rank can be had next, and with whom. All companies at the left, the closest one opened at the right.
import { drawRanks, findRanks, loadRanks } from './shared-progress-1.mjs';

export const title = 'Which rank can I get next, and with whom?';
export const lists = ['ranks', 'jobs'];
export const load = loadRanks; export const find = findRanks;
export const draw = (view, d) => drawRanks(view, d);
