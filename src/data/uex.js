'use strict';
// The one door to UEX through which something goes out: the key of the player, to ask who it belongs to, and the prices they press "Send to UEX" for, or let go by themselves.
// For prices UEX wants a second code, the access token of an app the player makes there: https://uexcorp.space/api/documentation/id/post_data_submit/
// Both stand in the header alone, never in an address, an error or a line of the console. Nothing here runs by itself.
const SITE = 'https://api.uexcorp.uk/2.0';
const TIMEOUT_MS = 30000;
const LONGEST = 1e6; // letters of an answer that are read

const CODE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/; // "invalid_secret_key"
/** The word for what went wrong, wherever in the answer it stands: where exactly is not written down anywhere. */
function codeIn(got) {
  if (typeof got === 'string') return CODE.test(got) ? got : null;
  if (Array.isArray(got)) return got.map(codeIn).find(Boolean) ?? null;
  if (!got || typeof got !== 'object') return null;
  return ['status', 'error', 'errors', 'code', 'message', 'data'].map((name) => (name in got ? codeIn(got[name]) : null)).find(Boolean) ?? null;
}
const inner = (got) => { const x = got?.data ?? got; return (Array.isArray(x) ? x[0] : x) ?? null; };

/** `site` and `fetch` are for tests. */
function createUex({ site = SITE, fetch: ask = (...args) => fetch(...args), timeout = TIMEOUT_MS } = {}) {
  /**
   * → { ok, data } or { ok: false, code, reached }. `code` is the word of the site, or 'offline', 'timeout', 'odd', 'busy' and 'limit' for what it can't say itself.
   * `reached`: did the question go out, so that it may have been taken although no answer came?
   */
  async function talk(path, key, { token = null, body = null } = {}) {
    let res; let text;
    try {
      res = await ask(`${site}${path}`, {
        method: body ? 'POST' : 'GET', redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(timeout),
        headers: { 'User-Agent': 'StarCitizenHelper/1.0', Accept: 'application/json', 'secret-key': key, ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }),
      });
      text = (await res.text()).slice(0, LONGEST);
    } catch (err) {
      const away = !res && ['ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'ENETDOWN', 'EHOSTUNREACH', 'ECONNREFUSED'].includes(err?.cause?.code); // not one of the words of the error itself goes any further: the key could stand in them
      return { ok: false, code: away ? 'offline' : 'timeout', reached: !away };
    }
    let got = null;
    try { got = JSON.parse(text); } catch { /* a page about repairs, say */ }
    if (res.ok && got && (got.status === undefined || got.status === 'ok')) return { ok: true, data: inner(got) };
    const code = codeIn(got) ?? (res.status === 429 ? 'limit' : res.status >= 500 ? 'busy' : [401, 403].includes(res.status) ? 'no_api_found' : 'odd');
    return { ok: false, code, reached: res.ok || res.status >= 500 };
  }
  return {
    user: (key, token = null) => talk('/user/', key, { token }), // UEX looks at the token first, so one question checks both
    submit: (key, token, body) => talk('/data_submit', key, { token, body }),
  };
}

module.exports = { createUex, SITE };
