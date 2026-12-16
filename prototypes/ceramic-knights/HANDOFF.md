<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Handoff — ceramic knights sword-fight prototype

Last updated 2026-12-16. Read `README.md` first for the hypothesis and layout.

## Where things stand

- **Live page:** the "Ceramic knights" artifact on claude.ai, version `1797381286-0f7e`
  (2026-12-16): the merge of the mannequin body and head (third round) with the joint ranges and
  regrip (second round, PR #2), built from this folder's `site/`. The version before it
  (`1797362796-e4fe`) was commit dc6f39e's build.
- **Merged build (2026-12-16), probes, seed 7 unless noted:** no page errors in any probe. Arm in body
  1.6%, blade in own body 3.5% (`probe.js 60 7`); 170 attacks, 26 landed, 2 falls (`sim_r2.js 120 7 1`);
  shoulder past range back ≤0.08%, hip 0% (`rom_probe.js`); blade turn >60°/step 0.000%, off hand
  off its slot p50/p95 6.4 / 26.9 cm, grip order crossed 5.8% (`grip_probe.js`); planted-foot slide
  4.5%, leg IK misses 7.0% (`foot_probe.js 40`); mannequin fit unchanged (`body_fit.py`, the baked
  clips are the same). **Armour piece >1 cm in another rose to 67.0 / 69.0% (seeds 7 / 8)**, from
  ~38%. PR #2's own build reads 68.5 / 68.7%, so it comes from the joint-range solver, not the merge
  or the mannequin: mostly the left rerebrace grazing the breastplate (52.5% of frames >1 cm, only
  1.1% >3 cm) and the two vambraces crossing (31.9%, 18.9% >3 cm). The baked clips are still not
  re-baked with the new ranges (second round, issue 5).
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
  Check the bake with an upper-arm snap scan (worst direction change per baked frame; every clip
  should be under ~60°, b_walk under ~15°).
- **Mesh-only change, no re-bake:** `out/` is not in git. When the bones do not change, pull the
  baked clips back out of the shipped GLB and re-export the mesh with them:
  `python3 extract_clips.py site/knight.glb out/knight/clips10.json && python3 export_rts.py out/knight/clips10.json && cp out/knight/knight.glb site/knight.glb && python3 build_site.py && python3 battle_build.py`
  (an unchanged mesh round-trips byte-identical).

## Mannequin body and head (third round, 2026-12-15)

| Change | Where | Knob |
|---|---|---|
| **Body under the armour:** a bisque (matte unglazed ceramic) artist's mannequin: egg head, neck, chest, waist, hips, upper arms, forearms, thighs, and ball joints at shoulders, elbows, hips and knees. Rigid per bone, so a bent joint never opens a gap or stretches a face; only the neck blends into the head, so it rides with the helm just under its rim. Every segment sits inside the plate over it (clearance at rest: head 4 mm in the helm, chest 24 mm, upper arm 11 mm, forearm 12 mm, thigh 6 mm, hips/waist 26 mm in the skirt) | `rts.py` `mannequin_parts` | `HEAD_EGG`, `NECK_R`, `NECK_Y`, `NECK_HEAD_W`, `CHEST`, `WAIST`, `HIPS`, `UA_ROWS`, `FA_ROWS`, `TH_ROWS`, `BALL` |
| **Head is a mannequin head:** the bucket helm (the "space helmet") is gone. The helm is now the same egg as the bare head grown by 10 mm, a snug glazed shell with a gilt rim under the chin; no visor slit, crest or house-colour crown. When it shatters, the bare bisque head shows (the padded hood is now used only by a model without a mannequin). Helm 98 → 192 tris, 3.08 → 1.38 kg | `rts.py` `helmet`, `helm_rows`; `09_fx.js` `makeHood` | `HELM_GAP` |
| Shoulder: the ball sits on the joint pivot, which the pauldron also turns about, so the cop and lame never cut it. The arm between it and the rerebrace is its own node, **shown only once that pauldron shatters**: the cop follows 30% of the arm's swing and any arm there showed through it (also when skinned like the lame, also as a 14 mm dowel) | `rts.py` `arm_roots`, `SHOULDER_OUT`, `UA_ROOT`; `19_app.js` `reveal`; `05_combat.js` `reset`; `09_fx.js` `shatter` | — |
| Three underlayer nodes now: `underlayer` (skirt, boots, sabatons, fists and the mannequin's open parts: neck, elbows, thighs, knees), `underlayer_mannequin` (`covered`: the parts always inside a plate or the skirt) and `underlayer_armroot_l/r` (`shown_without`). The battle crowd, whose units keep their armour, skips the covered and arm-root nodes | `rts.py` `extra_underlayers`; `rigkit.py` `extra_underlayers` hook; `15_battle.js` | `COVERED` |
| Page: the underlayer's `bisque` material is the house bisque; body measurement (`measureBody`) skips the mannequin and reads the node named `underlayer` (it took the last underlayer node, which would have dropped the skirt and fist measurements) | `19_app.js`, `14_armor.js`, `15_battle.js`, `01_core.js` | — |
| Head hurt sphere moved onto the egg helm: centre 0.105 m above the head joint, radius 0.118 (was 0.055 / 0.125 on the bucket) | `05_combat.js` `HURT` | — |
| Inspector: hiding a pauldron shows the arm root under it | `14_armor.js` `apply` | — |

Fit check (`body_fit.py`, every frame of the 12 baked clips, 572 frames): body showing through a
plate's side wall (crossings hidden inside another cover are not counted; crossing a plate's open end,
like the neck out of the helm rim, is not a fault). Rest and 10 clips: **0 frames**. zornhau 6 of 53,
oberhau 9 of 51: the arm swings into the knight's own chest and neck there (elbow ball and arm root
into the breast/backplate, the neck through the right vambrace), and in every one of those frames
the rerebraces and vambraces already pass through the breastplate or helm (known issues 2 and 5).

