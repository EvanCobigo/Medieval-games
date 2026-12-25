"""PROTOTYPE - NOT FOR PRODUCTION
The hall's geometry, as plain arrays (three.js axes: metres, y up). Used by hall_bake.py (smooth proxies for the light)
and hall_pack.py (the blocks you see). 18 bays of 20 degrees; bay 0 is centred on window 0 (lights.js start = 0.1 rad),
even bays carry a slit window, odd bays a blind niche, one of them the door with an aisle cut through the tiers.

Light map atlas: every per-bay chart sits in a cell CW pixels wide, so bay j simply adds j * CW to x. The floor disc,
the vault and the oculus have places of their own. uv1 is kept in pixels until it is packed."""
import math, numpy as np
TAU = 2 * math.pi; NB = 18; DA = TAU / NB; A0 = .1; DOOR = 5
R = (7.4, 8.5, 9.6); RISE = .4; TOP = 3 * RISE; RP = 12.35; RW = 15.0; RG = 15.5; SPRING = 9.4; CEIL = 9.75
KEY = np.array([2.4, 10.5, -3.6]); OY = 12.2; OC = KEY / KEY[1] * OY; OR = 1.35     # the oculus sits on the key's axis, so the shaft really falls through it
W, H, CW, X0 = 2048, 1536, 112, 16
# rows of the atlas: name -> (top row, rows of content)
ROW = {}; _y = 520
for n, h in [('riser0', 14), ('riser1', 14), ('riser2', 14), ('tread0', 42), ('tread1', 42), ('tread2', 128), ('wall', 176), ('rev0', 12), ('rev1', 12), ('rev2', 10), ('shaft', 176), ('plinth', 26), ('aisle', 44), ('web', 150)]:
    ROW[n] = (_y + 3, h); _y += h + 6
assert _y <= H, _y
FLOOR = (4, 4, 512)                                     # x, y, size: the disc of radius FR
FR = 7.46
cyl = lambda a, r, y: np.stack(np.broadcast_arrays(r * np.cos(a), y, r * np.sin(a)), -1)
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)

class Mesh:
    """Growing vertex arrays: p position, n normal, m macro normal (what the light map was baked with), uv metres on the stone,
    l light map pixels, c = (tone, wear, cavity, kind) in 0..1."""
    def __init__(s): s.P = []; s.N = []; s.M = []; s.U = []; s.L = []; s.C = []; s.T = []; s.k = 0
    def grid(s, P, N, M, U, L, C):
        a, b = P.shape[:2]; i = np.arange(a * b).reshape(a, b); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
        f = lambda x, d: np.broadcast_to(np.asarray(x, float), (a, b, d)).reshape(-1, d)
        P, N, M = f(P, 3), f(N, 3), f(M, 3); g = np.cross(P[q[:, 1]] - P[q[:, 0]], P[q[:, 3]] - P[q[:, 0]]) + np.cross(P[q[:, 3]] - P[q[:, 2]], P[q[:, 1]] - P[q[:, 2]])
        flip = (g * N[q].sum(1)).sum(1) < 0; q = np.where(flip[:, None], q[:, ::-1], q)
        d0 = np.linalg.norm(P[q[:, 0]] - P[q[:, 2]], axis=1); d1 = np.linalg.norm(P[q[:, 1]] - P[q[:, 3]], axis=1); sw = d1 < d0
        t = np.where(sw[:, None], np.c_[q[:, 0], q[:, 1], q[:, 3], q[:, 1], q[:, 2], q[:, 3]], np.c_[q[:, 0], q[:, 1], q[:, 2], q[:, 0], q[:, 2], q[:, 3]]).reshape(-1, 3)
        ar = np.linalg.norm(np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]), axis=1); t = t[ar > 1e-9]
        for l, x in ((s.P, P), (s.N, unit(N)), (s.M, unit(M)), (s.U, f(U, 2)), (s.L, f(L, 2)), (s.C, f(C, 4))): l.append(x)
        s.T.append(t + s.k); s.k += a * b
    def done(s):
        if not s.P: return None
        P, N, M, U, L, C, T = (np.concatenate(x) for x in (s.P, s.N, s.M, s.U, s.L, s.C, s.T))
        use = np.unique(T); mp = -np.ones(len(P), int); mp[use] = np.arange(len(use))
        return dict(P=P[use], N=N[use], M=M[use], U=U[use], L=L[use], C=C[use], T=mp[T])
def join(ms):
    ms = [m for m in ms if m]; o = 0; T = []
    for m in ms: T.append(m['T'] + o); o += len(m['P'])
    return dict({k: np.concatenate([m[k] for m in ms]) for k in 'PNMULC'}, T=np.concatenate(T))
def turn(m, a, du=0.):
    """Turns a bay about y to angle a and moves its light map cell."""
    c, s = math.cos(a), math.sin(a); Rm = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])   # row vectors: (x, z) -> angle + a
    r = dict(m); r['P'] = m['P'] @ Rm; r['N'] = m['N'] @ Rm; r['M'] = m['M'] @ Rm; r['L'] = m['L'] + [du, 0]; return r
def lin(a, b, step, lo=1): return np.linspace(a, b, max(lo, int(math.ceil(abs(b - a) / step - 1e-6))) + 1)

