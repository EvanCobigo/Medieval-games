# PROTOTYPE - NOT FOR PRODUCTION
"""Rerebrace (upper cannon) for the ceramic knight, LEFT side, world rest pose.

A glazed ceramic cannon wrapping the upper arm from the front, over the outer
side, to the back (260 deg), open on the inner (medial) side toward the torso
and closed there by two leather straps with small iron buckles. Rolled,
brass-edged lips all round, a slight flare at the elbow end, a low keel ridge
down the outer side and four rivets fixing the strap ends.

Upper-arm t 0.22 .. ~0.875 (the lower edge is cut higher at the front, where
the forearm folds, and lower at the back over the point of the elbow).
Contract: clearance >= 3 mm, t in [0.18, 0.90], outer offset <= 16 mm where
t < 0.5 (the pauldron sits over the top), <= 1200 tris.
"""
import numpy as np

import armorkit as K

B = K.SKEL['upperarm_l']
L = B.length

# --- tuning knobs (metres / radians) ---------------------------------------
GAP = np.radians(100.0)          # medial opening (coverage 260 deg)
TH0 = -np.pi / 2 + GAP / 2       # front edge of the opening (-40 deg)
TH1 = 3 * np.pi / 2 - GAP / 2    # back edge of the opening (220 deg == -140 deg)
ROLL_DTH = np.radians(8.0)       # rolled-edge column, in from the medial edges (~7 mm)
T_TOP = 0.22                     # top edge (under the pauldron)
T_BOT = 0.85                     # mean lower edge ...
T_BOT_SWING = 0.025              # ... higher at the front, lower at the back
ROLL_DT = 0.008 / L              # rolled-edge row, 8 mm in from top/bottom edges
INNER_OFF = 0.0040               # body-side surface offset from the gambeson
WALL = 0.0045                    # ceramic wall
ROLL = 0.0030                    # extra thickness on the rolled lip
BEAD = 0.0022                    # extra on the very edge
RIDGE = 0.0035                   # keel ridge down the outer side
RIDGE_DTH = np.radians(6.0)      # half-width of the ridge facets
SWELL = 0.0020                   # gentle barrel swell over the biceps
TOP_FLARE = 0.0020               # small outward lip at the top edge
FLARE = 0.012                    # extra radius at the elbow end
FLARE_T0 = 0.60                  # flare starts here
STRAP_T = (0.36, 0.695)          # strap centres along the arm
BAND_T = (0.585, 0.615)          # brass band round the cannon where the flare begins
BAND_RAISE = 0.0010              # the band stands slightly proud of the glaze
STRAP_W = 0.016                  # strap width
STRAP_TH = 0.0025                # strap thickness
STRAP_OFF = 0.0042               # strap offset where it crosses the opening
BUCKLE_TH = np.radians(-68.0)    # buckle position (front half of the opening)


def _theta_cols():
    """Plate columns: edge, roll, 6+6 even cells to a narrow keel ridge at the outer side
    (90 deg, flanked by columns 6 deg either side), roll, edge."""
    a, b = TH0 + ROLL_DTH, TH1 - ROLL_DTH
    left = np.linspace(a, np.pi / 2 - RIDGE_DTH, 7)
    right = np.linspace(np.pi / 2 + RIDGE_DTH, b, 7)
    return np.concatenate([[TH0], left, [np.pi / 2], right, [TH1]])


def _t_bottom(th):
    return T_BOT - T_BOT_SWING * np.cos(th)


def _plate_grid():
    th = _theta_cols()
    nu = len(th)
    rows_mid = np.array([0.41, BAND_T[0], BAND_T[1], 0.70, 0.775])
    T = np.zeros((nu, 9))
    for i, a in enumerate(th):
        tb = _t_bottom(a)
        T[i] = np.concatenate([[T_TOP, T_TOP + ROLL_DT], rows_mid, [tb - ROLL_DT, tb]])
    TH = np.repeat(th[:, None], T.shape[1], 1)
    # flare toward the elbow end (quadratic, measured to the local lower edge)
    tb = _t_bottom(TH)
    f = np.clip((T - FLARE_T0) / (tb - FLARE_T0), 0, 1) ** 2
    # barrel swell, strongest on the outer side, fading toward the opening
    sw = np.sin(np.pi * np.clip((T - T_TOP) / (FLARE_T0 + 0.05 - T_TOP), 0, 1))
    sw = sw * (0.55 + 0.45 * np.cos(TH - np.pi / 2))
    top = np.clip(1 - (T - T_TOP) / (2 * ROLL_DT), 0, 1) ** 2
    off = INNER_OFF + FLARE * f + SWELL * sw + TOP_FLARE * top
    r0 = K.limb_radius('upperarm_l', T) + off
    P = K.conform(B.cyl(T, TH, r0), off)
    # thickness: wall + rolled lips (row/col next to every edge) + keel ridge
    nu, nv = T.shape
    roll = np.zeros((nu, nv))
    roll[:, [1, -2]] = 1.0
    roll[[1, -2], 1:-1] = 1.0
    thick = WALL + ROLL * roll
    ridge = int(np.argmin(np.abs(th - np.pi / 2)))
    thick[ridge, 2:-2] += RIDGE
    # brass band cells (outer surface group)
    band = np.full((nu - 1, nv - 1), '', object)
    j = int(np.argmin(np.abs(T[0] - BAND_T[0])))
    band[1:-1, j] = 'trim'
    thick[1:-1, j:j + 2] += BAND_RAISE
    return P, T, th, thick, band


def _outer_grid(mesh, nu, nv):
    """Outer-surface positions of a shell, back on its (nu, nv) grid."""
    n = len(mesh.v) // 2
    gi = np.rint(mesh.param[:n, 0] * (nu - 1)).astype(int)
    gj = np.rint(mesh.param[:n, 1] * (nv - 1)).astype(int)
    G = np.zeros((nu, nv, 3))
    G[gi, gj] = mesh.v[:n]
    return G


