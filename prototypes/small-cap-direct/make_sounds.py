# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is one headline, one decision and two taps a better loop, with real sound?
# Date: 2026-12-28
# Makes every sound in the game with Earshot, cuts and levels it, and writes assets/sounds/*.mp3, assets/sounds.js (what the page loads),
# assets/provenance.yaml and SOUNDS.md. The game itself never needs this file.
#   python make_sounds.py       with Earshot's own Python (needs numpy, scipy, soundfile), and earshot and ffmpeg installed
import base64, glob, json, os, re, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = HERE + '/assets/sounds'; SR = 44100; EAR = os.path.expanduser('~/.local/bin/earshot')
COMMIT = '613c86743cc912c1dbbbf7a8c54ac472184b5b05'; TARGET = -24 # how loud the loudest 60 ms is made, as a phone speaker plays it
# name, Earshot design, which takes to keep, seconds, how it is played (Earshot's axes), what it is, when it plays
S = [
 ('tap', 'click/trackpad', [1,2,3,4,5,6,7,8], .14, dict(energy=-.4, hard=-.3, ring=-.5, space=-.6), 'a trackpad click', 'any button'),
 ('no', 'toggle/rocker_off', [1,2,3], .2, dict(energy=-.4, bright=-.4, ring=-.5), 'a dull switch', 'a button that cannot be used'),
 ('buy', 'stapler/desk', [1,2,4,5], .25, dict(energy=-.2, hard=-.3, space=-.4), 'a stapler', 'buying'),
 ('gain', 'coin/cup', [1,2,3,4,5,6], .8, dict(energy=-.2, hard=-.3), 'a coin dropped in a cup', 'selling at a gain'),
 ('loss', 'paper/ball', [1,2,3,4,5,6], .9, dict(energy=-.2, bright=-.3, space=-.4), 'paper crumpled up', 'selling at a loss'),
 ('undo', 'slide/paper', [1,2,3,4], .32, dict(energy=-.2), 'paper slid back over a desk', 'undo'),
 ('month', 'next/page', [1,2,3,4,5,6,7,8], .45, dict(energy=-.5, hard=-.5, bright=-.2), 'a calendar page', 'a new month'),
 ('news', 'notify/knock', [1,2,3,4,5,6], .5, dict(energy=-.4, hard=-.3), 'two light knocks', 'big news about something you own'),
 ('warn', 'warning/knock', [1,2], .6, dict(bright=.2), 'firm knocks', 'a warning, or a firm you own closing'),
 ('year', 'book/shut', [1,2], .55, dict(energy=-.3, hard=-.2, bright=.2), 'the ledger shut', 'year end'),
 ('goal', 'cash_register/open', [2], 2.3, dict(energy=-.2, hard=-.2), 'an old cash register', 'a goal reached'),
 ('clap', 'applause/audience', [1,2], 2.6, dict(energy=-.4, size=-.5, space=-.3), 'a small group clapping', 'a goal, once you have staff'),
 ('crash', 'thunder/crack', [1,2], 3.5, dict(energy=.1), 'a crack of thunder', 'a market crash'),
 ('hire', 'door/shut', [1,2,3], 1.5, dict(energy=-.3, hard=-.2), 'the office door', 'someone new arrives'),
 ('place', 'book/place', [1,2,3,4], .65, dict(energy=-.1, hard=-.2, bright=.2), 'something heavy set down on wood', 'a desk or a room arrives'),
 ('drawer', 'open/drawer', [1,2,3], .55, dict(energy=-.4), 'a wooden desk drawer', 'just after it'),
 ('type', 'keyboard/desktop', [1,2,3,4,5,6,7,8], .22, dict(energy=-.5, hard=-.4, bright=-.2), 'single keys on a keyboard', 'people you can see typing'),
 ('phone', 'phone/ring', [1,2], 1.6, dict(energy=-.4, bright=-.3, hard=-.3), 'an office phone', 'someone answers a call; more often after a crash'),
 ('step', 'step/floorboard', [1,2,3,4,5,6,7,8], .4, dict(energy=-.5, hard=-.3, space=-.2), 'shoes on a wooden floor', 'people you can see walking'),
 ('clock', 'clock/mechanical', [1,2,3,4], .35, dict(energy=-.4, bright=-.1), 'a clock tick', 'the six months after a crash'),
 ('end', 'gavel/strike', [1], .32, dict(energy=-.2, space=.2), 'a gavel', 'the end of the run'),
 ('bed_room', 'room_tone/quiet', [1], 20, {}, 'a quiet room', 'always, very low'),
 ('bed_street', 'city/distant', [1], 20, dict(energy=-.3, bright=.2), 'a distant street', 'always, lower after a crash'),
 ('bed_tense', 'wind/gale', [1], 20, dict(energy=-.3, space=-.2), 'wind and rain at the windows', 'the six months after a crash'),
]
hp = butter(2, 300, 'high', fs=SR, output='sos')
env = lambda x, w=.004: np.sqrt(np.convolve(x**2, np.ones(int(w * SR)) / int(w * SR), 'same'))
num = lambda p: int((re.findall(r'_(\d+)\.wav$', p) or [1])[0])

