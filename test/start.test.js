'use strict';
// Every start ends in a working window, whatever lies in the data folder, and the very first one shows something as soon as there is something.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createService } = require('../src/service');
const { UNREADABLE } = require('../src/data/sources');
const { world, make, mission } = require('./world.cjs');
const { NOW } = require('./fixture.cjs');
const empty = require('./temp.cjs');

const quiet = (t) => t.mock.method(console, 'error', () => {});
/** Everything the window asks for when its pages are opened. */
function pages({ api }) {
  for (const id of ['boot', 'home', 'missions', 'salvage', 'repTracks', 'wikelo', 'blueprints', 'you', 'areas', 'ores', 'routes', 'starts', 'cargoShips', 'coach', 'goals', 'miningGear', 'sources']) api[id]();
  api.search('a');
  return api;
}
const missing = (api) => api.sources().filter((s) => s.savedAt === null).map((s) => s.name);
const down = async () => { throw new Error('site is down'); };
const DOWN = Object.fromEntries(['wikiDetail', 'fetchCstonePage', 'fetchGuide', 'fetchStatus', 'refresh'].map((k) => [k, down]));
const start = (dir, net) => createService({ dir, now: () => NOW, net: { ...DOWN, ...net } });

test('a list that is no list is left out, and the rest is there', (t) => {
  quiet(t);
  const { dir } = make();
  for (const name of Object.keys(world()).filter((k) => k !== 'cstonePages')) {
    const file = path.join(dir, 'cache', `${name}.json`);
    const good = fs.readFileSync(file);
    for (const odd of [5, { error: 'x' }, [null], ['text'], [{}]]) {
      fs.writeFileSync(file, JSON.stringify({ savedAt: NOW, tag: null, data: odd }));
      const { api } = start(dir);
      if (Array.isArray(odd) && odd[0] === null) pages({ api });
      assert.ok(api.boot().hasData, `${name}: ${JSON.stringify(odd)}`);
      if (name !== 'uexVersion') assert.ok(missing(api).includes(name), `${name}: ${JSON.stringify(odd)} counts as not loaded`);
    }
    fs.writeFileSync(file, good);
  }
});
test('a list that only fails when everything is put together is found and left out', (t) => {
  quiet(t);
  const odd = { wikiPlaces: [{ uuid: 'y', name: 'Yela', system: 'Stanton', groups: ['x'] }], wikiVehicles: [{ uuid: '', name: 'X', slug: 'x' }] };
  const { s, calls } = make({ data: { ...world(), ...odd } });
  const api = pages(s);
  assert.ok(api.boot().hasData);
  assert.deepEqual(missing(api).filter((name) => odd[name]), ['wikiVehicles', 'wikiPlaces']);
  assert.equal(api.missions({ by: 'name' }).rows.length, 3, 'the jobs are there');
  api.refresh().catch(() => {});
  assert.ok(calls.at(-1)[2].again.includes('wikiPlaces'), 'and it is fetched again, however new the saved copy is');
});
test('damaged and empty files, and folders that are files, do not stop the start', (t) => {
  quiet(t);
  const whole = make().dir;
  const changed = (change) => { const dir = empty(); fs.cpSync(whole, dir, { recursive: true }); change(dir); return start(dir); };
  const into = (file, text) => (dir) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
  for (const file of ['cache/uexItemPrices.json', 'cache/wikiMissions.json', 'cache/gameUpdate.json', 'details/cstone-x.json', 'book.json', 'settings.json']) for (const text of ['', '{"savedAt":17', '\0\0\0', 'null', '[]', '{}', '{"savedAt":"x","data":[1]}', '{"savedAt":1,"data":{"rows":5}}', '{"savedAt":1,"data":{"rows":[null]}}']) assert.ok(pages(changed(into(file, text))).boot().hasData, `${file}: ${text}`);
  for (const name of ['cache', 'details']) pages(changed((dir) => { fs.rmSync(path.join(dir, name), { recursive: true, force: true }); fs.writeFileSync(path.join(dir, name), 'x'); }));
  pages(start(path.join(empty(), 'not', 'there')));
});
test('what the player has to know about their notes is on the first page', () => {
  const { dir, s } = make();
  assert.equal(s.api.home().trouble, null);
  fs.writeFileSync(path.join(dir, 'book.json'), '{oops');
  assert.match(start(dir).api.home().trouble, /^Your goals, ranks and notes could not be read/);
});

