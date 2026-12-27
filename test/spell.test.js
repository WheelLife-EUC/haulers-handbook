'use strict';
// The game writes "Area18", the price sites "Area 18". On screen a place has one name only.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSpell } = require('../src/data/spell');

const PLACES = ['Area 18', 'ARC-L1 Wide Forest Station', 'ARC-L4 Faint Glen Station', 'CRU-L1 Ambitious Dream Station', 'New Babbage', 'HDMS-Edmond', "Samson & Son's Salvage Center", 'Ruin Station', 'Grim HEX', 'Port Tressler', 'The Golden Riviera', 'Levski', 'Orison', 'Yela', 'Kel-To', 'Pyro Gateway (Stanton)', 'Pyro Gateway (Nyx)', 'Mining Base #1XA-3GI', "Rod's Fuel 'N Supplies"].map((name) => ({ name }));
const spell = createSpell(PLACES);

test('a place gets the name the lists have, whatever it is written like', () => {
  for (const [text, want] of [
    ['Deliver 3/5 SCU of Agricium to Area18', 'Deliver 3/5 SCU of Agricium to Area 18'],
    ['Go to ARC L1 Wide Forest Station', 'Go to ARC-L1 Wide Forest Station'],
    ['Refinery order at ARC L1', 'Refinery order at ARC-L1'],
    ['Collect 0/12 SCU of Waste from HDMS Edmond', 'Collect 0/12 SCU of Waste from HDMS-Edmond'],
    ['Meet at Samson and co, then Samson & Sons.', "Meet at Samson and co, then Samson & Son's."],
    ['GRIMHEX, port tressler; NewBabbage', 'Grim HEX, Port Tressler; New Babbage'],
    ['area 18', 'Area 18'],
    ['Pick it up at THE GOLDEN RIVIERA now', 'Pick it up at The Golden Riviera now'],
    ['Pyro Gateway Stanton (closed), Pyro Gateway(Nyx) and Pyro Gateway (Stanton)', 'Pyro Gateway (Stanton) (closed), Pyro Gateway (Nyx) and Pyro Gateway (Stanton)'],
    ['mining base 1xa 3gi, then Rods Fuel N Supplies', "Mining Base #1XA-3GI, then Rod's Fuel 'N Supplies"],
  ]) assert.equal(spell(text), want, text);
});
test('the longest name counts, and what is right stays as it is', () => {
  assert.equal(spell('From CRU-L1 Ambitious Dream Station to Orison'), 'From CRU-L1 Ambitious Dream Station to Orison');
  assert.equal(spell('ARC-L4 Faint Glen'), 'ARC-L4 Faint Glen', 'what is no name is not guessed at');
});
test('a single word in small letters may be an ordinary word', () => {
  assert.equal(spell('a prospect for ruin at levski and orison'), 'a prospect for ruin at levski and orison');
  assert.equal(createSpell([{ name: 'Launchpad' }])('a launch pad for beginners'), 'a launch pad for beginners', 'and so may two that make one name');
  assert.deepEqual(['LEVSKI', 'NewBabbage', 'Pyro GATEWAY nyx'].map(spell), ['Levski', 'New Babbage', 'Pyro Gateway (Nyx)'], 'a capital makes it a name');
});
test('words that only look alike stay', () => {
  for (const text of ['Areas 18 and 19', 'Area 180', 'Yellow', 'Kelton', 'Wide Forest', 'New, Babbage stands alone', 'A real 18 SCU box']) assert.equal(spell(text), text);
});
test('nothing to read, or no places yet, is no reason to stop', () => {
  assert.deepEqual([spell(''), spell(null), spell(undefined), spell(5), spell('...')], ['', '', '', '5', '...']);
  assert.equal(createSpell([])('Area18'), 'Area18');
  assert.equal(createSpell()('Area18'), 'Area18');
  assert.equal(createSpell([{ name: null }, {}, { name: 'X' }])('X marks'), 'X marks');
});
test('the clinic of Grim HEX, as the game names it in a job, is Grim HEX, but only where the lists have that', () => {
  assert.equal(spell('Deliver 0/3 SCU of Medical Supplies to Green Imperial Medical'), 'Deliver 0/3 SCU of Medical Supplies to Grim HEX');
  assert.equal(spell('Green Imperial Housing Exchange'), 'Grim HEX');
  assert.equal(createSpell([{ name: 'Levski' }])('Go to Green Imperial Medical'), 'Go to Green Imperial Medical');
});
