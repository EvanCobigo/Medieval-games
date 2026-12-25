"""PROTOTYPE - NOT FOR PRODUCTION
Regrades CC0 scans (Poly Haven) to the hall's palette and draws the floor's own map of dust, scuffs and stains.
  python hall_tex.py <scans folder> <out folder>
black_n / black_m : normal, (R shade, G roughness, B small cavities) of the black stone, 2 m, tiles
pale_n / pale_m   : the same for the pale floor stone, 1.6 m, tiles
floor_a           : the whole floor once, 14.92 m: R dust, G stain, B polish by feet (2048)"""
import sys, math, numpy as np
from PIL import Image; from scipy import ndimage as nd
src, out = sys.argv[1:3]; S = 1024
def load(n, k, s=S): im = Image.open(f'{src}/{n}_{k}_2k.jpg'); return np.asarray(im.convert('RGB').resize((s, s), Image.LANCZOS), np.float32) / 255
g = lambda a: a @ np.array([.3, .59, .11], np.float32)
def flat(a, sig): return a - nd.gaussian_filter(a, sig, mode='wrap')
def norm01(a, lo=1, hi=99): p, q = np.percentile(a, [lo, hi]); return np.clip((a - p) / (q - p), 0, 1)
def shade(a, std): a = a - a.mean(); return np.clip(.5 + a / a.std() * std, 0, 1)
def nrm(n, k):
    v = n * 2 - 1; v[..., :2] *= k; v[..., :2] -= v[..., :2].mean((0, 1)); v[..., 2] = np.maximum(v[..., 2], .2); return v / np.linalg.norm(v, axis=-1, keepdims=True)
def add(a, b): v = np.stack([a[..., 0] / a[..., 2] + b[..., 0] / b[..., 2], a[..., 1] / a[..., 2] + b[..., 1] / b[..., 2], np.ones(a.shape[:2])], -1); return v / np.linalg.norm(v, axis=-1, keepdims=True)
def save(n, a, **k): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/{n}.png')
# black stone: dark honed scan with its pale bloom, plus the fine tooling lines of a brushed face
h = 'hangar_concrete_floor'; b = 'brushed_concrete_03'; c = g(load(h, 'diff')); c = flat(c, 180) + .5 * (nd.gaussian_filter(c, 180, mode='wrap') - c.mean()); t = flat(g(load(b, 'diff')), 40)
save('black_n', add(nrm(load(h, 'nor_gl'), 1.5), nrm(load(b, 'nor_gl'), .55)) * .5 + .5)
save('black_m', np.stack([shade(c / c.std() + .30 * t / t.std(), .15), shade(g(load(h, 'rough')), .14), norm01(nd.gaussian_filter(g(load(h, 'ao')), .7, mode='wrap'), .5, 40)], -1))
# pale stone: scuffed cement carries the clouds, the worn floor its scratches and pits, the plaster its pores
s, w, p = 'scuffed_cement', 'concrete_floor_worn_001', 'grey_plaster_02'; c = flat(g(load(s, 'diff')), 220); q = flat(g(load(w, 'diff')), 25); r = flat(g(load(p, 'diff')), 60)
save('pale_n', add(add(nrm(load(s, 'nor_gl'), 1.3), nrm(load(w, 'nor_gl'), 1.6)), nrm(load(p, 'nor_gl'), .45)) * .5 + .5)
save('pale_m', np.stack([shade(c / c.std() + .5 * np.clip(q / q.std(), -3, 3) + .35 * np.clip(r / r.std(), -2, 2), .13), shade(g(load(s, 'rough')) + .4 * g(load(w, 'rough')), .14), norm01(g(load(w, 'ao')) + g(load(s, 'ao')) + .5 * g(load(p, 'ao')), .3, 30)], -1))
# the floor's own story
N = 2048; FR = 7.46; rg = np.random.default_rng(11); yy, xx = np.mgrid[0:N, 0:N]; X = ((xx + .5) / N * 2 - 1) * FR; Z = ((yy + .5) / N * 2 - 1) * FR; rad = np.hypot(X, Z); px = N / (2 * FR)
def noise(cell, octv=5, seed=0):
    r2 = np.random.default_rng(seed); a = np.zeros((N, N), np.float32); amp = 1
    for o in range(octv): m = max(2, int(2 * FR / cell * 2 ** o) + 3); a += amp * nd.zoom(r2.normal(0, 1, (m, m)).astype(np.float32), (N + 8) / (m - 1), order=3 if m < 400 else 1)[:N, :N]; amp *= .55
    return (a - a.mean()) / a.std()
