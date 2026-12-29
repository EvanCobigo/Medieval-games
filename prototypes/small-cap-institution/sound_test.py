# PROTOTYPE - NOT FOR PRODUCTION
# Decodes every take in assets/sounds.js at the starting volume and checks it against the limits in design/SOUND.md. Needs numpy, soundfile and ffmpeg.
import ast, base64, io, json, os, re, subprocess, sys
import numpy as np, soundfile as sf
H = os.path.dirname(os.path.abspath(__file__)); src = open(H + '/make_sounds.py').read()
LIMIT = ast.literal_eval(re.search(r'^LIMIT = (.*)$', src, re.M).group(1)); GROUP = {m[0]: m[1] for m in re.findall(r"^ \('(\w+)', .*?'(tap|trade|rare|people|bed)', \d+, \d+, -\d+\),$", src, re.M)}
pack = json.loads(re.search(r'window.SOUNDS = (.*);', open(H + '/assets/sounds.js').read()).group(1)); bad = 0
print(f"{'':10}{'loud':>7}{'peak':>7}{'attack':>8}{'2-5k':>6}{'5k+':>5}{'centre':>8}{'sec':>6}   worst take of each")
for n, takes in pack.items():
    R, L = [], LIMIT[GROUP[n]]; bed = GROUP[n] == 'bed'
    for g, code in takes:
        x, r = sf.read(io.BytesIO(subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-f', 'wav', '-'], input=base64.b64decode(code), capture_output=True).stdout), always_2d=True); x = x.mean(1) * g
        N, m = int(.06 * r), int(.003 * r); f = np.convolve(np.abs(x), np.ones(m) / m, 'same'); p = f.argmax(); a = np.where(f[:p + 1] < f[p] * .1)[0]; F = np.abs(np.fft.rfft(x))**2; q = np.fft.rfftfreq(len(x), 1 / r)
        R.append([10 * np.log10((x**2).mean() if bed else np.convolve(x**2, np.ones(N) / N, 'same').max()), 20 * np.log10(np.abs(x).max()), -(p - (a[-1] if len(a) else 0)) / r * 1000, F[(q > 2000) & (q < 5000)].sum() / F.sum(), F[q >= 5000].sum() / F.sum(), (F * q).sum() / F.sum(), len(x) / r])
    v = np.max(R, 0); fails = [w for w, no in zip(['loud', 'peak', 'attack', 'mid', 'high', 'centre', 'long'], [v[0] > L[0] + .3, v[1] > L[1], not bed and -v[2] < L[4], v[3] > L[2], v[4] > L[3], v[5] > (1600 if n == 'tap' else 1800), not bed and v[6] > 1.25]) if no]
    bad += len(fails); print(f"{n:10}{v[0]:7.1f}{v[1]:7.1f}{-v[2]:6.1f}ms{v[3]:5.0%}{v[4]:5.0%}{v[5]:8.0f}{v[6]:6.2f}  {'FAIL ' + ' '.join(fails) if fails else 'ok'}")
print(f'{bad} problems'); sys.exit(bad > 0)
