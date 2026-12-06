// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is flying the Exodus in a decaying, debris-choked orbit, while ordering a small fleet, fun for one 12-minute match?
// Date: 2026-12-06
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
// Distances are world units (1 unit = 1 screen pixel at pilot zoom), times in seconds.
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.5, min: 0, max: 1, step: 0.05 },

  // ---- The system: planet, tiers, orbit flow ----
  planet_r: { value: 180, min: 120, max: 260, step: 5 },        // planet radius
  atmo_r: { value: 215, min: 150, max: 300, step: 5 },          // below this everything burns
  low_top: { value: 340, min: 260, max: 450, step: 10 },        // low tier: atmo_r..low_top
  mid_top: { value: 540, min: 420, max: 700, step: 10 },        // mid tier: low_top..mid_top; high above
  world_r: { value: 980, min: 800, max: 1300, step: 20 },       // soft edge of the system
  orbit_speed: { value: 0.09, min: 0, max: 0.3, step: 0.01 },   // orbital angular speed at r=400 (rad/s)
  orbit_exp: { value: 1.5, min: 0, max: 2.5, step: 0.1 },       // lower orbits lap faster: omega ~ r^-exp
  grav: { value: 3, min: 0, max: 15, step: 0.5 },               // pull on ships toward the planet at r=400 (u/s^2), grows 1/r^2

  // ---- Decay: everything sinks, fastest near the atmosphere ----
  decay_edge: { value: 6, min: 0, max: 20, step: 0.5 },         // sink speed at the atmosphere edge (u/s)
  decay_scale: { value: 80, min: 20, max: 200, step: 5 },       // how fast decay fades with altitude (u)
  decay_floor: { value: 0.12, min: 0, max: 1, step: 0.02 },     // sink speed everywhere (u/s)

  // ---- The Exodus (you) ----
  exodus_hull: { value: 220, min: 50, max: 600, step: 10 },
  exodus_thrust: { value: 240, min: 80, max: 500, step: 10 },   // u/s^2
  exodus_turn: { value: 3.4, min: 1, max: 8, step: 0.1 },       // rad/s
  exodus_brake: { value: 280, min: 50, max: 600, step: 10 },    // u/s^2 toward matching the orbit
  exodus_max: { value: 300, min: 120, max: 600, step: 10 },     // top speed relative to the orbit
  exodus_drag: { value: 0.25, min: 0, max: 2, step: 0.05 },     // drift damping per second
  boost_impulse: { value: 260, min: 50, max: 600, step: 10 },   // Space dodge
  boost_cooldown: { value: 2.5, min: 0.5, max: 8, step: 0.1 },
  boost_invuln: { value: 0.35, min: 0, max: 1, step: 0.05 },
  reboost_impulse: { value: 120, min: 20, max: 300, step: 10 }, // R: outward kick
  reboost_fuel: { value: 20, min: 0, max: 60, step: 1 },
  fuel_max: { value: 100, min: 20, max: 300, step: 5 },
  fuel_start: { value: 60, min: 0, max: 300, step: 5 },
  gun_rate: { value: 7, min: 1, max: 20, step: 0.5 },           // shots per second
  gun_damage: { value: 7, min: 1, max: 40, step: 1 },
  bullet_speed: { value: 560, min: 200, max: 1200, step: 20 },
  bullet_life: { value: 1.0, min: 0.3, max: 3, step: 0.1 },
  respawn_time: { value: 8, min: 1, max: 30, step: 1 },
  burn_damage: { value: 30, min: 0, max: 200, step: 5 },        // hull per second inside the atmosphere

  // ---- Home station ----
  station_hull: { value: 500, min: 100, max: 2000, step: 25 },
  station_start_r: { value: 470, min: 300, max: 800, step: 10 },
  station_repair: { value: 14, min: 0, max: 60, step: 1 },      // Exodus hull per second when docked
  station_reboost_cost: { value: 25, min: 0, max: 100, step: 5 },
  station_reboost_alt: { value: 70, min: 10, max: 200, step: 5 },
  station_gun_damage: { value: 4, min: 0, max: 20, step: 1 },
  station_gun_rate: { value: 2, min: 0, max: 8, step: 0.5 },
  bank_range: { value: 130, min: 40, max: 300, step: 10 },
  start_scrap: { value: 60, min: 0, max: 500, step: 5 },

  // ---- Fleet ----
  cost_fighter: { value: 35, min: 0, max: 200, step: 5 },
  cost_lancer: { value: 55, min: 0, max: 200, step: 5 },
  cost_gunship: { value: 75, min: 0, max: 300, step: 5 },
  fleet_cap: { value: 14, min: 2, max: 40, step: 1 },
  start_fighters: { value: 2, min: 0, max: 8, step: 1 },
  pilot_zoom: { value: 1.3, min: 0.5, max: 2.5, step: 0.05 },  // camera zoom while flying (pulls back with speed)
  command_slow: { value: 0.25, min: 0.05, max: 1, step: 0.05 }, // time scale in command view

  // ---- Debris and Kessler ----
  scoop_speed: { value: 70, min: 10, max: 200, step: 5 },       // below this relative speed the Exodus scoops; above it debris hurts
  debris_damage_k: { value: 0.25, min: 0, max: 1, step: 0.05 }, // damage per u/s over scoop_speed
  debris_damage_base: { value: 4, min: 0, max: 30, step: 1 },
  debris_spread: { value: 110, min: 0, max: 300, step: 5 },     // fragment speed along the orbit
  debris_cap: { value: 450, min: 50, max: 1200, step: 25 },
  junk_count: { value: 70, min: 0, max: 300, step: 5 },         // old junk ring in the low tier at the start
  debris_scrap: { value: 3, min: 0, max: 20, step: 1 },         // scrap per piece (bigger pieces more)
  debris_fuel: { value: 1.5, min: 0, max: 10, step: 0.5 },
  cascade_window: { value: 6, min: 1, max: 20, step: 1 },       // seconds that chain debris kills into one cascade

  // ---- Raids (the schedule is RAIDS below) ----
  first_raid: { value: 90, min: 20, max: 300, step: 5 },        // moves the whole schedule
  raid_warning: { value: 15, min: 3, max: 40, step: 1 },
  raid_size: { value: 1, min: 0.3, max: 3, step: 0.1 },         // multiplies every raid
  exegesis_descend: { value: 540, min: 60, max: 1200, step: 10 },
  late_raid_gap: { value: 70, min: 20, max: 200, step: 5 },     // raids after the schedule runs out

  // ---- Ship kinds (both sides share them) ----
  fighter_hp: { value: 18, min: 5, max: 100, step: 1 },
  fighter_speed: { value: 190, min: 50, max: 400, step: 5 },
  fighter_dmg: { value: 3, min: 0, max: 20, step: 0.5 },
  fighter_range: { value: 230, min: 80, max: 500, step: 10 },
  lancer_hp: { value: 40, min: 10, max: 200, step: 2 },
  lancer_speed: { value: 85, min: 20, max: 250, step: 5 },
  lancer_dmg: { value: 26, min: 1, max: 100, step: 1 },
  lancer_range: { value: 460, min: 200, max: 800, step: 10 },
  gunship_hp: { value: 120, min: 30, max: 400, step: 5 },
  gunship_armor: { value: 4, min: 0, max: 20, step: 0.5 },      // taken off every hit
  gunship_speed: { value: 65, min: 20, max: 200, step: 5 },
  gunship_dmg: { value: 4, min: 0, max: 20, step: 0.5 },        // per flak pellet, 5 pellets
  exegesis_hp: { value: 1400, min: 200, max: 6000, step: 50 },
  exegesis_speed: { value: 32, min: 5, max: 120, step: 1 },
  exegesis_broadside_dmg: { value: 9, min: 1, max: 40, step: 1 },
  exegesis_anger: { value: 0.7, min: 0, max: 1, step: 0.05 },   // descends early below this hull fraction

  // ---- Boarding ----
  disable_frac: { value: 0.25, min: 0, max: 0.6, step: 0.05 },  // lancers and gunships below this hull drift, disabled
  disabled_time: { value: 12, min: 2, max: 40, step: 1 },
  board_time: { value: 2.5, min: 0.5, max: 10, step: 0.5 },
  board_range: { value: 80, min: 30, max: 200, step: 5 },
};

// Raid schedule: t = seconds into the match (moved by first_raid - 90), f fighters, g gunships,
// l lancers. The Exegesis descends at exegesis_descend; after the list, late raids grow.
window.RAIDS = [
  { t: 90, f: 3 },
  { t: 165, f: 4 },
  { t: 240, f: 3, g: 2 },
  { t: 330, f: 4, g: 2 },
  { t: 420, f: 3, g: 2, l: 3 },
  { t: 500, f: 5, g: 3, l: 3 },
];
