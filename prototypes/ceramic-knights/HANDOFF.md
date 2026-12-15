<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Handoff — ceramic knights sword-fight prototype

Last updated 2026-12-15. Read `README.md` first for the hypothesis and layout.

## Where things stand

- **Live page:** the "Ceramic knights" artifact on claude.ai. Its version `1797292053-85af`
  is the hard-armour-collision build. **This folder is newer than the artifact:** foot
  friction, forward guards, output smoothing, knee bend and the mesh fixes are here but not published.
- **Source:** `site/src/NN_*.js` (concatenated by `build_site.py` into `site/index.html`,
  with `site/knight.json` built from `site/knight.glb`). Battle mode test build:
  `battle_build.py` → `out/battle/index.html`.
- **Mesh pipeline:** Python (`parts/`, `restyle.py`, `rigkit.py`, `export_rts.py`). Needs numpy,
  scipy and pyfqmr (the working copy used a vendored `pylib/`, not committed:
  `PYTHONPATH=<pylib>:. python3 export_rts.py <clips.json>`).
- **Baked clips:** `site/knight.glb` holds 12 clips baked on the current mesh and motion code
  (`clips9`). Re-bake after any change to poses or motion: `node bake.js out/knight/clips10.json`,
  then `export_rts.py out/knight/clips10.json`, `build_site.py`, `battle_build.py`.

## What changed in this session (not yet published)

| Change | Where | Knob |
|---|---|---|
| Ground friction: hips clamped to planted legs' reach; a near-straight leg forces a quick recovery step; a hard shove slips the foot instead of stretching the leg | `03_fighter.js` (`legReach`, `legStretch`, `updateFeet`, `build`) | `FOOT_GRIP` in `01_core.js` |
| Pelvis tilt limit (hips rolled ~50° lifted a hip out of reach) | `03b_body.js` `out()` | `PHYS.pelTilt` |
| Physics arm-to-torso contacts on | `03b_body.js` | `PHYS.armCont = 1` |
| Guard grips 8–14 cm further forward (off hand was on the breastplate); block pose centre forward | `02_moves.js` `GUARDS`, `parryPose` | — |
| Output smoother: critically damped spring on arm bone rotations after the contact pass | `01_core.js` `Rig.smoothArms` | `OUT_SMOOTH` |
| The other arm's pauldron is a contact obstacle | `01_core.js` `armWorst` | `HARD.paul` |
| Standing knee bend | `03_fighter.js` `build` | `FOOT_GRIP.kneeBend` |
| Right pauldron cap was built over the left shoulder (sign bug); both caps narrowed on the neck side; helmet rim raised and narrowed | `rts.py` `pauldron()`, helmet rings | — |
| Torso ~9% narrower, 5% shallower (plates and padded skirt); sim torso volume follows (baked into the GLB extras) | `rts.py` | `TORSO_W`, `TORSO_Z` |
| Helmet plume removed (no `plume` socket is exported, so no feathers are added) | `rts.py` | `PLUME = False` |

Measured (60 s probes, seeds 7–8; runs are not deterministic, expect ±3–5 points):

| Metric | Published | Now |
|---|---|---|
| Planted-foot slide >3 mm/frame | 14% | 0.6–1.3% |
| Leg IK miss, worst | 50 cm | ~3.5 cm |
| Hand jerk (left) | ~30% | ~18% |
| Elbow jerk | ~22% | ~11% |
| Tip jerk (includes fast strikes) | ~46% | ~43% |
| Arm-in-body overlap | ~5–6% | ~7% |
| Hit rate (attacks landed) | 24% | 29–31% |
| Any armour piece >1 cm inside another (`armour_clip.js`) | 96.5% | 34% |
| Right pauldron inside helmet | 42% | 0.6% |
| Pauldron inside pauldron | 3–13% | 0% |

## Known issues, ranked (from the QA subagents and probes)

1. **RTS readability:** helmet and pauldrons hide the arms and hilt from above, so guards look
   alike (checked before the pauldron fix; look again). Contrast the gauntlets or hilt.
1a. **Forearm plates still cross** (`vambrace_l~vambrace_r` ~17% of frames): the two hands on one
   grip bring the cuffs together. The contact pass trims the cuff by each hand on purpose.
2. **Recovery poses read badly:** zorn recovery flings both arms up; ober recovery ducks the head
   into the chest. Limit spine twist and head pitch in recovery.
3. **Knights overlap at close range** (helms or torsos in mittel recovery). Roots keep 0.70 m
   (`07_bout.js` ~194); limbs are not checked between fighters.
4. **Act-transition pops:** cut wind starts and recover→idle handoffs jump in one frame
   (`04_actions.js` ~126, ~153, ~218, ~230). The output smoother hides most of it; blending the
   drive rate across the boundary would fix the cause.
5. **Battle mode reads as noise:** identical poses and facing, white units on pale ground.
   Randomise clip phase per unit, darken the ground or outline units.
6. **Half-sword guard:** the right upper arm sits ~8 cm into the body near the shoulder (the
   contact pass clears it every frame).
7. **The sim is not deterministic:** `?seed=` is not read and some randomness is unseeded
   (`19_app.js` ~262). Average several runs when comparing.
8. **Swing-trail ribbon** looks like a rendering glitch in stills.

## How to check a change

```bash
python3 build_site.py
```

```bash
node probe.js 60 7
```

```bash
node foot_probe.js 40
```

```bash
node guard_probe.js
```

```bash
node armour_clip.js 60 7
```

```bash
QUIET=1 PACE=brisk node sim_r2.js 120 7 1
```

- `probe.js`: arm and blade overlap, jerk.
- `foot_probe.js`: planted-foot slide and leg reach.
- `guard_probe.js`: per-guard arm depth and jerk while holding.
- `armour_clip.js`: mesh-accurate armour-vs-armour overlap.
- `sim_r2.js`: hit rates, falls, page errors (the last argument is the number of pairs: 1, 4 or 9).
- Screenshots: `node clip_shots.js out/shots 360` (every guard and technique phase).
- Regression pair: `./regress.sh <tag>`, then `python3 regress_cmp.py <tagA> <tagB>`.

All harnesses expect three.js 0.147 unpacked at `../knight/vendor/package` (Playwright routes
the CDN URL there).