Measured, before (commit dc6f39e) → now (seed 7, runs are not deterministic):

| Metric | Before | Now |
|---|---|---|
| Triangles per knight (duel / battle unit) | 866 / 866 | 2128 / 1312 |
| Battle, 200 units: tris a frame, CPU ms a frame, draw calls (`battle_test.js perf`) | 175k, 0.47, 6 | 264k, 0.45, 6 |
| Arm in body (`probe.js` ALL arms) / blade (`ALL blade`) | 6.6% / 7.0% | 3.7% / 6.7% |
| Any armour piece >1 cm in another (`armour_clip.js 60 7`) | 33.6% | 38.1% (handoff range 30–38%) |
| Attacks, landed, page errors (`sim_r2.js 120 7 1`) | 157, 23, none | 157, 32, none |

Screenshots: `evidence/body_before_after.png` (rest from four sides, the head close with and
without the helm, the armour see-through, armour off, the mannequin alone, and three clip poses;
old and new GLB), `evidence/body_shatter_live.png` (the live page: whole, then helm, right pauldron
and breastplate shattered, from two sides). Re-render: `node body_shots.js <out.png> <label> <glb> [<label> <glb>]`.

## Joint ranges and the grip (second round, 2026-12-15)

Four changes, made and measured one at a time. Not yet on the live page, and `site/knight.glb`
is **not re-baked** (the baked RTS clips still carry the old ranges).

