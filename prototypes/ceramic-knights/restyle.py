# PROTOTYPE - NOT FOR PRODUCTION
"""restyle — the stocky, low-poly knight.

The armour parts are authored against the original 1.52 m skeleton. This
module re-proportions the whole knight without touching the parts:

* legs 20% shorter (thigh and shin), the upper body dropped rigidly onto them;
* arms and legs 30% thicker, the torso 15% wider and 12% deeper, shoulders
  set wider, a slightly larger head;
* every armour piece is built on the old skeleton, decimated (quadric edge
  collapse) to a low-poly budget, then warped bone-relative onto the new one;
* flat shading everywhere: one normal per face.

    import restyle; restyle.apply()      # patch armorkit / rigkit in place
    pieces = restyle.pieces()            # warped, low-poly Parts (both sides)
"""
import math

import numpy as np
import pyfqmr
from scipy.spatial import cKDTree

import armorkit as K
import rigkit

S = K.S
D_C = 0.169                       # canonical drop of the upper body (legs x0.8)
LEG_K = 0.8
LIMB_R = 1.3                      # limb thickness
TORSO_X, TORSO_Z = 1.15, 1.12
HEAD_K = 1.06
A45 = K._A45

# --- new canonical joints ----------------------------------------------------------
NSH = np.array([0.215, 1.425 - D_C, 0.0])
NEL = NSH + 0.29 * A45
NWR = NEL + 0.25 * A45
NHE = NWR + 0.17 * A45
NANK = np.array([0.12, 0.085, -0.012])
NHIP = np.array([0.11, 0.93 - D_C, 0.0])
NKNEE = NANK + LEG_K * (K._KNEE - K._ANK) + np.array([0.015, 0, 0.0])
NTOE = np.array([0.12, 0.02, 0.15])


def _y(p, d=D_C):
    return (p[0], p[1] - d, p[2])


NEW_BONES = [
    ('root', None, (0, 0, 0), (0, 0.10, 0), (0, 0, 1)),
    ('pelvis', 'root', _y((0, 1.00, 0)), _y((0, 1.05, 0)), (0, 0, 1)),
    ('spine_01', 'pelvis', _y((0, 1.05, 0)), _y((0, 1.25, 0)), (0, 0, 1)),
    ('spine_02', 'spine_01', _y((0, 1.25, 0)), _y((0, 1.47, 0)), (0, 0, 1)),
    ('neck', 'spine_02', _y((0, 1.47, -0.005)), _y((0, 1.575, 0)), (0, 0, 1)),
    ('head', 'neck', _y((0, 1.575, 0)), _y((0, 1.76, 0)), (0, 0, 1)),
    ('clavicle_l', 'spine_02', _y((0.025, 1.425, 0.03)), tuple(NSH), (0, 0, 1)),
    ('upperarm_l', 'clavicle_l', tuple(NSH), tuple(NEL), (0, 0, 1)),
    ('lowerarm_l', 'upperarm_l', tuple(NEL), tuple(NWR), (0, 0, 1)),
    ('hand_l', 'lowerarm_l', tuple(NWR), tuple(NHE), (0, 0, 1)),
    ('thigh_l', 'pelvis', tuple(NHIP), tuple(NKNEE), (0, 0, 1)),
    ('calf_l', 'thigh_l', tuple(NKNEE), tuple(NANK), (0, 0, 1)),
    ('foot_l', 'calf_l', tuple(NANK), tuple(NTOE), (0, 1, 0)),
]

# per piece: decimation target (tris, one side) and the warp
#   ('torso',)                    shift down, widen about the spine
#   ('head', k)                   shift down, scale about the head centre
#   ('bone', radial, along)       about the pivot in the orient bone's frame
SPEC = {
    'helmet': (900, ('head', HEAD_K)),
    'breastplate': (720, ('torso',)),
    'backplate': (440, ('torso',)),
    'pauldron': (520, ('bone', 1.24, 1.12)),
    'rerebrace': (260, ('bone', LIMB_R, 1.0)),
    'vambrace': (270, ('bone', LIMB_R, 1.0)),
    'cuisse': (420, ('bone', LIMB_R, LEG_K)),
    'poleyn': (340, ('bone', LIMB_R, 0.9)),
}
SWORD_TRIS = 900
FLAT = 1.0          # crease angle (deg) for every exported mesh: faceted (0 would zero some normals)

