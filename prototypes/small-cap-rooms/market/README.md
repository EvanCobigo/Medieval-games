<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Real market data and a first model

**Question:** what does the real US market do, and can a small, explainable model copy it well enough to drive the game?

**Status:** concluded as a first step, 2026-12-28. Nothing is plugged into the game.

## How to run

Needs Python 3 with numpy, pandas and openpyxl (matplotlib for the pictures only) and Node. FOLDER must be outside the project; `fetch.py` refuses one inside it.

```
python3 fetch.py   --to FOLDER                       download and check
python3 analyze.py --data FOLDER                     trends, falls, news
python3 model.py   --data FOLDER                     fit, test, write model.json
python3 model.py   --data FOLDER --story crisis      bend the latest real S&P 500 (also bad-news, good-news, quiet)
node compare.js FOLDER/game.json 400                 play the game's market
python3 compare.py --data FOLDER --game FOLDER/game.json
python3 chart.py   --data FOLDER --game FOLDER/game.json
```

The model is seeded: the same data and seed give the same output every time.

## Findings

**Prices.** Since 1926 the market grew 6.4% a year before dividends. A typical month is +1.0%, 60% of months rise, and three years in ten end lower. The monthly spread is 5.3% (4.5% since 1980). Extreme months are far more common than a bell curve allows, and wild months come in groups.

**Averaged months hide risk.** Shiller's monthly figures are averages of daily closes. That shrinks the monthly spread from 5.3% to 4.4% and makes months seem to follow each other (0.27 against 0.09). The model therefore uses true month ends, from French's market series less the S&P dividend. It matches FRED's S&P 500 month ends at a correlation of 0.995.

**Falls of 20% or more.** 21 in the averages since 1871, 15 at month ends since 1926. In the middle case of the 15: 32% deep, 16 months down, 20 months back to the old high. The slowest took 270 months, after 1929. Against Yardeni's list of 22 since 1928 (daily closes), month ends find 18, whole or as part of a longer fall. They miss 1933, 1938-39, 1957 and 1966, which were short or barely over 20%.

**S&P 500 and Dow, last ten years.** Correlation 0.93 by month and 0.94 by day. Same direction in 93% of months. The S&P grew 12.7% a year and the Dow 10.0%. For a game they are one market.

**News (San Francisco Fed tone, 1980 to 2026).** See `news.png`.
- *Same month:* surprises and prices move together, but weakly: correlation 0.16, or 0.27 with the tone of the month's last week. That is 3% to 7% of the move.
- *Month after:* nothing useful. Correlation -0.05, not different from zero. Guessing next month from the news did slightly worse than always guessing the average. The policy uncertainty index did no better.
- *Prices lead the news:* last month's move foretells this month's news surprise (0.31) far better than the reverse. Part of this is timing, since the tone is a monthly average.
- *What news does say:* gloomy news comes before bigger moves, in either direction (-0.25).

**Companies.** A large firm moves about 6% in a typical month. The market explains a fifth of it. Jumpy firms stay jumpy (0.65 from one half of the years to the other); winners do not stay winners (0.07).

## The model

Each month the market is calm, nervous or in crisis, with fixed odds of changing. A news surprise and luck together set the market's move; news also sets the tone. Companies follow the market by their beta and add an industry move and their own. The formulas are at the top of `model.py`.

| State | Share of time | Average month | Spread | Lasts about |
|---|---|---|---|---|
| Calm | 53% | +1.3% | 3.0% | 19 months |
| Nervous | 39% | +0.1% | 5.1% | 11 months |
| Crisis | 8% | -2.6% | 12.3% | 11 months |

**Test.** Fitted on 1926-1999 (news 1980-1999), then compared with 2000-2026, which that fit never saw. 24 of 29 measures fall inside the middle 90% of 2,000 runs, including falls per 20 years (real 3.0, model 3.0), middle depth (36%, 33%), deepest fall (52%, 58%) and wild months following wild months (0.27, 0.22). That range is wide, so passing is a modest result. `model.json` holds a second fit on all years, which has no unseen years left to test it.

