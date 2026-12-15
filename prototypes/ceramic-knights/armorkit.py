# PROTOTYPE - NOT FOR PRODUCTION
"""armorkit — shared kit for the ceramic knight's modular armour.

Conventions (read these before building a part)
------------------------------------------------
* Units are metres. Y is up. The knight faces +Z. +X is the knight's LEFT.
* Rest pose is an A-pose: arms straight, 45 degrees below horizontal.
* The knight is 1.52 m (5 ft). Every number in this file is written at a
  canonical 1.75 m and multiplied by S, so proportions stay standard-human.
* Parts are authored for the LEFT side (or the centre line) in WORLD rest-pose
  coordinates. The kit mirrors left parts to the right and re-expresses every
  part in its armour bone's local frame for export.
* Bone-local frame: origin at the bone head, +Y along the bone (head->tail),
  +Z anterior (front), X = Y x Z. For LEFT limb bones the lateral (outer) side
  is -X; for centre bones +X is the knight's left.
"""
import json
import math
import os
import struct

import numpy as np

S = 1.52 / 1.75
GROUPS = ['glaze', 'trim', 'bisque', 'padding', 'leather', 'iron', 'gambeson', 'blade', 'edge', 'rune']
DENSITY = {'glaze': 2400.0, 'trim': 2400.0, 'bisque': 2400.0, 'padding': 250.0,
           'leather': 900.0, 'iron': 7800.0, 'gambeson': 300.0,
           'blade': 3900.0, 'edge': 3900.0, 'rune': 3900.0}  # sword: high-fired alumina ceramic
PHYS_MAT = {  # friction, restitution for each dominant material
    'ceramic': (0.55, 0.12), 'padding': (0.9, 0.02), 'leather': (0.8, 0.05), 'iron': (0.5, 0.2)}


def unit(a, axis=-1):
    a = np.asarray(a, float)
    n = np.linalg.norm(a, axis=axis, keepdims=True)
    return a / np.where(n < 1e-12, 1.0, n)


# =====================================================================
# Skeleton
# =====================================================================
_A45 = np.array([math.cos(math.pi / 4), -math.sin(math.pi / 4), 0.0])
_SH = np.array([0.19, 1.425, 0.0])
_EL = _SH + 0.29 * _A45
_WR = _EL + 0.25 * _A45
_HE = _WR + 0.17 * _A45
_HIP = np.array([0.09, 0.93, 0.0])
_KNEE = np.array([0.095, 0.505, 0.012])
_ANK = np.array([0.10, 0.085, -0.012])
_TOE = np.array([0.10, 0.02, 0.135])

# name, parent, head, tail, anterior reference (canonical 1.75 m)
_BONES = [
    ('root', None, (0, 0, 0), (0, 0.10, 0), (0, 0, 1)),
    ('pelvis', 'root', (0, 1.00, 0), (0, 1.05, 0), (0, 0, 1)),
    ('spine_01', 'pelvis', (0, 1.05, 0), (0, 1.25, 0), (0, 0, 1)),
    ('spine_02', 'spine_01', (0, 1.25, 0), (0, 1.47, 0), (0, 0, 1)),
    ('neck', 'spine_02', (0, 1.47, -0.005), (0, 1.575, 0), (0, 0, 1)),
    ('head', 'neck', (0, 1.575, 0), (0, 1.76, 0), (0, 0, 1)),
    ('clavicle_l', 'spine_02', (0.025, 1.425, 0.03), tuple(_SH), (0, 0, 1)),
    ('upperarm_l', 'clavicle_l', tuple(_SH), tuple(_EL), (0, 0, 1)),
    ('lowerarm_l', 'upperarm_l', tuple(_EL), tuple(_WR), (0, 0, 1)),
    ('hand_l', 'lowerarm_l', tuple(_WR), tuple(_HE), (0, 0, 1)),
    ('thigh_l', 'pelvis', tuple(_HIP), tuple(_KNEE), (0, 0, 1)),
    ('calf_l', 'thigh_l', tuple(_KNEE), tuple(_ANK), (0, 0, 1)),
    ('foot_l', 'calf_l', tuple(_ANK), tuple(_TOE), (0, 1, 0)),
]


class Bone:
    """A skeleton bone in the rest pose (already scaled to the 1.52 m knight)."""

    def __init__(self, name, parent, head, tail, ref):
        self.name, self.parent = name, parent
        self.head = np.asarray(head, float)
        self.tail = np.asarray(tail, float)
        y = unit(self.tail - self.head)
        ref = np.asarray(ref, float)
        z = unit(ref - ref.dot(y) * y)
        x = np.cross(y, z)
        self.R = np.stack([x, y, z], axis=1)  # columns are the local axes
        self.length = float(np.linalg.norm(self.tail - self.head))

    @property
    def x(self):
        return self.R[:, 0]

    @property
    def y(self):
        return self.R[:, 1]

    @property
    def z(self):
        return self.R[:, 2]

    @property
    def lateral(self):
        """Outer side for a limb bone; the knight's left for a centre bone."""
        if self.name.endswith('_l'):
            return -self.x
        if self.name.endswith('_r'):
            return self.x
        return self.x

    def to_local(self, p):
        return (np.asarray(p, float) - self.head) @ self.R

    def to_world(self, q):
        return self.head + np.asarray(q, float) @ self.R.T

    def matrix(self):
        m = np.eye(4)
        m[:3, :3] = self.R
        m[:3, 3] = self.head
        return m

    def t_of(self, p):
        """Parameter along the bone: 0 at head, 1 at tail (unclamped)."""
        return ((np.asarray(p, float) - self.head) @ self.y) / self.length

    def at(self, t):
        return self.head + self.y * self.length * t

    def cyl(self, t, theta, r):
        """World points on a cylinder around the bone.

        t: 0..1 along the bone. theta (radians): 0 = anterior (front),
        +pi/2 = lateral (outer side of a left limb / knight's left for centre
        bones), pi = posterior. r: radius from the bone axis.
        Inputs broadcast together; the result has shape (..., 3).
        """
        t, theta, r = np.broadcast_arrays(np.asarray(t, float), np.asarray(theta, float),
                                          np.asarray(r, float))
        return (self.head + (t * self.length)[..., None] * self.y
                + (r * np.cos(theta))[..., None] * self.z
                + (r * np.sin(theta))[..., None] * self.lateral)


def _mirror_name(n):
    if n is None:
        return None
    if n.endswith('_l'):
        return n[:-2] + '_r'
    if n.endswith('_r'):
        return n[:-2] + '_l'
    return n


def _build_skeleton():
    out = {}
    for name, parent, head, tail, ref in _BONES:
        h = np.asarray(head, float) * S
        t = np.asarray(tail, float) * S
        out[name] = Bone(name, parent, h, t, ref)
        if name.endswith('_l'):
            m = np.array([-1.0, 1, 1])
            out[_mirror_name(name)] = Bone(_mirror_name(name), _mirror_name(parent),
                                           h * m, t * m, np.asarray(ref, float) * m)
    return out


SKEL = _build_skeleton()
BONE_ORDER = list(SKEL.keys())


def bone(name):
    return SKEL[name]


# =====================================================================
# Body proxy: the padded body (gambeson, arming cap) the armour sits on.
# Signed distance: negative inside, positive outside, metres.
# =====================================================================
_TORSO = np.array([  # y, rx, rz, cz  (canonical)
    (0.900, 0.160, 0.110, -0.005),
    (0.980, 0.158, 0.108, -0.005),
    (1.060, 0.146, 0.100, 0.000),
    (1.140, 0.146, 0.103, 0.006),
    (1.220, 0.154, 0.110, 0.010),
    (1.300, 0.162, 0.118, 0.014),
    (1.370, 0.164, 0.118, 0.012),
    (1.420, 0.150, 0.106, 0.004),
    (1.455, 0.115, 0.085, 0.000),
    (1.480, 0.070, 0.064, -0.005),
]) * S

_HEAD_C = np.array([0.0, 1.635, 0.012]) * S
_HEAD_R = np.array([0.092, 0.122, 0.106]) * S


