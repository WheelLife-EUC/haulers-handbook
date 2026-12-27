const test = require('node:test');
const assert = require('node:assert/strict');
const { createPages } = require('../src/hover/pages');
const { toLines } = require('../src/hover/hover');

// A few ladders and jobs, the way the service has them. A rank begins at its place in the ladder times 100.
const STANDING = ['Applicant', 'Jr. Contractor', 'Contractor', 'Sr. Contractor', 'Veteran Contractor', 'Head Contractor', 'Elite Contractor'];
const HAULING = ['Trainee', 'Rookie', 'Junior', 'Member', 'Experienced', 'Senior', 'Master'];
const SECURITY = ['Applicant', 'Security Trainee', 'Jr. Security Contractor', 'Security Contractor', 'Sr. Security Contractor', 'Lead Security Contractor', 'Elite Security Contractor'];
const track = (faction, scope, label, names, members = null) => ({ id: `${faction}|${scope}`, faction, scope, label, ranks: names.map((name, i) => ({ name, min: i * 100 })), members });
const TRACKS = [
  track('Covalex', 'FactionReputation', 'Standing', STANDING), track('Covalex', 'Hauling', 'Hauling', HAULING),
  track('Shubin Interstellar', 'FactionReputation', 'Standing', STANDING), track('InterSec Defense Solutions', 'FactionReputation', 'Standing', STANDING),
  track('Crusader Industries', 'Security', 'Security', SECURITY), track('Citizens For Prosperity', 'FactionReputation', 'Standing', STANDING), track('Citizens For Prosperity', 'Security', 'Security', SECURITY),
  track('Hockrow Agency', 'FactionReputation', 'Standing', STANDING), track('Mercenary Guild', 'Guild', 'Guild rank', STANDING, ['Hockrow Agency']), track('Interstellar Transport Guild', 'Guild', 'Guild rank', STANDING, []),
];
const job = (uuid, title, giver = null, faction = giver, extra = {}) => ({ uuid, title, giver, faction, debug: null, ...extra });
const JOBS = [
  job('ambush', 'CDF ALERT: Xenothreat Ambush - Support Needed', 'CIVILIAN DEFENSE FORCE INITIATIVE', 'Civilian Defense Force'), job('overdrive', 'Overdrive Initative: Attack on XenoThreat', 'CIVILIAN DEFENSE FORCE INITIATIVE', null),
  job('attack', 'CDF ALERT: Attack on XenoThreat', 'CIVILIAN DEFENSE FORCE INITIATIVE', 'Civilian Defense Force'), job('trial', 'DEAD SAINTS - Trial Cargo Haul', 'Dead Saints'),
  job('small', 'Rookie Rank - Direct Small Cargo Haul', 'Covalex Independent Contractors', 'Covalex'), job('small2', 'Rookie Rank - Direct Small Cargo Haul', 'Covalex Independent Contractors', 'Covalex'), job('medium', 'Rookie Rank - Direct Medium Cargo Haul', 'Covalex Independent Contractors', 'Covalex'),
  job('any', 'Bounty Issued: [TargetName]', 'Bounty Hunters Guild'), job('mrt', 'Bounty Issued: [TargetName] (MRT)', 'Bounty Hunters Guild'), job('hrt', 'Bounty Issued: [TargetName] (HRT)', 'Bounty Hunters Guild'),
  job('missing', 'Locate Missing Person: [TargetName]', 'Hurston Dynamics'), job('easy1', 'Easy Pickings', 'Bit Zeros', 'Headhunters'), job('easy2', 'Easy Pickings', 'Citizens For Prosperity'),
  job('wind', 'Red Wind Straightforward Cargo Recovery', 'Red Wind Linehaul'), job('recovery', 'Cargo Recovery', 'Recco Battaglia'), job('scrap', 'Scrap Salvage at [Location]', 'Headhunters'), job('ashland', 'Scrap Salvage at Ashland', 'Headhunters'),
  job('senior', 'Senior Rank - Medium Cargo Haul', 'Covalex Independent Contractors', 'Covalex'), job('drill8', 'Combat Gauntlet - Scenario #8', "Gilly's Flight School"), job('special', 'Extra Special Wolf', 'Wikelo'), job('up', 'Supply Re-Up [Location]', 'Shubin Interstellar'),
  job('wanted', 'Wanted by ArcCorp: [TargetName] (?RT)', 'ArcCorp'), job('wantedlow', 'Wanted by ArcCorp: [TargetName] (LRT)', 'ArcCorp'),
  job('verified', 'Verified Bounty: [TargetName] at [Location]', 'Bounty Hunters Guild'), job('breaker', 'Verified Bounty: [TargetName] at QV Breaker Station', 'Bounty Hunters Guild'),
  job('high', 'Verified Bounty: [TargetName] | High-Risk Target', 'Bounty Hunters Guild'), job('veryhigh', 'Verified Bounty: [TargetName] | Very High-Risk Target', 'Bounty Hunters Guild'),
  job('refuel', 'REFUEL REQUEST: [Ship]', 'United Wayfarers Club'), job('month', 'RSI Disc. Month: Urgent Refuel Request ([Ship])', 'United Wayfarers Club'),
  job('vaughn', 'Vaughn', 'Vaughn'), job('coded', '[BountyTitle_Easy]', 'Headhunters'), job('claim', 'Claim #[ClaimNumber]: [Ship] Salvage Rights', 'Adagio Holdings'),
];
const pages = createPages({ tracks: TRACKS, missions: new Map(JOBS.map((j) => [j.uuid, j])) });
/** Lines written as "text", x, y, w, h. The words are the same, cut at the spaces. */
const look = (rows, bars = [], scale = 1) => {
  const lines = rows.map(([text, ...at]) => { const [x, y, w, h] = at.map((n) => n * scale); return { text, x, y, w, h }; });
  const words = lines.map((l) => { let from = 0; return l.text.split(' ').map((t) => { const at = l.x + (l.w * from) / l.text.length; from += t.length + 1; return [t, at, l.y, (l.w * t.length) / l.text.length, l.h]; }); });
  return pages.read({ lines, words, bars: bars.map(([x, y, w, bright, mark]) => [x * scale, y * scale, w * scale, bright * scale, mark < 0 ? -1 : mark * scale]), screen: { x: 0, y: 0, w: 1280 * scale, h: 720 * scale } });
};
const ranks = (seen) => seen.ranks.map((r) => [r.id, r.min]);
const doubts = (seen) => seen.unsure.map((u) => u.text);

// --- What the reader gave for real pictures of the page, 1280 pixels wide, typed over with its mistakes ---

