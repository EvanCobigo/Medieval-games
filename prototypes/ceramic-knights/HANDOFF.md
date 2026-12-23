<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Handoff — ceramic knights sword-fight prototype

Last updated 2026-12-23. Read `README.md` first for the hypothesis and layout.

## Where things stand

- **Live page:** the "Ceramic knights" artifact on claude.ai is published from this folder
  (`site/index.html` and `site/knight.json`); live version `1798008656-0843`, from commit `ecfd404`. The fourth round below is not on it yet. The page live until 2026-12-23 (`1797381286-0f7e`)
  came from work that was never committed; it is merged here, see the next section. Before publishing,
  compare the live files with the last commit, so uncommitted work is not overwritten again.
- **Source:** `site/src/NN_*.js` (concatenated by `build_site.py` into `site/index.html`,
  with `site/knight.json` built from `site/knight.glb`). Battle mode test build:
  `battle_build.py` → `out/battle/index.html`.
- **Mesh pipeline:** Python (`parts/`, `restyle.py`, `rigkit.py`, `export_rts.py`). Needs numpy,
  scipy and pyfqmr (`pip install numpy scipy pyfqmr`).
- **Baked clips:** `site/knight.glb` holds 12 clips baked on the current mesh and motion code.
  Re-bake after any change to poses, motion or the mesh, in this order:
  `python3 export_rts.py out/knight/clips10.json && cp out/knight/knight.glb site/knight.glb && python3 build_site.py`
  (mesh first, only if `rts.py`/`parts/` changed), then
  `node bake.js out/knight/clips10.json && python3 export_rts.py out/knight/clips10.json && cp out/knight/knight.glb site/knight.glb && python3 build_site.py && python3 battle_build.py`.
  **Now:** do not run `export_rts.py`, it would bring the old mesh back (the generator of the current helm,
  bare head and shoulder stubs was never committed). Re-bake clips only, with
  `node bake.js out/knight/clips10.json && python3 set_clips.py out/knight/clips10.json --keep b_walk && python3 build_site.py && python3 battle_build.py`.
  Check the bake with an upper-arm snap scan (worst direction change per baked frame; the cuts are now 35 to 70°, b_walk under ~15°).

## Thrusts from the body (2026-12-23, fourth round)

- **Cause:** the joints fired hips first, wrists last, as in a cut. The turning trunk dragged the blade off its line
  (the point went back ~14 cm mid-drive) and the wrists flicked it back; the lunge had also stopped by the time the
  point landed.
- **Now:** arms and wrists run together with the trunk (`CHAIN.thrust.sync`, `03b_body.js`) and only hold the line; the
  lunge is still moving as the point lands (`lungeBy(..., through)`, `03_fighter.js`); deeper load over the rear leg
  and a longer step (`THRUST`, `02_moves.js`). The `thrust` clip is re-baked; the others are unchanged.
- **Measured** (18 scripted thrusts, medians): hips at contact 0.8 -> 2.2 m/s, shoulder 2.7 -> 4.0. Six 60 s fights:
  thrusts landed 48/160 -> 64/185. `impale_test.js`: 5 of 6 thrusts hit (2 before). Continuity seeds 11-14 clean,
  no foot slide. Before/after: `evidence/thrust_before_after.jpg`.

## Merge of the uncommitted live build (2026-12-23, third round)

Three-way merge from `dc6f39e`: this repo's tournament, continuity and body motion, plus the live page's limits.

| From the live page | Where | Knob |
|---|---|---|
| Shoulder range inside the arm solve; the hand target moves, no hand leaves the hilt | `01_core.js` | `SHOULDER_ROM` |
| Hip range inside the leg solve, with the guard stance to match | `01_core.js`, `03_fighter.js` | `HIP_ROM` |
| Off hand lets go and regrips | `01_core.js` `holdGrip`, `aimGrip` | `GRIP_HOLD` |
| Spin caps in the body physics | `03b_body.js` | `PHYS.dRot`, `wMax` |
| Smooth helm without a visor, bare mannequin head, arms under the pauldrons | `site/knight.glb` | - |

