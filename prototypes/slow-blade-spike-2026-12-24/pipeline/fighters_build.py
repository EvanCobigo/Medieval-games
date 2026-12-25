"""PROTOTYPE - NOT FOR PRODUCTION
Builds both clothed fighters from the shared bodies, the sewn garments and the material tiles.
  python fighters_build.py bone|ink <out.js>"""
import sys, os
S = '/tmp/claude-0/s/994392000619/scratchpad/swarm/'
sys.path[:0] = [S + 'kit', S + 'fighter-bone/g/pipeline']
import numpy as np, json
from PIL import Image, ImageFilter, ImageDraw
from scipy.ndimage import gaussian_filter, gaussian_filter1d, maximum_filter1d
import bone_lib as L
from bone_lib import subdivide, normals, tris, weights_near, unskin, top4, U, smooth, edges, adjacency, relax, compact
from pack import Pack
import bpy
from mathutils.bvhtree import BVHTree
from mathutils import Vector
nm, out = sys.argv[1], sys.argv[2]; BONE = nm == 'bone'; rng = np.random.default_rng(5 if BONE else 9)
Z = {k: np.load(S + f'kit/base_{k}.npz') for k in ('bone', 'ink')}; B = Z[nm]
N = [str(x) for x in B['names']]; I = {n: i for i, n in enumerate(N)}; J = {n: B['heads'][i].astype(float) for n, i in I.items()}
BV = B['v'].astype(float); BF = B['faces']; BUV = B['uv'].astype(float); FUV = B['fuv']; W = L.dense(B['wi'], B['ww']); NB = 13348; H = 1.78 if BONE else 1.86; SC = H / 1.78
dom = W.argmax(1); isin = lambda pre: np.isin(dom, [i for n, i in I.items() if any(n.startswith(p) for p in pre)])
P = Pack(out); parts = []
TS = json.load(open(S + 'fighter-runtime/work/tiles/size.json')); TILES = S + 'fighter-runtime/work/tiles/'

# ---- materials ----------------------------------------------------------------------------------
MATS = {}
def mat(key, tile, rgb, rough, metal=0.0, gain=0.5, nscale=1.0, rgain=0.25, size=None, tint=None):
    """A tiling material: colour, normal and roughness images made from one relief tile."""
    if key in MATS: return MATS[key]
    im = Image.open(TILES + tile + '.png').convert('RGB'); im = im.resize((size, size), Image.LANCZOS) if size else im; a = np.asarray(im).astype(float) / 255
    c = (a[..., 2:3] - .5) * 2; col = np.array(rgb) / 255. * (1 + gain * c); 
    if tint is not None: col = col + np.clip(-c, 0, 1) * np.array(tint) / 255.
    P.image(f'{nm}.t.{key}.c', Image.fromarray(np.clip(col * 255, 0, 255).astype(np.uint8)), q=84)
    n = (a[..., :2] - .5) * 2 * nscale; z = np.sqrt(np.clip(1 - (n ** 2).sum(-1), .05, 1)); P.image(f'{nm}.t.{key}.n', Image.fromarray(np.round((np.dstack([n[..., 0], n[..., 1], z]) * .5 + .5) * 255).clip(0, 255).astype(np.uint8)), q=90)
    orm = np.dstack([np.clip(1 + .8 * np.minimum(c[..., 0], 0), 0, 1), np.clip(rough - rgain * c[..., 0], .03, 1), np.full(c.shape[:2], metal)]); P.image(f'{nm}.t.{key}.o', Image.fromarray((orm * 255).astype(np.uint8)), q=84)
    MATS[key] = (dict(color=f'{nm}.t.{key}.c', normal=f'{nm}.t.{key}.n', orm=f'{nm}.t.{key}.o'), TS[tile][0]); return MATS[key]

def add(name, v, T, W_, kind, uv=None, key=None, maps=None, n=None, shade=None, double=False, breaks=None, split=None, meta=None):
    """v: points, T: faces, uv in metres when key is a tiling material. split: index from drawn vertex to point."""
    T = tris(T); n = normals(v, T) if n is None else n; m = dict(kind=kind)
    if key: mp, sz = MATS[key]; m['maps'] = mp; uv = uv / sz
    if maps: m['maps'] = maps
    if double: m['double'] = True
    if breaks: m['breaks'] = breaks
    m.update(meta or {}); parts.append(dict(name=name, v=v, T=T, W=W_, n=n, uv=uv, shade=np.ones(len(v)) if shade is None else shade, meta=m))

# ---- body, dense --------------------------------------------------------------------------------
def dense_body(z):
    F = z['faces']; F = F[(F < NB).all(1)]; v, F, w = subdivide(z['v'].astype(float)[:NB], F, L.dense(z['wi'], z['ww'])[:NB]); return v, F, w
bv, bF, bW = dense_body(B); bn = normals(bv, bF)
if bn[bv[:, 1].argmax()][1] < 0: bn = -bn
FLIP = normals(BV[:NB], BF[(BF < NB).all(1)])[BV[:NB, 1].argmax()][1] < 0
class BodyCloud: v = bv; W = bW
near = lambda p, k=24, allow=None: weights_near(p, BodyCloud, k=k, allow=allow)
bdom = bW.argmax(1); ball = lambda pre: np.isin(bdom, [i for n, i in I.items() if any(n.startswith(p) for p in pre)])

# ---- garments: from the stance back to rest, then onto this body --------------------------------
RD = L.poses()['ready']; b0v, b0F, b0W = dense_body(Z['bone']); posed = L.skin(b0v, b0W, RD)
def garment(tag):
    d = np.load(S + f'fighter-bone/work/sim_{tag}.npz'); x = d['x']; w = weights_near(x, type('o', (), dict(v=posed, W=b0W)))
    r = unskin(x, w, RD); w = weights_near(r, type('o', (), dict(v=b0v, W=b0W))); r = unskin(x, w, RD)
    if not BONE:
        from scipy.spatial import cKDTree
        dd, i = cKDTree(b0v).query(r, k=32); q = 1 / (dd + .01) ** 2; q /= q.sum(1, keepdims=True); r = ((bv[i] + (r[:, None] - b0v[i]) * 1.03) * q[..., None]).sum(1)
    return r, d['F'], w, d['lab'], d['P'], d['Fp'], x
