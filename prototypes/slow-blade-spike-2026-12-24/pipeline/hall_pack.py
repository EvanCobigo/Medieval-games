"""PROTOTYPE - NOT FOR PRODUCTION
Packs the hall into assets/hall.js.   python hall_pack.py <bake folder> <work folder> <out hall.js>
Light map: hall.lm R = light of windows and sky, G = bounce of the key, both E = 2^(13 v - 10) - 2^-10 (three.js irradiance, luminance only),
dithered; hall.ld = direction of the light, d = 4 rgb - 2 in world axes: E(n) = E (1 + d.(n - n0)), n0 the smooth normal."""
import sys, io, os, json, base64, numpy as np
from scipy import ndimage as nd; from PIL import Image
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), '/tmp/claude-0/s/994392000619/scratchpad/swarm/kit']
import hall_geo as G; from pack import Pack
bk, wk, out = sys.argv[1:4]; LUM = np.array([.2126, .7152, .0722]); rg = np.random.default_rng(3); FILL = 4.; p = Pack(out)
def frames(w, h):
    """Rasterises normal, tangent and bitangent of the proxies into the atlas."""
    m = G.join([G.all_proxies(), G.floor_disc()]); L = m['L'] * [w / G.W, h / G.H]; cov = np.zeros((h, w), bool); F = np.zeros((h, w, 3, 3), np.float32)
    for t in m['T']:
        q = L[t]
        if q[:, 0].min() < 0: continue
        x0, y0 = np.floor(q.min(0) - .5).astype(int); x1, y1 = np.ceil(q.max(0) + .5).astype(int); x0, y0 = max(0, x0), max(0, y0); xs, ys = np.meshgrid(np.arange(x0, min(w, x1)) + .5, np.arange(y0, min(h, y1)) + .5); d1, d2 = q[1] - q[0], q[2] - q[0]; D = d1[0] * d2[1] - d1[1] * d2[0]
        if abs(D) < 1e-9 or xs.size == 0: continue
        u = ((xs - q[0, 0]) * d2[1] - (ys - q[0, 1]) * d2[0]) / D; v = (d1[0] * (ys - q[0, 1]) - d1[1] * (xs - q[0, 0])) / D; e = .02; ok = (u >= -e) & (v >= -e) & (u + v <= 1 + e)
        if not ok.any(): continue
        P = m['P'][t]; e1, e2 = P[1] - P[0], P[2] - P[0]; Tn = (e1 * d2[1] - e2 * d1[1]) / D; Bn = -(e2 * d1[0] - e1 * d2[0]) / D          # B along v pointing up in Blender's uv
        N = m['M'][t[0]] * (1 - u - v)[..., None] + m['M'][t[1]] * u[..., None] + m['M'][t[2]] * v[..., None]; N = G.unit(N); Tn = G.unit(Tn - N * (N @ Tn)[..., None]); B = G.unit(Bn - N * (N @ Bn)[..., None] - Tn * (Tn @ Bn)[..., None])
        yi, xi = np.nonzero(ok); yi2, xi2 = yi + y0, xi + x0; F[yi2, xi2, 0] = Tn[yi, xi]; F[yi2, xi2, 1] = B[yi, xi]; F[yi2, xi2, 2] = N[yi, xi]; cov[yi2, xi2] = True
    return cov, F
