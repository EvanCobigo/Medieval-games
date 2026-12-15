# PROTOTYPE - NOT FOR PRODUCTION
"""Vambrace (forearm plates), left side; the kit mirrors it to the right.

Two-piece clamshell: a larger OUTER plate (lateral half, wraps the front and
back) and a smaller INNER plate (medial half). The outer plate laps over the
inner one by ~8 mm along both seams with a ~1.5 mm air gap. A hinge (knuckle
+ two leaves) joins the back seam, a leather strap with an iron buckle closes
the front seam. Raised rolled cuff at the elbow with a shallow cusp rising
toward the elbow on the outer side; taper to a slightly flared wrist.

Authored in world rest pose around the lowerarm_l bone (theta 0 = front,
+pi/2 = lateral/outer, pi = back, -pi/2 = medial/inner).
"""
import numpy as np
import armorkit as K

B = K.SKEL['lowerarm_l']
PI = np.pi

# ---- tuning knobs (metres / radians / bone-t) ------------------------------
SEAM_F = -0.30          # outer plate's front edge (slightly medial of front)
SEAM_B = PI + 0.30      # outer plate's back edge
OVL = 0.18              # seam overlap (rad): ~7.5 mm mid-forearm, ~9 mm at cuff
OFF_I = 0.0036          # inner plate: clearance from the padded arm
TH_I = 0.0042           # inner plate wall
OFF_O = 0.0105          # outer plate: sits over the inner plate (gap ~1.5-1.9 mm)
TH_O = 0.0045           # outer plate wall
BEAD = 0.0022           # rolled edge
T_ELB = 0.120           # elbow edge (bone t) at the seams
CUSP_H = 0.045          # cusp rise toward the elbow on the outer side (bone t)
CUSP_W = 0.95           # cusp half-width (rad)
SCALLOP = 0.028         # medial elbow edge cut back (bone t)
T_WR = 0.92             # wrist edge
# cuff / body / wrist row profile: (d from elbow edge or absolute t, radial extra)
CUFF = [(0.000, 0.0040), (0.030, 0.0062), (0.066, 0.0010), (0.105, 0.0)]
SWELL = [0.0008]        # gentle forearm swell on the mid row
WRIST = [(0.84, 0.0), (0.885, 0.0012), (T_WR, 0.0055)]
KEEL = 0.0040           # lateral ridge height on the outer plate
KEEL_W = 0.34           # ridge half-width (rad)


def t_edge(theta):
    """Elbow edge (bone t) as a function of angle: V-cusp at the lateral side,
    a scallop on the medial side, flat at both seams."""
    th = np.asarray(theta, float)
    d = np.abs(np.angle(np.exp(1j * (th - PI / 2))))
    cusp = np.clip(1.0 - d / CUSP_W, 0, 1) ** 1.4
    scal = np.clip(-np.sin(th), 0, 1) ** 4
    return T_ELB - CUSP_H * cusp + SCALLOP * scal


def rows(theta):
    """(t, radial extra) for each grid row v at angle theta."""
    te = float(t_edge(theta))
    out = [(te + d, e) for d, e in CUFF]
    t3 = te + CUFF[-1][0]
    t6 = WRIST[0][0]
    for k, s in enumerate(SWELL):
        out.append((t3 + (t6 - t3) * (k + 1) / (len(SWELL) + 1.0), s))
    out += WRIST
    return out


def R(t):
    return K.limb_radius('lowerarm_l', t)


def keel(theta):
    d = np.abs(np.angle(np.exp(1j * (np.asarray(theta, float) - PI / 2))))
    return KEEL * np.clip(1.0 - d / KEEL_W, 0, 1)


def plate_grid(thetas, off, ridge=False):
    P = np.zeros((len(thetas), len(rows(0.0)), 3))
    for i, th in enumerate(thetas):
        k = keel(th) if ridge else 0.0
        for j, (t, e) in enumerate(rows(th)):
            P[i, j] = B.cyl(t, th, R(t) + off + e + k)
    return P


EDGE_COL = 0.13         # outer plate: narrow edge column -> slim brass seam band


