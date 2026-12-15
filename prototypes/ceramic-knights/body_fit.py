# PROTOTYPE - NOT FOR PRODUCTION
"""body_fit — does the mannequin body poke through the armour?

python3 body_fit.py [clips.json] [--every N]

Poses the rts meshes (armour pieces, skirt, boots, mannequin) with the rest pose
and every Nth frame of each baked clip, and counts **side-wall crossings**: a body
edge through the side wall of a plate (or of the skirt / boots), or a plate's
side edge through a body face. That is the body showing through armour. Crossing
a plate's end cap is not counted: that is where a limb, the neck or the waist
leaves the plate it is inside (the elbow out of the rerebrace, the neck out of the
helm's rim). The breast- and backplate's shared chord faces count as caps (they
are inside the pair). Also reports, at rest, the least clearance from each body
segment to the plate around it.

Observations only: it prints counts, it does not pass or fail.
"""
import json
import sys

import numpy as np

import armorkit as K
import rigkit
import rts

# --- keep track of which faces are side walls through loft and merge -------------------------
_loft, _merge = rts.loft, K.merge


def loft_tagged(R, G, cap0='glaze', cap1='glaze'):
    m = _loft(R, G, cap0, cap1)
    n, k = np.asarray(R).shape[:2]
    m.side = np.arange(len(m.f)) < 2 * (n - 1) * k
    return m


def merge_tagged(*ms):
    out = _merge(*ms)
    out.side = np.concatenate([getattr(m, 'side', np.ones(len(m.f), bool)) for m in ms])
    return out


rts.loft = loft_tagged
K.merge = merge_tagged
rts.K.merge = merge_tagged


def quat_mat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def seg_tri(P0, P1, A, B, C, points=False):
    """Bool (E, T): segment P0-P1 crosses triangle ABC (Moller-Trumbore, open interval);
    with points=True also the crossing points."""
    d = (P1 - P0)[:, None, :]
    e1, e2 = (B - A)[None], (C - A)[None]
    p = np.cross(d, e2)
    det = np.einsum('etk,etk->et', e1.repeat(len(P0), 0), p)
    ok = np.abs(det) > 1e-12
    inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
    s = P0[:, None, :] - A[None]
    u = np.einsum('etk,etk->et', s, p) * inv
    q = np.cross(s, e1)
    v = np.einsum('etk,etk->et', d.repeat(len(A), 1), q) * inv
    t = np.einsum('etk,etk->et', q, e2.repeat(len(P0), 0)) * inv
    hit = ok & (u > 1e-9) & (v > 1e-9) & (u + v < 1 - 1e-9) & (t > 1e-9) & (t < 1 - 1e-9)
    if not points:
        return hit
    ei, ti = np.nonzero(hit)
    return hit, P0[ei] + (P1 - P0)[ei] * t[ei, ti][:, None]


def inside(pts, v, f):
    """Winding-number point-in-solid for a closed mesh."""
    if not len(pts):
        return np.zeros(0, bool)
    A, B, C = (v[f[:, k]][None] - pts[:, None] for k in range(3))
    a, b, c = (np.linalg.norm(X, axis=2) for X in (A, B, C))
    det = np.einsum('ptk,ptk->pt', A, np.cross(B, C))
    den = a * b * c + np.einsum('ptk,ptk->pt', A, B) * c + np.einsum('ptk,ptk->pt', B, C) * a + \
        np.einsum('ptk,ptk->pt', C, A) * b
    w = 2 * np.arctan2(det, den).sum(1) / (4 * np.pi)
    return np.abs(w) > 0.5


def pt_tri_dist(p, A, B, C):
    """Distance from points p (P,3) to triangles (T,3 each): (P, T), by projecting and clamping."""
    ab, ac = B - A, C - A
    n = np.cross(ab, ac)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-15
    d = p[:, None] - A[None]
    h = np.einsum('ptk,tk->pt', d, n)
    q = p[:, None] - h[..., None] * n[None]          # foot on the plane
    def inside_tri(q):
        c1 = np.einsum('ptk,tk->pt', np.cross(B - A, q - A), n)
        c2 = np.einsum('ptk,tk->pt', np.cross(C - B, q - B), n)
        c3 = np.einsum('ptk,tk->pt', np.cross(A - C, q - C), n)
        return (c1 >= 0) & (c2 >= 0) & (c3 >= 0)
    def seg_d(P, Q):
        e = Q - P
        t = np.clip(np.einsum('ptk,tk->pt', p[:, None] - P[None], e) / np.maximum((e * e).sum(1), 1e-15), 0, 1)
        return np.linalg.norm(p[:, None] - (P[None] + t[..., None] * e[None]), axis=2)
    edge = np.minimum(np.minimum(seg_d(A, B), seg_d(B, C)), seg_d(C, A))
    return np.where(inside_tri(q), np.abs(h), edge)


