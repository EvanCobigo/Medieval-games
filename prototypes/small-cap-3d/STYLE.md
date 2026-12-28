<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Style plan: Small Cap in 3D

## 1. The look
A small corner office seen from above, like a tidy wooden model with the front and right walls lifted off. Everything is a chunky, flat-shaded shape in one warm palette, with soft shadows and sun through big windows. The room starts half empty and slightly sad, and ends up full, lit and lived in.

## 2. Palette: 23 colours
Everything uses these: objects, light, people and menus.

| Name | Hex | Used for |
|---|---|---|
| Ink | #1E2233 | Main text, top bar, charts, screens, black hair |
| Night | #34426B | Evening sky, dark buttons, far towers at night |
| Slate | #5F6B80 | Road, metal, server floor |
| Mist | #BCC6CC | Pavement, grey hair, quiet text on dark, disabled buttons |
| Paper | #FFFAF0 | Cards, paper, shirts, dust sheets, snow |
| Cream | #F5E6C8 | Menu background, upper walls, sunlight |
| Sand | #E0BC88 | Floorboards, normal buttons, skin 2 |
| Oak | #B67E4B | Desks, rails, skin 3 |
| Chestnut | #8A5536 | Darker wood, skin 4 |
| Walnut | #633D27 | Second text colour, tree trunks, brown hair, skin 5 |
| Umber | #35231E | Shoes, dark hair, deep gaps |
| Blush | #F2C3A0 | Skin 1, spring blossom |
| Brick | #B5352A | Down on light, Sell, brick buildings, doormat |
| Coral | #FF9A80 | Down on dark |
| Orange | #E8763A | Odette's hair, autumn leaves |
| Gold | #F6C04A | Warnings, goals, lamps, lit windows |
| Leaf | #5FA35C | Plants, grass, Buy and Next month |
| Pine | #174A40 | Up on light, lower walls |
| Mint | #B4F0BE | Up on dark |
| Teal | #2F8C86 | Odette's jumper, meeting room carpet |
| Sky | #8CC7DE | Day sky, glass, water |
| Blue | #3F78A8 | Shopfronts, cars, office chairs |
| Plum | #7A3F63 | Rug, one car, clothes |

**Allowed text pairs (contrast).** No other pair may carry text.

| Background | Text allowed |
|---|---|
| Paper | Ink 15.1, Walnut 9.0, Pine 9.6, Brick 5.7 |
| Cream | Ink 12.7, Walnut 7.6, Pine 8.1, Brick 4.8 |
| Sand | Ink 8.7, Walnut 5.2, Pine 5.6 |
| Ink | Paper 15.1, Cream 12.7, Mist 9.0, Gold 9.4, Mint 12.1, Coral 7.6 |
| Night | Paper 9.4, Cream 7.9, Mist 5.6, Gold 5.8, Mint 7.5, Coral 4.7 |
| Leaf, Gold | Ink 5.1, 9.4 |
| Brick | Paper 5.7 |
| Mist | Ink 9.0, Walnut 5.4 |

**Up, down, warning.** Up is always the pair with more contrast: Pine against Brick on light, Mint against Coral on dark. That difference survives without colour. Up also has ▲ and +, down has ▼ and −. A warning is a Gold pill with Ink text and "!".

## 3. Shapes
One tile is 1 unit, about 1 metre.

| Thing | Size (wide × deep × high) |
|---|---|
| Desk | 1.8 × 0.8 × 0.75, across two tiles |
| Chair | 0.9 × 0.6, seat 0.35, back 0.75, wide enough for a 1-wide person |
| Person | 1.5 high, 1.0 wide, 0.6 deep, everyone |
| Outer wall | 3.0 high, 0.2 thick |
| Inner screen | 2.1 high: solid to 0.9, then glass |
| Big window | 1.7 wide × 1.9 high, sill at 0.7 |

- **Edges:** one 0.03 flat bevel on things people touch: desks, chairs, counters, cars. No bevels on walls or buildings.
- **Round things:** 6 sides for small items, 8 for cups, stools and trunks, 12 for the round table and clock.
- **Push:** thick legs, thick tabletops, big screens and mugs. Nothing thinner than 0.04. Nothing perfectly straight on personal items: papers, books and lamps lean 2 to 8 degrees.