def outer_thetas():
    mid = np.linspace(SEAM_F + EDGE_COL, SEAM_B - EDGE_COL, 11)
    return np.concatenate([[SEAM_F], mid, [SEAM_B]])  # column 6 is exactly lateral (cusp)


def inner_thetas():
    a, b = SEAM_B - OVL, 2 * PI + SEAM_F + OVL       # hidden edges under the outer plate
    mid = np.linspace(SEAM_B + 0.08, 2 * PI + SEAM_F - 0.08, 7)   # col 3 of mid = medial
    return np.concatenate([[a], mid, [b]])


def outer_plate():
    th = outer_thetas()
    P = plate_grid(th, OFF_O, ridge=True)
    nu, nv = P.shape[:2]
    cg = np.full((nu - 1, nv - 1), '', object)
    cg[:, 0:2] = 'trim'                   # brass rolled cuff band
    cg[:, nv - 2] = 'trim'                # brass wrist band
    m = K.shell(P, thickness=TH_O, bead=BEAD, trim_rows=1, cell_group=cg)
    return m, P


def inner_plate():
    th = inner_thetas()
    P = plate_grid(th, OFF_I)
    nu, nv = P.shape[:2]
    thick = np.full((nu, nv), TH_I)
    # bead only on the visible elbow/wrist edges; none on the hidden seam
    # strips under the outer plate (keeps the air gap), half bead on the
    # first visible column.
    for j in (0, nv - 1):
        thick[2:nu - 2, j] += BEAD
        thick[1, j] += BEAD * 0.5
        thick[nu - 2, j] += BEAD * 0.5
    cg = np.full((nu - 1, nv - 1), '', object)
    cg[:, 0:2] = 'trim'
    cg[:, nv - 2] = 'trim'
    cg[0, :] = 'bisque'                   # hidden overlap strips: plain ceramic
    cg[nu - 2, :] = 'bisque'
    m = K.shell(P, thickness=thick, bead=0.0, trim_rows=1, cell_group=cg)
    return m, P


def row_extra(t, th):
    """Radial extra of the plate profile at (t, theta), as the grid samples it."""
    tt, ee = zip(*rows(th))
    return float(np.interp(t, tt, ee))


def outer_top(t, th):
    """Radius of the outer plate's outer surface (with bead ramp near the edges)."""
    step = EDGE_COL
    dist = min(abs(th - SEAM_F), abs(th - SEAM_B))
    bead = BEAD * max(0.0, 1 - dist / step)
    return R(t) + OFF_O + TH_O + bead + row_extra(t, th) + float(keel(th))


def inner_top(t, th=-PI / 2):
    return R(t) + OFF_I + TH_I + row_extra(t, th)


def surf_strip(thetas, ts, radius_fn, thick, group, sink):
    """Thin curved plate (strap / hinge leaf) following the armour surface."""
    P = np.zeros((len(thetas), len(ts), 3))
    for i, th in enumerate(thetas):
        for j, t in enumerate(ts):
            P[i, j] = B.cyl(t, th, radius_fn(t, th) - sink)
    return K.shell(P, thickness=thick, bead=0.0, trim_rows=0, outer=group, inner=group, rim=group)


