'use strict';
// Reads a page of the mobiGlas: the player's ranks, finished jobs, money and CrimeStat. What the text reader saw goes in, facts come out.
// A wrong fact is worse than none, so whatever doesn't add up is only named in `unsure`.
const { titleFor } = require('../data/missions');

// --- Text as the reader gets it ---

// Letters it takes for one another count as the same.
const ALIKE = { 0: 'o', d: 'o', q: 'o', 1: 'i', l: 'i', 2: 'z', 5: 's', 8: 'b' };
const fold = (text) => String(text ?? '').normalize('NFD').toLowerCase().replace(/[0dq1l258]/g, (c) => ALIKE[c]).replace(/[^a-z0-9]/g, '');

/** How many letters have to change until the text is the name. A "*" in the name stands for anything. */
function apart(name, text) {
  let row = Array.from({ length: text.length + 1 }, (_, j) => j);
  for (const c of name) {
    const next = [c === '*' ? row[0] : row[0] + 1];
    for (let j = 1; j <= text.length; j++) next[j] = c === '*' ? Math.min(row[j], next[j - 1]) : Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (c === text[j - 1] ? 0 : 1));
    row = next;
  }
  return row[text.length];
}
const slips = (length) => (length < 5 ? 0 : length < 10 ? 1 : length < 16 ? 2 : 3); // reading mistakes a name of that length may have
const LEAD = 2; // with a mistake in it, a text has to be this much further away from every other name

/** The one name a text stands for. Null if none is near, or another one nearly as near. Every name has a `key`: its folded text. */
function nearest(text, names) {
  const key = fold(text);
  if (!key) return null;
  const [best, next] = names.map((n) => ({ n, d: apart(n.key, key) })).sort((a, b) => a.d - b.d);
  if (!best || best.d > slips(best.n.key.length)) return null;
  return !next || next.d >= best.d + LEAD || (best.d === 0 && next.d > 0) ? best.n : null;
}
const says = (line, name) => apart(fold(name), fold(line.text)) <= slips(name.length);

const mid = (l) => l.y + l.h / 2;
const right = (l) => l.x + l.w;
const near = (a, b, by) => Math.abs(a - b) <= by;
const center = (l) => l.x + l.w / 2;
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

// --- The page "Reputation" ---
// On its right side stand the organization's name in large letters, a heading over each ladder and under that one card for each rank: a level bar with the
// rank's name right below it. The names all look the same. Ranks behind the player have a full bar, later ones an empty one, and the one he has is partly
// filled and has a line around the card. There is no number anywhere, and the single word under the organization's name (Ally, Neutral, Hostile) is how they
// feel about him, not a rank. Up to 4.9 the cards stood in a column, with a small marker where the filling ends. Since then they are squares, four in a row.

/** What the game writes over a ladder, and which ladders that can be. The last ones belong to nobody who gives reputation today. "Contractor" is a rank as well. */
const HEADINGS = Object.entries({
  Standing: /^(?:FactionReputation|Guild|MissionProvider)/, Contractor: null, Affinity: /^MissionProvider/, Hauling: /^Hauling/, Courier: /^Courier/, Security: /^Security/,
  'Bounty Hunting': /^BountyHunter/, Assassination: /^Assassination/, 'Hired Muscle': /^HiredMuscle/, 'Emergency Support': /^Emergency/, Technician: /^Technician/, 'Barter & Trade': /^Wikelo/, Maintenance: /^HandyMan/,
  Salvaging: /^$/, Scavenging: /^$/, Theft: /^$/, 'Livery Services': /^$/, 'Investigation And Retrieval': /^$/,
}).map(([name, fits]) => ({ key: fold(name), fits }));
const STANCES = ['Ally', 'Neutral', 'Hostile'].map((name) => ({ key: fold(name) }));
// Cards the game puts before the first rank. The first rank itself was called Neutral in earlier versions of the game and is called Applicant now.
const LOW = ['Hostile', 'Not Eligible'].map((name) => ({ key: fold(name), low: true }));
const FIRST = ['Neutral', 'Applicant'].map((name) => ({ key: fold(name), first: true }));

const FULL = 0.97;
const ALIKE_LONG = 0.18; // how much the bars of one ladder can differ in length, because the page is seen at an angle
// How the cards stand, in lengths of a level bar: one below the other, or four in a row.
const DOWN = 0.49;
const ACROSS = 1.86;
const IN_A_ROW = 4;
// The line around the current card: how far its upper and its lower side are from the bar, and how exactly. The next line that can be there is further off.
const FRAME = { list: { above: 0.13, below: 0.32, give: 0.025 }, grid: { above: 1.05, below: 0.69, give: 0.05 } };