def hem(v, F, W_, n, depth=.016, t=.0025):
    """Turns every open edge inwards, so sleeves and hems have a thickness."""
    E = np.concatenate([F[:, [i, (i + 1) % 4]] for i in range(4)]); s = np.sort(E, 1); u, inv, c = np.unique(s, axis=0, return_inverse=True, return_counts=True); inv = inv.reshape(-1); b = E[c[inv] == 1]
    ids = np.unique(b); cen = np.zeros((len(v), 3)); cnt = np.zeros(len(v))
    for f in F[np.isin(F, ids).any(1)]:
        o = f[~np.isin(f, ids)]
        if len(o): cen[f[np.isin(f, ids)]] += v[o].mean(0); cnt[f[np.isin(f, ids)]] += 1
    dirn = U(cen[ids] / np.maximum(cnt[ids], 1)[:, None] - v[ids]); a = v[ids] - n[ids] * t * 2; c2 = v[ids] - n[ids] * t * 2.4 + dirn * depth; m = {j: k for k, j in enumerate(ids)}; k0 = len(v); k1 = k0 + len(ids)
    q = np.array([[p[1], p[0], k0 + m[p[0]], k0 + m[p[1]]] for p in b] + [[k0 + m[p[1]], k0 + m[p[0]], k1 + m[p[0]], k1 + m[p[1]]] for p in b]); return np.concatenate([v, a, c2]), np.concatenate([F, q]), np.concatenate([W_, W_[ids], W_[ids]]), ids

solid = [(bv, bF)]
if BONE: mat('cloth', 'linen', (176, 166, 148), .86, gain=.42, tint=(20, 14, 6)); mat('cloth2', 'linen', (150, 139, 121), .88, gain=.45)
else: mat('cloth', 'wool', (30, 30, 33), .9, gain=.6); mat('cloth2', 'wool', (21, 21, 23), .92, gain=.6)
GAR = {}
for tag, key in (('jacket', 'cloth'), ('trousers', 'cloth2')):
    v, F, w, lab, Pq, Fp, x = garment(tag); n = normals(v, F); c = v.mean(0)
    if ((v - np.array([0, v[:, 1].mean(), 0])) * n)[:, [0, 2]].sum(1).mean() < 0: n = -n; F = F[:, ::-1]; Fp = Fp[:, ::-1]
    v2, F2, w2, ids = hem(v, F, w, n); solid.append((v, F)); GAR[tag] = (v, F, w)
    # panel vertices carry the uv; hem vertices take the uv of their edge
    first = np.full(len(v), -1); first[lab[::-1]] = np.arange(len(lab))[::-1]; pick = np.concatenate([lab, np.arange(len(v), len(v2))]); uvp = np.concatenate([Pq, Pq[first[ids]] + [.003, .003], Pq[first[ids]] + [.013, .013]])
    hq = F2[len(F):].copy(); f1 = first.copy(); hq = np.where(hq < len(v), f1[np.minimum(hq, len(v) - 1)], hq - len(v) + len(lab)); Fd = np.concatenate([Fp, hq]); n2 = normals(v2, F2)
    # folds: a little shade in the hollows, from how the surface bends
    A, deg = adjacency(len(v), edges(F)); lapl = ((A @ v) / deg[:, None] - v); cv = -(lapl * n).sum(1); cv = gaussian = relax(cv[:, None], A, deg, 2)[:, 0]; sh = np.clip(1 + cv * 260, .62, 1.12); sh2 = np.concatenate([sh, sh[ids] * .8, sh[ids] * .5])
    add(f'{nm}.{tag}', v2[pick], Fd, w2[pick], 'linen' if BONE else 'wool', uv=uvp, key=key, n=n2[pick], shade=sh2[pick], double=True)

# ---- wraps and plates: surfaces cast onto the dressed body ---------------------------------------
def bvh(ls): 
    vs = []; fs = []; o = 0
    for v, F in ls: vs.append(v); fs += (np.asarray(F) + o).tolist(); o += len(v)
    return BVHTree.FromPolygons([Vector(p) for p in np.concatenate(vs)], fs)
only = lambda pre: (bv, bF[ball(pre)[bF].all(1)])
def cast(tree, C, A, Fw, phi, far=.3, miss=.05):
    """Distance from each centre C[i] to the outermost surface at angle phi[j]."""
    R = np.zeros((len(C), len(phi))); 
    for i in range(len(C)):
        a = U(A[i]); f = U(Fw[i] - a * Fw[i].dot(a)); s = np.cross(a, f)
        for j, p in enumerate(phi):
            d = f * np.cos(p) + s * np.sin(p); h = tree.ray_cast(Vector(C[i] + d * far), Vector(-d), far); R[i, j] = far - h[3] if h[0] else miss
    return R
def frame(A, Fw): a = U(A); f = U(Fw - a * (Fw * a).sum(-1, keepdims=True)); return a, f, np.cross(a, f)
def tube(tree, C, A, Fw, nphi=56, off=.004, soft=(1.5, 2.), hull=3, far=.3, disp=None, taper=False):
    C, A, Fw = (np.broadcast_to(np.asarray(q, float), (len(C), 3)) for q in (C, A, Fw)); phi = np.arange(nphi) / nphi * 2 * np.pi; R = cast(tree, C, A, Fw, phi, far)
    if hull: R = maximum_filter1d(R, hull, axis=1, mode='wrap')
    R = gaussian_filter1d(gaussian_filter1d(R, soft[1], axis=1, mode='wrap'), soft[0], axis=0, mode='nearest') + off
    a, f, s = frame(A, Fw); ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    if taper: k_ = np.arange(len(R)); R = np.minimum(R, np.median(R, 1, keepdims=True) * 1.9); R *= np.sqrt(np.clip(1 - np.clip((k_ - (len(R) - 11)) / 11., 0, 1) ** 2.2, .03, 1))[:, None]
    if disp is not None: R = R + disp(ln[:, None], phi[None])
    ph = np.r_[phi, 2 * np.pi]; R = np.c_[R, R[:, :1]]; v = C[:, None] + R[..., None] * (f[:, None] * np.cos(ph)[None, :, None] + s[:, None] * np.sin(ph)[None, :, None]); m, k = R.shape
    q = np.arange(m * k).reshape(m, k); F = np.stack([q[:-1, :-1], q[:-1, 1:], q[1:, 1:], q[1:, :-1]], -1).reshape(-1, 4); uv = np.stack([ph[None] * R.mean(1, keepdims=True).mean() * np.ones((m, 1)), ln[:, None] * np.ones((1, k))], -1).reshape(-1, 2)
    v = v.reshape(-1, 3); n = normals(v, F); ng = n.reshape(m, k, 3); e = U(ng[:, 0] + ng[:, -1]); ng[:, 0] = e; ng[:, -1] = e; n = ng.reshape(-1, 3)
    if (n * (v - np.repeat(C, k, 0))).sum() < 0: F = F[:, ::-1]; n = -n
    return v, F, n, uv