const COVALEX = [
  ['SEARCH', 149, 74, 46, 10], ['CAREER', 468, 74, 44, 10], ['DOSSIER', 554, 74, 50, 10], ['COVALEX', 470, 132, 112, 20], ['ADAGIO HOLDINGS', 178, 146, 112, 10], ['NEUTRAL', 468, 160, 54, 9],
  ['HAULING', 470, 215, 62, 11], ['BOUNTY HUNTERS GUILD', 182, 222, 148, 9], ['ROOKIE', 513, 261, 36, 7], ['CITIZENS FOR PROSPERITY', 184, 297, 163, 10], ['JUNIOR', 513, 328, 36, 8],
  ['COVALEX', 168, 448, 56, 8], ['EXPERIENCEO', 512, 464, 69, 8], ['FOXWELL ENFORCEMENT', 168, 524, 153, 10], ['HEALTH', 483, 664, 29, 6], ['CONTRACTS', 605, 663, 46, 8],
];
const COVALEX_BARS = [[98, 57, 318, 318, -1], [102, 101, 316, 0, -1], [512, 254, 136, 135, -1], [184, 301, 163, 54, 14], [512, 321, 136, 135, -1], [474, 373, 180, 0, -1], [512, 391, 136, 10, 8], [471, 434, 183, 0, -1], [511, 457, 137, 0, -1], [512, 467, 68, 68, -1]];
test('the rank is the card whose bar is partly filled, also when its name could not be read', () => {
  const seen = look(COVALEX, COVALEX_BARS);
  assert.deepEqual(seen, { page: 'reputation', ranks: [{ id: 'Covalex|Hauling', min: 300, rep: null }], jobs: [], money: null, crime: null, unsure: [] });
});
test('the size of the screen makes no difference', () => {
  for (const scale of [0.8, 1.5, 2, 3]) assert.deepEqual(ranks(look(COVALEX, COVALEX_BARS, scale)), [['Covalex|Hauling', 300]], `${scale}`);
});

const SHUBIN = [
  ['SHUBIN INTERSTELLAR', 406, 176, 284, 19], ['NEUTRAL', 406, 205, 54, 8], ['STANDING', 401, 255, 75, 11], ['HOSTILE', 446, 302, 42, 8], ['SHUBIN INTERSTELLAR', 115, 362, 141, 9],
  ['NEUTRAL', 446, 370, 46, 7], ['APPLICANT', 444, 440, 58, 8], ['JR. CONTRACTOR', 443, 508, 91, 8],
];
const SHUBIN_BARS = [[445, 294, 139, 0, -1], [446, 305, 42, 34, 23], [444, 362, 141, 140, -1], [403, 415, 228, 0, -1], [444, 433, 140, 5, 4], [402, 478, 189, 0, -1], [443, 501, 142, 0, -1]];
test('"Hostile" and "Neutral" stand before the first rank, and the word under the name is not a rank', () => {
  assert.deepEqual(ranks(look(SHUBIN, SHUBIN_BARS)), [['Shubin Interstellar|FactionReputation', 0]]);
});
test('one rank full, the next one empty and nothing marked: it could be either, so both are named', () => {
  const rows = [['CAREER', 559, 104, 40, 8], ['DOSSIER', 636, 104, 44, 8], ['SHUBIN INTERSTELLAR', 560, 156, 255, 18], ['NEUTRAL', 559, 182, 49, 8], ['STANDING', 554, 227, 68, 10], ['NEUTRAL', 594, 270, 42, 6], ['JR. CONTRACTOR', 594, 330, 82, 7], ['CONTRACTOR', 594, 392, 62, 7], ['SR. CONTRACTOR', 592, 454, 84, 7]];
  const bars = [[545, 127, 296, 0, -1], [593, 262, 128, 127, -1], [594, 324, 126, 0, -1], [594, 385, 126, 0, -1], [593, 448, 127, 0, -1]];
  assert.deepEqual([ranks(look(rows, bars)), doubts(look(rows, bars))], [[], ['Shubin Interstellar, standing: Applicant or Jr. Contractor']]);
  // The same page a little earlier. "Neutral" without an "Applicant" is the first rank by its old name.
  assert.deepEqual(ranks(look(rows, bars.map((b) => (b[1] === 262 ? [593, 262, 128, 40, 40] : b)))), [['Shubin Interstellar|FactionReputation', 0]]);
});

const INTERSEC = [
  ['INTERSEC DEFENSE SOLUTIONS', 580, 38, 416, 46], ['NEUTRAL', 578, 95, 54, 13], ['NEEDS STANDING', 103, 161, 559, 99], ['SR.', 1112, 317, 20, 10], ['CONTRACTOR', 930, 318, 76, 10], ['JR.', 758, 320, 16, 10], ['NEUTRAL', 594, 322, 47, 10],
  ['CONTRACTOR', 1112, 330, 82, 11], ['CONTRACTOR', 758, 334, 73, 10], ['VETERAN', 591, 536, 48, 10], ['HEAD', 758, 541, 28, 10], ['ELITE', 936, 546, 32, 10], ['CONTRACTOR', 590, 550, 72, 12], ['CONTRACTOR', 758, 555, 75, 12], ['CONTRACTOR', 936, 560, 80, 12],
];
const INTERSEC_BARS = [[1110, 306, 101, 100, -1], [928, 308, 96, 96, -1], [756, 310, 92, 91, -1], [593, 312, 87, 87, -1], [758, 338, 72, 20, 9], [590, 527, 90, 88, -1], [757, 531, 93, 93, -1], [936, 536, 94, 0, -1]];
/** The same page with one bar partly filled and the line around that card. */
const withBar = (y, x, bright) => [...INTERSEC_BARS.map((b) => (b[0] === x && b[1] === y ? [x, y, b[2], bright, -1] : b)), [x - 31, y - 94, 156, 0, -1], [x - 29, y + 62, 154, 0, -1]];
test('the squares of 5.0 stand four in a row, with the name in two rows and no marker on the bar', () => {
  assert.deepEqual(doubts(look(INTERSEC, INTERSEC_BARS)), ['InterSec Defense Solutions, standing: Head Contractor or Elite Contractor'], 'as it was in the picture');
  assert.deepEqual(ranks(look(INTERSEC, withBar(536, 936, 20))), [['InterSec Defense Solutions|FactionReputation', 600]]);
  assert.deepEqual(ranks(look(INTERSEC, withBar(531, 757, 80))), [['InterSec Defense Solutions|FactionReputation', 500]]);
  assert.deepEqual(ranks(look(INTERSEC, INTERSEC_BARS.map((b) => (b[1] === 536 ? [936, 536, 94, 20, -1] : b)))), [], 'the line has to be there');
});
test('when only the second row of a name was read, the place of the card says which rank it is', () => {
  const rows = INTERSEC.filter(([text, x]) => !(text === 'ELITE' || (text === 'JR.' && x === 758)));
  assert.deepEqual(ranks(look(rows, withBar(536, 936, 20))), [['InterSec Defense Solutions|FactionReputation', 600]]);
});