def edges(f):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    return np.unique(np.sort(e, 1), axis=0)


def crossings(bv, bf, av, af, aside):
    """Crossing points of body (bv, bf) with the side walls `aside` of cover (av, af)."""
    lo, hi = np.maximum(bv.min(0), av.min(0)), np.minimum(bv.max(0), av.max(0))
    sf = af[aside]
    if np.any(lo > hi) or not len(sf):
        return np.zeros((0, 3))
    out = []
    be = edges(bf)
    for i in range(0, len(be), 400):
        e = be[i:i + 400]
        out.append(seg_tri(bv[e[:, 0]], bv[e[:, 1]], av[sf[:, 0]], av[sf[:, 1]], av[sf[:, 2]], True)[1])
    se = edges(sf)
    out.append(seg_tri(av[se[:, 0]], av[se[:, 1]], bv[bf[:, 0]], bv[bf[:, 1]], bv[bf[:, 2]], True)[1])
    return np.concatenate(out)


def clearance_inside(pts, av, af, aside):
    """Least distance from the body points inside the cover to its side walls."""
    pts = pts[inside(pts, av, af)]
    sf = af[aside]
    if not len(pts):
        return float('nan')
    return float(pt_tri_dist(pts, av[sf[:, 0]], av[sf[:, 1]], av[sf[:, 2]]).min())


