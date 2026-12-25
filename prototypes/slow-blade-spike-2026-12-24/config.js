// PROTOTYPE - NOT FOR PRODUCTION
// Question: Can a dagger duel be blindingly fast and still show why someone got hit?
// Date: 2026-12-24
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name>.
window.CONFIG = {
  seed: 7, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.6, min: 0, max: 1, step: 0.05 },

  // Tempo, in seconds
  windup: { value: 0.075, min: 0.04, max: 0.3, step: 0.005 },      // a strike's draw-back
  strike: { value: 0.07, min: 0.04, max: 0.2, step: 0.005 },      // draw-back to contact
  strikeGap: { value: 0.02, min: 0, max: 0.3, step: 0.005 },      // contact to the next draw-back
  reactMin: { value: 0.03, min: 0, max: 0.2, step: 0.005 },        // seeing a strike start
  reactMax: { value: 0.075, min: 0.02, max: 0.3, step: 0.005 },
  exchange: { value: 4.2, min: 1, max: 10, step: 0.1 },            // longest flurry before they part
  circleMin: { value: 0.3, min: 0.1, max: 3, step: 0.05 },        // stalking between flurries
  circleMax: { value: 0.95, min: 0.2, max: 5, step: 0.05 },

  // Shield
  shieldSpeed: { value: 1.6, min: 0.3, max: 6, step: 0.1 },        // m/s: faster than this bounces
  pressTime: { value: 0.66, min: 0.3, max: 2, step: 0.02 },        // seconds for the slow blade to sink
  balanceHit: { value: 0.13, min: 0.05, max: 0.6, step: 0.01 },    // footing lost per unanswered blow
  balanceRegen: { value: 0.16, min: 0, max: 1, step: 0.01 },       // footing regained per second

  // Openings: how long each lasts, and how likely the held fighter is to get out
  openParry: { value: 0.34, min: 0.1, max: 1, step: 0.02 },
  openStagger: { value: 0.42, min: 0.1, max: 1, step: 0.02 },
  dodgeRecover: { value: 0.34, min: 0.05, max: 1, step: 0.02 },
  dodgePunish: { value: 0.4, min: 0, max: 1, step: 0.05 },        // plus 0.15 for each recent dodge
  escape: { value: 0.46, min: 0, max: 1, step: 0.02 },
  reversal: { value: 0.3, min: 0, max: 1, step: 0.02 },            // share of escapes that turn the blade

  // Space, in metres
  farDist: { value: 2.05, min: 1.5, max: 3.5, step: 0.05 },
  fightDist: { value: 1.16, min: 0.9, max: 1.6, step: 0.02 },
  holdDist: { value: 0.86, min: 0.6, max: 1.1, step: 0.02 },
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
  // Ink: presses, feints, dodges
  inkAggro: { value: 0.68, min: 0, max: 1, step: 0.02 },
  inkParry: { value: 0.38, min: 0, max: 1, step: 0.02 },
  inkClean: { value: 0.16, min: 0, max: 1, step: 0.02 },
  inkCheck: { value: 0.2, min: 0, max: 1, step: 0.02 },
  inkTrap: { value: 0.2, min: 0, max: 1, step: 0.02 },
  inkDodge: { value: 0.11, min: 0, max: 1, step: 0.01 },
  inkFeint: { value: 0.24, min: 0, max: 1, step: 0.02 },
  inkChain: { value: 8, min: 1, max: 10, step: 1 },

  // Weight of impacts
  hitstop: { value: 0.028, min: 0, max: 0.15, step: 0.002 },       // seconds the clash hangs
  shake: { value: 1, min: 0, max: 3, step: 0.1 },
};
