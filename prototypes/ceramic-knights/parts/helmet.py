# PROTOTYPE - NOT FOR PRODUCTION
"""Helmet: stylised ceramic close helm / great-helm hybrid (centre piece).

One wrapped shell grid (u around the head, v from the bottom rim to a crown
pole) gives the skull, the prowed face plate, the eye slits, the breaths and
the flared neck skirt.  Separate closed components: the medial comb (glaze fin
with a brass crest bead), the plume holder tube, two visor-pivot bosses and a
few rivets.  Everything is authored in world rest pose.
"""
import numpy as np
import armorkit as K

HC, HR = K.head_proxy()          # (0, 1.4201, 0.0104), (0.0799, 0.106, 0.0921)
ZC = float(HC[2])

# --- u: columns around the head (degrees, 0 = front centre / keel, +90 = left)
_POS = [5, 12, 19, 26, 33, 40, 47, 56, 66, 78, 90, 104, 120, 136, 152, 168]
TH_DEG = np.array([0.0] + _POS + [180.0] + [360.0 - a for a in _POS[::-1]])
TH = np.radians(TH_DEG)
NU = len(TH_DEG)                                       # 34
SIGNED = ((TH_DEG + 180.0) % 360.0) - 180.0
_nxt = np.roll(TH_DEG, -1)
_nxt[-1] += 360.0
CELL_MID = (((TH_DEG + _nxt) / 2 + 180.0) % 360.0) - 180.0   # signed mid angle of each cell

# --- v: rows from the bottom rim up (explicit rings), then dome rows, then a pole
ROW_Y = np.array([1.297, 1.303, 1.312, 1.326, 1.342, 1.357, 1.369, 1.384, 1.400, 1.415, 1.430, 1.446])
DOME_PHI = np.radians([64.0, 52.0, 40.0, 28.0, 15.0])   # polar angle from the crown
NV = len(ROW_Y) + len(DOME_PHI) + 1
R_SLIT = 9          # cell row 1.415..1.430 (eye slit)
R_BROW = 10         # cell row 1.430..1.446 (brass brow band)
R_BREATH = (4, 5)   # cell rows 1.342..1.369 (breaths)

# jaw / skirt profile below the cheek (inner surface, from the axis x=0, z=ZC)
_YL = [1.297, 1.303, 1.312, 1.326, 1.342, 1.357, 1.369, 1.384]
_AXL = [0.087, 0.084, 0.080, 0.078, 0.078, 0.079, 0.080, 0.080]
_AZFL = [0.084, 0.081, 0.078, 0.078, 0.079, 0.080, 0.081, 0.081]
_AZBL = [0.100, 0.096, 0.092, 0.089, 0.088, 0.088, 0.088, 0.088]
# forward prow (keel) displacement at the front centre, per explicit row
_PV = [0.004, 0.005, 0.006, 0.007, 0.009, 0.0105, 0.010, 0.0105, 0.0115, 0.012, 0.0115, 0.009]
DOME_PROW = [0.004, 0.0, 0.0, 0.0, 0.0]
PROW_SPAN = np.radians(80.0)
WALL = 0.005
RELIEF = 0.0018
SKULL_OFF = 0.0055


def _prow_falloff(th_signed):
    return np.clip(1.0 - np.abs(th_signed) / PROW_SPAN, 0.0, None) ** 1.5


def _head_f(y):
    return np.sqrt(np.clip(1.0 - ((y - HC[1]) / HR[1]) ** 2, 0.0, None))


def inner_grid():
    """(NU, NV, 3) inner (body-side) surface of the shell."""
    ths = np.radians(SIGNED)
    g = _prow_falloff(ths)
    P = np.zeros((NU, NV, 3))
    for j, y in enumerate(ROW_Y):
        f = _head_f(y)
        ax = max(HR[0] * f + SKULL_OFF, np.interp(y, _YL, _AXL) if y <= _YL[-1] else 0.0)
        azf = max(HR[2] * f + SKULL_OFF, np.interp(y, _YL, _AZFL) if y <= _YL[-1] else 0.0)
        azb = max(HR[2] * f + SKULL_OFF, np.interp(y, _YL, _AZBL) if y <= _YL[-1] else 0.0)
        c = np.cos(TH)
        az = np.where(c >= 0, azf, azb)
        P[:, j, 0] = ax * np.sin(TH)
        P[:, j, 1] = y
        P[:, j, 2] = ZC + az * c + _PV[j] * g
    for k, phi in enumerate(DOME_PHI):
        j = len(ROW_Y) + k
        d = np.stack([np.sin(phi) * np.sin(TH), np.full(NU, np.cos(phi)), np.sin(phi) * np.cos(TH)], 1)
        p0 = HC + HR * d
        off = SKULL_OFF + DOME_PROW[k] * g
        P[:, j] = K.conform(p0, off, prims=['head'])
    pole = K.conform((HC + [0, HR[1], 0])[None], SKULL_OFF, prims=['head'])[0]
    P[:, -1] = pole
    # never closer than 4.8 mm to the head proxy
    flat = P.reshape(-1, 3)
    d = K.sdf(flat, ['head'])
    flat = K.conform(flat, np.maximum(d, 0.0048), prims=['head'])
    P = flat.reshape(NU, NV, 3)
    P[:, -1] = P[0, -1]
    return P