def setup():
    pieces = rts.pieces()
    names, mats, parent = rigkit.rig_bones(pieces)
    BO = K.BONE_ORDER
    S = {'names': names, 'mats': mats, 'parent': parent,
         'inv_rest': {n: np.linalg.inv(mats[n]) for n in names},
         'local_rest': {n: (np.linalg.inv(mats[parent[n]]) @ mats[n]) if parent[n] else mats[n] for n in names}}
    # covers: (name, mesh, side-wall mask, bone names (V,4), weights (V,4))
    covers = []
    for p in pieces:
        m = p.mesh
        side = m.side.copy()
        fi = np.arange(len(m.f))
        if p.name in ('breastplate', 'backplate'):      # the shared chord between the two plates
            side &= ~((fi < 2 * (len(rts.TORSO) - 1) * 6) & ((fi // 2) % 6 == 5))
        if p.name == 'poleyn':           # the knee cop is an arc: its back chord sits on the knee, open
            side &= ~((fi < 2 * 2 * 5) & ((fi // 2) % 5 == 4))
        if getattr(p, 'skin', None):        # the pauldron: the cop and the lame are two shells, two covers
            vj = np.array([[p.skin[k] for k in row] for row in m.vj], object)
            ncop = 2 * 2 * 8 + 2 * 8                 # 3 rings of 8: side quads + two fans
            for nm, fs in (('_cop', slice(0, ncop)), ('_lame', slice(ncop, None))):
                f = m.f[fs]
                used = np.unique(f)
                remap = -np.ones(len(m.v), np.int64)
                remap[used] = np.arange(len(used))
                sub = K.Mesh(m.v[used], remap[f], m.g[fs])
                covers.append((p.name + nm + '_' + p.side, sub, side[fs], vj[used], m.vw[used]))
        else:
            covers.append((p.full_name, m, side, np.full((len(m.v), 4), p.bone_name, object),
                           np.tile([1, 0, 0, 0.0], (len(m.v), 1))))
    for nm, m in rts.underlayer_parts():
        if not nm.startswith('sabaton'):
            covers.append((nm, m, m.side, np.array(names, object)[m.vj], m.vw))
    bodies = [(nm, m, np.array(names, object)[m.vj], m.vw, None) for nm, m in rts.mannequin_parts()]
    # the arm roots show only once their pauldron is gone: checked against everything else
    bodies += [(nm.replace('underlayer_', ''), m, np.array(names, object)[m.vj], m.vw, piece)
               for nm, m, piece in rts.arm_roots()]
    S['covers'], S['bodies'] = covers, bodies
    return S


def world(S, fr):
    W = {}
    for n in S['names']:
        L = S['local_rest'][n].copy()
        tr = fr.get(n)
        if tr:
            if 'r' in tr:
                L[:3, :3] = quat_mat(tr['r'])
            if 't' in tr:
                L[:3, 3] = tr['t']
        p = S['parent'][n]
        W[n] = (W[p] @ L) if p else L
    return W


def skin(S, v, vj, vw, W):
    out = np.zeros_like(v)
    for b in set(vj[vw > 0].tolist()):
        M = W[b] @ S['inv_rest'][b]
        w = (vw * (vj == b)).sum(1)
        out += w[:, None] * (v @ M[:3, :3].T + M[:3, 3])
    return out


def frames_of(clips, every):
    out = [('rest', 0, {})]
    for c in clips:
        for fi in range(0, c['frames'], every):
            out.append((c['name'], fi, {b: {k: tr[k][fi] for k in tr} for b, tr in c['tracks'].items()}))
    return out


def check_frame(S, fr):
    """{(body, cover): crossing points} for one frame, hidden crossings removed."""
    W = world(S, fr)
    cv = [(nm, skin(S, m.v, vj, vw, W), m.f, side) for nm, m, side, vj, vw in S['covers']]
    out = {}
    for bname, bm, vj, vw, without in S['bodies']:
        bv = skin(S, bm.v, vj, vw, W)
        cvb = [c for c in cv if not (without and c[0].replace('_cop', '').replace('_lame', '') == without)]
        for nm, av, af, side in cvb:
            P = crossings(bv, bm.f, av, af, side)
            # hidden: inside another cover (the shoulder ball under the pauldron, the hips in the skirt)
            for nm2, av2, af2, _ in cvb:
                if nm2 != nm and len(P):
                    P = P[~inside(P, av2, af2)]
            if len(P):
                out[(bname, nm)] = P
    return out


def main():
    args = sys.argv[1:]
    every = 2
    if '--every' in args:
        i = args.index('--every')
        every = int(args[i + 1])
        args = args[:i] + args[i + 2:]
    clips = json.load(open(args[0])) if args else []
    S = setup()
    cov = {c[0]: c for c in S['covers']}
    bod = {b[0]: b for b in S['bodies']}
    print('rest-pose clearance, body vertices inside the cover to its side walls (m):')
    for bname, cname in {'head': 'helmet', 'chest': 'breastplate', 'upperarm_l': 'rerebrace_l', 'forearm_l': 'vambrace_l',
                         'thigh_l': 'cuisse_l', 'hips': 'skirt', 'waist': 'skirt'}.items():
        bm, cm = bod[bname][1], cov[cname][1]
        print(f'  {bname:12s} in {cname:12s} {clearance_inside(bm.v, cm.v, cm.f, cov[cname][2]):.4f}')
    frames = frames_of(clips, every)
    total, hit_frames, per_clip = {}, {}, {}
    for clip, fi, fr in frames:
        res = check_frame(S, fr)
        for k, P in res.items():
            key = f'{k[0]} x {k[1]}'
            total[key] = total.get(key, 0) + len(P)
            hit_frames.setdefault(key, []).append((clip, fi))
        pc = per_clip.setdefault(clip, [0, 0])
        pc[0] += 1
        pc[1] += bool(res)
    print(f'\nframes checked: {len(frames)} (every {every}th frame of {len(clips)} clips + rest)')
    print('frames with any visible side-wall crossing, per clip:')
    for c, (n, h) in per_clip.items():
        print(f'  {c:12s} {h:3d} / {n}')
    print('crossings by body part x cover (points, frames):')
    for k in sorted(total, key=lambda k: -total[k]):
        print(f'  {k:28s} {total[k]:5d}  {len(hit_frames[k]):3d} frames  e.g. {hit_frames[k][:3]}')
    if not total:
        print('  none')
    tris = {n: len(m.f) for n, m, _, _, _ in S['bodies']}
    print('\nmannequin tris:', sum(tris.values()), tris)


if __name__ == '__main__':
    main()
