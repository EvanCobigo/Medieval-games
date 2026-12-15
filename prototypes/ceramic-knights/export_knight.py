# PROTOTYPE - NOT FOR PRODUCTION
"""Export the game-ready knight: armour + fists + sword on prop_sword + IK bones (+ baked clips).

    python3 export_knight.py [clips.json]

Writes out/knight/knight.glb (and site/knight.glb for the viewer).
"""
import importlib.util
import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'pylib'))
sys.path.insert(0, HERE)
import armorkit as K  # noqa: E402
import rigkit  # noqa: E402
import restyle  # noqa: E402
from assemble import MODULES, load  # noqa: E402


def load_sword():
    spec = importlib.util.spec_from_file_location('prop_sword_mod', os.path.join(HERE, 'props', 'sword.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.build()


def main():
    clips = None
    if len(sys.argv) > 1:
        with open(sys.argv[1]) as fh:
            clips = json.load(fh)
    pieces = restyle.pieces()
    sword = restyle.sword_lowpoly(load_sword())
    out = os.path.join(HERE, 'out', 'knight', 'knight.glb')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    extras = {'title': 'Ceramic knight, rigged (stocky, low-poly)', 'height_m': round(restyle.height(), 3), 'up': '+Y', 'forward': '+Z', 'left': '+X',
              'rest_pose': 'A-pose, arms 45 deg down, sword in the right hand',
              'grip': 'sword axes in hand frame Xs=-Xh, Ys=Zh, Zs=Yh; grip axis through hand-local (0,0.065,0)',
              'clips': [c['name'] for c in clips] if clips else [],
              'torso_hull': restyle.torso_hull(pieces)}
    manifest, sword_ex = rigkit.export_knight(pieces, sword, out, animations=clips, scene_extras=extras)
    shutil.copy(out, os.path.join(HERE, 'site', 'knight.glb'))
    print('height', round(restyle.height(), 3), 'armor tris', sum(p.mesh.tris for p in pieces))
    print('wrote', out, os.path.getsize(out) // 1024, 'KB', 'sword tris', sword_ex['tris'],
          'sword mass', sword_ex['physics']['mass_kg'], 'clips', len(clips or []))


if __name__ == '__main__':
    main()