/** Every level bar with the name under it. A name takes one or two rows. If only the second one was read, there is no telling what the name is. */
function cardsOn(lines, bars) {
  const texts = lines.filter((l) => fold(l.text).length > 1);
  const isText = (b) => texts.some((l) => b.y >= l.y && b.y <= l.y + l.h && Math.min(right(l), right(b)) - Math.max(l.x, b.x) > Math.min(l.w, b.w) * 0.6);
  return bars.filter((b) => !isText(b)).map((b) => {
    const under = texts.filter((l) => near(l.x, b.x, b.w * 0.12) && mid(l) > b.y && mid(l) < b.y + b.w * 0.36 && l.w < b.w * 1.15).sort((p, q) => mid(p) - mid(q)).slice(0, 2);
    const whole = under.length > 0 && mid(under[0]) - b.y < under[0].h * 2.2;
    return { ...b, text: whole ? under.map((l) => l.text).join(' ') : '', tall: under[0]?.h ?? 0 };
  });
}

/** The number of the rank each card stands for, worked out from its place. Null if the names that were read contradict it. */
function placesOf(withName, cards, top) {
  const len = median(withName.map((c) => c.w));
  const named = withName.filter((c) => near(c.w, len, len * ALIKE_LONG)); // anything else is some other line that a name happens to stand under
  const anchors = named.filter((c) => c.who.i != null);
  if (anchors.length < 2) return null; // one name alone would place all the others, and nothing would tell that it stands wrong
  const grid = named.some((c) => !near(c.x, anchors[0].x, len * 0.5));
  const whole = (n) => (near(n, Math.round(n), 0.12) ? Math.round(n) : null);
  let at;
  if (grid) {
    // How far apart two squares stand is measured on all names that share a row, because the page is seen at an angle.
    const pairs = anchors.flatMap((a) => anchors.filter((b) => b.who.i > a.who.i && near(a.y, b.y, len * 0.25)).map((b) => [b.x - a.x, b.who.i - a.who.i]));
    const sum = (at) => pairs.reduce((all, pair) => all + pair[at], 0);
    const step = pairs.length ? sum(0) / sum(1) : ACROSS * len;
    if (!near(step / len, ACROSS, 0.1)) return null;
    const left = Math.min(...named.map((a) => a.x));
    const column = (c) => { const n = whole((c.x - left) / step); return n < IN_A_ROW ? n : null; };
    at = (c) => {
      const row = anchors.find((a) => near(a.y, c.y, len * 0.25));
      const [here, there] = row ? [column(c), column(row)] : [];
      return here == null || there == null ? null : row.who.i + here - there;
    };
    if (named.some((a) => named.some((b) => b.y - a.y > len * 0.25 && b.y - a.y < len * 1.4))) return null; // too close for squares
    // Four in a row: that has to be true for every row with a name in it.
    if (new Set(anchors.map((a) => (((a.who.i - column(a)) % IN_A_ROW) + IN_A_ROW) % IN_A_ROW)).size > 1) return null;
    if (anchors.some((a) => anchors.some((b) => b.y - a.y > len * 0.25 && b.who.i < a.who.i))) return null;
  } else {
    const [first, last] = [anchors[0], anchors.at(-1)];
    const step = (last.y - first.y) / (last.who.i - first.who.i);
    if (!near(step / len, DOWN, 0.08)) return null;
    at = (c) => { const n = near(c.x, first.x, len * 0.12) ? whole((c.y - first.y) / step) : null; return n == null ? null : first.who.i + n; };
  }
  const found = new Map();
  for (const c of named) {
    const i = at(c);
    if (i == null || found.has(i) || (c.who.low ? i >= 0 : c.who.first ? i !== 0 && i !== -1 : i !== c.who.i)) return null;
    found.set(i, { ...c, i });
  }
  for (const c of cards) {
    if (named.includes(c) || !near(c.w, len, len * ALIKE_LONG)) continue;
    const i = at(c);
    if (i == null || i > top || i < -LOW.length || found.has(i)) continue;
    if (c.other) return null; // a rank of another ladder stands where one of these should be
    const beside = named.reduce((a, b) => (Math.hypot(b.x - c.x, b.y - c.y) < Math.hypot(a.x - c.x, a.y - c.y) ? b : a));
    if (!c.text && !near(c.w, beside.w, beside.w * 0.08)) continue; // without a name it has to be as long as the one beside it
    found.set(i, { ...c, i });
  }
  return { grid, seen: [...found.values()].sort((a, b) => a.i - b.i) };
}

