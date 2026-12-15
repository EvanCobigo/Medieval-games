# PROTOTYPE - NOT FOR PRODUCTION
"""Test build for the Battle mode: site/src -> out/battle/index.html (leaves site/ alone)."""
import glob, os
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'site', 'src')
shell = open(os.path.join(SRC, 'shell.html')).read()
js = '\n'.join(open(p).read() for p in sorted(glob.glob(os.path.join(SRC, '[0-9][0-9]_*.js')) + glob.glob(os.path.join(SRC, '[0-9][0-9][a-z]_*.js'))))
assert '</script' not in js.lower()
os.makedirs(os.path.join(HERE, 'out', 'battle'), exist_ok=True)
open(os.path.join(HERE, 'out', 'battle', 'index.html'), 'w').write(shell.replace('/*SCRIPT*/', js))
print('out/battle/index.html', len(js) // 1024, 'KB of JS')
