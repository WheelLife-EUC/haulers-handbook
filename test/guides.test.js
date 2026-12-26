const test = require('node:test');
const assert = require('node:assert/strict');
const { GUIDES, guideUrl, fetchGuide, pieces, CREDIT, LICENCE } = require('../src/data/guides');
const { readPage } = require('../src/data/wikipage');
const { okLink } = require('../src/links');
const { gearStats } = require('../src/data/gear');
const { slimStatus } = require('../src/data/status');
const { make } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');

/** A page as the wiki sends it, with the things around the text that nobody wants to read. */
const page = (text, head = '') => `<!DOCTYPE html>
<html class="client-nojs"><head><meta charset="UTF-8"><title>X - Star Citizen Wiki</title>
<script>RLCONF={"wgPageName":"X","wgCategories":["Guides"]};document.write("<p>no</p>");</script><style>.mw-parser-output .infobox{color:red}</style>${head}</head>
<body><header><a href="/">Home</a></header><h1 id="firstHeading">X</h1><div id="contentSub">From the wiki</div>
<div id="mw-content-text" class="mw-body-content"><div class="mw-content-ltr mw-parser-output" lang="en" dir="ltr">${text}</div><div class="printfooter">Retrieved from "x"</div></div>
<footer>This page was last edited on 1 June 2026.</footer></body></html>`;
const h = (n, text) => `<div class="mw-heading mw-heading${n}"><h${n} id="x">${text}</h${n}><span class="mw-editsection"><a href="/index.php?title=X&amp;action=edit"><span>edit</span></a></span></div>`;
/** What the reader makes of a piece of a page, as [level, heading, text] for each section with something in it. */
const read = (text) => readPage(page(text)).sections.filter((s) => s.heading || s.text).map((s) => [s.level, s.heading, s.text]);
/** The text alone, for pieces without a heading. */
const plain = (text) => read(text).map((s) => s[2]).join('\n');

