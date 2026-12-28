<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Camera and touch plan: Small Cap in 3D

"pt" is a screen point (an iPhone is 320 to 440 wide). One tile is one floor square. STYLE.md decides colours, floor plan and people.

## 1. The idea
You look down on your firm like a model on a table: one finger slides it, two fingers zoom and turn it, a tap goes closer. Everything about money stays on flat, still pages with real text. The camera never takes over while you are touching it, and one button always brings you home.

## 2. Camera
Zoom is counted in **tiles across**: how many tiles fit the shorter side of the clear area (the part no bar covers). It works the same on every screen.

| Setting | Value |
|---|---|
| Field of view | 35 degrees, top to bottom; little distortion |
| Start | 12 tiles across, turned 45 degrees (corner view, as today), looking halfway between the middle of the trading floor and the middle of the whole floor |
| Closest | 2.6 tiles: one desk fills about four fifths of the width |
| Farthest | 24 tiles: the floor, 17 corner to corner, plus street all round |
| Tilt | Follows zoom, no control of its own: 36 degrees down at closest, 48 at start, 54 at farthest |
| Move limits | The centre of the view stays on the office floor. From 12 to 24 tiles across, that area shrinks to 2 tiles around the middle. |
| Past a limit | Gives up to 1 tile, or 10% of zoom, then eases back in 0.2 s |
| Dragging | The floor stays exactly under your finger, with no smoothing |
| Momentum | Drag only. Starts above 100 pt/s, capped at 1,500, fades with a 0.25 s time constant, stops below 10 or at a touch. |
| Moves by themselves | 0.4 s, slow at both ends |

**Walls.** The office has no roof. An outer wall that turns to face you sinks to a low kerb in 0.25 s and rises again when it turns away, with a small gap between the two angles so it never flickers. Things on the wall go with it. Street buildings on your side sink too. Tall furniture between you and a focused person or desk goes 75% see-through. Nothing you need is shown only on a wall.

When milestones add wings or floors, the limits grow to fit. Floors above the one you are viewing are hidden.

## 3. Gestures

| Gesture | Result | Exact rule |
|---|---|---|
| Tap | Focus | Moves under 10 pt, lifts within 0.7 s. A longer still press does nothing. |
| One-finger drag | Move | Starts at 10 pt (4 for a mouse), from where the finger is now, so no jump |
| Pinch | Zoom around the point between the fingers | Starts when the gap changes by 10 pt or 6%, whichever is more |
| Two-finger turn | Turn around that same point | Starts at 10 degrees, or 18 if a pinch has begun. Fingers under 40 pt apart cannot turn. |
| Two-finger slide | Move | Always on; joins with pinch and turn |
| Two fingers to one | The other finger carries on dragging | Restarts from where it is; its first 0.08 s is ignored; never counts as a tap |
| Third finger | Ignored | Until all fingers lift |
| Cancelled touch (a call, a system swipe) | Camera stops there | No tap, no momentum |
| Press a button, slide into the world | Button lets go after 20 pt | The world does not move |
| Drag the world onto a button | Camera keeps the finger | The button is not pressed |
| Double tap | Two taps | A special meaning would make every single tap wait |

**Turning is free.** On release within 8 degrees of a 45-degree step, it settles onto that step in 0.2 s. **Start view** restores position, zoom and turn in 0.4 s.

**Skip-ahead.** Any touch stops it, and a tap does nothing more. The same finger may go on into a drag.

## 4. Tap to focus

| You tap | Camera | Card shows | Buttons |
|---|---|---|---|
| Your desk (with or without you at it) | Dips toward it | No card: **the market opens** after 0.25 s | |
| You, away from your desk | 4 tiles across, follows you | "You", what you are doing | Open the market; What you are worth |
| Odette | 4, follows | Name, job, mood, up to two desk notes | Grow the firm |
| Other staff | 4, follows | Name, job, what they are doing, "Costs nothing. Changes no numbers." | |
| Spare desk | 4.5 | Desk notes such as "By the window" | Grow the firm |
| Area, or its empty floor | 8 | Name, and who is there or what opens it | |

- **Hit size:** everything is at least 44 x 44 pt. What is directly under the finger wins. On a near miss the closest wins; ties go person, desk, area. Zoomed out past 18 tiles, near misses go to the area.
- **Person at a desk:** one target. The person wins, and their card includes the desk notes.
- **Aim:** the target sits in the middle of the space above the card. The turn is kept, and focusing never zooms out.
- **Every card** has a Close button and arrows to the previous and next person or desk, all 44 pt.
- **Leaving:** Close, Escape or tapping floor returns to the view you had before. Dragging closes the card and leaves you where you are. Tapping something else goes straight there.
- **After the market**, the camera returns to the view you had before.