def plate(tree, C, A, Fw, half, off, thick=.0035, nu=26, nv=22, sq=.62, far=.35, ridge=0., lift=0., soft=(2, 2)):
    """A rounded plate: a square net squeezed into a rounded shape, laid over what is under it, with a real edge."""
    a, b = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(-1, 1, nv)); X = a * np.sqrt(1 - sq * b * b / 2); Y = b * np.sqrt(1 - sq * a * a / 2); t = (Y + 1) / 2 * (len(C) - 1)
    C, A, Fw = (np.broadcast_to(np.asarray(q, float), (len(C), 3)) for q in (C, A, Fw)); ax, f, s = frame(A, Fw); phis = np.linspace(-half, half, 41) * 1.08; R = cast(tree, C, A, Fw, phis, far); R = maximum_filter1d(R, 5, axis=1); R = gaussian_filter(R, (soft[0], soft[1] * 2), mode='nearest')
    from scipy.ndimage import map_coordinates
    ij = [t, (X * half / 1.08 / half + 1) / 2 * 40]; r = map_coordinates(R, ij, order=1, mode='nearest') + off + ridge * np.exp(-(X / .10) ** 2) + lift * np.clip(Y, 0, 1) ** 2; r -= .003 * np.maximum(np.abs(a), np.abs(b)) ** 8
    g = lambda q: np.stack([map_coordinates(q[:, c], [t], order=1, mode='nearest') for c in range(3)], -1); cc, ff, ss = g(C), g(f), g(s); ph = X * half; dr = ff * np.cos(ph)[..., None] + ss * np.sin(ph)[..., None]
    top = cc + dr * r[..., None]; bot = cc + dr * (r - thick)[..., None]; q = np.arange(nu * nv).reshape(nv, nu); F = np.stack([q[:-1, :-1], q[:-1, 1:], q[1:, 1:], q[1:, :-1]], -1).reshape(-1, 4); rim = np.r_[q[0], q[1:, -1], q[-1, -2::-1], q[-2:0:-1, 0]]
    v = np.concatenate([top.reshape(-1, 3), bot.reshape(-1, 3)]); o = nu * nv; n = normals(v[:o], F); fl = (n * dr.reshape(-1, 3)).sum() < 0
    if fl: F = F[:, ::-1]; n = -n
    rn = np.roll(rim, -1); rq = np.stack([rim, rim + o, rn + o, rn], -1); rq = rq if not fl else rq[:, ::-1]
    # rim gets its own vertices, so the edge catches a clean line of light
    k0 = len(v); rv = np.concatenate([top.reshape(-1, 3)[rim], bot.reshape(-1, 3)[rim]]); m = len(rim); i = np.arange(m); j = (i + 1) % m; rf = np.stack([i, i + m, j + m, j], -1); rno = normals(rv, rf); ctr = top.reshape(-1, 3).mean(0)
    if (rno * (rv - ctr)).sum() < 0: rf = rf[:, ::-1]; rno = -rno
    rno[:m] = U(rno[:m] + .7 * n[rim]); u = np.stack([X * half * r.mean(), Y * .5 * np.linalg.norm(C[-1] - C[0])], -1).reshape(-1, 2) + rng.random(2)
    return np.concatenate([v, rv]), np.concatenate([F, F[:, ::-1] + o, rf + k0]), np.concatenate([n, -n, rno]), np.concatenate([u, u, u[rim], u[rim]])
