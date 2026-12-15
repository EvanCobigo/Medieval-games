# PROTOTYPE - NOT FOR PRODUCTION
"""python3 extract_clips.py site/knight.glb out/knight/clips10.json -- the baked clips back out of a GLB,
in the form export_rts.py takes, so the mesh can be re-exported without re-baking (bones unchanged)."""
import json, struct, sys, numpy as np
src, dst = sys.argv[1], sys.argv[2]
glb = open(src, 'rb').read()
off = 12; doc = None; binc = b''
while off < len(glb):
    n, kind = struct.unpack_from('<II', glb, off); ch = glb[off+8:off+8+n]
    if kind == 0x4E4F534A: doc = json.loads(ch)
    else: binc = ch
    off += 8 + n
NC = {'SCALAR':1,'VEC3':3,'VEC4':4}
def acc(i):
    a = doc['accessors'][i]; bv = doc['bufferViews'][a['bufferView']]
    k = NC[a['type']]; o = bv.get('byteOffset',0) + a.get('byteOffset',0)
    return np.frombuffer(binc, np.float32, a['count']*k, o).reshape(a['count'], k)
out = []
for an in doc['animations']:
    tracks = {}; times = None
    for ch in an['channels']:
        s = an['samplers'][ch['sampler']]
        t = acc(s['input'])[:,0]; times = t
        nm = doc['nodes'][ch['target']['node']]['name']
        key = 'r' if ch['target']['path'] == 'rotation' else 't'
        tracks.setdefault(nm, {})[key] = acc(s['output']).tolist()
    fps = round((len(times)-1)/times[-1]) if len(times) > 1 else 30
    out.append({'name': an['name'], 'fps': fps, 'frames': len(times), 'tracks': tracks, 'extras': an.get('extras', {})})
json.dump(out, open(dst, 'w'))
print([(a['name'], a['frames'], a['fps']) for a in out])
