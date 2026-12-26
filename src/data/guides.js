'use strict';
const { getText } = require('./http');
const { readPage } = require('./wikipage');
const HOST = 'https://starcitizen.tools';
const CREDIT = 'Text from the Star Citizen Wiki (starcitizen.tools), shortened by the helper: pictures and some sections are left out. Shared under CC BY-SA 4.0.';
const LICENCE = { name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' };

// Group, page, what it is about, and the name to show where the page's own title says little.
const PAGES = [
  ['Getting started', 'Update:Star Citizen Alpha 5.0.0', 'The official patch notes. Long, so use the list at the top of the page.', "What's new in 5.0"],
  ['Getting started', 'Guide:New Player Guide', 'Menus, spawning a ship, taking off, ship combat basics. Parts are unfinished.'],
  ['Getting started', 'Guide:Controls', 'Keys on foot and in a ship, flight terms and input devices. The newest keys are under Keys and law.'],
  ['Getting started', 'Console commands', 'What to type to see frame rate, server info and more.'],
  ['Getting started', 'Sightseeing and Travel Guide', 'What to pack, and places worth the trip.'],
  ['Travel', 'Guide:Quantum Travel', 'Planning a route, spooling, jumping.'],
  ['Travel', 'Guide:Quantum travel mechanics', 'How jumps work underneath. The formulas and long tables are only on the wiki.'],
  ['Travel', 'Refueling', 'Refueling from another ship, on both ends.'],
  ['Making money', 'Guide:Mining', 'Scanning, breaking and collecting. Written for an old patch.'],
  ['Making money', 'Refining', 'Methods, how much comes back, work orders.'],
  ['Making money', 'Refinery Deck', 'What you can do and rent there.'],
  ['Making money', 'Guide:Salvaging', 'Ships, tools, scraping and where to sell.'],
  ['Making money', 'Trading', 'Routes, stock levels and piracy.'],
  ['Making money', 'Blueprint', 'How to get blueprints and improve them.'],
  ['Fighting and ranks', 'Bounty hunting', 'Licenses and risk levels.'],
  ['Fighting and ranks', 'Reputation', 'What standing does for you.'],
  ['Fighting and ranks', 'CrimeStat', 'Offenses, and how to clear them. Partly old.'],
  ['Big activities', 'Contested Zones', 'Pyro\'s free-for-all loot stations.'],
  ['Big activities', 'Guide:Executive Hangars', 'Every board, card and door on the way to a free ship.'],
  ['Big activities', 'Align & Mine', 'Firing the orbital laser.'],
  ['Big activities', 'Wikelo', 'The Banu trader: where he is, and what he gives for what. His ship trades are under Reputation.'],
  ['Big activities', 'Onyx Facility (ASD)', 'Floor by floor.'],
  ['Big activities', 'Operation Rock Breaker', 'Breaker stations in Nyx. Short page.'],
  ['Big activities', 'Tactical Strike Group', 'Squadron rescue in Nyx, phase by phase. Gives away what happens.'],
  ['Other ways to play', 'Arena Commander', 'Flying, fighting and racing from the main menu, with nothing to lose: the modes and maps. The rest is background.'],
  ['Other ways to play', 'Racing', 'The ship races in Stanton: tracks, entry fees and times to beat. Written for patch 3.18.'],
  ['Other ways to play', 'Contract', 'The kinds of contracts, how to share one, and bounties on players. Partly old.', 'Contracts and player bounties (PvP)'],
  ['Other ways to play', 'Interdiction', 'How ships are pulled out of quantum travel, and which ships can do it.'],
  ['Other ways to play', 'Medical', 'Injuries, which pen helps against what, hospital beds, and rescuing players for pay.', 'Medical play and rescue'],
  ['Other ways to play', 'Klescher Rehabilitation Facility (Aberdeen)', 'Working off a sentence, and the way out step by step.', 'Prison (Klescher)'],
  ['Other ways to play', 'Kopion', 'Fast pack hunters with a horn worth money: the kinds and where they live. Short page.', 'Creatures to hunt: Kopion'],
  ['Other ways to play', 'Valakkar', 'How big they get and where each kind lives. Mostly background.', 'Creatures to hunt: Valakkar (sand worms)'],
  ['Other ways to play', 'Caves and caverns', 'What you find in caves, and where each kind is. Short page, written for patch 4.0.', 'Exploring caves'],
  ['Other ways to play', 'Player organizations', 'What an org is, how it is run and who may do what in it.', 'Player organizations (orgs)'],
  ['When something breaks', 'Guide:Troubleshooting Game Performance', 'Low frame rate and stutter, and what each graphics setting costs.'],
  ['When something breaks', 'Guide:Connection Troubleshooting', 'Error codes and disconnects.'],
  ['When something breaks', 'Guide:Troubleshooting Hangar and Ship Issues', 'Ships that won\'t spawn or store.'],
  ['When something breaks', 'Guide:Troubleshooting Launcher and Login Issues', 'Launcher and sign-in problems.'],
  ['When something breaks', 'Guide:Troubleshooting UEC and REC issues', 'Missing money.'],
  ['When something breaks', 'Guide:Bug reporting', 'How to report a bug so it gets fixed.'],
];
// Guides that are out of date, as their texts show, and the lines that read otherwise once that is a badge beside them.
const STATE = { 'Guide:New Player Guide': 'unfinished', 'Guide:Mining': 'old', CrimeStat: 'partly old', Racing: 'old', Contract: 'partly old', 'Caves and caverns': 'old' };
const BRIEF = [[/ (?:Parts are unfinished|Written for an old patch|Partly old|Written for patch \d+\.\d+)\.$/, ''], [/, written for patch \d+\.\d+\.$/, '.'], ['Long, so use the list at the top of the page.', 'Long.'], ['under Keys and law.', 'under Keys.'], ['under Reputation.', 'under Progress, Wikelo.']];
const brief = (about) => BRIEF.reduce((text, [was, is]) => text.replace(was, is), about);

const GUIDES = PAGES.map(([group, title, about, name = title.replace(/^Guide:/, '')]) => ({ group, title, about, brief: brief(about), name, state: STATE[title] ?? null }));

const guideUrl = (title) => `${HOST}/${encodeURIComponent(title.replace(/ /g, '_')).replace(/%3A/g, ':')}`;

/** A heading with nothing under it, not even a subsection, is dropped. */
const withText = (list) => list.filter((s, i) => s.text || (s.heading && list.slice(i + 1).some((x, j, rest) => x.text && x.level > s.level && !rest.slice(0, j).some((y) => y.level <= s.level))));

/** Parts of a page that say nothing to a player, left out with everything under them. Deeper down such a name is a real part, like the audio fixes of a patch. */
const SKIP = /^(references|gallery|see also|audio|trivia|external links|official links|navigation|registered organizations on the wiki)$/i;
/** The sections worth reading, in levels the screen can list. */
function arrange(sections) {
  let skipped = false;
  const kept = withText(sections.filter((s) => { if (s.level <= 2 && s.heading) skipped = SKIP.test(s.heading); return !skipped; })
    .map((s) => ({ ...s, text: s.text.split('\n').filter((line) => !/^\s*---/.test(line)).join('\n') }))); // lines like that are notes the writers left for themselves
  const count = (level) => kept.filter((s) => s.heading && s.level === level).length;
  // Patch notes keep nearly everything under one heading. A level higher, the list at the top of the page can show the parts.
  return count(2) <= 2 && count(3) >= 5 ? withText(kept.map((s) => (s.level > 2 ? { ...s, level: s.level - 1 } : s))) : kept;
}

/** One guide, from the page everybody reads: the wiki's robots.txt closes its other addresses to programs. */
async function fetchGuide(title, get = getText) {
  const address = guideUrl(title);
  const page = readPage(await get(address).catch((err) => { throw /answered 4(?:04|10)$/.test(err.message) ? new Error(`the wiki no longer has a page called ${title}`) : err; }));
  const sections = arrange(page.sections);
  if (!sections.length) throw new Error('the wiki has no text for this page right now');
  return { title: GUIDES.find((g) => g.title === title)?.name ?? title, url: page.url?.startsWith(`${HOST}/`) ? page.url : address, edited: page.edited, outdated: page.outdated, sections };
}

const LONGEST = 77; // words in one piece, as many as can be read without scrolling
const wordsIn = (text) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
/** A text in pieces: whole paragraphs and points while they fit, one that is too long cut between two sentences. */
function cut(text) {
  const out = [];
  let open = [];
  let words = 0;
  const close = () => { if (open.length) out.push(open.join('\n')); [open, words] = [[], 0]; };
  for (const line of text.split('\n').filter(wordsIn)) {
    const long = wordsIn(line) > LONGEST;
    if (long || words + wordsIn(line) > LONGEST) close();
    if (!long) { open.push(line); words += wordsIn(line); continue; }
    let part = '';
    for (const said of line.split(/(?<=[.!?]["')”’]*)\s+/)) {
      if (part && wordsIn(part) + wordsIn(said) > LONGEST) { out.push(part); part = ''; }
      part += `${part && ' '}${said}`;
    }
    [open, words] = [[part], wordsIn(part)];
  }
  close();
  return out;
}
const OUTLINE = /^(?:content outline|contents|table of contents)\n[^]*/im; // the page's own list of its headings
/** A guide to read like a book: its parts with text, each in pieces. `chapter` is the heading of the first two levels that a part stands under. */
function pieces(sections) {
  let chapter = null;
  return (sections ?? []).flatMap(({ level, heading, text }) => {
    if (level <= 2) chapter = heading ?? null;
    const parts = cut((text ?? '').replace(OUTLINE, ''));
    return parts.length ? [{ heading: heading ?? null, level, chapter, pieces: parts }] : [];
  });
}

module.exports = { GUIDES, guideUrl, fetchGuide, pieces, CREDIT, LICENCE };