rigid = lambda n, **w: np.tile(sum(np.eye(63)[I[k]] * q for k, q in w.items()), (n, 1))
line = lambda a, b, n: np.asarray(a, float) + (np.asarray(b, float) - np.asarray(a, float)) * np.linspace(0, 1, n)[:, None]
def wraps(pitch, h, jag=.0): return lambda s, ph: h * (((s / pitch + ph / (2 * np.pi)) % 1.0) ** .7) + jag * np.sin(ph * 3 + s * 60)
torso = bvh([only(['pelvis', 'spine', 'neck', 'clav', 'thigh']), GAR['jacket'][:2], GAR['trousers'][:2]])
if BONE: mat('wrap', 'linen', (196, 186, 168), .85, gain=.5, tint=(16, 11, 5)); mat('belt', 'linen', (58, 50, 42), .85, gain=.6); mat('under', 'knit', (74, 70, 64), .85, gain=.5)
else: mat('wrap', 'leather', (24, 23, 24), .48, gain=.5); mat('belt', 'leather', (30, 24, 21), .5, gain=.5); mat('under', 'knit', (20, 20, 22), .8, gain=.5)
if BONE: mat('plate', 'ceramic', (222, 218, 208), .24, gain=.22, rgain=.12, tint=(-60, -66, -74))
else: mat('plate', 'lacquer', (17, 17, 19), .34, gain=.3, rgain=.12)
kP = 'ceramic' if BONE else 'lacquer'; y = lambda q: q * SC
for sd in 'RL':
    sg = -1 if sd == 'R' else 1; A_, E_, H_ = J['arm' + sd], J['fore' + sd], J['hand' + sd]; K_, F_ = J['shin' + sd], J['foot' + sd]; TH = J['thigh' + sd]
    farm = bvh([only(['fore' + sd, 'arm' + sd])]); ax = U(H_ - E_); up = np.array([0, 1., 0])
    # forearm wrap, tucked under the sleeve, down to the wrist
    C = line(E_ + ax * .05, H_ - ax * .022, 44); v, F, n, uv = tube(farm, C, ax, up, 40, .0028, soft=(3, 2.), far=.075, disp=wraps(.024 if BONE else .05, .0022 if BONE else .0008)); allow = ball(['fore' + sd, 'hand' + sd]); add(f'{nm}.wrap.fore{sd}', v, F, near(v, 16, allow), 'linen' if BONE else 'leather', uv, 'wrap', n=n)
    # forearm guard over the wrap
    g = bvh([(v, F)]); back = np.array([sg * .8, .75, -.45]); pv = plate(g, line(E_ + ax * .085, H_ - ax * .034, 24), ax, back, 1.0, .005, ridge=.003); add(f'{nm}.guard.fore{sd}', pv[0], pv[1], rigid(len(pv[0]), **{'foreTw' + sd: .6, 'fore' + sd: .4}), kP, pv[3], 'plate', n=pv[2])
    # foot and shin: one path from under the trousers down to the ankle and out to the toes
    leg = bvh([only(['shin' + sd, 'foot' + sd, 'toe' + sd])]); toe = bv[ball(['toe' + sd])]; tip = toe[toe[:, 2].argmax()]; ft = U(np.array([J['toe' + sd][0] - F_[0], 0, J['toe' + sd][2] - F_[2]]))
    top = K_ + (F_ - K_) * .32; ank = F_ + np.array([0, .028, .006]); mid = F_ + ft * .045 + [0, -.018, 0]; end = np.array([J['toe' + sd][0], .020, J['toe' + sd][2]]) + ft * (np.dot(tip - J['toe' + sd], ft) - .008)
    pts = np.array([top, top + (ank - top) * .5, ank, mid, mid + (end - mid) * .55, end]); from scipy.interpolate import CubicSpline; tt = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; cs = CubicSpline(tt, pts); u = np.linspace(0, tt[-1], 84); C = cs(u); tg = U(cs(u, 1)); 
    fw = np.stack([ft * 1.0 + np.array([0, .0, 0]) for _ in u]); k = smooth(tt[1], tt[3], u)[:, None]; fw = ft * (1 - k) + np.array([0, 1., 0]) * k; ax2 = U(np.array([0, -1., 0]) * (1 - k) + (U(end - mid)) * k)
    v, F, n, uv = tube(leg, C, ax2, fw, 48, .0045, soft=(2.6, 2.2), hull=5, far=.12, disp=wraps(.03 if BONE else 1.0, .0022 if BONE else 0), taper=True); v[:, 1] = np.maximum(v[:, 1], .001)
    # close the toe
    m = 49; last = v[-m:]; cen = last.mean(0) + ft * .006; k0 = len(v); v = np.concatenate([v, [cen]]); cap = np.array([[k0 - m + i, k0 - m + i + 1, k0] for i in range(m - 1)]); T = np.concatenate([tris(F), cap]); n = normals(v, T); 
    if (n[:m] * (v[:m] - C[0])).sum() < 0: T = T[:, ::-1]; n = -n
    if (np.cross(v[cap[0][1]] - v[cap[0][0]], v[k0] - v[cap[0][0]]) @ ft) < 0: T[-len(cap):] = T[-len(cap):, ::-1]; n = normals(v, T)
    gn = n[:-1].reshape(-1, m, 3); e = U(gn[:, 0] + gn[:, -1]); gn[:, 0] = e; gn[:, -1] = e; n[:-1] = gn.reshape(-1, 3); uv = np.concatenate([uv, [uv[-1]]])
    allow = ball(['shin' + sd, 'foot' + sd, 'toe' + sd]); add(f'{nm}.foot{sd}', v, T, near(v, 24, allow), 'linen' if BONE else 'leather', uv, 'wrap', n=n)
    sole_y = v[:, 1] < .02
    # shin guard
    g = bvh([(v, tris(T))]); pv = plate(g, line(K_ + (F_ - K_) * .46, K_ + (F_ - K_) * .90, 24), U(F_ - K_), [sg * .12, 0, 1.], .92, .004, ridge=.003, nv=24, far=.12); add(f'{nm}.guard.shin{sd}', pv[0], pv[1], rigid(len(pv[0]), **{'shin' + sd: 1}), kP, pv[3], 'plate', n=pv[2], breaks=2 if sd == 'L' else None)
    # shoulder: three overlapping lames
    sh = bvh([only(['arm' + sd, 'clav' + sd]), GAR['jacket'][:2]]); aa = U(E_ - A_); lam = [(-.030, .035, .55), (.018, .078, .25), (.060, .120, .0)]
    if not (BONE and sd == 'R'):
        for q, (s0, s1, cl) in enumerate(lam): pv = plate(sh, line(A_ + aa * s0 * SC, A_ + aa * s1 * SC, 16), aa, [sg * .55, 1, 0.], 1.12 - .05 * q, .012 - .003 * q, nv=12, sq=.5, lift=.004); add(f'{nm}.guard.sh{sd}{q}', pv[0], pv[1], rigid(len(pv[0]), **{'clav' + sd: cl, 'arm' + sd: 1 - cl}), kP, pv[3], 'plate', n=pv[2], breaks=1 if sd == 'L' else None)
# chest: bone one plate, ink five lames
cy = np.array([0, 0, .0]); up = np.array([0, 1., 0])
if BONE: ch = [(1.21, 1.415, .92, .006, 30)]
else: ch = [(1.345 - .062 * q, 1.425 - .062 * q, .98 - .03 * q, .016 - .002 * q, 10) for q in range(4)]
for q, (y0, y1, hf, of, nv) in enumerate(ch): pv = plate(torso, line(np.array([0, y(y0), .005]), np.array([0, y(y1), .005]), nv), up, [0, 0, 1.], hf, of, nu=38, nv=nv, sq=.55, soft=(3, 2)); w = np.clip((pv[0][:, 1] / SC - 1.18) / .1, 0, 1)[:, None] * .5 + .5; add(f'{nm}.guard.chest{q}', pv[0], pv[1], rigid(len(pv[0]), spine3=1) * w + rigid(len(pv[0]), spine2=1) * (1 - w), kP, pv[3], 'plate', n=pv[2], breaks=3 if BONE or q > 1 else None)
# belt, undershirt collar
belt = lambda s, ph: .0035 * np.abs(np.sin((s + .006 * np.sin(ph * 2 + .6) + .004 * np.sin(ph * 5)) * np.pi / .021)) + .006 * np.sin(np.clip(s / (.085 * SC), 0, 1) * np.pi) ** .5
v, F, n, uv = tube(torso, line([0, y(.985), .02], [0, y(1.07), .02], 34), up, [0, 0, 1.], 96, .002, soft=(4, 2.5), hull=5, disp=belt); WB = near(v, 40, ball(['pelvis', 'spine'])); add(f'{nm}.belt', v, F, WB, 'linen' if BONE else 'leather', uv, 'belt', n=n); beltv = v
neck = bvh([only(['neck', 'head', 'spine3', 'clav', 'jaw'])]); NK = J['neck']; top = NK + (J['head'] - NK) * (.35 if BONE else .75); C = line(NK + [0, y(-.062), -.012], top + [0, 0, -.004], 26); v, F, n, uv = tube(neck, C, U(top - NK), [0, 0, 1.], 64, .0045, soft=(4, 3), hull=5, far=.105, disp=wraps(.018, .0016)); add(f'{nm}.collar', v, F, near(v, 24, ball(['neck', 'head', 'spine', 'clav'])), 'undersuit', uv, 'under', n=n)