## 5. One hand, and everyone

| Need | Answer |
|---|---|
| Zoom and turn with one finger | Four floating 44 pt buttons down the right edge, always there: Zoom in, Zoom out, Turn left, Turn right. A fifth, Start view, floats under them once you have moved. Tap for a step (a third closer or farther, or 45 degrees); hold to keep going. |
| Mouse | Drag moves; wheel or trackpad pinch zooms at the pointer; right-drag or Shift-drag turns |
| Keyboard, office | Arrows move, + and - zoom, Q and E turn, 0 is Start view. Tab steps through people, desks and areas; Enter focuses. |
| Keys kept | Space, N, F, G, T, M, B, S, Enter, Escape. **One change:** left and right arrows no longer open the last company from the office; C does. |
| Reduced motion | Camera and walls jump instead of gliding. No momentum, stretch or shaking. Aims once and does not follow. |
| Screen reader | All menus are real buttons and headings. A hidden list, "In the office", has a button for each target, such as "Odette Finch, analyst, mood 73". News is read politely; sheets take focus and give it back. |
| Text | 16 pt body, 13 pt smallest. Pages and sheets grow to 200%, the office bars to 130%. |
| Colour | Never alone: arrows, + and -, ticks and crosses, or words go with it |
| Thumb reach | Everything used monthly is in the bottom 110 pt. Only sound, worth and news sit at the top. |

## 6. Office screen
**Set by the player: floating buttons, not a menu.** No solid strip at the top or bar at the bottom. The world fills the whole screen, edge to edge, and every control is its own rounded button or pill floating over it with a soft shadow and a solid fill (never see-through behind text). Nothing in the office pops open a list of buttons.

```
390 x 844                                   y       320 x 568
+------------------------------------+      0
| safe area (47)                     |              none
| ($19,926      )     ( Oct, year 9 )|     53       6    two floating pills, 48 tall
| (Cash $2,214  )     ( [===] $25k  )|
|  ( news pill, up to 3 lines ) (snd)|    109       60   only while there is news
|                              ( + ) |                   four 44 round buttons,
|            THE WORLD         ( - ) |                   right edge, gaps 6
|        fills the screen      (turn)|
|                              (turn)|
| (Paused)                    (start)|                   start: only after you move
| (LARK +528%)(FUND +$1,352)(FERN)   |    696      456  floating chips, 44
| (Market)(Grow)(||)(Next month)(>>) |    748      508  five separate buttons, 52 (48)
| safe area (34)                     |    810      none
+------------------------------------+    844      568
```

- Between and around the buttons the world shows, and a drag that starts there moves the camera.
- Key widths: Market 78, Grow 62, pause 48, Next month 114, skip 48, gaps 6. On 320: 60, 48, 44, 92, 44, gaps 4.
- Text: worth 24 pt; cash, date and goal 14; keys 16 (15 on 320). The month's progress is a thin line inside the date pill.
- The focus card floats too, 12 from the edges, above the five buttons, in place of the chips. Its buttons are floating-style buttons as well.
- With nothing owned, the chips become one button: "Pick your first investment".
- "Clear area" for the camera means between the top pills and the chips.
- In Safari, the layout uses the height left between Safari's own bars.

## 7. Trading screens
Flat, full-width pages slide over the world in 0.2 s. Same words, numbers, order and rules as today.

```
MARKET                     COMPANY                    BUY SHEET
+------------------------+ +------------------------+ +------------------------+
| top strip          stay| | top strip          stay| | top strip and page wait|
|[Companies][Fund][Long] | | logo Butterby   [<][>] | +------------------------+
|                    stay| | BTBY, food         stay| |      Buy Butterby      |
|------------------------| |------------------------| | Cash $852. Fee 0.5%.   |
|[BTBY 60.52][GLUG 23.62]| | $60.52        [picture]| | Price $60.52.          |
| up 3.5%     up 7.0%    | | up 3.0% this month     | | [A quarter][Half][All] |
| $1,878                 | | [ chart, 180 tall     ]| |  $213      $426  $852  |
|[VOLQ      ][TNKR      ]| | [1 year][5 years][All] | | [$50]  [$100]  [$250]  |
|        SCROLLS         | | Earned a share | Pays  | |  part shares below     |
|                        | | Hunch, talk, about     | | Keep some cash back... |
|                        | |        SCROLLS         | |                        |
|------------------------| |------------------------| | [       Cancel       ] |
|[Back to office] [News] | | You own 31, $1,878 +147| +------------------------+
|                    stay| | [  Buy  ]   [  Sell  ] |
+------------------------+ | [ Back ] [Next month]  |
                           +------------------------+
```