// Version 5.0, a guild's own page: a heading like everywhere else, six ranks, and the mouse pointer over a name.
const GUILD = [
  ['DOSSIER', 472, 41, 48, 9], ['INTERSTELLAR TRANSPORT GUILD', 399, 98, 418, 18], ['NEUTRAL', 398, 126, 54, 9], ['STANDING', 406, 176, 74, 11], ['JR.', 569, 294, 16, 8], ['CONTRACTOR', 725, 294, 67, 8], ['SR.', 880, 294, 17, 8],
  ['APPLICANT', 413, 295, 56, 7], ['CONTRACTOR', 569, 304, 68, 8], ['CONTRACTOR', 880, 304, 66, 8], ['HE', 570, 454, 12, 8], ['VETERAN', 410, 455, 48, 8], ['RACTOR', 598, 464, 41, 8], ['co', 570, 465, 13, 8], ['CONTRACTOR', 409, 466, 70, 8],
];
const GUILD_BARS = [[473, 44, 48, 47, -1], [8, 75, 313, 10, -1], [399, 130, 53, 21, 25], [386, 200, 137, 137, -1], [879, 286, 82, 0, -1], [412, 287, 84, 39, -1], [569, 287, 83, 0, -1], [725, 287, 82, 0, -1], [383, 344, 139, 52, -1], [570, 446, 84, 0, -1], [410, 447, 84, 0, -1]];
test("a guild's own page is read like the others", () => {
  assert.deepEqual(look(GUILD, GUILD_BARS), { page: 'reputation', ranks: [{ id: 'Interstellar Transport Guild|Guild', min: 0, rep: null }], jobs: [], money: null, crime: null, unsure: [] });
});
test('the same page on a larger screen: the distance between the squares is measured, not assumed', () => {
  const large = [
    ['CAREER', 786, 82, 88, 19], ['DOSSIER', 955, 83, 97, 19], ['INTERSTELLAR TRANSPORT GUILD', 807, 198, 844, 38], ['NEUTRAL', 805, 255, 108, 18], ['STANDING', 821, 356, 150, 21], ['SR.', 1779, 594, 34, 15], ['CONTRACTOR', 1467, 595, 135, 15],
    ['APPLICANT', 836, 596, 113, 15], ['JR.', 1152, 596, 32, 15], ['CONTRACTOR', 1780, 614, 135, 16], ['CONTRACTOR', 1152, 616, 136, 16], ['HE', 1153, 919, 25, 15], ['VETERAN', 828, 921, 95, 15], ['RACTOR', 1210, 940, 83, 15],
    ['co', 1154, 940, 25, 16], ['CONTRACTOR', 828, 941, 140, 16],
  ];
  const bars = [[778, 405, 280, 280, -1], [1465, 580, 166, 0, -1], [1778, 580, 166, 0, -1], [834, 581, 169, 79, -1], [1151, 581, 167, 0, -1], [776, 696, 280, 103, -1], [1153, 903, 170, 0, -1], [829, 905, 171, 0, -1]];
  assert.deepEqual(ranks(look(large, bars)), [['Interstellar Transport Guild|Guild', 0]]);
});
const NEARLY = [
  ['DOSSIER', 460, 38, 48, 10], ['CAREER', 376, 39, 44, 10], ['COVALEX', 387, 96, 110, 20], ['NEUTRAL', 386, 124, 54, 9], ['STANDING', 394, 173, 74, 12], ['SR.', 870, 291, 17, 8], ['APPLICANT', 402, 292, 56, 8], ['JR.', 558, 292, 16, 8],
  ['CONTRACTOR', 714, 292, 68, 8], ['CONTRACTOR', 870, 300, 68, 8], ['CONTRACTOR', 558, 302, 68, 8], ['ELITE', 718, 451, 28, 8], ['VETERAN', 398, 452, 48, 8], ['HEAD', 558, 452, 27, 8], ['CONTRACTOR', 720, 461, 70, 8], ['CONTRACTOR', 398, 462, 70, 8], ['CONTRACTOR', 558, 462, 70, 8],
];
const NEARLY_BARS = [[868, 284, 84, 84, -1], [401, 285, 84, 84, -1], [557, 285, 84, 83, -1], [712, 285, 84, 84, -1], [371, 355, 140, 140, -1], [718, 443, 84, 0, -1], [559, 444, 83, 0, -1], [398, 445, 85, 82, -1], [365, 504, 144, 143, -1]];
test('a rank that is nearly done is still the current one, because of the line around its card', () => {
  for (const bright of [82, 85]) assert.deepEqual(ranks(look(NEARLY, NEARLY_BARS.map((b) => (b[1] === 445 ? [398, 445, 85, bright, -1] : b)))), [['Covalex|FactionReputation', 400]], `${bright}`);
  assert.deepEqual(doubts(look(NEARLY, NEARLY_BARS.filter((b) => b[2] < 100).map((b) => (b[1] === 445 ? [398, 445, 85, 85, -1] : b)))), ['Covalex, standing: Veteran Contractor or Head Contractor']);
});

// --- Pages put together in the same look ---

const LEN = 140;
/** One ladder as a list: `at` is the rank the player has, `done` how much of its bar is filled. */
function ladder(names, { x = 512, y = 254, at, done = 0.4, from = 0, to = from + 4, heading = 'STANDING', frame = done < 1 } = {}) {
  const rows = heading ? [[heading, x - 42, y - 38, 62, 11]] : [];
  const bars = [];
  names.slice(from, to).forEach((name, n) => {
    const i = from + n; const top = y + n * 68;
    rows.push([name.toUpperCase(), x + 1, top + 7, name.length * 6, 8]);
    bars.push([x, top, LEN, i < at ? LEN : i === at ? Math.round(LEN * done) : 0, i === at && done < 1 ? Math.round(LEN * done) : -1]);
    if (i === at && frame) bars.push([x - 38, top - 18, 190, 0, -1], [x - 40, top + 44, 188, 0, -1]);
  });
  return { rows, bars };
}
/** The same as squares, four in a row. The line around the card is there as soon as the rank has begun. */
function squares(names, { y = 310, at, done = 0.4, heading = 'STANDING', line = done > 0 && done < 1 } = {}) {
  const [x, len] = [512, 95];
  const rows = heading ? [[heading, x - 25, y - 125, 66, 11]] : [];
  const bars = [];
  names.forEach((name, i) => {
    const [left, top] = [x + (i % 4) * len * 1.87, y + Math.floor(i / 4) * len * 1.9];
    const cut = name.length > 11 ? name.lastIndexOf(' ') : -1;
    [name.slice(0, Math.max(cut, 0)), name.slice(cut + 1)].filter(Boolean).forEach((part, n) => rows.push([part.toUpperCase(), left + 1, top + 10 + n * 14, part.length * 7, 10]));
    bars.push([left, top, len, i < at ? len : i === at ? Math.round(len * done) : 0, -1]);
    if (i === at && line) bars.push([left - 31, top - len * 1.05, 156, 0, -1], [left - 35, top + len * 0.69, 160, 0, -1]);
  });
  return { rows, bars };
}
const show = (name, ...parts) => look([['CAREER', 468, 74, 44, 10], ['DOSSIER', 554, 74, 50, 10], [name.toUpperCase(), 470, 132, name.length * 15, 20], ['NEUTRAL', 468, 160, 54, 9], ...parts.flatMap((p) => p.rows)], parts.flatMap((p) => p.bars));

