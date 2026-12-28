<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Small Cap: an office with one job an area

**Question:** is an office where each area has one job, and news you must open, a better way to practice buying stocks?

**Status:** the office is built and tested. The crisis model is not in the game yet. Stopped here at the owner's request on 2026-12-28.

**Play:** open `index.html`. It needs no network. The version before this one is `../small-cap-direct/`.

## What is here
- `design/`: FRAME (the owner's words and what is fixed), RULES, SCREENS, SOUND, HANDOFF.
- `market/`: what real S&P 500 and Dow prices do, a small model of calm, nervous and crisis months, and how the game compares. No price data is kept in the project.
- Tests: `node play_test.js [part]`, `node rules_test.js`, `node balance_test.js [runs]`, `node perf_test.js`, `python sound_test.py`.

## Findings
- Rumors used to lean toward a company's hidden good or bad years. Buying on every rumor beat careful research on 69% of 1,000 runs, so the news was telling players what to buy. Without the lean it loses to research on 66%.
- Careful, spread-out investing still usually beats the index fund. Result of 1,000 runs: `evidence/balance-1000-runs.txt`.
- Against real prices, the game's crashes are too sudden and its companies jump too often: `market/compare.md`.

## Next
1. **The crisis model.** `market/crisis-model-unfinished.patch` holds a first, untested attempt. From the top of the repository: `git apply prototypes/small-cap-rooms/market/crisis-model-unfinished.patch`. After it: tune, check that no trick such as selling after a bad month wins, run the balance test at 1,000 runs, and update `market/compare.md`.
2. **A tester's visit.** One was started and stopped before it reported.
3. **By a person:** sound by ear, a real iPhone, Safari.
4. **Licenses:** some data behind `market/model.json` has academic or non-profit terms. Check them before selling the game.
