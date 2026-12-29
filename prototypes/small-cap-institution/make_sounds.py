# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is an office with one job an area, and news you must open, a better way to practice?
# Date: 2026-12-28
# Makes every sound in the game with Earshot, cuts and levels it, and writes assets/sounds/*.mp3, assets/sounds.js (what the page loads),
# assets/provenance.yaml and SOUNDS.md. The game itself never needs this file.
#   python make_sounds.py       with Earshot's own Python (needs numpy, scipy, soundfile), and earshot and ffmpeg installed
import base64, glob, json, os, re, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, resample_poly, sosfiltfilt
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = HERE + '/assets/sounds'; SR = 44100; EAR = os.path.expanduser('~/.local/bin/earshot')
COMMIT = '613c86743cc912c1dbbbf7a8c54ac472184b5b05'
# Limits a group of sounds must stay under as played, from design/SOUND.md: loudest 60 ms, peak (dB), share of 2 to 5 kHz, share over 5 kHz, softest attack (ms)
LIMIT = {'tap': (-30, -18, .20, .03, 10), 'trade': (-27, -15, .25, .03, 12), 'rare': (-24, -12, .25, .03, 15), 'people': (-40, -26, .20, .03, 10), 'bed': (-46, -32, .10, .02, 0)}
# name, Earshot design, which takes to keep, seconds, axes, what it is, when it plays, group, low-pass Hz, fade-in ms, loudness as played (dB)
S = [
 ('tap', 'click/trackpad', [1,2,3,4,5,6,7,8], .14, dict(energy=-.6, hard=-.6, bright=-.3, ring=-.5, space=-.6), 'a soft trackpad click', 'any other button', 'tap', 2500, 12, -31),
 ('no', 'toggle/rocker_off', [1,2,3], .2, dict(energy=-.6, hard=-.5, bright=-.4, ring=-.5), 'a dull switch', 'a button that cannot be used', 'tap', 1800, 12, -33),
 ('enter', 'open/drawer', [1,2,3], .5, dict(energy=-.6, hard=-.5), 'a desk drawer', 'any area opens', 'tap', 2000, 20, -34),
 ('buy', 'stapler/desk', [1,2,4,5], .25, dict(energy=-.5, hard=-.6, bright=-.4, ring=-.5, space=-.4), 'a stapler, muffled', 'buying', 'trade', 1600, 14, -28),
 ('sell', 'close/drawer', [1,2,3], .5, dict(energy=-.5, hard=-.5, bright=-.2), 'a drawer sliding shut', 'selling, gain or loss alike', 'trade', 1800, 15, -28),
 ('undo', 'slide/paper', [1,2,3,4], .32, dict(energy=-.5, bright=-.4), 'paper slid back over a desk', 'undo', 'tap', 1500, 20, -32),
 ('month', 'next/page', [1,2,3,4,5,6,7,8], .45, dict(energy=-.6, hard=-.6, bright=-.4), 'a calendar page', 'pressing Next month', 'tap', 1400, 20, -34),
 ('hire', 'door/shut', [1,2,3], .9, dict(energy=-.6, hard=-.6, bright=-.3), 'the office door', 'someone new arrives', 'rare', 1800, 18, -27),
 ('place', 'book/place', [1,2,3,4], .65, dict(energy=-.4, hard=-.5, bright=-.2), 'something set down on wood', 'a room or a desk is built', 'rare', 2000, 18, -27),
 ('warn', 'warning/knock', [1,2], .6, dict(energy=-.4, hard=-.5, bright=-.2), 'soft knocks', 'the firm is in danger', 'rare', 1500, 18, -26),
 ('year', 'book/shut', [1,2], .55, dict(energy=-.5, hard=-.5), 'the ledger shut', 'the year summary', 'rare', 2000, 18, -27),
 ('goal', 'cash_register/open', [2], 1.2, dict(energy=-.5, hard=-.6, bright=-.4, ring=-.6), 'an old cash register, no bell', 'a goal reached', 'rare', 1800, 20, -25),
 ('end', 'gavel/strike', [1], .32, dict(energy=-.5, hard=-.6, bright=-.3), 'a gavel, muffled', 'the end of the run', 'rare', 1800, 18, -26),
 ('type', 'keyboard/desktop', [1,2,3,4,5,6,7,8], .22, dict(energy=-.6, hard=-.6, bright=-.4), 'single keys on a keyboard', 'someone you can see typing', 'people', 2000, 12, -42),
 ('step', 'step/floorboard', [1,2,3,4,5,6,7,8], .4, dict(energy=-.6, hard=-.6, space=-.2), 'shoes on a wooden floor', 'someone you can see walking', 'people', 1500, 15, -41),
 ('bed_room', 'room_tone/quiet', [1], 20, {}, 'a quiet room', 'always, barely there', 'bed', 1500, 0, -46),
 ('bed_rain', 'rain/window', [1], 20, dict(energy=-.5, bright=-.4), 'quiet rain on the window', 'once you have read about a crash, for six months', 'bed', 1500, 0, -46),
]
env = lambda x, w=.004: np.sqrt(np.convolve(x**2, np.ones(int(w * SR)) / int(w * SR), 'same'))
num = lambda p: int((re.findall(r'_(\d+)\.wav$', p) or [1])[0])

