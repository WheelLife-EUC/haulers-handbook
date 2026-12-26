'use strict';
const num = (n) => (Math.round(n * 10) / 10).toLocaleString('en-US');
const ok = (n) => typeof n === 'number' && Number.isFinite(n);

/** Stats of a gun, armor piece, backpack, medical item or snack, read from its own wiki record. */
function gearStats(item) {
  const out = [];
  const add = (label, value) => { if (value != null && value !== '') out.push({ label, value: String(value) }); };
  const w = item?.personal_weapon;
  if (w) {
    add('Type', [w.class, w.type].filter(Boolean).join(' '));
    if (ok(w.damage?.dps_total)) add('DPS', num(w.damage.dps_total));
    if (ok(w.damage_per_shot)) add('Damage per shot', `${num(w.damage_per_shot)}${w.pellets_per_shot > 1 ? ` × ${w.pellets_per_shot} pellets` : ''}`);
    if (ok(w.rpm)) add('Rate of fire', `${num(w.rpm)} rpm`);
    if (ok(w.effective_range)) add('Range', `${num(w.effective_range)} m`);
    if (w.capacity) add('Magazine', num(w.capacity));
  }
  const a = item?.suit_armor ?? item?.clothing;
  if (a) {
    if (item.sub_type && !/undefined/i.test(item.sub_type)) add('Weight', item.sub_type);
    const less = a.damage_resistance_map?.physical_change;
    if (ok(less) && less !== 0) add('Damage taken', `${num(Math.abs(less) * 100)}% ${less < 0 ? 'less' : 'more'}`);
    if (ok(a.temp_resistance_min) && ok(a.temp_resistance_max)) add('Temperature', `${a.temp_resistance_min} to ${a.temp_resistance_max} °C`);
    if (ok(a.radiation_resistance?.maximum_radiation_capacity)) add('Radiation', `${num(a.radiation_resistance.maximum_radiation_capacity)} REM`);
  }
  const box = item?.inventory;
  if (ok(box?.scu_converted)) add('Holds', `${num(box.scu_converted)} ${box.unit ?? ''}`.trim());
  else if (ok(box?.scu) && box.scu > 0) add('Holds', `${num(box.scu)} SCU`);
  const f = item?.food;
  if (f) {
    if (Number(f.nutritional_density_rating)) add('Food rating', f.nutritional_density_rating);
    if (Number(f.hydration_efficacy_index)) add('Drink rating', f.hydration_efficacy_index);
    const effects = (f.effects ?? []).filter((e) => e && e !== 'None');
    if (effects.length) add('Effects', effects.join(', '));
  }
  const volume = item?.dimension;
  if (out.length && ok(volume?.volume_converted)) add('Takes up', `${num(volume.volume_converted)} ${volume.volume_converted_unit ?? ''}`.trim());
  return out;
}

module.exports = { gearStats };
