'use strict';
// Which key does what: the keys the game starts out with, from a dump of its files, in the words a player would use.
const { findKeys } = require('./search');

const source = { name: 'gameKeys', label: 'Default keys', host: 'github', maxAgeHours: 168, shape: 1, file: 'keybinds' };

// Group, then the part of the key file, then each action: its words, or [words, { how, note }] where the file alone would mislead or says too little.
// Two actions with the same words become one row with both keys. The notes come from the game's own tutorial and hint texts.
const WORDS = {
  'On foot': {
    player: {
      moveforward: 'Walk forward', moveback: 'Walk backward', moveleft: 'Walk left', moveright: 'Walk right', rotateyaw: 'Look around', rotatepitch: 'Look around',
      sprint: 'Sprint', fixed_speed_increment: 'Walk faster or slower', fixed_speed_decrement: 'Walk faster or slower', jump: 'Jump', jump_hold: 'Jump thrusters', ledgegrab: 'Climb up a ledge',
      crouch: ['Crouch', { how: 'press' }], prone: 'Lie down (prone)', leanleft: 'Lean left', leanright: 'Lean right', toggle_flashlight: 'Flashlight on or off',
      toggleEquipHelmet: 'Put your helmet on or take it off', toggleAttachHelmet: 'Hang your helmet on your hip or put it back on', visor_wipe: 'Wipe the helmet visor',
    },
    prone: { prone_rollleft: 'Roll left while lying down', prone_rollright: 'Roll right while lying down' },
  },
  'Fighting on foot': {
    player: {
      attack1: 'Fire', zoom: 'Aim down the sight', stabilize: 'Hold your breath while aiming', interact_with_scope: ['Scope zoom or night vision', { note: 'While you aim, if the scope can do it.' }],
      attackSecondary: 'Second function of a tool', reload: 'Reload', reloadSecondary: 'Reload the secondary fire', ammoRepool: 'Repack ammunition between magazines', weapon_change_firemode: 'Change the fire mode',
      weapon_auxiliary_action: 'Use the attachment under the barrel', weapon_zeroing_increase: 'Set the sight for a longer distance', weapon_zeroing_decrease: 'Set the sight for a shorter distance',
      select_primary_pit: 'Take out the primary weapon', select_secondary_pit: 'Take out the secondary weapon', select_sidearm_pit: 'Take out the sidearm', select_meleeweapon_pit: 'Take out the melee weapon',
      select_gadget_pit: 'Take out the gadget', selectUnarmedCombat: 'Fight with bare hands',
      throw_overhand: 'Throw overarm', throw_underhand: 'Throw underarm', holster: 'Put the weapon away', toggle_lowered: 'Raise or lower the weapon', customize: 'Change the weapon\'s attachments',
      melee_AttackLightLeft: 'Melee: quick hit, left', melee_AttackLightRight: 'Melee: quick hit, right', melee_AttackHeavyLeft: 'Melee: heavy hit, left', melee_AttackHeavyRight: 'Melee: heavy hit, right', melee_block: 'Melee: block',
      melee_dodgeLeft: 'Melee: dodge left', melee_dodgeRight: 'Melee: dodge right', melee_dodgeBack: 'Melee: dodge back', weapon_melee: 'Hit with the weapon you hold',
      takedown_nonLethal: 'Takedown that does not kill', takedown_lethal: 'Takedown that kills',
    },
    player_choice: {
      pc_qs_weapons_pit_primary: ['Pick from the weapon wheel', { how: 'hold' }], pc_qs_weapons_pit_secondary: ['Pick from the weapon wheel', { how: 'hold' }], pc_qs_weapons_pit_sidearm: ['Pick from the weapon wheel', { how: 'hold' }],
      pc_qs_grenades: 'Pick something to throw',
    },
  },
  'Interacting and inventory': {
    player_choice: {
      pc_interaction_mode: ['Use what you look at', { how: 'press or hold', note: 'Press for the usual thing. Hold to see all options and pick one with the mouse.' }], pc_select: ['Pick an option while you hold the use key', { how: 'press' }],
      pc_zoom_in: 'Zoom in or out while you hold the use key', pc_zoom_out: 'Zoom in or out while you hold the use key', pc_focus: 'Focus on what you look at',
      pc_item_primary: ['Use the item in your hand', { how: 'press', note: 'Such as food or a drink.' }], pc_personal_thought: 'Open your inner thought menu',
      pc_pit_inventory: 'Open or close the inventory', pc_camera_orbit: 'Turn the camera in the inventory', pc_pit_looting: 'Open the loot screen', pc_pit_looting_toggle_view: 'Change the view on the loot screen',
      pc_pit_looting_toggle_weapon_attachments: 'Show or hide weapon attachments on the loot screen', pc_qs_consumables: 'Pick a consumable',
    },
    player: {
      inspect: 'Look closely at the item in your hand', ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`pc_conversation_option${n}`, ['Pick an answer in a conversation', { how: 'press' }]])),
    },
  },
  'Healing and respawning': {
    player: {
      melee_AttackSyringeStab: 'Use a medical pen on someone else', downedRevivalRequest: ['Call for rescue while you are down', { note: 'Sends out a rescue beacon with a reward that you pay.' }], force_respawn: 'Give up and respawn',
    },
    incapacitated: { incapacitatedRespawn: 'Stop waiting for rescue and respawn' },
    default: { respawn: 'Respawn when the game asks' },
  },
  'Spacewalking (EVA)': {
    zero_gravity_eva: {
      eva_strafe_forward: 'Float forward', eva_strafe_back: 'Float backward', eva_strafe_left: 'Float left', eva_strafe_right: 'Float right', eva_strafe_up: 'Float up', eva_strafe_down: 'Float down',
      eva_view_yaw_mouse: 'Look and turn', eva_view_pitch_mouse: 'Look and turn', eva_roll_left: 'Roll left', eva_roll_right: 'Roll right', eva_brake: 'Brake', eva_boost: 'Boost', eva_toggle_headlook_mode: 'Look around without turning',
    },
    zero_gravity_traversal: { zgt_launch: 'Push off from a surface', zgt_detach: 'Let go of a surface' },
  },
  'Cockpit and power': {
    spaceship_general: { v_flightready: 'Switch the ship on (flight ready)', v_self_destruct: 'Self-destruct' },
    default: { pl_exit: ['Leave the seat', { how: 'hold', note: 'To get up from a bed or a chair, a press is enough.' }] },
    seat_general: {
      v_emergency_exit: 'Leave the seat in an emergency', v_eject: 'Eject', v_operator_mode_cycle_forward: 'Next operator mode', v_cycle_industrial_mode: 'Next industrial mode, such as mining or salvage',
      v_toggle_refuel_mode: 'Refueling mode on or off', v_light_amplification_toggle: 'Night vision on or off', v_toggle_all_portlocks: 'Lock or unlock all ports',
    },
    lights_controller: { v_lights: 'Headlights on or off' },
    vehicle_mfd: { v_mfd_interact_cycle_forwards_short: 'Next page on a cockpit screen', v_mfd_interact_cycle_backwards_short: 'Previous page on a cockpit screen' },
    player_choice: { pc_screen_focus_up: 'Go to another cockpit screen', pc_screen_focus_left: 'Go to another cockpit screen', pc_screen_focus_down: 'Go to another cockpit screen', pc_screen_focus_right: 'Go to another cockpit screen' },
    spaceship_power: {
      v_power_toggle: 'All power on or off', v_power_toggle_weapons: 'Weapons on or off', v_power_toggle_thrusters: 'Thrusters on or off', v_power_toggle_shields: 'Shields on or off',
      v_engineering_assignment_weapons_increase: 'More power to the weapons', v_engineering_assignment_weapons_decrease: 'Less power to the weapons', v_engineering_assignment_weapons_max: 'Most power to the weapons', v_engineering_assignment_weapons_min: 'Least power to the weapons',
      v_engineering_assignment_engine_increase: 'More power to the engines', v_engineering_assignment_engine_decrease: 'Less power to the engines', v_engineering_assignment_engine_max: 'Most power to the engines', v_engineering_assignment_engine_min: 'Least power to the engines',
      v_engineering_assignment_shields_increase: 'More power to the shields', v_engineering_assignment_shields_decrease: 'Less power to the shields', v_engineering_assignment_shields_max: 'Most power to the shields', v_engineering_assignment_shields_min: 'Least power to the shields',
      v_engineering_assignment_reset: 'Reset how the power is split', v_power_throttle_up: 'Power throttle up', v_power_throttle_down: 'Power throttle down', v_power_throttle_max: 'Power throttle to the highest', v_power_throttle_min: 'Power throttle to the lowest',
    },
  },
  Flying: {
    spaceship_movement: {
      v_yaw_mouse: 'Steer', v_pitch_mouse: 'Steer', v_pitch_up: ['Nose up', { how: 'hold' }], v_pitch_down: ['Nose down', { how: 'hold' }], v_yaw_left: 'Nose left', v_yaw_right: 'Nose right', v_roll_left: 'Roll left', v_roll_right: 'Roll right',
      v_toggle_yaw_roll_swap: 'Swap turning and rolling', v_strafe_forward: 'Fly forward', v_strafe_back: 'Fly backward', v_strafe_left: 'Slide left', v_strafe_right: 'Slide right', v_strafe_up: 'Fly up', v_strafe_down: 'Fly down',
      v_afterburner: ['Boost', { how: 'hold' }], v_space_brake: 'Space brake', v_ifcs_throttle_swap_mode: ['Cruise control on or off', { note: 'Keeps the speed you have.' }],
      v_ifcs_speed_limiter_increment: 'Raise or lower the speed limit', v_ifcs_speed_limiter_decrement: 'Raise or lower the speed limit', v_accel_range_increment: 'Raise or lower the acceleration limit', v_accel_range_decrement: 'Raise or lower the acceleration limit',
      v_master_mode_cycle_long: ['Switch between combat (SCM) and travel (NAV) mode', { note: 'NAV is faster and needed for quantum travel, but turns off weapons and shields.' }],
      v_ifcs_vector_decoupling_toggle: ['Decoupled flight on or off', { note: 'The ship keeps drifting the way it was going while you turn it freely.' }],
      v_lock_rotation: ['Lock turning', { note: 'The mouse no longer turns the ship. Helps when you have lost control.' }], v_strafe_trim_reset_short: 'Release the throttle trim', v_strafe_trim_reset_long: 'Release the throttle trim',
      v_vtol_toggle: 'Vertical flight (VTOL) on or off', v_transform_cycle: 'Fold or unfold the ship', v_ifcs_reset_gmeter_max: 'Reset the G-force meter',
    },
  },
  'Landing and docking': {
    spaceship_movement: {
      v_toggle_landing_system: 'Landing gear down or up', v_autoland: ['Land or take off automatically', { note: 'Press once to stop it.' }], v_atc_request: 'Ask for permission to land or take off', v_atc_loading_area_request: 'Ask for cargo loading',
    },
    spaceship_docking: { v_toggle_docking_request: 'Ask to dock, or undock', v_dock_toggle_view: 'Docking camera on or off' },
  },
  'Quantum travel': {
    spaceship_quantum: { v_toggle_qdrive_engagement: ['Start quantum travel', { note: 'Point at the destination and let the drive spool up first. Press to stop on the way.' }] },
    spaceship_movement: { v_toggle_jump_request: 'Ask for a jump at a jump point' },
  },
  Targeting: {
    spaceship_targeting_advanced: {
      v_target_cycle_in_view_fwd: 'Lock what you aim at, or the next in view', v_target_cycle_in_view_reset: 'Lock what you aim at, or the next in view', v_target_cycle_attacker_fwd: 'Lock the closest or next attacker', v_target_cycle_attacker_reset: 'Lock the closest or next attacker',
      v_target_cycle_hostile_fwd: 'Lock the closest or next hostile', v_target_cycle_hostile_reset: 'Lock the closest or next hostile', v_target_cycle_friendly_fwd: 'Lock the closest or next friendly', v_target_cycle_friendly_reset: 'Lock the closest or next friendly',
      v_target_cycle_all_fwd: 'Lock the closest or next of any kind', v_target_cycle_all_reset: 'Lock the closest or next of any kind', v_target_cycle_subitem_fwd: 'Next part of the target', v_target_cycle_subitem_reset: 'Back to the whole target',
    },
    spaceship_targeting: {
      v_target_unlock: 'Let go of the target', v_auto_targeting_toggle_long: 'Automatic targeting on or off', v_target_toggle_pin_index_1: 'Pin or unpin the target', v_target_toggle_pin_index_2: 'Pin or unpin the target', v_target_toggle_pin_index_3: 'Pin or unpin the target',
      v_target_toggle_lock_index_1: 'Lock a pinned target', v_target_toggle_lock_index_2: 'Lock a pinned target', v_target_toggle_lock_index_3: 'Lock a pinned target', v_target_remove_all_pins: 'Remove all pins', v_look_ahead_enable: 'Look ahead mode on or off',
    },
    spaceship_target_hailing: { v_target_hail: 'Hail the target' },
  },
  'Ship weapons': {
    spaceship_weapons: {
      v_weapon_preset_attack: 'Fire', v_weapon_preset_next: 'Next or previous weapon preset', v_weapon_preset_prev: 'Next or previous weapon preset', v_weapon_gimbals_state_toggle: 'Lock or unlock the gimbals', v_weapon_aim_type_cycle: 'Change the aim mode',
    },
    spaceship_view: { v_ads_toggle: 'Precision aiming on or off', v_ads_stable_max_zoom_hold: 'Precision aiming at full zoom', v_ads_cycle_tracking: 'Precision aiming: camera tracking on or off' },
  },
  'Missiles and bombs': {
    spaceship_missiles: {
      v_weapon_toggle_launch_missile: 'Launch missiles', v_weapon_cycle_missile_fwd: 'Next or previous missile type', v_weapon_cycle_missile_back: 'Next or previous missile type', v_weapon_increase_max_missiles: 'Arm more missiles at once',
      v_weapon_reset_max_missiles: 'Reset how many missiles are armed', v_weapon_bombing_toggle_desired_impact_point: 'Set or clear the point your bombs should hit',
    },
  },
  Countermeasures: {
    spaceship_defensive: {
      v_weapon_countermeasure_decoy_launch: ['Launch decoys', { note: 'Hold to set the size of the burst first.' }], v_weapon_countermeasure_decoy_burst_increase: 'Bigger decoy burst', v_weapon_countermeasure_decoy_burst_decrease: 'Smaller decoy burst',
      v_weapon_countermeasure_noise_launch: 'Launch noise',
    },
  },
  Scanning: {
    spaceship_radar: { v_invoke_ping: ['Radar ping', { how: 'hold, then let go', note: 'Lights up nearby objects, ships and terrain for a moment.' }] },
    seat_general: { v_toggle_scan_mode: 'Scanning mode on or off' },
    spaceship_scanning: {
      v_scanning_trigger_scan: 'Scan', v_inc_scan_focus_level: 'Wider or narrower scanning angle', v_dec_scan_focus_level: 'Wider or narrower scanning angle', v_ui_prev_scan_tab: 'Previous or next tab of the scan results', v_ui_next_scan_tab: 'Previous or next tab of the scan results',
      v_ui_prev_scan_page: 'Previous or next page of the scan results', v_ui_next_scan_page: 'Previous or next page of the scan results', v_ui_prev_contact: 'Previous or next contact in the list', v_ui_next_contact: 'Previous or next contact in the list',
      v_ui_prev_contact_page: 'Previous or next page of contacts', v_ui_next_contact_page: 'Previous or next page of contacts',
    },
  },
  Mining: {
    spaceship_mining: {
      v_toggle_mining_laser_fire: 'Fire the mining laser', v_increase_mining_throttle: 'More or less laser power', v_toggle_mining_laser_type: 'Switch mining laser', v_mining_use_permanent_modifier: 'Laser beam high or low',
      v_mining_use_consumable1: 'Use a mining module', v_mining_use_consumable2: 'Use a mining module', v_mining_use_consumable3: 'Use a mining module', v_jettison_volatile_cargo: 'Throw out cargo (jettison)',
    },
    mining: { weapon_change_mining_throttle: 'Hand mining: more or less laser power' },
    player_choice: { pc_pit_miningmode_actions: 'Open the menu of mining actions' },
  },
  Salvage: {
    spaceship_salvage: {
      v_salvage_toggle_fire_focused: 'Fire the chosen salvage tools', v_salvage_focus_all_heads: 'Choose all salvage heads', v_salvage_focus_left: 'Choose the left salvage head', v_salvage_focus_right: 'Choose the right salvage head', v_salvage_focus_fracture: 'Choose the fracturing tool',
      v_salvage_toggle_fire_left: 'Fire the left salvage tool', v_salvage_toggle_fire_right: 'Fire the right salvage tool', v_salvage_toggle_fire_fracture: 'Fire the fracturing tool', v_salvage_toggle_fire_disintegrate: 'Fire the disintegration tool',
      v_salvage_cycle_modifiers_focused: 'Next module on the chosen salvage heads', v_salvage_beam_spacing_rel: 'Beams further apart or closer together', v_salvage_toggle_beam_spacing_axis: 'Beams upright or level',
      v_salvage_toggle_gimbal_mode: 'Salvage aim free or fixed', v_salvage_reset_gimbal: 'Reset the salvage aim',
    },
  },
  'Tractor beams': {
    tractor_beam: {
      tractor_beam_increase_distance: 'Move the load further away or closer', tractor_beam_decrease_distance: 'Move the load further away or closer', tractor_beam_rotate: 'Turn the load', tractor_beam_reset_rotation: 'Undo the turning', tractor_beam_throw: 'Throw the load',
      tractor_beam_detach: 'Detach the load',
    },
    spaceship_salvage: { tractor_beam_vehicle_increase_distance: 'Move the load further away or closer', tractor_beam_vehicle_decrease_distance: 'Move the load further away or closer' },
  },
  Turrets: {
    turret_movement: {
      turret_yaw_mouse: 'Aim', turret_pitch_mouse: 'Aim', turret_gyromode: 'Gyro stabilizer on or off', turret_toggle_mouse_mode: ['Change how the mouse moves the turret', { how: 'press' }], turret_mouse_mode_cycle: 'Change how the mouse moves the turret',
      turret_remote_exit: 'Leave the remote turret',
    },
    turret_advanced: {
      turret_recenter: 'Point the turret straight ahead', turret_limiter_rel: 'Raise or lower the turning speed', turret_change_position: 'Change the turret\'s position', turret_remote_cycle_next: 'Next remote turret', turret_remote_cycle_prev: 'Previous remote turret',
    },
  },
  'Ground vehicles': {
    vehicle_driver: {
      v_move_forward: 'Drive forward', v_move_back: 'Drive backward', v_yaw_left: 'Turn left', v_yaw_right: 'Turn right', v_brake: 'Brake', v_boost: ['Boost', { how: 'hold' }], v_lock_rotation: 'Lock turning', v_mgv_switch_brake_on_idle: 'Automatic brake on or off',
    },
    vehicle_general: { v_horn: 'Horn' },
  },
  'mobiGlas and menus': {
    spaceship_hud: { mobiglas: 'Open or close the mobiGlas' },
    default: { ui_toggle_pause: 'Open the game menu', notification_accept: 'Accept an invite or prompt', notification_decline: 'Turn down an invite or prompt' },
    ui_notification: { ui_notification_accept: 'Accept an invite or prompt', ui_notification_decline: 'Turn down an invite or prompt', ui_notification_ignore: 'Ignore an invite' },
  },
  Map: {
    spaceship_hud: { v_starmap: 'Open or close the map' },
    mapui: {
      mapui_pan_forward: 'Move the map', mapui_pan_left: 'Move the map', mapui_pan_back: 'Move the map', mapui_pan_right: 'Move the map', mapui_pan_up: ['Move the map up or down', { how: 'hold' }], mapui_pan_down: ['Move the map up or down', { how: 'hold' }],
      mapui_action_planroute: 'Plan the route', mapui_action_clearroute: 'Clear the route', mapui_action_togglepin: 'Pin or unpin a place', mapui_action_mylocation: 'Show where you are', mapui_action_goto_selection: 'Go to the place you picked',
      mapui_action_goto_localmap: 'Local map', mapui_action_step_back: 'One step back', mapui_action_toggle_view_entire_zone: 'Show the whole zone', mapui_action_toggleQTActions: 'Quantum travel options',
      mapui_cycle_section_forward: 'Next or previous section', mapui_cycle_section_backward: 'Next or previous section', mapui_cycle_zone_forward: 'Next or previous zone', mapui_cycle_zone_backward: 'Next or previous zone',
    },
  },
  Camera: {
    spaceship_view: { v_view_cycle_fwd: 'Next camera view in a ship or vehicle', v_view_freelook_mode: ['Look around without steering', { note: 'While you hold it, the mouse does not steer.' }], v_view_zoom_in: 'Zoom in or out in third person', v_view_zoom_out: 'Zoom in or out in third person' },
    seat_general: { v_view_look_behind: 'Look behind you' },
    player: { thirdperson: 'Third-person view on or off', free_thirdperson_camera: 'Look around freely in third person', zoom_in: 'Zoom in or out in third person', zoom_out: 'Zoom in or out in third person' },
    view_director_mode: {
      view_enable_camview_mode: ['Advanced camera controls', { how: 'hold', note: 'Hold it while you press the other camera keys.' }], view_switch_to_alternative: ['Advanced camera controls', { how: 'hold' }],
      view_move_target_X_neg: 'Camera left or right', view_move_target_X_pos: 'Camera left or right', view_move_target_Y_pos: 'Camera forward or back', view_move_target_Y_neg: 'Camera forward or back', view_move_target_Z_pos: 'Camera up or down', view_move_target_Z_neg: 'Camera up or down',
      view_fov_in: 'Wider or narrower camera view', view_fov_out: 'Wider or narrower camera view', view_fstop_in: 'More or less blur in front and behind (depth of field)', view_fstop_out: 'More or less blur in front and behind (depth of field)', view_restore_defaults: 'Reset the camera',
      ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((n) => [[`view_load_view_${n}`, 'Go to a saved camera view'], [`view_save_view_${n}`, 'Save this camera view']])), view_reset_saved: 'Clear a saved camera view',
    },
  },
  'Chat and voice': {
    default: { toggle_chat: 'Show or hide the chat', focus_on_chat_textinput: 'Write in the chat', cycle_chat_lobby: 'Next chat channel', toggle_contact: 'Open or close CommLink' },
    player_input_optical_tracking: {
      foip_pushtotalk: 'Talk', foip_pushtotalk_proximity: 'Talk only to people near you', foip_cyclechannel: 'Next voice channel', foip_viewownplayer: 'See your own face (face camera)', foip_recalibrate: 'Recalibrate the face camera',
    },
  },
  Emotes: { player_emotes: { emote_cs_yes: 'Signal yes', emote_cs_no: 'Signal no', emote_cs_stop: 'Signal stop', emote_cs_forward: 'Signal forward', emote_cs_left: 'Signal left', emote_cs_right: 'Signal right' } },
  'Head tracking and VR': {
    player_input_optical_tracking: {
      headtrack_enabled: 'Head tracking on or off', headtrack_recenter_device: ['Recenter head tracking', { note: 'Not for TrackIR.' }], hmd_toggle: 'VR headset on or off (experimental)', hmd_recenter: 'Recenter the VR headset (experimental)', hmd_theater_mode_toggle: 'VR theater mode on or off (experimental)',
    },
  },
  Hacking: {
    hacking: {
      hacking_minigame_movement_up: 'Move', hacking_minigame_movement_left: 'Move', hacking_minigame_movement_down: 'Move', hacking_minigame_movement_right: 'Move', hacking_minigame_ability_inject: 'Inject', hacking_minigame_ability_ping: 'Ping',
      hacking_minigame_ability_slowdown: 'Slow down', hacking_minigame_ability_swap: 'Swap', hacking_minigame_swap_rotate_cw: 'Turn the pieces you swap', hacking_minigame_swap_rotate_ccw: 'Turn the pieces you swap', hacking_minigame_ability_wraparound: 'Wrap around',
      hacking_minigame_camera_control: 'Move the camera', hacking_minigame_cycle_input_mode: 'Change how you steer', hacking_minigame_help_window_toggle: 'Show or hide the help', hacking_minigame_abort: 'Stop the hack',
    },
  },
  'Arena Commander': {
    default: { ready: 'Say you are ready', retry: 'Try again' },
    spaceship_hud: { v_hud_open_scoreboard: 'Scoreboard' },
    player: { pl_hud_open_scoreboard: 'Scoreboard' },
    spectator: {
      spectate_next_target: 'Watch the next player', spectate_prev_target: 'Watch the previous player', spectate_toggle_lock_target: 'Keep the camera on this player', spectate_rotateyaw_mouse: 'Turn the camera while you watch', spectate_rotatepitch_mouse: 'Turn the camera while you watch',
      spectate_zoom: 'Zoom while you watch', spectate_zoom_in: 'Zoom while you watch', spectate_zoom_out: 'Zoom while you watch', spectate_gen_nextmode: 'Next camera mode while you watch', spectate_toggle_hud: 'Show or hide the display while you watch',
    },
  },
};

