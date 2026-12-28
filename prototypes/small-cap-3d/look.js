// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does the twenty-year firm feel better as a real 3D office you can move around in?
// Date: 2026-12-28
// Every number about how things look or move, each with value, min, max and step. config.js holds the rules and is never changed.
window.LOOK = {
  // Picture
  dpr_max: { value: 2, min: 1, max: 3, step: 0.5 },            // sharpest picture drawn; higher costs speed
  shadow_size: { value: 1024, min: 512, max: 2048, step: 512 }, // shadow picture, dots a side (read at start)
  shadow_soft: { value: 1.3, min: 0, max: 4, step: 0.1 },      // width of a shadow's edge, in shadow dots
  shadow_every: { value: 2, min: 1, max: 6, step: 1 },         // redraw shadows every so many frames while things move
  shadow_reach: { value: 11, min: 9, max: 20, step: 0.5 },     // how far from the middle of the office shadows are drawn

  // Light: one cycle a year. *_sun and *_fill are strength on a flat floor (sun + fill = 1 shows a palette colour as itself)
  spring_height: { value: 40, min: 15, max: 80, step: 1 },     // the sun's height in degrees
  spring_sun: { value: 0.48, min: 0, max: 1, step: 0.02 },
  spring_fill: { value: 0.52, min: 0.1, max: 1, step: 0.02 },
  summer_height: { value: 62, min: 15, max: 80, step: 1 },
  summer_sun: { value: 0.5, min: 0, max: 1, step: 0.02 },
  summer_fill: { value: 0.52, min: 0.1, max: 1, step: 0.02 },
  autumn_height: { value: 30, min: 15, max: 80, step: 1 },
  autumn_sun: { value: 0.42, min: 0, max: 1, step: 0.02 },
  autumn_fill: { value: 0.52, min: 0.1, max: 1, step: 0.02 },
  winter_height: { value: 45, min: 15, max: 80, step: 1 },
  winter_sun: { value: 0.16, min: 0, max: 1, step: 0.02 },
  winter_fill: { value: 0.62, min: 0.1, max: 1, step: 0.02 },
  sun_side: { value: 42, min: 0, max: 90, step: 1 },           // degrees the sun stands left of straight in front
  street_dark: { value: 0.6, min: 0, max: 1, step: 0.02 },    // how much darker the street gets on a winter evening
  lamp_pool: { value: 0.5, min: 0, max: 1, step: 0.05 },       // strength of the painted pools of lamp light in winter
  fade_near: { value: 21, min: 10, max: 60, step: 1 },         // where the town starts to melt into the sky, tiles from the middle
  fade_far: { value: 44, min: 20, max: 90, step: 1 },
  crash_dip: { value: 0.15, min: 0, max: 0.4, step: 0.01 },
  crash_seconds: { value: 4, min: 1, max: 10, step: 0.5 },
  good_lift: { value: 0.08, min: 0, max: 0.3, step: 0.01 },
  good_seconds: { value: 2, min: 0.5, max: 10, step: 0.5 },

  // Walls and see-through things
  wall_seconds: { value: 0.25, min: 0, max: 1, step: 0.05 },   // to sink or rise
  wall_down: { value: 0.05, min: 0, max: 0.5, step: 0.01 },    // a wall sinks when it faces you by this much,
  wall_up: { value: 0.01, min: -0.2, max: 0.5, step: 0.01 },   // and rises again under this: the gap stops flicker
  town_down: { value: 0.3, min: 0, max: 0.8, step: 0.02 },     // the same for the town on your side
  town_up: { value: 0.2, min: 0, max: 0.8, step: 0.02 },
  see_through: { value: 0.25, min: 0, max: 1, step: 0.05 },    // what is left of tall things in front of the one you look at

  // Things arriving
  pop_seconds: { value: 0.9, min: 0, max: 3, step: 0.1 },
  coin_seconds: { value: 1.3, min: 0.3, max: 4, step: 0.1 },

  // People, tiles and seconds
  walk_speed: { value: 1.5, min: 0.5, max: 5, step: 0.1 },
  posy_speed: { value: 2.5, min: 0.5, max: 6, step: 0.1 },
  hurry_speed: { value: 3.2, min: 1, max: 8, step: 0.1 },
  fast_speed: { value: 1.8, min: 1, max: 5, step: 0.1 },       // everything in the office while skipping ahead
  turn_rate: { value: 9, min: 2, max: 30, step: 1 },
  pose_rate: { value: 9, min: 2, max: 30, step: 1 },           // how quickly arms and legs reach a new pose
  stay_seconds: { value: 10, min: 3, max: 40, step: 1 },       // on one task, roughly
  type_rate: { value: 13, min: 3, max: 30, step: 1 },
  hop_height: { value: 0.22, min: 0, max: 0.6, step: 0.02 },
  bubble_seconds: { value: 2.6, min: 0.5, max: 10, step: 0.2 },
  tortoise_speed: { value: 0.28, min: 0.05, max: 2, step: 0.02 },
  car_speed: { value: 3.4, min: 0, max: 12, step: 0.2 },
};

/** The 23 palette colours. Nothing in the game uses any other. */
LOOK.C = {
  ink: '#1E2233', night: '#34426B', slate: '#5F6B80', mist: '#BCC6CC', paper: '#FFFAF0', cream: '#F5E6C8', sand: '#E0BC88', oak: '#B67E4B',
  chestnut: '#8A5536', walnut: '#633D27', umber: '#35231E', blush: '#F2C3A0', brick: '#B5352A', coral: '#FF9A80', orange: '#E8763A', gold: '#F6C04A',
  leaf: '#5FA35C', pine: '#174A40', mint: '#B4F0BE', teal: '#2F8C86', sky: '#8CC7DE', blue: '#3F78A8', plum: '#7A3F63',
};

/** Best net worth ($) at which each step of the office arrives, in order. Hiring and the third desk are the player's own choice. */
LOOK.steps = {
  bram: { value: 12000, min: 10000, max: 1000000, step: 1000 },
  posy: { value: 15000, min: 10000, max: 1000000, step: 1000 },
  mabel: { value: 20000, min: 10000, max: 1000000, step: 1000 },
  office: { value: 25000, min: 10000, max: 1000000, step: 1000 },
  idris: { value: 35000, min: 10000, max: 1000000, step: 1000 },
  meeting: { value: 50000, min: 10000, max: 1000000, step: 1000 },
  full: { value: 75000, min: 10000, max: 1000000, step: 1000 },
};

// ==== CAMERA AND TOUCH NUMBERS: ui-programmer adds below this line, as LOOK.name = { value, min, max, step } ====