| Change | Where | Knob |
|---|---|---|
| **1. Shoulder range:** the humerus goes at most 30° behind the shoulder's frontal plane straight back and 45° out to the side (an ellipse between). Enforced inside the arm solve: the elbow swivels to the in-range edge (`romSwivel`), and only if no swivel fits does the whole arm (on two hands, the whole grip) move to the boundary (`romShift`, then `keepReach`). The contact pass's turns and the arm smoothing are held to the same range (`romTurn`) | `01_core.js` `SHOULDER_ROM`, `shoulderEx`, `armLimEx`, `ikArm`, `romSwivel`, `romShift`, `romTurn` | `SHOULDER_ROM` (`back`, `backOut`, `contact`, `clear`) |
| **2. No arm clamps after the fact:** the old post-solve arm clamps (shoulder cone, elbow bend, upper-arm rate) moved into the solve as constraints: the shoulder cone and the 30°-per-frame turn cap are limits of the swivel search; the elbow's 150° bend is a minimum reach (`elbowMinReach`) and a bounded forearm turn in the contact pass (`bendTurn`). `clampJoints` keeps only the spine, neck, knee and elbow-plane fixes | `01_core.js` `JOINT_LIMITS.armPost`, `postFix`, `armRateBegin`, `bendTurn` | `JOINT_LIMITS.armPost` (1 = the old clamps, for comparison) |
| **3. Hip range:** the thigh stays within a 30° cone of its rest line in every direction. The knee swivels first (±50°); if that is not enough the leg turns about the hip; the pelvis is planned no lower than the legs can stand within the cone, and rises a little in the rig if it must. To make that standable the stance is narrower (lead 0.12, rear 0.14 m) and the hip tilt is capped at 0.1 rad. Kneeling and airborne feet (defeat, falls) are exempt | `01_core.js` `HIP_ROM`, `hipEx`, `hipRange`, `hipLift`, `legFits`; `03_fighter.js` `legReach`, `stanceW`, `build`; `03b_body.js` `out` | `HIP_ROM` (`cone`, `swivel`, `lift`, `pelTilt`, `stance`) |
| **4a. Sword flips:** the physics sword could spin 100–2,300 rad/s (it turns easily about its own grip axis, and the wrist anchors sit 6.5 cm off that axis), so it went upside down in one frame. Spin is capped at 60 rad/s, and one joint correction may turn a body by at most 0.15 rad | `03b_body.js` `step`, `capRot` | `PHYS.wMax`, `PHYS.dRot`, `PHYS.swIy` |
| **4b. The second hand lets go and regrips:** the contact pass pushed the off arm out of the body bone by bone, so the off hand drifted a median 15 cm off the hilt and was on the wrong side of the master hand in ~15% of two-handed frames. Now, after that pass, the sword first gives toward where the hand was pushed (≤57°, ≤25 rad/s, never deeper into the body, and only when the sword is not at work: not in wind, strike, chamber, extend, raise, block or bind). Then the hand closes on its slot as far as its arm stays ≤1.5 cm in the body. Short of the slot the hand has let go, and it regrips (0.22 s) when the slot is clear again | `01_core.js` `aimGrip`, `holdGrip`, `GRIP_AIM_BUSY`; `03_fighter.js` (`rig.gripAim`) | `GRIP_HOLD` (`aim`, `aimMax`, `aimRate`, `hold`, `releaseT`, `regripT`) |

**Hand order.** The check uses the authored grips: on the normal grip the right hand is at the
crossguard and the left hand at the pommel (`GRIPS.normal`, R y −0.055, L y −0.155). The
request read "right hand on bottom, left hand above right"; with the point up, that is the
reverse of the authored grip. If that order is wanted, swap the two `y` values in `GRIPS`
(and `half`); the let-go/regrip logic follows the slots, whatever they are. The AI never uses
the reversed (mordhau) grip.

Measured before/after each item (60 s probes, seeds 7 / 8 unless noted; `probe.js` is the mean of
seeds 7–10; runs are not deterministic, expect ±3–5 points).

*Item 1, shoulder range (old post-hoc clamps still on):*

| Metric | Before | After |
|---|---|---|
| Shoulder past 30°/45° back (`rom_probe.js`) | 16.7 / 11.1%, worst ~59° | 3.5 / 2.1%, all from the old post-hoc clamps (0.00% without them) |
| Guard poses | — | visually unchanged |

*Item 2, old arm clamps (`armPost` 1) vs limits in the solve (`armPost` 0):*

