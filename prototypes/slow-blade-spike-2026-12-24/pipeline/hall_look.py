"""PROTOTYPE - NOT FOR PRODUCTION
Pictures of the real blocks straight from Cycles: the photograph the game is measured against.
  python hall_look.py side|high|low|door|up [spp] [width]"""
import sys, time; from hall_scene import *
from PIL import Image
VIEW = {'side': ((0, 1.15, 4.3), (0, .95, 0), 30), 'high': ((2.2, 3.7, 5.2), (0, .75, 0), 30), 'low': ((-3.5, .5, 3.5), (1, 2.2, -2), 45), 'door': (None, None, 40), 'up': ((0, 1.2, 4), (0, 6, -2), 70), 'tier': ((0, 1.3, 3.), (0, .9, -8), 24)}
if __name__ == '__main__':
    v = sys.argv[1]; spp = int(sys.argv[2]) if len(sys.argv) > 2 else 24; w = int(sys.argv[3]) if len(sys.argv) > 3 else 960
    sc = reset(3); st = diffuse('stone', G and .095); ms = []
    for j in range(G.NB): kd = G.kind_of(j); vs = G.VARIANTS[kd]; ms.append(G.turn(G.module(kd, vs[(j // 2) % len(vs)]), G.bay_angle(j)))
    for j in range(G.NB): ms.append(G.turn(G.pier(G.PIERS[(j * 5) % 3]), G.bay_angle(j) + G.DA / 2))
    mesh('blocks', G.join(ms), st); mesh('vault', G.join([G.vault(), G.oculus()]), st); mesh('floor', G.floor_disc(), floor_mat())
    dr = G.Mesh(); G.p_leaf().smooth(dr, .7, .7); mesh('leaf', G.turn(dr.done(), G.bay_angle(G.DOOR)), diffuse('iron', .05)); lamps(sc)
    d = np.load('/tmp/claude-0/s/994392000619/scratchpad/swarm/kit/base_bone.npz'); q = d['faces']; T = np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]; fig = diffuse('fig', .3)
    for x, s in ((-.6, 1), (.6, -1)): mesh('fig', dict(P=np.c_[x + s * d['v'][:, 2], d['v'][:, 1], -s * d['v'][:, 0]], T=T), fig, smooth=False)
    robe = diffuse('robe', .06); a = np.linspace(0, G.TAU, 13)[:-1]; pr = [(0, .34), (.6, .27), (1.2, .26), (1.42, .2), (1.5, .11), (1.62, .13), (1.76, .1), (1.82, .0)]; P = np.array([[(r * np.cos(t), y, r * .8 * np.sin(t)) for t in a] for y, r in pr]).reshape(-1, 3); T = np.array([[(i * 12 + k, (i + 1) * 12 + k, (i + 1) * 12 + (k + 1) % 12), (i * 12 + k, (i + 1) * 12 + (k + 1) % 12, i * 12 + (k + 1) % 12)] for i in range(7) for k in range(12)]).reshape(-1, 3)
    for w_ in G.crowd(): c, s = math.cos(w_['a']), math.sin(w_['a']); mesh('r', dict(P=np.c_[w_['r'] * c + P[:, 0] * w_['s'], w_['y'] + P[:, 1] * w_['s'], w_['r'] * s + P[:, 2] * w_['s']], T=T), robe, smooth=False)
    if v == 'door': a = G.bay_angle(G.DOOR); VIEW['door'] = ((-math.cos(a) * 3, 1.5, -math.sin(a) * 3), (math.cos(a) * 9, 2.4, math.sin(a) * 9), 40)
    camera(sc, *VIEW[v], w, w * 9 // 16); t = time.time(); im = render(sc, f'/tmp/claude-0/s/994392000619/scratchpad/swarm/hall/work/look_{v}.exr', spp); print(v, round(time.time() - t, 1), 's', 'mean', im.mean())
    np.save(f'/tmp/claude-0/s/994392000619/scratchpad/swarm/hall/work/look_{v}.npy', im.astype(np.float16)); ev = float(sys.argv[4]) if len(sys.argv) > 4 else 0
    Image.fromarray(tonemap(im, ev)).save(f'/tmp/claude-0/s/994392000619/scratchpad/swarm/hall/work/look_{v}.png')
