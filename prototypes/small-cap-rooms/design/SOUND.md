<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# Small Cap: Rooms. Sound

Real office sounds, only softer, duller and fewer. Nothing here has been rendered or heard yet.

## 1. Rules
Highest levels as played, full band, sound button On, random variation included. Loudness is the loudest 60 ms.

|Group|Loudness dB|Peak dB|2-5 kHz|Over 5 kHz|Shortest attack|
|---|---|---|---|---|---|
|Every tap|-30|-18|20%|3%|10 ms|
|Trades|-27|-15|25%|3%|12 ms|
|Rare moments|-24|-12|25%|3%|15 ms|
|People|-40|-26|20%|3%|10 ms|
|Beds|-46 average|-32|10%|2%|2 s fade|

- **One touch, one sound.** A button with its own sound skips `tap`.
- **One big sound a month:** end, goal, warn, year, month, in that order.
- Months that turn by themselves are silent, except for a rare moment.
- People are heard only in the office view, never behind a panel.
- The bed dips 4 dB under a rare moment.

**Removed:** coin, crumpled paper, news knocks, clapping, thunder, phone, clock, street, wind, and the drawer after building.

**News stays secret.** Silent: new stories, the badge, the pause after a 10% fall, forced sales, an owned company closing. Every story opens with the same `tap`.

**A crash month** sounds like any other. Quiet rain fades in only after the player has opened News on that crash (`S.seen >= n`), and ends when the story is six months old.

## 2. Sounds
Axes are energy/hard/bright/ring/space. Low-pass is 12 dB per octave, applied in `make_sounds.py` before levelling. Fade-in is a smooth curve from the sound's start. Gap is the least seconds between plays.

|Name|Keep?|Design|Axes|Low-pass Hz|Fade-in ms|Loudness dB|Limits|Plays when|
|---|---|---|---|---|---|---|---|---|
|tap|Keep|`click/trackpad`|-.6/-.6/-.3/-.5/-.6|2500|12|-31|Gap 0.12; 4 dB softer within 0.4 of the last|Any other button, row, story|
|no|Keep|`toggle/rocker_off`|-.6/-.5/-.4/-.5/0|1800|12|-33|Gap 0.5|Gray button|
|enter|New|`open/drawer`|-.6/-.5/0/0/0|2000|20|-34|Gap 2|Any area opens|
|buy|Keep|`stapler/desk`|-.5/-.6/-.4/-.5/-.4|1600|14|-28|Gap 0.4|Buy|
|sell|Replaces gain, loss|`close/drawer`|-.5/-.5/-.2/0/0|1800|15|-28|Gap 0.4|Any sale|
|undo|Keep|`slide/paper`|-.5/0/-.4/0/0|1500|20|-32|Gap 0.4|Undo|
|month|Keep|`next/page`|-.6/-.6/-.4/0/0|1400|20|-34|Gap 2.5|Next month pressed|
|hire|Keep, cut to 0.9 s|`door/shut`|-.6/-.6/-.3/0/0|1800|18|-27|Gap 3|Hire|
|place|Keep|`book/place`|-.4/-.5/-.2/0/0|2000|18|-27|Gap 1|Build|
|warn|Keep|`warning/knock`|-.4/-.5/-.2/0/0|1500|18|-26|Gap 10|Danger pop-up only|
|year|Keep|`book/shut`|-.5/-.5/0/0/0|2000|18|-27|Gap 10|Year summary|
|goal|Keep, cut to 1.2 s|`cash_register/open`|-.5/-.6/-.4/-.6/0|1800|20|-25|Gap 10|Goal pop-up|
|end|Keep|`gavel/strike`|-.5/-.6/-.3/0/0|1800|18|-26|Once|Final pop-up|
|type|Keep|`keyboard/desktop`|-.6/-.6/-.4/0/0|2000|12|-42|One typist: 3-5 keys, rest 5-10 s|Seen typing|
|step|Keep|`step/floorboard`|-.6/-.6/0/0/-.2|1500|15|-41|One walker; gap 0.45|Seen walking|
|bed_room|Keep|`room_tone/quiet`|0/0/0/0/0|1500|2000|-46|Loop|Always|
|bed_rain|Replaces wind|`rain/window`|-.5/0/-.4/0/0|1500|6000|-46|Loop; replaces the room|Crash story read|

- **One sale sound:** a coin for gains and crumpled paper for losses reward selling winners.
- **One area sound:** a special News sound could seem like a hint.

**To build:**
- Keep today's takes; three each for `enter` and `sell`.
- Today's script levels only what is above 300 Hz, so dull sounds come out too loud. Set `KIND` and `BED` from full-band measurements.
- Fails a share limit: low-pass 300 Hz lower. Attack too short: 4 ms more fade-in.
- Too faint on a phone: low-pass 300 Hz higher, never louder.
- Update the notes in `make_sounds.py`, which writes `SOUNDS.md`.

## 3. Quiet by default
- `volume` starts at **0.5**, not 0.8. Targets are measured there.
- The button steps **On, Quiet, Off**, each with its own icon and label. First visit: On. The choice is remembered.
- **Quiet:** 8 dB lower (`quiet_drop` in `config.js`, 0 to 20, step 1), no beds, no people.

## 4. Proof
Measure every take through the game's own playback, at On.

|Check|Pass|
|---|---|
|Loudness, peak, shares, attack|Every take within section 1|
|Brightness center|`tap` under 1600 Hz, others under 1800|
|Length|1.2 s at most, except beds|
|Limiter|Never acts in a scripted 3-minute game|
|Same script, old build against new|Average at least 8 dB lower|
|Secret news|A crash month and a calm month, neither with a pop-up, make identical sound calls; no rain before News opens|
|Quiet|8 dB lower, within 0.5|
|Off|Silent within 0.2 s|

Numbers cannot prove it is pleasant. The owner should play ten minutes on a phone and on headphones.