def render(s, tmp):
    e = {'name': s[0], 'sound': s[1], 'want': re.sub(r'[/_]', ' ', s[1]), 'n': max(s[2])}
    if s[4]: e['axes'] = s[4]
    if s[0].startswith('bed'): e.update(dur=s[3], loop=True)
    else: e['events'] = 1
    json.dump({'sounds': [e]}, open(f'{tmp}/{s[0]}.json', 'w')); subprocess.run([EAR, 'make', '--spec', f'{tmp}/{s[0]}.json', '-o', f'{tmp}/{s[0]}'], check=True, capture_output=True)

def shares(m):
    F = np.abs(np.fft.rfft(m))**2; q = np.fft.rfftfreq(len(m), 1 / SR); return F[(q > 2000) & (q < 5000)].sum() / F.sum(), F[q >= 5000].sum() / F.sum()

def soften(m, ms):
    """Holds back every sudden rise, wherever in the sound it is, so that it takes about this long."""
    e = np.maximum(env(m, .003), 1e-6); s = np.empty_like(e); k = 1 - np.exp(-1 / (ms / 1000 * SR)); v = e[0] * .1
    for i, q in enumerate(e): v = q if q < v else v + (q - v) * k; s[i] = v
    return m * s / e

def attack(m):
    n = int(.003 * SR); f = np.convolve(np.abs(m), np.ones(n) / n, 'same'); p = f.argmax(); a = np.where(f[:p + 1] < f[p] * .1)[0]; return (p - (a[-1] if len(a) else 0)) / SR * 1000