def render(s, tmp):
    e = {'name': s[0], 'sound': s[1], 'want': re.sub(r'[/_]', ' ', s[1]), 'n': max(s[2])}
    if s[4]: e['axes'] = s[4]
    if s[0].startswith('bed'): e.update(dur=s[3], loop=True)
    elif s[0] not in ('phone', 'clap'): e['events'] = 1
    json.dump({'sounds': [e]}, open(f'{tmp}/{s[0]}.json', 'w')); subprocess.run([EAR, 'make', '--spec', f'{tmp}/{s[0]}.json', '-o', f'{tmp}/{s[0]}'], check=True, capture_output=True)

def cut(s, path):
    x, r = sf.read(path, always_2d=True); x = resample_poly(x, 147, 160) if r == 48000 else x; bed = s[0].startswith('bed')
    if bed: # the loop is closed by the game, which fades one play into the next
        z = sosfilt(hp, x.mean(1)); return x, 10 * np.log10((z**2).mean())
    m = x.mean(1); e = env(m); lead = {'clap': 60, 'hire': 6, 'goal': 6, 'drawer': 6}.get(s[0], 14) # start where the sound does, so it answers the finger at once
    a = max(0, int(np.argmax(e > e.max() * 10**(-lead / 20)) - .008 * SR)); y = m[a:a + int(s[3] * SR)].copy()
    i, o = min(int(.004 * SR), len(y)), min(int(max(.03, s[3] * .25) * SR), len(y) // 2); y[:i] *= np.linspace(0, 1, i); y[-o:] *= np.cos(np.linspace(0, np.pi / 2, o))**2; y *= .8 / np.abs(y).max()
    n = int(.06 * SR); return y, 10 * np.log10(np.convolve(sosfilt(hp, y)**2, np.ones(n) / n, 'same').max())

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
- One big sound a month at most: end, crash, warning, goal, year end, news, new month, in that order.
- The room and street drop under a big sound, and stop for a moment before a crash. After a crash the street fades, wind and rain come up, a clock ticks and the phone rings more often, for six months.
- Typing, footsteps and the phone come only from people you can see doing it.
- The mute button is kept between visits.
"""

def main():
    os.makedirs(OUT, exist_ok=True); [os.remove(p) for p in glob.glob(OUT + '/*.mp3')]; pack, prov, rows, total = {}, [], [], 0
    with tempfile.TemporaryDirectory() as tmp:
        with ThreadPoolExecutor(4) as pool: list(pool.map(lambda s: render(s, tmp), S))
        for s in S:
            files = sorted(glob.glob(f'{tmp}/{s[0]}/*.wav'), key=num); pack[s[0]] = []; size = 0
            for k, t in enumerate(s[2], 1):
                y, loud = cut(s, files[t - 1]); w = f'{tmp}/x.wav'; name = f'{s[0]}-{k}.mp3'; sf.write(w, y, SR)
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libmp3lame', '-b:a', '96k' if y.ndim > 1 else '80k', f'{OUT}/{name}'], check=True)
                raw = open(f'{OUT}/{name}', 'rb').read(); size += len(raw); pack[s[0]].append([round(10**((TARGET - loud) / 20), 4), base64.b64encode(raw).decode()])
                prov.append(f'- path: assets/sounds/{name}\n  origin: code\n  tool: "Earshot 1.0.0, design {s[1]}, take {t}, cut and levelled by make_sounds.py"\n  source: {{vendor: "Leonxlnx", product: "Earshot, rebuilt in code from public-domain recordings", url: "https://github.com/Leonxlnx/earshot/tree/{COMMIT}"}}\n  licence: {{id: CC0-1.0}}\n  date: 2026-12-28\n  ships: true\n')
            total += size; rows.append(f'| {s[6][0].upper() + s[6][1:]} | {s[5][0].upper() + s[5][1:]} | {len(s[2])} | `{s[1]}` | {size / 1024:.0f} KB |')
    head = '// PROTOTYPE - NOT FOR PRODUCTION\n// Every sound as text, so the game also plays when opened as a file. Written by make_sounds.py from assets/sounds/. Each take: [gain that evens it out, mp3].\n'
    open(HERE + '/assets/sounds.js', 'w').write(head + 'window.SOUNDS = ' + json.dumps(pack, separators=(',', ':')) + ';\n')
    p = HERE + '/assets/provenance.yaml'; old = re.split(r'(?m)^# Models|^- path: assets/', open(p).read())[0].rstrip() + '\n'  # keeps the notes and the vendor entries above ours
    open(p, 'w').write(old + '- path: assets/sounds.js   # the files below as text, for the page\n  origin: code\n  tool: "make_sounds.py"\n  licence: {id: CC0-1.0}\n  date: 2026-12-28\n  ships: true\n' + ''.join(prov) + '# Models and logos are made in code by this game\'s own files. There are no picture files.\n')
    open(HERE + '/SOUNDS.md', 'w').write(NOTES.replace('ROWS', '\n'.join(rows)).replace('COUNT', str(len(prov) - 0)).replace('SIZE', f'{total / 1048576:.1f} MB').replace('COMMIT', COMMIT));  print(f'{len(prov)} files, {total / 1024:.0f} KB')
main()