/** Is there a line around the card? What shows of it are its upper and its lower side. Their ends can be missing, but neither is wider than the card. */
function framed(c, bars, len, { above, below, give }) {
  const side = (y) => bars.some((b) => near(b.y, y, len * give) && b.x > c.x - len * 0.45 && right(b) < c.x + len * 1.5 && Math.min(right(b), c.x + len) - Math.max(b.x, c.x) > len * 0.6);
  return side(c.y - len * above) && side(c.y + len * below);
}

/** The card of the rank the player has: { now }. Or why that can't be told: { why }, with `between` for the two it can be. */
function currentOf({ grid, seen }, bars, top) {
  const len = median(seen.map((c) => c.w));
  const full = (c) => c.bright >= c.w * FULL;
  const partly = (c) => c.bright > 0 && !full(c);
  const inOrder = (at) => seen.every((c) => c.i === at || (at >= 0 && c.i < 0) || (c.i < at ? full(c) : !c.bright)); // the cards before the first rank stay dark
  const UNCLEAR = { why: 'The level bars could not be told apart.' };
  const AWAY = { why: 'The rank you have is not on the screen. Scroll a little and press the key again.' };
  const seenAt = (i) => seen.find((c) => c.i === i);

  const begun = seen.filter(partly);
  const lined = seen.filter((c) => framed(c, bars, len, FRAME[grid ? 'grid' : 'list']));
  const [now, other] = new Set([...begun, ...lined]);
  if (other) return UNCLEAR;
  if (now) {
    const marked = (c) => c.mark >= 0 && near(c.mark, c.bright, len * 0.03 + 2);
    const [before, after] = [seenAt(now.i - 1), seenAt(now.i + 1)];
    if (!now.who && !before && !after) return UNCLEAR; // no name and no neighbor: it can be any line
    // One side of the line can belong to the card before or after, so with an empty or a full bar that card has to be there and has to be without a line.
    const alone = partly(now) || (now.bright ? now.i === top || after : now.i <= 0 || (before && !marked(before)));
    // Without the line a bar can look partly filled because something lies over it. In a column the marker tells, squares have none.
    const enclosed = (now.i <= 0 || before) && (now.i === top || after);
    const sure = lined.length ? alone : !grid && enclosed && marked(now);
    return sure && inOrder(now.i) ? { now } : UNCLEAR;
  }
  const last = seen.filter(full).at(-1);
  if (!last) return seen[0].i > 0 && inOrder(-1) ? AWAY : UNCLEAR;
  if (!inOrder(last.i)) return UNCLEAR;
  if (last.i === top) return { now: last };
  // Nothing is marked: he stands exactly where one rank ends and the next one begins, and the page doesn't say which of them counts.
  return seenAt(last.i + 1) ? { why: 'One rank is full and the next one is empty.', between: [last.i, last.i + 1] } : AWAY;
}