def cut(s, path):
    """Cuts, dulls and softens one take until it is inside its group's limits. Returns it and the gain that makes it exactly as loud as asked."""
    x, r = sf.read(path, always_2d=True); x = resample_poly(x, 147, 160) if r == 48000 else x; top, peak, mid, high, slow = LIMIT[s[7]]; lp, fade = s[8], s[9]; bed = s[7] == 'bed'; n = int(.06 * SR)
    if not bed: m = x.mean(1); e = env(m); a = max(0, int(np.argmax(e > e.max() * 10**(-(6 if s[0] in ('hire', 'goal') else 14) / 20)) - .008 * SR)); x = m[a:a + int(s[3] * SR)]
    for _ in range(30):
        y = sosfiltfilt(butter(1, lp, 'low', fs=SR, output='sos'), x, axis=0) # twice through a gentle filter: 12 dB an octave
        y = sosfiltfilt(butter(1, 60, 'high', fs=SR, output='sos'), y, axis=0)
        if bed: m = y.mean(1); loud = 10 * np.log10((m**2).mean())
        else:
            i, o = min(int(fade / 1000 * SR), len(y) // 2), min(int(max(.03, s[3] * .3) * SR), len(y) // 2); y = soften(y, fade); y[:i] *= .5 - .5 * np.cos(np.linspace(0, np.pi, i)); y[-o:] *= np.cos(np.linspace(0, np.pi / 2, o))**2; m = y; loud = 10 * np.log10(np.convolve(m**2, np.ones(n) / n, 'same').max())
        a, b = shares(m)
        if a > mid * .85 or b > high * .85: lp = max(500, lp - 200); continue
        if not bed and attack(m) < slow * 1.3 and fade < 70: fade += 5; continue
        break
    pk = 20 * np.log10(np.abs(m).max()); want = min(s[10], peak - 2 - (pk - loud)); y = y * .5 / np.abs(y).max() # never over its peak, even with the small changes in level
    m = y.mean(1) if bed else y; loud = 10 * np.log10((m**2).mean() if bed else np.convolve(m**2, np.ones(n) / n, 'same').max())
    return y, 10**((want - loud) / 20)

NOTES = """<!-- PROTOTYPE - NOT FOR PRODUCTION -->
<!-- Written by make_sounds.py -->
# Small Cap: every sound

COUNT files, SIZE, all MP3, which Safari plays. Repeated sounds never play the same take twice running, and each play shifts a little in pitch and level.

**Source:** all made with Earshot 1.0.0 (https://github.com/Leonxlnx/earshot, commit COMMIT). It rebuilds sounds in code from what it learned from public-domain recordings. **Licence:** its maker gives the sounds away free for any use, and they are kept here as CC0-1.0. `assets/provenance.yaml` has one record per file.

**Real SFX** (Clipwing/skills) ships no sounds. It points at a paid library and at sound sites this machine cannot reach, so its advice on timing, level and variety is used here and none of its files.

| When | What you hear | Takes | Earshot design | Size |
|---|---|---|---|---|
ROWS

## The rules it plays by
- Sound starts on the first touch, as iPhones require. An iPhone with its ringer switched to silent plays nothing.
- Every sound is soft at the start, dull at the top and has a loudness it may not pass (`LIMIT` in `make_sounds.py`).
- One touch, one sound. One big sound a month at most: end, goal, warning, year, month, in that order. Months that turn by themselves are silent.
- News is never given away: a new story, a crash or a firm closing makes no sound. Quiet rain starts only once you have read about the crash.
- Typing and footsteps come only from people you can see, one at a time, and never behind a panel.
- The sound button steps through On, Quiet and Off. Quiet is 8 dB lower with no room and no people.
- The choice is kept between visits.
"""

def main():
    os.makedirs(OUT, exist_ok=True); [os.remove(p) for p in glob.glob(OUT + '/*.mp3')]; pack, prov, rows, total = {}, [], [], 0
    with tempfile.TemporaryDirectory() as tmp:
        with ThreadPoolExecutor(4) as pool: list(pool.map(lambda s: render(s, tmp), S))
        for s in S:
            files = sorted(glob.glob(f'{tmp}/{s[0]}/*.wav'), key=num); pack[s[0]] = []; size = 0
            for k, t in enumerate(s[2], 1):
                y, gain = cut(s, files[t - 1]); w = f'{tmp}/x.wav'; name = f'{s[0]}-{k}.mp3'; sf.write(w, y, SR)
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libmp3lame', '-b:a', '96k' if y.ndim > 1 else '80k', f'{OUT}/{name}'], check=True)
                raw = open(f'{OUT}/{name}', 'rb').read(); size += len(raw); pack[s[0]].append([round(float(gain), 5), base64.b64encode(raw).decode()])
                prov.append(f'- path: assets/sounds/{name}\n  origin: code\n  tool: "Earshot 1.0.0, design {s[1]}, take {t}, cut and levelled by make_sounds.py"\n  source: {{vendor: "Leonxlnx", product: "Earshot, rebuilt in code from public-domain recordings", url: "https://github.com/Leonxlnx/earshot/tree/{COMMIT}"}}\n  licence: {{id: CC0-1.0}}\n  date: 2026-12-28\n  ships: true\n')
            total += size; rows.append(f'| {s[6][0].upper() + s[6][1:]} | {s[5][0].upper() + s[5][1:]} | {len(s[2])} | `{s[1]}` | {size / 1024:.0f} KB |')
    head = '// PROTOTYPE - NOT FOR PRODUCTION\n// Every sound as text, so the game also plays when opened as a file. Written by make_sounds.py from assets/sounds/. Each take: [gain that evens it out, mp3].\n'
    open(HERE + '/assets/sounds.js', 'w').write(head + 'window.SOUNDS = ' + json.dumps(pack, separators=(',', ':')) + ';\n')
    p = HERE + '/assets/provenance.yaml'; old = re.split(r'(?m)^# Models|^- path: assets/', open(p).read())[0].rstrip() + '\n'  # keeps the notes and the vendor entries above ours
    open(p, 'w').write(old + '- path: assets/sounds.js   # the files below as text, for the page\n  origin: code\n  tool: "make_sounds.py"\n  licence: {id: CC0-1.0}\n  date: 2026-12-28\n  ships: true\n' + ''.join(prov) + '# Models and logos are made in code by this game\'s own files. There are no picture files.\n')
    open(HERE + '/SOUNDS.md', 'w').write(NOTES.replace('ROWS', '\n'.join(rows)).replace('COUNT', str(len(prov) - 0)).replace('SIZE', f'{total / 1048576:.1f} MB').replace('COMMIT', COMMIT));  print(f'{len(prov)} files, {total / 1024:.0f} KB')
main()