OLD = {}
_applied = False


# --- mesh helpers --------------------------------------------------------------------
def strip_small(mesh, diag=0.022):
    """Drop tiny components (rivets, studs): they turn to lumps once decimated."""
    lab = K.components(mesh)
    keep = np.ones(len(mesh.f), bool)
    for k in range(lab.max() + 1):
        sel = lab == k
        vv = mesh.v[np.unique(mesh.f[sel])]
        if np.linalg.norm(vv.max(0) - vv.min(0)) < diag:
            keep[sel] = False
    return sub(mesh, keep)


def sub(mesh, keep):
    f = mesh.f[keep]
    used = np.unique(f)
    remap = -np.ones(len(mesh.v), np.int64)
    remap[used] = np.arange(len(used))
    return K.Mesh(mesh.v[used], remap[f], mesh.g[keep], mesh.uv[used], mesh.param[used], mesh.comp[keep])


def weld(v, f, tol=1e-6):
    q = np.round(v / tol).astype(np.int64)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    f2 = inv[f]
    ok = (f2[:, 0] != f2[:, 1]) & (f2[:, 1] != f2[:, 2]) & (f2[:, 0] != f2[:, 2])
    return v[first], f2, ok


def _fnorm(v, f):
    return K.unit(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]))


def _simplify(v, f, target, border=True):
    s = pyfqmr.Simplify()
    s.setMesh(v, f.astype(np.int32))
    s.simplify_mesh(target_count=int(target), aggressiveness=5, preserve_border=border, verbose=False)
    nv, nf, _ = s.getMesh()
    return np.asarray(nv, float), np.asarray(nf, np.int64)


def decimate_piece(mesh, target, wall=0.005):
    """Low-poly a shelled armour piece without the walls crossing.

    The inner (bisque) sheet is dropped, the outer skin plus its rims is
    decimated as one open surface, then a fresh inner sheet is laid `wall`
    behind the skin (reversed winding) so the piece stays solid-looking from
    inside. Other components (straps, plume) are decimated as they are."""
    bis = K.gid('bisque')
    lab = K.components(mesh)
    shells, others = np.zeros(len(mesh.f), bool), np.zeros(len(mesh.f), bool)
    for k in range(lab.max() + 1):
        sel = lab == k
        (shells if np.any(mesh.g[sel] == bis) else others)[sel] = True
    skin_sel = shells & (mesh.g != bis)
    n_skin, n_oth = skin_sel.sum(), others.sum()
    tot = max(1, n_skin + n_oth)
    out = []
    if n_skin:
        sk = sub(mesh, skin_sel)
        v, f, ok = weld(sk.v, sk.f)
        tgt = max(60, int(target * 0.8 * n_skin / tot))
        nv, nf = _simplify(v, f[ok], tgt, border=False)
        # groups from the nearest skin face that faces the same way
        oc, on = sk.v[sk.f].mean(1), _fnorm(sk.v, sk.f)
        tree = cKDTree(oc)
        nc, nn = nv[nf].mean(1), _fnorm(nv, nf)
        _, idx = tree.query(nc, k=6)
        dots = np.einsum('ikj,ij->ik', on[idx], nn)
        best = idx[np.arange(len(nf)), np.argmax(dots > 0.6, axis=1)]
        g = sk.g[best]
        outer = K.Mesh(nv, nf, g)
        # inner sheet: vertex normals from faces that are not rims
        rim = np.einsum('ij,ij->i', on[best], nn) < 0.6
        vn = np.zeros_like(nv)
        fn = np.cross(nv[nf[:, 1]] - nv[nf[:, 0]], nv[nf[:, 2]] - nv[nf[:, 0]])
        for c in range(3):
            np.add.at(vn, nf[~rim, c], fn[~rim])
        vn = K.unit(vn)
        keep = ~rim
        inner = K.Mesh(nv - vn * wall, nf[keep][:, ::-1], np.full(keep.sum(), bis))
        out += [outer, inner]
    if n_oth:
        ot = sub(mesh, others)
        v, f, ok = weld(ot.v, ot.f)
        tgt = max(24, int(target * n_oth / tot))
        if tgt < ok.sum():
            nv, nf = _simplify(v, f[ok], tgt, border=True)
            tree = cKDTree(ot.v[ot.f].mean(1))
            _, idx = tree.query(nv[nf].mean(1))
            out.append(K.Mesh(nv, nf, ot.g[idx]))
        else:
            out.append(ot)
    return K.merge(*out)