| Metric | Post-hoc clamps | In the solve |
|---|---|---|
| Arm in body (`probe.js` ALL arms) | 14.2% | 1.1% |
| Blade in own body (ALL blade) | 6.7% | 5.7% |
| Hand misses its target >1 cm (GRIP) | 4.8% | 2.6% |
| Shoulder past range back / cone | 4.1 / 2.9% / 1.1% | 0.00% / 0% |
| Upper arm >20° per step | ~1.7% (clamped at 20°) | 0.10–0.15% (worst 30–73°) |
| Forearm / blade snaps >20° per step | ~4% / 5.1, 4.75% | ~1.7% / 3.4, 4.0% |
| Elbow past 150° | 0% | 0.09% (worst 19°) |
| Off hand off its slot, p95 | 46 / 42 cm | 31 / 29 cm |

*Item 3, hip range (`HIP_ROM.on` 0 vs 1, same build):*

| Metric | Off | On |
|---|---|---|
| Thigh past 30° from rest, all legs / planted (`rom_probe.js`) | 76.2% / 69.8% | 0% / 0% |
| Planted-foot slide >3 mm/frame (`foot_probe.js`) | 1.9% | 4.3% |
| Leg IK misses (`foot_probe.js`) | 5.3% | 7.7% |
| Attacks landed, 3 seeds × 120 s (`sim_r2.js`) | 105 / 455 (23%) | 68 / 460 (15%) |
| Falls, page errors | similar, none | similar, none |

*Item 4, the sword in the hands (`PRE='__phys.wMax=0;__phys.dRot=0;GRIP_HOLD.on=0'` vs default):*

| Metric | Before | After |
|---|---|---|
| Blade direction turns >60° in one step (`grip_probe.js`) | 0.176 / 0.213% | 0.010 / 0.028% |
| Whole sword frame (incl. roll) >60° in one step | 0.42 / 0.43% | 0.04 / 0.08% |
| Second hand off its slot, p50 / p95 | 16.0 / 31.7, 14.2 / 29.5 cm | 5.5 / 24.7, 2.5 / 23.3 cm |
| Second hand >5 cm off | 91 / 90% | 51 / 42% |
| Grip order crossed (second hand past the master hand) | 14.6 / 16.9% | 10.0 / 7.9% |
| Hands in the authored order (`rom_probe.js`) | 72.5 / 72.5% | 89.0 / 85.0% |
| Blade snaps >20°/step, worst (`rom_probe.js`) | 2.75 / 3.83%, 124 / 146° | 2.18 / 1.98%, 56 / 74° |
| Edge-roll snap, worst | 166 / 166° | 66 / 85° |
| Off upper arm snaps >20°/step, worst | 0.13 / 0.13%, 31 / 29° | 0.17 / 0.26%, 131 / 128° |
| Arm in body / blade in own body (`probe.js`) | 1.6% / 6.1% | 2.6% / 6.1% |
| Attacks landed, 3 seeds × 120 s (`sim_r2.js`) | 95 / 452 (21%) | 90 / 454 (20%) |
| Falls, page errors | 3, none | 3, none |

Screenshot: `evidence/grip_hold_before_after.png` (seed 7, steps 450 / 1350 / 2250; the sim is not
deterministic, so before and after are different moments of the same bout).

## What changed in the first round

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
| Helmet 10% narrower and shallower (superseded: the helm is now the mannequin egg) | `rts.py` | — |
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

Second round (joint ranges and the grip):

1. **The off hand is still off the hilt in ~45% of two-handed frames** (median 2.5–5.5 cm, 10%
   crossed). In those poses the authored animation cannot hold both hands on the hilt without the
   off arm in the body (fully closed, it sits a median 1 cm and p90 5 cm in the torso), and while
   the sword is at work (wind, strike, block) the grip may not give. Moving the whole grip (both
   arms) out of the body in the contact pass, instead of the off arm alone, is the likely fix.
2. **Rare off upper-arm pops** (worst ~130° in one step, 0.17–0.26% of steps >20°, up from
   0.13%): a let-go or regrip, or the closed arm changing elbow side. A per-step turn cap on that
   arm held the hand off the hilt in fast strikes (13–17 cm), so it was removed.
