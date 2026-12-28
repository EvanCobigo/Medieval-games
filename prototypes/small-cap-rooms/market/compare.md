<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# The game's market against the real one

Date: 2026-12-28. Suggestions only: nothing in the game was changed.

"Real" is the US market at month ends since 1926, prices without dividends, cut into every 20-year window (a new one each half year, so they overlap). "Game" is 400 seeds of `Sim` in `../../small-cap-direct/` (the same market; `../sim.js` was being edited that day), 240 months each, nobody trading. "Model" is `model.json`, 2,000 runs. All three go through the same code (`measures.py`).

| Over 20 years | Real | Model | Game | Game with the values below |
|---|---|---|---|---|
| Growth a year | 7.1% | 6.9% | 5.4% | 7.4% |
| Spread of a month (standard deviation) | 4.4% | 5.0% | 5.8% | 5.1% |
| **Worst month** | **-17%** | -20% | **-40%** | -25% |
| Months below -20% | 0.3% | 0.4% | 1.3% | 0.6% |
| Fat tails (excess kurtosis) | 2.6 | 3.7 | 26 | 5.1 |
| Falls of 20% or more | 2.7 | 3.1 | 3.8 | 3.5 |
| Middle depth of those | 36% | 34% | 39% | 30% |
| Months from high to low | 19 | 13.5 | 10 | 13 |
| **Wild months follow wild months** (correlation) | **0.14** | 0.19 | **0.02** | 0.02 |

| Companies | Real, 488 large ones, 2013-2018 | Game | Game with the values below |
|---|---|---|---|
| Spread of a month | 6.0% (lowest to highest tenth: 4.4% to 9.0%) | 14.0% | 7.5% |
| **Months beyond 20%, up or down** | **1.3%** | **9.2%** | 2.2% |
| Move for each 1% of the market (beta) | 0.97 (0.32 to 1.53) | 0.61 | 0.36 |
| Share of a company's moves the market explains | 21% | 7% | 7% |

## What is unrealistic, biggest first

1. **A crash lands in one month.** The crash month itself is -35% in the middle case and -49% at worst. The worst real month since 1926 was -29%. In a real fall about a third of the damage comes in its worst month; in the game 78% does.
2. **Companies jump far too often.** `jump_size` 0.34 and `wave_small` 0.15 give moves of about 40% and 21% on one headline. A move beyond 20% is seven times as common as among large real firms.
3. **There are no nervous spells.** Real wild months come in groups. In the game each month is almost independent of the last, apart from six months of extra noise after a crash.
4. **Companies barely follow the market.** `fund_noise` moves only the fund, never the companies, so the fund is not really a slice of them.
5. **After a crash, buying pays too well.** The next 12 months average +20.8% in the game. After real months worse than -10% they averaged +8.1%, about the same as any year (+8.4%).

Already close to reality: how many falls, how deep, how long to recover, growth, the fund's dividend (2.8%; real 2.4% since 1980, 1.1% now), and rumors. A rumor moves a company 2.8% in its own month and is right about the next month only 52% of the time.

## Values the data suggests

Tried together with `compare.js`, without editing the game. They give the last column of the tables.

| Setting | Now | Try |
|---|---|---|
| `crash_chance` | 0.016 | 0.011 |
| `crash_small` / `crash_extra` | 0.28 / 0.24 | 0.12 / 0.16 |
| `jump_chance` / `jump_size` | 0.045 / 0.34 | 0.02 / 0.18 |
| `wave_small` / `wave_extra` | 0.15 / 0.20 | 0.06 / 0.08 |
| `calm_mood` / `hype_mood` / `wild_mood` | 0.0375 / 0.08 / 0.0875 | 0.0325 / 0.05 / 0.055 |
| `fund_noise` | 0.035 | 0.04 |

**What settings cannot fix, because it needs code:** falls spread over many months, nervous spells, and companies following the market. These come from replacing the fund's noise and the one-month crash with the calm, nervous and crisis states in `model.json`, and passing the same market move to every company. With the values above alone, companies follow the market even less (0.36).

## Read this before changing anything

- **Not tested for play.** `balance_test.js` was not run with these values. Goals, client money and the worth of research were tuned to today's market and will shift.
- **The real companies are large and the years were quiet.** Small firms swing more, and this data has no crisis and leaves out most firms that failed. The company gap is real, but smaller than the table says for a game about small firms. No open set of small-firm prices turned up in a short search.
- Drama is a design choice. A six-second month may need bigger moves than life has.
- Not checked: gold, bond and cash rates, price against profit, how often firms close (game: 2.5 of 12 in 20 years), and company news. These were not looked into.

Run it again: see `README.md`. To try other values: `node compare.js FOLDER/try.json 400 jump_size=0.2`, then `compare.py --game FOLDER/try.json`.
