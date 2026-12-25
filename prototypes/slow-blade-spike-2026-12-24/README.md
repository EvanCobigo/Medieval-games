<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Slow Blade: a knife-fight spike

**Question:** can a dagger duel be blindingly fast and still show why someone got hit?
**Status:** in progress. Second version, rebuilt for realism; motion and picture are still being refined.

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
| Q | picture: auto, high, medium, low |
| H | hide or show the writing |
| M | sound |

`?seed=N` in the address replays the same duel.

## Files

- `config.js`: every tuning value
- `duel.js`: the rules and the choreography: who attacks, what answers it, when an opening comes
- `motion.js`, `body.js`, `rig.js`: the planned moves become hand and foot paths, then a whole body
- `fighters.js`, `cloth.js`, `fx.js`, `hall.js`: the fighters, their loose cloth, sparks and shields, the hall
- `render.js`, `camera.js`, `lights.js`: the picture
- `main.js`, `index.html`, `sound.js`, `assets.js`: loop, screens, sound, loading
- `assets/`: packed art, sources in `assets/provenance.yaml`
- `pipeline/`: the scripts that made the art. They hold paths of the machine they ran on.

## Where the motion comes from

Rhythm, distance and speed were measured from official clips of the Dune films and the Star Wars
prequels and from free motion capture of karate. No choreography, character or scene is copied.

## Not in this spike

Playing a fighter yourself, the ladder of rivals, two players on one keyboard.