def _cone_list():
    c = []  # name, a, b, ra, rb  (canonical)
    c.append(('neck', (0, 1.44, -0.005), (0, 1.56, 0.0), 0.062, 0.058))
    for side, m in (('l', 1.0), ('r', -1.0)):
        M = np.array([m, 1, 1])
        sh, el, wr, he = _SH * M, _EL * M, _WR * M, _HE * M
        hip, kn, an = _HIP * M, _KNEE * M, _ANK * M
        mid = kn + 0.3 * (an - kn)
        c += [
            ('shoulder_' + side, sh, sh, 0.056, 0.056),
            ('upperarm_' + side, sh, el, 0.054, 0.044),
            ('elbow_' + side, el, el, 0.046, 0.046),
            ('lowerarm_' + side, el, wr, 0.045, 0.034),
            ('hand_' + side, wr, he, 0.034, 0.027),
            ('thigh_' + side, hip, kn, 0.082, 0.056),
            ('knee_' + side, kn, kn, 0.057, 0.057),
            ('calf_' + side, kn, mid, 0.054, 0.058),
            ('shin_' + side, mid, an, 0.058, 0.040),
            ('foot_' + side, np.array([0.10 * m, 0.075, -0.02]), np.array([0.10 * m, 0.035, 0.14]),
             0.045, 0.038),
            ('heel_' + side, np.array([0.10 * m, 0.045, -0.035]), np.array([0.10 * m, 0.045, -0.035]),
             0.042, 0.042),
        ]
    return [(n, np.asarray(a, float) * S, np.asarray(b, float) * S, ra * S, rb * S)
            for n, a, b, ra, rb in c]


CONES = _cone_list()
PRIMS = ['torso', 'head'] + [c[0] for c in CONES]


def _sd_round_cone(p, a, b, r1, r2):
    ba = b - a
    l2 = float(ba.dot(ba))
    pa = p - a
    if l2 < 1e-12:
        return np.linalg.norm(pa, axis=-1) - r1
    rr = r1 - r2
    a2 = l2 - rr * rr
    il2 = 1.0 / l2
    y = pa @ ba
    z = y - l2
    q = pa * l2 - y[:, None] * ba
    x2 = np.einsum('ij,ij->i', q, q)
    y2 = y * y * l2
    z2 = z * z * l2
    k = np.sign(rr) * rr * rr * x2
    d3 = (np.sqrt(np.maximum(x2 * a2 * il2, 0)) + y * rr) * il2 - r1
    d1 = np.sqrt(x2 + z2) * il2 - r2
    d2 = np.sqrt(x2 + y2) * il2 - r1
    out = np.where(np.sign(y) * a2 * y2 < k, d2, d3)
    out = np.where(np.sign(z) * a2 * z2 > k, d1, out)
    return out


def _sd_ellipsoid(p, c, r):
    q = (p - c) / r
    k0 = np.linalg.norm(q, axis=-1)
    k1 = np.linalg.norm((p - c) / (r * r), axis=-1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def _sd_torso(p):
    T = _TORSO
    y = np.clip(p[:, 1], T[0, 0], T[-1, 0])
    rx = np.interp(y, T[:, 0], T[:, 1])
    rz = np.interp(y, T[:, 0], T[:, 2])
    cz = np.interp(y, T[:, 0], T[:, 3])
    qx, qz = p[:, 0], p[:, 2] - cz
    k0 = np.sqrt((qx / rx) ** 2 + (qz / rz) ** 2)
    k1 = np.sqrt((qx / rx ** 2) ** 2 + (qz / rz ** 2) ** 2)
    d2 = k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)
    dy = np.maximum(T[0, 0] - p[:, 1], p[:, 1] - T[-1, 0])
    out = np.where(dy > 0, np.sqrt(np.maximum(d2, 0) ** 2 + dy ** 2), d2)
    return np.where((dy > 0) & (d2 < 0), dy, out)


def sdf(points, prims=None):
    """Signed distance from points (N,3) to the padded body proxy.

    prims: optional list of primitive names (see PRIMS) to restrict to, e.g.
    ['head'] or ['thigh_l']. Default: the whole body.
    """
    p = np.atleast_2d(np.asarray(points, float)).reshape(-1, 3)
    d = np.full(len(p), np.inf)
    sel = PRIMS if prims is None else prims
    if 'torso' in sel:
        d = np.minimum(d, _sd_torso(p))
    if 'head' in sel:
        d = np.minimum(d, _sd_ellipsoid(p, _HEAD_C, _HEAD_R))
    for n, a, b, ra, rb in CONES:
        if n in sel:
            d = np.minimum(d, _sd_round_cone(p, a, b, ra, rb))
    return d


def sdf_grad(points, prims=None, h=1e-4):
    p = np.atleast_2d(np.asarray(points, float)).reshape(-1, 3)
    g = np.zeros_like(p)
    for k in range(3):
        e = np.zeros(3)
        e[k] = h
        g[:, k] = (sdf(p + e, prims) - sdf(p - e, prims)) / (2 * h)
    return unit(g)


def conform(points, offset, prims=None, iters=10):
    """Move points along the proxy gradient until they sit `offset` metres
    outside the proxy (offset may be scalar or per-point). Shape preserved."""
    P = np.asarray(points, float)
    shp = P.shape
    p = P.reshape(-1, 3).copy()
    off = np.broadcast_to(np.asarray(offset, float), shp[:-1]).reshape(-1)
    for _ in range(iters):
        d = sdf(p, prims) - off
        if np.abs(d).max() < 1e-6:
            break
        p -= d[:, None] * sdf_grad(p, prims)
    return p.reshape(shp)


def limb_radius(prim, t):
    """Proxy radius of a cone primitive (e.g. 'thigh_l') at parameter t (0..1)."""
    for n, a, b, ra, rb in CONES:
        if n == prim:
            return ra + (rb - ra) * np.asarray(t, float)
    raise KeyError(prim)


def head_proxy():
    """(centre, radii) of the head proxy ellipsoid (arming cap included)."""
    return _HEAD_C.copy(), _HEAD_R.copy()


def torso_sections():
    """Array of (y, rx, rz, cz) rows describing the torso proxy loft."""
    return _TORSO.copy()


# =====================================================================
# Mesh
# =====================================================================
class Mesh:
    """Triangle mesh. g: per-face index into GROUPS. comp: per-face component id.
    uv: per-vertex (N,2). param: per-vertex (N,2) shell grid coords or NaN."""

    def __init__(self, v, f, g, uv=None, param=None, comp=None, vj=None, vw=None, warnings=None):
        self.v = np.asarray(v, float).reshape(-1, 3)
        self.f = np.asarray(f, np.int64).reshape(-1, 3)
        self.g = np.asarray(g, np.int64).reshape(-1)
        n = len(self.v)
        self.uv = np.zeros((n, 2)) if uv is None else np.asarray(uv, float)
        self.param = np.full((n, 2), np.nan) if param is None else np.asarray(param, float)
        self.comp = np.zeros(len(self.f), np.int64) if comp is None else np.asarray(comp, np.int64)
        self.vj = vj
        self.vw = vw
        self.warnings = list(warnings or [])

    @property
    def tris(self):
        return len(self.f)

    def copy(self):
        return Mesh(self.v.copy(), self.f.copy(), self.g.copy(), self.uv.copy(), self.param.copy(),
                    self.comp.copy(), None if self.vj is None else self.vj.copy(),
                    None if self.vw is None else self.vw.copy(), self.warnings)


def gid(name):
    return GROUPS.index(name)


def merge(*meshes):
    """Concatenate meshes; each input keeps its own component ids (offset)."""
    meshes = [m for m in meshes if m is not None and len(m.f)]
    vs, fs, gs, uvs, ps, cs, vjs, vws, warns = [], [], [], [], [], [], [], [], []
    vo = co = 0
    has_j = all(m.vj is not None for m in meshes)
    for m in meshes:
        vs.append(m.v)
        fs.append(m.f + vo)
        gs.append(m.g)
        uvs.append(m.uv)
        ps.append(m.param)
        cs.append(m.comp + co)
        if has_j:
            vjs.append(m.vj)
            vws.append(m.vw)
        warns += m.warnings
        vo += len(m.v)
        co += int(m.comp.max()) + 1 if len(m.comp) else 0
    return Mesh(np.concatenate(vs), np.concatenate(fs), np.concatenate(gs), np.concatenate(uvs),
                np.concatenate(ps), np.concatenate(cs),
                np.concatenate(vjs) if has_j else None, np.concatenate(vws) if has_j else None, warns)