def _bilerp(G, fu, fv):
    i = np.clip(np.floor(fu).astype(int), 0, G.shape[0] - 2)
    j = np.clip(np.floor(fv).astype(int), 0, G.shape[1] - 2)
    a, b = (fu - i)[..., None], (fv - j)[..., None]
    return ((1 - a) * (1 - b) * G[i, j] + a * (1 - b) * G[i + 1, j]
            + (1 - a) * b * G[i, j + 1] + a * b * G[i + 1, j + 1])


def _strap(tc, Gout, T, th_cols):
    """Leather strap across the opening; its ends lie on the plate's outer face."""
    dt = STRAP_W / 2 / L
    d = np.radians
    # theta samples, front end -> back end, through the medial side (-90 deg)
    ths = np.array([d(-13), TH0 + ROLL_DTH, TH0, TH0 - d(7), d(-65), d(-90), d(-115),
                    TH1 - 2 * np.pi + d(7), TH1 - 2 * np.pi, TH1 - 2 * np.pi - ROLL_DTH, d(-164)])
    rows = np.array([tc - dt, tc + dt])
    P = np.zeros((len(ths), 2, 3))
    idx = np.arange(len(th_cols))
    gap = np.zeros(len(ths), bool)
    for k, a in enumerate(ths):
        ap = a + 2 * np.pi if a < TH0 - 1e-9 and a + 2 * np.pi <= TH1 + 1e-9 else a
        gap[k] = not (TH0 - 1e-9 <= ap <= TH1 + 1e-9)
        for j, t in enumerate(rows):
            if not gap[k]:
                fu = np.interp(ap, th_cols, idx)
                fv = np.interp(t, T[int(round(fu))], np.arange(T.shape[1]))
                p = _bilerp(Gout, np.array(fu), np.array(fv))
                P[k, j] = p - K.sdf_grad(p)[0] * 0.0004          # sink 0.4 mm into the glaze
            else:
                P[k, j] = B.cyl(t, a, K.limb_radius('upperarm_l', t) + STRAP_OFF)
    # the opening: hug the gambeson, with a ramp sample next to each plate edge
    gi = np.nonzero(gap)[0]
    P[gi] = K.conform(P[gi], STRAP_OFF)
    for k in (gi[0], gi[-1]):
        nb = k - 1 if k == gi[0] else k + 1          # the plate-edge sample next to it
        edge_off = K.sdf(P[nb]).reshape(-1)
        P[k] = K.conform(P[k], 0.45 * edge_off + 0.55 * STRAP_OFF)
    m = K.shell(P, thickness=STRAP_TH, side='inner', bead=0.0, trim_rows=0,
                outer='leather', inner='leather', rim='leather')
    return m, P, ths


def _buckle(tc):
    """Small iron buckle frame (a plate with a hole) lying on the strap."""
    r = K.limb_radius('upperarm_l', tc) + STRAP_OFF + STRAP_TH
    du = np.array([-0.0075, -0.0040, 0.0040, 0.0075]) / r
    dv = np.array([-0.0105, -0.0060, 0.0060, 0.0105]) / L
    TH, T = np.meshgrid(BUCKLE_TH + du, tc + dv, indexing='ij')
    off = STRAP_OFF + STRAP_TH - 0.0003
    P = K.conform(B.cyl(T, TH, K.limb_radius('upperarm_l', T) + off), off)
    mask = np.ones((3, 3), bool)
    mask[1, 1] = False
    return K.shell(P, thickness=0.0022, mask=mask, side='inner', bead=0.0, trim_rows=0,
                   outer='iron', inner='iron', rim='iron')


def build():
    P, T, th, thick, band = _plate_grid()
    nu, nv = T.shape
    plate = K.shell(P, thickness=thick, side='inner', bead=BEAD, trim_rows=1, cell_group=band,
                    outer='glaze', inner='bisque', rim='trim')
    Gout = _outer_grid(plate, nu, nv)

    pieces = [plate]
    for tc in STRAP_T:
        s, SP, ths = _strap(tc, Gout, T, th)
        pieces.append(s)
        pieces.append(_buckle(tc))
        # rivets fixing both strap ends to the plate (on the strap's outer face)
        for a in (np.radians(-20), np.radians(-157)):
            k = int(np.argmin(np.abs(ths - a)))
            k2 = k + 1 if ths[k] > a else k - 1
            w = (a - ths[k]) / (ths[k2] - ths[k])
            p = (1 - w) * SP[k].mean(0) + w * SP[k2].mean(0)
            n = K.sdf_grad(p)[0]
            pieces.append(K.rivet(p + n * STRAP_TH, n, r=0.0040, h=0.0022, segs=5, group='trim'))
    mesh = K.merge(*pieces)

    # colliders: four convex hulls in 90 deg sectors around the arm (front, outer,
    # back, and the medial straps/buckles), overlapping by 3 deg
    v = mesh.v
    d = v - B.head
    ang = np.degrees(np.arctan2(d @ B.lateral, d @ B.z))
    hulls = []
    for c in (0.0, 90.0, 180.0, -90.0):
        diff = (ang - c + 180.0) % 360.0 - 180.0
        hulls.append(v[np.abs(diff) <= 48.0])

    return K.Part('rerebrace', mesh, parent='upperarm_l', pivot=B.head, side='l', orient='upperarm_l',
                  colliders=hulls, hit_zone='upper_arm',
                  notes='Upper cannon, 260 deg ceramic shell open on the medial side, two leather straps '
                        'with iron buckles; rolled brass-edged lips, elbow flare, outer keel ridge.')