# ---- undersuit: the body under the clothes, in knit, everywhere skin must not show ---------------
cover = isin(['pelvis', 'spine', 'clav', 'arm', 'thigh', 'neck', 'fore', 'shin'])[:NB] & (BV[:NB, 1] < NK[1] + .02) & (BV[:NB, 1] > J['footL'][1] + .1); F = BF[(BF < NB).all(1)]; fi = np.where(cover[F].all(1))[0]; F = F[fi]
v, F, w, = compact(BV[:NB], F, W[:NB]); A, deg = adjacency(len(v), edges(F)); v = relax(v, A, deg, 6, .5); n = normals(v, F) * (-1 if FLIP else 1); v = v - n * .003 * (1 - smooth(NK[1] - .05, NK[1], v[:, 1]))[:, None] + n * .001
if FLIP: F = F[:, ::-1]
uv = np.c_[np.arctan2(v[:, 0], v[:, 2]) * .15, v[:, 1]]; add(f'{nm}.under', v, F, w, 'undersuit', uv, 'under', n=n)

# ---- skin: head and hands ------------------------------------------------------------------------
SK = S + 'fighter-bone/mh/skins/'; src = {'bone': SK + 'young_asian_male/young_lightskinned_male_diffuse3.png', 'ink': SK + 'mindfront_skin_male_african_middleage/skin_male_african_middleage.png'}[nm]
im = Image.open(src).convert('RGB'); hd = isin(['head', 'jaw', 'neck'])[:NB] & (BV[:NB, 1] > NK[1] - .045); ha = isin(['hand', 'thumb', 'index', 'middle', 'ring', 'pinky'])[:NB]
for s in 'RL': wr = J['hand' + s]; ax = U(wr - J['fore' + s]); ha |= (isin(['foreTw' + s, 'fore' + s])[:NB] & (((BV[:NB] - wr) @ ax) > -.05))
Fa = BF[(BF < NB).all(1)]; Fu = FUV[(BF < NB).all(1)]; out_islands = []
# split the drawn texture in two boxes: the head, and the hands
AT = 2048; atlas = Image.new('RGB', (AT, AT), (120, 90, 75)); sets = []; box = [(0, 0, AT, int(AT * .72)), (0, int(AT * .72), AT, AT)]
sel = [np.where(hd[Fa].all(1))[0], np.where(ha[Fa].all(1))[0]]; SV = []; SF = []; SW = []; SU = []; SN = []; o = 0; big = np.array(im.size)
allF = Fa[np.concatenate(sel)]
for k, fs in enumerate(sel):
    uvq = BUV[Fu[fs]]; lo = uvq.reshape(-1, 2).min(0) - .003; hi = uvq.reshape(-1, 2).max(0) + .003; x0, y0, x1, y1 = box[k]; crop = im.crop((int(lo[0] * big[0]), int((1 - hi[1]) * big[1]), int(hi[0] * big[0]), int((1 - lo[1]) * big[1]))).resize((x1 - x0, y1 - y0), Image.LANCZOS); atlas.paste(crop, (x0, y0))
    f = Fa[fs]; vv, f2, ww = compact(BV[:NB], f, W[:NB]); uu, fu2 = compact(BUV, Fu[fs]); v, FF, w, FU, ue = vv, f2, ww, fu2, uu
    t = (ue - lo) / (hi - lo); ue = np.c_[(x0 + t[:, 0] * (x1 - x0)) / AT, 1 - (y1 - t[:, 1] * (y1 - y0)) / AT]
    n = normals(v, FF) * (-1 if FLIP else 1)
    # one drawn vertex per (point, uv) pair
    pr, inv = np.unique(np.c_[FF.reshape(-1), FU.reshape(-1)], axis=0, return_inverse=True); fd = inv.reshape(FF.shape); fd = fd[:, ::-1] if FLIP else fd
    SV.append(v[pr[:, 0]]); SN.append(n[pr[:, 0]]); SW.append(w[pr[:, 0]]); SU.append(ue[pr[:, 1]]); SF.append(fd + o); o += len(pr)
v = np.concatenate(SV); n = np.concatenate(SN); w = np.concatenate(SW); uv = np.concatenate(SU); F = np.concatenate(SF); hf = SF[0]; hv = v; a = np.asarray(atlas).astype(float) / 255
# a map from the texture to the place on the head, by drawing the faces small
def raster(val, faces, size=1024):
    im3 = np.zeros((size, size, val.shape[1])); mk = np.zeros((size, size), bool); px = np.c_[uv[:, 0], 1 - uv[:, 1]] * size
    for t in tris(faces):
        p = px[t]; lo = np.floor(p.min(0)).astype(int); hi = np.ceil(p.max(0)).astype(int) + 1
        if (hi - lo).max() > 200: continue
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0]) + .5, np.arange(lo[1], hi[1]) + .5); d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
        if abs(d) < 1e-9: continue
        l0 = ((p[1, 1] - p[2, 1]) * (gx - p[2, 0]) + (p[2, 0] - p[1, 0]) * (gy - p[2, 1])) / d; l1 = ((p[2, 1] - p[0, 1]) * (gx - p[2, 0]) + (p[0, 0] - p[2, 0]) * (gy - p[2, 1])) / d; l2 = 1 - l0 - l1; ok = (l0 > -.05) & (l1 > -.05) & (l2 > -.05); yy, xx = np.where(ok); X = np.clip(xx + lo[0], 0, size - 1); Y = np.clip(yy + lo[1], 0, size - 1)
        im3[Y, X] = l0[ok][:, None] * val[t[0]] + l1[ok][:, None] * val[t[1]] + l2[ok][:, None] * val[t[2]]; mk[Y, X] = True
    return im3, mk