class Patch:
    """A smooth surface: f(s, t) -> P, n(s, t) -> N in metres, and its place in the light map: s runs along x (or y when swapped)."""
    def __init__(s, f, n, S, T, px, swap=False): s.f, s.n, s.S, s.T, s.px, s.swap = f, n, S, T, px, swap
    def l(s, a, b):
        x, y, w, h = s.px; u, v = a / s.S, b / s.T
        if s.swap: u, v = v, u
        return np.stack([x + u * w, y + v * h], -1)
    def smooth(s, M, ds, dt, s0=0, s1=None, t0=0, t1=None, tone=.5):
        a, b = np.meshgrid(lin(s0, s.S if s1 is None else s1, ds), lin(t0, s.T if t1 is None else t1, dt), indexing='ij'); n = s.n(a, b); M.grid(s.f(a, b), n, n, np.stack([a, b], -1), s.l(a, b), (tone, 0, 1, 0))
    def block(s, M, rg, s0, s1, t0, t1, bev=.012, dep=.014, lift=.003, tilt=.0015, ds=.6, dt=9., tone=None, uv=None, chip=.25, kind=0., gap=.0025, rough=.0022):
        """One stone: a face that is not quite flush or parallel, worn arrises, sometimes a broken corner, mortar line all round."""
        s0 += gap; s1 -= gap; t0 += gap; t1 -= gap; b = min(bev, (s1 - s0) * .2, (t1 - t0) * .2)
        si = lin(s0 + b, s1 - b, ds); ti = lin(t0 + b, t1 - b, dt); sl = np.r_[s0, s0 + b * .35, si, s1 - b * .35, s1]; tl = np.r_[t0, t0 + b * .35, ti, t1 - b * .35, t1]
        a, c = np.meshgrid(sl, tl, indexing='ij'); A, B2 = a.shape; ii, jj = np.meshgrid(np.arange(A), np.arange(B2), indexing='ij')
        ring = np.minimum(np.minimum(ii, A - 1 - ii), np.minimum(jj, B2 - 1 - jj))                                   # 0 joint, 1 shoulder, 2 edge of the face
        edge = (ring == 2).astype(float); jit = rg.normal(0, rough, a.shape) * (ring < 3); a = a + np.where((ii > 1) & (ii < A - 2) & (ring < 3), 0, 1) * jit * np.sign(A / 2 - ii); c = c + np.where((jj > 1) & (jj < B2 - 2) & (ring < 3), 0, 1) * jit * np.sign(B2 / 2 - jj)
        if chip and rg.random() < chip:                                                                              # a broken corner
            k = rg.uniform(.012, .05); ci, cj = rg.integers(0, 2), rg.integers(0, 2); d = np.hypot((a - (s1 if ci else s0)), (c - (t1 if cj else t0))); near = (ring < 3) & (d < k * 1.6)
            a = np.where(near, a + (1 if not ci else -1) * k * .55, a); c = np.where(near, c + (1 if not cj else -1) * k * .55, c)
        n = s.n(a, c); lift = rg.normal(0, lift); tx, ty = rg.normal(0, tilt, 2); h = lift + tx * (a - (s0 + s1) / 2) + ty * (c - (t0 + t1) / 2)
        h = np.where(ring == 0, -dep, np.where(ring == 1, h - b * .33, h)); P = s.f(a, c) + n * h[..., None]
        e = 1e-3; ds_ = unit(s.f(a + e, c) - s.f(a - e, c)); dt_ = unit(s.f(a, c + e) - s.f(a, c - e))
        os_ = np.where(ii < 2, -1., np.where(ii >= A - 2, 1., 0)); ot = np.where(jj < 2, -1., np.where(jj >= B2 - 2, 1., 0)); k = np.where(ring == 0, 1.6, np.where(ring == 1, .75, 0.))
        N = unit(n + ds_ * (os_ * k)[..., None] + dt_ * (ot * k)[..., None] - ds_ * tx - dt_ * ty)
        tone = rg.random() if tone is None else tone; off = rg.uniform(0, 7, 2) if uv is None else uv; fl = 1 if rg.random() < .5 else -1
        C = np.stack([np.full(a.shape, tone), np.where(ring == 0, 0, np.where(ring == 1, 1., edge * .55)), np.where(ring == 0, .12, np.where(ring == 1, .62, 1.)), np.full(a.shape, kind)], -1)
        M.grid(P, N, n, np.stack([a * fl, c], -1) + off, s.l(a, c), C)

def cell(row, x=0, w=CW): return (X0 + x, ROW[row][0], w, ROW[row][1])
def swept(M, rg, prof, a0, a1, dphi, row, r_ref, tone=None, wear=.004, kind=0., gap=.002, uv=None, chips=()):
    """A slab with a profile in (r, y), swept round the axis from angle a0 to a1. prof rows: r, y, nr, ny, light map row 0..1, wear, cavity, mr, my."""
    p = np.array(prof, float); g = gap / r_ref; ph = lin(a0 + g, a1 - g, dphi, 2); ph = np.r_[ph[0], ph[0] + 2.5 * g, ph[1:-1], ph[-1] - 2.5 * g, ph[-1]]; A, K = len(ph), len(p)
    a, j = np.meshgrid(ph, np.arange(K), indexing='ij'); end = np.zeros(A); end[[0, -1]] = 1
    w = rg.normal(0, 1, (A, K)); w = .5 * w + .5 * (np.roll(w, 1, 0)); w = np.where(p[:, 5] > .01, np.abs(w) * wear * p[:, 5], 0) + end[:, None] * .010
    for at, size in chips:                                                                                           # broken bits of the arris
        w += np.exp(-((ph - at) * r_ref / size) ** 2)[:, None] * p[:, 5] * size * .33
    tl = rg.normal(0, .0012); r = p[:, 0] - p[:, 2] * w; y = p[:, 1] - p[:, 3] * w + tl * (p[:, 0] - p[:, 0].mean()) * (p[:, 3] > .5) + rg.normal(0, .0012)
    P = cyl(a, r, y); rad = cyl(a, 1., 0.); up = np.array([0, 1., 0]); nr, ny = p[:, 2], p[:, 3]; tan = np.stack([-np.sin(a), 0 * a, np.cos(a)], -1)
    dw = np.gradient(w, axis=0) / np.maximum(np.gradient(ph)[:, None] * r_ref, 1e-4); dw[[0, -1]] = 0
    N = rad * nr[None, :, None] + up * ny[None, :, None] + tan * (np.clip(dw, -.8, .8) + np.where(np.arange(A) == 0, -1.4, 0)[:, None] + np.where(np.arange(A) == A - 1, 1.4, 0)[:, None])[..., None]
    Mn = rad * p[None, :, 7, None] + up * p[None, :, 8, None]
    tone = rg.random() if tone is None else tone; off = rg.uniform(0, 7, 2) if uv is None else uv; sl = np.r_[0, np.cumsum(np.hypot(np.diff(p[:, 0]), np.diff(p[:, 1])))]
    x, yy, wd, hh = cell(row); L = np.stack([x + (a / DA + .5) * wd, yy + p[None, :, 4] * hh + 0 * a], -1)
    C = np.stack([np.full(a.shape, tone), np.broadcast_to(p[:, 5], a.shape) * (1 - end[:, None] * .3), np.broadcast_to(p[:, 6], a.shape) * (1 - end[:, None] * .75), np.full(a.shape, kind)], -1)
    M.grid(P, N, Mn, np.stack([a * r_ref, np.broadcast_to(sl, a.shape)], -1) + off, L, C)

