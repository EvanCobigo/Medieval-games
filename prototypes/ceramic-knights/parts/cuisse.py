# PROTOTYPE - NOT FOR PRODUCTION
"""Cuisse (left): a padded, quilted thigh defence of thick cloth.

Wraps the front and outer side of the thigh (~250 deg), open at the
back-inner side. Vertical quilted channels puff out between stitched seams
(per-vertex thickness map), a leather binding runs round every edge, two
leather straps with iron buckles close it round the back of the thigh and a
leather tab at the top front-outer ties it to the belt. The poleyn overlaps
the bottom, so the padding thins out below thigh t ~0.6.
"""
import numpy as np

import armorkit as K

B = K.SKEL['thigh_l']
D = np.radians

GAP = 0.0042            # inner surface clearance off the padded body (m)
TH0, TH1 = D(-62.0), D(188.0)   # coverage: inner-front edge .. back edge (250 deg)
BIND = D(5.5)           # width of the leather binding band in theta
N_CH, CPC = 8, 3        # quilted channels, cells per channel
T_SEAM, T_PUFF = 0.0095, 0.0175   # padding thickness at stitched seams / channel centres
T_PUFF_LOW = 0.0140     # channel centre thickness under the poleyn (t > 0.68)
PUFF_AT = 0.28          # puff columns sit this far into each channel (steep stitched grooves)
T_EDGE = 0.0090         # bound edge (plus bead)
BEAD = 0.0025
STRAP_T = (0.31, 0.60)  # thigh t of the two straps
STRAP_W, STRAP_H = 0.022, 0.003
SINK = 0.0015           # straps / tab press into the padding by this much


def smooth(e0, e1, x):
    s = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return s * s * (3 - 2 * s)


def t_top(th):
    """Top edge: high on the outer hip, dropped under the torso front/back."""
    thd = np.degrees(th)
    w = 1.0 - smooth(-5.0, 60.0, thd) * (1.0 - smooth(115.0, 170.0, thd))
    return 0.050 + 0.042 * w


def t_bot(th):
    """Bottom edge: lowest at the front (under the poleyn), cut higher behind the knee."""
    return 0.800 - 0.035 * (1.0 - np.cos(th)) / 2.0


def radius(t):
    return K.limb_radius('thigh_l', t) + GAP


def puff(t):
    """Channel-centre thickness: thins under the poleyn."""
    return T_PUFF - (T_PUFF - T_PUFF_LOW) * smooth(0.52, 0.66, t)


# ---------------------------------------------------------------- grid layout
_SEAMS = np.linspace(TH0 + BIND, TH1 - BIND, N_CH + 1)
_W = _SEAMS[1] - _SEAMS[0]
CH = np.concatenate([_SEAMS[:-1, None] + _W * np.array([0.0, PUFF_AT, 1 - PUFF_AT])[None, :],
                     np.zeros((N_CH, 0))], 1).ravel()
CH = np.append(CH, _SEAMS[-1])
COLS = np.concatenate([[TH0], CH, [TH1]])                     # theta per u column
KIND = np.array(['edge'] + ['seam' if k % CPC == 0 else 'puff' for k in range(len(CH))] + ['edge'])
SB = 0.03                                                     # binding row height in s
S_ROWS = np.concatenate([[0.0], np.linspace(SB, 1 - SB, 8), [1.0]])
NU, NV = len(COLS), len(S_ROWS)


def col_profile(t):
    """Outer offset (thickness) of each u column at thigh t (interior rows)."""
    return np.where(KIND == 'edge', T_EDGE + BEAD, np.where(KIND == 'seam', T_SEAM, puff(t)))


def pad_thick(th, t):
    """Padding thickness at (theta, t) away from the top/bottom binding rows."""
    return np.interp(th, COLS, col_profile(t))


