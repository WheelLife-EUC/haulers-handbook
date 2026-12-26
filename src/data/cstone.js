'use strict';
const { getJson, getText } = require('./http');
const { decodeHtml } = require('./text');
const BASE = 'https://finder.cstone.space';
const LORE_YEARS = 930; // the game runs 930 years ahead of us

function parseDate(text) {
  const m = /(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!m) return null;
  const year = Number(m[1]) > 2900 ? Number(m[1]) - LORE_YEARS : Number(m[1]);
  return Date.UTC(year, Number(m[2]) - 1, Number(m[3]));
}

/** Shop rows from one item page: where it is sold, the price, and when that was checked. */
function parseCstonePage(html) {
  const table = /<table id="table"[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/i.exec(html);
  if (!table) return [];
  const rows = [];
  for (const [, tr] of table[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)]
      .map((c) => decodeHtml(c[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim());
    const price = Number((cells[1] || '').replace(/[^\d.]/g, ''));
    if (cells[0] && price > 0) rows.push({ location: cells[0], price, verifiedAt: parseDate(cells[2] || '') });
  }
  return rows;
}

// One page at a time, however many are asked for.
let queue = Promise.resolve();
function fetchCstonePage(id) {
  const job = queue.then(() => getText(`${BASE}/Search/${encodeURIComponent(id)}`)).then(parseCstonePage);
  queue = job.catch(() => {});
  return job;
}

module.exports = {
  parseCstonePage,
  fetchCstonePage,
  fetchCstoneIndex: () => getJson(`${BASE}/GetSearch`),
  cstoneUrl: (id) => `${BASE}/Search/${id}`,
};