dust = .52 + .13 * noise(2.6, 6, 1) + .07 * noise(.35, 5, 2) + .32 * np.clip((rad - 5.4) / 1.9, 0, 1) ** 1.5 - .20 * np.exp(-(rad / 2.7) ** 2) - .10 * np.exp(-((rad - 3.3) / .5) ** 2)
pol = .35 + .10 * noise(1.4, 5, 3) + .25 * np.exp(-(rad / 3.) ** 2); st = np.zeros((N, N), np.float32); SS = np.zeros((N, N), np.float32)
from PIL import ImageDraw
def arcs(n, rmax, wid, lng, seed):                      # feet dragged and pivoted through the dust: short curved streaks, brush-edged
    r2 = np.random.default_rng(seed); im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im)
    for _ in range(n):
        a = r2.random() * 6.283; r = rmax * r2.random() ** .6; x, z = r * math.cos(a), r * math.sin(a); th = r2.random() * 6.283; k = r2.normal(0, 1.6); L = r2.uniform(*lng); w0 = r2.uniform(*wid); lv = int(r2.uniform(70, 235)); m = 14; pts = []
        for hair in range(max(2, int(w0 * px / 2))):
            off = (hair - w0 * px / 4) * 2 / px; q = []; s0, s1 = sorted(r2.random(2) * .35 * np.array([1, 1])); 
            for i in range(m + 1): t = (s0 * .5 + (1 - s0 * .5 - s1 * .8) * i / m) * L; b2 = th + k * t; q.append(((x + t * math.cos(b2) - off * math.sin(b2) + FR) * px, (z + t * math.sin(b2) + off * math.cos(b2) + FR) * px))
            if r2.random() < .82: d.line(q, fill=int(lv * r2.uniform(.5, 1)), width=int(r2.integers(1, 4)))
    return np.asarray(im, np.float32) / 255
sc = np.maximum(nd.gaussian_filter(arcs(520, 4.6, (.03, .12), (.12, .75), 5), .7), .8 * nd.gaussian_filter(arcs(150, 6.9, (.05, .11), (.10, .30), 6), .9)); ridge = np.clip(nd.gaussian_filter(sc, 3) - sc, 0, 1)
door = np.arctan2(Z, X) - (.1 + 5 * math.pi / 9); door = np.angle(np.exp(1j * door)); path = np.exp(-(rad * np.sin(door) / .55) ** 2) * (np.cos(door) > 0) * np.clip((rad - 2.4) / 2, 0, 1); dust = dust - .26 * path * (1 + .35 * noise(.4, 4, 8)) - .60 * sc + .8 * ridge; pol += .3 * sc + .16 * path
for _ in range(17):                                     # old stains: pools that dried from the rim, with drops thrown one way
    a = rg.random() * 6.283; r = 4.2 * rg.random() ** .7; cx, cz = r * math.cos(a), r * math.sin(a); R0 = rg.uniform(.05, .24) * (1.6 if rg.random() < .15 else 1); th = np.arctan2(Z - cz, X - cx); d2 = np.hypot(X - cx, Z - cz); wob = R0 * (1 + .22 * np.sin(th * 2 + rg.random() * 6) + .13 * np.sin(th * 3 + rg.random() * 6) + .07 * np.sin(th * 7 + rg.random() * 6)); e = (d2 - wob) / .018; f = rg.uniform(.5, 1.); st = np.maximum(st, f * (.55 / (1 + np.exp(np.clip(e, -30, 30))) + .45 * np.exp(-(e + 1.2) ** 2 / 3)))
    dr = rg.random() * 6.283
    for _ in range(rg.integers(3, 16)): t = rg.exponential(.28) + R0; q = dr + rg.normal(0, .35); x, z = cx + t * math.cos(q), cz + t * math.sin(q); rr = rg.uniform(.004, .017); u = (X - x) * math.cos(q) + (Z - z) * math.sin(q); v = -(X - x) * math.sin(q) + (Z - z) * math.cos(q); st = np.maximum(st, f * np.clip(1.5 - np.hypot(u / 2.2, v) / rr, 0, 1))
st *= np.clip(.8 + .22 * noise(.10, 4, 9), .2, 1.2)
save('floor_a', np.stack([np.clip(dust, 0, 1), np.clip(st, 0, 1), np.clip(pol, 0, 1)], -1)); print('done', dust.mean(), pol.mean())
im = [Image.open(f'{out}/{n}.png').resize((400, 400)) for n in ('black_n', 'black_m', 'pale_n', 'pale_m')]; sh = Image.new('RGB', (1600, 1200)); [sh.paste(x, (i * 400, 0)) for i, x in enumerate(im)]; f = Image.open(f'{out}/floor_a.png'); [sh.paste(f.getchannel(i).resize((533, 533)), (i * 533, 400)) for i in range(3)]; sh.save(f'{out}/tex_sheet.jpg', quality=85)