3. **The hip range costs foot grip:** planted-foot slide 1.9 → 4.3%, leg IK misses 5.3 → 7.7%,
   the stance is narrower, and hits landed fell in that comparison (23% → 15%). The item 4
   comparison, later and with the hip range in both, measured 20–21%, so most of that drop is
   noise; re-measure with more seeds before rebalancing.
4. **Remaining in-solve arm snaps:** upper arm >20° per step 0.05–0.15% (worst 30–96°), mostly at
   Zornhau regrip frames, where the second hand switches between two-handed and free. More
   iterations did not help.
5. **Baked clips not re-baked** (`site/knight.glb`): the RTS view still shows the old ranges.

First round:

1. **Unterhau unchanged:** a slower backward swing roughly doubled arm-in-body overlap at the
   strike in every variant tried (the step starts with the chain, so it moves with the wind-up
   length), so it was reverted. Try decoupling the step from `prog.start` first.
2. **Oberhau still touches the helmet** at the strike (arms 9–12 cm inside the helmet sphere in
   `cut_probe.js`), even with the smaller helmet: the contact pass keeps the arms a fixed margin
   from whatever helmet it measures. The mannequin neck is now there too: the right vambrace
   passes through it in 2 baked oberhau frames (`body_fit.py`).
3. **Idle hand jerk is 13–16%** (target <3%). The faster AI leaves few true idle frames, so the
   "idle" bucket is mostly transitions; the target was not met.
4. **Wrist, forearm twist and shoulder twist limits are measured, not enforced** (the shoulder's
   backward range and the hip are enforced since the second round). Clamping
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
12. **With a pauldron on, the arm between the shoulder ball and the rerebrace is not drawn**
    (any arm there showed through the cop, which follows only 30% of the arm). It could be seen
    only from directly under a raised arm, through the lame's open end. It appears once that
    pauldron shatters.
13. **The mannequin is not a collider and has no hurt zones of its own:** blows still land on the
    capsules and plates as before. The helm's hurt sphere was moved to the egg; the bout's helm
    capsule is measured from the helm mesh, so it followed by itself.
14. **The bare head and the helm look alike in House Aurel** (ivory glaze over pale bisque): the
    helm reads by its gloss and the gilt rim. Vesper was not rendered this round. The helm lost
    its house-colour crown and crest, so from overhead the house shows on the pauldrons and
    tabard only.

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
python3 body_fit.py out/knight/clips10.json --every 1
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
- `body_fit.py [clips.json] [--every N]`: the mannequin against the armour, mesh-accurate, rest and baked clips (Python; no browser).
- `body_shots.js <out.png> <label> <glb> ...`: before/after sheet of one or more GLBs.
- `level_test.js`: strike levels and block guessing (scripted cases PASS/FAIL). `threat_test.js`: the AI answers nearby blades.
- `rom_probe.js <secs> <seed> <pairs>`: shoulder back past range, thigh from rest, off hand off its slot, hand order, per-step snaps (upper arms, forearms, blade, edge roll), with p50/p95.
- `grip_probe.js <secs> <seed>`: sword flips per step, the second hand off its slot, grip order crossed, let-gos.
- `PRE='js'` (in `rom_probe.js`, `grip_probe.js`, `joint_probe.js`, `foot_probe.js`, `sim_r2.js`, `clip_shots.js`) runs in the page before the bout, for a before/after with a knob off, e.g. `PRE='HIP_ROM.on=0'`, `PRE='JOINT_LIMITS.armPost=1'`, `PRE='__phys.wMax=0;__phys.dRot=0;GRIP_HOLD.on=0'`.
- Regression pair: `./regress.sh <tag>`, then `python3 regress_cmp.py <tagA> <tagB>`.

All harnesses expect three.js 0.147 unpacked at `../knight/vendor/package` (Playwright routes
the CDN URL there). It is not in git: `mkdir -p ../knight/vendor && cd ../knight/vendor && npm pack three@0.147.0 && tar xzf three-0.147.0.tgz`.