| Budget | Triangles |
|---|---|
| Person | 300 (up to 8 in view: 2,400) |
| Desk with everything on it | 900 |
| Chair | 200 |
| Other furniture | 150 to 600 each |
| Walls, floors, windows | 6,000 |
| All furniture, full office | 45,000 |
| Street, trees, cars | 25,000 |
| Skyline | 6,000 |
| **Whole view** | **under 90,000, hard limit 150,000** |

Draw calls stay under 100 with shadows included: people 16, furniture 30, room and glass 10, outside 20, the rest spare. Each person is one mesh. Colour sits on the vertices. There are no picture files; the wall price board is drawn live.

## 4. Light
One sun casts shadows. It always comes from the front left, so tops are brightest, fronts are mid and right sides are darkest. Soft sky light fills the rest. Shadow edges are about 0.1 units wide, and shadows are never darker than 55% of the lit colour.

One cycle a year, blended slowly:

| Season | Sun | Height | Fill | Mood |
|---|---|---|---|---|
| Spring morning (Mar to May) | Cream, 90% | 40° | Sky over Sand | Fresh, long window patches |
| Summer noon (Jun to Aug) | Paper, 100% | 62° | Sky over Cream | Bright, short shadows |
| Autumn gold (Sep to Nov) | Gold with Cream, 90% | 30° | Blush over Oak | Honey light deep into the room |
| Winter evening (Dec to Feb) | Sky, 35% | 45° | Gold inside, Night outside | Lamps and windows glow |

- **Always readable:** the office floor never drops below 60% of its summer brightness. Only the street goes dark.
- **Lamps:** glowing shapes with painted pools of light on the floor, not extra lights.
- **After a crash:** light dips 15% and cools for four seconds, the price board gets a Brick band, then all returns to normal.
- **After a good month:** light warms by 8% for two seconds.
- Both start only once the month's result is on screen. The sky never carries a hint.

## 5. People
**Set by the player: everyone is 1.5 units tall and 1 unit wide, with very little detail to their features.** This replaces the earlier builds and faces.

- Same size for all: 1.5 high with hair, 1.0 wide with arms, about 0.6 deep. Chunky toy figures: one big head block, one body block, two stubby arms, two short legs. No neck, hands, fingers, feet, ears, nose, mouth or brows.
- The face is two small Ink dots and nothing else. Clothes are flat colour, with at most one plain shape on top (a tie, a skirt, a pair of headphones).
- They are told apart by hair shape and big blocks of colour, not by size.

| Who | Job | Look |
|---|---|---|
| You | Runs the firm | Skin 2, brown side-swept hair, Paper shirt, Brick tie, Brick chair |
| Odette Finch | Analyst, goes by feeling | Skin 1, big Orange bob, Teal jumper |
| Bram Tulley | Front desk, answers every call as if it were the mayor | Skin 4, black flat-top, Blue suit |
| Posy Lindqvist | Errands and kitchen, never walks slowly | Skin 1, two black buns, Gold dungarees |
| Mabel Okoro | Bookkeeper, refuses to sit | Skin 5, grey top bun, Plum skirt |
| Idris Vane | Looks after the servers and talks to them | Skin 3, dark cap of hair and beard block, Slate hoodie, Gold headphones |

Test: at 40 pixels high, all six can be told apart. Post and courier visitors share one body with a Blue cap.

| Pose | Reads as |
|---|---|
| Sit | Upright, slow breathing, feet flat |
| Type | Forearms bounce in turn, head slightly down |
| Walk | Four-beat stride with a small bob; Posy's is faster |
| Phone call | One hand to ear, other hand waving, short pacing |
| Coffee | Both hands on the mug, one lean back |
| Cheer | Both arms up, one hop, chair rolls back |
| Slump | Head and shoulders drop, arms hang |
| Startled | Jump back, arms out, "!" bubble |

Mood never uses the face.

## 6. The office
A ground-floor corner building. The left wall (x = 0) and back wall (y = 0) stand. The front and right sides are cut away to a 0.15 edge. If the player turns the view, any outer wall between camera and room drops to that edge too.

