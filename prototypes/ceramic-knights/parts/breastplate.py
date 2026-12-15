# PROTOTYPE - NOT FOR PRODUCTION
"""Breastplate and backplate: glazed ceramic cuirass over the gambeson.

Both plates are built on a (theta, height) grid: u = polar angle around the
torso (theta = atan2(x, z), 0 = front), v = height. Every point starts on the
torso proxy ellipse at that height and is pushed out horizontally by a
designed stand-off map (globose bulge, medial keel, waist flare, shoulder
blades, spine channel). The arm openings and the neck opening are shaped by
the top height of each column, never by masking. Free edges carry brass
rolls (closed lofts) over a beaded rim; the flanks close with leather straps
(on the backplate) through iron buckles on short tabs (on the breastplate).
The cuirass is a centre piece (side=None): both flanks are modelled here.
"""
import numpy as np

import armorkit as K

D = np.pi / 180.0
TORSO = K.torso_sections()

# ------------------------------------------------------------------ design
WALL = 0.005            # ceramic wall
BEAD = 0.002            # rolled free edges (shell bead)
BASE_FRONT = 0.0052     # inner stand-off where the breastplate hugs
FLARE = 0.017           # waist lip kick
BULGE = 0.021           # globose chest stand-off (on top of the base)
KEEL = 0.0046           # medial ridge height

LOW_ROWS = [0.930, 0.942, 0.956, 0.975]   # waist lip rows (shared by both plates)
EDGE_BAND = 0.011       # height of the top trim band
STRAP_Y = (1.000, 1.082)                 # flank strap heights
STRAP_W = 0.016
TAB_W = 0.021

# breastplate column angles (deg), symmetric
BP_COLS = np.array([0, 6, 14, 23, 33, 43, 53, 62, 71, 80, 88, 94.5, 98.5], float)
# top edge (inner surface) height per |theta|: neck scoop, shoulder, arm hole
BP_TOP = np.array([(0, 1.234), (10, 1.238), (22, 1.250), (33, 1.258), (43, 1.260), (53, 1.253),
                   (62, 1.236), (71, 1.209), (80, 1.181), (88, 1.164), (94.5, 1.157), (98.5, 1.154)])
BP_NMID = 7

# backplate columns as phi = |theta - 180| (0 = spine), symmetric
BK_COLS = np.array([0, 8, 18, 29, 40, 51, 61, 70, 75.5, 78.5], float)
BK_TOP = np.array([(0, 1.274), (12, 1.272), (25, 1.266), (37, 1.259), (47, 1.248), (55, 1.232),
                   (62, 1.212), (68, 1.192), (74, 1.172), (78.5, 1.154)])
BK_NMID = 6


def smooth(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3 - 2 * x)


def torso_point(theta, y, off):
    """Point on the torso ellipse at polar angle theta (rad) and height y,
    pushed `off` metres out along the horizontal ellipse normal.
    Returns (points, horizontal outward normals)."""
    theta, y, off = np.broadcast_arrays(np.asarray(theta, float), np.asarray(y, float),
                                        np.asarray(off, float))
    rx = np.interp(y, TORSO[:, 0], TORSO[:, 1])
    rz = np.interp(y, TORSO[:, 0], TORSO[:, 2])
    cz = np.interp(y, TORSO[:, 0], TORSO[:, 3])
    dx, dz = np.sin(theta), np.cos(theta)
    a = (dx / rx) ** 2 + (dz / rz) ** 2
    b = -2 * dz * cz / rz ** 2
    c = (cz / rz) ** 2 - 1
    s = (-b + np.sqrt(b * b - 4 * a * c)) / (2 * a)
    x, z = s * dx, s * dz
    nx, nz = x / rx ** 2, (z - cz) / rz ** 2
    nn = np.hypot(nx, nz)
    nx, nz = nx / nn, nz / nn
    P = np.stack([x + off * nx, y, z + off * nz], -1)
    N = np.stack([nx, np.zeros_like(nx), nz], -1)
    return P, N


def column_rows(ytop, nmid):
    """Row heights for one column whose top edge (inner) sits at ytop."""
    mid = np.linspace(LOW_ROWS[-1], ytop - EDGE_BAND, nmid + 1)[1:]
    return np.concatenate([LOW_ROWS, mid, [ytop]])


def flare(y):
    return FLARE * np.clip((0.958 - y) / 0.028, 0, 1) ** 1.8