test('a rank that has just begun, one that is done and the last one are told apart', () => {
  const at = (options) => ranks(show('Covalex', ladder(STANDING, options)))[0]?.[1];
  assert.equal(at({ at: 2, done: 0 }), 200, 'nothing filled, but the line around the card is there');
  assert.equal(at({ at: 2, done: 0.02 }), 200);
  assert.equal(at({ at: 2, done: 0.97 }), 200);
  assert.equal(at({ at: 2, done: 1 }), undefined, 'full, and the next one has not begun');
  assert.equal(at({ from: 3, to: 7, at: 6, done: 1 }), 600);
  assert.equal(at({ from: 3, to: 7, at: 5, done: 0.5 }), 500, 'a scrolled list');
});
test('no rank without proof', () => {
  const doubt = (options, change = (p) => p) => { const seen = show('Covalex', change(ladder(STANDING, options))); assert.deepEqual(ranks(seen), []); return doubts(seen); };
  assert.deepEqual(doubt({ to: 3, at: 3 }), ['Covalex, standing'], 'the rank he has is further down');
  assert.deepEqual(doubt({ from: 3, to: 7, at: 1 }), ['Covalex, standing'], 'or further up');
  assert.deepEqual(doubt({ at: 2 }, (p) => ({ ...p, bars: p.bars.map((b) => (b[1] === 322 ? [...b.slice(0, 3), 0, -1] : b)) })), ['Covalex, standing'], 'an empty bar before a filled one');
  assert.deepEqual(doubt({ at: 2, done: 0.99 }, (p) => ({ ...p, bars: [...p.bars.filter((b) => b[1] !== 372), [474, 502, 190, 0, -1]] })), ['Covalex, standing: Contractor or Sr. Contractor'], 'half a line, and a stray one where the next card would have its own');
  assert.deepEqual(doubt({ at: 2, done: 0.99 }, (p) => ({ ...p, bars: [...p.bars, [476, 440, 190, 0, -1], [474, 503, 190, 0, -1]] })), ['Covalex, standing'], 'two cards with a line');
  assert.deepEqual(doubt({ at: 1, frame: false }, (p) => ({ ...p, bars: p.bars.map((b) => [...b.slice(0, 4), -1]) })), ['Covalex, standing'], 'partly filled, but no marker and no line');
  assert.deepEqual(doubt({ at: 1 }, (p) => ({ ...p, rows: p.rows.map((r) => (r[0] === 'CONTRACTOR' ? ['VETERAN CONTRACTOR', ...r.slice(1)] : r)) })), ['Covalex, standing'], 'names in the wrong order');
  assert.deepEqual(doubt({ at: 1 }, (p) => ({ rows: p.rows, bars: [] })), ['Covalex'], 'no bars at all');
  // The first three are full, the fourth was not seen, and some other line lies where the fifth would be.
  for (const mark of [24, 15]) assert.deepEqual(doubt({ at: 3, to: 3 }, (p) => ({ ...p, bars: [...p.bars, [517, 254 + 4 * 68 + 4, 140, 24, mark]] })).length, 1, `a line on its own, marker at ${mark}`);
  assert.deepEqual(doubt({ at: 1 }, (p) => ({ ...p, bars: p.bars.filter((b) => b[2] === LEN).map((b) => (b[4] < 0 ? b : [...b.slice(0, 4), b[3] - 9])) })), ['Covalex, standing'], 'a mark that is not where the filling ends');
});
test('a line above the heading or beside the title is no card, also when it lies where one would be', () => {
  const read = (options, ...stray) => { const p = ladder(STANDING, options); return ranks(show('Shubin Interstellar', { rows: p.rows, bars: [...p.bars, ...stray] })); };
  assert.deepEqual(read({ from: 3, to: 7, at: 0 }, [505, 180, 149, 7, 5]), []);
  assert.deepEqual(read({ from: 3, to: 7, at: 0, heading: null }, [512, 184, 140, 30, 30]), [], 'the heading is scrolled away');
  const line = [[474, 508, 190, 0, -1], [472, 570, 188, 0, -1]];
  assert.deepEqual(read({ at: 4 }, [512, 526, 162, 30, 30], ...line), [], 'much longer than the bar beside it');
  assert.deepEqual(read({ at: 4 }, [512, 526, 142, 30, 30], ...line), [['Shubin Interstellar|FactionReputation', 400]], 'as long as the others: only its name is missing');
  // Scrolled up to the title. The first card's bar was not seen, and the fourth has a second line under its bar.
  const p = squares(STANDING, { at: 0, y: 190, heading: null, line: false });
  assert.deepEqual(ranks(show('Shubin Interstellar', { rows: p.rows, bars: [...p.bars.slice(1), [512 + 3 * 95 * 1.87, 198, 88, 26, -1]] })), []);
});
test('without the line around it, a partly filled card counts only in a column, for the marker on its bar', () => {
  const read = (p) => ranks(show('Shubin Interstellar', p));
  // In squares nothing marks the bar. He has just reached the sixth rank, and the mouse pointer lies over the full bar of the fifth.
  const covered = squares(STANDING, { at: 5, done: 0, line: false });
  covered.bars[4] = [...covered.bars[4].slice(0, 3), 40, -1];
  const seen = show('Shubin Interstellar', covered);
  assert.deepEqual([ranks(seen), doubts(seen)], [[], ['Shubin Interstellar, standing']]);
  assert.deepEqual(read(squares(STANDING, { at: 1, line: false })), []);
  assert.deepEqual(read(squares(STANDING, { at: 1 })), [['Shubin Interstellar|FactionReputation', 100]]);
  const list = ladder(STANDING, { from: 2, to: 7, at: 2, frame: false });
  assert.deepEqual(read(list), [], 'the first one on the screen, with only a marker');
  assert.deepEqual(read(ladder(STANDING, { from: 2, to: 7, at: 2 })), [['Shubin Interstellar|FactionReputation', 200]], 'with the line');
});
test('the ends of the line around a card can be missing, but a line that goes on past the card is another one', () => {
  // How far the two sides reach to the left and to the right of the bar, in lengths of it, as the reader found them on drawn pages.
  const drawn = (over, under) => {
    const page = squares(STANDING, { at: 2, line: false }); const [x, y, len] = page.bars[2];
    const side = ([from, to], at) => [x - from * len, y + at * len, (from + to) * len, 0, -1];
    return ranks(show('Covalex', { ...page, bars: [...page.bars, side(over, -1.055), side(under, 0.691)] }));
  };
  for (const [over, under] of [[[0.24, 1.29], [0.26, 1.26]], [[0.24, 0.96], [0.07, 1.11]], [[-0.13, 1.25], [0.25, 0.67]], [[0, 1.09], [0.25, 1.26]]]) assert.deepEqual(drawn(over, under), [['Covalex|FactionReputation', 200]], `${over} and ${under}`);
  for (const [over, under] of [[[0.24, 1.29], [0.26, 2.9]], [[1.5, 1.29], [0.26, 1.26]], [[0.24, 0.3], [0.26, 1.26]]]) assert.deepEqual(drawn(over, under), [], `${over} and ${under}`);
});
test('one name alone does not say which rank is which', () => {
  // He is a Jr. Contractor. That name was found one card too low, two others were not read and the last one only badly.
  const rows = [['SHUBIN INTERSTELLAR', 406, 176, 284, 19], ['STANDING', 401, 255, 75, 11], ['HOSTILE', 446, 302, 42, 8], ['JR. CONTRACTOR', 444, 506, 91, 8], ['SR.CONTRAGTOR', 444, 574, 91, 8]];
  const bars = [[444, 294, 140, 0, -1], [444, 362, 140, 140, -1], [404, 412, 190, 0, -1], [444, 430, 140, 14, 14], [404, 475, 190, 0, -1], [444, 498, 140, 0, -1], [444, 566, 140, 0, -1]];
  assert.deepEqual([look(rows, bars).ranks, doubts(look(rows, bars))], [[], ['Shubin Interstellar, standing']]);
});
test("the line under one card is not taken for the one over the next", () => {
  // He is hostile. The upper line of that card was not found, and the edge of some window lies where the lower one of "Applicant" would be.
  const rows = [['SHUBIN INTERSTELLAR', 406, 176, 284, 19], ['STANDING', 401, 255, 75, 11], ['HOSTILE', 446, 302, 42, 8], ['APPLICANT', 444, 370, 58, 8], ['JR. CONTRACTOR', 443, 438, 91, 8]];
  const bars = (upper) => [[445, 294, 140, 0, -1], ...upper, [404, 339, 189, 0, -1], [444, 362, 140, 0, -1], [404, 407, 189, 0, -1], [444, 430, 140, 0, -1]];
  assert.deepEqual(look(rows, bars([])).ranks, []);
  assert.deepEqual(ranks(look(rows, bars([[406, 276, 189, 0, -1]]))), [['Shubin Interstellar|FactionReputation', -1]]);
});
test('two ladders beside each other are read each for itself', () => {
  const seen = show('Covalex', ladder(HAULING, { at: 2, heading: 'HAULING' }), ladder(STANDING, { x: 772, at: 1, done: 0.1 }));
  assert.deepEqual(ranks(seen), [['Covalex|FactionReputation', 100], ['Covalex|Hauling', 200]]);
  const half = show('Covalex', ladder(HAULING, { at: 5, heading: 'HAULING' }), ladder(STANDING, { x: 772, at: 1, done: 0.1 }));
  assert.deepEqual([ranks(half), doubts(half)], [[['Covalex|FactionReputation', 100]], ['Covalex, hauling']]);
});
test('squares: the rank is the one with the line, and ladders stand one below the other', () => {
  const at = (options, ...more) => ranks(show('Covalex', squares(STANDING, options), ...more))[0]?.[1];
  for (const [i, done] of [[0, 0.3], [2, 0.02], [3, 0.95], [4, 0.5], [6, 0.8]]) assert.equal(at({ at: i, done }), i * 100, `${i} ${done}`);
  assert.equal(at({ at: 4, done: 0.004 }), 400, 'no part of the bar shows yet');
  assert.equal(at({ at: 6, done: 1 }), 600);
  assert.equal(at({ at: 3 }, { rows: [], bars: [[1206, 312, 94, 30, -1]] }), 300, 'there is no fifth one in a row');
  assert.equal(at({ at: 3 }, { rows: [], bars: [[513 + 2 * 178, 491, 94, 30, -1]] }), undefined, 'two of them have begun');
  const both = show('Covalex', squares(['Not Eligible', 'Applicant', 'Jr. Runner', 'Runner'].slice(1), { at: 1, heading: 'COURIER' }), squares(STANDING, { at: 5, y: 620 }));
  assert.deepEqual(ranks(both), [['Covalex|FactionReputation', 500]], 'a ladder the helper does not know with that organization is left alone');
  const two = show('Covalex', squares(HAULING, { at: 6, done: 0.2, heading: 'HAULING' }), squares(STANDING, { at: 0, y: 720 }));
  assert.deepEqual(ranks(two), [['Covalex|FactionReputation', 0], ['Covalex|Hauling', 600]]);
});
test('two ladders that begin with the same word are told apart by the other names and the heading', () => {
  const both = show('Citizens For Prosperity', ladder(STANDING, { at: 0 }), ladder(SECURITY, { x: 772, at: 2, heading: 'SECURITY' }));
  assert.deepEqual(ranks(both), [['Citizens For Prosperity|FactionReputation', 0], ['Citizens For Prosperity|Security', 200]]);
  const wrong = show('Citizens For Prosperity', ladder(STANDING, { at: 1, heading: 'SECURITY' }));
  assert.deepEqual([ranks(wrong), doubts(wrong)], [[], ['Citizens For Prosperity']]);
  const nothing = show('Citizens For Prosperity', ladder(STANDING, { at: 1, heading: null }));
  assert.deepEqual([ranks(nothing), doubts(nothing)], [[], ['Citizens For Prosperity, standing']]);
});
test("a rank's name over the cards is one that is scrolled half away, not their heading", () => {
  const p = ladder(STANDING, { from: 3, to: 7, at: 4, heading: null });
  const seen = show('Citizens For Prosperity', { ...p, rows: [['CONTRACTOR', 513, 200, 60, 8], ...p.rows] });
  assert.deepEqual([ranks(seen), doubts(seen)], [[], ['Citizens For Prosperity, standing']]);
});
test("a guild's ranks have the same names as those of its companies, so the heading has to say whose they are", () => {
  assert.deepEqual(ranks(show('Hockrow Agency', ladder(STANDING, { at: 1 }))), [['Hockrow Agency|FactionReputation', 100]]);
  for (const heading of [null, 'GUILD RANK', 'MERCENARY GUILD']) assert.deepEqual(ranks(show('Hockrow Agency', ladder(STANDING, { at: 1, heading }))), [], `${heading}`);
  for (const heading of [null, 'GUILD RANK']) assert.deepEqual(ranks(show('Mercenary Guild', squares(STANDING, { at: 4, heading }))), [['Mercenary Guild|Guild', 400]], `${heading}, on its own page`);
  assert.deepEqual(ranks(show('Mercenary Guild', squares(STANDING, { at: 4, heading: 'SECURITY' }))), []);
});
test('hostile is less than nothing', () => {
  const p = ladder(['Hostile', ...STANDING], { at: 0 });
  assert.deepEqual(ranks(show('Covalex', p)), [['Covalex|FactionReputation', -1]]);
});
test('reading mistakes are allowed as long as only one name is near', () => {
  const page = (name) => show(name, ladder(STANDING, { at: 1 }));
  assert.deepEqual(ranks(page('SHUB1N lNTERSTELIAR')), [['Shubin Interstellar|FactionReputation', 100]]);
  assert.deepEqual(ranks(page('CRUSADER SECURITY')), []);
  assert.deepEqual(doubts(page('CRUSADER SECURITY')), ['The organization on this page']);
  const bad = ladder(STANDING, { at: 1 });
  bad.rows = bad.rows.map((r) => (r[0] === 'JR. CONTRACTOR' ? ['R. CONTRACT0R', ...r.slice(1)] : r[0] === 'SR. CONTRACTOR' ? ['5R. CONTRACTOR', ...r.slice(1)] : r));
  assert.deepEqual(ranks(show('Covalex', bad)), [['Covalex|FactionReputation', 100]]);
});
test('pages that are none of these give nothing', () => {
  const nothing = { page: null, ranks: [], jobs: [], money: null, crime: null, unsure: [] };
  assert.deepEqual(pages.read({ lines: [], words: [], bars: [], screen: null }), nothing);
  assert.deepEqual(look([['Commodities', 500, 90, 160, 24], ['Agricium', 60, 190, 120, 24], ['1,204 SCU', 560, 190, 110, 24], ['COVALEX', 60, 230, 100, 24], ['CONTRACTOR', 60, 260, 100, 24]], [[60, 250, 140, 140, -1]]), nothing);
  // The page as it looked years ago: green fields with a number, no bars.
  const old = look([['ORGANIZATIONS', 40, 63, 88, 13], ['CONTACTS', 178, 66, 58, 12], ['CAREER', 424, 70, 43, 12], ['DOSSIER', 552, 72, 47, 10], ['COVALEX', 436, 114, 228, 24], ['STANDING', 436, 232, 85, 12], ['2 CONTRACTOR', 438, 310, 126, 14], ['1 JR. CONTRACTOR', 440, 356, 161, 14], ['0 APPLICANT', 440, 400, 74, 14]], [[436, 330, 170, 0, -1]]);
  assert.deepEqual([old.ranks, doubts(old)], [[], ['Covalex']]);
});