Changed to fit the continuity work:
- Those limits switched on and off in one frame (an arm turned up to 103 deg in a step). The smoothed arm now
  moves to the edge of its range (`smoothArms`), the re-gripping arm is capped (`capArm`), the knee follows on a
  spring (`HIP_ROM.w`) and the hip lift is eased (`HIP_ROM.liftRate`).
- The hip cone is 40 deg, not 30, with a longer stance, so the blows keep their lunge. A foot in mid-step is drawn
  in to respect it; a planted foot is not, so a planted thigh can be a few degrees over (worst seen 15).
- Replays show and hide the bare shoulders with their plates.

Checked: `show_continuity.js` seeds 11-14 and 21: no jumps, no line crossings; `level_test.js` PASS;
`threat_test.js` 10/10; planted feet slide 0.1 % (max 3 mm); arm overlap 2.9 % (4.7 before); worst upper-arm turn
20 deg per step. About 1.6 ms a step, 1.2 before the merge. Not measured on a real GPU.

## Continuity and whole-body motion (2026-12-23, second round)

| Change | Where | Knob |
|---|---|---|
| **The blade follows its plan.** The joint cap on the physics was measured from another rest pose and held the wrists up to 150 deg off; it is off there, and `Rig.clampJoints` still has the last word | `03b_body.js` | `PHYS.hardCap` |
| Cuts and thrusts are carried by hips, trunk and weight: bigger coil and drive, a smaller arm arc, hands that load by the shoulder instead of behind the back | `02_moves.js` | `CUT_BODY`, `CUTS.gw/gf`, `ARM_OUT`, `CHAIN.D1` |
| Parry, block, dodge, stagger and bind brace with the trunk | `04_actions.js` | `braceBody` |
| Hips no longer teleport when a step lands out of reach: a foot in the air stays on the end of its leg | `03_fighter.js` `build` | - |
| A dodge into the rope runs along it. It used to build up 20 m/s against the edge and fling the knight sideways; a deep body overlap is also let out over a few steps | `07_bout.js` `step`, `bodyCollide` | `BODY_COLL.slide` |
| The sword cannot be flung or spun by a contact | `03b_body.js` `capSword` | `PHYS.swW/swRoll/swV` |
| Arms never flip in one frame; the off hand eases back onto the grip | `01_core.js` `smoothArms`, `03b_body.js` | `OUT_SMOOTH`, `PHYS.gripIn` |
| The camera keeps its side of the knights through introductions, cuts, finish and replay; near the fence it swings over in one move | `11_director.js` `cross`, `wrongSide` | - |
| Replays start on the frame of the cut, never reach back past the bell, show the cracks and glow of that moment, and go to the winner in one cut | `12_show.js` | `SHOW.replay` |
| A mended winner's crest goes back on the helm (it used to stay where it fell); no bare head under the helm | `09_fx.js` `tidy` | - |
| Visiting the armour, the battle or four pairs no longer throws the draw away | `12_show.js` `leave`, `rejoin`, `resume` | - |
| Skipping the introduction lowers the sword instead of dropping the salute; bouts open from black | `12_show.js`, `13_hud.js` `dip` | - |
| Damage lowered, because true blades land about half their blows | `19_app.js` `paceDamage` | 2 to 1.25 (brisk), 1 to 0.65 |
| Battle clips baked again from the new motion; `b_walk` is the old one (the new loop cut was rougher) | `site/knight.glb` | - |

Same harnesses, before and after:

