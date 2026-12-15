# PROTOTYPE - NOT FOR PRODUCTION
"""Build, validate, export and preview one armour part module.

    python3 check_part.py <module>            # e.g. helmet, breastplate, pauldron
    python3 check_part.py <module> --no-render

The module is parts/<module>.py and must define build() returning a Part or a
list of Parts (left/centre side, world rest pose). Writes:
    out/parts/<part>_<side>.glb      static GLB per side, pivot at origin
    out/preview/<module>.glb/.png    world-space preview with the underlayer
    out/reports/<module>.json        validation + rule + physics report
Exit code 0 only when every part is a closed volume, within budget and passes
its placement rules.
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


def load(name):
    spec = importlib.util.spec_from_file_location('part_' + name, os.path.join(HERE, 'parts', name + '.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    res = mod.build()
    return res if isinstance(res, (list, tuple)) else [res]


def main():
    name = sys.argv[1]
    render = '--no-render' not in sys.argv
    parts = load(name)
    report = {'module': name, 'parts': []}
    all_ok = True
    preview_parts = []
    for p in parts:
        rep = K.check_mesh(p.mesh, K.BUDGET.get(p.name))
        rules = K.check_rules(p)
        ok = rep['is_volume'] and rep.get('within_budget', True) and all(r[1] for r in rules)
        all_ok &= ok
        phys = None
        for sp in K.sides(p):
            phys = K.export_part_glb(sp, os.path.join(HERE, 'out', 'parts', sp.full_name + '.glb'))
            preview_parts.append(sp)
        report['parts'].append({'part': p.full_name, 'ok': ok, 'mesh': rep,
                                'rules': [{'rule': r[0], 'ok': r[1], 'detail': r[2]} for r in rules],
                                'mass_kg': phys['mass_kg'], 'colliders': phys['collider_count'],
                                'components': phys['components'], 'mirrored': p.mirror})
        print(f"[{'PASS' if ok else 'FAIL'}] {p.full_name}: {rep['tris']} tris (budget {rep.get('budget')}), "
              f"volume={rep['is_volume']} open={rep['open_edges']} nonmanifold={rep['nonmanifold_edges']} "
              f"inconsistent={rep['inconsistent_edges']} neg_vol_comps={rep['negative_volume_components']} "
              f"degenerate={rep['degenerate_faces']} comps={rep['components']} "
              f"min_clear={rep['min_clearance_mm']}mm mass={phys['mass_kg']}kg colliders={phys['collider_count']}")
        for r in rules:
            print(f"    {'ok ' if r[1] else 'BAD'} {r[0]}  ({r[2]})")
        for w in rep['warnings']:
            print('    warning:', w)
    focus_v = np.concatenate([p.mesh.v for p in parts])
    lo, hi = focus_v.min(0), focus_v.max(0)
    c = (lo + hi) / 2
    focus = {'center': c.round(5).tolist(), 'radius': float(np.linalg.norm(hi - lo) / 2)}
    section = {'point': c.round(5).tolist(), 'normal': K.SKEL[parts[0].orient].y.round(5).tolist()}
    glb = os.path.join(HERE, 'out', 'preview', name + '.glb')
    K.export_preview_glb(preview_parts, glb, focus=focus, section=section, label=name)
    with open(os.path.join(HERE, 'out', 'reports', name + '.json'), 'w') as fh:
        json.dump(report, fh, indent=1, default=float)
    if render:
        png = os.path.join(HERE, 'out', 'preview', name + '.png')
        r = subprocess.run(['node', os.path.join(HERE, 'preview.js'), glb, png], capture_output=True, text=True)
        print('preview:', png if r.returncode == 0 else 'FAILED')
        if r.stdout.strip():
            print(r.stdout.strip())
        if r.stderr.strip():
            print(r.stderr.strip()[-2000:])
    print('RESULT:', 'PASS' if all_ok else 'FAIL')
    sys.exit(0 if all_ok else 1)


if __name__ == '__main__':
    main()
