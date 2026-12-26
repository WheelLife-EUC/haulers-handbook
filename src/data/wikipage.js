'use strict';
// Reads a page of the Star Citizen Wiki as plain text: headed sections with one line per paragraph, "- " or "1. " in front of the items
// of a list, and small tables row by row. Only text comes out, never markup, and what is no text for a reader stays out.

const words = (text) => new Set(text.split(' '));
const EMPTY = words('area base br col embed hr img input link meta source track wbr'); // tags without an inside
const RAW = words('script style textarea title'); // what stands in these is no markup
const BLOCK = words('address article aside blockquote caption center dd details div dl dt fieldset figure footer h1 h2 h3 h4 h5 h6 header hr li main ol p pre section summary table tbody td tfoot th thead tr ul');
const TABLE = words('table thead tbody tfoot tr td th caption');
/** Crossed out means it no longer holds, so that is left out like the pictures and the buttons. */
const OUT = words('audio button canvas del figure form iframe noscript object picture s script select strike style svg template textarea video');
const OUT_CLASS = /^(?:autonumber|catlinks|error|hatnote|metadata|mw-(?:cite-backlink|editsection|empty-elt|references-wrap)|nomobile|noexcerpt|noprint|printfooter|references?|reflist|sidebar|sortkey|template-spoilerbox-details|thumb|toc)$|gallery|infobox|mbox|navbox|prevnext/;
const HEADING = /^h[1-6]$/;

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', bull: '•', middot: '·',
  deg: '°', plusmn: '±', times: '×', divide: '÷', minus: '−', frac12: '½', frac14: '¼', frac34: '¾', sup2: '²', sup3: '³', micro: 'µ', copy: '©', reg: '®', trade: '™', euro: '€', pound: '£', larr: '←', rarr: '→', uarr: '↑', darr: '↓',
};
const letter = (n) => (n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : '\ufffd');
const decode = (text) => text.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+\d*));/gi, (all, n, x, name) => (n ? letter(Number(n)) : x ? letter(parseInt(x, 16)) : NAMED[name] ?? all));
/** Letters nobody sees, among them those that turn the direction of the text around. */
const HIDDEN = /[\u0001-\u0008\u000b\u000e-\u001f\u007f\u00ad\u200b\u200c\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g;
const tidy = (text) => text.replace(HIDDEN, '').replace(/\s+/g, ' ').trim();
/** Stands for a formula: without its fraction bars that would say something wrong. */
const FORMULA = '(formula)';
const RAISED = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '−': '⁻' };
/** Without this 10 to the power of 6 would read as 106. */
const raised = (text) => (/^[\d+−-]+$/.test(text) ? [...text].map((c) => RAISED[c]).join('') : text);

