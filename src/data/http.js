'use strict';
const HEADERS = { 'User-Agent': 'StarCitizenHelper/1.0' };
const TIMEOUT_MS = 60000;
const TRIES = 2;
const PAUSE_MS = 1500;
const MOVES = 5;
const CUT = ['ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'ENETDOWN', 'EHOSTUNREACH']; // not even the name of the site can be looked up, or there is no way out at all

/** A public site by its name, over a safe connection. So nobody out there can send the helper to a program on this PC or in this home. */
const isSite = (u) => u.protocol === 'https:' && !u.port && /\.[a-z][a-z-]+$/i.test(u.hostname);

/** The answer from where the page is now. */
async function follow(url) {
  for (let at = url, moves = 0; ; moves++) {
    const res = await fetch(at, { headers: HEADERS, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
    const to = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!to || moves === MOVES || !URL.canParse(to, at) || !isSite(new URL(to, at))) return res;
    at = new URL(to, at).href;
  }
}

/** Asks for a page. An error is marked `silent` when nobody answered at all: then the whole site is away, not just this page. With `cut` it is this PC that has no internet. */
async function get(url) {
  const { host } = new URL(url);
  let last;
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    if (attempt > 1) await new Promise((r) => setTimeout(r, PAUSE_MS));
    try {
      const res = await follow(url);
      if (res.ok) return res;
      last = new Error(`${host} answered ${res.status}`);
      if (res.status < 500 && res.status !== 429) break;
    } catch (err) {
      last = Object.assign(new Error(err.name === 'TimeoutError' ? `${host} took too long to answer` : `could not connect to ${host}`), { silent: true, cut: CUT.includes(err.cause?.code) });
      if (last.cut) break;
    }
  }
  throw last;
}

/** What the page holds, as 'json' or 'text'. It can still go wrong here: half an answer, or a page about repairs where a list should be. */
async function read(url, as) {
  const res = await get(url);
  try { return await res[as](); } catch (err) {
    const { host } = new URL(url);
    throw new Error(err.name === 'SyntaxError' ? `${host} sent something the helper cannot read` : err.name === 'TimeoutError' ? `${host} took too long to answer` : `the connection to ${host} broke off`);
  }
}

/** Run fn over a list a few at a time. Keeps order; the first failure stops it. */
async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (next < items.length && !failed) {
      const i = next++;
      try { out[i] = await fn(items[i], i); } catch (err) { failed = true; throw err; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return out;
}

module.exports = { pool, getJson: (url) => read(url, 'json'), getText: (url) => read(url, 'text') };
