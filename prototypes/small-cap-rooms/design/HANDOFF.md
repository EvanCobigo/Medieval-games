<!-- PROTOTYPE - NOT FOR PRODUCTION -->
# For whoever builds the screens

- **Font:** `vendor/baloo-2.woff2`, one file, weights 400 to 800. `font-variant-numeric: tabular-nums` works in it, so price columns line up. It has no ▲ or ▼: draw arrows as icons. The price board and other canvases in `world.js` use it too, painted again once it has loaded.
- **Sound** (`sound.js`): names are `tap no enter buy sell undo month hire place warn year goal end`. `Sound.play(name)`, `Sound.big([names])`, `Sound.next()` steps On, Quiet, Off, `Sound.set(mode)`, `Sound.mode` is saved. `Sound.update(dt, { rain, office, people, eye })`: `rain` only once the player has read about a crash under six months old; `office` false while any panel is open. A button with its own sound plays no `tap`. Months that turn by themselves are silent. Gone: `mute`, `gain`, `loss`, `news`, `crash`, `clap`, `drawer`, `phone`, `clock`.
- **Volume:** `CONFIG.volume` 0.5 and `CONFIG.quiet_drop` 8.
