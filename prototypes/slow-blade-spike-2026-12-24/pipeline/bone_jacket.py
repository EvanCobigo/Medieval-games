"""PROTOTYPE - NOT FOR PRODUCTION
Bone's jacket: two flat T-cut linen sheets sewn round the body with level arms, gathered under the sash and under the
forearm wraps, then carried into the fighting stance and left to settle. Writes work/sim_jacket.npz."""
import sys, time
from bone_sim import *
h = float(sys.argv[1]) if len(sys.argv) > 1 else 0.010; TAG = sys.argv[2] if len(sys.argv) > 2 else 'jacket'
body = Body(1); M = poses(); T0 = M['tpose']; RD = M['ready']; REST = M['rest']
W2, HS, US = .27, .21, .60          # half body width, sleeve depth at the shoulder, sleeve end
HEM = -.57; Y0 = 1.512; NW, ND = .08, .12


def taper(u): return 1 - .27 * smooth(W2, US, np.abs(u))
def keep(front):
    def f(u, v):
        k = (np.abs(u) <= W2 + 1e-6) | (v >= -HS - 1e-6)
        if front: k &= ~((np.abs(u) < NW * np.clip(1 + v / ND, 0, 1) - 1e-6))
        else: k &= ~((np.abs(u) < NW - 1e-6) & (v > -.018))
        return k
    return f
def warp(u, v): return u, v * np.where(np.abs(u) > W2, taper(u), 1.0)
def place(s):
    def f(u, v):
        a = smooth(.16, .34, np.abs(u)); z = (.175 if s > 0 else -.125) * (1 - a) + (.035 + s * .075) * a
        return np.stack([u, Y0 + v * np.where(np.abs(u) > W2, taper(u), 1.0), z], 1)
    return f


F = Panel('front', -US, US, HEM, 0, h, keep(True), warp, place(1)); K = Panel('back', -US, US, HEM, 0, h, keep(False), warp, place(-1), flip=True)
if normals(F.x, F.F)[:, 2].mean() < 0: F.F = F.F[:, ::-1]; K.F = K.F[:, ::-1]
G = Garment([F, K]); eps = 1e-6
G.seam('front', lambda u, v: (v > -eps) & (np.abs(u) >= NW - eps), 'back', lambda u, v: (v > -eps) & (np.abs(u) >= NW - eps))
G.seam('front', lambda u, v: (np.abs(v + HS) < h * .4) & (np.abs(u) >= W2 - eps), 'back', lambda u, v: (np.abs(v + HS) < h * .4) & (np.abs(u) >= W2 - eps))
G.seam('front', lambda u, v: (np.abs(np.abs(u) - W2) < h * .4) & (v < -HS - h * .5), 'back', lambda u, v: (np.abs(np.abs(u) - W2) < h * .4) & (v < -HS - h * .5))
kw = dict(dens=.32, bend=5e-5, shear=3e-4, thick=.005, layer=.0065)
t0 = time.time(); c = G.cloth(**kw); b0 = body.pose(T0); print('verts', len(c.x), 'edges', len(c.E), 'bends', len(c.B), 'seam pairs', len(c.S)); c.drag = 6
s0 = c.sL.copy()
for f in range(26): c.sL = s0 * max(0, 1 - (f + 1) / 20); c.step(b0, b0, g=-1.5, nsub=12, selfcol=False, vmax=1.5)
gap = np.linalg.norm(c.x[c.S[:, 0]] - c.x[c.S[:, 1]], axis=1); print('sewn, widest gap', gap.max().round(4), 't', round(time.time() - t0, 1))
c, lab = G.weld(c, **kw); c.drag = 3; uv = np.zeros((len(c.x), 2)); uv[lab] = G.uv0; isf = np.zeros(len(c.x)); isf[lab] = G.pid
# ---- bands: rings of the body the cloth is gathered to -----------------------------------------
def ring(center, axis, ref, mask, half=.012):
    """Radius of the body around an axis as a function of the angle from ref (T-pose points)."""
    v = b0[0][mask]; axis = U(axis); ref = U(ref - axis * ref.dot(axis)); o = np.cross(axis, ref); d = v - center; k = np.abs(d @ axis) < half; d = d[k]; a = np.arctan2(d @ o, d @ ref); r = np.hypot(d @ o, d @ ref)
    bins = np.linspace(-np.pi, np.pi, 37); ii = np.digitize(a, bins) - 1; rr = np.array([r[ii == q].max() if (ii == q).any() else np.nan for q in range(36)]); ok = ~np.isnan(rr); cc = (bins[:-1] + bins[1:]) / 2; rr = np.interp(cc, cc[ok], rr[ok]); rr = np.maximum(rr, (np.roll(rr, 1) + np.roll(rr, -1)) / 2)
    return lambda th: np.interp((th + np.pi) % (2 * np.pi) - np.pi, np.r_[cc - 2 * np.pi, cc, cc + 2 * np.pi], np.r_[rr, rr, rr]), axis, ref, o
