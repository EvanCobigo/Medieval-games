"""PROTOTYPE - NOT FOR PRODUCTION
Shared detail tiles for the fighters: common_detail.py <folder with Poly Haven 4k maps> <out folder>
Every tile is one RGB image: R,G tangent normal xy (0.5 neutral, +y up), B cavity (0.5 neutral, lower = recess).
Linen, wool, knit and leather are cut from CC0 scans (Poly Haven: rough_linen, caban, ribbed_corduroy, brown_leather)
and made to repeat with a least-error seam. Skin relief, glaze crackle, lacquer scratches and grind lines are made here.
The true size of each tile in metres is in SIZE; fighters.js uses it when a pack gives no scale."""
import sys, os, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
Image.MAX_IMAGE_PIXELS = None
SRC, OUT = sys.argv[1], sys.argv[2]; ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else None
SIZE = {}   # name -> metres across one tile


def lin(a): a = a / 255.0; return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def load(asset, m): return np.asarray(Image.open(f'{SRC}/{asset}_{m}_4k.jpg').convert('RGB'), np.float32)
def blur(a, s): return nd.gaussian_filter(a, s, mode='wrap')
def wide(a, s):
    """Wide blur of a big image, done on an eighth-size copy."""
    h, w = a.shape; b = np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((w // 8, h // 8), Image.BOX)); return np.asarray(Image.fromarray(nd.gaussian_filter(b, s / 8), 'F').resize((w, h), Image.BICUBIC))


def seam(e):
    """Least-error top-to-bottom path through an error image; returns its column per row."""
    c = e.copy()
    for y in range(1, len(c)):
        p = np.pad(c[y - 1], 1, constant_values=1e9); c[y] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
    x = np.zeros(len(c), int); x[-1] = c[-1].argmin()
    for y in range(len(c) - 2, -1, -1):
        a = max(0, x[y + 1] - 1); x[y] = a + c[y, a:x[y + 1] + 2].argmin()
    return x


def tile(ch, x0, y0, size, ov, search, deskew=0):
    """Cut a repeating tile (H,W,C) near (x0, y0): tries sizes near `size` for the best fit, then hides the join along a seam."""
    def one_axis(a, size):                                                  # joins left and right of a (H, W, C)
        best = None
        for s in range(size - search, size + search + 1, 2):
            d = float(((a[::3, :ov] - a[::3, s:s + ov]) ** 2).mean())
            if best is None or d < best[0]: best = (d, s)
        s = best[1]
        if deskew:                                                          # the weave runs slightly askew in the scan: slide columns so both ends of a rib meet
            P = a[:, :ov].mean((1,)); Qe = a[:, s:s + ov].mean((1,)); k = np.arange(-deskew, deskew + 1); m = slice(deskew + 2, len(P) - deskew - 2)
            e = [float(((P[m] - Qe[m.start + d:m.stop + d]) ** 2).mean()) for d in k]; d = k[int(np.argmin(e))]; yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype(np.float32); yy += d * xx / s
            a = np.stack([nd.map_coordinates(a[..., c], [yy, xx], order=1, mode='nearest') for c in range(a.shape[2])], -1); best = (*best, int(d))
        L, R = a[:, :ov], a[:, s:s + ov]; x = seam(nd.gaussian_filter(((L - R) ** 2).sum(2), 1.0))
        col = np.arange(ov)[None, :]; w = np.clip((col - x[:, None]) / 6.0 + 0.5, 0, 1)[..., None]   # 0: continue the right end, 1: start of the tile
        out = a[:, :s].copy(); out[:, :ov] = R * (1 - w) + L * w; return out, best
    a = ch[y0:y0 + size + ov + search + 8, x0:x0 + size + ov + search + 8]
    a, b1 = one_axis(a, size); a, b2 = one_axis(np.swapaxes(a, 0, 1), size); return np.swapaxes(a, 0, 1), (b1, b2)


def shrink(a, n):
    """Area average to n x n."""
    return np.stack([np.asarray(Image.fromarray(a[..., k].astype(np.float32), 'F').resize((n, n), Image.BOX)) for k in range(a.shape[2])], -1)


def write(name, slope, cav, size, q):
    """slope: (H,W,2) dz/dx, dz/dy as nx/nz, ny/nz with y up; cav: 0.5 neutral."""
    slope = slope - slope.mean((0, 1)); nz = 1 / np.sqrt(1 + (slope ** 2).sum(-1)); n = slope * nz[..., None]
    im = np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, np.clip(cav, 0, 1)], -1)
    Image.fromarray(np.round(im * 255).astype(np.uint8)).save(f'{OUT}/{name}.png'); SIZE[name] = (size, q)
    print(f'{name:10s} {im.shape[0]} px, {size * 1000:.1f} mm, slope rms {np.sqrt((slope ** 2).sum(-1).mean()):.3f}, cavity {cav.min():.2f}..{cav.max():.2f} sd {cav.std():.3f}', flush=True)