pos, mk = raster(v, F); pos = np.asarray([np.asarray(Image.fromarray(pos[..., c].astype(np.float32)).resize((AT, AT), Image.BILINEAR)) for c in range(3)]).transpose(1, 2, 0); mk = np.asarray(Image.fromarray((mk * 255).astype(np.uint8)).resize((AT, AT))) > 200
e = J['eyeL']; ex, ey, ez = abs(e[0]), e[1], e[2]; X = np.abs(pos[..., 0]); Yy = pos[..., 1] - ey; Zz = pos[..., 2]; front = smooth(ez - .055, ez - .02, Zz) * mk
lum = a.mean(-1); hp = lum - gaussian_filter(lum, 9)
if BONE: g = a.mean(-1, keepdims=True); a = g + (a - g) * .85; a *= np.array([1.0, .97, .95])
else: a = np.clip(a * 1.35, 0, 1) ** .92
noise = gaussian_filter(rng.standard_normal((AT, AT)), 1.0); noise /= noise.std()
# cropped hair on the skull: the hairline over the brow, round the ears, down to the neck
hl = Yy + .05 * smooth(.02, .075, X) * 0; line_y = .062 - .010 * (X / .06) ** 2; hairz = smooth(-.010, .016, Yy - line_y - .0045 * gaussian_filter(rng.standard_normal((AT, AT)), 4) * 9 + .004 * noise) ; side = smooth(-.004, .022, .004 * noise + (ez - .062) - Zz + .25 * np.clip(Yy, -.1, .06)); hair = np.clip(np.maximum(hairz, side * smooth(-.075, -.045, Yy)), 0, 1) * mk * (pos[..., 1] > NK[1] + .02)
ear = gaussian_filter(((X > .072 * SC) & (np.abs(Yy + .012) < .036) & (Zz < ez - .05)).astype(float), 6); hair *= 1 - ear; strands = np.clip(.62 + .38 * noise, .25, 1.1); hc = np.array([.075, .062, .054]) if BONE else np.array([.040, .034, .031])
a = a * (1 - (hair * np.clip(.60 + .30 * noise, .15, .93))[..., None]) + (hc * (0.7 + strands[..., None] * .8)) * (hair * np.clip(.60 + .30 * noise, .15, .93))[..., None]
# brows, lash line, a day of beard
brow = np.exp(-((Yy - (.0215 + .004 * np.sin(np.clip((X - .010) / .04, 0, 1) * np.pi * .8))) / .0036) ** 2) * smooth(.010, .016, X) * (1 - smooth(.044, .054, X)) * front; a = a * (1 - (brow * np.clip(.72 + .22 * noise, 0, .95))[..., None]) + hc * (brow * np.clip(.72 + .22 * noise, 0, .95))[..., None]
rad = np.sqrt(((X - ex) / .0165) ** 2 + ((Yy + .001) / .0068) ** 2); lash = np.exp(-((rad - 1.0) / .16) ** 2) * smooth(-.006, .001, Yy) * front; a *= (1 - .6 * lash)[..., None]; sock = np.exp(-((X - ex) / .021) ** 2 - ((Yy - .002) / .014) ** 2) * front; a *= (1 - .22 * sock)[..., None]
bd = np.exp(-((Yy + .098) / .034) ** 2) * smooth(ez - .10, ez - .05, Zz) * mk; a *= (1 - (.20 if BONE else .12) * bd * np.clip(.8 + .35 * noise, 0, 1.4))[..., None]
P.image(f'{nm}.skin.c', Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)), q=90)
po = np.asarray(Image.open(TILES + 'pores.png').convert('RGB')).astype(float) / 255 - .5; rp = np.tile(po, (5, 5, 1))[:AT, :AT, :2]; fine = rng.standard_normal((AT, AT)); fine = gaussian_filter(fine, .7) / .4; hgt = hp * 7 + hair * fine * .16 + brow * fine * .2; gy, gx = np.gradient(gaussian_filter(hgt, .8)); nx = -gx * 1.1 + rp[..., 0] * .55 * (1 - hair); ny = gy * 1.1 + rp[..., 1] * .55 * (1 - hair); q = np.sqrt(1 + nx ** 2 + ny ** 2); P.image(f'{nm}.skin.n', Image.fromarray((np.dstack([nx / q, ny / q, 1 / q]) * 127.5 + 127.5).clip(0, 255).astype(np.uint8)), q=90)
tz = np.exp(-(X / .018) ** 2) * front * (Yy > -.06); rough = .56 - .13 * tz - .10 * np.exp(-((Yy + .066) / .008) ** 2 - (X / .02) ** 2) * front + .22 * hair + .05 * noise * .4; ao = np.clip(1 - .35 * sock, 0, 1); P.image(f'{nm}.skin.o', Image.fromarray((np.dstack([ao, np.clip(rough, .2, 1), np.zeros_like(ao)]) * 255).astype(np.uint8)).resize((1024, 1024)), q=86)
add(f'{nm}.skin', v, F, w, 'skin', uv=uv, maps=dict(color=f'{nm}.skin.c', normal=f'{nm}.skin.n', orm=f'{nm}.skin.o'), n=n)
if not BONE:                                                           # gloves
    hs = SF[1]; u_, inv = np.unique(hs.reshape(-1), return_inverse=True); gl = v[u_] + n[u_] * .0016; add(f'{nm}.gloves', gl, inv.reshape(hs.shape), w[u_], 'leather', uv=np.c_[gl[:, 0] + gl[:, 2] * .3, gl[:, 1]], key='wrap', n=n[u_])

# ---- eyes ----------------------------------------------------------------------------------------
sz = 512; yy, xx = np.mgrid[0:sz, 0:sz] / (sz - 1) * 2 - 1; r = np.hypot(xx, yy); th = np.arctan2(yy, xx); fib = gaussian_filter1d(gaussian_filter(rng.standard_normal((sz, 720)), (18, 1)), 1, axis=1, mode='wrap'); fib /= fib.std(); f = fib[np.clip((r * 500).astype(int), 0, sz - 1), ((th / np.pi + 1) * 359.5).astype(int)]
ir = .47; iris = np.array([.23, .30, .34] if BONE else [.20, .115, .06]); col = np.array([.80, .77, .73]) * (1 - .22 * smooth(.6, 1., r))[..., None]; ic = iris * (1 + .32 * f)[..., None] * (1 - .55 * smooth(ir * .72, ir, r))[..., None]; k = (1 - smooth(ir - .03, ir + .02, r))[..., None]; col = col * (1 - k) + ic * k; col *= smooth(.17, .20, r)[..., None] * .98 + .02
P.image(f'{nm}.eye.c', Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)), q=90); Ea = BF[(BF >= NB).all(1)]
for s in 'LR':
    f = Ea[(dom[Ea] == I['eye' + s]).all(1)]
    if not len(f): print('no eye', s); continue
    v_, f, w_ = compact(BV, f, W); c = (v_.max(0) + v_.min(0)) / 2; rr = (v_.max(0) - v_.min(0)).max() / 2; v_, f, w_ = subdivide(v_, f, w_); n_ = normals(v_, f)
    if ((v_ - c) * n_).sum() < 0: n_ = -n_; f = f[:, ::-1]
    d = v_ - c; uv_ = np.c_[d[:, 0] / (rr * 1.02) * .5 + .5, d[:, 1] / (rr * 1.02) * .5 + .5]; add(f'{nm}.eye{s}', v_, f, np.tile(np.eye(63)[I['eye' + s]], (len(v_), 1)), 'eye', uv=uv_, maps=dict(color=f'{nm}.eye.c'), n=n_); print('eye', s, len(v_), 'r', rr.round(4), 'c', c.round(3))