// --- Jobs ---

const TABS = [['OFFERS', 510, 82, 50, 11], ['ACCEPTED', 606, 83, 67, 11], ['HISTORY', 720, 83, 55, 11]];
const DETAILS = [['PRIMARY OBJECTIVES', 930, 237, 198, 15], ['DETAILS', 520, 238, 76, 14], ['Upon completion the Navy has organized a completed run', 520, 268, 300, 10]];
test('the open job counts when "Completed" stands beside its title, never when it was abandoned', () => {
  const open = (title, status) => look([...TABS, ...title, [status, 1108, 165, 82, 15], ...DETAILS]);
  const two = [['Cdf Alert: Xenothreat Ambush - Support', 518, 149, 343, 27], ['Needed', 519, 178, 65, 20]];
  assert.deepEqual(open(two, 'COMPLETED'), { page: 'history', ranks: [], jobs: ['ambush'], money: null, crime: null, unsure: [] });
  assert.deepEqual(open(two, 'COMPlETEO').jobs, ['ambush']);
  for (const status of ['ABANDONED', 'FAILED', 'WITHDRAWN', 'COMPLETE', '20,000']) assert.deepEqual([open(two, status).jobs, doubts(open(two, status))], [[], []], status);
  const other = open([['Rookie Rank - Direct Planetary Small Cargo Haul', 518, 160, 343, 27]], 'COMPLETED');
  assert.deepEqual([other.jobs, doubts(other)], [[], ['Rookie Rank - Direct Planetary Small Cargo Haul']], 'a title nobody knows');
  assert.equal(look([...TABS, ...DETAILS]).page, 'contracts');
});
test('"Completed" and "Details" say something only under the tabs of the contracts', () => {
  // A page about the game, in a browser on the same screen.
  const web = [['Locate Missing Person: John Doe', 518, 160, 243, 15], ['COMPLETED', 1108, 160, 82, 15], ['Details', 520, 238, 76, 14]];
  assert.deepEqual(look(web), { page: null, ranks: [], jobs: [], money: null, crime: null, unsure: [] });
  assert.deepEqual(look([['History', 40, 400, 60, 12], ...TABS, ...web]).jobs, ['missing'], 'the same words in the game, and one of its tabs once more elsewhere');
});
/** One job in the list: the rows of its title, below them who gives it, and at half the height of all that what became of it. */
const card = (y, status, giver, ...title) => [...title.map((t, n) => [t, 220, y + n * 11, t.length * 6, 8]), [giver, 220, y + title.length * 11 + 2, giver.length * 5, 7], [status, 420, y + title.length * 5.5 + 1, 52, 8]];
const listed = (...rows) => look([...TABS, ...DETAILS, ...rows]);
test('in the list each title belongs to the word at its own right end', () => {
  const seen = look([...TABS, ...DETAILS,
    ...card(146, 'COMPLETED', 'CIVILIAN DEFENSE FORCE INITIATIVE', 'CDF ALERT: XENOTHREAT AMBUSH', '- SUPPORT NEEDED'), ...card(206, 'ABANDONED', 'DEAD SAINTS', 'DEAD SAINTS - TRIAL CARGO HAUL'),
    ...card(266, 'COMPLETED', 'CIVILIAN DEFENSE FORCE INITIATIVE', 'OVERDRIVE INITATIVE:', 'ATTACK ON XENOTHREAT'), ...card(326, 'COMPLETED', 'COVALEX INDEPENDENT CONTRACTORS', 'ROOKIE RANK - DIRECT', 'SMALL CARGO HAUL'),
    ...card(386, 'COMPLETED', 'BIT ZEROS', 'EASY PICKINGS'), ...card(446, 'COMPLETED', 'VAUGHN', 'SOMETHING ELSE'), ...card(506, 'COMPLETED', 'BOUNTY HUNTERS GUILD', 'BOUNTY ISSUED: JOHN DOE (HRT)')]);
  assert.equal(seen.page, 'history');
  assert.deepEqual(seen.jobs.sort(), ['ambush', 'easy1', 'hrt', 'overdrive', 'small']);
  assert.deepEqual(doubts(seen), ['1 finished job in the list']);
});
test('a job in the list counts only when its whole card was read', () => {
  const wind = (status = 'COMPLETED') => card(146, status, 'RED WIND LINEHAUL', 'RED WIND STRAIGHTFORWARD', 'CARGO RECOVERY');
  assert.deepEqual(listed(...wind()).jobs, ['wind']);
  assert.deepEqual(listed(...card(146, 'COMPLETED', 'RECCO BATTAGLIA', 'CARGO RECOVERY')).jobs, ['recovery']);
  const [first, second, giver, word] = wind();
  // "Cargo Recovery" is another job. With its first row cut off by the edge of the list this one must not become that one.
  for (const left of [[second, word], [second, giver, word], [second, ['LINEHAUI', ...giver.slice(1)], word], [first, second, word], [first, giver, word]]) {
    const seen = listed(...left);
    assert.deepEqual([seen.jobs, doubts(seen)], [[], ['1 finished job in the list']], left.map((l) => l[0]).join(', '));
  }
  // A row of the card above lies between two rows of this one, and a blank would swallow it.
  assert.deepEqual(listed(...card(146, 'COMPLETED', 'HEADHUNTERS', 'SCRAP SALVAGE AT', 'RAPPEL'), ['LANDINGS', 220, 162, 48, 8]).jobs, []);
  // The word of the next card stands too high, beside a job that was abandoned.
  const seen = listed(...wind('ABANDONED'), ['COMPLETED', 420, 146, 52, 8], ...card(206, '', 'BIT ZEROS', 'EASY PICKINGS').slice(0, 2));
  assert.deepEqual(seen.jobs, []);
  // The first row stands a little too far away from the word. Without it this would be another job of the same people.
  const four = (first, word) => listed(['RSI DISC. MONTH: URGENT', 220, first, 138, 8], ['REFUEL REQUEST (ANVIL', 220, 199, 126, 8], ['ARROW)', 220, 211, 36, 8], ['UNITED WAYFARERS CLUB', 220, 223, 105, 7], ['COMPLETED', 420, word, 52, 8]).jobs;
  assert.deepEqual([four(188, 205), four(187, 211)], [['month'], []]);
  // Two words beside one job say different things, so neither counts.
  for (const by of [-6, 0, 6]) assert.deepEqual(listed(...wind(), ['FAILED', 420, word[2] + by, 36, 8]).jobs, [], `${by}`);
});
test('the page is seen at an angle, so the word at the end of a card can stand higher or lower than its rows', () => {
  for (const lean of [-0.025, 0, 0.025]) {
    const rows = [...TABS, ...DETAILS, ...card(146, 'COMPLETED', 'RED WIND LINEHAUL', 'RED WIND STRAIGHTFORWARD', 'CARGO RECOVERY'), ...card(206, 'ABANDONED', 'BIT ZEROS', 'EASY PICKINGS')];
    const words = rows.map(([text, x, y, w, h]) => { const wide = w / text.length; return [...text.matchAll(/\S+/g)].map((t) => { const at = x + t.index * wide; return [t[0], at, y + lean * (at - 640), t[0].length * wide, h]; }); });
    assert.deepEqual(pages.read({ lines: toLines(words), words }).jobs, ['wind'], `${lean}`);
  }
});
test('a job the helper does not know is not taken for one with a similar title', () => {
  const done = (title) => look([[`Contract Complete: ${title}`, 440, 88, 398, 18]]).jobs;
  for (const [title, id] of [['Senior Rank - Medium Cargo Haul', 'senior'], ['Combat Gauntlet - Scenario #8', 'drill8'], ['Extra Special Wolf', 'special'], ['Supply Re-Up Rappel', 'up'], ['Senlor Rank - Medlum Carg0 Haul', 'senior'], ['Senior Rank - MediumCargo Ha ul', 'senior']]) assert.deepEqual(done(title), [id], title);
  for (const title of ['Junior Rank - Medium Cargo Haul', 'Combat Gauntlet - Scenario #3', 'Extra Special Job', 'Supply Depot Demolition', 'Senior Rank - Medium Cargo Hunt']) assert.deepEqual(done(title), [], title);
});
test('a job at one place is not taken for the same job at any place', () => {
  const at = (place) => listed(...card(146, 'COMPLETED', 'HEADHUNTERS', 'SCRAP SALVAGE AT', place));
  assert.deepEqual([at('RAPPEL').jobs, at('ASHLAND').jobs], [['scrap'], ['ashland']]);
  const misread = listed(...card(146, 'COMPLETED', 'HEADHUNTERS', 'SERAP SALVAGE AT ASHLAND'));
  assert.deepEqual([misread.jobs, doubts(misread)], [[], ['1 finished job in the list']]);
  assert.deepEqual(look([['Contract Complete: Scrap Salvage at Rsnlond', 440, 88, 398, 18]]).jobs, [], 'more likely Ashland than a place of that name');
  const bounty = (place) => look([[`Contract Complete: Verified Bounty: Hans Weber at ${place}`, 440, 88, 398, 18]]).jobs;
  assert.deepEqual([bounty('Daymar'), bounty('QV Breaker Station'), bounty('QV BreokerStafioh')], [['verified'], ['breaker'], []], 'the same where both titles have a blank');
});
test('a name that ends like the next word of another title does not make it that job', () => {
  const bounty = (rest) => look([[`Contract Complete: Verified Bounty: ${rest}`, 440, 88, 398, 18]]).jobs;
  assert.deepEqual([bounty('Jim Avery | High-Risk Target'), bounty('Jim Avery | Very High-Risk Target')], [[], ['veryhigh']]);
  for (const name of ['Li Wei', 'John Doe', 'Dita Mencken']) assert.deepEqual([bounty(`${name} | High-Risk Target`), bounty(`${name} | Very High-Risk Target`)], [['high'], ['veryhigh']], name);
});
test('the note about a finished job counts only where the game shows it', () => {
  const at = (x, y) => look([['Contract Complete: Locate Missing Person: John Doe', x, y, 398, 18]]);
  assert.deepEqual(at(440, 88).jobs, ['missing']);
  for (const [x, y] of [[20, 560], [440, 400], [860, 88], [440, 690]]) assert.deepEqual(at(x, y), { page: null, ranks: [], jobs: [], money: null, crime: null, unsure: [] }, `a chat or notes at ${x}, ${y}`);
});
test('a title counts only if no other one is nearly the same', () => {
  const done = (title) => look([[`O Contract Complete: ${title}`, 440, 88, 398, 18]]);
  assert.deepEqual(done('Locate Missing Person: John Doe').jobs, ['missing'], 'the note over the game says it too');
  assert.deepEqual(done('Rookie Rank - Direct Smal1 Carg0 Haul').jobs, ['small']);
  assert.deepEqual(done('Bounty Issued: John Doe (MRT)').jobs, ['mrt']);
  // One letter makes it another job: a VHRT read in two pieces is no HRT, and where the rest was read badly the level can be wrong as well.
  assert.deepEqual([done('Wanted by ArcCorp: Bo Tanaka (?RT)').jobs, done('Wanted by ArcCorp: Bo Tanaka (LRT)').jobs, done('Wanted by ArcCorp: Bo Tanaka (L RT)').jobs], [['wanted'], ['wantedlow'], []]);
  for (const title of ['Bounty Issued: John Doe (V.HRT)', 'Bounty Issued: John Doe (V HRT)', 'Bounty Issued: John Doe (V (HRT)', 'Bounty Isued: John Doe (HRT)']) assert.deepEqual(done(title).jobs, [], title);
  assert.deepEqual(done('Claim #204: Caterpillar Salvage Rights').jobs, ['claim']);
  for (const title of ['Bounty Issued: John Doe', 'Bounty Issued: John Doe (MR', 'Bounty Issued: John Doe IMRTI', 'Easy Pickings', 'Rookie Rank - Direct Cargo Haul', 'Vaughn', 'Bounty job (easy)']) assert.deepEqual(done(title).jobs, [], title);
  assert.deepEqual(look([['Contract Failed: Locate Missing Person: John Doe', 440, 88, 398, 18]]).jobs, []);
  assert.deepEqual(look([['New Contract: Locate Missing Person: John Doe', 440, 88, 398, 18]]).jobs, []);
});

