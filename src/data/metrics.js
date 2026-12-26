'use strict';
// Which numbers matter when comparing two parts, per part type.
const dig = (o, p) => p.split('.').reduce((v, k) => v?.[k], o);
const KM = (v) => v / 1000;
const DEFS = {
  Shield: [
    ['hp', 'Shield HP', 'shield.max_health', 'high', ''],
    ['regen', 'Regen', 'shield.regen_rate', 'high', '/s'],
    ['delay', 'Delay after damage', 'shield.regen_delay.damage', 'low', 's'],
  ],
  Cooler: [['cooling', 'Cooling', 'cooler.coolant_segment_generation', 'high', '']],
  PowerPlant: [['power', 'Power', 'power_plant.power_segment_generation', 'high', '']],
  QuantumDrive: [
    ['speed', 'Speed', 'quantum_drive.standard_jump.drive_speed', 'high', ' km/s', KM],
    ['spool', 'Spool time', 'quantum_drive.standard_jump.spool_up_time', 'low', 's'],
    ['cooldown', 'Cooldown', 'quantum_drive.standard_jump.cooldown_time', 'low', 's'],
    ['fuel', 'Fuel use', 'quantum_drive.quantum_fuel_requirement', 'low', ''],
  ],
  WeaponGun: [
    ['dps', 'DPS', 'vehicle_weapon.damage.burst', 'high', ''],
    ['sustained', 'DPS over 60s', 'vehicle_weapon.damage.sustained_60s', 'high', ''],
    ['alpha', 'Damage per shot', 'vehicle_weapon.damage.alpha_total', 'high', ''],
    ['range', 'Range', 'vehicle_weapon.range', 'high', ' m'],
    ['velocity', 'Shot speed', 'vehicle_weapon.ammunition.speed', 'high', ' m/s'],
  ],
  Missile: [
    ['damage', 'Damage', 'missile.damage_total', 'high', ''],
    ['speed', 'Speed', 'missile.speed', 'high', ' m/s'],
    ['lock', 'Lock time', 'missile.lock_time', 'low', 's'],
    ['range', 'Lock range', 'missile.lock_range_max', 'high', ' m'],
  ],
  MissileLauncher: [
    ['count', 'Missiles', 'missile_rack.missile_count', 'high', ''],
    ['msize', 'Missile size', 'missile_rack.missile_size', 'high', ''],
  ],
  SalvageModifier: [
    ['speed', 'Scraping speed', 'weapon_modifier.salvage.salvage_speed_multiplier', 'high', '×'],
    ['radius', 'Beam width', 'weapon_modifier.salvage.radius_multiplier', 'high', '×'],
    ['efficiency', 'Material kept', 'weapon_modifier.salvage.extraction_efficiency', 'high', '%', (v) => Math.round(v * 100)],
  ],
  SalvageHead: [
    ['force', 'Pull', 'tractor_beam.force.max', 'high', ' kN', KM],
    ['range', 'Range', 'tractor_beam.range.max', 'high', ' m'],
  ],
  TractorBeam: [
    ['force', 'Pull', 'tractor_beam.force.max', 'high', ' kN', KM],
    ['range', 'Range', 'tractor_beam.range.max', 'high', ' m'],
    ['full', 'Full strength to', 'tractor_beam.range.full_strength_distance', 'high', ' m'],
    ['angle', 'Max angle', 'tractor_beam.range.max_angle', 'high', '°'],
  ],
  Radar: [
    ['ir', 'IR sensitivity', 'radar.sensitivity.infrared', 'high', ''],
    ['em', 'EM sensitivity', 'radar.sensitivity.electromagnetic', 'high', ''],
    ['assist', 'Aim assist from', 'radar.aim_assist.distance_min_assignment', 'high', ' m'],
  ],
};

function metricsFor(item) {
  return (DEFS[item.type] || []).flatMap(([key, label, path, better, unit, convert]) => {
    const v = dig(item, path);
    if (typeof v !== 'number' || !Number.isFinite(v)) return [];
    if (item.type === 'Missile' && (key === 'lock' || key === 'range') && !(item.missile.lock_range_max > 0)) return []; // a rocket flies where the ship points
    return [{ key, label, value: convert ? convert(v) : v, better, unit }];
  });
}

module.exports = { metricsFor, COMPONENT_TYPES: [...Object.keys(DEFS), 'Turret', 'BombLauncher', 'LifeSupportGenerator', 'WeaponMining', 'MiningModifier', 'EMP', 'QuantumInterdictionGenerator'] };