# ---- loose cloth: skirt panels, sash ends, ink's half cape ----------------------------------------
belt_r = bvh([(beltv, tris(tube(torso, line([0, y(.985), .02], [0, y(1.07), .02], 34), up, [0, 0, 1.], 96, .002, soft=(4, 2.5), hull=5, disp=belt)[1]))]); legs = bvh([GAR['trousers'][:2], (beltv, np.array([[0, 1, 2]]))])
def panel(id, phi0, phi1, y0, y1, nu, nv, flare, typ, key, lay=.006, taper=0., ripple=.0):
    Cc = np.array([0, y(1.0), .02]); ys = np.linspace(y(y0), y(y1), nv); ph = np.linspace(phi0, phi1, nu); r0 = np.array([cast(torso, [Cc], [up], [np.array([0, 0, 1.])], ph)[0]]) + lay; r0 = gaussian_filter1d(r0, 1.5, axis=1, mode='nearest'); t = np.linspace(0, 1, nv)[:, None]; c = (phi0 + phi1) / 2; ph2 = c + (ph[None] - c) * (1 - taper * t); R = r0 + flare * t + ripple * np.sin(ph[None] * 14) * t
    v = np.stack([Cc[0] + R * np.sin(ph2), ys[:, None] * np.ones((1, nu)), Cc[2] + R * np.cos(ph2)], -1).reshape(-1, 3); q = np.arange(nu * nv).reshape(nv, nu); F = np.stack([q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:]], -1).reshape(-1, 4); n = normals(v, F)
    if (n * (v - Cc))[:, [0, 2]].sum() < 0: F = F[:, ::-1]; n = -n
    w = near(np.c_[v[:, 0], np.maximum(v[:, 1], y(.93)), v[:, 2]], 40, ball(['pelvis', 'spine1', 'thigh'])); md = np.repeat(np.clip((np.arange(nv) - 1.) / 3, 0, 1) * 1.2, nu); uv = np.stack([np.ones((nv, 1)) * (ph[None] * r0.mean()), ys[:, None] * np.ones((1, nu))], -1).reshape(-1, 2); return dict(name=f'{nm}.cloth.{id}', v=v, F=F, n=n, uv=uv, w=w, md=md, typ=typ, key=key, grid=[nu, nv])
CL = []
if BONE: CL += [panel('front', -.62, .62, 1.0, .53, 19, 26, .055, 'linen', 'cloth', ripple=.004), panel('back', np.pi - .72, np.pi + .72, 1.0, .50, 21, 27, .06, 'linen', 'cloth', ripple=.004), panel('sashA', 1.02, 1.30, 1.0, .56, 6, 26, .05, 'sash', 'belt', lay=.012), panel('sashB', 1.22, 1.46, 1.0, .64, 6, 22, .06, 'sash', 'belt', lay=.017)]
else: CL += [panel('left', .30, 2.55, 1.0, .47, 27, 28, .085, 'wool', 'cloth', ripple=.005), panel('right', -2.55, -.30, 1.0, .47, 27, 28, .085, 'wool', 'cloth', ripple=.005), panel('back', np.pi - .62, np.pi + .62, 1.0, .45, 15, 28, .08, 'wool', 'cloth', lay=.012, ripple=.004), panel('sashA', -1.40, -1.12, 1.0, .60, 6, 24, .05, 'sash', 'belt', lay=.018)]

# ---- shade: how much sky each point sees, then write ----------------------------------------------
occ = bvh([(p['v'], p['T']) for p in parts] + [(c['v'], c['F']) for c in CL if 0]); dirs = U(rng.standard_normal((28, 3)))
def sky(v, n, reach=.10):
    o = np.zeros(len(v))
    for d in dirs:
        s = np.sign(n @ d); D = d * np.where(s == 0, 1, s)[:, None]; w = np.abs(n @ d)
        for i in range(len(v)): h = occ.ray_cast(Vector(v[i] + n[i] * .0025 + D[i] * .001), Vector(D[i]), reach); o[i] += w[i] * (1 - (1 - h[3] / reach) if h[0] else 1)
    return o / sum(np.abs(dirs @ np.array([0, 0, 1.])) * 0 + .5)
def thin(p, ratio):
    # drop triangles where the cloth is flat; every kept corner is one of the old ones, so nothing needs guessing
    import bpy; from scipy.spatial import cKDTree
    v, inv = np.unique(np.round(p['v'], 6), axis=0, return_inverse=True); me = bpy.data.meshes.new('t'); T = inv.reshape(-1)[p['T']]; T_ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2]); me.from_pydata(p['v'].tolist(), [], p['T'].tolist()); ob = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(ob); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = ratio
    g = ob.vertex_groups.new(name='keep'); E = np.sort(np.concatenate([p['T'][:, [0, 1]], p['T'][:, [1, 2]], p['T'][:, [2, 0]]]), 1); u, c = np.unique(E, axis=0, return_counts=True); b = np.unique(u[c == 1]); g.add([int(i) for i in b], 1.0, 'REPLACE'); m.vertex_group = 'keep'; m.invert_vertex_group = True; m.vertex_group_factor = 10
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); nv = np.array([q.co[:] for q in e.vertices]); T2 = np.array([t.vertices[:] for t in e.loop_triangles]); comp = np.c_[p['v'], p['n'] * .004]
    vn = np.array([q.normal[:] for q in e.vertices]); s = np.sign((vn * p['n'][cKDTree(p['v']).query(nv)[1]]).sum(1)); d, i = cKDTree(comp).query(np.c_[nv, vn * s[:, None] * .004], k=3); w = 1 / (d + 1e-6); w /= w.sum(1, keepdims=True); mix = lambda a: (a[i] * w.reshape(w.shape + (1,) * (a.ndim - 1))).sum(1)
    uv = mix(p['uv']); j = np.abs(p['uv'][i] - p['uv'][i[:, :1]]).max((1, 2)) > .03; uv[j] = p['uv'][i[j, 0]]; print('thin', p['name'], len(p['T']), '->', len(T2)); p.update(v=nv, T=T2, W=mix(p['W']), n=U(mix(p['n'])), uv=uv, shade=mix(p['shade']))
for p in parts:
    if any(p['name'].endswith(k) for k in ('.jacket', '.trousers')): thin(p, .42)
tot = 0
for p in parts:
    v, n = p['v'], p['n']; a_ = sky(v, n) if p['meta']['kind'] != 'eye' else np.ones(len(v)); a_ = a_ / max(np.percentile(a_, 97), 1e-6); c = np.clip(.30 + .72 * a_, 0, 1) * p['shade']
    k = p['meta']['kind']; h = v[:, 1] / H; grime = 1 - (.30 if k in ('linen',) else .12) * (1 - smooth(.0, .34, h)) if k != 'skin' else 1.0; low = np.sin(v @ np.array([23., 11, 17])) * np.sin(v @ np.array([-13., 19, 7])) * .04 + 1; c = np.clip(c * grime * (low if k not in ('skin', 'eye', 'ceramic', 'lacquer') else 1), 0.05, 1.0)
    wi, ww = top4(p['W']); warm = np.array([1, .985, .955]) if k == 'linen' else np.ones(3); col = c[:, None] * (1 - (1 - warm) * (1 - c[:, None]) * 2); P.mesh(p['name'], v, p['T'], normals=n, uv=p['uv'], color=col, wi=wi, ww=ww, meta={**p['meta'], 'lod': None} if 0 else p['meta']); tot += len(p['T'])