def _masks():
    cu, cv = NU, NV - 1
    mask = np.ones((cu, cv), bool)
    am = np.abs(CELL_MID)
    slit = (am > 5) & (am < 47)
    mask[slit, R_SLIT] = False
    breath = np.isin(np.round(am, 1), [15.5, 29.5, 43.5])
    for r in R_BREATH:
        mask[breath, r] = False
    grp = np.full((cu, cv), '', object)
    grp[:, 0:2] = 'trim'                                   # rolled bottom bead band
    vis = am <= 61.5
    grp[vis, R_BROW] = 'trim'                              # brow band over the visor
    grp[np.isclose(am, 2.5), 0:R_BROW + 1] = 'trim'        # brass keel strip / nasal bridge
    grp[np.isclose(am, 61.0), 0:R_BROW + 1] = 'trim'       # visor side frame
    return mask, grp


def _thickness():
    """Per-vertex wall: 5 mm, raised 1.8 mm under the brass bands (relief),
    lipped slits, heavy rolled bottom bead."""
    t = np.full((NU, NV), WALL)
    a = np.abs(SIGNED)
    rel = WALL + RELIEF
    band_rows = slice(0, R_BROW + 2)
    t[np.isin(a, [0.0, 5.0]), band_rows] = rel               # keel rib
    t[np.isin(a, [56.0, 66.0]), band_rows] = rel             # visor side frame
    t[a <= 66.0, R_BROW] = rel                               # brow band
    t[a <= 66.0, R_BROW + 1] = rel
    edge = (a >= 5) & (a <= 47)
    t[edge, R_SLIT] = np.maximum(t[edge, R_SLIT], WALL + 0.0012)   # lipped eye slits
    t[:, 0:2] = 0.0080                                       # heavy rolled bottom edge
    return t


def _comb():
    """Medial fin from the brow over the crown to the nape + brass crest bead."""
    psi = np.radians(np.linspace(63.0, -116.0, 22))     # + = towards the front
    d = np.stack([np.zeros_like(psi), np.cos(psi), np.sin(psi)], 1)
    base = K.conform(HC + HR * d, SKULL_OFF + WALL - 0.002, prims=['head'])
    n = K.sdf_grad(base, ['head'])
    n[:, 0] = 0.0
    n = K.unit(n)
    side = np.array([1.0, 0.0, 0.0])
    s = np.linspace(0, 1, len(psi))
    env = np.sin(np.pi * s) ** 0.45
    h = 0.0015 + 0.0165 * np.sin(np.pi * s) ** 0.75        # above the sunk base (arched)
    wb = 0.005 + 0.0075 * env                              # half widths
    wt = 0.002 + 0.0028 * env
    prof = lambda k: [(wb[k], 0.0), (0.7 * wb[k] + 0.3 * wt[k], 0.45 * h[k]), (wt[k], 0.88 * h[k]),
                      (0.45 * wt[k], h[k]), (-0.45 * wt[k], h[k]), (-wt[k], 0.88 * h[k]),
                      (-(0.7 * wb[k] + 0.3 * wt[k]), 0.45 * h[k]), (-wb[k], 0.0)]
    rings = np.array([[base[k] + a * side + b * n[k] for a, b in prof(k)] for k in range(len(psi))])
    fin = K.loft(rings, 'glaze')
    # brass crest bead riding on the fin top
    ang = np.linspace(0, 2 * np.pi, 6, endpoint=False)
    rb = 0.0012 + 0.0016 * env
    top = base + n * (h - 0.0008)[:, None]
    bead_rings = np.array([[top[k] + rb[k] * (np.cos(a) * side + np.sin(a) * n[k]) for a in ang]
                           for k in range(len(psi))])
    bead = K.loft(bead_rings[1:-1], 'trim')
    return fin, bead


def _plume_holder():
    """Short brass tube at the rear of the crown; returns mesh, socket pos, dir."""
    psi = np.radians(-40.0)
    d = np.array([0.0, np.cos(psi), np.sin(psi)])
    p_surf = K.conform((HC + HR * d)[None], SKULL_OFF + WALL, prims=['head'])[0]
    axis = K.unit(np.array([0.0, 1.0, -0.55]))
    t1 = np.array([1.0, 0.0, 0.0])
    t2 = np.cross(axis, t1)
    ang = np.linspace(0, 2 * np.pi, 8, endpoint=False)
    start = p_surf - axis * 0.0025
    rings = []
    for dist, r in [(0.0, 0.0090), (0.014, 0.0072), (0.026, 0.0064), (0.031, 0.0078), (0.036, 0.0078)]:
        c = start + axis * dist
        rings.append([c + r * (np.cos(a) * t1 + np.sin(a) * t2) for a in ang])
    m = K.loft(np.array(rings), 'trim')
    return m, start + axis * 0.036, axis


