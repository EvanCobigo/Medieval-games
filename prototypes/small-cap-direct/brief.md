<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Game Brief: Small Cap, one headline a month

`../small-cap-3d/` is the checkpoint and is never edited. This folder has its own page and its own saves (`small-cap-direct-1`). The full plan is in `LOOP.md`, the sounds in `SOUNDS.md`.

## In your words
"The camera and the people look good, so leave both alone. The game loop is too complicated and the sound is only blips. I think the gameplay loop needs to be less obfuscated and more direct. I want realism."

- **One loop:** read one headline, make one decision, watch what happens, grow the office.
- Buy or sell in 2 taps from the office. Everything I can trade in one list, no tabs. One pop-up a month at most. Tax, fees, dividends and client money by themselves, and one number: what I made this month. Cut what changes no decision. Keep the storm, the 20 years and the goals.
- **Real sound** for every tap, trade, month, goal, crash, person and room, over a quiet office and street that turn tense in a crash.

## How it plays
A month lasts six seconds and runs by itself. It stops for you only after a crash, a firm you own closing, a big jump in something you own, or an industry move that hits it: about five times a year. **Next month** skips ahead; hold it to go faster, and it stops at the next news that matters.

The headline card has Buy and Sell on it: one tap. **Trade** opens the whole list, two taps for anything. **Undo** takes back the last trade until the month turns. **Grow** has every person and room, each with its price and what it can earn.

A headline that starts with "Rumor" may be nothing. The others have happened.

## Rules that changed from the checkpoint
- One tax on gains, 20%, not two. Mood and desk comfort are gone. Dividends always buy more of what paid them.
- The people and rooms that used to arrive by themselves are now bought, and each makes room for more client money.
- The market is the same: a seed gives the same prices as in Small Cap 3D.

## What the balance test says (1,000 simulated runs)
- Investing only: researched, spread and patient ends at $64.9k in the middle run and beats the index fund on 76% of runs. The fund ends at $45.6k. Buying one headline at a time and holding ends at $53.9k and beats it on 59%. One random stock loses to careful investing on 75% of runs, constant trading on 99%.
- Reading companies beats not reading them in the same mix on 66% of runs when only investing. In the whole firm the two come out about even, and owning a little of everything for the whole run does best of all. The old test required reading to win there. That only held because the unread habit never had cash left for a desk, so the check now asks that every careful, spread-out habit beats the fund, and prints the rest.
- Nothing on screen says what comes next: all clues together explain 0.2% of a company's next month.

## Controls
Camera and people are the checkpoint's. Drag, pinch, turn with two fingers, tap a desk or a person. Keyboard: arrows move, N next month, Space pauses, Escape goes back.

## Tests
`node balance_test.js`, `node play_test.js`, `node perf_test.js`. `make_sounds.py` rebuilds every sound.