def decimate(mesh, target):
    """Quadric decimation to about `target` triangles; groups carried over
    from the nearest original face."""
    if len(mesh.f) <= target:
        return mesh
    v, f, ok = weld(mesh.v, mesh.f)
    s = pyfqmr.Simplify()
    s.setMesh(v, f[ok].astype(np.int32))
    s.simplify_mesh(target_count=int(target), aggressiveness=6, preserve_border=True, verbose=False)
    nv, nf, _ = s.getMesh()
    nv = np.asarray(nv, float)
    nf = np.asarray(nf, np.int64)
    oc = mesh.v[mesh.f].mean(1)
    tree = cKDTree(oc)
    _, idx = tree.query(nv[nf].mean(1))
    g = mesh.g[idx]
    # majority vote over each new face's corners keeps trim bands crisp
    _, vi = tree.query(nv)
    cg = mesh.g[vi][nf]
    maj = np.where((cg[:, 0] == cg[:, 1]) | (cg[:, 0] == cg[:, 2]), cg[:, 0], cg[:, 1])
    g = np.where((cg[:, 1] == cg[:, 2]) | (cg[:, 0] == cg[:, 1]) | (cg[:, 0] == cg[:, 2]), maj, g)
    return K.Mesh(nv, nf, g)


# --- the warp ------------------------------------------------------------------------
def warp_fn(part, kind):
    oldS, newS = OLD['SKEL'], K.SKEL
    if kind[0] == 'torso':
        dy = D_C * S
        return lambda p: np.asarray(p, float) * [TORSO_X, 1, TORSO_Z] - [0, dy, 0], \
            lambda d: np.asarray(d, float) * [1 / TORSO_X, 1, 1 / TORSO_Z]
    if kind[0] == 'head':
        Co = OLD['HEAD_C']
        Cn = K._HEAD_C
        k = kind[1]
        return lambda p: Cn + k * (np.asarray(p, float) - Co), lambda d: np.asarray(d, float)
    _, kr, ka = kind
    ob, nb = oldS[part.orient], newS[part.orient]
    # the pivot rides with its joint: find which joint of the orient bone it is
    piv_old = part.pivot
    joints_old = [ob.head, ob.tail] + [oldS[n].head for n in oldS]
    joints_new = [nb.head, nb.tail] + [newS[n].head for n in oldS]
    j = int(np.argmin([np.linalg.norm(piv_old - q) for q in joints_old]))
    piv_new = joints_new[j] + (piv_old - joints_old[j])
    M = nb.R @ np.diag([kr, ka, kr]) @ ob.R.T
    Mi = np.linalg.inv(M).T
    return lambda p: piv_new + (np.asarray(p, float) - piv_old) @ M.T, lambda d: np.asarray(d, float) @ Mi.T


def restyle_part(p):
    target, kind = SPEC[p.name]
    full = p.mesh.copy()
    m = strip_small(p.mesh)
    m = decimate_piece(m, target)
    fp, fd = warp_fn(p, kind)
    m.v = fp(m.v)
    p.mesh = m
    full.v = fp(full.v)
    p.phys_mesh = full            # closed, full-detail solid: mass and inertia come from it
    if not isinstance(p.colliders, str):
        p.colliders = [fp(c) for c in p.colliders]
    p.sockets = {k: (fp(np.asarray(v[0])[None])[0], K.unit(fd(np.asarray(v[1])[None])[0]))
                 for k, v in p.sockets.items()}
    p.pivot = fp(p.pivot[None])[0]
    if kind[0] == 'torso':          # torso pieces hang at the dropped spine
        p.pivot = p.pivot
    return p


