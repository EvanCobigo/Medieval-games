# Game Brief: Small Cap

## In your words
Build a pixel-art stock market tycoon game as a single web page that plays well on an iPhone, in portrait, with touch controls. THE HOOK: I run a tiny trading firm with $10,000, one rented office, two desks and an old coffee machine. Good trades pay for more desks, staff, better gear and bigger floors, up to a skyscraper trading floor. THE OFFICE: this is the main screen, seen from a slight angle above, like a classic management sim. I place desks, server racks, meeting rooms and a break area. Staff walk around, type, take calls, celebrate wins and panic in a crash. What they do always matches what's really happening in the game. A ticker board on the wall shows live prices. Tapping a desk opens the trading screen. LOOK: cozy 16-bit pixel art with one limited palette, crisp pixels, no blur. City skyline through the windows, day and night light, glowing monitors. Readable pixel font. Original art and names only. CORE LOOP: one trading day lasts about 90 seconds. 1. Morning: read 2 or 3 headlines. Some are rumors, and some are wrong. 2. Market open: buy and sell on a live pixel chart, with pause, 1x and 3x speed. 3. Close: see profit and loss, pay rent and wages, then hire or upgrade. MARKET: 8 made-up companies in 4 sectors, each with its own personality (steady, volatile, hype, cyclical). Prices combine overall market mood, sector trend, company news and random noise. News shifts the odds but never guarantees a move. Include booms, crashes and earnings days. STAFF: analysts (better rumor accuracy), traders (automate simple rules) and a risk manager (limits losses). Each has a wage, a mood and a quirk. A cramped or stressful office makes them worse at their jobs. Later, unlock short selling, borrowing, and buying whole companies. STAKES: rent rises, a rival firm competes with me, and too much debt ends the run. Keep one small bonus for the next run. BUILD ORDER: first make only the small office, 3 stocks, news, buying and selling, one analyst to hire and one extra desk to buy. Save progress automatically. Test that neither buying at random nor holding one stock wins every time. Show me that version and stop for my feedback before adding more.

**Pitch:** Run a tiny trading firm from one cozy room, and read the morning's half-true headlines well enough to outgrow it.

**Genre:** management tycoon

**Controls:** Touch: tap a desk to trade, tap people to ask what they are doing, big buttons for everything else. Keys work too.

**Question:** Is reading the news, trading and growing a tiny office fun for ten days?

**Hooks:** The office acts out the market: every walk, call, cheer and panic comes from the state of the game.

**Intent:** outside the window (runs last many days and save themselves; *you said*)

## Look and references
- Look: cozy 16-bit pixel art, one palette of 32 colours; day, sunset and night are swaps inside that palette; glowing monitors and lit windows. Every figure drawn, no emoji, no plain circles.
- References: classic management sims, for the angled view of a room with its front walls cut away.
- View: 2D isometric · Camera: fixed, slight angle from above, one room filling a phone held upright.

## First minute
Title, one tap. The morning paper shows two or three headlines, the first a good printed report. One tap opens the market and a hand points at the desk. Tapping the desk opens the live chart with today's story under it. Buy. The phone rings, the story turns out true or false, the price moves, and the person at the desk cheers or slumps when you sell.

## Challenge
Rent is due every evening and rises by a quarter every five days, so doing nothing loses. About one report in four and more than half of rumors are wrong. Market crashes can come from day five *(guessed)*. Bills you cannot pay sell your shares cheaply; still short ends the run. After a warning, closing under $6,000 ends it too.

## Core loop
- Read the headlines and decide what to believe.
- Buy and sell on the live chart while the stories are proved true or false.
- Close: see the result, pay rent and wages.
- Hire the analyst or place a desk, which make the next day's decisions better or bigger.

## Goal & fail state
- Reach $15,000, enough to sign for a bigger floor *(guessed)*. The run ends when the bills cannot be paid, or when the firm closes under $6,000 after a warning.

## Features
- [x] A small isometric office with two desks, a coffee machine, windows on the city and a live ticker board
- [x] 3 companies with their own personalities: steady, wild, hype
- [x] 2 or 3 headlines each morning, reports and rumors, some of them wrong
- [x] Buying and selling on a live pixel chart, with pause, 1x and 3x
- [x] A close with profit and loss, rent and wages
- [x] One analyst to hire, with a wage, a mood, a quirk and a judgement on every headline
- [x] One extra desk to buy and place, where the spot matters
- [x] Progress saves itself

## Keep
-

## Avoid
- Real company names, or art from another game
- Blur, or colours outside the palette

## Out of scope
- 5 more companies, the fourth sector and earnings days: grow it
- Traders and a risk manager: grow it
- Server racks, meeting rooms, a break area, bigger floors: grow it
- Short selling, borrowing, buying companies: grow it
- The rival firm, and the bonus kept for the next run: grow it

## Build order
1. The version above, then stop for feedback.

---
**Kill condition:** If choosing which headline to believe is dull after ten days.

**Who it's for / what they feel:** Someone with a phone and ten minutes, who wants to feel clever and cozy.