```
        x 0  1  2  3  4  5 | 6 | 7  8  9 10 11
y 0       C  .  .  .  .  W | L | B  .  h  .  P    my office
y 1       .  .  .  1  1  P | . | .  .  E  E  .
y 2       K  .  .  h  .  . | . > .  .  .  .  .
y 3       .  2  2  .  .  . | . | .  A  .  .  F
y 4       .  h  .  .  .  . | . | .  .  .  .  .    aisle
y 5       =  .  .  .  .  . | . | .  h  V  h  .    meeting room
y 6       .  .  .  .  .  .   . > .  M  M  M  .
y 7       .  .  .  .  .  .   . | .  h  .  h  .
y 8       .  .  .  h  .  .   .   .  .  .  .  .    aisle
y 9     D .  .  .  R  R  .   .   U  U  Z  .  S    break | servers
y10       u  .  .  .  .  .   .   .  .  .  h  S
y11       P  s  s  .  .  P   h   T  h  .  .  X
```

`.` floor, `h` chair, `P` plant, `>` doorway, `D` street door in the left wall, `=` way into the trading floor. The line at x 5 and 6 is a change of floor, not a wall.

| Area | Tiles | What is in it | Floor |
|---|---|---|---|
| Trading floor | x 0 to 5, y 0 to 5 | C cabinet, K coffee machine, W water cooler, plant, 1 your desk, 2 second desk, price board on the back wall | Sand boards, Plum rug |
| My office | x 7 to 11, y 0 to 3 | E big desk, B bookcase, A armchair, F safe | Oak boards |
| Meeting room | x 7 to 11, y 5 to 7 | M table, four chairs, V whiteboard | Teal carpet |
| Reception | x 0 to 5, y 7 to 11 | R front desk, s sofa, u umbrella stand | Sand boards, Brick mat |
| Break area | x 6 to 9, y 9 to 11 | U counter with kettle, Z fridge, T round table, two stools | Cream and Mist checks |
| Server corner | x 10 to 11, y 9 to 11 | S racks (1.4 high, so they hide nothing), stool, X parts crate | Slate tiles |
| Aisles | x 6; y 4, 6 and 8 | L Mabel's standing desk; she stands at (6,1) | Sand boards |

- **How people get in:** street door (0,9), up the left side of reception, across the aisle at (0,6), then into the trading floor at (0,5) between two low brass posts. The rules always keep that route open. The other open edges are shortcuts.
- **Reach:** every seat and work spot has a path. Chairs never block, as in the rules today.
- **Windows:** three on the left wall beside the trading floor, two in reception either side of the door, and one wide one in the back wall of my office. The back wall by your desk has the price board and no window, so "By the window" is true only where the rules say it.
- **Walls:** Cream above, Pine panel to 0.9, Oak rail. My office and the meeting room have glass screens.
- **Your desk** for work stays on the trading floor, because the rules put it there. You walk to my office to think, take calls and read the yearly report.
- The coffee machine rattles and steams. The kettle in the break area is silent.

## 7. How it fills up
**Day one:** you, a tortoise, two desks, coffee machine, cabinet, cooler, plant and price board. My office has a desk under a dust sheet. The meeting room is tape on the floor. Reception is boxes and a bell. The break area is a kettle on a crate. The server corner is one small box with a blinking light.

| Step | Runs that see it | What arrives |
|---|---|---|
| Hire Odette | Your choice | Odette, a green lamp, paper stacks on her desk |
| Buy the third desk | Your choice | The desk, two screens, the rug rolled out |
| $12k | 98%, month 22 | **Bram**, front desk, sofa, mat |
| $15k | 98%, month 38 | **Posy**, kitchen counter, fridge, table |
| $20k | 97%, month 58 | **Mabel**, standing desk, ledger shelf on the wall |
| $25k, first goal | 96%, month 73 | My office finished, first gold plaque |
| $35k | 93%, month 95 | **Idris**, server racks |
| $50k | 89%, month 121 | Meeting room finished |
| $75k | 80%, month 153 | Brass lamps, wall art, more plants, a gold frame on the price board |

Steps happen after the month's result. What has arrived stays, even if your worth falls. Odette alone can leave, by today's rules.

Arrival message: "Bram Tulley has joined to run the front desk. He costs you nothing and changes no numbers."

