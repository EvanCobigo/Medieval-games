"""PROTOTYPE - NOT FOR PRODUCTION
A small cloth solver (position based, many small steps) and a tailor: flat cut panels are placed round the body,
sewn, gathered at the bands and dropped into the fighting stance. The body is the collider."""
import numpy as np, time
from numba import njit
from scipy.spatial import cKDTree
from bone_lib import *


@njit(cache=True, fastmath=True)
def _frame(x, v, w, nsub, h, g, drag, E, L, aE, S, sL, B, aB, pin, pa, pb, P0, N0, P1, N1, thick, mu, pairs, pth, pmu, vmax):
    n = len(x); h2 = h * h; xp = x.copy()
    for s in range(nsub):
        t = (s + 1) / nsub; t0 = s / nsub; k = max(0.0, 1 - drag * h)
        for i in range(n):
            if w[i] == 0: xp[i] = x[i]; continue
            v[i, 1] += g * h; sp = (v[i, 0] ** 2 + v[i, 1] ** 2 + v[i, 2] ** 2) ** .5; q = k * (vmax / sp if sp > vmax else 1.0)
            for c in range(3): v[i, c] *= q; xp[i, c] = x[i, c]; x[i, c] += v[i, c] * h
        for a in range(len(pin)):
            i = pin[a]
            for c in range(3): x[i, c] = pa[a, c] + (pb[a, c] - pa[a, c]) * t
        for e in range(len(E)):                                         # threads and diagonals
            i, j = E[e, 0], E[e, 1]; ws = w[i] + w[j]
            if ws == 0: continue
            dx = x[i, 0] - x[j, 0]; dy = x[i, 1] - x[j, 1]; dz = x[i, 2] - x[j, 2]; d = (dx * dx + dy * dy + dz * dz) ** .5 + 1e-12
            q = -(d - L[e]) / (ws + aE[e] / h2) / d
            a = q * w[i]; b = q * w[j]; x[i, 0] += a * dx; x[i, 1] += a * dy; x[i, 2] += a * dz; x[j, 0] -= b * dx; x[j, 1] -= b * dy; x[j, 2] -= b * dz
        for e in range(len(S)):                                         # seams being drawn together
            i, j = S[e, 0], S[e, 1]; ws = w[i] + w[j]
            if ws == 0: continue
            dx = x[i, 0] - x[j, 0]; dy = x[i, 1] - x[j, 1]; dz = x[i, 2] - x[j, 2]; d = (dx * dx + dy * dy + dz * dz) ** .5 + 1e-12
            if d <= sL[e]: continue
            q = -(d - sL[e]) / ws / d * .5
            a = q * w[i]; b = q * w[j]; x[i, 0] += a * dx; x[i, 1] += a * dy; x[i, 2] += a * dz; x[j, 0] -= b * dx; x[j, 1] -= b * dy; x[j, 2] -= b * dz
        for e in range(len(B)):                                         # bending: a - 2c + b
            i, c0, j = B[e, 0], B[e, 1], B[e, 2]; ws = w[i] + 4 * w[c0] + w[j]
            if ws == 0: continue
            q = -1.0 / (ws + aB[e] / h2)
            for c in range(3):
                r = (x[i, c] - 2 * x[c0, c] + x[j, c]) * q; x[i, c] += w[i] * r; x[c0, c] -= 2 * w[c0] * r; x[j, c] += w[j] * r
        for e in range(len(pairs)):                                     # layers keep their distance
            i, j = pairs[e, 0], pairs[e, 1]; ws = w[i] + w[j]
            if ws == 0: continue
            dx = x[i, 0] - x[j, 0]; dy = x[i, 1] - x[j, 1]; dz = x[i, 2] - x[j, 2]; d2 = dx * dx + dy * dy + dz * dz
            if d2 >= pth[e] * pth[e] or d2 < 1e-14: continue
            d = d2 ** .5; q = (pth[e] - d) / ws / d; a = q * w[i]; b = q * w[j]
            x[i, 0] += a * dx; x[i, 1] += a * dy; x[i, 2] += a * dz; x[j, 0] -= b * dx; x[j, 1] -= b * dy; x[j, 2] -= b * dz
            for c in range(3):
                r = ((x[i, c] - xp[i, c]) - (x[j, c] - xp[j, c])) * pmu / ws; x[i, c] -= r * w[i]; x[j, c] += r * w[j]
        for i in range(n):                                              # the body
            if w[i] == 0: continue
            nx = N0[i, 0] + (N1[i, 0] - N0[i, 0]) * t; ny = N0[i, 1] + (N1[i, 1] - N0[i, 1]) * t; nz = N0[i, 2] + (N1[i, 2] - N0[i, 2]) * t
            px = P0[i, 0] + (P1[i, 0] - P0[i, 0]) * t; py = P0[i, 1] + (P1[i, 1] - P0[i, 1]) * t; pz = P0[i, 2] + (P1[i, 2] - P0[i, 2]) * t
            d = (x[i, 0] - px) * nx + (x[i, 1] - py) * ny + (x[i, 2] - pz) * nz - thick[i]
            if d < 0:
                m = min(-d, .004); x[i, 0] += m * nx; x[i, 1] += m * ny; x[i, 2] += m * nz
                tx = x[i, 0] - xp[i, 0] - (P1[i, 0] - P0[i, 0]) / nsub; ty = x[i, 1] - xp[i, 1] - (P1[i, 1] - P0[i, 1]) / nsub; tz = x[i, 2] - xp[i, 2] - (P1[i, 2] - P0[i, 2]) / nsub
                dn = tx * nx + ty * ny + tz * nz; tx -= dn * nx; ty -= dn * ny; tz -= dn * nz; tl = (tx * tx + ty * ty + tz * tz) ** .5 + 1e-12
                q = min(1.0, mu * m / tl); x[i, 0] -= q * tx; x[i, 1] -= q * ty; x[i, 2] -= q * tz
        for i in range(n):
            for c in range(3): v[i, c] = (x[i, c] - xp[i, c]) / h