test('a wiki page becomes headed sections with one line per paragraph', () => {
  assert.deepEqual(read(`<section><p>Intro <b>line</b> with a <a href="/Link" title="Link">link</a>.
</p><p>Second
line.</p></section><section>${h(2, '<span>Finding</span> salvage')}<div><p>Use your scanner.<br>Ping often.</p>${h(3, 'By hand')}<p>Cut.</p></div></section>`), [
    [1, null, 'Intro line with a link.\nSecond line.'], [2, 'Finding salvage', 'Use your scanner.\nPing often.'], [3, 'By hand', 'Cut.'],
  ]);
  assert.deepEqual(read(''), []);
  assert.deepEqual(readPage('<html><body><p>Just a moment…</p></body></html>').sections, [], 'a page without the wiki\'s text part has no text');
});
test('items of a list keep their marks, and lists inside lists step in', () => {
  assert.equal(plain('<p>Bring:</p><ul><li>a <i>gun</i></li><li>food\n<ul><li>water</li><li>a bar</li></ul></li></ul><ol><li>Go.</li><li><p>Come back.</p></li></ol><p>Done.</p>'),
    'Bring:\n- a gun\n- food\n  - water\n  - a bar\n1. Go.\n2. Come back.\nDone.');
  assert.equal(plain('<ol start="4"><li>Four</li><li></li><li>Six</li></ol><dl><dd>Only moved in.</dd></dl>'), '4. Four\n6. Six\nOnly moved in.');
  assert.equal(plain('<dl><dt>Fine</dt><dd>Nothing hurts.</dd><dt>Hurt</dt><dd>Less health.<ul><li>Arms shake.</li></ul></dd><dd>A bed helps.</dd></dl><p>On.</p>'),
    'Fine\n- Nothing hurts.\nHurt\n- Less health.\n  - Arms shake.\n- A bed helps.\nOn.', 'what a word means stands under it');
});
test('everything that is no text for a reader stays out', () => {
  for (const [what, html] of Object.entries({
    'references': 'word<sup id="cite_ref-1" class="reference"><a href="#cite_note-1"><span class="cite-bracket">[</span>1<span class="cite-bracket">]</span></a></sup>',
    'the list of references': 'word<div class="mw-references-wrap"><ol class="references"><li><span class="mw-cite-backlink">↑</span> Somebody</li></ol></div>',
    'edit links': 'word<span class="mw-editsection">[<a href="/x">edit</a>]</span>',
    'infoboxes': '<details class="infobox floatright"><summary>Quick facts:</summary><div class="infobox__content">Active</div></details>word',
    'notices': '<div class="t-mbox t-mbox--notice noexcerpt" role="note">This article is a stub.</div>word',
    'galleries': 'word<ul class="gallery mw-gallery-packed"><li>A ship</li></ul><div class="template-gallery citizen-overflow"><p>Another</p></div>',
    'pictures and what is written under them': '<figure><img src="x.png" alt="A map"><figcaption>Map of it</figcaption></figure>word<img alt="icon">',
    'navigation': '<nav><a href="/a">Guides</a></nav><div class="navbox"><table><tr><td>All ships</td></tr></table></div><div id="toc" class="toc"><ul><li>1 Basics</li></ul></div><div class="template-prevnext"><div>Alpha 4.10.3</div></div>word',
    'scripts and styles': '<style data-mw-deduplicate="r1">.keyboard-key{border:1px}</style>word<script>if (1 < 2) document.write("<b>x</b>");</script><link rel="mw-deduplicated-inline-style" href="mw-data:x"/><!-- a > note <b> -->',
    'sound': 'word<audio controls><a href="https://starcitizen.tools/File:X.mp3">https://starcitizen.tools/File:X.mp3</a></audio>',
    'what is hidden': '<span style="display: none">sort key</span>word<span hidden>more</span><span aria-hidden="true">icon</span><span class="sortkey">00012</span>',
    'buttons of a spoiler box': '<div class="template-spoilerbox"><details class="template-spoilerbox-details"><summary>Reveal spoiler</summary></details><div class="template-spoilerbox-content">word</div></div>',
    'loose numbers of links': 'word <a class="external autonumber" href="https://x">[1]</a>',
  })) assert.equal(plain(html), 'word', what);
  assert.equal(plain('<p>Set the limit. <s>0 means no limit.</s></p>'), 'Set the limit.', 'what the wiki has crossed out no longer holds');
});
test('small tables are read row by row', () => {
  const keys = '<table class="wikitable"><caption>On-foot controls</caption><tbody><tr><th>Control</th><th>Binding</th></tr><tr><td>Walk forward</td><td><kbd class="keyboard-key">W</kbd></td></tr><tr><td>Look around</td><td>Hold <kbd>Z</kbd></td></tr></tbody></table>';
  assert.equal(plain(keys), 'On-foot controls:\n- Walk forward: W\n- Look around: Hold Z');
  assert.equal(plain('<table><tr><th>Thing</th><th>Merits (4.7)</th></tr><tr><td>Hadanite</td><td>682.5</td></tr><tr><td>Food</td><td>worthless</td></tr><tr><td>Aphorite</td><td>43.7</td></tr></table>'), 'Merits (4.7):\n- Hadanite: 682.5\n- Food: worthless\n- Aphorite: 43.7', 'numbers say what they count');
  assert.equal(plain('<table><tr><th colspan="2">Keys in zero gravity.</th></tr><tr><td>Up</td><td>Space</td></tr></table>'), 'Keys in zero gravity.\n- Up: Space');
  assert.equal(plain('<table><tr><th>Method</th><th>Speed</th><th>Notes</th><th>Image</th></tr><tr><td>Cormack</td><td>High</td><td>Costs more.</td><td><img src="x"></td></tr><tr><td>Dinyx</td><td>Low</td><td></td><td></td></tr></table>'),
    '- Cormack. Speed: High. Notes: Costs more.\n- Dinyx. Speed: Low.', 'a column without text is dropped');
  assert.equal(plain('<table><tr><th>Level</th><th>Title</th><th>XP</th></tr><tr><td>1</td><td>New Customer</td><td>340</td></tr></table>'), '- Level 1. Title: New Customer. XP: 340.', 'a bare number says what it counts');
  assert.equal(plain('<table><tr><th>Place</th><th>Type</th><th>About</th></tr><tr><td>Club</td><td>Bar</td><td>They call it "dull."</td></tr></table>'), '- Club. Type: Bar. About: They call it "dull."', 'no second stop after a quote');
  assert.equal(plain('<table><tr><td><b>Icon</b></td><td><b>Kind</b></td><td><b>About</b></td></tr><tr><td><img src="a"></td><td><b>Club</b></td><td>For <b>fun</b></td></tr><tr><td></td><td><b>Faith</b></td><td><b>One cause</b></td></tr></table>'), '- Club: For fun\n- Faith: One cause', 'a bold first row holds the headings');
  assert.equal(plain('<table><tr><td>ARC-L1</td></tr><tr><td>ARC-L2</td></tr></table>'), '- ARC-L1\n- ARC-L2');
  assert.equal(plain('<table><tr><th>Trade</th><th>Wants</th></tr><tr><td>Gun</td><td><ul><li>1x Rifle</li><li>5x Metal</li></ul></td></tr><tr><td>Hat</td><td>1x Cap<br>2x Pin</td></tr></table>'), '- Gun: 1x Rifle, 5x Metal\n- Hat: 1x Cap, 2x Pin');
});
test('cells that reach over several rows or columns count for each of them', () => {
  assert.equal(plain('<table><tr><th rowspan="2">Tool</th><th colspan="2">Price</th></tr><tr><th>Buy</th><th>Rent</th></tr><tr><td rowspan="2">Pyro RYT</td><td>499</td><td>50</td></tr><tr><td>412</td><td>40</td></tr></table>'),
    '- Pyro RYT. Price Buy: 499. Price Rent: 50.\n- Pyro RYT. Price Buy: 412. Price Rent: 40.');
  assert.equal(plain('<table><tr><td colspan="999999999">All</td></tr><tr><td rowspan="999999999">a</td><td>b</td></tr></table>'), 'All\n- a: b', 'absurd numbers do no harm');
});
test('a big table is left out, and the text says so', () => {
  const rows = (n, cells) => Array.from({ length: n }, (_, i) => `<tr>${cells(i).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('');
  const drives = `<table><caption>Drives</caption><tr><th>Drive</th><th>Size</th><th>Time</th></tr>${rows(58, (i) => [`Drive ${i}`, 'S1', '83.2'])}</table>`;
  assert.equal(plain(`<p>Before.</p>${drives}<p>After.</p>`), 'Before.\n(The table "Drives" with 58 rows is left out here. It is on the wiki page.)\nAfter.');
  const commands = `<table><tr><th>Command</th><th>Default</th><th>Description</th></tr>${rows(60, (i) => [`c_${i}`, '0', ''])}<tr><td>r_DisplayInfo</td><td>0</td><td>Shows the frame rate</td></tr><tr><td><s>r_Old</s></td><td>1</td><td>Removed</td></tr></table>`;
  assert.equal(plain(commands), '- r_DisplayInfo. Default: 0. Description: Shows the frame rate.\n(60 more rows have nothing under "Description". They are on the wiki page.)', 'of a long list the rows that explain something');
});
test('cells that only say there is nothing to say are left out, and links that touch are kept apart', () => {
  assert.equal(plain('<table><tr><th>Ship</th><th>Crew</th><th>Price</th><th>Rent</th></tr><tr><td>Golem</td><td>1</td><td>N/A</td><td>TBD</td></tr><tr><td>Mole</td><td>None</td><td>–</td><td>5</td></tr></table>'), '- Golem. Crew: 1.\n- Mole. Crew: None. Rent: 5.');
  assert.equal(plain('<p><a href="/a">Feedback forum</a><a href="/b">Ideas forum</a>, <a href="/c">ship</a>s</p>'), 'Feedback forum Ideas forum, ships');
});
test('a table without words leaves nothing behind, and signs in a cell are put in words', () => {
  assert.equal(plain('<p>one</p><table><caption>Pictures</caption><tr><th>Look</th><th>Back</th></tr><tr><td><img src="a"></td><td></td></tr></table><table></table><table><tr></tr></table><p>two</p>'), 'one\ntwo');
  assert.equal(plain('<table><tr><th>Drug</th><th>By pen</th><th>By beam</th></tr><tr><td>Hemozal</td><td>✓</td><td>✗</td></tr></table>'), '- Hemozal. By pen: yes. By beam: no.');
});
test('a table of ticks is read whole, however many of its places are empty', () => {
  const rows = Array.from({ length: 40 }, (_, i) => `<tr><td>Setting ${i}</td><td>${i % 2 ? '' : 'Affects'}</td><td></td><td>${i ? '' : 'Affects'}</td></tr>`).join('');
  const lines = plain(`<table><tr><th>Name</th><th>CPU</th><th>GPU</th><th>Looks</th></tr>${rows}</table>`).split('\n');
  assert.deepEqual([lines.length, lines[0], lines[1], lines[2]], [40, '- Setting 0. CPU: Affects. Looks: Affects.', '- Setting 1', '- Setting 2. CPU: Affects.']);
});
test('tabs become headings of their own, and what follows them does not belong to the last one', () => {
  const tabs = '<div class="tabber"><header class="tabber__header"><button></button><nav class="tabber__tabs" role="tablist"><a class="tabber__tab" role="tab" id="t-A-label" href="#t-A">On <b>foot</b></a><a class="tabber__tab" role="tab" id="t-B-label">Camera</a></nav></header><section class="tabber__section"><article class="tabber__panel" id="t-A" aria-labelledby="t-A-label"><p>Walk.</p></article><article class="tabber__panel" id="t-B" aria-labelledby="t-B-label"><p>Look.</p></article></section></div>';
  assert.deepEqual(read(`${h(2, 'Keys')}<p>Before.</p>${tabs}<p>After.</p>`), [[2, 'Keys', 'Before.'], [3, 'On foot', 'Walk.'], [3, 'Camera', 'Look.'], [2, null, 'After.']]);
});
test('special letters are read, and only text ever comes out', () => {
  assert.equal(plain('<p>Align &amp; Mine &lt;b&gt; &quot;x&quot; it&#039;s it&#x27;s it&apos;s 5&nbsp;SCU&#160;a &ndash; b&hellip; &madeup; AT&T &#8203;&#xFEFF;end&#x202E;</p>'), 'Align & Mine <b> "x" it\'s it\'s it\'s 5 SCU a – b… &madeup; AT&T end');
  assert.equal(plain('<p>&#0; &#99999999; &#xD800; ok &#</p>'), '\ufffd \ufffd \ufffd ok &#');
  assert.equal(plain('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>'), '<script>alert(1)</script>', 'this is text, and the screens put text in as text');
  assert.equal(plain('<p>&amp;lt;b&amp;gt;</p>'), '&lt;b&gt;', 'read once, not twice');
  assert.equal(plain('<p>10<sup>6</sup> km, m/s<sup>2</sup>, V<sub>e</sub>, now<sup>TM</sup></p>'), '10⁶ km, m/s², Ve, nowTM');
  assert.equal(plain('<p>so<span class="mwe-math-element"><math alttext="x"><mfrac><mi>a</mi><mi>b</mi></mfrac></math><img alt="{x}"></span> and on</p>'), 'so (formula) and on', 'without its fraction bar a formula would be wrong');
  assert.equal(plain('<p>As follows:</p><p><math><mi>a</mi></math></p><p><math><mi>b</mi></math></p><p>If <math><mi>c</mi></math>, stop (<math><mi>d</mi></math>).</p>'), 'As follows:\n(formula)\nIf (formula), stop ((formula)).', 'a row of them counts once');
});
test('broken markup costs a line at most', () => {
  assert.equal(plain('<p>one<p>two<ul><li>a<li>b</ul><div>three</span></div></p>four'), 'one\ntwo\n- a\n- b\nthree\nfour');
  assert.equal(plain('<p title="a > b" data-x=\'<p>no</p>\' id=x>3 < 5 and 5 > 3</p>'), '3 < 5 and 5 > 3');
  assert.equal(plain('<table><tr><td>a</div><td>b</table>after'), '- a: b\nafter', 'a stray end inside a cell does not end the table');
  assert.equal(plain('<div><s>gone<p>here</div><p>there</p>'), 'there');
  assert.deepEqual(readPage(page('<p>one</p><p>two').split('</div><div class="printfooter')[0]).sections.map((s) => s.text), ['one\ntwo'], 'a page that breaks off');
  for (const end of ['<', '</', '<p', '<p class="', '<!--', '<script>', '<style', '&', '<table><tr><td', '<li>', `<h2>`]) assert.equal(readPage(`<div id="mw-content-text"><p>word</p>${end}`).sections[0].text, `word${/^[<&]$/.test(end) ? `\n${end}` : ''}`, `breaks off at ${end}`);
});
test('a huge or oddly built page is read quickly', () => {
  const at = Date.now();
  const deep = readPage(page(`${'<div>'.repeat(50000)}<p>deep</p>`));
  assert.equal(deep.sections[0].text, 'deep');
  assert.equal(plain(`${'<p>A line of text with <b>some</b> words &amp; a <a href="/x" title="y">link</a>.</p>'.repeat(20000)}`).split('\n').length, 20000);
  for (const odd of ['<a "', '<a x="', '<a x=\'"', '<!--', '&amp', '<<', '<s>', '</b>', '<table><tr><td>', '<ul><li>x', '<h2>x', '<sup>1', '<b><i></b>', '<a ' + ' '.repeat(50)]) readPage(page(odd.repeat(20000)));
  assert.match(plain(`<table>${'<tr><td colspan="300" rowspan="500">x</td></tr>'.repeat(50000)}</table>`), /with 50000 rows is left out/);
  assert.ok(Date.now() - at < 5000, `took ${Date.now() - at} ms`);
});

// --- The guides ---
const NEW = page(`<p>Released on 18 December 2026.</p>${h(2, 'Boards')}<p>Text.</p>`, '<link rel="canonical" href="https://starcitizen.tools/Update:Star_Citizen_Alpha_5.0.0"><meta property="article:modified_time" content="2026-12-20T05:23:14Z">');
const sectionsOf = async (text) => (await fetchGuide('Wikelo', async () => page(text))).sections.map((s) => [s.level, s.heading, s.text]);

test('guide links point at the page', () => {
  assert.equal(guideUrl('Guide:New Player Guide'), 'https://starcitizen.tools/Guide:New_Player_Guide');
  assert.equal(guideUrl('Align & Mine'), 'https://starcitizen.tools/Align_%26_Mine');
  for (const g of GUIDES) {
    assert.ok(g.title && g.group && g.about && g.name, g.title);
    assert.match(g.about, /^[A-Z'].*\.$/, `${g.title}: a plain sentence`);
    assert.ok(okLink(guideUrl(g.title)), g.title);
    assert.doesNotMatch(guideUrl(g.title), /api\.php|index\.php|Special:|Talk:|User:|Template:|\?/i, `${g.title}: a page the wiki lets programs read`);
  }
  for (const key of ['title', 'name']) assert.equal(new Set(GUIDES.map((g) => g[key])).size, GUIDES.length, `no ${key} twice`);
});
test('a guide comes from the ordinary page, in the shape the screen knows', async () => {
  const asked = [];
  const got = await fetchGuide('Update:Star Citizen Alpha 5.0.0', async (url) => { asked.push(url); return NEW; });
  assert.deepEqual(asked, ['https://starcitizen.tools/Update:Star_Citizen_Alpha_5.0.0'], 'one request, and not to the address that is closed to programs');
  assert.deepEqual(got, {
    title: "What's new in 5.0", url: 'https://starcitizen.tools/Update:Star_Citizen_Alpha_5.0.0', edited: Date.UTC(2026, 11, 20, 5, 23, 14), outdated: false,
    sections: [{ level: 1, heading: null, text: 'Released on 18 December 2026.' }, { level: 2, heading: 'Boards', text: 'Text.' }],
  });
});
test('a guide says when it was last changed, where it went, and whether the wiki itself calls it old', async () => {
  const load = (head) => fetchGuide('Wikelo', async () => page('<p>Text.</p>', head));
  assert.equal((await load('')).edited, null, 'no date is no date');
  assert.equal((await load('<meta property="article:modified_time" content="soon">')).edited, null);
  assert.equal((await load('<meta property="article:modified_time" content="2023-07-01T12:03:32Z">')).edited, Date.UTC(2023, 6, 1, 12, 3, 32));
  assert.equal((await load('<link rel="canonical" href="https://starcitizen.tools/Wikelo_Emporium">')).url, 'https://starcitizen.tools/Wikelo_Emporium');
  for (const away of ['https://example.com/Wikelo', 'javascript:alert(1)', '']) assert.equal((await load(`<link rel="canonical" href="${away}">`)).url, 'https://starcitizen.tools/Wikelo', away);
  assert.equal((await load('<script>RLCONF={"wgCategories":["Pages with outdated information","Guides"]}</script>')).outdated, true);
});
test('a page without text, or one that is gone, says so in plain words', async () => {
  await assert.rejects(fetchGuide('Wikelo', async () => '<html><body>Just a moment…</body></html>'), /the wiki has no text for this page right now/);
  await assert.rejects(fetchGuide('Wikelo', async () => { throw new Error('starcitizen.tools answered 404'); }), /the wiki no longer has a page called Wikelo/);
  await assert.rejects(fetchGuide('Wikelo', async () => { throw new Error('starcitizen.tools: could not connect'); }), /could not connect/);
});
test('headings with nothing under them, lists of sources and notes of the writers are left out', async () => {
  assert.deepEqual(await sectionsOf(`<p>Welcome.</p><p>--- add a picture here</p><p>Press F.</p><p>---</p>${h(2, 'By hand')}${h(3, 'Deep')}<p>Cut.</p>${h(2, 'Empty')}${h(2, 'Gallery')}${h(3, 'Concept art')}<p>A drawing.</p>${h(2, 'References')}<p>x</p>${h(2, 'See Also')}<p>y</p>${h(2, 'Registered organizations on the wiki')}<ul><li>A club</li></ul>`),
    [[1, null, 'Welcome.\nPress F.'], [2, 'By hand', ''], [3, 'Deep', 'Cut.']]);
});
test('a page with nearly everything under one heading is lifted a level, so its parts can be listed', async () => {
  const parts = ['Nyx I', 'Boards', 'Ships', 'Armor', 'Fixes'].map((n) => `${h(3, n)}<p>Text.</p>`).join('');
  assert.deepEqual((await sectionsOf(`<p>Intro.</p>${h(2, 'Official links')}<ul><li>Full patch notes</li></ul>${h(2, 'Patch notes')}${parts}${h(4, 'Audio')}<p>Louder.</p>${h(2, 'References')}<p>x</p>`)).map((s) => s.slice(0, 2)),
    [[1, null], [2, 'Nyx I'], [2, 'Boards'], [2, 'Ships'], [2, 'Armor'], [2, 'Fixes'], [3, 'Audio']]);
  assert.deepEqual((await sectionsOf(`${h(2, 'One')}<p>A</p>${h(3, 'Two')}<p>B</p>`)).map((s) => s[0]), [2, 3], 'a short page stays as it is');
});
test('other ways to play are found by the words a player types, which are only looked for in the names', () => {
  const names = GUIDES.filter((g) => g.group === 'Other ways to play').map((g) => g.name.toLowerCase());
  for (const word of ['racing', 'prison', 'medical', 'arena commander', 'hunt', 'sand worm', 'player bount', 'pvp', 'caves', 'org']) assert.ok(names.some((name) => name.includes(word)), word);
});
test('the patch notes come first in the list, under a name a player understands', () => {
  const [first] = GUIDES;
  assert.deepEqual([first.title, first.name], ['Update:Star Citizen Alpha 5.0.0', "What's new in 5.0"]);
  assert.equal(GUIDES.find((g) => g.title === 'Guide:Mining').name, 'Mining');
});
test('texts saved in the old way are fetched anew, and stay when the wiki is down', async () => {
  const { createStore } = require('../src/data/store');
  const path = require('node:path');
  const sections = (text) => [{ level: 1, heading: null, text }];
  let answer = async () => { throw new Error('starcitizen.tools: could not connect'); };
  const { dir, calls, s } = make({ net: { fetchGuide: (title) => answer(title) }, now: Date.now });
  createStore(path.join(dir, 'details')).write('guide-Wikelo', { title: 'Wikelo', url: 'https://starcitizen.tools/Wikelo', edited: null, credit: 'An older credit.', sections: sections('Old text.') }, 'layout 2');
  const down = await s.api.guide('Wikelo');
  assert.equal(down.sections[0].text, 'Old text.');
  assert.match(down.error, /could not connect/);
  assert.deepEqual([down.credit, down.licence], [CREDIT, LICENCE], 'the credit is the one of today');
  answer = async () => ({ title: 'Wikelo', url: 'https://starcitizen.tools/Wikelo', edited: 5, outdated: false, sections: sections('New text.') });
  assert.equal((await s.api.guide('Wikelo')).sections[0].text, 'New text.');
  assert.equal((await s.api.guide('Wikelo')).error, null);
  assert.equal(calls.filter(([name]) => name === 'fetchGuide').length, 2, 'then it is kept for a week');
  assert.equal(await s.api.guide('Special:Export'), null, 'only pages on the list');
});
test('a guide that is old or unfinished says so in a field of its own, and its line without it', () => {
  const marked = GUIDES.filter((g) => g.state);
  assert.deepEqual(marked.map((g) => [g.name, g.state]), [['New Player Guide', 'unfinished'], ['Mining', 'old'], ['CrimeStat', 'partly old'], ['Racing', 'old'], ['Contracts and player bounties (PvP)', 'partly old'], ['Exploring caves', 'old']]);
  assert.ok(GUIDES.every((g) => g.state === null || typeof g.state === 'string'));
  for (const g of GUIDES) { assert.match(g.brief, /^[A-Z'].*\.$/, g.title); assert.doesNotMatch(g.brief, /unfinished|partly old|old patch|patch \d/i, g.title); }
  for (const g of marked) assert.match(g.about, /unfinished|old|patch/i, `${g.title}: the line of today still says it`);
});
const filled = (n, word = 'word') => Array(n).fill(word).join(' ');
const sizes = (parts) => parts.map((p) => p.pieces.map((text) => text.split(/\s+/).length));
test('a guide is cut into pieces of whole paragraphs, up to 77 words', () => {
  const parts = pieces([{ level: 1, heading: null, text: `${filled(40)}\n${filled(37)}\n${filled(1)}` }, { level: 2, heading: 'Next', text: 'Short.' }]);
  assert.deepEqual(sizes(parts), [[77, 1], [1]], 'a full piece is closed, and a heading always begins a new one');
  assert.deepEqual(parts.map((p) => [p.heading, p.chapter]), [[null, null], ['Next', 'Next']]);
  assert.equal(parts[0].pieces[0].split('\n').length, 2, 'paragraphs stay apart');
});
test('a paragraph that is too long is cut between two sentences', () => {
  const [a, b, c] = [40, 30, 20].map((n, i) => `${filled(n - 1, 'abc'[i])} 3.17.0.`);
  const [part] = pieces([{ level: 1, heading: null, text: `Before.\n${a} ${b} ${c}\nAfter.` }]);
  assert.deepEqual(part.pieces, ['Before.', `${a} ${b}`, `${c}\nAfter.`]);
  assert.deepEqual(sizes(pieces([{ level: 1, heading: null, text: filled(100) }])), [[100]], 'one sentence stays whole');
});
test('a heading without text is no part, but gives the parts under it their chapter', () => {
  const parts = pieces([{ level: 1, heading: null, text: 'Welcome.' }, { level: 2, heading: 'Basics', text: '' }, { level: 3, heading: 'Menu', text: 'Press F1.' }, { level: 4, heading: 'Deep', text: '- a point\n- another' }, { level: 2, heading: 'Fights', text: 'Shoot.' }]);
  assert.deepEqual(parts.map((p) => [p.chapter, p.heading, p.level, p.pieces]), [[null, null, 1, ['Welcome.']], ['Basics', 'Menu', 3, ['Press F1.']], ['Basics', 'Deep', 4, ['- a point\n- another']], ['Fights', 'Fights', 2, ['Shoot.']]]);
  assert.deepEqual([pieces([]), pieces(undefined), pieces([{ level: 1, heading: 'Empty', text: '---' }])], [[], [], []]);
  assert.deepEqual(pieces([{ level: 1, heading: null, text: 'Welcome.\nContents\nBasics\nFights' }])[0].pieces, ['Welcome.'], "the page's own list of its headings is no text");
});
test('a guide in pieces has every word of the page but its list of contents', () => {
  const words = (text) => text.split(/\s+/).filter(Boolean);
  const own = [`${filled(30, 'one')}.\n- a point\n- ${filled(90, 'two')}.`, `First. ${filled(70, 'three')}. Second. ${filled(30, 'four')}.\nLast line.`];
  const parts = pieces([{ level: 1, heading: null, text: `${own[0]}\nContent outline\nBasics\nMain menu` }, { level: 2, heading: 'Basics', text: own[1] }]);
  assert.deepEqual(words(parts.flatMap((p) => p.pieces).join('\n')), words(own.join('\n')), 'the window has contents of its own');
});
test('the list of guides says which can be read without the wiki, and a guide comes with its pieces', async () => {
  const { s } = make({ net: { fetchGuide: async (title) => ({ title, url: 'https://starcitizen.tools/Wikelo', edited: 5, outdated: false, sections: [{ level: 1, heading: null, text: 'Hello there.' }] }) } });
  const saved = () => s.api.guides().filter((g) => g.saved).map((g) => g.title);
  assert.deepEqual(saved(), []);
  const g = await s.api.guide('Wikelo');
  assert.deepEqual(g.parts, [{ heading: null, level: 1, chapter: null, pieces: ['Hello there.'] }]);
  assert.deepEqual(saved(), ['Wikelo']);
  assert.deepEqual([s.api.guides().length, (await s.api.guide('Guide:Mining')).parts.length], [GUIDES.length, 1]);
});
test('the guide that was read last is known again, with the part and the piece they stopped at', async () => {
  let now = NOW;
  const { s } = make({ now: () => now, net: { fetchGuide: async (title) => ({ title, url: 'https://starcitizen.tools/Wikelo', edited: 5, outdated: false, sections: [{ level: 1, heading: null, text: 'Hello there.' }] }) } });
  const told = [];
  s.on('book', () => told.push('book'));
  assert.equal(s.api.reading(), null);
  const first = { title: 'Guide:New Player Guide', name: 'New Player Guide', heading: 'Taking off', piece: 1, at: NOW, saved: false };
  assert.deepEqual([s.api.setReading({ title: first.title, heading: 'Taking off', piece: 1, at: 5 }), s.api.reading()], [first, first], 'the time is that of the service');
  now += 60000;
  await s.api.guide('Wikelo');
  assert.deepEqual(s.api.setReading({ title: 'Wikelo' }), { title: 'Wikelo', name: GUIDES.find((g) => g.title === 'Wikelo').name, heading: null, piece: 0, at: now, saved: true });
  for (const odd of [{ title: 'Secrets' }, {}, 'Wikelo', 7, []]) assert.equal(s.api.setReading(odd).title, 'Wikelo', 'only a guide of the list can be read');
  assert.deepEqual((({ heading, piece }) => [heading, piece])(s.api.setReading({ title: 'Wikelo', heading: 7, piece: -1 })), [null, 0]);
  assert.deepEqual(told, [], 'the page that turns the leaves is the only one that shows it, so nothing is drawn anew');
  assert.deepEqual([s.api.setReading(null), s.api.reading()], [null, null]);
});
test('a guide that could not be loaded has no parts, but the way to its page on the wiki', async () => {
  const { s } = make();
  const { sections, parts, url, error } = await s.api.guide('Guide:New Player Guide');
  assert.deepEqual([sections, parts, url, typeof error], [[], [], 'https://starcitizen.tools/Guide:New_Player_Guide', 'string']);
  assert.ok(okLink(url));
});
test('every guide is credited as its licence asks', () => {
  assert.equal(CREDIT, 'Text from the Star Citizen Wiki (starcitizen.tools), shortened by the helper: pictures and some sections are left out. Shared under CC BY-SA 4.0.');
  assert.equal(LICENCE.url, 'https://creativecommons.org/licenses/by-sa/4.0/');
  assert.ok(okLink(LICENCE.url));
});
test('gun, armor and backpack stats', () => {
  const find = (list, label) => list.find((x) => x.label === label)?.value;
  const gun = gearStats({ type: 'WeaponPersonal', personal_weapon: { class: 'Ballistic', type: 'Sniper Rifle', damage_per_shot: 42.5, rpm: 225, effective_range: 1600, capacity: 15, damage: { dps_total: 159.4 } } });
  assert.equal(find(gun, 'DPS'), '159.4');
  assert.equal(find(gun, 'Range'), '1,600 m');
  const armor = gearStats({ type: 'Char_Armor_Torso', sub_type: 'Heavy', suit_armor: { damage_resistance_map: { physical_change: -0.4, energy_change: -0.4 }, temp_resistance_min: -75, temp_resistance_max: 105 } });
  assert.equal(find(armor, 'Damage taken'), '40% less');
  assert.equal(find(armor, 'Temperature'), '-75 to 105 °C');
  assert.equal(find(gearStats({ type: 'Char_Armor_Backpack', inventory: { scu_converted: 54000, unit: 'µSCU' } }), 'Holds'), '54,000 µSCU');
  assert.deepEqual(gearStats({ type: 'Paints' }), []);
  assert.deepEqual(gearStats(null), []);
});
test('server status in plain words', () => {
  const s = slimStatus({ summaryStatus: 'disrupted', systems: [{ name: 'Persistent Universe', status: 'disrupted', unresolvedIssues: [{ title: 'Login trouble', permalink: 'https://x' }] }, { name: 'Platform', status: 'operational', unresolvedIssues: [] }] });
  assert.equal(s.ok, false);
  assert.deepEqual(s.systems[0], { name: 'Persistent Universe', status: 'disrupted', issues: ['Login trouble'] });
  assert.equal(slimStatus({ summaryStatus: 'operational', systems: [] }).ok, true);
});
