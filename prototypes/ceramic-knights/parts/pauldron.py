# PROTOTYPE - NOT FOR PRODUCTION
"""Pauldron (left shoulder defence) for the ceramic knight.

A domed main cop over the shoulder joint (wraps a little onto the chest and the
shoulder blade) with an upswept flange (haute-piece) along its medial top edge,
and three lames hanging down the upper arm. Each lame is tucked UNDER the piece
above it (shingle overlap ~10 mm, air gap >= 1 mm) and is its own closed solid.
Glazed ceramic with bisque inside, rolled (beaded) brass-banded edges and
sliding rivets on the lames.

Built in world rest pose around the upper-arm bone frame:
    s  = distance along the upper arm from the shoulder joint (m)
    th = angle around the arm, 0 = front, +pi/2 = lateral (outer) side.
"""
import numpy as np

import armorkit as K

ARM = K.SKEL['upperarm_l']
J = ARM.head                     # shoulder joint centre (pivot)
AX, FR, LA = ARM.y, ARM.z, ARM.lateral

# ---------------------------------------------------------------- tuning knobs
CLEAR = 0.0215      # inner-surface clearance target off the body proxy (rule: 20 mm)
WALL = 0.005        # ceramic wall
BEAD = 0.0022       # extra thickness of the rolled free edges
R_COP = 0.0715      # inner radius of the cop dome around the joint
K_COP = 5.0         # cop bell flare below the joint plane: r = R_COP + K_COP * s^2
S_COP = 0.040       # cop lower edge (s) at its inner surface
TH_COP = (-18.0, 198.0)   # cop lower-edge span around the arm (deg)
X_EDGE = 0.140      # x of the cop's medial top edge (flange root)
EDGE_WRAP = 0.012   # medial edge ends come this much closer to the neck
EDGE_BOW = 9.0      # front/back cop edges bow out by this much (deg about the arm)
BETA_T = 55.0       # how far the top edge runs fore/aft (deg, around the joint)
FLANGE_H = 0.031    # extra flange arc length at its peak (stands up ~20-25 mm)
FLANGE_TURN = 114.0  # flange upsweep (deg)
FLANGE_RB = 0.010   # flange bend radius (keeps the 5 mm wall from folding)
INFLATE = 0.024     # lateral swell of cop + lames (m, max at the outer side)
K_LAME = 0.30       # lame flare dr/ds
CURL = 0.003        # extra outward roll of each lame's lower edge
# s_top, width, inner top radius, theta span (deg)
LAMES = [(0.030, 0.035, 0.0685, (-14.0, 194.0)),
         (0.055, 0.035, 0.0672, (-12.0, 192.0)),
         (0.080, 0.032, 0.0662, (-10.0, 190.0))]
OVERLAP = 0.010


def ring(s, th, r):
    """Point around the upper arm (world)."""
    return ARM.cyl(np.asarray(s) / ARM.length, th, r)


def unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def slerp(a, b, f):
    om = np.arccos(np.clip(np.sum(a * b, -1), -1, 1))[..., None]
    so = np.sin(om)
    return (np.sin((1 - f) * om) * a + np.sin(f * om) * b) / so


def rot_about_axis(D, ang):
    """Rotate unit directions D (..., 3) about the arm axis by ang (rad, +theta sense)."""
    a = D @ AX
    z = D @ FR
    l = D @ LA
    c, s_ = np.cos(ang), np.sin(ang)
    z2 = c * z - s_ * l
    l2 = s_ * z + c * l
    return a[..., None] * AX + z2[..., None] * FR + l2[..., None] * LA


def cop_point(d):
    """Point of the cop's revolution surface along unit direction d from J:
    sphere R_COP above the joint plane, bell flare below it."""
    q = d @ AX
    c = np.sqrt(np.clip(1 - q * q, 0, 1))
    rho = np.full(q.shape, R_COP)
    m = q > 1e-6
    a = K_COP * q[m] ** 2
    rho[m] = (c[m] - np.sqrt(c[m] ** 2 - 4 * a * R_COP)) / (2 * a)
    return J + rho[..., None] * d


