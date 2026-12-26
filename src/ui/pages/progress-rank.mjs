// Progress, One ladder: how one gets to the next rank with one company. The list of Ranks stands beside it.
import { drawRanks, findRanks, loadRanks, whom } from './shared-progress-1.mjs';

export const title = (d) => (d.t ? `How do I get to the next rank with ${whom(d.t)}?` : 'That company is no longer in the data');
export const lists = ['ranks', 'jobs'];
export const load = loadRanks; export const find = findRanks;
export const draw = (view, d) => drawRanks(view, d, { one: true });
