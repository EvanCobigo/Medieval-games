// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is flying the Exodus in a decaying, debris-choked orbit, while ordering a small fleet, fun for one 12-minute match?
// Date: 2026-12-06
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
// Iteration 1: the game is a 3D ship viewer (no gameplay yet). Units are metres.
window.CONFIG = {
  seed: 1, // every procedural random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.5, min: 0, max: 1, step: 0.05 },

  // ---- Camera ----
  camera_fov: { value: 40, min: 20, max: 80, step: 1 },          // degrees
  auto_rotate: { value: 0.35, min: 0, max: 3, step: 0.05 },      // camera orbit speed when idle (OrbitControls units)
  focus_speed: { value: 2.5, min: 0.5, max: 10, step: 0.25 },    // how fast the camera glides to a new ship (1/s)

  // ---- Light and look ----
  exposure: { value: 1.05, min: 0.3, max: 2.5, step: 0.05 },
  sun_intensity: { value: 3.2, min: 0, max: 10, step: 0.1 },     // warm key light
  fill_intensity: { value: 0.45, min: 0, max: 3, step: 0.05 },   // cool bounce from the planet
  env_intensity: { value: 0.9, min: 0, max: 3, step: 0.05 },     // reflections on metal hulls
  engine_glow: { value: 1, min: 0, max: 3, step: 0.05 },         // engine bell and plume brightness
  insignia_glow: { value: 1, min: 0, max: 3, step: 0.05 },       // the Exegesis' glowing insignias

  // ---- Motion (a slow drift so the ships feel alive) ----
  ship_bob: { value: 0.6, min: 0, max: 4, step: 0.1 },           // metres of gentle drift
  halo_spin: { value: 0.12, min: 0, max: 1, step: 0.01 },        // Exegesis halo rings (rad/s)
  planet_spin: { value: 0.004, min: 0, max: 0.05, step: 0.001 }, // rad/s
  debris_orbit: { value: 0.01, min: 0, max: 0.1, step: 0.002 },  // debris ring (rad/s)

  // ---- Shields ----
  shield_opacity: { value: 0.35, min: 0, max: 1, step: 0.05 },   // Exegesis shield bubble when shown (S)
};