def grid_normals(P):
    """Outward unit normals of a (nu, nv, 3) grid (away from the torso axis)."""
    du = np.gradient(P, axis=0)
    dv = np.gradient(P, axis=1)
    n = np.cross(du, dv)
    radial = P.copy()
    radial[..., 1] = 0
    s = np.sign(np.sum(n * radial))
    return K.unit(n * s)


# ------------------------------------------------------------------ front
def bp_offset(th_deg, y):
    a = np.abs(th_deg)
    f = np.cos(np.clip(a / 80.0, 0, 1) * np.pi / 2) ** 2
    sig = np.where(y < 1.11, 0.085, 0.10)
    g = np.exp(-((y - 1.11) / sig) ** 2)
    bulge = BULGE * f * g
    ky = 0.35 + 0.65 * smooth((y - 0.97) / 0.07) * (1 - 0.6 * smooth((y - 1.19) / 0.05))
    keel = KEEL * np.clip(1 - a / 12.0, 0, 1) ** 1.5 * ky
    return BASE_FRONT + bulge + keel + flare(y)


def bp_grid():
    cols = np.concatenate([-BP_COLS[:0:-1], BP_COLS])
    ytop = np.interp(np.abs(cols), BP_TOP[:, 0], BP_TOP[:, 1])
    Y = np.stack([column_rows(t, BP_NMID) for t in ytop])          # (nu, nv)
    TH = np.repeat(cols[:, None], Y.shape[1], 1)
    P, _ = torso_point(TH * D, Y, bp_offset(TH, Y))
    return P, TH, Y


# ------------------------------------------------------------------ back
def bk_offset(phi, y):
    phi = np.abs(phi)
    base = 0.0068 - 0.0016 * smooth((phi - 55) / 18.0)
    channel = (0.0024 * np.clip(1 - phi / 14.0, 0, 1) ** 1.5 * smooth((y - 0.97) / 0.06)
               * (1 - smooth((y - 1.14) / 0.05)))
    blades = 0.0085 * np.exp(-((phi - 34) / 18.0) ** 2) * np.exp(-((y - 1.170) / 0.070) ** 2)
    return base - channel + blades + flare(y)


def bk_grid():
    phis = np.concatenate([BK_COLS[::-1], -BK_COLS[1:]])   # theta = 180 - phi: +101.5 .. 180 .. -101.5
    ytop = np.interp(np.abs(phis), BK_TOP[:, 0], BK_TOP[:, 1])
    Y = np.stack([column_rows(t, BK_NMID) for t in ytop])
    PH = np.repeat(phis[:, None], Y.shape[1], 1)
    TH = 180.0 - PH
    P, _ = torso_point(TH * D, Y, bk_offset(PH, Y))
    return P, TH, Y


def thickness_map(Y):
    th = np.full(Y.shape, WALL)
    th[:, 0] = 0.0055
    th[:, -1] = 0.0055
    return th


# ------------------------------------------------------------------ details
def edge_roll(P, N, row, inward_row, radius, sink=0.0005, m=8, group='trim'):
    """Brass roll (closed loft) along one grid row edge.
    P, N: grid and normals. row: the edge row index; inward_row: its neighbour.
    radius: per-column radius. The roll is centred on the outer rim of the wall."""
    E = P[:, row]
    Nn = N[:, row]
    T = K.unit(E - P[:, inward_row])                    # along the surface, out past the edge
    T = K.unit(T - np.sum(T * Nn, -1, keepdims=True) * Nn)
    C = E + Nn * WALL - T * sink
    ang = np.linspace(0, 2 * np.pi, m, endpoint=False)
    rings = (C[:, None, :] + radius[:, None, None] *
             (np.cos(ang)[None, :, None] * Nn[:, None, :] + np.sin(ang)[None, :, None] * T[:, None, :]))
    return K.loft(rings, group=group)


def surface_tube(th_deg, y, off_fn, radius, m=6, group='trim', sink=0.0012):
    """Rib along a path given in (theta, y), lying on the outer plate surface."""
    P, N = torso_point(th_deg * D, y, off_fn(th_deg, y) + WALL - sink)
    tang = np.gradient(P, axis=0)
    tang = K.unit(tang)
    b = K.unit(np.cross(tang, N))
    nrm = K.unit(np.cross(b, tang))
    ang = np.linspace(0, 2 * np.pi, m, endpoint=False)
    r = np.broadcast_to(np.asarray(radius, float), (len(P),))[:, None, None]
    rings = P[:, None, :] + r * (np.cos(ang)[None, :, None] * nrm[:, None, :]
                                 + np.sin(ang)[None, :, None] * b[:, None, :])
    return K.loft(rings, group=group)