/** Finds the player's ranks with one organization. */
function readRanks({ lines, bars, orgs, everyRank, inGuild }) {
  const cards = cardsOn(lines, bars);
  const known = cards.filter((c) => c.text && nearest(c.text, everyRank));
  const open = ['Career', 'Dossier'].some((name) => lines.some((l) => says(l, name))); // the two tabs over the page
  const none = { here: open, ranks: [], unsure: [] };
  if (known.length < 2) {
    // The page is open, but there are no ranks on it to be read.
    const big = median(lines.map((l) => l.h)) * 1.6;
    const names = open ? lines.filter((l) => l.h > big).map((l) => nearest(l.text, orgs)).filter(Boolean) : [];
    return names.length === 1 ? { ...none, unsure: [{ text: names[0].name, why: 'No ranks could be read.' }] } : none;
  }
  const len = median(known.map((c) => c.w));
  const [x0, y0] = [Math.min(...known.map((c) => c.x)), Math.min(...known.map((c) => c.y))];
  const head = lines.filter((l) => mid(l) < y0 && l.x > x0 - len * 0.6 && l.x < x0 + len * 0.3 && l.h > median(known.map((c) => c.tall)) * 1.4);
  const two = head.flatMap((a) => head.filter((b) => near(a.x, b.x, a.h) && b.y > a.y && b.y - (a.y + a.h) < a.h * 0.9).map((b) => ({ ...a, text: `${a.text} ${b.text}` })));
  const titles = new Map([...head, ...two].flatMap((l) => { const o = nearest(l.text, orgs); return o ? [[o, l]] : []; }));
  if (titles.size !== 1) return !open && known.length < 3 ? none : { here: true, ranks: [], unsure: [{ text: 'The organization on this page', why: 'Its name could not be read, or it has no jobs that raise a rank.' }] };
  const [[org, title]] = titles;
  const list = cards.filter((c) => c.text || c.y > title.y + title.h * 3); // a line without a name up there belongs to the title

  const ranks = [];
  const unsure = [];
  for (const track of org.own) {
    const names = track.ranks.map((r, i) => ({ key: fold(r.name), i }));
    if (!names.length) continue;
    const extra = [...LOW, ...FIRST].filter((e) => !names.some((n) => n.key === e.key));
    const elsewhere = org.own.filter((t) => t !== track).flatMap((t) => t.ranks.map((r) => fold(r.name)));
    const mine = list.map((c) => { const who = c.text ? nearest(c.text, [...names, ...extra]) : null; return { ...c, who, other: !who && !!c.text && !!nearest(c.text, everyRank) }; });
    // A name that several ladders of this organization have says nothing on its own. The heading over it has to.
    const alone = (c) => c.who.i != null && !elsewhere.includes(c.who.key);
    const named = mine.filter((c) => c.who && (headingOver(c, mine, lines, title, everyRank)?.fits?.test(track.scope) ?? (alone(c) || org.own.length === 1)));
    if (!named.some(alone) && named.length < 2) continue;
    const tell = (why, detail = '') => unsure.push({ text: `${org.name}, ${track.label.toLowerCase()}${detail}`, why });
    const top = names.length - 1;
    const places = placesOf(named.sort((a, b) => a.y - b.y || a.x - b.x), mine, top);
    if (!places) { tell('The names of the ranks could not all be read.'); continue; }
    const over = headingOver(places.seen.filter((c) => c.who).reduce((a, b) => (b.y < a.y - len * 0.25 || (near(a.y, b.y, len * 0.25) && b.x < a.x) ? b : a)), mine, lines, title, everyRank);
    places.seen = places.seen.filter((c) => c.who || !over || c.y > over.y);
    // A company of a guild can show the guild's ranks too, and those have the same names.
    if (over?.fits ? !over.fits.test(track.scope) : org.own.length > 1 || inGuild.has(org.name)) { tell('The heading over the ranks could not be read.'); continue; }
    const { now, why, between } = currentOf(places, bars, top);
    if (!now) { tell(why, between?.[0] >= 0 ? `: ${between.map((i) => track.ranks[i].name).join(' or ')}` : ''); continue; }
    const min = now.i >= 0 ? track.ranks[now.i].min : now.who?.low ? -1 : now.who?.first ? track.ranks[0].min : null;
    if (min == null) tell('The names of the ranks could not all be read.'); else ranks.push({ id: track.id, min, rep: null });
  }
  if (!ranks.length && !unsure.length) unsure.push({ text: org.name, why: 'The ranks on this page are not the ones the helper knows.' });
  return { here: true, ranks, unsure };
}

/** The heading over a card: { y, fits } for one the helper knows, { y } for any other text, null if there is none. */
function headingOver(card, cards, lines, title, everyRank) {
  const under = (l) => cards.some((c) => c.text && near(c.w, card.w, card.w * 0.2) && near(l.x, c.x, c.w * 0.12) && mid(l) > c.y && mid(l) < c.y + c.w * 0.36);
  const above = lines.filter((l) => l.x > card.x - card.w * 0.6 && l.x < card.x + card.w * 0.6 && mid(l) < card.y && l.y > title.y + title.h * 0.8 && fold(l.text).length > 3 && !under(l));
  for (const l of above.sort((a, b) => mid(b) - mid(a))) {
    const known = nearest(l.text, HEADINGS);
    if (known) return { y: mid(l), fits: known.fits };
    if (nearest(l.text, STANCES) || nearest(l.text, everyRank) || l.text.includes('%')) continue; // how they feel about the player, or a card that is scrolled half away
    return { y: mid(l) };
  }
  return null;
}

// --- The history of the contracts ---
// "Completed" or "Abandoned" stands at the right end of each job in the list, and once more beside the large title of the job that is open.