# --- body proxy for the new proportions -------------------------------------------------
def _cones():
    c = [('neck', _y((0, 1.44, -0.005)), _y((0, 1.56, 0.0)), 0.062 * 1.22, 0.058 * 1.22)]
    L = LIMB_R
    for side, m in (('l', 1.0), ('r', -1.0)):
        M = np.array([m, 1, 1])
        sh, el, wr, he = NSH * M, NEL * M, NWR * M, NHE * M
        hip, kn, an = NHIP * M, NKNEE * M, NANK * M
        mid = kn + 0.3 * (an - kn)
        c += [
            ('shoulder_' + side, sh, sh, 0.056 * 1.25, 0.056 * 1.25),
            ('upperarm_' + side, sh, el, 0.054 * L, 0.044 * L),
            ('elbow_' + side, el, el, 0.046 * L, 0.046 * L),
            ('lowerarm_' + side, el, wr, 0.045 * L, 0.034 * L),
            ('hand_' + side, wr, he, 0.034 * 1.2, 0.027 * 1.2),
            ('thigh_' + side, hip, kn, 0.082 * L, 0.056 * L),
            ('knee_' + side, kn, kn, 0.057 * L, 0.057 * L),
            ('calf_' + side, kn, mid, 0.054 * L, 0.058 * L),
            ('shin_' + side, mid, an, 0.058 * L, 0.040 * L),
            ('foot_' + side, np.array([0.12 * m, 0.078, -0.02]), np.array([0.12 * m, 0.040, 0.155]), 0.052, 0.044),
            ('heel_' + side, np.array([0.12 * m, 0.048, -0.04]), np.array([0.12 * m, 0.048, -0.04]), 0.048, 0.048),
        ]
    return [(n, np.asarray(a, float) * S, np.asarray(b, float) * S, ra * S, rb * S) for n, a, b, ra, rb in c]


def underlayer_lowpoly():
    """The padded body, faceted: coarse torso loft and 7-sided limbs."""
    parts = []
    bidx = {n: i for i, n in enumerate(K.BONE_ORDER)}
    T = K._TORSO
    ys = np.linspace(T[0, 0], T[-1, 0], 8)
    seg = 10
    ang = np.linspace(0, 2 * np.pi, seg, endpoint=False) + np.pi / seg
    rings = []
    for y in ys:
        rx, rz, cz = (np.interp(y, T[:, 0], T[:, k]) for k in (1, 2, 3))
        rings.append(np.stack([rx * np.sin(ang), np.full(seg, y), cz + rz * np.cos(ang)], 1))
    tm = K.loft(np.array(rings), group='gambeson', cap=True)
    yb = [K.SKEL['spine_01'].head[1], K.SKEL['spine_02'].head[1]]
    vj = np.zeros((len(tm.v), 4), np.int64)
    vw = np.zeros((len(tm.v), 4))
    for i, p in enumerate(tm.v):
        y, bl = p[1], 0.03
        if y < yb[0] - bl:
            vj[i, 0], vw[i, 0] = bidx['pelvis'], 1
        elif y < yb[0] + bl:
            w = (y - (yb[0] - bl)) / (2 * bl)
            vj[i, :2], vw[i, :2] = [bidx['pelvis'], bidx['spine_01']], [1 - w, w]
        elif y < yb[1] - bl:
            vj[i, 0], vw[i, 0] = bidx['spine_01'], 1
        elif y < yb[1] + bl:
            w = (y - (yb[1] - bl)) / (2 * bl)
            vj[i, :2], vw[i, :2] = [bidx['spine_01'], bidx['spine_02']], [1 - w, w]
        else:
            vj[i, 0], vw[i, 0] = bidx['spine_02'], 1
    tm.vj, tm.vw = vj, vw
    parts.append(tm)
    for n, a, b, ra, rb in K.CONES:
        base, _, side = n.partition('_')
        bname = 'neck' if n == 'neck' else K._PRIM_BONE[base] + '_' + side
        m = K._round_cone_mesh(a, b, ra * 0.995, rb * 0.995, seg=6 if base in ('hand', 'foot', 'heel') else 7, rings=2)
        if base in ('hand', 'foot', 'heel', 'shin', 'calf'):
            m.g[:] = K.gid('leather')
        m.vj = np.zeros((len(m.v), 4), np.int64)
        m.vj[:, 0] = bidx[bname]
        m.vw = np.zeros((len(m.v), 4))
        m.vw[:, 0] = 1
        parts.append(m)
    return K.merge(*parts)


