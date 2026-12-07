// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is flying the Exodus in a decaying, debris-choked orbit, while ordering a small fleet, fun for one 12-minute match?
// Date: 2026-12-06
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
// Iteration 4: the game is a 3D ship viewer (no gameplay yet). Units are metres; ships are modelled
// at 1/world_scale and shown world_scale times larger.
window.CONFIG = {
  seed: 1, // every procedural random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.5, min: 0, max: 1, step: 0.05 },

  world_scale: { value: 7, min: 1, max: 10, step: 0.5 },          // how many times larger the ships and world are built (read when built)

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

  // ---- The Exegesis gun drums (G to fire) ----
  drum_spin: { value: 0.35, min: 0, max: 3, step: 0.05 },        // how fast the drums turn (rad/s)
  drum_rate: { value: 0.6, min: 0.1, max: 4, step: 0.05 },       // seconds between shots from each drum

  // ---- Turrets ----
  turret_track: { value: 0.25, min: 0, max: 4, step: 0.05 },     // how fast the turrets turn (rad/s)
  turret_sweep: { value: 0.35, min: 0, max: 1, step: 0.05 },     // how far the turrets sweep either side of their rest (share of their arc, at most 1 rad)

  // ---- Shields (the Exegesis, S to raise, F to fire a test shot) ----
  shield_opacity: { value: 1, min: 0, max: 3, step: 0.05 },      // overall brightness of the shield
  shield_sweep: { value: 1.4, min: 0.2, max: 6, step: 0.1 },     // seconds for the shield to sweep on from the bow
  shield_hex: { value: 6, min: 2, max: 20, step: 0.5 },          // size of a hexagon cell (model units, times world_scale in metres; read when built)
  shield_hit: { value: 0.18, min: 0, max: 1, step: 0.01 },       // strength one test shot takes off
  shield_regen: { value: 0.05, min: 0, max: 0.5, step: 0.01 },   // strength regained per second
  shield_ripples: { value: 1.2, min: 0, max: 6, step: 0.1 },     // small ripples of its own, per second
  shot_speed: { value: 4500, min: 500, max: 20000, step: 100 },  // test shot and drum shot speed (m/s)
};
