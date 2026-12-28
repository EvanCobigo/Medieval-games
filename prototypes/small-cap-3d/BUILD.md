<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Small Cap 3D: build sheet (first version)

The player approved the plan with three changes: **floating buttons, not a menu**; **people 1.5 units tall and 1 unit wide**; **very little detail to their features**. Those are written into STYLE.md section 5 and CONTROLS.md section 6 and win over anything older.

First version: the new office, five staff, the camera, working trading screens. Not in it: new wings and floors ($100k shows a plaque only).

## Who edits what
| Files | Owner |
|---|---|
| `sim.js`, `config.js` | nobody. Byte-for-byte copies of `../small-cap-wealth/` |
| `look.js`, `models.js`, `world.js` | technical-artist |
| `camera.js`, `icons.js`, `ui.js`, `game.js`, `style.css` | ui-programmer |
| `play_test.js`, `perf_test.js` | the checkers |
| `index.html`, `vendor/`, `assets/`, `evidence/`, `*.md` | the main session |

Need something from another owner's file: report it. No commits. Scratch work goes in the session scratchpad. `../small-cap-wealth/` and `../small-cap/` are never edited.

## House rules
- Plain scripts, no build step, no network at all. Opens from `file://`. `THREE` is a global (0.187.0) with `mergeGeometries` and `mergeVertices` added.
- Each file starts with the PROTOTYPE header (copy the three-line Question/Date header style from `index.html`, as `//` comments).
- `config.js` cannot change, so every new visual or control number goes in `look.js` as `window.LOOK = { name: { value, min, max, step } }`, plus `LOOK.C` (the 23 palette colours by name).
- Looks may use a small seeded hash. Never `Math.random` anywhere. Nothing here may change `S`; only `Sim` functions do, called by `game.js`.
- Player text: plain, short words, sentence case, no long dashes, no emoji. Nothing may hint at the next month.

## Coordinates
1 unit = 1 tile. World x = tile x, world z = tile y, up = +y. The office floor is x 0..12, z 0..12, top at y = 0. The middle of tile (3,1) is (3.5, 0, 1.5). The rules grid is tiles 0..5 of both. Outer walls: left x = 0 and back z = 0 (tall), right x = 12 and front z = 12 (always a low edge). Start view: from the front right corner, looking toward (0, 0).

## `World` (technical-artist), used by `game.js` and `camera.js`
```
World.init(canvas)                  makes renderer and scene. World.scene, World.renderer
World.size(w, h, dpr)               css size; dpr capped by LOOK
World.reset(S)                      everyone and everything where the state says, no walking
World.sync(S) -> [arrival]          call after any change to S. Moves the office on to match. arrival = { kind:'person'|'area'|'desk'|'plaque', id, name, text, pos:{x,z} }
                                    Steps follow S.best (never undone), S.analyst, S.desks, S.goals. First sync after reset returns only what is new since then.
World.update(dt, S, { k, fast, quiet })   k 0..1 through the month; dt 0 when the world should stand still; quiet = reduced motion
World.render(camera)
World.view(yaw, focusPos|null)      every frame: sinks walls that face the camera, makes tall things in front of focusPos 75% see-through
World.targets() -> [{ id, kind:'me'|'person'|'desk'|'area'|'pet', name, job, doing, desk, open, pos:Vector3, r, h }]
                                    ids: 'me','odette','bram','posy','mabel','idris','post','courier','nickel','desk0..2','area-floor','area-office','area-meeting','area-break','area-reception','area-servers'
                                    pos is live (feet), r and h bound it. doing = one plain sentence ("On the phone with a supplier."). open = false plus doing for an area not finished yet ("Opens when the firm is worth $50,000.")
World.hit(raycaster) -> id | null   what is exactly under the finger, floor areas last
World.tileAt(raycaster) -> { x, y } | null   rules-grid tile for placing a desk
World.ghost(S, { x, y, ok } | null) see-through desk and green tick / red cross tiles (World asks Sim.canPlace)
World.react(kind, info)             kind: 'buy','gain','loss','good','bad','crash','goal','shot','div','desk','hire'. Whole office reacts, after the fact
World.say(id, text, icon, secs)     a small bubble over a person: World gives the text and position, the page draws it (below)
World.bubbles() -> [{ id, text, icon, pos:Vector3 }]    icon only, or 'alert','coin','phone','cup','zzz','leaf','box','letter'
World.visit('post' | 'courier')     World.coins(n)
World.busy() -> bool                true while anything is moving, so the page can draw only when needed
World.stats() -> { calls, triangles }
```
The walk grid is the 12x12 map in STYLE.md section 6 with `S.desks` and what has arrived so far. Paths never go through furniture. Which seat Odette has: `Sim.analystDesk(S)`. Your desk is `S.desks[0]`.

## `Cam` (ui-programmer)
```
Cam.init(canvas, handlers)   Cam.camera (PerspectiveCamera)   Cam.update(dt)   Cam.moving() -> bool
Cam.clear({ top, right, bottom, left })   the part of the screen no control covers, css px
Cam.home()  Cam.zoom(f)  Cam.turn(steps)  Cam.focus(pos, tiles, { follow })  Cam.leave()  Cam.glide(pos, tiles, stay)
Cam.state -> { x, z, across, yaw }   Cam.project(Vector3) -> { x, y, behind }   Cam.ray(x, y) -> Raycaster
```

## `game.js`
Keep the logic of `../small-cap-wealth/game.js` (state, turn, stops, sheets, orders, guard, sound, saving, words, rounding) and change how it is drawn and touched. Text is real HTML.
- **Saves:** localStorage key `small-cap-3d-1`; cloud document `data/users/<id>/small-cap-3d`. Never read or write the old keys.
- `?manual=1` stops the loop, `?seed=`, `?save=1`, `?scene=play` as before. `window.game` keeps `scene, state, ui, events, press(code), step(n, draw)` and adds `cam`, `world`, `buttons()` -> `[{ id, x, y, w, h, text }]` for what can be tapped now. Every button has `data-id` with the id the old game used (`primary`, `market`, `grow`, `play`, `next`, `fast`, `chip0`, `tab0`, `cell0`, `asset12`, `offer0`, `buy`, `sell`, `buy0`, `sell1`, `back`, `news`, `worth`, `mute`, ...), so the tests can find them.

## Speed budget (iPhone size, 390x844, dpr capped at 2)
Under 100 draw calls with shadows, under 90,000 triangles (hard limit 150,000), under 4 ms of script a frame on this machine, no allocation growth over ten minutes, nothing drawn behind a full page.