def push_radial(P, centre_fn, clear=CLEAR, smooth=3):
    """Move grid points outward (away from centre_fn(P)) until each sits `clear`
    off the proxy, then smooth the extra radius so the surface stays fair."""
    shp = P.shape
    p = P.reshape(-1, 3)
    c = centre_fn(p)
    d = unit(p - c)
    base = np.linalg.norm(p - c, axis=1)
    lo = np.zeros(len(p))
    need = K.sdf(p) < clear
    if need.any():
        hi = np.full(len(p), 0.08)
        for _ in range(30):   # bisection on extra radius
            mid = (lo + hi) / 2
            ok = K.sdf(c + d * (base + mid)[:, None]) >= clear
            hi = np.where(ok & need, mid, hi)
            lo = np.where(~ok & need, mid, lo)
        lo = np.where(need, hi, 0.0)
    ext = lo.reshape(shp[:-1])
    req = ext.copy()
    for _ in range(smooth):   # smooth upper envelope of the required push
        e = np.pad(ext, 1, mode='edge')
        avg = (e[:-2, 1:-1] + e[2:, 1:-1] + e[1:-1, :-2] + e[1:-1, 2:] + 2 * ext) / 6
        ext = np.maximum(req, avg)
    return (c + d * (base + ext.reshape(-1))[:, None]).reshape(shp)


def inflate(P):
    """Swell the outer (lateral) side of the pauldron radially about the arm axis;
    zero at the front/back and over the neck, so the torso rules are untouched.
    Cop and lames get the same swell at the same theta, so the shingle gaps hold."""
    v = P - J
    s = v @ AX
    rv = v - s[..., None] * AX
    r = np.linalg.norm(rv, axis=-1)
    th = np.arctan2(rv @ LA, rv @ FR)
    h = np.clip((s + 0.09) / 0.08, 0, 1)
    h = h * h * (3 - 2 * h)
    d = INFLATE * np.maximum(0, np.sin(th)) ** 1.5 * h
    return P + (d / np.maximum(r, 1e-9))[..., None] * rv


def grid_normals(P, away):
    """Unit normals of a (nu, nv) grid, one consistent orientation chosen so that
    on the whole they point away from the point(s) `away` (the flange's normals
    then correctly face sideways even though it rises over the joint)."""
    du = np.gradient(P, axis=0)
    dv = np.gradient(P, axis=1)
    n = unit(np.cross(du, dv))
    return n if np.sum(n * (P - away)) >= 0 else -n


# ------------------------------------------------------------------ main cop
def build_cop():
    nu = 19
    u = np.concatenate([[0.0], np.linspace(0.045, 0.955, nu - 2), [1.0]])
    th = np.radians(TH_COP[0] + u * (TH_COP[1] - TH_COP[0]))
    r_low = R_COP + K_COP * S_COP ** 2
    Bp = ring(S_COP, th, r_low)                       # lower edge on an arm ring
    dB = unit(Bp - J)
    # medial top edge: x = X_EDGE on the dome, running fore/aft over the shoulder
    beta = np.radians(BETA_T) * (1 - 2 * u)
    xe = X_EDGE - EDGE_WRAP * (1 - 2 * u) ** 2          # ends curve in around the neck
    cphi = np.clip((xe - J[0]) / (R_COP * np.cos(beta)), -1, 1)
    phi = np.arccos(cphi)
    dT = np.stack([np.cos(beta) * np.cos(phi), np.cos(beta) * np.sin(phi), np.sin(beta)], -1)
    f = np.concatenate([np.linspace(0, 0.95, 9), [1.0]])
    D = slerp(dT[:, None, :], dB[:, None, :], f[None, :, None])
    # bow the front and back edges outward (onto the chest / shoulder blade)
    ew = np.maximum(0, 1 - np.minimum(u, 1 - u) / 0.3) ** 2 * np.where(u < 0.5, -1, 1)
    dth = np.radians(EDGE_BOW) * ew[:, None] * np.sin(np.pi * f)[None, :] ** 1.2
    D = rot_about_axis(D, dth)
    P = cop_point(D.reshape(-1, 3)).reshape(D.shape)
    P = push_radial(P, lambda p: np.broadcast_to(J, p.shape))

    # upswept flange rows ahead of the top edge (tip first). The flange leaves the
    # edge perpendicular to it, bends up through a constant radius FLANGE_RB, then
    # runs straight; it fades out toward the front and back corners.
    E, N = P[:, 0], P[:, 1]
    n0 = unit(E - J)
    eu = unit(np.gradient(E, axis=0))
    t = unit(np.cross(eu, n0))
    t = t * np.sign(np.sum(t * (E - N), -1, keepdims=True))
    n = unit(n0 - np.sum(n0 * t, -1, keepdims=True) * t)
    w = np.sin(np.pi * u) ** 1.3
    L = 0.006 + FLANGE_H * w
    turn = np.radians(FLANGE_TURN) * w
    bend = np.minimum(FLANGE_RB * turn, 0.8 * L)
    rows = []
    for fr in (1.0, 0.75, 0.5, 0.3, 0.14):
        pts = []
        for i in range(nu):
            ss = np.linspace(0, L[i] * fr, 80)
            psi = turn[i] * np.clip(ss / max(bend[i], 1e-6), 0, 1)
            dirs = np.cos(psi)[:, None] * t[i] + np.sin(psi)[:, None] * n[i]
            ds = np.diff(ss)[:, None]
            pts.append(E[i] + np.sum((dirs[1:] + dirs[:-1]) / 2 * ds, 0))
        rows.append(np.array(pts))
    G = np.concatenate([np.stack(rows, 1), P], axis=1)       # (nu, 5 + 10, 3)
    G = inflate(G)
    mesh = K.shell(G, thickness=WALL, side='inner', bead=BEAD, trim_rows=1)
    return mesh, G, u