# ---- the smooth surfaces of one bay ----------------------------------------------------------------------
NOSE = .10; OVER = .045                                 # tread slab thickness at the front and how far it hangs over the riser
def p_riser(k, r=None):
    r = (R[k] + OVER) if r is None else r; S = DA * r
    return Patch(lambda s, t: cyl(s / r - DA / 2, r, k * RISE + t), lambda s, t: cyl(s / r - DA / 2, -1., 0.), S, RISE - NOSE, cell(f'riser{k}'))
def r_out(k): return R[k + 1] + OVER if k < 2 else RW
def tread_rows(k):
    """Share of the tread chart used by the front face."""
    return .10 if k < 2 else .035
def p_wall(): return Patch(lambda s, t: cyl(s / RW - DA / 2, RW, TOP + t), lambda s, t: cyl(s / RW - DA / 2, -1., 0.), DA * RW, CEIL - TOP, cell('wall'))
WIN_Y = (2.0, 8.8); GY = (2.15, 8.65); HW = .43; GW = .17; NW = .62; ND = .3                     # window: inner and glass opening; niche half width and depth
def line(p0, p1, n, T0, T1, px, swap=True, flip=1):
    """A flat strip from p0 to p1 (in plan: angle offset in metres at RW, radius), height T0..T1."""
    p0, p1 = np.array(p0, float), np.array(p1, float); S = np.linalg.norm(p1 - p0); d = (p1 - p0) / S
    f = lambda s, t: np.stack([p0[1] + d[1] * s, T0 + t, p0[0] + d[0] * s], -1); nn = -np.array([-d[0] * n, 0, d[1] * n])
    return Patch(f, lambda s, t: np.broadcast_to(nn, np.shape(s) + (3,)), S, T1 - T0, px, swap)
def reveal(side, win):
    r = 'rev0' if side < 0 else 'rev1'; px = cell(r, 2, CW - 4)
    if win: return line((side * HW, RW * math.cos(HW / RW)), (side * GW, RG), side, *WIN_Y, px)
    return line((side * NW, RW * math.cos(NW / RW)), (side * NW, RW + ND), side, *WIN_Y, px)
def flat(c, ux, uy, n, px, swap=False):
    c, ux, uy, n = (np.array(x, float) for x in (c, ux, uy, n)); S, T = np.linalg.norm(ux), np.linalg.norm(uy)
    return Patch(lambda s, t: c + s[..., None] * ux / S + t[..., None] * uy / T, lambda s, t: np.broadcast_to(n, np.shape(s) + (3,)), S, T, px, swap)
def sill(top, win):
    y = WIN_Y[1 if top else 0]; hw = HW if win else NW; r1 = RG if win else RW + ND; gy = (GY[1 if top else 0] if win else y); x, yy, w, h = cell('rev2'); px = (x + (58 if top else 2), yy, 50, h)
    n = unit(np.array([(gy - y), (r1 - RW), 0.]) * (-1 if top else 1)) if win else np.array([0, -1. if top else 1., 0]); n = n * np.sign(n[1]) * (-1 if top else 1)
    c = np.array([RW * math.cos(hw / RW), y, -hw]); return flat(c, (0, 0, 2 * hw), (r1 - c[0], gy - y, 0), n, px)
def niche_back(): x, y, w, h = cell('wall'); ph = NW / (DA * RW); t0, t1 = (WIN_Y[0] - TOP) / (CEIL - TOP), (WIN_Y[1] - TOP) / (CEIL - TOP); return flat((RW + ND, WIN_Y[0], -NW), (0, 0, 2 * NW), (0, WIN_Y[1] - WIN_Y[0], 0), (-1, 0, 0), (x + (.5 - ph) * w, y + t0 * h, 2 * ph * w, (t1 - t0) * h))

# ---- piers: plan (z across, x outward from the hall's axis), a slit cut down the front, chamfered flanks ----
PW, PD = .66, .92                                       # half width, half depth
def pier_plan(k=1., slit=True):
    w, d, c, sw, sd = PW * k, PD * k, .42 * k, .065, .15
    f = [(-w, d - .12), (-w, -d + c), (-w * .42, -d)] ; q = [(-sw, -d), (-sw, -d + sd), (sw, -d + sd), (sw, -d)] if slit else []
    return np.array(f + q + [(-z, x) for z, x in f[::-1]] + [(w - .12, d), (-w + .12, d)], float)
def ringed(pts, r):
    """Rounds every corner of a closed plan with two points r away from it; returns points, normals, wear."""
    n = len(pts); P = []; N = []; We = []
    for i in range(n):
        a, b, c = pts[i - 1], pts[i], pts[(i + 1) % n]; u, v = unit(a - b), unit(c - b); rr = min(r, .3 * np.linalg.norm(a - b), .3 * np.linalg.norm(c - b)); n0 = np.array([-u[1], u[0]]); n1 = np.array([v[1], -v[0]])
        P += [b + u * rr, b + v * rr]; N += [n0, n1]; We += [1, 1]
    return np.array(P), np.array(N), np.array(We)
def pier_ring(pts): return ringed(pts, .028)