def band_shell(th_deg, yc, width, off, thick, group):
    """Thin closed strip (strap, tab) along theta at height yc; off: per-theta inner offset."""
    ys = np.array([yc - width / 2, yc + width / 2])
    TH, Y = np.meshgrid(th_deg, ys, indexing='ij')
    OFF = np.repeat(np.asarray(off, float)[:, None], 2, 1)
    P, _ = torso_point(TH * D, Y, OFF)
    return K.shell(P, thickness=thick, bead=0.0, trim_rows=0, outer=group, inner=group, rim=group)


def buckle_frame(th_c, yc, off, half_th=3.2, half_y=0.0115, r=0.0013):
    """Iron buckle: rounded rectangular frame lying on the surface (closed loft)."""
    t = np.linspace(0, 2 * np.pi * 0.94, 9) + np.pi / 8
    # superellipse rectangle in (theta, y)
    ct, st = np.cos(t), np.sin(t)
    e = 0.35
    th = th_c + half_th * np.sign(ct) * np.abs(ct) ** e
    y = yc + half_y * np.sign(st) * np.abs(st) ** e
    P, N = torso_point(th * D, y, off)
    tang = K.unit(np.gradient(P, axis=0))
    b = K.unit(np.cross(tang, N))
    nrm = K.unit(np.cross(b, tang))
    ang = np.linspace(0, 2 * np.pi, 4, endpoint=False) + np.pi / 4
    rings = P[:, None, :] + r * (np.cos(ang)[None, :, None] * nrm[:, None, :]
                                 + np.sin(ang)[None, :, None] * b[:, None, :])
    return K.loft(rings, group='iron')


def rivet_at(th_deg, y, off, r=0.0042, h=0.0024):
    P, N = torso_point(th_deg * D, y, off)
    return K.rivet(P, N, r=r, h=h)


def mirror_pair(meshes):
    out = []
    for m in meshes:
        out += [m, K.mirror_x(m)]
    return out


def hulls(P, N, thick, theta_bands, y_split, TH, Y):
    """Convex collider point sets: theta bands x two height bands."""
    outer = P + N * thick[..., None]
    pts = np.concatenate([P.reshape(-1, 3), outer.reshape(-1, 3)])
    th = np.concatenate([TH.ravel(), TH.ravel()])
    yy = np.concatenate([Y.ravel(), Y.ravel()])
    out = []
    for lo, hi in theta_bands:
        for ylo, yhi in ((-1, y_split + 0.012), (y_split - 0.012, 9)):
            sel = (th >= lo - 0.1) & (th <= hi + 0.1) & (yy >= ylo) & (yy <= yhi)
            if sel.sum() >= 8:
                out.append(pts[sel])
    return out


