<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Game Brief: Small Cap: Twenty Years, in 3D

The pixel version in `../small-cap-wealth/` is the checkpoint and is never edited. This folder has its own page and its own saves.

## In your words
"Turn Small Cap: Twenty Years into a 3D low-poly game. KEEP: the market, money rules, balance and everything I can trade. Don't change sim.js. Only the visuals and controls change."

- **Look:** real 3D, not pixel art. Clean low-poly shapes, flat shading, soft shadows, warm light, one limited palette. Smooth, readable text and menus, no pixel font. Original models only. The 3D library ships with the game; nothing loads from other sites.
- **Office:** about 4 times the current floor area, open plan: trading floor, my office, meeting room, break area, reception, server corner. Starts with a few desks and visible empty space that fills up as I hire and earn. Milestones add new wings and floors. Big windows onto a low-poly street and skyline. Staff walk, type, take calls, and react to gains and crashes.
- **Camera:** angled view from above. Drag to move, pinch to zoom, two fingers to rotate. Tap a desk or person to focus on it. Trading screens stay flat and easy to read.
- **First version:** the new office, 5 staff, the camera and working trading screens.

## Fixed facts the plan must fit
- `sim.js` and `config.js` are byte-for-byte copies. They know: a 6x6 tile grid (`GRID`), your desk 0 at (3,1), desk 1 at (1,3), at most 3 desks (`desk_max`), each desk two tiles wide with its chair on the tile in front (y+1) of its left tile, and ONE person for hire, Odette Finch, the analyst.
- Fixed tiles in that grid: coffee machine (0,2), cabinet (0,0), water cooler (5,0), plant (5,1), door (0,5). Desks with x <= 1 count as "by the window". The words the player reads about a desk ("By the window", "Next to the loud coffee machine", "Elbow to elbow") must stay true in the 3D room.
- The old room is 6x6 = 36 tiles. The new floor is 12x12 = 144 tiles. The 6x6 grid is the trading floor inside it; the rest is new.
- Net worth starts at $10,000. How often 400 ordinary simulated runs ever got there, and the middle month (of 240): $12k 98%, month 22. $15k 98%, 38. $20k 97%, 58. $25k 96%, 73. $35k 93%, 95. $50k 89%, 121. $75k 80%, 153. $100k 65%, 168. $200k 34%, 206. $500k 4%. $1M 1%.
- Nothing in the office may hint at the next month. People react only to what has already happened.
- The player holds an iPhone upright, 320 to 440 points wide, one-handed most of the time.

## The one gap between the wish and the rules
Five staff are wanted, but the rules allow one hire and three desks. Proposal, for the player to approve: Odette stays the only hire with an effect. Four more people join by themselves as the firm grows. They cost nothing, change no numbers, and the game says so plainly when each arrives.
