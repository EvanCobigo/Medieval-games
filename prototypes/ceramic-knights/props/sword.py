# PROTOTYPE - NOT FOR PRODUCTION
"""The knight's sword: a thick ceramic hand-and-a-half longsword.

Frame (sword-local, the animation system depends on it):
    origin = centre of the crossguard where the blade leaves it (blade shoulder)
    +Y     = along the blade toward the tip (tip at y = 0.72)
    +Z     = true edge (edges run along +-Z), flats face +-X

Components (each a closed volume): blade (blade / edge / rune), quillon bar
with knob terminals, ecusson with sun bosses and two langets, leather grip,
brass ferrule and riser, wheel pommel with sun-star bosses, peen block.
"""
import numpy as np

import armorkit as K

X = np.array([1.0, 0.0, 0.0])
Y = np.array([0.0, 1.0, 0.0])
Z = np.array([0.0, 0.0, 1.0])


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------
def tube(rings, groups, start=None, end=None, start_pole=None, end_pole=None, cap_group=None):
    """Closed solid through rings (n, m, 3) with per-quad groups.

    groups: a group name or an (n-1, m) array of names (quad j joins ring
    vertices j and j+1). Ends are closed by a fan to the ring centroid, or to
    start_pole / end_pole (a single apex vertex: points, knob tips)."""
    R = np.asarray(rings, float)
    n, m, _ = R.shape
    G = np.broadcast_to(np.asarray(groups, object), (n - 1, m))
    V = list(R.reshape(-1, 3))
    F, FG = [], []
    for i in range(n - 1):
        for j in range(m):
            a, b = i * m + j, i * m + (j + 1) % m
            c, d = b + m, a + m
            g = K.gid(G[i, j])
            if np.linalg.norm(V[a] - V[c]) <= np.linalg.norm(V[b] - V[d]):
                F += [(a, b, c), (a, c, d)]
            else:
                F += [(a, b, d), (b, c, d)]
            FG += [g, g]
    cg0 = K.gid(cap_group or G[0, 0])
    cg1 = K.gid(cap_group or G[-1, 0])
    s = len(V)
    V.append(R[0].mean(0) if start_pole is None else np.asarray(start_pole, float))
    e = len(V)
    V.append(R[-1].mean(0) if end_pole is None else np.asarray(end_pole, float))
    for j in range(m):
        F.append((s, (j + 1) % m, j))
        FG.append(cg0)
        F.append((e, (n - 1) * m + j, (n - 1) * m + (j + 1) % m))
        FG.append(cg1)
    mesh = K.Mesh(np.array(V), np.array(F), np.array(FG))
    if K._signed_volume(mesh.v, mesh.f) < 0:
        mesh.f = mesh.f[:, ::-1].copy()
    return mesh


def octagon(a, b, c=0.42):
    """Chamfered rectangle (8 points, CCW) with half extents a, b."""
    return np.array([(a, -b * c), (a, b * c), (a * c, b), (-a * c, b),
                     (-a, b * c), (-a, -b * c), (-a * c, -b), (a * c, -b)])


def ellipse(a, b, m, phase=0.0):
    t = phase + np.linspace(0, 2 * np.pi, m, endpoint=False)
    return np.stack([a * np.cos(t), b * np.sin(t)], 1)


def ring_xz(pts2, y):
    """2D (x, z) points -> 3D ring in the plane y = const."""
    p = np.asarray(pts2, float)
    return np.stack([p[:, 0], np.full(len(p), y), p[:, 1]], 1)


# ---------------------------------------------------------------------------
# blade
# ---------------------------------------------------------------------------
BLADE_Y0 = -0.006          # blade root, hidden inside the ecusson
TIP_Y = 0.72
OGIVE_Y = 0.572            # where the straight taper turns into the ogive
W_BASE, W_OGIVE = 0.054, 0.036
RICASSO_W = 0.050          # blunt ricasso y 0-0.030, flaring to the full 54 mm at the shoulder
SHOULDER_Y = 0.050
FULLER = (0.05, 0.068, 0.398, 0.415)   # start, full, full, end
FULLER_HW, FULLER_D = 0.007, 0.0018


def blade_hw(y):
    if y <= 0.030:
        return RICASSO_W / 2
    if y <= OGIVE_Y:
        u = max(y - SHOULDER_Y, 0.0) / (OGIVE_Y - SHOULDER_Y)
        return (W_BASE + (W_OGIVE - W_BASE) * u) / 2
    # acute ogive: circular arc tangent to the edge line at OGIVE_Y, meeting z = 0 at the tip
    w0, L = W_OGIVE / 2, TIP_Y - OGIVE_Y
    R = (L * L + w0 * w0) / (2 * w0)
    return max(w0 - R + np.sqrt(max(R * R - (y - OGIVE_Y) ** 2, 0.0)), 0.0)