def module(kind, seed, detail=1.):
    """The blocks of one bay (angle 0 = its centre): tiers, ambulatory floor, wall with window / niche / door, aisle vault. kind: win | blind | door."""
    rg = np.random.default_rng(seed); M = Mesh(); door = kind == 'door'
    ah = 1.0                                             # half width of the aisle, metres
    for k in range(3):
        r = R[k]; a_ais = ah / (r + .5) if door else 0
        spans = [(-DA / 2, -a_ais), (a_ais, DA / 2)] if door else [(-DA / 2, DA / 2)]
        for lo, hi in spans:
            # risers
            pt = p_riser(k); n = max(1, round((hi - lo) * r / rg.uniform(.95, 1.25))); cut = np.linspace(lo, hi, n + 1); cut[1:-1] += rg.normal(0, .06, n - 1) / r
            for a, b in zip(cut[:-1], cut[1:]): pt.block(M, rg, (a + DA / 2) * pt.S / DA, (b + DA / 2) * pt.S / DA, 0, RISE - NOSE - .012, bev=.011, ds=.45, chip=.3, kind=.5)
            # tread slabs with a worn nosing
            n = max(1, round((hi - lo) * r / rg.uniform(1.0, 1.4))); cut = np.linspace(lo, hi, n + 1); cut[1:-1] += rg.normal(0, .08, n - 1) / r; y = (k + 1) * RISE; e = tread_rows(k); b = .02
            depth = [r_out(k)] if k < 2 else [10.75]
            for a, c in zip(cut[:-1], cut[1:]):
                prof = [(r + OVER + .01, y - NOSE, 0, -1, 0, 0, .05, 0, -1), (r + .012, y - NOSE, -.3, -.95, 0, .3, .35, -1, 0), (r, y - NOSE + .012, -1, -.2, .01, .6, .8, -1, 0), (r, y - b * 1.2, -1, .12, e * .8, .8, 1, -1, 0), (r + b * .3, y - b * .3, -.7, .7, e, 1.6, 1, -.7, .7), (r + b * 1.4, y, -.1, 1, e * 1.2, .8, 1, 0, 1), (r + .22, y, 0, 1, None, 0, 1, 0, 1)]
                out = depth[0]; prof += [(out - .14, y, 0, 1, None, 0, 1, 0, 1), (out - .015, y, 0, 1, None, 0, .7 if k < 2 else .9, 0, 1), (out, y - .008, 0, 1, None, 0, .22, 0, 1)]
                lay = lambda q: q[4] if q[4] is not None else e + (1 - e) * (q[0] - r) / (r_out(k) - r)
                chips = [(rg.uniform(a, c), rg.uniform(.03, .10)) for _ in range(rg.poisson(1.1))]
                swept(M, rg, [q[:4] + (lay(q),) + q[5:] for q in prof], a, c, .11 / r / detail, f'tread{k}', r, wear=.0045, chips=chips, kind=0)
    # the ambulatory's paving behind the third tier
    x, y0, w, h = cell('tread2'); e = tread_rows(2); lay2 = lambda rr: e + (1 - e) * (rr - R[2]) / (RW - R[2]); rs = [10.75, 11.8, 12.9, 14.0, RW]
    for i in range(4):
        n = 4 if i % 2 else 3; cut = np.linspace(-DA / 2, DA / 2, n + 1); mid = (rs[i] + rs[i + 1]) / 2
        for a, c in zip(cut[:-1], cut[1:]):
            prof = [(rs[i], TOP - .008, 0, 1, lay2(rs[i]), 0, .22, 0, 1), (rs[i] + .015, TOP, 0, 1, lay2(rs[i] + .015), 0, .8, 0, 1), (rs[i + 1] - .015, TOP, 0, 1, lay2(rs[i + 1] - .015), 0, .8 if i < 3 else .4, 0, 1), (rs[i + 1], TOP - .008, 0, 1, lay2(rs[i + 1]), 0, .22, 0, 1)]
            swept(M, rg, prof, a, c, .5 / mid, 'tread2', mid, wear=0, kind=0)
    if door: aisle(M, rg, ah)
    wall(M, rg, kind)
    # radial beam and flat ceiling of the outer aisle
    pt = p_ceil(); pt.smooth(M, .9, .8, tone=.35)
    return M.done()
def p_ceil():
    S = DA * RW; f = lambda s, t: cyl(s / RW - DA / 2, RW - t, CEIL + 0 * s); return Patch(f, lambda s, t: np.broadcast_to(np.array([0, -1., 0]), np.shape(s) + (3,)), S, RW - 12.2, cell('aisle'))
def courses(rg, y0, y1, fixed):
    """Course heights that keep a joint at every fixed height."""
    ys = [y0]
    for a, b in zip([y0] + fixed, fixed + [y1]):
        n = max(1, round((b - a) / .74)); c = np.linspace(a, b, n + 1)[1:]; c[:-1] += np.random.default_rng(int(b * 100)).normal(0, .05, n - 1); ys += list(c)
    return ys
def wall(M, rg, kind):
    pt = p_wall(); S = pt.S; mid = S / 2; ys = courses(rg, TOP, CEIL, list(WIN_Y)); hw = {'win': HW, 'blind': NW, 'door': NW}[kind]
    for i, (a, b) in enumerate(zip(ys[:-1], ys[1:])):
        t0, t1 = a - TOP, b - TOP; inside = a > WIN_Y[0] - .01 and b < WIN_Y[1] + .01
        if kind == 'door': inside = b <= DOOR_H + .01; ho = DOOR_W if inside else 0
        else: ho = hw if inside else 0
        for lo, hi in ([(0, mid - ho), (mid + ho, S)] if inside else [(0, S)]):
            n = max(1, round((hi - lo) / 1.25)); st = (.5 if i % 2 else 0) / n * (hi - lo); cut = np.linspace(lo, hi, n + 1)
            if i % 2 and n > 1: cut = np.r_[lo, np.linspace(lo, hi, n + 1)[:-1] + (hi - lo) / n / 2, hi]
            cut[1:-1] += rg.normal(0, .05, len(cut) - 2)
            for c, d in zip(cut[:-1], cut[1:]): pt.block(M, rg, c, d, t0, t1, bev=.016, dep=.018, lift=.006, tilt=.003, ds=.9, chip=.22)
        if inside and kind != 'door':
            for sd in (-1, 1):
                q = reveal(sd, kind == 'win'); q.block(M, rg, 0, q.S, a - WIN_Y[0], b - WIN_Y[0], bev=.01, dep=.01, lift=.002, ds=.3, chip=0)
            if kind == 'blind': q = niche_back(); q.block(M, rg, 0, q.S, a - WIN_Y[0], b - WIN_Y[0], bev=.014, dep=.014, lift=.004, ds=.7, chip=.1)
    if kind != 'door':
        for top in (0, 1): sill(top, kind == 'win').smooth(M, .5, .3, tone=.5)
    else: doorway(M, rg)
