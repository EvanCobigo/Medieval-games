// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does running a professional firm that grows from a storefront into an institution make practicing more engaging?
// Date: 2026-12-29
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
  shadow_grow: { value: 0.75, min: 0, max: 1.5, step: 0.05 },  // more shadow reach for every tile the office grows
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

/** The palette of the world: 23 colours for the town and the first office, 8 for the bigger offices. Nothing in the 3D picture uses any other. */
LOOK.C = {
  ink: '#1E2233', night: '#34426B', slate: '#5F6B80', mist: '#BCC6CC', paper: '#FFFAF0', cream: '#F5E6C8', sand: '#E0BC88', oak: '#B67E4B',
  chestnut: '#8A5536', walnut: '#633D27', umber: '#35231E', blush: '#F2C3A0', brick: '#B5352A', coral: '#FF9A80', orange: '#E8763A', gold: '#F6C04A',
  leaf: '#5FA35C', pine: '#174A40', mint: '#B4F0BE', teal: '#2F8C86', sky: '#8CC7DE', blue: '#3F78A8', plum: '#7A3F63',
  stone: '#CFC8B8', marble: '#EAE7DF', vein: '#D9D5CB', granite: '#6B727D', navy: '#1C3556', carpet: '#3B4F6B', bronze: '#A07C45', glass: '#A9C6D6',
};

// ==== CAMERA AND TOUCH NUMBERS: ui-programmer adds below this line, as LOOK.name = { value, min, max, step } ====
Object.assign(LOOK, {
  // The camera. "Across" is how many floor tiles fit the shorter side of the clear part of the screen
  cam_fov: { value: 35, min: 20, max: 60, step: 1 },
  cam_start: { value: 12, min: 6, max: 24, step: 0.5 },
  cam_start_x: { value: 4.5, min: 0, max: 12, step: 0.5 },
  cam_start_z: { value: 4.5, min: 0, max: 12, step: 0.5 },
  cam_grow: { value: 0.84, min: 0, max: 1.5, step: 0.02 },    // tiles added to the start view for every tile the office grows
  cam_grow_far: { value: 1.1, min: 0, max: 2, step: 0.05 },
  cam_grow_x: { value: 0.5, min: 0, max: 1, step: 0.02 },
  cam_near: { value: 2.6, min: 1.5, max: 6, step: 0.1 },
  cam_far: { value: 24, min: 14, max: 40, step: 1 },
  cam_tilt_near: { value: 36, min: 20, max: 70, step: 1 },     // degrees down, at the closest, at the start and at the farthest
  cam_tilt_start: { value: 48, min: 20, max: 70, step: 1 },
  cam_tilt_far: { value: 54, min: 20, max: 80, step: 1 },
  cam_far_room: { value: 2, min: 0, max: 12, step: 0.5 },      // how wide the middle may wander when farthest out, tiles
  cam_give: { value: 1, min: 0, max: 3, step: 0.1 },           // tiles past the edge a finger can pull
  cam_give_zoom: { value: 0.1, min: 0, max: 0.5, step: 0.01 },
  cam_back: { value: 0.2, min: 0.05, max: 1, step: 0.05 },     // seconds to ease back in, and to settle a turn
  cam_glide: { value: 0.4, min: 0, max: 2, step: 0.05 },
  cam_settle: { value: 8, min: 0, max: 22, step: 1 },          // degrees from a 45 degree step that settle onto it
  cam_drift: { value: 9, min: 0, max: 45, step: 1 },           // degrees the title swings each way
  cam_drift_seconds: { value: 40, min: 5, max: 200, step: 5 },

  // Fingers, in screen points and seconds
  tap_move: { value: 10, min: 4, max: 30, step: 1 },
  tap_move_mouse: { value: 4, min: 1, max: 20, step: 1 },
  tap_long: { value: 0.7, min: 0.2, max: 2, step: 0.05 },
  drag_catch: { value: 60, min: 0, max: 200, step: 5 },        // travel over which the floor makes up those first 10 points
  fling_from: { value: 100, min: 0, max: 1000, step: 10 },
  fling_max: { value: 1500, min: 100, max: 5000, step: 100 },
  fling_fade: { value: 0.25, min: 0.05, max: 1, step: 0.05 },
  fling_stop: { value: 10, min: 1, max: 100, step: 1 },
  pinch_move: { value: 10, min: 2, max: 40, step: 1 },
  pinch_share: { value: 0.06, min: 0, max: 0.3, step: 0.01 },
  turn_start: { value: 10, min: 0, max: 45, step: 1 },
  turn_start_pinch: { value: 18, min: 0, max: 45, step: 1 },
  turn_gap: { value: 40, min: 0, max: 120, step: 5 },
  finger_rest: { value: 0.08, min: 0, max: 0.5, step: 0.01 },
  near_miss: { value: 22, min: 10, max: 40, step: 1 },         // half a fingertip: how far off a tap still counts
  near_miss_far: { value: 18, min: 10, max: 40, step: 1 },     // farther out than this, near misses go to the area
  button_slip: { value: 20, min: 0, max: 60, step: 1 },
  key_slide: { value: 70, min: 10, max: 300, step: 10 },       // points an arrow key moves the view
  wheel_rate: { value: 0.0015, min: 0.0002, max: 0.01, step: 0.0001 },
  mouse_turn: { value: 0.4, min: 0.05, max: 2, step: 0.05 },   // degrees a point

  // The round buttons
  zoom_step: { value: 1.5, min: 1.1, max: 3, step: 0.1 },
  turn_step: { value: 45, min: 15, max: 90, step: 15 },
  hold_after: { value: 0.35, min: 0.1, max: 1, step: 0.05 },
  hold_zoom: { value: 2.2, min: 1.1, max: 6, step: 0.1 },      // times closer or farther a second
  hold_turn: { value: 90, min: 10, max: 360, step: 10 },       // degrees a second

  // Going closer
  focus_person: { value: 4, min: 2.6, max: 12, step: 0.1 },
  focus_desk: { value: 4.5, min: 2.6, max: 12, step: 0.1 },
  focus_area: { value: 8, min: 2.6, max: 16, step: 0.5 },
  stay_person: { value: 2, min: 0, max: 10, step: 0.5 },
  stay_area: { value: 2.5, min: 0, max: 10, step: 0.5 },
  glide_quiet: { value: 3, min: 0, max: 10, step: 0.5 },       // no glide this soon after a touch
  arrive_seconds: { value: 7, min: 2, max: 20, step: 0.5 },    // how long the news of someone new stays

  // What the office feels
  feel_good: { value: 0.06, min: 0.01, max: 0.5, step: 0.01 }, // a month's gain, as a share of what you own, that makes people cheer
  feel_bad: { value: 0.06, min: 0.01, max: 0.5, step: 0.01 },

  // Pictures a second
  rate_run: { value: 30, min: 10, max: 60, step: 5 },
  large_text: { value: 22, min: 17, max: 40, step: 1 },        // from this text size on, pages scroll as one piece
  early: { value: 0.004, min: 0, max: 0.008, step: 0.001 },    // a refresh this many seconds early still counts
  rate_sheet: { value: 15, min: 5, max: 60, step: 5 },
});

