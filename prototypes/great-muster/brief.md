# Game Brief: Great Muster

## In your words
"create a simulation game -- an rts game. medieval, medium poly textures."

"I'd like it to be more of a military simulation game, knights, mages, archers. I want it to be high scale, very high amount of battle. i'd like the look to be similar to manor lords. 4; yes that sounds good, like 5 minutes"

(Answer 4 is to: "How hard? The first real fight comes around minute 3, and losing restarts the match (usual).")

**Pitch:** Raise regiments of knights, archers and mages, and command them across a wide valley in battles of over a thousand soldiers. *(inferred (strong))*

**Genre:** real-time strategy, military simulation

**Controls:** click or drag a box to select, number keys pick regiments; right-click to move or attack, right-drag to set a line's width and facing; WASD or screen edge to pan, wheel to zoom, Q/E to rotate; Space pauses and orders still work. *(guessed)*

**Question:** Is commanding a thousand soldiers by regiment clear and exciting for a whole match? *(guessed)*

**Hooks:** Every soldier is really there, marching, fighting, tiring and running away. *(guessed)*

**Intent:**

## Look and references
- Look: like Manor Lords, with medium-poly textured models. *(details guessed)*
- Mood: grounded and earthy, soft low sun, light haze, small figures in a large landscape. *(guessed)*
- World: rolling fields, woods, a river, and timber and thatch villages with chimney smoke. *(guessed)*
- Surfaces: real texture on stone, thatch, mud, mail and cloth. *(guessed)*
- Colors: muted greens and browns; your side wears madder red, the enemy slate blue, and magic is the only bright light. *(guessed)*
- Signature: the field keeps its scars, with trampled grass, scorched earth, stuck arrows and the fallen. *(guessed)*
- References: Manor Lords (camera, light and mood). Every figure drawn, no emoji, no plain circles.
- View: 3D · Camera: angled, from high over the valley down to ground level *(guessed)*

## First minute
*(guessed)* You see your castle and three regiments drawn up below it, with brigands holding the nearest village. You select the archers and send them to the ridge, and their first volley arcs over the field. The knights charge, the brigands break and run, and your banner goes up. The village starts paying, and you raise your next regiment.

## Challenge
The first real battle comes around minute 5, when several hundred enemies march on you after a horn and a map warning. Losing restarts the match. Small fights over villages fill the time before it. *(guessed)* After that, attacks come faster and larger, with mixed regiments and mages. *(guessed)*

## Core loop
*(provisional)*
- Take and hold villages for income.
- Raise regiments at the castle to counter what is coming.
- Break the enemy host using ground, flanks and timing.
- Push on before they recover; lost regiments cost money and time to replace.

## Goal & fail state
- Win: storm the rival castle. *(provisional)*
- Lose: yours falls. A match runs about 15 to 20 minutes. *(provisional)*

## Features
- [x] Battles of over 1,000 soldiers on screen, each one simulated
- [x] 4 kinds of regiment: knights, archers and mages, plus cheap spearmen to fill the lines *(spearmen guessed)*
- [ ] Clear counters: knights ride down archers and mages, spearmen stop knights, archers shred spearmen, and mages blast packed ranks *(guessed)*
- [x] Morale, tiredness, flanking, charges and high ground, with regiments that break and rally *(guessed)*
- [x] Orders that answer at once, with formation lines drawn on the ground *(guessed)*
- [x] Villages to capture for income, and regiments to raise at the castle *(provisional)*
- [x] A rival that defends villages and sends growing armies on a plan, with warnings and a small map *(provisional)*

## Keep

## Avoid
- Manor Lords' name, art and interface
- Flat-colored low poly

## Out of scope
- Building a town or managing workers: add it as a feature
- An enemy that scouts and adapts like a player: not tested yet
- Sides with their own units, and a campaign: grow it
- Hero units, fog of war, researched upgrades: change it after play
- Online matches: needs a server, not built yet

## Build order
1. The slice: one full match in the valley, from the first village to a castle falling. The thousand-soldier battle comes first inside it.
2. More regiment kinds and maps.
3. Sides and a campaign.

---
**Kill condition:** if big battles turn into an unreadable blob after two tuning rounds. *(guessed)*

**Who it's for / what they feel:** players who love huge battles and want to feel like the general who saw it coming. *(guessed)*

**Games you love / don't:** Manor Lords (the look)
