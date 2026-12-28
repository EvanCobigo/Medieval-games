<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Small Cap: Rooms. Rules

All values are starting values. None has been simulated yet.

## 1. The month
The month turns: prices move, bills are paid, stories go to the News desk. The office shows only your money and the unread count. Visit any area or none, then press Next month or let the month run out. An open panel stops the clock. The game opens paused.

|Area|Why go|One decision|
|---|---|---|
|Trading|Your money grows here|What to buy or sell|
|News|Learn why prices moved|None, just read|
|Clients|More fees|Whom to invite|
|HR|Room for client money|Hire or let go|
|Accounts|Goal and bills|What to build|

Trading alone is enough: small clients still come by themselves, as today.

## 2. Where
|Area|Place (tile x,y)|Day one|Improved by|
|---|---|---|---|
|Trading|Trading floor, your desk (3,1)|Desk, price board|Third desk, server corner|
|News|Second desk (1,3)|Desk with papers|Odette|
|Clients|Reception|Front desk|Bram, meeting room|
|HR|Break area|Floor and sign|Posy, her kitchen|
|Accounts|My office|Desk under a dust sheet|Finished office, Mabel|

News is tiles x 0-3, y 3-6; test it before the trading floor. The meeting room opens Clients, the server corner opens Trading.

## 3. News desk
- **A story holds:** month, kind (Market, Company, Industry, Rumor, New, Closed, Startup), headline, the price move that month, one line on what the kind means.
- **How many:** one per event, about 2.5 a month: 1.8 rumors, 0.5 jumps, few others.
- **Kept** 24 months, read or not.
- **Unread:** newer than your last visit. Opening the desk reads them all.
- **Ignored:** nothing bad happens. The count shows 9+ above nine.
- Stories tell what happened, never what comes next. Rumors say they may be wrong.
- **The clock never stops for news.** It pauses once when investments cost you 10% of the firm in a month, without saying why.
- A crash gets no light, sound, people or price board message until its story is read, and only if it is under six months old. All months last equally long.

## 4. Clients
Client money follows your returns and pays 2% a year, in full once half your money is invested. **Small clients** come and go as today. **Invited clients** have names. Two people are interested each quarter; invite one.

||Brings|Leaves after|
|---|---|---|
|Patient|8% of client room|24 months behind the market|
|Demanding|16%|6 months behind|

Inviting costs 1% of what they bring, earned back in six months at full fees. They must fit in the free room, so inviting fills the firm sooner but never makes it bigger. Ten at most. "Behind" is today's test: 2 points a year under the fund, never in the first year.

Names: Agnes Pell, baker. Tom Harrow, farmer. Rosa Lund, dentist. Otto Brandt, clockmaker. Ines Moreau, florist. Walt Pike, plumber. Greta Holm, teacher. Sam Oduya, tailor. Nell Fairley, vet. Hugo Stein, printer. Mina Sato, potter. Carl Voss, butcher.

## 5. HR
|Person|Opens at|Hire|Monthly pay|Client room|Also|
|---|---|---|---|---|---|
|Odette|start|$300|$90|$125,000|Checks rumors a year later|
|Bram|$12,000|$200|$15|$50,000|Two invites a quarter|
|Posy|$15,000|$200|$15|$50,000|Invited clients wait 6 months longer|
|Mabel|$20,000|$300|$20|$75,000|Shows what each holding made this year|
|Idris|$35,000|$500|$30|$125,000|Trading fee 0.4%, not 0.5%|

The last four cost less to hire than today but now draw pay.

**Letting go** costs one month's pay, on a second tap. Their room goes; client money over the limit leaves at 5% of the extra a month. Furniture stays. Rehiring costs full price.

**Odette** marks rumors 12 months old: "This was true" or "Nothing came of it". Their effect on profit is over by then, so it teaches without tipping.

## 6. Accounts
Worth, next goal, this month's four lines, rooms to build. Goals, room prices, opening points and client room stay as today. The meeting room also makes invited clients bring 25% more.

## 7. Pop-ups
One a month at most: the end, year summary, danger, goal. Crash and headline cards go. The year summary gives best and worst holding, without the reason. Arrivals and forced sales are one line in the office.

## 8. Changes to sim.js
Values: value, min, max, step.

