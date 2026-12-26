// Which guide explains it? The one that was read last goes on where it was left, somebody new begins with the New Player Guide. The others stand by what they are about, the best one to begin with first and with a picture.
import { answer, block, card, h, link, main, note, num, pick, picture, rows, tag } from '../parts/index.mjs';
import { GUIDES, leadOf, near } from './shared-help.mjs';

const [FIRST] = leadOf('Getting started'); const WIKI = 'https://starcitizen.tools/';
/** What the others are about, as a drawing. */
const LOOKS = {
  'Guide:Controls': 'key', 'Console commands': 'note', 'Sightseeing and Travel Guide': 'planet', 'Guide:Quantum travel mechanics': 'quantum', Refueling: 'fuel', 'Guide:Mining': 'rock', Refining: 'refinery', 'Refinery Deck': 'station', 'Guide:Salvaging': 'wreck', Blueprint: 'fabricator', Reputation: 'badge', CrimeStat: 'warrant',
  'Guide:Executive Hangars': 'ship', 'Align & Mine': 'satellite', Wikelo: 'relic', 'Onyx Facility (ASD)': 'lab', 'Operation Rock Breaker': 'belt', 'Tactical Strike Group': 'missile', Racing: 'thruster', Contract: 'job', Interdiction: 'jump', Medical: 'pen', 'Klescher Rehabilitation Facility (Aberdeen)': 'prison', Kopion: 'creature', Valakkar: 'creature', 'Caves and caverns': 'cavehole', 'Player organizations': 'ladder',
  'Guide:Troubleshooting Game Performance': 'cooler', 'Guide:Troubleshooting Hangar and Ship Issues': 'ship', 'Guide:Troubleshooting Launcher and Login Issues': 'keycard', 'Guide:Troubleshooting UEC and REC issues': 'wallet',
};
const at = (g, more = {}) => ['help', { tab: 'guide', id: g.title, ...more }];

export const title = 'Guides';
export async function load(view) {
  const [all, last, sources] = await Promise.all([view.call('guides'), view.call('reading'), view.call('sources')]);
  const groups = [...new Set(all.map((g) => g.group))]; const open = [view.params.group, near.group, all.find((g) => g.title === last?.title)?.group].find((name) => groups.includes(name)) ?? groups[0]; const these = all.filter((g) => g.group === open); const lead = these.find((g) => g.title === leadOf(open)[0]) ?? these[0];
  return { all, last, first: all.find((g) => g.title === FIRST) ?? all[0], open, lead, others: these.filter((g) => g !== lead), down: sources.some((s) => s.host === 'wiki' && s.error), groups: groups.map((name) => ({ name, count: all.filter((g) => g.group === name).length })) };
}
export const live = () => true;

export function draw(view, d) {
  const { last, first, open, lead } = d; const show = (group) => view.set({ group }); const same = lead.title === (last ?? first).title; // the guide of the large line has its card here: nothing about it is said twice
  const marks = (g) => [g.state && tag(g.state), d.down && tag(g.saved ? 'saved' : 'not saved', { tone: g.saved ? 'good' : null })].filter(Boolean);
  return {
    scene: 'city-snow', about: GUIDES,
    head: [() => answer(last ? { words: `Read on in ${/^(?:Guide|The) /.test(last.name) ? '' : 'the '}${last.name}`, rest: [last.heading && `You were at "${last.heading}".`, last.saved && 'It is saved, so it opens without the wiki.'].filter(Boolean).join(' ') }
      : { words: `Start with the ${first.name}`, rest: !same && first.brief })],
    left: [
      () => main({ words: last ? 'Read on' : 'Open it', sign: 'book', go: last ? at(last, { on: 1 }) : at(first) }),
      () => !last && !view.guided && open === first.group && [h('p', 'Guide me explains the first steps shorter and with your own place.'), link({ words: 'Turn on Guide me', sign: 'helmet', go: () => view.guide(true) })],
      () => (view.form === 'narrow' ? pick({ about: 'What about', key: 'group', value: open, rows: d.groups.map((g) => ({ value: g.name, words: g.name, count: g.count })), onpick: show }) : block({ title: 'All guides', parts: rows({ about: 'What about', key: 'group', look: 'one', open, first: Infinity, rows: d.groups.map((g) => ({ id: g.name, name: g.name, number: num(g.count), go: () => show(g.name) })) }) })),
    ],
    cards: [
      () => card({ key: 'lead', size: view.form === 'tall' ? 's' : null, title: lead.name, tag: marks(lead), line: lead.brief, go: at(lead), link: !same && { words: 'Read it', sign: 'book', go: at(lead) }, side: picture({ name: leadOf(open)[1] ?? 'home' }) }),
      () => d.others.length > 0 && card({ key: 'others', parts: rows({ about: open, key: 'guides', look: 'tall', first: d.others.length > 7 ? 4 : Infinity, rows: d.others.map((g) => ({ id: g.title, name: g.name, line: g.brief, marks: marks(g), picture: LOOKS[g.title] ?? 'page', go: at(g) })) }) }),
      () => note({ sign: 'book', words: `${num(d.all.length)} pages from the Star Citizen Wiki.`, line: 'A page is saved once you open it.', buttons: [link({ words: 'Search the wiki in your browser', out: true, go: WIKI })] }),
    ],
  };
}

export const find = (text, view, data) => { const words = text.toLowerCase().split(/\s+/).filter(Boolean); const hits = data.all.filter((g) => words.every((w) => `${g.name} ${g.about}`.toLowerCase().includes(w))); return { rows: hits.map((g) => ({ name: g.name, sign: 'book', line: g.brief, address: at(g) })), none: 'No guide is called that.' }; };