DOOR_W, DOOR_H, DOOR_D = 1.35, 5.4, .8
def doorway(M, rg):
    x, y, w, h = cell('rev0'); H0 = TOP
    for sd, row in ((-1, 'rev0'), (1, 'rev1')):
        q = line((sd * DOOR_W, RW * math.cos(DOOR_W / RW)), (sd * DOOR_W, RW + DOOR_D), sd, TOP, DOOR_H, cell(row, 2, CW - 4)); q.block(M, rg, 0, q.S, 0, q.T, bev=.014, chip=0, dt=1.)
    c = RW * math.cos(DOOR_W / RW); x, yy, w, h = cell('rev2'); flat((c, DOOR_H, -DOOR_W), (0, 0, 2 * DOOR_W), (RW + DOOR_D - c, 0, 0), (0, -1, 0), (x + 58, yy, 50, h)).smooth(M, .6, .6); leaves(M, rg)
def leaves(M, rg):
    q = p_leaf(); Tt = q.T; m = q.S / 2; rows = np.linspace(0, Tt, 6)
    for s0, s1 in ((0, m - .012), (m + .012, q.S)):
        for a, b in zip(rows[:-1], rows[1:]):
            for c, d in ((s0, s0 + .16), (s0 + .16, s1 - .16), (s1 - .16, s1)): q.block(M, rg, c, d, a, b, bev=.02, dep=.035 if d - c < .2 else .05, lift=.002, tilt=.001, ds=.5, chip=0, kind=1., gap=.001, rough=.0006)
def p_leaf():
    x, y, w, h = cell('wall'); ph = DOOR_W / (DA * RW); t1 = (DOOR_H - TOP) / (CEIL - TOP); return flat((RW + DOOR_D, TOP, -DOOR_W), (0, 0, 2 * DOOR_W), (0, DOOR_H - TOP, 0), (-1, 0, 0), (x + (.5 - ph) * w, y, 2 * ph * w, t1 * h))
def aisle(M, rg, ah):
    """Six low steps cut into the tiers in front of the door."""
    n = 6; g = (10.7 - R[0]) / n; h = TOP / n; x, y0, w, hh = cell('tread2')
    for i in range(n):
        r = R[0] + i * g; y = (i + 1) * h; r1 = r + g if i < n - 1 else 10.75; a = ah / (r + .3); lay = lambda q, rr: q
        k = min(2, int((r - R[0]) / 1.1)); e = tread_rows(k); row = f'tread{k}'; L = lambda rr: e + (1 - e) * (min(rr, r_out(k)) - R[k]) / (r_out(k) - R[k])
        for lo, hi in ((-a, 0.02 / r), (.02 / r, a)):
            prof = [(r + .03, y - h, -1, 0, L(r), 0, .2, -1, 0), (r + .03, y - .07, -1, 0, L(r), 0, .3, -1, 0), (r + .004, y - .065, -.6, -.6, L(r), .4, .5, -1, 0), (r, y - .02, -1, .1, L(r), .8, 1, -1, 0), (r + .006, y - .006, -.7, .7, L(r), 1.6, 1, -.7, .7), (r + .03, y, -.1, 1, L(r + .03), .8, 1, 0, 1), (r1 - .01, y, 0, 1, L(r1 - .01), 0, .8, 0, 1), (r1 + .03, y - .008, 0, 1, L(r1), 0, .25, 0, 1)]
            swept(M, rg, prof, lo, hi, .12 / r, row, r, wear=.006, chips=[(rg.uniform(lo, hi), .06)] if rg.random() < .7 else [])
    for sd in (-1, 1):                                    # the cheeks of the cut
        for k in range(3):
            a = ah / (R[k] + .5); r0, r1 = R[k], r_out(k) if k < 2 else 10.75; y = (k + 1) * RISE; rr = np.linspace(r0, r1, 4); yy = np.array([y - RISE, y - RISE / 2, y - .01, y]); A, B2 = np.meshgrid(rr, yy, indexing='ij')
            tan = np.array([math.sin(a) * sd * -1 * sd, 0, 0]); an = np.full(A.shape, sd * a); n = -sd * np.stack([-np.sin(an), 0 * an, np.cos(an)], -1); x, y1, w, hh = cell(f'tread{k}'); e = tread_rows(k); lv = e + (1 - e) * (A - R[k]) / (r_out(k) - R[k])
            M.grid(cyl(an, A, B2), n, n, np.stack([A, B2], -1), np.stack([x + (an / DA + .5) * w, y1 + lv * hh], -1), np.stack([0 * A + .5, 0 * A, np.where(B2 < y - RISE + .01, .3, .9), 0 * A], -1))