// --- Fetching ---
const done = (name, more) => ({ name, label: name, ok: true, savedAt: NOW, error: null, fetched: true, ...more });
/** A helper with nothing saved, and sites that answer one after the other when they are told to. */
function first(sites, { data } = {}) {
  const all = world();
  let go;
  const events = [];
  const refresh = async (cache, o) => {
    const results = [];
    for (const [i, names] of sites.entries()) {
      await new Promise((resolve) => { go = resolve; });
      for (const n of names) if (n.startsWith('!')) results.push(done(n.slice(1), { ok: false, savedAt: null, error: 'the site is down', fetched: false })); else { cache.write(n, all[n]); results.push(done(n)); }
      if (i < sites.length - 1) o.onHost([...results]);
    }
    return results;
  };
  const { s } = data ? make({ data, net: { refresh } }) : { s: start(empty(), { refresh }) };
  s.on('data', (d) => events.push(d));
  const end = s.api.refresh();
  return { s, events, end, next: async () => { await null; go(); await new Promise((resolve) => setTimeout(resolve, 5)); } };
}
const still = (sources) => sources.every((x) => x.loading);
test('the first start shows what is there as soon as the first site is in, and fills up', async () => {
  const { s, events, end, next } = first([['cstoneIndex'], ['uexCommodityPrices', 'uexItemPrices', '!uexFuel'], ['wikiMissions', 'wikiFactions']]);
  assert.deepEqual([s.api.boot().hasData, still(s.api.sources())], [false, true], 'a window that opens in the middle of it can tell');
  await next();
  assert.deepEqual(events, [], 'names alone would make the pages say that nothing is sold anywhere');
  await next();
  assert.deepEqual([events.length, still(events[0].sources), s.api.boot().hasData, s.api.missions().rows.length], [1, true, true, 0]);
  assert.equal(events[0].sources.find((x) => x.name === 'uexFuel').error, 'the site is down', 'what failed so far is known');
  pages(s);
  await next();
  await end;
  assert.deepEqual([events.length, still(events[1].sources), still(s.api.sources()), s.api.missions().rows.length > 0], [2, false, false, true]);
  assert.equal(events[1].sources.find((x) => x.name === 'wikiMissions').error, null);
});
test('later the pages change once, when everything is in', async () => {
  const { s, events, end, next } = first([['uexCommodityPrices'], ['uexItemPrices'], ['wikiMissions']], { data: world() });
  for (let i = 0; i < 3; i++) await next();
  await end;
  assert.deepEqual([events.length, still(events[0].sources), s.api.boot().hasData], [1, false, true]);
});
test('a look at the sites that fails is over too', async () => {
  const { s } = make({ net: { refresh: async () => { throw new Error('nothing works'); } } });
  assert.equal(still(s.api.sources()), false);
  const end = s.api.refresh();
  assert.equal(still(s.api.sources()), true);
  await assert.rejects(end, /nothing works/);
  assert.equal(still(s.api.sources()), false);
});
test('when nobody answers at all it says so, because then it is worth trying again soon', async () => {
  const says = async (...results) => { const { s } = make({ net: { refresh: async () => results } }); let got; s.on('data', (d) => { got = d.offline; }); await s.api.refresh(); return got; };
  const [fine, late, away] = [done('uexFuel', { fetched: false }), done('uexCities'), done('uexPoi', { ok: false, fetched: false, error: 'uex: could not connect', silent: true })];
  assert.deepEqual([await says(fine, away), await says(late, away), await says(fine), await says({ ...away, silent: false })], [true, false, false, false]);
});
test('while the lists come one can see how far it is, and afterwards there is nothing to count', async () => {
  const [young, came, lost] = [done('uexFuel', { fetched: false }), done('uexCities'), done('uexPoi', { ok: false, fetched: false, error: 'the site is down' })];
  let [say, go] = [];
  const { s } = make({ net: { refresh: (cache, { onProgress }) => { say = onProgress; return new Promise((resolve) => { go = resolve; }); } } });
  const [heard, all] = [[], s.api.sources().length];
  s.on('progress', (p) => heard.push(p));
  const through = () => { const rows = s.api.sources(); return rows.every((x) => typeof x.done === 'boolean') ? rows.filter((x) => x.done).map((x) => x.name) : rows.some((x) => 'done' in x) ? 'mixed' : null; };
  assert.equal(through(), null);
  for (const n of [1, 2]) {
    const end = s.api.refresh();
    assert.deepEqual(through(), [], `the ${n}. time it begins at nothing`);
    say('Towns', [young]);
    say('Places in space', [young, came, lost]);
    assert.deepEqual(through().sort(), ['uexCities', 'uexFuel', 'uexPoi'], 'one that failed or is young enough is through too');
    go([young, came, lost]);
    await end;
    assert.equal(through(), null);
  }
  assert.deepEqual(heard.slice(0, 2), [{ label: 'Towns', done: 1, of: all }, { label: 'Places in space', done: 3, of: all }]);
});
test('without internet every list says so, and no single site is blamed. One that is down alone is no reason for that', async () => {
  const says = async (...results) => { const { s } = make({ net: { refresh: async () => results } }); await s.api.refresh(); const all = new Set(s.api.sources().map((x) => x.offline)); assert.equal(all.size, 1, 'one word for all of them'); return [...all][0]; };
  const lost = (name, more) => done(name, { ok: false, fetched: false, error: 'could not connect', silent: true, cut: false, ...more });
  const young = done('uexFuel', { fetched: false });
  assert.equal(make().s.api.sources()[0].offline, false, 'nobody was asked yet');
  assert.deepEqual([await says(lost('uexPoi'), lost('wikiMissions')), await says(young, lost('uexPoi', { cut: true }))], [true, true]);
  assert.deepEqual([await says(young), await says(lost('uexPoi')), await says(young, lost('uexPoi'), lost('uexCities')), await says(lost('uexPoi', { cut: true }), done('wikiMissions')), await says(lost('uexPoi'), lost('wikiMissions', { silent: false, error: 'the wiki answered 500' }))], [false, false, false, false, false]);
});
test('a site that sends something that cannot be used is named, in plain words', async (t) => {
  quiet(t);
  const odd = [{ uuid: 'y', name: 'Yela', system: 'Stanton', groups: ['x'] }];
  const { s } = make({ net: { refresh: async (cache) => { cache.write('wikiPlaces', odd); return [done('wikiPlaces')]; } } });
  await s.api.refresh();
  assert.equal(s.api.sources().find((x) => x.name === 'wikiPlaces').error, UNREADABLE);
  assert.ok(pages(s).boot().hasData);
});

