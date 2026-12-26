'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { getJson, getText } = require('../src/data/http');
const { decodeHtml } = require('../src/data/text');

/** The next answers of the web, one after the other. Waiting costs no time here. */
function web(t, ...answers) {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url) => { asked.push(url); const next = answers[Math.min(asked.length, answers.length) - 1]; if (next instanceof Error) throw next; return next; });
  const waits = [];
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => { waits.push(ms); queueMicrotask(fn); });
  return { asked, waits };
}
const URL_ = 'https://a.example/list';

test('a site that does not answer at all is told apart from one that answers with an error', async (t) => {
  web(t, new TypeError('fetch failed'));
  await assert.rejects(getJson(URL_), (err) => err.silent === true && /^could not connect to a\.example$/.test(err.message));
  t.mock.restoreAll();
  web(t, Object.assign(new Error('x'), { name: 'TimeoutError' }));
  await assert.rejects(getJson(URL_), (err) => err.silent === true && /^a\.example took too long to answer$/.test(err.message));
  t.mock.restoreAll();
  web(t, new Response('', { status: 500 }));
  await assert.rejects(getJson(URL_), (err) => !err.silent && /answered 500/.test(err.message));
});
test('a site whose name cannot even be looked up says that this PC has no internet, one that is down does not', async (t) => {
  const cut = async (code) => { t.mock.restoreAll(); web(t, Object.assign(new TypeError('fetch failed'), { cause: { code } })); return getJson(URL_).then(() => null, (err) => [err.silent, err.cut]); };
  for (const code of ['ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH']) assert.deepEqual(await cut(code), [true, true], code);
  for (const code of ['ECONNREFUSED', 'ECONNRESET', 'UND_ERR_CONNECT_TIMEOUT', undefined]) assert.deepEqual(await cut(code), [true, false], String(code));
  t.mock.restoreAll();
  const { asked, waits } = web(t, Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } }));
  await assert.rejects(getJson(URL_));
  assert.deepEqual([asked.length, waits.length], [1, 0], 'without internet a second try finds none either, and somebody may be waiting');
});
test('there is a pause before the second try, and none after the last', async (t) => {
  const { asked, waits } = web(t, new Response('', { status: 503 }), Response.json({ ok: 1 }));
  assert.deepEqual(await getJson(URL_), { ok: 1 });
  assert.deepEqual([asked.length, waits.length], [2, 1]);
  t.mock.restoreAll();
  const down = web(t, new Response('', { status: 503 }));
  await assert.rejects(getJson(URL_));
  assert.deepEqual([down.asked.length, down.waits.length], [2, 1]);
});
test('a page that has moved is followed on the web, and never to this PC, an open line or another port', async (t) => {
  const moved = (to, status = 302) => new Response(null, { status, headers: { location: to } });
  const { asked } = web(t, moved('/Weapons/7'), moved('https://b.example/7', 301), Response.json({ ok: 1 }));
  assert.deepEqual(await getJson('https://a.example/Search/7'), { ok: 1 });
  assert.deepEqual(asked, ['https://a.example/Search/7', 'https://a.example/Weapons/7', 'https://b.example/7']);
  for (const to of ['http://127.0.0.1:2942/', 'https://localhost/', 'https://192.168.0.1/', 'https://[::1]/', 'https://b.example:2942/', 'http://b.example/', 'file:///C:/x']) {
    t.mock.restoreAll();
    const { asked: one } = web(t, moved(to), Response.json({ ok: 1 }));
    await assert.rejects(getJson(URL_), /^Error: a\.example answered 302$/, to);
    assert.deepEqual(one, [URL_], to);
  }
  t.mock.restoreAll();
  const round = web(t, moved(URL_));
  await assert.rejects(getJson(URL_), /answered 302/);
  assert.ok(round.asked.length < 10, 'a page that points to itself comes to an end');
});
test('a page of text where a list should be is said in plain words', async (t) => {
  web(t, new Response('<!DOCTYPE html><p>Down for maintenance', { status: 200 }));
  await assert.rejects(getJson(URL_), (err) => err.message === 'a.example sent something the helper cannot read' && !err.silent);
});
test('an answer that breaks off in the middle is said in plain words', async (t) => {
  const broken = () => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('[1,')); c.error(new TypeError('terminated')); } }));
  web(t, broken());
  await assert.rejects(getJson(URL_), /^Error: the connection to a\.example broke off$/);
  t.mock.restoreAll();
  web(t, broken());
  await assert.rejects(getText(URL_), /the connection to a\.example broke off/);
});
test('a character that does not exist does not break a page', () => {
  assert.equal(decodeHtml('A&#9999999999;B &#x110000; C&#39;D &amp; &#xE9;'), "AB  C'D & é");
});