**Later, not in the first version:** $100k a new wing on the empty lot to the right (this version shows a plaque only), $200k a second floor, $500k a roof garden, $1M the tower next door.

## 8. Street and skyline
- **Street:** a road and pavement along the left and back, with a crossing at the corner. Eight low shopfronts opposite, built from three shapes in different colours. Trees, lamps, benches, two cars and a bus. The right side is a grassy empty lot with a fence.
- **Skyline:** two rings of plain boxes. The near ring has window strips. The far ring is flat shapes fading into the sky colour.
- **Cheap:** copies of a few shapes, no shadows beyond the pavement, nothing outside moves except vehicles.

| Season | Trees | Street |
|---|---|---|
| Spring | Blush blossom | Leaf grass |
| Summer | Leaf, fuller | Awnings out |
| Autumn | Orange and Gold | Leaves on the pavement |
| Winter | Bare, Paper caps | Snow on roofs, Gold windows |

## 9. Menus
- **Font:** `ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`. Numbers are equal width.
- **Sizes:** net worth 30 bold, screen title 22 bold, price 28 bold, body 16, buttons 17 semibold, small labels 13. Nothing smaller.
- **Colours:** Ink top bar, Cream page, Paper cards. Menus never change with season or crash.
- **Corners:** cards 16, buttons 14, logos 10, pills fully round.
- **Panels:** flat fill, 16 inside, 12 apart, one soft Ink shadow at 12%. No outlines, no see-through panels behind text.
- **Buttons:** at least 48 high. Sand for normal, Leaf for Buy and Next month, Brick for Sell, Mist for disabled. Pressed: 2px down and slightly darker.
- **Charts:** Ink card, 2.5px line with rounded joins, 15% fill beneath. Mint if up over the shown time, Coral if down, with ▲ or ▼ beside the figure. Dotted Gold line marked "Paid". Three faint Slate guide lines, labels in Mist.
- **Logos:** flat vector icons on a rounded square, at most three colours plus the tile, no outlines, no letters, clear at 32px. The company page shows the same icon at 96px in place of the old product picture.

| Name | Drawing | Tile |
|---|---|---|
| Butterby Bakeries | Round bun, melting butter square | Brick |
| Glugwell Drinks | Tilted bottle, three bubbles | Night |
| Voltquill Systems | Quill with a zigzag shaft | Ink |
| Tinkerlight Robots | Square robot head, bulb on top | Plum |
| Moonpup Toys | Puppy curled into a crescent | Night |
| Loopaloo Parks | One track loop, one small cart | Sky |
| Saltmoor Shipping | Broad cargo boat on one wave | Blue |
| Larkwing Balloons | Striped balloon with two small wings | Sky |
| Fernleaf Remedies | Fern curling out of a bottle | Cream |
| Mendwell Labs | Flask with a sticking plaster | Plum |
| Kettle & Coal | Kettle on three coals | Umber |
| Gustmill Power | Windmill on a round hill | Sky |
| Plumpy Pickles | One very fat pickle | Gold |
| Nibblet Games | Game piece with a bite missing | Teal |
| Kitewhistle | Kite with a whistle on its tail | Blue |
| Tramline & Sons | Tram front, two round lamps | Pine |
| Bristle & Bloom | Toothbrush with a flower head | Blush |
| Sunpocket | Half sun rising from a pocket | Orange |
| Whole Basket Fund | Basket with four coloured shapes | Cream |
| Gold | Two stacked bars and one on top | Ink |
| City Bonds | Town hall with a ribbon seal | Mist |
| Long shots | Paper boat on a tall wave | Night |

All long shots share the paper boat. Their names do the joking.

## 10. Never
- Never hint at the next month through light, weather, faces or poses.
- Never use pixel art, a pixel font, picture textures or anything loaded from another site.
- Never use a real brand, a real person or a look taken from another game.
- Never use a colour outside the palette, or a text pair not listed.
- Never show up or down by colour alone.
- Never place new furniture on the 6x6 trading floor, except the third desk the player buys.
- Never let a wall, bubble or lamp hide a person the player has tapped.
- Never put blur, glow, grain or tilt behind text.
- Never flash the screen. Crashes dip and recover.
- Never suggest that Bram, Posy, Mabel or Idris change the numbers.