// --- Money and CrimeStat ---

const BAR = [['HEALTH', 726, 998, 44, 10], ['COMMS', 825, 998, 42, 11], ['CONTRACTS', 910, 999, 68, 11], ['MAPS', 1025, 999, 32, 11], ['ASSETS', 1214, 997, 44, 11]];
const words = (rows) => pages.read({ lines: rows.map(([text, x, y, w, h]) => ({ text, x, y, w, h })), words: [rows], bars: [] });
test('the balance is read at its place on the bar with the pages', () => {
  assert.equal(words([['104,807', 413, 974, 74, 20], ...BAR]).money, 104807);
  assert.equal(words([['4360.276', 413, 974, 90, 20], ...BAR]).money, 4360276, 'a lost comma changes nothing');
  assert.equal(words([['04,807', 425, 974, 62, 20], ...BAR]).money, null, 'the first digit is missing');
  assert.equal(words([['104,80', 413, 974, 74, 20], ...BAR]).money, null, 'too wide for five digits');
  assert.equal(words([['1O4,807', 413, 974, 74, 20], ...BAR]).money, null);
  // The reader cuts a sum at its commas and can lose a part. What is left stands at the right place or has the right width, never both without a trace.
  assert.equal(words([['433,', 412, 974, 40, 20], ['457', 490, 974, 39, 20], ...BAR]).money, null, 'was 433,613,457');
  assert.equal(words([['313', 412, 974, 36, 20], ['159', 453, 974, 36, 20], ...BAR]).money, null, 'was 313,159');
  assert.equal(words([['4,121,', 412, 974, 59, 20], ...BAR]).money, null, 'a comma at its end: there was more');
  assert.equal(words([['104,807', 413, 600, 74, 20], ...BAR]).money, null, 'somewhere else');
  assert.equal(words([['104,807', 413, 974, 74, 20], ['MAPS', 1025, 999, 32, 11]]).money, null, 'no bar, no balance');
});
test('where the balance begins is measured from the buttons next to it, because the bar is seen at an angle', () => {
  // From a picture 2560 wide. The sum was 13,755, and the farthest buttons put its beginning where the 755 stands.
  const bar = [['HOME', 934, 1002, 47, 13], ['HEALTH', 1026, 1001, 63, 13], ['COMMS', 1130, 1000, 58, 13], ['CONTRACTS', 1212, 999, 94, 13], ['MAPS', 1337, 999, 44, 12], ['JOURNAL', 1420, 998, 75, 13], ['ASSETS', 1526, 997, 61, 12], ['REP', 1639, 996, 31, 12], ['WALLET', 1720, 995, 64, 12], ['LANDING', 1813, 994, 70, 13], ['VEHICLES', 1906, 993, 77, 13]];
  assert.equal(words([['755', 737, 980, 39, 19], ...bar]).money, null);
  assert.equal(words([['13,755', 711, 980, 65, 19], ...bar]).money, 13755);
});
test('the balance counts only if two readings agree and none says another one, because a wrong digit does not show', () => {
  const read = (first, ...others) => pages.read({ words: [[...(first ? [[first, 413, 974, 74, 20]] : []), ...BAR]], again: others.map((sum) => (sum ? [[[sum, 413, 974, 74, 20]]] : [])) });
  const odd = read('654,224', '652,224', null); // the first of them is what the reader once made of 652,224
  assert.deepEqual([odd.money, doubts(odd)], [null, ['Your money']]);
  assert.equal(read('654,224', '652,224', '652,224').money, null);
  assert.equal(read('652,224', '652,224', null).money, 652224);
  assert.equal(read(null, '652,224', '652.224').money, 652224);
  for (const once of [['652,224', null, null], [null, '652,224', null], ['652,224']]) assert.deepEqual([read(...once).money, read(...once).unsure], [null, []], `${once}`);
});
test('a balance anywhere else is not taken, and the player hears where the exact one stands', () => {
  // Terminals round it or leave out the commas, so nothing would tell that a digit is missing. The last one is a note of the player.
  for (const [label, sum] of [['CURRENT BALANCE:', '¤15.53M aUEC'], ['CURRENT BALANCE', '321267aUEC'], ['Your Balance', '326211'], ['Your Balance', '2,345,678']]) {
    const seen = look([[label, 300, 200, 120, 14], [sum, 300, 222, 110, 14]]);
    assert.deepEqual([seen.money, seen.unsure], [null, [{ text: 'Your money', why: 'Open your mobiGlas and press the key again. The exact amount stands at the bottom left.' }]], sum);
  }
  assert.deepEqual(look([['Reward', 300, 200, 120, 14], ['¤ 1,234,567', 300, 222, 110, 14]]).unsure, []);
});
test('CrimeStat is the number in the badge above the word', () => {
  const law = (badge) => look([['HURSTON DYNAMICS', 150, 854, 159, 15], ['CRIMESTAT', 416, 853, 88, 15], ...(badge ? [[badge, 448, 800, 35, 23]] : [])]);
  for (const [badge, crime] of [['(3)', 3], ['(o,)', 0], ['(o', 0], ['5)', 5]]) assert.equal(law(badge).crime, crime, badge);
  // A number without its badge can be anything, like the last step of a guide above the word "CrimeStat" in the helper's own window.
  for (const badge of [null, 'o', '(8)', '13', '(o0)', '0', '5']) assert.deepEqual([law(badge).crime, doubts(law(badge))], [null, ['Your CrimeStat']], `${badge}`);
  assert.equal(look([['(3)', 27, 856, 32, 20], ['CRIME', 12, 899, 56, 16]]).crime, 3, 'the same badge over the game');
});

test('what stands around the mouse gives the page with the ranks away, also in part', () => {
  const at = (...texts) => pages.signs(texts.map((text, i) => ({ text, x: 0, y: i * 20, w: 90, h: 10 })));
  assert.equal(at('COVALEX', 'ROOKIE'), 'o:cova1ex r:rookie'.replace('1', 'i'));
  assert.equal(pages.signs(COVALEX.map(([text, x, y, w, h]) => ({ text, x, y, w, h }))).split(' ').length >= 5, true);
  for (const yes of [['CAREER', 'DOSSIER'], ['DOSSIER', 'COVALEX'], ['JUNIOR', 'EXPERIENCEO'], ['COVALEX', 'HOCKROW AGENCY', 'SHUBIN INTERSTELLAR']]) assert.ok(at(...yes), yes.join());
  for (const no of [[], ['COVALEX'], ['COVALEX', 'Shubin Interstellar'], ['Rookie Rank - Direct Small Cargo Haul', 'Covalex'], ['ROOKIE'], ['Agricium', 'Cargo area']]) assert.equal(at(...no), '', no.join());
});
