// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is duelling the Exegesis in the Exodus (flying it, aiming its guns, splitting its power, fighting a decaying orbit) fun enough to build on?
// Date: 2026-12-06
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
// Iteration 7: the game is a duel, the Exodus against the Exegesis, plus the shipyard viewer. Units
// are metres (and seconds); ships are modelled at 1/world_scale and shown world_scale times larger.
window.CONFIG = {
  seed: 1, // every procedural random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.5, min: 0, max: 1, step: 0.05 },

  world_scale: { value: 7, min: 1, max: 10, step: 0.5 },          // how many times larger the ships and world are built (read when built)

  // ---- The duel: the Exodus ----
  exodus_speed: { value: 160, min: 20, max: 600, step: 10 },      // top speed at even power (m/s); engine power scales it
  exodus_accel: { value: 18, min: 2, max: 120, step: 1 },         // m/s gained per second
  exodus_turn: { value: 0.07, min: 0.01, max: 0.4, step: 0.005 }, // top turn rate at even power (rad/s)
  throttle_rate: { value: 0.4, min: 0.05, max: 2, step: 0.05 },   // throttle moved per second by W / S (1 = full)
  exodus_hull: { value: 3000, min: 200, max: 20000, step: 100 },
  exodus_shield: { value: 1200, min: 0, max: 10000, step: 100 },
  exodus_shield_regen: { value: 60, min: 0, max: 500, step: 5 },  // per second at even power, after a while unhit
  exodus_shield_delay: { value: 3, min: 0, max: 15, step: 0.5 },  // seconds unhit before the shield regenerates
  // ---- Power: 6 pips across engines, shields and guns (0 to 4 each) ----
  pip_floor: { value: 0.4, min: 0, max: 1, step: 0.05 },          // engine and gun factor at 0 pips
  pip_step: { value: 0.3, min: 0.05, max: 1, step: 0.05 },        // factor added per pip (2 pips = 1 with the defaults)
  // ---- The Exodus' guns ----
  shell_speed: { value: 1800, min: 300, max: 10000, step: 100 },  // m/s: far shots need leading
  shell_damage: { value: 26, min: 1, max: 500, step: 1 },         // per barrel
  gun_reload: { value: 2.6, min: 0.2, max: 15, step: 0.1 },       // seconds per salvo at even power
  gun_traverse: { value: 0.5, min: 0.05, max: 4, step: 0.05 },    // how fast the turrets turn to the aim (rad/s)
  gun_spread: { value: 0.004, min: 0, max: 0.05, step: 0.001 },   // rad
  shell_range: { value: 9000, min: 1000, max: 30000, step: 500 }, // m, for every shell
  splash: { value: 10, min: 0, max: 60, step: 1 },                // how near a part a hit must land to hurt it (model units: x world_scale m)
  hull_share: { value: 0.5, min: 0, max: 2, step: 0.05 },         // share of a hit that goes into the Exegesis' hull
  // ---- The Exegesis ----
  egs_speed: { value: 70, min: 0, max: 400, step: 5 },            // m/s
  egs_turn: { value: 0.035, min: 0.005, max: 0.3, step: 0.005 },  // rad/s
  egs_close: { value: 2600, min: 800, max: 8000, step: 100 },     // m: nearer than this it veers off
  egs_crippled: { value: 0.35, min: 0, max: 1, step: 0.05 },      // its speed and turn with its engines out
  egs_hull: { value: 9000, min: 500, max: 50000, step: 500 },
  egs_hull_floor: { value: 0.15, min: 0, max: 0.9, step: 0.05 },  // its hull never drops below this share: it is taken, not destroyed
  egs_shield: { value: 2400, min: 0, max: 20000, step: 100 },
  egs_shield_regen: { value: 20, min: 0, max: 300, step: 5 },     // per second while up
  egs_shield_reboot: { value: 15, min: 1, max: 60, step: 1 },     // seconds down before it comes back, while the projectors stand
  drum_cone: { value: 0.25, min: 0.02, max: 1.5, step: 0.01 },    // rad off its bow inside which the drums fire
  drum_range: { value: 7000, min: 1000, max: 20000, step: 500 },  // m
  drum_damage: { value: 60, min: 1, max: 500, step: 5 },          // per shell
  enemy_turret_reload: { value: 3.5, min: 0.3, max: 20, step: 0.1 },
  enemy_turret_damage: { value: 40, min: 1, max: 500, step: 5 },
  enemy_shell_speed: { value: 1300, min: 300, max: 10000, step: 100 },
  enemy_spread: { value: 0.01, min: 0, max: 0.1, step: 0.001 },   // rad
  sub_drum_hp: { value: 900, min: 50, max: 10000, step: 50 },      // each gun drum
  sub_turret_hp: { value: 450, min: 50, max: 10000, step: 50 },    // each turret
  sub_projector_hp: { value: 1400, min: 50, max: 10000, step: 50 },// the shield projectors, together
  sub_engine_hp: { value: 1200, min: 50, max: 10000, step: 50 },   // the engine block
  // ---- The decaying orbit ----
  alt_start: { value: 100, min: 20, max: 400, step: 5 },          // km, and the most a reboost climbs to
  decay_rate: { value: 0.3, min: 0, max: 3, step: 0.05 },         // km lost per second
  reboost_rate: { value: 1.2, min: 0, max: 10, step: 0.1 },       // km climbed per second holding R, at even power
  alt_danger: { value: 30, min: 0, max: 200, step: 5 },           // km: below this the atmosphere burns the hull
  heat_damage: { value: 60, min: 0, max: 1000, step: 5 },         // hull per second at the bottom of the atmosphere (less higher up)
  alt_drop: { value: 12, min: 0, max: 60, step: 1 },              // metres the ship visibly sinks per km of altitude lost
  // ---- Debris ----
  debris_count: { value: 45, min: 0, max: 60, step: 1 },          // pieces in the field (read at each battle's start)
  arena_radius: { value: 8000, min: 2000, max: 20000, step: 500 },// m: how far the field spreads
  ram_damage: { value: 120, min: 0, max: 2000, step: 10 },        // hull lost ramming a 100 m piece at 60 m/s
  // ---- Boarding ----
  board_range: { value: 2200, min: 500, max: 8000, step: 100 },   // m between the ships' centres to launch (stay within 1.5 times it)
  board_rate: { value: 3.5, min: 0.5, max: 30, step: 0.5 },       // per cent a second (up to twice as fast as its hull falls)
  // ---- The duel's camera ----
  chase_distance: { value: 2600, min: 900, max: 9000, step: 100 },// m behind the Exodus
  camera_return: { value: 0.4, min: 0, max: 5, step: 0.1 },       // how fast the camera swings back behind after a look round

  // ---- Camera ----
  camera_fov: { value: 40, min: 20, max: 80, step: 1 },          // degrees
  auto_rotate: { value: 0.35, min: 0, max: 3, step: 0.05 },      // camera orbit speed when idle (OrbitControls units)
  focus_speed: { value: 2.5, min: 0.5, max: 10, step: 0.25 },    // how fast the camera glides to a new ship (1/s)

  // ---- Light and look ----
  exposure: { value: 1.05, min: 0.3, max: 2.5, step: 0.05 },
  sun_intensity: { value: 3.2, min: 0, max: 10, step: 0.1 },     // warm key light
  fill_intensity: { value: 0.45, min: 0, max: 3, step: 0.05 },   // cool bounce from the planet
  env_intensity: { value: 0.9, min: 0, max: 3, step: 0.05 },     // reflections on metal hulls
  engine_glow: { value: 1, min: 0, max: 3, step: 0.05 },         // engine glow and plume brightness
  plume: { value: 1, min: 0, max: 3, step: 0.05 },               // exhaust plume brightness, on top of engine_glow
  bloom_strength: { value: 0.3,  min: 0, max: 2, step: 0.05 },   // how much the bright parts glow
  bloom_threshold: { value: 1.6, min: 0.2, max: 4, step: 0.05 }, // how bright (HDR) a pixel must be to glow
  bloom_radius: { value: 0.85, min: 0.2, max: 1.5, step: 0.05 }, // how far the glow spreads
  vignette: { value: 0.3, min: 0, max: 1, step: 0.05 },          // darkening toward the corners
  insignia_glow: { value: 1, min: 0, max: 3, step: 0.05 },       // the Exegesis' glowing insignias

  // ---- Motion (a slow drift so the ships feel alive) ----
  ship_bob: { value: 0.6, min: 0, max: 4, step: 0.1 },           // metres of gentle drift
  planet_spin: { value: 0.004, min: 0, max: 0.05, step: 0.001 }, // rad/s
  debris_orbit: { value: 0.01, min: 0, max: 0.1, step: 0.002 },  // debris ring (rad/s)

  // ---- The Exegesis gun drums (G fires them in the shipyard) ----
  drum_spin: { value: 0.35, min: 0, max: 3, step: 0.05 },        // how fast the drums turn (rad/s)
  drum_rate: { value: 0.6, min: 0.1, max: 4, step: 0.05 },       // seconds between shots from each drum

  // ---- Turrets ----
  turret_track: { value: 0.25, min: 0, max: 4, step: 0.05 },     // how fast the turrets turn (rad/s)
  turret_sweep: { value: 0.35, min: 0, max: 1, step: 0.05 },     // how far the turrets sweep either side of their rest (share of their arc, at most 1 rad)

  // ---- The Exegesis' shield look (and in the shipyard: S to raise, F to fire a test shot) ----
  shield_opacity: { value: 1, min: 0, max: 3, step: 0.05 },      // overall brightness of the shield
  shield_sweep: { value: 1.4, min: 0.2, max: 6, step: 0.1 },     // seconds for the shield to sweep on from the bow
  shield_hex: { value: 6, min: 2, max: 20, step: 0.5 },          // size of a hexagon cell (model units, times world_scale in metres; read when built)
  shield_hit: { value: 0.18, min: 0, max: 1, step: 0.01 },       // strength one test shot takes off
  shield_regen: { value: 0.05, min: 0, max: 0.5, step: 0.01 },   // strength regained per second
  shield_ripples: { value: 1.2, min: 0, max: 6, step: 0.1 },     // small ripples of its own, per second
  shot_speed: { value: 4500, min: 500, max: 20000, step: 100 },  // the shipyard's test shot and drum shot speed (m/s)
};