const STATUSES = ['Completed', 'Abandoned', 'Failed', 'Withdrawn', 'Expired', 'Complete', 'Completes', 'Completely', 'Completion', 'Completing'].map((name) => ({ key: fold(name), done: name === 'Completed' }));
const statusOf = (text) => (/[a-km-z]/.test(text) ? null : nearest(text, STATUSES)); // always in capitals. An "l" is an I
const TABS = ['Offers', 'Accepted', 'History'];
const BLANK = /\[[^\]]*\]|~mission\([^)]*\)/gi;
const FILLED = /\((?:target|location|ship|creature|pickup|drop-off|varies)\)/g; // how the helper writes a blank that the game fills in
const LEVEL = /(?<![\s([{]\w?)[\s([{]+(VLRT|LRT|MRT|HRT|VHRT|ERT|\?RT)[\s)\]}]*$/i; // how dangerous a bounty is. One letter makes it another job, so none may stand alone before it

/** The words of a title, "*" for a blank. A word with a number in it is `exact`. */
const wordsOf = (text) => text.split(/\s+/).map((w) => (w.includes('*') ? { key: '*' } : { key: fold(w), exact: /\d/.test(w) })).filter((w) => w.key);
/** How many letters of a word were misread. Too many, and it is another word: "Senior" is not "Junior", and one job of a series is not the next. */
function misread(name, text, exact) {
  const d = apart(name, text);
  return d <= (exact || name.length < 3 ? 0 : name.length < 9 ? 1 : 2) && near(name.length, text.length, 1) ? d : Infinity;
}
/** The same for a whole title, each word at its place. The reader can cut a word in two or join two of them, and takes a speck for a letter. */
function inWords(title, text) {
  const cost = Array.from({ length: title.length + 1 }, () => Array(text.length + 1).fill(Infinity));
  const reach = (i, j, c) => { cost[i][j] = Math.min(cost[i][j], c); };
  reach(0, 0, 0);
  for (let i = 0; i <= title.length; i++) for (let j = 0; j <= text.length; j++) {
    const c = cost[i][j];
    if (c === Infinity) continue;
    if (text[j]?.length === 1) reach(i, j + 1, c + 1);
    if (title[i]?.key === '*') for (let k = j + 1; k <= text.length; k++) reach(i + 1, k, c);
    for (const [a, b] of [[1, 1], [1, 2], [2, 1]]) {
      const names = title.slice(i, i + a);
      if (names.length < a || j + b > text.length || names.some((w) => w.key === '*')) continue;
      reach(i + a, j + b, c + misread(names.map((w) => w.key).join(''), text.slice(j, j + b).join(''), names.some((w) => w.exact)));
    }
  }
  return cost[title.length][text.length];
}

/** Every job title as the game would show it, with "*" for what it fills in. Titles of which only a code is known can't be found on a page. */
function titlesOf(missions, givers) {
  const titles = new Map();
  for (const m of missions.values()) {
    const raw = String(m.title ?? '');
    if (/^\s*\[[^\]]*\]\s*$/.test(raw) || !/[a-z]/i.test(raw.replace(BLANK, ''))) continue;
    const shown = titleFor(m);
    const blanks = raw.replace(/\[Danger\]/g, '').match(BLANK)?.length ?? 0;
    const text = (blanks > (shown.match(FILLED)?.length ?? 0) ? raw.replace(BLANK, '*') : shown.replace(FILLED, '*'));
    const level = LEVEL.exec(text)?.[1].toUpperCase() ?? null;
    const key = text.replace(LEVEL, '').split('*').map(fold).join('*');
    const letters = key.replaceAll('*', '').length;
    if (letters < (key.includes('*') ? 8 : 5) || givers.some((g) => g.key === key)) continue;
    const t = titles.get(`${key}|${level}`) ?? titles.set(`${key}|${level}`, { key, level, letters, words: wordsOf(text.replace(LEVEL, '')), jobs: [] }).get(`${key}|${level}`);
    t.jobs.push(m);
  }
  return [...titles.values()];
}

/** The one job a title belongs to, or null. Copies with the same title and giver are one job. */
function jobFor(text, giver, titles) {
  const level = LEVEL.exec(text)?.[1].toUpperCase() ?? null;
  const key = fold(text.replace(LEVEL, ''));
  const close = titles.filter((t) => t.key.includes('*') ? t.letters >= key.length * 0.35 : near(t.key.length, key.length, 6)).map((t) => ({ t, d: apart(t.key, key) }));
  const [best] = close.filter(({ t, d }) => t.level === level && d <= (level ? 0 : slips(t.letters))).sort((a, b) => a.d - b.d || b.t.letters - a.t.letters);
  if (!best) return null;
  const rival = ({ t, d }) => t !== best.t && (t.level === level || !level) && d < best.d + LEAD + 1 && !(best.d === 0 && t.letters <= best.t.letters && (d > 0 || t.letters < best.t.letters));
  // A blank takes any text, so also a badly read title that says exactly what the other one leaves open. Then half of what it says more has to be there.
  const exact = ({ t, d }) => t.level === level && t.letters > best.t.letters && d <= Math.min(slips(t.letters) + LEAD, (t.letters - best.t.letters) / 2) && apart(best.t.key, t.key) === 0;
  // The end of a name can pass for a word of the title: "Avery, high risk" is not "very high risk". So no other title may fit better word by word.
  const read = text.replace(LEVEL, '').split(/\s+/).map(fold).filter(Boolean);
  const wrong = inWords(best.t.words, read);
  const better = ({ t, d }) => t.level === level && d <= slips(t.letters) && inWords(t.words, read) < wrong;
  if (wrong > slips(best.t.letters) || close.some((c) => rival(c) || exact(c) || better(c))) return null;
  const jobs = giver ? best.t.jobs.filter((m) => [m.giver, m.faction].some((name) => fold(name) === giver.key)) : best.t.jobs;
  if (new Set(jobs.map((m) => m.faction ?? m.giver ?? '')).size !== 1) return null;
  return (jobs.find((m) => !m.off) ?? jobs[0]).uuid;
}

function readJobs({ lines, words, rows, titles, givers, screen }) {
  const jobs = new Set();
  const unsure = [];
  // How much the text leans, from every row that is long enough. Letters like "p" and "a" only change one of a word's two edges, so the other one tells.
  const leans = rows.map((r) => [r[0], r.at(-1)]).filter(([a, b]) => center(b) - center(a) > a.h * 6)
    .map(([a, b]) => { const [top, bottom] = [b.y - a.y, b.y + b.h - (a.y + a.h)]; return { y: mid(a), by: (Math.abs(top) < Math.abs(bottom) ? top : bottom) / (center(b) - center(a)) }; });
  const said = words.filter((w) => statusOf(w.text));
  const statuses = said.filter((w) => statusOf(w.text).done);
  // A title that nearly touches the word was read as one line with it.
  const rest = lines.flatMap((l) => {
    const s = statuses.find((w) => near(mid(w), mid(l), l.h * 0.5) && w.x >= l.x && right(w) <= right(l) + 2);
    if (!s) return [l];
    const text = l.text.slice(0, l.text.lastIndexOf(s.text)).trim();
    return text ? [{ ...l, text, w: s.x - l.x }] : [];
  });
  const titleOf = (rows) => rows.map((l) => l.text).join(' ');
  /** The height of a row at the place of the word `s` to the right of it. The page is seen at an angle, so rows lean, and not everywhere the same. */
  const levelAt = (s) => {
    const around = leans.filter((r) => near(r.y, mid(s), s.h * 6)).map((r) => r.by);
    const lean = around.length ? median(around) : 0;
    return (l) => mid(l) + lean * (center(s) - center(l));
  };
  /**
   * The job whose rows stand beside the word `s`. Those of a card in the list end with who gives the job. The word is at half the height of its rows and no
   * two rows are further apart or closer than usual. If that isn't so, one is cut off, was not read or belongs to another card, and the rest can be the title of
   * another job.
   */
  const jobIn = (rows, s, level, open) => {
    const whole = near((level(rows[0]) + level(rows.at(-1))) / 2, mid(s), s.h * 0.5) && rows.every((l, i) => !i || near(level(l) - level(rows[i - 1]), s.h * 1.7, s.h * 0.7));
    if (!whole) return null;
    if (open) return jobFor(titleOf(rows), null, titles);
    return rows.length > 1 ? jobFor(titleOf(rows.slice(0, -1)), nearest(rows.at(-1).text, givers), titles) : null;
  };
  // The same words can stand in a browser or in notes, but not under these tabs.
  const tabs = TABS.flatMap((name) => lines.filter((l) => says(l, name)).map((l) => ({ ...l, name })));
  const here = tabs.some((a) => tabs.some((b) => a.name !== b.name && near(mid(a), mid(b), a.h * 1.5)));
  const details = rest.filter((l) => says(l, 'Details'));
  let unread = 0;
  for (const s of here && details.length === 1 ? statuses : []) {
    const [d] = details;
    const open = s.x > d.x;
    if (open && s.y > d.y) continue; // a word in the text of the job
    if (said.some((w) => w !== s && near(w.x, s.x, s.w) && near(mid(w), mid(s), s.h * 2))) { unread++; continue; } // two words beside one job
    const level = levelAt(s);
    const beside = rest.filter((l) => l.x < s.x && right(l) <= s.x + s.h && near(level(l), mid(s), s.h * 2.9) && (open ? near(l.x, d.x, l.h * 1.5) && l.y < d.y : true));
    const edge = Math.min(...beside.map((l) => l.x));
    const inColumn = (l) => near(l.x, edge, l.h * 1.5);
    const block = beside.filter(inColumn).sort((a, b) => mid(a) - mid(b));
    // A row right above or below them belongs to the same card, so these are not all of its rows.
    const more = rest.some((l) => inColumn(l) && !block.includes(l) && [block[0], block.at(-1)].some((b) => near(level(l), level(b), s.h * 2.4)));
    const id = block.length && !more ? jobIn(block, s, level, open) : null;
    if (id) jobs.add(id);
    else if (open && block.length) unsure.push({ text: titleOf(block), why: 'No single job with that title.' });
    else unread++;
  }
  // The note over the game stands at the top, in the middle of the screen. Anywhere else somebody wrote it, in the chat or in notes of his own.
  const isNote = (l) => !!screen && near(center(l), center(screen), screen.w * 0.05) && near(mid(l), screen.y + screen.h * 0.14, screen.h * 0.06);
  for (const l of lines) {
    const title = isNote(l) && /^(?:\S{1,2}\s+)?contract complete\s*[:;.,]?\s+(.{5,})$/i.exec(l.text)?.[1];
    if (!title) continue;
    const id = jobFor(title, null, titles);
    if (id) jobs.add(id); else unsure.push({ text: title, why: 'No single job with that title.' });
  }
  if (unread) unsure.push({ text: `${unread} finished ${unread === 1 ? 'job' : 'jobs'} in the list`, why: 'Open them one by one. The large title is easier to read.' });
  return { here, history: statuses.length > 0 || lines.some((l) => says(l, 'Abandoned')), jobs: [...jobs], unsure };
}

// --- Money and CrimeStat ---

const DOCK = ['Home', 'Health', 'Comms', 'Contracts', 'Maps', 'Journal', 'Assets', 'Rep', 'Wallet', 'Landing', 'Vehicles'].map(fold);
const BALANCE = ['Your Balance', 'Current Balance', 'Your Current Balance'];
const WALLET = ['The Trade You Trust', 'Sending To', 'Transaction Successful'];

/**
 * The balance stands at the left end of the bar with the buttons for the pages, and that bar is there on every page. Measured in steps from one button to
 * the next, its place and the width of its digits are always the same. So a digit that got lost shows, and no other number can be taken for it.
 */
function sumOnBar(buttons, words) {
  const sums = new Set();
  for (const a of buttons) {
    const row = buttons.filter((b) => near(mid(a), mid(b), a.h * 1.5));
    const b = row.find((x) => x.n >= a.n + 3) ?? row.findLast((x) => x.n === a.n + 2);
    if (row[0] !== a || !b) continue;
    const stepOf = (p, q) => (center(q) - center(p)) / (q.n - p.n);
    const step = stepOf(a, b);
    if (step < a.h * 7 || step > a.h * 12) continue;
    // The buttons nearest to it tell where the sum begins. Seen at an angle the steps change along the bar, so the far ones have to agree.
    const begins = [center(a) - (a.n + 2.44) * step];
    const [last, before] = [row.at(-1), row.findLast((x) => x.n <= row.at(-1).n - 3)];
    const wideRow = last.n - a.n >= 5;
    if (wideRow && last !== b) begins.push(begins[0] + ((stepOf(before, last) - step) / (last.n + before.n - a.n - b.n)) * (a.n + 2.44) * (b.n + 2.44));
    const lean = (mid(last) - mid(a)) / (center(last) - center(a));
    for (const w of words) {
      const digits = w.text.replace(/[.,]/g, '');
      const wide = digits.length * 0.12 + Math.floor((digits.length - 1) / 3) * 0.04;
      // The reader can cut a sum at a comma. Then the comma or the rest of it stands to the right.
      const cut = !/^\d(?:.*\d)?$/.test(w.text) || words.some((o) => o !== w && /\d/.test(o.text) && near(mid(o), mid(w), w.h * 0.5) && o.x > w.x && o.x < right(w) + step);
      if (/^\d+$/.test(digits) && !cut && begins.every((x) => near(w.x, x, step * (wideRow ? 0.1 : 0.06))) && near(mid(w), mid(a) + lean * (center(w) - center(a)) - step * 0.2, step * 0.1) && near(w.w, wide * step, step * 0.05)) sums.add(Number(digits));
    }
  }
  return sums;
}

/** `again` holds more readings of the same place, because a wrong digit doesn't show: two have to agree and none may say another sum. */
function readMoney({ lines, words, again }) {
  const buttons = words.map((w) => ({ ...w, n: DOCK.indexOf(fold(w.text)) })).filter((w) => w.n >= 0).sort((a, b) => a.n - b.n);
  const sums = [words, ...(again ?? [])].flatMap((reading) => [...sumOnBar(buttons, reading)]);
  const tell = (why) => ({ money: null, unsure: [{ text: 'Your money', why }] });
  if (new Set(sums).size > 1) return tell('The amount could not be read for sure. Try again.');
  if (sums.length) return { money: again && sums.length < 2 ? null : sums[0], unsure: [] };
  // Terminals round it or leave out the commas, so nothing would tell that a digit is missing.
  if (lines.some((l) => BALANCE.some((name) => says(l, name)))) return tell('Open your mobiGlas and press the key again. The exact amount stands at the bottom left.');
  return { money: null, unsure: [] };
}

/** The number stands in a badge right above the word. The badge itself comes out as brackets, and a zero as an "o". Without a bracket it can be any number. */
function readCrime({ lines }) {
  const word = lines.find((l) => ['crimestat', 'crime'].includes(l.text.toLowerCase().replace(/[^a-z]/g, '')));
  if (!word) return { crime: null, unsure: [] };
  const above = lines.filter((l) => near(center(l), center(word), word.w * 0.5) && l.y + l.h < word.y + word.h * 0.3 && word.y - (l.y + l.h) < word.h * 3);
  const [digit] = above.length === 1 ? /^[([{]\s*[0-5oO]\s*[)\]},.]*$|^[0-5]\s*[)\]}][.,]?$/.exec(above[0].text.trim()) ?? [] : [];
  const crime = digit == null ? null : Number(digit.replace(/o/i, '0').replace(/\D/g, ''));
  return { crime, unsure: crime == null ? [{ text: 'Your CrimeStat', why: 'The number in the badge could not be read.' }] : [] };
}

