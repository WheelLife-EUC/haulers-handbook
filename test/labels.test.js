const test = require('node:test');
const assert = require('node:assert/strict');
const { whatIs } = require('../src/data/labels');

test('says what something is in plain words, whichever site named it', () => {
  assert.equal(whatIs({ kind: 'item', category: 'Guns' }), 'Ship gun');
  assert.equal(whatIs({ kind: 'item', category: 'Torso (Armor)' }), 'Torso armor');
  assert.equal(whatIs({ kind: 'item', category: null, type: 'QuantumDrive' }), 'Quantum drive');
  assert.equal(whatIs({ kind: 'commodity', category: 'Minteral' }), 'Cargo, mineral');
  assert.equal(whatIs({ kind: 'commodity', category: 'Commodity' }), 'Cargo');
  assert.equal(whatIs({ kind: 'ship', category: 'Light Fighter' }), 'Light fighter');
  assert.equal(whatIs({ kind: 'item', category: null }), 'Item');
  assert.equal(whatIs({ kind: 'item', category: 'Something New' }), 'Something New');
});

test("the game's own class names become the same plain words, and what says nothing stays unnamed", () => {
  const { kindName } = require('../src/data/labels');
  assert.equal(kindName('Char_Armor_Helmet', 'Heavy'), 'Helmet');
  assert.equal(kindName('Char_Clothing_Torso_1', 'UNDEFINED'), 'Jacket');
  assert.equal(kindName('WeaponPersonal', 'Medium'), 'Personal weapon');
  assert.equal(kindName('WeaponPersonal', 'Knife'), 'Knife');
  assert.equal(kindName('RemovableChip', 'SystemAccess'), 'Access card or chip');
  assert.equal(kindName('Misc', 'UNDEFINED'), null);
  assert.equal(kindName(undefined, undefined), null);
});
test('a figure to put on a shelf is a decoration', () => {
  assert.equal(whatIs({ kind: 'item', category: 'Surface' }), 'Decoration');
});
test('the five tools that the price site files under personal weapons are tools', () => {
  for (const name of ['Cambio SRT', 'MaxLift Tractor Beam', 'Pyro RYT Multi-Tool', 'APX Fire Extinguisher', 'XDL Monocular Rangefinder']) assert.equal(whatIs({ kind: 'item', name, category: 'Personal Weapons' }), 'Handheld tool', name);
  for (const name of ['XDL "Forest" Monocular Rangefinder', 'Cambio "Heartthrob" SRT']) assert.equal(whatIs({ kind: 'item', name, category: 'Personal Weapons' }), 'Handheld tool', 'also with the name of a look in it');
  assert.equal(whatIs({ kind: 'item', name: 'Arclight "Boneyard" Pistol', category: 'Personal Weapons' }), 'Personal weapon');
  assert.equal(whatIs({ kind: 'item', name: 'Arclight Pistol', category: 'Personal Weapons' }), 'Personal weapon');
  assert.equal(whatIs({ kind: 'item', name: 'MaxLift Tractor Beam Battery', category: 'Attachments' }), 'Weapon attachment');
});