def pier(seed):
    """One pier: splayed plinth, shadow gap, shaft of great blocks that tapers, head. At angle 0, radius RP."""
    rg = np.random.default_rng(seed); M = Mesh(); ys = [TOP + .74]
    while ys[-1] < SPRING - .5: ys.append(ys[-1] + rg.uniform(.82, 1.12))
    ys[-1] = SPRING; xr, yr, w, h = cell('shaft', 3, CW - 6)
    def rings(rows, row, per, wobble, tone, seedoff):
        """rows: (y, scale, inset, ny, cavity, wear, light map 0..1); per = plan function."""
        pts = [pier_ring(per(k)) for _, k, *_ in rows]; K = len(pts[0][0]); P = np.zeros((len(rows), K + 1, 3)); N = np.zeros_like(P); Mn = np.zeros_like(P); U = np.zeros((len(rows), K + 1, 2)); L = np.zeros_like(U); C = np.zeros((len(rows), K + 1, 4))
        base = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[pts[0][0], pts[0][0][:1]], axis=0), axis=1))]; x, y0, ww, hh = cell(row, 3, CW - 6); jit = rg.normal(0, wobble, K); off = rg.uniform(0, 7, 2)
        for i, (yy, k, ins, ny, cav, we, lv) in enumerate(rows):
            q, n, _ = pts[i]; j = jit + rg.normal(0, wobble * .6, K); q = q - n * (ins + np.abs(j))[:, None]; q = np.r_[q, q[:1]]; nn = np.r_[n, n[:1]]
            P[i] = np.c_[RP + q[:, 1], np.full(K + 1, yy), q[:, 0]]; Mn[i] = np.c_[nn[:, 1], np.zeros(K + 1), nn[:, 0]]; N[i] = Mn[i] + [0, ny, 0]; U[i] = np.c_[base, np.full(K + 1, yy)] + off; L[i] = np.c_[x + base / base[-1] * ww, np.full(K + 1, y0 + lv * hh)]
            C[i] = np.c_[np.full(K + 1, tone), np.full(K + 1, we), np.full(K + 1, cav), np.zeros(K + 1)]
        depth = np.r_[pts[0][0][:, 1], pts[0][0][0, 1]]; z = np.r_[pts[0][0][:, 0], pts[0][0][0, 0]]; slit = (np.abs(z) < .07) & (depth < 0) & (depth > pts[0][0][:, 1].min() + .02); C[:, slit, 2] *= .4
        M.grid(P, N, Mn, U, L, C)
    y0, y1 = TOP, SPRING; tap = lambda y: 1 - .13 * (y - y0) / (y1 - y0); lv = lambda y: (y - TOP - .7) / (SPRING - TOP - .7)
    pl = lambda y: (y - TOP) / .74
    fat = lambda k: pier_plan(k, True) * [1.16, 1.12]
    rings([(TOP - .01, 1., 0, 0, .25, 0, 0), (TOP + .03, 1., 0, 0, .7, 0, .04), (TOP + .30, 1., 0, 0, 1, 0, .4), (TOP + .47, 1., 0, .2, 1, .6, .62), (TOP + .50, .995, .004, .8, 1, 1, .66), (TOP + .66, .90, 0, .9, 1, .4, .9), (TOP + .69, .895, .02, .6, .5, .5, .95), (TOP + .705, .86, .06, 0, .08, 0, 1)], 'plinth', fat, .002, rg.random(), 0)
    for a, b in zip(ys[:-1], ys[1:]):
        k0, k1, d = tap(a), tap(b), .013; mid = (a + b) / 2
        rings([(a, k0, .02, -1, .10, 0, lv(a)), (a + d * .5, k0, .006, -.6, .55, 1, lv(a)), (a + d * 1.3, k0, 0, 0, 1, .6, lv(a + d)), (mid, tap(mid), 0, 0, 1, 0, lv(mid)), (b - d * 1.3, k1, 0, 0, 1, .6, lv(b - d)), (b - d * .5, k1, .006, .6, .55, 1, lv(b)), (b, k1, .02, 1, .10, 0, lv(b))], 'shaft', pier_plan, .0022, rg.random(), 1)
    return M.done()

# ---- vault: one rib from every pier to the ring of the oculus, webs between them ---------------------------
def rib_line(i, n=20):
    a = A0 + (i + .5) * DA; p = np.array([RP - .55, 0, 0]); p = np.array([math.cos(a) * (RP - .55), math.sin(a) * (RP - .55)]); c = OC[[0, 2]]; d = p - c; q = c + d / np.linalg.norm(d) * (OR + .42); u = np.linspace(0, 1, n)
    y = SPRING + (OY + .1 - SPRING) * np.sqrt(np.maximum(0, 1 - (1 - u) ** 2)); xz = p + (q - p) * u[:, None]; return np.c_[xz[:, 0], y, xz[:, 1]]
def vault():
    """Ribs and webs of all bays, at their real places (every rib has its own length)."""
    M = Mesh(); n = 20
    for i in range(NB):
        A, B2 = rib_line(i, n), rib_line((i + 1) % NB, n); x, y0, w, h = cell('web', (i % NB) * CW, CW); v = np.linspace(0, 1, n)
        d = np.gradient(A, axis=0); d = unit(d); side = unit(np.cross(d, [0, 1., 0])); up = unit(np.cross(side, d)); prof = [(-.26, .5, -1, 0), (-.26, .06, -1, 0), (-.20, 0, -.5, -.85), (.20, 0, .5, -.85), (.26, .06, 1, 0), (.26, .5, 1, 0)]; tp = 1 - .35 * v[:, None]
        P = np.stack([A + side * (s * tp) + up * u for s, u, _, _ in prof], 1); N = np.stack([side * a + up * b for _, _, a, b in prof], 1); lx = np.linspace(2, 20, 6)
        M.grid(P, N, N, np.stack(np.meshgrid(np.cumsum(np.r_[0, np.linalg.norm(np.diff(A, axis=0), axis=1)]), np.linspace(0, 1.5, 6), indexing='ij'), -1), np.stack([np.broadcast_to(x + lx, (n, 6)), np.broadcast_to((y0 + v * h)[:, None], (n, 6))], -1), (.4, 0, 1, 0))
        t = np.linspace(0, 1, 5); W2 = A[:, None] * (1 - t[None, :, None]) + B2[:, None] * t[None, :, None]; W2[..., 1] += .40 + .25 * np.sin(np.pi * t) * (1 - v[:, None] * .7)
        du = np.gradient(W2, axis=0); dv = np.gradient(W2, axis=1); N = unit(np.cross(du, dv)); N *= -np.sign(N[..., 1:2] + 1e-9)
        M.grid(W2, N, N, W2[..., [0, 2]], np.stack([np.broadcast_to(x + 26 + t * (w - 30), (n, 5)), np.broadcast_to((y0 + v * h)[:, None], (n, 5))], -1), (.3, 0, 1, 0))
        # the wall between the outer aisle's ceiling and the springing of the web
        a0, a1 = A0 + (i + .5) * DA, A0 + (i + 1.5) * DA; aa = np.linspace(a0, a1, 5); top = W2[0]; P = np.stack([cyl(aa, 12.2, CEIL), top], 1); N = -cyl(aa, 1., 0.)[:, None] * np.ones((5, 2, 1))
        M.grid(P, N, N, np.stack([np.broadcast_to(((aa - a0) * 12)[:, None], (5, 2)), P[..., 1]], -1), np.stack([np.broadcast_to((x + 26 + t * (w - 30))[:, None], (5, 2)), np.full((5, 2), y0 + .5)], -1), (.3, 0, .8, 0))
    return M.done()