def build():
    s = K.SKEL['spine_02']

    # ================= breastplate
    P, TH, Y = bp_grid()
    N = grid_normals(P)
    thick = thickness_map(Y)
    plate = K.shell(P, thickness=thick, bead=BEAD, trim_rows=1)

    # heavy neck roll tapering to lighter arm-hole rolls
    a = np.abs(TH[:, -1])
    r_top = np.interp(a, [0, 22, 40, 52, 90, 98.5], [0.0056, 0.0054, 0.0046, 0.0033, 0.0031, 0.0024])
    top_roll = edge_roll(P, N, -1, -2, r_top, m=10)
    r_bot = np.interp(a, [0, 90, 98.5], [0.0036, 0.0034, 0.0024])
    bot_roll = edge_roll(P, N, 0, 1, r_bot, m=6)

    # V stop-rib across the upper chest, meeting the keel
    rt = np.linspace(-50, 50, 13)
    ry = 1.180 + 0.048 * (np.abs(rt) / 50.0) ** 1.15
    rib = surface_tube(rt, ry, bp_offset, np.interp(np.abs(rt), [0, 38, 50], [0.0042, 0.0036, 0.0022]))

    # flank buckle tabs + iron buckles (both flanks)
    det = []
    tab_th = np.linspace(85.5, 97.0, 5)
    tab_off = BASE_FRONT + WALL - 0.0004
    for ys in STRAP_Y:
        det.append(band_shell(tab_th, ys, TAB_W, np.full(len(tab_th), tab_off), 0.0022, 'leather'))
        det.append(buckle_frame(94.6, ys, BASE_FRONT + WALL + 0.0022 + 0.0042))  # rides on the strap (outer face +4.6 mm)
        det.append(rivet_at(87.6, ys, tab_off + 0.0022, r=0.0034, h=0.002))
    det = mirror_pair(det)
    # rivets: shoulder-strap anchors and waist lip
    for sx in (1, -1):
        det.append(rivet_at(sx * 36.0, 1.241, bp_offset(36.0, 1.241) + WALL))
        det.append(rivet_at(sx * 40.0, 0.957, bp_offset(40.0, 0.957) + WALL, r=0.0038))
    bp = K.merge(plate, top_roll, bot_roll, rib, *det)

    emb_y = 1.125
    emb, _ = torso_point(0.0, emb_y, bp_offset(0.0, emb_y) + WALL)
    bp_cols = hulls(P, N, thick, [(-99, -55), (-55, 0), (0, 55), (55, 99)], 1.10, TH, Y)
    front = K.Part('breastplate', bp, parent='spine_02', pivot=s.head, side=None, orient='spine_02',
                   hit_zone='chest', colliders=bp_cols,
                   sockets={'emblem': (emb, np.array([0.0, 0.0, 1.0]))},
                   notes='globose front plate; flank buckles take the backplate straps')

    # ================= backplate
    Q, THb, Yb = bk_grid()
    Nb = grid_normals(Q)
    thb = thickness_map(Yb)
    back = K.shell(Q, thickness=thb, bead=BEAD, trim_rows=1)
    ph = np.abs(180 - np.abs(THb[:, -1]))
    rb_top = np.interp(ph, [0, 30, 50, 70, 78.5], [0.0052, 0.0048, 0.0038, 0.0032, 0.0024])
    bk_top_roll = edge_roll(Q, Nb, -1, -2, rb_top, m=10)
    rb_bot = np.interp(ph, [0, 70, 78.5], [0.0036, 0.0034, 0.0024])
    bk_bot_roll = edge_roll(Q, Nb, 0, 1, rb_bot, m=6)

    bdet = []
    st = np.array([89.5, 97.0, 99.5, 102.0, 104.5, 109.0, 119.5])
    # strap inner offset: over the tab at the front, over both rims at the seam,
    # onto the backplate surface behind
    bp_out = BASE_FRONT + WALL
    st_off = np.interp(st, [89.5, 97.0, 99.5, 102.0, 104.5, 109.0, 119.5],
                       [bp_out + 0.0022, bp_out + 0.0022, 0.0124, 0.0124, 0.0112, 0.0108, 0.0])
    for ys in STRAP_Y:
        back_out = bk_offset(180 - st, ys) + WALL - 0.0003
        off = np.where(st >= 109.0, back_out, st_off)
        bdet.append(band_shell(st, ys, STRAP_W, off, 0.0024, 'leather'))
        bdet.append(rivet_at(116.5, ys, bk_offset(180 - 116.5, ys) + WALL - 0.0003 + 0.0024, r=0.0034, h=0.002))
    bdet = mirror_pair(bdet)
    for sx in (1, -1):
        bdet.append(rivet_at(sx * 150.0, 1.236, bk_offset(30.0, 1.236) + WALL))
        bdet.append(rivet_at(sx * 140.0, 0.957, bk_offset(40.0, 0.957) + WALL, r=0.0038))
    bk = K.merge(back, bk_top_roll, bk_bot_roll, *bdet)

    bkp, _ = torso_point(np.pi, 1.17, bk_offset(0.0, 1.17) + WALL)
    bk_cols = hulls(Q, Nb, thb, [(101, 135), (135, 180), (180, 225), (225, 259)], 1.10,
                    np.where(THb < 0, THb + 360, THb), Yb)
    backp = K.Part('backplate', bk, parent='spine_02', pivot=s.head, side=None, orient='spine_02',
                   hit_zone='back', colliders=bk_cols,
                   sockets={'back': (bkp, np.array([0.0, 0.0, -1.0]))},
                   notes='backplate with spine channel; owns the flank straps')
    return [front, backp]
