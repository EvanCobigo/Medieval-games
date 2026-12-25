// PROTOTYPE - NOT FOR PRODUCTION
// Question: Can a dagger duel be blindingly fast and still show why someone got hit?
// Date: 2026-12-24
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name>.
window.CONFIG = {
  seed: 7, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.6, min: 0, max: 1, step: 0.05 },

  // Tempo
  tempo: { value: 1, min: 0.6, max: 1.6, step: 0.05 }, // 1 is about 4.4 contacts a second inside a phrase
  circleMin: { value: 0.3, min: 0.1, max: 3, step: 0.05 },        // stalking between flurries
  circleMax: { value: 0.95, min: 0.2, max: 5, step: 0.05 },

  // Shield
  slowTime: { value: 0.35, min: 0.15, max: 1, step: 0.05 }, // speed of time while the slow blade sinks in
  shieldSpeed: { value: 1.6, min: 0.3, max: 6, step: 0.1 },        // m/s: faster than this bounces
  pressTime: { value: 0.66, min: 0.3, max: 2, step: 0.02 },        // seconds for the slow blade to sink
  balanceHit: { value: 0.13, min: 0.05, max: 0.6, step: 0.01 },    // footing lost per unanswered blow
  balanceRegen: { value: 0.16, min: 0, max: 1, step: 0.01 },       // footing regained per second

  // How likely the held fighter is to get out
  dodgePunish: { value: 0.4, min: 0, max: 1, step: 0.05 },        // plus 0.15 for each recent dodge
  escape: { value: 0.46, min: 0, max: 1, step: 0.02 },
  reversal: { value: 0.3, min: 0, max: 1, step: 0.02 },            // share of escapes that turn the blade

  // Space, in metres
  ring: { value: 3.4, min: 2.5, max: 4, step: 0.1 }, // how far from the middle the fight may drift
  farDist: { value: 2.05, min: 1.5, max: 3.5, step: 0.05 },
  rushSpeed: { value: 4.4, min: 1, max: 8, step: 0.1 },            // m/s

  hitsToWin: { value: 3, min: 1, max: 5, step: 1 },
  roundsToWin: { value: 2, min: 1, max: 5, step: 1 },
  autoNext: { value: 10, min: 3, max: 60, step: 1 },               // seconds on the result before a new duel

  // Bone: waits, reads, parries
  boneAggro: { value: 0.42, min: 0, max: 1, step: 0.02 },
  boneParry: { value: 0.44, min: 0, max: 1, step: 0.02 },
  boneClean: { value: 0.15, min: 0, max: 1, step: 0.02 },          // share of parries that open the other
  boneCheck: { value: 0.22, min: 0, max: 1, step: 0.02 },
  boneTrap: { value: 0.18, min: 0, max: 1, step: 0.02 },           // share of hand checks that hold on
  boneDodge: { value: 0.06, min: 0, max: 1, step: 0.01 },
  boneFeint: { value: 0.1, min: 0, max: 1, step: 0.02 },
  boneChain: { value: 6, min: 1, max: 10, step: 1 },
  boneCounter: { value: 0.5, min: 0, max: 1, step: 0.02 },
  boneLearn: { value: 0.5, min: 0, max: 1, step: 0.02 },          // how fast a repeated trick stops working
  // Ink: presses, feints, dodges
  inkAggro: { value: 0.68, min: 0, max: 1, step: 0.02 },
  inkParry: { value: 0.38, min: 0, max: 1, step: 0.02 },
  inkClean: { value: 0.16, min: 0, max: 1, step: 0.02 },
  inkCheck: { value: 0.2, min: 0, max: 1, step: 0.02 },
  inkTrap: { value: 0.2, min: 0, max: 1, step: 0.02 },
  inkDodge: { value: 0.11, min: 0, max: 1, step: 0.01 },
  inkFeint: { value: 0.24, min: 0, max: 1, step: 0.02 },
  inkChain: { value: 8, min: 1, max: 10, step: 1 },

  inkCounter: { value: 0.34, min: 0, max: 1, step: 0.02 },
  inkLearn: { value: 0.32, min: 0, max: 1, step: 0.02 },

  // The body
  bodyLead: { value: 1, min: 0, max: 1, step: 0.05 }, // how far the hips run ahead of the hand
  shock: { value: 1, min: 0, max: 2.5, step: 0.05 }, // how much a block shakes the body
  breath: { value: 1, min: 0, max: 2.5, step: 0.05 },
  sway: { value: 1, min: 0, max: 2.5, step: 0.05 },

  // Camera and picture
  handheld: { value: 1, min: 0, max: 3, step: 0.1 },
  exposure: { value: 0.7, min: 0.2, max: 2, step: 0.05 },
  contrast: { value: 1.42, min: 1, max: 2, step: 0.02 },
  rimLight: { value: 15, min: 0, max: 60, step: 1 },
  fillLight: { value: 0.03, min: 0, max: 0.3, step: 0.005 },
  ambient: { value: 0.5, min: 0, max: 2, step: 0.05 },
  dust: { value: 0.009, min: 0, max: 0.05, step: 0.001 }, // haze in the shaft of light
  lampSize: { value: 0.34, min: 0.05, max: 1, step: 0.02 }, // softness of far shadows
  aoRadius: { value: 0.42, min: 0.1, max: 1, step: 0.02 },
  aoStrength: { value: 1, min: 0, max: 2, step: 0.05 },
  focusBlur: { value: 34, min: 0, max: 80, step: 1 },
  shutter: { value: 180, min: 0, max: 360, step: 10 }, // motion blur, in degrees
  bloom: { value: 0.05, min: 0, max: 0.3, step: 0.005 },
  grain: { value: 0.13, min: 0, max: 0.5, step: 0.01 },
  vignette: { value: 0.42, min: 0, max: 1, step: 0.02 },
  colour: { value: 0.42, min: 0, max: 1, step: 0.02 }, // 0 is black and white
  shake: { value: 1, min: 0, max: 3, step: 0.1 },
};
