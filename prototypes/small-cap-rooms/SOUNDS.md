<!-- PROTOTYPE - NOT FOR PRODUCTION -->
<!-- Written by make_sounds.py -->
# Small Cap: every sound

64 files, 0.7 MB, all MP3, which Safari plays. Repeated sounds never play the same take twice running, and each play shifts a little in pitch and level.

**Source:** all made with Earshot 1.0.0 (https://github.com/Leonxlnx/earshot, commit 613c86743cc912c1dbbbf7a8c54ac472184b5b05). It rebuilds sounds in code from what it learned from public-domain recordings. **Licence:** its maker gives the sounds away free for any use, and they are kept here as CC0-1.0. `assets/provenance.yaml` has one record per file.

**Real SFX** (Clipwing/skills) ships no sounds. It points at a paid library and at sound sites this machine cannot reach, so its advice on timing, level and variety is used here and none of its files.

| When | What you hear | Takes | Earshot design | Size |
|---|---|---|---|---|
| Any other button | A soft trackpad click | 8 | `click/trackpad` | 16 KB |
| A button that cannot be used | A dull switch | 3 | `toggle/rocker_off` | 8 KB |
| Any area opens | A desk drawer | 3 | `open/drawer` | 17 KB |
| Buying | A stapler, muffled | 4 | `stapler/desk` | 12 KB |
| Selling, gain or loss alike | A drawer sliding shut | 3 | `close/drawer` | 17 KB |
| Undo | Paper slid back over a desk | 4 | `slide/paper` | 10 KB |
| Pressing Next month | A calendar page | 8 | `next/page` | 35 KB |
| Someone new arrives | The office door | 3 | `door/shut` | 28 KB |
| A room or a desk is built | Something set down on wood | 4 | `book/place` | 15 KB |
| The firm is in danger | Soft knocks | 2 | `warning/knock` | 11 KB |
| The year summary | The ledger shut | 2 | `book/shut` | 9 KB |
| A goal reached | An old cash register, no bell | 1 | `cash_register/open` | 12 KB |
| The end of the run | A gavel, muffled | 1 | `gavel/strike` | 4 KB |
| Someone you can see typing | Single keys on a keyboard | 8 | `keyboard/desktop` | 23 KB |
| Someone you can see walking | Shoes on a wooden floor | 8 | `step/floorboard` | 37 KB |
| Always, barely there | A quiet room | 1 | `room_tone/quiet` | 235 KB |
| Once you have read about a crash, for six months | Quiet rain on the window | 1 | `rain/window` | 235 KB |

## The rules it plays by
- Sound starts on the first touch, as iPhones require. An iPhone with its ringer switched to silent plays nothing.
- Every sound is soft at the start, dull at the top and has a loudness it may not pass (`LIMIT` in `make_sounds.py`).
- One touch, one sound. One big sound a month at most: end, goal, warning, year, month, in that order. Months that turn by themselves are silent.
- News is never given away: a new story, a crash or a firm closing makes no sound. Quiet rain starts only once you have read about the crash.
- Typing and footsteps come only from people you can see, one at a time, and never behind a panel.
- The sound button steps through On, Quiet and Off. Quiet is 8 dB lower with no room and no people.
- The choice is kept between visits.