/** `tracks` and `missions` are the ladders and jobs the helper knows. */
function createPages({ tracks, missions }) {
  const orgs = [...Map.groupBy(tracks, (t) => t.faction)].map(([name, own]) => ({ name, own, key: fold(name) }));
  const everyRank = [...new Set(tracks.flatMap((t) => t.ranks.map((r) => fold(r.name)))), ...[...LOW, ...FIRST].map((e) => e.key)].filter((key, i, all) => key && all.indexOf(key) === i).map((key) => ({ key }));
  const inGuild = new Set(tracks.flatMap((t) => t.members ?? []));
  const givers = [...new Set([...missions.values()].flatMap((m) => [m.giver, m.faction]).filter(Boolean).map(fold))].map((key) => ({ key }));
  let titles = null;

  /**
   * `lines`, `words` and `bars` are what the text reader found on the whole screen, and `screen` is where that is: { x, y, w, h }. `again` are more readings
   * of the corner with the money, each like `words`. Without any the first one has to do.
   */
  function read({ lines = [], words = [], bars = [], screen = null, again = null }) {
    titles ??= titlesOf(missions, givers);
    const wordsIn = (reading) => reading.filter((row) => row.length).map((row) => row.map(([text, x, y, w, h]) => ({ text, x, y, w, h })));
    const rows = wordsIn(words);
    const seen = { lines, screen, orgs, everyRank, inGuild, titles, givers, rows, words: rows.flat(), again: again?.map((reading) => wordsIn(reading).flat()), bars: bars.map(([x, y, w, bright, mark]) => ({ x, y, w, bright, mark })) };
    const [rep, jobs, money, crime] = [readRanks(seen), readJobs(seen), readMoney(seen), readCrime(seen)];
    const page = rep.here ? 'reputation' : jobs.here ? (jobs.history ? 'history' : 'contracts') : lines.some((l) => WALLET.some((name) => says(l, name))) ? 'wallet' : null;
    return { page, ranks: rep.ranks, jobs: jobs.jobs, money: money.money, crime: crime.crime, unsure: [...rep.unsure, ...jobs.unsure, ...money.unsure, ...crime.unsure] };
  }
  /**
   * Is it the page with the ranks that the mouse rests on? `lines` are only what stands around it. A tab or a rank gives it away together with one more name from it, or three organizations. Says which, or ''.
   * The list of contracts has organizations as well, so this is only a reason to look at the whole of it.
   */
  function signs(lines) {
    const names = (list, prefix) => new Set(lines.map((l) => nearest(l.text, list)?.key).filter(Boolean).map((key) => prefix + key));
    const [tabs, own, ranks] = [['Career', 'Dossier'].filter((name) => lines.some((l) => says(l, name))), names(orgs, 'o:'), names(everyRank, 'r:')];
    const its = tabs.length + ranks.size;
    return (its && its + own.size >= 2) || own.size >= 3 ? [...tabs, ...own, ...ranks].sort().join(' ') : '';
  }
  return { read, signs };
}

module.exports = { createPages, fold, nearest, says };