def padding():
    TH = np.repeat(COLS[:, None], NV, 1)
    T = t_top(TH) + (t_bot(TH) - t_top(TH)) * S_ROWS[None, :]
    P = B.cyl(T, TH, radius(T))
    thick = np.empty((NU, NV))
    for j in range(NV):
        thick[:, j] = np.where(KIND == 'edge', T_EDGE, np.where(KIND == 'seam', T_SEAM, puff(T[:, j])))
    thick[:, 0] = thick[:, -1] = T_EDGE
    thick[:, 1] = np.minimum(thick[:, 1], T_SEAM)    # stitch line along the top binding
    thick[:, -2] = np.minimum(thick[:, -2], T_SEAM)  # and the bottom binding
    cg = np.full((NU - 1, NV - 1), '', object)
    cg[0, :] = cg[-1, :] = 'leather'
    cg[:, 0] = cg[:, -1] = 'leather'
    m = K.shell(P, thickness=thick, side='inner', bead=BEAD, trim_rows=0, cell_group=cg,
                outer='padding', inner='padding', rim='leather')
    return m, P, T


def box_ring(c, along, up, w, h):
    """Rectangular cross-section ring (4 pts) centred on bottom-centre point c."""
    a = along * (w / 2)
    return np.array([c - a, c + a, c + a + up * h, c - a + up * h])


def strap(ts):
    """Leather strap at thigh t=ts: from the back-outer padding, across the open
    back-inner gap, onto the inner-front padding. Follows the quilt contour."""
    a1 = TH0 + 2 * np.pi + D(16.0)   # riveted end on the inner-front padding
    back = [D(144.0), D(150.0)] + [c for c in COLS if D(150.0) < c <= TH1]
    gap = list(np.linspace(TH1, TH0 + 2 * np.pi, 9)[1:-1])
    front = [c + 2 * np.pi for c in COLS if TH0 <= c <= a1 - 2 * np.pi] + [a1]
    ths = np.array(back + gap + front)
    r = radius(ts)
    edge_off = GAP + T_EDGE + BEAD - SINK
    offs = []
    for th in ths:
        if th <= TH1 + 1e-9:
            offs.append(GAP + pad_thick(th, ts) - SINK)
        elif th >= TH0 + 2 * np.pi - 1e-9:
            offs.append(GAP + pad_thick(th - 2 * np.pi, ts) - SINK)
        else:
            s = (th - TH1) / (TH0 + 2 * np.pi - TH1)
            offs.append(0.0055 + (edge_off - 0.0055) * (1 - np.sin(np.pi * s)) ** 1.6)
    offs = np.array(offs)
    rings = []
    for k, (th, o) in enumerate(zip(ths, offs)):
        c = B.cyl(ts, th, r - GAP + o)
        up = B.cyl(ts, th, 1.0) - B.cyl(ts, th, 0.0)
        up /= np.linalg.norm(up)
        w = STRAP_W * (0.4 if k == 0 else 1.0)   # tapered free end past the buckle
        rings.append(box_ring(c, B.y, up, w, STRAP_H))
    return K.loft(np.array(rings), 'leather')


def buckle(ts, thc):
    """Iron buckle frame (with a hole) and tongue, lying on the strap over a puff."""
    r0 = radius(ts) + puff(ts) - SINK + STRAP_H - 0.0006
    half_a = 0.0105 / r0          # along the strap (theta)
    half_t = 0.0165 / B.length     # across the strap (along the thigh)
    bar_a = 0.0035 / r0
    bar_t = 0.0035 / B.length
    tha = np.array([-half_a, -half_a + bar_a, half_a - bar_a, half_a]) + thc
    tt = np.array([-half_t, -half_t + bar_t, half_t - bar_t, half_t]) + ts
    TH, T = np.meshgrid(tha, tt, indexing='ij')
    P = B.cyl(T, TH, r0)
    mask = np.ones((3, 3), bool)
    mask[1, 1] = False
    frame = K.shell(P, thickness=0.003, mask=mask, side='inner', trim_rows=0,
                    outer='iron', inner='iron', rim='iron')
    # tongue: from the far bar across the hole to the near bar, lying on the strap
    rr = r0 + 0.0006
    pts = [B.cyl(ts, thc - half_a + bar_a * 0.5, rr), B.cyl(ts, thc + half_a + 0.002 / r0, rr + 0.0015)]
    rings = []
    for p in pts:
        up = p - B.at(ts)
        up -= up.dot(B.y) * B.y
        up /= np.linalg.norm(up)
        rings.append(box_ring(p, B.y, up, 0.003, 0.0035))
    tongue = K.loft(np.array(rings), 'iron')
    return K.merge(frame, tongue)