def strap():
    """Leather strap riveted to the outer plate, crossing the front seam onto
    the inner plate, closed by an iron buckle frame."""
    S = SEAM_F
    tc, w = 0.535, 0.040                     # centre t, half width (bone t) -> ~17 mm
    ths = np.array([S + 0.44, S + 0.22, S + 0.02, S - 0.10, S - 0.24, S - 0.48, S - 0.74])

    def rad(t, th):
        if th >= S + 0.02 - 1e-9:
            return outer_top(t, th) + 0.0003
        if th <= S - 0.24 + 1e-9:
            return inner_top(t, th)
        return 0.5 * (outer_top(t, S) + inner_top(t, th)) - 0.0005   # bends down over the edge

    st = surf_strip(ths, [tc - w, tc + w], rad, 0.0024, 'leather', 0.0006)
    # buckle frame: 3x3 cell grid with the centre cell open
    tb = S - 0.42
    rb = inner_top(tc, tb) + 0.0024 - 0.0008
    au, wu = 0.0085 / rb, 0.0034 / rb         # half size / bar width around (rad)
    hv, wv = w + 0.0055 / B.length, 0.0034 / B.length
    us = [tb - au, tb - au + wu, tb + au - wu, tb + au]
    vs = [tc - hv, tc - hv + wv, tc + hv - wv, tc + hv]
    P = np.array([[B.cyl(t, u, rb) for t in vs] for u in us])
    mask = np.ones((3, 3), bool)
    mask[1, 1] = False
    bk = K.shell(P, thickness=0.0026, mask=mask, bead=0.0, trim_rows=0,
                 outer='iron', inner='iron', rim='iron')
    pr = B.cyl(tc, S + 0.34, outer_top(tc, S + 0.34) + 0.0027)
    rv = K.rivet(pr, pr - B.at(tc), r=0.0032, h=0.0022)
    return [st, bk, rv]


def hinge():
    """Knuckle on the back seam with a leaf riveted to each plate."""
    t0, t1 = 0.38, 0.58
    thk = SEAM_B + 0.075
    rk = 0.0034

    def axis_pt(t):
        return B.cyl(t, thk, inner_top(t, thk) + rk - 0.0004)

    p0, p1 = axis_pt(t0), axis_pt(t1)
    ax = K.unit(p1 - p0)
    e1 = K.unit(np.cross(ax, B.z))
    e2 = np.cross(ax, e1)
    ang = np.linspace(0, 2 * PI, 8, endpoint=False)
    circ = np.cos(ang)[:, None] * e1 + np.sin(ang)[:, None] * e2
    knuckle = K.loft(np.array([p0 + rk * circ, p1 + rk * circ]), group='iron')
    lt = [t0 + 0.02, t1 - 0.02]
    leaf_o = surf_strip([SEAM_B - 0.34, SEAM_B - 0.17, SEAM_B - 0.01], lt,
                        lambda t, th: outer_top(t, th), 0.0016, 'iron', 0.0007)
    leaf_i = surf_strip([SEAM_B + 0.06, SEAM_B + 0.22, SEAM_B + 0.38], lt,
                        inner_top, 0.0016, 'iron', 0.0007)
    tm = 0.5 * (t0 + t1)
    out = [knuckle, leaf_o, leaf_i]
    for th, top in ((SEAM_B - 0.22, outer_top), (SEAM_B + 0.27, inner_top)):
        p = B.cyl(tm, th, top(tm, th) + 0.0009 + 0.0007)      # on the leaf's top face
        out.append(K.rivet(p, p - B.at(tm), r=0.0030, h=0.0020))
    return out


def cuff_rivets():
    """Two brass rivets just below the elbow cuff, either side of the cusp."""
    out = []
    for th in outer_thetas()[[4, 8]]:
        t = float(t_edge(th)) + CUFF[-1][0] + 0.004
        p = B.cyl(t, th, outer_top(t, th))
        out.append(K.rivet(p, p - B.at(t), r=0.0032, h=0.0022))
    return out


def colliders(outer_m, inner_m):
    hulls = []
    for m in (outer_m, inner_m):
        t = B.t_of(m.v)
        mid = 0.5 * (t.min() + t.max())
        hulls.append(m.v[t <= mid + 0.03])
        hulls.append(m.v[t >= mid - 0.03])
    return hulls


def build():
    om, _ = outer_plate()
    im, _ = inner_plate()
    mesh = K.merge(om, im, *strap(), *hinge(), *cuff_rivets())
    return K.Part('vambrace', mesh, parent='lowerarm_l', pivot=B.head, side='l', orient='lowerarm_l',
                  hit_zone='forearm', colliders=colliders(om, im),
                  sockets={'wrist': (B.at(T_WR), B.y.copy())},
                  notes='Two-piece clamshell vambrace: outer (lateral) plate laps over the inner '
                        '(medial) plate; hinge on the back seam, strap and buckle on the front seam.')
