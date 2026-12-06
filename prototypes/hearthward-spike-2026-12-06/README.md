<!-- PROTOTYPE - NOT FOR PRODUCTION -->
<!-- Question: Is luring shadow enemies into your own light pools, then fighting them with a lantern and sword, fun on its own? -->
<!-- Date: 2026-12-06 -->
# Hearthward: night fight spike

**Status:** in progress (built, waiting for the first play)

## Hypothesis
In Hearthward, light is the only resource. This spike tests the night fight alone. Is it fun to
pull shadow enemies (the Unlit) into your own fire pools and cut them down there, when your sword
only bites where light falls and your lantern is both your light and your health?

Not in this spike: planting fires, the dawn crumble, and progression between nights.

## Build and run
You need CMake 3.20 or newer, a C++17 compiler and git. CMake fetches raylib 5.5 on the first
configure.

```sh
cmake -S . -B build
cmake --build build -j
./build/hearthward          # Windows: build\Release\hearthward.exe
```

On Linux you also need the X11 and GL development packages:
`sudo apt install libx11-dev libxrandr-dev libxinerama-dev libxcursor-dev libxi-dev libgl-dev`.

## Controls
| | |
|---|---|
| WASD / arrows | move |
| Space / left mouse / J | swing (it turns toward the nearest Unlit) |
| Shift / right mouse / K | roll (you can't be hit mid-roll) |
| hold F / L | raise the lantern: wider light, slower walk, and creepers come for you from far away |
| Q / E | turn the view 45 degrees |
| mouse wheel | zoom |
| R | restart the night |

## The rules in one breath
- Survive one 2:30 night until dawn. If the Hearth goes out, you lose.
- The **Unlit** can only be hurt inside light. A cyan-eyed Unlit is in shadow and your blade
  passes through it. An orange-eyed one is lit and can be cut.
- **Braziers** and the **Hearth** burn the Unlit inside their dashed rings. Your lantern only
  reveals them.
- **Creepers** are fast and go for the nearest flame, which can be your lantern. **Brutes** swallow
  light, so they're only revealed deep inside a fire. Their slam is telegraphed by a blue ring:
  roll out of it.
- A slain Unlit drops **motes**. Carrying motes makes your lantern brighter. Deliver them to the
  Hearth (+5 light each) or to a brazier that's burning low (+25% fuel).
- If your lantern runs dry, you're snuffed. The Hearth relights you after 3 seconds and loses
  10 light for it.

## Tuning
Every value is in `config.h`. Rebuild after a change, which takes a few seconds.

## Debug flags
- `./build/hearthward --sim 10`: plays 10 nights headless with a simple autopilot and prints the
  results. Use it as a balance smoke check.
- `./build/hearthward --shot 40 out.png`: lets the autopilot play to 0:40, then saves a
  screenshot.

## Findings
*(Filled in after play.)*
- Autopilot baseline: it wins 4 to 5 of 10 nights. It never lures brutes into fire or feeds
  braziers, so a player who does both should win more.