def mirror_x(m):
    """Mirror across the YZ plane (knight's left <-> right); winding is flipped."""
    out = m.copy()
    out.v[:, 0] *= -1
    out.f = out.f[:, ::-1].copy()
    return out


def transform(m, M):
    out = m.copy()
    out.v = out.v @ M[:3, :3].T + M[:3, 3]
    if np.linalg.det(M[:3, :3]) < 0:
        out.f = out.f[:, ::-1].copy()
    return out


def _weld_ids(P, tol=1e-7):
    q = np.round(P / tol).astype(np.int64)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    return first, inv.reshape(-1)


def _cell_dist(active, wrap_u):
    """Distance in cells (4-neighbour) from each active cell to the region boundary."""
    cu, cv = active.shape
    big = 10 ** 6
    dist = np.where(active, big, 0)
    pad = np.pad(dist, 1, constant_values=0)
    if wrap_u:
        pad[0, 1:-1] = dist[-1]
        pad[-1, 1:-1] = dist[0]
    cur = np.where(active, big, 0)
    for k in range(1, max(cu, cv) + 2):
        pad = np.pad(cur, 1, constant_values=0)
        if wrap_u:
            pad[0, 1:-1] = cur[-1]
            pad[-1, 1:-1] = cur[0]
        nmin = np.minimum.reduce([pad[:-2, 1:-1], pad[2:, 1:-1], pad[1:-1, :-2], pad[1:-1, 2:]])
        new = np.where(active, np.minimum(cur, nmin + 1), 0)
        if np.array_equal(new, cur):
            break
        cur = new
    return cur


def shell(P, thickness=0.005, mask=None, wrap_u=False, side='inner', outward='auto', bead=0.0,
          trim_rows=1, cell_group=None, outer='glaze', inner='bisque', rim='trim', diag='short'):
    """Turn a surface grid into a closed, watertight solid with real wall thickness.

    P: (nu, nv, 3) surface points in world rest pose. u is the first axis.
    thickness: metres, scalar or (nu, nv) array.
    mask: (cu, cv) bool of active cells (cu = nu if wrap_u else nu-1, cv = nv-1).
          Masked-out cells become holes; their edges get rim walls (eye slits,
          arm holes, notches).
    wrap_u: the u direction closes on itself (a full ring). Do NOT duplicate the
          first column in that case.
    side: 'inner' -> P is the inner (body-side) surface, the wall grows outward.
          'outer' -> P is the outer surface, the wall grows inward. 'mid' -> both.
    outward: 'auto' (away from the body proxy), a 3-point (normals point away
          from it), or +1/-1 to force the grid's own u x v orientation.
    bead: extra outward thickness on boundary vertices (a rolled edge).
    trim_rows: outer cells within this many cells of an edge use the 'trim'
          group (brass edging). 0 disables.
    cell_group: optional (cu, cv) array of group names ('' = default) for the
          outer surface (decorative bands, ridges).
    Coincident grid points are welded, so poles and collapsed rows are fine.
    """
    P = np.asarray(P, float)
    nu, nv, _ = P.shape
    cu = nu if wrap_u else nu - 1
    cv = nv - 1
    active = np.ones((cu, cv), bool) if mask is None else np.asarray(mask, bool).copy()
    assert active.shape == (cu, cv), f'mask must be {(cu, cv)}, got {active.shape}'

    Pf = P.reshape(-1, 3)
    first, uid = _weld_ids(Pf)
    gidx = np.arange(nu * nv).reshape(nu, nv)
    ci, cj = np.nonzero(active)
    i1 = (ci + 1) % nu
    a = gidx[ci, cj]
    b = gidx[i1, cj]
    c = gidx[i1, cj + 1]
    d = gidx[ci, cj + 1]
    if diag == 'short':
        use_ac = np.linalg.norm(Pf[a] - Pf[c], axis=1) <= np.linalg.norm(Pf[b] - Pf[d], axis=1)
    else:
        use_ac = np.ones(len(a), bool)
    t1 = np.where(use_ac[:, None], np.stack([a, b, c], 1), np.stack([a, b, d], 1))
    t2 = np.where(use_ac[:, None], np.stack([a, c, d], 1), np.stack([b, c, d], 1))
    tris_g = np.concatenate([t1, t2])  # grid indices
    cell_of_tri = np.concatenate([np.arange(len(a)), np.arange(len(a))])
    tris = uid[tris_g]
    ok = (tris[:, 0] != tris[:, 1]) & (tris[:, 1] != tris[:, 2]) & (tris[:, 0] != tris[:, 2])
    tris, tris_g, cell_of_tri = tris[ok], tris_g[ok], cell_of_tri[ok]

    U = Pf[first]  # unique positions, indexed by uid
    nU = len(U)
    fn = np.cross(U[tris[:, 1]] - U[tris[:, 0]], U[tris[:, 2]] - U[tris[:, 0]])
    vn = np.zeros((nU, 3))
    for k in range(3):
        np.add.at(vn, tris[:, k], fn)
    used = np.unique(tris)
    # outward orientation
    if isinstance(outward, str) and outward == 'auto':
        s = np.sign(np.sum(np.einsum('ij,ij->i', vn[used], sdf_grad(U[used]))))
    elif np.ndim(outward) == 1 and len(outward) == 3:
        s = np.sign(np.sum(np.einsum('ij,ij->i', vn[used], U[used] - np.asarray(outward, float))))
    else:
        s = float(np.sign(outward))
    s = 1.0 if s == 0 else s
    if s < 0:
        tris = tris[:, ::-1].copy()
        vn = -vn
    vn = unit(vn)

    # compact
    remap = -np.ones(nU, np.int64)
    remap[used] = np.arange(len(used))
    tris = remap[tris]
    Pu = U[used]
    Nu = vn[used]
    n = len(Pu)

    # per-vertex thickness (max over welded duplicates)
    th = np.broadcast_to(np.asarray(thickness, float), (nu, nv)).reshape(-1)
    thv = np.zeros(nU)
    np.maximum.at(thv, uid, th)
    thv = thv[used]

    # boundary
    e = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]])
    key = e[:, 0] * (n + 1) + e[:, 1]
    rkey = e[:, 1] * (n + 1) + e[:, 0]
    bnd = ~np.isin(key, rkey)
    be = e[bnd]
    isb = np.zeros(n, bool)
    isb[be.ravel()] = True

    if side == 'inner':
        Pin, Pout = Pu, Pu + Nu * (thv + bead * isb)[:, None]
    elif side == 'outer':
        Pin, Pout = Pu - Nu * thv[:, None], Pu + Nu * (bead * isb)[:, None]
    else:
        Pin, Pout = Pu - Nu * (thv / 2)[:, None], Pu + Nu * (thv / 2 + bead * isb)[:, None]

    V = np.concatenate([Pout, Pin])
    F_out = tris
    F_in = tris[:, ::-1] + n
    a_, b_ = be[:, 0], be[:, 1]
    W1 = np.stack([b_, a_, a_ + n], 1)
    W2 = np.stack([b_, a_ + n, b_ + n], 1)
    F = np.concatenate([F_out, F_in, W1, W2])

    # groups
    dist = _cell_dist(active, wrap_u)
    cg = np.full((cu, cv), gid(outer))
    if trim_rows > 0:
        cg[(dist > 0) & (dist <= trim_rows)] = gid('trim')
    if cell_group is not None:
        cgn = np.asarray(cell_group, object)
        for name in set(cgn.ravel().tolist()):
            if name:
                cg[cgn == name] = gid(name)
    cells_i, cells_j = ci, cj
    g_out = cg[cells_i[cell_of_tri], cells_j[cell_of_tri]]
    G = np.concatenate([g_out, np.full(len(F_in), gid(inner)), np.full(len(W1) * 2, gid(rim))])

    # uv in units of 10 cm, by mean arc length; param in 0..1
    du = np.linalg.norm(np.diff(np.concatenate([P, P[:1]]) if wrap_u else P, axis=0), axis=2).mean(1)
    dv = np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0)
    su = np.concatenate([[0], np.cumsum(du)])[:nu] * 10
    sv = np.concatenate([[0], np.cumsum(dv)]) * 10
    gi, gj = np.divmod(np.arange(nu * nv), nv)
    uvg = np.stack([su[gi], sv[gj]], 1)
    prm = np.stack([gi / (nu if wrap_u else max(nu - 1, 1)), gj / max(nv - 1, 1)], 1)
    uvu = uvg[first][used]
    pru = prm[first][used]

    # fold check: inner face must face the opposite way to its outer face
    no = np.cross(Pout[tris[:, 1]] - Pout[tris[:, 0]], Pout[tris[:, 2]] - Pout[tris[:, 0]])
    ni = np.cross(Pin[tris[:, 1]] - Pin[tris[:, 0]], Pin[tris[:, 2]] - Pin[tris[:, 0]])
    folds = int(np.sum(np.einsum('ij,ij->i', no, ni) <= 0))
    warns = [f'shell: {folds} inner faces fold over (thickness > local curvature radius)'] if folds else []
    return Mesh(V, F, G, np.concatenate([uvu, uvu]), np.concatenate([pru, pru]), None, warnings=warns)


