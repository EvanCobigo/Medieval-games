// PROTOTYPE - NOT FOR PRODUCTION
// The lamps of the hall, shared by the baked light (pipeline/hall_*.py) and the live light (render.js).
// Units are three.js units: intensity in candela for the spot, decay 2. Positions in metres.
'use strict';
window.SB = window.SB || {};
SB.LIGHTS = {
  // the shaft through the oculus: live in the game (it casts the fighters' shadows), only its bounce is baked
  key: { pos: [2.4, 10.5, -3.6], target: [0, 0, 0], angle: 0.36, penumbra: 0.35, color: [1, 0.975, 0.94], candela: 1500 },
  // tall slit windows round the wall: baked in full
  windows: { count: 9, radius: 15.5, y: 5.4, w: 0.34, h: 6.5, start: 0.1, color: [0.70, 0.80, 1.0], radiance: 7 },
  oculus: { radius: 1.35, y: 12.2 },
  floorRadius: 7.2, // the fight stays inside about 3.6 m; tiers with the witnesses start at 7.4
};
