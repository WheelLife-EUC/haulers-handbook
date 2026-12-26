'use strict';
const { getJson } = require('./http');
const URL = 'https://status.robertsspaceindustries.com/index.json';

const slimStatus = (s) => ({
  ok: s.summaryStatus === 'operational',
  summary: s.summaryStatus ?? 'unknown',
  systems: (s.systems ?? []).map((x) => ({ name: x.name, status: x.status, issues: (x.unresolvedIssues ?? []).map((i) => i.title ?? String(i)) })),
});

module.exports = { slimStatus, fetchStatus: async () => slimStatus(await getJson(URL)) };