def loft(rings, group='trim', cap=True):
    """Closed tube through rings (n_rings, m, 3); ends capped with fans -> a solid.
    Rings must be ordered consistently (same winding)."""
    R = np.asarray(rings, float)
    nr, m, _ = R.shape
    V = R.reshape(-1, 3)
    F = []
    for i in range(nr - 1):
        for j in range(m):
            a, b = i * m + j, i * m + (j + 1) % m
            c, d = b + m, a + m
            F += [(a, b, c), (a, c, d)]
    if cap:
        c0 = len(V)
        c1 = c0 + 1
        V = np.concatenate([V, R[0].mean(0, keepdims=True), R[-1].mean(0, keepdims=True)])
        for j in range(m):
            F.append((c0, (j + 1) % m, j))
            F.append((c1, (nr - 1) * m + j, (nr - 1) * m + (j + 1) % m))
    F = np.array(F)
    mesh = Mesh(V, F, np.full(len(F), gid(group)))
    vol = _signed_volume(mesh.v, mesh.f)
    if vol < 0:
        mesh.f = mesh.f[:, ::-1].copy()
    return mesh


def rivet(p, n, r=0.0045, h=0.0025, segs=6, group='trim', sink=0.0015):
    """A small closed dome-head rivet at surface point p with outward normal n."""
    p = np.asarray(p, float)
    n = unit(n)
    t1 = unit(np.cross(n, [0, 1, 0] if abs(n[1]) < 0.9 else [1, 0, 0]))
    t2 = np.cross(n, t1)
    ang = np.linspace(0, 2 * np.pi, segs, endpoint=False)
    ring = np.cos(ang)[:, None] * t1 + np.sin(ang)[:, None] * t2
    base = p - n * sink + r * ring
    mid = p + n * h * 0.55 + 0.72 * r * ring
    V = np.concatenate([base, mid, [p - n * sink, p + n * h]])
    cb, ct = 2 * segs, 2 * segs + 1
    F = []
    for j in range(segs):
        k = (j + 1) % segs
        F += [(j, k, segs + k), (j, segs + k, segs + j), (cb, k, j), (ct, segs + j, segs + k)]
    mesh = Mesh(V, np.array(F), np.full(len(F), gid(group)))
    if _signed_volume(mesh.v, mesh.f) < 0:
        mesh.f = mesh.f[:, ::-1].copy()
    return mesh


# =====================================================================
# Validation & physics
# =====================================================================
def _signed_volume(v, f):
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    return float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6.0)


def components(mesh):
    """Connected components by shared vertices -> per-face label array."""
    n = len(mesh.v)
    parent = np.arange(n)

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for a, b, c in mesh.f:
        ra, rb, rc = find(a), find(b), find(c)
        parent[rb] = ra
        parent[find(rc)] = ra
    roots = np.array([find(x) for x in range(n)])
    _, lab = np.unique(roots[mesh.f[:, 0]], return_inverse=True)
    return lab


def topology(mesh):
    f = mesh.f
    n = len(mesh.v)
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    key = e[:, 0] * (n + 1) + e[:, 1]
    uk, cnt = np.unique(key, return_counts=True)
    dup_directed = int(np.sum(cnt > 1))
    rkey = e[:, 1] * (n + 1) + e[:, 0]
    open_edges = int(np.sum(~np.isin(key, rkey)))
    und = np.sort(e, 1)
    _, ucnt = np.unique(und[:, 0] * (n + 1) + und[:, 1], return_counts=True)
    nonmanifold = int(np.sum(ucnt > 2))
    ar = np.linalg.norm(np.cross(mesh.v[f[:, 1]] - mesh.v[f[:, 0]], mesh.v[f[:, 2]] - mesh.v[f[:, 0]]), axis=1) / 2
    return dict(open_edges=open_edges, inconsistent_edges=dup_directed, nonmanifold_edges=nonmanifold,
                degenerate_faces=int(np.sum(ar < 1e-10)))


def mass_props(mesh):
    """Mass (kg), centre of mass, inertia tensor about the COM, per-component volumes.
    Each component's density is that of the group covering most of its area."""
    lab = components(mesh)
    v = mesh.v
    m_tot = 0.0
    mc = np.zeros(3)
    Cm = np.zeros((3, 3))
    C0 = np.array([[2, 1, 1], [1, 2, 1], [1, 1, 2]]) / 120.0
    comp_info = []
    for k in range(lab.max() + 1):
        f = mesh.f[lab == k]
        a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
        det = np.einsum('ij,ij->i', a, np.cross(b, c))
        vol = det.sum() / 6.0
        area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
        gcount = np.bincount(mesh.g[lab == k], weights=area, minlength=len(GROUPS))
        grp = GROUPS[int(np.argmax(gcount))]
        if grp == 'glaze' or grp == 'bisque':
            grp_d = 'glaze'
        else:
            grp_d = grp
        rho = DENSITY[grp_d]
        com_k = ((a + b + c) * det[:, None]).sum(0) / 24.0 / vol if abs(vol) > 1e-15 else a.mean(0)
        A = np.stack([a, b, c], axis=2)
        Ck = np.einsum('f,fij,jk,flk->il', det, A, C0, A)
        m_k = rho * vol
        m_tot += m_k
        mc += m_k * com_k
        Cm += rho * Ck
        comp_info.append(dict(volume_cm3=round(vol * 1e6, 3), material=grp, mass_kg=round(m_k, 4)))
    com = mc / m_tot if m_tot else np.zeros(3)
    Cc = Cm - m_tot * np.outer(com, com)
    I = np.trace(Cc) * np.eye(3) - Cc
    return m_tot, com, I, comp_info


def check_mesh(mesh, budget=None, min_clear=0.0025):
    """Watertight / volume / clearance report for a world-space part mesh."""
    rep = topology(mesh)
    lab = components(mesh)
    vols = []
    for k in range(lab.max() + 1):
        vols.append(_signed_volume(mesh.v, mesh.f[lab == k]))
    rep['components'] = int(lab.max() + 1)
    rep['negative_volume_components'] = int(sum(1 for x in vols if x <= 0))
    rep['watertight'] = rep['open_edges'] == 0 and rep['nonmanifold_edges'] == 0
    rep['consistent_winding'] = rep['inconsistent_edges'] == 0
    rep['is_volume'] = rep['watertight'] and rep['consistent_winding'] and rep['negative_volume_components'] == 0
    rep['tris'] = int(len(mesh.f))
    rep['verts'] = int(len(mesh.v))
    if budget:
        rep['budget'] = budget
        rep['within_budget'] = rep['tris'] <= budget
    cen = mesh.v[mesh.f].mean(1)
    d = np.concatenate([sdf(mesh.v), sdf(cen)])
    rep['min_clearance_mm'] = round(float(d.min()) * 1000, 2)
    rep['clearance_violations'] = int(np.sum(d < min_clear))
    rep['warnings'] = mesh.warnings
    return rep


def _fps(points, k):
    p = np.asarray(points, float)
    if len(p) <= k:
        return p
    idx = [int(np.argmax(np.linalg.norm(p - p.mean(0), axis=1)))]
    d = np.linalg.norm(p - p[idx[0]], axis=1)
    for _ in range(k - 1):
        i = int(np.argmax(d))
        idx.append(i)
        d = np.minimum(d, np.linalg.norm(p - p[i], axis=1))
    return p[idx]


