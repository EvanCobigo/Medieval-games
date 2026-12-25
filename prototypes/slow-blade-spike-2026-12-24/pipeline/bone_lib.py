"""PROTOTYPE - NOT FOR PRODUCTION
Shared helpers for Bone's art: the rest body, posing (same bone matrices as rig.js), meshes, sampling, parts on disk.
All positions are game space: metres, y up, facing +z, right hand at -x."""
import os, json, numpy as np
from scipy.spatial import cKDTree
SW = os.environ.get('SWARM', '/tmp/claude-0/s/994392000619/scratchpad/swarm/')
KIT = SW + 'kit/'
OUT = os.environ.get('BONE_WORK', SW + 'fighter-bone/work/')
PARTS, TEX = OUT + 'parts/', OUT + 'tex/'
os.makedirs(PARTS, exist_ok=True); os.makedirs(TEX, exist_ok=True)
_d = np.load(KIT + 'base_bone.npz')
NAMES = [str(x) for x in _d['names']]; I = {n: i for i, n in enumerate(NAMES)}
HEADS = _d['heads'].astype(float); TAILS = _d['tails'].astype(float); PARENTS = _d['parents']
J = {n: HEADS[i] for n, i in I.items()}
BV, BF = _d['v'].astype(float), _d['faces']; BUV, BFUV = _d['uv'].astype(float), _d['fuv']
NB = 13348  # body vertices; after them tongue, left eye, right eye


def dense(wi, ww, n=63):
    W = np.zeros((len(wi), n)); r = np.arange(len(wi))
    for k in range(wi.shape[1]): np.add.at(W, (r, wi[:, k]), ww[:, k])
    return W


BW = dense(_d['wi'], _d['ww'])


def top4(W):
    wi = np.argsort(-W, 1)[:, :4]; ww = np.take_along_axis(W, wi, 1); ww = ww / np.maximum(ww.sum(1, keepdims=True), 1e-12)
    return wi.astype(np.uint8), ww.astype(np.float32)


U = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


# ---- poses ------------------------------------------------------------------------------------
_poses = None


def poses():
    global _poses
    if _poses is None:
        d = json.load(open(OUT + 'poses.json')); _poses = {k: np.array(p['m']).reshape(63, 3, 4) for k, p in d['poses'].items()}
    return _poses


def pose_knife(name): return json.load(open(OUT + 'poses.json'))['poses'][name].get('knife')


def mix_pose(a, b, t):
    """Between two bone matrix sets, bone by bone (rotation by slerp, the joint by a straight line)."""
    from scipy.spatial.transform import Rotation as R, Slerp
    out = np.zeros_like(a)
    for i in range(63):
        s = Slerp([0, 1], R.from_matrix(np.stack([a[i, :, :3], b[i, :, :3]]))); r = s([t]).as_matrix()[0]
        pa = a[i, :, :3] @ HEADS[i] + a[i, :, 3]; pb = b[i, :, :3] @ HEADS[i] + b[i, :, 3]; p = pa + (pb - pa) * t
        out[i, :, :3] = r; out[i, :, 3] = p - r @ HEADS[i]
    return out


def blend(W, M): return np.tensordot(W, M, (1, 0))                     # (n,3,4)
def skin(v, W, M): B = blend(W, M); return np.einsum('nij,nj->ni', B[:, :, :3], v) + B[:, :, 3]
def unskin(v, W, M): B = blend(W, M); return np.einsum('nij,nj->ni', np.linalg.inv(B[:, :, :3]), v - B[:, :, 3])
def skin_dir(n, W, M): B = blend(W, M)[:, :, :3]; return U(np.einsum('nij,nj->ni', np.linalg.inv(B).transpose(0, 2, 1), n))


# ---- meshes -----------------------------------------------------------------------------------
def tris(F):
    F = np.asarray(F); return F if F.shape[1] == 3 else np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])


def normals(v, F):
    F = np.asarray(F); n = np.zeros_like(v)
    if F.shape[1] == 4: fn = np.cross(v[F[:, 2]] - v[F[:, 0]], v[F[:, 3]] - v[F[:, 1]])
    else: fn = np.cross(v[F[:, 1]] - v[F[:, 0]], v[F[:, 2]] - v[F[:, 0]])
    for k in range(F.shape[1]): np.add.at(n, F[:, k], fn)
    return U(n)


def edges(F):
    F = np.asarray(F); k = F.shape[1]; e = np.concatenate([F[:, [i, (i + 1) % k]] for i in range(k)]); e = np.sort(e, 1); return np.unique(e, axis=0)