def blade_ht(y):
    """Half thickness: 12 mm at the base, 8.5 mm at y 0.5, ~5 mm near the tip."""
    if y <= 0.5:
        return 0.006 - 0.00175 * max(y, 0.0) / 0.5
    return 0.00425 - 0.0072 * (y - 0.5)


def blade_ring(y):
    hw, ht = blade_hw(y), blade_ht(y)
    if y <= 0.030:                      # ricasso: blunt, square-ish edge
        bw, xb = 0.0022, 0.82 * ht
    else:
        bw = 0.0045 + (0.0032 - 0.0045) * min(max((y - SHOULDER_Y) / (OGIVE_Y - SHOULDER_Y), 0), 1)
        xb_max = 0.74 * ht
        bw = min(bw, 0.42 * hw, xb_max / np.tan(np.radians(41)))
        xb = min(bw * np.tan(np.radians(44)), xb_max)
    # fuller
    f0, f1, f2, f3 = FULLER
    if f1 <= y <= f2:
        k = 1.0
    elif f0 < y < f1:
        k = (y - f0) / (f1 - f0)
    elif f2 < y < f3:
        k = (f3 - y) / (f3 - f2)
    else:
        k = 0.0
    # the lip columns stay put (clean, axis-aligned facets on the flats); the
    # floor narrows to a point where the fuller runs out
    fw = FULLER_HW if k > 0 else min(FULLER_HW, 0.34 * hw)
    ff = 0.0004 + k * (0.66 * FULLER_HW - 0.0004) if k > 0 else min(0.0004, 0.05 * hw)
    fd = k * FULLER_D
    sb = 1 - bw / hw

    def lens(s):
        return xb + (ht - xb) * (1 - (min(s, sb) / sb) ** 1.7)

    s_lip = fw / hw
    s_flr = ff / hw
    s_mid = 0.5 * (s_lip + sb)
    half = [(xb, sb * hw), (lens(s_mid), s_mid * hw), (lens(s_lip), s_lip * hw),
            (lens(s_flr) - fd, s_flr * hw), (lens(s_flr) - fd, -s_flr * hw),
            (lens(s_lip), -s_lip * hw), (lens(s_mid), -s_mid * hw), (xb, -sb * hw)]
    pts = [(0.0, hw)] + half + [(0.0, -hw)] + [(-x, -z) for x, z in half]
    return ring_xz(pts, y), k > 0


def build_blade():
    ys = [BLADE_Y0, 0.030, SHOULDER_Y, 0.068, 0.398, 0.415, OGIVE_Y,
          0.617, 0.651, 0.676, 0.694, 0.708]
    rings, fuller = [], []
    for y in ys:
        r, f = blade_ring(y)
        rings.append(r)
        fuller.append(f)
    m = rings[0].shape[0]                       # 18
    seg = ['edge', 'blade', 'blade', 'blade', 'rune', 'blade', 'blade', 'blade', 'edge']
    seg = seg + seg                             # both flats
    G = np.empty((len(ys) - 1, m), object)
    for i, y in enumerate(ys[:-1]):
        for j in range(m):
            g = seg[j]
            if g == 'rune' and not (fuller[i] or fuller[i + 1]):
                g = 'blade'
            if g == 'edge' and y < 0.030:       # ricasso is blunt, not honed
                g = 'blade'
            G[i, j] = g
    return tube(rings, G, end_pole=(0.0, TIP_Y, 0.0), cap_group='blade')


# ---------------------------------------------------------------------------
# hilt
# ---------------------------------------------------------------------------
GUARD_HALF = 0.108          # bar length to each knob neck
GUARD_YC = -0.009           # bar centre line at the middle
GUARD_RISE = 0.023          # how far the quillon tips curve toward the blade


def guard_centre(z):
    u = abs(z) / GUARD_HALF
    return np.array([0.0, GUARD_YC + GUARD_RISE * u ** 2.3, z])


def guard_tangent(z):
    h = 1e-4
    return K.unit(guard_centre(z + h) - guard_centre(z - h))


def guard_ring(z, a, b):
    c = guard_centre(z)
    t = guard_tangent(z)
    nrm = K.unit(np.cross(t, X))                # in the YZ plane, toward the blade at mid-bar
    if nrm[1] < 0:
        nrm = -nrm
    o = octagon(a, b)
    return c + o[:, :1] * X + o[:, 1:] * nrm


