<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Small Cap: long-term wealth. Build sheet (first version)

The player approved this plan. The checkpoint in `../small-cap/` must not be touched. This folder starts as a copy of it.

## Who edits what
| Files | Owner |
|---|---|
| `sim.js`, `config.js` | gameplay-programmer |
| `art.js`, `office.js` | technical-artist |
| `game.js` | ui-programmer, once `sim.js` is done |
| `balance_test.js`, `play_test.js` | qa-tester |
| `index.html`, `brief.md`, `BUILD.md`, `assets/`, `evidence/` | the main session |

Nobody edits another owner's file: report what you need. No commits, no new files in this folder; scratch work goes in the scratchpad.

## House rules
- Plain JS, no build step, no libraries, no network. Every file keeps its PROTOTYPE header (new Question line: "Is growing a tiny firm through twenty stormy years, without knowing what comes next, fun?").
- Every tuning value is in `config.js` as `{ value, min, max, step }`. Seeded randomness only for anything that affects the run (seed lives in the save); looks may use the hash in `office.js`. Never `Math.random`.
- Same 32 colours, same font, whole pixels, no emoji. Made-up names only.
- Player text: plain, short words, sentence case. No finance jargon without a plain meaning. No long dashes.

## The feel: a boat in a storm
The player must NOT be able to tell what happens next. They choose how much to put in, how widely to spread it, how much cash to keep and whether to hold on. Afterwards they are told why something happened, so a loss feels like weather and not a cheat.
- No true/false tags, no "improving/weakening" labels, no debt light, no market mood words, no crash warnings, nothing on screen or in the office that hints at the next month.
- Earnings are shown about six months late and are sometimes corrected later. News is vague. The analyst only has hunches ("I don't love this one, but I can't say why.").
- One price for the whole month, so speed never pays.

## Things to trade: 17
Asset index `i`: 0-11 company slots (two per industry, industry = `i >> 1`), 12 `FUND`, 13 `GOLD`, 14 `BOND`. Plus two long shots on offer at a time.

| Industry | Slot a | Slot b | Spare, takes a bust slot after 12 months |
|---|---|---|---|
| Food | BTBY Butterby Bakeries, calm | GLUG Glugwell Drinks, hype | PLMP Plumpy Pickles, calm |
| Tech | VOLQ Voltquill Systems, wild | TNKR Tinkerlight Robots, wild | NIBB Nibblet Games, hype |
| Toys | MPUP Moonpup Toys, hype | LOOP Loopaloo Parks, calm | KITE Kitewhistle, hype |
| Travel | SALT Saltmoor Shipping, calm | LARK Larkwing Balloons, wild | TRAM Tramline & Sons, calm |
| Health | FERN Fernleaf Remedies, calm | MEND Mendwell Labs, wild | BRIS Bristle & Bloom, hype |
| Energy | KETL Kettle & Coal, calm | GUST Gustmill Power, hype | SUNP Sunpocket, wild |

`calm / wild / hype` is internal: it shapes numbers and may show only as a mild one-line description of the company. If both an industry's spare and slots are used up the slot stays closed.

- **FUND** follows 50 mostly unseen firms, about 8% a year in total. **GOLD** drifts slowly, tends to rise in crashes, pays nothing. **BOND** has a fixed price, pays about 4% a year.
- **Long shots:** tiny startups. Put money in once, locked 3-7 years (the length is not told exactly: "a few years"). Most sink, a few pay 10x or more. Average return a little above the fund, typical return zero. At most 10% of net worth per offer. An offer stays about 6 months, then another replaces it.

## Money
Market numbers: see `config.js`; they were tuned by `balance_test.js`.

| | |
|---|---|
| Start | $10,000 cash, two desks, $40,000 of client money, 240 months from January of year 1 |
| Trading fee | 0.5% each way (companies, fund, gold); bonds none |
| Tax on gains | 35% under 12 months, 15% from 12 months. First in, first out. Withheld at the sale. Losses carry forward |
| Dividends | companies and fund every 3 months, 15% tax. One switch reinvests them all, no fee |
| Cash | earns 2% a year |
| Rent | $60 a month; rent and wages rise 4% each January |
| Analyst | $300 to hire, $90 a month. Gives hunches (right about 55-60% of the time, never certain, rolled once and stored) and 125k client room |
| Desk | $1,000 for one extra desk. 75k client room each. There is NO limit on how much stock you can hold |
| Client fee | 2% a year of client money, paid monthly, only on the share of your own money that is invested (cash does not count, so sitting in cash earns no fees) |
| Client money | moves with your monthly investing return, and drifts toward its room by your last 3 years against the fund: behind by over 2 points -1% a month; within 2 points, 1% of the empty room; ahead by 2+, 3%; by 4+, 5%. First 12 months 3% |
| Goals | $25k, $100k, $1M, $10M net worth, each once. Offices come later, so the last two are shown but out of reach |
| Ends | bills unpaid after shares are force-sold; or net worth under $4,000 for 12 months running (warning from $6,000, with a countdown under $4,000); or month 240, a proper finish |