def fist_lowpoly(side):
    """A big faceted gauntlet fist."""
    b = K.SKEL['hand_' + side]
    k = 1.22
    ys = np.array([-0.004, 0.022, 0.056, 0.088, 0.100])
    hx = np.array([0.021, 0.027, 0.029, 0.024, 0.012]) * k
    hz = np.array([0.024, 0.036, 0.042, 0.036, 0.016]) * k
    seg = 6
    ang = np.linspace(0, 2 * np.pi, seg, endpoint=False) + np.pi / seg
    rings = [b.to_world(np.stack([ax * np.cos(ang), np.full(seg, y), az * np.sin(ang)], 1))
             for y, ax, az in zip(ys, hx, hz)]
    fist = K.loft(np.array(rings), group='leather', cap=True)
    thumb = K._round_cone_mesh(b.to_world([0.0, 0.020, 0.036]), b.to_world([0.0, 0.060, 0.047]), 0.013, 0.011,
                               seg=5, rings=1)
    thumb.g[:] = K.gid('leather')
    return K.merge(fist, thumb)


# --- patching --------------------------------------------------------------------------
def apply():
    """Swap armorkit's skeleton/proxy for the stocky one and make exports flat."""
    global _applied
    if _applied:
        return
    _applied = True
    OLD['SKEL'] = K.SKEL
    OLD['HEAD_C'] = K._HEAD_C.copy()
    K._BONES = NEW_BONES
    K.SKEL = K._build_skeleton()
    assert list(K.SKEL.keys()) == K.BONE_ORDER
    T = K._TORSO.copy()
    T[:, 0] -= D_C * S
    T[:, 1] *= TORSO_X
    T[:, 2] *= TORSO_Z
    K._TORSO = T
    K._HEAD_C = K._HEAD_C - np.array([0, D_C * S, 0])
    K._HEAD_R = K._HEAD_R * HEAD_K
    K.CONES = _cones()
    K.underlayer = underlayer_lowpoly
    rigkit._fist = fist_lowpoly
    orig = K.GLB.mesh

    def flat_mesh(self, name, mesh, joint=None, crease=38.0, material=None):
        return orig(self, name, mesh, joint=joint, crease=FLAT, material=material)
    K.GLB.mesh = flat_mesh
    orig_pp = K.part_physics

    def part_physics(part):
        pm = getattr(part, 'phys_mesh', None)
        if pm is None:
            return orig_pp(part)
        keep = part.mesh
        part.mesh = pm
        try:
            return orig_pp(part)
        finally:
            part.mesh = keep
    K.part_physics = part_physics


def pieces(modules=None):
    """Build every part on the old skeleton, then restyle it onto the new one."""
    from assemble import MODULES, load
    built = []
    for m in (modules or MODULES):
        built += load(m)          # parts read armorkit's skeleton at build time: still the old one
    apply()
    out = []
    for p in built:
        tw = K.sides(restyle_part(p))
        for q in tw[1:]:
            q.phys_mesh = K.mirror_x(p.phys_mesh)
        out.extend(tw)
    return out


def sword_lowpoly(sword):
    sword['mesh'] = decimate(sword['mesh'], SWORD_TRIS)
    return sword


def height():
    return float(K.SKEL['head'].tail[1])


def torso_hull(pieces, step=0.02):
    """Rows (y, half-width, z front, z back) of the armoured torso in the rest
    pose (real metres): the breast- and backplate where they are, the padded
    body proxy elsewhere. The viewer keeps arms and hands outside it."""
    vs = [p.mesh.v for p in pieces if p.name in ('breastplate', 'backplate')]
    V = np.concatenate(vs)
    T = K._TORSO
    y0, y1 = T[0, 0], T[-1, 0] + 0.01
    rows = []
    for y in np.arange(y0, y1, step):
        rx, rz, cz = (np.interp(y, T[:, 0], T[:, k]) for k in (1, 2, 3))
        xw, zf, zb = rx + 0.006, cz + rz + 0.006, cz - rz - 0.006
        sel = np.abs(V[:, 1] - y) < step * 0.6
        if sel.sum() > 6:
            xw = max(xw, float(np.percentile(np.abs(V[sel, 0]), 96)))
            zf = max(zf, float(np.percentile(V[sel, 2], 96)))
            zb = min(zb, float(np.percentile(V[sel, 2], 4)))
        rows.append([float(y), xw, zf, zb])
    R = np.array(rows)
    # smooth out straps and the emblem: 3-row moving average of each column
    for k in (1, 2, 3):
        R[1:-1, k] = (R[:-2, k] + R[1:-1, k] + R[2:, k]) / 3
    return np.round(R, 4).tolist()