def scan(name, asset, mm, x0, y0, size, n, relief, lum, ao, q, flat=60, ov=160, search=14, deskew=0, even=0):
    d, no = load(asset, 'Diffuse'), load(asset, 'nor_gl') / 127.5 - 1; mmpx = mm / d.shape[1]
    s = -no[..., :2] / np.maximum(no[..., 2:], 0.2) * -1; s = s - np.stack([wide(s[..., k], flat) for k in (0, 1)], -1)
    y = lin(d) @ np.array([0.2126, 0.7152, 0.0722], np.float32); y = np.log(np.maximum(y, 1e-3)); y -= wide(y, flat * 1.5)
    o = load(asset, 'AO')[..., 0] / 255.0; o -= wide(o, flat * 1.5)
    ch = np.dstack([s, y / (y.std() + 1e-6), o / (o.std() + 1e-6)]).astype(np.float32)
    ch = ch[max(0, y0 - 300):y0 + size + 700, max(0, x0 - 300):x0 + size + 700]; x0, y0 = min(300, x0), min(300, y0)
    if even: e = np.sqrt(nd.gaussian_filter((ch[..., :2] ** 2).sum(-1), 110)); ch = ch * ((e.mean() / (e + 0.02)) ** even)[..., None]      # same strength everywhere, or the repeat shows
    t, fit = tile(ch, x0, y0, size, ov, search, deskew); print('  fit', [(round(f[0], 3), *f[1:]) for f in fit])
    real = (t.shape[0] + t.shape[1]) / 2 * mmpx; t = shrink(t, n); cav = 0.5 + lum * np.tanh(t[..., 2] / 2.2) + ao * np.tanh(t[..., 3] / 2.2)
    write(name, t[..., :2] * relief, cav, real / 1000, q)


def spread(g, n):
    """Smooth enlargement of a small repeating grid to n x n that still repeats exactly."""
    c = [(np.arange(n) + 0.5) * k / n - 0.5 for k in g.shape]
    return nd.map_coordinates(g, np.meshgrid(*c, indexing='ij'), order=3, mode='grid-wrap')


def grid_noise(n, cells, rng, octaves=1, gain=0.5):
    """Smooth repeating noise, about unit deviation."""
    out = np.zeros((n, n), np.float32); a = 1.0
    for _ in range(octaves):
        g = rng.standard_normal((cells, cells)).astype(np.float32); out += a * spread(g, n); cells *= 2; a *= gain
    return out / out.std()


def slopes(h, mmpx):
    """Height in mm (row 0 = top) to nx/nz, ny/nz with y up."""
    return np.stack([-(np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * mmpx), (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * mmpx)], -1)


