// Small slice of the three sources, shaped like the real answers.
const NOW = Date.UTC(2026, 11, 23);
const s = (days) => Math.floor(NOW / 1000) - days * 86400;
const O3 = '26838ca7-418a-47d2-8429-7339ebbb8993';
const O6 = '1893e596-acaf-49bc-b367-e43e99c2925f';
const raw = () => ({
  uexCategories: [
    { id: 32, type: 'item', section: 'Vehicle Weapons', name: 'Guns' },
    { id: 18, type: 'item', section: 'Personal Weapons', name: 'Personal Weapons' },
    { id: 36, type: 'item', section: 'Commodities', name: 'Commodities' },
  ],
  uexTerminals: [
    { id: 107, name: 'CenterMass Area 18', displayname: 'CenterMass', star_system_name: 'Stanton', planet_name: 'ArcCorp', city_name: 'Area 18' },
    { id: 12, name: 'TDD Area 18', star_system_name: 'Stanton', planet_name: 'ArcCorp', city_name: 'Area 18' },
    { id: 75, name: "Samson & Son's", star_system_name: 'Stanton', planet_name: 'Hurston', outpost_name: "Samson & Son's" },
    { id: 90, name: 'Admin Ruin', star_system_name: 'Pyro', planet_name: 'Pyro VI', space_station_name: 'Ruin Station' },
  ],
  uexItemPrices: [
    { id_item: 1, id_category: 32, id_terminal: 107, price_buy: 15461, price_sell: 0, date_modified: s(4), item_name: 'Omnisky III Cannon', item_uuid: O3 },
    { id_item: 2, id_category: 32, id_terminal: 107, price_buy: 34786, price_sell: 9000, date_modified: null, date_added: null, item_name: 'Omnisky VI Cannon', item_uuid: O6 },
    { id_item: 3, id_category: 18, id_terminal: 107, price_buy: null, price_sell: 368, date_modified: s(30), item_name: 'LH86 Pistol', item_uuid: '' },
    { id_item: 3, id_category: 18, id_terminal: 90, price_buy: 700, price_sell: 410, date_modified: s(2), item_name: 'LH86 Pistol', item_uuid: '' },
    { id_item: 5848, id_category: 36, id_terminal: 12, price_buy: 0, price_sell: 9000, date_modified: s(1), item_name: 'Agricium', item_uuid: null },
  ],
  uexCommodities: [
    { id: 1, name: 'Agricium', code: 'AGRI', kind: 'Metal', is_illegal: 0, uuid: null },
    { id: 2, name: 'Aluminum', code: 'ALUM', kind: 'Metal', is_illegal: 0, uuid: null },
    { id: 3, name: 'WiDoW', code: 'WIDO', kind: 'Drug', is_illegal: 1, uuid: null },
  ],
  uexCommodityPrices: [
    { id_commodity: 1, id_terminal: 75, price_buy: 8000, price_sell: 0, scu_buy: 50, scu_buy_avg: 40, status_buy: 5, status_sell: 0, date_modified: s(1), commodity_name: 'Agricium' },
    { id_commodity: 1, id_terminal: 12, price_buy: 0, price_sell: 9500, scu_sell: 0, scu_sell_avg: 30, status_buy: 0, status_sell: 2, date_modified: s(2), commodity_name: 'Agricium' },
    { id_commodity: 1, id_terminal: 90, price_buy: 0, price_sell: 9900, scu_sell: 0, scu_sell_avg: 0, status_buy: 0, status_sell: 7, date_modified: s(2), commodity_name: 'Agricium' },
    { id_commodity: 3, id_terminal: 75, price_buy: 1000, price_sell: 0, scu_buy: 0, scu_buy_avg: 0, status_buy: 4, date_modified: s(1), commodity_name: 'WiDoW' },
    { id_commodity: 3, id_terminal: 12, price_buy: 0, price_sell: 5000, scu_sell: 0, scu_sell_avg: 0, status_sell: 1, date_modified: s(1), commodity_name: 'WiDoW' },
  ],
  uexVehicles: [{ id: 9, name: 'Gladius', name_full: 'Aegis Gladius', uuid: 'b6b59889', scu: 0, crew: '1' }],
  uexVehicleBuy: [{ id_vehicle: 9, id_terminal: 107, price_buy: 2381400, date_modified: s(3), vehicle_name: 'Gladius' }],
  uexVehicleRent: [{ id_vehicle: 9, id_terminal: 107, price_rent: 50000, date_modified: s(3), vehicle_name: 'Gladius' }],
  uexVersion: { live: '5.0.0' },
  cstoneIndex: [
    { id: O3, name: 'Omnisky III Cannon', Sold: 1 },
    { id: 'cs-lh86', name: 'LH86 Pistol', Sold: 1 },
    { id: 'cs-only', name: 'Aluminum Multi-Tool', Sold: 1 },
  ],
  cstonePages: { 'cs-only': { savedAt: NOW, rows: [{ location: 'Stanton - microTech - New Babbage - Shop', price: 1500, verifiedAt: NOW - 86400000 }] } },
  wikiComponents: [
    { uuid: O3, name: 'Omnisky III Cannon', type: 'WeaponGun', subType: 'Gun', size: 1, grade: 'A', itemClass: null, maker: 'Amon & Reese Co.', requiredTags: [], metrics: [{ key: 'dps', label: 'DPS', value: 243, better: 'high' }] },
    { uuid: O6, name: 'Omnisky VI Cannon', type: 'WeaponGun', subType: 'Gun', size: 2, grade: 'A', requiredTags: [], metrics: [{ key: 'dps', label: 'DPS', value: 300, better: 'high' }] },
  ],
  wikiVehicles: [
    { uuid: 'b6b59889', name: 'Gladius', slug: 'aegs-gladius', maker: 'Aegis Dynamics', cargo: 0, role: 'Light Fighter' },
    { uuid: 'zz', name: 'Gladius', slug: 'aegs-gladius-display', maker: 'Aegis Dynamics', cargo: 0 },
  ],
  wikiBlueprints: [
    { uuid: 'bp1', outputUuid: O3, name: 'Omnisky III Cannon', seconds: 540, time: '9 minutes', isDefault: false, missionCount: 1, type: 'Weapon Gun', ingredients: [{ name: 'Agricium', uuid: null, scu: 0.36, count: null }, { name: 'Hadanite', uuid: 'had', scu: null, count: 7 }] },
    { uuid: 'bp2', outputUuid: 'only-bp', name: 'Crafted Thing', seconds: 60, time: '1 minute', isDefault: true, missionCount: 0, type: 'Armor', ingredients: [] },
  ],
  wikiMissions: [],
  wikiVersion: '4.10.3-LIVE.13165946',
});
module.exports = { raw, NOW, O3, O6 };