**Where it is wrong**
- All five misses are about news. Real news is tied more closely to prices than the model's (same month 0.23 against 0.10), and good tone in the model slightly foretells good months, which real tone does not.
- Its calm is too steady to be sure of: looking one month ahead it clearly beats a fixed bell curve, but not a simple "as wild as the last three years" rule (t = 1.5).
- Three states are a choice. The usual test (BIC) puts two states slightly ahead; the third is there because the game needs a crisis.
- The crisis state is mostly the 1930s, so its worst falls (60% and more) are heavier than anything since. Real falls also last longer than the model's.
- Average growth does not depend on price: it knows no bubbles, interest rates or profits, and cannot say why a crisis starts. The crisis is drawn by chance, not caused by news.
- The company part was not tested on unseen years. It comes from large firms in 2013-2018, with no crisis; wider moves in a crisis are borrowed from industries.
- It is a simulator, not a forecast, and no basis for real trades.

## Sources and licenses

Checked on each source's own page on 2026-12-28. No downloaded rows are in the project.

| Source | Used for | License |
|---|---|---|
| [Shiller data, datasets/s-and-p-500](https://github.com/datasets/s-and-p-500) | S&P by month since 1871, dividends | Maintainer applies the public domain license PDDL and says the original has no exact statement. Credit Robert Shiller |
| [FRED SP500](https://fred.stlouisfed.org/series/SP500) and [DJIA](https://fred.stlouisfed.org/series/DJIA) | Daily closes, ten years | Copyright S&P Dow Jones Indices; both pages forbid reproduction in any form without written permission |
| [Members, datasets/s-and-p-500-companies](https://github.com/datasets/s-and-p-500-companies) | Industries | CC BY-SA 4.0, from Wikipedia |
| [Kenneth French data library](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html) | Month-end market since 1926, 49 industries | Copyright Fama and French. Others may use it "as academics would, to produce summary statistics, charts, and figures". No redistribution in any form, including in software |
| [San Francisco Fed news sentiment](https://www.frbsf.org/research-and-insights/data-and-indicators/daily-news-sentiment-index/) | News tone since 1980 | [Site policy](https://www.frbsf.org/site-policies/): may be reproduced with credit, not for private gain. Cite Buckman, Shapiro, Sudhof and Wilson (2020) |
| [Economic Policy Uncertainty](https://www.policyuncertainty.com/) | Second news measure since 1900 | CC BY 4.0. Baker, Bloom and Davis |
| [Company prices 2013-2018, Plotly copy](https://github.com/plotly/datasets) | 488 large firms | The repository is MIT and does not say where this file came from. It looks like a [Kaggle set](https://www.kaggle.com/datasets/camnugent/sandp500) marked CC0 by its uploader, with prices from Google Finance and IEX. Treat the rights as unproven |
| [Yardeni Research tables, October 2022](https://archive.yardeni.com/pub/sp500corrbeartables.pdf) | Checking the list of falls | Copyrighted report; only dates and percentages are quoted |

**Before selling or publishing a game with `model.json`:** it holds fitted numbers, not data, but some come from French's data and the San Francisco Fed's, whose terms are written for academic or non-profit use. Ask them, or have someone qualified check. "S&P 500" and "Dow Jones" are trademarks, so the game should keep its own index name.

**Not available:** Yahoo (429) and Yale were refused and left alone. A [CC BY 4.0 set of 150 S&P firms, 2007-2019](https://data.mendeley.com/datasets/sh7bh95c4j) covers the 2008 crisis, but its download page blocks scripts. A person can download it in a browser. For dated headlines about single companies, a short search found only [FNSPID](https://github.com/Zdong104/FNSPID_Financial_News_Dataset), reported as CC BY-NC 4.0 (non-commercial); its own page was not checked and it was not used.

## Next steps

1. Decide how real the game should feel: `compare.md` lists the gaps and values to try.
2. In `sim.js`, replace the one-month crash and the fund's own noise with the three states, and pass the same market move to every company. `play()` in `compare.js` already does the market part from `model.json` in about 20 lines.
3. Write headlines from the news surprise and the state. Let them explain the month rather than give away the next one: that is realistic, and it fits the wish that the game should not say what to buy.
4. Run `balance_test.js` again and retune the goals.
5. For a better company part, download the 150-firm set by hand and refit.