// ==== PANELS AND BUTTONS: how they move. Each is handed to style.css as --name; the colors of the glass are at the top of style.css ====
LOOK.MOTION = ['press', 'lift', 'panel_in', 'panel_out', 'row_in', 'row_gap', 'fold_time', 'answer']; // seconds
Object.assign(LOOK, {
  press: { value: 0.12, min: 0, max: 0.4, step: 0.01 },        // a button going down and coming back
  lift: { value: 0.16, min: 0, max: 0.4, step: 0.01 },         // the lift and glow under a mouse
  panel_in: { value: 0.28, min: 0, max: 0.6, step: 0.01 },     // a page or a sheet arriving
  panel_out: { value: 0.18, min: 0, max: 0.6, step: 0.01 },    // and leaving
  row_in: { value: 0.26, min: 0, max: 0.6, step: 0.01 },       // each row, when the list opens
  row_gap: { value: 0.024, min: 0, max: 0.1, step: 0.002 },    // how much later each next row comes
  row_most: { value: 9, min: 0, max: 20, step: 1 },            // rows after this one all come together
  fold_time: { value: 0.24, min: 0, max: 0.6, step: 0.01 },    // the rows below making room for an open one
  answer: { value: 0.32, min: 0, max: 1, step: 0.02 },         // the row and the cash after a trade
});

// ==== THE FIVE SIGNS ====
Object.assign(LOOK, {
  sign_high: { value: 1.6, min: 0, max: 4, step: 0.1 },        // tiles above the floor
  sign_gap: { value: 6, min: 0, max: 24, step: 1 },            // points kept free between a sign and anything else
  sign_edge: { value: 8, min: 0, max: 40, step: 1 },           // points from the edge of the screen, for a sign whose place is out of view
  sign_pin: { value: 14, min: 0, max: 60, step: 1 },           // a sign pushed farther than this from its place loses its pointer
  badge_most: { value: 9, min: 1, max: 99, step: 1 },          // more unread stories than this read as 9+
  wide_screen: { value: 900, min: 600, max: 1600, step: 20 },  // from this width on, a panel stands on the right, the office beside it
  peek_wait: { value: 0.12, min: 0, max: 1, step: 0.02 },     // seconds the mouse rests on a row before its quote card opens
  peek_stay: { value: 0.3, min: 0, max: 2, step: 0.05 },      // and how long the card waits for the mouse to reach it
  wide_panel: { value: 480, min: 320, max: 640, step: 10 },
  side_panel: { value: 420, min: 320, max: 640, step: 10 },    // the same for a phone on its side
  panel_peek: { value: 0.55, min: 0, max: 0.8, step: 0.05 },   // on an upright phone the area moves into the part above this, so it shows over the panel
  rooms_first: { value: 2, min: 1, max: 4, step: 1 },          // rooms listed in Accounts before All rooms is tapped
});