// Named in the file, but no use to a player: the label is wrong or says nothing, or another row already says it.
const LEFT_OUT = new Set([
  'consume', 'port_modification_select', 'pc_personal_back', 'pc_interaction_select', 'jump_release', 'zgt_roll_left', 'zgt_roll_right', 'v_view_yaw_mouse', 'v_view_pitch_mouse', 'v_decrease_mining_throttle', 'gp_jump', 'gp_crouch',
]);
const DEVELOPER = /^(?:debug|IFCS_controls|flycam|character_customizer|RemoteRigidEntityController|server_renderer|ui_textfield|spaceship_auto_weapons)$/;

const GROUPS = Object.keys(WORDS);
const KNOWN = new Map(); // "part/action" and plain "action" -> what we call it
const HOME = new Map(); // part of the file -> the group most of its actions are in, for actions we have no words for
{
  const most = new Map();
  for (const [group, parts] of Object.entries(WORDS)) for (const [part, actions] of Object.entries(parts)) {
    const n = Object.keys(actions).length;
    if (n > (most.get(part) ?? 0)) { most.set(part, n); HOME.set(part, group); }
    for (const [name, words] of Object.entries(actions)) {
      const [action, more] = [words].flat();
      const entry = { group, action, how: null, note: null, ...more, at: KNOWN.size };
      KNOWN.set(`${part}/${name}`, entry);
      if (!KNOWN.has(name)) KNOWN.set(name, entry);
    }
  }
}

