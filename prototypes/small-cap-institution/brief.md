<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Small Cap: Institution

Status: in progress, paused on 2026-12-29. Grew from `../small-cap-rooms`, which is unchanged.
Open `index.html` in a browser to play.

After play: "Clients should give you a percentage of your earnings back as money. As you do better and better, they should give a higher and higher percent. make it realistic. I'd like the menu's to be less cartoonish. When hovering over a stock, it should look like a professional menu, providing its all-time history, and small vertical lines that, when hovered, show events that were shown in the news, similar to how stocks work in real life. The building should be considerably larger when scaled, and should resemble a professional institution. Initially you will have to deal with clients coming in and giving them suggestions, but as user progresses, you hire people to do work. You also hire workers that give more and more reputable news and they can choose. There should be three news outlets. All menus should look professional and less cartoonish."

## Built
- Clients pay 5% to 25% of their profit each quarter. The rate follows time in business, yearly return and lead over the market. A loss is earned back before they pay again.
- Plain, professional menus in Inter.
- Hovering a stock opens its whole price history, with a line for each news event.
- Four offices: storefront (12 x 12 tiles), regional office (18 x 18), headquarters (24 x 24), institution (24 x 24, higher walls).
- People come in for advice. Advisers Clara, Dev and Helena can take over.
- Three outlets: The Street Whisper (free), The Market Courier (hire Nora), The Meridian Review (hire Soren).

## Left to do
- `rules_test.js`: 2 of 81 checks fail. Both are new checks: small clients leaving from month 13, and the share being paid only once a quarter. Not yet known whether the game or the check is wrong.
- `play_test.js`: 390x844, wide and quiet still expect the old Clients and News screens (`invite-0`, `ui.stories` as a list). In wide, rumors on the stock chart trip the old rule that no story shows outside News; the rule has to change, since the request asks for them there.
- `play_test.js areas`, wide: a tap on the news floor opens Trading.
- Triangles: 97k at headquarters and 101k at the institution, against a target of 90k.
- Not run on this version: `balance_test.js`, a full `perf_test.js`, `play_test.js` for 320x568, 393x852, 440x956 and side.
- Balance: firms that expand and advise end near $5M in the middle of 150 trial runs. May be too generous.
- Missing: evidence pictures, `evidence/changes.tsv`, a playable link.
