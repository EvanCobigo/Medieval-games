# PROTOTYPE - NOT FOR PRODUCTION
"""Export the RTS knight: python3 export_rts.py [clips.json]"""
import json, os, shutil, sys
import numpy as np
import armorkit as K
import rigkit
import restyle
import rts

HERE = os.path.dirname(os.path.abspath(__file__))


def main():
    clips = None
    if len(sys.argv) > 1:
        with open(sys.argv[1]) as fh:
            clips = json.load(fh)
    pieces = rts.pieces()
    sword = rts.sword()
    out = os.path.join(HERE, 'out', 'knight', 'knight.glb')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    extras = {'title': 'Ceramic knight, rigged (RTS low-poly)', 'height_m': round(restyle.height(), 3), 'up': '+Y',
              'forward': '+Z', 'left': '+X', 'rest_pose': 'A-pose, arms 45 deg down, sword in the right hand',
              'grip': 'sword axes in hand frame Xs=-Xh, Ys=Zh, Zs=Yh; grip axis through hand-local (0,0.065,0)',
              'clips': [c['name'] for c in clips] if clips else [],
              'house_mask': 'COLOR_0.a = 1 on house-coloured faces (material cloth)',
              'torso_hull': rts.torso_hull()}
    manifest, sword_ex = rigkit.export_knight(pieces, sword, out, animations=clips, scene_extras=extras)
    shutil.copy(out, os.path.join(HERE, 'site', 'knight.glb'))
    rep = rts.tri_report(pieces, sword, rigkit.underlayer())
    print(json.dumps(rep))
    print('masses', {m['armor_part']: m['physics']['mass_kg'] for m in manifest}, 'sword', sword_ex['physics']['mass_kg'])
    print('wrote', out, os.path.getsize(out) // 1024, 'KB clips', len(clips or []))


if __name__ == '__main__':
    main()
