'use strict';
// Links come from other people's data, so only the sites the helper works with may open.
const HOSTS = new Set([
  'starcitizen.tools', 'api.star-citizen.wiki', 'star-citizen.wiki', 'uexcorp.space', 'finder.cstone.space', 'cstone.space',
  'status.robertsspaceindustries.com', 'support.robertsspaceindustries.com', 'robertsspaceindustries.com',
  'saltscommand.com', 'scquickguides.com', 'scanz.space', 'star-compendium.com',
  'creativecommons.org', // the licence of the wiki's texts
  // Guides by players that the texts of "Guide me" name as sources. Sites that sell help in the game, or things for it, stay out.
  'docs.sc', 'jumpguide.space', 'everark-sc.com', 'citadelsc.com', 'thexboxhub.com', 'starcitizenfreefly.com', 'starcitizenhelp.com', 'citizen-starter-guide.com', 'dayonecitizen.com', 'beacon-mag.com', 'gamersbynight.com', 'mavericksabreindustries.com', 'atlasreeve.com',
]);
// On GitHub anybody can put up anything, so there it is these two projects and this helper's own page, and no more.
const OWN = require('../package.json').homepage ?? null; // where this helper itself is given away, and where its makers can be told what is wrong
const PROJECTS = /^\/(?:voidput\/sc-gamedata-dumps|Azharran\/sc-unpacked-data)(?:\/|$)/i;
// The same goes for YouTube: only the videos the texts name.
const VIDEOS = new Set([
  'CRpngR1_vyA', 'cWM7k1zNWno', 'KwB56O43BLQ', '9uOyr6wUcGg', 'hNLqiAGuVYw', 'geHbvnBptXA', 'K3Z3pLXTGQQ',
  't5QzBPS51xo', 'er8nQa2TW8E', '6nJ9LawYbaU', 'DDxUM9v89co', '8iwYB3tRJCc', 'Ao62DW0b-WE',
]);
const SOME = {
  'github.com': (u) => PROJECTS.test(u.pathname) || (!!OWN && `${u.origin}${u.pathname}/`.startsWith(`${OWN}/`)),
  // The floor plans that belong to citizen-starter-guide.com, and nothing else of theirs there.
  'quattrobaje3na-png.github.io': (u) => u.pathname === '/Star-Citizen-Location-Finder/interiors/index.html',
  'youtube.com': (u) => u.pathname === '/watch' && VIDEOS.has(u.searchParams.get('v')),
};

function okLink(url) {
  let u;
  try { u = new URL(String(url)); } catch { return false; }
  const host = u.hostname.replace(/^www\./, '');
  return u.protocol === 'https:' && !u.username && !u.password && !u.port && (HOSTS.has(host) || (Object.hasOwn(SOME, host) && SOME[host](u)));
}

module.exports = { okLink, OWN, VIDEOS };
