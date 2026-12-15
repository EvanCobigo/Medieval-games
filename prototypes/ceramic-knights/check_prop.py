# PROTOTYPE - NOT FOR PRODUCTION
"""Build, validate, export and preview a hand-held prop (the sword).

    python3 check_prop.py sword [--no-render]

props/<name>.py must define build() returning a dict:
    {'mesh': Mesh in PROP-LOCAL space,
     'sockets': {name: (pos, dir)},       # prop-local
     'colliders': [ (k,3) arrays ] or 'auto',
     'notes': str}
Writes out/props/<name>.glb (node '<name>' with UCX_ colliders and SOCKET_
children, physics in extras), out/preview/<name>.glb/.png, out/reports/<name>.json.
"""
import importlib.util
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'pylib'))
sys.path.insert(0, HERE)
import numpy as np  # noqa: E402

import armorkit as K  # noqa: E402

BUDGET = {'sword': 1600}


def main():
    name = sys.argv[1]
    spec = importlib.util.spec_from_file_location('prop_' + name, os.path.join(HERE, 'props', name + '.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    res = mod.build()
    mesh = res['mesh']
    rep = K.topology(mesh)
    lab = K.components(mesh)
    vols = [K._signed_volume(mesh.v, mesh.f[lab == k]) for k in range(lab.max() + 1)]
    neg = sum(1 for x in vols if x <= 0)
    ok_vol = rep['open_edges'] == 0 and rep['nonmanifold_edges'] == 0 and rep['inconsistent_edges'] == 0 and neg == 0
    tris = len(mesh.f)
    budget = BUDGET.get(name, 2000)
    mass, com, I, comps = K.mass_props(mesh)
    cols = res.get('colliders', 'auto')
    pts = K.auto_colliders(mesh, 2) if isinstance(cols, str) else [np.asarray(c, float) for c in cols]
    hulls = [K.convex_hull(c) for c in pts]
    lo, hi = mesh.v.min(0), mesh.v.max(0)
    sockets = {k: {'position': np.asarray(p, float).round(5).tolist(), 'direction': K.unit(np.asarray(d, float)).round(5).tolist()}
               for k, (p, d) in res.get('sockets', {}).items()}
    phys = {'mass_kg': round(mass, 4), 'center_of_mass': com.round(5).tolist(),
            'inertia_kgm2': I.round(7).tolist(), 'collider_count': len(hulls), 'material': 'ceramic',
            'friction': 0.45, 'restitution': 0.18, 'components': comps}
    ex = {'prop': name, 'frame': 'origin at the crossguard centre (blade shoulder); +Y toward the tip; +Z true edge; X = flats',
          'length_m': round(float(hi[1] - lo[1]), 4), 'physics': phys, 'sockets': sockets, 'tris': tris,
          'notes': res.get('notes', '')}
    os.makedirs(os.path.join(HERE, 'out', 'props'), exist_ok=True)
    g = K.GLB()
    mi = g.mesh(name, mesh, crease=34)
    root = g.node(name, mesh=mi, extras=ex)
    for i, h in enumerate(hulls):
        hm = g.mesh(f'UCX_{name}_{i:02d}', h, crease=0, material='collider')
        g.node(f'UCX_{name}_{i:02d}', parent=root, mesh=hm, extras={'collider': True, 'shape': 'convex'})
    for k, e in sockets.items():
        y = np.array(e['direction'])
        z = K.unit(np.cross([1, 0, 0] if abs(y[0]) < 0.9 else [0, 0, 1], y))
        x = np.cross(y, z)
        g.node(f'SOCKET_{k}', parent=root, translation=e['position'], rotation=K._quat(np.stack([x, y, z], 1)),
               extras={'socket': k})
    g.save(os.path.join(HERE, 'out', 'props', name + '.glb'))
    # preview (no mannequin)
    pv = K.GLB()
    mi = pv.mesh(name, mesh, crease=34)
    pv.node('P_' + name, mesh=mi, extras={'kind': 'part', 'side': 'c'})
    c = (lo + hi) / 2
    pv.j['scenes'][0]['extras'] = {'focus': {'center': c.round(5).tolist(), 'radius': float(np.linalg.norm(hi - lo) / 2)},
                                   'section': {'point': c.round(5).tolist(), 'normal': [0, 1, 0]}, 'label': name}
    glb = os.path.join(HERE, 'out', 'preview', name + '.glb')
    pv.save(glb)
    ok = ok_vol and tris <= budget
    report = {'prop': name, 'ok': ok, 'topology': rep, 'negative_volume_components': neg, 'components': len(vols),
              'tris': tris, 'budget': budget, 'bbox': [lo.round(4).tolist(), hi.round(4).tolist()], 'physics': phys,
              'sockets': sockets, 'warnings': mesh.warnings}
    with open(os.path.join(HERE, 'out', 'reports', name + '.json'), 'w') as fh:
        json.dump(report, fh, indent=1, default=float)
    print(f"[{'PASS' if ok else 'FAIL'}] {name}: {tris} tris (budget {budget}) volume={ok_vol} open={rep['open_edges']} "
          f"nonmanifold={rep['nonmanifold_edges']} inconsistent={rep['inconsistent_edges']} neg_vol_comps={neg} "
          f"degenerate={rep['degenerate_faces']} comps={len(vols)} mass={mass:.3f}kg colliders={len(hulls)} "
          f"bbox x[{lo[0]:.3f},{hi[0]:.3f}] y[{lo[1]:.3f},{hi[1]:.3f}] z[{lo[2]:.3f},{hi[2]:.3f}] com_y={com[1]:.3f}")
    for w in mesh.warnings:
        print('    warning:', w)
    if '--no-render' not in sys.argv:
        png = os.path.join(HERE, 'out', 'preview', name + '.png')
        r = subprocess.run(['node', os.path.join(HERE, 'preview.js'), glb, png], capture_output=True, text=True)
        print('preview:', png if r.returncode == 0 else 'FAILED')
        if r.stderr.strip():
            print(r.stderr.strip()[-1500:])
    print('RESULT:', 'PASS' if ok else 'FAIL')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
