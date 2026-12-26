'use strict';
// Every site has its own word for the same kind of thing. These are the ones shown on screen.
const NAMES = {
  'Ship gun': ['Guns', 'WeaponGun', 'Weapon Gun'], Shield: ['Shield Generators', 'Shield'], 'Power plant': ['Power Plants', 'PowerPlant', 'Power Plant'],
  Cooler: ['Coolers', 'Cooler'], 'Quantum drive': ['Quantum Drives', 'QuantumDrive', 'Quantum Drive'], Radar: ['Radar'], 'Missile rack': ['Missile Racks', 'MissileLauncher'],
  Missile: ['Missiles', 'Missile'], 'Bomb rack': ['Bomb Racks', 'BombLauncher'], Bomb: ['Bombs', 'Bomb'], Turret: ['Turrets', 'Turret'], 'Life support': ['LifeSupportGenerator'],
  'Mining laser': ['Mining Laser Heads', 'WeaponMining', 'Weapon Mining'], 'Mining module': ['Mining Modules', 'MiningModifier', 'Mining Modifier'],
  'Salvage head': ['Salvage Beams', 'SalvageHead', 'Salvage Head'], 'Scraper module': ['Scraper Beams', 'SalvageModifier', 'Salvage Modifier'],
  'Tractor beam': ['Tractor Beams', 'TractorBeam', 'Tractor Beam'], 'Quantum enforcement': ['QuantumInterdictionGenerator'], 'Flight blade': ['Flight Blade', 'FlightController'],
  'Jump module': ['Jump Modules'], 'External fuel tank': ['External Fuel Tanks', 'ExternalFuelTank'], 'Docking collar': ['Docking Collars', 'Docking Collar', 'DockingCollar'], Gadget: ['Gadgets', 'Gadget/Gadget'],
  Helmet: ['Helmets', 'Helmet (Armor)', 'Char_Armor_Helmet'], 'Arm armor': ['Arms', 'Arms (Armor)', 'Char_Armor_Arms'], 'Torso armor': ['Torso', 'Torso (Armor)', 'Char_Armor_Torso'], 'Leg armor': ['Legs', 'Legs (Armor)', 'Char_Armor_Legs'],
  Backpack: ['Backpacks', 'Backpack (Armor)', 'Char_Armor_Backpack'], Undersuit: ['Undersuits', 'Undersuit (Armor)', 'Char_Armor_Undersuit'], Jacket: ['Jackets', 'Char_Clothing_Torso_1'], Footwear: ['Shoes', 'Char_Clothing_Feet'],
  Shirt: ['Shirts', 'Char_Clothing_Torso_0'], Hat: ['Hats', 'Char_Clothing_Hat'], Legwear: ['Char_Clothing_Legs'], Gloves: ['Char_Clothing_Hands'], Glasses: ['Char_Accessory_Eyes'],
  'Personal weapon': ['Personal Weapons', 'FPS Weapon', 'WeaponPersonal'], Knife: ['WeaponPersonal/Knife'], 'Grenade or flare': ['WeaponPersonal/Grenade'], 'Handheld tool': ['WeaponPersonal/Gadget'],
  'Weapon attachment': ['Attachments', 'Weapon Attachment', 'WeaponAttachment'], Magazine: ['WeaponAttachment/Magazine'], Food: ['Foods', 'Food'], Drink: ['Drinks', 'Drink'],
  'Medical item': ['FPS_Consumable/Medical', 'FPS_Consumable/MedPack', 'FPS_Consumable/OxygenCap'], 'Hacking tool': ['FPS_Consumable/Hacking'], 'Access card or chip': ['RemovableChip'], Harvestable: ['Misc/Harvestable'], Currency: ['Currency'],
  'Ship paint': ['Liveries'], mobiGlas: ['Mobiglas'], Decoration: ['Decorations', 'Misc/Personal', 'Misc/Trophy', 'Misc/Magazine', 'Misc/Flair_Wall_Picture', 'Misc/Flair_Static', 'Flair_Floor', 'Surface'], 'Ship module': ['Module'], Consumable: ['Consumables', 'FPS_Consumable'],
  Container: ['Container', 'InventoryContainer'], Item: ['Misc', 'Miscellaneous', 'null'],
};
const BY_WORD = new Map(Object.entries(NAMES).flatMap(([name, words]) => words.map((w) => [w, name])));
const TYPOS = { minteral: 'mineral', organics: 'organic' };
// UEX files these five under "Personal Weapons", also a look of them: XDL "Forest" Monocular Rangefinder.
const TOOLS = new Set(['Cambio SRT', 'MaxLift Tractor Beam', 'Pyro RYT Multi-Tool', 'APX Fire Extinguisher', 'XDL Monocular Rangefinder']);

/** What an entry is, in a few plain words. */
function whatIs({ kind, name, category, type }) {
  if (kind === 'commodity') {
    const word = String(category ?? '').toLowerCase();
    return !word || word === 'commodity' ? 'Cargo' : `Cargo, ${TYPOS[word] ?? word}`;
  }
  if (TOOLS.has(name?.includes('"') ? name.replace(/\s*"[^"]+"/, '') : name)) return 'Handheld tool';
  const word = category ?? type;
  if (!word) return kind === 'ship' ? 'Ship' : 'Item';
  if (kind === 'ship') return word.split(' / ')[0].toLowerCase().replace(/^./, (c) => c.toUpperCase());
  return BY_WORD.get(word) ?? word;
}

/** What the game files call a kind of thing, in the same words. Null where that says no more than "Item". */
function kindName(type, sub) {
  const name = BY_WORD.get(`${type}/${sub}`) ?? BY_WORD.get(type) ?? null;
  return name === 'Item' ? null : name;
}

/** What kind of job it is, for the middle of a sentence. "Other" says nothing, and Wikelo's trades stand next to his name anyway. */
const jobKind = (type) => (!type || type === 'Other' || type === 'Wikelo' ? null : type === 'Bounty Hunter' ? 'bounty hunting' : type.toLowerCase());

module.exports = { whatIs, kindName, jobKind, plainType: (word) => BY_WORD.get(word) ?? word ?? 'Item' };