const HELD = ['lalt', 'ralt', 'lctrl', 'rctrl', 'lshift', 'rshift'];
const CAPS = {
  lalt: 'Left Alt', ralt: 'Right Alt', lctrl: 'Left Ctrl', rctrl: 'Right Ctrl', lshift: 'Left Shift', rshift: 'Right Shift', escape: 'Esc', up: 'Up Arrow', down: 'Down Arrow', left: 'Left Arrow', right: 'Right Arrow',
  pgup: 'Page Up', pgdn: 'Page Down', comma: 'Comma', slash: '/', minus: '-', equals: '=', lbracket: '[', rbracket: ']',
  np_enter: 'Numpad Enter', np_add: 'Numpad +', np_subtract: 'Numpad -', np_multiply: 'Numpad *', np_divide: 'Numpad /', np_period: 'Numpad .',
  mouse1: 'Left Mouse', mouse2: 'Right Mouse', mouse3: 'Middle Mouse', mwheel_up: 'Wheel Up', mwheel_down: 'Wheel Down', maxis_x: 'Mouse Sideways', maxis_y: 'Mouse Up and Down', maxis_z: 'Mouse Wheel',
};
const BUTTONS = {
  shoulderl: 'Left Bumper', shoulderr: 'Right Bumper', triggerl_btn: 'Left Trigger', triggerr_btn: 'Right Trigger', thumbl: 'Left Stick Press', thumbr: 'Right Stick Press', dpad_left: 'D-pad Left', dpad_right: 'D-pad Right', dpad_up: 'D-pad Up', dpad_down: 'D-pad Down',
};
const STICKS = { gamepad: /(?:^|\+)thumb[lr][xy]$/, joystick: /(?:^|\+)(?:[xyz]|rot[xyz]|slider\d)$/ };
const upper = (word) => word.charAt(0).toUpperCase() + word.slice(1);
const cap = (token) => CAPS[token] ?? BUTTONS[token] ?? upper(token.replace(/^np_/, 'numpad ').replace(/^button(\d+)$/, 'button $1').replaceAll('_', ' '));
/** "u+lshift" -> ['Left Shift', 'U']: what you hold down comes first. */
function together(combo) {
  const tokens = combo.replace('mouse1_2', 'mouse1+mouse2').split('+');
  return [...HELD.filter((k) => tokens.includes(k)), ...tokens.filter((k) => !HELD.includes(k))].map(cap);
}

