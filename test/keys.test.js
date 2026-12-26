'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readKeys, source, part } = require('../src/data/keys');
const { findKeys } = require('../src/data/search');

// Records as they stand in the dump of build 5.0.205.51942, only fewer of them.
const act = (name, label, defaults, more = {}) => ({
  name, label: label ?? name, labelKey: label ? `@ui_${name}` : null, descriptionKey: null, category: null, categoryKey: null, activationMode: 'press',
  defaults: { keyboard: null, mouse: null, gamepad: null, joystick: null, ...defaults }, optionGroup: null, flags: {}, ...more,
});
const file = (maps) => ({ _schema: 'game-keybinds@1', _build: '5.0.205.51942', actionmaps: Object.entries(maps).map(([name, actions]) => ({ name, version: '1', label: null, labelKey: null, actions })) });
const read = (maps, label) => readKeys(file(maps), label);
const one = (rows, action) => { const hit = rows.filter((r) => r.action === action); assert.equal(hit.length, 1, `${action}: ${hit.length} rows`); return hit[0]; };

test('one key can do three things: pressed, held, and with Alt', () => {
  const rows = read({ spaceship_movement: [
    act('v_toggle_landing_system', 'Landing System (Toggle)', { keyboard: ['n'], gamepad: ['dpad_down'] }, { activationMode: 'tap' }),
    act('v_autoland', 'Autoland', { keyboard: ['n'], gamepad: ['dpad_down'], joystick: ['button12'] }, { activationMode: 'delayed_press' }),
    act('v_atc_request', 'Request Landing', { keyboard: ['lalt+n'] }, { activationMode: 'tap' }),
  ] });
  assert.deepEqual(rows.map((r) => [r.group, r.keys, r.how, r.device]), [
    ['Landing and docking', ['N'], 'press', null], ['Landing and docking', ['N'], 'hold', null], ['Landing and docking', ['Left Alt', 'N'], 'press', null],
  ]);
  assert.match(rows[0].action, /landing gear/i);
  assert.match(rows[0].called, /Landing System/); // the game's own word still finds it
});
test('Alt, Ctrl and Shift come first, however the game writes it', () => {
  const rows = read({
    seat_general: [act('v_emergency_exit', 'Emergency Exit Seat', { keyboard: ['u+lshift'] }, { activationMode: 'tap' })],
    spaceship_power: [act('v_engineering_assignment_engine_decrease', 'Engines - Decrease (Tap)', { keyboard: ['f6+lalt'] }, { activationMode: 'tap' })],
    player: [act('melee_block', 'Melee - Block (Hold)', { mouse: ['mouse1_2'] }, { activationMode: 'hold' })],
  });
  assert.deepEqual(rows.map((r) => r.keys).sort(), [['Left Alt', 'F6'], ['Left Mouse', 'Right Mouse'], ['Left Shift', 'U']]);
});
test('press, hold and double tap follow what the game listens for', () => {
  const rows = read({
    player: [
      act('moveforward', 'Move Forward', { keyboard: ['w'] }, { activationMode: 'hold' }),
      act('melee_dodgeLeft', 'Dodge left', { keyboard: ['a'] }, { activationMode: 'double_tap_nonblocking' }),
      act('attack1', 'Firearm - Attack', { mouse: ['mouse1'] }, { activationMode: 'all' }),
    ],
    prone: [act('prone_rollleft', 'Roll Left (while Prone)', { keyboard: ['q'] }, { activationMode: 'tap', perDeviceActivation: { keyboard: 'double_tap', gamepad: 'tap' } })],
    spaceship_movement: [act('v_roll_left', 'Roll left', { keyboard: ['q'] }, { activationMode: null, flags: { onPress: 1, onRelease: 1, always: 1 } })],
    spaceship_power: [act('v_engineering_assignment_engine_max', 'Engines - Set to Max (Hold)', { keyboard: ['f6'] }, { activationMode: null, flags: { onHold: 1, holdTriggerDelay: 0.25 } })],
  });
  const how = Object.fromEntries(rows.map((r) => [r.called, r.how]));
  assert.deepEqual(how, { 'Move Forward': 'hold', 'Dodge left': 'double tap', 'Firearm - Attack': 'press or hold', 'Roll Left (while Prone)': 'double tap', 'Roll left': 'hold', 'Engines - Set to Max (Hold)': 'hold' });
});
test('both turns of the wheel are one row, and so is the mouse in all directions', () => {
  const rows = read({
    spaceship_movement: [
      act('v_ifcs_speed_limiter_increment', 'Speed Limiter - Step Up (tap)', { keyboard: ['lalt+mwheel_up'] }), act('v_ifcs_speed_limiter_decrement', 'Speed Limiter - Step Down (tap)', { keyboard: ['lalt+mwheel_down'] }),
      act('v_yaw_mouse', 'Yaw', { mouse: ['maxis_x'] }, { activationMode: null }), act('v_pitch_mouse', 'Pitch', { mouse: ['maxis_y'] }, { activationMode: null }),
    ],
    spectator: [act('spectate_zoom', 'Spectator Camera Zoom', { mouse: ['maxis_z'] }, { activationMode: null }), act('spectate_zoom_in', 'Spectator Camera Zoom In', { mouse: ['mwheel_up'] }), act('spectate_zoom_out', 'Spectator Camera Zoom Out', { mouse: ['mwheel_down'] })],
  });
  assert.deepEqual(rows.map((r) => [r.keys, r.also, r.how]), [[['Mouse'], [], 'move'], [['Left Alt', 'Mouse Wheel'], [], 'turn'], [['Mouse Wheel'], [], 'turn']]);
});
test('actions that do the same share one row that keeps every key', () => {
  const pin = (n) => act(`v_target_toggle_lock_index_${n}`, `Pin Index ${n} - Lock / Unlock Pinned Target`, { keyboard: [`${n}`] }, { activationMode: 'tap' });
  const rows = read({
    spaceship_targeting: [pin(1), pin(2), pin(3)],
    spaceship_targeting_advanced: [act('v_target_cycle_hostile_fwd', 'Cycle Lock - Hostiles - Forward', { keyboard: ['5'] }, { activationMode: 'tap' }), act('v_target_cycle_hostile_reset', 'Cycle Lock - Hostiles - Reset to Closest', { keyboard: ['5'] }, { activationMode: 'tap' })],
    default: [act('focus_on_chat_textinput', 'Chat Window Focus', { keyboard: ['enter', 'np_enter'] })],
    spaceship_movement: [act('v_strafe_trim_reset_long', 'Throttle - Trim - Release (Long Press)', { keyboard: ['x'] }, { activationMode: 'delayed_press' }), act('v_strafe_trim_reset_short', 'Throttle - Trim - Release (Short Press)', { keyboard: ['x'] }, { activationMode: 'tap' })],
  });
  const by = (group) => rows.filter((r) => r.group === group).map((r) => [r.keys, r.also, r.how]);
  assert.deepEqual(by('Targeting'), [[['5'], [], 'press'], [['1'], [['2'], ['3']], 'press']]);
  assert.deepEqual(by('Chat and voice'), [[['Enter'], [['Numpad Enter']], 'press']]);
  assert.deepEqual(by('Flying'), [[['X'], [], 'press or hold']]);
});
test('an action that works on foot, in a ship and in a car is listed once', () => {
  const same = () => act('mobiglas', 'mobiGlas (Toggle)', { keyboard: ['f1'] });
  const rows = read({ spaceship_hud: [same()], player: [same()], vehicle_general: [same()] });
  assert.deepEqual(rows.map((r) => [r.group, r.keys]), [['mobiGlas and menus', ['F1']]]);
});
test('the same key name can mean something else in a car', () => {
  const rows = read({ spaceship_movement: [act('v_yaw_left', 'Yaw left', { keyboard: ['left'] })], vehicle_driver: [act('v_yaw_left', 'Turn Left', { keyboard: ['a'] })] });
  assert.deepEqual(rows.map((r) => [r.group, r.keys]), [['Flying', ['Left Arrow']], ['Ground vehicles', ['A']]]);
});
test('developer tools, actions without a key and actions the game has no name for are left out', () => {
  const rows = read({
    debug: [act('debug_god_mode', 'God mode', { keyboard: ['f10'] })],
    default: [act('flymode', null, { keyboard: ['f3'] }), act('toggle_trackview', null, { keyboard: [']'] })],
    player: [act('toggle_magboots', 'Magnetic Boots (Toggle)', { keyboard: [] }), act('hmd_rotateyaw', 'Look', { keyboard: ['hmd_yaw'] }), act('lost', '@ui_CILost', { keyboard: ['k'] })],
  });
  assert.deepEqual(rows, []);
});
test('map and hacking keys have no name in the game, but plain ones here', () => {
  const pan = (way, key) => act(`mapui_pan_${way}`, null, { keyboard: [key] }, { activationMode: 'hold' });
  const row = one(read({ mapui: [pan('forward', 'w'), pan('left', 'a'), pan('back', 's'), pan('right', 'd')] }), 'Move the map');
  assert.deepEqual([row.group, row.keys, row.also, row.how, row.called], ['Map', ['W'], [['A'], ['S'], ['D']], 'hold', '']);
});
test('something added in a later patch still shows up, with the game\'s own label tidied', () => {
  const words = { 'ui_CINew,P': 'Shield Dome - Toggle On / Off (Long Press)' };
  const added = act('v_dome', '@ui_CINew', { keyboard: ['lctrl+k'] }, { activationMode: 'delayed_press_long' });
  const maps = { spaceship_weapons: [added], spaceship_refueling: [act('v_hose', 'Fuel Hose - VTOL Mode', { keyboard: ['insert'] })] };
  for (const label of [words, new Map(Object.entries(words)), (key) => (key === '@ui_CINew' ? words['ui_CINew,P'] : null)]) {
    assert.deepEqual(read(maps, label).map((r) => [r.group, r.action, r.keys, r.how]), [['Ship weapons', 'Shield dome: toggle on / off', ['Left Ctrl', 'K'], 'hold'], ['Other', 'Fuel hose: VTOL mode', ['Insert'], 'press']]);
  }
});
test('a binding that only a controller has says so, and the sticks themselves are left out', () => {
  const rows = read({
    player: [act('inspect', 'Inspect Item', { keyboard: [], gamepad: ['dpad_left'], joystick: [] }, { activationMode: 'tap', perDeviceActivation: { gamepad: 'double_tap' } }), act('gp_movex', 'Move Left / Right', { gamepad: ['thumblx'] }, { activationMode: null })],
    spaceship_movement: [act('v_roll', 'Roll', { gamepad: ['thumbrx'], joystick: ['rotz'] }, { activationMode: null }), act('v_strafe_vertical', 'Strafe up / down (abs.)', { gamepad: ['shoulderl+thumbly'] }, { activationMode: null })],
  });
  assert.deepEqual(rows.map((r) => [r.device, r.keys, r.how]), [['gamepad', ['D-pad Left'], 'double tap']]);
});
test('groups come in a fixed order, whatever the order in the file', () => {
  const rows = read({ player_emotes: [act('emote_cs_yes', 'Yes', { keyboard: ['np_4'] })], spaceship_movement: [act('v_space_brake', 'Spacebrake', { keyboard: ['x'] })], player: [act('jump', 'Jump', { keyboard: ['space'] })] });
  assert.deepEqual(rows.map((r) => r.group), ['On foot', 'Flying', 'Emotes']);
});
test('an empty or unknown file gives an empty list', () => {
  assert.deepEqual(readKeys({}, null), []);
  assert.deepEqual(readKeys({ actionmaps: [] }), []);
});
test('hooks up like the other sources', () => {
  assert.deepEqual(source, { name: 'gameKeys', label: 'Default keys', host: 'github', maxAgeHours: 168, shape: 1, file: 'keybinds' });
  assert.deepEqual(part({ m: { raw: {} } }).api.keys(), []);
  assert.deepEqual(part({ m: { raw: { gameKeys: [1] } } }).api.keys(), [1]);
});