def adjacency(n, E):
    from scipy.sparse import coo_matrix
    A = coo_matrix((np.ones(len(E) * 2), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(n, n)).tocsr(); A.data[:] = 1
    d = np.asarray(A.sum(1)).ravel(); return A, np.maximum(d, 1)


def relax(x, A, deg, it, k=0.5, mask=None):
    for _ in range(it):
        y = (A @ x) / deg[:, None]; y = x + (y - x) * k; x = y if mask is None else np.where(mask[:, None], y, x)
    return x


def compact(v, F, *att):
    u, inv = np.unique(F.reshape(-1), return_inverse=True); return (v[u], inv.reshape(F.shape), *[a[u] for a in att])


def subdivide(v, F, W=None, it=1, extra=None):
    """Catmull-Clark on quads; W and extra (per-vertex arrays) follow linearly."""
    atts = [a for a in (W, extra) if a is not None]
    for _ in range(it):
        n, nf = len(v), len(F); e4 = np.stack([np.sort(F[:, [i, (i + 1) % 4]], 1) for i in range(4)], 1); flat = e4.reshape(-1, 2)
        E, inv = np.unique(flat, axis=0, return_inverse=True); inv = inv.reshape(nf, 4); ne = len(E); cnt = np.bincount(inv.reshape(-1), minlength=ne)
        fp = v[F].mean(1); em = v[E].mean(1); s = np.zeros((ne, 3)); np.add.at(s, inv.reshape(-1), np.repeat(fp, 4, 0))
        ep = np.where((cnt == 2)[:, None], (v[E].sum(1) + s) / 4, em)
        val = np.bincount(F.reshape(-1), minlength=n); FS = np.zeros((n, 3)); np.add.at(FS, F.reshape(-1), np.repeat(fp, 4, 0)); FS /= np.maximum(val, 1)[:, None]
        ES = np.zeros((n, 3)); ec = np.zeros(n)
        for k in (0, 1): np.add.at(ES, E[:, k], em); np.add.at(ec, E[:, k], 1)
        ES /= np.maximum(ec, 1)[:, None]; nv = (FS + 2 * ES + (np.maximum(val, 3) - 3)[:, None] * v) / np.maximum(val, 3)[:, None]
        b = cnt == 1; bs = np.zeros((n, 3)); bc = np.zeros(n)
        for k in (0, 1): np.add.at(bs, E[b, k], em[b]); np.add.at(bc, E[b, k], 1)
        B = bc > 0; nv[B] = np.where((bc[B] == 2)[:, None], bs[B] / np.maximum(bc[B], 1)[:, None] * .5 + v[B] * .5, v[B])
        atts = [np.concatenate([a, a[E].mean(1), a[F].mean(1)]) for a in atts]
        v = np.concatenate([nv, ep, fp]); fi = n + ne + np.arange(nf)
        F = np.concatenate([np.stack([F[:, i], n + inv[:, i], fi, n + inv[:, (i + 3) % 4]], 1) for i in range(4)])
    return (v, F, *atts)


class Body:
    """A dense cloud of the rest body, posed on demand: collider and source of skin weights."""
    def __init__(s, it=1):
        F = BF[(BF < NB).all(1)]; v, F, W = subdivide(BV[:NB], F, BW[:NB], it=it); s.v, s.F, s.W = v, F, W; s.n = normals(v, F)
        if s.n[v[:, 1].argmax()][1] < 0: s.F = F[:, ::-1]; s.n = -s.n
        from scipy.sparse import csr_matrix, coo_matrix
        s.Ws = csr_matrix(np.where(s.W > 1e-4, s.W, 0)); f = s.F; n = len(v); s.inc = coo_matrix((np.ones(f.size), (f.reshape(-1), np.repeat(np.arange(len(f)), 4))), shape=(n, len(f))).tocsr()

    def pose(s, M):
        B = (s.Ws @ M.reshape(63, 12)).reshape(-1, 3, 4); v = np.einsum('nij,nj->ni', B[:, :, :3], s.v) + B[:, :, 3]
        f = s.F; return v, U(s.inc @ np.cross(v[f[:, 2]] - v[f[:, 0]], v[f[:, 3]] - v[f[:, 1]]))


def weights_near(p, body, k=24, power=1.0, allow=None):
    """Skin weights at points p (rest pose) from the nearest body points, averaged over k neighbours."""
    v, W = body.v, body.W
    if allow is not None: idx = np.where(allow)[0]; v, W = v[idx], W[idx]
    d, i = cKDTree(v).query(p, k=k); w = 1 / (d + 0.004) ** (2 * power); w /= w.sum(1, keepdims=True); return np.einsum('nk,nkb->nb', w, W[i])


# ---- parts on disk ----------------------------------------------------------------------------
def save_part(name, v, F, n=None, uv=None, uv1=None, W=None, morphs=None, maxd=None, meta=None):
    T = tris(F); d = dict(v=np.asarray(v, np.float32), t=T.astype(np.int32), n=(normals(v, T) if n is None else n).astype(np.float32))
    if uv is not None: d['uv'] = np.asarray(uv, np.float32)
    if uv1 is not None: d['uv1'] = np.asarray(uv1, np.float32)
    if W is not None: d['wi'], d['ww'] = top4(W)
    if maxd is not None: d['maxd'] = np.asarray(maxd, np.float32)
    for k, m in (morphs or {}).items(): d['morph:' + k] = np.asarray(m, np.float32)
    np.savez_compressed(PARTS + name + '.npz', meta=json.dumps(meta or {}), **d); print(f'part {name}: {len(v)} verts, {len(T)} tris')


def load_part(name):
    d = np.load(PARTS + name + '.npz'); return {k: (json.loads(str(d[k])) if k == 'meta' else d[k]) for k in d.files}