/** The ways an action is bound: by keyboard and mouse, or else on a controller. Moving a stick is left out, because the same movement has keys of its own. */
function bindings(a) {
  const on = (device) => (a.defaults?.[device] ?? []).filter((combo) => !/hmd_/.test(combo) && !STICKS[device]?.test(combo));
  const desk = [...on('keyboard'), ...on('mouse')];
  const device = desk.length ? null : on('gamepad').length ? 'gamepad' : 'joystick';
  const ways = (device ? on(device) : desk).map(together);
  return ways.length ? { device, ways, how: howFor(a, a.perDeviceActivation?.[device ?? 'keyboard'] ?? a.activationMode, ways[0].at(-1)) } : null;
}
function howFor({ flags = {} }, mode, last) {
  if (/Wheel/.test(last)) return 'turn';
  if (/^Mouse/.test(last)) return 'move';
  if (/double_tap/.test(mode)) return 'double tap';
  if (/^(?:all|smart_toggle)$/.test(mode)) return 'press or hold';
  if (mode) return /hold|delayed/.test(mode) ? 'hold' : 'press';
  if (flags.onPress && flags.onHold) return 'press or hold';
  return flags.onHold || flags.always || flags.retriggerable ? 'hold' : 'press';
}

const bare = (key) => String(key ?? '').toLowerCase().replace(/^@/, '').replace(/,p$/, '');
/** The game's English texts by key, whether they come as a function, a Map or a plain { key: text }. */
function texts(label) {
  if (typeof label === 'function') return (key) => label(key) || null;
  const all = new Map((label instanceof Map ? [...label] : Object.entries(label ?? {})).map(([key, text]) => [bare(key), text]));
  return (key) => all.get(bare(key)) || null;
}
/** The label from the game's options menu, for actions newer than the table above: "Shield Dome - Toggle (Long Press)" becomes "Shield dome: toggle". */
function tidy(label) {
  const plain = label.replace(/\[[^\]]*\]|\((?:abs|rel|tap|hold|toggle|press|short press|long press|hold & release|toggle ?\/ ?hold|hold ?\/ ?toggle)\.?\)/gi, ' ').replace(/\s+/g, ' ').trim();
  const [first, ...rest] = plain.replace(/\b[A-Z][a-z]+\b/g, (word) => word.toLowerCase()).split(' - ');
  return upper(rest.length ? `${first}: ${rest.join(', ')}` : first);
}
function wordsFor(part, a, text) {
  if (LEFT_OUT.has(a.name)) return null;
  const label = /^@/.test(a.label ?? '') ? text(a.label) : a.label;
  const called = label && label !== a.name ? label.replace(/\\n|\n/g, ' ') : '';
  const known = KNOWN.get(`${part}/${a.name}`) ?? KNOWN.get(a.name);
  if (known) return { ...known, called };
  return called ? { group: HOME.get(part) ?? 'Other', action: tidy(called), how: null, note: null, at: KNOWN.size, called } : null;
}