- **Scrolling:** up and down only, inside pages and tall sheets, and only when content is taller than its space. All 12 companies fit without scrolling at 390 x 844. A row cut in half shows there is more. The office never scrolls.
- **Always in reach:** titles, tabs, Buy, Sell, Cancel and Back never scroll away.
- **Three things scrolling improves:** news is one list instead of numbered pages; a company's notes are stacked instead of flipped by tapping; the year sheet shows every reason instead of dropping some. The chart's range gets three keys instead of one that cycles.
- **Guard:** each new sheet ignores taps for 0.45 s, as today. So does a market page opened by tapping your desk. Taps outside a sheet do nothing.

**Battery.** Pictures drawn each second:

| When | Rate |
|---|---|
| Camera moving | up to 60 |
| Office running | 30 |
| Sheet over the office | 15, so people can react behind it |
| Paused, nothing moving | only on a change |
| A full page, or the game hidden | none |

## 8. Placing a desk
1. In Grow, **Buy for $1,000** closes the sheet. The camera glides to 9 tiles across, over the trading floor. A see-through desk waits on a spot that works.
2. The 6 x 6 tiles show: green with a tick where the desk can go, red with a cross where it cannot. The desk's own tiles, chair included, are brighter.
3. Drag the desk, or tap a tile. It moves tile by tile. **One finger never moves the camera here**; two fingers still zoom and turn. If a second finger lands, the desk stays on its last tile.
4. The chips row gives the reasons, "+ By the window" or "- Next to the loud coffee machine", or "Drag it to a green spot on the floor."
5. Two floating buttons: **Cancel** and **Place for $1,000**. Place is off on red. Nothing is paid until you press it. Arrow keys, Enter and Escape work too.

The clock waits. Afterwards the camera returns to where it was.

## 9. The camera on its own, and the clock

| Event | Camera |
|---|---|
| New person | Glides to them, stays 2 s, returns |
| Milestone opens an area | After any sheet closes, glides there, stays 2.5 s, returns |
| Goal reached | Stays; the sheet speaks |
| Crash | Never moves or shakes; people react after the fact |

**The rule: your finger always wins.** A touch ends a glide where it is, and it does not resume. No glide starts while you touch, within 3 s of a touch, while a card is open, or during skip-ahead. Then the banner says who or what is new, and tapping it goes there. One glide a month at most.

| You are | The month |
|---|---|
| Moving the camera, or reading a card | Runs, as with today's notes. If it ends while your finger is down, it waits for you to lift. |
| Watching a glide or placing a desk | Waits |
| On a page or sheet, paused, or away | Waits, as today |

## 10. First minute
One at a time, in the pill above the chips, never over a sheet.

| Words | Shown | Gone for good |
|---|---|---|
| "Drag to look around. Pinch to zoom." | 1 s after the office first opens | When you do either |
| "Tap a person or desk to go closer. Your desk opens the market." | 3 s after the first is gone | At your first such tap |
| "Turn with two fingers, or use the round buttons." | After you first return from a page or card | When you turn |

Each also leaves after 8 s and may return once, the next time you open the game. On a computer they name the mouse and keys. "Everything waits while you look" moves to the market page's first visit; today's later tips stay.

## 11. Acceptance checks
Run at 390 x 844 and 320 x 568.

1. A 9 pt move lifted at 0.6 s focuses; an 11 pt move drags and opens nothing.
2. After a 200 pt slow drag, the floor point first touched is within 2 pt of the finger.
3. Ten hard flicks each way: the office is still on screen, and the view's centre is on the floor.
4. Pinching fully out shows all four floor corners and street, at any turn. Fully in, zoom is 2.6.
5. A pure pinch turns the view 0 degrees; a pure 30-degree twist changes zoom by under 2%.
6. Lifting one of two fingers moves the view less than 2 pt; the other finger still drags.
7. A third finger changes nothing. A cancelled touch opens nothing and leaves no momentum.
8. Pressing Market and sliding 60 pt into the world opens nothing and moves nothing.
9. Through a full turn, no wall ever stands between the camera and the room.
10. Tapping your desk opens the market; Back restores the earlier view within 1 pt.
11. Every target answers a tap 20 pt from its centre, when no other target is nearer.
12. The round buttons alone reach closest, farthest, a full turn and Start view.
13. A new sheet ignores a tap at 0.40 s and accepts one at 0.50 s. Any touch stops skip-ahead.
14. While placing, one-finger drags never move the camera; Place on red spends nothing.
15. With a page open for 5 s, no 3D pictures are drawn and the month does not advance.
