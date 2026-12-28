<!-- PROTOTYPE - NOT FOR PRODUCTION -->
<!-- Written by make_sounds.py -->
# Small Cap: every sound

90 files, 1.2 MB, all MP3, which Safari plays. Repeated sounds never play the same take twice running, and each play shifts a little in pitch and level.

**Source:** all made with Earshot 1.0.0 (https://github.com/Leonxlnx/earshot, commit 613c86743cc912c1dbbbf7a8c54ac472184b5b05). It rebuilds sounds in code from what it learned from public-domain recordings. **Licence:** its maker gives the sounds away free for any use, and they are kept here as CC0-1.0. `assets/provenance.yaml` has one record per file.

**Real SFX** (Clipwing/skills) ships no sounds. It points at a paid library and at sound sites this machine cannot reach, so its advice on timing, level and variety is used here and none of its files.

| When | What you hear | Takes | Earshot design | Size |
|---|---|---|---|---|
| Any button | A trackpad click | 8 | `click/trackpad` | 16 KB |
| A button that cannot be used | A dull switch | 3 | `toggle/rocker_off` | 8 KB |
| Buying | A stapler | 4 | `stapler/desk` | 12 KB |
| Selling at a gain | A coin dropped in a cup | 6 | `coin/cup` | 51 KB |
| Selling at a loss | Paper crumpled up | 6 | `paper/ball` | 57 KB |
| Undo | Paper slid back over a desk | 4 | `slide/paper` | 10 KB |
| A new month | A calendar page | 8 | `next/page` | 35 KB |
| Big news about something you own | Two light knocks | 6 | `notify/knock` | 28 KB |
| A warning, or a firm you own closing | Firm knocks | 2 | `warning/knock` | 11 KB |
| Year end | The ledger shut | 2 | `book/shut` | 8 KB |
| A goal reached | An old cash register | 1 | `cash_register/open` | 19 KB |
| A goal, once you have staff | A small group clapping | 2 | `applause/audience` | 49 KB |
| A market crash | A crack of thunder | 2 | `thunder/crack` | 69 KB |
| Someone new arrives | The office door | 3 | `door/shut` | 39 KB |
| A desk or a room arrives | Something heavy set down on wood | 4 | `book/place` | 15 KB |
| Just after it | A wooden desk drawer | 3 | `open/drawer` | 16 KB |
| People you can see typing | Single keys on a keyboard | 8 | `keyboard/desktop` | 23 KB |
| Someone answers a call; more often after a crash | An office phone | 2 | `phone/ring` | 32 KB |
| People you can see walking | Shoes on a wooden floor | 8 | `step/floorboard` | 37 KB |
| The six months after a crash | A clock tick | 4 | `clock/mechanical` | 16 KB |
| The end of the run | A gavel | 1 | `gavel/strike` | 4 KB |
| Always, very low | A quiet room | 1 | `room_tone/quiet` | 235 KB |
| Always, lower after a crash | A distant street | 1 | `city/distant` | 235 KB |
| The six months after a crash | Wind and rain at the windows | 1 | `wind/gale` | 235 KB |

## The rules it plays by
- Sound starts on the first touch, as iPhones require. An iPhone with its ringer switched to silent plays nothing.
- One big sound a month at most: end, crash, warning, goal, year end, news, new month, in that order.
- The room and street drop under a big sound, and stop for a moment before a crash. After a crash the street fades, wind and rain come up, a clock ticks and the phone rings more often, for six months.
- Typing, footsteps and the phone come only from people you can see doing it.
- The mute button is kept between visits.