## The state `S` (plain JSON, v 2) and what is public
UI and office read only what is listed here. Hidden company state sits under `S.h` and is read by nobody outside `sim.js`.
```
S = { v:2, seed, h:{...hidden...}, month:0..240, phase:'month'|'over'|'done', why:'bills'|'poor'|null,
  cash, clients, rent, wage,                       // rent and wage: this year's monthly figures
  co: [12 x { key:'BTBY'|..., gone:false|months }],// which company sits in the slot
  p: [15 prices], prev: [15 prices last month],
  hist: [15 arrays of month-end prices, oldest first, starting 60 months before the run],
  lots: [15 arrays of [shares, cost per share, month]],
  offers: [2 x { key, name, text, until } or null], ventures: [{ name, put, month }],
  reinvest: true, desks:[{x,y}], analyst:null|{ mood, since },
  worthLog:[net worth each month], youLog:[], fundLog:[],   // return indexes, start 1
  best, goals:[bool x4], trades, crash:0..n (months since a crash began, 0 = none, at most 6),
  low: months under the floor, news:[newest first, max 12, { month, i, sector, text }] }
```
## `Sim` functions the UI and office use
```
newRun(seed) -> S                    nextMonth(S) -> events (pays this month's bills, moves on, new prices)
info(S,i) -> { key, name, kind:'stock'|'fund'|'gold'|'bond', industry, about, gone }
view(S,i) -> { ...info, p, month:change, year:change, hist, bars:[{year, eps, corrected}] (late, up to 6), owes (text, late),
               pays (yearly dividend %, 0 if none), lastPaid, story:{ text, month }, hunch: text|null,
               shares, value, cost, gain, held (months, oldest lot), monthsToLow }
quoteBuy(S,i,dollars) -> { shares, fee, cost }      buy(S,i,dollars) -> same | null
quoteSell(S,i,part 0..1) -> { shares, gross, fee, tax, get, taxLater, monthsToLow, gain }   sell(S,i,part) -> same | null
maxVenture(S)   venture(S,k,dollars) -> bool        setReinvest(S,on)
worth(S)  invested(S)  holdings(S) -> [i sorted by value]  goalNext(S) -> { n, target, from }
clientRoom(S)  feeNow(S) (monthly)  billsNow(S)  runway(S) (months of bills the cash covers, fees included)
yearReport(S) -> { year, worth, worthFrom, you, fund (returns this year), youAll, fundAll (yearly averages), dividends, fees, bills, tax, best:{name,gain}, worst:{name,gain}, why:[1-2 plain sentences] }
hire letGo buyDesk canPlace blocked path comfort comfortSum analystDesk GRID COFFEE FIXED DOOR ANALYST COMPANIES  (kept from the checkpoint)
```
`FIXED` tiles are now: coffee machine 0,2; cabinet 0,0; water cooler 5,0; plant 5,1. "By the window" is only for desks with x <= 1 (the right-hand window goes).

Events, in order they should be shown: `{ type, text, i?, amount?, stop? }`. `stop:true` ends fast forward. Types: `bills`, `div`, `news`, `wave` (an industry is hit or lifted, tells why), `jump` (one company, tells why), `crash`, `bust`, `list` (a new company), `venture` (a long shot ends), `offer`, `forced`, `warn`, `goal` (n), `year` (report), `over`, `done`. Aim for at most about 5 stops a year; ordinary news never stops.
Player actions must never use the market's randomness: the same seed gives every player the same market.

## `Art` and `Office` additions the UI uses
```
Art.logo(key) -> 16x16 sprite          Art.product(key) -> 48x32 sprite      keys: all 18 companies, FUND, GOLD, BOND, SHOT
Art.ICON.* : keep all, add next, market, grow, basket (names as needed, list them in your report)
Office.draw(S, { t, k, sel, ghost })   k: 0..1 through the month. sel: asset index shown on your desk's monitor
Office.update(S, dt, real, busy)       as now
Office.visit('post' | 'courier')       one visitor at a time, about 5 s, ignored if one is there
Office.coins(n)                        coins pop from your desk; n up to 14
Office.redo()  Office.layout(top, bottom, share)  react cheer pick tileAt deskAt money  (kept)
```
**Light:** one slow cycle a year: spring morning, summer noon, autumn golden, November to January night with lit windows and shops. On fast forward a full cycle never takes under 12 s (ease the light, never jump or flash).

## Settled after the test runs
- Dividends follow old, imperfect reports slowly, and pages print them as a rough whole percent. When they followed live profits, "Pays x%" gave the hidden price mood away and beat research in 3 runs of 4.
- Half of every crash is permanent, the fund is rougher, and price moods fade slower, so waiting for a bargain is no sure win.
- All long shots together are capped at 30% of net worth.
- A new sheet ignores taps for under half a second (`tap_guard`), longer while someone keeps tapping.
- A jump whose reason does not fit the month's move no longer stops the clock.
- `config.js` holds the final numbers.