def convex_hull(points, max_pts=32):
    """Closed convex Mesh (outward winding) around up to max_pts sampled points."""
    from scipy.spatial import ConvexHull
    p = _fps(points, max_pts)
    h = ConvexHull(p)
    used = np.unique(h.simplices)
    remap = -np.ones(len(p), np.int64)
    remap[used] = np.arange(len(used))
    V = p[used]
    F = remap[h.simplices]
    c = V.mean(0)
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    flip = np.einsum('ij,ij->i', n, V[F[:, 0]] - c) < 0
    F[flip] = F[flip][:, ::-1]
    return Mesh(V, F, np.zeros(len(F), np.int64))


def auto_colliders(mesh, nseg=3, max_hulls=10, min_volume_cm3=1.5, axis=0):
    """Compound convex colliders: each shell component is cut into `nseg` bands
    along its grid u (axis=0) or v (axis=1) parameter and each band is hulled."""
    lab = components(mesh)
    out = []
    order = []
    for k in range(lab.max() + 1):
        fk = mesh.f[lab == k]
        vol = abs(_signed_volume(mesh.v, fk))
        order.append((vol, k))
    order.sort(reverse=True)
    for vol, k in order:
        if vol * 1e6 < min_volume_cm3 or len(out) >= max_hulls:
            continue
        vid = np.unique(mesh.f[lab == k])
        prm = mesh.param[vid, axis]
        pts = mesh.v[vid]
        if np.all(np.isnan(prm)):
            out.append(pts)
            continue
        lo, hi = np.nanmin(prm), np.nanmax(prm)
        edges = np.linspace(lo, hi, nseg + 1)
        for s in range(nseg):
            pad = (hi - lo) * 0.02
            sel = (prm >= edges[s] - pad) & (prm <= edges[s + 1] + pad)
            if np.sum(sel) >= 8 and len(out) < max_hulls:
                out.append(pts[sel])
    return out


# =====================================================================
# Parts
# =====================================================================
class Part:
    """One armour piece, authored in world rest-pose space (left side or centre).

    name: e.g. 'vambrace'. side: 'l' or None (centre piece).
    parent: body bone the armour bone hangs from (e.g. 'lowerarm_l').
    pivot: world position of the armour bone (usually a joint centre).
    orient: body bone whose rest frame the armour bone copies (default: parent).
    mesh: Mesh in world space. colliders: 'auto' or list of point arrays (world).
    sockets: {name: (pos, dir)} world space attachment points.
    constraint: e.g. {'type': 'copy_rotation', 'source': 'calf_l', 'factor': 0.5}.
    mirror: produce a right-side twin. hit_zone: gameplay hit location label.
    """

    def __init__(self, name, mesh, parent, pivot, side=None, orient=None, colliders='auto',
                 collider_nseg=3, collider_axis=0, sockets=None, constraint=None, mirror=None,
                 hit_zone=None, budget=None, notes=''):
        self.name, self.mesh, self.parent = name, mesh, parent
        self.pivot = np.asarray(pivot, float)
        self.side = side
        self.orient = orient or parent
        self.colliders = colliders
        self.collider_nseg = collider_nseg
        self.collider_axis = collider_axis
        self.sockets = sockets or {}
        self.constraint = constraint
        self.mirror = (side == 'l') if mirror is None else mirror
        self.hit_zone = hit_zone or name
        self.budget = budget
        self.notes = notes

    @property
    def full_name(self):
        return f'{self.name}_{self.side}' if self.side else self.name

    @property
    def bone_name(self):
        return 'armor_' + self.full_name

    def frame(self):
        """4x4 world matrix of the armour bone (rest)."""
        m = np.eye(4)
        m[:3, :3] = SKEL[self.orient].R
        m[:3, 3] = self.pivot
        return m

    def collider_points(self):
        if isinstance(self.colliders, str):
            return auto_colliders(self.mesh, self.collider_nseg, axis=self.collider_axis)
        return [np.asarray(c, float) for c in self.colliders]

    def mirrored(self):
        p = Part(self.name, mirror_x(self.mesh), _mirror_name(self.parent), self.pivot * [-1, 1, 1],
                 side='r', orient=_mirror_name(self.orient),
                 colliders=self.colliders if isinstance(self.colliders, str)
                 else [np.asarray(c) * [-1, 1, 1] for c in self.colliders],
                 collider_nseg=self.collider_nseg, collider_axis=self.collider_axis,
                 sockets={k: (np.asarray(v[0]) * [-1, 1, 1], np.asarray(v[1]) * [-1, 1, 1])
                          for k, v in self.sockets.items()},
                 constraint=None if not self.constraint else
                 {**self.constraint, 'source': _mirror_name(self.constraint.get('source'))},
                 mirror=False, hit_zone=self.hit_zone, budget=self.budget, notes=self.notes)
        return p


def sides(part):
    return [part, part.mirrored()] if part.mirror else [part]


def part_physics(part):
    """Physics block (in the armour bone's local frame) for a part."""
    Minv = np.linalg.inv(part.frame())
    mass, com, I, comps = mass_props(part.mesh)
    R = Minv[:3, :3]
    com_l = R @ com + Minv[:3, 3]
    I_l = R @ I @ R.T
    hulls = [convex_hull(c) for c in part.collider_points()]
    gcount = np.bincount(part.mesh.g, minlength=len(GROUPS))
    dom = GROUPS[int(np.argmax(gcount))]
    pm = 'ceramic' if dom in ('glaze', 'trim', 'bisque') else dom if dom in PHYS_MAT else 'ceramic'
    fr, rs = PHYS_MAT[pm]
    return dict(mass_kg=round(mass, 4), center_of_mass=[round(x, 5) for x in com_l],
                inertia_kgm2=[[round(x, 7) for x in row] for row in I_l],
                material=pm, friction=fr, restitution=rs,
                shape='compound_convex', collider_count=len(hulls),
                body='kinematic_while_worn_dynamic_when_detached', joint_to_bone='fixed',
                breakable=pm == 'ceramic', components=comps), hulls


# =====================================================================
# Underlayer mannequin (padded body), rigid per bone except the torso
# =====================================================================
_PRIM_BONE = {'neck': 'neck', 'shoulder': 'upperarm', 'upperarm': 'upperarm', 'elbow': 'lowerarm',
              'lowerarm': 'lowerarm', 'hand': 'hand', 'thigh': 'thigh', 'knee': 'calf', 'calf': 'calf',
              'shin': 'calf', 'foot': 'foot', 'heel': 'foot'}


def _round_cone_mesh(a, b, ra, rb, seg=12, rings=6):
    a, b = np.asarray(a, float), np.asarray(b, float)
    L = np.linalg.norm(b - a)
    if L < 1e-9:
        ax = np.array([0, 1.0, 0])
    else:
        ax = (b - a) / L
    t1 = unit(np.cross(ax, [0, 0, 1] if abs(ax[2]) < 0.9 else [1, 0, 0]))
    t2 = np.cross(ax, t1)
    ang = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    rings_pts = []
    # bottom hemisphere around a, cylinder, top hemisphere around b
    for k in range(rings, 0, -1):
        ph = -np.pi / 2 * k / rings
        rings_pts.append(a + ra * np.sin(ph) * ax + ra * np.cos(ph) * (np.cos(ang)[:, None] * t1 + np.sin(ang)[:, None] * t2))
    for k in range(0, rings + 1):
        ph = np.pi / 2 * k / rings
        rings_pts.append(b + rb * np.sin(ph) * ax + rb * np.cos(ph) * (np.cos(ang)[:, None] * t1 + np.sin(ang)[:, None] * t2))
    R = np.array(rings_pts)
    m = loft(R[1:-1], group='gambeson', cap=True)
    return m