| Metric | Before | Now |
|---|---|---|
| Frames where a knight jumped, camera cuts over the line, 150 s of tournament (`show_continuity.js`) | dozens, 3 (seeds 11, 12) | 0, 0 (seeds 11 to 14) |
| Leg turns over 15 deg in one step, 25 s, seeds 7 / 8 | 179 / 185 | 53 / 43 |
| Median hand travel in a cut, 30 s, seed 7 | 1.61 m | 1.05 m |
| Share of the tip's travel in a cut that comes from legs and trunk, seed 7 | 9% | 18% |
| Arm in body, blade in body (`probe.js`, seed 7) | 5.2%, 6.5% | 4.2%, 2.2% |
| Attacks, landed in 90 s, seeds 7 / 8 | about 120, 18 | 101, 42 / 107, 46 |
| `level_test.js` scripted cases | FAIL | PASS |
| `threat_test.js` | 10 of 10 | 10 of 10 |
| Sim cost per pair per step | 1.55 ms | 1.9 ms |
| Worst turn in one frame of the baked Oberhau | 128 deg | 70 deg |

Known: the Scheitelhau and the thrust are still led by the arms (their tip travel is mostly
extension); forearms still make about 10 quick turns over 40 deg in 25 s; the knights' arms still
overlap in close quarters about as often as before; `clip_shots.js` times out in software drawing,
on the old build too. Stills: `evidence/body_motion_strips.jpg` (top row is the old Zornhau),
`evidence/continuity_replay.jpg`.

## The spectacle overhaul (2026-12-23)

Direction chosen: something to watch, set in a kiln-yard at dusk. Combat rules, AI and motion code
were not retuned.

| Change | Where | Knob |
|---|---|---|
| Eight-knight knockout, first to two rounds: versus, result and champion cards, the draw, backing a knight | `12_show.js`, `13_hud.js`, `00_roster.js` | `SHOW` |
| Gold seams: shards fly home and the armour is mended in gold; the gold is kept between bouts, and a winner is made whole on the result card | `07_bout.js` `goldFor`, `mendOne`; `09_fx.js` `recall`; `08_scene.js` shader | `RESET_T`, `SHOW.whole` |
| Eight glazes, patterns and crests; cloth capes | `00_roster.js`, `08_scene.js` | `HOUSES`, `PATTERNS` |
| Slow motion on big moments, and a replay of the deciding blow (both can be switched off) | `12_show.js`, `11_director.js` | `SHOW`, `S.cinema`, `S.replays` |
| The yard: sky, kilns, flames, embers, stands and a crowd that reacts to the fight | `17_yard.js` | `YARD`, `world.hype` |
| Bloom, grade, and a drop in resolution when frames run over 24 ms | `18_post.js` | `Post.adapt` |
| Generated music, crowd, fanfare and mending sounds | `10_sound.js` `Band` | `out.gain`, `musicBus.gain` |
| Full-screen layout, title, settings drawer, phone layout | `shell.html`, `13_hud.js` | - |

`side` (which end of the yard) is now separate from `house` (which knight) on a Fighter; the
harnesses that say "Aurel / Vesper" mean the sides.

Checked against the build before it, same harnesses (one run each, so expect the usual spread):

| Metric | Before | Now |
|---|---|---|
| Sim cost per pair per step (`sim_r2.js`, seeds 7 / 8) | 1.73 / 1.65 ms | 1.55 / 1.58 ms |
| Attacks, landed in 180 s | 247, 39 / 229, 38 | 241, 38 / 245, 34 |
| Falls in 180 s | 5 / 1 | 3 / 3 |
| Arm in body, blade in body (`probe.js 40 7`) | 5.8%, 5.7% | 5.2%, 6.5% |
| Planted-foot slide over 3 mm (`foot_probe.js 30`) | 1.9% | 1.0% |
| Capsule overlap between knights over 1 cm (`body_body.js 30 7 1`) | 6.3% | 3.7% |
| `threat_test.js` | 10 of 10 | 10 of 10 |
| `level_test.js` scripted cases | FAIL | FAIL (same case) |
| Duel view, draw calls and triangles | 95, 6 k | 97, 49 k |