const TAG = /<(\/?)([a-z][^\s/>]*)/iy;
const ATTRIBUTE = /[\s/]*([^\s/>=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/y;
/** The markup from `at` on as a row of pieces: { text }, { open, attrs } and { close }. */
function* pieces(html, at) {
  while (at < html.length) {
    const next = html.indexOf('<', at);
    if (next !== at) yield { text: html.slice(at, next < 0 ? undefined : next) };
    if (next < 0) return;
    const past = (what, from) => { const end = html.indexOf(what, from); return end < 0 ? html.length : end + what.length; };
    TAG.lastIndex = next;
    const m = TAG.exec(html);
    if (!m) {
      if (html.startsWith('<!--', next)) at = past('-->', next + 4);
      else if (/[!?/]/.test(html[next + 1] ?? '')) at = past('>', next);
      else { yield { text: '<' }; at = next + 1; }
      continue;
    }
    const tag = m[2].toLowerCase();
    if (m[1]) { yield { close: tag }; at = past('>', TAG.lastIndex); continue; }
    const attrs = {};
    ATTRIBUTE.lastIndex = TAG.lastIndex;
    let end = TAG.lastIndex;
    for (let a = ATTRIBUTE.exec(html); a; a = ATTRIBUTE.exec(html)) { attrs[a[1].toLowerCase()] ??= a[2] ?? a[3] ?? a[4] ?? ''; end = ATTRIBUTE.lastIndex; }
    at = past('>', end);
    if (RAW.has(tag)) { const stop = new RegExp(`</${tag}`, 'gi'); stop.lastIndex = at; at = past('>', stop.exec(html)?.index ?? html.length); continue; }
    yield { open: tag, attrs };
  }
}

const isOut = (tag, attrs) => OUT.has(tag) || 'hidden' in attrs || attrs['aria-hidden'] === 'true' || /display\s*:\s*none/i.test(attrs.style ?? '')
  || (attrs.class ?? '').split(/\s+/).some((c) => OUT_CLASS.test(c)) || (tag === 'nav' && !/tabber/.test(attrs.class ?? ''));

// --- Tables ---
const SMALL = 100; // cells with something in them; more than that is no longer reading
const WIDEST = 300; // no table has more columns than this, whatever its cells claim
const LONGEST = 1000; // rows; a longer one is left out unread
/** What stands in a cell when there is nothing to say. */
const NOTHING = /^(?:n\/?a|tb[ad]|[-–—?]+)$/i;
const NUMBER = /^[+−-]?\d[\d.,]*$/;
const inWords = (text) => text.replace(NOTHING, '').replace(/^[✓✔☑]\ufe0f?$/, 'yes').replace(/^[✗✘✕❌☒]\ufe0f?$/, 'no');
const ended = (text) => /[.:;,!?…]["'”’)]*$/.test(text);
const joined = (lines) => lines.reduce((all, line) => `${all}${!all ? '' : ended(all) ? ' ' : ', '}${line}`, '');

/** Every place in the table with the cell that covers it, so a cell over three rows stands in all three. */
function grid(rows) {
  const out = rows.map(() => []);
  rows.forEach((row, y) => {
    let x = 0;
    for (const cell of row) {
      while (out[y][x]) x++;
      for (let j = y; j < Math.min(y + cell.tall, rows.length); j++) for (let i = x; i < Math.min(x + cell.wide, WIDEST); i++) out[j][i] ??= cell;
      x += cell.wide;
    }
  });
  return out;
}

/** "- Walk forward: W", with what is counted in front if those are bare numbers, and where there are more columns "- Cormack. Speed: High. Cost: Moderate." */
function tableLines({ caption, rows }) {
  const title = joined(caption);
  const leftOut = (n) => [`(${title ? `The table "${title}"` : 'A table'} with ${n} rows is left out here. It is on the wiki page.)`];
  if (rows.length > LONGEST) return leftOut(rows.length);
  const out = [];
  let names = [];
  let above = false; // was the row before this one a row of headings?
  let body = [];
  for (const row of grid(rows.filter((r) => r.length))) {
    const cells = Array.from(row, (c) => ({ ...c, text: inWords(joined(c?.lines ?? [])) }));
    const heads = row.length > 1 && new Set(row).size > 1 && (cells.every((c) => c.head) || (!names.length && !body.length && cells.every((c) => c.text && c.bold === c.text)));
    if (heads) names = cells.map((c, x) => (above && names[x] !== c.text ? tidy(`${names[x] ?? ''} ${c.text}`) : c.text));
    else if (row.length > 1 && new Set(row).size === 1) body.push(cells[0].text); // one cell over the whole width
    else if (cells[0]?.text || !cells[0]?.struck) body.push(cells);
    above = heads;
  }
  const said = (row, x) => row[x]?.text ?? '';
  const full = () => body.filter(Array.isArray);
  const columns = Array.from({ length: Math.max(0, ...full().map((r) => r.length)) }, (_, x) => x).filter((x) => full().some((r) => said(r, x)));
  if (!columns.length && !body.some((r) => r && !Array.isArray(r))) return []; // pictures only
  const size = () => full().reduce((n, r) => n + columns.filter((x) => said(r, x)).length, 0);
  if (title) out.push(ended(title) ? title : `${title}:`);
  let more = 0;
  if (size() > SMALL && columns.length > 2) { // of a long list, the rows that end in an explanation
    const some = full().filter((r) => said(r, columns.at(-1)).includes(' '));
    more = full().length - some.length;
    body = some;
  }
  if (size() > SMALL || (more && !body.length)) return leftOut(full().length + more);
  const counts = columns.length === 2 && names[columns[1]];
  if (counts && full().filter((r) => NUMBER.test(said(r, columns[1]))).length > full().length / 2) out.push(`${counts}:`);
  for (const row of body) {
    if (!Array.isArray(row)) { if (row) out.push(row); continue; }
    const [first, ...rest] = columns.map((x) => [names[x] ?? '', said(row, x)]).filter(([, text]) => text);
    if (!first) continue;
    const name = /^\d+$/.test(first[1]) && first[0] ? `${first[0]} ${first[1]}` : first[1];
    if (!rest.length) out.push(`- ${name}`);
    else if (columns.length === 2 || !rest.every(([head]) => head)) out.push(`- ${name}${ended(name) ? '' : ':'} ${rest.map(([, text]) => text).join(', ')}`);
    else out.push(`- ${name}${ended(name) ? '' : '.'} ${rest.map(([head, text]) => `${head}: ${text}${ended(text) ? '' : '.'}`).join(' ')}`);
  }
  if (more) out.push(`(${more} more rows have nothing under "${names[columns.at(-1)]}". They are on the wiki page.)`);
  return out;
}

// --- The page ---
const DEEPEST = 6; // steps a list goes in, however many lists it stands in
/** The text part of a page as [{ level, heading, text }]. */
function readText(html) {
  const sections = [];
  const begin = (level, heading) => sections.push({ level, heading, lines: [] });
  begin(1, null);
  const around = []; // the elements the current place is in, outermost first
  const lists = []; // for each list we are in, the number of the next item, or null for one without numbers
  const tabs = []; // for each set of tabs we are in, the level of the section it stands in
  const labels = new Map(); // what is written on a tab
  let left = null; // the element that is being left out
  let table = null; // the table being read, with `deeper` for how many tables inside it we are in
  let into = null; // where lines go instead of the section: a cell, a heading, the name on a tab
  let line = '';
  let mark = ''; // what the next line begins with
  let linked = -1; // where in the line the last link ended

  function endLine() {
    const text = tidy(line);
    line = '';
    const lines = into ?? sections.at(-1).lines;
    if (!text || (text === FORMULA && lines.at(-1) === FORMULA)) return;
    if (into) return lines.push(text);
    lines.push(mark + text);
    mark = '';
  }
  /** The mark of the next item in the list we are in. */
  function nextMark() {
    const n = lists.at(-1);
    if (n != null) lists[lists.length - 1]++;
    return `${'  '.repeat(Math.min(lists.length - 1, DEEPEST))}${n == null ? '-' : `${n}.`} `;
  }
  /** Until the element ends, its lines are kept apart. */
  const collect = (el, lines) => { endLine(); Object.assign(el, { lines, back: into }); into = lines; };

  function enter(el) {
    const { tag, attrs } = el;
    const has = (name) => (attrs.class ?? '').split(/\s+/).includes(name);
    if (isOut(tag, attrs)) {
      left = el;
      if ((tag === 's' || tag === 'del' || tag === 'strike') && into?.cell) into.cell.struck = true;
      return;
    }
    if (tag === 'math') { line += `${/[\s(]$/.test(line) ? '' : ' '}${FORMULA}`; left = el; return; }
    if (BLOCK.has(tag)) endLine();
    if (tag === 'sup') { el.from = line.length; return; }
    if (tag === 'a' && line && linked === line.length) line += ' ';
    if (has('tabber')) tabs.push((el.tabs = sections.at(-1).level));
    else if (has('tabber__tab')) collect(el, []);
    else if (has('tabber__panel') && tabs.length && !into) begin(tabs.at(-1) + 1, labels.get(attrs['aria-labelledby']) || null);
    else if (HEADING.test(tag) && !into) { el.level = Math.max(2, Number(tag[1])); collect(el, []); }
    else if (tag === 'ul' || tag === 'ol') { el.list = true; lists.push(tag === 'ol' ? Number(attrs.start) || 1 : null); }
    else if (tag === 'li' && !into && lists.length) mark = nextMark();
    else if (tag === 'dt' && around.at(-2)?.tag === 'dl') around.at(-2).words = true;
    else if (tag === 'dd' && !into && around.at(-2)?.words) { el.list = true; lists.push(null); mark = nextMark(); } // what a word means stands under it
    else if (tag === 'table') { if (table) table.deeper++; else table = { caption: [], rows: [], deeper: 0 }; }
    else if (table && !table.deeper) {
      if (tag === 'tr') table.rows.push([]);
      if (tag === 'caption') collect(el, table.caption);
      if (tag === 'td' || tag === 'th') {
        const cell = { head: tag === 'th', lines: [], wide: Math.min(Number(attrs.colspan) || 1, WIDEST), tall: Number(attrs.rowspan) || 1, struck: false };
        cell.lines.cell = cell;
        if (!table.rows.length) table.rows.push([]);
        table.rows.at(-1).push(cell);
        collect(el, cell.lines);
      }
    }
  }
  function leave(el) {
    if (left) { if (el === left) left = null; return; }
    if (BLOCK.has(el.tag) || el.lines) endLine();
    if (el.lines) into = el.back;
    if (el.from != null && line.length - el.from < 12) line = line.slice(0, el.from) + raised(line.slice(el.from));
    if (el.level && el.lines.length) begin(el.level, el.lines.join(' '));
    if (el.attrs.class && el.lines && !el.level && el.attrs.role === 'tab') labels.set(el.attrs.id, el.lines.join(' '));
    if (el.tag === 'a') linked = line.length;
    if (el.tag === 'b' && into?.cell && !into.length) into.cell.bold = tidy(line);
    if (el.list) lists.pop();
    if (el.tabs != null) { tabs.pop(); if (!into) begin(el.tabs, null); }
    if (el.tag === 'li' || el.tag === 'dd') mark = '';
    if (el.tag === 'table' && table) {
      if (table.deeper) table.deeper--;
      else { const lines = tableLines(table); table = null; mark = ''; (into ?? sections.at(-1).lines).push(...lines); }
    }
  }
  /** Ends everything down to the element meant. A stray end changes nothing, and inside a cell it can't end what is around the table. */
  function close(tag) {
    let i = around.length - 1;
    while (i >= 0 && around[i].tag !== tag) { if (!TABLE.has(tag) && /^(?:table|td|th|caption)$/.test(around[i].tag)) return; i--; }
    if (i >= 0) while (around.length > i) leave(around.pop());
  }

  const start = html.lastIndexOf('<', html.indexOf('id="mw-content-text"'));
  const foot = html.indexOf('class="printfooter"', start);
  for (const p of pieces(foot < 0 ? html : html.slice(0, html.lastIndexOf('<', foot)), start)) {
    if (p.text != null) { if (!left) line += decode(p.text); }
    else if (p.close) { close(p.close); if (!around.length) break; }
    else if (p.open === 'br' || p.open === 'hr') { if (!left) endLine(); }
    else if (!EMPTY.has(p.open)) { const el = { tag: p.open, attrs: p.attrs }; around.push(el); if (!left) enter(el); }
  }
  while (around.length) leave(around.pop()); // a page that broke off
  return sections.map(({ level, heading, lines }) => ({ level, heading, text: lines.join('\n') }));
}

/** What the page says about itself in its head. */
function about(html) {
  const head = html.slice(0, Math.max(html.indexOf('</head>'), 0));
  const of = (tag, name, value) => { const m = [...head.matchAll(new RegExp(`<${tag}\\s[^>]*>`, 'g'))].find((x) => x[0].includes(name)); return decode(new RegExp(`\\s${value}="([^"]*)"`).exec(m?.[0] ?? '')?.[1] ?? ''); };
  return { url: of('link', 'rel="canonical"', 'href') || null, edited: Date.parse(of('meta', '"article:modified_time"', 'content')) || null, outdated: /"wgCategories":\[[^\]]*"Pages with outdated information"/.test(head) };
}

/** A page: where it is, when it was last changed (null when it doesn't say), whether the wiki itself marks it as out of date, and its text. */
const readPage = (html) => ({ ...about(html), sections: html.includes('id="mw-content-text"') ? readText(html).filter((s) => s.heading || s.text) : [] });

module.exports = { readPage };