def underlayer():
    """Low-poly padded-body mannequin, headless, skinned (vj/vw set)."""
    parts = []
    bidx = {n: i for i, n in enumerate(BONE_ORDER)}
    # torso loft
    T = _TORSO
    ys = np.linspace(T[0, 0], T[-1, 0], 14)
    seg = 20
    ang = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    rings = []
    for y in ys:
        rx, rz, cz = (np.interp(y, T[:, 0], T[:, k]) for k in (1, 2, 3))
        rings.append(np.stack([rx * np.sin(ang), np.full(seg, y), cz + rz * np.cos(ang)], 1))
    tm = loft(np.array(rings), group='gambeson', cap=True)
    yb = [SKEL['spine_01'].head[1], SKEL['spine_02'].head[1]]
    vj = np.zeros((len(tm.v), 4), np.int64)
    vw = np.zeros((len(tm.v), 4))
    for i, p in enumerate(tm.v):
        y = p[1]
        bl = 0.03
        if y < yb[0] - bl:
            vj[i, 0], vw[i, 0] = bidx['pelvis'], 1
        elif y < yb[0] + bl:
            w = (y - (yb[0] - bl)) / (2 * bl)
            vj[i, :2] = [bidx['pelvis'], bidx['spine_01']]
            vw[i, :2] = [1 - w, w]
        elif y < yb[1] - bl:
            vj[i, 0], vw[i, 0] = bidx['spine_01'], 1
        elif y < yb[1] + bl:
            w = (y - (yb[1] - bl)) / (2 * bl)
            vj[i, :2] = [bidx['spine_01'], bidx['spine_02']]
            vw[i, :2] = [1 - w, w]
        else:
            vj[i, 0], vw[i, 0] = bidx['spine_02'], 1
    tm.vj, tm.vw = vj, vw
    parts.append(tm)
    for n, a, b, ra, rb in CONES:
        base, _, side = n.partition('_')
        bname = 'neck' if n == 'neck' else _PRIM_BONE[base] + '_' + side
        m = _round_cone_mesh(a, b, ra * 0.995, rb * 0.995, seg=10 if base in ('hand', 'foot', 'heel') else 12,
                             rings=3)
        if base in ('hand', 'foot', 'heel', 'shin', 'calf'):
            m.g[:] = gid('leather')
        m.vj = np.zeros((len(m.v), 4), np.int64)
        m.vj[:, 0] = bidx[bname]
        m.vw = np.zeros((len(m.v), 4))
        m.vw[:, 0] = 1
        parts.append(m)
    return merge(*parts)


# =====================================================================
# glTF 2.0 binary writer
# =====================================================================
MATERIALS = {  # name: (hex sRGB, metallic, roughness)
    'glaze': ('e6dcc6', 0.0, 0.32), 'trim': ('d1a447', 0.75, 0.32), 'bisque': ('c4b292', 0.0, 0.9),
    'padding': ('a38a5a', 0.0, 0.95), 'leather': ('5b3a24', 0.0, 0.62), 'iron': ('4a4a50', 0.8, 0.45),
    'gambeson': ('8a7652', 0.0, 0.95), 'collider': ('22cc66', 0.0, 1.0),
    'blade': ('e9e6df', 0.0, 0.22), 'edge': ('f7f5f0', 0.0, 0.12), 'rune': ('b9a46a', 0.3, 0.4)}


