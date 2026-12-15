# PROTOTYPE - NOT FOR PRODUCTION
"""Poleyn (knee guard), LEFT side; the kit mirrors it to the right.

Three closed ceramic plates plus brass rivets:
  * cop   - domed knee cop over the front of the knee with a heart-shaped
            side wing on the outer (lateral) side, its point toward the back.
  * upper - articulation lame over the bottom of the cuisse, tucked UNDER the
            cop's top edge.
  * lower - articulation lame over the top of the shin, tucked UNDER the cop's
            bottom edge.
Pivot rivets sit over the lame overlaps on both sides; a brass boss marks the
wing centre.

Everything is laid out in a knee frame (theta around the leg, s along it,
+s up the thigh, metres from the knee joint) and conformed to the leg proxy
at an explicit offset, so the layer stack is controlled numerically:
cuisse (<= 21 mm) < upper lame (>= 23.5 mm where thigh t < 0.84) < cop.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator

import armorkit as K

TH, CA = K.SKEL['thigh_l'], K.SKEL['calf_l']
PRIMS = ['thigh_l', 'knee_l', 'calf_l']
MM = 0.001
D = np.pi / 180.0

WALL = 4.5 * MM        # ceramic wall
BEAD = 2.5 * MM        # rolled edge (extra outward thickness)
STRIP = 7.0 * MM       # width of the brass edge band
GAP = 2.0 * MM         # designed air gap lame -> cop (>= 1 mm after faceting)

# Upper lame: inner offset where it lies over the cuisse (thigh t < 0.84).
UL_HIGH = 24.3 * MM
S_RULE = 0.0595        # above this s the 23 mm-over-cuisse rule applies
LL_OFF = 6.5 * MM      # lower lame inner offset over the shin


# ---------------------------------------------------------------- helpers
def sstep(e0, e1, x):
    t = np.clip((np.asarray(x, float) - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def smax(a, b, k=2.0 * MM):
    return 0.5 * (a + b + np.sqrt((a - b) ** 2 + k * k))


def axis_frame(s):
    """Origin on the bent leg axis and blended (front, lateral) axes at s."""
    s = np.asarray(s, float)
    tt = 1.0 - np.clip(s, 0, None) / TH.length
    tc = -np.clip(s, None, 0) / CA.length
    up = (s >= 0)[..., None]
    O = np.where(up, TH.head + TH.y * (TH.length * tt)[..., None],
                 CA.head + CA.y * (CA.length * tc)[..., None])
    w = sstep(0.03, -0.03, s)[..., None]
    Z = K.unit((1 - w) * TH.z + w * CA.z)
    X = K.unit((1 - w) * TH.lateral + w * CA.lateral)
    return O, Z, X


def surf(theta, s, off):
    """Points at angle theta / height s, sitting `off` metres off the leg proxy."""
    theta, s, off = np.broadcast_arrays(np.asarray(theta, float), np.asarray(s, float),
                                        np.asarray(off, float))
    O, Z, X = axis_frame(s)
    P0 = O + 0.06 * (np.cos(theta)[..., None] * Z + np.sin(theta)[..., None] * X)
    return K.conform(P0, off, prims=PRIMS, iters=25)


def knee_coords(p):
    """Approximate (theta, s) of world points in the knee frame."""
    p = np.asarray(p, float)
    yd = K.unit(TH.y + CA.y)
    z0 = K.unit(TH.z + CA.z)
    x0 = K.unit(TH.lateral + CA.lateral)
    q = p - CA.head
    return np.arctan2(q @ x0, q @ z0), -(q @ yd)


# ---------------------------------------------------------------- outlines
def medial(th):
    """0 over the front/outer side, 1 on the inner side (the upper lame steps
    down there so the left and right poleyns never meet between the knees)."""
    return sstep(-18 * D, -50 * D, th)


def point(th, width=46 * D):
    """1 at the front centre line, 0 beyond +-width: chevron points on edges."""
    return np.clip(1 - np.abs(th) / width, 0, 1) ** 1.4


def ul_top(th):
    return 0.100 + 0.006 * point(th) - 0.050 * medial(th)


def _cop_top(th):
    return 0.050 + 0.008 * point(th) - 0.012 * medial(th)


def _cop_bot(th):
    return -0.054 - 0.009 * point(th)


# heart-shaped wing (lateral): notch where it meets the cop (behind a brass
# rib), lobes above and below, point toward the back of the knee
WING_T0, WING_T1 = 44 * D, 136 * D
_HX = [0.0, 0.10, 0.22, 0.36, 0.50, 0.66, 0.83, 1.0]
_HTOP = PchipInterpolator(_HX, [0.035, 0.058, 0.073, 0.079, 0.076, 0.063, 0.038, 0.0])
_HBOT = PchipInterpolator(_HX, [-0.039, -0.061, -0.075, -0.081, -0.078, -0.065, -0.039, 0.0])


def cop_outline(th):
    th = np.asarray(th, float)
    x = np.clip((th - WING_T0) / (WING_T1 - WING_T0), 0, 1)
    top = np.where(th > WING_T0, _HTOP(x), _cop_top(th))
    bot = np.where(th > WING_T0, _HBOT(x), _cop_bot(th))
    return bot, top


def cop_top_edge(th):
    """Lowest cop/wing edge above the upper lame at theta."""
    return np.minimum(cop_outline(th)[1], _cop_top(th))


def cop_bottom_edge(th):
    """Highest cop/wing edge below the lower lame at theta."""
    return np.maximum(cop_outline(th)[0], _cop_bot(th))


def _window(fn, th, op, half=19 * D):
    th = np.asarray(th, float)
    w = np.linspace(-half, half, 39)
    return op(fn(th[..., None] + w), axis=-1)


def ul_bottom(th):
    # min over a column-spacing window so the lame stays under the wing notch
    return _window(cop_top_edge, th, np.min) - 0.010


def ll_top(th):
    return _window(cop_bottom_edge, th, np.max) + 0.0095


def ll_bottom(th):
    return -0.0995 - 0.005 * point(th)


# ---------------------------------------------------------------- offsets
def ul_offset(th, s):
    """Inner offset of the upper lame: >= 23.5 mm over the cuisse, diving in
    under the cop (deepest on the inner side)."""
    low = (18.0 - 5.5 * medial(th)) * MM
    g = sstep(0.0475, S_RULE, s)
    return low + (UL_HIGH - low) * g


def ll_offset(th, s):
    return LL_OFF + 1.0 * MM * sstep(-0.085, -0.103, s)


# dome profile (inner offset, mm) down the front centre line and on the sides
_OF = PchipInterpolator([-0.066, -0.055, -0.040, -0.020, 0.0, 0.020, 0.040, 0.060],
                        [14.0, 17.0, 24.0, 30.5, 33.5, 33.5, 31.0, 28.0])
_OS = PchipInterpolator([-0.066, -0.055, -0.040, -0.020, 0.0, 0.020, 0.040, 0.060],
                        [13.0, 14.0, 15.5, 17.0, 18.0, 18.5, 18.5, 18.5])


# wing stand-off (inner offset, mm) along theta: it flattens out and flares
# away from the leg toward its point, like a fan
_WING = PchipInterpolator([44, 62, 76, 90, 104, 117, 128, 136],
                          [27.0, 30.5, 33.0, 35.0, 37.0, 38.8, 40.0, 41.0])


def cop_design(th, s, ridge):
    sc = np.clip(s, -0.066, 0.060)
    k = np.where(th < 0, 0.88, 0.75)            # dome falls off faster on the inner side
    f = np.cos(np.clip(th * k, -np.pi / 2, np.pi / 2)) ** 2
    cop = _OS(sc) + (_OF(sc) - _OS(sc)) * f
    cop = cop + 3.0 * np.clip(1 - np.abs(th) / (18 * D), 0, 1)          # front keel
    wing = _WING(np.clip(th / D, 44, 136))
    w = sstep(38 * D, 60 * D, th)
    return ((1 - w) * cop + w * wing + ridge) * MM


class LameField:
    """Outer-surface offset of a built lame as a function of (theta, s):
    piecewise-linear over its grid, -1 where the lame is absent."""

    def __init__(self, TH_, S, outer):
        from scipy.interpolate import LinearNDInterpolator
        self.f = LinearNDInterpolator(np.c_[TH_.ravel() / D * 1e-3, S.ravel()], outer.ravel(),
                                      fill_value=-1.0)

    def __call__(self, th, s):
        return self.f(np.asarray(th) / D * 1e-3, np.asarray(s))


def cop_required(TH_, S, fields):
    """Smallest inner offset per cop vertex that clears every lame anywhere in
    the cells around that vertex (sampled), plus the air gap."""
    nu, nv = S.shape
    req = np.full(S.shape, -1.0)
    for i in range(nu):
        i0, i1 = max(i - 1, 0), min(i + 1, nu - 1)
        for j in range(nv):
            j0, j1 = max(j - 1, 0), min(j + 1, nv - 1)
            lo = S[i0:i1 + 1, j0:j1 + 1].min()
            hi = S[i0:i1 + 1, j0:j1 + 1].max()
            A, B = np.meshgrid(np.linspace(TH_[i0, j], TH_[i1, j], 9), np.linspace(lo, hi, 9))
            req[i, j] = max(np.nanmax(fl(A, B)) for fl in fields)
    return req + GAP


# ---------------------------------------------------------------- pieces
def rows_between(lo, hi, fr, strip):
    """Rows from lo to hi: an edge strip at both ends, interior at fractions fr."""
    b = np.minimum(strip, 0.25 * (hi - lo))
    a, c = lo + b, hi - b
    inner = [a + (c - a) * q for q in fr]
    return np.stack([lo] + inner + [hi], axis=-1)


def build_cop(fields):
    th = np.r_[-108, -101, -86, -70, -54, -36, -18, 0, 18, 34, 44, 50, 62, 76, 90, 104, 117, 128, 136] * D
    rib = (10, 11)                     # columns of the brass rib between cop and wing
    bot, top = cop_outline(th)
    S = rows_between(bot, top, [0, 0.2, 0.38, 0.5, 0.62, 0.8, 1.0], STRIP)   # (nu, nv)
    TH_ = np.repeat(th[:, None], S.shape[1], axis=1)
    nu, nv = S.shape
    # wing relief: a midrib running out to the heart's point; raised brass rib
    ridge = np.zeros_like(S)
    ridge[:] = [0, 0, 0, 0.8, 2.6, 0.8, 0, 0, 0]
    ridge *= (sstep(56 * D, 76 * D, th) * (1 - 0.85 * sstep(106 * D, 130 * D, th)))[:, None]
    ridge[list(rib), 1:-1] += 1.6
    off = cop_design(TH_, S, ridge)
    off = smax(off, cop_required(TH_, S, fields))
    P = surf(TH_, S, off)
    P[-1, :] = P[-1, nv // 2]          # heart tip: one exact point (welded pole)
    cg = np.full((nu - 1, nv - 1), '', object)
    cg[rib[0], :] = 'trim'
    m = K.shell(P, thickness=WALL, bead=BEAD, trim_rows=1, cell_group=cg)
    return m, P, TH_, S, off


def build_upper():
    th = np.r_[-104, np.linspace(-97, 97, 12), 104] * D
    lo, hi = ul_bottom(th), ul_top(th)
    ce = cop_top_edge(th)
    mid = np.clip(S_RULE + 1.2 * MM, ce + 3 * MM, hi - STRIP - 3 * MM)
    S = np.stack([lo, ce, mid, hi - STRIP, hi], axis=-1)
    TH_ = np.repeat(th[:, None], S.shape[1], axis=1)
    off = ul_offset(TH_, S)
    # any vertex touching a cell that reaches over the cuisse keeps the full
    # stand-off, so no facet dips under 23 mm where thigh t < 0.84
    zone = S > S_RULE - 1.5 * MM
    zp = np.pad(zone, 1)
    near = np.zeros_like(zone)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            near |= zp[1 + di:1 + di + zone.shape[0], 1 + dj:1 + dj + zone.shape[1]]
    off = np.where(near, np.maximum(off, UL_HIGH), off)
    off = off + 1.5 * MM * np.clip(1 - np.abs(TH_) / (20 * D), 0, 1) * (S > ce[:, None] + 1e-4)  # keel
    P = surf(TH_, S, off)
    t = np.full(S.shape, WALL)
    t[:, -1] += BEAD
    t[0, 2:] += BEAD
    t[-1, 2:] += BEAD
    return K.shell(P, thickness=t, bead=0.0, trim_rows=1), LameField(TH_, S, off + t)


def build_lower():
    th = np.r_[-104, np.linspace(-97, 97, 12), 104] * D
    hi = ll_top(th)
    ce = cop_bottom_edge(th)
    lo = ll_bottom(th)
    S = np.stack([lo, lo + STRIP, ce, hi], axis=-1)
    TH_ = np.repeat(th[:, None], S.shape[1], axis=1)
    off = ll_offset(TH_, S)
    off = off + 1.2 * MM * np.clip(1 - np.abs(TH_) / (20 * D), 0, 1) * (S < ce[:, None] - 1e-4)  # keel
    P = surf(TH_, S, off)
    t = np.full(S.shape, WALL)
    t[:, 0] += BEAD
    t[0, :2] += BEAD
    t[-1, :2] += BEAD
    return K.shell(P, thickness=t, bead=0.0, trim_rows=1), LameField(TH_, S, off + t)


def _ray_hits(orig, d, mesh):
    """Farthest hit along d (Moller-Trumbore) -> (point, face normal)."""
    v0, v1, v2 = (mesh.v[mesh.f[:, k]] for k in range(3))
    e1, e2 = v1 - v0, v2 - v0
    h = np.cross(d, e2)
    a = np.einsum('ij,ij->i', e1, h)
    ok = np.abs(a) > 1e-12
    f = np.where(ok, 1.0 / np.where(ok, a, 1), 0)
    s = orig - v0
    u = f * np.einsum('ij,ij->i', s, h)
    q = np.cross(s, e1)
    v = f * (q @ d)
    t = f * np.einsum('ij,ij->i', e2, q)
    hit = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 0)
    i = int(np.argmax(np.where(hit, t, -1)))
    n = K.unit(np.cross(e1[i], e2[i]))
    if n @ d < 0:
        n = -n
    return orig + d * t[i], n


def stud(mesh, th, s, r=0.0045, h=0.0025, segs=6):
    """A rivet on the outer surface of `mesh` at knee coords (th, s)."""
    p = surf(th, s, 0.0)
    o, z, x = axis_frame(s)
    d = K.unit(p - o - ((p - o) @ TH.y) * TH.y)
    p_hit, n = _ray_hits(p - d * 0.002, d, mesh)
    return K.rivet(p_hit, n, r=r, h=h, segs=segs)


def build():
    upper, f_up = build_upper()
    lower, f_lo = build_lower()
    cop = build_cop([f_up, f_lo])[0]
    studs = []
    # lame pivots, outer side (through the wing lobes) and inner side
    for th, s in ((92 * D, 0.062), (92 * D, -0.064)):
        studs.append(stud(cop, th, s))
    th_m = -95 * D
    studs.append(stud(cop, th_m, float(cop_top_edge(th_m)) - 0.0045))
    studs.append(stud(cop, th_m, float(cop_bottom_edge(th_m)) + 0.0050))
    # sun boss at the wing centre
    studs.append(stud(cop, 104 * D, 0.0, r=0.0085, h=0.0045, segs=8))
    mesh = K.merge(cop, upper, lower, *studs)

    # colliders: one hull per lame, two for the cop (domed front, outer wing)
    tc, _ = knee_coords(cop.v)
    hulls = [upper.v, lower.v, cop.v[tc < 46 * D], cop.v[tc > 38 * D]]
    return K.Part('poleyn', mesh, parent='thigh_l', pivot=K.SKEL['calf_l'].head, side='l',
                  orient='calf_l', hit_zone='knee', colliders=hulls,
                  constraint={'type': 'copy_rotation', 'source': 'calf_l', 'factor': 0.5},
                  notes='Domed knee cop with heart-shaped outer wing; one lame above (over the '
                        'cuisse) and one below (over the shin), both tucked under the cop with '
                        '>= 1 mm air gap. Armour bone follows half the knee bend.')