const PAIRS = [['Wheel Up', 'Wheel Down', 'Mouse Wheel'], ['Mouse Sideways', 'Mouse Up and Down', 'Mouse']];
/** Each way once, with both turns of the wheel as just "Mouse Wheel" and the mouse in both directions as just "Mouse". */
function tidyWays(ways) {
  const swap = (way, from, to) => way.map((k) => (k === from ? to : k));
  const has = (all, way) => all.some((w) => String(w) === String(way));
  for (const [one, two, both] of PAIRS) if (ways.some((w) => w.includes(one) && has(ways, swap(w, one, two)))) ways = ways.map((w) => swap(swap(w, one, both), two, both));
  return ways.filter((w, i) => !has(ways.slice(0, i), w));
}
const either = (a, b) => (a === b ? a : /double|turn|move/.test(a + b) ? `${a} or ${b}` : 'press or hold');

/** One row out of all actions that share their words. */
function merge(actions) {
  const list = actions.sort((a, b) => a.at - b.at);
  const [{ group, action, device, at }] = list;
  const [keys, ...also] = tidyWays(list.flatMap((a) => a.ways));
  return { at, row: { group, action, keys, also, how: list.map((a) => a.how).reduce(either), note: list.find((a) => a.note)?.note ?? null, device, called: [...new Set(list.map((a) => a.called))].filter(Boolean).join(', ') } };
}

