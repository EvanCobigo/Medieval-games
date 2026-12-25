"""PROTOTYPE - NOT FOR PRODUCTION
Downloads the CC0 scans the hall uses (Poly Haven, https://polyhaven.com/license) into a folder of their own.
  python -I hall_fetch.py <folder>"""
import json, os, sys, urllib.request
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
SETS = {'hangar_concrete_floor': 'black stone', 'brushed_concrete_03': 'tooled black stone', 'scuffed_cement': 'pale floor', 'concrete_floor_worn_001': 'scratches of the pale floor', 'grey_plaster_02': 'pits and stains'}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=55).read()
for a, use in SETS.items():
    d = json.loads(get('https://api.polyhaven.com/files/' + a)); got = []
    for k in ('Diffuse', 'nor_gl', 'Rough', 'AO', 'Displacement'):
        f = d[k]['2k'].get('jpg') or d[k]['2k']['png']; p = os.path.join(out, os.path.basename(f['url']))
        if not os.path.exists(p) or os.path.getsize(p) != f['size']: open(p, 'wb').write(get(f['url']))
        got.append((k, os.path.getsize(p)))
    print(a, use, got, flush=True)
open(os.path.join(out, 'LICENCE.txt'), 'w').write('CC0 1.0 (public domain), Poly Haven: https://polyhaven.com/license\n' + '\n'.join('https://polyhaven.com/a/' + a for a in SETS) + '\n')
