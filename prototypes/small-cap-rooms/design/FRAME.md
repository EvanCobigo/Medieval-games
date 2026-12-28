<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Small Cap: Rooms. What is fixed

This folder starts as a copy of `../small-cap-direct/`, which is now the checkpoint and is never edited. `LOOP.md` is the old loop.

## The owner's request, in their words
"A longer term goal is to download stock data from S&P 500 and Dow Jones and analyze trends, then create a basic AI model that simulated crises, stock shifts according to news data, and adjust stock data accordingly. Also, adjust sound to be less intrusive on ear. Font should be more cartoonish. Update design to be more straightforward. You should need to click on news to check for updates and the game should not tell you which stocks to buy. Create separate areas that coincide with their specific purposes, one for client outreach, one for checking news, one for HR etcetera."

Said earlier and still true: "a game that is also a simulator to practice buying stocks". "Floating buttons not a menu". "The game loop is too complicated". "I want realism". The camera and the people look good, so leave both alone.

## Fixed
1. The office is the way around. Each area has one purpose and one small floating sign. Tap the sign or the area: the camera goes there and that area's panel opens. No menu bar, no menu page. Every area works from the first day.
2. Areas: **Trading desk** (buy and sell), **News desk** (read the news), **Clients** (reach out, client money and fees), **HR** (hire, pay, let go), **Accounts** (what the firm made, bills, tax, goal, rooms to build). Add or drop at most one, with a reason.
3. News is never shown unless the player opens the News desk. The office shows only a count of unread stories. No headline card, no pop-up that gives away a story, no Buy button beside a story. A crash shows as the player's own money falling and as unread news.
4. Nothing tells the player what to buy or sell. No ratings, no picks, no "looks stronger", no default stock offered, no color or order that favors one. Facts about the past and what a term means are fine.
5. Two taps for a trade once the trading desk is open. Undo stays. Next month stays on the office.
6. Simpler than now: fewer numbers on each screen, one job a screen.
7. Same market for the same seed: the number and order of random rolls in `Sim.nextMonth` does not change. New random choices use their own seeded stream. (One value changed since: see RULES.md, section 10.)
8. Player text: short, plain, sentence case, American spelling, no long dashes, no emoji. Up and down always with an arrow or a sign. Text at least 13 px, targets at least 44 px. Works at 320x568, 390x844, 844x390 and 1280x800.
9. Speed: under 100 draw calls, 90k triangles, 4 ms of script a frame.