dom = body.W.argmax(1); torso = np.isin(dom, [I[k] for k in ('pelvis', 'spine1', 'spine2', 'spine3', 'thighL', 'thighR')])
rng = np.random.default_rng(5); wob = lambda p, amp, n: sum(amp / (1 + .4 * q) * np.sin(p * (n + 3 * q) + rng.uniform(0, 6.28)) for q in range(3)) / 1.6
band = []; target = []
rows = np.where(uv[:, 1] < HEM + .062)[0]; sy = lambda v: 1.0 + (v - HEM)           # waist
for i in rows:
    pass
R0, ax, rf, ot = ring(np.array([0, 1.03, .035]), np.array([0, 1., 0]), np.array([0, 0, 1.]), torso)
ph = np.where(isf[rows] < .5, uv[rows, 0] / (2 * W2) * np.pi, np.pi - uv[rows, 0] / (2 * W2) * np.pi); rw = wob(ph, .0035, 17); r = R0(ph) + .007 + rw
pos = np.array([0, 0, .035]) + np.c_[r * np.sin(ph), sy(uv[rows, 1]), r * np.cos(ph)]; band.append(rows); target.append(pos)
for s, sd in ((-1, 'R'), (1, 'L')):
    el = T0[I['fore' + sd]][:, :3] @ J['fore' + sd] + T0[I['fore' + sd]][:, 3]; wr = T0[I['hand' + sd]][:, :3] @ J['hand' + sd] + T0[I['hand' + sd]][:, 3]; axis = U(wr - el); arm = np.isin(dom, [I[k + sd] for k in ('fore', 'foreTw')])
    rows = np.where(s * uv[:, 0] > US - .042)[0]; d = .098 + (s * uv[rows, 0] - US)
    R1, ax, rf, ot = ring(el + axis * .085, axis, np.array([0, 1., 0]), arm); vv = np.clip(-uv[rows, 1] / HS, 0, 1); sgn = np.where(isf[rows] < .5, 1, -1); ph = vv * np.pi * sgn
    fr = np.array([0, 0, 1.]); fr = U(fr - axis * fr.dot(axis)); up = U(np.array([0, 1., 0]) - axis * axis[1]); r = R1(np.arctan2(np.sin(ph) * (fr @ ot), np.cos(ph))) + .006 + wob(ph, .0028, 7)
    band.append(rows); target.append(el + axis * d[:, None] + np.cos(ph)[:, None] * r[:, None] * up + np.sin(ph)[:, None] * r[:, None] * fr)
bi = np.concatenate(band); tg = np.concatenate(target); inb = np.zeros(len(c.x), bool); inb[bi] = True
# gathered rows are really shorter there: rest lengths follow the target ring
x1 = c.x.copy(); x1[bi] = tg; e2 = inb[c.E].all(1); Lt = np.linalg.norm(x1[c.E[:, 0]] - x1[c.E[:, 1]], axis=1)
c.set_pins(bi); a0 = c.x[bi].copy(); N1 = 34
for f in range(N1):
    t = smooth(0, 1, (f + 1) / N1); c.L[e2] = c.L0[e2] * (1 - t) + Lt[e2] * t; c.step(b0, b0, pinb=a0 + (tg - a0) * t, g=-6, nsub=16)
print('gathered', round(time.time() - t0, 1))
np.savez_compressed(OUT + f'sim_{TAG}_t.npz', x=c.x, F=c.F)
# pins ride on the body from here
Wb = weights_near(unskin(c.x[bi], weights_near(c.x[bi], type('o', (), dict(v=b0[0], W=body.W))), T0), body); pr = unskin(c.x[bi], Wb, T0)
N2 = 70; p0 = b0
for f in range(N2):
    t = smooth(0, 1, (f + 1) / N2); m = mix_pose(T0, RD, t); p1 = body.pose(m); c.drag = 3; c.step(p0, p1, pinb=skin(pr, Wb, m), nsub=18); p0 = p1
print('in stance', round(time.time() - t0, 1)); bR = body.pose(RD)
for f in range(110): c.drag = 2 + 10 * smooth(50, 110, f); c.step(bR, bR, nsub=20)
print('settled', round(time.time() - t0, 1), 'speed', np.abs(c.v).max().round(3))
np.savez_compressed(OUT + f'sim_{TAG}.npz', x=c.x, F=c.F, lab=lab, uv0=G.uv0, P=G.P, pid=G.pid, Fp=G.F, band=bi, h=h)