/**
 * Every default key: { group, action, keys, also, how, note, device, called }. keys are pressed together; also holds other ways to do the same.
 * device is null for keyboard and mouse. called is what the game's options menu says, so its words can be searched too.
 */
function readKeys(json, label) {
  const text = texts(label);
  const found = (json?.actionmaps ?? []).filter((part) => !DEVELOPER.test(part.name)).flatMap((part) => (part.actions ?? []).flatMap((a) => {
    const bound = bindings(a);
    const said = bound && wordsFor(part.name, a, text);
    return said ? [{ ...said, ...bound, how: said.how ?? bound.how }] : [];
  }));
  const place = ({ group }) => (GROUPS.includes(group) ? GROUPS.indexOf(group) : GROUPS.length);
  return [...Map.groupBy(found, (a) => [a.group, a.action, a.device].join('|')).values()].map(merge).sort((a, b) => place(a.row) - place(b.row) || a.at - b.at).map((x) => x.row);
}

/** What the screens can ask for: all keys, or with `q` those that the search at the top finds, best first. */
const part = (ctx) => ({ api: { keys(o) { const all = ctx.m.raw.gameKeys ?? []; return typeof o?.q === 'string' ? findKeys(all, o.q) : all; } } });

module.exports = { source, readKeys, part, texts };