def spread(a, ok): i = nd.distance_transform_edt(~ok, return_distances=False, return_indices=True); return a[i[0], i[1]]
def soft(a, ok, s): k = ok.astype(np.float32); d = nd.gaussian_filter(k, s); return np.where(ok[..., None], np.stack([nd.gaussian_filter(a[..., i] * k, s) / np.maximum(d, 1e-6) for i in range(a.shape[-1])], -1), a)
A, B = np.load(f'{bk}/lm_A.npy') @ LUM, np.load(f'{bk}/lm_B.npy') @ LUM; h, w = A.shape; cov, _ = frames(w, h); ok = cov & (A + B > 1e-5); E = np.stack([A, B], -1)
E = np.where(ok[..., None], np.stack([np.minimum(E[..., i], 1.6 * nd.median_filter(E[..., i], 3)) for i in (0, 1)], -1), 0); s = .75 if w < 1500 else .9; E = soft(np.log2(E + 2 ** -10), ok, s); E = spread(E, ok); lm = (E + 10) / 13
if w < G.W: lm = np.stack([nd.zoom(lm[..., i], G.W / w, order=1, grid_mode=True, mode='nearest') for i in (0, 1)], -1)
lm8 = np.floor(np.clip(lm, 0, 1) * 255 + rg.random(lm.shape)).clip(0, 255).astype(np.uint8); im = Image.fromarray(np.dstack([lm8, ((lm8[..., 0].astype(int) + lm8[..., 1]) // 2).astype(np.uint8)]))
def jpeg(name, im, q): f = io.BytesIO(); im.save(f, 'JPEG', quality=q, subsampling=0, optimize=True); p.items.append((name, dict(mime='image/jpeg', meta=dict(w=im.width, h=im.height, keep=True), b64=base64.b64encode(f.getvalue()).decode()))); p.log.append((name, len(f.getvalue())))
jpeg('hall.lm', im, 92)
D = [np.load(f'{bk}/dir_{i}.npy') @ LUM for i in range(3)]; hh, ww = D[0].shape; cv, F = frames(ww, hh); En = nd.zoom((A * FILL + B), ww / w, order=1, grid_mode=True, mode='nearest')
okd = cv & (En > 1e-4) & (sum(D) > 1e-4); q = np.array([[np.sqrt(2 / 3), 0], [-1 / np.sqrt(6), 1 / np.sqrt(2)], [-1 / np.sqrt(6), -1 / np.sqrt(2)]]); Eb = np.stack(D, -1); mean = Eb.mean(-1); tx = (Eb * q[:, 0]).sum(-1); ty = (Eb * q[:, 1]).sum(-1); tz = np.clip((En - mean) / (1 - 1 / np.sqrt(3)), 0, En * 1.2)
d = (F[..., 0, :] * tx[..., None] + F[..., 1, :] * ty[..., None] + F[..., 2, :] * tz[..., None]) / np.maximum(En, 1e-4)[..., None]; d = np.where(okd[..., None], d, 0); ln = np.linalg.norm(d, axis=-1, keepdims=True); d = d * np.minimum(1, 1.8 / np.maximum(ln, 1e-6)); d = spread(soft(d, okd, 1.), okd); jpeg('hall.ld', Image.fromarray(np.clip((d / 4 + .5) * 255 + .5, 0, 255).astype(np.uint8)), 90)
print('A pct', np.percentile(A[ok], [1, 50, 99, 99.9]), 'B pct', np.percentile(B[ok], [1, 50, 99]), '|d| med', np.median(np.linalg.norm(d[okd], axis=1)))
# geometry: bays, piers, vault
def mesh(name, m): u = m['U'] / 48 + .5; assert u.min() >= 0 and u.max() <= 1, name; p.mesh(name, m['P'], m['T'], normals=m['N'], uv=np.c_[u[:, 0], 1 - u[:, 1]], uv1=np.c_[m['L'][:, 0] / G.W, 1 - m['L'][:, 1] / G.H], tangent=np.c_[m['M'], np.zeros(len(m['P']))], color=m['C'])
for k, vs in G.VARIANTS.items():
    for i, sd in enumerate(vs): mesh(f'hall.{k}{i}', G.module(k, sd))
for i, sd in enumerate(G.PIERS): mesh(f'hall.pier{i}', G.pier(sd))
mesh('hall.vault', G.join([G.vault(), G.oculus()]))
# witnesses
z = np.load(f'{wk}/robes.npz'); names = [str(n) for n in z['names']]
for i, n in enumerate(names): U = z[n + '_lowU']; p.mesh(f'hall.robe{i}', z[n + '_lowP'], z[n + '_lowT'], normals=z[n + '_lowN'], uv=U, tangent=z[n + '_lowG'])
nm = Image.open(f'{wk}/robes_n.png'); ao = Image.open(f'{wk}/robes_ao.png'); a = np.asarray(nm).astype(np.float32); o = np.asarray(ao).astype(np.float32) / 255; bad = o < .06                      # rays that found no cloth: fill from around them
bad = nd.binary_dilation(bad, iterations=1); a = spread(a, ~bad); o = spread(o, ~bad); o = .5 * o + .5 * nd.gaussian_filter(o, 5); o = np.clip((o - .08) / .80, .12, 1); a = np.dstack([a[..., 0], a[..., 1], o * 255]).clip(0, 255).astype(np.uint8); p.image('hall.robes', Image.fromarray(a), q=90)          # normal xy, occlusion
W2 = G.crowd(shapes=len(names)); pb = np.load(f'{bk}/probes.npz'); dr = G.unit(pb['dirs'])
def sh(n): x, y, zz = n.T; return np.stack([np.ones(len(n)), x, y, zz, x * y, y * zz, 3 * zz * zz - 1, x * zz, x * x - y * y], -1)
S = sh(dr); lam = np.diag([0, .02, .02, .02] + [.3] * 5); K = np.linalg.solve(S.T @ S + lam, S.T); co = np.stack([(K @ (pb[c] @ LUM).T).T for c in 'AB'], -1).astype(np.float32)                              # witness, 9, set
import math; th = [math.atan2(-math.cos(w_['a']), -math.sin(w_['a'])) + w_['turn'] for w_ in W2]
p.data('hall.crowd', sh=co.reshape(-1), pos=np.array([[w_['r'] * math.cos(w_['a']), w_['y'], w_['r'] * math.sin(w_['a']), t, w_['s'], w_['s'] * w_['w'], w_['shape'], w_['flip'], w_['tone'], w_['pale'], w_['ph']] for w_, t in zip(W2, th)], np.float32))
# environment: radiance of both sets, u16 log2; row 0 looks down, column 0 at angle -180 degrees from +x
ev = []; tint = []
for c in 'AB': e = np.load(f'{bk}/env_{c}.npy'); m_ = e.mean((0, 1)); tint.append((m_ / (m_ @ LUM)).round(4).tolist()); e = np.roll(e @ LUM, -128, 1)[::-1]; ev.append(np.clip((np.log2(e + 2 ** -10) + 10) / 14 * 65535, 0, 65535).astype(np.uint16))
p.data('hall.env', meta=dict(w=512, h=256, tint=tint), px=np.stack(ev, -1).reshape(-1))
for n in ('black_n', 'pale_n'): p.image('hall.' + n, Image.open(f'{wk}/{n}.png'), q=86)
for n in ('black_m', 'pale_m'): p.image('hall.' + n, Image.open(f'{wk}/{n}.png'), q=80)
p.image('hall.floor', Image.open(f'{wk}/floor_a.png'), q=84)
p.data('hall.info', meta=dict(bays=[G.kind_of(j) for j in range(G.NB)], door=G.DOOR, a0=G.A0, cw=G.CW / G.W, floorRect=[G.FLOOR[0] / G.W, G.FLOOR[1] / G.H, G.FLOOR[2] / G.W, G.FLOOR[2] / G.H], fr=G.FR, fill=FILL, radiance=7, candela=1500, robes=len(names)), x=np.zeros(1, np.float32))
p.save('Light, stone and witnesses of the hall; sources in assets/provenance.yaml.')