RING = (540, 8, 480, 60)                                # light map place of the oculus ring and well
def oculus():
    M = Mesh(); K = 49; a = np.linspace(0, TAU, K); ax = KEY / np.linalg.norm(KEY); prof = [(OR + .62, OY + .55, 1, -.2, 0), (OR + .60, OY + .02, .7, -.7, .2), (OR + .50, OY - .05, .2, -1, .25), (OR + .10, OY - .05, -.2, -1, .45), (OR, OY + .06, -1, -.4, .5), (OR, OY + .8, -1, 0, .75), (OR, OY + 1.6, -1, 0, 1.)]
    P = np.zeros((K, len(prof), 3)); N = np.zeros_like(P); L = np.zeros((K, len(prof), 2)); x, y, w, h = RING
    for j, (r, yy, nr, ny, v) in enumerate(prof):
        c = ax / ax[1] * yy; P[:, j] = np.c_[c[0] + r * np.cos(a), np.full(K, yy), c[2] + r * np.sin(a)]; N[:, j] = np.c_[nr * np.cos(a), np.full(K, ny), nr * np.sin(a)]; L[:, j] = np.c_[x + a / TAU * w, np.full(K, y + v * h)]
    M.grid(P, N, N, np.stack([np.broadcast_to((a * OR)[:, None], (K, len(prof))), P[..., 1]], -1), L, (.6, 0, 1, 0)); return M.done()

# ---- glass, floor disc, smooth proxies for the bake --------------------------------------------------------
def glass(i):
    a = A0 + i * 2 * DA; c = cyl(a, RG, 5.4); t = np.array([-math.sin(a), 0, math.cos(a)]) * GW; u = np.array([0, 3.25, 0.]); return np.array([c - t - u, c + t - u, c + t + u, c - t + u])
def floor_disc(nr=(0, .6, 1.4, 2.4, 3.6, 5., 6.2, 7.2, FR), K=96):
    M = Mesh(); a = np.linspace(0, TAU, K + 1); r, aa = np.meshgrid(np.array(nr, float), a, indexing='ij'); P = cyl(aa, r, 0.); up = np.array([0, 1., 0]); x, y, s = FLOOR
    M.grid(P, up, up, P[..., [0, 2]], np.stack([x + (P[..., 0] / FR + 1) / 2 * s, y + (P[..., 2] / FR + 1) / 2 * s], -1), (.5, 0, 1, 0)); return M.done()
def proxy(j):
    """Smooth surfaces of bay j at angle 0: what the bake sees and lights."""
    M = Mesh(); kind = kind_of(j); up = np.array([0, 1., 0]); K = 9; a = np.linspace(-DA / 2, DA / 2, K)
    def strip(rows, row):                                 # rows of (r, y, light map 0..1), one flat normal per strip
        x, y0, w, h = cell(row)
        for (r0, y_0, l0), (r1, y_1, l1) in zip(rows[:-1], rows[1:]):
            if l0 is None or l1 is None: L = np.full((K, 2, 2), -50.)
            else: L = np.stack([np.broadcast_to((x + (a / DA + .5) * w)[:, None], (K, 2)), np.broadcast_to(y0 + np.array([l0, l1]) * h, (K, 2))], -1)
            P = np.stack([cyl(a, r0, y_0), cyl(a, r1, y_1)], 1); d = np.array([r1 - r0, y_1 - y_0]); n2 = np.array([-d[1], d[0]]) / np.linalg.norm(d); N = cyl(a, n2[0], n2[1])[:, None] * np.ones((K, 2, 1)); M.grid(P, N, N, P[..., :2], L, (.5, 0, 1, 0))
    if kind != 'door':
        for k in range(3):
            y = (k + 1) * RISE; e = tread_rows(k); strip([(R[k] + OVER, y - RISE, 0), (R[k] + OVER, y - NOSE, 1)], f'riser{k}'); strip([(R[k] + OVER, y - NOSE, None), (R[k], y - NOSE, None)], 'riser0'); strip([(R[k], y - NOSE, 0), (R[k], y, e)], f'tread{k}'); strip([(R[k], y, e), (r_out(k), y, 1)], f'tread{k}')
    else:
        ah = 1.0
        for k in range(3):
            y = (k + 1) * RISE; e = tread_rows(k); al = ah / (R[k] + .5)
            for lo, hi in ((-DA / 2, -al), (al, DA / 2)):
                a = np.linspace(lo, hi, K); strip([(R[k] + OVER, y - RISE, 0), (R[k] + OVER, y - NOSE, 1)], f'riser{k}'); strip([(R[k] + OVER, y - NOSE, None), (R[k], y - NOSE, None)], 'riser0'); strip([(R[k], y - NOSE, 0), (R[k], y, e)], f'tread{k}'); strip([(R[k], y, e), (r_out(k) if k < 2 else 10.7, y, 1 if k < 2 else e + (1 - e) * (10.7 - R[2]) / (RW - R[2]))], f'tread{k}')
            for sd in (-1, 1):
                rr = np.array([R[k], r_out(k) if k < 2 else 10.7]); yy = np.array([y - RISE, y]); A, B2 = np.meshgrid(rr, yy, indexing='ij'); an = np.full(A.shape, sd * al); n = -sd * np.stack([-np.sin(an), 0 * an, np.cos(an)], -1); M.grid(cyl(an, A, B2), n, n, A[..., None] * [1, 1], np.full(A.shape + (2,), -50.), (.5, 0, 1, 0))
        n = 6; g = (10.7 - R[0]) / n; h = TOP / n
        for i in range(n):
            r = R[0] + i * g; y = (i + 1) * h; k = min(2, int((r + .01 - R[0]) / 1.1)); e = tread_rows(k); f = lambda rr: e + (1 - e) * (min(rr, r_out(k)) - R[k]) / (r_out(k) - R[k]); al = ah / (r + .3); a = np.linspace(-al, al, K); strip([(r, y - h, None), (r, y, None)], 'riser0'); strip([(r, y, f(r)), (r + g, y, f(r + g))], f'tread{k}')
        a = np.linspace(-DA / 2, DA / 2, K); e = tread_rows(2); strip([(10.7, TOP, e + (1 - e) * (10.7 - R[2]) / (RW - R[2])), (RW, TOP, 1)], 'tread2')
    pt = p_wall(); S = pt.S; m = S / 2; hw = {'win': HW, 'blind': NW, 'door': DOOR_W}[kind]; lo, hi = (WIN_Y if kind != 'door' else (TOP, DOOR_H)); t0, t1 = lo - TOP, hi - TOP
    pt.smooth(M, .5, 1., 0, m - hw); pt.smooth(M, .5, 1., m + hw, S)
    if t0 > 0: pt.smooth(M, .5, 1., m - hw, m + hw, 0, t0)
    pt.smooth(M, .5, 1., m - hw, m + hw, t1, pt.T)
    if kind == 'door':
        for sd, row in ((-1, 'rev0'), (1, 'rev1')): line((sd * DOOR_W, RW * math.cos(DOOR_W / RW)), (sd * DOOR_W, RW + DOOR_D), sd, TOP, DOOR_H, cell(row, 2, CW - 4)).smooth(M, .5, 1.)
        c = RW * math.cos(DOOR_W / RW); x, yy, w, h = cell('rev2'); flat((c, DOOR_H, -DOOR_W), (0, 0, 2 * DOOR_W), (RW + DOOR_D - c, 0, 0), (0, -1, 0), (x + 58, yy, 50, h)).smooth(M, .6, .6); p_leaf().smooth(M, .7, .7); flat((c, TOP, -DOOR_W), (0, 0, 2 * DOOR_W), (RW + DOOR_D - c, 0, 0), (0, 1, 0), (x + 2, yy, 50, h)).smooth(M, .6, .6)
    else:
        for sd in (-1, 1): reveal(sd, kind == 'win').smooth(M, .2, .8)
        for top in (0, 1): sill(top, kind == 'win').smooth(M, .5, .3)
        if kind == 'blind': niche_back().smooth(M, .5, .8)
    p_ceil().smooth(M, .6, .7); return M.done()