A seeded tournament was also played from first card to champion (11 to 13 minutes without replays)
and into the next draw. Frame rate has **not** been measured on a real GPU: headless Chromium draws
in software here. Screenshots: `evidence/yard_before.jpg`, `yard_after.jpg`, `yard_champion.jpg`, `yard_phone.jpg`.

Known issues from this round:

- `level_test.js` fails its first scripted case (`scheitel@head vs block@head` is neither blocked nor
  landed). It failed the same way before the overhaul, although the table below says PASS.
- Four pairs draw about 420 calls a frame; watch this one first on weak machines.
- Battle mode still uses the two original houses on open ground, not the yard.

## What changed in the round before (2026-12-15)

| Change | Where | Knob |
|---|---|---|
| **Cut:** half-sword guard and thrust, the 9-pair option, the top-left flag, the battle score pill, the `Yield` move (0% of fights) | `02_moves.js`, `04_actions.js`, `05_combat.js`, `shell.html`, `19_app.js`, `16_crowd.js` | — |
| Guards are now three, distinct from the RTS camera: tag (high), pflug (middle), alber (low), hilt ≥11 cm in front of the chest | `02_moves.js` `GUARDS` | — |
| Swing-trail ribbon replaced by a thin white streak at the point, fading over 0.1 s | `09_fx.js` | — |
| Swords bounce off the opponent's armour instead of sliding through (blade-vs-body contact; a live blow may cross the plate by 7 cm so the hit test can land it) | `05b_contact.js` `bodyContact`, `04_actions.js` `onBodyHit` | `BODY_CONTACT` (`live`) |
| **Body-body collision:** 11 capsules per knight (pelvis, chest, helm, upper/fore arms, thighs, shins) fitted every step; trunk, head and legs slide the two knights apart rigidly; a knight cannot pass or flip through the other (remembered side); arms are turned out of the opponent's body | `07_bout.js` `bodyCollide`, `03_fighter.js` `shiftWorld` | `BODY_COLL`, `BODY_CAPS`, plus the soft `BODY_SEP` |
| **Joint maximum range:** one table of hard anatomical limits, enforced on the final pose after IK and smoothing (spine, neck, shoulder swing, elbow bend 0–150° and wrong-side bend, knee bend); the physics body's cone limits no longer widen past the hard maximum | `01_core.js` `JOINT_LIMITS`, `Rig.clampJoints`; `03b_body.js` `hardLim` | `JOINT_LIMITS` (`rate`, `planeRate`), `PHYS.hardCap` |
| Upper arm never turns faster than 30° per 60 Hz frame (a solve that flips is spread over frames; teleports pass) | `01_core.js` `capArmRate` | `JOINT_LIMITS.rate` |
| Arm flips while moving and dodging: forearm twist kept continuous, elbow-side hysteresis, smoother snaps only on real teleports | `01_core.js` `commitArm`, `ikArm`, `smoothArms` | `TWIST_KEEP`, `POLE_KEEP`, `OUT_SMOOTH.maxLag` |
| AI reacts to any blade threatening it, including from the next tile; faster tempo (Thrust, Dodge, cut timings) | `06_ai.js` `perceive`, `nearby`; `16_crowd.js` | `AI_TUNE`, `BATTLE` |
| **Strike levels:** every blow is head, body or thigh; the defender guesses a level; a wrong guess is beaten; a body-level block costs 2× stamina, head/thigh cost 1×; the AI guards its weakest armour | `04_actions.js` `BLOCK_LEVEL`, `05_combat.js`, `06_ai.js` `guessLevel` | `BLOCK_LEVEL[*].staminaMul` |
| Zornhau one-handed (left hand lets go and hangs by the hip, regrips in recovery); lower path; elbows kept down (`ARM_TUNE.flare`) | `02_moves.js` `CUTS.zorn`, `ONE_HAND`; `04_actions.js` `Cut.freeLeft` | `windK`, `windRamp`, `ONE_HAND`, `ARM_TUNE.flare` |
| Oberhau wind-up 1.35× longer before the blade accelerates; path kept off the helmet | `02_moves.js` `CUTS.ober` | `windK` |
| Helmet 10% narrower and shallower | `rts.py` | `HELM_W`, `HELM_Z` |
| Raised-arm pauldron flip fixed (it turned its white underside up and "teleported"); each pauldron follows its own upper arm through a mid-reference swing | `01_core.js` `swingFollow`, `PAUL_MID`; `15_battle.js` | `PAUL_MID` |
| Knee bend aimed at 20° (stance geometry keeps it ~35°; left as is for now) | `01_core.js` `FOOT_GRIP`, `03_fighter.js` | `FOOT_GRIP.kneeBend` |
| No sliding feet: friction clamp before the hip spring, acceleration-capped hips | `03_fighter.js` | `FOOT_GRIP.hipAcc` |
| Battle: per-unit timing ±10%, facing ±14°, staggered march; ground tinted darker while battle is shown | `16_crowd.js` | `BATTLE.ground` |
| **Walk clip fixed:** a recovery step aimed at the walk goal itself (40 m away in the bake), so the feet and hips jumped to it; steps now look only as far as the knight walks in one step. Bake lifts roam and collision for this clip | `03_fighter.js` `forceStep`, `bake.js` | — |