def _lin(hx):
    c = np.array([int(hx[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def _quat(R):
    m = R
    tr = m[0, 0] + m[1, 1] + m[2, 2]
    if tr > 0:
        s = math.sqrt(tr + 1.0) * 2
        w, x, y, z = 0.25 * s, (m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s
    elif m[0, 0] > m[1, 1] and m[0, 0] > m[2, 2]:
        s = math.sqrt(1.0 + m[0, 0] - m[1, 1] - m[2, 2]) * 2
        w, x, y, z = (m[2, 1] - m[1, 2]) / s, 0.25 * s, (m[0, 1] + m[1, 0]) / s, (m[0, 2] + m[2, 0]) / s
    elif m[1, 1] > m[2, 2]:
        s = math.sqrt(1.0 + m[1, 1] - m[0, 0] - m[2, 2]) * 2
        w, x, y, z = (m[0, 2] - m[2, 0]) / s, (m[0, 1] + m[1, 0]) / s, 0.25 * s, (m[1, 2] + m[2, 1]) / s
    else:
        s = math.sqrt(1.0 + m[2, 2] - m[0, 0] - m[1, 1]) * 2
        w, x, y, z = (m[1, 0] - m[0, 1]) / s, (m[0, 2] + m[2, 0]) / s, (m[1, 2] + m[2, 1]) / s, 0.25 * s
    q = np.array([x, y, z, w])
    return (q / np.linalg.norm(q)).tolist()


def split_normals(mesh, crease_deg=38.0):
    """Per-corner normals smoothed across faces within crease_deg; vertices are
    split where normals or groups differ. Returns (orig_vertex_idx, normals, faces, groups)."""
    v, f = mesh.v, mesh.f
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    fu = unit(fn)
    cv = f.reshape(-1)
    cf = np.repeat(np.arange(len(f)), 3)
    order = np.argsort(cv, kind='stable')
    sv = cv[order]
    starts = np.searchsorted(sv, np.arange(len(v)))
    ends = np.searchsorted(sv, np.arange(len(v)), side='right')
    cnt = (ends - starts)[cv]
    # pairs: each corner with every corner sharing its vertex
    rep = np.repeat(np.arange(len(cv)), cnt)
    offs = np.arange(len(rep)) - np.repeat(np.cumsum(cnt) - cnt, cnt)
    other_face = cf[order[starts[cv[rep]] + offs]]
    cosc = math.cos(math.radians(crease_deg))
    ok = np.einsum('ij,ij->i', fu[cf[rep]], fu[other_face]) >= cosc
    acc = np.zeros((len(cv), 3))
    np.add.at(acc, rep[ok], fn[other_face[ok]])
    cn = unit(acc)
    cg = mesh.g[cf]
    q = np.round(cn * 2000).astype(np.int64)
    keys = np.concatenate([cv[:, None], q, cg[:, None]], 1)
    uk, first, inv = np.unique(keys, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    return cv[first], cn[first], inv.reshape(-1, 3), mesh.g


class GLB:
    def __init__(self):
        self.j = {'asset': {'version': '2.0', 'generator': 'armorkit'}, 'scene': 0,
                  'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'materials': [],
                  'accessors': [], 'bufferViews': [], 'buffers': []}
        self.bin = bytearray()
        self._mat = {}

    def _view(self, data, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        off = len(self.bin)
        self.bin += data
        bv = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target:
            bv['target'] = target
        self.j['bufferViews'].append(bv)
        return len(self.j['bufferViews']) - 1

    def accessor(self, arr, ctype, typ, target=None, minmax=False):
        dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[ctype]
        a = np.ascontiguousarray(arr, dtype=dt)
        bv = self._view(a.tobytes(), target)
        acc = {'bufferView': bv, 'componentType': ctype, 'count': int(a.shape[0]), 'type': typ}
        if minmax:
            acc['min'] = a.min(0).astype(float).tolist()
            acc['max'] = a.max(0).astype(float).tolist()
        self.j['accessors'].append(acc)
        return len(self.j['accessors']) - 1

    def material(self, name):
        if name not in self._mat:
            hx, met, rough = MATERIALS[name]
            c = _lin(hx).tolist() + [1.0]
            self.j['materials'].append({'name': name, 'pbrMetallicRoughness': {
                'baseColorFactor': c, 'metallicFactor': met, 'roughnessFactor': rough},
                'doubleSided': False})
            self._mat[name] = len(self.j['materials']) - 1
        return self._mat[name]

    def mesh(self, name, mesh, joint=None, crease=38.0, material=None):
        """Add a Mesh. joint: int -> every vertex weighted 1.0 to that joint;
        'mesh' -> use mesh.vj/vw; None -> unskinned."""
        vid, nrm, faces, fg = split_normals(mesh, crease)
        pos = mesh.v[vid]
        uv = mesh.uv[vid]
        prims = []
        for g in np.unique(fg):
            sel = fg == g
            fsub = faces[sel]
            used = np.unique(fsub)
            remap = -np.ones(len(vid), np.int64)
            remap[used] = np.arange(len(used))
            attrs = {'POSITION': self.accessor(pos[used], 5126, 'VEC3', 34962, True),
                     'NORMAL': self.accessor(nrm[used], 5126, 'VEC3', 34962),
                     'TEXCOORD_0': self.accessor(uv[used], 5126, 'VEC2', 34962)}
            if joint is not None:
                if isinstance(joint, str):
                    jj = mesh.vj[vid[used]]
                    ww = mesh.vw[vid[used]]
                else:
                    jj = np.zeros((len(used), 4), np.int64)
                    jj[:, 0] = joint
                    ww = np.zeros((len(used), 4))
                    ww[:, 0] = 1
                ww = ww / ww.sum(1, keepdims=True)
                attrs['JOINTS_0'] = self.accessor(jj, 5121 if jj.max() < 256 else 5123, 'VEC4', 34962)
                attrs['WEIGHTS_0'] = self.accessor(ww, 5126, 'VEC4', 34962)
            idx = remap[fsub].reshape(-1)
            ct = 5123 if len(used) < 65536 else 5125
            prims.append({'attributes': attrs, 'indices': self.accessor(idx, ct, 'SCALAR', 34963),
                          'material': self.material(material or GROUPS[g])})
        self.j['meshes'].append({'name': name, 'primitives': prims})
        return len(self.j['meshes']) - 1

    def node(self, name, parent=None, **kw):
        nd = {'name': name}
        nd.update({k: v for k, v in kw.items() if v is not None})
        self.j['nodes'].append(nd)
        i = len(self.j['nodes']) - 1
        if parent is None:
            self.j['scenes'][0]['nodes'].append(i)
        else:
            self.j['nodes'][parent].setdefault('children', []).append(i)
        return i

    def save(self, path):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.j['buffers'] = [{'byteLength': len(self.bin)}]
        js = json.dumps(self.j, separators=(',', ':')).encode()
        while len(js) % 4:
            js += b' '
        total = 12 + 8 + len(js) + 8 + len(self.bin)
        with open(path, 'wb') as fh:
            fh.write(struct.pack('<III', 0x46546C67, 2, total))
            fh.write(struct.pack('<II', len(js), 0x4E4F534A))
            fh.write(js)
            fh.write(struct.pack('<II', len(self.bin), 0x004E4942))
            fh.write(self.bin)


def _trs(M):
    t = M[:3, 3].tolist()
    q = _quat(M[:3, :3])
    return t, q


def part_extras(part, phys):
    Minv = np.linalg.inv(part.frame())
    sockets = {}
    for k, (p, d) in part.sockets.items():
        sockets[k] = {'position': (Minv[:3, :3] @ np.asarray(p) + Minv[:3, 3]).round(5).tolist(),
                      'direction': unit(Minv[:3, :3] @ np.asarray(d)).round(5).tolist()}
    return {'armor_part': part.full_name, 'armor_bone': part.bone_name, 'parent_bone': part.parent,
            'orient_bone': part.orient, 'pivot_world_rest': part.pivot.round(5).tolist(),
            'mirror_of': (part.name + '_l') if part.side == 'r' else ((part.name + '_r') if part.mirror else None),
            'hit_zone': part.hit_zone, 'constraint': part.constraint, 'physics': phys,
            'sockets': sockets, 'tris': int(len(part.mesh.f)), 'notes': part.notes}


def export_part_glb(part, path):
    """Static GLB for one part: mesh in the armour bone's local frame (pivot at
    origin), UCX_ convex colliders and SOCKET_ empties as children."""
    phys, hulls = part_physics(part)
    Minv = np.linalg.inv(part.frame())
    g = GLB()
    mi = g.mesh(part.full_name, transform(part.mesh, Minv))
    root = g.node(part.full_name, mesh=mi, extras=part_extras(part, phys))
    for i, h in enumerate(hulls):
        hm = g.mesh(f'UCX_{part.full_name}_{i:02d}', transform(h, Minv), crease=0, material='collider')
        g.node(f'UCX_{part.full_name}_{i:02d}', parent=root, mesh=hm, extras={'collider': True, 'shape': 'convex'})
    for k, (p, d) in part.sockets.items():
        e = part_extras(part, phys)['sockets'][k]
        y = np.array(e['direction'])
        z = unit(np.cross([1, 0, 0] if abs(y[0]) < 0.9 else [0, 0, 1], y))
        x = np.cross(y, z)
        g.node(f'SOCKET_{k}', parent=root, translation=e['position'],
               rotation=_quat(np.stack([x, y, z], 1)), extras={'socket': k})
    g.save(path)
    return phys


def export_rig_glb(parts, path, with_underlayer=True, scene_extras=None):
    """The assembled knight: full skeleton + armour helper bones, every armour
    part as a skinned mesh (weight 1.0 to its armour bone), convex colliders
    and sockets parented under the armour bones, optional underlayer."""
    g = GLB()
    names = list(BONE_ORDER)
    mats = {n: SKEL[n].matrix() for n in names}
    parent = {n: SKEL[n].parent for n in names}
    for p in parts:
        names.append(p.bone_name)
        mats[p.bone_name] = p.frame()
        parent[p.bone_name] = p.parent
    node_of = {}
    for n in names:
        M = mats[n]
        if parent[n] is not None:
            M = np.linalg.inv(mats[parent[n]]) @ M
        t, q = _trs(M)
        node_of[n] = g.node(n, parent=node_of.get(parent[n]), translation=t, rotation=q,
                            extras={'bone': True, 'armor_helper': n.startswith('armor_')})
    joints = [node_of[n] for n in names]
    ibm = np.stack([np.linalg.inv(mats[n]).T.reshape(-1) for n in names])  # column-major
    ibm_acc = g.accessor(ibm, 5126, 'MAT4')
    g.j['skins'] = [{'name': 'knight', 'joints': joints, 'inverseBindMatrices': ibm_acc,
                     'skeleton': node_of['root']}]
    jidx = {n: i for i, n in enumerate(names)}
    manifest = []
    for p in parts:
        phys, hulls = part_physics(p)
        mi = g.mesh(p.full_name, p.mesh, joint=jidx[p.bone_name])
        ex = part_extras(p, phys)
        g.node(p.full_name, mesh=mi, skin=0, extras=ex)
        Minv = np.linalg.inv(p.frame())
        for i, h in enumerate(hulls):
            hm = g.mesh(f'UCX_{p.full_name}_{i:02d}', transform(h, Minv), crease=0, material='collider')
            g.node(f'UCX_{p.full_name}_{i:02d}', parent=node_of[p.bone_name], mesh=hm,
                   extras={'collider': True, 'shape': 'convex', 'part': p.full_name})
        for k, e in ex['sockets'].items():
            y = np.array(e['direction'])
            z = unit(np.cross([1, 0, 0] if abs(y[0]) < 0.9 else [0, 0, 1], y))
            x = np.cross(y, z)
            g.node(f'SOCKET_{p.full_name}_{k}', parent=node_of[p.bone_name], translation=e['position'],
                   rotation=_quat(np.stack([x, y, z], 1)), extras={'socket': k, 'part': p.full_name})
        manifest.append(ex)
    if with_underlayer:
        u = underlayer()
        mi = g.mesh('underlayer', u, joint='mesh', crease=50)
        g.node('underlayer', mesh=mi, skin=0, extras={'underlayer': True})
    g.j['scenes'][0]['extras'] = scene_extras or {}
    g.save(path)
    return manifest


def export_preview_glb(parts, path, focus=None, section=None, label=''):
    """World-space static preview: the part(s) plus the unskinned underlayer."""
    g = GLB()
    for p in parts:
        mi = g.mesh(p.full_name, p.mesh)
        g.node('P_' + p.full_name, mesh=mi, extras={'kind': 'part', 'side': p.side or 'c'})
    u = underlayer()
    mi = g.mesh('underlayer', u, crease=50)
    g.node('underlayer', mesh=mi, extras={'kind': 'underlayer'})
    g.j['scenes'][0]['extras'] = {'focus': focus, 'section': section, 'label': label}
    g.save(path)


# =====================================================================
# Placement contract (all parts are built in parallel; these rules keep the
# layers from colliding when assembled). Offsets are from the body proxy.
# =====================================================================
def _sh_dist(p):
    a = SKEL['upperarm_l'].head
    b = SKEL['upperarm_r'].head
    return np.minimum(np.linalg.norm(p - a, axis=1), np.linalg.norm(p - b, axis=1))


RULES_TEXT = {
    'helmet': ['clearance >= 3 mm from the head proxy and everything else',
               'lowest vertex y >= 1.290 m (clears the breastplate collar)',
               'vertices below y 1.36 m stay >= 12 mm from the neck proxy (room to turn the head)',
               'below y 1.36 m, horizontal radius from (x=0, z=0.004) <= 105 mm (pauldron room)',
               'tris <= 4000'],
    'breastplate': ['clearance >= 3 mm',
                    'within 85 mm of either shoulder-joint centre: outer offset <= 17 mm (pauldron goes over)',
                    'highest vertex y <= 1.272 m',
                    'ceramic (glaze/trim/bisque) covers the front only: |theta| <= 100 deg, theta = atan2(x, z)',
                    'leather straps / iron buckles may reach |theta| <= 115 deg', 'tris <= 3000'],
    'backplate': ['clearance >= 3 mm',
                  'within 85 mm of either shoulder-joint centre: outer offset <= 17 mm',
                  'highest vertex y <= 1.290 m',
                  'ceramic covers the back only: |theta| >= 100 deg', 'straps/buckles may reach |theta| >= 85 deg',
                  'tris <= 2000'],
    'pauldron': ['offset >= 20 mm from the proxy everywhere (it is the outer layer)',
                 'upper-arm t <= 0.45 for every vertex',
                 'above y 1.26 m every vertex has |x| >= 110 mm (helmet room)',
                 'where it lies over the torso (torso offset < 45 mm) it stays within 85 mm of the shoulder joint',
                 'tris <= 2500 per side'],
    'rerebrace': ['clearance >= 3 mm', 'upper-arm t within [0.18, 0.90]',
                  'outer offset <= 16 mm where upper-arm t < 0.5 (pauldron goes over)',
                  'tris <= 1200 per side'],
    'vambrace': ['clearance >= 3 mm', 'forearm t within [0.06, 0.95]', 'tris <= 1200 per side'],
    'cuisse': ['clearance >= 3 mm', 'thigh t within [0.03, 0.82]',
               'outer offset <= 21 mm where thigh t > 0.68 (poleyn goes over)', 'tris <= 2000 per side'],
    'poleyn': ['clearance >= 3 mm', 'thigh t >= 0.70 for every vertex', 'calf t <= 0.30 for every vertex',
               'offset >= 23 mm from the thigh proxy for vertices with thigh t < 0.84 (over the cuisse)',
               'tris <= 1500 per side'],
}
BUDGET = {'helmet': 4000, 'breastplate': 3000, 'backplate': 2000, 'pauldron': 2500, 'rerebrace': 1200,
          'vambrace': 1200, 'cuisse': 2000, 'poleyn': 1500}


def check_rules(part):
    """Return a list of (rule, ok, detail) for a LEFT/centre part in world space."""
    m = part.mesh
    v = m.v
    cen = v[m.f].mean(1)
    pts = np.concatenate([v, cen])
    d_all = sdf(pts)
    out = []

    def rule(text, ok, detail=''):
        out.append((text, bool(ok), detail))

    n = part.name
    if n != 'pauldron':
        rule('clearance >= 3 mm (2.5 mm tolerance)', d_all.min() >= 0.0025, f'min {d_all.min() * 1000:.1f} mm')
    if n == 'helmet':
        rule('lowest y >= 1.290', v[:, 1].min() >= 1.290 - 1e-4, f'min y {v[:, 1].min():.4f}')
        low = pts[pts[:, 1] < 1.36]
        if len(low):
            dn = sdf(low, ['neck'])
            rule('neck clearance >= 12 mm below y 1.36', dn.min() >= 0.012 - 1e-4, f'min {dn.min() * 1000:.1f} mm')
    if n == 'helmet':
        low = v[v[:, 1] < 1.36]
        if len(low):
            hr = np.hypot(low[:, 0], low[:, 2] - 0.004)
            rule('horizontal radius <= 105 mm below y 1.36 (pauldron room)', hr.max() <= 0.105 + 1e-4,
                 f'max {hr.max() * 1000:.1f} mm')
    if n in ('breastplate', 'backplate'):
        near = _sh_dist(v) < 0.085
        dv = sdf(v)
        mx = dv[near].max() if near.any() else 0
        rule('outer offset <= 17 mm near shoulder joints', mx <= 0.017 + 1e-4, f'max {mx * 1000:.1f} mm')
        top = 1.272 if n == 'breastplate' else 1.290
        rule(f'highest y <= {top}', v[:, 1].max() <= top + 1e-4, f'max y {v[:, 1].max():.4f}')
        cer = np.isin(m.g, [gid('glaze'), gid('trim'), gid('bisque')])
        vc = v[np.unique(m.f[cer])]
        th = np.degrees(np.arctan2(vc[:, 0], vc[:, 2]))
        if n == 'breastplate':
            rule('ceramic front only |theta| <= 100', np.abs(th).max() <= 100.5, f'max {np.abs(th).max():.1f}')
        else:
            rule('ceramic back only |theta| >= 100', np.abs(th).min() >= 99.5, f'min {np.abs(th).min():.1f}')
        tha = np.degrees(np.arctan2(v[:, 0], v[:, 2]))
        if n == 'breastplate':
            rule('straps/buckles |theta| <= 115', np.abs(tha).max() <= 115.5, f'max {np.abs(tha).max():.1f}')
        else:
            rule('straps/buckles |theta| >= 85', np.abs(tha).min() >= 84.5, f'min {np.abs(tha).min():.1f}')
    if n == 'pauldron':
        rule('offset >= 20 mm everywhere', d_all.min() >= 0.0195, f'min {d_all.min() * 1000:.1f} mm')
        t = SKEL['upperarm_l'].t_of(v)
        rule('upper-arm t <= 0.45', t.max() <= 0.45 + 1e-3, f'max t {t.max():.3f}')
        hi = v[v[:, 1] > 1.26]
        if len(hi):
            rule('|x| >= 110 mm above y 1.26 (helmet room)', np.abs(hi[:, 0]).min() >= 0.11 - 1e-4,
                 f'min |x| {np.abs(hi[:, 0]).min() * 1000:.1f} mm')
        over = sdf(v, ['torso']) < 0.045
        if over.any():
            dj = _sh_dist(v[over]).max()
            rule('over the torso only within 85 mm of the shoulder joint', dj <= 0.085 + 1e-4,
                 f'max {dj * 1000:.1f} mm')
    if n == 'rerebrace':
        t = SKEL['upperarm_l'].t_of(v)
        rule('upper-arm t in [0.18, 0.90]', t.min() >= 0.18 - 1e-3 and t.max() <= 0.90 + 1e-3,
             f't {t.min():.3f}..{t.max():.3f}')
        sel = t < 0.5
        mx = sdf(v[sel]).max() if sel.any() else 0
        rule('outer offset <= 16 mm where t < 0.5', mx <= 0.016 + 1e-4, f'max {mx * 1000:.1f} mm')
    if n == 'vambrace':
        t = SKEL['lowerarm_l'].t_of(v)
        rule('forearm t in [0.06, 0.95]', t.min() >= 0.06 - 1e-3 and t.max() <= 0.95 + 1e-3,
             f't {t.min():.3f}..{t.max():.3f}')
    if n == 'cuisse':
        t = SKEL['thigh_l'].t_of(v)
        rule('thigh t in [0.03, 0.82]', t.min() >= 0.03 - 1e-3 and t.max() <= 0.82 + 1e-3,
             f't {t.min():.3f}..{t.max():.3f}')
        sel = t > 0.68
        mx = sdf(v[sel]).max() if sel.any() else 0
        rule('outer offset <= 21 mm where t > 0.68', mx <= 0.021 + 1e-4, f'max {mx * 1000:.1f} mm')
    if n == 'poleyn':
        tt = SKEL['thigh_l'].t_of(pts)
        tc = SKEL['calf_l'].t_of(pts)
        rule('thigh t >= 0.70', tt.min() >= 0.70 - 1e-3, f'min {tt.min():.3f}')
        rule('calf t <= 0.30', tc.max() <= 0.30 + 1e-3, f'max {tc.max():.3f}')
        sel = tt < 0.84
        mn = sdf(pts[sel], ['thigh_l']).min() if sel.any() else 1
        rule('>= 23 mm off the thigh where thigh t < 0.84', mn >= 0.0225, f'min {mn * 1000:.1f} mm')
    b = BUDGET.get(n)
    if b:
        rule(f'tris <= {b}', len(m.f) <= b, f'{len(m.f)} tris')
    return out
