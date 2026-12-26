const test = require('node:test');
const assert = require('node:assert/strict');
const { missionTips, titleFor } = require('../src/data/missions');
const { make, world } = require('./world.cjs');

test('a trip says where every pad is too small for the chosen ship, and can leave those places out', () => {
  const r = world();
  const { s } = make({ data: r });
  const all = s.api.routes({ scu: 10, budget: 1e9 });
  assert.ok(all.rows.length > 0);
  assert.deepEqual(all.rows.flatMap((x) => x.tight), [], 'no ship is chosen, so nothing is too small');
  const [{ from }] = all.rows;
  const pads = (size, need) => {
    const d = world();
    d.uexOutposts = [{ id: 501, name: from.place.split(', ')[0], is_available_live: 1, star_system_name: from.system, planet_name: 'Anywhere', pad_types: size }];
    d.uexVehicles.push({ id: 77, name: 'Hauler', name_full: 'Test Hauler', uuid: 'hauler', scu: 10, pad_type: need });
    const made = make({ data: d }).s;
    made.api.setSettings({ shipId: made.api.cargoShips().find((x) => x.name === 'Hauler').id, scu: 10, budget: 1e9 });
    return made.api;
  };
  const small = pads('S,M', 'L');
  assert.ok(small.routes().rows.some((x) => x.tight.join() === 'from'), 'only small and medium pads, and the ship needs a large one');
  assert.ok(small.routes({ onPads: true }).rows.every((x) => !x.tight.length));
  const sold = (api) => api.sellAll([{ id: api.cargo().find((c) => c.sell)?.id, scu: 5 }], { limit: 99 }).rows;
  assert.ok(sold(small).length && sold(small).every((x) => typeof x.tight === 'boolean'));
  assert.ok(pads('S,M,L', 'L').routes().rows.every((x) => !x.tight.length), 'one pad that is large enough will do');
  assert.ok(pads('', 'L').routes().rows.every((x) => !x.tight.length), 'pads nobody named are not known, so not too small');
  assert.ok(pads('S', null).routes().rows.every((x) => !x.tight.length), 'nor is a ship whose pad is not known');
});

test('a name the wiki made up from the code of a job is not passed on as its name', () => {
  assert.equal(titleFor({ title: 'Bounty Nyx - Very Hard', debug: 'BountyHuntersGuild_Bounty_Nyx_VeryHard' }), 'Verified Bounty: (target) | Very High-Risk Target');
  assert.equal(titleFor({ title: 'Bounty Pyro Rehire', debug: 'BountyHuntersGuild_Bounty_Pyro_Rehire' }), 'Verified Bounty: (target)');
  const tip = (title, debug) => missionTips({ title, debug, description: '', hauling: [] }).some((t) => /fills in the name/.test(t.text));
  assert.equal(tip('Nyx Lawful Salvage - Easy', 'Adaigo_Nyx_Lawful_Salvage_Easy'), true);
  assert.equal(tip('Bounty Nyx - Very Hard', 'BountyHuntersGuild_Bounty_Nyx_VeryHard'), false, 'this one is known');
  assert.equal(tip('Wrecked Ships for Sale', 'RoughAndReady_Salvage_Easy'), false);
});

test('a place to mine is worth what the ore in an average ship rock sells for', () => {
  const { s } = make();
  for (const a of s.api.areas({})) {
    const rocks = a.groups.filter((g) => g.kind === 'ship').flatMap((g) => g.items).filter((i) => i.share != null);
    if (!rocks.length) assert.equal(a.worth, null, a.name); else assert.ok(a.worth >= 0, a.name);
  }
});

test('gear that sells says where it is found, and a card which goal it is for', () => {
  const r = world();
  const { s } = make({ data: r });
  for (const x of s.api.sellable()) assert.ok('found' in x);
  r.cstoneIndex.push({ id: 'card', name: 'PYAM Supervisor Keycard (Level 2)' }, { id: 'chip', name: 'Klescher Datachip' });
  const { s: more } = make({ data: r });
  const [card, chip] = ['PYAM Supervisor', 'Klescher Datachip'].map((q) => more.api.search(q)[0].id);
  assert.deepEqual(more.api.entry(card).goal, { id: 'exec-hangar', title: 'Win a ship from an Executive Hangar' });
  assert.ok(more.card(card).notes.some((n) => /Executive Hangar/.test(n)));
  assert.equal(more.api.entry(chip).goal, null);
});

test('the ship picked last counts everywhere, and typing another cargo space does not take it away', () => {
  const r = world();
  r.uexVehicles.push({ id: 77, name: 'Hauler', name_full: 'Test Hauler', uuid: 'hauler', scu: 10 }, { id: 78, name: 'Digger', name_full: 'Test Digger', uuid: 'digger', scu: 0 });
  const { s } = make({ data: r });
  const [one, two] = ['Digger', 'Hauler'].map((name) => s.api.ships({ q: name }).rows[0].id);
  s.api.coachSet({ shipId: one });
  assert.equal(s.api.coach().me.shipId, one);
  s.api.setSettings({ shipId: two });
  assert.equal(s.api.coach().me.shipId, two);
  s.api.setSettings({ scu: 7 });
  assert.equal(s.api.coach().me.shipId, two);
  s.api.setSettings({ shipId: '' }); // an empty name says "no ship", since the page with "Any ship" beside the cargo space is gone
  assert.equal(s.api.coach().me.shipId, null);
});