1. `S.news`: `{n, month, type, keys, up, moves, text, put, amount}`, `n` counting up, one per crash, jump, wave, news, bust, list and venture event. `news_keep` 24, 6, 60, 6.
2. `S.seen`: highest `n` read. `unread = count(n > S.seen)`. Undo keeps the newer `S.seen`.
3. `newRun` stores the last three months' events plus "Your firm opens today".
4. `marketMonth` keeps the existing `story_true` roll as `real`, hidden in `S.h`, with no new roll. `Sim.stories(S)` returns it only with Odette and `age >= rumor_check`: 12, 12, 24, 1.
5. Delete `feel`, `h.hun`, `view().hunch`, `view().story`, `hunch_*`. They use neither market stream.
6. `S.head` stays for the balance test only. `whyText` drops event texts.
7. `S.staff = {id: {since}}` replaces `S.analyst`; `S.rooms` keeps rooms and furniture. `clientRoom = desks + staff + rooms`.
8. `wageOf(id) = round(id_wage * (1 + bill_rise) ^ full years)`. `billsNow = rent + all wages`. Wages as in section 5: 0 to 300, step 5.
9. `letGo(S, id)` spends `wageOf(id)`, then removes them.
10. `S.walk` (small clients) and `S.book` (`{name, kind, money, behind}`); `S.clients = walk + sum(book)`. Monthly: multiply all by your return. If behind, walk loses 1% and each `behind` rises by 1, else resets to 0; at their limit they leave. Over room, all shrink alike by 5% of the extra. Otherwise, unless behind, `walk += (room - total) * today's rate`.
11. `invite(S, k)`: `money = room * share * (meeting ? reach_meeting : 1)`; `cost = money * reach_cost`, through `spend`.
12. `reach_patient` 0.08, 0, 0.3, 0.01. `reach_demanding` 0.16, 0, 0.5, 0.01. `reach_cost` 0.01, 0, 0.05, 0.0025. `reach_meeting` 1.25, 1, 2, 0.05. `patient_wait` 24, 6, 60, 6. `demanding_wait` 6, 1, 36, 1. `posy_wait` 6, 0, 24, 1. `reach_most` 10, 1, 10, 1.
13. Names are shuffled once from a new stream, `h.rc`. Each quarter takes the next two not in the book.
14. `feeRate(S, i)`: `idris_fee` 0.004, 0, 0.03, 0.0005.
15. `pause_fall` 0.1, 0.02, 0.5, 0.01. Remove `storm_seconds`.
16. New save key: `small-cap-rooms-1`.

**Inviting.** Day one: room 150,000, clients 40,000. A patient client brings 12,000 for $120 and pays up to $20 a month. After a +1% month: book 12,120, walk 40,400 + 3% of 97,480 = 43,324, total 55,444. Without inviting: 43,688.

**Letting go.** Two desks, Odette, Bram: room 325,000, clients 300,000. In year 11 letting Bram go costs $22 and room falls to 275,000. After a flat month, 5% of the extra 25,000 leaves: 1,250.

## 9. Edge cases and tests
- Hiring, building or inviting clears Undo.
- A held company closes: its row says Closed; the reason waits at News.
- Letting Bram go after two invites takes nothing back.

Test:
1. Same seed, same prices as `../small-cap-direct/`, whatever the player does.
2. Careful habits beat the fund on over 55% of seeds, with and without inviting. Middle results stay within 15% of today's.
3. Inviting every quarter ends 0% to 15% ahead of never.
4. Careful trading alone lasts 20 years on over 95% of seeds.
5. Checked rumors join the clue test and predict nothing.
6. No story text outside News, including people's lines and screen reader labels.
7. The four month lines still add up.

## 10. Changed while building
- Rumors no longer lean toward a company's hidden good or bad years (`story_lean` 0, was 0.15). With the lean, buying on every rumor beat careful research on 69% of seeds: the news told players what to buy. Prices for a seed now differ a little from `../small-cap-direct/`; with `story_lean` at 0.15 they are identical, which `rules_test.js` checks.
- Inviting pays less than first planned: patient 2% and demanding 4% of the room, at 2% of what they bring, five clients at most. The first values made inviting double a careful player's result.
