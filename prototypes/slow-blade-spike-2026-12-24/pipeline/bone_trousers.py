"""PROTOTYPE - NOT FOR PRODUCTION
Bone's loose trousers: four flat linen pieces sewn round the legs, gathered at the waist and bound at the shin, then
carried into the fighting stance. Writes work/sim_trousers.npz."""
import sys, time
from bone_sim import *
h = float(sys.argv[1]) if len(sys.argv) > 1 else 0.010; TAG = sys.argv[2] if len(sys.argv) > 2 else 'trousers'
body = Body(1); M = poses(); T0 = M['tpose']; RD = M['ready']; UM = .30; VC, V0, V1 = .81, .24, 1.05
wid = lambda v: np.interp(v, [.24, .50, .70, .81, 1.05], [.232, .262, .292, .295, .285])      # flat width of one leg
xin = lambda v: np.interp(v, [.24, .60, .81, 1.05], [.062, .030, 0, 0]); xout = lambda v: np.interp(v, [.24, .50, .81, 1.05], [.302, .285, .295, .285])


def piece(side, face):
    s = 1 if side == 'L' else -1; f = 1 if face == 'f' else -1
    warp = lambda u, v: (s * np.abs(u) / UM * wid(v), v)
    def place(u, v): a = np.abs(u) / UM; return np.stack([s * (xin(v) + a * (xout(v) - xin(v))), v, .02 + f * np.interp(v, [.24, .5, .75, 1.05], [.10, .115, .14, .15]) * (1 - .25 * np.abs(2 * a - 1) ** 3)], 1)
    p = Panel(face + side, 0, UM, V0, V1, h, None, warp, place)
    if s < 0: p.F = p.F[:, ::-1]
    if normals(p.x, p.F)[:, 2].mean() * f < 0: p.F = p.F[:, ::-1]
    return p


G = Garment([piece(s, f) for f in 'fb' for s in 'LR']); e = h * .4
for s in 'LR': G.seam('f' + s, lambda u, v: u > UM - e, 'b' + s, lambda u, v: u > UM - e); G.seam('f' + s, lambda u, v: (u < e) & (v < VC + e), 'b' + s, lambda u, v: (u < e) & (v < VC + e))
for f in 'fb': G.seam(f + 'L', lambda u, v: (u < e) & (v > VC - e), f + 'R', lambda u, v: (u < e) & (v > VC - e))
kw = dict(dens=.32, bend=5e-5, shear=3e-4, thick=.004, layer=.0065); t0 = time.time(); c = G.cloth(**kw); b0 = body.pose(T0); print('verts', len(c.x), 'seam pairs', len(c.S)); c.drag = 6; s0 = c.sL.copy()
for f in range(26): c.sL = s0 * max(0, 1 - (f + 1) / 20); c.step(b0, b0, g=-1., nsub=12, selfcol=False, vmax=1.5)
print('sewn, widest gap', np.linalg.norm(c.x[c.S[:, 0]] - c.x[c.S[:, 1]], axis=1).max().round(4), round(time.time() - t0, 1))
c, lab = G.weld(c, **kw); uv = np.zeros((len(c.x), 2)); uv[lab] = G.uv0; pid = np.zeros(len(c.x), int); pid[lab] = G.pid; face = np.where(pid < 2, 1, -1); side = np.where(pid % 2 == 0, 1, -1)
dom = body.W.argmax(1); rng = np.random.default_rng(8); wob = wobble(rng); band = []; target = []
rows = np.where(uv[:, 1] > V1 - .045)[0]; hip = np.isin(dom, [I[k] for k in ('pelvis', 'spine1', 'spine2', 'thighL', 'thighR')])
R0, ax, rf, o = ring(b0[0][hip], np.array([0, 1.03, .035]), [0, 1, 0], [0, 0, 1]); a = uv[rows, 0] / UM; ph = side[rows] * np.where(face[rows] > 0, a * np.pi / 2, np.pi - a * np.pi / 2); r = R0(ph) + .0045 + wob(ph, .003, 15)
band.append(rows); target.append(np.array([0, 0, .035]) + np.c_[r * np.sin(ph), 1.055 + (uv[rows, 1] - V1), r * np.cos(ph)])
for sg, sd in ((-1, 'R'), (1, 'L')):
    rows = np.where((uv[:, 1] < V0 + .042) & (side == sg))[0]; m = np.isin(dom, [I[k + sd] for k in ('shin', 'shinTw')]); y = .318 + (uv[rows, 1] - V0)
    cen = lambda yy: J['shin' + sd] + (J['foot' + sd] - J['shin' + sd]) * ((J['shin' + sd][1] - yy) / (J['shin' + sd][1] - J['foot' + sd][1]))[:, None]; C = cen(y); C[:, 2] -= .008
    R1, ax, rf, o = ring(b0[0][m], cen(np.array([.335]))[0] - [0, 0, .008], [0, 1, 0], [0, 0, 1]); a = uv[rows, 0] / UM; ph = np.where(face[rows] > 0, (a - .5) * np.pi, np.pi - (a - .5) * np.pi) * sg; r = R1(ph) + .0045 + wob(ph, .003, 8)
    band.append(rows); target.append(np.c_[C[:, 0] + r * np.sin(ph), y, C[:, 2] + r * np.cos(ph)])
bi = np.concatenate(band); tg = np.concatenate(target); inb = np.zeros(len(c.x), bool); inb[bi] = True; x1 = c.x.copy(); x1[bi] = tg; e2 = inb[c.E].all(1); Lt = np.linalg.norm(x1[c.E[:, 0]] - x1[c.E[:, 1]], axis=1); c.set_pins(bi); a0 = c.x[bi].copy(); c.drag = 3
for f in range(34): t = smooth(0, 1, (f + 1) / 34); c.L[e2] = c.L0[e2] * (1 - t) + Lt[e2] * t; c.step(b0, b0, pinb=a0 + (tg - a0) * t, g=-6, nsub=16)
print('gathered', round(time.time() - t0, 1)); Wb = weights_near(unskin(c.x[bi], weights_near(c.x[bi], type('o', (), dict(v=b0[0], W=body.W))), T0), body); pr = unskin(c.x[bi], Wb, T0); p0 = b0
for f in range(70): t = smooth(0, 1, (f + 1) / 70); m = mix_pose(T0, RD, t); p1 = body.pose(m); c.step(p0, p1, pinb=skin(pr, Wb, m), nsub=18); p0 = p1
bR = body.pose(RD)
for f in range(110): c.drag = 2 + 10 * smooth(50, 110, f); c.step(bR, bR, nsub=20)
print('settled', round(time.time() - t0, 1), 'speed', np.abs(c.v).max().round(3))
np.savez_compressed(OUT + f'sim_{TAG}.npz', x=c.x, F=c.F, lab=lab, uv0=G.uv0, P=G.P, pid=G.pid, Fp=G.F, band=bi, h=h)