// --- Pages fetched one at a time ---
test('a page that was saved while the clock was wrong, or is damaged, is fetched again', async () => {
  let asked = 0;
  const page = [{ location: 'Stanton - microTech - New Babbage - Shop', price: 1500, verifiedAt: NOW }];
  const { s, dir } = make({ net: { fetchCstonePage: async () => { asked++; return page; } } });
  const id = s.api.search('multi-tool')[0].id;
  await s.api.entryMore(id);
  const file = path.join(dir, 'details', fs.readdirSync(path.join(dir, 'details')).find((f) => f.startsWith('cstone-')));
  for (const [data, savedAt] of [[{ rows: page }, NOW + 9e9], [{ rows: 'x' }, NOW], [{ rows: [null] }, NOW]]) {
    fs.writeFileSync(file, JSON.stringify({ savedAt, data }));
    assert.equal((await start(dir, { fetchCstonePage: async () => { asked++; return page; } }).api.entryMore(id)).buy[0].price, 1500);
  }
  assert.equal(asked, 4);
  assert.equal((await start(dir).api.entryMore(id)).buy[0].price, 1500, 'a good copy is enough');
});
test('a saved page with something else in it counts as missing, also when the site is down', async () => {
  const { s, dir } = make({ net: DOWN });
  const id = s.api.blueprints({}).rows[0].uuid;
  for (const data of [{}, [], 'text', { parts: 'x', missions: [] }, { parts: [] }, { parts: [null], missions: [] }]) {
    fs.mkdirSync(path.join(dir, 'details'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'details', `blueprint-${id}.json`), JSON.stringify({ savedAt: NOW, data }));
    const got = await start(dir).api.blueprintMore(id);
    assert.deepEqual([got.parts, got.error], [[], 'site is down'], JSON.stringify(data));
  }
});
test('a page whose answer makes no sense is said in plain words', async () => {
  const odd = async () => { const answer = null; return answer.rows; };
  const { s } = make({ net: { fetchCstonePage: odd, fetchStatus: odd, fetchGuide: odd } });
  assert.deepEqual((await s.api.entryMore(s.api.search('multi-tool')[0].id)).errors, [UNREADABLE]);
  assert.equal((await s.api.serverStatus()).error, UNREADABLE);
  assert.equal((await s.api.guide(s.api.guides()[0].title)).error, UNREADABLE);
});
test('the status of the servers is asked once at a time, and again after the clock was wrong', async () => {
  let [asked, clock] = [0, NOW];
  const s = createService({ dir: empty(), now: () => clock, net: { ...DOWN, fetchStatus: async () => { asked++; return { ok: true, summary: 'operational', systems: [] }; } } });
  await Promise.all([s.api.serverStatus(), s.api.serverStatus()]);
  assert.equal(asked, 1);
  clock -= 3600000;
  await s.api.serverStatus();
  assert.equal(asked, 2, 'a look an hour from now can not be the newest');
  await s.api.serverStatus();
  assert.equal(asked, 2);
});
test('a page that cannot be saved is shown all the same', async (t) => {
  quiet(t);
  const { s } = make({ net: { fetchCstonePage: async () => [{ location: 'Stanton - microTech - New Babbage - Shop', price: 1500, verifiedAt: NOW }] } });
  t.mock.method(fs, 'writeFileSync', () => { throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); });
  assert.equal((await s.api.entryMore(s.api.search('multi-tool')[0].id)).buy[0].price, 1500);
});
test('every file of the program can be read, also those that only run inside a window', () => {
  const look = `const { readdirSync, readFileSync } = require('node:fs'); const vm = require('node:vm'); const wrong = []; let n = 0;
    for (const f of readdirSync('src', { recursive: true, withFileTypes: true })) { const at = f.parentPath + '/' + f.name; if (!f.isFile() || !/[.]m?js$/.test(f.name)) continue; n++;
      try { const code = readFileSync(at, 'utf8'); if (f.name.endsWith('.mjs')) new vm.SourceTextModule(code, { identifier: at }); else vm.compileFunction(code, ['exports', 'require', 'module', '__filename', '__dirname']); } catch (e) { wrong.push(at + ': ' + e.message); } }
    console.log(JSON.stringify({ n, wrong }));`;
  const { n, wrong } = JSON.parse(require('node:child_process').execFileSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', '-e', look], { cwd: require('node:path').join(__dirname, '..'), encoding: 'utf8' }));
  assert.deepEqual(wrong, []);
  assert.ok(n > 60, `${n} files`);
});