class Cloth:
    """A welded quad sheet. P: flat pattern position of every vertex (per panel), used for rest lengths."""
    def __init__(s, x, F, Pq, dens=0.3, bend=6e-5, shear=2e-4, stretch=2e-6, thick=0.004, layer=0.006, mu=0.45):
        s.x = x.astype(float).copy(); s.v = np.zeros_like(s.x); s.F = F; s.Pq = Pq; n = len(x)     # Pq: (nf,4,2) pattern corners per quad
        d1, d2 = Pq[:, 2] - Pq[:, 0], Pq[:, 3] - Pq[:, 1]; A = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) / 2; m = np.zeros(n)
        for k in range(4): np.add.at(m, F[:, k], A / 4 * dens)
        s.m = np.maximum(m, 1e-7); s.w = 1 / s.m; s.w0 = s.w.copy(); s.thick = np.full(n, thick); s.layer = layer; s.mu = mu; s.drag = 1.5
        e = []; l = []; dia = []
        for a, b in ((0, 1), (1, 2), (2, 3), (3, 0), (0, 2), (1, 3)): e.append(F[:, [a, b]]); l.append(np.linalg.norm(Pq[:, a] - Pq[:, b], axis=1)); dia.append(np.full(len(F), (a, b) in ((0, 2), (1, 3))))
        e = np.concatenate(e); l = np.concatenate(l); dia = np.concatenate(dia); e = np.sort(e, 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel()
        s.E = u; s.L = np.bincount(inv, l) / np.bincount(inv); s.isdia = np.bincount(inv, dia) > 0; s.L0 = s.L.copy()
        s.aE = np.where(s.isdia, shear, stretch)
        # straight-through neighbours across each edge, for bending
        nx = {}
        q = F; B = []
        ek = {}
        for k in range(4):
            a, b, c, d = q[:, k], q[:, (k + 1) % 4], q[:, (k + 2) % 4], q[:, (k + 3) % 4]   # edge a-b, far side d (next to a), c (next to b)
            for f in range(len(q)):
                key = (min(a[f], b[f]), max(a[f], b[f])); o = (d[f], c[f]) if a[f] < b[f] else (c[f], d[f])
                if key in ek: p = ek[key]; B.append((p[0], key[0], o[0])); B.append((p[1], key[1], o[1]))
                else: ek[key] = o
        B = np.array(B, np.int64).reshape(-1, 3); B = np.unique(np.where((B[:, 0] < B[:, 2])[:, None], B, B[:, ::-1]), axis=0); s.B = B[B[:, 0] != B[:, 2]]
        hbar = np.median(s.L[~s.isdia]); s.hbar = hbar; s.aB = np.full(len(s.B), hbar * hbar / bend)
        rng = np.random.default_rng(1); s.perm()
        s.S = np.zeros((0, 2), np.int64); s.sL = np.zeros(0); s.pin = np.zeros(0, np.int64); s.pa = np.zeros((0, 3)); s.frameno = 0

    def perm(s):
        r = np.random.default_rng(3); p = r.permutation(len(s.E)); s.E, s.L, s.L0, s.aE, s.isdia = s.E[p], s.L[p], s.L0[p], s.aE[p], s.isdia[p]
        p = r.permutation(len(s.B)); s.B, s.aB = s.B[p], s.aB[p]

    def pairs(s, extra=0.004):
        t = cKDTree(s.x); r = s.layer + extra; p = t.query_pairs(r, output_type='ndarray')
        if not len(p): return p.astype(np.int64), np.zeros(0)
        if not hasattr(s, 'near'):
            from scipy.sparse import coo_matrix
            n = len(s.x); E = s.E; A = coo_matrix((np.ones(len(E) * 2), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(n, n)).tocsr(); A = A + A @ A; A.data[:] = 1; s.near = A
        k = np.asarray(s.near[p[:, 0], p[:, 1]]).ravel() == 0; p = p[k]
        return p.astype(np.int64), np.full(len(p), s.layer)

    def step(s, body0, body1, pinb=None, g=-9.81, nsub=20, fps=60., selfcol=True, vmax=3.0):
        """One frame; body0 and body1 are (points, normals) at its start and end; pinb: where the pinned vertices go."""
        i = cKDTree(body1[0]).query(s.x + s.v / fps * .5, k=1, workers=2)[1]
        pr, pt = s.pairs() if selfcol else (np.zeros((0, 2), np.int64), np.zeros(0)); pb = s.pa if pinb is None else pinb
        _frame(s.x, s.v, s.w, nsub, 1 / fps / nsub, g, s.drag, s.E, s.L, s.aE, s.S, s.sL, s.B, s.aB, s.pin, s.pa, pb, body0[0][i], body0[1][i], body1[0][i], body1[1][i], s.thick, s.mu, pr, pt, .15, vmax)
        s.pa = pb.copy(); s.frameno += 1

    def set_pins(s, idx, pos=None):
        s.w = s.w0.copy(); s.pin = np.asarray(idx, np.int64); s.w[s.pin] = 0; s.pa = (s.x[s.pin] if pos is None else pos).copy()


# ---- the tailor -------------------------------------------------------------------------------
class Panel:
    """A flat piece on a square grid. warp(u,v) gives the true cut of grid point (u,v); place(u,v) the start position."""
    def __init__(s, name, u0, u1, v0, v1, h, keep=None, warp=None, place=None, flip=False):
        nu = int(round((u1 - u0) / h)) + 1; nv = int(round((v1 - v0) / h)) + 1; s.name = name; s.nu, s.nv = nu, nv
        uu, vv = np.meshgrid(np.linspace(u0, u1, nu), np.linspace(v0, v1, nv)); s.u, s.v = uu.ravel(), vv.ravel(); s.h = h
        k = np.ones(nu * nv, bool) if keep is None else keep(s.u, s.v); idx = np.arange(nu * nv).reshape(nv, nu)
        q = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4); q = q[k[q].all(1)]
        used = np.unique(q); m = np.full(nu * nv, -1); m[used] = np.arange(len(used)); s.F = m[q]; s.grid = m.reshape(nv, nu)
        if flip: s.F = s.F[:, ::-1]
        s.u, s.v = s.u[used], s.v[used]; s.P = np.stack(warp(s.u, s.v) if warp else (s.u, s.v), 1); s.x = place(s.u, s.v); s.n = len(used)

    def pick(s, f): return np.where(f(s.u, s.v))[0]


class Garment:
    def __init__(s, panels):
        s.panels = panels; o = 0; s.off = {}
        for p in panels: s.off[p.name] = o; o += p.n
        s.n = o; s.x = np.concatenate([p.x for p in panels]); s.F = np.concatenate([p.F + s.off[p.name] for p in panels]); s.P = np.concatenate([p.P for p in panels]); s.uv0 = np.concatenate([np.c_[p.u, p.v] for p in panels])
        s.pid = np.concatenate([np.full(p.n, i) for i, p in enumerate(panels)]); s.seams = []

    def seam(s, a, fa, b, fb):
        """Sew the points of panel a chosen by fa to the nearest-numbered points of b chosen by fb (same count, same order)."""
        A = {p.name: p for p in s.panels}; ia = A[a].pick(fa); ib = A[b].pick(fb)
        assert len(ia) == len(ib), (a, b, len(ia), len(ib)); s.seams.append(np.c_[ia + s.off[a], ib + s.off[b]])

    def ids(s, name, f): p = {p.name: p for p in s.panels}[name]; return p.pick(f) + s.off[name]

    def cloth(s, **k): c = Cloth(s.x, s.F, s.P[s.F], **k); c.S = np.concatenate(s.seams).astype(np.int64) if s.seams else c.S; c.sL = np.linalg.norm(c.x[c.S[:, 0]] - c.x[c.S[:, 1]], axis=1); return c

    def weld(s, c, **k):
        """Seams become shared vertices. Returns the welded cloth and the map from panel vertex to welded vertex."""
        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components
        n = s.n; S = c.S; nc, lab = connected_components(coo_matrix((np.ones(len(S)), (S[:, 0], S[:, 1])), shape=(n, n)), directed=False); x = np.zeros((nc, 3)); np.add.at(x, lab, c.x); cnt = np.bincount(lab, minlength=nc); x /= cnt[:, None]
        v = np.zeros((nc, 3)); np.add.at(v, lab, c.v); d = Cloth(x, lab[s.F], s.P[s.F], **k); d.v = v / cnt[:, None]; return d, lab


# ---- bands ------------------------------------------------------------------------------------
def ring(pts, center, axis, ref, half=.012):
    """Radius of a body part around an axis as a function of the angle from ref; also the axis frame."""
    axis = U(np.asarray(axis, float)); ref = np.asarray(ref, float); ref = U(ref - axis * ref.dot(axis)); o = np.cross(axis, ref); d = pts - center; k = np.abs(d @ axis) < half; d = d[k]
    a = np.arctan2(d @ o, d @ ref); r = np.hypot(d @ o, d @ ref); bins = np.linspace(-np.pi, np.pi, 37); ii = np.digitize(a, bins) - 1
    rr = np.array([r[ii == q].max() if (ii == q).any() else np.nan for q in range(36)]); ok = ~np.isnan(rr); cc = (bins[:-1] + bins[1:]) / 2; rr = np.interp(cc, cc[ok], rr[ok]); rr = np.maximum(rr, (np.roll(rr, 1) + np.roll(rr, -1)) / 2)
    f = lambda th: np.interp((th + np.pi) % (2 * np.pi) - np.pi, np.r_[cc - 2 * np.pi, cc, cc + 2 * np.pi], np.r_[rr, rr, rr]); return f, axis, ref, o


def wobble(rng):
    """Uneven pleats round a band: a sum of a few waves with random phase."""
    return lambda p, amp, n: sum(amp / (1 + .4 * q) * np.sin(p * (n + 3 * q) + rng.uniform(0, 6.28)) for q in range(3)) / 1.6
