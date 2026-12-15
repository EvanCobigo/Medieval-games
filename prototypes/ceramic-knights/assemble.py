# PROTOTYPE - NOT FOR PRODUCTION
"""Assemble every armour part into the rigged knight and check how they fit.

    python3 assemble.py

Reads parts/*.py (helmet, breastplate, pauldron, rerebrace, vambrace, cuisse,
poleyn), mirrors left pieces, and writes to out/knight/:
    knight_armor_rigged.glb   skeleton + armour helper bones, every piece a
                              skinned mesh weighted 1.0 to its armour bone,
                              UCX_ convex colliders and SOCKET_ empties under
                              the armour bones, the padded underlayer
    parts/<piece>_<side>.glb  one static GLB per piece, pivot at origin
    manifest.json             bones, pivots, masses, inertia, colliders,
                              constraints, sockets, per-piece checks
    fit_report.json           pairwise interpenetration between pieces
"""
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'pylib'))
sys.path.insert(0, HERE)
import numpy as np  # noqa: E402

import armorkit as K  # noqa: E402

MODULES = ['helmet', 'breastplate', 'pauldron', 'rerebrace', 'vambrace', 'cuisse', 'poleyn']
OUT = os.path.join(HERE, 'out', 'knight')


def load(name):
    spec = importlib.util.spec_from_file_location('part_' + name, os.path.join(HERE, 'parts', name + '.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    res = mod.build()
    return res if isinstance(res, (list, tuple)) else [res]


def winding(points, v, f, chunk=256):
    """Generalised winding number of each point w.r.t. the closed mesh (v, f)."""
    a0, b0, c0 = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    out = np.zeros(len(points))
    for s in range(0, len(points), chunk):
        p = points[s:s + chunk, None, :]
        a, b, c = a0[None] - p, b0[None] - p, c0[None] - p
        la, lb, lc = (np.linalg.norm(x, axis=2) for x in (a, b, c))
        det = np.einsum('pij,pij->pi', a, np.cross(b, c))
        den = (la * lb * lc + np.einsum('pij,pij->pi', a, b) * lc + np.einsum('pij,pij->pi', b, c) * la
               + np.einsum('pij,pij->pi', c, a) * lb)
        out[s:s + chunk] = np.arctan2(det, den).sum(1) / (2 * np.pi)
    return out


def interpenetration(A, B):
    """Count vertices of A that lie inside B's solid, and the deepest one (mm)."""
    lo, hi = B.mesh.v.min(0) - 1e-3, B.mesh.v.max(0) + 1e-3
    cand = A.mesh.v[np.all((A.mesh.v >= lo) & (A.mesh.v <= hi), axis=1)]
    if not len(cand):
        return 0, 0.0
    w = winding(cand, B.mesh.v, B.mesh.f)
    inside = cand[w > 0.5]
    if not len(inside):
        return 0, 0.0
    # depth: distance to B's nearest vertex is a cheap upper bound proxy
    d = np.min(np.linalg.norm(inside[:, None, :] - B.mesh.v[None, ::max(1, len(B.mesh.v) // 2000)], axis=2), axis=1)
    return int(len(inside)), float(d.max() * 1000)


def main():
    os.makedirs(os.path.join(OUT, 'parts'), exist_ok=True)
    pieces, missing = [], []
    for m in MODULES:
        if not os.path.exists(os.path.join(HERE, 'parts', m + '.py')):
            missing.append(m)
            continue
        for p in load(m):
            pieces.extend(K.sides(p))
    checks = {}
    for p in pieces:
        rep = K.check_mesh(p.mesh, K.BUDGET.get(p.name))
        if p.side != 'r':
            rules = K.check_rules(p)
        else:
            rules = []
        checks[p.full_name] = {'is_volume': rep['is_volume'], 'tris': rep['tris'], 'components': rep['components'],
                               'min_clearance_mm': rep['min_clearance_mm'],
                               'rules_ok': all(r[1] for r in rules), 'rules': [r[0] + ': ' + r[2] for r in rules if not r[1]]}
        K.export_part_glb(p, os.path.join(OUT, 'parts', p.full_name + '.glb'))
    fit = []
    for i, A in enumerate(pieces):
        for B in pieces[i + 1:]:
            ab = interpenetration(A, B)
            ba = interpenetration(B, A)
            if ab[0] or ba[0]:
                fit.append({'a': A.full_name, 'b': B.full_name, 'a_verts_inside_b': ab[0], 'b_verts_inside_a': ba[0],
                            'depth_bound_mm': round(max(ab[1], ba[1]), 1)})
    tris = sum(len(p.mesh.f) for p in pieces)
    extras = {'title': 'Ceramic knight, modular armour', 'height_m': 1.52, 'up': '+Y', 'forward': '+Z',
              'left': '+X', 'rest_pose': 'A-pose, arms 45 deg down', 'armor_tris': int(tris),
              'skin_convention': 'each armour piece weighted 1.0 to its armor_* helper bone',
              'collider_convention': 'UCX_<piece>_NN convex hulls parented to the armour bone',
              'socket_convention': 'SOCKET_<piece>_<name>, +Y = attachment direction'}
    manifest = K.export_rig_glb(pieces, os.path.join(OUT, 'knight_armor_rigged.glb'), scene_extras=extras)
    total_mass = sum(m['physics']['mass_kg'] for m in manifest)
    with open(os.path.join(OUT, 'manifest.json'), 'w') as fh:
        json.dump({'scene': extras, 'total_mass_kg': round(total_mass, 3), 'pieces': manifest,
                   'bones': {n: {'parent': K.SKEL[n].parent, 'head': K.SKEL[n].head.round(5).tolist(),
                                 'tail': K.SKEL[n].tail.round(5).tolist()} for n in K.BONE_ORDER},
                   'checks': checks}, fh, indent=1, default=float)
    with open(os.path.join(OUT, 'fit_report.json'), 'w') as fh:
        json.dump(fit, fh, indent=1)
    print(f'pieces {len(pieces)}  armour tris {tris}  mass {total_mass:.2f} kg  missing {missing or "none"}')
    for k, c in checks.items():
        flag = 'ok ' if c['is_volume'] and c['rules_ok'] else 'BAD'
        print(f"  {flag} {k:16s} tris {c['tris']:5d}  comps {c['components']:3d}  clear {c['min_clearance_mm']:6.1f} mm  {'; '.join(c['rules'])}")
    print('interpenetrations:', len(fit))
    for r in fit:
        print('  ', r)


if __name__ == '__main__':
    main()
