<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Small Cap, the simpler loop: builder's notes

Status: approved by the owner and built. Changed while building: months are never cut short by a pop-up; a December crash or goal goes into the year summary; reading companies is no longer required to beat the same mix unread (see `brief.md`). The checkpoint `../small-cap-3d/` is never edited.
The game-designer agent could not start (a script its setup runs needs approval), so the main session wrote this to the same brief.

**The loop:** read one headline, make one decision, watch what happens, grow the office.

## Measured in the checkpoint
Five full 240-month runs through the real screens, one sell and two buys each January: 5 taps a trade by the menus (a tester who used the shortcuts averaged 3.4), 662 to 673 taps a run (240 of them Next month), 44 to 60 full pop-ups, 568 to 606 banners, up to 6 interruptions in one month.

## The month
1. The month turns. `Sim.nextMonth` runs once. The headline card appears, and "This month" counts up over the month.
2. A month lasts 6 s (`month_seconds`). In the six months after a crash it lasts 10 s.
3. The game waits for a tap only after: a crash, a firm you own closing, a jump in something you own, or an industry move that hits something you own. Over 200 simulated runs that is 67 of 240 months. Everything else runs on.
4. Next month ends a month at once. Holding it skips ahead, one month a second, until the next headline that waits. Opening any page or sheet stops time.

Office at rest: net worth, this month, date, next goal, the headline card, Trade, Grow, Next month, and the round camera and mute buttons.

## The one headline, first match wins
1 crash. 2 a firm you own closed. 3 a jump in something you own. 4 an industry move that hits something you own. 5 a rumor about something you own. 6 a jump elsewhere. 7 an industry move elsewhere. 8 a rumor elsewhere. 9 a new long shot or a new firm on the market. 10 "A quiet month."
Ties: the one with the most of your money in it, then the biggest move. The rest is not shown, but price changes are always in the list.
Average months a run that each leads (200 runs, fund plus five companies): 2.9, 0.7, 45, 18, 90, 22, 2, 38, 5, 12.

The card: logo, headline in plain news words, this month's price move, and one fact (last reported profit up or down, or "Deep in debt" when it owes more than 1.4 years of profit). Rumors start with "Rumor:". The buttons are Buy, and Sell if you own it. All of it is already known and already in the price. Nothing speaks of the future.

## Trading
- Trade opens the list. Each row has its own Buy button, and a Sell button if you own it. Two taps from the office. From the headline card, one.
- Sizes: Small 5%, Medium 10%, Large 25% of net worth, rounded to a tidy number, or All. Remembered in the save. Default Small. A buy is never more than your cash. If a sale would leave less than half a slice, it sells the lot.
- A Sell button shows what you get after fee and tax (`quoteSell(...).get`). A Buy button shows what leaves your cash.
- The list order is fixed while the list is open, so no button moves under your thumb: what you own first by value, then fund, bonds, gold, companies, long shots. A 0.45 s guard on each row after a trade stops double taps.
- Undo: a copy of the state from before the last trade, kept until the next trade or month. Prices do not move inside a month, so it gives nothing away.
- Long shots are two rows in the same list: 3 to 7 years locked, most lose everything. At most 10% of net worth in one and 30% in all, as now. Once bought they show "Locked", with no Sell.
- A tap on the row opens it in place: chart, figures, and a plain explanation of any term you tap. "All about" leads to the full page.
- At 320 points wide: logo 32, text 124, two buttons 58 by 48, rows at least 64 high.

## This month
`made = worth(now) - worth(at the end of last month)`. No money comes in from outside, so everything is inside it. Four lines that must add up to it: investments (prices, dividends, interest, long shots), client fees, rent, wages and office, tax and trading fees. The month a room is bought shows "after $1,000 for a desk". Buying a share costs only its 0.5% fee. Before the month turns, the pill shows trades made since then as part of the new month.

## Pop-ups
At most one a month: the end, then the year summary, then a crash, a warning, a goal. In a December crash or goal, the summary takes that as its title and adds one line. Year summary: what you made this year, you against the fund, best and worst, the year's crash if any, progress to the goal, and one line on why. Everything else is the headline or something seen in the office.

## Growing
Odette and the third desk are open from the start. The rest open at the net worth in `LOOK.steps`, are bought in any order from Grow, and are placed by themselves. Prices and room are starting values in `config.js`: Bram $1,000 and $50,000 of client room. Posy $1,200 and $50,000. Mabel $1,600 and $75,000. Your office $2,000 and $100,000. Idris $2,800 and $125,000. Meeting room $4,000 and $200,000. Finishing touches $6,000 and $300,000. Grow shows the next step first, with its price and the most it can earn a month (room x 2% / 12).

## sim.js and config.js changes
1. `tax_short` and `tax_long` both 0.20.
2. Mood and comfort removed. `hunch_mood` goes, and `hunch_right` stays at 0.8.
3. `reinvest` always on.
4. `S.rooms`, `buyRoom`, room counted in `clientRoom`; desks placed on fixed tiles.
5. `S.h.last month's parts` for the four lines.
6. Events for rumors, jumps and industry moves carry `up`. New headline words. The number and order of random rolls must not change, so a seed stays the same market.
7. New save version and new key, `small-cap-direct-1`.

## What the balance test already says (scratch copy, 300 runs a habit, whole firm)
| Habit | Middle result | Beats the fund |
|---|---|---|
| Researched spread | $212.1k | 75% |
| One headline, patient, 5% slices | $180.1k | 65% |
| Fund only | $138.1k | - |
| Obey every headline, from the fund | $114.1k | 40% |
| Do the opposite, from the fund | $75.8k | 24% |
| One random stock | $3.8k | 21% |
| Constant trading | $1.7k | 2% |

Before release: run the full test at 1,000 runs with bought rooms for every habit, keep the headline habits in it, and require that patient headline play beats the fund on more than 55% of seeds and that obeying or opposing never beats careful investing.

## Edge cases
No cash: Buy buttons go grey and say "No cash". A closed firm: its row says "Closed", no buttons. Under $20: a buy uses all your cash. Forced sale for bills: becomes the headline. Month 240: the end, no other pop-up. Text at 200%: pages scroll as one piece, as now.

## Moments that need a sound
Tap, buy, sell at a gain, sell at a loss, undo, month turns, year end, goal, crash, hire, room or desk arrives, typing, phones, footsteps, quiet office and street, tense version for six months after a crash.
