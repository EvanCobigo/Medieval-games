// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a real flight model stay fun when you race it through gates?
// Date: 2026-12-27
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through IC.tune.<name> (core.js); the tweak panel, an add-on, writes them back here.
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.8, min: 0, max: 1, step: 0.05 },
  // -- course and challenge --
  course_gold: { value: 300, min: 180, max: 480, step: 5 }, // s, total for gold
  course_silver: { value: 345, min: 180, max: 480, step: 5 }, // s, total for silver
  course_bronze: { value: 420, min: 180, max: 600, step: 5 }, // s, total for bronze
  course_time_limit: { value: 480, min: 240, max: 900, step: 10 }, // s until the flight ends
  course_crash_wait: { value: 2.6, min: 0.5, max: 6, step: 0.1 }, // s from a crash to the restart
  course_restart_speed: { value: 62, min: 45, max: 90, step: 1 }, // m/s at a gate restart
  course_restart_throttle: { value: 0.8, min: 0.3, max: 1, step: 0.05 }, // 0..1
  course_restart_clear: { value: 28, min: 10, max: 60, step: 1 }, // m above land a restart path must keep
  course_miss_beyond: { value: 260, min: 80, max: 600, step: 10 }, // m past a gate's plane before it counts as missed
  course_miss_away: { value: 450, min: 150, max: 1200, step: 25 }, // m further away than the closest point before it counts as missed
  course_far_warn: { value: 7000, min: 5500, max: 9000, step: 100 }, // m from the island's centre: turn back
  course_far_end: { value: 8300, min: 6000, max: 11000, step: 100 }, // m: put back at the last gate
  course_wind_rate: { value: 0.16, min: 0.03, max: 1, step: 0.01 }, // per second the wind moves to its new strength
  course_wind_canyon: { value: 1, min: 0, max: 1, step: 0.05 }, // 0..1 crosswind, gates 5 and 6 (three quarters at gate 4)
  course_wind_out: { value: 0.5, min: 0, max: 1, step: 0.05 }, // 0..1 above the cloud and down the cliffs
  course_wind_land: { value: 0.28, min: 0, max: 1, step: 0.02 }, // 0..1 on the approach
  course_turb_canyon: { value: 0.75, min: 0, max: 1, step: 0.05 }, // 0..1 rough air, gates 5 and 6
  course_turb_out: { value: 0.3, min: 0, max: 1, step: 0.05 }, // 0..1 above the cloud and down the cliffs
  course_turb_land: { value: 0.1, min: 0, max: 1, step: 0.02 }, // 0..1 on the approach
  course_rotate_speed: { value: 30, min: 20, max: 45, step: 1 }, // m/s: the coach says pull up
  course_slow_speed: { value: 45, min: 30, max: 65, step: 1 }, // m/s: slow enough for flaps and wheels
  course_gear_warn: { value: 90, min: 30, max: 200, step: 5 }, // m above the runway: warn that the wheels are up
  course_aim_x: { value: 150, min: 40, max: 400, step: 10 }, // m past the start of the runway to touch down
  course_sink_good: { value: 1, min: 0.3, max: 2, step: 0.1 }, // m/s sink with no marks lost
  course_sink_bad: { value: 4, min: 2, max: 8, step: 0.1 }, // m/s sink that loses them all
  course_offset_good: { value: 2, min: 0.5, max: 6, step: 0.5 }, // m off the centreline with no marks lost
  course_offset_bad: { value: 14, min: 6, max: 20, step: 0.5 }, // m off that loses them all
  course_touch_good: { value: 42, min: 30, max: 55, step: 1 }, // m/s touchdown speed with no marks lost
  course_touch_bad: { value: 60, min: 45, max: 90, step: 1 }, // m/s that loses them all
  course_bounce_gap: { value: 0.3, min: 0.1, max: 1, step: 0.05 }, // s in the air before the next touch is a bounce
  course_penalty_b: { value: 4, min: 0, max: 25, step: 1 }, // s added for a B landing (an A adds none)
  course_penalty_c: { value: 9, min: 0, max: 25, step: 1 }, // s for a C
  course_penalty_d: { value: 16, min: 0, max: 25, step: 1 }, // s for a D
  course_penalty_e: { value: 25, min: 0, max: 40, step: 1 }, // s for an E
  course_field_x: { value: 160, min: 0, max: 400, step: 10 }, // m past either runway end that still counts as the airfield
  course_field_z: { value: 90, min: 20, max: 250, step: 5 }, // m either side of the centreline that still counts
  // -- flight --
  fl_mass: { value: 1100, min: 800, max: 1600, step: 10 }, // kg
  fl_inertiaPitch: { value: 2400, min: 1200, max: 5000, step: 50 }, // kg m2, about x
  fl_inertiaYaw: { value: 3600, min: 1800, max: 7000, step: 50 }, // kg m2, about y
  fl_inertiaRoll: { value: 1600, min: 800, max: 4000, step: 50 }, // kg m2, about z
  fl_wingArea: { value: 14, min: 9, max: 20, step: 0.1 }, // m2
  fl_liftSlope: { value: 4.9, min: 3.5, max: 6, step: 0.05 }, // wing lift per radian of angle of attack
  fl_lift0: { value: 0.25, min: 0, max: 0.6, step: 0.01 }, // wing lift coefficient at body angle zero
  fl_stallDeg: { value: 16.3, min: 11, max: 22, step: 0.1 }, // deg, where half the wing's flow has let go
  fl_wingDrag: { value: 0.009, min: 0.004, max: 0.03, step: 0.001 }, // wing drag coefficient at no lift
  fl_bodyDrag: { value: 0.25, min: 0.1, max: 0.6, step: 0.01 }, // m2, fuselage drag area
  fl_gearDrag: { value: 0.2, min: 0, max: 0.6, step: 0.01 }, // m2, wheels down
  fl_flapLift: { value: 0.6, min: 0, max: 1, step: 0.02 }, // added lift coefficient, full flaps, whole wing
  fl_flapDrag: { value: 0.05, min: 0, max: 0.15, step: 0.005 }, // added drag coefficient, full flaps
  fl_aileronLift: { value: 0.62, min: 0.2, max: 1, step: 0.02 }, // lift coefficient change on the outer panel, full aileron
  fl_elevatorDeg: { value: 16, min: 8, max: 28, step: 1 }, // deg, full elevator
  fl_rudderDeg: { value: 25, min: 10, max: 35, step: 1 }, // deg, full rudder
  fl_thrust: { value: 5500, min: 3000, max: 9000, step: 100 }, // N standing still, full throttle
  fl_thrustFade: { value: 34, min: 20, max: 80, step: 1 }, // m/s, thrust falls faster with speed when lower
  fl_spool: { value: 0.6, min: 0.1, max: 2, step: 0.05 }, // s, engine lag
  fl_torque: { value: 0.03, min: 0, max: 0.3, step: 0.01 }, // m, roll-left torque per newton of thrust
  fl_pFactor: { value: 0.15, min: 0, max: 1, step: 0.05 }, // m, how far thrust moves right at high angle of attack
  fl_windMax: { value: 9, min: 0, max: 20, step: 0.5 }, // m/s, steady wind at full wind strength
  fl_gust: { value: 1.7, min: 0, max: 5, step: 0.1 }, // m/s, typical bump at full turbulence
  fl_gustSpin: { value: 0.06, min: 0, max: 0.3, step: 0.01 }, // rad/s, typical twist in the air at full turbulence
  fl_canyonRough: { value: 0.8, min: 0, max: 2, step: 0.1 }, // extra turbulence share deep in the canyon
  fl_wheelSpring: { value: 50000, min: 20000, max: 120000, step: 1000 }, // N/m, each main wheel (nose is 0.56 of it)
  fl_wheelDamp: { value: 5200, min: 1000, max: 12000, step: 100 }, // N s/m, each main wheel closing (opening is 1.7 times)
  fl_rollFriction: { value: 0.022, min: 0.005, max: 0.1, step: 0.001 }, // share of weight, paved
  fl_brake: { value: 0.5, min: 0.1, max: 1, step: 0.05 }, // share of wheel load, full brakes
  fl_tyreGrip: { value: 0.75, min: 0.3, max: 1.2, step: 0.05 }, // share of wheel load, sideways and total
  fl_steerDeg: { value: 28, min: 5, max: 45, step: 1 }, // deg, nose wheel at walking pace
  fl_gearSink: { value: 7.5, min: 2, max: 15, step: 0.5 }, // m/s, a harder touchdown breaks the wheels off
  fl_bellySink: { value: 4, min: 1, max: 12, step: 0.5 }, // m/s into the ground the belly survives
  fl_tipSink: { value: 2.5, min: 0.5, max: 10, step: 0.5 }, // m/s into the ground a wingtip or the tail survives
  fl_scrapeSpeed: { value: 50, min: 15, max: 90, step: 1 }, // m/s, any body contact faster than this is a crash
  fl_bellyFriction: { value: 0.5, min: 0.1, max: 1, step: 0.05 }, // share of the load, sliding on the body
  fl_maxBankDeg: { value: 68, min: 30, max: 85, step: 1 }, // deg, assisted bank at full roll command
  fl_rollRate: { value: 1.8, min: 0.5, max: 3.5, step: 0.1 }, // rad/s, assisted
  fl_gUp: { value: 4.5, min: 2, max: 8, step: 0.1 }, // g, assisted full pull
  fl_gDown: { value: -1.5, min: -4, max: 0.5, step: 0.1 }, // g, assisted full push
  fl_maxAlphaDeg: { value: 12.5, min: 8, max: 15, step: 0.1 }, // deg, assisted stall guard
  fl_maxPitchDeg: { value: 50, min: 20, max: 80, step: 1 }, // deg, assisted nose up and down limit
  fl_climbOutDeg: { value: 5, min: 0, max: 12, step: 0.5 }, // degrees, least climb the assists hold just after take-off under power
  fl_flareRateDeg: { value: 8, min: 2, max: 20, step: 0.5 }, // deg/s, assisted full pull when slow with wheels and flaps down
  fl_flareTopDeg: { value: -1.5, min: -3, max: 3, step: 0.1 }, // deg, steepest climb such a pull gives with the throttle closed
  fl_holdGain: { value: 1.2, min: 0.3, max: 2.5, step: 0.1 }, // per s, how fast the assist returns to the held climb angle
  fl_pitchDamp: { value: 0.35, min: 0, max: 1, step: 0.05 }, // elevator per rad/s at 60 m/s, assisted
  fl_yawDamp: { value: 1, min: 0, max: 2, step: 0.05 }, // rudder per rad/s at 60 m/s, assisted
  fl_rigLevel: { value: 0.12, min: 0, max: 0.5, step: 0.02 }, // aileron share that eases the wings level, assist off and hands off
  fl_trimSpeed: { value: 65, min: 40, max: 85, step: 1 }, // m/s, hands-off speed with the assist off
  // -- camera --
  cam_distance: { value: 12.5, min: 7, max: 25, step: 0.5 }, // m behind the aircraft
  cam_height: { value: 3.2, min: 1, max: 8, step: 0.1 }, // m above it
  cam_follow: { value: 4.2, min: 1, max: 12, step: 0.1 }, // per second: higher sticks tighter
  cam_bank: { value: 0.55, min: 0, max: 1, step: 0.05 }, // share of the aircraft's bank the view takes
  cam_speed_pull: { value: 3, min: 0, max: 8, step: 0.25 }, // m further back at full speed
  cam_speed_fov: { value: 12, min: 0, max: 25, step: 1 }, // degrees wider at full speed
  cam_shake: { value: 1, min: 0, max: 3, step: 0.1 }, // buffet, rough air and knocks
  cam_cockpit_down: { value: 5, min: 0, max: 15, step: 0.5 }, // degrees the pilot looks down
  cam_orbit: { value: 0.09, min: 0, max: 0.4, step: 0.01 }, // rad/s around the aircraft on the title
  // -- effects --
  fx_smoke: { value: 1, min: 0, max: 2, step: 0.1 }, // how thick crash and tyre smoke is
  fx_dust: { value: 1, min: 0, max: 2, step: 0.1 }, // how thick dust off the strip is
  fx_spray: { value: 1, min: 0, max: 2, step: 0.1 }, // how thick sea spray and splashes are
  fx_spray_height: { value: 8, min: 3, max: 20, step: 0.5 }, // m above the sea where the wash starts to lift spray
  fx_vapour: { value: 0.5, min: 0, max: 1, step: 0.05 }, // how solid the wingtip trails get
  fx_vapour_g: { value: 3.2, min: 1.5, max: 6, step: 0.1 }, // g where the wingtip trails start
  fx_motes: { value: 0.35, min: 0, max: 2, step: 0.05 }, // brightness of the specks that streak past at speed
  fx_glow: { value: 1, min: 0, max: 3, step: 0.1 }, // brightness of sparks, fire and gate glints
  // -- light and sky --
  skyDrift: { value: 3.5, min: 0, max: 20, step: 0.5 }, // m/s, how fast the cumulus slide downwind (to the east)
  skyCloudBase: { value: 900, min: 800, max: 1100, step: 10 }, // m, mean flat base of the cumulus
  skyCloudTop: { value: 1500, min: 1200, max: 1700, step: 10 }, // m, top of the tallest cumulus
  skyCloudThick: { value: 0.045, min: 0.01, max: 0.1, step: 0.005 }, // light lost per metre inside a cumulus
  skyCloudErode: { value: 0.75, min: 0, max: 1, step: 0.05 }, // 0 smooth to 1 ragged cloud edges
  skyCloudSun: { value: 2.6, min: 0.5, max: 4, step: 0.1 }, // gain on sunlight scattered inside cloud
  skyCloudAmbient: { value: 0.7, min: 0, max: 2, step: 0.05 }, // gain on sky light inside cloud
  skyBankBase: { value: 430, min: 415, max: 480, step: 5 }, // m, underside of the cloud bank after gate 6
  skyBankTop: { value: 636, min: 580, max: 650, step: 2 }, // m, highest crests of the bank (gate 7 is at 660)
  skyBankWidth: { value: 720, min: 300, max: 1000, step: 20 }, // m, from the bank's middle line to its rim
  skyBankThick: { value: 0.03, min: 0.005, max: 0.08, step: 0.005 }, // light lost per metre inside the bank
  skyHazeKm: { value: 30, min: 8, max: 120, step: 2 }, // km you can see at sea level
  skyHazeSea: { value: 0.55, min: 0, max: 1, step: 0.05 }, // share of the haze that hugs the sea
  skyHazeSeaDepth: { value: 260, min: 80, max: 800, step: 20 }, // m, height over which the sea haze thins out
  skyShafts: { value: 1, min: 0, max: 1, step: 0.05 }, // how dark the haze is where a hill or cloud shades it
  skySunDisc: { value: 700, min: 50, max: 5000, step: 50 }, // sun disc brightness as a multiple of sunlight / PI
  // -- terrain and water --
  terrainRange: { value: 560, min: 470, max: 1200, step: 10 }, // m, distance at which the finest ground tiles hand over to the next size
  terrainRelief: { value: 1, min: 0, max: 2, step: 0.05 }, // depth of the close parallax relief, times each layer's natural depth (grass 6 cm, stones 8 cm, cliffs 55 cm)
  terrainTreeFade: { value: 1000, min: 300, max: 3000, step: 50 }, // m, where painted forest starts to stand in for drawn trees
  terrainWetLine: { value: 0.7, min: 0, max: 3, step: 0.1 }, // m above the sea where wet sand ends
  terrainDry: { value: 0.12, min: 0, max: 1, step: 0.02 }, // dryness of the grass: 0 lush, 1 straw
  terrainFields: { value: 1, min: 0, max: 1, step: 0.05 }, // how much of the southern plain is farmed
  terrainMacro: { value: 0.7, min: 0, max: 1, step: 0.05 }, // strength of the broad colour changes across the land
  terrainBump: { value: 1, min: 0, max: 2, step: 0.05 }, // strength of close surface bumps
  seaWindDir: { value: 135, min: 0, max: 360, step: 5 }, // degrees the waves run toward: 0 north, 90 east
  seaWind: { value: 6, min: 0, max: 16, step: 0.5 }, // m/s, roughness of the sea
  seaFoam: { value: 1, min: 0, max: 2, step: 0.05 }, // amount of foam at the shore and on crests
  seaClarity: { value: 1, min: 0.2, max: 3, step: 0.1 }, // how far down the water stays clear
  seaGlitter: { value: 1, min: 0, max: 3, step: 0.05 }, // brightness of the sun path on the sea
  seaSwell: { value: 1, min: 0, max: 3, step: 0.05 }, // strength of the long swell
  // -- scenery --
  scenery_tree_range: { value: 1, min: 0.4, max: 1.5, step: 0.05 }, // scales every distance at which trees change detail
  scenery_sway: { value: 1, min: 0, max: 3, step: 0.1 }, // how much trees and pennants move in the wind
  scenery_breeze: { value: 3, min: 0, max: 10, step: 0.5 }, // m/s, light wind the windsock feels at the start
  scenery_gate_glow: { value: 1, min: 0, max: 4, step: 0.1 }, // brightness of the gate lights
  scenery_gate_min_px: { value: 3, min: 1, max: 8, step: 0.5 }, // px, smallest a gate light is drawn, so it reads from far off
  scenery_gate_later: { value: 0.12, min: 0, max: 1, step: 0.02 }, // glow of gates after the next one
  scenery_marker: { value: 0.5, min: 0, max: 2, step: 0.05 }, // strength of the light column over the next gate
  scenery_papi_angle: { value: 3.2, min: 2, max: 5, step: 0.1 }, // degrees, glide path the runway lights show
  scenery_beam: { value: 0.1, min: 0, max: 1, step: 0.02 }, // strength of the lighthouse beam
  // -- picture --
  shadowHalfNear: { value: 9, min: 6, max: 20, step: 1 }, // m, half the width of the shadow map around the aircraft
  shadowHalfFar: { value: 420, min: 150, max: 900, step: 10 }, // m, half the width of the scenery shadow map
  shadowAhead: { value: 0.7, min: 0, max: 0.95, step: 0.05 }, // share of that half-width the map is pushed ahead of the view
  nearChase: { value: 0.5, min: 0.2, max: 2, step: 0.1 }, // m, nearest thing drawn in the chase view
  nearCockpit: { value: 0.1, min: 0.05, max: 0.3, step: 0.01 }, // m, nearest thing drawn from the cockpit
  aoStrength: { value: 1.2, min: 0, max: 3, step: 0.1 }, // depth of contact shading in creases
  waterRefraction: { value: 0.25, min: 0, max: 1, step: 0.05 }, // how much waves bend what lies under them
  taaBlend: { value: 0.06, min: 0.02, max: 0.3, step: 0.01 }, // share of each new frame in the smoothed picture: lower is calmer, higher is crisper in motion
  exposureKey: { value: 0.18, min: 0.05, max: 0.5, step: 0.01 }, // how bright an average view is shown
  exposureMin: { value: 0.05, min: 0.01, max: 1, step: 0.01 }, // least the eye opens, in glare
  exposureMax: { value: 1.2, min: 0.2, max: 8, step: 0.1 }, // most the eye opens, in shade
  exposureDarken: { value: 2.2, min: 0.2, max: 8, step: 0.1 }, // per second, how fast the eye adapts to brighter
  exposureBrighten: { value: 1.1, min: 0.1, max: 8, step: 0.1 }, // per second, how fast it adapts to darker
  exposureFixed: { value: 0.32, min: 0.02, max: 2, step: 0.02 }, // exposure of the cheap render used by checks
  bloomMix: { value: 0.05, min: 0, max: 0.3, step: 0.01 }, // share of the glow laid over the picture
  bloomSpread: { value: 0.6, min: 0, max: 1, step: 0.05 }, // how wide the glow reaches
  motionBlurShutter: { value: 0.35, min: 0, max: 1, step: 0.05 }, // share of a frame the shutter stays open
  vignette: { value: 0.3, min: 0, max: 1, step: 0.05 }, // darkening toward the corners
  grainAmount: { value: 0.018, min: 0, max: 0.1, step: 0.002 }, // film grain
  gradeWarmth: { value: 0.02, min: -0.2, max: 0.2, step: 0.01 }, // warm or cool cast
  gradeSaturation: { value: 1.06, min: 0, max: 2, step: 0.02 }, // colour strength
  gradeContrast: { value: 1.04, min: 0.7, max: 1.5, step: 0.02 }, // contrast
  // -- flight display --
  hud_energy_top: { value: 1000, min: 500, max: 2000, step: 50 }, // m, top of the energy column: height plus speed as height
  hud_gate_speed: { value: 55, min: 35, max: 80, step: 1 }, // m/s, speed to arrive at a gate with, for the energy tick
  hud_land_speed: { value: 36, min: 28, max: 50, step: 1 }, // m/s, speed to cross the threshold with
  hud_pull_up: { value: 3, min: 1, max: 8, step: 0.5 }, // s of flight ahead checked for the pull up warning
  // -- aircraft look --
  plane_coat: { value: 1, min: 0, max: 1, step: 0.05 }, // strength of the clear lacquer over the paint
  plane_glass: { value: 1, min: 0, max: 2, step: 0.05 }, // canopy reflections seen from outside
  plane_glass_inside: { value: 0.3, min: 0, max: 1, step: 0.05 }, // canopy reflections seen from the seat
  plane_disc: { value: 0.75, min: 0, max: 1.5, step: 0.05 }, // how solid the spinning propeller looks
  plane_flex: { value: 0.022, min: 0, max: 0.06, step: 0.002 }, // m the wingtip bends up per g
  plane_vibration: { value: 0.002, min: 0, max: 0.01, step: 0.0005 }, // m of airframe shake in heavy buffet
  plane_nav_light: { value: 16, min: 0, max: 200, step: 2 }, // brightness of the wingtip lights
  plane_strobe: { value: 90, min: 0, max: 600, step: 5 }, // brightness of the white flashes
  plane_lamp: { value: 45, min: 0, max: 400, step: 5 }, // brightness of the landing light
  plane_panel_glow: { value: 0.35, min: 0, max: 3, step: 0.05 }, // back light of the instruments
  plane_panel_rate: { value: 30, min: 5, max: 60, step: 5 }, // instrument redraws per second in the cockpit view
  plane_stall_light: { value: 0.5, min: 0.1, max: 0.95, step: 0.05 }, // stall amount 0..1 that lights the lamp
  plane_asi_stall: { value: 52, min: 30, max: 90, step: 1 }, // knots, white arc starts (stall, flaps down)
  plane_asi_flap: { value: 110, min: 70, max: 160, step: 1 }, // knots, white arc ends (flap limit)
  plane_asi_clean: { value: 62, min: 40, max: 100, step: 1 }, // knots, green arc starts (stall, flaps up)
  plane_asi_cruise: { value: 185, min: 120, max: 230, step: 1 }, // knots, yellow arc starts
  plane_asi_max: { value: 240, min: 180, max: 260, step: 1 }, // knots, the red line
  plane_spread: { value: 6, min: 0, max: 20, step: 0.5 }, // m/s the pieces are thrown apart in a crash
  plane_bounce: { value: 0.28, min: 0, max: 0.8, step: 0.02 }, // share of speed a piece keeps after a bounce
  // -- sound and rumble --
  snd_rpm_max: { value: 2700, min: 2000, max: 3200, step: 50 }, // rpm the engine sound calls full; past it the propeller screams
  snd_blades: { value: 3, min: 2, max: 5, step: 1 }, // propeller blades, sets the blade tone
  snd_engine: { value: 0.62, min: 0, max: 1.5, step: 0.02 }, // level of the firing note under power
  snd_overrun: { value: 0.42, min: 0, max: 1.5, step: 0.02 }, // level of the lumpy note at closed throttle
  snd_exhaust: { value: 0.5, min: 0, max: 1.5, step: 0.02 }, // level of the exhaust bark (noise in time with the firing)
  snd_prop: { value: 0.4, min: 0, max: 1.5, step: 0.02 }, // level of the propeller tone and chop
  snd_whine: { value: 0.16, min: 0, max: 1, step: 0.01 }, // level of the over-rev whine in a dive
  snd_lope: { value: 0.05, min: 0, max: 0.2, step: 0.005 }, // share the revs wander by at idle
  snd_wind: { value: 0.42, min: 0, max: 1.5, step: 0.02 }, // level of the air noise at snd_wind_ref
  snd_wind_ref: { value: 80, min: 30, max: 150, step: 5 }, // m/s where the air noise reaches its level (it grows with speed squared)
  snd_buffet: { value: 0.55, min: 0, max: 1.5, step: 0.05 }, // level of the airframe shudder near the stall
  snd_stall: { value: 0.6, min: 0.2, max: 0.95, step: 0.05 }, // stall amount 0..1 where the warning horn starts
  snd_horn: { value: 0.12, min: 0, max: 0.5, step: 0.01 }, // level of the stall horn
  snd_roll: { value: 0.45, min: 0, max: 1.5, step: 0.05 }, // level of the wheels on the ground
  snd_tyre: { value: 0.5, min: 0, max: 1.5, step: 0.05 }, // level of tyre screech and touchdown
  snd_motor: { value: 0.1, min: 0, max: 0.5, step: 0.01 }, // level of the gear and flap motors
  snd_crash: { value: 0.85, min: 0, max: 1.5, step: 0.05 }, // level of crash and splash
  snd_canopy_cut: { value: 1100, min: 300, max: 8000, step: 50 }, // Hz let through the canopy in the cockpit view
  snd_canopy_level: { value: 0.62, min: 0.1, max: 1, step: 0.02 }, // share of outside sound that gets into the cockpit
  snd_cabin: { value: 0.4, min: 0, max: 1.5, step: 0.05 }, // level of the rumble felt through the seat
  snd_surf: { value: 0.5, min: 0, max: 1.5, step: 0.05 }, // level of waves near the shore
  snd_gulls: { value: 0.3, min: 0, max: 1, step: 0.02 }, // level of gulls near cliffs
  snd_canyon: { value: 0.28, min: 0, max: 1, step: 0.02 }, // level of the wind that howls between walls
  snd_gate: { value: 0.5, min: 0, max: 1.5, step: 0.05 }, // level of the gate hum
  snd_reverb: { value: 0.8, min: 0, max: 2, step: 0.05 }, // canyon echo: long tail
  snd_slap: { value: 0.55, min: 0, max: 1.5, step: 0.05 }, // canyon echo: the single return off each wall
  snd_cue: { value: 0.34, min: 0, max: 1, step: 0.02 }, // level of the musical cues
  rum_engine: { value: 0.1, min: 0, max: 0.5, step: 0.01 }, // pad rumble from the engine at full power
  rum_buffet: { value: 0.6, min: 0, max: 1, step: 0.05 }, // pad rumble near the stall
  rum_rough: { value: 0.35, min: 0, max: 1, step: 0.05 }, // pad rumble per g of sudden change in rough air
  rum_roll: { value: 0.35, min: 0, max: 1, step: 0.05 }, // pad rumble from rolling wheels at 40 m/s
  rum_touch: { value: 0.3, min: 0, max: 1, step: 0.02 }, // pad thump at touchdown per m/s of sink
  // -- keys and pad --
  in_attack: { value: 6, min: 1, max: 20, step: 0.25 }, // stick travel per second once a key has been held a moment
  in_tap: { value: 2.2, min: 0.5, max: 20, step: 0.1 }, // stick travel per second at first touch: a tap is a small correction
  in_tap_time: { value: 0.14, min: 0.01, max: 0.5, step: 0.01 }, // s for a held key to go from in_tap to in_attack
  in_release: { value: 8, min: 1, max: 30, step: 0.5 }, // stick travel per second back to the middle
  in_soft: { value: 0.72, min: 0.3, max: 1, step: 0.02 }, // full key travel at high speed, share of the stick
  in_soft_from: { value: 55, min: 20, max: 100, step: 5 }, // m/s where key travel starts to shrink
  in_soft_to: { value: 105, min: 50, max: 160, step: 5 }, // m/s where it reaches in_soft
  in_throttle: { value: 0.65, min: 0.1, max: 3, step: 0.05 }, // throttle travel per second, keys and triggers
  in_brake: { value: 5, min: 1, max: 20, step: 0.5 }, // brake travel per second
  in_dead: { value: 0.12, min: 0, max: 0.4, step: 0.01 }, // pad stick dead zone, share of its travel
  in_expo: { value: 0.45, min: 0, max: 1, step: 0.05 }, // pad stick curve: 0 straight, 1 very fine in the middle
  // -- world --
  world_seed: { value: 7, min: 1, max: 999, step: 1 }, // which noise shapes the island; read once, at load
  world_trees: { value: 90000, min: 6000, max: 120000, step: 1000 }, // most trees planted; read once, at load
  world_tree_hit: { value: 0.35, min: 0, max: 1, step: 0.05 }, // solid part of a tree crown's radius, fraction
  world_ridge_lift: { value: 0.8, min: 0, max: 2, step: 0.05 }, // rising air on windward slopes, times the wind's own climb
  world_lift_depth: { value: 220, min: 50, max: 600, step: 10 }, // height above ground where ridge lift fades to a third, metres
};
