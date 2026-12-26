const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCstonePage } = require('../src/data/cstone');
const row = (loc, price, date) => `<tr>
  <td style="x"><a style="color: #dddddd;" href="/Location1/${loc}">${loc}</a></td>
  <td style="width: 165px;">${price}</td> <td style="x">${date}</td></tr>`;
const page = (rows) => `<table id="other"><tbody><tr><td>no</td></tr></tbody></table><table id="table" class="display"><thead><tr><th>LOCATION</th></tr></thead><tbody>${rows}</tbody></table>`;

test('reads location, spaced price and in-game year', () => {
  const rows = parseCstonePage(page(row('Stanton - CRU-L5 - Galleria - Samson &amp; Son&#39;s', '15 461', '2956-01-29')));
  assert.deepEqual(rows, [{ location: "Stanton - CRU-L5 - Galleria - Samson & Son's", price: 15461, verifiedAt: Date.UTC(2026, 0, 29) }]);
});
test('skips rows without a price and pages without a table', () => {
  assert.deepEqual(parseCstonePage(page(row('A - B', '-', ''))), []);
  assert.deepEqual(parseCstonePage('<html>down for maintenance</html>'), []);
});
test('leap day 2956 does not break', () => {
  const [r] = parseCstonePage(page(row('A - B', '10', '2956-02-29')));
  assert.ok(Number.isFinite(r.verifiedAt));
});
