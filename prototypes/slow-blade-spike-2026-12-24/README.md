<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Slow Blade: a knife-fight spike

**Question:** can a dagger duel be blindingly fast and still show why someone got hit?
**Status:** built, waiting for a person's verdict.

Two AI fighters, Bone and Ink, duel with daggers through energy shields. The tip's speed is
measured every step: above `shieldSpeed` in `config.js` it bounces, below it the blade passes.
Openings for the slow thrust come from a clean parry, a caught wrist, a dodge that was read, a
won bind, a feint, or too many unanswered blows. Three clean hits take a round; best of three.

## Run it

Open `index.html` in a browser. It needs no server and no network.

| Key | Does |
|---|---|
| Space | pause |
| S | speed: full, half, slow |
| C | camera: side, close, high (drag to orbit, wheel to zoom) |
| R | new duel |
| M | sound |

`?seed=N` in the address replays the same duel.

## Files

- `config.js`: every tuning value
- `sim.js`: the bodies (springs, two-bone IK, planted feet) and the exchange logic; draws nothing
- `view.js`: the fighters, hall, shields, trails, shards and camera
- `index.html`: loop, sound, screens

## Not in this spike

Playing a fighter yourself, the ladder of rivals, two players on one keyboard.