def pier_proxy():
    M = Mesh(); q, n, _ = pier_ring(pier_plan(1.)); K = len(q); base = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[q, q[:1]], axis=0), axis=1))]
    def rings(rows, row, mul=(1, 1)):
        x, y0, w, h = cell(row, 3, CW - 6)
        for e in range(K):                                # flat faces, one normal per edge of the plan
            f = (e + 1) % K; u = (q[f] - q[e]); nn = unit(np.array([-u[1], u[0]])) * -1; nn = nn * np.sign(nn @ (n[e] + n[f]))
            for (ya, ka, la), (yb, kb, lb) in zip(rows[:-1], rows[1:]):
                P = np.array([[(RP + q[i][1] * kk * mul[1], yy, q[i][0] * kk * mul[0]) for yy, kk in ((ya, ka), (yb, kb))] for i in (e, f)]); sl = (ka - kb) * .7 / max(yb - ya, 1e-6); N = np.array([nn[1], sl, nn[0]]); L = np.array([[(x + base[e + t] / base[-1] * w, y0 + l * h) for l in (la, lb)] for t in (0, 1)]); M.grid(P, N, N, L, L, (.5, 0, 1, 0))
    lv = lambda y: (y - TOP - .7) / (SPRING - TOP - .7)
    rings([(TOP, 1., 0), (TOP + .49, 1., .64), (TOP + .70, .89, 1)], 'plinth', (1.16, 1.12)); rings([(TOP + .69, 1., 0), (4., 1 - .13 * (4 - TOP) / (SPRING - TOP), lv(4.)), (6.7, 1 - .13 * (6.7 - TOP) / (SPRING - TOP), lv(6.7)), (SPRING + .3, .87, 1)], 'shaft'); return M.done()
def kind_of(j): return 'win' if j % 2 == 0 else ('door' if j == DOOR else 'blind')
bay_angle = lambda j: A0 + j * DA
def all_proxies():
    ms = [turn(proxy(j), bay_angle(j), j * CW) for j in range(NB)]; pp = pier_proxy(); ms += [turn(pp, bay_angle(j) + DA / 2, j * CW) for j in range(NB)]; ms += [vault(), oculus()]; return join(ms)
VARIANTS = {'win': [11, 12, 13], 'blind': [21, 22, 23], 'door': [31]}; PIERS = [41, 42, 43]

# ---- the crowd: where each witness stands (three rows, uneven groups, the aisle left free) ------------------
def crowd(n=78, seed=5, shapes=3):
    rg = np.random.default_rng(seed); W2 = []; rows = [(0, 7.98, 30), (1, 9.07, 28), (2, 10.2, n - 58)]; da = bay_angle(DOOR)
    for row, r, c in rows:
        gaps = rg.gamma(2.2, 1., c); gaps = .62 + gaps / gaps.sum() * (TAU * r - .62 * c - 2.6); a = da + (1.3 + np.cumsum(gaps) - gaps[0] * .5) / r
        for i, t in enumerate(a):
            rr = r + rg.normal(0, .07); W2.append(dict(a=float(t), r=float(rr), y=(row + 1) * RISE, row=row, turn=float(np.clip(rg.normal(0, .2), -.5, .5)), s=float(np.clip(rg.normal(1, .035), .92, 1.08)), w=float(np.clip(rg.normal(1, .05), .9, 1.12)), shape=int(rg.integers(0, 12)) % shapes, flip=bool(rg.random() < .5), tone=float(rg.random()), pale=bool(rg.random() < .16), ph=float(rg.random() * TAU)))
    return W2
if __name__ == '__main__':
    tot = 0
    for k, v in VARIANTS.items():
        for s in v: m = module(k, s); print(k, s, len(m['P']), 'verts', len(m['T']), 'tris', 'uv1 x', m['L'][:, 0].min().round(1), m['L'][:, 0].max().round(1)); tot += len(m['T']) / len(v) * {'win': 9, 'blind': 8, 'door': 1}[k]
    p = pier(41); print('pier', len(p['P']), len(p['T'])); v = vault(); o = oculus(); f = floor_disc(); print('vault', len(v['P']), len(v['T']), 'oculus', len(o['T']), 'floor', len(f['T'])); tot += 18 * len(p['T']) + len(v['T']) + len(o['T']) + len(f['T']); print('hall triangles', int(tot)); pr = all_proxies(); print('proxy', len(pr['P']), len(pr['T'])); print('atlas rows used', _y)
    print('oculus centre', OC)