for c in CL:
    sz = MATS[c['key']][1]; wi, ww = top4(c['w']); T = tris(c['F']); P.mesh(c['name'], c['v'], T, normals=c['n'], uv=c['uv'] / sz, wi=wi, ww=ww, meta=dict(kind='linen' if BONE else 'wool', double=True, maps=MATS[c['key']][0], cloth=dict(type=c['typ']), grid=c['grid'])); it = P.items[-1][1]
    import base64; raw = bytearray(base64.b64decode(it['b64']));
    while len(raw) % 4: raw.append(0)
    it['blocks']['maxd'] = dict(t='f32', n=1, o=len(raw), c=len(c['md'])); raw += c['md'].astype(np.float32).tobytes(); it['b64'] = base64.b64encode(bytes(raw)).decode(); tot += len(T)
# hull for the shield
F = BF[(BF < NB).all(1)]; v, F, w = compact(BV[:NB], F, W[:NB]); A, deg = adjacency(len(v), edges(F)); n = normals(v, F) * (-1 if FLIP else 1); v = relax(relax(v, A, deg, 30) + n * .035, A, deg, 25); F = F[:, ::-1] if FLIP else F; n = normals(v, F); import bpy; me = bpy.data.meshes.new('s'); me.from_pydata(v.tolist(), [], F.tolist()); ob = bpy.data.objects.new('s', me); bpy.context.collection.objects.link(ob); md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = .22; dg = bpy.context.evaluated_depsgraph_get(); m2 = ob.evaluated_get(dg).to_mesh(); m2.calc_loop_triangles(); v = np.array([q.co[:] for q in m2.vertices]); T = np.array([t.vertices[:] for t in m2.loop_triangles]); n = normals(v, T); wi, ww = top4(near(v, 24)); P.mesh('common.shell.' + nm, v, T, normals=n, uv=np.c_[np.arctan2(v[:, 0], v[:, 2]) / 6.283 + .5, np.clip(v[:, 1] / 2, 0, 1)], wi=wi, ww=ww)

# ---- the dagger ----------------------------------------------------------------------------------
mat('steel', 'steel', (188, 192, 198) if BONE else (120, 122, 128), .24, metal=1., gain=.10, rgain=.10, nscale=.6); mat('grip', 'leather', (70, 48, 34) if BONE else (20, 19, 20), .55, gain=.55); mat('dark', 'steel', (96, 84, 62) if BONE else (44, 44, 48), .34, metal=1., gain=.25, rgain=.2)
def lathe(prof, seg, ex=1., ez=1., hard=False):
    ph = np.arange(seg + 1) / seg * 2 * np.pi; v = np.array([[r * ex * np.cos(p), y_, r * ez * np.sin(p)] for y_, r in prof for p in ph]); k = seg + 1; q = np.arange(len(v)).reshape(-1, k); F = np.stack([q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:]], -1).reshape(-1, 4); n = normals(v, F); g = n.reshape(-1, k, 3); e_ = U(g[:, 0] + g[:, -1]); g[:, 0] = e_; g[:, -1] = e_; n = g.reshape(-1, 3)
    if (n * v)[:, [0, 2]].sum() < 0: F = F[:, ::-1]; n = -n
    return v, F, n, np.c_[np.tile(ph, len(prof)) * .012, v[:, 1]]
def blade(L0, wd, th, curve):
    t = np.linspace(0, 1, 40); wdt = wd * np.clip(1 - t ** 3.2, 0, 1) ** .62 * (1 - .10 * t); tk = th * (1 - .55 * t) * np.clip((1 - t) / .06, .02, 1) ** .5; zc = curve * t ** 2; yy = .062 + t * L0; V_, F_, N_, U_ = [], [], [], []; o = 0
    # eight flat faces: bevel, flat, flat, bevel on both sides, with a shallow fuller
    pr = [(-1, 0), (-.52, .82), (-.16, 1.), (0, .62), (.16, 1.), (.52, .82), (1, 0)]
    for sgn in (1, -1):
        for a_, b_ in zip(pr[:-1], pr[1:]):
            full = lambda q: np.where(t < .62, q[1], np.where(abs(q[0]) < .3, 1.02, q[1])); A1 = np.c_[sgn * tk / 2 * full(a_), yy, zc + wdt / 2 * a_[0]]; B1 = np.c_[sgn * tk / 2 * full(b_), yy, zc + wdt / 2 * b_[0]]; v = np.concatenate([A1, B1]); m = len(t); i = np.arange(m - 1); F = np.stack([i, i + 1, i + 1 + m, i + m], -1); n = normals(v, F)
            if (n[:, 0] * sgn).sum() < 0: F = F[:, ::-1]; n = -n
            V_.append(v); N_.append(n); F_.append(F + o); U_.append(np.c_[v[:, 2], v[:, 1]]); o += len(v)
    return np.concatenate(V_), np.concatenate(F_), np.concatenate(N_), np.concatenate(U_)
bl = blade(.245, .030, .0062, 0.) if BONE else blade(.250, .034, .0062, .020); K = [('blade', bl, 'steel', 'metal')]
gp = [(y_, (.0118 + .0022 * np.sin((y_ + .058) / .108 * np.pi) + .0007 * abs(np.sin(y_ * 420)))) for y_ in np.linspace(-.058, .050, 90)]; K.append(('grip', lathe(gp, 20, .82, 1.12), 'grip', 'leather'))
K.append(('guard', lathe([(.049, .004), (.0495, .016), (.052, .0195), (.058, .0195), (.061, .016), (.0625, .004)], 28, .62, 1.55 if BONE else 1.1), 'dark', 'metal')); K.append(('pommel', lathe([(-.086, .001), (-.0855, .006), (-.082, .0115), (-.074, .0148), (-.066, .0135), (-.0585, .0105)], 22, .85, 1.1), 'dark', 'metal'))
for id, (v, F, n, u), key, kind in K: P.mesh(f'{nm}.knife.{id}', v, tris(F), normals=n, uv=u / MATS[key][1], meta=dict(kind=kind, maps=MATS[key][0])); tot += len(tris(F))
P.save('Bodies and skins: MakeHuman CC0. Fabric relief: Poly Haven CC0.'); print(nm, 'triangles', tot)