Measured (60 s probes, seeds 7 / 8, 1 pair unless noted; runs are not deterministic, expect ±3–5
points). "Before" is commit 4d52770.

| Metric | Before | Now |
|---|---|---|
| Arm in body (`probe.js` ALL arms) | 11.6 / 13.2% | 6.6 / 6.8% |
| Blade in own body (`probe.js` ALL blade) | 8.1 / 9.3% | 9.2 / 5.9% |
| Sword inside the opponent >1 cm (`blade_body.js`) | ~7% (worst 17.7 cm) | 0.41 / 0.31% (worst 13 cm) |
| Trunk~trunk and leg~leg between knights >1 cm (`body_body.js`, 1 and 4 pairs) | 0.2–0.9%, worst 26 cm | 0%, worst 0 cm |
| Arm~opponent trunk >1 cm (`body_body.js`) | 2.1–4.2% | 1.4–1.9%, worst 15–18 cm |
| Torso/helm overlap >1 cm (`body_gap.js`) | 1.43 / 0.02%, worst 20.7 cm | 0.00 / 0.43%, worst 4.5 cm |
| Wrong-side elbow bend (`joint_probe.js`, L/R) | 19 / 10% (worst 160°) | 6 / 5% |
| Elbow over 150°, spine twist past limit | 0.4–3% | 0% |
| Upper-arm turn per 1/90 s step | worst 132–171°, 1.9–3% of steps >20° | worst 20°, 0% |
| Upper-arm snaps (`flip_probe.js`, moving) | ~1% | 0.21 / 0.18% |
| Baked clips, worst upper-arm change per frame | zorn/ober 110–116° | zorn/ober 60°, b_walk 10° |
| Any armour piece >1 cm in another (`armour_clip.js`) | 40.3 / 39.5% | 37.6 / 30.6% |
| Planted-foot slide >3 mm/frame (`foot_probe.js`) | 1.3% (max 138 mm) | 0.6% (max 22 mm) |
| Guard hilt clearance in front of chest (`guard_probe.js`) | — | 11–29 cm, depth 0 |
| Attacks per 120 s, 1 pair / 4 pairs (`sim_r2.js`) | 101 / 372 | 167 / 628 |
| Blocks + parries, 1 pair / 4 pairs | 4 / 25 | 11 / 45 |
| Hit rate (attacks landed), 1 pair / 4 pairs | 37% / 33% | 19% / 20% |
| `level_test.js` scripted cases / `threat_test.js` | — | PASS / 10 of 10 answered |

