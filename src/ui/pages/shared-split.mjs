// The way to "Split the money" from other pages, and what stands there in several places. See api/split.js.
import { num } from '../parts/index.mjs';

export const SPLIT = ['progress', { tab: 'split' }];
/** Takes a sum along that a page knows to have come in. Who came along and what they paid stays as it was typed. */
export const splitThis = async (view, came) => { const { people, holder, cut } = await view.call('split'); await view.call('splitPut', { came, people, holder, cut }); view.go(SPLIT); };
/** "Kai, Rhea and 2 more" */
export const crowd = (people) => (people.length > 3 ? `${people.slice(0, 2).map((p) => p.name).join(', ')} and ${num(people.length - 2)} more` : people.map((p) => p.name).join(', '));