// --- Finding them on the screen ---
const row = (action, keys, more = {}) => ({ group: 'Flying', action, keys, also: [], how: 'press', note: null, device: null, called: '', ...more });
const ROWS = [
  row('Ask for permission to land or take off', ['Left Alt', 'N'], { called: 'Request Landing' }), row('Landing gear down or up', ['N']), row('Land or take off automatically', ['N'], { how: 'hold', called: 'Autoland' }),
  row('Slide left', ['A'], { called: 'Strafe left' }), row('Space brake', ['X']), row('Fly up', ['Space'], { how: 'hold' }), row('Headlights on or off', ['L']), row('Next camera view', ['F4']), row('Open the game menu', ['F1']), row('Talk', ['Numpad +'], { how: 'hold' }),
  row('Pick an answer', ['1'], { also: [['2'], ['3']] }), row('Signal left', ['Numpad 1']), row('Aim', ['Right Mouse']), row('Zoom', ['Mouse Wheel'], { how: 'turn' }), row('Push off from a surface', ['Space'], { group: 'Spacewalking (EVA)' }),
];
const found = async (q) => findKeys(ROWS, q).map((r) => r.action);

test('a search finds an action by our words and by those in the game options', async () => {
  assert.deepEqual(await found('landing gear'), ['Landing gear down or up']);
  assert.deepEqual(await found('STRAFE'), ['Slide left']);
  assert.deepEqual(await found('lights'), ['Headlights on or off']);
  assert.deepEqual(await found('  '), ROWS.map((r) => r.action));
  assert.deepEqual(await found('teleport'), []);
});
test('a letter or an F key finds that key, alone first and then together with others', async () => {
  assert.deepEqual(await found('n'), ['Landing gear down or up', 'Land or take off automatically', 'Ask for permission to land or take off']);
  assert.deepEqual(await found('F4'), ['Next camera view']);
  assert.deepEqual(await found('f'), []);
  assert.deepEqual(await found('2'), ['Pick an answer']);
  assert.deepEqual(await found('1'), ['Pick an answer', 'Signal left']);
});
test('keys can be typed together, by the names people use for them', async () => {
  for (const q of ['alt n', 'Alt+N', 'left alt + n']) assert.deepEqual(await found(q), ['Ask for permission to land or take off'], q);
  assert.deepEqual(await found('rmb'), ['Aim']);
  assert.deepEqual(await found('scroll'), ['Zoom']);
  assert.deepEqual(await found('numpad +'), ['Talk']);
});
test('a key that is also a word shows the key before the word', async () => {
  assert.deepEqual(await found('space'), ['Fly up', 'Push off from a surface', 'Space brake']);
});
test('a key and a word narrow each other down, and small words do not count', async () => {
  assert.deepEqual(await found('hold n'), ['Land or take off automatically']);
  assert.deepEqual(await found('how do I land'), ['Ask for permission to land or take off', 'Landing gear down or up', 'Land or take off automatically']);
  assert.deepEqual(await found('what is the landing gear key'), ['Landing gear down or up']);
  assert.deepEqual(await found('a'), ['Slide left']);
});
test('asked with words, the service gives the rows that the search at the top finds, best first', () => {
  const key = (action, keys, more) => ({ group: 'Flying', action, keys, also: [], how: 'press', note: null, device: null, called: '', ...more });
  const rows = [key('Ask for permission to land or take off', ['Left Alt', 'N']), key('Landing gear down or up', ['N']), key('Land or take off automatically', ['N'], { how: 'hold' }), key('Headlights on or off', ['L'])];
  const { keys } = part({ m: { raw: { gameKeys: rows } } }).api;
  assert.deepEqual(keys({ q: 'n' }).map((r) => r.action), ['Landing gear down or up', 'Land or take off automatically', 'Ask for permission to land or take off']);
  for (const q of ['n', 'Alt+N', 'landing gear', 'hold n', 'lights', 'teleport', ' ']) assert.deepEqual(keys({ q }), findKeys(rows, q), q);
  for (const none of [undefined, null, {}, { q: '' }, { q: null }, { q: 7 }, 'n', 7]) assert.deepEqual(keys(none), rows, 'without words all of them');
  assert.deepEqual(part({ m: { raw: {} } }).api.keys({ q: 'n' }), []);
});