def belt_tab():
    """Leather tab rising from the top front-outer edge, with a lace slot."""
    thc = 0.5 * (CH[2 * CPC] + CH[3 * CPC])  # centre of the third channel
    tt0 = t_top(thc)
    rows = np.array([0.036, 0.045, 0.058, tt0 - 0.004, tt0 + 0.035, tt0 + 0.075])
    halfw = 0.0135 / (radius(0.05) + 0.012)
    shrink = np.array([0.45, 0.85, 1.0, 1.0, 1.0, 1.0])
    us = np.array([-1.0, -0.5, 0.0, 0.5, 1.0])
    P = np.empty((len(us), len(rows), 3))
    for j, t in enumerate(rows):
        for i, u in enumerate(us):
            th = thc + u * halfw * shrink[j]
            if t > tt0 + 0.012:
                off = GAP + pad_thick(th, t) - 0.001
            else:
                # above the padding: lean in slightly toward the belt
                k = np.clip((tt0 - t) / (tt0 - 0.036), 0, 1)
                off = GAP + T_EDGE + BEAD - 0.001 - 0.004 * k
            P[i, j] = B.cyl(t, th, radius(t) - GAP + off)
    mask = np.ones((len(us) - 1, len(rows) - 1), bool)
    mask[1:3, 1] = False   # lace slot
    m = K.shell(P, thickness=0.003, mask=mask, side='inner', trim_rows=0,
                outer='leather', inner='leather', rim='leather')
    rv = []
    for u in (-0.45, 0.45):
        t = tt0 + 0.058
        th = thc + u * halfw
        rr = radius(t) + pad_thick(th, t) - 0.001 + 0.003
        p = B.cyl(t, th, rr)
        rv.append(K.rivet(p, p - B.at(t), r=0.0035, h=0.002, group='iron'))
    return K.merge(m, *rv)


def build():
    pad, _, _ = padding()
    comps = [pad]
    for ts in STRAP_T:
        comps.append(strap(ts))
        # buckle centred on the last channel before the back edge
        thc = 0.5 * (CH[-1 - CPC] + CH[-1])
        comps.append(buckle(ts, thc))
        # rivet holding the strap end on the inner-front padding
        th = TH0 + D(9.0)
        p = B.cyl(ts, th, radius(ts) + pad_thick(th, ts) - SINK + STRAP_H)
        comps.append(K.rivet(p, p - B.at(ts), r=0.0035, h=0.002, group='iron'))
    comps.append(belt_tab())
    mesh = K.merge(*comps)

    # colliders: four angular bands of the quilted shell (+ whatever sits on them)
    q = B.to_local(mesh.v)
    th = np.arctan2(-q[:, 0], q[:, 2])
    th = np.where(th < TH0 - D(10), th + 2 * np.pi, th)
    edges = np.linspace(TH0, TH1, 5)
    hulls = []
    for k in range(4):
        sel = (th >= edges[k] - D(3)) & (th <= edges[k + 1] + D(3))
        hulls.append(mesh.v[sel])

    return K.Part('cuisse', mesh, parent='thigh_l', pivot=B.head, side='l', orient='thigh_l',
                  hit_zone='thigh', colliders=hulls,
                  notes='Quilted cloth cuisse, 8 vertical channels, leather binding, two back straps '
                        'with iron buckles, belt tab at top front-outer. Poleyn overlaps below t 0.68.')