def _grid_normals(P):
    du = np.roll(P, -1, axis=0) - np.roll(P, 1, axis=0)
    dv = np.zeros_like(P)
    dv[:, 1:-1] = P[:, 2:] - P[:, :-2]
    dv[:, 0] = P[:, 1] - P[:, 0]
    dv[:, -1] = P[:, -1] - P[:, -2]
    n = K.unit(np.cross(du, dv))
    flip = np.einsum('ijk,ijk->ij', n, P - HC) < 0
    n[flip] *= -1
    return n


def _surface_at(P, T, cells):
    """Outer-surface points (and normals) at the centres of grid cells / edges.
    cells: list of (i0, i1, j0, j1) grid index ranges to average."""
    n = _grid_normals(P)
    out = []
    for i0, i1, j0, j1 in cells:
        ii = [i0, i1] if i1 != i0 else [i0]
        jj = [j0, j1] if j1 != j0 else [j0]
        pts = np.array([P[i, j] + n[i, j] * T[i, j] for i in ii for j in jj])
        nn = K.unit(np.array([n[i, j] for i in ii for j in jj]).sum(0))
        out.append((pts.mean(0), nn))
    return out


def _col(deg):
    return int(np.argmin(np.abs(((TH_DEG - deg + 180.0) % 360.0) - 180.0)))


def build():
    P = inner_grid()
    mask, grp = _masks()
    T = _thickness()
    shell = K.shell(P, thickness=T, mask=mask, wrap_u=True, side='inner',
                    bead=0.0, trim_rows=0, cell_group=grp)
    fin, crest = _comb()
    holder, sock_p, sock_d = _plume_holder()
    extras = []
    # visor pivot bosses at the temples (brass dome with an iron pin)
    for deg in (84.0, -84.0):
        i0, i1 = _col(78.0 if deg > 0 else -78.0), _col(90.0 if deg > 0 else -90.0)
        (p, n), = _surface_at(P, T, [(i0, i1, R_SLIT, R_SLIT + 1)])
        extras.append(K.rivet(p, n, r=0.0115, h=0.0045, segs=10, group='trim', sink=0.002))
        extras.append(K.rivet(p + n * 0.0035, n, r=0.004, h=0.0025, segs=6, group='iron', sink=0.0015))
    # iron rivets: brow-band / visor-frame corners, frame feet, keel top, nape
    spots = []
    for sg in (1, -1):
        spots.append((_col(56 * sg), _col(66 * sg), R_BROW, R_BROW + 1))
        spots.append((_col(56 * sg), _col(66 * sg), 3, 4))
        spots.append((_col(150 * sg), _col(150 * sg), 1, 1))
    spots.append((0, 0, R_BROW, R_BROW + 1))
    spots.append((_col(180), _col(180), 1, 1))
    for p, n in _surface_at(P, T, spots):
        extras.append(K.rivet(p, n, r=0.0042, h=0.0024, segs=6, group='iron', sink=0.0015))
    mesh = K.merge(shell, fin, crest, holder, *extras)

    # colliders: crown front/back + face plate L/R + lower back L/R (convex hulls)
    v = np.concatenate([shell.v, fin.v, crest.v])
    lo = v[:, 1] < 1.452
    hi = v[:, 1] > 1.438
    fr = v[:, 2] >= ZC - 0.004
    bk = v[:, 2] <= ZC + 0.004
    cols = [v[hi & fr], v[hi & bk],
            v[lo & fr & (v[:, 0] >= -0.004)], v[lo & fr & (v[:, 0] <= 0.004)],
            v[lo & bk & (v[:, 0] >= -0.004)], v[lo & bk & (v[:, 0] <= 0.004)]]
    return K.Part('helmet', mesh, parent='head', pivot=K.SKEL['head'].head, side=None, orient='head',
                  hit_zone='head', colliders=cols, sockets={'plume': (sock_p, sock_d)},
                  notes='Ceramic close helm on the head bone (pivot = head joint). One wrapped shell: '
                        'skull 5.5 mm off the head, prowed face plate (17.5 mm off at the keel), two '
                        '15 mm eye slits split by a brass nasal bridge, 3 breaths per side, raised brass '
                        'brow band / keel / visor frame, 8 mm rolled flared neck skirt. Separate solids: '
                        'medial comb (glaze fin + brass crest bead), brass plume holder (socket "plume" '
                        'at its mouth, up and back), visor pivot bosses, iron rivets. Hollow, open below.')