def build_guard():
    zs = [0.018, 0.040, 0.062, 0.080, 0.095, GUARD_HALF]
    rings = []
    for z in [-v for v in zs[::-1]] + zs:
        u = abs(z) / GUARD_HALF
        a = 0.0080 - 0.0028 * u ** 1.3         # 16 mm thick at the centre, ~10 mm at the ends
        b = 0.0090 - 0.0036 * u ** 1.3         # 18 mm tall at the centre
        rings.append(guard_ring(z, a, b))
    # knob terminals: continue the loft along the end tangent, finish in a point
    t1 = guard_tangent(GUARD_HALF)
    c1 = guard_centre(GUARD_HALF)

    def knob(sign):
        c = c1 * np.array([1, 1, sign])
        t = t1 * np.array([1, 1, sign])
        nrm = K.unit(np.cross(t, X))
        if nrm[1] < 0:
            nrm = -nrm
        out = []
        for d, r in [(0.0030, 0.0046), (0.0088, 0.0086), (0.0142, 0.0068)]:
            o = octagon(r, r)
            out.append(c + t * d + o[:, :1] * X + o[:, 1:] * nrm)
        return out, c + t * 0.0178

    kr, kp = knob(1)
    kl, kpl = knob(-1)
    allr = kl[::-1] + rings + kr
    return tube(allr, 'trim', start_pole=kpl, end_pole=kp)


def build_ecusson():
    # (y, half Z, half X): pointed toward the grip, full width where the blade leaves it
    st = [(-0.0280, 0.0150, 0.0116), (-0.0135, 0.0262, 0.0130), (-0.0040, 0.0272, 0.0130),
          (0.0000, 0.0262, 0.0090)]
    rings = [ring_xz(octagon(hx, hz, 0.55), y) for y, hz, hx in st]
    return tube(rings, 'trim')


def build_langet(sign):
    """Pointed brass tongue lying on one blade flat over the ricasso."""
    outline = np.array([(-0.0072, -0.003), (-0.0060, 0.020), (0.0, 0.040), (0.0060, 0.020), (0.0072, -0.003)])
    cen = outline.mean(0)
    rings = []
    for x, inset in [(0.0046, 1.0), (0.0074, 0.80)]:
        o = cen + (outline - cen) * inset
        rings.append(np.stack([np.full(len(o), sign * x), o[:, 1], o[:, 0]], 1))
    return tube(rings, 'trim')


GRIP_TOP, GRIP_BOT = -0.018, -0.205
GRIP_M = 12


def grip_radii(y):
    """Half extents (Z, X): 30 x 24 mm with a slight swell at mid-grip."""
    u = (y - GRIP_TOP) / (GRIP_BOT - GRIP_TOP)          # 0 top .. 1 bottom
    sw = np.sin(np.pi * np.clip(u, 0, 1)) ** 1.3
    return 0.0135 + 0.0017 * sw, 0.0106 + 0.0014 * sw


def grip_ring(y, grow=0.0, m=GRIP_M):
    hz, hx = grip_radii(y)
    return ring_xz(ellipse(hx + grow, hz + grow, m, np.pi / m), y)


def build_grip():
    ys = [GRIP_TOP, -0.034, -0.068, -0.112, -0.156, -0.188, GRIP_BOT]
    return tube([grip_ring(y) for y in ys], 'leather')


def build_band(yc, h, grow, peak):
    """Thin brass band around the grip: a ridged collar (closed solid)."""
    rings = [grip_ring(yc + h / 2, grow), grip_ring(yc, grow + peak), grip_ring(yc - h / 2, grow)]
    return tube(rings, 'trim')


POMMEL_Y = -0.232
POMMEL_R = 0.030
POMMEL_M = 16


def build_pommel():
    """Wheel pommel in the YZ plane, faces +-X, with a sun-star boss on each face."""
    th = np.linspace(0, 2 * np.pi, POMMEL_M, endpoint=False) + np.pi / POMMEL_M
    cy = np.cos(th)
    sz = np.sin(th)
    star = np.where(np.arange(POMMEL_M) % 2 == 0, 0.0122, 0.0078)

    def ring(x, r):
        r = np.broadcast_to(r, th.shape)
        return np.stack([np.full(len(th), x), POMMEL_Y + r * cy, r * sz], 1)

    prof = [(0.0108, star), (0.0103, 0.0236), (0.0058, POMMEL_R)]
    rings = [ring(-x, r) for x, r in prof] + [ring(x, r) for x, r in prof[::-1]]
    return tube(rings, 'trim', start_pole=(-0.0150, POMMEL_Y, 0.0), end_pole=(0.0150, POMMEL_Y, 0.0))


