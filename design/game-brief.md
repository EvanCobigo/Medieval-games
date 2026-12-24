# Game Brief: Castra

## In your words
make a game that is an RTS of low poly rome. plan with me first

1. Pitch: 1 (Frontier: workers gather wood, stone and grain; grow a camp into a walled Roman town and train a legion; Gallic warbands attack in growing waves; win by burning their stronghold, lose if your forum falls; a calm start building to one big push)
2. Armies: 3 (Crowds: hundreds of tiny soldiers, with less control over each)
3. Units: sounds good for all (spearmen beat cavalry, cavalry beats archers, archers beat spearmen, legionaries the sturdy all-rounders; the testudo, war elephants, catapults, a hero general)
4. Look: 1 (Sunlit diorama: clean low poly like Thronefall, terracotta roofs, white marble, crimson cloaks, olive trees and long warm shadows)
5. Difficulty: similar to beyond all reason
6. Slice: start with the usual (one complete match of about 15 to 20 minutes, from start to win or loss)

**Pitch:** Grow a frontier camp into a Roman town, raise a legion hundreds strong, and burn the Gallic stronghold before its warbands burn you.

**Genre:** real-time strategy

**Controls:** Drag to select, right-click to order, number keys for army groups, a minimap; pan, zoom and rotate the camera. *(guessed)*

**Question:** Is commanding a legion of hundreds, fed by a town you built, fun for a whole match? *(guessed)*

**Hooks:** Hundreds of tiny low-poly soldiers from one sunlit Roman town; the testudo that lets a crowd walk through arrows.

**Intent:** payoff builds *(you said: a calm start building to one big push)*

## Look and references
- Look: sunlit 3D low-poly diorama; terracotta roofs, white marble, crimson cloaks, olive trees, long warm shadows. Rome is crimson and gold, the Gauls woad blue and ochre *(guessed)*. Every figure drawn, never emoji or plain circles.
- References: Thronefall (clean low-poly diorama look), Beyond All Reason (difficulty and constant pressure).
- View: 3D · Camera: angled, with pan, zoom and rotate. *(provisional)*

## First minute
Workers are already gathering. The player places a farm and a barracks, and the first squad marches out as scouts spot a warband. *(guessed)*

## Challenge
Raids start around minute 2 and pressure never fully stops. Idle resources and slow expansion get punished. Attacks grow and come from more than one direction. Losing the forum ends the match and restarts it. *(inferred (strong), from "similar to beyond all reason")*

## Core loop
- Gather wood, stone and grain with workers
- Build and expand the town, which raises the army it can feed
- Train squads that counter what is coming
- Break a wave, then push forward before the next one

## Goal & fail state
- Win: burn the Gallic stronghold. Lose: your forum falls. A match lasts about 15 to 20 minutes.

## Features
- [x] Wood, stone and grain, gathered by workers
- [x] Town buildings: forum, houses, farm, barracks, stable, workshop, walls and towers
- [x] Crowds: soldiers train in squads, aiming for about 400 on the map at once
- [x] Counters: spearmen beat cavalry, cavalry beats archers, archers beat spearmen; legionaries are all-rounders
- [x] Testudo: legionaries raise shields, moving slower but shrugging off arrows
- [x] Catapults, war elephants and a hero general who strengthens nearby troops
- [x] Growing Gallic waves with warnings, and a stronghold to destroy

## Keep
-

## Avoid
-

## Out of scope
- Online matches: needs a server
- A campaign of missions: grow it
- Fog of war and scouting: change it after play
- Upgrades researched at buildings: change it after play
- A rival that builds and adapts like a player: ask after play, untested
- True formation marching: ask after play, untested; squads move as loose crowds

## Build order
1. The complete match, starting with crowd movement and combat
2. Speed and balance fixes
3. Changes from the playtest

---
**Kill condition:** Commanding the crowd still feels messy after two rounds of tuning. *(guessed)*

**Who it's for / what they feel:** RTS players who want to feel in command of a legion. *(guessed)*

**Games you love / don't:** Beyond All Reason (its difficulty).