Screenshots: `evidence/rts_before.png`, `evidence/rts_after.png` (RTS view: the three guards, a
held block, wind-up and strike of each cut), `evidence/pauldron_raised_before_after.png`.

## Known issues, ranked

1. **Unterhau unchanged:** a slower backward swing roughly doubled arm-in-body overlap at the
   strike in every variant tried (the step starts with the chain, so it moves with the wind-up
   length), so it was reverted. Try decoupling the step from `prog.start` first.
2. **Oberhau still touches the helmet** at the strike (arms 9–12 cm inside the helmet sphere in
   `cut_probe.js`), even with the smaller helmet: the contact pass keeps the arms a fixed margin
   from whatever helmet it measures.
3. **Idle hand jerk is 13–16%** (target <3%). The faster AI leaves few true idle frames, so the
   "idle" bucket is mostly transitions; the target was not met.
4. **Wrist, forearm twist, shoulder twist and hip limits are measured, not enforced.** Clamping
   them turned the held sword off its line; they need the arm IK's swivel and grip choice.
   Wrong-side elbow bend is corrected by a rate-limited upper-arm twist (`planeRate`), so 5–6%
   of frames still exceed it while the correction catches up.
5. **Arm through the opponent's body** stays 15–18 cm worst: the arm push is capped
   (`BODY_COLL.armCap`) and fast strikes outrun it. Arm~arm between knights is not resolved, by
   design (binds and crossed swords touch). Neighbouring pairs in 4-pair mode are not checked
   (the roam radius keeps them ≥1.4 m apart).
6. **Hit rate fell to ~20%** (from ~35%): more attacks, more blocks and parries, the level-guess
   rule and the body collision all contribute. AI stamina cost was lowered (`AI_TUNE.costMul`
   0.6) to keep the faster tempo going; rebalance if fights feel too long.
7. **Knee bend is ~35°**, not the 15–25° asked for: the 0.41 m leg cannot reach the 0.46 m stance
   any straighter. Left as is on purpose; narrowing the stance is the likely fix.
8. **Walk gait still stalls and catches up** (hips ~0.3 m in one frame at times) when a far goal
   is used; the baked b_walk loop is clean.
9. **Banner behind the score box** in the 4-pair overhead view: left as is on purpose.
10. **Cross-tile blades are not physical:** a knight reacts to a neighbouring tile's blade but
    the blades cannot clash or wound across tiles.
11. **The sim is not deterministic** (`?seed=` is not read; some randomness is unseeded). Average
    seeds 7 and 8 at least when comparing.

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

```bash
node show_continuity.js 11
```

- `probe.js`: arm and blade overlap, jerk.
- `foot_probe.js`: planted-foot slide and leg reach.
- `guard_probe.js`: per-guard arm depth and jerk while holding.
- `armour_clip.js`: mesh-accurate armour-vs-armour overlap.
- `sim_r2.js`: hit rates, falls, page errors (the last argument is the number of pairs: 1 or 4).
- Screenshots: `node clip_shots.js out/shots 360` (every guard and technique phase).
- `blade_body.js`, `body_body.js`, `body_gap.js`: sword in opponent, capsule overlap between knights (`OFF=1` for the build without the hard pass), torso/helm overlap.
- `joint_probe.js <secs> <seed> <pairs>`: % of frames past each joint limit (`OFF=1` without limits) and the upper-arm turn rate.
- `flip_probe.js`: bone snaps while moving and dodging. `cut_probe.js`: per-cut overlap, jerk and helmet clearance by phase.
- `level_test.js`: strike levels and block guessing (scripted cases PASS/FAIL). `threat_test.js`: the AI answers nearby blades.
- Regression pair: `./regress.sh <tag>`, then `python3 regress_cmp.py <tagA> <tagB>`.

All harnesses expect three.js 0.147 unpacked at `../knight/vendor/package` (Playwright routes
the CDN URL there).