def sun_boss(sign, y, r_out=0.0080, r_in=0.0045, h=0.0032, rays=8):
    """Low star pyramid (the house sun) on one face of the ecusson."""
    m = 2 * rays
    th = np.linspace(0, 2 * np.pi, m, endpoint=False) + np.pi / 2
    r = np.where(np.arange(m) % 2 == 0, r_out, r_in)
    x0 = sign * 0.0122                        # sunk 0.8 mm into the 13 mm face
    ring = np.stack([np.full(m, x0), y + r * np.sin(th), r * np.cos(th)], 1)
    rim = ring.copy()
    rim[:, 0] = sign * 0.0142
    rim[:, 1:] = (rim[:, 1:] - (y, 0)) * 0.82 + (y, 0)
    return tube([ring, rim], 'trim', end_pole=(sign * (0.0130 + h), y, 0.0))


def build_peen():
    st = [(-0.2545, 0.0045, 0.0050), (-0.2655, 0.0045, 0.0050), (-0.2690, 0.0030, 0.0034)]
    rings = [ring_xz(octagon(hx, hz, 0.5), y) for y, hz, hx in st]
    return tube(rings, 'trim')


# ---------------------------------------------------------------------------
def build():
    blade = build_blade()
    guard = build_guard()
    ecusson = build_ecusson()
    bosses = [sun_boss(s, -0.0120) for s in (1, -1)]
    langets = [build_langet(1), build_langet(-1)]
    grip = build_grip()
    ferrule = build_band(-0.0320, 0.0075, 0.0012, 0.0010)
    collar = build_band(-0.1990, 0.0060, 0.0010, 0.0010)
    riser = build_band(-0.112, 0.0070, 0.0004, 0.0018)
    pommel = build_pommel()
    peen = build_peen()
    mesh = K.merge(blade, guard, ecusson, *bosses, *langets, grip, ferrule, riser, collar, pommel, peen)

    centre = np.concatenate([ecusson.v] + [m.v for m in bosses])     # langets ride inside the blade hull
    quillon = [np.concatenate([guard.v[guard.v[:, 2] * s >= 0], centre]) for s in (1, -1)]
    hilt_low = np.concatenate([grip.v, ferrule.v, riser.v, collar.v, pommel.v, peen.v])
    # the blade has no rings along its long straight run, so sample sections for the two hulls
    base = np.concatenate([blade_ring(y)[0] for y in (BLADE_Y0, 0.030, 0.050, 0.23, 0.38)])
    tip = np.concatenate([blade_ring(y)[0] for y in (0.36, 0.415, OGIVE_Y, 0.617, 0.651, 0.676, 0.694)]
                         + [np.array([[0.0, TIP_Y, 0.0]])])
    colliders = [base, tip, quillon[0], quillon[1], hilt_low]

    up = (0.0, 1.0, 0.0)
    sockets = {
        'grip_main': ((0.0, -0.055, 0.0), up),
        'grip_off': ((0.0, -0.155, 0.0), up),
        'halfsword': ((0.0, 0.37, 0.0), up),
        'murder_a': ((0.0, 0.59, 0.0), up),
        'murder_b': ((0.0, 0.48, 0.0), up),
        'percussion': ((0.0, 0.52, 0.0), up),
        'tip': ((0.0, TIP_Y, 0.0), up),
        'pommel': ((0.0, POMMEL_Y, 0.0), (0.0, -1.0, 0.0)),
        'rune': ((0.0, 0.25, 0.0), (1.0, 0.0, 0.0)),
    }
    notes = ('Ceramic hand-and-a-half sword. Origin at the blade shoulder on the crossguard centre; +Y to the '
             'tip (0.72), true edge +Z, flats +-X. Blade: white zirconia-like ceramic, lenticular section '
             '54 mm x 12 mm at the base, fuller y 0.05-0.415 on both flats (group rune = fuller floor for the '
             'glowing rune), honed bevels in group edge, blunt ricasso y 0-0.03 under brass langets. '
             'Hilt: brass octagonal quillons curving to the blade with knob terminals, ecusson with sun bosses, '
             'leather grip with brass ferrule and riser, wheel pommel with sun-star bosses, peen block. '
             'Colliders (5 convex hulls): blade base half, blade tip half, crossguard as two halves '
             '(true-edge and false-edge quillon, each with the ecusson), grip+pommel.')
    return {'mesh': mesh, 'sockets': sockets, 'colliders': colliders, 'notes': notes}
