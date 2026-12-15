# PROTOTYPE - NOT FOR PRODUCTION
"""Concatenate site/src/shell.html and site/src/NN_*.js into site/index.html."""
import glob
import os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'site', 'src')
shell = open(os.path.join(SRC, 'shell.html')).read()
parts = []
for p in sorted(glob.glob(os.path.join(SRC, '[0-9][0-9]_*.js')) + glob.glob(os.path.join(SRC, '[0-9][0-9][a-z]_*.js'))):
    parts.append(open(p).read())
js = '\n'.join(parts)
assert '</script' not in js.lower(), 'script close tag inside JS'
out = shell.replace('/*SCRIPT*/', js)
open(os.path.join(HERE, 'site', 'index.html'), 'w').write(out)
print('site/index.html', len(out) // 1024, 'KB', sum(s.count('\n') for s in parts), 'JS lines')

# the artifact host serves .json but not .glb: write the model as a glTF JSON document with its
# buffer embedded, which the page repacks into a GLB in memory (see 19_app.js, loadKnight)
import base64, json, struct
glb = open(os.path.join(HERE, 'site', 'knight.glb'), 'rb').read()
magic, ver, total = struct.unpack_from('<III', glb, 0)
assert magic == 0x46546C67 and ver == 2 and total == len(glb)
off, doc, binc = 12, None, b''
while off < total:
    n, kind = struct.unpack_from('<II', glb, off)
    chunk = glb[off + 8: off + 8 + n]
    if kind == 0x4E4F534A: doc = json.loads(chunk.decode('utf8'))
    elif kind == 0x004E4942: binc = chunk
    off += 8 + n
doc['buffers'][0]['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(binc).decode('ascii')
txt = json.dumps(doc, separators=(',', ':'))
open(os.path.join(HERE, 'site', 'knight.json'), 'w').write(txt)
print('site/knight.json', len(txt) // 1024, 'KB from', len(glb) // 1024, 'KB of GLB')
