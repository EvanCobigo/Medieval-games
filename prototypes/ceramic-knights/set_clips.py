# PROTOTYPE - NOT FOR PRODUCTION
"""Put baked clips into site/knight.glb without rebuilding its mesh.

python3 set_clips.py clips.json [--keep b_walk,...]

The mesh in site/knight.glb (reshaped helm, bare mannequin head, arms under the pauldrons) was
recovered from the published page on 2026-12-23: the Python that generated it was never committed, so
export_rts.py would put the older mesh back. --keep leaves those clips as they are in the file.
"""
import json
import os
import struct
import sys
import numpy as np

GLB = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'site', 'knight.glb')


def load(path):
    b = open(path, 'rb').read()
    assert struct.unpack_from('<I', b)[0] == 0x46546C67
    n = struct.unpack_from('<I', b, 12)[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def main():
    keep = sys.argv[sys.argv.index('--keep') + 1].split(',') if '--keep' in sys.argv else []
    clips = json.load(open(sys.argv[1]))
    j, old = load(GLB)
    node = {n.get('name'): i for i, n in enumerate(j['nodes'])}
    olda, oldv = j['accessors'], j['bufferViews']
    kept = {a['name']: a for a in j['animations'] if a['name'] in keep}
    used = set()
    for m in j['meshes']:
        for p in m['primitives']:
            used |= set(p['attributes'].values()) | ({p['indices']} if 'indices' in p else set())
    used |= {s['inverseBindMatrices'] for s in j['skins']}
    acc, views, out, amap, vmap = [], [], bytearray(), {}, {}

    def view(data, **kw):
        out.extend(b'\0' * (-len(out) % 4))
        views.append(dict(buffer=0, byteOffset=len(out), byteLength=len(data), **kw))
        out.extend(data)
        return len(views) - 1

    def carry(i):   # an accessor of the old file, with its bytes
        if i not in amap:
            a = dict(olda[i]); v = oldv[a['bufferView']]
            if a['bufferView'] not in vmap:
                o = v.get('byteOffset', 0)
                vmap[a['bufferView']] = view(old[o:o + v['byteLength']], **{k: v[k] for k in ('target', 'byteStride') if k in v})
            a['bufferView'] = vmap[a['bufferView']]; acc.append(a); amap[i] = len(acc) - 1
        return amap[i]

    def add(x, kind, **kw):
        x = np.asarray(x, np.float32)
        acc.append(dict(bufferView=view(x.tobytes()), componentType=5126, count=len(x), type=kind, **kw))
        return len(acc) - 1

    for i in sorted(used): carry(i)
    for m in j['meshes']:
        for p in m['primitives']:
            p['attributes'] = {k: amap[v] for k, v in p['attributes'].items()}
            if 'indices' in p: p['indices'] = amap[p['indices']]
    for s in j['skins']: s['inverseBindMatrices'] = amap[s['inverseBindMatrices']]
    anims = []
    for c in clips:
        if c['name'] in kept:
            a = kept[c['name']]
            for s in a['samplers']: s['input'], s['output'] = carry(s['input']), carry(s['output'])
            anims.append(a); continue
        t = np.arange(c['frames'], dtype=np.float32) / c['fps']
        tin = add(t.reshape(-1, 1), 'SCALAR', min=[0.0], max=[float(t[-1])])
        S, C = [], []
        for bone, tr in c['tracks'].items():
            if bone not in node: continue
            for k, path, kind in (('r', 'rotation', 'VEC4'), ('t', 'translation', 'VEC3')):
                if k not in tr: continue
                x = np.asarray(tr[k], np.float32)
                if k == 'r':
                    for i in range(1, len(x)):   # quaternion signs kept continuous
                        if np.dot(x[i], x[i - 1]) < 0: x[i] = -x[i]
                S.append(dict(input=tin, output=add(x, kind), interpolation='LINEAR'))
                C.append(dict(sampler=len(S) - 1, target=dict(node=node[bone], path=path)))
        anims.append(dict(name=c['name'], samplers=S, channels=C, extras=c.get('extras', {})))
    out.extend(b'\0' * (-len(out) % 4))
    j.update(accessors=acc, bufferViews=views, animations=anims, buffers=[dict(byteLength=len(out))])
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    with open(GLB, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(out), 0x004E4942) + out)
    print(GLB, os.path.getsize(GLB) // 1024, 'KB', len(anims), 'clips, kept', sorted(kept))


if __name__ == '__main__':
    main()