def pores(rng):
    """Skin micro-relief: plump cells between crossing furrows, with pores where furrows meet. 40 mm."""
    from scipy.spatial import cKDTree
    N, mm = 1024, 40.0; mmpx = mm / N; m = 46; step = mm / m
    gx, gy = np.meshgrid(np.arange(m), np.arange(m)); pts = np.stack([(gx + 0.5 * (gy % 2)) * step, gy * step], -1).reshape(-1, 2) + rng.normal(0, 0.27 * step, (m * m, 2)); pts %= mm
    allp = np.concatenate([pts + [i * mm, j * mm] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    yy, xx = np.mgrid[0:N, 0:N] * mmpx; wx = grid_noise(N, 40, rng) * 0.10; wy = grid_noise(N, 40, rng) * 0.10
    P = np.stack([xx + wx, (yy + wy) * 1.0], -1).reshape(-1, 2); d, idx = cKDTree(allp * [1, 1]).query(P, k=3, workers=2)
    a, b = allp[idx[:, 0]], allp[idx[:, 1]]; edge = np.abs(((P - (a + b) / 2) * (b - a)).sum(1)) / np.linalg.norm(b - a, axis=1); edge = edge.reshape(N, N)
    own = idx[:, :2] % (m * m); lo, hi = own.min(1), own.max(1); dirn = np.abs(((b - a)[:, 0] * 0.55 + (b - a)[:, 1] * 0.83) / np.linalg.norm(b - a, axis=1))      # one family of furrows runs deeper than the other
    per = np.modf(np.abs(np.sin(lo * 12.9898 + hi * 78.233)) * 43758.5453)[0]; per = (np.clip(per * 1.5 - 0.35, 0.02, 1) * (0.45 + 0.75 * dirn ** 2)).reshape(N, N); per = blur(per, 1.2)
    depth = per * (0.65 + 0.35 * np.clip(grid_noise(N, 9, rng, 2) * 0.6 + 0.5, 0, 1)); h = -0.044 * np.exp(-(edge / 0.11) ** 1.3) * depth + 0.016 * depth * (1 - np.exp(-edge / 0.22))
    k = d[:, 2].reshape(N, N) - d[:, 0].reshape(N, N); node = (k < 0.09); lab, c = nd.label(node); cen = np.array(nd.center_of_mass(node, lab, range(1, c + 1))) * mmpx if c else np.zeros((0, 2))
    pit = np.zeros((N, N), np.float32); pick = rng.random(len(cen)) < 0.34
    for cy, cx in cen[pick]:
        r = rng.uniform(0.10, 0.19); R = int(r * 4 / mmpx); iy, ix = int(cy / mmpx), int(cx / mmpx); oy, ox = np.mgrid[-R:R + 1, -R:R + 1]
        pit[np.ix_((iy + np.arange(-R, R + 1)) % N, (ix + np.arange(-R, R + 1)) % N)] += rng.uniform(0.6, 1.2) * np.exp(-((ox ** 2 + oy ** 2) * mmpx ** 2) / r ** 2)
    lump = grid_noise(N, 14, rng, 2) * 0.030 + grid_noise(N, 90, rng) * 0.0018
    H = h - 0.075 * pit + lump; H = blur(H, 0.8); s = slopes(H, mmpx); fine = h - 0.075 * pit
    s, c = shrink(s, 512), shrink(((fine - blur(fine, 26)) / 0.040)[..., None], 512)[..., 0]; write('pores', s, 0.5 + 0.34 * np.tanh(c * 1.1), mm / 1000, 90)


def crackle(rng):
    """Glaze: slow waves in the surface, and a crack net that grew crack by crack, each ending on an older one. 110 mm."""
    N, mm = 384, 110.0; px = mm / N; grid = np.zeros((N, N), bool); lines = []
    def far():
        d = nd.distance_transform_edt(~np.tile(grid, (2, 2)))[N // 2:N // 2 + N, N // 2:N // 2 + N]; d = np.roll(d, (N // 2, N // 2), (0, 1)); return d
    def grow(x, y, a, lim, width):
        for sgn in (1, -1):
            px_, py_, an = x, y, a + (0 if sgn == 1 else np.pi); pts = [(px_, py_)]; turn = rng.normal(0, 0.0022)
            for i in range(lim):
                turn = turn * 0.94 + rng.normal(0, 0.0032); an += turn + rng.normal(0, 0.018); px_ += np.cos(an); py_ += np.sin(an); pts.append((px_, py_)); iy, ix = int(py_) % N, int(px_) % N
                if i > 2 and grid[iy, ix]: break
            lines.append((pts, width)); new.extend(pts)
    first = 9
    for g in range(900):
        d = far() if g else np.full((N, N), 1e3); dm = d.max(); goal = 2.7 / px
        if g > first and dm < goal: break
        cand = np.argwhere(d >= dm * (0.80 if g > first else 0.5)); y, x = cand[rng.integers(len(cand))]; gy, gx = d[(y + 1) % N, x] - d[y - 1, x], d[y, (x + 1) % N] - d[y, x - 1]; a = np.arctan2(gy, gx) + rng.normal(0, 0.25) if g > first else rng.uniform(0, np.pi)
        new = []; grow(float(x), float(y), a, 900 if g < first else 400, 1.0 if g < first else max(0.42, min(0.9, dm * px / 9)))
        for qx, qy in new: grid[int(qy) % N, int(qx) % N] = True
    M = 4096; k = M / N; im = Image.new('L', (M, M)); dr = ImageDraw.Draw(im)
    for pts, w in lines:
        q = np.array(pts) * k; w0 = max(1, int(round(w * 0.15 / (mm / M)))); lo, hi = np.floor(q.min(0) / M).astype(int), np.floor(q.max(0) / M).astype(int)
        for i in range(lo[0], hi[0] + 1):
            for j in range(lo[1], hi[1] + 1): dr.line([tuple(p) for p in (q - [i * M, j * M])], fill=int(140 + 115 * w), width=w0)
    c = np.asarray(im, np.float32)[..., None] / 255; c = shrink(c, 1024)[..., 0]; stain = blur(c, 3.0) * 0.9 + blur(c, 9) * 1.1; vary = np.clip(0.75 + 0.35 * grid_noise(1024, 6, rng, 2), 0.25, 1.3)
    wave = grid_noise(1024, 5, rng, 3, 0.42) * 0.10; pin = np.zeros((1024, 1024), np.float32); ys, xs = rng.integers(0, 1024, (2, 34)); pin[ys, xs] = 1; pin = blur(pin, 2.2); pin /= pin.max()
    s = slopes(wave - 0.05 * pin - 0.006 * blur(c, 1.0), mm / 1024); print('  cracks', len(lines) // 2); write('ceramic', s, 0.5 - 0.46 * np.clip(c * 1.5 * vary + stain * 0.35 * vary + pin * 0.5, 0, 1) + 0.02 * grid_noise(1024, 40, rng, 2), mm / 1000, 88)


def draw_wrapped(dr, pts, N, fill, width):
    q = np.asarray(pts); lo, hi = np.floor(q.min(0) / N).astype(int), np.floor(q.max(0) / N).astype(int)
    for i in range(lo[0], hi[0] + 1):
        for j in range(lo[1], hi[1] + 1): dr.line([tuple(p) for p in (q - [i * N, j * N])], fill=fill, width=width)


def lacquer(rng):
    """Brushed lacquer that has been worn for years: faint orange peel, hairlines, a few real scratches. 80 mm."""
    M, mm = 4096, 80.0; im, deep = Image.new('L', (M, M)), Image.new('L', (M, M)); dr, dd = ImageDraw.Draw(im), ImageDraw.Draw(deep)
    main = [0.35, 1.9, 2.75]
    for i in range(1500):
        a = main[rng.integers(3)] + rng.normal(0, 0.35) if rng.random() < 0.7 else rng.uniform(0, np.pi); L = rng.exponential(9) + 2; k = rng.normal(0, 0.012); n = 14; x, y = rng.uniform(0, M, 2); pts = [(x, y)]
        for _ in range(n): x += np.cos(a) * L / n * M / mm; y += np.sin(a) * L / n * M / mm; a += k; pts.append((x, y))
        draw_wrapped(dr, pts, M, int(rng.uniform(30, 150)), int(rng.choice([1, 1, 2])))
    for i in range(24):
        a = rng.uniform(0, np.pi); L = rng.exponential(11) + 4; k = rng.normal(0, 0.02); x, y = rng.uniform(0, M, 2); pts = [(x, y)]
        for _ in range(18): x += np.cos(a) * L / 18 * M / mm; y += np.sin(a) * L / 18 * M / mm; a += k + rng.normal(0, 0.02); pts.append((x, y))
        draw_wrapped(dd, pts, M, int(rng.uniform(70, 230)), int(rng.choice([2, 2, 3, 4])))
    h = nd.gaussian_filter(np.asarray(im, np.float32) / 255, 0.7, mode='wrap') * 0.0022 + nd.gaussian_filter(np.asarray(deep, np.float32) / 255, 1.0, mode='wrap') * 0.012
    s = shrink(slopes(-h, mm / M), 1024); c = shrink((np.asarray(im, np.float32) / 255 * 0.55 + np.asarray(deep, np.float32) / 255 * 1.6)[..., None], 1024)[..., 0]
    peel = grid_noise(1024, 46, rng, 2, 0.35) * 0.0050 + grid_noise(1024, 9, rng, 2) * 0.014; scuff = np.clip(grid_noise(1024, 9, rng, 5, 0.75) - 0.9, 0, 1)
    write('lacquer', s + slopes(peel, mm / 1024), 0.5 - 0.42 * np.clip(c * 1.3, 0, 1) - 0.07 * scuff * (0.5 + 0.5 * np.clip(grid_noise(1024, 200, rng), 0, 1)), mm / 1000, 86)


def steel(rng):
    """Satin grind: lines run along u. 24 mm."""
    N, mm = 1024, 24.0; h = np.zeros((N, N), np.float32)
    for along, across, amp in ((9, 512, 0.0011), (14, 420, 0.0008), (6, 256, 0.0010), (3, 60, 0.0009)):
        z = spread(rng.standard_normal((across, along)).astype(np.float32), N); h += amp * z / z.std()
    s = shrink(slopes(h, mm / N), 512); c = shrink(((h - blur(h, 20)) / h.std())[..., None], 512)[..., 0]; nick = np.clip(grid_noise(512, 128, rng) - 3.0, 0, 1)
    write('steel', s, 0.5 + 0.17 * np.tanh(c) - 0.3 * nick, mm / 1000, 88)


def marks(rng):
    """Not a relief tile: R cloudy noise for the edge of a stain, G beads (height of a drop), B noise drawn out along v for runs.
    Each channel is spread evenly over 0..1, so a threshold t covers the share t of the surface."""
    N = 512; even = lambda a: (np.argsort(np.argsort(a.ravel())) / (a.size - 1)).reshape(a.shape).astype(np.float32)
    cloud = even(grid_noise(N, 5, rng, 6, 0.62)); bead = np.zeros((N, N), np.float32); yy, xx = np.mgrid[-24:25, -24:25]
    for i in range(1500):
        y, x = rng.integers(0, N, 2); r = min(17, 2.2 + rng.exponential(2.6))
        if cloud[y, x] < rng.random() * 0.8 or bead[y, x] > 0: continue
        e = rng.uniform(0.85, 1.2); t = 1 - (xx * e) ** 2 / r ** 2 - (yy / e) ** 2 / r ** 2; c = np.sqrt(np.clip(t, 0, 1)) * min(1, 0.45 + r / 22); ix = np.ix_((y + np.arange(-24, 25)) % N, (x + np.arange(-24, 25)) % N); bead[ix] = np.maximum(bead[ix], c)
    run = sum(a * spread(rng.standard_normal((v, u)).astype(np.float32), N) for u, v, a in ((9, 2, 1.0), (22, 3, 0.9), (52, 5, 0.6), (110, 14, 0.3)))
    im = np.stack([cloud, blur(bead, 0.6), even(run)], -1); Image.fromarray(np.round(im * 255).astype(np.uint8)).save(f'{OUT}/marks.png'); SIZE['marks'] = (0.16, 84); print('marks')


JOBS = {
    # name, scan, its width in mm, crop corner, crop size (4k pixels), tile px, relief gain, weight of thread tone and of occlusion, webp quality
    'linen': lambda: scan('linen', 'rough_linen', 270.71, 1500, 700, 2048, 1024, 1.15, 0.17, 0.20, 84),
    'wool': lambda: scan('wool', 'caban', 273.99, 700, 900, 1536, 512, 1.6, 0.26, 0.05, 86),
    'knit': lambda: scan('knit', 'ribbed_corduroy', 266.40, 600, 1200, 1024, 512, 1.0, 0.12, 0.26, 86, flat=90, deskew=36),
    'leather': lambda: scan('leather', 'brown_leather', 400.0, 300, 2300, 1400, 512, 1.0, -0.10, 0.24, 86, even=0.7),
    'pores': lambda: pores(np.random.default_rng(3)), 'ceramic': lambda: crackle(np.random.default_rng(11)),
    'lacquer': lambda: lacquer(np.random.default_rng(5)), 'steel': lambda: steel(np.random.default_rng(8)), 'marks': lambda: marks(np.random.default_rng(21)),
}
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); import json
    p = f'{OUT}/size.json'; old = json.load(open(p)) if os.path.exists(p) else {}
    for k, f in JOBS.items():
        if not ONLY or k in ONLY: f()
    old.update(SIZE); json.dump(old, open(p, 'w'), indent=1)