# --------------------------------------------------------------------- lames
def lame_surface(s_top, w, r_t, span, nu=15):
    u = np.linspace(0, 1, nu)
    th = np.radians(span[0] + u * (span[1] - span[0]))
    sig = np.array([0.0, OVERLAP + 0.010, w - 0.005, w])   # row 1 carries the rivets
    r = r_t + K_LAME * sig
    r[-1] += CURL
    S = s_top + sig
    P = ring(S[None, :], th[:, None], r[None, :])
    axis_pt = lambda p: J + np.outer((p - J) @ AX, AX)
    P = push_radial(P, axis_pt, smooth=2)
    return inflate(P), th, sig


def build_lame(s_top, w, r_t, span):
    P, th, sig = lame_surface(s_top, w, r_t, span)
    nu, nv = P.shape[:2]
    thick = np.full((nu, nv), WALL)
    thick[:, -1] += BEAD                       # rolled lower edge only (top is tucked)
    cg = np.full((nu - 1, nv - 1), '', object)
    cg[:, -1] = 'trim'                         # brass band on the lower edge
    mesh = K.shell(P, thickness=thick, side='inner', bead=0.0, trim_rows=0, cell_group=cg)
    return mesh, P, th, sig


def build():
    cop, G, u = build_cop()
    parts = [cop]
    colliders = []
    # cop colliders: front / top / back thirds (inner + outer points)
    Gn = grid_normals(G, J)
    Go = G + Gn * WALL
    nu = G.shape[0]
    for a, b in ((0, 7), (6, 13), (12, nu)):
        colliders.append(np.concatenate([G[a:b].reshape(-1, 3), Go[a:b].reshape(-1, 3)]))

    rivets = []
    # cop rivets: lower front / back corners and the lateral line above the lower edge
    for i, j in ((2, 12), (nu - 3, 12), (nu // 2, 12)):
        p, n = G[i, j], Gn[i, j]
        rivets.append(K.rivet(p + n * WALL, n, r=0.0042, h=0.0024, segs=5))

    for s_top, w, r_t, span in LAMES:
        m, P, _, _ = build_lame(s_top, w, r_t, span)
        parts.append(m)
        Pn = grid_normals(P, J + np.outer(((P.reshape(-1, 3) - J) @ AX), AX).reshape(P.shape))
        colliders.append(np.concatenate([P.reshape(-1, 3), (P + Pn * WALL).reshape(-1, 3)]))
        # sliding rivets in the exposed band of each lame (front, lateral, back)
        nuL = P.shape[0]
        for i in (2, nuL // 2, nuL - 3):
            rivets.append(K.rivet(P[i, 1] + Pn[i, 1] * WALL, Pn[i, 1], r=0.0040, h=0.0022, segs=5))

    mesh = K.merge(*parts, *rivets)

    # roundel socket: centre of the cop's outer face
    ic, jc = nu // 2, 5 + 4
    pos = G[ic, jc] + Gn[ic, jc] * WALL
    sockets = {'roundel': (pos, Gn[ic, jc])}
    return K.Part('pauldron', mesh, parent='clavicle_l', pivot=J, side='l', orient='upperarm_l',
                  hit_zone='shoulder', colliders=colliders,
                  constraint={'type': 'copy_rotation', 'source': 'upperarm_l', 'factor': 0.35},
                  sockets=sockets,
                  notes='Domed cop with upswept neck flange + 3 shingled lames (each under the one '
                        'above). Outer layer: >= 20 mm off the body proxy.')
