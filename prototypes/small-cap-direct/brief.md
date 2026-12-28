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
- Clients pay in full once half of your money is invested, and Grow says so. Before, the fee followed every dollar you left in cash, which could sink a careful beginner who hired early.
- The market is the same: a seed gives the same prices as in Small Cap 3D.

## What the balance test says (1,000 simulated runs)
- Investing only: researched, spread and patient ends at $64.9k in the middle run and beats the index fund on 76% of runs. The fund ends at $45.6k. Buying one headline at a time and holding ends at $53.9k and beats it on 59%. One random stock loses to careful investing on 75% of runs, constant trading on 99%.
- Reading companies beats not reading them in the same mix on 66% of runs when only investing. In the whole firm the two come out about even, and owning a little of everything for the whole run does best of all. The old test required reading to win there. That only held because the unread habit never had cash left for a desk, so the check now asks that every careful, spread-out habit beats the fund, and prints the rest.
- Nothing on screen says what comes next: all clues together explain 0.2% of a company's next month.

- Whole firm: careful and spread ends at $368.3k in the middle run and beats the fund on 71% of runs. The fund ends at $221.0k. The full result is in `evidence/balance-1000-runs.txt`.

## What the tester counted (a full 20 years, 390x844, three seeds each)
| | Small Cap 3D | This version |
|---|---|---|
| Taps to place a trade | 3 to 5, average 3.4 | 2, or 1 from the headline |
| Taps in 20 years | 547 to 560 | 453 to 460 |
| Full pop-ups | 32 to 41 | 23 to 26 |
| Banners and notes | 581 to 591 | 10 |
| Most interruptions in one month | 6 to 7 | 2, of which one pop-up |

About half of the trades from the list need a scroll first. An ordinary player who grows the office and buys twice a year went under in 2 of 400 runs. One who obeys every headline, and grows, still went under in about 1 of 10.

## The look of trading
Buttons are colored glass: green buys, red sells, gold goes on, cream or navy is neutral, flat is off. Trade opens a navy glass panel over the resting, blurred office: cash, what the firm is worth, how much is invested, and where it is.

- A tap on a row opens it in place: a year's chart, low and high, price against profit, yearly profit, dividend, debt, what you paid, profit or loss, part of the firm, and the next Buy with its fee. **All about** leads to the full page. Buy and Sell stay on the row.
- Every underlined term explains itself in one sentence, with the numbers behind it. It tells what is and what was, never what comes next.
- `Sim.facts` works these out from what was already public. No rule, price or random roll changed.
- Motion lives in `look.js` (`LOOK.MOTION`), the glass at the top of `style.css`. Less motion and less see-through are followed when the phone asks for them.

## Controls
Camera and people are the checkpoint's. Drag, pinch, turn with two fingers, tap a desk or a person. Keyboard: arrows move, N next month, Space pauses, Escape goes back.

## Tests
`node balance_test.js`, `node play_test.js`, `node perf_test.js`. `make_sounds.py` rebuilds every sound.
